#!/usr/bin/env bash
# Lädt die Website per SFTP zu STRATO und prüft danach, ob sie online auf dem neuen Stand ist.
# Der Zugang steht nur in den Secrets: STRATO_SERVER, STRATO_NUTZER und STRATO_PASSWORT.
set -euo pipefail
cd "$(dirname "$0")/.."

SEITE=${SEITE:-https://www.busoderlaufen.de}
# .htaccess kommt zuletzt, denn ein Fehler darin trifft die ganze Website. zahlen.php und variablen/, die versteckte
# Seite für das eigene Tempo, sind nur für den Betreiber: tuer.php fragt dort nach dem Passwort.
DATEIEN=(oswald.woff2 oswald-lizenz.txt apg.png lfs.png icon.png app-store.svg app-vorschau.png app-*.webp
  schulen.json robots.txt sitemap.xml tuer.php zahlen.php
  datenschutz.html impressum.html ueber.html hilfe.html app.html variablen/index.php index.html .htaccess)
VORHER=$(mktemp)

# Die Seiten gehen verkleinert online. Das passiert in einem eigenen Ordner, die Dateien im Repo bleiben lesbar.
# Ausprobieren ohne Hochladen: TROCKEN=1 .github/hochladen.sh
T=$(mktemp -d)
for datei in "${DATEIEN[@]}"; do
  mkdir -p "$T/$(dirname "$datei")"
  cp "$datei" "$T/$datei"
done
node .github/verkleinern/verkleinern.mjs "$T"
GEPACKT=() # dieselben Seiten noch einmal, fertig gepackt
for datei in "$T"/*.br; do GEPACKT+=("${datei##*/}"); done

if [ -n "${TROCKEN:-}" ]; then
  echo "Nur ausprobiert, nichts hochgeladen: $T"
  exit 0
fi

if [ -z "${STRATO_PASSWORT:-}" ]; then
  echo "::warning::Der Zugang zu STRATO ist noch nicht hinterlegt. Es wurde nichts hochgeladen."
  exit 0
fi

