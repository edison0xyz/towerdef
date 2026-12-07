import Phaser from 'phaser';
import type {
  EnemyEntity,
  HeroEntity,
  PendingMeteor,
  ProjectileEntity,
  SoldierEntity,
  TowerEntity,
  TowerType,
} from '../rules/types.ts';

export function drawBuildPlot(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  hovered: boolean,
  selected: boolean,
): void {
  // Subtle turf indentation
  g.fillStyle(0x2e5025, 0.55);
  g.fillEllipse(x, y + 3, 58, 40);

  // Outer stone ring
  g.fillStyle(selected ? 0xdec47d : hovered ? 0xc8b58a : 0x9b8f74, 1);
  g.fillEllipse(x, y, 54, 36);
  g.lineStyle(2.5, selected ? 0xffe484 : hovered ? 0xf2df9b : 0x5c5342, 1);
  g.strokeEllipse(x, y, 54, 36);

  // Inner dirt pad
  g.fillStyle(hovered || selected ? 0x877455 : 0x726147, 1);
  g.fillEllipse(x, y, 42, 26);

  // Carved hammer/cross emblem
  g.lineStyle(2.5, selected ? 0xfff0b2 : 0xc6b48c, 0.85);
  g.beginPath();
  g.moveTo(x - 7, y);
  g.lineTo(x + 7, y);
  g.moveTo(x, y - 5);
  g.lineTo(x, y + 5);
  g.strokePath();
}

export function drawTowerIcon(g: Phaser.GameObjects.Graphics, type: TowerType, x: number, y: number, scale = 1): void {
  const s = scale;
  if (type === 'archer') {
    // Bow + arrow icon
    g.lineStyle(2.5 * s, 0xd8a15d, 1);
    g.beginPath();
    g.arc(x - 3 * s, y, 10 * s, -Math.PI * 0.45, Math.PI * 0.45);
    g.strokePath();
    g.lineStyle(1.4 * s, 0xf2ebd9, 0.9);
    g.beginPath();
    g.moveTo(x - 1 * s, y - 9 * s);
    g.lineTo(x - 1 * s, y + 9 * s);
    g.strokePath();
    g.lineStyle(2 * s, 0x8ee27a, 1);
    g.beginPath();
    g.moveTo(x - 8 * s, y);
    g.lineTo(x + 10 * s, y);
    g.strokePath();
    g.fillStyle(0xd9e4ec, 1);
    g.fillTriangle(x + 12 * s, y, x + 7 * s, y - 3.5 * s, x + 7 * s, y + 3.5 * s);
  } else if (type === 'barracks') {
    // Royal shield + crossed sword
    g.fillStyle(0x3a82d6, 1);
    g.fillRoundedRect(x - 8 * s, y - 9 * s, 16 * s, 14 * s, 3 * s);
    g.fillTriangle(x - 8 * s, y + 3 * s, x + 8 * s, y + 3 * s, x, y + 11 * s);
    g.lineStyle(2 * s, 0xe8d080, 1);
    g.strokeRoundedRect(x - 8 * s, y - 9 * s, 16 * s, 14 * s, 3 * s);
    g.lineStyle(2 * s, 0xf7f7f7, 1);
    g.beginPath();
    g.moveTo(x, y - 6 * s);
    g.lineTo(x, y + 6 * s);
    g.moveTo(x - 4 * s, y - 1 * s);
    g.lineTo(x + 4 * s, y - 1 * s);
    g.strokePath();
  } else if (type === 'mage') {
    // Glowing arcane crystal
    g.fillStyle(0xc87dff, 0.35);
    g.fillCircle(x, y, 12 * s);
    g.fillStyle(0xa855f7, 1);
    g.fillTriangle(x, y - 12 * s, x - 7 * s, y, x + 7 * s, y);
    g.fillStyle(0xd8b4fe, 1);
    g.fillTriangle(x, y - 12 * s, x, y, x + 7 * s, y);
    g.fillStyle(0x7e22ce, 1);
    g.fillTriangle(x, y + 12 * s, x - 7 * s, y, x + 7 * s, y);
  } else {
    // Cannon bomb + spark
    g.fillStyle(0x2a2d34, 1);
    g.fillCircle(x - 1 * s, y + 2 * s, 9 * s);
    g.fillStyle(0x525763, 1);
    g.fillCircle(x - 4 * s, y - 1 * s, 3 * s);
    g.lineStyle(2 * s, 0xd8a866, 1);
    g.beginPath();
    g.moveTo(x + 4 * s, y - 5 * s);
    g.lineTo(x + 9 * s, y - 10 * s);
    g.strokePath();
    g.fillStyle(0xffa733, 1);
    g.fillCircle(x + 10 * s, y - 10 * s, 3.5 * s);
    g.fillStyle(0xfff199, 1);
    g.fillCircle(x + 10 * s, y - 10 * s, 1.8 * s);
  }
}

