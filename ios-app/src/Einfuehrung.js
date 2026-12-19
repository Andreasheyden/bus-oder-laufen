import { useState } from 'react';
import { Keyboard, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Schulen, Zeile } from './Auswahl';
import { schulname, STAEDTE } from './logik';
import { ladeZiele } from './speicher';
import { freigabe } from './standort';

const PUNKTE = [
  ['🚋', 'Bus und Bahn live', 'Echte Abfahrten mit Verspätungen für Berlin, Frankfurt, Köln und Stuttgart.'],
  ['🚶', 'Lohnt sich das Warten?', 'Die App vergleicht mit dem Fußweg. Hast du dein Fahrrad dabei, schalte es einfach dazu.'],
  ['🏠', 'Nach Hause und zur Schule', 'Beides liegt einen Tipp entfernt. Beim Öffnen schlägt die App das passende Ziel vor.'],
  ['⏱️', 'Rechtzeitig los', 'Ein Countdown zeigt, wann du losgehen musst. Bei Regen warnt dich die App.'],
  ['🔒', 'Kostenlos und ohne Konto', 'Keine Werbung. Deine Ziele werden nur auf diesem iPhone gespeichert.'],
];

// Drei Schritte: Nutzen, Stadt und Standort, Schule. fertig(stadt, schule) speichert; schule ist null, wenn keine gewählt wurde.
export default function Einfuehrung({ anfangsStadt, oben, fertig, abbrechen }) {
  const rand = useSafeAreaInsets();
  const [nr, setNr] = useState(1);
  const [stadt, setStadt] = useState(anfangsStadt);
  const [schule, setSchule] = useState(null);
  const [bisher, setBisher] = useState({}); // was in der gewählten Stadt schon gespeichert ist
  const [abgelehnt, setAbgelehnt] = useState(false);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [fehler, setFehler] = useState('');

  const gehe = ziel => {
    Keyboard.dismiss();
    setFehler('');
    setAbgelehnt(false);
    setNr(ziel);
  };
  const speichere = async wahl => {
    setBeschaeftigt(true);
    try {
      await fertig(stadt, wahl);
    } catch (f) {
      setFehler(f.message);
      setBeschaeftigt(false);
    }
  };
  const weiter = async () => {
    if (nr === 1) return gehe(2);
    if (nr === 3) return speichere(schule);
    setBeschaeftigt(true);
    const erlaubt = abgelehnt || await freigabe(); // hier fragt iOS nach dem Standort
    if (erlaubt) {
      setBisher(await ladeZiele(stadt));
      gehe(3);
    } else setAbgelehnt(true);
    setBeschaeftigt(false);
  };
  const gesperrt = beschaeftigt || (nr === 3 && !schule);

  return (
    <View style={[e.seite, { paddingTop: rand.top, paddingBottom: rand.bottom }]}>
      <View style={e.kopf}>
        {nr > 1 && <Taste name="Zurück" zeichen="‹" tun={() => gehe(nr - 1)} />}
        <Text style={[e.klein, e.flex]}>Schritt {nr} von 3</Text>
        {abbrechen && <Taste name="Einführung schließen" zeichen="×" tun={abbrechen} />}
      </View>
      <View style={e.oben}>
        <Text style={e.titel} accessibilityRole="header">
          {['Willkommen bei „Bus oder laufen?“', 'Deine Stadt und dein Standort', 'Deine Schule'][nr - 1]}
        </Text>
        <Text style={e.text}>
          {nr === 1 && 'Du tippst einmal und weißt, wie du am schnellsten ans Ziel kommst.'}
          {nr === 2 && 'In welcher Stadt bist du unterwegs?'}
          {nr === 3 && (bisher.schule
            ? `Bisher: ${schulname(bisher.schule)}. Wähle eine andere oder behalte sie.`
            : `Wähle deine Schule in ${stadt.name}. Danach rechnet ein Tipp sofort den Weg dorthin.`)}
        </Text>
      </View>

      {nr < 3 ? (
        <ScrollView key={nr} style={e.inhalt}>
          {nr === 1 && PUNKTE.map(p => <Punkt key={p[1]} zeichen={p[0]} titel={p[1]} text={p[2]} />)}
          {nr === 2 && STAEDTE.map(s => (
            <Zeile
              key={s.id} name={s.name} gewaehlt={s.id === stadt.id}
              waehlen={() => {
                setStadt(s);
                if (s.id !== stadt.id) setSchule(null);
              }}
            />
          ))}
          {nr === 2 && (
            <Punkt
              zeichen="📍" titel="Bitte gib deinen Standort frei"
              text="Die App vergleicht die Wege ab dort, wo du gerade bist. Nach „Weiter“ fragt dein iPhone danach, bitte stimme zu. Der Standort wird nur zum Berechnen verwendet und nicht gespeichert."
            />
          )}
        </ScrollView>
      ) : (
        <View style={e.inhalt}>
          <Schulen
            stadt={stadt} oben={oben[stadt.id] ?? []} gewaehlt={schule}
            waehlen={s => {
              Keyboard.dismiss();
              setSchule(s);
            }}
          />
        </View>
      )}

      <View style={e.fuss}>
        {abgelehnt && (
          <View accessibilityLiveRegion="polite">
            <Text style={e.text}>Ohne Standort kann die App nichts berechnen. Du kannst ihn in den iPhone-Einstellungen freigeben.</Text>
            <Verweis text="Einstellungen öffnen" tun={() => Linking.openSettings()} />
          </View>
        )}
        {fehler !== '' && <Text style={e.text} accessibilityLiveRegion="polite">{fehler}</Text>}
        <Pressable
          accessibilityRole="button" accessibilityState={{ disabled: gesperrt }} disabled={gesperrt} onPress={weiter}
          style={({ pressed }) => [e.knopf, (pressed || gesperrt) && e.blass]}
        >
          <Text style={e.knopfText}>{nr === 3 ? 'Fertig' : abgelehnt ? 'Trotzdem weiter' : 'Weiter'}</Text>
        </Pressable>
        {nr === 3 && (
          <Verweis text={bisher.schule ? 'Bisherige Schule behalten' : bisher.zuhause ? 'Ohne Schule weiter' : 'Ohne Schule weiter, Adresse eingeben'} tun={() => !beschaeftigt && speichere(null)} />
        )}
      </View>
    </View>
  );
}

