import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTower,
  callNextWave,
  castMeteorStrike,
  castReinforcements,
  commandHeroMove,
  computeDamageAfterArmor,
  createGameState,
  getSellRefund,
  isSoldierInspiredByHero,
  ROAD_PATH,
  selectFirstTarget,
  sellTower,
  setBarracksRallyPoint,
  spawnEnemy,
  stepSimulation,
  upgradeTower,
} from '../src/rules/simulation.ts';
import { BUILD_PLOTS, ENEMY_DEFS, REINFORCEMENTS_DURATION, STARTING_GOLD } from '../src/rules/config.ts';
import { closestPointOnPath } from '../src/rules/path.ts';

test('fast enemy (10x speed) keeps total travel time within 1 tick of path_length / speed', () => {
  const state = createGameState();
  state.hero.alive = false; // Unobstructed path travel-time check
  state.hero.respawnTimer = 999;
  const enemy = spawnEnemy(state, 'goblin');
  enemy.speed = ENEMY_DEFS.goblin.speed * 10; // 900 px/s
  const expectedTime = ROAD_PATH.totalLength / enemy.speed;
  const tick = 1 / 60;
  let elapsed = 0;

  while (state.enemies.length > 0 && elapsed < expectedTime + 1) {
    stepSimulation(state, tick);
    elapsed += tick;
  }

  assert.equal(state.enemies.length, 0, 'Enemy should have reached the castle gate');
  assert.ok(
    Math.abs(elapsed - expectedTime) <= tick * 1.5,
    `Expected travel time ~${expectedTime.toFixed(4)}s, got ${elapsed.toFixed(4)}s`,
  );
  assert.equal(state.lives, 19);
});

test('first targeting picks enemy with highest path progress even when another is closer to tower', () => {
  const state = createGameState();
  const closer = spawnEnemy(state, 'goblin');
  closer.x = 500;
  closer.y = 300;
  closer.pathDistance = 120;

  const further = spawnEnemy(state, 'goblin');
  further.x = 640;
  further.y = 300;
  further.pathDistance = 680;

  const chosen = selectFirstTarget([closer, further], 500, 310, 200);
  assert.equal(chosen?.id, further.id);
});

test('magic damage ignores armor while physical arrows are resisted by Armored Knight', () => {
  const knightArmor = ENEMY_DEFS.knight.armor; // 0.65
  const phys = computeDamageAfterArmor(100, 'physical', knightArmor);
  const magic = computeDamageAfterArmor(100, 'magic', knightArmor);

  assert.equal(phys.damage, 35);
  assert.equal(phys.resisted, true);
  assert.equal(magic.damage, 100);
  assert.equal(magic.resisted, false);
});

test('building, upgrading (1->2->3), and selling grants exact 70% refund', () => {
  const state = createGameState();
  state.gold = 1000;
  const plot = BUILD_PLOTS[0];

  const tower = buildTower(state, plot.id, 'archer');
  assert.ok(tower);
  assert.equal(tower.level, 1);
  assert.equal(tower.totalInvested, 70);

  assert.equal(upgradeTower(state, tower.id), true);
  assert.equal(tower.level, 2);
  assert.equal(tower.totalInvested, 170);

  assert.equal(upgradeTower(state, tower.id), true);
  assert.equal(tower.level, 3);
  assert.equal(tower.totalInvested, 320);
  assert.equal(upgradeTower(state, tower.id), false, 'Cannot upgrade past level 3');

  const expectedRefund = Math.floor(320 * 0.7);
  assert.equal(getSellRefund(tower), expectedRefund);
  const goldBeforeSell = state.gold;
  const refund = sellTower(state, tower.id);
  assert.equal(refund, expectedRefund);
  assert.equal(state.gold, goldBeforeSell + expectedRefund);
  assert.equal(state.towers.length, 0);
});

test('barracks spawns militia, sets clamped rally point, and stalls approaching enemy', () => {
  const state = createGameState();
  const plot = BUILD_PLOTS[0];
  const barracks = buildTower(state, plot.id, 'barracks');
  assert.ok(barracks);
  assert.equal(state.soldiers.length, 2);

  // Set rally point far away -> must clamp within barracks range
  const clamped = setBarracksRallyPoint(state, barracks.id, 1200, 600);
  assert.ok(clamped);
  const distFromTower = Math.hypot(clamped.x - barracks.x, clamped.y - barracks.y);
  assert.ok(distFromTower <= 170, `Expected clamped rally within range, got ${distFromTower}`);

  // Let soldiers reach rally point
  for (let i = 0; i < 180; i++) stepSimulation(state, 1 / 60);

  // Spawn an orc right near the rally point and verify it gets engaged & stalled
  const orc = spawnEnemy(state, 'orc');
  const nearRally = closestPointOnPath(ROAD_PATH, clamped.x, clamped.y);
  orc.pathDistance = Math.max(0, nearRally.distance - 20);
  orc.x = clamped.x - 10;
  orc.y = clamped.y;

  stepSimulation(state, 0.05);
  assert.ok(orc.engagedBySoldierId !== null, 'Orc should be intercepted and stalled by Barracks soldier');
  const stalledDist = orc.pathDistance;
  stepSimulation(state, 0.05);
  assert.equal(orc.pathDistance, stalledDist, 'Stalled enemy must not advance along the road');
});

