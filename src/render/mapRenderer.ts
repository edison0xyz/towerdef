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
  terrainImage: Phaser.GameObjects.Image;
  propSprites: Phaser.GameObjects.Image[];
  streamRipples: Phaser.GameObjects.Graphics;
  caveAccents: Phaser.GameObjects.Graphics;
  castleOverlay: Phaser.GameObjects.Graphics;
}

const TERRAIN_TEXTURE_KEY = 'battlefield-painterly-terrain';

/**
 * Renders a lush, cohesive hand-painted storybook terrain + textured gravel/cobblestone road
 * once onto an offscreen Canvas2D texture so the ground matches our hand-painted towers & castle.
 */
function buildPainterlyTerrainCanvas(scene: Phaser.Scene): Phaser.GameObjects.Image {
  if (scene.textures.exists(TERRAIN_TEXTURE_KEY)) {
    scene.textures.remove(TERRAIN_TEXTURE_KEY);
  }
  const tex = scene.textures.createCanvas(TERRAIN_TEXTURE_KEY, GAME_WIDTH, GAME_HEIGHT);
  if (!tex) {
    throw new Error('Failed to create battlefield terrain canvas');
  }
  const ctx = tex.getContext();
  const rand = seededRandom(99421);

  // 1. Rich sunlit highland meadow gradient base
  const bgGrad = ctx.createLinearGradient(0, 50, GAME_WIDTH, GAME_HEIGHT);
  bgGrad.addColorStop(0, '#5a8e41');
  bgGrad.addColorStop(0.5, '#4b7e39');
  bgGrad.addColorStop(1, '#3d692f');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  // Soft rolling hill light & shadow washes
  const hills = [
    { x: 210, y: 310, r: 220, col: 'rgba(128, 178, 84, 0.34)' },
    { x: 430, y: 350, r: 230, col: 'rgba(134, 184, 88, 0.32)' },
    { x: 650, y: 310, r: 240, col: 'rgba(124, 176, 82, 0.30)' },
    { x: 870, y: 375, r: 230, col: 'rgba(132, 182, 86, 0.30)' },
    { x: 1050, y: 350, r: 210, col: 'rgba(120, 170, 78, 0.28)' },
    { x: 640, y: 90, r: 340, col: 'rgba(42, 74, 34, 0.28)' },
    { x: 130, y: 650, r: 250, col: 'rgba(38, 68, 30, 0.32)' },
  ];
  for (const h of hills) {
    const g = ctx.createRadialGradient(h.x, h.y, 12, h.x, h.y, h.r);
    g.addColorStop(0, h.col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  }

  // Organic painterly grass brushstrokes & clover speckles across the meadow
  for (let i = 0; i < 650; i++) {
    const gx = rand() * GAME_WIDTH;
    const gy = 56 + rand() * (GAME_HEIGHT - 56);
    const bright = rand() > 0.45;
    ctx.fillStyle = bright ? 'rgba(148, 194, 96, 0.24)' : 'rgba(44, 78, 34, 0.22)';
    ctx.beginPath();
    ctx.ellipse(gx, gy, 8 + rand() * 14, 3 + rand() * 5, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Scenic rocky-banked streams (upper-right & lower-right)
  drawPainterlyStream(ctx, UPPER_STREAM, rand);
  drawPainterlyStream(ctx, LOWER_STREAM, rand);

  // 3. Textured Hand-Painted Gravel & Cobblestone Winding Road!
  const traceRoad = () => {
    ctx.beginPath();
    PATH_WAYPOINTS.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft mossy turf shadow lip
  traceRoad();
  ctx.strokeStyle = 'rgba(35, 58, 26, 0.65)';
  ctx.lineWidth = ROAD_WIDTH + 18;
  ctx.stroke();

  // Warm comic-ink dark soil outline (#3f2e1d)
  traceRoad();
  ctx.strokeStyle = '#3f2e1d';
  ctx.lineWidth = ROAD_WIDTH + 8;
  ctx.stroke();

  // Outer compacted earth border
  traceRoad();
  ctx.strokeStyle = '#8b6a42';
  ctx.lineWidth = ROAD_WIDTH + 3;
  ctx.stroke();

  // Main warm gravel road base
  traceRoad();
  ctx.strokeStyle = '#be9963';
  ctx.lineWidth = ROAD_WIDTH - 2;
  ctx.stroke();

  // Sunlit worn inner sand track
  traceRoad();
  ctx.strokeStyle = '#d3b27d';
  ctx.lineWidth = ROAD_WIDTH - 14;
  ctx.stroke();

  // Subtle dual wagon-wheel ruts
  for (const side of [-8, 8]) {
    ctx.beginPath();
    for (let d = 16; d < ROAD_PATH.totalLength - 16; d += 14) {
      const pt = samplePath(ROAD_PATH, d);
      const wx = pt.x + -pt.dy * side;
      const wy = pt.y + pt.dx * side;
      if (d === 16) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.strokeStyle = 'rgba(130, 96, 56, 0.28)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  }

  // Hand-painted shaded gravel stones & cobblestone clusters along the entire 2565px road!
  for (let d = 18; d < ROAD_PATH.totalLength - 18; d += 9) {
    const pt = samplePath(ROAD_PATH, d);
    const perpX = -pt.dy;
    const perpY = pt.dx;
    const stonesHere = rand() < 0.45 ? 2 : 1;
    for (let k = 0; k < stonesHere; k++) {
      const offset = (rand() - 0.5) * (ROAD_WIDTH - 6);
      const sx = pt.x + perpX * offset + (rand() - 0.5) * 6;
      const sy = pt.y + perpY * offset + (rand() - 0.5) * 6;
      const rx = 2.6 + rand() * 4.5;
      const ry = 1.8 + rand() * 3.0;
      const rot = (rand() - 0.5) * Math.PI;
      const isEdgeStone = Math.abs(offset) > ROAD_WIDTH * 0.34;
      const palette = isEdgeStone
        ? ['#8c8374', '#9e9585', '#766e60']
        : ['#ad8957', '#c7a470', '#dfb984', '#9a7a4f'];
      const fill = palette[Math.floor(rand() * palette.length)];

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle top-left highlight + dark warm ink rim for hand-painted cohesion
      ctx.strokeStyle = 'rgba(48, 35, 22, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (rx > 4) {
        ctx.fillStyle = 'rgba(255, 245, 220, 0.32)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.25, -ry * 0.25, rx * 0.45, ry * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Subtle hand-drawn grass blades & wildflowers peeking around road edges & open turf
  for (let i = 0; i < 160; i++) {
    const x = 36 + rand() * (GAME_WIDTH - 72);
    const y = 74 + rand() * (GAME_HEIGHT - 102);
    if (x < 290 && y > 585) continue;
    const roadDist = closestPointOnPath(ROAD_PATH, x, y).distToPoint;
    if (roadDist < ROAD_WIDTH * 0.5 + 8) continue;

    ctx.strokeStyle = '#2c5222';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3, y - 6);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 1, y - 8);
    ctx.moveTo(x, y);
    ctx.lineTo(x + 4, y - 5);
    ctx.stroke();
    if (rand() < 0.28) {
      ctx.fillStyle = rand() > 0.45 ? '#ffe775' : '#f7f3e8';
      ctx.beginPath();
      ctx.arc(x + 2, y - 7, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle warm atmospheric vignette framing the battlefield
  const vig = ctx.createRadialGradient(
    GAME_WIDTH / 2,
    GAME_HEIGHT / 2,
    GAME_WIDTH * 0.36,
    GAME_WIDTH / 2,
    GAME_HEIGHT / 2,
    GAME_WIDTH * 0.65,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(16, 26, 14, 0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

  tex.refresh();
  return scene.add.image(0, 0, TERRAIN_TEXTURE_KEY).setOrigin(0, 0).setDepth(0);
}

function drawPainterlyStream(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  rand: () => number,
): void {
  const trace = () => {
    ctx.beginPath();
    pts.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Muddy/pebbled river bank + ink shore + deep teal + bright cyan channel
  trace();
  ctx.strokeStyle = 'rgba(42, 66, 36, 0.72)';
  ctx.lineWidth = 44;
  ctx.stroke();

  trace();
  ctx.strokeStyle = '#3c4a35';
  ctx.lineWidth = 36;
  ctx.stroke();

  trace();
  ctx.strokeStyle = '#1f556e';
  ctx.lineWidth = 31;
  ctx.stroke();

  trace();
  ctx.strokeStyle = '#3384a3';
  ctx.lineWidth = 22;
  ctx.stroke();

  trace();
  ctx.strokeStyle = 'rgba(104, 198, 224, 0.55)';
  ctx.lineWidth = 11;
  ctx.stroke();

  // Riverbank pebbles
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const px = -dy / len;
    const py = dx / len;
    for (let k = 0; k < 6; k++) {
      const t = rand();
      const side = rand() > 0.5 ? 1 : -1;
      const sx = a.x + dx * t + px * side * (16 + rand() * 4);
      const sy = a.y + dy * t + py * side * (16 + rand() * 4);
      ctx.fillStyle = '#7b8280';
      ctx.strokeStyle = '#29302c';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4 + rand() * 3, 2.5 + rand() * 2, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function drawBattlefieldMap(scene: Phaser.Scene): MapAnimatedLayers {
  const terrainImage = buildPainterlyTerrainCanvas(scene);
  const streamRipples = scene.add.graphics().setDepth(2);
  const propShadowGraphics = scene.add.graphics().setDepth(3);
  const propSprites: Phaser.GameObjects.Image[] = [];

  const isClearForProp = (x: number, y: number, margin: number): boolean => {
    if (y < 78 || y > GAME_HEIGHT - 28 || x < 42 || x > GAME_WIDTH - 48) return false;
    if (x < 305 && y > 580) return false; // Bottom-left spells + Hero dock
    if (x < 165 && y > 85 && y < 235) return false; // Goblin Cave
    if (x > 1105 && y > 275 && y < 500) return false; // Castle Gate
    if (x > 1075 && y < 225) return false; // Upper stream
    if (x > 1105 && y > 550) return false; // Lower stream
    if (closestPointOnPath(ROAD_PATH, x, y).distToPoint < ROAD_WIDTH * 0.5 + margin) return false;
    for (const p of BUILD_PLOTS) {
      if (Math.hypot(p.x - x, p.y - y) < 46 + margin) return false;
    }
    return true;
  };

  // Place our hand-painted Pine Trees, Oak Trees, Mossy Boulders, and Slate Rocks!
  const natureProps: { x: number; y: number; key: string; scale: number; flip?: boolean }[] = [
    // Left forest border
    { x: 64, y: 368, key: 'prop-tree-pine', scale: 0.62 },
    { x: 112, y: 422, key: 'prop-tree-oak', scale: 0.56 },
    { x: 74, y: 508, key: 'prop-tree-pine', scale: 0.58, flip: true },
    { x: 108, y: 306, key: 'prop-rock-moss', scale: 0.42 },
    { x: 140, y: 526, key: 'prop-rock-slate', scale: 0.36 },
    // Top highland ridge
    { x: 222, y: 102, key: 'prop-tree-pine', scale: 0.52 },
    { x: 318, y: 112, key: 'prop-tree-oak', scale: 0.54, flip: true },
    { x: 392, y: 102, key: 'prop-rock-moss', scale: 0.36 },
    { x: 454, y: 106, key: 'prop-tree-pine', scale: 0.5 },
    { x: 586, y: 98, key: 'prop-rock-slate', scale: 0.34 },
    { x: 752, y: 110, key: 'prop-tree-oak', scale: 0.54 },
    { x: 822, y: 104, key: 'prop-rock-moss', scale: 0.38, flip: true },
    { x: 882, y: 114, key: 'prop-tree-pine', scale: 0.54 },
    { x: 966, y: 106, key: 'prop-tree-oak', scale: 0.52, flip: true },
    { x: 1046, y: 112, key: 'prop-tree-pine', scale: 0.5 },
    // Bottom meadow border
    { x: 356, y: 632, key: 'prop-tree-oak', scale: 0.56 },
    { x: 452, y: 642, key: 'prop-tree-pine', scale: 0.55, flip: true },
    { x: 528, y: 618, key: 'prop-rock-moss', scale: 0.42 },
    { x: 598, y: 646, key: 'prop-tree-oak', scale: 0.54 },
    { x: 662, y: 650, key: 'prop-tree-pine', scale: 0.52 },
    { x: 806, y: 652, key: 'prop-tree-pine', scale: 0.56, flip: true },
    { x: 926, y: 644, key: 'prop-tree-oak', scale: 0.56 },
    { x: 1024, y: 618, key: 'prop-rock-slate', scale: 0.4 },
    { x: 1084, y: 586, key: 'prop-tree-pine', scale: 0.52 },
  ];

  for (const p of natureProps) {
    const margin = p.key.includes('tree') ? 16 : 12;
    if (!isClearForProp(p.x, p.y, margin)) continue;
    // Contact ground shadow under every hand-painted prop
    propShadowGraphics.fillStyle(0x1b3016, 0.42);
    const sw = p.key.includes('tree') ? 46 * p.scale : 64 * p.scale;
    const sh = p.key.includes('tree') ? 18 * p.scale : 24 * p.scale;
    propShadowGraphics.fillEllipse(p.x + 2, p.y + 4, sw, sh);

    const spr = scene.add
      .image(p.x, p.y + 4, p.key)
      .setOrigin(0.5, 0.92)
      .setScale(p.scale)
      .setFlipX(Boolean(p.flip))
      .setDepth(10 + p.y * 0.01);
    propSprites.push(spr);
  }

  const caveAccents = scene.add.graphics().setDepth(16);
  const castleOverlay = scene.add.graphics().setDepth(19);

  return { terrainImage, propSprites, streamRipples, caveAccents, castleOverlay };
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

    for (let k = 0; k < 3; k++) {
      const flow = (timeSec * 0.45 + phaseOffset + i * 0.27 + k * 0.33) % 1;
      const lane = (k - 1) * 5.5 + Math.sin(timeSec * 2.8 + k * 2.1 + i) * 1.6;
      const cx = a.x + dx * flow + px * lane;
      const cy = a.y + dy * flow + py * lane;
      const alpha = Math.sin(flow * Math.PI) * 0.58;
      const dashLen = 8 + Math.sin(timeSec * 4 + k) * 2.5;

      g.lineStyle(1.9, 0xd8f6ff, alpha);
      g.beginPath();
      g.moveTo(cx - ux * dashLen * 0.5, cy - uy * dashLen * 0.5);
      g.lineTo(cx + ux * dashLen * 0.5, cy + uy * dashLen * 0.5);
      g.strokePath();
    }

    const spFlow = (timeSec * 0.32 + phaseOffset + i * 0.41) % 1;
    const sx = a.x + dx * spFlow + px * Math.sin(timeSec * 3.5 + i) * 4;
    const sy = a.y + dy * spFlow + py * Math.sin(timeSec * 3.5 + i) * 4;
    const spAlpha = Math.max(0, Math.sin(timeSec * 6 + i * 2.2)) * 0.72;
    g.fillStyle(0xffffff, spAlpha);
    g.fillCircle(sx, sy, 1.8);
  }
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

  // 2. Subtle blinking red eyes & torch glow over the hand-painted Goblin Cave
  const cave = layers.caveAccents;
  cave.clear();
  const blink = Math.sin(timeSec * 2.2) > -0.85;
  if (blink) {
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 5);
    cave.fillStyle(0xff3838, pulse);
    cave.fillCircle(67, 166, 2.2);
    cave.fillCircle(74, 166, 2.2);
  }
  const flick = Math.sin(timeSec * 14) * 1.4;
  cave.fillStyle(0xff8424, 0.26);
  cave.fillCircle(61, 168, 9 + flick * 0.5);
  cave.fillCircle(104, 146, 9 - flick * 0.5);

  // 3. Castle subtle warning pulse & damage flash when lives drop
  const castle = layers.castleOverlay;
  castle.clear();
  const cx = 1196;
  const cy = 386;
  const lifeRatio = maxLives > 0 ? lives / maxLives : 0;

  if (lifeRatio <= 0.5) {
    const emberY = cy - 10 - ((timeSec * 18) % 26);
    castle.fillStyle(0xff7733, 0.6);
    castle.fillCircle(cx - 12 + Math.sin(timeSec * 5) * 5, emberY, 2.2);
  }
  if (lifeRatio <= 0.25) {
    const warnAlpha = 0.16 + 0.12 * Math.sin(timeSec * 7);
    castle.fillStyle(0xff3838, warnAlpha);
    castle.fillCircle(cx - 8, cy + 4, 42);
  }

  if (castleDamageFlash > 0) {
    const f = Math.min(1, castleDamageFlash / 0.45);
    castle.lineStyle(3.5, 0xff8d4d, f * 0.9);
    castle.strokeCircle(cx - 10, cy + 6, 30 + (1 - f) * 34);
  }
}
