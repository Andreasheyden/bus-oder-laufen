// Die Straßenszene oben in der App: Himmel, Stadt, Figuren und ihre Schilder. Was sich bewegt, liegt je in einer eigenen
// kleinen Fläche und wird nur verschoben, nicht neu gezeichnet. Den Takt dazu gibt regie.js.
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { cubicBezier, useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { G, Path, SvgXml, parse } from 'react-native-svg';
import { CREME, GOLD, NAVY, STR, ebene, fahne, haus, himmel, kleinbild, schule } from './stadtbild';
import { FAEHRT, FAHRZEUG, KASTEN, LEUTE, M, MASS, RAEDER, VERLAUF, aufstellen, farben, haltestelle, schritt, treten } from './figuren';
import { BILD, regie } from './regie';
import { EIN, film, sanft, useRuhe } from './bewegung';
import Ziffern from './Ziffern';

const fest = (links, oben, breite, hoch) => ({ position: 'absolute', left: links, top: oben, width: breite, height: hoch });
const FEDER = cubicBezier(0.3, 1.4, 0.5, 1), SCHWUNG = cubicBezier(0.3, 1.6, 0.5, 1);

// Zeichnung aus Text. kasten: links, oben, Breite, Höhe in ihren Einheiten, m: Punkte je Einheit
const Bild = memo(function Bild({ xml, kasten: [x, y, w, h], m = 1, style }) {
  return <SvgXml xml={`<svg viewBox="${x} ${y} ${w} ${h}">${xml}</svg>`} width={w * m} height={h * m} style={style} />;
});

// ---- Himmel, Stadt und Straße ----
// Kleine Punkte in drei Gruppen, die beim Rechnen versetzt funkeln. aus: die Nummern der Sterne, vor denen Text steht
const FUNKELN = { animationName: { from: { opacity: 1 }, to: { opacity: 0.25 } }, animationDuration: 1400, animationTimingFunction: 'ease-in-out', animationIterationCount: 'infinite', animationDirection: 'alternate' };
const Sterne = memo(function Sterne({ sterne, aus, laeuft }) {
  const weg = aus.split(' ');
  return [0, 1, 2].map(t => (
    <Animated.View key={t} style={[fest(0, 0, 0, 0), laeuft && FUNKELN, laeuft && { animationDelay: t * -500 }]}>
      {sterne.filter((s, i) => s.takt === t && !weg.includes(String(i))).map(s => <View key={`${s.x} ${s.y}`} style={[fest(s.x - s.r, s.y - s.r, 2 * s.r, 2 * s.r), { borderRadius: s.r, backgroundColor: '#ffffff', opacity: s.o }]} />)}
    </Animated.View>
  ));
});

// Ein Haus, das bei Bedarf aus der Straße wächst. dunkel: Fenster noch ohne Licht
function Bau({ xml, xmlDunkel, kasten, m, x, da, warte = 200, licht = true, ruhe }) {
  const [links, oben, breit, hoch] = kasten;
  return (
    <Animated.View style={[fest(x + links * m, oben * m, breit * m, hoch * m), { transformOrigin: [-links * m, -oben * m, 0], transform: [{ scale: da ? 1 : 0.001 }] }, !ruhe && (da ? sanft('transform', 500, FEDER, warte) : sanft('transform', 250, 'ease-in'))]}>
      {xmlDunkel && <Bild xml={xmlDunkel} kasten={kasten} m={m} style={fest(0, 0)} />}
      <Animated.View style={[{ opacity: licht ? 1 : 0 }, !ruhe && sanft('opacity', 300)]}><Bild xml={xml} kasten={kasten} m={m} /></Animated.View>
    </Animated.View>
  );
}

// Auf der ersten Seite stehen Sonne und Mond tiefer, auf den anderen etwas höher, damit zur Zeile unter der Zahl Platz bleibt. Dort rücken auch die Wolken mit.
const versatz = art => (art === 'start' ? 12 : art === 'weit' ? 0 : -8);
const DUNKEL = '#4a4a92', STADT = [-235, -160, 470, 162], HAUS = [-134, -300, 268, 302], SCHULE = [-314, -396, 628, 398];
const Ebene = memo(function Ebene({ e, b, H, g, art, eng, aus, mithaus, laeuft, hatheim, hatschule, gross, neu, ruhe }) {
  const unten = H - STR, stadt = art === 'stadt', k = gross ? 1.15 * g : 0.94 * g, zeigt = stadt ? 1.15 * g : 0.94 * g, wahl = art === 'ziele' || art === 'wohin', pop = !ruhe && sanft('transform', 500);
  const strich = useAnimatedStyle(() => ({ transform: [{ translateX: -(BILD.strasse.value.s % e.strichweite) }] }));
  const nah = useAnimatedStyle(() => ({ opacity: Math.min(1, BILD.strasse.value.tempo * 1.6), transform: [{ translateX: -(BILD.strasse.value.s % e.nahBreite) }] }));
  const mond = e.gestirn && { opacity: eng || stadt || art === 'ziele' || (art === 'start' && b < 360) ? 0 : 1, transform: [{ translateY: versatz(art) }] };
  return (
    <Animated.View style={[fest(0, 0, b, H), neu && !ruhe && EIN]}>
      <View style={[fest(0, -1000, b, 1001), { backgroundColor: e.oben }]} />
      <View style={[fest(0, 0, b, unten), { backgroundImage: e.himmel }]} />
      <View style={fest(0, unten, 0, 0)}>
        <Sterne sterne={e.sterne} aus={aus} laeuft={laeuft && !ruhe} />
        {e.gestirn && (
          <Animated.View style={[fest(0, 0, 0, 0), mond, !ruhe && sanft(['opacity', 'transform'], 300)]}>
            {e.gestirn.art === 'mond' ? <Bild xml={'<path d="M0 0a24 24 0 1 1-24-34 19 19 0 0 0 24 34" fill="#f4e3a8"/>'} kasten={[-48, -36, 50, 52]} m={g} style={fest(e.gestirn.x - 48 * g, e.gestirn.y - 36 * g)} />
              : <View style={[fest(e.gestirn.x - 26 * g, e.gestirn.y - 26 * g, 52 * g, 52 * g), { borderRadius: 26 * g, backgroundColor: '#ffd45c' }]} />}
          </Animated.View>
        )}
        {e.wolken ? <Animated.View style={[fest(0, -unten), { transform: [{ translateY: Math.min(0, versatz(art)) }] }, !ruhe && sanft('transform', 300)]}><Bild xml={e.wolken} kasten={[0, -unten, b, unten]} /></Animated.View> : null}
        {e.stadt && (
          <Animated.View style={[fest(STADT[0] * k, STADT[1] * k), { transformOrigin: [-STADT[0] * k, -STADT[1] * k, 0], transform: [{ translateX: stadt ? e.stadt.mitte : e.stadt.x }, { scale: zeigt / k }] }, pop]}>
            <Bild xml={e.stadt.xml} kasten={STADT} m={k} />
          </Animated.View>
        )}
        <Animated.View style={[fest(0, -112 * g), { transform: [{ translateY: stadt ? 100 : 0 }] }, pop]}><Bild xml={e.zeile} kasten={[0, -112 * g, b, 114 * g]} /></Animated.View>
        {e.schild && <Schildtext {...e.schild} g={g} />}
        {e.stadt && <>
          <Bau xml={haus(e.bau)} xmlDunkel={haus(e.bau, DUNKEL)} kasten={HAUS} m={0.32 * g} x={e.heimX} da={wahl} licht={hatheim} ruhe={ruhe} />
          <Bau xml={schule(e.bau)} xmlDunkel={schule(e.bau, DUNKEL)} kasten={SCHULE} m={0.26 * g} x={e.schuleX} da={wahl} warte={270} licht={hatschule} ruhe={ruhe} />
          <Bau xml={haus(e.bau)} kasten={HAUS} m={0.3 * g} x={e.daheimX} da={mithaus} ruhe={ruhe} />
        </>}
        <Animated.View style={[fest(0, -152 * g), { flexDirection: 'row' }, nah]}>{[0, 1].map(i => <Bild key={i} xml={e.nah} kasten={[0, -152, 720, 154]} m={g} />)}</Animated.View>
        {e.nebel && <View style={[fest(0, -150, b, 150), { backgroundImage: e.nebel }]} />}
        {e.faellt ? <Bild xml={e.faellt} kasten={[0, -unten, b, unten]} style={fest(0, -unten)} /> : null}
        <View style={[fest(0, 0, b, STR), { backgroundColor: e.strasse }]} />
        <Animated.View style={[fest(0, 0), strich]}>
          <Svg width={b + 88 * g} height={30}><Path d={Array.from({ length: Math.ceil(b / e.strichweite) + 2 }, (_, i) => `M${i * e.strichweite + 1.5} ${14.2 * (g > 1 ? 1.4 : 1)}h${20 * g}`).join('')} stroke={e.striche} strokeWidth={g > 1 ? 3.5 : 2.5} strokeLinecap="round" /></Svg>
        </Animated.View>
        <View style={[fest(0, 0, b, 3), { backgroundColor: GOLD }]} />
      </View>
    </Animated.View>
  );
});
// Name der Stadt auf dem Wegweiser
function Schildtext({ text, x, y, g }) {
  return <Animated.Text allowFontScaling={false} style={{ position: 'absolute', left: x - 60 * g, top: y - 12 * g, width: 120 * g, textAlign: 'center', fontFamily: 'Oswald_500Medium', fontSize: 16 * g, lineHeight: 24 * g, color: NAVY }}>{text}</Animated.Text>;
}

// ---- Figuren ----
const Pfad = Animated.createAnimatedComponent(Path), Gruppe = Animated.createAnimatedComponent(G);
const RUHE = { ...schritt(0.5), ...{ kurbel: treten(26.6).kurbel } };
// Ein Bein oder Arm, dessen Form sich mit dem Schritt ändert
function Glied({ wer, teil, farbe, dick }) {
  const form = useAnimatedProps(() => ({ d: BILD.glied[wer].value[teil] }));
  return <Pfad animatedProps={form} d={RUHE[teil]} stroke={farbe} strokeWidth={dick} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
}
// Oberkörper: hebt sich in der Mitte des Schritts und neigt sich mit dem Tempo nach vorn
function Oben({ children }) {
  const lage = useAnimatedProps(() => { const { hoch, eile } = BILD.glied.kind.value, w = eile * 3 * Math.PI / 180, c = Math.cos(w), s = Math.sin(w); return { matrix: [c, s, -s, c, -13 + 13 * c - 182 * s, -182 + 13 * s + 182 * c - hoch] }; });
  return <Gruppe animatedProps={lage}>{children}</Gruppe>;
}
const zeichnungen = new Map();
const teile = xml => { if (!zeichnungen.has(xml)) zeichnungen.set(xml, parse(`<svg>${xml}</svg>`).children); return zeichnungen.get(xml); };
const strich = (d, farbe, dick) => `<path d="${d}" stroke="${farbe}" stroke-width="${dick}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const ranzen = (x, w, mx, d) => `<rect x="${x}" y="-312" width="78" height="122" rx="24" fill="${GOLD}" transform="rotate(${w} ${mx} -250)"/><path d="${d}" stroke="${NAVY}" stroke-opacity="0.28" stroke-width="8" stroke-linecap="round"/>`;
const muetze = (x, y) => `<path d="M${x - 44} ${y - 4}a44 44 0 0 1 88-4Z" fill="${GOLD}"/><path d="M${x - 46} ${y - 6}L${x + 46} ${y - 8}" stroke="${CREME}" stroke-width="17" stroke-linecap="round"/><circle cx="${x - 6}" cy="${y - 54}" r="15" fill="${CREME}"/>`;
const kopf = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const SCHIRM = `<g transform="translate(74 -412) scale(0.86) translate(-78 462)"><path d="M-86-462C-78-566 0-612 78-612 156-612 234-566 242-462 216-486 186-486 160-462 134-486 104-486 78-462 52-486 22-486-4-462-30-486-60-486-86-462Z" fill="${GOLD}"/><path d="M78-612V-628" stroke="${GOLD}" stroke-width="13" stroke-linecap="round"/><path d="M-4-462C2-530 34-590 78-612 122-590 154-530 160-462" stroke="${NAVY}" stroke-opacity="0.22" stroke-width="8" fill="none"/></g>`;

function Figur({ name, children }) {
  const lage = useAnimatedStyle(() => { const w = BILD.wo[name].value; return { opacity: w.da ? 1 : 0, transform: [{ translateX: w.x }, { translateY: w.y }] }; });
  return <Animated.View style={[fest(0, 0, 0, 0), lage]}>{children}</Animated.View>;
}
function Rad({ name, x, m, farbe }) {
  const { y, r, bild } = RAEDER[name];
  const dreh = useAnimatedStyle(() => ({ transform: [{ rotate: `${(BILD.wo[name].value.weg / r * 57.3) % 360}deg` }] }));
  return <Animated.View style={[fest((x - 66) * m, (y - 66) * m + MASS[name][4], 132 * m, 132 * m), dreh]}><Bild xml={bild(farbe)} kasten={[-66, -66, 132, 132]} m={m} /></Animated.View>;
}
const platz = (name, m) => fest(KASTEN[name][0] * m, KASTEN[name][1] * m + MASS[name][4]);
const Fahrzeug = memo(function Fahrzeug({ name, m, licht }) {
  return <Figur name={name}><Bild xml={VERLAUF + FAHRZEUG[name](licht)} kasten={KASTEN[name]} m={m} style={platz(name, m)} />{RAEDER[name]?.x.map(x => <Rad key={x} name={name} x={x} m={m} />)}</Figur>;
});
const Flaeche = ({ name, m, children }) => { const [x, y, w, h] = KASTEN[name]; return <Svg width={w * m} height={h * m} viewBox={`${x} ${y} ${w} ${h}`} style={platz(name, m)}>{children}</Svg>; };
const Fahrrad = memo(function Fahrrad({ name, m, hell, mitMuetze }) {
  const { vo, hi, re } = farben(hell);
  return (
    <Figur name={name}>
      {RAEDER[name].x.map(x => <Rad key={x} name={name} x={x} m={m} farbe={re} />)}
      <Flaeche name={name} m={m}>
        {teile(strich('M-98-64-42-168H62L104-64M-42-168 2-58 62-168M-98-64 2-58M62-168 54-206 88-212', name === 'leihrad' ? GOLD : vo, 13))}
        <Glied wer={name} teil="b2" farbe={hi} dick={36} /><Glied wer={name} teil="kurbel" farbe={re} dick={11} />
        {teile(`${strich('M-36-196 34-304', vo, 62)}<rect x="-88" y="-322" width="72" height="104" rx="22" fill="${GOLD}" transform="rotate(26 -52 -270)"/>`)}
        <Glied wer={name} teil="b1" farbe={vo} dick={38} />
        {teile(strich('M36-300 64-238 90-216', vo, 27) + kopf(72, -362, 40, vo) + (mitMuetze ? muetze(72, -362) : ''))}
      </Flaeche>
    </Figur>
  );
});
// Das Kind geht, trägt Mütze oder Schirm oder winkt am Ziel (da)
const Kind = memo(function Kind({ m, hell, kleid }) {
  const { vo, hi } = farben(hell);
  if (kleid === 'da') return <Figur name="kind"><Flaeche name="kind" m={m}>{teile(strich('M-20-290-66-232-46-176', hi, 28) + strich('M-14-178-44-16', hi, 38) + strich('M-44-12-14-12', hi, 26) + strich('M-6-180 18-18', vo, 44) + strich('M18-14 52-14', vo, 28) + strich('M-6-284-10-184', vo, 70) + ranzen(-112, 4, -70, 'M-106-258-48-254') + strich('M6-292 66-330 92-408', vo, 30) + kopf(8, -364, 41, vo))}</Flaeche></Figur>;
  const g = (teil, farbe, dick) => <Glied wer="kind" teil={teil} farbe={farbe} dick={dick} />, rumpf = strich('M4-284-12-184', vo, 68) + ranzen(-100, 8, -60, 'M-92-262-36-254');
  return (
    <Figur name="kind">
      <Flaeche name="kind" m={m}>
        {kleid !== 'schirm' && <Oben>{g('a2', hi, 28)}</Oben>}
        {g('b2', hi, 42)}{g('f2', hi, 28)}{g('b1', vo, 44)}{g('f1', vo, 28)}
        <Oben>
          {teile(rumpf)}
          {kleid === 'schirm' ? teile(strich('M74-246V-470', hi, 13) + SCHIRM + strich('M6-290 40-226 76-262', vo, 30)) : g('a1', vo, 30)}
          {teile(kopf(28, -362, 41, vo) + (kleid === 'muetze' ? muetze(28, -362) : ''))}
        </Oben>
      </Flaeche>
    </Figur>
  );
});
// Haltestelle oder Ziel, kommt mit der Straße herein
function Fest({ name, children }) {
  const lage = useAnimatedStyle(() => { const f = BILD.fest[name].value; return { opacity: f.da ? 1 : 0, transform: [{ translateX: f.x }] }; });
  return <Animated.View style={[fest(0, 0, 0, 0), lage]}>{children}</Animated.View>;
}

// ---- Sprechblasen: Fragezeichen werden zu Zeiten, die Empfehlung kommt zuletzt und in Gold ----
const istZeit = t => /:/.test(t ?? '');
const RAUS = film({ opacity: 1, transform: [{ scale: 1 }] }, { opacity: 0, transform: [{ scale: 0.4 }] }, 120, 'ease-in');
function Schild({ wer, wert, text, gold = false, warte = 0, unten, ruhe }) {
  const [s, setS] = useState({ text, gold, warte, nr: 0, alt: null });
  if ((s.text ?? '') !== (text ?? '') || (text && s.gold !== gold)) setS(s.text && text && s.gold === gold && istZeit(text) && istZeit(s.text) ? { ...s, text } : { text, gold, warte, nr: s.nr + 1, alt: s.text && !ruhe ? { text: s.text, gold: s.gold, nr: s.nr } : null });
  useEffect(() => { if (!s.alt) return; const uhr = setTimeout(() => setS(v => ({ ...v, alt: null })), 130); return () => clearTimeout(uhr); }, [s.nr]); // eslint-disable-line react-hooks/exhaustive-deps
  const lage = useAnimatedStyle(() => { const x = wert.value; return { transform: [{ translateX: typeof x === 'number' ? x : x.x }], opacity: typeof x === 'number' || x.da ? 1 : 0 }; });
  const blase = (z, film) => (
    <Animated.View key={z.nr} style={[{ position: 'absolute', bottom: 0, minHeight: 24, paddingHorizontal: 8, borderRadius: 8, backgroundColor: z.gold ? GOLD : '#2c2d7c', transformOrigin: 'bottom' }, film]} onLayout={wer ? ev => regie('rand', wer, ev.nativeEvent.layout.width / 2 + 6) : undefined}>
      <Ziffern maxFontSizeMultiplier={1.2} style={{ fontFamily: 'Oswald_500Medium', fontSize: 16, lineHeight: 24, color: z.gold ? NAVY : '#ffffff' }}>{z.text}</Ziffern>
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: -5, alignItems: 'center' }}><View style={{ borderTopWidth: 5, borderLeftWidth: 5, borderRightWidth: 5, borderColor: 'transparent', borderTopColor: z.gold ? GOLD : '#2c2d7c' }} /></View>
    </Animated.View>
  );
  return (
    <Animated.View style={[fest(-120, -unten, 240, 0), { alignItems: 'center' }, lage]}>
      {s.alt && blase(s.alt, RAUS)}
      {s.text ? blase(s, !ruhe && film({ opacity: 0, transform: [{ scale: 0.4 }] }, { opacity: 1, transform: [{ scale: 1 }] }, 350, SCHWUNG, { animationDelay: s.warte })) : null}
    </Animated.View>
  );
}

// ---- Die Bühne ----
// was: { art, stadt, zeit, wetter, figuren: [{ wer, text, gold }], ziel, haltText, laeuft, still }
// art: start, stadt, ziele (Einführung), wohin, warten, normal, heim, halt (ohne Bus und Bahn), unterwegs, da, allein, weit
export const mass = b => { const g = b >= 560 ? 1.2 : 1; return { g, k: g > 1 ? 1 + (g - 1) * 0.857 : Math.min(1, (b - 28) / 322) }; };
// So viel Platz unter dem Text brauchen Straße, Figuren mit Schildern und das höchste Bauwerk
export const platzUnten = b => { const { g, k } = mass(b); return Math.round(STR + Math.max(154 * 0.94 * g + 11, 103 * k + 51)); };

// zeilen: Wie weit die Texte darüber reichen, je { rechts, mitte, groesse } ab der Oberkante. Brauchen sie den Platz von Sonne und Mond, verschwinden die, auch auf einer niedrigen Bühne, sonst stünden sie hinter der Uhrzeit. Ebenso jeder Stern, der sonst hinter Buchstaben stünde.
export default memo(function Buehne({ was, b, hoehe, zeilen = [], gross = false, hatheim = false, hatschule = false }) {
  const ruhe = useRuhe(), { g, k } = mass(b), m = M * k, H = Math.max(g > 1 ? 480 : 440, hoehe);
  const { art, stadt, zeit, wetter = 'klar', figuren = [], ziel, haltText } = was, weit = art === 'weit', schluessel = [stadt, zeit, wetter, weit, b, H, g, gross].join();
  const [ebenen, setEbenen] = useState(() => [{ schluessel, H, gross, e: ebene({ stadt, zeit, wetter, weit, b, H, g }) }]);
  if (ebenen.at(-1).schluessel !== schluessel) setEbenen(v => [...v.slice(-1), { schluessel, H, gross, neu: true, e: ebene({ stadt, zeit, wetter, weit, b, H, g }) }]);
  useEffect(() => { if (ebenen.length < 2) return; const uhr = setTimeout(() => setEbenen(v => v.slice(-1)), 450); return () => clearTimeout(uhr); }, [ebenen]);
  const hell = Boolean(himmel(zeit, wetter).hell), licht = !hell || wetter === 'nebel', schnee = wetter === 'schnee', schirm = wetter === 'regen' && art !== 'da';
  const kleid = art === 'da' ? 'da' : wetter === 'regen' ? 'schirm' : schnee ? 'muetze' : 'geht';
  const wer = figuren.map(f => f.wer), nurHalt = art === 'halt' || art === 'unterwegs';
  const mithaus = art === 'heim' && wer.reduce((a, w) => a + (MASS[w][0] + MASS[w][1]) * k + 10, 16) + 79 * g <= b;

  const verdeckt = (x, von, bis, rand) => zeilen.some(t => t.rechts > x - rand && t.mitte + t.groesse * 0.47 > von - rand && t.mitte - t.groesse * 0.39 < bis + rand);
  const ab = hoehe - H + versatz(art) + 152 * g, eng = !weit && (ab < 0 || verdeckt(b - 80 * g, ab, ab + 52 * g, 8));
  const dunkel = sterne => sterne.flatMap(({ x, y }, i) => (verdeckt(x, hoehe - STR + y, hoehe - STR + y, 4) ? i : [])).join(' ');

  const vorher = useRef(null);
  useLayoutEffect(() => { regie('masse', { b, g, k, ruhe, schirm }); }, [b, g, k, ruhe, schirm]);
  useLayoutEffect(() => {
    const alt = vorher.current, x = { b, s: k, schirm }; vorher.current = was;
    let plan;
    if (mithaus) plan = aufstellen(wer, x, b - 79 * g, true);
    else if (art === 'halt') plan = aufstellen(wer, x, b - 90 * g - 40 * k);
    else if (art === 'unterwegs') plan = { kind: b * 0.55, [wer.find(w => w !== 'kind')]: -72 * k };
    else if (art === 'da') plan = { kind: Math.round(b * 0.31) };
    else if (art === 'stadt') plan = { kind: aufstellen(['kind', 'leihrad', 'bus'], x).kind };
    else if (art === 'ziele' || art === 'wohin') plan = { kind: b / 2 - 4 };
    else if (art === 'allein') plan = { kind: b * 0.385 };
    else if (weit) plan = { kind: b * 0.24 };
    else plan = aufstellen(wer, x);
    regie('zeige', { plan, neu: art !== alt?.art, halt: nurHalt ? b - (art === 'halt' ? 90 : 74) * g : null, ziel: art === 'da' ? b - (ziel === 'schule' ? 122 : 96) * g : null, still: Boolean(was.still), laeuft: Boolean(was.laeuft), lief: Boolean(alt?.laeuft) });
    if (was.rollt) { regie('einrollen'); if (was.laeuft) regie('fahren', true); }
  }, [was, b]); // eslint-disable-line react-hooks/exhaustive-deps

  const bau = hell ? '#6c8fbd' : '#3a3a8e', zielM = (ziel === 'schule' ? 0.34 : ziel === 'haus' ? 0.4 : 0.24) * g, [zielXml, zielKasten] = ziel === 'schule' ? [schule(bau), SCHULE] : ziel === 'haus' ? [haus(bau), HAUS] : [fahne(bau), [-40, -334, 212, 336]];
  const unten = n => Math.round((MASS[n][2] + (schnee && /kind|rad/.test(n) ? 6 : 0)) * k + 11);
  return (
    <View style={{ position: 'absolute', left: 0, bottom: 0, width: b, height: H }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {ebenen.map(({ schluessel: s, H: h, gross: gr, neu, e }) => (
        <View key={s} style={{ position: 'absolute', left: 0, bottom: 0, width: b, height: h }}>
          <Ebene e={e} b={b} H={h} g={g} art={art} eng={eng} aus={dunkel(e.sterne)} mithaus={mithaus} laeuft={Boolean(was.laeuft)} hatheim={hatheim} hatschule={hatschule} gross={gr} neu={neu} ruhe={ruhe} />
        </View>
      ))}
      <View style={fest(0, H - STR, 0, 0)}>
        <Fest name="ziel"><Bild xml={zielXml} kasten={zielKasten} m={zielM} style={fest(zielKasten[0] * zielM, zielKasten[1] * zielM)} /></Fest>
        <Fest name="halt"><Bild xml={haltestelle(farben(hell).hi)} kasten={KASTEN.halt} m={m} style={platz('halt', m)} /></Fest>
        <Animated.View style={[fest(0, -424 * m, b, 1), { backgroundColor: hell ? NAVY : '#ffffff', opacity: wer.includes('bahn') ? 0.45 : 0 }, !ruhe && sanft('opacity', 300)]} />
        {FAEHRT.map(n => <Fahrzeug key={n} name={n} m={m} licht={licht} />)}
        <Fahrrad name="leihrad" m={m} hell={hell} mitMuetze={schnee} /><Fahrrad name="rad" m={m} hell={hell} mitMuetze={schnee} />
        <Kind m={m} hell={hell} kleid={kleid} />
        <Schild wert={BILD.fest.halt} text={nurHalt ? haltText : null} gold warte={500} unten={unten('halt')} ruhe={ruhe} />
        {LEUTE.map(n => { const i = figuren.findIndex(f => f.wer === n), f = figuren[i]; return <Schild key={n} wer={n} wert={BILD.mitte[n]} text={f?.text} gold={Boolean(f?.gold)} warte={f?.gold ? 240 : 60 + i * 30} unten={unten(n === 'kind' && schirm ? 'schirm' : n)} ruhe={ruhe} />; })}
      </View>
    </View>
  );
});

// Nur das Kind, an derselben Stelle wie auf der Bühne: Das Bild einer neuen Stadt fliegt hinter ihm vorbei. Steht an der Unterkante der Bühne
export const Vordergrund = ({ b, hell }) => <View style={fest(0, -STR, 0, 0)}><Kind m={M * mass(b).k} hell={hell} kleid="geht" /></View>;

// Kleines Bild einer Stadt für die Auswahl. breite: Ausschnitt in Punkten der großen Bühne
export const Kleinbild = memo(function Kleinbild({ stadt, zeit, breite, w, h, style }) {
  const { himmel: verlauf, viewBox, xml } = kleinbild(stadt, zeit, breite), [x, y, bw, bh] = viewBox.split(' ').map(Number), m = Math.max(w / bw, h / bh);
  // Der Himmel reicht über den Ausschnitt hinaus, darum ist er höher als das Bild
  return (
    <View style={[{ width: w, height: h, overflow: 'hidden' }, style]}>
      <View style={[fest(0, h / 2 - (y + bh / 2) * m - 388 * m, w, 388 * m), { backgroundImage: verlauf }]} />
      <Bild xml={xml} kasten={[x, y, bw, bh]} m={m} style={fest((w - bw * m) / 2, (h - bh * m) / 2)} />
    </View>
  );
});
