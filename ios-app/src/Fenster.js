// Fenster von unten: Einstellungen und alles, was man eingibt. Seiten liegen übereinander, die letzte ist zu sehen.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEV_MIN, devRest, einfuehrung, male, oeffne, radwahl, tippt, tu, useSekunde, z, zu, zurueck } from './ablauf';
import { devUhr, meldung } from './ansicht';
import { Schulen, Staedte, Vorschlaege, Zuhausefeld } from './Auswahl';
import { Druck, Eingabe, Fliess, Kasten, Klein, Knopf, S, Schalter, Segment, Stark, Tipp, Ueberschrift, Wort, Zeichen, Zeile, trennbar, useGross } from './Bausteine';
import { sanft, useRuhe } from './bewegung';
import { AUSGESCHALTET } from './erinnerung';
import { ImFenster, useFarben } from './farben';
import { BEGINNZEITEN, STAEDTE, protokollZeile, schulfrei, schulname, stadtMit, uhr } from './logik';
import { ladeLetzte, ladeZiele } from './speicher';
import UeberApp from './UeberApp';

// ---- Seiten ----
const TAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag'];
const beginnKurz = () => (!z.beginne.some(Boolean) ? 'Eintragen' : z.beginne.every(b => b === z.beginne[0]) ? z.beginne[0] : 'Je Wochentag');

// Zum Testen von unterwegs. Gerechnet wird, wenn das Fenster zugeht.
function Devmodus() {
  useSekunde();
  const F = useFarben(), an = devRest() > 0, { kurz, lang } = devUhr(), ab = `ab Rathaus ${z.stadt.name}`;
  const text = an ? `Rechnet ${ab}, geht in ${kurz}\u00a0min von selbst aus` : `Zum Testen: rechnet ${DEV_MIN} Minuten lang ${ab}`;
  return (
    <View style={S.zeile}>
      <Zeichen name="code" farbe={F.ink} />
      <View style={S.wtext} accessibilityElementsHidden><Wort>Dev-Modus</Wort><Klein style={{ fontVariant: ['tabular-nums'] }}>{text}</Klein></View>
      <Schalter an={an} name={`Dev-Modus, ${an ? `rechnet noch ${lang} ${ab}` : text}`} tun={tu.dev} />
    </View>
  );
}
function Einstellungen() {
  const F = useFarben(), gross = useGross(), rad = radwahl(), { leihrad } = z.stadt;
  const text = { nein: 'Vergleicht nur Bus, Bahn und Fußweg', dabei: 'Vergleicht auch den Weg mit deinem Rad', leihrad: `Vergleicht auch mit dem nächsten freien ${leihrad?.name}, ${leihrad?.alter}` }[rad];
  return (
    <>
      <Kasten>
        <View style={{ gap: 8, paddingHorizontal: 16, paddingBottom: 16 }}>
          <View style={[S.reihe, { minHeight: 56, marginBottom: -8 }]}><Zeichen name="rad" farbe={F.ink} /><Wort>Fahrrad</Wort></View>
          <Segment name="Fahrrad" wahl={[['nein', 'Nein'], ['dabei', 'Dabei'], ...(leihrad ? [['leihrad', 'Leihrad']] : [])]} gewaehlt={rad} waehle={tu.rad} />
          <Klein lineBreakStrategyIOS="push-out">{text}</Klein>
        </View>
      </Kasten>
      <Kasten>
        <Zeile name="uhr" titel="Schulbeginn" wert={beginnKurz()} klein={z.beginne.some(Boolean) && schulfrei(z.stadt.land) ? 'Heute ist schulfrei' : 'Montag bis Freitag'} tun={() => oeffne('beginn')} />
        <Zeile name="ranzen" titel="Schule" wert={z.schule ? 'Ändern' : 'Auswählen'} klein={!z.schule ? 'Noch keine gewählt' : gross ? trennbar(schulname(z.schule)) : schulname(z.schule)} tun={() => oeffne('schule')} />
        <Zeile name="haus" titel="Zuhause" wert={z.zuhause ? 'Ändern' : 'Eingeben'} klein="Nur auf diesem iPhone" tun={() => oeffne('zuhause')} />
        <Zeile name="nadel" titel="Stadt" wert={z.stadt.name} tun={() => oeffne('stadt')} />
      </Kasten>
      <Kasten><Zeile name="schloss" titel="Gespeicherte Daten" klein="Ansehen und löschen" tun={() => oeffne('daten')} /></Kasten>
      <Kasten><Devmodus /></Kasten>
    </>
  );
}

