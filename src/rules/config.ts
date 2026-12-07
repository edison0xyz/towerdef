import type {
  ArcherSpecialization,
  DifficultyConfig,
  DifficultyId,
  EnemyDefinition,
  EnemyType,
  HeroWeaponSpec,
  HydraSpecialization,
  MapId,
  TowerDefinition,
  TowerSpecialization,
  TowerSpecializationDef,
  TowerType,
  WaveDefinition,
} from './types.ts';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const SELL_REFUND_RATE = 0.7;
export const NEXT_WAVE_COUNTDOWN_SECONDS = 15;
export const ROAD_WIDTH = 62;
export const CRIT_CHANCE = 0.1;
export const CRIT_DAMAGE_MULT = 2.0;

/**
 * Wave HP scaling curve:
 * - Slightly gentler on Waves 1-2 while players have only Lv.1 towers
 * - Scales steeply across Waves 4-8 so upgraded Lv.3/Lv.4 towers & crits still face intense resistance
 */
export const WAVE_HP_MULTIPLIERS = [0.84, 0.94, 1.12, 1.38, 1.75, 2.25, 2.8, 3.3, 3.75, 4.2] as const;

export function getWaveHpMultiplier(waveNumber: number): number {
  if (waveNumber <= 0) return 1.0;
  return WAVE_HP_MULTIPLIERS[Math.min(WAVE_HP_MULTIPLIERS.length - 1, waveNumber - 1)];
}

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
  { maxHp: 300, damage: 18, armor: 0.3, cleaveDamage: 44, xpToNext: 110 },
  { maxHp: 375, damage: 24, armor: 0.36, cleaveDamage: 60, xpToNext: 210 },
  { maxHp: 460, damage: 31, armor: 0.42, cleaveDamage: 78, xpToNext: 360 },
  { maxHp: 560, damage: 39, armor: 0.48, cleaveDamage: 98, xpToNext: 540 },
  { maxHp: 680, damage: 48, armor: 0.54, cleaveDamage: 122, xpToNext: 720 },
] as const;

export function getHeroStatsForLevel(level: number): {
  maxHp: number;
  damage: number;
  armor: number;
  cleaveDamage: number;
  xpToNext: number;
} {
  const safeLv = Math.max(1, Math.floor(level));
  if (safeLv <= HERO_LEVEL_STATS.length) {
    return HERO_LEVEL_STATS[safeLv - 1];
  }
  const extra = safeLv - HERO_LEVEL_STATS.length;
  return {
    maxHp: 680 + extra * 135,
    damage: 48 + extra * 11,
    armor: Math.min(0.7, 0.54 + extra * 0.025),
    cleaveDamage: 122 + extra * 28,
    xpToNext: 720 + extra * 240,
  };
}

export const HERO_WEAPON_DEFS: Record<
  HeroWeaponSpec,
  { id: HeroWeaponSpec; name: string; shortName: string; description: string; accentColor: number }
> = {
  dual_swords: {
    id: 'dual_swords',
    name: 'Dual Swords',
    shortName: 'Dual Swords',
    description: 'Savage Blow: rapid 5-hit flurry with stacked damage & swift anti-air blades',
    accentColor: 0xf43f5e,
  },
  polearm: {
    id: 'polearm',
    name: 'Polearm Halberd',
    shortName: 'Polearm',
    description: 'Sweeping Reach: strikes up to 3 enemies at once (clips flying foes!)',
    accentColor: 0x38bdf8,
  },
};