export function drawTower(
  g: Phaser.GameObjects.Graphics,
  tower: TowerEntity,
  timeSec: number,
  popScale = 1,
  selected = false,
): void {
  const x = tower.x;
  const y = tower.y;
  const lv = tower.level;
  const s = popScale;

  // Ground shadow
  g.fillStyle(0x1f361a, 0.55);
  g.fillEllipse(x, y + 8, 54 * s, 32 * s);

  // Selection glow ring
  if (selected) {
    g.lineStyle(3, 0xffe478, 0.9);
    g.strokeEllipse(x, y + 2, 58, 38);
  }

  // Stone pedestal base
  g.fillStyle(0x777c80, 1);
  g.fillEllipse(x, y + 2, 48 * s, 30 * s);
  g.lineStyle(2, 0x45494d, 1);
  g.strokeEllipse(x, y + 2, 48 * s, 30 * s);

  if (tower.type === 'archer') {
    const bodyColor = lv === 1 ? 0x8b5a2b : lv === 2 ? 0x848b92 : 0x99a1a8;
    const roofColor = lv === 1 ? 0x4a8f3c : lv === 2 ? 0x357a38 : 0x266334;
    // Tower body
    g.fillStyle(bodyColor, 1);
    g.fillRoundedRect(x - 16 * s, y - 28 * s, 32 * s, 30 * s, 4);
    g.lineStyle(2, 0x3d2a18, 1);
    g.strokeRoundedRect(x - 16 * s, y - 28 * s, 32 * s, 30 * s, 4);
    // Battlement platform
    g.fillStyle(lv === 3 ? 0xd9aa3c : 0xa57441, 1);
    g.fillRect(x - 20 * s, y - 33 * s, 40 * s, 8 * s);
    // Roof / awning
    g.fillStyle(roofColor, 1);
    g.fillTriangle(x, y - (48 + lv * 3) * s, x - 21 * s, y - 32 * s, x + 21 * s, y - 32 * s);
    g.lineStyle(1.5, 0x1e401d, 1);
    g.strokeTriangle(x, y - (48 + lv * 3) * s, x - 21 * s, y - 32 * s, x + 21 * s, y - 32 * s);

    // Animated Archer arrow-draw frames!
    // drawT goes 0 (just released) -> 1 (full draw right before firing)
    const chargeRatio = tower.maxCooldown > 0 ? 1 - Math.min(1, tower.cooldown / tower.maxCooldown) : 1;
    const drawT = tower.fireAnim > 0.25 ? 0 : Math.min(1, Math.max(0, (chargeRatio - 0.15) / 0.85));
    const snapVibe = tower.fireAnim > 0 ? Math.sin(tower.fireAnim * Math.PI * 6) * tower.fireAnim * 2.5 : 0;

    const ax = x;
    const ay = y - 23 * s;
    const cos = Math.cos(tower.aimAngle);
    const sin = Math.sin(tower.aimAngle);
    const px = -sin;
    const py = cos;

    // Archer hood & shoulders leaning slightly with draw
    g.fillStyle(0x3a7330, 1);
    g.fillCircle(ax - cos * drawT * 1.8, ay + 2, 5.2 * s);
    g.fillStyle(0x62b850, 1);
    g.fillCircle(ax - cos * drawT * 1.4, ay - 2.5, 4.8 * s);

    // Bow limbs curving forward along aimAngle
    const bowCenterX = ax + cos * (8 - drawT * 1.2) * s;
    const bowCenterY = ay + sin * (8 - drawT * 1.2) * s;
    const limbSpan = (8.5 - drawT * 1.4) * s;
    const tipBack = (2.5 + drawT * 2.4) * s;
    const topX = bowCenterX - cos * tipBack + px * limbSpan;
    const topY = bowCenterY - sin * tipBack + py * limbSpan;
    const botX = bowCenterX - cos * tipBack - px * limbSpan;
    const botY = bowCenterY - sin * tipBack - py * limbSpan;

    // Draw curved wooden bow arc
    g.lineStyle(2.3 * s, lv === 3 ? 0xf2c94c : 0xe0aa5c, 1);
    g.beginPath();
    g.moveTo(topX, topY);
    g.lineTo(bowCenterX, bowCenterY);
    g.lineTo(botX, botY);
    g.strokePath();

    // Bowstring pulling back with drawT (or vibrating on release!)
    const pullBack = (1.5 + drawT * 6.5) * s;
    const nockX = bowCenterX - cos * (tipBack + pullBack) + px * snapVibe;
    const nockY = bowCenterY - sin * (tipBack + pullBack) + py * snapVibe;
    g.lineStyle(1.3, 0xf7f2e4, 0.92);
    g.beginPath();
    g.moveTo(topX, topY);
    g.lineTo(nockX, nockY);
    g.lineTo(botX, botY);
    g.strokePath();

    // Nocked arrow visible while drawing (vanishes right on release!)
    if (tower.fireAnim <= 0.25) {
      const tipX = nockX + cos * 14 * s;
      const tipY = nockY + sin * 14 * s;
      g.lineStyle(1.8 * s, 0xf5dfa8, 1);
      g.beginPath();
      g.moveTo(nockX, nockY);
      g.lineTo(tipX, tipY);
      g.strokePath();
      g.fillStyle(0xe2ebf2, 1);
      g.fillCircle(tipX, tipY, 1.8 * s);
    }
  } else if (tower.type === 'barracks') {
    const wallColor = lv === 1 ? 0x9c7b58 : lv === 2 ? 0x8e969e : 0xa9b3bd;
    const roofColor = lv === 1 ? 0x3269b0 : lv === 2 ? 0x265496 : 0x1c4382;
    // Garrison house
    g.fillStyle(wallColor, 1);
    g.fillRect(x - 19 * s, y - 25 * s, 38 * s, 27 * s);
    g.lineStyle(2, 0x3f4348, 1);
    g.strokeRect(x - 19 * s, y - 25 * s, 38 * s, 27 * s);
    // Pitched royal blue roof
    g.fillStyle(roofColor, 1);
    g.fillTriangle(x, y - (44 + lv * 2) * s, x - 23 * s, y - 23 * s, x + 23 * s, y - 23 * s);
    g.lineStyle(1.5, 0x142c54, 1);
    g.strokeTriangle(x, y - (44 + lv * 2) * s, x - 23 * s, y - 23 * s, x + 23 * s, y - 23 * s);
    // Arched door
    g.fillStyle(0x2a2320, 1);
    g.fillRect(x - 6 * s, y - 11 * s, 12 * s, 13 * s);
    g.fillCircle(x, y - 11 * s, 6 * s);
    // Shield emblem above roof
    g.fillStyle(lv === 3 ? 0xf2c94c : 0xd9e4ec, 1);
    g.fillCircle(x, y - 31 * s, 5.5 * s);
    g.fillStyle(0x2d6cc0, 1);
    g.fillCircle(x, y - 31 * s, 3.5 * s);
  } else if (tower.type === 'mage') {
    // Rotating arcane rune circle etched on the ground beneath the Mage Tower!
    const flare = tower.fireAnim;
    const runeRx = (32 + lv * 3.5 + flare * 6) * s;
    const runeRy = runeRx * 0.62;
    const runeAlpha = 0.42 + lv * 0.1 + flare * 0.4;
    const runeColor = flare > 0.2 ? 0xf5d0fe : lv === 3 ? 0xe879f9 : 0xc084fc;
    const rot = timeSec * (0.75 + lv * 0.22) + tower.id;

    g.lineStyle(1.8 + flare * 1.4, runeColor, runeAlpha);
    g.strokeEllipse(x, y + 3, runeRx * 2, runeRy * 2);
    g.lineStyle(1.1, 0xa855f7, runeAlpha * 0.75);
    g.strokeEllipse(x, y + 3, runeRx * 1.52, runeRy * 1.52);

    // Rotating arcane star / runic vertices on ground plane
    const spokes = lv === 1 ? 4 : lv === 2 ? 6 : 8;
    g.lineStyle(1.2, runeColor, runeAlpha * 0.78);
    for (let i = 0; i < spokes; i++) {
      const a1 = rot + (i * Math.PI * 2) / spokes;
      const a2 = rot + ((i + 2) * Math.PI * 2) / spokes;
      const x1 = x + Math.cos(a1) * runeRx;
      const y1 = y + 3 + Math.sin(a1) * runeRy;
      const x2 = x + Math.cos(a2) * runeRx;
      const y2 = y + 3 + Math.sin(a2) * runeRy;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.strokePath();
      g.fillStyle(0xf5d0fe, runeAlpha);
      g.fillCircle(x1, y1, 2.1 + flare * 1.2);
    }

    const stoneColor = lv === 1 ? 0x736c82 : lv === 2 ? 0x625a78 : 0x4f466b;
    // Tapered arcane spire
    g.fillStyle(stoneColor, 1);
    g.fillTriangle(x - 18 * s, y + 2 * s, x + 18 * s, y + 2 * s, x + 10 * s, y - 32 * s);
    g.fillTriangle(x - 18 * s, y + 2 * s, x - 10 * s, y - 32 * s, x + 10 * s, y - 32 * s);
    g.lineStyle(2, 0x352e47, 1);
    g.strokeRect(x - 12 * s, y - 32 * s, 24 * s, 6 * s);
    // Levitating glowing crystal orb
    const bob = Math.sin(timeSec * 4.2 + tower.id) * 3.5;
    const orbY = y - (42 + lv * 2) * s + bob;
    g.fillStyle(0xc084fc, 0.35 + flare * 0.35);
    g.fillCircle(x, orbY, (11 + lv * 2 + flare * 6) * s);
    g.fillStyle(lv === 3 || flare > 0.3 ? 0xf5d0fe : 0xa855f7, 1);
    g.fillTriangle(x, orbY - 9 * s, x - 6 * s, orbY, x + 6 * s, orbY);
    g.fillStyle(0x6b21a8, 1);
    g.fillTriangle(x, orbY + 9 * s, x - 6 * s, orbY, x + 6 * s, orbY);
    if (lv >= 2) {
      const a = timeSec * 3.2 + tower.id;
      g.fillStyle(0xf5d0fe, 0.95);
      g.fillCircle(x + Math.cos(a) * 14 * s, orbY + Math.sin(a) * 5 * s, 2.5);
      g.fillCircle(x - Math.cos(a) * 14 * s, orbY - Math.sin(a) * 5 * s, 2.5);
    }
  } else {
    // Artillery bunker & rotating cannon barrel with firing recoil + muzzle flash
    g.fillStyle(lv === 1 ? 0x766c62 : lv === 2 ? 0x62676e : 0x52565e, 1);
    g.fillRoundedRect(x - 20 * s, y - 22 * s, 40 * s, 24 * s, 6);
    g.lineStyle(2, 0x323438, 1);
    g.strokeRoundedRect(x - 20 * s, y - 22 * s, 40 * s, 24 * s, 6);
    g.fillStyle(lv === 3 ? 0xd49b38 : 0x99794c, 1);
    g.fillCircle(x, y - 20 * s, 13 * s);

    const recoil = tower.fireAnim * 5.5;
    const barrelLen = (18 + lv * 2.5 - recoil) * s;
    const bx = x + Math.cos(tower.aimAngle) * barrelLen;
    const by = y - 20 * s + Math.sin(tower.aimAngle) * barrelLen * 0.72;
    g.lineStyle((9 + lv) * s, 0x2a2d33, 1);
    g.beginPath();
    g.moveTo(x, y - 20 * s);
    g.lineTo(bx, by);
    g.strokePath();
    g.lineStyle(2.5 * s, lv === 3 ? 0xf2c94c : 0xc97b36, 1);
    g.strokeCircle(bx, by, (4.5 + lv * 0.4) * s);

    if (tower.fireAnim > 0.55) {
      const f = (tower.fireAnim - 0.55) / 0.45;
      g.fillStyle(0xffaa33, f * 0.85);
      g.fillCircle(bx + Math.cos(tower.aimAngle) * 6, by + Math.sin(tower.aimAngle) * 4, 8 * f);
      g.fillStyle(0xfff4a3, f);
      g.fillCircle(bx + Math.cos(tower.aimAngle) * 5, by + Math.sin(tower.aimAngle) * 3, 4 * f);
    }
  }

  // Gold level pips beneath the tower
  const pipSpacing = 8;
  const startX = x - ((lv - 1) * pipSpacing) / 2;
  for (let i = 0; i < lv; i++) {
    g.fillStyle(0x2b2214, 1);
    g.fillCircle(startX + i * pipSpacing, y + 14, 4);
    g.fillStyle(0xffd24c, 1);
    g.fillCircle(startX + i * pipSpacing, y + 14, 2.7);
  }
}

