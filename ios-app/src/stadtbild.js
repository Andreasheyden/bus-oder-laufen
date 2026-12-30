// Himmel, Städte und Häuser hinter der Straße, selbst gezeichnet und ohne fremde Marken. Dieselben Zeichnungen wie in der Web-App.
// Maße in Punkten, y = 0 ist die Oberkante der Straße. Bewusst ohne React, damit es einzeln testbar ist.
export const GOLD = '#e3b93f', NAVY = '#000040', CREME = '#f6f1e1';
// ---- Himmel aus Tageszeit und Wetter ----
const ZEIT = {
  nacht: { stufen: [[0, '#02021c'], [0.55, '#07083a'], [1, '#1a1c5e']], schein: '#5a5fc0', kraft: 0.35, haus: '#12144f', bau: '#1f2270', strasse: '#02021c', fenster: 0.26, sterne: 10 },
  frueh: { stufen: [[0, '#03032c'], [0.4, '#12125a'], [0.6, '#37307c'], [0.78, '#74518e'], [0.92, '#b97a8c'], [1, '#e0a07c']], schein: '#ffb98a', kraft: 0.36, haus: '#10104a', bau: '#1e1e63', strasse: '#01011f', fenster: 0.3, sterne: 5 },
  morgen: { stufen: [[0, '#05053a'], [0.42, '#241f6b'], [0.62, '#5a4288'], [0.76, '#b46a8b'], [0.9, '#f2a76c'], [1, '#ffd08a']], schein: '#ffcf86', kraft: 0.5, haus: '#1b1a5e', bau: '#2a2874', strasse: '#000033', fenster: 0.16 },
  tag: { stufen: [[0, '#a9d0f5'], [0.55, '#cfe5fa'], [1, '#fdf3d6']], schein: '#ffffff', kraft: 0.5, haus: '#8fb0d8', bau: '#7c9fcc', strasse: '#2a3b66', fenster: 0, hell: true },
  abend: { stufen: [[0, '#1a1450'], [0.48, '#54286f'], [0.64, '#8a4579'], [0.82, '#e07f60'], [1, '#f9b070']], schein: '#ffe09a', kraft: 0.62, haus: '#33205f', bau: '#3f2769', strasse: '#1a1140', fenster: 0.2 },
  spaet: { stufen: [[0, '#0a0733'], [0.4, '#28155a'], [0.6, '#542a68'], [0.78, '#8b456c'], [0.92, '#c46a62'], [1, '#e08d62']], schein: '#ffab78', kraft: 0.36, haus: '#1a1048', bau: '#2a195c', strasse: '#05031f', fenster: 0.3, sterne: 5 },
};
const TAG = {
  wolken: { stufen: [[0, '#b3c5db'], [0.6, '#d2deea'], [1, '#eff2f5']], schein: '#ffffff', kraft: 0.3, haus: '#8ea5c3', bau: '#7b93b5', strasse: '#2d3a5c', fenster: 0.04, hell: true },
  nebel: { stufen: [[0, '#c4cedb'], [0.6, '#dbe2ea'], [1, '#f0f2f5']], schein: '#ffffff', kraft: 0.3, haus: '#a9b8cc', bau: '#b7c4d5', strasse: '#46526f', fenster: 0.04, hell: true },
  regen: { stufen: [[0, '#333c57'], [0.55, '#4f5a77'], [1, '#94a0b8']], schein: '#c9d2e2', kraft: 0.35, haus: '#4a5674', bau: '#414d6b', strasse: '#232c47', fenster: 0.12 },
  schnee: { stufen: [[0, '#35426f'], [0.55, '#54649a'], [1, '#b9c5e3']], schein: '#ffffff', kraft: 0.18, haus: '#5d6d99', bau: '#53638f', strasse: '#eef2fb', fenster: 0.2 },
};
// Grau, in das sich die dunklen Himmel bei schlechtem Wetter mischen: oben, unten, Anteil
const TRUEB = { wolken: ['#141a33', '#4d5774', 0.5], nebel: ['#232b47', '#6d7892', 0.55], regen: ['#131930', '#4a5470', 0.66], schnee: ['#26305c', '#7f8db8', 0.6] };
const zahl = f => [1, 3, 5].map(i => parseInt(f.slice(i, i + 2), 16));
// Ferne Hügel: in der Dämmerung violett wie der Himmel darüber, sonst im Dunst des Horizonts
export const ferne = (von, f, t) => f.stufen.length > 3 ? mische(von, f.stufen[2][1], 0.55) : mische(von, f.stufen.at(-1)[1], t);
export const mische = (a, b, t) => { const q = zahl(b); return `#${zahl(a).map((x, i) => Math.round(x + (q[i] - x) * t).toString(16).padStart(2, '0')).join('')}`; };
export function himmel(zeit, wetter) {
  const z = ZEIT[zeit];
  if (wetter === 'klar') return z;
  if (zeit === 'tag') return TAG[wetter];
  const [oben, unten, t] = TRUEB[wetter];
  return {
    ...z, sterne: 0, kraft: z.kraft * (1 - t) + 0.08, fenster: Math.max(z.fenster, 0.24), strasse: wetter === 'schnee' ? '#dfe5f5' : z.strasse,
    stufen: z.stufen.map(([o, f]) => [o, mische(f, mische(oben, unten, o), t)]), haus: mische(z.haus, '#1c2340', t * 0.6), bau: mische(z.bau, '#2a3252', t * 0.6),
  };
}
// Farbe des Himmels an einer Stelle, 0 ist ganz oben
export const himmelfarbe = (stufen, wo) => { const i = stufen.findIndex(([o]) => o >= wo); if (i < 1) return stufen[i ? stufen.length - 1 : 0][1]; const [o0, c0] = stufen[i - 1], [o1, c1] = stufen[i]; return mische(c0, c1, (wo - o0) / (o1 - o0)); };
// Wo die Sonne steht, auf etwa ein halbes Grad genau. Daraus wird der Abschnitt des Tages.
export function tageszeit(breite, laenge, zeit) {
  const g = Math.PI / 180, t = zeit / 86400000 + 2440587.5 - 2451545, a = (357.529 + 0.98560028 * t) * g;
  const l = (280.459 + 0.98564736 * t + 1.915 * Math.sin(a) + 0.02 * Math.sin(2 * a)) * g, e = 23.439 * g;
  const dekl = Math.asin(Math.sin(e) * Math.sin(l)), h = (280.46061837 + 360.98564736629 * t + laenge) * g - Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const hoch = Math.asin(Math.sin(breite * g) * Math.sin(dekl) + Math.cos(breite * g) * Math.cos(dekl) * Math.cos(h)) / g, vormittag = Math.sin(h) < 0;
  if (hoch > 3) return 'tag';
  if (hoch > -3) return vormittag ? 'morgen' : 'abend';
  return hoch > -11 ? (vormittag ? 'frueh' : 'spaet') : 'nacht';
}

