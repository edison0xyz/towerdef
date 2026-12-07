import type {
  ArcherSpecialization,
  DifficultyConfig,
  DifficultyId,
  EnemyDefinition,
  EnemyType,
  TowerDefinition,
  TowerSpecializationDef,
  TowerType,
  WaveDefinition,
} from './types.ts';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const SELL_REFUND_RATE = 0.7;
export const NEXT_WAVE_COUNTDOWN_SECONDS = 15;
export const ROAD_WIDTH = 46;

export const REINFORCEMENTS_COOLDOWN = 15;
export const REINFORCEMENTS_DURATION = 12;
export const METEOR_COOLDOWN = 40;
export const METEOR_DAMAGE = 210;
export const METEOR_RADIUS = 102;
export const METEOR_FALL_DURATION = 0.45;

export const HERO_MOVE_SPEED = 154;
export const HERO_INTERCEPT_RADIUS = 76;
export const HERO_AURA_RADIUS = 118;
export const HERO_AURA_DAMAGE_MULT = 1.2;
export const HERO_CLEAVE_COOLDOWN = 7.2;
export const HERO_CLEAVE_RADIUS = 68;
export const HERO_RESPAWN_SECONDS = 15;

export const HERO_LEVEL_STATS = [
  { maxHp: 300, damage: 18, armor: 0.3, cleaveDamage: 44, xpToNext: 130 },
  { maxHp: 375, damage: 24, armor: 0.36, cleaveDamage: 60, xpToNext: 240 },
  { maxHp: 460, damage: 31, armor: 0.42, cleaveDamage: 78, xpToNext: 380 },
  { maxHp: 560, damage: 39, armor: 0.48, cleaveDamage: 98, xpToNext: 560 },
  { maxHp: 680, damage: 48, armor: 0.54, cleaveDamage: 122, xpToNext: 0 },
] as const;

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  normal: {
    id: 'normal',
    name: 'Normal',
    description: '20 Lives • Balanced challenge',
    lives: 20,
    hpMult: 1.0,
    speedMult: 1.0,
    scoreMult: 1.0,
    color: '#6ee787',
  },
  veteran: {
    id: 'veteran',
    name: 'Veteran',
    description: '15 Lives • +28% HP • 1.3× Score',
    lives: 15,
    hpMult: 1.28,
    speedMult: 1.1,
    scoreMult: 1.3,
    color: '#ffb74d',
  },
  heroic: {
    id: 'heroic',
    name: 'Heroic',
    description: '10 Lives • +52% HP • 1.7× Score',
    lives: 10,
    hpMult: 1.52,
    speedMult: 1.16,
    scoreMult: 1.7,
    color: '#ff6b6b',
  },
};

export const DIFFICULTY_ORDER: DifficultyId[] = ['normal', 'veteran', 'heroic'];

export const TOWER_DEFS: Record<TowerType, TowerDefinition> = {
  archer: {
    type: 'archer',
    name: 'Archer Tower',
    shortName: 'Archer',
    description: 'Fast arrows • Hits ground & flying',
    damageType: 'physical',
    accentColor: 0x62b850,
    canHitFlying: true,
    levels: [
      { cost: 70, damage: 13, fireRate: 1.48, range: 200, projectileSpeed: 560 },
      { cost: 100, damage: 23, fireRate: 1.68, range: 222, projectileSpeed: 620 },
      { cost: 150, damage: 38, fireRate: 1.92, range: 248, projectileSpeed: 680 },
    ],
  },
  ice: {
    type: 'ice',
    name: 'Ice Tower',
    shortName: 'Ice',
    description: 'Frost Nova AoE • Chills & slows all foes',
    damageType: 'frost',
    accentColor: 0x4cc9f0,
    canHitFlying: true,
    levels: [
      { cost: 70, damage: 14, fireRate: 0.48, range: 162, slowFactor: 0.38, slowDuration: 2.5 },
      { cost: 100, damage: 24, fireRate: 0.54, range: 182, slowFactor: 0.46, slowDuration: 3.1 },
      { cost: 150, damage: 40, fireRate: 0.6, range: 204, slowFactor: 0.54, slowDuration: 3.6 },
    ],
  },
  mage: {
    type: 'mage',
    name: 'Mage Tower',
    shortName: 'Mage',
    description: 'Arcane bolts • Ignores armor • Hits flying',
    damageType: 'magic',
    accentColor: 0xb166f2,
    canHitFlying: true,
    levels: [
      { cost: 100, damage: 30, fireRate: 0.72, range: 180, projectileSpeed: 400 },
      { cost: 130, damage: 54, fireRate: 0.8, range: 200, projectileSpeed: 440 },
      { cost: 180, damage: 88, fireRate: 0.9, range: 224, projectileSpeed: 480 },
    ],
  },
  artillery: {
    type: 'artillery',
    name: 'Artillery',
    shortName: 'Artillery',
    description: 'Massive ground AoE • Ground targets only',
    damageType: 'explosive',
    accentColor: 0xe88635,
    canHitFlying: false,
    levels: [
      { cost: 120, damage: 32, fireRate: 0.43, range: 188, splashRadius: 72, projectileSpeed: 295 },
      { cost: 150, damage: 54, fireRate: 0.47, range: 208, splashRadius: 82, projectileSpeed: 315 },
      { cost: 200, damage: 88, fireRate: 0.53, range: 230, splashRadius: 96, projectileSpeed: 335 },
    ],
  },
};

