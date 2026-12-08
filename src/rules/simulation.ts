import {
  ARCHER_SPECIALIZATIONS,
  CRIT_CHANCE,
  CRIT_DAMAGE_MULT,
  DAMAGE_VARIANCE_SPREAD,
  DIFFICULTIES,
  ENEMY_DEFS,
  GAME_HEIGHT,
  GAME_WIDTH,
  getHeroStatsForLevel,
  getMapWaves,
  getWaveHpMultiplier,
  HERO_AIR_RANGE,
  HERO_AURA_DAMAGE_MULT,
  HERO_AURA_RADIUS,
  HERO_CLEAVE_HEAL_FRACTION,
  HERO_INTERCEPT_RADIUS,
  HERO_MOVE_SPEED,
  HERO_RESPAWN_SECONDS,
  HERO_ROSTER,
  HERO_WEAPON_DEFS,
  HYDRA_SPECIALIZATIONS,
  METEOR_COOLDOWN,
  METEOR_DAMAGE,
  METEOR_FALL_DURATION,
  METEOR_RADIUS,
  NEXT_WAVE_COUNTDOWN_SECONDS,
  POLEARM_ARMOR_PIERCE,
  POLEARM_DAMAGE_MULT,
  POLEARM_MAX_TARGETS,
  POLEARM_SWEEP_RADIUS,
  REINFORCEMENTS_COOLDOWN,
  REINFORCEMENTS_DURATION,
  SAVAGE_BLOW_DAMAGE_MULT,
  SAVAGE_BLOW_HITS,
  SAVAGE_BLOW_INTERVAL,
  SELL_REFUND_RATE,
  SOLDIER_AIR_RANGE,
  TOWER_DEFS,
  TOWER_SPECIALIZATIONS,
} from './config.ts';
import { getMapDef, getMapLanes } from './maps.ts';
import { closestPointOnAnyLane, samplePath } from './path.ts';
import type {
  ArcherSpecialization,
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
  MapId,
  SoldierEntity,
  TargetingMode,
  TowerEntity,
  TowerSpecialization,
  TowerType,
  Vec2,
} from './types.ts';

const SOLDIER_MOVE_SPEED = 132;
const SOLDIER_INTERCEPT_RADIUS = 66;
const MELEE_ENGAGE_DISTANCE = 20;
const SOLDIER_REGEN_DELAY = 3.5;
const SOLDIER_REGEN_RATE = 0.14;

const TARGETING_CYCLE: TargetingMode[] = ['first', 'strongest', 'closest'];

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
    cleaveAnim: 0,
    sweepAnim: 0,
    walkPhase: 0,
    regenDelay: 0,
    savageBlowTargetId: null,
    savageBlowRemaining: 0,
    savageBlowTimer: 0,
    savageBlowHitIndex: 0,
    airAttackCooldown: 0,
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
  state.events.push({ type: 'hero_weapon_chosen', weapon, x: h.x, y: h.y });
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

export function getMaxTowerLevel(tower: TowerEntity): number {
  return tower.type === 'barracks' ? 6 : 5;
}

export function getTowerStats(tower: TowerEntity) {
  if (tower.type === 'archer' && tower.level >= 4 && (tower.specialization === 'multishot' || tower.specialization === 'rapid')) {
    const spec = ARCHER_SPECIALIZATIONS[tower.specialization];
    return tower.level >= 5 ? spec.lv5Stats : spec.stats;
  }
  if (tower.type === 'hydra' && tower.level >= 4 && (tower.specialization === 'fireblast' || tower.specialization === 'tri_hydra')) {
    const spec = HYDRA_SPECIALIZATIONS[tower.specialization];
    return tower.level >= 5 ? spec.lv5Stats : spec.stats;
  }
  const levels = TOWER_DEFS[tower.type].levels;
  return levels[Math.min(levels.length - 1, tower.level - 1)];
}

export function getNextTowerStats(tower: TowerEntity) {
  if ((tower.type === 'archer' || tower.type === 'hydra') && tower.level === 4 && tower.specialization) {
    return TOWER_SPECIALIZATIONS[tower.specialization].lv5Stats;
  }
  const levels = TOWER_DEFS[tower.type].levels;
  if (tower.level < levels.length) {
    return levels[tower.level];
  }
  return null;
}

export function canSpecializeTower(tower: TowerEntity): boolean {
  return (tower.type === 'archer' || tower.type === 'hydra') && tower.level === 3;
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
  if (!tower || tower.type !== 'archer' || tower.level !== 3) return false;

  const specDef = ARCHER_SPECIALIZATIONS[spec];
  if (state.gold < specDef.stats.cost) return false;

  state.gold -= specDef.stats.cost;
  tower.level = 4;
  tower.specialization = spec;
  tower.totalInvested += specDef.stats.cost;
  tower.maxCooldown = 1 / specDef.stats.fireRate;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);
  tower.secondaryCooldown = 0.5; // Ready Lv.4 Windblast Knockback quickly!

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
  if (!tower || tower.type !== 'hydra' || tower.level !== 3) return false;

  const specDef = HYDRA_SPECIALIZATIONS[spec];
  if (state.gold < specDef.stats.cost) return false;

  state.gold -= specDef.stats.cost;
  tower.level = 4;
  tower.specialization = spec;
  tower.totalInvested += specDef.stats.cost;
  tower.maxCooldown = 1 / specDef.stats.fireRate;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);
  tower.secondaryCooldown = 0.5; // Ready Lv.4 Inferno Nova quickly!

  if (spec === 'tri_hydra') {
    const heads = specDef.stats.independentHeads ?? 3;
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
): {
  damage: number;
  resisted: boolean;
} {
  if (damageType === 'magic' || damageType === 'frost') {
    const reduced = Math.max(1, Math.round(rawDamage * (1 - magicResist)));
    return { damage: reduced, resisted: magicResist >= 0.35 };
  }
  const effectiveArmor =
    damageType === 'fire' ? armor * 0.45 : damageType === 'explosive' ? armor * 0.55 : armor;
  const reduced = Math.max(1, Math.round(rawDamage * (1 - effectiveArmor)));
  return { damage: reduced, resisted: effectiveArmor >= 0.35 };
}

