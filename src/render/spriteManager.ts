import Phaser from 'phaser';
import type { EnemyEntity, GameState, HeroEntity, MapId, SoldierEntity, TowerEntity } from '../rules/types.ts';
import { getMapDef } from '../rules/maps.ts';
import {
  getArtilleryTurretMetrics,
  isSoldierInspiredByHero,
  isTowerEmpoweredByShinobi,
  isTowerRalliedByWarrior,
} from '../rules/simulation.ts';
import { RENDER_DPR } from '../ui/typography.ts';
import { ensureVfxTextures, VFX_ATLAS_KEY, VFX_FRAME } from './vfxTextures.ts';

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

export const SPRITE_KEYS = [
  'tower-archer-1',
  'tower-archer-2',
  'tower-archer-3',
  'tower-archer-4-multishot',
  'tower-archer-4-rapid',
  'tower-barracks-1',
  'tower-barracks-2',
  'tower-barracks-3',
  'tower-barracks-4',
  'tower-barracks-5',
  'tower-ice-1',
  'tower-ice-2',
  'tower-ice-3',
  'tower-ice-4',
  'tower-mage-1',
  'tower-mage-2',
  'tower-mage-3',
  'tower-mage-4',
  'tower-artillery-1',
  'tower-artillery-2',
  'tower-artillery-3',
  'tower-artillery-4',
  'tower-artillery-base-1',
  'tower-artillery-base-2',
  'tower-artillery-base-3',
  'tower-artillery-base-4',
  'tower-hydra-1',
  'tower-hydra-2',
  'tower-hydra-3',
  'tower-hydra-4-fireblast',
  'tower-hydra-4-tri_hydra',
  'enemy-goblin',
  'enemy-goblin-2',
  'enemy-spider',
  'enemy-spider-2',
  'enemy-orc',
  'enemy-orc-2',
  'enemy-berserker',
  'enemy-berserker-2',
  'enemy-bat',
  'enemy-bat-2',
  'enemy-gargoyle',
  'enemy-gargoyle-2',
  'enemy-shaman',
  'enemy-shaman-2',
  'enemy-necromancer',
  'enemy-necromancer-2',
  'enemy-knight',
  'enemy-knight-2',
  'enemy-minotaur',
  'enemy-minotaur-2',
  'enemy-deathknight',
  'enemy-deathknight-2',
  'enemy-dragon',
  'enemy-dragon-2',
  'enemy-cinderdrake',
  'enemy-cinderdrake-2',
  'enemy-spellbreaker',
  'enemy-spellbreaker-2',
  'enemy-shadowarcher',
  'enemy-shadowarcher-2',
  'enemy-juggernaut',
  'enemy-juggernaut-2',
  'enemy-troll',
  'enemy-troll-2',
  'enemy-yeti',
  'enemy-yeti-2',
  'enemy-golem',
  'enemy-golem-2',
  'enemy-voiddragon',
  'enemy-voiddragon-2',
  'ally-soldier',
  'ally-hero',
  'ally-hero-walk',
  'ally-hero-slash',
  'ally-hero-cleave',
  'ally-hero-greatsword',
  'ally-hero-polearm',
  'ally-lyra',
  'ally-ninja',
  'ally-ninja-katana',
  'ally-ninja-claw',
  'landmark-cave',
  'landmark-castle',
  'prop-tree-pine',
  'prop-tree-oak',
  'prop-rock-moss',
  'prop-rock-slate',
  'prop-plot',
  'fx-meteor',
  'fx-explosion',
] as const;

export const GAME_ATLAS_KEY = 'game-sprites';
export const UI_LOGO_KEY = 'ui-logo-crest';
export const UI_BACKDROP_KEY = 'ui-title-backdrop';

export function hasGameSprite(scene: Phaser.Scene, frameKey: string): boolean {
  if (scene.textures.exists(GAME_ATLAS_KEY)) {
    return scene.textures.get(GAME_ATLAS_KEY).has(frameKey);
  }
  return scene.textures.exists(frameKey);
}

export function addGameSprite(
  scene: Phaser.Scene,
  x: number,
  y: number,
  frameKey: string,
): Phaser.GameObjects.Image {
  if (scene.textures.exists(GAME_ATLAS_KEY) && scene.textures.get(GAME_ATLAS_KEY).has(frameKey)) {
    return scene.add.image(x, y, GAME_ATLAS_KEY, frameKey);
  }
  return scene.add.image(x, y, frameKey);
}

export function setGameSpriteFrame(img: Phaser.GameObjects.Image, frameKey: string): void {
  if (img.texture.key === GAME_ATLAS_KEY) {
    if (img.frame.name !== frameKey) img.setFrame(frameKey);
    return;
  }
  if (img.scene.textures.exists(GAME_ATLAS_KEY) && img.scene.textures.get(GAME_ATLAS_KEY).has(frameKey)) {
    img.setTexture(GAME_ATLAS_KEY, frameKey);
    return;
  }
  if (img.texture.key !== frameKey) {
    img.setTexture(frameKey);
  }
}

export function preloadTitleUiAssets(scene: Phaser.Scene): void {
  if (!scene.textures.exists(UI_BACKDROP_KEY)) {
    scene.load.image(UI_BACKDROP_KEY, 'assets/ui/title-backdrop.jpg');
  }
  if (!scene.textures.exists(UI_LOGO_KEY)) {
    scene.load.image(UI_LOGO_KEY, 'assets/ui/logo-crest.png');
  }
}

export function preloadGameSprites(scene: Phaser.Scene): void {
  if (!scene.textures.exists(GAME_ATLAS_KEY)) {
    scene.load.atlas(GAME_ATLAS_KEY, 'assets/atlas/game-sprites.png', 'assets/atlas/game-sprites.json');
  }
}

export class SpriteManager {
  private scene: Phaser.Scene;
  private mapId: MapId;
  private plotSprites = new Map<string, Phaser.GameObjects.Image>();
  private towerSprites = new Map<number, Phaser.GameObjects.Image>();
  private towerTurretSprites = new Map<number, Phaser.GameObjects.Image>();
  private towerVisualAim = new Map<number, number>();
  private enemySprites = new Map<number, Phaser.GameObjects.Image>();
  private soldierSprites = new Map<number, Phaser.GameObjects.Image>();
  private meteorSprites = new Map<number, Phaser.GameObjects.Image>();
  private enemySpritePool: Phaser.GameObjects.Image[] = [];
  private soldierSpritePool: Phaser.GameObjects.Image[] = [];
  private meteorSpritePool: Phaser.GameObjects.Image[] = [];
  private activeTowerIds = new Set<number>();
  private activeSoldierIds = new Set<number>();
  private activeEnemyIds = new Set<number>();
  private activeMeteorIds = new Set<number>();
  private occupiedPlotIds = new Set<string>();
  private caveSprites: Phaser.GameObjects.Image[] = [];
  private heroSprite: Phaser.GameObjects.Image;
  private heroAfterimageSprite: Phaser.GameObjects.Image;
  private shadowPartnerSprite: Phaser.GameObjects.Image;
  private castleSprite: Phaser.GameObjects.Image;

