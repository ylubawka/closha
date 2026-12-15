// Админка: правит content.json и картинки прямо в репозитории сайта через GitHub API.
// Без ключа с правом записи в репозиторий тут ничего изменить нельзя, а сам сайт ничего изменить не умеет.
import * as THREE from 'three';
import { loadTex, buildSkin, makeRenderer } from './skin.js';
import { sanitize, normalize, okPath, LIMITS, fill, DEFAULT, urlFor, SB, getJSON } from './content.js';

/* ---------- мелочи ---------- */
const $ = s => document.querySelector(s);
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k in e && k !== 'list' && k !== 'form') { try { e[k] = v; } catch (_) { e.setAttribute(k, v); } }
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const clone = o => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const rid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const plural = (n, a, b, c) => { const m = n % 100, d = n % 10; return (m > 10 && m < 15) ? c : d === 1 ? a : (d >= 2 && d <= 4) ? b : c; };

function toast(msg, opts = {}) {
  const box = $('#toastBox'); box.replaceChildren();
  const t = h('div', { class: 'toast' + (opts.bad ? ' bad' : ''), role: 'status' }, h('span', { text: msg }));
  if (opts.action) t.append(h('button', { type: 'button', text: opts.action[0], onclick: () => { opts.action[1](); t.remove(); } }));
  box.append(t);
  clearTimeout(toast.t); toast.t = setTimeout(() => t.remove(), opts.ms || 5000);
}

function modal(build) {
  const layer = $('#layer');
  const back = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true' });
  const close = () => { back.remove(); document.removeEventListener('keydown', esc); if (modal.onClose) { modal.onClose(); modal.onClose = null; } };
  const esc = e => { if (e.key === 'Escape') close(); };
  back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', esc);
  back.append(build(close)); layer.append(back);
  const f = back.querySelector('button,input'); if (f) f.focus();
  return close;
}

