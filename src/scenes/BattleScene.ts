import Phaser from 'phaser';
import {
  ENEMY_DEFS,
  GAME_HEIGHT,
  GAME_WIDTH,
  HERO_WEAPON_DEFS,
  METEOR_RADIUS,
  TOWER_DEFS,
  TOWER_SPECIALIZATIONS,
} from '../rules/config.ts';
import { getMapDef, getMapLanes, getMapWorldHeight, getMapWorldScale, getMapWorldWidth } from '../rules/maps.ts';
import {
  buildTower,
  callNextWave,
  castMeteorStrike,
  castReinforcements,
  chooseHeroWeapon,
  collectLootboxAt,
  commandHeroMove,
  createGameState,
  cycleTowerTargeting,
  drainEvents,
  enterRampageMode,
  getTowerByPlot,
  getTowerStats,
  sellTower,
  setBarracksRally,
  specializeTower,
  stepSimulation,
  upgradeTower,
} from '../rules/simulation.ts';
import { closestPointOnAnyLane } from '../rules/path.ts';
import type {
  DamageBubbleMode,
  DifficultyId,
  GameState,
  GraphicsQuality,
  HeroId,
  HeroWeaponSpec,
  MapId,
  SpellType,
  TowerSpecialization,
  TowerType,
} from '../rules/types.ts';
import {
  drawAnimatedMapAccents,
  drawBattlefieldMap,
  type MapAnimatedLayers,
} from '../render/mapRenderer.ts';
import { ProjectileRenderer } from '../render/entityRenderer.ts';
import { preloadGameSprites, SpriteManager } from '../render/spriteManager.ts';
import { EffectsManager } from '../render/effectsManager.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { loadProgress, recordRunResult, saveDamageBubbleMode, saveSelection, saveUserSettings } from '../rules/storage.ts';
import { RENDER_DPR, setupRetinaCamera } from '../ui/typography.ts';
import { getViewportMetrics } from '../ui/viewport.ts';

export type InteractionMode =
  | { kind: 'idle' }
  | { kind: 'plot_menu'; plotId: string }
  | { kind: 'tower_menu'; towerId: number }
  | { kind: 'barracks_rally'; towerId: number }
  | { kind: 'hero_move' }
  | { kind: 'spell_target'; spell: SpellType };

export class BattleScene extends Phaser.Scene {
  public state!: GameState;
  public interactionMode: InteractionMode = { kind: 'idle' };
  public hoveredPlotId: string | null = null;
  public previewRange: { x: number; y: number; radius: number; color: number } | null = null;

  private mapLayers!: MapAnimatedLayers;
  private spriteManager!: SpriteManager;
  private castleDamageFlash = 0;
  private rangeGraphics!: Phaser.GameObjects.Graphics;
  private projectileRenderer!: ProjectileRenderer;
  private reticleGraphics!: Phaser.GameObjects.Graphics;
  private effects!: EffectsManager;
  private getTowerPopScaleBound!: (id: number) => number;
  private pointerWorld = { x: GAME_WIDTH / 2, y: GAME_HEIGHT / 2 };
  private uiClickConsumedAt = -1;
  // Touch & zoom camera controls (pinch-to-zoom, 1-finger drag-pan when zoomed, wheel zoom)
  private userZoom = 1;
  private camCenterX = GAME_WIDTH / 2;
  private camCenterY = GAME_HEIGHT / 2;
  private activePointers = new Map<
    number,
    {
      x: number;
      y: number;
      downX: number;
      downY: number;
      isTouch: boolean;
      startedOnUi: boolean;
      handledOnDown: boolean;
    }
  >();
  private isPinching = false;
  private isPanning = false;
  private gestureSuppressedTap = false;
  private pinchStartDist = 0;
  private pinchStartZoom = 1;
  private pinchWorldMidX = GAME_WIDTH / 2;
  private pinchWorldMidY = GAME_HEIGHT / 2;
  // Real-time micro hit-stop (only scales simDt; camera shake, VFX & UI stay real-time!)
  private hitStopRemaining = 0;
  private hitStopScale = 1;
  private hitStopCooldown = 0;
  private reduceFlashing = false;

  constructor() {
    super('battle');
  }

  init(data?: { mapId?: MapId; difficulty?: DifficultyId; heroId?: HeroId }): void {
    const saved = loadProgress();
    const mapId = data?.mapId ?? saved.lastMapId;
    const difficulty = data?.difficulty ?? saved.lastDifficulty;
    const heroId = data?.heroId ?? saved.lastHeroId;
    this.state = createGameState(mapId, difficulty, heroId);
    this.state.autoCallWave = saved.autoCallWave;
    this.interactionMode = { kind: 'idle' };
    this.hoveredPlotId = null;
    this.previewRange = null;
    this.castleDamageFlash = 0;
    this.userZoom = 1;
    this.activePointers.clear();
    this.isPinching = false;
    this.isPanning = false;
    this.gestureSuppressedTap = false;
    this.hitStopRemaining = 0;
    this.hitStopScale = 1;
    this.hitStopCooldown = 0;
  }

  preload(): void {
    preloadGameSprites(this);
  }

