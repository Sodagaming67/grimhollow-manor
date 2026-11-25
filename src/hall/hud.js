import * as THREE from 'three';

// ---------- Health bar and inventory slots ----------
export const SLOTS = 6;

export function makeHud() {
  const el = document.createElement('div');
  el.id = 'hud';
  el.innerHTML = `
    <div id="hud-health">
      <span class="heart">♥</span>
      <div class="bar"><div class="fill"></div></div>
      <span class="num">100</span>
    </div>
    <div id="hud-itemname"></div>
    <div id="hud-slots">${Array.from({ length: SLOTS }, (_, i) => `<div class="slot" data-i="${i}"><span class="key">${i + 1}</span><span class="icon"></span></div>`).join('')}</div>
    <div id="hud-hurt"></div>
    <div id="hud-dead" class="hidden"><p>Everything goes dark...</p></div>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const slotEls = [...el.querySelectorAll('.slot')];

  // ----- health -----
  let health = 100;
  const showHealth = () => {
    $('#hud-health .fill').style.width = health + '%';
    $('#hud-health .num').textContent = Math.ceil(health);
    $('#hud-health').classList.toggle('low', health <= 30);
  };

  // ----- inventory -----
  const items = new Array(SLOTS).fill(null);
  let selected = 0;
  let nameTimer;
  const showSlots = () => {
    slotEls.forEach((s, i) => {
      s.classList.toggle('selected', i === selected);
      s.querySelector('.icon').textContent = items[i] ? items[i].icon : '';
      s.title = items[i] ? items[i].name : '';
    });
    const name = $('#hud-itemname');
    name.textContent = items[selected] ? items[selected].name : '';
    name.style.opacity = 1;
    clearTimeout(nameTimer);
    nameTimer = setTimeout(() => { name.style.opacity = 0; }, 1800);
  };
  addEventListener('keydown', (e) => {
    const n = Number(e.key);
    if (n >= 1 && n <= SLOTS) { selected = n - 1; showSlots(); }
  });
  addEventListener('wheel', (e) => {
    selected = (selected + (e.deltaY > 0 ? 1 : -1) + SLOTS) % SLOTS;
    showSlots();
  });

  showHealth();
  showSlots();
  return {
    get health() { return health; },
    setHealth(n) { health = Math.max(1, Math.min(100, n)); showHealth(); },
    ids: () => items.filter(Boolean).map((it) => it.id),
    hurt(n) {
      health = Math.max(0, health - n);
      showHealth();
      const h = $('#hud-hurt');
      h.style.transition = 'none';
      h.style.opacity = Math.min(0.8, 0.25 + n / 60);
      requestAnimationFrame(() => { h.style.transition = 'opacity 1.2s'; h.style.opacity = 0; });
      return health <= 0;
    },
    heal(n) { health = Math.min(100, health + n); showHealth(); },
    // returns false when the inventory is full
    add(item) {
      const i = items.indexOf(null);
      if (i < 0) return false;
      items[i] = item;
      selected = i;
      showSlots();
      return true;
    },
    has: (id) => items.some((it) => it && it.id === id),
    remove(id) {
      const i = items.findIndex((it) => it && it.id === id);
      if (i >= 0) { items[i] = null; showSlots(); }
    },
    get selectedItem() { return items[selected]; },
    blackout(on) { $('#hud-dead').classList.toggle('hidden', !on); },
  };
}

// ---------- Items lying around that you can pick up ----------
export function makeStarKey() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3, emissive: 0x3a2a08 });
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.05 : 0.12;
    if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r); else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const head = new THREE.Mesh(new THREE.ExtrudeGeometry(star, { depth: 0.03, bevelEnabled: false }), gold);
  head.position.y = 0.22;
  g.add(head);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 8), gold);
  shaft.position.y = 0.06;
  g.add(shaft);
  for (const y of [-0.02, 0.03]) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.02), gold);
    tooth.position.set(0.03, y, 0);
    g.add(tooth);
  }
  // soft glow so you can spot it
  const glow = new THREE.PointLight(0xffcf70, 1.5, 3, 2);
  glow.position.y = 0.2;
  g.add(glow);
  return g;
}

export function makePage() {
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.3), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 1, side: THREE.DoubleSide }));
  page.rotation.x = -Math.PI / 2 + 0.05;
  const g = new THREE.Group();
  g.add(page);
  // scribbled lines of writing
  for (let i = 0; i < 7; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16 - (i % 3) * 0.02, 0.006), new THREE.MeshBasicMaterial({ color: 0x3a3028 }));
    line.rotation.x = -Math.PI / 2 + 0.05;
    line.position.set(0, 0.002, -0.1 + i * 0.03);
    g.add(line);
  }
  return g;
}
