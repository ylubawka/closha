// Пасхалка: три быстрых нажатия на лягушку открывают мини-игру «прыгай вверх по кувшинкам» (как Doodle Jump).
// Управление: стрелки или A/D на клавиатуре, на телефоне — веди пальцем по оси X.

const W = 360, H = 560, STEP = 1 / 60;
const GRAV = .42, JUMP = -11.5;

let audio = null;
function blip(freq = 520) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    audio = audio || new AC(); if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(freq * .7, t); o.frequency.exponentialRampToValueAtTime(freq * 1.4, t + .09);
    g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0001, t + .11);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .12);
  } catch (e) {}
}
const best = { get() { try { return +localStorage.getItem('frogBest') || 0; } catch (e) { return 0; } }, set(v) { try { localStorage.setItem('frogBest', String(v)); } catch (e) {} } };
const rand = (a, b) => a + Math.random() * (b - a);

export function openGame() {
  if (document.getElementById('game')) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  /* --- разметка (всё через textContent) --- */
  const root = document.createElement('div');
  root.id = 'game'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Мини-игра с лягушкой');
  const box = document.createElement('div'); box.className = 'game__box';
  const canvas = document.createElement('canvas'); canvas.width = W * dpr; canvas.height = H * dpr;
  const close = document.createElement('button'); close.type = 'button'; close.className = 'game__close'; close.textContent = '✕'; close.setAttribute('aria-label', 'Закрыть игру');
  const over = document.createElement('div'); over.className = 'game__over'; over.hidden = true;
  const overT = document.createElement('p'), overS = document.createElement('p'); overS.className = 'game__sub';
  const again = document.createElement('button'); again.type = 'button'; again.className = 'btn'; again.textContent = 'Ещё раз';
  const out = document.createElement('button'); out.type = 'button'; out.className = 'btn btn--line'; out.textContent = 'Выйти';
  over.append(overT, overS, again, out);
  const hint = document.createElement('p'); hint.className = 'game__hint'; hint.textContent = 'A / D или ← / → · на телефоне веди пальцем по экрану';
  box.append(canvas, close, over); root.append(box, hint);
  document.body.append(root);
  const prevOverflow = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden';
  close.focus();

  const c = canvas.getContext('2d'); c.scale(dpr, dpr); c.imageSmoothingEnabled = false;
  const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

  /* --- состояние --- */
  let frog, plats, topY, score, climbed, dead, raf = 0, last = 0, acc = 0, paused = false, bestNow = best.get(), lastCrumble = false;
  const stars = Array.from({ length: 28 }, () => ({ x: rand(0, W), y: rand(0, H), s: Math.random() < .3 ? 3 : 2, k: rand(.15, .5) }));
  const keys = { l: false, r: false }; let ptrX = null;

  const diff = () => Math.min(1, score / 300);
  function addPlat() {
    const d = diff(), gap = 52 + Math.random() * (34 + d * 44) + d * 12;
    topY -= gap;
    let t = 0; const r = Math.random();
    if (score > 12 && !lastCrumble && r < .1 + .16 * d) t = 2; else if (score > 25 && r < .32 + .2 * d) t = 1;
    lastCrumble = t === 2;
    const w = 72 - d * 24;
    plats.push({ x: rand(6, W - w - 6), y: topY, w, t, vx: t === 1 ? (Math.random() < .5 ? -1 : 1) * (.9 + d * 1.2) : 0, broken: false });
  }
  function reset() {
    plats = [{ x: W / 2 - 40, y: H - 46, w: 80, t: 0, vx: 0, broken: false }]; topY = H - 46; score = 0; climbed = 0; dead = false; lastCrumble = false;
    while (topY > -60) addPlat();
    frog = { x: W / 2, y: H - 46, vx: 0, vy: JUMP, face: 1 };
    over.hidden = true; last = 0; acc = 0;
    canvas.focus && canvas.focus();
  }

  function update() {
    if (ptrX !== null) {
      const targetX = Math.max(12, Math.min(W - 12, ptrX));
      if (targetX > frog.x + .5) frog.face = 1;
      else if (targetX < frog.x - .5) frog.face = -1;
      frog.x = targetX;
      frog.vx = 0;
    } else {
      const dir = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), target = dir * 4.6;
      frog.vx += (target - frog.vx) * .22; if (dir) frog.face = dir;
      frog.x += frog.vx; if (frog.x < -12) frog.x = W + 12; else if (frog.x > W + 12) frog.x = -12;
    }
    const prev = frog.y; frog.vy += GRAV; frog.y += frog.vy;
    for (const p of plats) {
      if (p.t === 1) { p.x += p.vx; if (p.x < 0 || p.x + p.w > W) p.vx *= -1; }
      if (p.broken) { p.y += 7; continue; }
      if (frog.vy > 0 && prev <= p.y + 2 && frog.y >= p.y && frog.x + 10 > p.x && frog.x - 10 < p.x + p.w) {
        frog.y = p.y; frog.vy = JUMP; blip(p.t === 2 ? 300 : 520);
        if (p.t === 2) p.broken = true;
      }
    }
    if (frog.y < H * .42) {
      const dy = H * .42 - frog.y; frog.y += dy; topY += dy; climbed += dy; score = Math.floor(climbed / 10);
      plats.forEach(p => { p.y += dy; }); stars.forEach(s => { s.y += dy * s.k; if (s.y > H) { s.y -= H; s.x = rand(0, W); } });
      while (topY > -40) addPlat();
    }
    plats = plats.filter(p => p.y < H + 40);
    if (frog.y > H + 70) finish();
  }

  function finish() {
    dead = true;
    const isBest = score > bestNow; if (isBest) { bestNow = score; best.set(score); }
    overT.textContent = isBest && score > 0 ? 'Новый рекорд!' : 'Ква… упала';
    overS.textContent = 'Счёт: ' + score + ' · Рекорд: ' + bestNow;
    over.hidden = false; again.focus();
  }

  /* --- отрисовка --- */
  function drawPlat(p) {
    const cols = p.t === 2 ? ['#e8e2cf', '#b9b29b'] : p.t === 1 ? ['#6fd0e8', '#3d93ad'] : ['#7cbd3b', '#4a8a26'];
    R(p.x, p.y, p.w, 6, cols[0]); R(p.x + 3, p.y + 6, p.w - 6, 5, cols[1]); R(p.x + 6, p.y + 11, p.w - 12, 3, cols[1]);
    R(p.x + p.w * .35, p.y, 5, 2, 'rgba(255,255,255,.35)');
    if (p.t === 2) { R(p.x + p.w * .45, p.y, 2, 9, '#6b6552'); R(p.x + p.w * .45 + 2, p.y + 4, 4, 2, '#6b6552'); }
  }
  function drawFrog() {
    const x = Math.round(frog.x), y = Math.round(frog.y), up = frog.vy < 0, f = frog.face;
    const G = '#44b855', D = '#2f8f40', B = '#b6ec9a';
    if (up) { R(x - 10, y - 8, 6, 9, D); R(x + 4, y - 8, 6, 9, D); R(x - 12, y, 8, 3, D); R(x + 4, y, 8, 3, D); }
    else { R(x - 14, y - 11, 7, 8, D); R(x + 7, y - 11, 7, 8, D); R(x - 16, y - 4, 9, 4, D); R(x + 7, y - 4, 9, 4, D); }
    R(x - 11, y - (up ? 22 : 19), 22, up ? 15 : 13, G); R(x - 7, y - (up ? 13 : 11), 14, 5, B);
    R(x - 12, y - (up ? 28 : 25), 9, 8, G); R(x + 3, y - (up ? 28 : 25), 9, 8, G);
    R(x - 10, y - (up ? 27 : 24), 6, 6, '#fff'); R(x + 4, y - (up ? 27 : 24), 6, 6, '#fff');
    R(x - 8 + f * 1.5, y - (up ? 25 : 22), 3, 4, '#111'); R(x + 6 + f * 1.5, y - (up ? 25 : 22), 3, 4, '#111');
    R(x - 5, y - (up ? 16 : 14), 10, 2, '#1d5a28');
  }
  function draw() {
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b3a24'); g.addColorStop(1, '#04140c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    stars.forEach(s => R(s.x, s.y, s.s, s.s, 'rgba(239,233,214,.22)'));
    plats.forEach(drawPlat); drawFrog();
    c.font = '700 20px Comfortaa, Nunito, sans-serif'; c.textBaseline = 'top'; c.fillStyle = '#efe9d6'; c.textAlign = 'left'; c.fillText(String(score), 14, 12);
    c.font = '700 13px Nunito, sans-serif'; c.fillStyle = '#9cbba9'; c.textAlign = 'right'; c.fillText('рекорд ' + Math.max(bestNow, score), W - 64, 16);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (paused) { last = now; return; }
    if (!last) last = now;
    acc = Math.min(acc + (now - last) / 1000, .1); last = now;
    while (acc >= STEP) { if (!dead) update(); acc -= STEP; }
    draw();
  }

  /* --- ввод и закрытие --- */
  const kd = e => {
    if (e.key === 'Escape') return shut();
    if (e.code === 'KeyA' || e.key === 'a' || e.key === 'A' || e.key === 'ф' || e.key === 'Ф' || e.key === 'ArrowLeft') { keys.l = true; e.preventDefault(); }
    if (e.code === 'KeyD' || e.key === 'd' || e.key === 'D' || e.key === 'в' || e.key === 'В' || e.key === 'ArrowRight') { keys.r = true; e.preventDefault(); }
  };
  const ku = e => {
    if (e.code === 'KeyA' || e.key === 'a' || e.key === 'A' || e.key === 'ф' || e.key === 'Ф' || e.key === 'ArrowLeft') keys.l = false;
    if (e.code === 'KeyD' || e.key === 'd' || e.key === 'D' || e.key === 'в' || e.key === 'В' || e.key === 'ArrowRight') keys.r = false;
  };
  const moveToPointer = e => {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    ptrX = (e.clientX - r.left) / r.width * W;
  };
  canvas.addEventListener('pointerdown', e => {
    moveToPointer(e);
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (ptrX !== null) moveToPointer(e);
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => canvas.addEventListener(t, () => { ptrX = null; }));
  canvas.style.touchAction = 'none';
  const vis = () => { paused = document.hidden; };
  function shut() {
    cancelAnimationFrame(raf); document.removeEventListener('keydown', kd); document.removeEventListener('keyup', ku); document.removeEventListener('visibilitychange', vis);
    document.documentElement.style.overflow = prevOverflow; root.remove();
  }
  document.addEventListener('keydown', kd); document.addEventListener('keyup', ku); document.addEventListener('visibilitychange', vis);
  close.addEventListener('click', shut); out.addEventListener('click', shut); again.addEventListener('click', reset);
  root.addEventListener('pointerdown', e => { if (e.target === root) shut(); });

  reset(); raf = requestAnimationFrame(loop);
}
