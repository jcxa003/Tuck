import * as store from './store.js';
import { THEMES, get, swatch, isDark, picOf } from './look.js';
import { icon } from './icons.js';
import { head } from './views.js';
import { toast } from './ui.js';
import { openCrop } from './imgedit.js';
import { shrink, url, blobOf } from './img.js';
import { $, $$, contrast, pickFiles, debounce } from './util.js';
const wide = { a: 7, o: 2100 }, tall = { a: 3.8, o: 1400 };
const PICS = { bannerLaptop: { t: 'Laptop banner', ...wide }, bannerPhone: { t: 'Phone banner', ...tall }, bgLaptop: { t: 'Laptop background', a: 16 / 10, o: 1920 }, bgPhone: { t: 'Phone background', a: 9 / 19.5, o: 1700 } };
const GROUPS = [{ k: 'banner', same: 'sameBanner', t: 'Banner', d: 'A picture at the top of every page. Leave one empty and that device has no banner.' }, { k: 'bg', same: 'sameBg', t: 'Background', d: 'The picture behind your notes.' }];
const seg = (k, v, o) => `<div class="seg" role="radiogroup" data-seg="${k}">${o.map(([x, l]) => `<button role="radio" data-v="${x}" aria-checked="${x === v}">${l}</button>`).join('')}</div>`;
export function lookPage(p) {
  p.innerHTML = head('Look') + '<div class="res narrow"></div>'; const R = $('.res', p); let tuning = false;
  const render = () => {
    if (tuning) return; const l = store.look(), dk = isDark(), cur = [get(false), get(true)], c = get(dk), auto = (l.mode || 'auto') === 'auto';
    // One theme is in use at any time. A second choice only exists while the app follows the device.
    const tiles = (d, on, idle) => THEMES.filter(t => !!t.dark === d).map(t => swatch(t, on && cur[+d].id === t.id, idle)).join('') + (l['custom_' + (d ? 'dark' : 'light')] ? swatch({ ...l['custom_' + (d ? 'dark' : 'light')], id: 'custom', name: d ? 'Your dark one' : 'Your light one', dark: d }, on && cur[+d].id === 'custom', idle) : '');
    const group = d => `<div class="tgh"><h3>When your device is ${d ? 'dark' : 'light'}</h3>${d === dk ? '<span class="now">In use now</span>' : ''}</div><div class="tps" role="radiogroup" aria-label="Theme when your device is ${d ? 'dark' : 'light'}">${tiles(d, true, d !== dk)}</div>`;
    R.innerHTML = `<section><div class="sh2"><h2>Theme</h2></div><div class="ml box samebox"><button class="mi" role="switch" aria-checked="${auto}" data-follow>${icon('sync')}<span><b>Change with my device</b><small>Uses one theme when your device is in light mode and another in dark mode</small></span><i class="sw"></i></button></div>${auto ? group(false) + group(true) : `<div class="tps" role="radiogroup" aria-label="Theme">${tiles(false, !dk)}${tiles(true, dk)}</div>`}</section>
<section><div class="sh2"><h2>Your own colours</h2></div><p class="hint">Starts from the theme in use now, and is saved as “${dk ? 'Your dark one' : 'Your light one'}”. The other themes stay as they are.</p><div class="cols">${[['bg', 'Page'], ['card', 'Notes'], ['ink', 'Text'], ['accent', 'Buttons'], ['fold', 'Folded corner']].map(([k, t]) => `<label class="colr"><input type="color" data-c="${k}" value="${c[k]}"><span>${t}</span></label>`).join('')}</div><p class="hint warn" aria-live="polite"></p></section>
${GROUPS.map(g => { const same = !!l[g.same]; return `<section><div class="sh2"><h2>${g.t}</h2></div><p class="hint">${g.d}</p>${g.k === 'banner' ? `<div class="bstyle">${seg('bannerStyle', l.bannerStyle === 'top' ? 'top' : 'in', [['in', 'Behind the title'], ['top', 'Above the page']])}</div>` : ''}<div class="ml box samebox"><button class="mi" role="switch" aria-checked="${same}" data-same="${g.k}">${icon('sync')}<span><b>Use the same picture on both</b><small>Off lets your laptop and phone differ</small></span><i class="sw"></i></button></div><div class="pics">${['Laptop', 'Phone'].map(v => { const k = g.k + v, tied = same && v === 'Phone', o = tied ? l[g.k + 'Laptop'] : l[k]; return `<div class="pcard ${tied ? 'tied' : ''}"><div class="pp pp-${k}" data-pp="${k}">${o ? '' : icon(v === 'Phone' ? 'phone' : 'laptop')}</div><b>${v}</b><small>${tied ? 'Same as the laptop' : o ? 'Picture set' : g.k === 'bg' ? 'No background' : 'No banner'}</small><div class="pb"><button class="btn sm" data-pick="${k}" ${tied ? 'disabled' : ''}>${o ? 'Change' : 'Choose'}</button><button class="btn sm ghost" data-adj="${k}" ${o && !tied ? '' : 'disabled'}>Adjust</button><button class="btn sm ghost" data-rm="${k}" ${o && !tied ? '' : 'disabled'}>Remove</button></div></div>`; }).join('')}</div>`; }).join('</section>')}
<label class="sl">Fade backgrounds, so titles stay easy to read<input type="range" id="fade" min="0" max="90" value="${l.fade ?? 45}"></label></section><section><div class="sh2"><h2>Text size in notes</h2></div>${seg('size', l.size || 'm', [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']])}</section>`;
    for (const g of GROUPS) for (const v of ['Laptop', 'Phone']) { const k = g.k + v, o = picOf(g.k, v === 'Phone', l); if (o) url(o.img).then(u => { const d = $(`[data-pp=${k}]`, R); if (u && d) d.style.backgroundImage = `url("${u}")`; }); } warn(c);
  };
  const warn = c => { const w = $('.warn', R); if (w) w.textContent = contrast(c.ink, c.card) < 4.5 ? 'This text colour is hard to read on your notes. Pick a stronger contrast.' : ''; };
  const save = debounce(v => { store.setLook(v); tuning = false; }, 250);
  R.addEventListener('input', e => {
    const k = e.target.dataset.c; if (e.target.id === 'fade') { document.documentElement.style.setProperty('--fade', e.target.value + '%'); tuning = true; save({ fade: +e.target.value }); return; } if (!k) return; const d = isDark(), s = d ? 'dark' : 'light', o = get(d), v = { bg: o.bg, card: o.card, ink: o.ink, accent: o.accent, fold: o.fold }; $$('[data-c]', R).forEach(i => { v[i.dataset.c] = i.value; }); tuning = true; warn(v); save({ [s]: 'custom', ['custom_' + s]: v });
  });
  R.addEventListener('change', e => { if (e.target.dataset.c) setTimeout(render, 300); });
  async function edit(k, blob, src, old) { const x = PICS[k], r = await openCrop({ blob, title: x.t, aspect: x.a, out: x.o,  crop: old?.crop, bright: old?.bright }); if (!r) return; const id = await store.addImage({ blob: r.blob, w: r.w, h: r.h }), before = store.look()[k] || null; src = src || await store.addImage(await shrink(blob, 2200, .85)); store.setLook({ [k]: { img: id, src, crop: r.crop, bright: r.bright } }); toast(`${x.t} set`, () => store.setLook({ [k]: before })); }
  R.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.same) { const g = GROUPS.find(x => x.k === d.same), l = store.look(), on = !l[g.same], from = l[g.k + 'Phone']; return store.setLook({ [g.same]: on, ...(on && !l[g.k + 'Laptop'] && from ? { [g.k + 'Laptop']: from } : {}) }); }
    if ('follow' in d) return store.setLook({ mode: (store.look().mode || 'auto') === 'auto' ? (isDark() ? 'dark' : 'light') : 'auto' });
    if (d.theme) { const k = d.dark === '1' ? 'dark' : 'light', auto = (store.look().mode || 'auto') === 'auto'; store.setLook({ [k]: d.theme, ...(auto ? {} : { mode: k }) }); if (auto && (k === 'dark') !== isDark()) toast(`Saved. You’ll see it when your device is in ${k} mode.`); return; } if (d.v) return store.setLook({ [b.parentElement.dataset.seg]: d.v });
    if (d.pick) { const [f] = await pickFiles('image/*'); if (!f) return; try { await createImageBitmap(f).then(x => x.close()); } catch { return toast('That picture could not be opened. Try a JPG or PNG.'); } return edit(d.pick, f); }
    if (d.adj) { const o = store.look()[d.adj], bl = await blobOf(o.src); if (!bl) return toast('The original picture is still on its way from Drive.'); return edit(d.adj, bl, o.src, o); }
    if (d.rm) { const o = store.look()[d.rm]; store.setLook({ [d.rm]: null }); toast('Picture removed', () => store.setLook({ [d.rm]: o })); }
  });
  return render;
}
