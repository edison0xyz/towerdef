/**
 * Sample-accurate WebAudio adaptive medieval soundtrack scheduler.
 * Driven by AudioContext.currentTime (never frame time) with 3 vertical intensity layers:
 *  - 'calm' / 'title': D-Dorian plucked lute arpeggios + warm low cello drone
 *  - 'combat': adds driving war-drum percussion & low rhythmic bass ostinato
 *  - 'boss': adds heroic brass fifths & martial snare cadence
 */

export type MusicIntensity = 'silent' | 'title' | 'calm' | 'combat' | 'boss';

const BPM = 108;
const EIGHTH_SEC = 60 / BPM / 2; // ~0.2778s per eighth-note step (8 steps per 4/4 bar)
const LOOKAHEAD_SEC = 0.16;

// D Dorian medieval chord progression (4 bars x 8 eighth-notes = 32 steps)
// Bar 0: Dm | Bar 1: C | Bar 2: Bb/Gm | Bar 3: A7sus4 -> Dm
const LUTE_MELODY_HZ: (number | null)[] = [
  // Bar 0 (Dm: D4, F4, A4, D5)
  293.66, 349.23, 440.0, 587.33, 440.0, 349.23, 392.0, 440.0,
  // Bar 1 (C: C4, E4, G4, C5)
  261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 349.23, 392.0,
  // Bar 2 (Gm/Bb: Bb3, D4, F4, G4)
  233.08, 293.66, 349.23, 440.0, 392.0, 349.23, 293.66, 349.23,
  // Bar 3 (Am/A: A3, C4, E4, A4)
  220.0, 261.63, 329.63, 440.0, 392.0, 329.63, 293.66, 329.63,
];

const BASS_BAR_HZ = [73.42, 65.41, 58.27, 55.0]; // D2, C2, Bb1, A1
const BRASS_CHORD_HZ: [number, number][] = [
  [146.83, 220.0], // D3 + A3
  [130.81, 196.0], // C3 + G3
  [116.54, 174.61], // Bb2 + F3
  [110.0, 164.81], // A2 + E3
];

export class AdaptiveMusicEngine {
  private ctx: AudioContext | null = null;
  private outBus: GainNode | null = null;
  private calmGain: GainNode | null = null;
  private combatGain: GainNode | null = null;
  private bossGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private intensity: MusicIntensity = 'silent';
  private paused = false;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private stepIdx = 0;

  public attach(ctx: AudioContext, musicBus: GainNode, noiseBuffer: AudioBuffer | null): void {
    if (this.ctx === ctx) return;
    this.ctx = ctx;
    this.outBus = musicBus;
    this.noiseBuf = noiseBuffer;

    this.calmGain = ctx.createGain();
    this.combatGain = ctx.createGain();
    this.bossGain = ctx.createGain();

    this.calmGain.gain.value = 0;
    this.combatGain.gain.value = 0;
    this.bossGain.gain.value = 0;

    this.calmGain.connect(musicBus);
    this.combatGain.connect(musicBus);
    this.bossGain.connect(musicBus);

    this.applyLayerGains();
    if (this.intensity !== 'silent') {
      this.startLoop();
    }
  }

  public setIntensity(next: MusicIntensity): void {
    if (this.intensity === next) return;
    this.intensity = next;
    this.applyLayerGains();
    if (next === 'silent') {
      this.stopLoop();
    } else if (this.ctx) {
      this.startLoop();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyLayerGains();
  }

  private applyLayerGains(): void {
    if (!this.ctx || !this.calmGain || !this.combatGain || !this.bossGain) return;
    const now = this.ctx.currentTime;
    const scale = this.paused ? 0.32 : 1.0;

    let calmTarget = 0;
    let combatTarget = 0;
    let bossTarget = 0;

    if (this.intensity === 'title') {
      calmTarget = 0.78 * scale;
      combatTarget = 0.22 * scale;
    } else if (this.intensity === 'calm') {
      calmTarget = 0.85 * scale;
    } else if (this.intensity === 'combat') {
      calmTarget = 0.72 * scale;
      combatTarget = 0.92 * scale;
    } else if (this.intensity === 'boss') {
      calmTarget = 0.65 * scale;
      combatTarget = 1.0 * scale;
      bossTarget = 0.92 * scale;
    }

    this.calmGain.gain.setTargetAtTime(calmTarget, now, 0.35);
    this.combatGain.gain.setTargetAtTime(combatTarget, now, 0.35);
    this.bossGain.gain.setTargetAtTime(bossTarget, now, 0.35);
  }

  private startLoop(): void {
    if (this.timerId !== null || !this.ctx || typeof window === 'undefined') return;
    this.nextStepTime = this.ctx.currentTime + 0.06;
    this.timerId = window.setInterval(() => this.schedulerTick(), 50);
  }

  private stopLoop(): void {
    if (this.timerId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.outBus || this.ctx.state !== 'running') return;
    // Recover gracefully if tab was backgrounded
    if (this.nextStepTime < this.ctx.currentTime - 0.5) {
      this.nextStepTime = this.ctx.currentTime + 0.05;
    }
    while (this.nextStepTime < this.ctx.currentTime + LOOKAHEAD_SEC) {
      this.scheduleStep(this.stepIdx, this.nextStepTime);
      this.nextStepTime += EIGHTH_SEC;
      this.stepIdx = (this.stepIdx + 1) % 32;
    }
  }

  private scheduleStep(step: number, t: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.calmGain || !this.combatGain || !this.bossGain) return;
    const bar = Math.floor(step / 8);
    const beatInBar = step % 8;

    // 1. CALM LAYER: Plucked medieval harp/lute arpeggio + warm cello pad on bar downbeat
    const noteHz = LUTE_MELODY_HZ[step];
    if (noteHz && this.calmGain.gain.value > 0.01) {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(noteHz, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1650, t);
      lp.frequency.exponentialRampToValueAtTime(420, t + 0.42);
      const accent = beatInBar === 0 || beatInBar === 4 ? 0.14 : 0.095;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(accent, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.46);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.calmGain);
      osc.start(t);
      osc.stop(t + 0.48);
    }

