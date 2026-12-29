/* BREACH POINT — procedural WebAudio sound system (no external assets) */
(function (global) {
  'use strict';

  class SoundSystem {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = false;
      this.noiseBuf = null;
      this.lastShot = 0;
    }

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return true;
      }
      try {
        const AC = global.AudioContext || global.webkitAudioContext;
        if (!AC) return false;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.55;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 6;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        this.noiseBuf = this.makeNoise(1.2);
        return true;
      } catch (e) {
        this.ctx = null;
        return false;
      }
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
    }

    makeNoise(seconds) {
      const len = Math.floor(this.ctx.sampleRate * seconds);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    noise(dur, vol, filterType, freq, q, delay = 0, freqEnd = null) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = filterType || 'lowpass';
      f.frequency.setValueAtTime(freq || 1000, t);
      if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t + dur);
      f.Q.value = q || 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t, Math.random() * 0.8);
      src.stop(t + dur + 0.03);
    }

    tone(freq, dur, vol, type = 'sine', delay = 0, freqEnd = null) {
      if (!this.ctx || this.muted) return;
      const t = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (freqEnd) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.03);
    }

    shoot(kind) {
      if (!this.ctx || this.muted) return;
      const now = performance.now();
      if (now - this.lastShot < 22) return;
      this.lastShot = now;
      if (kind === 'shotgun') {
        this.noise(0.34, 0.75, 'lowpass', 1400, 0.7, 0, 160);
        this.tone(95, 0.2, 0.5, 'triangle', 0, 38);
      } else if (kind === 'dmr') {
        this.noise(0.24, 0.55, 'bandpass', 1300, 0.6, 0, 420);
        this.tone(140, 0.16, 0.35, 'sawtooth', 0, 45);
        this.noise(0.35, 0.16, 'highpass', 2400, 0.5, 0.04);
      } else if (kind === 'smg') {
        this.noise(0.065, 0.24, 'bandpass', 1900, 0.9, 0, 800);
        this.tone(180, 0.045, 0.1, 'square', 0, 90);
      } else {
        this.noise(0.09, 0.34, 'bandpass', 1500, 0.7, 0, 500);
        this.tone(150, 0.07, 0.18, 'sawtooth', 0, 60);
      }
    }

    enemyShoot(heavy) {
      if (!this.ctx || this.muted) return;
      const now = performance.now();
      if (now - this.lastShot < 25) return;
      this.lastShot = now;
      if (heavy) {
        this.noise(0.14, 0.34, 'bandpass', 800, 0.6, 0, 250);
        this.tone(105, 0.11, 0.22, 'sawtooth', 0, 45);
      } else {
        this.noise(0.085, 0.23, 'bandpass', 1100, 0.7, 0, 380);
        this.tone(135, 0.06, 0.12, 'square', 0, 65);
      }
    }

    door() {
      this.noise(0.16, 0.3, 'lowpass', 320, 1.2, 0, 90);
      this.tone(68, 0.16, 0.24, 'triangle', 0, 42);
      this.noise(0.09, 0.14, 'highpass', 1800, 0.8, 0.05);
    }

    reload() {
      this.tone(680, 0.035, 0.12, 'square');
      this.noise(0.05, 0.14, 'bandpass', 2400, 3, 0.02);
      this.tone(520, 0.04, 0.1, 'square', 0.32);
      this.noise(0.06, 0.16, 'bandpass', 1700, 2.5, 0.34);
    }

    reloadDone() {
      this.tone(900, 0.04, 0.1, 'square');
      this.noise(0.05, 0.14, 'bandpass', 2800, 3, 0.015);
    }

    hit() {
      this.noise(0.055, 0.16, 'bandpass', 1700, 2.5, 0, 500);
    }

    hurt() {
      this.noise(0.16, 0.34, 'lowpass', 520, 1, 0, 110);
      this.tone(82, 0.16, 0.24, 'sawtooth', 0, 42);
    }

    click() {
      this.tone(880, 0.03, 0.07, 'square', 0, 660);
    }

    hover() {
      this.tone(1240, 0.02, 0.025, 'sine');
    }

    flash() {
      if (!this.ctx || this.muted) return;
      this.noise(0.7, 0.85, 'lowpass', 4200, 0.4, 0, 180);
      this.tone(70, 0.55, 0.5, 'sine', 0, 34);
      this.tone(3200, 0.8, 0.1, 'sine', 0.02, 2600);
      this.noise(0.9, 0.1, 'highpass', 5000, 0.5, 0.1);
    }

    pickup() {
      this.tone(660, 0.09, 0.12, 'triangle');
      this.tone(880, 0.09, 0.12, 'triangle', 0.09);
      this.tone(1320, 0.16, 0.12, 'triangle', 0.18);
    }

    radio() {
      this.noise(0.06, 0.08, 'bandpass', 1800, 4);
      this.tone(1040, 0.035, 0.05, 'square', 0.01);
    }

    alarm() {
      this.tone(520, 0.12, 0.1, 'square', 0, 660);
      this.tone(660, 0.14, 0.1, 'square', 0.13, 780);
    }

    win() {
      [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.28, 0.14, 'triangle', i * 0.12));
      this.tone(1046, 0.6, 0.1, 'triangle', 0.5);
    }

    lose() {
      [330, 262, 196, 147].forEach((f, i) => this.tone(f, 0.36, 0.15, 'sawtooth', i * 0.17, f * 0.94));
      this.noise(0.8, 0.16, 'lowpass', 300, 1, 0.2, 80);
    }
  }

  global.BP_AUDIO = new SoundSystem();
})(window);
