// Ablauf der App: wohin es geht, wann neu gerechnet wird und was dabei schiefgehen kann. Bewusst ohne Oberfläche.
// Alles liegt im Zustand z. Wer etwas daran ändert, ruft male(), dann zeichnet sich die Oberfläche neu.
import { useSyncExternalStore } from 'react';
import { AppState, Keyboard, Linking } from 'react-native';
import { erlaube, erlaubnisOffen, loescheErinnerung, offeneErinnerung, stelleErinnerung } from './erinnerung';
import {
  PRUEFE_ADRESSE, adresseHier, alsVeraltet, alsZiel, beginnAm, bestimmeZiel, countdown, hinweis, merkeZiel, minuten, naechsterBeginn, naechsterVersuch,
  protokolliere, schulfrei, schulname, schulzeit, stadtMit, sucheAdresse, uhr, vergleiche, vorschlag, zuHause,
} from './logik';
import SCHULEN from './schulen.json';
import {
  ladeBeginne, ladeFahrrad, ladeGesehen, ladeLetzte, ladeOben, ladeProtokoll, ladeSchultage, ladeStadt, ladeZiele, speichereBeginne, speichereFahrrad,
  speichereGesehen, speichereLetzte, speichereOben, speichereProtokoll, speichereSchule, speichereSchultage, speichereStadt, speichereZiel,
} from './speicher';
import { loescheCountdown, verschiebeCountdown, zeigeCountdown } from './sperrbildschirm';
import { rathaus, standort } from './standort';
import { fuehle, istRuhe } from './bewegung';
import { zeigeImWidget } from './widget';

const ALLE_MS = 120000; // Zeiten auffrischen, solange die App offen ist
const HOECHSTENS = 10; // danach erst wieder nach Knopfdruck oder erneutem Öffnen
const PAUSE_MS = 1800000; // nach einer halben Stunde neu vorschlagen, wohin es geht
export const DEV_MIN = 5; // Dev-Modus: danach geht er von selbst aus
const ANDERES_MS = 14400000; // ein anderes Ziel gilt länger: Erst nach vier Stunden Pause weicht es dem Vorschlag, und nur, wenn eine Schule gespeichert ist

const LEER = { text: '', wahl: null, treffer: [], sucht: false, laeuft: '', meldung: '' };
export const z = {
  phase: null, // p1 bis p4: Einführung, pw: vergleicht, pd: Ergebnis oder Hinweis, pz: noch kein Ziel
  stadt: stadtMit(null), oben: {}, zuhause: null, schule: null, letzte: [], fahrrad: 'nein', beginne: [], protokoll: [], schultage: null,
  ziel: null, // womit gerade gerechnet wird
  ergebnis: null, stoerung: null, // { art, ziel } oder null
  panne: null, // Fehler ohne Störung, etwa kein Standort
  fehlschlaege: 0, warteText: 0, abbrechbar: false, // beim Vergleichen: welcher Text, ab wann man abbrechen kann
  sync: '', // Knopf oben: dreht, geschafft
  offen: null, // aufgeklappter Weg
  heuteNoch: false, // am Vorabend: doch die Zeiten von jetzt
  gesendet: false, // eben auf WhatsApp getippt
  letztesWetter: null, // bleibt beim nächsten Vergleich am Himmel stehen
  stapel: [], geloescht: {}, schulsuche: '', reihenfolge: [], tag: 0, // Fenster von unten: offene Seiten, die letzte ist zu sehen
  suche: { ...LEER }, // Adressfeld im Fenster oder in der Einführung, es gibt immer nur eins
  eStadt: stadtMit(null), eBild: null, eSchule: null, eStandort: null, schritte: 4, // Einführung. eBild: Stadt auf der Bühne, solange das neue Bild noch fliegt. eStandort: 'laeuft' oder { text, gesperrt }
  erinnerung: null, erinnerungFehler: '', // { um, id, fahrt } oder null
  dev: 0, // Dev-Modus: bis wann er läuft, 0 heißt aus. Gespeichert wird das nicht, nach einem Neustart ist er aus.
  rollen: 0, // zählt hoch, wenn die Seite nach oben rollen soll
};
// Hier hängt sich die Oberfläche ein: Die Straße läuft und bremst.
export const strasse = { fahren() {}, anhalten() {} };

let fassung = 0, takte = 0;
const hoerer = new Set(), taktHoerer = new Set(), abo = menge => f => { menge.add(f); return () => menge.delete(f); };
export function male() { if (z.ergebnis?.himmel && !z.ergebnis.dev) z.letztesWetter = z.ergebnis.himmel; imWidget(); fassung++; hoerer.forEach(f => f()); }
export const useAblauf = () => { useSyncExternalStore(abo(hoerer), () => fassung); return z; };
export const useSekunde = () => useSyncExternalStore(abo(taktHoerer), () => takte); // zählt jede Sekunde, für Countdowns
const takt = () => { takte++; taktHoerer.forEach(f => f()); };
const nachOben = () => { z.rollen++; };

// ---- Stadt, Ziele und Einstellungen ----
function ladeStadtziele() {
  Object.assign(z, ladeZiele(z.stadt)); z.letzte = ladeLetzte(z.stadt.id);
  z.ziel = z.zuhause ?? z.schule;
}
export const istZiel = w => Boolean(w) && z.ziel?.name === w.name;
export const zielart = () => (istZiel(z.zuhause) ? 'heim' : istZiel(z.schule) ? 'schule' : z.ziel ? 'anderes' : null);
export const radwahl = () => (z.fahrrad === 'leihrad' && !z.stadt.leihrad ? 'nein' : z.fahrrad);
export const inEinfuehrung = () => /^p\d/.test(z.phase);

