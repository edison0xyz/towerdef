import type {
  ArcherSpecialization,
  ArtillerySpecialization,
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
  TowerLevelStats,
  TowerSpecialization,
  TowerSpecializationDef,
  TowerType,
  WaveDefinition,
} from './types.ts';

export const GAME_VERSION = '3.2.0';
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
    version: '3.2.0',
    date: '2026-12-08',
    title: 'Performance Overhaul, Elemental Tower Combos, Adaptive Music & New Title Art',
    tags: ['VFX', 'BALANCE', 'UI'],
    changes: [
      'Packed all 88 active game sprites into a single extruded 2048×2048 WebGL texture atlas (cutting ~88 HTTP fetches and WebGL texture binds to 1) with immutable CDN cache headers.',
      'Replaced per-hit CanvasTexture damage uploads with a pre-baked HiDPI glyph atlas, moved projectiles/blood/scorches/sparks onto a pooled VFX sprite batch, added a 128px spatial hash grid for large Rampage waves, and dirty-checked HUD redraws.',
      'Added Elemental Tower Combos: SHATTER (Physical/Explosive on Frozen = +14% brittle dmg), THERMAL SHOCK (Fire + Frost = +10% steam burst & armor shred), and SUPERCONDUCT (Mage Lightning on Chilled/Frozen = +12% dmg + conductive arc to a nearby foe).',
      'Expanded tower targeting modes with Weakest and Last (alongside First, Strongest, Closest), added sub-stepped 3x game speed, and added optional Auto-Next Wave.',
      'Built an adaptive layered medieval soundtrack (Calm → Combat → Boss/Rampage) with Master/Music/SFX mixer buses, automatic ducking under Ultimates & Boss kills, real-time micro hit-stop, zoom punch, Screen Shake & Reduce Flashing accessibility controls, and Graphics Quality presets.',
      'Upgraded the Title & Loading screens with a new hand-painted Heraldic Crest logo, twilight fortress key art, tactical loading tips, and fixed text overflow across Difficulty, Stage, and Hero select screens.',
      'Optimized mobile, iPhone (SE through 16 Pro Max), and dual-screen / Duo landscape play with Dynamic Island & Home Indicator safe areas, pinch-to-zoom & drag-pan camera, 2-tap touch tower radial previews, dedicated Cancel & zoom controls, iOS WebAudio guards, rotate-to-landscape guidance, and dual-screen hinge companion deck.',
    ],
  },
  {
    version: '3.1.0',
    date: '2026-12-08',
    title: 'Damage Bubble Settings, Hero-Only High Stacks & Endless Lv.6+ Tower Overcharge',
    tags: ['UI', 'BALANCE', 'VFX'],
    changes: [
      'Added an in-game ⚙ Settings modal with a Damage Bubble toggle: Graphical (bold MapleStory-style), Minimal (compact & much smaller), or Disable (hidden), persisted locally.',
      'Rebalanced damage number stacking so towers and other sources cap cleanly at 3 vertical layers (never covering towers), while Hero hits continue stacking high up to 8 layers.',
      'Unlocked Endless Lv.6+ Overcharge upgrades on every tower: pay steeply escalating gold (+68% at Lv.6, ×1.52 per further level) for surging damage, skill/ultimate power, crit chance, speed, and range.',
      'Steeply scaled late-game Waves 6–10 mob HP (up to 8.6× on Wave 10), late-wave Boss HP (1.45×), and Endless Rampage HP (×1.42 per tier) alongside higher late-wave & Rampage bounties.',
    ],
  },
  {
    version: '3.0.0',
    date: '2026-12-08',
    title: 'Standardized Lv.1–5 Tower Progression, Lv.5 Ultimates & Shinobi Shadow Aura',
    tags: ['BALANCE', 'HEROES', 'VFX', 'UI'],
    changes: [
      'Buffed all three Heroes and all six towers so Standard campaign clears feel punchy and rewarding, while Intermediate and Hell remain true tactical tests.',
      'Renamed Kage to Shinobi and added a Lv.5+ Map-Wide Shadow Tempo Aura that boosts Critical Rate and Attack Speed for every tower on the map (including Mages).',
      'Standardized every tower to a unified 5-level progression: Lv.1 Basic + 7s Secondary Skill (Artillery: Stone basic + 5s Long-Range Catapult; Mage: single-target basic + 7s Thunder Spear), Lv.2 faster attacks & 6s Secondary, Lv.3 major basic upgrade / branch choice & 5s Secondary, Lv.4 stronger attacks & +2 chain/bounce jumps, and Lv.5 10s Ultimate Skill.',
      'Added Lv.3 branch choices for Archer (Rapid Crossbow vs 5-Arrow Volley Bow), Artillery (Machine Cannon vs Siege Tank Cannon with AoE burn & stun), and Fire/Hydra (Tri-Head Hydra vs Explosion Cannon), plus automatic Lv.3 chain/bounce upgrades for Mage (1 → 3 → 5) and Ice (1 → 3 → 5).',
      'Added Fire burn damage-over-time scaling from 3s at Lv.1–2 to 4s at Lv.3 and 5s at Lv.4–5.',
      'Added grand Lv.5 Ultimates (10s cooldown) with full custom animations and Web Audio sound effects: Mage Lightning Storm (3s AoE storm), Ice Avalanche (giant rolling snowball line with 1s freeze), Archer Rain of Arrows (wide AoE volley), Fire Inferno (map-wide fire ring + 20 firebolts chaining up to 3 enemies with 5s burn), Artillery Carpet Bombardment (6-shell stun barrage), and Barracks Royal Charge (golden shockwave stun & full squad heal).',
    ],
  },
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
export const WAVE_HP_MULTIPLIERS = [0.86, 1.0, 1.2, 1.408, 1.697, 2.063, 2.549, 3.165, 6.4, 8.6] as const;

