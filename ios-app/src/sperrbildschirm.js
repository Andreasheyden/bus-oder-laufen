import { after, createLiveActivity } from 'expo-widgets';
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint, font, foregroundStyle, layoutPriority, lineLimit, minimumScaleFactor, monospacedDigit, multilineTextAlignment, padding,
} from '@expo/ui/swift-ui/modifiers';
import { uhr } from './logik';

// Countdown auf dem Sperrbildschirm als Live-Aktivität. Diese Funktion läuft im Widget, getrennt von der App. Sie darf nichts von
// außerhalb verwenden außer den Bausteinen aus @expo/ui, und die nur unter ihrem eigenen Namen.
const Ansicht = props => {
  'widget';
  const { titel, ankunft, stand, von, losgehen, losUm, abfahrt, abUm } = props;
  const weiss = '#FFFFFF';
  const matt = '#C9CCDA';
  const gold = '#E3B93F';
  const text = (inhalt, groesse, farbe, staerke = 'regular', vorrang = 0) => (
    <Text modifiers={[font({ size: groesse, weight: staerke }), foregroundStyle(farbe), lineLimit(1), minimumScaleFactor(0.7), layoutPriority(vorrang)]}>{inhalt}</Text>
  );
  // Die Uhren zählt iOS selbst herunter, ohne dass die App läuft. Danach bleiben sie bei 0:00 stehen.
  const zaehler = (bis, groesse, seite) => (
    <Text
      timerInterval={{ lower: new Date(von), upper: new Date(bis) }} countsDown
      modifiers={[font({ size: groesse, weight: 'bold' }), monospacedDigit(), foregroundStyle(weiss), lineLimit(1), multilineTextAlignment(seite)]}
    />
  );
  return {
    banner: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ all: 16 }), activityBackgroundTint('#000040')]}>
        <HStack spacing={8}>
          {text(titel, 16, weiss, 'semibold')}
          <Spacer />
          {text(ankunft, 14, weiss, 'regular', 1)}
        </HStack>
        <HStack spacing={8}>
          <VStack alignment="leading" spacing={0}>
            {text(losUm, 13, gold, 'semibold')}
            {zaehler(losgehen, 32, 'leading')}
          </VStack>
          <Spacer />
          <VStack alignment="trailing" spacing={0}>
            {text(abUm, 13, matt)}
            {zaehler(abfahrt, 24, 'trailing')}
          </VStack>
        </HStack>
        {text(stand, 11, matt)}
      </VStack>
    ),
    // Für die Dynamic Island vorgeschrieben. Dort steht nichts, weil der Countdown gleich als beendet gilt, siehe unten.
    compactLeading: text('🚋', 14, weiss),
    compactTrailing: zaehler(losgehen, 14, 'trailing'),
    minimal: text('🚋', 14, weiss),
  };
};

const aktivitaet = createLiveActivity('Losgehen', Ansicht);
let gezeigt = null; // getInstances() hilft hier nicht: Es lässt beendete weg, und unserer gilt gleich als beendet

// Der Countdown ist Beiwerk: Klappt es nicht oder hat man Live-Aktivitäten ausgeschaltet, bleibt die Mitteilung.
// Er gilt sofort als beendet und steht nur bis zur Abfahrt da. So verschwindet er von selbst, auch wenn die App längst geschlossen ist.
// Eine laufende Live-Aktivität könnte ohne Server niemand wegräumen, sie stünde noch Stunden später da.
export async function zeigeCountdown({ symbol, linie, haltestelle, eta, zeiten: { losgehen, abfahrt } }) {
  await loescheCountdown();
  try {
    const jetzt = Date.now();
    gezeigt = aktivitaet.start({
      titel: `${symbol} ${linie} ab ${haltestelle}`, ankunft: `Ankunft ${eta}`, stand: `Stand ${uhr(jetzt)}. Neue Verspätungen siehst du in der App.`,
      von: jetzt, losgehen, losUm: `Losgehen ${uhr(losgehen)}`, abfahrt, abUm: `Abfahrt ${uhr(abfahrt)}`,
    }, undefined, new Date(abfahrt));
    await gezeigt.end(after(new Date(abfahrt)));
  } catch {
    // dann eben nur die Mitteilung
  }
}
// Bei neuen Verspätungen. Nach einem Neustart der App ist der alte Countdown nicht mehr greifbar, ein zweiter daneben würde nur verwirren.
export const verschiebeCountdown = karte => (gezeigt ? zeigeCountdown(karte) : null);
export async function loescheCountdown() {
  const alt = gezeigt;
  gezeigt = null;
  try {
    await alt?.end('immediate');
  } catch {
    // schon verschwunden
  }
}
