// Was gerade zu sehen ist: Texte, Zeilen und Szene aus dem Zustand z. Dieselben Regeln und Worte wie in der Web-App, bewusst ohne React.
import { devRest, empfehlung, gewaehlterWeg, istZiel, planMorgen, radwahl, stand, z, zielart, zurSchule } from './ablauf';
import { UMKREIS_M, WEGE, WETTER, beginnAm, hinweis, istRe, istSchnee, nachricht, route, schulfrei, schulname, uhr, whatsapp } from './logik';
import { STADTBILD, tageszeit } from './stadtbild';

export const linieText = text => text.replace(/\b(Bus|Bahn|S|U|RE|RB) (?=\d)|\b(Zu) (?=Fuß)/g, '$1$2\u00a0'); // „Bus 136“ und „Zu Fuß“ brechen nie um
const himmelsart = w => (!w ? 'klar' : istSchnee(w.code) ? 'schnee' : w.nass ? 'regen' : w.code >= 45 && w.code <= 48 ? 'nebel' : w.code >= 2 ? 'wolken' : 'klar');
const wer = k => ({ fuss: 'kind', fahrt: k.faehrt }[k.art] ?? k.art);
export const RENNER = () => ['kind', ...(radwahl() === 'nein' ? [] : [radwahl() === 'dabei' ? 'rad' : 'leihrad']), 'bus'].map(w => ({ wer: w, text: '?' }));
export const zeitIn = stadt => tageszeit(...(STADTBILD[stadt.id] ?? STADTBILD.koeln).wo, Date.now());

