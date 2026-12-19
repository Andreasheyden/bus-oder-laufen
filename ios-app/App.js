import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, AppState, Image, Keyboard, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { Oswald_500Medium, useFonts } from '@expo-google-fonts/oswald';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Auswahl, { schulenIn } from './src/Auswahl';
import Einfuehrung from './src/Einfuehrung';
import {
  alsVeraltet, alsZiel, bestimmeZiel, countdown, hinweis, merkeZiel, naechsterVersuch, protokolliere, route, stadtMit, sucheAdresse, vergleiche,
} from './src/logik';
import { LOGOS } from './src/logos';
import {
  ladeGesehen, ladeLetzte, ladeOben, ladeProtokoll, ladeRad, ladeStadt, ladeZiel, loescheZiel,
  speichereGesehen, speichereLetzte, speichereOben, speichereProtokoll, speichereRad, speichereStadt, speichereZiel,
} from './src/speicher';
import { standort } from './src/standort';
import { zeigeImWidget } from './src/widget';

const ALLE_MS = 120000; // Zeiten auffrischen, solange die App offen ist
const HOECHSTENS = 10; // danach erst wieder nach Knopfdruck oder erneutem Öffnen

export default function App() {
  const [schriftDa, schriftFehler] = useFonts({ Oswald_500Medium });
  const [daten, setDaten] = useState(null);
  const [einfuehrung, setEinfuehrung] = useState(null); // null, 'erste' oder 'erneut'
  const [bereit, setBereit] = useState(false);
  const oeffne = async stadt => {
    const [ziel, letzte, rad, oben, protokoll] = await Promise.all([ladeZiel(stadt.id), ladeLetzte(stadt.id), ladeRad(), ladeOben(), ladeProtokoll()]);
    setDaten(alt => ({ ziel, letzte, rad, oben, protokoll, stadt, nr: (alt?.nr ?? 0) + 1 }));
    return ziel;
  };
  useEffect(() => {
    Promise.all([ladeGesehen(), ladeStadt()]).then(async ([gesehen, id]) => {
      const ziel = await oeffne(stadtMit(id));
      if (!gesehen && !ziel) setEinfuehrung('erste'); // wer schon ein Ziel hat, kennt die App
      setBereit(true);
    });
  }, []);
  const schliesse = async (stadt, schule) => {
    if (schule) await speichereZiel(alsZiel(schule), stadt.id);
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
          key={daten.nr} stadt={daten.stadt} oeffne={oeffne}
          starteEinfuehrung={() => {
            setEinfuehrung('erneut');
            oeffne(daten.stadt); // danach geht es mit frisch geladenem Stand weiter
          }}
          anfangsZiel={daten.ziel} anfangsLetzte={daten.letzte} anfangsRad={daten.rad} anfangsOben={daten.oben} anfangsProtokoll={daten.protokoll}
        />
      )}
    </SafeAreaProvider>
  );
}

