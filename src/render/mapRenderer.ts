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

const UPPER_STREAM = [
  { x: 1110, y: 54 },
  { x: 1152, y: 108 },
  { x: 1205, y: 156 },
  { x: 1286, y: 196 },
];

const LOWER_STREAM = [
  { x: 1142, y: 724 },
  { x: 1178, y: 656 },
  { x: 1226, y: 604 },
  { x: 1286, y: 572 },
];

export interface MapAnimatedLayers {
  bgGraphics: Phaser.GameObjects.Graphics;
  streamRipples: Phaser.GameObjects.Graphics;
  caveAccents: Phaser.GameObjects.Graphics;
  castleOverlay: Phaser.GameObjects.Graphics;
}

export function drawBattlefieldMap(scene: Phaser.Scene): MapAnimatedLayers {
  const g = scene.add.graphics().setDepth(0);
  const rand = seededRandom(42099);

  // 1. Rich meadow base & layered rolling hills
  g.fillStyle(0x4b7f3b, 1);
  g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  const patches = [
    { x: 190, y: 340, rx: 160, ry: 170, color: 0x558d43, alpha: 0.7 },
    { x: 380, y: 340, rx: 150, ry: 185, color: 0x5a9446, alpha: 0.72 },
    { x: 590, y: 355, rx: 155, ry: 195, color: 0x579044, alpha: 0.72 },
    { x: 808, y: 375, rx: 150, ry: 190, color: 0x5a9446, alpha: 0.72 },
    { x: 1010, y: 380, rx: 150, ry: 180, color: 0x558d43, alpha: 0.7 },
    { x: 640, y: 102, rx: 380, ry: 78, color: 0x406e32, alpha: 0.65 },
    { x: 165, y: 645, rx: 240, ry: 95, color: 0x3b652e, alpha: 0.7 },
  ];
  for (const p of patches) {
    g.fillStyle(p.color, p.alpha);
    g.fillEllipse(p.x, p.y, p.rx * 2, p.ry * 2);
  }

  // Scenic streams (upper-right & lower-right)
  drawStaticStream(g, UPPER_STREAM);
  drawStaticStream(g, LOWER_STREAM);
  const streamRipples = scene.add.graphics().setDepth(2);

  // 2. Multi-pass winding sandy dirt road (2565px serpentine path)
  const strokePolyline = (width: number, color: number, alpha = 1) => {
    g.lineStyle(width, color, alpha);
    g.beginPath();
    PATH_WAYPOINTS.forEach((pt, idx) => {
      if (idx === 0) g.moveTo(pt.x, pt.y);
      else g.lineTo(pt.x, pt.y);
    });
    g.strokePath();
    g.fillStyle(color, alpha);
    for (const pt of PATH_WAYPOINTS) {
      g.fillCircle(pt.x, pt.y, width * 0.5);
    }
  };

  strokePolyline(ROAD_WIDTH + 14, 0x355c29, 0.75);
  strokePolyline(ROAD_WIDTH + 6, 0x6f5334, 1);
  strokePolyline(ROAD_WIDTH, 0xc9a36a, 1);
  strokePolyline(ROAD_WIDTH - 16, 0xd9b882, 0.78);

  // Road pebbles
  for (let d = 28; d < ROAD_PATH.totalLength - 28; d += 26) {
    const pt = samplePath(ROAD_PATH, d);
    const perpX = -pt.dy;
    const perpY = pt.dx;
    const offset = (rand() - 0.5) * (ROAD_WIDTH - 14);
    const px = pt.x + perpX * offset;
    const py = pt.y + perpY * offset;
    g.fillStyle(rand() > 0.5 ? 0xa98450 : 0xe4c99a, 0.65);
    g.fillEllipse(px, py, 4 + rand() * 5, 2.5 + rand() * 3);
  }

  // Directional chevrons etched faintly into the road
  for (const d of [140, 560, 1080, 1620, 2140]) {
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

  // 3. Props (avoiding road, plots, streams, HUD & bottom-left dock)
  const isClearForProp = (x: number, y: number, margin: number): boolean => {
    if (y < 76 || y > GAME_HEIGHT - 36 || x < 45 || x > GAME_WIDTH - 55) return false;
    if (x < 295 && y > 585) return false; // Bottom-left spells + Hero dock
    if (x < 155 && y > 90 && y < 240) return false; // Goblin Cave
    if (x > 1110 && y > 280 && y < 495) return false; // Castle Gate
    if (x > 1080 && y < 220) return false; // Upper stream
    if (x > 1110 && y > 555) return false; // Lower stream
    if (closestPointOnPath(ROAD_PATH, x, y).distToPoint < ROAD_WIDTH * 0.5 + margin) return false;
    for (const p of BUILD_PLOTS) {
      if (Math.hypot(p.x - x, p.y - y) < 42 + margin) return false;
    }
    return true;
  };

  for (let i = 0; i < 115; i++) {
    const x = 40 + rand() * (GAME_WIDTH - 80);
    const y = 74 + rand() * (GAME_HEIGHT - 105);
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
    if (rand() < 0.24) {
      g.fillStyle(rand() > 0.5 ? 0xf5e26b : 0xf4f0e8, 0.85);
      g.fillCircle(x + 2, y - 6, 2);
    }
  }

  const rockSpots = [
    { x: 96, y: 318, s: 1.15 },
    { x: 112, y: 492, s: 1.05 },
    { x: 380, y: 98, s: 1.0 },
    { x: 588, y: 632, s: 1.15 },
    { x: 806, y: 108, s: 1.0 },
    { x: 1005, y: 112, s: 1.1 },
    { x: 1030, y: 612, s: 1.05 },
  ];
  for (const r of rockSpots) {
    if (!isClearForProp(r.x, r.y, 10)) continue;
    drawRock(g, r.x, r.y, r.s);
  }

  const treeSpots = [
    { x: 74, y: 378, s: 1.1 },
    { x: 108, y: 432, s: 0.95 },
    { x: 82, y: 522, s: 1.05 },
    { x: 215, y: 95, s: 0.95 },
    { x: 315, y: 102, s: 1.05 },
    { x: 438, y: 98, s: 0.92 },
    { x: 585, y: 92, s: 0.9 },
    { x: 742, y: 102, s: 1.05 },
    { x: 862, y: 108, s: 1.0 },
    { x: 945, y: 96, s: 1.05 },
    { x: 1052, y: 102, s: 0.92 },
    { x: 365, y: 622, s: 1.08 },
    { x: 455, y: 635, s: 0.95 },
    { x: 530, y: 615, s: 1.02 },
    { x: 645, y: 642, s: 0.98 },
    { x: 805, y: 648, s: 1.05 },
    { x: 938, y: 635, s: 1.05 },
    { x: 1072, y: 585, s: 1.0 },
  ];
  for (const t of treeSpots) {
    if (!isClearForProp(t.x, t.y, 12)) continue;
    drawPineTree(g, t.x, t.y, t.s);
  }

  // 4. GOBLIN CAVE ENTRANCE (upper-left around x=60, y=162)
  drawGoblinCave(g, 60, 162);
  const caveAccents = scene.add.graphics().setDepth(4);

  // 5. CASTLE GATE (right side around x=1196, y=392)
  drawCastleGate(g, 1196, 392);
  const castleOverlay = scene.add.graphics().setDepth(18);

  return { bgGraphics: g, streamRipples, caveAccents, castleOverlay };
}

function drawStaticStream(g: Phaser.GameObjects.Graphics, pts: { x: number; y: number }[]): void {
  const stroke = (w: number, color: number, alpha: number) => {
    g.lineStyle(w, color, alpha);
    g.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    });
    g.strokePath();
    g.fillStyle(color, alpha);
    for (const p of pts) g.fillCircle(p.x, p.y, w * 0.5);
  };
  // Sandy/muddy bank + deep water + bright mid channel
  stroke(38, 0x3b6331, 0.7);
  stroke(31, 0x265c73, 0.95);
  stroke(22, 0x3b8aa8, 0.9);
  stroke(11, 0x5ab3cf, 0.65);
}

