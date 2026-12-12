import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, at, boxUV, rad, emissive, seeded, fbm } from '../engine/kit.js';
import { glowTexture } from '../engine/textures.js';
import { treasureModel, pearlModel } from './treasures.js';
import { TREASURES } from '../game/world.js';

// Relief drawing for the stair carvings.
function reliefTexture(stage) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#7a7268';
  g.fillRect(0, 0, 128, 192);
  g.strokeStyle = '#3a342e';
  g.lineWidth = 5;
  g.lineCap = 'round';
  // lantern
  g.strokeRect(46, 20, 36, 48);
  g.beginPath();
  g.moveTo(52, 20);
  g.lineTo(64, 8);
  g.lineTo(76, 20);
  g.stroke();
  g.fillStyle = '#c9a86a';
  g.beginPath();
  g.ellipse(64, 46, 7, 14, 0, 0, Math.PI * 2);
  g.fill();
  // arm (older with stage)
  g.lineWidth = 9 - stage * 2;
  g.beginPath();
  g.moveTo(64, 70);
  g.quadraticCurveTo(60 + stage * 6, 120, 40, 180);
  g.stroke();
  if (stage >= 2) {
    g.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(52 + i * 2, 90 + i * 14);
      g.lineTo(70 + i * 2, 92 + i * 14);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
export function stair(k) {
  const R0 = 0.55, R1 = 2.6, STEP = 0.19, ANG = 12;
  const geos = [];
  const camA = 180; // camera sits at bearing 180 from the core
  for (let i = -70; i <= 70; i++) {
    const a = camA + i * ANG; // clockwise = going down
    const y = -i * STEP;
    const g = new THREE.BoxGeometry(R1 - R0, 0.2, 0.62);
    g.translate((R0 + R1) / 2, y - 0.1, 0);
    // rotate so x axis points toward bearing a
    g.rotateY(-rad(a) + Math.PI / 2);
    geos.push(g.toNonIndexed());
  }
  const steps = new THREE.Mesh(boxUV(mergeGeometries(geos), 1.2), mat('ashlar'));
  k.add(steps);
  const core = new THREE.Mesh(boxUV(new THREE.CylinderGeometry(R0, R0, 30, 24, 1, true), 1.5), mat('ashlar'));
  k.add(core);
  const wall = new THREE.Mesh(boxUV(new THREE.CylinderGeometry(R1 + 0.1, R1 + 0.1, 30, 48, 8, true), 1.5), mat('ashlar').clone());
  wall.material.userData = {};
  wall.material.side = THREE.BackSide;
  k.add(wall);
  // carved lantern reliefs
  for (let i = -3; i <= 3; i++) {
    const a = camA + i * 8 * ANG + 50;
    const y = -(i * 8 + 50 / ANG) * STEP + 1.4;
    const p = at(a, R1 - 0.02, y);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.82), new THREE.MeshStandardMaterial({ map: reliefTexture(Math.min(3, Math.max(0, i + 2))), roughness: 1, normalMap: mat('rock').normalMap }));
    plate.position.copy(p);
    plate.lookAt(0, y, 0);
    k.add(plate);
    if (i === 0) k.prop('carvings', plate);
  }
  // a faint cold light from the hatch far above
  k.light(0x6a80b0, 6, new THREE.Vector3(0, 10, 1.5), 16, { decay: 1.2 });
  k.motes(60, new THREE.Vector3(0, -4, 0), new THREE.Vector3(5, 10, 5), { color: 0xffe0b0, px: 1.4, speed: 0.04, opacity: 0.45 });
  const p0 = at(camA, 1.55, 1.65);
  return {
    camera: p0,
    yaw: 270,
    entry: { shore: 270, gatehall: 90 },
    pitch: -18,
    fog: new THREE.FogExp2(0x020203, 0.16),
    pitchMin: -70,
    pitchMax: 75,
    exposure: 1.2,
  };
}

