import {
  ARCHER_SPECIALIZATIONS,
  ARTILLERY_SPECIALIZATIONS,
  CRIT_CHANCE,
  CRIT_DAMAGE_MULT,
  DAMAGE_VARIANCE_SPREAD,
  DIFFICULTIES,
  EARTHSHATTER_LENGTH,
  EARTHSHATTER_STUN_DURATION,
  EARTHSHATTER_WIDTH,
  ENEMY_DEFS,
  getCampaignEnemyDifficulty,
  getCampaignEnemyHpMultiplier,
  getHeroStatsForLevel,
  getMapWaves,
  getShadowPartnerMult,
  getShinobiCritBonus,
  getShinobiSpeedBonus,
  getWarriorRallyBonus,
  getWaveHpMultiplier,
  GREATSWORD_DAMAGE_MULT,
  GREATSWORD_MAX_CHARGES,
  GREATSWORD_STUN_DURATION,
  HERO_AIR_RANGE,
  HERO_AURA_DAMAGE_MULT,
  HERO_AURA_RADIUS,
  HERO_CLEAVE_HEAL_FRACTION,
  HERO_INTERCEPT_RADIUS,
  HERO_RESPAWN_SECONDS,
  HERO_ROSTER,
  HERO_WEAPON_DEFS,
  HYDRA_SPECIALIZATIONS,
  LOOTBOX_BASE_INTERVAL,
  LOOTBOX_BUFF_DURATION,
  LOOTBOX_BUFF_MAX_DURATION,
  LOOTBOX_DAMAGE_BONUS,
  LOOTBOX_MAX_ACTIVE,
  LOOTBOX_MIN_INTERVAL,
  LOOTBOX_SPEED_BONUS,
  LOOTBOX_TTL,
  METEOR_COOLDOWN,
  METEOR_DAMAGE,
  METEOR_FALL_DURATION,
  METEOR_RADIUS,
  NEXT_WAVE_COUNTDOWN_SECONDS,
  NINJA_BLUE_STAR_LEVEL,
  NINJA_CLAW_RANGE,
  NINJA_EXPLOSION_RADIUS,
  NINJA_SPEAR_LENGTH,
  NINJA_SPEAR_WIDTH,
  POLEARM_ARMOR_PIERCE,
  POLEARM_ATTACK_RATE_MULT,
  POLEARM_DAMAGE_MULT,
  POLEARM_MAX_TARGETS,
  POLEARM_SWEEP_RADIUS,
  REINFORCEMENTS_COOLDOWN,
  REINFORCEMENTS_DURATION,
  SAVAGE_BLOW_DAMAGE_MULT,
  SAVAGE_BLOW_HITS,
  SAVAGE_BLOW_INTERVAL,
  SELL_REFUND_RATE,
  SHINOBI_AURA_COOLDOWN,
  SHINOBI_AURA_DURATION,
  SHINOBI_AURA_UNLOCK_LEVEL,
  SOLDIER_AIR_RANGE,
  SWORD_STORM_RADIUS,
  TOWER_DEFS,
  TOWER_SPECIALIZATIONS,
  WARRIOR_RALLY_COOLDOWN,
  WARRIOR_RALLY_DURATION,
  WARRIOR_RALLY_UNLOCK_LEVEL,
} from './config.ts';
import { getMapDef, getMapLanes, getMapWorldHeight, getMapWorldScale, getMapWorldWidth } from './maps.ts';
import { closestPointOnAnyLane, closestPointOnPath, samplePath } from './path.ts';
import type {
  ArcherSpecialization,
  ArtillerySpecialization,
  DamageSourceKey,
  DamageType,
  DifficultyId,
  EnemyEntity,
  EnemyType,
  GameState,
  HeroEntity,
  HeroId,
  HeroWeaponSpec,
  HydraSpecialization,
  LootboxEntity,
  LootboxRewardType,
  MapId,
  SoldierEntity,
  TargetingMode,
  TowerEntity,
  TowerLevelStats,
  TowerSpecialization,
  TowerType,
  Vec2,
} from './types.ts';

const SOLDIER_MOVE_SPEED = 132;
// Reusable per-tick lookup maps & spatial hash grid (cleared in-place, zero GC allocation per tick)
const tickEnemyById = new Map<number, EnemyEntity>();
const tickSoldierById = new Map<number, SoldierEntity>();

const SPATIAL_CELL_SIZE = 128;
const SPATIAL_KEY_STRIDE = 1024;
const spatialGrid = new Map<number, EnemyEntity[]>();
const spatialActiveKeys: number[] = [];
let spatialSourceEnemies: EnemyEntity[] | null = null;
const targetScoreScratch: { enemy: EnemyEntity; score: number }[] = [];

function rebuildEnemySpatialGrid(enemies: EnemyEntity[]): void {
  for (let i = 0; i < spatialActiveKeys.length; i++) {
    const bucket = spatialGrid.get(spatialActiveKeys[i]);
    if (bucket) bucket.length = 0;
  }
  spatialActiveKeys.length = 0;

  if (enemies.length <= 16) {
    spatialSourceEnemies = null;
    return;
  }

  spatialSourceEnemies = enemies;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.hp <= 0) continue;
    const cx = Math.floor(e.x / SPATIAL_CELL_SIZE) + 64;
    const cy = Math.floor(e.y / SPATIAL_CELL_SIZE) + 64;
    const key = cy * SPATIAL_KEY_STRIDE + cx;
    let bucket = spatialGrid.get(key);
    if (!bucket) {
      bucket = [];
      spatialGrid.set(key, bucket);
    }
    if (bucket.length === 0) {
      spatialActiveKeys.push(key);
    }
    bucket.push(e);
  }
}
const SOLDIER_INTERCEPT_RADIUS = 66;
const MELEE_ENGAGE_DISTANCE = 20;
const SOLDIER_REGEN_DELAY = 3.5;
const SOLDIER_REGEN_RATE = 0.14;

const TARGETING_CYCLE: TargetingMode[] = ['first', 'strongest', 'weakest', 'last', 'closest'];

let simulationRng: () => number = () => Math.random();

export function setSimulationRng(rng: () => number): void {
  simulationRng = rng;
}

export function rollDamageVariance(baseDamage: number, rng: () => number = simulationRng): number {
  const mult = 1 + (rng() * 2 - 1) * DAMAGE_VARIANCE_SPREAD;
  return Math.max(1, Math.round(baseDamage * mult));
}

export function rollCriticalDamage(
  baseDamage: number,
  rng: () => number = simulationRng,
  critChance: number = CRIT_CHANCE,
): { damage: number; isCrit: boolean } {
  if (rng() < critChance) {
    return { damage: Math.max(1, Math.round(baseDamage * CRIT_DAMAGE_MULT)), isCrit: true };
  }
  return { damage: Math.max(1, Math.round(baseDamage)), isCrit: false };
}

export function getArtilleryTurretMetrics(
  level: number,
  specialization?: TowerSpecialization,
): { pivotOffsetY: number; barrelLength: number } {
  if (level <= 1) return { pivotOffsetY: -34, barrelLength: 16 };
  if (level === 2) return { pivotOffsetY: -36, barrelLength: 23 };
  const tierLift = level >= 5 ? 6 : level === 4 ? 3 : 0;
  if (specialization === 'machine_cannon') {
    return { pivotOffsetY: -40 - tierLift, barrelLength: 27 };
  }
  return { pivotOffsetY: -41 - tierLift, barrelLength: 29 };
}

function createInitialHero(id: number, spawn: Vec2, heroId: HeroId = 'gerald'): HeroEntity {
  const roster = HERO_ROSTER[heroId];
  const lv1 = getHeroStatsForLevel(1, heroId);
  return {
    id,
    heroId,
    name: roster.name,
    x: spawn.x,
    y: spawn.y,
    rallyX: spawn.x,
    rallyY: spawn.y,
    hp: lv1.maxHp,
    maxHp: lv1.maxHp,
    damage: lv1.damage,
    armor: lv1.armor,
    critChance: lv1.critChance,
    attackRange: roster.attackRange,
    damageType: roster.damageType,
    attackRate: roster.attackRate,
    attackCooldown: 0,
    cleaveCooldown: 1.5,
    cleaveMaxCooldown: roster.abilityCooldown,
    cleaveDamage: lv1.cleaveDamage,
    cleaveRadius: roster.abilityRadius,
    auraRadius: HERO_AURA_RADIUS,
    level: 1,
    maxLevel: Number.POSITIVE_INFINITY,
    xp: 0,
    xpToNext: lv1.xpToNext,
    alive: true,
    respawnTimer: 0,
    maxRespawn: HERO_RESPAWN_SECONDS,
    engagedEnemyId: null,
    facing: -1,
    hurtFlash: 0,
    attackAnim: 0,
    attackAnimMax: 0.2,
    attackAngle: Math.PI,
    attackKind: undefined,
    attackSwingCount: 0,
    cleaveAnim: 0,
    sweepAnim: 0,
    walkPhase: 0,
    regenDelay: 0,
    savageBlowTargetId: null,
    savageBlowRemaining: 0,
    savageBlowTimer: 0,
    savageBlowHitIndex: 0,
    airAttackCooldown: 0,
    swordChargeStacks: 0,
    rallyCooldown: 0,
    rallyActiveTimer: 0,
    rallyDamageBonus: 0,
    shadowAuraCooldown: 0,
    shadowAuraActiveTimer: 0,
    shadowAuraCritBonus: 0,
    shadowAuraSpeedBonus: 0,
    shadowX: spawn.x + 22,
    shadowY: spawn.y + 4,
    shadowAttackAnim: 0,
    shadowAttackAnimMax: 0.18,
    shadowAttackAngle: Math.PI,
  };
}

export function canChooseHeroWeapon(hero: HeroEntity): boolean {
  return hero.level >= 3 && !hero.weaponSpec;
}

export function chooseHeroWeapon(state: GameState, weapon: HeroWeaponSpec): boolean {
  if (state.status !== 'playing') return false;
  const h = state.hero;
  if (!canChooseHeroWeapon(h)) return false;
  const wDef = HERO_WEAPON_DEFS[weapon];
  if (!wDef || wDef.heroId !== h.heroId) return false;
  h.weaponSpec = weapon;
  const roster = HERO_ROSTER[h.heroId];
  if (weapon === 'polearm') {
    h.attackRate = roster.attackRate * POLEARM_ATTACK_RATE_MULT; // 30% slower than Giant Two-Handed Sword
  } else if (weapon === 'greatsword') {
    h.attackRate = roster.attackRate;
  } else if (weapon === 'claw') {
    h.attackRange = NINJA_CLAW_RANGE;
    h.attackRate = roster.attackRate;
    releaseHeroEngagement(state);
  } else if (weapon === 'dual_katana') {
    h.attackRange = 0;
    h.attackRate = roster.attackRate;
  }
  state.events.push({ type: 'hero_weapon_chosen', weapon, x: h.x, y: h.y });
  return true;
}

export function isTowerRalliedByWarrior(state: GameState, towerType: TowerType): boolean {
  return (
    state.hero.heroId === 'gerald' &&
    state.hero.rallyActiveTimer > 0 &&
    (towerType === 'barracks' || towerType === 'artillery' || towerType === 'archer')
  );
}

export function getWarriorRallyMult(state: GameState, towerType: TowerType): number {
  return isTowerRalliedByWarrior(state, towerType) ? 1 + state.hero.rallyDamageBonus : 1;
}

/** Shinobi Lv.5+ Map-Wide Shadow Tempo Aura applies to ALL towers including Mages! */
export function isTowerEmpoweredByShinobi(state: GameState, _towerType?: TowerType): boolean {
  return state.hero.heroId === 'ninja' && state.hero.shadowAuraActiveTimer > 0;
}

export function getShinobiAuraSpeedMult(state: GameState, towerType?: TowerType): number {
  return isTowerEmpoweredByShinobi(state, towerType) ? 1 + state.hero.shadowAuraSpeedBonus : 1;
}

export function getShinobiAuraCritBonus(state: GameState, towerType?: TowerType): number {
  return isTowerEmpoweredByShinobi(state, towerType) ? state.hero.shadowAuraCritBonus : 0;
}

function applyEnemyBurn(
  enemy: EnemyEntity,
  dps: number,
  duration: number,
  source: DamageSourceKey = 'hydra',
): void {
  if (enemy.hp <= 0 || dps <= 0 || duration <= 0) return;
  enemy.burnTimer = Math.max(enemy.burnTimer, duration);
  enemy.burnDps = Math.max(enemy.burnDps, dps);
  enemy.burnSource = source;
  if (enemy.burnTickTimer <= 0) {
    enemy.burnTickTimer = 0.5;
  }
}

export function enterRampageMode(state: GameState): boolean {
  if (state.status !== 'victory' && state.currentWave < state.totalWaves) return false;
  state.status = 'playing';
  state.rampageMode = true;
  state.rampageElapsed = 0;
  state.rampageTier = 1;
  state.rampageSpawnTimer = 0.5;
  state.rampageBossTimer = 42;
  state.rampageKills = 0;
  state.waveInProgress = true;
  state.spawningActive = true;
  state.canCallNextWave = false;
  state.waveCountdown = null;
  state.events.push({ type: 'rampage_started', tier: 1 });
  return true;
}

export function createGameState(
  mapId: MapId = 'highlands',
  difficulty: DifficultyId = 'normal',
  heroId: HeroId = 'gerald',
): GameState {
  const mapDef = getMapDef(mapId);
  const diff = DIFFICULTIES[difficulty];
  const mapWaves = getMapWaves(mapId);
  return {
    mapId,
    difficulty,
    status: 'playing',
    paused: false,
    speedMultiplier: 1,
    gold: mapDef.startingGold,
    lives: diff.lives,
    maxLives: diff.lives,
    score: 0,
    enemiesKilled: 0,
    currentWave: 0,
    totalWaves: mapWaves.length,
    waveInProgress: false,
    spawningActive: false,
    waveCountdown: null,
    waveCountdownMax: NEXT_WAVE_COUNTDOWN_SECONDS,
    canCallNextWave: true,
    spawnQueue: [],
    elapsedTime: 0,
    nextEntityId: 2,
    towers: [],
    soldiers: [],
    hero: createInitialHero(1, mapDef.heroSpawn, heroId),
    enemies: [],
    projectiles: [],
    pendingMeteors: [],
    burnZones: [],
    stormZones: [],
    avalanches: [],
    lootboxes: [],
    lootboxSpawnTimer: 24,
    lootBuffs: {
      attackSpeedTimer: 0,
      attackSpeedBonus: 0,
      damageTimer: 0,
      damageBonus: 0,
    },
    lastLeakTime: -999,
    lootboxesOpened: 0,
    spells: {
      reinforcements: {
        type: 'reinforcements',
        cooldownRemaining: 0,
        maxCooldown: REINFORCEMENTS_COOLDOWN,
      },
      meteor: {
        type: 'meteor',
        cooldownRemaining: 0,
        maxCooldown: METEOR_COOLDOWN,
      },
    },
    damageStats: {
      archer: 0,
      barracks: 0,
      ice: 0,
      mage: 0,
      artillery: 0,
      hydra: 0,
      hero: 0,
      spells: 0,
    },
    rampageMode: false,
    rampageElapsed: 0,
    rampageTier: 0,
    rampageSpawnTimer: 0,
    rampageBossTimer: 0,
    rampageKills: 0,
    events: [],
  };
}

export function drainEvents(state: GameState) {
  const out = state.events;
  state.events = [];
  return out;
}

export function getTowerByPlot(state: GameState, plotId: string): TowerEntity | undefined {
  return state.towers.find((t) => t.plotId === plotId);
}

export function getMaxTowerLevel(_tower: TowerEntity): number {
  return Infinity;
}

const overchargeStatsCache = new Map<string, TowerLevelStats>();

function roundOverchargeCost(raw: number): number {
  return Math.max(25, Math.round(raw / 25) * 25);
}

/**
 * Endless Late-Game Overcharge Scaling (Lv.6+):
 * Players pay steeply escalating gold (+68% over Lv.5 at Lv.6, then x1.52 per level),
 * while damage, skills, burn, ultimate, and soldier power scale up strongly to battle
 * late-game & Endless Rampage high-HP waves!
 */
export function computeOverchargeStats(lv5: TowerLevelStats, level: number): TowerLevelStats {
  if (level <= 5) return lv5;
  const over = level - 5;
  const cost = roundOverchargeCost(lv5.cost * 1.68 * Math.pow(1.52, over - 1));
  const dmgMult = 1 + 0.42 * over + 0.06 * over * (over - 1);
  const spdMult = Math.min(1.5, 1 + 0.05 * over);
  const soldierHpMult = 1 + 0.34 * over + 0.04 * over * (over - 1);

  return {
    ...lv5,
    cost,
    damage: Math.round(lv5.damage * dmgMult),
    fireRate: lv5.fireRate > 0 ? Number((lv5.fireRate * spdMult).toFixed(2)) : 0,
    range: Math.round(lv5.range + Math.min(48, over * 8)),
    critChance: Math.min(0.65, Number(((lv5.critChance ?? 0.1) + 0.025 * over).toFixed(3))),
    icicleDamage: lv5.icicleDamage !== undefined ? Math.round(lv5.icicleDamage * dmgMult) : undefined,
    icicleFireRate:
      lv5.icicleFireRate !== undefined ? Number((lv5.icicleFireRate * spdMult).toFixed(2)) : undefined,
    burnDps: lv5.burnDps !== undefined ? Math.round(lv5.burnDps * dmgMult) : undefined,
    spellDamage: lv5.spellDamage !== undefined ? Math.round(lv5.spellDamage * dmgMult) : undefined,
    ultimateDamage: lv5.ultimateDamage !== undefined ? Math.round(lv5.ultimateDamage * dmgMult) : undefined,
    soldierHp: lv5.soldierHp !== undefined ? Math.round(lv5.soldierHp * soldierHpMult) : undefined,
    soldierDamage: lv5.soldierDamage !== undefined ? Math.round(lv5.soldierDamage * dmgMult) : undefined,
    soldierAttackRate:
      lv5.soldierAttackRate !== undefined
        ? Math.min(2.2, Number((lv5.soldierAttackRate * (1 + 0.04 * over)).toFixed(2)))
        : undefined,
  };
}

function getBaseLv5Stats(tower: TowerEntity): TowerLevelStats {
  if (tower.specialization) {
    const spec =
      tower.type === 'archer' && (tower.specialization === 'multishot' || tower.specialization === 'rapid')
        ? ARCHER_SPECIALIZATIONS[tower.specialization]
        : tower.type === 'artillery' &&
            (tower.specialization === 'machine_cannon' || tower.specialization === 'tank_cannon')
          ? ARTILLERY_SPECIALIZATIONS[tower.specialization]
          : tower.type === 'hydra' && (tower.specialization === 'fireblast' || tower.specialization === 'tri_hydra')
            ? HYDRA_SPECIALIZATIONS[tower.specialization]
            : null;
    if (spec) return spec.lv5Stats;
  }
  const levels = TOWER_DEFS[tower.type].levels;
  return levels[levels.length - 1];
}

function getCachedOverchargeStats(tower: TowerEntity, targetLevel: number): TowerLevelStats {
  const key = `${tower.type}:${tower.specialization ?? ''}:${targetLevel}`;
  let cached = overchargeStatsCache.get(key);
  if (!cached) {
    cached = computeOverchargeStats(getBaseLv5Stats(tower), targetLevel);
    overchargeStatsCache.set(key, cached);
  }
  return cached;
}

export function getTowerStats(tower: TowerEntity): TowerLevelStats {
  if (tower.level >= 6) {
    return getCachedOverchargeStats(tower, tower.level);
  }
  if (tower.level >= 3 && tower.specialization) {
    const spec =
      tower.type === 'archer' && (tower.specialization === 'multishot' || tower.specialization === 'rapid')
        ? ARCHER_SPECIALIZATIONS[tower.specialization]
        : tower.type === 'artillery' &&
            (tower.specialization === 'machine_cannon' || tower.specialization === 'tank_cannon')
          ? ARTILLERY_SPECIALIZATIONS[tower.specialization]
          : tower.type === 'hydra' && (tower.specialization === 'fireblast' || tower.specialization === 'tri_hydra')
            ? HYDRA_SPECIALIZATIONS[tower.specialization]
            : null;
    if (spec) {
      if (tower.level >= 5) return spec.lv5Stats;
      if (tower.level === 4) return spec.lv4Stats;
      return spec.lv3Stats;
    }
  }
  const levels = TOWER_DEFS[tower.type].levels;
  return levels[Math.min(levels.length - 1, tower.level - 1)];
}

export function getNextTowerStats(tower: TowerEntity): TowerLevelStats | null {
  if (tower.level >= 5) {
    return getCachedOverchargeStats(tower, tower.level + 1);
  }
  if (
    (tower.type === 'archer' || tower.type === 'artillery' || tower.type === 'hydra') &&
    tower.specialization &&
    (tower.level === 3 || tower.level === 4)
  ) {
    const spec = TOWER_SPECIALIZATIONS[tower.specialization];
    return tower.level === 3 ? spec.lv4Stats : spec.lv5Stats;
  }
  const levels = TOWER_DEFS[tower.type].levels;
  if (tower.level < levels.length) {
    return levels[tower.level];
  }
  return null;
}

export function canSpecializeTower(tower: TowerEntity): boolean {
  return (tower.type === 'archer' || tower.type === 'artillery' || tower.type === 'hydra') && tower.level === 2;
}

export function getUpgradeCost(tower: TowerEntity): number | null {
  const next = getNextTowerStats(tower);
  return next ? next.cost : null;
}

export function specializeArcherTower(
  state: GameState,
  towerId: number,
  spec: ArcherSpecialization,
): boolean {
  if (state.status !== 'playing') return false;
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower || tower.type !== 'archer' || tower.level !== 2) return false;

  const specDef = ARCHER_SPECIALIZATIONS[spec];
  if (state.gold < specDef.lv3Stats.cost) return false;

  state.gold -= specDef.lv3Stats.cost;
  tower.level = 3;
  tower.specialization = spec;
  tower.totalInvested += specDef.lv3Stats.cost;
  tower.maxCooldown = 1 / specDef.lv3Stats.fireRate;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);
  tower.secondaryCooldown = Math.min(tower.secondaryCooldown, 0.5);

  state.events.push({
    type: 'tower_upgraded',
    towerId: tower.id,
    towerType: tower.type,
    level: tower.level,
    x: tower.x,
    y: tower.y,
  });
  return true;
}

export function specializeArtilleryTower(
  state: GameState,
  towerId: number,
  spec: ArtillerySpecialization,
): boolean {
  if (state.status !== 'playing') return false;
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower || tower.type !== 'artillery' || tower.level !== 2) return false;

  const specDef = ARTILLERY_SPECIALIZATIONS[spec];
  if (state.gold < specDef.lv3Stats.cost) return false;

  state.gold -= specDef.lv3Stats.cost;
  tower.level = 3;
  tower.specialization = spec;
  tower.totalInvested += specDef.lv3Stats.cost;
  tower.maxCooldown = 1 / specDef.lv3Stats.fireRate;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);
  tower.secondaryCooldown = Math.min(tower.secondaryCooldown, 0.5);

  state.events.push({
    type: 'tower_upgraded',
    towerId: tower.id,
    towerType: tower.type,
    level: tower.level,
    x: tower.x,
    y: tower.y,
  });
  return true;
}

export function specializeHydraTower(
  state: GameState,
  towerId: number,
  spec: HydraSpecialization,
): boolean {
  if (state.status !== 'playing') return false;
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower || tower.type !== 'hydra' || tower.level !== 2) return false;

  const specDef = HYDRA_SPECIALIZATIONS[spec];
  if (state.gold < specDef.lv3Stats.cost) return false;

  state.gold -= specDef.lv3Stats.cost;
  tower.level = 3;
  tower.specialization = spec;
  tower.totalInvested += specDef.lv3Stats.cost;
  tower.maxCooldown = 1 / specDef.lv3Stats.fireRate;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);
  tower.secondaryCooldown = Math.min(tower.secondaryCooldown, 0.5);

  if (spec === 'tri_hydra') {
    const heads = specDef.lv3Stats.independentHeads ?? 3;
    tower.headCooldowns = Array.from({ length: heads }, (_, i) => i * 0.14);
    tower.headFireAnims = Array.from({ length: heads }, () => 0);
    tower.headAimAngles = Array.from({ length: heads }, () => 0);
  }

  state.events.push({
    type: 'tower_upgraded',
    towerId: tower.id,
    towerType: tower.type,
    level: tower.level,
    x: tower.x,
    y: tower.y,
  });
  return true;
}