// Eine Zeile mit Haken, von denen eine gewählt ist
function Wahlzeile({ text, an, tun }) {
  const F = useFarben(), ruhe = useRuhe();
  return (
    <Druck tief={0.985} onPress={tun} accessibilityLabel={text} accessibilityState={{ selected: an }} style={S.zeile}>
      <Wort style={[an && S.stark, S.wtext]}>{text}</Wort>
      <Animated.View style={[{ opacity: an ? 1 : 0, transform: [{ scale: an ? 1 : 0.8 }] }, !ruhe && sanft(['opacity', 'transform'], 200, 'ease-out')]}><Zeichen name="haken" farbe={F.ink} /></Animated.View>
    </Druck>
  );
}
const zeitpunkt = um => `${new Date(um).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' })}, ${uhr(um)} Uhr`;
function Schulbeginn({ plan }) {
  const [verboten, setVerboten] = useState(false), womit = z.schultage, problem = verboten ? AUSGESCHALTET : womit ? plan.fehler : '', eingetragen = z.beginne.some(Boolean);
  const fehlt = !z.zuhause ? ['Trag zuerst dein Zuhause ein', 'Gerechnet wird von dort aus', 'zuhause', 'haus', 'Zuhause eingeben'] : !z.schule ? ['Wähle zuerst deine Schule', 'Dann weiß die App, wohin es geht', 'schule', 'ranzen', 'Schule auswählen'] : null;
  return (
    <>
      <View><Ueberschrift>Wann fängt dein Unterricht an?</Ueberschrift><Fliess>Dann sagt dir die App, wann du spätestens losmusst.</Fliess></View>
      <Kasten>{TAGE.map((tag, i) => <Zeile key={tag} titel={tag} wert={z.beginne[i] ? `${z.beginne[i]} Uhr` : 'Keine Angabe'} tun={() => tu.tag(i)} />)}</Kasten>
      <Klein>Die erste Zeit gilt gleich für alle Tage, danach kannst du jeden Tag einzeln ändern. In den Ferien und am Wochenende zählt sie nicht.</Klein>
      <View style={{ marginTop: 8 }}><Ueberschrift>An jedem Schultag erinnern</Ueberschrift><Fliess>Zehn Minuten, bevor du spätestens losmusst, bekommst du eine Mitteilung. Womit kommst du zur Schule?</Fliess></View>
      {fehlt ? <><Tipp name={fehlt[3]} titel={fehlt[0]} text={fehlt[1]} /><Knopf art="neben" name={fehlt[3]} text={fehlt[4]} tun={() => oeffne(fehlt[2])} /></> : (
        <>
          <Kasten>{[[null, 'Keine Erinnerung'], ['fahrt', 'Mit Bus und Bahn'], ['fuss', 'Zu Fuß'], ['rad', 'Mit dem Fahrrad']].map(([art, text]) => <Wahlzeile key={text} text={text} an={art === womit} tun={async () => setVerboten(!await tu.schultage(art))} />)}</Kasten>
          {problem ? <Tipp {...meldung(problem, 'glocke')} link={problem === AUSGESCHALTET && { text: 'Einstellungen öffnen', einstellungen: true }} />
            : womit && !eingetragen ? <Tipp name="uhr" titel="Trag noch deinen Schulbeginn ein" text="Erst dann kann die App dich erinnern" />
            : womit && plan.naechste ? <Tipp name="glocke" titel="Nächste Erinnerung" text={zeitpunkt(plan.naechste)} /> : null}
          {womit ? <Klein>Die Zeiten kommen aus dem Fahrplan, Verspätungen siehst du morgens in der App. In den Schulferien und an Feiertagen bleibt es still, bewegliche Ferientage kennt die App aber nur für Frankfurt. Geplant wird für die nächsten 30 Schultage. Öffne die App also ab und zu, dann geht es weiter.</Klein> : null}
        </>
      )}
    </>
  );
}
const Uhrzeit = () => <Kasten>{[null, ...BEGINNZEITEN].map(b => <Wahlzeile key={b ?? 'keine'} text={b ? `${b} Uhr` : 'Keine Angabe'} an={b === (z.beginne[z.tag] ?? null)} tun={() => { tu.beginn(z.tag, b); setTimeout(zurueck, 180); }} />)}</Kasten>;

