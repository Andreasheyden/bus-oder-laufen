// Bausteine der Oberfläche. In jeder Box steht das Symbol an der ersten Linie (16), der Text an der zweiten (56).
import { memo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { abRathaus } from './ablauf';
import { DREHEN, PULS, REIN, sanft, useRuhe } from './bewegung';
import { useFarben } from './farben';
import Ziffern from './Ziffern';
import Zeichen from './Zeichen';

// Oswald ist höher als seine Zeile, iOS schneidet dann oben ab und setzt den Text zu hoch. Deshalb bekommt eine Zeile
// ihre volle Höhe und gibt sie außen wieder ab (oswald), mehrere behalten ihren Abstand und bekommen oben Platz (mehrzeilig).
export const oswald = (fontSize, zeile) => { const lineHeight = Math.ceil(fontSize * 1.5), rand = (zeile - lineHeight) / 2; return { fontFamily: 'Oswald_500Medium', fontSize, lineHeight, marginTop: rand, marginBottom: rand }; };
export const mehrzeilig = (fontSize, lineHeight) => { const rand = (fontSize * 1.482 - lineHeight) / 2; return { fontFamily: 'Oswald_500Medium', fontSize, lineHeight, paddingTop: rand * 2, marginTop: -rand, marginBottom: -rand }; };

export const S = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 24 }, klein: { fontSize: 13, lineHeight: 16 }, stark: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  t: oswald(20, 24), titel: mehrzeilig(32, 40),
  reihe: { flexDirection: 'row', alignItems: 'center', gap: 16 }, wtext: { flex: 1, minWidth: 0 }, gruppe: { gap: 8 }, oben: { flexDirection: 'row', gap: 16 },
  zeile: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingVertical: 8, paddingHorizontal: 16 },
});
export const webseite = (url, sonst = () => {}) => Linking.openURL(abRathaus(url)).catch(sonst);
export const einstellungen = () => Linking.openSettings().catch(() => {});

// Schrift wächst mit der Einstellung des iPhones, in Zeilen und Knöpfen höchstens auf das Doppelte: Sonst brechen lange Wörter mittendrin um
export const Klein = ({ style, ...p }) => { const F = useFarben(); return <Text maxFontSizeMultiplier={2} lineBreakStrategyIOS="push-out" {...p} style={[S.klein, { color: F.ink2 }, style]} />; };
export const Wort = ({ style, ...p }) => { const F = useFarben(); return <Text maxFontSizeMultiplier={2} {...p} style={[S.text, { color: F.ink }, style]} />; };
export const Fliess = ({ style, ...p }) => { const F = useFarben(); return <Text maxFontSizeMultiplier={2.4} {...p} style={[S.text, { color: F.ink2 }, style]} />; };
export const Stark = ({ style, ...p }) => { const F = useFarben(); return <Text maxFontSizeMultiplier={2} {...p} style={[S.stark, { color: F.ink }, style]} />; };
export const Ueberschrift = ({ style, ...p }) => <Stark accessibilityRole="header" {...p} style={style} />;
export const Titel = ({ style, ...p }) => { const F = useFarben(); return <Text accessibilityRole="header" maxFontSizeMultiplier={1.6} lineBreakStrategyIOS="push-out" {...p} style={[S.titel, { color: F.ink }, style]} />; };

// Alles Antippbare gibt unter dem Finger ein wenig nach
const Fuehlbar = Animated.createAnimatedComponent(Pressable);
export function Druck({ style, tief = 0.97, disabled, role = 'button', ...p }) {
  const [an, setAn] = useState(false), ruhe = useRuhe();
  return <Fuehlbar accessibilityRole={role} disabled={disabled} onPressIn={() => setAn(true)} onPressOut={() => setAn(false)} {...p} style={[style, { transform: [{ scale: an && !ruhe ? tief : 1 }] }, disabled && { opacity: 0.6 }, !ruhe && sanft('transform', 150, 'ease-out')]} />;
}
// Dreht sich, solange etwas läuft
export const Kreist = ({ an, children }) => { const ruhe = useRuhe(); return <Animated.View style={an && !ruhe ? DREHEN : { transform: [{ rotate: '0deg' }] }}>{children}</Animated.View>; };
export const Rein = ({ warte = 0, style, ...p }) => { const ruhe = useRuhe(); return <Animated.View {...p} style={[style, !ruhe && REIN, !ruhe && warte > 0 && { animationDelay: warte }]} />; };

