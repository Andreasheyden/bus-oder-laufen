<?php
// Die Tür vor den Seiten, die nur der Betreiber braucht: zahlen.php und variablen/. Sie fragt nach einem Passwort.
// Im öffentlichen Code steht es nicht. PASSWORT ist sein Hash, verschlüsselt für den Schlüssel des Servers. Den legt
// der Server beim ersten Aufruf selbst an, in zahlen-daten/, wo ihn niemand abrufen kann.
// Neues Passwort setzen: .github/passwort.sh
//   GET tuer.php   sagt, ob ein Passwort eingerichtet ist, und nennt den öffentlichen Schlüssel
declare(strict_types=1);

const PASSWORT = 'g/aHVwDSnx8ODFK/5N22+wrFpoAdjk9WMdKzq+sjmf6L97juWBDbA7ZGEYiSRDfEWcYkGXeFLU5n0kN69Xb5jNp5zlkz/SnjPrZ61FNitiHgyX+Ywlr29Sm+8Mtzv0I5s558SVodR30VP3PnXG8Zd3iZn0AZNYW4Z/+IzI7jNJ+U8mZW1WWZ7VQInc1+My8C2/EMD+IX1S3EVP+w/Fqx9u4fWLll0KCLdC1U81drUaNhKeWHcLNmNn3yi9TANzTZVbq1kocw+vQoQpZXp1/cUQQyMjES4P0X9fv0W8vuDFaRYhxv+gWtRY1m0ubljbL1M5asQJHtYr739D5mmHag17/iKMt5kUvmoYR65JVTXu2ciMTLTwoBqAZav7OsJZqVuOW157LcJu6wlHRdbrGHZdFKN6UAMXBpUzWfO/ASicUOs3IHMbooNt9swPmWds+5VDW8bkV+1Fcpdr0/Bt0POfY0KDL6Iywl/XMu7Y/UwtCqwg2EIgaup+bEnxDM2YCE';
const ANGEMELDET = 30 * 86400; // so lange gilt die Anmeldung nach dem letzten Besuch
const VERSUCHE = 10;           // so viele falsche Passwörter in einer Stunde, danach ist bis zu ihrem Ende Pause

// Die Testseite /dev/ nutzt den Ordner der echten Seite mit. So zeigt sie dieselben Zahlen, und ein Passwort gilt für beide.
define('TESTSEITE', basename(__DIR__) === 'dev');
define('ORDNER', (TESTSEITE ? dirname(__DIR__) : __DIR__) . '/zahlen-daten');

date_default_timezone_set('Europe/Berlin');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function ordnerAnlegen(): void
{
    if (!is_dir(ORDNER)) {
        @mkdir(ORDNER, 0700);
        file_put_contents(ORDNER . '/.htaccess', "Require all denied\n");
    }
}

// Der geheime Schlüssel des Servers
function schluessel(): string
{
    ordnerAnlegen();
    $datei = fopen(ORDNER . '/schluessel.pem', 'c+');
    flock($datei, LOCK_EX); // zwei gleichzeitige erste Aufrufe sollen nicht zwei Schlüssel anlegen
    $pem = (string) stream_get_contents($datei);
    if ($pem === '') {
        openssl_pkey_export(openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_RSA, 'private_key_bits' => 3072]), $pem);
        fwrite($datei, $pem);
    }
    return $pem;
}

// Kann der Server PASSWORT nicht entschlüsseln, bleibt die Tür zu.
function passwortHash(): ?string
{
    $lesbar = PASSWORT !== '' && openssl_private_decrypt(base64_decode(PASSWORT), $hash, schluessel(), OPENSSL_PKCS1_OAEP_PADDING);
    return $lesbar && password_get_info($hash)['algo'] ? $hash : null;
}

// Prüft ein eingegebenes Passwort und gibt zurück, was dagegen spricht. Leer heißt: Es stimmt.
// Die falschen Versuche zählen für alle zusammen, denn dafür braucht es keine IP-Adresse. Wer angemeldet ist, bleibt es.
function pruefe(string $eingabe, string $hash): string
{
    $datei = fopen(ORDNER . '/versuche.json', 'c+');
    flock($datei, LOCK_EX); // einer nach dem anderen, sonst ließe sich die Grenze mit gleichzeitigen Versuchen umgehen
    $stand = json_decode((string) stream_get_contents($datei), true) ?? ['seit' => 0, 'falsch' => 0];
    if (time() - $stand['seit'] >= 3600) {
        $stand = ['seit' => time(), 'falsch' => 0];
    }
    if ($stand['falsch'] >= VERSUCHE) {
        return 'Zu viele falsche Versuche. Weiter geht es um ' . date('H:i', $stand['seit'] + 3660) . ' Uhr.';
    }
    if (password_verify($eingabe, $hash)) {
        return '';
    }
    $stand['falsch']++;
    ftruncate($datei, 0);
    rewind($datei);
    fwrite($datei, json_encode($stand));
    return 'Das Passwort stimmt nicht.';
}