export function specializeTower(
  state: GameState,
  towerId: number,
  spec: TowerSpecialization,
): boolean {
  if (spec === 'multishot' || spec === 'rapid') {
    return specializeArcherTower(state, towerId, spec);
  }
  if (spec === 'machine_cannon' || spec === 'tank_cannon') {
    return specializeArtilleryTower(state, towerId, spec);
  }
  return specializeHydraTower(state, towerId, spec);
}

export function getSellRefund(tower: TowerEntity): number {
  return Math.floor(tower.totalInvested * SELL_REFUND_RATE);
}

export function computeDamageAfterArmor(
  rawDamage: number,
  damageType: DamageType,
  armor: number,
  magicResist = 0,
  fireResist = 0,
): {
  damage: number;
  resisted: boolean;
} {
  if (damageType === 'magic' || damageType === 'frost') {
    const reduced = Math.max(1, Math.round(rawDamage * (1 - magicResist)));
    return { damage: reduced, resisted: magicResist >= 0.35 };
  }
  if (damageType === 'fire') {
    const effArmor = armor * 0.45;
    const mult = (1 - effArmor) * (1 - fireResist);
    const reduced = Math.max(1, Math.round(rawDamage * mult));
    return { damage: reduced, resisted: fireResist >= 0.35 || effArmor >= 0.35 };
  }
  const effectiveArmor = damageType === 'explosive' ? armor * 0.55 : armor;
  const reduced = Math.max(1, Math.round(rawDamage * (1 - effectiveArmor)));
  return { damage: reduced, resisted: effectiveArmor >= 0.35 };
}

function addBurnZone(
  state: GameState,
  source: DamageSourceKey,
  x: number,
  y: number,
  radius: number,
  dps: number,
  duration: number,
): void {
  const existing = state.burnZones.find((bz) => bz.source === source && Math.hypot(bz.x - x, bz.y - y) <= 42);
  if (existing) {
    existing.remaining = Math.max(existing.remaining, duration);
    existing.dps = Math.max(existing.dps, dps);
    existing.radius = Math.max(existing.radius, radius);
    return;
  }
  if (state.burnZones.length >= 10) {
    state.burnZones.shift();
  }
  state.burnZones.push({
    id: state.nextEntityId++,
    source,
    x,
    y,
    radius,
    dps,
    tickTimer: 0.5,
    remaining: duration,
    maxDuration: duration,
  });
}

function applyEnemyStun(state: GameState, enemy: EnemyEntity, rawDuration: number): void {
  if (enemy.hp <= 0 || rawDuration <= 0) return;
  const bossScale = enemy.isBoss ? 0.5 : 1.0;
  const dur = rawDuration * bossScale * (1 - enemy.stunResist);
  if (dur <= 0.08) return;
  enemy.stunTimer = Math.max(enemy.stunTimer, dur);
  state.events.push({ type: 'enemy_stunned', x: enemy.x, y: enemy.y, duration: dur });
}

function getSoldierFormationOffset(slotIndex: number, count: number): Vec2 {
  if (count <= 1) return { x: 0, y: 0 };
  if (count === 2) {
    return slotIndex === 0 ? { x: -13, y: -6 } : { x: 13, y: 6 };
  }
  if (count === 3) {
    const pts = [
      { x: 0, y: -13 },
      { x: -16, y: 9 },
      { x: 16, y: 9 },
    ];
    return pts[slotIndex % 3];
  }
  if (count === 4) {
    const pts = [
      { x: -15, y: -10 },
      { x: 15, y: -10 },
      { x: -15, y: 10 },
      { x: 15, y: 10 },
    ];
    return pts[slotIndex % 4];
  }
  // 2-rank phalanx shield wall for 5..10 soldiers across the road
  const perRow = Math.ceil(count / 2);
  const row = Math.floor(slotIndex / perRow);
  const col = slotIndex % perRow;
  const rowCount = row === 0 ? perRow : count - perRow;
  const spacingX = rowCount >= 5 ? 14 : 16;
  const x = (col - (rowCount - 1) / 2) * spacingX + (row === 1 ? 5 : -5);
  const y = row === 0 ? -12 : 12;
  return { x, y };
}

function spawnBarracksSoldier(
  state: GameState,
  tower: TowerEntity,
  slotIndex: number,
  spawnAtGate: boolean,
): SoldierEntity {
  const stats = getTowerStats(tower);
  const count = stats.soldierCount ?? tower.level * 2;
  const offset = getSoldierFormationOffset(slotIndex, count);
  const rx = (tower.rallyX ?? tower.x) + offset.x;
  const ry = (tower.rallyY ?? tower.y + 32) + offset.y;
  const startX = spawnAtGate ? tower.x + offset.x * 0.2 : rx;
  const startY = spawnAtGate ? tower.y + 10 : ry;

  const hp = stats.soldierHp ?? 12000;
  const soldier: SoldierEntity = {
    id: state.nextEntityId++,
    towerId: tower.id,
    slotIndex,
    x: startX,
    y: startY,
    rallyX: rx,
    rallyY: ry,
    hp,
    maxHp: hp,
    damage: stats.soldierDamage ?? 1000,
    armor: stats.soldierArmor ?? 0.15,
    attackRate: stats.soldierAttackRate ?? 1.05 + (tower.level - 1) * 0.08,
    attackCooldown: 0,
    engagedEnemyId: null,
    isTemporary: false,
    remainingLifetime: null,
    maxLifetime: null,
    facing: -1,
    hurtFlash: 0,
    attackAnim: 0,
    regenDelay: 0,
    level: tower.level,
    critChance: stats.critChance ?? CRIT_CHANCE,
  };
  state.soldiers.push(soldier);
  state.events.push({ type: 'soldier_spawned', x: soldier.x, y: soldier.y, isTemporary: false });
  return soldier;
}

export function setBarracksRally(state: GameState, towerId: number, clickX: number, clickY: number): Vec2 | null {
  if (state.status !== 'playing') return null;
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower || tower.type !== 'barracks') return null;

  const stats = getTowerStats(tower);
  const worldW = getMapWorldWidth(state.mapId);
  const worldH = getMapWorldHeight(state.mapId);
  const topSafe = Math.round(72 / getMapWorldScale(state.mapId));
  let tx = Math.max(64, Math.min(worldW - 80, clickX));
  let ty = Math.max(topSafe, Math.min(worldH - 54, clickY));
  const dx = tx - tower.x;
  const dy = ty - tower.y;
  const dist = Math.hypot(dx, dy);
  if (dist > stats.range) {
    tx = tower.x + (dx / dist) * stats.range;
    ty = tower.y + (dy / dist) * stats.range;
  }

  tower.rallyX = tx;
  tower.rallyY = ty;
  const count = stats.soldierCount ?? tower.level * 2;
  for (const s of state.soldiers) {
    if (s.towerId !== tower.id) continue;
    releaseSoldierEngagement(state, s);
    const off = getSoldierFormationOffset(s.slotIndex, count);
    s.rallyX = tx + off.x;
    s.rallyY = ty + off.y;
  }
  state.events.push({ type: 'barracks_rally_moved', towerId: tower.id, x: tx, y: ty });
  return { x: tx, y: ty };
}

export function buildTower(state: GameState, plotId: string, type: TowerType): TowerEntity | null {
  if (state.status !== 'playing') return null;
  const mapDef = getMapDef(state.mapId);
  const plot = mapDef.plots.find((p) => p.id === plotId);
  if (!plot) return null;
  if (getTowerByPlot(state, plotId)) return null;

  const def = TOWER_DEFS[type];
  const cost = def.levels[0].cost;
  if (state.gold < cost) return null;

  state.gold -= cost;
  const tower: TowerEntity = {
    id: state.nextEntityId++,
    plotId: plot.id,
    type,
    level: 1,
    targeting: 'first',
    x: plot.x,
    y: plot.y,
    totalInvested: cost,
    cooldown: 0.15,
    maxCooldown: def.levels[0].fireRate > 0 ? 1 / def.levels[0].fireRate : 1,
    secondaryCooldown: type === 'ice' ? 0.2 : 1.0,
    ultimateCooldown: 1.5,
    fireAnim: 0,
    aimAngle: 0,
  };
  state.towers.push(tower);

  if (type === 'barracks') {
    const lanes = getMapLanes(state.mapId);
    const near = closestPointOnAnyLane(lanes, plot.x, plot.y);
    const maxR = def.levels[0].range;
    let rx = near.x;
    let ry = near.y;
    const d = Math.hypot(rx - plot.x, ry - plot.y);
    if (d > maxR) {
      rx = plot.x + ((rx - plot.x) / d) * (maxR * 0.92);
      ry = plot.y + ((ry - plot.y) / d) * (maxR * 0.92);
    }
    tower.rallyX = rx;
    tower.rallyY = ry;
    const count = def.levels[0].soldierCount ?? 1;
    tower.respawnTimers = Array.from({ length: count }, () => 0);
    for (let slot = 0; slot < count; slot++) {
      spawnBarracksSoldier(state, tower, slot, false);
    }
  }

  state.events.push({ type: 'tower_built', towerId: tower.id, towerType: type, x: tower.x, y: tower.y });
  return tower;
}

export function upgradeTower(state: GameState, towerId: number): boolean {
  if (state.status !== 'playing') return false;
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower) return false;

  const cost = getUpgradeCost(tower);
  if (cost === null || state.gold < cost) return false;

  state.gold -= cost;
  tower.level = tower.level + 1;
  tower.totalInvested += cost;
  const nextStats = getTowerStats(tower);
  tower.maxCooldown = nextStats.fireRate > 0 ? 1 / nextStats.fireRate : 1;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);
  if (tower.level === 5) {
    // Ready newly unlocked Lv.5 Ultimate quickly so players feel it right away!
    tower.ultimateCooldown = 1.2;
  }

  if (tower.type === 'barracks') {
    const newCount = nextStats.soldierCount ?? Math.min(10, tower.level * 2);
    const timers = tower.respawnTimers ?? [];
    while (timers.length < newCount) timers.push(0);
    tower.respawnTimers = timers;

    // Power up all living infantry from this Barracks (HP, damage, attack speed, armor, crit!)
    const aliveSlots = new Set<number>();
    for (const s of state.soldiers) {
      if (s.towerId !== tower.id || s.hp <= 0) continue;
      aliveSlots.add(s.slotIndex);
      s.level = tower.level;
      s.maxHp = nextStats.soldierHp ?? s.maxHp;
      s.hp = s.maxHp;
      s.damage = nextStats.soldierDamage ?? s.damage;
      s.armor = nextStats.soldierArmor ?? s.armor;
      s.attackRate = nextStats.soldierAttackRate ?? 1.05 + (tower.level - 1) * 0.08;
      s.critChance = nextStats.critChance ?? CRIT_CHANCE;
      const off = getSoldierFormationOffset(s.slotIndex, newCount);
      s.rallyX = (tower.rallyX ?? tower.x) + off.x;
      s.rallyY = (tower.rallyY ?? tower.y) + off.y;
    }

    // Immediately deploy newly unlocked infantry slot(s)
    for (let slot = 0; slot < newCount; slot++) {
      if (!aliveSlots.has(slot) && tower.respawnTimers[slot] <= 0) {
        spawnBarracksSoldier(state, tower, slot, false);
      }
    }
  }

  state.events.push({
    type: 'tower_upgraded',
    towerId: tower.id,
    towerType: tower.type,
    level: tower.level,
    x: tower.x,
    y: tower.y,
  });
  return true;
}

export function cycleTowerTargeting(state: GameState, towerId: number): TargetingMode | null {
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower) return null;
  const nextIdx = (TARGETING_CYCLE.indexOf(tower.targeting) + 1) % TARGETING_CYCLE.length;
  tower.targeting = TARGETING_CYCLE[nextIdx];
  return tower.targeting;
}

export function sellTower(state: GameState, towerId: number): number {
  if (state.status !== 'playing') return 0;
  const idx = state.towers.findIndex((t) => t.id === towerId);
  if (idx === -1) return 0;

  const tower = state.towers[idx];
  if (tower.type === 'barracks') {
    for (let i = state.soldiers.length - 1; i >= 0; i--) {
      const s = state.soldiers[i];
      if (s.towerId === tower.id) {
        releaseSoldierEngagement(state, s);
        state.soldiers.splice(i, 1);
      }
    }
  }
  const refund = getSellRefund(tower);
  state.gold += refund;
  state.towers.splice(idx, 1);
  state.events.push({ type: 'tower_sold', x: tower.x, y: tower.y, refund });
  return refund;
}

export function commandHeroMove(state: GameState, targetX: number, targetY: number): Vec2 | null {
  if (state.status !== 'playing' || !state.hero.alive) return null;
  const worldW = getMapWorldWidth(state.mapId);
  const worldH = getMapWorldHeight(state.mapId);
  const topSafe = Math.round(80 / getMapWorldScale(state.mapId));
  const clampedX = Math.max(76, Math.min(worldW - 92, targetX));
  const clampedY = Math.max(topSafe, Math.min(worldH - 56, targetY));

  releaseHeroEngagement(state);
  state.hero.rallyX = clampedX;
  state.hero.rallyY = clampedY;
  state.events.push({ type: 'hero_moved', x: clampedX, y: clampedY });
  return { x: clampedX, y: clampedY };
}

export function isSoldierInspiredByHero(state: GameState, soldier: SoldierEntity): boolean {
  const h = state.hero;
  if (!h.alive) return false;
  return Math.hypot(soldier.x - h.x, soldier.y - h.y) <= h.auraRadius;
}

export function castReinforcements(state: GameState, clickX: number, clickY: number): boolean {
  if (state.status !== 'playing') return false;
  const spell = state.spells.reinforcements;
  if (spell.cooldownRemaining > 0) return false;

  const lanes = getMapLanes(state.mapId);
  const snapped = closestPointOnAnyLane(lanes, clickX, clickY);
  if (snapped.distToPoint > 95) return false;

  spell.cooldownRemaining = spell.maxCooldown;

  for (let i = 0; i < 2; i++) {
    const offset = getSoldierFormationOffset(i, 2);
    const soldier: SoldierEntity = {
      id: state.nextEntityId++,
      towerId: null,
      slotIndex: i,
      x: snapped.x + offset.x,
      y: snapped.y + offset.y,
      rallyX: snapped.x + offset.x,
      rallyY: snapped.y + offset.y,
      hp: 12000,
      maxHp: 12000,
      damage: 1200,
      armor: 0.15,
      attackRate: 1.15,
      attackCooldown: 0,
      engagedEnemyId: null,
      isTemporary: true,
      remainingLifetime: REINFORCEMENTS_DURATION,
      maxLifetime: REINFORCEMENTS_DURATION,
      facing: -1,
      hurtFlash: 0,
      attackAnim: 0,
      regenDelay: 0,
      level: 1,
      critChance: CRIT_CHANCE,
    };
    state.soldiers.push(soldier);
    state.events.push({ type: 'soldier_spawned', x: soldier.x, y: soldier.y, isTemporary: true });
  }

  state.events.push({ type: 'spell_cast', spell: 'reinforcements', x: snapped.x, y: snapped.y });
  return true;
}

export function castMeteorStrike(state: GameState, clickX: number, clickY: number): boolean {
  if (state.status !== 'playing') return false;
  const spell = state.spells.meteor;
  if (spell.cooldownRemaining > 0) return false;

  const lanes = getMapLanes(state.mapId);
  const snapped = closestPointOnAnyLane(lanes, clickX, clickY);
  if (snapped.distToPoint > 135) return false;

  spell.cooldownRemaining = spell.maxCooldown;
  state.pendingMeteors.push({
    id: state.nextEntityId++,
    targetX: snapped.x,
    targetY: snapped.y,
    elapsed: 0,
    duration: METEOR_FALL_DURATION,
    damage: METEOR_DAMAGE,
    radius: METEOR_RADIUS,
  });

  state.events.push({ type: 'spell_cast', spell: 'meteor', x: snapped.x, y: snapped.y });
  return true;
}

export function callNextWave(state: GameState): { started: boolean; bonusGold: number } {
  if (state.status !== 'playing') return { started: false, bonusGold: 0 };
  if (!state.canCallNextWave) return { started: false, bonusGold: 0 };
  if (state.currentWave >= state.totalWaves) return { started: false, bonusGold: 0 };

  let earlyBonusGold = 0;
  if (state.currentWave > 0 && state.waveCountdown !== null && state.waveCountdown > 0.25) {
    const skipped = state.waveCountdown;
    earlyBonusGold = Math.max(5, Math.round(skipped * 1.5));
    state.gold += earlyBonusGold;
    state.score += Math.round(earlyBonusGold * 3 * DIFFICULTIES[state.difficulty].scoreMult);
    state.spells.reinforcements.cooldownRemaining = Math.max(
      0,
      state.spells.reinforcements.cooldownRemaining - skipped,
    );
    state.spells.meteor.cooldownRemaining = Math.max(0, state.spells.meteor.cooldownRemaining - skipped);
  }

  startWaveInternal(state, state.currentWave + 1, earlyBonusGold);
  return { started: true, bonusGold: earlyBonusGold };
}

function startWaveInternal(state: GameState, waveNumber: number, earlyBonusGold: number): void {
  const waveDef = getMapWaves(state.mapId)[waveNumber - 1];
  if (!waveDef) return;
  const laneCount = getMapLanes(state.mapId).length;

  state.currentWave = waveNumber;
  state.waveInProgress = true;
  state.spawningActive = true;
  state.waveCountdown = null;
  state.canCallNextWave = false;

  let cursor = 0.2;
  let globalSpawnCounter = 0;
  for (const group of waveDef.groups) {
    if (group.delayBefore) cursor += group.delayBefore;
    for (let i = 0; i < group.count; i++) {
      const laneIndex =
        group.laneIndex !== undefined ? group.laneIndex % laneCount : globalSpawnCounter % laneCount;
      state.spawnQueue.push({
        type: group.type,
        laneIndex,
        timeRemaining: cursor,
      });
      globalSpawnCounter += 1;
      cursor += group.spacing;
    }
  }

  state.events.push({ type: 'wave_started', wave: waveNumber, earlyBonusGold });
}

export function spawnEnemy(state: GameState, type: EnemyType, laneIndex = 0): EnemyEntity {
  const base = ENEMY_DEFS[type];
  const mapDef = getMapDef(state.mapId);
  const campaign = state.rampageMode ? undefined : getCampaignEnemyDifficulty(state.mapId, state.difficulty);
  const diff = campaign ?? DIFFICULTIES[state.difficulty];
  const overrides = campaign?.enemyOverrides?.[type];
  const def = overrides ? { ...base, ...overrides } : base;
  const finaleBoss = def.isBoss && state.currentWave === state.totalWaves;
  const protection = finaleBoss ? campaign?.finaleBossProtection ?? 0 : 0;
  const armorWithProtection = (resist: number) => resist + (1 - resist) * protection;
  const lanes = getMapLanes(state.mapId);
  const safeLane = laneIndex % lanes.length;
  const start = samplePath(lanes[safeLane], 0);
  const hpMult = state.rampageMode
    ? diff.hpMult * (def.isBoss ? 1.65 * Math.pow(1.46, state.rampageTier - 1) : getWaveHpMultiplier(state.totalWaves + state.rampageTier))
    : getCampaignEnemyHpMultiplier(state.mapId, state.difficulty, state.currentWave, Boolean(def.isBoss));
  const scaledHp = Math.round(def.maxHp * hpMult * mapDef.enemyHpMult);
  const bountyMult = state.rampageMode
    ? 1.7 + state.rampageTier * 0.28
    : state.currentWave >= 6
      ? 1 + (state.currentWave - 5) * 0.14
      : 1;
  const scaledBounty = Math.round(def.bounty * bountyMult);
  const scaledSpeed = def.speed * diff.speedMult * (state.rampageMode
    ? 1 + Math.min(0.28, state.rampageTier * 0.025)
    : finaleBoss ? campaign?.finaleBossSpeedMult ?? 1 : 1);
  const spreadTable = [-14, -7, 0, 7, 14];
  const laneOffset = def.isBoss ? 0 : spreadTable[(state.nextEntityId * 3) % spreadTable.length];
  const perpX = -start.dy;
  const perpY = start.dx;

  const enemy: EnemyEntity = {
    id: state.nextEntityId++,
    type,
    laneIndex: safeLane,
    x: start.x + perpX * laneOffset,
    y: start.y + perpY * laneOffset,
    pathDistance: 0,
    laneOffset,
    hp: scaledHp,
    maxHp: scaledHp,
    speed: scaledSpeed,
    armor: armorWithProtection(def.armor),
    magicResist: armorWithProtection(def.magicResist ?? 0),
    fireResist: armorWithProtection(def.fireResist ?? 0),
    slowResist: def.slowResist ?? 0,
    stunResist: def.stunResist ?? 0,
    enrageSpeedMult: def.enrageSpeedMult ?? 1,
    flying: Boolean(def.flying),
    healCooldown: def.healCooldown ? def.healCooldown * 0.7 : 0,
    castAnim: 0,
    meleeDamage: def.meleeDamage,
    meleeRate: def.meleeRate,
    attackCooldown: 0.3,
    rangedAttackCooldown: 0.45,
    bounty: scaledBounty,
    livesCost: def.livesCost,
    radius: def.radius,
    engagedBySoldierId: null,
    engagedByHero: false,
    slowTimer: 0,
    slowFactor: 0,
    freezeTimer: 0,
    stunTimer: 0,
    burnTimer: 0,
    burnDps: 0,
    burnTickTimer: 0,
    shockTimer: 0,
    comboCooldown: 0,
    armorShredTimer: 0,
    armorShredAmount: 0,
    facing: start.dx >= 0 ? 1 : -1,
    hurtFlash: 0,
    attackAnim: 0,
    walkPhase: (state.nextEntityId * 1.7) % (Math.PI * 2),
    isBoss: Boolean(def.isBoss),
  };
  state.enemies.push(enemy);
  return enemy;
}

function releaseSoldierEngagement(state: GameState, soldier: SoldierEntity): void {
  if (soldier.engagedEnemyId !== null) {
    const enemy = state.enemies.find((e) => e.id === soldier.engagedEnemyId);
    if (enemy && enemy.engagedBySoldierId === soldier.id) {
      enemy.engagedBySoldierId = null;
    }
    soldier.engagedEnemyId = null;
  }
}

function releaseHeroEngagement(state: GameState): void {
  const h = state.hero;
  if (h.engagedEnemyId !== null) {
    const enemy = state.enemies.find((e) => e.id === h.engagedEnemyId);
    if (enemy) enemy.engagedByHero = false;
    h.engagedEnemyId = null;
  }
}

function releaseEnemyEngagement(state: GameState, enemy: EnemyEntity): void {
  if (enemy.engagedBySoldierId !== null) {
    const soldier = state.soldiers.find((s) => s.id === enemy.engagedBySoldierId);
    if (soldier && soldier.engagedEnemyId === enemy.id) {
      soldier.engagedEnemyId = null;
    }
    enemy.engagedBySoldierId = null;
  }
  if (enemy.engagedByHero) {
    if (state.hero.engagedEnemyId === enemy.id) {
      state.hero.engagedEnemyId = null;
    }
    enemy.engagedByHero = false;
  }
}

export function awardHeroXp(state: GameState, amount: number): void {
  const h = state.hero;
  if (!h.alive || amount <= 0) return;
  h.xp += amount;
  while (h.xpToNext > 0 && h.xp >= h.xpToNext) {
    h.xp -= h.xpToNext;
    h.level += 1;
    const stats = getHeroStatsForLevel(h.level, h.heroId);
    h.maxHp = stats.maxHp;
    h.hp = stats.maxHp;
    h.damage = stats.damage;
    h.armor = stats.armor;
    h.critChance = stats.critChance;
    h.cleaveDamage = stats.cleaveDamage;
    h.xpToNext = stats.xpToNext;
    state.events.push({ type: 'hero_leveled_up', level: h.level, x: h.x, y: h.y });
  }
}

function damageHero(state: GameState, rawDamage: number): void {
  const h = state.hero;
  if (!h.alive) return;
  const reduced = Math.max(1, Math.round(rawDamage * (1 - h.armor)));
  h.hp -= reduced;
  h.hurtFlash = 0.14;
  h.regenDelay = 2.8;
  if (h.hp <= 0) {
    h.hp = 0;
    h.alive = false;
    h.respawnTimer = h.maxRespawn;
    releaseHeroEngagement(state);
    state.events.push({ type: 'hero_died', x: h.x, y: h.y });
  }
}

