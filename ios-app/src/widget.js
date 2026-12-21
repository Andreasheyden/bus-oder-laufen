import { createWidget } from 'expo-widgets';
import { HStack, Link, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background, containerBackground, cornerRadius, font, foregroundStyle, frame, layoutPriority, lineLimit, minimumScaleFactor, monospacedDigit, multilineTextAlignment, padding, strokeBorder,
} from '@expo/ui/swift-ui/modifiers';
import { LEER, widgetPlan } from './widgetplan';

// Diese Funktion läuft im Widget, getrennt von der App. Sie darf nichts von außerhalb verwenden
// außer den Bausteinen aus @expo/ui, und die nur unter ihrem eigenen Namen.
const Ansicht = (props, umgebung) => {
  'widget';
  const { symbol, titel, was, von, bis, uhrzeit, zeile, ankunft, stand, ziel } = props;
  const sperrbildschirm = umgebung.widgetFamily === 'accessoryRectangular';
  const breit = umgebung.widgetFamily === 'systemMedium';
  const weiss = '#FFFFFF';
  const matt = '#C9CCDA';
  const gold = '#E3B93F';

  const text = (inhalt, groesse, farbe, staerke = 'regular', zeilen = 1) => (inhalt ? (
    <Text modifiers={[font({ size: groesse, weight: staerke }), foregroundStyle(farbe), lineLimit(zeilen), minimumScaleFactor(0.8)]}>{inhalt}</Text>
  ) : null);
  // Die Uhr zählt iOS selbst herunter, ohne dass die App läuft.
  const uhr = groesse => {
    const stil = [
      font({ size: groesse, weight: 'bold' }), monospacedDigit(), foregroundStyle(weiss), lineLimit(1), minimumScaleFactor(0.6),
      multilineTextAlignment('leading'),
    ];
    if (bis) return <Text timerInterval={{ lower: new Date(von), upper: new Date(bis) }} countsDown modifiers={stil} />;
    return uhrzeit ? <Text modifiers={stil}>{uhrzeit}</Text> : null;
  };

  const voll = { maxWidth: Infinity, maxHeight: Infinity, alignment: 'leading' };
  if (sperrbildschirm) {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[frame(voll), containerBackground('clear', 'widget')]}>
        {text(titel, 15, weiss, 'semibold')}
        {was ? (
          <HStack spacing={4}>
            {/* Ohne Vorrang nimmt sich die Uhr die halbe Breite, und „Jetzt losgehen!“ wird abgeschnitten. */}
            <Text modifiers={[font({ size: 14 }), foregroundStyle(weiss), lineLimit(1), layoutPriority(1)]}>{was}</Text>
            {uhr(14)}
          </HStack>
        ) : null}
        {text(zeile, 13, weiss)}
      </VStack>
    );
  }

  // Vor iOS 17 gibt es weder Widget-Hintergrund noch Innenabstand, dann kommt beides von hier.
  const rahmen = umgebung.widgetContentMargins
    ? [frame(voll), containerBackground('#000040', 'widget')]
    : [padding({ all: 16 }), frame(voll), background('#000040')];

  // Nur das breite Widget kennt mehrere Tippflächen. Das kleine öffnet die App, die dann selbst das passende Ziel vorschlägt.
  // Bei „Transparent“ und „Eingefärbt“ macht iOS alles einfarbig. Eine Fläche würde dort die Schrift verschlucken, deshalb gibt es nur einen Rand.
  const knopf = umgebung.widgetRenderingMode === 'fullColor'
    ? [background('#2E2E6B'), cornerRadius(9)]
    : [strokeBorder({ content: '#FFFFFFB3', shape: 'roundedRectangle', cornerRadius: 9 })];
  const flaeche = (name, wohin) => (
    <Link destination={`busoderlaufen://${wohin}`}>
      <Text
        modifiers={[
          font({ size: 14, weight: 'semibold' }), foregroundStyle(weiss), lineLimit(1), padding({ vertical: 6 }),
          frame({ maxWidth: Infinity }), ...knopf,
        ]}
      >
        {name}
      </Text>
    </Link>
  );
  const tippflaechen = (
    <HStack spacing={10}>
      {flaeche('🏠 Nach Hause', 'zuhause')}
      {flaeche('🏫 Zur Schule', 'schule')}
    </HStack>
  );

  if (!was) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={rahmen}>
        {text(symbol, 26, weiss)}
        <Spacer />
        {text(titel, 18, weiss, 'bold', 2)}
        {text(breit ? 'Wohin soll es gehen?' : zeile, 12, matt)}
        {breit ? tippflaechen : null}
      </VStack>
    );
  }
  const links = (
    <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
      {text(`${symbol} ${titel}`, 16, weiss, 'semibold')}
      <Spacer />
      {text(was, 13, gold, 'semibold')}
      {uhr(breit ? 26 : 30)}
      {breit ? null : text(zeile, 12, weiss)}
      {breit ? null : text(stand, 11, matt)}
    </VStack>
  );
  if (!breit) return <VStack alignment="leading" spacing={0} modifiers={rahmen}>{links}</VStack>;
  return (
    <VStack alignment="leading" spacing={8} modifiers={rahmen}>
      <HStack spacing={14}>
        {links}
        <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          {text(ziel, 13, gold, 'semibold')}
          <Spacer />
          {text(zeile, 14, weiss, 'regular', 2)}
          {text(ankunft, 14, weiss)}
          {text(stand, 12, matt)}
        </VStack>
      </HStack>
      {tippflaechen}
    </VStack>
  );
};

const widget = createWidget('BusOderLaufen', Ansicht, LEER);

// Das Widget ist Beiwerk: Klappt es nicht, läuft die App trotzdem weiter.
export function zeigeImWidget(ergebnis, ziel) {
  try {
    widget.updateTimeline(widgetPlan(ergebnis, ziel).map(({ ab, inhalt }) => ({ date: new Date(ab), props: inhalt })));
  } catch {
    // bleibt beim bisherigen Stand, der nach der Abfahrt von selbst verschwindet
  }
}
