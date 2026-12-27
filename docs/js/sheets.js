'use strict';
/* ============================================================
   sheets.js · paneles: día, cobro, ficha, formulario, catálogo, meses, ajustes
   ============================================================ */
const saveUndo = (msg, fn) => { const before = JSON.stringify(store.s); store.change(fn); toast(msg, () => store.demo ? store.change(s => Object.assign(s, JSON.parse(before))) : store.replace(JSON.parse(before))); };
const fld = (id, label, attrs, hint = '', cls = '') => `<label class="fd ${cls}" for="${id}">${label}<input id="${id}" ${attrs}>${hint ? `<em>${hint}</em>` : ''}</label>`;
const val = v => `value="${esc(v ?? '')}"`;
const dec = 'type="text" inputmode="decimal" autocomplete="off"';
const getEvent = (key, date) => { const [y, m] = date.split('-').map(Number); return eventsForMonth(store.s, y, m).find(e => e.key === key); };

/* ---------- día ---------- */
function daySheet(date) {
  const [y, m] = date.split('-').map(Number), list = () => eventsForMonth(store.s, y, m).filter(e => e.date === date);
  openSheet({ live: true, title: longText(date), body: () => { const L = list(); return L.length ? `<div><div class="mu">${received(L[0], TODAY) && L.every(e => received(e, TODAY)) ? 'Cobrado' : 'A cobrar'} · ${relText(date, TODAY).toLowerCase()}</div><div class="lead n">${eur(sum(L))}</div></div><ul class="rows">${L.map(eventRow).join('')}</ul>` : null; } });
}

/* ---------- un cobro ---------- */
function eventSheet(key, date) {
  openSheet({
    live: true, title: 'Detalle del cobro',
    body: () => {
      const e = getEvent(key, date); if (!e) return null;
      const src = findSrc(e.src), got = received(e, TODAY);
      const rows = [['Fecha', longText(e.date)]];
      if (e.type === 'pay') rows.push(['Acciones con derecho', (e.grown ? '≈ ' : '') + qtyText(e.shares)], ['Por acción', unit(e.perShare, e.cur)], ['Bruto', eur(e.gross)], ['Retención', pctText(e.ret)], ...(e.reinv ? [['Se reinvierte en', `≈ ${qtyText(Math.round(e.reinv * 1e4) / 1e4)} acciones`]] : []));
      if (e.real) rows.push(['Previsto', eur(e.calc)]);
      return `<div class="idt">${tile(src, 'l')}<div><b>${esc(e.name)}</b><span class="mu">${{ pay: 'Dividendo', bank: 'Promoción bancaria', int: 'Interés' }[e.type]}${e.label ? ' · ' + esc(e.label) : ''}</span></div></div>
        <div><div class="lead n">${eur(e.cents)}</div><p class="mu">${e.real ? 'Importe real recibido' : e.est ? 'Importe estimado' : 'Importe previsto, neto'} · ${relText(e.date, TODAY).toLowerCase()}</p></div>
        <dl class="dl">${rows.map(([a, b]) => `<div><dt>${a}</dt><dd class="n">${esc(b)}</dd></div>`).join('')}</dl>
        <label class="tog" for="evdone"><span>Cobro confirmado${got && !e.done ? '<small>Ya cuenta como cobrado porque su fecha ha pasado</small>' : ''}</span><input type="checkbox" role="switch" id="evdone" ${e.done ? 'checked' : ''}></label>
        <form id="evreal" class="fields" style="align-items:end">${fld('evamt', 'Importe real recibido (€)', `${dec} placeholder="${inputNum(e.calc / 100)}" ${val(e.real ? inputNum(e.cents / 100) : '')}`)}<button class="btn pri" style="min-height:48px">Guardar</button>
        ${e.type === 'int' ? '<label class="tog full" for="evfw"><span>Usar también como previsión de los próximos meses</span><input type="checkbox" role="switch" id="evfw"></label>' : ''}<p class="err full" role="alert" hidden></p></form>
        <button class="btn" data-act="source" data-id="${esc(e.src)}">Ver ${esc(e.name)}</button>`;
    },
    mount: el => {
      $('#evdone', el).onchange = ev => { const on = ev.target.checked; store.change(s => { if (on) s.done[key] = 1; else delete s.done[key]; }); };
      $('#evreal', el).onsubmit = ev => {
        ev.preventDefault(); const raw = $('#evamt', el).value.trim(), n = parseNum(raw), err = $('.err', el), fw = $('#evfw', el)?.checked, id = getEvent(key, date).src, today = TODAY;
        if (raw && !(n >= 0)) { err.hidden = false; err.textContent = 'Escribe un importe válido, por ejemplo 12,50.'; return; }
        store.change(s => {
          if (!raw) { delete s.real[key]; return; }
          s.real[key] = Math.round(n * 100); s.done[key] = 1;
          if (fw) { const b = s.banks.find(x => x.id === id); if (b) setForward(b, 'amount', n, today); }
        });
        toast(raw ? 'Importe real guardado' : 'Vuelve a usarse el importe previsto');
      };
    }
  });
}
/* Cambia un importe de hoy en adelante y conserva el anterior en los cobros pasados */
function setForward(src, field, value, today) {
  if (src[field] === value) return;
  const h = src.hist = src.hist || [];
  if (!h.some(x => x.until === today && x[field] != null)) h.push({ until: today, [field]: src[field] });
  src[field] = value;
}

