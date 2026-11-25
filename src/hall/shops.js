import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shadowy, canvasTex } from './util.js';

// ---------- All the shops in the mall: names, signs, store fronts, and what's inside ----------
const NAMED = [
  ['VELVET THREAD', 'clothing'], ['TOY KINGDOM', 'toys'], ['PAGE & QUILL BOOKS', 'books'], ['BYTE SHACK', 'electronics'],
  ['SUGAR RUSH', 'candy'], ['SOLEWORKS SHOES', 'shoes'], ['MELODY RECORDS', 'music'], ['PIXEL PALACE ARCADE', 'arcade'],
  ['PINEWOOD SPORTS', 'sports'], ['CORNER PHARMACY', 'pharmacy'], ['GOLDEN SPOON DINER', 'food'], ['PAWS & CLAWS PETS', 'pets'],
  ['GLIMMER JEWELS', 'jewelry'], ['COZY HOME', 'furniture'], ['FASHION AVENUE', 'clothing'], ['GAME VAULT', 'arcade'],
  ['SNACK SHACK', 'food'], ['BRIGHT BOOKS', 'books'], ['TINY TOTS TOYS', 'toys'], ['SPEEDY SPORTS', 'sports'],
  ['STITCH & SEW', 'clothing'], ['CAMERA CORNER', 'electronics'], ['NOODLE HOUSE', 'food'], ['KICKS', 'shoes'],
  ['PRETZEL TWIST', 'food'], ['ROCKET HOBBIES', 'toys'], ['MOON MUSIC', 'music'], ['SUNNY OPTICS', 'jewelry'],
  ['HAPPY PAWS', 'pets'], ['DREAM BEDS', 'furniture'],
];
const SIGN_COLORS = ['#c9584a', '#4fa3a8', '#d8b55a', '#e8e0cc', '#8fbf6a', '#c77fb8', '#6f8fd8'];
const FLOOR_TINT = {
  clothing: 0x6e5a5a, toys: 0x5a6e7a, books: 0x5e4a3a, electronics: 0x4a4d52, candy: 0x8a5a6a, shoes: 0x6a5e4e,
  music: 0x3e3a46, arcade: 0x2e2a3a, sports: 0x4e6a4a, pharmacy: 0x9a9a92, food: 0x7a3e34, pets: 0x5a6a4a,
  jewelry: 0x3a3440, furniture: 0x7a6a56, vacant: 0x6a665e,
};

