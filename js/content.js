// Всё содержимое сайта лежит в content.json. Этот файл читает его, проверяет и раскладывает по странице.
// Тексты вставляются ТОЛЬКО через textContent, поэтому в них нельзя спрятать код.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase-config.js';

export const LIMITS = { text: 300, long: 600, portfolio: 60, name: 60, desc: 200 };
const PATH_RE = /^(skins|cards)\/[A-Za-z0-9_\-]+(\/[A-Za-z0-9_\-]+)*\.(png|jpg)$/;
const UP_RE = /^u\/[A-Za-z0-9_\-]+\.(png|jpg)$/;   // файлы, загруженные через админку, лежат в хранилище Supabase

let overrides = {};   // в режиме предпросмотра: путь -> data:-адрес ещё не сохранённого файла
export const urlFor = p => overrides[p] || (UP_RE.test(p) && SUPABASE_URL ? SUPABASE_URL + '/storage/v1/object/public/site-files/' + p : p);
export const SB = { url: SUPABASE_URL, key: SUPABASE_ANON_KEY, on: !!(SUPABASE_URL && SUPABASE_ANON_KEY) };

const str = (v, d, max = LIMITS.text) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max) : d);
const int = (v, d, a, b) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : d; };
export const okPath = p => typeof p === 'string' && (PATH_RE.test(p) || UP_RE.test(p)) && !p.includes('..');

export const DEFAULT = {
  version: 1, telegram: 'closhany', channel: 'https://t.me/portfolio_closha',
  slots: { total: 8, taken: 0 }, heroSkin: 'skins/closha.png', t: {}, prices: [], portfolio: []
};

/** Приводит любые данные к безопасному виду: лишнее выбрасывается, плохое заменяется значением по умолчанию. */
export function sanitize(raw, base = DEFAULT) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const out = {
    version: 1,
    telegram: /^[A-Za-z0-9_]{4,32}$/.test(c.telegram || '') ? c.telegram : base.telegram,
    channel: /^https:\/\/t\.me\/[A-Za-z0-9_+\/\-]{2,64}$/.test(c.channel || '') ? c.channel : base.channel,
    slots: {}, heroSkin: okPath(c.heroSkin) ? c.heroSkin : base.heroSkin, t: {}, prices: [], portfolio: []
  };
  const total = int(c.slots && c.slots.total, base.slots.total, 1, 99);
  out.slots = { total, taken: int(c.slots && c.slots.taken, base.slots.taken, 0, total) };
  const ct = c.t && typeof c.t === 'object' ? c.t : {};
  for (const k of Object.keys(base.t)) out.t[k] = str(ct[k], base.t[k], k.includes('sub') || k.includes('note') || k.includes('hint') ? LIMITS.long : LIMITS.text);
  const pr = Array.isArray(c.prices) ? c.prices : [];
  out.prices = base.prices.map((b, i) => {
    const p = pr[i] || {};
    return { name: str(p.name, b.name, LIMITS.name) || b.name, desc: str(p.desc, b.desc, LIMITS.desc), cost: int(p.cost, b.cost, 0, 99999), skin: okPath(p.skin) ? p.skin : b.skin };
  });
  const po = Array.isArray(c.portfolio) ? c.portfolio : [];
  out.portfolio = po.slice(0, LIMITS.portfolio).filter(x => x && okPath(x.file)).map(x => {
    const r = { file: x.file, name: str(x.name, 'Работа', LIMITS.name) || 'Работа' };
    if (okPath(x.card)) r.card = x.card;
    return r;
  });
  return out;
}

export const fill = (tpl, vars) => String(tpl).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));

async function getJSON() {
  // сначала база (правки Клоши видны сразу), если она не настроена или не отвечает — файл content.json
  if (SB.on) {
    try {
      const ac = new AbortController(), tm = setTimeout(() => ac.abort(), 5000);
      const r = await fetch(SB.url + '/rest/v1/site_content?id=eq.1&select=content', { headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key }, cache: 'no-store', signal: ac.signal });
      clearTimeout(tm);
      if (r.ok) { const rows = await r.json(); if (Array.isArray(rows) && rows[0] && rows[0].content) return rows[0].content; }
    } catch (e) { /* упадём на content.json */ }
  }
  const r = await fetch('content.json?v=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('content.json: ' + r.status);
  return r.json();
}
export { getJSON };

/** Безопасная версия любого content.json: всё некорректное заменяется значениями по умолчанию */
export const normalize = j => {
  j = j && typeof j === 'object' ? j : {};
  const prices = (Array.isArray(j.prices) ? j.prices : []).slice(0, 12).map(p => ({ name: str(p && p.name, 'Товар', LIMITS.name), desc: str(p && p.desc, '', LIMITS.desc), cost: int(p && p.cost, 0, 0, 99999), skin: okPath(p && p.skin) ? p.skin : '' }));
  const t = {}; for (const k of Object.keys(j.t && typeof j.t === 'object' ? j.t : {})) if (typeof j.t[k] === 'string') t[k] = j.t[k];
  return sanitize(j, { ...DEFAULT, slots: { ...DEFAULT.slots }, t, prices });
};
const withBase = normalize;

/** Загружает содержимое. В окне предпросмотра админки ждёт черновик через postMessage. */
export function loadContent() {
  const preview = /[?&]preview=1/.test(location.search) && window.parent !== window;
  if (preview) {
    return new Promise(res => {
      window.addEventListener('message', function on(e) {
        if (e.origin !== location.origin || !e.data || e.data.type !== 'draft') return;
        window.removeEventListener('message', on);
        overrides = e.data.overrides || {};
        res(withBase(e.data.content));
      });
      parent.postMessage({ type: 'ready' }, location.origin);
    });
  }
  return getJSON().then(withBase);
}

/** Раскладывает тексты по элементам с data-t */
export function applyTexts(c) {
  document.querySelectorAll('[data-t]').forEach(el => {
    const v = c.t[el.dataset.t];
    if (typeof v === 'string') el.textContent = v;
  });
  if (c.t.title) document.title = c.t.title;
  const nick = '@' + c.telegram, tg = 'https://t.me/' + c.telegram;
  const set = (id, fn) => { const e = document.getElementById(id); if (e) fn(e); };
  set('factNick', e => { e.textContent = nick; });
  set('footNick', e => { e.textContent = nick; e.href = tg; });
  set('footCh', e => { e.href = c.channel; });
  set('moreLink', e => { e.href = c.channel; });
  const pic = document.getElementById('cardPic'); if (pic) pic.href = c.channel;
  const cards = [...document.querySelectorAll('.price')];
  cards.forEach((el, i) => {
    const p = c.prices[i]; if (!p) return;
    el.dataset.name = p.name; el.dataset.cost = String(p.cost); el.dataset.skin = urlFor(p.skin);
    el.querySelector('[data-pn]').textContent = p.name;
    el.querySelector('[data-pd]').textContent = p.desc;
    el.querySelector('[data-pc]').textContent = p.cost + ' ₽';
  });
}

export function slotsText(c) {
  const free = c.slots.total - c.slots.taken;
  return fill(free > 0 ? c.t['slots.line'] : c.t['slots.full'], { taken: c.slots.taken, total: c.slots.total, free });
}
