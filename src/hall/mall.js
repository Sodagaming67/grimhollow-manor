import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, shadowy, makeRng, canvasTex, blobMask } from './util.js';
import { boxGeo } from './maze.js';
import { buildShops } from './shops.js';

// ---------- The giant abandoned two-story shopping mall ----------
// Behind the pool maze. Shops line both sides on both floors; an open atrium with a broken skylight runs down the middle.
export const MALL = {
  x0: -60, x1: 60,
  zN: -129,        // north wall (shared with the pool maze)
  zS: -171,        // south wall
  nFront: -141,    // front line of the north shops
  sFront: -159,    // front line of the south shops
  aN: -146, aS: -154, aX: 54, // atrium hole in the upper floor
  F1: 10, F2: 17, ROOF: 24,
  SLOT: 12,        // shop width
  entranceSlot: 4, // north ground-floor slot used as the entrance from the pool maze
};
const K = MALL;
// escalators: [bottom x, top x] at z -151..-149
const ESC = [{ xb: -28, xt: -14 }, { xb: 28, xt: 14 }];
const ESC_Z0 = -151, ESC_Z1 = -149, ESC_STEPS = 20;
const escH = (e, x) => K.F1 + Math.min(ESC_STEPS, Math.floor(Math.abs(x - e.xb) / (Math.abs(e.xt - e.xb) / ESC_STEPS)) + 1) * ((K.F2 - K.F1) / ESC_STEPS);
const escSlope = (e, x) => K.F1 + (Math.abs(x - e.xb) / Math.abs(e.xt - e.xb)) * (K.F2 - K.F1);
const BRIDGES = [{ x0: -14, x1: -10 }, { x0: 10, x1: 14 }];

// a box stretched between two points, as geometry (for merging)
function beamGeo(a, b, w, h) {
  const len = a.distanceTo(b);
  const geo = boxGeo(w, h, len, 0, 0, 0, null, 1);
  const o = new THREE.Object3D();
  o.position.copy(a).add(b).multiplyScalar(0.5);
  o.lookAt(b);
  o.updateMatrix();
  return geo.applyMatrix4(o.matrix);
}

