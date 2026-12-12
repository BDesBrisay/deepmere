import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, at, boxUV, rad, emissive, seeded, fbm } from '../engine/kit.js';
import { bellModel, crownModel, astrolabeModel } from './treasures.js';
import { TREASURES } from '../game/world.js';

// ---------------------------------------------------------------------------
export function bellhall(k) {
  const R = 5.5, TOP = 46;
  const wall = new THREE.Mesh(boxUV(new THREE.CylinderGeometry(R, R, TOP, 40, 10, true), 2.2), mat('ashlar').clone());
  wall.material.userData = {};
  wall.material.side = THREE.BackSide;
  wall.position.y = TOP / 2;
  k.add(wall);
  k.box(new THREE.Vector3(12, 0.2, 12), new THREE.Vector3(0, -0.1, 0), 'ashlar', { tile: 2 });
  // south arch back to the chapel
  const arch = k.archWall(3.4, 4.2, 1.8, 2.8, 0.8, 'ashlar');
  arch.position.set(0, 0, R - 0.2);
  k.add(arch);
  const dark = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.8), new THREE.MeshBasicMaterial({ color: 0x020504 }));
  dark.position.set(0, 1.4, R + 0.2);
  dark.rotation.y = Math.PI;
  k.add(dark);
  // ledges ringing the shaft
  for (let y = 7; y < TOP; y += 7) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R - 0.15, 0.22, 6, 48), mat('ashlar'));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    k.add(ring);
  }
  // Bells hanging at many heights
  const bells = new THREE.Group();
  const Rn = seeded(77);
  const bronze = mat('bronze', { color: 0x9a7040, side: THREE.DoubleSide });
  const bellGeo = new THREE.LatheGeometry(
    [[0, 1.0], [0.25, 1.0], [0.38, 0.92], [0.42, 0.7], [0.46, 0.4], [0.58, 0.12], [0.66, 0.02], [0.64, 0]].map(([x, y]) => new THREE.Vector2(x, y)),
    24
  );
  const chainGeos = [];
  for (let i = 0; i < 16; i++) {
    const s = 0.7 + Rn() * 2.4;
    const a = Rn() * Math.PI * 2, d = Math.sqrt(Rn()) * (R - 1.2 - s * 0.4);
    const y = (i < 4 ? 3.2 + i * 1.6 : 7) + Rn() * (i < 4 ? 1 : TOP - 14);
    const b = new THREE.Mesh(bellGeo, bronze);
    b.scale.setScalar(s);
    b.position.set(Math.cos(a) * d, y, Math.sin(a) * d);
    const cloth = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 8, 6), mat('cloth'));
    cloth.position.y = 0.1 * s;
    cloth.scale.set(1, 1.5, 1);
    b.add(cloth);
    b.userData.ph = Rn() * 6;
    bells.add(b);
    const c = new THREE.CylinderGeometry(0.03, 0.03, TOP - y - s, 4);
    c.translate(b.position.x, y + s + (TOP - y - s) / 2, b.position.z);
    chainGeos.push(c.toNonIndexed());
  }
  k.add(bells);
  const chains = new THREE.Mesh(mergeGeometries(chainGeos), mat('iron'));
  k.add(chains);
  k.prop('bells', bells);
  // lectern with the hymnal and the silver bell
  const lectern = new THREE.Group();
  lectern.position.set(0, 0, -1.4);
  const post = k.lathe([[0, 0], [0.35, 0], [0.12, 0.15], [0.08, 1.0], [0.15, 1.1], [0, 1.1]], 'wood', 12);
  const deskG = boxUV(new THREE.BoxGeometry(0.9, 0.06, 0.6), 0.6);
  const desk = new THREE.Mesh(deskG, mat('wood'));
  desk.position.y = 1.15;
  desk.rotation.x = 0.35;
  lectern.add(post, desk);
  const book = new THREE.Group();
  for (const side of [-1, 1]) {
    const pg = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.46, 6, 1), new THREE.MeshStandardMaterial({ map: pageTexture(side), roughness: 0.9 }));
    const p = pg.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((Math.abs(p.getX(i)) / 0.34) * Math.PI * 0.5) * 0.03);
    pg.geometry.computeVertexNormals();
    pg.position.x = side * 0.17;
    pg.rotation.y = side * -0.08;
    book.add(pg);
  }
  book.position.set(0, 1.2, 0.02);
  book.rotation.x = -Math.PI / 2 + 0.35;
  lectern.add(book);
  lectern.rotation.y = Math.PI; // faces the player (south)
  k.add(lectern);
  k.prop('hymnal', lectern);
  const bell = bellModel();
  bell.scale.setScalar(0.9);
  bell.position.set(0.32, 1.27, -1.42);
  bell.rotation.z = 0.2;
  k.add(bell);
  k.prop('bell', bell, { glint: true });
  // candles flanking the lectern
  for (const x of [-0.9, 0.9]) {
    const st = k.lathe([[0, 0], [0.16, 0], [0.05, 0.1], [0.04, 1.3], [0.12, 1.36], [0, 1.36]], 'brass', 12);
    st.position.set(x, 0, -1.6);
    k.add(st);
    const cdl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.3, 10), new THREE.MeshStandardMaterial({ color: 0xf0e6d0 }));
    cdl.position.set(x, 1.51, -1.6);
    k.add(cdl);
    k.flame(new THREE.Vector3(x, 1.67, -1.6), 0.5, { intensity: 5, distance: 9 });
  }
  // cold light falling from the top of the shaft
  const spot = new THREE.SpotLight(0x8aa8d8, 400, 60, 0.28, 0.8, 1.2);
  spot.position.set(0, TOP - 2, 0);
  spot.target.position.set(0, 0, 0);
  k.add(spot, spot.target);
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 3.2, TOP, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x6080b0, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  shaft.position.y = TOP / 2;
  shaft.raycast = () => {};
  k.add(shaft);
  k.motes(220, new THREE.Vector3(0, 0, 0), new THREE.Vector3(7, 30, 7), { color: 0xd8e4ff, px: 1.6, speed: 0.05, opacity: 0.5 });
  k.add(new THREE.HemisphereLight(0x405070, 0x080604, 0.4));
  let ring = 0;
  return {
    camera: new THREE.Vector3(0, 1.65, 3.4),
    yaw: 0,
    pitch: 10,
    fog: new THREE.FogExp2(0x05070c, 0.03),
    pitchMax: 82,
    exposure: 1.1,
    ringBell() {
      ring = 1;
    },
    update(t, dt) {
      ring *= Math.pow(0.5, dt);
      bells.children.forEach((b) => {
        b.rotation.z = Math.sin(t * 0.5 + b.userData.ph) * 0.01 + Math.sin(t * 9 + b.userData.ph) * ring * 0.03;
      });
    },
  };
}