// Der nächste Schulbeginn, wenn es zur eigenen Schule geht. Der von morgen zählt nur zu Hause, denn anderswo stimmt der Startort nicht.
function schulplan(position, wohin = z.schule) {
  const plan = z.schule && wohin?.name === z.schule.name ? naechsterBeginn(z.beginne, z.stadt.land) : null;
  return plan?.morgen && !zuHause(position, z.zuhause) ? null : plan;
}
async function rechne(position, wohin) {
  const e = await vergleiche(position, wohin, z.stadt, { mitRad: radwahl() === 'dabei', leihrad: radwahl() === 'leihrad', beginn: schulplan(position, wohin) });
  return position.dev ? { ...e, dev: true } : e; // Vom Rathaus aus gerechnet geht nichts ins Widget und in keine Erinnerung.
}
// Merkt sich eine Störung oder ihr Ende. Ohne Ziel ist die Adresssuche gescheitert.
function melde(art, betroffen) {
  z.stoerung = art && { art, ziel: betroffen };
  z.fehlschlaege = art && art !== 'echtzeit' ? z.fehlschlaege + 1 : 0;
  if (art) speichereProtokoll(z.protokoll = protokolliere(z.protokoll, z.stadt, art));
}
export function zurSchule(ankunft) {
  const beginn = beginnAm(z.beginne);
  return istZiel(z.schule) && beginn && ankunft ? schulzeit(ankunft, beginn, z.stadt.land) : null;
}
// Welchen Weg man nimmt, tippt man in der Liste an, anfangs ist es die Empfehlung.
// Beim Auffrischen bleibt die Wahl, bei einem anderen Ziel und nach langer Pause nicht. Alte Zeiten lassen sich nicht wählen.
export const empfehlung = (e = z.ergebnis) => e?.karten.find(k => k.empfohlen);
export function gewaehlterWeg(e = z.ergebnis) {
  if (!e || e.veraltet || !empfehlung(e)) return null;
  return e.karten.find(k => k.art === z.offen && k.ankunft) ?? empfehlung(e);
}
// Wo man auf dem Weg zur Haltestelle gerade steht: fahrt, jetzt (losgehen), unterwegs oder weg (abgefahren)
export function stand(k = empfehlung()) {
  if (!k?.zeiten) return null;
  const c = countdown(k.zeiten, Date.now());
  return { art: !c ? 'weg' : c.was === 'Losgehen in' ? 'fahrt' : c.was === 'Abfahrt in' ? 'unterwegs' : 'jetzt', was: c?.was ?? 'Abgefahren', wert: c?.wert ?? '' };
}
export const planMorgen = () => (z.ergebnis?.spaetestens?.morgen && !z.heuteNoch && !z.ergebnis.veraltet ? z.ergebnis.spaetestens : null);

// ---- Dev-Modus: Zum Testen von unterwegs gilt ein paar Minuten lang das Rathaus der gewählten Stadt als Standort ----
export function devRest() { // Millisekunden, bis er ausgeht
  const rest = z.dev - Date.now();
  return rest > 0 && rest <= DEV_MIN * 60000 ? rest : 0;
}
let vorn = Date.now(); // wann die App zuletzt vorn war
const ort = async () => (devRest() ? rathaus(z.stadt) : standort());
export const abRathaus = url => { // Ohne Start beginnt Google Maps am echten Standort.
  if (!devRest() || !url.includes('/maps/dir/')) return url;
  const { latitude, longitude } = rathaus(z.stadt);
  return `${url}&origin=${latitude},${longitude}`;
};
let amRathaus = false; // Von dort aus hat die letzte Rechnung begonnen.
let gewaehlt = false; // Das Ziel ist von Hand gewählt, nicht vorgeschlagen.
const ortStimmt = () => amRathaus === devRest() > 0;
// Der Dev-Modus ging an oder aus: Man steht woanders, also schlägt die App neu vor. Was man selbst gewählt hat, bleibt.
// Nur nach langer Pause weicht auch das dem Vorschlag, wie beim Auffrischen. Ist ein Fenster offen, wartet alles, bis es zugeht (nachher).
function pruefeOrt() {
  if (ortStimmt() || !z.ziel || inEinfuehrung()) return;
  const lang = langePause(vorn), bleibt = !lang && (gewaehlt || zielart() === 'anderes');
  if (!z.stapel.length) vergleicheNeu(bleibt ? z.ziel : null, { automatisch: !bleibt });
  else if (lang) vorschlagOffen = true;
}

