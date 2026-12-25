// Paper for a single note. Each one brings its own text colour, so writing stays readable in any theme.
import { vars, get, isDark } from './look.js';
import { mix, lum, contrast } from './util.js';
import { url } from './img.js';
const uri = s => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 1500" preserveAspectRatio="xMidYMax slice">${s}</svg>`)}")`;
const grad = (id, ...c) => `<linearGradient id="${id}" x2="0" y2="1">${c.map((x, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${x}"/>`).join('')}</linearGradient>`;
const sky = (...c) => `<defs>${grad('g', ...c)}</defs><rect width="900" height="1500" fill="url(#g)"/>`;
const dots = (n, f) => Array.from({ length: n }, (_, i) => f((i * 397 + 61) % 900, (i * 613 + 97) % 1500, i)).join('');
const leaf = (x, y, r, s, c) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"><path d="M0 0V-300"/>${[60, 110, 160, 210, 255].map((k, i) => { const w = 105 - i * 15; return `<path d="M0 ${-k}C${w * .3} ${-k - 55} ${w * .8} ${-k - 70} ${w} ${-k - 62}C${w * .9} ${-k - 15} ${w * .4} ${-k + 5} 0 ${-k}M0 ${-k}C${-w * .3} ${-k - 55} ${-w * .8} ${-k - 70} ${-w} ${-k - 62}C${-w * .9} ${-k - 15} ${-w * .4} ${-k + 5} 0 ${-k}"/>`; }).join('')}</g>`;
const SCENES = {
  mist: sky('#D3E0E6', '#EAEDEA', '#E3E7E4') + '<path d="M0 1090Q180 990 380 1070T900 1010V1500H0z" fill="#CFDCDF"/><path d="M0 1210Q260 1110 520 1200T900 1160V1500H0z" fill="#BDCED3"/><path d="M0 1340Q220 1270 470 1330T900 1290V1500H0z" fill="#ABC0C7"/>',
  window: '<defs><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter></defs><rect width="900" height="1500" fill="#EFE9DE"/><g filter="url(#b)" fill="#FBF7EE" transform="skewY(-14)"><rect x="250" y="330" width="230" height="330"/><rect x="520" y="330" width="230" height="330"/><rect x="250" y="700" width="230" height="330"/><rect x="520" y="700" width="230" height="330"/><rect x="250" y="1070" width="230" height="330"/><rect x="520" y="1070" width="230" height="330"/></g><g filter="url(#b)" opacity=".5" fill="#CFC4B2"><ellipse cx="720" cy="520" rx="150" ry="34" transform="rotate(-38 720 520)"/><ellipse cx="800" cy="650" rx="160" ry="36" transform="rotate(-20 800 650)"/><ellipse cx="650" cy="690" rx="130" ry="28" transform="rotate(-58 650 690)"/><ellipse cx="790" cy="860" rx="150" ry="32" transform="rotate(-8 790 860)"/></g>',
  shore: sky('#F7D9C4', '#F8E3D4', '#F6E6DD') + '<circle cx="640" cy="930" r="92" fill="#FBF0DF"/><path d="M0 1060H900V1500H0z" fill="#D9DDDC"/><path d="M0 1150Q220 1120 450 1155T900 1140V1500H0z" fill="#C9D4D6"/><path d="M0 1330Q300 1240 560 1330T900 1320V1500H0z" fill="#EBD3BB"/>',
  leaves: '<rect width="900" height="1500" fill="#EAF1E4"/>' + leaf(840, 1530, -24, 1.7, '#BAD0AE') + leaf(610, 1560, -4, 1.2, '#C6D9BC') + leaf(30, 1540, 20, 1.35, '#C1D5B6') + leaf(930, 150, 215, 1.1, '#CBDCC2'),
  night: sky('#1A2140', '#27305A', '#3A3F6B') + dots(46, (x, y, i) => y < 950 ? `<circle cx="${x}" cy="${y}" r="${1.4 + i % 3 * .8}" fill="#8F9BCB"/>` : '') + '<path d="M0 1130Q230 1010 470 1110T900 1050V1500H0z" fill="#262C50"/><path d="M0 1270Q290 1160 560 1260T900 1220V1500H0z" fill="#1C2140"/><path d="M0 1400Q250 1330 520 1390T900 1360V1500H0z" fill="#141832"/>',
  rain: sky('#2C3B45', '#374955', '#2F3F4A') + `<g stroke="#4E6470" stroke-width="3" stroke-linecap="round">${dots(90, (x, y, i) => `<path d="M${x} ${y}l-${9 + i % 4 * 4} ${34 + i % 4 * 15}"/>`)}</g>`,
};
export const PAPERS = [
  { id: 'lines', name: 'Lined', kind: 'lines', bg: '#FCFCFA', ink: '#1C2430', line: '#C4D3E6' },
  { id: 'grid', name: 'Grid', kind: 'grid', bg: '#FFFAE8', ink: '#2A2618', line: '#E6DDC2' },
  { id: 'dots', name: 'Dotted', kind: 'dots', bg: '#F8F8F7', ink: '#1E1E1E', line: '#C2C4C8' },
  { id: 'legal', name: 'Legal pad', kind: 'legal', bg: '#FFF3AE', ink: '#2B2508', line: '#D3CC8C' },
  { id: 'lines-dark', name: 'Blackboard', kind: 'lines', bg: '#22362E', ink: '#EEF4EF', line: '#3F584D' },
  { id: 'grid-dark', name: 'Blueprint', kind: 'grid', bg: '#1D3C6B', ink: '#EDF3FC', line: '#325386' },
  { id: 'dots-dark', name: 'Dark dots', kind: 'dots', bg: '#202124', ink: '#EFEFEF', line: '#4C4F55' },
  { id: 'mist', name: 'Mist', bg: '#E4EAEA', ink: '#17262D' }, { id: 'window', name: 'Window', bg: '#EFE9DE', ink: '#2A241B' }, { id: 'shore', name: 'Shore', bg: '#F5E2D5', ink: '#33201A' }, { id: 'leaves', name: 'Leaves', bg: '#EAF1E4', ink: '#1B2A17' },
  { id: 'night', name: 'Night', bg: '#232A4C', ink: '#EEF0FB' }, { id: 'rain', name: 'Rain', bg: '#33444F', ink: '#EEF3F5' },
].map(p => p.kind ? p : { ...p, kind: 'scene', img: uri(SCENES[p.id]) });
export const paper = id => PAPERS.find(p => p.id === id);
export const paperOf = n => n.paper === 'photo' ? n.pp && { ...n.pp, id: 'photo', name: 'Your picture', kind: 'photo' } : paper(n.paper);
export const cls = p => p ? `papered pk-${p.kind}${p.kind === 'scene' || p.kind === 'photo' ? '' : ' ruled'}` : '';
// The picture itself has to be fetched from storage, so it is slotted in after the colours.
export const fill = (el, p, thumb) => p?.kind === 'photo' && url(p.img, thumb).then(u => { if (u) el.style.setProperty('--scene', `url('${u}')`); });
// Decide the text colour for a picture, and how much to fade it so writing stays readable.
export function suit(px, set, need = 5, stray = .01) {
  const at = f => { const o = []; for (let i = 0; i < px.length; i += 4) o.push(f(px[i], px[i + 1], px[i + 2])); return o; }, h = (r, g, b) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const n = px.length / 4, sum = [0, 0, 0]; for (let i = 0; i < px.length; i++) if (i % 4 < 3) sum[i % 4] += px[i]; const avg = h(...sum.map(v => v / n)), dark = lum(avg) < .24, ink = dark ? '#F4F6F8' : '#16191D', bg = mix(avg, dark ? '#0B0E12' : '#FFFFFF', .72), all = at(h);
  // Busy pictures get more fade, because small bright spots tangle with letters.
  const L = all.map(lum), m = L.reduce((a, v) => a + v, 0) / n, busy = Math.sqrt(L.reduce((a, v) => a + (v - m) ** 2, 0) / n);
  let fade = set; if (fade === undefined) for (fade = Math.min(60, 25 + 5 * Math.round(busy * 40)); fade < 90; fade += 5) { const c = all.map(x => contrast(mix(x, bg, fade / 100), ink)).sort((a, b) => a - b); if (c[Math.floor(c.length * stray)] >= need) break; }
  return { bg, ink, fade };
}
const memo = new Map();
export function style(p) {
  const t = get(isDark()), k = [p.id, p.img, p.bg, p.fade, t.accent, t.fold].join(); if (p.kind !== 'photo' && memo.has(k)) return memo.get(k);
  const v = vars({ bg: p.bg, card: p.bg, ink: p.ink, accent: t.accent, fold: t.fold }), dark = lum(p.bg) < .2;
  const o = { card: p.bg, ink: p.ink, muted: mix(p.ink, p.bg, p.img ? .14 : dark ? .24 : .3), link: p.img ? mix(v.link, p.ink, .35) : v.link, line: p.line ? mix(p.line, p.ink, .12) : v.line, soft: v.soft, tint: v.tint, bad: dark ? '#FF9C93' : '#A3211A', ...(p.line ? { pl0: p.line } : {}) };
  const s = Object.entries(o).map(([a, b]) => `--${a}:${b}`).join(';') + (p.kind === 'photo' ? `;--wash:${p.fade}%` : p.img ? `;--scene:${p.img.replace(/"/g, "'")}` : ''); memo.set(k, s); return s;
}
