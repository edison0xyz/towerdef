import Phaser from 'phaser';
import type { EnemyEntity, GameState, HeroEntity, SoldierEntity, TowerEntity } from '../rules/types.ts';
import { isSoldierInspiredByHero } from '../rules/simulation.ts';

export const SPRITE_KEYS = [
  'tower-archer-1',
  'tower-archer-2',
  'tower-archer-3',
  'tower-barracks-1',
  'tower-barracks-2',
  'tower-barracks-3',
  'tower-mage-1',
  'tower-mage-2',
  'tower-mage-3',
  'tower-artillery-1',
  'tower-artillery-2',
  'tower-artillery-3',
  'enemy-goblin',
  'enemy-orc',
  'enemy-knight',
  'enemy-troll',
  'ally-soldier',
  'ally-hero',
  'landmark-cave',
  'landmark-castle',
] as const;

export function preloadGameSprites(scene: Phaser.Scene): void {
  for (const key of SPRITE_KEYS) {
    if (!scene.textures.exists(key)) {
      scene.load.image(key, `assets/sprites/${key}.png`);
    }
  }
}

export class SpriteManager {
  private scene: Phaser.Scene;
  private towerSprites = new Map<number, Phaser.GameObjects.Image>();
  private enemySprites = new Map<number, Phaser.GameObjects.Image>();
  private soldierSprites = new Map<number, Phaser.GameObjects.Image>();
  private heroSprite: Phaser.GameObjects.Image;
  private caveSprite: Phaser.GameObjects.Image;
  private castleSprite: Phaser.GameObjects.Image;

  private groundFxGraphics: Phaser.GameObjects.Graphics;
  private unitHudGraphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    // Ground-plane layer under sprites (contact shadows, Mage rune circles, Valor Aura, selection rings)
    this.groundFxGraphics = scene.add.graphics().setDepth(9);
    // Above-entity layer for health bars, archer bow draw overlay, muzzle flashes, level pips
    this.unitHudGraphics = scene.add.graphics().setDepth(24);

    // Landmarks (hand-painted Cave & Castle)
    this.caveSprite = scene.add
      .image(66, 202, 'landmark-cave')
      .setOrigin(0.5, 0.88)
      .setScale(0.62)
      .setDepth(10 + 162 * 0.01);

    this.castleSprite = scene.add
      .image(1196, 444, 'landmark-castle')
      .setOrigin(0.5, 0.88)
      .setScale(0.72)
      .setDepth(10 + 394 * 0.01);

