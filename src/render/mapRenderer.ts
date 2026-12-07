import Phaser from 'phaser';
import { BUILD_PLOTS, GAME_HEIGHT, GAME_WIDTH, PATH_WAYPOINTS, ROAD_WIDTH } from '../rules/config.ts';
import { ROAD_PATH } from '../rules/simulation.ts';
import { closestPointOnPath, samplePath } from '../rules/path.ts';

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function drawBattlefieldMap(scene: Phaser.Scene): {
  bgGraphics: Phaser.GameObjects.Graphics;
  caveEyes: Phaser.GameObjects.Graphics;
  castleBanners: Phaser.GameObjects.Graphics;
} {
  const g = scene.add.graphics().setDepth(0);
  const rand = seededRandom(42077);

  // 1. Rich meadow base & layered rolling hills
  g.fillStyle(0x4b7f3b, 1);
  g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Subtle sunlit highland patches
  const patches = [
    { x: 180, y: 310, rx: 220, ry: 150, color: 0x558d43, alpha: 0.7 },
    { x: 430, y: 410, rx: 190, ry: 150, color: 0x5a9446, alpha: 0.75 },
    { x: 720, y: 350, rx: 185, ry: 210, color: 0x589144, alpha: 0.75 },
    { x: 990, y: 430, rx: 180, ry: 170, color: 0x558d43, alpha: 0.7 },
    { x: 650, y: 110, rx: 320, ry: 90, color: 0x417033, alpha: 0.65 },
    { x: 140, y: 630, rx: 240, ry: 110, color: 0x3c672f, alpha: 0.7 },
    { x: 1160, y: 150, rx: 210, ry: 140, color: 0x417033, alpha: 0.7 },
  ];
  for (const p of patches) {
    g.fillStyle(p.color, p.alpha);
    g.fillEllipse(p.x, p.y, p.rx * 2, p.ry * 2);
  }

  // Decorative winding brook in upper-right / bottom-left corners (never crossing build plots)
  g.lineStyle(26, 0x2f6c80, 0.85);
  g.beginPath();
  g.moveTo(1060, 56);
  g.lineTo(1110, 145);
  g.lineTo(1190, 215);
  g.lineTo(1285, 250);
  g.strokePath();
  g.lineStyle(14, 0x53a4bd, 0.7);
  g.beginPath();
  g.moveTo(1060, 56);
  g.lineTo(1110, 145);
  g.lineTo(1190, 215);
  g.lineTo(1285, 250);
  g.strokePath();

  // 2. Multi-pass winding Kingdom Rush sandy dirt road
  const strokePolyline = (width: number, color: number, alpha = 1) => {
    g.lineStyle(width, color, alpha);
    g.beginPath();
    PATH_WAYPOINTS.forEach((pt, idx) => {
      if (idx === 0) g.moveTo(pt.x, pt.y);
      else g.lineTo(pt.x, pt.y);
    });
    g.strokePath();
    // Rounded joints at every vertex
    g.fillStyle(color, alpha);
    for (const pt of PATH_WAYPOINTS) {
      g.fillCircle(pt.x, pt.y, width * 0.5);
    }
  };

  // Outer grass shadow lip
  strokePolyline(ROAD_WIDTH + 14, 0x355c29, 0.75);
  // Dark earthy edge
  strokePolyline(ROAD_WIDTH + 6, 0x6f5334, 1);
  // Main warm dirt road
  strokePolyline(ROAD_WIDTH, 0xc9a36a, 1);
  // Sunlit center worn path
  strokePolyline(ROAD_WIDTH - 16, 0xd9b882, 0.78);

  // Subtle pebbles & cobblestone flecks along the road
  for (let d = 30; d < ROAD_PATH.totalLength - 30; d += 26) {
    const pt = samplePath(ROAD_PATH, d);
    const perpX = -pt.dy;
    const perpY = pt.dx;
    const offset = (rand() - 0.5) * (ROAD_WIDTH - 14);
    const px = pt.x + perpX * offset;
    const py = pt.y + perpY * offset;
    g.fillStyle(rand() > 0.5 ? 0xa98450 : 0xe4c99a, 0.65);
    g.fillEllipse(px, py, 4 + rand() * 5, 2.5 + rand() * 3);
  }

  // Subtle directional arrow stones etched faintly on the road
  for (const d of [140, 620, 1180, 1680]) {
    const pt = samplePath(ROAD_PATH, d);
    const angle = Math.atan2(pt.dy, pt.dx);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    g.lineStyle(2.5, 0x9c7744, 0.45);
    g.beginPath();
    g.moveTo(pt.x - cos * 8 - sin * 7, pt.y - sin * 8 + cos * 7);
    g.lineTo(pt.x + cos * 8, pt.y + sin * 8);
    g.lineTo(pt.x - cos * 8 + sin * 7, pt.y - sin * 8 - cos * 7);
    g.strokePath();
  }

  // 3. Scattered grass tufts, flowers, rocks & pine trees (avoiding road, plots, HUD & spells)
  const isClearForProp = (x: number, y: number, margin: number): boolean => {
    if (y < 76 || y > GAME_HEIGHT - 36 || x < 45 || x > GAME_WIDTH - 55) return false;
    if (x < 240 && y > 590) return false; // Bottom-left spells area
    if (x < 140 && y > 160 && y < 310) return false; // Goblin Cave
    if (x > 1110 && y > 290 && y < 490) return false; // Castle Gate
    if (closestPointOnPath(ROAD_PATH, x, y).distToPoint < ROAD_WIDTH * 0.5 + margin) return false;
    for (const p of BUILD_PLOTS) {
      if (Math.hypot(p.x - x, p.y - y) < 42 + margin) return false;
    }
    return true;
  };

  // Grass tufts & wildflowers
  for (let i = 0; i < 110; i++) {
    const x = 40 + rand() * (GAME_WIDTH - 80);
    const y = 70 + rand() * (GAME_HEIGHT - 100);
    if (!isClearForProp(x, y, 8)) continue;
    g.lineStyle(1.6, 0x36622b, 0.7);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - 3, y - 6);
    g.moveTo(x, y);
    g.lineTo(x + 1, y - 7);
    g.moveTo(x, y);
    g.lineTo(x + 4, y - 5);
    g.strokePath();
    if (rand() < 0.22) {
      g.fillStyle(rand() > 0.5 ? 0xf5e26b : 0xf4f0e8, 0.85);
      g.fillCircle(x + 2, y - 6, 2);
    }
  }

  // Rocks
  const rockSpots = [
    { x: 115, y: 120, s: 1.2 },
    { x: 105, y: 390, s: 1.1 },
    { x: 350, y: 140, s: 1.0 },
    { x: 640, y: 585, s: 1.15 },
    { x: 825, y: 610, s: 0.9 },
    { x: 1135, y: 560, s: 1.1 },
  ];
  for (const r of rockSpots) {
    if (!isClearForProp(r.x, r.y, 12)) continue;
    drawRock(g, r.x, r.y, r.s);
  }

  // Lush Kingdom Rush stylized pine trees (clusters along edges and hills)
  const treeSpots = [
    { x: 76, y: 115, s: 1.1 },
    { x: 125, y: 98, s: 0.95 },
    { x: 300, y: 110, s: 1.05 },
    { x: 345, y: 125, s: 0.88 },
    { x: 430, y: 118, s: 1.0 },
    { x: 515, y: 105, s: 0.92 },
    { x: 695, y: 94, s: 0.95 },
    { x: 765, y: 96, s: 1.05 },
    { x: 925, y: 112, s: 1.1 },
    { x: 970, y: 145, s: 0.92 },
    { x: 1005, y: 205, s: 0.96 },
    { x: 88, y: 455, s: 1.15 },
    { x: 138, y: 505, s: 1.0 },
    { x: 185, y: 550, s: 0.9 },
    { x: 245, y: 635, s: 1.05 },
    { x: 580, y: 620, s: 1.05 },
    { x: 650, y: 645, s: 0.92 },
    { x: 760, y: 625, s: 1.05 },
    { x: 1180, y: 590, s: 1.1 },
    { x: 1225, y: 545, s: 0.95 },
    { x: 1215, y: 115, s: 1.05 },
  ];
  for (const t of treeSpots) {
    if (!isClearForProp(t.x, t.y, 14)) continue;
    drawPineTree(g, t.x, t.y, t.s);
  }

  // 4. GOBLIN CAVE ENTRANCE (left side around x=74, y=235)
  drawGoblinCave(g, 62, 235);
  const caveEyes = scene.add.graphics().setDepth(3);

  // 5. CASTLE GATE (right side around x=1188, y=394)
  drawCastleGate(g, 1196, 392);
  const castleBanners = scene.add.graphics().setDepth(16);

  return { bgGraphics: g, caveEyes, castleBanners };
}