export function getWaveHpMultiplier(waveNumber: number): number {
  if (waveNumber <= 0) return 1.0;
  if (waveNumber <= WAVE_HP_MULTIPLIERS.length) {
    return WAVE_HP_MULTIPLIERS[waveNumber - 1];
  }
  const extra = waveNumber - WAVE_HP_MULTIPLIERS.length;
  return WAVE_HP_MULTIPLIERS[WAVE_HP_MULTIPLIERS.length - 1] * Math.pow(1.42, extra);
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

// Shinobi Lv.5+ Map-Wide Shadow Tempo Aura (boosts Crit Rate & Attack Speed of ALL towers including Mages!)
export const SHINOBI_AURA_UNLOCK_LEVEL = 5;
export const SHINOBI_AURA_COOLDOWN = 10.0;
export const SHINOBI_AURA_DURATION = 15.0;

export function getShinobiCritBonus(level: number): number {
  if (level < SHINOBI_AURA_UNLOCK_LEVEL) return 0;
  if (level >= 10) return 0.25;
  return Number((0.05 + (level - 5) * 0.04).toFixed(2));
}

export function getShinobiSpeedBonus(level: number): number {
  if (level < SHINOBI_AURA_UNLOCK_LEVEL) return 0;
  if (level >= 10) return 0.3;
  return Number((0.08 + (level - 5) * 0.044).toFixed(2));
}

// Shinobi Lv.6–10 Shadow Partner damage fraction (-40% / -35% / -30% / -20% / -10%)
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

// Buffed Hero scaling: punchy, responsive frontline & ranged carries across all 3 Heroes!
export const HERO_LEVEL_STATS = [
  { maxHp: 42000, damage: 3600, armor: 0.36, critChance: 0.14, cleaveDamage: 10600, xpToNext: 320 },
  { maxHp: 54000, damage: 4900, armor: 0.4, critChance: 0.17, cleaveDamage: 14600, xpToNext: 540 },
  { maxHp: 68000, damage: 6450, armor: 0.44, critChance: 0.2, cleaveDamage: 19600, xpToNext: 800 },
  { maxHp: 84000, damage: 8250, armor: 0.48, critChance: 0.23, cleaveDamage: 25400, xpToNext: 1120 },
  { maxHp: 102000, damage: 10300, armor: 0.52, critChance: 0.26, cleaveDamage: 32000, xpToNext: 1480 },
  { maxHp: 124000, damage: 12500, armor: 0.56, critChance: 0.29, cleaveDamage: 39600, xpToNext: 1900 },
  { maxHp: 148000, damage: 14900, armor: 0.6, critChance: 0.32, cleaveDamage: 47800, xpToNext: 2360 },
  { maxHp: 174000, damage: 17500, armor: 0.63, critChance: 0.35, cleaveDamage: 56600, xpToNext: 2880 },
  { maxHp: 202000, damage: 20400, armor: 0.66, critChance: 0.38, cleaveDamage: 66200, xpToNext: 3440 },
  { maxHp: 232000, damage: 23500, armor: 0.69, critChance: 0.41, cleaveDamage: 76800, xpToNext: 4050 },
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
    name: 'Shinobi',
    title: 'Shadow Assassin',
    role: 'Shinobi',
    description: 'Fast and swift assassin moving and attacking twice as fast as a warrior. At Lv. 5, empowers every tower on the map (including Mages) with bonus crit rate and attack speed.',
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
    hpMult: 0.72,
    dmgMult: 0.52,
    armorOffset: -0.14,
    critBonus: 0.1,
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
    description: '20 lives · Standard enemies',
    lives: 20,
    hpMult: 1.0,
    speedMult: 1.0,
    scoreMult: 1.0,
    color: '#6ee787',
  },
  veteran: {
    id: 'veteran',
    name: 'Intermediate',
    description: '15 lives · Tougher & faster · +35% score',
    lives: 15,
    hpMult: 1.56,
    speedMult: 1.1,
    scoreMult: 1.35,
    color: '#ffb74d',
  },
  heroic: {
    id: 'heroic',
    name: 'Hell',
    description: '10 lives · Brutal & relentless · +80% score',
    lives: 10,
    hpMult: 2.35,
    speedMult: 1.18,
    scoreMult: 1.8,
    color: '#ff6b6b',
  },
};

export const DIFFICULTY_ORDER: DifficultyId[] = ['normal', 'veteran', 'heroic'];

interface EnemyDifficulty {
  readonly hpMult: number;
  readonly speedMult: number;
  readonly lateHpMult?: number;
  readonly bossHpMult?: number;
  readonly finaleBossSpeedMult?: number;
  readonly finaleBossProtection?: number;
  readonly woundedBossLeakCost?: number;
  readonly enemyOverrides?: Partial<Record<EnemyType, Partial<Pick<EnemyDefinition, 'maxHp' | 'armor'>>>>;
}

