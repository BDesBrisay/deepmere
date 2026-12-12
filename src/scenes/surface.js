import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, at, fbm, seeded, boxUV, rad, emissive } from '../engine/kit.js';
import { textTexture, glowTexture } from '../engine/textures.js';

// ---------------------------------------------------------------------------
// Shared dusk sky
// ---------------------------------------------------------------------------
function sky(k, { sunBearing = 255 } = {}) {
  const sd = at(sunBearing, 1).setY(0.04).normalize();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sun: { value: sd }, t: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      uniform vec3 sun; uniform float t; varying vec3 vD;
      float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7)))*43758.5453); }
      void main(){
        vec3 d = normalize(vD);
        float y = max(d.y, -0.2);
        float s = max(dot(d, sun), 0.0);
        vec3 top = vec3(0.015,0.03,0.09);
        vec3 mid = vec3(0.09,0.12,0.26);
        vec3 hor = vec3(0.55,0.32,0.30);
        vec3 c = mix(mid, top, smoothstep(0.0, 0.6, y));
        c = mix(hor, c, smoothstep(-0.02, 0.28, y) * (1.0 - pow(s, 6.0)*0.6));
        c += vec3(1.0,0.45,0.18) * pow(s, 12.0) * 0.9 * smoothstep(0.35,0.0,y);
        c += vec3(1.0,0.6,0.3) * pow(s, 200.0) * 0.6;
        // stars
        vec3 g = floor(d * 380.0);
        float r = h(g);
        float star = step(0.9965, r) * smoothstep(0.05, 0.4, y);
        float tw = 0.6 + 0.4*sin(t*2.0 + r*80.0);
        c += vec3(0.9,0.95,1.0) * star * tw * (r-0.9965)*300.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), m);
  sphere.renderOrder = -10;
  sphere.raycast = () => {};
  k.add(sphere);
  k.onUpdate((t) => (m.uniforms.t.value = t));
  // moon
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTexture(), fog: false, depthWrite: false, transparent: true }));
  moon.position.copy(at(120, 300, 140));
  moon.scale.setScalar(26);
  moon.raycast = () => {};
  k.add(moon);
}

function moonTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 10, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,245,220,0.35)');
  grd.addColorStop(1, 'rgba(255,245,220,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#f4ead2';
  g.beginPath();
  g.arc(64, 64, 16, 0, Math.PI * 2);
  g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath();
  g.arc(72, 60, 15, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mountains(k, { r = 220, seed = 1, color = 0x1a2234, height = 60, base = -6, skip = null } = {}) {
  const N = 180;
  const pos = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const b = (i / N) * 360;
    let hgt = (fbm(Math.cos(a) * 2 + seed, Math.sin(a) * 2, seed, 5) * 0.5 + 0.55) * height;
    hgt += Math.abs(fbm(Math.cos(a) * 6, Math.sin(a) * 6, seed + 3, 3)) * height * 0.35;
    if (skip) hgt *= skip(b);
    const x = Math.sin(a) * r, z = -Math.cos(a) * r;
    pos.push(x, base, z, x, base + hgt, z);
  }
  const idx = [];
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.MeshBasicMaterial({ color, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, m);
  mesh.raycast = () => {};
  k.add(mesh);
}

function pines(k, n, place, { seed = 9 } = {}) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.12, 0.18, 2, 6);
  trunk.translate(0, 1, 0);
  parts.push(trunk);
  for (let i = 0; i < 4; i++) {
    const c = new THREE.ConeGeometry(1.6 - i * 0.32, 2.2, 8, 1);
    c.translate(0, 2.2 + i * 1.25, 0);
    parts.push(c);
  }
  const geo = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  const m = new THREE.MeshStandardMaterial({ color: 0x14201a, roughness: 1 });
  const inst = new THREE.InstancedMesh(geo, m, n);
  const R = seeded(seed);
  const d = new THREE.Object3D();
  let c = 0;
  for (let i = 0; i < n * 3 && c < n; i++) {
    const p = place(R);
    if (!p) continue;
    d.position.copy(p);
    d.rotation.y = R() * 6;
    d.scale.setScalar(0.7 + R() * 1.1);
    d.updateMatrix();
    inst.setMatrixAt(c++, d.matrix);
  }
  inst.count = c;
  inst.raycast = () => {};
  k.add(inst);
}

