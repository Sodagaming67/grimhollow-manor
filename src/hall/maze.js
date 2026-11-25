import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, shadowy, makeRng } from './util.js';

// ---------- Mazes of rooms and halls ----------
// One builder makes every maze: the two upstairs wings and the pool maze behind them.
// cfg = {
//   X0, Z0          corner of the grid (x where column 0 starts, z where row 0 starts; rows go toward -z)
//   COLS, ROWS      grid size (cells are 6 m)
//   mirror          1, or -1 to flip the whole maze to the other side (x -> -x)
//   seed            different seed = different layout
//   doors           [{ side: 'w'|'e'|'n'|'s', i }] doorways in the outer wall (i = row for w/e, column for n/s)
//   skipNorth       true = don't build the north outer wall (another maze's wall is already there)
//   reserved        { c0, r0, w, h } a block of cells left empty for something special (the pool hall)
//   landmark        'piano' | 'statue' | null
// }
export const CELL = 6, FY = 10, WH = 4.5, WT = 0.3, DOOR_W = 2, DOOR_H = 3;

const PALETTE = [0xb8ae98, 0x8c9a84, 0x9e8078, 0x7d8996, 0xa69476, 0x8f8a80, 0x9a9070];
const HALL_TINT = 0x7a8a72; // all the long halls share one color, so they look the same

// A box with textures sized in meters and a color per face (+x, -x, +y, -y, +z, -z)
const white = new THREE.Color(1, 1, 1);
export function boxGeo(w, h, d, x, y, z, faceColors = null, tile = 3) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
  }
  const col = new Float32Array(24 * 3);
  for (let f = 0; f < 6; f++) {
    const c = (faceColors && faceColors[f]) || white;
    for (let k = 0; k < 4; k++) col.set([c.r, c.g, c.b], (f * 4 + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.translate(x, y, z);
  return g;
}

export function mirrorRect(r, side) {
  return side > 0 ? r : { ...r, x0: -r.x1, x1: -r.x0 };
}

// ---------- Making the layout ----------
function makeLayout(cfg, rng) {
  const { COLS, ROWS } = cfg;
  const room = Array.from({ length: COLS }, () => new Array(ROWS).fill(-1));
  const rooms = [];
  const place = (c0, r0, w, h, kind) => {
    if (c0 < 0 || r0 < 0 || c0 + w > COLS || r0 + h > ROWS) return false;
    for (let c = c0; c < c0 + w; c++) for (let r = r0; r < r0 + h; r++) if (room[c][r] >= 0) return false;
    const id = rooms.length;
    rooms.push({ id, c0, r0, w, h, kind, tint: new THREE.Color(kind === 'hall' ? HALL_TINT : PALETTE[Math.floor(rng() * PALETTE.length)]).multiplyScalar(0.78) });
    for (let c = c0; c < c0 + w; c++) for (let r = r0; r < r0 + h; r++) room[c][r] = id;
    return true;
  };
  if (cfg.reserved) { const v = cfg.reserved; place(v.c0, v.r0, v.w, v.h, 'reserved'); }
  // long halls first
  for (let i = 0; i < (COLS * ROWS) / 8; i++) {
    const len = 4 + Math.floor(rng() * 4);
    if (rng() < 0.5) place(Math.floor(rng() * COLS), Math.floor(rng() * ROWS), 1, len, 'hall');
    else place(Math.floor(rng() * COLS), Math.floor(rng() * ROWS), len, 1, 'hall');
  }
  // big rooms
  const sizes = [[2, 2], [2, 3], [3, 2], [3, 3], [2, 2], [4, 2]];
  for (let i = 0; i < (COLS * ROWS) / 2; i++) {
    const [w, h] = sizes[Math.floor(rng() * sizes.length)];
    place(Math.floor(rng() * COLS), Math.floor(rng() * ROWS), w, h, 'room');
  }
  // everything else: small rooms
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) if (room[c][r] < 0) place(c, r, 1, 1, 'small');

  // edges between cells: 'open' inside a room, 'wall', or 'door'
  const vEdge = Array.from({ length: COLS + 1 }, () => new Array(ROWS).fill('wall')); // left of column c
  const hEdge = Array.from({ length: COLS }, () => new Array(ROWS + 1).fill('wall')); // above row r
  const between = [];
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (c + 1 < COLS) {
      if (room[c][r] === room[c + 1][r]) vEdge[c + 1][r] = 'open';
      else between.push({ a: room[c][r], b: room[c + 1][r], set: (v) => { vEdge[c + 1][r] = v; } });
    }
    if (r + 1 < ROWS) {
      if (room[c][r] === room[c][r + 1]) hEdge[c][r + 1] = 'open';
      else between.push({ a: room[c][r], b: room[c][r + 1], set: (v) => { hEdge[c][r + 1] = v; } });
    }
  }
  // maze: one path between every pair of rooms (random depth-first), then a few loops
  const byRoom = rooms.map(() => []);
  for (const e of between) { byRoom[e.a].push(e); byRoom[e.b].push(e); }
  const seen = new Set([0]);
  const stack = [0];
  const used = new Set();
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = byRoom[cur].filter((e) => !seen.has(e.a === cur ? e.b : e.a));
    if (!options.length) { stack.pop(); continue; }
    const e = options[Math.floor(rng() * options.length)];
    const next = e.a === cur ? e.b : e.a;
    e.set('door'); used.add(e); seen.add(next); stack.push(next);
  }
  for (const e of between) if (!used.has(e) && rng() < 0.08) e.set('door');
  // the reserved block gets a doorway on every side
  if (cfg.reserved) {
    const v = cfg.reserved;
    const pick = (n) => Math.floor(rng() * n);
    vEdge[v.c0][v.r0 + pick(v.h)] = 'door';
    vEdge[v.c0 + v.w][v.r0 + pick(v.h)] = 'door';
    hEdge[v.c0 + pick(v.w)][v.r0] = 'door';
    hEdge[v.c0 + pick(v.w)][v.r0 + v.h] = 'door';
  }
  // doorways in the outer wall
  for (const d of cfg.doors) {
    if (d.side === 'w') vEdge[0][d.i] = 'door';
    if (d.side === 'e') vEdge[COLS][d.i] = 'door';
    if (d.side === 'n') hEdge[d.i][0] = 'door';
    if (d.side === 's') hEdge[d.i][ROWS] = 'door';
  }
  return { room, rooms, vEdge, hEdge };
}