/* ---------- Supabase: вход по почте и паролю, без каких-либо ключей GitHub ---------- */
const AUTH = { access: '', refresh: '', email: '' };
const msgFor = (status, body) => {
  if (status === 400 && /invalid/i.test(JSON.stringify(body || {}))) return 'Неверная почта или пароль.';
  if (status === 401) return 'Сессия закончилась. Войди заново.';
  if (status === 403) return 'У этого аккаунта нет права менять сайт.';
  if (status === 429) return 'Слишком много попыток. Подожди минуту.';
  if (status === 413) return 'Файл слишком большой.';
  return 'Сервер ответил ошибкой ' + status + '.';
};
async function sb(path, opt = {}, retry = true) {
  let r;
  try {
    r = await fetch(SB.url + path, { ...opt, headers: { apikey: SB.key, Authorization: 'Bearer ' + (AUTH.access || SB.key), ...(opt.json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(opt.headers || {}) }, body: opt.json !== undefined ? JSON.stringify(opt.json) : opt.body });
  } catch (e) { const er = new Error('Нет связи с сервером. Проверь интернет и попробуй ещё раз.'); er.net = true; throw er; }
  if (r.status === 401 && retry && AUTH.refresh && !path.startsWith('/auth/')) { await refresh(); return sb(path, opt, false); }
  let body = null; const ct = r.headers.get('content-type') || '';
  if (r.status !== 204) { try { body = ct.includes('json') ? await r.json() : await r.text(); } catch (e) {} }
  if (!r.ok) { const er = new Error(msgFor(r.status, body)); er.status = r.status; throw er; }
  return body;
}
function setSession(d) { AUTH.access = d.access_token; AUTH.refresh = d.refresh_token; AUTH.email = (d.user && d.user.email) || AUTH.email; }
async function refresh() {
  const d = await sb('/auth/v1/token?grant_type=refresh_token', { method: 'POST', json: { refresh_token: AUTH.refresh } }, false);
  setSession(d); keepSession();
}
function keepSession() {
  try { const st = JSON.parse(localStorage.getItem('closhaSess') || 'null') ? localStorage : (remember ? localStorage : sessionStorage); localStorage.removeItem('closhaSess'); sessionStorage.removeItem('closhaSess'); st.setItem('closhaSess', JSON.stringify({ r: AUTH.refresh, e: AUTH.email })); } catch (e) {}
}
let remember = false;

/* ---------- состояние ---------- */
const S = {
  saved: null,       // что сейчас на сайте
  draft: null,       // что редактируется
  ver: null,         // updated_at строки в базе в момент загрузки
  files: new Map(),  // новые файлы: путь -> { buf, type, url, size }
  keep: new Map(),   // уже сохранённые, но ещё не опубликованные GitHub'ом файлы: путь -> адрес для показа
  tab: 'price', undo: []
};
const urlOf = p => (S.files.get(p) || {}).url || S.keep.get(p) || urlFor(p);
const clean = c => sanitize(c, S.saved || DEFAULT);

/* ---------- схема текстов ---------- */
const GROUPS = [
  ['Главный экран', [
    ['hero.note', 'Маленькая надпись над именем'], ['hero.title', 'Имя (большая надпись)'], ['hero.sub', 'Описание', 'area'],
    ['hero.btn1', 'Кнопка 1'], ['hero.btn2', 'Кнопка 2'], ['nav.works', 'Меню: работы'], ['nav.prices', 'Меню: цены'], ['frog.text', 'Что говорит лягушка']]],
  ['Портфолио', [['portfolio.title', 'Заголовок'], ['portfolio.note', 'Подсказка под заголовком', 'area'], ['portfolio.more', 'Ссылка на канал']]],
  ['Цены и условия', [
    ['prices.title', 'Заголовок'], ['facts.term.label', 'Срок: название'], ['facts.term.value', 'Срок: что написано'],
    ['facts.edits.label', 'Правки: название'], ['facts.edits.value', 'Правки: что написано'],
    ['facts.order.label', 'Заказ: название'], ['facts.order.value', 'Заказ: текст перед ником (ник добавится сам)']]],
  ['Слоты', [
    ['slots.line', 'Надпись, когда есть места', 'text', ['{taken}', '{total}', '{free}']],
    ['slots.full', 'Надпись, когда мест нет', 'text', ['{taken}', '{total}']],
    ['slots.noteTail', 'Дописка в разделе «Цены»']]],
  ['Покупка', [
    ['buy.hint', 'Подсказка, пока ничего не выбрано', 'area'],
    ['buy.selected', 'Надпись после выбора', 'text', ['{name}', '{cost}']],
    ['buy.btn', 'Кнопка «Купить»'],
    ['msg.default', 'Сообщение в Telegram (без выбора)', 'area'],
    ['msg.item', 'Сообщение в Telegram (с выбором)', 'area', ['{name}', '{cost}']]]],
  ['Низ страницы и прочее', [
    ['footer.text', 'Подпись внизу'], ['footer.portfolio', 'Ссылка внизу на портфолио'],
    ['intro.caption', 'Подпись в заставке'], ['title', 'Название вкладки браузера']]]
];
const LABEL = Object.fromEntries(GROUPS.flatMap(g => g[1].map(f => [f[0], f[1]])));

/* ---------- файлы ---------- */
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Не получилось открыть картинку.')); i.src = src; });

async function readSkin(file) {
  const buf = await file.arrayBuffer(), u = new Uint8Array(buf);
  if (!(u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47)) throw new Error('«' + file.name + '»: нужен файл PNG.');
  if (u.length > 300 * 1024) throw new Error('«' + file.name + '»: файл слишком большой для скина.');
  const url = URL.createObjectURL(new Blob([buf], { type: 'image/png' }));
  const img = await loadImg(url);
  if (img.naturalWidth !== 64 || img.naturalHeight !== 64) { URL.revokeObjectURL(url); throw new Error('«' + file.name + '»: скин должен быть 64×64 пикселя, а тут ' + img.naturalWidth + '×' + img.naturalHeight + '.'); }
  return { buf, type: 'image/png', url, size: u.length };
}
async function readCard(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('«' + file.name + '»: нужна картинка PNG, JPG или WebP.');
  const src = URL.createObjectURL(file), img = await loadImg(src);
  const k = Math.min(1, 1280 / img.naturalWidth), w = Math.round(img.naturalWidth * k), hh = Math.round(img.naturalHeight * k);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
  const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, hh); x.drawImage(img, 0, 0, w, hh);
  URL.revokeObjectURL(src);
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', .86));
  if (blob.size > 900 * 1024) throw new Error('«' + file.name + '»: картинка получилась слишком тяжёлой.');
  const buf = await blob.arrayBuffer();
  return { buf, type: 'image/jpeg', url: URL.createObjectURL(blob), size: blob.size };
}
const baseName = f => f.name.replace(/\.[^.]+$/, '').replace(/\s*\(\d+\)\s*$/, '').replace(/[_]+/g, ' ').trim().slice(0, LIMITS.name) || 'Работа';
function pick(accept, multiple, cb) {
  const i = h('input', { type: 'file', accept, multiple });
  i.addEventListener('change', () => { if (i.files.length) cb([...i.files]); });
  i.click();
}

/* миниатюра: лицо и тело скина обычным 2D-холстом (без WebGL) */
function thumb(src) {
  const cv = h('canvas', { width: 16, height: 32 });
  loadImg(src).then(img => {
    const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
    const p = (a, b, w, hh, dx, dy) => x.drawImage(img, a, b, w, hh, dx, dy, w, hh);
    p(8, 8, 8, 8, 4, 0); p(20, 20, 8, 12, 4, 8); p(44, 20, 4, 12, 0, 8); p(36, 52, 4, 12, 12, 8); p(4, 20, 4, 12, 4, 20); p(20, 52, 4, 12, 8, 20);
    p(40, 8, 8, 8, 4, 0); p(20, 36, 8, 12, 4, 8); p(44, 36, 4, 12, 0, 8); p(52, 52, 4, 12, 12, 8); p(4, 36, 4, 12, 4, 20); p(4, 52, 4, 12, 8, 20);
  }).catch(() => { cv.getContext('2d').fillStyle = '#7a2a1a'; cv.getContext('2d').fillRect(0, 0, 16, 32); });
  return cv;
}
const thBtn = (src, title, small) => h('button', { class: 'th' + (small ? ' th--sm' : ''), type: 'button', title: 'Посмотреть в 3D', 'aria-label': 'Посмотреть в 3D: ' + title, onclick: () => view3d(src, title) }, thumb(src));

