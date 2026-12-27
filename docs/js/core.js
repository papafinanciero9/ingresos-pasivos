'use strict';
/* ============================================================
   core.js · lógica pura: fechas, dinero en céntimos, motor de cobros
   No toca el DOM. Todo lo que pinta la app y los widgets sale de aquí.
   ============================================================ */

const MES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const MES3 = ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const ALL_MONTHS = [1,2,3,4,5,6,7,8,9,10,11,12];

/* ---------- fechas (siempre locales, nunca toISOString) ---------- */
const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const dim = (y, m) => new Date(y, m, 0).getDate();
const clampDay = (y, m, d) => iso(y, m, Math.min(d, dim(y, m)));   // 31 → último día disponible
const parseISO = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const todayISO = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
const addMonths = (y, m, n) => { const k = y * 12 + (m - 1) + n; return { y: Math.floor(k / 12), m: (k % 12 + 12) % 12 + 1 }; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

const fDay = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });
const fLong = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const fShort = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
const dayText = s => fDay.format(parseISO(s));
const longText = s => cap(fLong.format(parseISO(s)));
const shortText = s => fShort.format(parseISO(s));
function relText(d, today) {
  const n = daysBetween(today, d);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n === -1) return 'Ayer';
  if (n > 0) return `En ${n} días`;
  return `Hace ${-n} días`;
}

