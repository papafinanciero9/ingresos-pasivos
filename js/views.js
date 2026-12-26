'use strict';
/* ============================================================
   views.js · Inicio, Fuentes, Estadísticas y Widgets
   ============================================================ */
let TODAY = todayISO();
const nowYM = () => { const t = parseISO(TODAY); return { y: t.getFullYear(), m: t.getMonth() + 1 }; };
const ui = { view: 'home', ...nowYM(), fold: false, ended: false, fy: nowYM().y, filter: 'all', chart: 'next', bar: 0 };
const TYPE = { pay: 'Dividendos', bank: 'Promociones', int: 'Intereses' };
const findSrc = id => store.s.assets.find(a => a.id === id) || store.s.banks.find(b => b.id === id);
const isAsset = s => s && 'perShare' in s;
const typeOf = s => isAsset(s) ? 'pay' : s.kind === 'interest' ? 'int' : 'bank';
const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const yearTag = y => y === nowYM().y ? '' : ` de ${y}`;
const monthsLeft = () => `${MES[ui.m - 1]}${yearTag(ui.y)}`;

/* ---------- Inicio ---------- */
function heroHTML(s) {
  const h = s.when === 'now' ? 'Queda por cobrar este mes' : s.when === 'future' ? `A cobrar en ${monthsLeft()}` : `Cobros de ${monthsLeft()}`;
  const sub = s.when === 'now' ? `${pl(s.pending.length, 'cobro pendiente', 'cobros pendientes')} · ${eur(s.total)} en total` : s.when === 'future' ? pl(s.evs.length, 'cobro previsto', 'cobros previstos') : pl(s.evs.length, 'cobro', 'cobros');
  const ty = Object.keys(TYPE).filter(k => s.types[k] > 0), nx = addMonths(ui.y, ui.m, 1);
  return `<h2>${h}</h2><div class="big n" id="big"></div><p class="sub">${sub}</p>
    ${ty.length ? `<div class="mix" aria-hidden="true">${ty.map(k => `<i class="c-${k}" style="flex-grow:${s.types[k]}"></i>`).join('')}</div>
    <div class="keys">${ty.map(k => `<span><i class="c-${k}"></i>${k === 'bank' ? 'Promos' : TYPE[k]} <b class="n">${eur(s.types[k])}</b></span>`).join('')}</div>` : ''}
    <button class="nextm" data-act="go" data-n="1"><span>${cap(MES[nx.m - 1])}${nx.y !== ui.y ? ' de ' + nx.y : ''}</span><b class="n">${eur(sum(eventsForMonth(store.s, nx.y, nx.m)))}</b>${icon('chevron-right')}</button>`;
}
function pageHTML(s, anim) {
  const { y, m } = ui, first = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = dim(y, m), c = nowYM(), by = {};
  s.evs.forEach(e => (by[e.date] ??= []).push(e));
  let cells = '', i = 0;
  for (let k = 0; k < first; k++) cells += '<div class="d" aria-hidden="true"></div>';
  for (let d = 1; d <= n; d++) {
    const ds = iso(y, m, d), L = by[ds], cls = `${ds < TODAY ? 'past' : ds === TODAY ? 'now' : ''}`;
    if (!L) { cells += `<div class="d ${cls}"${ds === TODAY ? ' aria-current="date"' : ''}><b class="n">${d}</b></div>`; continue; }
    /* una marca repetida el mismo día ocupa un solo icono */
    const seen = new Set(), srcs = L.map(e => findSrc(e.src)).filter(x => { const k = srcBrand(x)?.id || x.id; return !seen.has(k) && seen.add(k); });
    const max = srcs.length > 3 ? 2 : 3, show = srcs.slice(0, max), rest = srcs.length - show.length, k = srcs.length === 1 ? '' : srcs.length === 2 ? 'k2' : 'k3';
    cells += `<button class="d has ${k} ${cls}" data-act="day" data-d="${ds}" aria-label="${esc(`${dayText(ds)}: ${L.map(e => e.name).join(', ')}. ${eur(sum(L))}`)}"${ds === TODAY ? ' aria-current="date"' : ''}><b class="n">${d}</b><span class="ics${anim ? ' drop' : ''}" style="--i:${i++}">${show.map(x => tile(x)).join('')}${rest ? `<span class="more">+${rest}</span>` : ''}</span><small class="n">${eur0(sum(L))}</small></button>`;
  }
  const tail = (7 - (first + n) % 7) % 7;
  for (let k = 0; k < tail; k++) cells += '<div class="d" aria-hidden="true"></div>';
  return `<div class="band"><button class="mon" data-act="months" aria-label="${cap(MES[m - 1])} de ${y}. Elegir mes">${cap(MES[m - 1])}<span class="n">${y}</span></button>
    ${y !== c.y || m !== c.m ? '<button class="hoy" data-act="today">Hoy</button>' : ''}
    <button class="ib" data-act="go" data-n="-1" aria-label="Mes anterior">${icon('chevron-left')}</button><button class="ib" data-act="go" data-n="1" aria-label="Mes siguiente">${icon('chevron-right')}</button></div>
    <div class="dow" aria-hidden="true">${[...'LMXJVSD'].map(d => `<span>${d}</span>`).join('')}</div><div class="days">${cells}</div>`;
}
function eventRow(e, i = 0) {
  const src = findSrc(e.src), d = daysBetween(TODAY, e.date), got = received(e, TODAY);
  const when = got ? `${e.done ? `<i class="ck">${icon('check')}</i>` : ''}${dayText(e.date)}` : `<span class="${d < 2 ? 'soon' : ''}">${relText(e.date, TODAY)}</span> · ${dayText(e.date)}`;
  return `<li style="--i:${Math.min(i, 12)}"><button class="row" data-act="event" data-k="${esc(e.key)}" data-d="${e.date}">${tile(src)}<span class="t"><b>${esc(e.name)}</b><small>${when}${e.label ? ' · ' + esc(e.label) : ''}</small></span><span class="a n"><b>${eur(e.cents)}</b>${e.est && !e.real ? '<small>estimado</small>' : ''}</span></button></li>`;
}
function listHTML(s, anim) {
  const c = anim ? ' in' : '';
  if (s.when !== 'now') return `<h2 class="sec">${s.when === 'future' ? 'Cobros previstos' : 'Cobros del mes'}</h2>${s.evs.length ? confirmBar(s) + `<ul class="rows${c}">${s.evs.map(eventRow).join('')}</ul>` : `<div class="done">${icon('calendar-days')}<b>Sin cobros este mes</b></div>`}`;
  let h = `<h2 class="sec">Próximos cobros</h2>`;
  if (s.pending.length) h += `<ul class="rows${c}">${s.pending.map(eventRow).join('')}</ul>`;
  else { const n = upcoming(store.s, TODAY, 1); h += `<div class="done">${icon('circle-check')}<b>Todo cobrado este mes</b>${n.length ? 'Lo siguiente que llega:' : 'No hay más cobros previstos.'}</div>${n.length ? `<ul class="rows">${eventRow(n[0])}</ul>` : ''}`; }
  if (s.got.length) h += `<button class="fold" data-act="fold" aria-expanded="${ui.fold}"><span>Ya cobrado</span><span class="n">${eur(sum(s.got))}</span>${icon('chevron-down')}</button>${ui.fold ? confirmBar(s) + `<ul class="rows in">${s.got.map(eventRow).join('')}</ul>` : ''}`;
  return h;
}
function confirmBar(s) {
  const n = s.got.filter(e => !e.done).length;
  return n ? `<div class="conf"><span>${pl(n, 'cobro pasado sin confirmar', 'cobros pasados sin confirmar')}</span><button class="btn lil" data-act="confirm">Confirmar ${n === 1 ? '' : 'todos'}</button></div>` : '';
}
function renderHome(anim) {
  const s = monthSummary(store.s, ui.y, ui.m, TODAY), v = $('#view');
  if (!$('.home', v)) { v.innerHTML = '<div class="home"><section class="hero"></section><section class="calwrap"><div class="cal" id="cal"><div class="under"></div><div class="pages"><div class="page"></div></div><div class="wire"></div></div></section><section class="lists"></section></div>'; bindSwipe($('#cal')); }
  $('.hero', v).innerHTML = heroHTML(s); tween($('#big'), 'big', s.when === 'now' ? s.left : s.total);
  $('.page:not(.ghost)', v).innerHTML = pageHTML(s, anim);
  $('.lists', v).innerHTML = listHTML(s, anim);
}

