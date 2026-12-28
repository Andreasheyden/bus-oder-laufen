// Farben für hell und dunkel, dieselben wie in der Web-App. Die Bühne richtet sich nicht danach, dort zählt der Himmel.
import { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';

const HELL = { dunkel: false, ink: '#000040', ink2: '#4a4e74', line: '#d9dcec', bg: '#eef0f8', card: '#ffffff', feld: '#e0e3f1', kasten: '#eef0f8', leer: '#d9ddef', gleit: '#ffffff', goldsoft: '#faf1d8', goldink: '#6b4f00', ok: '#14532d', oksoft: '#dcf0e2', punkt: '#2e9e5b', bad: '#9c1c10', badsoft: '#fbe5e1', knopf: '#000040', aufknopf: '#ffffff', blass: '#7a81b5', glanz: 'rgba(255,255,255,0.7)', fkasten: '#ffffff' };
const DUNKEL = { dunkel: true, ink: '#eef0ff', ink2: '#b8bcda', line: '#2b2f54', bg: '#0a0c1e', card: '#161932', feld: '#22264a', kasten: '#22264a', leer: '#363b66', gleit: '#3a4078', goldsoft: '#352d14', goldink: '#f3d27a', ok: '#a7e6bd', oksoft: '#143423', punkt: '#4fd08a', bad: '#ffb0a5', badsoft: '#42201c', knopf: '#e3b93f', aufknopf: '#000040', blass: '#7f86bd', glanz: 'rgba(255,255,255,0.1)', fkasten: '#22264a' };
export const ImFenster = createContext(false); // im Fenster von unten ist der Grund dunkler, darum sind die Kästen dort heller
export function useFarben() {
  const f = useColorScheme() === 'dark' ? DUNKEL : HELL;
  return useContext(ImFenster) ? { ...f, kasten: f.fkasten } : f;
}
