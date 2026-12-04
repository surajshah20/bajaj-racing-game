/**
 * Web Audio System for Bajaj Motorcycle Racing
 * - Separate SFX & Music gain buses under masterGain (volume + mute + pause/resume)
 * - Smoothed RPM-based engine pitch & volume with no sudden jumps between gears
 * - Gear shift exhaust pops, speed-scaled wind roar, collision, coin, horn & synth music
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.osc = null;
    this.subOsc = null;
    this.noiseNode = null;
    this.windGain = null;
    this.engineGain = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.filter = null;
    this.initialized = false;
    this.currentGear = 1;
    this.isMuted = false;
    this.sfxVolume = 0.8;
    this.musicVolume = 0.5;
    this.musicInterval = null;
    this.musicStep = 0;
  }

  init() {
    if (this.initialized) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.isMuted ? 0 : 1;
    this.masterGain.connect(this.ctx.destination);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.masterGain);

    // Primary Engine Oscillator (Sawtooth wave for aggressive single-cylinder rumble)
    this.osc = this.ctx.createOscillator();
    this.osc.type = 'sawtooth';

    // Sub Bass Oscillator (Triangle wave for low-frequency punch)
    this.subOsc = this.ctx.createOscillator();
    this.subOsc.type = 'triangle';

    // Engine Exhaust Filter
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 540;
    this.filter.Q.value = 2.2;

    // Master Engine Gain (routed through sfxGain)
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.06;

    this.osc.connect(this.filter);
    this.subOsc.connect(this.filter);
    this.filter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.osc.start();
    this.subOsc.start();

    // Procedural Wind Stream (White noise buffer through bandpass filter -> sfxGain)
    try {
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      this.noiseNode = this.ctx.createBufferSource();
      this.noiseNode.buffer = noiseBuffer;
      this.noiseNode.loop = true;

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 850;
      windFilter.Q.value = 1.0;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;

      this.noiseNode.connect(windFilter);
      windFilter.connect(this.windGain);
      this.windGain.connect(this.sfxGain);
      this.noiseNode.start();
    } catch {
      // Audio buffer fallbacks
    }

    this.initialized = true;
  }

  startMusic() {
    this.init();
    if (!this.ctx || this.musicInterval) return;

    // Subtle 130 BPM procedural arcade bassline pulse
    const bassNotes = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
    this.musicInterval = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.isMuted || this.musicVolume <= 0.01) return;
      try {
        const now = this.ctx.currentTime;
        const freq = bassNotes[this.musicStep % bassNotes.length];
        this.musicStep++;

        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(380, now);

        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.002, now + 0.2);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.musicGain);

        osc.start(now);
        osc.stop(now + 0.21);
      } catch { /* audio ignored */ }
    }, 230);
  }

  stopMusic() {
    if (this.musicInterval) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }
  }

  updateEngine(rpm = 1200, gear = 1, speedRatio = 0, isAccelerating = false) {
    if (!this.initialized || !this.ctx || this.isMuted) return;
    if (this.ctx.state === 'suspended') return;

    this.currentGear = gear;
    const now = this.ctx.currentTime;

    // Smoothed pitch & filter transitions prevent abrupt jumps between gears
    const normRpm = Math.max(0, Math.min(1.0, (rpm - 1200) / 8800));
    const gearBlend = (gear - 1) * 8;
    const baseFreq = 48 + normRpm * 235 + gearBlend + (isAccelerating ? 12 : 0);

    this.osc.frequency.setTargetAtTime(baseFreq, now, 0.09);
    this.subOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.09);

    const filterFreq = 380 + normRpm * 1350 + (isAccelerating ? 280 : 0);
    this.filter.frequency.setTargetAtTime(filterFreq, now, 0.09);

    const vol = speedRatio > 0.02 ? 0.09 : 0.045;
    this.engineGain.gain.setTargetAtTime(vol, now, 0.12);

    // Wind roar volume scaling smoothly with speed
    if (this.windGain) {
      const windVol = Math.pow(speedRatio, 1.8) * 0.14;
      this.windGain.gain.setTargetAtTime(windVol, now, 0.12);
    }
  }

  // Compatibility helper for Garage preview rev button
  updatePitch(speedRatio, isAccelerating, isBraking) {
    const fakeGear = Math.min(6, Math.max(1, Math.floor(speedRatio * 6) + 1));
    const fakeRpm = 1200 + speedRatio * 8200;
    this.updateEngine(fakeRpm, fakeGear, speedRatio, isAccelerating, isBraking);
  }

  setSfxVolume(vol) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.03);
    }
  }

  setMusicVolume(vol) {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume, this.ctx.currentTime, 0.03);
    }
  }

  setVolume(vol) {
    this.setSfxVolume(vol);
  }

  setMuted(muted) {
    this.isMuted = !!muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : 1, this.ctx.currentTime, 0.03);
    }
  }

  pause() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend();
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  _sfxOut() {
    return this.sfxGain || this.ctx?.destination;
  }

  playGearShiftPop() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(35, now + 0.07);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this._sfxOut());
      osc.start(now);
      osc.stop(now + 0.08);
    } catch { /* audio ignored */ }
  }

  playCrash() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.4);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(80, now + 0.4);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.4, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this._sfxOut());
      noise.start(now);
    } catch { /* audio ignored */ }
  }

  playNitro() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.4);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);

      osc.connect(gain);
      gain.connect(this._sfxOut());
      osc.start(now);
      osc.stop(now + 0.5);
    } catch { /* audio ignored */ }
  }

  playCoin() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(987.77, now);
      osc.frequency.setValueAtTime(1318.51, now + 0.08);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);

      osc.connect(gain);
      gain.connect(this._sfxOut());
      osc.start(now);
      osc.stop(now + 0.25);
    } catch { /* audio ignored */ }
  }

  playNearMiss() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(540, now);
      osc.frequency.exponentialRampToValueAtTime(1620, now + 0.18);

      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);

      osc.connect(gain);
      gain.connect(this._sfxOut());
      osc.start(now);
      osc.stop(now + 0.2);
    } catch { /* audio ignored */ }
  }

  playHorn() {
    if (!this.ctx || this.isMuted) return;
    try {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const now = this.ctx.currentTime;
      const notes = [
        { f: 587.33, t: 0, d: 0.14 },
        { f: 739.99, t: 0.12, d: 0.14 },
        { f: 880.0, t: 0.24, d: 0.26 },
      ];
      notes.forEach(({ f, t, d }) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now + t);

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(f * 1.5, now + t);
        filter.Q.value = 3.0;

        gain.gain.setValueAtTime(0.18, now + t);
        gain.gain.exponentialRampToValueAtTime(0.01, now + t + d);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this._sfxOut());

        osc.start(now + t);
        osc.stop(now + t + d);
      });
    } catch { /* audio ignored */ }
  }

  playAirtimeJump() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.35);

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);

      osc.connect(gain);
      gain.connect(this._sfxOut());
      osc.start(now);
      osc.stop(now + 0.45);
    } catch { /* audio ignored */ }
  }

  playLandThud() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.24);

      osc.connect(gain);
      gain.connect(this._sfxOut());
      osc.start(now);
      osc.stop(now + 0.24);
    } catch { /* audio ignored */ }
  }

  playRingChime() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      [1046.5, 1318.5, 1567.98, 2093.0].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);

        gain.gain.setValueAtTime(0.18, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.005, now + i * 0.05 + 0.35);

        osc.connect(gain);
        gain.connect(this._sfxOut());
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.35);
      });
    } catch { /* audio ignored */ }
  }

  playDraftBoost() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(960, now + 0.3);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);

      osc.connect(gain);
      gain.connect(this._sfxOut());
      osc.start(now);
      osc.stop(now + 0.35);
    } catch { /* audio ignored */ }
  }

  playSkidScreech() {
    if (!this.ctx || this.isMuted) return;
    try {
      const now = this.ctx.currentTime;
      const bufferSize = Math.floor(this.ctx.sampleRate * 0.16);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.5;
      }
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2400, now);
      filter.Q.value = 6.0;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this._sfxOut());
      source.start(now);
    } catch { /* audio ignored */ }
  }

  stop() {
    this.stopMusic();
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    }
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    }
  }
}

export const audioSystem = new AudioManager();
