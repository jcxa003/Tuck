// Crop, zoom and brightness, confirmed before anything is saved.
import { sheet } from './ui.js';
import { $ } from './util.js';
import { toBlob } from './img.js';
export async function openCrop({ blob, title, aspect, out = 1600, crop = {}, bright = 100, hint = '' }) {
  const u = URL.createObjectURL(blob), im = new Image(); im.src = u; await im.decode(); const A = aspect || im.width / im.height;
  return new Promise(res => {
    let result = null, z = crop.z || 1, cx = crop.x ?? .5, cy = crop.y ?? .5, br = bright;
    const s = sheet({ title, cls: 'crop', body: `<div class="stage"><div class="frame" style="aspect-ratio:${A}"></div></div><p class="hint">${hint || 'Drag to move. Pinch, scroll or use the slider to zoom.'}</p><label class="sl">Zoom<input type="range" id="cz" min="1" max="5" step="0.01"></label><label class="sl">Brightness<input type="range" id="cb" min="40" max="150" step="1"></label>`, foot: '<button class="btn ghost r">Reset</button><button class="btn ghost c">Cancel</button><button class="btn p">Use this picture</button>', onClose: () => { URL.revokeObjectURL(u); removeEventListener('resize', fit); res(result); } });
    const st = $('.stage', s.el), fr = $('.frame', s.el), zi = $('#cz', s.el), bi = $('#cb', s.el); im.className = 'ci'; im.draggable = false; im.alt = ''; fr.append(im);
    function fit() { const W = st.clientWidth, H = st.clientHeight, w = Math.min(W, H * A); fr.style.width = w + 'px'; fr.style.height = w / A + 'px'; draw(); }
    function draw() {
      const W = fr.clientWidth, H = fr.clientHeight, k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * z, w = im.naturalWidth * k, h = im.naturalHeight * k; cx = Math.min(1 - W / w / 2, Math.max(W / w / 2, cx)); cy = Math.min(1 - H / h / 2, Math.max(H / h / 2, cy));
      im.style.width = w + 'px'; im.style.height = h + 'px'; im.style.transform = `translate(${W / 2 - cx * w}px,${H / 2 - cy * h}px)`; im.style.filter = `brightness(${br}%)`; zi.value = z; bi.value = br; return { W, H, w, h };
    }
    const pts = new Map(); let d0 = 0, z0 = 1;
    fr.onpointerdown = e => { fr.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = z; } };
    fr.onpointermove = e => { const p = pts.get(e.pointerId); if (!p) return; const g = draw(); if (pts.size === 1) { cx -= (e.clientX - p[0]) / g.w; cy -= (e.clientY - p[1]) / g.h; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; z = Math.min(5, Math.max(1, z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / d0)); } draw(); };
    fr.onpointerup = fr.onpointercancel = e => pts.delete(e.pointerId); fr.addEventListener('wheel', e => { e.preventDefault(); z = Math.min(5, Math.max(1, z * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); draw(); }, { passive: false });
    zi.oninput = () => { z = +zi.value; draw(); }; bi.oninput = () => { br = +bi.value; draw(); };
    $('.r', s.foot).onclick = () => { z = 1; cx = cy = .5; br = 100; draw(); }; $('.c', s.foot).onclick = s.close;
    $('.p', s.foot).onclick = async () => {
      const g = draw(), c = document.createElement('canvas'), sw = g.W / g.w * im.naturalWidth, sh = g.H / g.h * im.naturalHeight; c.width = Math.round(A >= 1 ? out : out * A); c.height = Math.round(c.width / A); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.filter = `brightness(${br}%)`;
      x.drawImage(im, cx * im.naturalWidth - sw / 2, cy * im.naturalHeight - sh / 2, sw, sh, 0, 0, c.width, c.height); result = { blob: await toBlob(c, .8), w: c.width, h: c.height, crop: { z, x: cx, y: cy }, bright: br }; s.close();
    };
    addEventListener('resize', fit); requestAnimationFrame(fit);
  });
}
