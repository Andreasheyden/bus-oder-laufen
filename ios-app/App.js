import { useEffect } from 'react';
import { View } from 'react-native';
import { Oswald_500Medium, useFonts } from '@expo-google-fonts/oswald';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { starte, useAblauf } from './src/ablauf';
import Fenster from './src/Fenster';
import useSchultagsplan from './src/schultagsplan';
import Seite from './src/Seite';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [schriftDa, schriftFehler] = useFonts({ Oswald_500Medium }), { phase, stadt, schultage, zuhause, schule, beginne } = useAblauf();
  useEffect(() => { starte(); }, []);
  const plan = useSchultagsplan({ geladen: Boolean(phase), womit: schultage, zuhause, schule, beginne, stadt }), bereit = Boolean((schriftDa || schriftFehler) && phase);
  useEffect(() => { if (bereit) SplashScreen.hideAsync().catch(() => {}); }, [bereit]);
  if (!bereit) return null;
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><View style={{ flex: 1 }}><Seite plan={plan} /><Fenster plan={plan} /></View></SafeAreaProvider>;
}