export function getLootboxDamageMult(state: GameState): number {
  return state.lootBuffs.damageTimer > 0 ? 1 + state.lootBuffs.damageBonus : 1;
}

export function getLootboxAttackSpeedMult(state: GameState): number {
  return state.lootBuffs.attackSpeedTimer > 0 ? 1 + state.lootBuffs.attackSpeedBonus : 1;
}

/**
 * Computes a smooth 0..1 struggle score from live battlefield state.
 * Higher struggle accelerates random lootbox drops to help players stage comebacks.
 */
export function computePlayerStruggleScore(state: GameState): number {
  const lanes = getMapLanes(state.mapId);
  const lifeLossRatio = state.maxLives > 0 ? Math.max(0, 1 - state.lives / state.maxLives) : 0;
  let score = lifeLossRatio * 0.65;

  if (state.elapsedTime - state.lastLeakTime <= 15 && state.lastLeakTime >= 0) {
    score += 0.3;
  }
  if (!state.hero.alive) {
    score += 0.2;
  }

  let dangerCount = 0;
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.hp <= 0) continue;
    const lane = lanes[e.laneIndex];
    if (lane && e.pathDistance / Math.max(1, lane.totalLength) >= 0.75) {
      dangerCount++;
      if (dangerCount >= 3) break;
    }
  }
  score += Math.min(0.35, dangerCount * 0.14);
  return Math.max(0, Math.min(1, score));
}

export function getLootboxSpawnInterval(state: GameState): number {
  const struggle = computePlayerStruggleScore(state);
  return LOOTBOX_BASE_INTERVAL - struggle * (LOOTBOX_BASE_INTERVAL - LOOTBOX_MIN_INTERVAL);
}

export function spawnRandomLootbox(
  state: GameState,
  forcedReward?: LootboxRewardType,
): LootboxEntity | null {
  if (state.status !== 'playing') return null;
  if (state.lootboxes.length >= LOOTBOX_MAX_ACTIVE) return null;

  const mapDef = getMapDef(state.mapId);
  const worldScale = getMapWorldScale(state.mapId);
  const worldW = getMapWorldWidth(state.mapId);
  const worldH = getMapWorldHeight(state.mapId);
  const minX = Math.max(120, Math.round(130 / worldScale));
  const maxX = Math.min(worldW - 140, worldW - Math.round(130 / worldScale));
  const minY = Math.max(92, Math.round(86 / worldScale));
  const maxY = Math.min(worldH - 96, worldH - Math.round(88 / worldScale));
  const dockMaxX = Math.round(315 / worldScale);
  const dockMinY = Math.round(585 / worldScale);

  let chosenX = worldW * 0.5;
  let chosenY = worldH * 0.5;
  let found = false;

  for (let attempt = 0; attempt < 28; attempt++) {
    const cx = minX + simulationRng() * Math.max(40, maxX - minX);
    const cy = minY + simulationRng() * Math.max(40, maxY - minY);

    // Stay clear of bottom-left spell/hero HUD dock
    if (cx < dockMaxX && cy > dockMinY) continue;
    // Stay clear of castle & caves
    if (Math.hypot(cx - mapDef.castlePos.x, cy - mapDef.castlePos.y) < 120) continue;
    let blocked = false;
    for (const cave of mapDef.caves) {
      if (Math.hypot(cx - cave.x, cy - cave.y) < 95) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    // Stay clear of build plots so chests don't obscure tower clicks
    for (const plot of mapDef.plots) {
      if (Math.hypot(cx - plot.x, cy - plot.y) < 56) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    // Spread out from other active lootboxes
    for (const lb of state.lootboxes) {
      if (Math.hypot(cx - lb.x, cy - lb.y) < 105) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    chosenX = Math.round(cx);
    chosenY = Math.round(cy);
    found = true;
    break;
  }

  if (!found) {
    chosenX = Math.round(worldW * (0.35 + simulationRng() * 0.3));
    chosenY = Math.round(worldH * (0.35 + simulationRng() * 0.3));
  }

  let reward: LootboxRewardType;
  if (forcedReward) {
    reward = forcedReward;
  } else {
    const r = simulationRng();
    const struggle = computePlayerStruggleScore(state);
    // Slightly higher gold & combat buff synergy when struggling
    const goldThreshold = struggle >= 0.45 ? 0.34 : 0.38;
    const speedThreshold = goldThreshold + 0.33;
    reward = r < goldThreshold ? 'gold' : r < speedThreshold ? 'attack_speed' : 'damage';
  }

  const box: LootboxEntity = {
    id: state.nextEntityId++,
    x: chosenX,
    y: chosenY,
    reward,
    age: 0,
    ttl: LOOTBOX_TTL,
  };
  state.lootboxes.push(box);
  state.events.push({ type: 'lootbox_spawned', id: box.id, x: box.x, y: box.y, reward: box.reward });
  return box;
}

export function collectLootbox(
  state: GameState,
  lootboxId: number,
): { reward: LootboxRewardType; goldAmount?: number; bonusPct?: number; duration?: number } | null {
  if (state.status !== 'playing') return null;
  const idx = state.lootboxes.findIndex((b) => b.id === lootboxId);
  if (idx < 0) return null;
  const box = state.lootboxes[idx];
  state.lootboxes.splice(idx, 1);
  state.lootboxesOpened += 1;

  const struggle = computePlayerStruggleScore(state);
  if (box.reward === 'gold') {
    const waveNum = Math.max(1, state.currentWave);
    const baseGold = 40 + waveNum * 8 + (state.rampageMode ? state.rampageTier * 10 : 0);
    const goldAmount = Math.round(baseGold * (1 + struggle * 0.3));
    state.gold += goldAmount;
    state.events.push({
      type: 'lootbox_opened',
      id: box.id,
      x: box.x,
      y: box.y,
      reward: 'gold',
      goldAmount,
    });
    return { reward: 'gold', goldAmount };
  }

  if (box.reward === 'attack_speed') {
    state.lootBuffs.attackSpeedBonus = LOOTBOX_SPEED_BONUS;
    state.lootBuffs.attackSpeedTimer = Math.min(
      LOOTBOX_BUFF_MAX_DURATION,
      state.lootBuffs.attackSpeedTimer + LOOTBOX_BUFF_DURATION,
    );
    const bonusPct = Math.round(LOOTBOX_SPEED_BONUS * 100);
    state.events.push({
      type: 'lootbox_opened',
      id: box.id,
      x: box.x,
      y: box.y,
      reward: 'attack_speed',
      bonusPct,
      duration: Math.round(state.lootBuffs.attackSpeedTimer),
    });
    return { reward: 'attack_speed', bonusPct, duration: Math.round(state.lootBuffs.attackSpeedTimer) };
  }

  state.lootBuffs.damageBonus = LOOTBOX_DAMAGE_BONUS;
  state.lootBuffs.damageTimer = Math.min(
    LOOTBOX_BUFF_MAX_DURATION,
    state.lootBuffs.damageTimer + LOOTBOX_BUFF_DURATION,
  );
  const bonusPct = Math.round(LOOTBOX_DAMAGE_BONUS * 100);
  state.events.push({
    type: 'lootbox_opened',
    id: box.id,
    x: box.x,
    y: box.y,
    reward: 'damage',
    bonusPct,
    duration: Math.round(state.lootBuffs.damageTimer),
  });
  return { reward: 'damage', bonusPct, duration: Math.round(state.lootBuffs.damageTimer) };
}

export function collectLootboxAt(
  state: GameState,
  x: number,
  y: number,
  hitRadius = 38,
): { id: number; x: number; y: number; reward: LootboxRewardType; goldAmount?: number; bonusPct?: number; duration?: number } | null {
  let best: LootboxEntity | null = null;
  let bestD = hitRadius;
  for (const lb of state.lootboxes) {
    const d = Math.hypot(lb.x - x, lb.y - y);
    if (d <= bestD) {
      bestD = d;
      best = lb;
    }
  }
  if (!best) return null;
  const res = collectLootbox(state, best.id);
  if (!res) return null;
  return { id: best.id, x: best.x, y: best.y, ...res };
}

function damageEnemy(
  state: GameState,
  enemy: EnemyEntity,
  rawDamage: number,
  damageType: DamageType,
  allowCrit = true,
  stackIndex?: number,
  critChance: number = CRIT_CHANCE,
  source: DamageSourceKey = 'spells',
  armorPierce = 0,
  allowCombo = true,
): void {
  if (enemy.hp <= 0) return;
  const boostedRaw = rawDamage * getLootboxDamageMult(state);
  const shreddedArmor =
    enemy.armorShredTimer && enemy.armorShredTimer > 0
      ? Math.max(0, enemy.armor - (enemy.armorShredAmount ?? 0))
      : enemy.armor;
  const effArmor = shreddedArmor * (1 - Math.max(0, Math.min(1, armorPierce)));
  const { damage: postArmor, resisted } = computeDamageAfterArmor(
    boostedRaw,
    damageType,
    effArmor,
    enemy.magicResist,
    enemy.fireResist,
  );
  const varied = rollDamageVariance(postArmor);
  const { damage, isCrit } = allowCrit ? rollCriticalDamage(varied, simulationRng, critChance) : { damage: varied, isCrit: false };

  // Elemental Tower Combos (reward mixing Ice + Physical/Explosive/Fire/Lightning; calibrated per-enemy CD preserves campaign balance)
  let comboTriggered: { combo: 'shatter' | 'thermal_shock' | 'superconduct'; bonus: number } | null = null;
  const bossComboScale = enemy.isBoss ? 0.35 : 1;
  if (allowCombo && (enemy.comboCooldown ?? 0) <= 0) {
    if ((damageType === 'physical' || damageType === 'explosive') && enemy.freezeTimer > 0) {
      // SHATTER: Physical/Artillery slams a Frozen enemy for +14% brittle bonus damage!
      comboTriggered = { combo: 'shatter', bonus: Math.max(1, Math.round(damage * 0.14 * bossComboScale)) };
      enemy.comboCooldown = 5.5;
    } else if (
      (damageType === 'fire' && (enemy.freezeTimer > 0 || enemy.slowTimer > 0)) ||
      (damageType === 'frost' && enemy.burnTimer > 0)
    ) {
      // THERMAL SHOCK: Fire + Frost triggers a scalding steam burst (+10% dmg) & armor shred!
      comboTriggered = { combo: 'thermal_shock', bonus: Math.max(1, Math.round(damage * 0.1 * bossComboScale)) };
      enemy.armorShredTimer = 1.6;
      enemy.armorShredAmount = enemy.isBoss ? 0.03 : 0.06;
      enemy.comboCooldown = 5.6;
    } else if (damageType === 'magic' && source === 'mage' && (enemy.freezeTimer > 0 || enemy.slowTimer > 0)) {
      // SUPERCONDUCT: Lightning hitting Chilled/Frozen target deals +12% bonus & arcs to a nearby foe!
      comboTriggered = { combo: 'superconduct', bonus: Math.max(1, Math.round(damage * 0.12 * bossComboScale)) };
      enemy.comboCooldown = 5.5;
    }
  }

  const totalDamage = damage + (comboTriggered ? comboTriggered.bonus : 0);
  const effectiveDealt = Math.min(enemy.hp, totalDamage);
  state.damageStats[source] += Math.max(0, Math.round(effectiveDealt));
  enemy.hp -= totalDamage;
  enemy.hurtFlash = 0.12;
  if (damageType === 'fire') {
    enemy.burnTimer = Math.max(enemy.burnTimer, 2.2);
  } else if (damageType === 'magic' && source === 'mage') {
    enemy.shockTimer = Math.max(enemy.shockTimer, 1.15);
  }
  state.events.push({
    type: 'damage_dealt',
    enemyId: enemy.id,
    x: enemy.x,
    y: enemy.y - enemy.radius - (enemy.flying ? 26 : 6),
    amount: totalDamage,
    damageType,
    resisted,
    isCrit,
    source,
    stackIndex,
  });

  if (comboTriggered) {
    let arcToX: number | undefined;
    let arcToY: number | undefined;
    if (comboTriggered.combo === 'superconduct') {
      // Arc conductive surge to 1 nearest living enemy within 105px!
      let bestNear: EnemyEntity | null = null;
      let bestDistSq = 105 * 105;
      for (let i = 0; i < state.enemies.length; i++) {
        const other = state.enemies[i];
        if (other.id === enemy.id || other.hp <= 0) continue;
        const dSq = (other.x - enemy.x) * (other.x - enemy.x) + (other.y - enemy.y) * (other.y - enemy.y);
        if (dSq <= bestDistSq) {
          bestDistSq = dSq;
          bestNear = other;
        }
      }
      if (bestNear) {
        arcToX = bestNear.x;
        arcToY = bestNear.y - (bestNear.flying ? 26 : 10);
        const arcRaw = Math.max(1, Math.round(damage * 0.14));
        const { damage: arcDmg, resisted: arcResisted } = computeDamageAfterArmor(
          arcRaw,
          'magic',
          bestNear.armor,
          bestNear.magicResist,
          bestNear.fireResist,
        );
        const effArc = Math.min(bestNear.hp, arcDmg);
        state.damageStats[source] += Math.max(0, Math.round(effArc));
        bestNear.hp -= arcDmg;
        bestNear.hurtFlash = 0.1;
        bestNear.shockTimer = Math.max(bestNear.shockTimer, 0.8);
        state.events.push({
          type: 'damage_dealt',
          enemyId: bestNear.id,
          x: bestNear.x,
          y: bestNear.y - bestNear.radius - (bestNear.flying ? 26 : 6),
          amount: arcDmg,
          damageType: 'magic',
          resisted: arcResisted,
          isCrit: false,
          source,
        });
        if (bestNear.hp <= 0) {
          killEnemy(state, bestNear);
        }
      }
    }
    state.events.push({
      type: 'elemental_combo',
      combo: comboTriggered.combo,
      x: enemy.x,
      y: enemy.y - (enemy.flying ? 26 : 10),
      bonusDamage: comboTriggered.bonus,
      arcToX,
      arcToY,
    });
  }

  if (enemy.hp <= 0) {
    killEnemy(state, enemy);
  }
}

function killEnemy(state: GameState, enemy: EnemyEntity): void {
  releaseEnemyEngagement(state, enemy);
  if (enemy.freezeTimer > 0) {
    state.events.push({
      type: 'enemy_thawed',
      x: enemy.x,
      y: enemy.y,
      radius: enemy.radius,
      shattered: true,
    });
  }
  const diff = DIFFICULTIES[state.difficulty];
  state.gold += enemy.bounty;
  state.enemiesKilled += 1;
  if (state.rampageMode) {
    state.rampageKills += 1;
  }
  state.score += Math.round((enemy.bounty * 10 + (enemy.isBoss ? 1500 : 0)) * diff.scoreMult);
  state.events.push({
    type: 'enemy_killed',
    x: enemy.x,
    y: enemy.y,
    enemyType: enemy.type,
    bounty: enemy.bounty,
    facing: enemy.facing,
  });

  // Bone Juggernaut splits into fast brood minions right where it fell!
  const split = ENEMY_DEFS[enemy.type].splitOnDeath;
  if (split) {
    const lane = getMapLanes(state.mapId)[enemy.laneIndex];
    for (let k = 0; k < split.count; k++) {
      const child = spawnEnemy(state, split.type, enemy.laneIndex);
      child.hp = Math.round(child.maxHp * 0.65);
      child.maxHp = child.hp;
      const offsetDist = Math.max(0, Math.min(lane.totalLength - 10, enemy.pathDistance + (k - 1) * 18));
      child.pathDistance = offsetDist;
      const pt = samplePath(lane, offsetDist);
      const perpX = -pt.dy;
      const perpY = pt.dx;
      const lat = (k - (split.count - 1) / 2) * 14;
      child.laneOffset = lat;
      child.x = pt.x + perpX * lat;
      child.y = pt.y + perpY * lat;
    }
  }
}

function damageSoldier(state: GameState, soldier: SoldierEntity, rawDamage: number, armorPierce = 0): void {
  if (soldier.hp <= 0) return;
  const effArmor = soldier.armor * (1 - armorPierce);
  const reduced = Math.max(1, Math.round(rawDamage * (1 - effArmor)));
  soldier.hp -= reduced;
  soldier.hurtFlash = 0.14;
  soldier.regenDelay = SOLDIER_REGEN_DELAY;

  if (soldier.hp <= 0) {
    releaseSoldierEngagement(state, soldier);
    if (soldier.towerId !== null) {
      const parent = state.towers.find((t) => t.id === soldier.towerId && t.type === 'barracks');
      if (parent) {
        const stats = getTowerStats(parent);
        if (!parent.respawnTimers) parent.respawnTimers = [];
        parent.respawnTimers[soldier.slotIndex] = stats.respawnTime ?? 9.5;
      }
    }
    state.events.push({ type: 'soldier_died', x: soldier.x, y: soldier.y });
  }
}

function scoreEnemyForTargeting(
  enemy: EnemyEntity,
  mode: TargetingMode,
  dSq: number,
  lanes?: { totalLength: number }[],
): number {
  if (mode === 'first') {
    const len = lanes?.[enemy.laneIndex]?.totalLength ?? 1;
    return lanes ? enemy.pathDistance / Math.max(1, len) : enemy.pathDistance;
  }
  if (mode === 'last') {
    const len = lanes?.[enemy.laneIndex]?.totalLength ?? 1;
    return -(lanes ? enemy.pathDistance / Math.max(1, len) : enemy.pathDistance);
  }
  if (mode === 'strongest') {
    return enemy.hp * 1000 + enemy.pathDistance * 0.01;
  }
  if (mode === 'weakest') {
    return -enemy.hp * 1000 + enemy.pathDistance * 0.01;
  }
  return -dSq;
}

export function selectTowerTargets(
  enemies: EnemyEntity[],
  originX: number,
  originY: number,
  range: number,
  mode: TargetingMode = 'first',
  canHitFlying = true,
  maxTargets = 1,
  lanes?: { totalLength: number }[],
): EnemyEntity[] {
  const rangeSq = range * range;
  let count = 0;

  const evalEnemy = (enemy: EnemyEntity) => {
    if (enemy.hp <= 0) return;
    if (enemy.flying && !canHitFlying) return;
    const dx = enemy.x - originX;
    const dy = enemy.y - originY;
    const dSq = dx * dx + dy * dy;
    if (dSq > rangeSq) return;
    const score = scoreEnemyForTargeting(enemy, mode, dSq, lanes);
    if (count < targetScoreScratch.length) {
      targetScoreScratch[count].enemy = enemy;
      targetScoreScratch[count].score = score;
    } else {
      targetScoreScratch.push({ enemy, score });
    }
    count++;
  };

  if (spatialSourceEnemies === enemies && range < 640) {
    const minCx = Math.floor((originX - range) / SPATIAL_CELL_SIZE) + 64;
    const maxCx = Math.floor((originX + range) / SPATIAL_CELL_SIZE) + 64;
    const minCy = Math.floor((originY - range) / SPATIAL_CELL_SIZE) + 64;
    const maxCy = Math.floor((originY + range) / SPATIAL_CELL_SIZE) + 64;
    for (let cy = minCy; cy <= maxCy; cy++) {
      const rowOffset = cy * SPATIAL_KEY_STRIDE;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = spatialGrid.get(rowOffset + cx);
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          evalEnemy(bucket[i]);
        }
      }
    }
  } else {
    for (let i = 0; i < enemies.length; i++) {
      evalEnemy(enemies[i]);
    }
  }

  // Partial selection sort for top maxTargets with deterministic enemy.id tie-break
  const take = Math.min(maxTargets, count);
  const out: EnemyEntity[] = new Array(take);
  for (let k = 0; k < take; k++) {
    let bestIdx = k;
    let bestScore = targetScoreScratch[k].score;
    let bestId = targetScoreScratch[k].enemy.id;
    for (let j = k + 1; j < count; j++) {
      const s = targetScoreScratch[j].score;
      const eid = targetScoreScratch[j].enemy.id;
      if (s > bestScore || (s === bestScore && eid < bestId)) {
        bestScore = s;
        bestId = eid;
        bestIdx = j;
      }
    }
    if (bestIdx !== k) {
      const tmp = targetScoreScratch[k];
      targetScoreScratch[k] = targetScoreScratch[bestIdx];
      targetScoreScratch[bestIdx] = tmp;
    }
    out[k] = targetScoreScratch[k].enemy;
  }
  return out;
}

export function selectTowerTarget(
  enemies: EnemyEntity[],
  originX: number,
  originY: number,
  range: number,
  mode: TargetingMode = 'first',
  canHitFlying = true,
  lanes?: { totalLength: number }[],
): EnemyEntity | null {
  const rangeSq = range * range;
  let bestEnemy: EnemyEntity | null = null;
  let bestScore = -Infinity;

  const evalEnemy = (enemy: EnemyEntity) => {
    if (enemy.hp <= 0) return;
    if (enemy.flying && !canHitFlying) return;
    const dx = enemy.x - originX;
    const dy = enemy.y - originY;
    const dSq = dx * dx + dy * dy;
    if (dSq > rangeSq) return;
    const score = scoreEnemyForTargeting(enemy, mode, dSq, lanes);
    if (score > bestScore || (score === bestScore && (!bestEnemy || enemy.id < bestEnemy.id))) {
      bestScore = score;
      bestEnemy = enemy;
    }
  };

  if (spatialSourceEnemies === enemies && range < 640) {
    const minCx = Math.floor((originX - range) / SPATIAL_CELL_SIZE) + 64;
    const maxCx = Math.floor((originX + range) / SPATIAL_CELL_SIZE) + 64;
    const minCy = Math.floor((originY - range) / SPATIAL_CELL_SIZE) + 64;
    const maxCy = Math.floor((originY + range) / SPATIAL_CELL_SIZE) + 64;
    for (let cy = minCy; cy <= maxCy; cy++) {
      const rowOffset = cy * SPATIAL_KEY_STRIDE;
      for (let cx = minCx; cx <= maxCx; cx++) {
        const bucket = spatialGrid.get(rowOffset + cx);
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          evalEnemy(bucket[i]);
        }
      }
    }
  } else {
    for (let i = 0; i < enemies.length; i++) {
      evalEnemy(enemies[i]);
    }
  }
  return bestEnemy;
}

export function selectFirstTarget(
  enemies: EnemyEntity[],
  originX: number,
  originY: number,
  range: number,
): EnemyEntity | null {
  return selectTowerTarget(enemies, originX, originY, range, 'first', true);
}

export function computeStars(lives: number, maxLives: number): number {
  const ratio = maxLives > 0 ? lives / maxLives : 0;
  if (ratio >= 0.85) return 3;
  if (ratio >= 0.45) return 2;
  return 1;
}

export function stepSimulation(state: GameState, rawDt: number): void {
  if (state.status !== 'playing' || state.paused) return;

  const totalDt = Math.min(rawDt, 0.1) * state.speedMultiplier;
  if (totalDt <= 0) return;

  // Sub-step high speeds (2x/3x) into chunks <= 0.05s so path corners, cooldowns & projectiles stay exact
  const subSteps = totalDt > 0.055 ? Math.ceil(totalDt / 0.05) : 1;
  const subDt = totalDt / subSteps;
  for (let s = 0; s < subSteps; s++) {
    if (state.status !== 'playing' || state.paused) break;
    stepSimulationSingle(state, subDt);
  }
}

