<?php
// Zählt die Nutzung der Web-App als Tagessummen, ohne IP-Adresse, Kennung, Standort oder Ziel.
//   POST  aufruf=1&vergleich=1&route=3   zählt mit, nur von der eigenen Seite
//         abruf_transitous=4             Abrufe bei fremden Diensten, je Dienst
//         fahrplan=1&fahrplan_koeln=1    Ausfälle beim Verkehr zusätzlich je Stadt, die in der App gewählt ist
//   GET   zeigt die letzten 30 Tage, aber nur mit Passwort (tuer.php)
//         ?json  sagt .github/pruefen.mjs ohne Passwort, ob heute etwas auffällt, ohne die Zahlen zu nennen
// Häufen sich Ausfälle, geht eine Mail an die Adresse im Impressum.
declare(strict_types=1);
require __DIR__ . '/tuer.php';

const AUSFAELLE = ['fahrplan', 'live', 'wetter'];
const WERTE = ['aufruf', 'vergleich', 'route', ...AUSFAELLE];
// Ausfälle beim Verkehr kommen zusätzlich je Stadt, etwa fahrplan_koeln. Neue Städte hier eintragen.
const VERKEHR = ['fahrplan', 'live'];
const STAEDTE = ['berlin' => 'Berlin', 'bonn' => 'Bonn', 'frankfurt' => 'Frankfurt', 'koeln' => 'Köln', 'muenchen' => 'München', 'nuernberg' => 'Nürnberg', 'stuttgart' => 'Stuttgart'];
const STAEDTE_SEIT = '22.12.2026';
// Abrufe bei fremden Diensten kommen als abruf_transitous und so weiter. Neue Dienste hier und in index.html eintragen.
const DIENSTE = ['transitous' => 'Transitous', 'openmeteo' => 'Open-Meteo', 'nextbike' => 'nextbike', 'mobidata' => 'MobiData BW'];
const ZEITRAEUME = ['heute' => 1, '7 Tage' => 7, '30 Tage' => 30];
const HOECHSTENS = 100;   // je Wert und Meldung, damit eine einzelne Meldung die Zahlen nicht sprengt
const TAGE = 400;         // so lange bleiben die Summen gespeichert, steht auch in der Datenschutzerklärung
const VIELE_ROUTEN = 500; // ab 720 am Tag bittet Transitous um Absprache, siehe transitous.org/api
const DATEI = ORDNER . '/tage.json';
const ALARM = [
    'fahrplan' => ['Fahrplan fällt aus', 'Transitous war nicht erreichbar, meldete einen Fehler oder lieferte fehlerhafte Daten.'],
    'live' => ['Live-Daten fehlen', 'Es kamen zwar Abfahrten, aber keine der nächsten hatte Live-Daten.'],
    'wetter' => ['Wetter fällt aus', 'Open-Meteo antwortete nicht.'],
];
const ALARM_AB = 5;          // so viele Ausfälle einer Art innerhalb einer Stunde lösen eine Mail aus
const ALARM_RUHE = 6 * 3600; // so lange kommt danach zu dieser Art keine weitere, wie in .github/pruefen.mjs
const ALARM_VON = 'alarm@busoderlaufen.de'; // muss auf die eigene Domain lauten, sonst kommt nichts an (DMARC)
const ALARM_DATEI = ORDNER . '/alarm.json';

function lies(): array
{
    return is_file(DATEI) ? json_decode((string) file_get_contents(DATEI), true, 8, JSON_THROW_ON_ERROR) : [];
}

// Alle Schlüssel für Ausfälle je Stadt: fahrplan_berlin bis live_stuttgart
function jeStadt(): array
{
    $schluessel = [];
    foreach (VERKEHR as $art) {
        foreach (array_keys(STAEDTE) as $stadt) {
            $schluessel[] = "{$art}_$stadt";
        }
    }
    return $schluessel;
}

// Alle Schlüssel für Abrufe je Dienst: abruf_transitous bis abruf_mobidata
function jeDienst(): array
{
    return array_map(fn($dienst) => "abruf_$dienst", array_keys(DIENSTE));
}

function zaehle(array $werte): void
{
    ordnerAnlegen();
    $sperre = fopen(ORDNER . '/sperre', 'c');
    flock($sperre, LOCK_EX); // gleichzeitige Meldungen nacheinander
    $tage = lies();
    $heute = date('Y-m-d');
    foreach ($werte as $was => $anzahl) {
        $tage[$heute][$was] = ($tage[$heute][$was] ?? 0) + $anzahl;
    }
    $ab = date('Y-m-d', strtotime('-' . TAGE . ' days'));
    $tage = array_filter($tage, fn($tag) => $tag >= $ab, ARRAY_FILTER_USE_KEY);
    $json = json_encode($tage);
    if (file_put_contents(DATEI . '.neu', $json) === strlen($json)) {
        rename(DATEI . '.neu', DATEI); // erst austauschen, wenn alles geschrieben ist
    }
    alarmiere($werte, $tage[$heute]);
    flock($sperre, LOCK_UN);
}

