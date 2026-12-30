// Erinnerungen an Schultagen: Was wird wann verschickt? Bewusst ohne React, damit es einzeln testbar ist.
// Ohne eigenen Server kann die App morgens nicht von selbst rechnen. Deshalb plant sie die nächsten Schultage voraus, laut Fahrplan
// und ab der Adresse zu Hause. iOS verschickt die Mitteilungen dann selbst, auch wenn die App geschlossen ist.
import {
  beginnAm, direktweg, haltestelle, linie, losgehen, LUFT_MIN, minuten, RAD_ZUSCHLAG_S, schulfrei, spaetesteFahrt, uhr,
} from './logik';

export const VORLAUF_MIN = 10; // so lange vor dem Losgehen
const HOECHSTENS = 30; // iOS merkt sich höchstens 64 Mitteilungen je App
const TAGE_VORAUS = 100; // so geht es auch nach den Sommerferien von selbst weiter
const FERN_MS = 8 * 86400000; // so weit weg liegt der nächste Tag mit demselben Schulbeginn nur über Ferien oder einen Feiertag hinweg

// Zeitpunkt in ms: so viele Minuten nach Mitternacht an dem Tag, in dem tag liegt
const am = (tag, min) => (Math.floor(tag / 60000) + min - minuten(uhr(tag))) * 60000;

// Die nächsten Schultage mit eingetragenem Beginn: { beginn: '8:00', um: Zeitpunkt in ms }
export function schultage(beginne, land, jetzt = Date.now()) {
  const tage = [], mittag = am(jetzt, 720); // Vom Mittag aus gezählt verrutscht bei der Zeitumstellung kein Tag.
  for (let i = 0; i <= TAGE_VORAUS && tage.length < HOECHSTENS; i++) {
    const tag = mittag + i * 86400000, beginn = beginnAm(beginne, tag);
    const um = beginn && am(tag, minuten(beginn));
    if (um > jetzt && !schulfrei(land, tag)) tage.push({ beginn, um });
  }
  return tage;
}

// Wann muss man spätestens los? womit: 'fahrt', 'fuss' oder 'rad'. Null, wenn es keinen Weg gibt.
async function start(womit, zuhause, schule, um) {
  const bis = um - LUFT_MIN * 60000;
  if (womit === 'fahrt') {
    const fahrt = await spaetesteFahrt(zuhause.pos, bis, schule);
    if (!fahrt) return null;
    const [erste] = fahrt.fahrten;
    // Für heute steckt eine Verspätung in den Zeiten. Abgezogen stimmt „laut Fahrplan“, auch für die Tage, die diese Zeit übernehmen.
    const spaet = Math.max(0, Date.parse(erste.startTime) - Date.parse(erste.scheduledStartTime)) || 0;
    return { los: losgehen(fahrt) - spaet, text: `Spätestens dann musst du los: ${linie(erste)} um ${uhr(fahrt.ab - spaet)} Uhr ab ${haltestelle(erste.from.name)}, laut Fahrplan. Tippe hier für die Live-Zeiten.` };
  }
  const rad = womit === 'rad';
  const weg = await direktweg(zuhause.pos, schule.pos, rad ? 'BIKE' : 'WALK', undefined, `Schultag ${womit}`);
  return weg && { los: bis - (weg.s + (rad ? RAD_ZUSCHLAG_S : 0)) * 1000, text: `Spätestens dann musst du ${rad ? 'mit dem Rad' : 'zu Fuß'} los, damit du pünktlich in der Schule bist.` };
}

// Alle Mitteilungen der nächsten Schultage: { um, titel, text }. Je Uhrzeit wird nur einmal gerechnet und das für alle Tage übernommen.
// Vorlage ist der erste Tag ab morgen, denn für heute stecken Verspätungen und Ausfälle in den Zeiten. Heute zählt nur, wenn kein Tag mehr folgt
// oder es mit Bus und Bahn für die Vorlage keinen Weg gibt. Das kann vor langen Ferien vorkommen, wenn der Fahrplandienst für den Tag dahinter
// noch keine Fahrten hat oder die Anfrage ablehnt. Dann lieber der Fahrplan von heute als gar keine Mitteilung.
export async function planeSchultage({ womit, zuhause, schule, beginne, land }, jetzt = Date.now()) {
  const wege = {}, plan = [], tage = schultage(beginne, land, jetzt), morgen = am(jetzt, 1440);
  for (const { beginn, um } of tage) {
    if (!(beginn in wege)) {
      let vorlage = tage.find(t => t.beginn === beginn && t.um >= morgen)?.um ?? um;
      const anders = womit === 'fahrt' && vorlage !== um; // Fuß- und Radweg hängen nicht am Tag, ein zweiter Versuch brächte nichts
      const fern = anders && vorlage - um > FERN_MS; // liegt die Vorlage nah, ist ein Fehler eine Störung und kein fehlender Fahrplan
      let weg = await start(womit, zuhause, schule, vorlage).catch(fehler => { if (!fern) throw fehler; return null; });
      if (!weg && anders) weg = await start(womit, zuhause, schule, vorlage = um);
      wege[beginn] = weg && { vorher: vorlage - weg.los, text: weg.text };
    }
    const weg = wege[beginn], los = weg && um - weg.vorher;
    if (los - VORLAUF_MIN * 60000 > jetzt) plan.push({ um: los - VORLAUF_MIN * 60000, titel: `Um ${uhr(los)} Uhr losgehen`, text: weg.text });
  }
  return plan;
}
