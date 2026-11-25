import * as THREE from 'three';
import { pbr, shadowy, makeRng, noise, fbm, canvasTex, blobMask, leafTexture, glowTexture } from './util.js';
import { M, box, archWall, archDoorway, doubleDoor, cornice, dentils } from './architecture.js';
import { buildStairs, STAIR, backWindows, WIN } from './stairs.js';

// ---------- Layout (meters) ----------
export const W = 18;     // hall width  (x from -9 to 9)
export const L = 60;     // hall length (z from 0 to -60); the grand staircase fills the last 16 m
export const H = 16;     // ceiling height
export const T = 0.6;    // wall thickness
const HW = W / 2;
export const ARCH_W = 4.4, ARCH_HS = 7.3;
export const SIDE_DEPTH = 7, SIDE_LEN = 8, SIDE_H = 9.6; // the maze wings sit on top of the side rooms
export const sideRooms = [
  { side: -1, z: -13, open: true },  // left, front: door open to the overgrown garden
  { side: 1, z: -13 },
  { side: -1, z: -31 },
  { side: 1, z: -31 },
];
// Holes in the roof where daylight pours in
export const skyHoles = [
  { x: -3, z: -21, r: 2.8 },
  { x: 4.5, z: -8.5, r: 1.7 },
  { x: -4.5, z: -36, r: 2.0 },
];
// Rubble mounds on the floor
const heaps = [
  { x: -2.6, z: -21.5, r: 3.6, h: 1.4 },
  { x: 4.2, z: -9, r: 2.4, h: 0.8 },
  { x: -4.8, z: -36.5, r: 2.6, h: 1.0 },
  { x: -7.6, z: -6, r: 2.2, h: 0.7 },
  { x: 7.8, z: -24, r: 2.0, h: 0.6 },
  { x: 7.4, z: -39, r: 2.6, h: 0.9 },
  { x: -7.8, z: -26, r: 1.8, h: 0.5 },
  { x: 0.5, z: -41, r: 2.2, h: 0.5 },
];

// Floor height at any point (rubble piles you can walk over)
export function heightAt(x, z) {
  let h = 0.12 + 0.06 * fbm(x * 0.7, z * 0.7, 3) + 0.03 * noise(x * 5, z * 5);
  for (const p of heaps) {
    const d2 = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r);
    if (d2 < 4) h += p.h * Math.exp(-d2 * 2) * (0.85 + 0.3 * noise(x * 1.3, z * 1.3));
  }
  // debris piles up against the walls
  const dw = HW - Math.abs(x);
  if (dw >= 0 && dw < 1.4) h += 0.25 * (1 - dw / 1.4) * (0.7 + 0.5 * noise(z * 0.8, 3));
  return Math.max(0.02, h);
}