// ---- Bühne: Überschrift, große Zahl und Zeile darunter, dazu was auf der Straße passiert ----
export function bild() {
  const b = lage(), stadt = b.buehne.stadt ?? z.stadt;
  return { held: b.held, buehne: { ...b.buehne, stadt: stadt.id, zeit: zeitIn(stadt) } };
}
function lage() {
  const e = z.ergebnis, { phase } = z, ort = { wetter: himmelsart(e?.himmel ?? z.letztesWetter) };
  if (phase === 'p1') return { held: { k: 'start', titel: 'Bus oder laufen?', dazu: 'Du tippst einmal und weißt, wie du am schnellsten zur Schule und nach Hause kommst.' }, buehne: { ...ort, art: 'start', figuren: ['kind', 'leihrad', 'bus'].map(w => ({ wer: w, text: '?' })) } };
  // Ab dem zweiten Schritt steht die Überschrift auf der Seite
  if (phase === 'p2') return { held: null, buehne: { ...ort, stadt: z.eBild ?? z.eStadt, wetter: 'klar', art: 'stadt', figuren: [{ wer: 'kind' }] } };
  if (phase === 'p3') return { held: null, buehne: { ...ort, art: 'ziele', figuren: [{ wer: 'kind' }] } };
  if (phase === 'p4') return { held: null, buehne: { ...ort, art: 'unterwegs', haltText: '7:30', figuren: [{ wer: 'kind' }, { wer: 'bus' }] } };
  if (phase === 'pz') return { held: { k: 'wohin', titel: 'Wohin', zahl: 'geht’s?', dazu: 'Trag dein Ziel ein, dann vergleicht die App', tief: true }, buehne: { ...ort, art: 'wohin', figuren: [{ wer: 'kind' }] } };
  if (phase === 'pw') return { held: { k: 'warten', titel: 'Wer ist zuerst da?', warten: true }, buehne: { ...ort, art: 'warten', laeuft: true, figuren: RENNER() } };
  if (!e) return ohneErgebnis(ort);

  const figuren = [...e.karten].reverse().filter(k => k.eta !== '–').map(k => ({ wer: wer(k), text: e.veraltet ? '' : k.eta, gold: k.empfohlen })); // die Empfehlung steht vorn
  const art = istZiel(z.zuhause) ? 'heim' : 'normal', k = empfehlung(e), s = stand(k), plan = planMorgen();
  if (e.da) return { held: { k: 'da', titel: 'Du bist schon', zahl: 'da!', dazu: 'Dein Ziel ist weniger als 100 m entfernt' }, buehne: { ...ort, art: 'da', figuren: [{ wer: 'kind' }], ziel: z.ziel.schule ? 'schule' : istZiel(z.zuhause) ? 'haus' : 'fahne' } };
  if (e.veraltet) return { held: { k: 'alt', titel: 'Nicht mehr aktuell', zahl: e.stand, dazu: z.fehlschlaege ? 'letzter Stand, die App versucht es weiter' : 'letzter Stand, tippe auf Aktualisieren' }, buehne: { ...ort, art, figuren } };
  if (plan) {
    const [w] = plan.wege, faehrt = w.art === 'fahrt';
    const womit = !faehrt ? WEGE[w.art] : w.name.includes(' + ') ? `mit ${w.name}` : `mit ${w.faehrt === 'bus' || istRe(w.name) ? 'dem' : 'der'} ${w.name}`;
    return { held: { k: 'morgen', titel: `Morgen ${womit}`, zahl: w.los, dazu: ['losgehen,', faehrt ? `Abfahrt ${uhr(w.abfahrt)} ab ${w.haltestelle}` : `Ankunft ${uhr(w.an)}`] },
      buehne: { ...ort, art: 'normal', figuren: [{ wer: wer(w), text: faehrt ? uhr(w.abfahrt) : w.los, gold: true }] } };
  }
  if (!k) { // Bus und Bahn fehlen
    const [erste] = e.karten;
    return { held: { k: 'ohne', titel: 'Ohne Bus und Bahn', zahl: erste.dauer, dazu: `${WEGE[erste.art]}, Ankunft ${erste.eta}` }, buehne: { ...ort, art: 'halt', figuren } };
  }
  if (!s) return { held: { k: `lauf-${k.art}`, titel: e.titel, zahl: k.dauer, dazu: e.kurz, hoer: `Ankunft ${k.eta}` }, buehne: { ...ort, art, figuren } };
  const ab = uhr(k.zeiten.abfahrt), abfahrt = `Abfahrt ${ab} ab ${k.haltestelle}`, unterwegs = { ...ort, art: 'unterwegs', haltText: ab };
  return {
    fahrt: { held: { k: 'fahrt', titel: e.titel, zahl: s.wert, laeuft: true, dazu: ['bis zum Losgehen,', abfahrt], hoer: `Losgehen um ${uhr(k.zeiten.losgehen)}, ${abfahrt}` }, buehne: { ...ort, art, figuren } },
    jetzt: { held: { k: 'jetzt', titel: 'Jetzt losgehen!', gold: true, zahl: s.wert, laeuft: true, dazu: [`${k.linie},`, abfahrt], hoer: `${k.linie}, ${abfahrt}` }, buehne: { ...ort, art, figuren } },
    unterwegs: { held: { k: 'unterwegs', titel: e.titel, zahl: s.wert, laeuft: true, dazu: [`bis zur Abfahrt um ${ab}`, `ab ${k.haltestelle}`], hoer: abfahrt }, buehne: { ...unterwegs, figuren: [{ wer: 'kind' }, { wer: k.faehrt }] } },
    weg: { held: { k: 'weg', titel: 'Gerade abgefahren', zahl: ab, dazu: k.naechste?.replace(/\.$/, '') ?? 'Neue Zeiten kommen gleich' }, buehne: { ...unterwegs, figuren: [{ wer: 'kind' }] } },
  }[s.art];
}
// Kein Ergebnis: Standort fehlt, weit weg, Störung, kein Weg oder abgebrochen
function ohneErgebnis(ort) {
  const kind = [{ wer: 'kind', text: '?', gold: true }], { panne, stoerung } = z;
  if (panne?.ort) return { held: { k: 'ort', titel: 'Wo bist du', zahl: 'gerade?', dazu: 'Ohne Standort geht es nicht', tief: true }, buehne: { ...ort, art: 'allein', figuren: kind } };
  if (panne?.weit) return { held: { k: 'fern', titel: 'Du bist gerade', zahl: 'weit weg', dazu: `${z.stadt.name} ist mehr als ${UMKREIS_M / 1000} km entfernt`, tief: true }, buehne: { ...ort, wetter: 'klar', art: 'weit', figuren: [{ wer: 'kind' }] } };
  if (stoerung) return { held: { k: 'aus', titel: stoerung.art === 'offline' ? 'Gerade kein' : 'Der Fahrplan', zahl: stoerung.art === 'offline' ? 'Netz' : 'fehlt', dazu: stoerung.art === 'offline' ? 'Ohne Internet kennt die App keine Zeiten' : 'Ohne ihn kann die App nicht vergleichen' }, buehne: { ...ort, art: 'halt', figuren: [{ wer: 'kind' }] } };
  if (panne) return { held: { k: 'keinweg', titel: 'Kein Weg', zahl: 'dahin', dazu: 'Weder zu Fuß noch mit Bus und Bahn' }, buehne: { ...ort, art: 'allein', figuren: kind } };
  return { held: { k: 'bereit', titel: 'Wer ist zuerst da?', zahl: 'Los geht’s!', dazu: 'Ein Tipp, dann vergleicht die App' }, buehne: { ...ort, art: 'warten', figuren: RENNER() } };
}
export const WARTETEXTE = ['Standort wird bestimmt …', 'Verbindungen werden verglichen …', 'Das dauert etwas länger …'];

