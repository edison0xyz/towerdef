import { loadProgress, saveProgress } from '../rules/storage.ts';

type SfxKey =
  | 'arrow'
  | 'magic'
  | 'cannon'
  | 'clash'
  | 'explosion'
  | 'coin'
  | 'build'
  | 'upgrade'
  | 'wave'
  | 'reinforce'
  | 'leak'
  | 'frost'
  | 'icicle'
  | 'lightning'
  | 'crit'
  | 'savage'
  | 'polearm'
  | 'javelin'
  | 'hero_cleave'
  | 'hero_level'
  | 'victory'
  | 'defeat';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private lastPlayed = new Map<SfxKey, number>();

  constructor() {
    this.muted = loadProgress().muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(next ? 0 : 0.72, this.ctx.currentTime, 0.015);
    }
    const progress = loadProgress();
    saveProgress({ ...progress, muted: next });
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.playCoinChime();
    return this.muted;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Safety limiter -> MasterGain <- (SfxBus, UiBus)
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 10;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;
      limiter.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.72;
      this.masterGain.connect(limiter);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.75;
      this.sfxBus.connect(this.masterGain);

      this.uiBus = this.ctx.createGain();
      this.uiBus.gain.value = 0.85;
      this.uiBus.connect(this.masterGain);

      // Shared white noise buffer for explosions, impacts, bow twangs
      const length = Math.floor(this.ctx.sampleRate * 0.8);
      const buf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private canTrigger(key: SfxKey, minIntervalMs: number): boolean {
    if (this.muted) return false;
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private pitchJitter(spread = 0.06): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  public playArrowTwang(): void {
    if (!this.canTrigger('arrow', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.08);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 * p, now);
    osc.frequency.exponentialRampToValueAtTime(175 * p, now + 0.075);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playMagicBolt(): void {
    if (!this.canTrigger('magic', 85)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.06);

    const osc = ctx.createOscillator();
    const shimmer = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(780 * p, now);
    osc.frequency.exponentialRampToValueAtTime(420 * p, now + 0.17);

    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(1180 * p, now);
    shimmer.frequency.exponentialRampToValueAtTime(640 * p, now + 0.16);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    osc.connect(gain);
    shimmer.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    shimmer.start(now);
    osc.stop(now + 0.2);
    shimmer.stop(now + 0.2);
  }

  public playCannonFire(): void {
    if (!this.canTrigger('cannon', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155 * this.pitchJitter(0.05), now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.16);

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSwordClash(heavy = false): void {
    if (!this.canTrigger('clash', heavy ? 90 : 75)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.09);

    if (heavy) {
      // Heavy troll slam thud
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(110 * p, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.25);
      return;
    }

    // Crisp metallic sword clink
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600 * p;
    filter.Q.value = 6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.09);
  }

  public playExplosion(isMeteor = false): void {
    if (!this.canTrigger('explosion', isMeteor ? 40 : 85)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const dur = isMeteor ? 0.58 : 0.34;

    // Low-passed explosion noise roar
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isMeteor ? 1150 : 820, now);
    filter.frequency.exponentialRampToValueAtTime(110, now + dur);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isMeteor ? 0.45 : 0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Sub-bass impact boom
    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isMeteor ? 130 : 105, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + dur * 0.8);
    sGain.gain.setValueAtTime(isMeteor ? 0.48 : 0.3, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    sub.connect(sGain);
    sGain.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + dur);
  }

  public playCoinChime(): void {
    if (!this.canTrigger('coin', 50)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.04);

    const notes = [1046.5 * p, 1318.5 * p]; // C6 -> E6 sparkle
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.uiBus!);
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playBuildThud(): void {
    if (!this.canTrigger('build', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.11);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.uiBus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playUpgradeFanfare(): void {
    if (!this.canTrigger('upgrade', 100)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(gain);
      gain.connect(this.uiBus!);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playWaveHorn(): void {
    if (!this.canTrigger('wave', 250)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    for (const freq of [196, 293.66]) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  public playReinforcements(): void {
    if (!this.canTrigger('reinforce', 150)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const notes = [440, 587.33]; // A4 -> D5 call
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.uiBus!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playLeakAlarm(): void {
    if (!this.canTrigger('leak', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.linearRampToValueAtTime(145, now + 0.26);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(this.uiBus);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playFrostNova(): void {
    if (!this.canTrigger('frost', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.06);

    // Shimmering icy crystalline chord + frosty whoosh
    for (const freq of [1318.5 * p, 1760 * p, 2093 * p]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.82, now + 0.28);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.32);
    }

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3200;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.25);
  }

  public playIcicleSpear(): void {
    if (!this.canTrigger('icicle', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.08);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480 * p, now);
    osc.frequency.exponentialRampToValueAtTime(640 * p, now + 0.09);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playChainLightning(): void {
    if (!this.canTrigger('lightning', 80)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.1);

    // Crackling high-voltage zap noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800 * p, now);
    bp.frequency.exponentialRampToValueAtTime(950 * p, now + 0.16);
    bp.Q.value = 3.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.18);

    // Electric arc pitch drop
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920 * p, now);
    osc.frequency.exponentialRampToValueAtTime(240 * p, now + 0.14);
    oGain.gain.setValueAtTime(0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCritHit(): void {
    if (!this.canTrigger('crit', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.05);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180 * p, now);
    osc.frequency.exponentialRampToValueAtTime(1760 * p, now + 0.08);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playSavageBlowSlash(hitIndex = 0): void {
    // Rapid MapleStory Bandit Savage Blow metallic shing-shing-shing rising flurry!
    if (!this.canTrigger('savage', 28)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const stepPitch = 1 + hitIndex * 0.085 + (Math.random() - 0.5) * 0.03;

    // Sharp metallic blade slice noise burst
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400 * stepPitch, now);
    bp.frequency.exponentialRampToValueAtTime(1600 * stepPitch, now + 0.065);
    bp.Q.value = 4.2;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.08);

    // Bright crisp dagger ring
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980 * stepPitch, now);
    osc.frequency.exponentialRampToValueAtTime(1720 * stepPitch, now + 0.055);
    oGain.gain.setValueAtTime(0.14, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playPolearmSweep(): void {
    if (!this.canTrigger('polearm', 90)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.06);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620 * p, now);
    bp.frequency.exponentialRampToValueAtTime(1450 * p, now + 0.14);
    bp.Q.value = 2.0;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.19);
  }

  public playJavelinThrow(): void {
    if (!this.canTrigger('javelin', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.08);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760 * p, now);
    osc.frequency.exponentialRampToValueAtTime(340 * p, now + 0.085);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playHeroCleave(): void {
    if (!this.canTrigger('hero_cleave', 150)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;

    // Radiant holy slash sweep + bright chime
    const osc = ctx.createOscillator();
    const chime = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(880, now);
    chime.frequency.exponentialRampToValueAtTime(1320, now + 0.22);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(filter);
    filter.connect(gain);
    chime.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    chime.start(now);
    osc.stop(now + 0.3);
    chime.stop(now + 0.3);
  }

  public playHeroLevelUp(): void {
    if (!this.canTrigger('hero_level', 300)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(this.uiBus!);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playVictory(): void {
    if (!this.canTrigger('victory', 500)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.uiBus!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playDefeat(): void {
    if (!this.canTrigger('defeat', 500)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 700;
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.uiBus!);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }
}

export const soundEngine = new SoundEngine();
