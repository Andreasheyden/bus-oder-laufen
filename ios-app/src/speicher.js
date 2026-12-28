// Ziele und Einstellungen liegen nur im Schlüsselbund dieses iPhones, nicht im Code und nicht in iCloud.
import * as SecureStore from 'expo-secure-store';
import { angeheftete, beginnzeiten, trenne } from './logik';

const OPTIONEN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const gueltig = z => Boolean(z?.name && z?.pos);
const fuer = (was, stadt) => (stadt === 'koeln' ? was : `${was}_${stadt}`); // Köln behält die bisherigen Namen

function lade(schluessel) {
  try { return JSON.parse(SecureStore.getItem(schluessel, OPTIONEN)); } catch { return null; }
}
// Liefert false, wenn es nicht geklappt hat. Dann gilt der Wert nur bis zum Schließen der App.
function merke(schluessel, wert) {
  try { SecureStore.setItem(schluessel, JSON.stringify(wert), OPTIONEN); return true; } catch { return false; }
}

// Zuhause und Schule einer Stadt. Schule: null nie gewählt, false bewusst keine.
// Trennt beim ersten Mal das frühere gemeinsame Ziel.
export function ladeZiele(stadt) {
  const z = lade(fuer('ziel', stadt.id)), w = lade(fuer('schule', stadt.id)), ziel = gueltig(z) ? z : null;
  const wahl = w === false || gueltig(w) ? w : null, ziele = trenne(ziel, wahl, stadt, ladeOben()[stadt.id]);
  if (wahl === null && speichereSchule(ziele.schule, stadt.id) && ziel && !ziele.zuhause) speichereZiel(null, stadt.id);
  return ziele;
}
export const speichereZiel = (ziel, stadt) => merke(fuer('ziel', stadt), ziel ?? null);
export const speichereSchule = (schule, stadt) => merke(fuer('schule', stadt), schule ?? false);

export const ladeLetzte = stadt => { const l = lade(fuer('letzte', stadt)); return Array.isArray(l) ? l.filter(gueltig).slice(0, 3) : []; };
export const speichereLetzte = (liste, stadt) => merke(fuer('letzte', stadt), liste ?? []);

// Schulbeginn je Wochentag, Montag zuerst. Bis 1.1.0 gab es nur eine Zeit („beginn“). Sie gilt weiter für alle Tage, bis man etwas ändert.
export const ladeBeginne = () => beginnzeiten(lade('beginnzeiten'), lade('beginn'));
export const speichereBeginne = beginne => merke('beginnzeiten', beginne);

// Womit die App an Schultagen ans Losgehen erinnert: 'fahrt', 'fuss', 'rad' oder null
export const ladeSchultage = () => { const w = lade('schultage'); return ['fahrt', 'fuss', 'rad'].includes(w) ? w : null; };
export const speichereSchultage = womit => merke('schultage', womit);
// Wofür und wann zuletzt geplant wurde: { schluessel, stand, zeiten }, siehe schultagsplan.js
export const ladeSchultagsplan = () => { const p = lade('schultagsplan'); return Array.isArray(p?.zeiten) ? p : null; };
export const speichereSchultagsplan = plan => merke('schultagsplan', plan);

// Fahrrad: 'nein', 'dabei' (das eigene) oder 'leihrad'. Bis 1.1.0 gab es nur an und aus („rad“).
export function ladeFahrrad() {
  const wahl = lade('fahrrad'), rad = lade('rad');
  return ['nein', 'dabei', 'leihrad'].includes(wahl) ? wahl : rad === 1 || rad === true ? 'dabei' : 'nein';
}
export const speichereFahrrad = wahl => merke('fahrrad', wahl);

export const ladeStadt = () => lade('stadt');
export const speichereStadt = id => merke('stadt', id);

// Angeheftete Schulen je Stadt, anfangs APG und LFS in Köln
export const ladeOben = () => angeheftete(lade('schulen'));
export const speichereOben = oben => merke('schulen', oben);

export const ladeProtokoll = () => { const p = lade('protokoll'); return Array.isArray(p) ? p : []; };
export const speichereProtokoll = p => merke('protokoll', p);

export const ladeGesehen = () => Boolean(lade('einfuehrung'));
export const speichereGesehen = () => merke('einfuehrung', 1);