// ---- Kopfzeile ----
export function kopf(zeit) {
  const e = z.ergebnis, w = e?.himmel ?? (z.phase === 'pw' ? z.letztesWetter : null), art = himmelsart(w), nacht = /nacht|frueh|spaet/.test(zeit);
  return {
    ort: e?.ort ?? '', stadt: z.stadt.name, sucht: z.phase === 'pw' && !e && z.warteText === 0,
    wetter: w && { bild: { klar: nacht ? 'mond' : 'sonne', wolken: 'wolke' }[art] ?? art, wort: WETTER.find(([bis]) => w.code <= bis)?.[1] ?? 'wechselhaft', grad: `${String(w.grad).replace('-', '−')} °C` },
  };
}
// Vorgelesen wird nur, was sich an der Empfehlung ändert, nicht jede Sekunde
export function ansage(held) {
  const k = empfehlung(), s = stand(k), plan = planMorgen();
  if (z.phase === 'pw') return WARTETEXTE[z.warteText].replace(' …', '');
  if (z.phase !== 'pd') return '';
  return plan || !k || s?.art === 'weg' || s?.art === 'jetzt' ? `${held.titel} ${s?.art === 'jetzt' ? '' : held.zahl ?? ''} ${[held.dazu].flat().join(' ')}`
    : `${z.ergebnis.titel}${s ? `, Abfahrt ${uhr(k.zeiten.abfahrt)} ab ${k.haltestelle}` : ''}, Ankunft ${k.eta}`;
}
export function standzeile() {
  const e = z.ergebnis;
  return z.phase !== 'pd' || !e ? (z.panne?.ort || z.panne?.weit ? 'Der Standort wird nur zum Berechnen verwendet' : `Echtzeitdaten der ${z.stadt.betrieb}`)
    : e.veraltet ? `Stand ${e.stand}, nicht aktuell` : `Stand ${e.stand}, aktualisiert sich automatisch`;
}