function drawRock(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number): void {
  g.fillStyle(0x274020, 0.45);
  g.fillEllipse(x + 2, y + 6 * s, 28 * s, 12 * s);
  g.fillStyle(0x6d7477, 1);
  g.fillEllipse(x, y, 24 * s, 15 * s);
  g.fillStyle(0x8e9699, 1);
  g.fillEllipse(x - 3 * s, y - 3 * s, 14 * s, 8 * s);
  g.fillStyle(0x52585b, 1);
  g.fillEllipse(x + 11 * s, y + 2 * s, 12 * s, 9 * s);
}

function drawPineTree(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number): void {
  // Ground shadow
  g.fillStyle(0x23401c, 0.45);
  g.fillEllipse(x + 3 * s, y + 7 * s, 32 * s, 13 * s);
  // Trunk
  g.fillStyle(0x5b3c22, 1);
  g.fillRect(x - 3.5 * s, y - 4 * s, 7 * s, 12 * s);
  // 3 stacked triangular pine boughs
  const layers = [
    { dy: -8, w: 22, h: 20, color: 0x265429 },
    { dy: -20, w: 18, h: 18, color: 0x2f6831 },
    { dy: -31, w: 13, h: 15, color: 0x3b7c3a },
  ];
  for (const l of layers) {
    g.fillStyle(l.color, 1);
    g.fillTriangle(
      x,
      y + (l.dy - l.h) * s,
      x - l.w * s,
      y + l.dy * s,
      x + l.w * s,
      y + l.dy * s,
    );
  }
}

