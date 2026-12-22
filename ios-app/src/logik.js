// Fahrplan, Fußweg und Empfehlung. Bewusst ohne React, damit es einzeln testbar ist.

const WARTEZEIT_S = 60; // Mindestpuffer an der Haltestelle
const AN_HALTESTELLE_S = 120; // wer so nah dran ist, braucht keinen Puffer
const GLEICHSTAND_S = 120; // bis zu diesem Unterschied gewinnt das Einfachere: erst laufen, dann Rad
const RAD_ZUSCHLAG_S = 120; // auf- und abschließen
const SCHON_DA_M = 100;
const VERKEHRSMITTEL = 'BUS,TRAM,SUBWAY,SUBURBAN,REGIONAL_RAIL,REGIONAL_FAST_RAIL'; // ohne Fernzüge
const API = 'https://api.transitous.org/api';
const KENNUNG = 'bus-oder-laufen/1.1.0 (+https://www.busoderlaufen.de/impressum.html)'; // Transitous verlangt Name, Version und Kontakt

const ms = t => new Date(t).getTime();
export const uhr = t =>
  new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
export const min = s => `${Math.max(0, Math.round(s / 60))} min`;
// Dauer zwischen zwei Zeitpunkten nach den angezeigten Uhrzeiten, also ohne Sekunden. So passen Satz, Uhrzeiten und Minuten immer zusammen.
const spanne = (von, bis) => min((Math.floor(bis / 60000) - Math.floor(von / 60000)) * 60);
const km = m => `${(m / 1000).toFixed(1).replace('.', ',').replace(',0', '')} km`;

// Haltestellennamen ohne Stadt. Köln nennt zusätzlich den Stadtteil: „Köln Lindenthal Kitschburger Str.“
// Er entfällt bei Straßen und Plätzen und wenn er im Namen noch einmal vorkommt („Mülheim Bf Mülheim“), sonst bleibt er stehen.
// Straßennamen, die es an mehreren Haltestellen in Köln gibt, behalten ihn (geprüft an allen Kölner Haltestellen am 19.12.2026).
const VIERTEL = new Set(`
  Auweiler Bayenthal Bickendorf Bilderstöckchen Blumenberg Bocklemünd Braunsfeld Brück Buchforst Buchheim Chorweiler
  Dellbrück Deutz Dünnwald Ehrenfeld Eil Ensen Esch Feldkassel Finkenberg Flittard Fühlingen
  Godorf Gremberghoven Grengel Hahnwald Heimersdorf Hochkirchen Holweide Humboldt/Gremberg Höhenberg Höhenhaus Höningen
  Immendorf Junkersdorf Kalk Klettenberg Langel Libur Lind Lindenthal Lindweiler Longerich Lövenich
  Marienburg Marsdorf Mauenheim Merheim Merkenich Meschenich Mülheim Müngersdorf Neubrück Neuehrenfeld Niehl
  Nippes Ossendorf Ostheim Pesch Poll Porz Porz-Langel Raderberg Raderthal Rath/Heumar Rheinkassel
  Riehl Rodenkirchen Roggendorf Roggendorf/Thenhoven Rondorf Seeberg Stammheim Sülz Sürth Urbach Vingst
  Vogelsang Volkhoven/Weiler Wahn Wahnheide Weiden Weidenpesch Weiß Westhoven Widdersdorf Worringen Zollstock
  Zündorf`.trim().split(/\s+/));
const STRASSE = /^(Am|An|Auf|Im|In|Unter|Zum|Zur) |str\b|straße|platz|weg|allee|ring|gasse|gürtel|damm|ufer/i;
const MEHRFACH = ['Berliner Str.', 'Frankfurter Str.', 'Hauptstr.', 'Mauspfad'];
export function haltestelle(name) {
  const kurz = (name ?? 'unbekannt').replace(/^(Köln|Berlin|Stuttgart|Frankfurt( \(Main\)| am Main)?),? /, '').replace(' (Berlin)', '');
  if (!name?.startsWith('Köln ')) return kurz;
  const [viertel] = kurz.split(' '), rest = kurz.slice(viertel.length + 1);
  if (!VIERTEL.has(viertel) || MEHRFACH.includes(rest)) return kurz;
  return rest.includes(viertel) || STRASSE.test(rest) ? rest : kurz;
}

// Nur Städte, für die Transitous nachweislich Echtzeitdaten liefert (geprüft am 19.12.2026).
export const STAEDTE = [
  { id: 'berlin', name: 'Berlin', betrieb: 'BVG', land: 'BE', mitte: [52.52, 13.405] },
  { id: 'frankfurt', name: 'Frankfurt', betrieb: 'VGF', land: 'HE', mitte: [50.112, 8.683] },
  { id: 'koeln', name: 'Köln', betrieb: 'KVB', land: 'NW', mitte: [50.94, 6.96] },
  { id: 'stuttgart', name: 'Stuttgart', betrieb: 'SSB', land: 'BW', mitte: [48.777, 9.18] },
];
export const stadtMit = id => STAEDTE.find(s => s.id === id) ?? STAEDTE.find(s => s.id === 'koeln');
const UMKREIS_M = 60000; // weiter weg ergibt ein Vergleich mit dem Fußweg keinen Sinn

