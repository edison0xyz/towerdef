import Phaser from 'phaser';
import { DIFFICULTIES, DIFFICULTY_ORDER, GAME_HEIGHT, GAME_VERSION, GAME_WIDTH, getMapWaves, HERO_ORDER, HERO_ROSTER } from '../rules/config.ts';
import { MAP_ORDER, MAPS } from '../rules/maps.ts';
import { loadProgress, saveSelection } from '../rules/storage.ts';
import type { DifficultyId, HeroId, MapId } from '../rules/types.ts';
import { addGameSprite, hasGameSprite, preloadGameSprites, setGameSpriteFrame } from '../render/spriteManager.ts';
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
  private heroModal!: Phaser.GameObjects.Container;
  private stageModal!: Phaser.GameObjects.Container;
  private stageBtnLabel?: Phaser.GameObjects.Text;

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

    this.heroModal = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(42).setVisible(false);
    this.stageModal = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2).setDepth(48).setVisible(false);

    const handleConfirm = () => {
      if (!this.introReady || this.stageModal.visible) return;
      if (this.heroModal.visible) {
        this.launchBattle();
      } else {
        this.openHeroSelectScreen();
      }
    };
    this.input.keyboard?.on('keydown-ENTER', handleConfirm);
    this.input.keyboard?.on('keydown-SPACE', handleConfirm);
    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.stageModal.visible) {
        this.stageModal.setVisible(false);
      } else if (this.heroModal.visible) {
        this.heroModal.setVisible(false);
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
      .text(cx, cy + 60, 'DEFEND THE REALM', {
        fontFamily: FONT_DISPLAY,
        fontSize: '14px',
        fontStyle: '700',
        color: '#f2d9a0',
        letterSpacing: 5,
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
    if (hasGameSprite(this, 'landmark-castle')) {
      items.push(addGameSprite(this, 1082, 474, 'landmark-castle').setOrigin(0.5, 0.88).setScale(1.12));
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
      if (hasGameSprite(this, key)) {
        items.push(addGameSprite(this, x, y, key).setOrigin(0.5, 0.9).setScale(sc));
      }
    }

    // Advancing enemy siege warband on left road
    const foes: [string, number, number, number][] = [
      ['enemy-troll', 102, 596, 0.82],
      ['enemy-deathknight', 176, 634, 0.68],
      ['enemy-berserker', 258, 618, 0.64],
    ];
    for (const [key, x, y, sc] of foes) {
      if (hasGameSprite(this, key)) {
        items.push(addGameSprite(this, x, y, key).setOrigin(0.5, 0.92).setScale(sc));
      }
    }

    // Soaring Crimson Dragon in the dusk sky (left-mid)
    if (hasGameSprite(this, 'enemy-dragon')) {
      this.dragonSprite = addGameSprite(this, 232, 248, 'enemy-dragon').setScale(0.95);
      items.push(this.dragonSprite);
    }

    // Selected Hero standing on the road ready for battle!
    const initHeroKey =
      this.selectedHero === 'gerald' ? 'ally-hero-slash' : HERO_ROSTER[this.selectedHero].spriteKey;
    if (hasGameSprite(this, initHeroKey)) {
      this.heroSprite = addGameSprite(this, 412, 582, initHeroKey)
        .setOrigin(0.5, 0.92)
        .setScale(0.76)
        .setFlipX(true);
      items.push(this.heroSprite);
    }

    this.showcaseContainer.add(items);
  }

  private formatStageButtonText(): string {
    const m = MAPS[this.selectedMap];
    const d = DIFFICULTIES[this.selectedDiff];
    return `Stage ${m.stageNumber}: ${m.name} (${d.name})`;
  }

  private buildTitleMenuUi(): void {
    const cx = GAME_WIDTH / 2;

    // Subtle version stamp in the bottom-right corner
    const verTxt = this.add
      .text(GAME_WIDTH - 18, GAME_HEIGHT - 14, `v${GAME_VERSION}`, {
        fontFamily: FONT_UI,
        fontSize: '11px',
        color: '#9e9278',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 1);

    // Primary PLAY button -> opens the dedicated Choose Your Hero screen!
    const playY = 552;
    const playW = 296;
    const playH = 64;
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
      .text(cx, playY, 'PLAY', {
        fontFamily: FONT_DISPLAY,
        fontSize: '26px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#102916',
        strokeThickness: 4,
        letterSpacing: 3,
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
    playZone.on('pointerdown', () => this.openHeroSelectScreen());

    // Secondary Stage & Difficulty button + Wiki button
    const stageY = 630;
    const stageW = 300;
    const stageH = 44;
    const stageX = cx - 78;
    const stageG = this.add.graphics();
    const drawStageBtn = (hover: boolean) => {
      stageG.clear();
      stageG.fillStyle(hover ? 0x2f3a4a : 0x1b222d, 0.95);
      stageG.fillRoundedRect(stageX - stageW / 2, stageY - stageH / 2, stageW, stageH, 11);
      stageG.lineStyle(2, hover ? 0xffe478 : 0x6f7f94, 1);
      stageG.strokeRoundedRect(stageX - stageW / 2, stageY - stageH / 2, stageW, stageH, 11);
    };
    drawStageBtn(false);

    const stageTxt = this.add
      .text(stageX, stageY, this.formatStageButtonText(), {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#e6edf5',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.stageBtnLabel = stageTxt;

    const stageZone = this.add.zone(stageX, stageY, stageW, stageH).setInteractive({ useHandCursor: true });
    stageZone.on('pointerover', () => drawStageBtn(true));
    stageZone.on('pointerout', () => drawStageBtn(false));
    stageZone.on('pointerdown', () => this.openStageModal());

    // Wiki button (opens wiki.html in a new tab)
    const wikiX = cx + 156;
    const wikiY = stageY;
    const wikiW = 140;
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
      .text(wikiX, wikiY, 'Tower Wiki', {
        fontFamily: FONT_UI,
        fontSize: '13px',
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

    const hintTxt = this.add
      .text(cx, 682, 'Press Enter to choose your hero', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#cbb98e',
        stroke: '#0d0e10',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.menuContainer.add([
      verTxt,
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

  private openHeroSelectScreen(): void {
    this.heroModal.removeAll(true);

    const bg = this.add.graphics();
    bg.fillStyle(0x090c12, 0.92);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const panelW = 1040;
    const panelH = 612;
    bg.fillStyle(0x151a24, 0.98);
    bg.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 18);
    bg.lineStyle(3, 0xd4a64a, 0.95);
    bg.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 18);

    const blocker = this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT).setInteractive();

    const title = this.add
      .text(0, -258, 'CHOOSE YOUR HERO', {
        fontFamily: FONT_DISPLAY,
        fontSize: '30px',
        fontStyle: '800',
        color: '#ffe478',
        stroke: '#160f08',
        strokeThickness: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const lead = this.add
      .text(0, -216, 'Heroes are mobile and deal more damage than any tower.', {
        fontFamily: FONT_UI,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#f5efe0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const subLead = this.add
      .text(0, -191, 'Click your hero or press H during battle to move them anywhere on the map. Fallen heroes respawn after 15 seconds.', {
        fontFamily: FONT_UI,
        fontSize: '12px',
        color: '#aeb9c7',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.heroModal.add([blocker, bg, title, lead, subLead]);

    const heroCopy: Record<HeroId, { className: string; summary: string; pathNote: string; portraitScale: number }> = {
      gerald: {
        className: 'WARRIOR',
        summary: 'Does big damage with a giant greatsword or polearm. At Lv. 5, rallies your archers, artillery, and barracks across the map.',
        pathNote: 'Lv. 3 weapons: Greatsword or Polearm',
        portraitScale: 0.96,
      },
      lyra: {
        className: 'RANGER',
        summary: 'Attacks rapidly from long range and calls down a rain of arrows. Excels at picking off flying enemies and distant bosses.',
        pathNote: 'Lv. 3 weapons: Twin Bow or Greatbow',
        portraitScale: 0.78,
      },
      ninja: {
        className: 'NINJA',
        summary: 'Fast and swift. Moves and attacks twice as fast as a warrior. Fight at short range with dual katanas or use throwing stars.',
        pathNote: 'Lv. 3 weapons: Dual Katana or Throwing Stars',
        portraitScale: 0.78,
      },
    };

    HERO_ORDER.forEach((hId, idx) => {
      const hDef = HERO_ROSTER[hId];
      const info = heroCopy[hId];
      const cx = (idx - 1) * 324;
      const cy = 14;
      const w = 300;
      const h = 352;
      const isSel = this.selectedHero === hId;

      const cardG = this.add.graphics();
      const drawCard = (hover: boolean) => {
        cardG.clear();
        cardG.fillStyle(isSel ? 0x243042 : hover ? 0x202938 : 0x1a202b, 1);
        cardG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);
        // Subtle portrait backdrop crest
        cardG.fillStyle(hDef.accentColor, isSel ? 0.16 : 0.08);
        cardG.fillCircle(cx, cy - 66, 72);
        cardG.lineStyle(1.6, hDef.accentColor, isSel ? 0.65 : 0.3);
        cardG.strokeCircle(cx, cy - 66, 72);

        cardG.lineStyle(isSel ? 3.2 : hover ? 2.2 : 1.5, isSel ? 0xffe478 : hover ? 0xd4c59e : 0x455060, 1);
        cardG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);

        if (isSel) {
          cardG.fillStyle(0xe5b94c, 1);
          cardG.fillRoundedRect(cx - 52, cy - h / 2 - 12, 104, 24, 12);
        }
      };
      drawCard(false);

      const selTag = this.add
        .text(cx, cy - h / 2, isSel ? 'SELECTED' : '', {
          fontFamily: FONT_DISPLAY,
          fontSize: '11px',
          fontStyle: '800',
          color: '#1b1408',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const spr = addGameSprite(this, cx, cy - 66, hDef.spriteKey).setScale(info.portraitScale);

      const clsTxt = this.add
        .text(cx, cy + 28, info.className, {
          fontFamily: FONT_DISPLAY,
          fontSize: '20px',
          fontStyle: '800',
          color: isSel ? '#ffe478' : '#f8fafc',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const nameTxt = this.add
        .text(cx, cy + 50, hDef.name, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#93c5fd',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const descTxt = this.add
        .text(cx, cy + 104, info.summary, {
          fontFamily: FONT_UI,
          fontSize: '12.5px',
          color: '#dde5ee',
          align: 'center',
          lineSpacing: 4,
          wordWrap: { width: w - 34 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const pathTxt = this.add
        .text(cx, cy + 154, info.pathNote, {
          fontFamily: FONT_UI,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#cbb98e',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const zone = this.add.zone(cx, cy, w, h).setInteractive({ useHandCursor: true });
      zone.on('pointerover', () => {
        if (!isSel) drawCard(true);
        spr.setScale(info.portraitScale * 1.05);
      });
      zone.on('pointerout', () => {
        drawCard(false);
        spr.setScale(info.portraitScale);
      });
      zone.on('pointerdown', () => {
        this.selectedHero = hId;
        saveSelection(this.selectedMap, this.selectedDiff, this.selectedHero);
        if (this.heroSprite && hasGameSprite(this, hDef.spriteKey)) {
          setGameSpriteFrame(this.heroSprite, hDef.spriteKey);
        }
        this.openHeroSelectScreen();
      });

      this.heroModal.add([cardG, selTag, spr, clsTxt, nameTxt, descTxt, pathTxt, zone]);
    });

    // Bottom Action Bar: Back | Change Stage | Start Battle
    const barY = 246;
    const barG = this.add.graphics();
    // Back button
    barG.fillStyle(0x28313e, 1);
    barG.fillRoundedRect(-470, barY - 24, 128, 48, 10);
    barG.lineStyle(1.6, 0x627082, 1);
    barG.strokeRoundedRect(-470, barY - 24, 128, 48, 10);

    // Stage switcher pill
    barG.fillStyle(0x1f2733, 1);
    barG.fillRoundedRect(-200, barY - 24, 360, 48, 10);
    barG.lineStyle(1.6, 0x5c6b7e, 1);
    barG.strokeRoundedRect(-200, barY - 24, 360, 48, 10);

    // Primary Start Battle button
    barG.fillStyle(0x2b7a3f, 1);
    barG.fillRoundedRect(216, barY - 26, 254, 52, 12);
    barG.lineStyle(2.5, 0xffe478, 1);
    barG.strokeRoundedRect(216, barY - 26, 254, 52, 12);

    const backTxt = this.add
      .text(-406, barY, 'Back', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const backZone = this.add.zone(-406, barY, 128, 48).setInteractive({ useHandCursor: true });
    backZone.on('pointerdown', () => this.heroModal.setVisible(false));

    const stageSummary = this.add
      .text(-20, barY, `${this.formatStageButtonText()}   (Change)`, {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#dce5f0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const stageSwitchZone = this.add.zone(-20, barY, 360, 48).setInteractive({ useHandCursor: true });
    stageSwitchZone.on('pointerdown', () => this.openStageModal());

    const startTxt = this.add
      .text(343, barY, 'START BATTLE', {
        fontFamily: FONT_DISPLAY,
        fontSize: '18px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#102916',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const startZone = this.add.zone(343, barY, 254, 52).setInteractive({ useHandCursor: true });
    startZone.on('pointerdown', () => this.launchBattle());

    this.heroModal.add([barG, backTxt, backZone, stageSummary, stageSwitchZone, startTxt, startZone]);
    this.heroModal.setVisible(true);
  }

  private openStageModal(): void {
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
      .text(0, -240, 'SELECT STAGE & DIFFICULTY', {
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
      const isLarge = (m.worldScale ?? 1) < 0.9;

      const cardG = this.add.graphics();
      cardG.fillStyle(isSel ? 0x2a3444 : 0x1e242e, 1);
      cardG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);
      cardG.fillStyle(swatches[id], 0.92);
      cardG.fillRoundedRect(cx - w / 2 + 8, cy - h / 2 + 8, w - 16, 32, 6);
      cardG.lineStyle(isSel ? 3 : 1.5, isSel ? 0xffe478 : isLarge ? 0x38bdf8 : 0x4f5a68, 1);
      cardG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);

      const st = this.add
        .text(cx, cy - 39, `Stage ${m.stageNumber}${isLarge ? ' (Large)' : ''}`, {
          fontFamily: FONT_DISPLAY,
          fontSize: '12px',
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
        .text(
          cx,
          cy + 14,
          isLarge
            ? `${m.caves.length} caves, ${Math.round(m.enemyHpMult * 100)}% enemy HP`
            : `${m.caves.length} ${m.caves.length > 1 ? 'caves' : 'lane'}, ${getMapWaves(id).length} waves`,
          {
            fontFamily: FONT_UI,
            fontSize: '10px',
            color: isLarge ? '#7dd3fc' : '#94a3b8',
            resolution: TEXT_RESOLUTION,
          },
        )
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
        this.stageBtnLabel?.setText(this.formatStageButtonText());
        if (this.heroModal.visible) this.openHeroSelectScreen();
        this.openStageModal();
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
        this.stageBtnLabel?.setText(this.formatStageButtonText());
        if (this.heroModal.visible) this.openHeroSelectScreen();
        this.openStageModal();
      });

      this.stageModal.add([dG, dt, ds, z]);
    });

    const btnG = this.add.graphics();
    btnG.fillStyle(0x2b7a3f, 1);
    btnG.fillRoundedRect(-132, 190, 214, 46, 10);
    btnG.lineStyle(2, 0x8ef29e, 1);
    btnG.strokeRoundedRect(-132, 190, 214, 46, 10);
    btnG.fillStyle(0x323a46, 1);
    btnG.fillRoundedRect(96, 190, 108, 46, 10);
    btnG.lineStyle(1.5, 0x6b7785, 1);
    btnG.strokeRoundedRect(96, 190, 108, 46, 10);

    const goTxt = this.add
      .text(-25, 213, this.heroModal.visible ? 'CONFIRM' : 'CHOOSE HERO', {
        fontFamily: FONT_DISPLAY,
        fontSize: '15px',
        fontStyle: '800',
        color: '#ffffff',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const goZone = this.add.zone(-25, 213, 214, 46).setInteractive({ useHandCursor: true });
    goZone.on('pointerdown', () => {
      this.stageModal.setVisible(false);
      if (!this.heroModal.visible) {
        this.openHeroSelectScreen();
      }
    });

    const backTxt = this.add
      .text(150, 213, 'Back', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const backZone = this.add.zone(150, 213, 108, 46).setInteractive({ useHandCursor: true });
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
      const key = frame2 && hasGameSprite(this, 'enemy-dragon-2') ? 'enemy-dragon-2' : 'enemy-dragon';
      setGameSpriteFrame(this.dragonSprite, key);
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
