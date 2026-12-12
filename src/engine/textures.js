import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';

// Procedural, tileable PBR-ish textures generated on a canvas at runtime.
// No image downloads: the whole game ships as code.

const cache = new Map();
let SIZE = 512;
export function setTextureSize(n) {
  SIZE = n;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tileable fbm using 4D simplex noise on a torus.
function makeField(size, seed, { octaves = 5, scale = 2, ridge = 0, warp = 0 } = {}) {
  const sn = new SimplexNoise({ random: rng(seed) });
  const f = new Float32Array(size * size);
  const TAU = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    const v = (y / size) * TAU;
    const cy = Math.cos(v), sy = Math.sin(v);
    for (let x = 0; x < size; x++) {
      const u = (x / size) * TAU;
      const cx = Math.cos(u), sx = Math.sin(u);
      let amp = 1, freq = scale, sum = 0, norm = 0;
      let wx = 0;
      if (warp) wx = sn.noise4d(cx * 0.7, sx * 0.7, cy * 0.7, sy * 0.7) * warp;
      for (let o = 0; o < octaves; o++) {
        let n = sn.noise4d(cx * freq + wx, sx * freq, cy * freq, sy * freq + wx);
        if (ridge && o < 3) n = 1 - Math.abs(n) * 2 * ridge + (1 - ridge) * n;
        sum += n * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2;
      }
      f[y * size + x] = sum / norm;
    }
  }
  // normalize to 0..1
  let mn = Infinity, mx = -Infinity;
  for (const v of f) {
    if (v < mn) mn = v;
    if (v > mx) mx = v;
  }
  const r = mx - mn || 1;
  for (let i = 0; i < f.length; i++) f[i] = (f[i] - mn) / r;
  return f;
}

