// Fahrplan, Fußweg und Empfehlung. Bewusst ohne React, damit es einzeln testbar ist.

const WARTEZEIT_S = 60; // Mindestpuffer an der Haltestelle
const AN_HALTESTELLE_S = 120; // wer so nah dran ist, braucht keinen Puffer
const GLEICHSTAND_S = 120; // bis zu diesem Unterschied gewinnt das Einfachere: erst laufen, dann Rad. Vorrang hat, was heute noch pünktlich zur Schule kommt
export const RAD_ZUSCHLAG_S = 120; // auf- und abschließen
const LEIH_ZUSCHLAG_S = 180; // Leihrad ausleihen und abgeben
const SCHON_DA_M = 100;
const VERKEHRSMITTEL = 'BUS,TRAM,SUBWAY,SUBURBAN,REGIONAL_RAIL,REGIONAL_FAST_RAIL'; // ohne Fernzüge
const API = 'https://api.transitous.org/api';
const KENNUNG = 'bus-oder-laufen/1.4.0 (+https://www.busoderlaufen.de/impressum.html)'; // Transitous verlangt Name, Version und Kontakt
// Eigenes Tempo in km/h. Die App nutzt es nicht, ohne Angabe rechnet Transitous mit 1,2 m/s (4,3 km/h) zu Fuß
// und 4,2 m/s (15 km/h) auf dem Rad.
export const TEMPO = { gehen: { standard: 4.3, von: 3, bis: 7 }, rad: { standard: 15, von: 8, bis: 30 } };
const tempoAngabe = (name, wert) => (wert ? { [name]: Math.round((wert / 3.6) * 1000) / 1000 } : {}); // in m/s

const ms = t => new Date(t).getTime();
export const uhr = t =>
  new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
export const min = s => `${Math.max(0, Math.round(s / 60))} min`;
// Dauer zwischen zwei Zeitpunkten nach den angezeigten Uhrzeiten, also ohne Sekunden. So passen Satz, Uhrzeiten und Minuten immer zusammen.
const spanne = (von, bis) => min((Math.floor(bis / 60000) - Math.floor(von / 60000)) * 60);
export const km = m => `${(m / 1000).toFixed(1).replace('.', ',').replace(',0', '')}\u00a0km`;
const kmh = (art, wert) => `${wert.toFixed(art === 'gehen' ? 1 : 0).replace('.', ',')} km/h`;

// Haltestellennamen ohne Stadt. In Köln und Bonn folgt noch der Stadtteil: „Köln Lindenthal Kitschburger Str.“
// Er entfällt bei Straßen und Plätzen und wenn er oder ein anderer im Namen folgt („Mülheim Bf Mülheim“, „Lannesdorf Mehlem Bf“).
// Straßennamen, die es an mehreren Haltestellen gibt, behalten ihn (geprüft an allen Haltestellen beider Städte am 28.12.2026).
const VIERTEL = {
  Köln: `Auweiler, Bayenthal, Bickendorf, Bilderstöckchen, Blumenberg, Bocklemünd, Braunsfeld, Brück, Buchforst, Buchheim, Chorweiler,
    Dellbrück, Deutz, Dünnwald, Ehrenfeld, Eil, Ensen, Esch, Feldkassel, Finkenberg, Flittard, Fühlingen, Godorf, Gremberghoven,
    Grengel, Hahnwald, Heimersdorf, Hochkirchen, Holweide, Humboldt/Gremberg, Höhenberg, Höhenhaus, Höningen, Immendorf,
    Junkersdorf, Kalk, Klettenberg, Langel, Libur, Lind, Lindenthal, Lindweiler, Longerich, Lövenich, Marienburg, Marsdorf,
    Mauenheim, Merheim, Merkenich, Meschenich, Mülheim, Müngersdorf, Neubrück, Neuehrenfeld, Niehl, Nippes, Ossendorf, Ostheim,
    Pesch, Poll, Porz, Porz-Langel, Raderberg, Raderthal, Rath/Heumar, Rheinkassel, Riehl, Rodenkirchen, Roggendorf,
    Roggendorf/Thenhoven, Rondorf, Seeberg, Stammheim, Sülz, Sürth, Urbach, Vingst, Vogelsang, Volkhoven/Weiler, Wahn, Wahnheide,
    Weiden, Weidenpesch, Weiß, Westhoven, Widdersdorf, Worringen, Zollstock, Zündorf`.split(/,\s+/),
  Bonn: `Auerberg, Bad Godesberg, Bechlinghoven, Beuel, Brüser Berg, Buschdorf, Dottendorf, Dransdorf, Duisdorf, Endenich, Friesdorf,
    Geislar, Graurheindorf, Gronau, Hardtberg, Heiderhof, Hochkreuz, Hoholz, Holtorf, Holzlar, Ippendorf, Kessenich, Lannesdorf,
    Lengsdorf, Lessenich, Lessenich/Meßdorf, Limperich, Medinghoven, Mehlem, Muffendorf, Niederholtorf, Oberkassel, Pennenfeld, Plittersdorf,
    Poppelsdorf, Pützchen, Ramersdorf, Röttgen, Rüngsdorf, Schwarzrheindorf, Schweinheim, Tannenbusch, Ückesdorf, Venusberg,
    Vilich, Vilich-Müldorf, Vilich-Rheindorf`.split(/,\s+/),
};
const STRASSE = /^(Am|An|Auf|Im|In|Unter|Zum|Zur) |str\b|straße|platz|weg|allee|ring|gasse|gürtel|damm|ufer/i;
const MEHRFACH = ['Berliner Str.', 'Frankfurter Str.', 'Hauptstr.', 'Mauspfad', 'Sportplatz'];
function ohneStadt(name) {
  const kurz = (name ?? 'unbekannt').replace(/^((Köln|Bonn|Berlin|München|Stuttgart|Nürnberg|Frankfurt( \(Main\)| am Main)?),? |Nürnberg-(?=[A-ZÄÖÜ])|Nürnb\. )/, '').replace(/ \((Berlin|b Nürnberg)\)/, '');
  if (/^(Nord|Süd|Ost|West)(ost|west)?$/.test(kurz)) return name; // „Ost“ allein sagt nichts
  const liste = VIERTEL[name?.split(' ')[0]] ?? [], viertel = liste.find(v => kurz.startsWith(`${v} `)), rest = kurz.slice(viertel?.length + 1);
  if (!viertel || MEHRFACH.includes(rest)) return kurz;
  return rest.includes(viertel) || liste.some(v => rest.startsWith(`${v} `)) || (STRASSE.test(rest) && !rest.startsWith('Bf')) ? rest : kurz;
}
// Sehr lange Wörter dürfen vor ihrem letzten Teil umbrechen, sonst steht das „t“ von „Forschungsgemeinschaft“ allein in der nächsten Zeile
const trennbar = name => name.replace(/[A-Za-zÄÖÜäöüß]{17,}/g, w => w.replace(
  /(.{6,})(allee|anlage|anstalt|brücke|gemeinschaft|halle|haus|hof|kirche|klinikum|platz|schule|siedlung|stadion|str|werk|zentrum)/i, '$1\u00ad$2'));
export const haltestelle = name => trennbar(ohneStadt(name));

