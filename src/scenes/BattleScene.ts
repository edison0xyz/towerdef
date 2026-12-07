import Phaser from 'phaser';
import {
  BUILD_PLOTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  METEOR_RADIUS,
  TOWER_DEFS,
} from '../rules/config.ts';
import {
  buildTower,
  callNextWave,
  castMeteorStrike,
  castReinforcements,
  commandHeroMove,
  createGameState,
  drainEvents,
  getTowerByPlot,
  getTowerStats,
  isSoldierInspiredByHero,
  ROAD_PATH,
  sellTower,
  setBarracksRallyPoint,
  stepSimulation,
  upgradeTower,
} from '../rules/simulation.ts';
import { closestPointOnPath } from '../rules/path.ts';
import type { GameState, SpellType, TowerEntity, TowerType } from '../rules/types.ts';
import {
  drawAnimatedMapAccents,
  drawBattlefieldMap,
  type MapAnimatedLayers,
} from '../render/mapRenderer.ts';
import {
  drawBuildPlot,
  drawEnemy,
  drawHero,
  drawPendingMeteor,
  drawProjectile,
  drawRallyFlag,
  drawSoldier,
  drawTower,
} from '../render/entityRenderer.ts';
import { EffectsManager } from '../render/effectsManager.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { recordRunResult } from '../rules/storage.ts';

export type InteractionMode =
  | { kind: 'idle' }
  | { kind: 'plot_menu'; plotId: string }
  | { kind: 'tower_menu'; towerId: number }
  | { kind: 'rally_pick'; towerId: number }
  | { kind: 'hero_move' }
  | { kind: 'spell_target'; spell: SpellType };

export class BattleScene extends Phaser.Scene {
  public state!: GameState;
  public interactionMode: InteractionMode = { kind: 'idle' };
  public hoveredPlotId: string | null = null;
  public previewRange: { x: number; y: number; radius: number; color: number } | null = null;

