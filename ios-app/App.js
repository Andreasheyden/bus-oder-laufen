import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, Image, Keyboard, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, useWindowDimensions, View,
} from 'react-native';
import { Oswald_500Medium, useFonts } from '@expo-google-fonts/oswald';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { version } from './package.json';
import Auswahl, { schulenIn } from './src/Auswahl';
import { Adressfeld, Eintrag, Nebenknopf, useVorschlaege } from './src/Bausteine';
import Einfuehrung from './src/Einfuehrung';
import { loescheErinnerung, offeneErinnerung, stelleErinnerung } from './src/erinnerung';
import {
  adresseHier, alsVeraltet, alsZiel, bestimmeZiel, countdown, hinweis, merkeZiel, nachricht, naechsterVersuch, protokolliere, PRUEFE_ADRESSE,
  route, schulfrei, schulname, schulzeit, stadtMit, uhr, vergleiche, vorschlag, whatsapp,
} from './src/logik';
import { LOGOS } from './src/logos';
import {
  ladeBeginn, ladeGesehen, ladeLetzte, ladeOben, ladeProtokoll, ladeRad, ladeStadt, ladeZiele, loescheZiel, speichereBeginn,
  speichereGesehen, speichereLetzte, speichereOben, speichereProtokoll, speichereRad, speichereSchule, speichereStadt, speichereZiel,
} from './src/speicher';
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
    const [{ zuhause, schule }, letzte, rad, oben, protokoll, beginn] = await Promise.all([
      ladeZiele(stadt), ladeLetzte(stadt.id), ladeRad(), ladeOben(), ladeProtokoll(), ladeBeginn(),
    ]);
    setDaten(alt => ({ zuhause, schule, letzte, rad, oben, protokoll, beginn, stadt, nr: (alt?.nr ?? 0) + 1 }));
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
      <StatusBar style="dark" />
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