function canvasTex(size, fill, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  fill(img.data);
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function normalFromHeight(h, size, strength) {
  return canvasTex(
    size,
    (d) => {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const l = h[y * size + ((x - 1 + size) % size)];
          const r = h[y * size + ((x + 1) % size)];
          const u = h[((y - 1 + size) % size) * size + x];
          const dn = h[((y + 1) % size) * size + x];
          let nx = (l - r) * strength, ny = (dn - u) * strength, nz = 1;
          const len = Math.hypot(nx, ny, nz);
          const i = (y * size + x) * 4;
          d[i] = ((nx / len) * 0.5 + 0.5) * 255;
          d[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
          d[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
          d[i + 3] = 255;
        }
      }
    },
    false
  );
}

const lerp = (a, b, t) => a + (b - a) * t;
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

function colorize(h, size, stops, tint, tintAmt = 0.15, seed = 1) {
  const t2 = tint ? makeField(size, seed + 99, { octaves: 3, scale: 1 }) : null;
  const S = stops.map(([p, c]) => [p, hex(c)]);
  return canvasTex(size, (d) => {
    for (let i = 0; i < size * size; i++) {
      const v = h[i];
      let k = 0;
      while (k < S.length - 2 && v > S[k + 1][0]) k++;
      const [p0, c0] = S[k], [p1, c1] = S[k + 1];
      const t = Math.min(1, Math.max(0, (v - p0) / (p1 - p0)));
      let r = lerp(c0[0], c1[0], t), g = lerp(c0[1], c1[1], t), b = lerp(c0[2], c1[2], t);
      if (t2) {
        const m = (t2[i] - 0.5) * tintAmt * 2;
        const tc = hex(tint);
        r = lerp(r, tc[0], Math.max(0, m)) * (1 - Math.max(0, -m) * 0.6);
        g = lerp(g, tc[1], Math.max(0, m)) * (1 - Math.max(0, -m) * 0.6);
        b = lerp(b, tc[2], Math.max(0, m)) * (1 - Math.max(0, -m) * 0.6);
      }
      d[i * 4] = r;
      d[i * 4 + 1] = g;
      d[i * 4 + 2] = b;
      d[i * 4 + 3] = 255;
    }
  });
}

function roughFrom(h, size, base, amt, invert = false) {
  return canvasTex(
    size,
    (d) => {
      for (let i = 0; i < size * size; i++) {
        const v = invert ? 1 - h[i] : h[i];
        const r = Math.min(1, Math.max(0, base + (v - 0.5) * amt)) * 255;
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = r;
        d[i * 4 + 3] = 255;
      }
    },
    false
  );
}

const RECIPES = {
  rock: (s) => {
    const h = makeField(s, 11, { octaves: 6, scale: 1.5, ridge: 0.7, warp: 0.8 });
    return {
      map: colorize(h, s, [[0, 0x1c1a19], [0.35, 0x3a3633], [0.65, 0x5c5650], [1, 0x8a8178]], 0x4a3d30, 0.25, 11),
      normalMap: normalFromHeight(h, s, 9),
      roughnessMap: roughFrom(h, s, 0.85, 0.3),
    };
  },
  wetrock: (s) => {
    const h = makeField(s, 23, { octaves: 6, scale: 2, ridge: 0.5, warp: 1.2 });
    return {
      map: colorize(h, s, [[0, 0x121414], [0.4, 0x262a29], [0.7, 0x3d4240], [1, 0x63655e]], 0x2c3a30, 0.3, 23),
      normalMap: normalFromHeight(h, s, 7),
      roughnessMap: roughFrom(h, s, 0.45, 0.6, true),
    };
  },
  ashlar: (s) => {
    const n = makeField(s, 31, { octaves: 5, scale: 3 });
    const rows = 4, cols = 2;
    const h = new Float32Array(s * s);
    const r = rng(31);
    const tints = Array.from({ length: rows * cols * 2 }, () => r());
    const tintIdx = new Float32Array(s * s);
    for (let y = 0; y < s; y++) {
      const row = Math.floor((y / s) * rows);
      const off = row % 2 ? 0.5 : 0;
      const fy = ((y / s) * rows) % 1;
      for (let x = 0; x < s; x++) {
        const fxRaw = (x / s) * cols + off;
        const col = Math.floor(fxRaw) % cols;
        const fx = fxRaw % 1;
        const edge = Math.min(fx, 1 - fx, fy * 0.5, (1 - fy) * 0.5) * 2;
        const mortar = Math.min(1, edge / 0.035);
        const bevel = Math.min(1, edge / 0.09);
        const i = y * s + x;
        h[i] = mortar * (0.55 + bevel * 0.25) + n[i] * 0.2 * mortar;
        tintIdx[i] = tints[row * cols + col];
      }
    }
    const map = canvasTex(s, (d) => {
      for (let i = 0; i < s * s; i++) {
        const t = tintIdx[i];
        const base = 70 + t * 40 + n[i] * 60;
        const m = h[i] < 0.3 ? 0.45 : 1;
        d[i * 4] = base * m * 1.02;
        d[i * 4 + 1] = base * m * 0.97;
        d[i * 4 + 2] = base * m * 0.88;
        d[i * 4 + 3] = 255;
      }
    });
    return { map, normalMap: normalFromHeight(h, s, 6), roughnessMap: roughFrom(n, s, 0.8, 0.3) };
  },
  wood: (s) => {
    const n = makeField(s, 41, { octaves: 4, scale: 2 });
    const planks = 6;
    const h = new Float32Array(s * s);
    const col = new Float32Array(s * s);
    const r = rng(41);
    const pt = Array.from({ length: planks }, () => r());
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const fx = (x / s) * planks;
        const p = Math.floor(fx);
        const e = Math.min(fx % 1, 1 - (fx % 1));
        const i = y * s + x;
        const grain = Math.sin((y / s) * 80 + n[i] * 12 + pt[p] * 20) * 0.5 + 0.5;
        h[i] = Math.min(1, e / 0.04) * (0.6 + grain * 0.15);
        col[i] = grain * 0.35 + n[i] * 0.4 + pt[p] * 0.25;
      }
    }
    return {
      map: colorize(col, s, [[0, 0x2a1d12], [0.5, 0x4d3521], [1, 0x6e5034]]),
      normalMap: normalFromHeight(h, s, 5),
      roughnessMap: roughFrom(n, s, 0.75, 0.2),
    };
  },
  metal: (s) => {
    const h = makeField(s, 51, { octaves: 5, scale: 3, warp: 1 });
    return {
      map: colorize(h, s, [[0, 0x2a2420], [0.45, 0x8a6a42], [0.75, 0xb08a55], [1, 0xc9a86a]], 0x3f6b5a, 0.35, 51),
      normalMap: normalFromHeight(h, s, 2),
      roughnessMap: roughFrom(h, s, 0.4, 0.5, true),
    };
  },
  iron: (s) => {
    const h = makeField(s, 61, { octaves: 6, scale: 3, warp: 1.5 });
    return {
      map: colorize(h, s, [[0, 0x1a1513], [0.5, 0x3a2a22], [0.75, 0x6b3a1e], [1, 0x8a4a22]]),
      normalMap: normalFromHeight(h, s, 4),
      roughnessMap: roughFrom(h, s, 0.75, 0.3),
    };
  },
  ground: (s) => {
    const h = makeField(s, 71, { octaves: 6, scale: 3, ridge: 0.3, warp: 0.6 });
    return {
      map: colorize(h, s, [[0, 0x1b1a17], [0.4, 0x302c26], [0.7, 0x4a443b], [1, 0x6a6255]], 0x34402a, 0.3, 71),
      normalMap: normalFromHeight(h, s, 6),
      roughnessMap: roughFrom(h, s, 0.9, 0.2),
    };
  },
  water: (s) => {
    // Sum of tileable sine waves gives a seamless ripple normal map.
    const h = new Float32Array(s * s);
    const r = rng(81);
    const waves = Array.from({ length: 14 }, () => ({
      kx: Math.round((r() - 0.5) * 10),
      ky: Math.round((r() - 0.5) * 10),
      ph: r() * 6.28,
      a: 0.3 + r(),
    }));
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        let v = 0;
        for (const w of waves) v += Math.sin(((x * w.kx + y * w.ky) / s) * Math.PI * 2 + w.ph) * w.a / (1 + Math.hypot(w.kx, w.ky) * 0.3);
        h[y * s + x] = v * 0.08 + 0.5;
      }
    return { normalMap: normalFromHeight(h, s, 4) };
  },
};