export function buildRoom(scene) {
  const rng = makeRng(7);
  const room = new THREE.Group();
  scene.add(room);

  // ---------- Walls ----------
  const wallH = H + 3;
  const wallMat = M.wall(1 / 4, 1 / 4); // texture every 4 m (wall UVs are in meters)
  const openings = (side) => sideRooms.filter((s) => s.side === side).map((s) => ({ u: -s.z, w: ARCH_W, hs: ARCH_HS }));
  // doorways from the balconies into the upper-floor wings
  const balconyDoor = [{ u: 42, w: 2.4, y0: STAIR.topY, hs: STAIR.topY + 3.6, rect: true }];
  const left = archWall(L, wallH, T, openings(-1), wallMat, balconyDoor);
  left.rotation.y = Math.PI / 2;
  left.position.set(-HW - T, 0, 0);
  room.add(left);
  const right = archWall(L, wallH, T, openings(1), wallMat, balconyDoor);
  right.rotation.y = Math.PI / 2;
  right.position.set(HW, 0, 0);
  room.add(right);
  const back = archWall(W + 2 * T, wallH, T, [], wallMat, backWindows.map((w) => ({ u: HW + T + w.x, w: WIN.w, y0: WIN.y0, hs: WIN.hs })));
  back.position.set(-HW - T, 0, -L - T);
  room.add(back);
  const front = archWall(W + 2 * T, wallH, T, [], wallMat);
  front.position.set(-HW - T, 0, 0);
  room.add(front);

  // Arched doorways (molding) on the hall side
  for (const s of sideRooms) {
    const d = archDoorway(ARCH_W, ARCH_HS);
    d.position.set(s.side * HW, 0, s.z);
    d.rotation.y = -s.side * Math.PI / 2;
    room.add(d);
  }

  // Big carved doors at both ends (the far one and the locked front door behind you)
  const farDoor = doubleDoor(4.8, 8.6, { seed: 3 });
  farDoor.position.set(0, STAIR.landY, -L);
  room.add(farDoor);
  const frontDoor = doubleDoor(5.2, 9.2, { seed: 4 });
  frontDoor.position.set(0, 0, 0);
  frontDoor.rotation.y = Math.PI;
  room.add(frontDoor);

  // Tall baseboards with a panel molding (skipping the openings)
  const baseMat = M.trimDark;
  const runs = [];
  for (const side of [-1, 1]) {
    const zs = sideRooms.filter((s) => s.side === side).map((s) => s.z).sort((a, b) => b - a);
    let start = 0;
    for (const z of zs) { runs.push({ side, z0: start, z1: z + ARCH_W / 2 + 1.3 }); start = z - ARCH_W / 2 - 1.3; }
    runs.push({ side, z0: start, z1: -L });
  }
  for (const r of runs) {
    const len = r.z0 - r.z1;
    if (len <= 0.1) continue;
    const zc = (r.z0 + r.z1) / 2;
    const b = box(0.14, 1.1, len, baseMat, r.side * (HW - 0.07), 0.55, zc, room);
    b.material = baseMat;
    box(0.2, 0.1, len, M.trim, r.side * (HW - 0.1), 1.12, zc, room);
    // panel outlines above the baseboard
    const n = Math.max(1, Math.round(len / 4));
    for (let i = 0; i < n; i++) {
      const pz = r.z0 - (len / n) * (i + 0.5), pl = len / n - 0.8;
      for (const y of [1.6, 3.6]) box(0.06, 0.06, pl, M.trim, r.side * (HW - 0.03), y, pz, room);
      for (const dz of [-pl / 2, pl / 2]) box(0.06, 2.06, 0.06, M.trim, r.side * (HW - 0.03), 2.6, pz + dz, room);
    }
  }
  for (const z of [-0.07, -L + 0.07]) {
    for (const sx of [-1, 1]) {
      const bl = HW - 3.4;
      box(bl, 1.1, 0.14, baseMat, sx * (HW - bl / 2), 0.55, z, room);
    }
  }

  // Cornice around the top of the walls
  const cy = H - 1.1;
  const cL = cornice(L); cL.position.set(-HW, cy, -L); room.add(cL);
  const cR = cornice(L); cR.rotation.y = Math.PI; cR.position.set(HW, cy, 0); room.add(cR);
  const cF = cornice(W); cF.rotation.y = Math.PI / 2; cF.position.set(-HW, cy, 0); room.add(cF);
  const cB = cornice(W); cB.rotation.y = -Math.PI / 2; cB.position.set(HW, cy, -L); room.add(cB);
  const dL = dentils(L); dL.position.set(-HW, cy - 0.12, -L); room.add(dL);
  const dR = dentils(L); dR.rotation.y = Math.PI; dR.position.set(HW, cy - 0.12, 0); room.add(dR);
  // gold line under the cornice
  for (const s of [-1, 1]) box(0.04, 0.05, L, M.gold, s * (HW - 0.02), cy - 0.3, -L / 2, room);

  // Peeled-off plaster patches: brick and old wood showing through
  const patch = (mat, w, h, x, y, z, rotY, seed) => {
    const m = mat.clone();
    m.alphaMap = blobMask(seed);
    m.alphaTest = 0.5;
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    const p = shadowy(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m), false, true);
    p.position.set(x, y, z);
    p.rotation.y = rotY;
    room.add(p);
  };
  const brick = pbr('damaged_plaster', 1.5, 1.5, { color: 0xb8aea0 });
  const lath = pbr('weathered_planks', 3, 1.2, { color: 0x8f7d68 }, Math.PI / 2);
  const flaky = M.flaky;
  patch(flaky, 6, 5, -HW + 0.012, 3.5, -7, Math.PI / 2, 21);
  patch(flaky, 5, 6, HW - 0.012, 6, -27, -Math.PI / 2, 22);
  patch(flaky, 6, 4, HW - 0.012, 4, -10, -Math.PI / 2, 23);
  patch(flaky, 6, 5, -HW + 0.012, 8, -36, Math.PI / 2, 25);
  patch(flaky, 4, 4, -5, 4, -0.012, Math.PI, 26);
  patch(lath, 7, 9, -HW + 0.01, 6.5, -5, Math.PI / 2, 11);      // big hole like the photo
  patch(lath, 5, 6, -HW + 0.01, 8, -22, Math.PI / 2, 12);
  patch(brick, 4, 3, HW - 0.01, 5.5, -4, -Math.PI / 2, 13);
  patch(brick, 3, 4, HW - 0.01, 9, -21, -Math.PI / 2, 14);
  patch(brick, 5, 3.5, -HW + 0.01, 3, -38, Math.PI / 2, 15);
  patch(brick, 3, 3, HW - 0.01, 2.5, -36, -Math.PI / 2, 18);
  patch(lath, 3, 4, 6, 9.5, -0.01, Math.PI, 19);

  // Water stains running down from the ceiling, and grime creeping up from the floor
  const stain = (w, h, x, y, z, rotY, seed, up = false) => {
    const m = new THREE.MeshStandardMaterial({
      map: stainTexture(seed, up), transparent: true, depthWrite: false, roughness: 1,
      polygonOffset: true, polygonOffsetFactor: -4,
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(x, y, z);
    p.rotation.y = rotY;
    if (rng() < 0.5) p.scale.x = -1; // mirror some so the reused stains don't look the same
    p.receiveShadow = true;
    room.add(p);
  };
  for (let i = 0; i < 22; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -1.5 - (i / 22) * (-STAIR.zBase - 3) - rng() * 1.5;
    const w = 3 + rng() * 4, h = 5 + rng() * 5;
    const nearArch = sideRooms.some((s) => s.side === side && Math.abs(s.z - z) < ARCH_W / 2 + 1.4 + w / 2) || Math.abs(z + 42) < w / 2 + 1.6;
    if (nearArch) continue;
    stain(w, h, side * (HW - 0.015), H - 1.2 - h / 2, z, -side * Math.PI / 2, 100 + i);
    stain(w * 1.3, 2.5 + rng() * 2, side * (HW - 0.016), 1.4 + rng(), z + 1, -side * Math.PI / 2, 200 + i, true);
  }
  for (const [z, rot] of [[-0.015, Math.PI]]) {
    for (const x of [-6, 0, 6]) {
      stain(5 + rng() * 2, 7 + rng() * 3, x, H - 5, z, rot, 300 + x + z);
      stain(6, 3, x, 1.8, z, rot, 400 + x + z, true);
    }
  }

  // ---------- Side rooms behind the arches ----------
  for (const s of sideRooms) buildSideRoom(room, s, rng);

  // ---------- Floor ----------
  const fw = W + 2 * (SIDE_DEPTH + T) + 1;
  const floorGeo = new THREE.PlaneGeometry(fw, L, 180, 220);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate(0, 0, -L / 2);
  const fp = floorGeo.attributes.position;
  for (let i = 0; i < fp.count; i++) fp.setY(i, heightAt(fp.getX(i), fp.getZ(i)));
  floorGeo.computeVertexNormals();
  const floor = shadowy(new THREE.Mesh(floorGeo, pbr('rubble', fw / 3, L / 3, { color: 0xe6e0d6, normalScale: 1.5 })), false, true);
  room.add(floor);

  buildStairs(room);
  buildCeiling(room, rng);
  buildRubble(room, rng);
  buildVines(room, rng);
  return room;
}

// Brownish water-stain streaks (transparent texture). Only 6 kinds are made and reused.
const stainCache = {};
function stainTexture(seed, up) {
  const key = (Math.abs(Math.round(seed)) % 3) + (up ? 'u' : 'd');
  if (stainCache[key]) return stainCache[key];
  const rng = makeRng(Math.abs(Math.round(seed)) % 3 + (up ? 10 : 20));
  return (stainCache[key] = canvasTex(128, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    const ox = rng() * 50;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const fy = up ? 1 - y / h : y / h;               // 0 where the stain starts
        const fx = Math.abs(x / w - 0.5) * 2;             // 0 in the middle
        const streak = fbm(x / 4.5 + ox, fy * 1.2, 3) * 0.5 + 0.5;   // long vertical drips
        const blot = fbm(x / 25 + ox, y / 25, 3) * 0.5 + 0.5;
        const reach = 0.35 + streak * 0.75 + blot * 0.2;
        let a = Math.max(0, 1 - fy / reach) * (1 - fx * fx) * (0.45 + blot * 0.6);
        if (Math.abs(fy - reach) < 0.02) a += 0.15;      // darker tide-mark edge
        const i = (y * w + x) * 4;
        img.data[i] = 78; img.data[i + 1] = 62; img.data[i + 2] = 42;
        img.data[i + 3] = Math.min(255, a * a * 420 + a * 120);
      }
    }
    g.putImageData(img, 0, 0);
  }, true));
}

