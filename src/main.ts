import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from './rules/config.ts';
import { BattleScene } from './scenes/BattleScene.ts';
import { HudScene } from './scenes/HudScene.ts';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: '#2d4c2b',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BattleScene, HudScene],
};

const game = new Phaser.Game(config);
Object.assign(window, { game });
