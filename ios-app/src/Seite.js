// Die Hauptseite: oben die Straße mit der Empfehlung, darunter ein Blatt mit allen Wegen. Aufbau und Maße wie in der Web-App.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, Keyboard, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { version } from '../package.json';
import { abbrechen, devRest, empfehlung, erinnere, inEinfuehrung, istZiel, oeffne, planMorgen, stand, strasse, tu, useSekunde, vergissErinnerung, z, zielart, darfSchliessen } from './ablauf';
import { WARTETEXTE, RENNER, ankunftsliste, ansage, bild, devUhr, einstellungstext, hauptknopf, hinweise, kopf, linieText, marke, meldung, morgenHeute, planliste, standzeile, zielname } from './ansicht';
import { Balken, Druck, Fliess, Kasten, Klappe, Klein, Knopf, Kreist, Marke, Pfeil, Rein, S, Schalter, Segment, Stark, Tipp, Ueberschrift, Warteliste, Wechsel, Wort, Zeichen, Zeile, Ziffern, mehrzeilig, oswald, useGross, webseite } from './Bausteine';
import { PULS, film, sanft, useRuhe } from './bewegung';
import Buehne, { platzUnten } from './Buehne';
import { Flug, Schritt1, Schritt2, Schritt3, Schritt4 } from './Einfuehrung';
import { AUSGESCHALTET } from './erinnerung';
import { useFarben } from './farben';
import { uhr } from './logik';
import { regie } from './regie';
import { GOLD, NAVY, STR, himmel, himmelfarbe } from './stadtbild';

const OBEN = 64; // Kopfzeile und Abstand, darunter beginnt der Text auf der Bühne
const REIHE = ['p1', 'p2', 'p3', 'p4', 'pw', 'pd', 'pz'];
strasse.fahren = () => regie('fahren');
strasse.anhalten = () => regie('anhalten');

// ---- Texte auf der Bühne wechseln als Gruppe, Zeile für Zeile ----
const GEHT = film({ opacity: 1, transform: [{ translateY: 0 }] }, { opacity: 0, transform: [{ translateY: 8 }] }, 150, 'ease-in');
const KOMMT = [0, 1, 2].map(i => film({ opacity: 0, transform: [{ translateY: 8 }] }, { opacity: 1, transform: [{ translateY: 0 }] }, 300, 'ease-out', { animationDelay: 100 + i * 30 }));
const PUNKT = { animationName: { from: { opacity: 0.45, transform: [{ translateY: 0 }] }, to: { opacity: 1, transform: [{ translateY: -8 }] } }, animationDuration: 700, animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationDirection: 'alternate' };