/* Paso de hoja: hacia delante la hoja se levanta por la espiral; hacia atrás, cae */
function flipTo(y, m) {
  const dir = Math.sign(y * 12 + m - (ui.y * 12 + ui.m)); if (!dir) return;
  if (y < 2000 || y > 2100) return;
  const had = document.activeElement?.closest?.('.band') && document.activeElement.dataset;
  const pages = $('.pages'), page = pages && $('.page:not(.ghost)', pages);
  $$('.ghost', pages || document).forEach(g => g.remove()); page?.getAnimations().forEach(a => a.cancel());
  const ghost = page && !calm() ? page.cloneNode(true) : null;
  ui.y = y; ui.m = m; ui.fold = false; renderHome(!ghost || dir > 0);
  if (had?.act) $(`.band [data-act="${had.act}"]${had.n ? `[data-n="${had.n}"]` : ''}`)?.focus({ preventScroll: true });
  if (!ghost) return;
  ghost.classList.add('ghost'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
  const sh = document.createElement('div'); sh.className = 'shade';
  const o = { duration: 460, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' };
  if (dir > 0) {
    pages.append(ghost); ghost.append(sh);
    sh.animate([{ opacity: 0 }, { opacity: .28 }], o);
    ghost.animate([{ transform: 'rotateX(0)', opacity: 1 }, { transform: 'rotateX(78deg)', opacity: 1, offset: .82 }, { transform: 'rotateX(96deg)', opacity: 0 }], o).onfinish = () => ghost.remove();
  } else {
    /* la hoja nueva cae sobre la antigua */
    const fresh = page.cloneNode(true); fresh.classList.add('ghost'); fresh.inert = true; fresh.setAttribute('aria-hidden', 'true');
    page.style.visibility = 'hidden'; ghost.style.zIndex = 1; pages.append(ghost, fresh); fresh.append(sh);
    sh.animate([{ opacity: .28 }, { opacity: 0 }], o);
    const done = () => { page.style.visibility = ''; fresh.remove(); ghost.remove(); };
    const an = fresh.animate([{ transform: 'rotateX(96deg)', opacity: 0 }, { transform: 'rotateX(78deg)', opacity: 1, offset: .18 }, { transform: 'rotateX(0)', opacity: 1 }], o);
    an.onfinish = done; an.oncancel = done; setTimeout(done, 600);
  }
}
function bindSwipe(el) {
  let x0 = null, y0, dx = 0, moved = false;
  el.addEventListener('pointerdown', e => { if (e.button) return; x0 = e.clientX; y0 = e.clientY; dx = 0; moved = false; });
  el.addEventListener('pointermove', e => {
    if (x0 == null) return; dx = e.clientX - x0;
    if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(e.clientY - y0)) { moved = true; $('.page:not(.ghost)', el).style.transform = `rotateX(${Math.min(10, Math.max(0, -dx / 14))}deg) translateX(${dx / 22}px)`; }
  });
  const end = () => { if (x0 == null) return; x0 = null; const p = $('.page:not(.ghost)', el); p.style.transform = ''; if (moved && Math.abs(dx) > 46) { const t = addMonths(ui.y, ui.m, dx < 0 ? 1 : -1); flipTo(t.y, t.m); } };
  addEventListener('pointerup', end); el.addEventListener('pointercancel', () => { x0 = null; $('.page:not(.ghost)', el).style.transform = ''; });
  el.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
}

/* ---------- Fuentes ---------- */
const yearNav = () => `<div class="ynav"><button class="ib" data-act="fy" data-n="-1" aria-label="Año anterior">${icon('chevron-left')}</button><b class="n">${ui.fy}</b><button class="ib" data-act="fy" data-n="1" aria-label="Año siguiente">${icon('chevron-right')}</button></div>`;
function freqText(s) {
  if (!isAsset(s) && isOneOff(s)) return `Pago único · ${shortText(s.from)}`;
  const f = freqOf(s.months), d = isAsset(s) ? s.payDay : s.day;
  return `${{ 1: 'Mensual', 3: 'Trimestral', 6: 'Semestral', 12: 'Anual', 0: `${s.months.length} meses al año` }[f]} · día ${d}`;
}
function freqOf(ms) {
  const a = [...ms].sort((x, y) => x - y), step = 12 / a.length;
  return Number.isInteger(step) && [1, 3, 6, 12].includes(step) && a.every((x, i) => !i || x - a[i - 1] === step) ? step : 0;
}
function renderSources(anim) {
  const S = store.s, by = yearBySource(S, ui.fy, TODAY), zero = { got: 0, left: 0, nGot: 0, nLeft: 0 };
  const all = [...S.assets, ...S.banks].filter(s => ui.filter === 'all' || typeOf(s) === ui.filter);
  const T = all.reduce((t, s) => { const o = by[s.id] || zero; t.got += o.got; t.left += o.left; return t; }, { got: 0, left: 0 }), tot = T.got + T.left;
  const row = (s, i) => { const o = by[s.id] || zero, off = s.active === false; return `<li style="--i:${Math.min(i, 12)}"><button class="row${off ? ' off' : ''}" data-act="source" data-id="${esc(s.id)}">${tile(s)}<span class="t"><b>${esc(s.name)}</b><small>${off ? 'En pausa · ' : ''}${esc(freqText(s))}</small></span><span class="a n"><b>${eur(o.got)}</b><small>${o.left ? `faltan ${eur(o.left)}` : o.got ? 'completo' : 'sin cobros'}</small></span></button></li>`; };
  const order = (a, b) => (a.active === false) - (b.active === false) || sumOf(b) - sumOf(a), sumOf = s => (by[s.id]?.got || 0) + (by[s.id]?.left || 0);
  const live = all.filter(s => isAsset(s) || !isEnded(s, TODAY)), ended = all.filter(s => !isAsset(s) && isEnded(s, TODAY));
  const groups = Object.keys(TYPE).map(k => [k, live.filter(s => typeOf(s) === k).sort(order)]).filter(g => g[1].length);
  $('#view').innerHTML = `<div class="vh"><h2>Fuentes</h2>${yearNav()}</div>
    <div class="strip"><div class="figs"><div><span>Cobrado</span><b class="n" id="f1"></b></div><div><span>Falta por cobrar</span><b class="n" id="f2"></b></div><div><span>Total del año</span><b class="n" id="f3"></b></div></div>
    <div class="pbar" role="img" aria-label="Cobrado ${tot ? Math.round(T.got / tot * 100) : 0} %"><i style="width:${tot ? T.got / tot * 100 : 0}%"></i></div>
    <div class="segs">${[['all', 'Todo'], ...Object.entries(TYPE)].map(([k, l]) => `<button data-act="filter" data-k="${k}" aria-pressed="${ui.filter === k}">${l}</button>`).join('')}</div></div>
    <div class="g2" style="margin-top:0">${groups.map(([k, L]) => `<section><h3 class="sec">${{ pay: 'Dividendos', bank: 'Promociones bancarias', int: 'Depósitos e intereses' }[k]}<span class="mu n">${eur(L.reduce((t, s) => t + (by[s.id]?.got || 0), 0))}</span></h3><ul class="rows${anim ? ' in' : ''}">${L.map(row).join('')}</ul></section>`).join('')}
    ${ended.length ? `<section><h3 class="sec">Finalizadas<span class="mu n">${eur(ended.reduce((t, s) => t + (by[s.id]?.got || 0), 0))}</span></h3><ul class="rows">${ended.sort(order).map(row).join('')}</ul></section>` : ''}</div>
    ${all.length ? '' : `<div class="done">${icon('wallet')}<b>Nada por aquí todavía</b>Añade tu primera fuente con el botón +.</div>`}`;
  tween($('#f1'), 'f1', T.got); tween($('#f2'), 'f2', T.left); tween($('#f3'), 'f3', tot);
}

/* ---------- Estadísticas ---------- */
function renderStats(anim) {
  const S = store.s, months = ui.chart === 'next' ? next12(S, TODAY) : ALL_MONTHS.map(m => ({ y: ui.fy, m, evs: eventsForMonth(S, ui.fy, m) }));
  const evs = months.flatMap(x => x.evs), total = sum(evs), types = byType(evs), max = Math.max(1, ...months.map(x => sum(x.evs)));
  const f12 = next12(S, TODAY).flatMap(x => x.evs), one = new Set(S.banks.filter(isOneOff).map(b => b.id)), rec = sum(f12.filter(e => !one.has(e.src)));
  const active = [...S.assets, ...S.banks].filter(s => s.active !== false && (isAsset(s) || !isEnded(s, TODAY))).length;
  const by = {}; evs.forEach(e => by[e.src] = (by[e.src] || 0) + e.cents);
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 6);
  ui.bar = Math.min(ui.bar, 11); const sel = months[ui.bar], st = byType(sel.evs);
  const costs = S.assets.filter(a => a.active !== false).map(a => ({ a, c: costOf(S, a), n: annualNet(S, a) })).filter(x => x.c), cost = costs.reduce((t, x) => t + x.c, 0), net = costs.reduce((t, x) => t + x.n, 0);
  $('#view').innerHTML = `<div class="vh"><h2>Resumen</h2></div>
    <p class="mu">Media al mes, a 12 meses vista</p><div class="lead n" id="s1"></div>
    <div class="figs" style="margin-top:20px"><div><span>Estimado a 12 meses</span><b class="n">${eur(sum(f12))}</b></div><div><span>Fuentes activas</span><b class="n">${active}</b></div>${cost ? `<div><span>Invertido en cartera</span><b class="n">${eur(cost)}</b></div><div><span>Rentabilidad neta</span><b class="n">${pctText(net / cost * 100)}</b></div>` : ''}</div>
    <section style="margin-top:30px"><div class="vh" style="padding:0"><h3 class="sec" style="margin:0 auto 0 0">Mes a mes</h3>${ui.chart === 'year' ? yearNav() : ''}<div class="segs"><button data-act="chart" data-k="next" aria-pressed="${ui.chart === 'next'}">Próximos 12</button><button data-act="chart" data-k="year" aria-pressed="${ui.chart === 'year'}">Por año</button></div></div>
      <div class="read"><b class="n">${eur(sum(sel.evs))}</b><span class="mu">${cap(MES[sel.m - 1])} de ${sel.y}</span><button class="link" data-act="see" data-y="${sel.y}" data-m="${sel.m}" style="margin-left:auto">Ver mes</button></div>
      <div class="keys">${Object.keys(TYPE).map(k => `<span><i class="c-${k}"></i>${k === 'bank' ? 'Promos' : TYPE[k]} <b class="n">${eur(st[k])}</b></span>`).join('')}</div>
      <div class="chart">${months.map((x, i) => { const t = byType(x.evs); return `<button data-act="bar" data-n="${i}" aria-pressed="${i === ui.bar}" aria-label="${cap(MES[x.m - 1])} de ${x.y}: ${eur(sum(x.evs))}">${['int', 'bank', 'pay'].filter(k => t[k] > 0).map(k => `<i class="c-${k}" style="height:${Math.max(3, t[k] / max * 200)}px;--i:${i}${anim ? '' : ';animation:none'}"></i>`).join('')}<span>${MES3[x.m - 1][0].toUpperCase()}</span></button>`; }).join('')}</div>
      <p class="mu sm" style="margin-top:10px">Total del periodo: <b class="n" style="color:var(--ink)">${eur(total)}</b></p></section>
    <div class="g2"><section><h3 class="sec">Lo que más aporta</h3><ul class="bars">${top.map(([id, c]) => { const s = findSrc(id); return `<li><button data-act="source" data-id="${esc(id)}"><span class="l">${tile(s, 's')}<span>${esc(s.name)}</span><span class="n">${eur(c)}</span></span><span class="pbar" style="display:block"><i style="width:${c / top[0][1] * 100}%;background:${srcColor(s)}"></i></span></button></li>`; }).join('') || '<li class="mu">Sin cobros en este periodo.</li>'}</ul></section>
    <section><h3 class="sec">De dónde viene</h3><ul class="bars">${Object.keys(TYPE).map(k => `<li><span class="l"><i class="c-${k}" style="width:12px;height:12px;border-radius:4px"></i><span>${TYPE[k]}</span><span class="mu n">${total ? Math.round(types[k] / total * 100) : 0} %</span><span class="n">${eur(types[k])}</span></span><div class="pbar"><i class="c-${k}" style="width:${total ? types[k] / total * 100 : 0}%"></i></div></li>`).join('')}</ul></section></div>`;
  tween($('#s1'), 's1', Math.round(rec / 12));
}

