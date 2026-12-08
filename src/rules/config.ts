import type {
  ArcherSpecialization,
  DifficultyConfig,
  DifficultyId,
  EnemyDefinition,
  EnemyType,
  HeroId,
  HeroRosterDefinition,
  HeroWeaponSpec,
  HydraSpecialization,
  MapId,
  TowerDefinition,
  TowerSpecialization,
  TowerSpecializationDef,
  TowerType,
  WaveDefinition,
} from './types.ts';

export const GAME_VERSION = '2.2.0';
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const SELL_REFUND_RATE = 0.7;
export const NEXT_WAVE_COUNTDOWN_SECONDS = 15;
export const ROAD_WIDTH = 62;
export const STAT_SCALE = 100;
export const CRIT_CHANCE = 0.1;
export const CRIT_DAMAGE_MULT = 2.0;
export const DAMAGE_VARIANCE_SPREAD = 0.08; // ±8% natural damage variance for lively big numbers

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  tags: ('BALANCE' | 'HEROES' | 'MONSTERS' | 'MODE' | 'UI' | 'VFX' | 'MAPS')[];
  changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.2.0',
    date: '2026-12-08',
    title: 'Grand-Scale Complex Maps: Sunscorch Labyrinth & Stormspire Sanctum',
    tags: ['MAPS', 'BALANCE', 'UI'],
    changes: [
      'Added Grand-Scale zoomed-out battlefield camera support so expansive maps render units, towers, and roads smaller to fit dramatically longer, multi-switchback labyrinths while keeping HUD controls crisp.',
      'Added Stage 6 — Sunscorch Labyrinth (Desert Canyon biome): 3-cave dual-crossroads braided desert maze with 24 build plots, ~2× longer winding routes, tougher enemies, and 10 custom waves culminating in a Magma Golem & Elder Dragon assault.',
      'Added Stage 7 — Stormspire Sanctum (Storm Highlands biome): massive 4-cave triple-nexus spiral fortress with 28 build plots, sprawling long lanes, fortified high-HP armies, and 10 siege waves culminating in an Abyssal Void Dragon + Elder Dragon cataclysm.',
      'Calibrated wave HP scaling, Obsidian Citadel economy, and Sunscorch/Stormspire wave pacing against an automated empirical balance benchmark (npm run benchmark) so every map is fair and beatable with upgraded mixed defenses without allowing mono-tower spam.',
      'Added random battlefield Lootboxes across every map that unlock bonus gold, +20% attack speed, or +22% damage buffs — with an adaptive drop-rate director that spawns crates up to 3× faster when a player is struggling.',
      'Performance optimizations: O(1) per-tick entity indexing & zero-alloc single-target selection in simulation, sprite pooling for enemies/soldiers/meteors/corpses/blasts, rotating VFX pool cursors, and dirty-checked Canvas2D HUD text updates.',
      'Rebalanced tower identities: Mage & Archers excel at high single-target DPS, Artillery has the longest range and fires slow heavy blasts (upgrading to 3-shot bouncing stun salvos at Lv.4+), Ice fires Frost Bolts from Lv.1 (bouncing up to 5 slowed enemies at Lv.4+) alongside Frost Nova, Hydra specializes in AoE fire burn, and Barracks deploys twice as many soldiers per level with doubled rally range and lower per-soldier damage.',
      'Added a dedicated Hero Selection screen before battle and refined onboarding text across the title screen and HUD.',
      'Upgraded Kage (Base, Dual Katana, Claw) and Sir Gerald (Greatsword) hero artwork to match the Kingdom Rush painted style, scaled heroes slightly smaller, lifted hero health bars cleanly above the head, and added an animated golden overhead pointer.',
      'Updated the Campaign & Stage Select modals across the Title screen and in-game HUD to showcase all 7 stages with GRAND map badges.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-08',
    title: 'Realistic Elemental VFX Overhaul (Fire, Ice & Lightning)',
    tags: ['VFX', 'UI'],
    changes: [
      'Added a pooled WebGL Additive Glow & Volumetric Vapor layer with procedural soft-alpha flame, smoke, frost-flake, and plasma-flare textures.',
      'Overhauled Fire VFX: multi-stage blackbody flame color-temperature ramps (white-hot core to orange-crimson to dark ember), billowing dark smoke plumes, cracked-lava molten burn zones, fluid teardrop fireball comets, and burning enemy flames.',
      'Overhauled Ice VFX: spreading dendritic ground frost rime patches that melt inward, heavy sinking cold frost mist, refractive specular sheen sweeps on frozen crystal spires, icicle snowflake trails, and tumbling faceted ice-shatter debris with crisp shatter SFX when frozen foes thaw or die.',
      'Overhauled Lightning VFX: recursive fractal midpoint-displacement arcs with live sub-frame crackling re-jitter, secondary forked leader tendrils, additive plasma corona flares, ionized ground scorches, gathering Sky Tempest thundercloud vortices, and live static arcs hugging electrocuted enemies.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-08',
    title: 'Shadow Shinobi, Warrior Rework & Endless Rampage',
    tags: ['BALANCE', 'HEROES', 'MONSTERS', 'MODE', 'UI'],
    changes: [
      'Nerfed Hydra Fire Tower damage, burn scaling, and Inferno Nova radius, and added Fire Resistance to volcanic and dragon enemies.',
      'Removed Aldric (Arcane Archmage) and added Kage (Shadow Shinobi Ninja) with 2× Warrior movement and attack speed.',
      'Added Ninja Lv.3 paths: Dual Katana (6-hit Savage Blow & 6s Shadow Explosion AoE) and Claw (Throwing Knives upgrading into MapleStory-style Blue Throwing Stars & 6s Giant Piercing Spear line attack).',
      'Added Ninja Lv.6–10 Shadow Partner passive, mirroring attacks and skills at scaling power up to near-hero damage at Lv.10.',
      'Reworked Sir Gerald (Warrior): replaced Dual Swords with Giant Two-Handed Sword (heavy single-target hits + brief stun, strike charge-up into 5s Giant Sword Storm tornado), and tuned Polearm Halberd (slower heavier sweeps + 5s Earthshatter linear slam).',
      'Added Warrior Lv.5+ Map-Wide Rally: boosts Barracks, Artillery, and Archers across the entire map with a red aura beneath rallied towers (scales up to Lv.10; 15s duration, 10s recast).',
      'Rebalanced Hero DPS so all 3 Heroes deal similar DPS and exceed two max-level towers combined, while ranged enemies now threaten Heroes to make the 15s respawn a true risk.',
      'Expanded every campaign map to 10 tougher waves and introduced 4 new counter monsters: Cinder Drake (Fire Resist), Runic Spellbreaker (Magic & Stun Resist), Goblin Shadow Archer (targets Heroes & infantry), and Bone Juggernaut (splits on death).',
      'Added Endless Rampage Mode after clearing Wave 10, spawning continuous escalating waves of mixed monsters and bosses.',
      'Added distinct monster stunned animations (electric tremor, hunched tilt, and orbiting stun stars) and launched this standalone Tower & Hero Wiki with Changelog.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-07',
    title: 'Castle Rush Initial Release',
    tags: ['HEROES', 'MONSTERS', 'UI'],
    changes: [
      'Launched 5 campaign stages (Emerald Highlands, Frostpeak Pass, Ashen Caldera, Shadowmire Crypt, Obsidian Citadel) with 3 difficulties.',
      'Introduced 6 tower archetypes with Lv.4 specializations, Lv.5/6 apex upgrades, and active spells.',
      'Added Reinforcements & Meteor Strike global spells, MapleStory-style crit numbers, Web Audio SFX, and local high-score persistence.',
    ],
  },
];

/**
 * Wave HP scaling curve (10 waves on every map):
 * - Fair onboarding on Wave 1, steeply escalating into hard late-game sieges across Waves 4–10
 */
export const WAVE_HP_MULTIPLIERS = [0.86, 1.0, 1.18, 1.4, 1.68, 2.02, 2.46, 3.0, 3.55, 4.15] as const;

export function getWaveHpMultiplier(waveNumber: number): number {
  if (waveNumber <= 0) return 1.0;
  if (waveNumber <= WAVE_HP_MULTIPLIERS.length) {
    return WAVE_HP_MULTIPLIERS[waveNumber - 1];
  }
  const extra = waveNumber - WAVE_HP_MULTIPLIERS.length;
  return WAVE_HP_MULTIPLIERS[WAVE_HP_MULTIPLIERS.length - 1] * Math.pow(1.16, extra);
}

export const REINFORCEMENTS_COOLDOWN = 15;
export const REINFORCEMENTS_DURATION = 12;
export const METEOR_COOLDOWN = 40;
export const METEOR_DAMAGE = 21000;
export const METEOR_RADIUS = 102;
export const METEOR_FALL_DURATION = 0.45;

// Random Battlefield Lootboxes (adaptive drop rate increases up to 3x when struggling)
export const LOOTBOX_BASE_INTERVAL = 42;
export const LOOTBOX_MIN_INTERVAL = 14;
export const LOOTBOX_TTL = 20;
export const LOOTBOX_MAX_ACTIVE = 3;
export const LOOTBOX_SPEED_BONUS = 0.2;
export const LOOTBOX_DAMAGE_BONUS = 0.22;
export const LOOTBOX_BUFF_DURATION = 10;
export const LOOTBOX_BUFF_MAX_DURATION = 16;

export const HERO_MOVE_SPEED = 154;
export const HERO_INTERCEPT_RADIUS = 76;
export const HERO_AURA_RADIUS = 118;
export const HERO_AURA_DAMAGE_MULT = 1.2;
export const HERO_CLEAVE_COOLDOWN = 5.0; // Warrior 5s Giant Sword Storm / Earthshatter!
export const HERO_CLEAVE_RADIUS = 84;
export const HERO_RESPAWN_SECONDS = 15;

// Warrior Lv.5+ Map-Wide Rally (boosts Barracks, Artillery & Archers across entire map)
export const WARRIOR_RALLY_UNLOCK_LEVEL = 5;
export const WARRIOR_RALLY_COOLDOWN = 10.0;
export const WARRIOR_RALLY_DURATION = 15.0;

export function getWarriorRallyBonus(level: number): number {
  if (level < WARRIOR_RALLY_UNLOCK_LEVEL) return 0;
  if (level >= 10) return 0.5;
  return Number((0.1 + (level - 5) * 0.08).toFixed(2));
}

// Ninja Lv.6–10 Shadow Partner damage fraction (-40% / -35% / -30% / -20% / -10%)
export function getShadowPartnerMult(level: number): number {
  if (level < 6) return 0;
  if (level === 6) return 0.6;
  if (level === 7) return 0.65;
  if (level === 8) return 0.7;
  if (level === 9) return 0.8;
  return 0.9;
}

// Non-Ninja Heroes gain matching Lv.6–10 mastery scaling so DPS stays equalized across all 3 Heroes
export function getHeroVeteranMult(level: number): number {
  if (level < 6) return 1.0;
  if (level === 6) return 1.55;
  if (level === 7) return 1.62;
  if (level === 8) return 1.7;
  if (level === 9) return 1.8;
  return 1.9;
}

// Tuned Hero scaling: similar DPS across all 3 Heroes, surpassing 2 strongest Lv.5 towers combined at high levels!
export const HERO_LEVEL_STATS = [
  { maxHp: 36000, damage: 3000, armor: 0.34, critChance: 0.12, cleaveDamage: 8800, xpToNext: 340 },
  { maxHp: 46000, damage: 4100, armor: 0.38, critChance: 0.15, cleaveDamage: 12200, xpToNext: 580 },
  { maxHp: 58000, damage: 5400, armor: 0.42, critChance: 0.18, cleaveDamage: 16400, xpToNext: 860 },
  { maxHp: 72000, damage: 6900, armor: 0.46, critChance: 0.21, cleaveDamage: 21200, xpToNext: 1180 },
  { maxHp: 88000, damage: 8600, armor: 0.5, critChance: 0.24, cleaveDamage: 26800, xpToNext: 1550 },
  { maxHp: 106000, damage: 10400, armor: 0.54, critChance: 0.27, cleaveDamage: 33000, xpToNext: 1980 },
  { maxHp: 126000, damage: 12400, armor: 0.58, critChance: 0.3, cleaveDamage: 39800, xpToNext: 2450 },
  { maxHp: 148000, damage: 14600, armor: 0.61, critChance: 0.33, cleaveDamage: 47200, xpToNext: 2980 },
  { maxHp: 172000, damage: 17000, armor: 0.64, critChance: 0.36, cleaveDamage: 55200, xpToNext: 3560 },
  { maxHp: 198000, damage: 19600, armor: 0.67, critChance: 0.39, cleaveDamage: 64000, xpToNext: 4200 },
] as const;

export function getHeroStatsForLevel(
  level: number,
  heroId: HeroId = 'gerald',
): {
  maxHp: number;
  damage: number;
  armor: number;
  critChance: number;
  cleaveDamage: number;
  xpToNext: number;
} {
  const safeLv = Math.max(1, Math.floor(level));
  const roster = HERO_ROSTER[heroId];
  let base: { maxHp: number; damage: number; armor: number; critChance: number; cleaveDamage: number; xpToNext: number };
  if (safeLv <= HERO_LEVEL_STATS.length) {
    base = HERO_LEVEL_STATS[safeLv - 1];
  } else {
    const extra = safeLv - HERO_LEVEL_STATS.length;
    base = {
      maxHp: 198000 + extra * 24000,
      damage: 19600 + extra * 2800,
      armor: Math.min(0.75, 0.67 + extra * 0.015),
      critChance: Math.min(0.45, 0.39 + extra * 0.01),
      cleaveDamage: 64000 + extra * 9200,
      xpToNext: 4200 + extra * 760,
    };
  }
  const vetMult = heroId === 'ninja' ? 1.0 : getHeroVeteranMult(safeLv);
  return {
    maxHp: Math.round(base.maxHp * roster.hpMult),
    damage: Math.round(base.damage * roster.dmgMult * vetMult),
    armor: Math.max(0.1, Math.min(0.75, base.armor + roster.armorOffset)),
    critChance: Math.min(0.48, base.critChance + roster.critBonus),
    cleaveDamage: Math.round(base.cleaveDamage * vetMult * (roster.id === 'gerald' ? 1.0 : roster.id === 'lyra' ? 1.15 : 1.12)),
    xpToNext: base.xpToNext,
  };
}

export const HERO_ROSTER: Record<HeroId, HeroRosterDefinition> = {
  gerald: {
    id: 'gerald',
    name: 'Sir Gerald',
    title: 'Warrior',
    role: 'Warrior',
    description: 'Deals big damage with a greatsword or polearm. At Lv. 5, rallies your archers, artillery, and barracks across the whole map.',
    accentColor: 0x3b82f6,
    spriteKey: 'ally-hero',
    moveSpeed: HERO_MOVE_SPEED,
    attackRate: 1.25,
    attackRange: 0,
    damageType: 'physical',
    abilityName: 'Radiant Cleave',
    abilityCooldown: HERO_CLEAVE_COOLDOWN,
    abilityRadius: HERO_CLEAVE_RADIUS,
    weaponOptions: ['greatsword', 'polearm'],
    hpMult: 1.12,
    dmgMult: 1.0,
    armorOffset: 0.04,
    critBonus: 0,
  },
  lyra: {
    id: 'lyra',
    name: 'Lyra',
    title: 'Ranger',
    role: 'Ranger',
    description: 'Long-range archer who fires rapidly from safety, shreds flying enemies, and calls down a Rain of Arrows.',
    accentColor: 0x34d399,
    spriteKey: 'ally-lyra',
    moveSpeed: 184,
    attackRate: 1.75,
    attackRange: 295,
    damageType: 'physical',
    abilityName: 'Rain of Arrows',
    abilityCooldown: 6.5,
    abilityRadius: 112,
    weaponOptions: ['twin_bow', 'greatbow'],
    hpMult: 0.64,
    dmgMult: 0.88,
    armorOffset: -0.18,
    critBonus: 0.08,
  },
  ninja: {
    id: 'ninja',
    name: 'Kage',
    title: 'Ninja',
    role: 'Ninja',
    description: 'Fast and swift assassin who moves and attacks twice as fast as a warrior. Fight up close with dual katanas or use throwing stars.',
    accentColor: 0x38bdf8,
    spriteKey: 'ally-ninja',
    moveSpeed: HERO_MOVE_SPEED * 2, // 308 — exact 2x Warrior speed!
    attackRate: 2.5, // exact 2x Warrior attack rate!
    attackRange: 0, // melee base / Dual Katana; switches to 255 range on Claw!
    damageType: 'physical',
    abilityName: 'Shadow Arts',
    abilityCooldown: 6.0,
    abilityRadius: 128,
    weaponOptions: ['dual_katana', 'claw'],
    hpMult: 0.66,
    dmgMult: 0.5,
    armorOffset: -0.16,
    critBonus: 0.08,
  },
};

export const HERO_ORDER: HeroId[] = ['gerald', 'lyra', 'ninja'];

export const HERO_WEAPON_DEFS: Record<
  HeroWeaponSpec,
  { id: HeroWeaponSpec; heroId: HeroId; name: string; shortName: string; description: string; subLabel: string; accentColor: number }
> = {
  greatsword: {
    id: 'greatsword',
    heroId: 'gerald',
    name: 'Giant Two-Handed Sword',
    shortName: 'Greatsword',
    description: 'Heavy single-target hits with brief stun. Strikes build charge for a spinning Sword Storm every 5s.',
    subLabel: 'Single-Target Stun\n5s Sword Storm',
    accentColor: 0xf59e0b,
  },
  polearm: {
    id: 'polearm',
    heroId: 'gerald',
    name: 'Polearm Halberd',
    shortName: 'Polearm',
    description: 'Slower, heavier sweeps that hit groups and flying foes, plus an Earthshatter line slam every 5s.',
    subLabel: 'Heavy Mob Sweep\n5s Earthshatter',
    accentColor: 0x38bdf8,
  },
  twin_bow: {
    id: 'twin_bow',
    heroId: 'lyra',
    name: 'Twin Longbow',
    shortName: 'Twin Bow',
    description: 'Fires two arrows at once to clear fast swarms and flying packs.',
    subLabel: '2x Twin Arrows\nMulti-Target',
    accentColor: 0x34d399,
  },
  greatbow: {
    id: 'greatbow',
    heroId: 'lyra',
    name: 'Piercing Greatbow',
    shortName: 'Greatbow',
    description: 'High-damage armor-piercing shots with extra crit to bring down dragons and bosses.',
    subLabel: 'High Sniper DMG\n50% Armor Pierce',
    accentColor: 0xf59e0b,
  },
  dual_katana: {
    id: 'dual_katana',
    heroId: 'ninja',
    name: 'Dual Katana',
    shortName: 'Dual Katana',
    description: 'Close-range 6-hit Savage Blow flurry and a Shadow Explosion area blast every 6s.',
    subLabel: '6-Hit Savage Blow\n6s Area Explosion',
    accentColor: 0xf43f5e,
  },
  claw: {
    id: 'claw',
    heroId: 'ninja',
    name: 'Shinobi Claw',
    shortName: 'Claw & Stars',
    description: 'Throws knives from range (upgrading to blue throwing stars at Lv. 6) and a giant piercing spear every 6s.',
    subLabel: 'Throwing Stars\n6s Piercing Spear',
    accentColor: 0x38bdf8,
  },
};

export const HERO_WEAPON_ORDER: HeroWeaponSpec[] = ['greatsword', 'polearm'];
export const GREATSWORD_DAMAGE_MULT = 1.38;
export const GREATSWORD_STUN_DURATION = 0.45;
export const GREATSWORD_MAX_CHARGES = 5;
export const SWORD_STORM_RADIUS = 114;

export const POLEARM_ATTACK_RATE_MULT = 0.7; // 30% slower than Giant Two-Handed Sword
export const POLEARM_MAX_TARGETS = 4;
export const POLEARM_SWEEP_RADIUS = 88;
export const POLEARM_DAMAGE_MULT = 1.68; // Higher damage per swing for mobbing!
export const POLEARM_ARMOR_PIERCE = 0.35;
export const EARTHSHATTER_LENGTH = 235;
export const EARTHSHATTER_WIDTH = 64;
export const EARTHSHATTER_STUN_DURATION = 0.9;

export const SAVAGE_BLOW_HITS = 6; // Consecutive 6-hit Ninja Dual Katana Savage Blow!
export const SAVAGE_BLOW_INTERVAL = 0.048;
export const SAVAGE_BLOW_DAMAGE_MULT = 0.36;
export const NINJA_CLAW_RANGE = 255;
export const NINJA_BLUE_STAR_LEVEL = 6;
export const NINJA_SPEAR_LENGTH = 310;
export const NINJA_SPEAR_WIDTH = 48;
export const NINJA_EXPLOSION_RADIUS = 130;

export const HERO_CLEAVE_HEAL_FRACTION = 0.15;
export const HERO_AIR_RANGE = 175;
export const SOLDIER_AIR_RANGE = 145;

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  normal: {
    id: 'normal',
    name: 'Standard',
    description: '20 lives, normal enemy health',
    lives: 20,
    hpMult: 1.0,
    speedMult: 1.0,
    scoreMult: 1.0,
    color: '#6ee787',
  },
  veteran: {
    id: 'veteran',
    name: 'Intermediate',
    description: '15 lives, tougher enemies, +35% score',
    lives: 15,
    hpMult: 1.16,
    speedMult: 1.05,
    scoreMult: 1.35,
    color: '#ffb74d',
  },
  heroic: {
    id: 'heroic',
    name: 'Hell',
    description: '10 lives, brutal enemies, +80% score',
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
    description: 'Long-range single-target shooter. Strong against flyers and unarmored bosses.',
    damageType: 'physical',
    accentColor: 0x62b850,
    canHitFlying: true,
    levels: [
      { cost: 70, damage: 1650, fireRate: 1.6, range: 255, critChance: 0.1, projectileSpeed: 580 },
      { cost: 100, damage: 2950, fireRate: 1.82, range: 285, critChance: 0.14, projectileSpeed: 640 },
      { cost: 150, damage: 4950, fireRate: 2.08, range: 320, critChance: 0.18, projectileSpeed: 700 },
    ],
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    shortName: 'Barracks',
    description: 'Deploys squads of soldiers onto the road to block ground enemies while towers fire.',
    lv4Name: 'Paladin Keep',
    lv4Description: 'Trains 8 armored Paladins and casts Warhorn Rally to heal and boost the squad.',
    lv5Name: 'Royal Citadel',
    lv5Description: 'Trains 10 Royal Knights with stronger armor and a heavier Warhorn Rally.',
    lv6Name: 'Imperial Vanguard',
    lv6Description: 'Trains 10 elite Champions with high armor and frequent Warhorn Rallies.',
    damageType: 'physical',
    accentColor: 0x3b82f6,
    canHitFlying: false,
    levels: [
      {
        cost: 70,
        damage: 380,
        fireRate: 0,
        range: 330,
        critChance: 0.1,
        soldierCount: 2,
        soldierHp: 8500,
        soldierDamage: 380,
        soldierArmor: 0.15,
        soldierAttackRate: 1.05,
        respawnTime: 10.0,
      },
      {
        cost: 100,
        damage: 560,
        fireRate: 0,
        range: 360,
        critChance: 0.13,
        soldierCount: 4,
        soldierHp: 12000,
        soldierDamage: 560,
        soldierArmor: 0.25,
        soldierAttackRate: 1.12,
        respawnTime: 9.5,
      },
      {
        cost: 140,
        damage: 780,
        fireRate: 0,
        range: 390,
        critChance: 0.16,
        soldierCount: 6,
        soldierHp: 16500,
        soldierDamage: 780,
        soldierArmor: 0.35,
        soldierAttackRate: 1.2,
        respawnTime: 9.0,
      },
      {
        cost: 195,
        damage: 1050,
        fireRate: 0,
        range: 420,
        critChance: 0.2,
        soldierCount: 8,
        soldierHp: 22500,
        soldierDamage: 1050,
        soldierArmor: 0.45,
        soldierAttackRate: 1.3,
        respawnTime: 8.5,
        spellName: 'Warhorn Rally',
        spellCooldown: 7.0,
        spellDamage: 2400,
        spellRadius: 115,
        spellHealFraction: 0.35,
        spellBuffDuration: 3.5,
      },
      {
        cost: 260,
        damage: 1400,
        fireRate: 0,
        range: 450,
        critChance: 0.24,
        soldierCount: 10,
        soldierHp: 30000,
        soldierDamage: 1400,
        soldierArmor: 0.55,
        soldierAttackRate: 1.42,
        respawnTime: 7.8,
        spellName: 'Warhorn Rally',
        spellCooldown: 7.0,
        spellDamage: 3400,
        spellRadius: 130,
        spellHealFraction: 0.42,
        spellBuffDuration: 3.8,
      },
      {
        cost: 340,
        damage: 2000,
        fireRate: 0,
        range: 480,
        critChance: 0.28,
        soldierCount: 10,
        soldierHp: 39000,
        soldierDamage: 2000,
        soldierArmor: 0.62,
        soldierAttackRate: 1.58,
        respawnTime: 7.0,
        spellName: 'Warhorn Rally',
        spellCooldown: 6.5,
        spellDamage: 4600,
        spellRadius: 145,
        spellHealFraction: 0.5,
        spellBuffDuration: 4.2,
      },
    ],
  },
  ice: {
    type: 'ice',
    name: 'Ice Tower',
    shortName: 'Ice',
    description: 'Fires chilling Frost Bolts from Lv. 1 and casts freezing Frost Novas. Lv. 4+ bolts bounce up to 5 enemies.',
    lv4Name: 'Glacial Sovereign',
    lv4Description: 'Frost Bolts bounce through up to 5 enemies, slowing each one, paired with a freezing Frost Nova.',
    lv5Name: 'Absolute Zero',
    lv5Description: 'Swift 5-hit bouncing Frost Bolts and deep Frost Novas that lock down entire waves.',
    damageType: 'frost',
    accentColor: 0x4cc9f0,
    canHitFlying: true,
    levels: [
      {
        cost: 70,
        damage: 1100,
        fireRate: 0.2,
        range: 176,
        critChance: 0.1,
        freezeDuration: 1.6,
        slowFactor: 0.42,
        slowDuration: 3.4,
        icicleDamage: 950,
        icicleFireRate: 0.85,
        icicleTargetCount: 1,
        projectileSpeed: 560,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
      },
      {
        cost: 100,
        damage: 1700,
        fireRate: 0.2,
        range: 190,
        critChance: 0.14,
        freezeDuration: 1.7,
        slowFactor: 0.5,
        slowDuration: 3.9,
        icicleDamage: 1450,
        icicleFireRate: 0.94,
        icicleTargetCount: 1,
        projectileSpeed: 600,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
      },
      {
        cost: 150,
        damage: 2500,
        fireRate: 0.2,
        range: 205,
        critChance: 0.18,
        freezeDuration: 1.85,
        slowFactor: 0.58,
        slowDuration: 4.4,
        icicleDamage: 2050,
        icicleFireRate: 1.04,
        icicleTargetCount: 1,
        projectileSpeed: 640,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
      },
      {
        cost: 230,
        damage: 3400,
        fireRate: 0.2,
        range: 220,
        critChance: 0.22,
        freezeDuration: 2.0,
        slowFactor: 0.65,
        slowDuration: 4.9,
        icicleDamage: 2200,
        icicleFireRate: 1.12,
        icicleTargetCount: 1,
        bounceCount: 4,
        bounceRadius: 155,
        bounceDamageMult: 0.88,
        projectileSpeed: 700,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
      },
      {
        cost: 330,
        damage: 4600,
        fireRate: 0.2,
        range: 235,
        critChance: 0.26,
        freezeDuration: 2.2,
        slowFactor: 0.72,
        slowDuration: 5.5,
        icicleDamage: 2950,
        icicleFireRate: 1.28,
        icicleTargetCount: 1,
        bounceCount: 4,
        bounceRadius: 170,
        bounceDamageMult: 0.9,
        projectileSpeed: 760,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
      },
    ],
  },
  mage: {
    type: 'mage',
    name: 'Mage Tower',
    shortName: 'Mage',
    description: 'High single-target lightning damage that ignores armor and has a chance to stun.',
    lv4Name: 'Storm Archmage',
    lv4Description: 'Deals heavy armor-piercing lightning damage and calls down Sky Tempest bolts every 7s.',
    lv5Name: 'Tempest Overlord',
    lv5Description: 'Strikes with lethal armor-piercing lightning and frequent Sky Tempest stuns.',
    damageType: 'magic',
    accentColor: 0xb166f2,
    canHitFlying: true,
    levels: [
      {
        cost: 100,
        damage: 3200,
        fireRate: 0.78,
        range: 180,
        critChance: 0.1,
        chainCount: 1,
        chainRadius: 125,
        chainFalloff: 0.45,
        stunChance: 0.1,
        stunDuration: 1.0,
      },
      {
        cost: 130,
        damage: 5400,
        fireRate: 0.84,
        range: 195,
        critChance: 0.14,
        chainCount: 2,
        chainRadius: 132,
        chainFalloff: 0.45,
        stunChance: 0.1,
        stunDuration: 1.0,
      },
      {
        cost: 180,
        damage: 8600,
        fireRate: 0.9,
        range: 210,
        critChance: 0.18,
        chainCount: 3,
        chainRadius: 140,
        chainFalloff: 0.45,
        stunChance: 0.1,
        stunDuration: 1.0,
      },
      {
        cost: 250,
        damage: 13200,
        fireRate: 0.98,
        range: 225,
        critChance: 0.23,
        chainCount: 3,
        chainRadius: 150,
        chainFalloff: 0.55,
        stunChance: 0.1,
        stunDuration: 1.0,
        spellName: 'Sky Tempest',
        spellCooldown: 7.0,
        spellDamage: 14500,
        spellMaxTargets: 3,
        spellStunDuration: 1.2,
      },
      {
        cost: 350,
        damage: 19200,
        fireRate: 1.12,
        range: 240,
        critChance: 0.28,
        chainCount: 4,
        chainRadius: 162,
        chainFalloff: 0.58,
        stunChance: 0.12,
        stunDuration: 1.1,
        spellName: 'Sky Tempest',
        spellCooldown: 7.0,
        spellDamage: 20500,
        spellMaxTargets: 3,
        spellStunDuration: 1.3,
      },
    ],
  },
  artillery: {
    type: 'artillery',
    name: 'Artillery',
    shortName: 'Artillery',
    description: 'Longest-range siege tower. Fires slow, heavy explosive shells that bounce and stun along the path at Lv. 4+.',
    lv4Name: 'Siege Cannon',
    lv4Description: 'Fires 3-shot salvos of bouncing shells that explode and stun along the road, plus Molten Barrage.',
    lv5Name: 'Imperial Dreadnought',
    lv5Description: 'Extreme range 3-shot salvos with 3 road bounces, heavier stun blasts, and burning craters.',
    damageType: 'explosive',
    accentColor: 0xe88635,
    canHitFlying: false,
    levels: [
      { cost: 120, damage: 3800, fireRate: 0.36, range: 285, critChance: 0.1, splashRadius: 90, projectileSpeed: 330 },
      { cost: 150, damage: 6500, fireRate: 0.39, range: 320, critChance: 0.14, splashRadius: 102, projectileSpeed: 360 },
      { cost: 200, damage: 10800, fireRate: 0.42, range: 360, critChance: 0.18, splashRadius: 118, projectileSpeed: 390 },
      {
        cost: 260,
        damage: 7800,
        fireRate: 0.36,
        range: 415,
        critChance: 0.23,
        splashRadius: 126,
        projectileSpeed: 520,
        burstCount: 3,
        bounceCount: 2,
        bounceRadius: 74,
        bounceDamageMult: 0.68,
        stunDuration: 0.65,
        burnDps: 2400,
        burnDuration: 3.6,
        canHitFlying: true,
        spellName: 'Molten Barrage',
        spellCooldown: 7.5,
        spellDamage: 12500,
        spellMaxTargets: 3,
        spellRadius: 112,
      },
      {
        cost: 360,
        damage: 10200,
        fireRate: 0.41,
        range: 460,
        critChance: 0.28,
        splashRadius: 140,
        projectileSpeed: 570,
        burstCount: 3,
        bounceCount: 3,
        bounceRadius: 76,
        bounceDamageMult: 0.72,
        stunDuration: 0.85,
        burnDps: 3400,
        burnDuration: 4.2,
        canHitFlying: true,
        spellName: 'Molten Barrage',
        spellCooldown: 7.5,
        spellDamage: 17500,
        spellMaxTargets: 3,
        spellRadius: 128,
      },
    ],
  },
  hydra: {
    type: 'hydra',
    name: 'Hydra Tower',
    shortName: 'Hydra',
    description: 'Launches fiery blasts that burn groups over time. Resisted by fire-armored enemies.',
    damageType: 'fire',
    accentColor: 0xf95738,
    canHitFlying: true,
    levels: [
      { cost: 110, damage: 1550, fireRate: 0.85, range: 178, critChance: 0.1, splashRadius: 56, projectileSpeed: 480, burnDps: 520, burnDuration: 2.5 },
      { cost: 140, damage: 2700, fireRate: 0.92, range: 192, critChance: 0.14, splashRadius: 64, projectileSpeed: 510, burnDps: 900, burnDuration: 2.8 },
      { cost: 185, damage: 4200, fireRate: 1.0, range: 206, critChance: 0.18, splashRadius: 72, projectileSpeed: 540, burnDps: 1450, burnDuration: 3.0 },
    ],
  },
};

