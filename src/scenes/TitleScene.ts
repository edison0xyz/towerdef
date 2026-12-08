import Phaser from 'phaser';
import { DIFFICULTIES, DIFFICULTY_ORDER, GAME_HEIGHT, GAME_VERSION, GAME_WIDTH, getMapWaves, HERO_ORDER, HERO_ROSTER } from '../rules/config.ts';
import { MAP_ORDER, MAPS } from '../rules/maps.ts';
import { loadProgress, saveSelection } from '../rules/storage.ts';
import type { DifficultyId, HeroId, MapId } from '../rules/types.ts';
import { preloadGameSprites } from '../render/spriteManager.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { FONT_DISPLAY, FONT_UI, setupRetinaCamera, TEXT_RESOLUTION } from '../ui/typography.ts';

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: number;
  phase: number;
}

const LOADING_TIPS = [
  'Forging Siege Cannons...',
  'Summoning Sir Gerald...',
  'Igniting Hydra Braziers...',
  'Charging Storm Archmage Spires...',
  'Tempering Glacial Frost Novas...',
  'Manning the Castle Battlements...',
];

export class TitleScene extends Phaser.Scene {
  private bgGraphics!: Phaser.GameObjects.Graphics;
  private fxGraphics!: Phaser.GameObjects.Graphics;
  private loadBarGraphics!: Phaser.GameObjects.Graphics;
  private loadContainer!: Phaser.GameObjects.Container;
  private menuContainer!: Phaser.GameObjects.Container;
  private showcaseContainer!: Phaser.GameObjects.Container;
  private stageModal!: Phaser.GameObjects.Container;

  private loadPctText!: Phaser.GameObjects.Text;
  private loadStatusText!: Phaser.GameObjects.Text;

  private rawLoadProgress = 0;
  private displayProgress = 0;
  private assetsLoaded = false;
  private introReady = false;
  private loadStartTime = 0;
  private embers: EmberParticle[] = [];
  private lightningTimer = 1.6;
  private lightningAlpha = 0;
  private lightningPts: { x: number; y: number }[] = [];
  private dragonSprite?: Phaser.GameObjects.Image;
  private heroSprite?: Phaser.GameObjects.Image;

  private selectedMap: MapId = 'highlands';
  private selectedDiff: DifficultyId = 'normal';
  private selectedHero: HeroId = 'gerald';

  constructor() {
    super('title');
  }

  init(): void {
    const saved = loadProgress();
    this.selectedMap = saved.lastMapId;
    this.selectedDiff = saved.lastDifficulty;
    this.selectedHero = saved.lastHeroId;
    this.rawLoadProgress = 0;
    this.displayProgress = 0;
    this.assetsLoaded = false;
    this.introReady = false;
    this.loadStartTime = performance.now();
    this.lightningTimer = 1.4;
    this.lightningAlpha = 0;
  }

  preload(): void {
    setupRetinaCamera(this);
    this.buildPaintedBackdrop();
    this.initEmbers();
    this.buildLoadingOverlay();

    this.load.on('progress', (val: number) => {
      this.rawLoadProgress = Math.max(this.rawLoadProgress, val);
    });
    this.load.on('complete', () => {
      this.rawLoadProgress = 1;
      this.assetsLoaded = true;
    });

    preloadGameSprites(this);
  }

  create(): void {
    // Ensure progress completes even if textures were already cached on scene restart
    this.assetsLoaded = true;
    this.rawLoadProgress = 1;

    this.showcaseContainer = this.add.container(0, 0).setDepth(12).setAlpha(0);
    this.buildBattlefieldShowcase();

    this.menuContainer = this.add.container(0, 0).setDepth(28).setAlpha(0).setVisible(false);
    this.buildTitleMenuUi();

    this.stageModal = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(45).setVisible(false);

    this.input.keyboard?.on('keydown-ENTER', () => {
      if (this.introReady && !this.stageModal.visible) {
        this.launchBattle();
      }
    });
    this.input.keyboard?.on('keydown-SPACE', () => {
      if (this.introReady && !this.stageModal.visible) {
        this.launchBattle();
      }
    });
  }

