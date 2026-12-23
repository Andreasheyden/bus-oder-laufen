import { useEffect, useRef, useState } from 'react';
import { Keyboard, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Schulen, schulenIn, Zeile } from './Auswahl';
import { Adressfeld, Eintrag, GROSS, Nebenknopf, useVorschlaege } from './Bausteine';
import { erlaube, erlaubnisOffen } from './erinnerung';
import { GOLD, KARTE, KNOPF, LINIE, NAVY, RAHMEN, TEXT as SCHRIFT } from './farben';
import { adresseHier, alsZiel, bestimmeZiel, PRUEFE_ADRESSE, schulname, STAEDTE } from './logik';
import { ladeZiele } from './speicher';
import { freigabe, standort } from './standort';

const TITEL = ['Willkommen bei „Bus oder laufen?“', 'Deine Stadt und dein Standort', 'Zuhause und Schule', 'Rechtzeitig losgehen?'];
const TEXT = [
  'Du tippst einmal und weißt, wie du am schnellsten zur Schule und nach Hause kommst.',
  'In welcher Stadt bist du unterwegs?',
  'Dann schlägt dir die App beim Öffnen gleich das passende Ziel vor. Beides ist freiwillig und lässt sich später ändern.',
  'Auf Wunsch erinnert dich die App, wenn es Zeit ist.',
];
const NUTZEN = [
  ['🚋', 'Bus und Bahn live', 'Echte Abfahrten mit Verspätungen für Berlin, Frankfurt, Köln, München und Stuttgart.'],
  ['🚶', 'Lohnt sich das Warten?', 'Die App vergleicht mit dem Fußweg und warnt dich bei Regen. Hast du dein Fahrrad dabei, wähle es einfach dazu.'],
  ['🏠', 'Nach Hause und zur Schule', 'Beides liegt einen Tipp entfernt. Beim Öffnen schlägt die App das passende Ziel vor.'],
  ['⏱️', 'Rechtzeitig los', 'Ein Countdown zeigt, wann du losgehen musst. Trägst du deinen Schulbeginn ein, siehst du auch, wann du spätestens losmusst.'],
  ['🔒', 'Kostenlos und ohne Konto', 'Keine Werbung. Deine Ziele werden nur auf diesem iPhone gespeichert.'],
];
const ERINNERUNG = [
  ['🔔', 'Für die nächste Bahn', 'Tippe auf „Ans Losgehen erinnern“. Du bekommst eine Mitteilung, und auf dem Sperrbildschirm läuft ein Countdown.'],
  ['🏫', 'An jedem Schultag', 'Trägst du deinen Schulbeginn ein, erinnert dich die App auf Wunsch jeden Morgen, bevor du losmusst.'],
  ['🤫', 'Sonst bleibt es still', 'Keine Werbung und keine anderen Mitteilungen.'],
];