// ---- Widget: zeigt die jeweils letzte Empfehlung. Ist sie veraltet, bleibt es dabei, nach der Abfahrt verschwindet sie dort von selbst. ----
// Der Dev-Modus rührt es nicht an. Nur wenn kein Ziel mehr gespeichert ist, wird es auch dann leer.
let gezeigt = null, haelt = false, erster = false; // haelt: Er ging an oder aus, und noch ist nichts Neues da. erster: Seitdem ist auch noch nichts gescheitert.
const passt = (e, f) => (f.art || f.ort) && !vermutet && e?.ziel === z.ziel.name; // Gilt e nach dem Fehler f weiter, wenn auch als veraltet? Nur, wenn es zu diesem Ziel gehört.
// Scheitert nach dem Dev-Modus der erste Versuch, bleibt das Widget, wie es ist. Ab dem zweiten gilt dort dasselbe wie für alte Zeiten.
function gescheitert(f) {
  if (amRathaus) return;
  if (!erster && !passt(gezeigt, f)) haelt = false;
  erster = false;
}
function imWidget() {
  const e = z.ergebnis;
  if (e === gezeigt || e?.veraltet || e?.dev || (z.ziel && (devRest() || (haelt && !e)))) return;
  haelt = false; gezeigt = e; zeigeImWidget(e, istZiel(z.zuhause) ? 'Nach Hause' : z.ziel?.schule ? schulname(z.ziel) : '');
}

// ---- Erinnerung ans Losgehen: Mitteilung und Countdown auf dem Sperrbildschirm ----
export async function erinnere(karte, erstmals = true) {
  const neu = { um: karte.zeiten.losgehen, id: karte.fahrtId, fahrt: `${karte.linie} ab ${karte.haltestelle}` };
  try {
    await stelleErinnerung({ ...neu, text: `${karte.linie} fährt um ${uhr(karte.zeiten.abfahrt)} ab ${karte.haltestelle}. Stand ${uhr(Date.now())} Uhr.` });
    z.erinnerung = neu; z.erinnerungFehler = '';
    if (erstmals) fuehle.gut();
    (erstmals ? zeigeCountdown : verschiebeCountdown)(karte);
  } catch (f) { z.erinnerungFehler = f.message; if (erstmals) fuehle.schlecht(); }
  male();
}
export function vergissErinnerung() { loescheErinnerung(); loescheCountdown(); z.erinnerung = null; male(); }
// Verspätet sich die Fahrt, wandert die Erinnerung mit, solange die App offen ist.
function pruefeErinnerung() {
  const k = z.erinnerung && !z.ergebnis?.dev && z.ergebnis?.karten.find(x => x.zeiten && x.fahrtId === z.erinnerung.id);
  if (k && !z.ergebnis.veraltet && k.zeiten.losgehen > Date.now() && Math.abs(k.zeiten.losgehen - z.erinnerung.um) >= 1000) erinnere(k, false);
}

// ---- Vergleichen ----
let laufNr = 0, aktiv = false; // Jede Abfrage bekommt eine Nummer. Was überholt ist, zeigt nichts mehr an.
let letzterVersuch = 0, runden = 0, letzteStufe = '';
let vorschlagOffen = false; // der Vorschlag nach langer Pause steht noch aus, weil ein Fenster offen war
let vermutet = false; // Das Ziel ist nur geraten, der Standort für den Vorschlag fehlt noch.
let ungemerkt = null; // ein anderes Ziel, das noch keinen Weg hat und darum noch nicht zu den letzten Zielen gehört
let uhren = [], warteUhr = 0, wartetSeit = 0;
let davor = null; // wohin „Abbrechen“ zurückführt

export function geheIn(neu) {
  if (z.phase !== neu) { nachOben(); Keyboard.dismiss(); }
  z.phase = neu; male();
}
// Was noch unterwegs ist, soll nichts mehr anzeigen.
function verwerfe() { laufNr++; aktiv = false; clearTimeout(warteUhr); for (const u of uhren) clearTimeout(u); uhren = []; }
// Ein anderes Ziel gehört erst mit einem Weg zu den letzten Zielen, auch wenn der erst nach einer Störung oder Panne klappt.
// Zuhause und Schule gehören nie dazu, auch nicht, wenn sie unterwegs gespeichert oder gelöscht wurden.
function merkeAnderes() {
  if (z.ziel === ungemerkt && zielart() === 'anderes') speichereLetzte(z.letzte = merkeZiel(z.letzte, z.ziel), z.stadt.id);
  ungemerkt = null;
}
const vergiss = () => { ungemerkt = null; if (davor) davor.ungemerkt = null; }; // Gelöschte letzte Ziele kommen auch nach „Abbrechen“ nicht wieder.
// Mit dem Standort wird aus der Vermutung ein Vorschlag. Ein inzwischen geöffnetes Fenster kennt nur die Vermutung und merkt
// sich darum den Vorschlag, dazu, ob Zuhause oder Schule in diesem Fenster gerade gelöscht war und deshalb gefehlt hat.
function schlageVor(position) {
  z.ziel = vorschlag(position, z.zuhause, z.schule, z.stadt.land, schulplan(position)); vermutet = false;
  if (z.ziel && vorher) Object.assign(vorher, { art: zielart(), fehlte: vorher.beide && !(z.zuhause && z.schule) });
}
// Alle Ziele sind gelöscht. Auch was noch läuft, gilt einem gelöschten.
function ohneZiel() { verwerfe(); z.sync = ''; strasse.anhalten(); geheIn('pz'); }
// Die laufende Straße. Sie kommt erst, wenn es länger als einen Augenblick dauert, und bleibt dann lang genug, um sie zu sehen.
function warte(sofort) {
  const los = () => {
    wartetSeit = Date.now(); z.warteText = 0; z.abbrechbar = false; nachOben(); geheIn('pw');
    uhren = [[3000, () => { z.abbrechbar = true; }], [6500, () => { z.warteText = 2; }]].map(([t, tun]) => setTimeout(() => { tun(); male(); }, t));
  };
  wartetSeit = 0;
  if (sofort) los(); else { male(); warteUhr = setTimeout(los, 350); }
}
const genug = () => new Promise(ok => { clearTimeout(warteUhr); setTimeout(ok, wartetSeit ? Math.max(0, wartetSeit + (istRuhe() ? 0 : 900) - Date.now()) : 0); });