const CAMPAIGN_ENEMY_DIFFICULTY: Record<MapId, Record<DifficultyId, EnemyDifficulty>> = {
  highlands: {
    normal: { hpMult: 1.72, speedMult: 1.035, lateHpMult: 1.33 },
    veteran: { hpMult: 2.35, speedMult: 1.1 },
    heroic: { hpMult: 3.724, speedMult: 1.18 },
  },
  frostpeak: {
    normal: { hpMult: 1.67, speedMult: 1.025, lateHpMult: 1.1, bossHpMult: 1.1 },
    veteran: { hpMult: 1.85, speedMult: 1.1 },
    heroic: { hpMult: 2.20985, speedMult: 1.14425 },
  },
  caldera: {
    normal: { hpMult: 1.6758, speedMult: 1.06746075, lateHpMult: 1.11, bossHpMult: 1.1 },
    veteran: { hpMult: 1.94, speedMult: 1.1 },
    heroic: { hpMult: 2.277, speedMult: 1.18 },
  },
  shadowmire: {
    normal: {
      hpMult: 1.38, speedMult: 1, lateHpMult: 1.05, bossHpMult: 1.1,
      finaleBossSpeedMult: 2.3575, finaleBossProtection: 0.83, woundedBossLeakCost: 5,
    },
    veteran: { hpMult: 1.56, speedMult: 1.1 },
    heroic: { hpMult: 2.0705, speedMult: 1.15 },
  },
  citadel: {
    normal: {
      hpMult: 1.20681, speedMult: 1.05039, lateHpMult: 1.006, bossHpMult: 1.006,
      finaleBossSpeedMult: 2.052, finaleBossProtection: 0.34, woundedBossLeakCost: 5,
    },
    veteran: { hpMult: 1.2177, speedMult: 1.08 },
    heroic: { hpMult: 1.48, speedMult: 1.13 },
  },
  sunken_dunes: {
    normal: {
      hpMult: 1.3, speedMult: 1.035, lateHpMult: 1.3, bossHpMult: 1.38,
      finaleBossSpeedMult: 2.128, finaleBossProtection: 0.75, woundedBossLeakCost: 4,
      enemyOverrides: { juggernaut: { maxHp: 106480, armor: 0.79 }, deathknight: { armor: 0.6 } },
    },
    veteran: { hpMult: 1.42, speedMult: 1.0638, lateHpMult: 1.22, bossHpMult: 1.33 },
    heroic: { hpMult: 1.64, speedMult: 1.13565, lateHpMult: 1.12, bossHpMult: 1.2 },
  },
  stormspire: {
    normal: {
      hpMult: 1.1809, speedMult: 1.035, lateHpMult: 1.205, bossHpMult: 1.065,
      finaleBossSpeedMult: 1.4, finaleBossProtection: 0.28, woundedBossLeakCost: 3,
    },
    veteran: { hpMult: 1.24, speedMult: 1.09, lateHpMult: 1.19, bossHpMult: 1.04 },
    heroic: { hpMult: 1.48, speedMult: 1.13, lateHpMult: 1.08, bossHpMult: 1.02 },
  },
};

export function getCampaignEnemyDifficulty(mapId: MapId, difficulty: DifficultyId): EnemyDifficulty {
  return CAMPAIGN_ENEMY_DIFFICULTY[mapId][difficulty];
}

export function getCampaignEnemyHpMultiplier(mapId: MapId, difficulty: DifficultyId, wave: number, isBoss: boolean): number {
  const tuning = getCampaignEnemyDifficulty(mapId, difficulty);
  if (isBoss) return tuning.hpMult * (tuning.bossHpMult ?? 1) * (wave >= 8 ? 1.45 : 1);
  const lateProgress = Math.max(0, Math.min(1, (wave - 5) / 5));
  const lateMult = 1 + lateProgress * ((tuning.lateHpMult ?? 1) - 1);
  return getWaveHpMultiplier(wave) * tuning.hpMult * lateMult;
}

