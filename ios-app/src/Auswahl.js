// Was man auswählt und eingibt, im Fenster und in der Einführung: Stadt, Adresse und Schule
import { memo, useRef } from 'react';
import { FlatList, Image, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { angeheftet, inEinfuehrung, tippt, tu, z } from './ablauf';
import { meldung, zeitIn } from './ansicht';
import { Druck, Eingabe, Kasten, Klein, Knopf, S, Stark, Tipp, Zeichen, trennbar, useGross } from './Bausteine';
import { PULS, sanft, useRuhe } from './bewegung';
import { Kleinbild } from './Buehne';
import { useFarben } from './farben';
import { STAEDTE, alsZiel } from './logik';
import { LOGOS } from './logos';
import { useGroesse } from './Zeichen';

// ---- Stadt. waehle bekommt die Stadt und ihr kleines Bild, damit es von dort aus losfliegen kann. ----
const Stadtzeile = memo(function Stadtzeile({ s, zeit, an, waehle }) {
  const F = useFarben(), ruhe = useRuhe(), bild = useRef(null);
  return (
    <Animated.View style={[{ backgroundColor: an ? F.goldsoft : F.kasten }, !ruhe && sanft('backgroundColor', 200)]}>
      <Druck tief={0.985} onPress={() => waehle(s, bild.current)} accessibilityLabel={`${s.name}, Echtzeitdaten der ${s.betrieb}`} accessibilityState={{ selected: an }} style={[S.zeile, { minHeight: 72 }]}>
        <View ref={bild} collapsable={false} style={{ borderRadius: 12, overflow: 'hidden' }}><Kleinbild stadt={s.id} zeit={zeit} w={88} h={56} /></View>
        <View style={S.wtext}><Stark>{s.name}</Stark><Klein>Echtzeitdaten der {s.betrieb}</Klein></View>
        <Animated.View style={[{ marginRight: -2, opacity: an ? 1 : 0, transform: [{ scale: an ? 1 : 0.8 }] }, !ruhe && sanft(['opacity', 'transform'], 200, 'ease-out')]}><Zeichen name="haken" farbe={F.ink} /></Animated.View>
      </Druck>
    </Animated.View>
  );
});
export const Staedte = ({ gewaehlt, waehle }) => <Kasten>{STAEDTE.map(s => <Stadtzeile key={s.id} s={s} zeit={zeitIn(z.stadt)} an={s.id === gewaehlt.id} waehle={waehle} />)}</Kasten>;

// ---- Adresse ----
export function Vorschlaege({ liste = z.suche.treffer, waehle }) {
  const F = useFarben();
  if (!liste.length) return null;
  return (
    <Kasten>
      {liste.map(t => { const [kopf, ...rest] = t.name.split(', '); return (
        <Druck key={t.name} tief={0.985} onPress={() => waehle(t.name)} accessibilityLabel={t.name} style={S.zeile}>
          <Zeichen name="nadel" farbe={F.ink} /><View style={S.wtext}><Stark>{kopf}</Stark>{rest.length > 0 && <Klein>{rest.join(', ')}</Klein>}</View>
        </Druck>
      ); })}
    </Kasten>
  );
}
export function Zuhausefeld({ fertig, feld }) {
  const { suche } = z, sucht = suche.laeuft === 'hier';
  return (
    <>
      <View ref={feld} style={S.gruppe}>
        <Stark>Deine Adresse zu Hause</Stark>
        <Eingabe name="haus" wert={suche.text} tippt={tippt} placeholder="Straße, Hausnummer, Ort" accessibilityLabel="Deine Adresse zu Hause" returnKeyType="done" onSubmitEditing={fertig} />
        <Vorschlaege waehle={tu.treffer} />
        <Knopf art="neben" name={sucht ? 'neu' : 'nadel'} dreht={sucht} text={sucht ? 'Adresse wird gesucht …' : 'Ich bin gerade zu Hause'} disabled={Boolean(suche.laeuft)} tun={tu.hier} />
        <Klein>Die Adresse wird nur auf diesem iPhone gespeichert. Zum Berechnen geht sie an den Fahrplandienst Transitous.</Klein>
      </View>
      {suche.meldung ? <Tipp {...meldung(suche.meldung, suche.wahl ? 'nadel' : 'warnung')} /> : null}
    </>
  );
}

// ---- Schule: eine lange Liste, darum wächst sie erst beim Rollen ----
const Schulzeile = memo(function Schulzeile({ s, an, stern, erste, letzte }) {
  const F = useFarben(), ruhe = useRuhe(), gross = useGross(), g = useGroesse(24), ecke = (oben, r) => ({ [`border${oben}LeftRadius`]: r, [`border${oben}RightRadius`]: r });
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 16, backgroundColor: an ? F.goldsoft : F.kasten }, erste ? ecke('Top', 12) : { borderTopWidth: 1, borderTopColor: F.line }, letzte && ecke('Bottom', 12)]}>
      <Druck tief={0.985} onPress={() => tu.schule(s)} accessibilityLabel={`${s.n}, ${s.a}`} accessibilityState={{ selected: an }} style={[S.zeile, { flex: 1, paddingRight: 8 }]}>
        {LOGOS[s.l] ? <Image source={LOGOS[s.l]} resizeMode="contain" style={{ width: g, height: g, borderRadius: 4, backgroundColor: '#ffffff' }} /> : <Zeichen name="ranzen" farbe={F.ink} />}
        <View style={S.wtext}><Stark>{gross ? trennbar(s.n) : s.n}</Stark><Klein>{s.a}</Klein></View>
      </Druck>
      <Druck onPress={() => tu.stern(s)} accessibilityLabel={`${s.n} oben in der Liste zeigen`} accessibilityState={{ selected: stern }} style={{ width: 48, height: 48, marginRight: 2, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View key={stern} style={stern && !ruhe ? PULS : null}><Zeichen name="stern" farbe={stern ? F.goldink : F.ink2} fuellung={stern ? '#e3b93f' : undefined} /></Animated.View>
      </Druck>
    </View>
  );
});
export function Schulen({ unten }) {
  const gewaehlt = inEinfuehrung() ? z.eSchule : z.schule, worte = z.schulsuche.toLowerCase().split(/\s+/).filter(Boolean);
  const treffer = z.reihenfolge.filter(s => worte.every(w => `${s.n} ${s.a}`.toLowerCase().includes(w)));
  return (
    <FlatList
      data={treffer} keyExtractor={s => `${s.n}, ${s.a}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={12} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 16, paddingBottom: unten }}
      renderItem={({ item: s, index: i }) => <Schulzeile s={s} an={gewaehlt?.name === alsZiel(s).name} stern={angeheftet(s)} erste={i === 0} letzte={i === treffer.length - 1} />}
      ListEmptyComponent={<View style={{ marginHorizontal: 16 }}><Tipp name="lupe" titel="Keine Schule gefunden" text={`In der Liste für ${z.stadt.name} stehen Gymnasien, Real-, Haupt-, Gesamt- und ähnliche Schulen`} /></View>}
      ListFooterComponent={treffer.length > 0 && <Klein style={{ marginHorizontal: 16, marginTop: 16 }}>Mit Stern steht deine Schule immer oben in der Liste.</Klein>}
    />
  );
}
