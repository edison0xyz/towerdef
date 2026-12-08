import { loadProgress, saveUserSettings } from '../rules/storage.ts';
import { AdaptiveMusicEngine, type MusicIntensity } from './adaptiveMusic.ts';

type SfxKey =
  | 'arrow'
  | 'magic'
  | 'cannon'
  | 'clash'
  | 'hero_sword'
  | 'explosion'
  | 'fireball'
  | 'fireblast'
  | 'dragon_breath'
  | 'coin'
  | 'build'
  | 'upgrade'
  | 'wave'
  | 'reinforce'
  | 'leak'
  | 'frost'
  | 'ice_shatter'
  | 'icicle'
  | 'lightning'
  | 'thunder'
  | 'crit'
  | 'savage'
  | 'polearm'
  | 'javelin'
  | 'shuriken'
  | 'sword_storm'
  | 'earthshatter'
  | 'rally'
  | 'ninja_spear'
  | 'ninja_explosion'
  | 'rampage'
  | 'windblast'
  | 'hero_cleave'
  | 'hero_level'
  | 'victory'
  | 'defeat'
  | 'shinobi_aura'
  | 'thunder_spear'
  | 'ult_storm'
  | 'ult_avalanche'
  | 'ult_arrow_rain'
  | 'ult_inferno'
  | 'ult_bombardment'
  | 'ult_royal_charge';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuckBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private music = new AdaptiveMusicEngine();
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private gritCurve: Float32Array<ArrayBuffer> | null = null;
  private realSwordClashBuffers: AudioBuffer[] = [];
  private realSwordSlashBuffers: AudioBuffer[] = [];
  private lastSampleIndex = new WeakMap<AudioBuffer[], number>();
  private swordSamplesRequested = false;
  private muted: boolean;
  private masterVolume: number;
  private musicVolume: number;
  private sfxVolume: number;
  private lastPlayed = new Map<SfxKey, number>();

  constructor() {
    const saved = loadProgress();
    this.muted = saved.muted;
    this.masterVolume = saved.masterVolume;
    this.musicVolume = saved.musicVolume;
    this.sfxVolume = saved.sfxVolume;
  }

  private perceptualGain(slider01: number): number {
    const clamped = Math.max(0, Math.min(1, slider01));
    return clamped <= 0.001 ? 0 : clamped * clamped;
  }

  private applyBusVolumes(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.masterGain) {
      const target = this.muted ? 0 : this.perceptualGain(this.masterVolume) * 0.86;
      this.masterGain.gain.setTargetAtTime(target, now, 0.015);
    }
    if (this.musicBus) {
      this.musicBus.gain.setTargetAtTime(this.perceptualGain(this.musicVolume) * 0.62, now, 0.025);
    }
    if (this.sfxBus) {
      this.sfxBus.gain.setTargetAtTime(this.perceptualGain(this.sfxVolume) * 0.9, now, 0.015);
    }
    if (this.uiBus) {
      this.uiBus.gain.setTargetAtTime(this.perceptualGain(this.sfxVolume) * 0.88, now, 0.015);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolumes(): { master: number; music: number; sfx: number } {
    return { master: this.masterVolume, music: this.musicVolume, sfx: this.sfxVolume };
  }

  public setMasterVolume(val: number): void {
    this.masterVolume = Math.max(0, Math.min(1, val));
    if (this.masterVolume > 0 && this.muted) this.muted = false;
    this.applyBusVolumes();
    saveUserSettings({ masterVolume: this.masterVolume, muted: this.muted });
  }

  public setMusicVolume(val: number): void {
    this.musicVolume = Math.max(0, Math.min(1, val));
    this.applyBusVolumes();
    saveUserSettings({ musicVolume: this.musicVolume });
  }

  public setSfxVolume(val: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, val));
    this.applyBusVolumes();
    saveUserSettings({ sfxVolume: this.sfxVolume });
  }

  public setMusicIntensity(intensity: MusicIntensity): void {
    this.music.setIntensity(intensity);
  }

  public setMusicPaused(paused: boolean): void {
    this.music.setPaused(paused);
  }

  /** Smoothly ducks music bus under big impacts/ultimates without touching the player's slider */
  public duckMusic(dipLinear = 0.36, holdSec = 0.24, releaseSec = 0.42): void {
    if (!this.ctx || !this.musicDuckBus || this.muted || this.musicVolume <= 0.01) return;
    const now = this.ctx.currentTime;
    const g = this.musicDuckBus.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(0.05, g.value), now);
    g.linearRampToValueAtTime(Math.max(0.12, Math.min(1, dipLinear)), now + 0.03);
    g.setValueAtTime(Math.max(0.12, Math.min(1, dipLinear)), now + 0.03 + holdSec);
    g.linearRampToValueAtTime(1.0, now + 0.03 + holdSec + releaseSec);
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    this.applyBusVolumes();
    saveUserSettings({ muted: next });
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.playCoinChime();
    return this.muted;
  }

  private mobileGuardsInstalled = false;

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }
  }

  /**
   * iOS Safari suspends WebAudio into 'suspended' or 'interrupted' on page load, app switches,
   * and screen locks. Listen for global touch/pointer gestures and foreground transitions.
   */
  public installMobileAudioGuards(): void {
    if (this.mobileGuardsInstalled || typeof window === 'undefined') return;
    this.mobileGuardsInstalled = true;

    const onGesture = () => this.unlock();
    window.addEventListener('touchstart', onGesture, { passive: true, capture: true });
    window.addEventListener('touchend', onGesture, { passive: true, capture: true });
    window.addEventListener('pointerdown', onGesture, { passive: true, capture: true });
    window.addEventListener('pageshow', onGesture, { passive: true });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) {
          this.music.setPaused(true);
        } else {
          void this.ctx.resume().catch(() => undefined);
          this.music.setPaused(false);
        }
      });
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      // Punchy master compressor/limiter for loud war-game mix without clipping
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -8;
      limiter.knee.value = 12;
      limiter.ratio.value = 10;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.14;
      limiter.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.perceptualGain(this.masterVolume) * 0.86;
      this.masterGain.connect(limiter);

      // Master <- MusicDuck <- Music (so ducking never overwrites the player's music slider)
      this.musicDuckBus = this.ctx.createGain();
      this.musicDuckBus.gain.value = 1.0;
      this.musicDuckBus.connect(this.masterGain);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.perceptualGain(this.musicVolume) * 0.62;
      this.musicBus.connect(this.musicDuckBus);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.perceptualGain(this.sfxVolume) * 0.9;
      this.sfxBus.connect(this.masterGain);

      this.uiBus = this.ctx.createGain();
      this.uiBus.gain.value = this.perceptualGain(this.sfxVolume) * 0.88;
      this.uiBus.connect(this.masterGain);

      // 1.5s white noise buffer (sharp transients, steel scrapes, lightning cracks)
      const length = Math.floor(this.ctx.sampleRate * 1.5);
      const wBuf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const wData = wBuf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        wData[i] = Math.random() * 2 - 1;
      }
      this.whiteNoiseBuffer = wBuf;

      // 1.5s warm pink/brown noise buffer (cannons, explosions, fire roars, rolling thunder)
      const bBuf = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const bData = bBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        bData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.22));
      }
      this.brownNoiseBuffer = bBuf;

      // Soft-clipping grit curve for metallic/explosive war punch
      const samples = 256;
      const curve = new Float32Array(new ArrayBuffer(samples * 4));
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = Math.tanh(x * 2.8);
      }
      this.gritCurve = curve;
      this.music.attach(this.ctx, this.musicBus, this.whiteNoiseBuffer);
      this.loadRealSwordSamples(this.ctx);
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

  private pitchJitter(spread = 0.07): number {
    return 1 + (Math.random() * 2 - 1) * spread;
  }

  private makeSaturator(ctx: AudioContext): WaveShaperNode {
    const shaper = ctx.createWaveShaper();
    if (this.gritCurve) shaper.curve = this.gritCurve;
    shaper.oversample = 'none';
    return shaper;
  }

  /**
   * Synthesizes realistic clashing steel partials (inharmonic sword ring + sharp impact).
   */
  private playSteelClashLayer(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    baseFreq: number,
    volume: number,
    ringDur: number,
  ): void {
    // Inharmonic steel blade partials (metallic clang, NOT musical chord!)
    const ratios = [1.0, 1.47, 2.21, 3.09];
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
      const f = baseFreq * r;
      osc.frequency.setValueAtTime(f * 1.03, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.96, t + ringDur);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = 8;

      const partGain = volume * (idx === 0 ? 0.34 : idx === 1 ? 0.28 : idx === 2 ? 0.2 : 0.14);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(partGain, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, t + ringDur * (1 - idx * 0.12));

      osc.connect(bp);
      bp.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + ringDur + 0.02);
    });

    // High-energy steel-on-steel spark transient
    if (this.whiteNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3600, t);
      bp.frequency.exponentialRampToValueAtTime(1750, t + 0.075);
      bp.Q.value = 3.2;

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(volume * 0.65, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.085);

      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(t);
      src.stop(t + 0.095);
    }
  }

  /**
   * Deep taut medieval war-drum strike.
   */
  private playWarDrum(ctx: AudioContext, dest: AudioNode, t: number, pitch = 78, volume = 0.32): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 2.1, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, t + 0.22);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 0.3);

    if (this.brownNoiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.brownNoiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(480, t);
      lp.frequency.exponentialRampToValueAtTime(110, t + 0.14);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(volume * 0.7, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(dest);
      src.start(t);
      src.stop(t + 0.18);
    }
  }

  /**
   * Rich gritty medieval brass war-horn tone.
   */
  private playBrassHorn(
    ctx: AudioContext,
    dest: AudioNode,
    t: number,
    freq: number,
    dur: number,
    volume = 0.18,
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, t);
    filter.frequency.linearRampToValueAtTime(Math.min(1800, freq * 4.2), t + Math.min(0.09, dur * 0.28));
    filter.frequency.exponentialRampToValueAtTime(480, t + dur);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.045);
    gain.gain.setValueAtTime(volume * 0.88, t + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    const shaper = this.makeSaturator(ctx);
    filter.connect(shaper);
    shaper.connect(gain);
    gain.connect(dest);

    for (const detune of [-7, 0, 8]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  public playArrowTwang(): void {
    if (!this.canTrigger('arrow', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.09);

    // Taut warbow string thump
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240 * p, now);
    osc.frequency.exponentialRampToValueAtTime(86 * p, now + 0.065);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.08);

    // Crisp feathered arrow air-zip
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200 * p, now);
    bp.frequency.exponentialRampToValueAtTime(900 * p, now + 0.07);
    bp.Q.value = 2.4;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.08);
  }

  public playMagicBolt(): void {
    this.playChainLightning(1);
  }

  public playCannonFire(isHeavyCannon = false): void {
    if (!this.canTrigger('cannon', isHeavyCannon ? 110 : 120)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.05);
    const dur = isHeavyCannon ? 0.42 : 0.28;

    // Deep siege cannon barrel punch
    const osc = ctx.createOscillator();
    const shaper = this.makeSaturator(ctx);
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((isHeavyCannon ? 135 : 155) * p, now);
    osc.frequency.exponentialRampToValueAtTime(isHeavyCannon ? 26 : 36, now + dur * 0.72);
    gain.gain.setValueAtTime(isHeavyCannon ? 0.48 : 0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    osc.connect(shaper);
    shaper.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + dur);

    // Gunpowder blast crack & smoke roar
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isHeavyCannon ? 1850 : 1250, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(isHeavyCannon ? 0.52 : 0.34, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Metallic breech clank for Level 4 Siege Cannon
    if (isHeavyCannon) {
      this.playSteelClashLayer(ctx, this.sfxBus, now + 0.015, 420 * p, 0.22, 0.16);
    }
  }

  public playFireball(isFireblast = false): void {
    if (!this.canTrigger('fireball', isFireblast ? 110 : 75)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.08);
    const dur = isFireblast ? 0.36 : 0.22;

    // Fiery dragon-spit flame whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isFireblast ? 420 : 560) * p, now);
    bp.frequency.exponentialRampToValueAtTime((isFireblast ? 1250 : 1480) * p, now + dur * 0.32);
    bp.frequency.exponentialRampToValueAtTime(220 * p, now + dur);
    bp.Q.value = isFireblast ? 1.2 : 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isFireblast ? 0.42 : 0.28, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.02);

    // Low fiery throat thump
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime((isFireblast ? 140 : 190) * p, now);
    osc.frequency.exponentialRampToValueAtTime(52 * p, now + dur * 0.75);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    og.gain.setValueAtTime(isFireblast ? 0.24 : 0.14, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);
    osc.connect(lp);
    lp.connect(og);
    og.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + dur);
  }

  public playFireblastImpact(isLarge = false): void {
    if (!this.canTrigger('fireblast', isLarge ? 75 : 65)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const dur = isLarge ? 0.52 : 0.28;

    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isLarge ? 1600 : 1100, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(isLarge ? 0.44 : 0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.02);

    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isLarge ? 115 : 135, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + dur * 0.75);
    sg.gain.setValueAtTime(isLarge ? 0.42 : 0.2, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.8);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + dur);
  }

  public playDragonBreath(): void {
    if (!this.canTrigger('dragon_breath', 160)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.06);

    // Fierce roaring dragon flame torrent!
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340 * p, now);
    bp.frequency.exponentialRampToValueAtTime(1280 * p, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(240 * p, now + 0.48);
    bp.Q.value = 1.1;

    const shaper = this.makeSaturator(ctx);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.42, now + 0.05);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.5);

    src.connect(bp);
    bp.connect(shaper);
    shaper.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.52);
  }

  private loadRealSwordSamples(ctx: AudioContext): void {
    if (this.swordSamplesRequested || typeof fetch === 'undefined') return;
    this.swordSamplesRequested = true;

    const loadGroup = (paths: string[], target: AudioBuffer[]) => {
      for (const path of paths) {
        fetch(path)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
          .then((decoded) => {
            if (decoded) target.push(decoded);
          })
          .catch(() => {
            // Gracefully fall back to WebAudio synthesis if sample unavailable or unsupported
          });
      }
    };

    loadGroup(
      [
        'assets/sfx/sword-clash-1.ogg',
        'assets/sfx/sword-clash-2.ogg',
        'assets/sfx/sword-clash-3.ogg',
        'assets/sfx/sword-clash-4.ogg',
        'assets/sfx/sword-clash-5.ogg',
      ],
      this.realSwordClashBuffers,
    );
    loadGroup(
      [
        'assets/sfx/sword-slash-1.ogg',
        'assets/sfx/sword-slash-2.ogg',
        'assets/sfx/sword-slash-3.ogg',
        'assets/sfx/sword-slash-4.ogg',
        'assets/sfx/sword-slash-5.ogg',
      ],
      this.realSwordSlashBuffers,
    );
  }

  private playDecodedSample(
    ctx: AudioContext,
    dest: AudioNode,
    pool: AudioBuffer[],
    when: number,
    volume: number,
    rate: number,
  ): boolean {
    if (pool.length === 0) return false;
    // Avoid repeating the exact same take twice in a row (kills the "machine gun" repeat!)
    const prevIdx = this.lastSampleIndex.get(pool) ?? -1;
    let pickIdx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && pickIdx === prevIdx) {
      pickIdx = (pickIdx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    this.lastSampleIndex.set(pool, pickIdx);
    const buf = pool[pickIdx];
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, when);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, when);
    src.connect(g);
    g.connect(dest);
    src.start(when);
    return true;
  }

  public playSwordClash(heavy = false): void {
    if (!this.canTrigger('clash', heavy ? 85 : 68)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.11);

    if (heavy) {
      if (this.playDecodedSample(ctx, this.sfxBus, this.realSwordClashBuffers, now, 0.52, 0.8 * p)) {
        this.playWarDrum(ctx, this.sfxBus, now, 68 * p, 0.34);
        return;
      }
      // Fallback: crushing heavy boss weapon / shield slam
      const osc = ctx.createOscillator();
      const shaper = this.makeSaturator(ctx);
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118 * p, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.26);
      gain.gain.setValueAtTime(0.38, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(shaper);
      shaper.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.3);

      this.playSteelClashLayer(ctx, this.sfxBus, now, 620 * p, 0.28, 0.22);
      return;
    }

    if (this.playDecodedSample(ctx, this.sfxBus, this.realSwordClashBuffers, now, 0.38, p)) {
      return;
    }

    // Fallback steel-on-steel sword parry & clash
    this.playSteelClashLayer(ctx, this.sfxBus, now, 1080 * p, 0.34, 0.17);
    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.032, 1340 * p, 0.18, 0.12);
  }

  public playHeroSwordStrike(): void {
    if (!this.canTrigger('hero_sword', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.1);

    if (this.realSwordSlashBuffers.length > 0 && this.realSwordClashBuffers.length > 0) {
      this.playDecodedSample(ctx, this.sfxBus, this.realSwordSlashBuffers, now, 0.42, 0.96 * p);
      this.playDecodedSample(ctx, this.sfxBus, this.realSwordClashBuffers, now + 0.03, 0.48, 0.94 * p);
      return;
    }

    // Fallback: blade-slice + steel clash + thud
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.whiteNoiseBuffer;
    const wFilter = ctx.createBiquadFilter();
    wFilter.type = 'bandpass';
    wFilter.frequency.setValueAtTime(620 * p, now);
    wFilter.frequency.exponentialRampToValueAtTime(2200 * p, now + 0.045);
    wFilter.frequency.exponentialRampToValueAtTime(520 * p, now + 0.11);
    wFilter.Q.value = 2.0;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.24, now);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    whoosh.connect(wFilter);
    wFilter.connect(wg);
    wg.connect(this.sfxBus);
    whoosh.start(now);
    whoosh.stop(now + 0.13);

    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.025, 980 * p, 0.42, 0.24);
    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.055, 1420 * p, 0.22, 0.16);

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(175 * p, now + 0.025);
    thud.frequency.exponentialRampToValueAtTime(54, now + 0.12);
    tg.gain.setValueAtTime(0.24, now + 0.025);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thud.connect(tg);
    tg.connect(this.sfxBus);
    thud.start(now + 0.025);
    thud.stop(now + 0.14);
  }

  public playExplosion(isMeteor = false): void {
    if (!this.canTrigger('explosion', isMeteor ? 40 : 80)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const dur = isMeteor ? 0.68 : 0.42;

    // Deep war-ordnance detonation roar
    const src = ctx.createBufferSource();
    src.buffer = this.brownNoiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isMeteor ? 1650 : 1050, now);
    filter.frequency.exponentialRampToValueAtTime(95, now + dur);

    const shaper = this.makeSaturator(ctx);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isMeteor ? 0.56 : 0.36, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(shaper);
    shaper.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + dur + 0.03);

    // Seismic sub-bass chest slam
    const sub = ctx.createOscillator();
    const sGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isMeteor ? 128 : 108, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + dur * 0.8);
    sGain.gain.setValueAtTime(isMeteor ? 0.54 : 0.36, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    sub.connect(sGain);
    sGain.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + dur);
  }

  public playCoinChime(): void {
    if (!this.canTrigger('coin', 75)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.06);

    // Subtle crisp metallic gold clink (less toy-like, more tactile coin drop)
    const freqs = [1520 * p, 2240 * p];
    freqs.forEach((f, idx) => {
      const t = now + idx * 0.028;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.085, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      osc.connect(gain);
      gain.connect(this.uiBus!);
      osc.start(t);
      osc.stop(t + 0.085);
    });
  }

  public playBuildThud(): void {
    if (!this.canTrigger('build', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Heavy stone masonry drop + iron hammer tap
    this.playWarDrum(ctx, this.uiBus, now, 72, 0.34);
    this.playSteelClashLayer(ctx, this.uiBus, now + 0.05, 760, 0.18, 0.14);
  }

  public playUpgradeFanfare(): void {
    if (!this.canTrigger('upgrade', 110)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Forge anvil strike + martial brass fifth!
    this.playSteelClashLayer(ctx, this.uiBus, now, 880, 0.3, 0.24);
    this.playWarDrum(ctx, this.uiBus, now + 0.04, 82, 0.26);
    this.playBrassHorn(ctx, this.uiBus, now + 0.06, 220, 0.26, 0.14);
    this.playBrassHorn(ctx, this.uiBus, now + 0.14, 329.63, 0.34, 0.16);
  }

  public playWaveHorn(): void {
    if (!this.canTrigger('wave', 250)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Deep resonant warhorn + double war-drum cadence
    this.playWarDrum(ctx, this.uiBus, now, 68, 0.36);
    this.playWarDrum(ctx, this.uiBus, now + 0.22, 62, 0.32);
    this.playBrassHorn(ctx, this.uiBus, now + 0.04, 146.83, 0.65, 0.19); // D3
    this.playBrassHorn(ctx, this.uiBus, now + 0.04, 220.0, 0.62, 0.15); // A3
  }

  public playReinforcements(): void {
    if (!this.canTrigger('reinforce', 150)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Military bugle call + marching steel shield clank
    this.playBrassHorn(ctx, this.uiBus, now, 293.66, 0.18, 0.16); // D4
    this.playBrassHorn(ctx, this.uiBus, now + 0.12, 440.0, 0.3, 0.18); // A4
    this.playWarDrum(ctx, this.uiBus, now, 84, 0.26);
    this.playSteelClashLayer(ctx, this.uiBus, now + 0.1, 1020, 0.2, 0.15);
  }

  public playLeakAlarm(): void {
    if (!this.canTrigger('leak', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Urgent siege war-horn + iron alarm bell
    this.playBrassHorn(ctx, this.uiBus, now, 130.81, 0.38, 0.22);
    this.playSteelClashLayer(ctx, this.uiBus, now, 540, 0.32, 0.36);
  }

  public playFrostNova(): void {
    if (!this.canTrigger('frost', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.06);

    // Glacial ice-lock fracture snap + frozen gale blast!
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4200 * p, now);
    bp.frequency.exponentialRampToValueAtTime(1100 * p, now + 0.34);
    bp.Q.value = 1.8;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.38);

    // Deep freezing crystal lock impact
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(185 * p, now);
    sub.frequency.exponentialRampToValueAtTime(52, now + 0.22);
    sg.gain.setValueAtTime(0.28, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    sub.connect(sg);
    sg.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.26);

    // Cold shattering ice shards (sharp inharmonic crystal crack, not cute chimes)
    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.02, 1860 * p, 0.22, 0.16);
  }

  public playIceShatter(shattered: boolean): void {
    if (!this.canTrigger('ice_shatter', shattered ? 60 : 120)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.08);
    const vol = shattered ? 0.24 : 0.12;

    // Crisp high-frequency glass/ice snap transient
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(5200 * p, now);
    bp.frequency.exponentialRampToValueAtTime(2200 * p, now + 0.12);
    bp.Q.value = 2.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + (shattered ? 0.14 : 0.09));
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.16);

    // Scattering crystalline ice-shard tinkles (short inharmonic high partials)
    const freqs = shattered ? [2850, 3920, 4780, 5420] : [3100, 4350];
    for (let i = 0; i < freqs.length; i++) {
      const start = now + i * 0.018;
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[i] * p, start);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.86 * p, start + 0.075);
      og.gain.setValueAtTime(vol * 0.42, start);
      og.gain.exponentialRampToValueAtTime(0.001, start + 0.08);
      osc.connect(og);
      og.connect(this.sfxBus);
      osc.start(start);
      osc.stop(start + 0.09);
    }
  }

  public playIcicleSpear(): void {
    if (!this.canTrigger('icicle', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.08);

    // Sharp frozen ice-bolt whip
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400 * p, now);
    bp.frequency.exponentialRampToValueAtTime(1200 * p, now + 0.085);
    bp.Q.value = 4.0;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.2, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.1);
  }

  public playChainLightning(level = 1): void {
    const isStormLv4 = level >= 4;
    if (!this.canTrigger(isStormLv4 ? 'thunder' : 'lightning', isStormLv4 ? 110 : 80)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.09);

    // 1. High-voltage lightning bolt snap & arc crackle
    const crack = ctx.createBufferSource();
    crack.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isStormLv4 ? 4200 : 2900) * p, now);
    bp.frequency.exponentialRampToValueAtTime(720 * p, now + (isStormLv4 ? 0.26 : 0.16));
    bp.Q.value = isStormLv4 ? 1.8 : 2.8;

    const shaper = this.makeSaturator(ctx);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isStormLv4 ? 0.52 : 0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + (isStormLv4 ? 0.28 : 0.18));
    crack.connect(bp);
    bp.connect(shaper);
    shaper.connect(nGain);
    nGain.connect(this.sfxBus);
    crack.start(now);
    crack.stop(now + (isStormLv4 ? 0.3 : 0.19));

    // 2. Electric plasma buzz drop
    const osc = ctx.createOscillator();
    const oGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime((isStormLv4 ? 640 : 520) * p, now);
    osc.frequency.exponentialRampToValueAtTime(110 * p, now + (isStormLv4 ? 0.22 : 0.14));
    oGain.gain.setValueAtTime(isStormLv4 ? 0.18 : 0.11, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + (isStormLv4 ? 0.24 : 0.15));
    osc.connect(oGain);
    oGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + (isStormLv4 ? 0.25 : 0.16));

    // 3. Level 4 Storm Archmage: Full dramatic THUNDERCLAP + forked secondary arcs!
    if (isStormLv4) {
      // Secondary forked lightning crackles
      for (const offset of [0.055, 0.115]) {
        const fork = ctx.createBufferSource();
        fork.buffer = this.whiteNoiseBuffer;
        const fBp = ctx.createBiquadFilter();
        fBp.type = 'highpass';
        fBp.frequency.value = 1900;
        const fg = ctx.createGain();
        fg.gain.setValueAtTime(0.26, now + offset);
        fg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.085);
        fork.connect(fBp);
        fBp.connect(fg);
        fg.connect(this.sfxBus);
        fork.start(now + offset);
        fork.stop(now + offset + 0.095);
      }

      // Booming rolling thunderclap (low-passed brown noise + sub-bass shock)
      const thunder = ctx.createBufferSource();
      thunder.buffer = this.brownNoiseBuffer;
      const tLp = ctx.createBiquadFilter();
      tLp.type = 'lowpass';
      tLp.frequency.setValueAtTime(520, now + 0.03);
      tLp.frequency.exponentialRampToValueAtTime(75, now + 0.78);
      const tGain = ctx.createGain();
      tGain.gain.setValueAtTime(0.001, now);
      tGain.gain.linearRampToValueAtTime(0.56, now + 0.04);
      tGain.gain.exponentialRampToValueAtTime(0.18, now + 0.34);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
      thunder.connect(tLp);
      tLp.connect(tGain);
      tGain.connect(this.sfxBus);
      thunder.start(now);
      thunder.stop(now + 0.85);

      const tSub = ctx.createOscillator();
      const tsGain = ctx.createGain();
      tSub.type = 'sine';
      tSub.frequency.setValueAtTime(92, now + 0.02);
      tSub.frequency.exponentialRampToValueAtTime(24, now + 0.55);
      tsGain.gain.setValueAtTime(0.46, now + 0.02);
      tsGain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      tSub.connect(tsGain);
      tsGain.connect(this.sfxBus);
      tSub.start(now + 0.02);
      tSub.stop(now + 0.62);
    }
  }

  public playCritHit(): void {
    if (!this.canTrigger('crit', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.07);

    // Visceral critical armor-piercing crunch + metallic snap
    this.playWarDrum(ctx, this.sfxBus, now, 110 * p, 0.22);
    this.playSteelClashLayer(ctx, this.sfxBus, now, 1480 * p, 0.24, 0.13);
  }

  public playSavageBlowSlash(hitIndex = 0): void {
    // Fierce dual-blade sword-fight flurry: rapid real recorded steel slashes & clashes!
    if (!this.canTrigger('savage', 28)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const stepPitch = 0.94 + hitIndex * 0.075 + (Math.random() - 0.5) * 0.04;

    if (this.playDecodedSample(ctx, this.sfxBus, this.realSwordSlashBuffers, now, 0.42, stepPitch * 1.12)) {
      this.playDecodedSample(ctx, this.sfxBus, this.realSwordClashBuffers, now + 0.015, 0.28, stepPitch * 1.15);
      return;
    }

    // Fallback: razor steel slash whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2900 * stepPitch, now);
    bp.frequency.exponentialRampToValueAtTime(1150 * stepPitch, now + 0.065);
    bp.Q.value = 3.5;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.08);

    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.01, 1040 * stepPitch, 0.34, 0.14);
  }

  public playPolearmSweep(): void {
    if (!this.canTrigger('polearm', 85)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.07);

    if (this.playDecodedSample(ctx, this.sfxBus, this.realSwordSlashBuffers, now, 0.5, 0.78 * p)) {
      this.playDecodedSample(ctx, this.sfxBus, this.realSwordClashBuffers, now + 0.04, 0.46, 0.82 * p);
      this.playWarDrum(ctx, this.sfxBus, now + 0.04, 86 * p, 0.26);
      return;
    }

    // Fallback: heavy iron halberd air cleave + steel armor crunch
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420 * p, now);
    bp.frequency.exponentialRampToValueAtTime(1550 * p, now + 0.11);
    bp.frequency.exponentialRampToValueAtTime(340 * p, now + 0.2);
    bp.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.24);

    this.playWarDrum(ctx, this.sfxBus, now + 0.04, 88 * p, 0.28);
    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.045, 760 * p, 0.36, 0.22);
  }

  public playWindblast(): void {
    if (!this.canTrigger('windblast', 140)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.06);

    // Powerful roaring gust of wind knocking enemies back!
    const gale = ctx.createBufferSource();
    gale.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(320 * p, now);
    bp.frequency.exponentialRampToValueAtTime(1950 * p, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(420 * p, now + 0.46);
    bp.Q.value = 1.6;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.linearRampToValueAtTime(0.42, now + 0.05);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    gale.connect(bp);
    bp.connect(wg);
    wg.connect(this.sfxBus);
    gale.start(now);
    gale.stop(now + 0.5);

    // Low air-pressure shockwave push
    const bass = ctx.createBufferSource();
    bass.buffer = this.brownNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.36);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.38, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    bass.connect(lp);
    lp.connect(bg);
    bg.connect(this.sfxBus);
    bass.start(now);
    bass.stop(now + 0.4);
  }

  public playJavelinThrow(): void {
    if (!this.canTrigger('javelin', 55)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.08);

    // Weighted war-spear air whistle
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600 * p, now);
    bp.frequency.exponentialRampToValueAtTime(620 * p, now + 0.09);
    bp.Q.value = 2.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.11);
  }

  public playHeroCleave(): void {
    if (!this.canTrigger('hero_cleave', 150)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;

    if (this.playDecodedSample(ctx, this.sfxBus, this.realSwordSlashBuffers, now, 0.56, 0.82)) {
      this.playDecodedSample(ctx, this.sfxBus, this.realSwordClashBuffers, now + 0.04, 0.58, 0.86);
      this.playWarDrum(ctx, this.sfxBus, now + 0.045, 74, 0.36);
      return;
    }

    // Fallback: ferocious greatsword war-cleave
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(360, now);
    bp.frequency.exponentialRampToValueAtTime(1850, now + 0.09);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.28);
    bp.Q.value = 1.4;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.4, now);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(this.sfxBus);
    whoosh.start(now);
    whoosh.stop(now + 0.32);

    this.playWarDrum(ctx, this.sfxBus, now + 0.05, 74, 0.38);
    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.04, 820, 0.48, 0.34);
    this.playSteelClashLayer(ctx, this.sfxBus, now + 0.095, 1180, 0.34, 0.26);
  }

  public playHeroLevelUp(): void {
    if (!this.canTrigger('hero_level', 300)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Heroic medieval brass horn fanfare + war-drum + steel sword draw!
    this.playWarDrum(ctx, this.uiBus, now, 76, 0.36);
    this.playSteelClashLayer(ctx, this.uiBus, now + 0.02, 1140, 0.26, 0.26);
    this.playBrassHorn(ctx, this.uiBus, now + 0.05, 293.66, 0.22, 0.16); // D4
    this.playBrassHorn(ctx, this.uiBus, now + 0.17, 369.99, 0.24, 0.17); // F#4
    this.playBrassHorn(ctx, this.uiBus, now + 0.29, 440.0, 0.45, 0.2); // A4
  }

  public playVictory(): void {
    if (!this.canTrigger('victory', 500)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Triumphant castle-defense brass horn & war-drum victory!
    const notes = [293.66, 369.99, 440.0, 587.33]; // D major martial triad
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.14;
      this.playBrassHorn(ctx, this.uiBus!, t, freq, idx === 3 ? 0.72 : 0.26, 0.18);
      if (idx === 0 || idx === 3) {
        this.playWarDrum(ctx, this.uiBus!, t, idx === 3 ? 66 : 78, 0.34);
      }
    });
    this.playBrassHorn(ctx, this.uiBus, now + 0.42, 293.66, 0.72, 0.15);
  }

  public playDefeat(): void {
    if (!this.canTrigger('defeat', 500)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;

    // Solemn low war-drum & descending brass dirge
    const notes = [220.0, 196.0, 174.61, 146.83];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.2;
      this.playBrassHorn(ctx, this.uiBus!, t, freq, idx === 3 ? 0.75 : 0.32, 0.18);
      this.playWarDrum(ctx, this.uiBus!, t, 60 - idx * 3, 0.28);
    });
  }

  public playShurikenThrow(isBlueStar = false): void {
    if (!this.canTrigger('shuriken', 38)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.1);

    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isBlueStar ? 3600 : 2600) * p, now);
    bp.frequency.exponentialRampToValueAtTime((isBlueStar ? 1400 : 950) * p, now + 0.065);
    bp.Q.value = 3.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(isBlueStar ? 0.22 : 0.17, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.08);

    if (isBlueStar) {
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1650 * p, now);
      osc.frequency.exponentialRampToValueAtTime(820 * p, now + 0.06);
      og.gain.setValueAtTime(0.1, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.connect(og);
      og.connect(this.sfxBus);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  }

  public playSwordStorm(): void {
    if (!this.canTrigger('sword_storm', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    // Spinning tornado steel cyclone + twin war-drum boom!
    this.playWarDrum(ctx, this.sfxBus, now, 68, 0.44);
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.075;
      this.playSteelClashLayer(ctx, this.sfxBus, t, 760 + i * 190, 0.34, 0.2);
    }
    const whoosh = ctx.createBufferSource();
    whoosh.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(2200, now + 0.16);
    bp.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    bp.Q.value = 1.6;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.42, now);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(this.sfxBus);
    whoosh.start(now);
    whoosh.stop(now + 0.46);
  }

  public playEarthshatter(): void {
    if (!this.canTrigger('earthshatter', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    this.playWarDrum(ctx, this.sfxBus, now, 52, 0.56);
    this.playWarDrum(ctx, this.sfxBus, now + 0.08, 44, 0.42);

    const rumble = ctx.createBufferSource();
    rumble.buffer = this.brownNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(620, now);
    lp.frequency.exponentialRampToValueAtTime(95, now + 0.5);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.5, now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    rumble.connect(lp);
    lp.connect(rg);
    rg.connect(this.sfxBus);
    rumble.start(now);
    rumble.stop(now + 0.54);
  }

  public playWarriorRally(): void {
    if (!this.canTrigger('rally', 300)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    this.playWarDrum(ctx, this.uiBus, now, 72, 0.36);
    this.playBrassHorn(ctx, this.uiBus, now + 0.02, 329.63, 0.22, 0.17);
    this.playBrassHorn(ctx, this.uiBus, now + 0.16, 440.0, 0.36, 0.2);
  }

  public playNinjaSpear(): void {
    if (!this.canTrigger('ninja_spear', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.frequency.exponentialRampToValueAtTime(580, now + 0.24);
    bp.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 0.28);
    this.playSteelClashLayer(ctx, this.sfxBus, now, 1380, 0.3, 0.22);
  }

  public playNinjaExplosion(): void {
    if (!this.canTrigger('ninja_explosion', 140)) return;
    this.playExplosion(false);
  }

  public playRampageAlarm(): void {
    if (!this.canTrigger('rampage', 500)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    this.playWarDrum(ctx, this.uiBus, now, 54, 0.5);
    this.playBrassHorn(ctx, this.uiBus, now + 0.05, 196.0, 0.42, 0.22);
    this.playBrassHorn(ctx, this.uiBus, now + 0.28, 233.08, 0.58, 0.24);
  }

  public playShinobiAura(): void {
    if (!this.canTrigger('shinobi_aura', 300)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(900, now);
    bp.frequency.exponentialRampToValueAtTime(3200, now + 0.22);
    bp.Q.value = 3.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.uiBus);
    src.start(now);
    src.stop(now + 0.3);
    // Shimmering twin bell chord (D5 -> A5)
    for (const [offset, freq] of [
      [0.02, 587.33],
      [0.1, 880.0],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + offset);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.18, now + offset);
      og.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.34);
      osc.connect(og);
      og.connect(this.uiBus);
      osc.start(now + offset);
      osc.stop(now + offset + 0.36);
    }
  }

  public playThunderSpear(): void {
    if (!this.canTrigger('thunder_spear', 100)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.25);

    const crack = ctx.createBufferSource();
    crack.buffer = this.whiteNoiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1400, now);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.4, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    crack.connect(hp);
    hp.connect(cg);
    cg.connect(this.sfxBus);
    crack.start(now);
    crack.stop(now + 0.18);
  }

  public playUltimateLightningStorm(): void {
    if (!this.canTrigger('ult_storm', 400)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    this.playWarDrum(ctx, this.sfxBus, now, 48, 0.62);
    this.playChainLightning(5);
    const thunder = ctx.createBufferSource();
    thunder.buffer = this.brownNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 1.15);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(0.55, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    thunder.connect(lp);
    lp.connect(tg);
    tg.connect(this.sfxBus);
    thunder.start(now);
    thunder.stop(now + 1.25);
  }

  public playUltimateAvalanche(): void {
    if (!this.canTrigger('ult_avalanche', 400)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    // Deep rolling snow rumble + crystalline glacier crack
    const rumble = ctx.createBufferSource();
    rumble.buffer = this.brownNoiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(340, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.95);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.56, now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
    rumble.connect(lp);
    lp.connect(rg);
    rg.connect(this.sfxBus);
    rumble.start(now);
    rumble.stop(now + 1.02);

    const frost = ctx.createBufferSource();
    frost.buffer = this.whiteNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200, now);
    bp.frequency.exponentialRampToValueAtTime(1100, now + 0.65);
    bp.Q.value = 1.8;
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.32, now);
    fg.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    frost.connect(bp);
    bp.connect(fg);
    fg.connect(this.sfxBus);
    frost.start(now);
    frost.stop(now + 0.72);
  }

  public playUltimateArrowRain(): void {
    if (!this.canTrigger('ult_arrow_rain', 350)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.whiteNoiseBuffer) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.055;
      const src = ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 + i * 160, t);
      bp.frequency.exponentialRampToValueAtTime(750, t + 0.16);
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(t);
      src.stop(t + 0.2);
    }
  }

  public playUltimateInferno(): void {
    if (!this.canTrigger('ult_inferno', 450)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.brownNoiseBuffer) return;
    const now = ctx.currentTime;
    this.playWarDrum(ctx, this.sfxBus, now, 42, 0.7);
    this.playFireblastImpact(true);
    const roar = ctx.createBufferSource();
    roar.buffer = this.brownNoiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(220, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.35);
    bp.frequency.exponentialRampToValueAtTime(140, now + 1.15);
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.62, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    roar.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    roar.start(now);
    roar.stop(now + 1.24);
  }

  public playUltimateBombardment(): void {
    if (!this.canTrigger('ult_bombardment', 400)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      this.playWarDrum(ctx, this.sfxBus, now + i * 0.12, 58 - i * 4, 0.48);
    }
    this.playCannonFire(true);
  }

  public playUltimateRoyalCharge(): void {
    if (!this.canTrigger('ult_royal_charge', 400)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.uiBus) return;
    const now = ctx.currentTime;
    this.playWarDrum(ctx, this.uiBus, now, 64, 0.52);
    this.playBrassHorn(ctx, this.uiBus, now + 0.02, 293.66, 0.24, 0.2);
    this.playBrassHorn(ctx, this.uiBus, now + 0.14, 369.99, 0.26, 0.22);
    this.playBrassHorn(ctx, this.uiBus, now + 0.28, 440.0, 0.48, 0.26);
  }
}

export const soundEngine = new SoundEngine();
