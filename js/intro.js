// Заставка: Клоша рисует наш сайт на холсте на мольберте.
// Модель собрана из кубиков (как в Blockbench), анимация — по времени, без внешних файлов.
import * as THREE from 'three';

const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, a, b) => cl((t - a) / (b - a));
const io3 = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const io2 = t => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const out4 = t => 1 - Math.pow(1 - t, 4);
const in4 = t => t * t * t * t;

/* ---------- «сайт» на холсте: сначала в рисованном стиле, при въезде камеры — обычный ---------- */
const rnd = (a, b) => a + Math.random() * (b - a);
const FONT = 'Comfortaa, Nunito, Arial, sans-serif';
function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function makeMock(w, h, portrait, img, c) {
  const tx = (k, d) => (c && c.t && typeof c.t[k] === 'string' ? c.t[k] : d);
  const R = [375, 500];
  const sx = w / R[0], sy = h / R[1], ss = Math.min(sx, sy), u = ss;
  const cream = '#efe9d6', green = '#3ddc84', soft = '#9cbba9', ink = '#04140c';

  // фигура Клоши с плавным исчезновением внизу
  const fig = mkCanvas(16, 32), f = fig.getContext('2d'); f.imageSmoothingEnabled = false;
  const part = (sx0, sy0, sw, sh, dx, dy) => f.drawImage(img, sx0, sy0, sw, sh, dx, dy, sw, sh);
  part(8, 8, 8, 8, 4, 0); part(20, 20, 8, 12, 4, 8); part(44, 20, 4, 12, 0, 8); part(36, 52, 4, 12, 12, 8);
  part(4, 20, 4, 12, 4, 20); part(20, 52, 4, 12, 8, 20);
  part(40, 8, 8, 8, 4, 0); part(20, 36, 8, 12, 4, 8); part(44, 36, 4, 12, 0, 8); part(52, 52, 4, 12, 12, 8);
  part(4, 36, 4, 12, 4, 20); part(4, 52, 4, 12, 8, 20);
  const fh = Math.round(340 * sy), fw = Math.round(fh / 2);
  const k = fw / 16;
  const fc = mkCanvas(fw, fh), fx = fc.getContext('2d'); fx.imageSmoothingEnabled = false; fx.drawImage(fig, 0, 0, fw, fh);
  const fg = fx.createLinearGradient(0, fh * .55, 0, fh * .92); fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,1)');
  fx.globalCompositeOperation = 'destination-out'; fx.fillStyle = fg; fx.fillRect(0, 0, fw, fh);
  const figPos = [196 * sx, 96 * sy];

  const T = (s, x, y, size, wt, c) => ({ s, x: x * sx, y: y * sy, size: size * ss, wt, c });
  const texts = [
    T(tx('hero.note', 'скин мейкер'), 20, 80, 13, 800, green), T(tx('hero.title', 'Клоша'), 16, 142, 60, 700, cream),
    T('Рисую скины для Minecraft', 20, 176, 13, 600, soft), T('вручную: в своём стиле', 20, 194, 13, 600, soft), T('и под ваши идеи.', 20, 212, 13, 600, soft),
    T(tx('hero.btn1', 'Купить скин'), 40, 259, 14, 800, ink), T(tx('hero.btn2', 'Смотреть работы'), 40, 316, 14, 800, cream), T(c && c.slotsLine || 'Заняты 3/8 · свободно 5', 20, 372, 12, 600, soft)
  ];
  const B = (x, y, bw, bh, fill, stroke) => ({ x: x * sx, y: y * sy, w: bw * sx, h: bh * sy, fill, stroke });
  const btns = [B(20, 231, 140, 40, green), B(20, 288, 175, 40, null, cream)];

  /* ----- обычный стиль (как настоящий сайт) ----- */
  const clean = mkCanvas(w, h), cx = clean.getContext('2d');
  const gr = cx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0b3a24'); gr.addColorStop(.55, '#04140c'); gr.addColorStop(1, '#020a06');
  cx.fillStyle = gr; cx.fillRect(0, 0, w, h);
  cx.drawImage(fc, figPos[0], figPos[1]);
  btns.forEach(b => { cx.fillStyle = cream; cx.fillRect(b.x + 4 * ss, b.y + 4 * ss, b.w, b.h); cx.fillStyle = '#052013'; cx.fillRect(b.x, b.y, b.w, b.h); if (b.fill) { cx.fillStyle = b.fill; cx.fillRect(b.x, b.y, b.w, b.h); } if (b.stroke) { cx.strokeStyle = b.stroke; cx.lineWidth = 2 * u; cx.strokeRect(b.x, b.y, b.w, b.h); } });
  texts.forEach(t => { cx.fillStyle = t.c; cx.font = `${t.wt} ${t.size}px ${FONT}`; cx.fillText(t.s, t.x, t.y); });

  /* ----- рисованный стиль: гуашь, мазки, неровные контуры ----- */
  const wob = (c, x0, y0, rw, rh, j) => {
    const pts = []; const n = 8;
    for (let i = 0; i <= n; i++) pts.push([x0 + rw * i / n, y0]);
    for (let i = 1; i <= n; i++) pts.push([x0 + rw, y0 + rh * i / n]);
    for (let i = 1; i <= n; i++) pts.push([x0 + rw - rw * i / n, y0 + rh]);
    for (let i = 1; i < n; i++) pts.push([x0, y0 + rh - rh * i / n]);
    c.beginPath(); pts.forEach(([px, py], i) => { const qx = px + rnd(-j, j), qy = py + rnd(-j, j); i ? c.lineTo(qx, qy) : c.moveTo(qx, qy); }); c.closePath();
  };
  const full = mkCanvas(w, h), p = full.getContext('2d'); p.lineCap = p.lineJoin = 'round';
  p.fillStyle = '#06200f'; p.fillRect(0, 0, w, h);
  const greens = ['#0b3a24', '#0f4a2c', '#082c1b', '#04140c', '#0a3321', '#124d30'];
  for (let i = 0; i < 170; i++) {      // фон мазками широкой кисти
    const y = rnd(-.05, 1.05) * h, x0 = rnd(-.2, 1) * w, ln = rnd(.25, .7) * w, sl = rnd(-.05, .05) * h;
    p.strokeStyle = greens[i % greens.length]; p.globalAlpha = rnd(.35, .7); p.lineWidth = rnd(.04, .1) * h;
    p.beginPath(); p.moveTo(x0, y); p.lineTo(x0 + ln, y + sl); p.stroke();
  }
  p.globalAlpha = 1;
  // фигура: пиксели превращаются в мазки
  const fd = fx.getImageData(0, 0, fw, fh).data, dab = k * 1.5;
  for (let i = 0; i < 1500; i++) {
    const px = Math.random() * fw | 0, py = Math.random() * fh | 0, o = (py * fw + px) * 4;
    if (fd[o + 3] < 40) continue;
    const a = rnd(-.9, .9), l = dab * rnd(.8, 1.7);
    p.strokeStyle = `rgba(${fd[o]},${fd[o + 1]},${fd[o + 2]},${Math.min(1, fd[o + 3] / 255 * .85)})`; p.lineWidth = dab * rnd(.7, 1.1);
    p.beginPath(); p.moveTo(figPos[0] + px, figPos[1] + py); p.lineTo(figPos[0] + px + Math.cos(a) * l, figPos[1] + py + Math.sin(a) * l); p.stroke();
  }
  btns.forEach(b => {
    wob(p, b.x, b.y, b.w, b.h, 2.2 * u);
    if (b.fill) { p.fillStyle = b.fill; p.fill(); p.strokeStyle = '#1f9d5c'; p.lineWidth = 2.4 * u; p.stroke(); }
    if (b.stroke) { p.strokeStyle = b.stroke; p.lineWidth = 3 * u; p.stroke(); wob(p, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 2.2 * u); p.lineWidth = 1.2 * u; p.stroke(); }
  });
  texts.forEach(t => {
    p.font = `${t.wt} ${t.size}px ${FONT}`; p.fillStyle = t.c; p.strokeStyle = t.c; p.lineWidth = t.size * .045;
    for (let i = 0; i < 2; i++) { p.globalAlpha = .6; p.fillText(t.s, t.x + rnd(-1, 1) * t.size * .02, t.y + rnd(-1, 1) * t.size * .02); }
    p.globalAlpha = .9; p.strokeText(t.s, t.x, t.y); p.globalAlpha = 1;
  });
  // щетина кисти: светлые и тёмные штрихи только по нарисованному
  p.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 380; i++) {
    const y = rnd(0, h), x0 = rnd(-.1, 1) * w;
    p.strokeStyle = Math.random() < .5 ? 'rgba(255,255,240,.05)' : 'rgba(0,0,0,.09)'; p.lineWidth = rnd(.6, 2.4) * u;
    p.beginPath(); p.moveTo(x0, y); p.lineTo(x0 + rnd(.1, .5) * w, y + rnd(-3, 3) * u); p.stroke();
  }
  p.globalCompositeOperation = 'source-over';

  /* бумага с карандашным наброском (видна там, где краска ещё не легла) */
  const paper = mkCanvas(w, h), q = paper.getContext('2d');
  q.fillStyle = '#e7e0cb'; q.fillRect(0, 0, w, h);
  for (let i = 0; i < 1400; i++) { q.fillStyle = `rgba(${Math.random() < .5 ? '90,80,55' : '255,255,245'},${rnd(.04, .1)})`; q.fillRect(Math.random() * w, Math.random() * h, rnd(1, 3) * u, rnd(1, 2) * u); }
  q.strokeStyle = 'rgba(55,50,40,.45)'; q.lineWidth = 1.3 * u; q.lineCap = q.lineJoin = 'round';
  const pencil = (fn) => { for (let r = 0; r < 2; r++) { q.beginPath(); fn(); q.stroke(); } };
  btns.forEach(b => pencil(() => wob(q, b.x, b.y, b.w, b.h, 1.8 * u)));
  texts.filter(t => t.size > 40 * u).forEach(t => { const tw = (() => { p.font = `${t.wt} ${t.size}px ${FONT}`; return p.measureText(t.s).width; })(); pencil(() => { q.moveTo(t.x, t.y); q.lineTo(t.x + tw, t.y + rnd(-2, 2) * u); q.moveTo(t.x, t.y - t.size * .72); q.lineTo(t.x + tw, t.y - t.size * .72 + rnd(-2, 2) * u); }); });
  texts.filter(t => t.size <= 40 * u && t.size > 12 * u && t.wt < 800).forEach(t => { p.font = `${t.wt} ${t.size}px ${FONT}`; const tw = p.measureText(t.s).width; pencil(() => { q.moveTo(t.x, t.y + 2 * u); q.lineTo(t.x + tw, t.y + 2 * u + rnd(-1, 1) * u); }); });
  pencil(() => { wob(q, figPos[0] + fw * .25, figPos[1], fw * .5, fw * .5, 2 * u); });
  pencil(() => { wob(q, figPos[0] + fw * .25, figPos[1] + fw * .5, fw * .5, fh * .45, 2 * u); });
  pencil(() => { q.moveTo(w * .03, h * .09); q.lineTo(w * .97, h * .09); });

  const mask = mkCanvas(w, h), m = mask.getContext('2d'); m.lineCap = 'round'; m.lineJoin = 'round'; m.strokeStyle = '#fff';
  const tmp = mkCanvas(w, h), t = tmp.getContext('2d');
  const view = mkCanvas(w, h), v = view.getContext('2d');
  const ROWS = 12, rowH = h / ROWS;
  const at = s => {
    const qq = cl(s) * ROWS, row = Math.min(ROWS - 1, Math.floor(qq)), uu = qq - row;
    const xx = (row % 2 ? uu : 1 - uu) * (w + rowH) - rowH / 2;
    return [xx, (row + .5) * rowH + Math.sin(uu * 9 + row) * rowH * .12];
  };
  let last = 0, lp = at(0);
  const api = {
    view, pos: at,
    paint(s) {
      if (s <= last) return;
      const n = Math.max(1, Math.ceil((s - last) / .004));
      for (let i = 1; i <= n; i++) {
        const pp = at(lerp(last, s, i / n));
        m.lineWidth = rowH * (1.3 + .22 * Math.sin(i * 1.9 + last * 80));
        m.beginPath(); m.moveTo(lp[0], lp[1]); m.lineTo(pp[0], pp[1]); m.stroke(); lp = pp;
      }
      if (s >= .999) { m.fillStyle = '#fff'; m.fillRect(0, 0, w, h); }
      last = s;
      t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, w, h); t.drawImage(full, 0, 0);
      t.globalCompositeOperation = 'destination-in'; t.drawImage(mask, 0, 0);
      v.drawImage(paper, 0, 0); v.drawImage(tmp, 0, 0);
      api.tex.needsUpdate = true;
    }
  };
  api.tex = new THREE.CanvasTexture(view); api.tex.colorSpace = THREE.SRGBColorSpace; api.tex.anisotropy = 4;
  api.cleanTex = new THREE.CanvasTexture(clean); api.cleanTex.colorSpace = THREE.SRGBColorSpace; api.cleanTex.anisotropy = 4;
  api.paint(.0001);
  return api;
}

