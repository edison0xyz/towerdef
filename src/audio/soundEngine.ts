import { loadProgress, saveProgress } from '../rules/storage.ts';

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
  | 'icicle'
  | 'lightning'
  | 'thunder'
  | 'crit'
  | 'savage'
  | 'polearm'
  | 'javelin'
  | 'windblast'
  | 'hero_cleave'
  | 'hero_level'
  | 'victory'
  | 'defeat';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private swordClashBuffers: AudioBuffer[] = [];
  private swordSliceBuffers: AudioBuffer[] = [];
  private swordHeavyBuffer: AudioBuffer | null = null;
  private gritCurve: Float32Array<ArrayBuffer> | null = null;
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
      this.masterGain.gain.setTargetAtTime(next ? 0 : 0.78, this.ctx.currentTime, 0.015);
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
      this.masterGain.gain.value = this.muted ? 0 : 0.78;
      this.masterGain.connect(limiter);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.82;
      this.sfxBus.connect(this.masterGain);

      this.uiBus = this.ctx.createGain();
      this.uiBus.gain.value = 0.84;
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

      // Pre-synthesize physically modeled 16-mode steel sword-fight buffers (clang, parry, scrape, heavy cleave)
      this.buildSwordFightBuffers(this.ctx);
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

  /**
   * Builds physically modeled tempered-steel sword-fight AudioBuffers:
   * - 16 inharmonic steel bar eigenmodes with realistic metallic beating & frequency-dependent decay
   * - Sharp steel-on-steel impact transient + metallic edge-scrape friction ("SHING-CLANG!")
   */
  private buildSwordFightBuffers(ctx: AudioContext): void {
    const sr = ctx.sampleRate;
    const baseModes = [
      { ratio: 1.0, amp: 0.28, decay: 5.5 },
      { ratio: 1.014, amp: 0.22, decay: 6.0 }, // closely spaced beating mode!
      { ratio: 1.48, amp: 0.26, decay: 7.2 },
      { ratio: 1.515, amp: 0.19, decay: 7.8 },
      { ratio: 2.13, amp: 0.24, decay: 9.5 },
      { ratio: 2.21, amp: 0.18, decay: 10.4 },
      { ratio: 2.87, amp: 0.21, decay: 12.2 },
      { ratio: 3.19, amp: 0.17, decay: 14.0 },
      { ratio: 3.74, amp: 0.15, decay: 16.5 },
      { ratio: 4.31, amp: 0.13, decay: 19.0 },
      { ratio: 5.12, amp: 0.11, decay: 23.0 },
      { ratio: 5.96, amp: 0.09, decay: 27.0 },
      { ratio: 6.84, amp: 0.075, decay: 32.0 },
      { ratio: 7.91, amp: 0.06, decay: 38.0 },
      { ratio: 9.15, amp: 0.045, decay: 45.0 },
      { ratio: 10.6, amp: 0.032, decay: 54.0 },
    ];

    const buildClashVariant = (fundamental: number, duration: number, hasSlide: boolean, grit: number): AudioBuffer => {
      const len = Math.floor(sr * duration);
      const buf = ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      let prevNoise = 0;
      let bpY1 = 0;
      let bpY2 = 0;

      for (let i = 0; i < len; i++) {
        const t = i / sr;
        let s = 0;

        // 1. Multi-modal ringing steel blade resonance
        const ringEnv = 1 - Math.exp(-t * 900);
        for (let m = 0; m < baseModes.length; m++) {
          const mode = baseModes[m];
          const freq = fundamental * mode.ratio;
          if (freq > sr * 0.44) continue;
          // Slight downward pitch tension right after collision
          const pitchBend = 1 + 0.018 * Math.exp(-t * 55);
          s += Math.sin(2 * Math.PI * freq * pitchBend * t + m * 1.17) * mode.amp * Math.exp(-t * mode.decay);
        }
        s *= ringEnv;

        // 2. Sharp steel-on-steel spark & edge-scrape friction burst
        const white = Math.random() * 2 - 1;
        const hp = white - prevNoise * 0.72;
        prevNoise = white;
        // Simple resonant scrape filter around ~3.4kHz
        const scrapeFreq = hasSlide ? 2600 + 2200 * Math.exp(-t * 14) : 3400;
        const w = (2 * Math.PI * scrapeFreq) / sr;
        const r = 0.88;
        const bp = (1 - r) * hp + 2 * r * Math.cos(w) * bpY1 - r * r * bpY2;
        bpY2 = bpY1;
        bpY1 = bp;

        const impactEnv = Math.exp(-t * 68);
        const slideEnv = hasSlide ? Math.sin(Math.min(1, t / 0.055) * Math.PI) * Math.exp(-t * 16) : 0;
        s += bp * (impactEnv * 1.15 + slideEnv * 0.85);

        // 3. Hilt/wrist impact thump
        s += Math.sin(2 * Math.PI * (155 * Math.exp(-t * 18) + 48) * t) * 0.28 * Math.exp(-t * 36);

        // Soft metallic saturation
        ch[i] = Math.tanh(s * grit) * 0.88;
      }
      return buf;
    };

    // 4 distinct sword-clash / parry variants for organic non-repetitive sword fights!
    this.swordClashBuffers = [
      buildClashVariant(690, 0.42, true, 1.85),  // Classic ringing longsword parry + slide
      buildClashVariant(845, 0.36, false, 1.95), // Crisp high-steel blade clash
      buildClashVariant(610, 0.46, true, 2.05),  // Heavy broadsword lock & scrape
      buildClashVariant(960, 0.32, true, 1.75),  // Fast sharp dagger/blade deflection
    ];

    // 2 rapid sword-slice/edge-cut buffers ("SHING!")
    const buildSlice = (centerF: number, dur: number): AudioBuffer => {
      const len = Math.floor(sr * dur);
      const buf = ctx.createBuffer(1, len, sr);
      const ch = buf.getChannelData(0);
      let y1 = 0;
      let y2 = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const p = t / dur;
        // Aerodynamic blade sweep + subtle high metallic edge whistle
        const f = centerF * (0.45 + 1.55 * Math.sin(p * Math.PI));
        const w = (2 * Math.PI * f) / sr;
        const r = 0.82;
        const white = Math.random() * 2 - 1;
        const bp = (1 - r) * white + 2 * r * Math.cos(w) * y1 - r * r * y2;
        y2 = y1;
        y1 = bp;
        const env = Math.sin(p * Math.PI) * Math.exp(-t * 6.5);
        const steelSing =
          (Math.sin(2 * Math.PI * (centerF * 1.45) * t) * 0.14 +
            Math.sin(2 * Math.PI * (centerF * 2.18) * t) * 0.09) *
          env;
        ch[i] = Math.tanh((bp * 1.8 * env + steelSing) * 1.5) * 0.8;
      }
      return buf;
    };
    this.swordSliceBuffers = [buildSlice(1350, 0.14), buildSlice(1680, 0.12)];

    // Heavy armor-cleaving greatsword / shield crash buffer
    this.swordHeavyBuffer = buildClashVariant(470, 0.56, true, 2.35);
  }

  private playSwordBuffer(
    ctx: AudioContext,
    dest: AudioNode,
    buf: AudioBuffer,
    t: number,
    rate: number,
    volume: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.setValueAtTime(rate, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, t);
    src.connect(g);
    g.connect(dest);
    src.start(t);
  }

  public playSwordClash(heavy = false): void {
    if (!this.canTrigger('clash', heavy ? 85 : 62)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.11);

    if (heavy) {
      if (this.swordHeavyBuffer) {
        this.playSwordBuffer(ctx, this.sfxBus, this.swordHeavyBuffer, now, 0.82 * p, 0.52);
      }
      this.playWarDrum(ctx, this.sfxBus, now, 68 * p, 0.36);
      return;
    }

    if (this.swordClashBuffers.length > 0) {
      const idx = Math.floor(Math.random() * this.swordClashBuffers.length);
      this.playSwordBuffer(ctx, this.sfxBus, this.swordClashBuffers[idx], now, p, 0.44);
      // Occasional quick double-parry steel clink for lifelike melee skirmishes!
      if (Math.random() < 0.45) {
        const idx2 = (idx + 1) % this.swordClashBuffers.length;
        this.playSwordBuffer(ctx, this.sfxBus, this.swordClashBuffers[idx2], now + 0.055, p * 1.12, 0.24);
      }
      return;
    }

    this.playSteelClashLayer(ctx, this.sfxBus, now, 1080 * p, 0.34, 0.17);
  }

  public playHeroSwordStrike(): void {
    if (!this.canTrigger('hero_sword', 60)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.09);

    // 1. Crisp greatsword air-slice leading into steel impact
    if (this.swordSliceBuffers.length > 0) {
      const slice = this.swordSliceBuffers[Math.floor(Math.random() * this.swordSliceBuffers.length)];
      this.playSwordBuffer(ctx, this.sfxBus, slice, now, 0.94 * p, 0.36);
    }

    // 2. Hard ringing steel-on-steel greatsword clash right on impact!
    if (this.swordClashBuffers.length > 0) {
      const mainIdx = Math.floor(Math.random() * this.swordClashBuffers.length);
      const replyIdx = (mainIdx + 2) % this.swordClashBuffers.length;
      this.playSwordBuffer(ctx, this.sfxBus, this.swordClashBuffers[mainIdx], now + 0.028, 0.95 * p, 0.56);
      this.playSwordBuffer(ctx, this.sfxBus, this.swordClashBuffers[replyIdx], now + 0.082, 1.08 * p, 0.28);
    }

    // 3. Visceral armored melee thud
    this.playWarDrum(ctx, this.sfxBus, now + 0.03, 98 * p, 0.22);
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
    // Fierce dual-blade sword-fight flurry: rapid metallic steel clashes & slashes!
    if (!this.canTrigger('savage', 28)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const stepPitch = 0.96 + hitIndex * 0.075 + (Math.random() - 0.5) * 0.04;

    if (this.swordSliceBuffers.length > 0) {
      this.playSwordBuffer(ctx, this.sfxBus, this.swordSliceBuffers[hitIndex % this.swordSliceBuffers.length], now, stepPitch, 0.32);
    }
    if (this.swordClashBuffers.length > 0) {
      this.playSwordBuffer(ctx, this.sfxBus, this.swordClashBuffers[hitIndex % this.swordClashBuffers.length], now + 0.012, stepPitch * 1.12, 0.44);
    }
  }

  public playPolearmSweep(): void {
    if (!this.canTrigger('polearm', 85)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;
    const p = this.pitchJitter(0.07);

    if (this.swordSliceBuffers.length > 0) {
      this.playSwordBuffer(ctx, this.sfxBus, this.swordSliceBuffers[0], now, 0.72 * p, 0.45);
    }
    if (this.swordHeavyBuffer) {
      this.playSwordBuffer(ctx, this.sfxBus, this.swordHeavyBuffer, now + 0.04, 0.92 * p, 0.52);
    }
    this.playWarDrum(ctx, this.sfxBus, now + 0.045, 84 * p, 0.28);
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
    if (!ctx || !this.sfxBus) return;
    const now = ctx.currentTime;

    // Ferocious greatsword war-cleave: sweeping heavy steel slice + double heavy sword crash!
    if (this.swordSliceBuffers.length > 0) {
      this.playSwordBuffer(ctx, this.sfxBus, this.swordSliceBuffers[0], now, 0.78, 0.5);
    }
    if (this.swordHeavyBuffer) {
      this.playSwordBuffer(ctx, this.sfxBus, this.swordHeavyBuffer, now + 0.035, 0.96, 0.62);
    }
    if (this.swordClashBuffers.length > 0) {
      this.playSwordBuffer(ctx, this.sfxBus, this.swordClashBuffers[0], now + 0.095, 1.08, 0.36);
    }
    this.playWarDrum(ctx, this.sfxBus, now + 0.045, 72, 0.38);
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
}

export const soundEngine = new SoundEngine();
