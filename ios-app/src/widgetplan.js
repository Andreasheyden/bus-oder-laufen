// Was das Widget wann zeigt. Bewusst ohne React, damit es einzeln testbar ist.
// Nur Texte und Zahlen, nie null: iOS kann null im gemeinsamen Speicher von App und Widget nicht ablegen.
import { uhr } from './logik';

const WEG_GILT_MS = 300000; // "Lauf los" stimmt nur, solange man wirklich noch am selben Ort ist

export const LEER = { symbol: '🚋', titel: 'Bus oder laufen?', zeile: 'Antippen, um zu rechnen' };

// Aus einem Ergebnis von vergleiche() werden Einträge mit Startzeit. Nach der Abfahrt steht von selbst wieder LEER da.
// ziel: Name der Schule, „Nach Hause“ oder leer, nie eine Adresse: Das Widget ist auch auf dem Sperrbildschirm zu sehen.
export function widgetPlan(ergebnis, ziel, jetzt = Date.now()) {
  // Den ersten Eintrag zeigt iOS auch in der Widget-Galerie, dort sollen keine alten Zeiten stehen.
  const plan = [{ ab: jetzt - 1000, inhalt: LEER }];
  const karte = ergebnis?.karten.find(k => k.empfohlen);
  if (!karte) return plan;

  const { zeiten } = karte;
  const inhalt = {
    symbol: karte.symbol === '🚲' ? '🚴' : karte.symbol, // 🚲 ist auf dem dunkelblauen Grund kaum zu sehen
    titel: zeiten ? karte.linien : karte.art === 'leihrad' ? karte.titel : ergebnis.titel, // „Nimm ein KVB-Rad“ passt nicht ins kleine Widget
    stand: `${!zeiten ? '' : karte.live?.art === 'offen' ? 'Fahrplan, ' : 'Live, '}Stand ${ergebnis.stand}`,
    ...(ziel && { ziel }),
  };
  if (!zeiten) {
    plan.push({ ab: jetzt, inhalt: { ...inhalt, was: 'Ankunft', uhrzeit: karte.eta, zeile: ergebnis.glatt ? 'Es kann glatt sein' : 'Der schnellste Weg' } });
    plan.push({ ab: jetzt + WEG_GILT_MS, inhalt: LEER });
    return plan;
  }

  const { losgehen, spaetestens, abfahrt } = zeiten;
  let ab = jetzt;
  for (const [was, ende] of [['Losgehen in', losgehen], ['Jetzt losgehen!', spaetestens], ['Abfahrt in', abfahrt]]) {
    const bis = Math.round(ende);
    if (bis <= ab) continue;
    plan.push({
      ab, inhalt: { ...inhalt, was, von: ab, bis, zeile: `${uhr(abfahrt)} ab ${karte.haltestelle}`, ankunft: `Ankunft ${karte.eta}` },
    });
    ab = bis;
  }
  if (plan.length > 1) plan.push({ ab, inhalt: LEER });
  return plan;
}