export const TOWER_ORDER: TowerType[] = ['archer', 'barracks', 'ice', 'mage', 'artillery', 'hydra'];

export const ARCHER_SPECIALIZATIONS: Record<ArcherSpecialization, TowerSpecializationDef<ArcherSpecialization>> = {
  multishot: {
    id: 'multishot',
    name: 'Volley Marksman',
    shortName: 'Volley ×3',
    description: 'Fires 3 arrows per volley at long range and knocks back enemies with Windblast every 8s.',
    accentColor: 0x34d399,
    stats: {
      cost: 230,
      damage: 3500,
      fireRate: 1.65,
      range: 360,
      critChance: 0.23,
      projectileSpeed: 720,
      multiTargetCount: 3,
      spellName: 'Windblast Knockback',
      spellCooldown: 8.0,
      knockbackCooldown: 8.0,
      knockbackMaxTargets: 5,
      knockbackDistance: 95,
    },
    lv5Name: 'Volley Grandmaster',
    lv5Description: 'Faster 3-arrow volleys with high crit and a stronger Windblast knockback.',
    lv5Stats: {
      cost: 330,
      damage: 5000,
      fireRate: 1.98,
      range: 392,
      critChance: 0.28,
      projectileSpeed: 780,
      multiTargetCount: 3,
      spellName: 'Windblast Knockback',
      spellCooldown: 8.0,
      knockbackCooldown: 8.0,
      knockbackMaxTargets: 5,
      knockbackDistance: 120,
    },
  },
  rapid: {
    id: 'rapid',
    name: 'Repeater Bastion',
    shortName: 'Rapid Fire',
    description: 'Fires blistering rapid shots at one target and knocks enemies back with Windblast every 8s.',
    accentColor: 0xf97316,
    stats: {
      cost: 230,
      damage: 3650,
      fireRate: 4.2,
      range: 368,
      critChance: 0.23,
      projectileSpeed: 780,
      multiTargetCount: 1,
      spellName: 'Windblast Knockback',
      spellCooldown: 8.0,
      knockbackCooldown: 8.0,
      knockbackMaxTargets: 5,
      knockbackDistance: 95,
    },
    lv5Name: 'Gatling Bastion',
    lv5Description: 'Extreme single-target firing speed with high crit and a stronger Windblast knockback.',
    lv5Stats: {
      cost: 330,
      damage: 5300,
      fireRate: 4.95,
      range: 400,
      critChance: 0.28,
      projectileSpeed: 840,
      multiTargetCount: 1,
      spellName: 'Windblast Knockback',
      spellCooldown: 8.0,
      knockbackCooldown: 8.0,
      knockbackMaxTargets: 5,
      knockbackDistance: 120,
    },
  },
};

