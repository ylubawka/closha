import * as THREE from './lib/three.module.min.js';

function setUV(geo, rects, flipBottom) {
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

function makePart(tex, w, h, d, u, v, grow) {
  const geo = new THREE.BoxGeometry(w + grow, h + grow, d + grow);
  setUV(geo, [
    [u + d + w, v + d, d, h],
    [u, v + d, d, h],
    [u + d, v, w, d],
    [u + d + w, v, w, d],
    [u + d, v + d, w, h],
    [u + d * 2 + w, v + d, w, h]
  ], true);
  const mat = grow
    ? new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.1, side: THREE.FrontSide, depthWrite: true })
    : new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  if (grow) mesh.renderOrder = 1;
  return mesh;
}

export function buildSkin(tex, slim) {
  const group = new THREE.Group();
  const armWidth = slim ? 3 : 4;
  const defs = {
    head: { s: [8, 8, 8], b: [0, 0], o: [32, 0], p: [0, 28] },
    body: { s: [8, 12, 4], b: [16, 16], o: [16, 32], p: [0, 18] },
    rarm: { s: [armWidth, 12, 4], b: [40, 16], o: [40, 32], p: [-(4 + armWidth / 2), 18] },
    larm: { s: [armWidth, 12, 4], b: [32, 48], o: [48, 48], p: [4 + armWidth / 2, 18] },
    rleg: { s: [4, 12, 4], b: [0, 16], o: [0, 32], p: [-2, 6] },
    lleg: { s: [4, 12, 4], b: [16, 48], o: [0, 48], p: [2, 6] }
  };
  const parts = {};
  for (const key in defs) {
    const def = defs[key];
    const pivot = new THREE.Group();
    pivot.add(
      makePart(tex, ...def.s, ...def.b, 0),
      makePart(tex, ...def.s, ...def.o, key === 'head' ? 1 : 0.7)
    );
    pivot.position.set(def.p[0], def.p[1], 0);
    group.add(pivot);
    parts[key] = pivot;
  }
  group.userData.parts = parts;
  return group;
}

export function isSlim(img) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  context.drawImage(img, 0, 0);
  const data = context.getImageData(54, 20, 2, 12).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] !== 0) return false;
  }
  return true;
}
