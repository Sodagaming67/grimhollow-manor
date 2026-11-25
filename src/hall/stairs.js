import * as THREE from 'three';
import { pbr, shadowy, makeRng, canvasTex, fbm } from './util.js';
import { M, box, doubleDoor, archBand } from './architecture.js';

// ---------- Staircase layout (meters) ----------
// A giant "imperial" staircase at the end of the hall:
// one wide flight up to a landing, which splits into two flights climbing back toward you to two balconies.
export const STAIR = {
  zBase: -44,      // where the first step starts
  zLanding: -53,   // where the central flight reaches the landing
  zBack: -60,      // back wall
  landY: 5,        // landing height
  topY: 10,        // balcony height
  zBalc: -40,      // front edge of the balconies
  cw: 4,           // half-width of the central flight
  sx0: 5.5,        // inner edge of the side flights (x)
  sx1: 9,          // outer edge (the side wall)
  steps: 20,
};
const S = STAIR;
const RISE = S.landY / S.steps;                    // 0.25 m per step
const RUN = (S.zBase - S.zLanding) / S.steps;      // 0.45 m per step

// Height of each walkable surface
const centralH = (z) => (Math.min(S.steps - 1, Math.max(0, Math.floor((S.zBase - z) / RUN))) + 1) * RISE;
const sideH = (z) => S.landY + (Math.min(S.steps - 1, Math.max(0, Math.floor((z - S.zLanding) / RUN))) + 1) * RISE;
// smooth versions for railings
const centralSlope = (z) => ((S.zBase - z) / RUN) * RISE;
const sideSlope = (z) => S.landY + ((z - S.zLanding) / RUN) * RISE;

// Gap in the left railing where it has broken off
const BROKEN = { z0: -50, z1: -48.2 };

// ---------- What you can stand on and bump into ----------
export const surfaces = [
  { x0: -S.cw, x1: S.cw, z0: S.zLanding, z1: S.zBase, h: (x, z) => centralH(z), solid: true },
  { x0: -S.sx1, x1: S.sx1, z0: S.zBack, z1: S.zLanding, h: () => S.landY, solid: true },
  { x0: S.sx0, x1: S.sx1, z0: S.zLanding, z1: S.zBase, h: (x, z) => sideH(z), solid: true },
  { x0: -S.sx1, x1: -S.sx0, z0: S.zLanding, z1: S.zBase, h: (x, z) => sideH(z), solid: true },
  { x0: S.sx0, x1: S.sx1, z0: S.zBase, z1: S.zBalc, h: () => S.topY, solid: false },
  { x0: -S.sx1, x1: -S.sx0, z0: S.zBase, z1: S.zBalc, h: () => S.topY, solid: false },
];
export const railings = [];
const rail = (x0, x1, z0, z1, y) => railings.push({ x0, x1, z0, z1, y });
for (const s of [-1, 1]) {
  const [a, b] = s > 0 ? [S.cw, S.cw + 0.3] : [-S.cw - 0.3, -S.cw];
  rail(a, b, S.zLanding, S.zBase, (x, z) => centralSlope(z));                         // sides of the central flight
  const [c, d] = s > 0 ? [S.cw, S.sx0] : [-S.sx0, -S.cw];
  rail(c, d, S.zLanding - 0.15, S.zLanding + 0.15, () => S.landY);                    // landing edge
  const [e, f] = s > 0 ? [S.sx0, S.sx0 + 0.3] : [-S.sx0 - 0.3, -S.sx0];
  if (s < 0) {                                                                          // inner side of the side flights
    rail(e, f, S.zLanding, BROKEN.z0, (x, z) => sideSlope(z));
    rail(e, f, BROKEN.z1, S.zBase, (x, z) => sideSlope(z));
  } else rail(e, f, S.zLanding, S.zBase, (x, z) => sideSlope(z));
  rail(e, f, S.zBase, S.zBalc, () => S.topY);                                          // balcony inner edge
  const [g, h] = s > 0 ? [S.sx0, S.sx1] : [-S.sx1, -S.sx0];
  rail(g, h, S.zBalc - 0.3, S.zBalc, () => S.topY);                                    // balcony front edge
}

