// Procedural sound: ambience and effects synthesized with WebAudio. No audio files.

const PROFILES = {
  shore: { drone: 55, droneGain: 0.012, noise: 'wind', noiseGain: 0.05, drips: 0, crickets: true },
  boathouse: { drone: 62, droneGain: 0.015, noise: 'wind', noiseGain: 0.02, drips: 0.1 },
  stair: { drone: 41, droneGain: 0.03, noise: 'air', noiseGain: 0.02, drips: 0.4 },
  gatehall: { drone: 36.7, droneGain: 0.035, noise: 'air', noiseGain: 0.02, drips: 0.5 },
  grotto: { drone: 49, droneGain: 0.025, noise: 'air', noiseGain: 0.015, drips: 1.0, shimmer: true },
  sluice: { drone: 32.7, droneGain: 0.04, noise: 'water', noiseGain: 0.05, drips: 0.8 },
  chapel: { drone: 43.6, droneGain: 0.03, noise: 'air', noiseGain: 0.015, drips: 1.2 },
  bellhall: { drone: 55, droneGain: 0.03, noise: 'air', noiseGain: 0.03, drips: 0.2, shimmer: true },
  bridge: { drone: 30.9, droneGain: 0.03, noise: 'river', noiseGain: 0.09, drips: 0.2 },
  observatory: { drone: 65.4, droneGain: 0.02, noise: 'air', noiseGain: 0.012, drips: 0.1, shimmer: true },
  forge: { drone: 38.9, droneGain: 0.035, noise: 'fire', noiseGain: 0.03, drips: 0 },
  heart: { drone: 27.5, droneGain: 0.045, noise: 'air', noiseGain: 0.02, drips: 0.3 },
};

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('deepmere.muted') === '1';
  }

  start() {
    if (this.ctx) {
      this.ctx.resume?.();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._impulse(3.2);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.5;
    this.reverb.connect(this.wet).connect(this.master);
    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    this.bus = ctx.createGain();
    this.bus.connect(this.dry);
    this.bus.connect(this.reverb);
    // noise buffer
    const len = ctx.sampleRate * 2;
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b = 0.97 * b + 0.03 * w; // brownish
      d[i] = w * 0.4 + b * 3;
    }
    // drone
    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 220;
    this.droneGain.connect(lp).connect(this.bus);
    this.osc = [0, 1, 2].map((i) => {
      const o = ctx.createOscillator();
      o.type = i === 2 ? 'sine' : 'sawtooth';
      o.frequency.value = 40;
      o.detune.value = [-6, 5, 0][i];
      const g = ctx.createGain();
      g.gain.value = i === 2 ? 1.2 : 0.35;
      o.connect(g).connect(this.droneGain);
      o.start();
      return o;
    });
    // noise bed
    this.noise = ctx.createBufferSource();
    this.noise.buffer = this.noiseBuf;
    this.noise.loop = true;
    this.noiseF = ctx.createBiquadFilter();
    this.noiseF.type = 'bandpass';
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;
    this.noise.connect(this.noiseF).connect(this.noiseGain).connect(this.bus);
    this.noise.start();
    // slow modulation for wind
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 0.08;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 300;
    this.lfo.connect(lfoG).connect(this.noiseF.frequency);
    this.lfo.start();
    this._tick();
    if (this.room) this.setRoom(this.room);
  }

  _impulse(sec) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('deepmere.muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.1);
  }

  setRoom(id) {
    this.room = id;
    if (!this.ctx) return;
    const p = PROFILES[id] || PROFILES.gatehall;
    this.profile = p;
    const t = this.ctx.currentTime;
    this.osc.forEach((o, i) => o.frequency.setTargetAtTime(p.drone * (i === 2 ? 0.5 : 1), t, 0.8));
    this.droneGain.gain.setTargetAtTime(p.droneGain, t, 1.0);
    const nf = { wind: [500, 0.6], air: [300, 0.8], water: [900, 0.7], river: [420, 0.5], fire: [1400, 1.2] }[p.noise];
    this.noiseF.frequency.setTargetAtTime(nf[0], t, 0.5);
    this.noiseF.Q.value = nf[1];
    this.noiseGain.gain.setTargetAtTime(p.noiseGain, t, 1.0);
    this.wet.gain.setTargetAtTime(id === 'shore' ? 0.15 : id === 'boathouse' ? 0.25 : 0.6, t, 0.5);
  }

  _tick() {
    const loop = () => {
      if (!this.ctx) return;
      const p = this.profile;
      if (p && !document.hidden) {
        if (p.drips && Math.random() < p.drips * 0.25) this.drip();
        if (p.crickets && Math.random() < 0.35) this.cricket();
        if (p.shimmer && Math.random() < 0.06) this.shimmer();
        if (p.noise === 'fire' && Math.random() < 0.5) this.crackle();
      }
      setTimeout(loop, 500);
    };
    loop();
  }

  _env(node, t, a, peak, dec) {
    node.gain.setValueAtTime(0, t);
    node.gain.linearRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  tone(freq, { type = 'sine', dur = 1, vol = 0.1, attack = 0.005, glide = null, delay = 0, dest } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
    const g = this.ctx.createGain();
    this._env(g, t, attack, vol, dur);
    o.connect(g).connect(dest || this.bus);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
  }

  noiseHit({ dur = 0.15, vol = 0.2, freq = 800, q = 1, type = 'bandpass', delay = 0, attack = 0.002 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    this._env(g, t, attack, vol, dur);
    s.connect(f).connect(g).connect(this.bus);
    s.start(t, Math.random());
    s.stop(t + dur + attack + 0.05);
  }

  drip() {
    const f = 900 + Math.random() * 1600;
    this.tone(f, { dur: 0.12, vol: 0.025 + Math.random() * 0.03, glide: f * 1.8 });
  }
  cricket() {
    const f = 4200 + Math.random() * 400;
    for (let i = 0; i < 3; i++) this.tone(f, { dur: 0.03, vol: 0.006, delay: i * 0.06, type: 'triangle' });
  }
  shimmer() {
    const base = [523, 659, 784, 988][Math.floor(Math.random() * 4)];
    this.tone(base * 2, { dur: 2.5, vol: 0.008, attack: 0.6 });
  }
  crackle() {
    this.noiseHit({ dur: 0.03, vol: 0.05 + Math.random() * 0.05, freq: 2000 + Math.random() * 3000, q: 2 });
  }

  step(n = 4) {
    for (let i = 0; i < n; i++) {
      this.noiseHit({ dur: 0.09, vol: 0.12, freq: 260 + Math.random() * 80, q: 0.8, type: 'lowpass', delay: i * 0.17 });
    }
  }
  chime() {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, { dur: 1.6, vol: 0.045, delay: i * 0.09, type: 'sine' }));
  }
  score() {
    [659, 880, 1319].forEach((f, i) => this.tone(f, { dur: 1.2, vol: 0.05, delay: i * 0.07, type: 'triangle' }));
  }
  bell() {
    const f = 1046;
    [1, 2.0, 2.76, 5.4, 8.9].forEach((m, i) => this.tone(f * m, { dur: 3.5 / (1 + i * 0.6), vol: 0.06 / (1 + i), attack: 0.002 }));
  }
  clunk() {
    this.tone(70, { dur: 0.35, vol: 0.25, glide: 40, type: 'sine' });
    this.noiseHit({ dur: 0.12, vol: 0.15, freq: 400, q: 1 });
  }
  creak(dur = 3) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(48, t);
    o.frequency.linearRampToValueAtTime(36, t + dur);
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(300, t);
    f.frequency.linearRampToValueAtTime(180, t + dur);
    f.Q.value = 6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + dur + 0.1);
    this.tone(55, { dur: dur, vol: 0.12, attack: 0.5, type: 'sine', glide: 45 });
  }
  whoosh(dur = 2.5, freq = 600) {
    this.noiseHit({ dur, vol: 0.15, freq, q: 0.6, attack: dur * 0.4 });
  }
  match() {
    this.noiseHit({ dur: 0.25, vol: 0.2, freq: 3000, q: 0.7 });
    this.noiseHit({ dur: 0.8, vol: 0.06, freq: 900, q: 0.5, delay: 0.15, attack: 0.1 });
  }
  win() {
    [196, 247, 294, 392, 494, 587, 784].forEach((f, i) => this.tone(f, { dur: 6, vol: 0.05, delay: i * 0.25, attack: 1.2, type: i % 2 ? 'sine' : 'triangle' }));
    this.whoosh(5, 300);
  }
  blocked() {
    this.tone(110, { dur: 0.15, vol: 0.12, type: 'square', glide: 90 });
  }
  tick() {
    this.tone(1800, { dur: 0.03, vol: 0.02, type: 'triangle' });
  }
}