// ---------- Building a maze ----------
export function buildMaze(parent, cfg) {
  const rng = makeRng(cfg.seed);
  const { X0, Z0, COLS, ROWS } = cfg;
  const side = cfg.mirror || 1;
  const cx = (c) => X0 + (c + 0.5) * CELL;
  const cz = (r) => Z0 - (r + 0.5) * CELL;
  const L = makeLayout(cfg, rng);
  const isReserved = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && L.rooms[L.room[c][r]].kind === 'reserved';
  const group = new THREE.Group();
  group.scale.x = side;
  parent.add(group);

  const wallGeos = [], trimGeos = [], floorGeos = [], ceilGeos = [];
  const trimColor = new THREE.Color(0.55, 0.45, 0.36);
  const outside = new THREE.Color(0.5, 0.48, 0.44);
  const tintAt = (c, r) => (c < 0 || c >= COLS || r < 0 || r >= ROWS ? outside : L.rooms[L.room[c][r]].tint);
  const walls = [];

  const segment = (alongZ, fixed, a0, a1, colNeg, colPos, isFull) => {
    const len = Math.abs(a1 - a0) + WT, mid = (a0 + a1) / 2;
    const avg = colPos.clone().lerp(colNeg, 0.5);
    const faces = alongZ ? [colPos, colNeg, avg, avg, avg, avg] : [avg, avg, avg, avg, colPos, colNeg];
    if (alongZ) wallGeos.push(boxGeo(WT, WH, len, fixed, FY + WH / 2, mid, faces));
    else wallGeos.push(boxGeo(len, WH, WT, mid, FY + WH / 2, fixed, faces));
    for (const [h, y] of [[0.28, FY + 0.14], [0.07, FY + 1.05]]) {
      for (const s of [-1, 1]) {
        if (alongZ) trimGeos.push(boxGeo(0.05, h, len - 0.02, fixed + s * (WT / 2 + 0.025), y, mid, null, 1));
        else trimGeos.push(boxGeo(len - 0.02, h, 0.05, mid, y, fixed + s * (WT / 2 + 0.025), null, 1));
      }
    }
    if (isFull) walls.push({ alongZ, fixed, a0, a1 });
  };
  const edge = (alongZ, fixed, center, state, colNeg, colPos) => {
    if (state === 'open') return;
    const h = CELL / 2;
    if (state === 'wall') { segment(alongZ, fixed, center - h, center + h, colNeg, colPos, true); return; }
    const d = DOOR_W / 2;
    segment(alongZ, fixed, center - h, center - d, colNeg, colPos);
    segment(alongZ, fixed, center + d, center + h, colNeg, colPos);
    const lintelH = WH - DOOR_H;
    const avg = colPos.clone().lerp(colNeg, 0.5);
    const faces = alongZ ? [colPos, colNeg, avg, avg, avg, avg] : [avg, avg, avg, avg, colPos, colNeg];
    if (alongZ) wallGeos.push(boxGeo(WT, lintelH, DOOR_W, fixed, FY + DOOR_H + lintelH / 2, center, faces));
    else wallGeos.push(boxGeo(DOOR_W, lintelH, WT, center, FY + DOOR_H + lintelH / 2, fixed, faces));
    for (const s of [-1, 1]) {
      if (alongZ) trimGeos.push(boxGeo(WT + 0.12, DOOR_H, 0.14, fixed, FY + DOOR_H / 2, center + s * (d + 0.02), null, 1));
      else trimGeos.push(boxGeo(0.14, DOOR_H, WT + 0.12, center + s * (d + 0.02), FY + DOOR_H / 2, fixed, null, 1));
    }
    if (alongZ) trimGeos.push(boxGeo(WT + 0.14, 0.16, DOOR_W + 0.4, fixed, FY + DOOR_H + 0.08, center, null, 1));
    else trimGeos.push(boxGeo(DOOR_W + 0.4, 0.16, WT + 0.14, center, FY + DOOR_H + 0.08, fixed, null, 1));
  };

  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS; c++) {
      if (isReserved(c - 1, r) && isReserved(c, r)) continue;
      edge(true, X0 + c * CELL, cz(r), L.vEdge[c][r], tintAt(c - 1, r), tintAt(c, r));
    }
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS; r++) {
      if (r === 0 && cfg.skipNorth) continue;
      if (isReserved(c, r - 1) && isReserved(c, r)) continue;
      edge(false, Z0 - r * CELL, cx(c), L.hEdge[c][r], tintAt(c, r), tintAt(c, r - 1));
    }
  }
  // floor and ceiling for every normal cell (the ceiling also keeps sunlight out)
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (isReserved(c, r)) continue;
    floorGeos.push(boxGeo(CELL + 0.02, 0.2, CELL + 0.02, cx(c), FY - 0.1, cz(r), null, 2.5));
    ceilGeos.push(boxGeo(CELL + 0.32, 0.2, CELL + 0.32, cx(c), FY + WH + 0.1, cz(r), null, 4));
  }

  const wallMat = pbr('painted_plaster_wall', 1, 1, { vertexColors: true });
  const trimMat = pbr('weathered_planks', 1, 1, { color: trimColor });
  const ceilMat = pbr('white_rough_plaster', 1, 1, { color: 0x8f877a });
  ceilMat.shadowSide = THREE.DoubleSide;
  group.add(shadowy(new THREE.Mesh(mergeGeometries(wallGeos), wallMat)));
  group.add(shadowy(new THREE.Mesh(mergeGeometries(trimGeos), trimMat)));
  group.add(shadowy(new THREE.Mesh(mergeGeometries(floorGeos), pbr('weathered_planks', 1, 1, { color: 0x8a7866 }))));
  group.add(shadowy(new THREE.Mesh(mergeGeometries(ceilGeos), ceilMat)));
  // sills under outer doorways, so there's no gap in the floor
  for (const d of cfg.doors) {
    const [x, z, w, dd] = d.side === 'w' ? [X0 - 0.5, cz(d.i), 1.4, 2.4] : d.side === 'e' ? [X0 + COLS * CELL + 0.5, cz(d.i), 1.4, 2.4]
      : d.side === 'n' ? [cx(d.i), Z0 + 0.5, 2.4, 1.4] : [cx(d.i), Z0 - ROWS * CELL - 0.5, 2.4, 1.4];
    group.add(shadowy(new THREE.Mesh(boxGeo(w, 0.2, dd, x, FY - 0.1, z, null, 1), trimMat)));
  }

  // doorsteps you can stand on in the outer doorways
  const sills = cfg.doors.map((d) => mirrorRect(d.side === 'w' ? { x0: X0 - 1.2, x1: X0 + 0.5, z0: cz(d.i) - 1.2, z1: cz(d.i) + 1.2 }
    : d.side === 'e' ? { x0: X0 + COLS * CELL - 0.5, x1: X0 + COLS * CELL + 1.2, z0: cz(d.i) - 1.2, z1: cz(d.i) + 1.2 }
      : d.side === 'n' ? { x0: cx(d.i) - 1.2, x1: cx(d.i) + 1.2, z0: Z0 - 0.5, z1: Z0 + 1.2 }
        : { x0: cx(d.i) - 1.2, x1: cx(d.i) + 1.2, z0: Z0 - ROWS * CELL - 1.2, z1: Z0 - ROWS * CELL + 0.5 }, side));
  const things = furnish(group, cfg, L, walls, rng, side, cx, cz, isReserved);
  const rects = walkRects(cfg, L, side, cx, cz, isReserved);
  return {
    rects, things, sills,
    surface: mirrorRect({ x0: X0, x1: X0 + COLS * CELL, z0: Z0 - ROWS * CELL, z1: Z0 }, side),
    cellCenter: (c, r) => [side * cx(c), cz(r)],
  };
}

