import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const EYE = 1.7;
export const RADIUS = 0.35;
const WALK = 3.2, RUN = 6.5, JUMP = 5.2, GRAVITY = 16;

// walkable: rectangles {x0,x1,z0,z1} you may stand in.
// level: { groundAt(x, z, feet), blocked(x, z, feet) } for stairs, balconies, and railings.
export function makePlayer(camera, dom, level, walkable, onLand = () => {}) {
  const controls = new PointerLockControls(camera, dom);
  const keys = {};
  const vel = new THREE.Vector3();
  let vy = 0, grounded = true, bob = 0, peak = 0;
  let feet = level.groundAt(camera.position.x, camera.position.z, camera.position.y - EYE);

  addEventListener('keydown', (e) => { keys[e.code] = true; });
  addEventListener('keyup', (e) => { keys[e.code] = false; });

  // rectangles can be limited to a height range (y0..y1), so the upstairs maze doesn't count downstairs
  const inside = (x, z) => walkable.some((r) => x > r.x0 + RADIUS && x < r.x1 - RADIUS && z > r.z0 + RADIUS && z < r.z1 - RADIUS
    && (r.y0 === undefined || (feet >= r.y0 && feet <= r.y1)));
  const ok = (x, z) => inside(x, z) && !level.blocked(x, z, feet);

  // Flashlight held in your hand
  const flashlight = new THREE.SpotLight(0xfff1d6, 0, 40, 0.42, 0.45, 1.5);
  flashlight.castShadow = false; // only works out shadows while switched on (saves a lot of work)
  flashlight.shadow.mapSize.set(1024, 1024);
  flashlight.shadow.bias = -0.0005;
  flashlight.position.set(0.25, -0.25, 0);
  camera.add(flashlight);
  camera.add(flashlight.target);
  flashlight.target.position.set(0.1, -0.15, -5);
  let flashOn = false;
  addEventListener('keydown', (e) => {
    if (e.code === 'KeyF' && controls.isLocked) {
      flashOn = !flashOn;
      flashlight.intensity = flashOn ? 90 : 0;
      flashlight.castShadow = flashOn;
    }
  });

  const forward = new THREE.Vector3(), right = new THREE.Vector3(), want = new THREE.Vector3();
  function update(dt) {
    if (!controls.isLocked) return;
    const speed = keys.ShiftLeft || keys.ShiftRight ? RUN : WALK;
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, camera.up);
    want.set(0, 0, 0);
    if (keys.KeyW || keys.ArrowUp) want.add(forward);
    if (keys.KeyS || keys.ArrowDown) want.sub(forward);
    if (keys.KeyD || keys.ArrowRight) want.add(right);
    if (keys.KeyA || keys.ArrowLeft) want.sub(right);
    if (want.lengthSq() > 0) want.normalize().multiplyScalar(speed);
    vel.lerp(want, Math.min(1, dt * (grounded ? 10 : 2)));

    const p = camera.position;
    const nx = p.x + vel.x * dt, nz = p.z + vel.z * dt;
    if (ok(nx, p.z)) p.x = nx; else vel.x = 0;
    if (ok(p.x, nz)) p.z = nz; else vel.z = 0;

    let ground = level.groundAt(p.x, p.z, feet);
    if (grounded && keys.Space) { vy = JUMP; grounded = false; peak = feet; }
    if (grounded && ground < feet - 0.7) { grounded = false; vy = 0; peak = feet; } // walked off an edge
    if (!grounded) {
      vy -= GRAVITY * dt;
      feet += vy * dt;
      peak = Math.max(peak, feet);
      ground = level.groundAt(p.x, p.z, feet);
      if (feet <= ground) { feet = ground; grounded = true; vy = 0; onLand(peak - feet); }
      p.y = feet + EYE;
    } else {
      feet = ground;
      // smooth over steps and rubble, with a gentle head bob while walking
      const moving = Math.hypot(vel.x, vel.z);
      bob += dt * moving * 2.2;
      const target = feet + EYE + Math.sin(bob) * 0.04 * Math.min(1, moving / WALK);
      p.y = THREE.MathUtils.lerp(p.y, target, Math.min(1, dt * 14));
      if (p.y < feet + EYE - 0.3) p.y = feet + EYE - 0.3;
    }
  }

  // put the player somewhere (used when you respawn)
  function teleport(x, z, feetHint = 0) {
    camera.position.x = x; camera.position.z = z;
    feet = level.groundAt(x, z, feetHint + 0.3);
    camera.position.y = feet + EYE;
    vel.set(0, 0, 0); vy = 0; grounded = true;
  }

  // could you stand here? (used to check a saved spot is still a real place)
  const canStand = (x, z, f) => walkable.some((r) => x > r.x0 + RADIUS && x < r.x1 - RADIUS && z > r.z0 + RADIUS && z < r.z1 - RADIUS
    && (r.y0 === undefined || (f >= r.y0 && f <= r.y1))) && !level.blocked(x, z, f);

  return { controls, update, teleport, canStand, get moving() { return Math.hypot(vel.x, vel.z) > 0.5; }, get flashOn() { return flashOn; }, get feet() { return feet; } };
}