function pageTexture(side) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 170;
  const g = c.getContext('2d');
  g.fillStyle = '#d8ccb0';
  g.fillRect(0, 0, 128, 170);
  g.fillStyle = '#3a2a1a';
  for (let i = 0; i < 16; i++) {
    const w = 60 + ((i * 37) % 40);
    g.fillRect(14, 16 + i * 9, w, 3);
  }
  if (side > 0) {
    g.fillStyle = '#7a1a10';
    g.fillRect(14, 16 + 9 * 9 + 5, 90, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
function cliff(k, x, { seed = 1, len = 80, h = 90, y0 = -60 } = {}) {
  const geo = new THREE.PlaneGeometry(len, h, [40, 60, 80][k.quality], [40, 60, 80][k.quality]);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i);
    const d = fbm(u * 0.05 + seed, v * 0.05, seed, 5) * 6 + fbm(u * 0.3, v * 0.3, seed + 4, 3) * 1.2;
    p.setXYZ(i, d, v, u);
  }
  boxUV(geo, 4);
  const m = new THREE.Mesh(geo, mat('wetrock').clone());
  m.material.userData = {};
  m.material.side = THREE.DoubleSide;
  m.position.set(x, y0 + h / 2, -len / 2 + 10);
  if (x > 0) m.rotation.y = Math.PI;
  k.add(m);
  return m;
}

