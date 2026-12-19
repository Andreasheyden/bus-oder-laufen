import * as SecureStore from 'expo-secure-store';
import { trenne } from './logik';

// Ziele liegen nur im Schlüsselbund dieses iPhones, nicht im Code und nicht in iCloud.
const OPTIONEN = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const gueltig = z => Boolean(z?.name && z?.pos);
const fuer = (was, stadt) => (stadt === 'koeln' ? was : `${was}_${stadt}`); // Köln behält die bisherigen Namen

const lade = schluessel => SecureStore.getItemAsync(schluessel, OPTIONEN).then(JSON.parse).catch(() => null);
const speichere = (schluessel, wert) => SecureStore.setItemAsync(schluessel, JSON.stringify(wert), OPTIONEN);
const nebenbei = (schluessel, wert) => speichere(schluessel, wert).catch(() => {});

export const ladeZiel = stadt => lade(fuer('ziel', stadt)).then(z => (gueltig(z) ? z : null));
export async function speichereZiel(ziel, stadt) {
  try {
    await speichere(fuer('ziel', stadt), ziel);
  } catch {
    throw new Error('Die Adresse ließ sich nicht speichern. Bitte versuch es noch einmal.');
  }
}
export const loescheZiel = stadt => nebenbei(fuer('ziel', stadt), null);

// Eigene Schule je Stadt: null nie gewählt, false bewusst keine
export const ladeSchule = stadt => lade(fuer('schule', stadt)).then(z => (z === false ? false : gueltig(z) ? z : null));
export const speichereSchule = (schule, stadt) => nebenbei(fuer('schule', stadt), schule ?? false);

// Zuhause und Schule einer Stadt. Trennt beim ersten Mal das frühere gemeinsame Ziel.
export async function ladeZiele(stadt) {
  const [ziel, wahl, oben] = await Promise.all([ladeZiel(stadt.id), ladeSchule(stadt.id), ladeOben()]);
  const ziele = trenne(ziel, wahl, stadt, oben[stadt.id]);
  if (wahl === null) {
    await speichereSchule(ziele.schule, stadt.id);
    if (ziel && !ziele.zuhause) await loescheZiel(stadt.id);
  }
  return ziele;
}

export const ladeBeginn = () => lade('beginn').then(b => (/^\d\d?:\d\d$/.test(b) ? b : null));
export const speichereBeginn = beginn => nebenbei('beginn', beginn);

export const ladeLetzte = stadt => lade(fuer('letzte', stadt)).then(l => (Array.isArray(l) ? l.filter(gueltig).slice(0, 3) : []));
export const speichereLetzte = (liste, stadt) => nebenbei(fuer('letzte', stadt), liste);

export const ladeRad = () => lade('rad').then(w => w === 1 || w === true);
export const speichereRad = an => nebenbei('rad', an ? 1 : 0);

export const ladeStadt = () => lade('stadt');
export const speichereStadt = id => nebenbei('stadt', id);

// Angeheftete Schulen je Stadt, anfangs das APG in Köln
export const ladeOben = () => lade('schulen').then(o => ({ koeln: ['Apostel-Gymnasium'], ...o }));
export const speichereOben = oben => nebenbei('schulen', oben);

export const ladeProtokoll = () => lade('protokoll').then(p => (Array.isArray(p) ? p : []));
export const speichereProtokoll = p => nebenbei('protokoll', p);

export const ladeGesehen = () => lade('einfuehrung').then(Boolean);
export const speichereGesehen = () => nebenbei('einfuehrung', 1);
