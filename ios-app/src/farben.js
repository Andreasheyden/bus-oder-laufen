// Farben für hell und dunkel, dieselben wie in der Web-App. iOS wechselt sie von selbst mit dem System.
import { DynamicColorIOS } from 'react-native';

const farbe = (light, dark) => DynamicColorIOS({ light, dark });

export const NAVY = farbe('#000040', '#e8ebff'); // Überschriften, Links und Zeichen
export const KNOPF = farbe('#000040', '#4a57cc'); // Flächen mit weißer Schrift
export const GOLD = farbe('#c49922', '#d6aa34');
export const GOLD_HELL = farbe('#f3ebd3', '#383016');
export const MARKE = farbe('#ead9a8', '#66500f');
export const GRAU = farbe('#e6ebed', '#0d0f1c'); // Seite
export const KARTE = farbe('#ffffff', '#1a1d2f');
export const STREIFEN = farbe('#f4f6f7', '#23273d');
export const TEXT = farbe('#505050', '#c4c8d8');
export const EINGABE = farbe('#222222', '#f2f3fa');
export const LINIE = farbe('#d3dadd', '#353a52');
export const RAHMEN = farbe('#7d878c', '#8087a5');
export const ROT = farbe('#9c1c10', '#ffa196');
export const ROT_HELL = farbe('#fbe5e2', '#4a1912');
export const ROT_TEXT = farbe('#6d140b', '#ffd9d3');
export const GRUEN = farbe('#1d5c34', '#b9edca');
export const GRUEN_HELL = farbe('#e0f0e5', '#173f28');
export const GELB = farbe('#5c4300', '#ffe7a6');
export const GELB_HELL = farbe('#fff0bd', '#4a3a0c');
export const BLAU = farbe('#0b3a66', '#d3e8ff');
export const BLAU_HELL = farbe('#cfe3f8', '#173a5e');
export const SCHLEIER = farbe('rgba(0,0,64,0.35)', 'rgba(0,0,0,0.65)');
export const LOGOGRUND = farbe('rgba(255,255,255,0)', '#ffffff'); // Die Logos der Schulen sind für hellen Grund gemacht