function drawStreamRippleTrack(
  g: Phaser.GameObjects.Graphics,
  pts: { x: number; y: number }[],
  timeSec: number,
  phaseOffset: number,
): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const px = -uy;
    const py = ux;

    // 3 flowing shimmer dashes per stream segment
    for (let k = 0; k < 3; k++) {
      const flow = (timeSec * 0.45 + phaseOffset + i * 0.27 + k * 0.33) % 1;
      const lane = (k - 1) * 5.5 + Math.sin(timeSec * 2.8 + k * 2.1 + i) * 1.6;
      const cx = a.x + dx * flow + px * lane;
      const cy = a.y + dy * flow + py * lane;
      const alpha = Math.sin(flow * Math.PI) * 0.55;
      const dashLen = 8 + Math.sin(timeSec * 4 + k) * 2.5;

      g.lineStyle(1.8, 0xd8f6ff, alpha);
      g.beginPath();
      g.moveTo(cx - ux * dashLen * 0.5, cy - uy * dashLen * 0.5);
      g.lineTo(cx + ux * dashLen * 0.5, cy + uy * dashLen * 0.5);
      g.strokePath();
    }

    // Subtle animated sparkle droplet
    const spFlow = (timeSec * 0.32 + phaseOffset + i * 0.41) % 1;
    const sx = a.x + dx * spFlow + px * Math.sin(timeSec * 3.5 + i) * 4;
    const sy = a.y + dy * spFlow + py * Math.sin(timeSec * 3.5 + i) * 4;
    const spAlpha = Math.max(0, Math.sin(timeSec * 6 + i * 2.2)) * 0.7;
    g.fillStyle(0xffffff, spAlpha);
    g.fillCircle(sx, sy, 1.8);
  }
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
  g.fillStyle(0x23401c, 0.45);
  g.fillEllipse(x + 3 * s, y + 7 * s, 32 * s, 13 * s);
  g.fillStyle(0x5b3c22, 1);
  g.fillRect(x - 3.5 * s, y - 4 * s, 7 * s, 12 * s);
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
  g.fillStyle(0x22381c, 0.5);
  g.fillEllipse(x - 6, y + 26, 125, 58);

  g.fillStyle(0x4c4e52, 1);
  g.fillEllipse(x - 16, y - 8, 118, 108);
  g.fillStyle(0x63666b, 1);
  g.fillEllipse(x - 26, y - 22, 86, 68);
  g.fillStyle(0x3f6d32, 1);
  g.fillEllipse(x - 18, y - 48, 86, 30);

  g.fillStyle(0x161215, 1);
  g.fillEllipse(x + 8, y + 2, 50, 56);
  g.fillRect(x - 17, y + 2, 50, 26);

  g.fillStyle(0x5c3a1f, 1);
  g.fillRect(x - 14, y - 28, 7, 56);
  g.fillRect(x + 22, y - 28, 7, 56);
  g.fillStyle(0x6d4728, 1);
  g.fillRect(x - 18, y - 32, 52, 9);

  g.fillStyle(0xe8e0cb, 1);
  g.fillCircle(x + 8, y - 34, 7);
  g.fillRect(x + 4, y - 30, 8, 4);
  g.fillStyle(0x1a1516, 1);
  g.fillCircle(x + 5.5, y - 34.5, 1.7);
  g.fillCircle(x + 10.5, y - 34.5, 1.7);

  // Torch handles (animated flames drawn in caveAccents)
  for (const ty of [y - 16, y + 18]) {
    g.fillStyle(0x4a2f18, 1);
    g.fillRect(x + 28, ty, 4, 12);
  }
}

