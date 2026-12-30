// Zahlen, bei denen sich nur bewegt, was sich ändert: Die alte Ziffer rutscht nach unten weg, die neue kommt von oben.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { film, useRuhe } from './bewegung';

// Nur 8 Punkte: So erreicht die alte Ziffer auch unterwegs nie die Zeile darunter
const KOMMT = film({ opacity: 0, transform: [{ translateY: -8 }] }, { opacity: 1, transform: [{ translateY: 0 }] }, 250);
const GEHT = film({ opacity: 1, transform: [{ translateY: 0 }] }, { opacity: 0, transform: [{ translateY: 8 }] }, 250, 'ease-in');

// Die alte Ziffer darf breiter sein als die neue: Neben der schmalen 1 fehlte ihr sonst der rechte Rand
const ALT = { position: 'absolute', left: 0, top: 0, right: -80 };

function Ziffer({ z, ...text }) {
  const ruhe = useRuhe(), [s, setS] = useState({ z, alt: null, nr: 0 });
  if (s.z !== z) setS({ z, alt: ruhe ? null : s.z, nr: s.nr + 1 });
  useEffect(() => {
    if (s.alt == null) return;
    const uhr = setTimeout(() => setS(v => ({ ...v, alt: null })), 280);
    return () => clearTimeout(uhr);
  }, [s.nr]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View>
      {s.alt != null && <Animated.Text key={`a${s.nr}`} {...text} style={[text.style, ALT, GEHT]}>{s.alt}</Animated.Text>}
      {ruhe ? <Text {...text}>{s.z}</Text> : <Animated.Text key={s.nr} {...text} style={[text.style, s.nr ? KOMMT : null]}>{s.z}</Animated.Text>}
    </View>
  );
}

// Von rechts gezählt, damit „9 min“ und „10 min“ an derselben Stelle weiterlaufen. einheit: Stil für alles, was keine Ziffer ist
export default function Ziffern({ children, style, einheit, zeile, ...text }) {
  const teile = String(children).match(/\d|[^\d]+/g) ?? [], { marginTop, marginBottom, ...schrift } = StyleSheet.flatten(style); // Ränder gehören an die Reihe, sonst stimmt die Grundlinie nicht
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', marginTop, marginBottom }, zeile]} accessible={false}>
      {teile.map((z, i) => <Ziffer key={teile.length - i} z={z} {...text} style={[schrift, /\d/.test(z) ? null : einheit]} />)}
    </View>
  );
}
