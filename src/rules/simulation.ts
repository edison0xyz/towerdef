import {
  ARCHER_SPECIALIZATIONS,
  CRIT_CHANCE,
  CRIT_DAMAGE_MULT,
  DIFFICULTIES,
  ENEMY_DEFS,
  GAME_HEIGHT,
  GAME_WIDTH,
  getMapWaves,
  getWaveHpMultiplier,
  HERO_AIR_RANGE,
  HERO_AURA_DAMAGE_MULT,
  HERO_AURA_RADIUS,
  HERO_CLEAVE_COOLDOWN,
  HERO_CLEAVE_RADIUS,
  HERO_INTERCEPT_RADIUS,
  HERO_LEVEL_STATS,
  HERO_MOVE_SPEED,
  HERO_RESPAWN_SECONDS,
  METEOR_COOLDOWN,
  METEOR_DAMAGE,
  METEOR_FALL_DURATION,
  METEOR_RADIUS,
  NEXT_WAVE_COUNTDOWN_SECONDS,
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
} from './config.ts';
import { getMapDef, getMapLanes } from './maps.ts';
import { closestPointOnAnyLane, samplePath } from './path.ts';
import type {
  ArcherSpecialization,
  DamageType,
  DifficultyId,
  EnemyEntity,
  EnemyType,
  GameState,
  HeroEntity,
  HeroWeaponSpec,
  MapId,
  SoldierEntity,
  TargetingMode,
  TowerEntity,
  TowerType,
  Vec2,
} from './types.ts';

const SOLDIER_MOVE_SPEED = 115;
const SOLDIER_INTERCEPT_RADIUS = 58;
const MELEE_ENGAGE_DISTANCE = 20;
const SOLDIER_REGEN_DELAY = 3.5;
const SOLDIER_REGEN_RATE = 0.14;

const TARGETING_CYCLE: TargetingMode[] = ['first', 'strongest', 'closest'];

let simulationRng: () => number = () => Math.random();

export function setSimulationRng(rng: () => number): void {
  simulationRng = rng;
}

export function rollCriticalDamage(
  baseDamage: number,
  rng: () => number = simulationRng,
): { damage: number; isCrit: boolean } {
  if (rng() < CRIT_CHANCE) {
    return { damage: Math.max(1, Math.round(baseDamage * CRIT_DAMAGE_MULT)), isCrit: true };
  }
  return { damage: Math.max(1, Math.round(baseDamage)), isCrit: false };
}