export const TOWER_ORDER: TowerType[] = ['archer', 'ice', 'mage', 'artillery'];

/**
 * Balanced Level-4 Archer branching specializations (230g each -> 550g total invested):
 * - Volley Marksman (multishot): 30 dmg x 1.55/s x up to 3 distinct targets = 46.5 single / 139.5 triple-target DPS
 * - Repeater Bastion (rapid):    27 dmg x 3.85/s single-target = 104.0 focused DPS (still countered by 68% armor)
 */
export const ARCHER_SPECIALIZATIONS: Record<ArcherSpecialization, TowerSpecializationDef> = {
  multishot: {
    id: 'multishot',
    name: 'Volley Marksman',
    shortName: 'Volley ×3',
    description: 'Fires 3 arrows at up to 3 targets • Anti-swarm & Bat flocks',
    accentColor: 0x34d399,
    stats: {
      cost: 230,
      damage: 30,
      fireRate: 1.55,
      range: 262,
      projectileSpeed: 700,
      multiTargetCount: 3,
    },
  },
  rapid: {
    id: 'rapid',
    name: 'Repeater Bastion',
    shortName: 'Rapid Fire',
    description: 'Blistering 3.85× rapid-fire bolts • Melts Shamans & Bosses',
    accentColor: 0xf97316,
    stats: {
      cost: 230,
      damage: 27,
      fireRate: 3.85,
      range: 268,
      projectileSpeed: 760,
      multiTargetCount: 1,
    },
  },
};

export const ARCHER_SPEC_ORDER: ArcherSpecialization[] = ['multishot', 'rapid'];

export const ENEMY_DEFS: Record<EnemyType, EnemyDefinition> = {
  goblin: {
    type: 'goblin',
    name: 'Goblin',
    maxHp: 74,
    speed: 104,
    armor: 0,
    meleeDamage: 6,
    meleeRate: 1.0,
    bounty: 8,
    livesCost: 1,
    radius: 12,
  },
  orc: {
    type: 'orc',
    name: 'Orc Warrior',
    maxHp: 225,
    speed: 65,
    armor: 0.15,
    meleeDamage: 15,
    meleeRate: 0.9,
    bounty: 13,
    livesCost: 1,
    radius: 15,
  },
  bat: {
    type: 'bat',
    name: 'Goblin Bat Rider',
    maxHp: 115,
    speed: 90,
    armor: 0,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    bounty: 13,
    livesCost: 1,
    radius: 14,
  },
  shaman: {
    type: 'shaman',
    name: 'Orc Shaman',
    maxHp: 200,
    speed: 58,
    armor: 0.1,
    healAmount: 30,
    healRadius: 105,
    healCooldown: 3.1,
    meleeDamage: 10,
    meleeRate: 0.85,
    bounty: 18,
    livesCost: 1,
    radius: 14,
  },
  knight: {
    type: 'knight',
    name: 'Armored Knight',
    maxHp: 375,
    speed: 48,
    armor: 0.68,
    slowResist: 0.35,
    meleeDamage: 22,
    meleeRate: 0.85,
    bounty: 21,
    livesCost: 2,
    radius: 16,
  },
  troll: {
    type: 'troll',
    name: 'Forest Troll',
    maxHp: 3600,
    speed: 37,
    armor: 0.28,
    slowResist: 0.45,
    meleeDamage: 68,
    meleeRate: 0.65,
    bounty: 180,
    livesCost: 20,
    radius: 25,
    isBoss: true,
    regenPerSec: 10,
    slamSplashRadius: 58,
  },
};