    if (beatInBar === 0 && this.calmGain.gain.value > 0.01) {
      // Sustained low cello drone for the bar
      const bassHz = BASS_BAR_HZ[bar];
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassHz, t);
      lp.type = 'lowpass';
      lp.frequency.value = 220;
      const barDur = EIGHTH_SEC * 8;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.12);
      g.gain.setValueAtTime(0.095, t + barDur - 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, t + barDur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.calmGain);
      osc.start(t);
      osc.stop(t + barDur + 0.03);
    }

    // 2. COMBAT LAYER: Medieval war drums + driving low bass pulse
    if (this.combatGain.gain.value > 0.01) {
      const isHeavyDrum = beatInBar === 0 || beatInBar === 3 || beatInBar === 6;
      const isLightDrum = beatInBar === 2 || beatInBar === 5;
      if (isHeavyDrum || isLightDrum) {
        const drum = ctx.createOscillator();
        const dg = ctx.createGain();
        drum.type = 'sine';
        const p = isHeavyDrum ? 92 : 124;
        drum.frequency.setValueAtTime(p * 1.6, t);
        drum.frequency.exponentialRampToValueAtTime(p * 0.55, t + 0.16);
        dg.gain.setValueAtTime(isHeavyDrum ? 0.22 : 0.11, t);
        dg.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        drum.connect(dg);
        dg.connect(this.combatGain);
        drum.start(t);
        drum.stop(t + 0.2);
      }

      if (beatInBar % 2 === 0) {
        // Staccato low string/bass ostinato
        const bassHz = BASS_BAR_HZ[bar] * (beatInBar === 4 ? 1.5 : 1);
        const ost = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const og = ctx.createGain();
        ost.type = 'sawtooth';
        ost.frequency.setValueAtTime(bassHz * 2, t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(480, t);
        lp.frequency.exponentialRampToValueAtTime(160, t + 0.16);
        og.gain.setValueAtTime(0.08, t);
        og.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
        ost.connect(lp);
        lp.connect(og);
        og.connect(this.combatGain);
        ost.start(t);
        ost.stop(t + 0.18);
      }
    }

    // 3. BOSS / RAMPAGE LAYER: Heroic low brass fifths + marching snare ticks
    if (this.bossGain.gain.value > 0.01) {
      if (beatInBar === 0 || beatInBar === 4) {
        const [f1, f2] = BRASS_CHORD_HZ[bar];
        const dur = EIGHTH_SEC * 3.6;
        for (const freq of [f1, f2]) {
          const horn = ctx.createOscillator();
          const lp = ctx.createBiquadFilter();
          const hg = ctx.createGain();
          horn.type = 'sawtooth';
          horn.frequency.setValueAtTime(freq, t);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(340, t);
          lp.frequency.linearRampToValueAtTime(980, t + 0.09);
          lp.frequency.exponentialRampToValueAtTime(360, t + dur);
          hg.gain.setValueAtTime(0.001, t);
          hg.gain.linearRampToValueAtTime(0.068, t + 0.05);
          hg.gain.exponentialRampToValueAtTime(0.001, t + dur);
          horn.connect(lp);
          lp.connect(hg);
          hg.connect(this.bossGain);
          horn.start(t);
          horn.stop(t + dur + 0.03);
        }
      }

      if (this.noiseBuf && (beatInBar === 2 || beatInBar === 6 || beatInBar === 7)) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1850;
        bp.Q.value = 1.8;
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(beatInBar === 7 ? 0.055 : 0.085, t);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        src.connect(bp);
        bp.connect(sg);
        sg.connect(this.bossGain);
        src.start(t);
        src.stop(t + 0.09);
      }
    }
  }
}
