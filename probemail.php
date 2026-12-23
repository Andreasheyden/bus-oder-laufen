<?php
// Nur für die Testseite und nur vorübergehend: verschickt genau einmal drei Probemails an die Adresse aus dem
// Impressum. So zeigt sich, mit welchem Absender Mails vom Webspace ankommen. Danach kommt die Datei wieder weg.
declare(strict_types=1);

const ABSENDER = 'alarm@busoderlaufen.de';
const ERGEBNIS = __DIR__ . '/probemail.txt';

date_default_timezone_set('Europe/Berlin');
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    exit("Nur per POST.\n");
}
if (is_file(ERGEBNIS)) {
    readfile(ERGEBNIS); // die Probe ist schon gelaufen
    exit;
}
preg_match('/mailto:([^"?]+)/', (string) file_get_contents(dirname(__DIR__) . '/impressum.html'), $treffer);
$an = rawurldecode($treffer[1] ?? '');
if (!filter_var($an, FILTER_VALIDATE_EMAIL)) {
    http_response_code(500);
    exit("Keine Adresse im Impressum gefunden.\n");
}
$sperre = @fopen(ERGEBNIS, 'x'); // legt die Datei an, eine zweite Anfrage zur selben Zeit scheitert hier
if (!$sperre) {
    exit("Läuft schon.\n");
}

$kodiert = fn(string $text) => '=?UTF-8?B?' . base64_encode($text) . '?=';
$von = 'From: ' . $kodiert('Bus oder laufen?') . ' <' . ABSENDER . '>';
$proben = [
    1 => ['eigener Absender, auch im Umschlag', [$von], '-f' . ABSENDER],
    2 => ['eigener Absender', [$von], ''],
    3 => ['Absender, den der Webspace selbst einsetzt', [], ''],
];
$ergebnis = 'Probe vom ' . date('d.m.Y H:i:s') . "\n";
foreach ($proben as $nummer => [$was, $kopf, $umschlag]) {
    $kopf = implode("\r\n", [...$kopf, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64']);
    $text = "Das ist Probemail $nummer von 3 für den Alarm von „Bus oder laufen?“.\r\n\r\nVariante: $was.\r\nDu musst nichts tun.\r\n";
    error_clear_last();
    $angenommen = mail($an, $kodiert("Bus oder laufen? Probemail $nummer von 3"), chunk_split(base64_encode($text)), $kopf, $umschlag);
    $ergebnis .= "$nummer ($was): " . ($angenommen ? 'angenommen' : 'abgelehnt, ' . (error_get_last()['message'] ?? 'ohne Grund')) . "\n";
}
fwrite($sperre, $ergebnis);
fclose($sperre);
echo $ergebnis;
