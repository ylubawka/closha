// Лягушка: маленькая 3D-лягушка из кубиков. Нажми на неё — подпрыгнет и квакнет.
// Звук квакания синтезируется в браузере (без mp3-файлов).

let audioCtx = null;

function croak() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = audioCtx || new AC();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const ctx = audioCtx;
  const now = ctx.currentTime;

  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);

  // два «ква» подряд
  [0, 0.34].forEach((off, n) => {
    const t0 = now + off;
    const dur = 0.27;
    const base = n === 0 ? 150 : 135;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base * 0.8, t0);
    osc.frequency.exponentialRampToValueAtTime(base * 1.9, t0 + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 1.1, t0 + dur);

    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(base * 1.6, t0);
    osc2.frequency.exponentialRampToValueAtTime(base * 3.0, t0 + 0.07);
    osc2.frequency.exponentialRampToValueAtTime(base * 1.8, t0 + dur);
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;

    // «бульканье» — быстрая амплитудная модуляция
    const am = ctx.createGain();
    am.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 42;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.45;
    lfo.connect(lfoDepth).connect(am.gain);

    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = 3.5;
    filt.frequency.setValueAtTime(500, t0);
    filt.frequency.exponentialRampToValueAtTime(1500, t0 + 0.1);
    filt.frequency.exponentialRampToValueAtTime(700, t0 + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.9, t0 + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(filt);
    osc2.connect(g2).connect(filt);
    filt.connect(am).connect(env).connect(master);

    [osc, osc2, lfo].forEach(o => { o.start(t0); o.stop(t0 + dur + 0.05); });
  });
}

export function initFrog(THREE) {
  const btn = document.getElementById('frog');
  const canvas = document.getElementById('frogCanvas');
  const bubble = document.getElementById('frogBubble');
  if (!btn || !canvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 100);
  camera.position.set(0, 7, 24);
  camera.lookAt(0, 3.2, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(6, 12, 14);
  scene.add(sun);

  const M = c => new THREE.MeshLambertMaterial({ color: c });
  const green = M(0x44b855), dark = M(0x2f8f40), belly = M(0xb6ec9a);
  const white = M(0xffffff), black = M(0x111111), pink = M(0xff94a8), mouthM = M(0x1d5a28), sacM = M(0xffc3a0);
  const box = (w, h, d, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    (parent || frog).add(m);
    return m;
  };

  const frog = new THREE.Group();
  scene.add(frog);

  const body = new THREE.Group();
  frog.add(body);
  box(7, 4, 6.4, green, 0, 2.6, 0, body);
  box(5, 2.2, 0.3, belly, 0, 1.6, 3.2, body);
  box(2.2, 2.2, 2.2, green, -2.3, 5.2, 1.4, body);
  box(2.2, 2.2, 2.2, green, 2.3, 5.2, 1.4, body);

  const eyes = [];
  [-2.3, 2.3].forEach(x => {
    const e = new THREE.Group();
    e.position.set(x, 5.3, 2.55);
    box(1.7, 1.7, 0.3, white, 0, 0, 0, e);
    box(0.9, 1.1, 0.3, black, 0, -0.05, 0.25, e);
    body.add(e);
    eyes.push(e);
  });

  box(4.6, 0.28, 0.3, mouthM, 0, 2.2, 3.25, body);
  box(0.9, 0.9, 0.2, pink, -2.8, 1.8, 3.25, body);
  box(0.9, 0.9, 0.2, pink, 2.8, 1.8, 3.25, body);
  box(0.35, 0.35, 0.2, dark, -0.7, 3.5, 3.25, body);
  box(0.35, 0.35, 0.2, dark, 0.7, 3.5, 3.25, body);

  // горловой мешок — надувается при кваканьи
  const sac = box(3.4, 1.8, 1.8, sacM, 0, 0.9, 3.0, body);
  sac.scale.setScalar(0.6);

  // лапы
  [-1, 1].forEach(s => {
    box(2.0, 1.8, 5.0, dark, s * 4.1, 1.0, -0.4, frog);
    box(2.8, 0.8, 2.4, dark, s * 4.3, 0.4, 2.6, frog);
    box(1.4, 2.4, 1.4, green, s * 2.4, 1.2, 3.0, frog);
    box(2.0, 0.6, 1.4, dark, s * 2.4, 0.3, 3.8, frog);
  });

  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  fit(); addEventListener('resize', fit);

  let mx = 0;
  addEventListener('pointermove', e => { mx = e.clientX / innerWidth - 0.5; });

  let hopT = -1, croakT = -1, nextBlink = 2, blinkT = -1;
  const clock = new THREE.Clock();

  let taps = 0, tapT = 0;
  btn.addEventListener('click', () => {
    // три быстрых нажатия подряд открывают мини-игру
    const nowT = performance.now(); taps = nowT - tapT < 900 ? taps + 1 : 1; tapT = nowT;
    if (taps >= 3) { taps = 0; import('./game.js').then(m => m.openGame()).catch(e => console.warn(e)); }
    croak();
    hopT = 0; croakT = 0;
    bubble.classList.remove('show');
    void bubble.offsetWidth;
    bubble.classList.add('show');
  });

  (function loop() {
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    // дыхание
    body.scale.y = 1 + Math.sin(t * 2.2) * 0.025;

    // прыжок
    if (hopT >= 0) {
      hopT += dt;
      const k = hopT / 0.55;
      if (k >= 1) { hopT = -1; frog.position.y = 0; frog.scale.set(1, 1, 1); }
      else {
        frog.position.y = Math.sin(k * Math.PI) * 4.5;
        const sq = 1 + Math.sin(k * Math.PI) * 0.12;
        frog.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      }
    }
    // горловой мешок: два всплеска в такт двум «ква»
    let sacS = 0.6;
    if (croakT >= 0) {
      croakT += dt;
      const p = (croakT % 0.34) / 0.27;
      if (croakT < 0.7) sacS = 0.6 + (p < 1 ? Math.sin(p * Math.PI) * 0.9 : 0);
      else croakT = -1;
    }
    sac.scale.setScalar(sacS);

    // моргание
    if (t > nextBlink && blinkT < 0) blinkT = 0;
    if (blinkT >= 0) {
      blinkT += dt;
      const b = blinkT < 0.07 ? 1 - blinkT / 0.07 : 1 - Math.max(0, 1 - (blinkT - 0.07) / 0.07);
      eyes.forEach(e => (e.scale.y = Math.max(0.1, b)));
      if (blinkT > 0.14) { blinkT = -1; nextBlink = t + 2 + Math.random() * 3; eyes.forEach(e => (e.scale.y = 1)); }
    }

    // смотрит на курсор
    frog.rotation.y += ((-0.35 + mx * 0.9) - frog.rotation.y) * 0.08;

    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
}