export function bridge(k) {
  cliff(k, -11, { seed: 3 });
  cliff(k, 11, { seed: 9 });
  // bridge deck, slightly arched
  const L = 44;
  const geo = new THREE.BoxGeometry(3, 0.8, L, 1, 1, 40);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    p.setY(i, p.getY(i) + Math.cos((z / L) * Math.PI) * 1.2 - 1.2);
  }
  geo.translate(0, -0.4, -L / 2 + 2);
  boxUV(geo, 2);
  const deck = new THREE.Mesh(geo, mat('ashlar'));
  k.add(deck);
  // underside arch ribs
  for (let z = -2; z > -L; z -= 6) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(4, 0.4, 6, 20, Math.PI), mat('ashlar'));
    rib.rotation.y = Math.PI / 2;
    rib.position.set(0, -4.6, z);
    k.add(rib);
  }
  // south gateway (behind)
  const sg = k.archWall(10, 9, 3.2, 5, 1.5, 'ashlar');
  sg.position.set(0, -0.5, 3.5);
  k.add(sg);
  // north gateway
  const ng = k.archWall(10, 9, 3.2, 5, 1.5, 'ashlar');
  ng.position.set(0, -0.5, -L + 1);
  k.add(ng);
  k.flame(new THREE.Vector3(-1.9, 2.4, -L + 1.8), 1.4, { intensity: 16, distance: 18 });
  k.flame(new THREE.Vector3(1.9, 2.4, -L + 1.8), 1.4, { intensity: 16, distance: 18 });
  k.glow(new THREE.Vector3(0, 2, -L - 1), 6, 'rgba(255,190,110,1)', 0.4);
  k.flame(new THREE.Vector3(-1.9, 2.4, 2.6), 1.2, { intensity: 10, distance: 12 });
  k.flame(new THREE.Vector3(1.9, 2.4, 2.6), 1.2, { intensity: 10, distance: 12 });
  k.prop('chasm', cliff.last || deck);
  // the river glow far below + mist layers
  k.light(0x3a7aff, 60, new THREE.Vector3(0, -40, -18), 80, { decay: 1 });
  const mistTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    for (let i = 0; i < 40; i++) {
      const x = Math.random() * 128, y = Math.random() * 128, r = 10 + Math.random() * 30;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,0.25)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  })();
  const mists = [];
  for (const [y, o] of [[-10, 0.35], [-20, 0.5], [-32, 0.6]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(30, 90), new THREE.MeshBasicMaterial({ map: mistTex.clone(), color: 0x6a8ab8, transparent: true, opacity: o, depthWrite: false }));
    m.material.map.repeat.set(2, 6);
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, y, -20);
    m.raycast = () => {};
    k.add(m);
    mists.push(m);
  }
  const chasmHit = new THREE.Mesh(new THREE.PlaneGeometry(20, 60), new THREE.MeshBasicMaterial({ visible: false }));
  chasmHit.rotation.x = -Math.PI / 2;
  chasmHit.position.set(0, -12, -20);
  k.add(chasmHit);
  k.prop('chasm', chasmHit);
  k.motes(150, new THREE.Vector3(0, -30, -20), new THREE.Vector3(18, 34, 44), { color: 0xa0c8ff, px: 2.2, speed: 0.12, opacity: 0.5 });

  // The Old Eft
  const eft = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ map: mat('rock').map, color: 0xd8c0b4, roughness: 0.45, metalness: 0, emissive: 0x1a1210, emissiveIntensity: 0.2, normalMap: mat('wetrock').normalMap, normalScale: new THREE.Vector2(0.4, 0.4) });
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.6, 0.2, 6), new THREE.Vector3(0.3, 0.5, 2.5), new THREE.Vector3(0, 0.9, -0.5), new THREE.Vector3(-0.4, 0.8, -3.5), new THREE.Vector3(0.6, 0.5, -6.5),
  ]);
  const segs = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const pnt = spine.getPoint(u);
    const r = 0.25 + Math.sin(Math.min(1, u * 1.25) * Math.PI) * 1.1 * (u > 0.8 ? 0.85 : 1);
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
    s.position.copy(pnt);
    s.scale.set(r * 1.25, r * 0.7, r * 0.95);
    eft.add(s);
    segs.push({ s, base: s.scale.clone(), u });
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), skin);
  head.scale.set(1.15, 0.5, 1.4);
  head.position.set(0.7, 0.55, -7.6);
  eft.add(head);
  // gills like frills
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.9, 6), new THREE.MeshStandardMaterial({ color: 0xc86a6a, roughness: 0.6, emissive: 0x401010 }));
      f.position.set(0.7 + side * 1.0, 0.7 + i * 0.12, -6.8 + i * 0.25);
      f.rotation.z = side * -1.2;
      f.rotation.x = 0.3;
      eft.add(f);
    }
  }
  // legs
  for (const [x, z] of [[-1.4, -3.8], [1.5, -3.2], [-1.4, 2.4], [1.4, 3.0]]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.2, 4, 8), skin);
    leg.position.set(x, 0.1, z);
    leg.rotation.z = Math.sign(x) * 1.2;
    eft.add(leg);
  }
  // tail curling over the edge
  const tail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.6, 0.2, 6), new THREE.Vector3(-1.8, -0.2, 8), new THREE.Vector3(-2.6, -2.2, 8.6), new THREE.Vector3(-2.4, -4.5, 7.5)]), 20, 0.3, 8), skin);
  eft.add(tail);
  eft.position.set(0, 0.25, -16);
  k.add(eft);
  k.prop('eft', eft);

  k.add(new THREE.HemisphereLight(0x4a6a9a, 0x0a0c10, 0.9));
  k.light(0xffc080, 14, new THREE.Vector3(2.5, 4, -10), 16, { decay: 1.3 });
  k.light(0x80a8ff, 10, new THREE.Vector3(-3, -2, -18), 20, { decay: 1.2 });
  const moon = new THREE.DirectionalLight(0x8aa8e0, 0.8);
  moon.position.set(-5, 20, 5);
  k.add(moon);
  let gone = 0, target = 0;
  return {
    camera: new THREE.Vector3(0, 1.65, 0),
    yaw: 0,
    fog: new THREE.FogExp2(0x060a12, 0.03),
    pitchMin: -75,
    exposure: 1.15,
    sync(s, animate) {
      target = s.flags.eft ? 1 : 0;
      if (!animate) gone = target;
    },
    update(t, dt) {
      gone += (target - gone) * Math.min(1, dt * 0.4);
      const breathe = Math.sin(t * 0.9) * 0.04;
      for (const g of segs) g.s.scale.set(g.base.x * (1 + breathe), g.base.y * (1 + breathe * 1.4), g.base.z);
      eft.position.x = gone * 9;
      eft.position.y = 0.25 - gone * gone * 30;
      eft.rotation.z = -gone * 0.9;
      eft.visible = gone < 0.98;
      head.rotation.y = Math.sin(t * 0.3) * 0.05 + gone * 0.6;
      mists.forEach((m, i) => (m.material.map.offset.y = t * 0.004 * (i + 1)));
    },
  };
}

