import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { AUSGESCHALTET, erlaubt, loescheSchultage, stehenSchultage, stelleSchultage } from './erinnerung';
import { planeSchultage } from './schultage';
import { ladeSchultagsplan, speichereSchultagsplan } from './speicher';

const FRISCH_MS = 3 * 86400000; // so lange gilt ein Plan, danach zählt beim nächsten Öffnen der neue Fahrplan
let kette = Promise.resolve(); // einer nach dem anderen, sonst stünden Mitteilungen aus zwei Plänen nebeneinander

// Hält die Erinnerungen an Schultagen aktuell. womit: 'fahrt', 'fuss', 'rad' oder null für keine.
// Liefert { naechste: Zeitpunkt in ms oder null, fehler: Text oder '' }.
export default function useSchultagsplan({ womit, zuhause, schule, beginne, stadt }) {
  const [plan, setPlan] = useState(null);
  const [fehler, setFehler] = useState('');
  const schluessel = womit && zuhause && schule && beginne.some(Boolean)
    ? JSON.stringify([stadt.id, womit, zuhause.pos, schule.pos, beginne]) : '';
  useEffect(() => {
    let gilt = true;
    const halte = async () => {
      if (!gilt) return;
      const alt = await ladeSchultagsplan();
      let neu = null, text = '';
      if (schluessel) {
        // Nach einer Neuinstallation ist der gespeicherte Plan noch da, die Mitteilungen sind es nicht.
        const steht = alt?.schluessel === schluessel && await stehenSchultage();
        if (!await erlaubt()) text = AUSGESCHALTET;
        else if (steht && Date.now() - alt.stand < FRISCH_MS) neu = alt;
        else {
          try {
            const mitteilungen = await planeSchultage({ womit, zuhause, schule, beginne, land: stadt.land });
            if (!gilt) return;
            if (mitteilungen.length) {
              await stelleSchultage(mitteilungen);
              neu = { schluessel, stand: Date.now(), zeiten: mitteilungen.map(m => m.um) };
            } else text = 'Für deinen nächsten Schultag gibt es noch keine Verbindung. Öffne die App später noch einmal, dann plant sie neu.';
          } catch {
            text = 'Die Erinnerungen ließen sich gerade nicht planen. Beim nächsten Öffnen versucht es die App noch einmal.';
          }
          if (!neu && steht) neu = alt; // lieber der alte Fahrplan als gar keine Erinnerung
        }
      }
      if (!gilt) return;
      if (!neu && alt) await loescheSchultage();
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
  }, [schluessel]);
  return { naechste: (schluessel && plan?.schluessel === schluessel && plan.zeiten.find(um => um > Date.now())) || null, fehler: schluessel ? fehler : '' };
}
