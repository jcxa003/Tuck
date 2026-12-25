import * as store from './store.js';
import { url, blobOf } from './img.js';
import { suit } from './papers.js';
import { $, contrast, mix, lum, isPhone, esc } from './util.js';
export const THEMES = [
  { id: 'blotter', name: 'Blotter', bg: '#E3EBE4', card: '#FBFCF9', ink: '#16261F', accent: '#1F5A45', fold: '#EDB02E' },
  { id: 'ink', name: 'Blue ink', bg: '#E6EBF4', card: '#FFFFFF', ink: '#16213A', accent: '#2447A8', fold: '#F0803C' },
  { id: 'lilac', name: 'Lilac', bg: '#EAE5F3', card: '#FDFCFF', ink: '#2A2140', accent: '#6440AE', fold: '#F0A23B' },
  { id: 'guava', name: 'Guava', bg: '#F5E3E3', card: '#FFFBFA', ink: '#3A1B22', accent: '#A82C50', fold: '#3E9C7A' },
  { id: 'plain', name: 'Plain', bg: '#EFEFEF', card: '#FFFFFF', ink: '#1C1C1C', accent: '#3A3A3A', fold: '#9A9A9A' },
  { id: 'night', name: 'Night desk', dark: 1, bg: '#10201A', card: '#1B2F26', ink: '#E6EFE8', accent: '#7CC7A2', fold: '#EDB02E' },
  { id: 'midnight', name: 'Midnight', dark: 1, bg: '#0F1626', card: '#1B253C', ink: '#E4E9F5', accent: '#8FB0FF', fold: '#FF8A65' },
  { id: 'plum', name: 'Plum', dark: 1, bg: '#1E1526', card: '#2D2139', ink: '#F0E8F6', accent: '#CDA6F5', fold: '#F0A23B' },
  { id: 'cocoa', name: 'Cocoa', dark: 1, bg: '#211814', card: '#33261F', ink: '#F5EAE2', accent: '#F0B48A', fold: '#8CC9A6' },
  { id: 'black', name: 'Pure black', dark: 1, bg: '#000000', card: '#181818', ink: '#EDEDED', accent: '#D0D0D0', fold: '#8A8A8A' },
];
export const get = dark => { const l = store.look(), k = dark ? 'dark' : 'light', id = l[k] || (dark ? 'night' : 'blotter'); return id === 'custom' && l['custom_' + k] ? { id: 'custom', name: 'Your colours', dark, ...l['custom_' + k] } : THEMES.find(t => t.id === id) || THEMES[dark ? 5 : 0]; };
const mq = matchMedia('(prefers-color-scheme: dark)');
export const isDark = () => { const m = store.look().mode || 'auto'; return m === 'auto' ? mq.matches : m === 'dark'; };
export const HUES = { red: '#E5484D', orange: '#F0803C', yellow: '#E9B824', green: '#46A758', teal: '#12A594', blue: '#3E7BFA', purple: '#8E4EC6', pink: '#E93D82', brown: '#A18072', grey: '#8B8D98' };
export function vars(t) {
  const on = c => contrast(c, '#ffffff') >= contrast(c, '#101010') ? '#ffffff' : '#101010', dark = lum(t.bg) < .2;
  let link = t.accent; for (let i = 0; i < 12 && contrast(link, t.card) < 4.5; i++) link = mix(link, dark ? '#ffffff' : '#000000', .12);
  let muted = mix(t.ink, t.card, .36); for (let i = 0; i < 6 && contrast(muted, t.bg) < 4.5; i++) muted = mix(muted, t.ink, .25);
  const side = dark ? mix(t.bg, t.card, .55) : t.accent;
  return { bg: t.bg, card: t.card, ink: t.ink, accent: t.accent, fold: t.fold, link, muted, 'on-accent': on(t.accent), 'on-fold': on(t.fold), line: mix(t.card, t.ink, dark ? .2 : .16), soft: mix(t.card, t.ink, .07), side, 'on-side': dark ? t.ink : on(side), tint: dark ? '26%' : '20%' };
}
// Which picture a device shows. Kind is 'banner' or 'bg'.
export const picOf = (kind, phone, l = store.look()) => l[kind + (phone && !l[kind === 'bg' ? 'sameBg' : 'sameBanner'] ? 'Phone' : 'Laptop')];
// Text colour for a title sitting on the banner, judged from the side of the picture the title covers
const tones = new Map();
async function tone(id) {
  if (tones.has(id)) return tones.get(id); const b = await blobOf(id); if (!b) return null; const bm = await createImageBitmap(b), c = document.createElement('canvas'); c.width = 100; c.height = 24;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0, bm.width * .6, bm.height, 0, 0, 100, 24); bm.close(); const t = suit(x.getImageData(0, 0, 100, 24).data, undefined, 4.5, .03); tones.set(id, t); return t;
}
// Where the banner sits, chosen per device. 1.4.0 had one choice for both, which carries over.
export const styleOf = (phone, l = store.look()) => (l[phone ? 'bannerStylePhone' : 'bannerStyleLaptop'] || l.bannerStyle) === 'top' ? 'top' : 'in';
let run = 0;
export async function apply() {
  const l = store.look(), dark = isDark(), t = get(dark), r = document.documentElement, me = ++run; for (const [k, v] of Object.entries(vars(t))) r.style.setProperty('--' + k, v);
  r.style.background = r.style.color = ''; // let go of the colours boot.js painted for the first moment
  r.style.colorScheme = dark ? 'dark' : 'light'; r.dataset.dark = dark ? 1 : 0; r.style.setProperty('--note-size', ({ s: 15, m: 16, l: 18.5 }[l.size] || 16) + 'px'); r.style.setProperty('--fade', (l.fade ?? 45) + '%');
  $('meta[name=theme-color]').content = t.bg; try { localStorage.setItem('tuck-boot', JSON.stringify({ bg: t.bg, ink: t.ink })); } catch { /* only a nicety */ }
  const B = picOf('banner', isPhone(), l), inside = styleOf(isPhone(), l) === 'in'; r.classList.toggle('has-banner', !!B); r.classList.toggle('banner-in', !!B && inside); // before anything loads, so the header never changes height
  const b = picOf('bg', isPhone(), l), u = b ? await url(b.img) : null; if (me !== run) return; const d = $('#backdrop'); d.style.backgroundImage = u ? `url("${u}")` : ''; r.classList.toggle('has-bg', !!u);
  const bn = B ? await url(B.img) : null, tn = B && inside ? await tone(B.img).catch(() => null) : null; if (me !== run) return;
  r.style.setProperty('--bn', bn ? `url('${bn}')` : 'none'); r.style.setProperty('--bn-ink', tn?.ink || t.ink); r.style.setProperty('--bn-bg', tn?.bg || t.bg); r.style.setProperty('--bn-fade', (tn?.fade ?? 80) + '%'); for (const e of document.querySelectorAll('.banner')) e.style.backgroundImage = bn ? `url("${bn}")` : '';
}
mq.addEventListener('change', apply); matchMedia('(max-width: 859px)').addEventListener('change', apply); addEventListener('tuck-image', apply);
export const swatch = (t, on, idle) => `<button class="tp${idle ? ' idle' : ''}" role="radio" aria-checked="${!!on}" data-theme="${esc(t.id)}" data-dark="${t.dark ? 1 : 0}"><span class="tv" style="background:${t.bg}"><i style="background:${t.dark ? mix(t.bg, t.card, .55) : t.accent}"></i><b style="background:${t.card};color:${t.ink}">Aa<u style="background:${t.fold}"></u></b></span><em>${esc(t.name)}</em></button>`;
