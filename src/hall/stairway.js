import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- The Endless Stairway ----------
// A secret door at the back of an empty mall shop leads to a giant pastel shaft full of stairs.
// Every "lap" of stairs is the same, so one lap is built and copied: 4 laps below you and 4 above.
// Pastel haze hides the far ends, so it LOOKS endless, but there's a floor at the bottom and a ceiling at the top.
// Stairs spiral up around the walls (one lap = 16 m up), and a long staircase bridge crosses the middle.
// Only the lap you came in on has the real door (and a lantern). On the top lap, the painted door on the
// east wall is real: it leads to the food hall.
//
// Layout seen from above (u = east, w = north, measured from the middle of the shaft):
//   walkways 3 m wide along all four walls, a 18 x 18 m empty middle, the bridge crossing it west -> east.
export const SW = { H: 12, WALK: 3, P: 16, RISE: 0.25, RUN: 0.45, FLAT: 10.8, STEPS: 16 };
const { H, WALK, P, RISE, RUN, FLAT, STEPS } = SW;
const IN = H - WALK;                 // 9: where the walkways end and the empty middle starts
const KMIN = -4, KMAX = 4;           // laps below and above the one you come in on
const DOOR_SIDE = 3;                 // the east side's door is the real one (on the top lap)
const BRIDGE_W = 1.25;               // half the bridge's width
const BRIDGE_STEPS = 32;

const COLORS = {
  cream: 0xf2e6d4, white: 0xf7f2ea,
  pink: 0xf07fa0, mint: 0x6fcfa8, yellow: 0xf4cc5c, blue: 0x74ade6, lavender: 0xae92e0, peach: 0xf5a070,
  wallN: 0xf3b3c4, wallW: 0xaee0ca, wallS: 0xf6df98, wallE: 0xaccef0,
};

// Flat painted colors with simple built-in shading (tops bright, undersides darker).
// No lights needed, so the endless copies cost almost nothing to draw.
const LIGHT = new THREE.Vector3(0.4, 1, 0.6).normalize();
function paint(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.normal;
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const d = n.getX(i) * LIGHT.x + n.getY(i) * LIGHT.y + n.getZ(i) * LIGHT.z;
    const s = 0.55 + 0.45 * (0.5 + 0.5 * d);
    col[i * 3] = c.r * s; col[i * 3 + 1] = c.g * s; col[i * 3 + 2] = c.b * s;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute('uv');
  return geo;
}
// a box from (x0,y0,z0) to (x1,y1,z1), in any corner order
function box(x0, x1, y0, y1, z0, z1, hex) {
  const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)], [az, bz] = [Math.min(z0, z1), Math.max(z0, z1)];
  return paint(new THREE.BoxGeometry(bx - ax, by - ay, bz - az).translate((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), hex);
}
// a flight of stairs in its own space: going along +x, rising in +y, width along z (centered)
function flightGeo(steps, width, hex, thick = 1.2) {
  const geos = [];
  for (let i = 1; i <= steps; i++) {
    const top = i * RISE;
    geos.push(new THREE.BoxGeometry(RUN, thick, width).translate((i - 0.5) * RUN, top - thick / 2, 0));
  }
  return mergeGeometries(geos);
}
// place a flight anywhere at any angle (that's what makes it look like Escher's drawings)
function placed(geo, x, y, z, rx, ry, rz, hex) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
  return paint(geo.applyMatrix4(m), hex);
}