    // Hero sprite (Sir Gerald)
    this.heroSprite = scene.add.image(0, 0, 'ally-hero').setOrigin(0.5, 0.92).setScale(0.52);
  }

  public sync(
    state: GameState,
    timeSec: number,
    selectedTowerId: number | null,
    heroSelected: boolean,
    getTowerPopScale: (towerId: number) => number,
    castleDamageFlash: number,
  ): void {
    this.groundFxGraphics.clear();
    this.unitHudGraphics.clear();

    // Subtle Castle Gate tint flash on enemy leak (Phaser 4 native tint)
    if (castleDamageFlash > 0) {
      this.castleSprite.setTint(0xff6b5c);
    } else {
      this.castleSprite.clearTint();
    }

    // 1. Towers
    const activeTowerIds = new Set<number>();
    for (const tower of state.towers) {
      activeTowerIds.add(tower.id);
      this.syncTower(tower, timeSec, tower.id === selectedTowerId, getTowerPopScale(tower.id));
    }
    for (const [id, spr] of this.towerSprites.entries()) {
      if (!activeTowerIds.has(id)) {
        spr.destroy();
        this.towerSprites.delete(id);
      }
    }

    // 2. Soldiers
    const activeSoldierIds = new Set<number>();
    for (const soldier of state.soldiers) {
      activeSoldierIds.add(soldier.id);
      const inspired = isSoldierInspiredByHero(state, soldier);
      this.syncSoldier(soldier, inspired);
    }
    for (const [id, spr] of this.soldierSprites.entries()) {
      if (!activeSoldierIds.has(id)) {
        spr.destroy();
        this.soldierSprites.delete(id);
      }
    }

    // 3. Hero (Sir Gerald)
    this.syncHero(state.hero, timeSec, heroSelected);

    // 4. Enemies
    const activeEnemyIds = new Set<number>();
    for (const enemy of state.enemies) {
      activeEnemyIds.add(enemy.id);
      this.syncEnemy(enemy);
    }
    for (const [id, spr] of this.enemySprites.entries()) {
      if (!activeEnemyIds.has(id)) {
        spr.destroy();
        this.enemySprites.delete(id);
      }
    }
  }

  private syncTower(tower: TowerEntity, timeSec: number, selected: boolean, popScale: number): void {
    const texKey = `tower-${tower.type}-${tower.level}`;
    let spr = this.towerSprites.get(tower.id);
    if (!spr) {
      spr = this.scene.add.image(tower.x, tower.y + 12, texKey).setOrigin(0.5, 0.9);
      this.towerSprites.set(tower.id, spr);
    } else if (spr.texture.key !== texKey) {
      spr.setTexture(texKey);
    }

    const baseScale = tower.level === 1 ? 0.54 : tower.level === 2 ? 0.58 : 0.62;
    // Slight recoil squash on Artillery/Mage firing!
    const recoilSq = tower.type === 'artillery' ? tower.fireAnim * 0.08 : tower.fireAnim * 0.03;
    spr.setPosition(tower.x, tower.y + 12);
    spr.setScale(baseScale * popScale * (1 + recoilSq), baseScale * popScale * (1 - recoilSq));
    spr.setDepth(10 + tower.y * 0.01);

    // Ground contact shadow + selection ring
    const gg = this.groundFxGraphics;
    gg.fillStyle(0x1b3016, 0.52);
    gg.fillEllipse(tower.x, tower.y + 9, 58 * popScale, 32 * popScale);
    if (selected) {
      gg.lineStyle(3, 0xffe478, 0.95);
      gg.strokeEllipse(tower.x, tower.y + 6, 66, 38);
    }

    // Mage Tower rotating arcane rune circle on the ground!
    if (tower.type === 'mage') {
      const lv = tower.level;
      const flare = tower.fireAnim;
      const runeRx = (36 + lv * 3.5 + flare * 7) * popScale;
      const runeRy = runeRx * 0.62;
      const runeAlpha = 0.45 + lv * 0.1 + flare * 0.4;
      const runeColor = flare > 0.2 ? 0xf5d0fe : lv === 3 ? 0xe879f9 : 0xc084fc;
      const rot = timeSec * (0.8 + lv * 0.22) + tower.id;

      gg.lineStyle(2 + flare * 1.5, runeColor, runeAlpha);
      gg.strokeEllipse(tower.x, tower.y + 6, runeRx * 2, runeRy * 2);
      gg.lineStyle(1.2, 0xa855f7, runeAlpha * 0.78);
      gg.strokeEllipse(tower.x, tower.y + 6, runeRx * 1.5, runeRy * 1.5);

      const spokes = lv === 1 ? 4 : lv === 2 ? 6 : 8;
      gg.lineStyle(1.3, runeColor, runeAlpha * 0.8);
      for (let i = 0; i < spokes; i++) {
        const a1 = rot + (i * Math.PI * 2) / spokes;
        const a2 = rot + ((i + 2) * Math.PI * 2) / spokes;
        const x1 = tower.x + Math.cos(a1) * runeRx;
        const y1 = tower.y + 6 + Math.sin(a1) * runeRy;
        const x2 = tower.x + Math.cos(a2) * runeRx;
        const y2 = tower.y + 6 + Math.sin(a2) * runeRy;
        gg.beginPath();
        gg.moveTo(x1, y1);
        gg.lineTo(x2, y2);
        gg.strokePath();
        gg.fillStyle(0xf5d0fe, runeAlpha);
        gg.fillCircle(x1, y1, 2.2 + flare * 1.2);
      }
    }

    // Archer Tower live arrow-draw bow overlay perched atop the parapet!
    const ug = this.unitHudGraphics;
    if (tower.type === 'archer') {
      const chargeRatio = tower.maxCooldown > 0 ? 1 - Math.min(1, tower.cooldown / tower.maxCooldown) : 1;
      const drawT = tower.fireAnim > 0.25 ? 0 : Math.min(1, Math.max(0, (chargeRatio - 0.12) / 0.88));
      const snapVibe = tower.fireAnim > 0 ? Math.sin(tower.fireAnim * Math.PI * 6) * tower.fireAnim * 2.5 : 0;

      const ax = tower.x;
      const ay = tower.y - (tower.level === 3 ? 44 : 40);
      const cos = Math.cos(tower.aimAngle);
      const sin = Math.sin(tower.aimAngle);
      const px = -sin;
      const py = cos;

      const bowCenterX = ax + cos * (8 - drawT * 1.2);
      const bowCenterY = ay + sin * (8 - drawT * 1.2);
      const limbSpan = 8.5 - drawT * 1.4;
      const tipBack = 2.5 + drawT * 2.4;
      const topX = bowCenterX - cos * tipBack + px * limbSpan;
      const topY = bowCenterY - sin * tipBack + py * limbSpan;
      const botX = bowCenterX - cos * tipBack - px * limbSpan;
      const botY = bowCenterY - sin * tipBack - py * limbSpan;

      ug.lineStyle(2.4, tower.level === 3 ? 0xffd24c : 0xe5ae5c, 1);
      ug.beginPath();
      ug.moveTo(topX, topY);
      ug.lineTo(bowCenterX, bowCenterY);
      ug.lineTo(botX, botY);
      ug.strokePath();

      const pullBack = 1.5 + drawT * 6.5;
      const nockX = bowCenterX - cos * (tipBack + pullBack) + px * snapVibe;
      const nockY = bowCenterY - sin * (tipBack + pullBack) + py * snapVibe;
      ug.lineStyle(1.3, 0xf7f2e4, 0.92);
      ug.beginPath();
      ug.moveTo(topX, topY);
      ug.lineTo(nockX, nockY);
      ug.lineTo(botX, botY);
      ug.strokePath();

      if (tower.fireAnim <= 0.25) {
        const tipX = nockX + cos * 14;
        const tipY = nockY + sin * 14;
        ug.lineStyle(1.8, 0xf5dfa8, 1);
        ug.beginPath();
        ug.moveTo(nockX, nockY);
        ug.lineTo(tipX, tipY);
        ug.strokePath();
        ug.fillStyle(0xe2ebf2, 1);
        ug.fillCircle(tipX, tipY, 1.9);
      }
    } else if (tower.type === 'artillery' && tower.fireAnim > 0.5) {
      // Artillery muzzle flash burst
      const f = (tower.fireAnim - 0.5) / 0.5;
      const mx = tower.x + Math.cos(tower.aimAngle) * 18;
      const my = tower.y - 42 + Math.sin(tower.aimAngle) * 10;
      ug.fillStyle(0xff9b29, f * 0.85);
      ug.fillCircle(mx, my, 12 * f);
      ug.fillStyle(0xfff4a3, f);
      ug.fillCircle(mx, my, 6 * f);
    }

    // Gold level pips neatly underneath base
    const pipSpacing = 8.5;
    const startX = tower.x - ((tower.level - 1) * pipSpacing) / 2;
    for (let i = 0; i < tower.level; i++) {
      ug.fillStyle(0x21190e, 1);
      ug.fillCircle(startX + i * pipSpacing, tower.y + 16, 4.2);
      ug.fillStyle(0xffd24c, 1);
      ug.fillCircle(startX + i * pipSpacing, tower.y + 16, 2.8);
    }
  }

  private syncSoldier(s: SoldierEntity, inspired: boolean): void {
    let spr = this.soldierSprites.get(s.id);
    if (!spr) {
      spr = this.scene.add.image(s.x, s.y + 6, 'ally-soldier').setOrigin(0.5, 0.92);
      this.soldierSprites.set(s.id, spr);
    }

    const scale = s.level === 3 ? 0.42 : s.level === 2 ? 0.40 : 0.38;
    const lunge = s.attackAnim > 0 ? Math.sin((s.attackAnim / 0.18) * Math.PI) * 5 * s.facing : 0;
    const tilt = s.attackAnim > 0 ? s.facing * 0.18 * (s.attackAnim / 0.18) : 0;

    spr.setPosition(s.x + lunge, s.y + 7);
    spr.setScale(scale);
    spr.setFlipX(s.facing < 0);
    spr.setRotation(tilt);
    spr.setDepth(10 + s.y * 0.01);

    if (s.hurtFlash > 0) {
      spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else if (s.isTemporary) {
      spr.setTint(0xffe799).setTintMode(Phaser.TintModes.MULTIPLY);
    } else {
      spr.clearTint();
    }

    const gg = this.groundFxGraphics;
    gg.fillStyle(0x1b2b18, 0.45);
    gg.fillEllipse(s.x, s.y + 7, 22, 9);

    if (inspired) {
      gg.lineStyle(1.8, 0xffe066, 0.65);
      gg.strokeEllipse(s.x, s.y + 7, 28, 13);
    }

    if (s.isTemporary && s.remainingLifetime !== null && s.maxLifetime) {
      const ratio = Math.max(0, s.remainingLifetime / s.maxLifetime);
      gg.lineStyle(2.2, 0xffe066, 0.9);
      gg.beginPath();
      gg.arc(s.x, s.y + 6, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      gg.strokePath();
    }

    if (s.hp < s.maxHp) {
      this.drawHealthBar(s.x, s.y - 38, 26, 4, s.hp / s.maxHp, 0x4be377);
    }
  }

  private syncHero(h: HeroEntity, timeSec: number, selected: boolean): void {
    this.heroSprite.setVisible(h.alive);
    if (!h.alive) return;

    const bob = Math.abs(Math.sin(h.walkPhase)) * 3;
    const lunge = h.attackAnim > 0 ? Math.sin((h.attackAnim / 0.2) * Math.PI) * 7 * h.facing : 0;
    const tilt =
      h.cleaveAnim > 0
        ? Math.sin((h.cleaveAnim / 0.35) * Math.PI * 2) * 0.25
        : h.attackAnim > 0
          ? h.facing * 0.2 * (h.attackAnim / 0.2)
          : Math.sin(h.walkPhase) * 0.05;

    this.heroSprite.setPosition(h.x + lunge, h.y + 8 - bob);
    this.heroSprite.setScale(0.52);
    this.heroSprite.setFlipX(h.facing < 0);
    this.heroSprite.setRotation(tilt);
    this.heroSprite.setDepth(10 + h.y * 0.01);

    if (h.hurtFlash > 0) {
      this.heroSprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      this.heroSprite.clearTint();
    }

    const gg = this.groundFxGraphics;
    const auraPulse = 0.22 + 0.08 * Math.sin(timeSec * 3.5);
    gg.lineStyle(1.8, 0xffe066, selected ? 0.6 : auraPulse);
    gg.strokeCircle(h.x, h.y + 5, h.auraRadius);

    if (selected) {
      gg.lineStyle(3, 0xffe46b, 0.95);
      gg.strokeEllipse(h.x, h.y + 8, 42, 20);
    }

    gg.fillStyle(0x1b2b18, 0.52);
    gg.fillEllipse(h.x, h.y + 9, 30, 12);

    // Radiant Cleave golden holy arc
    if (h.cleaveAnim > 0) {
      const prog = 1 - h.cleaveAnim / 0.35;
      const arcR = h.cleaveRadius * (0.45 + prog * 0.55);
      this.unitHudGraphics.lineStyle(6 * (1 - prog), 0xffe570, (1 - prog) * 0.95);
      this.unitHudGraphics.strokeCircle(h.x, h.y - 6, arcR);
      this.unitHudGraphics.fillStyle(0xfff2a6, (1 - prog) * 0.25);
      this.unitHudGraphics.fillCircle(h.x, h.y - 6, arcR * 0.85);
    }

    // Hero HP bar + gold level pips
    this.drawHealthBar(h.x, h.y - 54, 38, 5, h.hp / h.maxHp, 0x52f282);
    for (let i = 0; i < h.level; i++) {
      const px = h.x - ((h.level - 1) * 6) / 2 + i * 6;
      this.unitHudGraphics.fillStyle(0xffd24c, 1);
      this.unitHudGraphics.fillCircle(px, h.y - 60, 2.3);
    }
  }

  private syncEnemy(e: EnemyEntity): void {
    const texKey = `enemy-${e.type}`;
    let spr = this.enemySprites.get(e.id);
    if (!spr) {
      spr = this.scene.add.image(e.x, e.y + 6, texKey).setOrigin(0.5, 0.92);
      this.enemySprites.set(e.id, spr);
    }

    const moving = e.engagedBySoldierId === null && !e.engagedByHero;
    const bob = moving ? Math.abs(Math.sin(e.walkPhase)) * (e.isBoss ? 3.5 : 2.8) : 0;
    const wobble = moving ? Math.sin(e.walkPhase) * (e.isBoss ? 0.05 : 0.08) : 0;
    const lunge = e.attackAnim > 0 ? Math.sin((e.attackAnim / 0.22) * Math.PI) * (e.isBoss ? 9 : 5) * e.facing : 0;
    const attackTilt = e.attackAnim > 0 ? e.facing * 0.18 * (e.attackAnim / 0.22) : 0;

    const baseScale =
      e.type === 'goblin' ? 0.36 : e.type === 'orc' ? 0.45 : e.type === 'knight' ? 0.44 : 0.68;

    spr.setPosition(e.x + lunge, e.y + 7 - bob);
    spr.setScale(baseScale);
    spr.setFlipX(e.facing < 0);
    spr.setRotation(wobble + attackTilt);
    spr.setDepth(10 + e.y * 0.01);

    if (e.hurtFlash > 0) {
      spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      spr.clearTint();
    }

    const gg = this.groundFxGraphics;
    gg.fillStyle(0x1b2b18, 0.48);
    gg.fillEllipse(e.x, e.y + 8, e.radius * 2.1, e.radius * 0.85);

    if (e.hp < e.maxHp || e.isBoss) {
      const barW = e.isBoss ? 58 : 28;
      const barH = e.isBoss ? 6 : 4;
      const barOffset = e.type === 'troll' ? 98 : e.type === 'knight' ? 62 : e.type === 'orc' ? 50 : 40;
      this.drawHealthBar(e.x, e.y - barOffset - bob, barW, barH, e.hp / e.maxHp, e.isBoss ? 0xff4d4f : 0xe84848);
    }
  }

  private drawHealthBar(cx: number, y: number, w: number, h: number, ratio: number, fillColor: number): void {
    const g = this.unitHudGraphics;
    const clamped = Math.max(0, Math.min(1, ratio));
    g.fillStyle(0x161616, 0.88);
    g.fillRect(cx - w / 2 - 1, y - 1, w + 2, h + 2);
    g.fillStyle(0x452020, 1);
    g.fillRect(cx - w / 2, y, w, h);
    g.fillStyle(fillColor, 1);
    g.fillRect(cx - w / 2, y, w * clamped, h);
  }

  public destroy(): void {
    for (const s of this.towerSprites.values()) s.destroy();
    for (const s of this.enemySprites.values()) s.destroy();
    for (const s of this.soldierSprites.values()) s.destroy();
    this.towerSprites.clear();
    this.enemySprites.clear();
    this.soldierSprites.clear();
    this.heroSprite.destroy();
    this.caveSprite.destroy();
    this.castleSprite.destroy();
  }
}
