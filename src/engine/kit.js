import * as THREE from 'three';
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getTex, glowTexture, flameTexture } from './textures.js';

const perlin = new ImprovedNoise();
export const noise3 = (x, y, z) => perlin.noise(x, y, z);
export function fbm(x, y, z, oct = 4) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += perlin.noise(x * f, y * f, z * f) * a;
    n += a;
    a *= 0.5;
    f *= 2.03;
  }
  return s / n;
}
export const rad = (d) => (d * Math.PI) / 180;
/** Unit vector on the ground plane for a compass bearing (0 = north = -Z). */
export const dirOf = (bearing) => new THREE.Vector3(Math.sin(rad(bearing)), 0, -Math.cos(rad(bearing)));
export const at = (bearing, dist, y = 0) => dirOf(bearing).multiplyScalar(dist).setY(y);

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Box-projected UVs in world units. Makes procedural textures wrap any shape. */
export function boxUV(geo, tile = 2, offset = new THREE.Vector3()) {
  geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + offset.x, y = p.getY(i) + offset.y, z = p.getZ(i) + offset.z;
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) (u = x), (v = z);
    else if (ax >= az) (u = z), (v = y);
    else (u = x), (v = y);
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// ---------------------------------------------------------------------------
// Materials (shared, cached)
// ---------------------------------------------------------------------------
const mats = new Map();
export function mat(name, extra = {}) {
  const key = name + JSON.stringify(extra);
  if (mats.has(key)) return mats.get(key);
  let m;
  const T = (n) => getTex(n);
  switch (name) {
    case 'rock':
      m = new THREE.MeshStandardMaterial({ ...T('rock'), color: 0xffffff, roughness: 1, normalScale: new THREE.Vector2(1.2, 1.2) });
      break;
    case 'wetrock':
      m = new THREE.MeshStandardMaterial({ ...T('wetrock'), roughness: 1, normalScale: new THREE.Vector2(1, 1) });
      break;
    case 'ground':
      m = new THREE.MeshStandardMaterial({ ...T('ground'), roughness: 1 });
      break;
    case 'ashlar':
      m = new THREE.MeshStandardMaterial({ ...T('ashlar'), roughness: 1, color: 0xe8e0d0 });
      break;
    case 'paleStone':
      m = new THREE.MeshStandardMaterial({ ...T('ashlar'), map: T('rock').map, roughness: 0.9, color: 0xfff4e0 });
      break;
    case 'wood':
      m = new THREE.MeshStandardMaterial({ ...T('wood'), roughness: 1 });
      break;
    case 'bronze':
      m = new THREE.MeshStandardMaterial({ ...T('metal'), metalness: 1, roughness: 1, color: 0xb08050 });
      break;
    case 'brass':
      m = new THREE.MeshStandardMaterial({ ...T('metal'), metalness: 1, roughness: 0.7, color: 0xffd28a });
      break;
    case 'iron':
      m = new THREE.MeshStandardMaterial({ ...T('iron'), metalness: 0.6, roughness: 1 });
      break;
    case 'gold':
      m = new THREE.MeshStandardMaterial({ color: 0xffc35a, metalness: 1, roughness: 0.25, normalMap: T('metal').normalMap });
      break;
    case 'silver':
      m = new THREE.MeshStandardMaterial({ color: 0xe8eef5, metalness: 1, roughness: 0.2 });
      break;
    case 'water':
      m = new THREE.MeshStandardMaterial({
        color: 0x050a0c,
        roughness: 0.06,
        metalness: 0.1,
        normalMap: T('water').normalMap,
        normalScale: new THREE.Vector2(0.25, 0.25),
        envMapIntensity: 1.4,
      });
      break;
    case 'glass':
      m = new THREE.MeshStandardMaterial({ color: 0xbfd8d0, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.25, depthWrite: false });
      break;
    case 'dark':
      m = new THREE.MeshStandardMaterial({ color: 0x0a0908, roughness: 1 });
      break;
    case 'cloth':
      m = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 1 });
      break;
    default:
      m = new THREE.MeshStandardMaterial({ color: 0x888888 });
  }
  Object.assign(m, extra);
  if (extra.color !== undefined) m.color = new THREE.Color(extra.color);
  if (extra.emissive !== undefined) m.emissive = new THREE.Color(extra.emissive);
  m.userData.shared = true;
  mats.set(key, m);
  return m;
}

export function emissive(color, intensity = 2, base = 0x000000) {
  return mat('glow', { color: base, emissive: color, emissiveIntensity: intensity, roughness: 0.6 });
}

