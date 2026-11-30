import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { preloadTextures } from './util.js';
import { makeMaterials } from './architecture.js';
import { buildRoom, buildLighting, heightAt, W, L, T, ARCH_W, SIDE_DEPTH, SIDE_LEN, sideRooms } from './room.js';
import { makePlayer, RADIUS } from './player.js';
import { makeShotgunUse } from './shotgun.js';
import { makeHud, makeStarKey, makeShotgun, SHOTGUN_ICON } from './hud.js';
import { makeBoss, makeTurrets } from './boss.js';
import { buildCheckpoints, CHECKPOINTS, loadSave, writeSave, clearSave } from './checkpoints.js';
import { surfaces, railings, STAIR } from './stairs.js';
import { buildMaze } from './maze.js';
import { buildPool } from './pool.js';
import { buildMall } from './mall.js';
import { buildStairway } from './stairway.js';
import { buildFoodHall } from './foodhall.js';
import './hall.css';

const TEXTURES = ['worn_plaster_wall', 'painted_plaster_wall', 'white_rough_plaster', 'damaged_plaster', 'rubble', 'weathered_planks',
  'long_white_tiles', 'marble_tiles', 'marble_mosaic_tiles'];
// Called from the title screen so the textures download while you're still on the menu
export function preload() { return preloadTextures(TEXTURES); }