/* ---------- 3D-просмотр ---------- */
function view3d(src, title) {
  let raf = 0, renderer;
  modal.onClose = () => { cancelAnimationFrame(raf); if (renderer) { renderer.dispose(); renderer.forceContextLoss(); } };
  modal(close => {
    const cv = h('canvas', { 'aria-label': '3D-скин, можно крутить' });
    const box = h('div', { class: 'viewer' }, cv, h('p', {}, h('span', { text: title }), h('button', { class: 'b b--sm', type: 'button', text: 'Закрыть', onclick: close })));
    requestAnimationFrame(async () => {
      try {
        const tex = await loadTex(src);
        renderer = makeRenderer(cv);
        const w = cv.clientWidth, hh = cv.clientHeight; renderer.setSize(w, hh, false);
        const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, w / hh, 10, 600); cam.position.set(0, 16, 85); cam.lookAt(0, 16, 0);
        const g = new THREE.Group(), skin = buildSkin(tex, false); skin.position.y = 0; g.add(skin); g.position.y = 0; scene.add(g);
        let ry = -.5, rx = .1, drag = null, auto = true;
        cv.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; auto = false; cv.setPointerCapture(e.pointerId); });
        cv.addEventListener('pointermove', e => { if (!drag) return; ry += (e.clientX - drag[0]) * .01; rx = Math.max(-1.2, Math.min(1.2, rx + (e.clientY - drag[1]) * .008)); drag = [e.clientX, e.clientY]; });
        cv.addEventListener('pointerup', () => { drag = null; });
        const loop = () => { if (auto) ry += .01; g.rotation.set(rx, ry, 0); renderer.render(scene, cam); raf = requestAnimationFrame(loop); };
        loop();
      } catch (e) { toast('Не получилось показать скин в 3D.', { bad: true }); close(); }
    });
    return box;
  });
}

/* ---------- изменения ---------- */
function diff() {
  const a = S.saved, b = clean(S.draft), out = [];
  for (const k of Object.keys(a.t)) if (a.t[k] !== b.t[k]) out.push('Текст: «' + (LABEL[k] || k) + '»');
  if (a.telegram !== b.telegram) out.push('Telegram-ник');
  if (a.channel !== b.channel) out.push('Ссылка на канал');
  if (a.heroSkin !== b.heroSkin) out.push('Скин на главном экране');
  if (a.slots.taken !== b.slots.taken) out.push('Занято слотов: ' + a.slots.taken + ' → ' + b.slots.taken);
  if (a.slots.total !== b.slots.total) out.push('Всего слотов: ' + a.slots.total + ' → ' + b.slots.total);
  a.prices.forEach((p, i) => {
    const q = b.prices[i];
    ['name', 'desc', 'cost', 'skin'].forEach(k => { if (p[k] !== q[k]) out.push('Цены, «' + p.name + '»: ' + ({ name: 'название', desc: 'описание', cost: 'цена ' + p.cost + ' → ' + q.cost, skin: 'скин' })[k]); });
  });
  const af = new Map(a.portfolio.map(x => [x.file, x])), bf = new Map(b.portfolio.map(x => [x.file, x]));
  for (const [f, x] of af) if (!bf.has(f)) out.push('Удалено из портфолио: «' + x.name + '»');
  for (const [f, x] of bf) {
    const o = af.get(f);
    if (!o) out.push('Добавлено в портфолио: «' + x.name + '»');
    else { if (o.name !== x.name) out.push('Название работы: «' + o.name + '» → «' + x.name + '»'); if ((o.card || '') !== (x.card || '')) out.push('Картинка-превью у «' + x.name + '»'); }
  }
  const common = a.portfolio.filter(x => bf.has(x.file)).map(x => x.file), common2 = b.portfolio.filter(x => af.has(x.file)).map(x => x.file);
  if (!same(common, common2)) out.push('Порядок работ в портфолио');
  return out;
}
let dirtyCache = [];
function refreshDock() {
  dirtyCache = S.saved ? diff() : [];
  const n = dirtyCache.length, st = $('#dockSt');
  st.className = 'dock__st' + (n ? ' dirty' : '');
  st.replaceChildren(n ? n + ' ' + plural(n, 'изменение', 'изменения', 'изменений') + ' не сохранено' : 'Всё сохранено', h('small', { text: n ? 'Пока не нажмёшь «Сохранить», на сайте ничего не поменяется' : 'Сайт показывает ровно то, что здесь' }));
  $('#saveBtn').disabled = !n; $('#undoAll').disabled = !n;
  const t = document.querySelector('.tab[data-tab="port"]'); if (t) { const m = dirtyCache.filter(x => /портфолио|работ|превью/i.test(x)).length; t.querySelector('i')?.remove(); if (m) t.append(h('i', { text: m })); }
}
addEventListener('beforeunload', e => { if (dirtyCache.length) { e.preventDefault(); e.returnValue = ''; } });

