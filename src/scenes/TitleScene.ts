import Phaser from 'phaser';
import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  GAME_HEIGHT,
  GAME_VERSION,
  GAME_WIDTH,
  getMapWaves,
  HERO_ORDER,
  HERO_ROSTER,
} from '../rules/config.ts';
import { MAP_ORDER, MAPS } from '../rules/maps.ts';
import { loadProgress, saveSelection } from '../rules/storage.ts';
import type { DifficultyId, HeroId, MapId } from '../rules/types.ts';
import {
  addGameSprite,
  hasGameSprite,
  preloadGameSprites,
  preloadTitleUiAssets,
  setGameSpriteFrame,
  UI_BACKDROP_KEY,
  UI_LOGO_KEY,
} from '../render/spriteManager.ts';
import { soundEngine } from '../audio/soundEngine.ts';
import { FONT_DISPLAY, FONT_UI, setupRetinaCamera, TEXT_RESOLUTION } from '../ui/typography.ts';
import {
  canToggleFullscreen,
  getViewportMetrics,
  subscribeViewportMetrics,
  toggleLandscapeFullscreen,
  type ViewportMetrics,
} from '../ui/viewport.ts';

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

const LOADING_STAGES = [
  'Loading War Atlas & Painted Sprites...',
  'Charting 7 Campaign Battlefields...',
  'Forging Lv.5 Ultimate Siege Towers...',
  'Tuning Adaptive Medieval Orchestra...',
  'Summoning Realm Heroes...',
];

const LOADING_GAMEPLAY_TIPS_DESKTOP = [
  'Tip: Combine Ice + Fire towers to trigger Thermal Shock (scalding steam burst & armor shred).',
  'Tip: Hit Frozen enemies with Archers or Artillery to trigger Shatter brittle bonus damage.',
  'Tip: Combine Ice + Mage Lightning for Superconduct bonus damage & conductive chain arc.',
  'Tip: Press F in battle to cycle 1x / 2x / 3x speed, or H to reposition your Hero.',
  'Tip: Click the red Skull (or press Space) early for bonus gold and faster spell cooldowns.',
];

const LOADING_GAMEPLAY_TIPS_TOUCH = [
  'Tip: Tap a tower once to preview its attack range & stats, then tap again to build!',
  'Tip: Pinch with two fingers (or use +/-) to zoom in and drag to pan across large maps.',
  'Tip: Combine Ice + Fire for Thermal Shock, Ice + Archer/Cannon for Shatter, or Ice + Mage for Superconduct.',
  'Tip: Tap your Hero on the map or bottom dock to reposition them anywhere during battle.',
  'Tip: Tap the glowing red Skull early for bonus gold and faster spell cooldowns!',
];

// Coordinates matching the 4 torchlit battlements & glowing gate on title-backdrop.jpg (1280x720 display space)
const CASTLE_TORCH_POINTS: { x: number; y: number; r: number }[] = [
  { x: 842, y: 274, r: 34 },
  { x: 922, y: 278, r: 38 },
  { x: 998, y: 266, r: 42 },
  { x: 1094, y: 262, r: 38 },
  { x: 956, y: 360, r: 54 }, // Warm glowing castle gate
];

export class TitleScene extends Phaser.Scene {
  private bgFallbackGraphics!: Phaser.GameObjects.Graphics;
  private backdropImage?: Phaser.GameObjects.Image;
  private vignetteGraphics!: Phaser.GameObjects.Graphics;
  private logoContainer!: Phaser.GameObjects.Container;
  private logoCrestImg?: Phaser.GameObjects.Image;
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
  private loadTipText!: Phaser.GameObjects.Text;

  private rawLoadProgress = 0;
  private displayProgress = 0;
  private assetsLoaded = false;
  private introReady = false;
  private loadStartTime = 0;
  private tipIndex = 0;
  private embers: EmberParticle[] = [];
  private lightningTimer = 2.8;
  private lightningAlpha = 0;
  private lightningPts: { x: number; y: number }[] = [];
  private dragonSprite?: Phaser.GameObjects.Image;
  private heroSprite?: Phaser.GameObjects.Image;

  private selectedMap: MapId = 'highlands';
  private selectedDiff: DifficultyId = 'normal';
  private selectedHero: HeroId = 'gerald';
  private vp: ViewportMetrics = getViewportMetrics();
  private unsubscribeViewport?: () => void;

  constructor() {
    super('title');
  }

  init(): void {
    const saved = loadProgress();
    this.vp = getViewportMetrics();
    this.selectedMap = saved.lastMapId;
    this.selectedDiff = saved.lastDifficulty;
    this.selectedHero = saved.lastHeroId;
    this.rawLoadProgress = 0;
    this.displayProgress = 0;
    this.assetsLoaded = false;
    this.introReady = false;
    this.loadStartTime = performance.now();
    const tips = this.vp.isTouch ? LOADING_GAMEPLAY_TIPS_TOUCH : LOADING_GAMEPLAY_TIPS_DESKTOP;
    this.tipIndex = Math.floor(Math.random() * tips.length);
    this.lightningTimer = 2.4;
    this.lightningAlpha = 0;
    this.backdropImage = undefined;
    this.logoCrestImg = undefined;
    this.dragonSprite = undefined;
    this.heroSprite = undefined;
  }

  preload(): void {
    setupRetinaCamera(this);
    this.buildFallbackBackdrop();
    this.buildLogoHeader();
    this.initEmbers();
    this.buildLoadingOverlay();

    // Immediately show painted key-art backdrop & heraldic logo crest as soon as they stream in!
    this.load.on(`filecomplete-image-${UI_BACKDROP_KEY}`, () => {
      this.attachBackdropImage();
    });
    this.load.on(`filecomplete-image-${UI_LOGO_KEY}`, () => {
      this.attachLogoCrestImage();
    });

    this.load.on('progress', (val: number) => {
      this.rawLoadProgress = Math.max(this.rawLoadProgress, val);
    });
    this.load.on('complete', () => {
      this.rawLoadProgress = 1;
      this.assetsLoaded = true;
    });

    preloadTitleUiAssets(this);
    preloadGameSprites(this);
  }

