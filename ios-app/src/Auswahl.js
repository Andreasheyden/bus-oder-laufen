import { useEffect, useRef, useState } from 'react';
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BEGINNZEITEN, protokollZeile, schulname, STAEDTE } from './logik';
import { LOGOS } from './logos';
import SCHULEN from './schulen.json';
import { ladeLetzte, ladeZiele } from './speicher';
import UeberApp from './UeberApp';

export const schulenIn = stadt => SCHULEN[stadt.id];

// Auswahl von Stadt und Schule samt Einstellungen. ansicht: { art: 'staedte' | 'stadt' | 'schulen' | 'schule' | 'beginn' | 'ueber', eintrag }
export default function Auswahl({ ansicht, setAnsicht, stadt, oben, eigene, beginn, protokoll, rand, aktionen }) {
  const zuletzt = useRef(null); // hält den Inhalt, während das Blatt nach unten gleitet
  if (ansicht) zuletzt.current = ansicht;
  const { art, eintrag } = ansicht ?? zuletzt.current ?? {};
  const zu = () => setAnsicht(null);
  const titel = { staedte: 'Stadt wählen', schulen: 'Deine Schule', beginn: 'Schulbeginn', stadt: eintrag?.name, schule: eintrag?.n, ueber: 'Über die App' }[art];
  const zurueck = { stadt: 'staedte', schule: 'schulen' }[art];
  return (
    <Modal visible={Boolean(ansicht)} animationType="slide" presentationStyle="pageSheet" onRequestClose={zu}>
      <View style={[a.blatt, { paddingBottom: rand.bottom }]}>
        <View style={a.kopf}>
          {zurueck && (
            <Pressable accessibilityRole="button" accessibilityLabel="Zurück" onPress={() => setAnsicht({ art: zurueck })} style={a.taste}>
              <Text style={a.zeichen} maxFontSizeMultiplier={1.1}>‹</Text>
            </Pressable>
          )}
          <Text style={a.titel} accessibilityRole="header">{titel}</Text>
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
            <Absatz titel="Wann beginnt die Schule?" text="An Schultagen siehst du dann, wie viel Zeit dir bis dahin bleibt." />
            {beginn && <Aktion text="Schulbeginn löschen" tun={() => aktionen.waehleBeginn(null)} />}
            {BEGINNZEITEN.map(z => <Zeile key={z} name={`${z} Uhr`} gewaehlt={z === beginn} waehlen={() => aktionen.waehleBeginn(z)} />)}
          </ScrollView>
        )}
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

export function Schulen({ stadt, oben, gewaehlt, waehlen, einstellen }) {
  const [suche, setSuche] = useState('');
  const worte = suche.toLowerCase().split(/\s+/).filter(Boolean);
  const treffer = SCHULEN[stadt.id]
    .filter(s => worte.every(w => `${s.n} ${s.a}`.toLowerCase().includes(w)))
    .sort((x, y) => oben.includes(y.n) - oben.includes(x.n)); // Angeheftete zuerst, sonst alphabetisch
  return (
    <>
      <TextInput
        style={a.suche} value={suche} onChangeText={setSuche} placeholder="Schule oder Straße suchen" placeholderTextColor="#666"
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
          <Text style={a.zahnrad}>⚙︎</Text>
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

const NAVY = '#000040';
const LINIE = { borderBottomWidth: 1, borderBottomColor: '#d3dadd' };
const a = StyleSheet.create({
  flex: { flex: 1 },
  blatt: { flex: 1, backgroundColor: '#fff' },
  kopf: { flexDirection: 'row', alignItems: 'center', minHeight: 60, paddingLeft: 16, paddingRight: 4, ...LINIE },
  titel: { flex: 1, fontFamily: 'Oswald_500Medium', color: NAVY, fontSize: 24, lineHeight: 36 },
  taste: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  zeichen: { fontSize: 30, lineHeight: 36, color: NAVY },
  suche: { minHeight: 48, margin: 14, paddingHorizontal: 14, borderWidth: 1, borderColor: '#7d878c', color: '#222', fontSize: 16 },
  zeile: { flexDirection: 'row', ...LINIE },
  gewaehlt: { backgroundColor: '#f3ebd3' },
  wahl: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 9, paddingLeft: 16, paddingRight: 4 },
  logo: { width: 48, height: 35 },
  name: { fontSize: 16, lineHeight: 22, color: '#222' },
  fett: { fontWeight: '700' },
  navy: { color: NAVY },
  klein: { fontSize: 13, lineHeight: 18, color: '#505050' },
  rad: { width: 54, alignItems: 'center', justifyContent: 'center' },
  zahnrad: { fontSize: 23, color: NAVY },
  absatz: { paddingHorizontal: 16, paddingVertical: 12, ...LINIE },
  text: { fontSize: 15, lineHeight: 22, color: '#505050' },
  aktion: { minHeight: 50, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 10, ...LINIE },
  aktionText: { fontSize: 16, color: NAVY, textDecorationLine: 'underline' },
});
