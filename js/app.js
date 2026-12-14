import * as THREE from './lib/three.module.min.js';
import { TrackballControls } from './lib/TrackballControls.js';
import { buildSkin, isSlim } from './skin-model.js';

import { TELEGRAM, HERO_SKIN, SKINS, ORDERS_TOTAL, ORDERS_TAKEN } from './config.js';
import { initFrog } from './frog.js';
import { playIntro } from './intro.js';

const loader = new THREE.TextureLoader();
function loadTex(src) {
  return new Promise((res, rej) => {
    loader.load(src, t => {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.SRGBColorSpace;
      res(t);
    }, undefined, rej);
  });
}

function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.setClearColor(0x000000, 0);
  return r;
}

function fit(renderer, camera, el) {
  const w = el.clientWidth, h = el.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// ---------- герой ----------
function initHero(tex, slim) {
  const canvas = document.getElementById('heroSkin');
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 600);
  camera.position.set(0, 22.5, 66);
  camera.lookAt(0, 14.5, 0);

  const skin = buildSkin(tex, slim);
  const root = new THREE.Group();
  root.add(skin);
  root.position.y = -3;               // чуть ниже
  root.rotation.y = -0.5;             // повёрнут к тексту, но смотрит и на нас
  root.rotation.x = 0.06;
  scene.add(root);

  const head = skin.userData.parts.head;
  head.position.y = 28;
  head.rotation.y = 0.35;             // голова ближе к зрителю
  head.rotation.x = 0.12;             // взгляд чуть вниз

  let mx = 0, my = 0;
  window.addEventListener('pointermove', e => {
    mx = e.clientX / innerWidth - 0.5;
    my = e.clientY / innerHeight - 0.5;
  });

  const resize = () => fit(renderer, camera, canvas.parentElement);
  addEventListener('resize', resize); resize();

  const clock = new THREE.Clock();
  (function loop() {
    const t = clock.getElapsedTime();
    root.rotation.y += ((-0.5 + mx * 0.5) - root.rotation.y) * 0.06;
    root.rotation.x += ((0.06 + my * 0.12) - root.rotation.x) * 0.06;
    head.rotation.y += ((0.35 + mx * 1.1) - head.rotation.y) * 0.08;
    head.rotation.x += ((0.12 + my * 0.7) - head.rotation.x) * 0.08;
    skin.position.y = Math.sin(t * 1.5) * 0.4;
    skin.userData.parts.larm.rotation.x = Math.sin(t * 1.5) * 0.04;
    skin.userData.parts.rarm.rotation.x = -Math.sin(t * 1.5) * 0.04;
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
}

// ---------- портфолио ----------
function initPortfolio(skins) {
  const canvas = document.getElementById('cardSkin');
  const box = canvas.parentElement;
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 10, 600);
  camera.position.set(0, 16, 85);
  camera.lookAt(0, 16, 0);

  const pivot = new THREE.Group();
  pivot.position.y = -16;   // центр модели в начале координат — крутится вокруг центра
  const holder = new THREE.Group();
  holder.add(pivot);
  scene.add(holder);
  holder.position.y = 16;
  camera.lookAt(0, 16, 0);

  const controls = new TrackballControls(camera, canvas);
  controls.target.set(0, 16, 0);
  controls.rotateSpeed = 3;
  controls.noZoom = true;
  controls.noPan = true;
  controls.staticMoving = false;
  controls.dynamicDampingFactor = 0.12;

  let i = 0, current = null, auto = true;
  const name = document.getElementById('cardName');
  const dots = document.getElementById('dots');
  if (!skins.length) {
    document.querySelector('.slider').hidden = true;
    document.getElementById('portfolioEmpty').hidden = false;
    return;
  }
  controls.addEventListener('start', () => { auto = false; });
  dots.innerHTML = skins.length > 1 ? skins.map((_, k) => '<i data-k="' + k + '"></i>').join('') : '';
  dots.onclick = e => { const k = e.target.dataset && e.target.dataset.k; if (k !== undefined) { i = +k; show(); } };

  const show = () => {
    if (current) pivot.remove(current);
    current = buildSkin(skins[i].tex, skins[i].slim);
    pivot.add(current);
    // сброс вида на «смотрит на нас»
    camera.position.set(0, 16, 85);
    camera.up.set(0, 1, 0);
    controls.target.set(0, 16, 0);
    controls.update();
    pivot.rotation.set(0, 0, 0);
    auto = true;
    name.textContent = skins[i].name;
    const pic = document.getElementById('cardPic'), pimg = document.getElementById('cardPicImg');
    if (skins[i].card) { pimg.src = skins[i].card; pic.hidden = false; } else { pic.hidden = true; pimg.removeAttribute('src'); }
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
  };
  document.getElementById('reset').onclick = show;
  document.getElementById('prev').onclick = () => { i = (i - 1 + skins.length) % skins.length; show(); };
  document.getElementById('next').onclick = () => { i = (i + 1) % skins.length; show(); };
  addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') document.getElementById('prev').click();
    if (e.key === 'ArrowRight') document.getElementById('next').click();
  });

  const resize = () => { fit(renderer, camera, box); controls.handleResize(); };
  addEventListener('resize', resize); resize();
  show();

  (function loop() {
    if (auto) pivot.rotation.y += 0.008;
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
}

// ---------- страница: выбор товара ----------
function initPage() {
  const cards = [...document.querySelectorAll('.price')];
  const sel = document.getElementById('sel');
  const buy = document.getElementById('buyBtn');
  const left = ORDERS_TOTAL - ORDERS_TAKEN;
  const st = 'Заняты ' + ORDERS_TAKEN + '/' + ORDERS_TOTAL + (left > 0 ? ' · свободно ' + left : ' · мест нет');
  document.getElementById('slotsLine').textContent = st;
  document.getElementById('slotsNote').textContent = st + ' — по мере заказов буду менять';
  const link = text => 'https://t.me/' + TELEGRAM + '?text=' + encodeURIComponent(text);
  buy.href = link('Привет! Хочу заказать скин');
  cards.forEach(c => c.addEventListener('click', () => {
    cards.forEach(o => o.setAttribute('aria-checked', o === c ? 'true' : 'false'));
    const n = c.dataset.name, p = c.dataset.cost;
    sel.textContent = 'Выбрано: ' + n + ' — ' + p + ' ₽';
    buy.href = link('Привет! Хочу купить: ' + n + ' (' + p + ' ₽)');
  }));
}

// ---------- 3D-скины на карточках цен ----------
function initShop() {
  document.querySelectorAll('.price').forEach(async card => {
    const canvas = card.querySelector('canvas');
    const tex = await loadTex(card.dataset.skin);
    const renderer = makeRenderer(canvas);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 10, 600);
    camera.position.set(0, 16, 84);
    camera.lookAt(0, 16, 0);
    const skin = buildSkin(tex, isSlim(tex.image));
    scene.add(skin);
    const resize = () => fit(renderer, camera, canvas.parentElement);
    addEventListener('resize', resize); resize();

    let visible = false, hover = false, spin = 0;
    new IntersectionObserver(e => { visible = e[0].isIntersecting; }).observe(canvas);
    card.addEventListener('pointerenter', () => hover = true);
    card.addEventListener('pointerleave', () => hover = false);
    const clock = new THREE.Clock();
    (function loop() {
      requestAnimationFrame(loop);
      if (!visible) return;
      const t = clock.getElapsedTime();
      if (hover) spin += 0.045;
      else spin += (Math.round(spin / 6.2832) * 6.2832 - spin) * 0.08;   // плавно возвращается лицом к нам
      skin.rotation.y = -0.45 + Math.sin(t * 0.9) * 0.3 + spin;
      skin.position.y = Math.sin(t * 1.4) * 0.5;
      renderer.render(scene, camera);
    })();
  });
}