  create(): void {
    const worldScale = getMapWorldScale(this.state.mapId);
    const worldW = getMapWorldWidth(this.state.mapId);
    const worldH = getMapWorldHeight(this.state.mapId);
    this.pointerWorld = { x: worldW / 2, y: worldH / 2 };
    this.userZoom = 1;
    this.camCenterX = worldW / 2;
    this.camCenterY = worldH / 2;

    setupRetinaCamera(this, worldScale);
    this.mapLayers = drawBattlefieldMap(this, this.state.mapId);

    this.rangeGraphics = this.add.graphics().setDepth(6);
    this.spriteManager = new SpriteManager(this, this.state.mapId);
    this.projectileRenderer = new ProjectileRenderer(this);
    this.reticleGraphics = this.add.graphics().setDepth(30);
    const saved = loadProgress();
    this.reduceFlashing = saved.reduceFlashing;
    this.effects = new EffectsManager(this, worldScale, saved.damageBubbleMode);
    this.effects.setAccessibilityOptions(saved.shakeStrength, saved.reduceFlashing, saved.graphicsQuality);
    this.applyCameraView();
    this.getTowerPopScaleBound = (id: number) => this.effects.getTowerPopScale(id);
    soundEngine.setMusicIntensity('calm');
    soundEngine.setMusicPaused(false);

    this.setupWorldInput();
    if (!this.scene.isActive('hud')) {
      this.scene.launch('hud');
    } else {
      this.scene.bringToTop('hud');
    }
    this.events.emit('state-synced', this.state);

    this.events.once('shutdown', () => {
      this.spriteManager.destroy();
      this.projectileRenderer.destroy();
      this.effects.destroy();
      soundEngine.setMusicPaused(false);
    });
  }

  public consumeUiClick(): void {
    this.uiClickConsumedAt = this.time.now;
  }

  public getUserZoom(): number {
    return this.userZoom;
  }

  public worldToHud(worldX: number, worldY: number): { x: number; y: number } {
    const worldScale = getMapWorldScale(this.state.mapId);
    const scale = worldScale * this.userZoom;
    return {
      x: GAME_WIDTH * 0.5 + (worldX - this.camCenterX) * scale,
      y: GAME_HEIGHT * 0.5 + (worldY - this.camCenterY) * scale,
    };
  }

  public setUserZoom(nextZoom: number, focusWorldX?: number, focusWorldY?: number): void {
    const prevZoom = this.userZoom;
    const clampedZoom = Math.max(1, Math.min(2.2, nextZoom));
    if (Math.abs(clampedZoom - prevZoom) < 0.002 && clampedZoom === 1) {
      this.resetCameraView();
      return;
    }
    if (focusWorldX !== undefined && focusWorldY !== undefined && prevZoom > 0) {
      // Keep the focused world point anchored at the same screen offset while zooming
      const ratio = prevZoom / clampedZoom;
      this.camCenterX = focusWorldX + (this.camCenterX - focusWorldX) * ratio;
      this.camCenterY = focusWorldY + (this.camCenterY - focusWorldY) * ratio;
    }
    this.userZoom = clampedZoom;
    this.applyCameraView();
  }

  public adjustUserZoom(delta: number, focusWorldX?: number, focusWorldY?: number): void {
    this.setUserZoom(this.userZoom + delta, focusWorldX, focusWorldY);
  }

  public resetCameraView(): void {
    const worldW = getMapWorldWidth(this.state.mapId);
    const worldH = getMapWorldHeight(this.state.mapId);
    this.userZoom = 1;
    this.camCenterX = worldW * 0.5;
    this.camCenterY = worldH * 0.5;
    this.applyCameraView();
  }

  private applyCameraView(): void {
    const worldScale = getMapWorldScale(this.state.mapId);
    const worldW = getMapWorldWidth(this.state.mapId);
    const worldH = getMapWorldHeight(this.state.mapId);
    this.userZoom = Math.max(1, Math.min(2.2, this.userZoom));

    const visW = worldW / this.userZoom;
    const visH = worldH / this.userZoom;
    const minCx = visW * 0.5;
    const maxCx = worldW - visW * 0.5;
    const minCy = visH * 0.5;
    const maxCy = worldH - visH * 0.5;
    this.camCenterX = minCx >= maxCx ? worldW * 0.5 : Math.max(minCx, Math.min(maxCx, this.camCenterX));
    this.camCenterY = minCy >= maxCy ? worldH * 0.5 : Math.max(minCy, Math.min(maxCy, this.camCenterY));

    const cam = this.cameras.main;
    const scrollX = this.camCenterX - GAME_WIDTH * RENDER_DPR * 0.5;
    const scrollY = this.camCenterY - GAME_HEIGHT * RENDER_DPR * 0.5;
    cam.setZoom(RENDER_DPR * worldScale * this.userZoom);
    cam.setScroll(scrollX, scrollY);
    this.effects?.setCameraView(this.userZoom, scrollX, scrollY);
    this.events.emit('camera-changed', this.userZoom);
  }

  private isInHudGuardZone(hudX: number, hudY: number): boolean {
    const m = getViewportMetrics();
    const topGuard = m.isCompactMobile ? 68 : 58;
    const bottomDockTop = GAME_HEIGHT - 122 - m.safeBottomGame;
    const bottomDockRight = m.isCompactMobile ? 334 + m.safeLeftGame : 292;
    if (hudY < topGuard) return true;
    if (hudX < bottomDockRight && hudY > bottomDockTop) return true;
    // Bottom-right mobile zoom controls dock
    if (m.isCompactMobile && hudX > GAME_WIDTH - 164 - m.safeRightGame && hudY > GAME_HEIGHT - 90 - m.safeBottomGame) {
      return true;
    }
    return false;
  }

  public toggleMute(): void {
    const muted = soundEngine.toggleMute();
    this.events.emit('mute-changed', muted);
  }

  private screenToWorld(screenX: number, screenY: number): { x: number; y: number } {
    const worldScale = getMapWorldScale(this.state.mapId);
    const scale = worldScale * this.userZoom;
    const hudX = screenX / RENDER_DPR;
    const hudY = screenY / RENDER_DPR;
    return {
      x: this.camCenterX + (hudX - GAME_WIDTH * 0.5) / scale,
      y: this.camCenterY + (hudY - GAME_HEIGHT * 0.5) / scale,
    };
  }

