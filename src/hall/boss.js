import * as THREE from 'three';
import { glowTexture } from './util.js';

// ---------- The final boss: THE CARETAKER ----------
// The dark figure from the start of the game. He sleeps curled up on the stage in the food hall.
// Step onto the grand staircase and he wakes up. Then he hunts you ANYWHERE in the mansion: he floats straight
// at you through walls, floors and ceilings, and sometimes fades out and comes back right behind you.
// Shotgun pellets hurt him (a good hit makes him flinch, which can stop a swipe). At half health he gets
// angry: faster, swipes quicker, teleports more. While he's awake the machine guns on the balconies track you,
// and they fire whenever you're on the grand staircase.
export const BOSS_HP = 150;
const SPEED = 4.2, ANGRY_SPEED = 5.4;    // you walk at 3.2 and run at 6.5
const REACH = 2.6, HIT = 18;   // how close he gets before swiping, damage per swipe

// ----- sounds made in code -----
function makeSounds(audio) {
  if (!audio) return null;
  const c = audio.ctx;
  const noise = (dur, { type = 'lowpass', f0 = 800, f1 = null, q = 1, gain = 0.5, attack = 0.01, delay = 0 }) => {
    const now = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = audio.buf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, now);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, now + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(gain, now + attack); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(f).connect(g).connect(c.destination); src.start(now, Math.random()); src.stop(now + dur + 0.05);
  };
  const tone = (dur, { type = 'sawtooth', f0 = 100, f1 = null, gain = 0.2, attack = 0.02, delay = 0 }) => {
    const now = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, now);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, now + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(gain, now + attack); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g).connect(c.destination); o.start(now); o.stop(now + dur + 0.05);
  };
  return {
    roar(v = 1) {
      noise(2.2, { f0: 700, f1: 110, gain: 0.9 * v, attack: 0.15 });
      tone(2.2, { f0: 72, f1: 36, gain: 0.25 * v, attack: 0.15 });
      tone(1.8, { type: 'square', f0: 150, f1: 70, gain: 0.06 * v, attack: 0.2 });
    },
    growl(v = 1) { noise(0.9, { f0: 320, f1: 180, gain: 0.45 * v, attack: 0.1 }); tone(0.9, { f0: 58, f1: 44, gain: 0.12 * v, attack: 0.1 }); },
    swipe(v = 1) { noise(0.25, { type: 'bandpass', f0: 2400, f1: 500, q: 0.8, gain: 0.5 * v }); },
    flesh(v = 1) { noise(0.16, { f0: 600, f1: 150, gain: 0.7 * v }); },
    shriek() {
      tone(2.4, { f0: 1150, f1: 160, gain: 0.14, attack: 0.05 }); tone(2.4, { f0: 1230, f1: 190, gain: 0.08, attack: 0.05 });
      noise(2.6, { type: 'bandpass', f0: 2600, f1: 300, q: 1.5, gain: 0.6, attack: 0.05 });
    },
    whisper(v = 1) { noise(1.0, { type: 'bandpass', f0: 3600, f1: 2200, q: 4, gain: 0.35 * v, attack: 0.35 }); },
    gunshot(v) { noise(0.07, { type: 'bandpass', f0: 1600, f1: 400, q: 0.7, gain: 0.5 * v }); noise(0.12, { f0: 220, gain: 0.5 * v }); },
    clack() { noise(0.05, { type: 'highpass', f0: 3000, gain: 0.3 }); noise(0.05, { type: 'highpass', f0: 2500, gain: 0.3, delay: 0.12 }); },
  };
}