// automatisch: Vorschlag nach Standort, sonst das genannte Ziel. vonHand: Jemand hat es eben gewählt.
export async function vergleicheNeu(wohin, { automatisch = false, vonHand = false } = {}) {
  verwerfe();
  // Was vom anderen Ort stammt, gilt nicht mehr, auch nicht nach „Abbrechen“ oder als alter Stand. Das Widget behält, was es zeigt.
  if (!ortStimmt()) { amRathaus = !amRathaus; haelt = erster = true; davor = z.ergebnis = z.stoerung = z.panne = null; z.fehlschlaege = 0; }
  const nr = laufNr, { ziel, ergebnis, stoerung, fehlschlaege, panne } = z, alt = { ziel, ergebnis, stoerung, fehlschlaege, panne };
  if (z.phase === 'pd' && ergebnis) davor = { stand: alt, ungemerkt, gewaehlt }; else if (z.phase !== 'pw') davor = null;
  aktiv = true; z.heuteNoch = false; z.offen = null; z.sync = ''; z.erinnerungFehler = '';
  // An Schultagen vormittags geht es meist zur Schule. Bis der Standort da ist, zeigt der Umschalter diese Vermutung.
  z.ziel = automatisch ? (z.zuhause && z.schule && !schulfrei(z.stadt.land) && minuten(uhr(Date.now())) < 720 ? z.schule : z.zuhause ?? z.schule) : wohin;
  vermutet = automatisch;
  gewaehlt = !automatisch && (gewaehlt || vonHand); // Rechnet die App nur neu, etwa mit Rad oder neuer Adresse, bleibt es, wie es war.
  if (z.ziel !== ziel) ungemerkt = zielart() === 'anderes' ? z.ziel : null; // Rechnet die App nur neu, etwa mit Rad, holt das nichts Gelöschtes zurück
  warte(z.phase !== 'pd' || automatisch || !ergebnis);
  try {
    const position = await ort();
    if (nr !== laufNr) return;
    if (automatisch) {
      schlageVor(position);
      if (!z.ziel) return ohneZiel();
    }
    if (z.phase === 'pw' && !z.warteText) { z.warteText = 1; male(); }
    const neu = await rechne(position, z.ziel);
    if (nr !== laufNr) return;
    await genug();
    if (nr !== laufNr) return;
    letzterVersuch = Date.now(); runden = 0; z.panne = null; merkeAnderes();
    melde(neu.stoerung, z.ziel);
    z.ergebnis = neu; fuehle.gut();
  } catch (f) {
    if (nr !== laufNr) return;
    await genug();
    if (nr !== laufNr) return;
    letzterVersuch = Date.now(); runden = 0; z.fehlschlaege = 0;
    if (f.art) { melde(f.art, z.ziel); z.panne = null; } else { z.stoerung = null; z.panne = f; }
    // Alte Zeiten nur behalten, wenn sie zu diesem Ziel gehören, und dann als veraltet
    z.ergebnis = passt(alt.ergebnis, f) ? alsVeraltet(alt.ergebnis) : null;
    gescheitert(f);
    fuehle.schlecht();
  }
  fertig();
}
function fertig() {
  verwerfe(); davor = null; letzteStufe = stand()?.art ?? '';
  if (z.phase === 'pd') { strasse.anhalten(); male(); } else geheIn('pd');
  pruefeErinnerung();
}
export function abbrechen() {
  verwerfe();
  if (davor) { vermutet = false; ({ ungemerkt, gewaehlt } = davor); }
  Object.assign(z, davor?.stand ?? { ergebnis: null, stoerung: null, panne: null, fehlschlaege: 0 });
  davor = null;
  geheIn('pd');
}

// Nach langer Pause ist man meist woanders, dann gilt wieder der Vorschlag. Ein anderes Ziel weicht ihm nur, wenn eine Schule
// gespeichert ist: Ohne sie ist das andere Ziel oft der Schulweg selbst (Schule nicht in der Liste).
const langePause = seit => Date.now() - seit > (zielart() !== 'anderes' ? PAUSE_MS : z.schule ? ANDERES_MS : Infinity);

