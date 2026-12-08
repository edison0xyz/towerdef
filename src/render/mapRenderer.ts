import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, ROAD_WIDTH } from '../rules/config.ts';
import { getMapDef, getMapLanes, getMapWorldHeight, getMapWorldScale, getMapWorldWidth } from '../rules/maps.ts';
import { closestPointOnAnyLane, samplePath, smoothCatmullRom, type RoadPath } from '../rules/path.ts';
import type { BiomeType, MapId, Vec2 } from '../rules/types.ts';
import { RENDER_DPR } from '../ui/typography.ts';
import { addGameSprite } from './spriteManager.ts';

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface BiomePalette {
  gradTop: string;
  gradMid: string;
  gradBot: string;
  hillLight: string;
  hillDark: string;
  slopeRim: string;
  slopeShadow: string;
  tuftLight: string;
  tuftDark: string;
  roadLip: string;
  roadInk: string;
  roadBorder: string;
  roadBody: string;
  roadCenter: string;
  rutColor: string;
  edgeStones: string[];
  innerStones: string[];
  grassStroke: string;
  flowerA: string;
  flowerB: string;
  streamBank: string;
  streamEdge: string;
  streamDeep: string;
  streamMid: string;
  streamGlow: string;
  rippleHex: number;
  sparkleHex: number;
  propTint: number | null;
}