function Startseite({ anfang, oeffne, starteEinfuehrung, verweis }) {
  const { stadt } = anfang;
  const anfangsZiel = anfang.zuhause ?? anfang.schule;
  const rand = useSafeAreaInsets();
  const scroll = useRef(null);
  const feld = useRef(null);
  const zuTimer = useRef(null);
  const [zuhause, setZuhause] = useState(anfang.zuhause);
  const [schule, setSchule] = useState(anfang.schule);
  const [beginn, setBeginn] = useState(anfang.beginn); // Schulbeginn wie '8:00' oder null
  const [ziel, setZiel] = useState(anfangsZiel); // womit gerade gerechnet wird
  const [letzte, setLetzte] = useState(anfang.letzte);
  const [rad, setRad] = useState(anfang.rad);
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

  // Für Timer und App-Wechsel: immer der aktuelle Stand, ohne neu zu zeichnen.
  const lauf = useRef({ nr: 0, aktiv: false, laedt: false, letzter: 0, runden: 0, fehlschlaege: 0, protokoll: anfang.protokoll }).current;
  const aktuell = useRef({});
  aktuell.current = { ergebnis, ziel, rad, einrichten, geaendert: geaendert || anders, zuhause, schule, erinnerung, eigenes: istSchule || istZuhause };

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
      if (neuVorschlagen) setErgebnis(alt => alt && alsVeraltet(alt));
      lauf.aktiv = true;
      lauf.letzter = Date.now();
      lauf.runden += 1;
      let { ziel: wohin } = aktuell.current;
      try {
        const position = await standort();
        if (nr !== lauf.nr) return;
        if (neuVorschlagen) wohin = vorschlag(position, aktuell.current.zuhause, aktuell.current.schule, stadt.land);
        const neu = await vergleiche(position, wohin, aktuell.current.rad, stadt);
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
  const absenden = async ({ eingabe, automatisch = false, mitRad = rad, einzurichten = einrichten } = {}) => {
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
      if (automatisch) neuesZiel = vorschlag(position, zuhause, schule, stadt.land);
      setSchritt('Verbindungen werden verglichen …');
      gesucht = neuesZiel;
      const neu = await vergleiche(position, neuesZiel, mitRad, stadt);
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
  const erinnere = async karte => {
    const neu = { um: karte.zeiten.losgehen, id: karte.fahrtId, fahrt: `${karte.linie} ab ${karte.haltestelle}` };
    try {
      await stelleErinnerung({ ...neu, text: `${karte.linie} fährt um ${uhr(karte.zeiten.abfahrt)} ab ${karte.haltestelle}. Stand ${uhr(Date.now())} Uhr.` });
      setErinnerung(neu);
    } catch (fehler) {
      setStatus(fehler.message);
    }
  };
  const vergissErinnerung = () => {
    loescheErinnerung();
    setErinnerung(null);
  };
  useEffect(() => {
    offeneErinnerung().then(setErinnerung);
  }, []);
  // Verspätet sich die Fahrt, wandert die Erinnerung mit, solange die App offen ist.
  useEffect(() => {
    const karte = erinnerung && ergebnis?.karten.find(k => k.zeiten && k.fahrtId === erinnerung.id);
    if (karte && karte.zeiten.losgehen > Date.now() && Math.abs(karte.zeiten.losgehen - erinnerung.um) >= 1000) erinnere(karte);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ergebnis]);

  // Das Widget zeigt die jeweils letzte Empfehlung. Ist sie veraltet, bleibt es dabei: Nach der Abfahrt verschwindet sie dort von selbst.
  const imWidget = useRef(false);
  useEffect(() => {
    if (ergebnis?.veraltet || (!ergebnis && !imWidget.current)) return;
    zeigeImWidget(ergebnis, istZuhause ? 'Nach Hause' : ziel?.schule ? schulname(ziel) : '');
    imWidget.current = Boolean(ergebnis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ergebnis]);
  useEffect(() => () => zeigeImWidget(null), []); // andere Stadt, gelöschtes Ziel oder Einführung

  const schalteRad = an => {
    setRad(an);
    speichereRad(an);
    if (!geaendert) absenden({ mitRad: an });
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
    waehleBeginn: zeit => {
      setAnsicht(null);
      setBeginn(zeit);
      speichereBeginn(zeit);
    },
    hefte: ({ n }) => {
      const liste = oben[stadt.id] ?? [];
      const neu = { ...oben, [stadt.id]: liste.includes(n) ? liste.filter(x => x !== n) : [...liste, n] };
      setOben(neu);
      speichereOben(neu);
    },
  };
  const eigeneSchule = schule && schulenIn(stadt).find(x => alsZiel(x).name === schule.name);
  const zurSchule = ankunft => (istSchule && beginn && ankunft ? schulzeit(ankunft, beginn, stadt.land) : null);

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
            {ergebnis?.ort && <Text style={s.standort} numberOfLines={2} maxFontSizeMultiplier={1.1}>📍 {ergebnis.ort}</Text>}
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
              <Text style={s.knopfText}>{einrichten ? 'Adresse speichern' : 'Verbindung prüfen'}</Text>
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
              {...ergebnis} ziel={istZuhause ? 'Nach Hause' : `Ziel: ${ziel.schule ? schulname(ziel) : ziel.name}`} puffer={zurSchule(ergebnis.ankunft)} zuSpaet={k => zurSchule(k.ankunft)?.art === 'spaet'}
              bescheid={nachricht(ergebnis, ziel, zuhause)}
            />
          )}

          <View>
            <View style={s.ziele}>
              {!einrichten && <Ziel name={zuhause ? 'Nach Hause' : 'Zuhause eingeben'} symbol="🏠" gewaehlt={istZuhause} gehe={() => gehe('zuhause')} />}
              <Ziel
                name={schule ? schulname(schule) : 'Schule auswählen'} symbol={schule ? null : '🏫'} logo={LOGOS[eigeneSchule?.l]}
                gewaehlt={istSchule} gehe={() => gehe('schule')}
              />
            </View>
            <View style={s.ziellinks}>
              {!einrichten && zuhause && <Ziellink text="Adresse ändern" tun={zuhauseAendern} />}
              {schule && <Ziellink text="Schule ändern" tun={() => setAnsicht({ art: 'schulen' })} />}
              {!einrichten && <Ziellink text="Anderes Ziel" tun={anderesZiel} />}
            </View>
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
                <Karte
                  key={k.art} {...k} veraltet={ergebnis.veraltet} erinnerung={k.zeiten && k.fahrtId === erinnerung?.id ? erinnerung : null}
                  erinnere={() => erinnere(k)} vergiss={vergissErinnerung}
                />
              ))}
            </View>
          )}
          {ergebnis && (
            <Text style={s.stand}>
              Stand {ergebnis.stand}, {ergebnis.veraltet ? 'nicht aktuell' : 'aktualisiert sich automatisch'}
            </Text>
          )}

          {!einrichten && (
            <View style={s.radzeile}>
              <View style={s.flex}>
                <Text style={s.text}>🚲 Fahrrad dabei</Text>
                <Text style={s.listenText}>Vergleicht auch den Weg mit dem Rad</Text>
              </View>
              <Switch value={rad} onValueChange={schalteRad} trackColor={{ true: NAVY }} accessibilityLabel="Fahrrad dabei" accessibilityHint="Vergleicht auch den Weg mit dem Rad" />
            </View>
          )}
          {istSchule && (
            <Pressable accessibilityRole="button" onPress={() => setAnsicht({ art: 'beginn' })} style={s.radzeile}>
              <View style={s.flex}>
                <Text style={s.text}>⏰ Schulbeginn</Text>
                {beginn && schulfrei(stadt.land) && <Text style={s.listenText}>Heute ist schulfrei</Text>}
              </View>
              <Text style={[s.text, s.link]}>{beginn ? `${beginn} Uhr` : 'Eintragen'}</Text>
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
        ansicht={ansicht} setAnsicht={setAnsicht} stadt={stadt} oben={oben[stadt.id] ?? []} eigene={eigeneSchule} beginn={beginn}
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
    [['Impressum', oeffne(`${SEITE}/impressum.html`)], ['Datenschutz', oeffne(`${SEITE}/datenschutz.html`)]],
  ];
  return (
    <View style={[s.fuss, { paddingBottom: unten + 12 }]}>
      <Text style={s.fussText}>
        Daten: <Link url="https://transitous.org/sources/">Transitous</Link>
        {' · '}<Link url="https://www.openstreetmap.org/copyright">© OpenStreetMap</Link>
        {' · '}<Link url="https://open-meteo.com/">Open-Meteo</Link>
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
          {symbol && <Text style={s.schulSymbol}>{symbol}</Text>}
          <Text style={s.zielname} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.75}>{name}</Text>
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

// Das Wichtigste zuerst: Empfehlung, Countdown und alle Ankunftszeiten nebeneinander
function Antwort({ ziel, titel, grund, karten, da, veraltet, puffer, zuSpaet, bescheid }) {
  const { zeiten } = karten.find(k => k.empfohlen) ?? {};
  const gross = useWindowDimensions().fontScale > 1.5; // bei sehr großer Schrift stehen die Ankunftszeiten untereinander
  return (
    <View>
      <Empfehlung ziel={ziel} titel={titel} grund={grund} bescheid={bescheid} />
      {puffer?.titel ? (
        <View style={s.warnung} accessible accessibilityRole="alert" accessibilityLabel={`Achtung: ${puffer.titel}. ${puffer.text}`}>
          <Text style={[s.stoerungText, s.fett]}>⚠️ {puffer.titel}</Text>
          <Text style={s.stoerungText}>{puffer.text}</Text>
        </View>
      ) : puffer && <Text style={[s.live, s[puffer.art]]}>{puffer.text}</Text>}
      {zeiten && <Countdown zeiten={zeiten} />}
      {!da && (
        <View style={[s.vergleich, gross && s.untereinander]}>
          {karten.map(k => ( // schon sortiert: Empfehlung zuerst, dann nach Ankunft
            <View
              key={k.art} style={[s.feld, gross && s.feldBreit, k.empfohlen && s.gold]} accessible
              accessibilityLabel={`${k.kurz}: ${k.eta === '–' ? k.info : `Ankunft ${k.eta}`}${k.empfohlen ? ', Empfehlung' : ''}${zuSpaet(k) ? ', zu spät zur Schule' : ''}`}
            >
              <Text style={s.klein}>{k.symbol} {k.kurz}</Text>
              <Text style={[s.eta, veraltet && s.alt]} numberOfLines={1} adjustsFontSizeToFit>{k.eta}</Text>
              {zuSpaet(k) && <Text style={s.zuSpaet}>Zu spät</Text>}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

// Der Knopf für WhatsApp steht rechts neben der Empfehlung, solange die Überschrift dort in eine Zeile passt, sonst darunter.
// Verschickt wird der Text erst in WhatsApp, dort wählt man auch, wer ihn bekommt.
function Empfehlung({ ziel, titel, grund, bescheid }) {
  const [daneben, setDaneben] = useState(true);
  const zeile = useRef(null);
  const probe = useRef(null); // unsichtbar: So breit ist die Überschrift in einer Zeile
  useLayoutEffect(() => {
    setDaneben(probe.current.getBoundingClientRect().width + NEBEN + 10 <= zeile.current.getBoundingClientRect().width);
  });
  return (
    <View ref={zeile} style={daneben && s.empfehlung}>
      <Text ref={probe} style={[s.titel, s.probe]} numberOfLines={1} accessible={false} accessibilityElementsHidden>{titel}</Text>
      <View style={daneben && s.flex}>
        <Text style={s.klein}>{ziel}</Text>
        <Text style={s.titel} accessibilityRole="header">{titel}</Text>
        <Text style={s.text}>{grund}</Text>
      </View>
      {bescheid && (
        <Pressable
          accessibilityRole="button" accessibilityLabel="Per WhatsApp Bescheid geben" accessibilityHint="Öffnet WhatsApp mit einem fertigen Text"
          onPress={oeffne(whatsapp(bescheid))} style={({ pressed }) => [s.bescheid, daneben ? s.bescheidNeben : s.bescheidUnten, pressed && s.eintragAktiv]}
        >
          <Text style={s.bescheidSymbol} maxFontSizeMultiplier={1.15}>💬</Text>
          <Text style={s.bescheidText} maxFontSizeMultiplier={daneben ? 1.15 : undefined}>Per WhatsApp Bescheid geben</Text>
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
function Countdown({ zeiten }) {
  const stand = countdown(zeiten, useSekunde());
  return (
    <View style={s.zeit}>
      <Text style={s.zeitWas}>{stand ? stand.was : 'Abgefahren'}</Text>
      <Text style={s.zeitWert}>{stand?.wert}</Text>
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
    <Pressable accessibilityRole="button" onPress={erinnere} style={s.erinnerungZeile}>
      <Text style={s.mapsText}>🔔 Ans Losgehen erinnern</Text>
    </Pressable>
  );
}

// Eingeklappt bleibt alles Wichtige sichtbar: Verspätung, Regen und Erinnerung. Ein Tipp zeigt den genauen Weg.
// Ob die Karte offen ist, steht im accessibilityValue: Über accessibilityState würde VoiceOver das englische „expanded“ vorlesen.
function Karte({ veraltet, symbol, titel, linien, info, empfohlen, zeilen, live, zeiten, naechste, maps, wetter, erinnerung, erinnere, vergiss }) {
  const [auf, setAuf] = useState(false);
  const mehr = zeilen.length > 0 || Boolean(maps);
  return (
    <View style={[s.karte, empfohlen && s.karteEmpfohlen]}>
      <Pressable
        accessibilityRole={mehr ? 'button' : undefined} accessibilityValue={mehr ? { text: auf ? 'aufgeklappt' : 'zugeklappt' } : undefined} disabled={!mehr}
        onPress={() => setAuf(!auf)} style={s.karteKopf}
      >
        <View style={s.flex}>
          <Text style={s.karteTitel}><Text style={s.symbol}>{symbol}</Text> {linien ?? titel}</Text>
          <Text style={s.klein}>{zeiten ? `Abfahrt ${uhr(zeiten.abfahrt)}, ${info}` : info}</Text>
          {wetter && !wetter.symbol && <Text style={s.klein}>{wetter.text}</Text>}
          {live && <Text style={[s.live, s[live.art]]}>{live.text}</Text>}
        </View>
        {mehr && <Text style={s.pfeil} accessibilityElementsHidden>{auf ? '▴' : '▾'}</Text>}
      </Pressable>
      {wetter?.symbol && (
        <View style={[s.wetterkasten, s[wetter.art]]} accessible accessibilityLabel={wetter.text}>
          <Text style={s.wettersymbol}>{wetter.symbol}</Text>
          <Text style={[s.klein, s.flex, s.fett, s[`${wetter.art}Text`]]}>{wetter.text}</Text>
        </View>
      )}
      {zeiten && <Erinnerung zeiten={zeiten} erinnerung={erinnerung} erinnere={erinnere} vergiss={vergiss} />}
      {auf && (
        <View style={s.zeilen}>
          {zeiten && !empfohlen && <Countdown zeiten={zeiten} />}
          {zeilen.map(([was, wert]) => (
            <View key={was} style={[s.zeile, veraltet && s.alt]}>
              <Text style={[s.klein, s.flex]}>{was}</Text>
              <Text style={s.wert}>{wert}</Text>
            </View>
          ))}
          {naechste && <Text style={s.klein}>{naechste}</Text>}
          {maps && (
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(maps.url)} style={s.maps}>
              <Text style={s.mapsText}>{maps.text}</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const NAVY = '#000040';
const GOLD = '#c49922';
const GOLD_HELL = '#f3ebd3';
const GRAU = '#e6ebed';
const TEXT = '#505050';
const LINIE = '#d3dadd';
const RAHMEN = '#7d878c';
const NEBEN = 88; // Breite des Knopfs neben der Empfehlung
const schmal = { fontFamily: 'Oswald_500Medium', color: NAVY };

const s = StyleSheet.create({
  flex: { flex: 1 },
  seite: { flex: 1, backgroundColor: GRAU },
  kopf: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#fff', paddingHorizontal: 20, paddingBottom: 4, zIndex: 1,
    shadowColor: NAVY, shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 2 },
  },
  marke: { ...schmal, flexShrink: 0, fontSize: 24, lineHeight: 36 },
  markenzeile: { flexShrink: 0, flexDirection: 'row', alignItems: 'center' },
  stadt: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  ort: { ...schmal, fontSize: 17, lineHeight: 26, textDecorationLine: 'underline' },
  alt: { opacity: 0.5 },
  stoerung: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4, borderLeftWidth: 5, borderLeftColor: '#9c1c10', backgroundColor: '#fbe5e2' },
  warnung: { marginTop: 10, paddingHorizontal: 14, paddingVertical: 10, borderLeftWidth: 5, borderLeftColor: '#9c1c10', backgroundColor: '#fbe5e2' },
  zuSpaet: { fontSize: 14, lineHeight: 19, fontWeight: '700', color: '#9c1c10' },
  stoerungText: { fontSize: 15, lineHeight: 21, color: '#6d140b' },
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
  nass: { backgroundColor: '#cfe3f8' },
  nassText: { color: '#0b3a66' },
  bald: { backgroundColor: '#fff0bd' },
  baldText: { color: '#5c4300' },
  symbol: { fontFamily: undefined, fontSize: 22 },
  liste: { backgroundColor: '#fff', borderWidth: 1, borderTopWidth: 0, borderColor: RAHMEN },
  listenKopf: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 36, paddingHorizontal: 14,
    backgroundColor: '#f4f6f7', borderTopWidth: 1, borderTopColor: LINIE,
  },
  listenText: { fontSize: 13, color: TEXT },
  vergessen: { minHeight: 44, paddingLeft: 14, justifyContent: 'center' },
  eintragAktiv: { backgroundColor: GOLD_HELL },
  radzeile: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginVertical: -6 },
  schleier: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,64,0.35)',
  },
  softbox: { width: 300, maxWidth: '88%', paddingTop: 26, paddingHorizontal: 22, paddingBottom: 12, alignItems: 'center', backgroundColor: '#fff', borderBottomWidth: 5, borderBottomColor: GOLD },
  schritt: { marginTop: 16, marginBottom: 6, fontSize: 16, lineHeight: 23, color: TEXT, textAlign: 'center' },
  abbrechen: { minHeight: 44, paddingHorizontal: 20, justifyContent: 'center' },
  status: { fontSize: 16, lineHeight: 23, color: TEXT, textAlign: 'center' },
  klein: { fontSize: 15, lineHeight: 21, color: TEXT },
  karte: { backgroundColor: '#fff', paddingVertical: 12, paddingHorizontal: 16, borderLeftWidth: 5, borderLeftColor: '#fff' },
  karteEmpfohlen: { borderLeftColor: GOLD },
  karteKopf: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pfeil: { width: 24, fontSize: 22, lineHeight: 28, color: NAVY, textAlign: 'center' },
  karteTitel: { ...schmal, fontSize: 21, lineHeight: 31 },
  eta: { ...schmal, fontSize: 30, lineHeight: 42, fontVariant: ['tabular-nums'] },
  live: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 9, paddingVertical: 3, fontSize: 14, fontWeight: '700' },
  gut: { backgroundColor: '#e0f0e5', color: '#1d5c34' },
  spaet: { backgroundColor: '#fbe5e2', color: '#9c1c10' },
  knapp: { backgroundColor: '#fff0bd', color: '#5c4300' },
  offen: { backgroundColor: GRAU, color: TEXT, fontWeight: '400' },
  zeit: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12,
    marginTop: 12, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: NAVY,
  },
  zeitWas: { ...schmal, color: '#fff', fontSize: 20, lineHeight: 30 },
  zeitWert: { ...schmal, color: '#fff', fontSize: 28, lineHeight: 40, fontVariant: ['tabular-nums'] },
  maps: { minHeight: 44, marginBottom: -8, justifyContent: 'center' },
  mapsText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
  vergleich: { flexDirection: 'row', gap: 8, marginTop: 12 },
  feld: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderWidth: 1, borderColor: LINIE, backgroundColor: '#fff' },
  untereinander: { flexDirection: 'column' },
  feldBreit: { flex: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  gold: { backgroundColor: GOLD_HELL, borderColor: GOLD },
  empfehlung: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  probe: { position: 'absolute', opacity: 0 },
  bescheid: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: RAHMEN, backgroundColor: '#fff' },
  bescheidNeben: { width: NEBEN, minHeight: 104, paddingHorizontal: 4, paddingVertical: 6 },
  bescheidUnten: { flexDirection: 'row', gap: 8, minHeight: 46, marginTop: 12, paddingHorizontal: 14, paddingVertical: 8 },
  bescheidSymbol: { fontSize: 19, lineHeight: 24 },
  bescheidText: { flexShrink: 1, fontSize: 13, lineHeight: 17, fontWeight: '700', color: NAVY, textAlign: 'center' },
  stand: { marginTop: -8, fontSize: 13, color: TEXT, textAlign: 'center' },
  zeilen: { marginTop: 12, paddingTop: 12, gap: 6, borderTopWidth: 1, borderTopColor: LINIE },
  zeile: { flexDirection: 'row', gap: 16 },
  wert: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: NAVY, fontVariant: ['tabular-nums'] },
  label: { ...schmal, fontSize: 18, lineHeight: 26, marginBottom: 4 },
  feldkopf: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hier: { marginTop: 10 },
  ziele: { flexDirection: 'row', gap: 10 },
  ziellinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, marginBottom: -10 },
  ziellink: { minHeight: 44, justifyContent: 'center' },
  zielkasten: {
    flex: 1, flexDirection: 'row', gap: 8, minHeight: 62, paddingHorizontal: 10, paddingVertical: 8, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: RAHMEN, backgroundColor: '#fff',
  },
  zielname: { flexShrink: 1, fontSize: 15, lineHeight: 19, fontWeight: '700', color: NAVY, textAlign: 'center' },
  schulSymbol: { fontSize: 21, lineHeight: 26 },
  erinnerung: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: GOLD_HELL },
  erinnerungZeile: { flexDirection: 'row', alignItems: 'center', minHeight: 44, marginBottom: -6 },
  schulLogo: { width: 68, height: 46 },
  hinweis: { marginTop: 6, fontSize: 14, lineHeight: 20, color: TEXT },
  aendern: { minHeight: 44, marginVertical: -8, alignItems: 'center', justifyContent: 'center' },
  aendernText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
  knopf: { minHeight: 72, alignItems: 'center', justifyContent: 'center', backgroundColor: NAVY, borderBottomWidth: 5, borderBottomColor: GOLD },
  knopfAktiv: { opacity: 0.7 },
  knopfText: { ...schmal, color: '#fff', fontSize: 22, lineHeight: 32, letterSpacing: 0.9, textTransform: 'uppercase' },
  fuss: { backgroundColor: '#fff', paddingTop: 12, paddingHorizontal: 20 },
  fussHinweis: { marginTop: 4 },
  recht: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12 },
  rechtLink: { minHeight: 38, paddingHorizontal: 6, justifyContent: 'center' },
  rechtText: { fontSize: 14, color: NAVY, textDecorationLine: 'underline' },
  fussText: { fontSize: 12, color: TEXT, textAlign: 'center' },
  link: { color: NAVY, textDecorationLine: 'underline' },
});