// ---------------------------------------------------------------------------
export function gatehall(k) {
  const tile = 3;
  k.box(new THREE.Vector3(30, 0.2, 34), new THREE.Vector3(0, -0.1, -2), 'ashlar', { tile });
  // ceiling
  k.box(new THREE.Vector3(30, 0.5, 34), new THREE.Vector3(0, 13, -2), 'ashlar', { tile: 4 });
  // pillars
  for (let z = 10; z >= -12; z -= 5.5) for (const x of [-6.5, 6.5]) k.pillar(new THREE.Vector3(x, 0, z), 12.4, 0.6);
  // side walls with arches (east & west)
  for (const side of [-1, 1]) {
    const w = k.archWall(34, 13, 3.4, 5, 1, 'ashlar', { tile: 3 });
    w.position.set(side * 14, 0, -2);
    w.rotation.y = Math.PI / 2;
    k.add(w);
    // passage beyond
    const tunnel = k.box(new THREE.Vector3(8, 6, 4.4), new THREE.Vector3(side * 18.5, 3, -2), mat('rock', { side: THREE.BackSide }), { tile: 2 });
    void tunnel;
  }
  // south wall with stair arch
  const sw = k.archWall(30, 13, 3, 4.2, 1, 'ashlar', { tile: 3 });
  sw.position.set(0, 0, 14.5);
  k.add(sw);
  for (let i = 0; i < 8; i++) k.box(new THREE.Vector3(3, 0.2, 0.5), new THREE.Vector3(0, i * 0.2 + 0.1, 15.2 + i * 0.5), 'ashlar');
  // north wall + gate
  const nw = k.archWall(30, 13, 6.4, 9, 1.2, 'ashlar', { tile: 3 });
  nw.position.set(0, 0, -18.5);
  k.add(nw);
  const beyond = k.box(new THREE.Vector3(7, 10, 8), new THREE.Vector3(0, 5, -23), mat('rock', { side: THREE.BackSide, color: 0x445566 }), { tile: 3 });
  void beyond;
  const gate = new THREE.Group();
  const leaves = [];
  for (const side of [-1, 1]) {
    const hinge = new THREE.Group();
    hinge.position.set(side * 3.15, 0, -18.4);
    const leaf = new THREE.Mesh(boxUV(new THREE.BoxGeometry(3.15, 9.3, 0.3), 2), mat('bronze', { color: 0x4a3a2a }));
    leaf.position.set(-side * 1.575, 4.65, 0);
    hinge.add(leaf);
    // studs
    for (let r = 0; r < 6; r++)
      for (let c = 0; c < 3; c++) {
        const st = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('bronze'));
        st.position.set(-side * (0.5 + c * 1.05), 1 + r * 1.4, 0.17);
        hinge.add(st);
      }
    gate.add(hinge);
    leaves.push(hinge);
  }
  // relief: lantern with five flames across the center seam
  const flames = [];
  for (let i = 0; i < 5; i++) {
    const a = rad(-60 + i * 30);
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), emissive(0xffb050, 0.05, 0x1a1208));
    f.material = f.material.clone();
    f.material.userData = {};
    f.position.set(Math.sin(a) * 1.4, 6.4 + Math.cos(a) * 1.4, -18.2);
    f.scale.y = 1.6;
    k.add(f);
    flames.push(f);
  }
  const lanternRelief = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.08, 8, 24), mat('brass'));
  lanternRelief.position.set(0, 6.4, -18.2);
  k.add(lanternRelief);
  k.add(gate);
  k.prop('gate', gate);
  const beyondGlow = k.glow(new THREE.Vector3(0, 4, -24), 10, 'rgba(120,160,220,1)', 0);

  // Basin at the center
  const basin = new THREE.Group();
  basin.position.z = -3.6;
  basin.scale.setScalar(0.8);
  const bowl = k.lathe([[0, 0], [0.7, 0], [0.5, 0.25], [0.35, 0.8], [0.4, 0.95], [1.3, 1.05], [1.45, 1.2], [1.3, 1.25], [0, 1.1]], 'paleStone', 40);
  basin.add(bowl);
  const cups = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    const cup = new THREE.Group();
    cup.position.set(Math.cos(a) * 1.25, 1.2, Math.sin(a) * 1.25);
    const c = k.lathe([[0, 0], [0.12, 0], [0.2, 0.12], [0.22, 0.18], [0, 0.1]], 'brass', 16);
    cup.add(c);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,200,120,1)'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    glow.scale.setScalar(1.1);
    glow.position.y = 0.3;
    glow.raycast = () => {};
    cup.add(glow);
    const model = treasureModel(TREASURES[i]);
    model.position.y = 0.26;
    model.scale.multiplyScalar(TREASURES[i] === 'bell' ? 0.8 : 1);
    cup.add(model);
    basin.add(cup);
    cups.push({ glow, model });
  }
  k.add(basin);
  k.prop('basin', basin);
  // floor channels toward the gate
  const chans = [];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.5;
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 13.8), emissive(0xffc070, 0.0, 0x0a0806));
    ch.material = ch.material.clone();
    ch.material.userData = {};
    ch.rotation.x = -Math.PI / 2;
    ch.position.set(x * 0.8, 0.012, -11.2);
    k.add(ch);
    chans.push(ch);
  }
  const basinLight = k.light(0xffc070, 0, new THREE.Vector3(0, 2.2, -3.6), 14);

  // Statue of a Lanternwright
  const statue = k.figure('paleStone', { scale: 1.6 });
  statue.position.set(-3.2, 0, -5.2);
  statue.rotation.y = 0.6;
  const plinth = k.box(new THREE.Vector3(1.6, 0.6, 1.6), new THREE.Vector3(-3.2, 0.3, -5.2), 'paleStone');
  void plinth;
  statue.position.y = 0.6;
  k.add(statue);
  const sl = k.lanternModel({ lit: true });
  sl.scale.setScalar(1.6);
  statue.updateMatrixWorld(true);
  sl.position.copy(new THREE.Vector3(0.45, 2.15, 0).applyMatrix4(statue.matrixWorld));
  k.add(sl);
  k.flame(sl.position.clone().add(new THREE.Vector3(0, 0.15, 0)), 0.6, { intensity: 10, distance: 10 });
  k.prop('statue', statue);

  // Braziers
  for (const [x, z] of [[-4, 6], [4, 6], [-4, -12], [4, -12]]) {
    const b = k.lathe([[0, 0], [0.3, 0], [0.12, 0.5], [0.12, 0.9], [0.5, 1.0], [0.55, 1.15], [0, 1.1]], 'iron', 16);
    b.position.set(x, 0, z);
    k.add(b);
    k.flame(new THREE.Vector3(x, 1.12, z), 2.6, { intensity: 22, distance: 16 });
  }
  // side passage hints
  k.light(0x40ff9a, 6, new THREE.Vector3(-17, 2, -2), 10);
  k.glow(new THREE.Vector3(-16, 2, -2), 5, 'rgba(80,255,160,1)', 0.25);
  k.light(0x4a90ff, 4, new THREE.Vector3(17, 2, -2), 10);
  k.motes(200, new THREE.Vector3(0, 0, 0), new THREE.Vector3(24, 10, 30), { color: 0xffe2b0, px: 1.8, speed: 0.04, opacity: 0.45 });
  k.add(new THREE.HemisphereLight(0x303a50, 0x0a0806, 0.35));

  let gateT = 0, gateTarget = 0;
  let level = 0, levelTarget = 0;
  return {
    camera: new THREE.Vector3(0, 1.65, 1.75),
    yaw: 0,
    entry: { stair: 0 },
    fog: new THREE.FogExp2(0x05060a, 0.045),
    exposure: 1.05,
    sync(s, animate) {
      const n = TREASURES.filter((t) => s.loc[t] === 'basin').length;
      levelTarget = n;
      if (!animate) level = n;
      TREASURES.forEach((t, i) => {
        const on = s.loc[t] === 'basin';
        cups[i].model.visible = on;
        cups[i].on = on;
        chans[i].userData.on = on;
      });
      flames.forEach((f, i) => (f.userData.on = i < n));
      gateTarget = s.flags.gate ? 1 : 0;
      if (!animate) gateT = gateTarget;
    },
    update(t, dt) {
      level += (levelTarget - level) * Math.min(1, dt * 1.5);
      basinLight.intensity = level * 14 * (1 + Math.sin(t * 2) * 0.05);
      cups.forEach((c, i) => {
        const target = c.on ? 0.9 + Math.sin(t * 2 + i) * 0.1 : 0;
        c.glow.material.opacity += (target - c.glow.material.opacity) * Math.min(1, dt * 3);
        if (c.on) c.model.rotation.y = t * 0.4 + i;
      });
      chans.forEach((ch, i) => {
        const target = ch.userData.on ? 2.2 + Math.sin(t * 3 - i) * 0.4 : 0;
        ch.material.emissiveIntensity += (target - ch.material.emissiveIntensity) * Math.min(1, dt * 1.2);
      });
      flames.forEach((f) => {
        const target = f.userData.on ? 3 : 0.05;
        f.material.emissiveIntensity += (target - f.material.emissiveIntensity) * Math.min(1, dt * 2);
      });
      gateT += (gateTarget - gateT) * Math.min(1, dt * 0.6);
      leaves[0].rotation.y = gateT * 1.4;
      leaves[1].rotation.y = -gateT * 1.4;
      beyondGlow.material.opacity = gateT * 0.25;
    },
  };
}

