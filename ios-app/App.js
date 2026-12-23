import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, Image, Keyboard, Linking, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { Oswald_500Medium, useFonts } from '@expo-google-fonts/oswald';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { version } from './package.json';
import Auswahl, { schulenIn } from './src/Auswahl';
import { Adressfeld, Eintrag, GROSS, Nebenknopf, useSehrGross, useVorschlaege, useZeichen } from './src/Bausteine';
import Einfuehrung from './src/Einfuehrung';
import { AUSGESCHALTET, erlaube, loescheErinnerung, offeneErinnerung, stelleErinnerung } from './src/erinnerung';
import {
  BLAU, BLAU_HELL, GELB, GELB_HELL, GOLD, GOLD_HELL, GRAU, GRUEN, GRUEN_HELL, KARTE, KNOPF, LINIE, LOGOGRUND, MARKE, NAVY, RAHMEN, ROT, ROT_HELL, ROT_TEXT,
  SCHLEIER, STREIFEN, TEXT,
} from './src/farben';
import {
  adresseHier, alsVeraltet, alsZiel, beginnAm, bestimmeZiel, countdown, hinweis, merkeZiel, nachricht, naechsterBeginn, naechsterVersuch, protokolliere,
  PRUEFE_ADRESSE, route, schulfrei, schulname, schulzeit, stadtMit, uhr, vergleiche, vorschlag, whatsapp, zuHause,
} from './src/logik';
import { LOGOS } from './src/logos';
import useSchultagsplan from './src/schultagsplan';
import {
  ladeBeginne, ladeFahrrad, ladeGesehen, ladeLetzte, ladeOben, ladeProtokoll, ladeSchultage, ladeStadt, ladeZiele, loescheZiel, speichereBeginne, speichereFahrrad,
  speichereGesehen, speichereLetzte, speichereOben, speichereProtokoll, speichereSchule, speichereSchultage, speichereStadt, speichereZiel,
} from './src/speicher';
import { loescheCountdown, verschiebeCountdown, zeigeCountdown } from './src/sperrbildschirm';
import { standort } from './src/standort';
import { zeigeImWidget } from './src/widget';

const ALLE_MS = 120000; // Zeiten auffrischen, solange die App offen ist
const HOECHSTENS = 10; // danach erst wieder nach Knopfdruck oder erneutem Öffnen
const PAUSE_MS = 1800000; // nach einer halben Stunde neu vorschlagen, wohin es geht
const SEITE = 'https://www.busoderlaufen.de';
const POST = 'andreasheyden+2@gmail.com';

export default function App() {
  const [schriftDa, schriftFehler] = useFonts({ Oswald_500Medium });
  const [daten, setDaten] = useState(null);
  const [einfuehrung, setEinfuehrung] = useState(null); // null, 'erste' oder 'erneut'
  const [bereit, setBereit] = useState(false);
  const verweis = useRef(null); // womit Widget oder Siri die App geöffnet haben: 'zuhause', 'schule', 'start' oder null
  const oeffne = async stadt => {
    const [{ zuhause, schule }, letzte, fahrrad, oben, protokoll, beginne, schultage] = await Promise.all([
      ladeZiele(stadt), ladeLetzte(stadt.id), ladeFahrrad(), ladeOben(), ladeProtokoll(), ladeBeginne(), ladeSchultage(),
    ]);
    setDaten(alt => ({ zuhause, schule, letzte, fahrrad, oben, protokoll, beginne, schultage, stadt, nr: (alt?.nr ?? 0) + 1 }));
    return zuhause ?? schule;
  };
  useEffect(() => {
    Promise.all([ladeGesehen(), ladeStadt(), Linking.getInitialURL().catch(() => null)]).then(async ([gesehen, id, url]) => {
      verweis.current = ausVerweis(url);
      const ziel = await oeffne(stadtMit(id));
      if (!gesehen && !ziel) setEinfuehrung('erste'); // wer schon ein Ziel hat, kennt die App
      setBereit(true);
    });
  }, []);
  const schliesse = async (stadt, zuhause, schule) => {
    await (zuhause ? speichereZiel(zuhause, stadt.id) : loescheZiel(stadt.id));
    await speichereSchule(schule, stadt.id);
    speichereStadt(stadt.id);
    speichereGesehen();
    await oeffne(stadt);
    setEinfuehrung(null);
  };
  if ((!schriftDa && !schriftFehler) || !bereit) return null;
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {einfuehrung ? (
        <Einfuehrung
          anfangsStadt={daten.stadt} oben={daten.oben} fertig={schliesse}
          abbrechen={einfuehrung === 'erneut' ? () => setEinfuehrung(null) : null}
        />
      ) : (
        // Neuer key: Stadtwechsel oder gelöschtes Ziel beginnen mit frischem Zustand
        <Startseite
          key={daten.nr} anfang={daten} oeffne={oeffne} verweis={verweis}
          starteEinfuehrung={() => {
            setEinfuehrung('erneut');
            oeffne(daten.stadt); // danach geht es mit frisch geladenem Stand weiter
          }}
        />
      )}
    </SafeAreaProvider>
  );
}

const ausVerweis = url => url?.match(/:\/\/(zuhause|schule|start)\b/)?.[1] ?? null;

// Welchen Weg man nimmt, tippt man bei den Ankunftszeiten an, anfangs ist es die Empfehlung.
// Beim Auffrischen bleibt die Wahl, bei einem anderen Ziel und nach langer Pause nicht. Alte Zeiten lassen sich nicht wählen.
const gewaehlterWeg = (e, wahl) => {
  const empfohlen = !e || e.veraltet ? null : e.karten.find(k => k.empfohlen);
  return (empfohlen && wahl?.ziel === e.ziel && e.karten.find(k => k.art === wahl.art && k.ankunft)) || empfohlen || null;
};
// Weiche Trennstelle in langen Straßennamen, damit sie neben dem Stadtnamen in zwei Zeilen passen: „Marien-platz 8“
const trennbar = ort => ort.replace(/(\p{L}{3})(str(?:aße|\.)|platz|allee|gasse|markt|damm|ufer|chaussee|weg|ring)(?!\p{L})/iu, '$1\u00AD$2');
const RADTEXT = { nein: () => 'Vergleicht nur Bus, Bahn und Fußweg', dabei: () => 'Vergleicht auch den Weg mit deinem Rad', leihrad: name => `Vergleicht auch mit dem nächsten freien ${name}, ab 16 Jahren` };
const tagUndZeit = (um, weekday, month) => `${new Date(um).toLocaleDateString('de-DE', { weekday, day: 'numeric', month, timeZone: 'Europe/Berlin' })}, ${uhr(um)} Uhr`;