// ---- Seite unter der Bühne ----
// Wie lange der Dev-Modus noch läuft: 4:32 zum Ansehen, für VoiceOver in ganzen Minuten
export function devUhr() {
  const s = Math.ceil(devRest() / 1000), min = Math.ceil(s / 60);
  return { kurz: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, lang: min === 1 ? 'eine Minute' : `${min} Minuten` };
}
export function einstellungstext() {
  const { beginne, schule, stadt } = z, beginn = beginnAm(beginne), eingetragen = beginne.some(Boolean);
  return [{ nein: 'Kein Fahrrad', dabei: 'Fahrrad dabei', leihrad: 'Leihrad' }[radwahl()],
    schule && (!eingetragen ? 'Schulbeginn eintragen' : schulfrei(stadt.land) ? 'heute schulfrei' : beginn ? `Schulbeginn ${beginn}` : 'Schulbeginn je Wochentag')].filter(Boolean).join(', ');
}
// Aus zwei Sätzen einer Meldung werden Überschrift und Zeile darunter
export function meldung(text, name = 'warnung', art = 'gelb') {
  const [, titel, rest] = text.match(/^(.+?[.?!])(?:\s+(.+))?$/s) ?? [, text];
  return { name, titel: titel.replace(/\.$/, ''), text: rest?.replace(/\.$/, ''), art };
}
export function hinweise(e) {
  const teile = [], k = empfehlung(e), plan = planMorgen(), s = k && zurSchule(k.ankunft), { stoerung, panne } = z;
  if (stoerung && !(plan && stoerung.art === 'echtzeit')) {
    const { oben: titel, unten } = hinweis(z.stadt, stoerung.art, stoerung.ziel);
    teile.push({ name: 'aus', titel, text: unten, art: 'gelb', link: stoerung.art === 'echtzeit' && stoerung.ziel && { text: 'Route in Google Maps öffnen', url: route(stoerung.ziel.pos, 'transit') } });
  }
  if (panne) teile.push(panne.weit ? { name: 'nadel', titel: 'Bist du in einer anderen Stadt?', text: 'Dann wähle sie aus' } : { ...meldung(panne.message, panne.ort ? 'nadelaus' : 'warnung'), link: panne.gesperrt && { text: 'Einstellungen öffnen', einstellungen: true } });
  if (!e || e.veraltet || e.da) return teile;
  if (plan) return plan.fehler ? [...teile, { name: 'aus', titel: 'Ohne Bus und Bahn', text: 'Für morgen ließen sie sich gerade nicht abfragen', art: 'gelb' }] : teile;
  if (s?.art === 'spaet') teile.push({ name: 'warnung', titel: s.titel, text: s.text, art: 'rot' });
  const w = (k ?? e.karten[0]).wetter?.tipp;
  if (w) teile.push({ name: w.art, titel: w.oben, text: e.schneller || w.unten });
  if (e.ungenau) teile.push({ name: 'nadel', titel: 'Dein Standort ist ungenau', text: `Nur auf etwa ${e.ungenau} m` });
  // Lohnt es sich zu warten? Erst wenn der späteste Weg mindestens fünf Minuten nach dem empfohlenen losgeht
  const [w1, ...rest] = e.spaetestens?.wege ?? [], jetztLos = k?.zeiten?.losgehen ?? Date.now();
  if (w1 && s?.art !== 'spaet' && w1.losMs - jetztLos >= 300000) {
    const satz = x => (x.art === 'fahrt' ? `${x.name} ab ${uhr(x.abfahrt)}` : x.name);
    teile.push({ name: 'uhr', titel: `Spätestens um ${w1.los} losgehen`, text: linieText([satz(w1), ...rest.map(r => `${satz(r)} schon um ${r.los}`)].join(', ')) });
  }
  return teile;
}
const symbolFuer = k => ({ fuss: 'gehen', rad: 'rad', leihrad: 'rad' }[k.art] ?? (k.faehrt === 'bus' || !k.faehrt ? 'bus' : 'bahn'));
const linkFuer = l => ({ ...l, name: /Rad bei/.test(l.text) ? 'rad' : 'karte' });
export function ankunftsliste(e) {
  const k0 = empfehlung(e), zuSpaet = k => zurSchule(k?.ankunft)?.art === 'spaet';
  return e.karten.map(k => {
    const spaet = zuSpaet(k) && !zuSpaet(k0) ? zurSchule(k.ankunft).kurz : '', fahrt = k.art === 'fahrt' && k.eta !== '–' && !e.veraltet;
    return {
      art: k.art, karte: k, symbol: symbolFuer(k), name: linieText(k.linien ?? k.titel), zeit: k.eta, vorZeit: 'Ankunft', nachZeit: k.empfohlen ? 'Empfehlung' : '', alt: e.veraltet,
      vorn: fahrt ? `ab ${uhr(k.zeiten.abfahrt)}, ` : '', spaet, klein: k.eta === '–' ? k.info : e.veraltet ? `Nicht aktuell, Stand ${e.stand}` : fahrt ? k.live.kurz : k.weg, punkt: fahrt ? k.live.art : '',
      zeilen: k.zeilen ?? [], losIn: Boolean(k.zeiten) && !k.empfohlen, texte: [k.live?.art === 'spaet' && `${k.live.text}.`, k.naechste, k.hinweis, k.wetter?.text].filter(Boolean), links: [k.leihen, k.maps].filter(Boolean).map(linkFuer),
    };
  });
}
export const planliste = plan => plan.wege.map(w => ({
  art: w.art, symbol: symbolFuer(w), name: linieText(w.name), klein: `${w.abfahrt ? `ab ${uhr(w.abfahrt)}, ` : ''}Ankunft ${uhr(w.an)}`, zeit: w.los, vorZeit: 'losgehen um', nachZeit: '', zeilen: w.zeilen ?? [], texte: [], links: [w.maps].filter(Boolean).map(linkFuer),
}));
export function hauptknopf(e) {
  const { panne, stoerung } = z, anderes = { tu: 'ziel', name: 'nadel', text: 'Anderes Ziel wählen' };
  if (e?.da) return anderes;
  const weg = !planMorgen() && gewaehlterWeg(e);
  if (weg) return { tu: 'senden', name: 'senden', text: `${linieText(weg.kurz)} per WhatsApp senden`, url: whatsapp(`${e.dev ? `Test ab Rathaus ${z.stadt.name}: ` : ''}${nachricht(e, z.ziel, z.zuhause, weg.art)}`), fertig: z.gesendet };
  if (planMorgen()) return null;
  if (stoerung?.ziel) return { tu: 'url', name: 'karte', text: 'Route in Google Maps öffnen', url: route(stoerung.ziel.pos, 'transit') };
  if (panne?.weit) return { tu: 'stadt', name: 'nadel', text: 'Stadt wechseln' };
  if (panne && !panne.ort) return anderes;
  const dreht = z.sync === 'dreht';
  return { tu: 'neu', name: 'neu', dreht, text: dreht ? (panne?.ort ? 'Standort wird gesucht …' : 'Wird aktualisiert …') : panne ? 'Noch einmal versuchen' : e ? 'Jetzt aktualisieren' : 'Jetzt vergleichen' };
}
// Zeit bis zum Schulbeginn, steht neben der Überschrift der Liste
export function marke(e) {
  const plan = planMorgen(), k = empfehlung(e), s = !plan && k && zurSchule(k.ankunft);
  if (plan) return { gut: true, text: `${plan.wege[0].zeit} min Zeit bis ${plan.beginn}` };
  return s && s.art !== 'spaet' ? { gut: s.art === 'gut', knapp: s.art === 'knapp', text: s.text } : null;
}
export const zielname = () => (zielart() === 'anderes' && z.ziel ? (z.ziel.schule ? schulname(z.ziel) : z.ziel.name) : '');
// Am Vorabend zeigt die App den Weg zur Schule von morgen früh. Wer doch noch heute hin will, wechselt hier.
export function morgenHeute() {
  const e = z.ergebnis, p = e?.spaetestens;
  if (!p?.morgen || e.veraltet) return null;
  const k = empfehlung(e), [w] = p.wege;
  return z.heuteNoch ? { titel: 'Morgen zur Schule', klein: linieText(`Spätestens um ${w.los} losgehen, ${w.name}`) }
    : { titel: 'Heute noch zur Schule', klein: k ? linieText(`${k.linien ?? k.titel}${k.zeiten ? ` ab ${uhr(k.zeiten.abfahrt)}` : ''}, Ankunft ${k.eta}`) : 'Mit den Zeiten von jetzt' };
}