const ZAHL = { ...oswald(88, 96), letterSpacing: -1 };
function Zahl({ zahl, laeuft, tief, farbe, messe }) {
  useSekunde();
  const jetzt = laeuft ? stand()?.wert || (empfehlung() ? uhr(empfehlung().zeiten.abfahrt) : zahl) : zahl, [, wert, min] = jetzt.match(/^(\d+)( min)$/) ?? [, jetzt];
  const schrift = { ...ZAHL, color: farbe };
  if (!/\d/.test(wert)) return <Text maxFontSizeMultiplier={1.1} numberOfLines={1} adjustsFontSizeToFit onTextLayout={messe && (e => messe({ breite: e.nativeEvent.lines[0]?.width ?? 0, hoehe: 96 }))} style={[schrift, { marginLeft: -2 }, tief && { marginBottom: ZAHL.marginBottom + 16 }]}>{wert}</Text>;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', alignSelf: 'flex-start', marginLeft: -2 }} onLayout={messe && (e => messe({ breite: e.nativeEvent.layout.width, hoehe: e.nativeEvent.layout.height }))}>
      <Ziffern maxFontSizeMultiplier={1.1} style={schrift}>{wert}</Ziffern>
      {min && <Text maxFontSizeMultiplier={1.1} style={[oswald(32, 40), { color: farbe }]}>{'\u00a0min'}</Text>}
    </View>
  );
}
// Mehrere Texte an derselben Stelle, einer davon ist zu sehen
export function Wandel({ texte, da, stil }) {
  const ruhe = useRuhe();
  return (
    <View>
      {texte.map((t, i) => (
        <Animated.View key={i} style={[i !== da && StyleSheet.absoluteFill, { opacity: i === da ? 1 : 0, transform: [{ translateY: i === da ? 0 : i < da ? -8 : 8 }] }, !ruhe && sanft(['opacity', 'transform'], i === da ? 250 : 180, i === da ? 'ease-out' : 'ease-in', i === da ? 100 : 0)]} accessibilityElementsHidden={i !== da}>
          <Text style={stil}>{t}</Text>
        </Animated.View>
      ))}
    </View>
  );
}
function Heldtext({ held, farbe, geht, melde }) {
  const { k, titel, gold, zahl, warten, dazu, tief, laeuft } = held, { fontScale } = useWindowDimensions(), ruhe = useRuhe(), start = k === 'start', stark = [S.stark, { color: farbe }];
  // Wie weit jede Zeile reicht, für Sonne, Mond und Sterne. Die Zeile unter der Zahl hat bis zu zwei Teile, die in ihrem Kasten liegen
  const lagen = useRef({}), merke = (id, neu) => {
    const alle = lagen.current; alle[id] = { ...alle[id], ...neu };
    melde?.(Object.values(alle).flatMap(l => { const kasten = l.in ? alle[l.in] : { x: 0, y: 0 }; return l.y == null || kasten?.y == null ? [] : (l.zeilen ?? []).map(t => ({ rechts: 16 + kasten.x + l.x + t.rechts, mitte: kasten.y + l.y + t.mitte, groesse: t.groesse })); }));
  };
  const ort = (id, kasten) => e => { const { x, y } = e.nativeEvent.layout; merke(id, { x, y, in: kasten }); };
  const schrift = (id, groesse) => e => merke(id, { zeilen: e.breite ? [{ rechts: e.breite, mitte: e.hoehe / 2, groesse }] : e.nativeEvent.lines.map(t => ({ rechts: t.x + t.width, mitte: t.y + t.height / 2, groesse })) });
  const film = i => !ruhe && (geht ? GEHT : KOMMT[i]);
  return (
    <>
      <Animated.View style={film(0)} onLayout={ort('titel')}>
        <Animated.View style={[gold && { alignSelf: 'flex-start', marginLeft: -8, paddingHorizontal: 8, borderRadius: 8, backgroundColor: GOLD }, start && { marginBottom: 8 }, gold && !ruhe && !geht && [PULS, { animationDelay: 300 }]]}>
          <Text maxFontSizeMultiplier={start ? 1.2 : 1.6} lineBreakStrategyIOS="push-out" onTextLayout={schrift('titel', start ? 48 : 32)} style={[S.titel, { color: gold ? NAVY : farbe }, start && mehrzeilig(48, 56)]}>{linieText(titel)}</Text>
        </Animated.View>
      </Animated.View>
      {warten ? <>
        <Animated.View style={[{ flexDirection: 'row', alignItems: 'center', gap: 16, height: 96 }, film(1)]}>{[0, 150, 300].map(t => <Animated.View key={t} style={[{ width: 16, height: 16, borderRadius: 8, backgroundColor: farbe }, !ruhe && PUNKT, !ruhe && { animationDelay: t }]} />)}</Animated.View>
        <Animated.View style={film(2)}><Wandel texte={WARTETEXTE} da={geht ? 1 : z.warteText} stil={stark} /></Animated.View>
      </> : zahl ? <Animated.View style={film(1)} onLayout={ort('zahl')}><Zahl zahl={zahl} laeuft={laeuft && !geht} tief={tief} farbe={farbe} messe={schrift('zahl', 88)} /></Animated.View> : null}
      {dazu ? (
        <Animated.View style={[{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 4 }, film(start ? 1 : 2)]} onLayout={ort('dazu')}>
          {[dazu].flat().map((t, i) => <Text key={i} maxFontSizeMultiplier={2.4} lineBreakStrategyIOS="push-out" onLayout={ort(`teil${i}`, 'dazu')} onTextLayout={schrift(`teil${i}`, 16)} style={[stark, start && { maxWidth: 245 * Math.min(2.4, fontScale) }]}>{linieText(t)}</Text>)}
        </Animated.View>
      ) : null}
    </>
  );
}
// Dieselbe Lage gleicht sich an, eine andere blendet über
function Held({ held, farbe, oben, melde }) {
  const ruhe = useRuhe(), k = held?.k, letzter = useRef(held), [s, setS] = useState({ k, nr: 0, alt: null }), hoch = useRef(0), zeilen = useRef([]);
  if (s.k !== k) setS({ k, nr: s.nr + 1, alt: ruhe || !letzter.current ? null : { held: letzter.current, nr: s.nr } });
  useEffect(() => { letzter.current = held; });
  useEffect(() => { if (!s.alt) return; const t = setTimeout(() => setS(v => ({ ...v, alt: null })), 170); return () => clearTimeout(t); }, [s.nr]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!held) melde({ hoch: 0, zeilen: [] }); }, [held === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const sage = () => melde({ hoch: hoch.current, zeilen: zeilen.current });
  return (
    <View style={{ position: 'absolute', left: 16, right: 16, top: oben }} pointerEvents="none">
      {s.alt && <View key={s.alt.nr} style={{ position: 'absolute', left: 0, right: 0, top: s.alt.held.k === 'start' ? -32 : 0 }} accessibilityElementsHidden><Heldtext held={s.alt.held} farbe={farbe} geht /></View>}
      {held && (
        <View
          key={s.nr} style={held.k === 'start' && { marginTop: -32 }} onLayout={e => { hoch.current = e.nativeEvent.layout.height + e.nativeEvent.layout.y; sage(); }}
          accessible accessibilityRole="header" accessibilityLabel={[held.titel, ...(held.laeuft ? [] : [held.zahl, [held.dazu ?? []].flat().join(' ')]), held.hoer].filter(Boolean).join(', ')}
        >
          <Heldtext held={held} farbe={farbe} melde={l => { zeilen.current = l; sage(); }} />
        </View>
      )}
    </View>
  );
}