const BIOMES: Record<BiomeType, BiomePalette> = {
  meadow: {
    gradTop: '#5c9142',
    gradMid: '#4c803a',
    gradBot: '#3c682e',
    hillLight: 'rgba(136, 186, 90, 0.34)',
    hillDark: 'rgba(38, 68, 30, 0.28)',
    slopeRim: 'rgba(176, 214, 118, 0.28)',
    slopeShadow: 'rgba(30, 54, 24, 0.32)',
    tuftLight: 'rgba(150, 198, 98, 0.24)',
    tuftDark: 'rgba(42, 76, 33, 0.22)',
    roadLip: 'rgba(34, 58, 26, 0.62)',
    roadInk: '#3e2d1c',
    roadBorder: '#8b6a42',
    roadBody: '#bf9a64',
    roadCenter: '#d4b37e',
    rutColor: 'rgba(128, 95, 55, 0.26)',
    edgeStones: ['#8c8374', '#9e9585', '#766e60'],
    innerStones: ['#ad8957', '#c7a470', '#dfb984', '#9a7a4f'],
    grassStroke: '#2c5222',
    flowerA: '#ffe775',
    flowerB: '#f7f3e8',
    streamBank: 'rgba(42, 66, 36, 0.72)',
    streamEdge: '#3c4a35',
    streamDeep: '#1f556e',
    streamMid: '#3384a3',
    streamGlow: 'rgba(104, 198, 224, 0.55)',
    rippleHex: 0xd8f6ff,
    sparkleHex: 0xffffff,
    propTint: null,
  },
  snow: {
    gradTop: '#d7e6f0',
    gradMid: '#bed4e4',
    gradBot: '#9eb8cd',
    hillLight: 'rgba(255, 255, 255, 0.45)',
    hillDark: 'rgba(92, 122, 152, 0.30)',
    slopeRim: 'rgba(255, 255, 255, 0.48)',
    slopeShadow: 'rgba(84, 114, 146, 0.34)',
    tuftLight: 'rgba(245, 252, 255, 0.35)',
    tuftDark: 'rgba(118, 148, 176, 0.24)',
    roadLip: 'rgba(86, 112, 138, 0.58)',
    roadInk: '#37414d',
    roadBorder: '#7c8691',
    roadBody: '#a3aeb8',
    roadCenter: '#bbc5cf',
    rutColor: 'rgba(78, 92, 108, 0.28)',
    edgeStones: ['#6a7785', '#7e8c99', '#596573'],
    innerStones: ['#8f9ba6', '#aebac4', '#c9d4de', '#7c8894'],
    grassStroke: '#668499',
    flowerA: '#d4f3ff',
    flowerB: '#ffffff',
    streamBank: 'rgba(94, 124, 152, 0.7)',
    streamEdge: '#4b657d',
    streamDeep: '#1b5075',
    streamMid: '#3989bd',
    streamGlow: 'rgba(164, 232, 255, 0.65)',
    rippleHex: 0xe6fbff,
    sparkleHex: 0xffffff,
    propTint: 0xd6eeff,
  },
  volcanic: {
    gradTop: '#4a413f',
    gradMid: '#393232',
    gradBot: '#292324',
    hillLight: 'rgba(104, 86, 78, 0.34)',
    hillDark: 'rgba(18, 13, 14, 0.45)',
    slopeRim: 'rgba(148, 102, 74, 0.25)',
    slopeShadow: 'rgba(12, 8, 9, 0.48)',
    tuftLight: 'rgba(108, 92, 84, 0.25)',
    tuftDark: 'rgba(22, 17, 18, 0.34)',
    roadLip: 'rgba(18, 13, 13, 0.72)',
    roadInk: '#1c1412',
    roadBorder: '#5c4b43',
    roadBody: '#756258',
    roadCenter: '#8d796d',
    rutColor: 'rgba(42, 30, 26, 0.36)',
    edgeStones: ['#4c4444', '#5c5250', '#3a3334'],
    innerStones: ['#685952', '#7d6c63', '#8c7a70', '#544742'],
    grassStroke: '#382a26',
    flowerA: '#ff7b29',
    flowerB: '#ffd25a',
    streamBank: 'rgba(34, 20, 16, 0.85)',
    streamEdge: '#2e1812',
    streamDeep: '#a6260d',
    streamMid: '#e85d17',
    streamGlow: 'rgba(255, 210, 76, 0.75)',
    rippleHex: 0xffe46b,
    sparkleHex: 0xfff8b8,
    propTint: 0x8f8282,
  },
  swamp: {
    gradTop: '#314539',
    gradMid: '#26382f',
    gradBot: '#1c2924',
    hillLight: 'rgba(78, 122, 92, 0.32)',
    hillDark: 'rgba(14, 26, 20, 0.42)',
    slopeRim: 'rgba(116, 178, 134, 0.25)',
    slopeShadow: 'rgba(10, 20, 16, 0.46)',
    tuftLight: 'rgba(92, 146, 108, 0.24)',
    tuftDark: 'rgba(18, 34, 26, 0.34)',
    roadLip: 'rgba(16, 28, 22, 0.72)',
    roadInk: '#1b221e',
    roadBorder: '#4c5750',
    roadBody: '#68736a',
    roadCenter: '#7d8a7e',
    rutColor: 'rgba(34, 48, 38, 0.36)',
    edgeStones: ['#424f47', '#546359', '#323d37'],
    innerStones: ['#5d6b61', '#738277', '#849487', '#4d5950'],
    grassStroke: '#2d4f3a',
    flowerA: '#5ef2a8',
    flowerB: '#b8ffda',
    streamBank: 'rgba(18, 36, 28, 0.85)',
    streamEdge: '#1a382c',
    streamDeep: '#105442',
    streamMid: '#1f8a6b',
    streamGlow: 'rgba(94, 242, 168, 0.65)',
    rippleHex: 0x86efac,
    sparkleHex: 0xd1fae5,
    propTint: 0x92b39c,
  },
  abyss: {
    gradTop: '#2c2338',
    gradMid: '#211a2c',
    gradBot: '#16111f',
    hillLight: 'rgba(92, 62, 128, 0.32)',
    hillDark: 'rgba(10, 7, 16, 0.5)',
    slopeRim: 'rgba(162, 108, 224, 0.25)',
    slopeShadow: 'rgba(8, 5, 14, 0.52)',
    tuftLight: 'rgba(104, 72, 145, 0.24)',
    tuftDark: 'rgba(14, 10, 22, 0.4)',
    roadLip: 'rgba(12, 8, 20, 0.78)',
    roadInk: '#120d1a',
    roadBorder: '#463b57',
    roadBody: '#5d5070',
    roadCenter: '#74668a',
    rutColor: 'rgba(28, 18, 42, 0.42)',
    edgeStones: ['#3a3147', '#4b405c', '#2a2336'],
    innerStones: ['#544866', '#685b7d', '#7a6c91', '#443a54'],
    grassStroke: '#4c2d6e',
    flowerA: '#c084fc',
    flowerB: '#f0abfc',
    streamBank: 'rgba(20, 10, 32, 0.88)',
    streamEdge: '#24123b',
    streamDeep: '#581c87',
    streamMid: '#9333ea',
    streamGlow: 'rgba(216, 180, 254, 0.75)',
    rippleHex: 0xe879f9,
    sparkleHex: 0xf5d0fe,
    propTint: 0x86789c,
  },
  desert: {
    gradTop: '#c48d4e',
    gradMid: '#ad743c',
    gradBot: '#8b572b',
    hillLight: 'rgba(244, 206, 134, 0.36)',
    hillDark: 'rgba(84, 42, 18, 0.32)',
    slopeRim: 'rgba(255, 224, 158, 0.34)',
    slopeShadow: 'rgba(72, 34, 14, 0.38)',
    tuftLight: 'rgba(232, 188, 118, 0.28)',
    tuftDark: 'rgba(98, 54, 24, 0.24)',
    roadLip: 'rgba(86, 44, 18, 0.62)',
    roadInk: '#3d2412',
    roadBorder: '#8c6137',
    roadBody: '#d9b57c',
    roadCenter: '#ebd09e',
    rutColor: 'rgba(136, 92, 46, 0.3)',
    edgeStones: ['#9c754b', '#b58d5e', '#7d5a36'],
    innerStones: ['#c9a168', '#dfc08c', '#f0d7a8', '#b08853'],
    grassStroke: '#6d5e26',
    flowerA: '#ff9f43',
    flowerB: '#fef08a',
    streamBank: 'rgba(78, 52, 24, 0.78)',
    streamEdge: '#5c4b2c',
    streamDeep: '#0d6e7a',
    streamMid: '#18a3ad',
    streamGlow: 'rgba(103, 232, 249, 0.65)',
    rippleHex: 0xa5f3fc,
    sparkleHex: 0xecfeff,
    propTint: 0xd4a977,
  },
  storm: {
    gradTop: '#263847',
    gradMid: '#1c2b38',
    gradBot: '#131d27',
    hillLight: 'rgba(74, 118, 148, 0.32)',
    hillDark: 'rgba(8, 14, 22, 0.48)',
    slopeRim: 'rgba(125, 211, 252, 0.26)',
    slopeShadow: 'rgba(6, 12, 18, 0.52)',
    tuftLight: 'rgba(90, 134, 166, 0.24)',
    tuftDark: 'rgba(12, 22, 32, 0.36)',
    roadLip: 'rgba(10, 18, 28, 0.78)',
    roadInk: '#0d1520',
    roadBorder: '#3b4e63',
    roadBody: '#556c82',
    roadCenter: '#6d879e',
    rutColor: 'rgba(24, 38, 54, 0.38)',
    edgeStones: ['#334659', '#455c73', '#243342'],
    innerStones: ['#4d6378', '#617a91', '#7792ab', '#3e5266'],
    grassStroke: '#38637a',
    flowerA: '#38bdf8',
    flowerB: '#fde047',
    streamBank: 'rgba(12, 26, 40, 0.86)',
    streamEdge: '#1b3b54',
    streamDeep: '#0369a1',
    streamMid: '#0ea5e9',
    streamGlow: 'rgba(186, 230, 253, 0.72)',
    rippleHex: 0x7dd3fc,
    sparkleHex: 0xfef08a,
    propTint: 0x7fa3bd,
  },
};

