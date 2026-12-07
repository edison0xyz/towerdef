import Phaser from 'phaser';
import type { ProjectileEntity } from '../rules/types.ts';

/**
 * Renders active projectiles (arrows, icicle spears, arcane bolts, and artillery shells).
 */
export function drawProjectile(g: Phaser.GameObjects.Graphics, p: ProjectileEntity): void {
  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);

  if (p.kind === 'arrow') {
    const isVolley = p.variant === 'volley';
    const isRapid = p.variant === 'rapid';
    const streakCol = isVolley ? 0x6ee7b7 : isRapid ? 0xffa94d : 0xffffff;
    const shaftCol = isRapid ? 0xffe066 : 0xf2d79b;
    const fletchCol = isVolley ? 0x34d399 : isRapid ? 0xff7b29 : 0xffffff;

    // Crisp wind streak + feathered arrow
    g.lineStyle(isVolley || isRapid ? 2.2 : 1.6, streakCol, isVolley || isRapid ? 0.55 : 0.35);
    g.beginPath();
    g.moveTo(p.x - cos * (isRapid ? 28 : 22), p.y - sin * (isRapid ? 28 : 22));
    g.lineTo(p.x - cos * 9, p.y - sin * 9);
    g.strokePath();

    g.lineStyle(2.6, shaftCol, 1);
    g.beginPath();
    g.moveTo(p.x - cos * 10, p.y - sin * 10);
    g.lineTo(p.x + cos * 9, p.y + sin * 9);
    g.strokePath();
    g.fillStyle(isRapid ? 0xfff3bf : 0xe2ebf2, 1);
    g.fillCircle(p.x + cos * 9, p.y + sin * 9, 2.5);
    g.lineStyle(2, fletchCol, 0.95);
    g.beginPath();
    g.moveTo(p.x - cos * 10, p.y - sin * 10);
    g.lineTo(p.x - cos * 14 - sin * 3.5, p.y - sin * 14 + cos * 3.5);
    g.moveTo(p.x - cos * 10, p.y - sin * 10);
    g.lineTo(p.x - cos * 14 + sin * 3.5, p.y - sin * 14 - cos * 3.5);
    g.strokePath();
  } else if (p.kind === 'icicle') {
    // Gleaming frost crystal icicle spear with icy mist trail!
    const isLv4 = p.variant === 'lv4';
    const len = isLv4 ? 15 : 12;
    const halfW = isLv4 ? 4.4 : 3.5;
    const perpX = -sin;
    const perpY = cos;

    // Trailing frost streak
    g.lineStyle(isLv4 ? 3.2 : 2.4, 0x7ae7ff, 0.52);
    g.beginPath();
    g.moveTo(p.x - cos * 26, p.y - sin * 26);
    g.lineTo(p.x - cos * 8, p.y - sin * 8);
    g.strokePath();

    // Outer icy glow
    g.fillStyle(0x4cc9f0, 0.34);
    g.fillCircle(p.x, p.y, isLv4 ? 11 : 8.5);

    // Sharp faceted icicle spearhead
    const tipX = p.x + cos * len;
    const tipY = p.y + sin * len;
    const tailX = p.x - cos * (len * 0.9);
    const tailY = p.y - sin * (len * 0.9);
    const leftX = p.x - cos * 2 + perpX * halfW;
    const leftY = p.y - sin * 2 + perpY * halfW;
    const rightX = p.x - cos * 2 - perpX * halfW;
    const rightY = p.y - sin * 2 - perpY * halfW;

    g.fillStyle(0x38bdf8, 1);
    g.fillTriangle(tipX, tipY, leftX, leftY, tailX, tailY);
    g.fillStyle(0xbae6fd, 1);
    g.fillTriangle(tipX, tipY, rightX, rightY, tailX, tailY);
    g.lineStyle(1.4, 0xffffff, 0.95);
    g.beginPath();
    g.moveTo(tailX, tailY);
    g.lineTo(tipX, tipY);
    g.strokePath();
  } else if (p.kind === 'javelin') {
    // Anti-air Holy Javelin / Soldier Spear / Dual-Sword Throwing Blade
    const isHero = p.variant === 'lv4' || p.variant === 'rapid';
    const isRapid = p.variant === 'rapid';
    const streakCol = isRapid ? 0xff6b9e : isHero ? 0xffe46b : 0xbae6fd;
    const shaftCol = isRapid ? 0xffe478 : isHero ? 0xffd24c : 0xd6b078;

    g.lineStyle(2.2, streakCol, 0.55);
    g.beginPath();
    g.moveTo(p.x - cos * 24, p.y - sin * 24);
    g.lineTo(p.x - cos * 8, p.y - sin * 8);
    g.strokePath();

    g.lineStyle(isHero ? 3 : 2.3, shaftCol, 1);
    g.beginPath();
    g.moveTo(p.x - cos * 12, p.y - sin * 12);
    g.lineTo(p.x + cos * 11, p.y + sin * 11);
    g.strokePath();

    const perpX = -sin;
    const perpY = cos;
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(
      p.x + cos * 15,
      p.y + sin * 15,
      p.x + cos * 7 + perpX * 3.5,
      p.y + sin * 7 + perpY * 3.5,
      p.x + cos * 7 - perpX * 3.5,
      p.y + sin * 7 - perpY * 3.5,
    );
  } else if (p.kind === 'magic') {
    // Glowing arcane orb with crackling energy trail
    g.lineStyle(3, 0xc084fc, 0.55);
    g.beginPath();
    g.moveTo(p.x - cos * 22, p.y - sin * 22);
    g.lineTo(p.x - cos * 11 - sin * 4, p.y - sin * 11 + cos * 4);
    g.lineTo(p.x, p.y);
    g.strokePath();

    g.fillStyle(0xd8b4fe, 0.38);
    g.fillCircle(p.x, p.y, 13);
    g.fillStyle(0xa855f7, 0.95);
    g.fillCircle(p.x, p.y, 7.5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(p.x, p.y, 3.8);
    g.fillStyle(0xe9d5ff, 0.65);
    g.fillCircle(p.x - cos * 10, p.y - sin * 10, 4.2);
  } else {
    // Chunky fiery parabolic artillery shell (Lv4 Colossus Mortar fires blazing magma shell!)
    const isLv4 = p.variant === 'lv4';
    const linearX = p.fromX + (p.targetX - p.fromX) * p.progress;
    const linearY = p.fromY + (p.targetY - p.fromY) * p.progress;
    g.fillStyle(0x141a12, 0.38);
    g.fillEllipse(linearX, linearY + 4, isLv4 ? 22 : 18, isLv4 ? 11 : 9);

    // Trailing dark smoke / ember puffs
    g.fillStyle(isLv4 ? 0x7c2d12 : 0x524c48, 0.48);
    g.fillCircle(p.x - cos * 16, p.y - sin * 16, isLv4 ? 9 : 7.5);
    g.fillStyle(isLv4 ? 0xff6b24 : 0x7c746e, 0.58);
    g.fillCircle(p.x - cos * 9, p.y - sin * 9, isLv4 ? 7.5 : 6);
    // Blazing cannon shell
    g.fillStyle(isLv4 ? 0xff4f1a : 0xff6f1f, isLv4 ? 0.65 : 0.45);
    g.fillCircle(p.x, p.y, isLv4 ? 14 : 11);
    g.fillStyle(isLv4 ? 0x3b1d14 : 0x23262d, 1);
    g.fillCircle(p.x, p.y, isLv4 ? 9.5 : 8);
    g.lineStyle(1.6, isLv4 ? 0xff9a3c : 0x5c6270, 1);
    g.strokeCircle(p.x, p.y, isLv4 ? 9.5 : 8);
    // Sparking fuse tip
    g.fillStyle(0xffaa2b, 1);
    g.fillCircle(p.x - cos * 4 + 2, p.y - sin * 4 - 4, isLv4 ? 4.6 : 3.8);
    g.fillStyle(0xfff6a6, 1);
    g.fillCircle(p.x - cos * 4 + 2, p.y - sin * 4 - 4, isLv4 ? 2.5 : 2);
  }
}