export const HERO_WEAPON_ORDER: HeroWeaponSpec[] = ['dual_swords', 'polearm'];
export const SAVAGE_BLOW_HITS = 5;
export const SAVAGE_BLOW_INTERVAL = 0.065;
export const SAVAGE_BLOW_DAMAGE_MULT = 0.42;
export const POLEARM_MAX_TARGETS = 3;
export const POLEARM_SWEEP_RADIUS = 80;
export const POLEARM_DAMAGE_MULT = 1.05;
export const HERO_AIR_RANGE = 170;
export const SOLDIER_AIR_RANGE = 145;

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  normal: {
    id: 'normal',
    name: 'Standard',
    description: '20 Lives • Tough late maps',
    lives: 20,
    hpMult: 1.0,
    speedMult: 1.0,
    scoreMult: 1.0,
    color: '#6ee787',
  },
  veteran: {
    id: 'veteran',
    name: 'Intermediate',
    description: '15 Lives • +16% HP • 1.35× Score',
    lives: 15,
    hpMult: 1.16,
    speedMult: 1.05,
    scoreMult: 1.35,
    color: '#ffb74d',
  },
  heroic: {
    id: 'heroic',
    name: 'Hell',
    description: '10 Lives • +28% HP • 1.8× Score',
    lives: 10,
    hpMult: 1.28,
    speedMult: 1.09,
    scoreMult: 1.8,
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
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    shortName: 'Barracks',
    description: 'Summons infantry to block & stall ground mobs (Lv.1: 1 → Lv.5: 5) • Ground only',
    lv4Name: 'Paladin Keep',
    lv4Description: '4 armored Paladins hold the road • Upgrades to Lv.5 Royal Citadel (5 troops!)',
    damageType: 'physical',
    accentColor: 0x3b82f6,
    canHitFlying: false,
    levels: [
      {
        cost: 70,
        damage: 10,
        fireRate: 0,
        range: 180,
        soldierCount: 1,
        soldierHp: 120,
        soldierDamage: 10,
        soldierArmor: 0.15,
        respawnTime: 10.0,
      },
      {
        cost: 100,
        damage: 16,
        fireRate: 0,
        range: 195,
        soldierCount: 2,
        soldierHp: 175,
        soldierDamage: 16,
        soldierArmor: 0.25,
        respawnTime: 9.5,
      },
      {
        cost: 140,
        damage: 23,
        fireRate: 0,
        range: 210,
        soldierCount: 3,
        soldierHp: 245,
        soldierDamage: 23,
        soldierArmor: 0.35,
        respawnTime: 9.0,
      },
      {
        cost: 195,
        damage: 32,
        fireRate: 0,
        range: 225,
        soldierCount: 4,
        soldierHp: 330,
        soldierDamage: 32,
        soldierArmor: 0.45,
        respawnTime: 8.5,
      },
      {
        cost: 260,
        damage: 44,
        fireRate: 0,
        range: 245,
        soldierCount: 5,
        soldierHp: 440,
        soldierDamage: 44,
        soldierArmor: 0.55,
        respawnTime: 8.0,
      },
    ],
  },
  ice: {
    type: 'ice',
    name: 'Ice Tower',
    shortName: 'Ice',
    description: 'Frost Nova (5s CD: 1.5s freeze -> slow) • Higher levels add Frost Bolts',
    lv4Name: 'Glacial Sovereign',
    lv4Description: 'Deep Freeze Nova (5s CD: 1.5s freeze -> slow) + Twin Frost Bolts • Extended range',
    damageType: 'frost',
    accentColor: 0x4cc9f0,
    canHitFlying: true,
    levels: [
      {
        cost: 70,
        damage: 18,
        fireRate: 0.2, // Exact 5.0s cooldown on Frost Nova blast
        range: 192,
        freezeDuration: 1.5,
        slowFactor: 0.38,
        slowDuration: 3.0,
        projectileSpeed: 540,
      },
      {
        cost: 100,
        damage: 28,
        fireRate: 0.2, // Exact 5.0s cooldown on Frost Nova blast
        range: 214,
        freezeDuration: 1.5,
        slowFactor: 0.46,
        slowDuration: 3.4,
        icicleDamage: 24,
        icicleFireRate: 0.96,
        icicleTargetCount: 1,
        projectileSpeed: 580,
      },
      {
        cost: 150,
        damage: 42,
        fireRate: 0.2, // Exact 5.0s cooldown on Frost Nova blast
        range: 238,
        freezeDuration: 1.5,
        slowFactor: 0.53,
        slowDuration: 3.8,
        icicleDamage: 36,
        icicleFireRate: 1.08,
        icicleTargetCount: 1,
        projectileSpeed: 620,
      },
      {
        cost: 230,
        damage: 62,
        fireRate: 0.2, // Exact 5.0s cooldown on Frost Nova blast
        range: 268,
        freezeDuration: 1.5,
        slowFactor: 0.61,
        slowDuration: 4.3,
        icicleDamage: 46,
        icicleFireRate: 1.2,
        icicleTargetCount: 2,
        projectileSpeed: 680,
      },
    ],
  },
  mage: {
    type: 'mage',
    name: 'Mage Tower',
    shortName: 'Mage',
    description: 'Chain Lightning (10% Stun) • Ignores armor • Jumps across enemies',
    lv4Name: 'Storm Archmage',
    lv4Description: '5-target Thunder Strike (-10%/hop, 10% Stun) • Ignores armor',
    damageType: 'magic',
    accentColor: 0xb166f2,
    canHitFlying: true,
    levels: [
      {
        cost: 100,
        damage: 28,
        fireRate: 0.72,
        range: 185,
        chainCount: 1,
        chainRadius: 130,
        chainFalloff: 0.1,
        stunChance: 0.1,
        stunDuration: 1.0,
      },
      {
        cost: 130,
        damage: 49,
        fireRate: 0.8,
        range: 205,
        chainCount: 2,
        chainRadius: 135,
        chainFalloff: 0.1,
        stunChance: 0.1,
        stunDuration: 1.0,
      },
      {
        cost: 180,
        damage: 76,
        fireRate: 0.9,
        range: 228,
        chainCount: 3,
        chainRadius: 145,
        chainFalloff: 0.1,
        stunChance: 0.1,
        stunDuration: 1.0,
      },
      {
        cost: 250,
        damage: 104,
        fireRate: 0.98,
        range: 258,
        chainCount: 5,
        chainRadius: 165,
        chainFalloff: 0.1,
        stunChance: 0.1,
        stunDuration: 1.0,
      },
    ],
  },
  artillery: {
    type: 'artillery',
    name: 'Artillery',
    shortName: 'Artillery',
    description: 'Massive ground AoE • Flak blasts clip flyers • Lv.4 Siege Cannon hits air!',
    lv4Name: 'Siege Cannon',
    lv4Description: 'Heavy Siege Cannon firing blazing cannonballs + magma craters • Hits air & ground!',
    damageType: 'explosive',
    accentColor: 0xe88635,
    canHitFlying: false,
    levels: [
      { cost: 120, damage: 32, fireRate: 0.43, range: 188, splashRadius: 72, projectileSpeed: 295 },
      { cost: 150, damage: 53, fireRate: 0.47, range: 208, splashRadius: 82, projectileSpeed: 315 },
      { cost: 200, damage: 85, fireRate: 0.53, range: 230, splashRadius: 96, projectileSpeed: 335 },
      {
        cost: 260,
        damage: 136,
        fireRate: 0.59,
        range: 262,
        splashRadius: 120,
        projectileSpeed: 470,
        burnDps: 24,
        burnDuration: 3.5,
        canHitFlying: true,
      },
    ],
  },
  hydra: {
    type: 'hydra',
    name: 'Hydra Tower',
    shortName: 'Hydra',
    description: 'Fire Tower spitting fireballs • Lv.4: AoE Fireblast or 3-Head Hydra',
    damageType: 'fire',
    accentColor: 0xf95738,
    canHitFlying: true,
    levels: [
      { cost: 110, damage: 24, fireRate: 0.92, range: 194, splashRadius: 36, projectileSpeed: 470, burnDps: 7, burnDuration: 2.5 },
      { cost: 140, damage: 42, fireRate: 1.02, range: 214, splashRadius: 44, projectileSpeed: 500, burnDps: 12, burnDuration: 2.8 },
      { cost: 185, damage: 66, fireRate: 1.12, range: 236, splashRadius: 52, projectileSpeed: 530, burnDps: 18, burnDuration: 3.0 },
    ],
  },
};

export const TOWER_ORDER: TowerType[] = ['archer', 'barracks', 'ice', 'mage', 'artillery', 'hydra'];

/**
 * Balanced Level-4 Archer branching specializations (230g each -> 550g total invested):
 * - Volley Marksman (multishot): 29 dmg x 1.52/s x up to 3 distinct targets = 44.1 single / 132.2 triple-target DPS
 * - Repeater Bastion (rapid):    26 dmg x 3.75/s single-target = 97.5 focused DPS (still countered by 68% armor)
 */