// ---------- Building it ----------
export function buildStairs(room) {
  const rng = makeRng(42);
  const g = new THREE.Group();
  room.add(g);

  const wall = M.wall(0.25, 0.25);
  const treadC = pbr('weathered_planks', 4, 0.3, { color: 0xa8957e });
  const treadS = pbr('weathered_planks', 1.8, 0.3, { color: 0xa8957e });
  const riser = M.trim;
  const nosing = pbr('weathered_planks', 3, 0.1, { color: 0x6e5a46 });
  const wood = pbr('weathered_planks', 0.3, 2, { color: 0x5e4a3a });

  // Steps: solid blocks from the floor up, so the stairs look massive
  // BoxGeometry faces: +x, -x, +y(top), -y, +z(front), -z(back)
  const stepBox = (w, top, d, x, z, tread, riserFront) => {
    const mats = [wall, wall, tread, wall, riserFront ? riser : wall, riserFront ? wall : riser];
    const m = shadowy(new THREE.Mesh(new THREE.BoxGeometry(w, top, d), mats));
    m.position.set(x, top / 2, z);
    g.add(m);
    return m;
  };
  for (let i = 0; i < S.steps; i++) {
    const top = (i + 1) * RISE;
    const zc = S.zBase - (i + 0.5) * RUN;
    stepBox(S.cw * 2, top, RUN + 0.01, 0, zc, treadC, true);
    box(S.cw * 2 + 0.05, 0.05, 0.08, nosing, 0, top - 0.02, zc + RUN / 2 + 0.02, g);
    // side flights climb the other way (toward the front of the hall)
    const sTop = S.landY + (i + 1) * RISE;
    const sz = S.zLanding + (i + 0.5) * RUN;
    for (const s of [-1, 1]) {
      const sxc = s * (S.sx0 + S.sx1) / 2, sw = S.sx1 - S.sx0;
      // two broken treads on the left flight: wood snapped, dark hole
      const broken = s < 0 && (i === 8 || i === 9);
      const st = stepBox(sw, sTop - (broken ? 0.12 : 0), RUN + 0.01, sxc, sz, broken ? M.darkness : treadS, false);
      if (broken) {
        for (let k = 0; k < 4; k++) {
          const plank = box(0.6 + rng() * 0.8, 0.04, 0.12, treadS, sxc + (rng() - 0.5) * 2, sTop - 0.05, sz + (rng() - 0.5) * 0.3, g);
          plank.rotation.set((rng() - 0.5) * 0.6, (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.8);
        }
      }
      box(sw + 0.05, 0.05, 0.08, nosing, sxc, sTop - 0.02, sz - RUN / 2 - 0.02, g);
      st.castShadow = true;
    }
  }
  // the landing
  const landD = S.zLanding - S.zBack;
  const land = shadowy(new THREE.Mesh(new THREE.BoxGeometry(S.sx1 * 2, S.landY, landD),
    [wall, wall, pbr('weathered_planks', 7, 3, { color: 0x9a8670 }), wall, wall, wall]));
  land.position.set(0, S.landY / 2, (S.zLanding + S.zBack) / 2);
  g.add(land);

  // Stringers: the plaster sides that hide the step blocks, following the slope
  const stringer = (z0, y0, z1, y1, x, thick) => {
    const sh = new THREE.Shape();
    sh.moveTo(z0, 0); sh.lineTo(z1, 0); sh.lineTo(z1, y1 + 0.3); sh.lineTo(z0, y0 + 0.3); sh.lineTo(z0, 0);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false });
    const m = shadowy(new THREE.Mesh(geo, M.wall(0.25, 0.25)));
    // shape x -> world z, shape y -> world y, depth -> world x
    m.rotation.y = -Math.PI / 2;
    m.position.set(x + thick, 0, 0);
    g.add(m);
    return m;
  };
  for (const s of [-1, 1]) {
    stringer(S.zBase + 0.1, 0, S.zLanding, S.landY, s > 0 ? S.cw : -S.cw - 0.3, 0.3);
    stringer(S.zLanding, S.landY, S.zBase, S.topY, s > 0 ? S.sx0 - 0.02 : -S.sx0 - 0.28, 0.3);
    // trim strip along the stringer top
    const sp = new THREE.Vector3(s * (S.cw + 0.15), 0.3, S.zBase);
    const ep = new THREE.Vector3(s * (S.cw + 0.15), S.landY + 0.3, S.zLanding);
    beam(g, sp, ep, 0.36, 0.08, M.trimDark);
  }

  // The tall wall faces under each balcony (end of the side flight blocks) with a little locked door
  for (const s of [-1, 1]) {
    const sxc = s * (S.sx0 + S.sx1) / 2;
    const face = box(S.sx1 - S.sx0, S.topY - 0.4, 0.1, M.wall(0.3, 0.3), sxc, (S.topY - 0.4) / 2, S.zBase + 0.05, g);
    face.receiveShadow = true;
    const d = doubleDoor(1.6, 2.6, { seed: 70 + s, windows: false });
    d.position.set(sxc, 0, S.zBase + 0.1);
    g.add(d);
    // a sheet-covered heap of furniture shoved under the balcony
    const sheet = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0xcdc6b8, roughness: 1, flatShading: true }));
    const sp = sheet.geometry.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const y = sp.getY(i);
      sp.setY(i, y < -0.3 ? -0.3 : y + 0.15 * Math.sin(sp.getX(i) * 9) * Math.cos(sp.getZ(i) * 7));
    }
    sheet.geometry.computeVertexNormals();
    sheet.scale.set(1.2, 0.9, 0.9);
    sheet.position.set(sxc - s * 0.3, 0.45, S.zBase + 2.6);
    shadowy(sheet);
    g.add(sheet);
  }

  // Balconies with columns underneath
  for (const s of [-1, 1]) {
    const sxc = s * (S.sx0 + S.sx1) / 2, sw = S.sx1 - S.sx0, bd = S.zBalc - S.zBase;
    const slab = shadowy(new THREE.Mesh(new THREE.BoxGeometry(sw, 0.5, bd),
      [M.trim, M.trim, pbr('weathered_planks', 1.6, 2, { color: 0x9a8670 }), M.wall(1, 1), M.trim, M.trim]));
    slab.position.set(sxc, S.topY - 0.25, (S.zBase + S.zBalc) / 2);
    g.add(slab);
    box(sw + 0.2, 0.3, 0.3, M.trimDark, sxc, S.topY - 0.6, S.zBalc + 0.05, g);
    const col = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, S.topY - 0.5, 16), M.trim));
    col.position.set(s * (S.sx0 + 0.35), (S.topY - 0.5) / 2, S.zBalc - 0.4);
    g.add(col);
    box(0.8, 0.6, 0.8, M.trimDark, col.position.x, 0.3, col.position.z, g);
    box(0.8, 0.35, 0.8, M.trim, col.position.x, S.topY - 0.65, col.position.z, g);
    // door on the balcony leading to the upper floor
    // open door into the upper-floor wing
    const d = doubleDoor(2.4, 3.6, { seed: 80 + s, windows: false, openL: 1.3, openR: 1.2 });
    d.children.find((c) => c.material === M.darkness).visible = false;
    d.position.set(s * S.sx1, S.topY, (S.zBase + S.zBalc) / 2);
    d.rotation.y = -s * Math.PI / 2;
    g.add(d);
  }

  buildBalustrades(g, rng, wood);
  buildBackWindows(g, rng);
  buildChandelier(g, rng);
  buildStairDebris(g, rng);
  return g;
}