export const WAVES: WaveDefinition[] = [
  {
    index: 1,
    title: 'Goblin Rush',
    preview: '12× Goblin (Fast)',
    groups: [{ type: 'goblin', count: 12, spacing: 0.68 }],
    clearBonus: 20,
  },
  {
    index: 2,
    title: 'Shaman Warband',
    preview: '10× Goblin, 6× Orc Warrior, 2× Orc Shaman (Healer!)',
    groups: [
      { type: 'goblin', count: 10, spacing: 0.55 },
      { type: 'orc', count: 6, spacing: 1.05, delayBefore: 1.0 },
      { type: 'shaman', count: 2, spacing: 1.6, delayBefore: 0.4 },
    ],
    clearBonus: 26,
  },
  {
    index: 3,
    title: 'Sky Raiders',
    preview: '6× Bat Rider (FLYING!), 14× Goblin, 5× Orc',
    groups: [
      { type: 'bat', count: 6, spacing: 1.05 },
      { type: 'goblin', count: 14, spacing: 0.4, delayBefore: 1.0 },
      { type: 'orc', count: 5, spacing: 0.9, delayBefore: 0.8 },
    ],
    clearBonus: 32,
  },
  {
    index: 4,
    title: 'Iron Phalanx',
    preview: '6× Armored Knight (68% Armor), 3× Shaman, 12× Goblin',
    groups: [
      { type: 'knight', count: 6, spacing: 1.3 },
      { type: 'shaman', count: 3, spacing: 1.4, delayBefore: 0.6 },
      { type: 'goblin', count: 12, spacing: 0.42, delayBefore: 1.0 },
    ],
    clearBonus: 38,
  },
  {
    index: 5,
    title: 'Wings & Axes',
    preview: '12× Bat Rider (Flying), 13× Orc, 4× Shaman, 6× Knight',
    groups: [
      { type: 'orc', count: 13, spacing: 0.72 },
      { type: 'bat', count: 12, spacing: 0.65, delayBefore: 0.9 },
      { type: 'shaman', count: 4, spacing: 1.2, delayBefore: 0.5 },
      { type: 'knight', count: 6, spacing: 1.15, delayBefore: 0.9 },
    ],
    clearBonus: 46,
  },
  {
    index: 6,
    title: 'Relentless Siege',
    preview: '11× Armored Knight, 12× Bat Rider, 5× Shaman, 18× Goblin',
    groups: [
      { type: 'knight', count: 11, spacing: 0.95 },
      { type: 'shaman', count: 5, spacing: 1.1, delayBefore: 0.5 },
      { type: 'bat', count: 12, spacing: 0.58, delayBefore: 0.8 },
      { type: 'goblin', count: 18, spacing: 0.26, delayBefore: 0.7 },
    ],
    clearBonus: 54,
  },
  {
    index: 7,
    title: 'Dark Tide',
    preview: '16× Bat Rider, 16× Orc, 12× Knight, 6× Shaman, 24× Goblin',
    groups: [
      { type: 'goblin', count: 24, spacing: 0.24 },
      { type: 'bat', count: 16, spacing: 0.5, delayBefore: 0.8 },
      { type: 'orc', count: 16, spacing: 0.58, delayBefore: 0.8 },
      { type: 'knight', count: 12, spacing: 0.9, delayBefore: 0.8 },
      { type: 'shaman', count: 6, spacing: 1.0, delayBefore: 0.4 },
    ],
    clearBonus: 65,
  },
  {
    index: 8,
    title: 'Wrath of the Forest Troll',
    preview: 'BOSS: Forest Troll + 6× Shaman, 14× Bat Rider, 12× Knight, 22× Goblin',
    groups: [
      { type: 'orc', count: 12, spacing: 0.6 },
      { type: 'troll', count: 1, spacing: 2.0, delayBefore: 1.2 },
      { type: 'shaman', count: 6, spacing: 1.1, delayBefore: 0.5 },
      { type: 'bat', count: 14, spacing: 0.55, delayBefore: 1.0 },
      { type: 'knight', count: 12, spacing: 0.9, delayBefore: 1.0 },
      { type: 'goblin', count: 22, spacing: 0.24, delayBefore: 0.9 },
    ],
    clearBonus: 120,
  },
];