// Zeiten auffrischen, ohne etwas umzubauen: Die Straße läuft, alles bleibt stehen, neue Zeiten rollen ein.
// Steht nur eine Panne da, etwa weit weg oder kein Standort, rechnet die App von selbst erst neu, wenn man nach langer Pause zurückkommt.
export async function auffrischen(vonHand = false) {
  if (!ortStimmt()) return pruefeOrt();
  if (aktiv || !z.ziel || inEinfuehrung() || z.phase === 'pz' || (!vonHand && !z.ergebnis && !z.fehlschlaege && !(z.panne && Date.now() - letzterVersuch > PAUSE_MS))) return;
  if (!vonHand && runden >= (z.fehlschlaege ? 30 : HOECHSTENS)) {
    if (z.ergebnis && !z.ergebnis.veraltet) { z.ergebnis = alsVeraltet(z.ergebnis); male(); } // keine Empfehlung mit abgelaufenen Zeiten stehen lassen
    return;
  }
  if (langePause(letzterVersuch)) {
    if (!z.stapel.length) return vergleicheNeu(null, { automatisch: true });
    vorschlagOffen = true; // Ein Fenster ist offen: Der Vorschlag kommt, wenn es zugeht (nachher).
  }
  verwerfe();
  const nr = laufNr, seit = Date.now();
  aktiv = true; letzterVersuch = Date.now(); runden = vonHand ? 0 : runden + 1;
  z.sync = 'dreht'; strasse.fahren(); male();
  let geklappt = false;
  try {
    const position = await ort();
    if (nr !== laufNr) return;
    if (vermutet) { // Bisher fehlte der Standort, erst jetzt steht fest, wohin es geht.
      schlageVor(position);
      if (!z.ziel) return ohneZiel();
    }
    const neu = await rechne(position, z.ziel);
    if (nr !== laufNr) return;
    await new Promise(ok => setTimeout(ok, istRuhe() ? 0 : Math.max(0, seit + 700 - Date.now())));
    if (nr !== laufNr) return;
    merkeAnderes();
    melde(neu.stoerung, z.ziel); z.panne = null; z.ergebnis = neu; geklappt = !neu.stoerung;
  } catch (f) {
    if (nr !== laufNr) return;
    if (f.art) { melde(f.art, z.ziel); z.panne = null; } else { z.panne = f; if (!f.ort) z.ergebnis = null; }
    if (z.ergebnis) z.ergebnis = alsVeraltet(z.ergebnis);
    gescheitert(f);
  }
  aktiv = false; letzteStufe = stand()?.art ?? '';
  z.sync = geklappt ? 'geschafft' : ''; strasse.anhalten();
  if (vonHand) (geklappt ? fuehle.gut : fuehle.schlecht)();
  male(); pruefeErinnerung();
  if (z.sync) uhren = [setTimeout(() => { z.sync = ''; male(); }, 1500)];
}

// ---- Jede Sekunde: Countdown und automatisches Aktualisieren ----
function ticken() {
  if (AppState.currentState !== 'active') return;
  if (z.dev && devRest() && Date.now() >= vorn) takt(); else if (z.dev) { z.dev = 0; male(); } // Wurde die Uhr zurückgestellt, geht er aus, statt länger zu laufen.
  pruefeOrt(); vorn = Date.now();
  if (z.erinnerung?.um <= Date.now()) { z.erinnerung = null; male(); }
  if (z.phase !== 'pd' || (!z.ergebnis && !z.fehlschlaege)) return;
  const s = stand(), k = z.ergebnis?.karten.find(x => x.zeiten), nebenbei = s ? null : stand(k);
  if (s && s.art !== letzteStufe) { letzteStufe = s.art; male(); if (s.art === 'jetzt') fuehle.los(); } else takt();
  const seit = Date.now() - letzterVersuch, weg = (s ?? nebenbei)?.art === 'weg';
  if ((weg && seit > 20000) || seit > (z.fehlschlaege ? naechsterVersuch(z.fehlschlaege) : ALLE_MS)) auffrischen();
}

// ---- Fenster von unten ----
let vorher = null, stadtNeu = false; // was nach dem Schließen neu gerechnet werden muss
let suchNr = 0, suchTimer, arbeitNr = 0;
const sucheLeeren = () => { if (!inEinfuehrung()) z.suche = { ...LEER }; }; // in der Einführung gehört sie zum Feld auf der Seite
export const angeheftet = s => (z.oben[z.stadt.id] ?? []).includes(s.n);

export function oeffne(name) {
  if (z.stapel.includes(name)) return;
  Keyboard.dismiss(); sucheLeeren();
  if (!z.stapel.length) { z.geloescht = {}; vorher = { rad: radwahl(), beginne: String(z.beginne), art: zielart(), beide: Boolean(z.zuhause && z.schule) }; }
  // Angeheftete zuerst, sonst alphabetisch. Beim Antippen des Sterns bleibt die Reihenfolge stehen, sonst springt die Zeile unter dem Finger weg.
  if (name === 'schule') { z.schulsuche = ''; z.reihenfolge = [...SCHULEN[z.stadt.id]].sort((a, b) => angeheftet(b) - angeheftet(a)); }
  z.stapel = [...z.stapel, name]; male();
}
// „Fertig“: aus einer tieferen Seite zurück zu den Einstellungen, sonst zu
export function zurueck() {
  if (z.stapel.length < 2) return zu();
  Keyboard.dismiss(); sucheLeeren(); arbeitNr++;
  z.stapel = z.stapel.slice(0, -1); male();
}
export function zu(ohneFolgen = false) {
  if (!z.stapel.length) return;
  Keyboard.dismiss(); arbeitNr++; suchNr++; clearTimeout(suchTimer);
  z.stapel = [];
  if (ohneFolgen === true) vorher = null;
  nachher(); sucheLeeren();
}
// Nach dem Schließen rechnen, falls sich etwas geändert hat oder der Vorschlag nach langer Pause noch aussteht
function nachher() {
  const v = vorher, { zuhause, schule } = z, spaeter = vorschlagOffen;
  vorher = null; vorschlagOffen = false;
  if (!v || inEinfuehrung()) return male();
  const verschwunden = (v.art === 'heim' && !zuhause) || (v.art === 'schule' && !schule), ersetzt = (v.art === 'heim' && !istZiel(zuhause)) || (v.art === 'schule' && !istZiel(schule));
  if (stadtNeu || verschwunden || (!z.ziel && (zuhause || schule))) {
    stadtNeu = false; z.ziel = zuhause ?? schule; z.ergebnis = z.panne = z.stoerung = null; z.fehlschlaege = 0;
    return z.ziel ? vergleicheNeu(null, { automatisch: true }) : ohneZiel();
  }
  // Der Vorschlag kam, als Zuhause oder Schule fehlte. Ist es wieder da, etwa mit „Rückgängig“, schlägt die App neu vor.
  if (v.fehlte && zuhause && schule) return vergleicheNeu(null, { automatisch: true });
  if (ersetzt) {
    const neu = v.art === 'heim' ? zuhause : schule;
    if (ortStimmt()) return vergleicheNeu(neu, { automatisch: vermutet });
    z.ziel = neu; return pruefeOrt();
  }
  if (spaeter && (zuhause ?? schule)) return vergleicheNeu(null, { automatisch: true }); // der Vorschlag, der unter dem Fenster ausfiel
  if (!ortStimmt() && z.ziel) return pruefeOrt(); // Dev-Modus umgeschaltet oder unter dem Fenster abgelaufen
  if (v.rad !== radwahl() && z.ziel) return vergleicheNeu(z.ziel, { automatisch: vermutet });
  if (v.beginne !== String(z.beginne) && z.ergebnis) {
    z.ergebnis = { ...z.ergebnis, spaetestens: null }; // die alten Zeiten gelten nicht mehr
    if (!z.ergebnis.dev) gezeigt = z.ergebnis; // sonst steht dort weiter das letzte echte
    runden = 0; male();
    return auffrischen();
  }
  male();
}