function changed() { refreshDock(); if (S.tab === 'view') pvDirty = true; }

/* ---------- вкладка: слоты и цены ---------- */
function stepper(get, set, min, max, after) {
  const out = h('output', { text: get() });
  const minus = h('button', { type: 'button', 'aria-label': 'Меньше', text: '−', onclick: () => { set(get() - 1); after(); } });
  const plus = h('button', { type: 'button', 'aria-label': 'Больше', text: '+', onclick: () => { set(get() + 1); after(); } });
  const el = h('div', { class: 'step' }, minus, out, plus);
  el.sync = () => { out.textContent = get(); minus.disabled = get() <= min(); plus.disabled = get() >= max(); };
  el.sync();
  return el;
}
function paneSlots() {
  const d = S.draft, pill = h('div', { class: 'pill' });
  const after = () => {
    const c = clean(d), free = c.slots.total - c.slots.taken;
    pill.textContent = 'На сайте: ' + fill(free > 0 ? c.t['slots.line'] : c.t['slots.full'], { taken: c.slots.taken, total: c.slots.total, free });
    s1.sync(); s2.sync(); changed();
  };
  const s1 = stepper(() => d.slots.taken, v => { d.slots.taken = Math.max(0, Math.min(d.slots.total, v)); }, () => 0, () => d.slots.total, after);
  const s2 = stepper(() => d.slots.total, v => { d.slots.total = Math.max(1, Math.min(99, v)); if (d.slots.taken > d.slots.total) d.slots.taken = d.slots.total; }, () => 1, () => 99, after);
  { const c = clean(d), free = c.slots.total - c.slots.taken; pill.textContent = 'На сайте: ' + fill(free > 0 ? c.t['slots.line'] : c.t['slots.full'], { taken: c.slots.taken, total: c.slots.total, free }); }
  return h('div', { class: 'sec' }, h('h2', { text: 'Слоты' }), h('p', { class: 'lead', text: 'Сколько заказов сейчас взято. Это число видно на главном экране и в разделе «Цены».' }),
    h('div', { class: 'slots' }, h('div', {}, h('label', { text: 'Заняты' }), s1), h('div', {}, h('label', { text: 'Всего мест' }), s2)), pill);
}
function priceCard(i) {
  const p = S.draft.prices[i], o = S.saved.prices[i];
  const card = h('div', { class: 'pc' });
  const mark = () => card.classList.toggle('changed', !same(clean(S.draft).prices[i], o));
  const field = (label, key, type, extra = {}) => {
    const inp = type === 'area' ? h('textarea', { class: 'in', maxLength: LIMITS.desc, rows: 3 }) : h('input', { class: 'in', type: type === 'num' ? 'text' : 'text', inputMode: type === 'num' ? 'numeric' : 'text', maxLength: extra.max || LIMITS.name });
    inp.value = p[key];
    inp.addEventListener('input', () => {
      if (type === 'num') { const v = inp.value.replace(/\D/g, '').slice(0, 5); if (v !== inp.value) inp.value = v; p[key] = v === '' ? 0 : +v; }
      else p[key] = inp.value;
      inp.classList.toggle('changed', String(clean(S.draft).prices[i][key]) !== String(o[key]));
      mark(); changed();
    });
    inp.classList.toggle('changed', String(p[key]) !== String(o[key]));
    return h('label', { class: 'f' }, h('span', {}, label, extra.em ? h('em', { text: ' ' + extra.em }) : ''), inp);
  };
  const th = h('div', {}), draw = () => { th.replaceChildren(thBtn(urlOf(p.skin), p.name, false)); };
  draw();
  const up = h('button', { class: 'b b--sm', type: 'button', text: 'Заменить скин', onclick: () => pick('image/png', false, async fs => {
    try { const f = await readSkin(fs[0]); const path = 'u/p' + rid() + '.png'; S.files.set(path, f); p.skin = path; draw(); mark(); changed(); toast('Скин заменён — пока только здесь'); } catch (e) { toast(e.message, { bad: true, ms: 7000 }); }
  }) });
  card.append(h('div', { class: 'pc__top' }, th, h('div', { style: 'flex:1' }, up, h('p', { class: 'hint', text: 'Чёрный скин на карточке цены. PNG 64×64.' }))),
    field('Название', 'name', 'text'), field('Описание', 'desc', 'area'), field('Цена', 'cost', 'num', { em: '(в рублях, только цифры)', max: 5 }));
  mark(); return card;
}
function panePrice() {
  const wrap = h('div', {});
  wrap.append(paneSlots(), h('div', { class: 'sec' }, h('h2', { text: 'Цены' }), h('p', { class: 'lead', text: 'Четыре карточки в разделе «Цены»: название, описание, цена и скин на картинке.' }), h('div', { class: 'pgrid' }, [0, 1, 2, 3].filter(i => S.draft.prices[i]).map(priceCard))));
  return wrap;
}