  private buildPaintedBackdrop(): void {
    this.bgGraphics = this.add.graphics().setDepth(1);
    const g = this.bgGraphics;

    // 1. Dramatic Twilight-to-War-Sunset Sky bands
    const skyBands: { y: number; h: number; col: number }[] = [
      { y: 0, h: 110, col: 0x0e1320 },
      { y: 110, h: 95, col: 0x192033 },
      { y: 205, h: 85, col: 0x2c263b },
      { y: 290, h: 75, col: 0x522c38 },
      { y: 365, h: 65, col: 0x873b2d },
      { y: 430, h: 55, col: 0xc25c2b },
      { y: 485, h: 235, col: 0x1c1e1c },
    ];
    for (const band of skyBands) {
      g.fillStyle(band.col, 1);
      g.fillRect(0, band.y, GAME_WIDTH, band.h);
    }

    // 2. Warm setting sun / firelight horizon halo behind the fortress valley
    const sunX = GAME_WIDTH * 0.52;
    const sunY = 448;
    const halos = [
      { r: 360, c: 0xd95b26, a: 0.14 },
      { r: 250, c: 0xf48c32, a: 0.22 },
      { r: 155, c: 0xffc65c, a: 0.32 },
      { r: 85, c: 0xfff0ad, a: 0.48 },
    ];
    for (const h of halos) {
      g.fillStyle(h.c, h.a);
      g.fillCircle(sunX, sunY, h.r);
    }

    // 3. Distant jagged war-torn mountain silhouettes
    g.fillStyle(0x1b1929, 0.92);
    g.beginPath();
    g.moveTo(0, 485);
    g.lineTo(130, 325);
    g.lineTo(255, 392);
    g.lineTo(410, 295);
    g.lineTo(545, 396);
    g.lineTo(680, 342);
    g.lineTo(835, 286);
    g.lineTo(985, 372);
    g.lineTo(1140, 275);
    g.lineTo(GAME_WIDTH, 348);
    g.lineTo(GAME_WIDTH, 485);
    g.closePath();
    g.fillPath();

    // 4. Midground ridge & fortified hillside road
    g.fillStyle(0x1f281f, 1);
    g.beginPath();
    g.moveTo(0, 505);
    g.lineTo(190, 448);
    g.lineTo(420, 466);
    g.lineTo(670, 442);
    g.lineTo(930, 412);
    g.lineTo(1140, 395);
    g.lineTo(GAME_WIDTH, 418);
    g.lineTo(GAME_WIDTH, GAME_HEIGHT);
    g.lineTo(0, GAME_HEIGHT);
    g.closePath();
    g.fillPath();

    // 5. Winding warm-lit cobblestone battle road leading up to the Castle
    g.lineStyle(54, 0x3b2f24, 0.92);
    g.beginPath();
    g.moveTo(-20, 650);
    g.lineTo(260, 588);
    g.lineTo(560, 594);
    g.lineTo(840, 535);
    g.lineTo(1080, 492);
    g.strokePath();

    g.lineStyle(38, 0x624d38, 0.85);
    g.beginPath();
    g.moveTo(-20, 650);
    g.lineTo(260, 588);
    g.lineTo(560, 594);
    g.lineTo(840, 535);
    g.lineTo(1080, 492);
    g.strokePath();

    // 7. Foreground dark rocky grass vignette hills
    g.fillStyle(0x141b14, 0.96);
    g.fillEllipse(180, 710, 520, 175);
    g.fillEllipse(1120, 710, 540, 190);
    g.fillStyle(0x0c0f12, 0.55);
    g.fillRect(0, 0, GAME_WIDTH, 92);

    // 8. Ornate Top-Center Heraldic Crest & Crossed Swords behind Title
    const cx = GAME_WIDTH / 2;
    const cy = 152;
    // Crossed steel greatswords behind shield
    g.lineStyle(9, 0x201c1a, 1);
    g.beginPath();
    g.moveTo(cx - 195, cy + 56);
    g.lineTo(cx + 195, cy - 68);
    g.moveTo(cx + 195, cy + 56);
    g.lineTo(cx - 195, cy - 68);
    g.strokePath();

    g.lineStyle(4.5, 0xd9e4f0, 0.92);
    g.beginPath();
    g.moveTo(cx - 190, cy + 54);
    g.lineTo(cx + 190, cy - 66);
    g.moveTo(cx + 190, cy + 54);
    g.lineTo(cx - 190, cy - 66);
    g.strokePath();

    // Sword hilts & golden crossguards
    for (const dir of [-1, 1]) {
      const hx = cx + dir * 165;
      const hy = cy + 46;
      g.fillStyle(0xe8b948, 1);
      g.fillCircle(hx + dir * 24, hy + 8, 7);
      g.lineStyle(5, 0xe8b948, 1);
      g.beginPath();
      g.moveTo(hx - 10, hy - 14);
      g.lineTo(hx + 10, hy + 14);
      g.strokePath();
    }

    // Center crimson & gold royal castle shield emblem
    g.fillStyle(0x161214, 0.94);
    g.beginPath();
    g.moveTo(cx - 72, cy - 72);
    g.lineTo(cx + 72, cy - 72);
    g.lineTo(cx + 72, cy + 10);
    g.lineTo(cx, cy + 68);
    g.lineTo(cx - 72, cy + 10);
    g.closePath();
    g.fillPath();

    g.fillStyle(0x8c1d24, 0.96);
    g.beginPath();
    g.moveTo(cx - 62, cy - 62);
    g.lineTo(cx + 62, cy - 62);
    g.lineTo(cx + 62, cy + 6);
    g.lineTo(cx, cy + 56);
    g.lineTo(cx - 62, cy + 6);
    g.closePath();
    g.fillPath();

    g.lineStyle(4, 0xf2c95c, 1);
    g.beginPath();
    g.moveTo(cx - 66, cy - 66);
    g.lineTo(cx + 66, cy - 66);
    g.lineTo(cx + 66, cy + 8);
    g.lineTo(cx, cy + 61);
    g.lineTo(cx - 66, cy + 8);
    g.closePath();
    g.strokePath();

    // Golden castle battlement crown icon inside shield
    g.fillStyle(0xffde73, 0.92);
    g.fillRect(cx - 26, cy - 42, 52, 22);
    g.fillRect(cx - 26, cy - 52, 11, 12);
    g.fillRect(cx - 5.5, cy - 52, 11, 12);
    g.fillRect(cx + 15, cy - 52, 11, 12);

    // Subtle dark crimson-gold banner backing behind title text
    g.fillStyle(0x161216, 0.86);
    g.fillRoundedRect(cx - 295, cy - 18, 590, 96, 14);
    g.lineStyle(2.8, 0xd8a846, 0.95);
    g.strokeRoundedRect(cx - 295, cy - 18, 590, 96, 14);
    g.lineStyle(1.2, 0xffe89e, 0.55);
    g.strokeRoundedRect(cx - 289, cy - 12, 578, 84, 10);

    // Embossed CASTLE RUSH Title
    this.add
      .text(cx, cy + 16, 'CASTLE RUSH', {
        fontFamily: FONT_DISPLAY,
        fontSize: '58px',
        fontStyle: '800',
        color: '#ffe074',
        stroke: '#1c1008',
        strokeThickness: 8,
        shadow: { offsetX: 0, offsetY: 5, color: '#000000', blur: 10, fill: true },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(22);

    this.add
      .text(cx, cy + 60, 'HOLD THE WALL  •  CRUSH THE SIEGE', {
        fontFamily: FONT_DISPLAY,
        fontSize: '14px',
        fontStyle: '700',
        color: '#f2d9a0',
        letterSpacing: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5)
      .setDepth(22);

    // Dynamic atmospheric FX layer (embers, lightning flashes, torch shimmer)
    this.fxGraphics = this.add.graphics().setDepth(18);
  }

  private initEmbers(): void {
    this.embers = [];
    const palette = [0xffb703, 0xfb8500, 0xff5a1f, 0xffe478];
    for (let i = 0; i < 42; i++) {
      this.embers.push({
        x: Math.random() * GAME_WIDTH,
        y: 260 + Math.random() * (GAME_HEIGHT - 240),
        vx: -14 + Math.random() * 28,
        vy: -(18 + Math.random() * 44),
        size: 1.5 + Math.random() * 3.0,
        alpha: 0.35 + Math.random() * 0.6,
        color: palette[i % palette.length],
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildLoadingOverlay(): void {
    this.loadContainer = this.add.container(GAME_WIDTH / 2, 560).setDepth(30);

    const frameG = this.add.graphics();
    frameG.fillStyle(0x12151c, 0.92);
    frameG.fillRoundedRect(-270, -44, 540, 96, 14);
    frameG.lineStyle(2.5, 0xd4a64a, 0.95);
    frameG.strokeRoundedRect(-270, -44, 540, 96, 14);

    this.loadBarGraphics = this.add.graphics();

    this.loadStatusText = this.add
      .text(-236, -24, LOADING_TIPS[0], {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#e8dfc8',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.loadPctText = this.add
      .text(236, -24, '0%', {
        fontFamily: FONT_DISPLAY,
        fontSize: '15px',
        fontStyle: '800',
        color: '#ffe074',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    const subTip = this.add
      .text(0, 31, 'Preparing war defenses, towers & Sir Gerald...', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#9aa8b8',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.loadContainer.add([frameG, this.loadBarGraphics, this.loadStatusText, this.loadPctText, subTip]);
    this.redrawLoadBar(0);
  }

  private redrawLoadBar(progress: number): void {
    const g = this.loadBarGraphics;
    const clamped = Math.max(0, Math.min(1, progress));
    const bx = -238;
    const by = -6;
    const bw = 476;
    const bh = 22;

    g.clear();
    // Iron forged track
    g.fillStyle(0x1f242e, 1);
    g.fillRoundedRect(bx, by, bw, bh, 8);
    g.lineStyle(1.6, 0x566070, 1);
    g.strokeRoundedRect(bx, by, bw, bh, 8);

    // Molten gold-to-ember progress fill
    const fillW = Math.max(12, Math.round((bw - 4) * clamped));
    if (clamped > 0.01) {
      g.fillStyle(0xd96b1f, 1);
      g.fillRoundedRect(bx + 2, by + 2, fillW, bh - 4, 6);
      g.fillStyle(0xffc947, 0.95);
      g.fillRoundedRect(bx + 2, by + 2, fillW, (bh - 4) * 0.52, 5);
      // Glowing leading spark tip
      g.fillStyle(0xfff6c2, 0.95);
      g.fillCircle(bx + 2 + fillW - 3, by + bh / 2, 7);
    }

    const tipIdx = Math.min(LOADING_TIPS.length - 1, Math.floor(clamped * LOADING_TIPS.length));
    this.loadStatusText.setText(clamped >= 0.99 ? 'Battlefield Ready!' : LOADING_TIPS[tipIdx]);
    this.loadPctText.setText(`${Math.round(clamped * 100)}%`);
  }

  private buildBattlefieldShowcase(): void {
    // Stage the actual hand-painted game sprites into an epic live battlefield diorama!
    const items: Phaser.GameObjects.GameObject[] = [];

    // Ground contact shadows
    const shadows = this.add.graphics();
    const shadowSpots: [number, number, number, number][] = [
      [1082, 478, 175, 58], // Castle
      [890, 442, 76, 32],   // Storm Archmage
      [755, 470, 76, 32],   // Siege Cannon
      [965, 560, 82, 34],   // Tri-Head Hydra
      [182, 492, 76, 32],   // Ice Tower Lv4
      [322, 466, 72, 30],   // Archer Lv4
      [608, 494, 76, 32],   // Barracks Lv5
      [412, 582, 56, 22],   // Sir Gerald Hero
      [256, 616, 48, 18],   // Orc Berserker
      [166, 632, 52, 20],   // Armored Knight
      [104, 594, 58, 22],   // Troll Boss
    ];
    shadows.fillStyle(0x090b0a, 0.52);
    for (const [sx, sy, rw, rh] of shadowSpots) {
      shadows.fillEllipse(sx, sy, rw, rh);
    }
    items.push(shadows);

    // Fortress Castle on right highland cliff
    if (this.textures.exists('landmark-castle')) {
      items.push(this.add.image(1082, 474, 'landmark-castle').setOrigin(0.5, 0.88).setScale(1.12));
    }

    // Five showcase Lv.4 Towers defending the valley
    const towers: [string, number, number, number][] = [
      ['tower-mage-4', 890, 446, 0.72],
      ['tower-artillery-4', 755, 472, 0.76],
      ['tower-hydra-4-tri_hydra', 965, 562, 0.82],
      ['tower-ice-4', 182, 494, 0.74],
      ['tower-archer-4-multishot', 322, 468, 0.7],
      ['tower-barracks-5', 608, 496, 0.74],
    ];
    for (const [key, x, y, sc] of towers) {
      if (this.textures.exists(key)) {
        items.push(this.add.image(x, y, key).setOrigin(0.5, 0.9).setScale(sc));
      }
    }

    // Advancing enemy siege warband on left road
    const foes: [string, number, number, number][] = [
      ['enemy-troll', 102, 596, 0.82],
      ['enemy-deathknight', 176, 634, 0.68],
      ['enemy-berserker', 258, 618, 0.64],
    ];
    for (const [key, x, y, sc] of foes) {
      if (this.textures.exists(key)) {
        items.push(this.add.image(x, y, key).setOrigin(0.5, 0.92).setScale(sc));
      }
    }

    // Soaring Crimson Dragon in the dusk sky (left-mid)
    if (this.textures.exists('enemy-dragon')) {
      this.dragonSprite = this.add.image(232, 248, 'enemy-dragon').setScale(0.95);
      items.push(this.dragonSprite);
    }

    // Selected Hero standing on the road ready for battle!
    const initHeroKey =
      this.selectedHero === 'gerald' ? 'ally-hero-slash' : HERO_ROSTER[this.selectedHero].spriteKey;
    if (this.textures.exists(initHeroKey)) {
      this.heroSprite = this.add
        .image(412, 582, initHeroKey)
        .setOrigin(0.5, 0.92)
        .setScale(0.76)
        .setFlipX(true);
      items.push(this.heroSprite);
    }

    this.showcaseContainer.add(items);
  }

  private buildTitleMenuUi(): void {
    const cx = GAME_WIDTH / 2;

    // Showcase feature ribbon
    const ribbonG = this.add.graphics();
    ribbonG.fillStyle(0x11151d, 0.84);
    ribbonG.fillRoundedRect(cx - 320, 266, 640, 34, 17);
    ribbonG.lineStyle(1.4, 0xc79d46, 0.72);
    ribbonG.strokeRoundedRect(cx - 320, 266, 640, 34, 17);

    const ribbonTxt = this.add
      .text(cx, 283, `v${GAME_VERSION}  •  6 TOWERS  •  WARRIOR / RANGER / NINJA  •  10 WAVES + RAMPAGE MODE`, {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#f2e4c2',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.menuContainer.add([ribbonG, ribbonTxt]);

    // Primary PLAY BATTLE golden war-banner button
    const playY = 556;
    const playW = 292;
    const playH = 62;
    const playG = this.add.graphics();
    const drawPlay = (hover: boolean) => {
      playG.clear();
      playG.fillStyle(0x0c0e12, 0.75);
      playG.fillRoundedRect(cx - playW / 2, playY - playH / 2 + 4, playW, playH, 14);
      playG.fillStyle(hover ? 0x358c48 : 0x256b35, 1);
      playG.fillRoundedRect(cx - playW / 2, playY - playH / 2, playW, playH, 14);
      playG.fillStyle(0xffffff, hover ? 0.14 : 0.08);
      playG.fillRoundedRect(cx - playW / 2 + 4, playY - playH / 2 + 4, playW - 8, playH * 0.44, 10);
      playG.lineStyle(hover ? 3.5 : 2.6, hover ? 0xfff0a3 : 0xe5b94c, 1);
      playG.strokeRoundedRect(cx - playW / 2, playY - playH / 2, playW, playH, 14);
    };
    drawPlay(false);

    const playTxt = this.add
      .text(cx, playY, '⚔  PLAY BATTLE', {
        fontFamily: FONT_DISPLAY,
        fontSize: '24px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#102916',
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const playZone = this.add.zone(cx, playY, playW, playH).setInteractive({ useHandCursor: true });
    playZone.on('pointerover', () => {
      drawPlay(true);
      playTxt.setScale(1.04);
    });
    playZone.on('pointerout', () => {
      drawPlay(false);
      playTxt.setScale(1.0);
    });
    playZone.on('pointerdown', () => this.launchBattle());

    // Secondary STAGE & DIFFICULTY selector button + standalone HTML WIKI button
    const stageY = 632;
    const stageW = 292;
    const stageH = 44;
    const stageG = this.add.graphics();
    const drawStageBtn = (hover: boolean) => {
      stageG.clear();
      stageG.fillStyle(hover ? 0x2f3a4a : 0x1b222d, 0.95);
      stageG.fillRoundedRect(cx - stageW / 2, stageY - stageH / 2, stageW, stageH, 11);
      stageG.lineStyle(2, hover ? 0xffe478 : 0x6f7f94, 1);
      stageG.strokeRoundedRect(cx - stageW / 2, stageY - stageH / 2, stageW, stageH, 11);
    };
    drawStageBtn(false);

    // Wiki & Changelog button (opens wiki.html in a new tab!)
    const wikiX = cx + 244;
    const wikiY = 632;
    const wikiW = 164;
    const wikiH = 44;
    const wikiG = this.add.graphics();
    const drawWikiBtn = (hover: boolean) => {
      wikiG.clear();
      wikiG.fillStyle(hover ? 0x3b2f52 : 0x241d33, 0.95);
      wikiG.fillRoundedRect(wikiX - wikiW / 2, wikiY - wikiH / 2, wikiW, wikiH, 11);
      wikiG.lineStyle(2, hover ? 0xffe478 : 0xa78bfa, 1);
      wikiG.strokeRoundedRect(wikiX - wikiW / 2, wikiY - wikiH / 2, wikiW, wikiH, 11);
    };
    drawWikiBtn(false);
    const wikiTxt = this.add
      .text(wikiX, wikiY, '📖 WIKI & LOG ↗', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ede9fe',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const wikiZone = this.add.zone(wikiX, wikiY, wikiW, wikiH).setInteractive({ useHandCursor: true });
    wikiZone.on('pointerover', () => drawWikiBtn(true));
    wikiZone.on('pointerout', () => drawWikiBtn(false));
    wikiZone.on('pointerdown', () => {
      if (typeof window !== 'undefined') {
        window.open('wiki.html', '_blank', 'noopener,noreferrer');
      }
    });

    const mapName = MAPS[this.selectedMap].name;
    const diffName = DIFFICULTIES[this.selectedDiff].name;
    const heroName = HERO_ROSTER[this.selectedHero].name;
    const stageTxt = this.add
      .text(cx, stageY, `S${MAPS[this.selectedMap].stageNumber}: ${mapName} • ${diffName} • ${heroName} ▾`, {
        fontFamily: FONT_UI,
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#e6edf5',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const stageZone = this.add.zone(cx, stageY, stageW, stageH).setInteractive({ useHandCursor: true });
    stageZone.on('pointerover', () => drawStageBtn(true));
    stageZone.on('pointerout', () => drawStageBtn(false));
    stageZone.on('pointerdown', () => this.openStageModal(stageTxt));

    // Compact 3-Hero quick-select dock right on the Title Screen!
    const heroDockY = 472;
    const heroG = this.add.graphics();
    const heroZones: Phaser.GameObjects.GameObject[] = [heroG];
    const redrawHeroDock = () => {
      heroG.clear();
      HERO_ORDER.forEach((hId, idx) => {
        const hDef = HERO_ROSTER[hId];
        const hx = cx + (idx - 1) * 144;
        const isSel = this.selectedHero === hId;
        heroG.fillStyle(isSel ? 0x263242 : 0x161b23, 0.94);
        heroG.fillRoundedRect(hx - 64, heroDockY - 30, 128, 60, 11);
        heroG.lineStyle(isSel ? 2.8 : 1.5, isSel ? 0xffe478 : hDef.accentColor, isSel ? 1 : 0.72);
        heroG.strokeRoundedRect(hx - 64, heroDockY - 30, 128, 60, 11);
      });
    };
    redrawHeroDock();

    HERO_ORDER.forEach((hId, idx) => {
      const hDef = HERO_ROSTER[hId];
      const hx = cx + (idx - 1) * 144;
      const spr = this.add.image(hx - 36, heroDockY, hDef.spriteKey).setScale(0.32);
      const nm = this.add
        .text(hx + 16, heroDockY - 9, hDef.name, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#f8fafc',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const rl = this.add
        .text(hx + 16, heroDockY + 9, hDef.role.split(' ')[0], {
          fontFamily: FONT_UI,
          fontSize: '10px',
          color: '#cbd5e1',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const hz = this.add.zone(hx, heroDockY, 128, 60).setInteractive({ useHandCursor: true });
      hz.on('pointerdown', () => {
        this.selectedHero = hId;
        saveSelection(this.selectedMap, this.selectedDiff, this.selectedHero);
        redrawHeroDock();
        if (this.heroSprite && this.textures.exists(hDef.spriteKey)) {
          this.heroSprite.setTexture(hDef.spriteKey);
        }
        stageTxt.setText(
          `S${MAPS[this.selectedMap].stageNumber}: ${MAPS[this.selectedMap].name} • ${DIFFICULTIES[this.selectedDiff].name} • ${hDef.name} ▾`,
        );
      });
      heroZones.push(spr, nm, rl, hz);
    });

    const hintTxt = this.add
      .text(cx, 682, 'Select your Hero above  •  Press ENTER or click PLAY BATTLE', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#cbb98e',
        stroke: '#0d0e10',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.menuContainer.add([
      ...heroZones,
      playG,
      playTxt,
      playZone,
      stageG,
      stageTxt,
      stageZone,
      wikiG,
      wikiTxt,
      wikiZone,
      hintTxt,
    ]);
  }

  private openStageModal(labelToSync: Phaser.GameObjects.Text): void {
    this.stageModal.removeAll(true);
    const saved = loadProgress();

    const bg = this.add.graphics();
    bg.fillStyle(0x080a0f, 0.8);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const modalW = 930;
    const modalH = 556;
    bg.fillStyle(0x161b23, 0.98);
    bg.fillRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 16);
    bg.lineStyle(3, 0xd4a64a, 1);
    bg.strokeRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 16);

    const blocker = this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT).setInteractive();
    const title = this.add
      .text(0, -240, 'CASTLE RUSH — CAMPAIGN & DIFFICULTY', {
        fontFamily: FONT_DISPLAY,
        fontSize: '22px',
        fontStyle: '800',
        color: '#ffe478',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.stageModal.add([blocker, bg, title]);

    const swatches: Record<MapId, number> = {
      highlands: 0x4c803a,
      frostpeak: 0x7ca6c4,
      caldera: 0x7d3526,
      shadowmire: 0x264c3c,
      citadel: 0x482463,
      sunken_dunes: 0xa86f34,
      stormspire: 0x1e405c,
    };

    MAP_ORDER.forEach((id, idx) => {
      const m = MAPS[id];
      const rec = saved.mapRecords[id];
      const inTop = idx < 4;
      const cx = inTop ? (idx - 1.5) * 222 : (idx - 5) * 246;
      const cy = inTop ? -134 : 10;
      const w = inTop ? 208 : 230;
      const h = 126;
      const isSel = this.selectedMap === id;
      const isGrand = (m.worldScale ?? 1) < 0.9;

      const cardG = this.add.graphics();
      cardG.fillStyle(isSel ? 0x2a3444 : 0x1e242e, 1);
      cardG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);
      cardG.fillStyle(swatches[id], 0.92);
      cardG.fillRoundedRect(cx - w / 2 + 8, cy - h / 2 + 8, w - 16, 32, 6);
      cardG.lineStyle(isSel ? 3 : 1.5, isSel ? 0xffe478 : isGrand ? 0x38bdf8 : 0x4f5a68, 1);
      cardG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);

      const st = this.add
        .text(cx, cy - 39, `S${m.stageNumber} • ${getMapWaves(id).length}W${isGrand ? ' • GRAND' : ''}`, {
          fontFamily: FONT_DISPLAY,
          fontSize: '11px',
          fontStyle: '800',
          color: '#ffffff',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const nm = this.add
        .text(cx, cy - 6, m.name, {
          fontFamily: FONT_DISPLAY,
          fontSize: '13px',
          fontStyle: '700',
          color: '#f7f1e1',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const sub = this.add
        .text(cx, cy + 14, isGrand ? `${m.caves.length} Caves • ${Math.round(m.enemyHpMult * 100)}% HP` : `${m.caves.length} Lane${m.caves.length > 1 ? 's' : ''}`, {
          fontFamily: FONT_UI,
          fontSize: '10px',
          color: isGrand ? '#7dd3fc' : '#94a3b8',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const stars = rec.bestStars > 0 ? '★'.repeat(rec.bestStars) + '☆'.repeat(3 - rec.bestStars) : '☆☆☆';
      const rc = this.add
        .text(cx, cy + 38, `${stars}  ${rec.bestScore > 0 ? `${rec.bestScore} pts` : 'Ready'}`, {
          fontFamily: FONT_UI,
          fontSize: '12px',
          fontStyle: 'bold',
          color: rec.bestStars > 0 ? '#ffd24c' : '#94a3b8',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const z = this.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => {
        this.selectedMap = id;
        saveSelection(this.selectedMap, this.selectedDiff, this.selectedHero);
        labelToSync.setText(
          `S${MAPS[this.selectedMap].stageNumber}: ${MAPS[this.selectedMap].name} • ${DIFFICULTIES[this.selectedDiff].name} • ${HERO_ROSTER[this.selectedHero].name} ▾`,
        );
        this.openStageModal(labelToSync);
      });

      this.stageModal.add([cardG, st, nm, sub, rc, z]);
    });

    DIFFICULTY_ORDER.forEach((dId, idx) => {
      const d = DIFFICULTIES[dId];
      const cx = (idx - 1) * 242;
      const cy = 132;
      const w = 224;
      const h = 50;
      const isSel = this.selectedDiff === dId;

      const dG = this.add.graphics();
      dG.fillStyle(isSel ? 0x2e3848 : 0x1e242e, 1);
      dG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 9);
      dG.lineStyle(isSel ? 2.6 : 1.5, isSel ? 0xffe478 : 0x4f5a68, 1);
      dG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 9);

      const dt = this.add
        .text(cx, cy - 9, d.name, {
          fontFamily: FONT_UI,
          fontSize: '14px',
          fontStyle: 'bold',
          color: d.color,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const ds = this.add
        .text(cx, cy + 10, d.description, {
          fontFamily: FONT_UI,
          fontSize: '10px',
          color: '#cbd5e1',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const z = this.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });
      z.on('pointerdown', () => {
        this.selectedDiff = dId;
        saveSelection(this.selectedMap, this.selectedDiff, this.selectedHero);
        labelToSync.setText(
          `S${MAPS[this.selectedMap].stageNumber}: ${MAPS[this.selectedMap].name} • ${DIFFICULTIES[this.selectedDiff].name} • ${HERO_ROSTER[this.selectedHero].name} ▾`,
        );
        this.openStageModal(labelToSync);
      });

      this.stageModal.add([dG, dt, ds, z]);
    });

    const btnG = this.add.graphics();
    btnG.fillStyle(0x2b7a3f, 1);
    btnG.fillRoundedRect(-124, 190, 198, 46, 10);
    btnG.lineStyle(2, 0x8ef29e, 1);
    btnG.strokeRoundedRect(-124, 190, 198, 46, 10);
    btnG.fillStyle(0x323a46, 1);
    btnG.fillRoundedRect(88, 190, 108, 46, 10);
    btnG.lineStyle(1.5, 0x6b7785, 1);
    btnG.strokeRoundedRect(88, 190, 108, 46, 10);

    const goTxt = this.add
      .text(-25, 213, 'PLAY NOW', {
        fontFamily: FONT_DISPLAY,
        fontSize: '16px',
        fontStyle: '800',
        color: '#ffffff',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const goZone = this.add.zone(-25, 213, 198, 46).setInteractive({ useHandCursor: true });
    goZone.on('pointerdown', () => this.launchBattle());

    const backTxt = this.add
      .text(142, 213, 'Back', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const backZone = this.add.zone(142, 213, 108, 46).setInteractive({ useHandCursor: true });
    backZone.on('pointerdown', () => this.stageModal.setVisible(false));

    this.stageModal.add([btnG, goTxt, goZone, backTxt, backZone]);
    this.stageModal.setVisible(true);
  }

  private launchBattle(): void {
    soundEngine.unlock();
    soundEngine.playWaveHorn();
    saveSelection(this.selectedMap, this.selectedDiff, this.selectedHero);
    this.scene.start('battle', { mapId: this.selectedMap, difficulty: this.selectedDiff, heroId: this.selectedHero });
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    const timeSec = time / 1000;

    // 1. Smooth forged loading bar sweep (guarantees at least ~0.95s visual loading experience)
    if (!this.introReady) {
      const elapsedSec = (performance.now() - this.loadStartTime) / 1000;
      const minSweep = Math.min(1, elapsedSec / 0.95);
      const target = this.assetsLoaded ? minSweep : Math.min(this.rawLoadProgress, minSweep);
      this.displayProgress += (target - this.displayProgress) * Math.min(1, dt * 10);
      if (this.assetsLoaded && minSweep >= 1 && this.displayProgress > 0.985) {
        this.displayProgress = 1;
        this.introReady = true;
        this.redrawLoadBar(1);
        this.tweens.add({
          targets: this.loadContainer,
          alpha: 0,
          duration: 320,
          onComplete: () => this.loadContainer.setVisible(false),
        });
        this.tweens.add({
          targets: this.showcaseContainer,
          alpha: 1,
          duration: 520,
          ease: 'Sine.easeOut',
        });
        this.menuContainer.setVisible(true);
        this.tweens.add({
          targets: this.menuContainer,
          alpha: 1,
          duration: 480,
          delay: 140,
          ease: 'Sine.easeOut',
        });
      } else {
        this.redrawLoadBar(this.displayProgress);
      }
    }

    // 2. Animate showcase dragon hover & Sir Gerald idle battle readiness
    if (this.dragonSprite) {
      this.dragonSprite.y = 248 + Math.sin(timeSec * 2.8) * 11;
      const frame2 = Math.floor(timeSec * 4.5) % 2 === 1;
      const key = frame2 && this.textures.exists('enemy-dragon-2') ? 'enemy-dragon-2' : 'enemy-dragon';
      if (this.dragonSprite.texture.key !== key) this.dragonSprite.setTexture(key);
    }
    if (this.heroSprite) {
      this.heroSprite.setScale(0.76 + Math.sin(timeSec * 3.4) * 0.012);
    }

    // 3. Periodic dramatic storm lightning flash above Storm Archmage spire
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 2.6 + Math.random() * 2.8;
      this.lightningAlpha = 1;
      this.lightningPts = [];
      let lx = 890 + (Math.random() - 0.5) * 30;
      let ly = 0;
      this.lightningPts.push({ x: lx, y: ly });
      while (ly < 365) {
        ly += 34 + Math.random() * 26;
        lx += (Math.random() - 0.5) * 44;
        this.lightningPts.push({ x: lx, y: Math.min(372, ly) });
      }
    }
    this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 3.4);

    // 4. Render drifting fire embers, torch glow & storm lightning
    const fx = this.fxGraphics;
    fx.clear();

    // Warm torchlight shimmer on the castle & Hydra spire
    const flicker = 0.72 + Math.sin(timeSec * 9.5) * 0.16 + Math.cos(timeSec * 14.3) * 0.1;
    fx.fillStyle(0xff9b32, 0.18 * flicker);
    fx.fillCircle(965, 515, 58);
    fx.fillStyle(0xffb84d, 0.14 * flicker);
    fx.fillCircle(1082, 360, 74);

    // Storm lightning flash
    if (this.lightningAlpha > 0 && this.lightningPts.length >= 2) {
      fx.fillStyle(0xc4b5fd, this.lightningAlpha * 0.12);
      fx.fillRect(0, 0, GAME_WIDTH, 440);

      fx.lineStyle(9, 0x8b5cf6, this.lightningAlpha * 0.45);
      fx.beginPath();
      this.lightningPts.forEach((p, idx) => (idx === 0 ? fx.moveTo(p.x, p.y) : fx.lineTo(p.x, p.y)));
      fx.strokePath();

      fx.lineStyle(3.2, 0xe0f2fe, this.lightningAlpha * 0.95);
      fx.beginPath();
      this.lightningPts.forEach((p, idx) => (idx === 0 ? fx.moveTo(p.x, p.y) : fx.lineTo(p.x, p.y)));
      fx.strokePath();
    }

    // Rising glowing embers across the war horizon
    for (const e of this.embers) {
      e.x += (e.vx + Math.sin(timeSec * 2.2 + e.phase) * 16) * dt;
      e.y += e.vy * dt;
      if (e.y < -10) {
        e.y = GAME_HEIGHT + 12;
        e.x = Math.random() * GAME_WIDTH;
      }
      if (e.x < -10) e.x = GAME_WIDTH + 10;
      if (e.x > GAME_WIDTH + 10) e.x = -10;
      const a = e.alpha * (0.65 + 0.35 * Math.sin(timeSec * 5 + e.phase));
      fx.fillStyle(e.color, a);
      fx.fillCircle(e.x, e.y, e.size);
    }
  }
}