export const TOWER_DEFS: Record<TowerType, TowerDefinition> = {
  archer: {
    type: 'archer',
    name: 'Archer Tower',
    shortName: 'Archer',
    description: 'Long-range shooter with Windblast knockback. Branches at Lv. 3 into Rapid Crossbow or 5-Arrow Volley.',
    damageType: 'physical',
    accentColor: 0x62b850,
    canHitFlying: true,
    levels: [
      {
        cost: 70,
        damage: 1320,
        fireRate: 1.28,
        range: 258,
        critChance: 0.1,
        projectileSpeed: 600,
        spellName: 'Windblast',
        spellCooldown: 7.0,
        spellDamage: 1700,
        knockbackCooldown: 7.0,
        knockbackMaxTargets: 3,
        knockbackDistance: 60,
      },
      {
        cost: 110,
        damage: 2000,
        fireRate: 1.48,
        range: 285,
        critChance: 0.14,
        projectileSpeed: 660,
        spellName: 'Windblast',
        spellCooldown: 6.0,
        spellDamage: 2700,
        knockbackCooldown: 6.0,
        knockbackMaxTargets: 4,
        knockbackDistance: 72,
      },
    ],
  },
  barracks: {
    type: 'barracks',
    name: 'Barracks',
    shortName: 'Barracks',
    description: 'Deploys squads of soldiers with wide rally range to block ground enemies and rally with Warhorn.',
    lv3Name: 'Knight Garrison',
    lv3Description: 'Trains 6 armored Knights with a faster 5s Warhorn Rally.',
    lv4Name: 'Paladin Keep',
    lv4Description: 'Trains 8 armored Paladins with stronger armor and a heavier Warhorn Rally.',
    lv5Name: 'Imperial Vanguard',
    lv5Description: 'Trains 10 elite Champions and unleashes Royal Charge every 10s to stun foes and heal the squad.',
    damageType: 'physical',
    accentColor: 0x3b82f6,
    canHitFlying: false,
    levels: [
      {
        cost: 70,
        damage: 420,
        fireRate: 0,
        range: 330,
        critChance: 0.1,
        soldierCount: 2,
        soldierHp: 9000,
        soldierDamage: 420,
        soldierArmor: 0.18,
        soldierAttackRate: 1.05,
        respawnTime: 9.5,
        spellName: 'Warhorn Rally',
        spellCooldown: 7.0,
        spellDamage: 1400,
        spellRadius: 100,
        spellHealFraction: 0.25,
        spellBuffDuration: 2.8,
      },
      {
        cost: 105,
        damage: 620,
        fireRate: 0,
        range: 365,
        critChance: 0.14,
        soldierCount: 4,
        soldierHp: 12800,
        soldierDamage: 620,
        soldierArmor: 0.28,
        soldierAttackRate: 1.15,
        respawnTime: 9.0,
        spellName: 'Warhorn Rally',
        spellCooldown: 6.0,
        spellDamage: 2400,
        spellRadius: 112,
        spellHealFraction: 0.32,
        spellBuffDuration: 3.2,
      },
      {
        cost: 160,
        damage: 860,
        fireRate: 0,
        range: 400,
        critChance: 0.18,
        soldierCount: 6,
        soldierHp: 17800,
        soldierDamage: 860,
        soldierArmor: 0.38,
        soldierAttackRate: 1.25,
        respawnTime: 8.5,
        spellName: 'Warhorn Rally',
        spellCooldown: 5.0,
        spellDamage: 3600,
        spellRadius: 125,
        spellHealFraction: 0.38,
        spellBuffDuration: 3.6,
      },
      {
        cost: 230,
        damage: 1200,
        fireRate: 0,
        range: 440,
        critChance: 0.22,
        soldierCount: 8,
        soldierHp: 24500,
        soldierDamage: 1200,
        soldierArmor: 0.48,
        soldierAttackRate: 1.38,
        respawnTime: 7.8,
        spellName: 'Warhorn Rally',
        spellCooldown: 5.0,
        spellDamage: 5200,
        spellRadius: 138,
        spellHealFraction: 0.45,
        spellBuffDuration: 4.0,
      },
      {
        cost: 330,
        damage: 1650,
        fireRate: 0,
        range: 480,
        critChance: 0.27,
        soldierCount: 10,
        soldierHp: 34000,
        soldierDamage: 1650,
        soldierArmor: 0.58,
        soldierAttackRate: 1.52,
        respawnTime: 7.2,
        spellName: 'Warhorn Rally',
        spellCooldown: 5.0,
        spellDamage: 7200,
        spellRadius: 150,
        spellHealFraction: 0.5,
        spellBuffDuration: 4.4,
        ultimateName: 'Royal Charge',
        ultimateDescription: 'Golden cavalry shockwave dealing heavy AoE damage, stunning foes for 1.2s, and fully healing all 10 soldiers.',
        ultimateCooldown: 10.0,
        ultimateDamage: 12500,
        ultimateRadius: 170,
        ultimateDuration: 1.2,
      },
    ],
  },
  ice: {
    type: 'ice',
    name: 'Ice Tower',
    shortName: 'Ice',
    description: 'Fires Frost Bolts and casts freezing Frost Nova. Bolts bounce to 3 enemies at Lv. 3 and 5 enemies at Lv. 4+.',
    lv3Name: 'Frostspire',
    lv3Description: 'Frost Bolt bounces to up to 3 enemies, slowing each one, with a faster 5s Frost Nova.',
    lv4Name: 'Glacial Sovereign',
    lv4Description: 'Faster Frost Bolts bounce +2 more enemies (5 total) with deeper freezes.',
    lv5Name: 'Absolute Zero',
    lv5Description: '5-enemy bouncing Frost Bolts plus Avalanche Ultimate every 10s, rolling a giant snowball that freezes for 1s.',
    damageType: 'frost',
    accentColor: 0x4cc9f0,
    canHitFlying: true,
    levels: [
      {
        cost: 80,
        damage: 1100,
        fireRate: 1 / 7,
        range: 185,
        critChance: 0.1,
        freezeDuration: 1.4,
        slowFactor: 0.42,
        slowDuration: 3.3,
        icicleDamage: 950,
        icicleFireRate: 0.85,
        icicleTargetCount: 1,
        bounceCount: 0,
        projectileSpeed: 580,
        spellName: 'Frost Nova',
        spellCooldown: 7.0,
      },
      {
        cost: 115,
        damage: 1700,
        fireRate: 1 / 6,
        range: 200,
        critChance: 0.14,
        freezeDuration: 1.55,
        slowFactor: 0.5,
        slowDuration: 3.8,
        icicleDamage: 1450,
        icicleFireRate: 0.96,
        icicleTargetCount: 1,
        bounceCount: 0,
        projectileSpeed: 620,
        spellName: 'Frost Nova',
        spellCooldown: 6.0,
      },
      {
        cost: 170,
        damage: 2400,
        fireRate: 1 / 5,
        range: 215,
        critChance: 0.18,
        freezeDuration: 1.7,
        slowFactor: 0.58,
        slowDuration: 4.4,
        icicleDamage: 1850,
        icicleFireRate: 1.08,
        icicleTargetCount: 1,
        bounceCount: 2, // 1 + 2 = 3 enemies total
        bounceRadius: 155,
        bounceDamageMult: 0.84,
        projectileSpeed: 680,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
      },
      {
        cost: 245,
        damage: 3300,
        fireRate: 1 / 5,
        range: 232,
        critChance: 0.22,
        freezeDuration: 1.9,
        slowFactor: 0.64,
        slowDuration: 4.9,
        icicleDamage: 2450,
        icicleFireRate: 1.2,
        icicleTargetCount: 1,
        bounceCount: 4, // +2 jumps -> 5 enemies total
        bounceRadius: 170,
        bounceDamageMult: 0.86,
        projectileSpeed: 730,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
      },
      {
        cost: 350,
        damage: 4300,
        fireRate: 1 / 5,
        range: 248,
        critChance: 0.27,
        freezeDuration: 2.1,
        slowFactor: 0.7,
        slowDuration: 5.4,
        icicleDamage: 3200,
        icicleFireRate: 1.32,
        icicleTargetCount: 1,
        bounceCount: 4,
        bounceRadius: 185,
        bounceDamageMult: 0.88,
        projectileSpeed: 780,
        spellName: 'Frost Nova',
        spellCooldown: 5.0,
        ultimateName: 'Avalanche',
        ultimateDescription: 'Rolls a giant snowball along a line of fire, crushing enemies and freezing everyone hit for 1s.',
        ultimateCooldown: 10.0,
        ultimateDamage: 12500,
        ultimateRadius: 70,
        ultimateDuration: 1.0,
      },
    ],
  },
  mage: {
    type: 'mage',
    name: 'Mage Tower',
    shortName: 'Mage',
    description: 'Armor-piercing lightning mage with Thunder Spear. Gains 3-target Chain Lightning at Lv. 3 and 5-target at Lv. 4+.',
    lv3Name: 'Chain Arcanist',
    lv3Description: 'Basic lightning now jumps across 3 enemies, paired with a faster 5s Thunder Spear.',
    lv4Name: 'Storm Archmage',
    lv4Description: 'Faster armor-piercing bolts chain +2 more enemies (5 total) with heavier Thunder Spears.',
    lv5Name: 'Tempest Overlord',
    lv5Description: '5-enemy Chain Lightning plus Lightning Storm Ultimate every 10s, striking a large AoE for 3 seconds.',
    damageType: 'magic',
    accentColor: 0xb166f2,
    canHitFlying: true,
    levels: [
      {
        cost: 100,
        damage: 2650,
        fireRate: 0.76,
        range: 192,
        critChance: 0.1,
        chainCount: 1, // Lv.1-2 single target only
        chainRadius: 130,
        chainFalloff: 0.62,
        stunChance: 0.1,
        stunDuration: 0.85,
        spellName: 'Thunder Spear',
        spellCooldown: 7.0,
        spellDamage: 5600,
        spellStunDuration: 0.7,
      },
      {
        cost: 135,
        damage: 4100,
        fireRate: 0.86,
        range: 208,
        critChance: 0.14,
        chainCount: 1, // Lv.1-2 single target only
        chainRadius: 138,
        chainFalloff: 0.62,
        stunChance: 0.1,
        stunDuration: 0.9,
        spellName: 'Thunder Spear',
        spellCooldown: 6.0,
        spellDamage: 8600,
        spellStunDuration: 0.85,
      },
      {
        cost: 190,
        damage: 4800,
        fireRate: 0.95,
        range: 224,
        critChance: 0.18,
        chainCount: 3, // Lv.3 bounces to 3 enemies!
        chainRadius: 150,
        chainFalloff: 0.62,
        stunChance: 0.1,
        stunDuration: 0.95,
        spellName: 'Thunder Spear',
        spellCooldown: 5.0,
        spellDamage: 12200,
        spellStunDuration: 1.0,
      },
      {
        cost: 270,
        damage: 6700,
        fireRate: 1.04,
        range: 240,
        critChance: 0.23,
        chainCount: 5, // Lv.4 jumps +2 more enemies (5 total)!
        chainRadius: 165,
        chainFalloff: 0.65,
        stunChance: 0.11,
        stunDuration: 1.0,
        spellName: 'Thunder Spear',
        spellCooldown: 5.0,
        spellDamage: 17200,
        spellStunDuration: 1.15,
      },
      {
        cost: 385,
        damage: 9100,
        fireRate: 1.14,
        range: 256,
        critChance: 0.28,
        chainCount: 5,
        chainRadius: 178,
        chainFalloff: 0.68,
        stunChance: 0.12,
        stunDuration: 1.05,
        spellName: 'Thunder Spear',
        spellCooldown: 5.0,
        spellDamage: 23000,
        spellStunDuration: 1.25,
        ultimateName: 'Lightning Storm',
        ultimateDescription: 'Summons a massive 3-second thundercloud storm that continuously strikes enemies across a large AoE.',
        ultimateCooldown: 10.0,
        ultimateDamage: 3500, // per bolt every 0.28s over 3s (~10 bolts)
        ultimateRadius: 160,
        ultimateDuration: 3.0,
      },
    ],
  },
  artillery: {
    type: 'artillery',
    name: 'Artillery',
    shortName: 'Artillery',
    description: 'Throws heavy stones at mid range and fires a 5s Long-Range Catapult. Branches at Lv. 3 into Machine Cannon or Tank Cannon.',
    damageType: 'explosive',
    accentColor: 0xe88635,
    canHitFlying: false,
    levels: [
      {
        cost: 115,
        damage: 2100,
        fireRate: 0.56,
        range: 230,
        secondaryRange: 365,
        critChance: 0.1,
        splashRadius: 42,
        projectileSpeed: 400,
        spellName: 'Long-Range Catapult',
        spellCooldown: 5.0,
        spellDamage: 4600,
        spellRadius: 102,
      },
      {
        cost: 155,
        damage: 3250,
        fireRate: 0.65,
        range: 258,
        secondaryRange: 405,
        critChance: 0.14,
        splashRadius: 48,
        projectileSpeed: 440,
        spellName: 'Long-Range Catapult',
        spellCooldown: 4.5,
        spellDamage: 7200,
        spellRadius: 112,
      },
    ],
  },
  hydra: {
    type: 'hydra',
    name: 'Fire Tower',
    shortName: 'Fire',
    description: 'Hurls burning fireballs that deal burn damage over 3s (scaling to 5s at Lv. 4+). Branches at Lv. 3 into Tri-Hydra or Explosion.',
    damageType: 'fire',
    accentColor: 0xf95738,
    canHitFlying: true,
    levels: [
      {
        cost: 105,
        damage: 1500,
        fireRate: 0.82,
        range: 186,
        critChance: 0.1,
        splashRadius: 52,
        projectileSpeed: 500,
        burnDps: 560,
        burnDuration: 3.0,
        spellName: 'Flame Burst',
        spellCooldown: 7.0,
        spellDamage: 2800,
        spellRadius: 120,
      },
      {
        cost: 140,
        damage: 2350,
        fireRate: 0.92,
        range: 202,
        critChance: 0.14,
        splashRadius: 58,
        projectileSpeed: 530,
        burnDps: 900,
        burnDuration: 3.0,
        spellName: 'Flame Burst',
        spellCooldown: 6.0,
        spellDamage: 4500,
        spellRadius: 134,
      },
    ],
  },
};