// A box stretched between two points (handrails, trim)
function beam(parent, a, b, w, h, mat) {
  const len = a.distanceTo(b);
  const m = shadowy(new THREE.Mesh(new THREE.BoxGeometry(w, h, len), mat));
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.lookAt(b);
  parent.add(m);
  return m;
}

// ---------- Railings: handrails, turned posts (some missing or leaning), big newel posts ----------
function buildBalustrades(g, rng, wood) {
  // vase-shaped baluster
  const prof = [[0, 0], [0.06, 0], [0.06, 0.08], [0.035, 0.12], [0.05, 0.3], [0.065, 0.45], [0.03, 0.62], [0.028, 0.8], [0.045, 0.84], [0.045, 0.9], [0, 0.9]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const balGeo = new THREE.LatheGeometry(prof, 8);
  const balMat = pbr('painted_plaster_wall', 0.3, 0.3, { color: 0xd8d2c6 });
  const spots = [];
  const handrails = [];
  const line = (x, z0, z1, yFn, brokenGap) => {
    const n = Math.floor(Math.abs(z1 - z0) / 0.24);
    for (let i = 0; i <= n; i++) {
      const z = z0 + (z1 - z0) * (i / n);
      if (brokenGap && z > brokenGap.z0 && z < brokenGap.z1) continue;
      if (rng() < 0.12) continue;                       // missing post
      const lean = rng() < 0.08 ? (rng() - 0.5) * 0.7 : (rng() - 0.5) * 0.04;
      spots.push({ x, y: yFn(z), z, lean });
    }
    // handrail on top
    if (brokenGap) {
      handrails.push([x, z0, brokenGap.z0, yFn], [x, brokenGap.z1, z1, yFn]);
      // the broken piece hangs down to the floor
      const a = new THREE.Vector3(x, yFn(brokenGap.z0) + 1.0, brokenGap.z0);
      const b = new THREE.Vector3(x + 0.8, 0.3, brokenGap.z0 + 2.2);
      beam(g, a, b, 0.14, 0.1, wood);
      for (let k = 0; k < 6; k++) {
        const p = box(0.08, 0.9, 0.08, balMat, x + 0.4 + rng() * 1.6, 0.15, brokenGap.z0 + rng() * 3, g);
        p.rotation.set(Math.PI / 2 + (rng() - 0.5), rng() * 6, 0);
      }
    } else handrails.push([x, z0, z1, yFn]);
  };
  const xc = S.cw + 0.15, xs = S.sx0 + 0.15;
  for (const s of [-1, 1]) {
    line(s * xc, S.zBase, S.zLanding, centralSlope);
    line(s * xs, S.zLanding, S.zBase, sideSlope, s < 0 ? BROKEN : null);
    line(s * xs, S.zBase, S.zBalc, () => S.topY);
  }
  // balcony front and landing edges run across x
  const lineX = (x0, x1, z, y) => {
    const n = Math.floor(Math.abs(x1 - x0) / 0.24);
    for (let i = 0; i <= n; i++) if (rng() > 0.12) spots.push({ x: x0 + (x1 - x0) * (i / n), y, z, lean: (rng() - 0.5) * 0.04, rotY: true });
    beam(g, new THREE.Vector3(x0, y + 1.0, z), new THREE.Vector3(x1, y + 1.0, z), 0.14, 0.1, wood);
  };
  for (const s of [-1, 1]) {
    lineX(s * S.sx0, s * S.sx1, S.zBalc - 0.15, S.topY);
    lineX(s * S.cw, s * S.sx0, S.zLanding, S.landY);
  }
  for (const [x, z0, z1, yFn] of handrails) {
    beam(g, new THREE.Vector3(x, yFn(z0) + 1.0, z0), new THREE.Vector3(x, yFn(z1) + 1.0, z1), 0.14, 0.1, wood);
  }
  const inst = new THREE.InstancedMesh(balGeo, balMat, spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1.1, 1);
  spots.forEach((s, i) => {
    p.set(s.x, s.y, s.z);
    q.setFromEuler(e.set(s.rotY ? s.lean : 0, 0, s.rotY ? 0 : s.lean));
    inst.setMatrixAt(i, m4.compose(p, q, sc));
  });
  g.add(shadowy(inst));

  // big newel posts at the corners (one has lost its ball)
  const posts = [[S.cw + 0.15, 0, S.zBase + 0.1], [S.cw + 0.15, S.landY, S.zLanding], [S.sx0 + 0.15, S.topY, S.zBase],
    [S.sx0 + 0.15, S.topY, S.zBalc - 0.15], [S.sx0 + 0.15, S.landY, S.zLanding]];
  let k = 0;
  for (const s of [-1, 1]) {
    for (const [x, y, z] of posts) {
      box(0.42, 1.3, 0.42, wood, s * x, y + 0.65, z, g);
      box(0.52, 0.12, 0.52, wood, s * x, y + 1.36, z, g);
      if (k++ !== 0) {
        const ball = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), wood));
        ball.position.set(s * x, y + 1.6, z);
        g.add(ball);
      }
    }
  }
  // the missing ball rolled away onto the floor
  const lost = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), wood));
  lost.position.set(-2.4, 0.3, S.zBase + 3.2);
  g.add(lost);
}