  create(): void {
    this.assetsLoaded = true;
    this.rawLoadProgress = 1;

    // Ensure painted art attaches even when already cached on scene restart
    this.attachBackdropImage();
    this.attachLogoCrestImage();

    this.showcaseContainer = this.add.container(0, 0).setDepth(12).setAlpha(0);
    this.buildBattlefieldShowcase();

    this.menuContainer = this.add.container(0, 0).setDepth(28).setAlpha(0).setVisible(false);
    this.buildTitleMenuUi();

    const modalOffsetY = -Math.round(this.vp.safeBottomGame * 0.35);
    this.heroModal = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2 + modalOffsetY).setDepth(42).setVisible(false);
    this.stageModal = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT / 2 + modalOffsetY).setDepth(48).setVisible(false);

    this.unsubscribeViewport = subscribeViewportMetrics((next) => {
      const prevBottom = this.vp.safeBottomGame;
      const prevCompact = this.vp.isCompactMobile;
      this.vp = next;
      if (
        (Math.abs(next.safeBottomGame - prevBottom) >= 4 || next.isCompactMobile !== prevCompact) &&
        this.scene.isActive()
      ) {
        const nextModalY = GAME_HEIGHT / 2 - Math.round(next.safeBottomGame * 0.35);
        this.heroModal.setY(nextModalY);
        this.stageModal.setY(nextModalY);
        this.loadContainer.setY(578 - Math.round(next.safeBottomGame * 0.75));
        this.menuContainer.removeAll(true);
        this.buildTitleMenuUi();
      }
    });

    this.events.once('shutdown', () => {
      this.unsubscribeViewport?.();
      this.unsubscribeViewport = undefined;
    });

    // Unlock audio and start soft title theme on first pointer interaction
    this.input.once('pointerdown', () => {
      soundEngine.unlock();
      soundEngine.setMusicIntensity('title');
    });

    const handleConfirm = () => {
      if (!this.introReady || this.stageModal.visible) return;
      soundEngine.unlock();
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

  private buildFallbackBackdrop(): void {
    // Deep twilight canvas fallback visible only for the first ~20ms before title-backdrop.jpg loads
    this.bgFallbackGraphics = this.add.graphics().setDepth(0);
    this.bgFallbackGraphics.fillGradientStyle(0x0c1020, 0x0c1020, 0x2a1c28, 0x2a1c28, 1);
    this.bgFallbackGraphics.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Subtle top & bottom atmospheric framing vignette so logo and buttons always pop cleanly
    this.vignetteGraphics = this.add.graphics().setDepth(4);
    this.vignetteGraphics.fillGradientStyle(0x090c16, 0x090c16, 0x090c16, 0x090c16, 0.72, 0.72, 0, 0);
    this.vignetteGraphics.fillRect(0, 0, GAME_WIDTH, 185);
    this.vignetteGraphics.fillGradientStyle(0x07090e, 0x07090e, 0x07090e, 0x07090e, 0, 0, 0.82, 0.82);
    this.vignetteGraphics.fillRect(0, GAME_HEIGHT - 230, GAME_WIDTH, 230);

    // Dynamic atmospheric FX layer (torch glow, drifting embers, distant lightning)
    this.fxGraphics = this.add.graphics().setDepth(18);
  }

  private attachBackdropImage(): void {
    if (this.backdropImage || !this.textures.exists(UI_BACKDROP_KEY)) return;
    this.backdropImage = this.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, UI_BACKDROP_KEY)
      .setDisplaySize(GAME_WIDTH, GAME_HEIGHT)
      .setDepth(2)
      .setAlpha(0);
    this.tweens.add({
      targets: this.backdropImage,
      alpha: 1,
      duration: 380,
      ease: 'Sine.easeOut',
    });
  }

  private buildLogoHeader(): void {
    const cx = GAME_WIDTH / 2;
    this.logoContainer = this.add.container(cx, 178).setDepth(24);

    // Sculpted heraldic banner ribbon backing behind title text (sits neatly over lower crest ribbons)
    const bannerG = this.add.graphics();
    // Soft feathered warm candlelit halo behind the crest (stays well inside top viewport edge, zero hard rim)
    for (let ring = 5; ring >= 0; ring--) {
      const r = 46 + ring * 14;
      const a = 0.022 * Math.pow(1 - ring / 6, 1.5);
      bannerG.fillStyle(0xffb444, a);
      bannerG.fillCircle(0, -34, r);
    }

    // Tapered heraldic title plaque (sleek angled medieval banner instead of a flat box)
    const drawBanner = (yCenter: number) => {
      const halfW = 296;
      const halfH = 44;
      // Drop shadow
      bannerG.fillStyle(0x07080c, 0.76);
      bannerG.beginPath();
      bannerG.moveTo(-halfW - 18, yCenter + 6);
      bannerG.lineTo(-halfW + 14, yCenter - halfH + 6);
      bannerG.lineTo(halfW - 14, yCenter - halfH + 6);
      bannerG.lineTo(halfW + 18, yCenter + 6);
      bannerG.lineTo(halfW - 14, yCenter + halfH + 6);
      bannerG.lineTo(-halfW + 14, yCenter + halfH + 6);
      bannerG.closePath();
      bannerG.fillPath();

      // Deep dark royal velvet-slate body
      bannerG.fillStyle(0x141118, 0.9);
      bannerG.beginPath();
      bannerG.moveTo(-halfW - 18, yCenter);
      bannerG.lineTo(-halfW + 14, yCenter - halfH);
      bannerG.lineTo(halfW - 14, yCenter - halfH);
      bannerG.lineTo(halfW + 18, yCenter);
      bannerG.lineTo(halfW - 14, yCenter + halfH);
      bannerG.lineTo(-halfW + 14, yCenter + halfH);
      bannerG.closePath();
      bannerG.fillPath();

      // Burnished gold outer trim
      bannerG.lineStyle(2.8, 0xe2b24a, 0.98);
      bannerG.beginPath();
      bannerG.moveTo(-halfW - 18, yCenter);
      bannerG.lineTo(-halfW + 14, yCenter - halfH);
      bannerG.lineTo(halfW - 14, yCenter - halfH);
      bannerG.lineTo(halfW + 18, yCenter);
      bannerG.lineTo(halfW - 14, yCenter + halfH);
      bannerG.lineTo(-halfW + 14, yCenter + halfH);
      bannerG.closePath();
      bannerG.strokePath();

      // Fine warm inner gold hairline
      bannerG.lineStyle(1.1, 0xfff0b2, 0.55);
      bannerG.beginPath();
      bannerG.moveTo(-halfW - 9, yCenter);
      bannerG.lineTo(-halfW + 18, yCenter - halfH + 6);
      bannerG.lineTo(halfW - 18, yCenter - halfH + 6);
      bannerG.lineTo(halfW + 9, yCenter);
      bannerG.lineTo(halfW - 18, yCenter + halfH - 6);
      bannerG.lineTo(-halfW + 18, yCenter + halfH - 6);
      bannerG.closePath();
      bannerG.strokePath();

      // Twin decorative gold corner rivets
      bannerG.fillStyle(0xffe074, 0.95);
      bannerG.fillCircle(-halfW + 2, yCenter, 3.4);
      bannerG.fillCircle(halfW - 2, yCenter, 3.4);
    };
    drawBanner(58);

    // Richly embossed metallic gold CASTLE RUSH wordmark
    const titleMain = this.add
      .text(0, 44, 'CASTLE RUSH', {
        fontFamily: FONT_DISPLAY,
        fontSize: '56px',
        fontStyle: '800',
        color: '#ffe37a',
        stroke: '#1e1007',
        strokeThickness: 9,
        shadow: { offsetX: 0, offsetY: 5, color: '#000000', blur: 10, fill: true },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const subTitle = this.add
      .text(0, 84, '—  DEFEND THE REALM  —', {
        fontFamily: FONT_DISPLAY,
        fontSize: '13px',
        fontStyle: '700',
        color: '#f2dba4',
        letterSpacing: 4,
        stroke: '#120b07',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.logoContainer.add([bannerG, titleMain, subTitle]);
  }

  private attachLogoCrestImage(): void {
    if (this.logoCrestImg || !this.textures.exists(UI_LOGO_KEY)) return;
    // Place the hand-painted Heraldic Shield & Crossed Greatswords crest right above/behind the banner!
    this.logoCrestImg = this.add
      .image(0, -48, UI_LOGO_KEY)
      .setOrigin(0.5)
      .setScale(0.54)
      .setAlpha(0);
    // Insert behind the banner & text inside logoContainer so the swords & castle shield crown the title!
    this.logoContainer.addAt(this.logoCrestImg, 0);
    this.tweens.add({
      targets: this.logoCrestImg,
      alpha: 1,
      duration: 420,
      ease: 'Sine.easeOut',
    });
  }

  private initEmbers(): void {
    this.embers = [];
    const palette = [0xffb703, 0xfb8500, 0xff5a1f, 0xffe478];
    for (let i = 0; i < 38; i++) {
      this.embers.push({
        x: Math.random() * GAME_WIDTH,
        y: 240 + Math.random() * (GAME_HEIGHT - 220),
        vx: -12 + Math.random() * 24,
        vy: -(16 + Math.random() * 40),
        size: 1.4 + Math.random() * 2.8,
        alpha: 0.35 + Math.random() * 0.58,
        color: palette[i % palette.length],
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildLoadingOverlay(): void {
    this.loadContainer = this.add
      .container(GAME_WIDTH / 2, 578 - Math.round(this.vp.safeBottomGame * 0.75))
      .setDepth(30);

    const panelW = 640;
    const panelH = 122;
    const frameG = this.add.graphics();
    // Soft shadow
    frameG.fillStyle(0x06080c, 0.65);
    frameG.fillRoundedRect(-panelW / 2, -panelH / 2 + 5, panelW, panelH, 16);
    // Forged dark-slate glass card
    frameG.fillStyle(0x10141d, 0.9);
    frameG.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    frameG.lineStyle(2.4, 0xd4a64a, 0.95);
    frameG.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 16);
    frameG.lineStyle(1, 0xffe89e, 0.35);
    frameG.strokeRoundedRect(-panelW / 2 + 5, -panelH / 2 + 5, panelW - 10, panelH - 10, 12);

    this.loadBarGraphics = this.add.graphics();

    this.loadStatusText = this.add
      .text(-286, -34, LOADING_STAGES[0], {
        fontFamily: FONT_UI,
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f5efe0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0, 0.5);

    this.loadPctText = this.add
      .text(286, -34, '0%', {
        fontFamily: FONT_DISPLAY,
        fontSize: '15px',
        fontStyle: '800',
        color: '#ffe074',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 0.5);

    const tips = this.vp.isTouch ? LOADING_GAMEPLAY_TIPS_TOUCH : LOADING_GAMEPLAY_TIPS_DESKTOP;
    this.loadTipText = this.add
      .text(0, 36, tips[this.tipIndex % tips.length], {
        fontFamily: FONT_UI,
        fontSize: this.vp.isCompactMobile ? '13px' : '12px',
        color: '#c9d4e2',
        align: 'center',
        wordWrap: { width: panelW - 56 },
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    this.loadContainer.add([frameG, this.loadBarGraphics, this.loadStatusText, this.loadPctText, this.loadTipText]);
    this.redrawLoadBar(0);
  }

  private redrawLoadBar(progress: number): void {
    const g = this.loadBarGraphics;
    const clamped = Math.max(0, Math.min(1, progress));
    const bx = -286;
    const by = -12;
    const bw = 572;
    const bh = 22;

    g.clear();
    // Recessed forged-iron channel
    g.fillStyle(0x1b212c, 1);
    g.fillRoundedRect(bx, by, bw, bh, 8);
    g.lineStyle(1.6, 0x566275, 0.95);
    g.strokeRoundedRect(bx, by, bw, bh, 8);

    // Molten crimson-amber-gold fill bar
    const fillW = Math.max(12, Math.round((bw - 4) * clamped));
    if (clamped > 0.01) {
      g.fillStyle(0xc85518, 1);
      g.fillRoundedRect(bx + 2, by + 2, fillW, bh - 4, 6);
      g.fillStyle(0xf5a623, 0.96);
      g.fillRoundedRect(bx + 2, by + 2, fillW, (bh - 4) * 0.62, 5);
      g.fillStyle(0xfff1a8, 0.6);
      g.fillRoundedRect(bx + 3, by + 3, Math.max(8, fillW - 2), 4, 3);
      // Glowing ember spark at leading tip
      g.fillStyle(0xfff8cc, 0.95);
      g.fillCircle(bx + 2 + fillW - 3, by + bh / 2, 6.5);
    }

    const stageIdx = Math.min(LOADING_STAGES.length - 1, Math.floor(clamped * LOADING_STAGES.length));
    this.loadStatusText.setText(clamped >= 0.99 ? 'Battlefield Ready!' : LOADING_STAGES[stageIdx]);
    this.loadPctText.setText(`${Math.round(clamped * 100)}%`);
  }

  private buildBattlefieldShowcase(): void {
    // Tasteful live sprites integrated naturally into the painted key-art landscape
    const items: Phaser.GameObjects.GameObject[] = [];

    const shadows = this.add.graphics();
    shadows.fillStyle(0x090b0a, 0.5);
    shadows.fillEllipse(252, 616, 62, 22); // Selected Hero shadow on cobblestone road
    items.push(shadows);

    // Soaring Crimson Dragon patrolling the left twilight sky
    if (hasGameSprite(this, 'enemy-dragon')) {
      this.dragonSprite = addGameSprite(this, 214, 214, 'enemy-dragon').setScale(0.92);
      items.push(this.dragonSprite);
    }

    // Selected Hero standing watch on the winding cobblestone battle road
    const initHeroKey =
      this.selectedHero === 'gerald' ? 'ally-hero-slash' : HERO_ROSTER[this.selectedHero].spriteKey;
    if (hasGameSprite(this, initHeroKey)) {
      this.heroSprite = addGameSprite(this, 252, 614, initHeroKey)
        .setOrigin(0.5, 0.92)
        .setScale(0.84)
        .setFlipX(false);
      items.push(this.heroSprite);
    }

    this.showcaseContainer.add(items);
  }

  private formatStageButtonText(compact = false): string {
    const m = MAPS[this.selectedMap];
    const d = DIFFICULTIES[this.selectedDiff];
    if (compact) {
      const shortDiff = d.id === 'veteran' ? 'Interm.' : d.name;
      return `Stage ${m.stageNumber}: ${m.name} (${shortDiff})`;
    }
    return `Stage ${m.stageNumber}: ${m.name} (${d.name})`;
  }

  private buildTitleMenuUi(): void {
    const cx = GAME_WIDTH / 2;
    const compact = this.vp.isCompactMobile;
    const safeB = this.vp.safeBottomGame;
    const safeR = this.vp.safeRightGame;

    // Subtle version stamp in the bottom-right corner (lifted clear of iPhone Home Indicator)
    const verTxt = this.add
      .text(GAME_WIDTH - 18 - safeR, GAME_HEIGHT - 14 - safeB, `v${GAME_VERSION}`, {
        fontFamily: FONT_UI,
        fontSize: compact ? '13px' : '12px',
        color: '#b8aa8c',
        stroke: '#0a0c10',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(1, 1);

    // Primary PLAY button -> opens the dedicated Choose Your Hero screen!
    const liftY = Math.round(safeB * 0.85);
    const playY = 548 - liftY;
    const playW = compact ? 336 : 312;
    const playH = compact ? 68 : 64;
    const playG = this.add.graphics();
    const drawPlay = (hover: boolean) => {
      playG.clear();
      playG.fillStyle(0x090c10, 0.82);
      playG.fillRoundedRect(cx - playW / 2, playY - playH / 2 + 5, playW, playH, 14);
      playG.fillStyle(hover ? 0x358f48 : 0x246b34, 1);
      playG.fillRoundedRect(cx - playW / 2, playY - playH / 2, playW, playH, 14);
      playG.fillStyle(0xffffff, hover ? 0.16 : 0.09);
      playG.fillRoundedRect(cx - playW / 2 + 4, playY - playH / 2 + 4, playW - 8, playH * 0.44, 10);
      playG.lineStyle(hover ? 3.5 : 2.6, hover ? 0xfff0a3 : 0xe5b94c, 1);
      playG.strokeRoundedRect(cx - playW / 2, playY - playH / 2, playW, playH, 14);
    };
    drawPlay(false);

    const playTxt = this.add
      .text(cx, playY, 'PLAY', {
        fontFamily: FONT_DISPLAY,
        fontSize: compact ? '28px' : '26px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#102916',
        strokeThickness: 4,
        letterSpacing: 4,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const playZone = this.add.zone(cx, playY, playW, playH + 6).setInteractive({ useHandCursor: true });
    playZone.on('pointerover', () => {
      drawPlay(true);
      playTxt.setScale(1.04);
    });
    playZone.on('pointerout', () => {
      drawPlay(false);
      playTxt.setScale(1.0);
    });
    playZone.on('pointerdown', () => {
      soundEngine.unlock();
      this.openHeroSelectScreen();
    });

    // Secondary Stage & Difficulty button + Wiki button (+ optional Fullscreen button on supported touch devices)
    const showFsBtn = this.vp.isTouch && canToggleFullscreen();
    const stageY = 626 - liftY;
    const stageW = compact ? 392 : 376;
    const stageH = compact ? 48 : 44;
    const wikiW = compact ? 156 : 148;
    const fsW = showFsBtn ? 124 : 0;
    const gap = 14;
    const totalRowW = stageW + gap + wikiW + (showFsBtn ? gap + fsW : 0);
    const stageX = cx - totalRowW / 2 + stageW / 2;
    const wikiX = stageX + stageW / 2 + gap + wikiW / 2;
    const fsX = wikiX + wikiW / 2 + gap + fsW / 2;

    const stageG = this.add.graphics();
    const drawStageBtn = (hover: boolean) => {
      stageG.clear();
      stageG.fillStyle(hover ? 0x2c384a : 0x18202c, 0.94);
      stageG.fillRoundedRect(stageX - stageW / 2, stageY - stageH / 2, stageW, stageH, 11);
      stageG.lineStyle(2, hover ? 0xffe478 : 0x71839c, 1);
      stageG.strokeRoundedRect(stageX - stageW / 2, stageY - stageH / 2, stageW, stageH, 11);
    };
    drawStageBtn(false);

    const stageTxt = this.add
      .text(stageX, stageY, this.formatStageButtonText(), {
        fontFamily: FONT_UI,
        fontSize: compact ? '14.5px' : '13px',
        fontStyle: 'bold',
        color: '#eef3f9',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.stageBtnLabel = stageTxt;

    const stageZone = this.add.zone(stageX, stageY, stageW, stageH + 6).setInteractive({ useHandCursor: true });
    stageZone.on('pointerover', () => drawStageBtn(true));
    stageZone.on('pointerout', () => drawStageBtn(false));
    stageZone.on('pointerdown', () => {
      soundEngine.unlock();
      this.openStageModal();
    });

    // Wiki button (opens wiki.html in a new tab or navigates cleanly if popups blocked on standalone mobile)
    const wikiH = stageH;
    const wikiG = this.add.graphics();
    const drawWikiBtn = (hover: boolean) => {
      wikiG.clear();
      wikiG.fillStyle(hover ? 0x3b2f56 : 0x221b33, 0.94);
      wikiG.fillRoundedRect(wikiX - wikiW / 2, stageY - wikiH / 2, wikiW, wikiH, 11);
      wikiG.lineStyle(2, hover ? 0xffe478 : 0xa78bfa, 1);
      wikiG.strokeRoundedRect(wikiX - wikiW / 2, stageY - wikiH / 2, wikiW, wikiH, 11);
    };
    drawWikiBtn(false);
    const wikiTxt = this.add
      .text(wikiX, stageY, '📖 Tower Wiki', {
        fontFamily: FONT_UI,
        fontSize: compact ? '14.5px' : '13px',
        fontStyle: 'bold',
        color: '#ede9fe',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const wikiZone = this.add.zone(wikiX, stageY, wikiW, wikiH + 6).setInteractive({ useHandCursor: true });
    wikiZone.on('pointerover', () => drawWikiBtn(true));
    wikiZone.on('pointerout', () => drawWikiBtn(false));
    wikiZone.on('pointerdown', () => {
      if (typeof window !== 'undefined') {
        const opened = window.open('wiki.html', '_blank', 'noopener,noreferrer');
        if (!opened) window.location.href = 'wiki.html';
      }
    });

    const extraFsNodes: Phaser.GameObjects.GameObject[] = [];
    if (showFsBtn) {
      const fsG = this.add.graphics();
      const drawFsBtn = (hover: boolean) => {
        fsG.clear();
        fsG.fillStyle(hover ? 0x234157 : 0x162735, 0.94);
        fsG.fillRoundedRect(fsX - fsW / 2, stageY - stageH / 2, fsW, stageH, 11);
        fsG.lineStyle(2, hover ? 0xffe478 : 0x38bdf8, 1);
        fsG.strokeRoundedRect(fsX - fsW / 2, stageY - stageH / 2, fsW, stageH, 11);
      };
      drawFsBtn(false);
      const fsTxt = this.add
        .text(fsX, stageY, '⛶ Fullscreen', {
          fontFamily: FONT_UI,
          fontSize: '13.5px',
          fontStyle: 'bold',
          color: '#e0f2fe',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const fsZone = this.add.zone(fsX, stageY, fsW, stageH + 6).setInteractive({ useHandCursor: true });
      fsZone.on('pointerover', () => drawFsBtn(true));
      fsZone.on('pointerout', () => drawFsBtn(false));
      fsZone.on('pointerdown', () => {
        soundEngine.unlock();
        void toggleLandscapeFullscreen();
      });
      extraFsNodes.push(fsG, fsTxt, fsZone);
    }

    const hintCopy = this.vp.isTouch
      ? 'Tap PLAY to choose your hero  ·  7 Stages · 3 Heroes · Pinch to Zoom'
      : 'Press Enter to choose your hero  ·  7 Stages · 3 Heroes · Elemental Combos';
    const hintTxt = this.add
      .text(cx, 680 - liftY, hintCopy, {
        fontFamily: FONT_UI,
        fontSize: compact ? '13px' : '12px',
        color: '#d8c79e',
        stroke: '#0b0c10',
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
      ...extraFsNodes,
      hintTxt,
    ]);
  }

  private openHeroSelectScreen(): void {
    this.heroModal.removeAll(true);

    const bg = this.add.graphics();
    bg.fillStyle(0x090c12, 0.9);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const panelW = 1048;
    const panelH = 620;
    bg.fillStyle(0x151a24, 0.98);
    bg.fillRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 18);
    bg.lineStyle(3, 0xd4a64a, 0.95);
    bg.strokeRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 18);

    const blocker = this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT).setInteractive();

    const title = this.add
      .text(0, -262, 'CHOOSE YOUR HERO', {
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
      .text(0, -220, 'Heroes are mobile and deal more damage than any single tower.', {
        fontFamily: FONT_UI,
        fontSize: '15.5px',
        fontStyle: 'bold',
        color: '#f5efe0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);

    const subLead = this.add
      .text(
        0,
        -194,
        this.vp.isTouch
          ? 'Tap your hero during battle to move them anywhere. Fallen heroes respawn after 15 seconds.'
          : 'Click your hero or press H during battle to move them anywhere. Fallen heroes respawn after 15 seconds.',
        {
          fontFamily: FONT_UI,
          fontSize: '12px',
          color: '#aeb9c7',
          align: 'center',
          wordWrap: { width: panelW - 80 },
          resolution: TEXT_RESOLUTION,
        },
      )
      .setOrigin(0.5);

    this.heroModal.add([blocker, bg, title, lead, subLead]);

    const heroCopy: Record<HeroId, { className: string; summary: string; pathNote: string; portraitScale: number }> = {
      gerald: {
        className: 'WARRIOR',
        summary:
          'Deals heavy melee damage with a greatsword or polearm. At Lv. 5, rallies Archers, Artillery, and Barracks across the map.',
        pathNote: 'Lv. 3 Weapons: Greatsword · Polearm',
        portraitScale: 0.94,
      },
      lyra: {
        className: 'RANGER',
        summary:
          'Attacks rapidly from long range and calls down a rain of arrows. Excels at picking off flying enemies and distant bosses.',
        pathNote: 'Lv. 3 Weapons: Twin Bow · Greatbow',
        portraitScale: 0.78,
      },
      ninja: {
        className: 'SHINOBI',
        summary:
          'Swift assassin moving and striking twice as fast as a Warrior. Fight close-range with dual katanas or hurl throwing stars.',
        pathNote: 'Lv. 3 Weapons: Dual Katana · Claw Stars',
        portraitScale: 0.78,
      },
    };

    HERO_ORDER.forEach((hId, idx) => {
      const hDef = HERO_ROSTER[hId];
      const info = heroCopy[hId];
      const cx = (idx - 1) * 326;
      const cy = 12;
      const w = 304;
      const h = 356;
      const isSel = this.selectedHero === hId;

      const cardG = this.add.graphics();
      const drawCard = (hover: boolean) => {
        cardG.clear();
        cardG.fillStyle(isSel ? 0x243042 : hover ? 0x202938 : 0x1a202b, 1);
        cardG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);
        cardG.fillStyle(hDef.accentColor, isSel ? 0.16 : 0.08);
        cardG.fillCircle(cx, cy - 72, 70);
        cardG.lineStyle(1.6, hDef.accentColor, isSel ? 0.65 : 0.3);
        cardG.strokeCircle(cx, cy - 72, 70);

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

      const spr = addGameSprite(this, cx, cy - 72, hDef.spriteKey).setScale(info.portraitScale);

      const clsTxt = this.add
        .text(cx, cy + 20, info.className, {
          fontFamily: FONT_DISPLAY,
          fontSize: '20px',
          fontStyle: '800',
          color: isSel ? '#ffe478' : '#f8fafc',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const nameTxt = this.add
        .text(cx, cy + 43, hDef.name, {
          fontFamily: FONT_UI,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#93c5fd',
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const descTxt = this.add
        .text(cx, cy + 100, info.summary, {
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
          align: 'center',
          wordWrap: { width: w - 24 },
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

    // Bottom Action Bar: Back (128) | Change Stage (456 - plenty of space!) | Start Battle (264)
    const barY = 248;
    const barG = this.add.graphics();
    // Back button
    barG.fillStyle(0x28313e, 1);
    barG.fillRoundedRect(-478, barY - 24, 128, 48, 10);
    barG.lineStyle(1.6, 0x627082, 1);
    barG.strokeRoundedRect(-478, barY - 24, 128, 48, 10);

    // Wide Stage switcher pill
    barG.fillStyle(0x1f2733, 1);
    barG.fillRoundedRect(-276, barY - 24, 456, 48, 10);
    barG.lineStyle(1.6, 0x5c6b7e, 1);
    barG.strokeRoundedRect(-276, barY - 24, 456, 48, 10);

    // Primary Start Battle button
    barG.fillStyle(0x2b7a3f, 1);
    barG.fillRoundedRect(214, barY - 26, 264, 52, 12);
    barG.lineStyle(2.5, 0xffe478, 1);
    barG.strokeRoundedRect(214, barY - 26, 264, 52, 12);

    const backTxt = this.add
      .text(-414, barY, 'Back', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const backZone = this.add.zone(-414, barY, 128, 48).setInteractive({ useHandCursor: true });
    backZone.on('pointerdown', () => this.heroModal.setVisible(false));

    const stageSummary = this.add
      .text(-48, barY, `${this.formatStageButtonText(true)}  ·  Change`, {
        fontFamily: FONT_UI,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#dce5f0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const stageSwitchZone = this.add.zone(-48, barY, 456, 48).setInteractive({ useHandCursor: true });
    stageSwitchZone.on('pointerdown', () => this.openStageModal());

    const startTxt = this.add
      .text(346, barY, 'START BATTLE', {
        fontFamily: FONT_DISPLAY,
        fontSize: '18px',
        fontStyle: '800',
        color: '#ffffff',
        stroke: '#102916',
        strokeThickness: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const startZone = this.add.zone(346, barY, 264, 52).setInteractive({ useHandCursor: true });
    startZone.on('pointerdown', () => this.launchBattle());

    this.heroModal.add([barG, backTxt, backZone, stageSummary, stageSwitchZone, startTxt, startZone]);
    this.heroModal.setVisible(true);
  }

  private openStageModal(): void {
    this.stageModal.removeAll(true);
    const saved = loadProgress();

    const bg = this.add.graphics();
    bg.fillStyle(0x080a0f, 0.84);
    bg.fillRect(-GAME_WIDTH / 2, -GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT);

    const modalW = 964;
    const modalH = 594;
    bg.fillStyle(0x161b23, 0.98);
    bg.fillRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 16);
    bg.lineStyle(3, 0xd4a64a, 1);
    bg.strokeRoundedRect(-modalW / 2, -modalH / 2, modalW, modalH, 16);

    const blocker = this.add.zone(0, 0, GAME_WIDTH, GAME_HEIGHT).setInteractive();
    const title = this.add
      .text(0, -258, 'SELECT STAGE & DIFFICULTY', {
        fontFamily: FONT_DISPLAY,
        fontSize: '23px',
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
      const cx = inTop ? (idx - 1.5) * 228 : (idx - 5) * 262;
      const cy = inTop ? -152 : -10;
      const w = inTop ? 214 : 244;
      const h = 124;
      const isSel = this.selectedMap === id;
      const isLarge = (m.worldScale ?? 1) < 0.9;

      const cardG = this.add.graphics();
      cardG.fillStyle(isSel ? 0x2a3444 : 0x1e242e, 1);
      cardG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);
      cardG.fillStyle(swatches[id], 0.92);
      cardG.fillRoundedRect(cx - w / 2 + 8, cy - h / 2 + 8, w - 16, 30, 6);
      cardG.lineStyle(isSel ? 3 : 1.5, isSel ? 0xffe478 : isLarge ? 0x38bdf8 : 0x4f5a68, 1);
      cardG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);

      const st = this.add
        .text(cx, cy - 39, `Stage ${m.stageNumber}${isLarge ? ' (Large)' : ''}`, {
          fontFamily: FONT_DISPLAY,
          fontSize: '12px',
          fontStyle: '800',
          color: '#ffffff',
          stroke: '#10141a',
          strokeThickness: 2.5,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const nm = this.add
        .text(cx, cy - 6, m.name, {
          fontFamily: FONT_DISPLAY,
          fontSize: '13px',
          fontStyle: '700',
          color: '#f7f1e1',
          align: 'center',
          wordWrap: { width: w - 18 },
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);

      const sub = this.add
        .text(
          cx,
          cy + 16,
          isLarge
            ? `${m.caves.length} caves · ${Math.round(m.enemyHpMult * 100)}% enemy HP`
            : `${m.caves.length} ${m.caves.length > 1 ? 'caves' : 'lane'} · ${getMapWaves(id).length} waves`,
          {
            fontFamily: FONT_UI,
            fontSize: '10.5px',
            color: isLarge ? '#7dd3fc' : '#94a3b8',
            align: 'center',
            wordWrap: { width: w - 18 },
            resolution: TEXT_RESOLUTION,
          },
        )
        .setOrigin(0.5);

      const stars = rec.bestStars > 0 ? '★'.repeat(rec.bestStars) + '☆'.repeat(3 - rec.bestStars) : '☆☆☆';
      const rc = this.add
        .text(cx, cy + 39, `${stars}  ${rec.bestScore > 0 ? `${rec.bestScore.toLocaleString()} pts` : 'Ready'}`, {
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

    // Difficulty header + wide spacious cards (280x62 with wordWrap so text NEVER overflows or collides!)
    const diffHdr = this.add
      .text(0, 82, 'DIFFICULTY', {
        fontFamily: FONT_DISPLAY,
        fontSize: '13px',
        fontStyle: '700',
        color: '#d4c59e',
        letterSpacing: 3,
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    this.stageModal.add(diffHdr);

    DIFFICULTY_ORDER.forEach((dId, idx) => {
      const d = DIFFICULTIES[dId];
      const cx = (idx - 1) * 296;
      const cy = 132;
      const w = 280;
      const h = 62;
      const isSel = this.selectedDiff === dId;

      const dG = this.add.graphics();
      dG.fillStyle(isSel ? 0x2e3848 : 0x1e242e, 1);
      dG.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);
      dG.lineStyle(isSel ? 2.8 : 1.5, isSel ? 0xffe478 : 0x4f5a68, 1);
      dG.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 10);

      const dt = this.add
        .text(cx, cy - 12, d.name, {
          fontFamily: FONT_UI,
          fontSize: '15px',
          fontStyle: 'bold',
          color: d.color,
          resolution: TEXT_RESOLUTION,
        })
        .setOrigin(0.5);
      const ds = this.add
        .text(cx, cy + 12, d.description, {
          fontFamily: FONT_UI,
          fontSize: '11px',
          color: '#cbd5e1',
          align: 'center',
          wordWrap: { width: w - 20 },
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

    const btnY = 232;
    const btnG = this.add.graphics();
    btnG.fillStyle(0x2b7a3f, 1);
    btnG.fillRoundedRect(-142, btnY - 24, 224, 48, 10);
    btnG.lineStyle(2, 0x8ef29e, 1);
    btnG.strokeRoundedRect(-142, btnY - 24, 224, 48, 10);
    btnG.fillStyle(0x323a46, 1);
    btnG.fillRoundedRect(98, btnY - 24, 114, 48, 10);
    btnG.lineStyle(1.5, 0x6b7785, 1);
    btnG.strokeRoundedRect(98, btnY - 24, 114, 48, 10);

    const goTxt = this.add
      .text(-30, btnY, this.heroModal.visible ? 'CONFIRM' : 'CHOOSE HERO', {
        fontFamily: FONT_DISPLAY,
        fontSize: '15.5px',
        fontStyle: '800',
        color: '#ffffff',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const goZone = this.add.zone(-30, btnY, 224, 48).setInteractive({ useHandCursor: true });
    goZone.on('pointerdown', () => {
      this.stageModal.setVisible(false);
      if (!this.heroModal.visible) {
        this.openHeroSelectScreen();
      }
    });

    const backTxt = this.add
      .text(155, btnY, 'Back', {
        fontFamily: FONT_UI,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2e8f0',
        resolution: TEXT_RESOLUTION,
      })
      .setOrigin(0.5);
    const backZone = this.add.zone(155, btnY, 114, 48).setInteractive({ useHandCursor: true });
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

    // 1. Smooth forged loading bar sweep (~0.85s crisp reveal once atlas + art finish loading)
    if (!this.introReady) {
      const elapsedSec = (performance.now() - this.loadStartTime) / 1000;
      const minSweep = Math.min(1, elapsedSec / 0.85);
      const target = this.assetsLoaded ? minSweep : Math.min(this.rawLoadProgress, minSweep);
      this.displayProgress += (target - this.displayProgress) * Math.min(1, dt * 11);
      if (this.assetsLoaded && minSweep >= 1 && this.displayProgress > 0.985) {
        this.displayProgress = 1;
        this.introReady = true;
        this.redrawLoadBar(1);
        this.tweens.add({
          targets: this.loadContainer,
          alpha: 0,
          duration: 300,
          onComplete: () => this.loadContainer.setVisible(false),
        });
        this.tweens.add({
          targets: this.showcaseContainer,
          alpha: 1,
          duration: 500,
          ease: 'Sine.easeOut',
        });
        this.menuContainer.setVisible(true);
        this.tweens.add({
          targets: this.menuContainer,
          alpha: 1,
          duration: 460,
          delay: 120,
          ease: 'Sine.easeOut',
        });
      } else {
        this.redrawLoadBar(this.displayProgress);
      }
    }

    // 2. Subtle breathing hover on the Heraldic Crest & Dragon + Hero readiness
    if (this.logoCrestImg) {
      this.logoCrestImg.y = -48 + Math.sin(timeSec * 1.8) * 2.5;
    }
    if (this.dragonSprite) {
      this.dragonSprite.y = 214 + Math.sin(timeSec * 2.7) * 10;
      const frame2 = Math.floor(timeSec * 4.5) % 2 === 1;
      const key = frame2 && hasGameSprite(this, 'enemy-dragon-2') ? 'enemy-dragon-2' : 'enemy-dragon';
      setGameSpriteFrame(this.dragonSprite, key);
    }
    if (this.heroSprite) {
      this.heroSprite.setScale(0.84 + Math.sin(timeSec * 3.2) * 0.012);
    }

    // 3. Occasional distant twilight lightning shimmer on the far horizon
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 3.8 + Math.random() * 4.2;
      this.lightningAlpha = 0.72;
      this.lightningPts = [];
      let lx = 260 + Math.random() * 340;
      let ly = 0;
      this.lightningPts.push({ x: lx, y: ly });
      while (ly < 295) {
        ly += 34 + Math.random() * 26;
        lx += (Math.random() - 0.5) * 38;
        this.lightningPts.push({ x: lx, y: Math.min(300, ly) });
      }
    }
    this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 3.2);

    // 4. Render living castle torchlight shimmer, distant storm & rising fire embers
    const fx = this.fxGraphics;
    fx.clear();

    const flicker = 0.78 + Math.sin(timeSec * 9.5) * 0.14 + Math.cos(timeSec * 14.3) * 0.08;
    for (let i = 0; i < CASTLE_TORCH_POINTS.length; i++) {
      const tp = CASTLE_TORCH_POINTS[i];
      const f = flicker + Math.sin(timeSec * 7 + i * 1.9) * 0.08;
      fx.fillStyle(i === CASTLE_TORCH_POINTS.length - 1 ? 0xff9b32 : 0xffb84d, 0.14 * f);
      fx.fillCircle(tp.x, tp.y, tp.r * f);
    }

    if (this.lightningAlpha > 0 && this.lightningPts.length >= 2) {
      fx.lineStyle(6, 0x93c5fd, this.lightningAlpha * 0.25);
      fx.beginPath();
      this.lightningPts.forEach((p, idx) => (idx === 0 ? fx.moveTo(p.x, p.y) : fx.lineTo(p.x, p.y)));
      fx.strokePath();

      fx.lineStyle(2, 0xe0f2fe, this.lightningAlpha * 0.72);
      fx.beginPath();
      this.lightningPts.forEach((p, idx) => (idx === 0 ? fx.moveTo(p.x, p.y) : fx.lineTo(p.x, p.y)));
      fx.strokePath();
    }

    for (const e of this.embers) {
      e.x += (e.vx + Math.sin(timeSec * 2.2 + e.phase) * 14) * dt;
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