// ---------- Where you can walk inside a maze ----------
function walkRects(cfg, L, side, cx, cz, isReserved) {
  const { X0, Z0, COLS, ROWS } = cfg;
  const out = [];
  const h = CELL / 2;
  const add = (x0, x1, z0, z1) => out.push(mirrorRect({ x0, x1, z0, z1, y0: FY - 2, y1: FY + 2 }, side));
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    if (isReserved(c, r)) continue;
    add(cx(c) - h + WT / 2, cx(c) + h - WT / 2, cz(r) - h + WT / 2, cz(r) + h - WT / 2);
  }
  if (cfg.reserved) {
    const v = cfg.reserved;
    add(X0 + v.c0 * CELL + WT / 2, X0 + (v.c0 + v.w) * CELL - WT / 2, Z0 - (v.r0 + v.h) * CELL + WT / 2, Z0 - v.r0 * CELL - WT / 2);
  }
  const pass = (state) => (state === 'door' ? DOOR_W / 2 : h - WT / 2);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c <= COLS; c++) {
    const s = L.vEdge[c][r];
    if (s === 'wall') continue;
    const xe = X0 + c * CELL;
    const outer = c === 0 || c === COLS; // doorways in the outer wall reach further out
    add(xe - 1.2 - (c === 0 ? 0.6 : 0), xe + 1.2 + (c === COLS ? 0.6 : 0), cz(r) - pass(s), cz(r) + pass(s));
    if (outer) continue;
  }
  for (let c = 0; c < COLS; c++) for (let r = 0; r <= ROWS; r++) {
    const s = L.hEdge[c][r];
    if (s === 'wall') continue;
    const ze = Z0 - r * CELL;
    add(cx(c) - pass(s), cx(c) + pass(s), ze - 1.2 - (r === ROWS ? 0.6 : 0), ze + 1.2 + (r === 0 ? 0.6 : 0));
  }
  for (let c = 1; c < COLS; c++) for (let r = 1; r < ROWS; r++) {
    const id = L.room[c][r];
    if (isReserved(c, r)) continue;
    if (L.room[c - 1][r] === id && L.room[c][r - 1] === id && L.room[c - 1][r - 1] === id) {
      const xv = X0 + c * CELL, zv = Z0 - r * CELL;
      add(xv - 1.2, xv + 1.2, zv - 1.2, zv + 1.2);
    }
  }
  return out;
}

