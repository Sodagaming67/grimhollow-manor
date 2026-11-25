import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const EYE = 1.7;
const RADIUS = 0.35;
const WALK = 3.2, RUN = 6.5, JUMP = 5.2, GRAVITY = 16;

// walkable: list of rectangles {x0,x1,z0,z1} the player may stand in
export function makePlayer(camera, dom, heightAt, walkable) {
  const controls = new PointerLockControls(camera, dom);
  const keys = {};
  const vel = new THREE.Vector3();
  let vy = 0, grounded = true, bob = 0;

  addEventListener('keydown', (e) => { keys[e.code] = true; });
  addEventListener('keyup', (e) => { keys[e.code] = false; });

  const ok = (x, z) => walkable.some((r) => x > r.x0 + RADIUS && x < r.x1 - RADIUS && z > r.z0 + RADIUS && z < r.z1 - RADIUS);

  // Flashlight held in your hand
  const flashlight = new THREE.SpotLight(0xfff1d6, 0, 40, 0.42, 0.45, 1.5);
  flashlight.castShadow = true;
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
    }
  });

  const forward = new THREE.Vector3(), right = new THREE.Vector3();
  function update(dt) {
    if (!controls.isLocked) return;
    const speed = keys.ShiftLeft || keys.ShiftRight ? RUN : WALK;
    camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    right.crossVectors(forward, camera.up);
    const want = new THREE.Vector3();
    if (keys.KeyW || keys.ArrowUp) want.add(forward);
    if (keys.KeyS || keys.ArrowDown) want.sub(forward);
    if (keys.KeyD || keys.ArrowRight) want.add(right);
    if (keys.KeyA || keys.ArrowLeft) want.sub(right);
    if (want.lengthSq() > 0) want.normalize().multiplyScalar(speed);
    // smooth speed up / slow down
    vel.lerp(want, Math.min(1, dt * (grounded ? 10 : 2)));

    const p = camera.position;
    const nx = p.x + vel.x * dt, nz = p.z + vel.z * dt;
    if (ok(nx, p.z)) p.x = nx; else vel.x = 0;
    if (ok(p.x, nz)) p.z = nz; else vel.z = 0;

    // jumping and falling, standing on top of the rubble
    const ground = heightAt(p.x, p.z) + EYE;
    if (grounded && keys.Space) { vy = JUMP; grounded = false; }
    if (!grounded) {
      vy -= GRAVITY * dt;
      p.y += vy * dt;
      if (p.y <= ground) { p.y = ground; grounded = true; vy = 0; }
    } else {
      // gentle head bob while walking
      const moving = Math.hypot(vel.x, vel.z);
      bob += dt * moving * 2.2;
      p.y = THREE.MathUtils.lerp(p.y, ground + Math.sin(bob) * 0.04 * Math.min(1, moving / WALK), Math.min(1, dt * 14));
      if (p.y < ground - 0.3) p.y = ground; // never sink into a pile
    }
  }

  return { controls, update, get flashOn() { return flashOn; } };
}
