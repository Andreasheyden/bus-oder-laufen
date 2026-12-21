#!/usr/bin/env bash
# Lädt die Website per SFTP zu STRATO und prüft danach, ob sie online auf dem neuen Stand ist.
# Der Zugang steht nur in den Secrets: STRATO_SERVER, STRATO_NUTZER und STRATO_PASSWORT.
set -euo pipefail
cd "$(dirname "$0")/.."

SEITE=${SEITE:-https://www.busoderlaufen.de}
# .htaccess kommt zuletzt, denn ein Fehler darin trifft die ganze Website.
DATEIEN=(apg.png lfs.png icon.png app-vorschau.png app-1-bus-oder-laufen.webp app-2-schule.webp
  app-3-regen.webp app-4-losgehen.webp app-erinnerung.webp app-widget.webp
  schulen.json robots.txt sitemap.xml zahlen.php
  datenschutz.html impressum.html ueber.html hilfe.html app.html index.html .htaccess)
VORHER=$(mktemp)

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

# "ls index.html" bricht ab, falls der Zugang nicht im Ordner der Website beginnt.
{
  echo "ls index.html"
  echo "get .htaccess $VORHER"
  printf 'put %s\n' "${DATEIEN[@]}"
} | strato

if ! online "" > /dev/null; then
  echo "::error::Die Website antwortet nicht. Die vorige .htaccess wird zurückgespielt."
  echo "put $VORHER .htaccess" | strato
  exit 1
fi

fehler=0
for datei in "${DATEIEN[@]}"; do
  case $datei in .htaccess | zahlen.php) continue ;; esac
  if ! online "$datei" | cmp -s - "$datei"; then
    echo "::error::$datei ist online nicht auf dem neuen Stand."
    fehler=1
  fi
done
if ! curl -fsS --max-time 20 "$SEITE/zahlen.php?json" | jq -e .heute > /dev/null; then
  echo "::error::Der Zähler läuft auf dem Webspace nicht."
  fehler=1
fi
[ $fehler = 0 ] && echo "Alles online: $SEITE"
exit $fehler
