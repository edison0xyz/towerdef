import Phaser from 'phaser';
import {
  ARCHER_SPEC_ORDER,
  ARTILLERY_SPEC_ORDER,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  ENEMY_DEFS,
  GAME_HEIGHT,
  GAME_WIDTH,
  getMapWaves,
  getShadowPartnerMult,
  getShinobiCritBonus,
  getShinobiSpeedBonus,
  getWarriorRallyBonus,
  HERO_ORDER,
  HERO_ROSTER,
  HERO_WEAPON_DEFS,
  HYDRA_SPEC_ORDER,
  TOWER_DEFS,
  TOWER_ORDER,
  TOWER_SPECIALIZATIONS,
} from '../rules/config.ts';
import { getMapDef, getMapWorldScale, MAP_ORDER, MAPS } from '../rules/maps.ts';
import { canChooseHeroWeapon, canSpecializeTower, getNextTowerStats, getSellRefund, getUpgradeCost } from '../rules/simulation.ts';
import { loadProgress } from '../rules/storage.ts';
import type {
  DamageBubbleMode,
  DamageSourceKey,
  DifficultyId,
  GameState,
  GraphicsQuality,
  HeroId,
  HeroWeaponSpec,
  MapId,
  SpellType,
  TowerEntity,
  TowerSpecialization,
  TowerType,
} from '../rules/types.ts';
import type { BattleScene } from './BattleScene.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { FONT_DISPLAY, FONT_UI, setupRetinaCamera, TEXT_RESOLUTION } from '../ui/typography.ts';
import { addGameSprite, setGameSpriteFrame } from '../render/spriteManager.ts';

export class HudScene extends Phaser.Scene {
  private battle!: BattleScene;
  private topBarGraphics!: Phaser.GameObjects.Graphics;
  private goldText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private waveText!: Phaser.GameObjects.Text;
  private bestText!: Phaser.GameObjects.Text;
  private speedBtnText!: Phaser.GameObjects.Text;
  private pauseBtnText!: Phaser.GameObjects.Text;
  private muteBtnText!: Phaser.GameObjects.Text;
  private pausedOverlay!: Phaser.GameObjects.Container;
  private endOverlay!: Phaser.GameObjects.Container;
  private mapSelectOverlay!: Phaser.GameObjects.Container;
  private sellConfirmOverlay!: Phaser.GameObjects.Container;
  private settingsOverlay!: Phaser.GameObjects.Container;
  private selectedModalMap: MapId = 'highlands';
  private selectedModalDiff: DifficultyId = 'normal';
  private selectedModalHero: HeroId = 'gerald';
  private startTipBanner!: Phaser.GameObjects.Text;

  // Boss health bar
  private bossBarContainer!: Phaser.GameObjects.Container;
  private bossBarGraphics!: Phaser.GameObjects.Graphics;
  private bossTitleText!: Phaser.GameObjects.Text;
  private bossHpText!: Phaser.GameObjects.Text;
  private lootBuffText!: Phaser.GameObjects.Text;

  // Global spell buttons & Hero portrait (bottom-left)
  private spellGraphics!: Phaser.GameObjects.Graphics;
  private reinforceCdText!: Phaser.GameObjects.Text;
  private meteorCdText!: Phaser.GameObjects.Text;
  private heroLevelText!: Phaser.GameObjects.Text;
  private heroWeaponBadge!: Phaser.GameObjects.Text;
  private heroWeaponPicker!: Phaser.GameObjects.Container;
  private heroCdText!: Phaser.GameObjects.Text;
  private heroPortraitImg!: Phaser.GameObjects.Image;
  private meteorIconImg!: Phaser.GameObjects.Image;
  private modeHintText!: Phaser.GameObjects.Text;

  // Next-wave skull(s) at Goblin Cave entrance(s)
  private skullContainers: Phaser.GameObjects.Container[] = [];
  private skullGraphicsList: Phaser.GameObjects.Graphics[] = [];
  private skullLabels: Phaser.GameObjects.Text[] = [];
  private skullTooltip!: Phaser.GameObjects.Container;
  private skullTooltipBg!: Phaser.GameObjects.Graphics;
  private skullTooltipText!: Phaser.GameObjects.Text;

  // Radial menu container
  private radialContainer!: Phaser.GameObjects.Container;
  private radialTooltip!: Phaser.GameObjects.Container;
  private radialTooltipBg!: Phaser.GameObjects.Graphics;
  private radialTooltipText!: Phaser.GameObjects.Text;

  private lastGold = -1;
  private lastLives = -1;
  private lastWave = -1;
  private lastPaused: boolean | null = null;
  private lastSpeed: number | null = null;
  private lastBossRenderKey = '';
  private lastSpellRenderKey = '';
  private lastSkullRenderKey = '';
  private isMuted = false;

  constructor() {
    super('hud');
  }