function Startseite({ anfang, oeffne, starteEinfuehrung, verweis }) {
  const { stadt } = anfang;
  const anfangsZiel = anfang.zuhause ?? anfang.schule;
  const rand = useSafeAreaInsets();
  const scroll = useRef(null);
  const feld = useRef(null);
  const zuTimer = useRef(null);
  const [zuhause, setZuhause] = useState(anfang.zuhause);
  const [schule, setSchule] = useState(anfang.schule);
  const [beginne, setBeginne] = useState(anfang.beginne); // Schulbeginn je Wochentag, Montag zuerst, '8:00' oder null
  const [schultage, setSchultage] = useState(anfang.schultage); // womit an Schultagen erinnert wird: 'fahrt', 'fuss', 'rad' oder null
  const [ziel, setZiel] = useState(anfangsZiel); // womit gerade gerechnet wird
  const [letzte, setLetzte] = useState(anfang.letzte);
  const [fahrrad, setFahrrad] = useState(anfang.fahrrad); // 'nein', 'dabei' oder 'leihrad'
  const [einrichten, setEinrichten] = useState(!anfangsZiel); // Adresse von zu Hause eingeben
  const [adresse, setAdresse] = useState(anfangsZiel?.name ?? '');
  const [gewaehlt, setGewaehlt] = useState(anfangsZiel);
  const [offen, setOffen] = useState(false); // Liste unter dem Adressfeld
  const [anders, setAnders] = useState(false); // Feld für „Anderes Ziel“ geöffnet
  const fokus = useRef(false); // Das Feld soll beim Erscheinen gleich den Cursor bekommen
  const vorschlaege = useVorschlaege(adresse, gewaehlt, offen, stadt);
  const [status, setStatus] = useState('');
  const [schritt, setSchritt] = useState(''); // Text der Softbox, leer: keine Softbox
  const [ergebnis, setErgebnis] = useState(null);
  const [wegwahl, setWegwahl] = useState(null); // { ziel, art }, wenn man nicht den empfohlenen Weg nimmt
  const [stoerung, setStoerung] = useState(null); // { art, ziel } oder null
  const [ansicht, setAnsicht] = useState(null); // offene Auswahl von Stadt oder Schule
  const [oben, setOben] = useState(anfang.oben);
  const [protokoll, setProtokoll] = useState(anfang.protokoll);
  const [erinnerung, setErinnerung] = useState(null); // { um, id, fahrt } oder null

  const laedt = schritt !== '';
  const geaendert = !einrichten && adresse.trim() !== '' && adresse.trim() !== ziel.name;
  const istSchule = !einrichten && Boolean(schule) && ziel.name === schule.name;
  const istZuhause = !einrichten && Boolean(zuhause) && ziel.name === zuhause.name;
  const feldDa = einrichten || anders || (!ergebnis && !istSchule && !istZuhause);
  const radwahl = fahrrad === 'leihrad' && !stadt.leihrad ? 'nein' : fahrrad;
  const zeichen = useZeichen();
  const gross = useSehrGross();

  // Für Timer und App-Wechsel: immer der aktuelle Stand, ohne neu zu zeichnen.
  const lauf = useRef({ nr: 0, aktiv: false, laedt: false, letzter: 0, runden: 0, fehlschlaege: 0, protokoll: anfang.protokoll }).current;
  const aktuell = useRef({});
  aktuell.current = { ergebnis, ziel, radwahl, einrichten, geaendert: geaendert || anders, zuhause, schule, beginne, erinnerung, eigenes: istSchule || istZuhause };

  // Merkt sich eine Störung oder ihr Ende. Ohne Ziel ist die Adresssuche gescheitert.
  const melde = (art, betroffen) => {
    setStoerung(art && { art, ziel: betroffen });
    lauf.fehlschlaege = art && art !== 'echtzeit' ? lauf.fehlschlaege + 1 : 0;
    if (!art) return;
    lauf.protokoll = protokolliere(lauf.protokoll, stadt, art);
    setProtokoll(lauf.protokoll);
    speichereProtokoll(lauf.protokoll);
  };

  const fuelle = z => {
    setGewaehlt(z);
    setAdresse(z ? z.name : '');
  };

  // Der nächste Schulbeginn, wenn es zur eigenen Schule geht. Der von morgen zählt nur zu Hause, denn anderswo stimmt der Startort nicht.
  const schulplan = (position, wohin = aktuell.current.schule) => {
    const { schule: eigene, zuhause: daheim, beginne: zeiten } = aktuell.current;
    const plan = eigene && wohin?.name === eigene.name ? naechsterBeginn(zeiten, stadt.land) : null;
    return plan?.morgen && !zuHause(position, daheim) ? null : plan;
  };
  const schlageVor = position => vorschlag(position, aktuell.current.zuhause, aktuell.current.schule, stadt.land, schulplan(position));
  const rechne = (position, wohin) => vergleiche(position, wohin, stadt, {
    mitRad: aktuell.current.radwahl === 'dabei', leihrad: aktuell.current.radwahl === 'leihrad', beginn: schulplan(position, wohin),
  });

  useEffect(() => {
    const auffrischen = async () => {
      if (lauf.aktiv || aktuell.current.einrichten || (!aktuell.current.ergebnis && !lauf.fehlschlaege)) return;
      if (lauf.runden >= (lauf.fehlschlaege ? 30 : HOECHSTENS)) {
        setErgebnis(alt => alt && alsVeraltet(alt)); // keine Empfehlung mit abgelaufenen Zeiten stehen lassen
        return;
      }
      lauf.nr += 1;
      const { nr } = lauf;
      // Nach langer Pause ist man meist woanders, dann gilt wieder der Vorschlag.
      const neuVorschlagen = Date.now() - lauf.letzter > PAUSE_MS && aktuell.current.eigenes && !aktuell.current.geaendert;
      if (neuVorschlagen) {
        setWegwahl(null);
        setErgebnis(alt => alt && alsVeraltet(alt));
      }
      lauf.aktiv = true;
      lauf.letzter = Date.now();
      lauf.runden += 1;
      let { ziel: wohin } = aktuell.current;
      try {
        const position = await standort();
        if (nr !== lauf.nr) return;
        if (neuVorschlagen) wohin = schlageVor(position);
        const neu = await rechne(position, wohin);
        if (nr !== lauf.nr) return;
        if (wohin !== aktuell.current.ziel) {
          setZiel(wohin);
          if (!aktuell.current.geaendert) fuelle(wohin);
        }
        melde(neu.stoerung, wohin);
        setErgebnis(neu);
        if (!neu.stoerung) setStatus('');
      } catch (fehler) {
        if (nr !== lauf.nr) return;
        if (fehler.art) melde(fehler.art, wohin);
        if (wohin === aktuell.current.ziel) setErgebnis(alt => alt && alsVeraltet(alt));
        else {
          setZiel(wohin);
          fuelle(wohin);
          setErgebnis(null);
          if (!fehler.art) setStatus(fehler.message);
        }
      } finally {
        if (nr === lauf.nr) lauf.aktiv = false;
      }
    };
    lauf.auffrischen = auffrischen;
    const takt = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      if (aktuell.current.erinnerung?.um <= Date.now()) setErinnerung(null);
      if (!aktuell.current.ergebnis && !lauf.fehlschlaege) return;
      const zeiten = aktuell.current.ergebnis?.karten.find(k => k.zeiten)?.zeiten;
      const seit = Date.now() - lauf.letzter;
      if ((zeiten && !countdown(zeiten, Date.now()) && seit > 20000)
        || seit > (lauf.fehlschlaege ? naechsterVersuch(lauf.fehlschlaege) : ALLE_MS)) auffrischen();
    }, 1000);
    const wechsel = AppState.addEventListener('change', zustand => {
      if (zustand !== 'active') return;
      lauf.runden = 0;
      if (Date.now() - lauf.letzter > 15000) auffrischen();
    });
    return () => {
      clearInterval(takt);
      clearTimeout(zuTimer.current);
      wechsel.remove();
      lauf.nr += 1; // Antworten nach einem Stadtwechsel verwerfen
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lauf]);

  const merke = liste => {
    setLetzte(liste);
    speichereLetzte(liste, stadt.id);
  };

  const betreten = () => {
    clearTimeout(zuTimer.current);
    fokus.current = false;
    setOffen(true);
  };
  const verlassen = () => {
    // Kurz warten, damit ein Tipp daneben nicht ins Leere geht, weil die Seite springt.
    zuTimer.current = setTimeout(() => setOffen(false), 200);
  };

  const abbrechen = () => {
    lauf.nr += 1; // was noch unterwegs ist, wird verworfen
    lauf.aktiv = lauf.laedt = false;
    setSchritt('');
    if (!einrichten && ergebnis) {
      setAnders(false);
      fuelle(ziel);
    }
  };

  // eingabe: angetipptes Ziel, sonst zählt das Adressfeld. automatisch: Vorschlag nach Standort.
  // einzurichten: Das Ziel wird als Adresse von zu Hause gespeichert.
  const absenden = async ({ eingabe, automatisch = false, einzurichten = einrichten } = {}) => {
    if (lauf.laedt) return;
    lauf.nr += 1; // ein laufendes Auffrischen ist damit überholt
    const { nr } = lauf;
    lauf.aktiv = lauf.laedt = true;
    Keyboard.dismiss();
    setOffen(false);
    setStatus('');
    if (eingabe) fuelle(eingabe);
    let neuesZiel = eingabe ?? ziel;
    let gesucht = null; // Ziel steht fest, es fehlt nur noch die Verbindung
    try {
      const text = adresse.trim();
      if (!eingabe && !automatisch && (einzurichten || (text && text !== ziel.name))) {
        setSchritt('Adresse wird gesucht …');
        neuesZiel = await bestimmeZiel(adresse, gewaehlt, stadt);
        if (nr !== lauf.nr) return;
      }
      setSchritt('Standort wird bestimmt …');
      if (einzurichten) {
        await speichereZiel(neuesZiel, stadt.id);
        setZuhause(neuesZiel);
        setZiel(neuesZiel);
        fuelle(neuesZiel);
        setEinrichten(false); // und gleich losrechnen
        if (nr !== lauf.nr) return;
      }
      const position = await standort();
      if (nr !== lauf.nr) return;
      if (automatisch) neuesZiel = schlageVor(position);
      setSchritt('Verbindungen werden verglichen …');
      gesucht = neuesZiel;
      const neu = await rechne(position, neuesZiel);
      if (nr !== lauf.nr) return;
      Object.assign(lauf, { aktiv: false, laedt: false, letzter: Date.now(), runden: 0 });
      setSchritt('');
      setAnders(false);
      setZiel(neuesZiel);
      fuelle(neuesZiel);
      melde(neu.stoerung, neuesZiel);
      setErgebnis(neu);
      const eigene = [aktuell.current.zuhause, aktuell.current.schule].map(z => z?.name);
      if (!eigene.includes(neuesZiel.name)) merke(merkeZiel(letzte, neuesZiel));
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (fehler) {
      if (nr !== lauf.nr) return;
      lauf.aktiv = lauf.laedt = false;
      setSchritt('');
      if (gesucht) {
        setAnders(false);
        setZiel(gesucht);
        fuelle(gesucht);
        lauf.fehlschlaege = 0;
        // Alte Zeiten nur behalten, wenn sie zu diesem Ziel gehören, und dann als veraltet.
        setErgebnis(alt => (fehler.art && alt?.ziel === gesucht.name ? alsVeraltet(alt) : null));
      }
      if (fehler.art) {
        Object.assign(lauf, { letzter: Date.now(), runden: 0 });
        melde(fehler.art, gesucht);
        if (!gesucht && !ergebnis) lauf.fehlschlaege = 0; // ohne Ziel gibt es nichts zu wiederholen
      } else {
        if (gesucht) setStoerung(null);
        setStatus(fehler.message);
      }
    }
  };

  // ---- Erinnerung ans Losgehen ----
  const erinnere = async (karte, erstmals = true) => {
    const neu = { um: karte.zeiten.losgehen, id: karte.fahrtId, fahrt: `${karte.linie} ab ${karte.haltestelle}` };
    try {
      await stelleErinnerung({ ...neu, text: `${karte.linie} fährt um ${uhr(karte.zeiten.abfahrt)} ab ${karte.haltestelle}. Stand ${uhr(Date.now())} Uhr.` });
      setErinnerung(neu);
      (erstmals ? zeigeCountdown : verschiebeCountdown)(karte);
    } catch (fehler) {
      setStatus(fehler.message);
    }
  };
  const vergissErinnerung = () => {
    loescheErinnerung();
    loescheCountdown();
    setErinnerung(null);
  };
  useEffect(() => {
    offeneErinnerung().then(setErinnerung);
  }, []);
  // Verspätet sich die Fahrt, wandert die Erinnerung mit, solange die App offen ist.
  useEffect(() => {
    const karte = erinnerung && ergebnis?.karten.find(k => k.zeiten && k.fahrtId === erinnerung.id);
    if (karte && karte.zeiten.losgehen > Date.now() && Math.abs(karte.zeiten.losgehen - erinnerung.um) >= 1000) erinnere(karte, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ergebnis]);

  // ---- Schulbeginn und Erinnerungen an Schultagen ----
  const schultagsplan = useSchultagsplan({ womit: schultage, zuhause, schule, beginne, stadt });
  const beginnNeu = useRef(false); // im Fenster geändert, nach dem Schließen neu rechnen
  useEffect(() => {
    if (ansicht || !beginnNeu.current) return;
    beginnNeu.current = false;
    if (!ergebnis) return;
    setErgebnis({ ...ergebnis, spaetestens: null }); // die alten Zeiten gelten nicht mehr
    lauf.runden = 0;
    lauf.auffrischen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ansicht]);

  // Das Widget zeigt die jeweils letzte Empfehlung. Ist sie veraltet, bleibt es dabei: Nach der Abfahrt verschwindet sie dort von selbst.
  const imWidget = useRef(false);
  useEffect(() => {
    if (ergebnis?.veraltet || (!ergebnis && !imWidget.current)) return;
    zeigeImWidget(ergebnis, istZuhause ? 'Nach Hause' : ziel?.schule ? schulname(ziel) : '');
    imWidget.current = Boolean(ergebnis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ergebnis]);
  useEffect(() => () => zeigeImWidget(null), []); // andere Stadt, gelöschtes Ziel oder Einführung

  const waehleRad = wahl => {
    if (lauf.laedt || wahl === radwahl) return;
    setFahrrad(wahl);
    aktuell.current.radwahl = wahl; // gleich für die Berechnung, die sonst noch die alte Wahl sähe
    speichereFahrrad(wahl);
    if (!geaendert) absenden();
  };
  // Adressfeld zeigen, wenn es noch fehlt, und hineinspringen
  const insFeld = () => {
    fokus.current = true;
    scroll.current?.scrollTo({ y: 0, animated: false });
    feld.current?.focus();
  };
  const anderesZiel = () => {
    fuelle(null);
    setAnders(true);
    insFeld();
  };
  const zuhauseAendern = () => {
    lauf.nr += 1; // ein laufendes Auffrischen soll hier nichts mehr einblenden
    lauf.aktiv = false;
    setEinrichten(true);
    setErgebnis(null);
    setStoerung(null);
    lauf.fehlschlaege = 0;
    setStatus('');
    setAnders(false);
    fuelle(null);
    insFeld();
  };
  const aendernAbbrechen = () => {
    setEinrichten(false);
    absenden({ eingabe: ziel, einzurichten: false });
  };
  // „Ich bin gerade zu Hause“ füllt nur das Feld. Gespeichert wird erst mit „Adresse speichern“.
  const hierZuhause = async () => {
    if (lauf.laedt) return;
    lauf.nr += 1;
    const { nr } = lauf;
    lauf.aktiv = lauf.laedt = true;
    Keyboard.dismiss();
    setOffen(false);
    setStatus('');
    setSchritt('Standort wird bestimmt …');
    try {
      const position = await standort();
      if (nr !== lauf.nr) return;
      setSchritt('Adresse wird gesucht …');
      const hier = await adresseHier(position, stadt);
      if (nr !== lauf.nr) return;
      fuelle(hier);
      setStoerung(null);
      setStatus(PRUEFE_ADRESSE);
    } catch (fehler) {
      if (nr !== lauf.nr) return;
      if (fehler.art) {
        melde(fehler.art, null);
        lauf.fehlschlaege = 0; // hier gibt es nichts zu wiederholen
      } else setStatus(fehler.message);
    }
    lauf.aktiv = lauf.laedt = false;
    setSchritt('');
  };
  // Tipp auf den Schriftzug: angefangene Eingaben verwerfen und zurück zur letzten Empfehlung
  const zurStartseite = () => {
    Keyboard.dismiss();
    setOffen(false);
    setAnsicht(null);
    if (einrichten && ziel) aendernAbbrechen();
    else if (anders || geaendert) {
      setAnders(false);
      fuelle(ziel);
      setStatus('');
    }
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  // Tipp auf „Nach Hause“ oder die Schule, hier oder im Widget
  const gehe = wohin => {
    const eigenes = wohin === 'schule' ? schule : zuhause;
    if (eigenes) {
      setEinrichten(false);
      if (einrichten) setZiel(eigenes);
      absenden({ eingabe: eigenes, einzurichten: false });
    } else if (wohin === 'schule') setAnsicht({ art: 'schulen' });
    else if (!einrichten) zuhauseAendern();
  };

  const vonAussen = useRef(null);
  vonAussen.current = wohin => {
    if (!wohin) return;
    // „Hey Siri, Bus oder laufen?“: wie beim Öffnen. Rechnet die App schon, etwa gleich nach dem Start, ist nichts zu tun.
    if (wohin === 'start' && (lauf.laedt || !(zuhause ?? schule))) return;
    setAnsicht(null);
    abbrechen();
    if (wohin === 'start') {
      setEinrichten(false);
      absenden({ automatisch: true, einzurichten: false });
    } else gehe(wohin);
  };
  useEffect(() => {
    const wohin = verweis.current;
    verweis.current = null;
    if (wohin && wohin !== 'start') gehe(wohin);
    else if (anfangsZiel) absenden({ automatisch: true }); // Sofortstart
    const verweise = Linking.addEventListener('url', ({ url }) => vonAussen.current(ausVerweis(url)));
    return () => verweise.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const aktionen = {
    einfuehrung: () => {
      setAnsicht(null);
      starteEinfuehrung();
    },
    waehleStadt: neu => {
      setAnsicht(null);
      if (neu.id === stadt.id) return;
      speichereStadt(neu.id);
      oeffne(neu);
    },
    leere: async (welche, was) => {
      if (was === 'letzte') {
        speichereLetzte([], welche.id);
        if (welche.id === stadt.id) setLetzte([]);
        return;
      }
      await (was === 'ziel' ? loescheZiel(welche.id) : speichereSchule(null, welche.id));
      if (welche.id === stadt.id) oeffne(stadt);
    },
    waehleSchule: eintrag => {
      const neu = alsZiel(eintrag);
      setAnsicht(null);
      // Die bisherige Schule bleibt unter den letzten Zielen erreichbar, etwa für Geschwister.
      merke((schule && schule.name !== neu.name ? merkeZiel(letzte, schule) : letzte).filter(z => z.name !== neu.name));
      setSchule(neu);
      speichereSchule(neu, stadt.id);
      setEinrichten(false);
      if (einrichten) setZiel(neu);
      absenden({ eingabe: neu, einzurichten: false });
    },
    // Die erste Zeit gilt gleich für alle Tage, danach ändert man jeden Tag einzeln.
    waehleBeginn: (tag, zeit) => {
      const neu = beginne.some(Boolean) ? beginne.map((z, i) => (i === tag ? zeit : z)) : beginne.map(() => zeit);
      setBeginne(neu);
      speichereBeginne(neu);
      beginnNeu.current = true;
      setAnsicht({ art: 'beginn' });
    },
    adresse: () => {
      setAnsicht(null);
      zuhauseAendern();
    },
    // Liefert einen Hinweis, wenn iOS keine Mitteilungen erlaubt.
    waehleSchultage: async womit => {
      if (womit && !await erlaube()) return AUSGESCHALTET;
      setSchultage(womit);
      speichereSchultage(womit);
      return '';
    },
    hefte: ({ n }) => {
      const liste = oben[stadt.id] ?? [];
      const neu = { ...oben, [stadt.id]: liste.includes(n) ? liste.filter(x => x !== n) : [...liste, n] };
      setOben(neu);
      speichereOben(neu);
    },
  };
  const eigeneSchule = schule && schulenIn(stadt).find(x => alsZiel(x).name === schule.name);
  const eingetragen = beginne.some(Boolean);
  const heute = beginnAm(beginne);
  const frei = eingetragen && schulfrei(stadt.land);
  const zurSchule = ankunft => (istSchule && heute && ankunft ? schulzeit(ankunft, heute, stadt.land) : null);
  const weg = gewaehlterWeg(ergebnis, wegwahl);
  // Die Erinnerung steht immer beim Countdown: oben bei der Empfehlung, in der Sprechblase beim gewählten Weg, sonst in der Karte.
  const erinnerungZu = k => k.zeiten && (
    <Erinnerung zeiten={k.zeiten} erinnerung={k.fahrtId === erinnerung?.id ? erinnerung : null} erinnere={() => erinnere(k)} vergiss={vergissErinnerung} />
  );

  const weitere = letzte.filter(z => z.name !== zuhause?.name && z.name !== schule?.name);
  const zieleZeigen = offen && weitere.length > 0 && !einrichten && (!geaendert || !adresse.trim());
  const erinnerungInKarte = erinnerung && ergebnis?.karten.some(k => k.zeiten && k.fahrtId === erinnerung.id);
  const eintrag = z => <Eintrag key={z.name} name={z.name} tun={() => absenden({ eingabe: z })} />;

  return (
    <View style={s.seite}>
      {/* Die Kopfzeile wächst nur wenig mit der Schriftgröße, sonst rückt der Knopf für den Standort aus dem Bild. */}
      <View style={[s.kopf, { paddingTop: rand.top + 2 }]}>
        <View style={s.markenzeile}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Bus oder laufen? Zur Startseite" hitSlop={4} onPress={zurStartseite}
            style={({ pressed }) => pressed && s.knopfAktiv}
          >
            <Text style={s.marke} maxFontSizeMultiplier={1.1}>Bus oder laufen?</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Stadt wechseln, gewählt: ${stadt.name}`}
            onPress={() => setAnsicht({ art: 'staedte' })}
            style={({ pressed }) => [s.stadt, pressed && s.knopfAktiv]}
          >
            <Text style={s.ort} maxFontSizeMultiplier={1.1}>{stadt.name} ▾</Text>
          </Pressable>
        </View>
        {!einrichten && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Standort aktualisieren${ergebnis?.ort ? `, zuletzt ${ergebnis.ort}` : ''}`}
            onPress={() => absenden({ eingabe: ziel, einzurichten: false })}
            style={({ pressed }) => [s.neu, pressed && s.knopfAktiv]}
          >
            {ergebnis?.ort && <Text style={s.standort} numberOfLines={2} maxFontSizeMultiplier={1.1}>📍 {trennbar(ergebnis.ort)}</Text>}
            <Text style={s.neuText} maxFontSizeMultiplier={1.1}>↻</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scroll}
        style={s.flex}
        contentContainerStyle={s.rolle}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View style={s.inhalt}>
          {feldDa && (
            <View>
              <View style={s.feldkopf}>
                <Text style={s.label}>{einrichten ? `Deine Adresse zu Hause in ${stadt.name}` : 'Anderes Ziel'}</Text>
                {anders && (
                  <Pressable accessibilityRole="button" onPress={zurStartseite} hitSlop={8}><Text style={s.aendernText}>Abbrechen</Text></Pressable>
                )}
              </View>
              <Adressfeld
                ref={feld}
                autoFocus={fokus.current}
                value={adresse}
                onChangeText={text => {
                  setGewaehlt(null);
                  setAdresse(text);
                }}
                onFocus={betreten}
                onBlur={verlassen}
                onSubmitEditing={() => absenden()}
                accessibilityLabel={einrichten ? 'Deine Adresse zu Hause' : 'Anderes Ziel'}
                returnKeyType="go"
              />
              {zieleZeigen && (
                <View style={s.liste}>
                  <View style={s.listenKopf}>
                    <Text style={s.listenText}>Letzte Ziele</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Letzte Ziele löschen" onPress={() => merke([])} style={s.vergessen}>
                      <Text style={[s.listenText, s.link]}>Löschen</Text>
                    </Pressable>
                  </View>
                  {weitere.map(eintrag)}
                </View>
              )}
              {offen && !zieleZeigen && vorschlaege.length > 0 && <View style={s.liste}>{vorschlaege.map(eintrag)}</View>}
              {einrichten && (
                <>
                  <Nebenknopf text="📍 Ich bin gerade zu Hause" tun={hierZuhause} style={s.hier} />
                  <Text style={s.hinweis}>
                    Die Adresse wird nur auf diesem iPhone gespeichert. Zum Berechnen geht sie an den Fahrplandienst Transitous.
                  </Text>
                </>
              )}
            </View>
          )}

          {(einrichten || geaendert || !ergebnis) && (
            <Pressable accessibilityRole="button" onPress={() => absenden()} style={({ pressed }) => [s.knopf, pressed && s.knopfAktiv]}>
              <Text style={s.knopfText} maxFontSizeMultiplier={GROSS}>{einrichten ? 'Adresse speichern' : 'Verbindung prüfen'}</Text>
            </Pressable>
          )}

          {stoerung && (
            <View style={s.stoerung}>
              <Text style={s.stoerungText} accessibilityLiveRegion="polite">{hinweis(stadt, stoerung.art, stoerung.ziel)}</Text>
              {stoerung.ziel && (
                <Pressable accessibilityRole="link" onPress={() => Linking.openURL(route(stoerung.ziel.pos, 'transit'))} style={s.stoerungLink}>
                  <Text style={[s.stoerungText, s.unterstrichen]}>Route in Google Maps öffnen</Text>
                </Pressable>
              )}
            </View>
          )}

          {status !== '' && <Text style={s.status} accessibilityLiveRegion="polite">{status}</Text>}

          {ergebnis && (
            <Antwort
              {...ergebnis} ziel={istZuhause ? 'Nach Hause' : `Ziel: ${ziel.schule ? schulname(ziel) : ziel.name}`}
              puffer={zurSchule(ergebnis.ankunft)} zuSpaet={k => zurSchule(k.ankunft)?.art === 'spaet'}
              weg={weg} waehle={art => setWegwahl({ ziel: ergebnis.ziel, art })} text={weg && nachricht(ergebnis, ziel, zuhause, weg.art)}
              erinnerungZu={erinnerungZu} erinnereAnSchultagen={zuhause && !schultage ? () => setAnsicht({ art: 'beginn' }) : null}
            />
          )}

          {/* Unter jedem Knopf steht der Link, der zu ihm gehört. */}
          <View>
            <View style={s.ziele}>
              {!einrichten && <Ziel name={zuhause ? 'Nach Hause' : 'Zuhause eingeben'} symbol="🏠" gewaehlt={istZuhause} gehe={() => gehe('zuhause')} />}
              <Ziel
                name={schule ? schulname(schule) : 'Schule auswählen'} symbol={schule ? null : '🏫'} logo={LOGOS[eigeneSchule?.l]}
                gewaehlt={istSchule} gehe={() => gehe('schule')}
              />
            </View>
            <View style={s.ziele}>
              {!einrichten && <View style={s.flex}>{zuhause && <Ziellink text="Zuhause ändern" tun={zuhauseAendern} />}</View>}
              <View style={s.flex}>{schule && <Ziellink text="Schule ändern" tun={() => setAnsicht({ art: 'schulen' })} />}</View>
            </View>
            {!einrichten && (
              <Pressable
                accessibilityRole="button" accessibilityState={{ selected: !istZuhause && !istSchule }} onPress={anderesZiel}
                style={({ pressed }) => [s.zielkasten, s.anderes, !zuhause && !schule && s.anderesOben, !istZuhause && !istSchule && s.gold, pressed && s.eintragAktiv]}
              >
                <Text style={s.zielname}>Anderes Ziel <Text style={s.beispiel}>z. B. Sportverein</Text></Text>
              </Pressable>
            )}
          </View>

          {erinnerung && !erinnerungInKarte && (
            <View style={s.erinnerung}>
              <Text style={[s.text, s.flex]}>🔔 Erinnerung um {uhr(erinnerung.um)} Uhr: {erinnerung.fahrt}</Text>
              <ErinnerungAus tun={vergissErinnerung} />
            </View>
          )}

          {ergebnis && !ergebnis.da && (
            <View style={s.karten}>
              {ergebnis.karten.map(k => (
                <Karte key={k.art} {...k} veraltet={ergebnis.veraltet} erinnerung={k.empfohlen || k === weg ? null : erinnerungZu(k)} />
              ))}
            </View>
          )}
          {ergebnis && (
            <Text style={s.stand}>
              Stand {ergebnis.stand}, {ergebnis.veraltet ? 'nicht aktuell' : 'aktualisiert sich automatisch'}
            </Text>
          )}

          {!einrichten && (
            <View>
              <Text style={s.text}>{zeichen('🚲')} Fahrrad</Text>
              <View style={[s.radwahl, gross && s.untereinander]}>
                {[['nein', 'Nein'], ['dabei', 'Dabei'], ...(stadt.leihrad ? [['leihrad', 'Leihrad']] : [])].map(([wahl, name]) => (
                  <Pressable
                    key={wahl} accessibilityRole="button" accessibilityLabel={`Fahrrad: ${name}`} accessibilityHint={RADTEXT[wahl](stadt.leihrad?.name)}
                    accessibilityState={{ selected: wahl === radwahl }} onPress={() => waehleRad(wahl)}
                    style={({ pressed }) => [s.radfeld, wahl === radwahl && s.radfeldAn, gross && s.radfeldGross, pressed && s.eintragAktiv]}
                  >
                    <View style={[s.punkt, wahl === radwahl && s.punktAn]} />
                    <Text style={s.text} numberOfLines={1} adjustsFontSizeToFit>{name}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={s.listenText}>{RADTEXT[radwahl](stadt.leihrad?.name)}</Text>
            </View>
          )}
          {istSchule && (
            <Pressable accessibilityRole="button" onPress={() => setAnsicht({ art: 'beginn' })} style={[s.radzeile, gross && s.untereinander]}>
              <View style={!gross && s.flex}>
                <Text style={s.text}>⏰ Schulbeginn</Text>
                {frei && <Text style={s.listenText}>Heute ist schulfrei</Text>}
                {schultagsplan.naechste && <Text style={s.listenText}>🔔 Nächste Erinnerung: {tagUndZeit(schultagsplan.naechste, 'short', 'numeric')}</Text>}
                {schultagsplan.fehler !== '' && <Text style={s.listenText}>🔕 {schultagsplan.fehler}</Text>}
              </View>
              <Text style={[s.text, s.link]}>
                {!eingetragen ? 'Eintragen' : beginne.every(z => z === beginne[0]) ? `${beginne[0]} Uhr` : heute && !frei ? `Heute ${heute} Uhr` : 'Je Wochentag'}
              </Text>
            </Pressable>
          )}

          {einrichten && ziel && (
            <Pressable accessibilityRole="button" onPress={aendernAbbrechen} style={s.aendern}>
              <Text style={s.aendernText}>Abbrechen</Text>
            </Pressable>
          )}
        </View>
        <Fuss unten={rand.bottom} ueber={() => setAnsicht({ art: 'ueber' })} />
      </ScrollView>

      <Auswahl
        ansicht={ansicht} setAnsicht={setAnsicht} stadt={stadt} oben={oben[stadt.id] ?? []} eigene={eigeneSchule} beginne={beginne}
        schultage={{ womit: schultage, zuhause, naechste: schultagsplan.naechste && tagUndZeit(schultagsplan.naechste, 'long', 'long'), fehler: schultagsplan.fehler }}
        protokoll={protokoll} rand={rand} aktionen={aktionen}
      />

      {laedt && (
        <View style={s.schleier} accessibilityViewIsModal>
          <View style={s.softbox}>
            <ActivityIndicator size="large" color={NAVY} />
            <Text style={s.schritt} accessibilityLiveRegion="polite">{schritt}</Text>
            <Pressable accessibilityRole="button" onPress={abbrechen} style={s.abbrechen}>
              <Text style={s.aendernText}>Abbrechen</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const oeffne = url => () => Linking.openURL(url).catch(() => {});
const feedback = () => {
  const betreff = `Feedback zu Bus oder laufen? (iPhone-App ${version})`;
  Linking.openURL(`mailto:${encodeURIComponent(POST)}?subject=${encodeURIComponent(betreff)}`)
    .catch(() => Alert.alert('Keine Mail-App gefunden', `Schreib gern an ${POST}.`));
};
function Fuss({ unten, ueber }) {
  const zeilen = [
    [['Hilfe', oeffne(`${SEITE}/hilfe.html`)], ['Feedback', feedback], ['Über die App', ueber]],
    [['Instagram', oeffne('https://www.instagram.com/busoderlaufen/')], ['Impressum', oeffne(`${SEITE}/impressum.html`)], ['Datenschutz', oeffne(`${SEITE}/datenschutz.html`)]],
  ];
  return (
    <View style={[s.fuss, { paddingBottom: unten + 12 }]}>
      <Text style={s.fussText}>
        Daten: <Link url="https://transitous.org/sources/">Transitous</Link>
        {' · '}<Link url="https://www.openstreetmap.org/copyright">© OpenStreetMap</Link>
        {' · '}<Link url="https://open-meteo.com/">Open-Meteo</Link>
        {' · '}<Link url="https://www.nextbike.de/">nextbike</Link>
      </Text>
      <Text style={[s.fussText, s.fussHinweis]}>Nicht kommerziell, kostenlos und ohne Werbung</Text>
      {zeilen.map(zeile => (
        <View key={zeile[0][0]} style={s.recht}>
          {zeile.map(([name, tun]) => (
            <Pressable key={name} accessibilityRole={tun === ueber ? 'button' : 'link'} hitSlop={{ top: 3, bottom: 3 }} onPress={tun} style={s.rechtLink}>
              <Text style={s.rechtText}>{name}</Text>
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  );
}

function Link({ url, children }) {
  return <Text style={s.link} accessibilityRole="link" onPress={() => Linking.openURL(url)}>{children}</Text>;
}

// Kasten für Zuhause oder Schule: Tipp darauf rechnet sofort
function Ziel({ name, symbol, logo, gewaehlt, gehe }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: gewaehlt }} onPress={gehe}
      style={({ pressed }) => [s.zielkasten, gewaehlt && s.gold, pressed && s.eintragAktiv]}
    >
      {logo ? <Image source={logo} style={s.schulLogo} resizeMode="contain" /> : (
        <>
          {symbol && <Text style={s.schulSymbol} maxFontSizeMultiplier={1.3}>{symbol}</Text>}
          <Text style={s.zielname} maxFontSizeMultiplier={GROSS} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.75}>{name}</Text>
        </>
      )}
    </Pressable>
  );
}
const Ziellink = ({ text, tun }) => (
  <Pressable accessibilityRole="button" onPress={tun} style={s.ziellink}>
    <Text style={[s.listenText, s.link]}>{text}</Text>
  </Pressable>
);
const ErinnerungAus = ({ tun }) => (
  <Pressable accessibilityRole="button" accessibilityLabel="Erinnerung ausschalten" onPress={tun} style={s.vergessen}>
    <Text style={[s.text, s.link]}>Aus</Text>
  </Pressable>
);

// Das Wichtigste zuerst: Empfehlung, Countdown, dann alle Wege mit Ankunftszeit untereinander und der gewählte Weg als fertiger Text
function Antwort({ ziel, titel, grund, karten, da, veraltet, puffer, zuSpaet, spaetestens, weg, waehle, text, erinnerungZu, erinnereAnSchultagen }) {
  const empfohlen = karten.find(k => k.empfohlen);
  return (
    <View>
      <Text style={s.klein}>{ziel}</Text>
      <Text style={s.titel} maxFontSizeMultiplier={GROSS} accessibilityRole="header">{titel}</Text>
      <Text style={s.text}>{grund}</Text>
      {puffer?.titel ? (
        <View style={s.warnung} accessible accessibilityRole="alert" accessibilityLabel={`Achtung: ${puffer.titel}. ${puffer.text}`}>
          <Text style={[s.stoerungText, s.fett]}>⚠️ {puffer.titel}</Text>
          <Text style={s.stoerungText}>{puffer.text}</Text>
        </View>
      ) : puffer && <Text style={[s.live, s[puffer.art]]}>{puffer.text}</Text>}
      {spaetestens && <Plan {...spaetestens} erinnere={erinnereAnSchultagen} />}
      {/* Der Countdown oben gehört zur Empfehlung und bleibt beim Umwählen stehen, damit nichts springt. */}
      {empfohlen?.zeiten && <Countdown zeiten={empfohlen.zeiten} weg={weg && weg !== empfohlen ? empfohlen.kurz : null} />}
      {empfohlen && erinnerungZu(empfohlen)}
      {!da && weg && <Text style={s.wahlfrage} accessibilityRole="header">Welchen Weg nimmst du?</Text>}
      {!da && (
        <View style={[s.vergleich, !weg && s.vergleichOhneFrage]}>
          {karten.map(k => ( // schon sortiert: Empfehlung zuerst, dann nach Ankunft
            <Weg key={k.art} {...k} an={k === weg} waehle={weg && k.ankunft ? () => waehle(k.art) : null} spaet={zuSpaet(k)} veraltet={veraltet} />
          ))}
        </View>
      )}
      {!da && weg && <Blase weg={weg} text={text} erinnerungZu={erinnerungZu} />}
    </View>
  );
}

// Eine Zeile je Weg, wählbar wie ein Auswahlfeld. Ohne Ankunftszeit oder mit alten Zeiten gibt es nichts zu wählen.
function Weg({ symbol, kurz, eta, info, empfohlen, an, waehle, spaet, veraltet }) {
  const zeichen = useZeichen();
  const gross = useSehrGross();
  return (
    <Pressable
      accessible accessibilityRole={waehle ? 'button' : 'text'} accessibilityState={waehle ? { selected: an } : undefined} disabled={!waehle} onPress={waehle}
      accessibilityLabel={`${kurz}: ${eta === '–' ? info : `Ankunft ${eta}`}${empfohlen ? ', Empfehlung' : ''}${spaet ? ', zu spät zur Schule' : ''}`}
      style={({ pressed }) => [s.weg, empfohlen && s.gold, an && s.an, pressed && s.eintragAktiv]}
    >
      <View style={[s.wegname, gross && s.wegnameGross]}>
        {waehle && <View style={[s.punkt, an && s.punktAn]} />}
        <Text style={[s.klein, s.schrumpft]}>{zeichen(symbol)} {kurz}</Text>
        {waehle && empfohlen && <Text style={s.empfehlung} maxFontSizeMultiplier={GROSS}>Empfehlung</Text>}
        {spaet && <Text style={s.zuSpaet} maxFontSizeMultiplier={GROSS}>Zu spät</Text>}
      </View>
      <Text style={[s.eta, veraltet && s.alt]}>{eta}</Text>
    </Pressable>
  );
}

// Die Sprechblase zeigt wörtlich, was rausgeht. Verschickt wird der Text erst in WhatsApp. Dort wählt man auch, wer ihn bekommt.
function Blase({ weg, text, erinnerungZu }) {
  return (
    <View style={s.blase}>
      <View style={s.spitze} />
      {/* in der Blase, damit oben beim Umwählen nichts springt */}
      {weg.zeiten && !weg.empfohlen && <View style={s.blasenzeit}><Countdown zeiten={weg.zeiten} />{erinnerungZu(weg)}</View>}
      <Text style={s.vorschau}>„{text}“</Text>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${weg.kurz} per WhatsApp senden`} accessibilityHint="Öffnet WhatsApp mit einem fertigen Text"
        onPress={oeffne(whatsapp(text))} style={({ pressed }) => [s.bescheid, pressed && s.eintragAktiv]}
      >
        <Text style={s.bescheidSymbol}>💬</Text>
        <Text style={s.bescheidText}>{weg.kurz} per WhatsApp senden</Text>
      </Pressable>
    </View>
  );
}

// Wann man spätestens losmuss, damit es bis zum Schulbeginn reicht: je Weg eine Spalte, bei sehr großer Schrift untereinander
function Plan({ titel, text, wege, erinnere }) {
  const zeichen = useZeichen();
  const gross = useSehrGross();
  return (
    <View style={s.plan}>
      <Text style={s.plantitel} accessibilityRole="header">⏰ {titel}</Text>
      <Text style={s.plantext}>{text}</Text>
      <View style={[s.planwege, gross && s.untereinander]}>
        {wege.map(w => (
          <View key={w.name} style={[s.planweg, gross && s.planwegGross]} accessible accessibilityLabel={`${w.name}: ${w.los} Uhr${w.zusatz ? `, ${w.zusatz}` : ''}`}>
            <Text style={s.planname}>{zeichen(w.symbol)} {w.name}</Text>
            <Text style={s.planzeit}>{w.los}</Text>
            {w.zusatz && <Text style={s.planzusatz}>{w.zusatz}</Text>}
          </View>
        ))}
      </View>
      {erinnere && (
        <Pressable accessibilityRole="button" onPress={erinnere} style={s.erinnerungZeile}>
          <Text style={s.mapsText}>🔔 An jedem Schultag erinnern</Text>
        </Pressable>
      )}
    </View>
  );
}

function useSekunde() {
  const [jetzt, setJetzt] = useState(Date.now);
  useEffect(() => {
    const takt = setInterval(() => setJetzt(Date.now()), 1000);
    return () => clearInterval(takt);
  }, []);
  return jetzt;
}
// weg nennt die Empfehlung, wenn man einen anderen Weg gewählt hat
function Countdown({ zeiten, weg }) {
  const stand = countdown(zeiten, useSekunde());
  return (
    <View style={s.zeit}>
      <Text style={[s.zeitWas, s.schrumpft]} maxFontSizeMultiplier={GROSS}>{weg ? `${weg}: ` : ''}{stand ? stand.was : 'Abgefahren'}</Text>
      <Text style={s.zeitWert} maxFontSizeMultiplier={GROSS}>{stand?.wert}</Text>
    </View>
  );
}
function Erinnerung({ zeiten, erinnerung, erinnere, vergiss }) {
  const jetzt = useSekunde();
  if (erinnerung) {
    return (
      <View style={s.erinnerungZeile}>
        <Text style={[s.klein, s.flex]}>🔔 Erinnerung um {uhr(erinnerung.um)} Uhr</Text>
        <ErinnerungAus tun={vergiss} />
      </View>
    );
  }
  return jetzt < zeiten.losgehen && (
    <Pressable accessibilityRole="button" accessibilityHint="Mit Mitteilung und Countdown auf dem Sperrbildschirm" onPress={erinnere} style={s.erinnerungZeile}>
      <Text style={s.mapsText}>🔔 Ans Losgehen erinnern</Text>
    </Pressable>
  );
}

// Eingeklappt bleibt alles Wichtige sichtbar: Verspätung, Regen und Erinnerung. Ein Tipp zeigt den genauen Weg.
// Ob die Karte offen ist, steht im accessibilityValue: Über accessibilityState würde VoiceOver das englische „expanded“ vorlesen.
// erinnerung fehlt, wenn sie samt Countdown schon oben oder in der Sprechblase steht.
function Karte({ veraltet, symbol, titel, linien, info, empfohlen, zeilen, live, zeiten, naechste, hinweis: dazu, leihen, maps, wetter, erinnerung }) {
  const [auf, setAuf] = useState(false);
  const zeichen = useZeichen();
  const mehr = zeilen.length > 0 || Boolean(maps);
  return (
    <View style={[s.karte, empfohlen && s.karteEmpfohlen]}>
      <Pressable
        accessibilityRole={mehr ? 'button' : undefined} accessibilityValue={mehr ? { text: auf ? 'aufgeklappt' : 'zugeklappt' } : undefined} disabled={!mehr}
        onPress={() => setAuf(!auf)} style={s.karteKopf}
      >
        <View style={s.flex}>
          <Text style={s.karteTitel}><Text style={s.symbol}>{zeichen(symbol)}</Text> {linien ?? titel}</Text>
          <Text style={s.klein}>{zeiten ? `Abfahrt ${uhr(zeiten.abfahrt)}, ${info}` : info}</Text>
          {wetter && !wetter.symbol && <Text style={s.klein}>{wetter.text}</Text>}
          {live && <Text style={[s.live, s[live.art]]}>{live.text}</Text>}
        </View>
        {mehr && <Text style={s.pfeil} maxFontSizeMultiplier={GROSS} accessibilityElementsHidden>{auf ? '▴' : '▾'}</Text>}
      </Pressable>
      {wetter?.symbol && (
        <View style={[s.wetterkasten, s[wetter.art]]} accessible accessibilityLabel={wetter.text}>
          <Text style={s.wettersymbol}>{wetter.symbol}</Text>
          <Text style={[s.klein, s.flex, s.fett, s[`${wetter.art}Text`]]}>{wetter.text}</Text>
        </View>
      )}
      {erinnerung}
      {auf && (
        <View style={s.zeilen}>
          {erinnerung && <Countdown zeiten={zeiten} />}
          {zeilen.map(([was, wert]) => (
            <View key={was} style={[s.zeile, veraltet && s.alt]}>
              <Text style={[s.klein, s.flex]}>{was}</Text>
              <Text style={s.wert}>{wert}</Text>
            </View>
          ))}
          {[naechste, dazu].map(text => text && <Text key={text} style={s.klein}>{text}</Text>)}
          {(leihen || maps) && (
            <View style={s.maps}>
              {[leihen, maps].map(link => link && (
                <Pressable key={link.url} accessibilityRole="link" onPress={oeffne(link.url)} style={s.mapsZeile}>
                  <Text style={s.mapsText}>{link.text}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const schmal = { fontFamily: 'Oswald_500Medium', color: NAVY };

const s = StyleSheet.create({
  flex: { flex: 1 },
  seite: { flex: 1, backgroundColor: GRAU },
  kopf: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: KARTE, paddingHorizontal: 20, paddingBottom: 4, zIndex: 1,
    shadowColor: '#000040', shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
  },
  marke: { ...schmal, flexShrink: 0, fontSize: 24, lineHeight: 36 },
  markenzeile: { flexShrink: 0, flexDirection: 'row', alignItems: 'center' },
  stadt: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  ort: { ...schmal, fontSize: 17, lineHeight: 26, textDecorationLine: 'underline' },
  alt: { opacity: 0.5 },
  stoerung: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, borderLeftWidth: 5, borderLeftColor: ROT, backgroundColor: ROT_HELL },
  warnung: { marginTop: 10, paddingHorizontal: 14, paddingVertical: 10, borderLeftWidth: 5, borderLeftColor: ROT, backgroundColor: ROT_HELL },
  zuSpaet: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: ROT },
  stoerungText: { fontSize: 15, lineHeight: 21, color: ROT_TEXT },
  stoerungLink: { minHeight: 44, justifyContent: 'center' },
  unterstrichen: { textDecorationLine: 'underline' },
  neu: { flexShrink: 1, flexDirection: 'row', gap: 8, minWidth: 44, height: 44, marginLeft: 14, marginRight: -2, alignItems: 'center', justifyContent: 'flex-end' },
  standort: { flexShrink: 1, fontSize: 12, lineHeight: 15, color: TEXT, textAlign: 'right' },
  neuText: { fontSize: 28, lineHeight: 34, color: NAVY },
  rolle: { flexGrow: 1 },
  inhalt: { flexGrow: 1, padding: 20, gap: 18 },
  karten: { gap: 10 },
  titel: { ...schmal, fontSize: 36, lineHeight: 50 },
  text: { fontSize: 16, lineHeight: 23, color: TEXT },
  wetterkasten: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, paddingHorizontal: 12, paddingVertical: 8 },
  wettersymbol: { fontSize: 24, lineHeight: 30 },
  fett: { fontWeight: '700' },
  nass: { backgroundColor: BLAU_HELL },
  nassText: { color: BLAU },
  bald: { backgroundColor: GELB_HELL },
  baldText: { color: GELB },
  symbol: { fontFamily: undefined, fontSize: 22 },
  liste: { backgroundColor: KARTE, borderWidth: 1, borderTopWidth: 0, borderColor: RAHMEN },
  listenKopf: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 36, paddingHorizontal: 14,
    backgroundColor: STREIFEN, borderTopWidth: 1, borderTopColor: LINIE,
  },
  listenText: { fontSize: 13, color: TEXT },
  vergessen: { minHeight: 44, paddingLeft: 14, justifyContent: 'center' },
  eintragAktiv: { backgroundColor: GOLD_HELL },
  radwahl: { flexDirection: 'row', gap: 8, marginVertical: 6 },
  radfeld: {
    flex: 1, flexDirection: 'row', gap: 6, minHeight: 48, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: LINIE, backgroundColor: KARTE,
  },
  radfeldAn: { borderWidth: 3, borderColor: NAVY, paddingHorizontal: 4 },
  radfeldGross: { flex: 0, justifyContent: 'flex-start', paddingHorizontal: 12 },
  untereinander: { flexDirection: 'column', alignItems: 'stretch' },
  radzeile: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginVertical: -6 },
  schleier: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: SCHLEIER,
  },
  softbox: { width: 300, maxWidth: '88%', paddingTop: 26, paddingHorizontal: 22, paddingBottom: 12, alignItems: 'center', backgroundColor: KARTE, borderBottomWidth: 5, borderBottomColor: GOLD },
  schritt: { marginTop: 16, marginBottom: 6, fontSize: 16, lineHeight: 23, color: TEXT, textAlign: 'center' },
  abbrechen: { minHeight: 44, paddingHorizontal: 20, justifyContent: 'center' },
  status: { fontSize: 16, lineHeight: 23, color: TEXT, textAlign: 'center' },
  klein: { fontSize: 15, lineHeight: 21, color: TEXT },
  karte: { backgroundColor: KARTE, paddingVertical: 12, paddingHorizontal: 16, borderLeftWidth: 5, borderLeftColor: KARTE },
  karteEmpfohlen: { borderLeftColor: GOLD },
  karteKopf: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pfeil: { width: 24, fontSize: 22, lineHeight: 28, color: NAVY, textAlign: 'center' },
  karteTitel: { ...schmal, fontSize: 21, lineHeight: 31 },
  eta: { ...schmal, marginLeft: 'auto', fontSize: 26, lineHeight: 36, fontVariant: ['tabular-nums'] },
  live: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 9, paddingVertical: 3, fontSize: 14, fontWeight: '700' },
  gut: { backgroundColor: GRUEN_HELL, color: GRUEN },
  spaet: { backgroundColor: ROT_HELL, color: ROT },
  knapp: { backgroundColor: GELB_HELL, color: GELB },
  offen: { backgroundColor: GRAU, color: TEXT, fontWeight: '400' },
  zeit: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12,
    marginTop: 12, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: KNOPF,
  },
  zeitWas: { ...schmal, color: '#fff', fontSize: 20, lineHeight: 30 },
  zeitWert: { ...schmal, color: '#fff', fontSize: 28, lineHeight: 40, fontVariant: ['tabular-nums'] },
  maps: { marginBottom: -8 },
  mapsZeile: { minHeight: 44, justifyContent: 'center' },
  mapsText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
  schrumpft: { flexShrink: 1 },
  untereinander: { flexDirection: 'column' },
  // Spätestens losgehen
  plan: { marginTop: 12, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, borderWidth: 1, borderColor: GOLD, backgroundColor: KARTE },
  plantitel: { ...schmal, fontSize: 20, lineHeight: 28 },
  plantext: { marginTop: 2, marginBottom: 8, fontSize: 14, lineHeight: 20, color: TEXT },
  planwege: { flexDirection: 'row', gap: 8 },
  planweg: { flex: 1, alignItems: 'center', paddingHorizontal: 4, paddingVertical: 6, backgroundColor: GRAU },
  planwegGross: { flex: 0 },
  planname: { fontSize: 13, lineHeight: 18, color: TEXT, textAlign: 'center' },
  planzeit: { ...schmal, fontSize: 26, lineHeight: 34, fontVariant: ['tabular-nums'] },
  planzusatz: { fontSize: 12, lineHeight: 16, color: TEXT, textAlign: 'center' },
  // Die Wege stehen untereinander wie eine Auswahlliste, die Ankunftszeiten rechts in einer Linie.
  wahlfrage: { ...schmal, marginTop: 14, marginBottom: 6, fontSize: 18, lineHeight: 26 },
  vergleich: { gap: 8 },
  vergleichOhneFrage: { marginTop: 12 },
  weg: {
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 10, minHeight: 50, paddingHorizontal: 11, paddingVertical: 6,
    borderWidth: 1, borderColor: LINIE, backgroundColor: KARTE,
  },
  gold: { backgroundColor: GOLD_HELL, borderColor: GOLD },
  an: { borderWidth: 3, borderColor: NAVY, paddingHorizontal: 9, paddingVertical: 4 }, // Innenabstand gleicht den dickeren Rand aus
  wegname: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
  wegnameGross: { flexShrink: 0, width: '100%' },
  punkt: { width: 16, height: 16, borderWidth: 2, borderColor: RAHMEN, borderRadius: 8, backgroundColor: KARTE },
  punktAn: { borderWidth: 5, borderColor: NAVY },
  empfehlung: { paddingHorizontal: 6, paddingVertical: 1, fontSize: 12, lineHeight: 17, fontWeight: '700', color: GELB, backgroundColor: MARKE },
  blase: { marginTop: 14, padding: 12, borderWidth: 1, borderColor: RAHMEN, borderRadius: 14, backgroundColor: KARTE },
  spitze: {
    position: 'absolute', top: -8, left: 20, width: 14, height: 14, borderLeftWidth: 1, borderTopWidth: 1, borderColor: RAHMEN, backgroundColor: KARTE,
    transform: [{ rotate: '45deg' }],
  },
  blasenzeit: { marginTop: -12, marginBottom: 12 },
  vorschau: { marginBottom: 10, fontSize: 15, lineHeight: 21, color: NAVY },
  bescheid: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: RAHMEN, backgroundColor: KARTE,
  },
  bescheidSymbol: { fontSize: 20, lineHeight: 25 },
  bescheidText: { flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: '700', color: NAVY, textAlign: 'center' },
  stand: { marginTop: -8, fontSize: 13, color: TEXT, textAlign: 'center' },
  zeilen: { marginTop: 12, paddingTop: 12, gap: 6, borderTopWidth: 1, borderTopColor: LINIE },
  zeile: { flexDirection: 'row', gap: 16 },
  wert: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: NAVY, fontVariant: ['tabular-nums'] },
  label: { ...schmal, fontSize: 18, lineHeight: 26, marginBottom: 4 },
  feldkopf: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hier: { marginTop: 10 },
  ziele: { flexDirection: 'row', gap: 10 },
  ziellink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  zielkasten: {
    flex: 1, flexDirection: 'row', gap: 8, minHeight: 62, paddingHorizontal: 10, paddingVertical: 8, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: RAHMEN, backgroundColor: KARTE,
  },
  anderes: { flex: 0, minHeight: 46 },
  anderesOben: { marginTop: 10 }, // ohne Links darüber
  beispiel: { fontSize: 13, fontWeight: '400', color: TEXT },
  zielname: { flexShrink: 1, fontSize: 15, lineHeight: 19, fontWeight: '700', color: NAVY, textAlign: 'center' },
  schulSymbol: { fontSize: 21, lineHeight: 26 },
  erinnerung: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: GOLD_HELL },
  erinnerungZeile: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginBottom: -6 },
  schulLogo: { width: 68, height: 46, backgroundColor: LOGOGRUND },
  hinweis: { marginTop: 6, fontSize: 14, lineHeight: 20, color: TEXT },
  aendern: { minHeight: 44, marginVertical: -8, alignItems: 'center', justifyContent: 'center' },
  aendernText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
  knopf: { minHeight: 72, alignItems: 'center', justifyContent: 'center', backgroundColor: KNOPF, borderBottomWidth: 5, borderBottomColor: GOLD },
  knopfAktiv: { opacity: 0.7 },
  knopfText: { ...schmal, color: '#fff', fontSize: 22, lineHeight: 32, letterSpacing: 0.9, textTransform: 'uppercase' },
  fuss: { backgroundColor: KARTE, paddingTop: 12, paddingHorizontal: 20 },
  fussHinweis: { marginTop: 4 },
  recht: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12 },
  rechtLink: { minHeight: 38, paddingHorizontal: 6, justifyContent: 'center' },
  rechtText: { fontSize: 14, color: NAVY, textDecorationLine: 'underline' },
  fussText: { fontSize: 12, color: TEXT, textAlign: 'center' },
  link: { color: NAVY, textDecorationLine: 'underline' },
});