// ----- the four sides of the spiral -----
// a = distance along the side (0..18 between the corners), c = distance from the inner edge (0) to the wall (3)
const SIDES = [
  { off: 0, at: (a, c) => [IN - a, IN + c], wall: 'N', steps: COLORS.yellow },   // north side, walking west
  { off: 4, at: (a, c) => [-IN - c, IN - a], wall: 'W', steps: COLORS.pink },    // west side, walking south
  { off: 8, at: (a, c) => [-IN + a, -IN - c], wall: 'S', steps: COLORS.blue },   // south side, walking east
  { off: 12, at: (a, c) => [IN + c, -IN + a], wall: 'E', steps: COLORS.mint },   // east side, walking north
];
// how high the walkway is (above the start of its lap) at distance a along a side
const sideRise = (a) => (a < FLAT ? 0 : Math.min(STEPS, Math.floor((a - FLAT) / RUN) + 1) * RISE);
const bridgeRise = (b) => (b < 1.8 ? 0 : Math.min(BRIDGE_STEPS, Math.floor((b - 1.8) / RUN) + 1) * RISE);
// where the bridge meets the west and east walkways (a gap in their low walls)
const GAP = [IN - BRIDGE_W, IN + BRIDGE_W];
// fake doors painted on the walls: [side, a]
const FAKE_DOORS = [[0, 4], [1, 3.5], [2, 5], [3, 3]];