export function buildMall(scene) {
  const rng = makeRng(555);
  const g = new THREE.Group();
  scene.add(g);
  const add = (geos, mat, cast = true) => { if (geos.length) g.add(shadowy(new THREE.Mesh(mergeGeometries(geos), mat), cast, true)); };

  const wallMat = pbr('painted_plaster_wall', 1, 1, { vertexColors: true });
  const floorMat = pbr('marble_mosaic_tiles', 1, 1, { color: 0xb5aa9c });
  const ceilMat = pbr('white_rough_plaster', 1, 1, { color: 0x7d776e });
  ceilMat.shadowSide = THREE.DoubleSide;
  const trimMat = pbr('painted_plaster_wall', 1, 1, { color: 0xbdb6a8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x5c5f60, metalness: 0.8, roughness: 0.45 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xa8b8b4, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false });

  // ----- the list of shops (what's in them is in shops.js) -----
  const shops = [];
  for (const row of ['n', 's']) for (const floor of [1, 2]) for (let i = 0; i < 10; i++) {
    if (row === 'n' && floor === 1 && i === K.entranceSlot) continue;
    const r = rng();
    shops.push({
      row, floor, slot: i,
      x0: K.x0 + i * K.SLOT, x1: K.x0 + (i + 1) * K.SLOT,
      front: row === 'n' ? K.nFront : K.sFront,
      back: row === 'n' ? K.zN : K.zS,
      dir: row === 'n' ? 1 : -1,              // which way is "into the shop" in z
      y: floor === 1 ? K.F1 : K.F2,
      state: r < 0.45 ? 'open' : r < 0.7 ? 'glass' : r < 0.85 ? 'half' : 'closed',
    });
  }
  const shopInfo = buildShops(g, shops, rng);   // decides names and types, fills the shops, makes signs
  // the empty shop where the old shotgun lies, and a different ground-floor shop on the south side with a secret door in the back
  const gunShop = shops.find((s) => s.type === 'vacant' && s.state !== 'closed') || shops.find((s) => s.state !== 'closed');
  const southOpen = shops.filter((s) => s !== gunShop && s.row === 's' && s.floor === 1 && s.state !== 'closed');
  const secretShop = southOpen.find((s) => s.type === 'vacant') || southOpen[0];
  const secretDoor = { x: secretShop.x0 + 1.6, z: K.zS, y: K.F1, shop: secretShop };

  // ----- walls -----
  const walls = [];
  const plain = new THREE.Color(0.72, 0.7, 0.66);
  // the south wall, with a doorway cut in it for the secret door
  {
    const a = secretDoor.x - 0.8, b = secretDoor.x + 0.8, top = K.F1 + 2.6, xl = K.x0 - 0.15, xr = K.x1 + 0.15;
    walls.push(boxGeo(a - xl, K.ROOF - K.F1, 0.3, (xl + a) / 2, (K.F1 + K.ROOF) / 2, K.zS, null, 3));
    walls.push(boxGeo(xr - b, K.ROOF - K.F1, 0.3, (b + xr) / 2, (K.F1 + K.ROOF) / 2, K.zS, null, 3));
    walls.push(boxGeo(b - a, K.ROOF - top, 0.3, secretDoor.x, (top + K.ROOF) / 2, K.zS, null, 3));
  }
  walls.push(boxGeo(0.3, K.ROOF - K.F1, K.zN - K.zS, K.x0, (K.F1 + K.ROOF) / 2, (K.zN + K.zS) / 2, null, 3));
  walls.push(boxGeo(0.3, K.ROOF - K.F1, K.zN - K.zS, K.x1, (K.F1 + K.ROOF) / 2, (K.zN + K.zS) / 2, null, 3));
  walls.push(boxGeo(K.x1 - K.x0 + 0.3, K.ROOF - 14.5, 0.3, 0, (14.5 + K.ROOF) / 2, K.zN, null, 3));
  // walls between shops, colored to match the shop on each side
  for (const row of ['n', 's']) for (const floor of [1, 2]) for (let i = 1; i < 10; i++) {
    const x = K.x0 + i * K.SLOT;
    const front = row === 'n' ? K.nFront : K.sFront, back = row === 'n' ? K.zN : K.zS;
    const y0 = floor === 1 ? K.F1 : K.F2, y1 = floor === 1 ? K.F2 - 0.5 : K.ROOF;
    const left = shopInfo.tint(row, floor, i - 1) || plain, right = shopInfo.tint(row, floor, i) || plain;
    walls.push(boxGeo(0.3, y1 - y0, Math.abs(back - front), x, (y0 + y1) / 2, (front + back) / 2, [right, left, plain, plain, plain, plain], 3));
  }
  add(walls, wallMat);

  // ----- floors, upper floor (with the atrium hole and bridges), roof (with the skylight hole) -----
  const floors = [], ceils = [];
  floors.push(boxGeo(K.x1 - K.x0, 0.2, K.zN - K.zS, 0, K.F1 - 0.1, (K.zN + K.zS) / 2, null, 3));
  const upper = [
    [K.x0, K.x1, K.aN, K.zN], [K.x0, K.x1, K.zS, K.aS], [K.x0, -K.aX, K.aS, K.aN], [K.aX, K.x1, K.aS, K.aN],
    ...BRIDGES.map((b) => [b.x0, b.x1, K.aS, K.aN]),
  ];
  for (const [x0, x1, z0, z1] of upper) {
    floors.push(boxGeo(x1 - x0, 0.2, z1 - z0, (x0 + x1) / 2, K.F2 - 0.1, (z0 + z1) / 2, null, 3));
    ceils.push(boxGeo(x1 - x0, 0.3, z1 - z0, (x0 + x1) / 2, K.F2 - 0.35, (z0 + z1) / 2, null, 4));
  }
  for (const [x0, x1, z0, z1] of [[K.x0 - 0.2, K.x1 + 0.2, K.aN, K.zN + 0.2], [K.x0 - 0.2, K.x1 + 0.2, K.zS - 0.2, K.aS], [K.x0 - 0.2, -K.aX, K.aS, K.aN], [K.aX, K.x1 + 0.2, K.aS, K.aN]]) {
    ceils.push(boxGeo(x1 - x0, 0.4, z1 - z0, (x0 + x1) / 2, K.ROOF + 0.2, (z0 + z1) / 2, null, 4));
  }
  add(floors, floorMat);
  add(ceils, ceilMat);
  // the edge of the upper floor around the atrium
  const edges = [];
  edges.push(boxGeo(K.aX * 2, 0.7, 0.3, 0, K.F2 - 0.35, K.aN + 0.15, null, 1));
  edges.push(boxGeo(K.aX * 2, 0.7, 0.3, 0, K.F2 - 0.35, K.aS - 0.15, null, 1));
  // store-front pillars and the bands above the shops (signs go on these)
  for (const front of [K.nFront, K.sFront]) {
    for (let i = 0; i <= 10; i++) edges.push(boxGeo(0.9, K.ROOF - K.F1, 0.9, K.x0 + i * K.SLOT, (K.F1 + K.ROOF) / 2, front, null, 1.5));
    for (const [y0, y1] of [[K.F1 + 4.8, K.F2], [K.F2 + 5.3, K.ROOF]]) edges.push(boxGeo(K.x1 - K.x0, y1 - y0, 0.5, 0, (y0 + y1) / 2, front, null, 1.5));
  }
  add(edges, trimMat);

  // ----- skylight: iron frame, a few panes left -----
  const frame = [], panes = [];
  for (let x = -K.aX; x <= K.aX + 0.01; x += 4) frame.push(boxGeo(0.15, 0.3, K.aN - K.aS, x, K.ROOF + 0.1, (K.aN + K.aS) / 2, null, 1));
  for (const z of [K.aS, (K.aN + K.aS) / 2, K.aN]) frame.push(boxGeo(K.aX * 2, 0.25, 0.15, 0, K.ROOF + 0.1, z, null, 1));
  for (let x = -K.aX; x < K.aX - 0.01; x += 4) for (const z of [K.aS + 2, K.aN - 2]) if (rng() < 0.35) panes.push(boxGeo(3.8, 0.03, 3.8, x + 2, K.ROOF + 0.12, z, null, 1));
  add(frame, metal);
  add(panes, glass, false);

  // ----- railings around the atrium and on the bridges (some glass panels smashed) -----
  const railGeos = [], railGlass = [];
  const railLine = (ax, az, bx, bz) => {
    const a = new THREE.Vector3(ax, K.F2 + 1.05, az), b = new THREE.Vector3(bx, K.F2 + 1.05, bz);
    railGeos.push(beamGeo(a, b, 0.08, 0.08));
    const len = a.distanceTo(b), n = Math.max(1, Math.round(len / 1.5));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      railGeos.push(boxGeo(0.06, 1.05, 0.06, x, K.F2 + 0.52, z, null, 1));
      if (i < n && rng() > 0.3) {
        const t2 = (i + 0.5) / n;
        railGlass.push(beamGeo(new THREE.Vector3(ax + (bx - ax) * (t2 - 0.45 / n), K.F2 + 0.55, az + (bz - az) * (t2 - 0.45 / n)),
          new THREE.Vector3(ax + (bx - ax) * (t2 + 0.45 / n), K.F2 + 0.55, az + (bz - az) * (t2 + 0.45 / n)), 0.02, 0.9));
      }
    }
  };
  for (const z of [K.aN, K.aS]) {
    railLine(-K.aX, z, BRIDGES[0].x0, z);
    railLine(BRIDGES[0].x1, z, BRIDGES[1].x0, z);
    railLine(BRIDGES[1].x1, z, K.aX, z);
  }
  railLine(-K.aX, K.aS, -K.aX, K.aN);
  railLine(K.aX, K.aS, K.aX, K.aN);
  railLine(-14, K.aS, -14, ESC_Z0); railLine(-14, ESC_Z1, -14, K.aN); railLine(-10, K.aS, -10, K.aN);
  railLine(10, K.aS, 10, K.aN); railLine(14, K.aS, 14, ESC_Z0); railLine(14, ESC_Z1, 14, K.aN);
  add(railGeos, metal);
  add(railGlass, glass, false);

  // ----- escalators (stopped long ago) -----
  const escSteps = [], escSides = [];
  for (const e of ESC) {
    const s = Math.sign(e.xt - e.xb), run = Math.abs(e.xt - e.xb) / ESC_STEPS, rise = (K.F2 - K.F1) / ESC_STEPS;
    for (let i = 0; i < ESC_STEPS; i++) {
      const top = K.F1 + (i + 1) * rise;
      escSteps.push(boxGeo(run + 0.01, top - K.F1 + 0.1, ESC_Z1 - ESC_Z0, e.xb + s * (i + 0.5) * run, (K.F1 + top) / 2 - 0.05, (ESC_Z0 + ESC_Z1) / 2, null, 0.5));
    }
    for (const z of [ESC_Z0 - 0.12, ESC_Z1 + 0.12]) {
      // side panel, glass on top, black rubber handrail
      escSides.push(beamGeo(new THREE.Vector3(e.xb - s * 1, K.F1 + 0.5, z), new THREE.Vector3(e.xt + s * 1, K.F2 + 0.5, z), 0.2, 1.2));
      add([beamGeo(new THREE.Vector3(e.xb - s * 0.5, K.F1 + 1.4, z), new THREE.Vector3(e.xt + s * 0.5, K.F2 + 1.4, z), 0.03, 0.9)], glass, false);
      add([beamGeo(new THREE.Vector3(e.xb - s * 1, K.F1 + 1.9, z), new THREE.Vector3(e.xt + s * 1, K.F2 + 1.9, z), 0.12, 0.1)], new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 }));
    }
  }
  add(escSteps, new THREE.MeshStandardMaterial({ color: 0x6f6a62, metalness: 0.7, roughness: 0.5 }));
  add(escSides, metal);

  // ----- the concourse: dry fountain, overgrown planters, benches, kiosks, carts, a directory board -----
  const concrete = pbr('white_rough_plaster', 1, 1, { color: 0xa39d92 });
  const deco = [];
  const fountain = [];
  const ring = new THREE.CylinderGeometry(4.2, 4.4, 0.7, 40, 1, true);
  fountain.push(ring.translate(0, K.F1 + 0.35, -150).toNonIndexed());
  fountain.push(new THREE.CylinderGeometry(3.9, 4.1, 0.7, 40, 1, true).translate(0, K.F1 + 0.35, -150).toNonIndexed());
  fountain.push(new THREE.TorusGeometry(4.15, 0.18, 6, 40).rotateX(Math.PI / 2).translate(0, K.F1 + 0.7, -150).toNonIndexed());
  fountain.push(new THREE.CylinderGeometry(0.6, 0.8, 1.8, 16).translate(0, K.F1 + 0.9, -150).toNonIndexed());
  fountain.push(new THREE.CylinderGeometry(2, 0.6, 0.4, 24).translate(0, K.F1 + 1.9, -150).toNonIndexed());
  fountain.push(new THREE.CylinderGeometry(0.25, 0.35, 1.4, 12).translate(0, K.F1 + 2.8, -150).toNonIndexed());
  fountain.push(new THREE.CylinderGeometry(1, 0.3, 0.3, 20).translate(0, K.F1 + 3.5, -150).toNonIndexed());
  g.add(shadowy(new THREE.Mesh(mergeGeometries(fountain), concrete)));
  const basin = new THREE.Mesh(new THREE.CircleGeometry(3.9, 40), new THREE.MeshStandardMaterial({ color: 0x3b3a30, roughness: 0.9 }));
  basin.rotation.x = -Math.PI / 2;
  basin.position.set(0, K.F1 + 0.05, -150);
  g.add(basin);
  // coins left in the dry fountain
  const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 10), new THREE.MeshStandardMaterial({ color: 0x9c7a3a, metalness: 0.9, roughness: 0.4 }), 140);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 140; i++) {
    const a = rng() * 6.28, r = 1 + rng() * 2.8;
    coins.setMatrixAt(i, m4.compose(p.set(Math.cos(a) * r, K.F1 + 0.07, -150 + Math.sin(a) * r), q.setFromEuler(e.set(rng() * 0.3, 0, rng() * 0.3)), sc));
  }
  g.add(coins);

  // planters with trees grown wild, reaching for the skylight
  const planters = [-46, -36, 36, 46];
  const bark = new THREE.MeshStandardMaterial({ color: 0x3a2e24, roughness: 1 });
  const leaf = new THREE.MeshStandardMaterial({ color: 0x48603a, roughness: 1, flatShading: true });
  for (const x of planters) {
    deco.push(boxGeo(3.2, 1, 3.2, x, K.F1 + 0.5, -150, null, 1));
    const h = 8 + rng() * 6;
    const trunk = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.35, h, 8), bark));
    trunk.position.set(x, K.F1 + 1 + h / 2, -150);
    trunk.rotation.z = (rng() - 0.5) * 0.15;
    g.add(trunk);
    for (let i = 0; i < 7; i++) {
      const f = shadowy(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5 + rng() * 1.5, 1), leaf));
      f.position.set(x + (rng() - 0.5) * 4, K.F1 + h * (0.6 + rng() * 0.45), -150 + (rng() - 0.5) * 4);
      g.add(f);
    }
  }
  // benches (a few knocked over), kiosks, shopping carts
  const benchGeo = mergeGeometries([[2, 0.08, 0.5, 0, 0.45, 0], [2, 0.5, 0.06, 0, 0.75, -0.22], [0.08, 0.45, 0.45, -0.9, 0.22, 0], [0.08, 0.45, 0.45, 0.9, 0.22, 0]].map(([w, h, d, x, y, z]) => boxGeo(w, h, d, x, y, z, null, 1)));
  const benches = [];
  for (let i = 0; i < 16; i++) {
    const x = -52 + i * 7 + rng() * 2, z = i % 2 ? -143.5 : -156.5;
    if (Math.abs(x) < 6) continue;
    const knocked = rng() < 0.25;
    benches.push(m4.compose(p.set(x, K.F1 + (knocked ? 0.25 : 0), z), q.setFromEuler(e.set(knocked ? -Math.PI / 2 : 0, z > -150 ? Math.PI : 0, 0)), sc).clone());
  }
  const bInst = new THREE.InstancedMesh(benchGeo, pbr('weathered_planks', 0.5, 0.5, { color: 0x7a6450 }), benches.length);
  benches.forEach((m, i) => bInst.setMatrixAt(i, m));
  g.add(shadowy(bInst));
  for (const [x, color] of [[-7, 0x8a3a32], [7, 0x2f5a6a]]) {
    const kiosk = [boxGeo(2.4, 1.1, 1.4, x, K.F1 + 0.55, -150, null, 1), boxGeo(0.08, 1.4, 0.08, x - 1.1, K.F1 + 1.8, -150.6, null, 1), boxGeo(0.08, 1.4, 0.08, x + 1.1, K.F1 + 1.8, -149.4, null, 1)];
    g.add(shadowy(new THREE.Mesh(mergeGeometries(kiosk), new THREE.MeshStandardMaterial({ color, roughness: 0.8 }))));
    const canopy = shadowy(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 1.8), new THREE.MeshStandardMaterial({ color: 0xd8cbb0, roughness: 0.9 })));
    canopy.position.set(x, K.F1 + 2.55, -150);
    canopy.rotation.z = 0.12;
    g.add(canopy);
  }
  const cartGeo = mergeGeometries([[0.6, 0.03, 0.9, 0, 0.45, 0], [0.03, 0.5, 0.9, -0.3, 0.7, 0], [0.03, 0.5, 0.9, 0.3, 0.7, 0], [0.6, 0.5, 0.03, 0, 0.7, -0.45], [0.6, 0.5, 0.03, 0, 0.7, 0.45], [0.6, 0.03, 0.03, 0, 1.05, 0.6], [0.03, 0.4, 0.03, -0.25, 0.2, -0.4], [0.03, 0.4, 0.03, 0.25, 0.2, 0.4]].map(([w, h, d, x, y, z]) => boxGeo(w, h, d, x, y, z, null, 1)));
  const carts = new THREE.InstancedMesh(cartGeo, metal, 7);
  for (let i = 0; i < 7; i++) {
    const tipped = rng() < 0.4;
    carts.setMatrixAt(i, m4.compose(p.set(-50 + rng() * 100, K.F1 + (tipped ? 0.3 : 0), -144 - rng() * 12), q.setFromEuler(e.set(0, rng() * 6, tipped ? Math.PI / 2 : 0)), sc));
  }
  g.add(shadowy(carts));
  add(deco, concrete);

  // directory board by the entrance
  const dirTex = canvasTex(256, 320, (c, w, h) => {
    c.fillStyle = '#1f2326'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d8cfb8'; c.font = 'bold 22px Arial'; c.textAlign = 'center';
    c.fillText('HOLLOWBROOK MALL', w / 2, 30);
    c.font = '14px Arial'; c.fillText('DIRECTORY', w / 2, 50);
    const cols = ['#8a3a32', '#2f5a6a', '#6a6a2f', '#5a3a6a', '#3a6a4a'];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 10; i++) {
      c.fillStyle = cols[(i + r * 3) % cols.length];
      c.fillRect(14 + i * 23, 80 + r * 120, 20, 50);
    }
    c.fillStyle = '#c8b060'; c.fillRect(20, 150, 216, 30);
    c.fillStyle = '#b8302a'; c.beginPath(); c.arc(110, 75, 7, 0, 6.28); c.fill();
    c.fillStyle = '#d8cfb8'; c.font = 'bold 13px Arial'; c.fillText('YOU ARE HERE', 110, 300);
  }, true);
  const board = shadowy(new THREE.Mesh(new THREE.BoxGeometry(2, 2.6, 0.2), [metal, metal, metal, metal, new THREE.MeshStandardMaterial({ map: dirTex, roughness: 0.6 }), metal]));
  board.position.set(-3.5, K.F1 + 1.6, -143);
  g.add(board);

  // the big mall sign over the entrance, and a torn banner hanging from the upper railing
  const signTex = canvasTex(1024, 128, (c, w, h) => {
    c.fillStyle = '#211e1b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#c9a45a'; c.font = 'bold 84px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('HOLLOWBROOK  MALL', w / 2, h / 2 + 4);
  }, true);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.4), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.6 }));
  sign.position.set(-6, K.F1 + 5.65, K.nFront - 0.27);
  sign.rotation.y = Math.PI;
  g.add(sign);
  const bannerTex = canvasTex(512, 128, (c, w, h) => {
    c.fillStyle = '#9a2e28'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f0e4c8'; c.font = 'bold 64px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('GRAND SALE!', w / 2, h / 2);
    c.clearRect(w * 0.78, 0, w * 0.22, h * 0.6); // torn corner
  }, true);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshStandardMaterial({ map: bannerTex, transparent: true, side: THREE.DoubleSide, roughness: 1 }));
  banner.position.set(22, K.F2 - 0.4, K.aN - 0.1);
  banner.rotation.set(0, Math.PI, 0.18);
  g.add(banner);

  // trash, paper, and puddles under the broken skylight
  const papers = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), 900);
  const col = new THREE.Color();
  for (let i = 0; i < 900; i++) {
    const floor2 = i > 600;
    const x = K.x0 + 1 + rng() * (K.x1 - K.x0 - 2);
    const z = floor2 ? (rng() < 0.5 ? K.aN + 0.5 + rng() * 4 : K.aS - 0.5 - rng() * 4) : K.sFront + 0.3 + rng() * (K.nFront - K.sFront - 0.6);
    papers.setMatrixAt(i, m4.compose(p.set(x, (floor2 ? K.F2 : K.F1) + 0.01 + rng() * 0.01, z), q.setFromEuler(e.set((rng() - 0.5) * 0.2, rng() * 6, 0)), sc));
    papers.setColorAt(i, col.setHSL(rng(), rng() * 0.2, 0.3 + rng() * 0.2));
  }
  g.add(papers);
  for (let i = 0; i < 8; i++) {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(3 + rng() * 4, 2 + rng() * 3), new THREE.MeshStandardMaterial({
      color: 0x1d1f1e, roughness: 0.05, metalness: 0.4, alphaMap: blobMask(30 + i), transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
    }));
    puddle.rotation.set(-Math.PI / 2, 0, rng() * 6);
    puddle.position.set(-50 + rng() * 100, K.F1 + 0.02, -147 - rng() * 6);
    g.add(puddle);
  }

  // daylight bouncing around under the skylight
  for (const x of [-27, 27]) {
    const l = new THREE.PointLight(0xf4f0e6, 40, 34, 1.4);
    l.position.set(x, K.F1 + 6, -150);
    g.add(l);
  }

  // ---------- what you can stand on and bump into ----------
  const surfaces = [
    { x0: K.x0, x1: K.x1, z0: K.zS, z1: K.zN, h: () => K.F1, solid: false },
    ...upper.map(([x0, x1, z0, z1]) => ({ x0, x1, z0, z1, h: () => K.F2, solid: false })),
    ...ESC.map((e) => ({ x0: Math.min(e.xb, e.xt), x1: Math.max(e.xb, e.xt), z0: ESC_Z0, z1: ESC_Z1, h: (x) => escH(e, x), solid: true })),
    ...planters.map((x) => ({ x0: x - 1.6, x1: x + 1.6, z0: -151.6, z1: -148.4, h: () => K.F1 + 1, solid: true })),
    ...[-7, 7].map((x) => ({ x0: x - 1.2, x1: x + 1.2, z0: -150.7, z1: -149.3, h: () => K.F1 + 1.1, solid: true })),
  ];
  const railings = [];
  const rail = (x0, x1, z0, z1, y = () => K.F2) => railings.push({ x0, x1, z0, z1, y });
  for (const [za, zb] of [[K.aN, K.aN + 0.3], [K.aS - 0.3, K.aS]]) {
    rail(-K.aX, BRIDGES[0].x0, za, zb); rail(BRIDGES[0].x1, BRIDGES[1].x0, za, zb); rail(BRIDGES[1].x1, K.aX, za, zb);
  }
  rail(-K.aX - 0.3, -K.aX, K.aS, K.aN); rail(K.aX, K.aX + 0.3, K.aS, K.aN);
  rail(-14.3, -14, K.aS, ESC_Z0); rail(-14.3, -14, ESC_Z1, K.aN); rail(-10, -9.7, K.aS, K.aN);
  rail(9.7, 10, K.aS, K.aN); rail(14, 14.3, K.aS, ESC_Z0); rail(14, 14.3, ESC_Z1, K.aN);
  for (const e of ESC) {
    const x0 = Math.min(e.xb, e.xt), x1 = Math.max(e.xb, e.xt);
    rail(x0, x1, ESC_Z0 - 0.4, ESC_Z0, (x) => escSlope(e, x));
    rail(x0, x1, ESC_Z1, ESC_Z1 + 0.4, (x) => escSlope(e, x));
  }

  const F1y = { y0: K.F1 - 2, y1: K.F1 + 3 }, F2y = { y0: K.F2 - 2, y1: K.F2 + 3 };
  const rects = [
    { x0: K.x0, x1: K.x1, z0: K.sFront, z1: K.nFront, ...F1y },                       // ground floor concourse
    { x0: K.x0 + K.entranceSlot * K.SLOT, x1: K.x0 + (K.entranceSlot + 1) * K.SLOT, z0: K.nFront - 1, z1: K.zN, ...F1y }, // entrance
    { x0: K.x0, x1: K.x1, z0: K.aN, z1: K.nFront, ...F2y },                            // upper walkways
    { x0: K.x0, x1: K.x1, z0: K.sFront, z1: K.aS, ...F2y },
    { x0: K.x0, x1: -K.aX, z0: K.sFront, z1: K.nFront, ...F2y },
    { x0: K.aX, x1: K.x1, z0: K.sFront, z1: K.nFront, ...F2y },
    ...BRIDGES.map((b) => ({ x0: b.x0 - 0.5, x1: b.x1 + 0.5, z0: K.aS - 1, z1: K.aN + 1, ...F2y })),
    ...ESC.map((e) => ({ x0: Math.min(e.xb, e.xt) - 0.5, x1: Math.max(e.xb, e.xt) + 0.5, z0: ESC_Z0, z1: ESC_Z1, y0: K.F1 - 2, y1: K.F2 + 3 })),
    ...shopInfo.rects,
  ];
  return { surfaces, railings, rects, things: shopInfo.things, update: shopInfo.update, shops, gunShop, secretDoor };
}
