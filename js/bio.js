// Fingerprint, face or Windows Hello. The device's passkey produces a secret that unwraps the key to locked notes,
// so the notes stay encrypted until it says yes. The PIN always works too.
import * as store from './store.js';
import { S } from './store.js';
import * as lock from './lock.js';
import { rand, seal, open, importKey, unwrapPin } from './crypto.js';
import { toB64, fromB64 } from './util.js';
const SAY = { type: 'public-key' };
export const isOn = vid => !!S.local.bio && S.local.bio.vid === (vid || lock.vault()?.id);
export const isWeak = () => !!S.local.bio?.weak;
export async function can() { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } }
const secret = c => { const r = c.getClientExtensionResults()?.prf?.results?.first; return r ? new Uint8Array(r) : null; };
// Only one request can wait at a time, so typing the PIN instead must call off the fingerprint one.
let wait = null; export const cancel = () => { wait?.abort(); wait = null; };
const ask = (id, salt) => navigator.credentials.get({ signal: (cancel(), wait = new AbortController()).signal, publicKey: { challenge: rand(32), rpId: location.hostname, allowCredentials: [{ ...SAY, id, transports: ['internal'] }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
const why = e => new Error(e.name === 'NotAllowedError' || e.name === 'AbortError' ? 'That was cancelled or timed out.' : e.name === 'InvalidStateError' ? 'This device already has a saved passkey for Tuck. Remove it in your passkey settings, then try again.' : 'This device could not set it up. ' + (e.message || ''));
// Returns true, or a function to accept the weaker method when the device can't supply a secret.
export async function enable(pin) {
  const v = lock.vault(); let raw; try { raw = await unwrapPin(v, pin); } catch { throw new Error('That PIN isn’t right.'); }
  const salt = rand(32); let c, s;
  try {
    c = await navigator.credentials.create({ publicKey: { challenge: rand(32), rp: { name: 'Tuck', id: location.hostname }, user: { id: rand(16), name: 'Tuck locked notes', displayName: 'Tuck locked notes' }, pubKeyCredParams: [{ ...SAY, alg: -7 }, { ...SAY, alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
    s = secret(c); if (!s && c.getClientExtensionResults()?.prf?.enabled !== false) s = secret(await ask(c.rawId, salt));
  } catch (e) { throw why(e); }
  const base = { id: toB64(c.rawId), salt: toB64(salt), vid: v.id }, save = async x => { await store.put('kv', x, 'bio'); await store.setLocal({ bio: { vid: v.id, weak: !x.w } }); lock.accept(v.id, await importKey(raw)); return true; };
  if (s) return save({ ...base, w: toB64(await seal(await importKey(s), raw)) });
  return async () => save({ ...base, key: await importKey(raw) });
}
export async function unlock(vid) {
  const b = await store.get('kv', 'bio'); if (!b || b.vid !== (vid || lock.vault()?.id)) return false; let c; try { c = await ask(fromB64(b.id), fromB64(b.salt)); } catch (e) { throw why(e); }
  if (b.key) { lock.accept(b.vid, b.key); return true; } const s = secret(c); if (!s) throw new Error('This device didn’t return its key. Use your PIN.');
  try { lock.accept(b.vid, await importKey(await open(await importKey(s), fromB64(b.w)))); return true; } catch { throw new Error('That didn’t match. Use your PIN.'); }
}
export async function disable() { await store.del('kv', 'bio'); await store.setLocal({ bio: null }); }