function Zuhause() {
  const sucht = z.suche.laeuft === 'suche';
  return <><Zuhausefeld fertig={tu.heimspeichern} /><Knopf name={sucht ? 'neu' : 'haken'} dreht={sucht} disabled={Boolean(z.suche.laeuft)} text={sucht ? 'Adresse wird gesucht …' : 'Adresse speichern'} tun={tu.heimspeichern} /></>;
}
function AnderesZiel() {
  const { suche, letzte } = z, andere = letzte.filter(l => l.name !== z.zuhause?.name && l.name !== z.schule?.name);
  return (
    <>
      <View style={S.gruppe}>
        <Stark>Wohin möchtest du?</Stark>
        <Eingabe name="lupe" wert={suche.text} tippt={tippt} placeholder="Straße, Hausnummer, Ort" accessibilityLabel="Wohin möchtest du?" returnKeyType="go" autoFocus={!andere.length} onSubmitEditing={tu.suche} />
        {suche.sucht || suche.laeuft ? <Klein>Wird gesucht …</Klein> : null}
      </View>
      {suche.meldung ? <Tipp {...meldung(suche.meldung)} /> : null}
      {suche.treffer.length ? <Vorschlaege waehle={tu.hin} /> : andere.length > 0 && (
        <View style={S.gruppe}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Ueberschrift>Letzte Ziele</Ueberschrift><Druck onPress={tu.letzteweg} accessibilityLabel="Letzte Ziele löschen" style={{ minHeight: 48, paddingLeft: 16, justifyContent: 'center' }}><Stark>Löschen</Stark></Druck></View>
          <Vorschlaege liste={andere} waehle={tu.hin} />
        </View>
      )}
    </>
  );
}

function Daten() {
  const F = useFarben(), gross = useGross(), weg = z.geloescht;
  const alle = STAEDTE.map(s => ({ s, ...ladeZiele(s), letzte: ladeLetzte(s.id) })).filter(({ s, zuhause, schule, letzte }) => s.id === z.stadt.id || zuhause || schule || letzte.length || ['ziel', 'schule', 'letzte'].some(was => weg[was + s.id]));
  return (
    <>
      <Fliess>Alles hier liegt nur auf diesem iPhone.</Fliess>
      {alle.map(({ s, zuhause, schule, letzte }) => (
        <View key={s.id} style={S.gruppe}>
          <Ueberschrift>{s.name}</Ueberschrift>
          <Kasten>
            {[['ziel', 'haus', 'Zuhause', zuhause?.name], ['schule', 'ranzen', 'Schule', schule && schulname(schule)], ['letzte', 'nadel', 'Letzte Ziele', letzte.map(x => (x.schule ? schulname(x) : x.name.split(', ')[0])).join(', ')]].map(([was, name, titel, wert]) => {
              const zurueckholen = !wert && weg[was + s.id];
              const knopf = wert || zurueckholen ? <Druck onPress={() => (wert ? tu.loesche : tu.zurueckholen)(was, s)} accessibilityLabel={wert ? `${titel} in ${s.name} löschen` : `${titel} in ${s.name} zurückholen`} style={{ minHeight: 48, marginVertical: gross ? 0 : -4, paddingLeft: gross ? 0 : 16, justifyContent: 'center' }}><Stark style={{ color: wert ? F.bad : F.ink }}>{wert ? 'Löschen' : 'Rückgängig'}</Stark></Druck> : null;
              return (
                <View key={was} style={S.zeile}>
                  <Zeichen name={name} farbe={F.ink} />
                  <View style={S.wtext}><View accessible><Wort>{titel}</Wort><Klein>{wert || (zurueckholen ? 'Gelöscht' : 'Nichts gespeichert')}</Klein></View>{gross && knopf}</View>
                  {!gross && knopf}
                </View>
              );
            })}
          </Kasten>
        </View>
      ))}
      <View><Ueberschrift>Letzte Störungen</Ueberschrift>{z.protokoll.length ? z.protokoll.slice(0, 5).map((p, i) => <Fliess key={i}>{stadtMit(p.stadt).name}, {protokollZeile(p)}</Fliess>) : <Fliess>Keine aufgezeichnet</Fliess>}</View>
    </>
  );
}

// knopf: rechts oben. voll: immer so hoch wie möglich, frei: rollt selbst, ab: so weit schon gerollt
const SEITEN = {
  einst: { titel: () => 'Einstellungen', Inhalt: Einstellungen }, beginn: { titel: () => 'Schulbeginn', Inhalt: Schulbeginn }, zuhause: { titel: () => 'Zuhause', knopf: 'Abbrechen', Inhalt: Zuhause },
  zeit: { titel: () => TAGE[z.tag], Inhalt: Uhrzeit, voll: true, ab: schrift => { const b = z.beginne[z.tag] ?? '8:00'; return Math.max(0, (BEGINNZEITEN.indexOf(b) + 1) * (Math.max(56, 24 * Math.min(2, schrift) + 16) + 1) - 130); } },
  schule: { titel: () => 'Deine Schule', Inhalt: Schulen, voll: true, frei: true }, ziel: { titel: () => 'Anderes Ziel', knopf: 'Abbrechen', Inhalt: AnderesZiel }, stadt: { titel: () => 'Stadt wählen', Inhalt: () => <Staedte gewaehlt={z.stadt} waehle={tu.stadtwahl} /> },
  daten: { titel: () => 'Gespeicherte Daten', Inhalt: Daten }, ueber: { titel: () => 'Über die App', Inhalt: () => <UeberApp einfuehrung={einfuehrung} />, voll: true },
};

