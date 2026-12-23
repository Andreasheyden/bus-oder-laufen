#!/usr/bin/env bash
# Probiert zahlen.php auf einem PHP-Testserver aus, bevor etwas hochgeladen wird.
set -euo pipefail
cd "$(dirname "$0")/.."

ordner=$(mktemp -d)
cp zahlen.php impressum.html "$ordner"
# Fängt die Mails des Alarms ab, statt sie zu verschicken
cat > "$ordner/sendmail" <<'EOF'
#!/bin/sh
[ ! -e "$0.kaputt" ] || exit 1
{ echo "Aufruf: $*"; cat; echo; } >> "$0.post"
EOF
chmod +x "$ordner/sendmail"
touch "$ordner/sendmail.post"
php -l zahlen.php
PHP_CLI_SERVER_WORKERS=8 php -d sendmail_path="$ordner/sendmail" -S 127.0.0.1:8123 -t "$ordner" 2> "$ordner/protokoll" &
trap "kill $!" EXIT
zahlen=http://127.0.0.1:8123/zahlen.php
curl -s --retry 20 --retry-connrefused --retry-delay 1 -o /dev/null "$zahlen"

# melde <Werte> [Herkunft] [Browser] gibt den Statuscode aus
melde() {
  curl -s -o /dev/null -w '%{http_code}' -H "Origin: ${2:-http://127.0.0.1:8123}" -A "${3:-Mozilla/5.0 Safari/605}" -d "$1" "$zahlen"
}
heute() { curl -fsS "$zahlen?json" | jq -c '.tage[.heute] // {}'; }
erwarte() {
  if [ "$2" != "$3" ]; then
    echo "::error::Zähler, $1: $2 statt $3"
    exit 1
  fi
  echo "In Ordnung: $1"
}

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
seite=$(curl -fsS "$zahlen")
erwarte "Seite zeigt die Zahlen" "$(grep -c '<td>61</td>' <<< "$seite")" 1
erwarte "Seite zeigt München je Stadt" "$(grep -c '<th scope="row">München</th><td class="auffaellig">2</td><td class="auffaellig">2</td><td class="auffaellig">2</td><td>0</td><td>0</td><td>0</td></tr>' <<< "$seite")" 1
erwarte "Seite zeigt Köln je Stadt" "$(grep -c '<th scope="row">Köln</th><td>0</td><td>0</td><td>0</td><td class="auffaellig">1</td><td class="auffaellig">1</td><td class="auffaellig">1</td></tr>' <<< "$seite")" 1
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
