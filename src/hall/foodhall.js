import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, shadowy, makeRng, canvasTex, blobMask, glowTexture } from './util.js';
import { boxGeo } from './maze.js';

// ---------- The Food Hall: where the final boss waits ----------
// Reached through the real door at the top of the Endless Stairway.
// You come in on a balcony (the gallery) that runs all the way around the hall. A grand staircase goes down
// to the food court floor: stalls under the galleries, tables everywhere, and a round stage at the far end
// where the boss will be. Machine guns on little balconies are aimed at the staircase (they'll fire during
// the boss fight later; for now they just sit there).
const W = 48, D = 40, G = 5;          // hall size, how deep the galleries are
const STEPS = 28, RUN = 0.4, RISE = 0.25, STAIR_W = 3;   // grand staircase (7 m down), half its width
const STALLS = ['WOK & ROLL', 'TACO TOWN', 'BURGER BARN', 'PIZZA PIAZZA', 'SOUP DU JOUR', 'CREPE ESCAPE', 'SMOOTHIE BAR', 'FRY DAY'];
const STALL_COLORS = [0xb8402e, 0xd89a2a, 0x8a3a2a, 0x2f6a4a, 0x6a4a8a, 0xc86a8a, 0x3a8aa8, 0xd8b84a];

export function buildFoodHall(scene, door) {
  const rng = makeRng(777);
  const FY = door.y, FL = FY - STEPS * RISE, RF = FY + 9;           // gallery floor, lower floor, roof
  const X0 = door.x, X1 = X0 + W, Zc = door.z, Zn = Zc + D / 2, Zs = Zc - D / 2;
  const SX0 = X0 + G, SX1 = SX0 + STEPS * RUN;                     // the staircase runs from the gallery down to here
  const g = new THREE.Group();
  scene.add(g);
  const add = (geos, mat, cast = true) => { if (geos.length) g.add(shadowy(new THREE.Mesh(mergeGeometries(geos), mat), cast, true)); };
  const B = (list, x0, x1, y0, y1, z0, z1, tile = 3, colors = null) =>
    list.push(boxGeo(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, colors, tile));
  // a bar stretched between two points (railings on the stairs)
  const beam = (list, a, b, w, h) => {
    const geo = boxGeo(w, h, a.distanceTo(b), 0, 0, 0, null, 1);
    const o = new THREE.Object3D();
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.lookAt(b);
    o.updateMatrix();
    list.push(geo.applyMatrix4(o.matrix));
  };

  const wallMat = pbr('worn_plaster_wall', 1, 1, { color: 0x9c9384 });
  const floorMat = pbr('long_white_tiles', 1, 1, { color: 0xa8a294 });
  const galMat = pbr('marble_tiles', 1, 1, { color: 0x9e968a });
  const ceilMat = pbr('white_rough_plaster', 1, 1, { color: 0x6f6a62 });
  ceilMat.shadowSide = THREE.DoubleSide;
  const trimMat = pbr('painted_plaster_wall', 1, 1, { color: 0xb3a990 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x4e5153, metalness: 0.8, roughness: 0.45 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xa8b8b4, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false });

  // ----- walls (a doorway in the west wall where the hallway comes in) -----
  const walls = [];
  B(walls, X0 - 0.3, X0, FL, RF, Zs - 0.3, Zc - 0.8); B(walls, X0 - 0.3, X0, FL, RF, Zc + 0.8, Zn + 0.3);
  B(walls, X0 - 0.3, X0, FY + 2.6, RF, Zc - 0.8, Zc + 0.8); B(walls, X0 - 0.3, X0, FL, FY, Zc - 0.8, Zc + 0.8);
  B(walls, X1, X1 + 0.3, FL, RF, Zs - 0.3, Zn + 0.3);
  B(walls, X0 - 0.3, X1 + 0.3, FL, RF, Zn, Zn + 0.3);
  B(walls, X0 - 0.3, X1 + 0.3, FL, RF, Zs - 0.3, Zs);
  add(walls, wallMat);

  // ----- floors: the food court floor, the galleries around the walls, the roof with a big broken skylight -----
  const floors = [], gals = [], ceils = [], trim = [];
  B(floors, X0, X1, FL - 0.2, FL, Zs, Zn);
  const galleries = [[X0, X0 + G, Zs, Zn], [X1 - G, X1, Zs, Zn], [X0 + G, X1 - G, Zn - G, Zn], [X0 + G, X1 - G, Zs, Zs + G]];
  for (const [x0, x1, z0, z1] of galleries) B(gals, x0, x1, FY - 0.4, FY, z0, z1);
  // the edge of the galleries facing the middle
  B(trim, X0 + G - 0.1, X0 + G + 0.1, FY - 0.9, FY, Zs + G, Zc - STAIR_W); B(trim, X0 + G - 0.1, X0 + G + 0.1, FY - 0.9, FY, Zc + STAIR_W, Zn - G);
  B(trim, X1 - G - 0.1, X1 - G + 0.1, FY - 0.9, FY, Zs + G, Zn - G);
  B(trim, X0 + G, X1 - G, FY - 0.9, FY, Zn - G - 0.1, Zn - G + 0.1); B(trim, X0 + G, X1 - G, FY - 0.9, FY, Zs + G - 0.1, Zs + G + 0.1);
  const sky = [X0 + 14, X1 - 10, Zc - 8, Zc + 8];
  for (const [x0, x1, z0, z1] of [[X0, X1, sky[3], Zn], [X0, X1, Zs, sky[2]], [X0, sky[0], sky[2], sky[3]], [sky[1], X1, sky[2], sky[3]]]) B(ceils, x0 - 0.3, x1 + 0.3, RF, RF + 0.4, z0 - 0.3, z1 + 0.3, 4);
  // columns holding up the galleries and the roof
  for (let x = X0 + G; x <= X1 - G + 0.01; x += 9.5) for (const z of [Zn - G, Zs + G]) B(trim, x - 0.35, x + 0.35, FL, RF, z - 0.35, z + 0.35, 1.5);
  for (const z of [Zc - 9, Zc + 9]) for (const x of [X0 + G, X1 - G]) B(trim, x - 0.35, x + 0.35, FL, RF, z - 0.35, z + 0.35, 1.5);
  add(floors, floorMat);
  add(gals, galMat);
  add(ceils, ceilMat);
  add(trim, trimMat);
  // skylight: iron frame, a few panes left
  const frame = [], panes = [];
  for (let x = sky[0]; x <= sky[1] + 0.01; x += 4) B(frame, x - 0.08, x + 0.08, RF, RF + 0.3, sky[2], sky[3], 1);
  for (let z = sky[2]; z <= sky[3] + 0.01; z += 4) B(frame, sky[0], sky[1], RF, RF + 0.25, z - 0.08, z + 0.08, 1);
  for (let x = sky[0]; x < sky[1] - 0.01; x += 4) for (let z = sky[2]; z < sky[3] - 0.01; z += 4) if (rng() < 0.3) B(panes, x + 0.1, x + 3.9, RF + 0.1, RF + 0.13, z + 0.1, z + 3.9, 1);
  add(frame, metal);
  add(panes, glass, false);

  // ----- the grand staircase, down from the west gallery to the food court -----
  const steps = [], carpet = [], rails = [];
  const stairH = (x) => FY - Math.min(STEPS, Math.floor((x - SX0) / RUN) + 1) * RISE;
  for (let i = 1; i <= STEPS; i++) {
    const top = FY - i * RISE, x0 = SX0 + (i - 1) * RUN, x1 = SX0 + i * RUN;
    B(steps, x0, x1, FL, top, Zc - STAIR_W, Zc + STAIR_W, 2);
    if (rng() > 0.12) B(carpet, x0, x1, top, top + 0.02, Zc - 1.4, Zc + 1.4, 1);
    if (i % 2 === 0) for (const z of [Zc - STAIR_W + 0.15, Zc + STAIR_W - 0.15]) B(rails, x0 + 0.17, x0 + 0.23, top, top + 1, z - 0.03, z + 0.03, 1);
  }
  for (const z of [Zc - STAIR_W + 0.15, Zc + STAIR_W - 0.15]) beam(rails, new THREE.Vector3(SX0, FY + 1, z), new THREE.Vector3(SX1, FL + 1, z), 0.08, 0.08);
  add(steps, galMat);
  add(carpet, new THREE.MeshStandardMaterial({ color: 0x5a1a1a, roughness: 1 }), false);

  // ----- railings along the galleries, with gaps for the stairs and the gun balconies -----
  const GUNS_AT = [
    { x: X0 + 9.75, z: Zn - G, dir: [0, -1] }, { x: X0 + 19.25, z: Zn - G, dir: [0, -1] },
    { x: X0 + 9.75, z: Zs + G, dir: [0, 1] }, { x: X0 + 19.25, z: Zs + G, dir: [0, 1] },
    { x: X1 - G, z: Zc - 6, dir: [-1, 0] }, { x: X1 - G, z: Zc + 6, dir: [-1, 0] },
  ];
  const BAL = 2.2, BW = 1.6;   // how far a gun balcony sticks out, half its width
  const railLine = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.2));
    beam(rails, new THREE.Vector3(ax, FY + 1.05, az), new THREE.Vector3(bx, FY + 1.05, bz), 0.07, 0.07);
    beam(rails, new THREE.Vector3(ax, FY + 0.15, az), new THREE.Vector3(bx, FY + 0.15, bz), 0.05, 0.05);
    for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
      B(rails, x - 0.03, x + 0.03, FY, FY + 1.05, z - 0.03, z + 0.03, 1);
    }
  };
  // a straight gallery edge, broken where balconies stick out
  const edge = (fixed, a0, a1, alongX, gaps) => {
    let a = a0;
    for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) {
      if (g0 > a) alongX ? railLine(a, fixed, g0, fixed) : railLine(fixed, a, fixed, g0);
      a = g1;
    }
    if (a < a1) alongX ? railLine(a, fixed, a1, fixed) : railLine(fixed, a, fixed, a1);
  };
  edge(Zn - G, X0 + G, X1 - G, true, GUNS_AT.filter((p) => p.z === Zn - G).map((p) => [p.x - BW, p.x + BW]));
  edge(Zs + G, X0 + G, X1 - G, true, GUNS_AT.filter((p) => p.z === Zs + G).map((p) => [p.x - BW, p.x + BW]));
  edge(X1 - G, Zs + G, Zn - G, false, GUNS_AT.filter((p) => p.x === X1 - G).map((p) => [p.z - BW, p.z + BW]));
  edge(X0 + G, Zs + G, Zn - G, false, [[Zc - STAIR_W, Zc + STAIR_W]]);

  // ----- gun balconies and the machine guns on them (aimed at the middle of the staircase) -----
  const aim = new THREE.Vector3((SX0 + SX1) / 2, (FY + FL) / 2 + 1.2, Zc);
  const gunMetal = new THREE.MeshStandardMaterial({ color: 0x26282a, metalness: 0.85, roughness: 0.42 });
  const olive = new THREE.MeshStandardMaterial({ color: 0x474c30, roughness: 0.8 });
  const sandMat = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1 });
  const balconies = [], guns = [], gunRects = [];
  for (const p of GUNS_AT) {
    const [dx, dz] = p.dir;
    // the balcony: a slab sticking out over the food court, with a railing around it
    const along = dx === 0;   // the gallery edge runs along x
    const r = along
      ? { x0: p.x - BW, x1: p.x + BW, z0: Math.min(p.z, p.z + dz * BAL), z1: Math.max(p.z, p.z + dz * BAL) }
      : { x0: Math.min(p.x, p.x + dx * BAL), x1: Math.max(p.x, p.x + dx * BAL), z0: p.z - BW, z1: p.z + BW };
    // where you can walk on it: reaches back onto the gallery so you can step on and off
    const wr = { ...r };
    if (dz < 0) wr.z1 += 0.8; if (dz > 0) wr.z0 -= 0.8; if (dx < 0) wr.x1 += 0.8;
    gunRects.push({ r, wr });
    B(balconies, r.x0, r.x1, FY - 0.5, FY, r.z0, r.z1, 2);
    const fx = p.x + dx * BAL, fz = p.z + dz * BAL;
    if (along) { railLine(r.x0, fz, r.x1, fz); railLine(r.x0, p.z, r.x0, fz); railLine(r.x1, p.z, r.x1, fz); }
    else { railLine(fx, r.z0, fx, r.z1); railLine(p.x, r.z0, fx, r.z0); railLine(p.x, r.z1, fx, r.z1); }

    // the gun: tripod legs stay put, the top part turns to aim
    const base = new THREE.Group();
    base.position.set(p.x + dx * (BAL - 0.7), FY, p.z + dz * (BAL - 0.7));
    g.add(base);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const leg = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.15, 6), gunMetal));
      leg.position.set(Math.cos(a) * 0.28, 0.52, Math.sin(a) * 0.28);
      leg.rotation.set(-Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45);   // tops lean in to meet under the gun
      base.add(leg);
    }
    const mount = new THREE.Group();
    mount.position.set(0, 1.08, 0);
    base.add(mount);
    const part = (geo, mat, x, y, z, rx = 0) => { const m = shadowy(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); m.rotation.x = rx; mount.add(m); return m; };
    part(new THREE.BoxGeometry(0.18, 0.2, 0.62), gunMetal, 0, 0.05, 0);                                  // body
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.85, 12), gunMetal, 0, 0.06, 0.72, Math.PI / 2);       // cooling jacket
    for (let k = 0; k < 6; k++) part(new THREE.CylinderGeometry(0.082, 0.082, 0.03, 12), gunMetal, 0, 0.06, 0.38 + k * 0.13, Math.PI / 2);
    part(new THREE.CylinderGeometry(0.025, 0.025, 0.35, 8), gunMetal, 0, 0.06, 1.3, Math.PI / 2);        // barrel tip
    part(new THREE.CylinderGeometry(0.045, 0.03, 0.12, 8), gunMetal, 0, 0.06, 1.5, Math.PI / 2);         // flash hider
    part(new THREE.BoxGeometry(0.16, 0.22, 0.28), olive, -0.2, -0.02, 0.05);                            // ammo can
    part(new THREE.BoxGeometry(0.08, 0.03, 0.22), new THREE.MeshStandardMaterial({ color: 0xa8843a, metalness: 0.8, roughness: 0.4 }), -0.1, 0.1, 0.05); // bullet belt
    for (const sx of [-0.07, 0.07]) part(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.8 }), sx, 0.02, -0.38, Math.PI / 2); // handles
    const muzzle = new THREE.Object3D();
    muzzle.position.set(0, 0.06, 1.58);
    mount.add(muzzle);
    mount.lookAt(aim);
    guns.push({ base, mount, muzzle, x: base.position.x, z: base.position.z, y: FY });
    // sandbags around the front
    for (let k = -2; k <= 2; k++) {
      const bag = shadowy(new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), sandMat));
      bag.scale.set(0.7, 0.32, 0.4);
      const side = along ? [k * 0.55, dz * 0.55] : [dx * 0.55, k * 0.55];
      bag.position.set(base.position.x + side[0], FY + 0.16 + (Math.abs(k) === 1 ? 0.25 : 0), base.position.z + side[1]);
      if (along) bag.rotation.y = 0; else bag.rotation.y = Math.PI / 2;
      g.add(bag);
    }
  }
  add(balconies, galMat);
  add(rails, metal);

  // ----- what's on the food court floor: stalls, tables, chairs, trays, the stage -----
  const items = { box: [], ball: [], cyl: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pv = new THREE.Vector3(), sc = new THREE.Vector3();
  const put = (kind, w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) =>
    items[kind].push([m4.compose(pv.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), sc.set(w, h, d)).clone(), new THREE.Color(color)]);
  const signs = [];
  // stalls: four under the north gallery, four under the south one
  const SW = (W - 2 * G) / 4;
  let n = 0;
  const partitions = [];
  for (const side of [1, -1]) {
    const back = side > 0 ? Zn : Zs, front = back - side * G;
    for (let i = 0; i < 4; i++, n++) {
      const x0 = X0 + G + i * SW, x1 = x0 + SW, cx = (x0 + x1) / 2, col = STALL_COLORS[n];
      const fz = front + side * 0.9;   // counter line
      if (i > 0) B(partitions, x0 - 0.12, x0 + 0.12, FL, FY - 0.4, Math.min(back, front), Math.max(back, front), 3);
      put('box', SW - 1.6, 1.1, 0.8, cx, FL + 0.55, fz, col);                                      // counter
      put('box', SW - 1.5, 0.06, 0.95, cx, FL + 1.13, fz, 0xd8cfc0);                               // counter top
      put('box', SW - 1.2, 1.2, 0.08, cx, FL + 3.6, back - side * 0.1, 0x16181a);                  // menu board
      for (let k = 0; k < 6; k++) put('box', 1.1, 0.12, 0.02, x0 + 1.4 + k * 1.2, FL + 3.75 - (k % 2) * 0.3, back - side * 0.15, 0xd8cfb8);
      put('box', 1.6, 0.9, 0.9, x0 + 1.6, FL + 0.45, back - side * 1.2, 0x8a8c8e);                 // fryers / grills
      put('box', 1.6, 0.9, 0.9, x1 - 1.6, FL + 0.45, back - side * 1.2, 0x8a8c8e);
      for (let k = 0; k < 4; k++) if (rng() > 0.3) put('cyl', 0.25, 0.3, 0.25, cx - 1.5 + k, FL + 1.3, fz, 0xd0d0c8);  // cups left on the counter
      if (rng() < 0.4) put('box', SW - 1, 2.2, 0.05, cx, FL + 3.5, front + side * 0.1, 0x55585a);    // half-down shutter
      // the stall's sign, hanging from the gallery edge
      const tex = canvasTex(512, 96, (c, w, h) => {
        c.fillStyle = '#1b1917'; c.fillRect(0, 0, w, h);
        c.font = 'bold 50px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#' + new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.35).getHexString();
        let s = STALLS[n];
        if (rng() < 0.5) { const k = Math.floor(rng() * s.length); if (s[k] !== ' ') s = s.slice(0, k) + ' ' + s.slice(k + 1); } // a letter fell off
        c.fillText(s, w / 2, h / 2 + 2);
      }, true);
      const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(SW - 1.5, (SW - 1.5) * 0.19), signMat);
      sign.position.set(cx, FY - 1.75, front - side * 0.16);
      sign.rotation.y = side > 0 ? Math.PI : 0;
      if (rng() < 0.25) sign.rotation.z = (rng() - 0.5) * 0.3;
      g.add(sign);
      signs.push(signMat);
    }
  }
  add(partitions, wallMat);
  // kitchen doors on the east side, under the gallery
  for (const dz of [-1, 1]) put('box', 0.1, 2.6, 1.3, X1 - 0.08, FL + 1.3, Zc + dz * 0.68, 0x6a6e70);
  put('box', 0.08, 0.06, 2.8, X1 - 0.15, FL + 1.3, Zc, 0x8a6a3a);   // a chain across them
  // tables and chairs (some knocked over), trays and cups everywhere
  const STAGE = { x: X1 - 14, z: Zc, r: 4.5 };
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    const x = SX1 + 3 + i * 4.2 + (rng() - 0.5) * 1.2, z = Zs + G + 3 + j * 6 + (rng() - 0.5) * 1.5;
    if (Math.hypot(x - STAGE.x, z - STAGE.z) < STAGE.r + 2.5 || x > X1 - G - 1.5) continue;
    const tipped = rng() < 0.2;
    if (tipped) { put('cyl', 1.2, 0.06, 1.2, x, FL + 0.6, z, 0xd8cfc0, 0, Math.PI / 2 - 0.3); put('cyl', 0.08, 0.75, 0.08, x + 0.4, FL + 0.3, z, 0x777777, 0, 0, 1.2); }
    else {
      put('cyl', 1.2, 0.05, 1.2, x, FL + 0.75, z, 0xd8cfc0); put('cyl', 0.08, 0.72, 0.08, x, FL + 0.37, z, 0x777777); put('cyl', 0.5, 0.04, 0.5, x, FL + 0.02, z, 0x555555);
      for (let k = 0; k < 3; k++) if (rng() < 0.6) put('box', 0.35, 0.02, 0.26, x + (rng() - 0.5) * 0.6, FL + 0.79, z + (rng() - 0.5) * 0.6, rng() < 0.5 ? 0x8a3a2a : 0x2f5a6a, rng() * 6);
    }
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + rng() * 0.6, cx = x + Math.cos(a) * 0.95, cz = z + Math.sin(a) * 0.95;
      const col = [0xc84a3a, 0xd8a83a, 0x3a7a9a][Math.floor(rng() * 3)];
      if (rng() < 0.25) { put('box', 0.45, 0.06, 0.45, cx, FL + 0.23, cz, col, a, Math.PI / 2); continue; }   // chair on its back
      put('box', 0.45, 0.06, 0.45, cx, FL + 0.45, cz, col, -a); put('box', 0.45, 0.5, 0.05, cx + Math.cos(a) * 0.22, FL + 0.72, cz + Math.sin(a) * 0.22, col, -a + Math.PI / 2);
      put('box', 0.04, 0.45, 0.04, cx, FL + 0.22, cz, 0x666666);
    }
  }
  for (let i = 0; i < 60; i++) put('box', 0.22, 0.01, 0.3, SX1 + rng() * (X1 - SX1 - G), FL + 0.01, Zs + G + rng() * (D - 2 * G), 0xe0dccf, rng() * 6);   // napkins and paper
  for (let i = 0; i < 25; i++) put('cyl', 0.09, 0.14, 0.09, SX1 + rng() * (X1 - SX1 - G), FL + 0.05, Zs + G + rng() * (D - 2 * G), 0xd0d0c8, 0, Math.PI / 2, rng() * 6); // cups
  for (const z of [Zs + G + 1, Zn - G - 1]) for (const x of [SX1 + 2, X1 - G - 2]) { put('cyl', 0.6, 1.1, 0.6, x, FL + 0.55, z, 0x3a4a3a); put('cyl', 0.65, 0.06, 0.65, x, FL + 1.12, z, 0x2a2a2a); } // trash bins
  // the stage, where the boss will be: claw marks gouged into it, a giant chair thrown over
  const stage = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(STAGE.r, STAGE.r + 0.1, 0.6, 40), new THREE.MeshStandardMaterial({ color: 0x4a2a24, roughness: 0.8 })));
  stage.position.set(STAGE.x, FL + 0.3, STAGE.z);
  g.add(stage);
  const stageTop = new THREE.Mesh(new THREE.CircleGeometry(STAGE.r - 0.05, 40), pbr('weathered_planks', 3, 3, { color: 0x8a6a50 }));
  stageTop.rotation.x = -Math.PI / 2;
  stageTop.position.set(STAGE.x, FL + 0.61, STAGE.z);
  g.add(stageTop);
  for (let k = 0; k < 4; k++) put('box', 2.6, 0.03, 0.1, STAGE.x - 0.5 + k * 0.3, FL + 0.62, STAGE.z - 0.6 + k * 0.4, 0x120c0a, 0.5);
  for (let k = 0; k < 4; k++) put('box', 2.2, 0.03, 0.09, STAGE.x + 1.2 + k * 0.28, FL + 0.62, STAGE.z + 1.5 + k * 0.32, 0x120c0a, -0.7);
  // a chair three times too big, lying on its side
  put('box', 2.2, 0.25, 2.2, STAGE.x + 1, FL + 1.75, STAGE.z - 1.5, 0x5a3a2a, 0.4, 0, Math.PI / 2);
  put('box', 2.2, 2.6, 0.25, STAGE.x - 0.2, FL + 1.9, STAGE.z - 1.0, 0x5a3a2a, 0.4, 0, Math.PI / 2);
  const stain = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshStandardMaterial({ color: 0x1a0e0c, roughness: 0.9, alphaMap: blobMask(41), transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  stain.rotation.set(-Math.PI / 2, 0, 0.7);
  stain.position.set(STAGE.x - 5, FL + 0.03, STAGE.z + 1);
  g.add(stain);
  // puddles under the broken skylight
  for (let i = 0; i < 5; i++) {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(3 + rng() * 3, 2 + rng() * 2), new THREE.MeshStandardMaterial({ color: 0x1d1f1e, roughness: 0.05, metalness: 0.4, alphaMap: blobMask(50 + i), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    puddle.rotation.set(-Math.PI / 2, 0, rng() * 6);
    puddle.position.set(sky[0] + 2 + rng() * (sky[1] - sky[0] - 4), FL + 0.02, sky[2] + 2 + rng() * (sky[3] - sky[2] - 4));
    g.add(puddle);
  }
  const mk = (geo, kind) => {
    const list = items[kind];
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.75 }), list.length);
    list.forEach(([m, c], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); });
    return shadowy(mesh);
  };
  g.add(mk(new THREE.BoxGeometry(1, 1, 1), 'box'), mk(new THREE.SphereGeometry(0.5, 12, 8), 'ball'), mk(new THREE.CylinderGeometry(0.5, 0.5, 1, 16), 'cyl'));

  // the big "FOOD HALL" sign over the stage, one letter still buzzing
  const bigTex = canvasTex(1024, 192, (c, w, h) => {
    c.fillStyle = '#141210'; c.fillRect(0, 0, w, h);
    c.font = 'bold 130px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#e86a8a'; c.fillText('FOOD  HALL', w / 2, h / 2 + 6);
  }, true);
  const bigMat = new THREE.MeshStandardMaterial({ map: bigTex, emissive: 0xffffff, emissiveMap: bigTex, emissiveIntensity: 0.6, roughness: 0.6 });
  const bigSign = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.25), bigMat);
  bigSign.position.set(X1 - 0.05, FY + 4.5, Zc);
  bigSign.rotation.y = -Math.PI / 2;
  g.add(bigSign);
  // light: the sun through the skylight does most of it; a pink glow from the sign, and one stall light still on
  const signGlow = new THREE.PointLight(0xff7a9a, 0, 22, 1.6);
  signGlow.position.set(X1 - 3, FY + 4, Zc);
  g.add(signGlow);
  const stallLight = new THREE.PointLight(0xffd8a0, 10, 12, 1.6);
  stallLight.position.set(X0 + G + SW * 1.5, FL + 4.5, Zn - 2.5);
  g.add(stallLight);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xff8aa8, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(16, 4, 1);
  halo.position.set(X1 - 0.3, FY + 4.5, Zc);
  g.add(halo);

  // ----- where you can walk -----
  const top = { y0: FY - 2, y1: FY + 3 }, low = { y0: FL - 2, y1: FL + 3 };
  const rect = (x0, x1, z0, z1) => ({ x0, x1, z0, z1 });
  const rects = [
    ...galleries.map(([x0, x1, z0, z1]) => ({ ...rect(x0, x1, z0, z1), ...top })),
    ...gunRects.map(({ wr }) => ({ ...wr, ...top })),
    { ...rect(X0, X1, Zs, Zn), ...low },
    { ...rect(SX0 - 1, SX1 + 0.5, Zc - STAIR_W, Zc + STAIR_W), y0: FL - 2, y1: FY + 3 },
  ];
  const surfaces = [
    ...galleries.map(([x0, x1, z0, z1]) => ({ ...rect(x0, x1, z0, z1), h: () => FY, solid: false })),
    ...gunRects.map(({ r }) => ({ ...r, h: () => FY, solid: false })),
    { ...rect(X0, X1, Zs, Zn), h: () => FL, solid: false },
    { ...rect(SX0, SX1, Zc - STAIR_W, Zc + STAIR_W), h: (x) => stairH(x), solid: true },
    { ...rect(STAGE.x - STAGE.r, STAGE.x + STAGE.r, STAGE.z - STAGE.r, STAGE.z + STAGE.r), h: (x, z) => (Math.hypot(x - STAGE.x, z - STAGE.z) < STAGE.r ? FL + 0.6 : FL), solid: false },
  ];

  // things to look at (press E)
  const things = [
    { x: STAGE.x, z: STAGE.z, y: FL, msg: 'Deep claw marks are gouged into the stage. Something big sleeps here... and it\'s waking up.' },
    { x: X0 + G + SW * 1.5, z: Zn - G + 0.9, y: FL, msg: 'A note taped to the register: "KITCHEN CLOSED. HE IS STILL HUNGRY."' },
    { x: X1 - 0.5, z: Zc, y: FL, msg: 'The kitchen doors are chained shut. From the other side.' },
    ...guns.map((gun) => ({ x: gun.x, z: gun.z, y: FY, msg: 'A heavy machine gun, bolted down and aimed at the stairs. The belt is loaded. Who put this here?' })),
  ];

  // flickering signs
  const flicker = signs[2];
  const update = (t) => {
    const on = Math.sin(t * 9) + Math.sin(t * 5.3) + Math.sin(t * 1.7) > 0.6;
    flicker.emissiveIntensity = on ? 0.8 : 0.05;
    const big = 0.55 + 0.1 * Math.sin(t * 40) * (Math.sin(t * 0.7) > 0.8 ? 1 : 0);
    bigMat.emissiveIntensity = big;
    signGlow.intensity = big * 30;
  };

  return {
    rects, surfaces, things, update, guns,
    stage: { x: STAGE.x, z: STAGE.z, y: FL + 0.6 },
    // you're on the grand staircase (where the machine guns fire)
    onStairs: (x, z, feet) => x >= SX0 - 0.3 && x <= SX1 + 0.3 && Math.abs(z - Zc) <= STAIR_W && feet < FY - 0.1 && feet > FL - 0.5,
    // you've come down into the boss's part of the hall (the stairs or the food court floor)
    inArena: (x, z, feet) => x > X0 && x < X1 && z > Zs && z < Zn && feet < FY - 0.1 && feet > FL - 1,
    checkpoint: { id: 'food', name: 'Food Hall', x: X0 + 1.2, z: Zc + 3.5, y: FY, spawn: [X0 + 2.5, Zc + 1.2] },
    area: { x0: X0, x1: X1, z0: Zs, z1: Zn, y0: FL, y1: RF },
  };
}
