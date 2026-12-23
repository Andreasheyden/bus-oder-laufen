import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { GROSS, useSehrGross } from './Bausteine';
import { EINGABE, GOLD_HELL, GRAU, KARTE, LINIE, LOGOGRUND, NAVY, RAHMEN, TEXT } from './farben';
import { BEGINNZEITEN, protokollZeile, schulname, STAEDTE } from './logik';
import { LOGOS } from './logos';
import SCHULEN from './schulen.json';
import { ladeLetzte, ladeZiele } from './speicher';
import UeberApp from './UeberApp';

export const schulenIn = stadt => SCHULEN[stadt.id];
const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];

// Auswahl von Stadt und Schule samt Einstellungen. ansicht: { art: 'staedte' | 'stadt' | 'schulen' | 'schule' | 'beginn' | 'tag' | 'ueber', eintrag }
export default function Auswahl({ ansicht, setAnsicht, stadt, oben, eigene, beginne, schultage, protokoll, rand, aktionen }) {
  const gross = useSehrGross();
  const zuletzt = useRef(null); // hält den Inhalt, während das Blatt nach unten gleitet
  if (ansicht) zuletzt.current = ansicht;
  const { art, eintrag } = ansicht ?? zuletzt.current ?? {};
  const zu = () => setAnsicht(null);
  const titel = { staedte: 'Stadt wählen', schulen: 'Deine Schule', beginn: 'Schulbeginn', tag: WOCHENTAGE[eintrag], stadt: eintrag?.name, schule: eintrag?.n, ueber: 'Über die App' }[art];
  const zurueck = { stadt: 'staedte', schule: 'schulen', tag: 'beginn' }[art];
  return (
    <Modal visible={Boolean(ansicht)} animationType="slide" presentationStyle="pageSheet" onRequestClose={zu}>
      <View style={[a.blatt, { paddingBottom: rand.bottom }]}>
        <View style={a.kopf}>
          {zurueck && (
            <Pressable accessibilityRole="button" accessibilityLabel="Zurück" onPress={() => setAnsicht({ art: zurueck })} style={a.taste}>
              <Text style={a.zeichen} maxFontSizeMultiplier={1.1}>‹</Text>
            </Pressable>
          )}
          <Text style={a.titel} maxFontSizeMultiplier={GROSS} accessibilityRole="header">{titel}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Schließen" onPress={zu} style={a.taste}>
            <Text style={a.zeichen} maxFontSizeMultiplier={1.1}>×</Text>
          </Pressable>
        </View>
        {art === 'staedte' && (
          <ScrollView>
            {STAEDTE.map(s => (
              <Zeile
                key={s.id} name={s.name} unten={`Echtzeitdaten der ${s.betrieb}`} gewaehlt={s.id === stadt.id}
                waehlen={() => aktionen.waehleStadt(s)} einstellen={() => setAnsicht({ art: 'stadt', eintrag: s })}
              />
            ))}
          </ScrollView>
        )}
        {art === 'stadt' && <StadtEinstellungen key={eintrag.id} stadt={eintrag} protokoll={protokoll} leere={aktionen.leere} />}
        {art === 'schulen' && <Schulen stadt={stadt} oben={oben} gewaehlt={eigene} waehlen={aktionen.waehleSchule} einstellen={s => setAnsicht({ art: 'schule', eintrag: s })} />}
        {art === 'beginn' && (
          <ScrollView>
            <Absatz
              titel="Wann fängt dein Unterricht an?"
              text="Dann sagt dir die App, wann du spätestens losmusst. Die erste Zeit gilt gleich für alle Tage, danach kannst du jeden Tag einzeln ändern."
            />
            {WOCHENTAGE.map((tag, i) => (
              <Pressable
                key={tag} accessibilityRole="button" accessibilityLabel={`${tag}: ${beginne[i] ? `${beginne[i]} Uhr` : 'keine Angabe'}`}
                onPress={() => setAnsicht({ art: 'tag', eintrag: i })} style={({ pressed }) => [a.zeile, a.tag, gross && a.untereinander, pressed && a.gewaehlt]}
              >
                <Text style={[a.name, !gross && a.flex]}>{tag}</Text>
                <Text style={[a.name, a.navy, beginne[i] ? a.fett : a.link]}>{beginne[i] ? `${beginne[i]} Uhr` : 'Eintragen'}</Text>
              </Pressable>
            ))}
            {beginne.some(Boolean) && <Schultage {...schultage} waehlen={aktionen.waehleSchultage} adresse={aktionen.adresse} />}
          </ScrollView>
        )}
        {art === 'tag' && <Zeiten key={eintrag} gewaehlt={beginne[eintrag]} waehlen={zeit => aktionen.waehleBeginn(eintrag, zeit)} />}
        {art === 'ueber' && <UeberApp einfuehrung={aktionen.einfuehrung} />}
        {art === 'schule' && (
          <ScrollView>
            <Absatz titel="Adresse" text={eintrag.a} />
            <Aktion
              text={oben.includes(eintrag.n) ? '★ Nicht mehr oben in der Liste zeigen' : '☆ Oben in der Liste zeigen'}
              tun={() => aktionen.hefte(eintrag)}
            />
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

// Beginnt bei der gewählten Zeit, sonst bei 8 Uhr
function Zeiten({ gewaehlt, waehlen }) {
  const liste = useRef(null);
  const start = gewaehlt ?? '8:00';
  return (
    <ScrollView ref={liste}>
      <Zeile name="Keine Angabe" gewaehlt={!gewaehlt} waehlen={() => waehlen(null)} />
      {BEGINNZEITEN.map(z => (
        <View key={z} onLayout={z === start ? e => liste.current?.scrollTo({ y: e.nativeEvent.layout.y - 120, animated: false }) : undefined}>
          <Zeile name={`${z} Uhr`} gewaehlt={z === gewaehlt} waehlen={() => waehlen(z)} />
        </View>
      ))}
    </ScrollView>
  );
}

// Erinnerungen an Schultagen. zuhause: gespeicherte Adresse, denn von dort wird gerechnet. waehlen liefert einen Hinweis, wenn iOS nichts erlaubt.
function Schultage({ womit, zuhause, naechste, fehler, waehlen, adresse }) {
  const [hinweis, setHinweis] = useState('');
  const meldung = hinweis || fehler;
  return (
    <>
      <View style={a.trenner} />
      <Absatz titel="🔔 An jedem Schultag erinnern" text="Zehn Minuten, bevor du spätestens losmusst, bekommst du eine Mitteilung. Womit kommst du zur Schule?" />
      {!zuhause ? (
        <>
          <Absatz titel="Deine Adresse fehlt noch" text="Gerechnet wird von zu Hause aus." />
          <Aktion text="Zuhause eintragen" tun={adresse} />
        </>
      ) : [[null, 'Keine Erinnerung'], ['fahrt', 'Mit Bus und Bahn'], ['fuss', 'Zu Fuß'], ['rad', 'Mit dem Fahrrad']].map(([art, name]) => (
        <Zeile key={name} name={name} gewaehlt={art === womit} waehlen={async () => setHinweis(await waehlen(art))} />
      ))}
      {meldung !== '' && <Absatz titel="Noch keine Erinnerung geplant" text={meldung} />}
      {hinweis !== '' && <Aktion text="Einstellungen öffnen" tun={() => Linking.openSettings()} />}
      {womit && naechste && meldung === '' && <Absatz titel="Nächste Erinnerung" text={naechste} />}
      {womit && zuhause && (
        <Absatz
          titel="Gut zu wissen"
          text="Die Zeiten kommen aus dem Fahrplan, Verspätungen siehst du morgens in der App. In den Schulferien und an Feiertagen bleibt es still, bewegliche Ferientage deiner Schule kennt die App aber nicht. Geplant wird jeweils für die nächsten 30 Schultage. Öffne die App also ab und zu, dann geht es weiter."
        />
      )}
    </>
  );
}

export function Schulen({ stadt, oben, gewaehlt, waehlen, einstellen }) {
  const [suche, setSuche] = useState('');
  const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
  const treffer = SCHULEN[stadt.id]
    .filter(s => worte.every(w => `${s.n} ${s.a}`.toLowerCase().includes(w)))
    .sort((x, y) => oben.includes(y.n) - oben.includes(x.n)); // Angeheftete zuerst, sonst alphabetisch
  return (
    <>
      <TextInput
        style={a.suche} value={suche} onChangeText={setSuche} placeholder="Schule oder Straße suchen" placeholderTextColor={TEXT}
        accessibilityLabel="Schule oder Straße suchen" autoCorrect={false} clearButtonMode="while-editing"
      />
      <FlatList
        data={treffer}
        extraData={gewaehlt}
        keyExtractor={s => s.n + s.a}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        renderItem={({ item }) => (
          <Zeile
            name={item.n} unten={item.a} logo={LOGOS[item.l]} gewaehlt={item === gewaehlt}
            waehlen={() => waehlen(item)} einstellen={einstellen && (() => einstellen(item))}
          />
        )}
        ListEmptyComponent={(
          <Absatz
            titel="Keine Schule gefunden"
            text={`In der Liste für ${stadt.name} stehen Gymnasien, Real-, Haupt-, Gesamt- und ähnliche Schulen.`}
          />
        )}
      />
    </>
  );
}

function StadtEinstellungen({ stadt, protokoll, leere }) {
  const [daten, setDaten] = useState(null);
  useEffect(() => {
    let da = true;
    Promise.all([ladeZiele(stadt), ladeLetzte(stadt.id)]).then(([ziele, letzte]) => da && setDaten({ ...ziele, letzte }));
    return () => { da = false; };
  }, [stadt]);
  const eigene = protokoll.filter(e => e.stadt === stadt.id).slice(0, 5);
  const loesche = (was, leer) => {
    leere(stadt, was);
    setDaten({ ...daten, [was]: leer });
  };
  return (
    <ScrollView>
      <Absatz titel="Verkehrsbetrieb" text={`${stadt.betrieb}, Echtzeitdaten über Transitous`} />
      {daten && <Absatz titel="Zuhause" text={daten.zuhause?.name ?? 'Noch keine Adresse'} />}
      {daten?.zuhause && <Aktion text="Adresse löschen" tun={() => loesche('ziel', null)} />}
      {daten && <Absatz titel="Schule" text={daten.schule ? schulname(daten.schule) : 'Noch keine'} />}
      {daten?.schule && <Aktion text="Schule löschen" tun={() => loesche('schule', null)} />}
      {daten?.letzte.length > 0 && <Aktion text="Letzte Ziele löschen" tun={() => loesche('letzte', [])} />}
      <Absatz
        titel="Letzte Störungen"
        text={eigene.length ? ['Nur auf diesem iPhone gespeichert:', ...eigene.map(e => `• ${protokollZeile(e)}`)].join('\n') : 'Keine aufgezeichnet'}
      />
    </ScrollView>
  );
}

// Ohne einstellen (Einführung) gibt es kein Zahnrad
export function Zeile({ name, unten, logo, gewaehlt, waehlen, einstellen }) {
  return (
    <View style={[a.zeile, gewaehlt && a.gewaehlt]}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={unten ? `${name}, ${unten}` : name} accessibilityState={{ selected: Boolean(gewaehlt) }}
        onPress={waehlen} style={({ pressed }) => [a.wahl, pressed && a.gewaehlt]}
      >
        {logo && <Image source={logo} style={a.logo} resizeMode="contain" />}
        <View style={a.flex}>
          <Text style={[a.name, gewaehlt && a.fett]}>{name}</Text>
          {unten && <Text style={a.klein}>{unten}</Text>}
        </View>
      </Pressable>
      {einstellen && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Einstellungen für ${name}`} onPress={einstellen} style={a.rad}>
          <Text style={a.zahnrad} maxFontSizeMultiplier={GROSS}>⚙︎</Text>
        </Pressable>
      )}
    </View>
  );
}

export const Absatz = ({ titel, text }) => (
  <View style={a.absatz}>
    <Text style={[a.name, a.fett, a.navy]}>{titel}</Text>
    <Text style={a.text}>{text}</Text>
  </View>
);
export const Aktion = ({ text, tun }) => (
  <Pressable accessibilityRole="button" onPress={tun} style={({ pressed }) => [a.aktion, pressed && a.gewaehlt]}>
    <Text style={a.aktionText}>{text}</Text>
  </Pressable>
);

const UNTEN = { borderBottomWidth: 1, borderBottomColor: LINIE };
const a = StyleSheet.create({
  flex: { flex: 1 },
  blatt: { flex: 1, backgroundColor: KARTE },
  kopf: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingLeft: 16, paddingRight: 4, ...UNTEN },
  titel: { flex: 1, fontFamily: 'Oswald_500Medium', color: NAVY, fontSize: 24, lineHeight: 36 },
  taste: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  zeichen: { fontSize: 30, lineHeight: 36, color: NAVY },
  suche: { minHeight: 48, margin: 14, paddingHorizontal: 14, borderWidth: 1, borderColor: RAHMEN, color: EINGABE, fontSize: 16 },
  zeile: { flexDirection: 'row', ...UNTEN },
  tag: { alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 9 },
  untereinander: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },
  trenner: { height: 10, backgroundColor: GRAU },
  gewaehlt: { backgroundColor: GOLD_HELL },
  wahl: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 9, paddingLeft: 16, paddingRight: 4 },
  logo: { width: 48, height: 35, backgroundColor: LOGOGRUND },
  name: { fontSize: 16, lineHeight: 22, color: EINGABE },
  fett: { fontWeight: '700' },
  navy: { color: NAVY },
  link: { textDecorationLine: 'underline' },
  klein: { fontSize: 13, lineHeight: 18, color: TEXT },
  rad: { width: 54, alignItems: 'center', justifyContent: 'center' },
  zahnrad: { fontSize: 23, color: NAVY },
  absatz: { paddingHorizontal: 16, paddingVertical: 12, ...UNTEN },
  text: { fontSize: 15, lineHeight: 22, color: TEXT },
  aktion: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, ...UNTEN },
  aktionText: { fontSize: 16, color: NAVY, textDecorationLine: 'underline' },
});