export const ARCHER_SPECIALIZATIONS: Record<ArcherSpecialization, TowerSpecializationDef<ArcherSpecialization>> = {
  multishot: {
    id: 'multishot',
    name: 'Volley Marksman',
    shortName: 'Volley ×3',
    description: 'Fires 3 arrows at up to 3 targets • Anti-swarm & Bat flocks',
    accentColor: 0x34d399,
    stats: {
      cost: 230,
      damage: 29,
      fireRate: 1.52,
      range: 262,
      projectileSpeed: 700,
      multiTargetCount: 3,
    },
  },
  rapid: {
    id: 'rapid',
    name: 'Repeater Bastion',
    shortName: 'Rapid Fire',
    description: 'Blistering 3.75× rapid-fire bolts • Melts Shamans & Dragons',
    accentColor: 0xf97316,
    stats: {
      cost: 230,
      damage: 26,
      fireRate: 3.75,
      range: 268,
      projectileSpeed: 760,
      multiTargetCount: 1,
    },
  },
};

export const ARCHER_SPEC_ORDER: ArcherSpecialization[] = ['multishot', 'rapid'];

/**
 * Level-4 Hydra Fire Tower branching specializations (250g each -> 685g total invested):
 * - Inferno Fireblast (fireblast): Massive AoE fireball + scorching inferno ground zone
 * - Tri-Head Hydra (tri_hydra): 3 independent fire-spitting Hydra turrets attacking enemies separately
 */
export const HYDRA_SPECIALIZATIONS: Record<HydraSpecialization, TowerSpecializationDef<HydraSpecialization>> = {
  fireblast: {
    id: 'fireblast',
    name: 'Inferno Fireblast',
    shortName: 'Fireblast',
    description: 'Massive AoE Fireblast fireball + scorching lava zone • Incinerates hordes',
    accentColor: 0xff5a1f,
    stats: {
      cost: 250,
      damage: 118,
      fireRate: 0.78,
      range: 258,
      splashRadius: 116,
      projectileSpeed: 485,
      burnDps: 30,
      burnDuration: 3.6,
    },
  },
  tri_hydra: {
    id: 'tri_hydra',
    name: 'Tri-Head Hydra',
    shortName: 'Tri-Hydra',
    description: '3 independent fire-spitting turrets that attack enemies separately!',
    accentColor: 0xffb703,
    stats: {
      cost: 250,
      damage: 46,
      fireRate: 1.05,
      range: 256,
      splashRadius: 34,
      projectileSpeed: 540,
      burnDps: 10,
      burnDuration: 2.5,
      independentHeads: 3,
    },
  },
};

export const HYDRA_SPEC_ORDER: HydraSpecialization[] = ['fireblast', 'tri_hydra'];

export const TOWER_SPECIALIZATIONS: Record<TowerSpecialization, TowerSpecializationDef> = {
  ...ARCHER_SPECIALIZATIONS,
  ...HYDRA_SPECIALIZATIONS,
};

export const ENEMY_DEFS: Record<EnemyType, EnemyDefinition> = {
  goblin: {
    type: 'goblin',
    name: 'Goblin',
    maxHp: 52,
    speed: 104,
    armor: 0,
    meleeDamage: 7,
    meleeRate: 1.0,
    bounty: 6,
    livesCost: 1,
    radius: 12,
  },
  spider: {
    type: 'spider',
    name: 'Venom Spider',
    maxHp: 74,
    speed: 116,
    armor: 0,
    magicResist: 0.2,
    meleeDamage: 12,
    meleeRate: 1.3,
    bounty: 8,
    livesCost: 1,
    radius: 13,
  },
  orc: {
    type: 'orc',
    name: 'Orc Warrior',
    maxHp: 162,
    speed: 65,
    armor: 0.15,
    meleeDamage: 16,
    meleeRate: 0.9,
    bounty: 9,
    livesCost: 1,
    radius: 15,
  },
  berserker: {
    type: 'berserker',
    name: 'Orc Berserker',
    maxHp: 230,
    speed: 74,
    armor: 0.12,
    enrageSpeedMult: 1.4,
    meleeDamage: 28,
    meleeRate: 1.15,
    bounty: 13,
    livesCost: 1,
    radius: 16,
  },
  bat: {
    type: 'bat',
    name: 'Goblin Bat Rider',
    maxHp: 82,
    speed: 90,
    armor: 0,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    rangedDamage: 14,
    rangedRange: 80,
    rangedCooldown: 2.1,
    bounty: 9,
    livesCost: 1,
    radius: 14,
  },
  gargoyle: {
    type: 'gargoyle',
    name: 'Dread Gargoyle',
    maxHp: 168,
    speed: 80,
    armor: 0.15,
    magicResist: 0.45,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    rangedDamage: 24,
    rangedRange: 96,
    rangedCooldown: 2.2,
    bounty: 15,
    livesCost: 2,
    radius: 16,
  },
  shaman: {
    type: 'shaman',
    name: 'Orc Shaman',
    maxHp: 145,
    speed: 58,
    armor: 0.1,
    healAmount: 24,
    healRadius: 105,
    healCooldown: 3.1,
    meleeDamage: 10,
    meleeRate: 0.85,
    rangedDamage: 14,
    rangedRange: 105,
    rangedCooldown: 2.6,
    bounty: 13,
    livesCost: 1,
    radius: 14,
  },
  necromancer: {
    type: 'necromancer',
    name: 'Shadow Necromancer',
    maxHp: 205,
    speed: 52,
    armor: 0.15,
    magicResist: 0.4,
    healAmount: 38,
    healRadius: 125,
    healCooldown: 2.8,
    meleeDamage: 16,
    meleeRate: 0.9,
    rangedDamage: 24,
    rangedRange: 112,
    rangedCooldown: 2.5,
    bounty: 21,
    livesCost: 2,
    radius: 15,
  },
  knight: {
    type: 'knight',
    name: 'Armored Knight',
    maxHp: 270,
    speed: 48,
    armor: 0.68,
    slowResist: 0.35,
    meleeDamage: 23,
    meleeRate: 0.85,
    bounty: 15,
    livesCost: 2,
    radius: 16,
  },
  minotaur: {
    type: 'minotaur',
    name: 'Minotaur Warlord',
    maxHp: 420,
    speed: 58,
    armor: 0.36,
    slowResist: 0.48,
    enrageSpeedMult: 1.35,
    meleeDamage: 46,
    meleeRate: 0.85,
    bounty: 29,
    livesCost: 3,
    radius: 19,
  },
  deathknight: {
    type: 'deathknight',
    name: 'Death Knight',
    maxHp: 460,
    speed: 45,
    armor: 0.72,
    magicResist: 0.25,
    slowResist: 0.55,
    meleeDamage: 40,
    meleeRate: 0.9,
    bounty: 24,
    livesCost: 3,
    radius: 18,
  },
  dragon: {
    type: 'dragon',
    name: 'Crimson Dragon',
    maxHp: 465,
    speed: 52,
    armor: 0.24,
    magicResist: 0.16,
    slowResist: 0.42,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    breathDamage: 40,
    breathRadius: 56,
    breathRange: 122,
    breathCooldown: 2.3,
    bounty: 54,
    livesCost: 4,
    radius: 22,
    regenPerSec: 7,
  },
  elderdragon: {
    type: 'elderdragon',
    name: 'Crimson Elder Dragon',
    maxHp: 7800,
    speed: 38,
    armor: 0.3,
    magicResist: 0.2,
    slowResist: 0.5,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    breathDamage: 72,
    breathRadius: 68,
    breathRange: 142,
    breathCooldown: 2.0,
    bounty: 280,
    livesCost: 20,
    radius: 27,
    isBoss: true,
    regenPerSec: 15,
  },
  troll: {
    type: 'troll',
    name: 'Forest Troll',
    maxHp: 7000,
    speed: 37,
    armor: 0.32,
    slowResist: 0.48,
    meleeDamage: 78,
    meleeRate: 0.65,
    bounty: 180,
    livesCost: 20,
    radius: 25,
    isBoss: true,
    regenPerSec: 20,
    slamSplashRadius: 62,
  },
  yeti: {
    type: 'yeti',
    name: 'Frost Yeti',
    maxHp: 7600,
    speed: 41,
    armor: 0.38,
    slowResist: 0.78,
    meleeDamage: 84,
    meleeRate: 0.72,
    bounty: 200,
    livesCost: 20,
    radius: 25,
    isBoss: true,
    regenPerSec: 18,
    slamSplashRadius: 66,
  },
  golem: {
    type: 'golem',
    name: 'Magma Golem',
    maxHp: 8400,
    speed: 34,
    armor: 0.56,
    magicResist: 0.25,
    slowResist: 0.52,
    meleeDamage: 96,
    meleeRate: 0.58,
    bounty: 220,
    livesCost: 20,
    radius: 26,
    isBoss: true,
    regenPerSec: 22,
    slamSplashRadius: 74,
  },
  voiddragon: {
    type: 'voiddragon',
    name: 'Abyssal Void Dragon',
    maxHp: 9400,
    speed: 36,
    armor: 0.34,
    magicResist: 0.22,
    slowResist: 0.52,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    breathDamage: 86,
    breathRadius: 74,
    breathRange: 148,
    breathCooldown: 1.9,
    bounty: 360,
    livesCost: 20,
    radius: 28,
    isBoss: true,
    regenPerSec: 16,
  },
};

