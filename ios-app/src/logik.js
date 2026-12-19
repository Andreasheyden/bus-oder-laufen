// Fahrplan, Fußweg und Empfehlung. Bewusst ohne React, damit es einzeln testbar ist.

const WARTEZEIT_S = 60; // Mindestpuffer an der Haltestelle
const AN_HALTESTELLE_S = 120; // wer so nah dran ist, braucht keinen Puffer
const GLEICHSTAND_S = 120; // bis zu diesem Unterschied gewinnt das Einfachere: erst laufen, dann Rad
const RAD_ZUSCHLAG_S = 120; // auf- und abschließen
const SCHON_DA_M = 100;
const VERKEHRSMITTEL = 'BUS,TRAM,SUBWAY,SUBURBAN,REGIONAL_RAIL,REGIONAL_FAST_RAIL'; // ohne Fernzüge
const API = 'https://api.transitous.org/api';
const KENNUNG = 'bus-oder-laufen/1.0.0'; // Transitous verlangt Name und Version der App

const ms = t => new Date(t).getTime();
export const uhr = t =>
  new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
export const min = s => `${Math.max(0, Math.round(s / 60))} min`;
const km = m => `${(m / 1000).toFixed(1).replace('.', ',').replace(',0', '')} km`;
const ohneStadt = name => (name ?? 'unbekannt').replace(/^(Köln|Berlin|Stuttgart|Frankfurt( \(Main\))?) /, '').replace(/ \(Berlin\)$/, '');

// Nur Städte, für die Transitous nachweislich Echtzeitdaten liefert (geprüft am 19.12.2026).
export const STAEDTE = [
  { id: 'berlin', name: 'Berlin', betrieb: 'BVG', mitte: [52.52, 13.405] },
  { id: 'frankfurt', name: 'Frankfurt', betrieb: 'VGF', mitte: [50.112, 8.683] },
  { id: 'koeln', name: 'Köln', betrieb: 'KVB', mitte: [50.94, 6.96] },
  { id: 'stuttgart', name: 'Stuttgart', betrieb: 'SSB', mitte: [48.777, 9.18] },
];
export const stadtMit = id => STAEDTE.find(s => s.id === id) ?? STAEDTE.find(s => s.id === 'koeln');
const UMKREIS_M = 60000; // weiter weg ergibt ein Vergleich mit dem Fußweg keinen Sinn

// Fehler einer Schnittstelle, art: offline, verbindung, antwort, daten (echtzeit: nur die Live-Daten fehlen)
const ausfall = (art, text) => Object.assign(new Error(text), { art });
const unlesbar = () => ausfall('daten', 'Die Fahrplanauskunft liefert gerade fehlerhafte Daten.');

