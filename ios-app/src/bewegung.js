// Übergänge: überall dieselben Zeiten und Kurven. Mit der Einstellung „Bewegung reduzieren“ steht alles sofort.
import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';
import * as Haptics from 'expo-haptics';

let ruhe = false;
const hoerer = new Set(), merke = an => { if (an !== ruhe) { ruhe = an; hoerer.forEach(f => f()); } };
AccessibilityInfo.isReduceMotionEnabled().then(merke);
AccessibilityInfo.addEventListener('reduceMotionChanged', merke);
export const istRuhe = () => ruhe;
export const useRuhe = () => useSyncExternalStore(f => { hoerer.add(f); return () => hoerer.delete(f); }, istRuhe);

// Einmalige Bewegung von einem Zustand in den anderen
export const film = (from, to, dauer, kurve = 'ease-out', mehr) => ({ animationName: { from, to }, animationDuration: dauer, animationTimingFunction: kurve, animationFillMode: 'both', ...mehr });
// Weicher Übergang, sobald sich ein Wert ändert
export const sanft = (was, dauer = 200, kurve = 'ease-in-out', warte = 0) => ({ transitionProperty: was, transitionDuration: dauer, transitionTimingFunction: kurve, transitionDelay: warte });
const still = [{ translateY: 0 }];
export const REIN = film({ opacity: 0.4, transform: [{ translateY: 8 }] }, { opacity: 1, transform: still }, 300);
export const EIN = film({ opacity: 0 }, { opacity: 1 }, 400);
export const PULS = { animationName: { from: { transform: [{ scale: 1 }] }, '40%': { transform: [{ scale: 1.03 }] }, to: { transform: [{ scale: 1 }] } }, animationDuration: 400, animationTimingFunction: 'ease-out' };
export const DREHEN = { animationName: { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } }, animationDuration: 800, animationTimingFunction: 'linear', animationIterationCount: 'infinite' };

// Fühlbare Rückmeldung. Fehlt der Motor, etwa im Simulator, passiert nichts.
const { ImpactFeedbackStyle: S, NotificationFeedbackType: N } = Haptics, nichts = () => {};
export const fuehle = {
  wahl: () => Haptics.selectionAsync().catch(nichts),
  knopf: () => Haptics.impactAsync(S.Light).catch(nichts),
  los: () => Haptics.impactAsync(S.Heavy).catch(nichts),
  gut: () => Haptics.notificationAsync(N.Success).catch(nichts),
  schlecht: () => Haptics.notificationAsync(N.Warning).catch(nichts),
};
