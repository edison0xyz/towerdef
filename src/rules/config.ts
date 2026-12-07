import type {
  EnemyDefinition,
  EnemyType,
  PlotConfig,
  TowerDefinition,
  TowerType,
  Vec2,
  WaveDefinition,
} from './types.ts';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const STARTING_GOLD = 240;
export const STARTING_LIVES = 20;
export const SELL_REFUND_RATE = 0.7;
export const NEXT_WAVE_COUNTDOWN_SECONDS = 16;
export const ROAD_WIDTH = 46;

export const REINFORCEMENTS_COOLDOWN = 15;
export const REINFORCEMENTS_DURATION = 12;
export const METEOR_COOLDOWN = 40;
export const METEOR_DAMAGE = 185;
export const METEOR_RADIUS = 96;
export const METEOR_FALL_DURATION = 0.45;

export const PATH_WAYPOINTS: Vec2[] = [
  { x: 74, y: 235 },
  { x: 235, y: 235 },
  { x: 282, y: 266 },
  { x: 290, y: 448 },
  { x: 336, y: 514 },
  { x: 492, y: 522 },
  { x: 556, y: 468 },
  { x: 566, y: 224 },
  { x: 624, y: 165 },
  { x: 806, y: 165 },
  { x: 866, y: 226 },
  { x: 866, y: 462 },
  { x: 924, y: 520 },
  { x: 1058, y: 504 },
  { x: 1116, y: 424 },
  { x: 1188, y: 394 },
];

export const BUILD_PLOTS: PlotConfig[] = [
  { id: 'p1', x: 198, y: 356 }, // Inside first bend (clear of cave skull)
  { id: 'p2', x: 198, y: 148 }, // Above cave entrance straight
  { id: 'p3', x: 424, y: 426 }, // Center of lower U-bend
  { id: 'p4', x: 472, y: 286 }, // West side of middle north climb
  { id: 'p5', x: 422, y: 604 }, // South of bottom road
  { id: 'p6', x: 716, y: 274 }, // Upper-center triple-lane island
  { id: 'p7', x: 736, y: 444 }, // Lower-center island choke
  { id: 'p8', x: 984, y: 396 }, // Inside final bend before gate
  { id: 'p9', x: 1018, y: 594 }, // Outer final curve defense
];

export const TOWER_DEFS: Record<TowerType, TowerDefinition> = {
  archer: {
    type: 'archer',
    name: 'Archer Tower',
    shortName: 'Archer',
    description: 'Fast arrows • High single-target DPS',
    damageType: 'physical',
    accentColor: 0x62b850,
    levels: [
      { cost: 70, damage: 12, fireRate: 1.45, range: 195, projectileSpeed: 540 },
      { cost: 100, damage: 22, fireRate: 1.65, range: 215, projectileSpeed: 600 },
      { cost: 150, damage: 36, fireRate: 1.9, range: 240, projectileSpeed: 660 },
    ],
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    shortName: 'Barracks',
    description: 'Stalls enemies with melee militia',
    damageType: 'physical',
    accentColor: 0x4c9be8,
    levels: [
      {
        cost: 70,
        damage: 7,
        fireRate: 0,
        range: 165,
        soldierCount: 2,
        soldierHp: 105,
        soldierDamage: 8,
        soldierArmor: 0.1,
        soldierAttackRate: 1.0,
        soldierRespawn: 9,
      },
      {
        cost: 100,
        damage: 12,
        fireRate: 0,
        range: 175,
        soldierCount: 3,
        soldierHp: 155,
        soldierDamage: 13,
        soldierArmor: 0.25,
        soldierAttackRate: 1.1,
        soldierRespawn: 8,
      },
      {
        cost: 150,
        damage: 20,
        fireRate: 0,
        range: 190,
        soldierCount: 3,
        soldierHp: 245,
        soldierDamage: 21,
        soldierArmor: 0.4,
        soldierAttackRate: 1.2,
        soldierRespawn: 7,
      },
    ],
  },
  mage: {
    type: 'mage',
    name: 'Mage Tower',
    shortName: 'Mage',
    description: 'Arcane bolts • Ignores enemy armor',
    damageType: 'magic',
    accentColor: 0xb166f2,
    levels: [
      { cost: 100, damage: 28, fireRate: 0.72, range: 178, projectileSpeed: 390 },
      { cost: 130, damage: 50, fireRate: 0.8, range: 198, projectileSpeed: 430 },
      { cost: 180, damage: 82, fireRate: 0.9, range: 220, projectileSpeed: 470 },
    ],
  },
  artillery: {
    type: 'artillery',
    name: 'Artillery',
    shortName: 'Artillery',
    description: 'Explosive shells • AoE splash damage',
    damageType: 'explosive',
    accentColor: 0xe88635,
    levels: [
      { cost: 120, damage: 28, fireRate: 0.44, range: 185, splashRadius: 68, projectileSpeed: 290 },
      { cost: 150, damage: 48, fireRate: 0.48, range: 205, splashRadius: 78, projectileSpeed: 310 },
      { cost: 200, damage: 80, fireRate: 0.54, range: 228, splashRadius: 92, projectileSpeed: 330 },
    ],
  },
};