export const WAVES: WaveDefinition[] = [
  {
    index: 1,
    title: 'Goblin Rush',
    preview: '10× Goblin (Fast)',
    groups: [{ type: 'goblin', count: 10, spacing: 0.75 }],
    clearBonus: 24,
  },
  {
    index: 2,
    title: 'Venom & Shamans',
    preview: '6× Venom Spider (Fast!), 6× Goblin, 5× Orc, 2× Shaman',
    groups: [
      { type: 'spider', count: 6, spacing: 0.55 },
      { type: 'goblin', count: 6, spacing: 0.55, delayBefore: 0.6 },
      { type: 'orc', count: 5, spacing: 1.15, delayBefore: 0.8 },
      { type: 'shaman', count: 2, spacing: 1.6, delayBefore: 0.4 },
    ],
    clearBonus: 28,
  },
  {
    index: 3,
    title: 'Sky Raiders',
    preview: '6× Bat Rider (FLYING!), 12× Goblin, 5× Orc',
    groups: [
      { type: 'bat', count: 6, spacing: 1.05 },
      { type: 'goblin', count: 12, spacing: 0.42, delayBefore: 1.0 },
      { type: 'orc', count: 5, spacing: 0.9, delayBefore: 0.8 },
    ],
    clearBonus: 34,
  },
  {
    index: 4,
    title: 'Blood & Iron',
    preview: '6× Armored Knight, 4× Orc Berserker (Enrages!), 3× Shaman',
    groups: [
      { type: 'knight', count: 6, spacing: 1.25 },
      { type: 'berserker', count: 4, spacing: 0.95, delayBefore: 0.7 },
      { type: 'shaman', count: 3, spacing: 1.35, delayBefore: 0.5 },
      { type: 'goblin', count: 10, spacing: 0.42, delayBefore: 0.8 },
    ],
    clearBonus: 42,
  },
  {
    index: 5,
    title: 'Dread Wings & Berserkers',
    preview: '6× Dread Gargoyle (Magic Resist!), 8× Bat, 8× Berserker, 4× Shaman',
    groups: [
      { type: 'berserker', count: 8, spacing: 0.75 },
      { type: 'gargoyle', count: 6, spacing: 0.95, delayBefore: 0.8 },
      { type: 'bat', count: 8, spacing: 0.65, delayBefore: 0.6 },
      { type: 'shaman', count: 4, spacing: 1.15, delayBefore: 0.4 },
      { type: 'knight', count: 6, spacing: 1.05, delayBefore: 0.7 },
    ],
    clearBonus: 50,
  },
  {
    index: 6,
    title: 'March of the Death Knights',
    preview: '3× Minotaur Warlord, 4× Death Knight, 3× Necromancer, 8× Gargoyle',
    groups: [
      { type: 'deathknight', count: 4, spacing: 1.55 },
      { type: 'minotaur', count: 3, spacing: 1.5, delayBefore: 0.6 },
      { type: 'necromancer', count: 3, spacing: 1.3, delayBefore: 0.4 },
      { type: 'gargoyle', count: 8, spacing: 0.78, delayBefore: 0.7 },
      { type: 'berserker', count: 8, spacing: 0.58, delayBefore: 0.6 },
    ],
    clearBonus: 58,
  },
  {
    index: 7,
    title: 'Nightmare Tide',
    preview: '7× Death Knight, 12× Gargoyle, 12× Berserker, 10× Knight, 6× Shaman',
    groups: [
      { type: 'berserker', count: 12, spacing: 0.48 },
      { type: 'gargoyle', count: 12, spacing: 0.62, delayBefore: 0.7 },
      { type: 'deathknight', count: 7, spacing: 1.2, delayBefore: 0.7 },
      { type: 'knight', count: 10, spacing: 0.82, delayBefore: 0.7 },
      { type: 'shaman', count: 6, spacing: 0.95, delayBefore: 0.4 },
    ],
    clearBonus: 72,
  },
  {
    index: 8,
    title: 'Wrath of the Forest Troll',
    preview: 'BOSS: Forest Troll + 8× Death Knight, 12× Gargoyle, 12× Berserker, 6× Shaman',
    groups: [
      { type: 'berserker', count: 12, spacing: 0.5 },
      { type: 'troll', count: 1, spacing: 2.0, delayBefore: 1.1 },
      { type: 'deathknight', count: 8, spacing: 1.15, delayBefore: 0.6 },
      { type: 'shaman', count: 6, spacing: 1.0, delayBefore: 0.5 },
      { type: 'gargoyle', count: 12, spacing: 0.6, delayBefore: 0.8 },
      { type: 'knight', count: 10, spacing: 0.82, delayBefore: 0.8 },
    ],
    clearBonus: 120,
  },
];