// Zählt die Ausfälle je Art und Stunde und verschickt bei zu vielen eine Mail. Läuft unter der Sperre von zaehle().
function alarmiere(array $werte, array $heute): void
{
    $arten = array_intersect(AUSFAELLE, array_keys($werte));
    if (!$arten) {
        return;
    }
    $stand = is_file(ALARM_DATEI) ? json_decode((string) file_get_contents(ALARM_DATEI), true) ?? [] : [];
    foreach ($arten as $art) {
        $lage = $stand[$art] ?? ['seit' => 0, 'anzahl' => 0, 'mail' => 0];
        if (time() - $lage['seit'] >= 3600) {
            $lage = ['seit' => time(), 'anzahl' => 0] + $lage; // eine neue Stunde beginnt
        }
        $lage['anzahl'] += $werte[$art];
        if ($lage['anzahl'] >= ALARM_AB && time() - $lage['mail'] >= ALARM_RUHE && maile($art, $lage['anzahl'], $heute)) {
            $lage['mail'] = time(); // klappt der Versand nicht, versucht es die nächste Meldung noch einmal
        }
        $stand[$art] = $lage;
    }
    file_put_contents(ALARM_DATEI, json_encode($stand));
}

function maile(string $art, int $anzahl, array $heute): bool
{
    preg_match('/mailto:([^"?]+)/', (string) file_get_contents(__DIR__ . '/impressum.html'), $treffer);
    $an = rawurldecode($treffer[1] ?? '');
    if (!filter_var($an, FILTER_VALIDATE_EMAIL)) {
        error_log('Alarm: keine Adresse im Impressum gefunden');
        return false;
    }
    [$titel, $grund] = ALARM[$art];
    $orte = [];
    foreach (STAEDTE as $stadt => $name) {
        $zahl = $heute["{$art}_$stadt"] ?? 0;
        if ($zahl) {
            $orte[] = "$name $zahl";
        }
    }
    $text = "$grund\n\nMeldungen aus der Web-App in der letzten Stunde: $anzahl\n"
        . ($orte ? 'Heute nach Stadt: ' . implode(', ', $orte) . "\n" : '')
        . "\nApp öffnen: https://www.busoderlaufen.de/\nZahlen ansehen: https://www.busoderlaufen.de/zahlen\n"
        . "\nZu diesem Ausfall kommt frühestens in sechs Stunden wieder eine Mail. Antworten auf diese Mail kommen nicht an.\n";
    $kodiert = fn(string $zeile) => '=?UTF-8?B?' . base64_encode($zeile) . '?=';
    $kopf = [
        'From: ' . $kodiert('Bus oder laufen?') . ' <' . ALARM_VON . '>',
        'Auto-Submitted: auto-generated',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    // Mit -f steht die eigene Domain auch im Umschlag. Bei der Probe am 23.12.2026 kam nur diese Fassung an.
    return mail($an, $kodiert("Bus oder laufen? $titel"), chunk_split(base64_encode($text)), implode("\r\n", $kopf), '-f' . ALARM_VON);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && !isset($_POST['passwort'])) {
    $eigene = '://' . $_SERVER['HTTP_HOST'];
    if (substr($_SERVER['HTTP_ORIGIN'] ?? '', -strlen($eigene)) !== $eigene) {
        http_response_code(403);
        exit;
    }
    $werte = [];
    foreach ([...WERTE, ...jeDienst(), ...jeStadt()] as $was) {
        $anzahl = filter_var($_POST[$was] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
        if ($anzahl) {
            $werte[$was] = min($anzahl, HOECHSTENS);
        }
    }
    // Suchmaschinen und Prüfprogramme sind keine Nutzung.
    $automat = preg_match('/bot|crawl|spider|headless|lighthouse/i', $_SERVER['HTTP_USER_AGENT'] ?? 'bot');
    if ($werte && !$automat) {
        zaehle($werte);
    }
    http_response_code(204);
    exit;
}

$tage = lies();
if (isset($_GET['json'])) {
    $heute = ($tage[date('Y-m-d')] ?? []) + array_fill_keys(WERTE, 0);
    $ausfaelle = $heute['fahrplan'] + $heute['live'];
    header('Content-Type: application/json');
    echo json_encode([
        'heute' => date('Y-m-d'),
        'vieleAusfaelle' => $ausfaelle >= 10 && $ausfaelle > $heute['vergleich'] / 4,
        'vieleRouten' => $heute['route'] >= VIELE_ROUTEN,
    ]);
    exit;
}
tuer();

$erster = $tage ? min(array_keys($tage)) : date('Y-m-d');
$zeilen = '';
$abrufZeilen = '';
$staedte = []; // je Schlüssel aus jeStadt() und Zeitraum
$summen = ['Aufrufe heute' => 0, 'in 7 Tagen' => 0, 'in 30 Tagen' => 0];
for ($i = 0; $i < 30; $i++) {
    $zeit = strtotime("-$i days");
    $tag = date('Y-m-d', $zeit);
    if ($tag < $erster) {
        break;
    }
    $werte = $tage[$tag] ?? [];
    foreach (jeStadt() as $was) {
        foreach (ZEITRAEUME as $zeitraum => $tageZahl) {
            if ($i < $tageZahl) {
                $staedte[$was][$zeitraum] = ($staedte[$was][$zeitraum] ?? 0) + ($werte[$was] ?? 0);
            }
        }
    }
    $aufrufe = $werte['aufruf'] ?? 0;
    $summen['in 30 Tagen'] += $aufrufe;
    $summen['in 7 Tagen'] += $i < 7 ? $aufrufe : 0;
    $summen['Aufrufe heute'] += $i === 0 ? $aufrufe : 0;
    $kopf = '<tr><th scope="row">' . ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][(int) date('w', $zeit)] . date(' d.m.', $zeit) . '</th>';
    $zeilen .= $kopf;
    foreach (WERTE as $was) {
        $wert = $werte[$was] ?? 0;
        $auffaellig = $was === 'route' ? $wert >= VIELE_ROUTEN : $wert && in_array($was, AUSFAELLE, true);
        $zeilen .= '<td' . ($auffaellig ? ' class="auffaellig"' : '') . ">$wert</td>";
    }
    $zeilen .= "</tr>\n";
    $abrufe = array_map(fn($was) => $werte[$was] ?? 0, jeDienst());
    if (array_sum($abrufe)) { // Tage vor der Zählung fehlen, statt als 0 dazustehen
        $abrufZeilen .= $kopf . '<td>' . implode('</td><td>', [...$abrufe, array_sum($abrufe)]) . "</td></tr>\n";
    }
}
$stadtZeilen = '';
foreach (STAEDTE as $stadt => $name) {
    $stadtZeilen .= "<tr><th scope=\"row\">$name</th>";
    foreach (VERKEHR as $art) {
        foreach (array_keys(ZEITRAEUME) as $zeitraum) {
            $wert = $staedte["{$art}_$stadt"][$zeitraum] ?? 0;
            $stadtZeilen .= '<td' . ($wert ? ' class="auffaellig"' : '') . ">$wert</td>";
        }
    }
    $stadtZeilen .= "</tr>\n";
}
?>
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" type="image/png" href="icon.png">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1a1d2f" media="(prefers-color-scheme: dark)">
<title>Nutzung der Web-App · Bus oder laufen?</title>
<style>
  :root { color-scheme:light dark; --navy:#000040; --grau:#e6ebed; --karte:#fff; --text:#505050; --linie:#b8c2c8; --rot:#9b1c1c; --schmal:Oswald,"Avenir Next Condensed","Roboto Condensed","sans-serif-condensed","Arial Narrow",sans-serif; }
  @media (prefers-color-scheme:dark) { :root { --navy:#e8ebff; --grau:#0d0f1c; --karte:#1a1d2f; --text:#c4c8d8; --linie:#4d5370; --rot:#ffa196; } }
  * { box-sizing:border-box; }
  body { margin:0; min-height:100dvh; background:var(--grau); color:var(--text); font:16px/1.55 Helvetica,Arial,sans-serif; }
  header { background:var(--karte); box-shadow:0 0 12px rgba(0,0,64,.14); padding:calc(16px + env(safe-area-inset-top)) 20px 14px; }
  header a { display:block; width:100%; max-width:600px; margin:auto; color:var(--navy); font:500 24px/1.3 var(--schmal); text-decoration:none; }
  main { max-width:640px; margin:0 auto; padding:24px 20px; }
  h1 { margin:0 0 16px; color:var(--navy); font:500 32px/1.25 var(--schmal); }
  dl { display:flex; gap:8px; margin:0 0 20px; }
  dl div { flex:1; display:flex; flex-direction:column; justify-content:space-between; padding:10px; background:var(--karte); }
  dt { font-size:13px; }
  dd { margin:0; color:var(--navy); font:500 28px/1.3 var(--schmal); }
  .breit { overflow-x:auto; background:var(--karte); }
  table { width:100%; border-collapse:collapse; font-size:12.5px; font-variant-numeric:tabular-nums; }
  th, td { padding:7px 2px; border-top:1px solid var(--grau); text-align:right; white-space:nowrap; }
  th:first-child { padding-left:10px; text-align:left; } td:last-child, thead th:last-child { padding-right:10px; }
  thead th { padding-block:0; border:0; color:var(--navy); font-size:11px; vertical-align:bottom; }
  thead tr:first-child th { padding-top:8px; } thead tr:last-child th { padding-top:3px; padding-left:2px; text-align:right; }
  thead tr:only-child th { padding-top:8px; } thead tr:only-child th:first-child { padding-left:10px; text-align:left; }
  thead th[colspan] { padding-left:10px; text-align:center; }
  thead th[colspan] span { display:block; padding-bottom:2px; border-bottom:1px solid var(--linie); }
  tbody th { font-weight:normal; }
  .auffaellig { color:var(--rot); font-weight:bold; }
  h2 { margin:28px 0 10px; color:var(--navy); font:500 22px/1.3 var(--schmal); }
  p { margin:16px 0 0; font-size:14px; }
</style>
</head>
<body>
<header><a href="./">‹ Bus oder laufen?</a></header>
<main>
<h1>Nutzung der Web-App</h1>
<dl>
<?php foreach ($summen as $zeitraum => $summe) { ?>
<div><dt><?= $zeitraum ?></dt><dd><?= $summe ?></dd></div>
<?php } ?>
</dl>
<div class="breit"><table>
<thead>
<tr><th scope="col" rowspan="2">Tag</th><th scope="col" rowspan="2">Aufrufe</th><th scope="col" rowspan="2">Vergleiche</th><th scope="col" rowspan="2">Routen</th><th scope="colgroup" colspan="3"><span>Ausfälle</span></th></tr>
<tr><th scope="col">Fahrplan</th><th scope="col">Live</th><th scope="col">Wetter</th></tr>
</thead>
<tbody>
<?= $zeilen ?>
</tbody>
</table></div>
<h2>Abrufe bei fremden Diensten</h2>
<div class="breit"><table>
<thead>
<tr><th scope="col">Tag</th><?php foreach (DIENSTE as $name) { ?><th scope="col"><?= str_replace(['-', ' '], ['-<br>', '<br>'], $name) ?></th><?php } ?><th scope="col">Zusammen</th></tr>
</thead>
<tbody>
<?= $abrufZeilen ?: '<tr><th scope="row" colspan="' . (count(DIENSTE) + 2) . '">Noch keine gezählt</th></tr>' ?>
</tbody>
</table></div>
<h2>Ausfälle Verkehr nach Stadt</h2>
<div class="breit"><table>
<thead>
<tr><th scope="col" rowspan="2">Stadt</th><th scope="colgroup" colspan="3"><span>Fahrplan</span></th><th scope="colgroup" colspan="3"><span>Live</span></th></tr>
<tr><th scope="col">heute</th><th scope="col">7 Tage</th><th scope="col">30 Tage</th><th scope="col">heute</th><th scope="col">7 Tage</th><th scope="col">30 Tage</th></tr>
</thead>
<tbody>
<?= $stadtZeilen ?>
</tbody>
</table></div>
<p><b>Aufrufe:</b> So oft wurde die Web-App geöffnet oder nach einer halben Stunde Pause wieder hervorgeholt. Wie viele verschiedene Menschen das sind, wird nicht erfasst.</p>
<p><b>Vergleiche und Routen:</b> Eine offene App rechnet etwa alle zwei Minuten neu. Beim Öffnen fragt sie dafür bis zu sechs Routen bei Transitous ab, danach meist nur eine. Ab 720 am Tag bittet Transitous um Absprache.</p>
<p><b>Abrufe bei fremden Diensten:</b> So oft hat die Web-App dort Daten geholt, gezählt seit Januar 2027. Transitous liefert die Routen, die Adresssuche und den Straßennamen zum Standort, Open-Meteo das Wetter. Freie Leihräder kommen von nextbike, in Frankfurt von MobiData BW. Open-Meteo ist bis 10.000 Abrufe am Tag kostenlos.</p>
<p><b>Ausfälle:</b> Bei „Fahrplan“ war die Fahrplanauskunft Transitous nicht erreichbar, meldete einen Fehler oder lieferte fehlerhafte Daten. Bei „Live“ kamen zwar Abfahrten, aber keine der nächsten hatte Live-Daten. Beides sind Ausfälle beim Verkehr. Bei „Wetter“ antwortete Open-Meteo nicht. Hatte das Gerät selbst kein Internet, zählt das nicht. Ab <?= ALARM_AB ?> Ausfällen einer Art in einer Stunde verschickt die Website eine Mail an den Betreiber.</p>
<p><b>Nach Stadt:</b> Gezählt wird die Stadt, die in der App gewählt ist, seit dem <?= STAEDTE_SEIT ?>. Ältere Ausfälle stehen nur oben in den Tagessummen.</p>
<p>Die iPhone-App zählt hier nicht mit. Ihre Zahlen stehen in App Store Connect unter „Analytics“.</p>
</main>
</body>
</html>
