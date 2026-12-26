'use strict';
/* ============================================================
   app.js · arranque, navegación y acciones
   ============================================================ */
const NAV = [['home', 'Calendario', 'calendar-days'], ['sources', 'Fuentes', 'wallet'], ['stats', 'Resumen', 'chart-column'], ['widgets', 'Widgets', 'layout-grid']];
const MODE_IC = { auto: 'sun-moon', light: 'sun', dark: 'moon' }, MODE_TX = { auto: 'automático', light: 'claro', dark: 'oscuro' };

function renderTop() {
  const m = prefs.get('mode', 'auto'), st = store.demo ? 'local' : store.status;
  $('#top').innerHTML = `<h1>Ingresos pasivos</h1><button class="sync ${st}" data-act="settings" aria-label="Estado: ${SYNC[st][0]}"><i></i><span>${store.demo ? 'Demostración' : SYNC[st][0]}</span></button><button class="ib" data-act="mode" aria-label="Aspecto ${MODE_TX[m]}. Cambiar">${icon(MODE_IC[m])}</button><button class="ib" data-act="settings" aria-label="Ajustes">${icon('settings')}</button>`;
}
function renderDock() {
  const b = ([k, l, i]) => `<button data-act="nav" data-k="${k}" ${ui.view === k ? 'aria-current="page"' : ''}>${icon(i)}<span>${l}</span></button>`;
  $('#dock').innerHTML = NAV.slice(0, 2).map(b).join('') + `<button class="plus" data-act="add" aria-label="Añadir fuente de ingresos">${icon('plus')}</button>` + NAV.slice(2).map(b).join('');
}
function render(anim = false) {
  const compact = /^#widget-(s|m|lg)$/.exec(location.hash);
  $('#app').hidden = !!compact && store.loaded; $('#compact').hidden = !compact || !store.loaded;
  if (compact && store.loaded) { $('#compact').innerHTML = widgetHTML(compact[1]) + '<button class="link" data-act="openapp">Abrir la aplicación</button>'; return; }
  renderTop(); renderDock();
  $('#demo').innerHTML = store.demo ? '<span><b>Demostración.</b> Datos ficticios: nada de esto se guarda.</span><button class="btn lil" data-act="demo">Salir</button>' : '';
  $('#dock').hidden = !store.loaded || store.empty;
  if (!store.loaded) { $('#view').innerHTML = '<div class="wait" role="status">Cargando tus datos…</div>'; return; }
  if (store.empty) { renderHello(); return; }
  ({ home: renderHome, sources: renderSources, stats: renderStats, widgets: renderWidgets }[ui.view])(anim);
}
function go(view) { ui.view = view; $('#view').innerHTML = ''; render(true); scrollTo({ top: 0 }); }

const ACT = {
  nav: d => go(d.k),
  add: () => catalogSheet(),
  settings: () => settingsSheet(),
  mode() { const o = ['auto', 'light', 'dark'], n = o[(o.indexOf(prefs.get('mode', 'auto')) + 1) % 3]; prefs.set('mode', n); applyMode(); renderTop(); $('[data-act=mode]').focus(); toast(`Aspecto ${MODE_TX[n]}`); },
  go: d => { const t = addMonths(ui.y, ui.m, +d.n); flipTo(t.y, t.m); },
  today: () => { const c = nowYM(); flipTo(c.y, c.m); $('.mon')?.focus({ preventScroll: true }); },
  months: () => monthSheet(),
  day: d => daySheet(d.d),
  event: d => eventSheet(d.k, d.d),
  source: d => sourceSheet(d.id),
  fold: () => { ui.fold = !ui.fold; renderHome(); $('.fold')?.focus({ preventScroll: true }); },
  confirm: () => { const ks = monthSummary(store.s, ui.y, ui.m, TODAY).got.filter(e => !e.done).map(e => e.key); saveUndo(pl(ks.length, 'cobro confirmado', 'cobros confirmados'), s => ks.forEach(k => { s.done[k] = 1; })); },
  fy: d => { ui.fy += +d.n; render(); $(`[data-act=fy][data-n="${d.n}"]`)?.focus(); },
  filter: d => { ui.filter = d.k; render(true); $(`[data-act=filter][data-k="${d.k}"]`)?.focus(); },
  chart: d => { ui.chart = d.k; ui.bar = d.k === 'year' && ui.fy === nowYM().y ? nowYM().m - 1 : 0; render(true); $(`[data-act=chart][data-k="${d.k}"]`)?.focus(); },
  bar: d => { ui.bar = +d.n; render(); $(`[data-act=bar][data-n="${d.n}"]`)?.focus({ preventScroll: true }); },
  see: d => { ui.y = +d.y; ui.m = +d.m; go('home'); },
  wstyle: d => { prefs.set('wstyle', d.k); render(); $(`[data-act=wstyle][data-k="${d.k}"]`)?.focus(); },
  usew: d => { location.hash = 'widget-' + d.k; },
  openapp: () => { if (location.hash) location.hash = ''; ui.view = 'home'; Object.assign(ui, nowYM()); $('#view').innerHTML = ''; render(true); scrollTo({ top: 0 }); },
  demo: () => { closeAll(); store.setDemo(!store.demo); ui.view = 'home'; Object.assign(ui, nowYM()); $('#view').innerHTML = ''; render(true); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset); });
document.addEventListener('keydown', e => {
  if (ui.view !== 'home' || sheets.length || store.empty || e.metaKey || e.ctrlKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || location.hash) return;
  if (e.key === 'ArrowLeft') ACT.go({ n: -1 }); else if (e.key === 'ArrowRight') ACT.go({ n: 1 });
});
addEventListener('hashchange', () => render(true));

store.on(why => {
  if (why === 'status') { if (!$('#app').hidden) renderTop(); return; }
  render(); [...sheets].forEach(s => s.refresh());
});
/* cambio de día con la página abierta */
const tick = () => { const t = todayISO(); if (t !== TODAY) { const c = nowYM(), here = ui.y === c.y && ui.m === c.m; TODAY = t; if (here) Object.assign(ui, nowYM()); if (!sheets.length) render(); } };
setInterval(tick, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

/* conserva dónde estabas si se publica una versión nueva */
try { const h = window.claude?.hot; h?.snapshot(() => ({ view: ui.view, y: ui.y, m: ui.m, fy: ui.fy })); if (h?.data && NAV.some(n => n[0] === h.data.view)) Object.assign(ui, h.data); } catch (e) {}
applyMode(); render(true); store.connect();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