export function drawRallyFlag(g: Phaser.GameObjects.Graphics, x: number, y: number, timeSec: number, active: boolean): void {
  const wave = Math.sin(timeSec * 6) * 2.5;
  g.fillStyle(0x1f361a, 0.4);
  g.fillEllipse(x, y + 2, 16, 7);
  g.lineStyle(2.2, 0xe9d8a6, 1);
  g.beginPath();
  g.moveTo(x, y + 2);
  g.lineTo(x, y - 22);
  g.strokePath();
  g.fillStyle(active ? 0x60b8ff : 0x3380d6, 1);
  g.fillTriangle(x, y - 22, x + 15, y - 17 + wave, x, y - 11);
  if (active) {
    g.lineStyle(1.8, 0x7fd4ff, 0.85);
    g.strokeEllipse(x, y + 2, 26, 14);
  }
}

export function drawSoldier(g: Phaser.GameObjects.Graphics, s: SoldierEntity, inspired = false): void {
  const x = s.x;
  const y = s.y;
  const flash = s.hurtFlash > 0;

  // Ground shadow
  g.fillStyle(0x1e301a, 0.45);
  g.fillEllipse(x, y + 7, 16, 7);

  if (inspired) {
    // Subtle golden Valor Aura buff glow under inspired soldiers
    g.lineStyle(1.6, 0xffe066, 0.55);
    g.strokeEllipse(x, y + 6, 22, 11);
  }

  // Temporary reinforcement glow ring + duration arc
  if (s.isTemporary && s.remainingLifetime !== null && s.maxLifetime) {
    const ratio = Math.max(0, s.remainingLifetime / s.maxLifetime);
    g.lineStyle(2, 0xffe066, 0.85);
    g.beginPath();
    g.arc(x, y + 5, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    g.strokePath();
  }

  // Body tunic
  const tunicColor = flash ? 0xffffff : s.isTemporary ? 0xd49b2a : s.level === 3 ? 0x2667c9 : 0x3b82d6;
  g.fillStyle(tunicColor, 1);
  g.fillRoundedRect(x - 6, y - 7, 12, 12, 3);
  g.lineStyle(1.2, 0x1b2c47, 1);
  g.strokeRoundedRect(x - 6, y - 7, 12, 12, 3);

  // Head & steel helmet
  g.fillStyle(flash ? 0xffffff : 0xf2cfa6, 1);
  g.fillCircle(x, y - 10, 4.5);
  g.fillStyle(flash ? 0xffffff : s.level >= 2 ? 0xd9e3ec : 0x9aa4ae, 1);
  g.fillEllipse(x, y - 12.5, 10, 6);
  if (s.level === 3) {
    g.fillStyle(0xffd24c, 1);
    g.fillTriangle(x, y - 19, x - 3, y - 14, x + 3, y - 14);
  }

  // Shield on front side
  g.fillStyle(s.isTemporary ? 0xf5d061 : 0x9ec5f8, 1);
  g.fillCircle(x - s.facing * 5.5, y - 1, 4.2);

  // Sword (swings during attackAnim)
  const swing = s.attackAnim > 0 ? Math.sin((s.attackAnim / 0.18) * Math.PI) * 1.1 : 0;
  const swordAngle = s.facing > 0 ? -0.45 + swing : Math.PI + 0.45 - swing;
  g.lineStyle(2.2, 0xe8eff5, 1);
  g.beginPath();
  g.moveTo(x + s.facing * 5, y - 2);
  g.lineTo(x + s.facing * 5 + Math.cos(swordAngle) * 11, y - 2 + Math.sin(swordAngle) * 11);
  g.strokePath();

  // Health bar (shown whenever damaged)
  if (s.hp < s.maxHp) {
    drawHealthBar(g, x, y - 22, 22, 4, s.hp / s.maxHp, 0x4be377);
  }
}

export function drawHero(
  g: Phaser.GameObjects.Graphics,
  h: HeroEntity,
  timeSec: number,
  selected: boolean,
): void {
  if (!h.alive) return;
  const x = h.x;
  const bob = Math.abs(Math.sin(h.walkPhase)) * 2.2;
  const y = h.y - bob;
  const f = h.facing;
  const flash = h.hurtFlash > 0;

  // Subtle Valor Aura ring on the ground
  const auraPulse = 0.2 + 0.08 * Math.sin(timeSec * 3.5);
  g.lineStyle(1.6, 0xffe066, selected ? 0.55 : auraPulse);
  g.strokeCircle(h.x, h.y + 4, h.auraRadius);

  // Selection ring
  if (selected) {
    g.lineStyle(3, 0xffe46b, 0.95);
    g.strokeEllipse(h.x, h.y + 7, 36, 18);
  }

  // Ground shadow
  g.fillStyle(0x1b2b18, 0.52);
  g.fillEllipse(h.x, h.y + 9, 24, 10);

  // Radiant Cleave golden holy arc!
  if (h.cleaveAnim > 0) {
    const prog = 1 - h.cleaveAnim / 0.35;
    const arcR = h.cleaveRadius * (0.45 + prog * 0.55);
    g.lineStyle(6 * (1 - prog), 0xffe570, (1 - prog) * 0.95);
    g.strokeCircle(h.x, h.y - 4, arcR);
    g.fillStyle(0xfff2a6, (1 - prog) * 0.25);
    g.fillCircle(h.x, h.y - 4, arcR * 0.85);
  }

  // Flowing royal crimson Paladin cape
  const capeSway = Math.sin(timeSec * 6.5 + h.walkPhase) * 2.5;
  g.fillStyle(flash ? 0xffffff : 0xb8252c, 1);
  g.fillTriangle(x - f * 3, y - 12, x - f * 14, y + 6 + capeSway * 0.4, x + f * 2, y + 6);

  // Gleaming steel & gold Paladin armor torso
  g.fillStyle(flash ? 0xffffff : 0xcad4de, 1);
  g.fillRoundedRect(x - 8, y - 12, 16, 16, 4);
  g.lineStyle(1.8, 0xdba93b, 1);
  g.strokeRoundedRect(x - 8, y - 12, 16, 16, 4);
  // Royal blue tabard stripe
  g.fillStyle(0x285ba8, 1);
  g.fillRect(x - 3, y - 10, 6, 12);

  // Golden pauldrons
  g.fillStyle(0xf2c94c, 1);
  g.fillCircle(x - 8, y - 9, 4.2);
  g.fillCircle(x + 8, y - 9, 4.2);

  // Winged Paladin helmet
  g.fillStyle(flash ? 0xffffff : 0xe3ebf2, 1);
  g.fillCircle(x, y - 16, 6.2);
  g.fillStyle(0x1f262e, 1);
  g.fillRect(x - 3 + f * 1.5, y - 17, 6, 2);
  // Golden helm crest & wings
  g.fillStyle(0xffd24c, 1);
  g.fillTriangle(x, y - 26, x - 3, y - 20, x + 3, y - 20);
  g.fillTriangle(x - 6, y - 17, x - 12, y - 23, x - 5, y - 13);
  g.fillTriangle(x + 6, y - 17, x + 12, y - 23, x + 5, y - 13);

  // Radiant Paladin shield
  g.fillStyle(0xf2c94c, 1);
  g.fillRoundedRect(x - f * 8 - 4.5, y - 8, 9, 13, 3);
  g.fillStyle(0x2d6cc0, 1);
  g.fillRoundedRect(x - f * 8 - 3, y - 6.5, 6, 10, 2);

  // Gleaming greatsword (swings during attack or cleave)
  const swing =
    h.cleaveAnim > 0
      ? Math.sin((h.cleaveAnim / 0.35) * Math.PI * 2) * 1.8
      : h.attackAnim > 0
        ? Math.sin((h.attackAnim / 0.2) * Math.PI) * 1.3
        : 0;
  const swordAngle = f > 0 ? -0.6 + swing : Math.PI + 0.6 - swing;
  g.lineStyle(3, 0xf7fbff, 1);
  g.beginPath();
  g.moveTo(x + f * 7, y - 4);
  g.lineTo(x + f * 7 + Math.cos(swordAngle) * 17, y - 4 + Math.sin(swordAngle) * 17);
  g.strokePath();
  // Golden crossguard
  g.fillStyle(0xffd24c, 1);
  g.fillCircle(x + f * 7, y - 4, 2.8);

  // Hero HP bar + golden level pip strip
  drawHealthBar(g, x, y - 32, 34, 5, h.hp / h.maxHp, 0x52f282);
  for (let i = 0; i < h.level; i++) {
    const px = x - ((h.level - 1) * 5.5) / 2 + i * 5.5;
    g.fillStyle(0xffd24c, 1);
    g.fillCircle(px, y - 37, 2.2);
  }
}

export function drawEnemy(g: Phaser.GameObjects.Graphics, e: EnemyEntity): void {
  const x = e.x;
  const bob = e.engagedBySoldierId === null ? Math.abs(Math.sin(e.walkPhase)) * 2.5 : 0;
  const y = e.y - bob;
  const flash = e.hurtFlash > 0;
  const f = e.facing;

  // Shadow
  g.fillStyle(0x1b2b18, 0.45);
  g.fillEllipse(e.x, e.y + e.radius * 0.55, e.radius * 1.9, e.radius * 0.8);

  if (e.type === 'goblin') {
    // Nimble green goblin
    g.fillStyle(flash ? 0xffffff : 0x5ea83c, 1);
    g.fillRoundedRect(x - 6, y - 7, 12, 11, 3);
    g.fillCircle(x, y - 10, 5.5);
    // Pointed ears
    g.fillTriangle(x - 5, y - 11, x - 11, y - 13, x - 5, y - 8);
    g.fillTriangle(x + 5, y - 11, x + 11, y - 13, x + 5, y - 8);
    // Yellow fierce eyes
    g.fillStyle(0xffe042, 1);
    g.fillCircle(x + f * 2, y - 11, 1.4);
    // Dagger
    g.lineStyle(2, 0xc8d2da, 1);
    g.beginPath();
    g.moveTo(x + f * 5, y - 2);
    g.lineTo(x + f * 12, y - 5);
    g.strokePath();
  } else if (e.type === 'orc') {
    // Broad Orc Warrior with axe
    g.fillStyle(flash ? 0xffffff : 0x5c6b35, 1);
    g.fillRoundedRect(x - 9, y - 10, 18, 15, 4);
    g.fillStyle(flash ? 0xffffff : 0x6f843f, 1);
    g.fillCircle(x, y - 14, 7);
    // Tusks & brow
    g.fillStyle(0xebe3cc, 1);
    g.fillRect(x + f * 2 - 2, y - 11, 2, 3);
    g.fillRect(x + f * 2 + 1, y - 11, 2, 3);
    // Shoulder pauldron
    g.fillStyle(0x52463a, 1);
    g.fillCircle(x - f * 7, y - 7, 4.5);
    // Battle axe
    const swing = e.attackAnim > 0 ? 0.9 : 0;
    g.lineStyle(2.5, 0x6b4a2b, 1);
    g.beginPath();
    g.moveTo(x + f * 7, y - 4);
    g.lineTo(x + f * 14, y - 11 + swing * 8);
    g.strokePath();
    g.fillStyle(0xb9c2c9, 1);
    g.fillCircle(x + f * 15, y - 12 + swing * 8, 4.5);
  } else if (e.type === 'knight') {
    // Heavy Armored Knight (gleaming steel + red plume + tower shield)
    g.fillStyle(flash ? 0xffffff : 0x8d99a6, 1);
    g.fillRoundedRect(x - 10, y - 13, 20, 19, 4);
    g.lineStyle(1.8, 0x3b444d, 1);
    g.strokeRoundedRect(x - 10, y - 13, 20, 19, 4);
    // Visored steel helm
    g.fillStyle(flash ? 0xffffff : 0xb3bec9, 1);
    g.fillCircle(x, y - 17, 7.5);
    g.fillStyle(0x22262b, 1);
    g.fillRect(x - 4 + f * 1.5, y - 18, 8, 2.2);
    // Crimson plume
    g.fillStyle(0xd13438, 1);
    g.fillTriangle(x - f * 2, y - 24, x - f * 10, y - 29, x + f * 3, y - 22);
    // Heavy steel tower shield
    g.fillStyle(flash ? 0xffffff : 0xcfd9e3, 1);
    g.fillRoundedRect(x + f * 5 - 4, y - 10, 8, 15, 2);
    g.lineStyle(1.5, 0x45505c, 1);
    g.strokeRoundedRect(x + f * 5 - 4, y - 10, 8, 15, 2);
  } else {
    // FOREST TROLL BOSS!
    const slamLift = e.attackAnim > 0 ? Math.sin((e.attackAnim / 0.22) * Math.PI) * 7 : 0;
    g.fillStyle(flash ? 0xffffff : 0x3d6b38, 1);
    g.fillRoundedRect(x - 17, y - 24 - slamLift * 0.3, 34, 30, 8);
    g.lineStyle(2.5, 0x1e381c, 1);
    g.strokeRoundedRect(x - 17, y - 24 - slamLift * 0.3, 34, 30, 8);
    // Mossy shoulders
    g.fillStyle(0x5b9647, 1);
    g.fillCircle(x - 14, y - 18, 8);
    g.fillCircle(x + 14, y - 18, 8);
    // Head + fierce glowing eyes + tusks
    g.fillStyle(flash ? 0xffffff : 0x4b7d42, 1);
    g.fillCircle(x, y - 30, 11);
    g.fillStyle(0xff5238, 1);
    g.fillCircle(x + f * 3 - 2.5, y - 32, 2.2);
    g.fillCircle(x + f * 3 + 3.5, y - 32, 2.2);
    g.fillStyle(0xf2e7c9, 1);
    g.fillTriangle(x + f * 2 - 4, y - 25, x + f * 2 - 2, y - 30, x + f * 2, y - 25);
    g.fillTriangle(x + f * 2 + 2, y - 25, x + f * 2 + 4, y - 30, x + f * 2 + 6, y - 25);
    // Giant tree-trunk club
    g.lineStyle(7, 0x5c3a1e, 1);
    g.beginPath();
    g.moveTo(x + f * 14, y - 10);
    g.lineTo(x + f * 26, y - 26 + slamLift * 2.5);
    g.strokePath();
    g.lineStyle(2, 0x3b2412, 1);
    g.strokeCircle(x + f * 26, y - 26 + slamLift * 2.5, 5);
  }

  // Health bar on damaged units (and always on Boss!)
  if (e.hp < e.maxHp || e.isBoss) {
    const barW = e.isBoss ? 52 : 26;
    const barH = e.isBoss ? 6 : 4;
    const barY = y - (e.isBoss ? 48 : e.type === 'knight' ? 32 : 24);
    drawHealthBar(g, x, barY, barW, barH, e.hp / e.maxHp, e.isBoss ? 0xff4d4f : 0xe84848);
  }
}

function drawHealthBar(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  fillColor: number,
): void {
  const clamped = Math.max(0, Math.min(1, ratio));
  g.fillStyle(0x161616, 0.85);
  g.fillRect(cx - w / 2 - 1, y - 1, w + 2, h + 2);
  g.fillStyle(0x452020, 1);
  g.fillRect(cx - w / 2, y, w, h);
  g.fillStyle(fillColor, 1);
  g.fillRect(cx - w / 2, y, w * clamped, h);
}

export function drawProjectile(g: Phaser.GameObjects.Graphics, p: ProjectileEntity): void {
  if (p.kind === 'arrow') {
    const cos = Math.cos(p.angle);
    const sin = Math.sin(p.angle);
    g.lineStyle(2.4, 0xf2d79b, 1);
    g.beginPath();
    g.moveTo(p.x - cos * 9, p.y - sin * 9);
    g.lineTo(p.x + cos * 8, p.y + sin * 8);
    g.strokePath();
    // Steel tip
    g.fillStyle(0xe2ebf2, 1);
    g.fillCircle(p.x + cos * 8, p.y + sin * 8, 2.2);
    // White fletching
    g.lineStyle(1.6, 0xffffff, 0.9);
    g.beginPath();
    g.moveTo(p.x - cos * 9, p.y - sin * 9);
    g.lineTo(p.x - cos * 12 - sin * 3, p.y - sin * 12 + cos * 3);
    g.moveTo(p.x - cos * 9, p.y - sin * 9);
    g.lineTo(p.x - cos * 12 + sin * 3, p.y - sin * 12 - cos * 3);
    g.strokePath();
  } else if (p.kind === 'magic') {
    // Glowing arcane energy bolt
    g.fillStyle(0xc084fc, 0.35);
    g.fillCircle(p.x, p.y, 10);
    g.fillStyle(0xa855f7, 0.9);
    g.fillCircle(p.x, p.y, 6);
    g.fillStyle(0xfef0ff, 1);
    g.fillCircle(p.x, p.y, 3);
    // Trail orb
    const cos = Math.cos(p.angle);
    const sin = Math.sin(p.angle);
    g.fillStyle(0xd8b4fe, 0.55);
    g.fillCircle(p.x - cos * 8, p.y - sin * 8, 3.5);
  } else {
    // Parabolic cannon shell + ground shadow
    const linearX = p.fromX + (p.targetX - p.fromX) * p.progress;
    const linearY = p.fromY + (p.targetY - p.fromY) * p.progress;
    g.fillStyle(0x141a12, 0.35);
    g.fillEllipse(linearX, linearY + 4, 14, 7);

    // Smoke puff behind shell
    g.fillStyle(0x7c7b78, 0.45);
    g.fillCircle(p.x - Math.cos(p.angle) * 7, p.y - Math.sin(p.angle) * 7, 5);
    // Iron bomb
    g.fillStyle(0x262930, 1);
    g.fillCircle(p.x, p.y, 6.5);
    g.fillStyle(0xff9429, 1);
    g.fillCircle(p.x + 2, p.y - 4, 2.5);
  }
}

export function drawPendingMeteor(g: Phaser.GameObjects.Graphics, m: PendingMeteor): void {
  const t = Math.min(1, m.elapsed / m.duration);
  // Telegraph danger ring on ground
  g.fillStyle(0xff5226, 0.14 + t * 0.22);
  g.fillCircle(m.targetX, m.targetY, m.radius * (0.4 + 0.6 * t));
  g.lineStyle(2.5, 0xff9a3c, 0.85);
  g.strokeCircle(m.targetX, m.targetY, m.radius);

  // Blazing falling fireball descending diagonally from sky
  const startX = m.targetX - 180;
  const startY = m.targetY - 380;
  const curX = startX + (m.targetX - startX) * t;
  const curY = startY + (m.targetY - startY) * t;

  // Fiery trail
  for (let i = 4; i >= 1; i--) {
    const trailT = Math.max(0, t - i * 0.055);
    const tx = startX + (m.targetX - startX) * trailT;
    const ty = startY + (m.targetY - startY) * trailT;
    g.fillStyle(i > 2 ? 0xff4517 : 0xff9e2c, 0.45);
    g.fillCircle(tx, ty, 16 - i * 2.5);
  }
  g.fillStyle(0xff5c1a, 0.95);
  g.fillCircle(curX, curY, 17);
  g.fillStyle(0xfff08a, 1);
  g.fillCircle(curX, curY, 9);
}