/* ---------- Widgets ---------- */
const WSTYLE = [['papel', 'Papel'], ['noche', 'Noche'], ['verde', 'Verde']];
const WSIZE = { s: 'Pequeño', m: 'Mediano', lg: 'Grande' };
function widgetHTML(size) {
  const w = widgetData(store.s, TODAY), style = prefs.get('wstyle', 'papel');
  const head = `<div><div class="wl">Queda este mes</div><div class="wb n">${eur(w.left)}</div></div>`;
  const row = (e, amt = true) => `<div class="wr">${tile(findSrc(e.src))}<span><b>${esc(e.ticker || e.name)}</b><small>${relText(e.date, TODAY)}</small></span>${amt ? `<em class="n">${eur(e.cents)}</em>` : ''}</div>`;
  const none = '<div class="wl">Sin cobros previstos</div>', n = w.next[0];
  let b;
  if (size === 's') b = `${head}<div style="margin-top:auto">${n ? `${row(n, false)}<div class="wl n" style="margin-top:6px;color:var(--ink)">${eur(n.cents)}</div>` : none}</div>`;
  else if (size === 'm') b = `<div class="wc">${head}<div class="wl">${pl(w.count, 'cobro pendiente', 'cobros pendientes')}</div></div><div class="wc">${w.next.map(e => row(e)).join('') || none}</div>`;
  else {
    const first = (new Date(w.y, w.m - 1, 1).getDay() + 6) % 7, by = {}; w.days.forEach(e => (by[+e.date.slice(8)] ??= new Set()).add(srcColor(findSrc(e.src))));
    b = `<div style="display:flex;align-items:flex-end;justify-content:space-between">${head}<div class="wl">${cap(MES[w.m - 1])}</div></div><div class="mini n">${'<span></span>'.repeat(first)}${Array.from({ length: dim(w.y, w.m) }, (_, i) => `<span class="${by[i + 1] ? 'h' : ''} ${iso(w.y, w.m, i + 1) === TODAY ? 'now' : ''}"><b>${i + 1}</b><u>${[...(by[i + 1] || [])].slice(0, 3).map(c => `<i style="background:${c}"></i>`).join('')}</u></span>`).join('')}</div><div style="display:grid;gap:6px">${w.next.map(e => row(e)).join('') || none}</div>`;
  }
  return `<button class="wg ${size} ${style}" data-act="openapp" aria-label="Widget ${WSIZE[size].toLowerCase()}. Abrir la aplicación">${b}</button>`;
}
function renderWidgets() {
  $('#view').innerHTML = `<div class="vh"><h2>Widgets</h2><div class="segs" style="min-width:230px">${WSTYLE.map(([k, l]) => `<button data-act="wstyle" data-k="${k}" aria-pressed="${prefs.get('wstyle', 'papel') === k}">${l}</button>`).join('')}</div></div>
    <p class="mu" style="max-width:60ch;margin-bottom:22px">Con tus datos reales. «Usar» deja la página en ese tamaño: guárdala así en favoritos o en la pantalla de inicio para verlo de un vistazo. Al tocarlo se abre la aplicación completa.</p>
    <div class="wgs">${Object.keys(WSIZE).map(k => `<figure>${widgetHTML(k)}<figcaption><span>${WSIZE[k]}</span><button class="btn lil" data-act="usew" data-k="${k}">Usar</button></figcaption></figure>`).join('')}</div>`;
}

/* ---------- Bienvenida ---------- */
/* iPhone o iPad en el navegador, sin instalar */
const IOS_TAB = (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1)) && !navigator.standalone;
function renderHello() {
  $('#view').innerHTML = `<div class="hello"><div class="fan">${['Realty Income', 'Bankinter', 'Trade Republic', 'JPMorgan', 'ING'].map(n => tile({ name: n })).join('')}</div><h2>Todo lo que vas a cobrar, en un calendario</h2><p class="mu">Añade tus dividendos, promociones bancarias e intereses. Verás cuánto queda por cobrar este mes y qué llega cada día.</p><div class="acts"><button class="btn pri" data-act="add">${icon('plus')}Añadir mi primera fuente</button><button class="btn" data-act="demo">Ver demostración</button></div><button class="link" data-act="settings">Tengo una copia de seguridad</button>${IOS_TAB ? '<p class="mu sm"><b style="color:var(--ink)">Primero instálala:</b> toca Compartir y «Añadir a pantalla de inicio». La app instalada guarda sus datos aparte de Safari.</p>' : ''}</div>`;
}