// ---------------------------------------------------------------------------
function muralTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 300);
  sky.addColorStop(0, '#0b1430');
  sky.addColorStop(1, '#a8604a');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 300);
  // mountains
  g.fillStyle = '#1a2238';
  g.beginPath();
  g.moveTo(0, 300);
  for (let x = 0; x <= 1024; x += 32) g.lineTo(x, 180 + Math.sin(x * 0.013) * 50 + Math.sin(x * 0.041) * 22);
  g.lineTo(1024, 300);
  g.fill();
  // lake
  const lake = g.createLinearGradient(0, 300, 0, 512);
  lake.addColorStop(0, '#2a3a5a');
  lake.addColorStop(1, '#070b14');
  g.fillStyle = lake;
  g.fillRect(0, 300, 1024, 212);
  // stars
  g.fillStyle = '#ffe8b0';
  for (let i = 0; i < 80; i++) g.fillRect(Math.random() * 1024, Math.random() * 160, 2, 2);
  // shore & cairn
  g.fillStyle = '#20180f';
  g.beginPath();
  g.moveTo(0, 512);
  g.lineTo(0, 400);
  g.quadraticCurveTo(400, 360, 1024, 420);
  g.lineTo(1024, 512);
  g.fill();
  g.fillStyle = '#3a3028';
  g.beginPath();
  g.ellipse(560, 392, 46, 26, 0, 0, Math.PI * 2);
  g.fill();
  // procession of lantern-bearers
  for (let i = 0; i < 12; i++) {
    const x = 120 + i * 36, y = 410 - i * 1.5;
    g.fillStyle = '#0d0a08';
    g.fillRect(x, y - 22, 8, 22);
    g.beginPath();
    g.arc(x + 4, y - 26, 5, 0, Math.PI * 2);
    g.fill();
    const grd = g.createRadialGradient(x + 12, y - 30, 0, x + 12, y - 30, 12);
    grd.addColorStop(0, 'rgba(255,200,110,1)');
    grd.addColorStop(1, 'rgba(255,200,110,0)');
    g.fillStyle = grd;
    g.fillRect(x, y - 44, 24, 28);
  }
  // mosaic grout
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = 1;
  for (let x = 0; x < 1024; x += 8) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 512);
    g.stroke();
  }
  for (let y = 0; y < 512; y += 8) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(1024, y);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function observatory(k) {
  const R = 10, WALL = 7;
  k.box(new THREE.Vector3(24, 0.2, 24), new THREE.Vector3(0, -0.1, 0), 'ashlar', { tile: 2 });
  // inlaid compass rose in the floor
  const rose = new THREE.Mesh(new THREE.CircleGeometry(3.2, 64), new THREE.MeshStandardMaterial({ map: roseTexture(), roughness: 0.4, metalness: 0.6 }));
  rose.rotation.x = -Math.PI / 2;
  rose.position.y = 0.005;
  k.add(rose);
  // walls with arches: south (bridge), west (forge)
  const wall = new THREE.Mesh(boxUV(new THREE.CylinderGeometry(R, R, WALL, 64, 2, true), 2), mat('ashlar').clone());
  wall.material.userData = {};
  wall.material.side = THREE.BackSide;
  wall.position.y = WALL / 2;
  k.add(wall);
  for (const b of [180, 270]) {
    const a = k.archWall(4, WALL, 2.4, 3.4, 1.2, 'ashlar');
    a.position.copy(at(b, R - 0.3));
    a.rotation.y = -rad(b);
    k.add(a);
    const d = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.4), new THREE.MeshBasicMaterial({ color: b === 270 ? 0x1a0602 : 0x02040a }));
    d.position.copy(at(b, R + 0.4, 1.7));
    d.rotation.y = -rad(b) + Math.PI;
    k.add(d);
  }
  k.glow(at(270, R + 0.2, 1.5), 3, 'rgba(255,90,30,1)', 0.35);
  // dome
  const dome = new THREE.Mesh(boxUV(new THREE.SphereGeometry(R, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), 2), mat('bronze', { color: 0x7a4a2a, side: THREE.BackSide, roughness: 0.7 }));
  dome.position.y = WALL;
  k.add(dome);
  // ribs
  for (let i = 0; i < 12; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(R - 0.1, 0.12, 6, 32, Math.PI / 2), mat('brass'));
    rib.rotation.y = (i / 12) * Math.PI * 2;
    rib.position.y = WALL;
    k.add(rib);
  }
  // pinholes: a false sky
  const N = [900, 1600, 2400][k.quality];
  const pos = new Float32Array(N * 3);
  const sz = new Float32Array(N);
  const rr = seeded(31);
  for (let i = 0; i < N; i++) {
    const u = rr() * Math.PI * 2, v = Math.acos(1 - rr() * 0.92);
    pos[i * 3] = Math.sin(v) * Math.cos(u) * (R - 0.15);
    pos[i * 3 + 1] = Math.cos(v) * (R - 0.15) + WALL;
    pos[i * 3 + 2] = Math.sin(v) * Math.sin(u) * (R - 0.15);
    sz[i] = rr();
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('seed', new THREE.BufferAttribute(sz, 1));
  const starM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { t: { value: 0 }, px: { value: Math.min(2, devicePixelRatio) } },
    vertexShader: `attribute float seed; uniform float t, px; varying float a; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; gl_PointSize = px*(1.5+seed*seed*4.0); a = 0.5+0.5*sin(t*(0.5+seed*2.0)+seed*50.0); }`,
    fragmentShader: `varying float a; void main(){ float d=length(gl_PointCoord-0.5); gl_FragColor=vec4(vec3(1.0,0.85,0.6)*2.0, smoothstep(0.5,0.0,d)*(0.4+0.6*a)); }`,
  });
  const stars = new THREE.Points(sg, starM);
  stars.raycast = () => {};
  k.add(stars);
  k.onUpdate((t) => (starM.uniforms.t.value = t));
  // mural above the south arch
  const mg = new THREE.PlaneGeometry(10, 3.1, 24, 1);
  const mp = mg.attributes.position;
  for (let i = 0; i < mp.count; i++) {
    const x = mp.getX(i);
    mp.setZ(i, -(R - 0.35 - Math.sqrt((R - 0.35) ** 2 - x * x)));
  }
  mg.computeVertexNormals();
  const mural = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ map: muralTexture(), roughness: 0.55, metalness: 0.15 }));
  mural.position.set(0, 5.25, R - 0.35);
  mural.rotation.y = Math.PI;
  k.add(mural);
  const frame = new THREE.Mesh(new THREE.TorusGeometry(R - 0.3, 0.08, 6, 64, Math.PI / 3.2), mat('brass'));
  frame.rotation.set(Math.PI / 2, 0, Math.PI / 2 - Math.PI / 6.4);
  frame.position.y = 3.65;
  k.add(frame);
  const frame2 = frame.clone();
  frame2.position.y = 6.85;
  k.add(frame2);
  k.prop('mural', mural);
  // lamps lighting the mural
  for (const b of [148, 212]) k.flame(at(b, R - 0.6, 3.0), 0.9, { intensity: 14, distance: 12 });
  for (const b of [30, 90, 330, 250, 290]) k.flame(at(b, R - 0.6, 3.0), 0.9, { intensity: 8, distance: 10 });
  // central astrolabe
  const ped = new THREE.Group();
  const column = k.lathe([[0, 0], [0.8, 0], [0.7, 0.2], [0.35, 0.4], [0.28, 1.1], [0.5, 1.25], [0, 1.25]], 'paleStone', 32);
  ped.add(column);
  const rings = [];
  const ringsG = new THREE.Group();
  ringsG.position.y = 2.25;
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.95 - i * 0.18, 0.035, 8, 64), mat('brass'));
    r.userData.axis = new THREE.Vector3(Math.sin(i * 1.3), Math.cos(i * 0.7), Math.sin(i * 2.1)).normalize();
    r.userData.lock = new THREE.Euler(i * 0.5, i * 0.25, 0);
    // engraved stars on rings
    for (let j = 0; j < 6; j++) {
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.035), emissive(0xffe0a0, 1.5));
      const a = (j / 6) * Math.PI * 2;
      s.position.set(Math.cos(a) * (0.95 - i * 0.18), Math.sin(a) * (0.95 - i * 0.18), 0);
      r.add(s);
    }
    ringsG.add(r);
    rings.push(r);
  }
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8), mat('brass'));
  arm.position.y = 1.65;
  ped.add(arm, ringsG);
  k.add(ped);
  k.prop('pedestal', ped);
  const disc = astrolabeModel();
  disc.scale.setScalar(1.6);
  disc.position.set(0, 2.25, 0);
  k.add(disc);
  k.prop('astrolabe', disc, { glint: true });
  const spot = new THREE.SpotLight(0xffd8a0, 60, 14, 0.4, 0.6, 1.4);
  spot.position.set(0, 9, 2);
  spot.target.position.set(0, 2, 0);
  k.add(spot, spot.target);
  // floor iris
  const iris = new THREE.Group();
  iris.position.set(0, 0.02, -3.8);
  const shape = (side) => {
    const s = new THREE.Shape();
    s.moveTo(-1.6, 0);
    s.quadraticCurveTo(0, side * 1.6, 1.6, 0);
    s.lineTo(-1.6, 0);
    const g = new THREE.ShapeGeometry(s, 16);
    g.rotateX(-Math.PI / 2);
    boxUV(g, 1.5);
    return new THREE.Mesh(g, mat('bronze', { color: 0x8a6a40 }));
  };
  const lidA = shape(1), lidB = shape(-1);
  iris.add(lidA, lidB);
  const pit = new THREE.Mesh(new THREE.CircleGeometry(1.5, 32), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  pit.scale.z = 0.55;
  pit.rotation.x = -Math.PI / 2;
  pit.position.y = -0.005;
  iris.add(pit);
  const pitGlow = k.glow(new THREE.Vector3(0, 0.3, -3.8), 3, 'rgba(255,200,120,1)', 0);
  k.add(iris);
  k.add(new THREE.HemisphereLight(0x5a4030, 0x0a0806, 0.5));
  k.motes(140, new THREE.Vector3(0, 0, 0), new THREE.Vector3(16, 9, 16), { color: 0xffd8a0, px: 1.6, speed: 0.04, opacity: 0.45 });

  let open = 0, target = 0, facing = 0;
  return {
    camera: new THREE.Vector3(0, 1.65, 5),
    yaw: 0,
    entry: { heart: 0 },
    fog: new THREE.FogExp2(0x0a0604, 0.02),
    exposure: 1.05,
    alias: { astrolabe: 'pedestal' },
    sync(s, animate) {
      target = s.flags.aligned ? 1 : 0;
      if (!animate) open = target;
      disc.visible = s.loc.astrolabe === 'observatory' || (s.loc.astrolabe === null && !s.flags.aligned);
    },
    update(t, dt, world) {
      open += (target - open) * Math.min(1, dt * 0.8);
      facing = world.look.bearing;
      const near = Math.abs(((facing - 180 + 540) % 360) - 180) < 35;
      rings.forEach((r, i) => {
        if (open > 0.01) {
          r.rotation.x += (r.userData.lock.x - r.rotation.x) * Math.min(1, dt * 3);
          r.rotation.y += (r.userData.lock.y - r.rotation.y) * Math.min(1, dt * 3);
        } else {
          r.rotateOnAxis(r.userData.axis, dt * (0.15 + i * 0.07) * (near ? 0.3 : 1));
        }
      });
      disc.position.y = 2.25 + open * 0.35 + Math.sin(t * 1.2) * 0.03 * open;
      disc.rotation.y = t * 0.3;
      lidA.position.z = -open * 1.4;
      lidB.position.z = open * 1.4;
      pitGlow.material.opacity = open * 0.45;
    },
  };
}

function roseTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#5a4630';
  g.fillRect(0, 0, 512, 512);
  g.translate(256, 256);
  g.strokeStyle = '#c9a86a';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(0, 0, 240, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 200, 0, Math.PI * 2);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    g.save();
    g.rotate((i * Math.PI) / 4);
    g.fillStyle = i % 2 ? '#8a6a40' : '#e0c080';
    g.beginPath();
    g.moveTo(0, -(i % 2 ? 150 : 230));
    g.lineTo(22, 0);
    g.lineTo(-22, 0);
    g.fill();
    g.restore();
  }
  // Mark the south (the Mere) with a little wave glyph: "toward the waters"
  g.fillStyle = '#e0c080';
  g.font = 'bold 34px Georgia';
  g.textAlign = 'center';
  g.fillText('≈', 0, 224);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------
export function forge(k) {
  k.cave({ r: 7.5, h: 5.5, exits: [{ bearing: 90, w: 18, h: 3.2 }], seed: 21, mat: 'rock', rough: 0.8 });
  k.ground(30, { bump: 0.06, matName: 'ashlar', tile: 2 });
  // hearth (west)
  const hearth = new THREE.Group();
  hearth.position.copy(at(270, 4.6));
  hearth.rotation.y = -rad(270);
  const front = k.archWall(4, 2.6, 2.2, 1.6, 1.6, 'ashlar');
  front.rotation.y = Math.PI;
  hearth.add(front);
  const back = new THREE.Mesh(new THREE.BoxGeometry(4, 2.6, 0.3), mat('ashlar'));
  back.position.set(0, 1.3, -0.9);
  hearth.add(back);
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.4, 2.6, 4, 1, true), mat('iron', { side: THREE.DoubleSide }));
  hood.rotation.y = Math.PI / 4;
  hood.position.y = 3.9;
  hearth.add(hood);
  const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 3, 4, 1, true), mat('iron'));
  flue.rotation.y = Math.PI / 4;
  flue.position.y = 6.4;
  hearth.add(flue);
  // embers
  const emberM = new THREE.MeshStandardMaterial({ color: 0x100500, emissive: 0xff3a08, emissiveIntensity: 0.8, roughness: 1 });
  for (let i = 0; i < 26; i++) {
    const e = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + Math.random() * 0.08), emberM);
    e.position.set((Math.random() - 0.5) * 1.8, 0.08, -0.3 + (Math.random() - 0.5) * 0.9);
    hearth.add(e);
  }
  k.add(hearth);
  const emberLight = k.light(0xff5a18, 9, at(270, 3.6, 0.9), 12, { flicker: 0.3, decay: 1.4 });
  k.torch(at(20, 6.4, 2.1), 20 + 180);
  k.add(new THREE.HemisphereLight(0x5a3a2a, 0x0a0604, 0.6));
  const emberGlow = k.glow(at(270, 4.4, 0.4), 1.4, 'rgba(255,80,20,1)', 0.2);
  k.onUpdate((t) => {
    emberM.emissiveIntensity = 0.7 + Math.sin(t * 0.9) * 0.25 + Math.sin(t * 2.3) * 0.1;
  });
  // anvil
  const anvil = new THREE.Group();
  const aBase = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.6, 10), mat('wood'));
  aBase.position.y = 0.3;
  const aBody = new THREE.Mesh(boxUV(new THREE.BoxGeometry(0.9, 0.35, 0.35), 0.6), mat('iron', { metalness: 0.9, roughness: 0.4 }));
  aBody.position.y = 0.8;
  const horn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 10), mat('iron', { metalness: 0.9, roughness: 0.4 }));
  horn.rotation.z = Math.PI / 2;
  horn.position.set(0.68, 0.85, 0);
  const waist = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.25), mat('iron'));
  waist.position.y = 0.6;
  anvil.add(aBase, aBody, horn, waist);
  anvil.position.copy(at(305, 2.4));
  anvil.rotation.y = 0.8;
  k.add(anvil);
  k.prop('anvil', anvil);
  const hammer = new THREE.Group();
  const hh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.08), mat('iron'));
  const hd = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 6), mat('wood'));
  hd.rotation.z = Math.PI / 2;
  hd.position.x = 0.25;
  hammer.add(hh, hd);
  hammer.position.copy(anvil.position).add(new THREE.Vector3(0, 1.02, 0));
  k.add(hammer);
  // chest (south-west)
  const chest = new THREE.Group();
  chest.position.copy(at(215, 2.8));
  chest.lookAt(0, 0, 0);
  const body = new THREE.Mesh(boxUV(new THREE.BoxGeometry(1.2, 0.6, 0.7), 0.8), mat('wood', { color: 0x5a4030 }));
  body.position.y = 0.3;
  chest.add(body);
  for (const x of [-0.45, 0.45]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.72), mat('iron'));
    band.position.set(x, 0.3, 0);
    chest.add(band);
  }
  const lidHinge = new THREE.Group();
  lidHinge.position.set(0, 0.6, -0.35);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.2, 16, 1, false, 0, Math.PI), mat('wood', { color: 0x5a4030 }));
  lid.rotation.z = Math.PI / 2;
  lid.rotation.y = Math.PI / 2;
  lid.position.z = 0.35;
  lid.scale.set(1, 1, 0.6);
  lidHinge.add(lid);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.05), mat('iron'));
  lock.position.set(0, 0.5, 0.37);
  chest.add(lidHinge, lock);
  const velvet = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.6), new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 1 }));
  velvet.position.y = 0.55;
  chest.add(velvet);
  k.add(chest);
  k.prop('chest', chest);
  const crown = crownModel();
  crown.scale.setScalar(1.6);
  chest.updateMatrixWorld(true);
  crown.position.copy(new THREE.Vector3(0, 0.65, 0).applyMatrix4(chest.matrixWorld));
  k.add(crown);
  k.prop('crown', crown, { glint: true });
  const crownLight = k.light(0xff5a1a, 0, crown.position.clone().add(new THREE.Vector3(0, 0.4, 0)), 4);
  // tools rack (north wall)
  for (let i = 0; i < 5; i++) {
    const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.0 + (i % 2) * 0.3, 6), mat('iron'));
    tl.position.copy(at(330 + i * 9, 6.1, 1.6));
    tl.rotation.z = 0.08 * (i - 2);
    k.add(tl);
  }
  // crucibles and molds
  for (let i = 0; i < 4; i++) {
    const cr = k.lathe([[0, 0], [0.18, 0], [0.22, 0.3], [0.2, 0.32], [0.16, 0.05], [0, 0.05]], 'rock', 14);
    cr.position.copy(at(240 + i * 12, 4.0));
    k.add(cr);
  }
  // bellows
  const bel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.05, 1.4, 4), mat('cloth', { color: 0x3a2a1a }));
  bel.rotation.z = Math.PI / 2;
  bel.scale.z = 0.3;
  bel.position.copy(at(245, 4.2, 0.5));
  k.add(bel);
  k.scatterRocks(8, 4.5, 6.5, { seed: 41, avoid: [90, 270], size: [0.2, 0.5] });
  k.motes(90, new THREE.Vector3(-3, 0, 0), new THREE.Vector3(4, 5, 4), { color: 0xff8a40, px: 1.8, speed: 0.25, opacity: 0.7 });
  let lidT = 0, lidTarget = 0;
  return {
    camera: new THREE.Vector3(1.2, 1.65, 0),
    yaw: 270,
    fog: new THREE.FogExp2(0x050200, 0.07),
    exposure: 1.2,
    sync(s, animate) {
      lidTarget = s.flags.chest ? 1 : 0;
      if (!animate) lidT = lidTarget;
      crown.visible = s.loc.crown === 'forge';
    },
    update(t, dt) {
      lidT += (lidTarget - lidT) * Math.min(1, dt * 2.5);
      lidHinge.rotation.x = -lidT * 1.9;
      crownLight.intensity = crown.visible ? 6 * lidT * (1 + Math.sin(t * 3) * 0.2) : 0;
      emberGlow.material.opacity = 0.16 + Math.sin(t * 0.9) * 0.05;
      void emberLight;
    },
  };
}

