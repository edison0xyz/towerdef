import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './rules/config.ts';
import { BattleScene } from './scenes/BattleScene.ts';
import { HudScene } from './scenes/HudScene.ts';
import { TitleScene } from './scenes/TitleScene.ts';
import { RENDER_DPR } from './ui/typography.ts';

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

async function boot(): Promise<void> {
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
    },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [TitleScene, BattleScene, HudScene],
  };

  const game = new Phaser.Game(config);
  Object.assign(window, { game });
}

void boot();