function buildSideRoom(parent, s, rng) {
  const g = new THREE.Group();
  parent.add(g);
  const x0 = s.side * (HW + T);                 // inner face of the side room near the hall
  const x1 = s.side * (HW + T + SIDE_DEPTH);    // back wall
  const xc = (x0 + x1) / 2;
  const z0 = s.z - SIDE_LEN / 2, z1 = s.z + SIDE_LEN / 2;
  const wm = (a, b) => M.wall(a / 3.2, b / 3.2);
  // side walls
  box(SIDE_DEPTH, SIDE_H, 0.3, wm(SIDE_DEPTH, SIDE_H), xc, SIDE_H / 2, z0 - 0.15, g);
  box(SIDE_DEPTH, SIDE_H, 0.3, wm(SIDE_DEPTH, SIDE_H), xc, SIDE_H / 2, z1 + 0.15, g);
  // ceiling
  box(SIDE_DEPTH + 0.6, 0.3, SIDE_LEN + 0.6, wm(SIDE_DEPTH, SIDE_LEN), xc, SIDE_H + 0.15, s.z, g);
  // back wall: with an open doorway, or with closed doors
  const bx = x1 + s.side * 0.15;
  const dw = 3.4, dh = 6.4;
  if (s.open) {
    const sideW = (SIDE_LEN - dw) / 2;
    box(0.3, SIDE_H, sideW, wm(sideW, SIDE_H), bx, SIDE_H / 2, z0 + sideW / 2, g);
    box(0.3, SIDE_H, sideW, wm(sideW, SIDE_H), bx, SIDE_H / 2, z1 - sideW / 2, g);
    box(0.3, SIDE_H - dh, dw, wm(dw, SIDE_H - dh), bx, dh + (SIDE_H - dh) / 2, s.z, g);
    const door = doubleDoor(dw, dh, { openL: 1.35, openR: 0.5, windows: false, seed: 9 });
    door.children.find((c) => c.material === M.darkness).visible = false;
    door.position.set(x1, 0, s.z);
    door.rotation.y = -s.side * Math.PI / 2;
    g.add(door);
    // the bright overgrown garden outside
    const outside = new THREE.Mesh(new THREE.PlaneGeometry(30, 9.4), new THREE.MeshBasicMaterial({ color: 0xf4f6ee }));
    outside.position.set(x1 + s.side * 12, 4.7, s.z);
    outside.rotation.y = -s.side * Math.PI / 2;
    g.add(outside);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x5f7a45, roughness: 1, flatShading: true });
    for (let i = 0; i < 18; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6 + rng() * 1.2, 1), bushMat);
      b.position.set(x1 + s.side * (1.5 + rng() * 6), rng() * 2.5, s.z + (rng() - 0.5) * 9);
      g.add(b);
    }
    // sunlight streaming in through the open door
    const sun = new THREE.SpotLight(0xfff4e0, 400, 30, 0.55, 0.6, 1.5);
    sun.position.set(x1 + s.side * 8, 7, s.z + 1);
    sun.target.position.set(x0 - s.side * 2, 0, s.z - 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0005;
    sun.shadow.autoUpdate = false; // nothing here moves, so work out the shadow once
    sun.shadow.needsUpdate = true;
    g.add(sun, sun.target);
  } else {
    box(0.3, SIDE_H, SIDE_LEN, wm(SIDE_LEN, SIDE_H), bx, SIDE_H / 2, s.z, g);
    const door = doubleDoor(dw, dh, { seed: 20 + s.z, windows: rng() < 0.5 });
    door.position.set(x1, 0, s.z);
    door.rotation.y = -s.side * Math.PI / 2;
    g.add(door);
  }
  // baseboards
  for (const z of [z0 + 0.07, z1 - 0.07]) box(SIDE_DEPTH, 0.9, 0.14, M.trimDark, xc, 0.45, z, g);
}

