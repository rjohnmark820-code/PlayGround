/**
 * Procedural WebAudio sound design — zero external audio assets.
 * All effects are synthesized (noise bursts, oscillator sweeps, filtered layers).
 */
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuffer = null;
    this.ambientStarted = false;
    this.volume = 0.55;
  }

  init() {
    if (this.ctx) return this.ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 22;
      comp.ratio.value = 7;
      comp.attack.value = 0.003;
      comp.release.value = 0.2;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      // 1s white noise buffer
      const len = Math.floor(this.ctx.sampleRate * 1.0);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } catch (e) {
      this.ctx = null;
    }
    return this.ctx;
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.startAmbient();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.04);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  startAmbient() {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;
    try {
      const ctx = this.ctx;
      // Wind / distant compound hum
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 240;
      lp.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.value = 0.055;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.09;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.022;
      lfo.connect(lfoGain); lfoGain.connect(g.gain);
      noise.connect(lp); lp.connect(g); g.connect(this.master);
      noise.start(); lfo.start();

      // Low electrical hum
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 51;
      const og = ctx.createGain();
      og.gain.value = 0.018;
      osc.connect(og); og.connect(this.master); osc.start();

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 102.5;
      const og2 = ctx.createGain();
      og2.gain.value = 0.005;
      osc2.connect(og2); og2.connect(this.master); osc2.start();
    } catch (e) { /* ignore */ }
  }

  /* ---------- primitive helpers ---------- */
  _envGain(vol, attack, decay, delay = 0) {
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return { g, t };
  }

  noise(vol, filterType, freq, q, attack, decay, delay = 0, rate = 1) {
    if (!this.ctx) return;
    try {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.playbackRate.value = rate;
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      f.Q.value = q;
      const { g, t } = this._envGain(vol, attack, decay, delay);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t, Math.random() * 0.4);
      src.stop(t + attack + decay + 0.06);
    } catch (e) { /* ignore */ }
  }

  tone(type, f0, f1, vol, attack, decay, delay = 0) {
    if (!this.ctx) return;
    try {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = type;
      const t = ctx.currentTime + delay;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + attack + decay);
      const { g } = this._envGain(vol, attack, decay, delay);
      osc.connect(g); g.connect(this.master);
      osc.start(t); osc.stop(t + attack + decay + 0.06);
    } catch (e) { /* ignore */ }
  }

  /* ---------- game sounds ---------- */
  ui() { this.tone('triangle', 520, 760, 0.07, 0.005, 0.09); }
  uiBig() { this.tone('sawtooth', 110, 220, 0.06, 0.02, 0.22); this.tone('triangle', 660, 990, 0.06, 0.01, 0.18, 0.04); }

  shot(kind = 'rifle', isPlayer = true, volScale = 1) {
    if (!this.ctx) return;
    const v = volScale;
    if (kind === 'rifle') {
      this.noise(0.42 * v, 'bandpass', 1700, 0.65, 0.003, 0.075, 0, 1.2);
      this.noise(0.24 * v, 'lowpass', 620, 0.8, 0.003, 0.13);
      this.tone('square', 165, 52, 0.16 * v, 0.004, 0.075);
      if (isPlayer) this.noise(0.05 * v, 'highpass', 4200, 0.6, 0.002, 0.03);
    } else if (kind === 'pistol') {
      this.noise(0.36 * v, 'bandpass', 2300, 0.8, 0.002, 0.06, 0, 1.35);
      this.noise(0.16 * v, 'lowpass', 700, 0.7, 0.002, 0.1);
      this.tone('square', 220, 64, 0.12 * v, 0.003, 0.07);
    } else if (kind === 'shotgun') {
      this.noise(0.46 * v, 'lowpass', 1200, 0.7, 0.003, 0.2, 0, 0.85);
      this.tone('sawtooth', 120, 38, 0.2 * v, 0.004, 0.16);
    } else if (kind === 'heavy') {
      this.noise(0.36 * v, 'bandpass', 1050, 0.6, 0.004, 0.1, 0, 0.9);
      this.noise(0.25 * v, 'lowpass', 420, 0.8, 0.004, 0.16);
      this.tone('square', 128, 40, 0.18 * v, 0.004, 0.11);
    } else {
      // enemy rifle — sharper, slightly higher pitch, quieter
      this.noise(0.24 * v, 'bandpass', 2600, 0.9, 0.002, 0.055, 0, 1.45);
      this.noise(0.1 * v, 'lowpass', 900, 0.6, 0.002, 0.09);
      this.tone('square', 245, 80, 0.055 * v, 0.003, 0.055);
    }
  }

  dry() { this.tone('square', 1300, 900, 0.045, 0.002, 0.025); this.noise(0.06, 'highpass', 3000, 1, 0.001, 0.02); }
  reloadStart() { this.tone('square', 250, 170, 0.05, 0.004, 0.05); this.noise(0.06, 'highpass', 2500, 1, 0.002, 0.04, 0.08); }
  reloadEnd() { this.tone('square', 190, 300, 0.06, 0.004, 0.045); this.noise(0.08, 'highpass', 2000, 1, 0.002, 0.05, 0.07); this.tone('triangle', 820, 1180, 0.035, 0.004, 0.05, 0.12); }
  switchWeapon() { this.noise(0.07, 'bandpass', 2200, 1, 0.002, 0.05); this.tone('square', 400, 620, 0.03, 0.004, 0.04, 0.05); }
  hit(head = false) {
    if (head) { this.tone('triangle', 1500, 1900, 0.11, 0.002, 0.09); this.tone('sine', 2600, 2200, 0.07, 0.002, 0.11, 0.01); }
    else { this.tone('square', 480, 260, 0.05, 0.002, 0.04); this.noise(0.1, 'bandpass', 2100, 2, 0.001, 0.035); }
  }
  kill() { this.tone('triangle', 720, 1100, 0.09, 0.004, 0.12); this.noise(0.12, 'lowpass', 800, 0.8, 0.002, 0.12, 0.02); }
  hurt() { this.noise(0.22, 'lowpass', 650, 0.8, 0.004, 0.14); this.tone('sawtooth', 210, 70, 0.1, 0.004, 0.14); }
  impact() { this.noise(0.1, 'highpass', 2800, 0.8, 0.001, 0.045); this.tone('square', 900, 400, 0.025, 0.001, 0.025); }
  explosion(vol = 1) {
    this.noise(0.62 * vol, 'lowpass', 380, 0.7, 0.006, 0.85, 0, 0.7);
    this.noise(0.38 * vol, 'bandpass', 1100, 0.5, 0.004, 0.3);
    this.tone('sine', 92, 26, 0.42 * vol, 0.008, 0.7);
    this.tone('sawtooth', 160, 32, 0.16 * vol, 0.006, 0.38, 0.02);
  }
  grenadeThrow() { this.tone('triangle', 300, 520, 0.05, 0.02, 0.09); this.noise(0.06, 'bandpass', 700, 1, 0.02, 0.12); }
  bounce() { this.tone('triangle', 340, 180, 0.06, 0.002, 0.06); this.noise(0.05, 'bandpass', 1300, 2, 0.001, 0.03); }
  dash() { this.noise(0.24, 'bandpass', 900, 0.8, 0.03, 0.24, 0, 1.6); this.tone('sine', 190, 420, 0.05, 0.02, 0.18); }
  step() { this.noise(0.055, 'lowpass', 300, 0.8, 0.006, 0.06, 0, 0.75); }
  pickup(kind = 'ammo') {
    if (kind === 'health') { this.tone('sine', 520, 880, 0.08, 0.02, 0.14); this.tone('sine', 780, 1200, 0.06, 0.02, 0.15, 0.07); }
    else { this.tone('triangle', 420, 700, 0.08, 0.01, 0.09); this.noise(0.05, 'highpass', 3000, 1, 0.002, 0.04, 0.06); }
  }
  cover() { this.tone('triangle', 660, 840, 0.035, 0.01, 0.08); }
  gate() {
    this.tone('sawtooth', 62, 40, 0.18, 0.25, 1.2); this.noise(0.14, 'lowpass', 240, 0.8, 0.2, 1.1);
    this.tone('square', 880, 880, 0.04, 0.01, 0.09, 0.35); this.tone('square', 1320, 1320, 0.04, 0.01, 0.1, 0.48);
    this.noise(0.1, 'bandpass', 1600, 2, 0.002, 0.08, 1.35);
  }
  alarm() {
    for (let i = 0; i < 3; i++) { this.tone('sawtooth', 620, 880, 0.045, 0.04, 0.2, i * 0.44); this.tone('sawtooth', 880, 620, 0.045, 0.04, 0.2, i * 0.44 + 0.21); }
  }
  victory() {
    const notes = [220, 330, 440, 660, 880];
    notes.forEach((f, i) => { this.tone('triangle', f, f, 0.075, 0.02, 0.55, i * 0.11); this.tone('sine', f * 2, f * 2, 0.035, 0.03, 0.5, i * 0.11); });
  }
  defeat() {
    const notes = [330, 262, 220, 164];
    notes.forEach((f, i) => { this.tone('sawtooth', f, f * 0.94, 0.06, 0.04, 0.6, i * 0.16); this.tone('sine', f * 0.5, f * 0.48, 0.08, 0.04, 0.65, i * 0.16); });
  }
  radio() { this.noise(0.045, 'bandpass', 1800, 4, 0.005, 0.07); this.tone('square', 1320, 1320, 0.02, 0.003, 0.03, 0.03); }
}