// ---- Adresse suchen ----
export function tippt(text) {
  clearTimeout(suchTimer); const nr = ++suchNr, kurz = text.trim();
  z.suche = { ...z.suche, text, wahl: null, meldung: '', sucht: false, ...(kurz.length < 4 && { treffer: [] }) };
  male();
  if (kurz.length < 4) return;
  suchTimer = setTimeout(async () => {
    z.suche = { ...z.suche, sucht: true }; male();
    let treffer = [];
    try { treffer = await sucheAdresse(kurz, z.stadt); } catch { /* beim Absenden wird erneut gesucht */ }
    if (nr !== suchNr) return;
    z.suche = { ...z.suche, treffer, sucht: false }; male();
  }, 350);
}
export function trageEin(wahl, meldung = '') {
  suchNr++; clearTimeout(suchTimer); Keyboard.dismiss();
  z.suche = { ...LEER, text: wahl.name, wahl, meldung }; male();
}
// Sperrt die Knöpfe, bis tun fertig ist, in der Einführung auch die Schulzeile: Schließt sich die Schulliste, bricht das die Suche ab.
// Fehler stehen danach unter dem Feld.
async function arbeite(was, tun) {
  if (z.suche.laeuft) return;
  Keyboard.dismiss();
  const nr = ++arbeitNr, gilt = () => nr === arbeitNr;
  suchNr++; clearTimeout(suchTimer); z.suche = { ...z.suche, treffer: [], laeuft: was, meldung: '' }; male();
  let text = '';
  try { await tun(gilt); } catch (f) {
    if (f.art) { speichereProtokoll(z.protokoll = protokolliere(z.protokoll, z.stadt, f.art)); const { oben, unten } = hinweis(z.stadt, f.art, null); text = `${oben}. ${unten}`; } else text = f.message;
  }
  if (!gilt()) return;
  z.suche = { ...z.suche, laeuft: '' }; if (text) { z.suche.meldung = text; fuehle.schlecht(); }
  male();
}
const bestimme = () => bestimmeZiel(z.suche.text, z.suche.wahl, z.stadt);
function hin(w) { zu(true); if (w) vergleicheNeu({ ...w }, { vonHand: true }); } // eine Kopie: Auch das Ziel, das schon dasteht, zählt damit als neu gewählt

// ---- Einführung in vier Schritten. Hat iOS schon nach Mitteilungen gefragt, entfällt der letzte. ----
let eVorher = null;
function eBisher() { z.eSchule = z.schule; z.suche = { ...LEER, wahl: z.zuhause, text: z.zuhause?.name ?? '' }; } // was in der gewählten Stadt schon gespeichert ist
export async function einfuehrung() {
  zu(true); verwerfe(); z.sync = ''; z.dev = 0; // Die Einführung fragt nach dem echten Standort.
  eVorher = z.eStadt = z.stadt; z.eStandort = null; eBisher();
  geheIn('p1');
  z.schritte = await erlaubnisOffen() ? 4 : 3; male();
}
function eEnde() {
  arbeitNr++; speichereGesehen(); z.suche = { ...LEER }; z.ergebnis = z.panne = z.stoerung = null; z.fehlschlaege = 0;
  if (z.ziel) vergleicheNeu(null, { automatisch: true }); else geheIn('pz');
}
export const darfSchliessen = () => ladeGesehen(); // beim ersten Mal führt der Weg durch alle Schritte
export async function eWeiter() {
  if (z.phase === 'p1') return geheIn('p2');
  if (z.phase === 'p2') {
    if (z.eStadt.id !== z.stadt.id) { setzeStadt(z.eStadt); eBisher(); }
    if (z.eStandort) { z.eStandort = null; return geheIn('p3'); } // ohne Standort
    const nr = ++arbeitNr;
    z.eStandort = 'laeuft'; male();
    let fehler = null;
    try { await standort(); } catch (f) { fehler = { text: f.message, gesperrt: f.gesperrt }; }
    if (nr !== arbeitNr) return;
    z.eStandort = fehler;
    return fehler ? male() : geheIn('p3');
  }
  if (z.phase === 'p4') { await erlaube(); return eEnde(); }
  const text = z.suche.text.trim();
  return arbeite(text && z.suche.wahl?.name !== text ? 'suche' : 'fertig', async gilt => {
    const neu = text ? await bestimme() : null;
    if (!gilt()) return;
    if (neu && !speichereZiel(neu, z.stadt.id)) throw new Error('Die Adresse ließ sich nicht speichern. Bitte versuch es noch einmal.');
    if (!neu) speichereZiel(null, z.stadt.id);
    z.zuhause = neu; z.schule = z.eSchule; z.ziel = z.zuhause ?? z.schule;
    speichereSchule(z.schule, z.stadt.id);
    if (await erlaubnisOffen()) geheIn('p4'); else eEnde();
  });
}
export function eStadtWahl(s) { if (s.id !== z.eStadt.id) { z.eStadt = s; z.eStandort = null; } }

