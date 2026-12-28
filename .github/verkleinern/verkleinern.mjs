// Macht die Seiten vor dem Hochladen klein: Programm und Stil ohne Kommentare und Einrückungen, mit kurzen Namen.
// Im Repo bleiben sie lesbar. Außerdem bekommt jede Seite eine Regel in den Kopf, nach der nur die Skripte laufen, die
// jetzt darin stehen, erkennbar an ihrer Prüfsumme. Was jemand später einschmuggelt, weist der Browser ab.
// Die Regel steht in der Seite und nicht in .htaccess, damit Seite und Prüfsummen immer zusammenpassen.
// Neben jeder Seite und der Schulliste entsteht außerdem eine fertig gepackte Fassung mit der Endung .br. Die ist kleiner,
// als wenn der Server erst beim Abruf packt. .htaccess gibt sie allen Browsern, die Brotli verstehen.
// Aufruf: node .github/verkleinern/verkleinern.mjs <Ordner mit den Seiten>
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';

const ordner = process.argv[2];
const ZEICHENSATZ = '<meta charset="utf-8">';
// Fehlt terser, etwa weil die Paketverwaltung gerade nicht antwortet, geht die lesbare Fassung online.
const terser = await import('terser').catch(() => null);
if (!terser) console.log('::warning::terser fehlt, das Programm geht lesbar online statt verkleinert.');

async function programm(js, modul) {
  if (!terser) return js;
  return (await terser.minify(js, { module: modul, ecma: 2020, compress: { passes: 2 } })).code;
}

// Texte in Anführungszeichen bleiben, wie sie sind
const TEXT = String.raw`"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'`;
const stil = css => css
  .replace(RegExp(String.raw`(${TEXT})|/\*[\s\S]*?\*/`, 'g'), (_, text) => text ?? '')
  .replace(RegExp(String.raw`(${TEXT})|\s+`, 'g'), (_, text) => text ?? ' ')
  .replace(RegExp(String.raw`(${TEXT})| ?([{};,]) ?|: `, 'g'), (_, text, zeichen) => text ?? zeichen ?? ':')
  .replace(RegExp(String.raw`(${TEXT})|;+\}`, 'g'), (_, text) => text ?? '}')
  .trim();

async function ersetze(seite, muster, wie) {
  const teile = [];
  let ab = 0;
  for (const fund of seite.matchAll(muster)) {
    teile.push(seite.slice(ab, fund.index), await wie(...fund));
    ab = fund.index + fund[0].length;
  }
  return teile.join('') + seite.slice(ab);
}

function packe(name) {
  const gepackt = brotliCompressSync(readFileSync(join(ordner, name)), { params: { [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT } });
  writeFileSync(join(ordner, `${name}.br`), gepackt);
  return kb(gepackt);
}
const kb = inhalt => Math.round(Buffer.byteLength(inhalt) / 1024);

for (const name of readdirSync(ordner).filter(n => n.endsWith('.html'))) {
  const datei = join(ordner, name), vorher = readFileSync(datei, 'utf8'), summen = [];
  let seite = await ersetze(vorher, /<style>([\s\S]*?)<\/style>/g, (_, css) => `<style>${stil(css)}</style>`);
  seite = await ersetze(seite, /<script([^>]*)>([\s\S]*?)<\/script>/g, async (alles, art, js) => {
    if (art.includes('ld+json')) return alles; // Angaben für Suchmaschinen, kein Programm
    const klein = await programm(js, art.includes('module'));
    summen.push(`'sha256-${createHash('sha256').update(klein).digest('base64')}'`);
    return `<script${art}>${klein}</script>`;
  });
  if (seite.split(ZEICHENSATZ).length !== 2) throw new Error(`${name}: ${ZEICHENSATZ} fehlt oder steht mehrmals da`);
  // 'unsafe-inline' gilt nur in Browsern, die noch keine Prüfsummen kennen. Alle anderen überlesen es.
  const regel = `script-src 'unsafe-inline' ${summen.join(' ')}; require-trusted-types-for 'script'; trusted-types seite`;
  seite = seite.replace(ZEICHENSATZ, () => `${ZEICHENSATZ}\n<meta http-equiv="Content-Security-Policy" content="${regel}">`);
  writeFileSync(datei, seite);
  console.log(`${name}: ${kb(vorher)} → ${kb(seite)} KB, gepackt ${packe(name)} KB, ${summen.length} Skripte`);
}
console.log(`schulen.json: gepackt ${packe('schulen.json')} KB`);