/* ---------- ficha de una fuente ---------- */
function sourceSheet(id) {
  openSheet({
    live: true, title: () => isAsset(findSrc(id)) ? 'Activo' : typeOf(findSrc(id)) === 'int' ? 'Depósito o interés' : 'Promoción bancaria',
    body: () => {
      const s = findSrc(id), S = store.s; if (!s) return null;
      const y = nowYM().y, o = yearBySource(S, y, TODAY)[id] || { got: 0, left: 0 }, t = o.got + o.left, a = isAsset(s);
      const nx = upcoming(S, TODAY, 400, 14).find(e => e.src === id), cost = a && costOf(S, s), rows = [];
      if (a) {
        const now = heldAt(S, s, TODAY), n1 = addMonths(nowYM().y, nowYM().m, 12), r4 = n => qtyText(Math.round(n * 1e4) / 1e4);
        rows.push(['Acciones', now > s.shares ? '≈ ' + r4(now) : qtyText(s.shares)], ...(reinvests(s) ? [['Reinversión', `Automática, a ${unit(s.price, 'EUR')}`], ['Acciones en 12 meses', '≈ ' + r4(heldAt(S, s, clampDay(n1.y, n1.m, parseISO(TODAY).getDate())))]] : []), ['Dividendo por acción', unit(s.perShare, s.cur)], ['Retención', pctText(s.ret || 0)], ['Neto al año', eur(annualNet(S, s))]);
        if (cost) rows.push(['Precio medio de compra', eur(cost / s.shares)], ['Invertido', eur(cost)], ['Rentabilidad neta sobre coste', pctText(annualNet(S, s) / cost * 100)]);
      } else { rows.push([typeOf(s) === 'int' ? 'Importe previsto' : 'Importe', eur(s.amount * 100)]); if (s.from && !isOneOff(s)) rows.push(['Desde', shortText(s.from)]); if (s.to && !isOneOff(s)) rows.push(['Hasta', shortText(s.to)]); }
      const L = a ? [...lotsOf(s)].map((l, i) => ({ l, i })).sort((p, q) => q.l.date.localeCompare(p.l.date)) : [];
      return `<div class="idt">${tile(s, 'l')}<div><b>${esc(s.name)}</b><span class="mu">${s.ticker ? esc(s.ticker) + ' · ' : ''}${esc(freqText(s))}${s.active === false ? ' · En pausa' : ''}</span></div></div>
        <div class="strip" style="padding:0"><div class="figs"><div><span>Cobrado en ${y}</span><b class="n">${eur(o.got)}</b></div><div><span>Falta por cobrar</span><b class="n">${eur(o.left)}</b></div></div><div class="pbar"><i style="width:${t ? o.got / t * 100 : 0}%"></i></div></div>
        ${nx ? `<ul class="rows">${eventRow(nx)}</ul>` : ''}
        <dl class="dl">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd class="n">${v}</dd></div>`).join('')}</dl>
        ${s.note ? `<p class="mu sm">${esc(s.note)}</p>` : ''}
        ${a ? `<section><h3 class="sec">Compras y ventas</h3>${reinvests(s) ? '<p class="mu sm" style="margin-top:6px">Las reinversiones se suman solas. Registra aquí solo lo que compres o vendas tú.</p>' : ''}
          <form id="lotf" class="fields" style="margin:10px 0 14px"><div class="segs full" id="lotk"><button type="button" data-v="1" aria-pressed="true">Compra</button><button type="button" data-v="-1" aria-pressed="false">Venta</button></div>
          ${fld('lotq', 'Acciones', dec)}${fld('lotp', 'Precio (€)', `${dec} placeholder="Opcional"`)}${fld('lotd', 'Fecha', `type="date" ${val(TODAY)} max="${TODAY}"`)}<button class="btn pri" style="align-self:end;min-height:48px">Registrar</button><p class="err full" role="alert" hidden></p></form>
          <div>${L.map(({ l, i }) => `<div class="lot"><span class="n">${l.qty > 0 ? '+' : '−'}${qtyText(Math.abs(l.qty))} acciones<small>${l.drip ? 'Reinversión · ' : l.adj ? 'Ajuste · ' : ''}${shortText(l.date)}${l.price ? ' · a ' + unit(l.price, l.cur) : ''}</small></span><button class="ib" data-lot="${i}" aria-label="Quitar operación del ${shortText(l.date)}">${icon('trash-2')}</button></div>`).join('') || '<p class="mu sm">Sin operaciones registradas. Se usan tus acciones actuales para todas las fechas.</p>'}</div></section>` : ''}
        ${a ? `<button class="btn w" data-x="pos">${icon('circle-check')}Igualar con mi bróker</button>` : ''}<div class="acts"><button class="btn" data-x="edit">${icon('pencil')}Editar</button><button class="btn" data-x="pause">${icon(s.active === false ? 'play' : 'pause')}${s.active === false ? 'Reactivar' : 'Pausar'}</button><button class="btn bad" data-x="del">${icon('trash-2')}Eliminar</button></div>`;
    },
    mount: (el, sh) => {
      const s = findSrc(id), today = TODAY;
      $('[data-x=edit]', el).onclick = () => sourceForm({ id });
      $('[data-x=pause]', el).onclick = () => {
        const off = s.active !== false;
        store.change(st => { const x = [...st.assets, ...st.banks].find(q => q.id === id); if (!x) return; x.active = !off; if (off) x.pausedAt = today; else delete x.pausedAt; });
        toast(off ? 'En pausa. Lo ya cobrado se conserva.' : 'Reactivado');
      };
      $('[data-x=del]', el).onclick = () => {
        sh.close(); const r = $(`#view [data-act=source][data-id="${CSS.escape(id)}"]`); r?.closest('li')?.classList.add('gone');
        setTimeout(() => saveUndo(`${s.name} eliminado`, st => { st.assets = st.assets.filter(x => x.id !== id); st.banks = st.banks.filter(x => x.id !== id); }), r ? 260 : 0);
      };
      if (!isAsset(s)) return;
      $('[data-x=pos]', el).onclick = () => positionSheet(id);
      $('#lotk', el).onclick = e => { const b = e.target.closest('button'); if (b) $$('#lotk button', el).forEach(x => x.setAttribute('aria-pressed', x === b)); };
      $('#lotf', el).onsubmit = e => {
        e.preventDefault(); const q = parseNum($('#lotq', el).value) * +$('#lotk [aria-pressed=true]', el).dataset.v, p = parseNum($('#lotp', el).value), d = $('#lotd', el).value, err = $('#lotf .err', el);
        const bad = !q || !isFinite(q) ? 'Indica cuántas acciones.' : !d || d > today ? 'Indica una fecha, hoy o anterior.' : s.shares + q < -1e-6 ? 'No puedes vender más acciones de las que tienes.' : '';
        if (bad) { err.hidden = false; err.textContent = bad; return; }
        store.change(st => { const x = st.assets.find(a => a.id === id); if (!x) return; (x.lots = x.lots || []).push({ date: d, qty: q, ...(p > 0 ? { price: p } : {}) }); x.shares = r6(x.shares + q); });
        toast(q > 0 ? 'Compra registrada' : 'Venta registrada');
      };
      $$('[data-lot]', el).forEach(b => b.onclick = () => { const l = lotsOf(findSrc(id))[+b.dataset.lot], k = JSON.stringify(l); saveUndo('Operación quitada', st => { const x = st.assets.find(a => a.id === id), i = x ? x.lots.findIndex(z => JSON.stringify(z) === k) : -1; if (i < 0) return; x.lots.splice(i, 1); x.shares = Math.max(0, r6(x.shares - l.qty)); }); });
    }
  });
}

