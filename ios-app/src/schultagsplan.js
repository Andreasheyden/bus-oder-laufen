import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { AUSGESCHALTET, erlaubt, loescheSchultage, stehenSchultage, stelleSchultage } from './erinnerung';
import { planeSchultage } from './schultage';
import { ladeSchultagsplan, speichereSchultagsplan } from './speicher';

const FRISCH_MS = 3 * 86400000; // so lange gilt ein Plan höchstens, danach wird beim nächsten Öffnen neu geplant
const FASSUNG = 2; // erhöhen, wenn die Zeiten anders gerechnet werden oder Ferien dazukommen: Dann plant die App nach dem Update neu, auch wenn der alte Plan noch frisch ist
// Mit Bus und Bahn gilt der Plan nur bis zum nächsten Tag, denn der Fahrplan kann sich ändern. Steht heute noch eine Erinnerung aus, bleibt er:
// Neu gerechnet käme sie aus dem Fahrplan von morgen.
const heute = um => new Date(um).toDateString() === new Date().toDateString();
const frisch = (plan, womit) => plan.fassung === FASSUNG && Date.now() - plan.stand < FRISCH_MS
  && (womit !== 'fahrt' || heute(plan.stand) || plan.zeiten.some(um => um > Date.now() && heute(um)));
let kette = Promise.resolve(); // einer nach dem anderen, sonst stünden Mitteilungen aus zwei Plänen nebeneinander

// Hält die Erinnerungen an Schultagen aktuell. geladen: Die Einstellungen sind da. womit: 'fahrt', 'fuss', 'rad' oder null für keine.
// Liefert { naechste: Zeitpunkt in ms oder null, fehler: Text oder '' }.
export default function useSchultagsplan({ geladen, womit, zuhause, schule, beginne, stadt }) {
  const [plan, setPlan] = useState(null);
  const [fehler, setFehler] = useState('');
  const schluessel = womit && zuhause && schule && beginne.some(Boolean)
    ? JSON.stringify([stadt.id, womit, zuhause.pos, schule.pos, beginne]) : '';
  useEffect(() => {
    // Direkt nach dem Start ist noch nichts geladen. Das sähe aus wie „keine Erinnerung“, und ohne Netz wären dann alle weg.
    if (!geladen) return undefined;
    let gilt = true;
    const halte = async () => {
      if (!gilt) return;
      const alt = await ladeSchultagsplan();
      let neu = null, text = '';
      if (schluessel) {
        // Nach einer Neuinstallation ist der gespeicherte Plan noch da, die Mitteilungen sind es nicht.
        const steht = alt?.schluessel === schluessel && await stehenSchultage();
        if (!await erlaubt()) text = AUSGESCHALTET;
        else if (steht && frisch(alt, womit)) neu = alt;
        else {
          try {
            const mitteilungen = await planeSchultage({ womit, zuhause, schule, beginne, land: stadt.land });
            if (!gilt) return;
            if (mitteilungen.length) {
              await stelleSchultage(mitteilungen);
              neu = { schluessel, fassung: FASSUNG, stand: Date.now(), zeiten: mitteilungen.map(m => m.um) };
              await speichereSchultagsplan(neu); // sofort, auch wenn der Lauf inzwischen überholt ist: Der nächste muss wissen, welche Mitteilungen stehen
            } else text = 'Für deinen nächsten Schultag gibt es noch keine Verbindung. Öffne die App später noch einmal, dann plant sie neu.';
          } catch {
            text = 'Die Erinnerungen ließen sich gerade nicht planen. Beim nächsten Öffnen versucht es die App noch einmal.';
          }
          if (!neu && steht) neu = alt; // lieber der alte Fahrplan als gar keine Erinnerung
        }
      }
      if (!gilt) return;
      if (!neu) await loescheSchultage(); // auch ohne gespeicherten Plan: Ein überholter Lauf kann noch welche angelegt haben.
      if (neu !== alt) await speichereSchultagsplan(neu);
      setPlan(neu);
      setFehler(neu ? '' : text);
    };
    const starte = () => { kette = kette.then(halte).catch(() => {}); };
    starte();
    const wechsel = AppState.addEventListener('change', zustand => zustand === 'active' && starte());
    return () => {
      gilt = false;
      wechsel.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geladen, schluessel]);
  return { naechste: (schluessel && plan?.schluessel === schluessel && plan.zeiten.find(um => um > Date.now())) || null, fehler: schluessel ? fehler : '' };
}