// ---------- The caved-in ceiling ----------
function inSkyHole(x, z, scale = 1) {
  for (const h of skyHoles) {
    const n = 1 + 0.25 * noise(x * 0.9 + h.x, z * 0.9);
    if ((x - h.x) ** 2 + (z - h.z) ** 2 < (h.r * scale * n) ** 2) return true;
  }
  return false;
}

function buildCeiling(room, rng) {
  // 1) What's left of the plaster: ragged strips along the walls and a few islands
  const cw = 200, ch = Math.round(200 * (L / W));
  const plasterAlpha = canvasTex(cw, ch, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const x = (px / w) * W - HW, z = -(py / h) * L;
        const edge = Math.min(HW - Math.abs(x), -z, L + z);
        const n = fbm(x * 0.35, z * 0.35, 4);
        let keep = edge < 1.6 + n * 2.4 || n > 0.3;
        if (inSkyHole(x, z, 1.4)) keep = false;
        const v = keep ? 255 : 0;
        const i = (py * w + px) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  const plasterMat = pbr('white_rough_plaster', W / 4, L / 4, { color: 0xb8afa0 });
  plasterMat.alphaMap = plasterAlpha;
  plasterMat.alphaTest = 0.5;
  plasterMat.side = THREE.DoubleSide;
  const plaster = shadowy(new THREE.Mesh(new THREE.PlaneGeometry(W, L), plasterMat));
  plaster.rotation.x = Math.PI / 2;
  plaster.position.set(0, H, -L / 2);
  room.add(plaster);

  // 2) Wooden lath strips (the dark slats you see in the photo)
  const lathGeo = new THREE.BoxGeometry(1, 1, 1);
  const lathMat = pbr('weathered_planks', 0.2, 1, { color: 0xc7b49a });
  const lathList = [];
  for (let x = -HW + 0.05; x < HW; x += 0.1) {
    let z = -0.1;
    while (z > -L) {
      const len = 0.8 + rng() * 2.2;
      const mz = z - len / 2;
      if (!inSkyHole(x, mz, 1.15) && rng() > 0.07) lathList.push([x, mz, len]);
      z -= len + 0.02;
    }
  }
  const laths = shadowy(new THREE.InstancedMesh(lathGeo, lathMat, lathList.length));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  lathList.forEach(([x, z, len], i) => {
    const sag = 0.05 * Math.max(0, noise(x * 0.5, z * 0.5)) + rng() * 0.02;
    p.set(x, H + 0.06 - sag, z);
    q.setFromEuler(e.set((rng() - 0.5) * 0.04, 0, (rng() - 0.5) * 0.04));
    sc.set(0.065, 0.022, len);
    laths.setMatrixAt(i, m4.compose(p, q, sc));
    const v = 0.55 + rng() * 0.5;
    laths.setColorAt(i, col.setRGB(v, v * 0.95, v * 0.88));
  });
  room.add(laths);

  // 3) Joists (big beams), broken where the roof fell in
  const joistMat = pbr('weathered_planks', 1, 4, { color: 0x9c8a76 }, Math.PI / 2);
  for (let z = -0.6; z > -L; z -= 1.1) {
    let start = -HW;
    const segs = [];
    for (let x = -HW; x <= HW; x += 0.25) {
      const hole = inSkyHole(x, z, 0.85);
      if (hole && start !== null) { segs.push([start, x]); start = null; }
      if (!hole && start === null) start = x;
    }
    if (start !== null) segs.push([start, HW]);
    for (const [a, b] of segs) {
      const len = b - a;
      if (len < 0.3) continue;
      const j = box(len, 0.5, 0.16, joistMat, (a + b) / 2, H + 0.35, z, room);
      // broken ends droop down into the room
      if (a > -HW + 0.1 || b < HW - 0.1) {
        const end = a > -HW + 0.1 ? a : b;
        const stub = box(1.4 + rng(), 0.4, 0.14, joistMat, 0, 0, 0, room);
        const dir = end === a ? -1 : 1;
        stub.position.set(end + dir * 0.4, H - 0.05, z + (rng() - 0.5) * 0.3);
        stub.rotation.z = dir * (0.5 + rng() * 0.5);
      }
      j.receiveShadow = true;
    }
  }

  // 4) Floor of the room above — solid except where the roof is gone
  const upperAlpha = canvasTex(cw, ch, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const x = (px / w) * W - HW, z = -(py / h) * L;
        const v = inSkyHole(x, z, 1) ? 0 : 255;
        const i = (py * w + px) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
  const upperMat = pbr('weathered_planks', W / 2.5, L / 2.5, { color: 0x7a6a5a });
  upperMat.alphaMap = upperAlpha;
  upperMat.alphaTest = 0.5;
  upperMat.side = THREE.DoubleSide;
  const upper = shadowy(new THREE.Mesh(new THREE.PlaneGeometry(W + 0.2, L + 0.2), upperMat));
  upper.rotation.x = Math.PI / 2;
  upper.position.set(0, H + 0.62, -L / 2);
  room.add(upper);
  // and a roof above that (with the same holes) so light only gets in through the holes
  const roof = upper.clone();
  roof.position.y = H + 6;
  roof.material = upperMat.clone();
  roof.material.color.set(0x2a241e);
  room.add(roof);
  // upper-floor walls between the two so you can't see out sideways
  for (const s of [-1, 1]) box(0.3, 6, L, M.wall(L / 3.2, 2), s * (HW + 0.15), H + 3.2, -L / 2, room);
  for (const z of [0.15, -L - 0.15]) box(W, 6, 0.3, M.wall(W / 3.2, 2), 0, H + 3.2, z, room);
  // broken rafters across the holes
  for (const h of skyHoles) {
    for (let i = 0; i < 3; i++) {
      const r = box(h.r * 2.6, 0.3, 0.25, joistMat, h.x + (rng() - 0.5) * h.r, H + 4 + rng() * 1.5, h.z + (rng() - 0.5) * h.r * 1.5, room);
      r.rotation.set(0, rng() * Math.PI, (rng() - 0.5) * 0.6);
    }
  }

  // 5) Lath and plaster dangling from the edges of the holes
  const dangle = new THREE.InstancedMesh(lathGeo, lathMat, 260);
  let di = 0;
  for (const h of skyHoles) {
    for (let i = 0; i < 70 && di < 260; i++) {
      const a = rng() * Math.PI * 2, rr = h.r * (1.1 + rng() * 0.35);
      const len = 0.5 + rng() * 1.8;
      p.set(h.x + Math.cos(a) * rr, H - len * 0.4, h.z + Math.sin(a) * rr);
      q.setFromEuler(e.set(Math.PI / 2 + (rng() - 0.5) * 0.9, rng() * Math.PI, (rng() - 0.5) * 0.9));
      sc.set(0.06, 0.02, len);
      dangle.setMatrixAt(di++, m4.compose(p, q, sc));
    }
  }
  dangle.count = di;
  room.add(shadowy(dangle));
  // hanging sheets of plaster
  for (let i = 0; i < 16; i++) {
    const h = skyHoles[i % skyHoles.length];
    const a = rng() * Math.PI * 2, rr = h.r * (1.3 + rng() * 0.4);
    const sheet = box(0.6 + rng() * 1.2, 0.04, 0.5 + rng() * 0.9, M.wall(0.3, 0.3), h.x + Math.cos(a) * rr, H - 0.3 - rng() * 0.4, h.z + Math.sin(a) * rr, room);
    sheet.rotation.set((rng() - 0.5) * 1.6, rng() * 3, (rng() - 0.5) * 1.6);
  }
}

// ---------- Rubble: thousands of chunks of plaster, wood, and broken molding ----------
function buildRubble(room, rng) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  // Where do chunks go? More near heaps and walls.
  const spot = () => {
    for (;;) {
      let x, z;
      if (rng() < 0.5) {
        const hp = heaps[Math.floor(rng() * heaps.length)];
        const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * hp.r * 1.4;
        x = hp.x + Math.cos(a) * r; z = hp.z + Math.sin(a) * r;
      } else {
        x = (rng() - 0.5) * W; z = -rng() * L;
        if (Math.abs(x) < HW - 2 && rng() < 0.5) continue;
      }
      if (Math.abs(x) < HW - 0.1 && z < -0.3 && z > STAIR.zBase + 0.4) return [x, z];
    }
  };

  // chunky plaster pieces
  const chunkGeo = new THREE.IcosahedronGeometry(1, 0);
  const cp = chunkGeo.attributes.position;
  // squash each corner the same way everywhere it appears, so the chunk has no cracks
  const j = (x, y, z, k) => 0.7 + 0.6 * (Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + k)) % 1);
  for (let i = 0; i < cp.count; i++) {
    const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
    cp.setXYZ(i, x * j(x, y, z, 1), y * j(x, y, z, 2), z * j(x, y, z, 3));
  }
  chunkGeo.computeVertexNormals();
  const chunkMat = pbr('white_rough_plaster', 0.25, 0.25, { color: 0xe2ddd3, flatShading: true });
  const N = 14000;
  const chunks = new THREE.InstancedMesh(chunkGeo, chunkMat, N);
  for (let i = 0; i < N; i++) {
    const [x, z] = spot();
    const s = rng() < 0.93 ? 0.02 + rng() * 0.07 : 0.1 + rng() * 0.22;
    sc.set(s * (0.8 + rng() * 0.8), s * (0.5 + rng() * 0.5), s * (0.8 + rng() * 0.8));
    p.set(x, heightAt(x, z) + sc.y * 0.4, z);
    q.setFromEuler(e.set((rng() - 0.5) * 0.6, rng() * 6.28, (rng() - 0.5) * 0.6));
    chunks.setMatrixAt(i, m4.compose(p, q, sc));
    const v = 0.82 + rng() * 0.18;
    chunks.setColorAt(i, col.setRGB(v, v * 0.97, v * 0.93));
  }
  room.add(shadowy(chunks));

  // flat broken sheets of ceiling plaster
  const sheetMat = pbr('white_rough_plaster', 0.2, 0.2, { color: 0xddd8ce });
  const sheets = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sheetMat, 600);
  for (let i = 0; i < 600; i++) {
    const [x, z] = spot();
    const s = 0.15 + rng() * 0.45;
    sc.set(s * (0.5 + rng() * 0.6), 0.03 + rng() * 0.03, s * 0.8);
    p.set(x, heightAt(x, z) + 0.03, z);
    q.setFromEuler(e.set((rng() - 0.5) * 0.7, rng() * 6.28, (rng() - 0.5) * 0.7));
    sheets.setMatrixAt(i, m4.compose(p, q, sc));
  }
  room.add(shadowy(sheets));

  // sticks of lath wood
  const sticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), pbr('weathered_planks', 0.2, 1, { color: 0xb09a80 }), 900);
  for (let i = 0; i < 900; i++) {
    const [x, z] = spot();
    const len = 0.3 + rng() * 1.2;
    sc.set(0.05, 0.02, len);
    p.set(x, heightAt(x, z) + 0.04, z);
    q.setFromEuler(e.set((rng() - 0.5) * 0.5, rng() * 6.28, (rng() - 0.5) * 0.3));
    sticks.setMatrixAt(i, m4.compose(p, q, sc));
    const v = 0.5 + rng() * 0.6;
    sticks.setColorAt(i, col.setRGB(v, v * 0.92, v * 0.85));
  }
  room.add(shadowy(sticks));

  // fallen pieces of the fancy molding
  for (let i = 0; i < 14; i++) {
    const [x, z] = spot();
    const c = cornice(0.6 + rng() * 1.4);
    c.position.set(x, heightAt(x, z) + 0.15, z);
    c.rotation.set((rng() - 0.5) * 1.2, rng() * 6.28, Math.PI / 2 + (rng() - 0.5));
    c.scale.setScalar(0.6 + rng() * 0.4);
    room.add(c);
  }
  // a broken old chair and a toppled cabinet half buried
  const wood = pbr('weathered_planks', 0.5, 0.5, { color: 0x6e5a48 });
  const chair = new THREE.Group();
  box(0.5, 0.06, 0.5, wood, 0, 0.45, 0, chair);
  box(0.5, 0.6, 0.05, wood, 0, 0.75, -0.23, chair);
  for (const [lx, lz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22]]) box(0.05, 0.45, 0.05, wood, lx, 0.22, lz, chair);
  chair.position.set(5.6, heightAt(5.6, -29.5) - 0.05, -29.5);
  chair.rotation.set(0.3, 0.8, 1.2);
  room.add(chair);
  const cab = box(1.6, 2.2, 0.6, wood, -6.6, heightAt(-6.6, -16) + 0.25, -16, room);
  cab.rotation.set(Math.PI / 2 - 0.2, 0.4, 0);
}