/* ---------- igualar la posición con la del bróker ---------- */
function positionSheet(id) {
  const s = findSrc(id), sh = openSheet({ title: 'Igualar con mi bróker', body: () => `<p class="mu">Copia los datos de tu posición en ${esc(s.name)}. Las diferencias se corrigen solas y lo ya cobrado no cambia.</p><form class="fields">${fld('p-sh', 'Acciones', `${dec} ${val(inputNum(heldAt(store.s, s, TODAY)))}`)}${fld('p-tot', 'Valor total (€)', `${dec} placeholder="Opcional"`, 'Para actualizar el precio de las reinversiones')}<p class="err full" role="alert"></p><button class="btn pri full" style="min-height:48px">Guardar</button></form>`,
    mount: el => { $('form', el).onsubmit = e => {
      e.preventDefault(); const q = parseNum($('#p-sh', el).value), raw = $('#p-tot', el).value.trim(), t = parseNum(raw), today = TODAY;
      if (!(q > 0) || (raw && !(t > 0))) { $('.err', el).textContent = 'Escribe números válidos, por ejemplo 145,64.'; return; }
      sh.close(); saveUndo('Posición actualizada', st => { const x = st.assets.find(a => a.id === id); if (x) setPosition(st, x, q, raw ? Math.round(t / q * 1e4) / 1e4 : 0, today); });
    }; } });
}