// ---------------------------------------------------------------------------
// Builder context. Each scene gets one; it tracks updates, props and lights.
// ---------------------------------------------------------------------------
export class Kit {
  constructor(quality) {
    this.root = new THREE.Group();
    this.updaters = [];
    this.props = {};
    this.quality = quality; // 0 low, 1 med, 2 high
    this.lights = [];
  }
  add(o) {
    this.root.add(o);
    return o;
  }
  onUpdate(fn) {
    this.updaters.push(fn);
  }
  /** Register an interactive object so it can be tapped and hidden. */
  prop(id, obj, { glint = false } = {}) {
    obj.traverse((c) => (c.userData.propId = id));
    obj.userData.propId = id;
    this.props[id] = obj;
    if (glint) {
      const box = new THREE.Box3().setFromObject(obj);
      const c = box.getCenter(new THREE.Vector3());
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,236,190,1)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      s.position.copy(obj.worldToLocal(c.clone()));
      s.scale.setScalar(0.35);
      s.raycast = () => {};
      obj.add(s);
      const ph = Math.random() * 6;
      this.onUpdate((t) => {
        const k = Math.pow(Math.max(0, Math.sin(t * 1.6 + ph)), 6);
        s.material.opacity = 0.1 + k * 0.6;
        s.scale.setScalar(0.15 + k * 0.25);
      });
    }
    return obj;
  }

  mesh(geo, material, pos, rotY = 0) {
    const m = new THREE.Mesh(geo, material);
    if (pos) m.position.copy(pos);
    m.rotation.y = rotY;
    return m;
  }

  // ---- Lights -------------------------------------------------------------
  light(color, intensity, pos, distance = 20, { flicker = 0, decay = 1.6 } = {}) {
    const l = new THREE.PointLight(color, intensity, distance, decay);
    l.position.copy(pos);
    this.add(l);
    this.lights.push(l);
    if (flicker) {
      const base = intensity, ph = Math.random() * 100;
      this.onUpdate((t) => {
        const f = noise3(t * 4 + ph, ph, 0) * 0.6 + noise3(t * 11 + ph, 0, ph) * 0.4;
        l.intensity = base * (l.userData.gain || 1) * (1 + f * flicker);
      });
    }
    return l;
  }

  flame(pos, scale = 1, { light = true, color = 0xff9a40, intensity = 14, distance = 14 } = {}) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const sm = new THREE.SpriteMaterial({ map: flameTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    const f = new THREE.Sprite(sm);
    f.center.set(0.5, 0.1);
    f.scale.set(0.18 * scale, 0.36 * scale, 1);
    g.add(f);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,160,70,0.9)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
    glow.scale.setScalar(1.1 * scale);
    glow.position.y = 0.1 * scale;
    g.add(glow);
    f.raycast = glow.raycast = () => {};
    this.add(g);
    const ph = Math.random() * 100;
    this.onUpdate((t) => {
      const n = noise3(t * 6 + ph, 0, 0);
      f.scale.set(0.18 * scale * (1 + n * 0.15), 0.36 * scale * (1 + noise3(0, t * 7 + ph, 0) * 0.25), 1);
      f.material.rotation = n * 0.12;
      glow.material.opacity = 0.4 + n * 0.15;
    });
    if (light) this.light(color, intensity, pos.clone().add(new THREE.Vector3(0, 0.15 * scale, 0)), distance, { flicker: 0.35 });
    return g;
  }

  /** Wall torch: iron bracket + flame + light. Bearing is where it sits; it faces center. */
  torch(pos, facing = 0, opts) {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.rotation.y = -rad(facing);
    const iron = mat('iron');
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.45, 8), iron);
    stem.rotation.x = -0.5;
    stem.position.set(0, -0.12, -0.12);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.12, 10, 1, true), iron);
    cup.position.set(0, 0.06, -0.02);
    const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.45, 8), mat('wood'));
    wood.position.set(0, 0.0, -0.02);
    const pitch = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mat('dark'));
    pitch.position.set(0, 0.24, -0.02);
    g.add(stem, cup, wood, pitch);
    this.add(g);
    const fp = new THREE.Vector3(0, 0.26, -0.02).applyEuler(g.rotation).add(pos);
    this.flame(fp, 1.2, opts);
    return g;
  }

  // ---- Terrain ------------------------------------------------------------
  /**
   * Organic cave shell around the origin. Tunnels are pushed out at exit bearings.
   * exits: [{ bearing, w (deg), h (m) }]
   */
  cave({ r = 9, h = 7, exits = [], seed = 1, mat: matName = 'rock', rough = 1, seg = 0, floorY = 0, squash = 1, tile = 3 } = {}) {
    const q = this.quality;
    const SEG = seg || [72, 96, 128][q];
    const RINGS = Math.round(SEG / 2.4);
    const pos = [];
    const idx = [];
    const ex = exits.map((e) => ({ b: rad(e.bearing), w: rad(e.w || 22), h: e.h || 3.2, depth: e.depth || 3.5 }));
    for (let j = 0; j <= RINGS; j++) {
      const v = j / RINGS;
      const e = -0.18 + v * (Math.PI / 2 + 0.18);
      for (let i = 0; i <= SEG; i++) {
        const phi = (i / SEG) * Math.PI * 2;
        const sx = Math.sin(phi), sz = -Math.cos(phi);
        const ce = Math.cos(Math.max(0, e));
        let R = r;
        let y = Math.sin(e) * h + floorY;
        // tunnels
        let tun = 0;
        for (const t of ex) {
          let d = Math.abs(((phi - t.b + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          const ang = 1 - smooth(t.w * 0.35, t.w, d);
          const vert = 1 - smooth(t.h * 0.7, t.h * 1.15, y - floorY);
          tun = Math.max(tun, ang * vert * t.depth);
        }
        const px = sx * R * ce, pz = sz * R * ce;
        const big = fbm(px * 0.12 + seed, y * 0.18, pz * 0.12, 3);
        const small = fbm(px * 0.6, y * 0.6 + seed, pz * 0.6, 3);
        const disp = (big * r * 0.22 + small * 0.45 * rough) * (1 - tun * 0.08);
        const Rf = (R + disp) * (1 + tun) * ce;
        const yy = e < 0 ? floorY + e * 2 : y * squash + small * 0.3 * Math.sin(e) * rough;
        pos.push(sx * Rf, yy, sz * Rf);
      }
    }
    for (let j = 0; j < RINGS; j++)
      for (let i = 0; i < SEG; i++) {
        const a = j * (SEG + 1) + i, b = a + SEG + 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    boxUV(geo, tile);
    // flip faces to point inward
    const m = mat(matName).clone();
    m.userData = {};
    m.side = THREE.BackSide;
    const mesh = new THREE.Mesh(geo, m);
    this.add(mesh);
    return mesh;
  }

  /** Uneven ground plane. */
  ground(size = 40, { y = 0, matName = 'ground', bump = 0.15, tile = 3, seg = 0, hole = null } = {}) {
    const S = seg || [48, 72, 96][this.quality];
    const geo = new THREE.PlaneGeometry(size, size, S, S);
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      let hh = fbm(x * 0.3, 0, z * 0.3, 3) * bump * 2 + fbm(x * 1.5, 3, z * 1.5, 2) * bump * 0.4;
      if (hole) hh = hole(x, z, hh);
      p.setY(i, y + hh);
    }
    boxUV(geo, tile);
    const mesh = new THREE.Mesh(geo, mat(matName));
    this.add(mesh);
    return mesh;
  }

  rock(pos, size = 1, { seed = 1, matName = 'rock', flat = 0.7 } = {}) {
    const geo = new THREE.IcosahedronGeometry(1, this.quality ? 3 : 2);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const d = 1 + fbm(v.x * 1.3 + seed, v.y * 1.3, v.z * 1.3, 3) * 0.55;
      v.multiplyScalar(d);
      v.y *= flat;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.scale(size, size, size);
    boxUV(geo, 2, pos);
    const m = new THREE.Mesh(geo, mat(matName));
    m.position.copy(pos);
    m.rotation.y = seed * 1.7;
    this.add(m);
    return m;
  }

  scatterRocks(n, rMin, rMax, { seed = 3, size = [0.2, 0.7], avoid = [], y = 0, matName } = {}) {
    const R = seeded(seed);
    for (let i = 0; i < n; i++) {
      const b = R() * 360;
      if (avoid.some((a) => Math.abs(((b - a + 540) % 360) - 180) < 22)) continue;
      const d = rMin + R() * (rMax - rMin);
      const s = size[0] + R() * (size[1] - size[0]);
      this.rock(at(b, d, y + s * 0.1), s, { seed: i + seed, matName });
    }
  }

  /** Stalactites (and optional stalagmites), merged into one mesh. */
  stalactites(n, rMax, ceilingAt, { seed = 5, len = [0.5, 2.2], up = false, matName = 'wetrock' } = {}) {
    const R = seeded(seed);
    const geos = [];
    for (let i = 0; i < n; i++) {
      const b = R() * 360, d = Math.sqrt(R()) * rMax;
      const p = at(b, d);
      const L = len[0] + R() * (len[1] - len[0]);
      const w = L * (0.08 + R() * 0.08);
      const g = new THREE.ConeGeometry(w, L, 7, 4);
      const pp = g.attributes.position;
      for (let k = 0; k < pp.count; k++) {
        const x = pp.getX(k), y = pp.getY(k), z = pp.getZ(k);
        const s = 1 + noise3(x * 4 + i, y * 3, z * 4) * 0.35;
        pp.setXYZ(k, x * s, y, z * s);
      }
      if (!up) g.rotateX(Math.PI);
      const cy = ceilingAt(p.x, p.z);
      g.translate(p.x, up ? cy + L / 2 - 0.05 : cy - L / 2 + 0.1, p.z);
      geos.push(g);
    }
    if (!geos.length) return null;
    const merged = mergeGeometries(geos.map((g) => g.toNonIndexed()));
    boxUV(merged, 1.5);
    const m = new THREE.Mesh(merged, mat(matName));
    this.add(m);
    return m;
  }

  // ---- Architecture --------------------------------------------------------
  pillar(pos, h = 6, r = 0.45, { matName = 'paleStone', fluted = true, capital = true } = {}) {
    const g = new THREE.Group();
    g.position.copy(pos);
    const shaftPts = [];
    const segs = 24;
    const geo = new THREE.CylinderGeometry(r * 0.92, r, h, fluted ? 32 : 16, 8, true);
    if (fluted) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        const a = Math.atan2(z, x);
        const k = 1 - Math.pow(Math.abs(Math.sin(a * 8)), 3) * 0.06;
        p.setX(i, x * k);
        p.setZ(i, z * k);
      }
    }
    geo.translate(0, h / 2, 0);
    boxUV(geo, 1.5, pos);
    g.add(new THREE.Mesh(geo, mat(matName)));
    if (capital) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.35, r * 1.5, 0.45, 20), mat(matName));
      base.position.y = 0.22;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.6, r * 1.05, 0.6, 20), mat(matName));
      cap.position.y = h - 0.3;
      const abacus = new THREE.Mesh(new THREE.BoxGeometry(r * 3.4, 0.3, r * 3.4), mat(matName));
      abacus.position.y = h + 0.1;
      g.add(base, cap, abacus);
    }
    void shaftPts;
    void segs;
    this.add(g);
    return g;
  }

  box(size, pos, matName = 'ashlar', { tile = 2, rotY = 0 } = {}) {
    const geo = new THREE.BoxGeometry(size.x, size.y, size.z);
    geo.rotateY(rotY);
    boxUV(geo, tile, pos);
    const m = new THREE.Mesh(geo, typeof matName === 'string' ? mat(matName) : matName);
    m.position.copy(pos);
    this.add(m);
    return m;
  }

  /** A wall with an arched opening, as an extrusion. */
  archWall(width, height, openW, openH, depth, matName = 'ashlar', { tile = 2 } = {}) {
    const s = new THREE.Shape();
    s.moveTo(-width / 2, 0);
    s.lineTo(width / 2, 0);
    s.lineTo(width / 2, height);
    s.lineTo(-width / 2, height);
    s.lineTo(-width / 2, 0);
    if (openW > 0) {
      const hole = new THREE.Path();
      const r = openW / 2;
      hole.moveTo(-r, 0);
      hole.lineTo(-r, openH - r);
      hole.absarc(0, openH - r, r, Math.PI, 0, true);
      hole.lineTo(r, 0);
      hole.lineTo(-r, 0);
      s.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 16 });
    geo.translate(0, 0, -depth / 2);
    boxUV(geo, tile);
    return new THREE.Mesh(geo, mat(matName));
  }

  lathe(points, matName, segs = 32) {
    const geo = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segs);
    return new THREE.Mesh(geo, typeof matName === 'string' ? mat(matName) : matName);
  }

  /** Water surface with drifting ripples. */
  water(w, d, pos, { color } = {}) {
    const geo = new THREE.PlaneGeometry(w, d, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const m = mat('water').clone();
    m.userData = {};
    m.normalMap = m.normalMap.clone();
    m.normalMap.repeat.set(w / 6, d / 6);
    if (color) m.color = new THREE.Color(color);
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.copy(pos);
    this.add(mesh);
    this.onUpdate((t) => {
      m.normalMap.offset.set(t * 0.006, t * 0.004);
    });
    return mesh;
  }

  /** Floating dust or spores lit by the scene. One draw call. */
  motes(n, center, size, { color = 0xffe2b0, px = 2.2, speed = 0.15, opacity = 0.6 } = {}) {
    const count = Math.round(n * [0.5, 0.8, 1][this.quality]);
    const geo = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      p[i * 3] = (Math.random() - 0.5) * size.x;
      p[i * 3 + 1] = Math.random() * size.y;
      p[i * 3 + 2] = (Math.random() - 0.5) * size.z;
      seed[i] = Math.random() * 100;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        t: { value: 0 },
        color: { value: new THREE.Color(color) },
        px: { value: px * Math.min(2, window.devicePixelRatio || 1) },
        sizeY: { value: size.y },
        speed: { value: speed },
        opacity: { value: opacity },
      },
      vertexShader: `
        attribute float seed; uniform float t, px, sizeY, speed; varying float vA;
        void main(){
          vec3 p = position;
          float tt = t*speed + seed;
          p.x += sin(tt*0.7+seed)*0.6; p.z += cos(tt*0.5+seed*1.3)*0.6;
          p.y = mod(p.y + t*speed*0.3, sizeY);
          vec4 mv = modelViewMatrix * vec4(p,1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = px * (6.0 / -mv.z) * (0.6 + 0.4*sin(seed*3.1));
          vA = (0.5+0.5*sin(t*1.3+seed*7.0)) * smoothstep(0.0, 1.5, p.y) * smoothstep(sizeY, sizeY-1.5, p.y);
        }`,
      fragmentShader: `
        uniform vec3 color; uniform float opacity; varying float vA;
        void main(){ float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d); gl_FragColor = vec4(color, a*vA*opacity); }`,
    });
    const pts = new THREE.Points(geo, m);
    pts.position.copy(center);
    pts.frustumCulled = false;
    pts.raycast = () => {};
    this.add(pts);
    this.onUpdate((t) => (m.uniforms.t.value = t));
    return pts;
  }

  /** Billboard glow, e.g. for crystals or lamp halos. */
  glow(pos, size, color = 'rgba(255,200,120,1)', opacity = 0.6) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(color), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity }));
    s.position.copy(pos);
    s.scale.setScalar(size);
    s.raycast = () => {};
    this.add(s);
    return s;
  }

  /** A hanging brass lantern prop. */
  lanternModel({ lit = false } = {}) {
    const g = new THREE.Group();
    const brass = mat('brass');
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.05, 16), brass);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 16), brass);
    top.position.y = 0.3;
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 16, 1, true), lit ? emissive(0xffb060, 1.5, 0x331a00) : mat('glass'));
    glass.position.y = 0.14;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.008, 6, 16), brass);
    ring.position.y = 0.38;
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 4), brass);
      bar.position.set(Math.cos((i * Math.PI) / 2) * 0.085, 0.14, Math.sin((i * Math.PI) / 2) * 0.085);
      g.add(bar);
    }
    g.add(base, top, glass, ring);
    return g;
  }

  /** Simple robed figure for statues and murals. */
  figure(matName = 'paleStone', { scale = 1, armUp = true } = {}) {
    const g = new THREE.Group();
    const m = mat(matName);
    const robe = this.lathe([[0, 0], [0.55, 0], [0.5, 0.3], [0.38, 1.0], [0.3, 1.45], [0.22, 1.6], [0, 1.62]], m, 24);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), m);
    head.position.y = 1.78;
    head.scale.set(1, 1.15, 1);
    const hood = this.lathe([[0, 2.0], [0.15, 1.95], [0.22, 1.78], [0.22, 1.6], [0.2, 1.55]], m, 16);
    g.add(robe, head, hood);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), m);
    if (armUp) {
      arm.position.set(0.32, 1.75, 0);
      arm.rotation.z = -0.35;
    } else {
      arm.position.set(0.3, 1.25, 0.15);
      arm.rotation.x = 0.8;
    }
    g.add(arm);
    const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.75, 8), m);
    arm2.position.set(-0.3, 1.2, 0.18);
    arm2.rotation.set(0.9, 0, 0.3);
    g.add(arm2);
    g.scale.setScalar(scale);
    return g;
  }

  update(t, dt) {
    for (const u of this.updaters) u(t, dt);
  }
}

function smooth(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export { smooth };
