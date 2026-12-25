import { toB64, fromB64, utf8, fromUtf8 } from './util.js';
const ITER = 600000;
export const rand = n => crypto.getRandomValues(new Uint8Array(n));
export async function derive(secret, salt, iter = ITER) {
  const k = await crypto.subtle.importKey('raw', utf8(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export const importKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
export async function seal(key, data) { const iv = rand(12), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data)); const o = new Uint8Array(12 + ct.length); o.set(iv); o.set(ct, 12); return o; }
export const open = async (key, buf) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.subarray(0, 12) }, key, buf.subarray(12)));
export const sealText = async (key, s) => toB64(await seal(key, utf8(s)));
export const openText = async (key, s) => fromUtf8(await open(key, fromB64(s)));

// --- vault: one random key locks notes; the PIN and the recovery key each wrap it
export async function newVault(pin) {
  const raw = rand(32), rk = rand(32), id = 'v' + toB64(rand(9)).replace(/[^\w]/g, 'x');
  const v = { id, ...(await wrap(raw, pin)), r: toB64(await seal(await importKey(rk), raw)) };
  return { vault: v, key: await importKey(raw), rk: toB64(rk) };
}
async function wrap(raw, pin) { const salt = rand(16); return { salt: toB64(salt), it: ITER, p: toB64(await seal(await derive(pin, salt), raw)) }; }
export const unwrapPin = async (v, pin) => open(await derive(pin, fromB64(v.salt), v.it), fromB64(v.p));
export async function unlockVault(v, pin) { try { return await importKey(await unwrapPin(v, pin)); } catch { return null; } }
export async function rePin(v, oldPin, pin) { const raw = await unwrapPin(v, oldPin); return { ...v, ...(await wrap(raw, pin)) }; }
export async function recoverVault(v, rk, pin) { const raw = await open(await importKey(fromB64(rk)), fromB64(v.r)); return { vault: { ...v, ...(await wrap(raw, pin)) }, key: await importKey(raw) }; }