export function getTex(name) {
  if (!cache.has(name)) cache.set(name, RECIPES[name](SIZE));
  return cache.get(name);
}

/** Soft round sprite for particles, glows, flames. */
export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const key = 'glow' + inner + outer;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.55)'));
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Flame texture: teardrop gradient. */
export function flameTexture() {
  if (cache.has('flame')) return cache.get('flame');
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(64, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 64; x++) {
      const nx = (x - 32) / 32, ny = y / 128; // 0 top .. 1 bottom
      const width = Math.pow(ny, 0.7) * (1 - Math.pow(ny, 6)) * 0.95;
      const d = Math.abs(nx) / Math.max(0.001, width);
      let a = Math.max(0, 1 - d * d) * Math.min(1, ny * 3);
      const core = Math.max(0, 1 - d * 1.6) * Math.max(0, ny - 0.45) * 2.2;
      const i = (y * 64 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = Math.min(255, 120 + core * 135 + a * 40);
      img.data[i + 2] = Math.min(255, 30 + core * 200);
      img.data[i + 3] = Math.min(255, a * 255);
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('flame', t);
  return t;
}

/** Text drawn onto a texture (inscriptions, signs). */
export function textTexture(lines, { w = 512, h = 256, color = '#d8c9a8', bg = null, font = 'Cormorant Garamond, Georgia, serif', size = 40 } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.fillStyle = color;
  g.font = `600 ${size}px ${font}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = size * 1.25;
  lines.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
