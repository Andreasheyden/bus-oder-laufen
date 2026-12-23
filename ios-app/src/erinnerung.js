import * as Mitteilungen from 'expo-notifications';

// Eine einzelne Erinnerung ans Losgehen und auf Wunsch eine je Schultag. iOS zeigt sie auch, wenn die App geschlossen ist; ein Server ist nicht beteiligt.
const NAME = 'losgehen';
const SCHULTAG = 'schultag-';

Mitteilungen.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

// Fragt iOS noch nach der Erlaubnis? Nach der ersten Antwort lässt sie sich nur in den Einstellungen ändern.
export const erlaubnisOffen = () => Mitteilungen.getPermissionsAsync().then(a => !a.granted && a.canAskAgain, () => false);
export const erlaube = () => Mitteilungen.requestPermissionsAsync().then(a => a.granted, () => false);
export const erlaubt = () => Mitteilungen.getPermissionsAsync().then(a => a.granted, () => false); // ohne nachzufragen

export const AUSGESCHALTET = 'Mitteilungen sind ausgeschaltet. Du kannst sie in den iPhone-Einstellungen unter „Bus oder laufen?“ erlauben.';

const stelle = (identifier, um, title, body, data = {}) => Mitteilungen.scheduleNotificationAsync({
  identifier,
  content: { title, body, sound: true, data },
  trigger: { type: Mitteilungen.SchedulableTriggerInputTypes.DATE, date: new Date(um) },
});

// um: Zeitpunkt in ms, id: Kennung der Fahrt, fahrt: z. B. "Bahn 1 ab Neumarkt". Eine frühere Erinnerung wird dabei ersetzt.
export async function stelleErinnerung({ um, id, fahrt, text }) {
  if (!await erlaube()) throw new Error(AUSGESCHALTET);
  if (um <= Date.now()) throw new Error('Für eine Erinnerung ist es zu spät: Geh jetzt los.');
  await stelle(NAME, um, 'Jetzt losgehen', text, { um, id, fahrt });
}
export const loescheErinnerung = () => Mitteilungen.cancelScheduledNotificationAsync(NAME).catch(() => {});

const geplante = () => Mitteilungen.getAllScheduledNotificationsAsync().catch(() => []);
// Nach einem Neustart der App: Steht noch eine aus?
export async function offeneErinnerung() {
  const { um, id, fahrt } = (await geplante()).find(m => m.identifier === NAME)?.content.data ?? {};
  return um > Date.now() ? { um, id, fahrt } : null;
}

// Erinnerungen an Schultagen aus planeSchultage(). Frühere werden dabei ersetzt.
const anSchultagen = async () => (await geplante()).map(m => m.identifier).filter(name => name.startsWith(SCHULTAG));
export const stehenSchultage = async () => (await anSchultagen()).length > 0;
export async function stelleSchultage(plan) {
  await loescheSchultage();
  for (const { um, titel, text } of plan) await stelle(`${SCHULTAG}${um}`, um, titel, text);
}
export async function loescheSchultage() {
  for (const name of await anSchultagen()) await Mitteilungen.cancelScheduledNotificationAsync(name).catch(() => {});
}