export const WAVES_BY_MAP: Record<MapId, WaveDefinition[]> = {
  highlands: WAVES,
  frostpeak: [
    {
      index: 1,
      title: 'Frostbit Scouts',
      preview: '9× Goblin, 2× Orc Warrior',
      groups: [
        { type: 'goblin', count: 9, spacing: 0.68 },
        { type: 'orc', count: 2, spacing: 1.2, delayBefore: 0.8 },
      ],
      clearBonus: 24,
    },
    {
      index: 2,
      title: 'Glacier Flankers',
      preview: '4× Bat Rider (FLYING!), 7× Goblin, 4× Orc, 2× Shaman',
      groups: [
        { type: 'bat', count: 4, spacing: 1.1 },
        { type: 'goblin', count: 7, spacing: 0.55, delayBefore: 0.8 },
        { type: 'orc', count: 4, spacing: 1.0, delayBefore: 0.6 },
        { type: 'shaman', count: 2, spacing: 1.5, delayBefore: 0.4 },
      ],
      clearBonus: 30,
    },
    {
      index: 3,
      title: 'Blizzard Wings',
      preview: '7× Bat Rider (FLYING!), 10× Goblin, 5× Orc',
      groups: [
        { type: 'bat', count: 7, spacing: 0.92 },
        { type: 'goblin', count: 10, spacing: 0.4, delayBefore: 0.9 },
        { type: 'orc', count: 5, spacing: 0.9, delayBefore: 0.7 },
      ],
      clearBonus: 36,
    },
    {
      index: 4,
      title: 'Frostguard Vanguard',
      preview: '6× Armored Knight, 4× Orc Berserker, 3× Shaman',
      groups: [
        { type: 'knight', count: 6, spacing: 1.2 },
        { type: 'berserker', count: 4, spacing: 0.9, delayBefore: 0.6 },
        { type: 'shaman', count: 3, spacing: 1.3, delayBefore: 0.5 },
        { type: 'goblin', count: 9, spacing: 0.42, delayBefore: 0.8 },
      ],
      clearBonus: 44,
    },
    {
      index: 5,
      title: 'Avalanche Swarm',
      preview: '7× Dread Gargoyle (Magic Resist!), 8× Bat, 8× Berserker, 5× Knight',
      groups: [
        { type: 'gargoyle', count: 7, spacing: 0.85 },
        { type: 'bat', count: 8, spacing: 0.62, delayBefore: 0.6 },
        { type: 'berserker', count: 8, spacing: 0.72, delayBefore: 0.7 },
        { type: 'shaman', count: 4, spacing: 1.1, delayBefore: 0.4 },
        { type: 'knight', count: 5, spacing: 1.05, delayBefore: 0.7 },
      ],
      clearBonus: 52,
    },
    {
      index: 6,
      title: 'Frozen Dread Column',
      preview: '5× Death Knight, 9× Knight, 8× Gargoyle, 10× Berserker, 5× Shaman',
      groups: [
        { type: 'deathknight', count: 5, spacing: 1.45 },
        { type: 'knight', count: 9, spacing: 0.88, delayBefore: 0.5 },
        { type: 'shaman', count: 5, spacing: 1.05, delayBefore: 0.4 },
        { type: 'gargoyle', count: 8, spacing: 0.72, delayBefore: 0.6 },
        { type: 'berserker', count: 10, spacing: 0.55, delayBefore: 0.6 },
      ],
      clearBonus: 62,
    },
    {
      index: 7,
      title: 'Whiteout Nightmare',
      preview: '7× Death Knight, 13× Gargoyle, 12× Berserker, 10× Knight, 6× Shaman',
      groups: [
        { type: 'gargoyle', count: 13, spacing: 0.58 },
        { type: 'berserker', count: 12, spacing: 0.48, delayBefore: 0.6 },
        { type: 'deathknight', count: 7, spacing: 1.15, delayBefore: 0.6 },
        { type: 'knight', count: 10, spacing: 0.8, delayBefore: 0.6 },
        { type: 'shaman', count: 6, spacing: 0.92, delayBefore: 0.4 },
      ],
      clearBonus: 74,
    },
    {
      index: 8,
      title: 'Fury of the Frost Yeti',
      preview: 'BOSS: Frost Yeti (78% Slow Resist!) + 8× Death Knight, 13× Gargoyle, 12× Berserker',
      groups: [
        { type: 'berserker', count: 12, spacing: 0.5 },
        { type: 'yeti', count: 1, spacing: 2.0, delayBefore: 1.1 },
        { type: 'deathknight', count: 8, spacing: 1.1, delayBefore: 0.6 },
        { type: 'shaman', count: 6, spacing: 1.0, delayBefore: 0.5 },
        { type: 'gargoyle', count: 13, spacing: 0.58, delayBefore: 0.8 },
        { type: 'knight', count: 10, spacing: 0.8, delayBefore: 0.8 },
      ],
      clearBonus: 130,
    },
  ],
  caldera: [
    {
      index: 1,
      title: 'Twin-Cave Ambush',
      preview: '12× Goblin (Both Lanes!)',
      groups: [
        { type: 'goblin', count: 6, spacing: 0.7, laneIndex: 0 },
        { type: 'goblin', count: 6, spacing: 0.7, laneIndex: 1, delayBefore: 0.5 },
      ],
      clearBonus: 26,
    },
    {
      index: 2,
      title: 'Cinder Warband',
      preview: '10× Goblin (Lane 1), 6× Orc + 2× Shaman (Lane 2)',
      groups: [
        { type: 'goblin', count: 10, spacing: 0.52, laneIndex: 0 },
        { type: 'orc', count: 6, spacing: 1.0, laneIndex: 1, delayBefore: 0.8 },
        { type: 'shaman', count: 2, spacing: 1.5, laneIndex: 1, delayBefore: 0.4 },
      ],
      clearBonus: 32,
    },
    {
      index: 3,
      title: 'Ashen Sky & Ash',
      preview: '6× Bat Rider (Split Lanes), 12× Goblin, 5× Orc',
      groups: [
        { type: 'bat', count: 6, spacing: 1.0 },
        { type: 'goblin', count: 12, spacing: 0.4, laneIndex: 0, delayBefore: 0.9 },
        { type: 'orc', count: 5, spacing: 0.9, laneIndex: 1, delayBefore: 0.6 },
      ],
      clearBonus: 38,
    },
    {
      index: 4,
      title: 'Obsidian Pincer',
      preview: '7× Armored Knight (Lane 1), 5× Berserker + 3× Shaman (Lane 2)',
      groups: [
        { type: 'knight', count: 7, spacing: 1.15, laneIndex: 0 },
        { type: 'shaman', count: 3, spacing: 1.25, laneIndex: 0, delayBefore: 0.5 },
        { type: 'berserker', count: 5, spacing: 0.85, laneIndex: 1, delayBefore: 0.7 },
        { type: 'goblin', count: 10, spacing: 0.38, laneIndex: 1, delayBefore: 0.5 },
      ],
      clearBonus: 46,
    },
    {
      index: 5,
      title: 'Brimstone Stampede',
      preview: '8× Dread Gargoyle, 10× Berserker, 5× Shaman, 7× Knight (Both Lanes)',
      groups: [
        { type: 'berserker', count: 10, spacing: 0.68 },
        { type: 'gargoyle', count: 8, spacing: 0.8, delayBefore: 0.7 },
        { type: 'knight', count: 7, spacing: 1.05, delayBefore: 0.7 },
        { type: 'shaman', count: 5, spacing: 1.05, delayBefore: 0.4 },
      ],
      clearBonus: 56,
    },
    {
      index: 6,
      title: 'Molten Dread Siege',
      preview: '5× Death Knight, 10× Knight, 9× Gargoyle, 12× Berserker, 6× Shaman',
      groups: [
        { type: 'deathknight', count: 5, spacing: 1.4 },
        { type: 'knight', count: 10, spacing: 0.85, delayBefore: 0.5 },
        { type: 'shaman', count: 6, spacing: 1.0, delayBefore: 0.4 },
        { type: 'gargoyle', count: 9, spacing: 0.7, delayBefore: 0.6 },
        { type: 'berserker', count: 12, spacing: 0.52, delayBefore: 0.5 },
      ],
      clearBonus: 66,
    },
    {
      index: 7,
      title: 'Caldera Hellstorm — DRAGONS!',
      preview: '2× CRIMSON DRAGON (Flying!), 6× Minotaur, 6× Death Knight, 4× Necromancer',
      groups: [
        { type: 'berserker', count: 10, spacing: 0.48 },
        { type: 'dragon', count: 2, spacing: 2.6, delayBefore: 0.8 },
        { type: 'minotaur', count: 6, spacing: 1.2, delayBefore: 0.6 },
        { type: 'deathknight', count: 6, spacing: 1.15, delayBefore: 0.6 },
        { type: 'necromancer', count: 4, spacing: 1.2, delayBefore: 0.4 },
        { type: 'gargoyle', count: 10, spacing: 0.6, delayBefore: 0.6 },
      ],
      clearBonus: 82,
    },
    {
      index: 8,
      title: 'Awakening of the Magma Golem & Dragons',
      preview: 'BOSS: Magma Golem + 3× CRIMSON DRAGON (Flying!), 6× Death Knight, 5× Minotaur',
      groups: [
        { type: 'spider', count: 14, spacing: 0.32 },
        { type: 'golem', count: 1, spacing: 2.0, laneIndex: 0, delayBefore: 1.0 },
        { type: 'dragon', count: 3, spacing: 2.4, delayBefore: 0.8 },
        { type: 'deathknight', count: 6, spacing: 1.1, laneIndex: 0, delayBefore: 0.5 },
        { type: 'minotaur', count: 5, spacing: 1.2, laneIndex: 1, delayBefore: 0.5 },
        { type: 'necromancer', count: 5, spacing: 1.15, delayBefore: 0.4 },
        { type: 'gargoyle', count: 10, spacing: 0.6, laneIndex: 1, delayBefore: 0.6 },
      ],
      clearBonus: 160,
    },
  ],
  shadowmire: [
    {
      index: 1,
      title: 'Arachnid Brood',
      preview: '10× Venom Spider (Fast!), 6× Goblin (2 Caves)',
      groups: [
        { type: 'spider', count: 10, spacing: 0.62 },
        { type: 'goblin', count: 6, spacing: 0.66, delayBefore: 0.8 },
      ],
      clearBonus: 36,
    },
    {
      index: 2,
      title: 'Bog Stalkers',
      preview: '10× Venom Spider, 6× Orc, 2× Shadow Necromancer (Healer!)',
      groups: [
        { type: 'spider', count: 10, spacing: 0.52 },
        { type: 'orc', count: 6, spacing: 0.95, delayBefore: 0.7 },
        { type: 'necromancer', count: 2, spacing: 1.6, delayBefore: 0.5 },
      ],
      clearBonus: 44,
    },
    {
      index: 3,
      title: 'Crypt Wings',
      preview: '7× Bat Rider, 3× Dread Gargoyle (Magic Resist!), 10× Spider',
      groups: [
        { type: 'bat', count: 7, spacing: 0.9 },
        { type: 'gargoyle', count: 3, spacing: 1.25, delayBefore: 0.8 },
        { type: 'spider', count: 10, spacing: 0.45, delayBefore: 0.8 },
      ],
      clearBonus: 54,
    },
    {
      index: 4,
      title: 'Horned Stampede',
      preview: '3× Minotaur Warlord (Enrages!), 7× Berserker, 3× Necromancer',
      groups: [
        { type: 'minotaur', count: 3, spacing: 1.65 },
        { type: 'berserker', count: 7, spacing: 0.82, delayBefore: 0.8 },
        { type: 'necromancer', count: 3, spacing: 1.35, delayBefore: 0.5 },
      ],
      clearBonus: 66,
    },
    {
      index: 5,
      title: 'Cursed Phalanx',
      preview: '3× Death Knight, 6× Dread Gargoyle, 12× Venom Spider, 2× Necromancer',
      groups: [
        { type: 'deathknight', count: 3, spacing: 1.7 },
        { type: 'necromancer', count: 2, spacing: 1.5, delayBefore: 0.6 },
        { type: 'gargoyle', count: 6, spacing: 0.9, delayBefore: 0.7 },
        { type: 'spider', count: 12, spacing: 0.36, delayBefore: 0.6 },
      ],
      clearBonus: 115,
    },
    {
      index: 6,
      title: 'Minotaur Legion',
      preview: '4× Minotaur Warlord, 8× Berserker, 8× Gargoyle, 3× Necromancer',
      groups: [
        { type: 'minotaur', count: 4, spacing: 1.35 },
        { type: 'berserker', count: 8, spacing: 0.65, delayBefore: 0.7 },
        { type: 'necromancer', count: 3, spacing: 1.25, delayBefore: 0.4 },
        { type: 'gargoyle', count: 8, spacing: 0.72, delayBefore: 0.6 },
      ],
      clearBonus: 130,
    },
    {
      index: 7,
      title: 'Wyrmflight Over Shadowmire',
      preview: '3× CRIMSON DRAGON (Flying!), 6× Death Knight, 6× Minotaur, 4× Necromancer',
      groups: [
        { type: 'dragon', count: 3, spacing: 2.5 },
        { type: 'deathknight', count: 6, spacing: 1.15, delayBefore: 0.8 },
        { type: 'minotaur', count: 6, spacing: 1.15, delayBefore: 0.6 },
        { type: 'necromancer', count: 4, spacing: 1.1, delayBefore: 0.5 },
      ],
      clearBonus: 145,
    },
    {
      index: 8,
      title: 'Dread Convergence',
      preview: '4× Crimson Dragon, 8× Minotaur, 8× Death Knight, 16× Venom Spider',
      groups: [
        { type: 'spider', count: 16, spacing: 0.28 },
        { type: 'dragon', count: 4, spacing: 2.1, delayBefore: 0.7 },
        { type: 'minotaur', count: 8, spacing: 1.0, delayBefore: 0.6 },
        { type: 'deathknight', count: 8, spacing: 1.05, delayBefore: 0.6 },
        { type: 'necromancer', count: 5, spacing: 1.05, delayBefore: 0.4 },
      ],
      clearBonus: 160,
    },
    {
      index: 9,
      title: 'Shadowmire Cataclysm',
      preview: '5× Crimson Dragon, 8× Death Knight, 8× Minotaur, 12× Gargoyle, 5× Necromancer',
      groups: [
        { type: 'gargoyle', count: 12, spacing: 0.58 },
        { type: 'dragon', count: 5, spacing: 1.9, delayBefore: 0.7 },
        { type: 'deathknight', count: 8, spacing: 1.0, delayBefore: 0.6 },
        { type: 'minotaur', count: 8, spacing: 1.0, delayBefore: 0.6 },
        { type: 'necromancer', count: 5, spacing: 1.0, delayBefore: 0.4 },
      ],
      clearBonus: 145,
    },
    {
      index: 10,
      title: 'Reign of the Crimson Elder Dragon',
      preview: 'BOSS: Crimson Elder Dragon (Flying!) + 4× Crimson Dragon, 7× Death Knight, 7× Minotaur',
      groups: [
        { type: 'spider', count: 16, spacing: 0.26 },
        { type: 'elderdragon', count: 1, spacing: 2.0, laneIndex: 0, delayBefore: 1.0 },
        { type: 'dragon', count: 4, spacing: 2.1, delayBefore: 0.8 },
        { type: 'deathknight', count: 7, spacing: 1.05, delayBefore: 0.6 },
        { type: 'minotaur', count: 7, spacing: 1.05, delayBefore: 0.6 },
        { type: 'necromancer', count: 5, spacing: 1.0, delayBefore: 0.4 },
      ],
      clearBonus: 200,
    },
  ],
  citadel: [
    {
      index: 1,
      title: 'Three-Gate Breach',
      preview: '12× Venom Spider + 6× Goblin across ALL 3 CAVES!',
      groups: [
        { type: 'spider', count: 12, spacing: 0.58 },
        { type: 'goblin', count: 6, spacing: 0.75, delayBefore: 0.8 },
      ],
      clearBonus: 44,
    },
    {
      index: 2,
      title: 'Abyssal Vanguard',
      preview: '6× Orc, 12× Venom Spider, 2× Shadow Necromancer (3 Lanes)',
      groups: [
        { type: 'orc', count: 6, spacing: 0.95 },
        { type: 'spider', count: 12, spacing: 0.48, delayBefore: 0.7 },
        { type: 'necromancer', count: 2, spacing: 1.5, delayBefore: 0.5 },
      ],
      clearBonus: 54,
    },
    {
      index: 3,
      title: 'Dark Sky Legion',
      preview: '6× Dread Gargoyle (Magic Resist!), 7× Bat Rider, 3× Minotaur',
      groups: [
        { type: 'bat', count: 7, spacing: 0.78 },
        { type: 'gargoyle', count: 6, spacing: 0.95, delayBefore: 0.7 },
        { type: 'minotaur', count: 3, spacing: 1.55, delayBefore: 0.8 },
      ],
      clearBonus: 66,
    },
    {
      index: 4,
      title: 'Obsidian Juggernauts',
      preview: '3× Death Knight, 4× Minotaur Warlord, 2× Necromancer (3 Lanes)',
      groups: [
        { type: 'deathknight', count: 3, spacing: 1.55 },
        { type: 'minotaur', count: 4, spacing: 1.45, delayBefore: 0.8 },
        { type: 'necromancer', count: 2, spacing: 1.4, delayBefore: 0.5 },
      ],
      clearBonus: 88,
    },
    {
      index: 5,
      title: 'Obsidian Rampage',
      preview: '10× Berserker, 8× Gargoyle, 4× Minotaur, 3× Necromancer (3 Lanes)',
      groups: [
        { type: 'berserker', count: 10, spacing: 0.64 },
        { type: 'gargoyle', count: 8, spacing: 0.74, delayBefore: 0.6 },
        { type: 'minotaur', count: 4, spacing: 1.35, delayBefore: 0.7 },
        { type: 'necromancer', count: 3, spacing: 1.2, delayBefore: 0.5 },
      ],
      clearBonus: 102,
    },
    {
      index: 6,
      title: 'First Dragon Flight — Triple Siege',
      preview: '2× CRIMSON DRAGON (Flying!), 6× Minotaur, 6× Death Knight, 9× Gargoyle',
      groups: [
        { type: 'dragon', count: 2, spacing: 2.6 },
        { type: 'minotaur', count: 6, spacing: 1.15, laneIndex: 0, delayBefore: 0.6 },
        { type: 'deathknight', count: 6, spacing: 1.15, laneIndex: 1, delayBefore: 0.6 },
        { type: 'gargoyle', count: 9, spacing: 0.65, laneIndex: 2, delayBefore: 0.6 },
        { type: 'necromancer', count: 4, spacing: 1.1, delayBefore: 0.5 },
      ],
      clearBonus: 118,
    },
    {
      index: 7,
      title: 'Dragonstorm Siege',
      preview: '4× Crimson Dragon, 8× Death Knight, 8× Minotaur, 16× Venom Spider',
      groups: [
        { type: 'spider', count: 16, spacing: 0.28 },
        { type: 'dragon', count: 4, spacing: 2.0, delayBefore: 0.7 },
        { type: 'deathknight', count: 8, spacing: 0.98, delayBefore: 0.5 },
        { type: 'minotaur', count: 8, spacing: 0.96, delayBefore: 0.5 },
        { type: 'necromancer', count: 5, spacing: 0.95, delayBefore: 0.4 },
      ],
      clearBonus: 125,
    },
    {
      index: 8,
      title: 'Citadel Apocalypse',
      preview: '5× Crimson Dragon, 8× Death Knight, 8× Minotaur, 12× Gargoyle, 5× Necromancer',
      groups: [
        { type: 'dragon', count: 5, spacing: 1.85 },
        { type: 'gargoyle', count: 12, spacing: 0.58, delayBefore: 0.6 },
        { type: 'deathknight', count: 8, spacing: 0.96, delayBefore: 0.5 },
        { type: 'minotaur', count: 8, spacing: 0.96, delayBefore: 0.5 },
        { type: 'necromancer', count: 5, spacing: 0.95, delayBefore: 0.4 },
      ],
      clearBonus: 145,
    },
    {
      index: 9,
      title: 'Heralds of the Void',
      preview: '6× Crimson Dragon, 9× Death Knight, 9× Minotaur, 14× Berserker, 6× Necromancer',
      groups: [
        { type: 'berserker', count: 14, spacing: 0.42 },
        { type: 'dragon', count: 6, spacing: 1.7, delayBefore: 0.6 },
        { type: 'deathknight', count: 9, spacing: 0.92, delayBefore: 0.5 },
        { type: 'minotaur', count: 9, spacing: 0.92, delayBefore: 0.5 },
        { type: 'necromancer', count: 6, spacing: 0.92, delayBefore: 0.4 },
      ],
      clearBonus: 170,
    },
    {
      index: 10,
      title: 'Descent of the Abyssal Void Dragon',
      preview: 'APEX BOSS: Abyssal Void Dragon (Flying!) + 5× Crimson Dragon, 8× Death Knight, 8× Minotaur',
      groups: [
        { type: 'spider', count: 18, spacing: 0.25 },
        { type: 'voiddragon', count: 1, spacing: 2.0, laneIndex: 1, delayBefore: 1.0 },
        { type: 'dragon', count: 5, spacing: 1.95, delayBefore: 0.8 },
        { type: 'deathknight', count: 8, spacing: 0.98, delayBefore: 0.5 },
        { type: 'minotaur', count: 8, spacing: 0.98, delayBefore: 0.5 },
        { type: 'necromancer', count: 6, spacing: 0.95, delayBefore: 0.4 },
      ],
      clearBonus: 260,
    },
  ],
};

