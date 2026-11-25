import * as THREE from 'three';
import { makeShotgun } from './hud.js';
import { glowTexture } from './util.js';

// ---------- Using the shotgun: hold it, click to fire, unlimited shells ----------
const COOLDOWN = 0.75;   // seconds between shots (time to reload)
const PELLETS = 8;
const RANGE = 45;

export function makeShotgunUse(scene, camera, audio) {
  // the gun in your hands (drawn on top so it never pokes into walls)
  const held = makeShotgun();
  held.traverse((o) => {
    if (o.isLight) o.visible = false;
    if (o.isMesh) {
      o.castShadow = false;
      o.renderOrder = 999;
      o.material = o.material.clone();
      o.material.depthTest = false;
      o.material.depthWrite = false;
    }
  });
  held.rotation.y = -Math.PI / 2;   // barrels point forward
  const holder = new THREE.Group();
  holder.position.set(0.24, -0.24, -0.42);
  holder.add(held);
  holder.visible = false;
  camera.add(holder);

  // muzzle flash: a quick glow and a burst of light
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc070, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
  flash.renderOrder = 1000;
  flash.scale.set(0.5, 0.5, 1);
  flash.position.set(0, 0.04, -0.62);
  flash.visible = false;
  holder.add(flash);
  const flashLight = new THREE.PointLight(0xffb060, 0, 14, 1.6);
  flashLight.position.set(0, 0.05, -0.8);
  holder.add(flashLight);

  // marks where pellets hit, and puffs of dust (reused in a ring)
  const markMat = new THREE.MeshBasicMaterial({ color: 0x14110e, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const markGeo = new THREE.CircleGeometry(0.035, 8);
  const marks = [];
  for (let i = 0; i < 120; i++) { const m = new THREE.Mesh(markGeo, markMat); m.visible = false; scene.add(m); marks.push(m); }
  let markNext = 0;
  const puffTex = glowTexture();
  const puffs = [];
  for (let i = 0; i < 40; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xc8c0b0, transparent: true, depthWrite: false }));
    s.visible = false; scene.add(s); puffs.push({ s, t: 0 });
  }
  let puffNext = 0;

  // what pellets can hit: solid meshes (not the thousands of tiny rubble pieces)
  let targets = null;
  const collectTargets = () => {
    targets = [];
    scene.traverse((o) => {
      if (o.isMesh && !o.isInstancedMesh && o.visible && !o.material.transparent && o.parent !== holder && !held.children.includes(o)) targets.push(o);
    });
  };
  const ray = new THREE.Raycaster();
  ray.far = RANGE;
  const dir = new THREE.Vector3(), origin = new THREE.Vector3(), n = new THREE.Vector3();

  // reload time is counted in real seconds, so it's the same on fast and slow computers
  let lastShot = -1e9, kick = 0, equipped = false;
  const coolLeft = () => Math.max(0, COOLDOWN - (performance.now() - lastShot) / 1000);
  function bang() {
    if (!audio) return;
    const c = audio.ctx, now = c.currentTime;
    const src = c.createBufferSource(); src.buffer = audio.buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(3000, now); f.frequency.exponentialRampToValueAtTime(300, now + 0.4);
    const g = c.createGain(); g.gain.setValueAtTime(1.6, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    src.connect(f).connect(g).connect(c.destination);
    src.start(now, Math.random()); src.stop(now + 0.8);
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.setValueAtTime(110, now); o.frequency.exponentialRampToValueAtTime(40, now + 0.25);
    og.gain.setValueAtTime(0.9, now); og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    o.connect(og).connect(c.destination); o.start(now); o.stop(now + 0.35);
    // the click-clack of reloading
    for (const d of [0.38, 0.52]) {
      const s2 = c.createBufferSource(); s2.buffer = audio.buf;
      const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
      const g2 = c.createGain(); g2.gain.setValueAtTime(0.25, now + d); g2.gain.exponentialRampToValueAtTime(0.001, now + d + 0.05);
      s2.connect(hp).connect(g2).connect(c.destination); s2.start(now + d, Math.random()); s2.stop(now + d + 0.06);
    }
  }

  // something alive to shoot (the boss): test(ray) -> { d, point } or null, onHit(pellets) after each shot
  let living = null;
  function fire() {
    if (!equipped || coolLeft() > 0) return false;
    let hits = 0;
    lastShot = performance.now();
    kick = 1;
    flash.visible = true;
    flash.material.rotation = Math.random() * 6;
    flashLight.intensity = 30;
    bang();
    if (!targets) collectTargets();
    camera.getWorldPosition(origin);
    for (let i = 0; i < PELLETS; i++) {
      camera.getWorldDirection(dir);
      dir.x += (Math.random() - 0.5) * 0.09; dir.y += (Math.random() - 0.5) * 0.09; dir.z += (Math.random() - 0.5) * 0.09;
      dir.normalize();
      ray.set(origin, dir);
      const hit = ray.intersectObjects(targets, false)[0];
      // hit him? (only if no wall is in the way)
      const b = living && living.test(ray.ray);
      if (b && b.d < RANGE && (!hit || b.d < hit.distance)) {
        hits++;
        const p = puffs[puffNext++ % puffs.length];
        p.s.position.copy(b.point);
        p.s.material.color.set(0xc02010);
        p.s.material.blending = THREE.AdditiveBlending;
        p.s.visible = true;
        p.t = 0;
        continue;
      }
      if (!hit) continue;
      // a dark hole on the surface
      const m = marks[markNext++ % marks.length];
      n.copy(hit.face ? hit.face.normal : dir.clone().negate()).transformDirection(hit.object.matrixWorld);
      m.position.copy(hit.point).addScaledVector(n, 0.01);
      m.lookAt(m.position.clone().add(n));
      m.scale.setScalar(0.7 + Math.random() * 0.6);
      m.visible = true;
      // and a little puff of dust
      if (i % 2 === 0) {
        const p = puffs[puffNext++ % puffs.length];
        p.s.position.copy(hit.point).addScaledVector(n, 0.1);
        p.s.material.color.set(0xc8c0b0);
        p.s.material.blending = THREE.NormalBlending;
        p.s.visible = true;
        p.t = 0;
      }
    }
    if (hits && living) living.onHit(hits);
    return true;
  }

  return {
    fire,
    effects: [...marks, ...puffs.map((p) => p.s)],
    // show or hide the gun when you pick its slot
    setEquipped(on) { equipped = on; holder.visible = on; },
    get equipped() { return equipped; },
    refreshTargets() { targets = null; },
    setLiving(test, onHit) { living = { test, onHit }; },
    update(dt, moving) {
      const cool = coolLeft();
      kick = Math.max(0, kick - dt * 5);
      // recoil and a gentle sway while walking
      const sway = moving ? Math.sin(performance.now() / 160) * 0.008 : 0;
      holder.position.set(0.24 + sway, -0.24 + Math.abs(sway) * 0.5 + kick * 0.03, -0.42 + kick * 0.09);
      holder.rotation.x = kick * 0.25;
      // the reload: tip the gun down and back up
      const r = cool > 0 && cool < COOLDOWN - 0.25 ? Math.sin(((COOLDOWN - 0.25 - cool) / (COOLDOWN - 0.25)) * Math.PI) : 0;
      holder.rotation.z = r * 0.35;
      holder.position.y -= r * 0.06;
      if (cool < COOLDOWN - 0.06) { flash.visible = false; flashLight.intensity = 0; }
      for (const p of puffs) {
        if (!p.s.visible) continue;
        p.t += dt;
        p.s.scale.setScalar(0.2 + p.t * 1.2);
        p.s.material.opacity = Math.max(0, 0.6 - p.t);
        p.s.position.y += dt * 0.3;
        if (p.t > 0.6) p.s.visible = false;
      }
    },
  };
}