function drawCastleGate(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
  g.fillStyle(0x1f361a, 0.5);
  g.fillEllipse(x + 4, y + 48, 130, 44);

  g.fillStyle(0x888f96, 1);
  g.fillRect(x - 36, y - 58, 92, 112);
  g.lineStyle(2, 0x50565c, 1);
  g.strokeRect(x - 36, y - 58, 92, 112);

  g.lineStyle(1, 0x676e75, 0.65);
  for (let by = y - 44; by < y + 48; by += 14) {
    g.beginPath();
    g.moveTo(x - 35, by);
    g.lineTo(x + 54, by);
    g.strokePath();
  }

  g.fillStyle(0x211d24, 1);
  g.fillRect(x - 36, y - 16, 36, 46);
  g.fillCircle(x - 18, y - 16, 18);
  g.lineStyle(4, 0xb2b9c0, 1);
  g.strokeCircle(x - 18, y - 16, 19);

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

  for (const ty of [y - 68, y + 36]) {
    g.fillStyle(0x9ca4ac, 1);
    g.fillRect(x - 42, ty, 44, 42);
    g.lineStyle(2, 0x52585e, 1);
    g.strokeRect(x - 42, ty, 44, 42);
    g.fillStyle(0xb6bec6, 1);
    for (let cx = x - 44; cx <= x - 8; cx += 12) {
      g.fillRect(cx, ty - 7, 8, 9);
    }
    g.fillStyle(0x2b5a9e, 1);
    g.fillTriangle(x - 20, ty - 28, x - 46, ty - 5, x + 6, ty - 5);
    g.lineStyle(1.5, 0x1a3864, 1);
    g.strokeTriangle(x - 20, ty - 28, x - 46, ty - 5, x + 6, ty - 5);
  }

  g.fillStyle(0xd9a734, 1);
  g.fillCircle(x - 18, y - 42, 9);
  g.fillStyle(0xb8292f, 1);
  g.fillCircle(x - 18, y - 42, 6);
}

