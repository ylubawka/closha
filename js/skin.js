import * as THREE from 'three';

const loader = new THREE.TextureLoader();
export function loadTex(src) {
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

// ---------- модель скина 64x64 ----------
export function setUV(geo, rects, flipBottom) {
  // порядок граней BoxGeometry: +x, -x, +y, -y, +z, -z
  const uv = geo.attributes.uv;
  rects.forEach((r, f) => {
    const [x, y, w, h] = r;
    const u0 = x / 64, u1 = (x + w) / 64;
    let vt = 1 - y / 64, vb = 1 - (y + h) / 64;
    if (flipBottom && f === 3) [vt, vb] = [vb, vt];
    const o = f * 4;
    uv.setXY(o, u0, vt); uv.setXY(o + 1, u1, vt);
    uv.setXY(o + 2, u0, vb); uv.setXY(o + 3, u1, vb);
  });
  uv.needsUpdate = true;
}

export function makePart(tex, w, h, d, u, v, grow) {
  const geo = new THREE.BoxGeometry(w + grow, h + grow, d + grow);
  setUV(geo, [
    [u + d + w, v + d, d, h],   // +x
    [u, v + d, d, h],           // -x
    [u + d, v, w, d],           // верх
    [u + d + w, v, w, d],       // низ
    [u + d, v + d, w, h],       // перед
    [u + d * 2 + w, v + d, w, h] // зад
  ], true);
  // основной слой — сплошной, внешний слой — с настоящей полупрозрачностью
  const mat = grow
    ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1, side: THREE.FrontSide, depthWrite: true })
    : new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const m = new THREE.Mesh(geo, mat);
  if (grow) m.renderOrder = 1;
  return m;
}

export function buildSkin(tex, slim) {
  const g = new THREE.Group();
  const aw = slim ? 3 : 4;
  // [w,h,d, u,v, overlay u,v, x,y]
  const defs = {
    head:  { s: [8, 8, 8], b: [0, 0],   o: [32, 0],  p: [0, 28] },
    body:  { s: [8, 12, 4], b: [16, 16], o: [16, 32], p: [0, 18] },
    rarm:  { s: [aw, 12, 4], b: [40, 16], o: [40, 32], p: [-(4 + aw / 2), 18] },
    larm:  { s: [aw, 12, 4], b: [32, 48], o: [48, 48], p: [4 + aw / 2, 18] },
    rleg:  { s: [4, 12, 4], b: [0, 16],  o: [0, 32],  p: [-2, 6] },
    lleg:  { s: [4, 12, 4], b: [16, 48], o: [0, 48],  p: [2, 6] }
  };
  const parts = {};
  for (const k in defs) {
    const d = defs[k];
    const pivot = new THREE.Group();
    const base = makePart(tex, ...d.s, ...d.b, 0);
    const over = makePart(tex, ...d.s, ...d.o, k === 'head' ? 1.0 : 0.7);
    pivot.add(base, over);
    pivot.position.set(d.p[0], d.p[1], 0);
    g.add(pivot);
    parts[k] = pivot;
  }
  g.userData.parts = parts;
  return g;
}

export function isSlim(img) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  const d = x.getImageData(54, 20, 2, 12).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] !== 0) return false;
  return true;
}

export function makeRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.setClearColor(0x000000, 0);
  return r;
}

export function fit(renderer, camera, el) {
  const w = el.clientWidth, h = el.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