export async function startHall(renderer, audio, opts = {}) {
  const ui = makeUI();
  ui.loading(true);

  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe5ea);
  scene.fog = new THREE.FogExp2(0xb8b2a6, 0.0055);
  const AIR = { color: scene.fog.color.clone(), density: scene.fog.density, bg: scene.background.clone() };
  const HAZE = { color: new THREE.Color(0xe9cdd6), density: 0.024 };
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;

  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 200);
  camera.position.set(0, heightAt(0, -3) + 1.7, -3);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  await preloadTextures(TEXTURES);
  makeMaterials();
  buildRoom(scene);
  // Upstairs: two maze wings (one behind each balcony door). Both exit into the pool maze behind them.
  const wings = [
    buildMaze(scene, { X0: 9.6, Z0: 3, COLS: 9, ROWS: 12, mirror: 1, seed: 101, doors: [{ side: 'w', i: 7 }, { side: 's', i: 7 }], landmark: 'piano' }),
    buildMaze(scene, { X0: 9.6, Z0: 3, COLS: 9, ROWS: 12, mirror: -1, seed: 202, doors: [{ side: 'w', i: 7 }, { side: 's', i: 5 }], landmark: 'statue' }),
  ];
  // The pool maze: a giant pool hall in the middle, and an exit south to the mall
  const poolMaze = buildMaze(scene, { X0: -63.6, Z0: -69, COLS: 21, ROWS: 10, seed: 303, doors: [{ side: 's', i: 9 }], skipNorth: true, reserved: { c0: 7, r0: 2, w: 7, h: 6 } });
  const pool = buildPool(scene);
  const mall = buildMall(scene);
  const stair = buildStairway(scene, mall.secretDoor);
  const food = buildFoodHall(scene, stair.foodDoor);   // through the real door at the top of the stairway
  const light = buildLighting(scene);

  // Where you can walk: the hall, the side rooms, and the archways between them
  const HW = W / 2;
  const walkable = [{ x0: -HW, x1: HW, z0: -L, z1: 0 }];
  for (const s of sideRooms) {
    const a = HW + T, b = HW + T + SIDE_DEPTH;
    walkable.push(s.side > 0
      ? { x0: a, x1: b, z0: s.z - SIDE_LEN / 2, z1: s.z + SIDE_LEN / 2, y0: -5, y1: 4 }
      : { x0: -b, x1: -a, z0: s.z - SIDE_LEN / 2, z1: s.z + SIDE_LEN / 2, y0: -5, y1: 4 });
    walkable.push({ x0: s.side > 0 ? HW - 1 : -a - 1, x1: s.side > 0 ? a + 1 : -HW + 1, z0: s.z - ARCH_W / 2, z1: s.z + ARCH_W / 2, y0: -5, y1: 4 });
  }
  // the upstairs maze wings
  for (const w of wings) {
    walkable.push(...w.rects);
    surfaces.push({ ...w.surface, h: () => STAIR.topY, solid: false });
  }
  walkable.push(...poolMaze.rects, ...pool.rects);
  for (const m of [...wings, poolMaze]) for (const s of m.sills) surfaces.push({ ...s, h: () => STAIR.topY, solid: false });
  surfaces.push(...pool.surfaces);
  walkable.push(...mall.rects);
  surfaces.push(...mall.surfaces);
  railings.push(...mall.railings);
  walkable.push(...stair.rects, ...food.rects);
  surfaces.push(...stair.surfaces, ...food.surfaces);
  // Stairs, landing, balconies: what you stand on and what blocks you
  const inRect = (x, z, r, pad) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;
  const level = {
    groundAt(x, z, feet) {
      // the Endless Stairway has no ground at all, only stairs
      let best = stair.inShaft(x, z) ? -Infinity : heightAt(x, z);
      for (const s of surfaces) {
        if (!inRect(x, z, s, 0)) continue;
        const h = s.h(x, z, feet);
        if (h <= feet + 0.65 && h > best) best = h;
      }
      return best === -Infinity ? feet : best;
    },
    blocked(x, z, feet) {
      // the top of the stairway: the last stairs run into the ceiling
      if (stair.inShaft(x, z) && (stair.bodyHit(x, z, feet) || level.groundAt(x, z, feet) > stair.ceil - 1.8)) return true;
      for (const s of surfaces) if (s.solid && inRect(x, z, s, RADIUS) && s.h(x, z, feet) > feet + 0.65) return true;
      for (const r of railings) {
        if (!inRect(x, z, r, RADIUS)) continue;
        const y = r.y(x, z);
        if (feet > y - 0.6 && feet < y + 1.5) return true;
      }
      return false;
    },
  };
  // ---------- Health and inventory ----------
  const hud = makeHud();
  hud.add({ id: 'flashlight', name: 'Flashlight  (F)', icon: '🔦' });
  let dead = false;
  // anything that hurts you goes through here: falls, the boss, the machine guns
  const damage = (n) => {
    if (dead || n <= 0) return;
    if (hud.hurt(n)) blackOut();
  };
  const onLand = (fall) => {
    if (fall < 4.5 || dead) return;
    // falling from high up hurts a little: jumping off a balcony takes about a fifth of your health
    thud(Math.min(1, fall / 10));
    damage(Math.round((fall - 4.5) * 4));
  };
  function blackOut() {
    dead = true;
    hud.blackout(true);
    if (boss.awake) boss.reset();   // he goes back to sleep on the stage, fully healed
    setTimeout(() => {
      const cp = CHECKPOINTS.find((c) => c.id === game.last);
      goTo(cp);
      hud.heal(100);
      hud.blackout(false);
      ui.toast(`You wake up by the lantern in the ${cp.name}, aching all over.`, 4000);
      dead = false;
    }, 2500);
  }
  const player = makePlayer(camera, renderer.domElement, level, walkable, onLand);

  // The shotgun: hold it by choosing its slot, click to fire. Shells never run out.
  const gun = makeShotgunUse(scene, camera, audio);
  hud.onSelect = (item) => {
    const on = !!item && item.id === 'shotgun';
    gun.setEquipped(on);
    hud.setAmmo(on ? 'SHELLS <b>∞</b>' : null);
  };
  addEventListener('mousedown', (e) => {
    if (e.button === 0 && player.controls.isLocked && !dead) gun.fire();
  });

  // ---------- The final boss and the machine guns ----------
  const boss = makeBoss(scene, audio, food.stage);
  const turrets = makeTurrets(scene, food.guns, audio);
  gun.setLiving((ray) => boss.hitTest(ray), (n) => boss.damage(n));
  boss.onAngry = () => ui.toast('The Caretaker is furious!', 2500);
  const chest = new THREE.Vector3();

  // Things lying around to pick up
  const pickups = [];
  const addPickup = (mesh, x, y, z, item, msg) => {
    mesh.position.set(x, y, z);
    scene.add(mesh);
    pickups.push({ mesh, x, y, z, item, msg });
  };
  const ITEMS = {
    starkey: { id: 'starkey', name: 'Star Key', icon: '⭐' },
    shotgun: { id: 'shotgun', name: 'Old Shotgun', icon: SHOTGUN_ICON },
  };
  // beat the boss = you win the whole game
  boss.onDeath = () => {
    game.opened.add('boss');
    winGame();
    save();
    ui.toast('The Caretaker crumbles into smoke...', 3000);
    setTimeout(() => {
      if (player.controls.isLocked) player.controls.unlock();
      ui.ending(playTime(), () => player.controls.lock(), () => { save(); location.href = location.pathname; });
    }, 3000);
  };
  addPickup(makeStarKey(), 7.6, STAIR.topY + 0.05, -41.2, ITEMS.starkey, 'A small golden key shaped like a star.');
  // an old shotgun left behind in an empty store in the mall
  {
    const s = mall.gunShop;
    const gun = makeShotgun();
    gun.rotation.y = 0.6;
    addPickup(gun, s.x0 + 7, s.y + 0.06, s.front + s.dir * 7, ITEMS.shotgun,
      `An old shotgun, left behind in ${s.name === 'FOR LEASE' ? 'an empty shop' : s.name}. It might come in handy later... (click to shoot)`);
  }


  // Things you can try to use
  const things = [
    { x: 0, z: -L, y: STAIR.landY, msg: 'Locked tight. There are four keyholes in the lock.' },
    { x: 7.25, z: STAIR.zBase, y: 0, msg: 'A little door under the stairs. Something rattles behind it.' },
    { id: 'closet', x: -7.25, z: STAIR.zBase, y: 0, msg: 'Locked. A tiny keyhole, shaped like a star.', needs: 'starkey',
      opened: 'The star key turns! Inside the closet, scratched into the wall: "FOUR KEYS. FOUR WINGS. DO NOT LET HIM SEE YOU."' },
    { id: 'front', x: 0, z: 0, msg: 'The front door. Locked from the outside... somebody did this on purpose.' },
  ];
  for (const w of [...wings, poolMaze, mall, stair, food]) things.push(...w.things);
  // the doors painted on the stairway walls are on every lap: use the copy closest to you
  for (const d of stair.doorSpots) things.push({ x: d.x, z: d.z, msg: d.msg, get y() { return stair.nearDoorH(d, player.feet); } });
  for (const s of sideRooms) {
    const x = s.side * (HW + T + SIDE_DEPTH);
    things.push({ x, z: s.z, msg: s.open ? 'Thorny vines as thick as your arm block the way out.' : 'It won\'t budge. Something heavy is leaning on the other side.' });
  }

  // ---------- Checkpoints and saving ----------
  for (const cp of [stair.checkpoint, food.checkpoint]) if (!CHECKPOINTS.some((c) => c.id === cp.id)) CHECKPOINTS.push(cp);
  const checkpoints = buildCheckpoints(scene);
  const game = { reached: new Set(), last: 'hall', picked: new Set(), opened: new Set(), time: 0 };
  // after you win, the front door stands open
  const winGame = () => { const d = things.find((t) => t.id === 'front'); d.msg = 'The front door stands wide open. You\'re free... but the house still has secrets.'; };
  const playTime = () => { const m = Math.round(game.time / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  // Saves keep your exact spot too, so reloading the page (or a game update) puts you right back where you were.
  let started = false;
  const save = () => {
    if (!started || dead) return;
    const p = camera.position;
    writeSave({
      reached: [...game.reached], last: game.last, health: hud.health,
      items: hud.ids(), picked: [...game.picked], opened: [...game.opened], time: Math.round(game.time),
      pos: { x: p.x, z: p.z, feet: player.feet, yaw: camera.rotation.y, pitch: camera.rotation.x },
    });
  };
  const goTo = (cp) => {
    const [x, z] = cp.spawn || [cp.x + 1.2, cp.z + 0.6];
    player.teleport(x, z, cp.y);
    camera.rotation.set(0, 0, 0);
  };
  const openThing = (t) => {
    t.msg = 'An empty closet. The message is still scratched on the wall.';
    t.needs = null;
    game.opened.add(t.id);
  };
  const saved = opts.continue ? loadSave() : null;
  if (!opts.continue) clearSave();
  if (saved) {
    for (const id of saved.reached || []) { game.reached.add(id); checkpoints.light(id); }
    game.last = saved.last || 'hall';
    for (const id of saved.picked || []) {
      game.picked.add(id);
      const p = pickups.find((pk) => pk.item.id === id);
      if (p) { scene.remove(p.mesh); pickups.splice(pickups.indexOf(p), 1); }
    }
    for (const id of saved.items || []) if (ITEMS[id]) hud.add(ITEMS[id]);
    for (const id of saved.opened || []) { const t = things.find((th) => th.id === id); if (t) openThing(t); else game.opened.add(id); }
    // already beat the boss? he stays gone (and his key is still there if you didn't pick it up)
    if (game.opened.has('boss')) { boss.remove(); winGame(); }
    game.time = saved.time || 0;
    hud.setHealth(saved.health ?? 100);
    const pos = saved.pos;
    // back to your exact spot, if it's still a place you can stand (the map may have changed in an update)
    if (pos && [pos.x, pos.z, pos.feet].every(Number.isFinite) && player.canStand(pos.x, pos.z, pos.feet)) {
      player.teleport(pos.x, pos.z, pos.feet);
      camera.rotation.set(pos.pitch || 0, pos.yaw || 0, 0);
    } else {
      saved.pos = null;
      goTo(CHECKPOINTS.find((c) => c.id === game.last) || CHECKPOINTS[0]);
    }
  }
  // keep everything saved as you go, and right before the page closes or reloads
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  addEventListener('beforeunload', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  function chime() {
    if (!audio) return;
    const c = audio.ctx, now = c.currentTime;
    for (const [f, d] of [[660, 0], [990, 0.12]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, now + d); g.gain.linearRampToValueAtTime(0.12, now + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + d + 1.2);
      o.connect(g).connect(c.destination); o.start(now + d); o.stop(now + d + 1.3);
    }
  }
  // C opens the checkpoint menu: jump back to any lantern you've lit
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyC' || dead || ui.introOpen()) return;
    const list = CHECKPOINTS.filter((c) => game.reached.has(c.id));
    if (!list.length) { ui.toast('No checkpoints yet. Find a lantern!'); return; }
    if (player.controls.isLocked) player.controls.unlock();
    ui.checkpoints(list, game.last, (cp) => {
      goTo(cp);
      ui.toast(`Back at the ${cp.name}.`);
      player.controls.lock();
    });
  });

  // ---------- Look effects ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.2 });
  ao.blendIntensity = 0.9;
  composer.addPass(ao);
  // keep bullet marks and dust out of the corner-shading effect (it smears thin things into streaks)
  const aoRender = ao.render.bind(ao);
  const aoSkip = [...gun.effects, ...turrets.effects, ...boss.effects];
  ao.render = (...args) => {
    const shown = aoSkip.filter((o) => o.visible);
    for (const o of shown) o.visible = false;
    aoRender(...args);
    for (const o of shown) o.visible = true;
  };
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.35, 0.7, 0.85);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Quality toggle: G turns the expensive shadows-in-corners effect on/off
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyG') { ao.enabled = !ao.enabled; ui.toast(ao.enabled ? 'Graphics: high' : 'Graphics: fast'); }
  });

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  });

  // ---------- Sounds: the storm is over, now just wind and dripping water ----------
  function thud(strength) {
    if (!audio) return;
    const c = audio.ctx, now = c.currentTime;
    const src = c.createBufferSource(); src.buffer = audio.buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const g = c.createGain();
    g.gain.setValueAtTime(1.5 * strength, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    src.connect(f).connect(g).connect(c.destination);
    src.start(now); src.stop(now + 0.6);
  }
  if (audio) {
    const t = audio.ctx.currentTime;
    audio.rainGain.gain.cancelScheduledValues(t);
    audio.rainGain.gain.linearRampToValueAtTime(0.035, t + 4);
    audio.rainFilter.frequency.linearRampToValueAtTime(500, t + 4);
    const drip = () => {
      const c = audio.ctx, now = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(900 + Math.random() * 900, now);
      o.frequency.exponentialRampToValueAtTime(300, now + 0.12);
      g.gain.setValueAtTime(0.05 + Math.random() * 0.05, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      o.connect(g).connect(c.destination);
      o.start(now); o.stop(now + 0.25);
      setTimeout(drip, 600 + Math.random() * 3500);
    };
    setTimeout(drip, 2000);
  }

  // ---------- Screenshot/test mode: ?cam=x,y,z,yaw,pitch ----------
  const params = new URLSearchParams(location.search);
  const cam = params.get('cam');
  if (cam) {
    const [x, y, z, yaw = 0, pitch = 0] = cam.split(',').map(Number);
    camera.position.set(x, y, z);
    camera.rotation.set(pitch, yaw, 0);
  }
  if (params.has('noao')) ao.enabled = false;
  if (params.has('test')) window.__hall = { level, player, hud, camera, walkable, CHECKPOINTS, game, pickups, gun, renderer, stair, food, scene, save, boss, turrets, damage };

  // get all the shaders ready in the background before showing the first frame
  await renderer.compileAsync(scene, camera);
  composer.render();
  ui.loading(false);
  // The dark figure at the top of the stairs (only on a new game). It walks into the wall and fades away.
  let figure = null;
  if (!saved) {
    figure = new THREE.Group();
    const shadow = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, transparent: true });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.7, 4, 10), shadow);
    body.position.y = 1.2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), shadow);
    head.position.y = 2.42;
    const coat = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.6, 10, 1, true), shadow);
    coat.position.y = 0.8;
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true });
    figure.add(body, head, coat);
    for (const x of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), eyeMat);
      eye.position.set(x, 2.45, 0.19);
      figure.add(eye);
    }
    figure.position.set(-2.8, STAIR.landY, -56);
    figure.scale.setScalar(1.35);
    figure.userData = { mats: [shadow, eyeMat], t: -1 };
    scene.add(figure);
  }
  const startPlaying = () => { started = true; save(); player.controls.lock(); if (figure) figure.userData.t = 0; };
  if (cam) started = true;
  else ui.intro(startPlaying, saved ? (saved.pos ? 'where you left off' : `by the lantern in the ${CHECKPOINTS.find((c) => c.id === game.last).name}`) : null);
  player.controls.addEventListener('lock', () => ui.paused(false));
  // Browsers refuse to grab the mouse again for about a second after you press Esc,
  // so if the first try fails, keep trying for a moment instead of doing nothing.
  const resume = () => {
    let tries = 0;
    const tryLock = () => {
      if (player.controls.isLocked) return;
      try { const p = player.controls.domElement.requestPointerLock(); p?.catch?.(() => {}); } catch { /* refused */ }
      if (++tries < 8) setTimeout(tryLock, 250);
      else ui.resumeHint();
    };
    tryLock();
  };
  player.controls.addEventListener('unlock', () => ui.paused(true, resume));

  // ---------- Game loop ----------
  const timer = new THREE.Timer();
  const look = new THREE.Vector3();
  let near = null;
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyE' || !near || !player.controls.isLocked) return;
    if (near.pickup) {
      const p = near.pickup;
      if (!hud.add(p.item)) { ui.toast('Your hands are full.'); return; }
      scene.remove(p.mesh);
      pickups.splice(pickups.indexOf(p), 1);
      game.picked.add(p.item.id);
      ui.toast(p.msg, 6000);
      save();
    } else if (near.needs && hud.has(near.needs)) {
      ui.toast(near.opened, 6000);
      openThing(near);
      save();
    } else ui.toast(near.msg, 4000);
  });
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    player.update(dt);
    gun.update(dt, player.moving);
    light.follow(camera.position);
    mall.update(timer.getElapsed());
    food.update(timer.getElapsed());
    // ----- the boss fight (paused while you're in a menu) -----
    if (player.controls.isLocked && !dead) {
      game.time += dt;
      const px = camera.position.x, pz = camera.position.z, pf = player.feet;
      if (boss.state === 'sleep' && food.inArena(px, pz, pf)) {
        boss.wake();
        ui.toast(hud.has('shotgun') ? "The dark figure from the stairs... it's THE CARETAKER! Shoot him!"
          : "The dark figure from the stairs... it's THE CARETAKER! You have no weapon. RUN! (the old shotgun is somewhere in the mall)", 6000);
      }
      boss.yaw = camera.rotation.y;
      boss.update(dt, camera.position, pf, damage);
      chest.set(px, pf + 1.3, pz);
      turrets.update(dt, boss.awake, food.onStairs(px, pz, pf), chest, damage);
    }
    // pastel haze inside the Endless Stairway hides where it ends (if it ends)
    {
      const inside = stair.inside(camera.position.x, camera.position.z);
      const k = 1 - Math.exp(-dt * 3);
      scene.fog.density += ((inside ? HAZE.density : AIR.density) - scene.fog.density) * k;
      scene.fog.color.lerp(inside ? HAZE.color : AIR.color, k);
      scene.background.lerp(inside ? HAZE.color : AIR.bg, k);
    }
    if (figure && figure.userData.t >= 0) {
      // stands still for a moment, turns, then drifts into the back wall and fades out
      const f = figure.userData;
      f.t += dt;
      if (f.t > 2) figure.rotation.y = Math.min(Math.PI, (f.t - 2) * 3);
      if (f.t > 2.6) {
        figure.position.z = -56 - (f.t - 2.6) * 1.9;
        const fade = Math.max(0, 1 - (f.t - 2.6) / 2.2);
        for (const m of f.mats) m.opacity = fade;
        if (fade <= 0) { scene.remove(figure); figure = null; }
      }
    }
    checkpoints.update(timer.getElapsed());
    const cp = player.controls.isLocked && checkpoints.check(camera.position, player.feet);
    if (cp) {
      checkpoints.light(cp.id);
      game.reached.add(cp.id);
      game.last = cp.id;
      save();
      chime();
      ui.toast(`Checkpoint: ${cp.name}. Game saved.`, 3000);
    }
    light.beamMat.uniforms.uTime.value = timer.getElapsed();
    light.dust.rotation.y = Math.sin(timer.getElapsed() * 0.05) * 0.01;
    light.dust.position.y = Math.sin(timer.getElapsed() * 0.2) * 0.1;

    // is there a door in front of you?
    camera.getWorldDirection(look);
    near = null;
    for (const t of things) {
      const dx = t.x - camera.position.x, dz = t.z - camera.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.5 && Math.abs((t.y || 0) - player.feet) < 2 && (dx * look.x + dz * look.z) / d > 0.6) near = t;
    }
    // or something to pick up? (those win over doors)
    for (const p of pickups) {
      p.mesh.rotation.y += dt * 1.2;
      const dx = p.x - camera.position.x, dz = p.z - camera.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.4 && Math.abs(p.y - player.feet) < 1.5 && (d < 0.6 || (dx * look.x + dz * look.z) / d > 0.5)) near = { pickup: p };
    }
    ui.prompt(!player.controls.isLocked || !near ? '' : near.pickup ? `E  Pick up ${near.pickup.item.name}` : 'E  Try the door');

    composer.render();
  });
}

