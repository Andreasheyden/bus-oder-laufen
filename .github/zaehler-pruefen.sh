#!/usr/bin/env bash
# Probiert zahlen.php und die Frage nach dem Passwort (tuer.php) auf einem PHP-Testserver aus, bevor etwas hochgeladen wird.
set -euo pipefail
cd "$(dirname "$0")/.."

ordner=$(mktemp -d)
cp -R tuer.php zahlen.php variablen impressum.html "$ordner"
# Fängt die Mails des Alarms ab, statt sie zu verschicken
cat > "$ordner/sendmail" <<'EOF'
#!/bin/sh
[ ! -e "$0.kaputt" ] || exit 1
{ echo "Aufruf: $*"; cat; echo; } >> "$0.post"
EOF
chmod +x "$ordner/sendmail"
touch "$ordner/sendmail.post"
for datei in tuer.php zahlen.php variablen/index.php; do php -l $datei; done
PHP_CLI_SERVER_WORKERS=8 php -d sendmail_path="$ordner/sendmail" -S 127.0.0.1:8123 -t "$ordner" 2> "$ordner/protokoll" &
trap "kill $!" EXIT
start=http://127.0.0.1:8123
zahlen=$start/zahlen.php
curl -s --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null "$zahlen"

# melde <Werte> [Herkunft] [Browser] gibt den Statuscode aus
melde() {
  curl -s -o /dev/null -w '%{http_code}' -H "Origin: ${2:-http://127.0.0.1:8123}" -A "${3:-Mozilla/5.0 Safari/605}" -d "$1" "$zahlen"
}
tag=$(TZ=Europe/Berlin date +%F)
heute() { jq -c --arg tag "$tag" '.[$tag] // {}' "$ordner/zahlen-daten/tage.json" 2> /dev/null || echo '{}'; }
erwarte() {
  if [ "$2" != "$3" ]; then
    echo "::error::$1: $2 statt $3"
    exit 1
  fi
  echo "In Ordnung: $1"
}

# Passwort: eines nur für diesen Lauf, gesetzt auf demselben Weg wie das echte
wort=probe-$RANDOM$RANDOM
kekse=$ordner/kekse
frage() { curl -s -o "$ordner/antwort" -w '%{http_code}' "$@"; } # gibt den Statuscode aus, die Seite steht in antwort
steht() { grep -c -- "$1" "$ordner/antwort" || true; }
bereit() { curl -fsS "$start/tuer.php" | jq -c .passwort; }
setze() { SEITE=$start DATEI=$ordner/tuer.php .github/passwort.sh <<< "$1" > /dev/null && sleep 3; } # PHP merkt Änderungen erst nach zwei Sekunden
cat "$ordner/tuer.php" > "$ordner/vorher"
sed -i "s/^const PASSWORT = .*/const PASSWORT = '';/" "$ordner/tuer.php"
sleep 3
erwarte "ohne Passwort bleibt die Tür zu" "$(bereit) $(frage "$zahlen") $(frage -d "passwort=" "$zahlen") $(steht 'noch kein Passwort')" 'false 403 403 1'
cat "$ordner/vorher" > "$ordner/tuer.php"
sleep 3
erwarte "das echte Passwort ist nur auf dem echten Server lesbar" "$(bereit)" false
setze "$wort"
erwarte "Passwort ist gesetzt" "$(bereit)" true
erwarte "der Schlüssel ist angelegt und geheim" "$(stat -c %a "$ordner/zahlen-daten") $(curl -s "$start/tuer.php" | grep -c PRIVATE || true)" '700 0'
for seite in zahlen.php variablen/; do
  erwarte "$seite fragt nach dem Passwort" "$(frage "$start/$seite") $(steht 'type="password"') $(steht '<table') $(steht 'type="range"')" '403 1 0 0'