// ---- Städte als Schattenriss, Standpunkt Mitte unten, höchstens rund 154 hoch ----
// wo: Breite und Länge für den Sonnenstand, x: Platz bei 390 Breite, mitte: rückt das Bauwerk in der Einführung in die Mitte,
// luecke: so weit links und rechts bleiben die Häuser weg, saat: Reihe der Häuser
export const STADTBILD = {
  berlin: { wo: [52.5, 13.4], x: 208, mitte: 52, saat: 41, luecke: [-142, 14], zeichne: f => `<g fill="${f}"><g transform="translate(-68 0)"><path d="M-74 0V-7H74V0Z"/>${[-61, -39, -18, 9, 30, 52].map(x => `<path d="M${x} -6V-64H${x + 9}V-6Z"/>`).join('')}<path d="M-68-62V-76H68V-62ZM-60-76V-82H60V-76ZM-40-82V-92H40V-82ZM-26-92V-97H26V-92Z"/>
    <path d="M-19-97c0-8 1-12 4-14l-2-5 5 2c3 3 3 7 3 10 1-6 2-9 5-11l-2-5 5 2c3 3 4 7 3 11 1-5 2-9 5-11l-1-5 5 3c3 3 3 8 2 12l4 11Z"/><path d="M8-97 10-116 13-122a4 4 0 1 1 5 0L20-114 22-97ZM20-116 24-131H26L22-113ZM21-131H30V-134H21Z"/></g>
    <g transform="translate(30 0)"><path d="M-22 0V-22H-19V-26H19V-22H22V0ZM-13-24V-46H-12V-48H12V-46H13V-24ZM-9-46V-72H-9.5V-74H9.5V-72H9V-46ZM-7.5-72V-92H-8.5V-95H8.5V-92H7.5V-72ZM-6-94V-106H-9V-110H9V-106H6V-94Z"/>
    <path fill="${GOLD}" d="M-3.5-109C-5-118-4-124-2.5-128L-15-138C-7-137-2-134-.5-131.5A3 3 0 1 1 3-131C6-134 10-137 17-137L4-127.5C5-122 5-116 4.5-109Z"/><path d="M4-128 11-141M-3-127-9-119" stroke="${GOLD}" stroke-width="1.5"/></g></g>` },
  bonn: { wo: [50.7, 7.1], x: 196, mitte: -10, saat: 65, dachhoehe: 66, huegel: f => `<path fill="${f}" d="M-230 0V-62C-206-70-190-86-168-90-148-94-140-88-124-94-104-102-88-108-68-102-50-96-40-84-20-82 0-80 10-92 30-98 48-102 62-96 74-88 90-78 104-78 122-82 138-86 144-98 152-108V-114H155V-119H159V-113H162V-107C170-92 180-72 194-60 206-51 218-47 230-45V0Z"/>`, zeichne: f => `<path fill="${f}" d="M-114 0V-76H-115L-109.500-98-104-76H-105V-46L-101-61H-71V-98H-72.500L-59-149-45.500-98H-47V-53L-42-60H-36V-86H-37L-30-112-23-86H-24V-60H-19V-86H-20L-13-112-6-86H-7V-42C2-43 7-39 8-30V0ZM44 0V-128C48-134 54-138 59.500-139V0ZM62 0V-146C68-145 74-142 78-136V0ZM92 0V-98H89V-103H96V-108H112V-103H119V-98H116V0Z"/>` },
  frankfurt: { wo: [50.1, 8.7], x: 206, mitte: -18, saat: 23, dachhoehe: 66, zeichne: f => `<path fill="${f}" d="M-96 0V-104L-84-134-72-104V0ZM-66 0V-92L-60-98H-48V0ZM-45 0V-84H-33L-27-78V0ZM-14 0V-108H-8V-120H-2V-128H1L2.5-154 4-128H7V-120H13V-108H19V0ZM26 0V-96H34V-104H39L40.5-130 42-104H47V-96H52V0ZM60 0V-72L80-82V0ZM88 0V-58H92L95-66 98-84 101-66 104-58H108V-34H128V0Z"/>` },
  koeln: { wo: [50.9, 7], x: 218, mitte: -35, saat: 77, zeichne: f => `<path fill="${f}" d="M-31-96-27-104-21-150-15-104-11-96V-78L0-96 11-78V-96L15-104 21-150 27-104 31-96V-52H76L84-68 92-52V0H-31Z"/>` },
  muenchen: { wo: [48.1, 11.6], x: 212, mitte: 43, saat: 58, zeichne: f => `<g fill="${f}"><path d="M-116 0V-50L-104-82H-22V0ZM-12 0V-80L4-104 20-80V0Z"/>${[-20, 28].map(x => `<path d="M${x - 14} 0V-106H${x + 14}V0Z"/><path d="M${x - 14}-105c-3-6-3-11 1-16 4-6 11-6 12-14l1-6 1 6c1 8 8 8 12 14 4 5 4 10 1 16Z"/><circle cx="${x}" cy="-143" r="2.2"/>`).join('')}</g>` },
  nuernberg: { wo: [49.5, 11.1], x: 206, mitte: 0, saat: 33, dachhoehe: 46, huegel: f => `<path fill="${f}" d="M-230 0V-22C-206-23-188-28-168-37-150-46-138-52-120-52H128C146-51 156-45 172-37 190-28 208-23 230-22V0Z"/>`, zeichne: f => `<path fill="${f}" d="M-126-51 -118-55V-66H-107V-84L-98-104H-59L-50-84V-111H-51.500V-114L-42.500-129-33.500-114V-111H-35V-80L-30-93H-14L-9-80V-70H-1V-116H-3V-128H-5L7.500-143V-147.500L10-154 12.500-147.500V-143L25-128H23V-116H21V-70H31V-77L37-88 43-77V-70H52V-97L58.500-110 65-97V-84L75-113H102L106-100V-111H104V-116L106.500-124 109-116H110L113.500-140 117-116H118L120.500-124 123-116V-111H121V-66H128V-55L136-51Z"/>` },
  stuttgart: { wo: [48.8, 9.2], x: 192, mitte: -34, saat: 90, huegel: f => `<path fill="${f}" d="M-230 0V-58C-190-84-150-92-112-86-70-80-44-62-8-64 40-66 66-98 118-106 160-112 200-100 230-84V0Z"/>`, zeichne: f => `<g fill="${f}"><path d="M-34 0V-86H-32V-91H-26V-124H-22L-14-132H-10L-9-140-8-132H-4L4-124H8V-91H14V-86H16V0ZM12 0V-56L24-76H84L94-56V0Z"/><path d="M42 0V-92H44L50-104 54-138 58-104 64-92H66V0Z"/></g>` },
};
export const NAMEN = { berlin: 'Berlin', bonn: 'Bonn', frankfurt: 'Frankfurt', koeln: 'Köln', muenchen: 'München', nuernberg: 'Nürnberg', stuttgart: 'Stuttgart' };