/* ---------- catálogo ---------- */
function catalogSheet() {
  let sh;
  const group = (t, k) => { const L = BRANDS.filter(b => b.on[0] === k || (k === 'b' && b.on.includes('b') && b.on[0] !== 'a')); return `<section class="catb" data-g><h3 class="sec" style="margin-bottom:8px">${t}</h3><div class="cat">${L.map(b => `<button data-b="${b.id}" data-t="${k}">${tile({ name: b.cat || b.name, ticker: b.pre?.ticker })}<span>${esc(b.short || b.name)}</span></button>`).join('')}</div></section>`; };
  sh = openSheet({
    title: 'Añadir', body: () => `<div class="find">${icon('search')}<input id="catq" type="search" placeholder="Busca o escribe un nombre" autocomplete="off" aria-label="Buscar en el catálogo"></div><div id="cust"></div>${group('Dividendos', 'a')}${group('Bancos y cuentas', 'b')}
      <section id="blank"><h3 class="sec" style="margin-bottom:8px">Desde cero</h3><div class="acts"><button class="btn" data-n="pay">Dividendo</button><button class="btn" data-n="bank">Promoción</button><button class="btn" data-n="int">Interés</button></div></section>`,
    mount: el => {
      const q = $('#catq', el), plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      q.oninput = () => {
        const t = plain(q.value.trim());
        $$('.cat button', el).forEach(b => { const x = BRANDS.find(z => z.id === b.dataset.b); b.hidden = !!t && !plain(`${x.name} ${x.cat || ''} ${x.pre?.ticker || ''}`).includes(t); });
        $$('[data-g]', el).forEach(g => g.hidden = !$$('.cat button:not([hidden])', g).length);
        $('#blank', el).firstChild.textContent = t ? `Añadir «${q.value.trim()}» como` : 'Desde cero';
      };
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-b]'), n = e.target.closest('[data-n]');
        if (b) { const x = BRANDS.find(z => z.id === b.dataset.b); sh.close(); sourceForm({ type: b.dataset.t === 'a' ? 'pay' : x.on[0] === 'i' ? 'int' : 'bank', preset: { name: x.cat || x.name, ...(b.dataset.t === 'a' ? x.pre : {}) } }); }
        else if (n) { sh.close(); sourceForm({ type: n.dataset.n, preset: { name: q.value.trim() } }); }
      });
    }
  });
}

