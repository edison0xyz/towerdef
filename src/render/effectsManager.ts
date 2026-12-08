import Phaser from 'phaser';
import type {
  DamageBubbleMode,
  DamageSourceKey,
  DamageType,
  ElementalComboType,
  EnemyType,
  GameState,
  HeroAttackKind,
  HeroId,
  HeroWeaponSpec,
  Vec2,
} from '../rules/types.ts';
import { getCameraBaseScroll, RENDER_DPR, uiTextStyle } from '../ui/typography.ts';
import { ensureVfxTextures, sampleFireColor, VFX_ATLAS_KEY, VFX_FRAME, VFX_TEX } from './vfxTextures.ts';
import { addGameSprite, hasGameSprite, setGameSpriteFrame } from './spriteManager.ts';
import { DAMAGE_GLYPH_ATLAS, ensureDamageGlyphAtlas, getDamageGlyphMetric } from './damageGlyphAtlas.ts';

function swapRemove<T>(arr: T[], idx: number): void {
  const last = arr.length - 1;
  if (idx !== last) {
    arr[idx] = arr[last];
  }
  arr.pop();
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  gravity: number;
}

interface DeathPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: number;
}

interface DeathDebris {
  x: number;
  y: number;
  groundY: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  kind: 'bone' | 'skull' | 'plate';
  life: number;
  maxLife: number;
  scale: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: number;
  lineWidth: number;
}

interface UpgradeBeam {
  x: number;
  y: number;
  width: number;
  height: number;
  color: number;
  life: number;
  maxLife: number;
}

interface SlashStreak {
  x: number;
  y: number;
  angle: number;
  length: number;
  color: number;
  life: number;
  maxLife: number;
}

interface PolearmArc {
  x: number;
  y: number;
  facing: number;
  radius: number;
  life: number;
  maxLife: number;
}

interface ScorchMark {
  sprite: Phaser.GameObjects.Image;
  life: number;
  maxLife: number;
}

interface BloodPool {
  sprite: Phaser.GameObjects.Image;
  life: number;
  maxLife: number;
}

interface FallenCorpse {
  sprite: Phaser.GameObjects.Image;
  targetAngle: number;
  fallElapsed: number;
  fallDuration: number;
  baseScaleX: number;
  baseScaleY: number;
  life: number;
  maxLife: number;
}

interface BlastSpriteEffect {
  sprite: Phaser.GameObjects.Image;
  life: number;
  maxLife: number;
  startScale: number;
  peakScale: number;
  spin: number;
}

interface FrostNovaWave {
  x: number;
  y: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  spikes: number;
}

interface LightningBolt {
  anchors: [Vec2, Vec2][];
  segments: Vec2[][];
  branches: Vec2[][];
  skyAnchor?: [Vec2, Vec2];
  skyStrike?: Vec2[];
  skyBranches?: Vec2[][];
  rejitterTimer: number;
  life: number;
  maxLife: number;
  level: number;
}

interface IonizedScorch {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  seed: number;
}

interface ThundercloudVortex {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  seed: number;
}

interface DragonBreathBeam {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  radius: number;
  isVoid: boolean;
  life: number;
  maxLife: number;
}

interface EnemyBoltStreak {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: number;
  life: number;
  maxLife: number;
}

interface HeroWeaponArc {
  x: number;
  y: number;
  radius: number;
  centerAngle: number;
  span: number;
  dir: 1 | -1;
  thickness: number;
  color: number;
  coreColor: number;
  life: number;
  maxLife: number;
}

interface WindblastWave {
  fromX: number;
  fromY: number;
  angle: number;
  range: number;
  pushedTargets: { fromX: number; fromY: number; toX: number; toY: number }[];
  life: number;
  maxLife: number;
}

interface LineBeam {
  fromX: number;
  fromY: number;
  angle: number;
  length: number;
  width: number;
  kind: 'earthshatter' | 'spear' | 'shadow_spear';
  life: number;
  maxLife: number;
}

interface FrostRimePatch {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  seed: number;
  branches: number;
}

interface IceShardDebris {
  x: number;
  y: number;
  groundY: number;
  vx: number;
  vy: number;
  angle: number;
  vAngle: number;
  size: number;
  life: number;
  maxLife: number;
  bright: boolean;
}

interface VolumetricSprite {
  sprite: Phaser.GameObjects.Image;
  active: boolean;
  additive: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  startScale: number;
  endScale: number;
  startAlpha: number;
  angle: number;
  vAngle: number;
  tint: number;
  fireRamp: boolean;
  life: number;
  maxLife: number;
}

interface FloatingLabel {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
  active: boolean;
}

const MAX_GLYPHS_PER_BADGE = 9;

interface DamageBadgeSlot {
  sprites: Phaser.GameObjects.Image[];
  offsetsX: number[];
  offsetsY: number[];
  activeCount: number;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  baseScale: number;
  scaleMult: number;
  isCrit: boolean;
  active: boolean;
}

interface DamageStackColumn {
  anchorX: number;
  lastY: number;
  count: number;
  colShift: number;
  lastHitTime: number;
}

const MAX_POOLED_LABELS = 48;
const MAX_POOLED_DAMAGE_BADGES = 96;
const MAX_HERO_DAMAGE_STACK_LAYERS = 8;
const MAX_OTHER_DAMAGE_STACK_LAYERS = 3;
const HERO_STACK_ROW_STEP_Y = 22;
const OTHER_STACK_ROW_STEP_Y = 17;
const MINIMAL_HERO_ROW_STEP_Y = 14;
const MINIMAL_OTHER_ROW_STEP_Y = 11;
const DAMAGE_STACK_WINDOW_SEC = 0.85;
const DAMAGE_STACK_RISE_SPEED = 16;
const MAX_CORPSES = 48;
const MAX_BLOOD_POOLS = 68;
const MAX_SCORCHES = 36;
const MAX_ADDITIVE_SPRITES = 150;
const MAX_VAPOR_SPRITES = 88;

export class EffectsManager {
  private scene: Phaser.Scene;
  private scorchGraphics: Phaser.GameObjects.Graphics;
  private fxGraphics: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private deathPuffs: DeathPuff[] = [];
  private deathDebris: DeathDebris[] = [];
  private shockwaves: Shockwave[] = [];
  private upgradeBeams: UpgradeBeam[] = [];
  private slashStreaks: SlashStreak[] = [];
  private polearmArcs: PolearmArc[] = [];
  private heroWeaponArcs: HeroWeaponArc[] = [];
  private frostNovas: FrostNovaWave[] = [];
  private lightningBolts: LightningBolt[] = [];
  private dragonBreaths: DragonBreathBeam[] = [];
  private enemyBolts: EnemyBoltStreak[] = [];
  private windblasts: WindblastWave[] = [];
  private lineBeams: LineBeam[] = [];
  private blastSprites: BlastSpriteEffect[] = [];
  private scorches: ScorchMark[] = [];
  private ionizedScorches: IonizedScorch[] = [];
  private thunderclouds: ThundercloudVortex[] = [];
  private frostRimes: FrostRimePatch[] = [];
  private iceShards: IceShardDebris[] = [];
  private bloodPools: BloodPool[] = [];
  private corpses: FallenCorpse[] = [];

  // Pooled floating text labels & MapleStory HiDPI damage badges (zero GC churn!)
  private labelPool: FloatingLabel[] = [];
  private damagePool: DamageBadgeSlot[] = [];
  private damageStacks = new Map<string, DamageStackColumn>();
  private damageDepthSeq = 0;
  private damageStackPruneTimer = 0;
  private damageBubbleMode: DamageBubbleMode = 'graphical';
  // Pooled additive glow/flame/plasma & normal smoke/mist volumetric sprites!
  private additivePool: VolumetricSprite[] = [];
  private vaporPool: VolumetricSprite[] = [];
  private additiveCursor = 0;
  private vaporCursor = 0;
  private corpseSpritePool: Phaser.GameObjects.Image[] = [];
  private blastSpritePool: Phaser.GameObjects.Image[] = [];
  private decalSpritePool: Phaser.GameObjects.Image[] = [];
  private sparkSpritePool: Phaser.GameObjects.Image[] = [];
  private fxTimeSec = 0;
  private ambientTimer = 0;
  private trailTimer = 0;

  // Trauma-based camera shake, zoom punch, accessibility & quality controls
  private trauma = 0;
  private shakeTime = 0;
  private zoomPunch = 0;
  private userZoom = 1;
  private userScrollX: number | null = null;
  private userScrollY: number | null = null;
  private shakeStrength = 1;
  private reduceFlashing = false;
  private qualityMult = 1;
  private worldScale = 1;
  private towerPopTimers = new Map<number, number>();

  constructor(scene: Phaser.Scene, worldScale = 1, damageBubbleMode: DamageBubbleMode = 'graphical') {
    this.scene = scene;
    this.worldScale = worldScale;
    this.damageBubbleMode = damageBubbleMode;
    ensureVfxTextures(scene);
    ensureDamageGlyphAtlas(scene);
    this.scorchGraphics = scene.add.graphics().setDepth(4.2);
    this.fxGraphics = scene.add.graphics().setDepth(35);
  }

  setCameraView(userZoom: number, scrollX: number, scrollY: number): void {
    this.userZoom = Math.max(1, userZoom);
    this.userScrollX = scrollX;
    this.userScrollY = scrollY;
  }

  setAccessibilityOptions(shakeStrength: number, reduceFlashing: boolean, quality: 'high' | 'balanced' | 'low'): void {
    this.shakeStrength = Math.max(0, Math.min(1, shakeStrength));
    this.reduceFlashing = reduceFlashing;
    this.qualityMult = quality === 'low' ? 0.45 : quality === 'balanced' ? 0.72 : 1;
  }

  addZoomPunch(amount: number): void {
    if (this.shakeStrength <= 0.01) return;
    this.zoomPunch = Math.min(0.032, Math.max(this.zoomPunch, amount * this.shakeStrength));
  }

  isReduceFlashing(): boolean {
    return this.reduceFlashing;
  }

  setDamageBubbleMode(mode: DamageBubbleMode): void {
    this.damageBubbleMode = mode;
    if (mode === 'disable') {
      for (const slot of this.damagePool) {
        slot.active = false;
        for (let i = 0; i < slot.activeCount; i++) {
          slot.sprites[i].setVisible(false);
        }
        slot.activeCount = 0;
      }
      this.damageStacks.clear();
    }
  }

  getDamageBubbleMode(): DamageBubbleMode {
    return this.damageBubbleMode;
  }

  private acquireVolumetric(additive: boolean, texKey: string, depth: number): VolumetricSprite {
    const pool = additive ? this.additivePool : this.vaporPool;
    const cap = additive ? MAX_ADDITIVE_SPRITES : MAX_VAPOR_SPRITES;
    const len = pool.length;
    let slot: VolumetricSprite | undefined;
    if (len > 0) {
      const start = (additive ? this.additiveCursor : this.vaporCursor) % len;
      for (let i = 0; i < len; i++) {
        const idx = (start + i) % len;
        if (!pool[idx].active) {
          slot = pool[idx];
          if (additive) this.additiveCursor = (idx + 1) % len;
          else this.vaporCursor = (idx + 1) % len;
          break;
        }
      }
    }
    if (!slot) {
      if (len < cap) {
        const sprite = this.scene.add
          .image(-999, -999, texKey)
          .setVisible(false)
          .setDepth(depth)
          .setBlendMode(additive ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
        slot = {
          sprite,
          active: false,
          additive,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          gravity: 0,
          drag: 1,
          swayAmp: 0,
          swayFreq: 0,
          swayPhase: 0,
          startScale: 0.5,
          endScale: 0.5,
          startAlpha: 1,
          angle: 0,
          vAngle: 0,
          tint: 0xffffff,
          fireRamp: false,
          life: 0,
          maxLife: 0.5,
        };
        pool.push(slot);
      } else {
        let oldest = pool[0];
        for (let i = 1; i < len; i++) {
          if (pool[i].life < oldest.life) oldest = pool[i];
        }
        slot = oldest;
      }
    }
    if (slot.sprite.texture.key !== texKey) {
      slot.sprite.setTexture(texKey);
    }
    slot.sprite.setDepth(depth);
    slot.active = true;
    slot.sprite.setVisible(true);
    return slot;
  }

  public spawnAdditiveGlow(
    x: number,
    y: number,
    color: number,
    startScale: number,
    endScale: number,
    life: number,
    alpha = 0.72,
    texKey: string = VFX_TEX.SOFT_GLOW,
    depth = 36,
  ): void {
    const s = this.acquireVolumetric(true, texKey, depth);
    s.x = x;
    s.y = y;
    s.vx = 0;
    s.vy = 0;
    s.gravity = 0;
    s.drag = 1;
    s.swayAmp = 0;
    s.swayFreq = 0;
    s.swayPhase = 0;
    s.startScale = startScale;
    s.endScale = endScale;
    const effectiveAlpha = this.reduceFlashing ? alpha * 0.45 : alpha;
    s.startAlpha = effectiveAlpha;
    s.angle = Math.random() * 360;
    s.vAngle = 0;
    s.tint = color;
    s.fireRamp = false;
    s.life = life;
    s.maxLife = life;
    s.sprite.setPosition(x, y).setScale(startScale).setAlpha(effectiveAlpha).setTint(color).setAngle(s.angle);
  }

  public spawnFlameWisp(x: number, y: number, scale = 0.42, life = 0.45, vx = 0, vy = -46): void {
    const s = this.acquireVolumetric(true, VFX_TEX.FLAME_WISP, 36);
    s.x = x;
    s.y = y;
    s.vx = vx + (Math.random() - 0.5) * 26;
    s.vy = vy - Math.random() * 32;
    s.gravity = -45; // thermal upward buoyancy!
    s.drag = 0.96;
    s.swayAmp = 14 + Math.random() * 14;
    s.swayFreq = 9 + Math.random() * 6;
    s.swayPhase = Math.random() * Math.PI * 2;
    s.startScale = scale * (0.75 + Math.random() * 0.35);
    s.endScale = scale * 0.22;
    s.startAlpha = 0.92;
    s.angle = (Math.random() - 0.5) * 22;
    s.vAngle = (Math.random() - 0.5) * 40;
    s.tint = 0xfff8d6;
    s.fireRamp = true;
    s.life = life * (0.8 + Math.random() * 0.4);
    s.maxLife = s.life;
    s.sprite.setPosition(x, y).setScale(s.startScale).setAlpha(s.startAlpha).setTint(s.tint).setAngle(s.angle);
  }

  public spawnSmokePuff(x: number, y: number, startScale = 0.34, endScale = 0.92, life = 0.95, tint = 0x262120, alpha = 0.52): void {
    const s = this.acquireVolumetric(false, VFX_TEX.SMOKE_PUFF, 33);
    s.x = x;
    s.y = y;
    s.vx = (Math.random() - 0.5) * 24;
    s.vy = -22 - Math.random() * 24; // warm smoke drifts upward
    s.gravity = -14;
    s.drag = 0.97;
    s.swayAmp = 10 + Math.random() * 10;
    s.swayFreq = 3.2 + Math.random() * 2;
    s.swayPhase = Math.random() * Math.PI * 2;
    s.startScale = startScale;
    s.endScale = endScale;
    s.startAlpha = alpha;
    s.angle = Math.random() * 360;
    s.vAngle = (Math.random() - 0.5) * 35;
    s.tint = tint;
    s.fireRamp = false;
    s.life = life * (0.85 + Math.random() * 0.3);
    s.maxLife = s.life;
    s.sprite.setPosition(x, y).setScale(startScale).setAlpha(alpha).setTint(tint).setAngle(s.angle);
  }

  public spawnColdMist(x: number, y: number, startScale = 0.35, endScale = 1.05, life = 1.1, vx = 0, vy = 10, alpha = 0.36): void {
    // Sub-zero heavy vapor sinks downward and billows laterally across the road!
    const s = this.acquireVolumetric(false, VFX_TEX.SMOKE_PUFF, 21);
    s.x = x;
    s.y = y;
    s.vx = vx + (Math.random() - 0.5) * 28;
    s.vy = vy + Math.random() * 12;
    s.gravity = 16; // cold mist sinks!
    s.drag = 0.95;
    s.swayAmp = 8;
    s.swayFreq = 2.6;
    s.swayPhase = Math.random() * Math.PI * 2;
    s.startScale = startScale;
    s.endScale = endScale;
    s.startAlpha = alpha;
    s.angle = Math.random() * 360;
    s.vAngle = (Math.random() - 0.5) * 24;
    s.tint = 0xcbf6ff;
    s.fireRamp = false;
    s.life = life * (0.8 + Math.random() * 0.35);
    s.maxLife = s.life;
    s.sprite.setPosition(x, y).setScale(startScale).setAlpha(alpha).setTint(s.tint).setAngle(s.angle);
  }

  public spawnFrostFlake(x: number, y: number, vx: number, vy: number, scale = 0.34, life = 0.55): void {
    const s = this.acquireVolumetric(true, VFX_TEX.FROST_FLAKE, 36);
    s.x = x;
    s.y = y;
    s.vx = vx;
    s.vy = vy;
    s.gravity = 24;
    s.drag = 0.96;
    s.swayAmp = 12;
    s.swayFreq = 5;
    s.swayPhase = Math.random() * Math.PI * 2;
    s.startScale = scale;
    s.endScale = scale * 0.35;
    s.startAlpha = 0.9;
    s.angle = Math.random() * 360;
    s.vAngle = (Math.random() > 0.5 ? 1 : -1) * (140 + Math.random() * 120);
    s.tint = 0xdbf8ff;
    s.fireRamp = false;
    s.life = life;
    s.maxLife = life;
    s.sprite.setPosition(x, y).setScale(scale).setAlpha(0.9).setTint(s.tint).setAngle(s.angle);
  }

  public emitWorldAmbientFx(state: GameState, realDt: number): void {
    if (state.paused || state.status !== 'playing') return;

    // High-frequency projectile trails (scaled by graphics quality preset)
    this.trailTimer -= realDt;
    if (this.trailTimer <= 0) {
      this.trailTimer = 0.042 / Math.max(0.45, this.qualityMult);
      for (const p of state.projectiles) {
        if (p.kind === 'fireball') {
          const isBlast = p.variant === 'fireblast';
          const backX = p.x - Math.cos(p.angle) * (isBlast ? 10 : 6);
          const backY = p.y - Math.sin(p.angle) * (isBlast ? 10 : 6);
          this.spawnFlameWisp(backX, backY, isBlast ? 0.44 : 0.28, isBlast ? 0.34 : 0.24, -Math.cos(p.angle) * 28, -Math.sin(p.angle) * 28 - 18);
          if (Math.random() < (isBlast ? 0.85 : 0.45)) {
            this.spawnSmokePuff(backX, backY - 2, isBlast ? 0.24 : 0.16, isBlast ? 0.62 : 0.42, 0.55, 0x2b2523, isBlast ? 0.44 : 0.32);
          }
        } else if (p.kind === 'icicle') {
          const backX = p.x - Math.cos(p.angle) * 7;
          const backY = p.y - Math.sin(p.angle) * 7;
          this.spawnFrostFlake(backX, backY, -Math.cos(p.angle) * 18, -Math.sin(p.angle) * 18 + 8, 0.22, 0.32);
          if (Math.random() < 0.55) {
            this.spawnColdMist(backX, backY + 2, 0.14, 0.42, 0.52, -Math.cos(p.angle) * 10, 10, 0.28);
          }
        }
      }
      for (const m of state.pendingMeteors) {
        const t = Math.min(1, m.elapsed / m.duration);
        const curX = m.targetX - 210 + 210 * t;
        const curY = m.targetY - 410 + 410 * t;
        this.spawnFlameWisp(curX - 6, curY - 12, 0.68, 0.38, -28, -42);
        this.spawnSmokePuff(curX - 10, curY - 18, 0.36, 0.96, 0.72, 0x241e1c, 0.52);
        this.spawnAdditiveGlow(curX, curY, 0xff7b1f, 0.85, 0.2, 0.16, 0.62);
      }
    }

    // Medium-frequency ambient world FX (cracked-lava burn zones, ignited enemies, tower braziers)
    this.ambientTimer -= realDt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 0.11 / Math.max(0.45, this.qualityMult);

      // 1. Lava / Magma Burn Zones: flickering rising flame tongues + billowing dark smoke + additive heat glow!
      for (const bz of state.burnZones) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * bz.radius * 0.78;
        const fx = bz.x + Math.cos(a) * r;
        const fy = bz.y + Math.sin(a) * r * 0.52;
        this.spawnFlameWisp(fx, fy, 0.34 + Math.random() * 0.16, 0.42, 0, -40);
        if (Math.random() < 0.62) {
          this.spawnSmokePuff(fx, fy - 12, 0.26, 0.74, 0.88, 0x241e1d, 0.4);
        }
        if (Math.random() < 0.45) {
          this.spawnAdditiveGlow(bz.x, bz.y, 0xff5a1f, bz.radius / 34, bz.radius / 44, 0.28, 0.34);
        }
      }

      // 2. Ignited Burning, Chilled/Frozen & Shocked Enemies
      let burnCount = 0;
      let frostCount = 0;
      let shockCount = 0;
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        if (e.burnTimer > 0 && burnCount < 16 && Math.random() < 0.55) {
          burnCount += 1;
          const lift = e.flying ? 28 : 10;
          const ox = (Math.random() - 0.5) * e.radius * 1.1;
          this.spawnFlameWisp(e.x + ox, e.y - lift, 0.26 + Math.min(0.16, e.radius * 0.006), 0.34, 0, -34);
          if (Math.random() < 0.45) {
            this.spawnSmokePuff(e.x + ox, e.y - lift - 10, 0.18, 0.48, 0.62, 0x262120, 0.34);
          }
        }
        if ((e.freezeTimer > 0 || e.slowTimer > 0) && frostCount < 14 && Math.random() < (e.freezeTimer > 0 ? 0.52 : 0.26)) {
          frostCount += 1;
          const lift = e.flying ? 24 : 4;
          const ox = (Math.random() - 0.5) * e.radius * 1.2;
          this.spawnColdMist(e.x + ox, e.y - lift, 0.18, 0.56, 0.82, (Math.random() - 0.5) * 14, 14, e.freezeTimer > 0 ? 0.34 : 0.22);
        }
        if (e.shockTimer > 0 && shockCount < 14 && Math.random() < 0.58) {
          shockCount += 1;
          const lift = e.flying ? 26 : 10;
          const ox = (Math.random() - 0.5) * e.radius * 1.2;
          const oy = (Math.random() - 0.5) * e.radius * 0.8;
          this.spawnSparks(e.x + ox, e.y - lift + oy, Math.random() < 0.5 ? 0x7dd3fc : 0xffffff, 2);
          if (Math.random() < 0.38) {
            this.spawnAdditiveGlow(e.x + ox, e.y - lift + oy, 0xbae6fd, 0.16, 0.34, 0.1, 0.72, VFX_TEX.PLASMA_FLARE);
          }
        }
      }

