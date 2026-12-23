// Was Startseite und Einführung gemeinsam haben
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, useColorScheme, useWindowDimensions } from 'react-native';
import { EINGABE, GOLD_HELL, KARTE, LINIE, NAVY, RAHMEN, TEXT } from './farben';
import { sucheAdresse } from './logik';

// Große Überschriften und Knöpfe wachsen bei großer Schrift nur bis hierhin mit, sonst brechen sie mitten im Wort um.
export const GROSS = 1.6;
// Bei sehr großer Schrift stehen Dinge untereinander, die sonst nebeneinander passen.
export const useSehrGross = () => useWindowDimensions().fontScale > 1.5;

// 🚲 ist auf dunklem Grund kaum zu sehen.
export function useZeichen() {
  const dunkel = useColorScheme() === 'dark';
  return symbol => (dunkel && symbol === '🚲' ? '🚴' : symbol);
}

// Vorschläge beim Tippen. gewaehlt: bereits bekannte Adresse, die nicht noch einmal gesucht werden muss
export function useVorschlaege(adresse, gewaehlt, offen, stadt) {
  const [vorschlaege, setVorschlaege] = useState([]);
  useEffect(() => {
    setVorschlaege([]);
    const text = adresse.trim();
    if (!offen || text.length < 4 || gewaehlt?.name === text) return;
    let gueltig = true;
    const timer = setTimeout(() => {
      sucheAdresse(text, stadt).then(
        liste => gueltig && setVorschlaege(liste),
        () => {}, // beim Absenden wird erneut gesucht
      );
    }, 350);
    return () => {
      gueltig = false;
      clearTimeout(timer);
    };
  }, [adresse, gewaehlt, offen, stadt]);
  return vorschlaege;
}

export const Adressfeld = props => (
  <TextInput
    style={b.feld} selectTextOnFocus placeholder="Straße, Hausnummer, Ort" placeholderTextColor={TEXT}
    autoCorrect={false} clearButtonMode="while-editing" {...props}
  />
);

// Zeile in der Liste unter dem Adressfeld
export const Eintrag = ({ name, tun }) => (
  <Pressable accessibilityRole="button" onPress={tun} style={({ pressed }) => [b.eintrag, pressed && b.aktiv]}>
    <Text style={b.eintragText}>{name}</Text>
  </Pressable>
);

export const Nebenknopf = ({ text, tun, style, ...rest }) => (
  <Pressable accessibilityRole="button" onPress={tun} style={({ pressed }) => [b.knopf, style, pressed && b.aktiv]} {...rest}>
    <Text style={b.knopfText}>{text}</Text>
  </Pressable>
);

const b = StyleSheet.create({
  feld: { minHeight: 50, paddingHorizontal: 14, borderWidth: 1, borderColor: RAHMEN, backgroundColor: KARTE, color: EINGABE, fontSize: 16 },
  eintrag: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: LINIE },
  eintragText: { fontSize: 15, color: EINGABE },
  aktiv: { backgroundColor: GOLD_HELL },
  knopf: {
    minHeight: 46, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: RAHMEN, backgroundColor: KARTE,
  },
  knopfText: { fontSize: 15, lineHeight: 20, fontWeight: '700', color: NAVY, textAlign: 'center' },
});