// Nur Städte, für die Transitous nachweislich Echtzeitdaten liefert (geprüft am 19.12.2026, München am 22.12.2026,
// Bonn und Nürnberg am 28.12.2026).
// leihrad: ein Anbieter je Stadt, dessen Daten offen sind. liste ist die Adresse seiner Listen, * steht für ihren Namen.
// Alter und Preis laut den Seiten der Anbieter (Stand 27. und 28.12.2026). In Stuttgart startet erst 2027 wieder einer.
const NEXTBIKE = 'https://gbfs.nextbike.net/maps/gbfs/v2';
export const STAEDTE = [
  {
    id: 'berlin', name: 'Berlin', betrieb: 'BVG', land: 'BE', mitte: [52.52, 13.405],
    leihrad: { name: 'nextbike', liste: `${NEXTBIKE}/nextbike_bn/de/*.json`, alter: 'ab\u00a018\u00a0Jahren', preis: 'Ohne Abo kosten 15 Minuten 1,50\u00a0€.' },
  },
  {
    id: 'bonn', name: 'Bonn', betrieb: 'SWB', land: 'NW', mitte: [50.735, 7.1],
    leihrad: { name: 'Welo', liste: `${NEXTBIKE}/nextbike_wa/de/*.json`, alter: 'ab\u00a018\u00a0Jahren', preis: 'Mit VRS-Abo oder Deutschlandticket sind 30 Minuten je Fahrt frei, sonst kosten 15 Minuten 1\u00a0€.' },
  },
  {
    id: 'frankfurt', name: 'Frankfurt', betrieb: 'VGF', land: 'HE', mitte: [50.112, 8.683],
    leihrad: { name: 'Call a Bike', liste: 'https://api.mobidata-bw.de/sharing/gbfs/v2/callabike/*', alter: 'ab\u00a018\u00a0Jahren', preis: 'Ohne Abo kostet die Fahrt 1\u00a0€ und dazu 12\u00a0Cent je Minute.' },
  },
  {
    id: 'koeln', name: 'Köln', betrieb: 'KVB', land: 'NW', mitte: [50.94, 6.96],
    leihrad: { name: 'KVB-Rad', liste: `${NEXTBIKE}/nextbike_kg/de/*.json`, alter: 'ab\u00a016\u00a0Jahren', preis: 'Mit KVB-Abo oder Schülerticket sind ab 16 Jahren 30 Minuten je Fahrt frei.' },
  },
  {
    id: 'muenchen', name: 'München', betrieb: 'MVG', land: 'BY', mitte: [48.137, 11.575],
    leihrad: { name: 'MyRadl', liste: `${NEXTBIKE}/nextbike_ml/de/*.json`, alter: 'unter\u00a018 nur mit Elternkonto', preis: 'Mit einem Abo von MVG oder MVV sind 30 Minuten je Fahrt frei, sonst kosten sie 1\u00a0€.' },
  },
  {
    id: 'nuernberg', name: 'Nürnberg', betrieb: 'VAG', land: 'BY', mitte: [49.454, 11.077],
    leihrad: { name: 'VAG_Rad', liste: `${NEXTBIKE}/nextbike_dv/de/*.json`, alter: 'ab\u00a018\u00a0Jahren', preis: 'In der App NürnbergMOBIL kostet die Fahrt 10\u00a0Cent und dazu 10\u00a0Cent je Minute, über nextbike mehr.' },
  },
  { id: 'stuttgart', name: 'Stuttgart', betrieb: 'SSB', land: 'BW', mitte: [48.777, 9.18] },
];
export const stadtMit = id => STAEDTE.find(s => s.id === id) ?? STAEDTE.find(s => s.id === 'koeln');
export const UMKREIS_M = 60000; // weiter weg ergibt ein Vergleich mit dem Fußweg keinen Sinn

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

// Transitous bremst ab etwa sechs gleichzeitigen Abfragen mit Fehler 429, deshalb laufen höchstens vier auf einmal.
let laufend = 0;
const wartend = [];

async function api(pfad, parameter) {
  if (laufend >= 4) await new Promise(dran => wartend.push(dran)); else laufend += 1;
  try { return await frage(pfad, parameter); } finally {
    if (wartend.length) wartend.shift()(); else laufend -= 1; // der Nächste übernimmt den Platz
  }
}
async function frage(pfad, parameter) {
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
    : karte.art === 'leihrad' ? `Ich nehme ein ${karte.titel}` : karte.art === 'rad' ? 'Ich nehme das Rad' : 'Ich laufe';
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

// Hinweis bei einer Störung, Überschrift und Zeile darunter. Nennt Verkehrsbetrieb und Stadt, außer wenn das Gerät offline ist.
// Ohne ziel ist die Adresssuche gescheitert, die wiederholt sich nicht von selbst.
export function hinweis(stadt, art, ziel) {
  if (art === 'offline') return { oben: 'Prüfe deine Internetverbindung', unten: ziel ? 'Die App versucht es automatisch weiter' : 'Danach versuch es bitte noch einmal' };
  const oben = `Echtzeitdaten der ${stadt.betrieb} in ${stadt.name} fehlen gerade`;
  if (art === 'echtzeit') return { oben, unten: 'Die Zeiten stammen aus dem Fahrplan' };
  return {
    oben,
    unten: [
      ziel?.schule && 'Für diese Schule ließen sich keine Verbindungen laden.',
      art === 'verbindung' && 'Prüfe auch dein Internet.',
      ziel ? 'Die App versucht es weiter' : 'Bitte versuch es gleich noch einmal',
    ].filter(Boolean).join(' '),
  };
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
  spaetestens: null,
  karten: e.karten.map(k => ({
    ...k, empfohlen: false, ankunft: null, zeiten: null, naechste: null, leihen: null, live: k.live && { art: 'offen', text: `Nicht aktuell, Stand ${e.stand} Uhr` },
  })),
});

// WMO-Wettercodes, jeweils bis einschließlich
export const WETTER = [
  [0, 'klar'], [1, 'meist klar'], [2, 'wolkig'], [3, 'bedeckt'], [48, 'Nebel'], [55, 'Nieselregen'],
  [57, 'gefrierender Nieselregen'], [61, 'leichter Regen'], [63, 'Regen'], [65, 'starker Regen'],
  [67, 'gefrierender Regen'], [71, 'leichter Schneefall'], [73, 'Schneefall'], [75, 'starker Schneefall'],
  [77, 'Schneegriesel'], [80, 'leichte Schauer'], [81, 'Schauer'], [82, 'heftige Schauer'], [86, 'Schneeschauer'],
  [94, 'wechselhaft'], [99, 'Gewitter'],
];

