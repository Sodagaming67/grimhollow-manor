import * as THREE from 'three';
import { pbr, shadowy, makeRng } from './util.js';

// ---------- Shared materials (made after textures load) ----------
export let M = {};
export function makeMaterials() {
  M = {
    wall: (rx, ry) => pbr('painted_plaster_wall', rx, ry, { color: 0xefe9df }),
    flaky: pbr('white_rough_plaster', 1, 1, { color: 0xe8e2d6 }),
    trim: pbr('painted_plaster_wall', 0.4, 0.4, { color: 0xf0ece4 }),
    trimDark: pbr('worn_plaster_wall', 0.4, 0.4, { color: 0xd6d0c4, normalScale: 0.5 }),
    door: pbr('worn_plaster_wall', 0.5, 0.8, { color: 0xb8b3a8, normalScale: 0.6 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xb08a3e, metalness: 0.85, roughness: 0.45 }),
    darkWood: pbr('weathered_planks', 1, 1, { color: 0x8a7a68 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2b2622, metalness: 0.7, roughness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x9aa59a, metalness: 0.2, roughness: 0.15, transparent: true, opacity: 0.35 }),
    darkness: new THREE.MeshBasicMaterial({ color: 0x050403 }),
  };
}

export function box(w, h, d, mat, x = 0, y = 0, z = 0, parent) {
  const m = shadowy(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat));
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}

// ---------- Walls with arched openings ----------
// Built flat: u = along the wall, v = up. Openings: { u, w, hs } (center, width, height where the arch starts)
export function archWall(len, height, thick, openings, mat, windows = []) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  const sorted = [...openings].sort((a, b) => a.u - b.u);
  for (const o of sorted) {
    const l = o.u - o.w / 2, r = o.u + o.w / 2;
    s.lineTo(l, 0);
    if (o.rect) {
      s.lineTo(l, o.hs);
      s.lineTo(r, o.hs);
    } else {
      s.lineTo(l, o.hs);
      s.absarc(o.u, o.hs, o.w / 2, Math.PI, 0, true);
    }
    s.lineTo(r, 0);
  }
  s.lineTo(len, 0);
  s.lineTo(len, height);
  s.lineTo(0, height);
  s.lineTo(0, 0);
  // window holes that don't touch the floor: { u, w, y0, hs }
  for (const o of windows) {
    const hole = new THREE.Path();
    const l = o.u - o.w / 2, r = o.u + o.w / 2;
    hole.moveTo(l, o.y0);
    hole.lineTo(l, o.hs);
    if (o.rect) hole.lineTo(r, o.hs);
    else hole.absarc(o.u, o.hs, o.w / 2, Math.PI, 0, true);
    hole.lineTo(r, o.y0);
    hole.lineTo(l, o.y0);
    s.holes.push(hole);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 24 });
  return shadowy(new THREE.Mesh(geo, mat));
}

// Arch-shaped band of molding around an opening
export function archBand(w, hs, width, depth, mat) {
  const r = w / 2, R = r + width;
  const s = new THREE.Shape();
  s.moveTo(-R, 0);
  s.lineTo(-R, hs);
  s.absarc(0, hs, R, Math.PI, 0, true);
  s.lineTo(R, 0);
  s.lineTo(r, 0);
  s.lineTo(r, hs);
  s.absarc(0, hs, r, 0, Math.PI, false);
  s.lineTo(-r, 0);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 32,
  });
  return shadowy(new THREE.Mesh(geo, mat));
}

