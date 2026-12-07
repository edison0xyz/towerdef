import { buildSmoothRoadPath, type RoadPath } from './path.ts';
import type { MapDefinition, MapId } from './types.ts';

export const MAP_ORDER: MapId[] = ['highlands', 'frostpeak', 'caldera'];

export const MAPS: Record<MapId, MapDefinition> = {
  highlands: {
    id: 'highlands',
    stageNumber: 1,
    name: 'Emerald Highlands',
    subtitle: 'Winding Valley • 1 Lane • Classic',
    biome: 'meadow',
    startingGold: 245,
    enemyHpMult: 0.88,
    controlLanes: [
      [
        { x: 72, y: 170 },
        { x: 225, y: 175 },
        { x: 275, y: 340 },
        { x: 355, y: 530 },
        { x: 475, y: 455 },
        { x: 485, y: 225 },
        { x: 595, y: 148 },
        { x: 695, y: 290 },
        { x: 735, y: 535 },
        { x: 875, y: 520 },
        { x: 925, y: 245 },
        { x: 1045, y: 200 },
        { x: 1105, y: 340 },
        { x: 1186, y: 394 },
      ],
    ],
    plots: [
      { id: 'p1', x: 190, y: 290 },
      { id: 'p2', x: 205, y: 455 },
      { id: 'p3', x: 385, y: 412 },
      { id: 'p4', x: 385, y: 248 },
      { id: 'p5', x: 592, y: 268 },
      { id: 'p6', x: 592, y: 448 },
      { id: 'p7', x: 820, y: 428 },
      { id: 'p8', x: 822, y: 248 },
      { id: 'p9', x: 1018, y: 315 },
      { id: 'p10', x: 1018, y: 495 },
    ],
    heroSpawn: { x: 1095, y: 355 },
    caves: [{ x: 66, y: 205 }],
    castlePos: { x: 1196, y: 444 },
    streams: [
      [
        { x: 1105, y: 54 },
        { x: 1152, y: 112 },
        { x: 1208, y: 160 },
        { x: 1286, y: 198 },
      ],
      [
        { x: 1142, y: 724 },
        { x: 1178, y: 656 },
        { x: 1226, y: 604 },
        { x: 1286, y: 572 },
      ],
    ],
    natureProps: [
      { x: 64, y: 372, key: 'prop-tree-pine', scale: 0.62 },
      { x: 112, y: 428, key: 'prop-tree-oak', scale: 0.56 },
      { x: 76, y: 512, key: 'prop-tree-pine', scale: 0.58, flip: true },
      { x: 104, y: 306, key: 'prop-rock-moss', scale: 0.42 },
      { x: 224, y: 100, key: 'prop-tree-pine', scale: 0.52 },
      { x: 332, y: 114, key: 'prop-tree-oak', scale: 0.54, flip: true },
      { x: 424, y: 106, key: 'prop-rock-moss', scale: 0.36 },
      { x: 754, y: 112, key: 'prop-tree-oak', scale: 0.54 },
      { x: 836, y: 106, key: 'prop-rock-moss', scale: 0.38, flip: true },
      { x: 912, y: 112, key: 'prop-tree-pine', scale: 0.54 },
      { x: 1018, y: 106, key: 'prop-tree-oak', scale: 0.52, flip: true },
      { x: 365, y: 636, key: 'prop-tree-oak', scale: 0.56 },
      { x: 472, y: 638, key: 'prop-tree-pine', scale: 0.54, flip: true },
      { x: 548, y: 618, key: 'prop-rock-moss', scale: 0.42 },
      { x: 636, y: 644, key: 'prop-tree-oak', scale: 0.54 },
      { x: 822, y: 646, key: 'prop-tree-pine', scale: 0.56, flip: true },
      { x: 938, y: 638, key: 'prop-tree-oak', scale: 0.55 },
      { x: 1064, y: 598, key: 'prop-rock-slate', scale: 0.4 },
    ],
  },

  frostpeak: {
    id: 'frostpeak',
    stageNumber: 2,
    name: 'Frostpeak Pass',
    subtitle: 'Tighter Alpine Switchback • Faster Pace',
    biome: 'snow',
    startingGold: 265,
    enemyHpMult: 0.88,
    controlLanes: [
      [
        { x: 76, y: 220 },
        { x: 260, y: 170 },
        { x: 435, y: 245 },
        { x: 465, y: 465 },
        { x: 625, y: 540 },
        { x: 755, y: 390 },
        { x: 775, y: 175 },
        { x: 965, y: 195 },
        { x: 1045, y: 385 },
        { x: 1186, y: 394 },
      ],
    ],
    plots: [
      { id: 'f1', x: 230, y: 268 },
      { id: 'f2', x: 358, y: 348 },
      { id: 'f3', x: 362, y: 505 },
      { id: 'f4', x: 592, y: 422 },
      { id: 'f5', x: 658, y: 262 },
      { id: 'f6', x: 882, y: 300 },
      { id: 'f7', x: 868, y: 446 },
      { id: 'f8', x: 1080, y: 262 },
      { id: 'f9', x: 1086, y: 492 },
    ],
    heroSpawn: { x: 1045, y: 385 },
    caves: [{ x: 68, y: 254 }],
    castlePos: { x: 1196, y: 444 },
    streams: [
      [
        { x: 520, y: 54 },
        { x: 560, y: 122 },
        { x: 635, y: 146 },
      ],
      [
        { x: 1125, y: 54 },
        { x: 1175, y: 126 },
        { x: 1286, y: 178 },
      ],
      [
        { x: 1148, y: 724 },
        { x: 1198, y: 636 },
        { x: 1286, y: 582 },
      ],
    ],
    natureProps: [
      { x: 95, y: 122, key: 'prop-rock-slate', scale: 0.44 },
      { x: 74, y: 382, key: 'prop-tree-pine', scale: 0.62 },
      { x: 138, y: 465, key: 'prop-rock-slate', scale: 0.46 },
      { x: 210, y: 530, key: 'prop-tree-pine', scale: 0.56, flip: true },
      { x: 342, y: 106, key: 'prop-tree-pine', scale: 0.54 },
      { x: 465, y: 118, key: 'prop-rock-slate', scale: 0.42 },
      { x: 855, y: 102, key: 'prop-tree-pine', scale: 0.52 },
      { x: 980, y: 104, key: 'prop-rock-slate', scale: 0.44, flip: true },
      { x: 472, y: 632, key: 'prop-rock-slate', scale: 0.44 },
      { x: 580, y: 644, key: 'prop-tree-pine', scale: 0.56 },
      { x: 735, y: 625, key: 'prop-rock-slate', scale: 0.48 },
      { x: 942, y: 618, key: 'prop-tree-pine', scale: 0.58, flip: true },
      { x: 1045, y: 615, key: 'prop-rock-slate', scale: 0.4 },
    ],
  },

  caldera: {
    id: 'caldera',
    stageNumber: 3,
    name: 'Ashen Caldera',
    subtitle: '2 Converging Caves • Volcanic Gauntlet',
    biome: 'volcanic',
    startingGold: 290,
    enemyHpMult: 0.84,
    controlLanes: [
      [
        { x: 74, y: 175 },
        { x: 265, y: 165 },
        { x: 445, y: 225 },
        { x: 605, y: 355 },
        { x: 785, y: 390 },
        { x: 945, y: 280 },
        { x: 1075, y: 345 },
        { x: 1186, y: 394 },
      ],
      [
        { x: 74, y: 485 },
        { x: 265, y: 525 },
        { x: 445, y: 470 },
        { x: 605, y: 355 },
        { x: 785, y: 390 },
        { x: 945, y: 495 },
        { x: 1075, y: 435 },
        { x: 1186, y: 394 },
      ],
    ],
    plots: [
      { id: 'c1', x: 215, y: 275 },
      { id: 'c2', x: 230, y: 415 },
      { id: 'c3', x: 415, y: 345 },
      { id: 'c4', x: 545, y: 200 },
      { id: 'c5', x: 545, y: 515 },
      { id: 'c6', x: 745, y: 275 },
      { id: 'c7', x: 755, y: 505 },
      { id: 'c8', x: 945, y: 390 },
      { id: 'c9', x: 1070, y: 235 },
    ],
    heroSpawn: { x: 680, y: 375 },
    caves: [
      { x: 66, y: 210 },
      { x: 66, y: 520 },
    ],
    castlePos: { x: 1196, y: 444 },
    streams: [
      [
        { x: 625, y: 54 },
        { x: 675, y: 122 },
        { x: 765, y: 158 },
        { x: 860, y: 132 },
        { x: 940, y: 54 },
      ],
      [
        { x: 1110, y: 54 },
        { x: 1170, y: 125 },
        { x: 1286, y: 180 },
      ],
      [
        { x: 1125, y: 724 },
        { x: 1188, y: 632 },
        { x: 1286, y: 568 },
      ],
    ],
    natureProps: [
      { x: 92, y: 345, key: 'prop-rock-slate', scale: 0.48 },
      { x: 225, y: 100, key: 'prop-rock-slate', scale: 0.42 },
      { x: 378, y: 112, key: 'prop-rock-slate', scale: 0.46, flip: true },
      { x: 472, y: 106, key: 'prop-rock-moss', scale: 0.36 },
      { x: 1018, y: 112, key: 'prop-rock-slate', scale: 0.46 },
      { x: 365, y: 625, key: 'prop-rock-slate', scale: 0.44 },
      { x: 478, y: 636, key: 'prop-rock-slate', scale: 0.48, flip: true },
      { x: 642, y: 632, key: 'prop-rock-slate', scale: 0.44 },
      { x: 842, y: 638, key: 'prop-rock-slate', scale: 0.46 },
      { x: 985, y: 625, key: 'prop-rock-slate', scale: 0.44, flip: true },
      { x: 1072, y: 568, key: 'prop-rock-slate', scale: 0.42 },
    ],
  },
};

const cachedLanes = new Map<MapId, RoadPath[]>();

export function getMapLanes(mapId: MapId): RoadPath[] {
  let lanes = cachedLanes.get(mapId);
  if (!lanes) {
    lanes = MAPS[mapId].controlLanes.map((ctrl) => buildSmoothRoadPath(ctrl));
    cachedLanes.set(mapId, lanes);
  }
  return lanes;
}

export function getMapDef(mapId: MapId): MapDefinition {
  return MAPS[mapId];
}