// ----- what he looks like -----
function buildModel() {
  const mats = [];
  const mat = (m) => { m.transparent = true; mats.push(m); return m; };
  const skin = mat(new THREE.MeshStandardMaterial({ color: 0x0e0c0f, roughness: 0.85, emissive: 0x140404 }));
  const robe = mat(new THREE.MeshStandardMaterial({ color: 0x09080a, roughness: 1, side: THREE.DoubleSide }));
  const bone = mat(new THREE.MeshStandardMaterial({ color: 0xc8bca0, roughness: 0.55 }));
  // glowing parts use colors brighter than white so the glow effect picks them up
  const eyeMat = mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.5, 0.25) }));
  const mouthMat = mat(new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.9, 0.2) }));
  const M = (geo, m, x = 0, y = 0, z = 0, parent) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };

  const root = new THREE.Group();        // stands where his "feet" would be
  const body = new THREE.Group();
  root.add(body);
  // torn robe instead of legs, with strips that sway
  M(new THREE.ConeGeometry(0.95, 1.9, 14, 1, true), robe, 0, 0.95, 0, body);
  const strips = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const s = M(new THREE.PlaneGeometry(0.28, 1.1 + Math.random() * 0.5).translate(0, -0.5, 0), robe, Math.cos(a) * 0.85, 0.3, Math.sin(a) * 0.85, body);
    s.rotation.y = -a + Math.PI / 2;
    strips.push(s);
  }
  // hunched chest and shoulders
  const torso = M(new THREE.CapsuleGeometry(0.42, 1.0, 4, 12), skin, 0, 2.05, 0, body);
  torso.scale.set(1.25, 1, 0.8);
  torso.rotation.x = 0.25;
  for (const sx of [-1, 1]) M(new THREE.SphereGeometry(0.3, 12, 8), skin, sx * 0.58, 2.55, 0.08, body);
  // ribs showing through
  for (let i = 0; i < 4; i++) {
    const rib = M(new THREE.TorusGeometry(0.36 - i * 0.03, 0.025, 6, 16, Math.PI), bone, 0, 2.35 - i * 0.17, 0.18, body);
    rib.rotation.set(Math.PI / 2 - 0.3, 0, Math.PI);
    rib.scale.set(1.2, 1, 0.6);
  }
  // the head: a long skull, a jaw that opens, too many eyes, horns
  const head = new THREE.Group();
  head.position.set(0, 3.0, 0.22);
  body.add(head);
  const skull = M(new THREE.SphereGeometry(0.32, 16, 12), skin, 0, 0, 0, head);
  skull.scale.set(0.85, 1.15, 1.0);
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.15, 0.05);
  head.add(jaw);
  M(new THREE.BoxGeometry(0.34, 0.1, 0.34), skin, 0, -0.08, 0.12, jaw);
  for (let i = 0; i < 6; i++) { const t = M(new THREE.ConeGeometry(0.022, 0.1, 5), bone, -0.13 + i * 0.052, -0.01, 0.27, jaw); t.rotation.x = Math.PI; }
  const mouth = M(new THREE.SphereGeometry(0.13, 10, 8), mouthMat, 0, -0.16, 0.2, head);
  mouth.scale.set(1.1, 0.5, 0.6);
  for (const [x, y, r] of [[-0.11, 0.05, 0.045], [0.11, 0.05, 0.045], [-0.17, 0.17, 0.028], [0.17, 0.17, 0.028], [0, 0.22, 0.022]]) M(new THREE.SphereGeometry(r, 8, 6), eyeMat, x, y, 0.28, head);
  for (const sx of [-1, 1]) {
    const horn = M(new THREE.ConeGeometry(0.06, 0.55, 8), bone, sx * 0.18, 0.32, -0.1, head);
    horn.rotation.set(-0.7, 0, -sx * 0.4);
  }
  // long arms that hang almost to the ground, with bone claws
  const arms = [];
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sx * 0.62, 2.5, 0.08);
    body.add(shoulder);
    M(new THREE.CylinderGeometry(0.1, 0.13, 1.05, 8).translate(0, -0.52, 0), skin, 0, 0, 0, shoulder);
    const elbow = new THREE.Group();
    elbow.position.y = -1.05;
    shoulder.add(elbow);
    M(new THREE.CylinderGeometry(0.07, 0.1, 1.1, 8).translate(0, -0.55, 0), skin, 0, 0, 0, elbow);
    const hand = new THREE.Group();
    hand.position.y = -1.12;
    elbow.add(hand);
    M(new THREE.SphereGeometry(0.11, 8, 6), skin, 0, 0, 0, hand);
    for (let k = 0; k < 4; k++) {
      const claw = M(new THREE.ConeGeometry(0.025, 0.38, 6), bone, (k - 1.5) * 0.06, -0.2, 0.04, hand);
      claw.rotation.set(Math.PI + 0.25, 0, (k - 1.5) * 0.12);
    }
    shoulder.rotation.z = sx * 0.12;
    elbow.rotation.x = -0.25;
    arms.push({ shoulder, elbow, sx });
  }
  return { root, body, head, jaw, arms, strips, mats, eyeMat };
}