done
erwarte "falsches Passwort" "$(frage -c "$kekse" -d 'passwort=falsch' "$zahlen") $(steht 'Das Passwort stimmt nicht') $(cat "$kekse" 2> /dev/null | grep -c zugang || true)" '403 1 0'
erwarte "Unsinn statt eines Passworts" "$(frage -d 'passwort[]=x' "$zahlen") $(frage -b 'zugang=x' "$zahlen") $(frage -b 'zugang[]=x' "$zahlen") $(frage -b 'zugang=9999999999.abc' "$zahlen")" '403 403 403 403'
erwarte "richtiges Passwort führt zurück auf dieselbe Seite" "$(curl -s -o /dev/null -D "$ordner/kopf" -w '%{http_code} %{redirect_url}' -c "$kekse" --data-urlencode "passwort=$wort" "$start/variablen/")" "303 $start/variablen/"
erwarte "das Cookie ist geschützt" "$(grep -ci '^set-cookie: zugang=.*path=/; secure; httponly; samesite=lax' "$ordner/kopf")" 1
erwarte "angemeldet auf beiden Seiten" "$(frage -b "$kekse" "$start/variablen/") $(steht 'type="range"') $(frage -b "$kekse" "$zahlen") $(steht '<table')" '200 2 200 3'
siegel() { php -r "\$_SERVER['SCRIPT_FILENAME'] = ''; require '$ordner/tuer.php'; echo '$1.' . siegel('$1', passwortHash());"; }
erwarte "eine abgelaufene Anmeldung gilt nicht mehr" "$(frage -b "zugang=$(siegel $(($(date +%s) + 60)))" "$zahlen") $(frage -b "zugang=$(siegel $(($(date +%s) - 60)))" "$zahlen")" '200 403'
mkdir "$ordner/dev" && cp -R "$ordner/tuer.php" "$ordner/zahlen.php" "$ordner/variablen" "$ordner/dev"
erwarte "die Testseite nutzt Schlüssel und Ordner der echten Seite" "$(frage -b "$kekse" "$start/dev/zahlen.php") $(frage "$start/dev/variablen/") $(steht 'href="/dev/"') $(test -e "$ordner/dev/zahlen-daten" && echo eigener || echo keiner)" '200 403 1 keiner'
seq 40 | xargs -P 20 -I{} curl -s -o /dev/null -d 'passwort=raten' "$zahlen"
erwarte "nach zehn falschen ist Pause, auch bei gleichzeitigen" "$(jq .falsch "$ordner/zahlen-daten/versuche.json") $(frage --data-urlencode "passwort=$wort" "$zahlen") $(steht 'Zu viele falsche Versuche. Weiter geht es um [0-2][0-9]:[0-5][0-9] Uhr')" '10 403 1'
erwarte "wer angemeldet ist, bleibt es" "$(frage -b "$kekse" "$zahlen")" 200
echo '{"seit":1,"falsch":10}' > "$ordner/zahlen-daten/versuche.json"
erwarte "nach einer Stunde geht es weiter" "$(frage --data-urlencode "passwort=$wort" "$zahlen")" 303
setze "$wort-neu"
erwarte "ein neues Passwort beendet frühere Anmeldungen" "$(frage -b "$kekse" "$zahlen") $(frage --data-urlencode "passwort=$wort" "$zahlen") $(frage -c "$kekse" --data-urlencode "passwort=$wort-neu" "$zahlen") $(frage -b "$kekse" "$zahlen")" '403 403 303 200'