// Häuserzeile als eine Fläche und die hellen Fenster in drei Stufen. frei: von, bis bleibt leer
const zufall = saat => { let x = saat; return () => (x = (x * 16807) % 2147483647) / 2147483647; };
export const rund = n => +n.toFixed(1);
export function haeuser(breite, { saat, dachhoehe = 84 }, anteil, frei, m) {
  const z = zufall(saat), w = zufall(saat + 9), fenster = ['', '', ''], hoch = dachhoehe * m, tief = 34 * m;
  let x = -8, d = '';
  while (x < breite) {
    const b = (30 + z() * 38) * m, y = -(tief + z() * (hoch - tief)), dach = z();
    if (!frei || x + b <= frei[0] || x >= frei[1]) {
      d += dach < 0.34 ? `M${rund(x)} 0V${rund(y)}L${rund(x + b / 2)} ${rund(y - b * 0.42)} ${rund(x + b)} ${rund(y)}V0Z`
        : dach < 0.48 ? `M${rund(x)} 0V${rund(y)}H${rund(x + b * 0.62)}V${rund(y - 9 * m)}h${rund(5 * m)}V${rund(y)}H${rund(x + b)}V0Z` : `M${rund(x)} 0V${rund(y)}H${rund(x + b)}V0Z`;
      if (anteil) for (let q = y + 9 * m; q < -16 * m; q += 16.4 * m) for (let c = x + 6 * m; c < x + b - 9 * m; c += 12.4 * m) if (w() < anteil) fenster[Math.floor(w() * 3)] += `M${rund(c)} ${rund(q)}h${rund(5.2 * m)}v${rund(7.6 * m)}h-${rund(5.2 * m)}Z`;
    }
    x += b;
  }
  return { d, fenster };
}
export const wolke = (x, y, k, f, o) => `<g transform="translate(${rund(x)} ${rund(y)}) scale(${k})" fill="${f}" opacity="${o}"><rect y="14" width="96" height="22" rx="11"/><circle cx="34" cy="16" r="16"/><circle cx="58" cy="12" r="20"/></g>`;
export const STERNE = [[372, 84], [302, 122], [352, 132], [377, 196], [30, 264], [274, 148], [288, 192], [346, 264], [372, 248], [104, 260]];
// Schule mit Uhr und Fahne, Haus zum Heimkommen, Zielfahne. licht: Farbe von Fenstern und Türen
export const schule = (f, licht = GOLD) => `<path d="M-310 0V-190L-290-214H-104L0-300 104-214H290L310-190V0Z" fill="${f}"/><path d="M0-296V-392" stroke="${f}" stroke-width="10"/><path d="M4-390 78-366 4-342Z" fill="${GOLD}"/>
  <circle cy="-206" r="32" fill="${CREME}"/><path d="M0-224V-206L12-198" stroke="${NAVY}" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path fill="${licht}" d="M-38 0V-104a38 38 0 0 1 76 0V0Z"/><path d="M0 0V-140" stroke="${f}" stroke-width="8"/>
  ${[-268, -204, -140, 96, 160, 224].map(x => `<rect fill="${licht}" x="${x}" y="-166" width="44" height="56" rx="6" opacity=".75"/><rect fill="${licht}" x="${x}" y="-84" width="44" height="56" rx="6" opacity=".52"/>`).join('')}`;