export interface MapAnimatedLayers {
  mapId: MapId;
  biome: BiomeType;
  terrainImage: Phaser.GameObjects.Image;
  propSprites: Phaser.GameObjects.Image[];
  streamRipples: Phaser.GameObjects.Graphics;
  caveAccents: Phaser.GameObjects.Graphics;
  castleOverlay: Phaser.GameObjects.Graphics;
}

/**
 * Draws organic contoured hill slopes & smooth Catmull-Rom spline roads onto a pre-baked
 * Canvas2D texture tailored to each stage's biome (Emerald Highlands, Frostpeak Pass, Ashen Caldera).
 */
function buildPainterlyTerrainCanvas(scene: Phaser.Scene, mapId: MapId): Phaser.GameObjects.Image {
  const mapDef = getMapDef(mapId);
  const lanes = getMapLanes(mapId);
  const pal = BIOMES[mapDef.biome];
  const worldScale = getMapWorldScale(mapId);
  const worldW = getMapWorldWidth(mapId);
  const worldH = getMapWorldHeight(mapId);
  const texKey = `battlefield-terrain-${mapId}`;

  if (scene.textures.exists(texKey)) {
    scene.textures.remove(texKey);
  }
  const tex = scene.textures.createCanvas(
    texKey,
    Math.round(GAME_WIDTH * RENDER_DPR),
    Math.round(GAME_HEIGHT * RENDER_DPR),
  );
  if (!tex) throw new Error('Failed to create terrain canvas');
  const ctx = tex.getContext();
  ctx.scale(RENDER_DPR * worldScale, RENDER_DPR * worldScale);
  const rand = seededRandom(mapDef.stageNumber * 31337 + 71);

  // 1. Biome gradient base
  const bgGrad = ctx.createLinearGradient(0, 50 / worldScale, worldW, worldH);
  bgGrad.addColorStop(0, pal.gradTop);
  bgGrad.addColorStop(0.5, pal.gradMid);
  bgGrad.addColorStop(1, pal.gradBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, worldW, worldH);

  // 2. Organic sculpted terrain hills & subtle curved slope terraces!
  const hillCenters = [
    { x: worldW * 0.16, y: worldH * 0.43, rx: worldW * 0.17, ry: worldH * 0.22, light: true },
    { x: worldW * 0.36, y: worldH * 0.47, rx: worldW * 0.18, ry: worldH * 0.24, light: true },
    { x: worldW * 0.56, y: worldH * 0.44, rx: worldW * 0.19, ry: worldH * 0.26, light: true },
    { x: worldW * 0.77, y: worldH * 0.51, rx: worldW * 0.17, ry: worldH * 0.24, light: true },
    { x: worldW * 0.5, y: worldH * 0.13, rx: worldW * 0.3, ry: worldH * 0.13, light: false },
    { x: worldW * 0.13, y: worldH * 0.9, rx: worldW * 0.2, ry: worldH * 0.15, light: false },
    { x: worldW * 0.75, y: worldH * 0.9, rx: worldW * 0.22, ry: worldH * 0.15, light: false },
  ];
  for (const h of hillCenters) {
    const r = Math.max(h.rx, h.ry);
    const g = ctx.createRadialGradient(h.x - 24, h.y - 18, 12, h.x, h.y, r);
    g.addColorStop(0, h.light ? pal.hillLight : pal.hillDark);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, h.rx, h.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft curved contour embankments (natural topographic slope curves!)
  for (const plot of mapDef.plots) {
    // Subtle sunlit ridge highlight on top-left and cool shadow slope on bottom-right
    ctx.strokeStyle = pal.slopeRim;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(plot.x, plot.y + 2, 44, 31, 0, Math.PI * 1.05, Math.PI * 1.85);
    ctx.stroke();

    ctx.strokeStyle = pal.slopeShadow;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(plot.x + 2, plot.y + 5, 45, 32, 0, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();
  }

  // Painterly organic brushstrokes across the ground (scaled by map area)
  const areaMult = (worldW * worldH) / (GAME_WIDTH * GAME_HEIGHT);
  const strokeCount = Math.round(620 * Math.min(2.2, areaMult));
  const topSafe = 56 / worldScale;
  for (let i = 0; i < strokeCount; i++) {
    const gx = rand() * worldW;
    const gy = topSafe + rand() * (worldH - topSafe);
    ctx.fillStyle = rand() > 0.45 ? pal.tuftLight : pal.tuftDark;
    ctx.beginPath();
    ctx.ellipse(gx, gy, 9 + rand() * 15, 3 + rand() * 5, (rand() - 0.5) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Streams (Water / Frozen Ice / Glowing Molten Lava — smoothed via Catmull-Rom spline!)
  for (const stream of mapDef.streams) {
    drawPainterlyStream(ctx, smoothCatmullRom(stream, 10), pal, rand);
  }

  // 4. Smooth Catmull-Rom Spline Winding Roads!
  const traceAllLanes = () => {
    ctx.beginPath();
    for (const lane of lanes) {
      lane.waypoints.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
    }
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Soft outer turf embankment lip
  traceAllLanes();
  ctx.strokeStyle = pal.roadLip;
  ctx.lineWidth = ROAD_WIDTH + 18;
  ctx.stroke();

  // Warm dark comic-ink road outline
  traceAllLanes();
  ctx.strokeStyle = pal.roadInk;
  ctx.lineWidth = ROAD_WIDTH + 8;
  ctx.stroke();

  // Outer compacted bank
  traceAllLanes();
  ctx.strokeStyle = pal.roadBorder;
  ctx.lineWidth = ROAD_WIDTH + 3;
  ctx.stroke();

  // Main textured road surface
  traceAllLanes();
  ctx.strokeStyle = pal.roadBody;
  ctx.lineWidth = ROAD_WIDTH - 2;
  ctx.stroke();

  // Sunlit inner worn trail
  traceAllLanes();
  ctx.strokeStyle = pal.roadCenter;
  ctx.lineWidth = ROAD_WIDTH - 14;
  ctx.stroke();

  // Smooth wagon-wheel ruts & hand-painted gravel stones along every smooth spline lane
  for (const lane of lanes) {
    drawRoadDetails(ctx, lane, pal, rand);
  }

  // Subtle biome surface details (grass tufts / snowdrifts / desert ripples / storm rune cracks)
  const detailCount = Math.round(140 * Math.min(2.2, areaMult));
  for (let i = 0; i < detailCount; i++) {
    const x = 36 + rand() * (worldW - 72);
    const y = topSafe + 18 + rand() * (worldH - topSafe - 48);
    if (x * worldScale < 295 && y * worldScale > 585) continue;
    if (closestPointOnAnyLane(lanes, x, y).distToPoint < ROAD_WIDTH * 0.5 + 10) continue;

    if (mapDef.biome === 'volcanic' || mapDef.biome === 'abyss' || mapDef.biome === 'storm') {
      if (rand() < 0.35) {
        ctx.strokeStyle =
          mapDef.biome === 'abyss'
            ? 'rgba(192, 132, 252, 0.38)'
            : mapDef.biome === 'storm'
              ? 'rgba(125, 211, 252, 0.36)'
              : 'rgba(255, 112, 36, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 14, y + (rand() - 0.5) * 8);
        ctx.stroke();
      }
    } else if (mapDef.biome === 'desert') {
      // Wind-swept sand ripple ridges & hardy desert scrub
      ctx.strokeStyle = 'rgba(244, 210, 148, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.quadraticCurveTo(x, y - 3, x + 10, y + 1);
      ctx.stroke();
    } else {
      ctx.strokeStyle = pal.grassStroke;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y - 6);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1, y - 8);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 4, y - 5);
      ctx.stroke();
      if (rand() < 0.25) {
        ctx.fillStyle = rand() > 0.45 ? pal.flowerA : pal.flowerB;
        ctx.beginPath();
        ctx.arc(x + 2, y - 7, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Atmospheric vignette
  const vig = ctx.createRadialGradient(
    worldW / 2,
    worldH / 2,
    worldW * 0.36,
    worldW / 2,
    worldH / 2,
    worldW * 0.65,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(
    1,
    mapDef.biome === 'volcanic' || mapDef.biome === 'storm' ? 'rgba(10, 8, 12, 0.42)' : 'rgba(14, 24, 16, 0.26)',
  );
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, worldW, worldH);

  tex.refresh();
  return scene.add
    .image(0, 0, texKey)
    .setOrigin(0, 0)
    .setDisplaySize(worldW, worldH)
    .setDepth(0);
}

function drawRoadDetails(
  ctx: CanvasRenderingContext2D,
  lane: RoadPath,
  pal: BiomePalette,
  rand: () => number,
): void {
  // Smooth dual wheel ruts scaled for wider battlefield lanes
  for (const side of [-13, 13]) {
    ctx.beginPath();
    for (let d = 18; d < lane.totalLength - 18; d += 12) {
      const pt = samplePath(lane, d);
      const wx = pt.x + -pt.dy * side;
      const wy = pt.y + pt.dx * side;
      if (d === 18) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.strokeStyle = pal.rutColor;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Hand-painted shaded gravel & cobblestones
  for (let d = 16; d < lane.totalLength - 16; d += 10) {
    const pt = samplePath(lane, d);
    const perpX = -pt.dy;
    const perpY = pt.dx;
    const count = rand() < 0.45 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const offset = (rand() - 0.5) * (ROAD_WIDTH - 6);
      const sx = pt.x + perpX * offset + (rand() - 0.5) * 6;
      const sy = pt.y + perpY * offset + (rand() - 0.5) * 6;
      const rx = 2.6 + rand() * 4.4;
      const ry = 1.8 + rand() * 2.9;
      const rot = (rand() - 0.5) * Math.PI;
      const isEdge = Math.abs(offset) > ROAD_WIDTH * 0.34;
      const stones = isEdge ? pal.edgeStones : pal.innerStones;
      const fill = stones[Math.floor(rand() * stones.length)];

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rot);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(34, 24, 18, 0.48)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (rx > 4) {
        ctx.fillStyle = 'rgba(255, 248, 232, 0.28)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.25, -ry * 0.25, rx * 0.42, ry * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}

function drawPainterlyStream(
  ctx: CanvasRenderingContext2D,
  pts: Vec2[],
  pal: BiomePalette,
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

  trace();
  ctx.strokeStyle = pal.streamBank;
  ctx.lineWidth = 44;
  ctx.stroke();

  trace();
  ctx.strokeStyle = pal.streamEdge;
  ctx.lineWidth = 36;
  ctx.stroke();

  trace();
  ctx.strokeStyle = pal.streamDeep;
  ctx.lineWidth = 31;
  ctx.stroke();

  trace();
  ctx.strokeStyle = pal.streamMid;
  ctx.lineWidth = 22;
  ctx.stroke();

  trace();
  ctx.strokeStyle = pal.streamGlow;
  ctx.lineWidth = 11;
  ctx.stroke();

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const px = -dy / len;
    const py = dx / len;
    for (let k = 0; k < 5; k++) {
      const t = rand();
      const side = rand() > 0.5 ? 1 : -1;
      const sx = a.x + dx * t + px * side * (16 + rand() * 4);
      const sy = a.y + dy * t + py * side * (16 + rand() * 4);
      ctx.fillStyle = pal.edgeStones[0];
      ctx.strokeStyle = '#221c1a';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 4 + rand() * 3, 2.5 + rand() * 2, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function drawBattlefieldMap(scene: Phaser.Scene, mapId: MapId): MapAnimatedLayers {
  const mapDef = getMapDef(mapId);
  const lanes = getMapLanes(mapId);
  const pal = BIOMES[mapDef.biome];

  const terrainImage = buildPainterlyTerrainCanvas(scene, mapId);
  const streamRipples = scene.add.graphics().setDepth(2);
  const propShadowGraphics = scene.add.graphics().setDepth(3);
  const propSprites: Phaser.GameObjects.Image[] = [];

  const worldScale = getMapWorldScale(mapId);
  for (const p of mapDef.natureProps) {
    if (p.x * worldScale < 305 && p.y * worldScale > 580) continue;
    if (closestPointOnAnyLane(lanes, p.x, p.y).distToPoint < ROAD_WIDTH * 0.5 + 10) continue;

    propShadowGraphics.fillStyle(0x162216, 0.42);
    const sw = p.key.includes('tree') ? 46 * p.scale : 64 * p.scale;
    const sh = p.key.includes('tree') ? 18 * p.scale : 24 * p.scale;
    propShadowGraphics.fillEllipse(p.x + 2, p.y + 4, sw, sh);

    const spr = addGameSprite(scene, p.x, p.y + 4, p.key)
      .setOrigin(0.5, 0.92)
      .setScale(p.scale)
      .setFlipX(Boolean(p.flip))
      .setDepth(10 + p.y * 0.0075);
    if (pal.propTint !== null) {
      spr.setTint(pal.propTint);
    }
    propSprites.push(spr);
  }

  const caveAccents = scene.add.graphics().setDepth(18.8);
  const castleOverlay = scene.add.graphics().setDepth(19.2);

  return { mapId, biome: mapDef.biome, terrainImage, propSprites, streamRipples, caveAccents, castleOverlay };
}

function drawStreamRippleTrack(
  g: Phaser.GameObjects.Graphics,
  pts: Vec2[],
  timeSec: number,
  phaseOffset: number,
  rippleHex: number,
  sparkleHex: number,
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
      const flow = (timeSec * 0.42 + phaseOffset + i * 0.27 + k * 0.33) % 1;
      const lane = (k - 1) * 5.5 + Math.sin(timeSec * 2.8 + k * 2.1 + i) * 1.6;
      const cx = a.x + dx * flow + px * lane;
      const cy = a.y + dy * flow + py * lane;
      const alpha = Math.sin(flow * Math.PI) * 0.6;
      const dashLen = 8 + Math.sin(timeSec * 4 + k) * 2.5;

      g.lineStyle(2, rippleHex, alpha);
      g.beginPath();
      g.moveTo(cx - ux * dashLen * 0.5, cy - uy * dashLen * 0.5);
      g.lineTo(cx + ux * dashLen * 0.5, cy + uy * dashLen * 0.5);
      g.strokePath();
    }

    const spFlow = (timeSec * 0.3 + phaseOffset + i * 0.41) % 1;
    const sx = a.x + dx * spFlow + px * Math.sin(timeSec * 3.5 + i) * 4;
    const sy = a.y + dy * spFlow + py * Math.sin(timeSec * 3.5 + i) * 4;
    const spAlpha = Math.max(0, Math.sin(timeSec * 6 + i * 2.2)) * 0.78;
    g.fillStyle(sparkleHex, spAlpha);
    g.fillCircle(sx, sy, 2);
  }
}

export function drawAnimatedMapAccents(
  layers: MapAnimatedLayers,
  timeSec: number,
  lives: number,
  maxLives: number,
  castleDamageFlash: number,
): void {
  const mapDef = getMapDef(layers.mapId);
  const pal = BIOMES[layers.biome];

  // 1. Animated water / frozen-ice / molten-lava ripples
  layers.streamRipples.clear();
  mapDef.streams.forEach((st, idx) => {
    drawStreamRippleTrack(layers.streamRipples, st, timeSec, idx * 0.37, pal.rippleHex, pal.sparkleHex);
  });

  // 2. Blinking red eyes & torch flicker over every Goblin Cave on the map
  const cave = layers.caveAccents;
  cave.clear();
  const blink = Math.sin(timeSec * 2.2) > -0.85;
  const flick = Math.sin(timeSec * 14) * 1.4;
  for (const c of mapDef.caves) {
    if (blink) {
      const pulse = 0.65 + 0.35 * Math.sin(timeSec * 5);
      cave.fillStyle(0xff3838, pulse);
      cave.fillCircle(c.x + 1, c.y - 38, 2.2);
      cave.fillCircle(c.x + 8, c.y - 38, 2.2);
    }
    cave.fillStyle(0xff8424, 0.25);
    cave.fillCircle(c.x - 5, c.y - 34, 9 + flick * 0.5);
    cave.fillCircle(c.x + 38, c.y - 56, 9 - flick * 0.5);
  }

  // 3. Castle Gate damage flash & progressive warning embers
  const castle = layers.castleOverlay;
  castle.clear();
  const cx = mapDef.castlePos.x;
  const cy = mapDef.castlePos.y - 58;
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
