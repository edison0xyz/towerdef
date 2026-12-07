import Phaser from 'phaser';
import type { DamageType, EnemyType, Vec2 } from '../rules/types.ts';
import { getCameraBaseScroll, RENDER_DPR, uiTextStyle } from '../ui/typography.ts';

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

interface ScorchMark {
  x: number;
  y: number;
  radius: number;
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
  segments: Vec2[][];
  life: number;
  maxLife: number;
  level: number;
}

interface FloatingLabel {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
  active: boolean;
}

interface CritPopupSlot {
  texKey: string;
  canvasTex: Phaser.Textures.CanvasTexture;
  image: Phaser.GameObjects.Image;
  vy: number;
  life: number;
  maxLife: number;
  baseScale: number;
  active: boolean;
}

const MAX_POOLED_LABELS = 64;
const MAX_POOLED_CRITS = 18;
const CRIT_CANVAS_W = 164;
const CRIT_CANVAS_H = 68;

export class EffectsManager {
  private scene: Phaser.Scene;
  private scorchGraphics: Phaser.GameObjects.Graphics;
  private fxGraphics: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private deathPuffs: DeathPuff[] = [];
  private deathDebris: DeathDebris[] = [];
  private shockwaves: Shockwave[] = [];
  private frostNovas: FrostNovaWave[] = [];
  private lightningBolts: LightningBolt[] = [];
  private blastSprites: BlastSpriteEffect[] = [];
  private scorches: ScorchMark[] = [];

  // Pooled floating text labels (zero Text allocation/GC churn during heavy Lv4 waves!)
  private labelPool: FloatingLabel[] = [];
  private critPool: CritPopupSlot[] = [];