const REGEN_MM = 0.1; // so viel in 15 Minuten zählt als Regen
export const istSchnee = code => (code >= 71 && code <= 77) || code === 85 || code === 86;
const EISREGEN = [56, 57, 66, 67];
// Das Wetter ist Beiwerk: Klappt es nicht, erscheint einfach keins.
export async function wetter(latitude, longitude) {
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), 5000);
  try {
    // Auf etwa 1 km gerundet, genauer muss der Wetterdienst den Standort nicht kennen.
    const antwort = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(2)}&longitude=${longitude.toFixed(2)}`
      + '&current=temperature_2m,precipitation,weather_code&minutely_15=precipitation,snowfall,temperature_2m'
      + '&past_minutely_15=48&forecast_minutely_15=24&timeformat=unixtime', { signal: abbruch.signal });
    if (!antwort.ok) return null;
    const { current, minutely_15: bald } = await antwort.json();
    if (!Number.isFinite(current.temperature_2m)) return null; // sonst stünden dort 0 °C und Glätte
    return {
      grad: Math.round(current.temperature_2m) || 0,
      code: current.weather_code,
      nass: current.weather_code >= 51 || current.precipitation > 0,
      // Jeder Wert gilt für die 15 Minuten vor seiner Uhrzeit.
      regen: bald.time.map((t, i) => ({ von: (t - 900) * 1000, bis: t * 1000, menge: bald.precipitation[i], schnee: bald.snowfall[i] > 0 }))
        .filter(r => r.menge >= REGEN_MM),
      // Gab es in den letzten zwölf Stunden Frost? Gerundet wie in der Anzeige.
      frost: bald.temperature_2m.some((grad, i) => grad !== null && grad < 0.5 && bald.time[i] * 1000 <= Date.now()),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Kann es unterwegs glatt sein? Bei Frost, Schnee und Eisregen, bis 2 °C auch kurz nach Schnee und bei Nässe nach einer Frostnacht.
// Denn der Boden ist länger kalt als die Luft: Am 12.01.2026 fiel in Köln morgens Nieselregen bei 1 °C, davor lag die Nacht unter null.
const NASS_MS = 3 * 3600000; // so lange nach dem letzten Regen gilt der Boden noch als nass, und so lange liegt Schnee noch
function kannGlattSein(lage, jetzt, ankunft = jetzt + 3600000) {
  if (!lage) return false;
  const { grad, code, nass, regen, frost } = lage;
  return grad <= 0 || istSchnee(code) || EISREGEN.includes(code)
    || regen.some(r => r.schnee && r.bis > jetzt && r.von < ankunft)
    || (grad <= 2 && regen.some(r => r.schnee && r.bis > jetzt - NASS_MS && r.von < ankunft)) // Schneepause: Er liegt noch
    || (frost && grad <= 2 && (nass || regen.some(r => r.bis > jetzt - NASS_MS && r.von < ankunft)));
}

// Wetter für einen Weg: Gewarnt wird vor Regen und Glätte bis zur Ankunft, nicht danach. Ohne Ankunft zählt die nächste Stunde.
// empfohlen: Das Rad ist trotz Glätte der einzige Weg. Nur dann raten Karte und Hinweis bei Glätte nicht davon ab.
function wetterUnterwegs(lage, jetzt, ankunft = jetzt + 3600000, mitRad = false, empfohlen = false) {
  if (!lage) return null;
  const { grad, code, nass, regen } = lage;
  const glatt = kannGlattSein(lage, jetzt, ankunft);
  const kommt = regen.find(r => r.bis > jetzt);
  const bald = !nass && kommt?.von < ankunft;
  const danach = !nass && !bald && kommt?.von < ankunft + 3600000;
  // Leichter Schnee steht nicht in jeder Viertelstunde als Schnee, deshalb zählt die erste Stunde.
  const schnee = nass ? istSchnee(code) : regen.some(r => r.schnee && r.bis > jetzt && r.von < kommt.von + 3600000);
  const wann = bald && (kommt.von > jetzt ? `Ab etwa ${uhr(kommt.von)} Uhr` : 'Gleich');
  const kleidung = mitRad ? ' Denk an eine Regenjacke.' : ' Denk an Schirm oder Jacke.';
  const hinweis = (bald ? ` ${wann} kann es ${schnee ? 'schneien' : 'regnen'}.` : '')
    + (glatt ? ` Es kann glatt sein${mitRad && !empfohlen ? ', lass das Rad besser stehen' : ''}.` : '')
    + ((nass || bald) && !(glatt && mitRad && !empfohlen) ? kleidung : '')
    + (danach && !glatt ? ` Du bist vor dem ${schnee ? 'Schnee' : 'Regen'} da.` : '');
  const faellt = nass ? `Es ${schnee ? 'schneit' : 'regnet'}` : bald ? `${wann} kann es ${schnee ? 'schneien' : 'regnen'}` : '';
  return {
    text: `Wetter: ${grad} °C, ${WETTER.find(([bis]) => code <= bis)?.[1] ?? 'wechselhaft'}.${hinweis}`,
    tipp: faellt || glatt ? {
      art: glatt ? 'schnee' : 'schirm',
      oben: glatt ? (faellt ? `${faellt} und ${bald ? '' : 'kann '}glatt sein` : 'Es kann glatt sein') : faellt,
      unten: glatt && mitRad && !empfohlen ? 'Lass das Rad besser stehen'
        : glatt ? `Plane mehr Zeit ein${faellt ? ` und denk an ${mitRad ? 'eine Regenjacke' : 'Schirm oder Jacke'}` : ''}` : mitRad ? 'Denk an eine Regenjacke' : 'Denk an Schirm oder Jacke',
    } : null,
    art: nass ? 'nass' : bald || glatt ? 'bald' : 'trocken',
    symbol: nass ? (code >= 95 ? '⛈️' : schnee ? '🌨️' : '🌧️') : bald ? (schnee ? '🌨️' : '🌦️') : glatt ? '❄️' : '',
  };
}

export const punkt = pos => pos.split(',').map(Number); // '50.94,6.96'
// Luftlinie in Metern, auf kurze Strecken genau genug
export function abstand(lat1, lon1, lat2, lon2) {
  const grad = Math.PI / 180;
  return 6371000 * grad * Math.hypot(lat2 - lat1, (lon2 - lon1) * Math.cos(lat1 * grad));
}

// Wohin beim Öffnen? An Schultagen von zu Hause zur Schule, sonst nach Hause. bald: Der nächste Schulbeginn ist eingetragen
// und steht heute oder morgen an, dann gilt das auch am Sonntagabend.
export const ZU_HAUSE_M = 300;
export const zuHause = ({ latitude, longitude }, zuhause) => Boolean(zuhause) && abstand(latitude, longitude, ...punkt(zuhause.pos)) <= ZU_HAUSE_M;
export function vorschlag({ latitude, longitude, accuracy }, zuhause, schule, land, bald) {
  if (!zuhause || !schule) return zuhause ?? schule;
  const [h, s] = [zuhause, schule].map(z => abstand(latitude, longitude, ...punkt(z.pos)));
  // Ist die Ortung ungenau, reicht an Schultagen vormittags ein Zuhause innerhalb der Ungenauigkeit. Später ist man eher auf dem Heimweg.
  const daheim = h <= ZU_HAUSE_M || (h <= accuracy && !schulfrei(land) && minuten(uhr(Date.now())) < 720);
  return daheim && h <= s && (bald || !schulfrei(land)) ? schule : zuhause;
}

// Ferien und unterrichtsfreie Einzeltage aus den Ferienordnungen der Länder, erster und letzter Tag (Stand 19.12.2026, Bayern 22.12.2026).
// Sie reichen bis Sommer 2030. Bewegliche Ferientage legt jede Schule selbst fest, sie fehlen hier. Nur in Frankfurt
// nennt sie das Schulamt für die ganze Stadt, sie stehen bis Sommer 2028 bei HE (Stand 29.12.2026). In Bayern ist der Buß- und Bettag schulfrei.
const FERIEN = {
  BE: `2026-12-23/2027-01-02 2027-02-01/2027-02-06 2027-03-22/2027-04-02 2027-05-07 2027-05-18/2027-05-19 2027-07-01/2027-08-14
    2027-10-11/2027-10-23 2027-12-22/2027-12-31 2028-01-31/2028-02-05 2028-04-10/2028-04-22 2028-05-26 2028-06-01/2028-06-02 2028-07-01/2028-08-12
    2028-10-02/2028-10-14 2028-12-22/2029-01-02 2029-01-29/2029-02-03 2029-03-09 2029-03-26/2029-04-06 2029-04-30 2029-05-11 2029-05-22/2029-05-25 2029-07-01/2029-08-11
    2029-10-01/2029-10-12 2029-12-21/2030-01-04 2030-02-04/2030-02-09 2030-04-15/2030-04-26 2030-05-31 2030-06-07 2030-07-04/2030-08-17`,
  BW: `2026-12-23/2027-01-09 2027-03-25 2027-03-30/2027-04-03 2027-05-18/2027-05-29 2027-07-29/2027-09-11
    2027-11-02/2027-11-06 2027-12-23/2028-01-08 2028-04-13 2028-04-18/2028-04-22 2028-06-06/2028-06-17 2028-07-27/2028-09-09
    2028-10-30/2028-11-03 2028-12-23/2029-01-05 2029-03-26/2029-04-07 2029-05-22/2029-06-01 2029-07-26/2029-09-08
    2029-10-29/2029-11-02 2029-12-22/2030-01-05 2030-04-15/2030-04-26 2030-06-11/2030-06-21 2030-07-25/2030-09-07`,
  BY: `2026-12-24/2027-01-08 2027-02-08/2027-02-12 2027-03-22/2027-04-02 2027-05-18/2027-05-28 2027-08-02/2027-09-13
    2027-11-02/2027-11-05 2027-11-17 2027-12-24/2028-01-07 2028-02-28/2028-03-03 2028-04-10/2028-04-21 2028-06-06/2028-06-16 2028-07-31/2028-09-11
    2028-10-30/2028-11-03 2028-11-22 2028-12-23/2029-01-05 2029-02-12/2029-02-16 2029-03-26/2029-04-06 2029-05-22/2029-06-01 2029-07-30/2029-09-10
    2029-10-29/2029-11-02 2029-11-21 2029-12-24/2030-01-04 2030-03-04/2030-03-08 2030-04-15/2030-04-26 2030-06-11/2030-06-21 2030-07-29/2030-09-09`,
  HE: `2026-12-23/2027-01-12 2027-02-05 2027-02-08 2027-03-22/2027-04-02 2027-05-07 2027-05-28 2027-06-28/2027-08-06
    2027-10-04/2027-10-16 2027-12-23/2028-01-11 2028-02-28 2028-04-03/2028-04-14 2028-05-26 2028-06-16 2028-07-03/2028-08-11
    2028-10-09/2028-10-20 2028-12-27/2029-01-12 2029-03-29/2029-04-13 2029-07-16/2029-08-24
    2029-10-15/2029-10-26 2029-12-24/2030-01-11 2030-04-08/2030-04-22 2030-07-22/2030-08-30`,
  NW: `2026-12-23/2027-01-06 2027-03-22/2027-04-03 2027-05-18 2027-07-19/2027-08-31
    2027-10-23/2027-11-06 2027-12-24/2028-01-08 2028-04-10/2028-04-22 2028-07-10/2028-08-22
    2028-10-23/2028-11-04 2028-12-21/2029-01-05 2029-03-26/2029-04-07 2029-05-22 2029-07-02/2029-08-14
    2029-10-15/2029-10-27 2029-12-20/2030-01-04 2030-04-15/2030-04-27 2030-06-24/2030-08-06`,
};
const FEIERTAGE = '01-01 05-01 10-03 12-25 12-26'; // bundesweit
const LANDESFEIERTAGE = { BE: '03-08', BW: '01-06 11-01', BY: '01-06 08-15 11-01', HE: '', NW: '11-01' };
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

// Wie viel Zeit bleibt bis zum Schulbeginn? Nur an Schultagen und nur, wenn er bald ansteht. beginn: '8:00'
export const minuten = zeit => zeit.split(':').reduce((h, m) => h * 60 + Number(m), 0);
export const BEGINNZEITEN = Array.from({ length: 61 }, (_, i) => `${7 + Math.floor(i / 12)}:${String((i % 12) * 5).padStart(2, '0')}`);
export function schulzeit(ankunft, beginn, land, jetzt = Date.now()) {
  const bis = minuten(beginn) - minuten(uhr(jetzt));
  if (bis > 180 || bis < -30 || schulfrei(land, jetzt)) return null;
  const luft = minuten(beginn) - minuten(uhr(ankunft));
  if (luft < 0) return { art: 'spaet', titel: 'Du kommst zu spät zur Schule', text: `${-luft} min nach Schulbeginn um ${beginn} Uhr`, kurz: `${-luft} min zu spät` };
  if (luft < 5) return { art: 'knapp', text: `Knapp, ${luft ? `nur ${luft} min vor` : 'genau zum'} Schulbeginn da` };
  return { art: 'gut', text: `${luft} min vor Schulbeginn da` };
}

// Schulbeginn je Wochentag, Montag zuerst, '8:00' oder null. fuerAlle: Bis Dezember 2026 gab es nur eine Zeit für alle Tage.
export function beginnzeiten(gespeichert, fuerAlle) {
  const zeiten = Array.isArray(gespeichert) && gespeichert.length === 5 ? gespeichert : Array(5).fill(fuerAlle);
  return zeiten.map(z => (/^\d\d?:\d\d$/.test(z) ? z : null));
}
export const beginnAm = (beginne, zeit = Date.now()) =>
  beginne[['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].indexOf(new Date(zeit).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Europe/Berlin' }))] ?? null;
// Der nächste Schulbeginn: heute oder, ab mittags, morgen. um: Zeitpunkt in ms
export function naechsterBeginn(beginne, land, jetzt = Date.now()) {
  const uhrzeit = minuten(uhr(jetzt));
  for (const morgen of uhrzeit < 720 ? [false] : [false, true]) {
    const tag = jetzt + (morgen ? 86400000 : 0), beginn = beginnAm(beginne, tag);
    const um = beginn && (Math.floor(tag / 60000) + minuten(beginn) - uhrzeit) * 60000;
    if (um > jetzt && !schulfrei(land, tag)) return { beginn, um, morgen };
  }
  return null;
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
const wege = {}; // je fach der zuletzt geholte
// modus: WALK oder BIKE, tempo: eigenes Tempo in km/h oder leer
export async function direktweg(von, nach, modus, tempo, fach = modus) {
  const alt = wege[fach];
  if (alt?.nach === nach && alt.tempo === tempo && abstand(...punkt(alt.von), ...punkt(von)) < GLEICHER_ORT_M) return alt.weg;
  const plan = await api('v5/plan', {
    fromPlace: von, toPlace: nach, directModes: modus, transitModes: '', maxDirectTime: 21600,
    ...tempoAngabe(modus === 'BIKE' ? 'cyclingSpeed' : 'pedestrianSpeed', tempo),
  });
  const treffer = plan.direct?.[0];
  if (!treffer) return null;
  const weg = { s: treffer.duration, m: treffer.legs.reduce((a, l) => a + (l.distance || 0), 0) };
  wege[fach] = { von, nach, tempo, weg };
  return weg;
}

// Leihräder: offene Daten im Format GBFS, ohne Schlüssel. Geladen wird immer die Liste der ganzen Stadt, bei Call a Bike
// die von ganz Deutschland. So erfährt der Anbieter nicht, wo man ist und wohin man will.
const ZUM_LEIHRAD_M = 800; // Luftlinie. Weiter läuft niemand zum Rad oder von der Station zum Ziel.
const leihdaten = {}; // je Liste { um, daten }
async function leihliste(liste, teil, giltMs) {
  const adresse = liste.replace('*', teil), alt = leihdaten[adresse];
  if (alt && Date.now() - alt.um < giltMs) return alt.daten;
  const abbruch = new AbortController();
  const timer = setTimeout(() => abbruch.abort(), 8000);
  try {
    const antwort = await fetch(adresse, { signal: abbruch.signal });
    if (!antwort.ok) throw new Error(`Fehler ${antwort.status}`);
    const { data: daten } = await antwort.json();
    leihdaten[adresse] = { um: Date.now(), daten };
    return daten;
  } finally {
    clearTimeout(timer);
  }
}
// Liegt der Punkt in der Fläche? GeoJSON nennt erst die Länge, dann die Breite. Löcher sind zum Beispiel Parks.
function liegtIn([breite, laenge], { type, coordinates }) {
  const imRing = ring => ring.reduce((drin, [x, y], i) => {
    const [x2, y2] = ring[(i || ring.length) - 1];
    return (y > breite) !== (y2 > breite) && laenge < ((x2 - x) * (breite - y)) / (y2 - y) + x ? !drin : drin;
  }, false);
  return (type === 'Polygon' ? [coordinates] : coordinates).some(([rand, ...loecher]) => imRing(rand) && !loecher.some(imRing));
}
function naechster(liste, [breite, laenge]) {
  let bester = null;
  for (const x of liste) {
    const m = abstand(breite, laenge, x.lat, x.lon);
    if (!bester || m < bester.m) bester = { ...x, m };
  }
  return bester;
}
// Ohne Kürzel, die auf keinem Schild stehen: „(H) Weiden Zentrum“ in Köln, „Jelbi U Mierendorffplatz (CHA/MI)“ in Berlin, „Bonn - Hauptbahnhof (E-DLS)“
const stationsname = s => trennbar(s.name.replace(/^(Bonn ?- ?|Rückgabepunkt: |wbg bewegt\.wohnen [-–] )+|\(([HRr] ?|Mobilitätsstation|Abstellfläche Mikromobilität|E-DLS|virtuell|[A-Z]{3}\/[A-Z\d]+)\)/g, '').replace(/[\s_]+/g, ' ').trim());

// Mit dem nächsten freien Leihrad: hinlaufen, fahren, abgeben und von einer Station weiterlaufen.
// In den Flexzonen darf man es am Ziel abstellen, überall sonst nur an Stationen. Es gilt die erste Zone, in der das Ziel liegt.
async function leihweg(von, nach, { liste }, tempo) {
  const [{ vehicle_types: arten }, { bikes }, { stations }, { geofencing_zones: zonen }] = await Promise.all([
    leihliste(liste, 'vehicle_types', 86400000), leihliste(liste, 'free_bike_status', 60000),
    leihliste(liste, 'station_information', 86400000), leihliste(liste, 'geofencing_zones', 86400000),
  ]);
  const normal = arten.filter(a => a.form_factor === 'bicycle' && a.propulsion_type === 'human').map(a => a.vehicle_type_id); // E-Bikes kosten mehr
  const pos = p => `${p.lat},${p.lon}`;
  const rad = naechster(bikes.filter(b => normal.includes(b.vehicle_type_id) && !b.is_reserved && !b.is_disabled), punkt(von));
  if (!(rad?.m <= ZUM_LEIHRAD_M)) return { fehlt: 'Gerade steht kein freies Rad in der Nähe' };
  const zone = zonen.features.find(z => liegtIn(punkt(nach), z.geometry))?.properties;
  const amZiel = zone?.rules?.[0]?.station_parking === false;
  const station = amZiel ? null : naechster(stations, punkt(nach));
  if (!amZiel && !(station?.m <= ZUM_LEIHRAD_M)) return { fehlt: 'In der Nähe des Ziels darfst du es nicht abgeben' };
  // Kurze Fußwege sind geschätzt, das spart Abfragen bei Transitous.
  const zuFuss = (a, b, m, fach) => (m < 150 ? { s: (m * 1.3 * 3.6) / (tempo.gehen ?? TEMPO.gehen.standard) } : direktweg(a, b, 'WALK', tempo.gehen, fach));
  const abgabe = station ? pos(station) : nach;
  const [hin, fahrt, weiter] = await Promise.all([
    zuFuss(von, pos(rad), rad.m, 'zum Leihrad'),
    direktweg(pos(rad), abgabe, 'BIKE', tempo.rad, 'Leihrad'),
    station ? zuFuss(abgabe, nach, station.m, 'vom Leihrad') : { s: 0 },
  ]);
  if (!hin || !fahrt || !weiter) return null;
  const an = stations.find(s => s.station_id === rad.station_id), ab = station && stationsname(station), link = rad.rental_uris?.web ?? rad.rental_uris?.ios;
  return {
    s: hin.s + fahrt.s + weiter.s + LEIH_ZUSCHLAG_S,
    zeilen: [
      [an ? `Zum Rad an der Station ${stationsname(an)}` : 'Zum nächsten freien Rad', hin.s < 30 ? 'unter 1\u00a0min' : min(hin.s)],
      ['Ausleihen und abgeben', min(LEIH_ZUSCHLAG_S)],
      [`Mit dem Rad ${station ? `bis zur Station ${ab}` : 'zum Ziel'}, ${km(fahrt.m)}`, min(fahrt.s)],
      ...(weiter.s >= 30 ? [['Zu Fuß zum Ziel', min(weiter.s)]] : []),
    ],
    abgabe: station ? `Gib es an der Station ${ab} ab, woanders am Ziel kostet das extra.`
      : /pink/i.test(zone.name) ? 'Gib es am Ziel an einer Hauptstraße ab, in Nebenstraßen kostet das extra.' // Köln
        : /charge|conv/i.test(zone.name) ? 'Gib es am Ziel an der Straße ab, das kostet dort 1\u00a0€ extra, an einer Station nicht.' // Berlin, Bonn
          : 'Abgeben kannst du es am Ziel an der Straße, aber nicht im Park.',
    leihen: /^https:\/\/(nxtb\.it|app\.nextbike\.net|www\.callabike\.de)\//.test(link)
      ? { text: `Dieses Rad bei ${link.includes('callabike') ? 'Call a Bike' : 'nextbike'} öffnen`, url: link } : null,
    maps: { text: 'Weg zum Rad in Google Maps', url: route(pos(rad)) },
  };
}

// gehen: eigenes Tempo zu Fuß oder leer. Es gilt auch für die Wege zu und von den Haltestellen.
// zeit: ab wann man losgehen kann, mit arriveBy: bis wann man da sein will
const fahrplan = (von, zeit, ziel, gehen, rest) => api('v5/plan', {
  fromPlace: von, toPlace: ziel.pos, time: new Date(zeit).toISOString(), ...rest,
  transitModes: VERKEHRSMITTEL, directModes: '', numItineraries: 6, maxPreTransitTime: 1800, maxPostTransitTime: 1800,
  ...tempoAngabe('pedestrianSpeed', gehen),
});

export const linie = f => {
  const name = f.routeShortName || f.displayName || '';
  return /^(U|S|RE|RB) ?\d/.test(name) ? name : `${f.mode === 'BUS' ? 'Bus' : 'Bahn'} ${name}`.trim();
};
export const istRe = name => /^RE ?\d/.test(name); // „der“ wie beim Bus, denn RE heißt Regional-Express. S, U und RB sind „die“.
// Womit man fährt. kurz nennt die Linie, wenn es nur eine ist
export function fahrzeug({ fahrten }) {
  const nurBus = fahrten.every(f => f.mode === 'BUS'), nurBahn = fahrten.every(f => f.mode !== 'BUS');
  const titel = nurBus ? 'Bus' : nurBahn ? 'Bahn' : 'Bus und Bahn';
  return { nurBus, symbol: nurBus ? '🚌' : nurBahn ? '🚋' : '🚌🚋', titel, kurz: fahrten.length === 1 ? linie(fahrten[0]) : titel };
}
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

// Einige Stadtbahnen in Köln und Bonn stehen als Bus in den Daten (Stand 28.12.2026). Dort haben aber nur Bahnen Nummern unter 100.
// In Nürnberg sind es Busse und U-Bahnen, die als Straßenbahn gelten. Dort verrät der Betreiber, was wirklich fährt.
const ART = { 'Bus Nürnberg': 'BUS', 'U-Bahn Nürnberg': 'SUBWAY' };
const fahrzeugart = l => ART[l.agencyName] ?? (/^(Kölner VB|Stadtwerke Bonn)$/.test(l.agencyName) && /^\d\d?$/.test(l.routeShortName) ? 'TRAM' : l.mode);
// hin: Fußweg zur Haltestelle in s, ab und eta in ms. Null, wenn die Verbindung ausfällt, kaputt ist oder nur aus Fußweg besteht
function alsFahrt(it) {
  const i = it.legs.findIndex(l => l.mode !== 'WALK');
  if (i < 0 || it.legs.some(l => l.cancelled || kaputt(l))) return null;
  const fahrten = it.legs.filter(l => l.mode !== 'WALK').map(l => ({ ...l, mode: fahrzeugart(l) }));
  return { hin: it.legs.slice(0, i).reduce((a, l) => a + l.duration, 0), ab: ms(fahrten[0].startTime), eta: ms(it.endTime), fahrten };
}

// frisch: der Fahrplan von jetzt an
async function besteFahrt(frisch, jetzt) {
  const plan = await frisch;
  if (!Array.isArray(plan?.itineraries)) throw unlesbar();
  const auswahl = plan.itineraries
    .map(alsFahrt)
    .map(o => o && { ...o, warten: (o.ab - jetzt) / 1000 - o.hin })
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

export const losgehen = ({ ab, hin }) => ab - (hin + WARTEZEIT_S) * 1000;

const spaeteste = (plan, bis) => plan.itineraries.map(alsFahrt).filter(o => o?.eta <= bis)
  .sort((a, b) => losgehen(b) - losgehen(a) || a.eta - b.eta || a.fahrten.length - b.fahrten.length)[0] ?? null;
// Reicht der Fahrplan bis zu dieser Fahrt? Dann steht sie selbst darin oder eine, für die man nicht früher los muss.
const reichtBis = (plan, fahrt) => plan.itineraries.some(it => {
  const erste = it.legs.find(l => l.mode !== 'WALK'), [gemerkt] = fahrt.fahrten, o = alsFahrt(it);
  return (erste && fahrtId(erste) === fahrtId(gemerkt) && erste.scheduledStartTime === gemerkt.scheduledStartTime) || (o && losgehen(o) >= losgehen(fahrt));
});
// Die letzte Verbindung, mit der man bis zu einem Zeitpunkt da ist. Sie gilt zehn Minuten lang. Verspätet sie sich in der Zeit oder
// fällt aus, steht das in frisch, dem Fahrplan von jetzt an, den der Vergleich ohnehin abfragt. Das spart eine eigene Abfrage.
// Reicht frisch nicht bis zu ihr, weil sie noch weit voraus liegt oder der Takt sehr dicht ist, gilt die gemerkte weiter.
// Gemerkt wird je Ziel und Zeitpunkt: So verdrängen sich der Vergleich für heute und die Erinnerungen für die nächsten Schultage nicht.
const MERK_MS = 600000, gemerkt = new Map();
export async function spaetesteFahrt(von, bis, ziel, gehen, frisch) {
  const schluessel = [ziel.pos, bis, gehen].join(), alt = gemerkt.get(schluessel);
  if (alt && Date.now() - alt.um < MERK_MS && abstand(...punkt(alt.von), ...punkt(von)) < GLEICHER_ORT_M) {
    const neu = alt.fahrt && await frisch?.catch(() => null);
    return Array.isArray(neu?.itineraries) && reichtBis(neu, alt.fahrt) ? spaeteste(neu, bis) : alt.fahrt;
  }
  const plan = await fahrplan(von, bis, ziel, gehen, { arriveBy: true });
  if (!Array.isArray(plan?.itineraries)) throw unlesbar();
  const fahrt = spaeteste(plan, bis), um = Date.now();
  for (const [s, m] of gemerkt) if (um - m.um >= MERK_MS) gemerkt.delete(s); // Abgelaufenes fliegt raus, so bleibt die Liste kurz
  gemerkt.set(schluessel, { von, um, fahrt });
  return fahrt;
}

// Wann muss man spätestens los, um vor dem Schulbeginn da zu sein? Je Weg, der längste Schlaf zuerst. Was nicht mehr reicht, fehlt.
// Leihräder fehlen immer, denn bis dahin kann das Rad weg sein.
export const LUFT_MIN = 5; // darunter heißt es in schulzeit() „Knapp“
export function spaetestens({ beginn, um, morgen }, { fuss, rad, fahrt, fehler }, jetzt, pos) {
  const bis = um - LUFT_MIN * 60000;
  const wege = [
    fuss && { art: 'fuss', symbol: '🚶', name: 'Zu Fuß', los: bis - fuss.s * 1000, an: bis, ...fussweg(fuss, pos) },
    rad && { art: 'rad', symbol: '🚲', name: 'Fahrrad', los: bis - (rad.s + RAD_ZUSCHLAG_S) * 1000, an: bis, ...radweg(rad, pos) },
    fahrt && {
      art: 'fahrt', symbol: fahrzeug(fahrt).symbol, name: fahrt.fahrten.map(linie).join(' + '), los: losgehen(fahrt), an: fahrt.eta, faehrt: faehrt(fahrt), linie: linie(fahrt.fahrten[0]),
      abfahrt: fahrt.ab, haltestelle: haltestelle(fahrt.fahrten[0].from.name), zusatz: `ab ${uhr(fahrt.ab)}`, zeilen: fahrtZeilen({ ...fahrt, warten: WARTEZEIT_S }), maps: zurHaltestelle(fahrt),
    },
  ].filter(w => w?.los > jetzt).sort((a, b) => b.los - a.los);
  if (!wege.length) return null;
  return {
    morgen, beginn, um, fehler: Boolean(fehler),
    titel: morgen ? 'Morgen spätestens losgehen' : 'Spätestens losgehen',
    text: `Dann bleiben dir ${LUFT_MIN} min Zeit bis zum Schulbeginn um ${beginn} Uhr.${fehler ? ' Bus und Bahn ließen sich dafür gerade nicht abfragen.' : ''}`,
    wege: wege.map(w => ({ ...w, los: uhr(w.los), losMs: w.los, zeit: Math.round((um - w.an) / 60000) })),
  };
}

export const strecke = m => (m < 1000 ? `${Math.round(m / 10) * 10}\u00a0m` : km(m));
const fussweg = (fuss, pos) => ({ zeilen: [['Direkt zum Ziel', strecke(fuss.m)]], maps: { text: 'Route in Google Maps', url: route(pos) } });
const radweg = (rad, pos) => ({
  zeilen: [[`Direkt zum Ziel, ${km(rad.m)}`, min(rad.s)], ['Auf- und abschließen', min(RAD_ZUSCHLAG_S)]],
  maps: { text: 'Fahrradroute in Google Maps', url: route(pos, 'bicycling') },
});
const zurHaltestelle = ({ fahrten: [{ from }] }) => ({ text: 'Weg zur Haltestelle in Google Maps', url: route(`${from.lat},${from.lon}`) });
// Welches Fahrzeug auf der Straße zu sehen ist: das erste, denn das muss man erreichen
const faehrt = ({ fahrten: [{ mode }] }) => (mode === 'BUS' ? 'bus' : mode === 'TRAM' ? 'bahn' : 'zug');

function verpasst({ fahrten: [erste], naechste }) {
  if (!naechste) return null;
  const [dann] = naechste.fahrten;
  const ort = dann.from.name === erste.from.name ? '' : ` ab ${haltestelle(dann.from.name)}`;
  const was = !ort && linie(dann) === linie(erste) ? `${dann.mode === 'BUS' || istRe(linie(dann)) ? 'Der' : 'Die'} nächste fährt` : `Danach fährt ${linie(dann)}`;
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
  if (!fahrt.realTime || !Number.isFinite(diff)) return { art: 'offen', text: 'Keine Live-Daten, Zeiten laut Fahrplan', kurz: 'laut Fahrplan' };
  if (!diff) return { art: 'gut', text: 'Pünktlich (live)', kurz: 'pünktlich' };
  if (Math.abs(diff) > 90) return { art: 'gut', text: 'Abfahrt live gemeldet', kurz: 'live gemeldet' }; // So viel ist fast immer eine falsch zugeordnete Planzeit.
  const zeiten = `${uhr(fahrt.startTime)} statt ${uhr(fahrt.scheduledStartTime)}`;
  return diff > 0
    ? { art: 'spaet', text: `${diff} min Verspätung: ${zeiten}`, kurz: `${diff} min Verspätung` }
    : { art: 'spaet', text: `${-diff} min zu früh: ${zeiten}`, kurz: `${-diff} min zu früh` };
}

// Auf gleicher Höhe gewinnt, was hier weiter vorn steht, außer es käme heute zu spät zur Schule und ein anderer Weg nicht.
export const WEGE = { fuss: 'zu Fuß', rad: 'mit dem Rad', fahrt: 'mit Bus oder Bahn', leihrad: 'mit dem Leihrad' };

// Ergebnis und Fehler getrennt, damit ein Ausfall nicht alles mitreißt. Was beim Lesen der Antwort scheitert, zählt als fehlerhafte Daten.
const versuche = async p => {
  try { return [await p]; } catch (f) { return [null, f.art ? f : unlesbar()]; }
};

export const gross = satz => satz[0].toUpperCase() + satz.slice(1);
function begruende(art, etas, ohneFussweg) {
  const andere = Object.keys(etas).filter(a => a !== art).sort((a, b) => etas[a] - etas[b]);
  if (ohneFussweg) return 'Der Fußweg ließ sich gerade nicht berechnen und fehlt im Vergleich.';
  if (!andere.length) return etas.fahrt ? 'Einen Fußweg habe ich nicht gefunden.' : 'Gerade passt weder Bus noch Bahn.';
  const zweiter = etas[andere[0]];
  if (zweiter - etas[art] > GLEICHSTAND_S * 1000) return `Du bist ${spanne(etas[art], zweiter)} früher da als ${WEGE[andere[0]]}.`;
  const satz = `${gross(WEGE[art])} bist du etwa so schnell wie ${WEGE[andere[0]]}`;
  return andere[0] === 'fahrt' ? `${satz} und musst auf nichts warten.` : `${satz}.`;
}

// Dasselbe in wenigen Worten, für die Zeile unter der großen Zahl. womit: „mit dem Bus“, „mit der Bahn“
function kurzgrund(art, etas, womit) {
  const [zweiter] = Object.keys(etas).filter(a => a !== art).sort((a, b) => etas[a] - etas[b]);
  if (!zweiter) return art === 'fuss' ? 'Gerade passt weder Bus noch Bahn' : '';
  const als = zweiter === 'fahrt' ? womit : WEGE[zweiter];
  if (etas[zweiter] - etas[art] > GLEICHSTAND_S * 1000) return `${spanne(etas[art], etas[zweiter])} früher da als ${als}`;
  return `etwa so schnell wie ${als}${zweiter === 'fahrt' ? ', ohne Warten' : ''}`;
}

// gemieden: das Rad, das die App wegen Glätte nicht empfiehlt. Wäre es schneller, ist das die Begründung.
function mitGlaette(grund, art, gemieden, etas) {
  return gemieden && etas[art] - etas[gemieden] > GLEICHSTAND_S * 1000
    ? `${gross(WEGE[gemieden])} wärst du ${spanne(etas[gemieden], etas[art])} früher da, aber es kann glatt sein. Plane mehr Zeit ein.`
    : `${grund} Es kann glatt sein, plane mehr Zeit ein.`;
}

// Liefert alles, was die Oberfläche anzeigt, fertig formuliert. leihrad: true oder false, beginn: aus naechsterBeginn() oder null
export async function vergleiche({ latitude, longitude, accuracy }, ziel, stadt, { mitRad, leihrad, beginn, tempo = {} } = {}) {
  if (abstand(latitude, longitude, ...stadt.mitte) > UMKREIS_M) {
    throw Object.assign(new Error(`Du bist gerade nicht in der Nähe von ${stadt.name}.`), { weit: true });
  }
  const jetzt = Date.now();
  const von = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
  const frisch = fahrplan(von, jetzt, ziel, tempo.gehen);
  const [[fahrt, fehler], [fuss, fussFehler], [rad, radFehler], lage, ort, [leih, leihFehler], [planFahrt, planFehler]] = await Promise.all([
    versuche(besteFahrt(frisch, jetzt)),
    versuche(direktweg(von, ziel.pos, 'WALK', tempo.gehen)),
    versuche(mitRad ? direktweg(von, ziel.pos, 'BIKE', tempo.rad) : null),
    wetter(latitude, longitude),
    ortsname(latitude, longitude, accuracy),
    versuche(leihrad ? leihweg(von, ziel.pos, stadt.leihrad, tempo) : null),
    versuche(beginn ? spaetesteFahrt(von, beginn.um - LUFT_MIN * 60000, ziel, tempo.gehen, frisch) : null),
  ]);
  if (!fahrt && !fuss && !rad) {
    throw fehler ?? fussFehler ?? new Error(ziel.schule ? 'Für diese Schule konnten keine Verbindungen geladen werden.' : 'Von hier habe ich keinen Weg zum Ziel gefunden.');
  }

  const etas = {};
  if (fuss) etas.fuss = jetzt + fuss.s * 1000;
  if (rad) etas.rad = jetzt + (rad.s + RAD_ZUSCHLAG_S) * 1000;
  if (fahrt) etas.fahrt = fahrt.eta;
  if (leih?.s) etas.leihrad = jetzt + leih.s * 1000;
  // Kann es glatt sein, empfiehlt die App kein Rad, solange es einen anderen Weg gibt. In der Liste bleibt es stehen.
  const raeder = ['rad', 'leihrad'].filter(a => etas[a] && kannGlattSein(lage, jetzt, etas[a])).sort((a, b) => etas[a] - etas[b]);
  const ohneRaeder = Object.fromEntries(Object.entries(etas).filter(([a]) => !raeder.includes(a)));
  const zurWahl = Object.keys(ohneRaeder).length ? ohneRaeder : etas;
  const frueheste = Math.min(...Object.values(zurWahl));
  const gleichauf = Object.keys(WEGE).filter(a => zurWahl[a] <= frueheste + GLEICHSTAND_S * 1000);
  // Kommt der einfachere Weg heute zu spät zur Schule, gewinnt der erste pünktliche. Wie in der Anzeige zählen nur ganze Minuten.
  const art = (beginn && !beginn.morgen && gleichauf.find(a => zurWahl[a] < beginn.um + 60000)) || gleichauf[0];
  const da = Boolean(fuss && fuss.m < SCHON_DA_M && !(accuracy > 200));
  const glatt = !da && kannGlattSein(lage, jetzt, etas[art]);

  const karte = (welche, symbol, titel, rest) => ({
    art: welche, symbol, titel, kurz: titel,
    empfohlen: !da && !fehler && welche === art,
    sortierung: welche === art ? 0 : etas[welche] ?? Number.MAX_VALUE,
    dauer: etas[welche] ? spanne(jetzt, etas[welche]) : null,
    eta: etas[welche] ? uhr(etas[welche]) : '–',
    ankunft: etas[welche] ?? null,
    info: etas[welche] ? `Ankunft in ${spanne(jetzt, etas[welche])}`
      : welche === 'fahrt' ? 'In nächster Zeit keine passende Verbindung'
        : { fuss: fussFehler, rad: radFehler, leihrad: leihFehler }[welche] ? 'Ließ sich gerade nicht berechnen' : 'Keinen Weg gefunden',
    zeilen: [],
    ...rest,
  });
  const karten = [karte('fuss', '🚶', 'Zu Fuß', {
    wetter: wetterUnterwegs(lage, jetzt, etas.fuss),
    ...(fuss && {
      weg: `direkt zum Ziel, ${strecke(fuss.m)}`,
      zeilen: [['Direkt zum Ziel', strecke(fuss.m)],
        ...(tempo.gehen ? [['Dein Tempo', kmh('gehen', tempo.gehen)]] : [])],
      maps: { text: 'Route in Google Maps', url: route(ziel.pos) },
    }),
  })];

  let titel = 'Lauf los';
  let grund = begruende(art, zurWahl, fussFehler), kurz = '';
  if (da) {
    titel = 'Du bist schon da';
    grund = 'Dein Ziel ist weniger als 100 m entfernt. Wähle unten ein anderes.';
  } else {
    const linien = fahrt?.fahrten.map(linie);
    const womit = fahrt ? fahrzeug(fahrt) : { symbol: '🚌🚋', titel: 'Bus und Bahn' };
    kurz = kurzgrund(art, zurWahl, { Bus: 'mit dem Bus', Bahn: 'mit der Bahn' }[womit.titel] ?? 'mit Bus und Bahn');
    if (art === 'rad') titel = 'Nimm das Rad';
    if (art === 'leihrad') titel = `Nimm ein ${stadt.leihrad.name}`;
    if (art === 'fahrt') titel = `Nimm ${linien.length > 1 ? '' : womit.nurBus || istRe(linien[0]) ? 'den ' : 'die '}${linien.join(' + ')}`;
    if (fehler) {
      titel = 'Ohne Bus und Bahn';
      grund = 'Die Verbindungen fehlen gerade, deshalb gibt es keine Empfehlung.';
    } else karten.push(karte('fahrt', womit.symbol, womit.titel, fahrt && {
      live: puenktlichkeit(fahrt.fahrten[0]),
      wetter: wetterUnterwegs(lage, jetzt, etas.fahrt),
      faehrt: faehrt(fahrt),
      linie: linie(fahrt.fahrten[0]),
      linien: linien.join(' + '),
      kurz: womit.kurz,
      naechste: verpasst(fahrt),
      fahrtId: fahrtId(fahrt.fahrten[0]),
      haltestelle: haltestelle(fahrt.fahrten[0].from.name),
      zeilen: fahrtZeilen(fahrt),
      zeiten: {
        losgehen: losgehen(fahrt),
        spaetestens: fahrt.ab - fahrt.hin * 1000,
        abfahrt: fahrt.ab,
      },
      maps: zurHaltestelle(fahrt),
    }));
    if (mitRad) {
      karten.push(karte('rad', '🚲', 'Fahrrad', {
        wetter: wetterUnterwegs(lage, jetzt, etas.rad, true, !fehler && art === 'rad'),
        ...(rad && {
          weg: `direkt zum Ziel, ${strecke(rad.m)}`,
          zeilen: [[`Direkt zum Ziel, ${km(rad.m)}`, spanne(jetzt, jetzt + rad.s * 1000)],
            ...(tempo.rad ? [['Dein Tempo', kmh('rad', tempo.rad)]] : []), ['Auf- und abschließen', min(RAD_ZUSCHLAG_S)]],
          maps: { text: 'Fahrradroute in Google Maps', url: route(ziel.pos, 'bicycling') },
        }),
      }));
    }
    if (leihrad) {
      karten.push(karte('leihrad', '🚲', stadt.leihrad.name, {
        wetter: wetterUnterwegs(lage, jetzt, etas.leihrad, true, !fehler && art === 'leihrad'),
        ...(leih?.fehlt && { info: leih.fehlt }),
        ...(leih?.s && { weg: `${leih.zeilen[0][1]} Fußweg zum Rad`, zeilen: leih.zeilen, hinweis: `${leih.abgabe} ${stadt.leihrad.preis}`, leihen: leih.leihen, maps: leih.maps }),
      }));
    }
  }
  const gemieden = glatt && !fehler ? raeder.find(a => a !== art && etas[art] - etas[a] > GLEICHSTAND_S * 1000) : null;
  if (glatt) grund = mitGlaette(grund, art, fehler ? null : raeder.find(a => a !== art), etas);
  if (accuracy > 200) grund += ` Achtung: Dein Standort ist nur auf etwa ${Math.round(accuracy)} m genau.`;

  const stoerung = da ? null : fehler ? fehler.art : fahrt?.ohneLive ? 'echtzeit' : null;
  return { ziel: ziel.name, ort, da, stoerung, wetterFehlt: !lage, glatt, stand: uhr(jetzt), titel, grund, kurz, art, ankunft: da || fehler ? null : etas[art],
    himmel: lage && { grad: lage.grad, code: lage.code, nass: lage.nass }, ungenau: accuracy > 200 ? Math.round(accuracy) : 0,
    schneller: gemieden && `${gross(WEGE[gemieden])} wärst du ${spanne(etas[gemieden], etas[art])} früher da, lass es aber besser stehen`,
    spaetestens: beginn && !da ? spaetestens(beginn, { fuss, rad: raeder.includes('rad') && !beginn.morgen ? null : rad, fahrt: planFahrt, fehler: planFehler }, jetzt, ziel.pos) : null, karten: karten.sort((a, b) => a.sortierung - b.sortierung) };
}