  private groundFxGraphics: Phaser.GameObjects.Graphics;
  private unitHudGraphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, mapId: MapId) {
    this.scene = scene;
    this.mapId = mapId;
    ensureVfxTextures(scene);
    const mapDef = getMapDef(mapId);

    this.groundFxGraphics = scene.add.graphics().setDepth(9);
    this.unitHudGraphics = scene.add.graphics().setDepth(24);

    for (const plot of mapDef.plots) {
      const spr = addGameSprite(scene, plot.x, plot.y + 2, 'prop-plot')
        .setOrigin(0.5, 0.5)
        .setScale(0.42)
        .setDepth(7);
      if (mapDef.biome === 'snow') spr.setTint(0xdceeff);
      else if (mapDef.biome === 'volcanic') spr.setTint(0xb5a198);
      else if (mapDef.biome === 'swamp') spr.setTint(0x9fb8a5);
      else if (mapDef.biome === 'abyss') spr.setTint(0x9a8ab5);
      this.plotSprites.set(plot.id, spr);
    }

    // Spawn 1, 2, or 3 hand-painted Goblin Caves depending on map
    for (const c of mapDef.caves) {
      const cave = addGameSprite(scene, c.x, c.y, 'landmark-cave')
        .setOrigin(0.5, 0.88)
        .setScale(0.62)
        .setDepth(10 + (c.y - 36) * 0.0075);
      if (mapDef.biome === 'snow') cave.setTint(0xdbefff);
      else if (mapDef.biome === 'volcanic') cave.setTint(0xb89c94);
      else if (mapDef.biome === 'swamp') cave.setTint(0x8fae99);
      else if (mapDef.biome === 'abyss') cave.setTint(0x8872a8);
      this.caveSprites.push(cave);
    }

    this.castleSprite = addGameSprite(scene, mapDef.castlePos.x, mapDef.castlePos.y, 'landmark-castle')
      .setOrigin(0.5, 0.88)
      .setScale(0.72)
      .setDepth(10 + (mapDef.castlePos.y - 50) * 0.0075);

    this.heroSprite = addGameSprite(scene, 0, 0, 'ally-hero').setOrigin(0.5, 0.92).setScale(0.52);
    this.heroAfterimageSprite = addGameSprite(scene, 0, 0, 'ally-ninja')
      .setOrigin(0.5, 0.92)
      .setScale(0.39)
      .setAlpha(0)
      .setVisible(false);
    this.shadowPartnerSprite = addGameSprite(scene, 0, 0, 'ally-ninja')
      .setOrigin(0.5, 0.92)
      .setScale(0.52)
      .setAlpha(0.62)
      .setVisible(false);
  }

  public sync(
    state: GameState,
    timeSec: number,
    hoveredPlotId: string | null,
    selectedPlotId: string | null,
    selectedTowerId: number | null,
    heroSelected: boolean,
    getTowerPopScale: (towerId: number) => number,
    castleDamageFlash: number,
  ): void {
    this.groundFxGraphics.clear();
    this.unitHudGraphics.clear();

    if (castleDamageFlash > 0) {
      this.castleSprite.setTint(0xff6b5c);
    } else {
      this.castleSprite.clearTint();
    }

    // 0. Empty carved stone build plots (O(T + P) via reusable Set instead of O(P * T))
    const mapDef = getMapDef(this.mapId);
    this.occupiedPlotIds.clear();
    for (let i = 0; i < state.towers.length; i++) {
      this.occupiedPlotIds.add(state.towers[i].plotId);
    }
    for (const plot of mapDef.plots) {
      const spr = this.plotSprites.get(plot.id);
      if (!spr) continue;
      const occupied = this.occupiedPlotIds.has(plot.id);
      spr.setVisible(!occupied);
      if (!occupied) {
        const isSelected = selectedPlotId === plot.id;
        const isHovered = hoveredPlotId === plot.id;
        spr.setScale(isSelected ? 0.46 : isHovered ? 0.45 : 0.42);
        if (isSelected || isHovered) {
          this.groundFxGraphics.lineStyle(isSelected ? 3 : 2, isSelected ? 0xffe478 : 0xf5df9b, 0.92);
          this.groundFxGraphics.strokeEllipse(plot.x, plot.y + 1, 66, 48);
        }
      }
    }

    // 1. Towers
    this.activeTowerIds.clear();
    const shinobiAuraActive = isTowerEmpoweredByShinobi(state);
    for (const tower of state.towers) {
      this.activeTowerIds.add(tower.id);
      const rallied = isTowerRalliedByWarrior(state, tower.type);
      this.syncTower(tower, timeSec, tower.id === selectedTowerId, getTowerPopScale(tower.id), rallied, shinobiAuraActive);
    }
    for (const [id, spr] of this.towerSprites.entries()) {
      if (!this.activeTowerIds.has(id)) {
        spr.destroy();
        this.towerSprites.delete(id);
        const turret = this.towerTurretSprites.get(id);
        if (turret) {
          turret.destroy();
          this.towerTurretSprites.delete(id);
        }
        this.towerVisualAim.delete(id);
      }
    }

    // 2. Soldiers (pooled sprites)
    this.activeSoldierIds.clear();
    for (const soldier of state.soldiers) {
      this.activeSoldierIds.add(soldier.id);
      const inspired = isSoldierInspiredByHero(state, soldier);
      this.syncSoldier(soldier, inspired);
    }
    for (const [id, spr] of this.soldierSprites.entries()) {
      if (!this.activeSoldierIds.has(id)) {
        spr.setVisible(false).clearTint();
        this.soldierSpritePool.push(spr);
        this.soldierSprites.delete(id);
      }
    }

    // 3. Hero
    this.syncHero(state.hero, timeSec, heroSelected);

    // 4. Monsters (pooled sprites)
    this.activeEnemyIds.clear();
    for (const enemy of state.enemies) {
      this.activeEnemyIds.add(enemy.id);
      this.syncEnemy(enemy, timeSec);
    }
    for (const [id, spr] of this.enemySprites.entries()) {
      if (!this.activeEnemyIds.has(id)) {
        spr.setVisible(false).clearTint();
        this.enemySpritePool.push(spr);
        this.enemySprites.delete(id);
      }
    }

    // 5. Hand-painted Falling Meteors (pooled sprites)
    this.activeMeteorIds.clear();
    for (const m of state.pendingMeteors) {
      this.activeMeteorIds.add(m.id);
      const t = Math.min(1, m.elapsed / m.duration);
      const startX = m.targetX - 210;
      const startY = m.targetY - 410;
      const curX = startX + (m.targetX - startX) * t;
      const curY = startY + (m.targetY - startY) * t;

      let spr = this.meteorSprites.get(m.id);
      if (!spr) {
        const pooled = this.meteorSpritePool.pop();
        if (pooled) {
          spr = pooled.setPosition(curX, curY).setVisible(true).setDepth(34);
        } else {
          spr = addGameSprite(this.scene, curX, curY, 'fx-meteor').setDepth(34);
        }
        this.meteorSprites.set(m.id, spr);
      }
      spr.setPosition(curX, curY);
      spr.setScale(0.45 + t * 0.45);

      // Fiery pulsing telegraph danger zone on the ground
      this.groundFxGraphics.fillStyle(0xff4f1f, 0.14 + t * 0.25);
      this.groundFxGraphics.fillCircle(m.targetX, m.targetY, m.radius * (0.35 + 0.65 * t));
      this.groundFxGraphics.lineStyle(3, 0xffa03c, 0.9);
      this.groundFxGraphics.strokeCircle(m.targetX, m.targetY, m.radius);
      // Dark growing meteor shadow on impact spot
      this.groundFxGraphics.fillStyle(0x140e0a, 0.22 + t * 0.35);
      this.groundFxGraphics.fillEllipse(m.targetX, m.targetY + 4, 24 + t * 44, 12 + t * 22);
    }
    for (const [id, spr] of this.meteorSprites.entries()) {
      if (!this.activeMeteorIds.has(id)) {
        spr.setVisible(false);
        this.meteorSpritePool.push(spr);
        this.meteorSprites.delete(id);
      }
    }
    // 5b. Cracked-Earth Molten Lava Burn Zones (from Artillery Siege Cannon & Hydra Fireblast!)
    for (const bz of state.burnZones) {
      const fade = Math.min(1, bz.remaining / 0.8);
      const pulse = 0.82 + Math.sin(timeSec * 7.5 + bz.id) * 0.18;
      const rx = bz.radius;
      const ry = bz.radius * 0.56;

      // 1. Charred scorched volcanic crust beneath the lava pool
      this.groundFxGraphics.fillStyle(0x1a120f, 0.58 * fade);
      this.groundFxGraphics.fillEllipse(bz.x, bz.y + 4, rx * 2.08, ry * 2.08);
      // 2. Deep molten magma underglow
      this.groundFxGraphics.fillStyle(0xc92a14, 0.34 * fade * pulse);
      this.groundFxGraphics.fillEllipse(bz.x, bz.y + 4, rx * 1.8, ry * 1.8);
      this.groundFxGraphics.fillStyle(0xff6b1a, 0.26 * fade * pulse);
      this.groundFxGraphics.fillEllipse(bz.x, bz.y + 4, rx * 1.18, ry * 1.18);

      // 3. Jagged glowing molten lava fissure veins radiating across the charred crater!
      const cracks = 6;
      for (let c = 0; c < cracks; c++) {
        const baseA = (Math.PI * 2 * c) / cracks + (bz.id % 5) * 0.37;
        const midA = baseA + Math.sin(bz.id + c * 2.1) * 0.24;
        const rMid = rx * 0.52;
        const rEnd = rx * (0.86 + ((c + bz.id) % 3) * 0.06);
        const mx = bz.x + Math.cos(midA) * rMid;
        const my = bz.y + 4 + Math.sin(midA) * (rMid * 0.56);
        const ex = bz.x + Math.cos(baseA) * rEnd;
        const ey = bz.y + 4 + Math.sin(baseA) * (rEnd * 0.56);

        this.groundFxGraphics.lineStyle(4.2, 0xff4500, 0.62 * fade * pulse);
        this.groundFxGraphics.beginPath();
        this.groundFxGraphics.moveTo(bz.x, bz.y + 4);
        this.groundFxGraphics.lineTo(mx, my);
        this.groundFxGraphics.lineTo(ex, ey);
        this.groundFxGraphics.strokePath();

        this.groundFxGraphics.lineStyle(1.8, 0xffe478, 0.9 * fade * pulse);
        this.groundFxGraphics.beginPath();
        this.groundFxGraphics.moveTo(bz.x, bz.y + 4);
        this.groundFxGraphics.lineTo(mx, my);
        this.groundFxGraphics.lineTo(ex, ey);
        this.groundFxGraphics.strokePath();
      }

      // 4. White-hot magma fissure heart + glowing ember rim
      this.groundFxGraphics.fillStyle(0xffe066, 0.42 * fade * pulse);
      this.groundFxGraphics.fillEllipse(bz.x, bz.y + 4, rx * 0.45, ry * 0.45);
      this.groundFxGraphics.lineStyle(2.0, 0xff7b29, 0.58 * fade * pulse);
      this.groundFxGraphics.strokeEllipse(bz.x, bz.y + 4, rx * 1.92, ry * 1.92);
    }

    // 5c. Random Battlefield Lootboxes (clickable treasure chests with pulsing aura & sparkles)
    for (const lb of state.lootboxes) {
      const rem = lb.ttl - lb.age;
      // Blink rapidly in final 4.5s to signal imminent despawn
      const blink = rem < 4.5 ? (Math.sin(timeSec * 18) > -0.25 ? 1 : 0.32) : 1;
      const popIn = Math.min(1, lb.age / 0.24);
      const bob = Math.sin(timeSec * 5.2 + lb.id * 1.7) * 3.5;
      const pulse = 0.8 + Math.sin(timeSec * 6.5 + lb.id) * 0.2;
      const glowColor =
        lb.reward === 'attack_speed' ? 0x38bdf8 : lb.reward === 'damage' ? 0xff6b35 : 0xffd24c;

      // Ground halo beacon
      this.groundFxGraphics.fillStyle(glowColor, 0.2 * pulse * blink);
      this.groundFxGraphics.fillEllipse(lb.x, lb.y + 8, 56 * popIn, 32 * popIn);
      this.groundFxGraphics.lineStyle(2.2, glowColor, 0.85 * pulse * blink);
      this.groundFxGraphics.strokeEllipse(lb.x, lb.y + 8, (46 + pulse * 10) * popIn, (26 + pulse * 6) * popIn);

      // Soft ground shadow
      const ug = this.unitHudGraphics;
      ug.fillStyle(0x100b08, 0.48 * blink);
      ug.fillEllipse(lb.x, lb.y + 10, 34 * popIn, 14 * popIn);

      // Hand-drawn wooden & gold-banded treasure chest
      const cx = lb.x;
      const cy = lb.y - 2 + bob;
      const w = 30 * popIn;
      const h = 22 * popIn;

      // Subtle rising light beam
      ug.fillStyle(glowColor, 0.14 * pulse * blink);
      ug.fillTriangle(cx - w * 0.45, cy - 2, cx + w * 0.45, cy - 2, cx, cy - 36 * popIn);

      // Chest body (rich mahogany)
      ug.fillStyle(0x6b3a1e, blink);
      ug.fillRoundedRect(cx - w * 0.5, cy - h * 0.25, w, h * 0.72, 4);
      // Chest arched lid (warmer chestnut)
      ug.fillStyle(0x8c4f28, blink);
      ug.fillRoundedRect(cx - w * 0.53, cy - h * 0.68, w * 1.06, h * 0.5, 5);
      // Gold trim bands & border
      ug.lineStyle(2.2, 0xffd24c, blink);
      ug.strokeRoundedRect(cx - w * 0.5, cy - h * 0.25, w, h * 0.72, 4);
      ug.strokeRoundedRect(cx - w * 0.53, cy - h * 0.68, w * 1.06, h * 0.5, 5);
      // Vertical gold straps
      ug.fillStyle(0xf5c443, blink);
      ug.fillRect(cx - w * 0.28, cy - h * 0.68, 3.2 * popIn, h * 1.14);
      ug.fillRect(cx + w * 0.28 - 3.2 * popIn, cy - h * 0.68, 3.2 * popIn, h * 1.14);
      // Center lock clasp tinted by subtle aura
      ug.fillStyle(0x1b140d, blink);
      ug.fillRoundedRect(cx - 4.5 * popIn, cy - h * 0.28, 9 * popIn, 8.5 * popIn, 2);
      ug.fillStyle(glowColor, blink);
      ug.fillCircle(cx, cy - h * 0.08, 3.0 * popIn);

      // Orbiting shimmer sparkles
      for (let sp = 0; sp < 3; sp++) {
        const a = timeSec * 3.1 + lb.id + (sp * Math.PI * 2) / 3;
        const sx = cx + Math.cos(a) * 20 * popIn;
        const sy = cy - 4 + Math.sin(a) * 11 * popIn;
        ug.fillStyle(0xfff6c2, 0.9 * blink);
        ug.fillCircle(sx, sy, 2.2);
      }
    }

    // 5d. Mage Lv.5 Ultimate: Active Lightning Storm Zones (3s rolling thundercloud & ionized ground field)
    for (const sz of state.stormZones) {
      const fade = Math.min(1, sz.remaining / 0.45);
      const pulse = 0.8 + Math.sin(timeSec * 14 + sz.id) * 0.2;
      const gg = this.groundFxGraphics;
      const ug = this.unitHudGraphics;

      // Ionized storm ground zone
      gg.fillStyle(0x3b82f6, 0.14 * fade * pulse);
      gg.fillCircle(sz.x, sz.y, sz.radius);
      gg.lineStyle(2.8, 0x7dd3fc, 0.72 * fade * pulse);
      gg.strokeCircle(sz.x, sz.y, sz.radius);
      gg.lineStyle(1.6, 0xc084fc, 0.55 * fade);
      gg.strokeCircle(sz.x, sz.y, sz.radius * (0.62 + 0.12 * Math.sin(timeSec * 8 + sz.id)));

      // Roiling dark stormcloud canopy overhead
      const cloudY = sz.y - 88;
      const puffCount = 5;
      for (let c = 0; c < puffCount; c++) {
        const ang = timeSec * 0.8 + (c * Math.PI * 2) / puffCount + sz.id;
        const px = sz.x + Math.cos(ang) * (sz.radius * 0.34);
        const py = cloudY + Math.sin(ang) * 14;
        ug.fillStyle(0x1e1b4b, 0.68 * fade);
        ug.fillEllipse(px, py, 94, 48);
        ug.fillStyle(0x312e81, 0.52 * fade);
        ug.fillEllipse(px - 6, py - 6, 68, 34);
      }
      // Electric violet-cyan core flash inside cloud
      ug.fillStyle(0x93c5fd, 0.38 * fade * pulse);
      ug.fillEllipse(sz.x, cloudY + 4, 92, 32);
    }

    // 5e. Ice Lv.5 Ultimate: Giant Rolling Avalanche Snowball!
    for (const av of state.avalanches) {
      const progress = Math.min(1, av.distanceTraveled / Math.max(1, av.maxDistance));
      const fade = progress > 0.84 ? Math.max(0, 1 - (progress - 0.84) / 0.16) : 1;
      const grow = 0.72 + Math.min(1, progress * 1.4) * 0.42;
      const r = 30 * grow;
      const spin = av.distanceTraveled * 0.085;
      const gg = this.groundFxGraphics;
      const ug = this.unitHudGraphics;

      // Frozen ground wake trail behind the snowball
      const trailLen = Math.min(av.distanceTraveled, 140);
      const backX = av.x - Math.cos(av.angle) * trailLen;
      const backY = av.y - Math.sin(av.angle) * trailLen;
      gg.lineStyle(r * 1.5, 0x7dd3fc, 0.24 * fade);
      gg.beginPath();
      gg.moveTo(backX, backY + 8);
      gg.lineTo(av.x, av.y + 8);
      gg.strokePath();
      gg.lineStyle(r * 0.85, 0xe0f2fe, 0.32 * fade);
      gg.beginPath();
      gg.moveTo(backX, backY + 8);
      gg.lineTo(av.x, av.y + 8);
      gg.strokePath();

      // Ground shadow under giant snowball
      ug.fillStyle(0x0f172a, 0.44 * fade);
      ug.fillEllipse(av.x, av.y + r * 0.65, r * 2.1, r * 0.9);

      // Outer frosty blizzard halo
      ug.fillStyle(0x38bdf8, 0.24 * fade);
      ug.fillCircle(av.x, av.y - r * 0.25, r * 1.38);
      // Giant snow boulder body
      ug.fillStyle(0xbae6fd, 0.96 * fade);
      ug.fillCircle(av.x, av.y - r * 0.25, r);
      ug.fillStyle(0xf0f9ff, 0.98 * fade);
      ug.fillCircle(av.x - r * 0.18, av.y - r * 0.42, r * 0.78);
      ug.lineStyle(2.4, 0x38bdf8, 0.9 * fade);
      ug.strokeCircle(av.x, av.y - r * 0.25, r);

      // Rotating embedded glacial ice chunks & snow ridges showing rolling motion
      for (let k = 0; k < 5; k++) {
        const a = spin + (k * Math.PI * 2) / 5;
        const cx = av.x + Math.cos(a) * (r * 0.56);
        const cy = av.y - r * 0.25 + Math.sin(a) * (r * 0.56);
        ug.fillStyle(k % 2 === 0 ? 0x38bdf8 : 0x7dd3fc, 0.85 * fade);
        ug.fillCircle(cx, cy, r * 0.2);
      }
      // Flying snow spray flakes around the snowball
      for (let f = 0; f < 4; f++) {
        const fa = -av.angle + (f - 1.5) * 0.55 + Math.sin(timeSec * 20 + f) * 0.2;
        const fx = av.x + Math.cos(fa) * (r * 1.35);
        const fy = av.y - r * 0.2 + Math.sin(fa) * (r * 1.1);
        ug.fillStyle(0xffffff, 0.85 * fade);
        ug.fillCircle(fx, fy, 3.2);
      }
    }
  }

  private syncTower(
    tower: TowerEntity,
    timeSec: number,
    selected: boolean,
    popScale: number,
    rallied = false,
    shinobiEmpowered = false,
  ): void {
    const maxSpriteTier = tower.type === 'barracks' ? 5 : 4;
    const spriteTier = Math.min(maxSpriteTier, tower.level);
    const texKey =
      (tower.type === 'archer' || tower.type === 'hydra') && tower.level >= 3 && tower.specialization
        ? `tower-${tower.type}-4-${tower.specialization}`
        : tower.type === 'artillery'
          ? tower.level >= 3 && tower.specialization === 'tank_cannon'
            ? 'tower-artillery-base-4'
            : tower.level >= 3 && tower.specialization === 'machine_cannon'
              ? tower.level >= 4
                ? 'tower-artillery-base-4'
                : 'tower-artillery-base-3'
              : `tower-artillery-base-${spriteTier}`
          : `tower-${tower.type}-${spriteTier}`;
    let spr = this.towerSprites.get(tower.id);
    if (!spr) {
      spr = addGameSprite(this.scene, tower.x, tower.y + 12, texKey).setOrigin(0.5, 0.9);
      this.towerSprites.set(tower.id, spr);
    } else {
      setGameSpriteFrame(spr, texKey);
    }

    // Smooth visual gun-aim interpolation (tracks targets organically instead of hard snapping!)
    let visualAim = this.towerVisualAim.get(tower.id);
    if (visualAim === undefined) {
      visualAim = tower.aimAngle;
    } else {
      const trackSpeed = tower.fireAnim > 0.72 ? 0.55 : 0.24;
      visualAim = lerpAngle(visualAim, tower.aimAngle, trackSpeed);
    }
    this.towerVisualAim.set(tower.id, visualAim);

    const baseScale =
      tower.level === 1
        ? 0.54
        : tower.level === 2
          ? 0.58
          : tower.level === 3
            ? 0.62
            : tower.level === 4
              ? 0.66
              : tower.level === 5
                ? 0.7
                : 0.73;
    const recoilSq = tower.type === 'artillery' ? tower.fireAnim * 0.055 : tower.fireAnim * 0.04;
    spr.setPosition(tower.x, tower.y + 12);
    spr.setScale(baseScale * popScale * (1 + recoilSq), baseScale * popScale * (1 - recoilSq));
    const towerDepth = 10 + tower.y * 0.0075;
    spr.setDepth(towerDepth);

    // Rotatable Artillery Gun Turret mounted cleanly on the cupola swivel ring!
    if (tower.type === 'artillery') {
      const turretFrame =
        tower.level <= 1
          ? VFX_FRAME.TURRET_ARTILLERY_1
          : tower.level === 2
            ? VFX_FRAME.TURRET_ARTILLERY_2
            : tower.specialization === 'machine_cannon'
              ? VFX_FRAME.TURRET_ARTILLERY_MACHINE
              : VFX_FRAME.TURRET_ARTILLERY_TANK;
      let turretSpr = this.towerTurretSprites.get(tower.id);
      if (!turretSpr) {
        turretSpr = this.scene.add
          .image(tower.x, tower.y, VFX_ATLAS_KEY, turretFrame)
          .setOrigin(36 / 116, 0.5);
        this.towerTurretSprites.set(tower.id, turretSpr);
      } else if (turretSpr.frame.name !== turretFrame) {
        turretSpr.setFrame(turretFrame);
      }

      const metrics = getArtilleryTurretMetrics(tower.level, tower.specialization);
      const pivotX = tower.x;
      const pivotY = tower.y + metrics.pivotOffsetY * popScale;
      const recoilEase = tower.fireAnim > 0 ? Math.sin(Math.min(1, tower.fireAnim) * Math.PI * 0.65) : 0;
      const recoilDist = (tower.level >= 4 ? 7.5 : tower.level === 3 ? 6.0 : 4.8) * recoilEase;
      const aimCos = Math.cos(visualAim);
      const aimSin = Math.sin(visualAim);
      const facingLeft = aimCos < 0;
      // Catapult throwing arm whips upward slightly as it fires; cannons kick straight backward along barrel axis!
      const whipPitch = tower.level <= 1 ? (facingLeft ? 1 : -1) * recoilEase * 0.34 : 0;
      const turretScale = (baseScale / 0.62) * popScale * (0.68 / RENDER_DPR);

      turretSpr
        .setPosition(pivotX - aimCos * recoilDist, pivotY - aimSin * recoilDist)
        .setRotation(visualAim + whipPitch)
        .setFlipY(facingLeft)
        .setScale(turretScale)
        .setDepth(towerDepth + 0.08)
        .setVisible(true);
    } else {
      const strayTurret = this.towerTurretSprites.get(tower.id);
      if (strayTurret) strayTurret.setVisible(false);
    }

    const gg = this.groundFxGraphics;
    gg.fillStyle(0x1b3016, 0.52);
    gg.fillEllipse(tower.x, tower.y + 9, 60 * popScale, 33 * popScale);
    // Subtle crimson aura below Barracks, Artillery & Archers boosted by Warrior Lv.5+ Map-Wide Rally!
    if (rallied) {
      const rPulse = 0.55 + Math.sin(timeSec * 5.2 + tower.id) * 0.2;
      gg.fillStyle(0xdc2626, 0.16 * rPulse);
      gg.fillEllipse(tower.x, tower.y + 8, 86 * popScale, 50 * popScale);
      gg.lineStyle(2.4, 0xef4444, 0.78 * rPulse);
      gg.strokeEllipse(tower.x, tower.y + 8, 86 * popScale, 50 * popScale);
      gg.lineStyle(1.3, 0xfca5a5, 0.5 * rPulse);
      gg.strokeEllipse(tower.x, tower.y + 8, 72 * popScale, 42 * popScale);
    }
    // Shimmering cyan-violet aura below ALL towers (including Mages!) boosted by Shinobi Lv.5+ Shadow Tempo Aura!
    if (shinobiEmpowered) {
      const sPulse = 0.6 + Math.sin(timeSec * 6.4 + tower.id * 1.3) * 0.22;
      gg.fillStyle(0x38bdf8, 0.13 * sPulse);
      gg.fillEllipse(tower.x, tower.y + 8, 88 * popScale, 52 * popScale);
      gg.lineStyle(2.2, 0x38bdf8, 0.78 * sPulse);
      gg.strokeEllipse(tower.x, tower.y + 8, 88 * popScale, 52 * popScale);
      gg.lineStyle(1.4, 0xc084fc, 0.65 * sPulse);
      gg.strokeEllipse(tower.x, tower.y + 8, 76 * popScale, 44 * popScale);
    }
    const isMaxAura = tower.level >= 4;
    const isUltimateTier = tower.level >= 5;
    if (isMaxAura) {
      // High-tier towers get a rich rotating geometric rune aura; ultimate Lv.5/Lv.6 adds a golden sovereign outer ring!
      const flare = tower.fireAnim;
      const isVolley = tower.type === 'archer' && tower.specialization === 'multishot';
      const isRapid = tower.type === 'archer' && tower.specialization === 'rapid';
      const isFireblast = tower.type === 'hydra' && tower.specialization === 'fireblast';
      const isTriHydra = tower.type === 'hydra' && tower.specialization === 'tri_hydra';
      const primaryCol =
        isVolley
          ? 0x34d399
          : isRapid
            ? 0xf97316
            : isFireblast
              ? 0xff4500
              : isTriHydra
                ? 0xffb703
                : tower.type === 'barracks'
                  ? 0x3b82f6
                  : tower.type === 'ice'
                    ? 0x56d8ff
                    : tower.type === 'mage'
                      ? 0x60a5fa
                      : 0xff8b2b;
      const nodeCol =
        isVolley
          ? 0xa7f3d0
          : isRapid
            ? 0xfef08a
            : isFireblast
              ? 0xffd166
              : isTriHydra
                ? 0xfff3b0
                : tower.type === 'barracks'
                  ? 0xffe478
                  : tower.type === 'ice'
                    ? 0xe0fbff
                    : tower.type === 'mage'
                      ? 0xe0f2fe
                      : 0xffe478;
      const spokes = tower.type === 'mage' || tower.type === 'artillery' || tower.type === 'hydra' ? 8 : 6;
      const speed = (isRapid || isTriHydra ? 1.85 : 1.15) * (isUltimateTier ? 1.25 : 1);
      const runeRx = ((isUltimateTier ? 51 : 46) + flare * 7) * popScale;
      const runeRy = runeRx * 0.62;
      const runeAlpha = (isUltimateTier ? 0.72 : 0.62) + 0.14 * Math.sin(timeSec * 3.8 + tower.id) + flare * 0.25;
      const rot = timeSec * speed + tower.id;

      gg.fillStyle(primaryCol, (isUltimateTier ? 0.16 : 0.12) + flare * 0.12);
      gg.fillEllipse(tower.x, tower.y + 7, runeRx * 2, runeRy * 2);
      gg.lineStyle((isUltimateTier ? 2.8 : 2.4) + flare * 1.4, primaryCol, runeAlpha);
      gg.strokeEllipse(tower.x, tower.y + 7, runeRx * 2, runeRy * 2);
      gg.lineStyle(1.4, nodeCol, runeAlpha * 0.78);
      gg.strokeEllipse(tower.x, tower.y + 7, runeRx * 1.52, runeRy * 1.52);

      if (isUltimateTier) {
        const goldPulse = 0.65 + 0.22 * Math.sin(timeSec * 5 + tower.id);
        gg.lineStyle(2.0, 0xffe478, goldPulse);
        gg.strokeEllipse(tower.x, tower.y + 7, runeRx * 2.22, runeRy * 2.22);
      }

      gg.lineStyle(1.4, primaryCol, runeAlpha * 0.85);
      for (let i = 0; i < spokes; i++) {
        const a1 = rot + (i * Math.PI * 2) / spokes;
        const a2 = rot + ((i + 2) * Math.PI * 2) / spokes;
        const x1 = tower.x + Math.cos(a1) * runeRx;
        const y1 = tower.y + 7 + Math.sin(a1) * runeRy;
        const x2 = tower.x + Math.cos(a2) * runeRx;
        const y2 = tower.y + 7 + Math.sin(a2) * runeRy;
        gg.beginPath();
        gg.moveTo(x1, y1);
        gg.lineTo(x2, y2);
        gg.strokePath();
        gg.fillStyle(isUltimateTier && i % 2 === 0 ? 0xffe478 : nodeCol, runeAlpha);
        gg.fillCircle(x1, y1, (isUltimateTier ? 3.1 : 2.5) + flare * 1.1);
      }
    }
    if (selected) {
      gg.lineStyle(3, 0xffe478, 0.95);
      gg.strokeEllipse(tower.x, tower.y + 6, 70, 42);
      if (tower.type === 'barracks' && tower.rallyX !== undefined && tower.rallyY !== undefined) {
        // Draw blue Kingdom Rush rally flag marker on the road!
        const rx = tower.rallyX;
        const ry = tower.rallyY;
        gg.lineStyle(2.2, 0x60a5fa, 0.85);
        gg.strokeCircle(rx, ry, 20);
        gg.fillStyle(0x3b82f6, 0.2);
        gg.fillCircle(rx, ry, 20);
        this.unitHudGraphics.lineStyle(2.4, 0xf5efe0, 1);
        this.unitHudGraphics.beginPath();
        this.unitHudGraphics.moveTo(rx, ry + 3);
        this.unitHudGraphics.lineTo(rx, ry - 22);
        this.unitHudGraphics.strokePath();
        this.unitHudGraphics.fillStyle(0x3b82f6, 1);
        this.unitHudGraphics.fillTriangle(rx, ry - 22, rx + 15, ry - 16, rx, ry - 10);
      }
    }

    // Mage Tower (Lv.1-3) rotating arcane rune circle on the ground (Lv.4 uses enhanced max aura above)
    if (tower.type === 'mage' && tower.level < 4) {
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
    } else if (tower.type === 'ice') {
      // Ice Tower subtle shimmering frost halo on the ground!
      const lv = tower.level;
      const pulse = Math.sin(timeSec * 3.2 + tower.id) * 2.5;
      const rx = (34 + lv * 3 + pulse + tower.fireAnim * 10) * popScale;
      const ry = rx * 0.62;
      gg.fillStyle(0x7be8ff, 0.14 + tower.fireAnim * 0.22);
      gg.fillEllipse(tower.x, tower.y + 7, rx * 2, ry * 2);
      gg.lineStyle(1.8 + tower.fireAnim * 1.5, 0xb8f5ff, 0.55 + tower.fireAnim * 0.35);
      gg.strokeEllipse(tower.x, tower.y + 7, rx * 2, ry * 2);
    } else if (tower.type === 'hydra' && tower.level < 4) {
      // Hydra Fire Tower flickering volcanic heat halo!
      const lv = tower.level;
      const pulse = Math.sin(timeSec * 5.2 + tower.id) * 2.5;
      const rx = (33 + lv * 3 + pulse + tower.fireAnim * 8) * popScale;
      const ry = rx * 0.62;
      gg.fillStyle(0xff5a1f, 0.14 + tower.fireAnim * 0.2);
      gg.fillEllipse(tower.x, tower.y + 7, rx * 2, ry * 2);
      gg.lineStyle(1.8 + tower.fireAnim * 1.4, 0xffae34, 0.55 + tower.fireAnim * 0.35);
      gg.strokeEllipse(tower.x, tower.y + 7, rx * 2, ry * 2);
    }

    const ug = this.unitHudGraphics;
    if (tower.type === 'archer') {
      const chargeRatio = tower.maxCooldown > 0 ? 1 - Math.min(1, tower.cooldown / tower.maxCooldown) : 1;
      const drawT = tower.fireAnim > 0.25 ? 0 : Math.min(1, Math.max(0, (chargeRatio - 0.12) / 0.88));
      const snapVibe = tower.fireAnim > 0 ? Math.sin(tower.fireAnim * Math.PI * 6) * tower.fireAnim * 2.5 : 0;

      const ax = tower.x;
      const ay = tower.y - (tower.level >= 3 ? 46 : 40);
      const cos = Math.cos(visualAim);
      const sin = Math.sin(visualAim);
      const px = -sin;
      const py = cos;

      if (tower.specialization === 'rapid') {
        // Rapid Crossbow: Heavy aimed repeating crossbow/ballista stock + steel prod + bolt recoil!
        const kick = tower.fireAnim > 0 ? tower.fireAnim * 4.5 : 0;
        const bx = ax - cos * kick;
        const by = ay - sin * kick;
        const prodX = bx + cos * 10;
        const prodY = by + sin * 10;
        const span = 10.5 - drawT * 1.4;
        const lTipX = prodX - cos * 3 + px * span;
        const lTipY = prodY - sin * 3 + py * span;
        const rTipX = prodX - cos * 3 - px * span;
        const rTipY = prodY - sin * 3 - py * span;

        // Crossbow wooden/steel stock rail aligned strictly along visualAim
        ug.lineStyle(4.2, 0x3b2818, 1);
        ug.beginPath();
        ug.moveTo(bx - cos * 8, by - sin * 8);
        ug.lineTo(prodX + cos * 6, prodY + sin * 6);
        ug.strokePath();
        ug.lineStyle(2.0, 0xf97316, 0.95);
        ug.beginPath();
        ug.moveTo(bx - cos * 4, by - sin * 4);
        ug.lineTo(prodX + cos * 5, prodY + sin * 5);
        ug.strokePath();

        // Steel crossbow prod limbs
        ug.lineStyle(3.0, 0xf59e0b, 1);
        ug.beginPath();
        ug.moveTo(lTipX, lTipY);
        ug.lineTo(prodX, prodY);
        ug.lineTo(rTipX, rTipY);
        ug.strokePath();

        // Taut bowstring & loaded rapid bolt
        const nockX = prodX - cos * (2 + drawT * 7.5) + px * snapVibe;
        const nockY = prodY - sin * (2 + drawT * 7.5) + py * snapVibe;
        ug.lineStyle(1.3, 0xfef08a, 0.92);
        ug.beginPath();
        ug.moveTo(lTipX, lTipY);
        ug.lineTo(nockX, nockY);
        ug.lineTo(rTipX, rTipY);
        ug.strokePath();

        if (tower.fireAnim <= 0.35) {
          ug.lineStyle(2.2, 0xffe066, 1);
          ug.beginPath();
          ug.moveTo(nockX, nockY);
          ug.lineTo(prodX + cos * 10, prodY + sin * 10);
          ug.strokePath();
        } else {
          // Crisp crossbow muzzle spark along aim direction!
          const mf = (tower.fireAnim - 0.35) / 0.65;
          ug.fillStyle(0xff922b, mf * 0.85);
          ug.fillCircle(prodX + cos * 8, prodY + sin * 8, 6 * mf);
        }
      } else {
        const bowCenterX = ax + cos * (8 - drawT * 1.2);
        const bowCenterY = ay + sin * (8 - drawT * 1.2);
        const limbSpan = (tower.level >= 4 ? 10.5 : 8.8) - drawT * 1.4;
        const tipBack = 2.5 + drawT * 2.4;
        const topX = bowCenterX - cos * tipBack + px * limbSpan;
        const topY = bowCenterY - sin * tipBack + py * limbSpan;
        const botX = bowCenterX - cos * tipBack - px * limbSpan;
        const botY = bowCenterY - sin * tipBack - py * limbSpan;

        const bowColor =
          tower.specialization === 'multishot'
            ? 0x4ade80
            : tower.level === 3
              ? 0xffd24c
              : 0xe5ae5c;
        ug.lineStyle(tower.level >= 4 ? 2.8 : 2.4, bowColor, 1);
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
          const arrowCount = tower.specialization === 'multishot' ? 3 : 1;
          for (let aIdx = 0; aIdx < arrowCount; aIdx++) {
            const spread = arrowCount > 1 ? (aIdx - 1) * 0.22 : 0;
            const ac = Math.cos(visualAim + spread);
            const as = Math.sin(visualAim + spread);
            const tipX = nockX + ac * 14;
            const tipY = nockY + as * 14;
            ug.lineStyle(1.8, 0xf5dfa8, 1);
            ug.beginPath();
            ug.moveTo(nockX, nockY);
            ug.lineTo(tipX, tipY);
            ug.strokePath();
            ug.fillStyle(tower.specialization === 'multishot' ? 0x6ee7b7 : 0xe2ebf2, 1);
            ug.fillCircle(tipX, tipY, 1.9);
          }
        }
      }
    } else if (tower.type === 'artillery' && tower.fireAnim > 0.35) {
      // Directional Artillery muzzle blast + cannon smoke ring aligned to the exact rotated barrel tip!
      const f = (tower.fireAnim - 0.35) / 0.65;
      const metrics = getArtilleryTurretMetrics(tower.level, tower.specialization);
      const isHeavy = tower.level >= 3 && tower.specialization !== 'machine_cannon';
      const cos = Math.cos(visualAim);
      const sin = Math.sin(visualAim);
      const px = -sin;
      const py = cos;
      const recoilOff = (tower.level >= 4 ? 5 : 3.5) * f;
      const mx = tower.x + cos * (metrics.barrelLength - recoilOff);
      const my = tower.y + metrics.pivotOffsetY * popScale + sin * (metrics.barrelLength - recoilOff);

      // Forward directional smoke plume
      if (tower.level >= 2) {
        ug.fillStyle(0x524c48, f * 0.48);
        ug.fillCircle(mx + cos * 9, my + sin * 9, (isHeavy ? 17 : 12) * f);
      }
      // Pointed conical flame jet shooting straight out of the barrel mouth!
      const jetLen = (isHeavy ? 26 : 18) * f;
      const jetW = (isHeavy ? 10 : 7) * f;
      ug.fillStyle(0xff6b1a, f * 0.9);
      ug.fillTriangle(
        mx + px * jetW,
        my + py * jetW,
        mx - px * jetW,
        my - py * jetW,
        mx + cos * jetLen,
        my + sin * jetLen,
      );
      ug.fillStyle(0xffa938, f * 0.92);
      ug.fillCircle(mx, my, (isHeavy ? 14 : 10) * f);
      ug.fillStyle(0xfff4a3, f);
      ug.fillCircle(mx + cos * 3, my + sin * 3, (isHeavy ? 7.5 : 5.5) * f);
    } else if (tower.type === 'hydra') {
      if (tower.specialization === 'tri_hydra' && tower.headFireAnims) {
        // Directional flame-spit cone on each of the 3 Hydra heads along its own aim angle!
        const offsets = [
          { dx: 0, dy: -54 },
          { dx: -21, dy: -38 },
          { dx: 21, dy: -38 },
        ];
        tower.headFireAnims.forEach((anim, idx) => {
          if (anim <= 0.25) return;
          const f = (anim - 0.25) / 0.75;
          const off = offsets[idx % offsets.length];
          const ha = tower.headAimAngles?.[idx] ?? visualAim;
          const hc = Math.cos(ha);
          const hs = Math.sin(ha);
          const hx = tower.x + off.dx + hc * 8;
          const hy = tower.y + off.dy + hs * 6;
          ug.fillStyle(0xff5a1f, f * 0.85);
          ug.fillTriangle(
            hx - hs * 6 * f,
            hy + hc * 6 * f,
            hx + hs * 6 * f,
            hy - hc * 6 * f,
            hx + hc * 18 * f,
            hy + hs * 18 * f,
          );
          ug.fillStyle(0xfff3a3, f);
          ug.fillCircle(hx, hy, 5.5 * f);
        });
      } else if (tower.fireAnim > 0.3) {
        const f = (tower.fireAnim - 0.3) / 0.7;
        const isBlast = tower.specialization === 'fireblast';
        const cos = Math.cos(visualAim);
        const sin = Math.sin(visualAim);
        const hx = tower.x + cos * 12;
        const hy = tower.y - (isBlast ? 54 : 46) + sin * 8;
        ug.fillStyle(0xff4500, f * 0.85);
        ug.fillTriangle(
          hx - sin * (isBlast ? 10 : 7) * f,
          hy + cos * (isBlast ? 10 : 7) * f,
          hx + sin * (isBlast ? 10 : 7) * f,
          hy - cos * (isBlast ? 10 : 7) * f,
          hx + cos * (isBlast ? 26 : 18) * f,
          hy + sin * (isBlast ? 26 : 18) * f,
        );
        ug.fillStyle(0xfff3a3, f);
        ug.fillCircle(hx, hy, (isBlast ? 9 : 6) * f);
      }
    } else if ((tower.type === 'ice' || tower.type === 'mage') && tower.fireAnim > 0.35) {
      // Directional crystalline / arcane cast focus emitter aimed straight toward the fired bolt!
      const f = (tower.fireAnim - 0.35) / 0.65;
      const cos = Math.cos(visualAim);
      const sin = Math.sin(visualAim);
      const oy = tower.type === 'mage' ? -46 : -44;
      const fx = tower.x + cos * 12;
      const fy = tower.y + oy + sin * 8;
      const col = tower.type === 'ice' ? 0x7dd3fc : 0xc084fc;
      ug.fillStyle(col, f * 0.82);
      ug.fillTriangle(
        fx - sin * 5 * f,
        fy + cos * 5 * f,
        fx + sin * 5 * f,
        fy - cos * 5 * f,
        fx + cos * 18 * f,
        fy + sin * 18 * f,
      );
      ug.fillStyle(0xffffff, f * 0.95);
      ug.fillCircle(fx, fy, 4.5 * f);
    }

    const visiblePips = Math.min(5, tower.level);
    const overchargeTier = Math.max(0, tower.level - 5);
    const pipSpacing = visiblePips >= 5 ? 7.6 : 8.5;
    const startX = tower.x - ((visiblePips - 1) * pipSpacing) / 2;
    for (let i = 0; i < visiblePips; i++) {
      const isAscended = overchargeTier >= 6 && i < overchargeTier - 5;
      const isOvercharged = overchargeTier > 0 && i < overchargeTier;
      const isLv4Pip = i === 3 && Boolean(tower.specialization);
      const isMaxPip = i === 4;
      const pipCol = isAscended
        ? 0xff5ec4
        : isOvercharged
          ? 0x38bdf8
          : isMaxPip
            ? 0xfff08a
            : isLv4Pip
              ? tower.specialization === 'multishot'
                ? 0x34d399
                : tower.specialization === 'rapid'
                  ? 0xf97316
                  : tower.specialization === 'fireblast'
                    ? 0xff4500
                    : 0xffb703
              : 0xffd24c;
      const px = startX + i * pipSpacing;
      const py = tower.y + 16;
      ug.fillStyle(0x21190e, 1);
      ug.fillCircle(px, py, isOvercharged || isMaxPip ? 5.2 : isLv4Pip ? 4.7 : 4.2);
      ug.fillStyle(pipCol, 1);
      ug.fillCircle(px, py, isOvercharged || isMaxPip ? 3.6 : isLv4Pip ? 3.1 : 2.8);
      if (isOvercharged || isMaxPip) {
        ug.fillStyle(0xffffff, 0.95);
        ug.fillCircle(px - 0.8, py - 0.8, 1.3);
      }
    }
  }

  private syncSoldier(s: SoldierEntity, inspired: boolean): void {
    let spr = this.soldierSprites.get(s.id);
    if (!spr) {
      const pooled = this.soldierSpritePool.pop();
      if (pooled) {
        spr = pooled.setPosition(s.x, s.y + 6).setOrigin(0.5, 0.92).setAlpha(1).setRotation(0).clearTint().setVisible(true);
      } else {
        spr = addGameSprite(this.scene, s.x, s.y + 6, 'ally-soldier').setOrigin(0.5, 0.92);
      }
      this.soldierSprites.set(s.id, spr);
    }

    const lunge = s.attackAnim > 0 ? Math.sin((s.attackAnim / 0.18) * Math.PI) * 6 * s.facing : 0;
    const tilt = s.attackAnim > 0 ? s.facing * 0.2 * (s.attackAnim / 0.18) : 0;
    const soldierScale = s.isTemporary ? 0.39 : 0.38 + (s.level - 1) * 0.018;

    spr.setPosition(s.x + lunge, s.y + 7);
    spr.setScale(soldierScale);
    spr.setFlipX(s.facing < 0);
    spr.setRotation(tilt);
    spr.setDepth(10 + s.y * 0.0075);

    if (s.hurtFlash > 0) {
      spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else if (s.isTemporary) {
      spr.setTint(0xffe799).setTintMode(Phaser.TintModes.MULTIPLY);
    } else if (s.level >= 5) {
      spr.setTint(0xfff4c2).setTintMode(Phaser.TintModes.MULTIPLY);
    } else if (s.level >= 4) {
      spr.setTint(0xdbeafe).setTintMode(Phaser.TintModes.MULTIPLY);
    } else {
      spr.clearTint();
    }

    const gg = this.groundFxGraphics;
    gg.fillStyle(0x1b2b18, 0.45);
    gg.fillEllipse(s.x, s.y + 7, 22 + (s.level - 1) * 1.5, 9 + (s.level - 1) * 0.5);

    if (!s.isTemporary && s.level >= 3) {
      // Visual armor/rank ring under upgraded Barracks infantry!
      const rankCol = s.level >= 5 ? 0xffd24c : s.level >= 4 ? 0x60a5fa : 0x93c5fd;
      gg.lineStyle(s.level >= 5 ? 2.1 : 1.5, rankCol, s.level >= 5 ? 0.85 : 0.62);
      gg.strokeEllipse(s.x, s.y + 7, 26 + (s.level - 3) * 3, 12 + (s.level - 3) * 1.2);
    }

    if (inspired) {
      gg.lineStyle(1.8, 0xffe066, 0.65);
      gg.strokeEllipse(s.x, s.y + 7, 30, 14);
    }
    if (s.buffTimer && s.buffTimer > 0) {
      // Warhorn Rally golden-fury ring around empowered Barracks infantry!
      gg.lineStyle(2.4, 0xffae34, 0.9);
      gg.strokeEllipse(s.x, s.y + 7, 34, 16);
      this.unitHudGraphics.fillStyle(0xffe478, 0.9);
      this.unitHudGraphics.fillCircle(s.x, s.y - 34, 2.5);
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
    if (!h.alive) {
      this.heroAfterimageSprite.setVisible(false);
      this.shadowPartnerSprite.setVisible(false);
      return;
    }

    const moving = Math.hypot(h.rallyX - h.x, h.rallyY - h.y) > 4;

    // Choose hand-painted Hero pose based on selected Hero Roster character & Lv.3 weapon!
    let poseKey =
      h.heroId === 'lyra'
        ? 'ally-lyra'
        : h.heroId === 'ninja'
          ? h.weaponSpec === 'dual_katana'
            ? 'ally-ninja-katana'
            : h.weaponSpec === 'claw'
              ? 'ally-ninja-claw'
              : 'ally-ninja'
          : h.weaponSpec === 'greatsword'
            ? 'ally-hero-greatsword'
            : h.weaponSpec === 'polearm'
              ? 'ally-hero-polearm'
              : 'ally-hero';
    // Compact Hero scale (~22% smaller to blend cleanly with battlefield scale, normalized for 128px vs 160px textures)
    const is128Tex = poseKey === 'ally-hero' || poseKey === 'ally-hero-walk' || poseKey === 'ally-hero-slash' || poseKey === 'ally-hero-cleave';
    const baseScale = is128Tex ? 0.45 : 0.39;
    let scaleX = baseScale;
    let scaleY = baseScale;
    let offsetX = 0;
    let offsetY = 0;
    let extraRot = 0;
    let showAfterimage = false;
    let afterX = h.x;
    let afterY = h.y + 8;
    let afterAlpha = 0;
    let afterTint = 0x38bdf8;
    const ug = this.unitHudGraphics;

    const swingParity = h.attackSwingCount % 2 === 0 ? 1 : -1;
    const atkDur = Math.max(0.08, h.attackAnimMax || 0.2);
    const atkT = h.attackAnim > 0 ? Math.max(0, Math.min(1, 1 - h.attackAnim / atkDur)) : 0;

    if (h.cleaveAnim > 0) {
      const cDur = h.heroId === 'lyra' || (h.heroId === 'ninja' && h.weaponSpec === 'claw') ? 0.4 : 0.42;
      const cT = Math.max(0, Math.min(1, 1 - h.cleaveAnim / cDur));
      if (h.heroId === 'gerald' && !h.weaponSpec) {
        poseKey = 'ally-hero-cleave';
        const leap = Math.sin(cT * Math.PI) * 14;
        offsetY = -leap;
        offsetX = h.facing * Math.sin(cT * Math.PI) * 10;
        scaleX = 0.51;
        scaleY = 0.51;
      } else if (h.heroId === 'gerald' && h.weaponSpec === 'greatsword') {
        // Giant Sword Storm tornado whirlwind spin!
        const leap = Math.sin(cT * Math.PI) * 15;
        offsetY = -leap;
        scaleX = baseScale * 1.14;
        scaleY = baseScale * 1.1;
        extraRot = cT * Math.PI * 6 * h.facing;
        showAfterimage = true;
        afterX = h.x - h.facing * 5;
        afterY = h.y + 8 - leap * 0.6;
        afterAlpha = 0.34 * (1 - cT);
        afterTint = 0xf59e0b;
      } else if (h.heroId === 'gerald' && h.weaponSpec === 'polearm') {
        // Earthshatter: Heroic leap up -> crashing polearm ground slam!
        if (cT < 0.45) {
          const p = cT / 0.45;
          offsetY = -Math.sin(p * Math.PI * 0.5) * 19;
          offsetX = -h.facing * p * 5;
          extraRot = -h.facing * p * 0.32;
          scaleX = baseScale * 0.94;
          scaleY = baseScale * 1.12;
        } else {
          const p = (cT - 0.45) / 0.55;
          const slam = 1 - Math.pow(1 - Math.min(1, p * 2.2), 2);
          offsetY = -(1 - slam) * 19;
          offsetX = h.facing * slam * 13;
          extraRot = h.facing * (0.34 * (1 - p * 0.5));
          scaleX = baseScale * (1.16 - p * 0.14);
          scaleY = baseScale * (0.86 + p * 0.14);
        }
      } else if (h.heroId === 'lyra') {
        // Rain of Arrows: Poised upward leap + skyward bow draw & volley release!
        const leap = Math.sin(cT * Math.PI) * 11;
        offsetY = -leap;
        extraRot = -h.facing * Math.sin(cT * Math.PI) * 0.28;
        scaleX = baseScale * (0.96 + Math.sin(cT * Math.PI) * 0.08);
        scaleY = baseScale * (1.06 + Math.sin(cT * Math.PI) * 0.06);
      } else if (h.heroId === 'ninja' && h.weaponSpec === 'claw') {
        // Ninja Giant Piercing Spear: Deep rear coil -> explosive forward lunge along attackAngle!
        const aimCos = Math.cos(h.attackAngle);
        const aimSin = Math.sin(h.attackAngle);
        if (cT < 0.25) {
          const p = cT / 0.25;
          offsetX = -aimCos * 8 * p;
          offsetY = -aimSin * 4 * p;
          extraRot = -h.facing * 0.22 * p;
          scaleX = baseScale * 0.92;
          scaleY = baseScale * 1.1;
        } else {
          const p = (cT - 0.25) / 0.75;
          const thrust = Math.sin(Math.min(1, p * 1.5) * Math.PI * 0.5) * (1 - p * 0.6);
          offsetX = aimCos * 18 * thrust;
          offsetY = aimSin * 9 * thrust - 3 * thrust;
          extraRot = h.facing * 0.28 * thrust;
          scaleX = baseScale * (1 + 0.16 * thrust);
          scaleY = baseScale * (1 - 0.1 * thrust);
          showAfterimage = true;
          afterX = h.x - aimCos * 9;
          afterY = h.y + 8 - aimSin * 4;
          afterAlpha = 0.45 * (1 - p);
          afterTint = 0x38bdf8;
        }
      } else if (h.heroId === 'ninja') {
        // Ninja Shadow Explosion: High acrobatic 360° ninja flip!
        const leap = Math.sin(cT * Math.PI) * 16;
        offsetY = -leap;
        extraRot = cT * Math.PI * 2 * h.facing;
        scaleX = baseScale * 1.08;
        scaleY = baseScale * 1.08;
        showAfterimage = true;
        afterX = h.x - h.facing * 6;
        afterY = h.y + 8 - leap * 0.5;
        afterAlpha = 0.38 * (1 - cT);
        afterTint = 0xf43f5e;
      }
    } else if (h.sweepAnim > 0 && h.weaponSpec === 'polearm') {
      // Polearm wide sweeping cleave: coil back -> extended low-sweep drive!
      const sT = Math.max(0, Math.min(1, 1 - h.sweepAnim / 0.32));
      if (sT < 0.28) {
        const p = sT / 0.28;
        offsetX = -h.facing * p * 6;
        extraRot = -h.facing * p * 0.22;
        scaleX = baseScale * (1 - p * 0.07);
        scaleY = baseScale * (1 + p * 0.08);
      } else {
        const p = (sT - 0.28) / 0.72;
        const swing = Math.sin(p * Math.PI);
        offsetX = h.facing * swing * 15;
        offsetY = -swing * 3;
        extraRot = h.facing * (0.28 * swing - 0.06 * (1 - swing));
        scaleX = baseScale * (1 + swing * 0.14);
        scaleY = baseScale * (1 - swing * 0.08);
      }
    } else if (h.attackAnim > 0) {
      if (h.heroId === 'ninja' && h.attackKind === 'throw') {
        // NINJA THROWING STAR WHIP CHOREOGRAPHY: Coil back -> explosive arm-whip release -> damped spring recovery!
        const aimCos = Math.cos(h.attackAngle);
        const aimSin = Math.sin(h.attackAngle);
        if (atkT < 0.24) {
          // Snappy anticipation coil & hand draw-back
          const p = atkT / 0.24;
          offsetX = -h.facing * 5 * p;
          offsetY = 1.5 * p;
          extraRot = -h.facing * 0.18 * p;
          scaleX = baseScale * (1 - 0.08 * p);
          scaleY = baseScale * (1 + 0.09 * p);
        } else if (atkT < 0.66) {
          // Explosive forward whip-throw lunge & torso twist!
          const p = (atkT - 0.24) / 0.42;
          const snap = Math.sin(p * Math.PI * 0.75);
          offsetX = h.facing * (11 * snap) + aimCos * (3 * snap);
          offsetY = -3.8 * snap + aimSin * (2 * snap);
          extraRot = h.facing * (0.26 * snap + swingParity * 0.06 * snap);
          scaleX = baseScale * (1 + 0.13 * snap);
          scaleY = baseScale * (1 - 0.08 * snap);
          showAfterimage = true;
          afterX = h.x - h.facing * 5;
          afterY = h.y + 8;
          afterAlpha = 0.42 * (1 - p);
          afterTint = h.level >= 6 ? 0x38bdf8 : 0x94a3b8;
        } else {
          // Crisp follow-through recovery back to combat crouch
          const p = (atkT - 0.66) / 0.34;
          const rem = 1 - p;
          offsetX = h.facing * 5.5 * rem;
          offsetY = -1.5 * rem;
          extraRot = h.facing * 0.12 * rem;
          scaleX = baseScale * (1 + 0.05 * rem);
          scaleY = baseScale * (1 - 0.03 * rem);
        }

        // Animated Throwing Hand & Glowing Shuriken Release Glint right on Kage's whipping hand!
        const handProg = Math.min(1, atkT / 0.5);
        const whipAng = h.attackAngle + h.facing * swingParity * (1.25 - handProg * 2.05);
        const shoulderX = h.x + offsetX + h.facing * 4;
        const shoulderY = h.y - 23 + offsetY;
        const hx = shoulderX + Math.cos(whipAng) * (15 + handProg * 6);
        const hy = shoulderY + Math.sin(whipAng) * (11 + handProg * 4);
        const starCol = h.level >= 6 ? 0x38bdf8 : 0xe2e8f0;

        // Visible throwing-arm motion blur & claw-tip extension snapping along the throw arc!
        if (atkT >= 0.14 && atkT <= 0.62) {
          const armAlpha = Math.sin(((atkT - 0.14) / 0.48) * Math.PI);
          ug.lineStyle(5.2, 0x0f172a, armAlpha * 0.72);
          ug.beginPath();
          ug.moveTo(shoulderX, shoulderY);
          ug.lineTo(hx, hy);
          ug.strokePath();
          ug.lineStyle(2.2, starCol, armAlpha * 0.92);
          ug.beginPath();
          ug.moveTo(shoulderX + Math.cos(whipAng) * 5, shoulderY + Math.sin(whipAng) * 4);
          ug.lineTo(hx + Math.cos(whipAng) * 3, hy + Math.sin(whipAng) * 2);
          ug.strokePath();
        }

        if (atkT < 0.36) {
          // Glinting spinning shuriken poised in hand during wind-up / release snap!
          const sr = (h.level >= 6 ? 6.8 : 5.6) * (1 - atkT * 1.4);
          const spin = timeSec * 40 * swingParity;
          ug.lineStyle(2.0, starCol, 0.95);
          ug.beginPath();
          ug.moveTo(hx - Math.cos(spin) * sr, hy - Math.sin(spin) * sr);
          ug.lineTo(hx + Math.cos(spin) * sr, hy + Math.sin(spin) * sr);
          ug.moveTo(hx - Math.cos(spin + Math.PI * 0.5) * sr, hy - Math.sin(spin + Math.PI * 0.5) * sr);
          ug.lineTo(hx + Math.cos(spin + Math.PI * 0.5) * sr, hy + Math.sin(spin + Math.PI * 0.5) * sr);
          ug.strokePath();
          ug.fillStyle(0xffffff, 0.95);
          ug.fillCircle(hx, hy, 2.2);
        }
      } else if (h.heroId === 'lyra' && h.attackKind === 'bow') {
        // LYRA RANGER BOW RECOIL: Crisp backward recoil snap (NOT melee lunge!) opposite shot angle!
        const aimCos = Math.cos(h.attackAngle);
        const aimSin = Math.sin(h.attackAngle);
        const isGreat = h.weaponSpec === 'greatbow';
        const kick = Math.sin(Math.min(1, atkT * 1.6) * Math.PI * 0.5) * Math.pow(1 - atkT, 0.85) * (isGreat ? 8.5 : 5.2);
        offsetX = -aimCos * kick;
        offsetY = -aimSin * kick * 0.35 - (isGreat ? kick * 0.25 : 0);
        extraRot = -h.facing * (isGreat ? 0.16 : 0.1) * (1 - atkT);
        scaleX = baseScale * (1 - 0.07 * (1 - atkT));
        scaleY = baseScale * (1 + 0.07 * (1 - atkT));
      } else if (h.heroId === 'ninja') {
        // NINJA DUAL KATANA & BASE TWIN DAGGERS: Criss-cross alternating dash slashes + shadow-step afterimage!
        const isKatana = h.weaponSpec === 'dual_katana';
        const dashPeak = Math.sin(Math.min(1, atkT * 1.35) * Math.PI);
        const zigY = swingParity * (isKatana ? 4.5 : 2.5) * dashPeak;
        offsetX = h.facing * (isKatana ? 13 : 10) * dashPeak;
        offsetY = -4 * dashPeak + zigY * 0.4;
        extraRot = h.facing * (swingParity > 0 ? 0.28 : -0.18) * dashPeak;
        scaleX = baseScale * (1 + 0.13 * dashPeak);
        scaleY = baseScale * (1 - 0.09 * dashPeak);
        showAfterimage = dashPeak > 0.25;
        afterX = h.x - h.facing * 7;
        afterY = h.y + 8 - zigY * 0.5;
        afterAlpha = 0.46 * dashPeak;
        afterTint = isKatana ? (swingParity > 0 ? 0x38bdf8 : 0xf43f5e) : 0x7dd3fc;
      } else if (h.heroId === 'gerald' && h.weaponSpec === 'greatsword') {
        // GERALD GIANT GREATSWORD: Heavy overhead rear wind-up -> crushing downward cleave smash!
        if (atkT < 0.28) {
          const p = atkT / 0.28;
          offsetX = -h.facing * 6 * p;
          offsetY = -3 * p;
          extraRot = -h.facing * 0.25 * p;
          scaleX = baseScale * (1 - 0.08 * p);
          scaleY = baseScale * (1 + 0.1 * p);
        } else {
          const p = (atkT - 0.28) / 0.72;
          const slam = Math.sin(Math.min(1, p * 1.3) * Math.PI);
          offsetX = h.facing * 14 * slam;
          offsetY = 2.5 * slam;
          extraRot = h.facing * (0.31 * slam);
          scaleX = baseScale * (1 + 0.15 * slam);
          scaleY = baseScale * (1 - 0.11 * slam);
          showAfterimage = p < 0.45;
          afterX = h.x - h.facing * 5;
          afterY = h.y + 5;
          afterAlpha = 0.3 * (1 - p / 0.45);
          afterTint = 0xf59e0b;
        }
      } else if (h.heroId === 'gerald' && h.attackKind === 'throw') {
        // GERALD ANTI-AIR JAVELIN THROW: Lean back -> spear pitch lunge!
        if (atkT < 0.26) {
          const p = atkT / 0.26;
          offsetX = -h.facing * 5 * p;
          extraRot = -h.facing * 0.24 * p;
        } else {
          const p = (atkT - 0.26) / 0.74;
          const pitch = Math.sin(p * Math.PI);
          offsetX = h.facing * 10 * pitch;
          offsetY = -3 * pitch;
          extraRot = h.facing * 0.26 * pitch;
          scaleX = baseScale * (1 + 0.1 * pitch);
          scaleY = baseScale * (1 - 0.06 * pitch);
        }
      } else {
        // Base Paladin Gerald sword swing (anticipation -> snappy slash -> follow-through)
        if (h.heroId === 'gerald' && !h.weaponSpec) poseKey = 'ally-hero-slash';
        const slashBase = poseKey === 'ally-hero-slash' ? 0.48 : baseScale;
        if (atkT < 0.2) {
          const p = atkT / 0.2;
          offsetX = -h.facing * 3.5 * p;
          extraRot = -h.facing * 0.12 * p;
          scaleX = slashBase * 0.96;
          scaleY = slashBase * 1.05;
        } else {
          const p = (atkT - 0.2) / 0.8;
          const strike = Math.sin(p * Math.PI);
          offsetX = h.facing * 10.5 * strike;
          extraRot = h.facing * 0.18 * strike;
          scaleX = slashBase * (1 + 0.1 * strike);
          scaleY = slashBase * (1 - 0.06 * strike);
        }
      }
    } else if (moving) {
      if (h.heroId === 'gerald' && !h.weaponSpec) {
        const stepFrame = Math.floor(h.walkPhase / 1.8) % 2;
        poseKey = stepFrame === 0 ? 'ally-hero' : 'ally-hero-walk';
        scaleX = stepFrame === 0 ? 0.45 : 0.46;
        scaleY = scaleX;
      }
      offsetY = -Math.abs(Math.sin(h.walkPhase)) * (h.heroId === 'ninja' ? 4.4 : 3.2);
      if (h.heroId === 'ninja') {
        // Iconic forward ninja run lean!
        extraRot = h.facing * 0.12;
      }
    } else {
      const breath = Math.sin(timeSec * 3.2) * 0.008;
      scaleX = baseScale * (1 - breath * 0.4);
      scaleY = baseScale * (1 + breath);
    }

    setGameSpriteFrame(this.heroSprite, poseKey);

    this.heroSprite.setPosition(h.x + offsetX, h.y + 8 + offsetY);
    this.heroSprite.setScale(scaleX, scaleY);
    this.heroSprite.setFlipX(h.facing < 0);
    this.heroSprite.setRotation(extraRot + (moving && h.attackAnim <= 0 && h.cleaveAnim <= 0 ? Math.sin(h.walkPhase) * 0.05 : 0));
    this.heroSprite.setDepth(10 + h.y * 0.0075);

    if (h.hurtFlash > 0) {
      this.heroSprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else {
      this.heroSprite.clearTint();
    }

    // Translucent Dash / Whip-Throw Afterimage Silhouette for Ninja & heavy Hero strikes!
    if (showAfterimage && afterAlpha > 0.04) {
      setGameSpriteFrame(this.heroAfterimageSprite, poseKey);
      this.heroAfterimageSprite
        .setPosition(afterX, afterY)
        .setScale(scaleX * 0.96, scaleY * 0.96)
        .setFlipX(h.facing < 0)
        .setRotation(extraRot * 0.5)
        .setDepth(9.97 + h.y * 0.0075)
        .setTint(afterTint)
        .setTintMode(Phaser.TintModes.MULTIPLY)
        .setAlpha(afterAlpha)
        .setVisible(true);
    } else if (this.heroAfterimageSprite.visible) {
      this.heroAfterimageSprite.setVisible(false);
    }

    // Lyra Live Aiming & Drawn Energy Bowstring Overlay (shows exact bow draw & release toward target!)
    if (h.heroId === 'lyra' && (h.attackAnim > 0 || h.cleaveAnim > 0 || h.attackCooldown < 0.35)) {
      const aimA = h.cleaveAnim > 0 ? -Math.PI * 0.5 + h.facing * 0.25 : h.attackAngle;
      const cos = Math.cos(aimA);
      const sin = Math.sin(aimA);
      const px = -sin;
      const py = cos;
      const isGreat = h.weaponSpec === 'greatbow';
      const isTwin = h.weaponSpec === 'twin_bow';
      const drawAmt =
        h.cleaveAnim > 0
          ? Math.max(0, 1 - (1 - h.cleaveAnim / 0.4) * 2.2)
          : h.attackAnim > 0
            ? 0
            : Math.max(0, Math.min(1, 1 - h.attackCooldown / 0.35));
      const bx = h.x + offsetX + cos * 11;
      const by = h.y - 22 + offsetY + sin * 8;
      const limbSpan = (isGreat ? 11.5 : 9) - drawAmt * 1.2;
      const tipBack = 2.5 + drawAmt * 2.2;
      const topX = bx - cos * tipBack + px * limbSpan;
      const topY = by - sin * tipBack + py * limbSpan;
      const botX = bx - cos * tipBack - px * limbSpan;
      const botY = by - sin * tipBack - py * limbSpan;
      const twang = h.attackAnim > 0 ? Math.sin(atkT * Math.PI * 6) * (1 - atkT) * 3.0 : 0;
      const nockX = bx - cos * (tipBack + 1.5 + drawAmt * 7) + px * twang;
      const nockY = by - sin * (tipBack + 1.5 + drawAmt * 7) + py * twang;

      // Glowing drawn energy bowstring
      ug.lineStyle(1.4, isGreat ? 0xfef08a : 0xa7f3d0, h.attackAnim > 0 ? 0.9 * (1 - atkT) : 0.45 + drawAmt * 0.5);
      ug.beginPath();
      ug.moveTo(topX, topY);
      ug.lineTo(nockX, nockY);
      ug.lineTo(botX, botY);
      ug.strokePath();

      // Nocked glowing emerald / golden arrow(s) visible during draw!
      if (drawAmt > 0.15) {
        const count = isTwin ? 2 : 1;
        for (let aIdx = 0; aIdx < count; aIdx++) {
          const sp = count > 1 ? (aIdx === 0 ? -0.1 : 0.1) : 0;
          const ac = Math.cos(aimA + sp);
          const as = Math.sin(aimA + sp);
          const tipX = nockX + ac * (isGreat ? 18 : 14);
          const tipY = nockY + as * (isGreat ? 18 : 14);
          ug.lineStyle(isGreat ? 2.4 : 1.8, isGreat ? 0xfbbf24 : 0x34d399, 0.6 + drawAmt * 0.4);
          ug.beginPath();
          ug.moveTo(nockX, nockY);
          ug.lineTo(tipX, tipY);
          ug.strokePath();
          ug.fillStyle(0xffffff, 0.9);
          ug.fillCircle(tipX, tipY, isGreat ? 2.4 : 1.8);
        }
      }
    }

    // Ninja Lv.6–10 Shadow Partner translucent violet silhouette mirroring Kage's throw & slash animations!
    const hasShadowPartner = h.heroId === 'ninja' && h.level >= 6;
    this.shadowPartnerSprite.setVisible(hasShadowPartner);
    if (hasShadowPartner) {
      setGameSpriteFrame(this.shadowPartnerSprite, poseKey);
      const sDur = Math.max(0.08, h.shadowAttackAnimMax || 0.2);
      const sT = h.shadowAttackAnim > 0 ? Math.max(0, Math.min(1, 1 - h.shadowAttackAnim / sDur)) : 0;
      let sOffX = 0;
      let sOffY = Math.sin(timeSec * 6.5) * 3;
      let sRot = 0;
      let sScX = baseScale * 0.96;
      let sScY = baseScale * 0.96;
      if (h.shadowAttackAnim > 0) {
        if (sT < 0.24) {
          const p = sT / 0.24;
          sOffX = -h.facing * 4 * p;
          sRot = -h.facing * 0.16 * p;
        } else {
          const p = (sT - 0.24) / 0.76;
          const snap = Math.sin(p * Math.PI);
          sOffX = h.facing * 10 * snap;
          sOffY -= 3 * snap;
          sRot = h.facing * 0.24 * snap;
          sScX = baseScale * (0.96 + 0.11 * snap);
          sScY = baseScale * (0.96 - 0.07 * snap);
        }
      }
      this.shadowPartnerSprite.setPosition(h.shadowX + sOffX, h.shadowY + 8 + sOffY);
      this.shadowPartnerSprite.setScale(sScX, sScY);
      this.shadowPartnerSprite.setFlipX(h.facing < 0);
      this.shadowPartnerSprite.setRotation(sRot);
      this.shadowPartnerSprite.setDepth(9.95 + h.shadowY * 0.0075);
      this.shadowPartnerSprite.setTint(0x8b5cf6).setTintMode(Phaser.TintModes.MULTIPLY);
      this.shadowPartnerSprite.setAlpha(0.58 + (h.shadowAttackAnim > 0 ? 0.26 : Math.sin(timeSec * 5) * 0.08));
      this.groundFxGraphics.fillStyle(0x6d28d9, 0.28);
      this.groundFxGraphics.fillEllipse(h.shadowX, h.shadowY + 9, 28, 12);
      this.groundFxGraphics.lineStyle(1.6, 0xa855f7, 0.55);
      this.groundFxGraphics.strokeEllipse(h.shadowX, h.shadowY + 9, 32, 14);
    }

    const gg = this.groundFxGraphics;
    const auraPulse = 0.22 + 0.08 * Math.sin(timeSec * 3.5);
    const auraColor = h.heroId === 'lyra' ? 0x34d399 : h.heroId === 'ninja' ? 0x38bdf8 : 0xffe066;
    gg.lineStyle(1.8, auraColor, selected ? 0.6 : auraPulse);
    gg.strokeCircle(h.x, h.y + 5, h.auraRadius);

    // Warrior Lv.5+ Active Map-Wide Rally crimson war-halo under Sir Gerald!
    if (h.heroId === 'gerald' && h.rallyActiveTimer > 0) {
      const rp = 0.62 + Math.sin(timeSec * 6) * 0.22;
      gg.lineStyle(2.6, 0xef4444, rp);
      gg.strokeEllipse(h.x, h.y + 8, 52, 24);
    }

    if (selected) {
      gg.lineStyle(3, 0xffe46b, 0.95);
      gg.strokeEllipse(h.x, h.y + 8, 42, 20);
      if (h.attackRange > 0) {
        gg.lineStyle(2, auraColor, 0.42);
        gg.strokeCircle(h.x, h.y + 5, h.attackRange);
      }
    }

    gg.fillStyle(0x1b2b18, 0.52);
    gg.fillEllipse(h.x, h.y + 9, 32, 13);

    // Subtle colored ground aura under the Hero matching chosen Lv.3 weapon specialization
    if (h.weaponSpec === 'greatsword') {
      gg.lineStyle(2.2, 0xf59e0b, 0.58 + Math.sin(timeSec * 5) * 0.18);
      gg.strokeEllipse(h.x, h.y + 8, 40, 18);
      // Orbiting Sword Charge pips showing charge-up toward 5s Giant Sword Storm!
      for (let c = 0; c < h.swordChargeStacks; c++) {
        const ca = timeSec * 4.5 + (c * Math.PI * 2) / Math.max(1, h.swordChargeStacks);
        const cx = h.x + Math.cos(ca) * 26;
        const cy = h.y - 24 + Math.sin(ca) * 10;
        this.unitHudGraphics.fillStyle(0xfef08a, 0.95);
        this.unitHudGraphics.fillCircle(cx, cy, 3.2);
        this.unitHudGraphics.lineStyle(1.4, 0xf97316, 0.9);
        this.unitHudGraphics.strokeCircle(cx, cy, 4.4);
      }
    } else if (h.weaponSpec === 'polearm') {
      gg.lineStyle(2, 0x38bdf8, 0.55 + Math.sin(timeSec * 4) * 0.18);
      gg.strokeEllipse(h.x, h.y + 8, 40, 18);
    } else if (h.weaponSpec === 'twin_bow' || h.weaponSpec === 'greatbow') {
      gg.lineStyle(2, h.weaponSpec === 'twin_bow' ? 0x34d399 : 0xf59e0b, 0.55 + Math.sin(timeSec * 4.5) * 0.18);
      gg.strokeEllipse(h.x, h.y + 8, 38, 17);
    } else if (h.weaponSpec === 'dual_katana' || h.weaponSpec === 'claw') {
      gg.lineStyle(2, h.weaponSpec === 'dual_katana' ? 0xf43f5e : 0x38bdf8, 0.58 + Math.sin(timeSec * 5.5) * 0.18);
      gg.strokeEllipse(h.x, h.y + 8, 38, 17);
    }

    // Extra radiant ring burst during Hero active ability
    if (h.cleaveAnim > 0 && h.heroId === 'gerald') {
      const prog = 1 - h.cleaveAnim / 0.42;
      const arcR = h.cleaveRadius * (0.45 + prog * 0.55);
      const col = h.weaponSpec === 'greatsword' ? 0xff7b29 : 0xffe570;
      this.unitHudGraphics.lineStyle(6 * (1 - prog), col, (1 - prog) * 0.95);
      this.unitHudGraphics.strokeCircle(h.x, h.y - 6, arcR);
    }

    // Health bar lifted cleanly ABOVE the Hero's head (never covering helmet/face!)
    const barY = h.y - 59;
    this.drawHealthBar(h.x, barY, 34, 4.5, h.hp / h.maxHp, 0x52f282);
    const displayPips = Math.min(5, h.level);
    for (let i = 0; i < displayPips; i++) {
      const px = h.x - ((displayPips - 1) * 5.6) / 2 + i * 5.6;
      const isOvercharged = h.level > 5;
      this.unitHudGraphics.fillStyle(isOvercharged ? 0xff7b29 : 0xffd24c, 1);
      this.unitHudGraphics.fillCircle(px, barY - 6, isOvercharged ? 2.5 : 2.1);
    }
    let pointerBaseY = barY - 15;
    if (h.level > 5) {
      // Extra prestige pips above for continuous leveling beyond Lv.5!
      const extraPips = Math.min(5, h.level - 5);
      for (let i = 0; i < extraPips; i++) {
        const px = h.x - ((extraPips - 1) * 5.6) / 2 + i * 5.6;
        this.unitHudGraphics.fillStyle(0xfff08a, 1);
        this.unitHudGraphics.fillCircle(px, barY - 11.5, 2.1);
      }
      pointerBaseY = barY - 20;
    }

    // Iconic animated GOLDEN CURSOR / POINTER bobbing overhead so the Hero is always unmistakable!
    const bob = Math.sin(timeSec * 5.2) * 3.2;
    const tipY = pointerBaseY + bob;
    const pScale = selected ? 1.2 : 1.0;

    // Soft golden beacon halo behind the pointer
    ug.fillStyle(0xffd24c, selected ? 0.34 : 0.2);
    ug.fillCircle(h.x, tipY - 6 * pScale, 11 * pScale);

    // Sculpted heraldic golden downward cursor chevron with dark outline & bright specular edge
    const w = 8.5 * pScale;
    const hTop = 12 * pScale;
    const notch = 8.5 * pScale;
    // Outer dark ink silhouette
    ug.fillStyle(0x2b1905, 0.96);
    ug.beginPath();
    ug.moveTo(h.x, tipY + 1.5);
    ug.lineTo(h.x - w - 1.8, tipY - hTop - 1.2);
    ug.lineTo(h.x, tipY - notch - 1.2);
    ug.lineTo(h.x + w + 1.8, tipY - hTop - 1.2);
    ug.closePath();
    ug.fillPath();

    // Rich golden body
    ug.fillStyle(0xf5b82e, 1);
    ug.beginPath();
    ug.moveTo(h.x, tipY);
    ug.lineTo(h.x - w, tipY - hTop);
    ug.lineTo(h.x, tipY - notch);
    ug.lineTo(h.x + w, tipY - hTop);
    ug.closePath();
    ug.fillPath();

    // Bright warm sunlight facet on top-left wing
    ug.fillStyle(0xfff3a0, 0.92);
    ug.beginPath();
    ug.moveTo(h.x, tipY - 2.2 * pScale);
    ug.lineTo(h.x - w * 0.78, tipY - hTop + 1.4 * pScale);
    ug.lineTo(h.x, tipY - notch + 0.8 * pScale);
    ug.closePath();
    ug.fillPath();

    // Tiny golden diamond crown sparkle right above the pointer notch
    ug.fillStyle(0xfffbe0, 0.95);
    ug.fillCircle(h.x, tipY - hTop - 2.2 * pScale, 2.0 * pScale);
  }

  private syncEnemy(e: EnemyEntity, timeSec: number): void {
    const moving = e.engagedBySoldierId === null && !e.engagedByHero;
    const isDragon = e.type === 'dragon' || e.type === 'elderdragon' || e.type === 'voiddragon';
    const baseTex = e.type === 'elderdragon' ? 'dragon' : e.type;
    // Wing-flap for flying Bats/Gargoyles/Dragons; cast-staff-raise for Shamans/Necromancers; 2-frame stride for ground
    const flapSpeed = isDragon ? 4.8 : 8.5;
    const useFrame2 = e.flying
      ? Math.floor(timeSec * flapSpeed + e.id) % 2 === 1
      : e.castAnim > 0 || e.attackAnim > 0.05 || (moving && Math.floor(e.walkPhase / 1.55) % 2 === 1);
    const texKey = useFrame2 ? `enemy-${baseTex}-2` : `enemy-${baseTex}`;

    let spr = this.enemySprites.get(e.id);
    if (!spr) {
      const pooled = this.enemySpritePool.pop();
      if (pooled) {
        setGameSpriteFrame(pooled, texKey);
        spr = pooled
          .setPosition(e.x, e.y + 6)
          .setOrigin(0.5, e.flying ? 0.55 : 0.92)
          .setAlpha(1)
          .setRotation(0)
          .clearTint()
          .setVisible(true);
      } else {
        spr = addGameSprite(this.scene, e.x, e.y + 6, texKey).setOrigin(0.5, e.flying ? 0.55 : 0.92);
      }
      this.enemySprites.set(e.id, spr);
    } else {
      setGameSpriteFrame(spr, texKey);
    }

    const flyLift = e.flying ? (isDragon ? 44 : 32) + Math.sin(timeSec * (isDragon ? 4.2 : 6.5) + e.id) * 6 : 0;
    const isStunned = e.stunTimer > 0 && e.freezeTimer <= 0;
    const bob = !e.flying && moving && !isStunned ? Math.abs(Math.sin(e.walkPhase)) * (e.isBoss ? 4.2 : 3.2) : 0;
    const wobble = !e.flying && moving && !isStunned ? Math.sin(e.walkPhase) * (e.isBoss ? 0.045 : 0.07) : 0;
    const lunge = e.attackAnim > 0 && !isStunned ? Math.sin((e.attackAnim / 0.22) * Math.PI) * (e.isBoss ? 10 : 6) * e.facing : 0;
    const attackTilt = e.attackAnim > 0 && !isStunned ? e.facing * 0.16 * (e.attackAnim / 0.22) : 0;

    // Distinct Stunned Animation: rapid electric tremor shake + stunned recoil hunch + tilted stagger!
    const stunShakeX = isStunned ? Math.sin(timeSec * 58 + e.id * 3) * (e.isBoss ? 2.6 : 4.2) : 0;
    const stunDropY = isStunned ? 2.5 + Math.abs(Math.cos(timeSec * 36 + e.id)) * 2.2 : 0;
    const stunTilt = isStunned ? -e.facing * (0.22 + Math.sin(timeSec * 28 + e.id) * 0.09) : 0;

    const baseScale =
      e.type === 'goblin'
        ? 0.37
        : e.type === 'spider'
          ? 0.42
          : e.type === 'shadowarcher'
            ? 0.43
            : e.type === 'bat'
              ? 0.44
              : e.type === 'gargoyle'
                ? 0.51
                : e.type === 'shaman'
                  ? 0.45
                  : e.type === 'necromancer'
                    ? 0.5
                    : e.type === 'orc'
                      ? 0.46
                      : e.type === 'berserker'
                        ? 0.5
                        : e.type === 'knight'
                          ? 0.46
                          : e.type === 'cinderdrake'
                            ? 0.54
                            : e.type === 'spellbreaker'
                              ? 0.53
                              : e.type === 'deathknight'
                                ? 0.54
                                : e.type === 'minotaur'
                                  ? 0.58
                                  : e.type === 'juggernaut'
                                    ? 0.62
                                    : e.type === 'dragon'
                                      ? 0.68
                                      : e.type === 'elderdragon'
                                        ? 0.85
                                        : e.type === 'voiddragon'
                                          ? 0.88
                                          : 0.72;

    spr.setPosition(e.x + lunge + stunShakeX, e.y + 7 - bob - flyLift + stunDropY);
    if (isStunned) {
      // Hunched/compressed stagger squash while stunned!
      spr.setScale(baseScale * 1.07, baseScale * 0.89);
    } else {
      spr.setScale(baseScale);
    }
    spr.setFlipX(e.facing < 0);
    spr.setRotation(wobble + attackTilt + stunTilt);
    // Flying units draw cleanly above ground towers & units
    spr.setDepth(e.flying ? 21.5 + e.y * 0.002 : 10 + e.y * 0.0075);

    const enraged = e.enrageSpeedMult > 1 && e.hp < e.maxHp * 0.5;
    if (e.hurtFlash > 0) {
      spr.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    } else if (e.freezeTimer > 0) {
      spr.setTint(0xb8f4ff).setTintMode(Phaser.TintModes.MULTIPLY);
    } else if (e.stunTimer > 0) {
      // Flickering electric gold/cyan shock tint during stun animation!
      const shockFlash = Math.floor(timeSec * 16 + e.id) % 2 === 0;
      spr.setTint(shockFlash ? 0xffe875 : 0x93e5ff).setTintMode(Phaser.TintModes.MULTIPLY);
    } else if (e.slowTimer > 0) {
      spr.setTint(0x88e8ff).setTintMode(Phaser.TintModes.MULTIPLY);
    } else if (enraged) {
      spr.setTint(0xff9a9a).setTintMode(Phaser.TintModes.MULTIPLY);
    } else {
      spr.clearTint();
    }

    const gg = this.groundFxGraphics;
    gg.fillStyle(0x1b2b18, e.flying ? 0.3 : 0.48);
    gg.fillEllipse(e.x, e.y + 8, e.radius * (e.flying ? 1.7 : 2.1), e.radius * 0.8);

    // Menacing threat auras for terrifying elites & bosses
    if (enraged) {
      const p = 0.55 + Math.sin(timeSec * 12 + e.id) * 0.25;
      gg.lineStyle(2.2, 0xff2a2a, p);
      gg.strokeEllipse(e.x, e.y + 7, e.radius * 2.7, e.radius * 1.25);
    } else if (e.type === 'deathknight') {
      const p = 0.45 + Math.sin(timeSec * 4.5 + e.id) * 0.18;
      gg.fillStyle(0x450a0a, 0.28);
      gg.fillEllipse(e.x, e.y + 7, e.radius * 2.6, e.radius * 1.2);
      gg.lineStyle(2, 0xdc2626, p);
      gg.strokeEllipse(e.x, e.y + 7, e.radius * 2.6, e.radius * 1.2);
    } else if (e.type === 'gargoyle' || e.type === 'necromancer') {
      const p = 0.38 + Math.sin(timeSec * 5 + e.id) * 0.15;
      gg.lineStyle(1.8, e.type === 'necromancer' ? 0x4ade80 : 0xc026d3, p);
      gg.strokeEllipse(e.x, e.y + 7, e.radius * 2.2, e.radius * 1.0);
    } else if (e.type === 'dragon') {
      const p = 0.48 + Math.sin(timeSec * 4.5 + e.id) * 0.18;
      gg.fillStyle(0xdc2626, 0.14);
      gg.fillEllipse(e.x, e.y + 8, e.radius * 2.6, e.radius * 1.2);
      gg.lineStyle(2.2, 0xf97316, p);
      gg.strokeEllipse(e.x, e.y + 8, e.radius * 2.6, e.radius * 1.2);
    } else if (e.isBoss) {
      const bossAura =
        e.type === 'yeti'
          ? 0x38bdf8
          : e.type === 'golem' || e.type === 'elderdragon'
            ? 0xff5a1f
            : e.type === 'voiddragon'
              ? 0xa855f7
              : 0x991b1b;
      const p = 0.5 + Math.sin(timeSec * 3.5) * 0.2;
      gg.fillStyle(bossAura, 0.16);
      gg.fillEllipse(e.x, e.y + 8, e.radius * 2.8, e.radius * 1.3);
      gg.lineStyle(2.4, bossAura, p);
      gg.strokeEllipse(e.x, e.y + 8, e.radius * 2.8, e.radius * 1.3);
    }

    if (e.burnTimer > 0) {
      // Warm incandescent ember ring under burning monsters
      const bp = 0.55 + Math.sin(timeSec * 14 + e.id) * 0.25;
      gg.lineStyle(2.0, 0xff6b1a, bp);
      gg.strokeEllipse(e.x, e.y + 7, e.radius * 2.25, e.radius * 1.0);
    }

    if (e.shockTimer > 0) {
      // Live crackling cyan-white static arcs hugging electrocuted enemies!
      const ug = this.unitHudGraphics;
      const r = Math.max(12, e.radius);
      const cy = e.y - r * 0.85 - flyLift;
      const tick = Math.floor(timeSec * 22 + e.id * 5);
      const shockAlpha = Math.min(1, e.shockTimer * 2.4) * (0.68 + ((tick % 3) * 0.14));

      gg.lineStyle(1.7, 0x7dd3fc, shockAlpha * 0.72);
      gg.strokeEllipse(e.x, e.y + 7, r * 2.3, r * 1.05);

      for (let arc = 0; arc < 3; arc++) {
        const seed = tick * 17 + arc * 31 + e.id * 11;
        const a1 = ((seed % 360) * Math.PI) / 180;
        const a2 = a1 + 1.35 + ((seed * 7) % 10) * 0.12;
        const sx = e.x + Math.cos(a1) * r * 0.95;
        const sy = cy + Math.sin(a1) * r * 0.95;
        const ex = e.x + Math.cos(a2) * r * 0.95;
        const ey = cy + Math.sin(a2) * r * 0.95;
        const jx = (((seed * 13) % 15) - 7) * 1.4;
        const jy = (((seed * 19) % 15) - 7) * 1.4;
        const mx = (sx + ex) * 0.5 + jx;
        const my = (sy + ey) * 0.5 + jy;

        ug.lineStyle(3.2, 0x60a5fa, shockAlpha * 0.55);
        ug.beginPath();
        ug.moveTo(sx, sy);
        ug.lineTo(mx, my);
        ug.lineTo(ex, ey);
        ug.strokePath();

        ug.lineStyle(1.4, 0xffffff, shockAlpha * 0.95);
        ug.beginPath();
        ug.moveTo(sx, sy);
        ug.lineTo(mx, my);
        ug.lineTo(ex, ey);
        ug.strokePath();
      }
    }

    if (e.freezeTimer > 0) {
      // Sculpted multifaceted crystalline ice-shard cluster encasing the frozen enemy!
      const ug = this.unitHudGraphics;
      const baseY = e.y + 6 - flyLift;
      const r = Math.max(12, e.radius);
      const thawShimmer = e.freezeTimer < 0.35 ? Math.sin(timeSec * 42 + e.id) * 0.12 : 0;
      const alphaScale = Math.min(1, 0.88 + thawShimmer);

      // 1. Radiating frozen frost-star patch on the ground
      gg.fillStyle(0x38bdf8, 0.34 * alphaScale);
      gg.fillEllipse(e.x, e.y + 7, r * 2.85, r * 1.32);
      gg.lineStyle(1.6, 0xe0fbff, 0.8 * alphaScale);
      for (let sp = 0; sp < 6; sp++) {
        const a = (Math.PI * 2 * sp) / 6 + 0.28;
        const innerR = r * 0.6;
        const outerR = r * 1.55;
        gg.beginPath();
        gg.moveTo(e.x + Math.cos(a) * innerR, e.y + 7 + Math.sin(a) * innerR * 0.48);
        gg.lineTo(e.x + Math.cos(a) * outerR, e.y + 7 + Math.sin(a) * outerR * 0.48);
        gg.strokePath();
      }

      // 2. Five angled jagged glacial ice spires jutting up around the monster
      const shards: { ox: number; leanX: number; h: number; w: number; litRight: boolean }[] = [
        { ox: -r * 0.72, leanX: -r * 0.42, h: r * 1.42, w: r * 0.42, litRight: true },
        { ox: r * 0.72, leanX: r * 0.42, h: r * 1.38, w: r * 0.42, litRight: false },
        { ox: -r * 0.32, leanX: -r * 0.14, h: r * 2.05, w: r * 0.52, litRight: true },
        { ox: r * 0.34, leanX: r * 0.16, h: r * 1.92, w: r * 0.5, litRight: false },
        { ox: 0, leanX: r * 0.04, h: r * 2.38, w: r * 0.58, litRight: true },
      ];

      for (let si = 0; si < shards.length; si++) {
        const sh = shards[si];
        const bx = e.x + sh.ox;
        const by = baseY + (si === 4 ? 2 : si >= 2 ? 0 : 1);
        const tipX = bx + sh.leanX;
        const tipY = by - sh.h;
        const leftX = bx - sh.w;
        const rightX = bx + sh.w;
        const midX = bx + sh.leanX * 0.38;
        const midY = by - sh.h * 0.34;

        // Shadowed glacial cyan facet
        ug.fillStyle(sh.litRight ? 0x0ea5e9 : 0x38bdf8, 0.46 * alphaScale);
        ug.fillTriangle(leftX, by, tipX, tipY, midX, midY);
        ug.fillStyle(sh.litRight ? 0x0284c7 : 0x22d3ee, 0.4 * alphaScale);
        ug.fillTriangle(leftX, by, midX, midY, bx, by + 3);

        // Bright sunlit frost-white facet
        ug.fillStyle(sh.litRight ? 0xa5f3fc : 0x67e8f9, 0.54 * alphaScale);
        ug.fillTriangle(rightX, by, tipX, tipY, midX, midY);
        ug.fillStyle(sh.litRight ? 0xe0fbff : 0x7dd3fc, 0.42 * alphaScale);
        ug.fillTriangle(rightX, by, midX, midY, bx, by + 3);

        // Crisp beveled crystal edges & central ridge
        ug.lineStyle(1.6, 0xe0fbff, 0.92 * alphaScale);
        ug.beginPath();
        ug.moveTo(leftX, by);
        ug.lineTo(tipX, tipY);
        ug.lineTo(rightX, by);
        ug.strokePath();

        ug.lineStyle(1.3, 0xffffff, 0.85 * alphaScale);
        ug.beginPath();
        ug.moveTo(tipX, tipY);
        ug.lineTo(midX, midY);
        ug.lineTo(bx, by + 2);
        ug.strokePath();
      }

      // 3. Refractive diagonal specular sheen gliding smoothly across the frozen crystal block
      const sheenCycle = (timeSec * 1.15 + e.id * 0.37) % 1.45;
      if (sheenCycle < 0.72) {
        const st = sheenCycle / 0.72;
        const sx = e.x - r * 0.95 + st * r * 1.9;
        const syBottom = baseY - r * 0.15;
        const syTop = baseY - r * 2.15;
        const sheenAlpha = Math.sin(st * Math.PI) * 0.78 * alphaScale;
        ug.lineStyle(3.2, 0xffffff, sheenAlpha);
        ug.beginPath();
        ug.moveTo(sx - r * 0.22, syBottom);
        ug.lineTo(sx + r * 0.28, syTop);
        ug.strokePath();
        ug.lineStyle(6.0, 0xb8f5ff, sheenAlpha * 0.38);
        ug.beginPath();
        ug.moveTo(sx - r * 0.22, syBottom);
        ug.lineTo(sx + r * 0.28, syTop);
        ug.strokePath();
      }

      // 4. Twinkling 4-point frost star glints around the crystal tips
      for (let g = 0; g < 3; g++) {
        const phase = timeSec * 5.2 + e.id * 1.7 + g * 2.1;
        const glintAlpha = Math.max(0, Math.sin(phase));
        if (glintAlpha < 0.25) continue;
        const gx = e.x + (g - 1) * r * 0.65;
        const gy = baseY - r * (g === 1 ? 2.25 : 1.45) + Math.cos(phase) * 2;
        const gs = 3.2 + glintAlpha * 3.0;
        ug.lineStyle(1.5, 0xffffff, glintAlpha * 0.95);
        ug.beginPath();
        ug.moveTo(gx - gs, gy);
        ug.lineTo(gx + gs, gy);
        ug.moveTo(gx, gy - gs);
        ug.lineTo(gx, gy + gs);
        ug.strokePath();
      }
    } else if (e.slowTimer > 0) {
      gg.lineStyle(1.8, 0x8beeff, 0.78);
      gg.strokeEllipse(e.x, e.y + 7, e.radius * 2.4, e.radius * 1.1);
      const a = timeSec * 4 + e.id;
      this.unitHudGraphics.fillStyle(0xdbf8ff, 0.9);
      this.unitHudGraphics.fillCircle(e.x + Math.cos(a) * (e.radius + 4), e.y - 14 - flyLift + Math.sin(a) * 6, 2.2);
      this.unitHudGraphics.fillCircle(e.x - Math.cos(a) * (e.radius + 4), e.y - 8 - flyLift - Math.sin(a) * 5, 1.8);
    }

    if (e.stunTimer > 0) {
      // Dramatic Stunned Animation: double dizzy halo, orbiting 4-point stun stars & crackling electric arcs!
      const sy = e.y - e.radius * 2.1 - flyLift - 10;
      const a = timeSec * 10 + e.id;
      const ug = this.unitHudGraphics;
      // Ground stun shock ring
      gg.lineStyle(1.8, 0xfef08a, 0.72);
      gg.strokeEllipse(e.x, e.y + 7, e.radius * 2.35, e.radius * 1.05);
      // Spinning dizzy rings overhead
      ug.lineStyle(2.2, 0xffe46b, 0.92);
      ug.strokeEllipse(e.x, sy, e.radius * 1.85, 8.5);
      ug.lineStyle(1.3, 0x7dd3fc, 0.78);
      ug.strokeEllipse(e.x, sy - 4, e.radius * 1.25, 5.5);
      // 3 Orbiting 4-point dizzy stun stars
      for (let k = 0; k < 3; k++) {
        const ang = a + (k * Math.PI * 2) / 3;
        const sx = e.x + Math.cos(ang) * (e.radius * 0.92);
        const starY = sy + Math.sin(ang) * 4.2;
        const stR = 4.5;
        ug.lineStyle(2.0, k % 2 === 0 ? 0xffe46b : 0xffffff, 1);
        ug.beginPath();
        ug.moveTo(sx - stR, starY);
        ug.lineTo(sx + stR, starY);
        ug.moveTo(sx, starY - stR);
        ug.lineTo(sx, starY + stR);
        ug.strokePath();
      }
      // Crackling stun zig-zag spark across torso
      const zY = e.y - e.radius - flyLift;
      const zOff = Math.sin(timeSec * 42 + e.id) * e.radius * 0.65;
      ug.lineStyle(1.8, 0x7dd3fc, 0.85);
      ug.beginPath();
      ug.moveTo(e.x - e.radius * 0.7, zY + 4);
      ug.lineTo(e.x + zOff * 0.4, zY - 4);
      ug.lineTo(e.x + e.radius * 0.7, zY + 2);
      ug.strokePath();
    }

    if (e.hp < e.maxHp || e.isBoss || e.type === 'dragon') {
      const barW = e.isBoss ? 64 : e.type === 'dragon' ? 46 : e.type === 'deathknight' || e.type === 'minotaur' ? 36 : 28;
      const barH = e.isBoss ? 6 : e.type === 'dragon' ? 5 : 4;
      const barOffset =
        e.type === 'elderdragon' || e.type === 'voiddragon'
          ? 122
          : e.isBoss
            ? 102
            : e.type === 'dragon'
              ? 96
              : e.type === 'minotaur'
                ? 78
                : e.type === 'deathknight'
                  ? 74
                  : e.type === 'gargoyle'
                    ? 72
                    : e.type === 'bat' || e.type === 'knight'
                      ? 64
                      : e.type === 'berserker' || e.type === 'necromancer'
                        ? 58
                        : e.type === 'orc' || e.type === 'shaman'
                          ? 52
                          : 42;
      const barCol =
        e.type === 'yeti'
          ? 0x56d8ff
          : e.type === 'golem' || e.type === 'dragon' || e.type === 'elderdragon'
            ? 0xff7b29
            : e.type === 'voiddragon'
              ? 0xc084fc
              : e.type === 'deathknight' || e.type === 'minotaur'
                ? 0xdc2626
                : e.isBoss
                  ? 0xff4d4f
                  : 0xe84848;
      this.drawHealthBar(e.x, e.y - barOffset - bob, barW, barH, e.hp / e.maxHp, barCol);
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
    for (const s of this.plotSprites.values()) s.destroy();
    for (const s of this.towerSprites.values()) s.destroy();
    for (const s of this.towerTurretSprites.values()) s.destroy();
    for (const s of this.enemySprites.values()) s.destroy();
    for (const s of this.soldierSprites.values()) s.destroy();
    for (const s of this.meteorSprites.values()) s.destroy();
    for (const s of this.enemySpritePool) s.destroy();
    for (const s of this.soldierSpritePool) s.destroy();
    for (const s of this.meteorSpritePool) s.destroy();
    this.enemySpritePool.length = 0;
    this.soldierSpritePool.length = 0;
    this.meteorSpritePool.length = 0;
    this.plotSprites.clear();
    this.towerSprites.clear();
    this.towerTurretSprites.clear();
    this.towerVisualAim.clear();
    this.enemySprites.clear();
    this.soldierSprites.clear();
    this.meteorSprites.clear();
    for (const c of this.caveSprites) c.destroy();
    this.caveSprites = [];
    this.heroSprite.destroy();
    this.heroAfterimageSprite.destroy();
    this.shadowPartnerSprite.destroy();
    this.castleSprite.destroy();
  }
}
