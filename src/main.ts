import Phaser from 'phaser';
import { soundEngine } from './audio/soundEngine.ts';
import { GAME_HEIGHT, GAME_WIDTH } from './rules/config.ts';
import { BattleScene } from './scenes/BattleScene.ts';
import { HudScene } from './scenes/HudScene.ts';
import { TitleScene } from './scenes/TitleScene.ts';
import { RENDER_DPR } from './ui/typography.ts';
import { initMobileViewport, setPortraitBlockHandler } from './ui/viewport.ts';

async function waitForGameFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('700 24px "Cinzel"'),
        document.fonts.load('800 32px "Cinzel"'),
        document.fonts.load('600 18px "Fredoka"'),
        document.fonts.load('700 20px "Fredoka"'),
      ]),
      new Promise((resolve) => setTimeout(resolve, 1400)),
    ]);
  } catch {
    // Fall back gracefully if offline
  }
}

function wireDuoCompanionControls(game: Phaser.Game): void {
  if (typeof document === 'undefined') return;
  const bar = document.getElementById('duo-companion-bar');
  if (!bar) return;

  bar.addEventListener('click', (ev) => {
    const target = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-duo-action]');
    if (!target) return;
    soundEngine.unlock();
    const action = target.dataset.duoAction;
    if (!game.scene.isActive('battle')) return;
    const battle = game.scene.getScene('battle') as BattleScene;
    if (!battle) return;

    switch (action) {
      case 'wave':
        battle.triggerNextWave();
        break;
      case 'reinforce':
        battle.beginSpellTargeting('reinforcements');
        break;
      case 'meteor':
        battle.beginSpellTargeting('meteor');
        break;
      case 'hero':
        battle.beginHeroMove();
        break;
      case 'speed':
        battle.toggleSpeed();
        break;
      case 'pause':
        battle.togglePause();
        break;
      case 'zoom-reset':
        battle.resetCameraView();
        break;
      default:
        break;
    }
  });
}

async function boot(): Promise<void> {
  initMobileViewport();
  soundEngine.installMobileAudioGuards();
  await waitForGameFonts();

  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent: 'game-container',
    width: Math.round(GAME_WIDTH * RENDER_DPR),
    height: Math.round(GAME_HEIGHT * RENDER_DPR),
    backgroundColor: '#2d4c2b',
    render: {
      antialias: true,
      roundPixels: false,
      powerPreference: 'high-performance',
    },
    input: {
      activePointers: 3,
      touch: {
        capture: true,
      },
    },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [TitleScene, BattleScene, HudScene],
  };

  const game = new Phaser.Game(config);
  Object.assign(window, { game });

  let pausedByPortraitOverlay = false;
  setPortraitBlockHandler((blocked) => {
    if (!game.scene.isActive('battle')) {
      pausedByPortraitOverlay = false;
      return;
    }
    const battle = game.scene.getScene('battle') as BattleScene;
    if (!battle?.state || battle.state.status !== 'playing') return;
    if (blocked && !battle.state.paused) {
      battle.togglePause();
      pausedByPortraitOverlay = true;
    } else if (!blocked && pausedByPortraitOverlay && battle.state.paused) {
      battle.togglePause();
      pausedByPortraitOverlay = false;
    }
  });

  wireDuoCompanionControls(game);
}

void boot();
