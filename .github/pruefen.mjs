// Prüft, ob alles antwortet, was die App braucht, und nutzt dafür dieselbe Rechenlogik wie die App.
// Was auch nach drei Versuchen ausfällt, geht als Liste an den Alarm in workflows/pruefung.yml.
import { appendFileSync } from 'node:fs';
import { setTimeout as warte } from 'node:timers/promises';
import { stadtMit, vergleiche } from '../ios-app/src/logik.js';

const SEITE = process.env.SEITE ?? 'https://www.busoderlaufen.de';
const PAUSE_MS = Number(process.env.PAUSE_MS ?? 60000);
const KENNUNG = 'bus-oder-laufen-pruefung/1.0 (+https://www.busoderlaufen.de/impressum.html)'; // Transitous verlangt Name, Version und Kontakt
const RUHE_MS = 6 * 3600000; // dieselbe Störung meldet der Alarm höchstens alle sechs Stunden

async function hole(adresse, kopf = {}) {
  const antwort = await fetch(adresse, { headers: kopf, signal: AbortSignal.timeout(20000) });
  if (!antwort.ok) throw new Error(`Fehler ${antwort.status}`);
  return antwort;
}

// Vom Neumarkt zum Ebertplatz: Dort fahren den ganzen Tag Bahnen der KVB.
async function dienste() {
  const probleme = {};
  try {
    const e = await vergleiche({ latitude: 50.9364, longitude: 6.948, accuracy: 10 }, { name: 'Ebertplatz', pos: '50.9502,6.9589' }, stadtMit('koeln'));
    if (e.stoerung === 'echtzeit') probleme['Live-Daten der KVB fehlen'] = 'Es gibt nur Zeiten aus dem Fahrplan.';
    else if (e.stoerung) probleme['Fahrplan fällt aus (Transitous)'] = `Störung: ${e.stoerung}`;
    else if (!e.karten.find(k => k.art === 'fahrt')?.ankunft) probleme['Fahrplan fällt aus (Transitous)'] = 'Keine Verbindung gefunden';
    if (e.wetterFehlt) probleme['Wetter fällt aus (Open-Meteo)'] = 'Keine Antwort vom Wetterdienst';
  } catch (f) {
    probleme['Fahrplan fällt aus (Transitous)'] = f.message;
  }
  return probleme;
}

// Die Website sucht nur einmal (v6/plan) und sieht danach nach, ob die Verbindung noch stimmt. Transitous nennt dieses Nachsehen noch einen
// Versuch. Fällt es weg, sucht die Website von selbst wieder jedes Mal neu. Das merkt dann niemand, außer Transitous an der vielen Arbeit.
async function nachsehen() {
  const api = async (pfad, angaben) => (await hole(`https://api.transitous.org/api/v6/${pfad}?${new URLSearchParams(angaben)}`, { 'User-Agent': KENNUNG })).json();
  let was = 'Suche der Website fällt aus (Transitous)';
  try {
    const { itineraries: [erste] } = await api('plan', { fromPlace: '50.9364,6.948', toPlace: '50.9502,6.9589', directModes: '', detailedLegs: false });
    if (!erste) throw new Error('Keine Verbindung gefunden');
    was = 'Nachsehen fällt aus (Transitous)';
    const neu = await api('refresh-itinerary', { itineraryId: erste.id, detailedLegs: false });
    if (!neu.legs.length) throw new Error('Antwort ohne Abschnitte');
    return {};
  } catch (f) {
    return { [was]: f.message };
  }
}

async function website() {
  try {
    const text = await (await hole(`${SEITE}/`)).text();
    return text.includes('Bus oder laufen?') ? {} : { 'Website zeigt nicht die App (STRATO)': 'Der Titel fehlt.' };
  } catch (f) {
    return { 'Website fällt aus (STRATO)': f.message };
  }
}

// Ob der Zähler der Web-App heute etwas Auffälliges hat. So fällt auf, wenn ein Dienst nur die App blockiert.
// Die Zahlen selbst nennt zahlen.php nur mit Passwort, denn diese Protokolle kann jeder lesen.
async function zaehler() {
  let zahlen;
  try {
    zahlen = await (await hole(`${SEITE}/zahlen.php?json`)).json();
  } catch (f) {
    return f.message === 'Fehler 404' ? {} : { 'Zähler fällt aus (STRATO)': f.message }; // 404: noch nicht hochgeladen
  }
  const probleme = {};
  if (zahlen.vieleAusfaelle) probleme['Viele Störungen bei Nutzern heute'] = `Mehr als ein Viertel der Vergleiche, Näheres unter ${SEITE}/zahlen`;
  if (zahlen.vieleRouten) probleme['Viele Abfragen heute (Transitous)'] = 'Mindestens 500 Routen, ab 720 ist eine Absprache nötig';
  return probleme;
}

// Namen der Störungen, für die in den letzten Stunden schon ein Alarm hinausging
async function gemeldet() {
  const { GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token } = process.env;
  if (!token) return [];
  const api = async pfad => (await hole(`https://api.github.com/repos/${repo}/actions/${pfad}`, { authorization: `Bearer ${token}` })).json();
  const seit = new Date(Date.now() - RUHE_MS).toISOString().slice(0, 19);
  const { workflow_runs: laeufe } = await api(`workflows/pruefung.yml/runs?event=schedule&status=failure&created=${encodeURIComponent(`>=${seit}Z`)}`);
  const jobs = await Promise.all(laeufe.map(l => api(`runs/${l.id}/jobs`)));
  return jobs.flatMap(j => j.jobs).filter(j => j.conclusion === 'failure').map(j => j.name);
}

let probleme;
for (let versuch = 1; versuch <= 3; versuch++) {
  if (versuch > 1) await warte(PAUSE_MS);
  probleme = Object.assign({}, ...await Promise.all([website(), dienste(), nachsehen(), zaehler()]));
  if (!Object.keys(probleme).length) break;
}
if (process.env.PROBEALARM === 'true') probleme.Probealarm = 'Alles in Ordnung, das ist nur ein Test.';

for (const [was, grund] of Object.entries(probleme)) console.log(`::warning title=${was}::${grund}`);
if (!Object.keys(probleme).length) console.log('Alles antwortet.');

const schonGemeldet = await gemeldet().catch(f => { console.log(`Frühere Alarme nicht abrufbar: ${f.message}`); return []; });
const neu = Object.keys(probleme).filter(was => !schonGemeldet.includes(was));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `neu=${JSON.stringify(neu)}\n`);
else console.log('Alarm für:', neu);