function drawGoblinCave(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  // Rocky hill mound behind cave
  g.fillStyle(0x22381c, 0.5);
  g.fillEllipse(x - 6, y + 26, 125, 58);

  g.fillStyle(0x4c4e52, 1);
  g.fillEllipse(x - 16, y - 8, 118, 108);
  g.fillStyle(0x63666b, 1);
  g.fillEllipse(x - 26, y - 22, 86, 68);
  // Mossy grass cap
  g.fillStyle(0x3f6d32, 1);
  g.fillEllipse(x - 18, y - 48, 86, 30);

  // Dark cavern opening
  g.fillStyle(0x161215, 1);
  g.fillEllipse(x + 8, y + 2, 50, 56);
  g.fillRect(x - 17, y + 2, 50, 26);

  // Timber frame beams
  g.fillStyle(0x5c3a1f, 1);
  g.fillRect(x - 14, y - 28, 7, 56);
  g.fillRect(x + 22, y - 28, 7, 56);
  g.fillStyle(0x6d4728, 1);
  g.fillRect(x - 18, y - 32, 52, 9);

  // Warning skull on top of timber arch
  g.fillStyle(0xe8e0cb, 1);
  g.fillCircle(x + 8, y - 34, 7);
  g.fillRect(x + 4, y - 30, 8, 4);
  g.fillStyle(0x1a1516, 1);
  g.fillCircle(x + 5.5, y - 34.5, 1.7);
  g.fillCircle(x + 10.5, y - 34.5, 1.7);

  // Cave torches
  for (const ty of [y - 16, y + 18]) {
    g.fillStyle(0x4a2f18, 1);
    g.fillRect(x + 28, ty, 4, 12);
    g.fillStyle(0xff8c24, 0.9);
    g.fillCircle(x + 30, ty - 2, 5);
    g.fillStyle(0xffe169, 1);
    g.fillCircle(x + 30, ty - 3, 2.5);
  }
}

