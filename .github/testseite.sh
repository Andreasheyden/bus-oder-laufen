#!/usr/bin/env bash
# Lädt den Zweig dev auf die Testseite https://www.busoderlaufen.de/dev/ (Ordner dev im Webspace).
# Dort werden neue Fassungen abgenommen, bevor sie mit einem Push auf main für alle online gehen.
# Dieselben Dateien wie in hochladen.sh, aber ohne Zähler, robots.txt und sitemap.xml. Jede Seite bekommt
# noindex und unten ein Band „Testversion“. Die .htaccess der Testseite sperrt sie zusätzlich für Suchmaschinen.
# Ausprobieren ohne Hochladen: TROCKEN=1 .github/testseite.sh
set -euo pipefail
cd "$(dirname "$0")/.."

SEITE=https://www.busoderlaufen.de/dev
eval "$(sed -n '/^DATEIEN=(/,/)$/p' .github/hochladen.sh)" # die Liste steht nur in hochladen.sh
if [ "${#DATEIEN[@]}" -lt 5 ]; then
  echo "::error::Die Dateiliste aus hochladen.sh fehlt."
  exit 1
fi

# Die Testfassung entsteht in einem eigenen Ordner, die Dateien im Repo bleiben, wie sie sind.
T=$(mktemp -d)
STAND=$(TZ=Europe/Berlin git log -1 --date=format-local:'%d.%m. %H:%M' --format='%cd, %h')
BAND="<div style=\"position:fixed;left:50%;bottom:calc(8px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:99999;padding:3px 10px;border-radius:10px;background:#9c1c10;color:#fff;font:700 12px/1.4 Helvetica,Arial,sans-serif;white-space:nowrap;pointer-events:none;opacity:.9\">Testversion · $STAND</div>"
TEST=()
for datei in "${DATEIEN[@]}"; do
  case $datei in zahlen.php | robots.txt | sitemap.xml | .htaccess) continue ;; esac
  cp "$datei" "$T/"
  TEST+=("$datei")
done
for seite in "$T"/*.html; do
  BAND=$BAND perl -0pi -e 's{<head>}{<head>\n<meta name="robots" content="noindex, nofollow">}; s{</body>}{$ENV{BAND}\n</body>}' "$seite"
  if ! grep -q 'content="noindex, nofollow"' "$seite" || ! grep -q 'Testversion · ' "$seite"; then
    echo "::error::$(basename "$seite"): noindex oder Band fehlt."
    exit 1
  fi
done
cp .github/testseite.htaccess "$T/.htaccess"
TEST+=(.htaccess)

if [ -n "${TROCKEN:-}" ]; then
  echo "Nur ausprobiert, nichts hochgeladen: $T"
  exit 0
fi
if [ -z "${STRATO_PASSWORT:-}" ]; then
  echo "::warning::Der Zugang zu STRATO ist noch nicht hinterlegt. Es wurde nichts hochgeladen."
  exit 0
fi

# Wie in hochladen.sh: Zeilenumbrüche und Leerzeichen aus den Secrets entfernen
STRATO_SERVER=${STRATO_SERVER//[[:space:]]/}
STRATO_NUTZER=${STRATO_NUTZER//[[:space:]]/}
STRATO_PASSWORT=${STRATO_PASSWORT%%[$'\r\n']*}

strato() {
  SSHPASS=$STRATO_PASSWORT sshpass -e sftp -q -oBatchMode=no -oPubkeyAuthentication=no \
    -oUserKnownHostsFile=.github/strato.pub -oHostKeyAlgorithms=ssh-ed25519 -oStrictHostKeyChecking=yes \
    -oConnectTimeout=20 -oUser="$STRATO_NUTZER" -b - "$STRATO_SERVER"
}
online() { curl -fsS --compressed --retry 3 --retry-delay 3 --max-time 20 "$SEITE/$1?stand=${GITHUB_RUN_ID:-$$}"; }

# "ls index.html" bricht ab, falls der Zugang nicht im Ordner der Website beginnt. Der Ordner dev liegt darin,
# die Dateien der echten Seite bleiben unberührt.
{
  echo "ls index.html"
  echo "-mkdir dev"
  echo "cd dev"
  echo "lcd $T"
  printf 'put %s\n' "${TEST[@]}"
} | strato

fehler=0
for datei in "${TEST[@]}"; do
  case $datei in .htaccess) continue ;; esac
  if ! online "$datei" | cmp -s - "$T/$datei"; then
    echo "::error::$datei ist auf der Testseite nicht auf dem neuen Stand."
    fehler=1
  fi
done
# Ohne diese Kopfzeile könnte die Testseite in Suchmaschinen landen
kopf=$(curl -fsS -o /dev/null -D - --max-time 20 "$SEITE/?stand=${GITHUB_RUN_ID:-$$}" || true)
if ! grep -qi '^x-robots-tag: *noindex' <<< "$kopf"; then
  echo "::error::Die Testseite ist nicht für Suchmaschinen gesperrt."
  fehler=1
fi
[ $fehler = 0 ] && echo "Testseite auf dem neuen Stand: $SEITE/ ($STAND)"
exit $fehler