# Beim Einfügen in die Secrets rutscht leicht ein Zeilenumbruch oder Leerzeichen mit hinein.
STRATO_SERVER=${STRATO_SERVER//[[:space:]]/}
STRATO_NUTZER=${STRATO_NUTZER//[[:space:]]/}
STRATO_PASSWORT=${STRATO_PASSWORT%%[$'\r\n']*}

# Führt SFTP-Befehle aus und bricht beim ersten Fehler ab. Der Schlüssel des Servers steht in strato.pub.
strato() {
  SSHPASS=$STRATO_PASSWORT sshpass -e sftp -q -oBatchMode=no -oPubkeyAuthentication=no \
    -oUserKnownHostsFile=.github/strato.pub -oHostKeyAlgorithms=ssh-ed25519 -oStrictHostKeyChecking=yes \
    -oConnectTimeout=20 -oUser="$STRATO_NUTZER" -b - "$STRATO_SERVER"
}
# Der Zusatz an der Adresse umgeht den Zwischenspeicher von STRATO.
online() { curl -fsS --compressed --retry 3 --retry-delay 3 --max-time 20 "$SEITE/$1?stand=${GITHUB_RUN_ID:-$$}"; }

# Damit nie eine halbe Datei online steht, kommen erst alle Dateien mit dem Zusatz .neu an (hinlegen), danach werden alle
# umbenannt (tauschen). Reißt die Verbindung beim Hinlegen ab, bleibt die alte Fassung ganz. testseite.sh nutzt beides mit.
# Reste mit .neu überschreibt der nächste Lauf. Steht eine Datei nicht mehr in der Liste, bleibt ihr Rest liegen, denn
# aufgeräumt wird nur Eigenes: Ein Löschen aller .neu träfe auch fremde Dateien auf dem Webspace.
# Aufruf: hinlegen <Ordner im Webspace> <Datei> …, gibt die SFTP-Befehle aus
hinlegen() {
  echo "cd $1"
  echo "lcd $T"
  shift
  # Immer mit Ziel, denn ohne legt sftp eine Datei aus einem Unterordner in den Hauptordner:
  # Aus variablen/index.php würde so eine zweite Startseite.
  for datei in "$@"; do
    case $datei in */*) echo "-mkdir ${datei%/*}" ;; esac
    echo "put $datei $datei.neu"
  done
}
# Aufruf: tauschen <Ordner im Webspace> <Datei> …
tauschen() {
  local ordner=$1 loeschen='' versuch grund
  shift
  # Ein doppelter Name ließe das zweite Umbenennen scheitern. Das sähe aus, als ersetze der Server nicht, und die Datei würde gelöscht.
  if [ -n "$(printf '%s\n' "$@" | sed -e 's#//*#/#g' -e 's#^\./##' | sort | uniq -d)" ]; then
    echo "::error::In der Dateiliste steht ein Name doppelt. Nichts umbenannt."
    return 1
  fi
  for versuch in 1 2 3 4; do
    grund=0
    {
      # Nach einem Fehlschlag kommen alle noch einmal an, denn einige sind dann schon umbenannt.
      if [ $versuch = 1 ]; then echo "cd $ordner"; else hinlegen "$ordner" "$@"; fi
      for datei in "$@"; do
        [ -z "$loeschen" ] || echo "-rm $datei"
        echo "rename $datei.neu $datei"
      done
      echo "-rm variablen/index.html" # die frühere Fassung ohne Passwort
    } | strato || grund=$?
    [ $grund != 0 ] || return 0
    # 1 heißt: Der Server lehnt einen Befehl ab. Alles andere liegt an der Verbindung, dann genügt ein neuer Versuch.
    if [ $grund = 1 ] && [ -z "$loeschen" ]; then
      echo "::notice::Der Server ersetzt beim Umbenennen keine vorhandene Datei. Jede wird jetzt erst gelöscht und gleich danach umbenannt."
      loeschen=ja
    fi
    [ $versuch = 4 ] || sleep 5
  done
  echo "::error::Das Umbenennen hat nicht geklappt, online liegen alte und neue Dateien nebeneinander, eine kann fehlen. Bitte gleich noch einmal starten."
  return 1
}

# "ls index.html*" bricht ab, falls der Zugang nicht im Ordner der Website beginnt. Der Stern und das Minus vor "get"
# sind für den Fall, dass ein früherer Lauf genau zwischen Löschen und Umbenennen abgerissen ist.
{
  echo "ls index.html*"
  echo "-get .htaccess $VORHER"
  hinlegen . "${GEPACKT[@]}" "${DATEIEN[@]}"
} | strato
tauschen . "${GEPACKT[@]}" "${DATEIEN[@]}"

if ! online "" > /dev/null; then
  # Auch sie nimmt den Weg über .neu. War beim Start keine da, bleibt die neue stehen: Eine leere würde alle Regeln löschen.
  if [ -s "$VORHER" ]; then
    echo "::error::Die Website antwortet nicht. Die vorige .htaccess wird zurückgespielt."
    cp "$VORHER" "$T/.htaccess"
    hinlegen . .htaccess | strato
    tauschen . .htaccess
  else
    echo "::error::Die Website antwortet nicht. Eine vorige .htaccess zum Zurückspielen gibt es nicht, die neue bleibt stehen."
  fi
  exit 1
fi

# Vergleicht eine Datei online mit der hochgeladenen. Hakt die Verbindung kurz, gibt es zwei weitere Versuche.
ONLINE=$(mktemp)
gleich() {
  local versuch
  for versuch in 1 2 3; do
    online "$1" > "$ONLINE" && cmp -s "$ONLINE" "$T/$1" && return 0
    [ $versuch = 3 ] || sleep 5
  done
  echo "Online $(($(wc -c < "$ONLINE"))) statt $(($(wc -c < "$T/$1"))) Bytes."
  return 1
}
fehler=0
for datei in "${DATEIEN[@]}"; do
  case $datei in .htaccess | *.php) continue ;; esac
  if ! antwort=$(gleich "$datei"); then
    echo "::error::$datei ist online nicht auf dem neuen Stand. $antwort"
    fehler=1
  fi
done
# Browser, die Brotli verstehen, sollen genau die gepackte Fassung bekommen. Sonst ist die Seite auch da, nur größer.
for datei in "${GEPACKT[@]}"; do
  seite=${datei%.br}
  if ! curl -fsS -H 'Accept-Encoding: gzip, br' --max-time 20 "$SEITE/${seite/#index.html/}?stand=${GITHUB_RUN_ID:-$$}" | cmp -s - "$T/$datei"; then
    echo "::warning::$seite kommt online nicht fertig gepackt an."
  fi
done
if ! curl -fsS --max-time 20 "$SEITE/zahlen.php?json" | jq -e .heute > /dev/null; then
  echo "::error::Der Zähler läuft auf dem Webspace nicht."
  fehler=1
fi
# Ohne Passwort zeigen die Seiten des Betreibers nur die Frage danach
for seite in zahlen zahlen.php variablen/ variablen/index.php variablen/index.html; do
  status=$(curl -sS -o "$ONLINE" -w '%{http_code}' --max-time 20 "$SEITE/$seite?stand=${GITHUB_RUN_ID:-$$}" || true)
  if [[ $status != 40[34] ]] || grep -q '<table\|type="range"' "$ONLINE"; then
    echo "::error::$seite ist ohne Passwort offen (Antwort $status)."
    fehler=1
  fi
done
if ! curl -fsS --max-time 20 "$SEITE/tuer.php" | jq -e .passwort > /dev/null; then
  echo "::warning::Der Server kann das Passwort in tuer.php nicht lesen, zahlen und variablen/ bleiben zu. Neu setzen: .github/passwort.sh"
fi
[ $fehler = 0 ] && echo "Alles online: $SEITE"
exit $fehler