// ---------------------------------------------------------------------------
function giantMushroom(k, pos, h, capR, seed = 1) {
  const g = new THREE.Group();
  g.position.copy(pos);
  const R = seeded(seed);
  const bend = (R() - 0.5) * 0.5;
  const stalk = k.lathe([[0.001, 0], [capR * 0.25, 0], [capR * 0.16, h * 0.3], [capR * 0.12, h * 0.8], [capR * 0.14, h], [0.001, h]], mat('paleStone', { color: 0xc8d0c0 }), 16);
  stalk.rotation.z = bend * 0.3;
  g.add(stalk);
  const cap = k.lathe([[0.001, 0.15 * capR], [capR * 0.5, 0.4 * capR], [capR * 0.9, 0.25 * capR], [capR, 0.02], [capR * 0.95, -0.05 * capR]], new THREE.MeshStandardMaterial({ color: 0x24413a, roughness: 0.5, emissive: 0x1ac890, emissiveIntensity: 0.2, normalMap: mat('wetrock').normalMap }), 28);
  cap.position.set(Math.sin(bend * 0.3) * -h, h * 0.98, 0);
  const gills = new THREE.Mesh(new THREE.CircleGeometry(capR * 0.95, 28), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x3ad8a0, emissiveIntensity: 0.9, side: THREE.DoubleSide }));
  gills.rotation.x = Math.PI / 2;
  gills.position.y = -0.04 * capR;
  cap.add(gills);
  g.add(cap);
  // spots
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(capR * 0.06, 8, 6), emissive(0xc8fff0, 1.2));
    const a = R() * 6.28, r = capR * (0.2 + R() * 0.6);
    s.position.set(Math.cos(a) * r, 0.33 * capR - (r / capR) * 0.2 * capR, Math.sin(a) * r);
    cap.add(s);
  }
  k.add(g);
  const ph = R() * 10;
  k.onUpdate((t) => {
    const p = 0.75 + Math.sin(t * 0.7 + ph) * 0.3;
    gills.material.emissiveIntensity = p;
    cap.material.emissiveIntensity = p * 0.18;
  });
  return g;
}