function stepSimulationSingle(state: GameState, dt: number): void {

  const mapDef = getMapDef(state.mapId);
  const lanes = getMapLanes(state.mapId);
  const diff = DIFFICULTIES[state.difficulty];
  const campaign = state.rampageMode ? undefined : getCampaignEnemyDifficulty(state.mapId, state.difficulty);
  const enemyHpMult = campaign?.hpMult ?? diff.hpMult;
  state.elapsedTime += dt;

  // 1. Spell cooldowns
  state.spells.reinforcements.cooldownRemaining = Math.max(0, state.spells.reinforcements.cooldownRemaining - dt);
  state.spells.meteor.cooldownRemaining = Math.max(0, state.spells.meteor.cooldownRemaining - dt);

  // 2. Wave spawning & countdown (or Continuous Rampage Director after Wave 10!)
  if (state.rampageMode) {
    state.rampageElapsed += dt;
    const nextTier = Math.floor(state.rampageElapsed / 25) + 1;
    if (nextTier > state.rampageTier) {
      state.rampageTier = nextTier;
      state.events.push({ type: 'rampage_tier_up', tier: nextTier });
    }

    const rampagePool: EnemyType[] = [
      'goblin',
      'spider',
      'orc',
      'berserker',
      'bat',
      'gargoyle',
      'shaman',
      'necromancer',
      'knight',
      'minotaur',
      'deathknight',
      'cinderdrake',
      'spellbreaker',
      'shadowarcher',
      'juggernaut',
      'dragon',
    ];
    state.rampageSpawnTimer -= dt;
    if (state.rampageSpawnTimer <= 0) {
      const interval = Math.max(0.28, 0.96 - state.rampageTier * 0.055);
      state.rampageSpawnTimer += interval;
      const pickIdx = Math.floor(simulationRng() * rampagePool.length);
      const laneIdx = Math.floor(simulationRng() * lanes.length);
      spawnEnemy(state, rampagePool[pickIdx], laneIdx);
      // Higher Rampage tiers occasionally spawn twin pairs across lanes!
      if (state.rampageTier >= 3 && simulationRng() < Math.min(0.55, 0.16 + state.rampageTier * 0.05)) {
        const pick2 = Math.floor(simulationRng() * rampagePool.length);
        spawnEnemy(state, rampagePool[pick2], (laneIdx + 1) % lanes.length);
      }
    }

    state.rampageBossTimer -= dt;
    if (state.rampageBossTimer <= 0) {
      state.rampageBossTimer += Math.max(28, 46 - state.rampageTier * 2);
      const bossPool: EnemyType[] = ['troll', 'yeti', 'golem', 'elderdragon', 'voiddragon'];
      const bType = bossPool[Math.floor(simulationRng() * bossPool.length)];
      spawnEnemy(state, bType, Math.floor(simulationRng() * lanes.length));
    }
  } else {
    if (state.spawnQueue.length > 0) {
      for (let i = state.spawnQueue.length - 1; i >= 0; i--) {
        state.spawnQueue[i].timeRemaining -= dt;
        if (state.spawnQueue[i].timeRemaining <= 0) {
          const task = state.spawnQueue[i];
          state.spawnQueue.splice(i, 1);
          spawnEnemy(state, task.type, task.laneIndex);
        }
      }
      if (state.spawnQueue.length === 0) {
        state.spawningActive = false;
        if (state.currentWave < state.totalWaves) {
          state.canCallNextWave = true;
          state.waveCountdown = state.waveCountdownMax;
        }
      }
    }

    if (state.waveCountdown !== null && state.currentWave < state.totalWaves) {
      state.waveCountdown -= dt;
      if (state.waveCountdown <= 0) {
        startWaveInternal(state, state.currentWave + 1, 0);
      }
    }
  }

  // 3. Pending Meteor Strikes (hits ground & flying!)
  for (let i = state.pendingMeteors.length - 1; i >= 0; i--) {
    const m = state.pendingMeteors[i];
    m.elapsed += dt;
    if (m.elapsed >= m.duration) {
      state.pendingMeteors.splice(i, 1);
      state.events.push({ type: 'explosion', x: m.targetX, y: m.targetY, radius: m.radius, isMeteor: true });
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const dist = Math.hypot(enemy.x - m.targetX, enemy.y - m.targetY);
        if (dist <= m.radius + enemy.radius) {
          const falloff = dist <= m.radius * 0.55 ? 1 : 0.72;
          damageEnemy(state, enemy, m.damage * falloff, 'magic', true, undefined, CRIT_CHANCE, 'spells');
        }
      }
    }
  }

  // Build O(1) entity lookup tables & spatial hash grid once per tick
  tickEnemyById.clear();
  for (let i = 0; i < state.enemies.length; i++) {
    const e = state.enemies[i];
    if (e.hp > 0) tickEnemyById.set(e.id, e);
  }
  rebuildEnemySpatialGrid(state.enemies);
  tickSoldierById.clear();
  for (let i = 0; i < state.soldiers.length; i++) {
    const s = state.soldiers[i];
    if (s.hp > 0) tickSoldierById.set(s.id, s);
  }

  // 3b. Burning Crater Zones (from Artillery & Hydra)
  for (let i = state.burnZones.length - 1; i >= 0; i--) {
    const bz = state.burnZones[i];
    bz.remaining -= dt;
    bz.tickTimer -= dt;
    if (bz.tickTimer <= 0) {
      bz.tickTimer += 0.5;
      for (let j = 0; j < state.enemies.length; j++) {
        const enemy = state.enemies[j];
        if (enemy.hp <= 0 || enemy.flying) continue;
        const rSum = bz.radius + enemy.radius;
        const bdx = enemy.x - bz.x;
        const bdy = enemy.y - bz.y;
        if (bdx * bdx + bdy * bdy <= rSum * rSum) {
          enemy.burnTimer = Math.max(enemy.burnTimer, 1.8);
          damageEnemy(state, enemy, bz.dps * 0.5, 'explosive', true, undefined, CRIT_CHANCE, bz.source ?? 'artillery');
        }
      }
    }
    if (bz.remaining <= 0) {
      state.burnZones.splice(i, 1);
    }
  }

  // 3c. Adaptive Random Battlefield Lootboxes & Active Buff Timers
  if (state.lootBuffs.attackSpeedTimer > 0) {
    state.lootBuffs.attackSpeedTimer = Math.max(0, state.lootBuffs.attackSpeedTimer - dt);
    if (state.lootBuffs.attackSpeedTimer === 0) state.lootBuffs.attackSpeedBonus = 0;
  }
  if (state.lootBuffs.damageTimer > 0) {
    state.lootBuffs.damageTimer = Math.max(0, state.lootBuffs.damageTimer - dt);
    if (state.lootBuffs.damageTimer === 0) state.lootBuffs.damageBonus = 0;
  }
  for (let i = state.lootboxes.length - 1; i >= 0; i--) {
    const lb = state.lootboxes[i];
    lb.age += dt;
    if (lb.age >= lb.ttl) {
      state.lootboxes.splice(i, 1);
    }
  }
  if (state.waveInProgress || state.enemies.length > 0 || state.rampageMode) {
    const adaptiveInterval = getLootboxSpawnInterval(state);
    // Clamp remaining timer down smoothly when player starts struggling mid-interval!
    if (state.lootboxSpawnTimer > adaptiveInterval) {
      state.lootboxSpawnTimer = adaptiveInterval;
    }
    state.lootboxSpawnTimer -= dt;
    if (state.lootboxSpawnTimer <= 0) {
      if (state.lootboxes.length < LOOTBOX_MAX_ACTIVE) {
        spawnRandomLootbox(state);
      }
      state.lootboxSpawnTimer = getLootboxSpawnInterval(state) * (0.85 + simulationRng() * 0.3);
    }
  }

  // 3d. Mage Lv.5 Ultimate: Active Lightning Storm Zones (3s continuous multi-bolt AoE!)
  for (let i = state.stormZones.length - 1; i >= 0; i--) {
    const sz = state.stormZones[i];
    sz.remaining -= dt;
    sz.strikeTimer -= dt;
    if (sz.strikeTimer <= 0) {
      sz.strikeTimer += 0.28;
      const inStorm: EnemyEntity[] = [];
      for (let j = 0; j < state.enemies.length; j++) {
        const e = state.enemies[j];
        if (e.hp <= 0) continue;
        const rSum = sz.radius + e.radius;
        const dx = e.x - sz.x;
        const dy = e.y - sz.y;
        if (dx * dx + dy * dy <= rSum * rSum) {
          inStorm.push(e);
        }
      }
      if (inStorm.length > 0) {
        // Strike up to 3 enemies inside the storm per pulse
        const strikeCount = Math.min(3, inStorm.length);
        for (let k = 0; k < strikeCount; k++) {
          const pick = inStorm[(Math.floor(simulationRng() * inStorm.length) + k) % inStorm.length];
          if (pick.hp <= 0) continue;
          const sx = pick.x;
          const sy = pick.y - (pick.flying ? 26 : 8);
          damageEnemy(state, pick, sz.damagePerStrike, 'magic', true, undefined, sz.critChance, 'mage');
          if (pick.hp > 0) {
            applyEnemyStun(state, pick, 0.35);
          }
          state.events.push({ type: 'ult_mage_storm_bolt', x: sz.x, y: sz.y, targetX: sx, targetY: sy });
        }
      } else {
        // Ambient crackle strike inside the storm cloud even between packs
        const a = simulationRng() * Math.PI * 2;
        const r = simulationRng() * sz.radius * 0.75;
        state.events.push({
          type: 'ult_mage_storm_bolt',
          x: sz.x,
          y: sz.y,
          targetX: sz.x + Math.cos(a) * r,
          targetY: sz.y + Math.sin(a) * r,
        });
      }
    }
    if (sz.remaining <= 0) {
      state.stormZones.splice(i, 1);
    }
  }

  // 3e. Ice Lv.5 Ultimate: Rolling Avalanche Giant Snowballs (line of fire + 1s freeze!)
  for (let i = state.avalanches.length - 1; i >= 0; i--) {
    const av = state.avalanches[i];
    const stepD = av.speed * dt;
    av.x += Math.cos(av.angle) * stepD;
    av.y += Math.sin(av.angle) * stepD;
    av.distanceTraveled += stepD;

    const hitSet = new Set(av.hitEnemyIds);
    for (let j = 0; j < state.enemies.length; j++) {
      const e = state.enemies[j];
      if (e.hp <= 0 || hitSet.has(e.id)) continue;
      const rSum = av.radius + e.radius;
      const dx = e.x - av.x;
      const dy = e.y - av.y;
      if (dx * dx + dy * dy <= rSum * rSum) {
        hitSet.add(e.id);
        av.hitEnemyIds.push(e.id);
        e.freezeTimer = Math.max(e.freezeTimer, av.freezeDuration);
        const appliedSlow = av.slowFactor * (1 - e.slowResist);
        e.slowFactor = Math.max(e.slowFactor, appliedSlow);
        e.slowTimer = Math.max(e.slowTimer, av.slowDuration * (1 - e.slowResist * 0.35));
        state.events.push({ type: 'enemy_frozen', x: e.x, y: e.y, duration: av.freezeDuration });
        damageEnemy(state, e, av.damage, 'frost', true, undefined, av.critChance, 'ice');
      }
    }

    if (av.distanceTraveled >= av.maxDistance) {
      state.avalanches.splice(i, 1);
    }
  }

  // 4. Tower attacks (Standardized Lv.1-5 Basic + Secondary + Lv.5 Ultimate!)
  const lootSpeedMult = getLootboxAttackSpeedMult(state);
  const shinobiSpeedMult = getShinobiAuraSpeedMult(state);
  const shinobiCritBonus = getShinobiAuraCritBonus(state);
  const lootAtkDt = dt * lootSpeedMult * shinobiSpeedMult;
  for (const tower of state.towers) {
    const def = TOWER_DEFS[tower.type];
    const stats = getTowerStats(tower);
    const effCrit = Math.min(0.85, (stats.critChance ?? CRIT_CHANCE) + shinobiCritBonus);

    tower.cooldown = Math.max(0, tower.cooldown - (tower.type === 'ice' ? dt : lootAtkDt));
    tower.secondaryCooldown = Math.max(0, tower.secondaryCooldown - (tower.type === 'ice' ? lootAtkDt : dt));
    if (tower.level >= 5 && stats.ultimateCooldown) {
      tower.ultimateCooldown = Math.max(0, tower.ultimateCooldown - dt);
    }
    tower.fireAnim = Math.max(0, tower.fireAnim - dt * 2.8);

    // 4-0. Barracks — respawns fallen infantry (2/4/6/8/10), Lv.1-5 Warhorn Rally (7s->6s->5s), Lv.5 Royal Charge Ultimate (10s)
    if (tower.type === 'barracks') {
      const maxTroops = stats.soldierCount ?? tower.level * 2;
      if (!tower.respawnTimers) {
        tower.respawnTimers = Array.from({ length: maxTroops }, () => 0);
      }
      for (let slot = 0; slot < maxTroops; slot++) {
        const aliveInSlot = state.soldiers.some(
          (s) => s.towerId === tower.id && s.slotIndex === slot && s.hp > 0,
        );
        if (aliveInSlot) {
          tower.respawnTimers[slot] = 0;
        } else {
          const cur = tower.respawnTimers[slot] ?? 0;
          if (cur > 0) {
            tower.respawnTimers[slot] = Math.max(0, cur - dt);
          }
          if (tower.respawnTimers[slot] <= 0) {
            spawnBarracksSoldier(state, tower, slot, true);
            tower.fireAnim = 0.8;
          }
        }
      }

      // Barracks Lv.5 Ultimate: ROYAL CHARGE (10s CD: golden shockwave stun + full squad heal & fury!)
      if (tower.level >= 5 && stats.ultimateCooldown && tower.ultimateCooldown <= 0) {
        const rallyX = tower.rallyX ?? tower.x;
        const rallyY = tower.rallyY ?? tower.y;
        const ultR = stats.ultimateRadius ?? 175;
        const squad = state.soldiers.filter((s) => s.towerId === tower.id && s.hp > 0);
        const nearbyEnemies = state.enemies.filter(
          (e) => e.hp > 0 && !e.flying && Math.hypot(e.x - rallyX, e.y - rallyY) <= ultR + e.radius,
        );
        if (nearbyEnemies.length > 0) {
          tower.ultimateCooldown = stats.ultimateCooldown;
          tower.fireAnim = 1.0;
          for (const s of squad) {
            s.hp = s.maxHp;
            s.buffTimer = Math.max(s.buffTimer ?? 0, 5.5);
          }
          const ultDmg = (stats.ultimateDamage ?? 19500) * getWarriorRallyMult(state, 'barracks');
          const stunDur = stats.ultimateDuration ?? 1.2;
          for (const e of nearbyEnemies) {
            damageEnemy(state, e, ultDmg, 'physical', true, undefined, effCrit, 'barracks');
            if (e.hp > 0) applyEnemyStun(state, e, stunDur);
          }
          state.events.push({ type: 'ult_barracks_charge', x: rallyX, y: rallyY, radius: ultR });
        }
      }

      // Barracks Lv.1-5 Secondary Skill: WARHORN RALLY (7s -> 6s -> 5s CD)
      if (stats.spellCooldown && tower.secondaryCooldown <= 0) {
        const rallyX = tower.rallyX ?? tower.x;
        const rallyY = tower.rallyY ?? tower.y;
        const spellR = stats.spellRadius ?? 115;
        const squad = state.soldiers.filter((s) => s.towerId === tower.id && s.hp > 0);
        const nearbyGroundEnemies = state.enemies.filter(
          (e) => e.hp > 0 && !e.flying && Math.hypot(e.x - rallyX, e.y - rallyY) <= spellR + e.radius,
        );
        const anyWounded = squad.some((s) => s.hp < s.maxHp * 0.88);
        if (squad.length > 0 && (nearbyGroundEnemies.length > 0 || anyWounded)) {
          tower.secondaryCooldown = stats.spellCooldown;
          tower.fireAnim = 1.0;
          const healFrac = stats.spellHealFraction ?? 0.35;
          const buffDur = stats.spellBuffDuration ?? 3.5;
          const healedPositions: Vec2[] = [];
          for (const s of squad) {
            s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * healFrac));
            s.buffTimer = Math.max(s.buffTimer ?? 0, buffDur);
            healedPositions.push({ x: s.x, y: s.y });
          }
          for (const e of nearbyGroundEnemies) {
            damageEnemy(
              state,
              e,
              (stats.spellDamage ?? 2400) * getWarriorRallyMult(state, 'barracks'),
              'physical',
              true,
              undefined,
              effCrit,
              'barracks',
            );
          }
          state.events.push({
            type: 'barracks_warhorn',
            x: rallyX,
            y: rallyY,
            radius: spellR,
            healedPositions,
          });
        }
      }
      continue;
    }

    if (tower.type === 'ice') {
      // Ice Lv.5 Ultimate: AVALANCHE (10s CD: giant rolling snowball down a line of fire, freezing for 1s!)
      if (tower.level >= 5 && stats.ultimateCooldown && tower.ultimateCooldown <= 0) {
        const avTarget = selectTowerTarget(
          state.enemies,
          tower.x,
          tower.y,
          stats.range + 90,
          tower.targeting,
          true,
          lanes,
        );
        if (avTarget) {
          tower.ultimateCooldown = stats.ultimateCooldown;
          tower.fireAnim = 1.0;
          const angle = Math.atan2(avTarget.y - tower.y, avTarget.x - tower.x);
          tower.aimAngle = angle;
          const avId = state.nextEntityId++;
          const maxDist = 330;
          const avRadius = stats.ultimateRadius ?? 72;
          state.avalanches.push({
            id: avId,
            fromX: tower.x,
            fromY: tower.y - 12,
            x: tower.x,
            y: tower.y - 12,
            angle,
            speed: 360,
            distanceTraveled: 0,
            maxDistance: maxDist,
            radius: avRadius,
            damage: stats.ultimateDamage ?? 23500,
            freezeDuration: stats.ultimateDuration ?? 1.0,
            slowFactor: stats.slowFactor ?? 0.72,
            slowDuration: stats.slowDuration ?? 5.5,
            critChance: effCrit,
            hitEnemyIds: [],
          });
          state.events.push({
            type: 'ult_ice_avalanche',
            id: avId,
            x: tower.x,
            y: tower.y - 12,
            angle,
            maxDistance: maxDist,
            radius: avRadius,
          });
        }
      }

      // 4a. Ice Lv.1-5 Secondary Skill: Frost Nova Blast (7s -> 6s -> 5s CD)
      if (tower.cooldown <= 0) {
        const inRange = state.enemies.filter(
          (e) => e.hp > 0 && Math.hypot(e.x - tower.x, e.y - tower.y) <= stats.range + e.radius,
        );
        if (inRange.length > 0) {
          tower.maxCooldown = stats.spellCooldown ?? (1 / stats.fireRate);
          tower.cooldown = tower.maxCooldown;
          tower.fireAnim = 1.0;

          const freezeDur = stats.freezeDuration ?? 1.5;
          const baseSlow = stats.slowFactor ?? 0.44;
          const slowDuration = stats.slowDuration ?? 3.4;
          state.events.push({ type: 'frost_nova', x: tower.x, y: tower.y, radius: stats.range, level: tower.level });

          for (const e of inRange) {
            e.freezeTimer = Math.max(e.freezeTimer, freezeDur);
            const appliedSlow = baseSlow * (1 - e.slowResist);
            e.slowFactor = Math.max(e.slowFactor, appliedSlow);
            e.slowTimer = Math.max(e.slowTimer, slowDuration * (1 - e.slowResist * 0.35));
            state.events.push({ type: 'enemy_frozen', x: e.x, y: e.y, duration: freezeDur });
            damageEnemy(state, e, stats.damage, 'frost', true, undefined, effCrit, 'ice');
          }
        }
      }

      // 4b. Ice Basic Attack: Frost Bolt (Lv.1-2 single -> Lv.3 3-enemy bounce -> Lv.4-5 5-enemy bounce!)
      if (tower.secondaryCooldown <= 0 && stats.icicleDamage && stats.icicleFireRate) {
        const icicleCount = stats.icicleTargetCount ?? 1;
        const icicleTargets = selectTowerTargets(
          state.enemies,
          tower.x,
          tower.y,
          stats.range,
          tower.targeting,
          true,
          icicleCount,
          lanes,
        );
        if (icicleTargets.length > 0) {
          tower.secondaryCooldown = 1 / stats.icicleFireRate;
          tower.aimAngle = Math.atan2(icicleTargets[0].y - tower.y, icicleTargets[0].x - tower.x);
          const speed = stats.projectileSpeed ?? 580;
          const muzzleY = tower.y - 36;
          icicleTargets.forEach((target, idx) => {
            const offsetX = icicleTargets.length > 1 ? (idx === 0 ? -12 : 12) : 0;
            const fromX = tower.x + offsetX;
            const dist = Math.hypot(target.x - fromX, target.y - muzzleY);
            state.projectiles.push({
              id: state.nextEntityId++,
              kind: 'icicle',
              variant: tower.level >= 3 ? 'lv4' : 'normal',
              source: 'ice',
              fromX,
              fromY: muzzleY,
              x: fromX,
              y: muzzleY,
              targetX: target.x,
              targetY: target.y - (target.flying ? 26 : 6),
              targetEnemyId: target.id,
              damage: stats.icicleDamage!,
              damageType: 'frost',
              critChance: effCrit,
              splashRadius: 0,
              slowFactor: (stats.slowFactor ?? 0.44) * 0.78,
              slowDuration: (stats.slowDuration ?? 3.4) * 0.72,
              bouncesRemaining: stats.bounceCount ?? 0,
              bounceRadius: stats.bounceRadius ?? 155,
              bounceDamageMult: stats.bounceDamageMult ?? 0.88,
              hitEnemyIds: [],
              speed,
              progress: 0,
              flightDuration: Math.max(0.14, dist / speed),
              elapsed: 0,
              arcHeight: 0,
              angle: Math.atan2(target.y - muzzleY, target.x - fromX),
            });
          });
          state.events.push({ type: 'projectile_fired', kind: 'icicle', x: tower.x, y: muzzleY });
        }
      }
      continue;
    }

    // 4b-0. Fire (Hydra) Lv.5 Ultimate: INFERNO (10s CD: map-wide fire circle + 20 firebolts chaining up to 3 enemies with 5s burn!)
    if (tower.type === 'hydra' && tower.level >= 5 && stats.ultimateCooldown && tower.ultimateCooldown <= 0) {
      const aliveEnemies = state.enemies.filter((e) => e.hp > 0);
      if (aliveEnemies.length > 0) {
        tower.ultimateCooldown = stats.ultimateCooldown;
        tower.fireAnim = 1.0;
        const mapW = getMapWorldWidth(state.mapId);
        const mapH = getMapWorldHeight(state.mapId);
        const mapRadius = Math.hypot(mapW, mapH) * 0.72;
        const ringDmg = stats.ultimateDamage ?? 15000;
        const burnDur = stats.ultimateDuration ?? 5.0;
        const burnDps = stats.burnDps ?? 2800;

        // 1. Blast a massive fire circle across the entire map!
        for (const e of aliveEnemies) {
          if (e.hp <= 0) continue;
          applyEnemyBurn(e, burnDps, burnDur, 'hydra');
          damageEnemy(state, e, ringDmg, 'fire', true, undefined, effCrit, 'hydra');
        }

        // 2. Unleash 20 firebolts radially from the tower, each chaining up to 3 enemies with 5s burn!
        const boltCount = stats.ultimateCount ?? 20;
        const chainMax = stats.ultimateChainCount ?? 3;
        const boltDmg = Math.round(ringDmg * 0.34);
        const muzzleY = tower.y - 44;
        const remainingAlive = state.enemies.filter((e) => e.hp > 0);
        for (let b = 0; b < boltCount; b++) {
          const ang = (Math.PI * 2 * b) / boltCount;
          const target = remainingAlive.length > 0 ? remainingAlive[b % remainingAlive.length] : null;
          const tx = target ? target.x : tower.x + Math.cos(ang) * 320;
          const ty = target ? target.y - (target.flying ? 26 : 8) : muzzleY + Math.sin(ang) * 260;
          const dist = Math.hypot(tx - tower.x, ty - muzzleY);
          const speed = 560;
          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'fireball',
            variant: 'inferno_bolt',
            source: 'hydra',
            fromX: tower.x + Math.cos(ang) * 14,
            fromY: muzzleY + Math.sin(ang) * 10,
            x: tower.x + Math.cos(ang) * 14,
            y: muzzleY + Math.sin(ang) * 10,
            targetX: tx,
            targetY: ty,
            targetEnemyId: target ? target.id : null,
            damage: boltDmg,
            damageType: 'fire',
            critChance: effCrit,
            splashRadius: 34,
            burnDps,
            burnDuration: burnDur,
            bouncesRemaining: chainMax - 1, // main hit + 2 jumps = 3 enemies!
            bounceRadius: 185,
            bounceDamageMult: 0.82,
            hitEnemyIds: [],
            speed,
            progress: 0,
            flightDuration: Math.max(0.16, dist / speed),
            elapsed: 0,
            arcHeight: 0,
            angle: ang,
          });
        }

        state.events.push({
          type: 'ult_fire_inferno',
          x: tower.x,
          y: tower.y - 24,
          mapRadius,
          boltCount,
        });
      }
    }

    // 4b-1. Fire (Hydra) Lv.1-5 Secondary Skill: FLAME BURST (7s -> 6s -> 5s CD)
    if (tower.type === 'hydra' && stats.spellCooldown && tower.secondaryCooldown <= 0) {
      const novaRadius = stats.spellRadius ?? 135;
      const inNova = state.enemies.filter(
        (e) => e.hp > 0 && Math.hypot(e.x - tower.x, e.y - tower.y) <= novaRadius + e.radius,
      );
      if (inNova.length > 0) {
        tower.secondaryCooldown = stats.spellCooldown;
        tower.fireAnim = 1.0;
        const spellDmg = stats.spellDamage ?? 4000;
        const burnDur = stats.burnDuration ?? 3.0;
        const burnDps = stats.burnDps ?? 900;
        for (const e of inNova) {
          applyEnemyBurn(e, burnDps, burnDur, 'hydra');
          damageEnemy(state, e, spellDmg, 'fire', true, undefined, effCrit, 'hydra');
        }
        const lead = inNova.slice().sort((a, b) => b.pathDistance - a.pathDistance)[0];
        if (lead && burnDps > 0) {
          addBurnZone(state, 'hydra', lead.x, lead.y, 68, Math.round(burnDps * 0.9), burnDur);
        }
        state.events.push({
          type: 'hydra_inferno_nova',
          x: tower.x,
          y: tower.y,
          radius: novaRadius,
        });
      }
    }

    // 4b-2. Tri-Head Hydra (Lv.3+ specialization): 3 independent fire-spitting turrets!
    if (tower.type === 'hydra' && tower.specialization === 'tri_hydra') {
      const headCount = stats.independentHeads ?? 3;
      if (!tower.headCooldowns || tower.headCooldowns.length !== headCount) {
        tower.headCooldowns = Array.from({ length: headCount }, (_, idx) => idx * 0.14);
        tower.headFireAnims = Array.from({ length: headCount }, () => 0);
        tower.headAimAngles = Array.from({ length: headCount }, () => 0);
      }
      const headOffsets = [
        { dx: 0, dy: -52 },
        { dx: -21, dy: -36 },
        { dx: 21, dy: -36 },
      ];
      const claimedThisTick = new Set<number>();
      const speed = stats.projectileSpeed ?? 540;

      for (let hIdx = 0; hIdx < headCount; hIdx++) {
        tower.headCooldowns[hIdx] = Math.max(0, tower.headCooldowns[hIdx] - lootAtkDt);
        tower.headFireAnims![hIdx] = Math.max(0, tower.headFireAnims![hIdx] - dt * 3.0);
        if (tower.headCooldowns[hIdx] > 0) continue;

        const candidates = selectTowerTargets(
          state.enemies,
          tower.x,
          tower.y,
          stats.range,
          tower.targeting,
          true,
          Math.max(headCount, 4),
          lanes,
        );
        if (candidates.length === 0) continue;

        const target = candidates.find((c) => !claimedThisTick.has(c.id)) ?? candidates[0];
        claimedThisTick.add(target.id);

        const off = headOffsets[hIdx % headOffsets.length];
        const fromX = tower.x + off.dx;
        const fromY = tower.y + off.dy;
        const aimY = target.y - (target.flying ? 26 : 8);
        const dist = Math.hypot(target.x - fromX, aimY - fromY);

        tower.headCooldowns[hIdx] = 1 / stats.fireRate;
        tower.headFireAnims![hIdx] = 1.0;
        tower.headAimAngles![hIdx] = Math.atan2(aimY - fromY, target.x - fromX);
        tower.fireAnim = Math.max(tower.fireAnim, 0.75);
        tower.aimAngle = tower.headAimAngles![hIdx];

        state.projectiles.push({
          id: state.nextEntityId++,
          kind: 'fireball',
          variant: 'tri_hydra',
          source: 'hydra',
          fromX,
          fromY,
          x: fromX,
          y: fromY,
          targetX: target.x,
          targetY: aimY,
          targetEnemyId: target.id,
          damage: stats.damage,
          damageType: 'fire',
          critChance: effCrit,
          splashRadius: stats.splashRadius ?? 54,
          burnDps: stats.burnDps,
          burnDuration: stats.burnDuration,
          speed,
          progress: 0,
          flightDuration: Math.max(0.14, dist / speed),
          elapsed: 0,
          arcHeight: 0,
          angle: Math.atan2(aimY - fromY, target.x - fromX),
        });
        state.events.push({ type: 'projectile_fired', kind: 'fireball', x: fromX, y: fromY, isHeavy: false });
      }
      continue;
    }

    // 4b-3a. Archer Lv.5 Ultimate: RAIN OF ARROWS (10s CD: wide AoE sky arrow barrage!)
    if (tower.type === 'archer' && tower.level >= 5 && stats.ultimateCooldown && tower.ultimateCooldown <= 0) {
      const rainTarget = selectTowerTarget(state.enemies, tower.x, tower.y, stats.range, tower.targeting, true, lanes);
      if (rainTarget) {
        tower.ultimateCooldown = stats.ultimateCooldown;
        tower.fireAnim = 1.0;
        tower.aimAngle = Math.atan2(rainTarget.y - tower.y, rainTarget.x - tower.x);
        const rainR = stats.ultimateRadius ?? 160;
        const rainDmg = (stats.ultimateDamage ?? 27500) * getWarriorRallyMult(state, 'archer');
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          const d = Math.hypot(e.x - rainTarget.x, e.y - rainTarget.y);
          if (d <= rainR + e.radius) {
            const falloff = d <= rainR * 0.6 ? 1.0 : 0.78;
            damageEnemy(state, e, rainDmg * falloff, 'physical', true, undefined, effCrit, 'archer');
          }
        }
        state.events.push({
          type: 'ult_archer_rain',
          x: rainTarget.x,
          y: rainTarget.y,
          radius: rainR,
          arrowCount: stats.ultimateCount ?? 18,
        });
      }
    }

    // 4b-3b. Archer Lv.1-5 Secondary Skill: WINDBLAST (7s -> 6s -> 5s CD, knocks enemies back!)
    if (tower.type === 'archer' && stats.knockbackCooldown && tower.secondaryCooldown <= 0) {
      const kbTargets = selectTowerTargets(
        state.enemies,
        tower.x,
        tower.y,
        stats.range,
        'first',
        true,
        stats.knockbackMaxTargets ?? 4,
        lanes,
      );
      if (kbTargets.length > 0) {
        tower.secondaryCooldown = stats.knockbackCooldown;
        tower.fireAnim = 1.0;
        const primaryKb = kbTargets[0];
        const blastAngle = Math.atan2(primaryKb.y - tower.y, primaryKb.x - tower.x);
        tower.aimAngle = blastAngle;
        const basePush = stats.knockbackDistance ?? 85;
        const pushedTargets: { fromX: number; fromY: number; toX: number; toY: number }[] = [];
        const kbDmg = (stats.spellDamage ?? stats.damage * 1.2) * getWarriorRallyMult(state, 'archer');

        for (const e of kbTargets) {
          const fromX = e.x;
          const fromY = e.y;
          releaseEnemyEngagement(state, e);
          const armorWeightResist = 1 - e.armor * 0.55;
          const stunKbResist = 1 - (e.stunResist ?? 0) * 0.65;
          const rawPush = basePush * armorWeightResist * stunKbResist;
          const pushDist = e.isBoss ? Math.round(rawPush * 0.45) : Math.round(rawPush);
          e.pathDistance = Math.max(0, e.pathDistance - pushDist);
          const lane = lanes[e.laneIndex];
          const newPos = samplePath(lane, e.pathDistance);
          const perpX = -newPos.dy;
          const perpY = newPos.dx;
          e.x = newPos.x + perpX * e.laneOffset;
          e.y = newPos.y + perpY * e.laneOffset;
          pushedTargets.push({ fromX, fromY, toX: e.x, toY: e.y });
          damageEnemy(state, e, kbDmg, 'physical', true, undefined, effCrit, 'archer');
        }

        if (spatialSourceEnemies === state.enemies) {
          rebuildEnemySpatialGrid(state.enemies);
        }

        state.events.push({
          type: 'archer_windblast',
          fromX: tower.x,
          fromY: tower.y - 36,
          angle: blastAngle,
          range: stats.range,
          pushedTargets,
        });
      }
    }

    // 4b-4a. Mage Lv.5 Ultimate: LIGHTNING STORM (10s CD: 3-second large AoE thundercloud storm!)
    if (tower.type === 'mage' && tower.level >= 5 && stats.ultimateCooldown && tower.ultimateCooldown <= 0) {
      const stormTarget = selectTowerTarget(state.enemies, tower.x, tower.y, stats.range + 60, tower.targeting, true, lanes);
      if (stormTarget) {
        tower.ultimateCooldown = stats.ultimateCooldown;
        tower.fireAnim = 1.0;
        tower.aimAngle = Math.atan2(stormTarget.y - tower.y, stormTarget.x - tower.x);
        const dur = stats.ultimateDuration ?? 3.0;
        const rad = stats.ultimateRadius ?? 165;
        state.stormZones.push({
          id: state.nextEntityId++,
          x: stormTarget.x,
          y: stormTarget.y,
          radius: rad,
          damagePerStrike: stats.ultimateDamage ?? 7400,
          remaining: dur,
          maxDuration: dur,
          strikeTimer: 0.05,
          critChance: effCrit,
        });
        state.events.push({
          type: 'ult_mage_storm',
          x: stormTarget.x,
          y: stormTarget.y,
          radius: rad,
          duration: dur,
        });
      }
    }

    // 4b-4b. Mage Lv.1-5 Secondary Skill: THUNDER SPEAR (7s -> 6s -> 5s CD: huge single-target lightning lance!)
    if (tower.type === 'mage' && stats.spellCooldown && tower.secondaryCooldown <= 0) {
      const spearTarget = selectTowerTarget(state.enemies, tower.x, tower.y, stats.range, 'strongest', true, lanes);
      if (spearTarget) {
        tower.secondaryCooldown = stats.spellCooldown;
        tower.fireAnim = 1.0;
        tower.aimAngle = Math.atan2(spearTarget.y - tower.y, spearTarget.x - tower.x);
        const sx = spearTarget.x;
        const sy = spearTarget.y - (spearTarget.flying ? 26 : 10);
        damageEnemy(state, spearTarget, stats.spellDamage ?? 8200, 'magic', true, undefined, effCrit, 'mage');
        if (spearTarget.hp > 0 && stats.spellStunDuration) {
          applyEnemyStun(state, spearTarget, stats.spellStunDuration);
        }
        state.events.push({
          type: 'mage_thunder_spear',
          fromX: tower.x,
          fromY: tower.y - 44,
          toX: sx,
          toY: sy,
        });
      }
    }

    // 4b-5a. Artillery Lv.5 Ultimate: CARPET BOMBARDMENT (10s CD: 6 heavy shells raining down the road!)
    if (tower.type === 'artillery' && tower.level >= 5 && stats.ultimateCooldown && tower.ultimateCooldown <= 0) {
      const bombRange = stats.secondaryRange ?? stats.range;
      const bombTargets = selectTowerTargets(state.enemies, tower.x, tower.y, bombRange, tower.targeting, true, 6, lanes);
      if (bombTargets.length > 0) {
        tower.ultimateCooldown = stats.ultimateCooldown;
        tower.fireAnim = 1.0;
        const lead = bombTargets[0];
        const turret = getArtilleryTurretMetrics(tower.level, tower.specialization);
        const pivotY = tower.y + turret.pivotOffsetY;
        tower.aimAngle = Math.atan2(lead.y - pivotY, lead.x - tower.x);
        const shellCount = stats.ultimateCount ?? 6;
        const shellRad = stats.ultimateRadius ?? 125;
        const shellDmg = Math.round((stats.ultimateDamage ?? 18000) * getWarriorRallyMult(state, 'artillery'));
        const stunDur = stats.ultimateDuration ?? 0.9;
        const muzzleY = tower.y - 32;
        const tipX = tower.x + Math.cos(tower.aimAngle) * turret.barrelLength;
        const tipY = pivotY + Math.sin(tower.aimAngle) * turret.barrelLength;
        const targetPts: Vec2[] = [];

        const lane = lanes[lead.laneIndex];
        for (let idx = 0; idx < shellCount; idx++) {
          let aimX: number;
          let aimY: number;
          if (idx < bombTargets.length) {
            aimX = bombTargets[idx].x;
            aimY = bombTargets[idx].y;
          } else {
            const offsetDist = Math.max(24, Math.min(lane.totalLength - 24, lead.pathDistance + (idx - 2.5) * 65));
            const pt = samplePath(lane, offsetDist);
            aimX = pt.x;
            aimY = pt.y;
          }
          targetPts.push({ x: aimX, y: aimY });
          const dist = Math.hypot(aimX - tower.x, aimY - muzzleY);
          const speed = 520;
          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'shell',
            variant: 'catapult',
            source: 'artillery',
            fromX: tipX,
            fromY: tipY,
            x: tipX,
            y: tipY,
            targetX: aimX,
            targetY: aimY,
            targetEnemyId: null,
            damage: shellDmg,
            damageType: 'explosive',
            critChance: effCrit,
            splashRadius: shellRad,
            stunDuration: stunDur,
            burnDps: Math.round(3200 * getWarriorRallyMult(state, 'artillery')),
            burnDuration: 4.5,
            speed,
            progress: 0,
            flightDuration: Math.max(0.24, dist / speed) + idx * 0.1,
            elapsed: 0,
            arcHeight: Math.min(95, 48 + dist * 0.16),
            angle: Math.atan2(aimY - tipY, aimX - tipX),
          });
        }

        state.events.push({
          type: 'ult_artillery_bombardment',
          x: tower.x,
          y: muzzleY,
          targets: targetPts,
          radius: shellRad,
        });
      }
    }

    // 4b-5b. Artillery Lv.1-5 Secondary Skill: LONG-RANGE CATAPULT (5s -> 4.5s CD!)
    if (tower.type === 'artillery' && stats.spellCooldown && tower.secondaryCooldown <= 0) {
      const catRange = stats.secondaryRange ?? stats.range;
      const catTarget = selectTowerTarget(
        state.enemies,
        tower.x,
        tower.y,
        catRange,
        tower.targeting,
        stats.canHitFlying ?? true,
        lanes,
      );
      if (catTarget) {
        tower.secondaryCooldown = stats.spellCooldown;
        tower.fireAnim = 1.0;
        const speed = 420;
        const muzzleY = tower.y - 30;
        const dist = Math.hypot(catTarget.x - tower.x, catTarget.y - muzzleY);
        const flightDuration = Math.max(0.26, dist / speed);
        let aimX = catTarget.x;
        let aimY = catTarget.y;
        if (catTarget.engagedBySoldierId === null && !catTarget.engagedByHero) {
          const effSpeed = catTarget.freezeTimer > 0 || catTarget.stunTimer > 0 ? 0 : catTarget.speed * (1 - catTarget.slowFactor);
          const lane = lanes[catTarget.laneIndex];
          const leadDist = Math.min(lane.totalLength, catTarget.pathDistance + effSpeed * flightDuration * 0.6);
          const leadPt = samplePath(lane, leadDist);
          aimX = leadPt.x;
          aimY = leadPt.y;
        }
        const catTurret = getArtilleryTurretMetrics(tower.level, tower.specialization);
        const catPivotY = tower.y + catTurret.pivotOffsetY;
        tower.aimAngle = Math.atan2(aimY - catPivotY, aimX - tower.x);
        const catTipX = tower.x + Math.cos(tower.aimAngle) * catTurret.barrelLength;
        const catTipY = catPivotY + Math.sin(tower.aimAngle) * catTurret.barrelLength;
        state.projectiles.push({
          id: state.nextEntityId++,
          kind: 'shell',
          variant: 'catapult',
          source: 'artillery',
          fromX: catTipX,
          fromY: catTipY,
          x: catTipX,
          y: catTipY,
          targetX: aimX,
          targetY: aimY,
          targetEnemyId: null,
          damage: Math.round((stats.spellDamage ?? 6200) * getWarriorRallyMult(state, 'artillery')),
          damageType: 'explosive',
          critChance: effCrit,
          splashRadius: stats.spellRadius ?? 112,
          stunDuration: tower.level >= 3 ? 0.5 : undefined,
          burnDps: stats.burnDps ? Math.round(stats.burnDps * getWarriorRallyMult(state, 'artillery')) : undefined,
          burnDuration: stats.burnDuration,
          speed,
          progress: 0,
          flightDuration,
          elapsed: 0,
          arcHeight: Math.min(108, 52 + dist * 0.2),
          angle: Math.atan2(aimY - catTipY, aimX - catTipX),
        });
        state.events.push({
          type: 'artillery_barrage',
          fromX: catTipX,
          fromY: catTipY,
          targets: [{ x: aimX, y: aimY }],
        });
      }
    }

    // 4b-6. Artillery Machine Cannon Staggered 3-Shot Rapid Salvo follow-up shots!
    if (tower.type === 'artillery' && (tower.burstRemaining ?? 0) > 0) {
      tower.burstTimer = Math.max(0, (tower.burstTimer ?? 0) - lootAtkDt);
      if (tower.burstTimer <= 0) {
        const burstTarget = selectTowerTarget(
          state.enemies,
          tower.x,
          tower.y,
          stats.range,
          tower.targeting,
          stats.canHitFlying ?? def.canHitFlying,
          lanes,
        );
        if (burstTarget) {
          tower.burstRemaining = (tower.burstRemaining ?? 1) - 1;
          tower.burstTimer = 0.15;
          tower.fireAnim = 1.0;
          const speed = stats.projectileSpeed ?? 560;
          const muzzleY = tower.y - 24;
          const dist = Math.hypot(burstTarget.x - tower.x, burstTarget.y - muzzleY);
          const flightDuration = Math.max(0.14, dist / speed);
          let aimX = burstTarget.x;
          let aimY = burstTarget.y;
          if (burstTarget.engagedBySoldierId === null && !burstTarget.engagedByHero) {
            const effSpeed =
              burstTarget.freezeTimer > 0 || burstTarget.stunTimer > 0
                ? 0
                : burstTarget.speed * (1 - burstTarget.slowFactor);
            const lane = lanes[burstTarget.laneIndex];
            const leadDist = Math.min(lane.totalLength, burstTarget.pathDistance + effSpeed * flightDuration * 0.65);
            const leadPt = samplePath(lane, leadDist);
            aimX = leadPt.x;
            aimY = leadPt.y;
          }
          const burstTurret = getArtilleryTurretMetrics(tower.level, tower.specialization);
          const burstPivotY = tower.y + burstTurret.pivotOffsetY;
          tower.aimAngle = Math.atan2(aimY - burstPivotY, aimX - tower.x);
          const burstTipX = tower.x + Math.cos(tower.aimAngle) * burstTurret.barrelLength;
          const burstTipY = burstPivotY + Math.sin(tower.aimAngle) * burstTurret.barrelLength;
          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'shell',
            variant: 'machine',
            source: 'artillery',
            fromX: burstTipX,
            fromY: burstTipY,
            x: burstTipX,
            y: burstTipY,
            targetX: aimX,
            targetY: aimY,
            targetEnemyId: null,
            damage: Math.round(stats.damage * getWarriorRallyMult(state, 'artillery')),
            damageType: 'explosive',
            critChance: effCrit,
            splashRadius: stats.splashRadius ?? 72,
            burnDps: stats.burnDps ? Math.round(stats.burnDps * getWarriorRallyMult(state, 'artillery')) : undefined,
            burnDuration: stats.burnDuration,
            stunDuration: stats.stunDuration,
            bouncesRemaining: stats.bounceCount ?? 0,
            bounceRadius: stats.bounceRadius ?? 74,
            bounceDamageMult: stats.bounceDamageMult ?? 0.7,
            bounceLaneIndex: burstTarget.laneIndex,
            bouncePathDist: burstTarget.pathDistance,
            speed,
            progress: 0,
            flightDuration,
            elapsed: 0,
            arcHeight: Math.min(26, 10 + dist * 0.06),
            angle: Math.atan2(aimY - burstTipY, aimX - burstTipX),
          });
          state.events.push({ type: 'projectile_fired', kind: 'shell', x: burstTipX, y: burstTipY, isHeavy: false });
        } else {
          tower.burstRemaining = 0;
        }
      }
    }

    if (tower.cooldown > 0) continue;

    // 4c. Mage Tower — Basic Lightning (Lv.1-2 single target -> Lv.3 3-target Chain -> Lv.4-5 5-target Chain!)
    if (tower.type === 'mage') {
      const primary = selectTowerTarget(
        state.enemies,
        tower.x,
        tower.y,
        stats.range,
        tower.targeting,
        def.canHitFlying,
        lanes,
      );
      if (!primary) continue;

      tower.maxCooldown = 1 / stats.fireRate;
      tower.cooldown = tower.maxCooldown;
      tower.fireAnim = 1.0;
      tower.aimAngle = Math.atan2(primary.y - tower.y, primary.x - tower.x);

      const maxHops = stats.chainCount ?? 1;
      const chainRadius = stats.chainRadius ?? 140;
      const falloff = stats.chainFalloff ?? 0.72;
      const stunChance = stats.stunChance ?? 0.1;
      const baseStunDur = stats.stunDuration ?? 1.0;
      const hitIds = new Set<number>();
      const points: Vec2[] = [{ x: tower.x, y: tower.y - 44 }];
      let current: EnemyEntity | null = primary;

      for (let hop = 0; hop < maxHops && current; hop++) {
        hitIds.add(current.id);
        const targetPos = { x: current.x, y: current.y - (current.flying ? 28 : 10) };
        points.push(targetPos);

        const hopDamage = stats.damage * Math.pow(falloff, hop);
        const curX = current.x;
        const curY = current.y;
        damageEnemy(state, current, hopDamage, 'magic', true, undefined, effCrit, 'mage');

        if (current.hp > 0 && stunChance > 0 && simulationRng() < stunChance) {
          applyEnemyStun(state, current, baseStunDur);
        }

        let nextTarget: EnemyEntity | null = null;
        let bestDistSq = chainRadius * chainRadius;
        for (const candidate of state.enemies) {
          if (candidate.hp <= 0 || hitIds.has(candidate.id)) continue;
          const dx = candidate.x - curX;
          const dy = candidate.y - curY;
          const dSq = dx * dx + dy * dy;
          if (dSq <= bestDistSq) {
            bestDistSq = dSq;
            nextTarget = candidate;
          }
        }
        current = nextTarget;
      }

      state.events.push({ type: 'chain_lightning', points, level: tower.level });
      state.events.push({ type: 'projectile_fired', kind: 'magic', x: tower.x, y: tower.y - 44, isHeavy: tower.level >= 3 });
      continue;
    }

    const maxTargets = stats.multiTargetCount ?? 1;
    const towerCanHitFlying = stats.canHitFlying ?? def.canHitFlying;
    const targets = selectTowerTargets(
      state.enemies,
      tower.x,
      tower.y,
      stats.range,
      tower.targeting,
      towerCanHitFlying,
      maxTargets,
      lanes,
    );
    if (targets.length === 0) continue;

    const primary = targets[0];
    tower.maxCooldown = 1 / stats.fireRate;
    tower.cooldown = tower.maxCooldown;
    tower.fireAnim = 1.0;
    tower.aimAngle = Math.atan2(primary.y - tower.y, primary.x - tower.x);
    if (tower.type === 'artillery' && (stats.burstCount ?? 1) > 1) {
      tower.burstRemaining = (stats.burstCount ?? 1) - 1;
      tower.burstTimer = 0.15;
    }

    const kind = tower.type === 'archer' ? 'arrow' : tower.type === 'hydra' ? 'fireball' : 'shell';
    const variant =
      tower.type === 'archer' && tower.specialization === 'multishot'
        ? 'volley'
        : tower.type === 'archer' && tower.specialization === 'rapid'
          ? 'rapid'
          : tower.type === 'hydra' && tower.specialization === 'fireblast'
            ? 'fireblast'
            : tower.type === 'artillery' && tower.level <= 2
              ? 'stone'
              : tower.type === 'artillery' && tower.specialization === 'machine_cannon'
                ? 'machine'
                : tower.type === 'artillery' && tower.specialization === 'tank_cannon'
                  ? 'tank'
                  : tower.level >= 4
                    ? 'lv4'
                    : 'normal';
    const speed = stats.projectileSpeed ?? 420;
    const muzzleY = tower.type === 'hydra' ? tower.y - 44 : tower.y - 24;

    // For Archer Volley Bow (5-arrow fan), always fire a 5-arrow fan even if fewer than 5 unique enemies are in range
    const volleyCount = tower.type === 'archer' && tower.specialization === 'multishot' ? maxTargets : targets.length;
    for (let idx = 0; idx < volleyCount; idx++) {
      const target = targets[idx % targets.length];
      const fanOffsetX = volleyCount > 1 ? (idx - (volleyCount - 1) / 2) * 7 : 0;
      const fromX = tower.x + fanOffsetX;
      const dist = Math.hypot(target.x - fromX, target.y - muzzleY);
      const flightDuration = Math.max(0.15, dist / speed);

      let aimX = target.x;
      let aimY = target.y;
      if (kind === 'shell' && target.engagedBySoldierId === null && !target.engagedByHero) {
        const effSpeed = target.freezeTimer > 0 || target.stunTimer > 0 ? 0 : target.speed * (1 - target.slowFactor);
        const lane = lanes[target.laneIndex];
        const leadDist = Math.min(lane.totalLength, target.pathDistance + effSpeed * flightDuration * 0.65);
        const leadPt = samplePath(lane, leadDist);
        aimX = leadPt.x;
        aimY = leadPt.y;
      }

      const shellArc =
        variant === 'machine'
          ? Math.min(26, 10 + dist * 0.06)
          : variant === 'tank' || variant === 'lv4'
            ? Math.min(34, 14 + dist * 0.08)
            : variant === 'stone'
              ? Math.min(46, 20 + dist * 0.14)
              : Math.min(95, 42 + dist * 0.22);

      let launchX = fromX;
      let launchY = muzzleY;
      if (kind === 'shell') {
        const turret = getArtilleryTurretMetrics(tower.level, tower.specialization);
        const pivotY = tower.y + turret.pivotOffsetY;
        const aimAng = Math.atan2(aimY - pivotY, aimX - tower.x);
        if (idx === 0) tower.aimAngle = aimAng;
        launchX = tower.x + Math.cos(aimAng) * turret.barrelLength;
        launchY = pivotY + Math.sin(aimAng) * turret.barrelLength;
      }

      state.projectiles.push({
        id: state.nextEntityId++,
        kind,
        variant,
        source: tower.type,
        fromX: launchX,
        fromY: launchY,
        x: launchX,
        y: launchY,
        targetX: aimX,
        targetY: kind === 'fireball' ? aimY - (target.flying ? 26 : 8) : aimY,
        targetEnemyId: kind === 'shell' ? null : target.id,
        damage: Math.round(stats.damage * getWarriorRallyMult(state, tower.type)),
        damageType: def.damageType,
        critChance: effCrit,
        splashRadius: stats.splashRadius ?? 0,
        burnDps: stats.burnDps ? Math.round(stats.burnDps * getWarriorRallyMult(state, tower.type)) : undefined,
        burnDuration: stats.burnDuration,
        stunDuration: kind === 'shell' ? stats.stunDuration : undefined,
        bouncesRemaining: kind === 'shell' ? (stats.bounceCount ?? 0) : 0,
        bounceRadius: kind === 'shell' ? (stats.bounceRadius ?? 74) : undefined,
        bounceDamageMult: kind === 'shell' ? (stats.bounceDamageMult ?? 0.7) : undefined,
        bounceLaneIndex: kind === 'shell' ? target.laneIndex : undefined,
        bouncePathDist: kind === 'shell' ? target.pathDistance : undefined,
        speed,
        progress: 0,
        flightDuration,
        elapsed: 0,
        arcHeight: kind === 'shell' ? shellArc : kind === 'arrow' ? Math.min(26, dist * 0.08) : 0,
        angle: Math.atan2(aimY - launchY, aimX - launchX),
      });
    }

    state.events.push({
      type: 'projectile_fired',
      kind,
      x: tower.x,
      y: muzzleY,
      isHeavy: variant === 'tank' || variant === 'lv4' || variant === 'fireblast',
    });
  }

  // 5. Projectiles movement & impact
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.elapsed += dt;

    if (p.kind === 'shell') {
      p.progress = Math.min(1, p.elapsed / p.flightDuration);
      const prevX = p.x;
      const prevY = p.y;
      const linearX = p.fromX + (p.targetX - p.fromX) * p.progress;
      const linearY = p.fromY + (p.targetY - p.fromY) * p.progress;
      const lift = 4 * p.arcHeight * p.progress * (1 - p.progress);
      p.x = linearX;
      p.y = linearY - lift;
      p.angle = Math.atan2(p.y - prevY, p.x - prevX);

      if (p.progress >= 1) {
        state.events.push({ type: 'explosion', x: p.targetX, y: p.targetY, radius: p.splashRadius, isMeteor: false });
        for (const enemy of state.enemies) {
          if (enemy.hp <= 0) continue;
          const d = Math.hypot(enemy.x - p.targetX, enemy.y - p.targetY);
          if (d <= p.splashRadius + enemy.radius) {
            const falloff = d <= p.splashRadius * 0.5 ? 1 : 0.7;
            // Machine/Tank/Catapult shells deal full blast damage to flying mobs; Lv.1-2 stone flak clips air for 60%
            const airMult = enemy.flying ? (p.variant === 'stone' ? 0.6 : 1.0) : 1.0;
            damageEnemy(state, enemy, p.damage * falloff * airMult, p.damageType, true, undefined, p.critChance ?? CRIT_CHANCE, p.source ?? 'artillery');
            if (enemy.hp > 0 && p.burnDps && p.burnDuration) {
              applyEnemyBurn(enemy, p.burnDps * 0.6, p.burnDuration, p.source ?? 'artillery');
            }
            if (enemy.hp > 0 && p.stunDuration && p.stunDuration > 0) {
              applyEnemyStun(state, enemy, p.stunDuration);
            }
          }
        }
        if (p.burnDps && p.burnDuration) {
          addBurnZone(state, p.source ?? 'artillery', p.targetX, p.targetY, p.splashRadius * 0.68, p.burnDps, p.burnDuration);
        }

        // Lv.4+ Bouncing Artillery Cannonball skips along the road, exploding and stunning on each bounce!
        if ((p.bouncesRemaining ?? 0) > 0) {
          const nearLane =
            p.bounceLaneIndex !== undefined && lanes[p.bounceLaneIndex]
              ? {
                  lane: lanes[p.bounceLaneIndex],
                  dist:
                    p.bouncePathDist !== undefined
                      ? p.bouncePathDist
                      : closestPointOnPath(lanes[p.bounceLaneIndex], p.targetX, p.targetY).distance,
                }
              : (() => {
                  const hit = closestPointOnAnyLane(lanes, p.targetX, p.targetY);
                  return { lane: lanes[hit.laneIndex], dist: hit.distance };
                })();
          const stepDist = p.bounceRadius ?? 74;
          // Bounce toward the densest oncoming enemies along the road (defaulting backward into incoming wave)
          const backDist = Math.max(24, nearLane.dist - stepDist);
          const fwdDist = Math.min(nearLane.lane.totalLength - 24, nearLane.dist + stepDist);
          const backPt = samplePath(nearLane.lane, backDist);
          const fwdPt = samplePath(nearLane.lane, fwdDist);
          let backScore = 0;
          let fwdScore = 0;
          for (const e of state.enemies) {
            if (e.hp <= 0) continue;
            if (Math.hypot(e.x - backPt.x, e.y - backPt.y) <= p.splashRadius + 30) backScore++;
            if (Math.hypot(e.x - fwdPt.x, e.y - fwdPt.y) <= p.splashRadius + 30) fwdScore++;
          }
          const canGoBack = nearLane.dist - stepDist >= 24;
          const canGoFwd = nearLane.dist + stepDist < nearLane.lane.totalLength - 20;
          const chooseFwd = canGoFwd && (!canGoBack || fwdScore > backScore);
          const nextDist = chooseFwd ? fwdDist : backDist;
          const nextPt = chooseFwd ? fwdPt : backPt;

          p.bouncesRemaining = (p.bouncesRemaining ?? 1) - 1;
          p.fromX = p.targetX;
          p.fromY = p.targetY;
          p.x = p.targetX;
          p.y = p.targetY;
          p.targetX = nextPt.x;
          p.targetY = nextPt.y;
          p.bouncePathDist = nextDist;
          p.damage = Math.round(p.damage * (p.bounceDamageMult ?? 0.68));
          p.splashRadius = Math.max(64, Math.round(p.splashRadius * 0.85));
          p.burnDps = undefined; // only primary impact leaves a lava crater
          p.progress = 0;
          p.elapsed = 0;
          p.flightDuration = 0.22;
          p.arcHeight = 28;
          p.angle = Math.atan2(nextPt.y - p.fromY, nextPt.x - p.fromX);
        } else {
          state.projectiles.splice(i, 1);
        }
      }
      continue;
    }

    const rawTarget = p.targetEnemyId !== null ? tickEnemyById.get(p.targetEnemyId) : undefined;
    const target = rawTarget && rawTarget.hp > 0 ? rawTarget : null;
    if (target) {
      p.targetX = target.x;
      p.targetY = target.y - (target.flying ? 26 : 6);
    }
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const step = p.speed * dt;
    p.angle = Math.atan2(dy, dx);

    if (dist <= step + 8) {
      state.projectiles.splice(i, 1);
      if (p.kind === 'fireball') {
        const impactX = target ? target.x : p.targetX;
        const impactY = target ? target.y : p.targetY;
        const splashR = p.splashRadius > 0 ? p.splashRadius : 36;
        const isLargeBlast = p.variant === 'fireblast';
        const isInfernoBolt = p.variant === 'inferno_bolt';
        state.events.push({
          type: 'explosion',
          x: impactX,
          y: impactY,
          radius: splashR,
          isMeteor: false,
          isFireblast: true,
        });
        for (const enemy of state.enemies) {
          if (enemy.hp <= 0) continue;
          const d = Math.hypot(enemy.x - impactX, enemy.y - impactY);
          if (d <= splashR + enemy.radius) {
            const falloff = target && enemy.id === target.id ? 1.0 : d <= splashR * 0.55 ? 1.0 : 0.72;
            if (p.burnDps && p.burnDuration) {
              applyEnemyBurn(enemy, p.burnDps, p.burnDuration, p.source ?? 'hydra');
            }
            damageEnemy(state, enemy, p.damage * falloff, 'fire', true, undefined, p.critChance ?? CRIT_CHANCE, p.source ?? 'hydra');
          }
        }
        if (!isInfernoBolt && p.burnDps && p.burnDuration) {
          addBurnZone(
            state,
            p.source ?? 'hydra',
            impactX,
            impactY,
            isLargeBlast ? splashR * 0.72 : Math.max(24, splashR * 0.62),
            Math.round(p.burnDps * 0.65),
            p.burnDuration,
          );
        }
        // Fire Lv.5 Inferno firebolts chain up to 3 enemies each, inflicting 5s burn!
        if (isInfernoBolt && (p.bouncesRemaining ?? 0) > 0) {
          const hitSet = new Set(p.hitEnemyIds ?? []);
          if (target) hitSet.add(target.id);
          const bounceR = p.bounceRadius ?? 185;
          let nextTarget: EnemyEntity | null = null;
          let bestDistSq = bounceR * bounceR;
          for (const candidate of state.enemies) {
            if (candidate.hp <= 0 || hitSet.has(candidate.id)) continue;
            const bdx = candidate.x - impactX;
            const bdy = candidate.y - impactY;
            const dSq = bdx * bdx + bdy * bdy;
            if (dSq <= bestDistSq) {
              bestDistSq = dSq;
              nextTarget = candidate;
            }
          }
          if (nextTarget) {
            const tx = nextTarget.x;
            const ty = nextTarget.y - (nextTarget.flying ? 26 : 8);
            const bDist = Math.hypot(tx - impactX, ty - impactY);
            state.projectiles.push({
              ...p,
              id: state.nextEntityId++,
              fromX: impactX,
              fromY: impactY,
              x: impactX,
              y: impactY,
              targetX: tx,
              targetY: ty,
              targetEnemyId: nextTarget.id,
              damage: Math.round(p.damage * (p.bounceDamageMult ?? 0.82)),
              bouncesRemaining: (p.bouncesRemaining ?? 1) - 1,
              hitEnemyIds: Array.from(hitSet),
              elapsed: 0,
              progress: 0,
              flightDuration: Math.max(0.08, bDist / p.speed),
              angle: Math.atan2(ty - impactY, tx - impactX),
            });
          }
        }
      } else if (p.kind === 'magic' && p.splashRadius > 0) {
        const impactX = target ? target.x : p.targetX;
        const impactY = target ? target.y : p.targetY;
        state.events.push({ type: 'explosion', x: impactX, y: impactY, radius: p.splashRadius, isMeteor: false, isFireblast: true });
        for (const enemy of state.enemies) {
          if (enemy.hp <= 0) continue;
          const d = Math.hypot(enemy.x - impactX, enemy.y - impactY);
          if (d <= p.splashRadius + enemy.radius) {
            const falloff = d <= p.splashRadius * 0.55 ? 1.0 : 0.75;
            if (p.slowFactor && p.slowDuration) {
              const appliedSlow = p.slowFactor * (1 - enemy.slowResist);
              enemy.slowFactor = Math.max(enemy.slowFactor, appliedSlow);
              enemy.slowTimer = Math.max(enemy.slowTimer, p.slowDuration * (1 - enemy.slowResist * 0.35));
            }
            const wasAlive = enemy.hp > 0;
            damageEnemy(state, enemy, p.damage * falloff, p.damageType, true, undefined, p.critChance ?? CRIT_CHANCE, p.source ?? 'hero');
            if (p.source === 'hero' && wasAlive && enemy.hp <= 0) {
              awardHeroXp(state, enemy.bounty * 2 + 5);
            }
          }
        }
      } else if (target && target.hp > 0) {
        if (p.kind === 'icicle' && p.slowFactor && p.slowDuration) {
          const appliedSlow = p.slowFactor * (1 - target.slowResist);
          target.slowFactor = Math.max(target.slowFactor, appliedSlow);
          target.slowTimer = Math.max(target.slowTimer, p.slowDuration * (1 - target.slowResist * 0.35));
        }
        if (p.kind === 'shuriken') {
          state.events.push({
            type: 'shuriken_impact',
            x: target.x,
            y: target.y - (target.flying ? 26 : 10),
            angle: p.angle,
            variant: p.variant === 'blue_star' || p.variant === 'shadow_star' ? p.variant : 'knife',
          });
        }
        const wasAlive = target.hp > 0;
        damageEnemy(
          state,
          target,
          p.damage,
          p.damageType,
          true,
          undefined,
          p.critChance ?? CRIT_CHANCE,
          p.source ?? 'archer',
          p.armorPierce ?? 0,
        );
        if (p.source === 'hero' && wasAlive && target.hp <= 0) {
          awardHeroXp(state, target.bounty * 2 + 5);
        }

        // Lv.4+ Ice Bolt bounces to up to 5 distinct enemies, slowing every enemy it hits!
        if (p.kind === 'icicle' && (p.bouncesRemaining ?? 0) > 0) {
          const hitSet = new Set(p.hitEnemyIds ?? []);
          hitSet.add(target.id);
          const bounceR = p.bounceRadius ?? 155;
          let nextTarget: EnemyEntity | null = null;
          let bestDistSq = bounceR * bounceR;
          for (const candidate of state.enemies) {
            if (candidate.hp <= 0 || hitSet.has(candidate.id)) continue;
            const bdx = candidate.x - target.x;
            const bdy = candidate.y - target.y;
            const dSq = bdx * bdx + bdy * bdy;
            if (dSq <= bestDistSq) {
              bestDistSq = dSq;
              nextTarget = candidate;
            }
          }
          if (nextTarget) {
            const tx = nextTarget.x;
            const ty = nextTarget.y - (nextTarget.flying ? 26 : 6);
            const curX = target.x;
            const curY = target.y - (target.flying ? 26 : 6);
            const bDist = Math.hypot(tx - curX, ty - curY);
            state.projectiles.push({
              ...p,
              id: state.nextEntityId++,
              fromX: curX,
              fromY: curY,
              x: curX,
              y: curY,
              targetX: tx,
              targetY: ty,
              targetEnemyId: nextTarget.id,
              damage: Math.round(p.damage * (p.bounceDamageMult ?? 0.88)),
              bouncesRemaining: (p.bouncesRemaining ?? 1) - 1,
              hitEnemyIds: Array.from(hitSet),
              elapsed: 0,
              progress: 0,
              flightDuration: Math.max(0.08, bDist / p.speed),
              angle: Math.atan2(ty - curY, tx - curX),
            });
          }
        }
      }
    } else {
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
      p.progress = Math.min(1, p.elapsed / Math.max(0.05, p.flightDuration));
    }
  }

  // 6. Soldiers movement, interception (ground only!), melee combat, regen & temporary expiry
  for (let i = state.soldiers.length - 1; i >= 0; i--) {
    const s = state.soldiers[i];
    if (s.hp <= 0) {
      state.soldiers.splice(i, 1);
      continue;
    }
    s.hurtFlash = Math.max(0, s.hurtFlash - dt);
    s.attackAnim = Math.max(0, s.attackAnim - dt);
    s.attackCooldown = Math.max(0, s.attackCooldown - lootAtkDt);
    if (s.buffTimer && s.buffTimer > 0) {
      s.buffTimer = Math.max(0, s.buffTimer - dt);
    }

    if (s.isTemporary && s.remainingLifetime !== null) {
      s.remainingLifetime -= dt;
      if (s.remainingLifetime <= 0) {
        releaseSoldierEngagement(state, s);
        state.soldiers.splice(i, 1);
        continue;
      }
    }

    const rawEngaged = s.engagedEnemyId !== null ? tickEnemyById.get(s.engagedEnemyId) : undefined;
    let enemy = rawEngaged && rawEngaged.hp > 0 ? rawEngaged : undefined;
    if (!enemy) {
      s.engagedEnemyId = null;
      let candidate: EnemyEntity | undefined;
      const interceptSq = SOLDIER_INTERCEPT_RADIUS * SOLDIER_INTERCEPT_RADIUS;
      for (let j = 0; j < state.enemies.length; j++) {
        const e = state.enemies[j];
        if (e.hp <= 0 || e.flying || e.engagedBySoldierId !== null || e.engagedByHero) continue;
        const edx = e.x - s.rallyX;
        const edy = e.y - s.rallyY;
        if (edx * edx + edy * edy <= interceptSq) {
          if (!candidate || e.pathDistance > candidate.pathDistance) {
            candidate = e;
          }
        }
      }
      if (!candidate) {
        const bossInterceptSq = (SOLDIER_INTERCEPT_RADIUS * 0.85) * (SOLDIER_INTERCEPT_RADIUS * 0.85);
        for (let j = 0; j < state.enemies.length; j++) {
          const e = state.enemies[j];
          if (e.hp <= 0 || e.flying || !e.isBoss) continue;
          const edx = e.x - s.rallyX;
          const edy = e.y - s.rallyY;
          if (edx * edx + edy * edy <= bossInterceptSq) {
            candidate = e;
            break;
          }
        }
      }
      if (candidate) {
        s.engagedEnemyId = candidate.id;
        if (candidate.engagedBySoldierId === null) {
          candidate.engagedBySoldierId = s.id;
        }
        enemy = candidate;
      }
    }

    if (enemy) {
      const standOffsetX = s.x <= enemy.x ? -(enemy.radius + 10) : enemy.radius + 10;
      const desiredX = enemy.x + standOffsetX;
      const desiredY = enemy.y;
      const dx = desiredX - s.x;
      const dy = desiredY - s.y;
      const dist = Math.hypot(dx, dy);
      s.facing = enemy.x >= s.x ? 1 : -1;

      if (dist > 6) {
        const move = Math.min(dist, SOLDIER_MOVE_SPEED * dt);
        s.x += (dx / dist) * move;
        s.y += (dy / dist) * move;
      }

      if (Math.hypot(enemy.x - s.x, enemy.y - s.y) <= enemy.radius + MELEE_ENGAGE_DISTANCE) {
        if (s.attackCooldown <= 0) {
          const furyBuff = (s.buffTimer ?? 0) > 0;
          s.attackCooldown = 1 / (s.attackRate * (furyBuff ? 1.35 : 1));
          s.attackAnim = 0.18;
          const heroMult = isSoldierInspiredByHero(state, s) ? HERO_AURA_DAMAGE_MULT : 1;
          const furyMult = furyBuff ? 1.35 : 1;
          const rallyMult = s.isTemporary ? 1 : getWarriorRallyMult(state, 'barracks');
          const boostedDmg = s.damage * heroMult * furyMult * rallyMult;
          damageEnemy(state, enemy, boostedDmg, 'physical', true, undefined, s.critChance, s.isTemporary ? 'spells' : 'barracks');
          state.events.push({ type: 'melee_clash', x: (s.x + enemy.x) * 0.5, y: (s.y + enemy.y) * 0.5 });
        }
      }
    } else {
      const dx = s.rallyX - s.x;
      const dy = s.rallyY - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        s.facing = dx >= 0 ? 1 : -1;
        const move = Math.min(dist, SOLDIER_MOVE_SPEED * dt);
        s.x += (dx / dist) * move;
        s.y += (dy / dist) * move;
      } else if (s.isTemporary && s.attackCooldown <= 0) {
        // Temporary Reinforcements militia hurl spears at nearby flying enemies; Barracks infantry strictly CANNOT attack air!
        const flyer = state.enemies.find(
          (e) => e.hp > 0 && e.flying && Math.hypot(e.x - s.x, e.y - s.y) <= SOLDIER_AIR_RANGE,
        );
        if (flyer) {
          s.attackCooldown = 1 / s.attackRate;
          s.attackAnim = 0.18;
          s.facing = flyer.x >= s.x ? 1 : -1;
          const boostedDmg = isSoldierInspiredByHero(state, s) ? s.damage * HERO_AURA_DAMAGE_MULT : s.damage;
          const speed = 520;
          const d = Math.hypot(flyer.x - s.x, flyer.y - 26 - (s.y - 12));
          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'javelin',
            variant: 'normal',
            source: 'spells',
            fromX: s.x,
            fromY: s.y - 12,
            x: s.x,
            y: s.y - 12,
            targetX: flyer.x,
            targetY: flyer.y - 26,
            targetEnemyId: flyer.id,
            damage: boostedDmg,
            damageType: 'physical',
            splashRadius: 0,
            speed,
            progress: 0,
            flightDuration: Math.max(0.12, d / speed),
            elapsed: 0,
            arcHeight: 0,
            angle: Math.atan2(flyer.y - 26 - (s.y - 12), flyer.x - s.x),
          });
          state.events.push({ type: 'projectile_fired', kind: 'javelin', x: s.x, y: s.y - 12 });
        }
      }
      s.regenDelay = Math.max(0, s.regenDelay - dt);
      if (s.regenDelay <= 0 && s.hp < s.maxHp) {
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * SOLDIER_REGEN_RATE * dt);
      }
    }
  }

  // 6b. Hero movement, ground interception, sword combat, Radiant Cleave & respawn
  stepHero(state, dt);

  // 7. Enemies movement, Shaman healing pulse, boss regen, melee retaliation & leaks
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp <= 0) {
      state.enemies.splice(i, 1);
      continue;
    }

    e.hurtFlash = Math.max(0, e.hurtFlash - dt);
    e.attackAnim = Math.max(0, e.attackAnim - dt);
    e.castAnim = Math.max(0, e.castAnim - dt);
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    e.rangedAttackCooldown = Math.max(0, e.rangedAttackCooldown - dt);
    if (e.freezeTimer > 0) {
      e.freezeTimer = Math.max(0, e.freezeTimer - dt);
      if (e.freezeTimer <= 0) {
        state.events.push({
          type: 'enemy_thawed',
          x: e.x,
          y: e.y,
          radius: e.radius,
          shattered: false,
        });
      }
    } else if (e.slowTimer > 0) {
      // Slow kicks in AFTER the 1.5s Ice Nova freeze finishes!
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.slowTimer <= 0) e.slowFactor = 0;
    }
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
    }
    if (e.burnTimer > 0) {
      e.burnTimer = Math.max(0, e.burnTimer - dt);
      if (e.burnDps > 0) {
        e.burnTickTimer -= dt;
        if (e.burnTickTimer <= 0) {
          e.burnTickTimer += 0.5;
          damageEnemy(state, e, e.burnDps * 0.5, 'fire', false, undefined, 0, e.burnSource ?? 'hydra', 0, false);
          if (e.hp <= 0) {
            state.enemies.splice(i, 1);
            continue;
          }
        }
      }
      if (e.burnTimer <= 0) {
        e.burnDps = 0;
        e.burnTickTimer = 0;
      }
    }
    if (e.shockTimer > 0) {
      e.shockTimer = Math.max(0, e.shockTimer - dt);
    }
    if (e.comboCooldown && e.comboCooldown > 0) {
      e.comboCooldown = Math.max(0, e.comboCooldown - dt);
    }
    if (e.armorShredTimer && e.armorShredTimer > 0) {
      e.armorShredTimer = Math.max(0, e.armorShredTimer - dt);
      if (e.armorShredTimer <= 0) e.armorShredAmount = 0;
    }

    const isImmobilized = e.freezeTimer > 0 || e.stunTimer > 0;

    const def = ENEMY_DEFS[e.type];
    if (def.regenPerSec && e.hp < e.maxHp) {
      e.hp = Math.min(e.maxHp, e.hp + def.regenPerSec * mapDef.enemyHpMult * dt);
    }

    // Orc Shaman periodic AoE healing pulse (cannot cast while frozen or stunned!)
    if (!isImmobilized && def.healAmount && def.healRadius && def.healCooldown) {
      e.healCooldown -= dt;
      if (e.healCooldown <= 0) {
        const wounded = state.enemies.filter(
          (other) => other.hp > 0 && other.hp < other.maxHp && Math.hypot(other.x - e.x, other.y - e.y) <= def.healRadius!,
        );
        if (wounded.length > 0) {
          e.healCooldown = def.healCooldown;
          e.castAnim = 0.45;
          const amount = Math.round(def.healAmount * mapDef.enemyHpMult * enemyHpMult);
          for (const ally of wounded) {
            ally.hp = Math.min(ally.maxHp, ally.hp + amount);
          }
          state.events.push({ type: 'enemy_healed', x: e.x, y: e.y, radius: def.healRadius, amount });
        } else {
          e.healCooldown = 0.5;
        }
      }
    }

    // Dragons breathe scorching fire down onto infantry & Sir Gerald as they fly overhead!
    if (!isImmobilized && def.breathDamage && def.breathRange && def.breathCooldown && e.rangedAttackCooldown <= 0) {
      let breathTarget: { x: number; y: number } | null = null;
      let bestDist = def.breathRange;
      for (const s of state.soldiers) {
        if (s.hp <= 0) continue;
        const d = Math.hypot(s.x - e.x, s.y - e.y);
        if (d <= bestDist) {
          bestDist = d;
          breathTarget = { x: s.x, y: s.y };
        }
      }
      if (!breathTarget && state.hero.alive) {
        const d = Math.hypot(state.hero.x - e.x, state.hero.y - e.y);
        if (d <= bestDist) {
          breathTarget = { x: state.hero.x, y: state.hero.y };
        }
      }
      if (breathTarget) {
        e.rangedAttackCooldown = def.breathCooldown;
        e.attackAnim = 0.35;
        e.facing = breathTarget.x >= e.x ? 1 : -1;
        const bRadius = def.breathRadius ?? 56;
        for (const s of state.soldiers) {
          if (s.hp <= 0) continue;
          if (Math.hypot(s.x - breathTarget.x, s.y - breathTarget.y) <= bRadius) {
            // Dragon fire breath partially pierces heavy plate armor!
            damageSoldier(state, s, def.breathDamage, 0.5);
          }
        }
        if (state.hero.alive && Math.hypot(state.hero.x - breathTarget.x, state.hero.y - breathTarget.y) <= bRadius) {
          damageHero(state, def.breathDamage * 0.85);
        }
        state.events.push({
          type: 'dragon_breath',
          fromX: e.x,
          fromY: e.y - 42,
          toX: breathTarget.x,
          toY: breathTarget.y,
          radius: bRadius,
          isVoid: e.type === 'voiddragon',
        });
      }
    }

    // Flying units (Bats, Gargoyles), Casters (Shamans, Necromancers), Shadow Archers & Cinder Drakes attack nearby infantry AND Heroes!
    if (
      !isImmobilized &&
      def.rangedDamage &&
      def.rangedRange &&
      def.rangedCooldown &&
      e.rangedAttackCooldown <= 0 &&
      e.engagedBySoldierId === null &&
      !e.engagedByHero
    ) {
      let bestSoldier: SoldierEntity | null = null;
      let bestDist = def.rangedRange;
      for (const s of state.soldiers) {
        if (s.hp <= 0) continue;
        const d = Math.hypot(s.x - e.x, s.y - e.y);
        if (d <= bestDist) {
          bestDist = d;
          bestSoldier = s;
        }
      }
      // Also evaluate targeting the Hero (prioritized by Shadow Archers / Cinder Drakes, or when Hero is closer!)
      let targetHero = false;
      if (state.hero.alive) {
        const dh = Math.hypot(state.hero.x - e.x, state.hero.y - e.y);
        if (dh <= def.rangedRange && (def.targetsHeroRanged || !bestSoldier || dh < bestDist)) {
          targetHero = true;
        }
      }

      if (targetHero) {
        e.rangedAttackCooldown = def.rangedCooldown;
        e.attackAnim = 0.24;
        e.facing = state.hero.x >= e.x ? 1 : -1;
        damageHero(state, def.rangedDamage);
        const boltCol =
          e.type === 'shadowarcher'
            ? 0xc084fc
            : e.type === 'cinderdrake'
              ? 0xff6b24
              : e.type === 'necromancer'
                ? 0x4ade80
                : e.type === 'gargoyle'
                  ? 0xc084fc
                  : e.type === 'shaman'
                    ? 0x86efac
                    : 0xf97316;
        state.events.push({
          type: 'enemy_ranged_attack',
          fromX: e.x,
          fromY: e.y - (e.flying ? 30 : 12),
          toX: state.hero.x,
          toY: state.hero.y - 12,
          color: boltCol,
        });
      } else if (bestSoldier) {
        e.rangedAttackCooldown = def.rangedCooldown;
        e.attackAnim = 0.24;
        damageSoldier(state, bestSoldier, def.rangedDamage);
        const boltCol =
          e.type === 'shadowarcher'
            ? 0xc084fc
            : e.type === 'cinderdrake'
              ? 0xff6b24
              : e.type === 'necromancer'
                ? 0x4ade80
                : e.type === 'gargoyle'
                  ? 0xc084fc
                  : e.type === 'shaman'
                    ? 0x86efac
                    : 0xf97316;
        state.events.push({
          type: 'enemy_ranged_attack',
          fromX: e.x,
          fromY: e.y - (e.flying ? 30 : 12),
          toX: bestSoldier.x,
          toY: bestSoldier.y - 8,
          color: boltCol,
        });
      }
    }

    // Flying enemies never get blocked by ground units!
    const rawBlocker = !e.flying && e.engagedBySoldierId !== null ? tickSoldierById.get(e.engagedBySoldierId) : undefined;
    const blocker = rawBlocker && rawBlocker.hp > 0 ? rawBlocker : undefined;
    const heroBlocking = !e.flying && e.engagedByHero && state.hero.alive && state.hero.engagedEnemyId === e.id;

    if (heroBlocking || blocker) {
      if (isImmobilized) continue;
      const targetX = heroBlocking ? state.hero.x : blocker!.x;
      const targetY = heroBlocking ? state.hero.y : blocker!.y;
      e.facing = targetX >= e.x ? 1 : -1;
      const distToBlocker = Math.hypot(targetX - e.x, targetY - e.y);
      if (distToBlocker <= e.radius + MELEE_ENGAGE_DISTANCE + 10) {
        if (e.attackCooldown <= 0) {
          e.attackCooldown = 1 / e.meleeRate;
          e.attackAnim = 0.22;
          if (def.slamSplashRadius) {
            for (const s of state.soldiers) {
              if (s.hp <= 0) continue;
              if (Math.hypot(s.x - e.x, s.y - e.y) <= def.slamSplashRadius) {
                damageSoldier(state, s, e.meleeDamage);
              }
            }
            if (state.hero.alive && Math.hypot(state.hero.x - e.x, state.hero.y - e.y) <= def.slamSplashRadius) {
              damageHero(state, e.meleeDamage);
            }
            state.events.push({ type: 'melee_clash', x: e.x, y: e.y, heavy: true });
          } else if (heroBlocking) {
            damageHero(state, e.meleeDamage);
            state.events.push({ type: 'melee_clash', x: (e.x + state.hero.x) * 0.5, y: (e.y + state.hero.y) * 0.5 });
          } else if (blocker) {
            damageSoldier(state, blocker, e.meleeDamage);
            state.events.push({ type: 'melee_clash', x: (e.x + blocker.x) * 0.5, y: (e.y + blocker.y) * 0.5 });
          }
        }
      }
      continue;
    } else {
      e.engagedBySoldierId = null;
      e.engagedByHero = false;
    }

    // Frozen (1.5s Ice Nova) or Stunned (10% Lightning proc) enemies are stopped on the spot!
    if (isImmobilized) continue;

    const lane = lanes[e.laneIndex];
    const enrageBoost = e.enrageSpeedMult > 1 && e.hp < e.maxHp * 0.5 ? e.enrageSpeedMult : 1;
    const effectiveSpeed = e.speed * enrageBoost * (1 - e.slowFactor);
    e.pathDistance += effectiveSpeed * dt;
    e.walkPhase += dt * (effectiveSpeed * 0.14);

    if (e.pathDistance >= lane.totalLength) {
      state.enemies.splice(i, 1);
      const woundedBossCost = e.isBoss && state.currentWave === state.totalWaves ? campaign?.woundedBossLeakCost : undefined;
      const livesLost = woundedBossCost === undefined ? e.livesCost : Math.max(woundedBossCost, Math.ceil(e.livesCost * (e.hp / e.maxHp) ** 3));
      state.lives = Math.max(0, state.lives - livesLost);
      state.lastLeakTime = state.elapsedTime;
      const endPt = lane.waypoints[lane.waypoints.length - 1];
      state.events.push({
        type: 'enemy_leaked',
        x: endPt.x,
        y: endPt.y,
        enemyType: e.type,
        livesLost,
      });

      if (state.lives <= 0) {
        state.status = 'defeat';
        state.events.push({ type: 'game_ended', status: 'defeat', score: state.score, stars: 0 });
        return;
      }
      continue;
    }

    const pos = samplePath(lane, e.pathDistance);
    const perpX = -pos.dy;
    const perpY = pos.dx;
    e.x = pos.x + perpX * e.laneOffset;
    e.y = pos.y + perpY * e.laneOffset;
    if (Math.abs(pos.dx) > 0.05) {
      e.facing = pos.dx >= 0 ? 1 : -1;
    }
  }

  for (let i = state.soldiers.length - 1; i >= 0; i--) {
    if (state.soldiers[i].hp <= 0) {
      state.soldiers.splice(i, 1);
    }
  }

  // 8. Check wave clear & Victory (disabled during endless Rampage Mode!)
  if (!state.rampageMode && state.waveInProgress && !state.spawningActive && state.enemies.length === 0) {
    state.waveInProgress = false;
    const waveDef = getMapWaves(state.mapId)[state.currentWave - 1];
    if (waveDef) {
      state.gold += waveDef.clearBonus;
      state.score += Math.round((waveDef.clearBonus * 10 + state.lives * 15) * diff.scoreMult);
      state.events.push({ type: 'wave_cleared', wave: state.currentWave, bonusGold: waveDef.clearBonus });
    }

    if (state.currentWave >= state.totalWaves) {
      state.status = 'victory';
      const stars = computeStars(state.lives, state.maxLives);
      state.score += Math.round((state.lives * 120 + state.gold * 2) * diff.scoreMult);
      state.events.push({ type: 'game_ended', status: 'victory', score: state.score, stars });
    } else if (
      state.autoCallWave &&
      state.currentWave >= 1 &&
      state.currentWave < state.totalWaves &&
      state.canCallNextWave &&
      !state.waveInProgress
    ) {
      callNextWave(state);
    }
  }
  spatialSourceEnemies = null;
}