const Taste = ({ name, zeichen, tun }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={tun} style={e.taste}>
    <Text style={e.zeichen}>{zeichen}</Text>
  </Pressable>
);
const Verweis = ({ text, tun }) => (
  <Pressable accessibilityRole="button" onPress={tun} style={e.verweis}>
    <Text style={e.verweisText}>{text}</Text>
  </Pressable>
);
const Punkt = ({ zeichen, titel, text }) => (
  <View style={e.punkt} accessible accessibilityLabel={`${titel}. ${text}`}>
    <Text style={e.symbol}>{zeichen}</Text>
    <View style={e.flex}>
      <Text style={e.punktTitel}>{titel}</Text>
      <Text style={e.text}>{text}</Text>
    </View>
  </View>
);

const NAVY = '#000040';
const LINIE = '#d3dadd';
const schmal = { fontFamily: 'Oswald_500Medium', color: NAVY };
const e = StyleSheet.create({
  flex: { flex: 1 },
  seite: { flex: 1, backgroundColor: '#fff' },
  kopf: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 16 },
  klein: { fontSize: 14, color: '#505050' },
  taste: { width: 44, height: 48, marginHorizontal: -10, alignItems: 'center', justifyContent: 'center' },
  zeichen: { fontSize: 30, lineHeight: 36, color: NAVY },
  oben: { paddingHorizontal: 16, paddingBottom: 14 },
  titel: { ...schmal, fontSize: 30, lineHeight: 42 },
  text: { fontSize: 16, lineHeight: 23, color: '#505050' },
  inhalt: { flex: 1, borderTopWidth: 1, borderTopColor: LINIE },
  punkt: { flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: LINIE },
  symbol: { width: 34, fontSize: 26, lineHeight: 32, textAlign: 'center' },
  punktTitel: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: NAVY },
  fuss: { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: LINIE },
  knopf: { minHeight: 62, alignItems: 'center', justifyContent: 'center', backgroundColor: NAVY, borderBottomWidth: 5, borderBottomColor: '#c49922' },
  blass: { opacity: 0.45 },
  knopfText: { ...schmal, color: '#fff', fontSize: 21, lineHeight: 31 },
  verweis: { minHeight: 44, marginTop: 4, alignItems: 'center', justifyContent: 'center' },
  verweisText: { fontSize: 15, color: NAVY, textDecorationLine: 'underline' },
});