export const TOWER_ORDER: TowerType[] = ['archer', 'barracks', 'ice', 'mage', 'artillery', 'hydra'];

const ARCHER_MULTISHOT_LV3: TowerLevelStats = {
  cost: 175,
  damage: 880,
  fireRate: 1.15,
  range: 332,
  critChance: 0.18,
  projectileSpeed: 730,
  multiTargetCount: 5, // Fans out 5 arrows!
  spellName: 'Windblast',
  spellCooldown: 5.0,
  spellDamage: 4000,
  knockbackCooldown: 5.0,
  knockbackMaxTargets: 5,
  knockbackDistance: 90,
};

const ARCHER_RAPID_LV3: TowerLevelStats = {
  cost: 175,
  damage: 1580,
  fireRate: 2.9,
  range: 338,
  critChance: 0.18,
  projectileSpeed: 780,
  multiTargetCount: 1,
  spellName: 'Windblast',
  spellCooldown: 5.0,
  spellDamage: 4000,
  knockbackCooldown: 5.0,
  knockbackMaxTargets: 5,
  knockbackDistance: 90,
};

export const ARCHER_SPECIALIZATIONS: Record<ArcherSpecialization, TowerSpecializationDef<ArcherSpecialization>> = {
  multishot: {
    id: 'multishot',
    name: 'Volley Bow',
    shortName: 'Volley ×5',
    description: 'Fans out 5 arrows per volley at long range with a 5s Windblast knockback.',
    accentColor: 0x34d399,
    stats: ARCHER_MULTISHOT_LV3,
    lv3Stats: ARCHER_MULTISHOT_LV3,
    lv4Name: 'Volley Marksman',
    lv4Description: 'Faster 5-arrow volleys with heavier damage and stronger Windblast knockback.',
    lv4Stats: {
      cost: 255,
      damage: 1260,
      fireRate: 1.3,
      range: 362,
      critChance: 0.23,
      projectileSpeed: 780,
      multiTargetCount: 5,
      spellName: 'Windblast',
      spellCooldown: 5.0,
      spellDamage: 5600,
      knockbackCooldown: 5.0,
      knockbackMaxTargets: 6,
      knockbackDistance: 105,
    },
    lv5Name: 'Volley Grandmaster',
    lv5Description: 'Lethal 5-arrow fan volleys plus Rain of Arrows Ultimate every 10s.',
    lv5Stats: {
      cost: 365,
      damage: 1750,
      fireRate: 1.44,
      range: 390,
      critChance: 0.28,
      projectileSpeed: 840,
      multiTargetCount: 5,
      spellName: 'Windblast',
      spellCooldown: 5.0,
      spellDamage: 7600,
      knockbackCooldown: 5.0,
      knockbackMaxTargets: 6,
      knockbackDistance: 118,
      ultimateName: 'Rain of Arrows',
      ultimateDescription: 'Unleashes a sweeping sky volley of 20 arrows dealing massive AoE physical damage.',
      ultimateCooldown: 10.0,
      ultimateDamage: 11800,
      ultimateRadius: 158,
      ultimateCount: 20,
    },
  },
  rapid: {
    id: 'rapid',
    name: 'Rapid Crossbow',
    shortName: 'Crossbow',
    description: 'Fires blistering rapid crossbow bolts at a single target with a 5s Windblast knockback.',
    accentColor: 0xf97316,
    stats: ARCHER_RAPID_LV3,
    lv3Stats: ARCHER_RAPID_LV3,
    lv4Name: 'Repeater Crossbow',
    lv4Description: 'Even faster crossbow bolts with high crit rate and stronger Windblast.',
    lv4Stats: {
      cost: 255,
      damage: 2220,
      fireRate: 3.35,
      range: 368,
      critChance: 0.23,
      projectileSpeed: 830,
      multiTargetCount: 1,
      spellName: 'Windblast',
      spellCooldown: 5.0,
      spellDamage: 5600,
      knockbackCooldown: 5.0,
      knockbackMaxTargets: 6,
      knockbackDistance: 105,
    },
    lv5Name: 'Gatling Crossbow',
    lv5Description: 'Extreme single-target crossbow fire plus Rain of Arrows Ultimate every 10s.',
    lv5Stats: {
      cost: 365,
      damage: 3050,
      fireRate: 3.8,
      range: 396,
      critChance: 0.28,
      projectileSpeed: 880,
      multiTargetCount: 1,
      spellName: 'Windblast',
      spellCooldown: 5.0,
      spellDamage: 7600,
      knockbackCooldown: 5.0,
      knockbackMaxTargets: 6,
      knockbackDistance: 118,
      ultimateName: 'Rain of Arrows',
      ultimateDescription: 'Unleashes a sweeping sky volley of 18 arrows dealing massive AoE physical damage.',
      ultimateCooldown: 10.0,
      ultimateDamage: 11200,
      ultimateRadius: 152,
      ultimateCount: 18,
    },
  },
};