# Zähler
erwarte "anfangs leer" "$(heute)" '{}'
erwarte "eigene Seite darf melden" "$(melde 'aufruf=1&vergleich=1&route=3')" 204
erwarte "Werte kommen an" "$(heute)" '{"aufruf":1,"vergleich":1,"route":3}'
erwarte "fremde Seite darf nicht melden" "$(melde 'aufruf=1' https://www.example.org)" 403
melde 'aufruf=1' '' 'Mozilla/5.0 (compatible; Googlebot/2.1)' > /dev/null
melde 'aufruf=-5&vergleich=abc&route[]=1&adresse=geheim' > /dev/null
erwarte "Automaten und Unsinn zählen nicht" "$(heute)" '{"aufruf":1,"vergleich":1,"route":3}'
melde 'route=99999' > /dev/null
erwarte "große Werte werden begrenzt" "$(heute)" '{"aufruf":1,"vergleich":1,"route":103}'
export -f melde
export zahlen
seq 60 | xargs -P 20 -I{} bash -c "melde 'aufruf=1&fahrplan=1' > /dev/null"
erwarte "gleichzeitige Meldungen gehen nicht verloren" "$(heute)" '{"aufruf":61,"vergleich":1,"route":103,"fahrplan":60}'
melde 'fahrplan=2&fahrplan_muenchen=2&live=1&live_koeln=1' > /dev/null
melde 'fahrplan_paris=5&live_=1&live_koeln=abc' > /dev/null
erwarte "Ausfälle je Stadt kommen an, unbekannte Städte nicht" "$(heute)" '{"aufruf":61,"vergleich":1,"route":103,"fahrplan":62,"live":1,"fahrplan_muenchen":2,"live_koeln":1}'
erwarte "ohne Abrufe bleibt die Tabelle leer" "$(curl -fsS -b "$kekse" "$zahlen" | grep -c 'Noch nicht gezählt')" 1
melde 'route=5&abruf_transitous=7&abruf_openmeteo=2' > /dev/null
melde 'abruf_nextbike=3&abruf_mobidata=1&abruf_paris=9&abruf_=4&abruf_transitous[]=2' > /dev/null
erwarte "Abrufe je Dienst kommen an, unbekannte Dienste nicht" "$(heute)" '{"aufruf":61,"vergleich":1,"route":108,"fahrplan":62,"live":1,"fahrplan_muenchen":2,"live_koeln":1,"abruf_transitous":7,"abruf_openmeteo":2,"abruf_nextbike":3,"abruf_mobidata":1}'
# Ein Tag von früher, an dem Abrufe noch nicht gezählt wurden
jq -c --arg tag "$(TZ=Europe/Berlin date -d yesterday +%F)" '{($tag): {"aufruf": 5, "route": 9}} + .' "$ordner/zahlen-daten/tage.json" > "$ordner/tage" && cp "$ordner/tage" "$ordner/zahlen-daten/tage.json"
erwarte "die Prüfung erfährt ohne Passwort nur, ob etwas auffällt" "$(curl -fsS "$zahlen?json")" "{\"heute\":\"$tag\",\"vieleAusfaelle\":true,\"vieleRouten\":false}"
seite=$(curl -fsS -b "$kekse" "$zahlen")
erwarte "Seite zeigt die Zahlen" "$(grep -c '<td>61</td>' <<< "$seite")" 1
erwarte "Seite zeigt die Abrufe je Dienst und zusammen" "$(grep -c '</th><td>7</td><td>2</td><td>3</td><td>1</td><td>13</td></tr>' <<< "$seite")" 1
erwarte "Tage vor der Zählung stehen dort nicht als 0" "$(grep -c '<th scope="row">.. [0-9.]*</th>' <<< "$seite")" 3
erwarte "Seite zeigt München je Stadt" "$(grep -c '<th scope="row">München</th><td class="auffaellig">2</td><td class="auffaellig">2</td><td class="auffaellig">2</td><td>0</td><td>0</td><td>0</td></tr>' <<< "$seite")" 1
erwarte "Seite zeigt Köln je Stadt" "$(grep -c '<th scope="row">Köln</th><td>0</td><td>0</td><td>0</td><td class="auffaellig">1</td><td class="auffaellig">1</td><td class="auffaellig">1</td></tr>' <<< "$seite")" 1
# Auswahl nach Jahr und Monat, an festen Tagen ausprobiert
tage=$ordner/zahlen-daten/tage.json
cp "$tage" "$ordner/tage"
echo '{"2025-11-30":{"aufruf":2},"2025-12-01":{"aufruf":1200,"vergleich":20,"route":600,"live":1,"live_koeln":1,"abruf_transitous":40},"2025-12-24":{"aufruf":5,"abruf_openmeteo":1},"2026-01-01":{"aufruf":7}}' > "$tage"
waehle() { curl -gfsS -b "$kekse" -o "$ordner/antwort" "$zahlen?$1"; }
waehle 'jahr=2025&monat=12'
erwarte "ein Monat zeigt seine 31 Tage, 2 davon mit Abrufen" "$(steht '<th scope="row">.. [0-9.]*</th>') $(steht '<dd>1.205</dd>') $(steht '<td class="auffaellig">600</td>')" '33 1 1'
erwarte "je Stadt zählt nur dieser Monat" "$(steht '<th scope="row">Köln</th><td>0</td><td class="auffaellig">1</td></tr>')" 1
waehle 'jahr=2025'
erwarte "ein Jahr zeigt seine Monate" "$(steht '<th scope="row">Dez</th><td>1.205</td><td>20</td><td>600</td><td>0</td><td class="auffaellig">1</td><td>0</td></tr>') $(steht '<th scope="row">Nov</th><td>2</td>') $(steht '<th scope="row">Dez</th><td>40</td><td>1</td><td>0</td><td>0</td><td>41</td></tr>')" '1 1 1'
erwarte "zur Wahl steht nur, wozu es Zahlen gibt" "$(grep -o '<option[^>]*>[^<]*' "$ordner/antwort" | sed 's/.*>//' | tr '\n' ' ')" 'Letzte 30 Tage 2026 2025 Alle Monate November Dezember '
waehle 'monat=12'
erwarte "ein Monat ohne Jahr meint den letzten" "$(steht '<option selected>2025</option>') $(steht '<option value="12" selected>Dezember</option>')" '1 1'
waehle 'jahr=2026&monat=12'
erwarte "fehlt der Monat in diesem Jahr, kommt das ganze Jahr" "$(steht '<th scope="row">Jan</th><td>7</td>') $(steht 'Noch nicht gezählt')" '1 1'
waehle 'jahr[]=2025&monat[]=12'
erwarte "Unsinn in der Auswahl zeigt die letzten 30 Tage" "$(steht 'Aufrufe heute') $(steht 'selected')" '1 0'
cp "$ordner/tage" "$tage"
meldungen=$({ echo "$seite"; cat "$ordner/protokoll"; } | grep -c -i 'warning\|notice\|deprecated\|fatal' || true)
erwarte "keine PHP-Meldungen" "$meldungen" 0

