import * as THREE from 'three';

// ---------- Seeded random (same layout every time) ----------
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 2D noise, -1..1
function hash(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
export function fbm(x, y, oct = 4) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += noise(x * f, y * f) * amp; f *= 2; amp *= 0.5; }
  return s;
}

// ---------- Texture loading ----------
const loader = new THREE.TextureLoader();
const cache = {};
const base = import.meta.env.BASE_URL + 'textures/';

let started = null;
export function preloadTextures(names) {
  if (!started) started = loadAll(names);
  return started;
}
async function loadAll(names) {
  const jobs = [];
  for (const n of names) {
    for (const kind of ['diff', 'nor_gl', 'rough']) {
      jobs.push(loader.loadAsync(`${base}${n}/${kind}.jpg`).then((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        if (kind === 'diff') t.colorSpace = THREE.SRGBColorSpace;
        cache[`${n}/${kind}`] = t;
      }));
    }
  }
  await Promise.all(jobs);
}

function tex(name, kind, rx, ry, rot = 0) {
  const t = cache[`${name}/${kind}`].clone();
  t.repeat.set(rx, ry);
  t.rotation = rot;
  t.needsUpdate = true;
  return t;
}

// A realistic material from a downloaded texture set. rx/ry = how many times it repeats.
export function pbr(name, rx = 1, ry = 1, params = {}, rot = 0) {
  const { normalScale = 1, ...rest } = params;
  return new THREE.MeshStandardMaterial({
    map: tex(name, 'diff', rx, ry, rot),
    normalMap: tex(name, 'nor_gl', rx, ry, rot),
    normalScale: new THREE.Vector2(normalScale, normalScale),
    roughnessMap: tex(name, 'rough', rx, ry, rot),
    roughness: 1,
    ...rest,
  });
}

// ---------- Canvas-made masks ----------
export function canvasTex(w, h, draw, srgb = false) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Ragged blob shape (white inside, black outside) for peeled-plaster patches
// Only a few different shapes are made, then reused (much faster loading)
const blobCache = {};
export function blobMask(seed) {
  const key = seed % 5;
  if (blobCache[key]) return blobCache[key];
  const rng = makeRng(key + 1);
  return (blobCache[key] = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    const ox = rng() * 100, oy = rng() * 100;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x / w) * 2 - 1, dy = (y / h) * 2 - 1;
        const d = Math.sqrt(dx * dx + dy * dy);
        const n = fbm(x / 20 + ox, y / 20 + oy, 4);
        const v = d + n * 0.45 < 0.62 ? 255 : 0;
        const i = (y * w + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      }
    }
    g.putImageData(img, 0, 0);
  }));
}

export function leafTexture() {
  return canvasTex(64, 96, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(w / 2, h);
    g.quadraticCurveTo(-4, h * 0.5, w / 2, 2);
    g.quadraticCurveTo(w + 4, h * 0.5, w / 2, h);
    g.fill();
    g.strokeStyle = '#999';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(w / 2, h);
    g.lineTo(w / 2, 6);
    g.stroke();
  }, true);
}

// Soft fade texture for light beams and glows
export function glowTexture() {
  return canvasTex(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.3)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });
}

export function shadowy(mesh, cast = true, receive = true) {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}