// ---------- Two tall broken windows on the back wall, with daylight and vines coming in ----------
export const backWindows = [{ x: -6.5 }, { x: 6.5 }];
export const WIN = { w: 2.8, y0: 6.6, hs: 12.2 };

function buildBackWindows(g, rng) {
  for (const win of backWindows) {
    const band = archBand(WIN.w, WIN.hs - WIN.y0, 0.3, 0.15, M.trim);
    band.position.set(win.x, WIN.y0, S.zBack + 0.02);
    g.add(band);
    box(WIN.w + 0.8, 0.25, 0.5, M.trimDark, win.x, WIN.y0 - 0.1, S.zBack + 0.2, g); // sill
    // window frame bars: some snapped
    const top = WIN.hs + WIN.w / 2;
    box(0.08, WIN.hs - WIN.y0, 0.08, M.trimDark, win.x, (WIN.y0 + WIN.hs) / 2, S.zBack - 0.3, g);
    for (let y = WIN.y0 + 1.1; y < WIN.hs; y += 1.1) {
      if (rng() < 0.3) continue;
      const bar = box(WIN.w * (rng() < 0.2 ? 0.5 : 1), 0.06, 0.06, M.trimDark, win.x, y, S.zBack - 0.3, g);
      if (rng() < 0.2) bar.rotation.z = (rng() - 0.5) * 0.5;
    }
    // jagged glass shards left in the frame
    const glass = new THREE.MeshStandardMaterial({ color: 0xaab4b0, metalness: 0.3, roughness: 0.1, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
    for (let i = 0; i < 6; i++) {
      const sh = new THREE.Shape();
      const bx = (rng() - 0.5) * WIN.w * 0.8, by = WIN.y0 + rng() * (top - WIN.y0 - 1);
      sh.moveTo(0, 0); sh.lineTo(0.3 + rng() * 0.6, 0); sh.lineTo(rng() * 0.4, 0.4 + rng() * 0.9);
      const shard = new THREE.Mesh(new THREE.ShapeGeometry(sh), glass);
      shard.position.set(win.x + bx, by, S.zBack - 0.28);
      shard.rotation.z = rng() * 6.28;
      g.add(shard);
    }
    // bright overgrown outside
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(6, 14), new THREE.MeshBasicMaterial({ color: 0xeef2ee }));
    outside.position.set(win.x, 9, S.zBack - 6);
    g.add(outside);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x55703e, roughness: 1, flatShading: true });
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8 + rng(), 1), bushMat);
      b.position.set(win.x + (rng() - 0.5) * 4, 6 + rng() * 3, S.zBack - 2 - rng() * 2);
      g.add(b);
    }
    // sunlight pouring in
    const sun = new THREE.SpotLight(0xfff2dc, 900, 40, 0.38, 0.5, 1.4);
    sun.position.set(win.x * 1.2, 15, S.zBack - 7);
    sun.target.position.set(win.x * 0.5, 0, S.zBase + 2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005;
    sun.shadow.autoUpdate = false; // window light never moves: work out its shadow once
    sun.shadow.needsUpdate = true;
    g.add(sun, sun.target);
  }
}