// ---------- Vines hanging down through the holes and creeping across the floor ----------
function buildVines(room, rng) {
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x4a4a32, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 });
  const leafGeo = new THREE.PlaneGeometry(0.09, 0.14);
  leafGeo.translate(0, 0.07, 0);
  const leafSpots = [];

  const addVine = (pts, radius, sway) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = shadowy(new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(20, pts.length * 8), radius, 5), vineMat));
    room.add(tube);
    const n = Math.floor(curve.getLength() * (4 + rng() * 6));
    for (let i = 0; i < n; i++) leafSpots.push({ p: curve.getPoint(rng()), sway });
  };

  // hanging from the sky holes
  for (const h of skyHoles) {
    for (let i = 0; i < 11; i++) {
      const a = rng() * Math.PI * 2, rr = h.r * (0.7 + rng() * 0.6);
      const x0 = h.x + Math.cos(a) * rr, z0 = h.z + Math.sin(a) * rr;
      const pts = [new THREE.Vector3(x0, H + 1.5, z0)];
      const ground = heightAt(x0, z0);
      const bottom = rng() < 0.6 ? ground + 0.05 : ground + 1 + rng() * 5;
      const steps = 6;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        pts.push(new THREE.Vector3(x0 + Math.sin(t * 3 + i) * 0.4 * t, H + 1.5 - (H + 1.5 - bottom) * t, z0 + Math.cos(t * 2 + i) * 0.4 * t));
      }
      // trail along the floor
      if (bottom < ground + 0.1) {
        let x = pts[pts.length - 1].x, z = pts[pts.length - 1].z;
        const dir = rng() * Math.PI * 2;
        for (let k = 0; k < 5; k++) {
          x += Math.cos(dir + (rng() - 0.5)) * 0.9; z += Math.sin(dir + (rng() - 0.5)) * 0.9;
          x = THREE.MathUtils.clamp(x, -HW + 0.3, HW - 0.3);
          z = THREE.MathUtils.clamp(z, STAIR.zBase + 0.5, -0.3);
          pts.push(new THREE.Vector3(x, heightAt(x, z) + 0.04, z));
        }
      }
      addVine(pts, 0.012 + rng() * 0.018, bottom > ground + 0.1);
    }
  }
  // creeping in from the open garden door, up the wall and over the arch
  const g = sideRooms.find((s) => s.open);
  for (let i = 0; i < 9; i++) {
    const zs = g.z + (rng() - 0.5) * 6;
    const xs = g.side * (HW + T + SIDE_DEPTH - 0.2);
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const x = xs - g.side * t * (SIDE_DEPTH + 2.5);
      const y = Math.sin(t * Math.PI) * (6 + rng() * 3) + 0.05;
      pts.push(new THREE.Vector3(x, y, zs + Math.sin(t * 5 + i) * 1.2));
    }
    addVine(pts, 0.015, false);
  }

  // leaves
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, leafSpots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  const col = new THREE.Color();
  leafSpots.forEach((l, i) => {
    q.setFromEuler(e.set(rng() * 6.28, rng() * 6.28, rng() * 6.28));
    sc.setScalar(0.7 + rng() * 0.9);
    leaves.setMatrixAt(i, m4.compose(l.p, q, sc));
    leaves.setColorAt(i, col.setHSL(0.2 + rng() * 0.08, 0.35 + rng() * 0.2, 0.18 + rng() * 0.14));
  });
  room.add(shadowy(leaves, true, true));
}

