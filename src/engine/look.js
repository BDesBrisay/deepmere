import * as THREE from 'three';

// Look-around controller: drag (touch/mouse), device gyro, keyboard.
// Yaw is a compass bearing in degrees (0 = north, clockwise). Pitch in degrees (+ is up).

const zee = new THREE.Vector3(0, 0, 1);
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
const tmpE = new THREE.Euler();
const tmpQ = new THREE.Quaternion();
const tmpQ0 = new THREE.Quaternion();

export class Look {
  constructor(el, { onTap } = {}) {
    this.el = el;
    this.yaw = 0;
    this.pitch = 0;
    this.tYaw = 0;
    this.tPitch = 0;
    this.vYaw = 0;
    this.onTap = onTap;
    this.gyro = false;
    this.gyroRef = null;
    this.gyroYaw = 0;
    this.gyroPitch = 0;
    this.locked = false;
    this.pitchMin = -55;
    this.pitchMax = 70;
    this.sens = 0.22;
    this._pointers = new Map();
    this._bind();
  }

  _bind() {
    const el = this.el;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture?.(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), moved: false });
      this.vYaw = 0;
    });
    el.addEventListener('pointermove', (e) => {
      const p = this._pointers.get(e.pointerId);
      if (!p || this.locked) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 8) p.moved = true;
      const s = this.sens * (e.pointerType === 'mouse' ? 0.9 : 1) * (70 / 70);
      this.tYaw -= dx * s;
      this.tPitch = clamp(this.tPitch + dy * s, this.pitchMin, this.pitchMax);
      this.vYaw = -dx * s;
    });
    const up = (e) => {
      const p = this._pointers.get(e.pointerId);
      this._pointers.delete(e.pointerId);
      if (!p) return;
      if (!p.moved && performance.now() - p.t < 450 && this.onTap) this.onTap(e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', (e) => this._pointers.delete(e.pointerId));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.tYaw += e.deltaX * 0.15;
        this.tPitch = clamp(this.tPitch - e.deltaY * 0.08, this.pitchMin, this.pitchMax);
      },
      { passive: false }
    );
    this._onOrient = (e) => {
      if (e.alpha == null) return;
      const orient = THREE.MathUtils.degToRad((screen.orientation && screen.orientation.angle) || window.orientation || 0);
      tmpE.set(THREE.MathUtils.degToRad(e.beta), THREE.MathUtils.degToRad(e.alpha), -THREE.MathUtils.degToRad(e.gamma), 'YXZ');
      tmpQ.setFromEuler(tmpE);
      tmpQ.multiply(q1);
      tmpQ.multiply(tmpQ0.setFromAxisAngle(zee, -orient));
      tmpE.setFromQuaternion(tmpQ, 'YXZ');
      const yaw = -THREE.MathUtils.radToDeg(tmpE.y);
      const pitch = THREE.MathUtils.radToDeg(tmpE.x);
      if (!this.gyroRef) this.gyroRef = { yaw, base: this.tYaw };
      this.gyroYaw = yaw;
      this.gyroPitch = pitch;
      this._gyroFresh = true;
    };
  }

  async enableGyro() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== 'granted') return false;
      }
      if (typeof DeviceOrientationEvent === 'undefined') return false;
      this.gyroRef = null;
      this._lastGyroYaw = null;
      window.addEventListener('deviceorientation', this._onOrient);
      this.gyro = true;
      return true;
    } catch {
      return false;
    }
  }

  disableGyro() {
    window.removeEventListener('deviceorientation', this._onOrient);
    this.gyro = false;
    this.gyroRef = null;
  }

  /** Jump instantly (used on entering a room). */
  set(yaw, pitch = 0) {
    this.yaw = this.tYaw = yaw;
    this.pitch = this.tPitch = pitch;
    this.vYaw = 0;
    this._lastGyroYaw = null;
  }

  /** Smoothly turn to a bearing (shortest way). */
  turnTo(yaw, pitch = this.tPitch) {
    const d = ((yaw - this.tYaw + 540) % 360) - 180;
    this.tYaw += d;
    this.tPitch = pitch;
  }

  turnBy(deg) {
    this.tYaw += deg;
  }

  update(dt) {
    if (this.gyro && this._gyroFresh) {
      this._gyroFresh = false;
      if (this._lastGyroYaw != null) {
        const d = ((this.gyroYaw - this._lastGyroYaw + 540) % 360) - 180;
        if (Math.abs(d) < 40) this.tYaw += d;
      }
      this._lastGyroYaw = this.gyroYaw;
      // Phone held upright is ~0 pitch; blend so drag still works vertically.
      this.tPitch = clamp(this.tPitch + (this.gyroPitch - this.tPitch) * 0.25, this.pitchMin, this.pitchMax);
    }
    if (!this._pointers.size && Math.abs(this.vYaw) > 0.01 && !this.gyro) {
      this.tYaw += this.vYaw * 0.9;
      this.vYaw *= 0.88;
    }
    const k = 1 - Math.exp(-dt * (this.gyro ? 18 : 14));
    this.yaw += (this.tYaw - this.yaw) * k;
    this.pitch += (this.tPitch - this.pitch) * k;
  }

  /** Normalized bearing 0..360 */
  get bearing() {
    return ((this.yaw % 360) + 360) % 360;
  }
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
