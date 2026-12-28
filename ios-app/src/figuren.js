// Figuren und Fahrzeuge auf der Straße, selbst gezeichnet. Sie gehen und fahren nach rechts. Dieselben Zeichnungen wie in der Web-App.
// Bewusst ohne React, damit es einzeln testbar ist. Der Hinweis 'worklet' schickt eine Rechnung auf den Zeichen-Thread:
// So bewegt sich die Straße auch dann ruhig, wenn die App gerade arbeitet.
import { CREME, GOLD, NAVY } from './stadtbild';

export const M = 0.185; // Punkte je Einheit der Zeichnungen
// Knie zwischen Hüfte und Fuß, immer nach vorn gebeugt. Zu weit weg: Bein gestreckt, der Fuß rückt nach.
function gelenk(hx, hy, fx, fy, a, b) {
  'worklet';
  const dx = fx - hx, dy = fy - hy, d = Math.min(Math.hypot(dx, dy), a + b - 0.5), r = Math.atan2(dx, dy), w = r + Math.acos((a * a + d * d - b * b) / (2 * a * d));
  return [hx + a * Math.sin(w), hy + a * Math.cos(w), hx + d * Math.sin(r), hy + d * Math.cos(r)];
}
// Weg eines Fußes im Schritt, p von 0 bis 1: Erst steht er und wandert mit der Straße nach hinten, dann schwingt er nach vorn.
function fuss(p) {
  'worklet';
  p = ((p % 1) + 1) % 1;
  if (p < 0.5) { const q = p * 2, h = Math.max(0, (q - 0.7) / 0.3); return [60 - 178 * q, -16 - 6 * h, 23 * h]; }
  const q = p * 2 - 1, s = Math.sin(Math.PI * q);
  return [-118 * (1 + q * q * (2 * q - 3)) + 60 * q * q * (3 - 2 * q) - 120 * q * (2 * q * q - 3 * q + 1), -22 + 6 * q - 54 * s, 23 * (1 - q) + 40 * s * (1 - q)];
}
// Nahes Bein (1), fernes Bein (2), Arme gegengleich, der Körper hebt sich in der Mitte des Schritts
export function schritt(p) {
  'worklet';
  const n = Math.round, hoch = 8 * (1 - Math.cos(4 * Math.PI * p)), g = Math.PI / 180, r = { hoch };
  for (const [k, q] of [[1, p], [2, p + 0.5]]) {
    const [x, y, w] = fuss(q), [kx, ky, ax, ay] = gelenk(-13, -182 - hoch, x, y, 96, 95.5), c = (k === 1 ? -1 : 1) * Math.cos(2 * Math.PI * p), o = (1 + 41 * c) * g, u = (70.75 + 48.75 * c) * g, sy = k === 1 ? -290 : -286;
    r[`b${k}`] = `M-13 ${n(-182 - hoch)}L${n(kx)} ${n(ky)} ${n(ax)} ${n(ay)}`;
    r[`f${k}`] = `M${n(ax)} ${n(ay + 2)}L${n(ax + 36 * Math.cos(w * g))} ${n(ay + 2 + 36 * Math.sin(w * g))}`;
    r[`a${k}`] = `M6 ${sy}L${n(6 + 83.5 * Math.sin(o))} ${n(sy + 83.5 * Math.cos(o))} ${n(6 + 83.5 * Math.sin(o) + 53 * Math.sin(u))} ${n(sy + 83.5 * Math.cos(o) + 53 * Math.cos(u))}`;
  }
  return r;
}
// Beine auf dem Rad, w ist der Winkel der Kurbel in Grad
export function treten(w) {
  'worklet';
  const n = Math.round, r = { hoch: 0 }, g = Math.PI / 180, pedal = [];
  for (const [k, z] of [[1, w], [2, w + 180]]) {
    const x = 2 + 22 * Math.cos(z * g), y = -58 + 22 * Math.sin(z * g), [kx, ky] = gelenk(-37, -195, x, y, 88.6, 105.9);
    pedal.push(`${n(x)} ${n(y)}`); r[`b${k}`] = `M-37-195L${n(kx)} ${n(ky)} ${n(x)} ${n(y)}`;
  }
  r.kurbel = `M${pedal.join('L')}`;
  return r;
}