// ---------------------------------------------------------------------------
export function heart(k, s) {
  k.cave({ r: 18, h: 22, exits: [], seed: 33, mat: 'wetrock', squash: 1 });
  k.ground(60, { bump: 0.12, matName: 'ashlar', tile: 3 });
  // spiral stair rising behind the player
  const geos = [];
  for (let i = 0; i < 60; i++) {
    const a = 180 + i * 12;
    const g = new THREE.BoxGeometry(1.8, 0.2, 0.55);
    g.translate(1.7, i * 0.2 + 0.1, 0);
    g.rotateY(-rad(a) + Math.PI / 2);
    g.translate(0, 0, 12);
    geos.push(g.toNonIndexed());
  }
  const stairs = new THREE.Mesh(boxUV(mergeGeometries(geos), 1), mat('ashlar'));
  k.add(stairs);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 30, 16), mat('ashlar'));
  col.position.set(0, 15, 12);
  k.add(col);
  // the Great Lamp
  const lampY = 8.5;
  const lamp = new THREE.Group();
  lamp.position.set(0, lampY, -2);
  const glassM = new THREE.MeshStandardMaterial({ color: 0xcfe4ff, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 3, emissive: 0xffc070, emissiveIntensity: 0 });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(4.2, 48, 32), glassM);
  lamp.add(globe);
  const coreM = new THREE.MeshStandardMaterial({ color: 0x1a120a, emissive: 0xffb050, emissiveIntensity: 0, roughness: 0.8 });
  const wick = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3.2, 16), coreM);
  wick.position.y = -1.6;
  lamp.add(wick);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.9, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0 }));
  core.position.y = 0.2;
  lamp.add(core);
  // brass armature
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(4.35, 0.09, 8, 64), mat('brass'));
    r.rotation.set(i === 0 ? Math.PI / 2 : 0, (i * Math.PI) / 3, 0);
    lamp.add(r);
  }
  const cradle = k.lathe([[0, 0], [1.4, 0], [1.6, 0.3], [0.8, 1.0], [1.4, 2.2], [0, 2.2]], 'brass', 32);
  cradle.position.set(0, 0, -2);
  k.add(cradle);
  lamp.position.y = lampY;
  k.add(lamp);
  // chains up into darkness
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 14, 5), mat('iron'));
    ch.position.set(Math.cos(a) * 2.6, lampY + 10, -2 + Math.sin(a) * 2.6);
    ch.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16);
    k.add(ch);
  }
  k.prop('lamp', lamp);
  // five channels converging on the lamp
  const chans = [];
  for (let i = 0; i < 5; i++) {
    const b = 30 + i * 75;
    const len = 16;
    const ch = new THREE.Mesh(new THREE.PlaneGeometry(0.2, len), new THREE.MeshStandardMaterial({ color: 0x0a0806, emissive: 0xffc070, emissiveIntensity: 0 }));
    ch.rotation.x = -Math.PI / 2;
    ch.rotation.z = -rad(b);
    const d = new THREE.Vector3(Math.sin(rad(b)), 0, -Math.cos(rad(b)));
    ch.position.set(d.x * (len / 2 + 1.6), 0.02, -2 + d.z * (len / 2 + 1.6));
    k.add(ch);
    chans.push(ch);
  }
  const lampLight = k.light(0xffc070, 0, new THREE.Vector3(0, lampY, -2), 80, { decay: 1.1 });
  const halo = k.glow(new THREE.Vector3(0, lampY, -2), 22, 'rgba(255,200,120,1)', 0);
  k.add(new THREE.HemisphereLight(0x4a5070, 0x080808, 0.6));
  k.light(0x7090d0, 14, new THREE.Vector3(-8, 14, -10), 30, { decay: 1.2 });
  k.light(0xffa060, 6, new THREE.Vector3(6, 1, 4), 14, { decay: 1.3 });
  const rise = k.motes(260, new THREE.Vector3(0, 0, -2), new THREE.Vector3(26, 22, 26), { color: 0xffd8a0, px: 2.4, speed: 0.3, opacity: 0 });
  let full = 0, fullT = 0, won = 0, wonT = 0;
  return {
    camera: new THREE.Vector3(0, 1.65, 10.2),
    yaw: 0,
    fog: new THREE.FogExp2(0x030304, 0.035),
    pitchMax: 80,
    exposure: 1.1,
    envAt: new THREE.Vector3(0, 3, 6),
    sync(st, animate) {
      fullT = TREASURES.every((t) => st.loc[t] === 'basin') ? 1 : 0;
      wonT = st.flags.won ? 1 : 0;
      if (!animate) {
        full = fullT;
        won = wonT;
      }
    },
    update(t, dt, world) {
      full += (fullT - full) * Math.min(1, dt * 1.2);
      won += (wonT - won) * Math.min(1, dt * 0.35);
      chans.forEach((c, i) => (c.material.emissiveIntensity = full * (1.2 + Math.sin(t * 3 - i) * 0.3) + won * 3));
      coreM.emissiveIntensity = won * 3;
      glassM.emissiveIntensity = won * 0.08;
      glassM.opacity = 0.22 + won * 0.3;
      core.material.opacity = won * 0.7;
      core.scale.setScalar(1 + Math.sin(t * 2.2) * 0.05 * won);
      lampLight.intensity = won * 130 * (1 + Math.sin(t * 3) * 0.04);
      halo.material.opacity = won * 0.3;
      rise.material.uniforms.opacity.value = won * 0.9;
      world.scene.fog.density = 0.035 - won * 0.02;
      if (world.bloom) world.bloom.strength = 0.55 + won * 0.3;
      world.renderer.toneMappingExposure = 1.26 - won * 0.45;
    },
    leave(world) {
      if (world.bloom) world.bloom.strength = 0.55;
    },
  };
}