// ---- Fenster ----
const KOPF = 56, GRIFF = 12;
// Was gerade weggeht, behält seinen Inhalt: Das Element bleibt dasselbe, solange es fest ist
function Fest({ fest, children }) { const letzte = useRef(children); useEffect(() => { if (!fest) letzte.current = children; }); return fest ? letzte.current : children; }
function Blatt({ s, b, hoehe, unten, plan, melde, griff, erste, fest }) {
  const F = useFarben(), ruhe = useRuhe(), { fontScale } = useWindowDimensions(), { titel, knopf = 'Fertig', Inhalt, frei, ab } = SEITEN[s.name], [da, setDa] = useState(erste), kopf = useRef(null);
  useEffect(() => { const t = setTimeout(() => { setDa(true); }, 0), u = setTimeout(() => kopf.current && AccessibilityInfo.sendAccessibilityEvent(kopf.current, 'focus'), 350); return () => { clearTimeout(t); clearTimeout(u); }; }, []);
  const x = s.lage === 'weg' || !da ? b + 32 : s.lage === 'links' ? -0.32 * b : 0; // 32 mehr als die Breite, sonst bleibt am Rand der Schatten stehen
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: b, height: hoehe, backgroundColor: F.bg, boxShadow: '-8px 0 24px rgba(0,0,64,0.1)', transform: [{ translateX: x }] }, !ruhe && sanft('transform', 280)]} accessibilityElementsHidden={s.lage !== 'da'} pointerEvents={s.lage === 'da' ? 'auto' : 'none'}>
      <Fest fest={fest}><View style={{ flex: 1 }}>
      <View {...griff} style={{ flexDirection: 'row', alignItems: 'center', height: KOPF, paddingTop: 8, paddingHorizontal: 16 }}>
        <Text ref={kopf} accessibilityRole="header" maxFontSizeMultiplier={1.6} numberOfLines={1} style={[S.t, S.wtext, { color: F.ink }]}>{titel()}</Text>
        <Druck onPress={zurueck} accessibilityLabel={knopf} style={{ minHeight: 48, paddingLeft: 16, justifyContent: 'center' }}><Stark maxFontSizeMultiplier={1.6}>{knopf}</Stark></Druck>
      </View>
      {frei ? (
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 4, gap: 8 }}><Stark>Schule oder Straße suchen</Stark><Eingabe name="lupe" wert={z.schulsuche} tippt={text => { z.schulsuche = text; male(); }} placeholder="Name oder Straße" accessibilityLabel="Schule oder Straße suchen" returnKeyType="search" onSubmitEditing={() => Keyboard.dismiss()} /></View>
          <View style={{ flex: 1 }}><Inhalt unten={unten} /></View>
        </View>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentOffset={ab ? { x: 0, y: ab(fontScale) } : undefined} onContentSizeChange={(_, h) => melde(s.name, h + KOPF)} contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingTop: 8, paddingBottom: unten }}>
          <Inhalt plan={plan} />
        </ScrollView>
      )}
      </View></Fest>
    </Animated.View>
  );
}
function useTastatur() {
  const [h, setH] = useState(0);
  useEffect(() => { const an = Keyboard.addListener('keyboardWillShow', e => setH(e.endCoordinates.height)), aus = Keyboard.addListener('keyboardWillHide', () => setH(0)); return () => { an.remove(); aus.remove(); }; }, []);
  return h;
}

