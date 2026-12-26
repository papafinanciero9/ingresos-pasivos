'use strict';
/* ============================================================
   ui.js · piezas comunes: preferencias, paneles, avisos, cifras animadas
   ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* Preferencias de este dispositivo (tema, estilo de widget) */
const prefs = (() => {
  let p = {}; try { p = JSON.parse(localStorage.getItem('divcal.prefs')) || {}; } catch (e) {}
  return { get: (k, d) => p[k] ?? d, set(k, v) { p[k] = v; try { localStorage.setItem('divcal.prefs', JSON.stringify(p)); } catch (e) {} } };
})();
const applyMode = () => { document.documentElement.dataset.mode = prefs.get('mode', 'auto'); };

/* ---------- avisos con deshacer ---------- */
let toastT;
function toast(msg, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Deshacer</button>' : ''}`;
  if (undo) $('button', t).onclick = () => { t.classList.remove('on'); undo(); };
  /* un <dialog> abierto tapa todo lo que está fuera: el aviso se muda dentro */
  (sheets.at(-1)?.el || document.body).append(t);
  requestAnimationFrame(() => t.classList.add('on'));
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), undo ? 7000 : 2800);
}

/* ---------- panel inferior ---------- */
const sheets = [];
function openSheet({ title, body, mount, live }) {
  const el = document.createElement('dialog');
  el.innerHTML = `<div class="grab"></div><div class="sh"><h2></h2><button class="ib" data-close aria-label="Cerrar">${icon('x')}</button></div><div class="sb"></div>`;
  const sh = {
    el,
    fill() { const b = body(); if (b == null) { sh.close(); return; } $('.sh h2', el).textContent = typeof title === 'function' ? title() : title; $('.sb', el).innerHTML = b; mount && mount(el, sh); },
    refresh() { if (live) sh.fill(); },
    close() {
      const i = sheets.indexOf(sh); if (i < 0) return; sheets.splice(i, 1);
      if (el.contains($('#toast'))) (sheets.at(-1)?.el || document.body).append($('#toast'));
      el.classList.add('bye'); let ok = false;
      const end = () => { if (ok) return; ok = true; el.close(); el.remove(); };
      el.addEventListener('animationend', e => e.target === el && end()); setTimeout(end, 340);
    }
  };
  document.body.append(el); sheets.push(sh); sh.fill();
  if (!el.isConnected || !sheets.includes(sh)) return sh;
  el.showModal(); el.setAttribute('aria-label', $('.sh h2', el).textContent);
  el.addEventListener('cancel', e => { e.preventDefault(); sh.close(); });
  el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) sh.close(); });
  /* arrastrar hacia abajo para cerrar */
  let y0 = null, dy = 0; const g = $('.grab', el);
  g.onpointerdown = e => { y0 = e.clientY; dy = 0; g.setPointerCapture(e.pointerId); el.style.animation = 'none'; };
  g.onpointermove = e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); el.style.transform = `translateY(${dy}px)`; };
  g.onpointerup = g.onpointercancel = () => {
    if (y0 == null) return; y0 = null;
    if (dy > 90) { el.style.transition = 'transform .22s ease-in'; el.style.transform = 'translateY(100%)'; const i = sheets.indexOf(sh); if (i >= 0) sheets.splice(i, 1); if (el.contains($('#toast'))) document.body.append($('#toast')); setTimeout(() => { el.close(); el.remove(); }, 220); }
    else { el.style.transition = 'transform .3s var(--ease)'; el.style.transform = ''; setTimeout(() => { el.style.transition = ''; }, 300); }
  };
  return sh;
}
const closeAll = () => { while (sheets.length) sheets.at(-1).close(); };

/* ---------- cifras que avanzan hasta su valor ---------- */
const shown = {};
function tween(el, id, to) {
  const from = shown[id]; shown[id] = to;
  if (from == null || from === to || calm()) { el.textContent = eur(to); return; }
  const t0 = performance.now(), D = 520;
  const step = t => {
    if (!el.isConnected || shown[id] !== to) return;
    const k = Math.min(1, Math.max(0, (t - t0) / D)), q = 1 - (1 - k) ** 4;
    el.textContent = eur(Math.round(from + (to - from) * q));
    if (k < 1) requestAnimationFrame(step);
  };
  el.textContent = eur(from); requestAnimationFrame(step);
  setTimeout(() => { if (shown[id] === to) el.textContent = eur(to); }, D + 80);
}