export function drawAnimatedMapAccents(
  layers: MapAnimatedLayers,
  timeSec: number,
  lives: number,
  maxLives: number,
  castleDamageFlash: number,
): void {
  // 1. Animated water ripples in both streams
  layers.streamRipples.clear();
  drawStreamRippleTrack(layers.streamRipples, UPPER_STREAM, timeSec, 0.0);
  drawStreamRippleTrack(layers.streamRipples, LOWER_STREAM, timeSec, 0.45);

  // 2. Goblin Cave blinking eyes & flickering torches
  const cave = layers.caveAccents;
  cave.clear();
  const caveX = 60;
  const caveY = 162;
  const blink = Math.sin(timeSec * 2.2) > -0.85;
  if (blink) {
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 5);
    cave.fillStyle(0xff3838, pulse);
    cave.fillCircle(caveX + 2, caveY - 3, 2.5);
    cave.fillCircle(caveX + 10, caveY - 3, 2.5);
  }
  for (let i = 0; i < 2; i++) {
    const ty = i === 0 ? caveY - 16 : caveY + 18;
    const flick = Math.sin(timeSec * 14 + i * 2.4) * 1.3;
    cave.fillStyle(0xff771f, 0.32);
    cave.fillCircle(caveX + 30, ty - 3, 9 + flick * 0.6);
    cave.fillStyle(0xff9224, 0.92);
    cave.fillCircle(caveX + 30 + flick * 0.3, ty - 2, 5 + flick * 0.3);
    cave.fillStyle(0xffe678, 1);
    cave.fillCircle(caveX + 30, ty - 3, 2.4);
  }

  // 3. Castle fluttering banners + progressive wall damage + subtle damage flash on leak
  const castle = layers.castleOverlay;
  castle.clear();
  const cx = 1196;
  const cy = 392;
  const wave = Math.sin(timeSec * 5.2) * 3.5;

  for (const ty of [cy - 96, cy + 8]) {
    const bx = cx - 20;
    castle.lineStyle(2, 0xead494, 1);
    castle.beginPath();
    castle.moveTo(bx, ty);
    castle.lineTo(bx, ty - 18);
    castle.strokePath();

    castle.fillStyle(0xc82c32, 1);
    castle.fillTriangle(bx, ty - 18, bx + 18, ty - 14 + wave, bx, ty - 8);
    castle.fillStyle(0xf2c94c, 1);
    castle.fillCircle(bx + 5, ty - 13 + wave * 0.35, 2);
  }

  // Progressive battle scars on the castle masonry as lives drop
  const lifeRatio = maxLives > 0 ? lives / maxLives : 0;
  if (lifeRatio <= 0.75) {
    castle.lineStyle(1.8, 0x26292e, 0.8);
    castle.beginPath();
    castle.moveTo(cx + 8, cy - 44);
    castle.lineTo(cx + 15, cy - 30);
    castle.lineTo(cx + 11, cy - 18);
    castle.strokePath();
  }
  if (lifeRatio <= 0.5) {
    castle.lineStyle(2, 0x222429, 0.9);
    castle.beginPath();
    castle.moveTo(cx + 28, cy + 4);
    castle.lineTo(cx + 19, cy + 18);
    castle.lineTo(cx + 26, cy + 31);
    castle.strokePath();
    // Subtle smoldering ember near gate
    const emberY = cy - 18 - ((timeSec * 18) % 24);
    castle.fillStyle(0xff7733, 0.55);
    castle.fillCircle(cx - 8 + Math.sin(timeSec * 5) * 4, emberY, 2);
  }
  if (lifeRatio <= 0.25) {
    // Subtle urgent crimson pulse around the portcullis when critical
    const warnAlpha = 0.14 + 0.12 * Math.sin(timeSec * 7);
    castle.fillStyle(0xff3838, warnAlpha);
    castle.fillCircle(cx - 18, cy + 2, 34);
  }

  // Subtle immediate Castle Gate damage flash whenever an enemy leaks!
  if (castleDamageFlash > 0) {
    const f = Math.min(1, castleDamageFlash / 0.45);
    castle.fillStyle(0xff4238, f * 0.42);
    castle.fillRoundedRect(cx - 42, cy - 66, 98, 134, 8);
    castle.lineStyle(3.5, 0xff9d5c, f * 0.9);
    castle.strokeCircle(cx - 18, cy + 4, 24 + (1 - f) * 28);
  }
}
