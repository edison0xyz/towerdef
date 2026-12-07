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

export const HERO_MOVE_SPEED = 152;
export const HERO_INTERCEPT_RADIUS = 76;
export const HERO_AURA_RADIUS = 118;
export const HERO_AURA_DAMAGE_MULT = 1.2;
export const HERO_CLEAVE_COOLDOWN = 7.0;
export const HERO_CLEAVE_RADIUS = 68;
export const HERO_RESPAWN_SECONDS = 14;
export const HERO_SPAWN_POS: Vec2 = { x: 1098, y: 364 };

export const HERO_LEVEL_STATS = [
  { maxHp: 300, damage: 18, armor: 0.3, cleaveDamage: 42, xpToNext: 120 },
  { maxHp: 375, damage: 24, armor: 0.36, cleaveDamage: 58, xpToNext: 220 },
  { maxHp: 460, damage: 31, armor: 0.42, cleaveDamage: 76, xpToNext: 360 },
  { maxHp: 560, damage: 39, armor: 0.48, cleaveDamage: 96, xpToNext: 540 },
  { maxHp: 680, damage: 48, armor: 0.54, cleaveDamage: 120, xpToNext: 0 },
] as const;

export const PATH_WAYPOINTS: Vec2[] = [
  { x: 72, y: 162 },
  { x: 230, y: 162 },
  { x: 278, y: 204 },
  { x: 278, y: 472 },
  { x: 322, y: 526 },
  { x: 430, y: 526 },
  { x: 476, y: 472 },
  { x: 476, y: 210 },
  { x: 522, y: 152 },
  { x: 648, y: 152 },
  { x: 696, y: 206 },
  { x: 696, y: 514 },
  { x: 744, y: 568 },
  { x: 862, y: 568 },
  { x: 912, y: 514 },
  { x: 912, y: 232 },
  { x: 962, y: 184 },
  { x: 1054, y: 196 },
  { x: 1098, y: 252 },
  { x: 1098, y: 364 },
  { x: 1186, y: 394 },
];

export const BUILD_PLOTS: PlotConfig[] = [
  { id: 'p1', x: 188, y: 268 }, // Inside first bend (clear of cave skull)
  { id: 'p2', x: 190, y: 428 }, // West of lower leg 1
  { id: 'p3', x: 378, y: 422 }, // Lower-left U-bend interior
  { id: 'p4', x: 378, y: 256 }, // Upper-left interior between leg 1 & 2
  { id: 'p5', x: 586, y: 256 }, // Upper-center inverted-U interior
  { id: 'p6', x: 586, y: 444 }, // Lower-center between leg 2 & 3
  { id: 'p7', x: 804, y: 466 }, // Lower-right U-bend interior
  { id: 'p8', x: 804, y: 290 }, // Mid-right interior between leg 3 & 4
  { id: 'p9', x: 1006, y: 294 }, // Upper-right final bend interior
  { id: 'p10', x: 1012, y: 474 }, // Outer final gate defense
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
    maxHp: 60,
    speed: 94,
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
    maxHp: 180,
    speed: 60,
    armor: 0.15,
    meleeDamage: 14,
    meleeRate: 0.9,
    bounty: 13,
    livesCost: 1,
    radius: 15,
  },
  knight: {
    type: 'knight',
    name: 'Armored Knight',
    maxHp: 295,
    speed: 44,
    armor: 0.65,
    meleeDamage: 19,
    meleeRate: 0.85,
    bounty: 20,
    livesCost: 2,
    radius: 16,
  },
  troll: {
    type: 'troll',
    name: 'Forest Troll',
    maxHp: 3250,
    speed: 34,
    armor: 0.25,
    meleeDamage: 58,
    meleeRate: 0.62,
    bounty: 160,
    livesCost: 20,
    radius: 25,
    isBoss: true,
    regenPerSec: 10,
    slamSplashRadius: 54,
  },
};

export const WAVES: WaveDefinition[] = [
  {
    index: 1,
    title: 'Goblin Scouts',
    preview: '10× Goblin (Fast)',
    groups: [{ type: 'goblin', count: 10, spacing: 0.8 }],
    clearBonus: 22,
  },
  {
    index: 2,
    title: 'Raiding Party',
    preview: '8× Goblin, 5× Orc Warrior',
    groups: [
      { type: 'goblin', count: 8, spacing: 0.68 },
      { type: 'orc', count: 5, spacing: 1.25, delayBefore: 1.3 },
    ],
    clearBonus: 26,
  },
  {
    index: 3,
    title: 'Goblin Swarm',
    preview: '18× Goblin, 7× Orc Warrior',
    groups: [
      { type: 'goblin', count: 18, spacing: 0.38 },
      { type: 'orc', count: 7, spacing: 0.95, delayBefore: 1.4 },
    ],
    clearBonus: 32,
  },
  {
    index: 4,
    title: 'Iron Vanguard',
    preview: '5× Armored Knight (High Armor!), 12× Goblin',
    groups: [
      { type: 'knight', count: 5, spacing: 1.5 },
      { type: 'goblin', count: 12, spacing: 0.48, delayBefore: 1.3 },
    ],
    clearBonus: 38,
  },
  {
    index: 5,
    title: 'Warband Charge',
    preview: '13× Orc, 18× Goblin, 6× Armored Knight',
    groups: [
      { type: 'orc', count: 13, spacing: 0.82 },
      { type: 'goblin', count: 18, spacing: 0.34, delayBefore: 1.1 },
      { type: 'knight', count: 6, spacing: 1.25, delayBefore: 1.2 },
    ],
    clearBonus: 44,
  },
  {
    index: 6,
    title: 'Steel Phalanx',
    preview: '10× Armored Knight, 11× Orc, 16× Goblin',
    groups: [
      { type: 'knight', count: 10, spacing: 1.1 },
      { type: 'orc', count: 11, spacing: 0.78, delayBefore: 1.0 },
      { type: 'goblin', count: 16, spacing: 0.32, delayBefore: 1.0 },
    ],
    clearBonus: 50,
  },
  {
    index: 7,
    title: 'Siege Prelude',
    preview: '24× Goblin, 15× Orc, 11× Armored Knight',
    groups: [
      { type: 'goblin', count: 24, spacing: 0.28 },
      { type: 'orc', count: 15, spacing: 0.68, delayBefore: 1.2 },
      { type: 'knight', count: 11, spacing: 1.0, delayBefore: 1.1 },
    ],
    clearBonus: 60,
  },
  {
    index: 8,
    title: 'Wrath of the Forest Troll',
    preview: 'BOSS: Forest Troll + 12× Orc, 10× Knight, 24× Goblin',
    groups: [
      { type: 'orc', count: 12, spacing: 0.7 },
      { type: 'troll', count: 1, spacing: 2.0, delayBefore: 1.6 },
      { type: 'knight', count: 10, spacing: 1.0, delayBefore: 1.8 },
      { type: 'goblin', count: 24, spacing: 0.28, delayBefore: 1.2 },
    ],
    clearBonus: 100,
  },
];
