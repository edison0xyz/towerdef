import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../rules/config.ts';
import { getViewportMetrics } from './viewport.ts';

/**
 * Clamp HiDPI backing-store scale to [1, 2] on desktop/tablets and [1, 1.75] on compact phones
 * so Retina displays render razor-sharp without overheating 3x mobile GPUs.
 */
export const RENDER_DPR =
  typeof window !== 'undefined' ? getViewportMetrics().recommendedDpr : 1;

/**
 * Oversample Phaser Text bitmaps so glyphs remain razor-sharp at every viewport scale.
 */
export const TEXT_RESOLUTION = Math.max(2, Math.ceil(RENDER_DPR));

export const FONT_DISPLAY = '"Cinzel", Georgia, "Times New Roman", serif';
export const FONT_UI = '"Fredoka", "Trebuchet MS", system-ui, sans-serif';

export function getCameraBaseScroll(worldScale = 1): { x: number; y: number } {
  // With viewport (GAME_WIDTH * DPR, GAME_HEIGHT * DPR) and zoom = DPR * worldScale,
  // mapping world (0..GAME_WIDTH/worldScale, 0..GAME_HEIGHT/worldScale) cleanly fills the entire viewport!
  const zoom = RENDER_DPR * worldScale;
  return {
    x: (GAME_WIDTH * RENDER_DPR * (1 / zoom - 1)) / 2,
    y: (GAME_HEIGHT * RENDER_DPR * (1 / zoom - 1)) / 2,
  };
}

export function setupRetinaCamera(scene: Phaser.Scene, worldScale = 1): void {
  const cam = scene.cameras.main;
  const base = getCameraBaseScroll(worldScale);
  cam.setZoom(RENDER_DPR * worldScale);
  cam.setScroll(base.x, base.y);
}

export function uiTextStyle(
  overrides: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: FONT_UI,
    fontStyle: '600',
    color: '#f5efe0',
    resolution: TEXT_RESOLUTION,
    ...overrides,
  };
}

export function displayTextStyle(
  overrides: Phaser.Types.GameObjects.Text.TextStyle = {},
): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: FONT_DISPLAY,
    fontStyle: '800',
    color: '#ffe478',
    resolution: TEXT_RESOLUTION,
    ...overrides,
  };
}