/* ---------- formulario (alta y edición) ---------- */
function sourceForm({ id, type, preset = {} }) {
  const old = id && findSrc(id); if (old) type = typeOf(old);
  const d = old ? structuredClone(old) : { name: '', active: true, note: '', months: type === 'pay' ? [3, 6, 9, 12] : ALL_MONTHS.slice(), ...(type === 'pay' ? { ticker: '', cur: 'EUR', exDay: null, exPrev: false, extras: [] } : {}), ...structuredClone(preset) };
  if (!old && d.cur && d.ret == null) d.ret = d.cur === 'USD' ? 31.15 : 19;
  let freq = !old || isAsset(old) || !isOneOff(old) ? String(freqOf(d.months)) : 'once', months = new Set(d.months), color = safeColor(d.color), plainIcon = !!d.plain, extras = (d.extras || []).map(x => ({ ...x }));
  const hasLots = old && isAsset(old) && lotsOf(old).length > 0, asset = () => type === 'pay';
  const opts = () => [['1', 'Mensual'], ['3', 'Trimestral'], ['6', 'Semestral'], ['12', 'Anual'], ['0', 'Meses concretos'], ...(asset() ? [] : [['once', 'Una sola vez']])];
  let sh;
  sh = openSheet({
    title: old ? 'Editar' : { pay: 'Nuevo dividendo', bank: 'Nueva promoción', int: 'Nuevo interés' }[type],
    body: () => `<form id="srcf" style="display:grid;gap:18px" novalidate>
      <div class="idt"><span id="prev"></span><div style="flex:1">${fld('f-name', 'Nombre', `type="text" autocomplete="off" placeholder="${asset() ? 'Ej. Realty Income' : 'Ej. Bankinter'}" ${val(d.name)}`)}</div></div>
      ${!old && !asset() ? `<div class="segs" id="kind"><button type="button" data-v="bank" aria-pressed="${type === 'bank'}">Promoción</button><button type="button" data-v="int" aria-pressed="${type === 'int'}">Interés o depósito</button></div>` : ''}
      <div class="fields">
      ${asset() ? `${fld('f-sh', 'Acciones', `${dec} ${hasLots ? 'disabled' : ''} ${val(inputNum(d.shares))}`, hasLots ? 'Sale de tus compras' : '')}${fld('f-tk', 'Ticker', `type="text" autocapitalize="characters" autocomplete="off" ${val(d.ticker)}`)}
        ${fld('f-per', 'Por acción, bruto', `${dec} ${val(inputNum(d.perShare))}`)}<label class="fd" for="f-cur">Moneda<select id="f-cur"><option value="EUR">Euro (€)</option><option value="USD" ${d.cur === 'USD' ? 'selected' : ''}>Dólar ($)</option></select></label>
        ${fld('f-ret', 'Retención total (%)', `${dec} ${val(inputNum(d.ret))}`, '19 en euros. 31,15 en dólares: 15 en origen y 19 sobre el resto.')}${fld('f-day', 'Día de pago', `type="text" inputmode="numeric" ${val(d.payDay)}`)}
        ${old ? '' : fld('f-bd', 'Comprado el', `type="date" max="${TODAY}"`, 'Opcional: no cuenta pagos anteriores') + fld('f-bp', 'Precio de compra (€)', `${dec} placeholder="Opcional"`)}`
      : `${fld('f-am', 'Importe (€)', `${dec} ${val(inputNum(d.amount))}`)}${fld('f-day', 'Día del abono', `type="text" inputmode="numeric" ${val(d.day)}`)}`}
      ${asset() ? `<label class="tog full" for="f-drip"><span>Reinvertir los dividendos<small>Cada cobro compra más acciones del mismo activo</small></span><input type="checkbox" role="switch" id="f-drip" ${d.drip ? 'checked' : ''}></label><div class="full" id="dripbox" ${d.drip ? '' : 'hidden'}>${fld('f-price', 'Precio por acción (€)', `${dec} ${val(inputNum(d.price))}`, 'Con él se calcula cuántas acciones compra cada cobro')}</div>` : ''}
      <label class="fd f" for="f-fr">Periodicidad<select id="f-fr">${opts().map(([v, l]) => `<option value="${v}" ${v === freq ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="full" id="mbox"></div>
      ${asset() ? '' : `<div class="full fields" id="range">${fld('f-from', 'Desde', `type="date" ${val(d.from)}`)}${fld('f-to', 'Hasta', `type="date" ${val(d.to)}`)}</div>`}
      ${old ? `<label class="tog full" for="f-back" id="backbox" hidden><span>Corregir también los cobros pasados<small>Si no, conservan el importe que tenían</small></span><input type="checkbox" role="switch" id="f-back"></label>` : ''}</div>
      <details ${extras.length ? 'open' : ''}><summary>Más opciones ${icon('chevron-down')}</summary><div class="fields" style="padding-top:8px">
        <div class="fd f">Color<div class="sw" id="sw">${SWATCHES.map(c => `<button type="button" data-c="${c}" style="--c:${c}" aria-label="Color ${c}" aria-pressed="${c === color}"></button>`).join('')}</div></div>
        <label class="tog full" for="f-logo" id="logobox"><span>Usar el logotipo de la marca</span><input type="checkbox" role="switch" id="f-logo" ${plainIcon ? '' : 'checked'}></label>
        ${asset() ? `${fld('f-ex', 'Día de corte', `type="text" inputmode="numeric" ${val(d.exDay ?? '')}`, 'Las compras hechas después no cuentan para ese pago')}<label class="tog" for="f-exp"><span>Corte el mes anterior</span><input type="checkbox" role="switch" id="f-exp" ${d.exPrev ? 'checked' : ''}></label>
        <div class="full"><div class="fd">Pagos extra</div><div id="exl"></div><button type="button" class="link" id="exa">Añadir pago extra</button></div>
        <label class="tog full" for="f-est"><span>Fecha o importe estimados</span><input type="checkbox" role="switch" id="f-est" ${d.est ? 'checked' : ''}></label>` : ''}
        ${fld('f-note', 'Nota', `type="text" ${val(d.note)}`, '', 'f')}</div></details>
      <p class="err" role="alert"></p><button class="btn pri w" style="min-height:52px">${old ? 'Guardar cambios' : 'Añadir'}</button></form>`,
    mount: el => {
      const g = i => $('#f-' + i, el), prev = () => {
        const s = { name: g('name').value, ticker: g('tk')?.value, color, plain: plainIcon }; $('#prev', el).innerHTML = tile(s, 'l');
        const b = brandOf(s.name, s.ticker); $('#logobox', el).hidden = !b;
      };
      const drawMonths = () => {
        const box = $('#mbox', el), r = $('#range', el), once = freq === 'once';
        if (r) { r.firstElementChild.firstChild.textContent = once ? 'Fecha del cobro' : 'Desde'; r.lastElementChild.hidden = once; }
        if (g('am')) g('day').closest('label').hidden = once;
        box.hidden = freq === '1' || once; if (box.hidden) return;
        box.innerHTML = `<div class="fd" style="margin-bottom:8px">${freq === '0' ? 'Meses en que paga' : freq === '12' ? 'Mes en que paga' : 'Toca el primer mes'}</div><div class="mg">${MES3.map((l, i) => `<button type="button" data-m="${i + 1}" aria-pressed="${months.has(i + 1)}">${cap(l)}</button>`).join('')}</div>`;
      };
      const fillFrom = f => { const st = +freq; months = new Set(); for (let k = 0; k < 12 / st; k++) months.add((f - 1 + k * st) % 12 + 1); };
      const drawEx = () => { const L = $('#exl', el); if (L) L.innerHTML = extras.map((x, i) => `<div class="lot"><span class="n">${esc(x.label || 'Extra')} · ${unit(x.perShare, g('cur').value)}<small>${shortText(x.pay)}</small></span><button type="button" class="ib" data-ex="${i}" aria-label="Quitar pago extra">${icon('trash-2')}</button></div>`).join(''); };
      prev(); drawMonths(); drawEx();
      const amt = g('per') || g('am'), amt0 = amt.value; if (old) amt.oninput = () => { $('#backbox', el).hidden = amt.value === amt0; };
      g('name').oninput = () => {
        prev(); const b = brandOf(g('name').value); if (old || !b || !asset() || !b.pre) return;
        if (!g('tk').value) g('tk').value = b.pre.ticker;
        if (g('cur').value !== b.pre.cur) { g('cur').value = b.pre.cur; g('cur').onchange(); }
        if (b.pre.months && !g('day').value) { months = new Set(b.pre.months); freq = String(freqOf(b.pre.months)); g('fr').value = freq; g('day').value = b.pre.payDay; g('ex').value = b.pre.exDay; g('exp').checked = b.pre.exPrev; drawMonths(); }
      };
      if (g('tk')) g('tk').oninput = prev;
      if (g('drip')) g('drip').onchange = e => { $('#dripbox', el).hidden = !e.target.checked; if (e.target.checked) g('price').focus(); };
      if (g('cur')) g('cur').onchange = () => { const r = g('ret'); if (['19', '31,15', ''].includes(r.value)) r.value = g('cur').value === 'USD' ? '31,15' : '19'; drawEx(); };
      g('fr').onchange = e => { freq = e.target.value; if (freq === '1') months = new Set(ALL_MONTHS); else if (+freq > 1) fillFrom(Math.min(...months, 12)); drawMonths(); };
      $('#mbox', el).onclick = e => { const m = +e.target.closest('button')?.dataset.m; if (!m) return; if (freq === '0') months.has(m) ? months.delete(m) : months.add(m); else fillFrom(m); drawMonths(); $(`#mbox [data-m="${m}"]`, el).focus(); };
      if ($('#kind', el)) $('#kind', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; type = b.dataset.v; $$('#kind button', el).forEach(x => x.setAttribute('aria-pressed', x === b)); };
      $('#sw', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; color = color === b.dataset.c ? '' : b.dataset.c; $$('#sw button', el).forEach(x => x.setAttribute('aria-pressed', x.dataset.c === color)); prev(); };
      g('logo').onchange = e => { plainIcon = !e.target.checked; prev(); };
      if ($('#exa', el)) {
        $('#exa', el).onclick = () => extraSheet(x => { extras.push(x); drawEx(); });
        $('#exl', el).onclick = e => { const b = e.target.closest('[data-ex]'); if (b) { extras.splice(+b.dataset.ex, 1); drawEx(); } };
      }
      $('#srcf', el).onsubmit = e => {
        e.preventDefault(); const once = freq === 'once', day = once ? 1 : +g('day').value, err = $('#srcf > .err', el), today = TODAY;
        const fail = (m, f) => { err.textContent = m; f && f.focus(); };
        const p = { name: g('name').value.trim(), note: g('note').value.trim(), months: [...months].sort((a, b) => a - b), color: color || undefined, plain: plainIcon || undefined };
        if (!p.name) return fail('Pon un nombre.', g('name'));
        const n = parseNum(amt.value); if (!(n > 0)) return fail(asset() ? 'Indica el dividendo por acción.' : 'Indica el importe.', amt);
        let lot = null, drip = null;
        if (asset()) {
          const q = hasLots ? old.shares : parseNum(g('sh').value), ret = parseNum(g('ret').value || '0'), ex = g('ex').value ? +g('ex').value : day;
          if (!(q > 0) && !hasLots) return fail('Indica cuántas acciones tienes.', g('sh'));
          if (!(ret >= 0 && ret < 100)) return fail('La retención debe estar entre 0 y 99.', g('ret'));
          if (!(Number.isInteger(ex) && ex >= 1 && ex <= 31)) return fail('El día de corte debe estar entre 1 y 31.', g('ex'));
          Object.assign(p, { ticker: g('tk').value.trim().toUpperCase(), cur: g('cur').value, ret, payDay: day, exDay: ex, exPrev: g('exp').checked, est: g('est').checked, extras });
          if (!hasLots) p.shares = q;
          drip = { on: g('drip').checked, price: parseNum(g('price').value) };
          if (drip.on && !(drip.price > 0)) return fail('Indica el precio por acción para calcular las reinversiones.', g('price'));
          if (g('bd')?.value) { const bp = parseNum(g('bp').value); lot = { date: g('bd').value, qty: q, ...(bp > 0 ? { price: bp } : {}) }; }
        } else {
          const from = g('from').value, to = g('to').value;
          if (once) { if (!from) return fail('Indica la fecha del cobro.', g('from')); const f = parseISO(from); Object.assign(p, { from, to: from, day: f.getDate(), months: [f.getMonth() + 1] }); }
          else { if (from && to && to < from) return fail('La fecha final es anterior a la inicial.', g('to')); if (old && isOneOff(old) && from && from === to) return fail('Cambia la fecha final o déjala vacía.', g('to')); Object.assign(p, { from, to, day }); }
          p.kind = type === 'int' ? 'interest' : undefined;
        }
        if (!once && !(Number.isInteger(day) && day >= 1 && day <= 31)) return fail('El día debe estar entre 1 y 31.', g('day'));
        if (!p.months.length) return fail('Elige al menos un mes.');
        const field = asset() ? 'perShare' : 'amount', back = !old || g('back').checked, nid = id || newId(asset() ? 'a' : 'b'), key = asset() ? 'assets' : 'banks';
        const text = JSON.stringify(p), drop = Object.keys(p).filter(k => p[k] === undefined);
        store.change(s => {
          let x = s[key].find(q => q.id === nid); const q = JSON.parse(text);
          if (!x) { if (old) return; x = { id: nid, active: true, [field]: n }; if (lot) x.lots = [{ ...lot }]; s[key].push(x); }
          if (drip) { settleDrip(s, x, today); if (old && (x.lots || []).length) { if (!hasLots && q.shares !== old.shares) setPosition(s, x, q.shares, 0, today); delete q.shares; } }
          drop.forEach(k => delete x[k]); Object.assign(x, q);
          if (drip) { if (drip.on) { x.drip = true; x.price = drip.price; x.dripFrom = x.dripFrom || today; } else { delete x.drip; delete x.dripFrom; } }
          if (back) { x[field] = n; if (old && amt.value !== amt0) delete x.hist; } else setForward(x, field, n, today);
        });
        sh.close(); toast(old ? 'Cambios guardados' : `${p.name} añadido`);
      };
    }
  });
}
function extraSheet(cb) {
  const sh = openSheet({ title: 'Pago extra', body: () => `<form class="fields">${fld('x-per', 'Por acción, bruto', dec)}${fld('x-pay', 'Fecha de pago', 'type="date"')}${fld('x-lab', 'Etiqueta', 'type="text" value="Suplementario"', '', 'f')}<p class="err full" role="alert"></p><button class="btn pri full">Añadir</button></form>`, mount: el => { $('form', el).onsubmit = e => { e.preventDefault(); const n = parseNum($('#x-per', el).value), p = $('#x-pay', el).value; if (!(n > 0) || !p) { $('.err', el).textContent = 'Indica el importe y la fecha.'; return; } cb({ perShare: n, pay: p, ex: p, label: $('#x-lab', el).value.trim() }); sh.close(); }; } });
}