  private mapLayers!: MapAnimatedLayers;
  private castleDamageFlash = 0;
  private plotGraphics!: Phaser.GameObjects.Graphics;
  private rangeGraphics!: Phaser.GameObjects.Graphics;
  private entityGraphics!: Phaser.GameObjects.Graphics;
  private projectileGraphics!: Phaser.GameObjects.Graphics;
  private reticleGraphics!: Phaser.GameObjects.Graphics;
  private effects!: EffectsManager;
  private pointerWorld = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };
  private uiClickConsumedAt = -1;

  constructor() {
    super('battle');
  }

  init(): void {
    this.state = createGameState();
    this.interactionMode = { kind: 'idle' };
    this.hoveredPlotId = null;
    this.previewRange = null;
    this.castleDamageFlash = 0;
  }

  create(): void {
    this.mapLayers = drawBattlefieldMap(this);

    this.rangeGraphics = this.add.graphics().setDepth(6);
    this.plotGraphics = this.add.graphics().setDepth(8);
    this.entityGraphics = this.add.graphics().setDepth(14);
    this.projectileGraphics = this.add.graphics().setDepth(22);
    this.reticleGraphics = this.add.graphics().setDepth(30);
    this.effects = new EffectsManager(this);

    this.setupWorldInput();
    if (!this.scene.isActive('hud')) {
      this.scene.launch('hud');
    } else {
      this.scene.bringToTop('hud');
    }
    this.events.emit('state-synced', this.state);

    this.events.once('shutdown', () => {
      this.effects.destroy();
    });
  }

  public consumeUiClick(): void {
    this.uiClickConsumedAt = this.time.now;
  }

  public toggleMute(): void {
    const muted = soundEngine.toggleMute();
    this.events.emit('mute-changed', muted);
  }

  private setupWorldInput(): void {
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.pointerWorld.x = pointer.worldX;
      this.pointerWorld.y = pointer.worldY;
      this.updateHoveredPlot(pointer.worldX, pointer.worldY);
    });

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      soundEngine.unlock();
      // Skip if HUD scene already consumed this click on the same frame
      if (Math.abs(this.time.now - this.uiClickConsumedAt) < 25) return;

      // Right-click cancels targeting or closes menu
      if (pointer.rightButtonDown()) {
        this.clearInteraction();
        return;
      }

      const x = pointer.worldX;
      const y = pointer.worldY;

      // Ignore clicks inside the top HUD bar or bottom-left spell/hero dock
      if (y < 58) return;
      if (x < 292 && y > 600) return;

      if (this.interactionMode.kind === 'hero_move') {
        const dest = commandHeroMove(this.state, x, y);
        if (dest) {
          this.effects.spawnBuildDust(dest.x, dest.y, 0xffe46b);
          this.clearInteraction();
          this.events.emit('ui-changed');
        }
        return;
      }

      if (this.interactionMode.kind === 'rally_pick') {
        const res = setBarracksRallyPoint(this.state, this.interactionMode.towerId, x, y);
        if (res) {
          this.effects.spawnBuildDust(res.x, res.y, 0x7fd4ff);
          this.clearInteraction();
          this.events.emit('ui-changed');
        }
        return;
      }

      if (this.interactionMode.kind === 'spell_target') {
        const spell = this.interactionMode.spell;
        const ok =
          spell === 'reinforcements'
            ? castReinforcements(this.state, x, y)
            : castMeteorStrike(this.state, x, y);
        if (ok) {
          this.clearInteraction();
          this.events.emit('ui-changed');
        } else {
          this.effects.spawnFloatingText(x, y - 12, 'Click on the road!', '#ff857a', 14, 24);
        }
        return;
      }

      // Check if clicking the Hero directly on the map
      if (this.state.hero.alive && Math.hypot(this.state.hero.x - x, this.state.hero.y - y) <= 28) {
        this.beginHeroMove();
        return;
      }

      // Check if clicking a build plot or tower
      const hitPlot = this.findPlotAt(x, y);
      if (hitPlot) {
        const existing = getTowerByPlot(this.state, hitPlot.id);
        if (existing) {
          this.interactionMode = { kind: 'tower_menu', towerId: existing.id };
        } else {
          this.interactionMode = { kind: 'plot_menu', plotId: hitPlot.id };
        }
        this.previewRange = null;
        this.events.emit('ui-changed');
        return;
      }

      // Clicking open ground closes open radial menus
      if (this.interactionMode.kind !== 'idle') {
        this.clearInteraction();
      }
    });

    this.input.keyboard?.on('keydown-ESC', () => this.clearInteraction());
    this.input.keyboard?.on('keydown-SPACE', () => this.triggerNextWave());
    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    this.input.keyboard?.on('keydown-F', () => this.toggleSpeed());
    this.input.keyboard?.on('keydown-M', () => this.toggleMute());
    this.input.keyboard?.on('keydown-ONE', () => this.beginSpellTargeting('reinforcements'));
    this.input.keyboard?.on('keydown-TWO', () => this.beginSpellTargeting('meteor'));
    this.input.keyboard?.on('keydown-THREE', () => this.beginHeroMove());
    this.input.keyboard?.on('keydown-H', () => this.beginHeroMove());
  }

  private findPlotAt(x: number, y: number) {
    for (const p of BUILD_PLOTS) {
      if (Math.hypot(p.x - x, p.y - y) <= 34) return p;
    }
    return null;
  }

  private updateHoveredPlot(x: number, y: number): void {
    const plot = this.findPlotAt(x, y);
    this.hoveredPlotId = plot ? plot.id : null;
  }

  public clearInteraction(): void {
    this.interactionMode = { kind: 'idle' };
    this.previewRange = null;
    this.events.emit('ui-changed');
  }

  public setPreviewRange(x: number, y: number, radius: number, color: number): void {
    this.previewRange = { x, y, radius, color };
  }

  public clearPreviewRange(): void {
    this.previewRange = null;
  }

  public actionBuildTower(plotId: string, type: TowerType): boolean {
    const tower = buildTower(this.state, plotId, type);
    if (tower) {
      this.effects.triggerTowerPop(tower.id);
      this.effects.spawnBuildDust(tower.x, tower.y);
      this.clearInteraction();
      return true;
    }
    return false;
  }

  public actionUpgradeTower(towerId: number): boolean {
    const tower = this.state.towers.find((t) => t.id === towerId);
    if (upgradeTower(this.state, towerId)) {
      if (tower) {
        this.effects.triggerTowerPop(tower.id);
        this.effects.spawnBuildDust(tower.x, tower.y, 0xffe478);
      }
      this.clearInteraction();
      return true;
    }
    return false;
  }

  public actionSellTower(towerId: number): boolean {
    const refund = sellTower(this.state, towerId);
    if (refund > 0) {
      this.clearInteraction();
      return true;
    }
    return false;
  }

  public beginRallyPick(towerId: number): void {
    this.interactionMode = { kind: 'rally_pick', towerId };
    this.previewRange = null;
    this.events.emit('ui-changed');
  }

  public beginHeroMove(): void {
    if (this.state.status !== 'playing' || !this.state.hero.alive) return;
    if (this.interactionMode.kind === 'hero_move') {
      this.clearInteraction();
      return;
    }
    this.interactionMode = { kind: 'hero_move' };
    this.previewRange = null;
    this.events.emit('ui-changed');
  }

  public beginSpellTargeting(spell: SpellType): void {
    if (this.state.status !== 'playing') return;
    if (this.state.spells[spell].cooldownRemaining > 0) return;
    if (this.interactionMode.kind === 'spell_target' && this.interactionMode.spell === spell) {
      this.clearInteraction();
      return;
    }
    this.interactionMode = { kind: 'spell_target', spell };
    this.previewRange = null;
    this.events.emit('ui-changed');
  }

  public triggerNextWave(): void {
    const res = callNextWave(this.state);
    if (res.started) {
      if (res.bonusGold > 0) {
        this.effects.spawnFloatingText(155, 195, `EARLY +${res.bonusGold}g!`, '#ffe159', 17, 36);
      }
      this.events.emit('ui-changed');
    }
  }

  public togglePause(): void {
    if (this.state.status !== 'playing') return;
    this.state.paused = !this.state.paused;
    this.events.emit('ui-changed');
  }

  public toggleSpeed(): void {
    this.state.speedMultiplier = this.state.speedMultiplier === 1 ? 2 : 1;
    this.events.emit('ui-changed');
  }

  public restartGame(): void {
    if (this.scene.isActive('hud')) {
      this.scene.stop('hud');
    }
    this.scene.restart();
  }

  update(time: number, delta: number): void {
    const realDt = Math.min(delta / 1000, 0.05);
    const timeSec = time / 1000;

    stepSimulation(this.state, realDt);

    // Process emitted gameplay events for visual feedback & audio
    const events = drainEvents(this.state);
    for (const ev of events) {
      this.handleGameEvent(ev);
    }
    if (events.length > 0) {
      this.events.emit('game-events', events);
    }

    this.castleDamageFlash = Math.max(0, this.castleDamageFlash - realDt);
    this.effects.update(realDt);
    this.renderFrame(timeSec);
    this.events.emit('hud-tick', this.state);
  }

  private handleGameEvent(ev: GameState['events'][number]): void {
    switch (ev.type) {
      case 'tower_built':
        soundEngine.playBuildThud();
        break;
      case 'tower_upgraded':
        soundEngine.playUpgradeFanfare();
        break;
      case 'projectile_fired':
        if (ev.kind === 'arrow') soundEngine.playArrowTwang();
        else if (ev.kind === 'magic') soundEngine.playMagicBolt();
        else soundEngine.playCannonFire();
        break;
      case 'damage_dealt':
        this.effects.spawnDamageNumber(ev.x, ev.y, ev.amount, ev.damageType, ev.resisted);
        break;
      case 'enemy_killed':
        this.effects.spawnGoldPopup(ev.x, ev.y, ev.bounty);
        this.effects.spawnEnemyDeath(ev.x, ev.y, ev.enemyType);
        this.effects.spawnSparks(ev.x, ev.y, ev.enemyType === 'troll' ? 0x62d450 : 0xffd56b, ev.enemyType === 'troll' ? 24 : 5);
        soundEngine.playCoinChime();
        if (ev.enemyType === 'troll') this.effects.addTrauma(0.65);
        break;
      case 'explosion':
        this.effects.spawnExplosion(ev.x, ev.y, ev.radius, ev.isMeteor);
        soundEngine.playExplosion(ev.isMeteor);
        break;
      case 'melee_clash':
        this.effects.spawnSparks(ev.x, ev.y, ev.heavy ? 0xffa64d : 0xe8eff5, ev.heavy ? 12 : 4);
        soundEngine.playSwordClash(Boolean(ev.heavy));
        if (ev.heavy) this.effects.addTrauma(0.32);
        break;
      case 'tower_sold':
        this.effects.spawnGoldPopup(ev.x, ev.y, ev.refund);
        this.effects.spawnBuildDust(ev.x, ev.y, 0xffd24c);
        soundEngine.playCoinChime();
        break;
      case 'enemy_leaked':
        this.castleDamageFlash = 0.48;
        this.effects.spawnFloatingText(ev.x - 24, ev.y - 20, `-${ev.livesLost} ❤`, '#ff5c5c', 18, 34);
        this.effects.addTrauma(0.45);
        soundEngine.playLeakAlarm();
        break;
      case 'hero_cleave':
        this.effects.spawnHeroCleave(ev.x, ev.y, ev.radius);
        soundEngine.playHeroCleave();
        break;
      case 'hero_leveled_up':
        this.effects.spawnHeroLevelUp(ev.x, ev.y, ev.level);
        soundEngine.playHeroLevelUp();
        break;
      case 'hero_died':
        this.effects.spawnFloatingText(ev.x, ev.y - 22, 'Sir Gerald Fallen!', '#ff857a', 16, 28);
        this.effects.spawnSparks(ev.x, ev.y, 0xffe066, 14);
        break;
      case 'hero_respawned':
        this.effects.spawnBuildDust(ev.x, ev.y, 0xffe478);
        this.effects.spawnFloatingText(ev.x, ev.y - 28, 'Sir Gerald Returns!', '#ffe478', 16, 28);
        soundEngine.playReinforcements();
        break;
      case 'wave_started':
        soundEngine.playWaveHorn();
        recordRunResult(this.state.score, this.state.currentWave, 0, false);
        this.events.emit('progress-updated');
        break;
      case 'wave_cleared': {
        this.effects.spawnFloatingText(GAME_WIDTH / 2, 115, `Wave ${ev.wave} Cleared! +${ev.bonusGold}g`, '#ffe478', 22, 22);
        soundEngine.playCoinChime();
        // Save incremental best wave & score immediately after clearing a wave
        recordRunResult(this.state.score, this.state.currentWave, 0, false);
        this.events.emit('progress-updated');
        break;
      }
      case 'spell_cast':
        if (ev.spell === 'reinforcements') soundEngine.playReinforcements();
        break;
      case 'game_ended': {
        const won = ev.status === 'victory';
        if (won) soundEngine.playVictory();
        else soundEngine.playDefeat();
        const result = recordRunResult(ev.score, this.state.currentWave, ev.stars, won);
        this.events.emit('progress-updated');
        this.events.emit('show-end-screen', {
          status: ev.status,
          score: ev.score,
          stars: ev.stars,
          waveReached: this.state.currentWave,
          enemiesKilled: this.state.enemiesKilled,
          livesLeft: this.state.lives,
          bestScore: result.progress.bestScore,
          bestWave: result.progress.bestWave,
          isNewBestScore: result.isNewBestScore,
        });
        break;
      }
      default:
        break;
    }
  }

  private renderFrame(timeSec: number): void {
    drawAnimatedMapAccents(
      this.mapLayers,
      timeSec,
      this.state.lives,
      this.state.maxLives,
      this.castleDamageFlash,
    );

    // 1. Range circles (hovered preview, selected tower, or rally radius)
    this.rangeGraphics.clear();
    if (this.previewRange) {
      this.drawRangeCircle(this.previewRange.x, this.previewRange.y, this.previewRange.radius, this.previewRange.color);
    } else if (this.interactionMode.kind === 'tower_menu' || this.interactionMode.kind === 'rally_pick') {
      const targetTowerId = this.interactionMode.towerId;
      const tower = this.state.towers.find((t) => t.id === targetTowerId);
      if (tower) {
        const stats = getTowerStats(tower);
        const color =
          this.interactionMode.kind === 'rally_pick' ? 0x5bc0ff : TOWER_DEFS[tower.type].accentColor;
        this.drawRangeCircle(tower.x, tower.y, stats.range, color);
      }
    }

    // 2. Empty build plots
    this.plotGraphics.clear();
    for (const plot of BUILD_PLOTS) {
      if (getTowerByPlot(this.state, plot.id)) continue;
      const isSelected = this.interactionMode.kind === 'plot_menu' && this.interactionMode.plotId === plot.id;
      const isHovered = this.hoveredPlotId === plot.id;
      drawBuildPlot(this.plotGraphics, plot.x, plot.y, isHovered, isSelected);
    }

    // 3. Y-sorted entities (towers, rally flags, soldiers, enemies)
    this.entityGraphics.clear();
    type DrawItem = { sortY: number; draw: () => void };
    const items: DrawItem[] = [];

    for (const tower of this.state.towers) {
      const selected =
        (this.interactionMode.kind === 'tower_menu' || this.interactionMode.kind === 'rally_pick') &&
        this.interactionMode.towerId === tower.id;
      const popScale = this.effects.getTowerPopScale(tower.id);
      items.push({
        sortY: tower.y,
        draw: () => drawTower(this.entityGraphics, tower, timeSec, popScale, selected),
      });
      if (tower.type === 'barracks' && tower.rallyPoint) {
        const rp = tower.rallyPoint;
        items.push({
          sortY: rp.y - 4,
          draw: () => drawRallyFlag(this.entityGraphics, rp.x, rp.y, timeSec, selected),
        });
      }
    }

    for (const soldier of this.state.soldiers) {
      const inspired = isSoldierInspiredByHero(this.state, soldier);
      items.push({
        sortY: soldier.y,
        draw: () => drawSoldier(this.entityGraphics, soldier, inspired),
      });
    }

    if (this.state.hero.alive) {
      const heroSelected = this.interactionMode.kind === 'hero_move';
      items.push({
        sortY: this.state.hero.y,
        draw: () => drawHero(this.entityGraphics, this.state.hero, timeSec, heroSelected),
      });
    }

    for (const enemy of this.state.enemies) {
      items.push({
        sortY: enemy.y,
        draw: () => drawEnemy(this.entityGraphics, enemy),
      });
    }

    items.sort((a, b) => a.sortY - b.sortY);
    for (const item of items) item.draw();

    // 4. Projectiles & falling meteors
    this.projectileGraphics.clear();
    for (const p of this.state.projectiles) {
      drawProjectile(this.projectileGraphics, p);
    }
    for (const m of this.state.pendingMeteors) {
      drawPendingMeteor(this.projectileGraphics, m);
    }

    // 5. Targeting reticle for spells or rally point picking
    this.reticleGraphics.clear();
    this.drawTargetingReticle(timeSec);
  }

  private drawRangeCircle(x: number, y: number, radius: number, color: number): void {
    this.rangeGraphics.fillStyle(color, 0.13);
    this.rangeGraphics.fillCircle(x, y, radius);
    this.rangeGraphics.lineStyle(2.2, color, 0.72);
    this.rangeGraphics.strokeCircle(x, y, radius);
  }

  private drawTargetingReticle(timeSec: number): void {
    const px = this.pointerWorld.x;
    const py = this.pointerWorld.y;

    if (this.interactionMode.kind === 'hero_move') {
      const pulse = 18 + Math.sin(timeSec * 8) * 2.5;
      this.reticleGraphics.lineStyle(2.5, 0xffe46b, 0.92);
      this.reticleGraphics.strokeCircle(px, py, pulse);
      this.reticleGraphics.fillStyle(0xffe46b, 0.16);
      this.reticleGraphics.fillCircle(px, py, 24);
      this.reticleGraphics.lineStyle(2.2, 0xfff0b2, 1);
      this.reticleGraphics.beginPath();
      this.reticleGraphics.moveTo(px, py + 4);
      this.reticleGraphics.lineTo(px, py - 18);
      this.reticleGraphics.strokePath();
      this.reticleGraphics.fillStyle(0xc82c32, 1);
      this.reticleGraphics.fillTriangle(px, py - 18, px + 14, py - 13, px, py - 8);
    } else if (this.interactionMode.kind === 'rally_pick') {
      const targetTowerId = this.interactionMode.towerId;
      const tower: TowerEntity | undefined = this.state.towers.find((t) => t.id === targetTowerId);
      if (!tower) return;
      const near = closestPointOnPath(ROAD_PATH, px, py);
      const stats = getTowerStats(tower);
      const valid = Math.hypot(near.x - tower.x, near.y - tower.y) <= stats.range + 10;
      const color = valid ? 0x62c5ff : 0xffaa44;
      this.reticleGraphics.lineStyle(2.5, color, 0.9);
      this.reticleGraphics.strokeCircle(near.x, near.y, 18 + Math.sin(timeSec * 8) * 2);
      drawRallyFlag(this.reticleGraphics, near.x, near.y, timeSec, true);
    } else if (this.interactionMode.kind === 'spell_target') {
      const isMeteor = this.interactionMode.spell === 'meteor';
      const near = closestPointOnPath(ROAD_PATH, px, py);
      const maxDist = isMeteor ? 130 : 95;
      const valid = near.distToPoint <= maxDist;
      const color = !valid ? 0xff5555 : isMeteor ? 0xff7b29 : 0xffe066;
      const r = isMeteor ? METEOR_RADIUS : 34;
      const drawX = valid ? near.x : px;
      const drawY = valid ? near.y : py;

      this.reticleGraphics.fillStyle(color, 0.16);
      this.reticleGraphics.fillCircle(drawX, drawY, r);
      this.reticleGraphics.lineStyle(2.5, color, 0.9);
      this.reticleGraphics.strokeCircle(drawX, drawY, r);
      this.reticleGraphics.lineStyle(2, color, 0.8);
      this.reticleGraphics.beginPath();
      this.reticleGraphics.moveTo(drawX - 12, drawY);
      this.reticleGraphics.lineTo(drawX + 12, drawY);
      this.reticleGraphics.moveTo(drawX, drawY - 12);
      this.reticleGraphics.lineTo(drawX, drawY + 12);
      this.reticleGraphics.strokePath();
    }
  }
}
