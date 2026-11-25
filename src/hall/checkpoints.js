import * as THREE from 'three';
import { shadowy, glowTexture } from './util.js';

// ---------- Checkpoints: old lanterns that light up and save the game when you reach them ----------
export const CHECKPOINTS = [
  { id: 'hall', name: 'Grand Hall', x: 3, z: -5, y: 0 },
  { id: 'landing', name: 'Stair Landing', x: 3.5, z: -56.5, y: 5 },
  { id: 'wingR', name: 'East Wing', x: 13, z: -44.3, y: 10 },
  { id: 'wingL', name: 'West Wing', x: -13, z: -44.3, y: 10 },
  { id: 'wingRend', name: 'East Wing (far end)', x: 53, z: -65, y: 10 },
  { id: 'wingLend', name: 'West Wing (far end)', x: -43.5, z: -65, y: 10 },
  { id: 'pool', name: 'Pool Hall', x: -17, z: -86, y: 10 },
  { id: 'mall', name: 'Mall Entrance', x: -9.5, z: -138, y: 10 },
  { id: 'mallUp', name: 'Mall Upper Floor', x: -18, z: -142.5, y: 17 },
];

export function buildCheckpoints(scene) {
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.7, roughness: 0.6 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xd8d0b0, transparent: true, opacity: 0.25, roughness: 0.1 });
  const glowTex = glowTexture();
  const lamps = new Map();
  for (const cp of CHECKPOINTS) {
    const g = new THREE.Group();
    g.position.set(cp.x, cp.y, cp.z);
    scene.add(g);
    const pole = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.3, 8), iron));
    pole.position.y = 0.65;
    g.add(pole);
    const foot = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.08, 12), iron));
    foot.position.y = 0.04;
    g.add(foot);
    const cage = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), glass);
    cage.position.y = 1.5;
    g.add(cage);
    for (const y of [1.32, 1.68]) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.32), iron);
      rim.position.y = y;
      g.add(rim);
    }
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 4), iron);
    cap.position.y = 1.8;
    cap.rotation.y = Math.PI / 4;
    g.add(cap);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xe8dcc0 }));
    candle.position.y = 1.41;
    g.add(candle);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 8), new THREE.MeshBasicMaterial({ color: 0xffc060 }));
    flame.position.y = 1.53;
    flame.visible = false;
    g.add(flame);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffb050, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(1.6, 1.6, 1);
    halo.position.y = 1.5;
    halo.visible = false;
    g.add(halo);
    lamps.set(cp.id, { cp, flame, halo, lit: false });
  }

  return {
    light(id) {
      const l = lamps.get(id);
      if (!l) return;
      l.lit = true;
      l.flame.visible = l.halo.visible = true;
    },
    // returns the checkpoint you just reached for the first time, if any
    check(pos, feet) {
      for (const l of lamps.values()) {
        if (Math.hypot(l.cp.x - pos.x, l.cp.z - pos.z) < 2.2 && Math.abs(l.cp.y - feet) < 2 && !l.lit) return l.cp;
      }
      return null;
    },
    // flickering flames
    update(t) {
      for (const l of lamps.values()) {
        if (!l.lit) continue;
        const f = 0.85 + Math.sin(t * 11 + l.cp.x) * 0.08 + Math.sin(t * 17 + l.cp.z) * 0.07;
        l.flame.scale.set(1, f, 1);
        l.halo.material.opacity = 0.55 * f;
      }
    },
  };
}

// ---------- Saving (kept in this browser) ----------
const KEY = 'grimhollow-save-v1';
export function loadSave() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch { return false; }
}
export function clearSave() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
