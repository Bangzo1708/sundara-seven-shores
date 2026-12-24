// Procedural WebAudio sound: no audio files, every chirp and fanfare is
// synthesised live. The context only starts after the player's first input,
// as browsers require, and N mutes everything.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.ambientTimer = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  tone(freq, dur = 0.18, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  noise(dur = 0.12, gain = 0.08, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, (dur * this.ctx.sampleRate) | 0);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 900;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  click() { this.tone(660, 0.07, 'triangle', 0.1); }
  pickup() { this.tone(880, 0.14, 'sine', 0.14); this.tone(1318, 0.2, 'sine', 0.12, null, 0.07); }
  shell() { this.tone(1568, 0.16, 'sine', 0.12); this.tone(2093, 0.24, 'sine', 0.1, null, 0.06); }
  coin() { this.tone(1175, 0.09, 'square', 0.05); this.tone(1760, 0.16, 'square', 0.045, null, 0.06); }
  hurt() { this.tone(220, 0.22, 'sawtooth', 0.12, 110); this.noise(0.1, 0.06); }
  splash() { this.noise(0.25, 0.07); }
  cartBell() { this.tone(1046, 0.3, 'triangle', 0.1); this.tone(1568, 0.34, 'triangle', 0.07, null, 0.05); }
  questDone() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.14, null, i * 0.11));
    this.noise(0.4, 0.03, 0.1);
  }
  fanfare() {
    [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.15, null, i * 0.14));
  }
  bird() {
    const base = 2200 + Math.random() * 900;
    this.tone(base, 0.09, 'sine', 0.035, base * 1.3);
    this.tone(base * 1.1, 0.08, 'sine', 0.03, base * 0.9, 0.12);
  }

  // A slow warm pad chord under the world, plus occasional birdsong by day.
  ambient(dt, dayFactor) {
    if (!this.ctx || this.muted) return;
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 7 + Math.random() * 4;
      const root = [261.6, 293.7, 329.6, 392][(Math.random() * 4) | 0];
      [1, 1.25, 1.5].forEach((m) => this.tone(root * m, 5.5, 'sine', 0.022));
      if (dayFactor > 0.6 && Math.random() < 0.8) this.bird();
    }
  }
}