// Fehler einer Schnittstelle, art: offline, verbindung, antwort, daten (echtzeit: nur die Live-Daten fehlen)
const ausfall = (art, text) => Object.assign(new Error(text), { art });
const unlesbar = () => ausfall('daten', 'Die Fahrplanauskunft liefert gerade fehlerhafte Daten.');

// Wie viele Wege seit dem letzten Nachsehen abgefragt wurden. Transitous bittet ab 720 am Tag um Absprache (transitous.org/api).
let routen = 0;
export function neueRouten() {
  const anzahl = routen;
  routen = 0;
  return anzahl;
}

async function api(pfad, parameter) {
  if (pfad === 'v5/plan') routen += 1;
  const query = Object.entries(parameter)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), 20000);
  let text, status;
  try {
    const antwort = await fetch(`${API}/${pfad}?${query}`, {
      signal: abbruch.signal,
      headers: { 'User-Agent': KENNUNG },
    });
    status = antwort.status;
    if (antwort.ok) text = await antwort.text();
  } catch {
    throw ausfall(globalThis.navigator?.onLine === false ? 'offline' : 'verbindung',
      'Keine Verbindung zur Fahrplanauskunft. Bitte versuch es noch einmal.');
  } finally {
    clearTimeout(timer);
  }
  if (text === undefined) throw ausfall('antwort', `Die Fahrplanauskunft antwortet gerade nicht (Fehler ${status}).`);
  try { return JSON.parse(text); } catch { throw unlesbar(); }
}