  create(): void {
    setupRetinaCamera(this);
    this.battle = this.scene.get('battle') as BattleScene;
    this.isMuted = loadProgress().muted;
    this.lastGold = -1;
    this.lastLives = -1;
    this.lastWave = -1;
    this.lastPaused = null;
    this.lastSpeed = null;
    this.lastBossRenderKey = '';
    this.lastSpellRenderKey = '';
    this.lastSkullRenderKey = '';

    this.createTopHud();
    this.createBossBar();
    this.createLootBuffBanner();
    this.createSpellButtons();
    this.createHeroWeaponPicker();
    this.createNextWaveSkull();
    this.createRadialMenuLayer();
    this.createPausedOverlay();
    this.createStartTip();
    this.endOverlay = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(135).setVisible(false);
    this.sellConfirmOverlay = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(138).setVisible(false);
    this.mapSelectOverlay = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(140).setVisible(false);
    this.settingsOverlay = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(142).setVisible(false);
    this.selectedModalMap = this.battle.state.mapId;
    this.selectedModalDiff = this.battle.state.difficulty;

    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.settingsOverlay.visible) {
        this.settingsOverlay.setVisible(false);
      } else if (this.sellConfirmOverlay.visible) {
        this.sellConfirmOverlay.setVisible(false);
      }
    });

    const onUiChanged = () => {
      this.rebuildRadialMenu();
      this.syncTopHud(this.battle.state);
    };
    const onHudTick = (state: GameState) => {
      this.syncTopHud(state);
      this.renderSpells(state);
      this.heroWeaponPicker.setVisible(state.status === 'playing' && canChooseHeroWeapon(state.hero));
      this.renderSkull(state);
      this.renderBossBar(state);
      this.renderLootBuffBanner(state);
      this.startTipBanner.setVisible(state.currentWave === 0 && this.battle.interactionMode.kind === 'idle');
    };
    const onMuteSync = (muted: boolean) => {
      this.isMuted = muted;
      this.muteBtnText.setText(muted ? 'Muted' : 'SFX On');
      this.muteBtnText.setColor(muted ? '#ff9999' : '#f4efe1');
    };
    const onProgressUpdated = () => this.refreshBestBadge();
    const onEndScreen = (payload: {
      status: 'victory' | 'defeat';
      score: number;
      stars: number;
      waveReached: number;
      totalWaves: number;
      enemiesKilled: number;
      livesLeft: number;
      maxLives: number;
      bestScore: number;
      bestWave: number;
      isNewBestScore: boolean;
    }) => {
      this.showEndScreen(payload);
    };

    this.battle.events.on('ui-changed', onUiChanged);
    this.battle.events.on('hud-tick', onHudTick);
    this.battle.events.on('mute-changed', onMuteSync);
    this.battle.events.on('progress-updated', onProgressUpdated);
    this.battle.events.on('show-end-screen', onEndScreen);

    this.events.once('shutdown', () => {
      this.battle.events.off('ui-changed', onUiChanged);
      this.battle.events.off('hud-tick', onHudTick);
      this.battle.events.off('mute-changed', onMuteSync);
      this.battle.events.off('progress-updated', onProgressUpdated);
      this.battle.events.off('show-end-screen', onEndScreen);
    });

    this.syncTopHud(this.battle.state);
    this.rebuildRadialMenu();
  }

  private createTopHud(): void {
    this.topBarGraphics = this.add.graphics().setDepth(100);
    // Dark medieval slate bar with gold bottom trim
    this.topBarGraphics.fillStyle(0x181c20, 0.9);
    this.topBarGraphics.fillRect(0, 0, GAME_WIDTH, 54);
    this.topBarGraphics.lineStyle(2, 0xc79d46, 0.9);
    this.topBarGraphics.beginPath();
    this.topBarGraphics.moveTo(0, 54);
    this.topBarGraphics.lineTo(GAME_WIDTH, 54);
    this.topBarGraphics.strokePath();

    // Stat pills on left with crisp procedural vector icons
    const pills = [
      { x: 14, w: 112 },
      { x: 134, w: 112 },
      { x: 254, w: 162 },
      { x: 424, w: 186 },
    ];
    for (const p of pills) {
      this.topBarGraphics.fillStyle(0x262c33, 0.95);
      this.topBarGraphics.fillRoundedRect(p.x, 9, p.w, 36, 8);
      this.topBarGraphics.lineStyle(1.5, 0x56606b, 0.8);
      this.topBarGraphics.strokeRoundedRect(p.x, 9, p.w, 36, 8);
    }

    // Gold coin icon
    this.topBarGraphics.fillStyle(0xffd24c, 1);
    this.topBarGraphics.fillCircle(32, 27, 9);
    this.topBarGraphics.lineStyle(1.8, 0xb57c14, 1);
    this.topBarGraphics.strokeCircle(32, 27, 6.2);

    // Heart icon
    this.topBarGraphics.fillStyle(0xff5252, 1);
    this.topBarGraphics.fillCircle(150, 24, 5.2);
    this.topBarGraphics.fillCircle(158, 24, 5.2);
    this.topBarGraphics.fillTriangle(145, 26, 163, 26, 154, 36);

    // Wave crossed-swords / shield icon
    this.topBarGraphics.lineStyle(2.2, 0xd9e4f0, 1);
    this.topBarGraphics.beginPath();
    this.topBarGraphics.moveTo(266, 20);
    this.topBarGraphics.lineTo(279, 33);
    this.topBarGraphics.moveTo(279, 20);
    this.topBarGraphics.lineTo(266, 33);
    this.topBarGraphics.strokePath();
    this.topBarGraphics.fillStyle(0xe5b94c, 1);
    this.topBarGraphics.fillCircle(272.5, 26.5, 3);

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: FONT_UI,
      resolution: TEXT_RESOLUTION,
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#f5efe0',
    };

    this.goldText = this.add.text(78, 27, '240', { ...labelStyle, color: '#ffd84d' }).setOrigin(0.5).setDepth(102);
    this.livesText = this.add.text(204, 27, '20/20', { ...labelStyle, color: '#ff8a8a' }).setOrigin(0.5).setDepth(102);
    this.waveText = this.add.text(348, 27, 'Wave 0/10', { ...labelStyle, fontSize: '15px', color: '#e8eef5' }).setOrigin(0.5).setDepth(102);

    const saved = loadProgress();
    const mapRec = saved.mapRecords[this.battle.state.mapId];
    const bestLabel = mapRec.bestScore > 0 ? `★ Best W${mapRec.bestWave} • ${mapRec.bestScore}` : '★ Best: —';
    this.bestText = this.add
      .text(517, 27, bestLabel, { ...labelStyle, fontSize: '13px', color: '#d8c38a' })
      .setOrigin(0.5)
      .setDepth(102);

    // Stage & Difficulty selector pill button (concise format so long map + difficulty names never clip)
    const curMap = getMapDef(this.battle.state.mapId);
    const curDiff = DIFFICULTIES[this.battle.state.difficulty];
    const shortDiff = curDiff.id === 'veteran' ? 'Interm.' : curDiff.name;
    const stageBtn = this.createTopButton(
      696,
      188,
      `S${curMap.stageNumber}: ${curMap.name.split(' ')[0]} (${shortDiff})`,
      () => {
        this.battle.consumeUiClick();
        this.openMapSelectModal();
      },
    );
    stageBtn.setFontSize(12);

    // Wiki button (opens standalone wiki.html in a new browser tab!)
    const wikiBtn = this.createTopButton(828, 66, '📖 Wiki', () => {
      this.battle.consumeUiClick();
      if (typeof window !== 'undefined') {
        window.open('wiki.html', '_blank', 'noopener,noreferrer');
      }
    });
    wikiBtn.setFontSize(12.5).setColor('#ddd6fe');

    // Right-side control buttons
    this.speedBtnText = this.createTopButton(902, 72, '1x Speed', () => {
      this.battle.consumeUiClick();
      this.battle.toggleSpeed();
    });
    this.speedBtnText.setFontSize(13.5);
    this.pauseBtnText = this.createTopButton(978, 68, 'Pause', () => {
      this.battle.consumeUiClick();
      this.battle.togglePause();
    });
    this.pauseBtnText.setFontSize(13.5);
    this.muteBtnText = this.createTopButton(1054, 72, this.isMuted ? 'Muted' : 'SFX On', () => {
      this.battle.consumeUiClick();
      this.battle.toggleMute();
    });
    this.muteBtnText.setFontSize(13.5);
    const settingsBtn = this.createTopButton(1140, 86, '⚙ Settings', () => {
      this.battle.consumeUiClick();
      this.openSettingsModal();
    });
    settingsBtn.setFontSize(13).setColor('#ffe478');
    this.createTopButton(1216, 48, '↻', () => {
      this.battle.consumeUiClick();
      this.battle.restartGame();
    });
  }

  private createTopButton(x: number, w: number, label: string, onClick: () => void): Phaser.GameObjects.Text {
    const bg = this.add.graphics().setDepth(101);
    const drawBg = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(hover ? 0x3b4450 : 0x2a313a, 1);
      bg.fillRoundedRect(x - w / 2, 10, w, 34, 8);
      bg.lineStyle(1.5, hover ? 0xf2cb6c : 0x677280, 1);
      bg.strokeRoundedRect(x - w / 2, 10, w, 34, 8);
    };
    drawBg(false);

    const txt = this.add
      .text(x, 27, label, {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f4efe1',
      })
      .setOrigin(0.5)
      .setDepth(102);

    const zone = this.add.zone(x, 27, w, 34).setInteractive({ useHandCursor: true }).setDepth(103);
    zone.on('pointerover', () => drawBg(true));
    zone.on('pointerout', () => drawBg(false));
    zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      onClick();
    });

    return txt;
  }

  private createBossBar(): void {
    this.bossBarContainer = this.add.container(GAME_WIDTH / 2, 76).setDepth(95).setVisible(false);
    this.bossBarGraphics = this.add.graphics();
    this.bossTitleText = this.add
      .text(0, -14, 'BOSS', {
        fontFamily: FONT_DISPLAY,
        fontSize: '14px',
        fontStyle: '800',
        color: '#ffdf78',
        stroke: '#161110',
        strokeThickness: 3.5,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.bossHpText = this.add
      .text(0, 4, '', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#161110',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    this.bossBarContainer.add([this.bossBarGraphics, this.bossTitleText, this.bossHpText]);
  }

  private renderBossBar(state: GameState): void {
    const boss = state.enemies.find((e) => e.isBoss && e.hp > 0);
    if (!boss) {
      if (this.bossBarContainer.visible) {
        this.bossBarContainer.setVisible(false);
        this.lastBossRenderKey = '';
      }
      return;
    }
    const hpRounded = Math.ceil(boss.hp);
    const bossKey = `${boss.id}:${hpRounded}:${boss.maxHp}`;
    if (bossKey === this.lastBossRenderKey) return;
    this.lastBossRenderKey = bossKey;

    this.bossBarContainer.setVisible(true);
    const bossDef = ENEMY_DEFS[boss.type];
    const bossLabel = `${bossDef.name.toUpperCase()} BOSS`;
    if (this.bossTitleText.text !== bossLabel) {
      this.bossTitleText.setText(bossLabel);
    }
    const barFill =
      boss.type === 'yeti'
        ? 0x38bdf8
        : boss.type === 'golem' || boss.type === 'elderdragon'
          ? 0xff6b24
          : boss.type === 'voiddragon'
            ? 0xa855f7
            : 0xe53935;
    const barTrack =
      boss.type === 'yeti'
        ? 0x173147
        : boss.type === 'golem' || boss.type === 'elderdragon'
          ? 0x472214
          : boss.type === 'voiddragon'
            ? 0x321447
            : 0x471a1a;
    const ratio = Math.max(0, boss.hp / boss.maxHp);
    const w = 320;
    const h = 14;
    this.bossBarGraphics.clear();
    this.bossBarGraphics.fillStyle(0x161214, 0.9);
    this.bossBarGraphics.fillRoundedRect(-w / 2 - 4, -4, w + 8, h + 8, 6);
    this.bossBarGraphics.lineStyle(2, 0xc79d46, 0.9);
    this.bossBarGraphics.strokeRoundedRect(-w / 2 - 4, -4, w + 8, h + 8, 6);
    this.bossBarGraphics.fillStyle(barTrack, 1);
    this.bossBarGraphics.fillRoundedRect(-w / 2, 0, w, h, 4);
    this.bossBarGraphics.fillStyle(barFill, 1);
    this.bossBarGraphics.fillRoundedRect(-w / 2, 0, w * ratio, h, 4);
    const hpStr = `${Math.ceil(boss.hp).toLocaleString()} / ${boss.maxHp.toLocaleString()}`;
    if (this.bossHpText.text !== hpStr) {
      this.bossHpText.setText(hpStr);
    }
  }

  private createLootBuffBanner(): void {
    this.lootBuffText = this.add
      .text(GAME_WIDTH / 2, 72, '', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe478',
        backgroundColor: 'rgba(18, 22, 28, 0.9)',
        padding: { x: 12, y: 5 },
      })
      .setOrigin(0.5)
      .setDepth(96)
      .setVisible(false);
  }

  private renderLootBuffBanner(state: GameState): void {
    const parts: string[] = [];
    if (state.lootBuffs.attackSpeedTimer > 0) {
      parts.push(`⚡ +${Math.round(state.lootBuffs.attackSpeedBonus * 100)}% ATK SPEED (${Math.ceil(state.lootBuffs.attackSpeedTimer)}s)`);
    }
    if (state.lootBuffs.damageTimer > 0) {
      parts.push(`⚔ +${Math.round(state.lootBuffs.damageBonus * 100)}% DAMAGE (${Math.ceil(state.lootBuffs.damageTimer)}s)`);
    }
    if (parts.length === 0) {
      this.lootBuffText.setVisible(false);
      return;
    }
    const label = parts.join('   |   ');
    if (this.lootBuffText.text !== label) {
      this.lootBuffText.setText(label);
    }
    // Shift below Boss bar when a boss is active so they never overlap
    const yPos = this.bossBarContainer.visible ? 108 : 72;
    if (this.lootBuffText.y !== yPos) {
      this.lootBuffText.setY(yPos);
    }
    this.lootBuffText.setVisible(true);
  }

  private createSpellButtons(): void {
    this.spellGraphics = this.add.graphics().setDepth(100);

    const makeSpellZone = (x: number, y: number, spell: SpellType, label: string, hotkey: string) => {
      this.add
        .text(x, y + 38, `${label} [${hotkey}]`, {
          fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#f5efe0',
          stroke: '#141414',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(103);

      const cdText = this.add
        .text(x, y, '', {
          fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#121212',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(104);

      const zone = this.add.zone(x, y, 68, 68).setInteractive({ useHandCursor: true }).setDepth(105);
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.battle.beginSpellTargeting(spell);
      });

      return cdText;
    };

    this.reinforceCdText = makeSpellZone(58, 654, 'reinforcements', 'Reinforce', '1');
    this.meteorCdText = makeSpellZone(150, 654, 'meteor', 'Meteor', '2');
    this.meteorIconImg = addGameSprite(this, 150, 654, 'fx-meteor').setScale(0.32).setDepth(102);

    // Hero Portrait button (bottom-left dock, hotkey [H])
    const hx = 244;
    const hy = 654;
    const initHero = this.battle.state.hero;
    this.add
      .text(hx, hy + 38, `${initHero.name} [H]`, {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe478',
        stroke: '#141414',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(103);

    this.heroLevelText = this.add
      .text(hx + 22, hy - 22, 'Lv1', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#19140a',
        backgroundColor: '#ffd24c',
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(105);

    this.heroWeaponBadge = this.add
      .text(hx - 18, hy - 22, '', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: '#1e293b',
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(105)
      .setVisible(false);

    this.heroCdText = this.add
      .text(hx, hy, '', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#121212',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(105);

    this.heroPortraitImg = addGameSprite(this, hx, hy - 3, HERO_ROSTER[initHero.heroId].spriteKey)
      .setScale(0.36)
      .setDepth(102);

    const heroZone = this.add.zone(hx, hy, 68, 68).setInteractive({ useHandCursor: true }).setDepth(106);
    heroZone.on('pointerover', () => {
      const h = this.battle.state.hero;
      const specLabel = h.weaponSpec ? ` (${HERO_WEAPON_DEFS[h.weaponSpec].shortName})` : '';
      const critPct = Math.round(h.critChance * 100);
      let extra = '';
      if (h.heroId === 'ninja') {
        const critAura = Math.round(getShinobiCritBonus(h.level) * 100);
        const spdAura = Math.round(getShinobiSpeedBonus(h.level) * 100);
        const auraTxt =
          critAura > 0
            ? `, Shadow Aura +${critAura}% Crit/+${spdAura}% Spd${h.shadowAuraActiveTimer > 0 ? ` (${Math.ceil(h.shadowAuraActiveTimer)}s)` : ''}`
            : ', Shadow Aura unlocks at Lv. 5';
        const sp = Math.round(getShadowPartnerMult(h.level) * 100);
        const spTxt = sp > 0 ? `, Shadow Partner ${sp}%` : '';
        extra = `${auraTxt}${spTxt}`;
      } else if (h.heroId === 'gerald') {
        const rb = Math.round(getWarriorRallyBonus(h.level) * 100);
        extra = rb > 0 ? `, Map Rally +${rb}%${h.rallyActiveTimer > 0 ? ` (${Math.ceil(h.rallyActiveTimer)}s)` : ''}` : ', Map Rally unlocks at Lv. 5';
      }
      this.showRadialTooltip(
        hx + 140,
        hy - 62,
        `${h.name} Lv.${h.level}${specLabel}: HP ${Math.ceil(h.hp).toLocaleString()}/${h.maxHp.toLocaleString()}, DMG ${h.damage.toLocaleString()}, Crit ${critPct}%${extra}, XP ${Math.floor(h.xp)}/${h.xpToNext}`,
      );
    });
    heroZone.on('pointerout', () => {
      this.radialTooltip.setVisible(false);
    });
    heroZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.radialTooltip.setVisible(false);
      this.battle.beginHeroMove();
    });

    this.modeHintText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 22, '', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe478',
        backgroundColor: 'rgba(20,24,28,0.88)',
        padding: { x: 14, y: 6 },
      })
      .setOrigin(0.5)
      .setDepth(105)
      .setVisible(false);
  }

  private renderSpells(state: GameState): void {
    const mode = this.battle.interactionMode;
    const spR = state.spells.reinforcements;
    const spM = state.spells.meteor;
    const hero = state.hero;
    const modeTag = mode.kind === 'spell_target' ? `sp:${mode.spell}` : mode.kind;
    const spellKey = `${modeTag}|${Math.ceil(spR.cooldownRemaining * 10)}|${Math.ceil(spM.cooldownRemaining * 10)}|${hero.alive ? 1 : 0}|${Math.ceil(hero.hp)}|${hero.maxHp}|${Math.floor(hero.xp)}|${hero.level}|${hero.weaponSpec ?? ''}|${Math.ceil(hero.respawnTimer * 10)}`;
    if (spellKey === this.lastSpellRenderKey) return;
    this.lastSpellRenderKey = spellKey;

    this.spellGraphics.clear();

    const drawSpellBtn = (
      x: number,
      y: number,
      spell: SpellType,
      cdText: Phaser.GameObjects.Text,
      accent: number,
    ) => {
      const sp = state.spells[spell];
      const ready = sp.cooldownRemaining <= 0;
      const selected = mode.kind === 'spell_target' && mode.spell === spell;

      // Shadow & frame
      this.spellGraphics.fillStyle(0x121518, 0.75);
      this.spellGraphics.fillRoundedRect(x - 33, y - 31, 66, 66, 12);

      this.spellGraphics.fillStyle(selected ? 0x45381b : ready ? 0x262d36 : 0x1a1e24, 1);
      this.spellGraphics.fillRoundedRect(x - 32, y - 32, 64, 64, 12);

      // Procedural spell icon
      if (spell === 'reinforcements') {
        // Twin golden militia helms + crossed swords
        this.spellGraphics.fillStyle(ready ? 0xe5b94c : 0x6f6856, 1);
        this.spellGraphics.fillCircle(x - 10, y - 4, 8);
        this.spellGraphics.fillCircle(x + 10, y - 4, 8);
        this.spellGraphics.fillRoundedRect(x - 17, y + 4, 14, 12, 3);
        this.spellGraphics.fillRoundedRect(x + 3, y + 4, 14, 12, 3);
        this.spellGraphics.lineStyle(2.5, ready ? 0xf5f7fa : 0x777d85, 1);
        this.spellGraphics.beginPath();
        this.spellGraphics.moveTo(x - 14, y - 18);
        this.spellGraphics.lineTo(x + 14, y + 10);
        this.spellGraphics.moveTo(x + 14, y - 18);
        this.spellGraphics.lineTo(x - 14, y + 10);
        this.spellGraphics.strokePath();
      } else {
        // Hand-painted meteor sprite icon
        this.meteorIconImg.setAlpha(ready ? 1 : 0.45);
      }

      // Cooldown curtain overlay
      if (!ready) {
        const frac = sp.cooldownRemaining / sp.maxCooldown;
        const h = 64 * frac;
        this.spellGraphics.fillStyle(0x0b0d10, 0.72);
        this.spellGraphics.fillRoundedRect(x - 32, y + 32 - h, 64, h, 8);
        const cdStr = `${Math.ceil(sp.cooldownRemaining)}s`;
        if (cdText.text !== cdStr) cdText.setText(cdStr);
        cdText.setVisible(true);
      } else {
        cdText.setVisible(false);
      }

      // Border
      this.spellGraphics.lineStyle(selected ? 3.5 : 2, selected ? 0xffe46b : ready ? accent : 0x4c545e, 1);
      this.spellGraphics.strokeRoundedRect(x - 32, y - 32, 64, 64, 12);
    };

    drawSpellBtn(58, 654, 'reinforcements', this.reinforceCdText, 0xf2c94c);
    drawSpellBtn(150, 654, 'meteor', this.meteorCdText, 0xff7724);

    // Draw Hero Portrait Card (Sir Gerald)
    const hx = 244;
    const hy = 654;
    const h = state.hero;
    const heroSelected = mode.kind === 'hero_move';

    this.spellGraphics.fillStyle(0x121518, 0.75);
    this.spellGraphics.fillRoundedRect(hx - 33, hy - 31, 66, 66, 12);
    this.spellGraphics.fillStyle(heroSelected ? 0x45381b : h.alive ? 0x223045 : 0x1a1d22, 1);
    this.spellGraphics.fillRoundedRect(hx - 32, hy - 32, 64, 64, 12);

    const portraitTex =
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
    setGameSpriteFrame(this.heroPortraitImg, portraitTex);
    this.heroPortraitImg.setAlpha(h.alive ? 1 : 0.35);

    // Live Hero HP bar along bottom of portrait
    const hpRatio = h.alive ? Math.max(0, h.hp / h.maxHp) : 0;
    this.spellGraphics.fillStyle(0x14171c, 0.9);
    this.spellGraphics.fillRect(hx - 24, hy + 18, 48, 6);
    this.spellGraphics.fillStyle(0x4be377, 1);
    this.spellGraphics.fillRect(hx - 24, hy + 18, 48 * hpRatio, 6);

    // XP sliver beneath HP bar (Hero continues leveling up indefinitely!)
    const xpRatio = h.xpToNext > 0 ? Math.min(1, h.xp / h.xpToNext) : 1;
    this.spellGraphics.fillStyle(0xffd24c, 0.9);
    this.spellGraphics.fillRect(hx - 24, hy + 25, 48 * xpRatio, 2.5);

    const lvStr = `Lv${h.level}`;
    if (this.heroLevelText.text !== lvStr) {
      this.heroLevelText.setText(lvStr);
    }
    if (h.weaponSpec) {
      const badgeMap: Record<HeroWeaponSpec, { txt: string; bg: string }> = {
        greatsword: { txt: '2H SWD', bg: '#b45309' },
        polearm: { txt: 'POLE', bg: '#0284c7' },
        twin_bow: { txt: 'TWIN', bg: '#059669' },
        greatbow: { txt: 'PIERC', bg: '#b45309' },
        dual_katana: { txt: 'KATANA', bg: '#be123c' },
        claw: { txt: h.level >= 6 ? 'BLUE★' : 'CLAW', bg: '#0284c7' },
      };
      const b = badgeMap[h.weaponSpec];
      if (this.heroWeaponBadge.text !== b.txt) {
        this.heroWeaponBadge.setText(b.txt).setBackgroundColor(b.bg);
      }
      this.heroWeaponBadge.setVisible(true);
    } else {
      this.heroWeaponBadge.setVisible(false);
    }

    if (!h.alive) {
      const frac = h.respawnTimer / h.maxRespawn;
      const curH = 64 * frac;
      this.spellGraphics.fillStyle(0x0b0d10, 0.75);
      this.spellGraphics.fillRoundedRect(hx - 32, hy + 32 - curH, 64, curH, 8);
      const hCdStr = `${Math.ceil(h.respawnTimer)}s`;
      if (this.heroCdText.text !== hCdStr) this.heroCdText.setText(hCdStr);
      this.heroCdText.setVisible(true);
    } else {
      this.heroCdText.setVisible(false);
    }

    this.spellGraphics.lineStyle(heroSelected ? 3.5 : 2, heroSelected ? 0xffe46b : h.alive ? 0x62b8ff : 0x525861, 1);
    this.spellGraphics.strokeRoundedRect(hx - 32, hy - 32, 64, 64, 12);

    if (mode.kind === 'spell_target') {
      const name = mode.spell === 'reinforcements' ? 'Reinforcements (2 Soldiers)' : 'Meteor Strike (AoE Blast)';
      const hint = `Click the road to cast ${name} (Right-click or Esc to cancel)`;
      if (this.modeHintText.text !== hint) this.modeHintText.setText(hint);
      this.modeHintText.setVisible(true);
    } else if (mode.kind === 'barracks_rally') {
      const hint = 'Click inside the blue circle to move Barracks soldiers (Right-click or Esc to cancel)';
      if (this.modeHintText.text !== hint) this.modeHintText.setText(hint);
      this.modeHintText.setVisible(true);
    } else if (mode.kind === 'hero_move') {
      const hint = `Click anywhere on the map to move ${h.name} (Right-click or Esc to cancel)`;
      if (this.modeHintText.text !== hint) this.modeHintText.setText(hint);
      this.modeHintText.setVisible(true);
    } else {
      this.modeHintText.setVisible(false);
    }
  }

  private createHeroWeaponPicker(): void {
    const px = 228;
    const py = 538;
    const panelW = 344;
    const panelH = 122;
    this.heroWeaponPicker = this.add.container(px, py).setDepth(116).setVisible(false);

    const bg = this.add.graphics();
    bg.fillStyle(0x141922, 0.96);
    bg.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 12);
    bg.lineStyle(2.5, 0xffd24c, 0.95);
    bg.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 12);

    const blocker = this.add.zone(0, 0, panelW, panelH).setInteractive();
    blocker.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
    });

    const h = this.battle.state.hero;
    const roster = HERO_ROSTER[h.heroId];
    const header = this.add
      .text(0, -45, `${h.name.toUpperCase()} LV. 3: CHOOSE A WEAPON`, {
        fontFamily: FONT_DISPLAY,
        fontSize: '12px',
        fontStyle: '800',
        color: '#ffe478',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.heroWeaponPicker.add([blocker, bg, header]);

    roster.weaponOptions.forEach((weaponId: HeroWeaponSpec, idx) => {
      const def = HERO_WEAPON_DEFS[weaponId];
      const bx = idx === 0 ? -80 : 80;
      const by = 12;
      const bw = 152;
      const bh = 78;
      const btnG = this.add.graphics();

      const drawCard = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(hover ? 0x313c4f : 0x202733, 1);
        btnG.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 9);
        btnG.lineStyle(hover ? 2.6 : 1.8, hover ? 0xffe478 : def.accentColor, 1);
        btnG.strokeRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, 9);
      };
      drawCard(false);

      const artKey =
        weaponId === 'greatsword'
          ? 'ally-hero-greatsword'
          : weaponId === 'polearm'
            ? 'ally-hero-polearm'
            : weaponId === 'dual_katana'
              ? 'ally-ninja-katana'
              : weaponId === 'claw'
                ? 'ally-ninja-claw'
                : roster.spriteKey;
      const artImg = addGameSprite(this, bx - 42, by + 2, artKey).setScale(0.39);

      const titleTxt = this.add
        .text(bx + 24, by - 14, def.shortName, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setOrigin(0.5);

      const subTxt = this.add
        .text(bx + 24, by + 11, def.subLabel, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '10px',
          color: '#cbd5e1',
          align: 'center',
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, bw, bh).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        drawCard(true);
        artImg.setScale(0.43);
        this.showRadialTooltip(px, py - 82, `${def.name}: ${def.description}`);
      });
      zone.on('pointerout', () => {
        drawCard(false);
        artImg.setScale(0.39);
        this.radialTooltip.setVisible(false);
      });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.radialTooltip.setVisible(false);
        this.battle.actionChooseHeroWeapon(weaponId);
      });

      this.heroWeaponPicker.add([btnG, artImg, titleTxt, subTxt, zone]);
    });
  }

  private createNextWaveSkull(): void {
    const mapDef = getMapDef(this.battle.state.mapId);
    const scale = getMapWorldScale(this.battle.state.mapId);
    this.skullContainers = [];
    this.skullGraphicsList = [];
    this.skullLabels = [];

    mapDef.caves.forEach((cavePos, idx) => {
      const sx = Math.max(48, Math.min(GAME_WIDTH - 48, cavePos.x * scale + 56 * scale));
      const sy = Math.max(82, Math.min(GAME_HEIGHT - 134, cavePos.y * scale - 28 * scale));
      const container = this.add.container(sx, sy).setDepth(90);
      const gfx = this.add.graphics();
      const label = this.add
        .text(0, -34, idx === 0 ? 'CALL WAVE 1' : `LANE ${idx + 1}`, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffe478',
          backgroundColor: 'rgba(24,16,16,0.88)',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5);

      const hit = this.add.zone(0, 0, 56, 56).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => {
        this.showSkullTooltip(sx, sy);
      });
      hit.on('pointerout', () => {
        this.skullTooltip.setVisible(false);
      });
      hit.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.skullTooltip.setVisible(false);
        this.battle.triggerNextWave();
      });

      container.add([gfx, label, hit]);
      this.skullContainers.push(container);
      this.skullGraphicsList.push(gfx);
      this.skullLabels.push(label);
    });

    this.skullTooltip = this.add.container(160, 120).setDepth(115).setVisible(false);
    this.skullTooltipBg = this.add.graphics();
    this.skullTooltipText = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '13px',
        color: '#f5efe0',
        lineSpacing: 3,
      })
      .setOrigin(0, 0.5);
    this.skullTooltip.add([this.skullTooltipBg, this.skullTooltipText]);
  }

  private showSkullTooltip(sx: number, sy: number): void {
    const st = this.battle.state;
    const nextWaveDef = getMapWaves(st.mapId)[st.currentWave];
    if (!nextWaveDef) return;
    const bonusNote =
      st.currentWave > 0 && st.waveCountdown !== null
        ? `\nEarly Call: +${Math.max(5, Math.round(st.waveCountdown * 1.5))}g & -${Math.round(st.waveCountdown)}s spell CD`
        : '\nClick skull (or Space) to start Wave 1!';
    const content = `Wave ${nextWaveDef.index}: ${nextWaveDef.title}\n${nextWaveDef.preview}${bonusNote}`;
    this.skullTooltipText.setText(content);
    const bounds = this.skullTooltipText.getBounds();
    const w = bounds.width + 20;
    const h = bounds.height + 14;
    this.skullTooltip.setPosition(sx + 34, Math.max(96, sy - 20));
    this.skullTooltipBg.clear();
    this.skullTooltipBg.fillStyle(0x171a1f, 0.95);
    this.skullTooltipBg.fillRoundedRect(-10, -h / 2, w, h, 8);
    this.skullTooltipBg.lineStyle(1.8, 0xe0584e, 0.95);
    this.skullTooltipBg.strokeRoundedRect(-10, -h / 2, w, h, 8);
    this.skullTooltip.setVisible(true);
  }

  private renderSkull(state: GameState): void {
    const show = state.status === 'playing' && state.canCallNextWave && state.currentWave < state.totalWaves;
    for (const c of this.skullContainers) c.setVisible(show);
    if (!show) {
      this.skullTooltip.setVisible(false);
      return;
    }

    const baseScale = this.skullContainers.length >= 4 ? 0.84 : 1;
    const pulse = baseScale * (1 + Math.sin(this.time.now / 220) * 0.08);
    for (const container of this.skullContainers) {
      container.setScale(pulse);
    }

    const cdTenths = state.waveCountdown !== null ? Math.ceil(state.waveCountdown * 10) : -1;
    const skullKey = `${state.currentWave}:${cdTenths}:${this.skullContainers.length}`;
    if (skullKey === this.lastSkullRenderKey) return;
    this.lastSkullRenderKey = skullKey;

    this.skullContainers.forEach((_container, idx) => {
      const g = this.skullGraphicsList[idx];
      const lbl = this.skullLabels[idx];
      g.clear();

      g.fillStyle(0x7a161b, 0.95);
      g.fillCircle(0, 0, 23);
      g.fillStyle(0xc92a2a, 1);
      g.fillCircle(0, 0, 19);

      if (state.waveCountdown !== null) {
        const ratio = Math.max(0, Math.min(1, state.waveCountdown / state.waveCountdownMax));
        g.lineStyle(4, 0x3b1012, 1);
        g.strokeCircle(0, 0, 23);
        g.lineStyle(4, 0xffd452, 1);
        g.beginPath();
        g.arc(0, 0, 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        g.strokePath();
        lbl.setText(`W${state.currentWave + 1} • ${Math.ceil(state.waveCountdown)}s`);
      } else {
        g.lineStyle(3, 0xffd452, 1);
        g.strokeCircle(0, 0, 23);
        lbl.setText(idx === 0 ? 'CALL WAVE 1' : `LANE ${idx + 1}`);
      }

      g.fillStyle(0xf5efe0, 1);
      g.fillCircle(0, -3, 9.5);
      g.fillRoundedRect(-6, 3, 12, 6, 2);
      g.fillStyle(0x241010, 1);
      g.fillCircle(-3.6, -3.5, 2.5);
      g.fillCircle(3.6, -3.5, 2.5);
      g.fillTriangle(0, -0.5, -1.6, 2.5, 1.6, 2.5);
      g.lineStyle(1.3, 0x241010, 1);
      g.beginPath();
      g.moveTo(-2.5, 5);
      g.lineTo(-2.5, 9);
      g.moveTo(0, 5);
      g.lineTo(0, 9);
      g.moveTo(2.5, 5);
      g.lineTo(2.5, 9);
      g.strokePath();
    });
  }

  private createRadialMenuLayer(): void {
    this.radialContainer = this.add.container(0, 0).setDepth(110);
    this.radialTooltip = this.add.container(0, 0).setDepth(118).setVisible(false);
    this.radialTooltipBg = this.add.graphics();
    this.radialTooltipText = this.add
      .text(0, 0, '', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f5efe0',
        align: 'center',
      })
      .setOrigin(0.5);
    this.radialTooltip.add([this.radialTooltipBg, this.radialTooltipText]);
  }

  private showRadialTooltip(x: number, y: number, text: string): void {
    this.radialTooltipText.setText(text);
    const b = this.radialTooltipText.getBounds();
    const w = b.width + 22;
    const h = b.height + 12;
    const clampedX = Math.max(w / 2 + 12, Math.min(GAME_WIDTH - w / 2 - 12, x));
    const clampedY = y < 120 ? y + 125 : y;
    this.radialTooltip.setPosition(clampedX, clampedY);
    this.radialTooltipBg.clear();
    this.radialTooltipBg.fillStyle(0x161a1f, 0.95);
    this.radialTooltipBg.fillRoundedRect(-w / 2, -h / 2, w, h, 8);
    this.radialTooltipBg.lineStyle(1.5, 0xd9ae4c, 0.95);
    this.radialTooltipBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 8);
    this.radialTooltip.setVisible(true);
  }

  private rebuildRadialMenu(): void {
    this.radialContainer.removeAll(true);
    this.radialTooltip.setVisible(false);

    const mode = this.battle.interactionMode;
    const st = this.battle.state;

    if (mode.kind === 'plot_menu') {
      const plot = getMapDef(st.mapId).plots.find((p) => p.id === mode.plotId);
      if (!plot) return;
      this.buildEmptyPlotRing(plot.x, plot.y, plot.id, st.gold);
    } else if (mode.kind === 'tower_menu') {
      const tower = st.towers.find((t) => t.id === mode.towerId);
      if (!tower) return;
      this.buildTowerManageRing(tower, st.gold);
    }
  }

  private buildEmptyPlotRing(plotX: number, plotY: number, plotId: string, gold: number): void {
    const worldScale = getMapWorldScale(this.battle.state.mapId);
    const cx = Math.max(110, Math.min(GAME_WIDTH - 110, plotX * worldScale));
    const cy = Math.max(152, Math.min(GAME_HEIGHT - 122, plotY * worldScale));
    const ringRadius = 78;
    const g = this.add.graphics();
    g.lineStyle(4, 0xdcb45c, 0.78);
    g.strokeCircle(cx, cy, ringRadius);
    g.lineStyle(1.5, 0x262119, 0.85);
    g.strokeCircle(cx, cy, ringRadius + 3);
    this.radialContainer.add(g);

    // 6-tower regular hexagon layout (Archer, Barracks, Ice, Mage, Artillery, Hydra)
    const count = TOWER_ORDER.length;
    const offsets: { type: TowerType; angle: number }[] = TOWER_ORDER.map((type, idx) => ({
      type,
      angle: -Math.PI / 2 + (idx * Math.PI * 2) / count,
    }));

    for (const item of offsets) {
      const def = TOWER_DEFS[item.type];
      const cost = def.levels[0].cost;
      const affordable = gold >= cost;
      const bx = cx + Math.cos(item.angle) * ringRadius;
      const by = cy + Math.sin(item.angle) * ringRadius;

      const btnG = this.add.graphics();
      const drawBtn = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(0x121518, 0.78);
        btnG.fillCircle(bx, by + 2, 29);
        btnG.fillStyle(hover && affordable ? 0x3b4452 : affordable ? 0x242b33 : 0x1e2024, 1);
        btnG.fillCircle(bx, by, 28);
        btnG.lineStyle(hover ? 3 : 2, affordable ? (hover ? 0xffe478 : def.accentColor) : 0x5c4444, 1);
        btnG.strokeCircle(bx, by, 28);

        // Cost pill at bottom of circle
        btnG.fillStyle(affordable ? 0x2d2412 : 0x3a1c1c, 0.96);
        btnG.fillRoundedRect(bx - 21, by + 15, 42, 16, 6);
        btnG.lineStyle(1, affordable ? 0xe5b94c : 0xa34343, 1);
        btnG.strokeRoundedRect(bx - 21, by + 15, 42, 16, 6);
      };
      drawBtn(false);

      const iconImg = addGameSprite(this, bx, by - 4, `tower-${item.type}-1`)
        .setScale(0.27)
        .setAlpha(affordable ? 1 : 0.45);

      const costTxt = this.add
        .text(bx, by + 23, `${cost}g`, {
          fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          fontStyle: 'bold',
          color: affordable ? '#ffd84d' : '#ff7b7b',
        })
        .setOrigin(0.5);

      const nameTxt = this.add
        .text(bx, by - 36, def.shortName, {
          fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#f5efe0',
          stroke: '#141414',
          strokeThickness: 3,
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, 60, 60).setInteractive({ useHandCursor: affordable });
      zone.on('pointerover', () => {
        drawBtn(true);
        iconImg.setScale(0.3);
        this.battle.setPreviewRange(plotX, plotY, def.levels[0].range, def.accentColor);
        this.showRadialTooltip(cx, cy - 114, `${def.name} (${cost}g): ${def.description}`);
      });
      zone.on('pointerout', () => {
        drawBtn(false);
        iconImg.setScale(0.27);
        this.battle.clearPreviewRange();
        this.radialTooltip.setVisible(false);
      });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        if (affordable) {
          this.battle.actionBuildTower(plotId, item.type);
        }
      });

      this.radialContainer.add([btnG, iconImg, costTxt, nameTxt, zone]);
    }
  }

  private getTowerDisplayName(tower: TowerEntity): string {
    const def = TOWER_DEFS[tower.type];
    if (tower.specialization) {
      const spec = TOWER_SPECIALIZATIONS[tower.specialization];
      if (tower.level >= 5) return `${spec.lv5Name} Lv.${tower.level}`;
      if (tower.level === 4) return `${spec.lv4Name} Lv.4`;
      return `${spec.name} Lv.3`;
    }
    if (tower.level >= 5 && def.lv5Name) return `${def.lv5Name} Lv.${tower.level}`;
    if (tower.level === 4 && def.lv4Name) return `${def.lv4Name} Lv.4`;
    return `${def.name} Lv.${tower.level}`;
  }

  private getTowerTexKey(tower: TowerEntity): string {
    const maxSpriteTier = tower.type === 'barracks' ? 5 : 4;
    const spriteTier = Math.min(maxSpriteTier, tower.level);
    if ((tower.type === 'archer' || tower.type === 'hydra') && tower.level >= 3 && tower.specialization) {
      return `tower-${tower.type}-4-${tower.specialization}`;
    }
    if (tower.type === 'artillery' && tower.specialization === 'tank_cannon') {
      return 'tower-artillery-4';
    }
    return `tower-${tower.type}-${spriteTier}`;
  }

  private buildTowerManageRing(tower: TowerEntity, gold: number): void {
    const worldScale = getMapWorldScale(this.battle.state.mapId);
    const cx = Math.max(104, Math.min(GAME_WIDTH - 104, tower.x * worldScale));
    const cy = Math.max(146, Math.min(GAME_HEIGHT - 118, tower.y * worldScale));
    const ringRadius = 64;
    const def = TOWER_DEFS[tower.type];
    const upgradeCost = getUpgradeCost(tower);
    const sellRefund = getSellRefund(tower);
    const canSpec = canSpecializeTower(tower);
    const accent =
      tower.level >= 3 && tower.specialization
        ? TOWER_SPECIALIZATIONS[tower.specialization].accentColor
        : def.accentColor;

    const g = this.add.graphics();
    g.lineStyle(3.5, accent, 0.8);
    g.strokeCircle(cx, cy, ringRadius);
    this.radialContainer.add(g);

    const displayName = this.getTowerDisplayName(tower);

    // Header badge
    const header = this.add
      .text(cx, cy - (canSpec ? 114 : 104), displayName, {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe478',
        backgroundColor: 'rgba(20,24,28,0.9)',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5);
    this.radialContainer.add(header);

    // 1. UPGRADE or LV.3 BRANCHING SPECIALIZATION buttons (top)
    if (canSpec) {
      const specAngles = [(-3 * Math.PI) / 4, -Math.PI / 4];
      const specList: TowerSpecialization[] =
        tower.type === 'hydra'
          ? HYDRA_SPEC_ORDER
          : tower.type === 'artillery'
            ? ARTILLERY_SPEC_ORDER
            : ARCHER_SPEC_ORDER;
      specList.forEach((specId, idx) => {
        const specDef = TOWER_SPECIALIZATIONS[specId];
        const cost = specDef.lv3Stats.cost;
        const affordable = gold >= cost;
        const angle = specAngles[idx];
        const bx = cx + Math.cos(angle) * (ringRadius + 8);
        const by = cy + Math.sin(angle) * (ringRadius + 8);

        const btnG = this.add.graphics();
        const drawBtn = (hover: boolean) => {
          btnG.clear();
          btnG.fillStyle(0x121518, 0.8);
          btnG.fillCircle(bx, by + 2, 29);
          btnG.fillStyle(hover && affordable ? 0x3b4452 : affordable ? 0x242b33 : 0x1e2024, 1);
          btnG.fillCircle(bx, by, 28);
          btnG.lineStyle(hover ? 3 : 2.2, affordable ? (hover ? 0xffe478 : specDef.accentColor) : 0x5c4444, 1);
          btnG.strokeCircle(bx, by, 28);

          btnG.fillStyle(affordable ? 0x2d2412 : 0x3a1c1c, 0.96);
          btnG.fillRoundedRect(bx - 22, by + 15, 44, 16, 6);
          btnG.lineStyle(1, affordable ? 0xe5b94c : 0xa34343, 1);
          btnG.strokeRoundedRect(bx - 22, by + 15, 44, 16, 6);
        };
        drawBtn(false);

        const iconKey =
          tower.type === 'artillery'
            ? specId === 'tank_cannon'
              ? 'tower-artillery-4'
              : 'tower-artillery-3'
            : `tower-${tower.type}-4-${specId}`;
        const iconImg = addGameSprite(this, bx, by - 4, iconKey)
          .setScale(0.27)
          .setAlpha(affordable ? 1 : 0.45);

        const costTxt = this.add
          .text(bx, by + 23, `${cost}g`, {
            fontFamily: FONT_UI,
            resolution: TEXT_RESOLUTION,
            fontSize: '11px',
            fontStyle: 'bold',
            color: affordable ? '#ffd84d' : '#ff7b7b',
          })
          .setOrigin(0.5);

        const nameTxt = this.add
          .text(bx, by - 36, specDef.shortName, {
            fontFamily: FONT_UI,
            resolution: TEXT_RESOLUTION,
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#f5efe0',
            stroke: '#141414',
            strokeThickness: 3,
          })
          .setOrigin(0.5);

        const zone = this.add.zone(bx, by, 60, 60).setInteractive({ useHandCursor: affordable });
        zone.on('pointerover', () => {
          drawBtn(true);
          iconImg.setScale(0.3);
          this.battle.setPreviewRange(tower.x, tower.y, specDef.lv3Stats.range, specDef.accentColor);
          this.showRadialTooltip(cx, cy + 108, `Lv.3 ${specDef.name} (${cost}g): ${specDef.description}`);
        });
        zone.on('pointerout', () => {
          drawBtn(false);
          iconImg.setScale(0.27);
          this.battle.clearPreviewRange();
          this.radialTooltip.setVisible(false);
        });
        zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
          ev.stopPropagation();
          this.battle.consumeUiClick();
          if (affordable) {
            this.battle.actionSpecializeTower(tower.id, specId);
          }
        });

        this.radialContainer.add([btnG, iconImg, costTxt, nameTxt, zone]);
      });
    } else {
      const bx = cx;
      const by = cy - ringRadius;
      const isMax = upgradeCost === null;
      const affordable = !isMax && gold >= upgradeCost;
      const btnG = this.add.graphics();
      const drawBtn = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(hover && affordable ? 0x2c4a34 : isMax ? 0x3b331d : 0x242b33, 1);
        btnG.fillCircle(bx, by, 25);
        btnG.lineStyle(hover ? 3 : 2, isMax ? 0xffd24c : affordable ? 0x6ce37c : 0x6b4545, 1);
        btnG.strokeCircle(bx, by, 25);
        if (isMax) {
          btnG.fillStyle(0xffd24c, 1);
          btnG.fillCircle(bx, by - 4, 7);
        } else {
          // Upward chevron arrow
          btnG.lineStyle(3, affordable ? 0x7ef28d : 0x8a7c7c, 1);
          btnG.beginPath();
          btnG.moveTo(bx - 8, by + 1);
          btnG.lineTo(bx, by - 9);
          btnG.lineTo(bx + 8, by + 1);
          btnG.moveTo(bx, by - 8);
          btnG.lineTo(bx, by + 8);
          btnG.strokePath();
        }
      };
      drawBtn(false);

      const label = this.add
        .text(bx, by + 20, isMax ? 'MAX' : `${upgradeCost}g`, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          fontStyle: 'bold',
          color: isMax ? '#ffd84d' : affordable ? '#8cf59a' : '#ff7b7b',
          backgroundColor: 'rgba(18,22,26,0.95)',
          padding: { x: 5, y: 1 },
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, 54, 54).setInteractive({ useHandCursor: affordable });
      zone.on('pointerover', () => {
        drawBtn(true);
        if (!isMax) {
          const nextLevel = tower.level + 1;
          const nextStats = getNextTowerStats(tower);
          if (!nextStats) return;
          this.battle.setPreviewRange(tower.x, tower.y, nextStats.range, 0x7ef28d);
          const critPct = Math.round((nextStats.critChance ?? 0.1) * 100);
          const spdStr = `${nextStats.fireRate.toFixed(2)}/s`;
          const ultNote = nextStats.ultimateName
            ? ` Unlocks 10s Ultimate: ${nextStats.ultimateName} — ${nextStats.ultimateDescription}`
            : '';
          let statDesc = `DMG ${nextStats.damage.toLocaleString()}, Speed ${spdStr}, Crit ${critPct}%, Range ${nextStats.range}`;
          if (tower.type === 'barracks') {
            const sSpd = (nextStats.soldierAttackRate ?? 1.25).toFixed(2);
            const spellNote = nextStats.spellName
              ? `, ${nextStats.spellName} (${nextStats.spellCooldown}s)`
              : '';
            statDesc = `${nextStats.soldierCount ?? Math.min(10, nextLevel * 2)} Soldiers, ${(nextStats.soldierHp ?? 8500).toLocaleString()} HP, ${(nextStats.soldierDamage ?? 380).toLocaleString()} DMG, Speed ${sSpd}/s${spellNote}`;
          } else if (tower.type === 'archer') {
            const extraShot =
              (nextStats.multiTargetCount ?? 1) > 1 ? `${nextStats.multiTargetCount}-arrow volley, ` : '';
            const kbCd = nextStats.knockbackCooldown ?? nextStats.spellCooldown ?? 5;
            statDesc = `${extraShot}DMG ${nextStats.damage.toLocaleString()}, Speed ${spdStr}, Crit ${critPct}%, Range ${nextStats.range}, Windblast (${kbCd}s)`;
          } else if (tower.type === 'ice') {
            const bounces = nextStats.bounceCount ?? 0;
            const boltNote =
              bounces > 0
                ? `Frost Bolt ${(nextStats.icicleDamage ?? 0).toLocaleString()} bounces up to ${bounces + 1} enemies, `
                : `Frost Bolt ${(nextStats.icicleDamage ?? 0).toLocaleString()}, `;
            const frz = (nextStats.freezeDuration ?? 1.5).toFixed(1);
            statDesc = `${boltNote}Frost Nova ${nextStats.damage.toLocaleString()} (${nextStats.spellCooldown ?? 5}s, ${frz}s freeze)`;
          } else if (tower.type === 'mage') {
            const chains = nextStats.chainCount ?? 1;
            const chainStr = chains > 1 ? `chains ${chains} enemies` : 'single target';
            const spellNote = nextStats.spellName ? `, ${nextStats.spellName} (${nextStats.spellCooldown}s)` : '';
            statDesc = `DMG ${nextStats.damage.toLocaleString()}, Speed ${spdStr}, ${chainStr}${spellNote}`;
          } else if (tower.type === 'artillery') {
            const burstStr = (nextStats.burstCount ?? 1) > 1 ? `${nextStats.burstCount}-shot rapid fire, ` : '';
            const bounceStr = (nextStats.bounceCount ?? 0) > 0 ? `, bounces ${nextStats.bounceCount}x + burn` : '';
            statDesc = `${burstStr}DMG ${nextStats.damage.toLocaleString()}, Splash ${nextStats.splashRadius ?? 72}, Speed ${spdStr}, Range ${nextStats.range}${bounceStr}`;
          } else if (tower.type === 'hydra') {
            const burnDur = nextStats.burnDuration ?? 3;
            const spellNote = nextStats.spellName ? `, ${nextStats.spellName} (${nextStats.spellCooldown}s)` : '';
            statDesc =
              nextStats.independentHeads && nextStats.independentHeads > 1
                ? `${nextStats.independentHeads}x Fireballs ${nextStats.damage.toLocaleString()}, Burn ${(nextStats.burnDps ?? 0).toLocaleString()}/s (${burnDur}s)${spellNote}`
                : `Fireblast ${nextStats.damage.toLocaleString()}, Splash ${nextStats.splashRadius ?? 62}, Burn ${(nextStats.burnDps ?? 0).toLocaleString()}/s (${burnDur}s)${spellNote}`;
          }
          const spec = tower.specialization ? TOWER_SPECIALIZATIONS[tower.specialization] : null;
          let upgradeTitle = `Upgrade to Lv.${nextLevel} (${upgradeCost}g)`;
          if (nextLevel >= 6) {
            upgradeTitle = `⚡ OVERCHARGE Lv.${nextLevel} (${upgradeCost}g)`;
          } else if (nextLevel === 5) {
            upgradeTitle = `ULTIMATE Lv.5: ${spec ? spec.lv5Name : def.lv5Name ?? def.name} (${upgradeCost}g)`;
          } else if (nextLevel === 4) {
            upgradeTitle = `Upgrade to ${spec ? spec.lv4Name : def.lv4Name ?? def.name} Lv.4 (${upgradeCost}g)`;
          }
          const finalNote = nextLevel >= 6 ? '' : ultNote;
          this.showRadialTooltip(cx, cy + 104, `${upgradeTitle}: ${statDesc}.${finalNote}`);
        }
      });
      zone.on('pointerout', () => {
        drawBtn(false);
        this.battle.clearPreviewRange();
        this.radialTooltip.setVisible(false);
      });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        if (affordable) {
          this.battle.actionUpgradeTower(tower.id);
        }
      });
      this.radialContainer.add([btnG, label, zone]);
    }

    // 2. SELL button (bottom)
    {
      const bx = cx;
      const by = cy + ringRadius;
      const btnG = this.add.graphics();
      const drawBtn = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(hover ? 0x522a2a : 0x2e2124, 1);
        btnG.fillCircle(bx, by, 23);
        btnG.lineStyle(hover ? 3 : 2, 0xe8685a, 1);
        btnG.strokeCircle(bx, by, 23);
        // Coin icon
        btnG.fillStyle(0xffd24c, 1);
        btnG.fillCircle(bx, by - 2, 8);
        btnG.lineStyle(1.5, 0x996d1c, 1);
        btnG.strokeCircle(bx, by - 2, 5.5);
      };
      drawBtn(false);

      const label = this.add
        .text(bx, by + 20, `Sell +${sellRefund}g`, {
          fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffd84d',
          backgroundColor: 'rgba(28,18,18,0.95)',
          padding: { x: 5, y: 1 },
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, 54, 54).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        drawBtn(true);
        this.showRadialTooltip(cx, cy + 104, `Sell ${def.name} for ${sellRefund}g (70% refund)`);
      });
      zone.on('pointerout', () => {
        drawBtn(false);
        this.radialTooltip.setVisible(false);
      });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.radialTooltip.setVisible(false);
        this.openSellConfirmModal(tower);
      });
      this.radialContainer.add([btnG, label, zone]);
    }

    // 3. RALLY FLAG button (Barracks) OR TARGETING MODE toggle button (all attack towers)
    if (tower.type === 'barracks') {
      const bx = cx + ringRadius;
      const by = cy;
      const btnG = this.add.graphics();
      const drawBtn = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(hover ? 0x26446e : 0x1c2b42, 1);
        btnG.fillCircle(bx, by, 23);
        btnG.lineStyle(hover ? 3 : 2, 0x60a5fa, 1);
        btnG.strokeCircle(bx, by, 23);
        // Rally Flag icon
        btnG.lineStyle(2.2, 0xf5efe0, 1);
        btnG.beginPath();
        btnG.moveTo(bx - 5, by + 9);
        btnG.lineTo(bx - 5, by - 10);
        btnG.strokePath();
        btnG.fillStyle(0x60a5fa, 1);
        btnG.fillTriangle(bx - 4, by - 10, bx + 10, by - 5, bx - 4, by + 1);
      };
      drawBtn(false);

      const label = this.add
        .text(bx, by + 20, 'Rally', {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#93c5fd',
          backgroundColor: 'rgba(18,24,32,0.95)',
          padding: { x: 5, y: 1 },
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, 52, 52).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        drawBtn(true);
        this.showRadialTooltip(cx, cy + 104, 'Move Rally Flag: reposition Barracks soldiers along the road');
      });
      zone.on('pointerout', () => {
        drawBtn(false);
        this.radialTooltip.setVisible(false);
      });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.radialTooltip.setVisible(false);
        this.battle.beginBarracksRally(tower.id);
      });
      this.radialContainer.add([btnG, label, zone]);
    } else {
      const bx = cx + ringRadius;
      const by = cy;
      const modeNames: Record<TowerEntity['targeting'], string> = {
        first: 'First',
        strongest: 'Strong',
        weakest: 'Weak',
        last: 'Last',
        closest: 'Close',
      };
      const btnG = this.add.graphics();
      const drawBtn = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(hover ? 0x2f435a : 0x202a36, 1);
        btnG.fillCircle(bx, by, 23);
        btnG.lineStyle(hover ? 3 : 2, 0x7dd3fc, 1);
        btnG.strokeCircle(bx, by, 23);
        // Crosshair icon
        btnG.lineStyle(2, 0xe0f2fe, 1);
        btnG.strokeCircle(bx, by - 2, 7);
        btnG.beginPath();
        btnG.moveTo(bx - 10, by - 2);
        btnG.lineTo(bx + 10, by - 2);
        btnG.moveTo(bx, by - 12);
        btnG.lineTo(bx, by + 8);
        btnG.strokePath();
      };
      drawBtn(false);

      const label = this.add
        .text(bx, by + 20, modeNames[tower.targeting], {
          fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#bae6fd',
          backgroundColor: 'rgba(18,24,32,0.95)',
          padding: { x: 5, y: 1 },
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, 52, 52).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        drawBtn(true);
        this.showRadialTooltip(
          cx,
          cy + 104,
          `Targeting: ${tower.targeting.toUpperCase()} (Click to cycle First, Strongest, Weakest, Last, Closest)`,
        );
      });
      zone.on('pointerout', () => {
        drawBtn(false);
        this.radialTooltip.setVisible(false);
      });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.battle.actionCycleTargeting(tower.id);
      });
      this.radialContainer.add([btnG, label, zone]);
    }
  }

  private openSellConfirmModal(tower: TowerEntity): void {
    this.sellConfirmOverlay.removeAll(true);
    const refund = getSellRefund(tower);
    const towerLabel = this.getTowerDisplayName(tower);
    const texKey = this.getTowerTexKey(tower);

    const bg = this.add.graphics();
    bg.fillStyle(0x090c10, 0.72);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const cardW = 420;
    const cardH = 248;
    bg.fillStyle(0x1b2029, 0.98);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
    bg.lineStyle(3, 0xe8685a, 0.95);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);

    // Clicking outside the card safely cancels selling
    const backdropZone = this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT).setInteractive();
    backdropZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.sellConfirmOverlay.setVisible(false);
    });

    const cardBlocker = this.add.zone(0, 0, cardW, cardH).setInteractive();
    cardBlocker.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
    });

    const title = this.add
      .text(0, -88, 'CONFIRM SELL TOWER?', {
        fontFamily: FONT_DISPLAY,
        fontSize: '20px',
        fontStyle: '800',
        color: '#ff9085',
        stroke: '#140c0c',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const preview = addGameSprite(this, -122, -6, texKey).setScale(0.46);

    const details = this.add
      .text(32, -16, `${towerLabel}\nRefund: +${refund}g (70%)`, {
        fontFamily: FONT_UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#f5efe0',
        align: 'center',
        lineSpacing: 8,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const warn = this.add
      .text(32, 26, 'This tower will be dismantled permanently.', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#b8c4d0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const btnY = 82;
    const cancelG = this.add.graphics();
    const drawCancel = (hover: boolean) => {
      cancelG.clear();
      cancelG.fillStyle(hover ? 0x3b4656 : 0x2c3440, 1);
      cancelG.fillRoundedRect(-176, btnY - 21, 162, 42, 10);
      cancelG.lineStyle(2, hover ? 0xbae6fd : 0x6b7888, 1);
      cancelG.strokeRoundedRect(-176, btnY - 21, 162, 42, 10);
    };
    drawCancel(false);

    const cancelTxt = this.add
      .text(-95, btnY, 'Cancel', {
        fontFamily: FONT_UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#eef2f6',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const cancelZone = this.add.zone(-95, btnY, 162, 42).setInteractive({ useHandCursor: true });
    cancelZone.on('pointerover', () => drawCancel(true));
    cancelZone.on('pointerout', () => drawCancel(false));
    cancelZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.sellConfirmOverlay.setVisible(false);
    });

    const confirmG = this.add.graphics();
    const drawConfirm = (hover: boolean) => {
      confirmG.clear();
      confirmG.fillStyle(hover ? 0xc9302c : 0x9e2420, 1);
      confirmG.fillRoundedRect(14, btnY - 21, 162, 42, 10);
      confirmG.lineStyle(2, hover ? 0xffd24c : 0xff8a80, 1);
      confirmG.strokeRoundedRect(14, btnY - 21, 162, 42, 10);
    };
    drawConfirm(false);

    const confirmTxt = this.add
      .text(95, btnY, `Sell +${refund}g`, {
        fontFamily: FONT_DISPLAY,
        fontSize: '15px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#2b0b0a',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const confirmZone = this.add.zone(95, btnY, 162, 42).setInteractive({ useHandCursor: true });
    confirmZone.on('pointerover', () => drawConfirm(true));
    confirmZone.on('pointerout', () => drawConfirm(false));
    confirmZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.sellConfirmOverlay.setVisible(false);
      this.battle.actionSellTower(tower.id);
    });

    this.sellConfirmOverlay.add([
      backdropZone,
      bg,
      cardBlocker,
      title,
      preview,
      details,
      warn,
      cancelG,
      cancelTxt,
      cancelZone,
      confirmG,
      confirmTxt,
      confirmZone,
    ]);
    this.sellConfirmOverlay.setVisible(true);
  }

  private createPausedOverlay(): void {
    this.pausedOverlay = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(125).setVisible(false);
    const bg = this.add.graphics();
    bg.fillStyle(0x0f1216, 0.55);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2 + 54, GAME_WIDTH, GAME_HEIGHT - 54);
    bg.fillStyle(0x1a1f26, 0.96);
    bg.fillRoundedRect(-150, -56, 300, 112, 14);
    bg.lineStyle(2.5, 0xd9ae4c, 1);
    bg.strokeRoundedRect(-150, -56, 300, 112, 14);

    const title = this.add
      .text(0, -14, 'PAUSED', {
        fontFamily: FONT_DISPLAY,
        fontSize: '30px',
        fontStyle: '800',
        color: '#ffe478',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const sub = this.add
      .text(0, 24, 'Press P or click Resume to continue', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '14px',
        color: '#d2dbe3',
      })
      .setOrigin(0.5);

    this.pausedOverlay.add([bg, title, sub]);
  }

  private openSettingsModal(): void {
    this.settingsOverlay.removeAll(true);
    const saved = loadProgress();
    const curMode = this.battle.getDamageBubbleMode();
    const vols = soundEngine.getVolumes();
    const curMuted = soundEngine.isMuted();

    const blocker = this.add
      .zone(0, 0, GAME_WIDTH, GAME_HEIGHT)
      .setInteractive()
      .on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.settingsOverlay.setVisible(false);
      });

    const panelW = 640;
    const panelH = 540;
    const bg = this.add.graphics();
    bg.fillStyle(0x090b10, 0.72);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);
    bg.fillStyle(0x161b23, 0.98);
    bg.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    bg.lineStyle(2.5, 0xd9ae4c, 1);
    bg.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);

    const panelHit = this.add
      .zone(0, 0, panelW, panelH)
      .setInteractive()
      .on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
      });

    const title = this.add
      .text(0, -236, '⚙ SETTINGS', {
        fontFamily: FONT_DISPLAY,
        resolution: TEXT_RESOLUTION,
        fontSize: '25px',
        fontStyle: '800',
        color: '#ffe478',
      })
      .setOrigin(0.5);

    this.settingsOverlay.add([blocker, bg, panelHit, title]);

    const leftX = -286;

    // 1. Damage Bubble Mode
    const dmgLabel = this.add
      .text(leftX, -190, 'Damage Numbers', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f5efe0',
      })
      .setOrigin(0, 0.5);

    const modeDescMap: Record<DamageBubbleMode, string> = {
      graphical: 'Bold MapleStory-style numbers (Hero stacks 8x, towers cap 3x).',
      minimal: 'Compact unobtrusive digits so towers & units stay crystal clear.',
      disable: 'Hide floating damage numbers for maximum clarity.',
    };
    const dmgDesc = this.add
      .text(leftX, -128, modeDescMap[curMode], {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '11.5px',
        color: '#9fb0c2',
        wordWrap: { width: 572 },
      })
      .setOrigin(0, 0.5);
    this.settingsOverlay.add([dmgLabel, dmgDesc]);

    const modes: { id: DamageBubbleMode; label: string }[] = [
      { id: 'graphical', label: 'Graphical' },
      { id: 'minimal', label: 'Minimal' },
      { id: 'disable', label: 'Disable' },
    ];
    modes.forEach((m, idx) => {
      const bx = -194 + idx * 194;
      const by = -158;
      const w = 180;
      const h = 32;
      const active = curMode === m.id;
      const bG = this.add.graphics();
      const drawB = (hover: boolean) => {
        bG.clear();
        bG.fillStyle(active ? 0x2d4a3a : hover ? 0x2e3744 : 0x202630, 1);
        bG.fillRoundedRect(bx - w / 2, by - h / 2, w, h, 8);
        bG.lineStyle(active ? 2.2 : 1.4, active ? 0x6ee7b7 : hover ? 0xf2cb6c : 0x566270, 1);
        bG.strokeRoundedRect(bx - w / 2, by - h / 2, w, h, 8);
      };
      drawB(false);
      const bTxt = this.add
        .text(bx, by, active ? `✓ ${m.label}` : m.label, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '13px',
          fontStyle: 'bold',
          color: active ? '#a7f3d0' : '#e2e8f0',
        })
        .setOrigin(0.5);
      const bZone = this.add.zone(bx, by, w, h).setInteractive({ useHandCursor: true });
      bZone.on('pointerover', () => drawB(true));
      bZone.on('pointerout', () => drawB(false));
      bZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.battle.setDamageBubbleMode(m.id);
        this.openSettingsModal();
      });
      this.settingsOverlay.add([bG, bTxt, bZone]);
    });

    // Helper for crisp horizontal stepper/slider rows
    const addSliderRow = (
      rowY: number,
      label: string,
      value01: number,
      accentHex: number,
      onChange: (next: number) => void,
    ) => {
      const lbl = this.add
        .text(leftX, rowY, label, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: '#f5efe0',
        })
        .setOrigin(0, 0.5);

      const steps = [0, 0.25, 0.5, 0.75, 1.0];
      const trackX = -82;
      const stepW = 60;
      const stepGap = 8;

      const pctTxt = this.add
        .text(286, rowY, `${Math.round(value01 * 100)}%`, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: '#ffe478',
        })
        .setOrigin(1, 0.5);

      this.settingsOverlay.add([lbl, pctTxt]);

      steps.forEach((stepVal, sIdx) => {
        const sx = trackX + sIdx * (stepW + stepGap) + stepW / 2;
        const selected = Math.abs(value01 - stepVal) < 0.08;
        const filled = stepVal > 0 && value01 >= stepVal - 0.05;
        const sG = this.add.graphics();
        const drawStep = (hover: boolean) => {
          sG.clear();
          sG.fillStyle(selected ? accentHex : filled ? 0x2d3c4e : hover ? 0x2f3846 : 0x1e242e, selected ? 0.95 : 1);
          sG.fillRoundedRect(sx - stepW / 2, rowY - 13, stepW, 26, 6);
          sG.lineStyle(selected ? 2 : 1.2, selected ? 0xffffff : hover ? 0xf2cb6c : 0x4b5563, 1);
          sG.strokeRoundedRect(sx - stepW / 2, rowY - 13, stepW, 26, 6);
        };
        drawStep(false);
        const sTxt = this.add
          .text(sx, rowY, `${Math.round(stepVal * 100)}%`, {
            fontFamily: FONT_UI,
            resolution: TEXT_RESOLUTION,
            fontSize: '11px',
            fontStyle: 'bold',
            color: selected ? '#0f172a' : '#dbe5f0',
          })
          .setOrigin(0.5);
        const sZone = this.add.zone(sx, rowY, stepW, 26).setInteractive({ useHandCursor: true });
        sZone.on('pointerover', () => drawStep(true));
        sZone.on('pointerout', () => drawStep(false));
        sZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
          ev.stopPropagation();
          this.battle.consumeUiClick();
          onChange(stepVal);
          this.openSettingsModal();
        });
        this.settingsOverlay.add([sG, sTxt, sZone]);
      });
    };

    // 2. Audio Mixer Bus Sliders (Master, Music, SFX)
    addSliderRow(-84, 'Master Volume', curMuted ? 0 : vols.master, 0xf2cb6c, (v) => {
      soundEngine.unlock();
      if (v <= 0) {
        soundEngine.setMuted(true);
      } else {
        soundEngine.setMasterVolume(v);
        soundEngine.playCoinChime();
      }
      this.battle.events.emit('mute-changed', soundEngine.isMuted());
    });
    addSliderRow(-44, 'Music Volume', vols.music, 0x38bdf8, (v) => {
      soundEngine.unlock();
      soundEngine.setMusicVolume(v);
    });
    addSliderRow(-4, 'SFX Volume', vols.sfx, 0x4ade80, (v) => {
      soundEngine.unlock();
      soundEngine.setSfxVolume(v);
      if (v > 0) soundEngine.playCoinChime();
    });

    // 3. Screen Shake & Game Feel
    addSliderRow(40, 'Screen Shake', saved.shakeStrength, 0xff9f43, (v) => {
      this.battle.applyUserSettings({ shakeStrength: v });
    });

    // 4. Graphics Quality (High / Balanced / Low)
    const qualLabel = this.add
      .text(leftX, 86, 'Graphics Quality', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '13.5px',
        fontStyle: 'bold',
        color: '#f5efe0',
      })
      .setOrigin(0, 0.5);
    this.settingsOverlay.add(qualLabel);

    const qualities: { id: GraphicsQuality; label: string }[] = [
      { id: 'high', label: 'High' },
      { id: 'balanced', label: 'Balanced' },
      { id: 'low', label: 'Performance' },
    ];
    qualities.forEach((q, idx) => {
      const qx = -24 + idx * 124;
      const qy = 86;
      const qw = 114;
      const qh = 28;
      const active = saved.graphicsQuality === q.id;
      const qG = this.add.graphics();
      const drawQ = (hover: boolean) => {
        qG.clear();
        qG.fillStyle(active ? 0x264653 : hover ? 0x2e3744 : 0x1e242e, 1);
        qG.fillRoundedRect(qx - qw / 2, qy - qh / 2, qw, qh, 7);
        qG.lineStyle(active ? 2.2 : 1.3, active ? 0x38bdf8 : hover ? 0xf2cb6c : 0x4b5563, 1);
        qG.strokeRoundedRect(qx - qw / 2, qy - qh / 2, qw, qh, 7);
      };
      drawQ(false);
      const qTxt = this.add
        .text(qx, qy, active ? `✓ ${q.label}` : q.label, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '12px',
          fontStyle: 'bold',
          color: active ? '#bae6fd' : '#e2e8f0',
        })
        .setOrigin(0.5);
      const qZone = this.add.zone(qx, qy, qw, qh).setInteractive({ useHandCursor: true });
      qZone.on('pointerover', () => drawQ(true));
      qZone.on('pointerout', () => drawQ(false));
      qZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.battle.applyUserSettings({ graphicsQuality: q.id });
        this.openSettingsModal();
      });
      this.settingsOverlay.add([qG, qTxt, qZone]);
    });

    // 5. Two clean bottom toggle switches: Reduce Flashing & Auto-Next Wave
    const addTogglePill = (cx: number, cy: number, w: number, label: string, enabled: boolean, onToggle: () => void) => {
      const tG = this.add.graphics();
      const drawT = (hover: boolean) => {
        tG.clear();
        tG.fillStyle(enabled ? 0x264435 : hover ? 0x2e3744 : 0x1f252e, 1);
        tG.fillRoundedRect(cx - w / 2, cy - 17, w, 34, 9);
        tG.lineStyle(hover ? 2.2 : 1.5, enabled ? 0x6ee7b7 : 0x5c6878, 1);
        tG.strokeRoundedRect(cx - w / 2, cy - 17, w, 34, 9);
      };
      drawT(false);
      const tTxt = this.add
        .text(cx, cy, `${label}: ${enabled ? 'ON' : 'OFF'}`, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '13px',
          fontStyle: 'bold',
          color: enabled ? '#a7f3d0' : '#cbd5e1',
        })
        .setOrigin(0.5);
      const tZone = this.add.zone(cx, cy, w, 34).setInteractive({ useHandCursor: true });
      tZone.on('pointerover', () => drawT(true));
      tZone.on('pointerout', () => drawT(false));
      tZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        onToggle();
        this.openSettingsModal();
      });
      this.settingsOverlay.add([tG, tTxt, tZone]);
    };

    addTogglePill(-146, 140, 276, 'Reduce Flashing', saved.reduceFlashing, () => {
      this.battle.applyUserSettings({ reduceFlashing: !saved.reduceFlashing });
    });
    addTogglePill(146, 140, 276, 'Auto-Next Wave', saved.autoCallWave, () => {
      this.battle.applyUserSettings({ autoCallWave: !saved.autoCallWave });
    });

    // Close / Done button
    const doneG = this.add.graphics();
    const doneY = 216;
    const drawDone = (hover: boolean) => {
      doneG.clear();
      doneG.fillStyle(hover ? 0x4a5568 : 0x2b3340, 1);
      doneG.fillRoundedRect(-84, doneY - 19, 168, 38, 10);
      doneG.lineStyle(2, hover ? 0xffe478 : 0x94a3b8, 1);
      doneG.strokeRoundedRect(-84, doneY - 19, 168, 38, 10);
    };
    drawDone(false);
    const doneTxt = this.add
      .text(0, doneY, 'Done', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffe478',
      })
      .setOrigin(0.5);
    const doneZone = this.add.zone(0, doneY, 168, 38).setInteractive({ useHandCursor: true });
    doneZone.on('pointerover', () => drawDone(true));
    doneZone.on('pointerout', () => drawDone(false));
    doneZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.settingsOverlay.setVisible(false);
    });

    this.settingsOverlay.add([doneG, doneTxt, doneZone]);
    this.settingsOverlay.setVisible(true);
  }

  private createStartTip(): void {
    const heroName = this.battle.state.hero.name;
    this.startTipBanner = this.add
      .text(
        GAME_WIDTH / 2 + 120,
        GAME_HEIGHT - 24,
        `1. Click stone plots to build towers    2. Click ${heroName} (or press H) to move    3. Click the red skull (or Space) to start`,
        {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '12.5px',
          fontStyle: 'bold',
          color: '#f7efd8',
          backgroundColor: 'rgba(20, 25, 22, 0.88)',
          padding: { x: 14, y: 6 },
        },
      )
      .setOrigin(0.5)
      .setDepth(104);
  }

  private openMapSelectModal(): void {
    this.selectedModalMap = this.battle.state.mapId;
    this.selectedModalDiff = this.battle.state.difficulty;
    this.selectedModalHero = this.battle.state.hero.heroId;
    this.battle.clearInteraction();
    this.renderMapSelectModal();
    this.mapSelectOverlay.setVisible(true);
  }

  private renderMapSelectModal(): void {
    this.mapSelectOverlay.removeAll(true);
    const saved = loadProgress();

    const bg = this.add.graphics();
    bg.fillStyle(0x090c10, 0.78);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const modalW = 960;
    const modalH = 656;
    bg.fillStyle(0x181d24, 0.98);
    bg.fillRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 16);
    bg.lineStyle(3, 0xd4a64a, 1);
    bg.strokeRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 16);

    // Block map clicks behind modal
    const blocker = this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT).setInteractive();
    blocker.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
    });

    const title = this.add
      .text(0, -288, 'STAGE, HERO & DIFFICULTY', {
        fontFamily: FONT_DISPLAY,
        fontSize: '22px',
        fontStyle: '800',
        color: '#ffe478',
        stroke: '#120e08',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.mapSelectOverlay.add([blocker, bg, title]);

    // 7 Campaign Map Cards (4 on top row, 3 centered on second row)
    const biomeSwatches: Record<MapId, { top: number; accent: number }> = {
      highlands: { top: 0x4c803a, accent: 0x6ee787 },
      frostpeak: { top: 0x8eb4ce, accent: 0x7dd3fc },
      caldera: { top: 0x6e3226, accent: 0xff8a3d },
      shadowmire: { top: 0x244738, accent: 0x5ef2a8 },
      citadel: { top: 0x43235c, accent: 0xc084fc },
      sunken_dunes: { top: 0xa86f34, accent: 0xfbbf24 },
      stormspire: { top: 0x1e405c, accent: 0x38bdf8 },
    };

    MAP_ORDER.forEach((id, idx) => {
      const m = MAPS[id];
      const rec = saved.mapRecords[id];
      const inTopRow = idx < 4;
      const cx = inTopRow ? (idx - 1.5) * 224 : (idx - 5) * 246;
      const cy = inTopRow ? -192 : -56;
      const w = inTopRow ? 210 : 230;
      const h = 118;
      const isSelected = this.selectedModalMap === id;
      const sw = biomeSwatches[id];
      const isGrand = (m.worldScale ?? 1) < 0.9;

      const cardG = this.add.graphics();
      cardG.fillStyle(isSelected ? 0x2a3340 : 0x1f252e, 1);
      cardG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 11);
      cardG.fillStyle(sw.top, 0.9);
      cardG.fillRoundedRect(cx - w / 2 + 8, cy - h / 2 + 8, w - 16, 30, 7);
      cardG.lineStyle(isSelected ? 3 : 1.5, isSelected ? 0xffe478 : isGrand ? sw.accent : 0x4f5a68, 1);
      cardG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 11);

      const stageBadge = this.add
        .text(cx, cy - 36, `Stage ${m.stageNumber}${isGrand ? ' (Large)' : ''}`, {
          fontFamily: FONT_DISPLAY,
          fontSize: '11px',
          fontStyle: '800',
          color: '#ffffff',
          stroke: '#141414',
          strokeThickness: 3,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const mapName = this.add
        .text(cx, cy - 6, m.name, {
          fontFamily: FONT_DISPLAY,
          fontSize: '14px',
          fontStyle: '700',
          color: '#f7f1e1',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const sub = this.add
        .text(cx, cy + 14, m.subtitle, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '10px',
          color: '#b8c4d0',
          align: 'center',
          wordWrap: { width: w - 18 },
        })
        .setOrigin(0.5);

      const starsStr = rec.bestStars > 0 ? '★'.repeat(rec.bestStars) + '☆'.repeat(3 - rec.bestStars) : '☆☆☆';
      const recStr = rec.bestScore > 0 ? `W${rec.bestWave}, ${rec.bestScore}` : 'Not cleared';
      const recTxt = this.add
        .text(cx, cy + 39, `${starsStr}  ${recStr}`, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          fontStyle: 'bold',
          color: rec.bestStars > 0 ? '#ffd24c' : '#8d99a6',
          align: 'center',
        })
        .setOrigin(0.5);

      const zone = this.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.selectedModalMap = id;
        this.renderMapSelectModal();
      });

      this.mapSelectOverlay.add([cardG, stageBadge, mapName, sub, recTxt, zone]);
    });

    // Hero Roster selector row (3 distinct Heroes!)
    const heroHeader = this.add
      .text(0, 26, 'SELECT HERO', {
        fontFamily: FONT_DISPLAY,
        fontSize: '13px',
        fontStyle: '700',
        color: '#d4c59e',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.mapSelectOverlay.add(heroHeader);

    HERO_ORDER.forEach((hId, idx) => {
      const hDef = HERO_ROSTER[hId];
      const cx = (idx - 1) * 264;
      const cy = 78;
      const w = 248;
      const h = 76;
      const isSel = this.selectedModalHero === hId;

      const hG = this.add.graphics();
      hG.fillStyle(isSel ? 0x2a3546 : 0x1f252e, 1);
      hG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);
      hG.lineStyle(isSel ? 2.8 : 1.5, isSel ? 0xffe478 : hDef.accentColor, isSel ? 1 : 0.7);
      hG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);

      const spr = addGameSprite(this, cx - 86, cy + 2, hDef.spriteKey).setScale(0.4);
      const hName = this.add
        .text(cx + 22, cy - 20, `${hDef.name}`, {
          fontFamily: FONT_DISPLAY,
          fontSize: '13px',
          fontStyle: '700',
          color: '#f8fafc',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const hRole = this.add
        .text(cx + 22, cy - 3, hDef.role, {
          fontFamily: FONT_UI,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffe478',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const hAbility = this.add
        .text(cx + 22, cy + 17, hId === 'gerald' ? 'Sword or Polearm' : hId === 'lyra' ? 'Long-Range Bow' : 'Katana or Stars', {
          fontFamily: FONT_UI,
          fontSize: '10px',
          color: '#cbd5e1',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const hZone = this.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });
      hZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.selectedModalHero = hId;
        this.renderMapSelectModal();
      });

      this.mapSelectOverlay.add([hG, spr, hName, hRole, hAbility, hZone]);
    });

    // Difficulty selector pills
    const diffHeader = this.add
      .text(0, 134, 'SELECT DIFFICULTY', {
        fontFamily: FONT_DISPLAY,
        fontSize: '13px',
        fontStyle: '700',
        color: '#d4c59e',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.mapSelectOverlay.add(diffHeader);

    DIFFICULTY_ORDER.forEach((dId, idx) => {
      const d = DIFFICULTIES[dId];
      const cx = (idx - 1) * 296;
      const cy = 178;
      const w = 280;
      const h = 58;
      const isSelected = this.selectedModalDiff === dId;

      const dG = this.add.graphics();
      dG.fillStyle(isSelected ? 0x2e3745 : 0x1f252e, 1);
      dG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);
      dG.lineStyle(isSelected ? 2.8 : 1.5, isSelected ? 0xffe478 : 0x4f5a68, 1);
      dG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);

      const dTitle = this.add
        .text(cx, cy - 11, d.name, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '14.5px',
          fontStyle: 'bold',
          color: d.color,
        })
        .setOrigin(0.5);
      const dSub = this.add
        .text(cx, cy + 11, d.description, {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '11px',
          color: '#cbd5e1',
          align: 'center',
          wordWrap: { width: w - 18 },
        })
        .setOrigin(0.5);

      const zone = this.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.selectedModalDiff = dId;
        this.renderMapSelectModal();
      });

      this.mapSelectOverlay.add([dG, dTitle, dSub, zone]);
    });

    // Bottom buttons: Launch Battle & Cancel
    const launchG = this.add.graphics();
    launchG.fillStyle(0x2d7a40, 1);
    launchG.fillRoundedRect(-125, 240, 210, 48, 10);
    launchG.lineStyle(2, 0x8ef29e, 1);
    launchG.strokeRoundedRect(-125, 240, 210, 48, 10);
    const launchTxt = this.add
      .text(-20, 264, 'LAUNCH BATTLE', {
        fontFamily: FONT_DISPLAY,
        fontSize: '17px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#15381d',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const launchZone = this.add.zone(-20, 264, 210, 48).setInteractive({ useHandCursor: true });
    launchZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.mapSelectOverlay.setVisible(false);
      this.battle.switchStage(this.selectedModalMap, this.selectedModalDiff, this.selectedModalHero);
    });

    const closeG = this.add.graphics();
    closeG.fillStyle(0x323944, 1);
    closeG.fillRoundedRect(102, 240, 110, 48, 10);
    closeG.lineStyle(1.5, 0x6b7785, 1);
    closeG.strokeRoundedRect(102, 240, 110, 48, 10);
    const closeTxt = this.add
      .text(157, 264, 'Close', {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);
    const closeZone = this.add.zone(157, 264, 110, 48).setInteractive({ useHandCursor: true });
    closeZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.mapSelectOverlay.setVisible(false);
    });

    this.mapSelectOverlay.add([launchG, launchTxt, launchZone, closeG, closeTxt, closeZone]);
  }

  private showEndScreen(data: {
    status: 'victory' | 'defeat';
    score: number;
    stars: number;
    waveReached: number;
    totalWaves: number;
    enemiesKilled: number;
    livesLeft: number;
    maxLives: number;
    bestScore: number;
    bestWave: number;
    isNewBestScore: boolean;
    heroId?: HeroId;
    damageStats?: Record<DamageSourceKey, number>;
    wasRampage?: boolean;
    rampageTier?: number;
    rampageSeconds?: number;
    rampageKills?: number;
  }): void {
    this.endOverlay.removeAll(true);
    const won = data.status === 'victory';
    const wasRampage = Boolean(data.wasRampage);

    const bg = this.add.graphics();
    bg.fillStyle(0x0b0e12, 0.74);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const cardW = 760;
    const cardH = 440;
    bg.fillStyle(0x1b2028, 0.98);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
    bg.lineStyle(3, won ? 0xf2c94c : wasRampage ? 0xff6b24 : 0xd94848, 1);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);

    // Subtle vertical divider between Battle Summary (left) & Tower Damage Breakdown (right)
    bg.lineStyle(1.5, 0x343f4f, 0.85);
    bg.beginPath();
    bg.moveTo(-16, -120);
    bg.lineTo(-16, 128);
    bg.strokePath();

    const title = this.add
      .text(0, -176, won ? 'VICTORY! ALL 10 WAVES CLEARED' : wasRampage ? 'RAMPAGE COMPLETE' : 'CASTLE FALLEN', {
        fontFamily: FONT_DISPLAY,
        fontSize: '30px',
        fontStyle: '800',
        color: won ? '#ffe169' : wasRampage ? '#ff9f43' : '#ff6b6b',
        stroke: '#121212',
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const rmMins = Math.floor((data.rampageSeconds ?? 0) / 60);
    const rmSecs = String((data.rampageSeconds ?? 0) % 60).padStart(2, '0');
    const starLine = won
      ? '★'.repeat(data.stars) + '☆'.repeat(3 - data.stars)
      : wasRampage
        ? `🔥 Rampage Tier ${data.rampageTier ?? 1} • Survived ${rmMins}:${rmSecs}`
        : `Defeated on Wave ${data.waveReached} / ${data.totalWaves}`;
    const sub = this.add
      .text(-194, -108, starLine, {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: won ? '28px' : '17px',
        fontStyle: 'bold',
        color: won ? '#ffd24c' : '#e0c7c7',
      })
      .setOrigin(0.5);

    const heroLabel = HERO_ROSTER[data.heroId ?? this.battle.state.hero.heroId].name;
    const statsBody = [
      `Hero:  ${heroLabel}`,
      `Score:  ${data.score.toLocaleString()}${data.isNewBestScore ? '  ✨ NEW!' : ''}`,
      `Wave Reached:  ${data.waveReached} / ${data.totalWaves}`,
      `Enemies Slain:  ${data.enemiesKilled}`,
      `Lives Left:  ${data.livesLeft} / ${data.maxLives}`,
      `Stage Best:  W${data.bestWave} • ${data.bestScore.toLocaleString()} pts`,
    ].join('\n');

    const statsTxt = this.add
      .text(-194, 16, statsBody, {
        fontFamily: FONT_UI,
        resolution: TEXT_RESOLUTION,
        fontSize: '15px',
        color: '#eef2f6',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5);

    // Right column: Post-Battle Tower & Hero Damage Breakdown Bar Chart!
    const chartLeft = 10;
    const chartTitle = this.add
      .text(186, -112, 'DAMAGE BREAKDOWN', {
        fontFamily: FONT_DISPLAY,
        fontSize: '15px',
        fontStyle: '800',
        color: '#ffe478',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const dmgMeta: Record<DamageSourceKey, { label: string; color: number }> = {
      archer: { label: 'Archer', color: 0x62b850 },
      artillery: { label: 'Artillery', color: 0xe88635 },
      mage: { label: 'Mage', color: 0xb166f2 },
      hydra: { label: 'Hydra Fire', color: 0xf95738 },
      ice: { label: 'Ice Tower', color: 0x4cc9f0 },
      barracks: { label: 'Barracks', color: 0x3b82f6 },
      hero: { label: heroLabel, color: 0xffd24c },
      spells: { label: 'Spells', color: 0xf43f5e },
    };

    const statsMap = data.damageStats ?? this.battle.state.damageStats;
    const rows = (Object.keys(dmgMeta) as DamageSourceKey[])
      .map((key) => ({ key, dmg: statsMap[key] ?? 0, ...dmgMeta[key] }))
      .filter((r) => r.dmg > 0)
      .sort((a, b) => b.dmg - a.dmg);

    const totalDmg = rows.reduce((acc, r) => acc + r.dmg, 0);
    const maxRowDmg = rows.length > 0 ? rows[0].dmg : 1;
    const chartNodes: Phaser.GameObjects.GameObject[] = [chartTitle];

    if (rows.length === 0) {
      chartNodes.push(
        this.add
          .text(186, 0, 'No combat damage recorded yet.', {
            fontFamily: FONT_UI,
            fontSize: '13px',
            color: '#94a3b8',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0.5),
      );
    } else {
      const barMaxW = 195;
      rows.slice(0, 7).forEach((row, idx) => {
        const ry = -78 + idx * 31;
        const pct = totalDmg > 0 ? Math.round((row.dmg / totalDmg) * 100) : 0;
        const fillW = Math.max(6, Math.round((row.dmg / maxRowDmg) * barMaxW));

        const lbl = this.add
          .text(chartLeft, ry, row.label, {
            fontFamily: FONT_UI,
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#e2e8f0',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0, 0.5);

        const barX = chartLeft + 88;
        bg.fillStyle(0x28313e, 1);
        bg.fillRoundedRect(barX, ry - 7, barMaxW, 14, 5);
        bg.fillStyle(row.color, 0.95);
        bg.fillRoundedRect(barX, ry - 7, fillW, 14, 5);

        const valTxt = this.add
          .text(barX + barMaxW + 8, ry, `${row.dmg.toLocaleString()} (${pct}%)`, {
            fontFamily: FONT_UI,
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#f8fafc',
            resolution: TEXT_RESOLUTION,
          })
          .setOrigin(0, 0.5);

        chartNodes.push(lbl, valTxt);
      });
    }

    const btnY = 172;
    const btnG = this.add.graphics();
    const extraNodes: Phaser.GameObjects.GameObject[] = [];

    if (won) {
      // 3 Buttons on Wave 10 Victory: ENTER RAMPAGE MODE | PLAY AGAIN | Stages / Heroes
      btnG.fillStyle(0xb91c1c, 1);
      btnG.fillRoundedRect(-334, btnY - 22, 240, 44, 10);
      btnG.lineStyle(2.5, 0xffb703, 1);
      btnG.strokeRoundedRect(-334, btnY - 22, 240, 44, 10);

      btnG.fillStyle(0x2d733c, 1);
      btnG.fillRoundedRect(-80, btnY - 22, 196, 44, 10);
      btnG.lineStyle(2, 0x8ef29e, 1);
      btnG.strokeRoundedRect(-80, btnY - 22, 196, 44, 10);

      btnG.fillStyle(0x2b3b52, 1);
      btnG.fillRoundedRect(130, btnY - 22, 204, 44, 10);
      btnG.lineStyle(2, 0x7dd3fc, 1);
      btnG.strokeRoundedRect(130, btnY - 22, 204, 44, 10);

      const rampTxt = this.add
        .text(-214, btnY, '🔥 RAMPAGE MODE', {
          fontFamily: FONT_DISPLAY,
          fontSize: '15px',
          fontStyle: '800',
          color: '#fffbeb',
          stroke: '#450a0a',
          strokeThickness: 3,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const rampZone = this.add.zone(-214, btnY, 240, 44).setInteractive({ useHandCursor: true });
      rampZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.endOverlay.setVisible(false);
        this.battle.actionEnterRampage();
      });

      const btnTxt = this.add
        .text(18, btnY, 'PLAY AGAIN', {
          fontFamily: FONT_DISPLAY,
          fontSize: '15px',
          fontStyle: '800',
          color: '#ffffff',
          stroke: '#15381d',
          strokeThickness: 3,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const btnZone = this.add.zone(18, btnY, 196, 44).setInteractive({ useHandCursor: true });
      btnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.battle.restartGame();
      });

      const mapTxt = this.add
        .text(232, btnY, 'Stages / Heroes', {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#e0f2fe',
        })
        .setOrigin(0.5);
      const mapZone = this.add.zone(232, btnY, 204, 44).setInteractive({ useHandCursor: true });
      mapZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.endOverlay.setVisible(false);
        this.openMapSelectModal();
      });

      extraNodes.push(btnG, rampTxt, rampZone, btnTxt, btnZone, mapTxt, mapZone);
    } else {
      btnG.fillStyle(0x2d733c, 1);
      btnG.fillRoundedRect(-200, btnY - 22, 190, 44, 10);
      btnG.lineStyle(2, 0x8ef29e, 1);
      btnG.strokeRoundedRect(-200, btnY - 22, 190, 44, 10);

      btnG.fillStyle(0x2b3b52, 1);
      btnG.fillRoundedRect(10, btnY - 22, 190, 44, 10);
      btnG.lineStyle(2, 0x7dd3fc, 1);
      btnG.strokeRoundedRect(10, btnY - 22, 190, 44, 10);

      const btnTxt = this.add
        .text(-105, btnY, 'PLAY AGAIN', {
          fontFamily: FONT_DISPLAY,
          fontSize: '16px',
          fontStyle: '800',
          color: '#ffffff',
          stroke: '#15381d',
          strokeThickness: 3,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const mapTxt = this.add
        .text(105, btnY, 'Stages / Heroes', {
          fontFamily: FONT_UI,
          resolution: TEXT_RESOLUTION,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#e0f2fe',
        })
        .setOrigin(0.5);

      const btnZone = this.add.zone(-105, btnY, 190, 44).setInteractive({ useHandCursor: true });
      btnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.battle.restartGame();
      });

      const mapZone = this.add.zone(105, btnY, 190, 44).setInteractive({ useHandCursor: true });
      mapZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.endOverlay.setVisible(false);
        this.openMapSelectModal();
      });

      extraNodes.push(btnG, btnTxt, mapTxt, btnZone, mapZone);
    }

    this.endOverlay.add([bg, title, sub, statsTxt, ...chartNodes, ...extraNodes]);
    this.endOverlay.setVisible(true);
  }

  private syncTopHud(state: GameState): void {
    if (state.gold !== this.lastGold) {
      this.lastGold = state.gold;
      this.goldText.setText(`${state.gold}`);
      // Refresh radial affordability whenever gold changes while a radial menu is open!
      if (this.battle.interactionMode.kind === 'plot_menu' || this.battle.interactionMode.kind === 'tower_menu') {
        this.rebuildRadialMenu();
      }
    }
    if (state.lives !== this.lastLives) {
      this.lastLives = state.lives;
      this.livesText.setText(`${state.lives}/${state.maxLives}`);
    }
    if (state.rampageMode) {
      const secs = Math.floor(state.rampageElapsed);
      const mins = Math.floor(secs / 60);
      const rem = String(secs % 60).padStart(2, '0');
      const rampTxt = `🔥 RAMP T${state.rampageTier} ${mins}:${rem}`;
      if (this.waveText.text !== rampTxt) {
        this.waveText.setText(rampTxt);
        this.waveText.setColor('#ff9f43');
      }
      this.lastWave = -999;
    } else if (state.currentWave !== this.lastWave) {
      this.lastWave = state.currentWave;
      this.waveText.setText(`Wave ${state.currentWave}/${state.totalWaves}`);
      this.waveText.setColor('#e8eef5');
    }
    if (state.paused !== this.lastPaused) {
      this.lastPaused = state.paused;
      this.pauseBtnText.setText(state.paused ? 'Resume' : 'Pause');
      this.pauseBtnText.setColor(state.paused ? '#ffe478' : '#f4efe1');
      this.pausedOverlay.setVisible(state.paused && state.status === 'playing');
    }
    if (state.speedMultiplier !== this.lastSpeed) {
      this.lastSpeed = state.speedMultiplier;
      this.speedBtnText.setText(`${state.speedMultiplier}x Speed`);
      this.speedBtnText.setColor(
        state.speedMultiplier === 3 ? '#ff9f43' : state.speedMultiplier === 2 ? '#ffe478' : '#f4efe1',
      );
    }
  }

  public refreshBestBadge(): void {
    const saved = loadProgress();
    const rec = saved.mapRecords[this.battle.state.mapId];
    this.bestText.setText(rec.bestScore > 0 ? `★ Best W${rec.bestWave} • ${rec.bestScore}` : '★ Best: —');
  }
}