function reeds(k, n, place, seed = 4) {
  const R = seeded(seed);
  const geos = [];
  for (let i = 0; i < n; i++) {
    const p = place(R);
    if (!p) continue;
    const h = 0.6 + R() * 0.9;
    const g = new THREE.ConeGeometry(0.015, h, 3, 1);
    g.translate(0, h / 2, 0);
    g.rotateZ((R() - 0.5) * 0.4);
    g.rotateX((R() - 0.5) * 0.4);
    g.translate(p.x, p.y, p.z);
    geos.push(g.toNonIndexed());
  }
  const m = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ color: 0x3a3a24, roughness: 1 }));
  m.raycast = () => {};
  k.add(m);
  return m;
}

// Ground height for the shore: slopes into the Mere to the south.
function shoreHeight(x, z) {
  let h = fbm(x * 0.08, 1, z * 0.08, 3) * 1.2 + fbm(x * 0.5, 2, z * 0.5, 2) * 0.15;
  h -= Math.max(0, z - 3) * 0.32; // slope to water (south = +z)
  h += Math.max(0, -z - 10) * 0.12; // rise to the north
  return h;
}

// ---------------------------------------------------------------------------
// Shore of the Mere
// ---------------------------------------------------------------------------
export function shore(k, s) {
  sky(k);
  mountains(k, { r: 300, seed: 3, color: 0x1d2740, height: 80, base: -8 });
  mountains(k, { r: 200, seed: 7, color: 0x111826, height: 55, base: -8, skip: (b) => (b > 120 && b < 240 ? 0.6 : 1.1) });

  // Ground
  const size = 120;
  const S = [64, 96, 128][k.quality];
  const geo = new THREE.PlaneGeometry(size, size, S, S);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, shoreHeight(p.getX(i), p.getZ(i)));
  boxUV(geo, 3);
  const ground = new THREE.Mesh(geo, mat('ground'));
  k.add(ground);

  // The Mere
  const water = k.water(700, 700, new THREE.Vector3(0, -0.55, 300));
  water.material.color.set(0x070b12);

  // Reeds along the waterline
  reeds(k, [250, 500, 800][k.quality], (R) => {
    const x = (R() - 0.5) * 40, z = 4 + R() * 3;
    const y = shoreHeight(x, z);
    if (y < -0.75 || y > 0.4) return null;
    if (Math.hypot(x, z) < 3) return null;
    return new THREE.Vector3(x, y, z);
  });

  // Forest behind (north) and flanks
  pines(k, [60, 120, 180][k.quality], (R) => {
    const b = -110 + R() * 220, d = 14 + R() * 60;
    const v = at(b, d);
    if (Math.abs(v.x - 13) < 8 && Math.abs(v.z) < 8) return null;
    v.y = shoreHeight(v.x, v.z) - 0.2;
    return v;
  });

  // Scattered boulders
  const R = seeded(12);
  for (let i = 0; i < 14; i++) {
    const b = R() * 360, d = 5 + R() * 18;
    const v = at(b, d);
    if (Math.abs(v.x - 13) < 5 && Math.abs(v.z) < 5) continue;
    v.y = shoreHeight(v.x, v.z);
    k.rock(v, 0.4 + R() * 1.1, { seed: i * 3 });
  }

  // --- Cairn with the iron hatch (south, in front of you) -------------
  const cairnPos = at(185, 5.2);
  cairnPos.y = shoreHeight(cairnPos.x, cairnPos.z);
  const cairn = new THREE.Group();
  cairn.position.copy(cairnPos);
  k.add(cairn);
  // Dry-stone drum: three courses of rough blocks, then a capstone ring.
  const rr = seeded(5);
  const stoneGeos = [];
  for (let c = 0; c < 3; c++) {
    const n = 11 - c;
    for (let i = 0; i < n; i++) {
      const a = ((i + (c % 2) * 0.5) / n) * Math.PI * 2;
      const w = (2 * Math.PI * (1.05 - c * 0.08)) / n - 0.04;
      const g = new THREE.BoxGeometry(w, 0.32 + rr() * 0.06, 0.42, 3, 2, 2);
      const gp = g.attributes.position;
      for (let k2 = 0; k2 < gp.count; k2++) {
        const x = gp.getX(k2), y = gp.getY(k2), z = gp.getZ(k2);
        const d = 1 + fbm(x * 4 + i + c * 7, y * 4, z * 4, 2) * 0.25;
        gp.setXYZ(k2, x * d, y * (0.9 + rr() * 0.05), z * d);
      }
      g.rotateY(-a + Math.PI / 2 + (rr() - 0.5) * 0.08);
      g.translate(Math.cos(a) * (1.05 - c * 0.08), 0.17 + c * 0.33, Math.sin(a) * (1.05 - c * 0.08));
      stoneGeos.push(g.toNonIndexed());
    }
  }
  const drumGeo = mergeGeometries(stoneGeos);
  boxUV(drumGeo, 0.8, cairnPos);
  const drum = new THREE.Mesh(drumGeo, mat('rock'));
  cairn.add(drum);
  const cap = new THREE.Mesh(boxUV(new THREE.CylinderGeometry(0.95, 1.0, 0.12, 24, 1, false), 0.8), mat('wetrock'));
  cap.position.y = 1.0;
  cairn.add(cap);
  // lichen-dark boulders at the base
  for (let i = 0; i < 5; i++) {
    const a = rr() * Math.PI * 2;
    k.rock(new THREE.Vector3(Math.cos(a) * 1.35, 0.1, Math.sin(a) * 1.35).add(cairnPos), 0.25 + rr() * 0.2, { seed: 70 + i, flat: 0.6, matName: 'wetrock' });
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.09, 8, 24), mat('iron'));
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, 1.08, 0);
  cairn.add(rim);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  hole.rotation.x = -Math.PI / 2;
  hole.position.y = 1.07;
  cairn.add(hole);
  const hinge = new THREE.Group();
  hinge.position.set(0, 1.12, -0.55); // hinged on the north side
  cairn.add(hinge);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.07, 28), mat('iron'));
  lid.position.set(0, 0, 0.55);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 20), mat('iron'));
  ring.position.set(0, 0.05, 0.75);
  ring.rotation.x = Math.PI / 2;
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 16), mat('bronze'));
  boss.position.set(0, 0.05, 0.55);
  hinge.add(lid, ring, boss);
  k.prop('hatch', cairn);
  // cold mist breathing out of the seam
  const mist = k.glow(cairnPos.clone().add(new THREE.Vector3(0, 1.3, 0)), 1.6, 'rgba(160,190,220,0.6)', 0.0);

  // --- Stele ------------------------------------------------------------
  const stelePos = at(232, 5.5);
  stelePos.y = shoreHeight(stelePos.x, stelePos.z) - 0.2;
  const stele = new THREE.Group();
  stele.position.copy(stelePos);
  stele.rotation.y = -rad(232) + Math.PI;
  const slab = new THREE.Mesh(boxUV(new THREE.BoxGeometry(0.9, 2.3, 0.28), 1.2), mat('rock'));
  slab.position.y = 1.1;
  slab.rotation.z = 0.05;
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 20, 1, false, 0, Math.PI), mat('rock'));
  top.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  top.position.y = 2.25;
  const words = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 1.3),
    new THREE.MeshStandardMaterial({
      map: textTexture(['HERE THE', 'LANTERN-', 'WRIGHTS', 'WENT DOWN', '·', 'FILL THE', 'BASIN', 'KINDLE', 'THE HEART'], { w: 256, h: 448, size: 34, color: '#2a2622' }),
      transparent: true,
      roughness: 1,
    })
  );
  words.position.set(0, 1.25, 0.145);
  stele.add(slab, top, words);
  k.add(stele);
  k.prop('stele', stele);

  // --- Boathouse (east) --------------------------------------------------
  const bh = new THREE.Group();
  const bp = at(90, 13);
  bp.y = shoreHeight(bp.x, bp.z) - 0.3;
  bh.position.copy(bp);
  const W = 6, D = 7, H = 3.2;
  const wall = (w, h, x, z, ry) => {
    const g = boxUV(new THREE.BoxGeometry(w, h, 0.15), 2);
    const m = new THREE.Mesh(g, mat('wood'));
    m.position.set(x, h / 2, z);
    m.rotation.y = ry;
    bh.add(m);
  };
  wall(D, H, W / 2, 0, Math.PI / 2);
  wall(W, H, 0, -D / 2, 0);
  wall(W, H, 0, D / 2, 0);
  // west wall with doorway
  wall(2.2, H, -W / 2, -2.4, Math.PI / 2);
  wall(2.2, H, -W / 2, 2.4, Math.PI / 2);
  wall(2.6, 1.0, -W / 2, 0, Math.PI / 2);
  bh.children[bh.children.length - 1].position.y = H - 0.5;
  // dark interior + warm lamp glow inside
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.2), new THREE.MeshBasicMaterial({ color: 0x050302 }));
  inside.position.set(-W / 2 + 0.5, 1.1, 0);
  inside.rotation.y = -Math.PI / 2;
  bh.add(inside);
  // roof
  const roofG = new THREE.BufferGeometry();
  const rh = 1.8;
  const v = [
    -W / 2 - 0.4, H, -D / 2 - 0.4, 0, H + rh, -D / 2 - 0.4, 0, H + rh, D / 2 + 0.4, -W / 2 - 0.4, H, D / 2 + 0.4,
    W / 2 + 0.4, H, -D / 2 - 0.4, W / 2 + 0.4, H, D / 2 + 0.4,
  ];
  roofG.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  roofG.setIndex([0, 2, 1, 0, 3, 2, 4, 1, 2, 4, 2, 5]);
  boxUV(roofG, 1.5);
  const roof = new THREE.Mesh(roofG, mat('wood', { color: 0x6a6660 }));
  roof.material.side = THREE.DoubleSide;
  bh.add(roof);
  for (const z of [-D / 2, D / 2]) {
    const gable = new THREE.BufferGeometry();
    gable.setAttribute('position', new THREE.Float32BufferAttribute([-W / 2, H, z, W / 2, H, z, 0, H + rh, z], 3));
    gable.setIndex([0, 1, 2]);
    boxUV(gable, 2);
    const gm = new THREE.Mesh(gable, mat('wood', { side: THREE.DoubleSide }));
    bh.add(gm);
  }
  // pilings and a jetty toward the water
  for (let i = 0; i < 6; i++) {
    const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3, 8), mat('wood'));
    pl.position.set(-1.5 + (i % 2) * 3, -0.8, D / 2 + 1 + Math.floor(i / 2) * 2.2);
    bh.add(pl);
  }
  const jetty = new THREE.Mesh(boxUV(new THREE.BoxGeometry(3.2, 0.12, 6.5), 1.5), mat('wood'));
  jetty.position.set(0, 0.35, D / 2 + 3);
  bh.add(jetty);
  bh.rotation.y = 0;
  k.add(bh);
  // window glow: someone left a candle burning long ago? No: dusk reflection.
  k.glow(bp.clone().add(new THREE.Vector3(-W / 2 - 0.2, 1.4, 0)), 2.5, 'rgba(255,170,90,0.35)', 0.25);

  // Mere label prop: the water itself is examinable
  const mereHit = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), new THREE.MeshBasicMaterial({ visible: false }));
  mereHit.rotation.x = -Math.PI / 2;
  mereHit.position.set(0, -0.5, 30);
  k.add(mereHit);
  k.prop('mere', mereHit);

  // Lights
  const hemi = new THREE.HemisphereLight(0x7a88b8, 0x1a1410, 1.1);
  k.add(hemi);
  const sun = new THREE.DirectionalLight(0xff9a66, 1.6);
  sun.position.copy(at(255, 50, 8));
  k.add(sun);
  const moonL = new THREE.DirectionalLight(0x8899cc, 0.35);
  moonL.position.copy(at(120, 50, 40));
  k.add(moonL);

  // Fireflies
  k.motes(70, new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(30, 4, 30), { color: 0xd8ff8a, px: 3, speed: 0.25, opacity: 0.9 });

  let hatchOpen = 0, hatchTarget = 0;
  return {
    yaw: 188,
    pitch: -8,
    lightGain: 1,
    camera: new THREE.Vector3(0, shoreHeight(0, 0) + 1.65, 0),
    fog: new THREE.FogExp2(0x232c44, 0.012),
    background: null,
    exposure: 1.15,
    envIntensity: 0.8,
    noLantern: false,
    sync(st, animate) {
      hatchTarget = st.flags.hatch ? 1 : 0;
      if (!animate) hatchOpen = hatchTarget;
    },
    update(t, dt) {
      hatchOpen += (hatchTarget - hatchOpen) * Math.min(1, dt * 3);
      hinge.rotation.x = -hatchOpen * 1.9;
      mist.material.opacity = hatchOpen * (0.25 + Math.sin(t * 0.8) * 0.1);
      mist.position.y = cairnPos.y + 1.3 + Math.sin(t * 0.5) * 0.1;
    },
  };
}