const HORDE_COUNT_MULT = 1.45;
const HORDE_SPACING_MULT = 0.72;

function expandWaveForWideLanes(wave: WaveDefinition): WaveDefinition {
  const expandedGroups = wave.groups.map((g) => {
    const def = ENEMY_DEFS[g.type];
    if (def.isBoss) return { ...g };
    return {
      ...g,
      count: Math.max(g.count + 1, Math.round(g.count * HORDE_COUNT_MULT)),
      spacing: Math.max(0.18, Number((g.spacing * HORDE_SPACING_MULT).toFixed(2))),
    };
  });

  // Rebuild accurate mob count summary for skull tooltip while keeping boss callouts crisp
  const counts = new Map<EnemyType, number>();
  for (const g of expandedGroups) {
    counts.set(g.type, (counts.get(g.type) ?? 0) + g.count);
  }
  const parts: string[] = [];
  for (const [type, cnt] of counts.entries()) {
    const def = ENEMY_DEFS[type];
    if (def.isBoss) {
      parts.unshift(`BOSS: ${def.name}${def.flying ? ' (Flying!)' : ''}`);
    } else {
      parts.push(`${cnt}× ${def.name}${def.flying ? ' (Air)' : ''}`);
    }
  }

  return {
    ...wave,
    groups: expandedGroups,
    preview: parts.slice(0, 5).join(', '),
  };
}

const EXPANDED_WAVES_CACHE = new Map<MapId, WaveDefinition[]>();

export function getMapWaves(mapId: MapId): WaveDefinition[] {
  let cached = EXPANDED_WAVES_CACHE.get(mapId);
  if (!cached) {
    const base = WAVES_BY_MAP[mapId] ?? WAVES;
    cached = base.map(expandWaveForWideLanes);
    EXPANDED_WAVES_CACHE.set(mapId, cached);
  }
  return cached;
}
