import {
  BUILD_PLOTS,
  ENEMY_DEFS,
  GAME_HEIGHT,
  GAME_WIDTH,
  HERO_AURA_DAMAGE_MULT,
  HERO_AURA_RADIUS,
  HERO_CLEAVE_COOLDOWN,
  HERO_CLEAVE_RADIUS,
  HERO_INTERCEPT_RADIUS,
  HERO_LEVEL_STATS,
  HERO_MOVE_SPEED,
  HERO_RESPAWN_SECONDS,
  HERO_SPAWN_POS,
  METEOR_COOLDOWN,
  METEOR_DAMAGE,
  METEOR_FALL_DURATION,
  METEOR_RADIUS,
  NEXT_WAVE_COUNTDOWN_SECONDS,
  PATH_WAYPOINTS,
  REINFORCEMENTS_COOLDOWN,
  REINFORCEMENTS_DURATION,
  SELL_REFUND_RATE,
  STARTING_GOLD,
  STARTING_LIVES,
  TOWER_DEFS,
  WAVES,
} from './config.ts';
import { buildRoadPath, clampRoadPointWithinRadius, closestPointOnPath, samplePath } from './path.ts';
import type {
  DamageType,
  EnemyEntity,
  EnemyType,
  GameState,
  HeroEntity,
  SoldierEntity,
  TowerEntity,
  TowerType,
  Vec2,
} from './types.ts';

export const ROAD_PATH = buildRoadPath(PATH_WAYPOINTS);

const SOLDIER_MOVE_SPEED = 115;
const SOLDIER_INTERCEPT_RADIUS = 58;
const MELEE_ENGAGE_DISTANCE = 20;
const SOLDIER_REGEN_DELAY = 3.5;
const SOLDIER_REGEN_RATE = 0.14; // 14% max HP per sec out of combat

function createInitialHero(id: number): HeroEntity {
  const lv1 = HERO_LEVEL_STATS[0];
  return {
    id,
    name: 'Sir Gerald',
    x: HERO_SPAWN_POS.x,
    y: HERO_SPAWN_POS.y,
    rallyX: HERO_SPAWN_POS.x,
    rallyY: HERO_SPAWN_POS.y,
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
    walkPhase: 0,
    regenDelay: 0,
  };
}