// Zwei Fassungen übereinander, eine davon ist zu sehen
export function Wechsel({ zweite, a, b, style }) {
  const ruhe = useRuhe(), lage = (da, gross) => [{ opacity: da ? 1 : 0, transform: [{ scale: da ? 1 : gross }] }, !ruhe && sanft(['opacity', 'transform'], 200, 'ease-out')];
  return (
    <View style={style}>
      <Animated.View style={lage(!zweite, 1)}>{a}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: 'left' }, lage(zweite, 0.8)]}>{b}</Animated.View>
    </View>
  );
}

// ---- Knöpfe. art: haupt, neben (Rahmen), still (nur Text) ----
export function Knopf({ name, text, art = 'haupt', dreht, fertig, fertigText, disabled, tun, ...p }) {
  const F = useFarben(), ruhe = useRuhe(), farbe = art === 'haupt' ? F.aufknopf : F.ink;
  const inhalt = (bild, wort, kreist) => <View style={S.reihe}><Kreist an={kreist}><Zeichen name={bild} farbe={farbe} /></Kreist><Stark style={[S.wtext, { color: farbe }]} lineBreakStrategyIOS="push-out">{wort}</Stark></View>;
  return (
    <Druck
      {...p} onPress={tun} disabled={disabled} accessibilityLabel={fertig ? fertigText : text}
      style={[{ minHeight: art === 'still' ? 48 : 56, paddingVertical: art === 'still' ? 4 : 8, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center' }, art === 'haupt' && { backgroundColor: F.knopf }, art === 'neben' && { backgroundColor: F.card, borderWidth: 2, borderColor: F.ink, paddingHorizontal: 14 }]}
    >
      <Animated.View style={fertig && !ruhe ? PULS : null}>{fertigText ? <Wechsel zweite={Boolean(fertig)} a={inhalt(name, text)} b={inhalt('haken', fertigText)} /> : inhalt(name, text, dreht)}</Animated.View>
    </Druck>
  );
}

// ---- Umschalter: Die Fläche gleitet, der Text bleibt stehen. wahl: [[wert, Text]] ----
export function Segment({ wahl, gewaehlt, waehle, name }) {
  const F = useFarben(), ruhe = useRuhe(), [breite, setBreite] = useState(0), i = wahl.findIndex(([w]) => w === gewaehlt), b = (breite - 8) / wahl.length;
  return (
    <View onLayout={e => setBreite(e.nativeEvent.layout.width)} accessibilityLabel={name} style={{ flexDirection: 'row', minHeight: 48, borderRadius: 12, backgroundColor: F.feld }}>
      {breite > 0 && <Animated.View style={[{ position: 'absolute', top: 4, bottom: 4, left: 4, width: b, borderRadius: 8, backgroundColor: F.gleit, boxShadow: '0 1px 3px rgba(0,0,64,0.16)', opacity: i < 0 ? 0 : 1, transform: [{ translateX: b * Math.max(0, i) }] }, !ruhe && sanft(['transform', 'opacity'], 200)]} />}
      {wahl.map(([w, text], n) => (
        <Druck key={w} onPress={() => waehle(w)} accessibilityLabel={text} accessibilityState={{ selected: w === gewaehlt }} style={{ flex: 1, minHeight: 48, paddingVertical: 8, paddingLeft: n ? 4 : 8, paddingRight: n < wahl.length - 1 ? 4 : 8, justifyContent: 'center' }}>
          <Text maxFontSizeMultiplier={1.5} lineBreakStrategyIOS="push-out" style={{ fontSize: 16, lineHeight: 20, fontWeight: '600', textAlign: 'center', color: w === gewaehlt ? F.ink : F.ink2 }}>{text}</Text>
        </Druck>
      ))}
    </View>
  );
}

// ---- Hinweis in einer Box. art: '' neutral, 'gelb', 'rot'. link: { text, url } oder { text, einstellungen: true } ----
export const Tipp = memo(function Tipp({ name, titel, text, art, link }) {
  const F = useFarben(), [grund, farbe] = art === 'gelb' ? [F.goldsoft, F.goldink] : art === 'rot' ? [F.badsoft, F.bad] : [F.kasten, F.ink];
  return (
    <Rein style={[S.reihe, { minHeight: 64, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 12, backgroundColor: grund }]}>
      <Zeichen name={name} farbe={farbe} />
      <View style={S.wtext}>
        <View accessible accessibilityLabel={[titel, text].filter(Boolean).join(', ')}>
          <Stark style={{ color: farbe }} lineBreakStrategyIOS="push-out">{titel}</Stark>
          {text ? <Klein style={{ color: farbe }}>{text}</Klein> : null}
        </View>
        {link ? <Druck role={link.url ? 'link' : 'button'} accessibilityLabel={link.text} onPress={() => (link.url ? webseite(link.url) : einstellungen())} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Stark style={{ color: farbe, textDecorationLine: 'underline' }}>{link.text}</Stark></Druck> : null}
      </View>
    </Rein>
  );
});
export function Marke({ gut, knapp, text }) {
  const F = useFarben(), farbe = knapp ? F.goldink : F.ok;
  return <Rein style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24, paddingVertical: 4, paddingLeft: gut ? 4 : 8, paddingRight: 8, borderRadius: 8, backgroundColor: knapp ? F.goldsoft : F.oksoft }}>{gut && <Zeichen name="haken" farbe={farbe} gross={16} />}<Klein style={{ color: farbe, fontWeight: '600', flexShrink: 1 }}>{text}</Klein></Rein>;
}

// ---- Kästen und Zeilen ----
export function Kasten({ children, style }) {
  const F = useFarben(), kinder = [children].flat(3).filter(Boolean);
  return <View style={[{ borderRadius: 12, overflow: 'hidden', backgroundColor: F.kasten }, style]}>{kinder.map((k, i) => <View key={k.key ?? i} style={i ? { borderTopWidth: 1, borderTopColor: F.line } : null}>{k}</View>)}</View>;
}
// Eine Zeile zum Antippen: Symbol, Text, Wert und Pfeil
// Bei sehr großer Schrift ist neben dem Titel kein Platz mehr, dann steht alles untereinander
export const useGross = () => useWindowDimensions().fontScale > 1.5;
// Dann bekommen auch lange Schulnamen eine Trennstelle, sonst bricht „Liebfrauenschule“ irgendwo im Wort um
export const trennbar = name => name.replace(/([a-zäöüß]{7,})(schule|gymnasium|straße|zentrum|stufe|liche)/gi, '$1\u00ad$2');
export function Zeile({ name, titel, wert, klein, tun, ende = 'rechts', ...p }) {
  const F = useFarben(), gross = useGross();
  return (
    <Druck tief={0.985} onPress={tun} accessibilityLabel={[titel, wert, klein].filter(Boolean).join(', ')} {...p} style={S.zeile}>
      {name && <Zeichen name={name} farbe={F.ink} />}
      <View style={S.wtext}><Wort>{titel}</Wort>{wert && gross ? <Stark>{wert}</Stark> : null}{klein ? <Klein>{klein}</Klein> : null}</View>
      {wert && !gross ? <Stark style={{ flexShrink: 1, textAlign: 'right' }}>{wert}</Stark> : null}
      {ende && <Zeichen name={ende} farbe={F.blass} gross={20} />}
    </Druck>
  );
}
// Ohne alignSelf setzt React Native den Schalter an den oberen Rand der Zeile
export const Schalter = ({ an, name, tun }) => { const F = useFarben(); return <Switch style={{ alignSelf: 'center' }} value={an} onValueChange={tun} accessibilityLabel={name} trackColor={{ false: F.leer, true: F.dunkel ? '#e3b93f' : '#2e9e5b' }} ios_backgroundColor={F.leer} />; };
// Klappt weich auf. Der Inhalt entsteht erst beim ersten Öffnen.
export function Klappe({ auf, children }) {
  const ruhe = useRuhe(), [h, setH] = useState(0), [war, setWar] = useState(auf);
  if (auf && !war) setWar(true);
  return (
    <Animated.View style={[{ height: auf ? h : 0, overflow: 'hidden' }, !ruhe && sanft('height', 200)]} accessibilityElementsHidden={!auf} pointerEvents={auf ? 'auto' : 'none'}>
      {war && <View style={{ position: 'absolute', left: 0, right: 0, top: 0 }} onLayout={e => setH(e.nativeEvent.layout.height)}>{children}</View>}
    </Animated.View>
  );
}
export function Pfeil({ auf, farbe }) {
  const ruhe = useRuhe();
  return <Animated.View style={[{ transform: [{ rotate: auf ? '180deg' : '0deg' }] }, !ruhe && sanft('transform', 200)]}><Zeichen name="pfeil" farbe={farbe} gross={20} /></Animated.View>;
}

// ---- Platzhalter, über die ein Glanz läuft, solange etwas geladen wird ----
const GLANZ = { animationName: { from: { transform: [{ translateX: '-100%' }] }, '60%': { transform: [{ translateX: '100%' }] }, to: { transform: [{ translateX: '100%' }] } }, animationDuration: 1500, animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite' };
export function Balken({ w, h, farbe, glanz, warte = 0, style }) {
  const F = useFarben(), ruhe = useRuhe(), hell = glanz ?? F.glanz;
  return (
    <View style={[{ width: w, height: h, borderRadius: Math.min(8, h / 2), overflow: 'hidden', backgroundColor: farbe ?? F.leer }, style]}>
      {!ruhe && <Animated.View style={[StyleSheet.absoluteFill, { backgroundImage: `linear-gradient(90deg, ${hell.replace(/[\d.]+\)$/, '0)')}, ${hell}, ${hell.replace(/[\d.]+\)$/, '0)')})` }, GLANZ, { animationDelay: warte }]} />}
    </View>
  );
}
export const Warteliste = ({ breiten, zeit = true }) => <View accessibilityElementsHidden><Kasten>{breiten.map((b, i) => <View key={i} style={[S.reihe, { minHeight: 64, paddingVertical: 8, paddingHorizontal: 16 }]}><Balken w={24} h={24} warte={i * 120} /><Balken w={b} h={16} warte={i * 120} />{zeit && <Balken w={52} h={16} warte={i * 120} style={{ marginLeft: 'auto' }} />}</View>)}</Kasten></View>;

// ---- Textfeld mit Symbol und Kreuz zum Leeren ----
export function Eingabe({ name, wert, tippt, feldRef, ...p }) {
  const F = useFarben(), [an, setAn] = useState(false);
  return (
    <View style={{ borderRadius: 15, margin: -3, borderWidth: 3, borderColor: an ? '#e3b93f' : 'transparent' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56, paddingLeft: 14, borderRadius: 12, borderWidth: 2, borderColor: F.ink, backgroundColor: F.card }}>
        <Zeichen name={name} farbe={F.ink} />
        <TextInput
          ref={feldRef} value={wert} onChangeText={tippt} onFocus={() => setAn(true)} onBlur={() => setAn(false)} placeholderTextColor={F.ink2} selectionColor={F.ink} keyboardAppearance={F.dunkel ? 'dark' : 'light'}
          autoCorrect={false} spellCheck={false} autoComplete="off" {...p} style={{ flex: 1, minHeight: 52, paddingVertical: 8, fontSize: 16, color: F.ink }}
        />
        {wert ? <Druck accessibilityLabel="Eingabe löschen" onPress={() => tippt('')} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Zeichen name="kreuz" farbe={F.ink2} gross={20} /></Druck> : <View style={{ width: 0 }} />}
      </View>
    </View>
  );
}
export { Ziffern, Zeichen };
