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
import { makePlayer } from './player.js';
import './hall.css';

export async function startHall(renderer, audio) {
  const ui = makeUI();
  ui.loading(true);

  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe5ea);
  scene.fog = new THREE.FogExp2(0xb8b2a6, 0.0055);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;

  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 200);
  camera.position.set(0, heightAt(0, -3) + 1.7, -3);
  camera.rotation.order = 'YXZ';
  scene.add(camera);

  await preloadTextures(['worn_plaster_wall', 'painted_plaster_wall', 'white_rough_plaster', 'damaged_plaster', 'rubble', 'weathered_planks']);
  makeMaterials();
  buildRoom(scene);
  const light = buildLighting(scene);

  // Where you can walk: the hall, the side rooms, and the archways between them
  const HW = W / 2;
  const walkable = [{ x0: -HW, x1: HW, z0: -L, z1: 0 }];
  for (const s of sideRooms) {
    const a = HW + T, b = HW + T + SIDE_DEPTH;
    walkable.push(s.side > 0
      ? { x0: a, x1: b, z0: s.z - SIDE_LEN / 2, z1: s.z + SIDE_LEN / 2 }
      : { x0: -b, x1: -a, z0: s.z - SIDE_LEN / 2, z1: s.z + SIDE_LEN / 2 });
    walkable.push({ x0: s.side > 0 ? HW - 1 : -a - 1, x1: s.side > 0 ? a + 1 : -HW + 1, z0: s.z - ARCH_W / 2, z1: s.z + ARCH_W / 2 });
  }
  const player = makePlayer(camera, renderer.domElement, heightAt, walkable);

  // Things you can try to use
  const things = [
    { x: 0, z: -L, msg: 'Locked tight. There are four keyholes in the lock.' },
    { x: 0, z: 0, msg: 'The front door. Locked from the outside... somebody did this on purpose.' },
  ];
  for (const s of sideRooms) {
    const x = s.side * (HW + T + SIDE_DEPTH);
    things.push({ x, z: s.z, msg: s.open ? 'Thorny vines as thick as your arm block the way out.' : 'It won\'t budge. Something heavy is leaning on the other side.' });
  }

  // ---------- Look effects ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.2 });
  ao.blendIntensity = 0.9;
  composer.addPass(ao);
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

  ui.loading(false);
  if (!cam) ui.intro(() => player.controls.lock());
  player.controls.addEventListener('lock', () => ui.paused(false));
  player.controls.addEventListener('unlock', () => ui.paused(true, () => player.controls.lock()));

  // ---------- Game loop ----------
  const timer = new THREE.Timer();
  const look = new THREE.Vector3();
  let near = null;
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyE' && near && player.controls.isLocked) ui.toast(near.msg, 4000);
  });
  renderer.setAnimationLoop(() => {
    timer.update();
    const dt = Math.min(timer.getDelta(), 0.05);
    player.update(dt);
    light.beamMat.uniforms.uTime.value = timer.getElapsed();
    light.dust.rotation.y = Math.sin(timer.getElapsed() * 0.05) * 0.01;
    light.dust.position.y = Math.sin(timer.getElapsed() * 0.2) * 0.1;

    // is there a door in front of you?
    camera.getWorldDirection(look);
    near = null;
    for (const t of things) {
      const dx = t.x - camera.position.x, dz = t.z - camera.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.5 && (dx * look.x + dz * look.z) / d > 0.6) near = t;
    }
    ui.prompt(near && player.controls.isLocked ? 'E  Try the door' : '');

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
      <p>You waited out the storm in the great hall... and fell asleep.</p>
      <p>When you woke, the front door was locked.</p>
      <p>From the outside.</p>
      <button id="hall-start">Click to begin</button>
    </div>
    <div id="hall-pause" class="hidden">
      <h2>Paused</h2>
      <p class="keys">WASD &nbsp;walk<br>Shift &nbsp;run<br>Space &nbsp;jump<br>F &nbsp;flashlight<br>E &nbsp;use<br>G &nbsp;graphics high / fast</p>
      <button id="hall-resume">Click to continue</button>
    </div>
    <div id="hall-dot"></div>
    <div id="hall-prompt"></div>
    <div id="hall-toast"></div>`;
  document.body.appendChild(el);
  const $ = (id) => el.querySelector('#' + id);
  let toastTimer;
  return {
    loading(on) { $('hall-loading').classList.toggle('hidden', !on); },
    intro(onStart) {
      $('hall-intro').classList.remove('hidden');
      $('hall-start').onclick = () => { $('hall-intro').classList.add('hidden'); onStart(); };
    },
    paused(on, onResume) {
      if (!$('hall-intro').classList.contains('hidden')) return;
      $('hall-pause').classList.toggle('hidden', !on);
      if (onResume) $('hall-resume').onclick = onResume;
    },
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