export function buildStairway(scene, door) {
  const Y0 = door.y;                       // the lap you come in on starts at the mall floor
  const cx = door.x, zWall = door.z;       // the hole in the mall's back wall
  const cz = zWall - 6 - H;                // a short hallway, then the shaft
  const geos = [], eastGeos = [];
  let add = (g) => geos.push(g);

  // a box given in side coordinates (a along, c across)
  const sideBox = (s, a0, a1, c0, c1, y0, y1, hex) => {
    const [u0, w0] = s.at(a0, c0), [u1, w1] = s.at(a1, c1);
    return box(u0, u1, y0, y1, w0, w1, hex);
  };

  for (const [si, s] of SIDES.entries()) {
    // flat walkway, then a flight of 16 steps up to the next corner
    add(sideBox(s, 0, FLAT, 0, WALK, s.off - 0.5, s.off, COLORS.cream));
    for (let i = 1; i <= STEPS; i++) {
      const top = s.off + i * RISE;
      add(sideBox(s, FLAT + (i - 1) * RUN, FLAT + i * RUN, 0, WALK, top - 1.2, top, s.steps));
      add(sideBox(s, FLAT + (i - 1) * RUN, FLAT + i * RUN, 0, 0.2, top, top + 0.9, COLORS.white)); // low wall, stepped
    }
    // low wall along the inner edge of the flat part (with a gap where the bridge joins the west and east sides)
    const bridgeSide = si === 1 || si === 3;
    const parts = bridgeSide ? [[0, GAP[0]], [GAP[1], FLAT]] : [[0, FLAT]];
    for (const [a0, a1] of parts) add(sideBox(s, a0, a1, 0, 0.2, s.off, s.off + 0.9, COLORS.white));
    // the corner landing at the end of this side
    const ch = (s.off + 4) % P;
    add(sideBox(s, 2 * IN, 2 * IN + WALK, 0, WALK, ch - 0.5, ch, COLORS.cream));
  }

  // doors painted on the walls (they don't open)
  const fakeDoors = [];
  for (const [si, a] of FAKE_DOORS) {
    const s = SIDES[si], y = s.off + sideRise(a);
    const keep = add;
    if (si === DOOR_SIDE) add = (g) => eastGeos.push(g);
    add(sideBox(s, a - 0.8, a + 0.8, WALK - 0.08, WALK, y, y + 2.65, COLORS.white));
    add(sideBox(s, a - 0.62, a + 0.62, WALK - 0.1, WALK, y, y + 2.45, [COLORS.peach, COLORS.lavender, COLORS.pink, COLORS.blue][si]));
    add(sideBox(s, a + 0.35, a + 0.47, WALK - 0.18, WALK - 0.1, y + 1.05, y + 1.17, COLORS.yellow)); // knob
    const [u, w] = s.at(a, WALK - 0.6);
    fakeDoors.push({ u, w, y, side: si, a });
    add = keep;
  }

  // the bridge: from the west walkway (4 m up) across the middle to the east walkway (12 m up)
  {
    const b2u = (b) => -IN + b;
    add(box(b2u(0), b2u(1.8), 3.5, 4, -BRIDGE_W, BRIDGE_W, COLORS.cream));
    for (const side of [-1, 1]) add(box(b2u(0), b2u(1.8), 4, 4.9, side * BRIDGE_W, side * (BRIDGE_W - 0.2), COLORS.white));
    for (let i = 1; i <= BRIDGE_STEPS; i++) {
      const top = 4 + i * RISE, u0 = b2u(1.8 + (i - 1) * RUN), u1 = b2u(1.8 + i * RUN);
      add(box(u0, u1, top - 1.2, top, -BRIDGE_W, BRIDGE_W, COLORS.lavender));
      for (const side of [-1, 1]) add(box(u0, u1, top, top + 0.9, side * BRIDGE_W, side * (BRIDGE_W - 0.2), COLORS.white));
    }
    add(box(b2u(16.2), b2u(18), 11.5, 12, -BRIDGE_W, BRIDGE_W, COLORS.cream));
    for (const side of [-1, 1]) add(box(b2u(16.2), b2u(18), 12, 12.9, side * BRIDGE_W, side * (BRIDGE_W - 0.2), COLORS.white));
  }

  // stairs that make no sense, floating in the middle
  // upside-down stairs hanging from above
  add(placed(flightGeo(12, 2.2), -6, 15.5, 5, Math.PI, 0, 0, COLORS.peach));
  // a platform with a little door frame standing alone, and stairs leading down to nothing
  add(box(3.5, 6.5, 6.6, 7, 3.5, 6.5, COLORS.cream));
  add(box(4.2, 4.35, 7, 9.6, 4.2, 5.8, COLORS.white)); add(box(4.2, 4.35, 9.45, 9.6, 4.2, 5.8, COLORS.white));
  add(box(4.2, 4.35, 7, 9.6, 4.2, 4.35, COLORS.white)); add(box(4.2, 4.35, 7, 9.6, 5.65, 5.8, COLORS.white));
  add(placed(flightGeo(10, 2), -1, 4.5, 5, 0, 0, 0, COLORS.mint));
  // sideways stairs, as if gravity points the other way
  add(placed(flightGeo(16, 2.2), -7, 7.9, -8, Math.PI / 2, 0, 0, COLORS.yellow));
  // stairs going straight up into the air
  add(placed(flightGeo(16, 2.2, null, 0.9), 6.5, 1, -6, 0, 0, Math.PI / 2, COLORS.pink));
  add(box(4.5, 8, 0.6, 1, -7.5, -4.5, COLORS.cream));

  // walls (west, south, east) with a white stripe on every lap: the stripes go up and down forever
  const wall = (u0, u1, w0, w1, hex) => {
    add(box(u0, u1, 0, P, w0, w1, hex));
    const inward = (v0, v1) => (v0 < 0 ? [v1, v1 + 0.05] : [v0 - 0.05, v0]);
    if (u1 - u0 < 1) add(box(...inward(u0, u1), 14.2, 14.5, w0, w1, COLORS.white));
    else add(box(u0, u1, 14.2, 14.5, ...inward(w0, w1), COLORS.white));
  };
  wall(-H - 0.3, -H, -H - 0.3, H + 0.3, COLORS.wallW);
  wall(-H - 0.3, H + 0.3, -H - 0.3, -H, COLORS.wallS);
  { const keep = add; add = (g) => eastGeos.push(g); wall(H, H + 0.3, -H - 0.3, H + 0.3, COLORS.wallE); add = keep; }

  // one copy per lap. The north wall (real doorway on lap 0) and the east wall (real door on the top lap)
  // are separate so the copy on those laps can be swapped for the real thing.
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const LAPS = KMAX - KMIN + 1;
  const northGeo = mergeGeometries([box(-H - 0.3, H + 0.3, 0, P, H, H + 0.3, COLORS.wallN), box(-H - 0.3, H + 0.3, 14.2, 14.5, H - 0.05, H, COLORS.white)]);
  const group = new THREE.Group();
  const m4 = new THREE.Matrix4();
  for (const [geo, skip] of [[mergeGeometries(geos), null], [northGeo, 0], [mergeGeometries(eastGeos), KMAX]]) {
    const inst = new THREE.InstancedMesh(geo, mat, LAPS);
    for (let k = KMIN; k <= KMAX; k++) inst.setMatrixAt(k - KMIN, k === skip ? m4.makeScale(0, 0, 0) : m4.makeTranslation(0, k * P, 0));
    inst.frustumCulled = false;
    group.add(inst);
  }
  group.position.set(cx, Y0, cz);
  scene.add(group);

  // ----- the real (only once) parts: north wall with the doorway, the hallway, the door in the mall -----
  const DW = 0.8, DH = 2.6;   // half the doorway's width, its height
  const once = [];
  once.push(box(-H - 0.3, -DW, 0, P, H, H + 0.3, COLORS.wallN), box(DW, H + 0.3, 0, P, H, H + 0.3, COLORS.wallN));
  once.push(box(-DW, DW, DH, P, H, H + 0.3, COLORS.wallN), box(-H - 0.3, H + 0.3, 14.2, 14.5, H - 0.05, H, COLORS.white));
  once.push(box(-DW - 0.05, DW + 0.05, DH, DH + 0.15, H - 0.06, H, COLORS.white));   // trim over the doorway
  // the hallway from the mall to the shaft: it turns pastel as you go
  const hallLen = zWall - (cz + H);
  for (let k = 0; k < 6; k++) {
    const t = k / 5, w0 = H + (hallLen * k) / 6, w1 = H + (hallLen * (k + 1)) / 6;
    const col = new THREE.Color(0x9a948a).lerp(new THREE.Color(COLORS.wallN), 1 - t).getHex();
    once.push(box(-DW - 0.2, -DW, 0, DH, w0, w1, col), box(DW, DW + 0.2, 0, DH, w0, w1, col));
    once.push(box(-DW - 0.2, DW + 0.2, DH, DH + 0.2, w0, w1, col));
    once.push(box(-DW, DW, -0.3, 0.01, w0, w1, new THREE.Color(0x77726a).lerp(new THREE.Color(COLORS.cream), 1 - t).getHex()));
  }
  // the floor at the very bottom and the ceiling at the very top
  const KB = KMIN * P, KT = KMAX * P, CEIL = KT + 15;
  once.push(box(-H - 0.3, H + 0.3, KB - 0.6, KB - 0.03, -H - 0.3, H + 0.3, COLORS.cream));
  once.push(box(-H - 0.3, H + 0.3, CEIL, CEIL + 0.5, -H - 0.3, H + 0.3, COLORS.cream));
  // a pastel checkerboard on the bottom floor
  for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if ((i + j) % 2 === 0) once.push(box(i * 3, i * 3 + 3, KB - 0.04, KB - 0.025, j * 3, j * 3 + 3, COLORS.lavender));
  // the east wall on the top lap, with the real door (open) where the painted ones are on the other laps
  const ed = fakeDoors.find((d) => d.side === DOOR_SIDE);
  const EY = KT + ed.y, ew0 = ed.w - DW, ew1 = ed.w + DW;
  once.push(box(H, H + 0.3, KT, KT + P, -H - 0.3, ew0, COLORS.wallE), box(H, H + 0.3, KT, KT + P, ew1, H + 0.3, COLORS.wallE));
  once.push(box(H, H + 0.3, KT, EY, ew0, ew1, COLORS.wallE), box(H, H + 0.3, EY + DH, KT + P, ew0, ew1, COLORS.wallE));
  once.push(box(H - 0.05, H, KT + 14.2, KT + 14.5, -H - 0.3, ew0 - 0.15, COLORS.white), box(H - 0.05, H, KT + 14.2, KT + 14.5, ew1 + 0.15, H + 0.3, COLORS.white));
  once.push(box(H - 0.08, H, EY, EY + DH + 0.15, ew0 - 0.15, ew0, COLORS.white), box(H - 0.08, H, EY, EY + DH + 0.15, ew1, ew1 + 0.15, COLORS.white));
  once.push(box(H - 0.08, H, EY + DH, EY + DH + 0.15, ew0, ew1, COLORS.white));
  // the hallway to the food hall: pastel turning old and grimy
  const FH = 6;
  for (let k = 0; k < 6; k++) {
    const t = k / 5, u0 = H + 0.3 + (FH * k) / 6, u1 = H + 0.3 + (FH * (k + 1)) / 6;
    const col = new THREE.Color(COLORS.wallE).lerp(new THREE.Color(0x6a645c), t).getHex();
    once.push(box(u0, u1, EY, EY + DH, ew0 - 0.2, ew0, col), box(u0, u1, EY, EY + DH, ew1, ew1 + 0.2, col));
    once.push(box(u0, u1, EY + DH, EY + DH + 0.2, ew0 - 0.2, ew1 + 0.2, col));
    once.push(box(u0, u1, EY - 0.3, EY + 0.01, ew0, ew1, new THREE.Color(COLORS.cream).lerp(new THREE.Color(0x58534c), t).getHex()));
  }
  const fixed = new THREE.Mesh(mergeGeometries(once), mat);
  fixed.position.set(cx, Y0, cz);
  scene.add(fixed);
  // an old staff door, left slightly open, in the back of the shop
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.55, 0.05).translate(0.78, 1.28, 0),
    new THREE.MeshStandardMaterial({ color: 0x5f6458, roughness: 0.8, metalness: 0.2 }));
  panel.position.set(cx - DW, Y0, zWall + 0.16);
  panel.rotation.y = -0.9;
  panel.castShadow = true;
  scene.add(panel);
  // the real blue door on the top lap, swung open into the hallway
  const realDoor = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.45, 1.5).translate(0, 1.22, 0.75), new THREE.MeshBasicMaterial({ color: new THREE.Color(COLORS.blue).multiplyScalar(0.85) }));
  realDoor.position.set(cx + H + 0.32, Y0 + EY, cz + ew0 + 0.05);
  realDoor.rotation.y = 1.25;
  scene.add(realDoor);

  // ----- where you can stand and walk -----
  // every height repeats each lap: pick the copy of the floor just under your feet
  // (only laps that exist count: below the bottom or above the top there's nothing)
  const lapH = (base, feet) => {
    const k = Math.floor((feet + 0.65 - Y0 - base) / P);
    return k < KMIN || k > KMAX ? -Infinity : Y0 + base + P * k;
  };
  const surfaces = [];
  const L = (u0, u1, w0, w1) => ({ x0: cx + Math.min(u0, u1), x1: cx + Math.max(u0, u1), z0: cz + Math.min(w0, w1), z1: cz + Math.max(w0, w1) });
  for (const s of SIDES) {
    const [u0, w0] = s.at(0, 0), [u1, w1] = s.at(2 * IN, WALK);
    surfaces.push({ ...L(u0, u1, w0, w1), solid: false, h: (x, z, feet) => {
      const u = x - cx, w = z - cz;
      const a = s.off === 0 ? IN - u : s.off === 4 ? IN - w : s.off === 8 ? u + IN : w + IN;
      return lapH(s.off + sideRise(a), feet);
    } });
    const [c0u, c0w] = s.at(2 * IN, 0), [c1u, c1w] = s.at(2 * IN + WALK, WALK);
    const ch = (s.off + 4) % P;
    surfaces.push({ ...L(c0u, c1u, c0w, c1w), solid: false, h: (x, z, feet) => lapH(ch, feet) });
  }
  surfaces.push({ ...L(-IN, IN, -BRIDGE_W, BRIDGE_W), solid: false, h: (x, z, feet) => lapH(4 + bridgeRise(x - cx + IN), feet) });
  const periodic = [...surfaces];   // the stairs and walkways (the same on every lap)
  surfaces.push({ ...L(-DW, DW, H, H + hallLen), solid: false, h: () => Y0 });
  surfaces.push({ ...L(-H - 0.3, H + 0.3, -H - 0.3, H + 0.3), solid: false, h: () => Y0 + KB - 0.02 });   // the bottom floor
  surfaces.push({ ...L(H, H + 0.3 + FH, ew0, ew1), solid: false, h: () => Y0 + EY });                    // hallway to the food hall

  const ys = { y0: Y0 + KB - 2, y1: Y0 + CEIL };
  const rects = [
    ...[L(-H, H, IN, H), L(-H, H, -H, -IN), L(-H, -IN, -H, H), L(IN, H, -H, H)].map((r) => ({ ...r, ...ys })),   // the four walkways
    { ...L(-IN - 0.8, IN + 0.8, -BRIDGE_W, BRIDGE_W), ...ys },                      // the bridge
    { ...L(-H, H, -H, H), y0: Y0 + KB - 2, y1: Y0 + KB + 1 },                     // the bottom floor
    { ...L(-DW, DW, H - 1, H + hallLen + 1.5), y0: Y0 - 2, y1: Y0 + 3 },          // the hallway from the mall (only on lap 0)
    { ...L(H - 1.2, H + 0.3 + FH + 1.5, ew0, ew1), y0: Y0 + EY - 2, y1: Y0 + EY + 3 }, // the hallway to the food hall (top lap)
  ];
  const footprint = L(-H - 0.3, H + 0.3, -H - 0.3, H + 0.3);
  const inRect = (x, z, r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
  const hallRect = L(-DW - 0.2, DW + 0.2, H, H + hallLen);

  // things to press E on
  const things = [{ x: cx, z: zWall + 0.8, y: Y0, msg: 'A staff door, left open a crack. The air behind it smells like fresh paint.' }];
  const doorMsgs = ['It\'s not a real door. It\'s painted on the wall.', 'Painted on. The paint is still wet.', 'A door painted on the wall. You hear footsteps on the other side.'];
  const doorSpots = fakeDoors.map((d, i) => ({ x: cx + d.u, z: cz + d.w, base: d.y, msg: doorMsgs[i % doorMsgs.length], side: d.side }));

  return {
    surfaces, rects, things, doorSpots, footprint,
    lapH,
    // the copy of a painted door nearest you (NaN = none: past the ends, or the real door on the top lap)
    nearDoorH(d, feet) {
      const k = Math.round((feet - Y0 - d.base) / P);
      return k < KMIN || k > KMAX || (k === KMAX && d.side === DOOR_SIDE) ? NaN : Y0 + d.base + P * k;
    },
    ceil: Y0 + CEIL,
    // where the hallway to the food hall comes out (its floor height, and the middle of the doorway)
    foodDoor: { x: cx + H + 0.3 + FH, z: cz + ed.w, y: Y0 + EY },
    // the lantern on the real lap, just inside the doorway
    checkpoint: { id: 'stairs', name: 'Endless Stairway', x: cx - 3.5, z: cz + H - 0.8, y: Y0, spawn: [cx - 1.8, cz + H - 1.6] },
    // floor-free zone: there's no ground under the shaft, only stairs
    inShaft: (x, z) => inRect(x, z, footprint),
    // would your body walk into the side of a stair here? (only happens down on the bottom floor)
    bodyHit(x, z, feet) {
      for (const s of periodic) {
        if (!inRect(x, z, s)) continue;
        const h = s.h(x, z, feet + 2.25);
        if (h > feet + 0.65) return true;
      }
      return false;
    },
    inside: (x, z) => inRect(x, z, footprint) || inRect(x, z, hallRect),
  };
}
