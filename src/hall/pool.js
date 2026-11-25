import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, shadowy, makeRng, canvasTex, blobMask, leafTexture } from './util.js';
import { boxGeo, FY, WH } from './maze.js';

// ---------- The giant abandoned pool hall (in the middle of the pool maze) ----------
// Hall: x -21.6..20.4, z -117..-81. The pool: x -15.6..14.4, z -106..-92. Roof at 22 with a broken skylight.
export const POOL_HALL = { x0: -21.6, x1: 20.4, z0: -117, z1: -81 };
export const BASIN = { x0: -15.6, x1: 14.4, z0: -106, z1: -92 };
const ROOF_Y = 22;
const H = POOL_HALL, B = BASIN;

// Depth of the pool floor: steps at the shallow end, a gentle slope, then the deep end
export function poolFloor(x) {
  if (x < B.x0 + 0.8) return FY - 0.4;
  if (x < B.x0 + 1.6) return FY - 0.8;
  if (x < 2) return FY - 1.2 - ((x - (B.x0 + 1.6)) / (2 - B.x0 - 1.6)) * 0.4;
  if (x < 8) return FY - 1.6 - ((x - 2) / 6) * 1.9;
  return FY - 3.5;
}
const smoothFloor = (x) => Math.max(poolFloor(x), FY - 3.5); // for drawing

// Bleachers along the south wall (rows you can climb)
const BLEACH = { x0: -14, x1: 12, z0: -116.85, z1: -109 };
const bleachH = (z) => FY + 0.45 * Math.min(4, Math.floor((BLEACH.z1 - z) / 2) + 1);