// ---- Kopfzeile: Standort, Wetter, Aktualisieren ----
const glas = hell => ({ minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: hell ? 'rgba(0,0,64,0.16)' : 'rgba(255,255,255,0.22)', backgroundColor: hell ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.14)' });
function Kopf({ hell, zeit, b }) {
  const ruhe = useRuhe(), farbe = hell ? NAVY : '#ffffff', zu = z.phase === 'p1' && darfSchliessen(), da = zu || !inEinfuehrung(), { ort, stadt, sucht, wetter } = kopf(zeit);
  const [breiten, setBreiten] = useState({}), misst = was => e => { const w = Math.ceil(e.nativeEvent.layout.width); setBreiten(v => (v[was] === w ? v : { ...v, [was]: w })); };
  // Passt die Stadt nicht mehr dazu, steht dort nur die Straße, eine lange in zwei kleinen Zeilen
  const rund = z.phase === 'pd' ? 56 : 0, platz = b - 32 - 34 - 28 - rund - (wetter ? (breiten.wetter ?? 64) + 16 : 0);
  const ganz = ort ? `${ort}, ${stadt}` : stadt, passt = (breiten.ganz ?? 0) <= platz, lang = !passt && ort && (breiten.ort ?? 0) > platz;
  const wort = { fontSize: 16, lineHeight: 24, fontWeight: '600', color: farbe }, mass = 1.5;
  return (
    <Animated.View style={[{ position: 'absolute', left: 16, right: 16, top: 0, flexDirection: 'row', alignItems: 'center', gap: 8, opacity: da ? 1 : 0, transform: [{ translateY: da ? 0 : -8 }] }, !ruhe && sanft(['opacity', 'transform'], 250, 'ease-out', da ? 150 : 0)]} pointerEvents={da ? 'box-none' : 'none'} accessibilityElementsHidden={!da}>
      <View style={{ position: 'absolute', opacity: 0, width: 2000, alignItems: 'flex-start' }} pointerEvents="none" accessibilityElementsHidden>
        <Text maxFontSizeMultiplier={mass} style={wort} onLayout={misst('ganz')}>{ganz}</Text><Text maxFontSizeMultiplier={mass} style={wort} onLayout={misst('ort')}>{ort}</Text>
      </View>
      {zu ? <Druck onPress={tu.eabbruch} accessibilityLabel="Einführung schließen" style={[glas(hell), { width: 48, alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' }]}><Zeichen name="kreuz" farbe={farbe} /></Druck> : inEinfuehrung() ? null : <>
        <Druck onPress={() => oeffne('stadt')} accessibilityLabel={`${ganz}, Stadt wechseln`} style={[glas(hell), S.reihe, { gap: 8, paddingVertical: 3, paddingHorizontal: 15, flexShrink: 1 }]}>
          <Zeichen name={z.panne?.ort ? 'nadelaus' : 'nadel'} farbe={farbe} gross={20} />
          {sucht ? <Balken w={112} h={12} farbe={hell ? 'rgba(0,0,64,0.14)' : 'rgba(255,255,255,0.24)'} glanz="rgba(255,255,255,0.4)" />
            : <Text maxFontSizeMultiplier={mass} numberOfLines={lang ? 2 : 1} style={[wort, { flexShrink: 1 }, lang && { fontSize: 13, lineHeight: 16 }]}>{passt || !ort ? ganz : ort}</Text>}
        </Druck>
        {wetter && (
          <Rein style={{ marginLeft: 'auto' }}>
            <View accessible accessibilityLabel={`${wetter.wort}, ${wetter.grad}`} onLayout={misst('wetter')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 }}><Zeichen name={wetter.bild} farbe={farbe} gross={20} /><Text maxFontSizeMultiplier={mass} style={wort}>{wetter.grad}</Text></View>
          </Rein>
        )}
        {z.phase === 'pd' && (
          <Druck onPress={tu.neu} accessibilityLabel="Aktualisieren" style={[glas(hell), { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }, !wetter && { marginLeft: 'auto' }]}>
            <Animated.View style={z.sync === 'geschafft' && !ruhe ? PULS : null}><Wechsel zweite={z.sync === 'geschafft'} a={<Kreist an={z.sync === 'dreht'}><Zeichen name="neu" farbe={farbe} /></Kreist>} b={<Zeichen name="haken" farbe={farbe} />} /></Animated.View>
          </Druck>
        )}
      </>}
    </Animated.View>
  );
}

// ---- Wege: Antippen wählt den Weg fürs Verschicken und klappt die Schritte auf ----
export function Erinnerung({ karte, eingerueckt }) {
  const F = useFarben(), an = z.erinnerung && (!karte || z.erinnerung.id === karte.fahrtId);
  const titel = karte ? 'Ans Losgehen erinnern' : `Erinnerung um ${uhr(z.erinnerung.um)} Uhr`, klein = !karte ? z.erinnerung.fahrt : an ? `Um ${uhr(z.erinnerung.um)} Uhr, dazu ein Countdown auf dem Sperrbildschirm` : 'Mitteilung und Countdown auf dem Sperrbildschirm';
  return (
    <View style={[S.zeile, eingerueckt && { borderTopWidth: 1, borderTopColor: F.line, marginTop: 8 }]}>
      <Zeichen name="glocke" farbe={F.ink} />
      <View style={S.wtext} accessibilityElementsHidden><Wort>{titel}</Wort><Klein>{klein}</Klein></View>
      <Schalter an={Boolean(an)} name={`${titel}, ${klein}`} tun={ja => (ja ? erinnere(karte) : vergissErinnerung())} />
    </View>
  );
}
const erinnerbar = k => Boolean(k?.zeiten) && !z.ergebnis?.veraltet && !z.ergebnis?.dev && (stand(k)?.art === 'fahrt' || z.erinnerung?.id === k.fahrtId);
const LIVE = { spaet: '#d98200' };
function LosIn({ karte }) {
  useSekunde();
  const F = useFarben(), s = stand(karte);
  return <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}><Wort style={[S.wtext, { color: F.ink2 }]}>{s?.was}</Wort><Ziffern maxFontSizeMultiplier={2} style={[S.stark, { color: F.ink }]}>{s?.wert ?? ''}</Ziffern></View>;
}
function Weg({ w }) {
  const F = useFarben(), gross = useGross(), auf = z.offen === w.art, mehr = w.zeilen.length > 0 || w.links.length > 0;
  const inhalt = (
    <>
      <Zeichen name={w.symbol} farbe={F.ink} />
      <View style={S.wtext}>
        <Stark style={w.alt && { color: F.ink2 }}>{w.name}</Stark>
        <Klein>{w.vorn}{w.spaet ? <Text style={{ color: F.bad, fontWeight: '600' }}>{w.spaet}</Text> : w.klein}{w.punkt ? <Text>{'\u00a0\u00a0'}<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: LIVE[w.punkt] ?? (w.punkt === 'offen' ? F.blass : F.punkt) }} /></Text> : null}</Klein>
      </View>
      <Ziffern style={[S.t, { color: w.alt ? F.ink2 : F.ink }]} maxFontSizeMultiplier={2}>{w.zeit}</Ziffern>
    </>
  );
  const hoer = { accessible: true, accessibilityLabel: [w.name, `${w.vorn ?? ''}${w.spaet || w.klein}`, `${w.vorZeit} ${w.zeit}`, w.nachZeit].filter(Boolean).join(', ') };
  if (!mehr) return <View {...hoer} style={[S.zeile, { minHeight: 64 }]}>{inhalt}</View>;
  return (
    <View>
      <Druck {...hoer} tief={0.985} onPress={() => tu.weg(w.art)} accessibilityValue={{ text: auf ? 'aufgeklappt' : 'zugeklappt' }} style={[S.zeile, { minHeight: 64 }]}>{inhalt}<Pfeil auf={auf} farbe={F.blass} /></Druck>
      <Klappe auf={auf}>
        <View style={{ gap: 8, paddingLeft: gross ? 16 : 56, paddingRight: gross ? 16 : 52 }}>
          {w.losIn && <LosIn karte={w.karte} />}
          {w.zeilen.map(([was, wert], i) => <View key={i} accessible accessibilityLabel={`${was}, ${wert}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 16 }}><Wort style={[S.wtext, { color: F.ink2 }]}>{linieText(was)}</Wort><Stark style={{ fontVariant: ['tabular-nums'] }}>{wert}</Stark></View>)}
        </View>
        {w.texte.map(t => <Fliess key={t} style={{ paddingTop: 8, paddingRight: 16, paddingLeft: gross ? 16 : 56 }}>{t}</Fliess>)}
        {w.links.map(l => <Druck key={l.url} role="link" accessibilityLabel={l.text} onPress={() => webseite(l.url)} style={[S.reihe, { minHeight: 48, paddingVertical: 8, paddingHorizontal: 16 }]}><Zeichen name={l.name} farbe={F.ink} /><Stark style={S.wtext}>{l.text}</Stark></Druck>)}
        {w.losIn && erinnerbar(w.karte) && <Erinnerung karte={w.karte} eingerueckt />}
      </Klappe>
    </View>
  );
}

const zeitpunkt = um => `${new Date(um).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' })}, ${uhr(um)} Uhr`;
// An jedem Schultag erinnern: steht dabei, wenn es zur eigenen Schule geht und Zuhause und Schulbeginn eingetragen sind
function Schultage({ plan }) {
  const klein = z.schultage && plan.fehler ? plan.fehler : z.schultage && plan.naechste ? `Nächste Erinnerung ${zeitpunkt(plan.naechste)}` : z.schultage ? 'Eingeschaltet' : 'Zehn Minuten, bevor du losmusst';
  return <Zeile name="glocke" titel="An jedem Schultag erinnern" klein={klein} tun={() => oeffne('beginn')} />;
}

function Ergebnis({ plan: schultagsplan }) {
  const { phase, ergebnis: e } = z, einst = <Zeile key="einst" name="regler" titel="Einstellungen" klein={einstellungstext()} tun={() => oeffne('einst')} />;
  if (phase === 'pz') return (
    <>
      <Kasten>
        <Zeile name="haus" titel="Zuhause eingeben" klein="Nur auf diesem iPhone gespeichert" tun={() => tu.ziel('heim')} />
        <Zeile name="ranzen" titel="Schule auswählen" klein={`Aus der Liste für ${z.stadt.name}`} tun={() => tu.ziel('schule')} />
        <Zeile name="nadel" titel="Anderes Ziel" klein="Zum Beispiel Sportverein oder Freunde" tun={() => tu.ziel('anderes')} />
      </Kasten>
      <Kasten>{einst}</Kasten>
    </>
  );
  const segment = <Segment key="seg" name="Ziel" wahl={[['heim', 'Nach Hause'], ['schule', 'Zur Schule'], ['anderes', 'Anderes Ziel']]} gewaehlt={zielart()} waehle={tu.ziel} />;
  if (phase === 'pw') return (
    <>
      {segment}
      <View key="liste" style={S.gruppe}><Ueberschrift>Ankunft</Ueberschrift><Warteliste breiten={[116, 92, 72].slice(0, RENNER().length)} /></View>
      <Abbrechen key="ab" />
      <Kasten key="einst">{einst}</Kasten>
    </>
  );
  const plan = planMorgen(), m = e && marke(e), name = zielname(), knopf = hauptknopf(e), mh = morgenHeute(), k0 = empfehlung(e);
  const wege = !e || e.da ? [] : plan ? planliste(plan) : ankunftsliste(e), verwaist = z.erinnerung && (e?.dev || !wege.some(w => w.karte?.fahrtId === z.erinnerung.id));
  const gescheitert = z.erinnerungFehler && { ...meldung(z.erinnerungFehler, 'glocke'), link: z.erinnerungFehler === AUSGESCHALTET && { text: 'Einstellungen öffnen', einstellungen: true } };
  return (
    <>
      {segment}
      {hinweise(e).map(t => <Tipp key={t.titel} {...t} />)}
      {wege.length > 0 && (
        <View key="liste" style={S.gruppe}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16, rowGap: 4 }}><Ueberschrift>{plan ? 'Spätestens losgehen' : 'Ankunft'}</Ueberschrift>{m && <Marke {...m} />}</View>
          {name ? <Klein>{name}</Klein> : null}
          <Kasten key={plan ? 'plan' : 'wege'}>{wege.map((w, i) => [<Rein key={w.art} warte={i * 30}><Weg w={w} /></Rein>, !plan && w.karte === k0 && erinnerbar(k0) && <Erinnerung key="erinnerung" karte={k0} />])}</Kasten>
        </View>
      )}
      {gescheitert && <Tipp key="gescheitert" {...gescheitert} />}
      {verwaist && <Kasten key="verwaist"><Erinnerung /></Kasten>}
      {knopf && <Knopf key={knopf.tu} {...knopf} fertigText={knopf.tu === 'senden' ? 'In WhatsApp geöffnet' : undefined} accessibilityHint={knopf.tu === 'senden' ? 'Öffnet WhatsApp mit einem fertigen Text' : undefined} tun={() => ({ senden: () => tu.senden(knopf.url), url: () => webseite(knopf.url), stadt: () => oeffne('stadt'), ziel: () => tu.ziel(), neu: tu.neu })[knopf.tu]()} />}
      <Kasten key="einst">{mh && <Zeile key="heute" name="uhr" {...mh} tun={tu.heute} />}{istZiel(z.schule) && z.zuhause && z.beginne.some(Boolean) && <Schultage key="schultage" plan={schultagsplan} />}{einst}</Kasten>
    </>
  );
}
// Erst nach drei Sekunden zu sehen, der Platz dafür ist schon da
function Abbrechen() {
  const ruhe = useRuhe(), da = z.abbrechbar;
  return <Animated.View style={[{ opacity: da ? 1 : 0, transform: [{ translateY: da ? 0 : 8 }] }, !ruhe && sanft(['opacity', 'transform'], 250, 'ease-out')]} pointerEvents={da ? 'auto' : 'none'} accessibilityElementsHidden={!da}><Knopf art="neben" name="kreuz" text="Abbrechen" tun={abbrechen} /></Animated.View>;
}

// ---- Fußzeile ----
const SEITE = 'https://www.busoderlaufen.de', POST = 'andreasheyden+2@gmail.com';
const feedback = () => webseite(`mailto:${encodeURIComponent(POST)}?subject=${encodeURIComponent(`Feedback zu Bus oder laufen? (iPhone-App ${version})`)}`, () => Alert.alert('Keine Mail-App gefunden', `Schreib gern an ${POST}.`));
function Verweis({ text, tun, url }) {
  const F = useFarben();
  return <Druck role={url ? 'link' : 'button'} onPress={tun ?? (() => webseite(url))} accessibilityLabel={text} style={{ minWidth: 48, minHeight: 48, justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 8 }}><Klein style={{ color: F.ink, textDecorationLine: 'underline' }}>{text}</Klein></Druck>;
}
function Fuss({ unten }) {
  const F = useFarben(), reihe = { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8, alignItems: 'center' }, da = z.sync === 'dreht' ? 1 : 0;
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(16, unten) }}>
      {!inEinfuehrung() && <Wandel texte={[standzeile(), 'Wird aktualisiert …']} da={da} stil={[S.klein, { color: F.ink2 }]} />}
      <Text style={[S.t, { color: F.ink, marginTop: 13 }]} maxFontSizeMultiplier={2}>Bus oder laufen?</Text>
      <View style={{ marginVertical: 8 }}>
        <View style={reihe}><Verweis text="Hilfe" url={`${SEITE}/hilfe.html`} />{!inEinfuehrung() && <Verweis text="Über die App" tun={() => oeffne('ueber')} />}<Verweis text="Feedback" tun={feedback} /></View>
        <View style={reihe}><Verweis text="Instagram" url="https://www.instagram.com/busoderlaufen/" /><Verweis text="Impressum" url={`${SEITE}/impressum.html`} /><Verweis text="Datenschutz" url={`${SEITE}/datenschutz.html`} /></View>
      </View>
      <Klein>Nicht kommerziell, kostenlos und ohne Werbung</Klein>
      <View style={reihe}>
        <Klein style={{ paddingLeft: 8 }}>Daten</Klein>
        {[['Transitous', 'https://transitous.org/sources/'], ['© OpenStreetMap', 'https://www.openstreetmap.org/copyright'], ['Open-Meteo', 'https://open-meteo.com/'], ['nextbike', 'https://www.nextbike.de/'], ['MobiData BW', 'https://mobidata-bw.de/']].map(([text, url]) => <Verweis key={text} text={text} url={url} />)}
      </View>
    </View>
  );
}

// ---- Blatt unter der Bühne ----
const seitlich = (von, nach, ...rest) => film({ opacity: von ? 0 : 1, transform: [{ translateX: von }] }, { opacity: nach ? 0 : 1, transform: [{ translateX: nach }] }, ...rest);
const AB = { true: seitlich(0, -24, 160, 'ease-in'), false: seitlich(0, 24, 160, 'ease-in') }, AN = { true: seitlich(24, 0, 300, 'ease-out', { animationDelay: 120 }), false: seitlich(-24, 0, 300, 'ease-out', { animationDelay: 120 }) };
// Wechselt die Seite: Die alte geht zur Seite, die neue kommt nach. Die alte behält ihren Inhalt, weil ihr Element dasselbe bleibt.
function Blaetter({ seite, children }) {
  const ruhe = useRuhe(), letzte = useRef(children), [s, setS] = useState({ seite, nr: 0, alt: null, vor: true });
  if (s.seite !== seite) setS({ seite, nr: s.nr + 1, alt: ruhe ? null : { nr: s.nr, kinder: letzte.current }, vor: REIHE.indexOf(seite) >= REIHE.indexOf(s.seite) });
  useEffect(() => { letzte.current = children; });
  useEffect(() => { if (!s.alt) return; const t = setTimeout(() => setS(v => ({ ...v, alt: null })), 180); return () => clearTimeout(t); }, [s.nr]); // eslint-disable-line react-hooks/exhaustive-deps
  const teile = [s.alt && { nr: s.alt.nr, kinder: s.alt.kinder, film: AB[s.vor], weg: true }, { nr: s.nr, kinder: children, film: s.nr > 0 && !ruhe && AN[s.vor] }].filter(Boolean);
  return <View>{teile.map(({ nr, kinder, film: f, weg }) => <Animated.View key={nr} style={[weg && { position: 'absolute', left: 0, right: 0, top: 0 }, f]} pointerEvents={weg ? 'none' : 'auto'} accessibilityElementsHidden={Boolean(weg)}>{kinder}</Animated.View>)}</View>;
}
function Stufen() {
  const F = useFarben(), ruhe = useRuhe(), da = inEinfuehrung(), i = da ? Number(z.phase[1]) : z.schritte;
  return (
    <Animated.View style={[{ position: 'absolute', left: 16, right: 16, top: 16, zIndex: 1, flexDirection: 'row', gap: 8, opacity: da ? 1 : 0 }, !ruhe && sanft('opacity', 200)]} pointerEvents="none" accessible={da} accessibilityElementsHidden={!da} accessibilityLabel={`Schritt ${Math.min(i, z.schritte)} von ${z.schritte}`}>
      {Array.from({ length: z.schritte }, (_, n) => <View key={n} style={{ flex: 1, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: F.feld }}><Animated.View style={[{ flex: 1, borderRadius: 2, backgroundColor: GOLD, transform: [{ translateX: n < i ? 0 : -200 }] }, !ruhe && sanft('transform', 300)]} /></View>)}
    </Animated.View>
  );
}

// ---- Dev-Modus: Solange er läuft, steht das über allem und rollt nicht mit. Symbol und Text stehen in denselben Spalten wie in den Zeilen darunter. ----
let devEnde = 0; // wann zuletzt „Dev-Modus beendet“ angesagt wurde
function Devleiste({ verdeckt }) {
  useSekunde();
  const an = devRest() > 0, text = useRef({}), war = useRef(an);
  if (an) text.current = { ...devUhr(), stadt: z.stadt.name }; // Beim Zuklappen bleibt stehen, was dastand
  useEffect(() => { if (war.current && !an) { devEnde = Date.now(); AccessibilityInfo.announceForAccessibility('Dev-Modus beendet'); } war.current = an; }, [an]);
  const { kurz, lang, stadt } = text.current, farbe = { color: NAVY }, { width: b, fontScale } = useWindowDimensions(), eng = b < 350 * fontScale; // eng: Die Restzeit steht unter dem Titel
  const rest = <View accessibilityElementsHidden><Ziffern maxFontSizeMultiplier={1.5} style={[S.stark, farbe, { fontVariant: ['tabular-nums'] }]}>{kurz}</Ziffern></View>;
  return (
    <View style={{ backgroundColor: GOLD }} accessibilityElementsHidden={verdeckt || !an}>
      <Klappe auf={an}>
        <View style={[S.zeile, { paddingLeft: 32, paddingRight: 0 }]}>
          <Zeichen name="code" farbe={NAVY} />
          <View style={S.wtext} accessible accessibilityLabel={`Dev-Modus, ab Rathaus ${stadt}, noch ${lang}`}><Stark maxFontSizeMultiplier={1.5} style={farbe}>Dev-Modus</Stark>{eng && rest}<Klein maxFontSizeMultiplier={1.5} style={farbe}>Ab Rathaus {stadt}</Klein></View>
          {!eng && rest}
          <Druck onPress={() => tu.dev(false)} accessibilityLabel="Dev-Modus beenden" style={{ minHeight: 48, marginVertical: -4, paddingRight: 32, justifyContent: 'center' }}><Stark maxFontSizeMultiplier={1.5} style={farbe}>Beenden</Stark></Druck>
        </View>
      </Klappe>
    </View>
  );
}

export default function Seite({ plan }) {
  const { width: b, height: hoch } = useWindowDimensions(), rand = useSafeAreaInsets(), F = useFarben(), ruhe = useRuhe(), { phase } = z;
  const { held, buehne } = bild(), sky = himmel(buehne.zeit, buehne.wetter), hell = Boolean(sky.hell), farbe = hell ? NAVY : '#ffffff';
  // Die Bühne bekommt nur dann eine neue Lage, wenn sich wirklich etwas geändert hat. Beim ersten Bild rollen alle an ihren Platz.
  const text = JSON.stringify(buehne), lage = useRef(null);
  if (lage.current?.text !== text) lage.current = { text, was: { ...buehne, still: !lage.current, rollt: !lage.current } };
  const [masse, setMasse] = useState({ hoch: 0, zeilen: [] }), melde = neu => setMasse(alt => (JSON.stringify(alt) === JSON.stringify(neu) ? alt : neu));
  const mindestens = phase === 'p1' ? Math.min(408, Math.max(332, hoch - rand.top - Math.max(16, rand.bottom) - 384)) : inEinfuehrung() ? 240 : 440;
  const hoehe = Math.round(Math.max(mindestens, masse.hoch && held ? OBEN + masse.hoch + platzUnten(b) : 0));
  // Die Seite beginnt unter der Uhrzeit, denn was dahinter durchrollt, dunkelt iOS ab. Dort geht es mit der Farbe weiter, die der Himmel an seiner Oberkante hat.
  const voll = Math.max(440, hoehe), oben = himmelfarbe(sky.stufen, (voll - hoehe) / (voll - STR));
  const [vorbei, setVorbei] = useState(false), rolle = useRef(null), gerollt = useRef(0), unten = useRef(0); // vorbei: Die Straße ist nach oben aus dem Bild gerollt. unten: Unterkante der Bühne im Fenster
  unten.current = rand.top + hoehe - gerollt.current;
  useEffect(() => { if (z.rollen) rolle.current?.scrollTo({ y: 0, animated: !ruhe }); }, [z.rollen]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tippt man in der Einführung die Adresse ein, rollt das Feld nach oben, sonst verdeckt die Tastatur die Vorschläge darunter
  const feld = useRef(null);
  useEffect(() => {
    if (phase !== 'p3') return;
    const auf = Keyboard.addListener('keyboardWillShow', () => { if (!z.stapel.length) setTimeout(() => feld.current?.measureInWindow((_x, y) => rolle.current?.scrollTo({ y: gerollt.current + y - rand.top - 16, animated: !ruhe })), 30); });
    return () => auf.remove();
  }, [phase, ruhe, rand.top]);
  const hoer = ansage(held ?? {});
  useEffect(() => {
    if (hoer && Math.abs(Date.now() - devEnde) < 5000) AccessibilityInfo.announceForAccessibilityWithOptions(hoer, { queue: true }); // Erst ausreden lassen
    else if (hoer) AccessibilityInfo.announceForAccessibility(hoer);
  }, [hoer]);
  const seite = inEinfuehrung() ? phase : 'pd', Schritt = { p1: Schritt1, p2: Schritt2, p3: Schritt3, p4: Schritt4 }[phase], fenster = z.stapel.length > 0, dev = devRest() > 0;
  const gleitet = !ruhe && sanft('backgroundColor', 400, 'ease-out');
  return (
    <View style={{ flex: 1, backgroundColor: F.card }}>
      <StatusBar style={fenster ? 'light' : dev ? 'dark' : vorbei ? (F.dunkel ? 'light' : 'dark') : hell ? 'dark' : 'light'} animated />
      <Animated.View style={[{ height: rand.top, backgroundColor: dev ? GOLD : vorbei ? F.card : oben }, !ruhe && sanft('backgroundColor', 200, 'ease-out')]} />
      <Devleiste verdeckt={fenster} />
      <ScrollView
        ref={rolle} style={{ flex: 1 }} contentInsetAdjustmentBehavior="never" keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets showsVerticalScrollIndicator={false} contentContainerStyle={{ minHeight: hoch - rand.top }}
        scrollEventThrottle={16} onScroll={e => { const { y } = e.nativeEvent.contentOffset, neu = y > hoehe; gerollt.current = y; unten.current = rand.top + hoehe - y; if (neu !== vorbei) setVorbei(neu); }} accessibilityElementsHidden={fenster}
      >
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, top: -1000, height: 1017, backgroundColor: oben }, gleitet]} />
        <Animated.View style={[{ height: dev ? 16 : 0 }, !ruhe && sanft('height', 200)]} />
        <Animated.View style={[{ height: hoehe, overflow: 'hidden', backgroundColor: oben }, !ruhe && sanft('height', 500)]}>
          <Buehne was={lage.current.was} b={b} hoehe={hoehe} zeilen={masse.zeilen.map(t => ({ ...t, mitte: t.mitte + OBEN + (phase === 'p1' ? -32 : 0) }))} hatheim={Boolean(phase === 'p3' ? z.suche.text.trim() : z.zuhause)} hatschule={Boolean(phase === 'p3' ? z.eSchule : z.schule)} />
          <Held held={held} farbe={farbe} oben={OBEN} melde={melde} />
          <Kopf hell={hell} zeit={buehne.zeit} b={b} />
        </Animated.View>
        <View style={{ marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: F.card }}>
          <Stufen />
          <Blaetter seite={seite}>
            <View style={{ gap: 16, paddingHorizontal: 16, paddingTop: Schritt ? 36 : 16, paddingBottom: Schritt ? 24 : 16 }}>{Schritt ? <Schritt feld={feld} /> : <Ergebnis plan={plan} />}</View>
          </Blaetter>
        </View>
        <Fuss unten={rand.bottom} />
      </ScrollView>
      {phase === 'p2' && <Flug unten={unten} hell={hell} />}
    </View>
  );
}