/* ---------- вкладка: портфолио ---------- */
function paneList() {
  const d = S.draft, saved = new Set(S.saved.portfolio.map(x => x.file));
  const list = h('div', { class: 'rows' });
  const move = (i, to) => { const [x] = d.portfolio.splice(i, 1); d.portfolio.splice(Math.max(0, Math.min(d.portfolio.length, to)), 0, x); draw(); changed(); };
  const remove = i => {
    const [x] = d.portfolio.splice(i, 1); draw(); changed();
    toast('Удалено: «' + x.name + '»', { ms: 9000, action: ['Вернуть', () => { d.portfolio.splice(Math.min(i, d.portfolio.length), 0, x); draw(); changed(); }] });
  };
  function draw() {
    cnt.textContent = d.portfolio.length + ' ' + plural(d.portfolio.length, 'работа', 'работы', 'работ') + ' · максимум ' + LIMITS.portfolio;
    addBtn.disabled = d.portfolio.length >= LIMITS.portfolio;
    list.replaceChildren(...(d.portfolio.length ? d.portfolio.map((x, i) => {
      const name = h('input', { class: 'in', maxLength: LIMITS.name, 'aria-label': 'Название работы ' + (i + 1), placeholder: 'Ник автора или название' });
      name.value = x.name;
      name.addEventListener('input', () => { x.name = name.value; changed(); });
      const card = h('div', { class: 'row__card' });
      const drawCard = () => {
        card.replaceChildren();
        if (x.card) card.append(h('img', { src: urlOf(x.card), alt: 'Превью', onclick: () => view2d(urlOf(x.card), x.name) }), h('button', { class: 'b b--sm', type: 'button', text: 'Убрать превью', onclick: () => { delete x.card; drawCard(); changed(); } }));
        else card.append(h('span', { text: 'Без картинки-превью' }));
        card.append(h('button', { class: 'b b--sm', type: 'button', text: x.card ? 'Заменить' : 'Добавить превью', onclick: () => pick('image/png,image/jpeg,image/webp', false, async fs => { try { const f = await readCard(fs[0]); const p = 'u/c' + rid() + '.jpg'; S.files.set(p, f); x.card = p; drawCard(); changed(); } catch (e) { toast(e.message, { bad: true, ms: 7000 }); } }) }));
      };
      drawCard();
      const isNew = !saved.has(x.file);
      return h('div', { class: 'row' + (isNew ? ' new' : '') },
        thBtn(urlOf(x.file), x.name, true),
        h('div', { class: 'row__main' }, name, h('div', { class: 'row__meta' }, isNew ? h('span', { class: 'hint', style: 'margin:0;color:var(--accent);font-weight:800', text: 'новая' }) : '', card)),
        h('div', { class: 'row__acts' },
          h('div', { class: 'pair' },
            h('button', { class: 'b b--sm b--ic', type: 'button', text: '↑', title: 'Выше', 'aria-label': 'Выше', disabled: i === 0, onclick: () => move(i, i - 1) }),
            h('button', { class: 'b b--sm b--ic', type: 'button', text: '↓', title: 'Ниже', 'aria-label': 'Ниже', disabled: i === d.portfolio.length - 1, onclick: () => move(i, i + 1) }),
            h('button', { class: 'b b--sm', type: 'button', text: 'В начало', disabled: i === 0, onclick: () => move(i, 0) })),
          h('button', { class: 'b b--sm b--bad', type: 'button', text: 'Удалить', onclick: () => remove(i) })));
    }) : [h('div', { class: 'empty', text: 'Портфолио пустое. Добавь первый скин — и он появится на сайте.' })]));
  }
  const cnt = h('p', { class: 'hint', style: 'margin:0' });
  const add = async fs => {
    const room = LIMITS.portfolio - d.portfolio.length; let ok = 0;
    for (const f of fs.slice(0, Math.max(0, room))) {
      try { const r = await readSkin(f); const path = 'u/s' + rid() + '.png'; S.files.set(path, r); d.portfolio.push({ file: path, name: baseName(f) }); ok++; }
      catch (e) { toast(e.message, { bad: true, ms: 8000 }); }
    }
    if (fs.length > room) toast('Больше ' + LIMITS.portfolio + ' работ не поместится.', { bad: true });
    if (ok) { draw(); changed(); if (ok) toast('Добавлено: ' + ok + '. Не забудь нажать «Сохранить».'); }
  };
  const addBtn = h('button', { class: 'b b--go', type: 'button', text: '+ Добавить скины', onclick: () => pick('image/png', true, add) });
  const drop = h('div', { class: 'drop', text: 'Или перетащи сюда PNG-файлы (можно сразу несколько)' });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => add([...e.dataTransfer.files]));
  draw();
  return h('div', { class: 'sec' }, h('h2', { text: 'Портфолио' }), h('p', { class: 'lead', text: 'Нажми на картинку скина, чтобы покрутить его в 3D. Удалённое можно вернуть, пока не нажата кнопка «Сохранить».' }), list, h('div', { class: 'add' }, addBtn, cnt), drop);
}
function view2d(src, title) {
  modal(close => h('div', { class: 'viewer', style: 'width:min(900px,100%)' }, h('img', { src, alt: title, style: 'width:100%;display:block' }), h('p', {}, h('span', { text: title }), h('button', { class: 'b b--sm', type: 'button', text: 'Закрыть', onclick: close }))));
}

