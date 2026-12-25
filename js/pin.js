import * as lock from './lock.js';
import * as sync from './sync.js';
import * as bio from './bio.js';
import { S, setLocal } from './store.js';
import { sheet, toast } from './ui.js';
import { $, esc } from './util.js';
import { icon } from './icons.js';
const f = (id, label) => `<label>${label}<input class="in pin" id="${id}" type="tel" inputmode="numeric" maxlength="8" autocomplete="off" aria-label="${label}"></label>`;
const bad = (s, m) => { const h = $('.msg', s.el); h.textContent = m; h.classList.toggle('bad', !!m); };
const okPin = p => /^\d{4,8}$/.test(p);
export function setPin(change) {
  return new Promise(res => {
    let done = false; const on = sync.isOn();
    const s = sheet({ title: change ? 'Change your PIN' : 'Choose a PIN', cls: 'small', body: `<form class="fm">${change ? f('p0', 'Current PIN') : '<p>One PIN opens all your locked notes. It works on every device you link.</p>'}${f('p1', 'New PIN, 4 to 8 digits')}${f('p2', 'Type it again')}<p class="hint msg" aria-live="polite"></p>${change ? '' : `<p class="note">${on ? 'If you forget it, Tuck can email a reset code to your own Gmail.' : '<b>Sync is off, so a forgotten PIN can’t be reset yet.</b> Once you set up sync, Tuck can email a reset code to your own Gmail.'}</p>`}<button hidden></button></form>`, foot: `<button class="btn ghost c">Cancel</button><button class="btn p">${change ? 'Change PIN' : 'Set PIN'}</button>`, onClose: () => res(done) });
    const v = i => $('#' + i, s.el)?.value || ''; let busy;
    const go = async e => { e?.preventDefault(); if (busy) return; if (!okPin(v('p1'))) return bad(s, 'Use 4 to 8 digits.'); if (v('p1') !== v('p2')) return bad(s, 'The two PINs don’t match.'); busy = true; if (change) { if (!await lock.changePin(v('p0'), v('p1'))) { busy = false; return bad(s, 'That isn’t your current PIN.'); } toast('PIN changed'); } else await lock.setupPin(v('p1')); done = true; s.close(); };
    $('form', s.el).onsubmit = go; $('.p', s.foot).onclick = go; $('.c', s.foot).onclick = s.close; $('input', s.el).focus();
  });
}
export function askPin(vid) {
  if (lock.isOpen(vid)) { lock.touch(); return Promise.resolve(true); }
  return new Promise(res => {
    let done = false; const s = sheet({ title: 'Enter your PIN', cls: 'small', body: `${bio.isOn(vid) ? `<button class="btn fp">${icon('finger')}Use fingerprint or face</button>` : ''}<form class="fm">${f('p0', 'PIN')}<p class="hint msg" aria-live="polite"></p></form>`, foot: '<button class="btn ghost g">Forgot PIN</button><button class="btn p">Unlock</button>', onClose: () => { bio.cancel(); res(done); } });
    let busy; const i = $('#p0', s.el); const go = async e => { e?.preventDefault(); if (busy || !i.value) return; busy = true; bad(s, ''); const r = await lock.unlock(i.value, vid); busy = false; if (r.ok) { done = true; await s.close(); offerBio(); return; } i.value = ''; i.focus(); bad(s, r.wrong && !r.wait ? 'That PIN isn’t right. Try again.' : `Too many tries. Wait ${r.wait} seconds.`); };
    $('form', s.el).onsubmit = go; $('.p', s.foot).onclick = go; $('.g', s.foot).onclick = async () => { await s.close(); forgot(vid || lock.vault().id); };
    if (bio.isOn(vid)) { const b = $('.fp', s.el), scan = async () => { b.disabled = true; bad(s, ''); try { if (await bio.unlock(vid)) { done = true; s.close(); } } catch (e) { bad(s, e.message + ' You can use your PIN.'); if (s.el.isConnected) i.focus(); } b.disabled = false; }; b.onclick = scan; scan(); } else i.focus();
  });
}
const E = { norecovery: 'The reset key for this PIN hasn’t reached your Google account yet. Sync once on the device where you set the PIN, then try again.', wait: 'A code was sent less than a minute ago. Check your email, including spam.', expired: 'That code has expired. Go back and send a new one.', wrong: 'That code isn’t right. Check the email and try again.' };
export function forgot(vid) {
  if (!sync.isOn()) { sheet({ title: 'Set up sync first', cls: 'small', body: '<p>A PIN reset code is emailed by your own Google script, so sync has to be on. Open Settings and set up sync, then choose Forgot PIN again.</p><p>If you remember the PIN later, it will still work.</p>' }); return; }
  const s = sheet({ title: 'Reset your PIN', cls: 'small', body: '<p>Your Google script will email a 6-digit code to your own Gmail. Enter it here to choose a new PIN. Your locked notes stay as they are.</p><p class="hint msg" aria-live="polite"></p>', foot: '<button class="btn ghost c">Cancel</button><button class="btn p">Email me a code</button>' });
  $('.c', s.foot).onclick = s.close; const b = $('.p', s.foot);
  b.onclick = async () => {
    b.disabled = true; bad(s, ''); let r; try { await sync.syncNow(); r = await sync.call('pin.mail', { vid }); } catch (e) { b.disabled = false; return bad(s, e.message); } b.disabled = false; if (r.error && r.error !== 'wait') return bad(s, E[r.error] || 'That did not work. Try again.');
    s.body.innerHTML = `<form class="fm"><p>${r.to ? `Code sent to ${esc(r.to)}.` : E.wait} It works for 10 minutes.</p><label>Code from the email<input class="in" id="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code"></label>${f('p1', 'New PIN, 4 to 8 digits')}${f('p2', 'Type it again')}<p class="hint msg" aria-live="polite"></p><button hidden></button></form>`; b.textContent = 'Set new PIN'; $('#code', s.el).focus();
    let rk; const go = async e => { e?.preventDefault(); const v = i => $('#' + i, s.el).value.trim(); if (!rk && !/^\d{6}$/.test(v('code'))) return bad(s, 'The code has 6 digits.'); if (!okPin(v('p1'))) return bad(s, 'Use 4 to 8 digits for the PIN.'); if (v('p1') !== v('p2')) return bad(s, 'The two PINs don’t match.'); b.disabled = true; try { if (!rk) { const g = await sync.call('pin.get', { vid, code: v('code') }); if (!g.ok) return bad(s, E[g.error] || 'That did not work.'); rk = g.rk; } await lock.recover(vid, rk, v('p1')); await s.close(); toast('New PIN set. Your locked notes are unlocked for now.'); } catch (x) { bad(s, x.message); } finally { b.disabled = false; } };
    $('form', s.el).onsubmit = go; b.onclick = go;
  };
}
// After a PIN unlock, mention the fingerprint once.
async function offerBio() { if (S.local.bioHint || bio.isOn() || !await bio.can()) return; setLocal({ bioHint: true }); toast('Use your fingerprint next time?', () => setBio(), 'Turn on'); }
export function setBio() {
  return new Promise(res => {
    let done = false; const s = sheet({ title: 'Unlock with fingerprint', cls: 'small', body: `<p>Your fingerprint, face or Windows Hello can open locked notes on <b>this device</b>. Your PIN keeps working as well.</p><p>Enter your PIN once to connect them. Your device will then ask you to save a passkey for Tuck, and may ask for your fingerprint twice.</p><form class="fm">${f('p0', 'Your PIN')}<p class="hint msg" aria-live="polite"></p><button hidden></button></form>`, foot: '<button class="btn ghost c">Cancel</button><button class="btn p">Continue</button>', onClose: () => res(done) });
    const b = $('.p', s.foot), ok = () => { done = true; s.close(); toast('Done. Locked notes now open with your fingerprint on this device.'); };
    const go = async e => {
      e?.preventDefault(); if (b.disabled) return; b.disabled = true; bad(s, '');
      try { const r = await bio.enable($('#p0', s.el).value); if (r === true) return ok();
        s.body.innerHTML = '<p><b>This device can recognise you, but can’t tie your fingerprint to the encryption.</b></p><p>You can still use it. The key to your locked notes would then be stored on this device, so someone technical who can already sign in to this device could get past the fingerprint. In Drive and on your other devices, locked notes stay just as safe.</p><p class="hint">On Windows, installing the latest Windows 11 and Chrome updates may fix this.</p><p class="hint msg"></p>'; b.textContent = 'Use it anyway'; $('.c', s.foot).textContent = 'Keep using PIN'; b.onclick = async () => { await r(); ok(); };
      } catch (x) { bad(s, x.message); } finally { b.disabled = false; }
    };
    $('form', s.el).onsubmit = go; b.onclick = go; $('.c', s.foot).onclick = s.close; $('#p0', s.el).focus();
  });
}
