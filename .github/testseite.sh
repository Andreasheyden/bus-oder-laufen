#!/usr/bin/env bash
# Lädt den Zweig dev auf die Testseite https://www.busoderlaufen.de/dev/ (Ordner dev im Webspace).
# Dort werden neue Fassungen abgenommen, bevor sie mit einem Push auf main für alle online gehen.
# Dieselben Dateien wie in hochladen.sh, aber ohne robots.txt und sitemap.xml. Gezählt wird auf der Testseite nicht,
# dev/zahlen zeigt die Zahlen der echten Seite und fragt nach demselben Passwort (tuer.php). Jede Seite bekommt
# noindex und oben eine Leiste „Testversion“. Die .htaccess der Testseite sperrt sie zusätzlich für Suchmaschinen.
# Dazu kommen Seiten, die es nur hier gibt (NUR_TEST), auch in Unterordnern.
# Die Startseite lässt sich dort auf eine andere Zeit stellen, zum Beispiel auf einen Schultag in den Ferien:
# https://www.busoderlaufen.de/dev/?jetzt=2027-01-11T07:05
# Mit dem Schalter „Debug-Modus“ in der Leiste rechnet sie vom Rathaus der gewählten Stadt aus, egal wo das Gerät ist.
# Ausprobieren ohne Hochladen: TROCKEN=1 .github/testseite.sh
set -euo pipefail
cd "$(dirname "$0")/.."

SEITE=https://www.busoderlaufen.de/dev
eval "$(sed -n '/^DATEIEN=(/,/)$/p' .github/hochladen.sh)" # die Liste steht nur in hochladen.sh
if [ "${#DATEIEN[@]}" -lt 5 ]; then
  echo "::error::Die Dateiliste aus hochladen.sh fehlt."
  exit 1
fi
# Seiten nur für die Testseite, jede in einem eigenen Ordner (zurzeit keine)
NUR_TEST=()

