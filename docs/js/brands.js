'use strict';
/* ============================================================
   brands.js · catálogo de marcas: reconocimiento, logotipo y color
   Para añadir una: una línea aquí y su trazado en marks.js (o un PNG en logos/)
   ============================================================ */

/* id, nombre, tipos (a = activo, b = banco, i = interés), fondo del icono, color de datos, reconocimiento, escala, ajustes iniciales */
const Q = [3, 6, 9, 12];
const BRANDS = [
  { id: 'sabadell', name: 'Banco Sabadell', on: 'bai', bg: '#006dff', re: /sabadell|^sab$/i, z: .8, pre: { ticker: 'SAB', cur: 'EUR' } },
  { id: 'bankinter', name: 'Bankinter', on: 'bi', bg: '#ff6a13', re: /bankinter/i, z: .72 },
  { id: 'deutsche', name: 'Deutsche Bank', on: 'bi', bg: '#0018a8', re: /deutsche/i, z: .6 },
  { id: 'ing', name: 'ING', on: 'bi', bg: '#ff6200', re: /\bing\b/i, z: .88 },
  { id: 'traderepublic', name: 'Trade Republic', on: 'ib', bg: '#101010', c: '#6f6f78', re: /trade ?republic/i, z: .56 },
  { id: 'abanca', name: 'Abanca', on: 'bi', bg: '#4a7bd8', re: /abanca/i, z: .84 },
  { id: 'imagin', name: 'imagin', on: 'bi', bg: '#0b0b0c', c: '#12b5a6', re: /imagin/i, z: .74 },
  { id: 'unicaja', name: 'Unicaja', on: 'bi', bg: '#0b8a43', re: /unicaja/i, z: .84 },
  { id: 'bbva', name: 'BBVA', on: 'bi', bg: '#001391', re: /bbva/i, z: .76 },
  { id: 'santander', name: 'Banco Santander', on: 'bi', bg: '#ec0000', re: /santander/i, z: .84 },
  { id: 'caixabank', name: 'CaixaBank', on: 'bi', bg: '#007eae', re: /caixa/i, z: .64 },
  { id: 'openbank', name: 'Openbank', on: 'bi', bg: '#e4002b', re: /openbank/i, z: .8 },
  { id: 'revolut', name: 'Revolut', on: 'ib', bg: '#191c1f', c: '#5b6cff', re: /revolut/i, z: .54 },
  { id: 'n26', name: 'N26', on: 'ib', bg: '#36a18b', re: /\bn26\b/i, z: .66 },
  { id: 'wise', name: 'Wise', on: 'ib', bg: '#9fe870', fg: '#163300', c: '#5fae2e', re: /^wise\b/i, z: .56 },
  { id: 'realty', name: 'Realty Income', on: 'a', bg: '#fff', c: '#e4343c', img: 'O', re: /realty|^o$/i, z: .8, pre: { ticker: 'O', cur: 'USD', months: ALL_MONTHS, payDay: 15, exDay: 31, exPrev: true } },
  { id: 'jpm', name: 'JPMorgan', on: 'a', bg: '#fff', c: '#0a5fc4', img: 'JPM', re: /jp ?morgan|^jgpi$|^jepi$|^jpm$/i, z: .74, cat: 'JPMorgan Global Equity Premium Income', short: 'JGPI', pre: { ticker: 'JGPI', cur: 'EUR', months: ALL_MONTHS, payDay: 30, exDay: 10, exPrev: false } },
  { id: 'vici', name: 'VICI Properties', on: 'a', bg: '#fff', c: '#8a7a55', img: 'VICI', re: /vici/i, z: .84, pre: { ticker: 'VICI', cur: 'USD', months: [1, 4, 7, 10], payDay: 7, exDay: 16, exPrev: true } },
  { id: 'main', name: 'Main Street Capital', on: 'a', bg: '#0c4a7d', img: 'MAIN', re: /main street|^main$/i, z: .8, pre: { ticker: 'MAIN', cur: 'USD', months: ALL_MONTHS, payDay: 15, exDay: 8, exPrev: false } },
  { id: 'ares', name: 'Ares Capital', on: 'a', bg: '#14233f', c: '#4d6fae', img: 'ARCC', re: /ares capital|^arcc$/i, z: .8, pre: { ticker: 'ARCC', cur: 'USD', months: Q, payDay: 30, exDay: 15, exPrev: false } },
  { id: 'agnc', name: 'AGNC Investment', on: 'a', bg: '#fff', c: '#3f78c2', img: 'AGNC', re: /agnc/i, z: .72, pre: { ticker: 'AGNC', cur: 'USD', months: ALL_MONTHS, payDay: 9, exDay: 31, exPrev: true } },
  { id: 'blackrock', name: 'iShares', on: 'a', bg: '#0b0b0b', c: '#7a7a82', img: 'BLK', re: /ishares|blackrock|^winc$/i, z: .84, cat: 'iShares World Equity High Income', short: 'WINC', pre: { ticker: 'WINC', cur: 'EUR', months: ALL_MONTHS, payDay: 1, exDay: 20, exPrev: true } },
  { id: 'cocacola', name: 'Coca-Cola', on: 'a', bg: '#fff', c: '#e61d2b', img: 'KO', re: /coca|^ko$/i, z: .88, pre: { ticker: 'KO', cur: 'USD', months: [4, 7, 10, 12], payDay: 15, exDay: 15, exPrev: false } },
  { id: 'apple', name: 'Apple', on: 'a', bg: '#101012', c: '#8b8b93', re: /^apple\b|^aapl$/i, z: .56, pre: { ticker: 'AAPL', cur: 'USD', months: [2, 5, 8, 11], payDay: 14, exDay: 10, exPrev: false } }
];
const SWATCHES = ['#0f7a58', '#1f6fd6', '#7a56d8', '#d6408c', '#e2553d', '#e08a1e', '#2a9db0', '#5b6470'];

function brandOf(name, ticker) {
  const n = String(name || '').trim(), t = String(ticker || '').trim();
  return BRANDS.find(b => (n && b.re.test(n)) || (t && b.on.includes('a') && b.re.test(t))) || null;
}
const srcBrand = s => s && !s.plain ? brandOf(s.name, s.ticker) : null;
function autoColor(name) { let h = 0; for (const c of String(name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return SWATCHES[h % SWATCHES.length]; }
const safeColor = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '';
const srcColor = s => { const b = srcBrand(s); return safeColor(s.color) || (b ? b.c || b.bg : autoColor(s.name)); };

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

/* Icono de una fuente: logotipo real o inicial sobre su color */
function tile(s, size = '') {
  const b = srcBrand(s);
  if (b) {
    const inner = b.img ? `<img src="logos/${b.img}.png" alt="" draggable="false">` : MARKS[b.id];
    return `<span class="tile ${size}${b.bg === '#fff' ? ' lt' : ''}" style="--bg:${b.bg};--fg:${b.fg || '#fff'};--z:${b.z}">${inner}</span>`;
  }
  return `<span class="tile ini ${size}" style="--bg:${srcColor(s)};--fg:#fff">${esc((String(s.name || '').trim()[0] || '?').toUpperCase())}</span>`;
}