// ---------- On-screen text ----------
function makeUI() {
  const el = document.createElement('div');
  el.id = 'hall-ui';
  el.innerHTML = `
    <div id="hall-loading">Entering the manor...</div>
    <div id="hall-intro" class="hidden">
      <p>You wake up to see a dark figure standing at the top of the stairs.</p>
      <p>But before you can talk to them...</p>
      <p>...they phase through the wall.</p>
      <button id="hall-start">Click to begin</button>
    </div>
    <div id="hall-pause" class="hidden">
      <h2>Paused</h2>
      <p class="keys">WASD &nbsp;walk<br>Shift &nbsp;run<br>Space &nbsp;jump<br>F &nbsp;flashlight<br>E &nbsp;use / pick up<br>1-6 or wheel &nbsp;choose item<br>Click &nbsp;shoot (shotgun)<br>C &nbsp;checkpoints<br>G &nbsp;graphics high / fast<br>R &nbsp;record video (press again to stop)</p>
      <button id="hall-resume">Click to continue</button>
    </div>
    <div id="hall-cp" class="hidden">
      <h2>Checkpoints</h2>
      <p class="sub">Jump back to a lantern you have lit</p>
      <div id="hall-cp-list"></div>
      <button id="hall-cp-close">Back</button>
    </div>
    <div id="hall-end" class="hidden">
      <h2>You Escaped</h2>
      <p>The Caretaker is gone.</p>
      <p>Far away, the front door of Grimhollow Manor creaks open.</p>
      <p class="time"></p>
      <p class="thanks">Thanks for playing!</p>
      <div class="end-buttons"><button id="hall-end-keep">Keep exploring</button><button id="hall-end-title">Title screen</button></div>
    </div>
    <div id="hall-dot"></div>
    <div id="hall-prompt"></div>
    <div id="hall-toast"></div>`;
  document.body.appendChild(el);
  const $ = (id) => el.querySelector('#' + id);
  let toastTimer;
  return {
    loading(on) { $('hall-loading').classList.toggle('hidden', !on); },
    introOpen: () => !$('hall-intro').classList.contains('hidden'),
    checkpoints(list, current, onPick) {
      const box = $('hall-cp-list');
      box.innerHTML = '';
      for (const cp of list) {
        const b = document.createElement('button');
        b.textContent = cp.name + (cp.id === current ? '  (last)' : '');
        b.onclick = () => { $('hall-cp').classList.add('hidden'); onPick(cp); };
        box.appendChild(b);
      }
      $('hall-pause').classList.add('hidden');
      $('hall-cp').classList.remove('hidden');
      $('hall-cp-close').onclick = () => { $('hall-cp').classList.add('hidden'); $('hall-pause').classList.remove('hidden'); };
    },
    intro(onStart, continueAt) {
      if (continueAt) {
        const ps = $('hall-intro').querySelectorAll('p');
        ps[0].textContent = 'Welcome back.';
        ps[1].textContent = `You wake ${continueAt}.`;
        ps[2].textContent = 'The house is still waiting.';
      }
      $('hall-intro').classList.remove('hidden');
      $('hall-start').onclick = () => { $('hall-intro').classList.add('hidden'); onStart(); };
    },
    ending(time, onKeep, onTitle) {
      $('hall-pause').classList.add('hidden');
      el.querySelector('#hall-end .time').textContent = `Time played: ${time}`;
      $('hall-end').classList.remove('hidden');
      $('hall-end-keep').onclick = () => { $('hall-end').classList.add('hidden'); onKeep(); };
      $('hall-end-title').onclick = onTitle;
    },
    paused(on, onResume) {
      if (!$('hall-end').classList.contains('hidden')) return;
      if (!$('hall-intro').classList.contains('hidden')) return;
      if (!$('hall-cp').classList.contains('hidden')) return;
      $('hall-pause').classList.toggle('hidden', !on);
      $('hall-resume').textContent = 'Click to continue';
      if (onResume) $('hall-resume').onclick = onResume;
    },
    // the browser still wouldn't give the mouse back
    resumeHint() { $('hall-resume').textContent = 'Click again to continue'; },
    prompt(text) { $('hall-prompt').textContent = text; },
    toast(text, ms = 2000) {
      const t = $('hall-toast');
      t.textContent = text;
      t.style.opacity = 1;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { t.style.opacity = 0; }, ms);
    },
  };
}
