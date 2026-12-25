// Crop, zoom and brightness, confirmed before anything is saved.
import { sheet } from './ui.js';
import { $ } from './util.js';
import { toBlob } from './img.js';
import { suit } from './papers.js';
export async function openCrop({ blob, title, aspect, out = 1600, crop = {}, bright = 100, hint = '', note = null }) {
  const u = URL.createObjectURL(blob), im = new Image(); im.src = u; await im.decode(); const A = aspect || im.width / im.height;
  return new Promise(res => {
    let result = null, own = note?.fade, fit_ = null, tick = 0, z = crop.z || 1, cx = crop.x ?? .5, cy = crop.y ?? .5, br = bright;
    const s = sheet({ title, cls: 'crop', body: `<div class="stage"><div class="frame" style="aspect-ratio:${A}"></div></div><p class="hint">${hint || 'Drag to move. Pinch, scroll or use the slider to zoom.'}</p><label class="sl">Zoom<input type="range" id="cz" min="1" max="5" step="0.01"></label><label class="sl">Brightness<input type="range" id="cb" min="40" max="150" step="1"></label>${note ? '<label class="sl">Fade, so your writing stays easy to read<input type="range" id="cf" min="0" max="95" step="1"></label>' : ''}`, foot: '<button class="btn ghost r">Reset</button><button class="btn ghost c">Cancel</button><button class="btn p">Use this picture</button>', onClose: () => { URL.revokeObjectURL(u); removeEventListener('resize', fit); res(result); } });
    const st = $('.stage', s.el), fr = $('.frame', s.el), zi = $('#cz', s.el), bi = $('#cb', s.el); im.className = 'ci'; im.draggable = false; im.alt = ''; fr.append(im);
    const small = document.createElement('canvas'); small.width = small.height = 90; const veil = document.createElement('div'); if (note) { veil.className = 'veil'; veil.innerHTML = '<b>Your title</b><p>Your writing will look like this.</p><p class="vt"><i></i>Milk</p><p class="vt"><i></i>Eggs</p>'; fr.append(veil); $('#cf', s.el).oninput = e => { own = +e.target.value; tone(); }; }
    const cut = (c, g) => { const sw = g.W / g.w * im.naturalWidth, sh = g.H / g.h * im.naturalHeight, x = c.getContext('2d', { willReadFrequently: c === small }); x.imageSmoothingQuality = 'high'; x.filter = `brightness(${br}%)`; x.drawImage(im, cx * im.naturalWidth - sw / 2, cy * im.naturalHeight - sh / 2, sw, sh, 0, 0, c.width, c.height); return x; };
    function tone() { if (!note || tick) return; tick = requestAnimationFrame(() => { tick = 0; if (!fr.isConnected || !fr.clientWidth) return; const x = cut(small, geo()); fit_ = suit(x.getImageData(0, 0, 90, 90).data, own); veil.style.color = fit_.ink; veil.style.background = `color-mix(in srgb,${fit_.bg} ${fit_.fade}%,transparent)`; $('#cf', s.el).value = fit_.fade; }); }
    function fit() { const W = st.clientWidth, H = st.clientHeight, w = Math.min(W, H * A); fr.style.width = w + 'px'; fr.style.height = w / A + 'px'; draw(); }
    function geo() { const W = fr.clientWidth, H = fr.clientHeight, k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * z; return { W, H, w: im.naturalWidth * k, h: im.naturalHeight * k }; }
    function draw() {
      const { W, H, w, h } = geo(); cx = Math.min(1 - W / w / 2, Math.max(W / w / 2, cx)); cy = Math.min(1 - H / h / 2, Math.max(H / h / 2, cy));
      im.style.width = w + 'px'; im.style.height = h + 'px'; im.style.transform = `translate(${W / 2 - cx * w}px,${H / 2 - cy * h}px)`; im.style.filter = `brightness(${br}%)`; zi.value = z; bi.value = br; tone(); return { W, H, w, h };
    }
    const pts = new Map(); let d0 = 0, z0 = 1;
    fr.onpointerdown = e => { fr.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = z; } };
    fr.onpointermove = e => { const p = pts.get(e.pointerId); if (!p) return; const g = draw(); if (pts.size === 1) { cx -= (e.clientX - p[0]) / g.w; cy -= (e.clientY - p[1]) / g.h; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; z = Math.min(5, Math.max(1, z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / d0)); } draw(); };
    fr.onpointerup = fr.onpointercancel = e => pts.delete(e.pointerId); fr.addEventListener('wheel', e => { e.preventDefault(); z = Math.min(5, Math.max(1, z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); draw(); }, { passive: false });
    zi.oninput = () => { z = +zi.value; draw(); }; bi.oninput = () => { br = +bi.value; draw(); };
    $('.r', s.foot).onclick = () => { z = 1; cx = cy = .5; br = 100; own = undefined; draw(); }; $('.c', s.foot).onclick = s.close;
    $('.p', s.foot).onclick = async () => {
      const g = draw(), c = document.createElement('canvas'); c.width = Math.round(A >= 1 ? out : out * A); c.height = Math.round(c.width / A); cut(c, g); const t = note ? suit(cut(small, g).getImageData(0, 0, 90, 90).data, own) : {};
      result = { blob: await toBlob(c, .8), w: c.width, h: c.height, crop: { z, x: cx, y: cy }, bright: br, ...t }; s.close();
    };
    addEventListener('resize', fit); requestAnimationFrame(fit);
  });
}