// Fancy arched doorway: layered molding, pilasters, fanlight window with tracery, gold scrollwork
// Returned group faces +z (the room side). Origin = bottom center of the opening, on the wall face.
export function archDoorway(w, hs) {
  const g = new THREE.Group();
  const r = w / 2;
  // layered molding bands
  const b1 = archBand(w, hs, 0.35, 0.12, M.trim);
  b1.position.z = 0.02;
  g.add(b1);
  const b2 = archBand(w + 0.7, hs, 0.18, 0.2, M.trimDark);
  b2.position.z = 0.02;
  g.add(b2);
  const b3 = archBand(w + 1.06, hs, 0.12, 0.08, M.trim);
  b3.position.z = 0.02;
  g.add(b3);

  // pilasters on both sides
  for (const side of [-1, 1]) {
    const px = side * (r + 0.85);
    box(0.7, hs - 0.2, 0.32, M.trim, px, (hs - 0.2) / 2, 0.16, g);
    box(0.9, 1.1, 0.42, M.trimDark, px, 0.55, 0.21, g); // base block
    box(0.95, 0.35, 0.48, M.trim, px, hs - 0.1, 0.24, g); // capital
    box(1.05, 0.12, 0.52, M.trimDark, px, hs + 0.1, 0.26, g);
    // fluting grooves
    for (let i = -1; i <= 1; i++) box(0.06, hs - 2, 0.04, M.trimDark, px + i * 0.18, hs / 2 + 0.3, 0.33, g);
    // gold scroll on the capital
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 16, Math.PI * 1.5), M.gold);
    scroll.position.set(px, hs - 0.1, 0.5);
    g.add(scroll);
  }

  // transom bar across the arch spring line
  box(w + 0.1, 0.4, 0.5, M.trim, 0, hs, 0.1, g);
  box(w + 0.3, 0.1, 0.58, M.trimDark, 0, hs + 0.22, 0.1, g);
  // gold garland on the transom
  for (let i = -3; i <= 3; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), M.gold);
    leaf.scale.set(1.4, 0.7, 0.6);
    leaf.position.set(i * 0.32, hs - 0.02 - Math.cos((i / 3) * 1.4) * 0.12, 0.38);
    leaf.rotation.z = i * 0.3;
    g.add(leaf);
  }
  const crest = new THREE.Mesh(new THREE.TorusKnotGeometry(0.12, 0.04, 48, 6, 2, 3), M.gold);
  crest.position.set(0, hs + 0.05, 0.42);
  g.add(crest);

  // keystone at the top
  const key = box(0.55, 0.75, 0.4, M.trim, 0, hs + r + 0.25, 0.2, g);
  key.scale.x = 0.9;

  // fanlight: glass half-circle with web tracery
  const pane = new THREE.Mesh(new THREE.CircleGeometry(r, 32, 0, Math.PI), M.glass);
  pane.position.set(0, hs + 0.2, -0.1);
  g.add(pane);
  const tr = 0.045;
  const traceryMat = M.trim;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.42, tr, 6, 24, Math.PI), traceryMat);
  ring.position.set(0, hs + 0.2, -0.05);
  g.add(ring);
  for (let i = 0; i < 5; i++) {
    const a = (i / 4) * Math.PI;
    // spokes
    const spoke = box(tr * 2, r * 0.6, tr * 2, traceryMat, 0, 0, 0, g);
    spoke.position.set(Math.cos(a) * r * 0.71, hs + 0.2 + Math.sin(a) * r * 0.71, -0.05);
    spoke.rotation.z = a - Math.PI / 2;
    // petals between spokes
    if (i < 4) {
      const pa = a + Math.PI / 8;
      const petal = new THREE.Mesh(new THREE.TorusGeometry(r * 0.28, tr, 6, 20), traceryMat);
      petal.scale.set(0.55, 1, 1);
      petal.position.set(Math.cos(pa) * r * 0.66, hs + 0.2 + Math.sin(pa) * r * 0.66, -0.05);
      petal.rotation.z = pa - Math.PI / 2;
      g.add(petal);
    }
  }
  return g;
}

