'use strict';
/* ============================================================
   store.js · estado, guardado local y sincronización con la cuenta
   Cada cambio es una función sobre el estado. Si llegan datos nuevos de otro
   dispositivo, los cambios aún sin guardar se vuelven a aplicar encima.
   ============================================================ */
const store = (() => {
  const KEY = 'divcal.v4';
  let S = null, demo = null, listeners = [], sdoc = null, ready = false, queue = [], timer = null, writing = false, status = 'local', loaded = false, retry = 0;

  try { const raw = localStorage.getItem(KEY); if (raw) { const o = JSON.parse(raw); if (o && Array.isArray(o.assets) && o.updated) { S = normalize(o); loaded = true; } } } catch (e) {}
  S = S || emptyState();

  const emit = why => listeners.forEach(f => f(why));
  const cache = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); setStatus('local'); } catch (e) { setStatus('err'); } };
  const setStatus = s => { if (s !== status) { status = s; emit('status'); } };
  const payload = () => { const { updated, ...rest } = S; return { json: JSON.stringify(rest), updated }; };

  function change(fn) {
    if (demo) { fn(demo); emit('data'); return; }
    fn(S);
    S.updated = Math.max(Date.now(), (S.updated || 0) + 1);
    cache();
    if (hosted) { queue.push(fn); schedule(); }
    emit('data');
    try { navigator.storage?.persist?.(); } catch (e) {}
  }
  /* otra pestaña con la app abierta */
  addEventListener('storage', e => { if (e.key !== KEY || !e.newValue) return; try { const o = JSON.parse(e.newValue); if (o && o.updated > (S.updated || 0)) { S = normalize(o); emit('data'); } } catch (x) {} });
  function schedule(ms = 600) { if (!ready) { setStatus('wait'); return; } setStatus('wait'); clearTimeout(timer); timer = setTimeout(push, ms); }
  async function push() {
    if (writing || !ready || !queue.length) return;
    writing = true;
    const n = queue.length;
    try { await sdoc.set(payload()); queue.splice(0, n); retry = 0; setStatus(queue.length ? 'wait' : 'ok'); }
    catch (e) { setStatus('err'); retry = Math.min(retry + 1, 6); }
    writing = false;
    if (queue.length) schedule(retry ? 2000 * 2 ** retry : 600);
  }
  function receive(d) {
    if (d.updated === S.updated) { if (!queue.length) setStatus('ok'); return; }
    let o; try { o = JSON.parse(d.json); } catch (e) { setStatus('err'); return; }
    if (queue.length && d.updated < S.updated && writing) return;   // eco de una escritura anterior
    S = normalize({ ...o, updated: d.updated });
    if (queue.length) { for (const f of queue) { try { f(S); } catch (e) {} } S.updated = Math.max(Date.now(), d.updated + 1); schedule(); }
    else setStatus('ok');
    cache(); emit('data');
  }

  const hosted = typeof window.claude !== 'undefined' && !!window.claude.use;
  async function connect() {
    if (!hosted) { loaded = true; emit('data'); return; }
    setStatus('wait');
    const slow = setTimeout(() => { if (!ready) { loaded = true; setStatus('err'); emit('data'); } }, 12000);
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      const id = user && await user.id();
      if (!db || !id) throw new Error('sin cuenta');
      sdoc = db.collection('data/users/' + id).doc('state');
      sdoc.onSnapshot(snap => {
        const fresh = !(snap.metadata && snap.metadata.fromCache);
        if (!snap.exists && !fresh) return;
        clearTimeout(slow);
        const first = !ready; ready = true; loaded = true;
        if (snap.exists) receive(snap.data());
        else if (S.assets.length || S.banks.length) { if (!queue.length) queue.push(() => {}); if (!S.updated) S.updated = Date.now(); }
        else if (!queue.length) setStatus('ok');
        if (queue.length) schedule();
        if (first) emit('data');
      }, () => { clearTimeout(slow); loaded = true; setStatus('err'); emit('data'); });
    } catch (e) { clearTimeout(slow); loaded = true; setStatus('local'); emit('data'); }
  }
  addEventListener('online', () => { if (queue.length) schedule(100); });

  return {
    get s() { return demo || S; },
    get demo() { return !!demo; },
    get status() { return status; },
    get loaded() { return loaded; },
    get empty() { return !demo && !S.assets.length && !S.banks.length; },
    on: f => listeners.push(f),
    change, connect,
    setDemo(on) { demo = on ? demoState(todayISO()) : null; emit('data'); },
    replace(o) { const c = JSON.stringify(o); change(s => { const n = normalize(JSON.parse(c)); for (const k of ['assets', 'banks', 'settings', 'done', 'real']) s[k] = n[k]; }); }
  };
})();