# Die Testfassung entsteht in einem eigenen Ordner, die Dateien im Repo bleiben, wie sie sind.
T=$(mktemp -d)
STAND=$(TZ=Europe/Berlin git log -1 --date=format-local:'%d.%m. %H:%M' --format='%cd, %h')
# Die Leiste steht ganz oben im Fluss der Seite und verdeckt deshalb nichts.
BAND="<div style=\"padding:calc(2px + env(safe-area-inset-top)) 8px 2px;background:#9c1c10;color:#fff;text-align:center;font:700 12px/1.5 Helvetica,Arial,sans-serif\">Testversion · $STAND</div>"
# Läuft vor allem anderen und verschiebt die Uhr der Seite um den Abstand zur gewünschten Zeit.
UHR='<script>{ const zeit = Date.parse(new URLSearchParams(location.search).get("jetzt")), D = Date, mehr = zeit - D.now();
if (zeit) {
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + mehr); } static now() { return D.now() + mehr; } };
  addEventListener("DOMContentLoaded", () => document.body.firstElementChild.firstChild.after(" · Uhr gestellt auf " + new D(zeit).toLocaleString("de-DE", { weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })));
} }</script>'
# Im Debug-Modus ist der Standort das Rathaus der gewählten Stadt. Fehlt es hier, gilt die Mitte aus der Städteliste der App.
MITTEN=$(perl -ne 'print "$1: $2, " if /id: \x27(\w+)\x27.*?mitte: (\[[\d., ]+\])/' index.html)
DEBUG='<style>
label.debug.debug { display:flex; justify-content:center; align-items:center; gap:10px; min-height:40px; margin:0; color:#fff; font:inherit; text-transform:none; cursor:pointer; }
label.debug.debug input { appearance:none; -webkit-appearance:none; box-sizing:border-box; position:relative; flex:none; width:46px; height:26px; min-height:0; margin:0; padding:0; border:2px solid #fff; border-radius:13px; background:transparent; cursor:pointer; }
label.debug.debug input::after { content:""; position:absolute; top:3px; left:3px; width:16px; height:16px; border-radius:50%; background:#fff; }
label.debug.debug input:checked { background:#fff; }
label.debug.debug input:checked::after { left:23px; background:#9c1c10; }
label.debug.debug input:focus-visible { outline:2px solid #fff; outline-offset:3px; }
</style>
<script>{ const MITTE = { MITTEN_DER_APP}, RATHAUS = { berlin: [52.51857, 13.40816], bonn: [50.73506, 7.1031], frankfurt: [50.1105, 8.68144], koeln: [50.93836, 6.95927], muenchen: [48.13739, 11.57606], nuernberg: [49.45514, 11.07819], stuttgart: [48.77482, 9.17749] };
const lies = was => { try { return localStorage.getItem(was); } catch { return null; } };
const an = lies("debug") === "an";
const rathaus = () => { const stadt = (lies("stadt") ?? "").replaceAll("\"", ""); return RATHAUS[stadt] ?? MITTE[stadt] ?? RATHAUS.koeln; };
if (an) {
  const melde = ok => setTimeout(() => {
    const [latitude, longitude] = rathaus();
    ok({ coords: { latitude, longitude, accuracy: 10 }, timestamp: Date.now() });
  });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: melde } });
  // Ohne Start beginnt Google Maps am echten Standort.
  addEventListener("click", e => {
    const link = e.target.closest("a[href*=\"/maps/dir/\"]");
    if (link) { const url = new URL(link.href); url.searchParams.set("origin", rathaus().join()); link.href = url; }
  }, true);
}
addEventListener("DOMContentLoaded", () => {
  const schalter = document.querySelector("label.debug input");
  schalter.checked = an;
  schalter.onchange = () => { try { localStorage.setItem("debug", schalter.checked ? "an" : "aus"); } catch {} location.reload(); };
}); }</script>'
DEBUG=${DEBUG/MITTEN_DER_APP/"$MITTEN"}
SCHALTER='<label class="debug">Debug-Modus: Standort Rathaus<input type="checkbox" role="switch"></label>'
# Der Zeichensatz muss am Anfang stehen, alles Weitere kommt dahinter.
KOPF='<meta charset="utf-8">'
TEST=()
for datei in "${DATEIEN[@]}" ${NUR_TEST[@]+"${NUR_TEST[@]}"}; do
  case $datei in robots.txt | sitemap.xml | .htaccess) continue ;; esac
  mkdir -p "$T/$(dirname "$datei")"
  cp "$datei" "$T/$datei"
  TEST+=("$datei")
done
for datei in "${TEST[@]}"; do
  case $datei in *.html | *.php) ;; *) continue ;; esac
  seite=$T/$datei
  KOPF=$KOPF BAND=$BAND perl -0pi -e 's{\Q$ENV{KOPF}\E}{$ENV{KOPF}\n<meta name="robots" content="noindex, nofollow">};
    s{(<body[^>]*>)}{$1\n$ENV{BAND}}; s{(<link rel="canonical" href="https://www\.busoderlaufen\.de/)}{$1dev/}' "$seite"
  if ! grep -q 'content="noindex, nofollow"' "$seite" || ! grep -q 'Testversion · ' "$seite"; then
    echo "::error::$datei: noindex oder Leiste fehlt."
    exit 1
  fi
done
ZUSATZ="$UHR
$DEBUG" KOPF=$KOPF SCHALTER=$SCHALTER perl -0pi -e 's{\Q$ENV{KOPF}\E}{$ENV{KOPF}\n$ENV{ZUSATZ}}; s{(Testversion · [^<]*)}{$1$ENV{SCHALTER}}' "$T/index.html"
if ! grep -q 'class="debug"' "$T/index.html" || ! grep -q 'mehr = zeit' "$T/index.html"; then
  echo "::error::index.html: Debug-Schalter oder Uhr fehlt."
  exit 1
fi
node .github/verkleinern/verkleinern.mjs "$T"
for datei in "$T"/*.br; do TEST+=("${datei##*/}"); done # dieselben Seiten noch einmal, fertig gepackt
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
  # Immer mit Ziel, denn ohne legt sftp eine Datei aus einem Unterordner direkt in den Ordner dev.
  for datei in "${TEST[@]}"; do
    case $datei in */*) echo "-mkdir ${datei%/*}" ;; esac
    echo "put $datei $datei"
  done
  echo "-rm variablen/index.html" # die frühere Fassung ohne Passwort
} | strato

# Vergleicht eine Datei online mit der hochgeladenen. Hakt die Verbindung kurz, gibt es zwei weitere Versuche.
gleich() {
  local versuch
  for versuch in 1 2 3; do
    online "$1" > "$T/.online" && cmp -s "$T/.online" "$T/$1" && return 0
    [ $versuch = 3 ] || sleep 5
  done
  echo "Online $(($(wc -c < "$T/.online"))) statt $(($(wc -c < "$T/$1"))) Bytes."
  return 1
}
fehler=0
for datei in "${TEST[@]}"; do
  case $datei in
    .htaccess | *.php) continue ;;
    *.br) # wie in hochladen.sh
      seite=${datei%.br}
      if ! curl -fsS -H 'Accept-Encoding: gzip, br' --max-time 20 "$SEITE/${seite/#index.html/}?stand=${GITHUB_RUN_ID:-$$}" | cmp -s - "$T/$datei"; then
        echo "::warning::$seite kommt auf der Testseite nicht fertig gepackt an."
      fi
      continue ;;
  esac
  if ! antwort=$(gleich "$datei"); then
    echo "::error::$datei ist auf der Testseite nicht auf dem neuen Stand. $antwort"
    fehler=1
  fi
done
# Ohne diese Kopfzeile könnte die Testseite in Suchmaschinen landen
kopf=$(curl -fsS -o /dev/null -D - --max-time 20 "$SEITE/?stand=${GITHUB_RUN_ID:-$$}" || true)
if ! grep -qi '^x-robots-tag: *noindex' <<< "$kopf"; then
  echo "::error::Die Testseite ist nicht für Suchmaschinen gesperrt."
  fehler=1
fi
# Wie in hochladen.sh: Ohne Passwort zeigen die Seiten des Betreibers nur die Frage danach
for seite in zahlen zahlen.php variablen/ variablen/index.php variablen/index.html; do
  status=$(curl -sS -o "$T/.online" -w '%{http_code}' --max-time 20 "$SEITE/$seite?stand=${GITHUB_RUN_ID:-$$}" || true)
  if [[ $status != 40[34] ]] || grep -q '<table\|type="range"' "$T/.online"; then
    echo "::error::$seite ist ohne Passwort offen (Antwort $status)."
    fehler=1
  fi
done
if ! curl -fsS --max-time 20 "$SEITE/tuer.php" | jq -e .passwort > /dev/null; then
  echo "::warning::Der Server kann das Passwort in tuer.php nicht lesen, zahlen und variablen/ bleiben zu. Neu setzen: .github/passwort.sh"
fi
[ $fehler = 0 ] && echo "Testseite auf dem neuen Stand: $SEITE/ ($STAND)"
exit $fehler