      // 3. Hydra Tower crest braziers & Frost Tower cold-mist bases
      for (const t of state.towers) {
        if (t.type === 'hydra' && Math.random() < 0.38) {
          this.spawnFlameWisp(t.x + (Math.random() - 0.5) * 14, t.y - 44, 0.22, 0.32, 0, -28);
        } else if (t.type === 'ice' && Math.random() < 0.36) {
          this.spawnColdMist(t.x + (Math.random() - 0.5) * 20, t.y + 4, 0.22, 0.68, 0.95, (Math.random() - 0.5) * 18, 10, 0.26);
        }
      }
    }
  }

  addTrauma(amount: number): void {
    if (this.shakeStrength <= 0.01) return;
    this.trauma = Math.min(1, this.trauma + amount * this.shakeStrength);
  }

  triggerTowerPop(towerId: number): void {
    this.towerPopTimers.set(towerId, 0.24);
  }

  getTowerPopScale(towerId: number): number {
    const t = this.towerPopTimers.get(towerId);
    if (!t || t <= 0) return 1;
    const progress = 1 - t / 0.24;
    return 1 + Math.sin(progress * Math.PI) * 0.22;
  }

  private acquireLabel(): FloatingLabel {
    for (const item of this.labelPool) {
      if (!item.active) return item;
    }
    if (this.labelPool.length < MAX_POOLED_LABELS) {
      const txt = this.scene.add
        .text(
          0,
          0,
          '',
          uiTextStyle({
            fontSize: '15px',
            fontStyle: '700',
            color: '#ffffff',
            stroke: '#161310',
            strokeThickness: 3.5,
          }),
        )
        .setOrigin(0.5)
        .setDepth(45)
        .setVisible(false);
      const slot: FloatingLabel = { text: txt, vy: -34, life: 0, maxLife: 0.85, active: false };
      this.labelPool.push(slot);
      return slot;
    }
    let oldest = this.labelPool[0];
    for (const item of this.labelPool) {
      if (item.life < oldest.life) oldest = item;
    }
    return oldest;
  }

  private acquireDamageSlot(): DamageBadgeSlot {
    for (const slot of this.damagePool) {
      if (!slot.active) return slot;
    }
    if (this.damagePool.length < MAX_POOLED_DAMAGE_BADGES) {
      const sprites: Phaser.GameObjects.Image[] = [];
      const offsetsX: number[] = [];
      const offsetsY: number[] = [];
      for (let i = 0; i < MAX_GLYPHS_PER_BADGE; i++) {
        sprites.push(
          this.scene.add
            .image(0, 0, DAMAGE_GLYPH_ATLAS, 'ms_n_0')
            .setOrigin(0.5)
            .setDepth(46)
            .setVisible(false),
        );
        offsetsX.push(0);
        offsetsY.push(0);
      }
      const slot: DamageBadgeSlot = {
        sprites,
        offsetsX,
        offsetsY,
        activeCount: 0,
        x: 0,
        y: 0,
        vy: -38,
        life: 0,
        maxLife: 0.88,
        baseScale: 1 / RENDER_DPR,
        scaleMult: 1,
        isCrit: false,
        active: false,
      };
      this.damagePool.push(slot);
      return slot;
    }
    // Prefer recycling oldest non-crit before recycling a crit
    let oldest = this.damagePool[0];
    for (const slot of this.damagePool) {
      if (!slot.isCrit && (oldest.isCrit || slot.life < oldest.life)) {
        oldest = slot;
      } else if (slot.isCrit === oldest.isCrit && slot.life < oldest.life) {
        oldest = slot;
      }
    }
    return oldest;
  }

  /**
   * Lays out a damage number from the single pre-baked HiDPI glyph atlas with
   * ZERO Canvas2D drawing and ZERO GPU texture uploads per hit!
   */
  private layoutDamageSlotGlyphs(
    slot: DamageBadgeSlot,
    valueText: string,
    isMinimal: boolean,
    isCrit: boolean,
    isHero: boolean,
    depth: number,
  ): void {
    const len = Math.min(valueText.length, MAX_GLYPHS_PER_BADGE - 1);
    const prefix = isMinimal
      ? isCrit
        ? 'min_c'
        : isHero
          ? 'min_h'
          : 'min_o'
      : isCrit
        ? 'ms_c'
        : 'ms_n';

    // Shrink long 5-6+ digit values subtly so huge late-game crits stay compact
    const lenScale = isMinimal
      ? 1.0
      : len >= 6
        ? 0.82
        : len >= 5
          ? 0.9
          : len >= 4
            ? 0.96
            : 1.0;

    let totalW = 0;
    const advances: number[] = [];
    const frames: string[] = [];
    for (let i = 0; i < len; i++) {
      const ch = valueText[i];
      if (ch < '0' || ch > '9') continue;
      const frame = `${prefix}_${ch}`;
      frames.push(frame);
      const adv = getDamageGlyphMetric(frame).advance * lenScale;
      advances.push(adv);
      totalW += adv;
    }
    if (isMinimal && isCrit && frames.length < MAX_GLYPHS_PER_BADGE) {
      const frame = 'min_c_bang';
      frames.push(frame);
      const adv = getDamageGlyphMetric(frame).advance;
      advances.push(adv);
      totalW += adv;
    }

    let count = 0;
    const textCenterShift = !isMinimal && isCrit ? 6 : 0;

    // Optional MapleStory golden crit starburst on the left (draws slightly behind digits)
    if (!isMinimal && isCrit && count < MAX_GLYPHS_PER_BADGE) {
      const starSpr = slot.sprites[count];
      if (starSpr.frame.name !== 'ms_star') starSpr.setFrame('ms_star');
      slot.offsetsX[count] = textCenterShift - totalW * 0.5 - 5;
      slot.offsetsY[count] = -2;
      starSpr.setDepth(depth - 0.002).setAlpha(1).setVisible(true);
      count++;
    }

    let cursorX = textCenterShift - totalW * 0.5;
    for (let i = 0; i < frames.length && count < MAX_GLYPHS_PER_BADGE; i++) {
      const spr = slot.sprites[count];
      const frame = frames[i];
      if (spr.frame.name !== frame) spr.setFrame(frame);
      slot.offsetsX[count] = cursorX + advances[i] * 0.5;
      slot.offsetsY[count] = isMinimal ? 0 : i % 2 === 0 ? -1.4 : 1.4;
      spr.setDepth(depth).setAlpha(1).setVisible(true);
      cursorX += advances[i];
      count++;
    }

    // Hide any unused glyph sprites in this slot
    for (let i = count; i < slot.sprites.length; i++) {
      if (slot.sprites[i].visible) slot.sprites[i].setVisible(false);
    }
    slot.activeCount = count;
    slot.baseScale = (1 / RENDER_DPR) * lenScale;
  }

  spawnFloatingText(x: number, y: number, content: string, color: string, fontSize = 15, riseSpeed = 34): void {
    const slot = this.acquireLabel();
    slot.active = true;
    slot.vy = -riseSpeed;
    slot.life = 0.85;
    slot.maxLife = 0.85;
    slot.text
      .setPosition(Math.round(x), Math.round(y))
      .setText(content)
      .setColor(color)
      .setFontSize(fontSize)
      .setAlpha(1)
      .setVisible(true);
  }

  spawnDamageNumber(
    x: number,
    y: number,
    amount: number,
    _damageType: DamageType,
    _resisted: boolean,
    isCrit = false,
    stackIndex?: number,
    enemyId?: number,
    source: DamageSourceKey = 'spells',
  ): void {
    if (this.damageBubbleMode === 'disable') return;

    const isMinimal = this.damageBubbleMode === 'minimal';
    const isHero = source === 'hero';
    // Only Hero damage stacks high (up to 8 layers); all other damage caps cleanly at 3 layers so towers stay visible!
    const maxLayers = isHero ? MAX_HERO_DAMAGE_STACK_LAYERS : MAX_OTHER_DAMAGE_STACK_LAYERS;
    const rowStepY = isMinimal
      ? isHero
        ? MINIMAL_HERO_ROW_STEP_Y
        : MINIMAL_OTHER_ROW_STEP_Y
      : isHero
        ? HERO_STACK_ROW_STEP_Y
        : OTHER_STACK_ROW_STEP_Y;
    const stackWindow = isHero ? DAMAGE_STACK_WINDOW_SEC : 0.62;
    const riseSpeed = isHero ? DAMAGE_STACK_RISE_SPEED : 14;

    const laneTag = isHero ? 'h' : 'o';
    const stackKey =
      enemyId !== undefined ? `e:${enemyId}:${laneTag}` : `p:${Math.round(x / 46)}:${Math.round(y / 46)}:${laneTag}`;
    const now = this.fxTimeSec;
    let stack = this.damageStacks.get(stackKey);
    let row = 0;
    let spawnX = x;
    let spawnY = y - 6;

    if (stack && now - stack.lastHitTime <= stackWindow) {
      const dtSincePrev = Math.max(0, now - stack.lastHitTime);
      const prevCurrentY = stack.lastY - dtSincePrev * riseSpeed;
      if (stack.count < maxLayers) {
        row = stack.count;
        spawnX = stack.anchorX;
        spawnY = prevCurrentY - rowStepY;
        stack.count += 1;
        stack.lastY = spawnY;
        stack.lastHitTime = now;
      } else if (isHero) {
        // After 8 Hero stacked layers, open a neat neighboring column just like MapleStory boss stacks!
        const nextShift = stack.colShift === 0 ? 1 : stack.colShift === 1 ? -1 : 0;
        row = 0;
        spawnX = x + nextShift * (isMinimal ? 34 : 52);
        spawnY = y - 6;
        stack.anchorX = spawnX;
        stack.colShift = nextShift;
        stack.count = 1;
        stack.lastY = spawnY;
        stack.lastHitTime = now;
      } else {
        // Non-hero hits stay compact (max 3 layers): recycle cleanly back to row 0 with slight horizontal offset
        const nextShift = stack.colShift === 0 ? 1 : stack.colShift === 1 ? -1 : 0;
        row = 0;
        spawnX = x + nextShift * (isMinimal ? 12 : 16);
        spawnY = y - 6;
        stack.anchorX = spawnX;
        stack.colShift = nextShift;
        stack.count = 1;
        stack.lastY = spawnY;
        stack.lastHitTime = now;
      }
    } else {
      row = stackIndex !== undefined ? stackIndex % maxLayers : 0;
      spawnX = x;
      spawnY = y - 6 - row * rowStepY;
      stack = {
        anchorX: spawnX,
        lastY: spawnY,
        count: row + 1,
        colShift: 0,
        lastHitTime: now,
      };
      this.damageStacks.set(stackKey, stack);
    }

    const jitterX = row % 2 === 0 ? -2 : 2;
    const slot = this.acquireDamageSlot();
    slot.active = true;
    slot.isCrit = isCrit;
    slot.x = Math.round(spawnX + jitterX);
    slot.y = Math.round(spawnY);
    slot.vy = -riseSpeed;
    // Hero keeps longer MapleStory stack fade (~1.45-1.58s); non-hero fades crisply (~0.82-0.96s) so towers stay clear!
    slot.life = isMinimal
      ? isHero
        ? isCrit
          ? 1.15
          : 1.0
        : isCrit
          ? 0.85
          : 0.72
      : isHero
        ? isCrit
          ? 1.58
          : 1.45
        : isCrit
          ? 0.98
          : 0.84;
    slot.maxLife = slot.life;

    // Strictly monotonic z-depth within [46, 50) so newer higher layers ALWAYS overlap cleanly on top of older layers below!
    this.damageDepthSeq = (this.damageDepthSeq + 1) % 390;
    const depth = 46 + this.damageDepthSeq * 0.01;

    const scaleMult = isMinimal ? (isHero ? 0.95 : 0.8) : isHero ? 1.0 : 0.76;
    slot.scaleMult = scaleMult;
    this.layoutDamageSlotGlyphs(slot, `${amount}`, isMinimal, isCrit, isHero, depth);

    const peak = isCrit ? 1.28 : 1.15;
    const initSprScale = slot.baseScale * scaleMult * peak;
    const posScale = scaleMult * peak;
    for (let i = 0; i < slot.activeCount; i++) {
      slot.sprites[i]
        .setPosition(slot.x + slot.offsetsX[i] * posScale, slot.y + slot.offsetsY[i] * posScale)
        .setScale(initSprScale);
    }

    if (isCrit && (!isMinimal || isHero)) {
      this.spawnSparks(x, y, 0xff5ec4, isHero ? 6 : 3);
      this.spawnSparks(x, y, 0xffe46b, isHero ? 4 : 2);
    }
  }

  spawnTowerUpgrade(x: number, y: number, level: number, title: string, accentColor: number): void {
    const isMax = level >= 5;
    // Ascending radiant light pillar (like a level-up beam!)
    this.upgradeBeams.push({
      x,
      y: y + 8,
      width: isMax ? 68 : 52,
      height: isMax ? 148 : 116,
      color: isMax ? accentColor : 0xffe478,
      life: isMax ? 0.65 : 0.5,
      maxLife: isMax ? 0.65 : 0.5,
    });

    // Double expanding level-up shockwaves around the tower base
    this.shockwaves.push({
      x,
      y: y + 4,
      radius: 10,
      maxRadius: isMax ? 74 : 58,
      life: isMax ? 0.56 : 0.44,
      maxLife: isMax ? 0.56 : 0.44,
      color: 0xffe478,
      lineWidth: isMax ? 5 : 4,
    });
    this.shockwaves.push({
      x,
      y: y + 4,
      radius: 6,
      maxRadius: isMax ? 56 : 44,
      life: isMax ? 0.44 : 0.34,
      maxLife: isMax ? 0.44 : 0.34,
      color: accentColor,
      lineWidth: 3.5,
    });

    // Rising celebratory golden & accent star sparks
    const sparkCount = isMax ? 26 : 16;
    for (let i = 0; i < sparkCount; i++) {
      const a = (Math.PI * 2 * i) / sparkCount + (Math.random() - 0.5) * 0.25;
      const spd = 45 + Math.random() * (isMax ? 85 : 58);
      this.particles.push({
        x: x + Math.cos(a) * 14,
        y: y - 8 + Math.sin(a) * 8,
        vx: Math.cos(a) * spd,
        vy: -55 - Math.random() * (isMax ? 85 : 55),
        life: 0.42 + Math.random() * 0.32,
        maxLife: 0.74,
        size: (isMax ? 3.5 : 2.6) + Math.random() * 2.2,
        color: i % 2 === 0 ? 0xffe478 : accentColor,
        gravity: 95,
      });
    }

    this.spawnFloatingText(x, y - 54, title, isMax ? '#ffe46b' : '#fff3b0', isMax ? 18 : 16, 30);
    if (isMax) this.addTrauma(0.1);
  }

  spawnHeroAttackFx(
    heroId: HeroId,
    weaponSpec: HeroWeaponSpec | undefined,
    kind: HeroAttackKind,
    x: number,
    y: number,
    angle: number,
    facing: number,
    swingIndex: number,
    isShadow = false,
    isBlueStar = false,
  ): void {
    const dir: 1 | -1 = swingIndex % 2 === 0 ? 1 : -1;

    if (kind === 'throw') {
      // Ninja Throwing Star (or Gerald Javelin) crisp wrist-whip release arc + glint + speed streaks!
      const isNinja = heroId === 'ninja';
      const primaryCol = isShadow
        ? 0xa855f7
        : isNinja
          ? isBlueStar
            ? 0x38bdf8
            : 0xbae6fd
          : 0xffd24c;
      const coreCol = isShadow ? 0xf5d0fe : 0xffffff;
      this.heroWeaponArcs.push({
        x,
        y,
        radius: isNinja ? (isBlueStar ? 24 : 21) : 22,
        centerAngle: angle,
        span: isNinja ? 1.85 : 1.35,
        dir: (dir * (facing >= 0 ? 1 : -1)) as 1 | -1,
        thickness: isNinja ? 5.2 : 4.6,
        color: primaryCol,
        coreColor: coreCol,
        life: 0.16,
        maxLife: 0.16,
      });
      this.spawnAdditiveGlow(x, y, primaryCol, isBlueStar ? 0.56 : 0.44, 0.12, 0.13, 0.85, VFX_TEX.PLASMA_FLARE);

      // Forward wind-zip lines shooting off the throwing hand along the launch vector
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const perpX = -sin;
      const perpY = cos;
      for (let i = -1; i <= 1; i++) {
        const off = i * 5.5;
        this.slashStreaks.push({
          x: x + cos * 12 + perpX * off,
          y: y + sin * 12 + perpY * off,
          angle,
          length: i === 0 ? 28 : 18,
          color: primaryCol,
          life: 0.11,
          maxLife: 0.11,
        });
      }
      return;
    }

    if (kind === 'bow' || kind === 'rain') {
      // Lyra Bow / Twin Bow / Greatbow release wind-ring & slipstream chevrons!
      const isGreat = weaponSpec === 'greatbow';
      const isTwin = weaponSpec === 'twin_bow';
      const col = isGreat ? 0xfbbf24 : 0x34d399;
      const core = isGreat ? 0xfef08a : 0xd1fae5;
      const effAngle = kind === 'rain' ? -Math.PI * 0.5 + facing * 0.25 : angle;
      this.heroWeaponArcs.push({
        x,
        y,
        radius: isGreat ? 24 : 18,
        centerAngle: effAngle,
        span: isTwin ? 1.5 : 1.15,
        dir,
        thickness: isGreat ? 5.4 : 3.8,
        color: col,
        coreColor: core,
        life: 0.16,
        maxLife: 0.16,
      });
      this.spawnAdditiveGlow(x, y, col, isGreat ? 0.58 : 0.42, 0.14, 0.13, 0.78, VFX_TEX.PLASMA_FLARE);
      const cos = Math.cos(effAngle);
      const sin = Math.sin(effAngle);
      this.slashStreaks.push({
        x: x + cos * 14,
        y: y + sin * 14,
        angle: effAngle,
        length: isGreat ? 36 : 24,
        color: core,
        life: 0.12,
        maxLife: 0.12,
      });
      if (kind === 'rain') {
        for (let k = -1; k <= 1; k++) {
          const sa = -Math.PI * 0.5 + facing * 0.22 + k * 0.18;
          this.slashStreaks.push({
            x: x + Math.cos(sa) * 24,
            y: y + Math.sin(sa) * 24,
            angle: sa,
            length: 34,
            color: 0x6ee7b7,
            life: 0.2,
            maxLife: 0.2,
          });
        }
      }
      return;
    }

    // Melee Hero Weapon Swings (Ninja Base Daggers / Dual Katana, Gerald Sword / Greatsword / Polearm)
    if (heroId === 'ninja') {
      const isKatana = weaponSpec === 'dual_katana';
      const col = isShadow ? 0xa855f7 : isKatana ? (swingIndex % 2 === 0 ? 0x38bdf8 : 0xf43f5e) : 0x7dd3fc;
      const core = isShadow ? 0xf5d0fe : 0xf0f9ff;
      this.heroWeaponArcs.push({
        x,
        y,
        radius: isKatana ? 34 : 26,
        centerAngle: angle,
        span: isKatana ? 2.25 : 1.9,
        dir: (dir * (facing >= 0 ? 1 : -1)) as 1 | -1,
        thickness: isKatana ? 7.2 : 5.4,
        color: col,
        coreColor: core,
        life: 0.17,
        maxLife: 0.17,
      });
      if (isKatana) {
        // Second intersecting twin-blade arc slightly offset for unmistakable dual-katana flurry!
        this.heroWeaponArcs.push({
          x: x + Math.cos(angle) * 5,
          y: y + Math.sin(angle) * 4,
          radius: 27,
          centerAngle: angle + dir * 0.22,
          span: 1.75,
          dir: (-dir * (facing >= 0 ? 1 : -1)) as 1 | -1,
          thickness: 4.5,
          color: 0xe0f2fe,
          coreColor: 0xffffff,
          life: 0.14,
          maxLife: 0.14,
        });
      }
      return;
    }

    // Sir Gerald (Warrior): Heavy Greatsword Cleave / Polearm Sweep / Paladin Sword Slash
    if (weaponSpec === 'greatsword') {
      this.heroWeaponArcs.push({
        x,
        y,
        radius: 44,
        centerAngle: angle,
        span: 2.45,
        dir: (dir * (facing >= 0 ? 1 : -1)) as 1 | -1,
        thickness: 11.5,
        color: 0xf59e0b,
        coreColor: 0xfff7cc,
        life: 0.24,
        maxLife: 0.24,
      });
      this.spawnAdditiveGlow(x + Math.cos(angle) * 20, y + Math.sin(angle) * 14, 0xffd24c, 0.56, 0.18, 0.16, 0.72, VFX_TEX.PLASMA_FLARE);
      this.spawnSparks(x + Math.cos(angle) * 26, y + Math.sin(angle) * 16, 0xffe478, 6);
    } else if (weaponSpec === 'polearm') {
      this.heroWeaponArcs.push({
        x,
        y,
        radius: 50,
        centerAngle: angle,
        span: 2.65,
        dir: (dir * (facing >= 0 ? 1 : -1)) as 1 | -1,
        thickness: 9.5,
        color: 0x38bdf8,
        coreColor: 0xe0f2fe,
        life: 0.26,
        maxLife: 0.26,
      });
    } else {
      this.heroWeaponArcs.push({
        x,
        y,
        radius: 30,
        centerAngle: angle,
        span: 2.05,
        dir: (dir * (facing >= 0 ? 1 : -1)) as 1 | -1,
        thickness: 7.4,
        color: 0xffd24c,
        coreColor: 0xfffbe0,
        life: 0.2,
        maxLife: 0.2,
      });
    }
  }

  spawnShurikenImpact(x: number, y: number, angle: number, variant: 'knife' | 'blue_star' | 'shadow_star'): void {
    const col = variant === 'shadow_star' ? 0xc084fc : variant === 'blue_star' ? 0x38bdf8 : 0xe2e8f0;
    // Crisp razor X-slice glint right where the spinning throwing star cuts into the enemy!
    this.slashStreaks.push({
      x,
      y,
      angle: angle + 0.55,
      length: variant === 'blue_star' ? 24 : 18,
      color: col,
      life: 0.12,
      maxLife: 0.12,
    });
    this.slashStreaks.push({
      x,
      y,
      angle: angle - 0.55,
      length: variant === 'blue_star' ? 20 : 15,
      color: 0xffffff,
      life: 0.1,
      maxLife: 0.1,
    });
    this.spawnSparks(x, y, col, variant === 'blue_star' ? 5 : 3);
  }

  spawnSavageSlash(x: number, y: number, hitIndex: number, isShadow = false): void {
    const baseAngle = hitIndex % 2 === 0 ? -0.68 : 0.68;
    const jitter = (Math.random() - 0.5) * 0.28;
    const col = isShadow
      ? hitIndex % 2 === 0
        ? 0xc084fc
        : 0x7c3aed
      : hitIndex % 2 === 0
        ? 0xffe066
        : 0xff6b9e;
    this.slashStreaks.push({
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 10,
      angle: baseAngle + jitter,
      length: (isShadow ? 30 : 36) + (hitIndex % 2) * 8,
      color: col,
      life: 0.16,
      maxLife: 0.16,
    });
    this.spawnSparks(x, y, col, isShadow ? 3 : 4);
  }

  spawnSwordStorm(x: number, y: number, radius: number, charges: number): void {
    // Dramatic spinning golden-crimson blade tornado (feels super powerful and awaited!)
    const rings = 3 + Math.min(2, Math.floor(charges / 2));
    for (let i = 0; i < rings; i++) {
      this.shockwaves.push({
        x,
        y: y - i * 8,
        radius: 14 + i * 8,
        maxRadius: radius * (0.75 + i * 0.12),
        life: 0.44 + i * 0.06,
        maxLife: 0.44 + i * 0.06,
        color: i % 2 === 0 ? 0xff9f1c : 0xffe46b,
        lineWidth: 6.5 - i * 0.8,
      });
    }
    // Swirling diagonal blade cyclone streaks around Sir Gerald!
    for (let s = 0; s < 10; s++) {
      const a = (Math.PI * 2 * s) / 10;
      this.slashStreaks.push({
        x: x + Math.cos(a) * (radius * 0.45),
        y: y - 14 + Math.sin(a) * (radius * 0.3),
        angle: a + Math.PI * 0.5,
        length: 44 + charges * 4,
        color: s % 2 === 0 ? 0xffe46b : 0xff5a1f,
        life: 0.34,
        maxLife: 0.34,
      });
    }
    // Spiraling upward tornado sparks
    for (let i = 0; i < 34; i++) {
      const a = (Math.PI * 2 * i) / 34;
      const spd = 120 + Math.random() * 140;
      this.particles.push({
        x: x + Math.cos(a) * 18,
        y: y - 8 + Math.sin(a) * 10,
        vx: Math.cos(a + 0.8) * spd,
        vy: Math.sin(a + 0.8) * spd * 0.55 - 80 - Math.random() * 70,
        life: 0.38 + Math.random() * 0.25,
        maxLife: 0.63,
        size: 3.2 + Math.random() * 3.0,
        color: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xffe46b : 0xff6b24,
        gravity: 90,
      });
    }
    const label = charges >= 4 ? `MAX SWORD STORM! (${charges}⚡)` : 'SWORD STORM!';
    this.spawnFloatingText(x, y - 54, label, '#ffe46b', 18, 36);
    this.addTrauma(0.24 + charges * 0.03);
  }

  spawnEarthshatter(x: number, y: number, angle: number, length: number, width: number): void {
    // Heavy Polearm Earthshatter seismic fissure ripping across the row!
    this.lineBeams.push({
      fromX: x,
      fromY: y,
      angle,
      length,
      width,
      kind: 'earthshatter',
      life: 0.56,
      maxLife: 0.56,
    });
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let step = 1; step <= 5; step++) {
      const d = (length * step) / 5;
      const px = x + cos * d;
      const py = y + sin * d;
      this.shockwaves.push({
        x: px,
        y: py,
        radius: 6,
        maxRadius: 34 + step * 4,
        life: 0.34 + step * 0.04,
        maxLife: 0.34 + step * 0.04,
        color: step % 2 === 0 ? 0xffae34 : 0xd97706,
        lineWidth: 4.5,
      });
      this.spawnSparks(px, py, step % 2 === 0 ? 0xf59e0b : 0xa8a29e, 7);
    }
    this.spawnFloatingText(x, y - 52, 'EARTHSHATTER!', '#ffba42', 18, 36);
    this.addTrauma(0.28);
  }

  spawnWarriorRally(x: number, y: number, bonusPct: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 14,
      maxRadius: 170,
      life: 0.6,
      maxLife: 0.6,
      color: 0xef4444,
      lineWidth: 6,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: 120,
      life: 0.45,
      maxLife: 0.45,
      color: 0xffd24c,
      lineWidth: 3.5,
    });
    this.spawnSparks(x, y - 14, 0xf87171, 20);
    this.spawnFloatingText(x, y - 62, `WARLORD RALLY +${bonusPct}% DMG!`, '#fca5a5', 17, 34);
    this.addTrauma(0.14);
  }

  spawnNinjaSpear(fromX: number, fromY: number, angle: number, length: number, isShadow = false): void {
    this.lineBeams.push({
      fromX,
      fromY,
      angle,
      length,
      width: isShadow ? 26 : 36,
      kind: isShadow ? 'shadow_spear' : 'spear',
      life: 0.4,
      maxLife: 0.4,
    });
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const col = isShadow ? 0xa855f7 : 0x38bdf8;
    for (let step = 1; step <= 4; step++) {
      const px = fromX + cos * ((length * step) / 4);
      const py = fromY + sin * ((length * step) / 4);
      this.spawnSparks(px, py, col, isShadow ? 4 : 7);
    }
    if (!isShadow) {
      this.spawnFloatingText(fromX, fromY - 40, 'PIERCING SPEAR!', '#7dd3fc', 16, 30);
      this.addTrauma(0.14);
    }
  }

  spawnNinjaExplosion(x: number, y: number, radius: number, isShadow = false): void {
    this.spawnAdditiveGlow(x, y - 6, isShadow ? 0xa855f7 : 0xff7b29, radius / 22, radius / 14, 0.34, 0.72);
    this.spawnAdditiveGlow(x, y - 6, 0xffffff, 0.7, 0.12, 0.12, 0.85, VFX_TEX.PLASMA_FLARE);
    const flames = isShadow ? 4 : 9;
    for (let i = 0; i < flames; i++) {
      const a = (Math.PI * 2 * i) / flames + Math.random() * 0.3;
      const dist = Math.random() * radius * 0.48;
      if (!isShadow) {
        this.spawnFlameWisp(x + Math.cos(a) * dist, y + Math.sin(a) * dist * 0.6, 0.48, 0.48, Math.cos(a) * 45, -55);
      }
      this.spawnSmokePuff(x + Math.cos(a) * dist, y + Math.sin(a) * dist * 0.6 - 6, 0.3, 0.85, 0.78, isShadow ? 0x2e1065 : 0x241e1d, 0.44);
    }
    this.shockwaves.push({
      x,
      y,
      radius: 12,
      maxRadius: radius,
      life: 0.44,
      maxLife: 0.44,
      color: isShadow ? 0xa855f7 : 0xf43f5e,
      lineWidth: isShadow ? 5 : 7,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: radius * 0.72,
      life: 0.34,
      maxLife: 0.34,
      color: isShadow ? 0xe9d5ff : 0xffe46b,
      lineWidth: 4,
    });
    this.spawnSparks(x, y, isShadow ? 0xc084fc : 0xff6b24, isShadow ? 14 : 26);
    if (!isShadow) {
      this.spawnFloatingText(x, y - 50, 'SHADOW EXPLOSION!', '#fda4af', 17, 32);
      this.addTrauma(0.22);
    }
  }

  spawnPolearmSweep(x: number, y: number, facing: number, radius: number): void {
    this.polearmArcs.push({
      x,
      y: y - 10,
      facing,
      radius,
      life: 0.24,
      maxLife: 0.24,
    });
    this.spawnSparks(x + facing * 28, y - 8, 0x7dd3fc, 10);
  }

  private buildFractalBolt(a: Vec2, b: Vec2, depth: number, roughness: number): Vec2[] {
    let pts: Vec2[] = [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
    let disp = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y) * roughness);
    for (let d = 0; d < depth; d++) {
      const next: Vec2[] = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const offset = (Math.random() - 0.5) * disp;
        next.push({
          x: (p0.x + p1.x) * 0.5 + nx * offset,
          y: (p0.y + p1.y) * 0.5 + ny * offset,
        });
        next.push(p1);
      }
      pts = next;
      disp *= 0.54;
    }
    return pts;
  }

  private buildLightningBranches(boltPts: Vec2[], count: number, maxLen: number): Vec2[][] {
    const out: Vec2[][] = [];
    if (boltPts.length < 4) return out;
    const baseAngle = Math.atan2(
      boltPts[boltPts.length - 1].y - boltPts[0].y,
      boltPts[boltPts.length - 1].x - boltPts[0].x,
    );
    for (let i = 0; i < count; i++) {
      const idx = Math.max(1, Math.min(boltPts.length - 2, Math.floor(((i + 0.5) / count) * (boltPts.length - 2)) + 1));
      const root = boltPts[idx];
      const side = i % 2 === 0 ? 1 : -1;
      const ang = baseAngle + side * (0.42 + Math.random() * 0.65);
      const len = maxLen * (0.52 + Math.random() * 0.58);
      const tip = {
        x: root.x + Math.cos(ang) * len,
        y: root.y + Math.sin(ang) * len,
      };
      const branch = this.buildFractalBolt(root, tip, 2, 0.28);
      out.push(branch);
      // Secondary micro-fork splitting off the primary leader tendril
      if (maxLen >= 34 && branch.length >= 3 && Math.random() < 0.65) {
        const forkRoot = branch[Math.floor(branch.length / 2)];
        const forkAng = ang + side * (0.35 + Math.random() * 0.45);
        const forkLen = len * 0.48;
        out.push(
          this.buildFractalBolt(
            forkRoot,
            { x: forkRoot.x + Math.cos(forkAng) * forkLen, y: forkRoot.y + Math.sin(forkAng) * forkLen },
            1,
            0.3,
          ),
        );
      }
    }
    return out;
  }

  private pushIonizedScorch(x: number, y: number, radius: number, life = 2.2): void {
    if (this.ionizedScorches.length >= 24) {
      this.ionizedScorches.shift();
    }
    this.ionizedScorches.push({
      x,
      y,
      radius,
      life,
      maxLife: life,
      seed: Math.random() * Math.PI * 2,
    });
  }

  private pushThundercloud(x: number, y: number, radius: number, life: number): void {
    if (this.thunderclouds.length >= 8) {
      this.thunderclouds.shift();
    }
    this.thunderclouds.push({
      x,
      y,
      radius,
      life,
      maxLife: life,
      seed: Math.random() * Math.PI * 2,
    });
    // Internal sheet-lightning additive cloud flash
    this.spawnAdditiveGlow(x, y, 0x93c5fd, radius / 48, radius / 30, life * 0.42, 0.64);
    this.spawnAdditiveGlow(x + (Math.random() - 0.5) * radius * 0.4, y, 0xe0f2fe, 0.48, 1.05, 0.2, 0.78, VFX_TEX.PLASMA_FLARE);
  }

  spawnChainLightning(points: Vec2[], level: number): void {
    if (points.length < 2) return;
    const isLv4 = level >= 4;
    const anchors: [Vec2, Vec2][] = [];
    const segments: Vec2[][] = [];
    const branches: Vec2[][] = [];

    // Spire discharge corona at the Mage tower origin
    const origin = points[0];
    this.spawnAdditiveGlow(origin.x, origin.y, isLv4 ? 0x7dd3fc : 0xc084fc, 0.36, 0.72, 0.16, 0.72, VFX_TEX.PLASMA_FLARE);

    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      anchors.push([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
      const sub = this.buildFractalBolt(a, b, isLv4 ? 4 : 3, isLv4 ? 0.25 : 0.2);
      segments.push(sub);

      // Forked stepped-leader lightning tendrils shooting off the bolt!
      const hopBranches = this.buildLightningBranches(sub, isLv4 ? 3 : 2, isLv4 ? 46 : 26);
      branches.push(...hopBranches);

      // Additive plasma impact flare, high-energy sparks & ionized ground scorch on every chained target!
      this.spawnAdditiveGlow(b.x, b.y - 4, isLv4 ? 0xe0f2fe : 0xf5d0fe, isLv4 ? 0.56 : 0.36, isLv4 ? 1.24 : 0.78, 0.18, 0.88, VFX_TEX.PLASMA_FLARE);
      this.spawnAdditiveGlow(b.x, b.y - 2, isLv4 ? 0x60a5fa : 0xa855f7, isLv4 ? 0.65 : 0.44, isLv4 ? 1.38 : 0.9, 0.26, 0.62);
      this.pushIonizedScorch(b.x, b.y + 5, isLv4 ? 26 : 17, isLv4 ? 2.4 : 1.7);
      this.spawnSparks(b.x, b.y, isLv4 ? 0x7dd3fc : 0xc084fc, isLv4 ? 11 : 7);
      this.spawnSparks(b.x, b.y, 0xffffff, isLv4 ? 6 : 3);
      if (isLv4) {
        this.shockwaves.push({
          x: b.x,
          y: b.y + 4,
          radius: 6,
          maxRadius: i === 0 ? 48 : 30,
          life: 0.28,
          maxLife: 0.28,
          color: 0x7dd3fc,
          lineWidth: i === 0 ? 4.5 : 3,
        });
      }
    }

    // Level 4 Storm Archmage: Gathering thundercloud + dramatic fractal SKY THUNDERBOLT slamming into primary target!
    let skyAnchor: [Vec2, Vec2] | undefined;
    let skyStrike: Vec2[] | undefined;
    let skyBranches: Vec2[][] | undefined;
    if (isLv4 && points.length >= 2) {
      const target = points[1];
      const topY = Math.max(22, target.y - 265);
      const fromPt = { x: target.x + (Math.random() - 0.5) * 26, y: topY };
      const toPt = { x: target.x, y: target.y };
      skyAnchor = [fromPt, toPt];
      skyStrike = this.buildFractalBolt(fromPt, toPt, 4, 0.22);
      skyBranches = this.buildLightningBranches(skyStrike, 4, 58);
      this.pushThundercloud(fromPt.x, fromPt.y, 64, 0.68);
      this.spawnAdditiveGlow(target.x, target.y, 0xffffff, 0.72, 1.55, 0.22, 0.95, VFX_TEX.PLASMA_FLARE);
    }

    this.lightningBolts.push({
      anchors,
      segments,
      branches,
      skyAnchor,
      skyStrike,
      skyBranches,
      rejitterTimer: 0.048,
      life: isLv4 ? 0.38 : 0.3,
      maxLife: isLv4 ? 0.38 : 0.3,
      level,
    });
  }

  spawnStunEffect(x: number, y: number): void {
    this.spawnFloatingText(x, y - 34, '⚡ STUN!', '#ffe46b', 14, 30);
    this.shockwaves.push({
      x,
      y: y - 10,
      radius: 5,
      maxRadius: 28,
      life: 0.24,
      maxLife: 0.24,
      color: 0xffe46b,
      lineWidth: 3.2,
    });
    this.spawnSparks(x, y - 10, 0xffe46b, 10);
    this.spawnSparks(x, y - 10, 0x7dd3fc, 8);
  }

  spawnFreezeEffect(x: number, y: number): void {
    // Crisp additive snap-freeze flash + crystal needles + sinking cold vapor + local ground rime
    this.spawnAdditiveGlow(x, y - 6, 0xe0fbff, 0.45, 0.95, 0.18, 0.82, VFX_TEX.PLASMA_FLARE);
    this.spawnAdditiveGlow(x, y - 4, 0x38bdf8, 0.52, 0.98, 0.26, 0.55);
    this.spawnSparks(x, y - 8, 0xb8f5ff, 8);
    for (let i = 0; i < 4; i++) {
      const a = (Math.PI * 2 * i) / 4 + Math.random() * 0.4;
      this.spawnFrostFlake(x, y - 8, Math.cos(a) * 56, Math.sin(a) * 42 - 14, 0.28, 0.46);
    }
    this.spawnColdMist(x - 6, y, 0.24, 0.72, 0.92, -16, 12, 0.34);
    this.spawnColdMist(x + 6, y, 0.24, 0.72, 0.92, 16, 12, 0.34);
    this.pushFrostRime(x, y + 6, 28, 1.9, 6);
  }

  private pushFrostRime(x: number, y: number, radius: number, life: number, branches: number): void {
    if (this.frostRimes.length >= 18) {
      this.frostRimes.shift();
    }
    this.frostRimes.push({
      x,
      y,
      radius,
      life,
      maxLife: life,
      seed: Math.random() * Math.PI * 2,
      branches,
    });
  }

  spawnIceShatter(x: number, y: number, radius: number, shattered: boolean): void {
    // Tumbling faceted ice shards + crisp additive flash + sinking cold mist when a frozen foe shatters or thaws!
    if (shattered) {
      this.spawnAdditiveGlow(x, y - 8, 0xe0fbff, 0.55, 1.32, 0.18, 0.9, VFX_TEX.PLASMA_FLARE);
      this.spawnAdditiveGlow(x, y - 6, 0x38bdf8, 0.62, 1.45, 0.28, 0.62);
      this.shockwaves.push({
        x,
        y: y - 4,
        radius: 6,
        maxRadius: Math.max(30, radius * 2.1),
        life: 0.22,
        maxLife: 0.22,
        color: 0xb8f5ff,
        lineWidth: 2.8,
      });
    } else {
      this.spawnAdditiveGlow(x, y - 6, 0x7dd3fc, 0.38, 0.78, 0.2, 0.42);
    }

    const shardCount = shattered ? 14 : 6;
    const baseSpread = Math.max(12, radius);
    for (let i = 0; i < shardCount; i++) {
      if (this.iceShards.length >= 120) this.iceShards.shift();
      const angle = (Math.PI * 2 * i) / shardCount + (Math.random() - 0.5) * 0.4;
      const spd = shattered ? 62 + Math.random() * 115 : 26 + Math.random() * 48;
      this.iceShards.push({
        x: x + (Math.random() - 0.5) * baseSpread * 0.7,
        y: y - 6 - Math.random() * baseSpread * 0.85,
        groundY: y + 4 + (Math.random() - 0.5) * 14,
        vx: Math.cos(angle) * spd,
        vy: shattered ? -(85 + Math.random() * 115) : -(32 + Math.random() * 52),
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 10),
        size: shattered ? 3.8 + Math.random() * 4.4 : 2.8 + Math.random() * 2.8,
        life: shattered ? 0.75 + Math.random() * 0.42 : 0.52 + Math.random() * 0.28,
        maxLife: 1.15,
        bright: i % 2 === 0,
      });
    }

    const flakeCount = shattered ? 5 : 2;
    for (let i = 0; i < flakeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = shattered ? 48 + Math.random() * 68 : 22 + Math.random() * 30;
      this.spawnFrostFlake(x, y - 8, Math.cos(a) * spd, Math.sin(a) * spd - 24, shattered ? 0.34 : 0.24, 0.55);
    }

    const mistCount = shattered ? 3 : 2;
    for (let i = 0; i < mistCount; i++) {
      const ox = (Math.random() - 0.5) * baseSpread;
      this.spawnColdMist(x + ox, y - 2, 0.26, shattered ? 0.92 : 0.68, 0.95, ox * 1.4, 14, shattered ? 0.38 : 0.28);
    }
  }

  spawnDragonBreath(fromX: number, fromY: number, toX: number, toY: number, radius: number, isVoid: boolean): void {
    this.dragonBreaths.push({
      fromX,
      fromY,
      toX,
      toY,
      radius,
      isVoid,
      life: 0.42,
      maxLife: 0.42,
    });
    const outerCol = isVoid ? 0xa855f7 : 0xff5a1f;
    const coreCol = isVoid ? 0xf5d0fe : 0xffe066;
    this.spawnAdditiveGlow(toX, toY, outerCol, radius / 26, radius / 16, 0.36, 0.68);
    if (!isVoid) {
      for (let i = 0; i < 6; i++) {
        const a = Math.random() * Math.PI * 2;
        const d = Math.random() * radius * 0.55;
        this.spawnFlameWisp(toX + Math.cos(a) * d, toY + Math.sin(a) * d * 0.6, 0.42, 0.44, Math.cos(a) * 35, -45);
      }
      this.spawnSmokePuff(toX, toY - 10, 0.32, 0.92, 0.85, 0x241e1d, 0.45);
    }
    this.shockwaves.push({
      x: toX,
      y: toY,
      radius: 8,
      maxRadius: radius,
      life: 0.36,
      maxLife: 0.36,
      color: outerCol,
      lineWidth: 4.5,
    });
    this.spawnSparks(toX, toY, outerCol, 12);
    this.spawnSparks(toX, toY, coreCol, 8);
  }

  spawnEnemyRangedBolt(fromX: number, fromY: number, toX: number, toY: number, color: number): void {
    this.enemyBolts.push({
      fromX,
      fromY,
      toX,
      toY,
      color,
      life: 0.2,
      maxLife: 0.2,
    });
    this.spawnSparks(toX, toY, color, 5);
  }

  spawnWindblast(
    fromX: number,
    fromY: number,
    angle: number,
    range: number,
    pushedTargets: { fromX: number; fromY: number; toX: number; toY: number }[],
  ): void {
    this.windblasts.push({
      fromX,
      fromY,
      angle,
      range,
      pushedTargets,
      life: 0.52,
      maxLife: 0.52,
    });
    // Swirling emerald-cyan-white windburst particles roaring down the gale cone
    for (let i = 0; i < 24; i++) {
      const spread = (Math.random() - 0.5) * 1.15;
      const a = angle + spread;
      const spd = 190 + Math.random() * 210;
      this.particles.push({
        x: fromX + Math.cos(a) * (16 + Math.random() * 22),
        y: fromY + Math.sin(a) * (16 + Math.random() * 22),
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.26 + Math.random() * 0.24,
        maxLife: 0.5,
        size: 2.6 + Math.random() * 3.0,
        color: i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0x6ee7b7 : 0x7dd3fc,
        gravity: 0,
      });
    }
    // Wind push rings & dust puffs at each knocked-back target's new landing spot
    for (const pt of pushedTargets) {
      this.shockwaves.push({
        x: pt.toX,
        y: pt.toY,
        radius: 6,
        maxRadius: 34,
        life: 0.32,
        maxLife: 0.32,
        color: 0xa7f3d0,
        lineWidth: 3.4,
      });
      this.spawnSparks(pt.toX, pt.toY - 6, 0xd1fae5, 6);
    }
    this.spawnFloatingText(fromX, fromY - 38, 'WINDBLAST!', '#a7f3d0', 16, 32);
    this.addTrauma(0.08);
  }

  spawnMageTempest(fromX: number, fromY: number, strikes: Vec2[]): void {
    // Dramatic Sky Tempest: gathering thundercloud vortex overhead + forked fractal sky bolts crashing down!
    if (strikes.length > 0) {
      let cx = 0;
      let cy = 0;
      for (const s of strikes) {
        cx += s.x;
        cy += s.y;
      }
      cx /= strikes.length;
      cy /= strikes.length;
      this.pushThundercloud(cx, Math.max(28, cy - 255), 118, 0.98);
    }

    // Tower channel flare
    this.spawnAdditiveGlow(fromX, fromY, 0x7dd3fc, 0.58, 1.32, 0.26, 0.86, VFX_TEX.PLASMA_FLARE);

    for (const pt of strikes) {
      const topY = Math.max(22, pt.y - 280);
      const cloudPt = { x: pt.x + (Math.random() - 0.5) * 38, y: topY };
      const skyStrike = this.buildFractalBolt(cloudPt, pt, 4, 0.24);
      const skyBranches = this.buildLightningBranches(skyStrike, 4, 68);
      const conduit = this.buildFractalBolt({ x: fromX, y: fromY }, pt, 3, 0.19);
      const conduitBranches = this.buildLightningBranches(conduit, 2, 34);

      this.lightningBolts.push({
        anchors: [[{ x: fromX, y: fromY }, { x: pt.x, y: pt.y }]],
        segments: [conduit],
        branches: conduitBranches,
        skyAnchor: [cloudPt, { x: pt.x, y: pt.y }],
        skyStrike,
        skyBranches,
        rejitterTimer: 0.045,
        life: 0.48,
        maxLife: 0.48,
        level: 5,
      });

      this.pushIonizedScorch(pt.x, pt.y + 6, 34, 2.8);
      this.spawnAdditiveGlow(pt.x, pt.y - 4, 0xffffff, 0.78, 1.72, 0.24, 0.96, VFX_TEX.PLASMA_FLARE);
      this.spawnAdditiveGlow(pt.x, pt.y, 0x60a5fa, 0.9, 1.9, 0.36, 0.72);
      this.shockwaves.push({
        x: pt.x,
        y: pt.y + 4,
        radius: 6,
        maxRadius: 52,
        life: 0.36,
        maxLife: 0.36,
        color: 0x7dd3fc,
        lineWidth: 4.8,
      });
      this.spawnSparks(pt.x, pt.y, 0x93c5fd, 12);
      this.spawnSparks(pt.x, pt.y, 0xffffff, 7);
    }
    this.spawnFloatingText(fromX, fromY - 24, 'SKY TEMPEST!', '#bae6fd', 16, 30);
    this.addTrauma(0.18);
  }

  spawnInfernoNova(x: number, y: number, radius: number): void {
    // Expanding volcanic dragonfire ring with additive flash, swirling blackbody flame tongues & smoke!
    this.spawnAdditiveGlow(x, y - 6, 0xff6b1a, radius / 30, radius / 14, 0.46, 0.72);
    this.spawnAdditiveGlow(x, y - 6, 0xfff3b0, 0.9, 0.15, 0.14, 0.9, VFX_TEX.PLASMA_FLARE);
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + Math.random() * 0.25;
      const spd = 75 + Math.random() * 75;
      this.spawnFlameWisp(x + Math.cos(a) * 18, y + Math.sin(a) * 12, 0.52, 0.52, Math.cos(a) * spd, Math.sin(a) * spd * 0.65 - 35);
      if (i % 2 === 0) {
        this.spawnSmokePuff(x + Math.cos(a) * 24, y + Math.sin(a) * 16 - 6, 0.32, 0.95, 0.9, 0x26201e, 0.42);
      }
    }
    this.shockwaves.push({
      x,
      y: y + 2,
      radius: 14,
      maxRadius: radius,
      life: 0.52,
      maxLife: 0.52,
      color: 0xff4500,
      lineWidth: 8,
    });
    this.shockwaves.push({
      x,
      y: y + 2,
      radius: 8,
      maxRadius: radius * 0.82,
      life: 0.42,
      maxLife: 0.42,
      color: 0xffd166,
      lineWidth: 4.5,
    });
    const embers = 28;
    for (let i = 0; i < embers; i++) {
      const a = (Math.PI * 2 * i) / embers + (Math.random() - 0.5) * 0.2;
      const spd = 110 + Math.random() * 140;
      this.particles.push({
        x: x + Math.cos(a) * 14,
        y: y - 10 + Math.sin(a) * 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.72 - 20,
        life: 0.35 + Math.random() * 0.28,
        maxLife: 0.63,
        size: 3.4 + Math.random() * 3.2,
        color: i % 3 === 0 ? 0xfff08a : i % 3 === 1 ? 0xff6b24 : 0xe63946,
        gravity: 75,
      });
    }
    this.spawnFloatingText(x, y - 48, 'INFERNO NOVA!', '#ffb703', 16, 30);
    this.addTrauma(0.12);
  }

  spawnArtilleryBarrage(fromX: number, fromY: number, targets: Vec2[]): void {
    // Muzzle blast + fiery target markers for the 3-shell Molten Barrage salvo!
    this.shockwaves.push({
      x: fromX,
      y: fromY,
      radius: 6,
      maxRadius: 42,
      life: 0.28,
      maxLife: 0.28,
      color: 0xff9f1c,
      lineWidth: 4.5,
    });
    this.spawnSparks(fromX, fromY, 0xffe066, 12);
    for (const t of targets) {
      this.shockwaves.push({
        x: t.x,
        y: t.y,
        radius: 6,
        maxRadius: 32,
        life: 0.38,
        maxLife: 0.38,
        color: 0xff5a1f,
        lineWidth: 2.5,
      });
    }
    this.spawnFloatingText(fromX, fromY - 26, 'MOLTEN BARRAGE!', '#ffae42', 16, 30);
    this.addTrauma(0.1);
  }

  spawnBarracksWarhorn(x: number, y: number, radius: number, healedPositions: Vec2[]): void {
    // Golden Warhorn Rally shockwave + healing/fury sparkles on every squad infantryman!
    this.shockwaves.push({
      x,
      y,
      radius: 12,
      maxRadius: radius,
      life: 0.48,
      maxLife: 0.48,
      color: 0xffd24c,
      lineWidth: 5.5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: radius * 0.72,
      life: 0.36,
      maxLife: 0.36,
      color: 0x60a5fa,
      lineWidth: 3.5,
    });
    for (const pos of healedPositions) {
      this.spawnSparks(pos.x, pos.y - 10, 0x4ade80, 6);
      this.spawnSparks(pos.x, pos.y - 10, 0xffe478, 6);
    }
    this.spawnFloatingText(x, y - 34, 'WARHORN RALLY!', '#ffe478', 16, 30);
  }

  spawnGoldPopup(x: number, y: number, amount: number): void {
    this.spawnFloatingText(x, y - 10, `+${amount}g`, '#ffd84d', 15, 38);
  }

  spawnExplosion(x: number, y: number, radius: number, isMeteor: boolean, isFireblast = false): void {
    const isBigFire = isFireblast && radius >= 85;
    // 1. Multi-stage white-hot additive core flash + warm volumetric bloom!
    const bloomScale = Math.max(0.8, radius / 26);
    this.spawnAdditiveGlow(x, y - 6, 0xfff8d6, bloomScale * 0.55, bloomScale * 0.18, 0.11, 0.92, VFX_TEX.PLASMA_FLARE);
    this.spawnAdditiveGlow(x, y - 4, isMeteor || isFireblast ? 0xff5a1f : 0xff922b, bloomScale * 0.75, bloomScale * 1.45, isMeteor ? 0.5 : 0.34, isMeteor || isBigFire ? 0.78 : 0.58);

    // 2. Rising blackbody flame tongues curling upward with thermal buoyancy
    const wispCount = isMeteor ? 12 : isBigFire ? 9 : isFireblast ? 4 : 7;
    for (let i = 0; i < wispCount; i++) {
      const a = (Math.PI * 2 * i) / wispCount + (Math.random() - 0.5) * 0.45;
      const dist = Math.random() * radius * 0.42;
      const spd = (isMeteor ? 72 : isBigFire ? 56 : 36) + Math.random() * 44;
      this.spawnFlameWisp(
        x + Math.cos(a) * dist,
        y + Math.sin(a) * dist * 0.55,
        isMeteor ? 0.62 : isBigFire ? 0.5 : isFireblast ? 0.32 : 0.42,
        isMeteor ? 0.58 : isBigFire ? 0.48 : 0.38,
        Math.cos(a) * spd,
        Math.sin(a) * spd * 0.45 - (isMeteor ? 68 : 44),
      );
    }

    // 3. Billowing dark charcoal smoke plumes rising after the fire flash!
    const smokeCount = isMeteor ? 8 : isBigFire ? 6 : isFireblast ? 2 : 5;
    for (let i = 0; i < smokeCount; i++) {
      const a = (Math.PI * 2 * i) / smokeCount + Math.random() * 0.5;
      const dist = Math.random() * radius * 0.48;
      this.spawnSmokePuff(
        x + Math.cos(a) * dist,
        y + Math.sin(a) * dist * 0.55 - 8,
        isMeteor ? 0.45 : isBigFire ? 0.36 : 0.25,
        isMeteor ? 1.35 : isBigFire ? 1.05 : 0.76,
        isMeteor ? 1.2 : isBigFire ? 0.95 : 0.72,
        i % 2 === 0 ? 0x241e1d : 0x3b3330,
        isMeteor ? 0.56 : 0.44,
      );
    }

    if (hasGameSprite(this.scene, 'fx-explosion')) {
      const pooledBlast = this.blastSpritePool.pop();
      const blast = pooledBlast
        ? pooledBlast
            .setPosition(x, y - 6)
            .setDepth(36)
            .setAngle((Math.random() - 0.5) * 40)
            .setAlpha(1)
            .clearTint()
            .setVisible(true)
        : addGameSprite(this.scene, x, y - 6, 'fx-explosion')
            .setDepth(36)
            .setAngle((Math.random() - 0.5) * 40);
      if (isFireblast) {
        blast.setTint(0xff9c42);
      }
      const peakScale = isMeteor
        ? Math.max(1.35, (radius * 2.4) / 160)
        : isFireblast
          ? Math.max(0.55, (radius * 2.35) / 160)
          : Math.max(0.95, (radius * 2.25) / 160);
      blast.setScale(peakScale * 0.25);
      this.blastSprites.push({
        sprite: blast,
        life: isMeteor ? 0.55 : isBigFire ? 0.48 : isFireblast ? 0.3 : 0.42,
        maxLife: isMeteor ? 0.55 : isBigFire ? 0.48 : isFireblast ? 0.3 : 0.42,
        startScale: peakScale * 0.25,
        peakScale,
        spin: (Math.random() - 0.5) * 45,
      });
    }

    this.shockwaves.push({
      x,
      y,
      radius: isFireblast ? 8 : 12,
      maxRadius: radius * (isBigFire ? 1.3 : 1.2),
      life: isMeteor ? 0.48 : isBigFire ? 0.42 : isFireblast ? 0.26 : 0.36,
      maxLife: isMeteor ? 0.48 : isBigFire ? 0.42 : isFireblast ? 0.26 : 0.36,
      color: isMeteor || isFireblast ? 0xff4500 : 0xffa633,
      lineWidth: isMeteor || isBigFire ? 7 : isFireblast ? 4 : 5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius: radius * 0.9,
      life: isMeteor ? 0.34 : isBigFire ? 0.3 : isFireblast ? 0.2 : 0.24,
      maxLife: isMeteor ? 0.34 : isBigFire ? 0.3 : isFireblast ? 0.2 : 0.24,
      color: 0xfff08a,
      lineWidth: isMeteor || isBigFire ? 5 : 3.2,
    });

    if (!isFireblast || isBigFire) {
      if (this.scorches.length >= MAX_SCORCHES) {
        const old = this.scorches.shift();
        if (old) {
          old.sprite.setVisible(false).clearTint();
          this.decalSpritePool.push(old.sprite);
        }
      }
      const r = radius * (isMeteor ? 0.65 : 0.52);
      const spr = this.acquireDecalSprite(VFX_FRAME.DECAL_SCORCH, x, y + 3, 4.0);
      spr.setScale((r / 52) / RENDER_DPR).setAlpha(0.5).clearTint().setRotation((Math.random() - 0.5) * 0.6);
      this.scorches.push({
        sprite: spr,
        life: isMeteor ? 8 : 4.5,
        maxLife: isMeteor ? 8 : 4.5,
      });
    }

    const puffCount = isMeteor ? 10 : isBigFire ? 8 : isFireblast ? 3 : 6;
    for (let i = 0; i < puffCount; i++) {
      const a = (Math.PI * 2 * i) / puffCount + (Math.random() - 0.5) * 0.4;
      const spd = (isMeteor ? 70 : isFireblast ? 34 : 42) + Math.random() * 48;
      this.deathPuffs.push({
        x: x + Math.cos(a) * 10,
        y: y + Math.sin(a) * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 24,
        radius: isMeteor ? 12 : isFireblast ? 6 : 8,
        maxRadius: (isMeteor ? 34 : isBigFire ? 28 : isFireblast ? 16 : 24) + Math.random() * 8,
        life: isMeteor ? 0.72 : isFireblast ? 0.38 : 0.52,
        maxLife: isMeteor ? 0.72 : isFireblast ? 0.38 : 0.52,
        color: isFireblast ? (i % 2 === 0 ? 0xff5a1f : 0x5c362c) : i % 2 === 0 ? 0x453e3a : 0x6b615b,
      });
    }

    const count = isMeteor ? 36 : isBigFire ? 30 : isFireblast ? 12 : 22;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isMeteor || isBigFire ? 110 : 65) + Math.random() * (isMeteor || isBigFire ? 165 : 95);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (isMeteor || isBigFire ? 62 : 34),
        life: 0.28 + Math.random() * 0.36,
        maxLife: 0.64,
        size: (isMeteor || isBigFire ? 4.8 : 3.0) + Math.random() * 4.0,
        color: i % 3 === 0 ? 0xfff078 : i % 3 === 1 ? 0xff6b24 : 0xd9381e,
        gravity: 190,
      });
    }

    if (isMeteor) this.addTrauma(0.55);
    else if (isBigFire) this.addTrauma(0.14);
    else if (!isFireblast) this.addTrauma(0.12);
  }

  spawnFrostNova(x: number, y: number, radius: number, level: number): void {
    this.frostNovas.push({
      x,
      y: y + 4,
      maxRadius: radius,
      life: 0.45,
      maxLife: 0.45,
      spikes: 10 + level * 2,
    });

    // Spreading dendritic frost rime carpet that lingers on the road and melts inward!
    this.pushFrostRime(x, y + 6, radius * 0.96, 3.0 + level * 0.28, 8 + Math.min(4, level));

    // Bright additive cryo burst + sub-zero sinking mist ring + spinning snowflakes
    this.spawnAdditiveGlow(x, y, 0xe0fbff, 0.62, radius / 42, 0.24, 0.82, VFX_TEX.PLASMA_FLARE);
    this.spawnAdditiveGlow(x, y, 0x38bdf8, radius / 44, radius / 22, 0.38, 0.62);

    const mistCount = 7 + Math.min(4, level);
    for (let i = 0; i < mistCount; i++) {
      const a = (Math.PI * 2 * i) / mistCount + (Math.random() - 0.5) * 0.25;
      const dist = radius * (0.28 + Math.random() * 0.42);
      this.spawnColdMist(
        x + Math.cos(a) * dist,
        y + Math.sin(a) * dist * 0.56,
        0.34,
        1.12,
        1.28,
        Math.cos(a) * 32,
        12 + Math.sin(a) * 14,
        0.38,
      );
    }

    const flakeCount = 8 + level * 2;
    for (let i = 0; i < flakeCount; i++) {
      const a = (Math.PI * 2 * i) / flakeCount + (Math.random() - 0.5) * 0.3;
      const spd = 65 + Math.random() * 90;
      this.spawnFrostFlake(x, y - 4, Math.cos(a) * spd, Math.sin(a) * spd * 0.72 - 14, 0.3 + Math.random() * 0.14, 0.58);
    }

    const count = 12 + level * 3;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
      const spd = 75 + Math.random() * 95;
      this.particles.push({
        x,
        y: y - 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.75 - 12,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2.5 + Math.random() * 3,
        color: i % 2 === 0 ? 0xdbf8ff : 0x56d4ff,
        gravity: 35,
      });
    }
  }

  spawnSparks(x: number, y: number, color: number, count = 6): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 65;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 15,
        life: 0.2 + Math.random() * 0.2,
        maxLife: 0.4,
        size: 2 + Math.random() * 2,
        color,
        gravity: 90,
      });
    }
  }

  spawnBuildDust(x: number, y: number, color = 0xead8b0): void {
    this.shockwaves.push({
      x,
      y: y + 4,
      radius: 10,
      maxRadius: 38,
      life: 0.26,
      maxLife: 0.26,
      color,
      lineWidth: 2.5,
    });
    this.spawnSparks(x, y, color, 10);
  }

  spawnEnemyDeath(x: number, y: number, enemyType: EnemyType, facing = 1): void {
    const isBoss =
      enemyType === 'troll' ||
      enemyType === 'yeti' ||
      enemyType === 'golem' ||
      enemyType === 'elderdragon' ||
      enemyType === 'voiddragon';
    const isElite =
      enemyType === 'deathknight' ||
      enemyType === 'berserker' ||
      enemyType === 'gargoyle' ||
      enemyType === 'minotaur' ||
      enemyType === 'necromancer' ||
      enemyType === 'dragon';
    const puffCount = isBoss ? 14 : enemyType === 'dragon' ? 9 : 5;
    const puffColor =
      enemyType === 'yeti'
        ? 0xb8f0ff
        : enemyType === 'golem' || enemyType === 'dragon' || enemyType === 'elderdragon'
          ? 0xff7b29
          : enemyType === 'voiddragon'
            ? 0xc084fc
            : enemyType === 'spider'
              ? 0x4ade80
              : enemyType === 'necromancer'
                ? 0x7c3aed
                : enemyType === 'troll'
                  ? 0x6ea35a
                  : enemyType === 'deathknight'
                    ? 0x450a0a
                    : enemyType === 'knight'
                      ? 0xc2cbd4
                      : 0xd9d2be;

    // 1. Long-lasting Blood / Ichor Splatter Pool on the road!
    const colorDark =
      enemyType === 'golem'
        ? 0x7c2d12
        : enemyType === 'voiddragon' || enemyType === 'gargoyle' || enemyType === 'necromancer'
          ? 0x4c1d6e
          : enemyType === 'spider'
            ? 0x14532d
            : enemyType === 'yeti'
              ? 0x5c182a
              : 0x690d12;
    const colorBright =
      enemyType === 'golem' || enemyType === 'dragon' || enemyType === 'elderdragon'
        ? 0xdc2626
        : enemyType === 'voiddragon'
          ? 0xa855f7
          : enemyType === 'gargoyle' || enemyType === 'necromancer'
            ? 0x9f1239
            : enemyType === 'spider'
              ? 0x22c55e
              : enemyType === 'troll'
                ? 0x8f1d1d
                : 0xb91c1c;

    const poolRadius = isBoss ? 36 : enemyType === 'dragon' ? 28 : isElite ? 22 : 16;
    if (this.bloodPools.length >= MAX_BLOOD_POOLS) {
      const old = this.bloodPools.shift();
      if (old) {
        old.sprite.setVisible(false).clearTint();
        this.decalSpritePool.push(old.sprite);
      }
    }
    const bloodSpr = this.acquireDecalSprite(VFX_FRAME.DECAL_BLOOD, x, y + 5, 4.1);
    const scaleX = (poolRadius * (0.95 + Math.random() * 0.25)) / 36 / RENDER_DPR;
    const scaleY = (poolRadius * 0.52) / 19 / RENDER_DPR;
    bloodSpr
      .setScale(scaleX, scaleY)
      .setTint(colorBright)
      .setFlipX(Math.random() > 0.5)
      .setRotation((Math.random() - 0.5) * 0.45)
      .setAlpha(0.76);
    this.bloodPools.push({
      sprite: bloodSpr,
      life: isBoss ? 26 : 16,
      maxLife: isBoss ? 26 : 16,
    });

    // Flying blood droplets spraying out on death!
    const sprayCount = isBoss ? 18 : isElite ? 11 : 7;
    for (let i = 0; i < sprayCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * (isBoss ? 120 : 78);
      this.particles.push({
        x,
        y: y - 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 42,
        life: 0.28 + Math.random() * 0.25,
        maxLife: 0.53,
        size: (isBoss ? 3.8 : 2.4) + Math.random() * 2.2,
        color: i % 2 === 0 ? colorBright : colorDark,
        gravity: 260,
      });
    }

    // 2. Persistent Fallen Corpse sprite toppling onto the road!
    const baseTex = enemyType === 'elderdragon' ? 'dragon' : enemyType;
    const texKey = `enemy-${baseTex}`;
    if (hasGameSprite(this.scene, texKey)) {
      if (this.corpses.length >= MAX_CORPSES) {
        const old = this.corpses.shift();
        if (old) {
          old.sprite.setVisible(false).clearTint();
          this.corpseSpritePool.push(old.sprite);
        }
      }
      const scale =
        enemyType === 'goblin'
          ? 0.35
          : enemyType === 'spider'
            ? 0.39
            : enemyType === 'bat'
              ? 0.4
              : enemyType === 'gargoyle'
                ? 0.47
                : enemyType === 'shaman'
                  ? 0.42
                  : enemyType === 'necromancer'
                    ? 0.46
                    : enemyType === 'orc'
                      ? 0.43
                      : enemyType === 'berserker'
                        ? 0.47
                        : enemyType === 'knight'
                          ? 0.44
                          : enemyType === 'deathknight'
                            ? 0.51
                            : enemyType === 'minotaur'
                              ? 0.54
                              : enemyType === 'dragon'
                                ? 0.62
                                : enemyType === 'elderdragon' || enemyType === 'voiddragon'
                                  ? 0.74
                                  : 0.66;
      const pooledCorpse = this.corpseSpritePool.pop();
      let spr: Phaser.GameObjects.Image;
      if (pooledCorpse) {
        setGameSpriteFrame(pooledCorpse, texKey);
        spr = pooledCorpse
          .setPosition(x, y + 6)
          .setOrigin(0.5, 0.78)
          .setAngle(0)
          .setScale(scale, scale)
          .setFlipX(facing < 0)
          .setAlpha(1)
          .setTint(enemyType === 'golem' ? 0x5c4742 : 0x705454)
          .setDepth(5)
          .setVisible(true);
      } else {
        spr = addGameSprite(this.scene, x, y + 6, texKey)
          .setOrigin(0.5, 0.78)
          .setScale(scale, scale)
          .setFlipX(facing < 0)
          .setTint(enemyType === 'golem' ? 0x5c4742 : 0x705454)
          .setDepth(5);
      }
      const corpseLife = isBoss ? 24 : 14;
      this.corpses.push({
        sprite: spr,
        targetAngle: (facing >= 0 ? -84 : 84) + (Math.random() - 0.5) * 18,
        fallElapsed: 0,
        fallDuration: 0.18,
        baseScaleX: scale,
        baseScaleY: scale * 0.78,
        life: corpseLife,
        maxLife: corpseLife,
      });
    }

    for (let i = 0; i < puffCount; i++) {
      const a = (Math.PI * 2 * i) / puffCount + (Math.random() - 0.5) * 0.5;
      const spd = (isBoss ? 36 : 18) + Math.random() * (isBoss ? 40 : 22);
      this.deathPuffs.push({
        x: x + Math.cos(a) * 4,
        y: y - 4 + Math.sin(a) * 3,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 14,
        radius: isBoss ? 9 : 5,
        maxRadius: (isBoss ? 24 : 13) + Math.random() * 5,
        life: isBoss ? 0.65 : 0.42,
        maxLife: isBoss ? 0.65 : 0.42,
        color: puffColor,
      });
    }

    // Longer-lasting tumbling skulls, bones & broken armor plates
    const boneCount = isBoss ? 6 : isElite ? 4 : 2;
    for (let i = 0; i < boneCount; i++) {
      const kind: DeathDebris['kind'] =
        i === 0 ? (enemyType === 'knight' || enemyType === 'deathknight' || enemyType === 'golem' ? 'plate' : 'skull') : 'bone';
      const debrisLife = isBoss ? 18 : 11;
      this.deathDebris.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y - 8,
        groundY: y + 5 + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * (isBoss ? 115 : 70),
        vy: -(55 + Math.random() * (isBoss ? 75 : 48)),
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 12,
        kind,
        life: debrisLife,
        maxLife: debrisLife,
        scale: isBoss ? 1.4 : 1.0,
      });
    }
  }

  spawnHeroCleave(x: number, y: number, radius: number): void {
    this.shockwaves.push({
      x,
      y: y - 4,
      radius: 14,
      maxRadius: radius,
      life: 0.34,
      maxLife: 0.34,
      color: 0xffe169,
      lineWidth: 5,
    });
    this.spawnSparks(x, y - 4, 0xfff099, 14);
    this.addTrauma(0.1);
  }

  spawnArrowRain(x: number, y: number, radius: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 16,
      maxRadius: radius,
      life: 0.48,
      maxLife: 0.48,
      color: 0x34d399,
      lineWidth: 4.5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: radius * 0.72,
      life: 0.36,
      maxLife: 0.36,
      color: 0xa7f3d0,
      lineWidth: 3,
    });
    // Shower of downward emerald arrow streaks across the target zone
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.3;
      const r = Math.random() * radius * 0.85;
      const ax = x + Math.cos(a) * r;
      const ay = y + Math.sin(a) * r * 0.65;
      this.slashStreaks.push({
        x: ax,
        y: ay - 22,
        angle: Math.PI * 0.48 + (Math.random() - 0.5) * 0.12,
        length: 34,
        color: i % 2 === 0 ? 0x34d399 : 0xfef08a,
        life: 0.24,
        maxLife: 0.24,
      });
      this.spawnSparks(ax, ay, 0x6ee7b7, 2);
    }
    this.spawnFloatingText(x, y - 40, 'RAIN OF ARROWS!', '#6ee7b7', 16, 30);
    this.addTrauma(0.1);
  }

  spawnArcaneNova(x: number, y: number, radius: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 14,
      maxRadius: radius,
      life: 0.5,
      maxLife: 0.5,
      color: 0xa855f7,
      lineWidth: 6.5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: radius * 0.75,
      life: 0.38,
      maxLife: 0.38,
      color: 0x7dd3fc,
      lineWidth: 4,
    });
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20;
      const spd = 85 + Math.random() * 110;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.75 - 16,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 3 + Math.random() * 2.8,
        color: i % 2 === 0 ? 0xe879f9 : 0x7dd3fc,
        gravity: 30,
      });
    }
    this.spawnFloatingText(x, y - 42, 'ARCANE NOVA!', '#e879f9', 16, 30);
    this.addTrauma(0.12);
  }

  /** Mage Lv.1–5 Secondary Skill: Blazing single-target Thunder Spear! */
  spawnThunderSpear(fromX: number, fromY: number, toX: number, toY: number): void {
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const len = Math.hypot(toX - fromX, toY - fromY);
    this.lineBeams.push({
      fromX,
      fromY,
      angle,
      length: len,
      width: 22,
      kind: 'spear',
      life: 0.28,
      maxLife: 0.28,
    });
    this.spawnChainLightning(
      [
        { x: fromX, y: fromY },
        { x: toX, y: toY },
      ],
      4,
    );
    this.shockwaves.push({
      x: toX,
      y: toY,
      radius: 8,
      maxRadius: 54,
      life: 0.28,
      maxLife: 0.28,
      color: 0x93c5fd,
      lineWidth: 4.5,
    });
    this.spawnSparks(toX, toY, 0xbae6fd, 12);
    this.addTrauma(0.1);
  }

  /** Mage Lv.5 Ultimate: LIGHTNING STORM (3s thundercloud storm!) */
  spawnUltimateLightningStorm(x: number, y: number, radius: number, _duration: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 20,
      maxRadius: radius * 1.15,
      life: 0.65,
      maxLife: 0.65,
      color: 0x60a5fa,
      lineWidth: 8,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: radius * 0.85,
      life: 0.48,
      maxLife: 0.48,
      color: 0xc084fc,
      lineWidth: 5,
    });
    this.spawnFloatingText(x, y - 62, '⚡ LIGHTNING STORM!', '#93c5fd', 20, 44);
    this.addTrauma(0.28);
  }

  /** Individual continuous sky bolt during Mage Lv.5 Lightning Storm */
  spawnUltimateStormBolt(cloudX: number, cloudY: number, targetX: number, targetY: number): void {
    const startX = cloudX + (Math.random() - 0.5) * 90;
    const startY = cloudY - 96;
    this.spawnChainLightning(
      [
        { x: startX, y: startY },
        { x: targetX, y: targetY },
      ],
      5,
    );
    this.shockwaves.push({
      x: targetX,
      y: targetY,
      radius: 6,
      maxRadius: 42,
      life: 0.24,
      maxLife: 0.24,
      color: 0x7dd3fc,
      lineWidth: 3.5,
    });
    this.spawnSparks(targetX, targetY, 0xe0f2fe, 8);
    this.addTrauma(0.06);
  }

  /** Ice Lv.5 Ultimate: AVALANCHE (giant rolling snowball down a line of fire!) */
  spawnUltimateAvalanche(x: number, y: number, angle: number, maxDistance: number, radius: number): void {
    this.lineBeams.push({
      fromX: x,
      fromY: y,
      angle,
      length: maxDistance,
      width: radius * 1.25,
      kind: 'spear',
      life: 0.55,
      maxLife: 0.55,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 12,
      maxRadius: radius * 1.5,
      life: 0.48,
      maxLife: 0.48,
      color: 0x7dd3fc,
      lineWidth: 6,
    });
    for (let i = 0; i < 24; i++) {
      const a = angle + (Math.random() - 0.5) * 0.9;
      const spd = 90 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 3.8 + Math.random() * 3.5,
        color: i % 2 === 0 ? 0xf0f9ff : 0x38bdf8,
        gravity: 160,
      });
    }
    this.spawnFloatingText(x, y - 48, '❄ AVALANCHE!', '#bae6fd', 20, 44);
    this.addTrauma(0.28);
  }

  /** Archer Lv.5 Ultimate: RAIN OF ARROWS (wide AoE sky volley!) */
  spawnUltimateArrowRain(x: number, y: number, radius: number, arrowCount: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 18,
      maxRadius: radius * 1.08,
      life: 0.62,
      maxLife: 0.62,
      color: 0x34d399,
      lineWidth: 7.5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: radius * 0.78,
      life: 0.46,
      maxLife: 0.46,
      color: 0xfde047,
      lineWidth: 4.5,
    });
    const count = Math.max(16, Math.min(28, arrowCount));
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const r = Math.sqrt(Math.random()) * radius * 0.92;
      const ax = x + Math.cos(a) * r;
      const ay = y + Math.sin(a) * r * 0.72;
      this.slashStreaks.push({
        x: ax,
        y: ay - 36,
        angle: Math.PI * 0.47 + (Math.random() - 0.5) * 0.14,
        length: 52,
        color: i % 3 === 0 ? 0xfef08a : i % 3 === 1 ? 0x34d399 : 0xffffff,
        life: 0.34,
        maxLife: 0.34,
      });
      this.spawnSparks(ax, ay, 0xa7f3d0, 2);
    }
    this.spawnFloatingText(x, y - 56, '🏹 RAIN OF ARROWS!', '#6ee7b7', 20, 44);
    this.addTrauma(0.22);
  }

  /** Fire Lv.5 Ultimate: INFERNO (map-wide circular fire shockwave + 20 chaining firebolts!) */
  spawnUltimateFireInferno(x: number, y: number, mapRadius: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 26,
      maxRadius: Math.min(1150, mapRadius),
      life: 0.85,
      maxLife: 0.85,
      color: 0xff4500,
      lineWidth: 11,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 18,
      maxRadius: Math.min(880, mapRadius * 0.78),
      life: 0.68,
      maxLife: 0.68,
      color: 0xfbbf24,
      lineWidth: 7,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 12,
      maxRadius: Math.min(540, mapRadius * 0.48),
      life: 0.5,
      maxLife: 0.5,
      color: 0xfff3bf,
      lineWidth: 4.5,
    });
    this.spawnExplosion(x, y, 145, true, true);
    for (let i = 0; i < 36; i++) {
      const a = (Math.PI * 2 * i) / 36;
      const spd = 140 + Math.random() * 240;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        size: 4 + Math.random() * 3.5,
        color: i % 3 === 0 ? 0xff4500 : i % 3 === 1 ? 0xff9f1c : 0xfff3bf,
        gravity: 90,
      });
    }
    this.spawnFloatingText(x, y - 62, '🔥 INFERNO!', '#ff7b29', 22, 48);
    this.addTrauma(0.38);
  }

  /** Artillery Lv.5 Ultimate: CARPET BOMBARDMENT (6 heavy siege shells along the road!) */
  spawnUltimateBombardment(x: number, y: number, targets: Vec2[], radius: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 12,
      maxRadius: 92,
      life: 0.42,
      maxLife: 0.42,
      color: 0xff8b2b,
      lineWidth: 6.5,
    });
    for (const pt of targets) {
      this.shockwaves.push({
        x: pt.x,
        y: pt.y,
        radius: radius * 0.25,
        maxRadius: radius * 0.9,
        life: 0.52,
        maxLife: 0.52,
        color: 0xef4444,
        lineWidth: 3.2,
      });
    }
    this.spawnFloatingText(x, y - 56, '💥 BOMBARDMENT!', '#ffb74d', 20, 44);
    this.addTrauma(0.3);
  }

  /** Barracks Lv.5 Ultimate: ROYAL CHARGE (golden shockwave stun & full squad heal!) */
  spawnUltimateRoyalCharge(x: number, y: number, radius: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 16,
      maxRadius: radius * 1.15,
      life: 0.62,
      maxLife: 0.62,
      color: 0xffd24c,
      lineWidth: 8.5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: radius * 0.8,
      life: 0.45,
      maxLife: 0.45,
      color: 0x60a5fa,
      lineWidth: 5,
    });
    this.upgradeBeams.push({
      x,
      y,
      width: 58,
      height: 150,
      color: 0xffe478,
      life: 0.55,
      maxLife: 0.55,
    });
    this.spawnSparks(x, y, 0xffe478, 22);
    this.spawnFloatingText(x, y - 54, '⚔ ROYAL CHARGE!', '#ffe478', 20, 44);
    this.addTrauma(0.24);
  }

  /** Shinobi Lv.5+ Map-Wide Shadow Tempo Aura cast visual! */
  spawnShinobiAura(x: number, y: number, critPct: number, speedPct: number): void {
    this.shockwaves.push({
      x,
      y,
      radius: 18,
      maxRadius: 210,
      life: 0.58,
      maxLife: 0.58,
      color: 0x38bdf8,
      lineWidth: 6.5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 10,
      maxRadius: 150,
      life: 0.44,
      maxLife: 0.44,
      color: 0xc084fc,
      lineWidth: 4.2,
    });
    this.spawnSparks(x, y, 0x7dd3fc, 16);
    this.spawnFloatingText(x, y - 50, `SHADOW AURA +${critPct}% CRIT / +${speedPct}% SPD!`, '#7dd3fc', 14, 38);
  }

  spawnHeroLevelUp(x: number, y: number, level: number): void {
    this.upgradeBeams.push({
      x,
      y: y + 6,
      width: 48,
      height: 112,
      color: 0xffe478,
      life: 0.52,
      maxLife: 0.52,
    });
    this.shockwaves.push({
      x,
      y: y - 6,
      radius: 8,
      maxRadius: 56,
      life: 0.5,
      maxLife: 0.5,
      color: 0xffe478,
      lineWidth: 4,
    });
    this.spawnSparks(x, y - 10, 0xffe478, 18);
    const label = level === 3 ? 'LEVEL 3! CHOOSE WEAPON!' : `LEVEL UP! Lv.${level}`;
    this.spawnFloatingText(x, y - 36, label, '#ffe46b', 18, 30);
  }

  spawnElementalCombo(
    combo: ElementalComboType,
    x: number,
    y: number,
    arcToX?: number,
    arcToY?: number,
  ): void {
    if (combo === 'shatter') {
      this.shockwaves.push({
        x,
        y,
        radius: 6,
        maxRadius: 42,
        life: 0.28,
        maxLife: 0.28,
        color: 0x7dd3fc,
        lineWidth: 3.6,
      });
      this.spawnAdditiveGlow(x, y, 0xbae6fd, 0.5, 0.14, 0.18, 0.72, VFX_TEX.PLASMA_FLARE);
      this.spawnSparks(x, y, 0xe0f2fe, 9);
      this.spawnFloatingText(x, y - 24, '❄ SHATTER!', '#7dd3fc', 13, 38);
    } else if (combo === 'thermal_shock') {
      this.shockwaves.push({
        x,
        y,
        radius: 8,
        maxRadius: 48,
        life: 0.34,
        maxLife: 0.34,
        color: 0xff8a3d,
        lineWidth: 3.8,
      });
      for (let i = 0; i < 4; i++) {
        this.spawnSmokePuff(x + (Math.random() - 0.5) * 16, y - 6, 0.22, 0.72, 0.65, 0xe2e8f0, 0.42);
      }
      this.spawnAdditiveGlow(x, y, 0xff9f43, 0.55, 0.9, 0.22, 0.55);
      this.spawnFloatingText(x, y - 26, '♨ THERMAL SHOCK!', '#ffb74d', 13, 40);
    } else {
      // Superconduct: crackling conductive surge + optional bolt to second enemy!
      this.spawnAdditiveGlow(x, y, 0x38bdf8, 0.55, 0.16, 0.18, 0.85, VFX_TEX.PLASMA_FLARE);
      this.spawnSparks(x, y, 0x7dd3fc, 8);
      if (arcToX !== undefined && arcToY !== undefined) {
        this.spawnChainLightning(
          [
            { x, y },
            { x: arcToX, y: arcToY },
          ],
          3,
        );
      }
      this.spawnFloatingText(x, y - 24, '⚡ SUPERCONDUCT!', '#67e8f9', 13, 38);
    }
  }

  spawnHealPulse(x: number, y: number, radius: number, amount: number): void {
    this.shockwaves.push({
      x,
      y: y - 4,
      radius: 10,
      maxRadius: radius * 0.9,
      life: 0.42,
      maxLife: 0.42,
      color: 0x4ade80,
      lineWidth: 3.5,
    });
    this.spawnSparks(x, y - 14, 0x6ee787, 10);
    this.spawnFloatingText(x, y - 28, `+${amount.toLocaleString()} HP`, '#6ee787', 13, 24);
  }

  private acquireDecalSprite(frame: string, x: number, y: number, depth: number): Phaser.GameObjects.Image {
    const pooled = this.decalSpritePool.pop();
    if (pooled) {
      if (pooled.frame.name !== frame) pooled.setFrame(frame);
      return pooled.setPosition(x, y).setDepth(depth).setVisible(true);
    }
    return this.scene.add.image(x, y, VFX_ATLAS_KEY, frame).setOrigin(0.5).setDepth(depth);
  }

  update(realDt: number): void {
    this.fxTimeSec += realDt;
    for (const [id, rem] of this.towerPopTimers.entries()) {
      const next = rem - realDt;
      if (next <= 0) this.towerPopTimers.delete(id);
      else this.towerPopTimers.set(id, next);
    }

    const cam = this.scene.cameras.main;
    const base =
      this.userScrollX !== null && this.userScrollY !== null
        ? { x: this.userScrollX, y: this.userScrollY }
        : getCameraBaseScroll(this.worldScale);
    const baseZoom = RENDER_DPR * this.worldScale * this.userZoom;
    if (this.zoomPunch > 0) {
      this.zoomPunch = Math.max(0, this.zoomPunch - 0.14 * realDt);
      cam.setZoom(baseZoom * (1 + this.zoomPunch));
    } else if (Math.abs(cam.zoom - baseZoom) > 0.0005) {
      cam.setZoom(baseZoom);
    }
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 2.6 * realDt);
      this.shakeTime += realDt * 34;
      const shake = (this.trauma * this.trauma) / (this.worldScale * this.userZoom);
      const ox = 5.5 * shake * Math.sin(this.shakeTime * 1.7);
      const oy = 4.0 * shake * Math.sin(this.shakeTime * 2.3);
      cam.setScroll(base.x + ox, base.y + oy);
      if (this.trauma <= 0) {
        cam.setScroll(base.x, base.y);
      }
    } else if (Math.abs(cam.scrollX - base.x) > 0.25 || Math.abs(cam.scrollY - base.y) > 0.25) {
      cam.setScroll(base.x, base.y);
    }

    for (const l of this.labelPool) {
      if (!l.active) continue;
      l.life -= realDt;
      if (l.life <= 0) {
        l.active = false;
        l.text.setVisible(false);
        continue;
      }
      l.text.y += l.vy * realDt;
      l.text.setAlpha(Math.min(1, (l.life / l.maxLife) * 1.6));
    }

    // Periodically prune expired damage stack columns so the Map stays tiny
    this.damageStackPruneTimer += realDt;
    if (this.damageStackPruneTimer >= 1.2) {
      this.damageStackPruneTimer = 0;
      for (const [k, st] of this.damageStacks) {
        if (this.fxTimeSec - st.lastHitTime > DAMAGE_STACK_WINDOW_SEC * 2) {
          this.damageStacks.delete(k);
        }
      }
    }

    // Pooled Zero-Upload MapleStory glyph damage popups (1 single WebGL draw batch!)
    for (const d of this.damagePool) {
      if (!d.active) continue;
      d.life -= realDt;
      if (d.life <= 0) {
        d.active = false;
        for (let k = 0; k < d.activeCount; k++) {
          d.sprites[k].setVisible(false);
        }
        d.activeCount = 0;
        continue;
      }
      const elapsed = 1 - d.life / d.maxLife;
      const peak = d.isCrit ? 1.28 : 1.15;
      const settle = d.isCrit ? 1.04 : 0.94;
      const popScale = elapsed < 0.09 ? peak - (elapsed / 0.09) * (peak - settle) : settle;
      d.y += d.vy * realDt;
      const sprScale = d.baseScale * d.scaleMult * popScale;
      const posScale = d.scaleMult * popScale;
      const alpha = elapsed < 0.48 ? 1 : Math.max(0, Math.pow(1 - (elapsed - 0.48) / 0.52, 1.3));
      for (let k = 0; k < d.activeCount; k++) {
        d.sprites[k]
          .setPosition(d.x + d.offsetsX[k] * posScale, d.y + d.offsetsY[k] * posScale)
          .setScale(sprScale)
          .setAlpha(alpha);
      }
    }

    this.scorchGraphics.clear();
    // Persistent blood splatter decals (pooled textured sprites - 0 Graphics ellipses!)
    for (let i = this.bloodPools.length - 1; i >= 0; i--) {
      const bp = this.bloodPools[i];
      bp.life -= realDt;
      if (bp.life <= 0) {
        bp.sprite.setVisible(false).clearTint();
        this.decalSpritePool.push(bp.sprite);
        swapRemove(this.bloodPools, i);
        continue;
      }
      bp.sprite.setAlpha(0.76 * Math.min(1, bp.life / 3.2));
    }

    // Persistent fallen monster corpses toppling & resting on the road!
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i];
      c.life -= realDt;
      if (c.life <= 0) {
        c.sprite.setVisible(false).clearTint();
        this.corpseSpritePool.push(c.sprite);
        swapRemove(this.corpses, i);
        continue;
      }
      if (c.fallElapsed < c.fallDuration) {
        c.fallElapsed = Math.min(c.fallDuration, c.fallElapsed + realDt);
        const p = 1 - Math.pow(1 - c.fallElapsed / c.fallDuration, 2);
        c.sprite.setAngle(c.targetAngle * p);
        c.sprite.setScale(c.baseScaleX, c.baseScaleX + (c.baseScaleY - c.baseScaleX) * p);
      }
      const fade = Math.min(0.86, (c.life / 3.2) * 0.86);
      c.sprite.setAlpha(fade);
    }

    // Persistent explosion scorch craters (pooled textured sprites!)
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i];
      sc.life -= realDt;
      if (sc.life <= 0) {
        sc.sprite.setVisible(false).clearTint();
        this.decalSpritePool.push(sc.sprite);
        swapRemove(this.scorches, i);
        continue;
      }
      sc.sprite.setAlpha(Math.min(0.5, (sc.life / sc.maxLife) * 0.58));
    }

    // Ionized Lightning Ground Scorches: ozone burn mark + flickering residual blue-white ground static!
    for (let i = this.ionizedScorches.length - 1; i >= 0; i--) {
      const isc = this.ionizedScorches[i];
      isc.life -= realDt;
      if (isc.life <= 0) {
        this.ionizedScorches.splice(i, 1);
        continue;
      }
      const norm = isc.life / isc.maxLife;
      // Charred lightning strike core
      this.scorchGraphics.fillStyle(0x0f172a, 0.42 * norm);
      this.scorchGraphics.fillEllipse(isc.x, isc.y, isc.radius * 1.85, isc.radius * 0.98);
      // Residual crackling static ring & radiating ground forks during first 60% of lifetime
      if (norm > 0.35) {
        const sparkAlpha = ((norm - 0.35) / 0.65) * (0.55 + Math.sin(this.fxTimeSec * 48 + isc.seed) * 0.35);
        this.scorchGraphics.lineStyle(1.4, 0x7dd3fc, sparkAlpha * 0.72);
        this.scorchGraphics.strokeEllipse(isc.x, isc.y, isc.radius * 1.7, isc.radius * 0.9);
        const tickSeed = Math.floor(this.fxTimeSec * 16 + isc.seed * 7);
        for (let k = 0; k < 4; k++) {
          const a = isc.seed + (Math.PI * 2 * k) / 4 + ((tickSeed * 13 + k * 7) % 10) * 0.06;
          const r1 = isc.radius * 0.35;
          const r2 = isc.radius * 0.92;
          const midA = a + (((tickSeed + k) % 2 === 0 ? 1 : -1) * 0.24);
          this.scorchGraphics.lineStyle(1.3, 0xe0f2fe, sparkAlpha * 0.88);
          this.scorchGraphics.beginPath();
          this.scorchGraphics.moveTo(isc.x + Math.cos(a) * r1, isc.y + Math.sin(a) * r1 * 0.52);
          this.scorchGraphics.lineTo(isc.x + Math.cos(midA) * ((r1 + r2) * 0.5), isc.y + Math.sin(midA) * ((r1 + r2) * 0.5) * 0.52);
          this.scorchGraphics.lineTo(isc.x + Math.cos(a) * r2, isc.y + Math.sin(a) * r2 * 0.52);
          this.scorchGraphics.strokePath();
        }
      }
    }

    // Spreading dendritic ground frost rime patches that freeze rapidly and melt inward!
    for (let i = this.frostRimes.length - 1; i >= 0; i--) {
      const fr = this.frostRimes[i];
      fr.life -= realDt;
      if (fr.life <= 0) {
        this.frostRimes.splice(i, 1);
        continue;
      }
      const elapsed = fr.maxLife - fr.life;
      const spreadT = Math.min(1, elapsed / 0.22);
      const spreadEase = 1 - Math.pow(1 - spreadT, 2);
      const meltT = fr.life < 1.15 ? fr.life / 1.15 : 1;
      const curR = fr.radius * spreadEase * (0.42 + 0.58 * meltT);
      const alpha = Math.min(1, meltT * 1.05);

      // Frosted glacial ground carpet
      this.scorchGraphics.fillStyle(0x38bdf8, 0.16 * alpha);
      this.scorchGraphics.fillEllipse(fr.x, fr.y, curR * 2, curR * 1.14);
      this.scorchGraphics.fillStyle(0xdbf8ff, 0.2 * alpha);
      this.scorchGraphics.fillEllipse(fr.x, fr.y, curR * 1.38, curR * 0.78);

      // Subtle icy rime rim
      this.scorchGraphics.lineStyle(1.4, 0xb8f5ff, 0.42 * alpha);
      this.scorchGraphics.strokeEllipse(fr.x, fr.y, curR * 1.92, curR * 1.08);

      // Dendritic branching fractal ice veins radiating from the center
      for (let b = 0; b < fr.branches; b++) {
        const a = fr.seed + (Math.PI * 2 * b) / fr.branches + Math.sin(b * 2.3 + fr.seed) * 0.14;
        const len = curR * (0.72 + ((b * 37) % 10) * 0.032);
        const ex = fr.x + Math.cos(a) * len;
        const ey = fr.y + Math.sin(a) * len * 0.56;
        const mx = fr.x + Math.cos(a) * len * 0.55;
        const my = fr.y + Math.sin(a) * len * 0.55 * 0.56;

        this.scorchGraphics.lineStyle(1.7, 0xe0fbff, 0.62 * alpha);
        this.scorchGraphics.beginPath();
        this.scorchGraphics.moveTo(fr.x, fr.y);
        this.scorchGraphics.lineTo(ex, ey);
        this.scorchGraphics.strokePath();

        // Two dendritic side crystal barbs per frost vein
        const barbLen = len * 0.32;
        for (const side of [-1, 1]) {
          const ba = a + side * 0.56;
          this.scorchGraphics.lineStyle(1.15, 0xa5f3fc, 0.54 * alpha);
          this.scorchGraphics.beginPath();
          this.scorchGraphics.moveTo(mx, my);
          this.scorchGraphics.lineTo(mx + Math.cos(ba) * barbLen, my + Math.sin(ba) * barbLen * 0.56);
          this.scorchGraphics.strokePath();
        }
      }
    }

    for (let i = this.deathDebris.length - 1; i >= 0; i--) {
      const d = this.deathDebris[i];
      d.life -= realDt;
      if (d.life <= 0) {
        this.deathDebris.splice(i, 1);
        continue;
      }
      if (d.y < d.groundY || d.vy < 0) {
        d.vy += 260 * realDt;
        d.x += d.vx * realDt;
        d.y += d.vy * realDt;
        d.angle += d.vAngle * realDt;
        if (d.y >= d.groundY) {
          d.y = d.groundY;
          d.vy = -d.vy * 0.28;
          d.vx *= 0.45;
          d.vAngle *= 0.4;
          if (Math.abs(d.vy) < 12) {
            d.vy = 0;
            d.vx = 0;
            d.vAngle = 0;
          }
        }
      }
      const alpha = Math.min(1, d.life / 0.65);
      this.drawDebrisItem(d, alpha);
    }

    for (let i = this.blastSprites.length - 1; i >= 0; i--) {
      const b = this.blastSprites[i];
      b.life -= realDt;
      if (b.life <= 0) {
        b.sprite.setVisible(false).clearTint();
        this.blastSpritePool.push(b.sprite);
        this.blastSprites.splice(i, 1);
        continue;
      }
      const t = 1 - b.life / b.maxLife;
      const pop =
        t < 0.28
          ? b.startScale + (b.peakScale - b.startScale) * (t / 0.28)
          : b.peakScale * (1 + (t - 0.28) * 0.16);
      const alpha = t < 0.4 ? 1 : Math.max(0, 1 - (t - 0.4) / 0.6);
      b.sprite.setScale(pop);
      b.sprite.setAlpha(alpha);
      b.sprite.angle += b.spin * realDt;
    }

    this.fxGraphics.clear();

    // Tower / Hero Upgrade Ascension Beams!
    for (let i = this.upgradeBeams.length - 1; i >= 0; i--) {
      const bm = this.upgradeBeams[i];
      bm.life -= realDt;
      if (bm.life <= 0) {
        this.upgradeBeams.splice(i, 1);
        continue;
      }
      const p = 1 - bm.life / bm.maxLife;
      const alpha = Math.sin(p * Math.PI);
      const curW = bm.width * (1 - p * 0.42);
      const curH = bm.height * (0.65 + p * 0.45);
      // Outer colored beam
      this.fxGraphics.fillStyle(bm.color, alpha * 0.34);
      this.fxGraphics.fillRect(bm.x - curW * 0.5, bm.y - curH, curW, curH);
      // Bright white-gold core pillar
      this.fxGraphics.fillStyle(0xfffbe0, alpha * 0.52);
      this.fxGraphics.fillRect(bm.x - curW * 0.22, bm.y - curH * 0.92, curW * 0.44, curH * 0.92);
      // Rising energy halo ring climbing up the beam
      const ringY = bm.y - p * curH * 0.85;
      this.fxGraphics.lineStyle(3, 0xfff5b8, alpha * 0.92);
      this.fxGraphics.strokeEllipse(bm.x, ringY, curW * 1.15, curW * 0.42);
    }

    // Dual-Sword Savage Blow slash streaks!
    for (let i = this.slashStreaks.length - 1; i >= 0; i--) {
      const sl = this.slashStreaks[i];
      sl.life -= realDt;
      if (sl.life <= 0) {
        this.slashStreaks.splice(i, 1);
        continue;
      }
      const alpha = sl.life / sl.maxLife;
      const cos = Math.cos(sl.angle);
      const sin = Math.sin(sl.angle);
      const half = sl.length * 0.5;
      this.fxGraphics.lineStyle(5 * alpha, sl.color, alpha * 0.65);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(sl.x - cos * half, sl.y - sin * half);
      this.fxGraphics.lineTo(sl.x + cos * half, sl.y + sin * half);
      this.fxGraphics.strokePath();
      this.fxGraphics.lineStyle(2.4 * alpha, 0xffffff, alpha);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(sl.x - cos * half * 0.85, sl.y - sin * half * 0.85);
      this.fxGraphics.lineTo(sl.x + cos * half * 0.85, sl.y + sin * half * 0.85);
      this.fxGraphics.strokePath();
    }

    // Animated Hero Weapon Slash & Throwing-Hand Whip Arcs (tapered leading-edge motion smears!)
    for (let i = this.heroWeaponArcs.length - 1; i >= 0; i--) {
      const a = this.heroWeaponArcs[i];
      a.life -= realDt;
      if (a.life <= 0) {
        swapRemove(this.heroWeaponArcs, i);
        continue;
      }
      const p = 1 - a.life / a.maxLife;
      const alpha = Math.pow(1 - p, 0.72);
      // Leading head whips across span quickly (0..0.42), trailing tail sweeps behind (0.12..1.0)!
      const headT = Math.min(1, p / 0.42);
      const tailT = Math.max(0, (p - 0.1) / 0.9);
      const easeHead = 1 - Math.pow(1 - headT, 3);
      const easeTail = tailT * tailT;
      if (easeHead <= easeTail + 0.02) continue;

      const startBase = a.centerAngle - a.dir * a.span * 0.5;
      const segs = 10;
      const curR = a.radius * (0.86 + p * 0.22);

      // Draw tapered glowing outer smear & bright razor white inner edge
      for (let pass = 0; pass < 2; pass++) {
        const isCore = pass === 1;
        for (let s = 0; s < segs; s++) {
          const f0 = easeTail + (easeHead - easeTail) * (s / segs);
          const f1 = easeTail + (easeHead - easeTail) * ((s + 1) / segs);
          const taper = Math.sin((s + 0.5) / segs * Math.PI); // thick in middle, razor-sharp tips!
          const a0 = startBase + a.dir * a.span * f0;
          const a1 = startBase + a.dir * a.span * f1;
          const rOff = isCore ? curR * 1.03 : curR;
          const w = (isCore ? a.thickness * 0.42 : a.thickness) * (0.28 + 0.85 * taper) * (1 - p * 0.35);
          this.fxGraphics.lineStyle(w, isCore ? a.coreColor : a.color, alpha * (isCore ? 0.96 : 0.65));
          this.fxGraphics.beginPath();
          this.fxGraphics.moveTo(a.x + Math.cos(a0) * rOff, a.y + Math.sin(a0) * rOff);
          this.fxGraphics.lineTo(a.x + Math.cos(a1) * rOff, a.y + Math.sin(a1) * rOff);
          this.fxGraphics.strokePath();
        }
      }
    }

    // Polearm Halberd sweeping crescent arcs!
    for (let i = this.polearmArcs.length - 1; i >= 0; i--) {
      const pa = this.polearmArcs[i];
      pa.life -= realDt;
      if (pa.life <= 0) {
        this.polearmArcs.splice(i, 1);
        continue;
      }
      const p = 1 - pa.life / pa.maxLife;
      const alpha = (1 - p) * 0.95;
      const startA = pa.facing > 0 ? -Math.PI * 0.68 : Math.PI * 0.32;
      const endA = pa.facing > 0 ? Math.PI * 0.68 : Math.PI * 1.68;
      const curR = pa.radius * (0.72 + p * 0.32);
      this.fxGraphics.lineStyle(11 * (1 - p * 0.4), 0x38bdf8, alpha * 0.45);
      this.fxGraphics.beginPath();
      this.fxGraphics.arc(pa.x, pa.y, curR, startA, endA);
      this.fxGraphics.strokePath();
      this.fxGraphics.lineStyle(5 * (1 - p * 0.35), 0xe0f2fe, alpha);
      this.fxGraphics.beginPath();
      this.fxGraphics.arc(pa.x, pa.y, curR * 0.94, startA, endA);
      this.fxGraphics.strokePath();
    }

    // Gathering Sky Tempest & Storm Archmage Thundercloud Vortices!
    for (let i = this.thunderclouds.length - 1; i >= 0; i--) {
      const tc = this.thunderclouds[i];
      tc.life -= realDt;
      if (tc.life <= 0) {
        this.thunderclouds.splice(i, 1);
        continue;
      }
      const p = 1 - tc.life / tc.maxLife;
      const alpha = Math.sin(Math.min(1, p * 4.5) * Math.PI * 0.5) * Math.min(1, (1 - p) * 2.2);
      const flash = Math.sin(this.fxTimeSec * 42 + tc.seed) > 0.35 ? 1 : 0.35;
      const r = tc.radius * (0.85 + p * 0.25);

      // Swirling layered dark-indigo storm cloud silhouette
      this.fxGraphics.fillStyle(0x0f172a, 0.55 * alpha);
      this.fxGraphics.fillEllipse(tc.x, tc.y, r * 2.2, r * 0.92);
      this.fxGraphics.fillStyle(0x1e293b, 0.58 * alpha);
      this.fxGraphics.fillEllipse(tc.x - r * 0.48, tc.y + 4, r * 1.15, r * 0.62);
      this.fxGraphics.fillEllipse(tc.x + r * 0.46, tc.y + 3, r * 1.18, r * 0.6);

      // Internal illuminated sheet-lightning veins glowing through the cloud belly
      this.fxGraphics.fillStyle(0x60a5fa, 0.34 * alpha * flash);
      this.fxGraphics.fillEllipse(tc.x, tc.y + 5, r * 1.35, r * 0.44);
      this.fxGraphics.lineStyle(2.0, 0xe0f2fe, 0.72 * alpha * flash);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(tc.x - r * 0.55, tc.y + 4);
      this.fxGraphics.lineTo(tc.x - r * 0.15, tc.y - 4);
      this.fxGraphics.lineTo(tc.x + r * 0.18, tc.y + 7);
      this.fxGraphics.lineTo(tc.x + r * 0.52, tc.y - 1);
      this.fxGraphics.strokePath();
    }

    // Fractal Crackling Chain Lightning Arcs & Storm Thunderbolts (live sub-frame re-jitter)!
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const bolt = this.lightningBolts[i];
      bolt.life -= realDt;
      if (bolt.life <= 0) {
        this.lightningBolts.splice(i, 1);
        continue;
      }
      const norm = bolt.life / bolt.maxLife;
      const isLv4 = bolt.level >= 4;

      // Live crackling re-jitter every ~48ms so bolts visibly writhe & snap!
      bolt.rejitterTimer -= realDt;
      if (bolt.rejitterTimer <= 0 && norm > 0.18) {
        bolt.rejitterTimer = 0.048;
        const roughScale = 0.65 + norm * 0.35;
        bolt.segments = bolt.anchors.map(([a, b]) =>
          this.buildFractalBolt(a, b, isLv4 ? 4 : 3, (isLv4 ? 0.24 : 0.19) * roughScale),
        );
        bolt.branches = [];
        for (const seg of bolt.segments) {
          bolt.branches.push(...this.buildLightningBranches(seg, isLv4 ? 3 : 2, isLv4 ? 44 : 24));
        }
        if (bolt.skyAnchor) {
          bolt.skyStrike = this.buildFractalBolt(bolt.skyAnchor[0], bolt.skyAnchor[1], 4, 0.22 * roughScale);
          bolt.skyBranches = this.buildLightningBranches(bolt.skyStrike, 4, 58);
        }
      }

      const flicker = norm > 0.35 ? (Math.sin(bolt.life * 95 + i) > -0.4 ? 1 : 0.62) : 1;
      const alpha = Math.min(1, norm * 1.55) * flicker;

      // Level 4 / Sky Tempest vertical thunderbolt pillar striking from the storm clouds!
      if (bolt.skyStrike && bolt.skyStrike.length >= 2) {
        const skyPts = bolt.skyStrike;
        this.fxGraphics.lineStyle(24, 0x3b82f6, alpha * 0.26);
        this.fxGraphics.beginPath();
        skyPts.forEach((pt, idx) => (idx === 0 ? this.fxGraphics.moveTo(pt.x, pt.y) : this.fxGraphics.lineTo(pt.x, pt.y)));
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(11.5, 0x7dd3fc, alpha * 0.78);
        this.fxGraphics.beginPath();
        skyPts.forEach((pt, idx) => (idx === 0 ? this.fxGraphics.moveTo(pt.x, pt.y) : this.fxGraphics.lineTo(pt.x, pt.y)));
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(4.5, 0xffffff, alpha);
        this.fxGraphics.beginPath();
        skyPts.forEach((pt, idx) => (idx === 0 ? this.fxGraphics.moveTo(pt.x, pt.y) : this.fxGraphics.lineTo(pt.x, pt.y)));
        this.fxGraphics.strokePath();

        // Dramatic forked side tendrils erupting from the sky thunderbolt
        if (bolt.skyBranches) {
          for (const sbr of bolt.skyBranches) {
            this.fxGraphics.lineStyle(5.2, 0x60a5fa, alpha * 0.45);
            this.fxGraphics.beginPath();
            sbr.forEach((pt, idx) => (idx === 0 ? this.fxGraphics.moveTo(pt.x, pt.y) : this.fxGraphics.lineTo(pt.x, pt.y)));
            this.fxGraphics.strokePath();
            this.fxGraphics.lineStyle(2.1, 0xffffff, alpha * 0.92);
            this.fxGraphics.beginPath();
            sbr.forEach((pt, idx) => (idx === 0 ? this.fxGraphics.moveTo(pt.x, pt.y) : this.fxGraphics.lineTo(pt.x, pt.y)));
            this.fxGraphics.strokePath();
          }
        }

        const strikeEnd = skyPts[skyPts.length - 1];
        this.fxGraphics.fillStyle(0x93c5fd, alpha * 0.55);
        this.fxGraphics.fillCircle(strikeEnd.x, strikeEnd.y, 24);
        this.fxGraphics.fillStyle(0xffffff, alpha * 0.96);
        this.fxGraphics.fillCircle(strikeEnd.x, strikeEnd.y, 10);
      }

      // Main chained arcs (3-pass outer plasma halo + mid electric corona + razor white-hot filament)
      for (const seg of bolt.segments) {
        this.fxGraphics.lineStyle(isLv4 ? 15 : 9.5, isLv4 ? 0x3b82f6 : 0x9333ea, alpha * (isLv4 ? 0.36 : 0.34));
        this.fxGraphics.beginPath();
        seg.forEach((pt, idx) => {
          if (idx === 0) this.fxGraphics.moveTo(pt.x, pt.y);
          else this.fxGraphics.lineTo(pt.x, pt.y);
        });
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(isLv4 ? 6.8 : 4.2, isLv4 ? 0x93c5fd : 0xe879f9, alpha * 0.92);
        this.fxGraphics.beginPath();
        seg.forEach((pt, idx) => {
          if (idx === 0) this.fxGraphics.moveTo(pt.x, pt.y);
          else this.fxGraphics.lineTo(pt.x, pt.y);
        });
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(isLv4 ? 3.2 : 2.1, 0xffffff, alpha);
        this.fxGraphics.beginPath();
        seg.forEach((pt, idx) => {
          if (idx === 0) this.fxGraphics.moveTo(pt.x, pt.y);
          else this.fxGraphics.lineTo(pt.x, pt.y);
        });
        this.fxGraphics.strokePath();

        const end = seg[seg.length - 1];
        this.fxGraphics.fillStyle(isLv4 ? 0x93c5fd : 0xf5d0fe, alpha * 0.92);
        this.fxGraphics.fillCircle(end.x, end.y, isLv4 ? 11.5 : 7);
        this.fxGraphics.fillStyle(0xffffff, alpha);
        this.fxGraphics.fillCircle(end.x, end.y, isLv4 ? 5.2 : 3.2);
      }

      // Forked crackling stepped-leader lightning branches!
      for (const br of bolt.branches) {
        this.fxGraphics.lineStyle(isLv4 ? 4.4 : 2.8, isLv4 ? 0x7dd3fc : 0xd8b4fe, alpha * 0.68);
        this.fxGraphics.beginPath();
        br.forEach((pt, idx) => (idx === 0 ? this.fxGraphics.moveTo(pt.x, pt.y) : this.fxGraphics.lineTo(pt.x, pt.y)));
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(isLv4 ? 1.8 : 1.15, 0xffffff, alpha * 0.92);
        this.fxGraphics.beginPath();
        br.forEach((pt, idx) => (idx === 0 ? this.fxGraphics.moveTo(pt.x, pt.y) : this.fxGraphics.lineTo(pt.x, pt.y)));
        this.fxGraphics.strokePath();
      }
    }

    // Roaring Dragon Fire Breath cones!
    for (let i = this.dragonBreaths.length - 1; i >= 0; i--) {
      const db = this.dragonBreaths[i];
      db.life -= realDt;
      if (db.life <= 0) {
        this.dragonBreaths.splice(i, 1);
        continue;
      }
      const p = 1 - db.life / db.maxLife;
      const alpha = Math.sin(p * Math.PI);
      const dx = db.toX - db.fromX;
      const dy = db.toY - db.fromY;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const px = -dy / dist;
      const py = dx / dist;
      const halfSpread = db.radius * (0.48 + p * 0.34);

      const outerCol = db.isVoid ? 0x9333ea : 0xe84118;
      const midCol = db.isVoid ? 0xe879f9 : 0xff9f1a;
      const coreCol = db.isVoid ? 0xfef08a : 0xfff5b8;

      // Wide outer flame cone
      this.fxGraphics.fillStyle(outerCol, alpha * 0.56);
      this.fxGraphics.fillTriangle(
        db.fromX,
        db.fromY,
        db.toX + px * halfSpread,
        db.toY + py * halfSpread,
        db.toX - px * halfSpread,
        db.toY - py * halfSpread,
      );
      // Hot mid flame stream
      this.fxGraphics.fillStyle(midCol, alpha * 0.72);
      this.fxGraphics.fillTriangle(
        db.fromX,
        db.fromY,
        db.toX + px * (halfSpread * 0.55),
        db.toY + py * (halfSpread * 0.55),
        db.toX - px * (halfSpread * 0.55),
        db.toY - py * (halfSpread * 0.55),
      );
      // Blazing white-gold throat jet
      this.fxGraphics.lineStyle(5 * alpha, coreCol, alpha * 0.92);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(db.fromX, db.fromY);
      this.fxGraphics.lineTo(db.toX, db.toY);
      this.fxGraphics.strokePath();

      // Scorching ground flame splash
      this.fxGraphics.fillStyle(outerCol, alpha * 0.38);
      this.fxGraphics.fillEllipse(db.toX, db.toY + 4, db.radius * 1.8, db.radius * 0.95);
    }

    // Flyer / Caster ranged attack bolts against infantry!
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const eb = this.enemyBolts[i];
      eb.life -= realDt;
      if (eb.life <= 0) {
        this.enemyBolts.splice(i, 1);
        continue;
      }
      const alpha = eb.life / eb.maxLife;
      this.fxGraphics.lineStyle(4.5 * alpha, eb.color, alpha * 0.72);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(eb.fromX, eb.fromY);
      this.fxGraphics.lineTo(eb.toX, eb.toY);
      this.fxGraphics.strokePath();
      this.fxGraphics.lineStyle(2 * alpha, 0xffffff, alpha);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(eb.fromX, eb.fromY);
      this.fxGraphics.lineTo(eb.toX, eb.toY);
      this.fxGraphics.strokePath();
    }

    // Archer Lv.5 Knockback Windblast sweeping gale arcs & push trails!
    for (let i = this.windblasts.length - 1; i >= 0; i--) {
      const wb = this.windblasts[i];
      wb.life -= realDt;
      if (wb.life <= 0) {
        this.windblasts.splice(i, 1);
        continue;
      }
      const p = 1 - wb.life / wb.maxLife;
      const easeOut = 1 - Math.pow(1 - p, 2.2);
      const alpha = (1 - p) * 0.95;
      const halfCone = 0.62;

      // Three cascading curved wind-crescent shockwaves blasting outward
      for (let w = 0; w < 3; w++) {
        const waveP = Math.max(0, Math.min(1, easeOut * 1.15 - w * 0.16));
        if (waveP <= 0.02) continue;
        const r = 24 + wb.range * 0.88 * waveP;
        const wAlpha = alpha * (1 - w * 0.22);
        const startA = wb.angle - halfCone * (0.75 + waveP * 0.3);
        const endA = wb.angle + halfCone * (0.75 + waveP * 0.3);

        // Outer translucent emerald-cyan gust ribbon
        this.fxGraphics.lineStyle((16 - w * 3) * (1 - p * 0.35), 0x34d399, wAlpha * 0.32);
        this.fxGraphics.beginPath();
        this.fxGraphics.arc(wb.fromX, wb.fromY, r, startA, endA);
        this.fxGraphics.strokePath();

        // Mid sky-cyan wind edge
        this.fxGraphics.lineStyle((7.5 - w * 1.5) * (1 - p * 0.3), 0x7dd3fc, wAlpha * 0.72);
        this.fxGraphics.beginPath();
        this.fxGraphics.arc(wb.fromX, wb.fromY, r + 3, startA + 0.08, endA - 0.08);
        this.fxGraphics.strokePath();

        // Sharp white leading gale crest
        this.fxGraphics.lineStyle((3.4 - w * 0.7) * (1 - p * 0.2), 0xffffff, wAlpha);
        this.fxGraphics.beginPath();
        this.fxGraphics.arc(wb.fromX, wb.fromY, r + 5, startA + 0.14, endA - 0.14);
        this.fxGraphics.strokePath();
      }

      // Billowing high-speed gale streamlines inside the blast cone
      for (let s = -2; s <= 2; s++) {
        const sa = wb.angle + s * 0.24;
        const d0 = 18 + wb.range * 0.35 * easeOut;
        const d1 = Math.min(wb.range * 0.96, d0 + 62 + (1 - Math.abs(s) * 0.18) * 38);
        this.fxGraphics.lineStyle(2.4, s % 2 === 0 ? 0xffffff : 0xa7f3d0, alpha * 0.85);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(wb.fromX + Math.cos(sa) * d0, wb.fromY + Math.sin(sa) * d0);
        this.fxGraphics.lineTo(wb.fromX + Math.cos(sa) * d1, wb.fromY + Math.sin(sa) * d1);
        this.fxGraphics.strokePath();
      }

      // Luminous wind push trails showing each enemy flung backwards!
      for (const pt of wb.pushedTargets) {
        this.fxGraphics.lineStyle(7 * alpha, 0x6ee7b7, alpha * 0.35);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(pt.fromX, pt.fromY - 8);
        this.fxGraphics.lineTo(pt.toX, pt.toY - 8);
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(2.8 * alpha, 0xffffff, alpha * 0.92);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(pt.fromX, pt.fromY - 8);
        this.fxGraphics.lineTo(pt.toX, pt.toY - 8);
        this.fxGraphics.strokePath();

        // Swirling wind halo around the knocked-back enemy
        this.fxGraphics.lineStyle(2.2, 0xd1fae5, alpha * 0.85);
        this.fxGraphics.strokeEllipse(pt.toX, pt.toY - 4, 34 * (0.7 + easeOut * 0.45), 16 * (0.7 + easeOut * 0.45));
      }
    }

    for (let i = this.frostNovas.length - 1; i >= 0; i--) {
      const fn = this.frostNovas[i];
      fn.life -= realDt;
      if (fn.life <= 0) {
        this.frostNovas.splice(i, 1);
        continue;
      }
      const p = 1 - fn.life / fn.maxLife;
      const curR = 16 + (fn.maxRadius - 16) * (1 - Math.pow(1 - p, 2));
      const alpha = (1 - p) * 0.92;
      this.fxGraphics.fillStyle(0x6be8ff, (1 - p) * 0.24);
      this.fxGraphics.fillCircle(fn.x, fn.y, curR);
      this.fxGraphics.lineStyle(4.5 * (1 - p * 0.4), 0xb8f5ff, alpha);
      this.fxGraphics.strokeCircle(fn.x, fn.y, curR);
      this.fxGraphics.lineStyle(2.5, 0x4cc9f0, alpha * 0.85);
      this.fxGraphics.strokeCircle(fn.x, fn.y, curR * 0.72);

      for (let s = 0; s < fn.spikes; s++) {
        const a = (Math.PI * 2 * s) / fn.spikes + p * 0.35;
        const inner = curR * 0.76;
        const outer = curR + 12 * (1 - p * 0.5);
        const side = 0.08;
        this.fxGraphics.fillStyle(0xe0fbff, alpha * 0.9);
        this.fxGraphics.fillTriangle(
          fn.x + Math.cos(a) * outer,
          fn.y + Math.sin(a) * outer,
          fn.x + Math.cos(a - side) * inner,
          fn.y + Math.sin(a - side) * inner,
          fn.x + Math.cos(a + side) * inner,
          fn.y + Math.sin(a + side) * inner,
        );
      }
    }

    // Tumbling faceted ice-shatter debris with realistic gravity, bounce & specular crystal glint!
    for (let i = this.iceShards.length - 1; i >= 0; i--) {
      const sh = this.iceShards[i];
      sh.life -= realDt;
      if (sh.life <= 0) {
        this.iceShards.splice(i, 1);
        continue;
      }
      if (sh.y < sh.groundY || sh.vy < 0) {
        sh.vy += 290 * realDt;
        sh.x += sh.vx * realDt;
        sh.y += sh.vy * realDt;
        sh.angle += sh.vAngle * realDt;
        if (sh.y >= sh.groundY) {
          sh.y = sh.groundY;
          sh.vy = -sh.vy * 0.34;
          sh.vx *= 0.56;
          sh.vAngle *= 0.45;
          if (Math.abs(sh.vy) < 16) {
            sh.vy = 0;
            sh.vx *= 0.72;
            sh.vAngle = 0;
          }
        }
      }
      const alpha = Math.min(1, (sh.life / 0.35));
      const cos = Math.cos(sh.angle);
      const sin = Math.sin(sh.angle);
      const s = sh.size;
      // Sharp diamond-shard crystal polygon
      const tx = sh.x + cos * s * 1.35;
      const ty = sh.y + sin * s * 1.35;
      const bx = sh.x - cos * s * 0.95;
      const by = sh.y - sin * s * 0.95;
      const lx = sh.x - sin * s * 0.58;
      const ly = sh.y + cos * s * 0.58;
      const rx = sh.x + sin * s * 0.58;
      const ry = sh.y - cos * s * 0.58;

      this.fxGraphics.fillStyle(sh.bright ? 0xa5f3fc : 0x38bdf8, 0.82 * alpha);
      this.fxGraphics.fillTriangle(tx, ty, lx, ly, bx, by);
      this.fxGraphics.fillStyle(sh.bright ? 0xffffff : 0xdbf8ff, 0.9 * alpha);
      this.fxGraphics.fillTriangle(tx, ty, rx, ry, bx, by);
      this.fxGraphics.lineStyle(1.1, 0xffffff, 0.85 * alpha);
      this.fxGraphics.beginPath();
      this.fxGraphics.moveTo(tx, ty);
      this.fxGraphics.lineTo(rx, ry);
      this.fxGraphics.lineTo(bx, by);
      this.fxGraphics.strokePath();
    }

    for (let i = this.deathPuffs.length - 1; i >= 0; i--) {
      const pf = this.deathPuffs[i];
      pf.life -= realDt;
      if (pf.life <= 0) {
        this.deathPuffs.splice(i, 1);
        continue;
      }
      pf.x += pf.vx * realDt;
      pf.y += pf.vy * realDt;
      pf.vx *= 0.94;
      pf.vy *= 0.94;
      const t = 1 - pf.life / pf.maxLife;
      const r = pf.radius + (pf.maxRadius - pf.radius) * t;
      this.fxGraphics.fillStyle(pf.color, (1 - t) * 0.68);
      this.fxGraphics.fillCircle(pf.x, pf.y, r);
    }

    for (let i = this.lineBeams.length - 1; i >= 0; i--) {
      const lb = this.lineBeams[i];
      lb.life -= realDt;
      if (lb.life <= 0) {
        this.lineBeams.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, lb.life / lb.maxLife);
      const prog = 1 - alpha;
      const cos = Math.cos(lb.angle);
      const sin = Math.sin(lb.angle);
      const perpX = -sin;
      const perpY = cos;
      const curLen = lb.length * Math.min(1, 0.35 + prog * 1.8);
      const endX = lb.fromX + cos * curLen;
      const endY = lb.fromY + sin * curLen;

      if (lb.kind === 'earthshatter') {
        // Jagged seismic ground fissure + molten shockwave trench!
        this.fxGraphics.lineStyle(lb.width * 0.55 * alpha, 0x78350f, alpha * 0.45);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(lb.fromX, lb.fromY);
        this.fxGraphics.lineTo(endX, endY);
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(10 * alpha, 0xf59e0b, alpha * 0.85);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(lb.fromX, lb.fromY);
        for (let s = 1; s <= 7; s++) {
          const t = s / 7;
          const jag = s === 7 ? 0 : (s % 2 === 0 ? 1 : -1) * 11;
          this.fxGraphics.lineTo(lb.fromX + cos * curLen * t + perpX * jag, lb.fromY + sin * curLen * t + perpY * jag);
        }
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(4 * alpha, 0xfef08a, alpha);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(lb.fromX, lb.fromY);
        this.fxGraphics.lineTo(endX, endY);
        this.fxGraphics.strokePath();
      } else {
        // Giant Piercing Spear / Shadow Spear flying in a blazing straight line!
        const outerCol = lb.kind === 'shadow_spear' ? 0x9333ea : 0x0284c7;
        const innerCol = lb.kind === 'shadow_spear' ? 0xe9d5ff : 0x7dd3fc;
        this.fxGraphics.lineStyle(18 * alpha, outerCol, alpha * 0.42);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(lb.fromX, lb.fromY);
        this.fxGraphics.lineTo(endX, endY);
        this.fxGraphics.strokePath();

        this.fxGraphics.lineStyle(7 * alpha, innerCol, alpha * 0.92);
        this.fxGraphics.beginPath();
        this.fxGraphics.moveTo(lb.fromX, lb.fromY);
        this.fxGraphics.lineTo(endX, endY);
        this.fxGraphics.strokePath();

        // Giant glowing spearhead at leading tip!
        const tipX = endX + cos * 26;
        const tipY = endY + sin * 26;
        const bL = { x: endX - cos * 16 + perpX * 14, y: endY - sin * 16 + perpY * 14 };
        const bR = { x: endX - cos * 16 - perpX * 14, y: endY - sin * 16 - perpY * 14 };
        this.fxGraphics.fillStyle(0xffffff, alpha);
        this.fxGraphics.fillTriangle(tipX, tipY, bL.x, bL.y, bR.x, bR.y);
      }
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= realDt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      const curR = sw.radius + (sw.maxRadius - sw.radius) * progress;
      const alpha = (1 - progress) * 0.9;
      this.fxGraphics.lineStyle(sw.lineWidth * (1 - progress * 0.5), sw.color, alpha);
      this.fxGraphics.strokeCircle(sw.x, sw.y, curR);
      if (progress < 0.35) {
        this.fxGraphics.fillStyle(sw.color, (0.35 - progress) * 0.6);
        this.fxGraphics.fillCircle(sw.x, sw.y, curR * 0.65);
      }
    }

    // Update pooled Additive (glow/flame/frost/plasma) & Normal (smoke/cold mist) volumetric sprites!
    const stepPool = (pool: VolumetricSprite[]) => {
      for (const s of pool) {
        if (!s.active) continue;
        s.life -= realDt;
        if (s.life <= 0) {
          s.active = false;
          s.sprite.setVisible(false);
          continue;
        }
        const t = 1 - s.life / s.maxLife;
        s.vy += s.gravity * realDt;
        const dragStep = Math.pow(s.drag, realDt * 60);
        s.vx *= dragStep;
        s.vy *= dragStep;
        const sway = s.swayAmp > 0 ? Math.sin(this.fxTimeSec * s.swayFreq + s.swayPhase) * s.swayAmp * realDt : 0;
        s.x += s.vx * realDt + sway;
        s.y += s.vy * realDt;
        s.angle += s.vAngle * realDt;

        const curScale = s.startScale + (s.endScale - s.startScale) * t;
        // Soft fade-in on first 14%, smooth fade-out over the remaining lifetime
        const alphaEnv = t < 0.14 ? t / 0.14 : Math.pow(1 - (t - 0.14) / 0.86, 1.35);
        s.sprite.setPosition(s.x, s.y);
        s.sprite.setScale(curScale);
        s.sprite.setAngle(s.angle);
        s.sprite.setAlpha(s.startAlpha * Math.max(0, Math.min(1, alphaEnv)));
        if (s.fireRamp) {
          s.sprite.setTint(sampleFireColor(t));
        }
      }
    };
    stepPool(this.vaporPool);
    stepPool(this.additivePool);

    // Enforce soft particle cap scaled by quality preset and render via pooled atlas sprites (1 GPU batch!)
    const maxParticles = Math.round(320 * this.qualityMult);
    if (this.particles.length > maxParticles) {
      this.particles.splice(0, this.particles.length - maxParticles);
    }
    let sparkIdx = 0;
    const sparkBase = 1 / (9 * RENDER_DPR);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= realDt;
      if (p.life <= 0) {
        swapRemove(this.particles, i);
        continue;
      }
      p.vy += p.gravity * realDt;
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      const alpha = Math.min(1, p.life / p.maxLife);
      const radius = p.size * (0.4 + 0.6 * alpha);

      let spr = this.sparkSpritePool[sparkIdx];
      if (!spr) {
        spr = this.scene.add
          .image(p.x, p.y, VFX_ATLAS_KEY, VFX_FRAME.SPARK_DOT)
          .setOrigin(0.5)
          .setDepth(35.5);
        this.sparkSpritePool.push(spr);
      }
      spr
        .setPosition(p.x, p.y)
        .setTint(p.color)
        .setScale(radius * sparkBase)
        .setAlpha(alpha)
        .setVisible(true);
      sparkIdx++;
    }
    for (let i = sparkIdx; i < this.sparkSpritePool.length; i++) {
      if (this.sparkSpritePool[i].visible) this.sparkSpritePool[i].setVisible(false);
    }
  }

  private drawDebrisItem(d: DeathDebris, alpha: number): void {
    const g = this.scorchGraphics;
    const s = d.scale;
    if (d.kind === 'skull') {
      g.fillStyle(0xefe7d3, alpha);
      g.fillCircle(d.x, d.y, 4.2 * s);
      g.fillRect(d.x - 2.2 * s, d.y + 2 * s, 4.4 * s, 2.2 * s);
      g.fillStyle(0x26211e, alpha);
      g.fillCircle(d.x - 1.4 * s, d.y - 0.3 * s, 1 * s);
      g.fillCircle(d.x + 1.4 * s, d.y - 0.3 * s, 1 * s);
    } else if (d.kind === 'plate') {
      const cos = Math.cos(d.angle);
      const sin = Math.sin(d.angle);
      g.lineStyle(3.2 * s, 0xa8b5c2, alpha);
      g.beginPath();
      g.moveTo(d.x - cos * 5 * s, d.y - sin * 5 * s);
      g.lineTo(d.x + cos * 5 * s, d.y + sin * 5 * s);
      g.strokePath();
    } else {
      const cos = Math.cos(d.angle);
      const sin = Math.sin(d.angle);
      const x1 = d.x - cos * 4.5 * s;
      const y1 = d.y - sin * 4.5 * s;
      const x2 = d.x + cos * 4.5 * s;
      const y2 = d.y + sin * 4.5 * s;
      g.lineStyle(2.2 * s, 0xf2ebd9, alpha);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.strokePath();
      g.fillStyle(0xf2ebd9, alpha);
      g.fillCircle(x1, y1, 1.8 * s);
      g.fillCircle(x2, y2, 1.8 * s);
    }
  }

  destroy(): void {
    for (const l of this.labelPool) l.text.destroy();
    for (const d of this.damagePool) {
      for (const spr of d.sprites) spr.destroy();
    }
    for (const b of this.blastSprites) b.sprite.destroy();
    for (const c of this.corpses) c.sprite.destroy();
    for (const bp of this.bloodPools) bp.sprite.destroy();
    for (const sc of this.scorches) sc.sprite.destroy();
    for (const s of this.blastSpritePool) s.destroy();
    for (const s of this.corpseSpritePool) s.destroy();
    for (const s of this.decalSpritePool) s.destroy();
    for (const s of this.sparkSpritePool) s.destroy();
    this.blastSpritePool = [];
    this.corpseSpritePool = [];
    this.decalSpritePool = [];
    this.sparkSpritePool = [];
    for (const s of this.additivePool) s.sprite.destroy();
    for (const s of this.vaporPool) s.sprite.destroy();
    this.labelPool = [];
    this.damagePool = [];
    this.damageStacks.clear();
    this.additivePool = [];
    this.vaporPool = [];
    this.blastSprites = [];
    this.corpses = [];
    this.bloodPools = [];
    this.particles = [];
    this.deathPuffs = [];
    this.deathDebris = [];
    this.shockwaves = [];
    this.upgradeBeams = [];
    this.slashStreaks = [];
    this.polearmArcs = [];
    this.heroWeaponArcs = [];
    this.frostNovas = [];
    this.lightningBolts = [];
    this.dragonBreaths = [];
    this.enemyBolts = [];
    this.windblasts = [];
    this.lineBeams = [];
    this.scorches = [];
    this.ionizedScorches = [];
    this.thunderclouds = [];
    this.frostRimes = [];
    this.iceShards = [];
  }
}