// ---------- The great chandelier, fallen and smashed at the foot of the stairs ----------
function buildChandelier(g, rng) {
  const brass = new THREE.MeshStandardMaterial({ color: 0x6f5a36, metalness: 0.8, roughness: 0.55 });
  const crystal = new THREE.MeshStandardMaterial({ color: 0xdfe6e8, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.6 });
  const ch = new THREE.Group();
  ch.position.set(1.8, 0.55, S.zBase + 5.5);
  ch.rotation.set(0.45, 0.6, 0.25);
  g.add(ch);
  for (const [r, y] of [[1.8, 0], [1.2, 0.7], [0.6, 1.3]]) {
    const ring = shadowy(new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 40), brass));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    ring.scale.y = r === 1.8 ? 0.85 : 1;   // the big ring got bent in the fall
    ch.add(ring);
  }
  const stem = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 2.6, 8), brass));
  stem.position.y = 1;
  ch.add(stem);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    if (rng() < 0.25) continue; // some arms snapped off
    const arm = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 12, Math.PI), brass);
    arm.position.set(Math.cos(a) * 1.5, 0.3, Math.sin(a) * 1.5);
    arm.rotation.y = -a;
    ch.add(arm);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.12, 8), brass);
    cup.position.set(Math.cos(a) * 1.85, 0.35, Math.sin(a) * 1.85);
    ch.add(cup);
  }
  // crystals scattered everywhere
  const cg = new THREE.OctahedronGeometry(0.06, 0);
  const crystals = new THREE.InstancedMesh(cg, crystal, 220);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let i = 0; i < 220; i++) {
    const a = rng() * 6.28, r = Math.sqrt(rng()) * 4;
    p.set(ch.position.x + Math.cos(a) * r, 0.2 + rng() * 0.08, ch.position.z + Math.sin(a) * r);
    q.setFromEuler(e.set(rng() * 6, rng() * 6, rng() * 6));
    sc.set(1, 1.6 + rng(), 1);
    crystals.setMatrixAt(i, m4.compose(p, q, sc));
  }
  g.add(crystals);
  // the snapped chain still hanging from the ceiling high above
  for (let i = 0; i < 16; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 10), brass);
    link.position.set(1.8, 15.8 - i * 0.15, S.zBase + 5.5);
    link.rotation.y = i % 2 ? Math.PI / 2 : 0;
    link.scale.y = 1.5;
    g.add(link);
  }
}