/* ---------- dinero ---------- */
const nfEur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const nfEur0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
const eur = c => nfEur.format(c / 100);
const eur0 = c => nfEur0.format(c / 100);
const unit = (n, cur) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: cur === 'USD' ? 'USD' : 'EUR', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 4 }).format(n);
const qtyText = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 }).format(n);
const pctText = n => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(n) + ' %';
/* admite «1.234,56», «1234.56» y «12,5» */
function parseNum(v) {
  let s = String(v ?? '').trim().replace(/[€$\s]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(s) ? Number(s) : NaN;
}
const inputNum = n => (n === '' || n == null || !isFinite(n)) ? '' : String(n).replace('.', ',');

/* ---------- estado ---------- */
const emptyState = () => ({ assets: [], banks: [], settings: { usd: 0.922 }, done: {}, real: {}, demo: false, updated: 0 });
const newId = p => p + Math.random().toString(36).slice(2, 9);
function normalize(o) {
  const s = Object.assign(emptyState(), o || {});
  s.assets = Array.isArray(s.assets) ? s.assets : [];
  s.banks = Array.isArray(s.banks) ? s.banks : [];
  s.settings = Object.assign({ usd: 0.922 }, s.settings || {});
  s.done = s.done || {}; s.real = s.real || {};
  return s;
}

/* ---------- acciones en cada fecha ---------- */
const lotsOf = a => (a.lots || []).filter(l => l && l.date && isFinite(l.qty));
const r6 = n => Math.round(n * 1e6) / 1e6;
function sharesAt(a, d) {
  const L = lotsOf(a);
  if (!L.length) return a.shares;
  const base = r6(a.shares - L.reduce((s, l) => s + l.qty, 0));
  return Math.max(0, r6(base + L.filter(l => l.date <= d).reduce((s, l) => s + l.qty, 0)));
}
const rate = (S, cur) => cur === 'USD' ? (S.settings.usd || 1) : 1;
const netCents = (S, a, shares, per) => Math.round(shares * per * (1 - (a.ret || 0) / 100) * rate(S, a.cur) * 100);
const grossCents = (S, a, shares, per) => Math.round(shares * per * rate(S, a.cur) * 100);

/* Valor vigente en una fecha: si cambias el dividendo o el importe, los cobros
   anteriores conservan el que tenían. hist = [{until, perShare|amount}] */
function valAt(src, field, date) {
  const h = (src.hist || []).filter(x => x[field] != null && date < x.until).sort((a, b) => a.until.localeCompare(b.until))[0];
  return h ? h[field] : src[field];
}

/* ---------- reinversión automática ----------
   a.drip      los dividendos se reinvierten en el propio activo
   a.price     precio por acción en euros con el que se estiman las compras
   a.dripFrom  desde esta fecha se estiman; lo anterior ya está en las compras */
const reinvests = a => !!(a.drip && a.dripFrom && a.price > 0);
function paysOf(a, y, m) {
  const out = [], prefix = `${y}-${pad(m)}`;
  if (a.months.includes(m)) {
    const date = clampDay(y, m, a.payDay), ex = a.exPrev ? addMonths(y, m, -1) : { y, m };
    out.push({ id: a.id, date, ex: clampDay(ex.y, ex.m, a.exDay || a.payDay), per: valAt(a, 'perShare', date) });
  }
  for (const x of a.extras || []) if (x.pay && x.pay.startsWith(prefix)) out.push({ id: a.id + 'x' + x.pay, date: x.pay, ex: x.ex || x.pay, per: x.perShare, label: x.label || 'Extra' });
  return out.sort((p, q) => p.date.localeCompare(q.date));
}
const addsUntil = (adds, d) => adds.reduce((s, x) => x.date < d ? s + x.qty : s, 0);
/* Compras estimadas hasta una fecha: cada cobro compra acciones que cuentan para los siguientes */
function dripAdds(S, a, until) {
  const adds = []; if (!reinvests(a) || until < a.dripFrom) return adds;
  let [y, m] = a.dripFrom.split('-').map(Number);
  for (let i = 0; i < 1200 && `${y}-${pad(m)}` <= until.slice(0, 7); i++, { y, m } = addMonths(y, m, 1)) {
    for (const p of paysOf(a, y, m)) {
      if (p.date < a.dripFrom || p.date > until || !visible(a, p.date)) continue;
      const shares = r6(sharesAt(a, p.ex) + addsUntil(adds, p.ex)), real = S.real[evKey('pay', p.id, p.date)];
      const cents = real != null ? real : netCents(S, a, shares, p.per);
      if (cents > 0) adds.push({ date: p.date, qty: r6(cents / 100 / a.price) });
    }
  }
  return adds;
}
/* Acciones en una fecha, con las reinversiones estimadas */
const heldAt = (S, a, d) => r6(sharesAt(a, d) + addsUntil(dripAdds(S, a, d), d));
/* Pasa a compras las reinversiones estimadas de días anteriores */
function settleDrip(S, a, today) {
  if (!reinvests(a)) return;
  const L = dripAdds(S, a, today).filter(x => x.date < today);
  for (const x of L) (a.lots = a.lots || []).push({ date: x.date, qty: x.qty, price: a.price, drip: true, est: true });
  a.shares = r6(a.shares + L.reduce((s, x) => s + x.qty, 0));
  if (today > a.dripFrom) a.dripFrom = today;
}
/* Iguala la posición a la del bróker. La diferencia pequeña corrige las reinversiones estimadas; el resto queda como ajuste. */
function setPosition(S, a, shares, price, today) {
  settleDrip(S, a, today);
  const L = (a.lots || []).filter(l => l.est), t = L.reduce((s, l) => s + l.qty, 0), diff = r6(shares - a.shares);
  if (L.length && diff && Math.abs(diff) <= t * .25) {
    let left = diff; L.forEach((l, i) => { const d = i === L.length - 1 ? left : r6(diff * l.qty / t); l.price = l.price * l.qty / (l.qty + d); l.qty = r6(l.qty + d); left = r6(left - d); });
  } else if (diff) (a.lots = a.lots || []).push({ date: today, qty: diff, ...((price || a.price) > 0 ? { price: price || a.price } : {}), adj: true });
  L.forEach(l => { delete l.est; });
  a.shares = r6(shares); if (price > 0) a.price = price;
}

/* ---------- motor de cobros ----------
   Tipos: pay (dividendo) · bank (promoción) · int (interés)
   Las claves de «done» y «real» se conservan de la versión anterior. */
const evKey = (type, id, date) => `${type === 'int' ? 'bank' : type}:${id}:${date}`;
const visible = (src, date) => src.active !== false || (src.pausedAt && date < src.pausedAt);

function eventsForMonth(S, y, m) {
  const out = [], prefix = `${y}-${pad(m)}`;
  const push = e => {
    e.key = evKey(e.type, e.id, e.date);
    e.calc = e.cents;
    e.done = !!S.done[e.key];
    if (S.real[e.key] != null) { e.cents = S.real[e.key]; e.real = true; }
    out.push(e);
  };
  for (const a of S.assets) {
    const adds = dripAdds(S, a, clampDay(y, m, 31));
    for (const p of paysOf(a, y, m)) {
      const base = sharesAt(a, p.ex), shares = r6(base + addsUntil(adds, p.ex));
      if (!(shares > 0) || !visible(a, p.date)) continue;
      push({ type: 'pay', id: p.id, src: a.id, date: p.date, name: a.name, ...(p.label ? { label: p.label } : {}), ticker: a.ticker, cents: netCents(S, a, shares, p.per), gross: grossCents(S, a, shares, p.per), shares, grown: shares > base, perShare: p.per, cur: a.cur, ret: a.ret || 0, est: !p.label && !!a.est });
      const e = out[out.length - 1]; if (reinvests(a) && e.date >= a.dripFrom) e.reinv = r6(e.cents / 100 / a.price);
    }
  }
  for (const b of S.banks) {
    if (!b.months.includes(m)) continue;
    const date = clampDay(y, m, b.day);
    if ((b.from && date < b.from) || (b.to && date > b.to) || !visible(b, date)) continue;
    const am = b.over && b.over[prefix] != null ? b.over[prefix] : valAt(b, 'amount', date);
    push({ type: b.kind === 'interest' ? 'int' : 'bank', id: b.id, src: b.id, date, name: b.name, cents: Math.round(am * 100), note: b.note });
  }
  const ord = { pay: 0, bank: 1, int: 2 };
  return out.sort((a, b) => a.date.localeCompare(b.date) || ord[a.type] - ord[b.type] || b.cents - a.cents);
}

/* Un cobro cuenta como recibido si lo has confirmado o si su fecha ya pasó.
   Los de hoy siguen pendientes hasta que los confirmas. */
const received = (e, today) => e.done || e.date < today;
const sum = evs => evs.reduce((s, e) => s + e.cents, 0);
const byType = evs => { const r = { pay: 0, bank: 0, int: 0 }; for (const e of evs) r[e.type] += e.cents; return r; };

function monthSummary(S, y, m, today) {
  const evs = eventsForMonth(S, y, m), cur = today.slice(0, 7), key = `${y}-${pad(m)}`;
  const pending = evs.filter(e => !received(e, today)), got = evs.filter(e => received(e, today));
  return { evs, pending, got, total: sum(evs), left: sum(pending), when: key === cur ? 'now' : key > cur ? 'future' : 'past', types: byType(evs) };
}
function upcoming(S, today, n, monthsAhead = 24) {
  const t = parseISO(today), out = [];
  for (let i = 0; i <= monthsAhead && out.length < n; i++) {
    const { y, m } = addMonths(t.getFullYear(), t.getMonth() + 1, i);
    for (const e of eventsForMonth(S, y, m)) if (!received(e, today)) out.push(e);
  }
  return out.slice(0, n);
}
const yearEvents = (S, y) => ALL_MONTHS.flatMap(m => eventsForMonth(S, y, m));
function yearBySource(S, y, today) {
  const r = {};
  for (const e of yearEvents(S, y)) {
    const o = r[e.src] ??= { got: 0, left: 0, nGot: 0, nLeft: 0 };
    if (received(e, today)) { o.got += e.cents; o.nGot++; } else { o.left += e.cents; o.nLeft++; }
  }
  return r;
}
function next12(S, today) {
  const t = parseISO(today);
  return ALL_MONTHS.map((_, i) => { const { y, m } = addMonths(t.getFullYear(), t.getMonth() + 1, i); return { y, m, evs: eventsForMonth(S, y, m) }; });
}
const isOneOff = b => !!(b.from && b.to && b.from === b.to);
const isEnded = (b, today) => !!(b.to && b.to < today);

/* Coste y rentabilidad: solo si todas las acciones vienen de compras con precio */
function costOf(S, a) {
  const L = lotsOf(a);
  if (!L.length || L.some(l => (l.qty <= 0 && !l.adj) || !(l.price > 0))) return null;
  if (Math.abs(a.shares - L.reduce((s, l) => s + l.qty, 0)) > 0.001) return null;
  const P = L.filter(l => l.qty > 0), q = P.reduce((s, l) => s + l.qty, 0);
  return Math.round(P.reduce((s, l) => s + l.qty * l.price * rate(S, l.cur), 0) * a.shares / q * 100);
}
const annualNet = (S, a) => netCents(S, a, a.shares, a.perShare) * a.months.length;

/* Contrato único para los widgets. Un widget nativo (WidgetKit, Glance)
   solo tiene que leer este objeto: no necesita conocer el motor. */
function widgetData(S, today) {
  const t = parseISO(today), y = t.getFullYear(), m = t.getMonth() + 1, s = monthSummary(S, y, m, today);
  return { y, m, today, left: s.left, count: s.pending.length, total: s.total, next: upcoming(S, today, 3), days: s.evs };
}

/* ---------- copia de seguridad ---------- */
function validateBackup(o) {
  if (!o || !Array.isArray(o.assets) || !Array.isArray(o.banks)) return 'El archivo no es una copia de esta aplicación.';
  const okM = x => Array.isArray(x.months) && x.months.every(n => n >= 1 && n <= 12);
  if (!o.assets.every(a => a.id && a.name && isFinite(a.shares) && isFinite(a.perShare) && a.payDay >= 1 && a.payDay <= 31 && okM(a))) return 'Hay activos con datos incompletos en la copia.';
  if (!o.banks.every(b => b.id && b.name && isFinite(b.amount) && b.day >= 1 && b.day <= 31 && okM(b))) return 'Hay bancos con datos incompletos en la copia.';
  return '';
}

/* ---------- demostración (ficticia, nunca se guarda) ---------- */
function demoState(today) {
  const y = parseISO(today).getFullYear();
  const A = (id, name, ticker, shares, perShare, cur, months, payDay, exDay, exPrev, buy, price) => ({ id, name, ticker, shares, perShare, cur, ret: cur === 'USD' ? 31.15 : 19, months, payDay, exDay, exPrev, active: true, est: false, note: '', extras: [], lots: [{ date: buy, qty: shares, price }] });
  const B = (id, name, amount, day, from, to, kind) => ({ id, name, amount, day, months: ALL_MONTHS, from, to, note: '', active: true, ...(kind ? { kind } : {}) });
  return normalize({
    assets: [
      A('d1', 'Realty Income', 'O', 80, 0.27, 'USD', ALL_MONTHS, 15, 31, true, `${y - 1}-10-02`, 50.1),
      A('d2', 'Coca-Cola', 'KO', 60, 0.53, 'USD', [4, 7, 10, 12], 15, 28, true, `${y - 1}-11-05`, 58.4),
      A('d3', 'Apple', 'AAPL', 25, 0.26, 'USD', [2, 5, 8, 11], 14, 10, false, `${y - 1}-12-01`, 190),
      A('d4', 'JPMorgan Global Equity Premium Income', 'JGPI', 200, 0.15, 'EUR', ALL_MONTHS, 30, 10, false, `${y - 1}-12-10`, 23.2),
      A('d5', 'VICI Properties', 'VICI', 90, 0.45, 'USD', [1, 4, 7, 10], 7, 16, true, `${y - 1}-11-20`, 26.8)
    ],
    banks: [
      B('d6', 'Banco Santander', 40, 15, `${y}-01-15`, `${y + 1}-12-31`),
      B('d7', 'BBVA', 30, 28, `${y}-03-01`, `${y + 1}-12-31`),
      B('d8', 'CaixaBank', 25, 5, `${y}-02-01`, `${y + 1}-12-31`),
      B('d9', 'Trade Republic', 12.4, 1, `${y - 1}-01-01`, '', 'interest')
    ]
  });
}

if (typeof module !== 'undefined') module.exports = { heldAt, settleDrip, setPosition, dripAdds, eventsForMonth, sharesAt, monthSummary, upcoming, yearBySource, normalize, demoState, clampDay, parseNum, addMonths, costOf, annualNet, validateBackup, eur, sum, yearEvents, byType, relText };