function hitEnemiesInLine(
  state: GameState,
  fromX: number,
  fromY: number,
  angle: number,
  length: number,
  width: number,
  damage: number,
  damageType: DamageType,
  critChance: number,
  stunDuration = 0,
  armorPierce = 0,
  stackIndex?: number,
): number {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  let hits = 0;
  for (const other of state.enemies) {
    if (other.hp <= 0) continue;
    const dx = other.x - fromX;
    const dy = other.y - fromY;
    const proj = dx * cos + dy * sin;
    const perp = Math.abs(-dx * sin + dy * cos);
    if (proj >= -18 && proj <= length + other.radius && perp <= width * 0.5 + other.radius) {
      const wasAlive = other.hp > 0;
      damageEnemy(state, other, damage, damageType, true, stackIndex, critChance, 'hero', armorPierce);
      if (other.hp > 0 && stunDuration > 0) {
        applyEnemyStun(state, other, stunDuration);
      }
      hits += 1;
      if (wasAlive && other.hp <= 0) {
        awardHeroXp(state, other.bounty * 2);
      }
    }
  }
  return hits;
}

function stepHero(state: GameState, dt: number): void {
  const h = state.hero;
  const mapDef = getMapDef(state.mapId);
  const roster = HERO_ROSTER[h.heroId];
  const heroSpeed = roster.moveSpeed;
  const lanes = getMapLanes(state.mapId);

  // Warrior Lv.5+ Map-Wide Rally timer ticks even if Warrior falls (so it disappears after 15s unless recast!)
  if (h.rallyActiveTimer > 0) {
    h.rallyActiveTimer = Math.max(0, h.rallyActiveTimer - dt);
    if (h.rallyActiveTimer <= 0) {
      h.rallyDamageBonus = 0;
    }
  }

  // Shinobi Lv.5+ Map-Wide Shadow Tempo Aura timer (Crit Rate + Attack Speed for ALL towers including Mages!)
  if (h.shadowAuraActiveTimer > 0) {
    h.shadowAuraActiveTimer = Math.max(0, h.shadowAuraActiveTimer - dt);
    if (h.shadowAuraActiveTimer <= 0) {
      h.shadowAuraCritBonus = 0;
      h.shadowAuraSpeedBonus = 0;
    }
  }

  if (!h.alive) {
    h.respawnTimer -= dt;
    if (h.respawnTimer <= 0) {
      h.alive = true;
      h.respawnTimer = 0;
      h.hp = h.maxHp;
      h.x = mapDef.heroSpawn.x;
      h.y = mapDef.heroSpawn.y;
      h.rallyX = mapDef.heroSpawn.x;
      h.rallyY = mapDef.heroSpawn.y;
      h.shadowX = h.x + 22;
      h.shadowY = h.y + 4;
      h.engagedEnemyId = null;
      h.savageBlowRemaining = 0;
      h.savageBlowTargetId = null;
      h.swordChargeStacks = 0;
      state.events.push({ type: 'hero_respawned', x: h.x, y: h.y });
    }
    return;
  }

  h.hurtFlash = Math.max(0, h.hurtFlash - dt);
  h.attackAnim = Math.max(0, h.attackAnim - dt);
  h.cleaveAnim = Math.max(0, h.cleaveAnim - dt);
  h.sweepAnim = Math.max(0, h.sweepAnim - dt);
  h.shadowAttackAnim = Math.max(0, h.shadowAttackAnim - dt);
  const heroAtkDt = dt * getLootboxAttackSpeedMult(state);
  h.attackCooldown = Math.max(0, h.attackCooldown - heroAtkDt);
  h.cleaveCooldown = Math.max(0, h.cleaveCooldown - dt);
  h.airAttackCooldown = Math.max(0, h.airAttackCooldown - heroAtkDt);

  // Smooth Ninja Shadow Partner trailing position
  if (h.heroId === 'ninja') {
    const desiredShadowX = h.x - h.facing * 24;
    const desiredShadowY = h.y + 6;
    const follow = Math.min(1, dt * 11);
    h.shadowX += (desiredShadowX - h.shadowX) * follow;
    h.shadowY += (desiredShadowY - h.shadowY) * follow;
  }

  // Warrior Lv.5+ Map-Wide Rally: boosts ALL Barracks, Artillery & Archers across entire map!
  // Lasts 15 seconds, Warrior can recast once every 10 seconds while alive!
  if (h.heroId === 'gerald' && h.level >= WARRIOR_RALLY_UNLOCK_LEVEL) {
    h.rallyCooldown = Math.max(0, h.rallyCooldown - dt);
    if (h.rallyCooldown <= 0) {
      h.rallyCooldown = WARRIOR_RALLY_COOLDOWN;
      h.rallyActiveTimer = WARRIOR_RALLY_DURATION;
      h.rallyDamageBonus = getWarriorRallyBonus(h.level);
      state.events.push({
        type: 'hero_warrior_rally',
        x: h.x,
        y: h.y,
        bonusPct: Math.round(h.rallyDamageBonus * 100),
        duration: WARRIOR_RALLY_DURATION,
      });
    }
  }

  // Shinobi Lv.5+ Map-Wide Shadow Tempo Aura: boosts Crit Rate & Attack Speed of ALL towers (including Mages!)
  if (h.heroId === 'ninja' && h.level >= SHINOBI_AURA_UNLOCK_LEVEL) {
    h.shadowAuraCooldown = Math.max(0, h.shadowAuraCooldown - dt);
    if (h.shadowAuraCooldown <= 0) {
      h.shadowAuraCooldown = SHINOBI_AURA_COOLDOWN;
      h.shadowAuraActiveTimer = SHINOBI_AURA_DURATION;
      h.shadowAuraCritBonus = getShinobiCritBonus(h.level);
      h.shadowAuraSpeedBonus = getShinobiSpeedBonus(h.level);
      state.events.push({
        type: 'hero_shinobi_aura',
        x: h.x,
        y: h.y,
        critPct: Math.round(h.shadowAuraCritBonus * 100),
        speedPct: Math.round(h.shadowAuraSpeedBonus * 100),
        duration: SHINOBI_AURA_DURATION,
      });
    }
  }

  // =========================================================================
  // 1. RANGED HERO BRANCH: Lyra (Sylvan Ranger) & Ninja Claw (Throwing Stars)
  // =========================================================================
  const isRangedMode = h.heroId === 'lyra' || (h.heroId === 'ninja' && h.weaponSpec === 'claw');
  if (isRangedMode) {
    const distToRally = Math.hypot(h.rallyX - h.x, h.rallyY - h.y);
    if (distToRally > 4) {
      const dx = h.rallyX - h.x;
      const dy = h.rallyY - h.y;
      const move = Math.min(distToRally, heroSpeed * dt);
      h.x += (dx / distToRally) * move;
      h.y += (dy / distToRally) * move;
      h.facing = dx >= 0 ? 1 : -1;
      h.walkPhase += dt * (h.heroId === 'ninja' ? 18 : 11);
    }

    h.regenDelay = Math.max(0, h.regenDelay - dt);
    if (h.regenDelay <= 0 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.14 * dt);
    }

    // Active Mobbing Ability: Lyra Rain of Arrows (6.5s) / Ninja Claw Giant Piercing Spear (6s)
    if (h.cleaveCooldown <= 0) {
      const range = h.attackRange > 0 ? h.attackRange : NINJA_CLAW_RANGE;
      const primary = selectTowerTarget(state.enemies, h.x, h.y, range, 'first', true, lanes);
      if (primary) {
        h.cleaveCooldown = h.cleaveMaxCooldown;
        h.cleaveAnim = 0.4;
        h.attackCooldown = Math.max(h.attackCooldown, 0.28);
        h.facing = primary.x >= h.x ? 1 : -1;

        if (h.heroId === 'lyra') {
          const cx = primary.x;
          const cy = primary.y;
          const radius = h.cleaveRadius;
          const rainAngle = Math.atan2(cy - (h.y - 24), cx - h.x);
          h.attackAngle = rainAngle;
          h.attackKind = 'rain';
          h.attackSwingCount += 1;
          let hits = 0;
          state.events.push({ type: 'hero_arrow_rain', x: cx, y: cy, radius });
          state.events.push({
            type: 'hero_attack_fx',
            heroId: 'lyra',
            weaponSpec: h.weaponSpec,
            kind: 'rain',
            x: h.x,
            y: h.y - 24,
            angle: rainAngle,
            facing: h.facing,
            swingIndex: h.attackSwingCount,
          });
          for (const other of state.enemies) {
            if (other.hp <= 0) continue;
            if (Math.hypot(other.x - cx, other.y - cy) <= radius + other.radius) {
              const wasAlive = other.hp > 0;
              const pierce = h.weaponSpec === 'greatbow' ? 0.4 : 0.15;
              damageEnemy(state, other, h.cleaveDamage, 'physical', true, undefined, h.critChance, 'hero', pierce);
              hits += 1;
              if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 2);
            }
          }
          awardHeroXp(state, 5 + hits * 3);
        } else {
          // Ninja Claw 6s Mobbing Skill: Throws a LARGE PIERCING SPEAR hitting all enemies in a straight line!
          const angle = Math.atan2(primary.y - h.y, primary.x - h.x);
          h.attackAngle = angle;
          h.attackKind = 'spear';
          h.attackSwingCount += 1;
          const spearDmg = h.cleaveDamage * 1.45;
          const hits = hitEnemiesInLine(
            state,
            h.x,
            h.y,
            angle,
            NINJA_SPEAR_LENGTH,
            NINJA_SPEAR_WIDTH,
            spearDmg,
            'physical',
            h.critChance,
            0,
            0.25,
          );
          state.events.push({
            type: 'hero_ninja_spear',
            fromX: h.x,
            fromY: h.y - 20,
            angle,
            length: NINJA_SPEAR_LENGTH,
          });

          // Lv.6+ Shadow Partner mirrors the Giant Piercing Spear right behind Kage!
          const shadowMult = getShadowPartnerMult(h.level);
          if (shadowMult > 0) {
            h.shadowAttackAnim = 0.34;
            h.shadowAttackAnimMax = 0.34;
            h.shadowAttackAngle = angle;
            hitEnemiesInLine(
              state,
              h.shadowX,
              h.shadowY,
              angle,
              NINJA_SPEAR_LENGTH,
              NINJA_SPEAR_WIDTH,
              spearDmg * shadowMult,
              'physical',
              h.critChance,
              0,
              0.25,
              1,
            );
            state.events.push({
              type: 'hero_ninja_spear',
              fromX: h.shadowX,
              fromY: h.shadowY - 20,
              angle,
              length: NINJA_SPEAR_LENGTH,
              isShadow: true,
            });
          }
          awardHeroXp(state, 6 + hits * 3);
        }
      }
    }

    // Basic Ranged Attack: Lyra Arrows / Ninja Claw (Throwing Knives Lv.3–5 → Blue Throwing Stars Lv.6+)
    if (h.attackCooldown <= 0) {
      if (h.heroId === 'lyra') {
        const isTwin = h.weaponSpec === 'twin_bow';
        const isGreat = h.weaponSpec === 'greatbow';
        const targets = selectTowerTargets(state.enemies, h.x, h.y, h.attackRange, 'first', true, isTwin ? 2 : 1, lanes);
        if (targets.length > 0) {
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.22;
          h.attackAnimMax = 0.22;
          h.attackKind = 'bow';
          h.attackSwingCount += 1;
          h.facing = targets[0].x >= h.x ? 1 : -1;
          const primaryAimY = targets[0].y - (targets[0].flying ? 26 : 6);
          const primaryAngle = Math.atan2(primaryAimY - (h.y - 24), targets[0].x - h.x);
          h.attackAngle = primaryAngle;
          const speed = isGreat ? 760 : 680;
          const dmgMult = isTwin ? 0.76 : isGreat ? 1.42 : 1.0;
          const critBonus = isGreat ? 0.12 : 0;
          const pierce = isGreat ? 0.5 : 0;
          const bowTipX = h.x + Math.cos(primaryAngle) * 16;
          const bowTipY = h.y - 24 + Math.sin(primaryAngle) * 10;

          for (const target of targets) {
            const aimY = target.y - (target.flying ? 26 : 6);
            const dist = Math.hypot(target.x - h.x, aimY - (h.y - 24));
            const shotAng = Math.atan2(aimY - (h.y - 24), target.x - h.x);
            state.projectiles.push({
              id: state.nextEntityId++,
              kind: 'arrow',
              variant: isTwin ? 'volley' : isGreat ? 'rapid' : 'normal',
              source: 'hero',
              armorPierce: pierce,
              fromX: h.x,
              fromY: h.y - 24,
              x: h.x,
              y: h.y - 24,
              targetX: target.x,
              targetY: aimY,
              targetEnemyId: target.id,
              damage: Math.round(h.damage * dmgMult),
              damageType: 'physical',
              critChance: Math.min(0.62, h.critChance + critBonus),
              splashRadius: 0,
              speed,
              progress: 0,
              flightDuration: Math.max(0.12, dist / speed),
              elapsed: 0,
              arcHeight: Math.min(20, dist * 0.06),
              angle: shotAng,
              launchOffsetX: bowTipX - h.x,
              launchOffsetY: bowTipY - (h.y - 24),
            });
          }
          awardHeroXp(state, 4);
          state.events.push({ type: 'projectile_fired', kind: 'arrow', x: bowTipX, y: bowTipY });
          state.events.push({
            type: 'hero_attack_fx',
            heroId: 'lyra',
            weaponSpec: h.weaponSpec,
            kind: 'bow',
            x: bowTipX,
            y: bowTipY,
            angle: primaryAngle,
            facing: h.facing,
            swingIndex: h.attackSwingCount,
          });
        }
      } else {
        // Ninja Claw Throwing Stars! (Razor Shuriken Lv.3–5 -> Blue Ilbi Throwing Stars Lv.6+!)
        const primary = selectTowerTarget(state.enemies, h.x, h.y, h.attackRange, 'first', true, lanes);
        if (primary) {
          h.attackCooldown = 1 / h.attackRate; // 2.50/s (2x Warrior attack rate!)
          h.attackAnim = 0.22;
          h.attackAnimMax = 0.22;
          h.attackKind = 'throw';
          h.attackSwingCount += 1;
          h.facing = primary.x >= h.x ? 1 : -1;
          const isBlueStar = h.level >= NINJA_BLUE_STAR_LEVEL;
          const starVariant = isBlueStar ? 'blue_star' : 'knife';
          const starMult = isBlueStar ? 1.28 * 1.15 : 1.28;
          const critBonus = isBlueStar ? 0.06 : 0;
          const shotDmg = Math.round(h.damage * starMult);
          const speed = isBlueStar ? 780 : 700;
          const aimY = primary.y - (primary.flying ? 26 : 8);
          const dist = Math.hypot(primary.x - h.x, aimY - (h.y - 22));
          const throwAngle = Math.atan2(aimY - (h.y - 22), primary.x - h.x);
          h.attackAngle = throwAngle;
          const handParity: 1 | -1 = h.attackSwingCount % 2 === 0 ? 1 : -1;
          const handX = h.x + Math.cos(throwAngle) * 16;
          const handY = h.y - 23 + Math.sin(throwAngle) * 8 + handParity * 4;

          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'shuriken',
            variant: starVariant,
            source: 'hero',
            armorPierce: isBlueStar ? 0.25 : 0.12,
            fromX: h.x,
            fromY: h.y - 22,
            x: h.x,
            y: h.y - 22,
            targetX: primary.x,
            targetY: aimY,
            targetEnemyId: primary.id,
            damage: shotDmg,
            damageType: 'physical',
            critChance: Math.min(0.62, h.critChance + critBonus),
            splashRadius: 0,
            speed,
            progress: 0,
            flightDuration: Math.max(0.1, dist / speed),
            elapsed: 0,
            arcHeight: 0,
            angle: throwAngle,
            curveOffset: handParity * (isBlueStar ? 13 : 10),
            spinDir: handParity,
            launchOffsetX: handX - h.x,
            launchOffsetY: handY - (h.y - 22),
          });

          // Lv.6–10 Shadow Partner simultaneously throws a violet shadow star!
          const shadowMult = getShadowPartnerMult(h.level);
          if (shadowMult > 0) {
            h.shadowAttackAnim = 0.22;
            h.shadowAttackAnimMax = 0.22;
            const sAngle = Math.atan2(aimY - (h.shadowY - 22), primary.x - h.shadowX);
            h.shadowAttackAngle = sAngle;
            const sHandX = h.shadowX + Math.cos(sAngle) * 14;
            const sHandY = h.shadowY - 23 + Math.sin(sAngle) * 7 - handParity * 4;
            const sDist = Math.hypot(primary.x - h.shadowX, aimY - (h.shadowY - 22));
            state.projectiles.push({
              id: state.nextEntityId++,
              kind: 'shuriken',
              variant: 'shadow_star',
              source: 'hero',
              armorPierce: isBlueStar ? 0.25 : 0.12,
              fromX: h.shadowX,
              fromY: h.shadowY - 22,
              x: h.shadowX,
              y: h.shadowY - 22,
              targetX: primary.x,
              targetY: aimY,
              targetEnemyId: primary.id,
              damage: Math.round(shotDmg * shadowMult),
              damageType: 'physical',
              critChance: Math.min(0.62, h.critChance + critBonus),
              splashRadius: 0,
              speed: speed * 0.94,
              progress: 0,
              flightDuration: Math.max(0.11, sDist / (speed * 0.94)),
              elapsed: 0,
              arcHeight: 0,
              angle: sAngle,
              curveOffset: -handParity * 15,
              spinDir: handParity === 1 ? -1 : 1,
              launchOffsetX: sHandX - h.shadowX,
              launchOffsetY: sHandY - (h.shadowY - 22),
            });
            state.events.push({
              type: 'hero_attack_fx',
              heroId: 'ninja',
              weaponSpec: 'claw',
              kind: 'throw',
              x: sHandX,
              y: sHandY,
              angle: sAngle,
              facing: h.facing,
              swingIndex: h.attackSwingCount + 1,
              isShadow: true,
              isBlueStar,
            });
          }

          awardHeroXp(state, 3);
          state.events.push({
            type: 'projectile_fired',
            kind: 'shuriken',
            x: handX,
            y: handY,
            variant: starVariant,
          });
          state.events.push({
            type: 'hero_attack_fx',
            heroId: 'ninja',
            weaponSpec: 'claw',
            kind: 'throw',
            x: handX,
            y: handY,
            angle: throwAngle,
            facing: h.facing,
            swingIndex: h.attackSwingCount,
            isBlueStar,
          });
        }
      }
    }
    return;
  }

  // =========================================================================
  // 2. MELEE HERO BRANCH: Sir Gerald (Warrior) & Kage (Base / Dual Katana)
  // =========================================================================

  // Process ongoing Ninja Dual-Katana 6-Hit Savage Blow consecutive flurry!
  if (h.savageBlowRemaining > 0) {
    h.savageBlowTimer -= dt;
    const shadowMult = h.heroId === 'ninja' ? getShadowPartnerMult(h.level) : 0;
    while (h.savageBlowRemaining > 0 && h.savageBlowTimer <= 0) {
      let target =
        h.savageBlowTargetId !== null
          ? state.enemies.find((e) => e.id === h.savageBlowTargetId && e.hp > 0)
          : undefined;
      if (!target) {
        target = state.enemies.find(
          (e) => e.hp > 0 && !e.flying && Math.hypot(e.x - h.x, e.y - h.y) <= e.radius + MELEE_ENGAGE_DISTANCE + 28,
        );
        h.savageBlowTargetId = target ? target.id : null;
      }
      if (!target) {
        h.savageBlowRemaining = 0;
        break;
      }
      h.attackAnim = 0.15;
      h.attackAnimMax = 0.15;
      h.attackKind = 'melee';
      h.attackSwingCount += 1;
      h.facing = target.x >= h.x ? 1 : -1;
      h.attackAngle = Math.atan2(target.y - h.y, target.x - h.x);
      const hitIdx = h.savageBlowHitIndex;
      const hitDmg = h.damage * SAVAGE_BLOW_DAMAGE_MULT;
      const wasAlive = target.hp > 0;
      damageEnemy(state, target, hitDmg, 'physical', true, hitIdx, h.critChance, 'hero', 0.18);
      state.events.push({ type: 'hero_savage_slash', x: target.x, y: target.y - 6, hitIndex: hitIdx });
      state.events.push({
        type: 'hero_attack_fx',
        heroId: 'ninja',
        weaponSpec: 'dual_katana',
        kind: 'melee',
        x: h.x + h.facing * 12,
        y: h.y - 20,
        angle: h.attackAngle,
        facing: h.facing,
        swingIndex: hitIdx,
      });

      // Lv.6–10 Shadow Partner strikes together on every Savage Blow hit!
      if (shadowMult > 0 && target.hp > 0) {
        h.shadowAttackAnim = 0.16;
        h.shadowAttackAnimMax = 0.16;
        h.shadowAttackAngle = h.attackAngle;
        damageEnemy(state, target, hitDmg * shadowMult, 'physical', true, hitIdx + 1, h.critChance, 'hero', 0.18);
        state.events.push({ type: 'hero_savage_slash', x: target.x + 8, y: target.y - 10, hitIndex: hitIdx, isShadow: true });
      }

      if (wasAlive && target.hp <= 0) {
        awardHeroXp(state, target.bounty * 2 + 5);
      } else if (hitIdx === 0) {
        awardHeroXp(state, 4);
      }
      h.savageBlowHitIndex += 1;
      h.savageBlowRemaining -= 1;
      h.savageBlowTimer += SAVAGE_BLOW_INTERVAL;
    }
  }

  const distToRally = Math.hypot(h.rallyX - h.x, h.rallyY - h.y);
  if (distToRally > 32 && h.engagedEnemyId === null) {
    const move = Math.min(distToRally, heroSpeed * dt);
    const dx = h.rallyX - h.x;
    const dy = h.rallyY - h.y;
    h.x += (dx / distToRally) * move;
    h.y += (dy / distToRally) * move;
    h.facing = dx >= 0 ? 1 : -1;
    h.walkPhase += dt * (h.heroId === 'ninja' ? 18 : 11);
    h.regenDelay = Math.max(0, h.regenDelay - dt);
    if (h.regenDelay <= 0 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.16 * dt);
    }
    return;
  }

  // Hero engages GROUND enemies only (flying enemies pass overhead!)
  let enemy =
    h.engagedEnemyId !== null ? state.enemies.find((e) => e.id === h.engagedEnemyId && e.hp > 0 && !e.flying) : undefined;
  if (!enemy) {
    h.engagedEnemyId = null;
    let candidate: EnemyEntity | undefined;
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.flying || e.engagedByHero) continue;
      const d = Math.hypot(e.x - h.rallyX, e.y - h.rallyY);
      if (d <= HERO_INTERCEPT_RADIUS) {
        const candUnengaged = candidate && candidate.engagedBySoldierId === null;
        const thisUnengaged = e.engagedBySoldierId === null;
        if (
          !candidate ||
          (thisUnengaged && !candUnengaged) ||
          (thisUnengaged === candUnengaged && e.pathDistance > candidate.pathDistance)
        ) {
          candidate = e;
        }
      }
    }
    if (candidate) {
      h.engagedEnemyId = candidate.id;
      candidate.engagedByHero = true;
      enemy = candidate;
    }
  }

  if (enemy) {
    const standOffsetX = h.x <= enemy.x ? -(enemy.radius + 12) : enemy.radius + 12;
    const desiredX = enemy.x + standOffsetX;
    const desiredY = enemy.y;
    const dx = desiredX - h.x;
    const dy = desiredY - h.y;
    const dist = Math.hypot(dx, dy);
    h.facing = enemy.x >= h.x ? 1 : -1;

    if (dist > 6) {
      const move = Math.min(dist, heroSpeed * dt);
      h.x += (dx / dist) * move;
      h.y += (dy / dist) * move;
      h.walkPhase += dt * (h.heroId === 'ninja' ? 18 : 10);
    }

    if (Math.hypot(enemy.x - h.x, enemy.y - h.y) <= enemy.radius + MELEE_ENGAGE_DISTANCE + 4) {
      // 2A. Signature Active Mobbing Spells (Warrior 5s Sword Storm / Earthshatter; Ninja 6s Shadow Explosion)
      if (h.cleaveCooldown <= 0) {
        h.cleaveCooldown = h.cleaveMaxCooldown;
        h.cleaveAnim = 0.42;
        h.attackCooldown = Math.max(h.attackCooldown, 0.3);

        if (h.heroId === 'ninja') {
          // Ninja Dual Katana (or base Lv.1–2) 6s Mobbing Skill: SHADOW EXPLOSION AOE!
          const radius = NINJA_EXPLOSION_RADIUS;
          const expDmg = h.cleaveDamage * 1.35;
          const shadowMult = getShadowPartnerMult(h.level);
          state.events.push({ type: 'hero_ninja_explosion', x: h.x, y: h.y, radius });
          let hits = 0;
          for (const other of state.enemies) {
            if (other.hp <= 0) continue;
            if (Math.hypot(other.x - h.x, other.y - h.y) <= radius + other.radius) {
              const wasAlive = other.hp > 0;
              damageEnemy(state, other, expDmg, 'fire', true, undefined, h.critChance, 'hero');
              if (shadowMult > 0 && other.hp > 0) {
                damageEnemy(state, other, expDmg * shadowMult, 'magic', true, 1, h.critChance, 'hero');
              }
              hits += 1;
              if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 2);
            }
          }
          if (shadowMult > 0) {
            h.shadowAttackAnim = 0.36;
            state.events.push({ type: 'hero_ninja_explosion', x: h.shadowX, y: h.shadowY, radius: radius * 0.85, isShadow: true });
          }
          awardHeroXp(state, 6 + hits * 4);
        } else if (h.weaponSpec === 'greatsword') {
          // Warrior Giant Two-Handed Sword 5s Ultimate: GIANT SWORD STORM (Tornado Spin powered by strike charges!)
          const charges = h.swordChargeStacks;
          h.swordChargeStacks = 0;
          const stormMult = 1.2 + charges * 0.22; // up to 2.3x at 5 full charges!
          const stormDmg = h.cleaveDamage * stormMult;
          state.events.push({ type: 'hero_sword_storm', x: h.x, y: h.y, radius: SWORD_STORM_RADIUS, charges });
          let hits = 0;
          for (const other of state.enemies) {
            if (other.hp <= 0) continue;
            if (Math.hypot(other.x - h.x, other.y - h.y) <= SWORD_STORM_RADIUS + other.radius) {
              const wasAlive = other.hp > 0;
              damageEnemy(state, other, stormDmg, 'physical', true, undefined, h.critChance, 'hero', 0.35);
              if (other.hp > 0 && charges >= 3) {
                applyEnemyStun(state, other, 0.5);
              }
              hits += 1;
              if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 2);
            }
          }
          if (hits > 0 && h.hp < h.maxHp) {
            h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * HERO_CLEAVE_HEAL_FRACTION));
          }
          awardHeroXp(state, 8 + hits * 4);
        } else if (h.weaponSpec === 'polearm') {
          // Warrior Polearm 5s Ultimate: EARTHSHATTER (slams polearm, hits & stuns mobs in a row!)
          const angle = Math.atan2(enemy.y - h.y, enemy.x - h.x);
          h.attackAngle = angle;
          h.attackKind = 'slam';
          h.attackSwingCount += 1;
          const shatterDmg = h.cleaveDamage * 1.48;
          const hits = hitEnemiesInLine(
            state,
            h.x,
            h.y,
            angle,
            EARTHSHATTER_LENGTH,
            EARTHSHATTER_WIDTH,
            shatterDmg,
            'physical',
            h.critChance,
            EARTHSHATTER_STUN_DURATION,
            0.4,
          );
          state.events.push({
            type: 'hero_earthshatter',
            x: h.x,
            y: h.y,
            angle,
            length: EARTHSHATTER_LENGTH,
            width: EARTHSHATTER_WIDTH,
          });
          if (hits > 0 && h.hp < h.maxHp) {
            h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * HERO_CLEAVE_HEAL_FRACTION));
          }
          awardHeroXp(state, 8 + hits * 4);
        } else {
          // Pre-Lv.3 Paladin Radiant Cleave (5s CD)
          state.events.push({ type: 'hero_cleave', x: h.x, y: h.y, radius: h.cleaveRadius });
          let hits = 0;
          for (const other of state.enemies) {
            if (other.hp <= 0) continue;
            if (Math.hypot(other.x - h.x, other.y - h.y) <= h.cleaveRadius + other.radius) {
              const wasAlive = other.hp > 0;
              damageEnemy(state, other, h.cleaveDamage, 'magic', true, undefined, h.critChance, 'hero');
              hits += 1;
              if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 2);
            }
          }
          if (hits > 0 && h.hp < h.maxHp) {
            h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * HERO_CLEAVE_HEAL_FRACTION));
          }
          awardHeroXp(state, 6 + hits * 4);
        }
      } else if (h.attackCooldown <= 0 && h.savageBlowRemaining === 0) {
        // 2B. Basic Melee Attacks
        if (h.heroId === 'ninja' && h.weaponSpec === 'dual_katana') {
          // Ninja Dual Katana: Consecutive 6-hit SAVAGE BLOW flurry!
          h.attackCooldown = 0.56;
          h.attackAnim = 0.16;
          h.savageBlowTargetId = enemy.id;
          h.savageBlowRemaining = SAVAGE_BLOW_HITS; // 6 consecutive hits!
          h.savageBlowHitIndex = 0;
          h.savageBlowTimer = 0;
        } else if (h.heroId === 'gerald' && h.weaponSpec === 'greatsword') {
          // Warrior Giant Two-Handed Sword: Massive single-target strike + brief stun + builds Sword Storm charge!
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.28;
          h.attackAnimMax = 0.28;
          h.attackKind = 'melee';
          h.attackSwingCount += 1;
          h.attackAngle = Math.atan2(enemy.y - h.y, enemy.x - h.x);
          h.swordChargeStacks = Math.min(GREATSWORD_MAX_CHARGES, h.swordChargeStacks + 1);
          const wasAlive = enemy.hp > 0;
          damageEnemy(state, enemy, h.damage * GREATSWORD_DAMAGE_MULT, 'physical', true, undefined, h.critChance, 'hero', 0.25);
          if (enemy.hp > 0) {
            applyEnemyStun(state, enemy, GREATSWORD_STUN_DURATION);
          }
          awardHeroXp(state, wasAlive && enemy.hp <= 0 ? enemy.bounty * 2 + 6 : 5);
          state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5, heavy: true, isHero: true });
          state.events.push({
            type: 'hero_attack_fx',
            heroId: 'gerald',
            weaponSpec: 'greatsword',
            kind: 'melee',
            x: h.x + h.facing * 14,
            y: h.y - 20,
            angle: h.attackAngle,
            facing: h.facing,
            swingIndex: h.attackSwingCount,
          });
        } else if (h.heroId === 'gerald' && h.weaponSpec === 'polearm') {
          // Warrior Polearm Halberd: 30% slower than Greatsword, higher per-hit damage, sweeps up to 4 foes (clips air!)
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.3;
          h.attackAnimMax = 0.3;
          h.attackKind = 'melee';
          h.attackSwingCount += 1;
          h.attackAngle = Math.atan2(enemy.y - h.y, enemy.x - h.x);
          h.sweepAnim = 0.32;
          state.events.push({
            type: 'hero_polearm_sweep',
            x: h.x,
            y: h.y,
            facing: h.facing,
            radius: POLEARM_SWEEP_RADIUS,
          });
          state.events.push({
            type: 'hero_attack_fx',
            heroId: 'gerald',
            weaponSpec: 'polearm',
            kind: 'melee',
            x: h.x + h.facing * 16,
            y: h.y - 18,
            angle: h.attackAngle,
            facing: h.facing,
            swingIndex: h.attackSwingCount,
          });
          const sweepTargets: EnemyEntity[] = [enemy];
          const others = state.enemies
            .filter(
              (other) =>
                other.hp > 0 &&
                other.id !== enemy.id &&
                Math.hypot(other.x - h.x, other.y - h.y) <= POLEARM_SWEEP_RADIUS + other.radius,
            )
            .sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y));
          for (const extra of others.slice(0, POLEARM_MAX_TARGETS - 1)) {
            sweepTargets.push(extra);
          }
          let kills = 0;
          for (const t of sweepTargets) {
            const wasAlive = t.hp > 0;
            damageEnemy(state, t, h.damage * POLEARM_DAMAGE_MULT, 'physical', true, undefined, h.critChance, 'hero', POLEARM_ARMOR_PIERCE);
            if (wasAlive && t.hp <= 0) {
              kills += 1;
              awardHeroXp(state, t.bounty * 2 + 5);
            }
          }
          if (kills === 0) awardHeroXp(state, 5 + sweepTargets.length * 2);
          state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5, heavy: true, isHero: true });
        } else {
          // Base Lv.1–2 Paladin or Base Lv.1–2 Ninja rapid melee strike
          h.attackCooldown = 1 / h.attackRate;
          const dur = h.heroId === 'ninja' ? 0.18 : 0.24;
          h.attackAnim = dur;
          h.attackAnimMax = dur;
          h.attackKind = 'melee';
          h.attackSwingCount += 1;
          h.attackAngle = Math.atan2(enemy.y - h.y, enemy.x - h.x);
          const wasAlive = enemy.hp > 0;
          damageEnemy(state, enemy, h.damage, 'physical', true, undefined, h.critChance, 'hero');
          const shadowMult = h.heroId === 'ninja' ? getShadowPartnerMult(h.level) : 0;
          if (shadowMult > 0 && enemy.hp > 0) {
            h.shadowAttackAnim = 0.18;
            h.shadowAttackAnimMax = 0.18;
            h.shadowAttackAngle = h.attackAngle;
            damageEnemy(state, enemy, h.damage * shadowMult, 'physical', true, 1, h.critChance, 'hero');
          }
          awardHeroXp(state, wasAlive && enemy.hp <= 0 ? enemy.bounty * 2 + 6 : 4);
          state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5, isHero: true });
          state.events.push({
            type: 'hero_attack_fx',
            heroId: h.heroId,
            weaponSpec: h.weaponSpec,
            kind: 'melee',
            x: h.x + h.facing * 12,
            y: h.y - 20,
            angle: h.attackAngle,
            facing: h.facing,
            swingIndex: h.attackSwingCount,
          });
        }
      }
    }
  } else {
    if (distToRally > 2) {
      const dx = h.rallyX - h.x;
      const dy = h.rallyY - h.y;
      const move = Math.min(distToRally, heroSpeed * dt);
      h.x += (dx / distToRally) * move;
      h.y += (dy / distToRally) * move;
      h.facing = dx >= 0 ? 1 : -1;
      h.walkPhase += dt * (h.heroId === 'ninja' ? 18 : 10);
    } else if (h.airAttackCooldown <= 0) {
      // Unengaged melee Heroes hurl anti-air Javelins / Ninja Kunai at nearby flying enemies!
      const flyer = state.enemies
        .filter((e) => e.hp > 0 && e.flying && Math.hypot(e.x - h.x, e.y - h.y) <= HERO_AIR_RANGE)
        .sort((a, b) => b.pathDistance - a.pathDistance)[0];
      if (flyer) {
        const isNinja = h.heroId === 'ninja';
        h.airAttackCooldown = isNinja ? 0.42 : 0.9;
        h.attackAnim = 0.22;
        h.attackAnimMax = 0.22;
        h.attackKind = 'throw';
        h.attackSwingCount += 1;
        h.facing = flyer.x >= h.x ? 1 : -1;
        const speed = isNinja ? 720 : 580;
        const aimY = flyer.y - 26;
        const d = Math.hypot(flyer.x - h.x, aimY - (h.y - 22));
        const throwAng = Math.atan2(aimY - (h.y - 22), flyer.x - h.x);
        h.attackAngle = throwAng;
        const handParity: 1 | -1 = h.attackSwingCount % 2 === 0 ? 1 : -1;
        const handX = h.x + Math.cos(throwAng) * 15;
        const handY = h.y - 24 + Math.sin(throwAng) * 8;
        const isBlueStar = isNinja && h.level >= NINJA_BLUE_STAR_LEVEL;
        state.projectiles.push({
          id: state.nextEntityId++,
          kind: isNinja ? 'shuriken' : 'javelin',
          variant: isNinja ? (isBlueStar ? 'blue_star' : 'knife') : 'lv4',
          source: 'hero',
          fromX: h.x,
          fromY: h.y - 22,
          x: h.x,
          y: h.y - 22,
          targetX: flyer.x,
          targetY: aimY,
          targetEnemyId: flyer.id,
          damage: isNinja ? Math.round(h.damage * 1.15) : Math.round(h.damage * 1.2),
          damageType: 'physical',
          critChance: h.critChance,
          splashRadius: 0,
          speed,
          progress: 0,
          flightDuration: Math.max(0.11, d / speed),
          elapsed: 0,
          arcHeight: 0,
          angle: throwAng,
          curveOffset: isNinja ? handParity * 10 : undefined,
          spinDir: isNinja ? handParity : undefined,
          launchOffsetX: handX - h.x,
          launchOffsetY: handY - (h.y - 22),
        });
        awardHeroXp(state, 5);
        state.events.push({ type: 'projectile_fired', kind: isNinja ? 'shuriken' : 'javelin', x: handX, y: handY });
        state.events.push({
          type: 'hero_attack_fx',
          heroId: h.heroId,
          weaponSpec: h.weaponSpec,
          kind: 'throw',
          x: handX,
          y: handY,
          angle: throwAng,
          facing: h.facing,
          swingIndex: h.attackSwingCount,
          isBlueStar,
        });
      }
    }
    h.regenDelay = Math.max(0, h.regenDelay - dt);
    if (h.regenDelay <= 0 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.16 * dt);
    }
  }
}