export function makeBoss(scene, audio, home) {
  const snd = makeSounds(audio);
  const m = buildModel();
  const { root, body, head, jaw, arms, strips, mats, eyeMat } = m;
  scene.add(root);

  // dark smoke trailing behind him
  const smokeTex = glowTexture();
  const smoke = [];
  for (let i = 0; i < 24; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: 0x060506, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false;
    scene.add(s);
    smoke.push({ s, t: 0, life: 1 });
  }
  let smokeNext = 0, smokeTimer = 0;
  const puff = (x, y, z, size = 1.2, life = 1.2) => {
    const p = smoke[smokeNext++ % smoke.length];
    p.s.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
    p.s.visible = true; p.t = 0; p.life = life; p.size = size;
  };

  // boss health bar
  const bar = document.createElement('div');
  bar.id = 'boss-bar';
  bar.className = 'hidden';
  bar.innerHTML = '<div class="name">THE CARETAKER</div><div class="track"><div class="fill"></div></div>';
  document.body.appendChild(bar);
  const fill = bar.querySelector('.fill');

  let state = 'sleep', t = 0, hp = BOSS_HP, angry = false;
  let alpha = 1, phase = null, phaseT = 0, phaseCd = 10, attack = null, attackT = 0, attackCd = 0, stagger = 0, growlCd = 4, deathT = 0;
  const to = new THREE.Vector3(), tmp = new THREE.Vector3(), fwd = new THREE.Vector3();
  const showHp = () => { fill.style.width = (100 * hp) / BOSS_HP + '%'; };

  function pose(crouch) {
    // crouch: 1 = curled up asleep, 0 = standing tall
    body.position.y = -1.3 * crouch;
    body.rotation.x = 0.95 * crouch;
    head.rotation.x = 0.6 * crouch;
  }
  function reset() {
    state = 'sleep'; t = 0; hp = BOSS_HP; angry = false; alpha = 1; phase = null; attack = null; stagger = 0; phaseCd = 10;
    root.visible = true;
    root.position.set(home.x, home.y, home.z);
    root.rotation.y = -Math.PI / 2;   // facing the staircase
    pose(1);
    eyeMat.color.setRGB(1.2, 0.1, 0.05);
    for (const mm of mats) mm.opacity = 1;
    bar.classList.add('hidden');
    showHp();
  }
  reset();

  const vol = (pos) => 1 / (1 + root.position.distanceTo(pos) / 14);

  function update(dt, cam, feet, hurt) {
    t += dt;
    // smoke drifting up and fading
    for (const p of smoke) {
      if (!p.s.visible) continue;
      p.t += dt;
      p.s.position.y += dt * 0.5;
      p.s.scale.setScalar(p.size * (0.6 + p.t));
      p.s.material.opacity = Math.max(0, 0.55 * (1 - p.t / p.life)) * (state === 'gone' ? 1 : alpha);
      if (p.t > p.life) p.s.visible = false;
    }
    if (state === 'gone') return;
    if (state === 'sleep') {
      // slow breathing
      body.scale.set(1, 1 + Math.sin(t * 1.3) * 0.03, 1);
      return;
    }
    if (state === 'wake') {
      // rises up over 2.5 seconds, eyes flaring
      const k = Math.min(1, t / 2.5);
      const ease = k * k * (3 - 2 * k);
      pose(1 - ease);
      eyeMat.color.setRGB(1.2 + ease * 4, 0.1 + ease * 0.4, 0.05 + ease * 0.2);
      jaw.rotation.x = Math.sin(Math.min(1, t / 1.2) * Math.PI) * 0.6;
      lookAtFlat(cam, dt * 2);
      if (t > 2.5) { state = 'chase'; t = 0; }
      return;
    }
    if (state === 'dying') {
      deathT += dt;
      const k = Math.min(1, deathT / 3);
      body.position.y = -1.6 * k * k;
      body.rotation.z = Math.sin(deathT * 30) * 0.08 * (1 - k);
      body.rotation.x = 0.6 * k;
      eyeMat.color.setRGB(Math.random() < 0.5 ? 0.2 : 5, 0.4, 0.2);
      for (const mm of mats) mm.opacity = 1 - k;
      if (Math.random() < 0.6) puff(root.position.x, root.position.y + 0.5 + Math.random() * 2.5, root.position.z, 1.8, 2);
      if (k >= 1) { state = 'gone'; root.visible = false; api.onDeath?.(root.position.clone()); }
      return;
    }

    // ----- chasing -----
    to.set(cam.x, feet, cam.z);
    const flat = Math.hypot(to.x - root.position.x, to.z - root.position.z);
    const dist = root.position.distanceTo(to);
    lookAtFlat(cam, dt * 6);

    // fade out, appear behind you, fade back in
    phaseCd -= dt * (dist > 45 ? 3 : 1);
    if (!phase && !attack && phaseCd <= 0 && (dist > 9 || (angry && Math.random() < 0.3))) { phase = 'out'; phaseT = 0; snd?.whisper(vol(cam)); }
    if (phase === 'out') {
      phaseT += dt;
      alpha = Math.max(0, 1 - phaseT / 0.6);
      if (phaseT >= 0.6) {
        // behind you, a few steps away
        fwd.set(-Math.sin(api.yaw), 0, -Math.cos(api.yaw));
        root.position.set(cam.x - fwd.x * 5, feet, cam.z - fwd.z * 5);
        phase = 'in'; phaseT = 0; snd?.whisper(1);
      }
    } else if (phase === 'in') {
      phaseT += dt;
      alpha = Math.min(1, phaseT / 0.6);
      if (phaseT >= 0.6) { phase = null; phaseCd = angry ? 7 : 12; }
    }
    for (const mm of mats) mm.opacity = alpha;

    // move straight at you (walls don't matter to him)
    stagger = Math.max(0, stagger - dt);
    attackCd = Math.max(0, attackCd - dt);
    if (!stagger && !attack && phase !== 'out' && flat > REACH * 0.85) {
      let sp = angry ? ANGRY_SPEED : SPEED;
      if (dist > 30) sp = Math.min(10, sp + (dist - 30) * 0.15);   // far away? he hurries
      tmp.copy(to).sub(root.position);
      const len = tmp.length();
      if (len > 0.01) root.position.addScaledVector(tmp, Math.min(1, (sp * dt) / len));
    }
    // floats up and down a little, robe strips sway, arms swing
    body.position.y = Math.sin(t * 2.2) * 0.12 + 0.15;
    body.rotation.x = stagger > 0 ? -0.35 : 0.12;
    for (const [i, s] of strips.entries()) s.rotation.x = Math.sin(t * 4 + i) * 0.35 - 0.2;
    jaw.rotation.x = 0.15 + Math.abs(Math.sin(t * 1.7)) * 0.2;

    // claw attack: raise both arms, then swipe
    if (!attack && !stagger && phase === null && attackCd <= 0 && flat < REACH && Math.abs(to.y - root.position.y) < 2.5) { attack = 'raise'; attackT = 0; snd?.growl(1); }
    if (attack === 'raise') {
      attackT += dt;
      const k = Math.min(1, attackT / (angry ? 0.32 : 0.45));
      for (const a of arms) { a.shoulder.rotation.x = -2.4 * k; a.elbow.rotation.x = -0.25 - 0.6 * k; }
      jaw.rotation.x = 0.7 * k;
      if (k >= 1) {
        attack = 'swipe'; attackT = 0; snd?.swipe(1);
        if (flat < REACH + 0.9 && Math.abs(to.y - root.position.y) < 2.8) hurt(HIT, 'caretaker');
      }
    } else if (attack === 'swipe') {
      attackT += dt;
      const k = Math.min(1, attackT / 0.18);
      for (const a of arms) a.shoulder.rotation.x = -2.4 + 3.2 * k;
      if (attackT > 0.45) { attack = null; attackCd = angry ? 0.9 : 1.4; }
    } else {
      for (const [i, a] of arms.entries()) { a.shoulder.rotation.x = Math.sin(t * 3 + i * Math.PI) * 0.35 + 0.1; a.elbow.rotation.x = -0.25 - Math.abs(Math.sin(t * 3 + i)) * 0.3; }
    }

    growlCd -= dt;
    if (growlCd <= 0) { snd?.growl(vol(cam)); growlCd = 3 + Math.random() * 4; }
    smokeTimer -= dt;
    if (smokeTimer <= 0 && alpha > 0.2) { puff(root.position.x, root.position.y + 0.3 + Math.random(), root.position.z); smokeTimer = 0.12; }
  }

  // turn to face a point (only around the vertical axis)
  function lookAtFlat(p, k) {
    const want = Math.atan2(p.x - root.position.x, p.z - root.position.z);
    let d = want - root.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    root.rotation.y += d * Math.min(1, k);
  }

  // shotgun pellets: is he in the way of this ray? (a stack of spheres along his body)
  const sph = new THREE.Sphere(), hitP = new THREE.Vector3();
  function hitTest(ray) {
    if ((state !== 'chase' && state !== 'wake') || alpha < 0.5) return null;
    let best = null;
    for (const [y, r] of [[0.7, 0.6], [1.4, 0.6], [2.1, 0.6], [2.7, 0.55], [3.1, 0.4]]) {
      sph.center.set(root.position.x, root.position.y + body.position.y + y, root.position.z);
      sph.radius = r;
      if (ray.intersectSphere(sph, hitP)) {
        const d = ray.origin.distanceTo(hitP);
        if (!best || d < best.d) best = { d, point: hitP.clone() };
      }
    }
    return best;
  }
  function damage(n, from) {
    if (state !== 'chase' && state !== 'wake') return;
    hp = Math.max(0, hp - n);
    showHp();
    snd?.flesh(Math.min(1, 0.4 + n * 0.1));
    if (n >= 3 && state === 'chase') { stagger = 0.3; if (attack === 'raise') { attack = null; attackCd = 0.6; } }
    if (!angry && hp <= BOSS_HP / 2) { angry = true; snd?.roar(1); api.onAngry?.(); }
    if (hp <= 0) {
      state = 'dying'; deathT = 0; snd?.shriek(); bar.classList.add('hidden'); attack = null; phase = null; alpha = 1;
      for (const mm of mats) mm.opacity = 1;
    }
  }

  const api = {
    yaw: 0,           // which way the player is looking (set every frame) so he can appear behind you
    onDeath: null, onAngry: null,
    get state() { return state; },
    get awake() { return state === 'wake' || state === 'chase'; },
    get hp() { return hp; },
    position: root.position,
    effects: smoke.map((p) => p.s),
    wake() {
      if (state !== 'sleep') return;
      state = 'wake'; t = 0;
      body.scale.set(1, 1, 1);
      snd?.roar(1);
      bar.classList.remove('hidden');
      showHp();
    },
    update, hitTest, damage, reset,
    // already beaten (loaded from a save)
    remove() { state = 'gone'; root.visible = false; bar.classList.add('hidden'); },
    showBar(on) { if (api.awake) bar.classList.toggle('hidden', !on); },
  };
  return api;
}

