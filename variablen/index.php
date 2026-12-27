<?php require __DIR__ . '/../tuer.php'; tuer(); ?>
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" type="image/png" href="../icon.png">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1a1d2f" media="(prefers-color-scheme: dark)">
<title>Eigenes Tempo · Bus oder laufen?</title>
<!-- Nur mit Passwort, nirgends verlinkt, nicht in der Sitemap, nicht in Suchmaschinen. Die App liest das Tempo aus demselben Speicher. -->
<meta name="robots" content="noindex">
<style>
  :root { color-scheme:light dark; --navy:#000040; --grau:#e6ebed; --karte:#fff; --text:#505050; --knopf:#000040; --gold:#c49922; --rand:#7d878c; --schmal:Oswald,"Avenir Next Condensed","Roboto Condensed","sans-serif-condensed","Arial Narrow",sans-serif; }
  @media (prefers-color-scheme:dark) { :root { --navy:#e8ebff; --grau:#0d0f1c; --karte:#1a1d2f; --text:#c4c8d8; --knopf:#4a57cc; --gold:#d6aa34; --rand:#8087a5; } .dunkles { filter:invert(1) hue-rotate(180deg); } }
  * { box-sizing:border-box; }
  body { margin:0; min-height:100dvh; background:var(--grau); color:var(--text); font:16px/1.55 Helvetica,Arial,sans-serif; display:flex; flex-direction:column; }
  header { background:var(--karte); box-shadow:0 0 12px rgba(0,0,64,.14); padding:calc(16px + env(safe-area-inset-top)) 20px 14px; }
  header a { display:block; width:100%; max-width:600px; margin:auto; color:var(--navy); font:500 24px/1.3 var(--schmal); text-decoration:none; }
  main { flex:1; width:100%; max-width:640px; margin:0 auto; padding:24px 20px; overflow-wrap:break-word; }
  h1, h2 { color:var(--navy); font-family:var(--schmal); font-weight:500; line-height:1.25; }
  h1 { margin:0 0 16px; font-size:32px; }
  h2 { margin:28px 0 6px; font-size:21px; }
  p { margin:0 0 12px; }
  a { color:var(--navy); }
  .regler { margin:0 0 8px; padding:14px 16px 12px; background:var(--karte); }
  .regler label { display:flex; align-items:baseline; justify-content:space-between; gap:12px; color:var(--navy); font-weight:bold; }
  .regler output { font:500 26px/1.2 var(--schmal); white-space:nowrap; }
  .regler input { display:block; width:100%; height:32px; margin:8px 0 2px; accent-color:var(--navy); cursor:pointer; }
  .regler small { display:block; font-size:13px; }
  .knopf { display:flex; align-items:center; justify-content:center; width:100%; min-height:46px; margin:12px 0 0; padding:8px 14px; border:1px solid var(--rand); border-radius:0;
           background:var(--karte); color:var(--navy); font:700 15px/1.3 Helvetica,Arial,sans-serif; text-decoration:none; cursor:pointer; }
  .knopf:disabled { opacity:.45; cursor:default; }
  .fertig { min-height:60px; border:0; border-bottom:5px solid var(--gold); background:var(--knopf); color:#fff; font:500 20px var(--schmal); text-transform:uppercase; letter-spacing:.04em; }
  .knopf:focus-visible, .regler input:focus-visible { outline:3px solid var(--gold); outline-offset:3px; }
  #status { min-height:1.55em; margin:10px 0 0; font-size:14px; }
  footer { padding:10px 20px calc(14px + env(safe-area-inset-bottom)); background:var(--karte); font-size:14px; }
  footer nav, footer nav span { display:flex; flex-wrap:wrap; justify-content:center; column-gap:14px; }
  footer a { padding:8px 4px; }
</style>
</head>
<body>
<header><a href="../">‹ Bus oder laufen?</a></header>
<main>
<h1>Eigenes Tempo</h1>
<p>Stell ein, wie schnell du gehst und Rad fährst. Die Website rechnet dann alle Wege mit deinem Tempo, auch die Fußwege zur Haltestelle und von dort zum Ziel.</p>

<div class="regler">
  <label for="gehen"><span>🚶 Zu Fuß</span><output id="gehen-wert" for="gehen"></output></label>
  <input id="gehen" type="range" min="3" max="7" step="0.1" aria-describedby="gehen-hinweis">
  <small id="gehen-hinweis"></small>
</div>
<div class="regler">
  <label for="rad"><span><span class="dunkles">🚲</span> Fahrrad</span><output id="rad-wert" for="rad"></output></label>
  <input id="rad" type="range" min="8" max="30" step="1" aria-describedby="rad-hinweis">
  <small id="rad-hinweis"></small>
</div>
<button type="button" id="standard" class="knopf">Auf Standard zurücksetzen</button>
<p id="status" role="status"></p>
<a class="knopf fertig" href="../">Fertig</a>

<h2>So findest du dein Tempo</h2>
<p>Miss, wie lange du für einen Weg brauchst, dessen Länge du kennst. Die Länge deines Schulwegs steht in der App auf der Karte „Zu Fuß“. Ein Kilometer in 12 Minuten sind 5 km/h, mit dem Rad in 4 Minuten 15 km/h.</p>

<h2>Was sich ändert</h2>
<p>Die App rechnet die Zeiten zu Fuß und mit dem Rad neu. Bei Bus und Bahn ändern sich die Fußwege, und manchmal schlägt sie eine andere Verbindung vor, weil du eine frühere noch erreichst. Fürs Auf- und Abschließen des Rads rechnet sie weiter 2 Minuten.</p>

<h2>Wo es gilt</h2>
<p>Dein Tempo gilt nur in diesem Browser. Die iPhone-App rechnet weiter mit dem Standard des Fahrplandienstes Transitous: 4,3 km/h zu Fuß und 15 km/h mit dem Rad.</p>
</main>
<footer><nav aria-label="Weitere Seiten"><span><a href="../hilfe.html">Hilfe</a><a href="mailto:andreasheyden%2B2@gmail.com?subject=Feedback%20zu%20Bus%20oder%20laufen%3F%20(Web-App)">Feedback</a><a href="../ueber.html">Über die App</a><a href="https://www.instagram.com/busoderlaufen/">Instagram</a></span><span><a href="../impressum.html">Impressum</a><a href="../datenschutz.html">Datenschutz</a></span></nav></footer>

<script>
// Dieselben Werte wie TEMPO in ../index.html. Gespeichert wird nur, was vom Standard abweicht.
const TEMPO = { gehen: { standard: 4.3, von: 3, bis: 7 }, rad: { standard: 15, von: 8, bis: 30 } };
const SCHLUESSEL = 'tempo';
const $ = id => document.getElementById(id);
const kmh = (art, wert) => `${wert.toFixed(art === 'gehen' ? 1 : 0).replace('.', ',')} km/h`;

function lade() {
  try {
    const t = JSON.parse(localStorage.getItem(SCHLUESSEL));
    return t && typeof t === 'object' ? t : {};
  } catch { return {}; }
}
function speichere(t) {
  try {
    if (Object.keys(t).length) localStorage.setItem(SCHLUESSEL, JSON.stringify(t));
    else localStorage.removeItem(SCHLUESSEL);
    return true;
  } catch { return false; }
}
function eigen(t, art) {
  const { von, bis } = TEMPO[art];
  return typeof t[art] === 'number' && t[art] >= von && t[art] <= bis;
}
function zeige() {
  const t = lade();
  for (const [art, { standard }] of Object.entries(TEMPO)) {
    const wert = eigen(t, art) ? t[art] : standard;
    $(art).value = wert;
    $(`${art}-wert`).textContent = kmh(art, wert);
    $(`${art}-hinweis`).textContent = eigen(t, art) ? `Dein Wert. Standard: ${kmh(art, standard)}` : 'Standard';
  }
  $('standard').disabled = !Object.keys(TEMPO).some(art => eigen(t, art));
}

for (const art of Object.keys(TEMPO)) {
  // Beim Schieben nur anzeigen, beim Loslassen speichern
  $(art).addEventListener('input', () => { $(`${art}-wert`).textContent = kmh(art, Number($(art).value)); });
  $(art).addEventListener('change', () => {
    const t = lade();
    const wert = Math.round(Number($(art).value) * 10) / 10;
    if (wert === TEMPO[art].standard) delete t[art];
    else t[art] = wert;
    $('status').textContent = speichere(t) ? 'Gespeichert. Die nächste Berechnung nutzt dein Tempo.'
      : 'Dieser Browser speichert nichts, etwa im privaten Modus.';
    zeige();
  });
}
$('standard').addEventListener('click', () => {
  const t = lade();
  for (const art of Object.keys(TEMPO)) delete t[art];
  $('status').textContent = speichere(t) ? 'Zurückgesetzt. Es gilt wieder der Standard.' : 'Dieser Browser speichert nichts, etwa im privaten Modus.';
  zeige();
});
// Falls die Seite in einem zweiten Tab offen ist oder aus dem Zwischenspeicher zurückkommt
addEventListener('storage', e => { if (e.key === SCHLUESSEL || e.key === null) zeige(); });
addEventListener('pageshow', zeige);
zeige();
</script>
</body>
</html>