export const haus = (f, licht = GOLD) => `<path d="M-130 0V-176L0-296 130-176V0Z" fill="${f}"/><rect x="62" y="-296" width="34" height="84" fill="${f}"/><path fill="${licht}" d="M-22 0V-86a22 22 0 0 1 44 0V0Z"/><g fill="${licht}" opacity=".85"><rect x="-96" y="-150" width="48" height="56" rx="6"/><rect x="48" y="-150" width="48" height="56" rx="6"/><circle cy="-196" r="22"/></g>`;
export const fahne = (f, licht = GOLD) => `<path d="M0 0V-330M-34 0H34" stroke="${f}" stroke-width="16" stroke-linecap="round"/><path fill="${licht}" d="M8-324 168-268 8-212Z"/>`;

// ---- Aus diesen Teilen besteht ein Bild der Stadt. b: Breite, H: Höhe des Bildes, g: Maßstab, weit: Hügel und Wegweiser statt der Stadt ----
export const STR = 52; // Höhe der Straße
const hex = o => Math.round(o * 255).toString(16).padStart(2, '0');
export function ebene({ stadt, zeit, wetter, weit, b, H, g }) {
  const f = himmel(zeit, wetter), bild = STADTBILD[stadt] ?? STADTBILD.koeln, oben = STR - H, schmal = b < 360, neben = weit && b > 380; // neben: Platz rechts vom Wegweiser
  const nass = wetter === 'regen', schnee = wetter === 'schnee', bx = g > 1 ? b * 0.6 : bild.x * b / 390, r = Math.round, y = schmal ? 10 : 0;
  const reihe = haeuser(b + 10, bild, f.fenster, bild.luecke?.map(l => bx + l * g), g);
  // Hier steht Text, dort fällt weder Regen noch Schnee: Kopfzeile, linke Seite bis über die Dächer, ganze Zeile darunter
  const textfeld = (x, q) => q < oben + 64 || (x < b * 0.77 && q < -140 * g) || (q > -214 * g && q < -140 * g) || (schmal && q < -172);
  // Locker verteilt, in jeder Größe ohne Reihen: Schritte im Goldenen Schnitt der Fläche
  const streue = (abstand, ab, tief) => Array.from({ length: r(b * (H - STR) / 388 / abstand) }, (_, i) => [((ab + i * 0.7549) % 1) * b, oben + ((ab + i * 0.5698) % 1) * (H - STR - tief), i]).filter(([x, q]) => !textfeld(x, q));
  const wolken = (gross, klein) => (schmal ? wolke(b - 62, -200, 0.8, ...gross.slice(3))
    : wolke(b - gross[0] * g, oben + gross[1] * g, rund(gross[2] * g), ...gross.slice(3)) + (klein ? wolke(b - klein[0] * g, oben + klein[1] * g, rund(klein[2] * g), ...klein.slice(3)) : ''));
  const trueb = zeit === 'tag' ? '#28314a' : '#7580a3', hellgrau = f.hell ? '#ffffff' : '#7c86a6';
  const nahfarbe = f.hell ? mische(f.haus, '#3d5c92', 0.45) : mische(f.haus, '#5a5ab4', 0.22);
  const laterne = x => `<g transform="translate(${x} 0)">${f.hell ? '' : '<circle cx="17" cy="-117" r="26" fill="#ffe7a3" opacity="0.16"/><circle cx="17" cy="-117" r="13" fill="#ffe7a3" opacity="0.22"/>'}<path d="M0 0V-110a12 12 0 0 1 12-12h8" fill="none" stroke="${nahfarbe}" stroke-width="3.5" stroke-linecap="round"/><path d="M9-122h16l-3 6H12Z" fill="${f.hell ? nahfarbe : '#ffe7a3'}"/></g>`;
  const baum = (x, k) => `<g transform="translate(${x} 0) scale(${k})" fill="${nahfarbe}"><rect x="-2.5" y="-40" width="5" height="40"/><circle cx="0" cy="-62" r="22"/><circle cx="-15" cy="-49" r="15"/><circle cx="15" cy="-50" r="16"/></g>`;
  const bau = f.hell ? '#6c8fbd' : mische(f.bau, '#4b4a9e', 0.35);
  return {
    hell: Boolean(f.hell), oben: f.stufen[0][1], strasse: f.strasse,
    // Schein über dem Horizont und Verlauf des Himmels
    himmel: `radial-gradient(72% 72% at 68% 100%, ${f.schein}${hex(f.kraft)} 0%, ${f.schein}${hex(f.kraft * 0.36)} 45%, ${f.schein}00 100%), linear-gradient(to bottom, ${f.stufen.map(([o, c]) => `${c} ${r(o * 100)}%`).join(', ')})`,
    sterne: STERNE.slice(0, f.sterne ?? 0).map(([x, q], i) => ({ x: r(x * b / 390), y: q > 235 ? q - 388 : oben + q * (g > 1 ? 1.2 : 1), r: (i % 3 ? 1 : 1.6) * (g > 1 ? 1.4 : 1), o: i % 2 ? 0.5 : 0.85, takt: i % 3 })),
    gestirn: wetter !== 'klar' ? null : zeit === 'nacht' ? { art: 'mond', x: r(b - (neben ? 60 : 34) * g), y: r(weit ? -96 * g + y : oben + 190 * g) }
      : zeit === 'tag' ? { art: 'sonne', x: r(b - (neben ? 78 : 46) * g), y: weit ? -114 * g + y : r(oben + 178 * g) } : null,
    wolken: wetter === 'wolken' ? wolken([104, 130, 0.95, hellgrau, f.hell ? 0.85 : 0.4], [80, 182, 0.7, hellgrau, f.hell ? 0.7 : 0.3])
      : nass ? wolken([104, 130, 0.95, trueb, zeit === 'tag' ? 0.75 : 0.4], [80, 182, 0.7, trueb, zeit === 'tag' ? 0.6 : 0.3]) : schnee ? wolken([104, 130, 0.95, '#e8edf8', 0.55]) : '',
    stadt: weit ? null : { xml: `${bild.huegel ? bild.huegel(ferne(f.bau, f, 0.3)) : ''}${bild.zeichne(f.bau)}`, x: r(bx), mitte: r(b / 2 + bild.mitte * g) },
    zeile: weit ? `<g transform="translate(${r(b * 0.82)} -18) scale(${0.42 * g})">${bild.zeichne(f.bau)}</g><path d="M0 0V-62C${r(b * 0.2)}-104 ${r(b * 0.4)}-88 ${r(b * 0.6)}-48S${r(b * 0.86)}-44 ${b}-46V0Z" fill="${ferne(f.haus, f, 0.35)}"/><path d="M0 0V-24C${r(b * 0.26)}-30 ${r(b * 0.4)}-62 ${r(b * 0.64)}-30S${r(b * 0.9)}-12 ${b}-22V0Z" fill="${f.haus}"/>
      <g transform="translate(${r(b * 0.56)} 2) scale(${g})"><rect x="-2" y="-92" width="4" height="92" rx="2" fill="${f.hell ? '#4a5690' : '#c3cbe6'}"/><path d="M-26-92a4 4 0 0 1 4-4H38L52-82 38-68H-22a4 4 0 0 1-4-4Z" fill="${GOLD}"/></g>`
      : `<path d="${reihe.d}" fill="${f.haus}"/>${reihe.fenster.map((d, i) => (d ? `<path d="${d}" fill="${GOLD}" opacity="${[0.35, 0.55, 0.8][i]}"/>` : '')).join('')}`,
    schild: weit ? { text: NAMEN[stadt] ?? '', x: r(b * 0.56) + 9 * g, y: 2 - 82 * g } : null,
    bau, heimX: r(b * 0.16), schuleX: r(b - Math.max(90, b * 0.2) * (g > 1 ? 1.1 : 1)), daheimX: r(b - 40 * g),
    nah: laterne(30) + baum(150, 1) + baum(188, 0.72) + laterne(270) + laterne(510) + baum(610, 1.12), nahBreite: 720 * g,
    nebel: wetter === 'nebel' ? `linear-gradient(to bottom, #dfe5ee00 0%, #dfe5ee${hex(f.hell ? 0.6 : 0.3)} 60%, #dfe5ee${hex(f.hell ? 0.5 : 0.24)} 100%)` : null,
    faellt: schnee ? streue(6, 0.2, 12).map(([x, q, i]) => `<circle cx="${rund(x)}" cy="${rund(q)}" r="${rund(1.6 + (i % 3) * 0.8)}" fill="#ffffff" opacity="${i % 2 ? 0.9 : 0.6}"/>`).join('')
      : nass ? `<path d="${streue(6.5, 0.5, 20).map(([x, q]) => `M${rund(x)} ${rund(q)}l-5 15`).join('')}" stroke="#e6ecf8" stroke-width="1.6" stroke-linecap="round" opacity="0.55"/>` : '',
    striche: f.hell ? '#7386b4' : schnee ? '#b9c4e2' : mische(f.strasse, '#6f79c8', 0.42), strichweite: 44 * g,
  };
}

// Kleines Bild einer Stadt für die Auswahl: genau der Ausschnitt, der danach groß auf der Bühne steht. breite: Ausschnitt in Punkten der Bühne
export function kleinbild(stadt, zeit, breite = 390) {
  const f = himmel(zeit, 'klar'), bild = STADTBILD[stadt] ?? STADTBILD.koeln, farbe = zeit === 'nacht' ? '#4a4ea6' : f.bau;
  return {
    himmel: `linear-gradient(to bottom, ${f.stufen.map(([o, c]) => `${c} ${Math.round(o * 100)}%`).join(', ')})`, viewBox: `${(390 - breite) / 2} -188 ${breite} 240`,
    xml: `<g transform="translate(${195 + bild.mitte} 0) scale(1.15)">${bild.huegel ? bild.huegel(ferne(farbe, f, 0.3)) : ''}${bild.zeichne(farbe)}</g><rect x="-600" y="0" width="1600" height="52" fill="${f.strasse}"/><rect x="-600" y="0" width="1600" height="3" fill="${GOLD}"/>`,
  };
}
