// Symbole der Oberfläche, selbst gezeichnet: 24 × 24, Strich 2, runde Enden. Dieselben wie in der Web-App, dazu Glocke und Code.
import { useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';

const PFADE = {
  nadel: 'M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 0 1 14 0M9.5 10a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0',
  nadelaus: 'M8.2 4.2A7 7 0 0 1 19 10c0 1.5-.5 3-1.2 4.4M15.3 17.8C13.6 19.8 12 21 12 21s-7-6-7-11c0-1 .2-1.9.5-2.7M3 3l18 18',
  neu: 'M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8.5M20.5 3.5v5h-5',
  haken: 'M5 12.5l4.5 4.5L19 7.5',
  kreuz: 'M6 6l12 12M18 6 6 18',
  rechts: 'M9.5 6l6 6-6 6',
  pfeil: 'M6 9.5l6 6 6-6',
  vor: 'M4.5 12h15M13.5 6l6 6-6 6',
  rueck: 'M19.5 12h-15M10.5 6l-6 6 6 6',
  regler: 'M4 8h9M17 8h3M4 16h3M11 16h9M13 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7 16a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  uhr: 'M3.5 12a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0 -17 0M12 7.5V12l3 2',
  haus: 'M3 11 12 3l9 8M5.5 9.5V20h13V9.5M10 20v-6h4v6',
  ranzen: 'M5 11a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v8a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6M9 11h6M8.5 21v-5h7v5',
  lupe: 'M4.5 11a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M16 16l4.5 4.5',
  stern: 'M12 3.5l2.6 5.3 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.6l5.9-.8Z',
  schloss: 'M7 11h10a2 2 0 0 1 2 2v5.5a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-5.5a2 2 0 0 1 2 -2zM8 11V8a4 4 0 0 1 8 0v3',
  handy: 'M9 3h6a2.5 2.5 0 0 1 2.5 2.5v13a2.5 2.5 0 0 1 -2.5 2.5h-6a2.5 2.5 0 0 1 -2.5 -2.5v-13a2.5 2.5 0 0 1 2.5 -2.5zM11 18h2',
  warnung: 'M12 4 2.8 20h18.4ZM12 10v4.5M12 17.3h.01',
  aus: 'M3 3l18 18M8.8 16.2a4.6 4.6 0 0 1 6.4 0M5.6 12.7a9 9 0 0 1 4.2-2.5M14.7 10.4a9 9 0 0 1 3.7 2.3M2.5 9a14 14 0 0 1 4.2-2.7M10.5 5.1A14 14 0 0 1 21.5 9M12 19.8h.01',
  schirm: 'M3.5 12.5a8.5 8.5 0 0 1 17 0ZM12 4V2.8M12 12.5V19a2 2 0 0 1-4 0',
  schnee: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5l2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2',
  regen: 'M7.5 14.5h9.3a3.9 3.9 0 0 0 .6-7.75A5.6 5.6 0 0 0 6.5 7.7a3.45 3.45 0 0 0 1 6.8ZM8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5',
  nebel: 'M5 8h14M3 12h12M18 12h3M6 16h13M9 20h7M9 4h7',
  wolke: 'M7.5 18.5h9.3a4.2 4.2 0 0 0 .7-8.34A5.8 5.8 0 0 0 6.3 11.2a3.7 3.7 0 0 0 1.2 7.3Z',
  sonne: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M18.4 5.6l-1.1 1.1M6.7 17.3l-1.1 1.1',
  mond: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5',
  gehen: 'M11.5 4.2a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M12.3 8.5 11 14l3.2 2.6L15.5 21M11 14l-1 3.7L7.3 21M12.3 8.5 8.8 10.3 8 13.5M12.3 8.5l2.4 3 3.1.7',
  rad: 'M1.8 16.5a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0 -7.4 0M14.8 16.5a3.7 3.7 0 1 0 7.4 0a3.7 3.7 0 1 0 -7.4 0M5.5 16.5 9 9h6.5l3 7.5M9 9l3 7.5L15.5 9M7.5 9h3M15.5 9l-.7-2.5H17',
  bus: 'M7 3.5h10a3 3 0 0 1 3 3v8.5a3 3 0 0 1 -3 3h-10a3 3 0 0 1 -3 -3v-8.5a3 3 0 0 1 3 -3zM4 11.5h16M7.5 18v2.5M16.5 18v2.5M8 14.8h.01M16 14.8h.01',
  bahn: 'M8 5h8a3 3 0 0 1 3 3v7a3 3 0 0 1 -3 3h-8a3 3 0 0 1 -3 -3v-7a3 3 0 0 1 3 -3zM5 12h14M9 2.5h6M12 2.5V5M8 21l1.5-3M16 21l-1.5-3M8.5 15h.01M15.5 15h.01',
  karte: 'M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6zM9 4v14M15 6v14',
  senden: 'M4 20.5l1.3-4.1A8 8 0 1 1 8.3 19.2z',
  glocke: 'M12 3.5a6 6 0 0 0-6 6v4L4.2 17.5h15.6L18 13.5v-4a6 6 0 0 0-6-6ZM9.8 20.5a2.5 2.5 0 0 0 4.4 0',
  code: 'M7.5 7.5 3 12l4.5 4.5M16.5 7.5 21 12l-4.5 4.5M13.8 5l-3.6 14',
};

// Symbole wachsen mit der Schrift, aber nicht so weit, dass sie den Text verdrängen
export const useGroesse = gross => gross * Math.min(1.5, Math.max(1, useWindowDimensions().fontScale));

export default function Zeichen({ name, farbe, gross = 24, fuellung = 'none' }) {
  const g = useGroesse(gross);
  return (
    <Svg width={g} height={g} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path d={PFADE[name]} fill={fuellung} stroke={farbe} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