export const TOWER_ORDER: TowerType[] = ['archer', 'barracks', 'mage', 'artillery'];

export const ENEMY_DEFS: Record<EnemyType, EnemyDefinition> = {
  goblin: {
    type: 'goblin',
    name: 'Goblin',
    maxHp: 50,
    speed: 90,
    armor: 0,
    meleeDamage: 5,
    meleeRate: 1.0,
    bounty: 8,
    livesCost: 1,
    radius: 12,
  },
  orc: {
    type: 'orc',
    name: 'Orc Warrior',
    maxHp: 150,
    speed: 58,
    armor: 0.15,
    meleeDamage: 13,
    meleeRate: 0.9,
    bounty: 13,
    livesCost: 1,
    radius: 15,
  },
  knight: {
    type: 'knight',
    name: 'Armored Knight',
    maxHp: 240,
    speed: 42,
    armor: 0.65,
    meleeDamage: 18,
    meleeRate: 0.85,
    bounty: 20,
    livesCost: 2,
    radius: 16,
  },
  troll: {
    type: 'troll',
    name: 'Forest Troll',
    maxHp: 2650,
    speed: 32,
    armor: 0.25,
    meleeDamage: 56,
    meleeRate: 0.62,
    bounty: 150,
    livesCost: 20,
    radius: 25,
    isBoss: true,
    regenPerSec: 8,
    slamSplashRadius: 52,
  },
};

export const WAVES: WaveDefinition[] = [
  {
    index: 1,
    title: 'Goblin Scouts',
    preview: '9× Goblin (Fast)',
    groups: [{ type: 'goblin', count: 9, spacing: 0.85 }],
    clearBonus: 22,
  },
  {
    index: 2,
    title: 'Raiding Party',
    preview: '7× Goblin, 4× Orc Warrior',
    groups: [
      { type: 'goblin', count: 7, spacing: 0.72 },
      { type: 'orc', count: 4, spacing: 1.35, delayBefore: 1.4 },
    ],
    clearBonus: 26,
  },
  {
    index: 3,
    title: 'Goblin Swarm',
    preview: '15× Goblin, 6× Orc Warrior',
    groups: [
      { type: 'goblin', count: 15, spacing: 0.42 },
      { type: 'orc', count: 6, spacing: 1.0, delayBefore: 1.5 },
    ],
    clearBonus: 32,
  },
  {
    index: 4,
    title: 'Iron Vanguard',
    preview: '4× Armored Knight (High Armor!), 10× Goblin',
    groups: [
      { type: 'knight', count: 4, spacing: 1.6 },
      { type: 'goblin', count: 10, spacing: 0.52, delayBefore: 1.4 },
    ],
    clearBonus: 38,
  },
  {
    index: 5,
    title: 'Warband Charge',
    preview: '11× Orc, 16× Goblin, 5× Armored Knight',
    groups: [
      { type: 'orc', count: 11, spacing: 0.9 },
      { type: 'goblin', count: 16, spacing: 0.38, delayBefore: 1.1 },
      { type: 'knight', count: 5, spacing: 1.35, delayBefore: 1.2 },
    ],
    clearBonus: 44,
  },
  {
    index: 6,
    title: 'Steel Phalanx',
    preview: '9× Armored Knight, 9× Orc, 14× Goblin',
    groups: [
      { type: 'knight', count: 9, spacing: 1.2 },
      { type: 'orc', count: 9, spacing: 0.85, delayBefore: 1.0 },
      { type: 'goblin', count: 14, spacing: 0.35, delayBefore: 1.0 },
    ],
    clearBonus: 50,
  },
  {
    index: 7,
    title: 'Siege Prelude',
    preview: '20× Goblin, 13× Orc, 10× Armored Knight',
    groups: [
      { type: 'goblin', count: 20, spacing: 0.32 },
      { type: 'orc', count: 13, spacing: 0.72, delayBefore: 1.3 },
      { type: 'knight', count: 10, spacing: 1.1, delayBefore: 1.2 },
    ],
    clearBonus: 60,
  },
  {
    index: 8,
    title: 'Wrath of the Forest Troll',
    preview: 'BOSS: Forest Troll + 10× Orc, 9× Knight, 20× Goblin',
    groups: [
      { type: 'orc', count: 10, spacing: 0.75 },
      { type: 'troll', count: 1, spacing: 2.0, delayBefore: 1.6 },
      { type: 'knight', count: 9, spacing: 1.1, delayBefore: 1.8 },
      { type: 'goblin', count: 20, spacing: 0.3, delayBefore: 1.3 },
    ],
    clearBonus: 100,
  },
];
