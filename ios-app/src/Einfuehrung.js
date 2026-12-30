// Einführung in vier Schritten: Nutzen, Stadt und Standort, Zuhause und Schule, Erinnerungen
import { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Staedte, Zuhausefeld } from './Auswahl';
import { eStadtWahl, eWeiter, male, oeffne, tu, z } from './ablauf';
import { meldung, zeitIn } from './ansicht';
import { Druck, Fliess, Klein, Knopf, S, Stark, Tipp, Titel, Zeichen, trennbar, useGross } from './Bausteine';
import { fuehle, istRuhe } from './bewegung';
import { Kleinbild, Vordergrund } from './Buehne';
import { useFarben } from './farben';
import { schulname } from './logik';

const NUTZEN = [
  ['bus', 'Bus und Bahn live', 'Echte Abfahrten mit Verspätungen für Berlin, Bonn, Frankfurt, Köln, München, Nürnberg und Stuttgart'],
  ['gehen', 'Lohnt sich das Warten?', 'Die App vergleicht mit dem Fußweg und warnt dich bei Regen'],
  ['uhr', 'Rechtzeitig los', 'Ein Countdown zeigt, wann du losgehen musst'],
  ['schloss', 'Kostenlos und ohne Konto', 'Keine Werbung. Deine Ziele bleiben auf diesem iPhone'],
];
const ERINNERUNG = [
  ['glocke', 'Für die nächste Bahn', 'Schalte „Ans Losgehen erinnern“ ein. Du bekommst eine Mitteilung, und auf dem Sperrbildschirm läuft ein Countdown'],
  ['ranzen', 'An jedem Schultag', 'Trägst du deinen Schulbeginn ein, erinnert dich die App auf Wunsch jeden Morgen, bevor du losmusst'],
  ['mond', 'Sonst bleibt es still', 'Keine Werbung und keine anderen Mitteilungen'],
];
function Punkte({ liste }) {
  const F = useFarben();
  return <View style={{ gap: 16 }}>{liste.map(([name, titel, text]) => <View key={name} accessible accessibilityLabel={`${titel}, ${text}`} style={{ flexDirection: 'row', gap: 16, paddingHorizontal: 16 }}><Zeichen name={name} farbe={F.ink} /><View style={[S.wtext, { gap: 4 }]}><Stark>{titel}</Stark><Klein>{text}</Klein></View></View>)}</View>;
}
const Knoepfe = ({ children, zurueck = true }) => <View style={S.gruppe}>{children}{zurueck && <Knopf art="still" name="rueck" text="Zurück" tun={tu.ezurueck} />}</View>;

export const Schritt1 = () => <><Punkte liste={NUTZEN} /><Knoepfe zurueck={false}><Knopf name="vor" text="Weiter" tun={eWeiter} /></Knoepfe></>;

export function Schritt2() {
  const { eStandort: o } = z, laeuft = o === 'laeuft';
  return (
    <>
      <Titel>In welcher Stadt bist du?</Titel>
      <Staedte gewaehlt={z.eStadt} waehle={fliege} />
      {o && !laeuft ? <Tipp {...meldung(o.text, 'nadelaus')} link={o.gesperrt && { text: 'Einstellungen öffnen', einstellungen: true }} />
        : <Tipp name="nadel" titel="Bitte gib deinen Standort frei" text="Die App vergleicht die Wege ab dort, wo du gerade bist. Nach „Weiter“ fragt dein iPhone danach. Der Standort wird nicht gespeichert." />}
      <Knoepfe><Knopf name={laeuft ? 'neu' : 'vor'} dreht={laeuft} disabled={laeuft} text={laeuft ? 'Standort wird abgefragt …' : o ? 'Trotzdem weiter' : 'Weiter'} tun={eWeiter} /></Knoepfe>
    </>
  );
}

export function Schritt3({ feld }) {
  const F = useFarben(), gross = useGross(), { eSchule, suche } = z, sucht = suche.laeuft === 'suche', letzter = z.schritte === 3;
  return (
    <>
      <View style={S.gruppe}><Titel>Zuhause und Schule</Titel><Fliess>Dann schlägt dir die App gleich das passende Ziel vor. Beides ist freiwillig und lässt sich später ändern.</Fliess></View>
      <Zuhausefeld feld={feld} />
      <View style={S.gruppe}>
        <Stark>Deine Schule</Stark>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Druck onPress={() => { if (!z.suche.laeuft) oeffne('schule'); }} disabled={Boolean(suche.laeuft)} accessibilityLabel={eSchule ? `Schule ändern, ${schulname(eSchule)}` : 'Schule auswählen'} style={[S.reihe, { flex: 1, minHeight: 56, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 12, borderWidth: 2, borderColor: F.ink, backgroundColor: F.card }]}>
            <Zeichen name="ranzen" farbe={F.ink} /><Fliess maxFontSizeMultiplier={2} style={[S.wtext, { color: F.ink }]}>{!eSchule ? 'Schule auswählen' : gross ? trennbar(schulname(eSchule)) : schulname(eSchule)}</Fliess><Zeichen name="rechts" farbe={F.blass} gross={20} />
          </Druck>
          {eSchule && <Druck onPress={tu.eschuleweg} accessibilityLabel="Schule entfernen" style={{ width: 56, minHeight: 56, borderRadius: 12, borderWidth: 2, borderColor: F.line, alignItems: 'center', justifyContent: 'center' }}><Zeichen name="kreuz" farbe={F.ink} gross={20} /></Druck>}
        </View>
      </View>
      <Knoepfe><Knopf name={sucht ? 'neu' : letzter ? 'haken' : 'vor'} dreht={sucht} disabled={Boolean(suche.laeuft)} text={sucht ? 'Adresse wird gesucht …' : letzter ? 'Fertig' : 'Weiter'} tun={eWeiter} /></Knoepfe>
    </>
  );
}

