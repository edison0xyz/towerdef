import Phaser from 'phaser';
import type { DamageType } from '../rules/types.ts';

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

interface FloatingLabel {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
}

export class EffectsManager {
  private scene: Phaser.Scene;
  private scorchGraphics: Phaser.GameObjects.Graphics;
  private fxGraphics: Phaser.GameObjects.Graphics;
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private scorches: ScorchMark[] = [];
  private labels: FloatingLabel[] = [];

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
    // Ease-out back overshoot
    const s = 1 + Math.sin(progress * Math.PI) * 0.22;
    return s;
  }

  spawnFloatingText(x: number, y: number, content: string, color: string, fontSize = 15, riseSpeed = 34): void {
    const txt = this.scene.add
      .text(x, y, content, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: `${fontSize}px`,
        fontStyle: 'bold',
        color,
        stroke: '#161310',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(45);

    this.labels.push({
      text: txt,
      vy: -riseSpeed,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  spawnDamageNumber(x: number, y: number, amount: number, damageType: DamageType, resisted: boolean): void {
    const jitterX = (Math.random() - 0.5) * 14;
    let color = '#ffffff';
    let size = 13;
    if (damageType === 'magic') {
      color = '#d8a6ff';
      size = 15;
    } else if (damageType === 'explosive') {
      color = '#ffb154';
      size = 15;
    } else if (resisted) {
      color = '#a6b1bc';
      size = 12;
    }
    const label = resisted ? `${amount}` : `${amount}`;
    this.spawnFloatingText(x + jitterX, y, label, color, size, 28);
  }

  spawnGoldPopup(x: number, y: number, amount: number): void {
    this.spawnFloatingText(x, y - 10, `+${amount}g`, '#ffd84d', 15, 38);
  }

  spawnExplosion(x: number, y: number, radius: number, isMeteor: boolean): void {
    this.shockwaves.push({
      x,
      y,
      radius: 8,
      maxRadius: radius,
      life: isMeteor ? 0.42 : 0.28,
      maxLife: isMeteor ? 0.42 : 0.28,
      color: isMeteor ? 0xff7029 : 0xffb347,
      lineWidth: isMeteor ? 6 : 3.5,
    });

    this.scorches.push({
      x,
      y,
      radius: radius * (isMeteor ? 0.55 : 0.4),
      life: isMeteor ? 7 : 3.5,
      maxLife: isMeteor ? 7 : 3.5,
    });

    const count = isMeteor ? 28 : 14;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (isMeteor ? 95 : 55) + Math.random() * (isMeteor ? 150 : 85);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (isMeteor ? 45 : 20),
        life: 0.3 + Math.random() * 0.35,
        maxLife: 0.65,
        size: (isMeteor ? 4 : 2.5) + Math.random() * 4,
        color: i % 3 === 0 ? 0xffe46b : i % 3 === 1 ? 0xff6e26 : 0x524c48,
        gravity: 160,
      });
    }

    this.addTrauma(isMeteor ? 0.72 : 0.24);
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

  update(realDt: number): void {
    // 1. Update tower pop timers
    for (const [id, rem] of this.towerPopTimers.entries()) {
      const next = rem - realDt;
      if (next <= 0) this.towerPopTimers.delete(id);
      else this.towerPopTimers.set(id, next);
    }

    // 2. Update camera trauma shake in real time
    const cam = this.scene.cameras.main;
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 1.55 * realDt);
      this.shakeTime += realDt * 34;
      const shake = this.trauma * this.trauma;
      const ox = 11 * shake * Math.sin(this.shakeTime * 1.7);
      const oy = 8 * shake * Math.sin(this.shakeTime * 2.3);
      cam.setScroll(ox, oy);
      if (this.trauma <= 0) {
        cam.setScroll(0, 0);
      }
    }

    // 3. Floating labels
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i];
      l.life -= realDt;
      if (l.life <= 0) {
        l.text.destroy();
        this.labels.splice(i, 1);
        continue;
      }
      l.text.y += l.vy * realDt;
      l.text.setAlpha(Math.min(1, (l.life / l.maxLife) * 1.6));
    }

    // 4. Scorches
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

    // 5. Shockwaves & particles
    this.fxGraphics.clear();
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

  destroy(): void {
    for (const l of this.labels) l.text.destroy();
    this.labels = [];
    this.particles = [];
    this.shockwaves = [];
    this.scorches = [];
  }
}