export function buildPool(scene) {
  const rng = makeRng(77);
  const g = new THREE.Group();
  scene.add(g);
  const deckMat = pbr('marble_tiles', 1, 1, { color: 0xc8c2b6 });
  const poolTile = pbr('long_white_tiles', 1, 1, { color: 0x9fc4cc });
  const wallTile = pbr('long_white_tiles', 1, 1, { color: 0xb9b4a8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, metalness: 0.9, roughness: 0.35 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x5a4636, metalness: 0.5, roughness: 0.8 });
  const concrete = pbr('white_rough_plaster', 1, 1, { color: 0x9c968c });
  const add = (geos, mat, cast = true) => g.add(shadowy(new THREE.Mesh(mergeGeometries(geos), mat), cast, true));

  // wall closing off the pool maze behind the main hall (between the two wings)
  g.add(shadowy(new THREE.Mesh(boxGeo(18.9, WH, 0.3, 0, FY + WH / 2, -69, null, 3), pbr('painted_plaster_wall', 1, 1, { color: 0x8a8478 }))));

  // ----- deck around the pool (tile floor) -----
  const deck = [];
  const slab = (x0, x1, z0, z1) => deck.push(boxGeo(x1 - x0, 0.2, z1 - z0, (x0 + x1) / 2, FY - 0.1, (z0 + z1) / 2, null, 2));
  slab(H.x0, H.x1, B.z1, H.z1);
  slab(H.x0, H.x1, H.z0, B.z0);
  slab(H.x0, B.x0, B.z0, B.z1);
  slab(B.x1, H.x1, B.z0, B.z1);
  add(deck, deckMat);
  // stone edge around the pool
  const coping = [];
  coping.push(boxGeo(B.x1 - B.x0 + 0.8, 0.12, 0.4, (B.x0 + B.x1) / 2, FY + 0.01, B.z1 + 0.2, null, 1));
  coping.push(boxGeo(B.x1 - B.x0 + 0.8, 0.12, 0.4, (B.x0 + B.x1) / 2, FY + 0.01, B.z0 - 0.2, null, 1));
  coping.push(boxGeo(0.4, 0.12, B.z1 - B.z0, B.x0 - 0.2, FY + 0.01, (B.z0 + B.z1) / 2, null, 1));
  coping.push(boxGeo(0.4, 0.12, B.z1 - B.z0, B.x1 + 0.2, FY + 0.01, (B.z0 + B.z1) / 2, null, 1));
  add(coping, concrete);

  // ----- the pool: tiled walls and a sloping tiled floor -----
  const bottom = FY - 3.7;
  const walls = [];
  walls.push(boxGeo(B.x1 - B.x0, FY - bottom, 0.3, (B.x0 + B.x1) / 2, (FY + bottom) / 2 - 0.1, B.z1 + 0.15, null, 1.5));
  walls.push(boxGeo(B.x1 - B.x0, FY - bottom, 0.3, (B.x0 + B.x1) / 2, (FY + bottom) / 2 - 0.1, B.z0 - 0.15, null, 1.5));
  walls.push(boxGeo(0.3, FY - bottom, B.z1 - B.z0 + 0.6, B.x0 - 0.15, (FY + bottom) / 2 - 0.1, (B.z0 + B.z1) / 2, null, 1.5));
  walls.push(boxGeo(0.3, FY - bottom, B.z1 - B.z0 + 0.6, B.x1 + 0.15, (FY + bottom) / 2 - 0.1, (B.z0 + B.z1) / 2, null, 1.5));
  // shallow-end steps (full width)
  walls.push(boxGeo(0.8, 3.4, B.z1 - B.z0, B.x0 + 0.4, FY - 0.4 - 1.7, (B.z0 + B.z1) / 2, null, 1.5));
  walls.push(boxGeo(0.8, 3.0, B.z1 - B.z0, B.x0 + 1.2, FY - 0.8 - 1.5, (B.z0 + B.z1) / 2, null, 1.5));
  add(walls, poolTile);
  const floorGeo = new THREE.PlaneGeometry(B.x1 - (B.x0 + 1.6), B.z1 - B.z0, 80, 1);
  floorGeo.rotateX(-Math.PI / 2);
  floorGeo.translate((B.x1 + B.x0 + 1.6) / 2, 0, (B.z0 + B.z1) / 2);
  const fp = floorGeo.attributes.position, fuv = floorGeo.attributes.uv;
  for (let i = 0; i < fp.count; i++) {
    fp.setY(i, smoothFloor(fp.getX(i)));
    fuv.setXY(i, fuv.getX(i) * (B.x1 - B.x0) / 1.5, fuv.getY(i) * (B.z1 - B.z0) / 1.5);
  }
  floorGeo.computeVertexNormals();
  g.add(shadowy(new THREE.Mesh(floorGeo, poolTile), false, true));
  // dark lane lines on the bottom
  const laneMat = new THREE.MeshStandardMaterial({ color: 0x23323a, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });
  for (let k = 1; k < 6; k++) {
    const z = B.z0 + (k / 6) * (B.z1 - B.z0);
    const lg = new THREE.PlaneGeometry(B.x1 - B.x0 - 4, 0.3, 60, 1);
    lg.rotateX(-Math.PI / 2);
    lg.translate((B.x0 + B.x1) / 2 + 1, 0, z);
    const lp = lg.attributes.position;
    for (let i = 0; i < lp.count; i++) lp.setY(i, smoothFloor(lp.getX(i)) + 0.01);
    g.add(new THREE.Mesh(lg, laneMat));
  }
  // murky green water left in the deep end
  const water = new THREE.Mesh(new THREE.PlaneGeometry(B.x1 - 6.6, B.z1 - B.z0),
    new THREE.MeshStandardMaterial({ color: 0x2f3a22, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.88 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set((6.6 + B.x1) / 2, FY - 3.1, (B.z0 + B.z1) / 2);
  g.add(water);
  // green algae and grime stains on the pool floor and deck
  const algae = (x, z, s, y, seed) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.8), new THREE.MeshStandardMaterial({
      color: 0x3d4a26, alphaMap: blobMask(seed), transparent: true, opacity: 0.7, depthWrite: false, roughness: 1,
      polygonOffset: true, polygonOffsetFactor: -3,
    }));
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rng() * 6;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    g.add(m);
  };
  for (let i = 0; i < 14; i++) {
    const x = B.x0 + 2 + rng() * (B.x1 - B.x0 - 3), z = B.z0 + 1 + rng() * (B.z1 - B.z0 - 2);
    algae(x, z, 2 + rng() * 4, smoothFloor(x) + 0.02, i);
  }
  for (let i = 0; i < 8; i++) {
    const x = H.x0 + 1 + rng() * (H.x1 - H.x0 - 2);
    const z = rng() < 0.5 ? B.z1 + 1 + rng() * 9 : B.z0 - 1 - rng() * 2;
    algae(x, z, 2 + rng() * 3, FY + 0.01, 20 + i);
  }

  // ----- walls up to the roof, roof with a broken skylight -----
  const upper = [];
  const uh = ROOF_Y - (FY + WH);
  const uy = FY + WH + uh / 2;
  upper.push(boxGeo(H.x1 - H.x0 + 0.3, uh, 0.3, (H.x0 + H.x1) / 2, uy, H.z1, null, 1.5));
  upper.push(boxGeo(H.x1 - H.x0 + 0.3, uh, 0.3, (H.x0 + H.x1) / 2, uy, H.z0, null, 1.5));
  upper.push(boxGeo(0.3, uh, H.z1 - H.z0, H.x0, uy, (H.z0 + H.z1) / 2, null, 1.5));
  upper.push(boxGeo(0.3, uh, H.z1 - H.z0, H.x1, uy, (H.z0 + H.z1) / 2, null, 1.5));
  add(upper, wallTile);
  const S = { x0: -12, x1: 11, z0: -108, z1: -90 }; // skylight opening
  const roof = [];
  const rslab = (x0, x1, z0, z1) => roof.push(boxGeo(x1 - x0, 0.3, z1 - z0, (x0 + x1) / 2, ROOF_Y + 0.15, (z0 + z1) / 2, null, 4));
  rslab(H.x0 - 0.2, H.x1 + 0.2, S.z1, H.z1 + 0.2);
  rslab(H.x0 - 0.2, H.x1 + 0.2, H.z0 - 0.2, S.z0);
  rslab(H.x0 - 0.2, S.x0, S.z0, S.z1);
  rslab(S.x1, H.x1 + 0.2, S.z0, S.z1);
  const roofMat = pbr('white_rough_plaster', 1, 1, { color: 0x6f6a62 });
  roofMat.shadowSide = THREE.DoubleSide;
  add(roof, roofMat);
  // skylight frame: iron beams, a few panes of glass left, some beams fallen
  const frame = [];
  for (let x = S.x0; x <= S.x1 + 0.01; x += (S.x1 - S.x0) / 6) frame.push(boxGeo(0.2, 0.3, S.z1 - S.z0, x, ROOF_Y + 0.1, (S.z0 + S.z1) / 2, null, 1));
  for (let z = S.z0; z <= S.z1 + 0.01; z += (S.z1 - S.z0) / 4) frame.push(boxGeo(S.x1 - S.x0, 0.2, 0.15, (S.x0 + S.x1) / 2, ROOF_Y + 0.1, z, null, 1));
  add(frame, rust);
  const glass = new THREE.MeshStandardMaterial({ color: 0xb8c4c0, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.25 });
  const panes = [];
  const pw = (S.x1 - S.x0) / 6, pd = (S.z1 - S.z0) / 4;
  for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) {
    if (rng() < 0.65) continue; // most of the glass is gone
    panes.push(boxGeo(pw - 0.2, 0.03, pd - 0.2, S.x0 + (i + 0.5) * pw, ROOF_Y + 0.12, S.z0 + (k + 0.5) * pd, null, 1));
  }
  if (panes.length) g.add(new THREE.Mesh(mergeGeometries(panes), glass));
  for (let i = 0; i < 2; i++) {
    const beam = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 8), rust));
    beam.position.set(-6 + i * 9, FY + 0.6, -97 + i * 4);
    beam.rotation.set(0.3, 0.8 + i, 0.15);
    g.add(beam);
  }

  // ----- diving tower and a broken diving board at the deep end -----
  const tower = [];
  for (const [x, z] of [[17.2, -97.5], [19.2, -97.5], [17.2, -100.5], [19.2, -100.5]]) tower.push(boxGeo(0.4, 6.2, 0.4, x, FY + 3.1, z, null, 1));
  tower.push(boxGeo(3, 0.3, 4, 18.2, FY + 3, -99, null, 1));
  tower.push(boxGeo(3, 0.3, 4, 18.2, FY + 6, -99, null, 1));
  for (let i = 0; i < 12; i++) tower.push(boxGeo(0.8, 0.06, 0.2, 19.8, FY + 0.5 + i * 0.5, -99, null, 1));
  add(tower, concrete);
  const rails = [];
  for (const y of [FY + 4, FY + 7]) for (const z of [-97, -101]) rails.push(boxGeo(3, 0.05, 0.05, 18.2, y, z, null, 1));
  add(rails, metal);
  const board = shadowy(new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 0.7), new THREE.MeshStandardMaterial({ color: 0x8f8a72, roughness: 0.7 })));
  board.position.set(13.6, FY + 1.6, -99);
  board.rotation.z = -0.45;   // snapped and drooping into the pool
  g.add(board);
  const board2 = shadowy(new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 0.7), board.material));
  board2.position.set(15.4, FY + 6.25, -99);
  g.add(board2);

  // ----- ladders, starting blocks, lifeguard chair -----
  const ladderGeos = [];
  for (const z of [B.z1 - 0.35, B.z0 + 0.35]) {
    for (const dx of [-0.3, 0.3]) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(12 + dx, FY - 2.5, z), new THREE.Vector3(12 + dx, FY + 0.6, z), new THREE.Vector3(12 + dx, FY + 0.8, z + (z > -99 ? 0.4 : -0.4)), new THREE.Vector3(12 + dx, FY, z + (z > -99 ? 0.6 : -0.6))]);
      ladderGeos.push(new THREE.TubeGeometry(curve, 16, 0.03, 6));
    }
    for (let i = 0; i < 5; i++) ladderGeos.push(new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6).rotateZ(Math.PI / 2).translate(12, FY - 2.2 + i * 0.5, z));
  }
  g.add(shadowy(new THREE.Mesh(mergeGeometries(ladderGeos.map((x) => x.toNonIndexed())), metal)));
  const blocks = [];
  for (let k = 0; k < 6; k++) {
    const z = B.z0 + (k + 0.5) * ((B.z1 - B.z0) / 6);
    if (k === 2) continue; // one is missing
    blocks.push(boxGeo(0.6, 0.7, 0.6, B.x0 - 0.7, FY + 0.35, z, null, 1));
    blocks.push(boxGeo(0.7, 0.06, 0.65, B.x0 - 0.6, FY + 0.72, z, null, 1));
  }
  add(blocks, concrete);
  const chair = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xc8c4b8, roughness: 0.6 });
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 6), white);
    leg.position.set(x, 1.3, z);
    chair.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.9), white);
  seat.position.y = 2.6;
  chair.add(seat);
  chair.position.set(-3, FY + 0.45, B.z1 + 3.5);
  chair.rotation.set(Math.PI / 2 - 0.1, 0.5, 0);
  chair.traverse((o) => { if (o.isMesh) shadowy(o); });
  g.add(chair);

  // ----- bleachers along the south wall -----
  const bleachers = [];
  for (let row = 0; row < 4; row++) {
    const z1 = BLEACH.z1 - row * 2, h = 0.45 * (row + 1);
    bleachers.push(boxGeo(BLEACH.x1 - BLEACH.x0, h, row === 3 ? 1.85 : 2, (BLEACH.x0 + BLEACH.x1) / 2, FY + h / 2, z1 - (row === 3 ? 0.925 : 1), null, 1.5));
  }
  add(bleachers, concrete);

  // ----- painted warnings on the deck -----
  const label = (text, x, z, rotZ) => {
    const tex = canvasTex(512, 128, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = 'rgba(120, 20, 15, 0.85)';
      c.font = 'bold 80px Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, w / 2, h / 2);
    }, true);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
    m.rotation.set(-Math.PI / 2, 0, rotZ);
    m.position.set(x, FY + 0.02, z);
    g.add(m);
  };
  label('DEEP END 3.5 m', 10, B.z1 + 1.2, 0);
  label('NO DIVING', -11, B.z1 + 1.2, 0);
  label('SHALLOW 1.2 m', B.x0 - 1.8, -99, -Math.PI / 2);

  // ----- leaves, junk, a lane rope lying on the bottom -----
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const leafGeo = new THREE.PlaneGeometry(0.12, 0.18);
  leafGeo.rotateX(-Math.PI / 2);
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, 1600);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1);
  const col = new THREE.Color();
  for (let i = 0; i < 1600; i++) {
    let x, z, y;
    if (i < 1000) { x = B.x0 + 1.7 + rng() * (B.x1 - B.x0 - 1.8); z = B.z0 + 0.2 + rng() * (B.z1 - B.z0 - 0.4); y = smoothFloor(x) + 0.02; }
    else { x = H.x0 + 0.5 + rng() * (H.x1 - H.x0 - 1); z = H.z0 + 0.5 + rng() * (H.z1 - H.z0 - 1); if (x > B.x0 - 0.5 && x < B.x1 + 0.5 && z > B.z0 - 0.5 && z < B.z1 + 0.5) continue; y = FY + 0.02; }
    leaves.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromEuler(e.set(0, rng() * 6, 0)), sc.setScalar(0.8 + rng())));
    leaves.setColorAt(i, col.setHSL(0.08 + rng() * 0.1, 0.5, 0.2 + rng() * 0.15));
  }
  g.add(leaves);
  const ropeGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const floats = new THREE.InstancedMesh(ropeGeo, new THREE.MeshStandardMaterial({ roughness: 0.7 }), 120);
  for (let i = 0; i < 120; i++) {
    const t = i / 120;
    const x = B.x0 + 3 + t * 20, z = -99 + Math.sin(t * 9) * 2.5;
    floats.setMatrixAt(i, m4.compose(p.set(x, smoothFloor(x) + 0.08, z), q.identity(), sc.set(1, 0.8, 1.6)));
    floats.setColorAt(i, col.set(i % 6 < 3 ? 0x8a2a22 : 0xc8c0a8));
  }
  g.add(shadowy(floats));

  // ----- plants taking over: bushes in corners, a small tree through the deck, vines from the skylight -----
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x4d6638, roughness: 1, flatShading: true });
  for (const [x, z] of [[H.x0 + 1.5, H.z1 - 1.5], [H.x1 - 1.5, H.z1 - 1.5], [H.x0 + 1.5, H.z0 + 1.5], [H.x1 - 1.5, H.z0 + 1.5], [-18, -99]]) {
    for (let i = 0; i < 3; i++) {
      const b = shadowy(new THREE.Mesh(new THREE.IcosahedronGeometry(0.7 + rng() * 0.8, 1), bushMat));
      b.position.set(x + (rng() - 0.5) * 2, FY + 0.4 + rng() * 0.5, z + (rng() - 0.5) * 2);
      g.add(b);
    }
  }
  const trunk = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 6, 7), new THREE.MeshStandardMaterial({ color: 0x3d3024, roughness: 1 })));
  trunk.position.set(-9, FY + 3, B.z1 + 6);
  trunk.rotation.z = 0.1;
  g.add(trunk);
  for (let i = 0; i < 5; i++) {
    const f = shadowy(new THREE.Mesh(new THREE.IcosahedronGeometry(1.2 + rng(), 1), bushMat));
    f.position.set(-9 + (rng() - 0.5) * 2.5, FY + 5.5 + rng() * 1.5, B.z1 + 6 + (rng() - 0.5) * 2.5);
    g.add(f);
  }
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x3f4a2c, roughness: 1 });
  const vines = [];
  for (let i = 0; i < 26; i++) {
    const x = S.x0 + rng() * (S.x1 - S.x0), z = S.z0 + rng() * (S.z1 - S.z0);
    const len = 3 + rng() * 9;
    const pts = [];
    for (let k = 0; k <= 5; k++) pts.push(new THREE.Vector3(x + Math.sin(k + i) * 0.3, ROOF_Y + 0.2 - (len * k) / 5, z + Math.cos(k * 1.3 + i) * 0.3));
    vines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.02, 4).toNonIndexed());
  }
  g.add(shadowy(new THREE.Mesh(mergeGeometries(vines), vineMat)));

  // soft light bouncing off the pool hall floor
  const bounce = new THREE.PointLight(0xfff0dc, 30, 26, 1.5);
  bounce.position.set(-0.5, FY + 4, -99);
  g.add(bounce);

  // ----- what you can stand on -----
  // Whole pool maze area at floor height, except the hole where the pool is
  const M = { x0: -63.6, x1: 62.4, z0: -129, z1: -69 };
  const surfaces = [
    { x0: M.x0, x1: M.x1, z0: B.z1, z1: M.z1, h: () => FY, solid: true },
    { x0: M.x0, x1: M.x1, z0: M.z0, z1: B.z0, h: () => FY, solid: true },
    { x0: M.x0, x1: B.x0, z0: B.z0, z1: B.z1, h: () => FY, solid: true },
    { x0: B.x1, x1: M.x1, z0: B.z0, z1: B.z1, h: () => FY, solid: true },
    { x0: B.x0, x1: B.x1, z0: B.z0, z1: B.z1, h: (x) => poolFloor(x), solid: true },
    { ...BLEACH, h: (x, z) => bleachH(z), solid: true },
  ];
  // the pool hall is taller than the maze, and you can be down in the pool
  const rects = [{ x0: H.x0 + 0.15, x1: H.x1 - 0.15, z0: H.z0 + 0.15, z1: H.z1 - 0.15, y0: FY - 4, y1: FY + 3 }];
  return { surfaces, rects };
}