// ---------------------------------------------------------------------------
// The Boathouse interior
// ---------------------------------------------------------------------------
export function boathouse(k, s) {
  const W = 6, D = 7, H = 3.2;
  // floor planks with gaps showing dark water below
  const floor = k.box(new THREE.Vector3(W, 0.1, D), new THREE.Vector3(0, -0.05, 0), 'wood', { tile: 1.6 });
  void floor;
  // Walls: (in this interior, north = -z; door is to the west)
  const wallM = mat('wood');
  const wallBox = (w, h, d, x, y, z) => k.box(new THREE.Vector3(w, h, d), new THREE.Vector3(x, y, z), wallM, { tile: 1.6 });
  wallBox(W, H, 0.15, 0, H / 2, -D / 2); // north
  wallBox(W, H, 0.15, 0, H / 2, D / 2); // south
  wallBox(0.15, H, D, W / 2, H / 2, 0); // east
  wallBox(0.15, H, 2.2, -W / 2, H / 2, -2.4);
  wallBox(0.15, H, 2.2, -W / 2, H / 2, 2.4);
  wallBox(0.15, 1, 2.6, -W / 2, H - 0.5, 0);
  // doorway: dusk outside
  const dusk = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.3), new THREE.MeshBasicMaterial({ color: 0x55698f }));
  dusk.position.set(-W / 2 - 1.5, 1.15, 0);
  dusk.rotation.y = Math.PI / 2;
  k.add(dusk);
  const duskFar = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 6),
    new THREE.ShaderMaterial({
      fog: false,
      vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec2 vUv; void main(){ vec3 a=vec3(0.07,0.09,0.17), b=vec3(0.6,0.36,0.3); vec3 c=mix(b,a,smoothstep(0.35,0.9,vUv.y)); if(vUv.y<0.35) c=mix(vec3(0.03,0.04,0.07), b*0.6, smoothstep(0.1,0.35,vUv.y)); gl_FragColor=vec4(c,1.0);} `,
    })
  );
  duskFar.position.set(-W / 2 - 3, 1.4, 0);
  duskFar.rotation.y = Math.PI / 2;
  k.add(duskFar);
  // roof and rafters
  const roofY = H + 0.9;
  for (let i = -3; i <= 3; i++) {
    const beam = k.box(new THREE.Vector3(W, 0.16, 0.16), new THREE.Vector3(0, H - 0.1, i * 1.1), 'wood', { tile: 1 });
    void beam;
  }
  const ridge = k.box(new THREE.Vector3(0.18, 0.18, D), new THREE.Vector3(0, roofY + 0.4, 0), 'wood');
  void ridge;
  for (const side of [-1, 1]) {
    const roof = k.box(new THREE.Vector3(W / 2 + 0.6, 0.08, D), new THREE.Vector3(side * (W / 4), H + 0.65, 0), mat('wood', { color: 0x8a8070 }));
    roof.rotation.z = side * -0.42;
  }
  // nets draped in the rafters
  const netGeo = new THREE.PlaneGeometry(3, 1.4, 16, 8);
  const np = netGeo.attributes.position;
  for (let i = 0; i < np.count; i++) np.setZ(i, Math.sin(np.getX(i) * 1.3) * 0.2 - Math.abs(np.getY(i)) * 0.3);
  const netTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.strokeStyle = 'rgba(200,190,160,0.9)';
    g.lineWidth = 2;
    for (let i = 0; i <= 64; i += 8) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i, 64);
      g.stroke();
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(64, i);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(8, 4);
    return t;
  })();
  const net = new THREE.Mesh(netGeo, new THREE.MeshStandardMaterial({ map: netTex, alphaMap: netTex, transparent: true, side: THREE.DoubleSide, color: 0x8a7a60, roughness: 1, depthWrite: false }));
  net.position.set(0.8, H - 0.5, -1.2);
  net.rotation.x = Math.PI / 2.3;
  const rafters = new THREE.Group();
  rafters.add(net);
  k.add(rafters);
  k.prop('rafters', rafters);

  // Silver moth in the nets (moves to the floor once knocked down)
  const moth = mothModel();
  k.add(moth);
  k.prop('moth', moth, { glint: true });

  // Rowboat on trestles, keel up
  const hull = k.lathe(
    [[0, -1.9], [0.35, -1.6], [0.6, -0.9], [0.68, 0], [0.6, 0.9], [0.35, 1.6], [0, 1.9]].map(([x, y]) => [x, y]),
    mat('wood', { color: 0x8a7458, side: THREE.DoubleSide }),
    20
  );
  // Squash lathe into a half-hull: rotate so it lies along z
  hull.geometry.rotateX(Math.PI / 2);
  const hp = hull.geometry.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const y = hp.getY(i);
    hp.setY(i, y > 0 ? y * 0.9 : y * 0.05);
  }
  hull.geometry.computeVertexNormals();
  boxUV(hull.geometry, 1);
  const boat = new THREE.Group();
  boat.add(hull);
  boat.position.set(0.6, 0.95, 1.9);
  // hole
  const holeM = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), new THREE.MeshBasicMaterial({ color: 0x050403 }));
  holeM.position.set(0.15, 0.57, -0.3);
  holeM.rotation.x = -Math.PI / 2 + 0.2;
  boat.add(holeM);
  for (const z of [-1, 1]) {
    for (const x of [-0.5, 0.5]) {
      const leg = k.box(new THREE.Vector3(0.08, 0.95, 0.08), new THREE.Vector3(0.6 + x, 0.47, 1.9 + z), 'wood');
      leg.rotation.z = x * 0.3;
    }
    k.box(new THREE.Vector3(1.4, 0.1, 0.12), new THREE.Vector3(0.6, 0.92, 1.9 + z), 'wood');
  }
  k.add(boat);
  k.prop('rowboat', boat);

  // Workbench on the north wall with a drawer
  const bench = new THREE.Group();
  bench.position.set(-0.8, 0, -D / 2 + 0.5);
  const top = new THREE.Mesh(boxUV(new THREE.BoxGeometry(2.4, 0.08, 0.8), 1), mat('wood'));
  top.position.y = 0.95;
  bench.add(top);
  for (const x of [-1.1, 1.1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.7), mat('wood'));
    leg.position.set(x, 0.47, 0);
    bench.add(leg);
  }
  const drawer = new THREE.Group();
  const dBox = new THREE.Mesh(boxUV(new THREE.BoxGeometry(0.9, 0.18, 0.7), 0.8), mat('wood', { color: 0xb09070 }));
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), mat('brass'));
  knob.position.set(0, 0, 0.36);
  drawer.add(dBox, knob);
  drawer.position.set(0.3, 0.8, 0);
  bench.add(drawer);
  // tools on the bench
  const jar = k.lathe([[0, 0], [0.07, 0], [0.08, 0.12], [0.05, 0.18], [0, 0.18]], mat('glass'), 12);
  jar.position.set(-0.7, 1.0, -0.1);
  bench.add(jar);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 16), mat('cloth', { color: 0x7a6a50 }));
  coil.rotation.x = Math.PI / 2;
  coil.position.set(0.8, 1.02, 0.05);
  bench.add(coil);
  k.add(bench);
  k.prop('drawer', drawer);
  const matches = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.08), new THREE.MeshStandardMaterial({ color: 0x9a2a1a, roughness: 0.6, metalness: 0.4 }));
  matches.position.set(0.3, 0.9, 0);
  bench.add(matches);
  k.prop('matches', matches, { glint: true });

  // Brass lantern hanging on the east wall
  const lantern = k.lanternModel();
  lantern.position.set(W / 2 - 0.25, 1.5, -0.2);
  k.add(lantern);
  k.prop('lantern', lantern, { glint: true });
  const nail = k.box(new THREE.Vector3(0.12, 0.02, 0.02), new THREE.Vector3(W / 2 - 0.12, 1.9, -0.2), 'iron');
  void nail;

  // Boat hook leaning in the south-east corner
  const hook = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.8, 8), mat('wood', { color: 0xc8a070 }));
  pole.position.y = 1.4;
  const tip = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 12, Math.PI * 1.3), mat('iron'));
  tip.position.set(0.06, 2.85, 0);
  const spike = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.2, 6), mat('iron'));
  spike.position.y = 2.9;
  hook.add(pole, tip, spike);
  hook.position.set(W / 2 - 0.4, 0, D / 2 - 0.4);
  hook.rotation.z = 0.12;
  hook.rotation.x = -0.1;
  k.add(hook);
  k.prop('hook', hook, { glint: true });

  // Barrels and crates for clutter
  for (const [x, z] of [[-2.3, 2.6], [-1.6, 2.9]]) {
    const barrel = k.lathe([[0, 0], [0.3, 0], [0.36, 0.4], [0.3, 0.8], [0, 0.8]], mat('wood'), 16);
    barrel.position.set(x, 0, z);
    k.add(barrel);
  }
  k.box(new THREE.Vector3(0.7, 0.6, 0.7), new THREE.Vector3(2.2, 0.3, 2.6), 'wood');

  // Light: dusk through the door and gaps, plus god rays
  const hemi = new THREE.HemisphereLight(0x6a7aa8, 0x1a120a, 0.7);
  k.add(hemi);
  const door = new THREE.SpotLight(0xffa070, 40, 14, 0.7, 0.6, 1.5);
  door.position.set(-W / 2 - 1, 2.5, 0.2);
  door.target.position.set(1, 0, 0);
  k.add(door, door.target);
  k.light(0x8090c0, 3, new THREE.Vector3(0, H - 0.4, 0), 8);
  // light shafts through planking gaps
  const rayMat = new THREE.MeshBasicMaterial({ map: rayTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.09, side: THREE.DoubleSide, color: 0xffc090 });
  for (let i = 0; i < 4; i++) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 4.5), rayMat);
    r.position.set(-1.6 + i * 0.9, 1.6, 2.6 - i * 0.4);
    r.rotation.set(0, 0.6, -0.6);
    r.raycast = () => {};
    k.add(r);
  }
  k.motes(120, new THREE.Vector3(0, 0, 0), new THREE.Vector3(5, 3, 6), { color: 0xffd8a8, px: 1.6, speed: 0.05, opacity: 0.5 });

  let drawerT = 0, drawerTarget = 0;
  let mothFall = 0;
  return {
    yaw: 90,
    pitch: -6,
    camera: new THREE.Vector3(-1.9, 1.65, 0),
    fog: new THREE.FogExp2(0x0b0d14, 0.05),
    exposure: 1.1,
    sync(st, animate) {
      drawerTarget = st.flags.drawer ? 1 : 0;
      if (!animate) drawerT = drawerTarget;
      // moth: in nets while loc is null (but drawn), on floor when in room
      const inNets = st.loc.moth === null;
      moth.visible = inNets || st.loc.moth === 'boathouse';
      moth.userData.target = inNets ? new THREE.Vector3(0.9, H - 0.55, -1.3) : new THREE.Vector3(-0.6, 0.05, -0.6);
      if (!animate || inNets) moth.position.copy(moth.userData.target);
      else mothFall = 1;
      matches.visible = st.loc.matches === 'boathouse';
    },
    update(t, dt) {
      drawerT += (drawerTarget - drawerT) * Math.min(1, dt * 5);
      drawer.position.z = drawerT * 0.45;
      moth.children[0].rotation.y = Math.sin(t * 3) * 0.25;
      moth.children[1].rotation.y = -Math.sin(t * 3) * 0.25;
      if (mothFall) {
        moth.position.lerp(moth.userData.target, Math.min(1, dt * 2.5));
        moth.rotation.y += dt * 3;
        if (moth.position.distanceTo(moth.userData.target) < 0.01) mothFall = 0;
      }
    },
  };
}

function rayTexture() {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(255,255,255,0.0)');
  grd.addColorStop(0.2, 'rgba(255,255,255,0.8)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 16, 128);
  const h = g.createLinearGradient(0, 0, 16, 0);
  h.addColorStop(0, 'rgba(0,0,0,1)');
  h.addColorStop(0.5, 'rgba(0,0,0,0)');
  h.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = h;
  g.fillRect(0, 0, 16, 128);
  return new THREE.CanvasTexture(c);
}

export function mothModel() {
  const g = new THREE.Group();
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.bezierCurveTo(0.08, 0.1, 0.18, 0.08, 0.16, -0.02);
  wingShape.bezierCurveTo(0.14, -0.08, 0.05, -0.06, 0, 0);
  const wg = new THREE.ShapeGeometry(wingShape, 8);
  wg.rotateX(-Math.PI / 2);
  const silver = mat('silver');
  const l = new THREE.Mesh(wg, silver);
  const r = new THREE.Mesh(wg, silver);
  r.scale.x = -1;
  l.material = r.material = mat('silver', { side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.07, 4, 8), silver);
  body.rotation.x = Math.PI / 2;
  g.add(l, r, body);
  g.scale.setScalar(1.4);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(220,235,255,1)'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.18 }));
  glow.scale.setScalar(0.22);
  glow.raycast = () => {};
  g.add(glow);
  return g;
}

export { emissive };
