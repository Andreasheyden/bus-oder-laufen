// Regie der Straße: wer wann wohin geht oder fährt. Läuft ganz auf dem Zeichen-Thread, dieselben Regeln wie in der Web-App.
// Alles hängt an einer Strecke in Punkten, Striche, Laternen, Räder und Beine. Darum rutscht kein Fuß, und kein Rad dreht durch.
import { makeMutable } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { FAEHRT, LEUTE, M, MASS, schritt, treten } from './figuren';

const je = wert => Object.fromEntries(LEUTE.map(n => [n, makeMutable(wert)]));
// Was die Ansichten lesen: Strecke der Straße, Platz jeder Figur, Mitte ihres Schilds, Beine und Arme, Haltestelle und Ziel
export const BILD = {
  strasse: makeMutable({ s: 0, tempo: 0 }), wo: je({ x: 0, y: 0, da: false, weg: 0 }), mitte: je(0),
  glied: { kind: makeMutable({ ...schritt(0.5), eile: 0 }), rad: makeMutable(treten(26.6)), leihrad: makeMutable(treten(26.6)) },
  fest: { halt: makeMutable({ x: 0, da: false }), ziel: makeMutable({ x: 0, da: false }) },
};

function baue() {
  'worklet';
  const leute = {}, spur = [[12, -10, 6, -14, 0], [-12, 10, -8, 12, 4], [4, -12, 8, -6, -12]];
  for (const n of LEUTE) leute[n] = { x: null, platz: null, tempo: 0, versatz: 0, plan: null, geht: false, rand: 34 };
  return {
    b: 390, g: 1, k: 1, ruhe: false, schirm: false, // Breite, Maßstab der Stadt, Maßstab der Figuren
    s: 0, tempo: 0, gas: 0, an: false, t: null, uhr: 0, frei: 0, eile: 1, bremse: null, ziel: null, halt: false, wechsel: 0, reihe: 0, leute, fest: { halt: { x: null, ab: 0 }, ziel: { x: null, ab: 0 } },
    get v() { return 130 * this.g; }, get schrittlaenge() { return 356 * M * this.k; },
    wach() {
      if (this.ruhe) return this.sofort();
      if (!this.an) { this.t = null; this.an = true; requestAnimationFrame(t => this.takt(t)); }
    },
    // Ohne Bewegung: Alle stehen gleich an ihrem Platz, das Kind mit beiden Füßen am Boden
    sofort() {
      this.gas = this.tempo = this.wechsel = 0; this.bremse = this.ziel = null;
      for (const l of Object.values(this.leute)) { l.plan = null; l.tempo = l.versatz = 0; if (l.geht) { l.x = null; l.geht = false; } else if (l.platz != null) l.x = l.platz; }
      for (const f of Object.values(this.fest)) if (f.x != null) f.ab = this.s;
      const kind = this.leute.kind;
      if (kind.x != null) { const neu = Math.round((this.s + kind.x) / this.schrittlaenge) * this.schrittlaenge - kind.x; for (const f of Object.values(this.fest)) if (f.x != null) f.ab += neu - this.s; this.s = neu; }
      this.malen();
    },
    // Schickt alle an ihren Platz. Wer neu ist, kommt von links, wer geht, fährt nach rechts weg. Zurückfallen darf man nur langsamer,
    // als die Straße läuft. So geht niemand rückwärts.
    stelle(plan) {
      const steht = !this.gas && !this.bremse && this.tempo < 0.05, { b, g, k } = this;
      let krumm = false;
      for (const [name, l] of Object.entries(this.leute)) {
        const soll = plan[name];
        if (soll == null) { if (l.x == null || l.geht) continue; l.geht = true; l.platz = name === 'kind' ? -60 * k : b + (MASS[name][0] + 40) * k; l.versatz = 0; continue; }
        l.geht = false;
        l.platz = soll;
        // Im Stand geht das Kind nur ganze Schritte, damit es danach ruhig steht. Sind andere dabei, zählt sein genauer Platz, sonst
        // stoßen die Schilder aneinander. Dann läuft die Straße kurz mit und gleicht den Rest aus.
        if (name === 'kind' && steht && l.x != null) {
          const ganz = l.x + Math.round((soll - l.x) / this.schrittlaenge) * this.schrittlaenge;
          if (Object.keys(plan).length < 2) l.platz = ganz; else krumm = Math.abs(ganz - soll) > 1;
        }
        if (l.x == null) { l.x = name === 'kind' && steht ? l.platz - Math.ceil((l.platz + 60 * k) / this.schrittlaenge) * this.schrittlaenge : -(MASS[name][1] + 24) * k; l.tempo = 0; }
      }
      const da = Object.values(this.leute).filter(l => l.x != null), zurueck = Math.max(0, ...da.map(l => l.x - l.platz));
      this.eile = 1 + Math.min(0.5, zurueck / 400); const dauer = Math.max(700, 1850 * zurueck / this.v / this.eile);
      for (const l of da) { const weg = l.platz - l.x; l.plan = Math.abs(weg) > 24 ? { von: l.x, weg, t: this.uhr, dauer: zurueck > 24 ? dauer : Math.min(1500, 650 + Math.abs(weg) * 2 / g) } : null; }
      this.frei = zurueck > 24 ? this.uhr + dauer * 0.72 : krumm ? this.uhr + 400 : 0;
      if (this.gas) this.gas = this.eile;
      if ((zurueck > 24 || krumm) && !this.gas) { this.fahren(); this.halten(); } // auch im Stand läuft die Straße dafür kurz mit
      this.wach();
    },
    // Fahren, solange die App arbeitet. rennen: Die Figuren schieben sich dabei abwechselnd nach vorn.
    fahren(rennen) {
      if (this.ruhe) return;
      this.halt = false; this.bremse = null; this.gas = this.frei > this.uhr ? this.eile : 1; this.wechsel = 0;
      if (rennen) { this.reihe = 0; this.vor(); }
      this.wach();
    },
    vor() {
      Object.values(this.leute).filter(l => l.x != null && !l.geht).forEach((l, i) => { l.versatz = spur[i % 3][this.reihe % 5] * this.k; });
      this.reihe++; this.wechsel = this.uhr + 900;
    },
    // Haltestelle oder Ziel kommt mit der Straße herein: Nach dieser Strecke steht es an seinem Platz x.
    bis(name, x, strecke) {
      const kind = this.leute.kind, z = this.schrittlaenge, platz = kind.x != null && !kind.geht ? kind.platz : 0, ende = Math.ceil((this.s + strecke + platz) / z) * z - platz;
      Object.assign(this.fest[name], { ab: ende, x });
      if (this.ruhe) { this.s = ende; return this.sofort(); }
      this.ziel = ende; this.fahren();
    },
    anhalten() { if (this.gas && !this.ziel) this.halten(); }, // fertig gerechnet, sofern nicht ohnehin schon ein Ziel naht
    // Gleichmäßig bremsen, und zwar genau so weit, dass das Kind seinen Schritt zu Ende geht
    halten(vor = 0) {
      this.wechsel = 0; for (const l of Object.values(this.leute)) l.versatz = 0;
      this.halt = Boolean(this.gas && this.frei > this.uhr);
      if (this.halt) return;
      this.gas = 0;
      const v0 = this.tempo * this.v, kind = this.leute.kind;
      if (v0 < 8) { this.tempo = 0; return this.wach(); }
      const z = this.schrittlaenge, kurz = v0 * 0.45, platz = kind.x != null && !kind.geht ? kind.platz : null;
      const weit = this.ziel ? this.ziel - this.s : platz == null ? kurz : kurz + (((-(this.s + kurz + platz)) % z) + z) % z;
      this.ziel = null; this.bremse = { t: this.uhr - vor, s: this.s, weit, dauer: 2000 * weit / v0 }; this.wach();
    },
    takt(t) {
      const dt = this.t == null ? 0.016 : Math.min(0.05, Math.max(0, (t - this.t) / 1000)); this.t = t; t = this.uhr += dt * 1000;
      let wach = false;
      if (this.wechsel && t >= this.wechsel) this.vor();
      if (this.halt && t >= this.frei) this.halten(dt * 1000);
      if (this.ziel && !this.bremse && this.ziel - this.s < this.tempo * this.v * 0.55) { this.frei = 0; this.halten(dt * 1000); }
      const br = this.bremse;
      if (br) {
        const q = Math.min(1, Math.max(0, (t - br.t) / br.dauer)); this.s = br.s + br.weit * q * (2 - q); this.tempo = (1 - q) * 2000 * br.weit / br.dauer / this.v;
        if (q === 1) { this.bremse = null; this.tempo = 0; } wach = true;
      } else if (this.gas || this.tempo > 0.01) { this.tempo += (this.gas - this.tempo) * (1 - Math.exp(-dt * 5)); this.s += this.tempo * this.v * dt; wach = true; } else this.tempo = 0;
      for (const l of Object.values(this.leute)) {
        if (l.x == null) continue;
        const p = l.plan;
        if (p) {
          const q = Math.min(1, Math.max(0, (t - p.t) / p.dauer)); l.x = p.von + p.weg * (1 - Math.cos(Math.PI * q)) / 2; l.tempo = p.weg * 500 * Math.PI * Math.sin(Math.PI * q) / p.dauer;
          if (q === 1) { l.plan = null; if (l.geht) { l.geht = false; l.x = l.platz = null; } } wach = true; continue;
        }
        const ziel = l.platz + l.versatz, w = l.versatz || this.gas ? 3.2 : 5; l.tempo += (w * w * (ziel - l.x) - 2 * w * l.tempo) * dt; l.x += l.tempo * dt;
        if (Math.abs(ziel - l.x) < 0.1 && Math.abs(l.tempo) < 1) { l.x = ziel; l.tempo = 0; } else wach = true;
      }
      this.malen(); this.an = wach; if (wach) requestAnimationFrame(z => this.takt(z));
    },
    malen() {
      const { s: str, b, g, k } = this;
      BILD.strasse.value = { s: str, tempo: this.tempo };
      for (const [name, f] of Object.entries(this.fest)) { const x = f.x == null ? 0 : f.x + f.ab - str; BILD.fest[name].value = { x, da: f.x != null && x > -200 * g && x < b + 200 * g }; }
      for (const [name, l] of Object.entries(this.leute)) {
        if (l.x == null) { if (BILD.wo[name].value.da) BILD.wo[name].value = { x: 0, y: 0, da: false, weg: 0 }; continue; }
        const m = M * k, weg = (str + l.x) / m, eile = Math.min(1.2, Math.max(0, this.tempo + l.tempo / this.v)), faehrt = FAEHRT.includes(name), ruettelt = faehrt ? Math.sin(weg / 46) * 0.5 * eile : 0;
        BILD.wo[name].value = { x: l.x, y: ruettelt, da: true, weg };
        const halb = faehrt ? MASS[name][1] * k / 2 : 0, c = l.x + MASS[name === 'kind' && this.schirm ? 'schirm' : name][3] * k;
        const q = l.rand, da = !l.plan && !this.gas;
        BILD.mitte[name].value = !faehrt ? (da ? Math.max(q, Math.min(b - q, c)) : c) : c < q ? Math.min(q, c + halb - 26) : c > b - q ? Math.max(b - q, c - halb + 26) : c;
        if (name === 'kind') BILD.glied.kind.value = { ...schritt(0.5 + weg / 356), eile };
        else if (!faehrt) BILD.glied[name].value = treten(26.6 + weg * 0.45);
      }
    },
    // Neue Lage von außen. plan: wer wohin, halt und ziel: Platz oder leer, still: ohne Bewegung an den Platz
    zeige({ plan, neu, halt, ziel, still, laeuft, lief }) {
      const kommt = [];
      for (const [n, x] of [['halt', halt], ['ziel', ziel]]) { const f = this.fest[n]; if (x == null) f.x = null; else if (f.x == null || neu) kommt.push([n, x]); }
      if (still) {
        for (const [n, l] of Object.entries(this.leute)) { l.platz = plan[n] ?? null; l.x = l.platz; l.geht = false; l.plan = null; }
        for (const [n, x] of kommt) Object.assign(this.fest[n], { x, ab: this.s });
        this.sofort();
      } else { this.stelle(plan); for (const [n, x] of kommt) this.bis(n, x, 320 * this.g); }
      if (!kommt.length && !still && lief && !laeuft) this.halten();
      if (laeuft && !still) this.fahren(true);
      this.malen();
    },
    // Beim ersten Bild rollen alle von knapp links an ihren Platz
    einrollen() {
      if (this.ruhe) return;
      Object.entries(this.leute).filter(([, l]) => l.x != null).forEach(([n, l], i) => { l.x -= n === 'kind' ? this.schrittlaenge : (56 + 12 * i) * this.k; l.plan = { von: l.x, weg: l.platz - l.x, t: this.uhr, dauer: 700 + i * 60 }; });
      this.malen(); this.wach();
    },
  };
}
function auf(was, ...werte) {
  'worklet';
  const r = globalThis.__strasse ?? (globalThis.__strasse = baue());
  if (was === 'masse') { Object.assign(r, werte[0]); if (r.ruhe) r.sofort(); else r.malen(); } else if (was === 'rand') { r.leute[werte[0]].rand = werte[1]; r.malen(); } else r[was](...werte);
}
export const regie = (was, ...werte) => scheduleOnUI(auf, was, ...werte);