export const Schritt4 = () => (
  <>
    <View style={S.gruppe}><Titel>Rechtzeitig losgehen?</Titel><Fliess>Auf Wunsch erinnert dich die App, wenn es Zeit ist.</Fliess></View>
    <Punkte liste={ERINNERUNG} />
    <Knoepfe><Knopf name="glocke" text="Erinnerungen erlauben" tun={eWeiter} /><Knopf art="still" name="uhr" text="Später" tun={tu.espaeter} /></Knoepfe>
  </>
);

// ---- Stadt antippen: Ihr kleines Bild fliegt im Bogen auf die Bühne und wird dort groß ----
let starte = null;
function fliege(s, bild) {
  if (s.id === z.eStadt.id) return;
  fuehle.wahl();
  if (istRuhe() || !bild || !starte) { eStadtWahl(s); return male(); }
  bild.measureInWindow((x, y, w, h) => starte(s, { x, y, w, h }));
}
// unten: Unterkante der Bühne im Fenster, hell: Farbe des Himmels
export function Flug({ unten, hell }) {
  const { width: b, height: hoch } = useWindowDimensions(), [f, setF] = useState(null), t = useSharedValue(0), da = useSharedValue(1);
  const H = Math.min(240, b * 240 / 390);
  useEffect(() => { starte = (s, von) => {
    if (unten.current < 40 || von.y + von.h < 0) { eStadtWahl(s); return male(); } // Bühne nicht zu sehen
    z.eBild = z.eBild ?? z.eStadt; eStadtWahl(s); male();
    t.value = 0; da.value = 1;
    setF({ s, von, nr: Date.now(), nach: unten.current });
  }; return () => { starte = null; }; });
  useEffect(() => {
    if (!f) return;
    const weg = nr => setF(v => (v?.nr === nr ? null : v)), an = nr => { if (nr === f.nr) { z.eBild = null; male(); } };
    t.value = withTiming(1, { duration: 480, easing: Easing.bezier(0.45, 0, 0.2, 1) }, ok => { 'worklet'; if (!ok) return; scheduleOnRN(an, f.nr); da.value = withDelay(400, withTiming(0, { duration: 200 }, fertig => { 'worklet'; if (fertig) scheduleOnRN(weg, f.nr); })); });
  }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  const wo = f && { x0: f.von.x + f.von.w / 2, y0: f.von.y + f.von.h / 2, x1: b / 2, y1: f.nach - H / 2, k0: f.von.h / H };
  const lage = useAnimatedStyle(() => {
    if (!wo) return {};
    const q = t.value, k = wo.k0 ** (1 - q), mx = (wo.x0 + wo.x1) / 2 + (wo.y0 - wo.y1) * 0.3, my = (wo.y0 + wo.y1) / 2 + 24, p = (a, m, e) => (1 - q) ** 2 * a + 2 * q * (1 - q) * m + q * q * e;
    return { borderRadius: 12 / k * (1 - q), transform: [{ translateX: p(wo.x0, mx, wo.x1) - b * k / 2 }, { translateY: p(wo.y0, my, wo.y1) - H * k / 2 }, { scale: k }] };
  });
  // Das Blatt liegt 24 Punkte über der Bühne, darum endet das Bild am Ziel etwas früher
  const rahmen = useAnimatedStyle(() => { if (!wo) return {}; const q = t.value, k = wo.k0 ** (1 - q), my = (wo.y0 + wo.y1) / 2 + 24; return { opacity: da.value, height: (1 - q) ** 2 * wo.y0 + 2 * q * (1 - q) * my + q * q * wo.y1 + H * k / 2 - 24 * q }; });
  if (!f) return null;
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: b, height: hoch }} pointerEvents="none" accessibilityElementsHidden>
      <Animated.View key={f.nr} style={[{ position: 'absolute', left: 0, top: 0, width: b, overflow: 'hidden' }, rahmen]}>
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: b, height: H, overflow: 'hidden', transformOrigin: [0, 0, 0] }, lage]}><Kleinbild stadt={f.s.id} zeit={zeitIn(f.s)} breite={b * 240 / H} w={b} h={H} /></Animated.View>
      </Animated.View>
      <View style={{ position: 'absolute', left: 0, top: f.nach, width: b, height: 0 }}><Vordergrund b={b} hell={hell} /></View>
    </View>
  );
}
