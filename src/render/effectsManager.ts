import Phaser from 'phaser';
import type { DamageType, EnemyType } from '../rules/types.ts';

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
  private deathPuffs: DeathPuff[] = [];
  private deathDebris: DeathDebris[] = [];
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

  spawnEnemyDeath(x: number, y: number, enemyType: EnemyType): void {
    const isBoss = enemyType === 'troll';
    const puffCount = isBoss ? 12 : 5;
    const puffColor = isBoss ? 0x6ea35a : enemyType === 'knight' ? 0xc2cbd4 : 0xd9d2be;

    // Expanding cartoon dust/smoke "poof" clouds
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

    // Tumbling bones / tiny skull / broken armor plate that bounce and settle on the road
    const boneCount = isBoss ? 5 : 2;
    for (let i = 0; i < boneCount; i++) {
      const kind: DeathDebris['kind'] =
        i === 0 ? (enemyType === 'knight' ? 'plate' : 'skull') : 'bone';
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

    // 5. Shockwaves, death poof clouds & particles
    this.fxGraphics.clear();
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
      // Classic cartoon bone with twin end knobs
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
    for (const l of this.labels) l.text.destroy();
    this.labels = [];
    this.particles = [];
    this.deathPuffs = [];
    this.deathDebris = [];
    this.shockwaves = [];
    this.scorches = [];
  }
}
