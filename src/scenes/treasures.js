import * as THREE from 'three';
import { mat, emissive } from '../engine/kit.js';
import { mothModel } from './surface.js';

export function pearlModel() {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xf2eee8, roughness: 0.18, metalness: 0.1, emissive: 0x6a8aa8, emissiveIntensity: 0.35 })
  );
  return m;
}

export function bellModel() {
  const g = new THREE.Group();
  const lathe = new THREE.LatheGeometry(
    [[0, 0.17], [0.03, 0.17], [0.05, 0.14], [0.06, 0.06], [0.085, 0.01], [0.09, 0]].map(([x, y]) => new THREE.Vector2(x, y)),
    24
  );
  const body = new THREE.Mesh(lathe, mat('silver', { side: THREE.DoubleSide }));
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.12, 8), mat('wood', { color: 0x5a3a22 }));
  handle.position.y = 0.23;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), mat('silver'));
  knob.position.y = 0.3;
  g.add(body, handle, knob);
  return g;
}

export function crownModel() {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.06, 24, 1, true), mat('iron', { side: THREE.DoubleSide, metalness: 0.9, roughness: 0.5 }));
  g.add(band);
  const gem = emissive(0xff5a1a, 3, 0x200000);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 4), mat('iron', { metalness: 0.9, roughness: 0.5 }));
    spike.position.set(Math.cos(a) * 0.105, 0.065, Math.sin(a) * 0.105);
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.014), gem);
    s.position.set(Math.cos(a) * 0.112, 0.0, Math.sin(a) * 0.112);
    g.add(spike, s);
  }
  return g;
}

export function astrolabeModel() {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 32), mat('gold'));
  disc.rotation.x = Math.PI / 2;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.012, 8, 32), mat('gold'));
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), emissive(0xfff0b0, 2));
  star.position.z = 0.012;
  g.add(disc, ring, star);
  return g;
}

export function treasureModel(id) {
  if (id === 'moth') return mothModel();
  if (id === 'pearl') return pearlModel();
  if (id === 'bell') return bellModel();
  if (id === 'crown') return crownModel();
  return astrolabeModel();
}