export const ARCHER_SPEC_ORDER: ArcherSpecialization[] = ['rapid', 'multishot'];

const ARTILLERY_MACHINE_LV3: TowerLevelStats = {
  cost: 215,
  damage: 1220,
  fireRate: 1.12,
  range: 370,
  secondaryRange: 430,
  critChance: 0.18,
  splashRadius: 30,
  projectileSpeed: 560,
  burstCount: 3,
  canHitFlying: false,
  spellName: 'Long-Range Catapult',
  spellCooldown: 4.5,
  spellDamage: 8000,
  spellRadius: 112,
};

const ARTILLERY_TANK_LV3: TowerLevelStats = {
  cost: 215,
  damage: 6800,
  fireRate: 0.48,
  range: 395,
  secondaryRange: 448,
  critChance: 0.18,
  splashRadius: 78,
  projectileSpeed: 500,
  burnDps: 1450,
  burnDuration: 3.5,
  stunDuration: 0.55,
  bounceCount: 1,
  bounceRadius: 70,
  bounceDamageMult: 0.65,
  canHitFlying: false,
  spellName: 'Long-Range Catapult',
  spellCooldown: 4.5,
  spellDamage: 8800,
  spellRadius: 116,
};

export const ARTILLERY_SPECIALIZATIONS: Record<ArtillerySpecialization, TowerSpecializationDef<ArtillerySpecialization>> = {
  machine_cannon: {
    id: 'machine_cannon',
    name: 'Machine Cannon',
    shortName: 'Machine',
    description: 'Rapid-fire 3-shot rotary cannon that shreds ground hordes, plus Long-Range Catapult.',
    accentColor: 0xf59e0b,
    stats: ARTILLERY_MACHINE_LV3,
    lv3Stats: ARTILLERY_MACHINE_LV3,
    lv4Name: 'Autocannon Battery',
    lv4Description: 'Faster, harder-hitting 3-shot rotary salvos across extreme range.',
    lv4Stats: {
      cost: 290,
      damage: 1720,
      fireRate: 1.28,
      range: 415,
      secondaryRange: 465,
      critChance: 0.23,
      splashRadius: 34,
      projectileSpeed: 600,
      burstCount: 3,
      canHitFlying: false,
      spellName: 'Long-Range Catapult',
      spellCooldown: 4.5,
      spellDamage: 11000,
      spellRadius: 120,
    },
    lv5Name: 'Dreadnought Gatling',
    lv5Description: 'Relentless rotary fire plus Carpet Bombardment Ultimate every 10s.',
    lv5Stats: {
      cost: 400,
      damage: 2350,
      fireRate: 1.44,
      range: 455,
      secondaryRange: 500,
      critChance: 0.28,
      splashRadius: 38,
      projectileSpeed: 640,
      burstCount: 3,
      canHitFlying: false,
      spellName: 'Long-Range Catapult',
      spellCooldown: 4.5,
      spellDamage: 14500,
      spellRadius: 128,
      ultimateName: 'Carpet Bombardment',
      ultimateDescription: 'Rains 6 heavy siege shells along the road, exploding with massive AoE damage, stuns, and burning craters.',
      ultimateCooldown: 10.0,
      ultimateDamage: 7600,
      ultimateRadius: 116,
      ultimateCount: 6,
      ultimateDuration: 0.85,
    },
  },
  tank_cannon: {
    id: 'tank_cannon',
    name: 'Siege Tank Cannon',
    shortName: 'Tank Cannon',
    description: 'Slower heavy tank shells with AoE blast, burn damage, stun, and road bounces.',
    accentColor: 0xea580c,
    stats: ARTILLERY_TANK_LV3,
    lv3Stats: ARTILLERY_TANK_LV3,
    lv4Name: 'Heavy Siege Tank',
    lv4Description: 'Heavier burning tank shells that bounce +2 more times along the road (3 bounces) stunning foes.',
    lv4Stats: {
      cost: 290,
      damage: 9500,
      fireRate: 0.55,
      range: 435,
      secondaryRange: 480,
      critChance: 0.23,
      splashRadius: 86,
      projectileSpeed: 540,
      burnDps: 2100,
      burnDuration: 4.2,
      stunDuration: 0.7,
      bounceCount: 3, // +2 jumps at Lv.4!
      bounceRadius: 72,
      bounceDamageMult: 0.66,
      canHitFlying: false,
      spellName: 'Long-Range Catapult',
      spellCooldown: 4.5,
      spellDamage: 12200,
      spellRadius: 124,
    },
    lv5Name: 'Titan Tank Cannon',
    lv5Description: 'Devastating 3-bounce burning tank shells plus Carpet Bombardment Ultimate every 10s.',
    lv5Stats: {
      cost: 400,
      damage: 13000,
      fireRate: 0.62,
      range: 475,
      secondaryRange: 515,
      critChance: 0.28,
      splashRadius: 96,
      projectileSpeed: 580,
      burnDps: 2850,
      burnDuration: 5.0,
      stunDuration: 0.85,
      bounceCount: 3,
      bounceRadius: 74,
      bounceDamageMult: 0.68,
      canHitFlying: false,
      spellName: 'Long-Range Catapult',
      spellCooldown: 4.5,
      spellDamage: 16200,
      spellRadius: 132,
      ultimateName: 'Carpet Bombardment',
      ultimateDescription: 'Rains 6 incendiary siege shells along the road, exploding with massive AoE damage, stuns, and lava craters.',
      ultimateCooldown: 10.0,
      ultimateDamage: 8800,
      ultimateRadius: 122,
      ultimateCount: 6,
      ultimateDuration: 0.95,
    },
  },
};

