import * as THREE from 'three';
import './recorder.js';

// ---------- Renderer, scene, camera ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const skyColor = new THREE.Color(0x0a0e18);
scene.background = skyColor;
scene.fog = new THREE.FogExp2(0x0b0f1a, 0.018);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 3, 32);

// ---------- Helpers: textures drawn in code ----------
function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

// Old stone brick wall with dirt and moss
function stoneTexture() {
  const [c, g] = makeCanvas(512);
  g.fillStyle = '#3b3833';
  g.fillRect(0, 0, 512, 512);
  const bw = 64, bh = 32;
  for (let row = 0; row < 512 / bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col < 512 / bw + 1; col++) {
      const x = col * bw + off, y = row * bh;
      const shade = 45 + Math.random() * 30;
      g.fillStyle = `rgb(${shade + 8},${shade + 4},${shade})`;
      g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
    }
  }
  // grime streaks running down
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 512;
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, 'rgba(10,10,8,0)');
    grad.addColorStop(Math.random(), 'rgba(10,10,8,0.35)');
    grad.addColorStop(1, 'rgba(10,10,8,0)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 2 + Math.random() * 10, 512);
  }
  // moss spots
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(${40 + Math.random() * 20},${60 + Math.random() * 25},30,${Math.random() * 0.3})`;
    g.beginPath();
    g.arc(Math.random() * 512, Math.random() * 512, Math.random() * 6, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Roof shingles
function roofTexture() {
  const [c, g] = makeCanvas(256);
  g.fillStyle = '#1c1d22';
  g.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 16; col++) {
      const s = 22 + Math.random() * 16;
      g.fillStyle = `rgb(${s},${s},${s + 5})`;
      g.fillRect(col * 16 + (row % 2) * 8, row * 16, 15, 14);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Soft round glow (for the moon and lit windows)
function glowTexture() {
  const [c, g] = makeCanvas(128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const stoneTex = stoneTexture();
const roofTex = roofTexture();
const glowTex = glowTexture();

// ---------- Lights ----------
const ambient = new THREE.HemisphereLight(0x5a6b9a, 0x0b0a08, 0.35);
scene.add(ambient);

const moonLight = new THREE.DirectionalLight(0x9fb4ff, 0.9);
moonLight.position.set(-30, 40, -60);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(2048, 2048);
Object.assign(moonLight.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 200 });
moonLight.shadow.bias = -0.0005;
scene.add(moonLight);

// Lightning light (normally off)
const lightningLight = new THREE.DirectionalLight(0xdfe6ff, 0);
lightningLight.position.set(20, 60, 10);
scene.add(lightningLight);

// ---------- Sky: moon, stars, clouds ----------
const moon = new THREE.Mesh(
  new THREE.SphereGeometry(5, 32, 32),
  new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false })
);
moon.position.set(-45, 55, -170);
scene.add(moon);
const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x8fa3ff, transparent: true, opacity: 0.6, fog: false, depthWrite: false }));
moonGlow.scale.set(60, 60, 1);
moonGlow.position.copy(moon.position);
scene.add(moonGlow);

// Drifting dark clouds that pass over the moon
const clouds = [];
for (let i = 0; i < 14; i++) {
  const cl = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x141824, transparent: true, opacity: 0.85, fog: false, depthWrite: false }));
  const s = 40 + Math.random() * 50;
  cl.scale.set(s * 1.8, s * 0.7, 1);
  cl.position.set(-150 + Math.random() * 300, 40 + Math.random() * 35, -150);
  cl.userData.speed = 1 + Math.random() * 2;
  scene.add(cl);
  clouds.push(cl);
}

// ---------- Ground with a hill under the mansion ----------
const groundGeo = new THREE.PlaneGeometry(300, 300, 150, 150);
groundGeo.rotateX(-Math.PI / 2);
const gp = groundGeo.attributes.position;
for (let i = 0; i < gp.count; i++) {
  const x = gp.getX(i), z = gp.getZ(i);
  const hill = 6 * Math.exp(-((x * x) / 1800 + ((z + 40) ** 2) / 900));
  const bumps = Math.sin(x * 0.3) * Math.cos(z * 0.25) * 0.3 + Math.random() * 0.15;
  gp.setY(i, hill + bumps);
}
groundGeo.computeVertexNormals();
const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0x1d2318, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

function groundHeight(x, z) {
  return 6 * Math.exp(-((x * x) / 1800 + ((z + 40) ** 2) / 900));
}

// ---------- The mansion ----------
const mansion = new THREE.Group();
mansion.position.set(0, groundHeight(0, -40) - 0.3, -40);
scene.add(mansion);

const wallMat = (rx, ry) => {
  const t = stoneTex.clone();
  t.needsUpdate = true;
  t.repeat.set(rx, ry);
  return new THREE.MeshStandardMaterial({ map: t, bumpMap: t, bumpScale: 0.6, roughness: 0.95, color: 0x8c8678 });
};
const roofMat = (r) => {
  const t = roofTex.clone();
  t.needsUpdate = true;
  t.repeat.set(r, r);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0.1 });
};
const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 0.9 });
const darkGlass = new THREE.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.15, metalness: 0.6 });
const brokenGlass = new THREE.MeshStandardMaterial({ color: 0x020203, roughness: 1 });
const boardMat = new THREE.MeshStandardMaterial({ color: 0x3a2c1e, roughness: 1 });

function addBox(w, h, d, x, y, z, mat, parent = mansion) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Steep gable roof along the X axis
function addGableRoof(w, d, h, x, y, z) {
  const shape = new THREE.Shape();
  shape.moveTo(-d / 2 - 0.6, 0);
  shape.lineTo(0, h);
  shape.lineTo(d / 2 + 0.6, 0);
  shape.lineTo(-d / 2 - 0.6, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: w + 1, bevelEnabled: false });
  geo.translate(0, 0, -(w + 1) / 2);
  geo.rotateY(Math.PI / 2);
  const m = new THREE.Mesh(geo, roofMat(w / 6));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  mansion.add(m);
}

// Pointy tower roof
function addSpire(r, h, x, y, z) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), roofMat(2));
  m.position.set(x, y + h / 2, z);
  m.castShadow = true;
  mansion.add(m);
  addBox(0.15, 2.5, 0.15, x, y + h + 1, z, trimMat); // iron spike on top
}

// Windows: most dark, a few lit with flickering candle light, some broken or boarded up
const litWindows = [];
function addWindow(x, y, z, w = 1.4, h = 2.6, facing = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = facing;
  mansion.add(g);
  // frame + sill
  addBox(w + 0.4, h + 0.4, 0.3, 0, 0, 0, trimMat, g);
  addBox(w + 0.8, 0.25, 0.6, 0, -h / 2 - 0.25, 0.15, trimMat, g);
  // pointed arch top
  const arch = new THREE.Mesh(new THREE.ConeGeometry(w / 2 + 0.3, 0.9, 4), trimMat);
  arch.rotation.y = Math.PI / 4;
  arch.scale.z = 0.25;
  arch.position.set(0, h / 2 + 0.55, 0);
  g.add(arch);

  const roll = Math.random();
  let pane;
  if (roll < 0.12) {
    const mat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xff9a3c, emissiveIntensity: 1.6 });
    pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a30, transparent: true, opacity: 0.35, depthWrite: false }));
    glow.scale.set(w * 4, h * 2.5, 1);
    glow.position.z = 0.4;
    g.add(glow);
    litWindows.push({ mat, glow, seed: Math.random() * 100 });
  } else if (roll < 0.3) {
    pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), brokenGlass);
    // boards nailed across
    for (let i = 0; i < 2; i++) {
      const b = addBox(w + 0.5, 0.25, 0.08, 0, (i - 0.5) * h * 0.5, 0.25, boardMat, g);
      b.rotation.z = (Math.random() - 0.5) * 0.6;
    }
  } else {
    pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), darkGlass);
  }
  pane.position.z = 0.16;
  g.add(pane);
  // window bars
  addBox(0.08, h, 0.05, 0, 0, 0.2, trimMat, g);
  addBox(w, 0.08, 0.05, 0, h * 0.15, 0.2, trimMat, g);
}

// Main building
addBox(26, 13, 12, 0, 6.5, 0, wallMat(6, 3));
addGableRoof(26, 12, 7, 0, 13, 0);
// Floor ledges
addBox(26.6, 0.4, 12.6, 0, 6.5, 0, trimMat);
addBox(26.8, 0.6, 12.8, 0, 13, 0, trimMat);
for (const fx of [-10.5, -7, -3.5, 3.5, 7, 10.5]) {
  addWindow(fx, 3.6, 6.05);
  addWindow(fx, 9.8, 6.05);
}
addWindow(0, 9.8, 6.05);

// Side wings (set back a little)
for (const side of [-1, 1]) {
  const wx = side * 20;
  addBox(14, 10, 10, wx, 5, -2, wallMat(3, 2));
  addGableRoof(14, 10, 5.5, wx, 10, -2);
  addBox(14.6, 0.5, 10.6, wx, 10, -2, trimMat);
  for (const fx of [-4, 0, 4]) {
    addWindow(wx + fx, 3, 3.05, 1.3, 2.4);
    addWindow(wx + fx, 7.6, 3.05, 1.3, 2.2);
  }
  // corner towers
  const tx = side * 28;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.2, 17, 12), wallMat(3, 4));
  tower.position.set(tx, 8.5, 2);
  tower.castShadow = tower.receiveShadow = true;
  mansion.add(tower);
  addBox(6.6, 0.5, 6.6, tx, 17, 2, trimMat).geometry = new THREE.CylinderGeometry(3.5, 3.5, 0.5, 12);
  addSpire(3.8, 9, tx, 17.2, 2);
  addWindow(tx, 6, 5.1, 1, 2.2);
  addWindow(tx, 12, 5.1, 1, 2.2);
  // chimneys
  addBox(1.6, 6, 1.6, side * 8, 17, -2, wallMat(1, 2));
  addBox(2, 0.4, 2, side * 8, 20, -2, trimMat);
}

// Tall center tower over the front door
addBox(7, 24, 7, 0, 12, 5, wallMat(2, 5));
addBox(7.8, 0.6, 7.8, 0, 24, 5, trimMat);
addSpire(5.4, 12, 0, 24.3, 5);
addWindow(0, 17, 8.55, 1.6, 3.4);
// Big round clock window in the tower (cracked and stopped)
const clock = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshStandardMaterial({ color: 0xb8b09a, roughness: 0.6, emissive: 0x2a2416 }));
clock.position.set(0, 21.3, 8.56);
mansion.add(clock);
const clockRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.15, 8, 32), trimMat);
clockRing.position.copy(clock.position);
mansion.add(clockRing);
const hand1 = addBox(0.1, 1.1, 0.05, 0, 21.3 + 0.45, 8.6, trimMat);
hand1.rotation.z = 0.4;
const hand2 = addBox(0.08, 0.8, 0.05, 0.3, 21.3 - 0.2, 8.6, trimMat);
hand2.rotation.z = 2.2;

// Front porch: columns, steps, giant door
for (const cx of [-3, 3]) {
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 6, 12), new THREE.MeshStandardMaterial({ color: 0x5e5a50, roughness: 0.9 }));
  col.position.set(cx, 3, 11);
  col.castShadow = true;
  mansion.add(col);
}
addBox(8, 0.6, 4, 0, 6.2, 10.5, trimMat);
for (let i = 0; i < 4; i++) addBox(8 - i * 0.6, 0.35, 1.2, 0, 0.17 + i * 0.35, 13 - i * 0.8, new THREE.MeshStandardMaterial({ color: 0x4a473f, roughness: 1 }));
const doorMat = new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: 0.8 });
addBox(3.4, 5, 0.3, 0, 3, 8.6, doorMat);
const doorArch = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.3, 24, 1, false, 0, Math.PI), doorMat);
doorArch.rotation.x = Math.PI / 2;
doorArch.rotation.z = Math.PI / 2;
doorArch.rotation.y = Math.PI / 2;
doorArch.position.set(0, 5.5, 8.6);
mansion.add(doorArch);
// A dim light glowing under the door
const doorLight = new THREE.PointLight(0xff8a3a, 3, 10, 2);
doorLight.position.set(0, 1, 10);
mansion.add(doorLight);

// A lit room high in the left tower, casting real light
const towerLight = new THREE.PointLight(0xffa050, 8, 18, 2);
towerLight.position.set(-28, 12, 6);
mansion.add(towerLight);

// Vines crawling up the walls
const vineMat = new THREE.MeshStandardMaterial({ color: 0x1a2a14, roughness: 1 });
for (let v = 0; v < 14; v++) {
  const startX = -24 + Math.random() * 48;
  const pts = [];
  let x = startX, y = 0;
  const z = startX > -13 && startX < 13 ? 6.15 : 3.15;
  for (let i = 0; i < 8; i++) {
    pts.push(new THREE.Vector3(x, y, z));
    x += (Math.random() - 0.5) * 2.5;
    y += 1 + Math.random() * 1.3;
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const vine = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.12, 5), vineMat);
  vine.castShadow = true;
  mansion.add(vine);
  // little leaf clumps
  for (let i = 0; i < 12; i++) {
    const p = curve.getPoint(Math.random());
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3 + Math.random() * 0.3, 0), vineMat);
    leaf.position.copy(p);
    leaf.position.z += 0.15;
    leaf.scale.z = 0.4;
    mansion.add(leaf);
  }
}

// ---------- Dead trees ----------
const barkMat = new THREE.MeshStandardMaterial({ color: 0x15120f, roughness: 1 });
function branch(parent, len, radius, depth) {
  const geo = new THREE.CylinderGeometry(radius * 0.6, radius, len, 5);
  geo.translate(0, len / 2, 0);
  const m = new THREE.Mesh(geo, barkMat);
  m.castShadow = true;
  parent.add(m);
  if (depth <= 0) return;
  const n = 2 + Math.floor(Math.random() * 2);
  for (let i = 0; i < n; i++) {
    const pivot = new THREE.Group();
    pivot.position.y = len * (0.6 + Math.random() * 0.4);
    pivot.rotation.z = (Math.random() - 0.5) * 1.6;
    pivot.rotation.y = Math.random() * Math.PI * 2;
    m.add(pivot);
    branch(pivot, len * (0.55 + Math.random() * 0.2), radius * 0.6, depth - 1);
  }
}
const trees = [[-14, 14], [16, 10], [-24, -5], [30, 18], [-34, 22], [9, 22], [40, -10], [-42, 0]];
for (const [x, z] of trees) {
  const t = new THREE.Group();
  t.position.set(x, groundHeight(x, z) - 0.2, z);
  t.rotation.z = (Math.random() - 0.5) * 0.2;
  scene.add(t);
  branch(t, 4 + Math.random() * 2.5, 0.35 + Math.random() * 0.15, 4);
}

// ---------- Iron fence and gate ----------
const ironMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5, metalness: 0.8 });
for (let x = -40; x <= 40; x += 0.9) {
  if (Math.abs(x) < 2.5) continue; // gate gap
  const z = 6;
  const h = groundHeight(x, z);
  if (Math.random() < 0.08) continue; // missing bars
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), ironMat);
  bar.position.set(x, h + 1.3, z);
  bar.rotation.z = (Math.random() - 0.5) * 0.12;
  bar.castShadow = true;
  scene.add(bar);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 4), ironMat);
  tip.position.set(x, h + 2.7, z);
  scene.add(tip);
}
for (const y of [0.4, 2.2]) {
  for (const s of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(37.5, 0.08, 0.08), ironMat);
    rail.position.set(s * 21.25, groundHeight(s * 20, 6) + y, 6);
    scene.add(rail);
  }
}
// Gate posts and one gate hanging open
for (const s of [-1, 1]) {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4, 0.8), wallMat(0.5, 1));
  post.position.set(s * 2.8, groundHeight(0, 6) + 2, 6);
  post.castShadow = true;
  scene.add(post);
}
const gate = new THREE.Group();
gate.position.set(2.4, groundHeight(0, 6), 6);
gate.rotation.y = -1.2;
scene.add(gate);
for (let i = 0; i < 6; i++) {
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 5), ironMat);
  b.position.set(-0.3 - i * 0.38, 1.5, 0);
  gate.add(b);
}

// Dirt path up to the door
const pathMat = new THREE.MeshStandardMaterial({ color: 0x2a251d, roughness: 1 });
for (let z = 30; z > -26; z -= 1.2) {
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.6 + Math.random() * 0.4, 0.7, 0.2, 6), pathMat);
  stone.position.set((Math.random() - 0.5) * 2, groundHeight(0, z) + 0.15, z);
  stone.receiveShadow = true;
  scene.add(stone);
}

// Gravestones on the side
const graveMat = new THREE.MeshStandardMaterial({ color: 0x4a4943, roughness: 1 });
for (let i = 0; i < 10; i++) {
  const x = 12 + Math.random() * 14, z = 10 + Math.random() * 14;
  const g = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3 + Math.random() * 0.6, 0.25), graveMat);
  g.position.set(x, groundHeight(x, z) + 0.6, z);
  g.rotation.set((Math.random() - 0.5) * 0.3, Math.random() - 0.5, (Math.random() - 0.5) * 0.3);
  g.castShadow = true;
  scene.add(g);
}

// ---------- Rain ----------
const RAIN = 6000;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(RAIN * 6);
const rainSpeed = new Float32Array(RAIN);
function resetDrop(i, randomY) {
  const x = camera.position.x + (Math.random() - 0.5) * 80;
  const z = camera.position.z - Math.random() * 70 + 10;
  const y = randomY ? Math.random() * 40 : 40;
  rainPos.set([x, y, z, x + 0.15, y - 0.9, z], i * 6);
  rainSpeed[i] = 30 + Math.random() * 15;
}
for (let i = 0; i < RAIN; i++) resetDrop(i, true);
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0x8090b0, transparent: true, opacity: 0.35 }));
scene.add(rain);

// Ground mist
const mists = [];
for (let i = 0; i < 25; i++) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x5a6680, transparent: true, opacity: 0.12, depthWrite: false }));
  const s = 15 + Math.random() * 20;
  m.scale.set(s * 2, s * 0.4, 1);
  const x = (Math.random() - 0.5) * 100, z = -30 + Math.random() * 60;
  m.position.set(x, groundHeight(x, z) + 1, z);
  m.userData.speed = 0.3 + Math.random() * 0.6;
  scene.add(m);
  mists.push(m);
}

// ---------- Sound (made in code, no files) ----------
let audio = null;
function startAudio() {
  if (audio) return;
  const ctx = new AudioContext();
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

  // Steady rain: filtered noise
  const rainSrc = ctx.createBufferSource();
  rainSrc.buffer = buf;
  rainSrc.loop = true;
  const rainFilter = ctx.createBiquadFilter();
  rainFilter.type = 'lowpass';
  rainFilter.frequency.value = 1800;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0;
  rainGain.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 3);
  rainSrc.connect(rainFilter).connect(rainGain).connect(ctx.destination);
  rainSrc.start();

  // Low creepy wind hum
  const wind = ctx.createOscillator();
  wind.type = 'sine';
  wind.frequency.value = 55;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.03;
  const wobble = ctx.createOscillator();
  wobble.frequency.value = 0.1;
  const wobbleGain = ctx.createGain();
  wobbleGain.gain.value = 8;
  wobble.connect(wobbleGain).connect(wind.frequency);
  wind.connect(windGain).connect(ctx.destination);
  wind.start();
  wobble.start();

  audio = { ctx, buf, rainGain, rainFilter };
  document.getElementById('sound-hint').style.opacity = 0;
}

function playThunder(strength) {
  if (!audio) return;
  const { ctx, buf } = audio;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 160 + strength * 200;
  const g = ctx.createGain();
  const t = ctx.currentTime;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1.4 * strength, t + 0.15);
  g.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(t, Math.random());
  src.stop(t + 3.6);
}

// ---------- Lightning ----------
const flashEl = document.getElementById('flash');
let nextLightning = 3;
let flashTime = -1;
let flashStrength = 0;
function lightning() {
  flashStrength = 0.6 + Math.random() * 0.4;
  flashTime = 0;
  setTimeout(() => playThunder(flashStrength), 300 + Math.random() * 1500);
}

// ---------- Menu ----------
const popup = document.getElementById('popup');
const popupText = document.getElementById('popup-text');
function showPopup(text) {
  popupText.textContent = text;
  popup.classList.remove('hidden');
}
let titleRunning = true;
function startGame(continueGame = false) {
  if (!titleRunning) return;
  titleRunning = false;
  document.getElementById('title-screen').remove();
  flashEl.remove();
  import('./hall/index.js').then((m) => m.startHall(renderer, audio, { continue: continueGame }));
}
// Is there a saved game? (saved when you light a checkpoint lantern)
let hasSave = false;
try { hasSave = !!localStorage.getItem('grimhollow-save-v1'); } catch { /* storage blocked */ }
const btnContinue = document.getElementById('btn-continue');
btnContinue.disabled = !hasSave;
btnContinue.onclick = () => startGame(true);
document.getElementById('btn-new').onclick = () => {
  if (hasSave && !confirm('Start a new game? Your saved game will be erased.')) return;
  startGame(false);
};
document.getElementById('btn-credits').onclick = () =>
  showPopup('Grimhollow Manor\n\nMade by Sodagaming67\nBuilt with Three.js\nFonts: Cinzel by Natanael Gama');
document.getElementById('popup-close').onclick = () => popup.classList.add('hidden');
window.addEventListener('pointerdown', startAudio);
window.addEventListener('keydown', startAudio);

// Mouse moves the camera a tiny bit
const mouse = { x: 0, y: 0 };
window.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Animation loop ----------
const clockT = new THREE.Timer();
const lookTarget = new THREE.Vector3(0, 10, -40);
function animate() {
  if (!titleRunning) return;
  clockT.update();
  const dt = Math.min(clockT.getDelta(), 0.05);
  const t = clockT.getElapsed();

  // Slow creep toward the house
  const drift = Math.min(t / 90, 1);
  camera.position.x = Math.sin(t * 0.05) * 3 + mouse.x * 1.5;
  camera.position.y = 3 + drift * 1.5 - mouse.y * 0.8;
  camera.position.z = 32 - drift * 10;
  camera.lookAt(lookTarget);

  // Rain falls
  for (let i = 0; i < RAIN; i++) {
    const k = i * 6;
    const d = rainSpeed[i] * dt;
    rainPos[k + 1] -= d;
    rainPos[k + 4] -= d;
    if (rainPos[k + 4] < 0) resetDrop(i, false);
  }
  rainGeo.attributes.position.needsUpdate = true;

  // Clouds and mist drift
  for (const c of clouds) {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 160) c.position.x = -160;
  }
  for (const m of mists) {
    m.position.x += m.userData.speed * dt;
    if (m.position.x > 60) m.position.x = -60;
  }

  // Candle-lit windows flicker
  for (const w of litWindows) {
    const f = 0.75 + Math.sin(t * 7 + w.seed) * 0.1 + Math.sin(t * 13.3 + w.seed * 2) * 0.08 + (Math.random() - 0.5) * 0.1;
    w.mat.emissiveIntensity = 1.6 * f;
    w.glow.material.opacity = 0.35 * f;
  }
  towerLight.intensity = 8 * (0.8 + Math.sin(t * 9) * 0.1 + Math.random() * 0.1);

  // Lightning
  nextLightning -= dt;
  if (nextLightning <= 0) {
    lightning();
    nextLightning = 5 + Math.random() * 10;
  }
  if (flashTime >= 0) {
    flashTime += dt;
    // two quick flashes, then fade
    const a = flashTime < 0.08 ? 1 : flashTime < 0.16 ? 0.2 : flashTime < 0.24 ? 0.8 : Math.max(0, 1 - (flashTime - 0.24) * 2.5);
    const v = a * flashStrength;
    lightningLight.intensity = v * 4;
    ambient.intensity = 0.35 + v * 1.2;
    flashEl.style.opacity = v * 0.35;
    scene.background.setRGB(0.04 + v * 0.3, 0.05 + v * 0.32, 0.09 + v * 0.4);
    if (a <= 0) flashTime = -1;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();
if (new URLSearchParams(location.search).has('play')) startGame(new URLSearchParams(location.search).has('continue'));
// Start downloading the game while the title screen is showing
else setTimeout(() => import('./hall/index.js').then((m) => m.preload()), 800);
