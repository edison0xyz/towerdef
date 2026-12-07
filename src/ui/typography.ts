import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../rules/config.ts';

/**
 * Clamp HiDPI backing-store scale to [1, 2] so Retina screens render at native
 * 2560x1440 sharpness without excessive GPU fill-rate cost on 3x mobile displays.
 */
export const RENDER_DPR =
  typeof window !== 'undefined' ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 2) : 1;

/**
 * Oversample Phaser Text bitmaps so glyphs remain razor-sharp at every viewport scale.
 */
export const TEXT_RESOLUTION = Math.max(2, Math.ceil(RENDER_DPR));

export const FONT_DISPLAY = '"Cinzel", Georgia, "Times New Roman", serif';
export const FONT_UI = '"Fredoka", "Trebuchet MS", system-ui, sans-serif';

export function getCameraBaseScroll(): { x: number; y: number } {
  // With viewport (GAME_WIDTH * DPR, GAME_HEIGHT * DPR) and zoom = DPR,
  // centering world (GAME_WIDTH/2, GAME_HEIGHT/2) maps world (0..1280, 0..720) 1:1 to screen!
  return {
    x: (GAME_WIDTH * (1 - RENDER_DPR)) / 2,
    y: (GAME_HEIGHT * (1 - RENDER_DPR)) / 2,
  };
}

export function setupRetinaCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  const base = getCameraBaseScroll();
  cam.setZoom(RENDER_DPR);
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
