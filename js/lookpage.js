import * as store from './store.js';
import { THEMES, get, swatch, isDark, apply } from './look.js';
import { icon } from './icons.js';
import { head } from './views.js';
import { toast } from './ui.js';
import { openCrop } from './imgedit.js';
import { shrink, url, blobOf } from './img.js';
import { $, $$, contrast, pickFiles, debounce } from './util.js';
const PICS = { banner: { t: 'Banner', d: 'Across the top of every page', a: 4, o: 1600, h: 'On a laptop the top and bottom are trimmed a little, so keep what matters in the middle.' }, bgLaptop: { t: 'Laptop background', d: 'Behind your notes on wide screens', a: 16 / 10, o: 1920 }, bgPhone: { t: 'Phone background', d: 'Behind your notes on your phone', a: 9 / 19.5, o: 1700 } };
const seg = (k, v, o) => `<div class="seg" role="radiogroup" data-seg="${k}">${o.map(([x, l]) => `<button role="radio" data-v="${x}" aria-checked="${x === v}">${l}</button>`).join('')}</div>`;
export function lookPage(p) {
  p.innerHTML = head('Look') + '<div class="res narrow"></div>'; const R = $('.res', p); let tuning = false;
  const render = () => {
    if (tuning) return; const l = store.look(), dk = isDark(), cur = [get(false), get(true)], c = get(dk), side = d => `<div class="tps" role="radiogroup" aria-label="${d ? 'Dark' : 'Light'} themes">${THEMES.filter(t => !!t.dark === d).map(t => swatch(t, cur[+d].id === t.id)).join('')}${l['custom_' + (d ? 'dark' : 'light')] ? swatch({ id: 'custom', name: 'Your colours', ...l['custom_' + (d ? 'dark' : 'light')], dark: d }, cur[+d].id === 'custom') : ''}</div>`;
    R.innerHTML = `<section><div class="sh2"><h2>Light or dark</h2></div>${seg('mode', l.mode || 'auto', [['auto', 'Match device'], ['light', 'Light'], ['dark', 'Dark']])}</section>
<section><div class="sh2"><h2>Light theme</h2></div>${side(false)}</section><section><div class="sh2"><h2>Dark theme</h2></div>${side(true)}</section>
<section><div class="sh2"><h2>Your own colours</h2></div><p class="hint">Changes the ${dk ? 'dark' : 'light'} theme you’re looking at now. The presets above stay as they are.</p><div class="cols">${[['bg', 'Page'], ['card', 'Notes'], ['ink', 'Text'], ['accent', 'Buttons'], ['fold', 'Folded corner']].map(([k, t]) => `<label class="colr"><input type="color" data-c="${k}" value="${c[k]}"><span>${t}</span></label>`).join('')}</div><p class="hint warn" aria-live="polite"></p></section>
<section><div class="sh2"><h2>Pictures</h2></div><div class="pics">${Object.entries(PICS).map(([k, x]) => `<div class="pcard"><div class="pp pp-${k}" data-pp="${k}">${l[k] ? '' : icon(k === 'bgPhone' ? 'phone' : k === 'bgLaptop' ? 'laptop' : 'image')}</div><b>${x.t}</b><small>${x.d}</small><div class="pb"><button class="btn sm" data-pick="${k}">${l[k] ? 'Change' : 'Choose'}</button><button class="btn sm ghost" data-adj="${k}" ${l[k] ? '' : 'disabled'}>Adjust</button><button class="btn sm ghost" data-rm="${k}" ${l[k] ? '' : 'disabled'}>Remove</button></div></div>`).join('')}</div>
<label class="sl">Fade backgrounds, so titles stay easy to read<input type="range" id="fade" min="0" max="90" value="${l.fade ?? 45}"></label></section><section><div class="sh2"><h2>Text size in notes</h2></div>${seg('size', l.size || 'm', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}</section>`;
    for (const k in PICS) if (l[k]) url(l[k].img).then(u => { const d = $(`[data-pp=${k}]`, R); if (u && d) d.style.backgroundImage = `url("${u}")`; }); warn(c);
  };
  const warn = c => { const w = $('.warn', R); if (w) w.textContent = contrast(c.ink, c.card) < 4.5 ? 'This text colour is hard to read on your notes. Pick a stronger contrast.' : ''; };
  const save = debounce(v => { store.setLook(v); tuning = false; }, 250);
  R.addEventListener('input', e => {
    const k = e.target.dataset.c; if (e.target.id === 'fade') { document.documentElement.style.setProperty('--fade', e.target.value + '%'); tuning = true; save({ fade: +e.target.value }); return; } if (!k) return; const d = isDark(), s = d ? 'dark' : 'light', o = get(d), v = { bg: o.bg, card: o.card, ink: o.ink, accent: o.accent, fold: o.fold }; $$('[data-c]', R).forEach(i => { v[i.dataset.c] = i.value; }); tuning = true; warn(v); save({ [s]: 'custom', ['custom_' + s]: v });
  });
  R.addEventListener('change', e => { if (e.target.dataset.c) setTimeout(render, 300); });
  async function edit(k, blob, src, old) { const x = PICS[k], r = await openCrop({ blob, title: x.t, aspect: x.a, out: x.o, hint: x.h, crop: old?.crop, bright: old?.bright }); if (!r) return; const id = await store.addImage({ blob: r.blob, w: r.w, h: r.h }), before = store.look()[k] || null; src = src || await store.addImage(await shrink(blob, 2200, .85)); store.setLook({ [k]: { img: id, src, crop: r.crop, bright: r.bright } }); toast(`${x.t} set`, () => store.setLook({ [k]: before })); }
  R.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.theme) { store.setLook({ [d.dark === '1' ? 'dark' : 'light']: d.theme, ...((d.dark === '1') !== isDark() ? { mode: d.dark === '1' ? 'dark' : 'light' } : {}) }); return; } if (d.v) return store.setLook({ [b.parentElement.dataset.seg]: d.v });
    if (d.pick) { const [f] = await pickFiles('image/*'); if (!f) return; try { await createImageBitmap(f).then(x => x.close()); } catch { return toast('That picture could not be opened. Try a JPG or PNG.'); } return edit(d.pick, f); }
    if (d.adj) { const o = store.look()[d.adj], bl = await blobOf(o.src); if (!bl) return toast('The original picture is still on its way from Drive.'); return edit(d.adj, bl, o.src, o); }
    if (d.rm) { const o = store.look()[d.rm]; store.setLook({ [d.rm]: null }); toast('Picture removed', () => store.setLook({ [d.rm]: o })); }
  });
  return render;
}