function getSoldierFormationOffset(slotIndex: number, count: number): Vec2 {
  if (count <= 1) return { x: 0, y: 0 };
  if (count === 2) {
    return slotIndex === 0 ? { x: -13, y: -7 } : { x: 13, y: 7 };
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
      { x: -15, y: -11 },
      { x: 15, y: -11 },
      { x: -15, y: 11 },
      { x: 15, y: 11 },
    ];
    return pts[slotIndex % 4];
  }
  // 5-soldier Royal Citadel shield wall across the wide lane
  const pts = [
    { x: 0, y: -16 },
    { x: -20, y: -4 },
    { x: 20, y: -4 },
    { x: -13, y: 13 },
    { x: 13, y: 13 },
  ];
  return pts[slotIndex % 5];
}

function spawnBarracksSoldier(
  state: GameState,
  tower: TowerEntity,
  slotIndex: number,
  spawnAtGate: boolean,
): SoldierEntity {
  const stats = getTowerStats(tower);
  const count = stats.soldierCount ?? tower.level;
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
  let tx = Math.max(64, Math.min(GAME_WIDTH - 80, clickX));
  let ty = Math.max(72, Math.min(GAME_HEIGHT - 54, clickY));
  const dx = tx - tower.x;
  const dy = ty - tower.y;
  const dist = Math.hypot(dx, dy);
  if (dist > stats.range) {
    tx = tower.x + (dx / dist) * stats.range;
    ty = tower.y + (dy / dist) * stats.range;
  }

  tower.rallyX = tx;
  tower.rallyY = ty;
  const count = stats.soldierCount ?? tower.level;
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
    secondaryCooldown: 0.2,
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
  tower.level = (tower.level + 1) as 1 | 2 | 3 | 4 | 5 | 6;
  tower.totalInvested += cost;
  const nextStats = getTowerStats(tower);
  tower.maxCooldown = nextStats.fireRate > 0 ? 1 / nextStats.fireRate : 1;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);
  if (tower.level === 4 && tower.type !== 'ice') {
    // Ready newly unlocked Lv.4 active spell quickly!
    tower.secondaryCooldown = 0.5;
  }

  if (tower.type === 'barracks') {
    const newCount = nextStats.soldierCount ?? Math.min(5, tower.level);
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
  const clampedX = Math.max(76, Math.min(GAME_WIDTH - 92, targetX));
  const clampedY = Math.max(80, Math.min(GAME_HEIGHT - 56, targetY));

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
  const def = ENEMY_DEFS[type];
  const mapDef = getMapDef(state.mapId);
  const diff = DIFFICULTIES[state.difficulty];
  const lanes = getMapLanes(state.mapId);
  const safeLane = laneIndex % lanes.length;
  const start = samplePath(lanes[safeLane], 0);
  const waveMult = def.isBoss ? 1.0 : getWaveHpMultiplier(state.currentWave);
  const scaledHp = Math.round(def.maxHp * waveMult * mapDef.enemyHpMult * diff.hpMult);
  const scaledSpeed = def.speed * diff.speedMult;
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
    armor: def.armor,
    magicResist: def.magicResist ?? 0,
    slowResist: def.slowResist ?? 0,
    enrageSpeedMult: def.enrageSpeedMult ?? 1,
    flying: Boolean(def.flying),
    healCooldown: def.healCooldown ? def.healCooldown * 0.7 : 0,
    castAnim: 0,
    meleeDamage: def.meleeDamage,
    meleeRate: def.meleeRate,
    attackCooldown: 0.3,
    rangedAttackCooldown: 0.45,
    bounty: def.bounty,
    livesCost: def.livesCost,
    radius: def.radius,
    engagedBySoldierId: null,
    engagedByHero: false,
    slowTimer: 0,
    slowFactor: 0,
    freezeTimer: 0,
    stunTimer: 0,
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
): void {
  if (enemy.hp <= 0) return;
  const effArmor = enemy.armor * (1 - Math.max(0, Math.min(1, armorPierce)));
  const { damage: postArmor, resisted } = computeDamageAfterArmor(rawDamage, damageType, effArmor, enemy.magicResist);
  const varied = rollDamageVariance(postArmor);
  const { damage, isCrit } = allowCrit ? rollCriticalDamage(varied, simulationRng, critChance) : { damage: varied, isCrit: false };
  const effectiveDealt = Math.min(enemy.hp, damage);
  state.damageStats[source] += Math.max(0, Math.round(effectiveDealt));
  enemy.hp -= damage;
  enemy.hurtFlash = 0.12;
  state.events.push({
    type: 'damage_dealt',
    x: enemy.x,
    y: enemy.y - enemy.radius - (enemy.flying ? 26 : 6),
    amount: damage,
    damageType,
    resisted,
    isCrit,
    stackIndex,
  });

  if (enemy.hp <= 0) {
    killEnemy(state, enemy);
  }
}