async function init() {
  // сначала только скин героя — с ним можно сразу запускать вступление
  const heroTex = await loadTex(HERO_SKIN);
  initHero(heroTex, isSlim(heroTex.image));
  // скины портфолио грузятся параллельно, вступление их не ждёт
  let portfolio = SKINS;
  try {
    const { getPublicPortfolio } = await import('./portfolio-data.js');
    const remotePortfolio = await getPublicPortfolio();
    if (remotePortfolio !== null) portfolio = remotePortfolio;
  } catch (e) {
    console.error('Не удалось загрузить портфолио из Supabase; показываю сохранённый список.', e);
  }
  Promise.all(portfolio.map(async s => {
    const tex = await loadTex(s.file);
    return { ...s, tex, slim: isSlim(tex.image) };
  })).then(initPortfolio).catch(e => console.error(e));
  return heroTex;
}

const root = document.documentElement, site = document.getElementById('site');
let started = false;
function startSite() {
  if (started) return; started = true;
  root.classList.remove('lock');
  site.classList.add('show');
  window.dispatchEvent(new Event('resize'));
}
initPage();
initShop();
initFrog(THREE);
const ready = init();
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const intro = document.getElementById('intro');
ready.then(async tex => {
  try { await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 700))]); } catch (e) {}
  if (reduce) { intro.remove(); startSite(); return; }
  try { playIntro({ tex, onReveal: startSite, onDone: () => intro.remove() }); }
  catch (e) { console.error(e); intro.remove(); startSite(); }
}).catch(e => { console.error(e); intro.remove(); startSite(); });