export const ARTILLERY_SPEC_ORDER: ArtillerySpecialization[] = ['machine_cannon', 'tank_cannon'];

const HYDRA_FIREBLAST_LV3: TowerLevelStats = {
  cost: 205,
  damage: 4100,
  fireRate: 0.8,
  range: 218,
  critChance: 0.18,
  splashRadius: 98,
  projectileSpeed: 510,
  burnDps: 1450,
  burnDuration: 4.0, // Scales 3s -> 4s -> 5s
  spellName: 'Flame Burst',
  spellCooldown: 5.0,
  spellDamage: 7200,
  spellRadius: 156,
};

const HYDRA_TRI_LV3: TowerLevelStats = {
  cost: 205,
  damage: 1750,
  fireRate: 0.92,
  range: 216,
  critChance: 0.18,
  splashRadius: 50,
  projectileSpeed: 550,
  burnDps: 720,
  burnDuration: 4.0, // Scales 3s -> 4s -> 5s
  independentHeads: 3,
  spellName: 'Flame Burst',
  spellCooldown: 5.0,
  spellDamage: 6200,
  spellRadius: 148,
};

export const HYDRA_SPECIALIZATIONS: Record<HydraSpecialization, TowerSpecializationDef<HydraSpecialization>> = {
  fireblast: {
    id: 'fireblast',
    name: 'Explosion Cannon',
    shortName: 'Explosion',
    description: 'Hurls huge explosive fireballs with 4s burn damage and a 5s Flame Burst.',
    accentColor: 0xff5a1f,
    stats: HYDRA_FIREBLAST_LV3,
    lv3Stats: HYDRA_FIREBLAST_LV3,
    lv4Name: 'Inferno Fireblast',
    lv4Description: 'Massive fire explosions with 5s burn damage and wider Flame Bursts.',
    lv4Stats: {
      cost: 280,
      damage: 5900,
      fireRate: 0.9,
      range: 234,
      critChance: 0.23,
      splashRadius: 112,
      projectileSpeed: 545,
      burnDps: 2000,
      burnDuration: 5.0,
      spellName: 'Flame Burst',
      spellCooldown: 5.0,
      spellDamage: 10000,
      spellRadius: 170,
    },
    lv5Name: 'Cataclysm Fireblast',
    lv5Description: 'Devastating 5s burn explosions plus Inferno Ultimate every 10s (map-wide fire ring + 20 chaining firebolts).',
    lv5Stats: {
      cost: 395,
      damage: 8200,
      fireRate: 1.0,
      range: 250,
      critChance: 0.28,
      splashRadius: 124,
      projectileSpeed: 585,
      burnDps: 2700,
      burnDuration: 5.0,
      spellName: 'Flame Burst',
      spellCooldown: 5.0,
      spellDamage: 13500,
      spellRadius: 185,
      ultimateName: 'Inferno',
      ultimateDescription: 'Blasts a massive fire circle across the map and unleashes 20 firebolts that each chain up to 3 enemies with 5s burn.',
      ultimateCooldown: 10.0,
      ultimateDamage: 8200,
      ultimateRadius: 950,
      ultimateCount: 20,
      ultimateChainCount: 3,
      ultimateDuration: 5.0,
    },
  },
  tri_hydra: {
    id: 'tri_hydra',
    name: 'Tri-Head Hydra',
    shortName: 'Tri-Hydra',
    description: 'Three independent hydra heads spit burning fireballs (4s burn) plus a 5s Flame Burst.',
    accentColor: 0xffb703,
    stats: HYDRA_TRI_LV3,
    lv3Stats: HYDRA_TRI_LV3,
    lv4Name: 'Elder Tri-Hydra',
    lv4Description: 'Three rapid hydra heads inflicting 5s burn damage and stronger Flame Bursts.',
    lv4Stats: {
      cost: 280,
      damage: 2500,
      fireRate: 1.04,
      range: 232,
      critChance: 0.23,
      splashRadius: 56,
      projectileSpeed: 590,
      burnDps: 1040,
      burnDuration: 5.0,
      independentHeads: 3,
      spellName: 'Flame Burst',
      spellCooldown: 5.0,
      spellDamage: 8600,
      spellRadius: 164,
    },
    lv5Name: 'Apex Tri-Hydra',
    lv5Description: 'Three lethal 5s burn heads plus Inferno Ultimate every 10s (map-wide fire ring + 20 chaining firebolts).',
    lv5Stats: {
      cost: 395,
      damage: 3450,
      fireRate: 1.18,
      range: 248,
      critChance: 0.28,
      splashRadius: 62,
      projectileSpeed: 630,
      burnDps: 1450,
      burnDuration: 5.0,
      independentHeads: 3,
      spellName: 'Flame Burst',
      spellCooldown: 5.0,
      spellDamage: 11800,
      spellRadius: 178,
      ultimateName: 'Inferno',
      ultimateDescription: 'Blasts a massive fire circle across the map and unleashes 20 firebolts that each chain up to 3 enemies with 5s burn.',
      ultimateCooldown: 10.0,
      ultimateDamage: 7500,
      ultimateRadius: 950,
      ultimateCount: 20,
      ultimateChainCount: 3,
      ultimateDuration: 5.0,
    },
  },
};

