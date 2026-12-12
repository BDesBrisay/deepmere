import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Kit, noise3 } from './kit.js';
import { Look } from './look.js';
import { setTextureSize } from './textures.js';
import { SCENES } from '../scenes/index.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, vignette: { value: 0.9 }, grain: { value: 0.035 }, fade: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float t, vignette, grain, fade; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + t) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.25, length(d * vec2(1.0, 1.15)));
      c.rgb *= mix(1.0, v, vignette);
      c.rgb += (h(vUv * 911.0) - 0.5) * grain;
      c.rgb = mix(c.rgb, vec3(0.0), fade);
      gl_FragColor = c;
    }`,
};

export class World3D {
  constructor(canvas, { onTap } = {}) {
    this.canvas = canvas;
    const isMobile = matchMedia('(pointer: coarse)').matches;
    this.isMobile = isMobile;
    const saved = localStorage.getItem('deepmere.quality');
    this.quality = saved != null ? +saved : isMobile ? 1 : 2;
    setTextureSize(this.quality === 0 ? 256 : 512);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    this.camera = new THREE.PerspectiveCamera(65, 1, 0.05, 600);
    this.camera.rotation.order = 'YXZ';
    this.look = new Look(canvas, { onTap: (x, y) => onTap && onTap(this.pick(x, y), x, y) });

    // Player's lantern: a warm light that travels with the camera.
    this.lantern = new THREE.PointLight(0xffb36b, 0, 16, 1.7);
    this.lantern.position.set(0.25, -0.3, -0.1);
    this.camera.add(this.lantern);
    this.lanternOn = false;

    this.scene = new THREE.Scene();
    this.scene.add(this.camera);
    this.current = null;
    this.raycaster = new THREE.Raycaster();
    this.clock = new THREE.Clock();
    this.time = 0;
    this.fade = 1;
    this.fadeTarget = 0;
    this._perf = { acc: 0, n: 0, checked: 0 };
    this.pixelRatioCap = [1, 1.5, 2][this.quality];
    this.dpr = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    this._buildComposer();
    this.resize();
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      this.paused = document.hidden;
      if (!this.paused) this.clock.getDelta();
    });
  }

  _buildComposer() {
    const q = this.quality;
    this.composer?.dispose?.();
    const size = this.renderer.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), { type: THREE.HalfFloatType, samples: q >= 2 ? 4 : q === 1 ? 2 : 0 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (q >= 1) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.6, 0.82);
      this.composer.addPass(this.bloom);
    } else this.bloom = null;
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
  }

  setQuality(q) {
    this.quality = q;
    localStorage.setItem('deepmere.quality', q);
    this.pixelRatioCap = [1, 1.5, 2][q];
    this.dpr = Math.min(window.devicePixelRatio || 1, this.pixelRatioCap);
    this._buildComposer();
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(w, h);
    if (this.bloom) this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    // Portrait phones get a wider vertical FOV so you still see the room.
    this.baseFov = w / h < 0.8 ? 78 : w / h < 1.3 ? 68 : 60;
    this.camera.fov = this.baseFov;
    // On portrait screens the HUD covers the lower part, so shift the optical
    // center up: looking level puts the horizon at ~36% from the top.
    if (w / h < 0.8) this.camera.setViewOffset(w, h * 1.28, 0, h * 0.28, w, h);
    else if (h < 500) this.camera.setViewOffset(w, h * 1.1, 0, h * 0.1, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  /** Build a location and swap it in. */
  enter(roomId, state, { yaw, pitch = 0 } = {}) {
    const old = this.current;
    if (old) {
      old.def.leave?.(this);
      this.scene.remove(old.kit.root);
      disposeTree(old.kit.root);
    }
    const kit = new Kit(this.quality);
    const def = SCENES[roomId](kit, state);
    this.scene.add(kit.root);
    this.scene.fog = def.fog || null;
    this.scene.background = def.background ?? (def.fog ? def.fog.color : new THREE.Color(0));
    this.renderer.toneMappingExposure = (def.exposure ?? 1) * 1.15;
    // Underground scenes are tuned brighter so they read on phone screens.
    const gain = def.lightGain ?? 2.4;
    kit.root.traverse((o) => {
      if (o.isHemisphereLight) o.intensity *= gain * 1.3;
      else if (o.isLight) o.intensity *= gain;
    });
    kit.lights.forEach((l) => (l.userData.gain = gain));
    this.camera.position.copy(def.camera || new THREE.Vector3(0, 1.65, 0));
    this.current = { id: roomId, kit, def };
    this.look.pitchMin = def.pitchMin ?? -55;
    this.look.pitchMax = def.pitchMax ?? 70;
    this.look.set(yaw ?? def.yaw ?? 0, def.pitch ?? pitch);
    this.sync(state, false);
    this._captureEnv(def);
    this.fade = 1;
    this.fadeTarget = 0;
  }

  _captureEnv(def) {
    if (this.scene.environment) this.scene.environment.dispose();
    this.scene.environment = null;
    if (def.noEnv) return;
    const rt = new THREE.WebGLCubeRenderTarget(this.quality >= 2 ? 256 : 128, { type: THREE.HalfFloatType });
    const cc = new THREE.CubeCamera(0.1, 400, rt);
    cc.position.copy(this.camera.position);
    if (def.envAt) cc.position.copy(def.envAt);
    this.scene.add(cc);
    // Update once so flames/lights settle, then capture.
    this.current.kit.update(0, 0);
    this.lantern.visible = false;
    cc.update(this.renderer, this.scene);
    this.lantern.visible = true;
    this.scene.remove(cc);
    const env = this.pmrem.fromCubemap(rt.texture).texture;
    rt.dispose();
    this.scene.environment = env;
    this.scene.environmentIntensity = def.envIntensity ?? 0.6;
  }

  sync(state, animate = true) {
    const lit = state.loc.lantern === 'inv' && state.flags.lanternLit;
    this.lanternOn = lit && !this.current?.def.noLantern;
    const kit = this.current.kit;
    // Items: visible only where state puts them.
    for (const [id, obj] of Object.entries(kit.props)) {
      if (id in state.loc) obj.visible = state.loc[id] === this.current.id;
    }
    this.current.def.sync?.(state, animate);
  }

  /** Raycast a tap; returns propId or null. */
  pick(x, y) {
    if (!this.current) return null;
    const v = new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    const props = Object.values(this.current.kit.props).filter((o) => o.visible);
    const hits = this.raycaster.intersectObjects(props, true);
    for (const h of hits) {
      let o = h.object, vis = true;
      while (o) {
        if (!o.visible) vis = false;
        o = o.parent;
      }
      if (vis && h.object.userData.propId) return h.object.userData.propId;
    }
    return null;
  }

  /** Screen position of a prop (for labels). */
  project(id) {
    const o = this.current?.kit.props[id];
    if (!o) return null;
    const box = new THREE.Box3().setFromObject(o);
    const p = box.getCenter(new THREE.Vector3());
    p.project(this.camera);
    if (p.z > 1) return null;
    return { x: (p.x * 0.5 + 0.5) * innerWidth, y: (-p.y * 0.5 + 0.5) * innerHeight };
  }

  /** Fade out, run fn, fade in. */
  async transition(fn, { dolly = 0 } = {}) {
    this.fadeTarget = 1;
    this._dolly = dolly;
    await wait(320);
    await fn();
    this._dolly = 0;
    // let a frame render the new scene before fade in
    await wait(30);
    this.fadeTarget = 0;
  }

  start(onFrame) {
    const loop = () => {
      requestAnimationFrame(loop);
      if (this.paused) return;
      const dt = Math.min(0.1, this.clock.getDelta());
      this.time += dt;
      this.frame(dt);
      onFrame?.(dt);
    };
    loop();
  }

  frame(dt) {
    const t = this.time;
    this.look.update(dt);
    const cam = this.camera;
    cam.rotation.set(THREE.MathUtils.degToRad(this.look.pitch), -THREE.MathUtils.degToRad(this.look.yaw), 0, 'YXZ');
    // gentle breathing sway
    cam.rotation.z = Math.sin(t * 0.6) * 0.002;
    if (this._dolly) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).setY(0).normalize();
      cam.position.addScaledVector(f, dt * this._dolly);
    }
    // Lantern flicker
    const targetI = this.lanternOn ? 22 * (1 + noise3(t * 5, 0, 0) * 0.18) : 0;
    this.lantern.intensity += (targetI - this.lantern.intensity) * Math.min(1, dt * 8);
    this.current?.kit.update(t, dt);
    this.current?.def.update?.(t, dt, this);
    // fade
    this.fade += (this.fadeTarget - this.fade) * Math.min(1, dt * 9);
    this.grade.uniforms.fade.value = this.fade;
    this.grade.uniforms.t.value = t % 10;
    this.composer.render(dt);
    this._autoQuality(dt);
  }

  _autoQuality(dt) {
    const p = this._perf;
    if (this.fade > 0.05) return;
    p.acc += dt;
    p.n++;
    if (p.n < 120) return;
    const avg = p.acc / p.n;
    p.acc = 0;
    p.n = 0;
    this.fps = Math.round(1 / avg);
    if (avg > 1 / 40) {
      if (this.dpr > 1) {
        this.dpr = Math.max(1, this.dpr - 0.25);
        this.resize();
      } else if (this.quality > 0 && !this._lockedQuality) {
        this.setQuality(this.quality - 1);
      }
    }
  }
}

function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    if (m) (Array.isArray(m) ? m : [m]).forEach((mm) => !mm.userData.shared && mm.dispose());
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
