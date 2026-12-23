// Erinnerungen an Schultagen: Was wird wann verschickt? Bewusst ohne React, damit es einzeln testbar ist.
// Ohne eigenen Server kann die App morgens nicht von selbst rechnen. Deshalb plant sie die nächsten Schultage voraus, laut Fahrplan
// und ab der Adresse zu Hause. iOS verschickt die Mitteilungen dann selbst, auch wenn die App geschlossen ist.
import {
  beginnAm, direktweg, haltestelle, linie, losgehen, LUFT_MIN, minuten, RAD_ZUSCHLAG_S, schulfrei, spaetesteFahrt, uhr,
} from './logik';

export const VORLAUF_MIN = 10; // so lange vor dem Losgehen
const HOECHSTENS = 30; // iOS merkt sich höchstens 64 Mitteilungen je App
const TAGE_VORAUS = 100; // so geht es auch nach den Sommerferien von selbst weiter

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
    return { los: losgehen(fahrt), text: `Spätestens dann musst du los: ${linie(erste)} um ${uhr(fahrt.ab)} Uhr ab ${haltestelle(erste.from.name)}, laut Fahrplan. Tippe hier für die Live-Zeiten.` };
  }
  const rad = womit === 'rad';
  const weg = await direktweg(zuhause.pos, schule.pos, rad ? 'BIKE' : 'WALK', undefined, `Schultag ${womit}`);
  return weg && { los: bis - (weg.s + (rad ? RAD_ZUSCHLAG_S : 0)) * 1000, text: `Spätestens dann musst du ${rad ? 'mit dem Rad' : 'zu Fuß'} los, damit du pünktlich in der Schule bist.` };
}

// Alle Mitteilungen der nächsten Schultage: { um, titel, text }. Je Uhrzeit wird nur einmal gerechnet und das für alle Tage übernommen.
export async function planeSchultage({ womit, zuhause, schule, beginne, land }, jetzt = Date.now()) {
  const wege = {}, plan = [];
  for (const { beginn, um } of schultage(beginne, land, jetzt)) {
    if (!(beginn in wege)) {
      const weg = await start(womit, zuhause, schule, um);
      wege[beginn] = weg && { vorher: um - weg.los, text: weg.text };
    }
    const weg = wege[beginn], los = weg && um - weg.vorher;
    if (los - VORLAUF_MIN * 60000 > jetzt) plan.push({ um: los - VORLAUF_MIN * 60000, titel: `Um ${uhr(los)} Uhr losgehen`, text: weg.text });
  }
  return plan;
}