// ---- Was beim Antippen passiert ----
function setzeStadt(s) {
  verwerfe();
  z.stadt = s; speichereStadt(s.id);
  ladeStadtziele(); z.ergebnis = z.stoerung = z.panne = z.letztesWetter = null; z.fehlschlaege = 0; z.erinnerungFehler = '';
}
const alsWahl = name => z.suche.treffer.find(t => t.name === name) ?? z.letzte.find(t => t.name === name);
let sendeUhr;
export const tu = {
  neu: () => { fuehle.knopf(); return z.ergebnis ? auffrischen(true) : vergleicheNeu(z.ziel, { automatisch: !z.ziel || vermutet }); },
  abbrechen,
  ziel: (art = 'anderes') => {
    fuehle.wahl();
    const w = { heim: z.zuhause, schule: z.schule }[art];
    if (!w) return oeffne({ heim: 'zuhause', schule: 'schule', anderes: 'ziel' }[art]);
    if (istZiel(w) && z.ergebnis && z.phase === 'pd') { gewaehlt = true; return auffrischen(true); }
    vergleicheNeu(w, { vonHand: true });
  },
  weg: art => { fuehle.wahl(); z.offen = z.offen === art ? null : art; z.gesendet = false; male(); },
  senden: url => {
    fuehle.knopf(); Linking.openURL(url).catch(() => {});
    z.gesendet = true; male(); clearTimeout(sendeUhr); sendeUhr = setTimeout(() => { z.gesendet = false; male(); }, 1600);
  },
  heute: () => { fuehle.wahl(); z.heuteNoch = !z.heuteNoch; z.offen = null; letzteStufe = stand()?.art ?? ''; nachOben(); male(); },
  rad: wahl => { if (wahl === radwahl()) return; fuehle.wahl(); z.fahrrad = wahl; speichereFahrrad(wahl); male(); },
  dev: an => { fuehle.wahl(); z.dev = an ? Date.now() + DEV_MIN * 60000 : 0; pruefeOrt(); male(); },
  stadtwahl: s => {
    fuehle.wahl();
    if (s.id === z.stadt.id) return zu();
    setzeStadt(s); stadtNeu = true; male();
    setTimeout(zu, istRuhe() ? 0 : 220); // der Haken soll noch zu sehen sein
  },
  schule: s => {
    const neu = alsZiel(s);
    fuehle.wahl();
    if (inEinfuehrung()) { z.eSchule = neu; return zu(); }
    // Die bisherige Schule bleibt unter den letzten Zielen erreichbar, etwa für Geschwister.
    speichereLetzte(z.letzte = (z.schule && z.schule.name !== neu.name ? merkeZiel(z.letzte, z.schule) : z.letzte).filter(l => l.name !== neu.name), z.stadt.id);
    z.schule = neu; speichereSchule(neu, z.stadt.id);
    if (z.stapel.length > 1) return zurueck();
    hin(neu);
  },
  stern: s => {
    const liste = z.oben[z.stadt.id] ?? [];
    fuehle.wahl();
    z.oben = { ...z.oben, [z.stadt.id]: liste.includes(s.n) ? liste.filter(x => x !== s.n) : [...liste, s.n] };
    speichereOben(z.oben); male();
  },
  // „Ich bin gerade zu Hause“ füllt nur das Feld. Gespeichert wird erst mit „Adresse speichern“, „Weiter“ oder „Fertig“.
  hier: () => arbeite('hier', async gilt => {
    const hier = await adresseHier(await standort(), z.stadt);
    if (gilt()) { trageEin(hier, PRUEFE_ADRESSE); fuehle.gut(); }
  }),
  treffer: name => { fuehle.wahl(); trageEin(alsWahl(name)); },
  hin: name => { fuehle.wahl(); hin(alsWahl(name)); },
  suche: () => arbeite('suche', async gilt => { const w = await bestimme(); if (gilt()) hin(w); }),
  letzteweg: () => { vergiss(); speichereLetzte(z.letzte = [], z.stadt.id); male(); },
  heimspeichern: () => arbeite('suche', async gilt => {
    const neu = await bestimme();
    if (!gilt()) return;
    if (!speichereZiel(neu, z.stadt.id)) throw new Error('Die Adresse ließ sich nicht speichern. Bitte versuch es noch einmal.');
    const war = istZiel(z.zuhause);
    z.zuhause = neu; fuehle.gut();
    if (war) z.ziel = { ...z.ziel, name: '' }; // nach dem Schließen neu rechnen
    if (z.stapel.length > 1) return zurueck();
    hin(neu);
  }),
  // Die erste Zeit gilt gleich für alle Tage, danach jede nur für ihren Tag
  beginn: (tag, zeit) => {
    fuehle.wahl();
    z.beginne = z.beginne.some(Boolean) ? z.beginne.map((b, i) => (i === tag ? zeit : b)) : z.beginne.map(() => zeit);
    speichereBeginne(z.beginne); male();
  },
  tag: i => { z.tag = i; oeffne('zeit'); },
  // Womit man an Schultagen erinnert wird. Liefert false, wenn iOS keine Mitteilungen erlaubt.
  schultage: async womit => {
    fuehle.wahl();
    if (womit && !await erlaube()) return false;
    z.schultage = womit; speichereSchultage(womit); male();
    return true;
  },
  loesche: (was, s) => {
    const ziele = ladeZiele(s);
    fuehle.wahl();
    z.geloescht = { ...z.geloescht, [was + s.id]: was === 'letzte' ? ladeLetzte(s.id) : ziele[was === 'ziel' ? 'zuhause' : 'schule'] };
    speichere(s, was, null);
  },
  zurueckholen: (was, s) => {
    const { [was + s.id]: alt, ...rest } = z.geloescht;
    fuehle.wahl(); z.geloescht = rest; speichere(s, was, alt);
  },
  ezurueck: () => { arbeitNr++; z.suche = { ...z.suche, laeuft: '' }; z.eStandort = null; geheIn({ p4: 'p3', p3: 'p2' }[z.phase] ?? 'p1'); },
  espaeter: () => eEnde(),
  eschuleweg: () => { fuehle.wahl(); z.eSchule = null; male(); },
  eabbruch: () => { // verwirft alles, auch eine neu gewählte Stadt
    if (z.stadt.id !== eVorher.id) setzeStadt(eVorher);
    eEnde();
  },
};
function speichere(s, was, wert) {
  ({ ziel: speichereZiel, schule: speichereSchule, letzte: speichereLetzte })[was](wert, s.id);
  if (s.id === z.stadt.id) { Object.assign(z, ladeZiele(s)); z.letzte = ladeLetzte(s.id); if (was === 'letzte') vergiss(); }
  male();
}

