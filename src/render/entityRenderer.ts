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
  } else if (p.kind === 'shuriken') {
    const isBlueStar = p.variant === 'blue_star';
    const isShadow = p.variant === 'shadow_star';
    if (isBlueStar || isShadow) {
      // MapleStory-style spinning 4-point Blue Throwing Star (or violet Shadow Partner star!)
      const spin = p.elapsed * 26 + p.id;
      const outerR = isBlueStar ? 10.5 : 8.5;
      const innerR = outerR * 0.34;
      const glowCol = isShadow ? 0xa855f7 : 0x38bdf8;
      const bladeCol = isShadow ? 0xc084fc : 0x2563eb;
      const edgeCol = isShadow ? 0xf5d0fe : 0xbae6fd;

      // Swift luminous motion trail
      g.lineStyle(isBlueStar ? 3.2 : 2.4, glowCol, 0.58);
      g.beginPath();
      g.moveTo(p.x - cos * 30, p.y - sin * 30);
      g.lineTo(p.x - cos * 6, p.y - sin * 6);
      g.strokePath();

      g.fillStyle(glowCol, 0.34);
      g.fillCircle(p.x, p.y, outerR * 1.25);

      // 4-point spinning shuriken blades
      for (let i = 0; i < 4; i++) {
        const a0 = spin + (i * Math.PI) / 2;
        const aL = a0 - 0.38;
        const aR = a0 + 0.38;
        const tipX = p.x + Math.cos(a0) * outerR;
        const tipY = p.y + Math.sin(a0) * outerR;
        const lX = p.x + Math.cos(aL) * innerR;
        const lY = p.y + Math.sin(aL) * innerR;
        const rX = p.x + Math.cos(aR) * innerR;
        const rY = p.y + Math.sin(aR) * innerR;
        g.fillStyle(i % 2 === 0 ? bladeCol : glowCol, 0.96);
        g.fillTriangle(p.x, p.y, tipX, tipY, lX, lY);
        g.fillStyle(edgeCol, 0.95);
        g.fillTriangle(p.x, p.y, tipX, tipY, rX, rY);
      }
      g.fillStyle(0xffffff, 1);
      g.fillCircle(p.x, p.y, 2.3);
    } else {
      // Sharp steel Throwing Knife (initial Claw weapon Lv.3–5)
      const perpX = -sin;
      const perpY = cos;
      g.lineStyle(2.0, 0xe2e8f0, 0.48);
      g.beginPath();
      g.moveTo(p.x - cos * 24, p.y - sin * 24);
      g.lineTo(p.x - cos * 7, p.y - sin * 7);
      g.strokePath();

      // Sleek silver knife blade + crimson hilt wrap
      g.fillStyle(0xe2e8f0, 1);
      g.fillTriangle(
        p.x + cos * 12,
        p.y + sin * 12,
        p.x - cos * 3 + perpX * 3.2,
        p.y - sin * 3 + perpY * 3.2,
        p.x - cos * 3 - perpX * 3.2,
        p.y - sin * 3 - perpY * 3.2,
      );
      g.lineStyle(2.4, 0xdc2626, 1);
      g.beginPath();
      g.moveTo(p.x - cos * 3, p.y - sin * 3);
      g.lineTo(p.x - cos * 9, p.y - sin * 9);
      g.strokePath();
    }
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
  } else if (p.kind === 'fireball') {
    // Fluid teardrop blazing Fireball comet (plus blazing Inferno Ultimate firebolts!)
    const isBlast = p.variant === 'fireblast';
    const isInferno = p.variant === 'inferno_bolt';
    const r = isBlast ? 13 : isInferno ? 10.5 : p.variant === 'tri_hydra' ? 7.5 : 9.2;
    const perpX = -sin;
    const perpY = cos;
    const flicker = Math.sin(p.elapsed * 42 + p.id) * (r * 0.22);

    // Tapered outer crimson-orange teardrop flame wake
    const tailTipX = p.x - cos * (r * (isInferno ? 4.4 : 3.8));
    const tailTipY = p.y - sin * (r * (isInferno ? 4.4 : 3.8)) + flicker;
    g.fillStyle(isInferno ? 0xdc2626 : 0xb91c1c, isInferno ? 0.48 : 0.36);
    g.fillTriangle(
      tailTipX,
      tailTipY,
      p.x + perpX * (r * 1.45),
      p.y + perpY * (r * 1.45),
      p.x - perpX * (r * 1.45),
      p.y - perpY * (r * 1.45),
    );
    g.fillStyle(0xff5a1f, 0.66);
    g.fillTriangle(
      p.x - cos * (r * 2.7),
      p.y - sin * (r * 2.7) - flicker * 0.6,
      p.x + perpX * (r * 1.08),
      p.y + perpY * (r * 1.08),
      p.x - perpX * (r * 1.08),
      p.y - perpY * (r * 1.08),
    );
    g.fillStyle(0xffb703, 0.88);
    g.fillTriangle(
      p.x - cos * (r * 1.75),
      p.y - sin * (r * 1.75),
      p.x + perpX * (r * 0.72),
      p.y + perpY * (r * 0.72),
      p.x - perpX * (r * 0.72),
      p.y - perpY * (r * 0.72),
    );

    // Outer blazing corona & white-hot leading core
    g.fillStyle(0xff4500, isInferno ? 0.56 : 0.42);
    g.fillCircle(p.x, p.y, r * 1.65);
    g.fillStyle(0xff7b1f, 0.96);
    g.fillCircle(p.x, p.y, r);
    g.fillStyle(0xffe478, 1);
    g.fillCircle(p.x + cos * (r * 0.22), p.y + sin * (r * 0.22), r * 0.68);
    g.fillStyle(0xffffff, 0.98);
    g.fillCircle(p.x + cos * (r * 0.28), p.y + sin * (r * 0.28), r * 0.36);
  } else {
    // Artillery projectiles: Stone (Lv.1-2 basic), Catapult Boulder (5s secondary), Machine Cannon, or Siege Tank shell!
    const isStone = p.variant === 'stone';
    const isCatapult = p.variant === 'catapult';
    const isMachine = p.variant === 'machine';
    const isTank = p.variant === 'tank' || p.variant === 'lv4';
    const linearX = p.fromX + (p.targetX - p.fromX) * p.progress;
    const linearY = p.fromY + (p.targetY - p.fromY) * p.progress;
    g.fillStyle(0x141a12, 0.36);
    g.fillEllipse(linearX, linearY + 4, isCatapult ? 28 : isTank ? 24 : isMachine ? 14 : 18, isCatapult ? 14 : 10);

    if (isStone) {
      // Craggy hurled stone boulder
      g.fillStyle(0x6b7280, 0.45);
      g.fillCircle(p.x - cos * 12, p.y - sin * 12, 5.5);
      g.fillStyle(0x78716c, 1);
      g.fillCircle(p.x, p.y, 7.8);
      g.lineStyle(1.6, 0x44403c, 1);
      g.strokeCircle(p.x, p.y, 7.8);
      g.fillStyle(0xd6d3d1, 0.85);
      g.fillCircle(p.x - 2.4, p.y - 2.4, 2.5);
    } else if (isCatapult) {
      // Giant flaming long-range catapult boulder
      g.fillStyle(0x3b3532, 0.55);
      g.fillCircle(p.x - cos * 26, p.y - sin * 26, 11.5);
      g.fillStyle(0xff6b24, 0.72);
      g.fillCircle(p.x - cos * 14, p.y - sin * 14, 10);
      g.fillStyle(0xff4500, 0.55);
      g.fillCircle(p.x, p.y, 17);
      g.fillStyle(0x44403c, 1);
      g.fillCircle(p.x, p.y, 11.5);
      g.lineStyle(2.2, 0xffa83c, 0.95);
      g.strokeCircle(p.x, p.y, 11.5);
      g.fillStyle(0xffe066, 0.95);
      g.fillCircle(p.x - 3, p.y - 3, 3.8);
    } else if (isMachine) {
      // Fast gleaming brass autocannon round
      g.lineStyle(3.2, 0xfbbf24, 0.6);
      g.beginPath();
      g.moveTo(p.x - cos * 24, p.y - sin * 24);
      g.lineTo(p.x - cos * 4, p.y - sin * 4);
      g.strokePath();
      g.fillStyle(0xf59e0b, 0.45);
      g.fillCircle(p.x, p.y, 9.5);
      g.fillStyle(0x27272a, 1);
      g.fillCircle(p.x, p.y, 6.2);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(p.x + cos * 2.5, p.y + sin * 2.5, 2.8);
    } else {
      // Siege Tank heavy glowing iron cannonball
      g.fillStyle(0x3b3532, 0.58);
      g.fillCircle(p.x - cos * 22, p.y - sin * 22, isTank ? 10 : 7.5);
      g.fillStyle(isTank ? 0xff6b24 : 0x7c746e, 0.72);
      g.fillCircle(p.x - cos * 12, p.y - sin * 12, isTank ? 8.5 : 6);
      g.fillStyle(isTank ? 0xff4f1a : 0xff6f1f, 0.55);
      g.fillCircle(p.x, p.y, isTank ? 15 : 11);
      g.fillStyle(0x1d2026, 1);
      g.fillCircle(p.x, p.y, isTank ? 10.5 : 8);
      g.lineStyle(1.8, isTank ? 0xffa83c : 0x5c6270, 1);
      g.strokeCircle(p.x, p.y, isTank ? 10.5 : 8);
      g.fillStyle(isTank ? 0xfde047 : 0xffaa2b, 0.9);
      g.fillCircle(p.x - 3, p.y - 3, isTank ? 3.2 : 2.6);
    }
  }
}