// ---------- Torn carpet runner, brass rods, and rubble on the steps ----------
function buildStairDebris(g, rng) {
  // dirty red carpet texture
  const carpetTex = canvasTex(128, 128, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = fbm(x / 20, y / 20, 3) * 0.5 + 0.5;
      const i = (y * w + x) * 4;
      const border = x < 10 || x > w - 11 ? 0.7 : 1;
      img.data[i] = (95 + n * 40) * border; img.data[i + 1] = (28 + n * 30) * border; img.data[i + 2] = (24 + n * 22) * border; img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }, true);
  const carpet = new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 1 });
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x7a6236, metalness: 0.8, roughness: 0.5 });
  const cwid = 3.4;
  for (let i = 0; i < S.steps; i++) {
    if (i > 13 && rng() < 0.5) continue;        // carpet rotted away near the top
    const top = (i + 1) * RISE, zc = S.zBase - (i + 0.5) * RUN;
    const w = rng() < 0.2 ? cwid * (0.5 + rng() * 0.4) : cwid;
    const off = (cwid - w) * (rng() - 0.5);
    box(w, 0.02, RUN, carpet, off, top + 0.01, zc, g).castShadow = false;
    box(w, RISE, 0.02, carpet, off, top - RISE / 2, zc + RUN / 2 + 0.01, g).castShadow = false;
    if (rng() > 0.3) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, cwid + 0.2, 6), rodMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, top + 0.03, zc - RUN / 2 + 0.03);
      g.add(rod);
    }
  }
  // a loose flap of carpet spilling onto the floor
  const flap = box(cwid, 0.02, 2.2, carpet, 0.3, 0.07, S.zBase + 1.1, g);
  flap.rotation.set(0.05, 0.12, 0.02);

  // plaster chunks on every step and landing
  const chunkGeo = new THREE.IcosahedronGeometry(1, 0);
  const chunkMat = pbr('white_rough_plaster', 0.25, 0.25, { color: 0xe2ddd3, flatShading: true });
  const N = 1400;
  const chunks = new THREE.InstancedMesh(chunkGeo, chunkMat, N);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < N; i++) {
    let x, z, y;
    const r = rng();
    if (r < 0.4) { x = (rng() - 0.5) * S.cw * 2; z = S.zBase - rng() * (S.zBase - S.zLanding); y = centralH(z); }
    else if (r < 0.7) { x = (rng() - 0.5) * S.sx1 * 2; z = S.zBack + rng() * (S.zLanding - S.zBack); y = S.landY; }
    else { const s = rng() < 0.5 ? -1 : 1; x = s * (S.sx0 + rng() * (S.sx1 - S.sx0)); z = S.zLanding + rng() * (S.zBase - S.zLanding); y = sideH(z); }
    // chunks pile up at the back of each step
    const s = 0.02 + rng() * rng() * 0.12;
    sc.set(s * (0.8 + rng()), s * (0.4 + rng() * 0.4), s * (0.8 + rng()));
    p.set(x, y + sc.y * 0.4, z);
    q.setFromEuler(e.set(rng() - 0.5, rng() * 6, rng() - 0.5));
    chunks.setMatrixAt(n++, m4.compose(p, q, sc));
  }
  g.add(shadowy(chunks));
}