/* ---------- selector de mes ---------- */
function monthSheet() {
  let y = ui.y;
  const sh = openSheet({
    title: 'Ir a un mes', body: () => `<div class="ynav"><button class="ib" data-yy="-1" aria-label="Año anterior">${icon('chevron-left')}</button><b class="n">${y}</b><button class="ib" data-yy="1" aria-label="Año siguiente">${icon('chevron-right')}</button></div><div class="pick">${MES.map((l, i) => `<button data-mm="${i + 1}" ${y === ui.y && i + 1 === ui.m ? 'aria-current="true"' : ''}>${cap(l)}<small class="n">${eur0(sum(eventsForMonth(store.s, y, i + 1)))}</small></button>`).join('')}</div><button class="btn" data-now>Volver al mes actual</button>`,
    mount: el => {
      $$('[data-yy]', el).forEach(b => b.onclick = () => { y = Math.min(2100, Math.max(2000, y + +b.dataset.yy)); const n = b.dataset.yy; sh.fill(); $(`[data-yy="${n}"]`, el).focus(); });
      $$('[data-mm]', el).forEach(b => b.onclick = () => { sh.close(); flipTo(y, +b.dataset.mm); });
      $('[data-now]', el).onclick = () => { sh.close(); const c = nowYM(); flipTo(c.y, c.m); };
    }
  });
}

