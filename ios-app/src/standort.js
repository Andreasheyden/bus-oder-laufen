import * as Location from 'expo-location';

// Zeigt beim ersten Mal die Abfrage von iOS
export const freigabe = () => Location.requestForegroundPermissionsAsync().then(a => a.granted, () => false);

export async function standort() {
  if (!await freigabe()) {
    throw Object.assign(new Error('Bitte erlaube den Standort. Das geht in den iPhone-Einstellungen unter „Bus oder laufen?“.'), { ort: true, gesperrt: true });
  }
  let timer;
  const zuLange = new Promise((_, ablehnen) => {
    timer = setTimeout(ablehnen, 15000);
  });
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      zuLange,
    ]);
    return position.coords;
  } catch {
    throw Object.assign(new Error('Dein Standort ließ sich nicht bestimmen. Bitte versuch es noch einmal.'), { ort: true });
  } finally {
    clearTimeout(timer);
  }
}