export function grotto(k, s) {
  k.cave({ r: 11, h: 8, exits: [{ bearing: 90, w: 20, h: 4 }, { bearing: 180, w: 18, h: 3.4 }], seed: 7, mat: 'wetrock' });
  k.ground(50, { bump: 0.25, matName: 'ground' });
  k.stalactites([40, 70, 110][k.quality], 9, (x, z) => 8 * Math.sqrt(Math.max(0.05, 1 - (x * x + z * z) / 140)) + 0.5, { seed: 3, len: [0.4, 2.5] });
  const group = new THREE.Group();
  const spots = [[20, 6, 6.5, 2.6], [60, 7.5, 4.5, 2], [130, 6, 7, 3], [222, 6.5, 5.5, 2.3], [292, 8.2, 7.5, 3.2], [335, 6.5, 5.8, 2.6], [10, 3.5, 2.2, 0.9], [150, 4, 2.5, 1.1], [250, 7.2, 3.2, 1.2], [318, 4.6, 2.4, 0.9]];
  spots.forEach(([b, d, h, r], i) => group.add(giantMushroom(k, at(b, d), h, r, i + 2)));
  k.add(group);
  k.prop('mushrooms', group);
  // ring of small mushrooms around a pool
  const poolC = at(272, 4.2);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), mat('water'));
  pool.rotation.x = -Math.PI / 2;
  pool.position.copy(poolC).setY(0.06);
  k.add(pool);
  const ring = new THREE.Group();
  ring.add(pool);
  const small = emissive(0xe8fff4, 1.4, 0x101810);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const m = new THREE.Group();
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.16, 6), mat('paleStone'));
    st.position.y = 0.08;
    const cp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), small);
    cp.position.y = 0.15;
    m.add(st, cp);
    m.position.copy(poolC).add(new THREE.Vector3(Math.cos(a) * 1.45, 0, Math.sin(a) * 1.45));
    ring.add(m);
  }
  k.add(ring);
  k.prop('ring', ring);
  const key = new THREE.Group();
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 12), mat('iron'));
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), mat('iron'));
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = 0.15;
  const bit = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.015), mat('iron'));
  bit.position.set(0.23, -0.03, 0);
  key.add(bow, shaft, bit);
  key.rotation.x = -Math.PI / 2;
  key.position.copy(poolC).add(new THREE.Vector3(0.9, 0.07, 0.75));
  k.add(key);
  k.prop('key', key, { glint: true });
  // lights
  k.light(0x2affb0, 14, new THREE.Vector3(3, 4, -2), 16, { decay: 1.4 });
  k.light(0x40c8ff, 10, new THREE.Vector3(-4, 3, 3), 14, { decay: 1.4 });
  k.light(0x9affd0, 8, poolC.clone().setY(1.2), 6);
  k.add(new THREE.HemisphereLight(0x2a6a58, 0x0a1410, 0.8));
  k.light(0x60ffc0, 10, new THREE.Vector3(-5, 5, -5), 18, { decay: 1.3 });
  k.motes(260, new THREE.Vector3(0, 0, 0), new THREE.Vector3(18, 7, 18), { color: 0x9affd0, px: 2.2, speed: 0.08, opacity: 0.8 });
  k.scatterRocks(18, 4, 9, { seed: 21, avoid: [90, 180, 272], matName: 'wetrock' });
  return {
    camera: new THREE.Vector3(1, 1.65, 0.6),
    yaw: 270,
    fog: new THREE.FogExp2(0x03100c, 0.06),
    exposure: 1.1,
    alias: { key: 'ring' },
    sync(st) {
      key.visible = st.loc.key === 'grotto' || (st.loc.key === null && !st.flags.keyFound);
    },
  };
}