/* ---------- вкладка: тексты ---------- */
function paneText() {
  const d = S.draft, o = S.saved, wrap = h('div', {});
  const field = (key, label, kind = 'text', chips = []) => {
    const inp = kind === 'area' ? h('textarea', { class: 'in', rows: 3 }) : h('input', { class: 'in', type: 'text' });
    inp.maxLength = kind === 'area' ? LIMITS.long : LIMITS.text; inp.value = d.t[key];
    const mark = () => inp.classList.toggle('changed', d.t[key] !== o.t[key]);
    inp.addEventListener('input', () => { d.t[key] = inp.value; mark(); changed(); });
    mark();
    const box = h('label', { class: 'f' }, h('span', { text: label }), inp);
    if (chips.length) box.append(h('div', { class: 'chips' }, h('span', { class: 'hint', style: 'margin:0', text: 'Вставить:' }), chips.map(c => h('button', { class: 'chip', type: 'button', text: c, onclick: e => { e.preventDefault(); const a = inp.selectionStart ?? inp.value.length; inp.setRangeText(c, a, inp.selectionEnd ?? a, 'end'); inp.dispatchEvent(new Event('input')); inp.focus(); } }))));
    return box;
  };
  // скин клоши
  const th = h('div', {}), drawH = () => th.replaceChildren(thBtn(urlOf(d.heroSkin), 'Скин на главном экране', false));
  drawH();
  wrap.append(h('div', { class: 'sec' }, h('h2', { text: 'Скин на главном экране' }),
    h('div', { class: 'pc__top' }, th, h('div', { style: 'flex:1' }, h('button', { class: 'b b--sm', type: 'button', text: 'Заменить скин', onclick: () => pick('image/png', false, async fs => { try { const f = await readSkin(fs[0]); const p = 'u/h' + rid() + '.png'; S.files.set(p, f); d.heroSkin = p; drawH(); changed(); toast('Скин заменён — пока только здесь'); } catch (e) { toast(e.message, { bad: true, ms: 7000 }); } }) }), h('p', { class: 'hint', text: 'Он крутится на главном экране и в заставке. PNG 64×64.' })))));
  // контакты
  const tg = h('input', { class: 'in', maxLength: 32, autocapitalize: 'none', spellcheck: false }), tgH = h('p', { class: 'hint' });
  tg.value = d.telegram;
  const chIn = h('input', { class: 'in', maxLength: 70, autocapitalize: 'none', spellcheck: false }), chH = h('p', { class: 'hint' });
  chIn.value = d.channel;
  const vt = () => { const ok = /^[A-Za-z0-9_]{4,32}$/.test(tg.value); tg.classList.toggle('bad', !ok); tg.classList.toggle('changed', ok && tg.value !== o.telegram); tgH.className = 'hint' + (ok ? '' : ' bad'); tgH.textContent = ok ? 'Кнопка «Купить» откроет t.me/' + tg.value : 'Только латинские буквы, цифры и _ (от 4 до 32), без @'; if (ok) d.telegram = tg.value; };
  const vc = () => { const ok = /^https:\/\/t\.me\/[A-Za-z0-9_+\/\-]{2,64}$/.test(chIn.value); chIn.classList.toggle('bad', !ok); chIn.classList.toggle('changed', ok && chIn.value !== o.channel); chH.className = 'hint' + (ok ? '' : ' bad'); chH.textContent = ok ? 'Ссылка «Больше работ в канале» и картинки-превью ведут сюда' : 'Ссылка должна начинаться с https://t.me/'; if (ok) d.channel = chIn.value; };
  tg.addEventListener('input', () => { vt(); changed(); }); chIn.addEventListener('input', () => { vc(); changed(); }); vt(); vc();
  wrap.append(h('div', { class: 'sec' }, h('h2', { text: 'Контакты' }), h('div', { class: 'cols' }, h('label', { class: 'f' }, h('span', { text: 'Telegram для заказов (без @)' }), tg, tgH), h('label', { class: 'f' }, h('span', { text: 'Ссылка на канал с портфолио' }), chIn, chH))));
  for (const [name, fields] of GROUPS) wrap.append(h('div', { class: 'sec' }, h('h2', { text: name }), h('div', { class: 'cols' }, fields.map(f => field(f[0], f[1], f[2] || 'text', f[3] || [])))));
  return wrap;
}