function killEnemy(state: GameState, enemy: EnemyEntity): void {
  releaseEnemyEngagement(state, enemy);
  const diff = DIFFICULTIES[state.difficulty];
  state.gold += enemy.bounty;
  state.enemiesKilled += 1;
  state.score += Math.round((enemy.bounty * 10 + (enemy.isBoss ? 1500 : 0)) * diff.scoreMult);
  state.events.push({
    type: 'enemy_killed',
    x: enemy.x,
    y: enemy.y,
    enemyType: enemy.type,
    bounty: enemy.bounty,
    facing: enemy.facing,
  });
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
  const scored: { enemy: EnemyEntity; score: number }[] = [];

  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    if (enemy.flying && !canHitFlying) continue;
    const dx = enemy.x - originX;
    const dy = enemy.y - originY;
    const dSq = dx * dx + dy * dy;
    if (dSq > rangeSq) continue;

    let score = 0;
    if (mode === 'first') {
      const len = lanes?.[enemy.laneIndex]?.totalLength ?? 1;
      score = lanes ? enemy.pathDistance / Math.max(1, len) : enemy.pathDistance;
    } else if (mode === 'strongest') {
      score = enemy.hp * 1000 + enemy.pathDistance * 0.01;
    } else {
      score = -dSq;
    }
    scored.push({ enemy, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, maxTargets).map((s) => s.enemy);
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
  return selectTowerTargets(enemies, originX, originY, range, mode, canHitFlying, 1, lanes)[0] ?? null;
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

  const dt = Math.min(rawDt, 0.1) * state.speedMultiplier;
  if (dt <= 0) return;

  const mapDef = getMapDef(state.mapId);
  const lanes = getMapLanes(state.mapId);
  const diff = DIFFICULTIES[state.difficulty];
  state.elapsedTime += dt;

  // 1. Spell cooldowns
  state.spells.reinforcements.cooldownRemaining = Math.max(0, state.spells.reinforcements.cooldownRemaining - dt);
  state.spells.meteor.cooldownRemaining = Math.max(0, state.spells.meteor.cooldownRemaining - dt);

  // 2. Wave spawning & countdown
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

  // 3b. Burning Crater Zones (from Artillery & Hydra)
  for (let i = state.burnZones.length - 1; i >= 0; i--) {
    const bz = state.burnZones[i];
    bz.remaining -= dt;
    bz.tickTimer -= dt;
    if (bz.tickTimer <= 0) {
      bz.tickTimer += 0.5;
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || enemy.flying) continue;
        if (Math.hypot(enemy.x - bz.x, enemy.y - bz.y) <= bz.radius + enemy.radius) {
          damageEnemy(state, enemy, bz.dps * 0.5, 'explosive', true, undefined, CRIT_CHANCE, bz.source ?? 'artillery');
        }
      }
    }
    if (bz.remaining <= 0) {
      state.burnZones.splice(i, 1);
    }
  }

  // 4. Tower attacks (Archer, Ice Frost Nova + Icicle Spear, Mage Chain Lightning, Artillery)
  for (const tower of state.towers) {
    const def = TOWER_DEFS[tower.type];
    const stats = getTowerStats(tower);

    tower.cooldown = Math.max(0, tower.cooldown - dt);
    tower.secondaryCooldown = Math.max(0, tower.secondaryCooldown - dt);
    tower.fireAnim = Math.max(0, tower.fireAnim - dt * 2.8);

    // 4-0. Barracks — respawns fallen infantry up to Lv.1 (1) .. Lv.5 (5)
    if (tower.type === 'barracks') {
      const maxTroops = stats.soldierCount ?? tower.level;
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

      // Barracks Lv.4+ Active Spell: WARHORN RALLY (7s CD: heals squad, grants fury buff + golden shockwave!)
      if (tower.level >= 4 && stats.spellCooldown && tower.secondaryCooldown <= 0) {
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
            damageEnemy(state, e, stats.spellDamage ?? 3600, 'physical', true, undefined, stats.critChance ?? CRIT_CHANCE, 'barracks');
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
      // 4a. Frost Nova Blast (5s cooldown): freezes enemies on the spot for 1.5s, then slows them down!
      if (tower.cooldown <= 0) {
        const inRange = state.enemies.filter(
          (e) => e.hp > 0 && Math.hypot(e.x - tower.x, e.y - tower.y) <= stats.range + e.radius,
        );
        if (inRange.length > 0) {
          tower.maxCooldown = 1 / stats.fireRate; // 5.0 seconds
          tower.cooldown = tower.maxCooldown;
          tower.fireAnim = 1.0;

          const freezeDur = stats.freezeDuration ?? 1.5;
          const baseSlow = stats.slowFactor ?? 0.38;
          const slowDuration = stats.slowDuration ?? 3.0;
          state.events.push({ type: 'frost_nova', x: tower.x, y: tower.y, radius: stats.range, level: tower.level });

          for (const e of inRange) {
            e.freezeTimer = Math.max(e.freezeTimer, freezeDur);
            const appliedSlow = baseSlow * (1 - e.slowResist);
            e.slowFactor = Math.max(e.slowFactor, appliedSlow);
            e.slowTimer = Math.max(e.slowTimer, slowDuration * (1 - e.slowResist * 0.35));
            state.events.push({ type: 'enemy_frozen', x: e.x, y: e.y, duration: freezeDur });
            damageEnemy(state, e, stats.damage, 'frost', true, undefined, stats.critChance ?? CRIT_CHANCE, 'ice');
          }
        }
      }

      // 4b. Frost Bolt ranged projectile (unlocked at higher levels Lv.2+, Twin Bolts at Lv.4!)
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
          const speed = stats.projectileSpeed ?? 560;
          const muzzleY = tower.y - 36;
          icicleTargets.forEach((target, idx) => {
            const offsetX = icicleTargets.length > 1 ? (idx === 0 ? -12 : 12) : 0;
            const fromX = tower.x + offsetX;
            const dist = Math.hypot(target.x - fromX, target.y - muzzleY);
            state.projectiles.push({
              id: state.nextEntityId++,
              kind: 'icicle',
              variant: tower.level >= 4 ? 'lv4' : 'normal',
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
              critChance: stats.critChance ?? CRIT_CHANCE,
              splashRadius: 0,
              slowFactor: (stats.slowFactor ?? 0.38) * 0.7,
              slowDuration: (stats.slowDuration ?? 3.0) * 0.65,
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

    // 4b-1. Hydra Lv.4+ Active Spell: INFERNO NOVA (6.5s CD volcanic dragonfire wave across range!)
    if (tower.type === 'hydra' && tower.level >= 4 && stats.spellCooldown && tower.secondaryCooldown <= 0) {
      const novaRadius = Math.max(stats.spellRadius ?? 155, stats.range);
      const inNova = state.enemies.filter(
        (e) => e.hp > 0 && Math.hypot(e.x - tower.x, e.y - tower.y) <= novaRadius + e.radius,
      );
      if (inNova.length > 0) {
        tower.secondaryCooldown = stats.spellCooldown;
        tower.fireAnim = 1.0;
        const spellDmg = stats.spellDamage ?? 10000;
        for (const e of inNova) {
          damageEnemy(state, e, spellDmg, 'fire', true, undefined, stats.critChance ?? CRIT_CHANCE, 'hydra');
        }
        // Leave a scorching magma ring under the frontmost struck foe
        const lead = inNova.slice().sort((a, b) => b.pathDistance - a.pathDistance)[0];
        if (lead && stats.burnDps && stats.burnDuration) {
          state.burnZones.push({
            id: state.nextEntityId++,
            source: 'hydra',
            x: lead.x,
            y: lead.y,
            radius: 74,
            dps: Math.round(stats.burnDps * 1.15),
            tickTimer: 0.5,
            remaining: stats.burnDuration,
            maxDuration: stats.burnDuration,
          });
        }
        state.events.push({
          type: 'hydra_inferno_nova',
          x: tower.x,
          y: tower.y,
          radius: novaRadius,
        });
      }
    }

    // 4b-2. Tri-Head Hydra (Lv.4+ specialization): 3 independent fire-spitting turrets!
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
        tower.headCooldowns[hIdx] = Math.max(0, tower.headCooldowns[hIdx] - dt);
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

        // Prefer an unclaimed enemy so the 3 turrets independently engage separate foes, falling back to primary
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
          critChance: stats.critChance ?? CRIT_CHANCE,
          splashRadius: stats.splashRadius ?? 34,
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

    // 4b-3. Archer Lv.4+ Active Spell: KNOCKBACK WINDBLAST (8s CD, pushes up to 5 enemies back!)
    if (tower.type === 'archer' && tower.level >= 4 && stats.knockbackCooldown && tower.secondaryCooldown <= 0) {
      const kbTargets = selectTowerTargets(
        state.enemies,
        tower.x,
        tower.y,
        stats.range,
        'first',
        true,
        stats.knockbackMaxTargets ?? 5,
        lanes,
      );
      if (kbTargets.length > 0) {
        tower.secondaryCooldown = stats.knockbackCooldown;
        tower.fireAnim = 1.0;
        const primaryKb = kbTargets[0];
        const blastAngle = Math.atan2(primaryKb.y - tower.y, primaryKb.x - tower.x);
        tower.aimAngle = blastAngle;
        const basePush = stats.knockbackDistance ?? 115;
        const pushedTargets: { fromX: number; fromY: number; toX: number; toY: number }[] = [];

        for (const e of kbTargets) {
          const fromX = e.x;
          const fromY = e.y;
          releaseEnemyEngagement(state, e);
          const pushDist = e.isBoss ? Math.round(basePush * 0.45) : basePush;
          e.pathDistance = Math.max(0, e.pathDistance - pushDist);
          const lane = lanes[e.laneIndex];
          const newPos = samplePath(lane, e.pathDistance);
          const perpX = -newPos.dy;
          const perpY = newPos.dx;
          e.x = newPos.x + perpX * e.laneOffset;
          e.y = newPos.y + perpY * e.laneOffset;
          pushedTargets.push({ fromX, fromY, toX: e.x, toY: e.y });
          damageEnemy(state, e, stats.damage * 1.15, 'physical', true, undefined, stats.critChance ?? CRIT_CHANCE, 'archer');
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

    // 4b-4. Mage Lv.4+ Active Spell: SKY TEMPEST (7s CD: calls down sky thunderbolts + guaranteed stun!)
    if (tower.type === 'mage' && tower.level >= 4 && stats.spellCooldown && tower.secondaryCooldown <= 0) {
      const tempestTargets = selectTowerTargets(
        state.enemies,
        tower.x,
        tower.y,
        stats.range,
        tower.targeting,
        true,
        stats.spellMaxTargets ?? 4,
        lanes,
      );
      if (tempestTargets.length > 0) {
        tower.secondaryCooldown = stats.spellCooldown;
        tower.fireAnim = 1.0;
        tower.aimAngle = Math.atan2(tempestTargets[0].y - tower.y, tempestTargets[0].x - tower.x);
        const strikes: Vec2[] = [];
        const baseStunDur = stats.spellStunDuration ?? 1.2;
        for (const e of tempestTargets) {
          const sx = e.x;
          const sy = e.y - (e.flying ? 26 : 8);
          strikes.push({ x: sx, y: sy });
          damageEnemy(state, e, stats.spellDamage ?? 11200, 'magic', true, undefined, stats.critChance ?? CRIT_CHANCE, 'mage');
          if (e.hp > 0) {
            const stunDur = e.isBoss ? baseStunDur * 0.55 : baseStunDur;
            e.stunTimer = Math.max(e.stunTimer, stunDur);
            state.events.push({ type: 'enemy_stunned', x: e.x, y: e.y, duration: stunDur });
          }
        }
        state.events.push({
          type: 'mage_tempest',
          fromX: tower.x,
          fromY: tower.y - 44,
          strikes,
        });
      }
    }

    // 4b-5. Artillery Lv.4+ Active Spell: MOLTEN BARRAGE (7.5s CD: fires 3 incendiary siege shells!)
    if (tower.type === 'artillery' && tower.level >= 4 && stats.spellCooldown && tower.secondaryCooldown <= 0) {
      const salvoCount = stats.spellMaxTargets ?? 3;
      const salvoTargets = selectTowerTargets(
        state.enemies,
        tower.x,
        tower.y,
        stats.range,
        tower.targeting,
        true,
        salvoCount,
        lanes,
      );
      if (salvoTargets.length > 0) {
        tower.secondaryCooldown = stats.spellCooldown;
        tower.fireAnim = 1.0;
        const primarySalvo = salvoTargets[0];
        tower.aimAngle = Math.atan2(primarySalvo.y - tower.y, primarySalvo.x - tower.x);
        const speed = (stats.projectileSpeed ?? 500) * 0.92;
        const muzzleY = tower.y - 30;
        const targetPts: Vec2[] = [];

        for (let idx = 0; idx < salvoCount; idx++) {
          const target = salvoTargets[idx % salvoTargets.length];
          const spreadOffset = idx < salvoTargets.length ? 0 : (idx === 1 ? -34 : 34);
          const aimX = target.x + spreadOffset;
          const aimY = target.y + (idx < salvoTargets.length ? 0 : (idx % 2 === 0 ? -16 : 16));
          targetPts.push({ x: aimX, y: aimY });
          const dist = Math.hypot(aimX - tower.x, aimY - muzzleY);
          const flightDuration = Math.max(0.22, dist / speed) + idx * 0.08;
          state.projectiles.push({
            id: state.nextEntityId++,
            kind: 'shell',
            variant: 'lv4',
            source: 'artillery',
            fromX: tower.x + (idx - 1) * 10,
            fromY: muzzleY,
            x: tower.x + (idx - 1) * 10,
            y: muzzleY,
            targetX: aimX,
            targetY: aimY,
            targetEnemyId: null,
            damage: stats.spellDamage ?? 10200,
            damageType: 'explosive',
            critChance: stats.critChance ?? CRIT_CHANCE,
            splashRadius: stats.spellRadius ?? 96,
            burnDps: Math.round((stats.burnDps ?? 2600) * 1.15),
            burnDuration: (stats.burnDuration ?? 3.6) + 0.4,
            speed,
            progress: 0,
            flightDuration,
            elapsed: 0,
            arcHeight: Math.min(72, 34 + dist * 0.14),
            angle: Math.atan2(aimY - muzzleY, aimX - tower.x),
          });
        }

        state.events.push({
          type: 'artillery_barrage',
          fromX: tower.x,
          fromY: muzzleY,
          targets: targetPts,
        });
      }
    }

    if (tower.cooldown > 0) continue;

    // 4c. Mage Tower — Chain Lightning (ignores armor, hops to 1/2/3/5 enemies, -10% dmg/hop, 10% stun!)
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
      const falloff = stats.chainFalloff ?? 0.1;
      const stunChance = stats.stunChance ?? 0.1;
      const baseStunDur = stats.stunDuration ?? 1.0;
      const hitIds = new Set<number>();
      const points: Vec2[] = [{ x: tower.x, y: tower.y - 44 }];
      let current: EnemyEntity | null = primary;

      for (let hop = 0; hop < maxHops && current; hop++) {
        hitIds.add(current.id);
        const targetPos = { x: current.x, y: current.y - (current.flying ? 28 : 10) };
        points.push(targetPos);

        const hopDamage = stats.damage * Math.pow(1 - falloff, hop);
        const curX = current.x;
        const curY = current.y;
        damageEnemy(state, current, hopDamage, 'magic', true, undefined, stats.critChance ?? CRIT_CHANCE, 'mage');

        // 10% chance to stun struck enemies!
        if (current.hp > 0 && stunChance > 0 && simulationRng() < stunChance) {
          const stunDur = current.isBoss ? baseStunDur * 0.6 : baseStunDur;
          current.stunTimer = Math.max(current.stunTimer, stunDur);
          state.events.push({ type: 'enemy_stunned', x: curX, y: curY, duration: stunDur });
        }

        // Find closest remaining enemy within chainRadius for next hop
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
      state.events.push({ type: 'projectile_fired', kind: 'magic', x: tower.x, y: tower.y - 44, isHeavy: tower.level >= 4 });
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

    const kind = tower.type === 'archer' ? 'arrow' : tower.type === 'hydra' ? 'fireball' : 'shell';
    const variant =
      tower.type === 'archer' && tower.specialization === 'multishot'
        ? 'volley'
        : tower.type === 'archer' && tower.specialization === 'rapid'
          ? 'rapid'
          : tower.type === 'hydra' && tower.specialization === 'fireblast'
            ? 'fireblast'
            : tower.level >= 4
              ? 'lv4'
              : 'normal';
    const speed = stats.projectileSpeed ?? 420;
    const muzzleY = tower.type === 'hydra' ? tower.y - 44 : tower.y - 24;

    targets.forEach((target, idx) => {
      const fanOffsetX = targets.length > 1 ? (idx - (targets.length - 1) / 2) * 8 : 0;
      const fromX = tower.x + fanOffsetX;
      const dist = Math.hypot(target.x - fromX, target.y - muzzleY);
      const flightDuration = Math.max(0.16, dist / speed);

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
        variant === 'lv4'
          ? Math.min(34, 14 + dist * 0.08) // Lv.4 Siege Cannon fires a fast, flatter heavy cannonball!
          : Math.min(95, 42 + dist * 0.22);

      state.projectiles.push({
        id: state.nextEntityId++,
        kind,
        variant,
        source: tower.type,
        fromX,
        fromY: muzzleY,
        x: fromX,
        y: muzzleY,
        targetX: aimX,
        targetY: kind === 'fireball' ? aimY - (target.flying ? 26 : 8) : aimY,
        targetEnemyId: kind === 'shell' ? null : target.id,
        damage: stats.damage,
        damageType: def.damageType,
        critChance: stats.critChance ?? CRIT_CHANCE,
        splashRadius: stats.splashRadius ?? 0,
        burnDps: stats.burnDps,
        burnDuration: stats.burnDuration,
        speed,
        progress: 0,
        flightDuration,
        elapsed: 0,
        arcHeight: kind === 'shell' ? shellArc : kind === 'arrow' ? Math.min(26, dist * 0.08) : 0,
        angle: Math.atan2(aimY - muzzleY, aimX - fromX),
      });
    });

    state.events.push({
      type: 'projectile_fired',
      kind,
      x: tower.x,
      y: muzzleY,
      isHeavy: variant === 'lv4' || variant === 'fireblast',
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
        state.projectiles.splice(i, 1);
        state.events.push({ type: 'explosion', x: p.targetX, y: p.targetY, radius: p.splashRadius, isMeteor: false });
        for (const enemy of state.enemies) {
          if (enemy.hp <= 0) continue;
          const d = Math.hypot(enemy.x - p.targetX, enemy.y - p.targetY);
          if (d <= p.splashRadius + enemy.radius) {
            const falloff = d <= p.splashRadius * 0.5 ? 1 : 0.7;
            // Lv.4 Colossus Mortar Flak Shells deal full blast damage to flying mobs; Lv.1-3 flak clips air for 60%
            const airMult = enemy.flying ? (p.variant === 'lv4' ? 1.0 : 0.6) : 1.0;
            damageEnemy(state, enemy, p.damage * falloff * airMult, p.damageType, true, undefined, p.critChance ?? CRIT_CHANCE, p.source ?? 'artillery');
          }
        }
        if (p.burnDps && p.burnDuration) {
          state.burnZones.push({
            id: state.nextEntityId++,
            source: p.source ?? 'artillery',
            x: p.targetX,
            y: p.targetY,
            radius: p.splashRadius * 0.68,
            dps: p.burnDps,
            tickTimer: 0.5,
            remaining: p.burnDuration,
            maxDuration: p.burnDuration,
          });
        }
      }
      continue;
    }

    const target = p.targetEnemyId !== null ? state.enemies.find((e) => e.id === p.targetEnemyId && e.hp > 0) : null;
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
            damageEnemy(state, enemy, p.damage * falloff, 'fire', true, undefined, p.critChance ?? CRIT_CHANCE, p.source ?? 'hydra');
          }
        }
        if (p.burnDps && p.burnDuration && (isLargeBlast || state.burnZones.length < 12)) {
          state.burnZones.push({
            id: state.nextEntityId++,
            source: p.source ?? 'hydra',
            x: impactX,
            y: impactY,
            radius: isLargeBlast ? splashR * 0.74 : Math.max(24, splashR * 0.65),
            dps: p.burnDps,
            tickTimer: 0.5,
            remaining: p.burnDuration,
            maxDuration: p.burnDuration,
          });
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
      }
    } else {
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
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
    s.attackCooldown = Math.max(0, s.attackCooldown - dt);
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

    let enemy = s.engagedEnemyId !== null ? state.enemies.find((e) => e.id === s.engagedEnemyId && e.hp > 0) : undefined;
    if (!enemy) {
      s.engagedEnemyId = null;
      let candidate: EnemyEntity | undefined;
      for (const e of state.enemies) {
        if (e.hp <= 0 || e.flying || e.engagedBySoldierId !== null || e.engagedByHero) continue;
        const dFromRally = Math.hypot(e.x - s.rallyX, e.y - s.rallyY);
        if (dFromRally <= SOLDIER_INTERCEPT_RADIUS) {
          if (!candidate || e.pathDistance > candidate.pathDistance) {
            candidate = e;
          }
        }
      }
      if (!candidate) {
        for (const e of state.enemies) {
          if (e.hp <= 0 || e.flying) continue;
          const dFromRally = Math.hypot(e.x - s.rallyX, e.y - s.rallyY);
          if (dFromRally <= SOLDIER_INTERCEPT_RADIUS * 0.85 && e.isBoss) {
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
          const boostedDmg = s.damage * heroMult * furyMult;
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
    } else if (e.slowTimer > 0) {
      // Slow kicks in AFTER the 1.5s Ice Nova freeze finishes!
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.slowTimer <= 0) e.slowFactor = 0;
    }
    if (e.stunTimer > 0) {
      e.stunTimer = Math.max(0, e.stunTimer - dt);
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
          const amount = Math.round(def.healAmount * mapDef.enemyHpMult * diff.hpMult);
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

    // Flying units (Bats, Gargoyles) & Casters (Shamans, Necromancers) attack nearby infantry!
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
      if (bestSoldier) {
        e.rangedAttackCooldown = def.rangedCooldown;
        e.attackAnim = 0.24;
        damageSoldier(state, bestSoldier, def.rangedDamage);
        const boltCol =
          e.type === 'necromancer'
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
    const blocker =
      !e.flying && e.engagedBySoldierId !== null
        ? state.soldiers.find((s) => s.id === e.engagedBySoldierId && s.hp > 0)
        : undefined;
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
      state.lives = Math.max(0, state.lives - e.livesCost);
      const endPt = lane.waypoints[lane.waypoints.length - 1];
      state.events.push({
        type: 'enemy_leaked',
        x: endPt.x,
        y: endPt.y,
        enemyType: e.type,
        livesLost: e.livesCost,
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

  // 8. Check wave clear & Victory
  if (state.waveInProgress && !state.spawningActive && state.enemies.length === 0) {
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
    }
  }
}

function stepHero(state: GameState, dt: number): void {
  const h = state.hero;
  const mapDef = getMapDef(state.mapId);
  const roster = HERO_ROSTER[h.heroId];
  const heroSpeed = roster.moveSpeed;
  const lanes = getMapLanes(state.mapId);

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
      h.engagedEnemyId = null;
      h.savageBlowRemaining = 0;
      h.savageBlowTargetId = null;
      state.events.push({ type: 'hero_respawned', x: h.x, y: h.y });
    }
    return;
  }

  h.hurtFlash = Math.max(0, h.hurtFlash - dt);
  h.attackAnim = Math.max(0, h.attackAnim - dt);
  h.cleaveAnim = Math.max(0, h.cleaveAnim - dt);
  h.sweepAnim = Math.max(0, h.sweepAnim - dt);
  h.attackCooldown = Math.max(0, h.attackCooldown - dt);
  h.cleaveCooldown = Math.max(0, h.cleaveCooldown - dt);
  h.airAttackCooldown = Math.max(0, h.airAttackCooldown - dt);

  // Ranged Hero branch: Lyra (Sylvan Ranger) & Aldric (Arcane Archmage)
  if (h.heroId !== 'gerald') {
    const distToRally = Math.hypot(h.rallyX - h.x, h.rallyY - h.y);
    if (distToRally > 4) {
      const dx = h.rallyX - h.x;
      const dy = h.rallyY - h.y;
      const move = Math.min(distToRally, heroSpeed * dt);
      h.x += (dx / distToRally) * move;
      h.y += (dy / distToRally) * move;
      h.facing = dx >= 0 ? 1 : -1;
      h.walkPhase += dt * 11;
    }

    // Passive regen for ranged heroes when undamaged
    h.regenDelay = Math.max(0, h.regenDelay - dt);
    if (h.regenDelay <= 0 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.14 * dt);
    }

    // 1. Ranged Hero Active Ability (7.0s Rain of Arrows / 7.5s Arcane Nova)
    if (h.cleaveCooldown <= 0) {
      const primary = selectTowerTarget(state.enemies, h.x, h.y, h.attackRange, 'first', true, lanes);
      if (primary) {
        h.cleaveCooldown = h.cleaveMaxCooldown;
        h.cleaveAnim = 0.4;
        h.attackCooldown = Math.max(h.attackCooldown, 0.35);
        h.facing = primary.x >= h.x ? 1 : -1;
        const cx = primary.x;
        const cy = primary.y;
        const radius = h.cleaveRadius;
        let hits = 0;

        if (h.heroId === 'lyra') {
          state.events.push({ type: 'hero_arrow_rain', x: cx, y: cy, radius });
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
        } else {
          // Aldric Arcane Nova: armor-ignoring AoE magic blast + 1.3s stun!
          state.events.push({ type: 'hero_arcane_nova', x: cx, y: cy, radius });
          for (const other of state.enemies) {
            if (other.hp <= 0) continue;
            if (Math.hypot(other.x - cx, other.y - cy) <= radius + other.radius) {
              const wasAlive = other.hp > 0;
              damageEnemy(state, other, h.cleaveDamage, 'magic', true, undefined, h.critChance, 'hero');
              if (other.hp > 0) {
                const stunDur = other.isBoss ? 0.65 : 1.3;
                other.stunTimer = Math.max(other.stunTimer, stunDur);
                state.events.push({ type: 'enemy_stunned', x: other.x, y: other.y, duration: stunDur });
              }
              hits += 1;
              if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 2);
            }
          }
        }
        awardHeroXp(state, 5 + hits * 3);
      }
    }

    // 2. Ranged Hero Basic Attack (Lyra Arrows / Aldric Arcane Bolts)
    if (h.attackCooldown <= 0) {
      if (h.heroId === 'lyra') {
        const isTwin = h.weaponSpec === 'twin_bow';
        const isGreat = h.weaponSpec === 'greatbow';
        const targets = selectTowerTargets(state.enemies, h.x, h.y, h.attackRange, 'first', true, isTwin ? 2 : 1, lanes);
        if (targets.length > 0) {
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.2;
          h.facing = targets[0].x >= h.x ? 1 : -1;
          const speed = isGreat ? 760 : 680;
          const dmgMult = isTwin ? 0.72 : isGreat ? 1.45 : 1.0;
          const critBonus = isGreat ? 0.12 : 0;
          const pierce = isGreat ? 0.5 : 0;

          for (const target of targets) {
            const aimY = target.y - (target.flying ? 26 : 6);
            const dist = Math.hypot(target.x - h.x, aimY - (h.y - 24));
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
              critChance: Math.min(0.6, h.critChance + critBonus),
              splashRadius: 0,
              speed,
              progress: 0,
              flightDuration: Math.max(0.12, dist / speed),
              elapsed: 0,
              arcHeight: Math.min(20, dist * 0.06),
              angle: Math.atan2(aimY - (h.y - 24), target.x - h.x),
            });
          }
          awardHeroXp(state, 4);
          state.events.push({ type: 'projectile_fired', kind: 'arrow', x: h.x, y: h.y - 24 });
        }
      } else {
        // Aldric Arcane Archmage
        const primary = selectTowerTarget(state.enemies, h.x, h.y, h.attackRange, 'first', true, lanes);
        if (primary) {
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.24;
          h.facing = primary.x >= h.x ? 1 : -1;

          if (h.weaponSpec === 'frostfire') {
            const aimY = primary.y - (primary.flying ? 26 : 8);
            const speed = 520;
            const dist = Math.hypot(primary.x - h.x, aimY - (h.y - 28));
            state.projectiles.push({
              id: state.nextEntityId++,
              kind: 'magic',
              variant: 'lv4',
              source: 'hero',
              fromX: h.x,
              fromY: h.y - 28,
              x: h.x,
              y: h.y - 28,
              targetX: primary.x,
              targetY: aimY,
              targetEnemyId: primary.id,
              damage: Math.round(h.damage * 1.25),
              damageType: 'magic',
              critChance: h.critChance,
              splashRadius: 72,
              slowFactor: 0.45,
              slowDuration: 2.6,
              speed,
              progress: 0,
              flightDuration: Math.max(0.14, dist / speed),
              elapsed: 0,
              arcHeight: 0,
              angle: Math.atan2(aimY - (h.y - 28), primary.x - h.x),
            });
            awardHeroXp(state, 4);
            state.events.push({ type: 'projectile_fired', kind: 'magic', x: h.x, y: h.y - 28, isHeavy: false });
          } else {
            // Base 2-target Arcane Chain (Storm Staff upgrades to 3-target + 14% stun!)
            const maxHops = h.weaponSpec === 'storm_staff' ? 3 : 2;
            const stunChance = h.weaponSpec === 'storm_staff' ? 0.14 : 0.06;
            const hitIds = new Set<number>();
            const points: Vec2[] = [{ x: h.x, y: h.y - 32 }];
            let current: EnemyEntity | null = primary;
            let kills = 0;

            for (let hop = 0; hop < maxHops && current; hop++) {
              hitIds.add(current.id);
              points.push({ x: current.x, y: current.y - (current.flying ? 26 : 8) });
              const wasAlive = current.hp > 0;
              const hopDmg = h.damage * Math.pow(0.88, hop);
              const curX = current.x;
              const curY = current.y;
              damageEnemy(state, current, hopDmg, 'magic', true, undefined, h.critChance, 'hero');
              if (wasAlive && current.hp <= 0) {
                kills += 1;
                awardHeroXp(state, current.bounty * 2 + 4);
              } else if (current.hp > 0 && simulationRng() < stunChance) {
                const stunDur = current.isBoss ? 0.5 : 0.9;
                current.stunTimer = Math.max(current.stunTimer, stunDur);
                state.events.push({ type: 'enemy_stunned', x: curX, y: curY, duration: stunDur });
              }

              let nextTarget: EnemyEntity | null = null;
              let bestDistSq = 135 * 135;
              for (const cand of state.enemies) {
                if (cand.hp <= 0 || hitIds.has(cand.id)) continue;
                const dSq = (cand.x - curX) ** 2 + (cand.y - curY) ** 2;
                if (dSq <= bestDistSq) {
                  bestDistSq = dSq;
                  nextTarget = cand;
                }
              }
              current = nextTarget;
            }
            if (kills === 0) awardHeroXp(state, 4);
            state.events.push({ type: 'chain_lightning', points, level: h.weaponSpec === 'storm_staff' ? 4 : 2 });
            state.events.push({ type: 'projectile_fired', kind: 'magic', x: h.x, y: h.y - 32, isHeavy: false });
          }
        }
      }
    }
    return;
  }

  // Process ongoing Dual-Sword Savage Blow multi-hit flurry!
  if (h.savageBlowRemaining > 0) {
    h.savageBlowTimer -= dt;
    while (h.savageBlowRemaining > 0 && h.savageBlowTimer <= 0) {
      let target =
        h.savageBlowTargetId !== null
          ? state.enemies.find((e) => e.id === h.savageBlowTargetId && e.hp > 0)
          : undefined;
      if (!target) {
        // Carry remaining flurry hits onto the closest adjacent enemy within melee reach!
        target = state.enemies.find(
          (e) => e.hp > 0 && !e.flying && Math.hypot(e.x - h.x, e.y - h.y) <= e.radius + MELEE_ENGAGE_DISTANCE + 24,
        );
        h.savageBlowTargetId = target ? target.id : null;
      }
      if (!target) {
        h.savageBlowRemaining = 0;
        break;
      }
      h.attackAnim = 0.14;
      h.facing = target.x >= h.x ? 1 : -1;
      const hitIdx = h.savageBlowHitIndex;
      const wasAlive = target.hp > 0;
      damageEnemy(state, target, h.damage * SAVAGE_BLOW_DAMAGE_MULT, 'physical', true, hitIdx, h.critChance, 'hero');
      state.events.push({ type: 'hero_savage_slash', x: target.x, y: target.y - 6, hitIndex: hitIdx });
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
    const move = Math.min(distToRally, HERO_MOVE_SPEED * dt);
    const dx = h.rallyX - h.x;
    const dy = h.rallyY - h.y;
    h.x += (dx / distToRally) * move;
    h.y += (dy / distToRally) * move;
    h.facing = dx >= 0 ? 1 : -1;
    h.walkPhase += dt * 11;
    h.regenDelay = Math.max(0, h.regenDelay - dt);
    if (h.regenDelay <= 0 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.16 * dt);
    }
    return;
  }

  // Hero engages GROUND enemies only (cannot block flying Bat Riders!)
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
      const move = Math.min(dist, HERO_MOVE_SPEED * dt);
      h.x += (dx / dist) * move;
      h.y += (dy / dist) * move;
      h.walkPhase += dt * 10;
    }

    if (Math.hypot(enemy.x - h.x, enemy.y - h.y) <= enemy.radius + MELEE_ENGAGE_DISTANCE + 4) {
      if (h.cleaveCooldown <= 0) {
        h.cleaveCooldown = h.cleaveMaxCooldown;
        h.cleaveAnim = 0.35;
        h.attackCooldown = 1 / h.attackRate;
        state.events.push({ type: 'hero_cleave', x: h.x, y: h.y, radius: h.cleaveRadius });
        let hits = 0;
        for (const other of state.enemies) {
          if (other.hp <= 0) continue; // Radiant Cleave shockwave also clips flying enemies!
          if (Math.hypot(other.x - h.x, other.y - h.y) <= h.cleaveRadius + other.radius) {
            const wasAlive = other.hp > 0;
            damageEnemy(state, other, h.cleaveDamage, 'magic', true, undefined, h.critChance, 'hero');
            hits += 1;
            if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 2);
          }
        }
        // Radiant Cleave restores 15% max HP on hit so Sir Gerald endures late-game elites!
        if (hits > 0 && h.hp < h.maxHp) {
          h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * HERO_CLEAVE_HEAL_FRACTION));
        }
        awardHeroXp(state, 6 + hits * 4);
      } else if (h.attackCooldown <= 0 && h.savageBlowRemaining === 0) {
        if (h.weaponSpec === 'dual_swords') {
          // MapleStory Bandit Savage Blow: rapid 5-hit flurry with vertically stacked damage!
          h.attackCooldown = 0.88;
          h.attackAnim = 0.16;
          h.savageBlowTargetId = enemy.id;
          h.savageBlowRemaining = SAVAGE_BLOW_HITS;
          h.savageBlowHitIndex = 0;
          h.savageBlowTimer = 0;
        } else if (h.weaponSpec === 'polearm') {
          // Polearm Halberd Sweep: hits up to 4 enemies (including overhead flying foes!) with 35% armor pierce!
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.24;
          h.sweepAnim = 0.28;
          state.events.push({
            type: 'hero_polearm_sweep',
            x: h.x,
            y: h.y,
            facing: h.facing,
            radius: POLEARM_SWEEP_RADIUS,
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
          if (kills === 0) awardHeroXp(state, 4 + sweepTargets.length * 2);
          state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5, isHero: true });
        } else {
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.22;
          const wasAlive = enemy.hp > 0;
          damageEnemy(state, enemy, h.damage, 'physical', true, undefined, h.critChance, 'hero');
          awardHeroXp(state, wasAlive && enemy.hp <= 0 ? enemy.bounty * 2 + 6 : 4);
          state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5, isHero: true });
        }
      }
    }
  } else {
    if (distToRally > 2) {
      const dx = h.rallyX - h.x;
      const dy = h.rallyY - h.y;
      const move = Math.min(distToRally, HERO_MOVE_SPEED * dt);
      h.x += (dx / distToRally) * move;
      h.y += (dy / distToRally) * move;
      h.facing = dx >= 0 ? 1 : -1;
      h.walkPhase += dt * 10;
    } else if (h.airAttackCooldown <= 0) {
      // Unengaged Sir Gerald hurls Holy Javelins (or swift dual-blades) at nearby flying enemies!
      const flyer = state.enemies
        .filter((e) => e.hp > 0 && e.flying && Math.hypot(e.x - h.x, e.y - h.y) <= HERO_AIR_RANGE)
        .sort((a, b) => b.pathDistance - a.pathDistance)[0];
      if (flyer) {
        const isDual = h.weaponSpec === 'dual_swords';
        h.airAttackCooldown = isDual ? 0.55 : 0.95;
        h.attackAnim = 0.18;
        h.facing = flyer.x >= h.x ? 1 : -1;
        const speed = isDual ? 660 : 580;
        const d = Math.hypot(flyer.x - h.x, flyer.y - 26 - (h.y - 22));
        state.projectiles.push({
          id: state.nextEntityId++,
          kind: 'javelin',
          variant: isDual ? 'rapid' : 'lv4',
          source: 'hero',
          fromX: h.x,
          fromY: h.y - 22,
          x: h.x,
          y: h.y - 22,
          targetX: flyer.x,
          targetY: flyer.y - 26,
          targetEnemyId: flyer.id,
          damage: isDual ? Math.round(h.damage * 0.85) : Math.round(h.damage * 1.15),
          damageType: 'physical',
          critChance: h.critChance,
          splashRadius: 0,
          speed,
          progress: 0,
          flightDuration: Math.max(0.12, d / speed),
          elapsed: 0,
          arcHeight: 0,
          angle: Math.atan2(flyer.y - 26 - (h.y - 22), flyer.x - h.x),
        });
        awardHeroXp(state, 5);
        state.events.push({ type: 'projectile_fired', kind: 'javelin', x: h.x, y: h.y - 22 });
      }
    }
    h.regenDelay = Math.max(0, h.regenDelay - dt);
    if (h.regenDelay <= 0 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.16 * dt);
    }
  }
}