export function createGameState(): GameState {
  return {
    status: 'playing',
    paused: false,
    speedMultiplier: 1,
    gold: STARTING_GOLD,
    lives: STARTING_LIVES,
    maxLives: STARTING_LIVES,
    score: 0,
    enemiesKilled: 0,
    currentWave: 0,
    totalWaves: WAVES.length,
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
    hero: createInitialHero(1),
    enemies: [],
    projectiles: [],
    pendingMeteors: [],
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
  return TOWER_DEFS[tower.type].levels[tower.level - 1];
}

export function getUpgradeCost(tower: TowerEntity): number | null {
  if (tower.level === 1) return TOWER_DEFS[tower.type].levels[1].cost;
  if (tower.level === 2) return TOWER_DEFS[tower.type].levels[2].cost;
  return null;
}

export function getSellRefund(tower: TowerEntity): number {
  return Math.floor(tower.totalInvested * SELL_REFUND_RATE);
}

export function computeDamageAfterArmor(rawDamage: number, damageType: DamageType, armor: number): {
  damage: number;
  resisted: boolean;
} {
  if (damageType === 'magic') {
    return { damage: Math.max(1, Math.round(rawDamage)), resisted: false };
  }
  const effectiveArmor = damageType === 'explosive' ? armor * 0.55 : armor;
  const reduced = Math.max(1, Math.round(rawDamage * (1 - effectiveArmor)));
  return { damage: reduced, resisted: effectiveArmor >= 0.35 };
}

function getSoldierFormationOffset(slotIndex: number, count: number): Vec2 {
  if (count <= 1) return { x: 0, y: 0 };
  if (count === 2) {
    return slotIndex === 0 ? { x: -13, y: -7 } : { x: 13, y: 7 };
  }
  const angles = [-Math.PI / 2, (5 * Math.PI) / 6, Math.PI / 6];
  const a = angles[slotIndex % 3];
  return { x: Math.cos(a) * 16, y: Math.sin(a) * 13 };
}

function spawnBarracksSoldier(state: GameState, tower: TowerEntity, slotIndex: number): SoldierEntity {
  const stats = getTowerStats(tower);
  const count = stats.soldierCount ?? 2;
  const rally = tower.rallyPoint ?? closestPointOnPath(ROAD_PATH, tower.x, tower.y);
  const offset = getSoldierFormationOffset(slotIndex, count);
  const soldier: SoldierEntity = {
    id: state.nextEntityId++,
    towerId: tower.id,
    slotIndex,
    x: tower.x,
    y: tower.y + 8,
    rallyX: rally.x + offset.x,
    rallyY: rally.y + offset.y,
    hp: stats.soldierHp ?? 100,
    maxHp: stats.soldierHp ?? 100,
    damage: stats.soldierDamage ?? 8,
    armor: stats.soldierArmor ?? 0.1,
    attackRate: stats.soldierAttackRate ?? 1.0,
    attackCooldown: 0,
    engagedEnemyId: null,
    isTemporary: false,
    remainingLifetime: null,
    maxLifetime: null,
    facing: rally.x >= tower.x ? 1 : -1,
    hurtFlash: 0,
    attackAnim: 0,
    regenDelay: 0,
    level: tower.level,
  };
  state.soldiers.push(soldier);
  tower.soldierIds.push(soldier.id);
  state.events.push({ type: 'soldier_spawned', x: soldier.x, y: soldier.y, isTemporary: false });
  return soldier;
}

export function buildTower(state: GameState, plotId: string, type: TowerType): TowerEntity | null {
  if (state.status !== 'playing') return null;
  const plot = BUILD_PLOTS.find((p) => p.id === plotId);
  if (!plot) return null;
  if (getTowerByPlot(state, plotId)) return null;

  const def = TOWER_DEFS[type];
  const cost = def.levels[0].cost;
  if (state.gold < cost) return null;

  state.gold -= cost;
  const rallyPoint =
    type === 'barracks'
      ? (() => {
          const nearest = closestPointOnPath(ROAD_PATH, plot.x, plot.y);
          return { x: nearest.x, y: nearest.y };
        })()
      : null;

  const tower: TowerEntity = {
    id: state.nextEntityId++,
    plotId: plot.id,
    type,
    level: 1,
    x: plot.x,
    y: plot.y,
    totalInvested: cost,
    cooldown: 0.15,
    maxCooldown: def.levels[0].fireRate > 0 ? 1 / def.levels[0].fireRate : 1,
    fireAnim: 0,
    aimAngle: 0,
    rallyPoint,
    soldierIds: [],
    respawnTimers: [],
  };
  state.towers.push(tower);

  if (type === 'barracks') {
    const count = def.levels[0].soldierCount ?? 2;
    for (let i = 0; i < count; i++) {
      spawnBarracksSoldier(state, tower, i);
    }
  }

  state.events.push({ type: 'tower_built', towerId: tower.id, towerType: type, x: tower.x, y: tower.y });
  return tower;
}

export function upgradeTower(state: GameState, towerId: number): boolean {
  if (state.status !== 'playing') return false;
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower || tower.level >= 3) return false;

  const cost = getUpgradeCost(tower);
  if (cost === null || state.gold < cost) return false;

  state.gold -= cost;
  tower.level = (tower.level + 1) as 1 | 2 | 3;
  tower.totalInvested += cost;

  if (tower.type === 'barracks') {
    const stats = getTowerStats(tower);
    const targetCount = stats.soldierCount ?? 3;
    const existing = state.soldiers.filter((s) => s.towerId === tower.id);
    // Heal and upgrade surviving soldiers
    for (let idx = 0; idx < existing.length; idx++) {
      const s = existing[idx];
      s.level = tower.level;
      s.maxHp = stats.soldierHp ?? s.maxHp;
      s.hp = s.maxHp;
      s.damage = stats.soldierDamage ?? s.damage;
      s.armor = stats.soldierArmor ?? s.armor;
      s.attackRate = stats.soldierAttackRate ?? s.attackRate;
      s.slotIndex = idx;
    }
    // Spawn any newly unlocked soldier slots immediately
    const totalActiveOrPending = existing.length + tower.respawnTimers.length;
    for (let i = totalActiveOrPending; i < targetCount; i++) {
      spawnBarracksSoldier(state, tower, i);
    }
    updateBarracksFormation(state, tower);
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

export function sellTower(state: GameState, towerId: number): number {
  if (state.status !== 'playing') return 0;
  const idx = state.towers.findIndex((t) => t.id === towerId);
  if (idx === -1) return 0;

  const tower = state.towers[idx];
  const refund = getSellRefund(tower);
  state.gold += refund;

  // Release any enemies engaged by this barracks' soldiers
  for (let i = state.soldiers.length - 1; i >= 0; i--) {
    const s = state.soldiers[i];
    if (s.towerId === tower.id) {
      releaseSoldierEngagement(state, s);
      state.soldiers.splice(i, 1);
    }
  }

  state.towers.splice(idx, 1);
  state.events.push({ type: 'tower_sold', x: tower.x, y: tower.y, refund });
  return refund;
}

function updateBarracksFormation(state: GameState, tower: TowerEntity): void {
  if (!tower.rallyPoint) return;
  const stats = getTowerStats(tower);
  const count = stats.soldierCount ?? 2;
  const soldiers = state.soldiers.filter((s) => s.towerId === tower.id);
  soldiers.forEach((s, idx) => {
    s.slotIndex = idx;
    const offset = getSoldierFormationOffset(idx, count);
    s.rallyX = tower.rallyPoint!.x + offset.x;
    s.rallyY = tower.rallyPoint!.y + offset.y;
  });
}

export function setBarracksRallyPoint(state: GameState, towerId: number, targetX: number, targetY: number): Vec2 | null {
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower || tower.type !== 'barracks') return null;

  const stats = getTowerStats(tower);
  const clamped = clampRoadPointWithinRadius(ROAD_PATH, tower.x, tower.y, targetX, targetY, stats.range);
  tower.rallyPoint = clamped;

  // Disengage soldiers so they immediately march to the new rally point
  for (const s of state.soldiers) {
    if (s.towerId === tower.id) {
      releaseSoldierEngagement(state, s);
    }
  }
  updateBarracksFormation(state, tower);
  state.events.push({ type: 'rally_set', towerId: tower.id, x: clamped.x, y: clamped.y });
  return clamped;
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

  const snapped = closestPointOnPath(ROAD_PATH, clickX, clickY);
  // Require clicking reasonably near the road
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
      hp: 115,
      maxHp: 115,
      damage: 11,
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

  const snapped = closestPointOnPath(ROAD_PATH, clickX, clickY);
  if (snapped.distToPoint > 130) return false;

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
    state.score += earlyBonusGold * 3;
    // Reduce active spell cooldowns by skipped seconds!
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
  const waveDef = WAVES[waveNumber - 1];
  if (!waveDef) return;

  state.currentWave = waveNumber;
  state.waveInProgress = true;
  state.spawningActive = true;
  state.waveCountdown = null;
  state.canCallNextWave = false;

  let cursor = 0.2;
  for (const group of waveDef.groups) {
    if (group.delayBefore) cursor += group.delayBefore;
    for (let i = 0; i < group.count; i++) {
      state.spawnQueue.push({
        type: group.type,
        timeRemaining: cursor,
      });
      cursor += group.spacing;
    }
  }

  state.events.push({ type: 'wave_started', wave: waveNumber, earlyBonusGold });
}

export function spawnEnemy(state: GameState, type: EnemyType): EnemyEntity {
  const def = ENEMY_DEFS[type];
  const start = samplePath(ROAD_PATH, 0);
  const enemy: EnemyEntity = {
    id: state.nextEntityId++,
    type,
    x: start.x,
    y: start.y,
    pathDistance: 0,
    hp: def.maxHp,
    maxHp: def.maxHp,
    speed: def.speed,
    armor: def.armor,
    meleeDamage: def.meleeDamage,
    meleeRate: def.meleeRate,
    attackCooldown: 0.3,
    bounty: def.bounty,
    livesCost: def.livesCost,
    radius: def.radius,
    engagedBySoldierId: null,
    engagedByHero: false,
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

function damageEnemy(state: GameState, enemy: EnemyEntity, rawDamage: number, damageType: DamageType): void {
  if (enemy.hp <= 0) return;
  const { damage, resisted } = computeDamageAfterArmor(rawDamage, damageType, enemy.armor);
  enemy.hp -= damage;
  enemy.hurtFlash = 0.12;
  state.events.push({
    type: 'damage_dealt',
    x: enemy.x,
    y: enemy.y - enemy.radius - 6,
    amount: damage,
    damageType,
    resisted,
  });

  if (enemy.hp <= 0) {
    killEnemy(state, enemy);
  }
}

function killEnemy(state: GameState, enemy: EnemyEntity): void {
  releaseEnemyEngagement(state, enemy);
  state.gold += enemy.bounty;
  state.enemiesKilled += 1;
  state.score += enemy.bounty * 10 + (enemy.isBoss ? 1500 : 0);
  state.events.push({
    type: 'enemy_killed',
    x: enemy.x,
    y: enemy.y,
    enemyType: enemy.type,
    bounty: enemy.bounty,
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
    if (soldier.towerId !== null) {
      const tower = state.towers.find((t) => t.id === soldier.towerId);
      if (tower) {
        const stats = getTowerStats(tower);
        tower.soldierIds = tower.soldierIds.filter((id) => id !== soldier.id);
        tower.respawnTimers.push(stats.soldierRespawn ?? 9);
      }
    }
    state.events.push({ type: 'soldier_died', x: soldier.x, y: soldier.y });
  }
}

/**
 * Selects the furthest-along-path enemy within `range` ("first" targeting priority).
 */
export function selectFirstTarget(enemies: EnemyEntity[], originX: number, originY: number, range: number): EnemyEntity | null {
  let best: EnemyEntity | null = null;
  const rangeSq = range * range;
  for (const enemy of enemies) {
    if (enemy.hp <= 0) continue;
    const dx = enemy.x - originX;
    const dy = enemy.y - originY;
    if (dx * dx + dy * dy <= rangeSq) {
      if (!best || enemy.pathDistance > best.pathDistance) {
        best = enemy;
      }
    }
  }
  return best;
}

export function computeStars(lives: number): number {
  if (lives >= 18) return 3;
  if (lives >= 10) return 2;
  return 1;
}

export function stepSimulation(state: GameState, rawDt: number): void {
  if (state.status !== 'playing' || state.paused) return;

  const dt = Math.min(rawDt, 0.1) * state.speedMultiplier;
  if (dt <= 0) return;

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
        spawnEnemy(state, task.type);
      }
    }
    if (state.spawnQueue.length === 0) {
      state.spawningActive = false;
      // Allow early-calling the next wave once this wave finishes spawning!
      if (state.currentWave < state.totalWaves) {
        state.canCallNextWave = true;
        state.waveCountdown = state.waveCountdownMax;
      }
    }
  }

  // Wave countdown auto-start for Waves 2..8
  if (state.waveCountdown !== null && state.currentWave < state.totalWaves) {
    state.waveCountdown -= dt;
    if (state.waveCountdown <= 0) {
      startWaveInternal(state, state.currentWave + 1, 0);
    }
  }

  // 3. Pending Meteor Strikes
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

  // 4. Barracks respawns & Tower attacks
  for (const tower of state.towers) {
    const stats = getTowerStats(tower);

    if (tower.type === 'barracks') {
      const maxSoldiers = stats.soldierCount ?? 2;
      for (let i = tower.respawnTimers.length - 1; i >= 0; i--) {
        tower.respawnTimers[i] -= dt;
        if (tower.respawnTimers[i] <= 0) {
          tower.respawnTimers.splice(i, 1);
          const currentCount = state.soldiers.filter((s) => s.towerId === tower.id).length;
          if (currentCount < maxSoldiers) {
            spawnBarracksSoldier(state, tower, currentCount);
            updateBarracksFormation(state, tower);
          }
        }
      }
      continue;
    }

    tower.cooldown = Math.max(0, tower.cooldown - dt);
    tower.fireAnim = Math.max(0, tower.fireAnim - dt * 3.0);
    if (tower.cooldown > 0) continue;

    const target = selectFirstTarget(state.enemies, tower.x, tower.y, stats.range);
    if (!target) continue;

    tower.maxCooldown = 1 / stats.fireRate;
    tower.cooldown = tower.maxCooldown;
    tower.fireAnim = 1.0;
    tower.aimAngle = Math.atan2(target.y - tower.y, target.x - tower.x);

    const kind = tower.type === 'archer' ? 'arrow' : tower.type === 'mage' ? 'magic' : 'shell';
    const speed = stats.projectileSpeed ?? 420;
    const muzzleY = tower.y - 20;
    const dist = Math.hypot(target.x - tower.x, target.y - muzzleY);
    const flightDuration = Math.max(0.18, dist / speed);

    // Lead slightly for artillery shells against unengaged moving enemies
    let aimX = target.x;
    let aimY = target.y;
    if (kind === 'shell' && target.engagedBySoldierId === null && !target.engagedByHero) {
      const leadDist = Math.min(ROAD_PATH.totalLength, target.pathDistance + target.speed * flightDuration * 0.65);
      const leadPt = samplePath(ROAD_PATH, leadDist);
      aimX = leadPt.x;
      aimY = leadPt.y;
    }

    state.projectiles.push({
      id: state.nextEntityId++,
      kind,
      fromX: tower.x,
      fromY: muzzleY,
      x: tower.x,
      y: muzzleY,
      targetX: aimX,
      targetY: aimY,
      targetEnemyId: kind === 'shell' ? null : target.id,
      damage: stats.damage,
      damageType: TOWER_DEFS[tower.type].damageType,
      splashRadius: stats.splashRadius ?? 0,
      speed,
      progress: 0,
      flightDuration,
      elapsed: 0,
      arcHeight: kind === 'shell' ? Math.min(95, 42 + dist * 0.22) : kind === 'arrow' ? Math.min(26, dist * 0.08) : 0,
      angle: Math.atan2(aimY - muzzleY, aimX - tower.x),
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
            damageEnemy(state, enemy, p.damage * falloff, p.damageType);
          }
        }
      }
      continue;
    }

    // Homing arrow / magic bolt
    const target = p.targetEnemyId !== null ? state.enemies.find((e) => e.id === p.targetEnemyId && e.hp > 0) : null;
    if (target) {
      p.targetX = target.x;
      p.targetY = target.y - 6;
    }
    const dx = p.targetX - p.x;
    const dy = p.targetY - p.y;
    const dist = Math.hypot(dx, dy);
    const step = p.speed * dt;
    p.angle = Math.atan2(dy, dx);

    if (dist <= step + 8) {
      state.projectiles.splice(i, 1);
      if (target && target.hp > 0) {
        damageEnemy(state, target, p.damage, p.damageType);
      }
    } else {
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
    }
  }

  // 6. Soldiers movement, interception, melee combat, regen & temporary expiry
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

    // Verify existing engagement
    let enemy = s.engagedEnemyId !== null ? state.enemies.find((e) => e.id === s.engagedEnemyId && e.hp > 0) : undefined;
    if (!enemy) {
      s.engagedEnemyId = null;
      // Search for nearest unengaged enemy near rally point (prefer furthest along path)
      let candidate: EnemyEntity | undefined;
      for (const e of state.enemies) {
        if (e.hp <= 0 || e.engagedBySoldierId !== null || e.engagedByHero) continue;
        const dFromRally = Math.hypot(e.x - s.rallyX, e.y - s.rallyY);
        if (dFromRally <= SOLDIER_INTERCEPT_RADIUS) {
          if (!candidate || e.pathDistance > candidate.pathDistance) {
            candidate = e;
          }
        }
      }
      // If no unengaged enemy is nearby, assist against a boss or enemy engaged nearby
      if (!candidate) {
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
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
      // Return to rally formation & regenerate HP
      const dx = s.rallyX - s.x;
      const dy = s.rallyY - s.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        s.facing = dx >= 0 ? 1 : -1;
        const move = Math.min(dist, SOLDIER_MOVE_SPEED * dt);
        s.x += (dx / dist) * move;
        s.y += (dy / dist) * move;
      }
      s.regenDelay = Math.max(0, s.regenDelay - dt);
      if (s.regenDelay <= 0 && s.hp < s.maxHp) {
        s.hp = Math.min(s.maxHp, s.hp + s.maxHp * SOLDIER_REGEN_RATE * dt);
      }
    }
  }

  // 6b. Hero movement, interception, melee, Radiant Cleave AoE & respawn
  stepHero(state, dt);

  // 7. Enemies movement, boss regen, melee retaliation & leaks
  for (let i = state.enemies.length - 1; i >= 0; i--) {
    const e = state.enemies[i];
    if (e.hp <= 0) {
      state.enemies.splice(i, 1);
      continue;
    }

    e.hurtFlash = Math.max(0, e.hurtFlash - dt);
    e.attackAnim = Math.max(0, e.attackAnim - dt);
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);

    const def = ENEMY_DEFS[e.type];
    if (def.regenPerSec && e.hp < e.maxHp) {
      e.hp = Math.min(e.maxHp, e.hp + def.regenPerSec * dt);
    }

    const blocker =
      e.engagedBySoldierId !== null ? state.soldiers.find((s) => s.id === e.engagedBySoldierId && s.hp > 0) : undefined;
    const heroBlocking = e.engagedByHero && state.hero.alive && state.hero.engagedEnemyId === e.id;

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
            // Forest Troll heavy slam hits all nearby soldiers AND the Hero!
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
      // Enemy is stalled while engaged!
      continue;
    } else {
      e.engagedBySoldierId = null;
      e.engagedByHero = false;
    }

    // Advance along road with exact distance carryover around corners
    e.pathDistance += e.speed * dt;
    e.walkPhase += dt * (e.speed * 0.14);

    if (e.pathDistance >= ROAD_PATH.totalLength) {
      // Leaked into Castle Gate!
      state.enemies.splice(i, 1);
      state.lives = Math.max(0, state.lives - e.livesCost);
      state.events.push({
        type: 'enemy_leaked',
        x: ROAD_PATH.waypoints[ROAD_PATH.waypoints.length - 1].x,
        y: ROAD_PATH.waypoints[ROAD_PATH.waypoints.length - 1].y,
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

    const pos = samplePath(ROAD_PATH, e.pathDistance);
    e.x = pos.x;
    e.y = pos.y;
    if (Math.abs(pos.dx) > 0.05) {
      e.facing = pos.dx >= 0 ? 1 : -1;
    }
  }

  // Cleanup any dead soldiers from melee retaliation
  for (let i = state.soldiers.length - 1; i >= 0; i--) {
    if (state.soldiers[i].hp <= 0) {
      state.soldiers.splice(i, 1);
    }
  }

  // 8. Check wave clear & Victory
  if (state.waveInProgress && !state.spawningActive && state.enemies.length === 0) {
    state.waveInProgress = false;
    const waveDef = WAVES[state.currentWave - 1];
    if (waveDef) {
      state.gold += waveDef.clearBonus;
      state.score += waveDef.clearBonus * 10 + state.lives * 15;
      state.events.push({ type: 'wave_cleared', wave: state.currentWave, bonusGold: waveDef.clearBonus });
    }

    if (state.currentWave >= state.totalWaves) {
      state.status = 'victory';
      const stars = computeStars(state.lives);
      state.score += state.lives * 120 + state.gold * 2;
      state.events.push({ type: 'game_ended', status: 'victory', score: state.score, stars });
    }
  }
}

function stepHero(state: GameState, dt: number): void {
  const h = state.hero;

  if (!h.alive) {
    h.respawnTimer -= dt;
    if (h.respawnTimer <= 0) {
      h.alive = true;
      h.respawnTimer = 0;
      h.hp = h.maxHp;
      h.x = HERO_SPAWN_POS.x;
      h.y = HERO_SPAWN_POS.y;
      h.rallyX = HERO_SPAWN_POS.x;
      h.rallyY = HERO_SPAWN_POS.y;
      h.engagedEnemyId = null;
      state.events.push({ type: 'hero_respawned', x: h.x, y: h.y });
    }
    return;
  }

  h.hurtFlash = Math.max(0, h.hurtFlash - dt);
  h.attackAnim = Math.max(0, h.attackAnim - dt);
  h.cleaveAnim = Math.max(0, h.cleaveAnim - dt);
  h.attackCooldown = Math.max(0, h.attackCooldown - dt);
  h.cleaveCooldown = Math.max(0, h.cleaveCooldown - dt);

  const distToRally = Math.hypot(h.rallyX - h.x, h.rallyY - h.y);
  // If actively marching to a distant commanded position, sprint there first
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

  // Verify or acquire melee engagement near Hero's rally position
  let enemy = h.engagedEnemyId !== null ? state.enemies.find((e) => e.id === h.engagedEnemyId && e.hp > 0) : undefined;
  if (!enemy) {
    h.engagedEnemyId = null;
    let candidate: EnemyEntity | undefined;
    for (const e of state.enemies) {
      if (e.hp <= 0 || e.engagedByHero) continue;
      const d = Math.hypot(e.x - h.rallyX, e.y - h.rallyY);
      if (d <= HERO_INTERCEPT_RADIUS) {
        // Prioritize unengaged enemies or bosses, furthest along the road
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
      // Automatic Radiant Cleave AoE (magic/holy damage ignoring armor!) when ready
      if (h.cleaveCooldown <= 0) {
        h.cleaveCooldown = h.cleaveMaxCooldown;
        h.cleaveAnim = 0.35;
        h.attackCooldown = 1 / h.attackRate;
        state.events.push({ type: 'hero_cleave', x: h.x, y: h.y, radius: h.cleaveRadius });
        let hits = 0;
        for (const other of state.enemies) {
          if (other.hp <= 0) continue;
          if (Math.hypot(other.x - h.x, other.y - h.y) <= h.cleaveRadius + other.radius) {
            const wasAlive = other.hp > 0;
            damageEnemy(state, other, h.cleaveDamage, 'magic');
            hits += 1;
            if (wasAlive && other.hp <= 0) awardHeroXp(state, other.bounty * 3);
          }
        }
        awardHeroXp(state, 12 + hits * 8);
      } else if (h.attackCooldown <= 0) {
        h.attackCooldown = 1 / h.attackRate;
        h.attackAnim = 0.2;
        const wasAlive = enemy.hp > 0;
        damageEnemy(state, enemy, h.damage, 'physical');
        awardHeroXp(state, wasAlive && enemy.hp <= 0 ? enemy.bounty * 3 + 10 : 8);
        state.events.push({ type: 'melee_clash', x: (h.x + enemy.x) * 0.5, y: (h.y + enemy.y) * 0.5 });
      }
    }
  } else {
    // Settle back on rally point & regenerate
    if (distToRally > 2) {
      const dx = h.rallyX - h.x;
      const dy = h.rallyY - h.y;
      const move = Math.min(distToRally, HERO_MOVE_SPEED * dt);
      h.x += (dx / distToRally) * move;
      h.y += (dy / distToRally) * move;
      h.facing = dx >= 0 ? 1 : -1;
      h.walkPhase += dt * 10;
    }
    h.regenDelay = Math.max(0, h.regenDelay - dt);
    if (h.regenDelay <= 0 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.16 * dt);
    }
  }
}