/* ---------- вкладка: как выглядит ---------- */
let pvDirty = true, pvMode = 'phone', pvFrame = null;
function paneView() {
  const stage = h('div', { class: 'stage' }), box = h('div', { class: 'stagebox' });
  stage.append(box);
  const dims = () => pvMode === 'phone' ? [390, 780] : [1280, 800];
  const build = () => {
    pvDirty = false; box.replaceChildren();
    const [w, hh] = dims(), avail = Math.min(stage.clientWidth || 600, 980) - 36, k = Math.min(1, avail / w);
    const dev = h('div', { class: 'dev dev--' + pvMode, style: 'width:' + w + 'px;height:' + hh + 'px;transform:scale(' + k + ');margin-bottom:' + (-(hh * (1 - k))) + 'px;margin-right:' + (-(w * (1 - k))) + 'px' });
    pvFrame = h('iframe', { src: 'index.html?preview=1', title: 'Предпросмотр сайта', loading: 'eager' });
    dev.append(pvFrame); box.append(dev);
  };
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Устройство' });
  const mk = (id, text) => h('button', { type: 'button', text, 'aria-pressed': String(pvMode === id), onclick: () => { pvMode = id; seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === pvMode))); build(); } });
  const b1 = mk('phone', 'Телефон'), b2 = mk('pc', 'Компьютер'); b1.dataset.m = 'phone'; b2.dataset.m = 'pc'; seg.append(b1, b2);
  const top = h('div', { class: 'pv-top' }, seg, h('button', { class: 'b', type: 'button', text: 'Обновить', onclick: build }));
  requestAnimationFrame(build);
  return h('div', {}, h('div', { class: 'sec' }, h('h2', { text: 'Как выглядит сайт' }), h('p', { class: 'lead', text: 'Это сайт с твоими правками, ещё не сохранёнными. Заставка тут пропущена. Нажми «Обновить» после новых правок.' }), top, stage));
}
addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || e.data.type !== 'ready' || !pvFrame || e.source !== pvFrame.contentWindow) return;
  const overrides = {}; for (const [p, u] of S.keep) overrides[p] = u; for (const [p, f] of S.files) overrides[p] = f.url;
  pvFrame.contentWindow.postMessage({ type: 'draft', content: clean(S.draft), overrides }, location.origin);
});

/* ---------- каркас вкладок ---------- */
function render() {
  const pane = $('#pane'); pane.replaceChildren(({ price: panePrice, port: paneList, text: paneText, view: paneView })[S.tab]());
  document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === S.tab)));
  refreshDock();
}
$('#tabs').addEventListener('click', e => { const t = e.target.closest('.tab'); if (!t) return; S.tab = t.dataset.tab; render(); scrollTo({ top: 0 }); });

/* ---------- сохранение ---------- */
function used(c) { const s = new Set([c.heroSkin]); c.prices.forEach(p => s.add(p.skin)); c.portfolio.forEach(x => { s.add(x.file); if (x.card) s.add(x.card); }); return s; }
const deletable = p => /^u\/[A-Za-z0-9_\-]+\.(png|jpg)$/.test(p);   // из хранилища удаляем только то, что загружено через админку

