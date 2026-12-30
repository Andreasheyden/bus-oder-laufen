import * as Location from 'expo-location';

// Im Dev-Modus steht man am Rathaus der gewählten Stadt. Fehlt es hier, gilt die Stadtmitte.
const RATHAUS = {
  berlin: [52.51857, 13.40816], bonn: [50.73506, 7.1031], frankfurt: [50.1105, 8.68144], koeln: [50.93836, 6.95927],
  muenchen: [48.13739, 11.57606], nuernberg: [49.45514, 11.07819], stuttgart: [48.77482, 9.17749],
};
export function rathaus(stadt) {
  const [latitude, longitude] = RATHAUS[stadt.id] ?? stadt.mitte;
  return { latitude, longitude, accuracy: 10, dev: true };
}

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