/* ---------- сцена ---------- */
const FREEZE = parseFloat(new URLSearchParams(location.search).get('it'));
export function playIntro({ tex, c, onReveal, onDone }) {
  const host = document.getElementById('intro');
  const canvas = host.querySelector('canvas');
  const skipBtn = host.querySelector('#skip');
  const cap = host.querySelector('#introCap');
  const W0 = () => innerWidth, H0 = () => innerHeight;
  const portrait = innerWidth / innerHeight < 0.9;
  const aspect = innerWidth / innerHeight;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.setSize(W0(), H0(), false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 70, 190);
  const camera = new THREE.PerspectiveCamera(portrait ? 40 : 32, aspect, .5, 400);

  /* свет */
  scene.add(new THREE.HemisphereLight(0xc4c0b8, 0x0a0a0a, .7));
  const key = new THREE.SpotLight(0xffe6c0, 9000, 0, .62, .7, 1.6);
  key.position.set(26, 62, 52); key.target.position.set(0, 22, 0); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -.0004; key.shadow.radius = 5;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xf2e8d2, 1.1); rim.position.set(-40, 30, -30); scene.add(rim);
  const lampL = new THREE.PointLight(0xffc880, 600, 0, 2); lampL.position.set(-26, 54, 22); scene.add(lampL);

  const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .85, metalness: 0, ...o });
  const box = (w, h, d, mat, x, y, z, parent = scene) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const strut = (a, b, th, mat) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
    const m = new THREE.Mesh(new THREE.BoxGeometry(th, th, L), mat);
    m.position.copy(A).add(B).multiplyScalar(.5); m.lookAt(B); m.castShadow = true; scene.add(m); return m;
  };

  /* пустота: только пол, который растворяется во тьме */
  const pix = (n, fn, rx, ry) => {
    const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d'), n);
    const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const shade = (v, k) => 'rgb(' + (v[0] * k | 0) + ',' + (v[1] * k | 0) + ',' + (v[2] * k | 0) + ')';
  const floorTex = pix(32, (x) => {
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) {
      const x0 = (r % 2) * 11 + k * 16, k2 = .8 + Math.random() * .35;
      for (const dx of [0, -32]) { x.fillStyle = shade([52, 46, 40], k2); x.fillRect(x0 + dx, r * 8, 16, 8); x.fillStyle = 'rgba(0,0,0,.4)'; x.fillRect(x0 + dx, r * 8, 16, 1); x.fillRect(x0 + dx, r * 8, 1, 8); }
      for (let i = 0; i < 7; i++) { x.fillStyle = 'rgba(255,255,255,.05)'; x.fillRect((x0 + Math.random() * 15) | 0, r * 8 + 1 + (Math.random() * 6 | 0), 3, 1); }
    }
  }, 25, 25);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), new THREE.MeshStandardMaterial({ map: floorTex, roughness: .9 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // ковёр под мольбертом
  box(46, .18, 30, std(0x16181a), 3, .09, 8); box(42, .2, 26, std(0x23282c), 3, .1, 8); box(36, .22, 20, std(0x16181a), 3, .11, 8);
  // растения в горшках
  const plant = (x, z, hgt) => {
    box(3.6, 3.6, 3.6, std(0xb5683a), x, 1.8, z);
    for (let i = 0; i < 7; i++) {
      const ox = (Math.random() - .5) * 3.4, oz = (Math.random() - .5) * 3.4, hh = 3 + Math.random() * hgt;
      box(.9, hh, .9, std(0x2a8a4e), x + ox, 3.6 + hh / 2, z + oz);
      box(2.4, 1.5, 2.4, std(i % 2 ? 0x3ddc84 : 0x1f9d5c), x + ox, 3.6 + hh + .5, z + oz);
    }
  };
  plant(40, -30, 10); plant(34, 40, 12);
  for (let i = 0; i < 26; i++) { // брызги краски на полу
    const r = .6 + Math.random() * 2.4;
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(1, Math.round(r)) * 1.2, Math.max(1, Math.round(r)) * 1.2), new THREE.MeshBasicMaterial({ color: [0x7cbd3b, 0xe8e2cf, 0x4a8a26][i % 3] }));
    sp.rotation.x = -Math.PI / 2; sp.rotation.z = (Math.random() * 4 | 0) * Math.PI / 2; sp.position.set(-20 + Math.random() * 56, .26, -4 + Math.random() * 40); scene.add(sp);
  }
  // пылинки в свете
  const DN = 220, dpos = new Float32Array(DN * 3);
  for (let i = 0; i < DN; i++) { dpos[i * 3] = -60 + Math.random() * 120; dpos[i * 3 + 1] = Math.random() * 60; dpos[i * 3 + 2] = -40 + Math.random() * 80; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfff2d0, size: .45, transparent: true, opacity: .55, depthWrite: false })); scene.add(dust);

  /* мольберт и холст (размер подстраиваем под экран) */
  const BH = 27, BW = BH * .75, BT = 1.6, BY = 22;
  // обработанное светлое дерево: бежевое, с мягкой неровностью оттенка
  const woodTex = (vert, base, dark) => pix(32, (x, n) => {
    x.fillStyle = base; x.fillRect(0, 0, n, n);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * n | 0, l = 8 + Math.random() * 22 | 0, b = Math.random() * n | 0;
      x.fillStyle = dark;
      if (vert) x.fillRect(a, b, 1, l); else x.fillRect(b, a, l, 1);
    }
    for (let i = 0; i < 9; i++) { const a = Math.random() * n | 0, l = 6 + Math.random() * 18 | 0, b = Math.random() * n | 0; x.fillStyle = 'rgba(255,248,225,.16)'; if (vert) x.fillRect(a, b, 1, l); else x.fillRect(b, a, l, 1); }
    for (let i = 0; i < 4; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(255,248,225,.08)' : 'rgba(70,56,36,.10)'; x.fillRect(Math.random() * n | 0, Math.random() * n | 0, 6 + Math.random() * 10 | 0, 6 + Math.random() * 10 | 0); }
    x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(0, 0, n, 1); x.fillRect(0, 0, 1, n);
  }, 1, 1);
  const wmat = (t, o = {}) => new THREE.MeshStandardMaterial({ map: t, roughness: .85, ...o });
  const wood = wmat(woodTex(true, '#d2bd98', 'rgba(110,92,62,.30)')), woodH = wmat(woodTex(false, '#d2bd98', 'rgba(110,92,62,.30)'));
  const woodD = wmat(woodTex(true, '#b19b76', 'rgba(80,66,44,.32)')), woodDH = wmat(woodTex(false, '#b19b76', 'rgba(80,66,44,.32)'));
  const metal = std(0xcfd8d2, { metalness: .6, roughness: .4 });
  const mh = 960, mw = Math.round(mh * BW / BH);
  const mock = makeMock(mw, mh, true, tex.image, c);
  const board = new THREE.Mesh(new THREE.BoxGeometry(BW, BH, BT), [woodD, woodD, woodD, woodD, new THREE.MeshBasicMaterial({ map: mock.tex, toneMapped: false }), woodD]);
  board.position.set(0, BY, 0); board.castShadow = true; scene.add(board);
  const cleanMat = new THREE.MeshBasicMaterial({ map: mock.cleanTex, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
  const cleanPlane = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), cleanMat); cleanPlane.position.set(0, BY, BT / 2 + .03); scene.add(cleanPlane);
  // обычный мольберт: две стойки, верхняя и нижняя перекладины, полка и задняя опора; холст внутри рамы, не до краёв
  const UX = BW / 2 + 2.6, TOP = BY + BH / 2 + 5.5;
  [-UX, UX].forEach(xx => {
    box(1.8, TOP, 1.8, wood, xx, TOP / 2, -1.9);                  // стойка
    box(2.2, 1.4, 8.5, woodD, xx, .7, .6);                         // нога-подставка
  });
  box(UX * 2 + 1.8, 1.8, 1.8, woodH, 0, TOP - .9, -1.9);          // верхняя перекладина
  box(UX * 2, 1.6, 1.6, woodH, 0, 7, -1.9);                        // нижняя перекладина
  box(BW + 2.2, 1.6, 4.4, woodH, 0, BY - BH / 2 - .8, 1.4);       // полка под холстом
  box(BW * .45, 1.3, 2.4, woodH, 0, BY + BH / 2 + .65, 1.1);      // верхний прижим
  strut([0, TOP - 1, -2.6], [0, 0, -12], 1.6, woodH);              // задняя опора
  // банки с краской и стол
  const tableX = -16;
  box(14, 1.4, 9, woodH, tableX, 11, 9); [[-6, -3.5], [6, -3.5], [-6, 3.5], [6, 3.5]].forEach(([a, b]) => box(1.2, 11, 1.2, woodD, tableX + a, 5.5, 9 + b));
  [[0x7cbd3b, -4.4], [0xe8e2cf, 0], [0xc8423a, 4.4]].forEach(([c, dx], n) => {
    const jx = tableX + dx, jy = 11.7;
    const glass = new THREE.MeshStandardMaterial({ color: 0xcfe3dc, transparent: true, opacity: .5, roughness: .1, depthWrite: false });
    box(3.2, 3.6, 3.2, glass, jx, jy + 1.8, 9);                                                   // стеклянная банка
    box(2.8, 2.5, 2.8, new THREE.MeshStandardMaterial({ color: c, roughness: .55 }), jx, jy + 1.35, 9);   // краска внутри
    const lid = new THREE.Color(c).multiplyScalar(.55);
    if (n === 1) box(3.4, 1.2, 3.4, std(lid, { roughness: .5 }), jx + 4.4, jy + .6, 11.4);       // крышка рядом на столе
    else box(3.4, 1.2, 3.4, std(lid, { roughness: .5 }), jx, jy + 4.2, 9);                       // крышка
    box(2.2, 1.1, .12, std(0xefe9d6), jx, jy + 1.6, 10.65);                                       // этикетка
  });
  box(.5, 7, .5, std(0xa57b4b), tableX + 1.5, 12.6, 12.6).rotation.z = 1.2;   // запасная кисть на краю стола
  // лампа
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.4, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.set(-26, 66, 22); scene.add(bulb);

  /* табурет */
  const FX = 2, FZ = 11.2, SEAT = 8;
  const stoolM = woodH, stoolD = woodD;
  box(9, 1.4, 9, stoolM, FX, SEAT - .7, FZ + 1.2);
  [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].forEach(([a, b]) => box(1.1, SEAT - 1.4, 1.1, stoolD, FX + a, (SEAT - 1.4) / 2, FZ + 1.2 + b));
  box(8, .8, .8, stoolD, FX, 2.6, FZ + 5.6); box(8, .8, .8, stoolD, FX, 2.6, FZ - 3.2);

  /* Клоша из кубиков */
  const fig = new THREE.Group(); scene.add(fig);
  const skinMat = new THREE.MeshStandardMaterial({ map: tex, roughness: .85, alphaTest: .5, side: THREE.FrontSide });
  const rectsFor = (u, v, w, h, d) => ({ left: [u + d + w, v + d, d, h], right: [u, v + d, d, h], top: [u + d, v, w, d], bottom: [u + d + w, v, w, d], front: [u + d, v + d, w, h], back: [u + 2 * d + w, v + d, w, h] });
  const skinBox = (w, h, d, u, v, grow, half = 0) => {
    const R = rectsFor(u, v, w, h, d), hh = half ? h / 2 : h;
    if (half) [R.left, R.right, R.front, R.back].forEach(r => { r[3] = h / 2; if (half === 2) r[1] += h / 2; });
    const g = new THREE.BoxGeometry(w + grow, hh + grow, d + grow), uv = g.attributes.uv;
    [R.left, R.right, R.top, R.bottom, R.front, R.back].forEach((r, i) => {
      const [x, y, rw, rh] = r, u0 = x / 64, u1 = (x + rw) / 64; let vt = 1 - y / 64, vb = 1 - (y + rh) / 64; if (i === 3) [vt, vb] = [vb, vt];
      const o = i * 4; uv.setXY(o, u0, vt); uv.setXY(o + 1, u1, vt); uv.setXY(o + 2, u0, vb); uv.setXY(o + 3, u1, vb);
    });
    const m = new THREE.Mesh(g, skinMat); m.castShadow = true; return m;
  };