export const ARCHER_SPEC_ORDER: ArcherSpecialization[] = ['multishot', 'rapid'];

export const HYDRA_SPECIALIZATIONS: Record<HydraSpecialization, TowerSpecializationDef<HydraSpecialization>> = {
  fireblast: {
    id: 'fireblast',
    name: 'Inferno Fireblast',
    shortName: 'Fireblast',
    description: 'Hurls wide explosive fireballs that leave burning ground, plus an Inferno Nova every 6.5s.',
    accentColor: 0xff5a1f,
    stats: {
      cost: 250,
      damage: 7800,
      fireRate: 0.78,
      range: 222,
      critChance: 0.22,
      splashRadius: 116,
      projectileSpeed: 495,
      burnDps: 2400,
      burnDuration: 3.4,
      spellName: 'Inferno Nova',
      spellCooldown: 6.5,
      spellDamage: 8800,
      spellRadius: 156,
    },
    lv5Name: 'Cataclysm Fireblast',
    lv5Description: 'Massive fire explosions, heavy ground burn, and a wider Inferno Nova.',
    lv5Stats: {
      cost: 350,
      damage: 10800,
      fireRate: 0.88,
      range: 236,
      critChance: 0.26,
      splashRadius: 132,
      projectileSpeed: 545,
      burnDps: 3400,
      burnDuration: 3.8,
      spellName: 'Inferno Nova',
      spellCooldown: 6.5,
      spellDamage: 12400,
      spellRadius: 175,
    },
  },
  tri_hydra: {
    id: 'tri_hydra',
    name: 'Tri-Head Hydra',
    shortName: 'Tri-Hydra',
    description: 'Three independent hydra heads spit burning fireballs at different targets, plus Inferno Nova.',
    accentColor: 0xffb703,
    stats: {
      cost: 250,
      damage: 3200,
      fireRate: 1.0,
      range: 220,
      critChance: 0.22,
      splashRadius: 52,
      projectileSpeed: 545,
      burnDps: 900,
      burnDuration: 2.6,
      independentHeads: 3,
      spellName: 'Inferno Nova',
      spellCooldown: 6.5,
      spellDamage: 8200,
      spellRadius: 156,
    },
    lv5Name: 'Apex Tri-Hydra',
    lv5Description: 'Three fast-firing hydra heads with wider splash burn and a stronger Inferno Nova.',
    lv5Stats: {
      cost: 350,
      damage: 4400,
      fireRate: 1.18,
      range: 234,
      critChance: 0.26,
      splashRadius: 60,
      projectileSpeed: 600,
      burnDps: 1350,
      burnDuration: 3.0,
      independentHeads: 3,
      spellName: 'Inferno Nova',
      spellCooldown: 6.5,
      spellDamage: 11200,
      spellRadius: 175,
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
    maxHp: 5200,
    speed: 104,
    armor: 0,
    meleeDamage: 700,
    meleeRate: 1.0,
    bounty: 6,
    livesCost: 1,
    radius: 12,
  },
  spider: {
    type: 'spider',
    name: 'Venom Spider',
    maxHp: 7400,
    speed: 116,
    armor: 0,
    magicResist: 0.2,
    meleeDamage: 1200,
    meleeRate: 1.3,
    bounty: 8,
    livesCost: 1,
    radius: 13,
  },
  orc: {
    type: 'orc',
    name: 'Orc Warrior',
    maxHp: 16200,
    speed: 65,
    armor: 0.15,
    meleeDamage: 1600,
    meleeRate: 0.9,
    bounty: 9,
    livesCost: 1,
    radius: 15,
  },
  berserker: {
    type: 'berserker',
    name: 'Orc Berserker',
    maxHp: 23000,
    speed: 74,
    armor: 0.12,
    enrageSpeedMult: 1.4,
    meleeDamage: 2800,
    meleeRate: 1.15,
    bounty: 13,
    livesCost: 1,
    radius: 16,
  },
  bat: {
    type: 'bat',
    name: 'Goblin Bat Rider',
    maxHp: 8200,
    speed: 90,
    armor: 0,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    rangedDamage: 1400,
    rangedRange: 80,
    rangedCooldown: 2.1,
    bounty: 9,
    livesCost: 1,
    radius: 14,
  },
  gargoyle: {
    type: 'gargoyle',
    name: 'Dread Gargoyle',
    maxHp: 16800,
    speed: 80,
    armor: 0.15,
    magicResist: 0.45,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    rangedDamage: 2400,
    rangedRange: 96,
    rangedCooldown: 2.2,
    bounty: 15,
    livesCost: 2,
    radius: 16,
  },
  shaman: {
    type: 'shaman',
    name: 'Orc Shaman',
    maxHp: 14500,
    speed: 58,
    armor: 0.1,
    healAmount: 2400,
    healRadius: 105,
    healCooldown: 3.1,
    meleeDamage: 1000,
    meleeRate: 0.85,
    rangedDamage: 1400,
    rangedRange: 105,
    rangedCooldown: 2.6,
    bounty: 13,
    livesCost: 1,
    radius: 14,
  },
  necromancer: {
    type: 'necromancer',
    name: 'Shadow Necromancer',
    maxHp: 20500,
    speed: 52,
    armor: 0.15,
    magicResist: 0.4,
    healAmount: 3800,
    healRadius: 125,
    healCooldown: 2.8,
    meleeDamage: 1600,
    meleeRate: 0.9,
    rangedDamage: 2400,
    rangedRange: 112,
    rangedCooldown: 2.5,
    bounty: 21,
    livesCost: 2,
    radius: 15,
  },
  knight: {
    type: 'knight',
    name: 'Armored Knight',
    maxHp: 27000,
    speed: 48,
    armor: 0.68,
    slowResist: 0.35,
    meleeDamage: 2300,
    meleeRate: 0.85,
    bounty: 15,
    livesCost: 2,
    radius: 16,
  },
  minotaur: {
    type: 'minotaur',
    name: 'Minotaur Warlord',
    maxHp: 42000,
    speed: 58,
    armor: 0.36,
    slowResist: 0.48,
    enrageSpeedMult: 1.35,
    meleeDamage: 4600,
    meleeRate: 0.85,
    bounty: 29,
    livesCost: 3,
    radius: 19,
  },
  deathknight: {
    type: 'deathknight',
    name: 'Death Knight',
    maxHp: 56000,
    speed: 46,
    armor: 0.72,
    magicResist: 0.25,
    fireResist: 0.25,
    slowResist: 0.55,
    meleeDamage: 4800,
    meleeRate: 0.9,
    bounty: 25,
    livesCost: 3,
    radius: 18,
  },
  cinderdrake: {
    type: 'cinderdrake',
    name: 'Cinder Drake',
    maxHp: 38000,
    speed: 78,
    armor: 0.22,
    fireResist: 0.65,
    slowResist: 0.3,
    meleeDamage: 3600,
    meleeRate: 1.05,
    rangedDamage: 2600,
    rangedRange: 108,
    rangedCooldown: 2.3,
    targetsHeroRanged: true,
    bounty: 20,
    livesCost: 2,
    radius: 17,
  },
  spellbreaker: {
    type: 'spellbreaker',
    name: 'Runic Spellbreaker',
    maxHp: 52000,
    speed: 54,
    armor: 0.28,
    magicResist: 0.65,
    slowResist: 0.55,
    stunResist: 0.6,
    meleeDamage: 4400,
    meleeRate: 0.95,
    bounty: 24,
    livesCost: 2,
    radius: 17,
  },
  shadowarcher: {
    type: 'shadowarcher',
    name: 'Shadow Archer',
    maxHp: 17500,
    speed: 88,
    armor: 0.08,
    magicResist: 0.15,
    meleeDamage: 1600,
    meleeRate: 1.0,
    rangedDamage: 4200,
    rangedRange: 195,
    rangedCooldown: 1.75,
    targetsHeroRanged: true,
    bounty: 16,
    livesCost: 2,
    radius: 14,
  },
  juggernaut: {
    type: 'juggernaut',
    name: 'Bone Juggernaut',
    maxHp: 88000,
    speed: 44,
    armor: 0.62,
    fireResist: 0.2,
    slowResist: 0.55,
    stunResist: 0.45,
    meleeDamage: 6200,
    meleeRate: 0.72,
    slamSplashRadius: 52,
    splitOnDeath: { type: 'spider', count: 3 },
    bounty: 36,
    livesCost: 4,
    radius: 21,
  },
  dragon: {
    type: 'dragon',
    name: 'Crimson Dragon',
    maxHp: 60000,
    speed: 52,
    armor: 0.24,
    magicResist: 0.16,
    fireResist: 0.45,
    slowResist: 0.42,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    breathDamage: 5200,
    breathRadius: 58,
    breathRange: 132,
    breathCooldown: 2.15,
    bounty: 54,
    livesCost: 4,
    radius: 22,
    regenPerSec: 950,
  },
  elderdragon: {
    type: 'elderdragon',
    name: 'Crimson Elder Dragon',
    maxHp: 1080000,
    speed: 38,
    armor: 0.32,
    magicResist: 0.22,
    fireResist: 0.5,
    slowResist: 0.52,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    breathDamage: 8800,
    breathRadius: 72,
    breathRange: 148,
    breathCooldown: 1.9,
    bounty: 280,
    livesCost: 20,
    radius: 27,
    isBoss: true,
    regenPerSec: 2100,
  },
  troll: {
    type: 'troll',
    name: 'Forest Troll',
    maxHp: 960000,
    speed: 37,
    armor: 0.34,
    slowResist: 0.48,
    meleeDamage: 9200,
    meleeRate: 0.68,
    bounty: 180,
    livesCost: 20,
    radius: 25,
    isBoss: true,
    regenPerSec: 2600,
    slamSplashRadius: 64,
  },
  yeti: {
    type: 'yeti',
    name: 'Frost Yeti',
    maxHp: 1060000,
    speed: 41,
    armor: 0.4,
    slowResist: 0.78,
    meleeDamage: 9800,
    meleeRate: 0.74,
    bounty: 200,
    livesCost: 20,
    radius: 25,
    isBoss: true,
    regenPerSec: 2400,
    slamSplashRadius: 68,
  },
  golem: {
    type: 'golem',
    name: 'Magma Golem',
    maxHp: 1180000,
    speed: 34,
    armor: 0.56,
    magicResist: 0.25,
    fireResist: 0.6,
    slowResist: 0.52,
    meleeDamage: 11200,
    meleeRate: 0.6,
    bounty: 220,
    livesCost: 20,
    radius: 26,
    isBoss: true,
    regenPerSec: 2900,
    slamSplashRadius: 76,
  },
  voiddragon: {
    type: 'voiddragon',
    name: 'Abyssal Void Dragon',
    maxHp: 1350000,
    speed: 36,
    armor: 0.36,
    magicResist: 0.25,
    fireResist: 0.35,
    slowResist: 0.55,
    flying: true,
    meleeDamage: 0,
    meleeRate: 0,
    breathDamage: 10500,
    breathRadius: 78,
    breathRange: 155,
    breathCooldown: 1.85,
    bounty: 360,
    livesCost: 20,
    radius: 28,
    isBoss: true,
    regenPerSec: 2400,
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
    clearBonus: 62,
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
    clearBonus: 78,
  },
  {
    index: 7,
    title: 'Nightmare Tide',
    preview: '4× Cinder Drake (Fire Resist!), 4× Spellbreaker (Magic Resist!), 5× Shadow Archer, 5× Death Knight',
    groups: [
      { type: 'cinderdrake', count: 4, spacing: 0.95 },
      { type: 'shadowarcher', count: 5, spacing: 0.78, delayBefore: 0.5 },
      { type: 'spellbreaker', count: 4, spacing: 1.15, delayBefore: 0.6 },
      { type: 'deathknight', count: 5, spacing: 1.25, delayBefore: 0.6 },
      { type: 'gargoyle', count: 8, spacing: 0.68, delayBefore: 0.6 },
      { type: 'shaman', count: 4, spacing: 1.0, delayBefore: 0.4 },
    ],
    clearBonus: 92,
  },
  {
    index: 8,
    title: 'Bone Juggernaut Siege',
    preview: '4× Bone Juggernaut (Splits!), 6× Cinder Drake, 6× Shadow Archer, 8× Berserker',
    groups: [
      { type: 'juggernaut', count: 4, spacing: 1.8 },
      { type: 'cinderdrake', count: 6, spacing: 0.85, delayBefore: 0.6 },
      { type: 'shadowarcher', count: 6, spacing: 0.7, delayBefore: 0.5 },
      { type: 'spellbreaker', count: 5, spacing: 1.05, delayBefore: 0.6 },
      { type: 'berserker', count: 10, spacing: 0.48, delayBefore: 0.5 },
    ],
    clearBonus: 88,
  },
  {
    index: 9,
    title: 'Highlands Bloodstorm',
    preview: '5× Bone Juggernaut, 7× Spellbreaker, 8× Cinder Drake, 10× Gargoyle, 6× Necromancer',
    groups: [
      { type: 'cinderdrake', count: 8, spacing: 0.74 },
      { type: 'juggernaut', count: 5, spacing: 1.5, delayBefore: 0.6 },
      { type: 'spellbreaker', count: 7, spacing: 0.92, delayBefore: 0.6 },
      { type: 'shadowarcher', count: 8, spacing: 0.6, delayBefore: 0.5 },
      { type: 'gargoyle', count: 10, spacing: 0.58, delayBefore: 0.6 },
      { type: 'necromancer', count: 6, spacing: 0.95, delayBefore: 0.4 },
    ],
    clearBonus: 105,
  },
  {
    index: 10,
    title: 'Wrath of the Forest Troll',
    preview: 'BOSS: Forest Troll + 5× Bone Juggernaut, 7× Cinder Drake, 7× Death Knight, 10× Gargoyle',
    groups: [
      { type: 'berserker', count: 12, spacing: 0.46 },
      { type: 'troll', count: 1, spacing: 2.0, delayBefore: 1.0 },
      { type: 'juggernaut', count: 5, spacing: 1.45, delayBefore: 0.6 },
      { type: 'cinderdrake', count: 7, spacing: 0.8, delayBefore: 0.5 },
      { type: 'deathknight', count: 7, spacing: 1.05, delayBefore: 0.5 },
      { type: 'shadowarcher', count: 7, spacing: 0.65, delayBefore: 0.4 },
      { type: 'gargoyle', count: 10, spacing: 0.58, delayBefore: 0.6 },
    ],
    clearBonus: 160,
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
      clearBonus: 66,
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
      clearBonus: 82,
    },
    {
      index: 7,
      title: 'Whiteout Nightmare',
      preview: '4× Spellbreaker, 4× Cinder Drake, 5× Shadow Archer, 9× Gargoyle, 5× Death Knight',
      groups: [
        { type: 'gargoyle', count: 9, spacing: 0.64 },
        { type: 'spellbreaker', count: 4, spacing: 1.1, delayBefore: 0.6 },
        { type: 'cinderdrake', count: 4, spacing: 0.95, delayBefore: 0.6 },
        { type: 'shadowarcher', count: 5, spacing: 0.76, delayBefore: 0.5 },
        { type: 'deathknight', count: 5, spacing: 1.2, delayBefore: 0.6 },
      ],
      clearBonus: 96,
    },
    {
      index: 8,
      title: 'Glacial Juggernauts',
      preview: '5× Bone Juggernaut (Splits!), 7× Spellbreaker, 7× Shadow Archer, 10× Berserker',
      groups: [
        { type: 'juggernaut', count: 5, spacing: 1.6 },
        { type: 'spellbreaker', count: 7, spacing: 0.92, delayBefore: 0.6 },
        { type: 'shadowarcher', count: 7, spacing: 0.65, delayBefore: 0.5 },
        { type: 'berserker', count: 10, spacing: 0.46, delayBefore: 0.6 },
        { type: 'necromancer', count: 5, spacing: 1.0, delayBefore: 0.4 },
      ],
      clearBonus: 92,
    },
    {
      index: 9,
      title: 'Blizzard Cataclysm',
      preview: '6× Bone Juggernaut, 8× Cinder Drake, 8× Spellbreaker, 12× Gargoyle, 8× Shadow Archer',
      groups: [
        { type: 'cinderdrake', count: 8, spacing: 0.72 },
        { type: 'juggernaut', count: 6, spacing: 1.45, delayBefore: 0.6 },
        { type: 'spellbreaker', count: 8, spacing: 0.88, delayBefore: 0.5 },
        { type: 'shadowarcher', count: 8, spacing: 0.58, delayBefore: 0.5 },
        { type: 'gargoyle', count: 12, spacing: 0.55, delayBefore: 0.6 },
        { type: 'necromancer', count: 5, spacing: 0.95, delayBefore: 0.4 },
      ],
      clearBonus: 112,
    },
    {
      index: 10,
      title: 'Fury of the Frost Yeti',
      preview: 'BOSS: Frost Yeti (78% Slow Resist!) + 6× Bone Juggernaut, 8× Spellbreaker, 8× Cinder Drake',
      groups: [
        { type: 'berserker', count: 12, spacing: 0.46 },
        { type: 'yeti', count: 1, spacing: 2.0, delayBefore: 1.0 },
        { type: 'juggernaut', count: 6, spacing: 1.4, delayBefore: 0.6 },
        { type: 'spellbreaker', count: 8, spacing: 0.9, delayBefore: 0.5 },
        { type: 'cinderdrake', count: 8, spacing: 0.78, delayBefore: 0.5 },
        { type: 'shadowarcher', count: 8, spacing: 0.6, delayBefore: 0.4 },
        { type: 'gargoyle', count: 12, spacing: 0.56, delayBefore: 0.6 },
      ],
      clearBonus: 175,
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
      preview: '2× CRIMSON DRAGON (Flying!), 7× Cinder Drake (Fire Resist!), 6× Shadow Archer, 5× Death Knight',
      groups: [
        { type: 'cinderdrake', count: 7, spacing: 0.78 },
        { type: 'dragon', count: 2, spacing: 2.5, delayBefore: 0.8 },
        { type: 'shadowarcher', count: 6, spacing: 0.68, delayBefore: 0.5 },
        { type: 'deathknight', count: 5, spacing: 1.15, delayBefore: 0.6 },
        { type: 'necromancer', count: 4, spacing: 1.15, delayBefore: 0.4 },
        { type: 'gargoyle', count: 9, spacing: 0.6, delayBefore: 0.6 },
      ],
      clearBonus: 84,
    },
    {
      index: 8,
      title: 'Volcanic Juggernaut Assault',
      preview: '5× Bone Juggernaut, 8× Cinder Drake, 6× Spellbreaker, 3× Crimson Dragon',
      groups: [
        { type: 'juggernaut', count: 5, spacing: 1.55, laneIndex: 0 },
        { type: 'cinderdrake', count: 8, spacing: 0.72, laneIndex: 1, delayBefore: 0.5 },
        { type: 'dragon', count: 3, spacing: 2.2, delayBefore: 0.7 },
        { type: 'spellbreaker', count: 6, spacing: 0.92, delayBefore: 0.5 },
        { type: 'shadowarcher', count: 7, spacing: 0.62, delayBefore: 0.4 },
      ],
      clearBonus: 102,
    },
    {
      index: 9,
      title: 'Brimstone Apocalypse',
      preview: '4× Crimson Dragon, 6× Bone Juggernaut, 9× Cinder Drake, 8× Spellbreaker, 8× Shadow Archer',
      groups: [
        { type: 'cinderdrake', count: 9, spacing: 0.68 },
        { type: 'dragon', count: 4, spacing: 2.0, delayBefore: 0.7 },
        { type: 'juggernaut', count: 6, spacing: 1.35, delayBefore: 0.5 },
        { type: 'spellbreaker', count: 8, spacing: 0.85, delayBefore: 0.5 },
        { type: 'shadowarcher', count: 8, spacing: 0.55, delayBefore: 0.4 },
        { type: 'necromancer', count: 5, spacing: 0.95, delayBefore: 0.4 },
      ],
      clearBonus: 125,
    },
    {
      index: 10,
      title: 'Awakening of the Magma Golem & Dragons',
      preview: 'BOSS: Magma Golem (60% Fire Resist!) + 4× Crimson Dragon, 6× Bone Juggernaut, 9× Cinder Drake',
      groups: [
        { type: 'spider', count: 14, spacing: 0.3 },
        { type: 'golem', count: 1, spacing: 2.0, laneIndex: 0, delayBefore: 0.9 },
        { type: 'dragon', count: 4, spacing: 2.1, delayBefore: 0.7 },
        { type: 'juggernaut', count: 6, spacing: 1.35, laneIndex: 1, delayBefore: 0.5 },
        { type: 'cinderdrake', count: 9, spacing: 0.7, laneIndex: 0, delayBefore: 0.5 },
        { type: 'spellbreaker', count: 7, spacing: 0.9, laneIndex: 1, delayBefore: 0.5 },
        { type: 'shadowarcher', count: 8, spacing: 0.58, delayBefore: 0.4 },
      ],
      clearBonus: 195,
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
      title: 'Minotaur & Spellbreaker Legion',
      preview: '5× Spellbreaker (Magic Resist!), 5× Cinder Drake, 6× Shadow Archer, 4× Minotaur',
      groups: [
        { type: 'spellbreaker', count: 5, spacing: 1.05 },
        { type: 'cinderdrake', count: 5, spacing: 0.86, delayBefore: 0.6 },
        { type: 'shadowarcher', count: 6, spacing: 0.68, delayBefore: 0.5 },
        { type: 'minotaur', count: 4, spacing: 1.35, delayBefore: 0.6 },
        { type: 'necromancer', count: 3, spacing: 1.2, delayBefore: 0.4 },
      ],
      clearBonus: 130,
    },
    {
      index: 7,
      title: 'Wyrmflight & Juggernauts',
      preview: '3× CRIMSON DRAGON, 5× Bone Juggernaut (Splits!), 6× Cinder Drake, 6× Shadow Archer',
      groups: [
        { type: 'dragon', count: 3, spacing: 2.4 },
        { type: 'juggernaut', count: 5, spacing: 1.45, delayBefore: 0.6 },
        { type: 'cinderdrake', count: 6, spacing: 0.82, delayBefore: 0.6 },
        { type: 'shadowarcher', count: 6, spacing: 0.64, delayBefore: 0.5 },
        { type: 'necromancer', count: 4, spacing: 1.1, delayBefore: 0.4 },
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
      clearBonus: 80,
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
      clearBonus: 95,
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
      clearBonus: 110,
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
      clearBonus: 110,
    },
    {
      index: 5,
      title: 'Obsidian Rampage',
      preview: '8× Berserker, 5× Gargoyle, 4× Minotaur, 3× Necromancer (3 Lanes)',
      groups: [
        { type: 'berserker', count: 8, spacing: 0.72 },
        { type: 'gargoyle', count: 5, spacing: 0.92, delayBefore: 0.6 },
        { type: 'minotaur', count: 4, spacing: 1.35, delayBefore: 0.7 },
        { type: 'necromancer', count: 3, spacing: 1.2, delayBefore: 0.5 },
      ],
      clearBonus: 125,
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
      clearBonus: 155,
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
      clearBonus: 175,
    },
    {
      index: 8,
      title: 'Citadel Apocalypse',
      preview: '5× Crimson Dragon, 6× Bone Juggernaut, 8× Spellbreaker, 8× Cinder Drake, 8× Shadow Archer',
      groups: [
        { type: 'dragon', count: 5, spacing: 1.85 },
        { type: 'juggernaut', count: 6, spacing: 1.3, delayBefore: 0.5 },
        { type: 'spellbreaker', count: 8, spacing: 0.86, delayBefore: 0.5 },
        { type: 'cinderdrake', count: 8, spacing: 0.72, delayBefore: 0.5 },
        { type: 'shadowarcher', count: 8, spacing: 0.56, delayBefore: 0.4 },
        { type: 'necromancer', count: 5, spacing: 0.95, delayBefore: 0.4 },
      ],
      clearBonus: 200,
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
      clearBonus: 230,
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
  sunken_dunes: [
    {
      index: 1,
      title: 'Sandstorm Skirmishers',
      preview: '16× Venom Spider, 12× Goblin Raider, 6× Orc across 3 desert caves',
      groups: [
        { type: 'spider', count: 16, spacing: 0.52 },
        { type: 'goblin', count: 12, spacing: 0.62, delayBefore: 0.8 },
        { type: 'orc', count: 6, spacing: 0.9, delayBefore: 0.7 },
      ],
      clearBonus: 95,
    },
    {
      index: 2,
      title: 'Dune Raiders',
      preview: '12× Orc Brute, 14× Venom Spider, 4× Orc Shaman',
      groups: [
        { type: 'orc', count: 12, spacing: 0.8 },
        { type: 'spider', count: 14, spacing: 0.48, delayBefore: 0.6 },
        { type: 'shaman', count: 4, spacing: 1.25, delayBefore: 0.5 },
      ],
      clearBonus: 115,
    },
    {
      index: 3,
      title: 'Mirage Wing Assault',
      preview: '10× Orc Brute, 8× Bat Rider, 6× Cinder Drake (Fire Res), 5× Gargoyle',
      groups: [
        { type: 'orc', count: 10, spacing: 0.78 },
        { type: 'bat', count: 8, spacing: 0.78, delayBefore: 0.6 },
        { type: 'cinderdrake', count: 6, spacing: 0.96, delayBefore: 0.6 },
        { type: 'gargoyle', count: 5, spacing: 1.05, delayBefore: 0.6 },
      ],
      clearBonus: 135,
    },
    {
      index: 4,
      title: 'Sun-Forged Phalanx',
      preview: '12× Armored Knight, 8× Minotaur Warlord, 5× Orc Shaman',
      groups: [
        { type: 'knight', count: 12, spacing: 0.82 },
        { type: 'minotaur', count: 8, spacing: 1.1, delayBefore: 0.7 },
        { type: 'shaman', count: 5, spacing: 1.15, delayBefore: 0.5 },
      ],
      clearBonus: 155,
    },
    {
      index: 5,
      title: 'Canyon Ambush',
      preview: '10× Berserker, 5× Runic Spellbreaker, 5× Shadow Archer, 3× Necromancer',
      groups: [
        { type: 'berserker', count: 10, spacing: 0.65 },
        { type: 'spellbreaker', count: 5, spacing: 1.15, delayBefore: 0.7 },
        { type: 'shadowarcher', count: 5, spacing: 0.85, delayBefore: 0.6 },
        { type: 'necromancer', count: 3, spacing: 1.3, delayBefore: 0.5 },
      ],
      clearBonus: 175,
    },
    {
      index: 6,
      title: 'Desert Wyrm Flight',
      preview: '3× Crimson Dragon (Air!), 6× Bone Juggernaut, 6× Death Knight',
      groups: [
        { type: 'dragon', count: 3, spacing: 2.3 },
        { type: 'juggernaut', count: 6, spacing: 1.4, laneIndex: 0, delayBefore: 0.6 },
        { type: 'deathknight', count: 6, spacing: 1.2, laneIndex: 1, delayBefore: 0.6 },
        { type: 'minotaur', count: 6, spacing: 1.2, laneIndex: 2, delayBefore: 0.6 },
      ],
      clearBonus: 195,
    },
    {
      index: 7,
      title: 'Obsidian Caravan',
      preview: '7× Cinder Drake, 6× Death Knight, 6× Spellbreaker, 4× Necromancer',
      groups: [
        { type: 'cinderdrake', count: 7, spacing: 0.78 },
        { type: 'deathknight', count: 6, spacing: 1.05, delayBefore: 0.6 },
        { type: 'spellbreaker', count: 6, spacing: 0.95, delayBefore: 0.5 },
        { type: 'necromancer', count: 4, spacing: 1.05, delayBefore: 0.4 },
      ],
      clearBonus: 240,
    },
    {
      index: 8,
      title: 'Scorched Cataclysm',
      preview: '3× Crimson Dragon, 5× Bone Juggernaut, 7× Gargoyle, 4× Necromancer',
      groups: [
        { type: 'dragon', count: 3, spacing: 2.15 },
        { type: 'juggernaut', count: 5, spacing: 1.35, delayBefore: 0.6 },
        { type: 'gargoyle', count: 7, spacing: 0.72, delayBefore: 0.5 },
        { type: 'necromancer', count: 4, spacing: 1.0, delayBefore: 0.4 },
      ],
      clearBonus: 270,
    },
    {
      index: 9,
      title: 'Sands of Ruin',
      preview: '5× Crimson Dragon, 7× Death Knight, 7× Minotaur, 7× Spellbreaker, 8× Shadow Archer',
      groups: [
        { type: 'shadowarcher', count: 8, spacing: 0.52 },
        { type: 'dragon', count: 5, spacing: 1.85, delayBefore: 0.6 },
        { type: 'deathknight', count: 7, spacing: 0.98, delayBefore: 0.5 },
        { type: 'minotaur', count: 7, spacing: 0.98, delayBefore: 0.5 },
        { type: 'spellbreaker', count: 7, spacing: 0.9, delayBefore: 0.4 },
      ],
      clearBonus: 300,
    },
    {
      index: 10,
      title: 'Wrath of the Sunscorch Titans',
      preview: 'BOSSES: Magma Golem + Crimson Elder Dragon + 4× Juggernaut & 5× Death Knight',
      groups: [
        { type: 'golem', count: 1, spacing: 2.0, laneIndex: 0 },
        { type: 'elderdragon', count: 1, spacing: 2.0, laneIndex: 1, delayBefore: 1.4 },
        { type: 'juggernaut', count: 4, spacing: 1.35, laneIndex: 2, delayBefore: 0.7 },
        { type: 'deathknight', count: 5, spacing: 1.05, delayBefore: 0.6 },
        { type: 'necromancer', count: 4, spacing: 1.1, delayBefore: 0.5 },
      ],
      clearBonus: 360,
    },
  ],
  stormspire: [
    {
      index: 1,
      title: 'Four-Gate Tempest',
      preview: '14× Goblin Raider, 12× Venom Spider, 6× Orc across ALL 4 CAVES!',
      groups: [
        { type: 'goblin', count: 14, spacing: 0.56 },
        { type: 'spider', count: 12, spacing: 0.56, delayBefore: 0.8 },
        { type: 'orc', count: 6, spacing: 0.95, delayBefore: 0.8 },
      ],
      clearBonus: 120,
    },
    {
      index: 2,
      title: 'Thunderhead Vanguard',
      preview: '10× Orc, 8× Shadow Archer, 7× Berserker, 3× Orc Shaman (4 Lanes)',
      groups: [
        { type: 'orc', count: 10, spacing: 0.82 },
        { type: 'shadowarcher', count: 8, spacing: 0.75, delayBefore: 0.7 },
        { type: 'berserker', count: 7, spacing: 0.72, delayBefore: 0.6 },
        { type: 'shaman', count: 3, spacing: 1.3, delayBefore: 0.5 },
      ],
      clearBonus: 145,
    },
    {
      index: 3,
      title: 'Gale-Wing Swarm',
      preview: '9× Bat Rider, 6× Dread Gargoyle, 5× Cinder Drake, 6× Armored Knight',
      groups: [
        { type: 'bat', count: 9, spacing: 0.72 },
        { type: 'gargoyle', count: 6, spacing: 0.92, delayBefore: 0.6 },
        { type: 'cinderdrake', count: 5, spacing: 0.96, delayBefore: 0.6 },
        { type: 'knight', count: 6, spacing: 1.05, delayBefore: 0.6 },
      ],
      clearBonus: 170,
    },
    {
      index: 4,
      title: 'Sanctum Breakers',
      preview: '6× Runic Spellbreaker, 6× Minotaur, 4× Bone Juggernaut, 3× Necromancer',
      groups: [
        { type: 'spellbreaker', count: 6, spacing: 1.05 },
        { type: 'minotaur', count: 6, spacing: 1.15, delayBefore: 0.7 },
        { type: 'juggernaut', count: 4, spacing: 1.45, delayBefore: 0.7 },
        { type: 'necromancer', count: 3, spacing: 1.25, delayBefore: 0.5 },
      ],
      clearBonus: 195,
    },
    {
      index: 5,
      title: 'Lightning Siege',
      preview: '3× Crimson Dragon, 8× Armored Knight, 10× Berserker, 4× Necromancer',
      groups: [
        { type: 'berserker', count: 10, spacing: 0.56 },
        { type: 'dragon', count: 3, spacing: 2.3, delayBefore: 0.8 },
        { type: 'knight', count: 8, spacing: 0.92, delayBefore: 0.6 },
        { type: 'necromancer', count: 4, spacing: 1.1, delayBefore: 0.5 },
      ],
      clearBonus: 225,
    },
    {
      index: 6,
      title: 'Tempest Dreadknights',
      preview: '6× Death Knight, 5× Bone Juggernaut, 6× Spellbreaker, 7× Cinder Drake',
      groups: [
        { type: 'deathknight', count: 6, spacing: 1.08, laneIndex: 0 },
        { type: 'juggernaut', count: 5, spacing: 1.35, laneIndex: 1, delayBefore: 0.6 },
        { type: 'spellbreaker', count: 6, spacing: 0.92, laneIndex: 2, delayBefore: 0.6 },
        { type: 'cinderdrake', count: 7, spacing: 0.82, laneIndex: 3, delayBefore: 0.6 },
      ],
      clearBonus: 255,
    },
    {
      index: 7,
      title: 'Skyfire Convergence',
      preview: '4× Crimson Dragon, 8× Gargoyle, 8× Shadow Archer, 6× Death Knight',
      groups: [
        { type: 'dragon', count: 4, spacing: 2.0 },
        { type: 'gargoyle', count: 8, spacing: 0.68, delayBefore: 0.6 },
        { type: 'shadowarcher', count: 8, spacing: 0.62, delayBefore: 0.5 },
        { type: 'deathknight', count: 6, spacing: 1.0, delayBefore: 0.5 },
        { type: 'necromancer', count: 4, spacing: 1.05, delayBefore: 0.4 },
      ],
      clearBonus: 285,
    },
    {
      index: 8,
      title: 'Sanctum Reckoning',
      preview: 'BOSS: Magma Golem + 4× Crimson Dragon, 5× Bone Juggernaut, 6× Spellbreaker',
      groups: [
        { type: 'golem', count: 1, spacing: 2.0, laneIndex: 1 },
        { type: 'dragon', count: 4, spacing: 1.95, delayBefore: 0.8 },
        { type: 'juggernaut', count: 5, spacing: 1.25, delayBefore: 0.6 },
        { type: 'spellbreaker', count: 6, spacing: 0.9, delayBefore: 0.5 },
        { type: 'necromancer', count: 4, spacing: 1.05, delayBefore: 0.4 },
      ],
      clearBonus: 320,
    },
    {
      index: 9,
      title: "Stormlord's Armada",
      preview: 'BOSS: Crimson Elder Dragon + 4× Crimson Dragon, 6× Death Knight, 6× Minotaur',
      groups: [
        { type: 'elderdragon', count: 1, spacing: 2.0, laneIndex: 2 },
        { type: 'dragon', count: 4, spacing: 1.85, delayBefore: 0.8 },
        { type: 'deathknight', count: 6, spacing: 0.98, delayBefore: 0.6 },
        { type: 'minotaur', count: 6, spacing: 0.98, delayBefore: 0.5 },
        { type: 'shadowarcher', count: 8, spacing: 0.55, delayBefore: 0.4 },
      ],
      clearBonus: 360,
    },
    {
      index: 10,
      title: 'Apocalypse of the Stormspire',
      preview: 'APEX CATACLYSM: Abyssal Void Dragon + Crimson Elder Dragon + 4× Crimson Dragon, 5× Juggernaut, 6× Death Knight',
      groups: [
        { type: 'voiddragon', count: 1, spacing: 2.0, laneIndex: 0 },
        { type: 'elderdragon', count: 1, spacing: 2.0, laneIndex: 3, delayBefore: 1.4 },
        { type: 'dragon', count: 4, spacing: 1.95, delayBefore: 0.9 },
        { type: 'juggernaut', count: 5, spacing: 1.2, delayBefore: 0.7 },
        { type: 'deathknight', count: 6, spacing: 0.98, delayBefore: 0.6 },
        { type: 'spellbreaker', count: 6, spacing: 0.9, delayBefore: 0.5 },
        { type: 'necromancer', count: 4, spacing: 1.0, delayBefore: 0.5 },
      ],
      clearBonus: 420,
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