function Startseite({ stadt, oeffne, starteEinfuehrung, anfangsZiel, anfangsLetzte, anfangsRad, anfangsOben, anfangsProtokoll }) {
  const rand = useSafeAreaInsets();
  const scroll = useRef(null);
  const feld = useRef(null);
  const zuTimer = useRef(null);
  const [gespeichert, setGespeichert] = useState(anfangsZiel);
  const [ziel, setZiel] = useState(anfangsZiel); // womit gerade gerechnet wird
  const [letzte, setLetzte] = useState(anfangsLetzte);
  const [rad, setRad] = useState(anfangsRad);
  const [einrichten, setEinrichten] = useState(!anfangsZiel);
  const [adresse, setAdresse] = useState(anfangsZiel?.name ?? '');
  const [gewaehlt, setGewaehlt] = useState(anfangsZiel);
  const [vorschlaege, setVorschlaege] = useState([]);
  const [offen, setOffen] = useState(false); // Liste unter dem Adressfeld
  const [status, setStatus] = useState('');
  const [schritt, setSchritt] = useState(''); // Text der Softbox, leer: keine Softbox
  const [ergebnis, setErgebnis] = useState(null);
  const [stoerung, setStoerung] = useState(null); // { art, ziel } oder null
  const [ansicht, setAnsicht] = useState(null); // offene Auswahl von Stadt oder Schule
  const [oben, setOben] = useState(anfangsOben);
  const [protokoll, setProtokoll] = useState(anfangsProtokoll);

  const laedt = schritt !== '';
  const geaendert = !einrichten && adresse.trim() !== ziel.name;

  // Für Timer und App-Wechsel: immer der aktuelle Stand, ohne neu zu zeichnen.
  const lauf = useRef({ nr: 0, aktiv: false, laedt: false, letzter: 0, runden: 0, fehlschlaege: 0, protokoll: anfangsProtokoll }).current;
  const aktuell = useRef({});
  aktuell.current = { ergebnis, ziel, rad, einrichten };

  // Merkt sich eine Störung oder ihr Ende. Ohne Ziel ist die Adresssuche gescheitert.
  const melde = (art, betroffen) => {
    setStoerung(art && { art, ziel: betroffen });
    lauf.fehlschlaege = art && art !== 'echtzeit' ? lauf.fehlschlaege + 1 : 0;
    if (!art) return;
    lauf.protokoll = protokolliere(lauf.protokoll, stadt, art);
    setProtokoll(lauf.protokoll);
    speichereProtokoll(lauf.protokoll);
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
      lauf.aktiv = true;
      lauf.letzter = Date.now();
      lauf.runden += 1;
      try {
        const neu = await vergleiche(await standort(), aktuell.current.ziel, aktuell.current.rad, stadt);
        if (nr !== lauf.nr) return;
        melde(neu.stoerung, aktuell.current.ziel);
        setErgebnis(neu);
        if (!neu.stoerung) setStatus('');
      } catch (fehler) {
        if (nr !== lauf.nr) return;
        if (fehler.art) melde(fehler.art, aktuell.current.ziel);
        setErgebnis(alt => alt && alsVeraltet(alt));
      } finally {
        if (nr === lauf.nr) lauf.aktiv = false;
      }
    };
    const takt = setInterval(() => {
      if (AppState.currentState !== 'active' || (!aktuell.current.ergebnis && !lauf.fehlschlaege)) return;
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

  useEffect(() => {
    setVorschlaege([]);
    const text = adresse.trim();
    if (!offen || text.length < 4 || gewaehlt?.name === text) return;
    let gueltig = true;
    const timer = setTimeout(() => {
      sucheAdresse(text, stadt).then(
        liste => gueltig && setVorschlaege(liste),
        () => {}, // beim Absenden wird erneut gesucht
      );
    }, 350);
    return () => {
      gueltig = false;
      clearTimeout(timer);
    };
  }, [adresse, gewaehlt, offen, stadt]);

  const fuelle = z => {
    setGewaehlt(z);
    setAdresse(z ? z.name : '');
  };
  const merke = liste => {
    setLetzte(liste);
    speichereLetzte(liste, stadt.id);
  };

  const betreten = () => {
    clearTimeout(zuTimer.current);
    setOffen(true);
  };
  const verlassen = () => {
    // Kurz warten, damit ein Tipp daneben nicht ins Leere geht, weil die Seite springt.
    zuTimer.current = setTimeout(() => {
      setOffen(false);
      if (!einrichten) setAdresse(text => (text.trim() ? text : aktuell.current.ziel.name));
    }, 200);
  };

  const abbrechen = () => {
    lauf.nr += 1; // was noch unterwegs ist, wird verworfen
    lauf.aktiv = lauf.laedt = false;
    setSchritt('');
    if (!einrichten && ergebnis) fuelle(ziel);
  };

  // eingabe: angetipptes Ziel, sonst zählt das Adressfeld
  const absenden = async ({ eingabe, mitRad = rad } = {}) => {
    if (lauf.laedt) return;
    lauf.nr += 1; // ein laufendes Auffrischen ist damit überholt
    const { nr } = lauf;
    lauf.aktiv = lauf.laedt = true;
    Keyboard.dismiss();
    setOffen(false);
    setStatus('');
    if (eingabe) fuelle(eingabe);
    let haupt = gespeichert;
    let neuesZiel = eingabe ?? ziel;
    let gesucht = null; // Ziel steht fest, es fehlt nur noch die Verbindung
    try {
      const text = adresse.trim();
      if (!eingabe && (einrichten || (text && text !== ziel.name))) {
        setSchritt('Adresse wird gesucht …');
        neuesZiel = await bestimmeZiel(adresse, gewaehlt, stadt);
        if (nr !== lauf.nr) return;
      }
      setSchritt('Standort wird bestimmt …');
      if (einrichten) {
        await speichereZiel(neuesZiel, stadt.id);
        haupt = neuesZiel;
        setGespeichert(neuesZiel);
        setZiel(neuesZiel);
        fuelle(neuesZiel);
        setEinrichten(false); // und gleich losrechnen
        if (nr !== lauf.nr) return;
      }
      const position = await standort();
      if (nr !== lauf.nr) return;
      setSchritt('Verbindungen werden verglichen …');
      gesucht = neuesZiel;
      const neu = await vergleiche(position, neuesZiel, mitRad, stadt);
      if (nr !== lauf.nr) return;
      Object.assign(lauf, { aktiv: false, laedt: false, letzter: Date.now(), runden: 0 });
      setSchritt('');
      setZiel(neuesZiel);
      fuelle(neuesZiel);
      melde(neu.stoerung, neuesZiel);
      setErgebnis(neu);
      if (neuesZiel.name !== haupt.name) merke(merkeZiel(letzte, neuesZiel));
      scroll.current?.scrollTo({ y: 0, animated: false });
    } catch (fehler) {
      if (nr !== lauf.nr) return;
      lauf.aktiv = lauf.laedt = false;
      setSchritt('');
      if (gesucht) {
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

  useEffect(() => {
    if (anfangsZiel) absenden(); // Sofortstart
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Das Widget zeigt die jeweils letzte Empfehlung. Ist sie veraltet, bleibt es dabei: Nach der Abfahrt verschwindet sie dort von selbst.
  const imWidget = useRef(false);
  useEffect(() => {
    if (ergebnis?.veraltet || (!ergebnis && !imWidget.current)) return;
    zeigeImWidget(ergebnis, ziel);
    imWidget.current = Boolean(ergebnis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ergebnis]);
  useEffect(() => () => zeigeImWidget(null), []); // andere Stadt, gelöschtes Ziel oder Einführung

  const schalteRad = an => {
    setRad(an);
    speichereRad(an);
    if (!geaendert) absenden({ mitRad: an });
  };
  const zielAendern = () => {
    lauf.nr += 1; // ein laufendes Auffrischen soll hier nichts mehr einblenden
    lauf.aktiv = false;
    setEinrichten(true);
    setErgebnis(null);
    setStoerung(null);
    lauf.fehlschlaege = 0;
    setStatus('');
    fuelle(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
    feld.current?.focus();
  };
  const aendernAbbrechen = () => {
    setEinrichten(false);
    setZiel(gespeichert);
    absenden({ eingabe: gespeichert });
  };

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
    leere: (welche, was) => {
      if (was === 'ziel') loescheZiel(welche.id).then(() => { if (welche.id === stadt.id) oeffne(stadt); });
      else {
        speichereLetzte([], welche.id);
        if (welche.id === stadt.id) setLetzte([]);
      }
    },
    waehleSchule: schule => {
      setAnsicht(null);
      absenden({ eingabe: alsZiel(schule) });
    },
    hefte: ({ n }) => {
      const liste = oben[stadt.id] ?? [];
      const neu = { ...oben, [stadt.id]: liste.includes(n) ? liste.filter(x => x !== n) : [...liste, n] };
      setOben(neu);
      speichereOben(neu);
    },
    alsGespeichert: schule => {
      setAnsicht(null);
      speichereZiel(alsZiel(schule), stadt.id).then(() => oeffne(stadt), fehler => setStatus(fehler.message));
    },
  };
  const angeheftet = oben[stadt.id] ?? [];
  const schulLogo = LOGOS[schulenIn(stadt).find(x => x.l && angeheftet.includes(x.n))?.l];

  const weitere = einrichten ? [] : letzte.filter(z => z.name !== gespeichert.name);
  const zieleZeigen = offen && !einrichten && (!geaendert || !adresse.trim());
  const eintrag = (z, symbol = '') => (
    <Pressable
      key={symbol + z.name}
      accessibilityRole="button"
      accessibilityLabel={z.name}
      onPress={() => absenden({ eingabe: z })}
      style={({ pressed }) => [s.eintrag, pressed && s.eintragAktiv]}
    >
      <Text style={s.eintragText}>{symbol}{z.name}</Text>
    </Pressable>
  );

  return (
    <View style={s.seite}>
      <View style={[s.kopf, { paddingTop: rand.top + 2 }]}>
        <View style={s.markenzeile}>
          <Text style={s.marke}>Bus oder laufen?</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Stadt wechseln, gewählt: ${stadt.name}`}
            onPress={() => setAnsicht({ art: 'staedte' })}
            style={({ pressed }) => [s.stadt, pressed && s.knopfAktiv]}
          >
            <Text style={s.ort}>{stadt.name} ▾</Text>
          </Pressable>
        </View>
        {!einrichten && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Standort aktualisieren${ergebnis?.ort ? `, zuletzt ${ergebnis.ort}` : ''}`}
            onPress={() => absenden({ eingabe: ziel })}
            style={({ pressed }) => [s.neu, pressed && s.knopfAktiv]}
          >
            {ergebnis?.ort && <Text style={s.standort} numberOfLines={2}>📍 {ergebnis.ort}</Text>}
            <Text style={s.neuText}>↻</Text>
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
          <View>
            <Text style={s.label}>{einrichten ? `Deine Zieladresse in ${stadt.name}` : 'Ziel'}</Text>
            <View style={s.zielzeile}>
              <TextInput
                ref={feld}
                style={[s.feld, s.flex]}
                value={adresse}
                onChangeText={text => {
                  setGewaehlt(null);
                  setAdresse(text);
                }}
                onFocus={betreten}
                onBlur={verlassen}
                onSubmitEditing={() => absenden()}
                selectTextOnFocus
                placeholder="Straße, Hausnummer, Ort"
                placeholderTextColor="#666"
                accessibilityLabel={einrichten ? 'Deine Zieladresse' : 'Ziel'}
                autoCorrect={false}
                clearButtonMode="while-editing"
                returnKeyType="go"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Schule in ${stadt.name} auswählen`}
                onPress={() => setAnsicht({ art: 'schulen' })}
                style={({ pressed }) => [s.schule, pressed && s.eintragAktiv]}
              >
                {schulLogo ? <Image source={schulLogo} style={s.schulLogo} resizeMode="contain" /> : (
                  <>
                    <Text style={s.schulSymbol}>🏫</Text>
                    <Text style={s.schulText}>Schulen</Text>
                  </>
                )}
              </Pressable>
            </View>
            {zieleZeigen && (
              <View style={s.liste}>
                <View style={s.listenKopf}><Text style={s.listenText}>Gespeichertes Ziel</Text></View>
                {eintrag(gespeichert, '🏠 ')}
                {weitere.length > 0 && (
                  <View style={s.listenKopf}>
                    <Text style={s.listenText}>Letzte Ziele</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="Letzte Ziele löschen" onPress={() => merke([])} style={s.vergessen}>
                      <Text style={[s.listenText, s.link]}>Löschen</Text>
                    </Pressable>
                  </View>
                )}
                {weitere.map(z => eintrag(z))}
              </View>
            )}
            {offen && !zieleZeigen && vorschlaege.length > 0 && <View style={s.liste}>{vorschlaege.map(z => eintrag(z))}</View>}
            {einrichten && (
              <Text style={s.hinweis}>
                Die Adresse wird nur auf diesem iPhone gespeichert. Zum Berechnen geht sie an den Fahrplandienst Transitous.
              </Text>
            )}
          </View>

          {!einrichten && (
            <View style={s.radzeile}>
              <Text style={s.text}>🚲 Fahrrad dabei</Text>
              <Switch value={rad} onValueChange={schalteRad} trackColor={{ true: NAVY }} accessibilityLabel="Fahrrad dabei" />
            </View>
          )}

          {(einrichten || geaendert || !ergebnis) && (
            <Pressable accessibilityRole="button" onPress={() => absenden()} style={({ pressed }) => [s.knopf, pressed && s.knopfAktiv]}>
              <Text style={s.knopfText}>{einrichten ? 'Ziel speichern' : 'Verbindung prüfen'}</Text>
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

          {ergebnis && <Ergebnis {...ergebnis} zielZeigen={geaendert} />}
          {ergebnis && (
            <Text style={s.stand}>
              Stand {ergebnis.stand}, {ergebnis.veraltet ? 'nicht aktuell' : 'aktualisiert sich automatisch'}
            </Text>
          )}

          {gespeichert && (
            <Pressable accessibilityRole="button" onPress={einrichten ? aendernAbbrechen : zielAendern} style={s.aendern}>
              <Text style={s.aendernText}>{einrichten ? 'Abbrechen' : 'Gespeichertes Ziel ändern'}</Text>
            </Pressable>
          )}
        </View>
        <Fuss unten={rand.bottom} ueber={() => setAnsicht({ art: 'ueber' })} />
      </ScrollView>

      <Auswahl
        ansicht={ansicht} setAnsicht={setAnsicht} stadt={stadt} oben={angeheftet}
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

function Fuss({ unten, ueber }) {
  return (
    <View style={[s.fuss, { paddingBottom: unten + 12 }]}>
      <Text style={s.fussText}>
        Fahrplan: <Link url="https://transitous.org/sources/">Transitous</Link>
        {' · '}Karte: <Link url="https://www.openstreetmap.org/copyright">© OpenStreetMap</Link>
        {' · '}Wetter: <Link url="https://open-meteo.com/">Open-Meteo</Link>
        {' · '}Schulen: <Link url="https://jedeschule.codefor.de/">JedeSchule</Link>
      </Text>
      <Text style={[s.fussText, s.fussHinweis]}>Nicht kommerzielles Angebot: kostenlos, ohne Werbung und ohne Abo.</Text>
      <View style={s.recht}>
        {[['Impressum', 'impressum'], ['Datenschutz', 'datenschutz']].map(([name, datei]) => (
          <Pressable
            key={datei}
            accessibilityRole="link"
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => Linking.openURL(`https://andreasheyden.github.io/bus-oder-laufen/${datei}.html`)}
            style={s.rechtLink}
          >
            <Text style={s.rechtText}>{name}</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" hitSlop={{ top: 6, bottom: 6 }} onPress={ueber} style={s.rechtLink}>
          <Text style={s.rechtText}>Über die App</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Link({ url, children }) {
  return <Text style={s.link} accessibilityRole="link" onPress={() => Linking.openURL(url)}>{children}</Text>;
}

function Ergebnis({ ziel, zielZeigen, titel, grund, karten, veraltet }) {
  return (
    <View style={s.ergebnis}>
      <View>
        {zielZeigen && <Text style={s.ziel}>Ziel: {ziel}</Text>}
        <Text style={s.titel} accessibilityRole="header">{titel}</Text>
        <Text style={s.text}>{grund}</Text>
      </View>
      {karten.map(k => <Karte key={k.titel} {...k} veraltet={veraltet} />)}
    </View>
  );
}

function Countdown({ zeiten }) {
  const [jetzt, setJetzt] = useState(Date.now);
  useEffect(() => {
    const takt = setInterval(() => setJetzt(Date.now()), 1000);
    return () => clearInterval(takt);
  }, []);
  const stand = countdown(zeiten, Math.max(jetzt, 0));
  return (
    <View style={s.zeit}>
      <Text style={s.zeitWas}>{stand ? stand.was : 'Abgefahren'}</Text>
      <Text style={s.zeitWert}>{stand?.wert}</Text>
    </View>
  );
}

function Karte({ veraltet, symbol, titel, eta, info, empfohlen, zeilen, live, zeiten, maps, wetter }) {
  return (
    <View style={[s.karte, empfohlen && s.karteEmpfohlen]}>
      {empfohlen && <Text style={s.tag}>Empfehlung</Text>}
      <View style={s.karteKopf}>
        <Text style={s.karteTitel} accessibilityLabel={titel}><Text style={s.symbol}>{symbol}</Text> {titel}</Text>
        <Text style={[s.eta, veraltet && s.alt]}>{eta}</Text>
      </View>
      <Text style={s.klein}>{info}</Text>
      {wetter?.symbol ? (
        <View style={[s.wetterkasten, s[wetter.art]]} accessible accessibilityLabel={wetter.text}>
          <Text style={s.wettersymbol}>{wetter.symbol}</Text>
          <Text style={[s.wetter, s.flex, s.fett, s[`${wetter.art}Text`]]}>{wetter.text}</Text>
        </View>
      ) : wetter && <Text style={[s.wetter, s.trocken]}>{wetter.text}</Text>}
      {live && <Text style={[s.live, s[live.art]]}>{live.text}</Text>}
      {zeiten && <Countdown zeiten={zeiten} />}
      {zeilen.length > 0 && (
        <View style={[s.zeilen, veraltet && s.alt]}>
          {zeilen.map(([was, wert]) => (
            <View key={was} style={s.zeile}>
              <Text style={[s.klein, s.flex]}>{was}</Text>
              <Text style={s.wert}>{wert}</Text>
            </View>
          ))}
        </View>
      )}
      {maps && (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(maps.url)} style={s.maps}>
          <Text style={s.mapsText}>{maps.text}</Text>
        </Pressable>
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
  stoerungText: { fontSize: 15, lineHeight: 21, color: '#6d140b' },
  stoerungLink: { minHeight: 44, justifyContent: 'center' },
  unterstrichen: { textDecorationLine: 'underline' },
  neu: { flexShrink: 1, flexDirection: 'row', gap: 8, minWidth: 44, height: 44, marginLeft: 14, marginRight: -2, alignItems: 'center', justifyContent: 'flex-end' },
  standort: { flexShrink: 1, fontSize: 12, lineHeight: 15, color: TEXT, textAlign: 'right' },
  neuText: { fontSize: 28, lineHeight: 34, color: NAVY },
  rolle: { flexGrow: 1 },
  inhalt: { flexGrow: 1, padding: 20, gap: 18 },
  ergebnis: { gap: 14 },
  ziel: { fontSize: 15, color: TEXT },
  titel: { ...schmal, fontSize: 36, lineHeight: 50 },
  text: { fontSize: 16, lineHeight: 23, color: TEXT },
  wetter: { fontSize: 15, lineHeight: 21, color: TEXT },
  trocken: { marginTop: 4 },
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
  eintrag: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: LINIE },
  eintragAktiv: { backgroundColor: GOLD_HELL },
  eintragText: { fontSize: 15, color: '#222' },
  radzeile: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, marginTop: -6, marginBottom: -8 },
  schleier: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,64,0.35)',
  },
  softbox: { width: 300, maxWidth: '88%', paddingTop: 26, paddingHorizontal: 22, paddingBottom: 12, alignItems: 'center', backgroundColor: '#fff', borderBottomWidth: 5, borderBottomColor: GOLD },
  schritt: { marginTop: 16, marginBottom: 6, fontSize: 16, lineHeight: 23, color: TEXT, textAlign: 'center' },
  abbrechen: { minHeight: 44, paddingHorizontal: 20, justifyContent: 'center' },
  status: { fontSize: 16, lineHeight: 23, color: TEXT, textAlign: 'center' },
  klein: { fontSize: 15, lineHeight: 21, color: TEXT },
  karte: { backgroundColor: '#fff', paddingVertical: 16, paddingHorizontal: 18, borderLeftWidth: 5, borderLeftColor: '#fff' },
  karteEmpfohlen: { borderLeftColor: GOLD },
  tag: {
    alignSelf: 'flex-start', marginBottom: 4, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: GOLD_HELL,
    color: NAVY, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase',
  },
  karteKopf: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  karteTitel: { ...schmal, fontSize: 24, lineHeight: 34 },
  eta: { ...schmal, fontSize: 34, lineHeight: 46, fontVariant: ['tabular-nums'] },
  live: { alignSelf: 'flex-start', marginTop: 8, paddingHorizontal: 9, paddingVertical: 3, fontSize: 14, fontWeight: '700' },
  gut: { backgroundColor: '#e0f0e5', color: '#1d5c34' },
  spaet: { backgroundColor: '#fbe5e2', color: '#9c1c10' },
  offen: { backgroundColor: GRAU, color: TEXT, fontWeight: '400' },
  zeit: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12,
    marginTop: 12, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: NAVY,
  },
  zeitWas: { ...schmal, color: '#fff', fontSize: 20, lineHeight: 30 },
  zeitWert: { ...schmal, color: '#fff', fontSize: 28, lineHeight: 40, fontVariant: ['tabular-nums'] },
  maps: { minHeight: 44, marginTop: 8, marginBottom: -10, justifyContent: 'center' },
  mapsText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
  stand: { marginTop: -10, fontSize: 13, color: TEXT, textAlign: 'center' },
  zeilen: { marginTop: 12, paddingTop: 12, gap: 6, borderTopWidth: 1, borderTopColor: LINIE },
  zeile: { flexDirection: 'row', gap: 16 },
  wert: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: NAVY, fontVariant: ['tabular-nums'] },
  label: { ...schmal, fontSize: 18, lineHeight: 26, marginBottom: 4 },
  feld: { minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: RAHMEN, backgroundColor: '#fff', color: '#222', fontSize: 16 },
  zielzeile: { flexDirection: 'row', gap: 10 },
  schule: { width: 68, minHeight: 50, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: RAHMEN, backgroundColor: '#fff' },
  schulSymbol: { fontSize: 21, lineHeight: 26 },
  schulText: { fontSize: 11, lineHeight: 14, color: NAVY },
  schulLogo: { width: 56, height: 38 },
  hinweis: { marginTop: 6, fontSize: 14, lineHeight: 20, color: TEXT },
  aendern: { minHeight: 44, marginVertical: -8, alignItems: 'center', justifyContent: 'center' },
  aendernText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
  knopf: { minHeight: 72, alignItems: 'center', justifyContent: 'center', backgroundColor: NAVY, borderBottomWidth: 5, borderBottomColor: GOLD },
  knopfAktiv: { opacity: 0.7 },
  knopfText: { ...schmal, color: '#fff', fontSize: 22, lineHeight: 32, letterSpacing: 0.9, textTransform: 'uppercase' },
  fuss: { backgroundColor: '#fff', paddingTop: 12, paddingHorizontal: 20 },
  fussHinweis: { marginTop: 4 },
  recht: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginTop: 4 },
  rechtLink: { minHeight: 32, paddingHorizontal: 6, justifyContent: 'center' },
  rechtText: { fontSize: 14, color: NAVY, textDecorationLine: 'underline' },
  fussText: { fontSize: 12, color: TEXT, textAlign: 'center' },
  link: { color: NAVY, textDecorationLine: 'underline' },
});