export const HYDRA_SPEC_ORDER: HydraSpecialization[] = ['tri_hydra', 'fireblast'];

export const TOWER_SPECIALIZATIONS: Record<TowerSpecialization, TowerSpecializationDef> = {
  ...ARCHER_SPECIALIZATIONS,
  ...ARTILLERY_SPECIALIZATIONS,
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
      preview: '6× Cinder Drake, 6× Death Knight, 6× Spellbreaker, 3× Necromancer',
      groups: [
        { type: 'cinderdrake', count: 6, spacing: 1.15 },
        { type: 'deathknight', count: 6, spacing: 1.05, delayBefore: 0.6 },
        { type: 'spellbreaker', count: 6, spacing: 0.95, delayBefore: 0.5 },
        { type: 'necromancer', count: 3, spacing: 1.35, delayBefore: 0.7 },
      ],
      clearBonus: 240,
    },
    {
      index: 8,
      title: 'Scorched Cataclysm',
      preview: '3× Crimson Dragon, 7× Bone Juggernaut, 6× Gargoyle, 3× Necromancer',
      groups: [
        { type: 'dragon', count: 3, spacing: 2.65 },
        { type: 'juggernaut', count: 7, spacing: 1.25, delayBefore: 0.6 },
        { type: 'gargoyle', count: 6, spacing: 1.05, delayBefore: 0.7 },
        { type: 'necromancer', count: 3, spacing: 1.35, delayBefore: 0.7 },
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
      preview: '8× Bat Rider, 4× Dread Gargoyle, 4× Cinder Drake, 6× Armored Knight',
      groups: [
        { type: 'bat', count: 8, spacing: 0.9 },
        { type: 'gargoyle', count: 4, spacing: 1.25, delayBefore: 1.0 },
        { type: 'cinderdrake', count: 4, spacing: 1.35, delayBefore: 1.0 },
        { type: 'knight', count: 6, spacing: 1.05, delayBefore: 1.0 },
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