function createInitialHero(id: number, spawn: Vec2): HeroEntity {
  const lv1 = HERO_LEVEL_STATS[0];
  return {
    id,
    name: 'Sir Gerald',
    x: spawn.x,
    y: spawn.y,
    rallyX: spawn.x,
    rallyY: spawn.y,
    hp: lv1.maxHp,
    maxHp: lv1.maxHp,
    damage: lv1.damage,
    armor: lv1.armor,
    attackRate: 1.25,
    attackCooldown: 0,
    cleaveCooldown: 1.5,
    cleaveMaxCooldown: HERO_CLEAVE_COOLDOWN,
    cleaveDamage: lv1.cleaveDamage,
    cleaveRadius: HERO_CLEAVE_RADIUS,
    auraRadius: HERO_AURA_RADIUS,
    level: 1,
    maxLevel: HERO_LEVEL_STATS.length,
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
  h.weaponSpec = weapon;
  state.events.push({ type: 'hero_weapon_chosen', weapon, x: h.x, y: h.y });
  return true;
}

export function createGameState(mapId: MapId = 'highlands', difficulty: DifficultyId = 'normal'): GameState {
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
    hero: createInitialHero(1, mapDef.heroSpawn),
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

export function getTowerStats(tower: TowerEntity) {
  if (tower.type === 'archer' && tower.level === 4 && tower.specialization) {
    return ARCHER_SPECIALIZATIONS[tower.specialization].stats;
  }
  const levels = TOWER_DEFS[tower.type].levels;
  return levels[Math.min(levels.length - 1, tower.level - 1)];
}

export function canSpecializeTower(tower: TowerEntity): boolean {
  return tower.type === 'archer' && tower.level === 3;
}

export function getUpgradeCost(tower: TowerEntity): number | null {
  const levels = TOWER_DEFS[tower.type].levels;
  if (tower.level < levels.length) {
    return levels[tower.level].cost;
  }
  return null;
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
  const effectiveArmor = damageType === 'explosive' ? armor * 0.55 : armor;
  const reduced = Math.max(1, Math.round(rawDamage * (1 - effectiveArmor)));
  return { damage: reduced, resisted: effectiveArmor >= 0.35 };
}

function getSoldierFormationOffset(slotIndex: number, count: number): Vec2 {
  if (count <= 1) return { x: 0, y: 0 };
  return slotIndex === 0 ? { x: -13, y: -7 } : { x: 13, y: 7 };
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
  tower.level = (tower.level + 1) as 1 | 2 | 3 | 4;
  tower.totalInvested += cost;
  const nextStats = getTowerStats(tower);
  tower.maxCooldown = nextStats.fireRate > 0 ? 1 / nextStats.fireRate : 1;
  tower.cooldown = Math.min(tower.cooldown, tower.maxCooldown);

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
      hp: 120,
      maxHp: 120,
      damage: 12,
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

  const enemy: EnemyEntity = {
    id: state.nextEntityId++,
    type,
    laneIndex: safeLane,
    x: start.x,
    y: start.y,
    pathDistance: 0,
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
    bounty: def.bounty,
    livesCost: def.livesCost,
    radius: def.radius,
    engagedBySoldierId: null,
    engagedByHero: false,
    slowTimer: 0,
    slowFactor: 0,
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

function awardHeroXp(state: GameState, amount: number): void {
  const h = state.hero;
  if (!h.alive || h.level >= h.maxLevel) return;
  h.xp += amount;
  while (h.level < h.maxLevel && h.xp >= h.xpToNext) {
    h.xp -= h.xpToNext;
    h.level += 1;
    const stats = HERO_LEVEL_STATS[h.level - 1];
    h.maxHp = stats.maxHp;
    h.hp = stats.maxHp;
    h.damage = stats.damage;
    h.armor = stats.armor;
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
): void {
  if (enemy.hp <= 0) return;
  const { damage: postArmor, resisted } = computeDamageAfterArmor(rawDamage, damageType, enemy.armor, enemy.magicResist);
  const { damage, isCrit } = allowCrit ? rollCriticalDamage(postArmor) : { damage: postArmor, isCrit: false };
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

function damageSoldier(state: GameState, soldier: SoldierEntity, rawDamage: number): void {
  if (soldier.hp <= 0) return;
  const reduced = Math.max(1, Math.round(rawDamage * (1 - soldier.armor)));
  soldier.hp -= reduced;
  soldier.hurtFlash = 0.14;
  soldier.regenDelay = SOLDIER_REGEN_DELAY;

  if (soldier.hp <= 0) {
    releaseSoldierEngagement(state, soldier);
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
          damageEnemy(state, enemy, m.damage * falloff, 'magic');
        }
      }
    }
  }

  // 3b. Burning Crater Zones (from Lv4 Artillery Colossus Mortar)
  for (let i = state.burnZones.length - 1; i >= 0; i--) {
    const bz = state.burnZones[i];
    bz.remaining -= dt;
    bz.tickTimer -= dt;
    if (bz.tickTimer <= 0) {
      bz.tickTimer += 0.5;
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0 || enemy.flying) continue;
        if (Math.hypot(enemy.x - bz.x, enemy.y - bz.y) <= bz.radius + enemy.radius) {
          damageEnemy(state, enemy, bz.dps * 0.5, 'explosive');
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

    if (tower.type === 'ice') {
      // 4a. Frost Nova AoE pulse
      if (tower.cooldown <= 0) {
        const inRange = state.enemies.filter(
          (e) => e.hp > 0 && Math.hypot(e.x - tower.x, e.y - tower.y) <= stats.range + e.radius,
        );
        if (inRange.length > 0) {
          tower.maxCooldown = 1 / stats.fireRate;
          tower.cooldown = tower.maxCooldown;
          tower.fireAnim = 1.0;

          const baseSlow = stats.slowFactor ?? 0.38;
          const slowDuration = stats.slowDuration ?? 2.5;
          state.events.push({ type: 'frost_nova', x: tower.x, y: tower.y, radius: stats.range, level: tower.level });

          for (const e of inRange) {
            const appliedSlow = baseSlow * (1 - e.slowResist);
            e.slowFactor = Math.max(e.slowFactor, appliedSlow);
            e.slowTimer = Math.max(e.slowTimer, slowDuration * (1 - e.slowResist * 0.35));
            damageEnemy(state, e, stats.damage, 'frost');
          }
        }
      }

      // 4b. Icicle Spear ranged projectile (also hits flying & lightly chills!)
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
              variant: tower.level === 4 ? 'lv4' : 'normal',
              fromX,
              fromY: muzzleY,
              x: fromX,
              y: muzzleY,
              targetX: target.x,
              targetY: target.y - (target.flying ? 26 : 6),
              targetEnemyId: target.id,
              damage: stats.icicleDamage!,
              damageType: 'frost',
              splashRadius: 0,
              slowFactor: (stats.slowFactor ?? 0.38) * 0.7,
              slowDuration: (stats.slowDuration ?? 2.5) * 0.65,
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

    if (tower.cooldown > 0) continue;

    // 4c. Mage Tower — Chain Lightning (ignores armor, hops to 1/2/3/5 enemies, -10% dmg per hop!)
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
        damageEnemy(state, current, hopDamage, 'magic');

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
      state.events.push({ type: 'projectile_fired', kind: 'magic', x: tower.x, y: tower.y - 44 });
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

    const kind = tower.type === 'archer' ? 'arrow' : 'shell';
    const variant =
      tower.type === 'archer' && tower.specialization === 'multishot'
        ? 'volley'
        : tower.type === 'archer' && tower.specialization === 'rapid'
          ? 'rapid'
          : tower.level === 4
            ? 'lv4'
            : 'normal';
    const speed = stats.projectileSpeed ?? 420;
    const muzzleY = tower.y - 24;

    targets.forEach((target, idx) => {
      const fanOffsetX = targets.length > 1 ? (idx - (targets.length - 1) / 2) * 8 : 0;
      const fromX = tower.x + fanOffsetX;
      const dist = Math.hypot(target.x - fromX, target.y - muzzleY);
      const flightDuration = Math.max(0.16, dist / speed);

      let aimX = target.x;
      let aimY = target.y;
      if (kind === 'shell' && target.engagedBySoldierId === null && !target.engagedByHero) {
        const effSpeed = target.speed * (1 - target.slowFactor);
        const lane = lanes[target.laneIndex];
        const leadDist = Math.min(lane.totalLength, target.pathDistance + effSpeed * flightDuration * 0.65);
        const leadPt = samplePath(lane, leadDist);
        aimX = leadPt.x;
        aimY = leadPt.y;
      }

      state.projectiles.push({
        id: state.nextEntityId++,
        kind,
        variant,
        fromX,
        fromY: muzzleY,
        x: fromX,
        y: muzzleY,
        targetX: aimX,
        targetY: aimY,
        targetEnemyId: kind === 'shell' ? null : target.id,
        damage: stats.damage,
        damageType: def.damageType,
        splashRadius: stats.splashRadius ?? 0,
        burnDps: stats.burnDps,
        burnDuration: stats.burnDuration,
        speed,
        progress: 0,
        flightDuration,
        elapsed: 0,
        arcHeight: kind === 'shell' ? Math.min(95, 42 + dist * 0.22) : kind === 'arrow' ? Math.min(26, dist * 0.08) : 0,
        angle: Math.atan2(aimY - muzzleY, aimX - fromX),
      });
    });

    state.events.push({ type: 'projectile_fired', kind, x: tower.x, y: muzzleY });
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
            damageEnemy(state, enemy, p.damage * falloff * airMult, p.damageType);
          }
        }
        if (p.burnDps && p.burnDuration) {
          state.burnZones.push({
            id: state.nextEntityId++,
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
      if (target && target.hp > 0) {
        if (p.kind === 'icicle' && p.slowFactor && p.slowDuration) {
          const appliedSlow = p.slowFactor * (1 - target.slowResist);
          target.slowFactor = Math.max(target.slowFactor, appliedSlow);
          target.slowTimer = Math.max(target.slowTimer, p.slowDuration * (1 - target.slowResist * 0.35));
        }
        damageEnemy(state, target, p.damage, p.damageType);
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
          s.attackCooldown = 1 / s.attackRate;
          s.attackAnim = 0.18;
          const boostedDmg = isSoldierInspiredByHero(state, s) ? s.damage * HERO_AURA_DAMAGE_MULT : s.damage;
          damageEnemy(state, enemy, boostedDmg, 'physical');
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
      } else if (s.attackCooldown <= 0) {
        // Unengaged Reinforcement soldiers hurl spears at nearby flying enemies!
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
    if (e.slowTimer > 0) {
      e.slowTimer = Math.max(0, e.slowTimer - dt);
      if (e.slowTimer <= 0) e.slowFactor = 0;
    }

    const def = ENEMY_DEFS[e.type];
    if (def.regenPerSec && e.hp < e.maxHp) {
      e.hp = Math.min(e.maxHp, e.hp + def.regenPerSec * mapDef.enemyHpMult * dt);
    }

    // Orc Shaman periodic AoE healing pulse!
    if (def.healAmount && def.healRadius && def.healCooldown) {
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

    // Flying enemies never get blocked by ground units!
    const blocker =
      !e.flying && e.engagedBySoldierId !== null
        ? state.soldiers.find((s) => s.id === e.engagedBySoldierId && s.hp > 0)
        : undefined;
    const heroBlocking = !e.flying && e.engagedByHero && state.hero.alive && state.hero.engagedEnemyId === e.id;

    if (heroBlocking || blocker) {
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
    e.x = pos.x;
    e.y = pos.y;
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
      damageEnemy(state, target, h.damage * SAVAGE_BLOW_DAMAGE_MULT, 'physical', true, hitIdx);
      state.events.push({ type: 'hero_savage_slash', x: target.x, y: target.y - 6, hitIndex: hitIdx });
      if (wasAlive && target.hp <= 0) {
        awardHeroXp(state, target.bounty * 3 + 8);
      } else if (hitIdx === 0) {
        awardHeroXp(state, 9);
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
            damageEnemy(state, other, h.cleaveDamage, 'magic');
            hits += 1;
            if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 3);
          }
        }
        awardHeroXp(state, 12 + hits * 8);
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
          // Polearm Halberd Sweep: hits up to 3 enemies (including overhead flying foes!)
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
            damageEnemy(state, t, h.damage * POLEARM_DAMAGE_MULT, 'physical');
            if (wasAlive && t.hp <= 0) {
              kills += 1;
              awardHeroXp(state, t.bounty * 3 + 8);
            }
          }
          if (kills === 0) awardHeroXp(state, 8 + sweepTargets.length * 3);
          state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5 });
        } else {
          h.attackCooldown = 1 / h.attackRate;
          h.attackAnim = 0.22;
          const wasAlive = enemy.hp > 0;
          damageEnemy(state, enemy, h.damage, 'physical');
          awardHeroXp(state, wasAlive && enemy.hp <= 0 ? enemy.bounty * 3 + 10 : 8);
          state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5 });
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
          fromX: h.x,
          fromY: h.y - 22,
          x: h.x,
          y: h.y - 22,
          targetX: flyer.x,
          targetY: flyer.y - 26,
          targetEnemyId: flyer.id,
          damage: isDual ? Math.round(h.damage * 0.85) : Math.round(h.damage * 1.15),
          damageType: 'physical',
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