// ---- Start, Widget und Siri ----
const ausVerweis = url => url?.match(/:\/\/(zuhause|schule|start)\b/)?.[1] ?? null;
function vonAussen(wohin) {
  // „Hey Siri, Bus oder laufen?“: wie beim Öffnen. Rechnet die App schon, etwa gleich nach dem Start, ist nichts zu tun.
  if (!wohin || inEinfuehrung() || (wohin === 'start' && (z.phase === 'pw' || !(z.zuhause ?? z.schule)))) return;
  zu(true);
  if (wohin === 'start') return vergleicheNeu(null, { automatisch: true });
  const w = z[wohin];
  if (w) vergleicheNeu(w, { vonHand: true }); else oeffne(wohin);
}
// iOS startet die App auch unbemerkt im Hintergrund, etwa wenn der Countdown auf dem Sperrbildschirm abgelaufen ist. Bei gesperrtem iPhone gibt
// der Schlüsselbund dann nichts her: Die App hielte sich für neu, zeigte beim Öffnen die Einführung und löschte die Erinnerungen an Schultagen.
// Sie legt deshalb erst los, wenn man sie vor sich hat. Liefert den Verweis, mit dem man sie geöffnet hat, etwa über das Widget.
const nachVorn = () => new Promise(fertig => {
  let verweis = null;
  const horcher = [
    Linking.addEventListener('url', ({ url }) => { verweis = url; }),
    AppState.addEventListener('change', zustand => { if (zustand === 'active') { horcher.forEach(h => h.remove()); fertig(verweis); } }),
  ];
});
export async function starte() {
  const verweis = AppState.currentState === 'background' ? await nachVorn() : null;
  z.stadt = stadtMit(ladeStadt()); z.oben = ladeOben(); ladeStadtziele();
  Object.assign(z, { fahrrad: ladeFahrrad(), protokoll: ladeProtokoll(), beginne: ladeBeginne(), schultage: ladeSchultage() });
  const wohin = ausVerweis(verweis ?? await Linking.getInitialURL().catch(() => null));
  offeneErinnerung().then(e => { if (e) { z.erinnerung = e; male(); } });
  if (!z.ziel && !ladeGesehen()) await einfuehrung(); // wer schon ein Ziel hat, kennt die App
  else {
    if (z.ziel && !(z[wohin])) vergleicheNeu(null, { automatisch: true }); // Sofortstart
    else if (!z.ziel) geheIn('pz');
    if (wohin && wohin !== 'start') vonAussen(wohin);
  }
  Linking.addEventListener('url', ({ url }) => vonAussen(ausVerweis(url)));
  setInterval(ticken, 1000);
  AppState.addEventListener('change', zustand => {
    if (zustand !== 'active') return;
    runden = 0;
    if (Date.now() - letzterVersuch > 15000 && z.phase === 'pd') auffrischen();
    ticken();
  });
}
