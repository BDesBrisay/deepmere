import * as THREE from 'three';
import { RECIPES } from './texgen.js';

// Procedural, tileable PBR-ish textures generated on a canvas at runtime.
// No image downloads: the whole game ships as code.

const cache = new Map();
let SIZE = 512;
export function setTextureSize(n) {
  SIZE = n;
}

function toTexture(t) {
  const tex = new THREE.DataTexture(new Uint8Array(t.data.buffer), t.size, t.size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (t.srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
function wrap(set) {
  const out = {};
  for (const [k, v] of Object.entries(set)) out[k] = toTexture(v);
  return out;
}

export const TEXTURE_NAMES = Object.keys(RECIPES);

/** Generate all textures in parallel web workers. Falls back to the main thread. */
export function preloadTextures(onProgress) {
  const names = TEXTURE_NAMES.filter((n) => !cache.has(n));
  if (!names.length) return Promise.resolve();
  let done = 0;
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  return new Promise((resolve) => {
    let workers;
    try {
      workers = Array.from({ length: Math.min(n, names.length) }, () => new Worker(new URL('./texworker.js', import.meta.url), { type: 'module' }));
    } catch {
      names.forEach((nm) => getTex(nm));
      resolve();
      return;
    }
    const queue = [...names];
    const next = (w) => {
      const nm = queue.shift();
      if (!nm) {
        w.terminate();
        return;
      }
      w.postMessage({ name: nm, size: SIZE });
    };
    workers.forEach((w) => {
      w.onmessage = (e) => {
        const { name, set } = e.data;
        if (!cache.has(name)) cache.set(name, wrap(set));
        done++;
        onProgress?.(done / names.length);
        if (done === names.length) resolve();
        next(w);
      };
      w.onerror = () => {
        // Worker failed (old browser): finish on the main thread.
        workers.forEach((x) => x.terminate());
        TEXTURE_NAMES.forEach((nm) => getTex(nm));
        resolve();
      };
      next(w);
    });
  });
}

export function getTex(name) {
  if (!cache.has(name)) cache.set(name, wrap(RECIPES[name](SIZE)));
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