export async function sucheAdresse(text, stadt) {
  const treffer = await api('v1/geocode', { text, language: 'de', place: stadt.mitte.join(','), placeBias: 2 });
  if (!Array.isArray(treffer)) throw unlesbar();
  const gesehen = new Set();
  return treffer
    .filter(t => Number.isFinite(t?.lat) && Number.isFinite(t.lon))
    .map(alsAdresse)
    .filter(t => t.name && !gesehen.has(t.name) && gesehen.add(t.name))
    .slice(0, 5);
}
function alsAdresse(t) {
  const ort = (t.areas || []).find(a => a.default)?.name;
  const strasse = t.type === 'PLACE' && t.street ? [t.street, t.houseNumber].filter(Boolean).join(' ') : '';
  const name = [t.name, strasse, [t.zip, ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  return { name, pos: `${t.lat},${t.lon}` };
}

// „Ich bin gerade zu Hause“: Adresse zum Standort, geschrieben wie bei der Suche. Gespeichert wird sie erst nach Bestätigung.
export const PRUEFE_ADRESSE = 'Stimmt die Adresse? Der Standort kann ein paar Hausnummern danebenliegen.';
export async function adresseHier({ latitude, longitude, accuracy }, stadt) {
  if (abstand(latitude, longitude, ...stadt.mitte) > UMKREIS_M) {
    throw new Error(`Du bist gerade nicht in der Nähe von ${stadt.name}. Wähle zuerst die passende Stadt.`);
  }
  if (accuracy > 200) throw new Error('Dein Standort ist dafür gerade zu ungenau. Bitte gib die Adresse ein.');
  const hier = await naechsteAdresse(latitude, longitude);
  if (!hier?.name) throw new Error('Hier habe ich keine Adresse gefunden. Bitte gib sie ein.');
  return alsAdresse(hier);
}

export async function bestimmeZiel(eingabe, gewaehlt, stadt) {
  const text = eingabe.trim();
  if (!text) throw new Error('Bitte gib deine Zieladresse ein.');
  if (gewaehlt?.name === text) return gewaehlt;
  const [erster] = await sucheAdresse(text, stadt);
  if (!erster) throw new Error('Diese Adresse habe ich nicht gefunden. Bitte prüfe die Schreibweise.');
  return erster;
}

// Neuestes zuerst, ohne Doppelte, höchstens drei.
export const merkeZiel = (liste, ziel) => [ziel, ...liste.filter(z => z.name !== ziel.name)].slice(0, 3);

export const alsZiel = schule => ({ name: `${schule.n}, ${schule.a}`, pos: schule.p, schule: true });
export const schulname = ziel => ziel.name.split(', ')[0];

// „Bescheid geben“: fertiger Text zum Verschicken. Nennt nie eine Adresse, nur „nach Hause“ oder den Namen der Schule.
export function nachricht({ karten }, ziel, zuhause, art) {
  const karte = karten.find(k => (art ? k.art === art : k.empfohlen)); // ohne Angabe der empfohlene Weg
  if (!karte) return null;
  const wohin = ziel.name === zuhause?.name ? ' nach Hause' : ziel.schule ? ' zur Schule' : ''; // welche Schule, wissen die Eltern
  const womit = karte.zeiten ? `Ich fahre ${karte.titel === 'Bus' ? 'mit dem Bus' : karte.titel === 'Bahn' ? 'mit der Bahn' : 'mit Bus und Bahn'}` // ohne Linien und Haltestelle
    : karte.titel === 'Fahrrad' ? 'Ich nehme das Rad' : 'Ich laufe';
  return `Ich mache mich auf den Weg${wohin}. ${womit}, Ankunft etwa ${karte.eta}.`;
}
export const whatsapp = text => `https://wa.me/?text=${encodeURIComponent(text)}`; // ohne Nummer fragt WhatsApp, an wen

// Anfangs angeheftete Schulen je Stadt. Wer seine Liste schon geändert hatte, bekommt die Liebfrauenschule einmal dazu (stand 2).
const LFS = 'Erzbischöfliche Liebfrauenschule Köln';
export function angeheftete(gespeichert) {
  const { koeln = ['Apostel-Gymnasium', LFS], stand, ...andere } = gespeichert ?? {};
  return { ...andere, koeln: stand === 2 || koeln.includes(LFS) ? koeln : [...koeln, LFS], stand: 2 };
}

// Früher gab es nur ein gespeichertes Ziel, auch für Schulen, und in Köln einen festen Knopf fürs APG.
// schule: null heißt nie gewählt, false heißt bewusst keine. Wer das APG schon kennt, behält es.
const APG = { name: 'Apostel-Gymnasium, Biggestr. 2, 50931 Köln', pos: '50.93292,6.91514', schule: true };
export function trenne(ziel, schule, stadt, angeheftet) {
  if (schule !== null) return { zuhause: ziel, schule: schule || null };
  if (ziel?.schule) return { zuhause: null, schule: ziel };
  const kenntApg = ziel && stadt.id === 'koeln' && angeheftet?.includes('Apostel-Gymnasium');
  return { zuhause: ziel, schule: kenntApg ? APG : null };
}

// Hinweis bei einer Störung. Nennt immer Verkehrsbetrieb und Stadt. Ohne ziel ist die Adresssuche gescheitert, die wiederholt sich nicht von selbst.
export function hinweis(stadt, art, ziel) {
  const kern = `Echtzeitdaten der ${stadt.betrieb} in ${stadt.name} sind gerade nicht verfügbar.`;
  if (art === 'echtzeit') return `${kern} Die Zeiten stammen aus dem Fahrplan.`;
  return [
    ziel?.schule && 'Für diese Schule konnten keine Verbindungen geladen werden.',
    kern,
    (art === 'offline' || art === 'verbindung') && 'Prüfe auch deine Internetverbindung.',
    ziel ? 'Die App versucht es automatisch weiter.' : 'Bitte versuch es gleich noch einmal.',
  ].filter(Boolean).join(' ');
}

// Ausfälle zusammenfassen: dieselbe Störung binnen 15 Minuten ist ein Eintrag. Ohne Standort und Ziel.
export function protokolliere(liste, stadt, art, jetzt = Date.now()) {
  const [letzter, ...rest] = liste;
  if (letzter && letzter.stadt === stadt.id && letzter.art === art && jetzt - letzter.bis < 900000) {
    return [{ ...letzter, bis: jetzt, anzahl: letzter.anzahl + 1 }, ...rest];
  }
  return [{ stadt: stadt.id, art, von: jetzt, bis: jetzt, anzahl: 1 }, ...liste].slice(0, 15);
}
const ARTEN = {
  offline: 'Gerät offline', verbindung: 'nicht erreichbar', antwort: 'Fehlermeldung vom Dienst',
  daten: 'fehlerhafte Daten', echtzeit: 'ohne Live-Daten',
};
export const protokollZeile = ({ von, art, anzahl }) =>
  `${new Date(von).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Berlin' })} ${uhr(von)}: `
  + `${ARTEN[art] ?? art}${anzahl > 1 ? ` (${anzahl}-mal)` : ''}`;

// Wartezeit bis zum nächsten Versuch: erst zügig, dann seltener, damit der Dienst nicht zusätzlich leidet.
export const naechsterVersuch = fehlschlaege => [20000, 40000, 60000][fehlschlaege - 1] ?? 120000;

// Nach einem misslungenen Auffrischen: alte Zeiten nur noch als alt gekennzeichnet zeigen, ohne Countdown und Empfehlung.
export const alsVeraltet = e => (e.veraltet ? e : {
  ...e,
  veraltet: true,
  titel: `Stand von ${e.stand} Uhr`,
  grund: 'Diese Zeiten sind nicht mehr aktuell.',
  ankunft: null,
  karten: e.karten.map(k => ({
    ...k, empfohlen: false, ankunft: null, zeiten: null, naechste: null, live: k.live && { art: 'offen', text: `Nicht aktuell, Stand ${e.stand} Uhr` },
  })),
});

// WMO-Wettercodes, jeweils bis einschließlich
const WETTER = [
  [0, 'klar'], [1, 'meist klar'], [2, 'wolkig'], [3, 'bedeckt'], [48, 'Nebel'], [55, 'Nieselregen'],
  [57, 'gefrierender Nieselregen'], [61, 'leichter Regen'], [63, 'Regen'], [65, 'starker Regen'],
  [67, 'gefrierender Regen'], [71, 'leichter Schneefall'], [73, 'Schneefall'], [75, 'starker Schneefall'],
  [77, 'Schneegriesel'], [80, 'leichte Schauer'], [81, 'Schauer'], [82, 'heftige Schauer'], [86, 'Schneeschauer'],
  [94, 'wechselhaft'], [99, 'Gewitter'],
];

const REGEN_MM = 0.1; // so viel in 15 Minuten zählt als Regen
// Das Wetter ist Beiwerk: Klappt es nicht, erscheint einfach keins.
async function wetter(latitude, longitude) {
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), 5000);
  try {
    // Auf etwa 1 km gerundet, genauer muss der Wetterdienst den Standort nicht kennen.
    const antwort = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(2)}&longitude=${longitude.toFixed(2)}`
      + '&current=temperature_2m,precipitation,weather_code&minutely_15=precipitation,snowfall&forecast_minutely_15=24&timeformat=unixtime', { signal: abbruch.signal });
    if (!antwort.ok) return null;
    const { current, minutely_15: bald } = await antwort.json();
    return {
      grad: Math.round(current.temperature_2m) || 0,
      code: current.weather_code,
      nass: current.weather_code >= 51 || current.precipitation > 0,
      // Jeder Wert gilt für die 15 Minuten vor seiner Uhrzeit.
      regen: bald.time.map((t, i) => ({ von: (t - 900) * 1000, bis: t * 1000, menge: bald.precipitation[i], schnee: bald.snowfall[i] > 0 }))
        .filter(r => r.menge >= REGEN_MM),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Wetter für einen Weg: Gewarnt wird vor Regen bis zur Ankunft, nicht danach. Ohne Ankunft zählt die nächste Stunde.
function wetterUnterwegs(lage, jetzt, ankunft = jetzt + 3600000, mitRad = false) {
  if (!lage) return null;
  const { grad, code, nass } = lage;
  const kommt = lage.regen.find(r => r.bis > jetzt);
  const bald = !nass && kommt?.von < ankunft;
  const danach = !nass && !bald && kommt?.von < ankunft + 3600000;
  const schnee = nass ? (code >= 71 && code <= 77) || code === 85 || code === 86 : kommt?.schnee;
  const wann = bald && (kommt.von > jetzt ? `Ab etwa ${uhr(kommt.von)} Uhr` : 'Gleich');
  const schutz = mitRad ? 'Denk an eine Regenjacke.' : 'Denk an Schirm oder Jacke.';
  const hinweis = nass ? ` ${schutz}`
    : bald ? ` ${wann} kann es ${schnee ? 'schneien' : 'regnen'}. ${schutz}`
      : danach ? ` Du bist vor dem ${schnee ? 'Schnee' : 'Regen'} da.` : '';
  return {
    text: `Wetter: ${grad} °C, ${WETTER.find(([bis]) => code <= bis)?.[1] ?? 'wechselhaft'}.${hinweis}`,
    art: nass ? 'nass' : bald ? 'bald' : 'trocken',
    symbol: nass ? (code >= 95 ? '⛈️' : schnee ? '🌨️' : '🌧️') : bald ? (schnee ? '🌨️' : '🌦️') : '',
  };
}

const punkt = pos => pos.split(',').map(Number); // '50.94,6.96'
// Luftlinie in Metern, auf kurze Strecken genau genug
function abstand(lat1, lon1, lat2, lon2) {
  const grad = Math.PI / 180;
  return 6371000 * grad * Math.hypot(lat2 - lat1, (lon2 - lon1) * Math.cos(lat1 * grad));
}

// Wohin beim Öffnen? An Schultagen von zu Hause zur Schule, sonst nach Hause.
const ZU_HAUSE_M = 300;
export function vorschlag({ latitude, longitude }, zuhause, schule, land) {
  if (!zuhause || !schule) return zuhause ?? schule;
  const [h, s] = [zuhause, schule].map(z => abstand(latitude, longitude, ...punkt(z.pos)));
  return h <= ZU_HAUSE_M && h <= s && !schulfrei(land) ? schule : zuhause;
}

// Ferien und unterrichtsfreie Einzeltage aus den Ferienordnungen der Länder, erster und letzter Tag (Stand 19.12.2026).
// Sie reichen bis Sommer 2030. Bewegliche Ferientage legt jede Schule selbst fest, sie fehlen hier.
const FERIEN = {
  BE: `2026-12-23/2027-01-02 2027-02-01/2027-02-06 2027-03-22/2027-04-02 2027-05-07 2027-05-18/2027-05-19 2027-07-01/2027-08-14
    2027-10-11/2027-10-23 2027-12-22/2027-12-31 2028-01-31/2028-02-05 2028-04-10/2028-04-22 2028-05-26 2028-06-01/2028-06-02 2028-07-01/2028-08-12
    2028-10-02/2028-10-14 2028-12-22/2029-01-02 2029-01-29/2029-02-03 2029-03-09 2029-03-26/2029-04-06 2029-04-30 2029-05-11 2029-05-22/2029-05-25 2029-07-01/2029-08-11
    2029-10-01/2029-10-12 2029-12-21/2030-01-04 2030-02-04/2030-02-09 2030-04-15/2030-04-26 2030-05-31 2030-06-07 2030-07-04/2030-08-17`,
  BW: `2026-12-23/2027-01-09 2027-03-25 2027-03-30/2027-04-03 2027-05-18/2027-05-29 2027-07-29/2027-09-11
    2027-11-02/2027-11-06 2027-12-23/2028-01-08 2028-04-13 2028-04-18/2028-04-22 2028-06-06/2028-06-17 2028-07-27/2028-09-09
    2028-10-30/2028-11-03 2028-12-23/2029-01-05 2029-03-26/2029-04-07 2029-05-22/2029-06-01 2029-07-26/2029-09-08
    2029-10-29/2029-11-02 2029-12-22/2030-01-05 2030-04-15/2030-04-26 2030-06-11/2030-06-21 2030-07-25/2030-09-07`,
  HE: `2026-12-23/2027-01-12 2027-03-22/2027-04-02 2027-06-28/2027-08-06
    2027-10-04/2027-10-16 2027-12-23/2028-01-11 2028-04-03/2028-04-14 2028-07-03/2028-08-11
    2028-10-09/2028-10-20 2028-12-27/2029-01-12 2029-03-29/2029-04-13 2029-07-16/2029-08-24
    2029-10-15/2029-10-26 2029-12-24/2030-01-11 2030-04-08/2030-04-22 2030-07-22/2030-08-30`,
  NW: `2026-12-23/2027-01-06 2027-03-22/2027-04-03 2027-05-18 2027-07-19/2027-08-31
    2027-10-23/2027-11-06 2027-12-24/2028-01-08 2028-04-10/2028-04-22 2028-07-10/2028-08-22
    2028-10-23/2028-11-04 2028-12-21/2029-01-05 2029-03-26/2029-04-07 2029-05-22 2029-07-02/2029-08-14
    2029-10-15/2029-10-27 2029-12-20/2030-01-04 2030-04-15/2030-04-27 2030-06-24/2030-08-06`,
};
const FEIERTAGE = '01-01 05-01 10-03 12-25 12-26'; // bundesweit
const LANDESFEIERTAGE = { BE: '03-08', BW: '01-06 11-01', HE: '', NW: '11-01' };
const BEWEGLICH = [-2, 1, 39, 50]; // Karfreitag, Ostermontag, Himmelfahrt, Pfingstmontag in Tagen nach Ostersonntag
const FRONLEICHNAM = 60; // nicht in Berlin

// Ist an diesem Tag keine Schule, weil Wochenende, Ferien oder Feiertag ist? Gerechnet wird mit dem Datum in Deutschland.
export function schulfrei(land, zeit = Date.now()) {
  const [monat, tag, jahr] = new Date(zeit)
    .toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Berlin' }).match(/\d+/g);
  const heute = `${jahr}-${monat}-${tag}`, mitternacht = Date.UTC(jahr, monat - 1, tag);
  if ([0, 6].includes(new Date(mitternacht).getUTCDay())) return true;
  if (`${FEIERTAGE} ${LANDESFEIERTAGE[land]}`.includes(`${monat}-${tag}`)) return true;
  // Ostersonntag nach Gauß, ohne dessen Ausnahmen gültig bis 2048
  const d = (19 * (jahr % 19) + 24) % 30;
  const ostern = Date.UTC(jahr, 2, 22 + d + ((2 * (jahr % 4) + 4 * (jahr % 7) + 6 * d + 5) % 7));
  const nachOstern = Math.round((mitternacht - ostern) / 86400000);
  if (BEWEGLICH.includes(nachOstern) || (nachOstern === FRONLEICHNAM && land !== 'BE')) return true;
  return FERIEN[land].split(/\s+/).some(abschnitt => {
    const [von, bis = von] = abschnitt.split('/');
    return von <= heute && heute <= bis;
  });
}

// Wie viel Luft bleibt bis zum Schulbeginn? Nur an Schultagen und nur, wenn er bald ansteht. beginn: '8:00'
const minuten = zeit => zeit.split(':').reduce((h, m) => h * 60 + Number(m), 0);
export const BEGINNZEITEN = Array.from({ length: 37 }, (_, i) => `${7 + Math.floor(i / 12)}:${String((i % 12) * 5).padStart(2, '0')}`);
export function schulzeit(ankunft, beginn, land, jetzt = Date.now()) {
  const bis = minuten(beginn) - minuten(uhr(jetzt));
  if (bis > 180 || bis < -30 || schulfrei(land, jetzt)) return null;
  const luft = minuten(beginn) - minuten(uhr(ankunft));
  if (luft < 0) return { art: 'spaet', titel: 'Du kommst zu spät zur Schule', text: `${-luft} min nach Schulbeginn (${beginn} Uhr).` };
  if (luft < 5) return { art: 'knapp', text: `Das wird knapp: Du bist ${luft ? `${luft} min vor` : 'genau zum'} Schulbeginn da (${beginn} Uhr).` };
  return { art: 'gut', text: `Du bist ${luft} min vor Schulbeginn da (${beginn} Uhr).` };
}

// Null, wenn im Umkreis von 500 m keine Adresse liegt.
async function naechsteAdresse(latitude, longitude) {
  const treffer = await api('v1/reverse-geocode', {
    place: `${latitude.toFixed(5)},${longitude.toFixed(5)}`, type: 'ADDRESS', language: 'de',
  });
  if (!Array.isArray(treffer)) throw unlesbar();
  const m = abstand(latitude, longitude, treffer[0]?.lat, treffer[0]?.lon);
  return m <= 500 ? { ...treffer[0], m } : null;
}

// Adresse zum Standort, kurz geschrieben. Auch nur Beiwerk: Klappt es nicht oder dauert es zu lange, bleibt sie weg.
async function ortsname(latitude, longitude, accuracy) {
  let timer;
  const zuLange = new Promise(fertig => { timer = setTimeout(fertig, 4000, null); });
  const suche = async () => {
    const naechste = await naechsteAdresse(latitude, longitude);
    if (!naechste) return null;
    const name = naechste.m <= 60 && !(accuracy > 100) ? naechste.name : `Nähe ${naechste.street || naechste.name}`;
    return name.replace(/straße\b/g, 'str.').replace(/Straße\b/g, 'Str.').replace(/ (?=\d)/, '\u00a0');
  };
  try {
    return await Promise.race([suche().catch(() => null), zuLange]);
  } finally {
    clearTimeout(timer);
  }
}

// Fuß- und Radweg bleiben gleich, solange man am selben Ort ist. Beim Auffrischen fragt die App dann nur den Fahrplan neu ab.
const GLEICHER_ORT_M = 50;
const wege = {}; // je modus der zuletzt geholte
// modus: WALK oder BIKE
async function direktweg(von, nach, modus) {
  const alt = wege[modus];
  if (alt?.nach === nach && abstand(...punkt(alt.von), ...punkt(von)) < GLEICHER_ORT_M) return alt.weg;
  const plan = await api('v5/plan', {
    fromPlace: von, toPlace: nach, directModes: modus, transitModes: '', maxDirectTime: 21600,
  });
  const treffer = plan.direct?.[0];
  if (!treffer) return null;
  const weg = { s: treffer.duration, m: treffer.legs.reduce((a, l) => a + (l.distance || 0), 0) };
  wege[modus] = { von, nach, weg };
  return weg;
}

const fahrplan = (von, jetzt, ziel) => api('v5/plan', {
  fromPlace: von, toPlace: ziel.pos, time: new Date(jetzt).toISOString(),
  transitModes: VERKEHRSMITTEL, directModes: '', numItineraries: 6, maxPreTransitTime: 1800, maxPostTransitTime: 1800,
});

const linie = f => {
  const name = f.routeShortName || f.displayName || '';
  return /^(U|S|RE|RB) ?\d/.test(name) ? name : `${f.mode === 'BUS' ? 'Bus' : 'Bahn'} ${name}`.trim();
};
const sekunden = (von, bis) => (ms(bis) - ms(von)) / 1000;
const fahrtId = f => f.tripId ?? `${linie(f)} ${f.scheduledStartTime}`;
export const route = (pos, art = 'walking') => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pos)}&travelmode=${art}`;

// Was der Countdown gerade anzeigen soll. null: Abfahrt vorbei, neu berechnen.
export function countdown({ losgehen, spaetestens, abfahrt }, jetzt) {
  const rest = bis => {
    const s = Math.ceil((bis - jetzt) / 1000);
    const zwei = n => String(n).padStart(2, '0');
    const h = Math.floor(s / 3600);
    return `${h ? `${h}:${zwei(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${zwei(s % 60)}`;
  };
  if (jetzt < losgehen) return { was: 'Losgehen in', wert: rest(losgehen) };
  if (jetzt < spaetestens) return { was: 'Jetzt losgehen!', wert: rest(spaetestens) };
  if (jetzt < abfahrt) return { was: 'Abfahrt in', wert: rest(abfahrt) };
  return null;
}

// Transitous liefert ab und zu kaputte Abschnitte: Ankunft nicht nach der Abfahrt, oder ohne Live-Daten andere Zeiten als
// im Fahrplan (22.12.2026, Köln: Bahn 7 ab 09:18 statt 09:23, Ankunft 09:18). Die Ankunft wäre falsch, die Verbindung fällt weg.
function kaputt(l) {
  if (l.mode === 'WALK') return false;
  const ab = ms(l.startTime), an = ms(l.endTime);
  if (!(an > ab)) return true;
  return !l.realTime && (ab !== ms(l.scheduledStartTime) || an !== ms(l.scheduledEndTime));
}

async function besteFahrt(von, jetzt, ziel) {
  const plan = await fahrplan(von, jetzt, ziel);
  if (!Array.isArray(plan?.itineraries)) throw unlesbar();
  const auswahl = plan.itineraries
    .map(it => {
      const i = it.legs.findIndex(l => l.mode !== 'WALK');
      if (i < 0 || it.legs.some(l => l.cancelled || kaputt(l))) return null;
      const fahrten = it.legs.filter(l => l.mode !== 'WALK');
      const hin = it.legs.slice(0, i).reduce((a, l) => a + l.duration, 0);
      const ab = ms(fahrten[0].startTime);
      return { hin, ab, warten: (ab - jetzt) / 1000 - hin, eta: ms(it.endTime), fahrten };
    })
    .filter(o => o && Number.isFinite(o.warten + o.eta) && o.warten >= (o.hin <= AN_HALTESTELLE_S ? 0 : WARTEZEIT_S))
    .sort((a, b) => a.eta - b.eta || a.fahrten.length - b.fahrten.length || b.ab - a.ab);
  const [beste] = auswahl;
  if (!beste) return null;
  // Wer sie verpasst, steht an der Haltestelle. Eine andere zählt nur, wenn man sie von hier aus danach noch erreicht.
  const spaeter = auswahl.filter(o => o.ab > beste.ab && fahrtId(o.fahrten[0]) !== fahrtId(beste.fahrten[0]));
  const naechste = spaeter.find(o => o.fahrten[0].from.name === beste.fahrten[0].from.name)
    ?? spaeter.find(o => o.ab - o.hin * 1000 >= beste.ab);
  // Fehlen die Live-Daten bei allen nahen Abfahrten, ist wohl die Schnittstelle des Betriebs ausgefallen.
  const nahe = plan.itineraries.map(it => it.legs.find(l => l.mode !== 'WALK')).filter(l => l && ms(l.startTime) - jetzt < 2700000);
  return { ...beste, naechste, ohneLive: nahe.length >= 3 && nahe.every(l => !l.realTime) };
}

function verpasst({ fahrten: [erste], naechste }) {
  if (!naechste) return null;
  const [dann] = naechste.fahrten;
  const ort = dann.from.name === erste.from.name ? '' : ` ab ${haltestelle(dann.from.name)}`;
  const was = !ort && linie(dann) === linie(erste) ? `${dann.mode === 'BUS' ? 'Der' : 'Die'} nächste fährt` : `Danach fährt ${linie(dann)}`;
  return `Verpasst? ${was}${ort} um ${uhr(naechste.ab)}.`;
}

function fahrtZeilen({ hin, ab, warten, eta, fahrten }) {
  const zeilen = [
    [`Zur Haltestelle ${haltestelle(fahrten[0].from.name)}`, min(hin)],
    [`Warten, Abfahrt ${uhr(ab)}`, spanne(ab - warten * 1000, ab)],
  ];
  fahrten.forEach((f, i) => {
    if (i) zeilen.push([`Umsteigen, Abfahrt ${uhr(f.startTime)}`, min(sekunden(fahrten[i - 1].endTime, f.startTime))]);
    zeilen.push([`${linie(f)} bis ${haltestelle(f.to.name)}`, min(sekunden(f.startTime, f.endTime))]);
  });
  zeilen.push(['Zu Fuß zum Ziel', min((eta - ms(fahrten[fahrten.length - 1].endTime)) / 1000)]);
  return zeilen;
}

// Pünktlichkeit der ersten Fahrt; die Ankunftszeiten rechnen Verspätungen bereits ein.
function puenktlichkeit(fahrt) {
  const diff = Math.round((ms(fahrt.startTime) - ms(fahrt.scheduledStartTime)) / 60000);
  if (!fahrt.realTime || !Number.isFinite(diff)) return { art: 'offen', text: 'Keine Live-Daten, Zeiten laut Fahrplan' };
  if (!diff) return { art: 'gut', text: 'Pünktlich (live)' };
  if (Math.abs(diff) > 90) return { art: 'gut', text: 'Abfahrt live gemeldet' }; // So viel ist fast immer eine falsch zugeordnete Planzeit.
  const zeiten = `${uhr(fahrt.startTime)} statt ${uhr(fahrt.scheduledStartTime)}`;
  return diff > 0
    ? { art: 'spaet', text: `${diff} min Verspätung: ${zeiten}` }
    : { art: 'spaet', text: `${-diff} min zu früh: ${zeiten}` };
}

// Auf gleicher Höhe gewinnt, was hier weiter vorn steht.
const WEGE = { fuss: 'zu Fuß', rad: 'mit dem Rad', fahrt: 'mit Bus oder Bahn' };

// Ergebnis und Fehler getrennt, damit ein Ausfall nicht alles mitreißt. Was beim Lesen der Antwort scheitert, zählt als fehlerhafte Daten.
const versuche = async p => {
  try { return [await p]; } catch (f) { return [null, f.art ? f : unlesbar()]; }
};

function begruende(art, etas, ohneFussweg) {
  const andere = Object.keys(etas).filter(a => a !== art).sort((a, b) => etas[a] - etas[b]);
  if (ohneFussweg) return 'Der Fußweg ließ sich gerade nicht berechnen und fehlt im Vergleich.';
  if (!andere.length) return etas.fahrt ? 'Einen Fußweg habe ich nicht gefunden.' : 'Gerade passt weder Bus noch Bahn.';
  const zweiter = etas[andere[0]];
  if (zweiter - etas[art] > GLEICHSTAND_S * 1000) return `Du bist ${spanne(etas[art], zweiter)} früher da als ${WEGE[andere[0]]}.`;
  const satz = `${art === 'fuss' ? 'Zu Fuß' : 'Mit dem Rad'} bist du etwa so schnell wie ${WEGE[andere[0]]}`;
  return andere[0] === 'fahrt' ? `${satz} und musst auf nichts warten.` : `${satz}.`;
}

// Liefert alles, was die Oberfläche anzeigt, fertig formuliert.
export async function vergleiche({ latitude, longitude, accuracy }, ziel, mitRad, stadt) {
  if (abstand(latitude, longitude, ...stadt.mitte) > UMKREIS_M) {
    throw new Error(`Du bist gerade nicht in der Nähe von ${stadt.name}. Oben neben dem Titel kannst du die Stadt wechseln.`);
  }
  const jetzt = Date.now();
  const von = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const [[fahrt, fehler], [fuss, fussFehler], [rad, radFehler], lage, ort] = await Promise.all([
    versuche(besteFahrt(von, jetzt, ziel)),
    versuche(direktweg(von, ziel.pos, 'WALK')),
    versuche(mitRad ? direktweg(von, ziel.pos, 'BIKE') : null),
    wetter(latitude, longitude),
    ortsname(latitude, longitude, accuracy),
  ]);
  if (!fahrt && !fuss && !rad) {
    throw fehler ?? fussFehler ?? new Error(ziel.schule ? 'Für diese Schule konnten keine Verbindungen geladen werden.' : 'Von hier habe ich keinen Weg zum Ziel gefunden.');
  }

  const etas = {};
  if (fuss) etas.fuss = jetzt + fuss.s * 1000;
  if (rad) etas.rad = jetzt + (rad.s + RAD_ZUSCHLAG_S) * 1000;
  if (fahrt) etas.fahrt = fahrt.eta;
  const frueheste = Math.min(...Object.values(etas));
  const art = Object.keys(WEGE).find(a => etas[a] <= frueheste + GLEICHSTAND_S * 1000);
  const da = Boolean(fuss && fuss.m < SCHON_DA_M && !(accuracy > 200));

  const karte = (welche, symbol, titel, rest) => ({
    art: welche, symbol, titel, kurz: titel,
    empfohlen: !da && !fehler && welche === art,
    sortierung: welche === art ? 0 : etas[welche] ?? Number.MAX_VALUE,
    eta: etas[welche] ? uhr(etas[welche]) : '–',
    ankunft: etas[welche] ?? null,
    info: etas[welche] ? `Ankunft in ${spanne(jetzt, etas[welche])}`
      : welche === 'fahrt' ? 'In nächster Zeit keine passende Verbindung'
        : (welche === 'fuss' ? fussFehler : radFehler) ? 'Ließ sich gerade nicht berechnen' : 'Keinen Weg gefunden',
    zeilen: [],
    ...rest,
  });
  const karten = [karte('fuss', '🚶', 'Zu Fuß', {
    wetter: wetterUnterwegs(lage, jetzt, etas.fuss),
    ...(fuss && {
      zeilen: [['Direkt zum Ziel', fuss.m < 1000 ? `${Math.round(fuss.m / 10) * 10} m` : km(fuss.m)]],
      maps: { text: 'Route in Google Maps', url: route(ziel.pos) },
    }),
  })];

  let titel = 'Lauf los';
  let grund = begruende(art, etas, fussFehler);
  if (da) {
    titel = 'Du bist schon da';
    grund = 'Dein Ziel ist weniger als 100 m entfernt. Wähle unten ein anderes.';
  } else {
    const linien = fahrt?.fahrten.map(linie);
    const nurBus = fahrt?.fahrten.every(f => f.mode === 'BUS');
    const nurBahn = fahrt?.fahrten.every(f => f.mode !== 'BUS');
    if (art === 'rad') titel = 'Nimm das Rad';
    if (art === 'fahrt') titel = `Nimm ${linien.length > 1 ? '' : nurBus ? 'den ' : 'die '}${linien.join(' + ')}`;
    if (fehler) {
      titel = 'Ohne Bus und Bahn';
      grund = 'Die Verbindungen fehlen gerade, deshalb gibt es keine Empfehlung.';
    } else karten.push(karte('fahrt', nurBus ? '🚌' : nurBahn ? '🚋' : '🚌🚋', nurBus ? 'Bus' : nurBahn ? 'Bahn' : 'Bus und Bahn', fahrt && {
      live: puenktlichkeit(fahrt.fahrten[0]),
      linie: linie(fahrt.fahrten[0]),
      linien: linien.join(' + '),
      ...(linien.length === 1 && { kurz: linien[0] }),
      naechste: verpasst(fahrt),
      fahrtId: fahrtId(fahrt.fahrten[0]),
      haltestelle: haltestelle(fahrt.fahrten[0].from.name),
      zeilen: fahrtZeilen(fahrt),
      zeiten: {
        losgehen: fahrt.ab - (fahrt.hin + WARTEZEIT_S) * 1000,
        spaetestens: fahrt.ab - fahrt.hin * 1000,
        abfahrt: fahrt.ab,
      },
      maps: { text: 'Weg zur Haltestelle in Google Maps', url: route(`${fahrt.fahrten[0].from.lat},${fahrt.fahrten[0].from.lon}`) },
    }));
    if (mitRad) {
      karten.push(karte('rad', '🚲', 'Fahrrad', {
        wetter: wetterUnterwegs(lage, jetzt, etas.rad, true),
        ...(rad && {
          zeilen: [[`Direkt zum Ziel, ${km(rad.m)}`, spanne(jetzt, jetzt + rad.s * 1000)], ['Auf- und abschließen', min(RAD_ZUSCHLAG_S)]],
          maps: { text: 'Fahrradroute in Google Maps', url: route(ziel.pos, 'bicycling') },
        }),
      }));
    }
  }
  if (accuracy > 200) grund += ` Achtung: Dein Standort ist nur auf etwa ${Math.round(accuracy)} m genau.`;

  const stoerung = da ? null : fehler ? fehler.art : fahrt?.ohneLive ? 'echtzeit' : null;
  return { ziel: ziel.name, ort, da, stoerung, wetterFehlt: !lage, stand: uhr(jetzt), titel, grund, ankunft: da || fehler ? null : etas[art], karten: karten.sort((a, b) => a.sortierung - b.sortierung) };
}
