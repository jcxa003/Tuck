// One stack for pages, panels and sheets, mirrored to browser history,
// so the phone's Back button always undoes exactly the last thing opened.
const sid = Math.random().toString(36).slice(2);
export const stack = [{ kind: 'root' }];
let waiters = [], busy = Promise.resolve(), pending = 0;
const popTop = () => { const e = stack.pop(); try { e.onPop?.(); } catch (x) { console.error(x); } };

export async function start() {
  const st = history.state;
  if (st && st.i > 0) await new Promise(r => { const t = setTimeout(r, 400); addEventListener('popstate', () => { clearTimeout(t); r(); }, { once: true }); history.go(-st.i); });
  history.replaceState({ sid, i: 0 }, '', location.pathname);
  addEventListener('popstate', e => {
    const st = e.state;
    if (!st || st.sid !== sid) { while (stack.length > 1) popTop(); history.replaceState({ sid, i: 0 }, '', location.pathname); }
    else if (st.i > stack.length - 1) history.go(stack.length - 1 - st.i);
    else while (stack.length - 1 > st.i) popTop();
    const w = waiters; waiters = []; w.forEach(f => f());
  });
}
export function push(entry) { stack.push(entry); history.pushState({ sid, i: stack.length - 1 }, ''); return entry; }
export const top = () => stack[stack.length - 1];
export function back(n = 1) {
  n = Math.min(n, stack.length - 1); if (n < 1) return Promise.resolve();
  pending++; busy = busy.then(() => new Promise(r => { n = Math.min(n, stack.length - 1); if (n < 1) return r(); const t = setTimeout(r, 600); waiters.push(() => { clearTimeout(t); r(); }); history.go(-n); })).finally(() => { pending--; });
  return busy;
}
// Close this entry (and anything above it)
export const close = entry => { const i = stack.indexOf(entry); return i < 1 ? Promise.resolve() : back(stack.length - i); };
export const settled = () => busy;