/* ---------- ajustes ---------- */
const SYNC = { ok: ['Guardado en tu cuenta', 'Tus cambios se ven en todos tus dispositivos.'], wait: ['Guardando…', 'Conectando con tu cuenta.'], err: ['No se ha guardado', 'Este dispositivo no deja guardar los datos. Exporta una copia ahora para no perder los cambios.'], local: ['Guardado', 'Tus datos están solo en este dispositivo. Exporta una copia de vez en cuando: si borras la app, se borran con ella.'] };
function settingsSheet() {
  openSheet({
    live: true, title: 'Ajustes',
    body: () => `<div class="fd">Aspecto<div class="segs" id="mode">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, l]) => `<button data-v="${k}" aria-pressed="${prefs.get('mode', 'auto') === k}">${l}</button>`).join('')}</div></div>
      <form id="usdf" class="fields" style="align-items:end">${fld('usd', 'Un dólar en euros', `${dec} ${val(inputNum(store.s.settings.usd))}`)}<button class="btn" style="min-height:48px">Guardar</button></form>
      <section><h3 class="sec">Tus datos</h3><p class="mu sm" style="margin-bottom:12px"><b style="color:var(--ink)">${store.demo ? 'Demostración' : SYNC[store.status][0]}.</b> ${store.demo ? 'Son datos ficticios y no se guardan.' : SYNC[store.status][1]} No se conecta a tus bancos ni pide claves.</p>
      ${store.demo ? '<button class="btn w" data-act="demo">Salir de la demostración</button>' : `<div class="acts"><button class="btn" id="exp">${icon('download')}Exportar copia</button><button class="btn" id="imp">${icon('upload')}Importar copia</button></div><input type="file" id="impf" accept=".json,application/json" hidden>
      <div class="acts" style="margin-top:10px"><button class="btn" id="past">${icon('circle-check')}Confirmar pasados</button><button class="btn" data-act="demo">${icon('flask-conical')}Ver demostración</button></div><button class="btn bad w" id="wipe" style="margin-top:10px">${icon('trash-2')}Empezar de cero</button>`}<p class="err" role="alert" style="margin-top:8px"></p></section>
      <p class="mu sm">Los importes son previsiones calculadas con tus datos. No son asesoramiento financiero ni fiscal.</p>`,
    mount: el => {
      const err = $('section .err', el);
      $('#mode', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; prefs.set('mode', b.dataset.v); applyMode(); renderTop(); $$('#mode button', el).forEach(x => x.setAttribute('aria-pressed', x === b)); };
      $('#usdf', el).onsubmit = e => { e.preventDefault(); const n = parseNum($('#usd', el).value); if (!(n > 0 && n < 10)) { err.textContent = 'El tipo de cambio no es válido.'; return; } store.change(s => { s.settings.usd = n; }); toast('Tipo de cambio guardado'); };
      if (store.demo) return;
      $('#exp', el).onclick = async () => {
        const { updated, demo, ...rest } = store.s, text = JSON.stringify(rest, null, 1), name = `ingresos-pasivos-${TODAY}.json`;
        try { const dl = window.claude?.use && await window.claude.use('downloads'); if (dl) { await dl.save({ filename: name, data: text }); toast('Copia exportada'); return; } } catch (e) { if (/denied|declin|cancel|abort/i.test(`${e?.code} ${e?.name} ${e?.message}`)) return; }
        const file = new File([text], name, { type: 'application/json' });
        if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); toast('Copia exportada'); return; } catch (e) { if (e.name === 'AbortError') return; } }
        try { const u = URL.createObjectURL(file), a = Object.assign(document.createElement('a'), { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); toast('Copia exportada'); } catch (e) { err.textContent = 'Este navegador no permite exportar desde aquí.'; }
      };
      $('#imp', el).onclick = () => $('#impf', el).click();
      $('#impf', el).onchange = async e => {
        const f = e.target.files[0]; if (!f) return; let o; try { o = JSON.parse(await f.text()); } catch (x) {}
        const bad = validateBackup(o); if (bad) { err.textContent = bad; return; }
        const n = normalize(o); confirmSheet('Importar copia', `Se sustituirán tus datos actuales por ${pl(n.assets.length, 'activo', 'activos')} y ${pl(n.banks.length, 'banco o depósito', 'bancos y depósitos')}.`, 'Importar', () => { const b = JSON.parse(JSON.stringify(store.s)); store.replace(n); closeAll(); toast('Copia importada', () => store.replace(b)); });
      };
      $('#past', el).onclick = () => { const y = nowYM().y, ks = [y - 1, y].flatMap(k => yearEvents(store.s, k)).filter(e => e.date < TODAY && !e.done).map(e => e.key); if (!ks.length) return toast('Ya está todo confirmado'); saveUndo(`${pl(ks.length, 'cobro confirmado', 'cobros confirmados')}`, s => ks.forEach(k => { s.done[k] = 1; })); };
      $('#wipe', el).onclick = () => confirmSheet('Empezar de cero', 'Se borrarán todos tus activos, bancos, compras y cobros en este dispositivo. Exporta antes una copia si quieres conservarlos.', 'Borrar todo', () => { const b = JSON.parse(JSON.stringify(store.s)); store.replace(emptyState()); closeAll(); toast('Datos borrados', () => store.replace(b)); }, true);
    }
  });
}
function confirmSheet(title, text, yes, fn, bad) { const sh = openSheet({ title, body: () => `<p>${esc(text)}</p><div class="acts"><button class="btn" data-close>Cancelar</button><button class="btn ${bad ? 'bad' : 'pri'}" id="yes">${yes}</button></div>`, mount: el => { $('#yes', el).onclick = () => { sh.close(); fn(); }; } }); }