// ---------- Tall carved double doors ----------
// Faces +z. Origin = bottom center. openL / openR = how far each leaf swings (radians)
export function doubleDoor(w, h, { openL = 0, openR = 0, windows = true, seed = 1 } = {}) {
  const rng = makeRng(seed);
  const g = new THREE.Group();
  // deep frame
  box(w + 1.2, 0.5, 0.5, M.trim, 0, h + 0.25, 0.1, g);
  box(w + 1.5, 0.15, 0.62, M.trimDark, 0, h + 0.55, 0.1, g);
  box(w + 1.7, 0.25, 0.7, M.trim, 0, h + 0.75, 0.1, g);
  for (const side of [-1, 1]) {
    box(0.6, h, 0.5, M.trim, side * (w / 2 + 0.3), h / 2, 0.1, g);
    box(0.15, h, 0.6, M.trimDark, side * (w / 2 + 0.67), h / 2, 0.1, g);
    box(0.8, 1.0, 0.65, M.trimDark, side * (w / 2 + 0.35), 0.5, 0.12, g);
  }
  // dark space behind (so open doors show a black room)
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), M.darkness);
  back.position.set(0, h / 2, -0.25);
  g.add(back);

  const lw = w / 2;
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(side * lw, 0, 0);
    hinge.rotation.y = side * (side < 0 ? openL : openR) * -1;
    g.add(hinge);
    const leaf = new THREE.Group();
    leaf.position.x = -side * lw / 2;
    hinge.add(leaf);
    box(lw - 0.03, h, 0.14, M.door, 0, h / 2, 0, leaf);
    // carved panels
    const rows = 4;
    const ph = (h - 0.8) / rows;
    for (let i = 0; i < rows; i++) {
      const py = 0.4 + ph * (i + 0.5);
      const pw = lw - 0.45, phh = ph - 0.3;
      box(pw, phh, 0.04, M.door, 0, py, 0.09, leaf);
      // molding frame around panel
      box(pw + 0.12, 0.06, 0.06, M.trimDark, 0, py + phh / 2, 0.1, leaf);
      box(pw + 0.12, 0.06, 0.06, M.trimDark, 0, py - phh / 2, 0.1, leaf);
      box(0.06, phh, 0.06, M.trimDark, -pw / 2, py, 0.1, leaf);
      box(0.06, phh, 0.06, M.trimDark, pw / 2, py, 0.1, leaf);
      if (windows && i === rows - 1) {
        // small oval window letting light through
        const oval = new THREE.Mesh(new THREE.CircleGeometry(0.12, 20), new THREE.MeshBasicMaterial({ color: 0xfff6e6 }));
        oval.scale.y = 2.2;
        oval.position.set(0, py, 0.115);
        leaf.add(oval);
      } else {
        // carved rosette
        const ros = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.05, 16), M.door);
        ros.rotation.x = Math.PI / 2;
        ros.position.set(0, py, 0.12);
        leaf.add(ros);
        const petals = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 12), M.trimDark);
        petals.position.set(0, py, 0.15);
        leaf.add(petals);
        const ell = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.02, 6, 24), M.trimDark);
        ell.scale.y = phh / 0.75;
        ell.position.set(0, py, 0.12);
        leaf.add(ell);
      }
    }
    // iron bolts and a rusty lock plate
    box(0.05, 0.6, 0.05, M.iron, -side * (lw / 2 - 0.12), h * 0.55, 0.1, leaf);
    if (side < 0) box(0.18, 0.3, 0.04, M.iron, lw / 2 - 0.15, h * 0.42, 0.1, leaf);
    leaf.rotation.z = (rng() - 0.5) * 0.004; // a little crooked
  }
  return g;
}

// ---------- Crown molding (cornice) profile, extruded along a wall ----------
const corniceShape = (() => {
  const s = new THREE.Shape();
  const pts = [[0, 0], [0.12, 0], [0.12, 0.08], [0.2, 0.12], [0.24, 0.28], [0.36, 0.34], [0.36, 0.42], [0.5, 0.5],
    [0.56, 0.7], [0.72, 0.78], [0.72, 0.92], [0.86, 0.98], [0.86, 1.1], [0, 1.1]];
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) s.lineTo(...p);
  return s;
})();
export function cornice(len) {
  const geo = new THREE.ExtrudeGeometry(corniceShape, { depth: len, bevelEnabled: false });
  return shadowy(new THREE.Mesh(geo, M.trim));
}

// Little repeating blocks under the cornice (dentils)
export function dentils(len, step = 0.28) {
  const n = Math.floor(len / step);
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.14, 0.18, 0.14), M.trimDark, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m.makeTranslation(0.07, 0, i * step + step / 2);
    inst.setMatrixAt(i, m);
  }
  shadowy(inst);
  return inst;
}