// ---------- The machine guns on the food hall balconies ----------
// While the boss is awake they turn to follow you. Step onto the grand staircase and they open fire in bursts.
export function makeTurrets(scene, guns, audio) {
  const snd = makeSounds(audio);
  const flashTex = glowTexture();
  const state = guns.map((g, i) => {
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, color: new THREE.Color(4, 2.6, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flash.scale.set(0.7, 0.7, 1);
    flash.visible = false;
    g.muzzle.add(flash);
    return { g, flash, rest: g.mount.quaternion.clone(), burst: 0, pause: 0.3 + i * 0.25, shotCd: 0, flashT: 0 };
  });
  // tracer bullets, reused in a ring
  const tracerGeo = new THREE.BoxGeometry(0.03, 0.03, 1.6);
  const tracerMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 1.1), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const tracers = [];
  for (let i = 0; i < 80; i++) { const m = new THREE.Mesh(tracerGeo, tracerMat); m.visible = false; scene.add(m); tracers.push({ m, from: new THREE.Vector3(), dir: new THREE.Vector3(), t: 0, len: 0 }); }
  let tracerNext = 0, warm = 0, wasFiring = false;
  const q0 = new THREE.Quaternion(), mp = new THREE.Vector3(), aim = new THREE.Vector3();
  const SPEED = 160;

  return {
    effects: [...tracers.map((tr) => tr.m), ...state.map((s) => s.flash)],
    // active: the boss is awake. onStairs: you're on the grand staircase. target: your chest.
    update(dt, active, onStairs, target, hurt) {
      const firing = active && onStairs;
      if (firing && !wasFiring) { warm = 0.7; snd?.clack(); }   // a moment's warning: bolts clacking
      wasFiring = firing;
      warm = Math.max(0, warm - dt);
      for (const s of state) {
        const { g } = s;
        // turn toward you (or back to rest)
        q0.copy(g.mount.quaternion);
        if (active) g.mount.lookAt(target); else g.mount.quaternion.copy(s.rest);
        const want = g.mount.quaternion.clone();
        g.mount.quaternion.copy(q0).slerp(want, 1 - Math.exp(-dt * (active ? 5 : 2)));
        s.flashT -= dt;
        s.flash.visible = s.flashT > 0;
        if (s.flash.visible) s.flash.material.rotation = Math.random() * 6;
        if (!firing || warm > 0) continue;
        // bursts with short pauses
        if (s.burst > 0) {
          s.burst -= dt;
          s.shotCd -= dt;
          if (s.shotCd <= 0) {
            s.shotCd = 0.085 + Math.random() * 0.03;
            g.muzzle.getWorldPosition(mp);
            aim.set(target.x + (Math.random() - 0.5) * 1.1, target.y + (Math.random() - 0.5) * 1.1, target.z + (Math.random() - 0.5) * 1.1);
            const tr = tracers[tracerNext++ % tracers.length];
            tr.from.copy(mp);
            tr.dir.copy(aim).sub(mp);
            tr.len = tr.dir.length() + 10;
            tr.dir.normalize();
            tr.t = 0;
            tr.m.visible = true;
            s.flashT = 0.04;
            snd?.gunshot(0.35 / (1 + mp.distanceTo(target) / 15));
            if (Math.random() < 0.09) hurt(3, 'guns');
          }
          if (s.burst <= 0) s.pause = 0.6 + Math.random() * 1.2;
        } else {
          s.pause -= dt;
          if (s.pause <= 0) s.burst = 0.6 + Math.random() * 0.8;
        }
      }
      for (const tr of tracers) {
        if (!tr.m.visible) continue;
        tr.t += dt;
        const d = tr.t * SPEED;
        if (d > tr.len) { tr.m.visible = false; continue; }
        tr.m.position.copy(tr.from).addScaledVector(tr.dir, d);
        tr.m.lookAt(mp.copy(tr.m.position).add(tr.dir));
      }
    },
  };
}