async function save() {
  const list = dirtyCache; if (!list.length) return;
  const final = clean(S.draft);
  const ok = await new Promise(res => modal(close => {
    modal.onClose = () => res(false);
    return h('div', { class: 'box' }, h('h2', { text: 'Сохранить на сайт?' }), h('ul', {}, list.slice(0, 14).map(x => h('li', { text: x })), list.length > 14 ? h('li', { text: '…и ещё ' + (list.length - 14) }) : ''),
      h('p', { class: 'hint', text: 'Правки появятся на сайте сразу.' }),
      h('div', { class: 'btns' }, h('button', { class: 'b', type: 'button', text: 'Назад', onclick: close }), h('button', { class: 'b b--go', type: 'button', text: 'Сохранить', onclick: () => { modal.onClose = null; res(true); close(); } })));
  }));
  if (!ok) return;

  const bar = h('i'), msg = h('p', { class: 'hint', text: 'Готовлю…' });
  const close = modal(() => h('div', { class: 'box' }, h('h2', { text: 'Сохраняю…' }), h('div', { class: 'prog' }, bar), msg));
  const step = (p, t) => { bar.style.width = p + '%'; msg.textContent = t; };
  try {
    step(8, 'Проверяю, что на сайте ничего не поменялось…');
    const cur = await sb('/rest/v1/site_content?id=eq.1&select=updated_at');
    const remote = cur && cur[0] ? cur[0].updated_at : null;
    if (remote !== S.ver) throw new Error('Пока ты редактировала, на сайте что-то изменили. Обнови страницу — правки в этом окне придётся сделать заново.');
    const newUsed = used(final), oldUsed = used(S.saved);
    const up = [...S.files].filter(([p]) => newUsed.has(p));
    let n = 0;
    for (const [path, f] of up) {
      step(15 + 55 * n / Math.max(1, up.length), 'Загружаю картинки: ' + (n + 1) + ' из ' + up.length + '…');
      await sb('/storage/v1/object/site-files/' + path, { method: 'POST', body: f.buf, headers: { 'Content-Type': f.type, 'x-upsert': 'true' } }); n++;
    }
    step(78, 'Записываю тексты…');
    const row = await sb('/rest/v1/site_content?on_conflict=id', { method: 'POST', json: { id: 1, content: final, updated_at: new Date().toISOString() }, headers: { Prefer: 'resolution=merge-duplicates,return=representation' } });
    const gone = [...oldUsed].filter(p => !newUsed.has(p) && deletable(p));
    if (gone.length) { step(92, 'Убираю лишние файлы…'); try { await sb('/storage/v1/object/site-files', { method: 'DELETE', json: { prefixes: gone } }); } catch (e) { /* не страшно: на сайт это не влияет */ } }
    for (const [p, f] of S.files) S.keep.set(p, f.url);
    S.ver = row && row[0] ? row[0].updated_at : null; S.saved = clone(final); S.draft = clone(final); S.files.clear(); S.undo = [];
    step(100, 'Готово');
    close(); render();
    toast('Сохранено! Правки уже на сайте — обнови его страницу.', { ms: 9000 });
  } catch (e) {
    close(); toast(e.message || 'Не получилось сохранить.', { bad: true, ms: 12000 });
  }
}
$('#saveBtn').addEventListener('click', save);
$('#undoAll').addEventListener('click', () => {
  modal(close => h('div', { class: 'box' }, h('h2', { text: 'Отменить все правки?' }), h('p', { class: 'hint', text: 'Всё, что ты поменяла и не сохранила, вернётся как на сайте сейчас.' }),
    h('div', { class: 'btns' }, h('button', { class: 'b', type: 'button', text: 'Нет', onclick: close }), h('button', { class: 'b b--bad', type: 'button', text: 'Да, отменить', onclick: () => { S.draft = clone(S.saved); S.files.clear(); close(); render(); toast('Правки отменены'); } }))));
});

/* ---------- вход ---------- */
async function enter() {
  const rows = await sb('/rest/v1/site_content?id=eq.1&select=content,updated_at');
  let j; S.ver = null;
  if (rows && rows[0]) { j = rows[0].content; S.ver = rows[0].updated_at; }
  else j = await getJSON();   // в базе ещё пусто — берём то, что сейчас на сайте
  S.saved = normalize(j); S.draft = clone(S.saved); S.files.clear();
  $('#login').hidden = true; $('#app').hidden = false; $('#dock').hidden = false; $('#who').hidden = false;
  $('#whoTxt').textContent = AUTH.email;
  render();
}
async function doLogin(fn) {
  const err = $('#loginErr'), btn = $('#loginBtn'); err.hidden = true; btn.disabled = true; btn.textContent = 'Проверяю…';
  try { await fn(); await enter(); keepSession(); }
  catch (e) { err.textContent = e.message; err.hidden = false; }
  btn.disabled = false; btn.textContent = 'Войти';
}
$('#loginBtn').addEventListener('click', () => {
  const email = $('#email').value.trim(), password = $('#pass').value;
  if (!email || !password) { const err = $('#loginErr'); err.textContent = 'Введи почту и пароль.'; err.hidden = false; return; }
  remember = $('#remember').checked;
  doLogin(async () => { const d = await sb('/auth/v1/token?grant_type=password', { method: 'POST', json: { email, password } }, false); setSession(d); AUTH.email = AUTH.email || email; });
});
$('#pass').addEventListener('keydown', e => { if (e.key === 'Enter') $('#loginBtn').click(); });
$('#logout').addEventListener('click', async () => {
  if (dirtyCache.length && !confirm('Есть несохранённые правки. Всё равно выйти?')) return;
  try { await sb('/auth/v1/logout', { method: 'POST' }, false); } catch (e) {}
  try { localStorage.removeItem('closhaSess'); sessionStorage.removeItem('closhaSess'); } catch (e) {}
  location.reload();
});

(function boot() {
  if (!SB.on) { const e = $('#loginErr'); e.textContent = 'Админка ещё не подключена к базе: в файл js/supabase-config.js нужно вписать адрес проекта и ключ Supabase.'; e.hidden = false; $('#loginBtn').disabled = true; return; }
  let a = null;
  try { a = JSON.parse(localStorage.getItem('closhaSess') || sessionStorage.getItem('closhaSess') || 'null'); } catch (e) {}
  if (a && a.e) $('#email').value = a.e;
  if (a && a.r) { remember = !!localStorage.getItem('closhaSess'); AUTH.refresh = a.r; AUTH.email = a.e || ''; doLogin(refresh); }
})();