// ---------------------------------------------------------------------------
function gear(k, r, teeth, depth, matName = 'iron') {
  const s = new THREE.Shape();
  const N = teeth * 4;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const rr = i % 4 < 2 ? r : r * 0.86;
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * 0.2, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 });
  boxUV(geo, 0.8);
  return new THREE.Mesh(geo, mat(matName));
}

export function sluice(k) {
  k.cave({ r: 7, h: 5.5, exits: [{ bearing: 0, w: 22, h: 3.2 }], seed: 13, mat: 'rock' });
  k.ground(30, { bump: 0.1, matName: 'ground' });
  // great wheel facing north (toward the player), in front at bearing 180
  const wheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.08, 10, 48), mat('iron'));
  wheel.add(rim);
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 6), mat('iron'));
    sp.rotation.z = (i / 8) * Math.PI;
    wheel.add(sp);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.35, 6), mat('wood'));
    handle.rotation.x = Math.PI / 2;
    handle.position.set(Math.cos((i / 8) * Math.PI * 2) * 1.5, Math.sin((i / 8) * Math.PI * 2) * 1.5, 0.15);
    wheel.add(handle);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 16), mat('iron'));
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);
  const wheelHolder = new THREE.Group();
  wheelHolder.position.copy(at(180, 4.2, 1.9));
  wheelHolder.add(wheel);
  k.add(wheelHolder);
  const post = k.box(new THREE.Vector3(0.4, 1.9, 0.4), at(180, 4.5, 0.95), 'iron');
  void post;
  k.prop('wheel', wheelHolder);
  // gears behind the wheel
  const g1 = gear(k, 0.9, 16, 0.2);
  g1.position.copy(at(180, 5.4, 2.6));
  g1.position.x -= 1.4;
  const g2 = gear(k, 0.6, 11, 0.2);
  g2.position.copy(at(180, 5.4, 1.5));
  g2.position.x += 1.2;
  k.add(g1, g2);
  // pipes
  const pipeM = mat('iron');
  const pipes = [
    [new THREE.Vector3(-7, 3.5, 1), new THREE.Vector3(-3, 3.8, 3), new THREE.Vector3(-1, 2.8, 4.2), new THREE.Vector3(0, 1.9, 4.6)],
    [new THREE.Vector3(7, 1.0, 2), new THREE.Vector3(3, 1.2, 3.8), new THREE.Vector3(1, 1.9, 4.6)],
    [new THREE.Vector3(-6, 0.6, -3), new THREE.Vector3(-3, 0.6, 2), new THREE.Vector3(-2, 4, 4.5), new THREE.Vector3(2, 5, 5), new THREE.Vector3(7, 4, 0)],
  ];
  for (const pts of pipes) {
    const tube = new THREE.Mesh(boxUV(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.28, 12), 1), pipeM);
    k.add(tube);
    // flanges
    const c = new THREE.CatmullRomCurve3(pts);
    for (let i = 1; i < 6; i++) {
      const p = c.getPoint(i / 6), tng = c.getTangent(i / 6);
      const fl = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 6, 16), mat('bronze'));
      fl.position.copy(p);
      fl.lookAt(p.clone().add(tng));
      k.add(fl);
    }
  }
  // gauge on the wall (south-west)
  const gauge = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 32), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.4 }));
  face.rotation.x = Math.PI / 2;
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.04, 8, 32), mat('brass'));
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, 0.01), new THREE.MeshStandardMaterial({ color: 0x8a1010 }));
  needle.geometry.translate(0, 0.1, 0);
  needle.position.z = 0.04;
  const marks = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: gaugeTexture(), transparent: true }));
  marks.position.z = 0.035;
  gauge.add(face, bezel, marks, needle);
  gauge.position.copy(at(235, 3.9, 1.7));
  gauge.lookAt(0, 1.7, 0);
  k.add(gauge);
  k.prop('gauge', gauge);
  // drips
  k.motes(40, new THREE.Vector3(0, 0, 0), new THREE.Vector3(8, 5, 8), { color: 0xa0c0ff, px: 1.4, speed: 0.6, opacity: 0.35 });
  k.light(0x405060, 2, new THREE.Vector3(0, 4.5, 0), 10);
  let spin = 0, drained = 0, target = 0;
  return {
    camera: new THREE.Vector3(0, 1.65, 0.5),
    yaw: 180,
    fog: new THREE.FogExp2(0x020203, 0.14),
    exposure: 1.2,
    sync(s, animate) {
      target = s.flags.drained ? 1 : 0;
      if (!animate) drained = target;
      else if (target && drained < 1) spin = 6;
    },
    update(t, dt) {
      drained += (target - drained) * Math.min(1, dt * 0.8);
      spin *= Math.pow(0.6, dt);
      wheel.rotation.z -= spin * dt;
      g1.rotation.z += spin * dt * 0.7;
      g2.rotation.z -= spin * dt * 1.1;
      needle.rotation.z = 1.0 - drained * 2.0 + Math.sin(t * 9) * 0.01 * spin;
    },
  };
}

function gaugeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.strokeStyle = '#222';
  g.lineWidth = 3;
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 - 1.0 + (i / 10) * 2.0;
    g.beginPath();
    g.moveTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
    g.lineTo(64 + Math.cos(a) * 44, 64 + Math.sin(a) * 44);
    g.stroke();
  }
  g.fillStyle = '#222';
  g.font = 'bold 13px Georgia';
  g.textAlign = 'center';
  g.fillText('HIGH', 30, 40);
  g.fillText('LOW', 100, 40);
  g.fillText('CHAPEL', 64, 96);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
function stainedGlass() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 512, 0, 0);
  grd.addColorStop(0, '#0a3a2a');
  grd.addColorStop(1, '#4affb0');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 512);
  // fish
  g.fillStyle = '#b8ffd8';
  for (let i = 0; i < 7; i++) {
    const x = 50 + (i % 3) * 70, y = 420 - i * 50;
    g.beginPath();
    g.ellipse(x, y, 22, 10, -0.6, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x - 16, y + 12);
    g.lineTo(x - 30, y + 26);
    g.lineTo(x - 22, y + 4);
    g.fill();
  }
  // lantern at the top
  g.fillStyle = '#fff0b0';
  g.beginPath();
  g.ellipse(128, 70, 26, 36, 0, 0, Math.PI * 2);
  g.fill();
  // leading
  g.strokeStyle = '#05100c';
  g.lineWidth = 6;
  for (let i = 0; i < 14; i++) {
    g.beginPath();
    g.moveTo(Math.random() * 256, Math.random() * 512);
    g.lineTo(Math.random() * 256, Math.random() * 512);
    g.stroke();
  }
  g.lineWidth = 10;
  g.strokeRect(0, 0, 256, 512);
  g.beginPath();
  g.moveTo(128, 0);
  g.lineTo(128, 512);
  g.moveTo(0, 256);
  g.lineTo(256, 256);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function chapel(k) {
  const FLOOR = -3;
  // nave runs east (+x) from the entry platform at the west end
  k.box(new THREE.Vector3(22, 0.2, 12), new THREE.Vector3(2, FLOOR - 0.1, 0), 'ashlar', { tile: 2.5 });
  // entry platform
  k.box(new THREE.Vector3(3, 3, 12), new THREE.Vector3(-7.5, FLOOR + 1.5, 0), 'ashlar', { tile: 2 });
  // walls
  const wallH = 14;
  k.box(new THREE.Vector3(0.6, wallH, 12), new THREE.Vector3(13, FLOOR + wallH / 2, 0), 'ashlar', { tile: 2.5 }); // east
  k.box(new THREE.Vector3(0.6, wallH, 12), new THREE.Vector3(-9, FLOOR + wallH / 2, 0), 'ashlar', { tile: 2.5 }); // west
  k.box(new THREE.Vector3(22, wallH, 0.6), new THREE.Vector3(2, FLOOR + wallH / 2, 6), 'ashlar', { tile: 2.5 }); // south
  // north wall with a door near the platform
  k.box(new THREE.Vector3(13, wallH, 0.6), new THREE.Vector3(5.5 + 1.5, FLOOR + wallH / 2, -6), 'ashlar', { tile: 2.5 });
  k.box(new THREE.Vector3(3, wallH, 0.6), new THREE.Vector3(-7.5, FLOOR + wallH / 2, -6), 'ashlar', { tile: 2.5 });
  const doorWall = k.archWall(3.5, wallH, 1.8, 2.8, 0.6, 'ashlar', { tile: 2.5 });
  doorWall.position.set(-4.25, FLOOR, -6);
  k.add(doorWall);
  const doorDark = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.8), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  doorDark.position.set(-4.25, FLOOR + 1.4, -6.4);
  k.add(doorDark);
  // vaulted ceiling
  const vault = new THREE.Mesh(boxUV(new THREE.CylinderGeometry(6, 6, 22, 24, 1, true, Math.PI / 2, Math.PI), 2.5), mat('ashlar').clone());
  vault.material.userData = {};
  vault.material.side = THREE.BackSide;
  vault.rotation.z = Math.PI / 2;
  vault.position.set(2, FLOOR + wallH, 0);
  k.add(vault);
  // pillars
  for (let x = -4; x <= 10; x += 3.5) for (const z of [-4.3, 4.3]) k.pillar(new THREE.Vector3(x, FLOOR, z), wallH, 0.4);
  // pews
  for (let x = -3; x <= 7; x += 1.4)
    for (const z of [-2.2, 2.2]) {
      k.box(new THREE.Vector3(0.5, 0.12, 2.6), new THREE.Vector3(x, FLOOR + 0.5, z), 'paleStone');
      k.box(new THREE.Vector3(0.1, 0.6, 2.6), new THREE.Vector3(x + 0.25, FLOOR + 0.8, z), 'paleStone');
    }
  // altar: open clam
  const altar = new THREE.Group();
  altar.position.set(10.5, FLOOR, 0);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.1, 1.0, 20), mat('paleStone'));
  base.position.y = 0.5;
  const shellGeo = new THREE.SphereGeometry(1.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const sp = shellGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), z = sp.getZ(i);
    const a = Math.atan2(z, x);
    sp.setY(i, sp.getY(i) * 0.45 * (1 + Math.abs(Math.sin(a * 6)) * 0.12));
  }
  shellGeo.computeVertexNormals();
  const lower = new THREE.Mesh(shellGeo, mat('paleStone', { side: THREE.DoubleSide }));
  lower.rotation.x = Math.PI;
  lower.position.y = 1.55;
  const upper = new THREE.Mesh(shellGeo, mat('paleStone', { side: THREE.DoubleSide }));
  upper.position.set(0.6, 1.6, 0);
  upper.rotation.z = 1.1;
  altar.add(base, lower, upper);
  k.add(altar);
  k.prop('altar', altar);
  const pearl = pearlModel();
  pearl.scale.setScalar(1.6);
  pearl.position.set(10.5, FLOOR + 1.65, 0);
  k.add(pearl);
  k.prop('pearl', pearl, { glint: true });
  const pearlGlow = k.glow(new THREE.Vector3(10.5, FLOOR + 1.7, 0), 1.2, 'rgba(200,230,255,1)', 0.6);
  // green window high on the east wall
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5), new THREE.MeshStandardMaterial({ map: stainedGlass(), emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 }));
  win.material.emissiveMap = win.material.map;
  win.material.emissiveIntensity = 1.6;
  win.position.set(12.65, FLOOR + 8.5, 0);
  win.rotation.y = -Math.PI / 2;
  k.add(win);
  k.prop('window', win);
  const spot = new THREE.SpotLight(0x5affb0, 160, 30, 0.6, 0.7, 1.5);
  spot.position.set(12, FLOOR + 9, 0);
  spot.target.position.set(0, FLOOR, 0);
  k.add(spot, spot.target);
  // candles on the platform
  for (const z of [-2.5, 2.5]) {
    const holder = k.lathe([[0, 0], [0.18, 0], [0.06, 0.1], [0.05, 1.1], [0.16, 1.2], [0, 1.2]], 'iron', 12);
    holder.position.set(-6.6, 0, z);
    k.add(holder);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 10), new THREE.MeshStandardMaterial({ color: 0xf0e6d0, roughness: 0.6 }));
    candle.position.set(-6.6, 1.32, z);
    k.add(candle);
    k.flame(new THREE.Vector3(-6.6, 1.46, z), 0.5, { intensity: 5, distance: 9 });
  }
  // water
  const water = k.water(22, 12, new THREE.Vector3(2, -0.2, 0));
  water.material.color.set(0x020806);
  water.material.transparent = true;
  water.material.opacity = 0.96;
  k.motes(120, new THREE.Vector3(2, FLOOR, 0), new THREE.Vector3(20, 12, 10), { color: 0xb0ffd8, px: 1.6, speed: 0.04, opacity: 0.4 });
  for (let x = -2.25; x <= 10; x += 3.5)
    for (const z of [-3.7, 3.7]) {
      const lamp = k.lanternModel({ lit: true });
      lamp.scale.setScalar(1.4);
      lamp.position.set(x, 1.6, z);
      k.add(lamp);
      k.flame(new THREE.Vector3(x, 1.85, z), 0.45, { intensity: 7, distance: 10 });
    }
  k.add(new THREE.HemisphereLight(0x3a6a58, 0x0a100c, 0.8));
  let level = 0, target = 0;
  return {
    camera: new THREE.Vector3(-7.2, 1.65, 0),
    yaw: 90,
    entry: { bellhall: 90 },
    fog: new THREE.FogExp2(0x020806, 0.035),
    exposure: 1.1,
    alias: { pearl: 'altar' },
    sync(s, animate) {
      target = s.flags.drained ? 1 : 0;
      if (!animate) level = target;
    },
    update(t, dt) {
      level += (target - level) * Math.min(1, dt * 0.35);
      water.position.y = -0.2 - level * 3.1;
      water.visible = level < 0.995;
      pearlGlow.position.y = level > 0.9 ? FLOOR + 1.7 : -0.1;
      pearlGlow.material.opacity = pearl.visible ? (level > 0.9 ? 0.5 : 0.35 + Math.sin(t * 1.5) * 0.1) : 0;
      pearlGlow.scale.setScalar(level > 0.9 ? 1.0 : 1.6);
    },
  };
}