// Farben der Figuren: am hellen Tag dunkel, sonst weiß. vo vorn, hi hinten, re Reifen
export const farben = hell => (hell ? { vo: '#000040', hi: '#4a5690', re: '#4a5690' } : { vo: '#ffffff', hi: '#c3cbe6', re: '#8e97cf' });
export const VERLAUF = '<defs><linearGradient id="fe" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3a8c"/><stop offset="1" stop-color="#1d1d63"/></linearGradient><linearGradient id="li" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffe7a3" stop-opacity="0.55"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></linearGradient></defs>';
const FE = 'fill="url(#fe)"', tuer = (x, y, b, h) => `<rect x="${x}" y="${y}" width="${b}" height="${h}" rx="14" ${FE}/><rect x="${x + b / 2 - 4}" y="${y}" width="8" height="${h}" fill="${CREME}"/>`, scheibe = (x, y, b, h) => `<rect x="${x}" y="${y}" width="${b}" height="${h}" rx="14" ${FE}/>`;
const drehgestell = xs => xs.map(x => `<circle cx="${x}" cy="-34" r="34" fill="#05052e"/>`).join('');
// Ohne Räder, die drehen sich einzeln. licht: Scheinwerfer an
export const FAHRZEUG = {
  bus: licht => `${licht ? '<path fill="url(#li)" d="M856-118 1090-150V-8L856-86Z"/>' : ''}<rect y="-330" width="860" height="286" rx="46" fill="${CREME}"/><rect y="-140" width="860" height="28" fill="${GOLD}"/>${[36, 184, 332].map(x => scheibe(x, -288, 128, 118)).join('')}${tuer(484, -288, 126, 236)}
    <path d="M634-288H788a30 30 0 0 1 30 30V-184a14 14 0 0 1-14 14H648a14 14 0 0 1-14-14Z" ${FE}/><rect x="826" y="-120" width="34" height="34" rx="10" fill="#fff4cf"/>`,
  bahn: licht => `${licht ? '<path fill="url(#li)" d="M1000-104 1210-140V-4L1004-70Z"/>' : ''}<path d="M196-330 150-378 214-422M160-424H268" stroke="#c3cbe6" stroke-width="12" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="120" y="-344" width="150" height="24" rx="8" fill="#c3cbe6"/><rect x="620" y="-344" width="180" height="24" rx="8" fill="#c3cbe6"/>
    ${drehgestell([92, 174, 455, 537, 826, 908])}<path d="M52-330H476V-40H34a34 34 0 0 1-34-34V-278a52 52 0 0 1 52-52Z" fill="${CREME}"/><path d="M516-330H880C936-330 960-296 976-236L1002-128C1016-70 1000-40 960-40H516Z" fill="${CREME}"/><path d="M476-320H516V-52H476Z" fill="#23235f"/><path d="M489-320V-52M503-320V-52" stroke="#3d3d8a" stroke-width="5"/>
    <path d="M0-140H476V-112H0ZM516-140H998L1005-112H516Z" fill="${GOLD}"/>${scheibe(34, -288, 96, 118)}${tuer(150, -288, 112, 236)}${scheibe(282, -288, 166, 118)}${scheibe(542, -288, 138, 118)}${tuer(700, -288, 112, 236)}<path d="M834-288H890C916-288 930-274 938-246L956-170H848a14 14 0 0 1-14-14Z" ${FE}/><rect x="962" y="-104" width="34" height="32" rx="10" fill="#fff4cf"/>`,
  zug: licht => `${licht ? '<path fill="url(#li)" d="M1080-112 1290-148V-6L1084-78Z"/>' : ''}${drehgestell([110, 200, 800, 890])}<rect x="330" y="-62" width="350" height="34" rx="10" fill="#14144a"/><path d="M44-340H850C930-340 976-300 1010-236L1072-128C1100-76 1080-48 1040-48H30a30 30 0 0 1-30-30V-296a44 44 0 0 1 44-44Z" fill="${CREME}"/><path d="M0-142H1064L1080-114H0Z" fill="${GOLD}"/>
    ${[150, 440, 700].map(x => tuer(x, -298, 108, 240)).join('')}${scheibe(34, -298, 98, 122)}${scheibe(276, -298, 146, 122)}${scheibe(566, -298, 116, 122)}<path d="M828-298H862C910-298 944-276 968-232L998-176H842a14 14 0 0 1-14-14Z" ${FE}/><rect x="1032" y="-112" width="38" height="30" rx="10" fill="#fff4cf"/>`,
};
// Räder: Mitte, Halbmesser zum Abrollen und Zeichnung um den Nullpunkt
const reifen = `<circle r="60" cx="0" cy="0" fill="#05052e"/><circle r="45" cx="0" cy="0" fill="#2a2a6e"/>${[0, 72, 144, 216, 288].map(w => `<circle cx="${Math.round(32 * Math.cos(w * Math.PI / 180))}" cy="${Math.round(32 * Math.sin(w * Math.PI / 180))}" r="6" fill="#8e97cf"/>`).join('')}<circle r="17" cx="0" cy="0" fill="#cfd6ea"/>`;
const speichen = re => `<circle r="58" cx="0" cy="0" stroke="${re}" stroke-width="13" fill="none"/><path d="M0-52V52M-45-26 45 26M-45 26 45-26" stroke="${re}" stroke-width="5" stroke-linecap="round" opacity="0.7"/>`;
export const RAEDER = { bus: { y: -46, r: 60, x: [178, 716], bild: () => reifen }, rad: { y: -64, r: 64, x: [-98, 104], bild: speichen }, leihrad: { y: -64, r: 64, x: [-98, 104], bild: speichen } };
export const haltestelle = hi => `<path stroke="${hi}" fill="none" stroke-linecap="round" d="M0-6V-330M-26-6H26" stroke-width="16"/><rect x="-46" y="-268" width="92" height="66" rx="10" fill="#2c2d7c"/><path d="M-28-248H28M-28-226H10" stroke="#c3cbe6" stroke-width="8" fill="none" stroke-linecap="round"/><circle cy="-376" r="58" fill="${GOLD}"/><path d="M-20-406V-346M20-406V-346M-20-376H20" stroke="${NAVY}" stroke-width="14" fill="none" stroke-linecap="round"/>`;
// Breite links und rechts vom Standpunkt, Höhe bis zur Sprechblase, Mitte der Blase, tiefer als die Straßenkante
export const MASS = { kind: [22, 20, 75, 3, 2], schirm: [24, 40, 103, 12, 2], rad: [29, 30, 74, 6, 2], leihrad: [29, 30, 74, 6, 2], bus: [0, 160, 61, 80, 4], bahn: [0, 187, 64, 93, 1], zug: [0, 201, 63, 100, 1], halt: [11, 11, 82, 0, 2] };
export const FAEHRT = ['bus', 'bahn', 'zug'], LEUTE = ['bus', 'bahn', 'zug', 'leihrad', 'rad', 'kind']; // LEUTE: von hinten nach vorn
// So viel Platz braucht jede Zeichnung: links, oben, Breite, Höhe
export const KASTEN = { kind: [-150, -570, 380, 600], rad: [-170, -440, 345, 450], leihrad: [-170, -440, 345, 450], bus: [-4, -336, 1100, 356], bahn: [-4, -432, 1220, 440], zug: [-4, -346, 1300, 354], halt: [-64, -440, 128, 446] };

// Wer steht wo? Reihenfolge von links nach rechts, der Schnellste ganz rechts. b: Breite, s: Maßstab der Figuren,
// bis: So weit reicht der Platz, dicht: ganz an den Rand
export function aufstellen(wer, { b, s, schirm }, bis = b, dicht) {
  const n = wer.length, mass = wer.map(w => MASS[w === 'kind' && schirm ? 'schirm' : w].map(v => v * s)), x = {};
  if (!n) return x;
  const alle = mass.reduce((a, [l, r]) => a + l + r, 0) + 10 * (n - 1), rand = dicht ? 14 : mass[n - 1][1] > 100 * s ? Math.max(14, (b - 390) * 0.12) : Math.max(14, Math.min(bis * 0.2, bis - 14 - alle));
  let links = bis - rand - mass[n - 1][1]; x[wer[n - 1]] = links; links -= mass[n - 1][0];
  const rest = mass.slice(0, -1).reduce((a, [l, r]) => a + l + r, 0), luecke = Math.min(b * 0.12, (links - 12 - rest) / (n - 1 || 1));
  for (let i = n - 2; i >= 0; i--) { x[wer[i]] = links - luecke - mass[i][1]; links = x[wer[i]] - mass[i][0]; }
  return x;
}