  private setupWorldInput(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      soundEngine.unlock();
      const hudX = pointer.x / RENDER_DPR;
      const hudY = pointer.y / RENDER_DPR;
      const isTouch = pointer.wasTouch || getViewportMetrics().isTouch;
      const uiConsumed = Math.abs(this.time.now - this.uiClickConsumedAt) < 25;
      const startedOnUi = uiConsumed || this.isInHudGuardZone(hudX, hudY);

      // Right-click cancels targeting or closes menu immediately
      if (!isTouch && pointer.rightButtonDown()) {
        this.clearInteraction();
        return;
      }

      if (startedOnUi) {
        return;
      }

      const entry = {
        x: pointer.x,
        y: pointer.y,
        downX: pointer.x,
        downY: pointer.y,
        isTouch,
        startedOnUi: false,
        handledOnDown: false,
      };
      this.activePointers.set(pointer.id, entry);

      // 2+ fingers -> enter smooth pinch-to-zoom mode (cancels tap)
      if (this.activePointers.size >= 2) {
        const pts = Array.from(this.activePointers.values());
        const p0 = pts[0];
        const p1 = pts[1];
        this.isPinching = true;
        this.isPanning = false;
        this.gestureSuppressedTap = true;
        this.pinchStartDist = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y));
        this.pinchStartZoom = this.userZoom;
        const midWorld = this.screenToWorld((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
        this.pinchWorldMidX = midWorld.x;
        this.pinchWorldMidY = midWorld.y;
        return;
      }

      // Desktop mouse at 1x zoom executes immediately on pointerdown for snappy 0ms feel;
      // touch pointers (and zoomed drag-pan) execute on pointerup so drag/pinch never misfires a tap!
      if (!isTouch && this.userZoom <= 1.02) {
        entry.handledOnDown = true;
        const worldPt = this.screenToWorld(pointer.x, pointer.y);
        this.handleWorldTap(worldPt.x, worldPt.y, false);
      }
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      const worldPt = this.screenToWorld(pointer.x, pointer.y);
      this.pointerWorld.x = worldPt.x;
      this.pointerWorld.y = worldPt.y;

      const tracked = this.activePointers.get(pointer.id);
      if (tracked) {
        const dx = pointer.x - tracked.x;
        const dy = pointer.y - tracked.y;
        tracked.x = pointer.x;
        tracked.y = pointer.y;

        if (this.isPinching && this.activePointers.size >= 2) {
          const pts = Array.from(this.activePointers.values());
          const p0 = pts[0];
          const p1 = pts[1];
          const curDist = Math.max(12, Math.hypot(p1.x - p0.x, p1.y - p0.y));
          const nextZoom = Math.max(1, Math.min(2.2, this.pinchStartZoom * (curDist / this.pinchStartDist)));
          const worldScale = getMapWorldScale(this.state.mapId);
          const midHudX = ((p0.x + p1.x) * 0.5) / RENDER_DPR;
          const midHudY = ((p0.y + p1.y) * 0.5) / RENDER_DPR;
          this.userZoom = nextZoom;
          const nextScale = worldScale * this.userZoom;
          this.camCenterX = this.pinchWorldMidX - (midHudX - GAME_WIDTH * 0.5) / nextScale;
          this.camCenterY = this.pinchWorldMidY - (midHudY - GAME_HEIGHT * 0.5) / nextScale;
          this.applyCameraView();
          return;
        }

        if (!this.isPinching && this.activePointers.size === 1 && !tracked.handledOnDown) {
          const totalMoved = Math.hypot(pointer.x - tracked.downX, pointer.y - tracked.downY);
          if (this.userZoom > 1.02 && totalMoved > 11 * RENDER_DPR) {
            this.isPanning = true;
            this.gestureSuppressedTap = true;
            const worldScale = getMapWorldScale(this.state.mapId);
            const scalePx = RENDER_DPR * worldScale * this.userZoom;
            this.camCenterX -= dx / scalePx;
            this.camCenterY -= dy / scalePx;
            this.applyCameraView();
            return;
          }
        }
      }

      if (!pointer.wasTouch) {
        this.updateHoveredPlot(worldPt.x, worldPt.y);
      }
    });

    const handlePointerEnd = (pointer: Phaser.Input.Pointer) => {
      const tracked = this.activePointers.get(pointer.id);
      this.activePointers.delete(pointer.id);

      if (tracked && !tracked.handledOnDown && !this.gestureSuppressedTap && !this.isPinching && !this.isPanning) {
        const uiConsumed = Math.abs(this.time.now - this.uiClickConsumedAt) < 30;
        const moved = Math.hypot(pointer.x - tracked.downX, pointer.y - tracked.downY);
        if (!uiConsumed && moved < 22 * RENDER_DPR) {
          const worldPt = this.screenToWorld(pointer.x, pointer.y);
          this.handleWorldTap(worldPt.x, worldPt.y, tracked.isTouch);
        }
      }

      if (this.activePointers.size < 2) {
        this.isPinching = false;
      }
      if (this.activePointers.size === 0) {
        this.isPanning = false;
        this.gestureSuppressedTap = false;
      }
    };

    this.input.on('pointerup', handlePointerEnd);
    this.input.on('pointerupoutside', handlePointerEnd);

    // Optional smooth wheel zoom for trackpads/mice
    this.input.on(
      'wheel',
      (pointer: Phaser.Input.Pointer, _objs: Phaser.GameObjects.GameObject[], _dx: number, deltaY: number) => {
        const hudX = pointer.x / RENDER_DPR;
        const hudY = pointer.y / RENDER_DPR;
        if (this.isInHudGuardZone(hudX, hudY)) return;
        const worldPt = this.screenToWorld(pointer.x, pointer.y);
        const step = deltaY > 0 ? -0.18 : 0.18;
        this.adjustUserZoom(step, worldPt.x, worldPt.y);
      },
    );

    this.input.keyboard?.on('keydown-ESC', () => this.clearInteraction());
    this.input.keyboard?.on('keydown-SPACE', () => this.triggerNextWave());
    this.input.keyboard?.on('keydown-P', () => this.togglePause());
    this.input.keyboard?.on('keydown-F', () => this.toggleSpeed());
    this.input.keyboard?.on('keydown-M', () => this.toggleMute());
    this.input.keyboard?.on('keydown-ONE', () => this.beginSpellTargeting('reinforcements'));
    this.input.keyboard?.on('keydown-TWO', () => this.beginSpellTargeting('meteor'));
    this.input.keyboard?.on('keydown-THREE', () => this.beginHeroMove());
    this.input.keyboard?.on('keydown-H', () => this.beginHeroMove());
    this.input.keyboard?.on('keydown-ZERO', () => this.resetCameraView());
  }

  private handleWorldTap(x: number, y: number, isTouch: boolean): void {
    const worldScale = getMapWorldScale(this.state.mapId);

    if (this.interactionMode.kind === 'barracks_rally') {
      const dest = setBarracksRally(this.state, this.interactionMode.towerId, x, y);
      if (dest) {
        this.effects.spawnBuildDust(dest.x, dest.y, 0x60a5fa);
        this.effects.spawnFloatingText(dest.x, dest.y - 20, 'Rally Set!', '#93c5fd', 14, 28);
        soundEngine.playReinforcements();
        this.clearInteraction();
        this.events.emit('ui-changed');
      }
      return;
    }

    if (this.interactionMode.kind === 'hero_move') {
      const dest = commandHeroMove(this.state, x, y);
      if (dest) {
        this.effects.spawnBuildDust(dest.x, dest.y, 0xffe46b);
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
        this.effects.spawnFloatingText(x, y - 12, isTouch ? 'Tap on the road!' : 'Click on the road!', '#ff857a', 14, 24);
      }
      return;
    }

    // Highest priority normal tap: open a random battlefield Lootbox!
    const lootHitR = isTouch ? Math.min(58, 46 / worldScale) : Math.min(48, 36 / worldScale);
    const lootRes = collectLootboxAt(this.state, x, y, lootHitR);
    if (lootRes) {
      this.events.emit('ui-changed');
      return;
    }

    // Check if tapping the Hero directly on the map
    const heroClickR = isTouch ? Math.max(36, 34 / worldScale) : Math.max(28, 26 / worldScale);
    if (this.state.hero.alive && Math.hypot(this.state.hero.x - x, this.state.hero.y - y) <= heroClickR) {
      this.beginHeroMove();
      return;
    }

    // Check if tapping a build plot or tower (more forgiving magnetic radius on touchscreens!)
    const hitPlot = this.findPlotAt(x, y, isTouch);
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

    // Tapping open ground closes open radial menus
    if (this.interactionMode.kind !== 'idle') {
      this.clearInteraction();
    }
  }

  private findPlotAt(x: number, y: number, isTouch = false) {
    const plots = getMapDef(this.state.mapId).plots;
    const baseR = isTouch ? 44 : 34;
    const hitR = Math.min(isTouch ? 56 : 44, baseR / getMapWorldScale(this.state.mapId));
    let best: (typeof plots)[number] | null = null;
    let bestD = hitR;
    for (const p of plots) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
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

  public actionSpecializeTower(towerId: number, spec: TowerSpecialization): boolean {
    const tower = this.state.towers.find((t) => t.id === towerId);
    if (specializeTower(this.state, towerId, spec)) {
      if (tower) {
        this.effects.triggerTowerPop(tower.id);
        this.effects.spawnBuildDust(tower.x, tower.y, TOWER_SPECIALIZATIONS[spec].accentColor);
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

  public actionCycleTargeting(towerId: number): void {
    cycleTowerTargeting(this.state, towerId);
    this.events.emit('ui-changed');
  }

  public actionChooseHeroWeapon(weapon: HeroWeaponSpec): boolean {
    if (chooseHeroWeapon(this.state, weapon)) {
      this.events.emit('ui-changed');
      return true;
    }
    return false;
  }

  public actionEnterRampage(): boolean {
    if (enterRampageMode(this.state)) {
      this.clearInteraction();
      this.events.emit('ui-changed');
      return true;
    }
    return false;
  }

  public switchStage(mapId: MapId, difficulty: DifficultyId, heroId?: HeroId): void {
    const nextHero = heroId ?? this.state.hero.heroId;
    saveSelection(mapId, difficulty, nextHero);
    if (this.scene.isActive('hud')) {
      this.scene.stop('hud');
    }
    this.scene.restart({ mapId, difficulty, heroId: nextHero });
  }

  public beginBarracksRally(towerId: number): void {
    if (this.state.status !== 'playing') return;
    const tower = this.state.towers.find((t) => t.id === towerId && t.type === 'barracks');
    if (!tower) return;
    this.interactionMode = { kind: 'barracks_rally', towerId };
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
    soundEngine.setMusicPaused(this.state.paused);
    this.events.emit('ui-changed');
  }

  public toggleSpeed(): void {
    this.state.speedMultiplier = this.state.speedMultiplier === 1 ? 2 : this.state.speedMultiplier === 2 ? 3 : 1;
    this.events.emit('ui-changed');
  }

  public getDamageBubbleMode(): DamageBubbleMode {
    return this.effects.getDamageBubbleMode();
  }

  public setDamageBubbleMode(mode: DamageBubbleMode): void {
    saveDamageBubbleMode(mode);
    this.effects.setDamageBubbleMode(mode);
    this.events.emit('damage-bubble-changed', mode);
  }

  public applyUserSettings(patch: {
    shakeStrength?: number;
    reduceFlashing?: boolean;
    graphicsQuality?: GraphicsQuality;
    autoCallWave?: boolean;
  }): void {
    const next = saveUserSettings(patch);
    this.reduceFlashing = next.reduceFlashing;
    this.state.autoCallWave = next.autoCallWave;
    this.effects.setAccessibilityOptions(next.shakeStrength, next.reduceFlashing, next.graphicsQuality);
  }

  private triggerHitStop(durationSec: number, slowScale = 0.06): void {
    // Skip overlapping multi-hits or when screen-shake/motion reduction is at 0%
    if (this.hitStopCooldown > 0 || this.hitStopRemaining > 0) return;
    if (loadProgress().shakeStrength <= 0.01) return;
    this.hitStopRemaining = Math.min(0.12, durationSec);
    this.hitStopScale = slowScale;
    this.hitStopCooldown = 0.42;
  }

  public restartGame(): void {
    const { mapId, difficulty } = this.state;
    const heroId = this.state.hero.heroId;
    if (this.scene.isActive('hud')) {
      this.scene.stop('hud');
    }
    this.scene.restart({ mapId, difficulty, heroId });
  }

  update(time: number, delta: number): void {
    const realDt = Math.min(delta / 1000, 0.05);
    const timeSec = time / 1000;

    // Advance micro hit-stop in REAL time so camera shake, VFX & input never stall
    if (this.hitStopCooldown > 0) {
      this.hitStopCooldown = Math.max(0, this.hitStopCooldown - realDt);
    }
    let simDt = realDt;
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - realDt);
      simDt = realDt * this.hitStopScale;
      if (this.hitStopRemaining <= 0) {
        this.hitStopScale = 1;
      }
    }

    stepSimulation(this.state, simDt);

    // Sync adaptive soundtrack intensity with battlefield tension
    if (this.state.status !== 'playing') {
      soundEngine.setMusicIntensity('calm');
    } else if (
      this.state.rampageMode ||
      this.state.lives <= Math.max(2, Math.ceil(this.state.maxLives * 0.25)) ||
      this.state.enemies.some((e) => e.isBoss && e.hp > 0)
    ) {
      soundEngine.setMusicIntensity('boss');
    } else if (this.state.waveInProgress || this.state.enemies.length > 0) {
      soundEngine.setMusicIntensity('combat');
    } else {
      soundEngine.setMusicIntensity('calm');
    }

    // Process emitted gameplay events for visual feedback & audio
    const events = drainEvents(this.state);
    for (const ev of events) {
      this.handleGameEvent(ev);
    }
    if (events.length > 0) {
      this.events.emit('game-events', events);
    }

    this.castleDamageFlash = Math.max(0, this.castleDamageFlash - realDt);
    this.effects.emitWorldAmbientFx(this.state, realDt);
    this.effects.update(realDt);
    this.renderFrame(timeSec);
    this.events.emit('hud-tick', this.state);
  }

  private handleGameEvent(ev: GameState['events'][number]): void {
    switch (ev.type) {
      case 'tower_built':
        soundEngine.playBuildThud();
        break;
      case 'tower_upgraded': {
        const tower = this.state.towers.find((t) => t.id === ev.towerId);
        const def = TOWER_DEFS[ev.towerType];
        const spec = tower?.specialization ? TOWER_SPECIALIZATIONS[tower.specialization] : null;
        const accent = tower && tower.level >= 3 && spec ? spec.accentColor : def.accentColor;
        let label = `UPGRADE! Lv.${ev.level}`;
        if (ev.level >= 6) {
          label = `⚡ OVERCHARGE Lv.${ev.level}!`;
        } else if (ev.level === 5) {
          label = `ULTIMATE! ${spec ? spec.lv5Name : def.lv5Name ?? def.name}`;
        } else if (ev.level === 4) {
          label = `${spec ? spec.lv4Name : def.lv4Name ?? def.name} Lv.4!`;
        } else if (ev.level === 3 && spec) {
          label = `${spec.name} Lv.3!`;
        }
        this.effects.spawnTowerUpgrade(ev.x, ev.y, ev.level, label, accent);
        soundEngine.playUpgradeFanfare();
        break;
      }
      case 'projectile_fired':
        if (ev.kind === 'arrow') soundEngine.playArrowTwang();
        else if (ev.kind === 'icicle') soundEngine.playIcicleSpear();
        else if (ev.kind === 'javelin') soundEngine.playJavelinThrow();
        else if (ev.kind === 'shuriken') soundEngine.playShurikenThrow(ev.variant === 'blue_star');
        else if (ev.kind === 'fireball') soundEngine.playFireball(Boolean(ev.isHeavy));
        else if (ev.kind === 'magic') soundEngine.playChainLightning(ev.isHeavy ? 4 : 1);
        else soundEngine.playCannonFire(Boolean(ev.isHeavy));
        break;
      case 'chain_lightning':
        this.effects.spawnChainLightning(ev.points, ev.level);
        break;
      case 'enemy_stunned':
        this.effects.spawnStunEffect(ev.x, ev.y);
        break;
      case 'enemy_frozen':
        this.effects.spawnFreezeEffect(ev.x, ev.y);
        break;
      case 'enemy_thawed':
        this.effects.spawnIceShatter(ev.x, ev.y, ev.radius, ev.shattered);
        soundEngine.playIceShatter(ev.shattered);
        break;
      case 'dragon_breath':
        this.effects.spawnDragonBreath(ev.fromX, ev.fromY, ev.toX, ev.toY, ev.radius, ev.isVoid);
        soundEngine.playDragonBreath();
        break;
      case 'enemy_ranged_attack':
        this.effects.spawnEnemyRangedBolt(ev.fromX, ev.fromY, ev.toX, ev.toY, ev.color);
        break;
      case 'frost_nova':
        this.effects.spawnFrostNova(ev.x, ev.y, ev.radius, ev.level);
        soundEngine.playFrostNova();
        break;
      case 'archer_windblast':
        this.effects.spawnWindblast(ev.fromX, ev.fromY, ev.angle, ev.range, ev.pushedTargets);
        soundEngine.playWindblast();
        break;
      case 'mage_tempest':
        this.effects.spawnMageTempest(ev.fromX, ev.fromY, ev.strikes);
        soundEngine.playChainLightning(5);
        break;
      case 'mage_thunder_spear':
        this.effects.spawnThunderSpear(ev.fromX, ev.fromY, ev.toX, ev.toY);
        soundEngine.playThunderSpear();
        break;
      case 'ult_mage_storm':
        this.effects.spawnUltimateLightningStorm(ev.x, ev.y, ev.radius, ev.duration);
        soundEngine.playUltimateLightningStorm();
        soundEngine.duckMusic(0.45, 0.25, 0.45);
        this.triggerHitStop(0.045, 0.08);
        this.effects.addZoomPunch(0.012);
        break;
      case 'ult_mage_storm_bolt':
        this.effects.spawnUltimateStormBolt(ev.x, ev.y, ev.targetX, ev.targetY);
        soundEngine.playChainLightning(2);
        break;
      case 'ult_ice_avalanche':
        this.effects.spawnUltimateAvalanche(ev.x, ev.y, ev.angle, ev.maxDistance, ev.radius);
        soundEngine.playUltimateAvalanche();
        soundEngine.duckMusic(0.45, 0.25, 0.45);
        this.triggerHitStop(0.045, 0.08);
        this.effects.addZoomPunch(0.012);
        break;
      case 'ult_archer_rain':
        this.effects.spawnUltimateArrowRain(ev.x, ev.y, ev.radius, ev.arrowCount);
        soundEngine.playUltimateArrowRain();
        soundEngine.duckMusic(0.48, 0.2, 0.4);
        break;
      case 'ult_fire_inferno':
        this.effects.spawnUltimateFireInferno(ev.x, ev.y, ev.mapRadius);
        soundEngine.playUltimateInferno();
        soundEngine.duckMusic(0.4, 0.28, 0.5);
        this.triggerHitStop(0.055, 0.07);
        this.effects.addZoomPunch(0.015);
        break;
      case 'ult_artillery_bombardment':
        this.effects.spawnUltimateBombardment(ev.x, ev.y, ev.targets, ev.radius);
        soundEngine.playUltimateBombardment();
        soundEngine.duckMusic(0.44, 0.25, 0.45);
        this.triggerHitStop(0.05, 0.08);
        this.effects.addZoomPunch(0.013);
        break;
      case 'ult_barracks_charge':
        this.effects.spawnUltimateRoyalCharge(ev.x, ev.y, ev.radius);
        soundEngine.playUltimateRoyalCharge();
        soundEngine.duckMusic(0.46, 0.22, 0.42);
        break;
      case 'hero_shinobi_aura':
        this.effects.spawnShinobiAura(ev.x, ev.y, ev.critPct, ev.speedPct);
        soundEngine.playShinobiAura();
        break;
      case 'hydra_inferno_nova':
        this.effects.spawnInfernoNova(ev.x, ev.y, ev.radius);
        soundEngine.playFireblastImpact(true);
        break;
      case 'artillery_barrage':
        this.effects.spawnArtilleryBarrage(ev.fromX, ev.fromY, ev.targets);
        soundEngine.playCannonFire(true);
        break;
      case 'barracks_warhorn':
        this.effects.spawnBarracksWarhorn(ev.x, ev.y, ev.radius, ev.healedPositions);
        soundEngine.playReinforcements();
        break;
      case 'enemy_healed':
        this.effects.spawnHealPulse(ev.x, ev.y, ev.radius, ev.amount);
        break;
      case 'damage_dealt':
        this.effects.spawnDamageNumber(
          ev.x,
          ev.y,
          ev.amount,
          ev.damageType,
          ev.resisted,
          ev.isCrit,
          ev.stackIndex,
          ev.enemyId,
          ev.source,
        );
        if (ev.isCrit) soundEngine.playCritHit();
        break;
      case 'enemy_killed': {
        const isBoss = Boolean(ENEMY_DEFS[ev.enemyType]?.isBoss);
        const bossSparkCol =
          ev.enemyType === 'yeti'
            ? 0x7ae7ff
            : ev.enemyType === 'golem' || ev.enemyType === 'elderdragon'
              ? 0xff7b29
              : ev.enemyType === 'voiddragon'
                ? 0xc084fc
                : 0x62d450;
        this.effects.spawnGoldPopup(ev.x, ev.y, ev.bounty);
        this.effects.spawnEnemyDeath(ev.x, ev.y, ev.enemyType, ev.facing);
        this.effects.spawnSparks(ev.x, ev.y, isBoss ? bossSparkCol : 0xffd56b, isBoss ? 26 : 5);
        soundEngine.playCoinChime();
        if (isBoss) {
          this.effects.addTrauma(0.55);
          this.effects.addZoomPunch(0.022);
          this.triggerHitStop(0.085, 0.05);
          soundEngine.duckMusic(0.32, 0.3, 0.5);
        }
        break;
      }
      case 'explosion':
        this.effects.spawnExplosion(ev.x, ev.y, ev.radius, ev.isMeteor, Boolean(ev.isFireblast));
        if (ev.isFireblast) soundEngine.playFireblastImpact(ev.radius >= 85);
        else soundEngine.playExplosion(ev.isMeteor);
        if (ev.isMeteor) {
          this.triggerHitStop(0.06, 0.06);
          this.effects.addZoomPunch(0.016);
          soundEngine.duckMusic(0.4, 0.24, 0.45);
        }
        break;
      case 'melee_clash':
        this.effects.spawnSparks(ev.x, ev.y, ev.heavy ? 0xffa64d : 0xe8eff5, ev.heavy ? 12 : 5);
        if (ev.isHero) soundEngine.playHeroSwordStrike();
        else soundEngine.playSwordClash(Boolean(ev.heavy));
        if (ev.heavy) this.effects.addTrauma(0.14);
        break;
      case 'tower_sold':
        this.effects.spawnGoldPopup(ev.x, ev.y, ev.refund);
        this.effects.spawnBuildDust(ev.x, ev.y, 0xffd24c);
        soundEngine.playCoinChime();
        break;
      case 'enemy_leaked':
        this.castleDamageFlash = this.reduceFlashing ? 0.2 : 0.48;
        this.effects.spawnFloatingText(ev.x - 24, ev.y - 20, `-${ev.livesLost} ❤`, '#ff5c5c', 18, 34);
        this.effects.addTrauma(0.3);
        soundEngine.playLeakAlarm();
        break;
      case 'hero_cleave':
        this.effects.spawnHeroCleave(ev.x, ev.y, ev.radius);
        soundEngine.playHeroCleave();
        break;
      case 'hero_sword_storm':
        this.effects.spawnSwordStorm(ev.x, ev.y, ev.radius, ev.charges);
        soundEngine.playSwordStorm();
        break;
      case 'hero_earthshatter':
        this.effects.spawnEarthshatter(ev.x, ev.y, ev.angle, ev.length, ev.width);
        soundEngine.playEarthshatter();
        break;
      case 'hero_warrior_rally':
        this.effects.spawnWarriorRally(ev.x, ev.y, ev.bonusPct);
        soundEngine.playWarriorRally();
        break;
      case 'hero_arrow_rain':
        this.effects.spawnArrowRain(ev.x, ev.y, ev.radius);
        soundEngine.playArrowTwang();
        break;
      case 'hero_ninja_spear':
        this.effects.spawnNinjaSpear(ev.fromX, ev.fromY, ev.angle, ev.length, Boolean(ev.isShadow));
        if (!ev.isShadow) soundEngine.playNinjaSpear();
        break;
      case 'hero_ninja_explosion':
        this.effects.spawnNinjaExplosion(ev.x, ev.y, ev.radius, Boolean(ev.isShadow));
        if (!ev.isShadow) soundEngine.playNinjaExplosion();
        break;
      case 'hero_savage_slash':
        this.effects.spawnSavageSlash(ev.x, ev.y, ev.hitIndex, Boolean(ev.isShadow));
        if (!ev.isShadow) soundEngine.playSavageBlowSlash(ev.hitIndex);
        break;
      case 'rampage_started': {
        const ws = getMapWorldScale(this.state.mapId);
        this.effects.spawnFloatingText(
          getMapWorldWidth(this.state.mapId) / 2,
          130 / ws,
          '🔥 RAMPAGE MODE ENGAGED! SURVIVE!',
          '#ff6b6b',
          Math.round(24 / ws),
          24,
        );
        soundEngine.playRampageAlarm();
        break;
      }
      case 'rampage_tier_up': {
        const ws = getMapWorldScale(this.state.mapId);
        this.effects.spawnFloatingText(
          getMapWorldWidth(this.state.mapId) / 2,
          125 / ws,
          `🔥 RAMPAGE TIER ${ev.tier}! MONSTERS ENRAGED!`,
          '#ffb703',
          Math.round(20 / ws),
          26,
        );
        soundEngine.playRampageAlarm();
        break;
      }
      case 'hero_polearm_sweep':
        this.effects.spawnPolearmSweep(ev.x, ev.y, ev.facing, ev.radius);
        soundEngine.playPolearmSweep();
        break;
      case 'hero_attack_fx':
        this.effects.spawnHeroAttackFx(
          ev.heroId,
          ev.weaponSpec,
          ev.kind,
          ev.x,
          ev.y,
          ev.angle,
          ev.facing,
          ev.swingIndex,
          Boolean(ev.isShadow),
          Boolean(ev.isBlueStar),
        );
        break;
      case 'shuriken_impact':
        this.effects.spawnShurikenImpact(ev.x, ev.y, ev.angle, ev.variant);
        break;
      case 'hero_weapon_chosen': {
        const wDef = HERO_WEAPON_DEFS[ev.weapon];
        this.effects.spawnTowerUpgrade(ev.x, ev.y, 4, `${wDef.name}!`, wDef.accentColor);
        soundEngine.playHeroLevelUp();
        break;
      }
      case 'hero_leveled_up':
        this.effects.spawnHeroLevelUp(ev.x, ev.y, ev.level);
        soundEngine.playHeroLevelUp();
        if (ev.level === 3) this.events.emit('ui-changed');
        break;
      case 'hero_died':
        this.effects.spawnFloatingText(ev.x, ev.y - 22, `${this.state.hero.name} Fallen!`, '#ff857a', 16, 28);
        this.effects.spawnSparks(ev.x, ev.y, 0xffe066, 14);
        break;
      case 'hero_respawned':
        this.effects.spawnBuildDust(ev.x, ev.y, 0xffe478);
        this.effects.spawnFloatingText(ev.x, ev.y - 28, `${this.state.hero.name} Returns!`, '#ffe478', 16, 28);
        soundEngine.playReinforcements();
        break;
      case 'wave_started':
        soundEngine.playWaveHorn();
        recordRunResult(this.state.score, this.state.currentWave, 0, false, this.state.mapId);
        this.events.emit('progress-updated');
        break;
      case 'wave_cleared': {
        const ws = getMapWorldScale(this.state.mapId);
        this.effects.spawnFloatingText(
          getMapWorldWidth(this.state.mapId) / 2,
          115 / ws,
          `Wave ${ev.wave} Cleared! +${ev.bonusGold}g`,
          '#ffe478',
          Math.round(22 / ws),
          22,
        );
        soundEngine.playCoinChime();
        recordRunResult(this.state.score, this.state.currentWave, 0, false, this.state.mapId);
        this.events.emit('progress-updated');
        break;
      }
      case 'spell_cast':
        if (ev.spell === 'reinforcements') soundEngine.playReinforcements();
        break;
      case 'lootbox_spawned': {
        const col = ev.reward === 'attack_speed' ? 0x38bdf8 : ev.reward === 'damage' ? 0xff6b35 : 0xffd24c;
        this.effects.spawnBuildDust(ev.x, ev.y, col);
        this.effects.spawnFloatingText(ev.x, ev.y - 24, 'Loot Chest!', '#ffe478', 13, 22);
        soundEngine.playCoinChime();
        break;
      }
      case 'lootbox_opened': {
        if (ev.reward === 'gold') {
          this.effects.spawnBuildDust(ev.x, ev.y, 0xffd24c);
          this.effects.spawnFloatingText(ev.x, ev.y - 24, `+${ev.goldAmount ?? 0}g TREASURE!`, '#ffe159', 18, 42);
          soundEngine.playCoinChime();
        } else if (ev.reward === 'attack_speed') {
          this.effects.spawnBuildDust(ev.x, ev.y, 0x38bdf8);
          this.effects.spawnFloatingText(
            ev.x,
            ev.y - 24,
            `⚡ +${ev.bonusPct ?? 20}% ATK SPEED (${ev.duration ?? 10}s)!`,
            '#7ae7ff',
            16,
            42,
          );
          soundEngine.playUpgradeFanfare();
        } else {
          this.effects.spawnBuildDust(ev.x, ev.y, 0xff6b35);
          this.effects.spawnFloatingText(
            ev.x,
            ev.y - 24,
            `⚔ +${ev.bonusPct ?? 22}% DAMAGE (${ev.duration ?? 10}s)!`,
            '#ff9f5a',
            16,
            42,
          );
          soundEngine.playHeroLevelUp();
        }
        break;
      }
      case 'elemental_combo':
        this.effects.spawnElementalCombo(ev.combo, ev.x, ev.y, ev.arcToX, ev.arcToY);
        if (ev.combo === 'shatter') soundEngine.playIceShatter(true);
        else if (ev.combo === 'thermal_shock') soundEngine.playFireblastImpact(false);
        else soundEngine.playChainLightning(2);
        break;
      case 'game_ended': {
        const won = ev.status === 'victory';
        soundEngine.duckMusic(0.25, 0.6, 0.6);
        if (won) soundEngine.playVictory();
        else soundEngine.playDefeat();
        const result = recordRunResult(
          ev.score,
          this.state.currentWave,
          ev.stars,
          won,
          this.state.mapId,
          this.state.rampageMode ? this.state.rampageElapsed : 0,
          this.state.rampageMode ? this.state.rampageKills : 0,
        );
        const rec = result.progress.mapRecords[this.state.mapId];
        this.events.emit('progress-updated');
        this.events.emit('show-end-screen', {
          status: ev.status,
          score: ev.score,
          stars: ev.stars,
          waveReached: this.state.currentWave,
          totalWaves: this.state.totalWaves,
          enemiesKilled: this.state.enemiesKilled,
          livesLeft: this.state.lives,
          maxLives: this.state.maxLives,
          bestScore: rec.bestScore,
          bestWave: rec.bestWave,
          isNewBestScore: result.isNewBestScore,
          heroId: this.state.hero.heroId,
          damageStats: { ...this.state.damageStats },
          wasRampage: this.state.rampageMode,
          rampageTier: this.state.rampageTier,
          rampageSeconds: Math.floor(this.state.rampageElapsed),
          rampageKills: this.state.rampageKills,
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

    // 1. Range circles (hovered preview or selected tower)
    this.rangeGraphics.clear();
    if (this.previewRange) {
      this.drawRangeCircle(this.previewRange.x, this.previewRange.y, this.previewRange.radius, this.previewRange.color);
    } else if (this.interactionMode.kind === 'tower_menu' || this.interactionMode.kind === 'barracks_rally') {
      const targetTowerId = this.interactionMode.towerId;
      const tower = this.state.towers.find((t) => t.id === targetTowerId);
      if (tower) {
        const stats = getTowerStats(tower);
        const col =
          tower.level >= 4 && tower.specialization
            ? TOWER_SPECIALIZATIONS[tower.specialization].accentColor
            : TOWER_DEFS[tower.type].accentColor;
        this.drawRangeCircle(tower.x, tower.y, stats.range, col);
      }
    }

    // 2. Hand-painted Y-sorted sprites (build plots, towers, soldiers, hero, enemies, landmarks, meteors)
    const selectedPlotId = this.interactionMode.kind === 'plot_menu' ? this.interactionMode.plotId : null;
    const selectedTowerId =
      this.interactionMode.kind === 'tower_menu' || this.interactionMode.kind === 'barracks_rally'
        ? this.interactionMode.towerId
        : null;
    this.spriteManager.sync(
      this.state,
      timeSec,
      this.hoveredPlotId,
      selectedPlotId,
      selectedTowerId,
      this.interactionMode.kind === 'hero_move',
      this.getTowerPopScaleBound,
      this.castleDamageFlash,
    );

    // 3. Pooled WebGL-batched Projectiles
    this.projectileRenderer.sync(this.state.projectiles);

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

    if (this.interactionMode.kind === 'barracks_rally') {
      const rallyTowerId = this.interactionMode.towerId;
      const tower = this.state.towers.find((t) => t.id === rallyTowerId);
      let rx = px;
      let ry = py;
      if (tower) {
        const maxR = getTowerStats(tower).range;
        const dx = px - tower.x;
        const dy = py - tower.y;
        const d = Math.hypot(dx, dy);
        if (d > maxR) {
          rx = tower.x + (dx / d) * maxR;
          ry = tower.y + (dy / d) * maxR;
        }
      }
      const pulse = 18 + Math.sin(timeSec * 8) * 2.5;
      this.reticleGraphics.lineStyle(2.5, 0x60a5fa, 0.95);
      this.reticleGraphics.strokeCircle(rx, ry, pulse);
      this.reticleGraphics.fillStyle(0x3b82f6, 0.2);
      this.reticleGraphics.fillCircle(rx, ry, 24);
      this.reticleGraphics.lineStyle(2.4, 0xf5efe0, 1);
      this.reticleGraphics.beginPath();
      this.reticleGraphics.moveTo(rx, ry + 4);
      this.reticleGraphics.lineTo(rx, ry - 20);
      this.reticleGraphics.strokePath();
      this.reticleGraphics.fillStyle(0x3b82f6, 1);
      this.reticleGraphics.fillTriangle(rx, ry - 20, rx + 15, ry - 14, rx, ry - 8);
    } else if (this.interactionMode.kind === 'hero_move') {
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
    } else if (this.interactionMode.kind === 'spell_target') {
      const isMeteor = this.interactionMode.spell === 'meteor';
      const near = closestPointOnAnyLane(getMapLanes(this.state.mapId), px, py);
      const maxDist = isMeteor ? 135 : 95;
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