export default function Fenster({ plan }) {
  const { width: b, height: hoch } = useWindowDimensions(), rand = useSafeAreaInsets(), F = useFarben(), ruhe = useRuhe(), tastatur = useTastatur();
  const [seiten, setSeiten] = useState([]), [masse, setMasse] = useState({}), offen = z.stapel.length > 0, zaehler = useRef(0), dauer = useRef(250);
  const y = useSharedValue(hoch), ganz = useSharedValue(hoch); // so weit ist das Fenster nach unten geschoben, so hoch ist es
  const stapel = z.stapel.join();
  // Neue Seiten schieben sich von rechts herein, die davor weicht nach links. Beim Schließen bleibt alles stehen, bis es unten ist.
  useLayoutEffect(() => {
    if (offen) {
      setSeiten(alt => {
        const da = alt.filter(s => s.lage !== 'weg'), frisch = !da.length || !da.some(s => z.stapel.includes(s.name));
        const neu = z.stapel.map((name, i) => ({ ...(frisch ? null : da.find(s => s.name === name)) ?? { nr: ++zaehler.current }, name, lage: i === z.stapel.length - 1 ? 'da' : 'links' }));
        return frisch ? neu : [...neu, ...da.filter(s => !z.stapel.includes(s.name)).map(s => ({ ...s, lage: 'weg' }))];
      });
      const t = setTimeout(() => setSeiten(alt => (alt.some(s => s.lage === 'weg') ? alt.filter(s => s.lage !== 'weg') : alt)), 320);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => { setSeiten([]); setMasse({}); }, ruhe ? 0 : dauer.current + 40);
    y.value = ruhe ? hoch : withTiming(ganz.value, { duration: dauer.current, easing: Easing.out(Easing.quad) });
    dauer.current = 250;
    return () => clearTimeout(t);
  }, [stapel]); // eslint-disable-line react-hooks/exhaustive-deps

  const oben = seiten.findLast(s => s.lage === 'da'), grenze = hoch - rand.top - 8 - GRIFF - tastatur, soll = !oben ? 0 : SEITEN[oben.name].voll ? grenze : masse[oben.name] ?? 0, zuletzt = useRef(0);
  // Eine neue Seite ist noch nicht gemessen, so lange behält das Fenster seine Höhe
  if (soll || !seiten.length) zuletzt.current = soll;
  const innen = Math.min(grenze, zuletzt.current), bekannt = innen > 0;
  const gesamt = GRIFF + innen + tastatur, war = useRef(false);
  useLayoutEffect(() => {
    if (!bekannt) { war.current = false; return; }
    ganz.value = gesamt;
    if (!war.current && offen) { war.current = true; y.value = gesamt; y.value = ruhe ? 0 : withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) }); }
  }, [bekannt, gesamt, offen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Das Fenster klebt am Finger. Loslassen: weit genug oder mit Schwung nach unten schließt, sonst federt es zurück.
  const griff = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 4 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_e, g) => { y.value = g.dy > 0 ? g.dy : g.dy / 8; },
    onPanResponderRelease: (_e, g) => {
      const h = ganz.value;
      if (g.dy > h / 3 || (g.vy > 0.5 && g.dy > 16)) { dauer.current = Math.round(Math.min(250, Math.max(120, (h - g.dy) / Math.max(1, g.vy)))); zu(); } else y.value = withTiming(0, { duration: 250, easing: Easing.out(Easing.cubic) });
    },
    onPanResponderTerminate: () => { y.value = withTiming(0, { duration: 250 }); },
  })).current.panHandlers;

  const lage = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] })), schleier = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, 1 - y.value / Math.max(1, ganz.value))) }));
  if (!seiten.length) return null;
  const unten = tastatur ? 16 : Math.max(24, rand.bottom), melde = (name, h) => setMasse(alt => (Math.abs((alt[name] ?? 0) - h) < 1 ? alt : { ...alt, [name]: h }));
  return (
    <ImFenster.Provider value>
      <View style={StyleSheet.absoluteFill} accessibilityViewIsModal={offen} onAccessibilityEscape={zurueck} pointerEvents={offen ? 'auto' : 'none'}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,40,0.56)' }, schleier]}><Pressable style={{ flex: 1 }} onPress={() => zu()} accessibilityRole="button" accessibilityLabel="Schließen" /></Animated.View>
        <Animated.View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, opacity: bekannt ? 1 : 0 }, lage]}>
          <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: -300, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: F.bg }} />
          <View {...griff} style={{ height: GRIFF, paddingTop: 8 }}><View style={{ width: 40, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: F.blass }} /></View>
          <Animated.View style={[{ height: innen, overflow: 'hidden' }, war.current && !ruhe && sanft('height', 250)]}>
            {seiten.map((s, i) => <Blatt key={s.nr} fest={!offen || s.lage === 'weg'} s={s} b={b} hoehe={Math.min(grenze, SEITEN[s.name].voll ? grenze : Math.max(innen, masse[s.name] ?? grenze))} unten={unten} plan={plan} melde={melde} griff={griff} erste={i === 0} />)}
          </Animated.View>
          <Animated.View style={[{ height: tastatur }, !ruhe && sanft('height', 250, 'ease-out')]} />
        </Animated.View>
      </View>
    </ImFenster.Provider>
  );
}
