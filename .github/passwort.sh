#!/usr/bin/env bash
# Setzt ein neues Passwort für die Seiten des Betreibers, zahlen.php und variablen/ (siehe tuer.php).
# Aufrufen, Passwort eingeben, danach tuer.php wie jede Änderung über dev und main veröffentlichen. Es gilt für beide.
# In tuer.php kommt nur der Hash, verschlüsselt mit dem öffentlichen Schlüssel des Servers. Lesen kann ihn nur der Server.
# SEITE und DATEI sind nur zum Ausprobieren da, siehe zaehler-pruefen.sh.
set -euo pipefail
cd "$(dirname "$0")/.."

SEITE=${SEITE:-https://www.busoderlaufen.de}
DATEI=${DATEI:-tuer.php}

IFS= read -rsp 'Neues Passwort: ' wort # ohne IFS= gingen Leerzeichen am Rand verloren, und das Passwort passte nie
echo
if [ ${#wort} -lt 8 ]; then
  echo 'Es braucht mindestens 8 Zeichen. Nichts geändert.'
  exit 1
fi
schluessel=$(mktemp)
curl -fsS --max-time 20 "$SEITE/tuer.php" | jq -er .schluessel > "$schluessel"
hash=$(htpasswd -niBC 11 x <<< "$wort" | sed -n 's/^x://p')
geheim=$(printf %s "$hash" | openssl pkeyutl -encrypt -pubin -inkey "$schluessel" -pkeyopt rsa_padding_mode:oaep | base64 | tr -d '\n')
rm "$schluessel"
NEU="const PASSWORT = '$geheim';" perl -pi -e 's{^const PASSWORT = .*}{$ENV{NEU}}' "$DATEI"
grep -qF "$geheim" "$DATEI"
echo "Das neue Passwort steht verschlüsselt in $DATEI. Es gilt, sobald die Datei online ist."