export function buildShops(group, shops, rng) {
  // pick a name and type for every shop (a few left empty)
  const names = [...NAMED].sort(() => rng() - 0.5);
  for (const s of shops) {
    const n = rng() < 0.2 ? null : names.pop();
    s.name = n ? n[0] : 'FOR LEASE';
    s.type = n ? n[1] : 'vacant';
    s.tint = new THREE.Color(FLOOR_TINT[s.type]).lerp(new THREE.Color(0xbdb6a8), 0.45);
    if (s.type === 'vacant' && s.state === 'closed') s.state = 'glass';
  }
  const byKey = new Map(shops.map((s) => [`${s.row}${s.floor}${s.slot}`, s]));

  // ----- one instanced mesh each for boxes, balls, and cylinders, with a color per piece -----
  const items = { box: [], ball: [], cyl: [] };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  const floorGeos = [];
  const things = [], rects = [];

  for (const s of shops) {
    const W = s.x1 - s.x0, D = Math.abs(s.back - s.front);
    // shop-local spot -> world: u across the shop (0..12), v from the front toward the back (0..12)
    const wx = (u) => s.x0 + u, wz = (v) => s.front + s.dir * v;
    const face = s.dir > 0 ? Math.PI : 0; // rotation that faces the concourse
    const put = (kind, w, h, d, u, y, v, color, ry = 0, rx = 0, rz = 0) => {
      items[kind].push([m4.compose(p.set(wx(u), s.y + y, wz(v)), q.setFromEuler(e.set(rx, ry + face, rz)), sc.set(w, h, d)).clone(), new THREE.Color(color)]);
    };
    const rc = (list) => list[Math.floor(rng() * list.length)];
    const muted = () => new THREE.Color().setHSL(rng(), 0.25 + rng() * 0.25, 0.3 + rng() * 0.25).getHex();
    const bright = () => new THREE.Color().setHSL(rng(), 0.55, 0.45).getHex();
    // shop floor (carpet / tiles)
    const fc = new THREE.Color(FLOOR_TINT[s.type]);
    floorGeos.push(new THREE.PlaneGeometry(W - 0.3, D - 0.3).rotateX(-Math.PI / 2).translate((s.x0 + s.x1) / 2, s.y + 0.012, (s.front + s.back) / 2));
    floorGeos[floorGeos.length - 1].setAttribute('color', new THREE.BufferAttribute(new Float32Array([fc.r, fc.g, fc.b, fc.r, fc.g, fc.b, fc.r, fc.g, fc.b, fc.r, fc.g, fc.b]), 3));

    const T = s.type;
    if (T === 'clothing') {
      for (const v of [4, 7, 10]) {
        put('box', 4.5, 0.05, 0.05, 6, 1.5, v, 0x777777);
        put('box', 0.05, 1.5, 0.05, 3.8, 0.75, v, 0x777777); put('box', 0.05, 1.5, 0.05, 8.2, 0.75, v, 0x777777);
        for (let i = 0; i < 12; i++) if (rng() > 0.25) put('box', 0.42, 0.75 + rng() * 0.3, 0.06, 4 + i * 0.36, 1.05, v, muted(), Math.PI / 2 + (rng() - 0.5) * 0.3);
      }
      for (let i = 0; i < 8; i++) put('box', 0.6, 0.04, 0.5, 1 + rng() * 10, 0.02, 1 + rng() * 10, muted(), rng() * 6);
      for (const u of [2.5, 9.5]) {
        const down = rng() < 0.5;
        put('cyl', 0.4, 1.2, 0.3, u, down ? 0.2 : 0.9, down ? 3 : 1.5, 0xd8cfc0, 0, down ? Math.PI / 2 : 0);
        put('ball', 0.28, 0.32, 0.28, down ? u : u, down ? 0.2 : 1.7, down ? 3.8 : 1.5, 0xd8cfc0);
        if (!down) put('cyl', 0.4, 0.05, 0.4, u, 0.03, 1.5, 0x333333);
      }
      put('box', 3, 1, 0.8, 9, 0.5, 11, 0x5a4636);
    } else if (T === 'toys') {
      for (const u of [0.6, 11.4]) {
        put('box', 0.7, 2.4, 10, u, 1.2, 6, 0x6a5a48);
        for (let l = 0; l < 4; l++) for (let i = 0; i < 12; i++) if (rng() > 0.2) put('box', 0.4, 0.3 + rng() * 0.2, 0.5, u + (u < 6 ? 0.2 : -0.2), 0.3 + l * 0.6, 1.5 + i * 0.75, bright(), rng() * 0.4);
      }
      // a giant teddy bear by the window, slumped over
      put('ball', 1.6, 1.7, 1.4, 6, 0.85, 3, 0x7a5a3a); put('ball', 1.1, 1.0, 1.0, 6.2, 2.0, 3.1, 0x7a5a3a);
      put('ball', 0.4, 0.4, 0.3, 5.8, 2.5, 3.1, 0x6a4a2a); put('ball', 0.4, 0.4, 0.3, 6.7, 2.4, 3.1, 0x6a4a2a);
      put('ball', 0.5, 0.5, 1.0, 5.1, 0.9, 2.5, 0x7a5a3a, 0, 0.5); put('ball', 0.5, 0.5, 1.0, 7.0, 0.9, 2.5, 0x7a5a3a, 0, 0.5);
      for (let i = 0; i < 25; i++) put(rng() < 0.5 ? 'ball' : 'box', 0.25, 0.25, 0.25, 1.5 + rng() * 9, 0.12, 1 + rng() * 10, bright(), rng() * 6);
    } else if (T === 'books') {
      for (const v of [3.5, 6, 8.5, 11]) {
        put('box', 9, 2.2, 0.5, 6, 1.1, v, 0x4e3a2a);
        for (let l = 0; l < 3; l++) for (let i = 0; i < 70; i++) {
          if (rng() < 0.15) continue;
          put('box', 0.07 + rng() * 0.05, 0.28 + rng() * 0.12, 0.22, 1.7 + i * 0.124, 0.35 + l * 0.65, v - 0.3, muted(), 0, 0, rng() < 0.08 ? 0.4 : 0);
        }
      }
      for (let i = 0; i < 40; i++) put('box', 0.25, 0.05, 0.32, 1 + rng() * 10, 0.03, 1 + rng() * 11, muted(), rng() * 6);
    } else if (T === 'electronics') {
      for (const [u, v] of [[3, 4], [9, 4], [3, 8], [9, 8]]) {
        put('box', 3, 1, 1, u, 0.5, v, 0x2e2e30);
        for (let i = 0; i < 3; i++) if (rng() > 0.2) { put('box', 0.8, 0.55, 0.1, u - 1 + i, 1.3, v, 0x111214); put('box', 0.2, 0.05, 0.2, u - 1 + i, 1.02, v, 0x111214); }
      }
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) if (rng() > 0.2) put('box', 1.4, 0.85, 0.12, 1.6 + c * 1.75, 1.2 + r * 1.05, 11.7, 0x151618);
      for (let i = 0; i < 12; i++) put('box', 0.6, 0.4, 0.5, 1 + rng() * 10, 0.2, 9.5 + rng() * 2, 0xa89a7c, rng() * 6);
    } else if (T === 'candy') {
      for (let i = 0; i < 8; i++) {
        const u = 2 + (i % 4) * 2.7, v = 4 + Math.floor(i / 4) * 3;
        put('box', 1.2, 0.8, 1.2, u, 0.4, v, 0xc8b8a0);
        const c = bright();
        for (let k = 0; k < 14; k++) put('ball', 0.18, 0.18, 0.18, u - 0.45 + rng() * 0.9, 0.85 + rng() * 0.1, v - 0.45 + rng() * 0.9, c);
      }
      for (let k = 0; k < 60; k++) put('ball', 0.15, 0.15, 0.15, 1 + rng() * 10, 0.08, 1 + rng() * 10, bright());
      put('cyl', 0.1, 3, 0.1, 10.5, 1.5, 1.2, 0xe8e0d0); put('cyl', 1.4, 0.15, 1.4, 10.5, 3.2, 1.2, 0xd85a8a, 0, Math.PI / 2);
      put('box', 4, 1, 0.8, 6, 0.5, 11, 0xd8a0b8);
    } else if (T === 'shoes') {
      for (const u of [0.5, 11.5]) for (let l = 0; l < 5; l++) {
        put('box', 0.5, 0.05, 10, u, 0.4 + l * 0.5, 6, 0x8a7a66);
        for (let i = 0; i < 14; i++) if (rng() > 0.3) put('box', 0.28, 0.14, 0.12, u, 0.5 + l * 0.5, 1.6 + i * 0.65, muted(), Math.PI / 2);
      }
      put('box', 3, 0.45, 0.6, 6, 0.22, 5, 0x5a4a3a); put('box', 3, 0.45, 0.6, 6, 0.22, 8, 0x5a4a3a);
      for (let i = 0; i < 20; i++) put('box', 0.36, 0.14, 0.22, 4 + rng() * 4, 0.07 + Math.floor(rng() * 3) * 0.14, 10.5 + rng(), 0xb8a888, rng() * 0.3);
    } else if (T === 'music') {
      for (let b = 0; b < 6; b++) {
        const u = 2.5 + (b % 3) * 3.5, v = 4 + Math.floor(b / 3) * 3.5;
        put('box', 1.8, 0.8, 0.7, u, 0.4, v, 0x3a2a22);
        for (let i = 0; i < 18; i++) if (rng() > 0.2) put('box', 0.31, 0.31, 0.01, u - 0.8 + i * 0.09, 0.95, v, muted(), Math.PI / 2, 0, (rng() - 0.5) * 0.3);
      }
      for (let i = 0; i < 5; i++) {
        put('ball', 0.45, 0.6, 0.12, 2 + i * 2, 1.6, 11.8, bright());
        put('box', 0.08, 0.9, 0.05, 2 + i * 2, 2.3, 11.8, 0x2a1e14);
      }
      put('cyl', 0.8, 0.6, 0.8, 9.5, 0.4, 9.5, 0x8a2a24); put('cyl', 0.5, 0.4, 0.5, 8.7, 0.7, 9.0, 0x8a2a24);
      for (let i = 0; i < 20; i++) put('box', 0.31, 0.01, 0.31, 1 + rng() * 10, 0.01, 1 + rng() * 10, muted(), rng() * 6);
    } else if (T === 'arcade') {
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
        if (rng() < 0.12) { put('box', 0.8, 1.8, 0.8, 1.8 + c * 2.1, 0.4, 4 + r * 3, bright(), 0, Math.PI / 2); continue; } // knocked over
        const u = 1.8 + c * 2.1, v = 4 + r * 3;
        put('box', 0.8, 1.8, 0.8, u, 0.9, v, bright());
        put('box', 0.65, 0.5, 0.05, u, 1.35, v - 0.41, 0x0e1012, 0, -0.2);
        put('box', 0.8, 0.3, 0.85, u, 1.95, v, 0x222222);
      }
      put('box', 1.4, 2.2, 1.4, 10, 1.1, 1.5, 0x9a3a8a); // claw machine
      for (let k = 0; k < 12; k++) put('ball', 0.25, 0.25, 0.25, 9.6 + rng() * 0.8, 1.2 + rng() * 0.4, 1.2 + rng() * 0.6, bright());
    } else if (T === 'sports') {
      for (let i = 0; i < 30; i++) {
        const k = rng(), [c, r] = k < 0.3 ? [0xc8662a, 0.24] : k < 0.6 ? [0xe8e8e0, 0.22] : k < 0.8 ? [0x8a5a2a, 0.18] : [0xd8d84a, 0.07];
        put('ball', r * 2, r * 2, r * 2, 1 + rng() * 10, r, 1 + rng() * 10, c);
      }
      for (const v of [5, 9]) { put('box', 6, 1.6, 0.5, 6, 0.8, v, 0x4a4a4a); for (let i = 0; i < 10; i++) put('box', 0.4, 0.6, 0.1, 3.3 + i * 0.6, 1.2, v - 0.3, muted()); }
      put('cyl', 0.4, 1.2, 0.3, 2, 0.9, 1.5, 0xd8cfc0); put('ball', 0.28, 0.32, 0.28, 2, 1.7, 1.5, 0xd8cfc0); put('box', 0.5, 0.6, 0.32, 2, 1.1, 1.5, 0x2a5a9a);
    } else if (T === 'pharmacy') {
      for (const v of [3.5, 6.5, 9.5]) {
        put('box', 8, 1.8, 0.6, 6, 0.9, v, 0xd0ccc4);
        for (const side of [-0.33, 0.33]) for (let l = 0; l < 3; l++) for (let i = 0; i < 20; i++) if (rng() > 0.3) put('box', 0.2, 0.25, 0.12, 2.3 + i * 0.38, 0.3 + l * 0.6, v + side, rc([0xe8e8e8, 0x3a6aa8, 0xb83a3a, 0x4a9a6a]));
      }
      put('box', 4, 1.1, 0.8, 6, 0.55, 11.3, 0xd0ccc4);
      for (let i = 0; i < 30; i++) put('box', 0.2, 0.12, 0.25, 1 + rng() * 10, 0.06, 1 + rng() * 10, rc([0xe8e8e8, 0x3a6aa8, 0xb83a3a]), rng() * 6);
    } else if (T === 'food') {
      put('box', 10, 1.1, 0.8, 6, 0.55, 10.5, 0xb8402e);
      put('box', 10, 0.06, 1.0, 6, 1.13, 10.4, 0xd8cfc0);
      for (let i = 0; i < 8; i++) {
        const down = rng() < 0.25;
        put('cyl', 0.4, 0.08, 0.4, 1.8 + i * 1.2, down ? 0.2 : 0.75, 9.4, 0xb8402e, 0, down ? 1.4 : 0);
        if (!down) put('cyl', 0.06, 0.72, 0.06, 1.8 + i * 1.2, 0.36, 9.4, 0x999999);
      }
      for (const [u, v] of [[3, 3], [6, 3], [9, 3], [3, 6], [9, 6]]) {
        put('cyl', 1.1, 0.06, 1.1, u, 0.75, v, 0xd8cfc0); put('cyl', 0.1, 0.72, 0.1, u, 0.36, v, 0x999999);
        for (const [du, dv] of [[-0.8, 0], [0.8, 0]]) put('box', 0.45, 0.06, 0.45, u + du, 0.45, v + dv, 0x8a3a2a, rng() * 0.6, rng() < 0.3 ? 1.4 : 0);
      }
      put('box', 6, 1.6, 0.06, 6, 3.2, 11.9, 0x1a1a1a);
      for (let i = 0; i < 15; i++) put('box', 0.4, 0.03, 0.3, 1 + rng() * 10, 0.02, 1 + rng() * 8, 0x8a6a3a, rng() * 6);
    } else if (T === 'pets') {
      for (let i = 0; i < 6; i++) {
        const u = 1.5 + (i % 3) * 4.5, v = i < 3 ? 11.3 : 7;
        put('box', 2.4, 0.9, 0.9, u, 0.45, v, 0x3a3a3a);
        put('box', 2.3, 1.0, 0.8, u, 1.4, v, 0x2f4a32); // murky old tanks
      }
      for (let i = 0; i < 8; i++) put('box', 0.9, 0.9, 0.9, 1.5 + rng() * 9, 0.45, 2 + rng() * 3, 0x7a7a72, rng() * 0.5);
      for (let i = 0; i < 10; i++) put('box', 0.5, 0.7, 0.25, 1 + rng() * 10, 0.35, 1 + rng() * 10, rc([0xb8903a, 0x4a7a3a]), rng() * 6, 0, rng() < 0.4 ? 1.5 : 0);
    } else if (T === 'jewelry') {
      for (const [u, v, ry] of [[3, 5, 0], [9, 5, 0], [6, 9, 0], [1.2, 8, Math.PI / 2], [10.8, 8, Math.PI / 2]]) {
        put('box', 2.4, 0.9, 0.7, u, 0.45, v, 0x1e1a22, ry);
        put('box', 2.4, 0.3, 0.7, u, 1.05, v, 0x9ab0b0, ry);
        for (let k = 0; k < 5; k++) put('ball', 0.06, 0.06, 0.06, u - 0.8 + k * 0.4, 0.93, v, rc([0xd8b85a, 0xc8c8d8, 0xa83a5a]));
      }
      put('box', 1, 2, 0.05, 6, 1.4, 11.9, 0xa8b0b4);
    } else if (T === 'furniture') {
      for (const [u, v] of [[3, 4], [9, 4], [3, 8.5], [9, 8.5]]) {
        const sofa = rng() < 0.5;
        if (sofa) { put('box', 2.6, 0.5, 1, u, 0.3, v, muted()); put('box', 2.6, 0.6, 0.25, u, 0.75, v + 0.4, muted()); }
        else { put('box', 2, 0.4, 2.4, u, 0.3, v, 0xd8d0c0); put('box', 2, 0.9, 0.15, u, 0.6, v + 1.2, 0x5a4636); }
      }
      for (let i = 0; i < 4; i++) { put('cyl', 0.06, 1.6, 0.06, 1 + i * 3.3, 0.8, 11, 0x333333); put('cyl', 0.5, 0.4, 0.5, 1 + i * 3.3, 1.7, 11, 0xd8c8a0); }
    } else {
      // empty shop: a ladder, a paint bucket, papers
      put('box', 0.5, 2.2, 0.08, 6, 1.0, 5, 0x8a7a5a, 0, 0.25); put('cyl', 0.3, 0.35, 0.3, 7, 0.18, 6, 0xd8d0c0);
      for (let i = 0; i < 12; i++) put('box', 0.25, 0.01, 0.32, 1 + rng() * 10, 0.01, 1 + rng() * 10, 0xe0dccf, rng() * 6);
    }

    // ----- store front -----
    const fy0 = s.y, fy1 = s.y + (s.floor === 1 ? 4.8 : 5.3);
    const cxw = (s.x0 + s.x1) / 2, fz = s.front + s.dir * 0.35;
    const innerW = W - 1;
    if (s.state === 'glass') {
      // glass on both sides of a doorway in the middle (one pane often smashed)
      for (const side of [-1, 1]) {
        if (rng() < 0.3) continue;
        const pw = (innerW - 3) / 2;
        frontGlass.push(new THREE.BoxGeometry(pw, fy1 - fy0, 0.04).translate(cxw + side * (1.5 + pw / 2), (fy0 + fy1) / 2, fz));
      }
      frontMetal.push(new THREE.BoxGeometry(0.1, fy1 - fy0, 0.1).translate(cxw - 1.5, (fy0 + fy1) / 2, fz));
      frontMetal.push(new THREE.BoxGeometry(0.1, fy1 - fy0, 0.1).translate(cxw + 1.5, (fy0 + fy1) / 2, fz));
      frontMetal.push(new THREE.BoxGeometry(3, 0.1, 0.1).translate(cxw, s.y + 3, fz));
    } else if (s.state === 'half' || s.state === 'closed') {
      const bottom = s.state === 'half' ? s.y + 2.6 + rng() * 0.8 : s.y;
      frontGate.push(new THREE.BoxGeometry(innerW, fy1 - bottom, 0.05).translate(cxw, (bottom + fy1) / 2, fz));
      frontMetal.push(new THREE.BoxGeometry(innerW, 0.08, 0.1).translate(cxw, bottom, fz));
    }
    // broken glass on the floor in front of open shops
    if (s.state === 'open') for (let k = 0; k < 20; k++) put('box', 0.1 + rng() * 0.2, 0.01, 0.1 + rng() * 0.2, 1 + rng() * 10, 0.01, -0.5 + rng() * 1.5, 0x9ab0ac, rng() * 6);

    // ----- sign above the shop (some letters fallen off, some signs hanging crooked) -----
    const color = rc(SIGN_COLORS);
    const tex = canvasTex(512, 96, (c, w, h) => {
      c.fillStyle = '#1d1b19'; c.fillRect(0, 0, w, h);
      c.font = `bold ${s.name.length > 14 ? 40 : 52}px Arial, sans-serif`;
      c.textBaseline = 'middle';
      const total = c.measureText(s.name).width;
      let x = (w - total) / 2;
      for (const ch of s.name) {
        const cw = c.measureText(ch).width;
        if (ch !== ' ' && rng() > 0.1) { c.fillStyle = color; c.globalAlpha = 0.55 + rng() * 0.45; c.fillText(ch, x, h / 2 + 2); }
        x += cw;
      }
      c.globalAlpha = 1;
    }, true);
    const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0 });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.5), signMat);
    const signY = s.floor === 1 ? s.y + 5.65 : s.y + 6.15;
    sign.position.set(cxw, signY, s.front - s.dir * 0.27);
    sign.rotation.y = s.dir > 0 ? Math.PI : 0;
    if (rng() < 0.15) sign.rotation.z = (rng() - 0.5) * 0.5;
    group.add(sign);
    signs.push(signMat);

    // ----- where you can walk -----
    const yr = { y0: s.y - 2, y1: s.y + 3 };
    const inner = { x0: s.x0 + 0.15, x1: s.x1 - 0.15 };
    const zIn = (v) => s.front + s.dir * v;
    const zr = (a, b) => ({ z0: Math.min(zIn(a), zIn(b)), z1: Math.max(zIn(a), zIn(b)) });
    if (s.state === 'closed') {
      things.push({ x: cxw, z: s.front - s.dir * 0.6, y: s.y, msg: `${s.name}: the metal shutter is rusted shut.` });
    } else if (s.state === 'glass') {
      rects.push({ ...inner, ...zr(0.5, D - 0.15), ...yr });
      rects.push({ x0: cxw - 1.5, x1: cxw + 1.5, ...zr(-1, 1.2), ...yr });
    } else {
      rects.push({ ...inner, ...zr(-1, D - 0.15), ...yr });
    }
  }

  // ----- build the shared meshes -----
  const mk = (geo, kind) => {
    const list = items[kind];
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.75 }), list.length);
    list.forEach(([m, c], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); });
    return shadowy(mesh);
  };
  group.add(mk(new THREE.BoxGeometry(1, 1, 1), 'box'), mk(new THREE.SphereGeometry(0.5, 12, 8), 'ball'), mk(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), 'cyl'));
  group.add(new THREE.Mesh(mergeGeometries(floorGeos), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 })));
  if (frontGlass.length) group.add(new THREE.Mesh(mergeGeometries(frontGlass), new THREE.MeshStandardMaterial({ color: 0xa8b8b4, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.25, depthWrite: false })));
  if (frontMetal.length) group.add(shadowy(new THREE.Mesh(mergeGeometries(frontMetal), new THREE.MeshStandardMaterial({ color: 0x55585a, metalness: 0.8, roughness: 0.5 }))));
  if (frontGate.length) {
    const slats = canvasTex(64, 64, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#fff';
      for (let y = 0; y < h; y += 8) c.fillRect(0, y, w, 5);
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 3, h);
    });
    slats.wrapS = slats.wrapT = THREE.RepeatWrapping;
    slats.repeat.set(8, 3);
    const gate = new THREE.Mesh(mergeGeometries(frontGate), new THREE.MeshStandardMaterial({ color: 0x6a6660, metalness: 0.7, roughness: 0.6, alphaMap: slats, alphaTest: 0.5, side: THREE.DoubleSide }));
    group.add(shadowy(gate));
  }

  // one sign still flickers on, after all these years
  const flicker = signs[Math.floor(rng() * signs.length)];
  const update = (t) => {
    const on = Math.sin(t * 13) + Math.sin(t * 7.3) + Math.sin(t * 2.1) > 0.9;
    flicker.emissiveIntensity = on ? 0.9 : 0.05;
  };
  return {
    tint: (row, floor, slot) => { const s = byKey.get(`${row}${floor}${slot}`); return s ? s.tint : null; },
    rects, things, update,
  };
}
// store-front pieces collected while building (merged at the end)
const frontGlass = [], frontMetal = [], frontGate = [], signs = [];