// ---------- Furniture, paintings, locked doors, rubble, and a landmark ----------
function furnish(group, cfg, L, walls, rng, side, cx, cz, isReserved) {
  const { X0, Z0, COLS, ROWS } = cfg;
  const things = [];
  const wood = pbr('weathered_planks', 0.5, 0.5, { color: 0x6a5646 });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const lists = { sheet: [], chair: [], table: [], wardrobe: [], painting: [], door: [], chunk: [] };
  const put = (list, x, y, z, rx, ry, rz, s = 1) => lists[list].push(m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), sc.set(s, s, s)).clone());
  const insideGrid = (x, z) => {
    if (!(x > X0 + 0.3 && x < X0 + COLS * CELL - 0.3 && z < Z0 - 0.3 && z > Z0 - ROWS * CELL + 0.3)) return false;
    return !isReserved(Math.floor((x - X0) / CELL), Math.floor((Z0 - z) / CELL));
  };

  for (const w of walls) {
    const along = w.a0 + (w.a1 - w.a0) * (0.25 + rng() * 0.5);
    const faceSign = rng() < 0.5 ? -1 : 1;
    const off = WT / 2 + 0.02;
    const at = (dist) => (w.alongZ ? [w.fixed + faceSign * (off + dist), along] : [along, w.fixed + faceSign * (off + dist)]);
    const faceY = w.alongZ ? (faceSign > 0 ? Math.PI / 2 : -Math.PI / 2) : (faceSign > 0 ? 0 : Math.PI);
    const r = rng();
    if (r < 0.35) {
      const [x, z] = at(0.03);
      if (insideGrid(x, z)) put('painting', x, FY + 2.1 + rng() * 0.4, z, 0, faceY, (rng() - 0.5) * 0.25, 0.7 + rng() * 0.6);
    } else if (r < 0.52) {
      const [x, z] = at(0.4);
      if (insideGrid(x, z)) put('wardrobe', x, FY, z, 0, faceY, rng() < 0.15 ? 0.25 : 0);
    } else if (r < 0.6) {
      const [x, z] = at(0.02);
      if (insideGrid(x, z)) {
        put('door', x, FY, z, 0, faceY, 0);
        const msgs = ['Locked.', 'Locked. Something shuffles away on the other side.', 'The handle turns... but the door won\'t move.', 'Locked. It\'s cold to the touch.'];
        things.push({ x: side * x, z, y: FY, msg: msgs[Math.floor(rng() * msgs.length)] });
      }
    }
  }
  for (const room of L.rooms) {
    if (room.kind === 'reserved') continue;
    const cells = room.w * room.h;
    for (let i = 0; i < cells * 2; i++) {
      const x = cx(room.c0) - CELL / 2 + 1 + rng() * (room.w * CELL - 2);
      const z = cz(room.r0) + CELL / 2 - 1 - rng() * (room.h * CELL - 2);
      if (room.kind === 'hall') { if (rng() < 0.3) put('chair', x, FY, z, Math.PI / 2, rng() * 6, 0); continue; }
      const r = rng();
      if (r < 0.35) put('sheet', x, FY, z, 0, rng() * 6, 0, 0.8 + rng() * 0.6);
      else if (r < 0.55) put('chair', x, FY + (rng() < 0.5 ? 0 : 0.25), z, rng() < 0.5 ? Math.PI / 2 : 0, rng() * 6, 0);
      else if (r < 0.7) put('table', x, FY, z, 0, rng() * 6, rng() < 0.2 ? 0.3 : 0);
    }
    for (let i = 0; i < cells * 14; i++) {
      const x = cx(room.c0) - CELL / 2 + 0.3 + rng() * (room.w * CELL - 0.6);
      const z = cz(room.r0) + CELL / 2 - 0.3 - rng() * (room.h * CELL - 0.6);
      const s = 0.03 + rng() * rng() * 0.15;
      lists.chunk.push(m4.compose(p.set(x, FY + s * 0.3, z), q.setFromEuler(e.set(rng(), rng() * 6, rng())), sc.set(s * 1.3, s * 0.6, s)).clone());
    }
  }

  const merge = (parts) => mergeGeometries(parts.map(([w, h, d, x, y, z]) => boxGeo(w, h, d, x, y, z, null, 1)));
  const sheetGeo = new THREE.IcosahedronGeometry(0.8, 2);
  const sp = sheetGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
    sp.setXYZ(i, x * 1.2, Math.max(0, y + 0.45 + 0.12 * Math.sin(x * 8) * Math.cos(z * 6)), z);
  }
  sheetGeo.computeVertexNormals();
  const shapes = {
    sheet: [sheetGeo, new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 1, flatShading: true })],
    chair: [merge([[0.5, 0.06, 0.5, 0, 0.45, 0], [0.5, 0.6, 0.05, 0, 0.75, -0.23], [0.05, 0.45, 0.05, -0.22, 0.22, -0.22], [0.05, 0.45, 0.05, 0.22, 0.22, -0.22], [0.05, 0.45, 0.05, -0.22, 0.22, 0.22], [0.05, 0.45, 0.05, 0.22, 0.22, 0.22]]), wood],
    table: [merge([[1.6, 0.08, 0.9, 0, 0.76, 0], [0.08, 0.72, 0.08, -0.7, 0.36, -0.35], [0.08, 0.72, 0.08, 0.7, 0.36, -0.35], [0.08, 0.72, 0.08, -0.7, 0.36, 0.35], [0.08, 0.72, 0.08, 0.7, 0.36, 0.35]]), wood],
    wardrobe: [merge([[1.6, 2.4, 0.7, 0, 1.2, 0], [1.75, 0.15, 0.8, 0, 2.45, 0], [0.04, 2.0, 0.02, 0, 1.2, 0.36]]), wood],
    painting: [merge([[1.3, 1.0, 0.06, 0, 0, 0.03]]), new THREE.MeshStandardMaterial({ color: 0x6e5a2e, metalness: 0.6, roughness: 0.5 })],
    door: [merge([[1.3, 2.5, 0.08, 0, 1.25, 0.04], [1.6, 0.15, 0.14, 0, 2.55, 0.07], [0.15, 2.6, 0.14, -0.72, 1.3, 0.07], [0.15, 2.6, 0.14, 0.72, 1.3, 0.07]]), pbr('worn_plaster_wall', 0.5, 0.8, { color: 0x8f877c })],
    chunk: [new THREE.IcosahedronGeometry(1, 0), pbr('white_rough_plaster', 0.25, 0.25, { color: 0xb8b2a6, flatShading: true })],
  };
  for (const [kind, mats] of Object.entries(lists)) {
    if (!mats.length) continue;
    const [geo, mat] = shapes[kind];
    const inst = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => inst.setMatrixAt(i, m));
    group.add(shadowy(inst, kind !== 'chunk', true));
  }
  if (lists.painting.length) {
    const inst = new THREE.InstancedMesh(boxGeo(1.1, 0.8, 0.02, 0, 0, 0.07, null, 1), new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 0.7 }), lists.painting.length);
    lists.painting.forEach((m, i) => inst.setMatrixAt(i, m));
    group.add(inst);
  }

  const big = L.rooms.filter((r) => r.kind === 'room').sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (big && cfg.landmark) {
    const x = cx(big.c0) + ((big.w - 1) * CELL) / 2, z = cz(big.r0) - ((big.h - 1) * CELL) / 2;
    const lm = new THREE.Group();
    lm.position.set(x, FY, z);
    group.add(lm);
    if (cfg.landmark === 'piano') {
      const black = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.35, metalness: 0.2 });
      const add = (g, mat, px, py, pz) => { const m = shadowy(new THREE.Mesh(g, mat)); m.position.set(px, py, pz); lm.add(m); return m; };
      add(new THREE.BoxGeometry(1.6, 0.35, 2.2), black, 0, 0.85, 0);
      add(new THREE.CylinderGeometry(0.8, 0.8, 0.35, 24, 1, false, 0, Math.PI), black, 0, 0.85, -1.1).rotation.y = Math.PI / 2;
      add(new THREE.BoxGeometry(1.6, 0.04, 2.2), black, -0.4, 1.4, 0).rotation.z = 0.6;
      for (const [lx, lz] of [[-0.65, 0.9], [0.65, 0.9], [0, -1.2]]) add(new THREE.CylinderGeometry(0.06, 0.05, 0.7, 8), black, lx, 0.35, lz);
      add(new THREE.BoxGeometry(1.5, 0.05, 0.25), new THREE.MeshStandardMaterial({ color: 0xd8d0bc }), 0, 1.04, 1.2);
      add(new THREE.BoxGeometry(0.9, 0.5, 0.4), black, 0, 0.25, 1.9);
    } else if (cfg.landmark === 'statue') {
      const stone = pbr('white_rough_plaster', 0.5, 0.5, { color: 0xc9c3b8 });
      const add = (g, px, py, pz) => { const m = shadowy(new THREE.Mesh(g, stone)); m.position.set(px, py, pz); lm.add(m); return m; };
      add(new THREE.BoxGeometry(1.4, 1, 1.4), 0, 0.5, 0);
      add(new THREE.LatheGeometry([[0, 0], [0.5, 0], [0.45, 0.6], [0.55, 1.2], [0.4, 1.9], [0.25, 2.2], [0, 2.25]].map(([a, b]) => new THREE.Vector2(a, b)), 16), 0, 1, 0).rotation.z = 0.05;
      add(new THREE.SphereGeometry(0.32, 16, 12), 1.3, 0.3, 0.8);
      add(new THREE.BoxGeometry(0.2, 0.9, 0.2), -1.1, 0.12, 0.6).rotation.z = Math.PI / 2;
    }
  }
  return things;
}
