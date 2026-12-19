import * as Mitteilungen from 'expo-notifications';

// Eine einzige Erinnerung ans Losgehen. iOS zeigt sie auch, wenn die App geschlossen ist; ein Server ist nicht beteiligt.
const NAME = 'losgehen';

Mitteilungen.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

// um: Zeitpunkt in ms, id: Kennung der Fahrt, fahrt: z. B. "Bahn 1 ab Neumarkt". Eine frühere Erinnerung wird dabei ersetzt.
export async function stelleErinnerung({ um, id, fahrt, text }) {
  const { granted } = await Mitteilungen.requestPermissionsAsync();
  if (!granted) throw new Error('Mitteilungen sind ausgeschaltet. Du kannst sie in den iPhone-Einstellungen unter „Bus oder laufen?“ erlauben.');
  if (um <= Date.now()) throw new Error('Für eine Erinnerung ist es zu spät: Geh jetzt los.');
  await Mitteilungen.scheduleNotificationAsync({
    identifier: NAME,
    content: { title: 'Jetzt losgehen', body: text, sound: true, data: { um, id, fahrt } },
    trigger: { type: Mitteilungen.SchedulableTriggerInputTypes.DATE, date: new Date(um) },
  });
}
export const loescheErinnerung = () => Mitteilungen.cancelScheduledNotificationAsync(NAME).catch(() => {});

// Nach einem Neustart der App: Steht noch eine aus?
export async function offeneErinnerung() {
  const liste = await Mitteilungen.getAllScheduledNotificationsAsync().catch(() => []);
  const { um, id, fahrt } = liste.find(m => m.identifier === NAME)?.content.data ?? {};
  return um > Date.now() ? { um, id, fahrt } : null;
}