function drawCastleGate(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  // Fortress shadow
  g.fillStyle(0x1f361a, 0.5);
  g.fillEllipse(x + 4, y + 48, 130, 44);

  // Main stone wall connecting towers
  g.fillStyle(0x888f96, 1);
  g.fillRect(x - 36, y - 58, 92, 112);
  g.lineStyle(2, 0x50565c, 1);
  g.strokeRect(x - 36, y - 58, 92, 112);

  // Stone brick texture lines
  g.lineStyle(1, 0x676e75, 0.65);
  for (let by = y - 44; by < y + 48; by += 14) {
    g.beginPath();
    g.moveTo(x - 35, by);
    g.lineTo(x + 54, by);
    g.strokePath();
  }

  // Dark arched castle gate & iron portcullis
  g.fillStyle(0x211d24, 1);
  g.fillRect(x - 36, y - 16, 36, 46);
  g.fillCircle(x - 18, y - 16, 18);
  // Stone arch trim
  g.lineStyle(4, 0xb2b9c0, 1);
  g.strokeCircle(x - 18, y - 16, 19);
  // Iron portcullis bars
  g.lineStyle(2, 0x454952, 1);
  for (let gx = x - 30; gx <= x - 6; gx += 6) {
    g.beginPath();
    g.moveTo(gx, y - 32);
    g.lineTo(gx, y + 28);
    g.strokePath();
  }
  for (let gy = y - 20; gy <= y + 18; gy += 12) {
    g.beginPath();
    g.moveTo(x - 35, gy);
    g.lineTo(x - 1, gy);
    g.strokePath();
  }

  // North & South flank turrets
  for (const ty of [y - 68, y + 36]) {
    g.fillStyle(0x9ca4ac, 1);
    g.fillRect(x - 42, ty, 44, 42);
    g.lineStyle(2, 0x52585e, 1);
    g.strokeRect(x - 42, ty, 44, 42);
    // Crenellations (battlements)
    g.fillStyle(0xb6bec6, 1);
    for (let cx = x - 44; cx <= x - 8; cx += 12) {
      g.fillRect(cx, ty - 7, 8, 9);
    }
    // Royal blue roof cap
    g.fillStyle(0x2b5a9e, 1);
    g.fillTriangle(x - 20, ty - 28, x - 46, ty - 5, x + 6, ty - 5);
    g.lineStyle(1.5, 0x1a3864, 1);
    g.strokeTriangle(x - 20, ty - 28, x - 46, ty - 5, x + 6, ty - 5);
  }

  // Golden shield crest above gate
  g.fillStyle(0xd9a734, 1);
  g.fillCircle(x - 18, y - 42, 9);
  g.fillStyle(0xb8292f, 1);
  g.fillCircle(x - 18, y - 42, 6);
}

export function drawAnimatedMapAccents(
  caveEyes: Phaser.GameObjects.Graphics,
  castleBanners: Phaser.GameObjects.Graphics,
  timeSec: number,
): void {
  caveEyes.clear();
  const blink = Math.sin(timeSec * 2.2) > -0.85;
  if (blink) {
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 5);
    caveEyes.fillStyle(0xff3838, pulse);
    caveEyes.fillCircle(64, 232, 2.5);
    caveEyes.fillCircle(72, 232, 2.5);
  }

  castleBanners.clear();
  const wave = Math.sin(timeSec * 5.2) * 3.5;
  // Two fluttering crimson banners on the castle turrets
  for (const ty of [392 - 96, 392 + 8]) {
    const bx = 1196 - 20;
    castleBanners.lineStyle(2, 0xead494, 1);
    castleBanners.beginPath();
    castleBanners.moveTo(bx, ty);
    castleBanners.lineTo(bx, ty - 18);
    castleBanners.strokePath();

    castleBanners.fillStyle(0xc82c32, 1);
    castleBanners.fillTriangle(bx, ty - 18, bx + 18, ty - 14 + wave, bx, ty - 8);
    castleBanners.fillStyle(0xf2c94c, 1);
    castleBanners.fillCircle(bx + 5, ty - 13 + wave * 0.35, 2);
  }
}