const upper = new THREE.Group(); upper.position.y = 12; fig.add(upper);
  const limb = (w, h, d, b, o, px, py, cy) => {
    const piv = new THREE.Group(); piv.position.set(px, py - 12, 0);
    const a = skinBox(w, h, d, b[0], b[1], 0), c = skinBox(w, h, d, o[0], o[1], .5); a.position.y = c.position.y = cy; piv.add(a, c); upper.add(piv); return piv;
  };
  // нога из двух частей: бедро и голень, чтобы можно было сидеть
  const leg = (b, o, px) => {
    const hip = new THREE.Group(); hip.position.set(px, 12, 0); fig.add(hip);
    const knee = new THREE.Group(); knee.position.y = -6; hip.add(knee);
    const t1 = skinBox(4, 12, 4, b[0], b[1], 0, 1), t2 = skinBox(4, 12, 4, o[0], o[1], .5, 1); t1.position.y = t2.position.y = -3; hip.add(t1, t2);
    const s1 = skinBox(4, 12, 4, b[0], b[1], 0, 2), s2 = skinBox(4, 12, 4, o[0], o[1], .5, 2); s1.position.y = s2.position.y = -3; knee.add(s1, s2);
    return { hip, knee };
  };
  const head = limb(8, 8, 8, [0, 0], [32, 0], 0, 24, 4);
  limb(8, 12, 4, [16, 16], [16, 32], 0, 24, -6);
  const rarm = limb(4, 12, 4, [40, 16], [40, 32], -6, 24, -6);
  const larm = limb(4, 12, 4, [32, 48], [48, 48], 6, 24, -6);
  const rleg = leg([0, 16], [0, 32], -2), lleg = leg([16, 48], [0, 48], 2);
  rleg.hip.rotation.x = lleg.hip.rotation.x = -1.5; rleg.knee.rotation.x = lleg.knee.rotation.x = 1.55;
  rleg.hip.rotation.z = .06; lleg.hip.rotation.z = -.06;
  // кисть в руке и палитра
  const brush = new THREE.Group(); brush.position.set(0, -11.2, 0); rarm.add(brush);
  brush.rotation.x = .38;                                                   // кисть лежит в пальцах под углом, как карандаш
  const hnd = std(0xd9d2bd, { roughness: .6 });
  box(.7, 6.2, .7, hnd, 0, -2.6, 0, brush);
  box(.8, 1.4, .8, std(0xcfd8d2, { metalness: .6, roughness: .4 }), 0, -6.4, 0, brush);
  const paintMat = new THREE.MeshStandardMaterial({ color: 0x7cbd3b, emissive: 0x4a8a26, emissiveIntensity: .45 });
  box(.7, 1.3, .7, paintMat, 0, -7.7, 0, brush);
  box(.4, .8, .4, paintMat, 0, -8.7, 0, brush);
  const pal = new THREE.Group(); pal.position.set(0, -11, 1.2); larm.add(pal);
  box(6, .5, 4.4, std(0xc9a46a), 0, 0, 0, pal);
  [[0x7cbd3b, -1.8, -1], [0xe8e2cf, 0, 1], [0x4a8a26, 1.8, -1], [0xc8423a, 0, -1.4]].forEach(([c, a, b]) => box(1, .5, 1, std(c), a, .45, b, pal));
  larm.rotation.x = -.55; larm.rotation.z = -.15;

  /* кисть по холсту */
  const brushTarget = (s) => {
    const [px, py] = mock.pos(s);
    return new THREE.Vector3((px / mw - .5) * BW, BY + (.5 - py / mh) * BH, BT / 2 + .05);
  };
  const T_PAINT0 = .7, T_PAINT1 = 5.0, T_TURN = 5.05, T_WHIP = 5.85, T_HOLD = 7.4, T_RUSH = 7.8, T_END = 8.5;
  const TOTAL = T_END + .1, ROWSN = 12;
  let sPaint = 0, fx = FX, done = false, revealed = false;
  const pq = new THREE.Quaternion(), dn = new THREE.Vector3(0, -1, 0), tmpQ = new THREE.Quaternion(), figQ = new THREE.Quaternion(), tv = new THREE.Vector3(), sh = new THREE.Vector3(), dir = new THREE.Vector3();

  // А: слева, позади мольберта: видна его задняя сторона, а Клоша сидит с другой стороны
  const camA = (t) => ({ p: new THREE.Vector3(portrait ? -52 : -78, 28 + Math.sin(t * .3) * .5, portrait ? -30 : -34 + Math.sin(t * .4) * 1.2), l: new THREE.Vector3(portrait ? -2 : -1, 21, 5), f: portrait ? 52 : 36 });
  // В: из-за плеча Клоши сверху — виден весь холст
  const camB = () => ({ p: new THREE.Vector3(fx - (portrait ? 40 : 50), portrait ? 48 : 46, FZ + (portrait ? 24 : 21)), l: new THREE.Vector3(portrait ? 2 : 1, BY - 1, 0), f: portrait ? 54 : 44 });
  // С: летим в холст так, чтобы он заполнил экран
  const camC = () => {
    const fov = portrait ? 40 : 32, th = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const d = Math.min((BH / 2) / th, (BW / 2) / (th * aspect));
    const cy = BY + BH * .06;
    return { p: new THREE.Vector3(0, cy, BT / 2 + d), l: new THREE.Vector3(0, cy, BT / 2), f: fov };
  };

  const sparks = [], sparkGeo = new THREE.BoxGeometry(.4, .4, .4);
  const sparkMats = [0x7cbd3b, 0xe8e2cf, 0xa6d86a].map(c => new THREE.MeshBasicMaterial({ color: c }));
  for (let i = 0; i < 60; i++) { const m = new THREE.Mesh(sparkGeo, sparkMats[i % 3]); m.visible = false; scene.add(m); sparks.push({ m, v: new THREE.Vector3(), l: 0 }); }

  let t0 = performance.now(), prev = t0, skipped = false;
  canvas.style.opacity = 0; requestAnimationFrame(() => { canvas.style.transition = 'opacity .6s'; canvas.style.opacity = 1; });
  cap.textContent = (c && c.t && c.t['intro.caption']) || 'Клоша рисует сайт…';

  function finish() {
    if (done) return; done = true;
    host.style.transition = 'opacity .35s'; host.style.opacity = 0;
    setTimeout(() => {
      scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m !== skinMat) { if (m.map && m.map !== tex) m.map.dispose(); m.dispose(); } }); });
      renderer.dispose(); renderer.forceContextLoss(); host.remove(); onDone && onDone();
    }, 400);
  }
  function reveal() { if (revealed) return; revealed = true; onReveal && onReveal(); }
  skipBtn.addEventListener('click', () => { skipped = true; reveal(); finish(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') skipBtn.click(); });
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });

  function frame(now) {
    if (done) return;
    const dt = Math.min((now - prev) / 1000, .05); prev = now;
    const t = Number.isFinite(FREEZE) ? FREEZE : (now - t0) / 1000;

    /* прогресс краски: медленно до 78%, потом дорисовывает, пока камера летит */
    // каждая полоса — своё плавное движение: в конце строки кисть замедляется, разворачивается, идёт обратно
    const rowEase = (u) => { const r = Math.floor(u), fr = u - r; return (r + io2(fr)) / ROWSN; };
    const target = t < T_TURN ? rowEase(seg(t, T_PAINT0, T_PAINT1) * ROWSN * .78) : rowEase((.78 + .22 * io2(seg(t, T_WHIP - .1, T_HOLD - .5))) * ROWSN);
    sPaint = Math.max(sPaint, Math.min(target, 1));
    mock.paint(sPaint);
    const touching = (t > T_PAINT0 - .1 && t < T_TURN) || (t > T_WHIP - .1 && sPaint < .999) ? 1 : 0;
    this.touch = lerp(this.touch || 0, touching, .2);
    const tgt = brushTarget(Math.max(sPaint, .001));

    /* Клоша сидит на табурете и рисует, тело слегка поворачивается за кистью */
    fig.position.set(FX, SEAT + 2 - 12, FZ);
    const lookCam = seg(t, T_TURN, T_TURN + .35) * (1 - seg(t, T_WHIP + .05, T_WHIP + .4));
    const cp = camA(t).p;
    const baseYaw = Math.PI + cl((tgt.x - fx) * .02, -.35, .35);
    const wrapA = a => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const toCam = Math.atan2(cp.x - fx, cp.z - FZ), relBase = wrapA(toCam - baseYaw);
    const twist = cl(relBase, -1.3, 1.3) * .5 * io2(lookCam);
    const yaw = baseYaw + twist;
    fig.rotation.set(0, yaw, 0);
    upper.rotation.x = .1 + (BY - tgt.y) * .004 + Math.sin(t * 1.8) * .012;
    fig.updateMatrixWorld(true);

    // рука с кистью тянется к точке на холсте
    const aw = lerp(.9, 0, this.touch);
    const aim = tgt.clone(); aim.z += aw * 4; aim.y += aw * 3 + Math.sin(t * 7) * .12 * this.touch; aim.x += Math.sin(t * 9) * .15 * this.touch;
    rarm.getWorldPosition(sh);
    dir.copy(aim).sub(sh); const dist = dir.length(); dir.normalize();
    tmpQ.setFromUnitVectors(dn, dir); rarm.parent.getWorldQuaternion(figQ).invert(); rarm.quaternion.copy(figQ.multiply(tmpQ));
    // кисть не растягивается: рука просто чуть сдвигается по ручке
    // кончик кисти ровно на холсте: подгоняем, как далеко рука сдвинута по ручке, и не даём пройти сквозь холст
    const tipW = new THREE.Vector3();
    for (let k = 0; k < 3; k++) {
      brush.updateMatrixWorld(true); brush.localToWorld(tipW.set(0, -9.5, 0));
      const e = tv.copy(aim).sub(tipW).dot(dir);
      brush.position.y = cl(brush.position.y - e, -16.5, -4.5);
      rarm.updateMatrixWorld(true);
    }
    brush.updateMatrixWorld(true); brush.localToWorld(tipW.set(0, -9.5, 0));
    const pen = (BT / 2 + .05) - tipW.z;
    if (pen > 0) { brush.position.y = cl(brush.position.y + pen / Math.max(.35, Math.abs(dir.z)), -16.5, -4.5); }
    larm.rotation.x = -.55 + Math.sin(t * 2) * .03;
    rarm.updateMatrixWorld(true);
    if (this.touch > .5 && Math.random() < .55) {
      const q = sparks.find(z => z.l <= 0);
      if (q) { brush.localToWorld(q.m.position.set(0, -9.1, 0)); q.v.set((Math.random() - .5) * 7, 2 + Math.random() * 5, Math.random() * 5); q.l = .8; q.m.visible = true; }
    }
    for (const q of sparks) if (q.l > 0) { q.l -= dt; q.v.y -= 16 * dt; q.m.position.addScaledVector(q.v, dt); q.m.scale.setScalar(Math.max(q.l / .8, .05)); if (q.l <= 0) q.m.visible = false; }
    const dp = dg.attributes.position.array;
    for (let i = 0; i < DN; i++) { dp[i * 3 + 1] += dt * (.6 + (i % 5) * .15); dp[i * 3] += Math.sin(t * .5 + i) * dt * .5; if (dp[i * 3 + 1] > 60) dp[i * 3 + 1] = 0; }
    dg.attributes.position.needsUpdate = true;

    /* голова: следит за кистью, потом поворачивается к камере */
    const rel = wrapA(toCam - yaw);
    const toBrush = cl(wrapA(Math.atan2(tgt.x - fx, tgt.z - FZ) - yaw), -.6, .6);
    head.rotation.y = lerp(toBrush * .7, cl(rel, -1.4, 1.4), io2(lookCam));
    head.rotation.x = lerp(.12 + Math.sin(t * 3) * .02, .0, lookCam);

    /* камера: А (за холстом справа) → В (за плечом) → С (в холст) */
    const A = camA(t), B = camB(), C = camC();
    A.p.lerp(A.l, seg(t, 0, T_WHIP) * .12);
    const w1 = io3(seg(t, T_WHIP, T_WHIP + .5)), w2 = in4(seg(t, T_RUSH, T_RUSH + .55));
    const lerpCam = (a, b, k) => ({ p: a.p.clone().lerp(b.p, k), l: a.l.clone().lerp(b.l, k), f: lerp(a.f, b.f, k) });
    let c = lerpCam(A, B, w1); c = lerpCam(c, C, w2);
    const shake = (w1 > 0 && w1 < 1 ? Math.sin(w1 * Math.PI) : 0) * .35 + (w2 > 0 && w2 < 1 ? w2 * .25 : 0);
    camera.position.copy(c.p).add(tv.set(Math.sin(t * 61) * shake, Math.cos(t * 53) * shake, 0));
    fig.visible = w2 < .1;
    camera.up.set(0, 1, 0); camera.lookAt(c.l);
    camera.rotateZ(Math.sin(w1 * Math.PI) * -.1 + Math.sin(Math.min(w2, 1) * Math.PI) * .05);
    const blur = Math.sin(w1 * Math.PI) * 3.5 + Math.sin(Math.min(w2, 1) * Math.PI) * 4.5;
    canvas.style.filter = blur > .4 ? 'blur(' + blur.toFixed(1) + 'px)' : '';
    cleanMat.opacity = io2(seg(t, T_RUSH + .05, T_RUSH + .45));
    if (Math.abs(camera.fov - c.f) > .01) { camera.fov = c.f; camera.updateProjectionMatrix(); }

    cap.style.opacity = 1 - seg(t, 4.0, 4.4);
    if (t > T_RUSH + .47) reveal();
    renderer.render(scene, camera);
    if (t >= T_END) finish();
  }
  const ctxObj = {};
  requestAnimationFrame(function loop(now) { if (done) return; frame.call(ctxObj, now); if (!done) requestAnimationFrame(loop); });
  return { skip: () => skipBtn.click() };
}