async function api(pfad, parameter) {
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
export function nachricht({ karten }, ziel, zuhause) {
  const karte = karten.find(k => k.empfohlen);
  if (!karte) return null;
  const wohin = ziel.name === zuhause?.name ? ' nach Hause' : ziel.schule ? ` zur Schule (${schulname(ziel)})` : '';
  const womit = karte.zeiten ? `${karte.linien} ab ${karte.haltestelle} um ${uhr(karte.zeiten.abfahrt)}`
    : karte.titel === 'Fahrrad' ? 'Ich nehme das Rad' : 'Ich laufe';
  return `Ich mache mich auf den Weg${wohin}. ${womit}, Ankunft etwa ${karte.eta}.`;
}
export const whatsapp = text => `https://wa.me/?text=${encodeURIComponent(text)}`; // ohne Nummer fragt WhatsApp, an wen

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
    ...k, empfohlen: false, zeiten: null, naechste: null, live: k.live && { art: 'offen', text: `Nicht aktuell, Stand ${e.stand} Uhr` },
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

// Das Wetter ist Beiwerk: Klappt es nicht, erscheint einfach keins.
async function wetter(latitude, longitude) {
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), 5000);
  try {
    // Auf etwa 1 km gerundet, genauer muss der Wetterdienst den Standort nicht kennen.
    const antwort = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(2)}&longitude=${longitude.toFixed(2)}`
      + '&current=temperature_2m,precipitation,weather_code&minutely_15=precipitation&forecast_minutely_15=5', { signal: abbruch.signal });
    if (!antwort.ok) return null;
    const { current, minutely_15: bald } = await antwort.json();
    const code = current.weather_code;
    const lage = WETTER.find(([bis]) => code <= bis)?.[1] ?? 'wechselhaft';
    const nass = code >= 51 || current.precipitation > 0;
    const regenBald = !nass && bald.precipitation.reduce((a, b) => a + b, 0) >= 0.2;
    const hinweis = nass ? ' Denk an Schirm oder Jacke.' : regenBald ? ' In der nächsten Stunde kann es nass werden.' : '';
    const schnee = (code >= 71 && code <= 77) || code === 85 || code === 86;
    return {
      text: `Wetter: ${Math.round(current.temperature_2m) || 0} °C, ${lage}.${hinweis}`,
      art: nass ? 'nass' : regenBald ? 'bald' : 'trocken',
      symbol: !nass ? (regenBald ? '🌦️' : '') : code >= 95 ? '⛈️' : schnee ? '🌨️' : '🌧️',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Luftlinie in Metern, auf kurze Strecken genau genug
function abstand(lat1, lon1, lat2, lon2) {
  const grad = Math.PI / 180;
  return 6371000 * grad * Math.hypot(lat2 - lat1, (lon2 - lon1) * Math.cos(lat1 * grad));
}

// Wohin beim Öffnen? Von zu Hause zur Schule, sonst nach Hause.
const ZU_HAUSE_M = 300;
export function vorschlag({ latitude, longitude }, zuhause, schule) {
  if (!zuhause || !schule) return zuhause ?? schule;
  const [h, s] = [zuhause, schule].map(z => abstand(latitude, longitude, ...z.pos.split(',').map(Number)));
  return h <= ZU_HAUSE_M && h <= s ? schule : zuhause;
}

// Wie viel Luft bleibt bis zum Schulbeginn? Nur werktags und nur, wenn er bald ansteht. beginn: '8:00'
const minuten = zeit => zeit.split(':').reduce((h, m) => h * 60 + Number(m), 0);
export const BEGINNZEITEN = Array.from({ length: 37 }, (_, i) => `${7 + Math.floor(i / 12)}:${String((i % 12) * 5).padStart(2, '0')}`);
export function schulzeit(ankunft, beginn, jetzt = Date.now()) {
  const bis = minuten(beginn) - minuten(uhr(jetzt));
  const tag = new Date(jetzt).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Europe/Berlin' });
  if (/^S/.test(tag) || bis > 180 || bis < -30) return null;
  const luft = minuten(beginn) - minuten(uhr(ankunft));
  if (luft < 0) return { art: 'spaet', text: `Du kommst ${-luft} min nach Schulbeginn an (${beginn} Uhr).` };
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

// modus: WALK oder BIKE
async function direktweg(von, nach, modus) {
  const plan = await api('v5/plan', {
    fromPlace: von, toPlace: nach, directModes: modus, transitModes: '', maxDirectTime: 21600,
  });
  const weg = plan.direct?.[0];
  return weg ? { s: weg.duration, m: weg.legs.reduce((a, l) => a + (l.distance || 0), 0) } : null;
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

async function besteFahrt(von, jetzt, ziel) {
  const plan = await fahrplan(von, jetzt, ziel);
  if (!Array.isArray(plan?.itineraries)) throw unlesbar();
  const auswahl = plan.itineraries
    .map(it => {
      const i = it.legs.findIndex(l => l.mode !== 'WALK');
      if (i < 0 || it.legs.some(l => l.cancelled)) return null;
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
  const ort = dann.from.name === erste.from.name ? '' : ` ab ${ohneStadt(dann.from.name)}`;
  const was = !ort && linie(dann) === linie(erste) ? `${dann.mode === 'BUS' ? 'Der' : 'Die'} nächste fährt` : `Danach fährt ${linie(dann)}`;
  return `Verpasst? ${was}${ort} um ${uhr(naechste.ab)}.`;
}

function fahrtZeilen({ hin, ab, warten, eta, fahrten }) {
  const zeilen = [
    [`Zur Haltestelle ${ohneStadt(fahrten[0].from.name)}`, min(hin)],
    [`Warten, Abfahrt ${uhr(ab)}`, min(warten)],
  ];
  fahrten.forEach((f, i) => {
    if (i) zeilen.push([`Umsteigen, Abfahrt ${uhr(f.startTime)}`, min(sekunden(fahrten[i - 1].endTime, f.startTime))]);
    zeilen.push([`${linie(f)} bis ${ohneStadt(f.to.name)}`, min(sekunden(f.startTime, f.endTime))]);
  });
  zeilen.push(['Zu Fuß zum Ziel', min((eta - ms(fahrten[fahrten.length - 1].endTime)) / 1000)]);
  return zeilen;
}

// Pünktlichkeit der ersten Fahrt; die Ankunftszeiten rechnen Verspätungen bereits ein.
function puenktlichkeit(fahrt) {
  const diff = Math.round((ms(fahrt.startTime) - ms(fahrt.scheduledStartTime)) / 60000);
  if (!fahrt.realTime || !Number.isFinite(diff)) return { art: 'offen', text: 'Keine Live-Daten, Zeiten laut Fahrplan' };
  if (!diff) return { art: 'gut', text: 'Pünktlich (live)' };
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
  const vorsprung = (etas[andere[0]] - etas[art]) / 1000;
  if (vorsprung > GLEICHSTAND_S) return `Du bist ${min(vorsprung)} früher da als ${WEGE[andere[0]]}.`;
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
    info: etas[welche] ? `Ankunft in ${min((etas[welche] - jetzt) / 1000)}`
      : welche === 'fahrt' ? 'In nächster Zeit keine passende Verbindung'
        : (welche === 'fuss' ? fussFehler : radFehler) ? 'Ließ sich gerade nicht berechnen' : 'Keinen Weg gefunden',
    zeilen: [],
    ...rest,
  });
  const karten = [karte('fuss', '🚶', 'Zu Fuß', {
    wetter: lage,
    ...(fuss && {
      zeilen: [['Direkt zum Ziel', fuss.m < 1000 ? `${Math.round(fuss.m / 10) * 10} m` : km(fuss.m)]],
      maps: { text: 'Route in Google Maps', url: route(ziel.pos) },
    }),
  })];

  let titel = 'Lauf los';
  let grund = begruende(art, etas, fussFehler);
  if (da) {
    titel = 'Du bist schon da';
    grund = 'Dein Ziel ist weniger als 100 m entfernt.';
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
      haltestelle: ohneStadt(fahrt.fahrten[0].from.name),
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
        wetter: lage,
        ...(rad && {
          zeilen: [[`Direkt zum Ziel, ${km(rad.m)}`, min(rad.s)], ['Auf- und abschließen', min(RAD_ZUSCHLAG_S)]],
          maps: { text: 'Fahrradroute in Google Maps', url: route(ziel.pos, 'bicycling') },
        }),
      }));
    }
  }
  if (accuracy > 200) grund += ` Achtung: Dein Standort ist nur auf etwa ${Math.round(accuracy)} m genau.`;

  const stoerung = da ? null : fehler ? fehler.art : fahrt?.ohneLive ? 'echtzeit' : null;
  return { ziel: ziel.name, ort, da, stoerung, stand: uhr(jetzt), titel, grund, ankunft: da || fehler ? null : etas[art], karten: karten.sort((a, b) => a.sortierung - b.sortierung) };
}
