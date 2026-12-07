import Phaser from 'phaser';
import {
  BUILD_PLOTS,
  GAME_HEIGHT,
  GAME_WIDTH,
  TOWER_DEFS,
  TOWER_ORDER,
  WAVES,
} from '../rules/config.ts';
import { getSellRefund, getTowerStats, getUpgradeCost } from '../rules/simulation.ts';
import { loadProgress } from '../rules/storage.ts';
import type { GameState, SpellType, TowerEntity, TowerType } from '../rules/types.ts';
import { drawTowerIcon } from '../render/entityRenderer.ts';
import type { BattleScene } from './BattleScene.ts';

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
  private startTipBanner!: Phaser.GameObjects.Text;

  // Boss health bar
  private bossBarContainer!: Phaser.GameObjects.Container;
  private bossBarGraphics!: Phaser.GameObjects.Graphics;
  private bossHpText!: Phaser.GameObjects.Text;

  // Global spell buttons & Hero portrait (bottom-left)
  private spellGraphics!: Phaser.GameObjects.Graphics;
  private reinforceCdText!: Phaser.GameObjects.Text;
  private meteorCdText!: Phaser.GameObjects.Text;
  private heroLevelText!: Phaser.GameObjects.Text;
  private heroCdText!: Phaser.GameObjects.Text;
  private modeHintText!: Phaser.GameObjects.Text;

  // Next-wave skull at Goblin Cave entrance
  private skullContainer!: Phaser.GameObjects.Container;
  private skullGraphics!: Phaser.GameObjects.Graphics;
  private skullLabel!: Phaser.GameObjects.Text;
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
  private isMuted = false;

  constructor() {
    super('hud');
  }

  create(): void {
    this.battle = this.scene.get('battle') as BattleScene;
    this.isMuted = loadProgress().muted;
    this.lastGold = -1;
    this.lastLives = -1;
    this.lastWave = -1;
    this.lastPaused = null;
    this.lastSpeed = null;

    this.createTopHud();
    this.createBossBar();
    this.createSpellButtons();
    this.createNextWaveSkull();
    this.createRadialMenuLayer();
    this.createPausedOverlay();
    this.createStartTip();
    this.endOverlay = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(135).setVisible(false);

    const onUiChanged = () => {
      this.rebuildRadialMenu();
      this.syncTopHud(this.battle.state);
    };
    const onHudTick = (state: GameState) => {
      this.syncTopHud(state);
      this.renderSpells(state);
      this.renderSkull(state);
      this.renderBossBar(state);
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
      enemiesKilled: number;
      livesLeft: number;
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
      { x: 16, w: 122 },
      { x: 148, w: 126 },
      { x: 284, w: 138 },
      { x: 432, w: 205 },
    ];
    for (const p of pills) {
      this.topBarGraphics.fillStyle(0x262c33, 0.95);
      this.topBarGraphics.fillRoundedRect(p.x, 9, p.w, 36, 8);
      this.topBarGraphics.lineStyle(1.5, 0x56606b, 0.8);
      this.topBarGraphics.strokeRoundedRect(p.x, 9, p.w, 36, 8);
    }

    // Gold coin icon
    this.topBarGraphics.fillStyle(0xffd24c, 1);
    this.topBarGraphics.fillCircle(36, 27, 9);
    this.topBarGraphics.lineStyle(1.8, 0xb57c14, 1);
    this.topBarGraphics.strokeCircle(36, 27, 6.2);

    // Heart icon
    this.topBarGraphics.fillStyle(0xff5252, 1);
    this.topBarGraphics.fillCircle(165, 24, 5.2);
    this.topBarGraphics.fillCircle(173, 24, 5.2);
    this.topBarGraphics.fillTriangle(160, 26, 178, 26, 169, 36);

    // Wave crossed-swords / shield icon
    this.topBarGraphics.lineStyle(2.2, 0xd9e4f0, 1);
    this.topBarGraphics.beginPath();
    this.topBarGraphics.moveTo(298, 20);
    this.topBarGraphics.lineTo(311, 33);
    this.topBarGraphics.moveTo(311, 20);
    this.topBarGraphics.lineTo(298, 33);
    this.topBarGraphics.strokePath();
    this.topBarGraphics.fillStyle(0xe5b94c, 1);
    this.topBarGraphics.fillCircle(304.5, 26.5, 3);

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#f5efe0',
    };

    this.goldText = this.add.text(85, 27, '240', { ...labelStyle, color: '#ffd84d' }).setOrigin(0.5).setDepth(102);
    this.livesText = this.add.text(221, 27, '20/20', { ...labelStyle, color: '#ff8a8a' }).setOrigin(0.5).setDepth(102);
    this.waveText = this.add.text(364, 27, 'Wave 0/8', { ...labelStyle, fontSize: '16px', color: '#e8eef5' }).setOrigin(0.5).setDepth(102);

    const saved = loadProgress();
    const bestLabel = saved.bestScore > 0 ? `★ Best W${saved.bestWave} • ${saved.bestScore}` : '★ Best: —';
    this.bestText = this.add
      .text(534, 27, bestLabel, { ...labelStyle, fontSize: '14px', color: '#d8c38a' })
      .setOrigin(0.5)
      .setDepth(102);

    // Right-side control buttons
    this.speedBtnText = this.createTopButton(910, 88, '1x Speed', () => {
      this.battle.consumeUiClick();
      this.battle.toggleSpeed();
    });
    this.pauseBtnText = this.createTopButton(1008, 92, 'Pause', () => {
      this.battle.consumeUiClick();
      this.battle.togglePause();
    });
    this.muteBtnText = this.createTopButton(1110, 96, this.isMuted ? 'Muted' : 'SFX On', () => {
      this.battle.consumeUiClick();
      this.battle.toggleMute();
    });
    this.createTopButton(1214, 54, '↻', () => {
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
        fontFamily: 'system-ui, -apple-system, sans-serif',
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
    const title = this.add
      .text(0, -14, '☠ FOREST TROLL BOSS ☠', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffdf78',
        stroke: '#161110',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.bossHpText = this.add
      .text(0, 4, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#161110',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    this.bossBarContainer.add([this.bossBarGraphics, title, this.bossHpText]);
  }

  private renderBossBar(state: GameState): void {
    const boss = state.enemies.find((e) => e.isBoss && e.hp > 0);
    if (!boss) {
      this.bossBarContainer.setVisible(false);
      return;
    }
    this.bossBarContainer.setVisible(true);
    const ratio = Math.max(0, boss.hp / boss.maxHp);
    const w = 320;
    const h = 14;
    this.bossBarGraphics.clear();
    this.bossBarGraphics.fillStyle(0x161214, 0.9);
    this.bossBarGraphics.fillRoundedRect(-w / 2 - 4, -4, w + 8, h + 8, 6);
    this.bossBarGraphics.lineStyle(2, 0xc79d46, 0.9);
    this.bossBarGraphics.strokeRoundedRect(-w / 2 - 4, -4, w + 8, h + 8, 6);
    this.bossBarGraphics.fillStyle(0x471a1a, 1);
    this.bossBarGraphics.fillRoundedRect(-w / 2, 0, w, h, 4);
    this.bossBarGraphics.fillStyle(0xe53935, 1);
    this.bossBarGraphics.fillRoundedRect(-w / 2, 0, w * ratio, h, 4);
    this.bossHpText.setText(`${Math.ceil(boss.hp)} / ${boss.maxHp}`);
  }

  private createSpellButtons(): void {
    this.spellGraphics = this.add.graphics().setDepth(100);

    const makeSpellZone = (x: number, y: number, spell: SpellType, label: string, hotkey: string) => {
      this.add
        .text(x, y + 38, `${label} [${hotkey}]`, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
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
          fontFamily: 'system-ui, -apple-system, sans-serif',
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

    // Hero Portrait button (bottom-left dock, hotkey [H])
    const hx = 244;
    const hy = 654;
    this.add
      .text(hx, hy + 38, 'Sir Gerald [H]', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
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
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#19140a',
        backgroundColor: '#ffd24c',
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5)
      .setDepth(105);

    this.heroCdText = this.add
      .text(hx, hy, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#121212',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(105);

    const heroZone = this.add.zone(hx, hy, 68, 68).setInteractive({ useHandCursor: true }).setDepth(106);
    heroZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.battle.beginHeroMove();
    });

    this.modeHintText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 22, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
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
    this.spellGraphics.clear();
    const mode = this.battle.interactionMode;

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
        // Blazing meteor fireball
        this.spellGraphics.fillStyle(ready ? 0xff4d1a : 0x664036, 0.45);
        this.spellGraphics.fillCircle(x, y, 22);
        this.spellGraphics.fillStyle(ready ? 0xff7724 : 0x755246, 1);
        this.spellGraphics.fillCircle(x + 3, y + 3, 13);
        this.spellGraphics.fillTriangle(x - 18, y - 18, x + 10, y - 6, x - 6, y + 10);
        this.spellGraphics.fillStyle(ready ? 0xfff08a : 0x998c72, 1);
        this.spellGraphics.fillCircle(x + 4, y + 4, 6.5);
      }

      // Cooldown curtain overlay
      if (!ready) {
        const frac = sp.cooldownRemaining / sp.maxCooldown;
        const h = 64 * frac;
        this.spellGraphics.fillStyle(0x0b0d10, 0.72);
        this.spellGraphics.fillRoundedRect(x - 32, y + 32 - h, 64, h, 8);
        cdText.setText(`${Math.ceil(sp.cooldownRemaining)}s`).setVisible(true);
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

    // Mini Paladin helmet portrait
    this.spellGraphics.fillStyle(h.alive ? 0xb8252c : 0x5c3638, 1);
    this.spellGraphics.fillTriangle(hx - 15, hy + 14, hx + 15, hy + 14, hx, hy - 8);
    this.spellGraphics.fillStyle(h.alive ? 0xd9e3ec : 0x6c737a, 1);
    this.spellGraphics.fillCircle(hx, hy - 4, 13);
    this.spellGraphics.fillStyle(0x1c2229, 1);
    this.spellGraphics.fillRect(hx - 7, hy - 6, 14, 3.5);
    // Golden wings & crest
    this.spellGraphics.fillStyle(h.alive ? 0xffd24c : 0x7d714a, 1);
    this.spellGraphics.fillTriangle(hx, hy - 22, hx - 4, hy - 14, hx + 4, hy - 14);
    this.spellGraphics.fillTriangle(hx - 12, hy - 4, hx - 22, hy - 14, hx - 10, hy + 2);
    this.spellGraphics.fillTriangle(hx + 12, hy - 4, hx + 22, hy - 14, hx + 10, hy + 2);

    // Live Hero HP bar along bottom of portrait
    const hpRatio = h.alive ? Math.max(0, h.hp / h.maxHp) : 0;
    this.spellGraphics.fillStyle(0x14171c, 0.9);
    this.spellGraphics.fillRect(hx - 24, hy + 18, 48, 6);
    this.spellGraphics.fillStyle(0x4be377, 1);
    this.spellGraphics.fillRect(hx - 24, hy + 18, 48 * hpRatio, 6);

    // XP sliver beneath HP bar
    const xpRatio = h.level >= h.maxLevel ? 1 : h.xpToNext > 0 ? Math.min(1, h.xp / h.xpToNext) : 0;
    this.spellGraphics.fillStyle(0xffd24c, 0.9);
    this.spellGraphics.fillRect(hx - 24, hy + 25, 48 * xpRatio, 2.5);

    this.heroLevelText.setText(`Lv${h.level}`);

    if (!h.alive) {
      const frac = h.respawnTimer / h.maxRespawn;
      const curH = 64 * frac;
      this.spellGraphics.fillStyle(0x0b0d10, 0.75);
      this.spellGraphics.fillRoundedRect(hx - 32, hy + 32 - curH, 64, curH, 8);
      this.heroCdText.setText(`${Math.ceil(h.respawnTimer)}s`).setVisible(true);
    } else {
      this.heroCdText.setVisible(false);
    }

    this.spellGraphics.lineStyle(heroSelected ? 3.5 : 2, heroSelected ? 0xffe46b : h.alive ? 0x62b8ff : 0x525861, 1);
    this.spellGraphics.strokeRoundedRect(hx - 32, hy - 32, 64, 64, 12);

    if (mode.kind === 'spell_target') {
      const name = mode.spell === 'reinforcements' ? 'Reinforcements (2 Soldiers)' : 'Meteor Strike (AoE Blast)';
      this.modeHintText.setText(`Click on the road to cast ${name}  •  Right-click or ESC to cancel`).setVisible(true);
    } else if (mode.kind === 'hero_move') {
      this.modeHintText
        .setText('Click anywhere on the battlefield to move Sir Gerald (Hero)  •  Right-click or ESC to cancel')
        .setVisible(true);
    } else if (mode.kind === 'rally_pick') {
      this.modeHintText
        .setText('Click on the road inside the blue circle to set Barracks Rally Point  •  ESC to cancel')
        .setVisible(true);
    } else {
      this.modeHintText.setVisible(false);
    }
  }

  private createNextWaveSkull(): void {
    const sx = 128;
    const sy = 162;
    this.skullContainer = this.add.container(sx, sy).setDepth(90);
    this.skullGraphics = this.add.graphics();
    this.skullLabel = this.add
      .text(0, -34, 'START W1', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe478',
        backgroundColor: 'rgba(24,16,16,0.88)',
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5);

    const hit = this.add.zone(0, 0, 56, 56).setInteractive({ useHandCursor: true });
    hit.on('pointerover', () => {
      this.showSkullTooltip();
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

    this.skullContainer.add([this.skullGraphics, this.skullLabel, hit]);

    // Wave preview tooltip
    this.skullTooltip = this.add.container(sx + 28, sy - 64).setDepth(115).setVisible(false);
    this.skullTooltipBg = this.add.graphics();
    this.skullTooltipText = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '13px',
        color: '#f5efe0',
        lineSpacing: 3,
      })
      .setOrigin(0, 0.5);
    this.skullTooltip.add([this.skullTooltipBg, this.skullTooltipText]);
  }

  private showSkullTooltip(): void {
    const st = this.battle.state;
    const nextWaveDef = WAVES[st.currentWave];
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
    this.skullTooltipBg.clear();
    this.skullTooltipBg.fillStyle(0x171a1f, 0.95);
    this.skullTooltipBg.fillRoundedRect(-10, -h / 2, w, h, 8);
    this.skullTooltipBg.lineStyle(1.8, 0xe0584e, 0.95);
    this.skullTooltipBg.strokeRoundedRect(-10, -h / 2, w, h, 8);
    this.skullTooltip.setVisible(true);
  }

  private renderSkull(state: GameState): void {
    const show = state.status === 'playing' && state.canCallNextWave && state.currentWave < state.totalWaves;
    this.skullContainer.setVisible(show);
    if (!show) {
      this.skullTooltip.setVisible(false);
      return;
    }

    const pulse = 1 + Math.sin(this.time.now / 220) * 0.08;
    this.skullContainer.setScale(pulse);

    const g = this.skullGraphics;
    g.clear();

    // Crimson medallion
    g.fillStyle(0x7a161b, 0.95);
    g.fillCircle(0, 0, 23);
    g.fillStyle(0xc92a2a, 1);
    g.fillCircle(0, 0, 19);

    // Countdown progress ring (if Waves 2..8)
    if (state.waveCountdown !== null) {
      const ratio = Math.max(0, Math.min(1, state.waveCountdown / state.waveCountdownMax));
      g.lineStyle(4, 0x3b1012, 1);
      g.strokeCircle(0, 0, 23);
      g.lineStyle(4, 0xffd452, 1);
      g.beginPath();
      g.arc(0, 0, 23, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      g.strokePath();
      this.skullLabel.setText(`W${state.currentWave + 1} • ${Math.ceil(state.waveCountdown)}s`);
    } else {
      g.lineStyle(3, 0xffd452, 1);
      g.strokeCircle(0, 0, 23);
      this.skullLabel.setText('CALL WAVE 1');
    }

    // Crisp vector skull inside medallion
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
  }

  private createRadialMenuLayer(): void {
    this.radialContainer = this.add.container(0, 0).setDepth(110);
    this.radialTooltip = this.add.container(0, 0).setDepth(118).setVisible(false);
    this.radialTooltipBg = this.add.graphics();
    this.radialTooltipText = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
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
      const plot = BUILD_PLOTS.find((p) => p.id === mode.plotId);
      if (!plot) return;
      this.buildEmptyPlotRing(plot.x, plot.y, plot.id, st.gold);
    } else if (mode.kind === 'tower_menu') {
      const tower = st.towers.find((t) => t.id === mode.towerId);
      if (!tower) return;
      this.buildTowerManageRing(tower, st.gold);
    }
  }

  private buildEmptyPlotRing(cx: number, cy: number, plotId: string, gold: number): void {
    const ringRadius = 68;
    const g = this.add.graphics();
    g.lineStyle(4, 0xdcb45c, 0.78);
    g.strokeCircle(cx, cy, ringRadius);
    g.lineStyle(1.5, 0x262119, 0.85);
    g.strokeCircle(cx, cy, ringRadius + 3);
    this.radialContainer.add(g);

    const offsets: { type: TowerType; angle: number }[] = [
      { type: TOWER_ORDER[0], angle: (-3 * Math.PI) / 4 }, // Top-left: Archer
      { type: TOWER_ORDER[1], angle: -Math.PI / 4 }, // Top-right: Barracks
      { type: TOWER_ORDER[2], angle: (3 * Math.PI) / 4 }, // Bottom-left: Mage
      { type: TOWER_ORDER[3], angle: Math.PI / 4 }, // Bottom-right: Artillery
    ];

    for (const item of offsets) {
      const def = TOWER_DEFS[item.type];
      const cost = def.levels[0].cost;
      const affordable = gold >= cost;
      const bx = cx + Math.cos(item.angle) * ringRadius;
      const by = cy + Math.sin(item.angle) * ringRadius;

      const btnG = this.add.graphics();
      const drawBtn = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(0x121518, 0.75);
        btnG.fillCircle(bx, by + 2, 27);
        btnG.fillStyle(hover && affordable ? 0x3b4452 : affordable ? 0x242b33 : 0x1e2024, 1);
        btnG.fillCircle(bx, by, 26);
        btnG.lineStyle(hover ? 3 : 2, affordable ? (hover ? 0xffe478 : def.accentColor) : 0x5c4444, 1);
        btnG.strokeCircle(bx, by, 26);
        drawTowerIcon(btnG, item.type, bx, by - 3, 0.92);

        // Cost pill at bottom of circle
        btnG.fillStyle(affordable ? 0x2d2412 : 0x3a1c1c, 0.96);
        btnG.fillRoundedRect(bx - 21, by + 13, 42, 16, 6);
        btnG.lineStyle(1, affordable ? 0xe5b94c : 0xa34343, 1);
        btnG.strokeRoundedRect(bx - 21, by + 13, 42, 16, 6);
      };
      drawBtn(false);

      const costTxt = this.add
        .text(bx, by + 21, `${cost}g`, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: affordable ? '#ffd84d' : '#ff7b7b',
        })
        .setOrigin(0.5);

      const nameTxt = this.add
        .text(bx, by - 34, def.shortName, {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#f5efe0',
          stroke: '#141414',
          strokeThickness: 3,
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, 56, 56).setInteractive({ useHandCursor: affordable });
      zone.on('pointerover', () => {
        drawBtn(true);
        this.battle.setPreviewRange(cx, cy, def.levels[0].range, def.accentColor);
        this.showRadialTooltip(cx, cy - 114, `${def.name} (${cost}g) — ${def.description}`);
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
          this.battle.actionBuildTower(plotId, item.type);
        }
      });

      this.radialContainer.add([btnG, costTxt, nameTxt, zone]);
    }
  }

  private buildTowerManageRing(tower: TowerEntity, gold: number): void {
    const cx = tower.x;
    const cy = tower.y;
    const ringRadius = 64;
    const def = TOWER_DEFS[tower.type];
    const upgradeCost = getUpgradeCost(tower);
    const sellRefund = getSellRefund(tower);

    const g = this.add.graphics();
    g.lineStyle(3.5, def.accentColor, 0.8);
    g.strokeCircle(cx, cy, ringRadius);
    this.radialContainer.add(g);

    // Header badge
    const header = this.add
      .text(cx, cy - 104, `${def.name} Lv.${tower.level}`, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe478',
        backgroundColor: 'rgba(20,24,28,0.9)',
        padding: { x: 10, y: 4 },
      })
      .setOrigin(0.5);
    this.radialContainer.add(header);

    // 1. UPGRADE button (top)
    {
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
          fontFamily: 'system-ui, -apple-system, sans-serif',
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
          const nextStats = def.levels[tower.level as 1 | 2];
          this.battle.setPreviewRange(cx, cy, nextStats.range, 0x7ef28d);
          const statDesc =
            tower.type === 'barracks'
              ? `${nextStats.soldierCount} soldiers • ${nextStats.soldierHp} HP • ${nextStats.soldierDamage} dmg`
              : `Dmg ${nextStats.damage} • Range ${nextStats.range}`;
          this.showRadialTooltip(cx, cy + 104, `Upgrade to Lv.${tower.level + 1} (${upgradeCost}g) — ${statDesc}`);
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
          fontFamily: 'system-ui, -apple-system, sans-serif',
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
        this.battle.actionSellTower(tower.id);
      });
      this.radialContainer.add([btnG, label, zone]);
    }

    // 3. RALLY FLAG button (right side — Barracks only!)
    if (tower.type === 'barracks') {
      const bx = cx + ringRadius;
      const by = cy;
      const btnG = this.add.graphics();
      const drawBtn = (hover: boolean) => {
        btnG.clear();
        btnG.fillStyle(hover ? 0x26486e : 0x1d314a, 1);
        btnG.fillCircle(bx, by, 23);
        btnG.lineStyle(hover ? 3 : 2, 0x62c5ff, 1);
        btnG.strokeCircle(bx, by, 23);
        // Flag icon
        btnG.lineStyle(2.2, 0xf2e3b8, 1);
        btnG.beginPath();
        btnG.moveTo(bx - 5, by + 8);
        btnG.lineTo(bx - 5, by - 9);
        btnG.strokePath();
        btnG.fillStyle(0x62c5ff, 1);
        btnG.fillTriangle(bx - 5, by - 9, bx + 9, by - 4, bx - 5, by + 1);
      };
      drawBtn(false);

      const label = this.add
        .text(bx, by + 20, 'Rally', {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#8cd8ff',
          backgroundColor: 'rgba(18,24,32,0.95)',
          padding: { x: 5, y: 1 },
        })
        .setOrigin(0.5);

      const zone = this.add.zone(bx, by, 52, 52).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        drawBtn(true);
        const stats = getTowerStats(tower);
        this.battle.setPreviewRange(cx, cy, stats.range, 0x62c5ff);
        this.showRadialTooltip(cx, cy + 104, 'Set Rally Point — reposition militia along the road');
      });
      zone.on('pointerout', () => {
        drawBtn(false);
        this.battle.clearPreviewRange();
        this.radialTooltip.setVisible(false);
      });
      zone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
        ev.stopPropagation();
        this.battle.consumeUiClick();
        this.battle.beginRallyPick(tower.id);
      });
      this.radialContainer.add([btnG, label, zone]);
    }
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
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffe478',
      })
      .setOrigin(0.5);
    const sub = this.add
      .text(0, 24, 'Press P or click Resume to continue', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '14px',
        color: '#d2dbe3',
      })
      .setOrigin(0.5);

    this.pausedOverlay.add([bg, title, sub]);
  }

  private createStartTip(): void {
    this.startTipBanner = this.add
      .text(
        GAME_WIDTH / 2 + 120,
        GAME_HEIGHT - 24,
        'Click stone plots to build  •  Press [H] or click Sir Gerald to command your Hero  •  Click the Skull (or Space) for Wave 1!',
        {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#f7efd8',
          backgroundColor: 'rgba(20, 25, 22, 0.86)',
          padding: { x: 12, y: 6 },
        },
      )
      .setOrigin(0.5)
      .setDepth(104);
  }

  private showEndScreen(data: {
    status: 'victory' | 'defeat';
    score: number;
    stars: number;
    waveReached: number;
    enemiesKilled: number;
    livesLeft: number;
    bestScore: number;
    bestWave: number;
    isNewBestScore: boolean;
  }): void {
    this.endOverlay.removeAll(true);
    const won = data.status === 'victory';

    const bg = this.add.graphics();
    bg.fillStyle(0x0b0e12, 0.72);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const cardW = 430;
    const cardH = 330;
    bg.fillStyle(0x1b2028, 0.98);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);
    bg.lineStyle(3, won ? 0xf2c94c : 0xd94848, 1);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 16);

    const title = this.add
      .text(0, -124, won ? 'VICTORY!' : 'CASTLE FALLEN', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '36px',
        fontStyle: 'bold',
        color: won ? '#ffe169' : '#ff6b6b',
        stroke: '#121212',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const starLine = won
      ? '★'.repeat(data.stars) + '☆'.repeat(3 - data.stars)
      : `Defeated on Wave ${data.waveReached} / 8`;
    const sub = this.add
      .text(0, -78, starLine, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: won ? '30px' : '18px',
        fontStyle: 'bold',
        color: won ? '#ffd24c' : '#e0c7c7',
      })
      .setOrigin(0.5);

    const statsBody = [
      `Score:  ${data.score.toLocaleString()}${data.isNewBestScore ? '  ✨ NEW RECORD!' : ''}`,
      `Wave Reached:  ${data.waveReached} / 8`,
      `Enemies Slain:  ${data.enemiesKilled}`,
      `Lives Remaining:  ${data.livesLeft} / 20`,
      `All-Time Best:  Wave ${data.bestWave}  •  ${data.bestScore.toLocaleString()} pts`,
    ].join('\n');

    const statsTxt = this.add
      .text(0, 6, statsBody, {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '16px',
        color: '#eef2f6',
        align: 'center',
        lineSpacing: 7,
      })
      .setOrigin(0.5);

    // Play Again button
    const btnY = 114;
    const btnG = this.add.graphics();
    const drawPlayBtn = (hover: boolean) => {
      btnG.clear();
      btnG.fillStyle(hover ? 0x3b8f4c : 0x2d733c, 1);
      btnG.fillRoundedRect(-110, btnY - 24, 220, 48, 10);
      btnG.lineStyle(2, hover ? 0xffe478 : 0x8ef29e, 1);
      btnG.strokeRoundedRect(-110, btnY - 24, 220, 48, 10);
    };
    drawPlayBtn(false);

    const btnTxt = this.add
      .text(0, btnY, '⚔  Play Again', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const btnZone = this.add.zone(0, btnY, 220, 48).setInteractive({ useHandCursor: true });
    btnZone.on('pointerover', () => drawPlayBtn(true));
    btnZone.on('pointerout', () => drawPlayBtn(false));
    btnZone.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev: Phaser.Types.Input.EventData) => {
      ev.stopPropagation();
      this.battle.consumeUiClick();
      this.battle.restartGame();
    });

    this.endOverlay.add([bg, title, sub, statsTxt, btnG, btnTxt, btnZone]);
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
    if (state.currentWave !== this.lastWave) {
      this.lastWave = state.currentWave;
      this.waveText.setText(`Wave ${state.currentWave}/${state.totalWaves}`);
    }
    if (state.paused !== this.lastPaused) {
      this.lastPaused = state.paused;
      this.pauseBtnText.setText(state.paused ? 'Resume' : 'Pause');
      this.pauseBtnText.setColor(state.paused ? '#ffe478' : '#f4efe1');
      this.pausedOverlay.setVisible(state.paused && state.status === 'playing');
    }
    if (state.speedMultiplier !== this.lastSpeed) {
      this.lastSpeed = state.speedMultiplier;
      this.speedBtnText.setText(state.speedMultiplier === 2 ? '2x Speed' : '1x Speed');
      this.speedBtnText.setColor(state.speedMultiplier === 2 ? '#ffe478' : '#f4efe1');
    }
  }

  public refreshBestBadge(): void {
    const saved = loadProgress();
    this.bestText.setText(saved.bestScore > 0 ? `★ Best W${saved.bestWave} • ${saved.bestScore}` : '★ Best: —');
  }
}