// Vier Schritte: Nutzen, Stadt und Standort, Zuhause und Schule, Erinnerungen. Hat iOS nach diesen schon gefragt, entfällt der letzte.
// fertig(stadt, zuhause, schule) speichert. Was null ist, hat man leer gelassen.
export default function Einfuehrung({ anfangsStadt, oben, fertig, abbrechen }) {
  const rand = useSafeAreaInsets();
  const [nr, setNr] = useState(1);
  const [schritte, setSchritte] = useState(4);
  const [stadt, setStadt] = useState(anfangsStadt);
  const [geladen, setGeladen] = useState(null); // Stadt, deren gespeicherte Ziele in Schritt 3 stehen
  const [adresse, setAdresse] = useState('');
  const [gewaehlt, setGewaehlt] = useState(null); // Adresse samt Koordinaten, null, solange nur getippt wurde
  const [offen, setOffen] = useState(false); // Vorschläge unter dem Adressfeld
  const [schule, setSchule] = useState(null);
  const [schulliste, setSchulliste] = useState(false);
  const [abgelehnt, setAbgelehnt] = useState(false);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [meldung, setMeldung] = useState('');
  const vorschlaege = useVorschlaege(adresse, gewaehlt, offen, stadt);
  const lauf = useRef(0); // Wer inzwischen weitergeblättert hat, bekommt späte Antworten nicht mehr

  useEffect(() => {
    erlaubnisOffen().then(ja => setSchritte(ja ? 4 : 3));
  }, []);

  const fuelle = z => {
    setGewaehlt(z);
    setAdresse(z ? z.name : '');
    setOffen(false);
  };
  const gehe = ziel => {
    lauf.current += 1;
    Keyboard.dismiss();
    setBeschaeftigt(false);
    setMeldung('');
    setAbgelehnt(false);
    setSchulliste(false);
    setNr(ziel);
  };
  // Sperrt die Knöpfe, bis tun fertig ist. Fehler stehen danach über dem Knopf.
  const arbeite = async tun => {
    if (beschaeftigt) return;
    lauf.current += 1;
    const dieser = lauf.current;
    const gilt = () => dieser === lauf.current;
    Keyboard.dismiss();
    setOffen(false);
    setBeschaeftigt(true);
    setMeldung('');
    try {
      await tun(gilt);
    } catch (f) {
      if (gilt()) setMeldung(f.message);
    }
    if (gilt()) setBeschaeftigt(false);
  };

  const weiter = () => arbeite(async gilt => {
    if (nr === 1) return gehe(2);
    if (nr === 2) {
      if (!abgelehnt && !await freigabe()) return gilt() && setAbgelehnt(true); // hier fragt iOS nach dem Standort
      const ziele = geladen === stadt.id ? null : await ladeZiele(stadt);
      if (!gilt()) return;
      if (ziele) {
        fuelle(ziele.zuhause);
        setSchule(ziele.schule);
        setGeladen(stadt.id);
      }
      return gehe(3);
    }
    let zuhause = gewaehlt;
    if (nr === 3) {
      if (adresse.trim()) setMeldung('Adresse wird gesucht …');
      zuhause = adresse.trim() ? await bestimmeZiel(adresse, gewaehlt, stadt) : null;
      if (!gilt()) return;
      fuelle(zuhause);
      if (schritte > 3) return gehe(4);
    } else await erlaube(); // hier fragt iOS nach den Mitteilungen
    await fertig(stadt, zuhause, schule);
  });
  const hierZuhause = () => arbeite(async gilt => {
    setMeldung('Standort wird bestimmt …');
    const hier = await adresseHier(await standort(), stadt);
    if (!gilt()) return;
    fuelle(hier);
    setMeldung(PRUEFE_ADRESSE);
  });

  return (
    <View style={[e.seite, { paddingTop: rand.top, paddingBottom: rand.bottom }]}>
      <View style={e.kopf}>
        {nr > 1 && <Taste name="Zurück" zeichen="‹" tun={() => (schulliste ? setSchulliste(false) : gehe(nr - 1))} />}
        <Text style={[e.klein, e.flex]}>Schritt {nr} von {schritte}</Text>
        {abbrechen && <Taste name="Einführung schließen" zeichen="×" tun={abbrechen} />}
      </View>
      <View style={e.oben}>
        <Text style={e.titel} maxFontSizeMultiplier={GROSS} accessibilityRole="header">{schulliste ? 'Deine Schule' : TITEL[nr - 1]}</Text>
        <Text style={e.text}>{schulliste ? `Wähle deine Schule in ${stadt.name}.` : TEXT[nr - 1]}</Text>
      </View>

      {schulliste ? (
        <View style={e.inhalt}>
          <Schulen
            stadt={stadt} oben={oben[stadt.id] ?? []} gewaehlt={schule && schulenIn(stadt).find(x => alsZiel(x).name === schule.name)}
            waehlen={eintrag => {
              Keyboard.dismiss();
              setSchule(alsZiel(eintrag));
              setSchulliste(false);
            }}
          />
        </View>
      ) : (
        <ScrollView key={nr} style={e.inhalt} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          {nr === 1 && NUTZEN.map(p => <Punkt key={p[1]} zeichen={p[0]} titel={p[1]} text={p[2]} />)}
          {nr === 2 && STAEDTE.map(s => <Zeile key={s.id} name={s.name} gewaehlt={s.id === stadt.id} waehlen={() => setStadt(s)} />)}
          {nr === 2 && (
            <Punkt
              zeichen="📍" titel="Bitte gib deinen Standort frei"
              text="Die App vergleicht die Wege ab dort, wo du gerade bist. Nach „Weiter“ fragt dein iPhone danach, bitte stimme zu. Der Standort wird nur zum Berechnen verwendet und nicht gespeichert."
            />
          )}
          {nr === 3 && (
            <>
              <View style={e.abschnitt}>
                <Text style={e.punktTitel}>🏠 Deine Adresse zu Hause</Text>
                <View>
                  <Adressfeld
                    value={adresse}
                    onChangeText={text => {
                      setGewaehlt(null);
                      setAdresse(text);
                      setOffen(true);
                      if (!beschaeftigt) setMeldung('');
                    }}
                    accessibilityLabel="Deine Adresse zu Hause" returnKeyType="done"
                  />
                  {vorschlaege.length > 0 && (
                    <View style={e.liste}>{vorschlaege.map(z => <Eintrag key={z.name} name={z.name} tun={() => { Keyboard.dismiss(); fuelle(z); }} />)}</View>
                  )}
                </View>
                <Nebenknopf text="📍 Ich bin gerade zu Hause" tun={hierZuhause} />
                <Text style={e.klein}>Die Adresse wird nur auf diesem iPhone gespeichert. Zum Berechnen geht sie an den Fahrplandienst Transitous.</Text>
              </View>
              <View style={e.abschnitt}>
                <Text style={e.punktTitel}>🏫 Deine Schule</Text>
                <View style={e.schulzeile}>
                  <Nebenknopf
                    text={schule ? schulname(schule) : 'Schule auswählen'} style={e.flex}
                    tun={() => { Keyboard.dismiss(); setSchulliste(true); }}
                  />
                  {schule && <Taste name="Schule entfernen" zeichen="×" tun={() => setSchule(null)} />}
                </View>
              </View>
            </>
          )}
          {nr === 4 && ERINNERUNG.map(p => <Punkt key={p[1]} zeichen={p[0]} titel={p[1]} text={p[2]} />)}
        </ScrollView>
      )}

      {!schulliste && (
        <View style={e.fuss}>
          {abgelehnt && (
            <View accessibilityLiveRegion="polite">
              <Text style={e.text}>Ohne Standort kann die App nichts berechnen. Du kannst ihn in den iPhone-Einstellungen freigeben.</Text>
              <Verweis text="Einstellungen öffnen" tun={() => Linking.openSettings()} />
            </View>
          )}
          {meldung !== '' && <Text style={[e.text, e.meldung]} accessibilityLiveRegion="polite">{meldung}</Text>}
          <Pressable
            accessibilityRole="button" accessibilityState={{ disabled: beschaeftigt }} disabled={beschaeftigt} onPress={weiter}
            style={({ pressed }) => [e.knopf, (pressed || beschaeftigt) && e.blass]}
          >
            <Text style={e.knopfText} maxFontSizeMultiplier={GROSS}>
              {nr === 4 ? 'Erinnerungen erlauben' : nr === schritte ? 'Fertig' : abgelehnt ? 'Trotzdem weiter' : 'Weiter'}
            </Text>
          </Pressable>
          {nr === 4 && <Verweis text="Später" tun={() => arbeite(() => fertig(stadt, gewaehlt, schule))} />}
        </View>
      )}
    </View>
  );
}