// ---------- Light: sunbeams through the holes, dust, and soft bounce ----------
export function buildLighting(scene) {
  const hemi = new THREE.HemisphereLight(0xdfe4ea, 0x7a7062, 0.4);
  scene.add(hemi);

  const sunDir = new THREE.Vector3(0.35, 1, 0.25).normalize();
  const sun = new THREE.DirectionalLight(0xfff2de, 4.5);
  sun.position.copy(sunDir).multiplyScalar(120).add(new THREE.Vector3(0, 0, -L / 2));
  sun.target.position.set(0, 0, -L / 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 260 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  scene.add(sun, sun.target);

  // fake bounced light where the sun hits the floor
  for (const h of skyHoles) {
    const lx = h.x - sunDir.x * (H / sunDir.y), lz = h.z - sunDir.z * (H / sunDir.y);
    const bounce = new THREE.PointLight(0xffeedd, 6 * h.r, 13, 1.6);
    bounce.position.set(lx, 2.5, lz);
    scene.add(bounce);
  }
  // soft fill so dark corners aren't pitch black
  for (const z of [-6, -20, -34, -50]) {
    const fill = new THREE.PointLight(0xc8ccd4, 7, 14, 1.4);
    fill.position.set(0, 10, z);
    scene.add(fill);
  }

  // God rays: soft glowing beams from each hole down to the floor
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uStrength: { value: 0.05 } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vView = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vN; varying vec3 vView;
      uniform float uTime; uniform float uStrength;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vView))), 1.5);
        float along = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.75, vUv.y);
        float flicker = 0.85 + 0.15 * sin(uTime * 0.7 + vUv.x * 12.0);
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.86) * edge * along * flicker * uStrength, 1.0);
      }`,
  });
  const beams = [];
  for (const h of skyHoles) {
    const len = (H + 2) / sunDir.y;
    const geo = new THREE.CylinderGeometry(h.r * 0.75, h.r * 0.95, len, 32, 1, true);
    const beam = new THREE.Mesh(geo, beamMat);
    const top = new THREE.Vector3(h.x, H + 1.5, h.z);
    beam.position.copy(top).addScaledVector(sunDir, -len / 2);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir);
    scene.add(beam);
    beams.push(beam);
  }

  // Dust floating in the air
  const DUST = 4000;
  const dustGeo = new THREE.BufferGeometry();
  const dp = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    const h = skyHoles[i % skyHoles.length];
    if (i % 2 === 0) {
      // half the dust sits inside the sunbeams, where it's lit up
      const t = Math.random();
      const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * h.r * 0.9;
      dp[i * 3] = h.x + Math.cos(a) * r - sunDir.x * t * (H / sunDir.y);
      dp[i * 3 + 1] = H + 1 - t * H;
      dp[i * 3 + 2] = h.z + Math.sin(a) * r - sunDir.z * t * (H / sunDir.y);
    } else {
      dp[i * 3] = (Math.random() - 0.5) * W;
      dp[i * 3 + 1] = Math.random() * H;
      dp[i * 3 + 2] = -Math.random() * L;
    }
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    map: glowTexture(), size: 0.035, transparent: true, opacity: 0.55, depthWrite: false,
    blending: THREE.AdditiveBlending, color: 0xfff4e0,
  }));
  scene.add(dust);

  // The sun's shadow area moves with you (the mansion is too big to cover all at once)
  const snap = 2;
  const follow = (pos) => {
    // (it follows you up and down too, so high places like the food hall get proper shadows)
    const x = Math.round(pos.x / snap) * snap, z = Math.round(pos.z / snap) * snap, y = Math.max(0, Math.round((pos.y - 1.7) / 4) * 4);
    const t = sun.target.position;
    if (t.x === x && t.y === y && t.z === z) return;
    sun.target.position.set(x, y, z);
    sun.position.copy(sunDir).multiplyScalar(120).add(sun.target.position);
    sun.shadow.needsUpdate = true; // only redo the big shadow map after you've moved a bit
  };
  return { beamMat, dust, sunDir, follow };
}