  // Trauma-based camera shake (decays in real time, smooth summed sines)
  private trauma = 0;
  private shakeTime = 0;
  private towerPopTimers = new Map<number, number>();

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.scorchGraphics = scene.add.graphics().setDepth(4);
    this.fxGraphics = scene.add.graphics().setDepth(35);
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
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
    // Recycle oldest active label when pool is full
    let oldest = this.labelPool[0];
    for (const item of this.labelPool) {
      if (item.life < oldest.life) oldest = item;
    }
    return oldest;
  }

  private acquireCritSlot(): CritPopupSlot {
    for (const slot of this.critPool) {
      if (!slot.active) return slot;
    }
    if (this.critPool.length < MAX_POOLED_CRITS) {
      const idx = this.critPool.length;
      const texKey = `crit-ms-slot-${idx}`;
      if (this.scene.textures.exists(texKey)) {
        this.scene.textures.remove(texKey);
      }
      const canvasTex = this.scene.textures.createCanvas(
        texKey,
        Math.round(CRIT_CANVAS_W * RENDER_DPR),
        Math.round(CRIT_CANVAS_H * RENDER_DPR),
      );
      if (!canvasTex) {
        throw new Error('Failed to create crit popup canvas texture');
      }
      const image = this.scene.add
        .image(0, 0, texKey)
        .setOrigin(0.5)
        .setDisplaySize(CRIT_CANVAS_W, CRIT_CANVAS_H)
        .setDepth(48)
        .setVisible(false);
      const slot: CritPopupSlot = {
        texKey,
        canvasTex,
        image,
        vy: -42,
        life: 0,
        maxLife: 0.95,
        baseScale: 1 / RENDER_DPR,
        active: false,
      };
      this.critPool.push(slot);
      return slot;
    }
    let oldest = this.critPool[0];
    for (const slot of this.critPool) {
      if (slot.life < oldest.life) oldest = slot;
    }
    return oldest;
  }

  /**
   * Paints a MapleStory-style critical damage badge onto a pooled HiDPI CanvasTexture:
   * golden-white spiky starburst flash on the left + chunky bold crimson-to-hot-pink gradient
   * digits with crisp thick white inner stroke and bold black outer outline!
   */
  private paintMapleStoryCrit(slot: CritPopupSlot, valueText: string): void {
    const ctx = slot.canvasTex.getContext();
    const w = CRIT_CANVAS_W;
    const h = CRIT_CANVAS_H;
    ctx.save();
    ctx.setTransform(RENDER_DPR, 0, 0, RENDER_DPR, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const fontSize = valueText.length >= 4 ? 27 : 31;
    ctx.font = `900 ${fontSize}px "Fredoka", "Trebuchet MS", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textWidth = ctx.measureText(valueText).width;

    // Position the starburst right behind the top-left of the first digit (MapleStory signature!)
    const textCenterX = w * 0.54;
    const textCenterY = h * 0.54;
    const burstX = Math.max(24, textCenterX - textWidth * 0.5 - 4);
    const burstY = textCenterY - 2;

    // 1. Soft golden outer glow around the starburst
    const glow = ctx.createRadialGradient(burstX, burstY, 2, burstX, burstY, 24);
    glow.addColorStop(0, 'rgba(255, 255, 240, 0.98)');
    glow.addColorStop(0.45, 'rgba(255, 212, 64, 0.85)');
    glow.addColorStop(1, 'rgba(255, 160, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(burstX, burstY, 24, 0, Math.PI * 2);
    ctx.fill();

    // 2. Asymmetric spiky 7-point comic starburst (bright gold outer, pure white core)
    const drawStar = (outerR: number, innerR: number, fill: string) => {
      const spikes = 7;
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i * Math.PI) / spikes - Math.PI * 0.82;
        const r = i % 2 === 0 ? outerR * (i === 0 || i === 12 ? 1.18 : 0.94) : innerR;
        const px = burstX + Math.cos(a) * r;
        const py = burstY + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    drawStar(21, 8, '#ffbe26');
    drawStar(16, 6.2, '#ffffff');

    // 3. Draw each digit slightly staggered for authentic MapleStory chunky punch!
    const chars = valueText.split('');
    const charWidths = chars.map((c) => Math.max(12, ctx.measureText(c).width * 0.9));
    const totalW = charWidths.reduce((a, b) => a + b, 0);
    let cursorX = textCenterX - totalW * 0.5;

    // Pass A: Thick jet-black outer outline
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#12090d';
    ctx.lineWidth = 10.5;
    chars.forEach((ch, idx) => {
      const cx = cursorX + charWidths[idx] * 0.5;
      const cy = textCenterY + (idx % 2 === 0 ? -1.5 : 1.5);
      ctx.strokeText(ch, cx, cy);
      cursorX += charWidths[idx];
    });

    // Pass B: Crisp pure-white inner outline
    cursorX = textCenterX - totalW * 0.5;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5.2;
    chars.forEach((ch, idx) => {
      const cx = cursorX + charWidths[idx] * 0.5;
      const cy = textCenterY + (idx % 2 === 0 ? -1.5 : 1.5);
      ctx.strokeText(ch, cx, cy);
      cursorX += charWidths[idx];
    });

    // Pass C: Vivid MapleStory crimson-red -> hot-pink -> magenta vertical gradient fill
    const grad = ctx.createLinearGradient(0, textCenterY - fontSize * 0.52, 0, textCenterY + fontSize * 0.52);
    grad.addColorStop(0.0, '#ff1738');
    grad.addColorStop(0.45, '#ff267e');
    grad.addColorStop(1.0, '#ff68cf');
    ctx.fillStyle = grad;

    cursorX = textCenterX - totalW * 0.5;
    chars.forEach((ch, idx) => {
      const cx = cursorX + charWidths[idx] * 0.5;
      const cy = textCenterY + (idx % 2 === 0 ? -1.5 : 1.5);
      ctx.fillText(ch, cx, cy);
      cursorX += charWidths[idx];
    });

    ctx.restore();
    slot.canvasTex.refresh();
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
    damageType: DamageType,
    resisted: boolean,
    isCrit = false,
  ): void {
    const jitterX = (Math.random() - 0.5) * 14;
    if (isCrit) {
      const slot = this.acquireCritSlot();
      this.paintMapleStoryCrit(slot, `${amount}`);
      slot.active = true;
      slot.vy = -44;
      slot.life = 1.0;
      slot.maxLife = 1.0;
      slot.image
        .setPosition(Math.round(x + jitterX), Math.round(y - 8))
        .setAlpha(1)
        .setAngle((Math.random() - 0.5) * 7)
        .setScale(slot.baseScale * 1.48)
        .setVisible(true);
      this.spawnSparks(x, y, 0xff5ec4, 6);
      this.spawnSparks(x, y, 0xffe46b, 4);
      return;
    }

    let color = '#ffffff';
    let size = 13;
    if (damageType === 'magic') {
      color = '#d8a6ff';
      size = 15;
    } else if (damageType === 'frost') {
      color = '#7ae7ff';
      size = 14;
    } else if (damageType === 'explosive') {
      color = '#ffb154';
      size = 16;
    } else if (resisted) {
      color = '#a6b1bc';
      size = 12;
    }
    this.spawnFloatingText(x + jitterX, y, `${amount}`, color, size, 28);
  }

  spawnChainLightning(points: Vec2[], level: number): void {
    if (points.length < 2) return;
    const segments: Vec2[][] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(3, Math.min(8, Math.round(dist / 24)));
      const sub: Vec2[] = [a];
      const perpX = dist > 0.001 ? -(b.y - a.y) / dist : 0;
      const perpY = dist > 0.001 ? (b.x - a.x) / dist : 0;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const jag = (Math.random() - 0.5) * (level >= 4 ? 18 : 14);
        sub.push({
          x: a.x + (b.x - a.x) * t + perpX * jag,
          y: a.y + (b.y - a.y) * t + perpY * jag,
        });
      }
      sub.push(b);
      segments.push(sub);
      // Electric impact sparks at every chained target
      this.spawnSparks(b.x, b.y, level >= 4 ? 0xf0abfc : 0xc084fc, 5);
    }
    this.lightningBolts.push({
      segments,
      life: 0.24,
      maxLife: 0.24,
      level,
    });
  }

  spawnGoldPopup(x: number, y: number, amount: number): void {
    this.spawnFloatingText(x, y - 10, `+${amount}g`, '#ffd84d', 15, 38);
  }

  spawnExplosion(x: number, y: number, radius: number, isMeteor: boolean): void {
    if (this.scene.textures.exists('fx-explosion')) {
      const blast = this.scene.add
        .image(x, y - 6, 'fx-explosion')
        .setDepth(36)
        .setAngle((Math.random() - 0.5) * 40);
      const peakScale = isMeteor ? Math.max(1.35, (radius * 2.4) / 160) : Math.max(0.95, (radius * 2.25) / 160);
      blast.setScale(peakScale * 0.25);
      this.blastSprites.push({
        sprite: blast,
        life: isMeteor ? 0.55 : 0.42,
        maxLife: isMeteor ? 0.55 : 0.42,
        startScale: peakScale * 0.25,
        peakScale,
        spin: (Math.random() - 0.5) * 45,
      });
    }

    this.shockwaves.push({
      x,
      y,
      radius: 12,
      maxRadius: radius * 1.25,
      life: isMeteor ? 0.48 : 0.36,
      maxLife: isMeteor ? 0.48 : 0.36,
      color: isMeteor ? 0xff5a1f : 0xffa633,
      lineWidth: isMeteor ? 7 : 5,
    });
    this.shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius: radius * 0.9,
      life: isMeteor ? 0.34 : 0.24,
      maxLife: isMeteor ? 0.34 : 0.24,
      color: 0xfff08a,
      lineWidth: isMeteor ? 5 : 3.5,
    });

    this.scorches.push({
      x,
      y,
      radius: radius * (isMeteor ? 0.65 : 0.52),
      life: isMeteor ? 8 : 4.5,
      maxLife: isMeteor ? 8 : 4.5,
    });

    const puffCount = isMeteor ? 10 : 6;
    for (let i = 0; i < puffCount; i++) {
      const a = (Math.PI * 2 * i) / puffCount + (Math.random() - 0.5) * 0.4;
      const spd = (isMeteor ? 70 : 42) + Math.random() * 48;
      this.deathPuffs.push({
        x: x + Math.cos(a) * 12,
        y: y + Math.sin(a) * 8,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 24,
        radius: isMeteor ? 12 : 8,
        maxRadius: (isMeteor ? 34 : 24) + Math.random() * 8,
        life: isMeteor ? 0.72 : 0.52,
        maxLife: isMeteor ? 0.72 : 0.52,
        color: i % 2 === 0 ? 0x453e3a : 0x6b615b,
      });
    }

    const count = isMeteor ? 36 : 22;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isMeteor ? 115 : 75) + Math.random() * (isMeteor ? 175 : 115);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (isMeteor ? 65 : 38),
        life: 0.32 + Math.random() * 0.4,
        maxLife: 0.72,
        size: (isMeteor ? 5 : 3.5) + Math.random() * 4.5,
        color: i % 3 === 0 ? 0xfff078 : i % 3 === 1 ? 0xff6b24 : 0xd9381e,
        gravity: 200,
      });
    }

    this.addTrauma(isMeteor ? 0.85 : 0.42);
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

    const count = 14 + level * 4;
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

  spawnEnemyDeath(x: number, y: number, enemyType: EnemyType): void {
    const isBoss = enemyType === 'troll' || enemyType === 'yeti' || enemyType === 'golem';
    const puffCount = isBoss ? 12 : 5;
    const puffColor =
      enemyType === 'yeti'
        ? 0xb8f0ff
        : enemyType === 'golem'
          ? 0xff7b29
          : enemyType === 'troll'
            ? 0x6ea35a
            : enemyType === 'knight'
              ? 0xc2cbd4
              : 0xd9d2be;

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

    const boneCount = isBoss ? 5 : 2;
    for (let i = 0; i < boneCount; i++) {
      const kind: DeathDebris['kind'] =
        i === 0 ? (enemyType === 'knight' || enemyType === 'golem' ? 'plate' : 'skull') : 'bone';
      this.deathDebris.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y - 8,
        groundY: y + 5 + (Math.random() - 0.5) * 8,
        vx: (Math.random() - 0.5) * (isBoss ? 115 : 70),
        vy: -(55 + Math.random() * (isBoss ? 75 : 48)),
        angle: Math.random() * Math.PI * 2,
        vAngle: (Math.random() - 0.5) * 12,
        kind,
        life: isBoss ? 3.2 : 2.3,
        maxLife: isBoss ? 3.2 : 2.3,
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
    this.addTrauma(0.2);
  }

  spawnHeroLevelUp(x: number, y: number, level: number): void {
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
    this.spawnFloatingText(x, y - 34, `LEVEL UP! Lv.${level}`, '#ffe46b', 18, 30);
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
    this.spawnFloatingText(x, y - 28, `+${amount} HP`, '#6ee787', 13, 24);
  }

  update(realDt: number): void {
    // 1. Update tower pop timers
    for (const [id, rem] of this.towerPopTimers.entries()) {
      const next = rem - realDt;
      if (next <= 0) this.towerPopTimers.delete(id);
      else this.towerPopTimers.set(id, next);
    }

    // 2. Update camera trauma shake in real time (relative to HiDPI base scroll)
    const cam = this.scene.cameras.main;
    const base = getCameraBaseScroll();
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 1.55 * realDt);
      this.shakeTime += realDt * 34;
      const shake = this.trauma * this.trauma;
      const ox = 11 * shake * Math.sin(this.shakeTime * 1.7);
      const oy = 8 * shake * Math.sin(this.shakeTime * 2.3);
      cam.setScroll(base.x + ox, base.y + oy);
      if (this.trauma <= 0) {
        cam.setScroll(base.x, base.y);
      }
    }

    // 3. Pooled floating labels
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

    // 3b. Pooled MapleStory crit popups (punchy pop-in overshoot then float & fade!)
    for (const c of this.critPool) {
      if (!c.active) continue;
      c.life -= realDt;
      if (c.life <= 0) {
        c.active = false;
        c.image.setVisible(false);
        continue;
      }
      const elapsed = 1 - c.life / c.maxLife;
      const popScale =
        elapsed < 0.14
          ? 1.48 - (elapsed / 0.14) * 0.36
          : 1.12;
      c.image.y += c.vy * (elapsed < 0.2 ? 0.55 : 1) * realDt;
      c.image.setScale(c.baseScale * popScale);
      c.image.setAlpha(elapsed < 0.65 ? 1 : Math.max(0, 1 - (elapsed - 0.65) / 0.35));
    }

    // 4. Scorches & settled bone/skull death debris on the road
    this.scorchGraphics.clear();
    for (let i = this.scorches.length - 1; i >= 0; i--) {
      const sc = this.scorches[i];
      sc.life -= realDt;
      if (sc.life <= 0) {
        this.scorches.splice(i, 1);
        continue;
      }
      const alpha = Math.min(0.42, (sc.life / sc.maxLife) * 0.5);
      this.scorchGraphics.fillStyle(0x1f1914, alpha);
      this.scorchGraphics.fillEllipse(sc.x, sc.y + 3, sc.radius * 2, sc.radius * 1.15);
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

    // 5. Blast sprites, Frost Nova waves, Chain Lightning arcs, shockwaves, puffs & particles
    for (let i = this.blastSprites.length - 1; i >= 0; i--) {
      const b = this.blastSprites[i];
      b.life -= realDt;
      if (b.life <= 0) {
        b.sprite.destroy();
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

    // Chain Lightning electric arcs!
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const bolt = this.lightningBolts[i];
      bolt.life -= realDt;
      if (bolt.life <= 0) {
        this.lightningBolts.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, (bolt.life / bolt.maxLife) * 1.4);
      const isLv4 = bolt.level >= 4;
      for (const seg of bolt.segments) {
        // Outer violet aura
        this.fxGraphics.lineStyle(isLv4 ? 9 : 7, 0xa855f7, alpha * 0.38);
        this.fxGraphics.beginPath();
        seg.forEach((pt, idx) => {
          if (idx === 0) this.fxGraphics.moveTo(pt.x, pt.y);
          else this.fxGraphics.lineTo(pt.x, pt.y);
        });
        this.fxGraphics.strokePath();

        // Mid lavender bolt
        this.fxGraphics.lineStyle(isLv4 ? 4.5 : 3.5, 0xe879f9, alpha * 0.85);
        this.fxGraphics.beginPath();
        seg.forEach((pt, idx) => {
          if (idx === 0) this.fxGraphics.moveTo(pt.x, pt.y);
          else this.fxGraphics.lineTo(pt.x, pt.y);
        });
        this.fxGraphics.strokePath();

        // Pure white electric core
        this.fxGraphics.lineStyle(isLv4 ? 2.2 : 1.7, 0xffffff, alpha);
        this.fxGraphics.beginPath();
        seg.forEach((pt, idx) => {
          if (idx === 0) this.fxGraphics.moveTo(pt.x, pt.y);
          else this.fxGraphics.lineTo(pt.x, pt.y);
        });
        this.fxGraphics.strokePath();

        // Impact node flash at hop end
        const end = seg[seg.length - 1];
        this.fxGraphics.fillStyle(0xf5d0fe, alpha * 0.85);
        this.fxGraphics.fillCircle(end.x, end.y, isLv4 ? 7 : 5.5);
        this.fxGraphics.fillStyle(0xffffff, alpha);
        this.fxGraphics.fillCircle(end.x, end.y, 3);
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

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= realDt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * realDt;
      p.x += p.vx * realDt;
      p.y += p.vy * realDt;
      const alpha = Math.min(1, p.life / p.maxLife);
      this.fxGraphics.fillStyle(p.color, alpha);
      this.fxGraphics.fillCircle(p.x, p.y, p.size * (0.4 + 0.6 * alpha));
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
    for (const c of this.critPool) {
      c.image.destroy();
      if (this.scene.textures.exists(c.texKey)) {
        this.scene.textures.remove(c.texKey);
      }
    }
    for (const b of this.blastSprites) b.sprite.destroy();
    this.labelPool = [];
    this.critPool = [];
    this.blastSprites = [];
    this.particles = [];
    this.deathPuffs = [];
    this.deathDebris = [];
    this.shockwaves = [];
    this.frostNovas = [];
    this.lightningBolts = [];
    this.scorches = [];
  }
}