const Taste = ({ name, zeichen, tun }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={tun} style={e.taste}>
    <Text style={e.zeichen} maxFontSizeMultiplier={1.1}>{zeichen}</Text>
  </Pressable>
);
const Verweis = ({ text, tun }) => (
  <Pressable accessibilityRole="button" onPress={tun} style={e.verweis}>
    <Text style={e.verweisText}>{text}</Text>
  </Pressable>
);
const Punkt = ({ zeichen, titel, text }) => (
  <View style={e.punkt} accessible accessibilityLabel={`${titel}${/[?!.]$/.test(titel) ? '' : '.'} ${text}`}>
    <Text style={e.symbol} maxFontSizeMultiplier={1.1}>{zeichen}</Text>
    <View style={e.flex}>
      <Text style={e.punktTitel}>{titel}</Text>
      <Text style={e.text}>{text}</Text>
    </View>
  </View>
);

const schmal = { fontFamily: 'Oswald_500Medium', color: NAVY };
const e = StyleSheet.create({
  flex: { flex: 1 },
  seite: { flex: 1, backgroundColor: KARTE },
  kopf: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 16 },
  klein: { fontSize: 14, lineHeight: 20, color: SCHRIFT },
  taste: { width: 44, height: 48, marginHorizontal: -10, alignItems: 'center', justifyContent: 'center' },
  zeichen: { fontSize: 30, lineHeight: 36, color: NAVY },
  oben: { paddingHorizontal: 16, paddingBottom: 14 },
  titel: { ...schmal, fontSize: 30, lineHeight: 42 },
  text: { fontSize: 16, lineHeight: 23, color: SCHRIFT },
  inhalt: { flex: 1, borderTopWidth: 1, borderTopColor: LINIE },
  abschnitt: { gap: 10, padding: 16, borderBottomWidth: 1, borderBottomColor: LINIE },
  liste: { borderWidth: 1, borderTopWidth: 0, borderColor: RAHMEN },
  schulzeile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  punkt: { flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: LINIE },
  symbol: { width: 34, fontSize: 26, lineHeight: 32, textAlign: 'center' },
  punktTitel: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: NAVY },
  fuss: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: LINIE },
  meldung: { marginBottom: 10 },
  knopf: { minHeight: 62, alignItems: 'center', justifyContent: 'center', backgroundColor: KNOPF, borderBottomWidth: 5, borderBottomColor: GOLD },
  blass: { opacity: 0.45 },
  knopfText: { ...schmal, color: '#fff', fontSize: 21, lineHeight: 31 },
  verweis: { minHeight: 44, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  verweisText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
});