# Alarm per Mail
mails() { grep -c '^Aufruf:' "$ordner/sendmail.post" || true; }
letzte() { tac "$ordner/sendmail.post" | sed '/^Aufruf:/q' | tac | sed '1,/^\r*$/d' | tr -d '\r\n' | base64 -d; }
stand() { jq -c "$1" "$ordner/zahlen-daten/alarm.json" > "$ordner/stand" && cp "$ordner/stand" "$ordner/zahlen-daten/alarm.json"; }
adresse=$(sed -n 's/.*href="mailto:\([^"?]*\)".*/\1/p' impressum.html | head -1 | sed 's/%2B/+/')
erwarte "62 Ausfälle in kurzer Zeit lösen genau eine Mail aus" "$(mails)" 1
erwarte "Mail geht an die Adresse im Impressum" "$(grep -cF "To: $adresse" "$ordner/sendmail.post")" 1
erwarte "Absender hat die eigene Domain" "$(grep -c '^Aufruf:.* -falarm@busoderlaufen\.de' "$ordner/sendmail.post")" 1
erwarte "Mail nennt die Zahl" "$(letzte | grep -c 'letzten Stunde: 5$')" 1
melde 'live=4&live_koeln=4' > /dev/null
erwarte "andere Art, eigene Mail mit Stadt" "$(mails) $(letzte | grep -c '^Heute nach Stadt: Köln 5$')" '2 1'
melde 'wetter=4' > /dev/null
melde 'fahrplan=9' > /dev/null
erwarte "keine Mail bei wenigen Ausfällen und keine zweite vor sechs Stunden" "$(mails)" 2
stand '.fahrplan.mail -= 21600 | .wetter.seit -= 3600'
melde 'fahrplan=1' > /dev/null
erwarte "nach sechs Stunden wieder eine Mail" "$(mails)" 3
melde 'wetter=4' > /dev/null
erwarte "Ausfälle von früher zählen nicht mit" "$(mails)" 3
touch "$ordner/sendmail.kaputt"
melde 'wetter=1' > /dev/null
rm "$ordner/sendmail.kaputt"
erwarte "Versand scheitert" "$(mails)" 3
melde 'wetter=1' > /dev/null
erwarte "und klappt bei der nächsten Meldung" "$(mails) $(letzte | grep -c '^Open-Meteo')" '4 1'