// Unterschreibt, bis wann die Anmeldung gilt. Mit einem neuen Passwort enden alle früheren Anmeldungen.
function siegel(string $bis, string $hash): string
{
    return hash_hmac('sha256', $bis, schluessel() . $hash);
}

function angemeldet(string $hash): bool
{
    $zugang = $_COOKIE['zugang'] ?? '';
    [$bis, $siegel] = explode('.', is_string($zugang) ? $zugang : '', 2) + ['', ''];
    return ctype_digit($bis) && (int) $bis > time() && hash_equals(siegel($bis, $hash), $siegel);
}

// Steht am Anfang jeder geschützten Seite. Ohne Anmeldung kommt statt der Seite die Frage nach dem Passwort.
function tuer(): void
{
    $hash = passwortHash();
    $eingabe = $_POST['passwort'] ?? null;
    $meldung = $hash ? '' : 'Es ist noch kein Passwort eingerichtet.';
    if ($hash && is_string($eingabe)) {
        $meldung = pruefe($eingabe, $hash);
    }
    if ($hash && $meldung === '' && (is_string($eingabe) || angemeldet($hash))) {
        $bis = time() + ANGEMELDET;
        setcookie('zugang', $bis . '.' . siegel((string) $bis, $hash), ['expires' => $bis, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
        if (!is_string($eingabe)) {
            return;
        }
        header('Location: /' . ltrim($_SERVER['REQUEST_URI'], '/'), true, 303); // neu laden fragt so nicht nach dem Formular
        exit;
    }
    http_response_code(403);
    $start = TESTSEITE ? '/dev/' : '/';
    ?>
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" type="image/png" href="<?= $start ?>icon.png">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1a1d2f" media="(prefers-color-scheme: dark)">
<title>Geschützte Seite · Bus oder laufen?</title>
<style>
  :root { color-scheme:light dark; --navy:#000040; --grau:#e6ebed; --karte:#fff; --text:#505050; --rand:#7d878c; --knopf:#000040; --gold:#c49922; --rot:#9b1c1c; --schmal:Oswald,"Avenir Next Condensed","Roboto Condensed","sans-serif-condensed","Arial Narrow",sans-serif; }
  @media (prefers-color-scheme:dark) { :root { --navy:#e8ebff; --grau:#0d0f1c; --karte:#1a1d2f; --text:#c4c8d8; --rand:#8087a5; --knopf:#4a57cc; --gold:#d6aa34; --rot:#ffa196; } }
  * { box-sizing:border-box; }
  body { margin:0; min-height:100dvh; background:var(--grau); color:var(--text); font:16px/1.55 Helvetica,Arial,sans-serif; }
  header { background:var(--karte); box-shadow:0 0 12px rgba(0,0,64,.14); padding:calc(16px + env(safe-area-inset-top)) 20px 14px; }
  header a { display:block; width:100%; max-width:600px; margin:auto; color:var(--navy); font:500 24px/1.3 var(--schmal); text-decoration:none; }
  main { max-width:640px; margin:0 auto; padding:24px 20px; }
  h1 { margin:0 0 8px; color:var(--navy); font:500 32px/1.25 var(--schmal); }
  p { margin:0; }
  form { max-width:360px; margin:24px 0 0; }
  label { display:block; margin:0 0 6px; color:var(--navy); font-weight:bold; }
  input { display:block; width:100%; min-height:52px; padding:0 14px; border:1px solid var(--rand); border-radius:0; background:var(--karte); color:var(--navy); font:inherit; -webkit-appearance:none; appearance:none; }
  .meldung { margin:12px 0 0; color:var(--rot); font-weight:bold; }
  button { display:block; width:100%; min-height:60px; margin:16px 0 0; padding:0 14px; border:0; border-bottom:5px solid var(--gold); border-radius:0; background:var(--knopf); color:#fff; font:500 20px var(--schmal); text-transform:uppercase; letter-spacing:.04em; cursor:pointer; }
  input:focus-visible, button:focus-visible, a:focus-visible { outline:3px solid var(--gold); outline-offset:3px; }
</style>
</head>
<body>
<header><a href="<?= $start ?>">‹ Bus oder laufen?</a></header>
<main>
<h1>Nur mit Passwort</h1>
<p>Diese Seite ist für den Betreiber der App.</p>
<form method="post">
<label for="passwort">Passwort</label>
<input type="password" id="passwort" name="passwort" autocomplete="current-password" required autofocus<?= $meldung ? ' aria-describedby="meldung"' : '' ?>>
<?php if ($meldung) { ?>
<p class="meldung" id="meldung" role="alert"><?= $meldung ?></p>
<?php } ?>
<button>Öffnen</button>
</form>
</main>
</body>
</html>
<?php
    exit;
}

if (basename($_SERVER['SCRIPT_FILENAME']) === 'tuer.php') {
    header('Content-Type: application/json');
    $oeffentlich = openssl_pkey_get_details(openssl_pkey_get_private(schluessel()))['key'];
    echo json_encode(['passwort' => passwortHash() !== null, 'schluessel' => $oeffentlich]);
}