test('reinforcements drops 2 temporary soldiers that expire after 12s, and meteor blasts enemies', () => {
  const state = createGameState();
  const roadPt = ROAD_PATH.waypoints[1];

  assert.equal(castReinforcements(state, roadPt.x, roadPt.y), true);
  assert.equal(state.soldiers.length, 2);
  assert.equal(state.spells.reinforcements.cooldownRemaining, 15);

  // Step past 12s duration
  for (let i = 0; i < Math.ceil((REINFORCEMENTS_DURATION + 0.3) * 20); i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(state.soldiers.length, 0, 'Temporary reinforcement soldiers must expire after 12s');

  // Test meteor AoE blast
  const roadAtWp1 = closestPointOnPath(ROAD_PATH, roadPt.x, roadPt.y);
  const g1 = spawnEnemy(state, 'goblin');
  const g2 = spawnEnemy(state, 'goblin');
  g1.pathDistance = roadAtWp1.distance;
  g1.x = roadPt.x;
  g1.y = roadPt.y;
  g2.pathDistance = roadAtWp1.distance + 20;
  g2.x = roadPt.x + 20;
  g2.y = roadPt.y;
  assert.equal(castMeteorStrike(state, roadPt.x, roadPt.y), true);
  assert.equal(state.spells.meteor.cooldownRemaining, 40);

  for (let i = 0; i < 15; i++) stepSimulation(state, 0.05);
  assert.equal(state.enemies.length, 0, 'Meteor strike should obliterate bunched goblins');
});

test('early wave call grants bonus gold and reduces active spell cooldowns', () => {
  const state = createGameState();
  assert.equal(state.gold, STARTING_GOLD);

  // Wave 1 start (no early bonus)
  const w1 = callNextWave(state);
  assert.equal(w1.started, true);
  assert.equal(w1.bonusGold, 0);

  // Cast meteor so cooldown is active, finish wave 1 spawning
  const roadPt = ROAD_PATH.waypoints[1];
  castMeteorStrike(state, roadPt.x, roadPt.y);
  for (let i = 0; i < 200; i++) {
    stepSimulation(state, 0.05);
    if (state.canCallNextWave) break;
  }
  assert.equal(state.canCallNextWave, true);
  assert.ok(state.waveCountdown !== null && state.waveCountdown > 10);

  const cdBefore = state.spells.meteor.cooldownRemaining;
  const goldBefore = state.gold;
  const w2 = callNextWave(state);
  assert.equal(w2.started, true);
  assert.ok(w2.bonusGold >= 15, `Expected early call bonus gold, got ${w2.bonusGold}`);
  assert.equal(state.gold, goldBefore + w2.bonusGold);
  assert.ok(
    state.spells.meteor.cooldownRemaining < cdBefore - 10,
    'Early wave call should reduce active spell cooldowns by skipped time',
  );
});

test('longer winding path exceeds 2500px with 10 strategic build plots', () => {
  assert.ok(ROAD_PATH.totalLength > 2500, `Expected path > 2500px, got ${ROAD_PATH.totalLength}`);
  assert.equal(BUILD_PLOTS.length, 10);
});

test('hero moves on command, stalls enemies, unleashes Radiant Cleave, inspires soldiers, and levels up', () => {
  const state = createGameState();
  const roadTarget = ROAD_PATH.waypoints[3]; // (278, 472)

  // Move hero to road spot
  const moved = commandHeroMove(state, roadTarget.x, roadTarget.y);
  assert.ok(moved);
  for (let i = 0; i < 240; i++) stepSimulation(state, 0.05);
  assert.ok(Math.hypot(state.hero.x - roadTarget.x, state.hero.y - roadTarget.y) < 10);

  // Drop reinforcements right next to hero -> must be inspired by Valor Aura
  castReinforcements(state, roadTarget.x, roadTarget.y);
  assert.ok(state.soldiers.length === 2);
  assert.equal(isSoldierInspiredByHero(state, state.soldiers[0]), true);

  // Spawn an Armored Knight right next to hero; verify hero intercepts & cleaves with magic damage
  const knight = spawnEnemy(state, 'knight');
  const near = closestPointOnPath(ROAD_PATH, roadTarget.x, roadTarget.y);
  knight.pathDistance = near.distance;
  knight.x = roadTarget.x + 8;
  knight.y = roadTarget.y;
  state.hero.cleaveCooldown = 0;
  state.hero.xp = state.hero.xpToNext - 10;

  stepSimulation(state, 0.05);
  stepSimulation(state, 0.05);
  assert.equal(knight.engagedByHero, true, 'Hero should engage and stall the knight');
  assert.ok(knight.hp < knight.maxHp, 'Hero Radiant Cleave should damage armored knight');
  assert.ok(state.hero.level >= 2, 'Hero should level up upon reaching XP threshold');
});
