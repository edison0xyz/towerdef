import test from 'node:test';
import assert from 'node:assert/strict';
import {
  awardHeroXp,
  buildTower,
  callNextWave,
  canChooseHeroWeapon,
  canSpecializeTower,
  castMeteorStrike,
  castReinforcements,
  chooseHeroWeapon,
  collectLootbox,
  collectLootboxAt,
  commandHeroMove,
  computeDamageAfterArmor,
  computePlayerStruggleScore,
  createGameState,
  cycleTowerTargeting,
  drainEvents,
  enterRampageMode,
  getArtilleryTurretMetrics,
  getLootboxAttackSpeedMult,
  getLootboxDamageMult,
  getLootboxSpawnInterval,
  getNextTowerStats,
  getSellRefund,
  getShinobiAuraCritBonus,
  getShinobiAuraSpeedMult,
  getTowerByPlot,
  getTowerStats,
  getUpgradeCost,
  getWarriorRallyMult,
  isSoldierInspiredByHero,
  isTowerEmpoweredByShinobi,
  isTowerRalliedByWarrior,
  rollCriticalDamage,
  rollDamageVariance,
  selectFirstTarget,
  selectTowerTarget,
  sellTower,
  setBarracksRally,
  setSimulationRng,
  spawnEnemy,
  spawnRandomLootbox,
  specializeArcherTower,
  specializeArtilleryTower,
  specializeHydraTower,
  stepSimulation,
  upgradeTower,
} from '../src/rules/simulation.ts';
import {
  ARCHER_SPECIALIZATIONS,
  ARTILLERY_SPECIALIZATIONS,
  CRIT_CHANCE,
  CRIT_DAMAGE_MULT,
  DAMAGE_VARIANCE_SPREAD,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  ENEMY_DEFS,
  GAME_VERSION,
  getCampaignEnemyDifficulty,
  getCampaignEnemyHpMultiplier,
  getMapWaves,
  getShadowPartnerMult,
  getShinobiCritBonus,
  getShinobiSpeedBonus,
  getWarriorRallyBonus,
  getWaveHpMultiplier,
  HERO_ROSTER,
  HYDRA_SPECIALIZATIONS,
  REINFORCEMENTS_DURATION,
  ROAD_WIDTH,
  STAT_SCALE,
  TOWER_DEFS,
} from '../src/rules/config.ts';
import { getMapDef, getMapLanes, getMapWorldHeight, getMapWorldScale, getMapWorldWidth, MAP_ORDER } from '../src/rules/maps.ts';
import { closestPointOnPath, samplePath } from '../src/rules/path.ts';

test('fast enemy (10x speed) keeps total travel time within 1 tick along smooth Catmull-Rom spline', () => {
  const state = createGameState('highlands', 'normal');
  state.hero.alive = false;
  state.hero.respawnTimer = 999;

  const lane = getMapLanes('highlands')[0];
  const enemy = spawnEnemy(state, 'goblin', 0);
  enemy.speed = ENEMY_DEFS.goblin.speed * 10;
  const expectedTime = lane.totalLength / enemy.speed;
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

test('first and strongest targeting select expected enemies and Artillery skips flying enemies', () => {
  const state = createGameState('highlands', 'normal');
  const closer = spawnEnemy(state, 'goblin');
  closer.x = 500;
  closer.y = 300;
  closer.pathDistance = 120;

  const further = spawnEnemy(state, 'goblin');
  further.x = 640;
  further.y = 300;
  further.pathDistance = 680;

  const flyingBat = spawnEnemy(state, 'bat');
  flyingBat.x = 520;
  flyingBat.y = 300;
  flyingBat.pathDistance = 900;

  assert.equal(selectFirstTarget([closer, further], 500, 310, 200)?.id, further.id);
  // Artillery (canHitFlying=false) must ignore the flying bat even though it is furthest!
  const groundOnly = selectTowerTarget([closer, further, flyingBat], 500, 310, 200, 'first', false);
  assert.equal(groundOnly?.id, further.id);

  // Strongest targeting picks the highest-HP enemy
  const knight = spawnEnemy(state, 'knight');
  knight.x = 530;
  knight.y = 300;
  knight.pathDistance = 50;
  const strongest = selectTowerTarget([closer, further, knight], 500, 310, 200, 'strongest', true);
  assert.equal(strongest?.id, knight.id);
});

test('magic damage ignores armor while physical arrows are resisted by Armored Knight', () => {
  const knightArmor = ENEMY_DEFS.knight.armor; // 0.68
  const phys = computeDamageAfterArmor(100, 'physical', knightArmor);
  const magic = computeDamageAfterArmor(100, 'magic', knightArmor);

  assert.equal(phys.damage, 32);
  assert.equal(phys.resisted, true);
  assert.equal(magic.damage, 100);
  assert.equal(magic.resisted, false);
});

test('building, upgrading (1->2->3), cycling targeting, and selling grants exact 70% refund', () => {
  const state = createGameState('highlands', 'normal');
  state.gold = 1000;
  const plot = getMapDef('highlands').plots[0];

  const tower = buildTower(state, plot.id, 'archer');
  assert.ok(tower);
  assert.equal(tower.targeting, 'first');
  assert.equal(cycleTowerTargeting(state, tower.id), 'strongest');
  assert.equal(cycleTowerTargeting(state, tower.id), 'weakest');
  assert.equal(cycleTowerTargeting(state, tower.id), 'last');
  assert.equal(cycleTowerTargeting(state, tower.id), 'closest');
  assert.equal(cycleTowerTargeting(state, tower.id), 'first');

  assert.equal(upgradeTower(state, tower.id), true); // Lv.1 -> Lv.2
  assert.equal(canSpecializeTower(tower), true); // Lv.2 branches to Lv.3
  assert.equal(specializeArcherTower(state, tower.id, 'rapid'), true); // Lv.2 -> Lv.3
  const expectedInvested =
    TOWER_DEFS.archer.levels[0].cost + TOWER_DEFS.archer.levels[1].cost + ARCHER_SPECIALIZATIONS.rapid.lv3Stats.cost;
  assert.equal(tower.totalInvested, expectedInvested);

  const expectedRefund = Math.floor(expectedInvested * 0.7);
  assert.equal(getSellRefund(tower), expectedRefund);
  const goldBeforeSell = state.gold;
  const refund = sellTower(state, tower.id);
  assert.equal(refund, expectedRefund);
  assert.equal(state.gold, goldBeforeSell + expectedRefund);
});

test('ice tower Frost Nova slows enemies and respects slow resistance on Armored Knight', () => {
  const state = createGameState('highlands', 'normal');
  state.hero.alive = false;
  state.hero.respawnTimer = 999;

  const plot = getMapDef('highlands').plots[0];
  const ice = buildTower(state, plot.id, 'ice');
  assert.ok(ice);
  ice.cooldown = 0;

  const lane = getMapLanes('highlands')[0];
  const nearRoad = closestPointOnPath(lane, plot.x, plot.y);

  const orc = spawnEnemy(state, 'orc');
  orc.pathDistance = nearRoad.distance;
  orc.x = nearRoad.x;
  orc.y = nearRoad.y;

  const knight = spawnEnemy(state, 'knight');
  knight.pathDistance = nearRoad.distance + 8;
  knight.x = nearRoad.x + 8;
  knight.y = nearRoad.y;

  stepSimulation(state, 0.05);

  assert.ok(orc.slowFactor > knight.slowFactor, 'Armored Knight should resist part of Ice Tower slow');
  assert.ok(knight.slowFactor > 0.2, 'Armored Knight should still be partially slowed');
});

test('Orc Shaman heals wounded allies and Flying Bat Rider flies past Sir Gerald unblocked', () => {
  const state = createGameState('highlands', 'normal');
  const lane = getMapLanes('highlands')[0];
  const pt = lane.waypoints[25];

  // Move hero right onto the road spot
  commandHeroMove(state, pt.x, pt.y);
  state.hero.x = pt.x;
  state.hero.y = pt.y;

  const bat = spawnEnemy(state, 'bat');
  const near = closestPointOnPath(lane, pt.x, pt.y);
  bat.pathDistance = near.distance;
  bat.x = pt.x;
  bat.y = pt.y;

  const distBefore = bat.pathDistance;
  stepSimulation(state, 0.05);
  assert.equal(bat.engagedByHero, false, 'Flying Bat Rider must fly straight over Sir Gerald');
  assert.ok(bat.pathDistance > distBefore, 'Flying Bat Rider must keep advancing');

  // Test Orc Shaman AoE healing
  const orc = spawnEnemy(state, 'orc');
  orc.x = pt.x + 15;
  orc.y = pt.y;
  orc.pathDistance = near.distance + 15;
  orc.hp = orc.maxHp - 60;

  const shaman = spawnEnemy(state, 'shaman');
  shaman.x = pt.x + 25;
  shaman.y = pt.y;
  shaman.pathDistance = near.distance + 25;
  shaman.healCooldown = 0;

  const hpBeforeHeal = orc.hp;
  stepSimulation(state, 0.05);
  assert.ok(orc.hp > hpBeforeHeal, 'Orc Shaman should heal wounded nearby allies');
});

test('all 7 campaign maps, multi-cave spawning (Caldera/Shadowmire/Citadel/Sunscorch/Stormspire), and Standard/Intermediate/Hell difficulty scaling work cleanly', () => {
  assert.equal(MAP_ORDER.length, 7);
  for (const id of MAP_ORDER) {
    const lanes = getMapLanes(id);
    assert.ok(lanes.length >= 1 && lanes[0].totalLength > 1100);
    // Every tower plot must maintain clean clearance from all roads so tower bases never overlap splines
    const mapDef = getMapDef(id);
    for (const plot of mapDef.plots) {
      let minDist = Infinity;
      for (const lane of lanes) {
        const closest = closestPointOnPath(lane, plot.x, plot.y);
        minDist = Math.min(minDist, Math.hypot(plot.x - closest.x, plot.y - closest.y));
      }
      assert.ok(minDist >= 55, `Plot ${plot.id} on ${id} is too close to road (${Math.round(minDist)}px)`);
    }
  }
  assert.equal(getMapLanes('caldera').length, 2, 'Ashen Caldera must have 2 converging lanes');
  assert.equal(getMapLanes('shadowmire').length, 2, 'Shadowmire Crypt must have 2 braided long lanes');
  assert.equal(getMapLanes('citadel').length, 3, 'Obsidian Citadel must have 3 converging lanes');
  assert.ok(getMapLanes('shadowmire')[0].totalLength > getMapLanes('caldera')[0].totalLength + 300, 'Map 4 should be longer than Map 3');
  assert.ok(getMapLanes('citadel')[0].totalLength > getMapLanes('caldera')[0].totalLength + 250, 'Map 5 should be longer than Map 3');

  // Verify Standard, Intermediate & Hell display names and scaling
  assert.equal(DIFFICULTIES.normal.name, 'Standard');
  assert.equal(DIFFICULTIES.veteran.name, 'Intermediate');
  assert.equal(DIFFICULTIES.heroic.name, 'Hell');

  const normalSt = createGameState('caldera', 'normal');
  const intermediateSt = createGameState('caldera', 'veteran');
  const hellSt = createGameState('caldera', 'heroic');
  assert.equal(intermediateSt.lives, DIFFICULTIES.veteran.lives);
  assert.equal(hellSt.lives, DIFFICULTIES.heroic.lives);
  assert.ok(hellSt.lives < intermediateSt.lives && intermediateSt.lives < normalSt.lives);

  const nOrc = spawnEnemy(normalSt, 'orc', 0);
  const iOrc = spawnEnemy(intermediateSt, 'orc', 0);
  const hOrc = spawnEnemy(hellSt, 'orc', 1);
  assert.ok(iOrc.maxHp > nOrc.maxHp * 1.13, 'Intermediate Caldera enemies should have at least 13% more HP');
  assert.ok(hOrc.maxHp > nOrc.maxHp * 1.25, 'Hell enemies should have +28% HP');
  assert.equal(hOrc.laneIndex, 1, 'Caldera should spawn onto lane 1 cleanly');

  // Verify dual-lane alternating wave spawns on Caldera
  callNextWave(hellSt);
  const lanesUsed = new Set(hellSt.spawnQueue.map((t) => t.laneIndex));
  assert.deepEqual([...lanesUsed].sort(), [0, 1], 'Wave on Ashen Caldera should spawn from both caves');

  // Verify 3-cave spawning on Obsidian Citadel (Map 5)
  const citadelSt = createGameState('citadel', 'normal');
  assert.equal(citadelSt.totalWaves, 10);
  callNextWave(citadelSt);
  const citadelLanes = new Set(citadelSt.spawnQueue.map((t) => t.laneIndex));
  assert.deepEqual([...citadelLanes].sort(), [0, 1, 2], 'Wave on Obsidian Citadel should spawn from all 3 caves');

  // Verify Grand-Scale Maps 6 & 7: zoomed-out world scale, longer lanes, higher enemy HP, and 3/4-cave spawning
  const dunesDef = getMapDef('sunken_dunes');
  const stormDef = getMapDef('stormspire');
  assert.ok(getMapWorldScale('sunken_dunes') < 0.8, 'Sunscorch Labyrinth should use zoomed-out grand scale');
  assert.ok(getMapWorldScale('stormspire') < 0.72, 'Stormspire Sanctum should use mega zoomed-out grand scale');
  assert.ok(getMapWorldWidth('sunken_dunes') > 1700 && getMapWorldHeight('sunken_dunes') > 950);
  assert.ok(getMapWorldWidth('stormspire') > 1850 && getMapWorldHeight('stormspire') > 1050);
  assert.equal(getMapLanes('sunken_dunes').length, 3, 'Sunscorch Labyrinth must have 3 caves/lanes');
  assert.equal(getMapLanes('stormspire').length, 4, 'Stormspire Sanctum must have 4 caves/lanes');
  assert.ok(dunesDef.plots.length >= 24, 'Sunscorch Labyrinth should have >= 24 tactical plots');
  assert.ok(stormDef.plots.length >= 28, 'Stormspire Sanctum should have >= 28 tactical plots');
  for (const lane of getMapLanes('sunken_dunes')) {
    assert.ok(lane.totalLength >= 2850, `Sunscorch lane should be >= 2850px long, got ${Math.round(lane.totalLength)}`);
  }
  for (const lane of getMapLanes('stormspire')) {
    assert.ok(lane.totalLength >= 3000, `Stormspire lane should be >= 3000px long, got ${Math.round(lane.totalLength)}`);
  }

  // Grand map geometry scaling is separate from campaign difficulty tuning.
  const dunesSt = createGameState('sunken_dunes', 'normal');
  const stormSt = createGameState('stormspire', 'normal');
  assert.equal(dunesSt.totalWaves, 10);
  assert.equal(stormSt.totalWaves, 10);
  assert.ok(dunesDef.enemyHpMult > getMapDef('highlands').enemyHpMult * 1.25, 'Sunscorch Labyrinth must have a higher base map HP multiplier');
  assert.ok(stormDef.enemyHpMult > dunesDef.enemyHpMult, 'Stormspire Sanctum must have an even higher base map HP multiplier');

  callNextWave(dunesSt);
  assert.deepEqual([...new Set(dunesSt.spawnQueue.map((t) => t.laneIndex))].sort(), [0, 1, 2], 'Sunscorch spawns from all 3 caves');
  callNextWave(stormSt);
  assert.deepEqual([...new Set(stormSt.spawnQueue.map((t) => t.laneIndex))].sort(), [0, 1, 2, 3], 'Stormspire spawns from all 4 caves');

  const farMove = commandHeroMove(stormSt, 1720, 940);
  assert.ok(farMove && farMove.x > 1650 && farMove.y > 900, 'Hero should move freely across expanded grand-map coordinates');
});

test('campaign enemy health and speed climb on every map while Rampage uses its own scaling', () => {
  for (const mapId of MAP_ORDER) {
    const map = getMapDef(mapId);
    for (let wave = 1; wave <= 10; wave++) {
      for (const isBoss of [false, true]) {
        const [standard, intermediate, hell] = DIFFICULTY_ORDER.map((difficulty) =>
          getCampaignEnemyHpMultiplier(mapId, difficulty, wave, isBoss),
        );
        assert.ok(standard < intermediate && intermediate < hell, `${mapId} wave ${wave}: HP must increase with difficulty`);
      }
    }
    let lastHp = 0;
    let lastSpeed = 0;
    for (const difficulty of DIFFICULTY_ORDER) {
      const state = createGameState(mapId, difficulty);
      state.currentWave = 3;
      const tuning = getCampaignEnemyDifficulty(mapId, difficulty);
      const waveHp = ENEMY_DEFS.orc.maxHp * getWaveHpMultiplier(3) * map.enemyHpMult;
      const orc = spawnEnemy(state, 'orc');
      assert.equal(orc.maxHp, Math.round(waveHp * tuning.hpMult));
      assert.equal(orc.speed, ENEMY_DEFS.orc.speed * tuning.speedMult);
      assert.ok(orc.maxHp > lastHp && orc.speed > lastSpeed, `${mapId}: ${difficulty} must increase HP and speed`);
      lastHp = orc.maxHp;
      lastSpeed = orc.speed;

      state.currentWave = 10;
      const finale = spawnEnemy(state, 'orc');
      const boss = spawnEnemy(state, 'golem');
      assert.equal(finale.maxHp, Math.round(ENEMY_DEFS.orc.maxHp * getCampaignEnemyHpMultiplier(mapId, difficulty, 10, false) * map.enemyHpMult));
      assert.equal(boss.maxHp, Math.round(ENEMY_DEFS.golem.maxHp * getCampaignEnemyHpMultiplier(mapId, difficulty, 10, true) * map.enemyHpMult));

      state.status = 'victory';
      assert.equal(enterRampageMode(state), true);
      const rampageOrc = spawnEnemy(state, 'orc');
      const rampageHp = ENEMY_DEFS.orc.maxHp * getWaveHpMultiplier(state.totalWaves + 1) * map.enemyHpMult;
      assert.equal(rampageOrc.maxHp, Math.round(rampageHp * DIFFICULTIES[difficulty].hpMult));
      assert.equal(rampageOrc.speed, ENEMY_DEFS.orc.speed * DIFFICULTIES[difficulty].speedMult * 1.025);
    }
  }
});

test('Standard finale leaks reward wounding the boss without changing earlier waves or higher difficulties', () => {
  for (const [difficulty, wave, health, expected] of [
    ['normal', 10, 0.5, 3],
    ['normal', 10, 1, 20],
    ['normal', 9, 0.5, 20],
    ['veteran', 10, 0.5, 20],
  ] as const) {
    const state = createGameState('stormspire', difficulty);
    state.currentWave = wave;
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    const enemy = spawnEnemy(state, 'elderdragon');
    const tuning = getCampaignEnemyDifficulty(state.mapId, difficulty);
    const speedMult = wave === state.totalWaves ? tuning.finaleBossSpeedMult ?? 1 : 1;
    assert.equal(enemy.speed, ENEMY_DEFS.elderdragon.speed * tuning.speedMult * speedMult);
    enemy.hp = enemy.maxHp * health;
    enemy.pathDistance = getMapLanes(state.mapId)[0].totalLength;
    stepSimulation(state, 1 / 60);
    assert.equal(state.lives, Math.max(0, state.maxLives - expected));
    assert.ok(drainEvents(state).some(event => event.type === 'enemy_leaked' && event.livesLost === expected));
  }
});

test('Sunscorch only reinforces Juggernaut armor in Standard campaign', () => {
  const standard = createGameState('sunken_dunes', 'normal');
  const intermediate = createGameState('sunken_dunes', 'veteran');
  const normalJuggernaut = spawnEnemy(standard, 'juggernaut');
  assert.ok(normalJuggernaut.armor > ENEMY_DEFS.juggernaut.armor);
  assert.equal(spawnEnemy(intermediate, 'juggernaut').armor, ENEMY_DEFS.juggernaut.armor);
  standard.status = 'victory';
  assert.equal(enterRampageMode(standard), true);
  assert.equal(spawnEnemy(standard, 'juggernaut').armor, ENEMY_DEFS.juggernaut.armor);
});

test('reinforcements expire after 12s, meteor blasts enemies, hero levels up, and early wave reduces cooldowns', () => {
  const state = createGameState('frostpeak', 'normal');
  const lane = getMapLanes('frostpeak')[0];
  const roadPt = lane.waypoints[18];

  assert.equal(castReinforcements(state, roadPt.x, roadPt.y), true);
  assert.equal(state.soldiers.length, 2);

  commandHeroMove(state, roadPt.x, roadPt.y);
  state.hero.x = roadPt.x;
  state.hero.y = roadPt.y;
  assert.equal(isSoldierInspiredByHero(state, state.soldiers[0]), true);

  for (let i = 0; i < Math.ceil((REINFORCEMENTS_DURATION + 0.3) * 20); i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(state.soldiers.length, 0);

  // Early wave cooldown reduction
  callNextWave(state);
  castMeteorStrike(state, roadPt.x, roadPt.y);
  for (let i = 0; i < 200; i++) {
    stepSimulation(state, 0.05);
    if (state.canCallNextWave) break;
  }
  const cdBefore = state.spells.meteor.cooldownRemaining;
  const w2 = callNextWave(state);
  assert.equal(w2.started, true);
  assert.ok(w2.bonusGold >= 10);
  assert.ok(state.spells.meteor.cooldownRemaining < cdBefore - 8);
});

test('Lv3 Archer specialization supports 5-arrow Volley Bow and Rapid Crossbow branches', () => {
  const state = createGameState('highlands', 'normal');
  state.hero.alive = false;
  state.hero.respawnTimer = 999;
  state.gold = 2000;

  const p1 = getMapDef('highlands').plots[0];
  const p4 = getMapDef('highlands').plots[3];

  // 1. Build & specialize Archer on p1 at Lv.2 -> Lv.3 Volley Bow (5-arrow fan volley!)
  const volley = buildTower(state, p1.id, 'archer')!;
  upgradeTower(state, volley.id); // Lv.2
  assert.equal(canSpecializeTower(volley), true);
  assert.equal(specializeArcherTower(state, volley.id, 'multishot'), true);
  assert.equal(volley.level, 3);
  assert.equal(volley.specialization, 'multishot');
  const expectedInvested =
    TOWER_DEFS.archer.levels[0].cost + TOWER_DEFS.archer.levels[1].cost + ARCHER_SPECIALIZATIONS.multishot.lv3Stats.cost;
  assert.equal(volley.totalInvested, expectedInvested);
  assert.equal(getSellRefund(volley), Math.floor(expectedInvested * 0.7));
  assert.equal(specializeArcherTower(state, volley.id, 'rapid'), false, 'Cannot re-specialize after Lv3');

  // Spawn 6 enemies near p1 (5 goblins + 1 flying bat) -> Volley Bow fans out 5 arrows at 5 distinct targets!
  const lane = getMapLanes('highlands')[0];
  const near = closestPointOnPath(lane, p1.x, p1.y);
  for (let i = 0; i < 6; i++) {
    const e = spawnEnemy(state, i === 0 ? 'bat' : 'goblin');
    e.pathDistance = near.distance + i * 16;
    e.x = near.x + i * 10;
    e.y = near.y;
  }
  volley.cooldown = 0;
  volley.secondaryCooldown = 99;
  stepSimulation(state, 0.02);

  assert.equal(state.projectiles.length, 5, 'Volley Bow must fan out 5 simultaneous arrows');
  const uniqueTargets = new Set(state.projectiles.map((p) => p.targetEnemyId));
  assert.equal(uniqueTargets.size, 5, 'All 5 volley arrows must target 5 distinct enemies');
  assert.equal(state.projectiles[0].variant, 'volley');

  // 2. Build & specialize Archer on p4 -> Rapid Crossbow at Lv.3
  const rapid = buildTower(state, p4.id, 'archer')!;
  upgradeTower(state, rapid.id);
  assert.equal(specializeArcherTower(state, rapid.id, 'rapid'), true);
  assert.equal(rapid.level, 3);
  assert.equal(rapid.specialization, 'rapid');
  assert.ok(rapid.maxCooldown < 0.36, `Expected rapid crossbow cooldown < 0.36s, got ${rapid.maxCooldown}`);
});

test('Frostpeak Pass (Map 2) and Ashen Caldera (Map 3) are beatable across all 10 waves with a mixed defense + Hero weapon', () => {
  type PlanStep =
    | { op: 'build'; plot: string; type: 'archer' | 'ice' | 'mage' | 'artillery' }
    | { op: 'upgrade'; plot: string }
    | { op: 'spec'; plot: string; spec: 'multishot' | 'rapid' | 'machine_cannon' | 'tank_cannon' };

  function runFullCampaign(mapId: 'frostpeak' | 'caldera', plan: PlanStep[]) {
    const state = createGameState(mapId, 'normal');
    let idx = 0;

    const executePlan = () => {
      if (canChooseHeroWeapon(state.hero)) {
        chooseHeroWeapon(state, 'polearm');
      }
      while (idx < plan.length) {
        const step = plan[idx];
        if (step.op === 'build') {
          if (!buildTower(state, step.plot, step.type)) break;
        } else if (step.op === 'upgrade') {
          const t = getTowerByPlot(state, step.plot);
          if (!t || !upgradeTower(state, t.id)) break;
        } else {
          const t = getTowerByPlot(state, step.plot);
          if (!t) break;
          const ok =
            step.spec === 'machine_cannon' || step.spec === 'tank_cannon'
              ? specializeArtilleryTower(state, t.id, step.spec)
              : specializeArcherTower(state, t.id, step.spec);
          if (!ok) break;
        }
        idx += 1;
      }
    };

    executePlan();
    callNextWave(state);
    for (let tick = 0; tick < 24000 && state.status === 'playing'; tick++) {
      executePlan();
      if (state.canCallNextWave && state.enemies.length === 0 && state.currentWave < state.totalWaves) {
        callNextWave(state);
      }
      stepSimulation(state, 0.05);
    }
    return state;
  }

  const frostpeakResult = runFullCampaign('frostpeak', [
    { op: 'build', plot: 'f2', type: 'archer' },
    { op: 'build', plot: 'f4', type: 'ice' },
    { op: 'build', plot: 'f5', type: 'mage' },
    { op: 'upgrade', plot: 'f2' },
    { op: 'upgrade', plot: 'f4' },
    { op: 'build', plot: 'f6', type: 'archer' },
    { op: 'build', plot: 'f7', type: 'artillery' },
    { op: 'upgrade', plot: 'f5' },
    { op: 'spec', plot: 'f2', spec: 'multishot' },
    { op: 'upgrade', plot: 'f5' },
    { op: 'upgrade', plot: 'f5' },
    { op: 'upgrade', plot: 'f4' },
    { op: 'upgrade', plot: 'f4' },
    { op: 'upgrade', plot: 'f7' },
    { op: 'spec', plot: 'f7', spec: 'tank_cannon' },
    { op: 'upgrade', plot: 'f7' },
    { op: 'upgrade', plot: 'f6' },
    { op: 'spec', plot: 'f6', spec: 'rapid' },
    { op: 'upgrade', plot: 'f6' },
    { op: 'upgrade', plot: 'f7' },
    { op: 'upgrade', plot: 'f2' },
    { op: 'upgrade', plot: 'f2' },
    { op: 'build', plot: 'f8', type: 'mage' },
    { op: 'upgrade', plot: 'f8' },
    { op: 'upgrade', plot: 'f8' },
    { op: 'upgrade', plot: 'f8' },
    { op: 'upgrade', plot: 'f8' },
    { op: 'build', plot: 'f1', type: 'archer' },
    { op: 'upgrade', plot: 'f1' },
    { op: 'spec', plot: 'f1', spec: 'rapid' },
    { op: 'upgrade', plot: 'f1' },
    { op: 'build', plot: 'f9', type: 'artillery' },
    { op: 'upgrade', plot: 'f9' },
    { op: 'spec', plot: 'f9', spec: 'machine_cannon' },
    { op: 'upgrade', plot: 'f9' },
  ]);
  assert.equal(frostpeakResult.status, 'victory', `Expected Frostpeak victory, got ${frostpeakResult.status} on W${frostpeakResult.currentWave}`);
  assert.ok(frostpeakResult.lives >= 1, `Expected Frostpeak 10-wave clear, got ${frostpeakResult.lives} lives`);

  const calderaResult = runFullCampaign('caldera', [
    { op: 'build', plot: 'c3', type: 'archer' },
    { op: 'build', plot: 'c6', type: 'ice' },
    { op: 'build', plot: 'c8', type: 'mage' },
    { op: 'build', plot: 'c1', type: 'archer' },
    { op: 'upgrade', plot: 'c3' },
    { op: 'upgrade', plot: 'c6' },
    { op: 'build', plot: 'c7', type: 'artillery' },
    { op: 'upgrade', plot: 'c8' },
    { op: 'spec', plot: 'c3', spec: 'multishot' },
    { op: 'upgrade', plot: 'c8' },
    { op: 'upgrade', plot: 'c8' },
    { op: 'upgrade', plot: 'c6' },
    { op: 'upgrade', plot: 'c6' },
    { op: 'upgrade', plot: 'c7' },
    { op: 'spec', plot: 'c7', spec: 'tank_cannon' },
    { op: 'upgrade', plot: 'c7' },
    { op: 'upgrade', plot: 'c1' },
    { op: 'spec', plot: 'c1', spec: 'rapid' },
    { op: 'upgrade', plot: 'c1' },
    { op: 'upgrade', plot: 'c7' },
    { op: 'upgrade', plot: 'c3' },
    { op: 'upgrade', plot: 'c3' },
    { op: 'build', plot: 'c2', type: 'mage' },
    { op: 'upgrade', plot: 'c2' },
    { op: 'upgrade', plot: 'c2' },
    { op: 'upgrade', plot: 'c2' },
    { op: 'upgrade', plot: 'c2' },
    { op: 'build', plot: 'c4', type: 'archer' },
    { op: 'upgrade', plot: 'c4' },
    { op: 'spec', plot: 'c4', spec: 'rapid' },
    { op: 'upgrade', plot: 'c4' },
    { op: 'build', plot: 'c9', type: 'artillery' },
    { op: 'upgrade', plot: 'c9' },
    { op: 'spec', plot: 'c9', spec: 'machine_cannon' },
    { op: 'upgrade', plot: 'c9' },
  ]);
  assert.equal(calderaResult.status, 'victory', `Expected Caldera victory, got ${calderaResult.status} on W${calderaResult.currentWave}`);
  assert.ok(calderaResult.lives >= 1, `Expected Caldera 10-wave clear, got ${calderaResult.lives} lives`);

  // Anti-degenerate check: spamming only unupgraded Archers without Mages/Ice must still lose to Armored Knights
  const archerSpam = runFullCampaign('frostpeak', [
    { op: 'build', plot: 'f2', type: 'archer' },
    { op: 'build', plot: 'f4', type: 'archer' },
    { op: 'build', plot: 'f5', type: 'archer' },
    { op: 'build', plot: 'f6', type: 'archer' },
    { op: 'build', plot: 'f1', type: 'archer' },
    { op: 'build', plot: 'f7', type: 'archer' },
    { op: 'build', plot: 'f8', type: 'archer' },
    { op: 'upgrade', plot: 'f2' },
    { op: 'upgrade', plot: 'f4' },
    { op: 'upgrade', plot: 'f5' },
    { op: 'upgrade', plot: 'f6' },
  ]);
  assert.equal(archerSpam.status, 'defeat', 'Archer-only spam should still fail against Armored Knights');
});

test('Ice Lv4/5 has extended range, casts Frost Nova, and bounces Frost Bolt up to 5 enemies slowing all 5', () => {
  setSimulationRng(() => 0.9); // disable crits for deterministic math
  try {
    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 2000;

    const plot = getMapDef('highlands').plots[0];
    const ice = buildTower(state, plot.id, 'ice')!;
    assert.ok(getTowerStats(ice).range >= 170, 'Ice Lv1 range should cover its local bend');
    assert.equal(upgradeTower(state, ice.id), true);
    assert.equal(upgradeTower(state, ice.id), true);
    assert.equal(upgradeTower(state, ice.id), true);
    assert.equal(ice.level, 4);
    assert.ok(getTowerStats(ice).range >= 215, 'Ice Lv4 range should scale cleanly while staying shorter than Archer/Artillery');
    const lv4Stats = getTowerStats(ice);
    assert.equal(lv4Stats.bounceCount, 4, 'Ice Lv4 Frost Bolt should bounce 4 times (5 enemies total)');
    assert.equal(upgradeTower(state, ice.id), true);
    assert.equal(ice.level, 5);
    const lv5Stats = getTowerStats(ice);
    assert.ok((getUpgradeCost(ice) ?? 0) > lv5Stats.cost * 1.5, 'Ice Lv5 should allow expensive Lv6+ Overcharge upgrades');
    assert.ok(lv5Stats.damage > lv4Stats.damage, 'Ice Lv5 should increase damage');
    assert.ok((lv5Stats.icicleFireRate ?? 0) > (lv4Stats.icicleFireRate ?? 0), 'Ice Lv5 should increase bolt attack speed');
    assert.ok((lv5Stats.critChance ?? 0) > (lv4Stats.critChance ?? 0), 'Ice Lv5 should increase crit rate');
    assert.equal(lv5Stats.bounceCount, 4, 'Ice Lv5 Frost Bolt should bounce 4 times (5 enemies total)');

    const lane = getMapLanes('highlands')[0];
    const near = closestPointOnPath(lane, plot.x, plot.y);
    // Spawn 6 enemies spaced 55px apart along the lane (only first is inside Frost Nova if we keep Nova on CD)
    const mobs = [];
    for (let k = 0; k < 6; k++) {
      const m = spawnEnemy(state, 'orc');
      const pt = samplePath(lane, near.distance + k * 55);
      m.pathDistance = near.distance + k * 55;
      m.x = pt.x;
      m.y = pt.y;
      mobs.push(m);
    }

    // Hold Frost Nova on cooldown so we isolate pure Frost Bolt 5-enemy bounce + slow
    ice.cooldown = 99;
    ice.secondaryCooldown = 0;
    stepSimulation(state, 0.02);

    const icicles = state.projectiles.filter((p) => p.kind === 'icicle');
    assert.equal(icicles.length, 1, 'Ice Lv5 fires a bouncing Frost Bolt');
    // Step until all 4 bounces resolve (keep tower from firing a 2nd bolt)
    ice.secondaryCooldown = 99;
    for (let i = 0; i < 40; i++) {
      stepSimulation(state, 0.04);
    }
    const damagedCount = mobs.filter((m) => m.hp < m.maxHp).length;
    const slowedCount = mobs.filter((m) => m.slowTimer > 0 && m.slowFactor > 0.3).length;
    assert.equal(damagedCount, 5, `Bouncing Frost Bolt should hit exactly 5 enemies (got ${damagedCount})`);
    assert.equal(slowedCount, 5, `Bouncing Frost Bolt should slow all 5 enemies hit (got ${slowedCount})`);

    // Also confirm Frost Nova fires when off cooldown
    ice.cooldown = 0;
    stepSimulation(state, 0.02);
    const events = drainEvents(state);
    assert.ok(events.some((ev) => ev.type === 'frost_nova'), 'Ice Lv5 should emit frost_nova');
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Mage Chain Lightning ignores armor, hits 1 at Lv1-2, 3 at Lv3, and 5 at Lv4', () => {
  setSimulationRng(() => 0.5); // neutral variance (1.0x) and no crits for exact hop decay assertion
  try {
    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 3000;

    const plot = getMapDef('highlands').plots[0];
    const mage = buildTower(state, plot.id, 'mage')!;
    const lane = getMapLanes('highlands')[0];
    const near = closestPointOnPath(lane, plot.x, plot.y);
    const knights = Array.from({ length: 6 }, (_, i) => {
      const k = spawnEnemy(state, 'knight');
      k.pathDistance = near.distance + i * 24;
      k.x = near.x + i * 24;
      k.y = near.y;
      return k;
    });

    // Lv.1-2 Mage hits only 1 enemy per basic attack!
    mage.cooldown = 0;
    mage.secondaryCooldown = 99;
    drainEvents(state);
    stepSimulation(state, 0.02);
    const lv1Arc = drainEvents(state).find((ev) => ev.type === 'chain_lightning');
    assert.ok(lv1Arc && lv1Arc.type === 'chain_lightning');
    assert.equal(lv1Arc.points.length, 2, 'Lv.1 Mage basic lightning should hit only 1 enemy');

    upgradeTower(state, mage.id); // Lv2
    assert.equal(getTowerStats(mage).chainCount, 1, 'Lv.2 Mage basic lightning should still hit 1 enemy');

    upgradeTower(state, mage.id); // Lv3 -> 3 targets!
    assert.equal(mage.level, 3);
    for (const k of knights) k.hp = k.maxHp;

    const lv3Base = getTowerStats(mage).damage;
    mage.cooldown = 0;
    mage.secondaryCooldown = 99;
    drainEvents(state);
    stepSimulation(state, 0.02);

    const lv3Events = drainEvents(state);
    const lv3Arc = lv3Events.find((ev) => ev.type === 'chain_lightning');
    assert.ok(lv3Arc && lv3Arc.type === 'chain_lightning');
    assert.equal(lv3Arc.points.length, 4, 'Lv3 Chain Lightning should connect tower + 3 enemies');

    const lv3Falloff = getTowerStats(mage).chainFalloff ?? 0.62;
    const lv3Dmgs = lv3Events
      .filter((ev) => ev.type === 'damage_dealt')
      .map((ev) => (ev.type === 'damage_dealt' ? ev.amount : 0));
    assert.deepEqual(lv3Dmgs, [
      Math.round(lv3Base),
      Math.round(lv3Base * lv3Falloff),
      Math.round(lv3Base * Math.pow(lv3Falloff, 2)),
    ]);

    // Lv.4 jumps +2 more enemies -> 5 enemies total!
    assert.equal(upgradeTower(state, mage.id), true);
    assert.equal(mage.level, 4);
    for (const k of knights) k.hp = k.maxHp;

    const lv4Base = getTowerStats(mage).damage;
    const lv4Falloff = getTowerStats(mage).chainFalloff ?? 0.65;
    mage.cooldown = 0;
    mage.secondaryCooldown = 99;
    drainEvents(state);
    stepSimulation(state, 0.02);

    const lv4Events = drainEvents(state);
    const lv4Arc = lv4Events.find((ev) => ev.type === 'chain_lightning');
    assert.ok(lv4Arc && lv4Arc.type === 'chain_lightning');
    assert.equal(lv4Arc.points.length, 6, 'Lv4 Mage Chain Lightning must jump +2 more enemies (tower + 5 enemies)');

    const lv4Dmgs = lv4Events
      .filter((ev) => ev.type === 'damage_dealt')
      .map((ev) => (ev.type === 'damage_dealt' ? ev.amount : 0));
    assert.deepEqual(lv4Dmgs, [
      Math.round(lv4Base),
      Math.round(lv4Base * lv4Falloff),
      Math.round(lv4Base * Math.pow(lv4Falloff, 2)),
      Math.round(lv4Base * Math.pow(lv4Falloff, 3)),
      Math.round(lv4Base * Math.pow(lv4Falloff, 4)),
    ]);
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Artillery Lv4 Tank Cannon spawns burning crater and 10% critical hit doubles damage', () => {
  assert.equal(CRIT_CHANCE, 0.1);
  assert.deepEqual(rollCriticalDamage(50, () => 0.05), { damage: Math.round(50 * CRIT_DAMAGE_MULT), isCrit: true });
  assert.deepEqual(rollCriticalDamage(50, () => 0.5), { damage: 50, isCrit: false });

  setSimulationRng(() => 0.01); // force crit
  try {
    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 3000;

    const plot = getMapDef('highlands').plots[0];
    const art = buildTower(state, plot.id, 'artillery')!;
    upgradeTower(state, art.id); // Lv.2
    assert.equal(specializeArtilleryTower(state, art.id, 'tank_cannon'), true); // Lv.3 Tank Cannon
    assert.equal(upgradeTower(state, art.id), true); // Lv.4 Heavy Siege Tank
    assert.equal(art.level, 4);

    const lane = getMapLanes('highlands')[0];
    const near = closestPointOnPath(lane, plot.x, plot.y);
    const troll = spawnEnemy(state, 'troll');
    troll.pathDistance = near.distance;
    troll.x = near.x;
    troll.y = near.y;

    art.cooldown = 0;
    art.secondaryCooldown = 99;
    for (let i = 0; i < 45; i++) {
      stepSimulation(state, 0.05);
      if (state.burnZones.length > 0) break;
    }
    assert.ok(state.burnZones.length >= 1, 'Lv4 Tank Cannon shell should create a burning crater zone');
    const events = drainEvents(state);
    assert.ok(
      events.some((ev) => ev.type === 'damage_dealt' && ev.isCrit),
      'Forced crit RNG should emit damage_dealt with isCrit=true',
    );
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Stage-specific waves have 10 waves on EVERY map, distinct titles, new counter monsters, and unique biome bosses across all 5 maps', () => {
  const highlandsWaves = getMapWaves('highlands');
  const frostpeakWaves = getMapWaves('frostpeak');
  const calderaWaves = getMapWaves('caldera');
  const shadowmireWaves = getMapWaves('shadowmire');
  const citadelWaves = getMapWaves('citadel');

  assert.equal(highlandsWaves.length, 10, 'Map 1 Emerald Highlands should have 10 waves');
  assert.equal(frostpeakWaves.length, 10, 'Map 2 Frostpeak Pass should have 10 waves');
  assert.equal(calderaWaves.length, 10, 'Map 3 Ashen Caldera should have 10 waves');
  assert.equal(shadowmireWaves.length, 10, 'Map 4 Shadowmire Crypt should have 10 waves');
  assert.equal(citadelWaves.length, 10, 'Map 5 Obsidian Citadel should have 10 waves');

  const highlandsW10 = highlandsWaves[9];
  const frostpeakW10 = frostpeakWaves[9];
  const calderaW7 = calderaWaves[6];
  const calderaW10 = calderaWaves[9];

  assert.ok(highlandsW10.groups.some((g) => g.type === 'troll'), 'Highlands W10 should feature Forest Troll boss');
  assert.ok(frostpeakW10.groups.some((g) => g.type === 'yeti'), 'Frostpeak W10 should feature Frost Yeti boss');
  assert.ok(calderaW7.groups.some((g) => g.type === 'dragon'), 'Caldera W7 should introduce flying Crimson Dragons');
  assert.ok(calderaW10.groups.some((g) => g.type === 'dragon'), 'Caldera W10 should include flying Crimson Dragons');
  assert.ok(calderaW10.groups.some((g) => g.type === 'golem'), 'Caldera W10 should feature Magma Golem boss');
  assert.ok(shadowmireWaves[9].groups.some((g) => g.type === 'elderdragon'), 'Shadowmire W10 should feature Crimson Elder Dragon boss');
  assert.ok(citadelWaves[9].groups.some((g) => g.type === 'voiddragon'), 'Citadel W10 should feature Abyssal Void Dragon apex boss');

  assert.notEqual(highlandsW10.title, frostpeakW10.title);
  assert.notEqual(frostpeakW10.title, calderaW10.title);
  assert.ok(ENEMY_DEFS.yeti.isBoss && (ENEMY_DEFS.yeti.slowResist ?? 0) >= 0.75);
  assert.ok(ENEMY_DEFS.golem.isBoss && ENEMY_DEFS.golem.armor >= 0.5 && (ENEMY_DEFS.golem.fireResist ?? 0) >= 0.5);
  assert.ok((ENEMY_DEFS.cinderdrake.fireResist ?? 0) >= 0.6, 'Cinder Drake must have high Fire Resist');
  assert.ok((ENEMY_DEFS.spellbreaker.magicResist ?? 0) >= 0.6, 'Runic Spellbreaker must have high Magic Resist');
  assert.ok(ENEMY_DEFS.shadowarcher.targetsHeroRanged, 'Shadow Archer must target Heroes at range');
  assert.ok(ENEMY_DEFS.juggernaut.splitOnDeath?.count === 3, 'Bone Juggernaut must split into 3 on death');
  assert.ok(ENEMY_DEFS.dragon.flying && (ENEMY_DEFS.dragon.regenPerSec ?? 0) > 0);
  assert.ok(ENEMY_DEFS.elderdragon.isBoss && ENEMY_DEFS.elderdragon.flying);
  assert.ok(ENEMY_DEFS.voiddragon.isBoss && ENEMY_DEFS.voiddragon.flying && ENEMY_DEFS.voiddragon.maxHp > ENEMY_DEFS.elderdragon.maxHp);
});

test('Sir Gerald Lv3 unlocks Giant Two-Handed Sword (stun + charge + 5s Sword Storm) or Polearm (30% slower, heavier sweep + 5s Earthshatter) and Lv5+ Map-Wide Rally', () => {
  setSimulationRng(() => 0.9);
  try {
    // 1. Giant Two-Handed Sword: heavy single-target strike + stun + Charge stacks + 5s Sword Storm
    const s1 = createGameState('highlands', 'normal', 'gerald');
    assert.equal(canChooseHeroWeapon(s1.hero), false);
    assert.equal(chooseHeroWeapon(s1, 'greatsword'), false, 'Cannot choose weapon before Lv3');

    s1.hero.level = 3;
    assert.equal(canChooseHeroWeapon(s1.hero), true);
    assert.equal(chooseHeroWeapon(s1, 'greatsword'), true);
    assert.equal(s1.hero.weaponSpec, 'greatsword');
    assert.equal(chooseHeroWeapon(s1, 'polearm'), false, 'Cannot re-choose weapon after picking');
    const gsRate = s1.hero.attackRate;

    const lane = getMapLanes('highlands')[0];
    const pt = lane.waypoints[25];
    const near = closestPointOnPath(lane, pt.x, pt.y);
    s1.hero.x = pt.x;
    s1.hero.y = pt.y;
    s1.hero.rallyX = pt.x;
    s1.hero.rallyY = pt.y;
    s1.hero.cleaveCooldown = 99;
    s1.hero.attackCooldown = 0;

    const troll = spawnEnemy(s1, 'troll');
    troll.pathDistance = near.distance;
    troll.x = pt.x + 16;
    troll.y = pt.y;

    drainEvents(s1);
    stepSimulation(s1, 0.04);
    assert.ok(s1.hero.swordChargeStacks >= 1, 'Greatsword strike must build Sword Charge stacks');
    assert.ok(troll.stunTimer > 0, 'Greatsword strike must briefly stun struck enemy');

    // Trigger 5s Giant Sword Storm tornado spin!
    s1.hero.cleaveCooldown = 0;
    drainEvents(s1);
    stepSimulation(s1, 0.04);
    const stormEvs = drainEvents(s1);
    assert.ok(stormEvs.some((ev) => ev.type === 'hero_sword_storm'), 'Greatsword 5s skill must unleash Giant Sword Storm');
    assert.equal(s1.hero.swordChargeStacks, 0, 'Sword Storm should consume charge stacks');

    // 2. Polearm Halberd: 30% slower than Two-Handed Sword, higher per-hit damage sweep + 5s Earthshatter row slam
    const s2 = createGameState('highlands', 'normal', 'gerald');
    s2.hero.level = 3;
    assert.equal(chooseHeroWeapon(s2, 'polearm'), true);
    assert.ok(Math.abs(s2.hero.attackRate - gsRate * 0.7) < 0.001, 'Polearm must be 30% slower than Giant Two-Handed Sword');
    s2.hero.x = pt.x;
    s2.hero.y = pt.y;
    s2.hero.rallyX = pt.x;
    s2.hero.rallyY = pt.y;
    s2.hero.cleaveCooldown = 99;
    s2.hero.attackCooldown = 0;

    const orcs = Array.from({ length: 4 }, (_, i) => {
      const o = spawnEnemy(s2, 'orc');
      o.pathDistance = near.distance + i * 8;
      o.x = pt.x + 12 + i * 6;
      o.y = pt.y;
      return o;
    });

    drainEvents(s2);
    stepSimulation(s2, 0.04);
    const poleEvents = drainEvents(s2);
    assert.ok(poleEvents.some((ev) => ev.type === 'hero_polearm_sweep'));
    assert.equal(orcs.filter((o) => o.hp < o.maxHp).length, 4, 'Polearm sweep should hit up to 4 enemies at once');

    // Trigger 5s Earthshatter hitting enemies in a row!
    s2.hero.cleaveCooldown = 0;
    drainEvents(s2);
    stepSimulation(s2, 0.04);
    const earthEvs = drainEvents(s2);
    assert.ok(earthEvs.some((ev) => ev.type === 'hero_earthshatter'), 'Polearm 5s skill must cast Earthshatter');

    // 3. Warrior Lv.5–10 Map-Wide Rally (+10% at Lv.5 -> +50% at Lv.10, lasts 15s, recasts every 10s, disappears if dead)
    assert.equal(getWarriorRallyBonus(4), 0);
    assert.equal(getWarriorRallyBonus(5), 0.1);
    assert.equal(getWarriorRallyBonus(10), 0.5);
    s2.hero.level = 10;
    s2.hero.rallyCooldown = 0;
    stepSimulation(s2, 0.05);
    assert.equal(isTowerRalliedByWarrior(s2, 'archer'), true);
    assert.equal(isTowerRalliedByWarrior(s2, 'artillery'), true);
    assert.equal(isTowerRalliedByWarrior(s2, 'barracks'), true);
    assert.equal(isTowerRalliedByWarrior(s2, 'mage'), false);
    assert.equal(getWarriorRallyMult(s2, 'archer'), 1.5);
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Anti-air balance: Hero Javelin, Reinforcement Spears, and Archer/Mage/Ice/Fire hit flying Bats while Artillery focuses ground', () => {
  const state = createGameState('highlands', 'normal');
  state.gold = 3000;
  const lane = getMapLanes('highlands')[0];
  const plot = getMapDef('highlands').plots[0];
  const near = closestPointOnPath(lane, plot.x, plot.y);

  // 1. Artillery stays Ground Only so players pair it with anti-air towers & heroes
  const art = buildTower(state, plot.id, 'artillery')!;
  upgradeTower(state, art.id);
  assert.equal(specializeArtilleryTower(state, art.id, 'machine_cannon'), true);
  assert.equal(upgradeTower(state, art.id), true);
  assert.equal(art.level, 4);

  const bat = spawnEnemy(state, 'bat');
  bat.pathDistance = near.distance;
  bat.x = near.x;
  bat.y = near.y;

  // Put Hero and Reinforcements nearby as well
  state.hero.x = near.x - 40;
  state.hero.y = near.y;
  state.hero.rallyX = near.x - 40;
  state.hero.rallyY = near.y;
  state.hero.airAttackCooldown = 0;
  assert.equal(castReinforcements(state, near.x + 30, near.y), true);

  art.cooldown = 0;
  stepSimulation(state, 0.02);

  assert.equal(
    state.projectiles.some((p) => p.kind === 'shell'),
    false,
    'Artillery should stay ground-focused rather than replacing anti-air towers',
  );
  const javelins = state.projectiles.filter((p) => p.kind === 'javelin');
  assert.ok(javelins.length >= 2, 'Hero and Reinforcement Soldiers should throw anti-air javelins at flying Bats');
});

test('Late-wave HP scaling and scary elite variants (Berserker enrage, Gargoyle magic resist, Death Knight)', () => {
  assert.ok(getWaveHpMultiplier(1) < 1.0, 'Wave 1 should be gentler for early Lv1 towers');
  assert.ok(getWaveHpMultiplier(8) >= 3.0, 'Wave 8 non-boss monsters should scale steeply for Lv4 end-game');

  // Dread Gargoyle resists magic/frost damage
  const gargRes = computeDamageAfterArmor(100, 'magic', ENEMY_DEFS.gargoyle.armor, ENEMY_DEFS.gargoyle.magicResist);
  assert.equal(gargRes.damage, 55);
  assert.equal(gargRes.resisted, true);

  // Orc Berserker accelerates when below 50% HP
  const state = createGameState('highlands', 'normal');
  state.hero.alive = false;
  state.hero.respawnTimer = 999;
  state.currentWave = 6;
  const zerk = spawnEnemy(state, 'berserker');
  assert.ok(zerk.maxHp > ENEMY_DEFS.berserker.maxHp * 1.8, 'Wave 6 Berserker should have scaled HP');

  const d0 = zerk.pathDistance;
  stepSimulation(state, 0.1);
  const normalStep = zerk.pathDistance - d0;

  zerk.hp = zerk.maxHp * 0.4; // Enraged!
  const d1 = zerk.pathDistance;
  stepSimulation(state, 0.1);
  const enragedStep = zerk.pathDistance - d1;
  assert.ok(enragedStep > normalStep * 1.3, 'Enraged Berserker below 50% HP should sprint faster');

  // Death Knight has both high armor and magic resist
  assert.ok(ENEMY_DEFS.deathknight.armor >= 0.7 && (ENEMY_DEFS.deathknight.magicResist ?? 0) >= 0.2);

  // Expanded monster roster: Venom Spider (fast + magic resist), Shadow Necromancer (healer + magic resist), Minotaur Warlord (enrages)
  assert.ok(ENEMY_DEFS.spider.speed > ENEMY_DEFS.goblin.speed && (ENEMY_DEFS.spider.magicResist ?? 0) >= 0.2);
  assert.ok((ENEMY_DEFS.necromancer.healAmount ?? 0) > (ENEMY_DEFS.shaman.healAmount ?? 0) && (ENEMY_DEFS.necromancer.magicResist ?? 0) >= 0.4);
  assert.ok((ENEMY_DEFS.minotaur.enrageSpeedMult ?? 1) >= 1.3 && ENEMY_DEFS.minotaur.maxHp > ENEMY_DEFS.knight.maxHp);
  assert.ok(getWaveHpMultiplier(10) >= 4.0, 'Wave 10 monsters on Maps 4 & 5 should scale steeply');
});

test('Shadowmire Crypt (Map 4) and Obsidian Citadel (Map 5) 10-wave campaigns are hard yet beatable with full Lv4 mixed builds', () => {
  // Deterministic PRNG so 10% crits behave consistently across test runs
  let seed = 42;
  setSimulationRng(() => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x100000000;
  });
  try {
    type PlanStep =
      | { op: 'build'; plot: string; type: 'archer' | 'ice' | 'mage' | 'artillery' }
      | { op: 'upgrade'; plot: string }
      | { op: 'spec'; plot: string; spec: 'multishot' | 'rapid' | 'machine_cannon' | 'tank_cannon' };

    function runExtendedCampaign(mapId: 'shadowmire' | 'citadel', plan: PlanStep[]) {
      const state = createGameState(mapId, 'normal');
      let idx = 0;
      const exec = () => {
        if (state.hero.level >= 3 && !state.hero.weaponSpec) {
          chooseHeroWeapon(state, 'polearm');
        }
        while (idx < plan.length) {
          const step = plan[idx];
          if (step.op === 'build') {
            if (!buildTower(state, step.plot, step.type)) break;
          } else if (step.op === 'upgrade') {
            const t = getTowerByPlot(state, step.plot);
            if (!t || !upgradeTower(state, t.id)) break;
          } else {
            const t = getTowerByPlot(state, step.plot);
            if (!t) break;
            const ok =
              step.spec === 'machine_cannon' || step.spec === 'tank_cannon'
                ? specializeArtilleryTower(state, t.id, step.spec)
                : specializeArcherTower(state, t.id, step.spec);
            if (!ok) break;
          }
          idx += 1;
        }
      };

      exec();
      callNextWave(state);
      for (let tick = 0; tick < 36000 && state.status === 'playing'; tick++) {
        exec();
        if (state.canCallNextWave && state.enemies.length === 0 && state.currentWave < state.totalWaves) {
          callNextWave(state);
        }
        stepSimulation(state, 0.05);
      }
      return state;
    }

    const shadowmireResult = runExtendedCampaign('shadowmire', [
      { op: 'build', plot: 's5', type: 'archer' },
      { op: 'build', plot: 's6', type: 'ice' },
      { op: 'build', plot: 's11', type: 'archer' },
      { op: 'build', plot: 's7', type: 'mage' },
      { op: 'upgrade', plot: 's5' },
      { op: 'upgrade', plot: 's6' },
      { op: 'upgrade', plot: 's7' },
      { op: 'spec', plot: 's5', spec: 'multishot' },
      { op: 'upgrade', plot: 's7' },
      { op: 'upgrade', plot: 's7' },
      { op: 'upgrade', plot: 's6' },
      { op: 'upgrade', plot: 's6' },
      { op: 'build', plot: 's8', type: 'artillery' },
      { op: 'upgrade', plot: 's8' },
      { op: 'spec', plot: 's8', spec: 'tank_cannon' },
      { op: 'upgrade', plot: 's8' },
      { op: 'upgrade', plot: 's11' },
      { op: 'spec', plot: 's11', spec: 'rapid' },
      { op: 'upgrade', plot: 's11' },
      { op: 'build', plot: 's9', type: 'archer' },
      { op: 'upgrade', plot: 's9' },
      { op: 'spec', plot: 's9', spec: 'rapid' },
      { op: 'upgrade', plot: 's9' },
      { op: 'build', plot: 's10', type: 'mage' },
      { op: 'upgrade', plot: 's10' },
      { op: 'upgrade', plot: 's10' },
      { op: 'upgrade', plot: 's10' },
      { op: 'build', plot: 's1', type: 'archer' },
      { op: 'upgrade', plot: 's1' },
      { op: 'spec', plot: 's1', spec: 'rapid' },
      { op: 'upgrade', plot: 's1' },
      { op: 'build', plot: 's2', type: 'mage' },
      { op: 'upgrade', plot: 's2' },
      { op: 'upgrade', plot: 's2' },
      { op: 'upgrade', plot: 's2' },
      { op: 'build', plot: 's3', type: 'ice' },
      { op: 'upgrade', plot: 's3' },
      { op: 'upgrade', plot: 's3' },
      { op: 'upgrade', plot: 's3' },
      { op: 'build', plot: 's4', type: 'artillery' },
      { op: 'upgrade', plot: 's4' },
      { op: 'spec', plot: 's4', spec: 'machine_cannon' },
      { op: 'upgrade', plot: 's4' },
    ]);
    assert.equal(shadowmireResult.status, 'victory', `Expected Shadowmire victory, got ${shadowmireResult.status} on W${shadowmireResult.currentWave}`);
    assert.equal(shadowmireResult.currentWave, 10);

    const citadelResult = runExtendedCampaign('citadel', [
      { op: 'build', plot: 'a6', type: 'archer' },
      { op: 'build', plot: 'a7', type: 'ice' },
      { op: 'build', plot: 'a10', type: 'mage' },
      { op: 'build', plot: 'a11', type: 'archer' },
      { op: 'upgrade', plot: 'a6' },
      { op: 'upgrade', plot: 'a7' },
      { op: 'upgrade', plot: 'a10' },
      { op: 'spec', plot: 'a6', spec: 'multishot' },
      { op: 'upgrade', plot: 'a10' },
      { op: 'upgrade', plot: 'a10' },
      { op: 'upgrade', plot: 'a7' },
      { op: 'upgrade', plot: 'a7' },
      { op: 'build', plot: 'a5', type: 'artillery' },
      { op: 'upgrade', plot: 'a5' },
      { op: 'spec', plot: 'a5', spec: 'tank_cannon' },
      { op: 'upgrade', plot: 'a5' },
      { op: 'upgrade', plot: 'a11' },
      { op: 'spec', plot: 'a11', spec: 'rapid' },
      { op: 'upgrade', plot: 'a11' },
      { op: 'build', plot: 'a8', type: 'archer' },
      { op: 'upgrade', plot: 'a8' },
      { op: 'spec', plot: 'a8', spec: 'rapid' },
      { op: 'upgrade', plot: 'a8' },
      { op: 'build', plot: 'a9', type: 'mage' },
      { op: 'upgrade', plot: 'a9' },
      { op: 'upgrade', plot: 'a9' },
      { op: 'upgrade', plot: 'a9' },
      { op: 'build', plot: 'a4', type: 'archer' },
      { op: 'upgrade', plot: 'a4' },
      { op: 'spec', plot: 'a4', spec: 'rapid' },
      { op: 'upgrade', plot: 'a4' },
      { op: 'build', plot: 'a3', type: 'ice' },
      { op: 'upgrade', plot: 'a3' },
      { op: 'upgrade', plot: 'a3' },
      { op: 'upgrade', plot: 'a3' },
      { op: 'build', plot: 'a12', type: 'archer' },
      { op: 'upgrade', plot: 'a12' },
      { op: 'spec', plot: 'a12', spec: 'rapid' },
      { op: 'upgrade', plot: 'a12' },
      { op: 'build', plot: 'a1', type: 'mage' },
      { op: 'upgrade', plot: 'a1' },
      { op: 'upgrade', plot: 'a1' },
      { op: 'upgrade', plot: 'a1' },
      { op: 'build', plot: 'a2', type: 'artillery' },
      { op: 'upgrade', plot: 'a2' },
      { op: 'spec', plot: 'a2', spec: 'machine_cannon' },
      { op: 'upgrade', plot: 'a2' },
    ]);
    assert.equal(citadelResult.status, 'victory', `Expected Citadel victory, got ${citadelResult.status} on W${citadelResult.currentWave}`);
    assert.equal(citadelResult.currentWave, 10);

    // Anti-trivial check: an under-upgraded defense without Lv4 towers must fall on Obsidian Citadel
    const weakCitadel = runExtendedCampaign('citadel', [
      { op: 'build', plot: 'a6', type: 'archer' },
      { op: 'build', plot: 'a7', type: 'ice' },
      { op: 'build', plot: 'a10', type: 'mage' },
      { op: 'build', plot: 'a11', type: 'archer' },
      { op: 'upgrade', plot: 'a6' },
      { op: 'upgrade', plot: 'a7' },
      { op: 'upgrade', plot: 'a10' },
      { op: 'upgrade', plot: 'a11' },
    ]);
    assert.equal(weakCitadel.status, 'defeat', 'Under-upgraded defense must lose on Obsidian Citadel');
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Sir Gerald slows early leveling yet continues leveling past Lv.5 indefinitely with increasing HP and damage', () => {
  const state = createGameState('highlands', 'normal');
  const prevHp = state.hero.maxHp;
  const prevDmg = state.hero.damage;

  // Early leveling is noticeably slower than before (old Lv.1->2 was 110 XP; now requires 380 XP)
  awardHeroXp(state, 150);
  assert.equal(state.hero.level, 1, '150 XP should no longer instantly level Sir Gerald to Lv.2');

  // Award enough XP to push Sir Gerald well past Lv.5 (e.g. Lv.7+)
  awardHeroXp(state, 12000);
  assert.ok(state.hero.level >= 7, `Expected Sir Gerald level >= 7, got ${state.hero.level}`);
  assert.ok(state.hero.maxHp > prevHp + 400 * STAT_SCALE, 'Sir Gerald maxHp should grow significantly beyond Lv.5');
  assert.ok(state.hero.damage > prevDmg + 40 * STAT_SCALE, 'Sir Gerald damage should grow significantly beyond Lv.5');
  assert.ok(state.hero.xpToNext > 0, 'Sir Gerald should always have a next level XP target');

  const hpAtCur = state.hero.maxHp;
  const dmgAtCur = state.hero.damage;
  const curLv = state.hero.level;
  awardHeroXp(state, state.hero.xpToNext);
  assert.equal(state.hero.level, curLv + 1, 'Sir Gerald should level up again');
  assert.ok(state.hero.maxHp > hpAtCur, 'HP must increase on every level up');
  assert.ok(state.hero.damage > dmgAtCur, 'Damage must increase on every level up');
});

test('Ice Tower Frost Nova scales 7s->6s->5s CD, freezes enemies on the spot then slows, and bounces Frost Bolt 1->3->5', () => {
  setSimulationRng(() => 0.9);
  try {
    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 2000;

    const plot = getMapDef('highlands').plots[0];
    const ice = buildTower(state, plot.id, 'ice')!;
    const lane = getMapLanes('highlands')[0];
    const near = closestPointOnPath(lane, plot.x, plot.y);

    const orc = spawnEnemy(state, 'orc');
    orc.pathDistance = near.distance;
    orc.x = near.x;
    orc.y = near.y;

    ice.cooldown = 0;
    ice.secondaryCooldown = 0;
    stepSimulation(state, 0.05);

    // 1. Verify standardized 7s Lv.1 Nova cooldown AND Lv.1 fires Frost Bolt immediately
    assert.ok(Math.abs(ice.maxCooldown - 7.0) < 0.01, `Expected 7s Lv.1 Nova cooldown, got ${ice.maxCooldown}`);
    assert.equal(state.projectiles.filter((p) => p.kind === 'icicle').length, 1, 'Lv.1 Ice Tower must fire Frost Bolt alongside Frost Nova');

    // 2. Verify frozen on the spot (zero movement while frozen!)
    assert.ok(orc.freezeTimer > 1.3, `Expected ~1.4s freeze, got ${orc.freezeTimer}`);
    const distFrozenStart = orc.pathDistance;
    for (let i = 0; i < 20; i++) {
      stepSimulation(state, 0.05); // +1.0s (still frozen!)
    }
    assert.equal(orc.pathDistance, distFrozenStart, 'Frozen enemy must not move at all during freeze');

    // 3. After freeze ends, enemy resumes moving BUT is slowed!
    for (let i = 0; i < 15; i++) {
      stepSimulation(state, 0.05); // +0.75s -> freeze ends, slow active
    }
    assert.equal(orc.freezeTimer, 0, 'Freeze should have ended');
    assert.ok(orc.slowTimer > 0 && orc.slowFactor > 0.3, 'Slow should persist after freeze expires');
    assert.ok(orc.pathDistance > distFrozenStart, 'Enemy should resume moving slowly after freeze wears off');

    // 4. Standardized Lv.2 (6s CD) -> Lv.3 (5s CD, bounces to 3) -> Lv.4 (5s CD, +2 bounces = 5 total)
    assert.equal(upgradeTower(state, ice.id), true);
    assert.equal(getTowerStats(ice).spellCooldown, 6.0);
    assert.equal(upgradeTower(state, ice.id), true);
    assert.equal(getTowerStats(ice).spellCooldown, 5.0);
    assert.equal(getTowerStats(ice).bounceCount, 2, 'Lv.3 Ice Tower Frost Bolt must bounce to 3 enemies total');
    assert.equal(upgradeTower(state, ice.id), true);
    assert.equal(getTowerStats(ice).bounceCount, 4, 'Lv.4 Ice Tower Frost Bolt must jump +2 more enemies (5 total)');
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Mage Lightning has 10% stun chance and halts stunned enemies', () => {
  setSimulationRng(() => 0.05); // < 0.10 -> triggers 10% stun
  try {
    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 2000;

    const plot = getMapDef('highlands').plots[0];
    const mage = buildTower(state, plot.id, 'mage')!;
    const lane = getMapLanes('highlands')[0];
    const near = closestPointOnPath(lane, plot.x, plot.y);

    const troll = spawnEnemy(state, 'troll');
    troll.pathDistance = near.distance;
    troll.x = near.x;
    troll.y = near.y;

    mage.cooldown = 0;
    stepSimulation(state, 0.05);
    const events = drainEvents(state);
    assert.ok(events.some((ev) => ev.type === 'enemy_stunned'), 'Lightning should emit enemy_stunned when 10% stun procs');
    assert.ok(troll.stunTimer > 0, 'Enemy should have active stunTimer');

    const distStunned = troll.pathDistance;
    stepSimulation(state, 0.1);
    assert.equal(troll.pathDistance, distStunned, 'Stunned enemy must not advance along the road');
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Fire Tower branches at Lv.3 into Explosion Cannon or 3-Head Tri-Hydra, and Artillery branches into Machine Cannon or Tank Cannon', () => {
  setSimulationRng(() => 0.9);
  try {
    assert.equal(ARTILLERY_SPECIALIZATIONS.machine_cannon.name, 'Machine Cannon');
    assert.equal(ARTILLERY_SPECIALIZATIONS.tank_cannon.name, 'Siege Tank Cannon');

    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 4000;

    const plots = getMapDef('highlands').plots;
    const lane = getMapLanes('highlands')[0];

    // 1. Fire Lv.1-2 -> Lv.3 Explosion Cannon (AoE Fireblast + 4s burn damage)
    const h1 = buildTower(state, plots[0].id, 'hydra')!;
    assert.equal(getTowerStats(h1).burnDuration, 3.0, 'Lv.1 Fire must burn for 3 seconds');
    assert.equal(upgradeTower(state, h1.id), true);
    assert.equal(canSpecializeTower(h1), true);
    assert.equal(specializeHydraTower(state, h1.id, 'fireblast'), true);
    assert.equal(h1.level, 3);
    assert.equal(h1.specialization, 'fireblast');
    assert.equal(getTowerStats(h1).burnDuration, 4.0, 'Lv.3 Fire must scale burn to 4 seconds');
    assert.equal(upgradeTower(state, h1.id), true); // Lv.4 -> 5s burn!
    assert.equal(getTowerStats(h1).burnDuration, 5.0, 'Lv.4+ Fire must scale burn to 5 seconds');

    const near0 = closestPointOnPath(lane, plots[0].x, plots[0].y);
    const group = Array.from({ length: 3 }, (_, i) => {
      const o = spawnEnemy(state, 'orc');
      o.pathDistance = near0.distance + i * 20;
      o.x = near0.x + i * 20;
      o.y = near0.y;
      return o;
    });

    h1.cooldown = 0;
    h1.secondaryCooldown = 99;
    stepSimulation(state, 0.02);
    const fireblastProj = state.projectiles.find((p) => p.kind === 'fireball' && p.variant === 'fireblast');
    assert.ok(fireblastProj, 'Explosion Cannon should spit a fireblast fireball');

    for (let i = 0; i < 30; i++) {
      stepSimulation(state, 0.05);
      if (state.burnZones.length > 0) break;
    }
    assert.ok(state.burnZones.length >= 1, 'Explosion impact should leave a scorching lava burn zone');
    assert.ok(group.every((o) => o.hp < o.maxHp && o.burnTimer >= 4.0 && o.burnDps > 0), 'Explosion AoE should damage & apply 5s direct burn to all clustered enemies');

    // 2. Fire Lv.3 Tri-Head Hydra -> 3 independent turrets attacking 3 enemies separately
    const s2 = createGameState('highlands', 'normal');
    s2.hero.alive = false;
    s2.hero.respawnTimer = 999;
    s2.gold = 4000;

    const h2 = buildTower(s2, plots[0].id, 'hydra')!;
    upgradeTower(s2, h2.id);
    assert.equal(specializeHydraTower(s2, h2.id, 'tri_hydra'), true);
    assert.equal(h2.level, 3);
    assert.equal(h2.headCooldowns?.length, 3);
    h2.headCooldowns = [0, 0, 0];
    h2.secondaryCooldown = 99;

    for (let i = 0; i < 3; i++) {
      const e = spawnEnemy(s2, 'orc');
      e.pathDistance = near0.distance + i * 26;
      e.x = near0.x + i * 26;
      e.y = near0.y;
    }

    stepSimulation(s2, 0.02);
    const triBalls = s2.projectiles.filter((p) => p.kind === 'fireball' && p.variant === 'tri_hydra');
    assert.equal(triBalls.length, 3, 'Tri-Head Hydra should fire 3 independent fireballs');
    assert.equal(
      new Set(triBalls.map((p) => p.targetEnemyId)).size,
      3,
      'The 3 Hydra turrets should independently target 3 separate enemies',
    );
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Barracks scales from Lv.1 (2 infantry) to Lv.5 (10 lower-damage infantry), respawns fallen troops, cannot attack air, and Dragons breathe fire on infantry', () => {
  setSimulationRng(() => 0.9);
  try {
    // Verify wider lanes & expanded horde wave counts
    assert.ok(ROAD_WIDTH >= 60, `Expected wider ROAD_WIDTH >= 60, got ${ROAD_WIDTH}`);
    const highlandsW1 = getMapWaves('highlands')[0];
    assert.ok(highlandsW1.groups[0].count >= 14, `Expected expanded Wave 1 mob count >= 14, got ${highlandsW1.groups[0].count}`);

    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 3000;

    const plot = getMapDef('highlands').plots[0];
    const barracks = buildTower(state, plot.id, 'barracks')!;
    assert.ok(barracks);
    assert.equal(barracks.level, 1);

    // 1. Lv.1 spawns 2 infantrymen (2x soldiers, reduced per-soldier damage)
    let troops = state.soldiers.filter((s) => s.towerId === barracks.id);
    assert.equal(troops.length, 2, 'Lv.1 Barracks should summon 2 infantrymen');
    const lv1Hp = troops[0].maxHp;
    const lv1Dmg = troops[0].damage;

    // 2. Upgrade Barracks all the way to standardized Lv.5 -> 2/4/6/8/10 infantry phalanx!
    assert.equal(upgradeTower(state, barracks.id), true); // Lv.2 -> 4
    assert.equal(state.soldiers.filter((s) => s.towerId === barracks.id).length, 4);
    assert.equal(upgradeTower(state, barracks.id), true); // Lv.3 -> 6
    assert.equal(state.soldiers.filter((s) => s.towerId === barracks.id).length, 6);
    assert.equal(upgradeTower(state, barracks.id), true); // Lv.4 -> 8
    assert.equal(state.soldiers.filter((s) => s.towerId === barracks.id).length, 8);
    const lv4Stats = getTowerStats(barracks);
    assert.equal(upgradeTower(state, barracks.id), true); // Lv.5 -> Imperial Vanguard (10 elite troops + Royal Charge Ultimate)
    assert.equal(barracks.level, 5);
    const lv5Stats = getTowerStats(barracks);
    assert.ok((getUpgradeCost(barracks) ?? 0) > lv5Stats.cost * 1.5, 'Barracks Lv.5 should expose expensive Lv.6+ Overcharge upgrade');
    assert.ok((lv5Stats.soldierDamage ?? 0) > (lv4Stats.soldierDamage ?? 0), 'Barracks Lv.5 should increase infantry damage');
    assert.ok((lv5Stats.soldierAttackRate ?? 0) > (lv4Stats.soldierAttackRate ?? 0), 'Barracks Lv.5 should increase attack speed');
    assert.ok((lv5Stats.critChance ?? 0) > (lv4Stats.critChance ?? 0), 'Barracks Lv.5 should increase crit rate');

    troops = state.soldiers.filter((s) => s.towerId === barracks.id);
    assert.equal(troops.length, 10, 'Lv.5 Barracks should summon 10 elite infantrymen');
    assert.ok(troops[0].maxHp > lv1Hp * 3, 'Lv.5 infantry should be far tougher than Lv.1');
    assert.ok(troops[0].damage > lv1Dmg * 3, 'Lv.5 infantry should hit far harder than Lv.1');

    // 3. Barracks Rally Flag moves troops to new rally point across its doubled rally range (330..480px)
    assert.equal(TOWER_DEFS.barracks.levels[0].range, 330, 'Lv.1 Barracks rally range should be 330px (2x)');
    assert.equal(lv5Stats.range, 480, 'Lv.5 Barracks rally range should be 480px (2x)');
    const farRallyPt = setBarracksRally(state, barracks.id, barracks.x + 420, barracks.y);
    assert.ok(farRallyPt);
    assert.ok(
      Math.hypot(barracks.rallyX! - (barracks.x + 420), barracks.rallyY! - barracks.y) < 1,
      'Lv.6 Barracks should be able to rally soldiers 420px away',
    );
    const rallyPt = setBarracksRally(state, barracks.id, barracks.x + 60, barracks.y);
    assert.ok(rallyPt);
    assert.ok(Math.hypot(barracks.rallyX! - (barracks.x + 60), barracks.rallyY! - barracks.y) < 1);

    // 4. Barracks infantry CANNOT attack air units (no melee block AND no anti-air projectiles!)
    const bat = spawnEnemy(state, 'bat');
    bat.x = troops[0].x;
    bat.y = troops[0].y;
    const batHpBefore = bat.hp;
    for (let i = 0; i < 6; i++) {
      stepSimulation(state, 0.05);
    }
    assert.equal(bat.hp, batHpBefore, 'Barracks infantry must NOT damage flying units');
    assert.equal(state.projectiles.length, 0, 'Barracks infantry must NOT fire anti-air spears');

    // 5. Dragon breathes fire onto infantry, damaging and killing them, and Barracks respawns fallen troops!
    const dragon = spawnEnemy(state, 'dragon');
    dragon.x = troops[0].x;
    dragon.y = troops[0].y;
    dragon.rangedAttackCooldown = 0;
    troops[0].hp = 15; // low HP so dragon breath kills this infantryman!

    drainEvents(state);
    stepSimulation(state, 0.05);
    const events = drainEvents(state);
    assert.ok(events.some((ev) => ev.type === 'dragon_breath'), 'Dragon should breathe fire onto infantry');
    assert.ok(
      state.soldiers.filter((s) => s.towerId === barracks.id).length < 10,
      'Dragon fire breath should kill weakened infantryman',
    );
    assert.ok(
      (barracks.respawnTimers ?? []).some((t) => t > 0),
      'Barracks should start respawn timer when an infantryman dies',
    );

    // Move dragon away and advance 9 seconds -> Barracks respawns the fallen infantryman back up to 10!
    state.enemies = [];
    for (let i = 0; i < 180; i++) {
      stepSimulation(state, 0.05);
    }
    assert.equal(
      state.soldiers.filter((s) => s.towerId === barracks.id).length,
      10,
      'Barracks should respawn fallen infantry back up to max count after respawn timer',
    );
  } finally {
    setSimulationRng(() => Math.random());
  }
});


test('100x stat scaling with variance, +1 tower upgrade level (speed/damage/crit), and Archer Lv.5 Knockback Windblast', () => {
  setSimulationRng(() => 0.5);
  try {
    // 1. Verify 100x scaling & ±8% damage variance spread
    assert.equal(STAT_SCALE, 100);
    assert.ok(ENEMY_DEFS.goblin.maxHp >= 3000, `Expected 100x Goblin HP >= 3000, got ${ENEMY_DEFS.goblin.maxHp}`);
    assert.ok(TOWER_DEFS.archer.levels[0].damage >= 1000, 'Expected 100x Archer damage >= 1000');
    const lowRoll = rollDamageVariance(10000, () => 0);
    const highRoll = rollDamageVariance(10000, () => 1);
    assert.equal(lowRoll, Math.round(10000 * (1 - DAMAGE_VARIANCE_SPREAD)));
    assert.equal(highRoll, Math.round(10000 * (1 + DAMAGE_VARIANCE_SPREAD)));
    assert.ok(highRoll > lowRoll, '100x damage numbers should show crisp variance');

    // 2. Verify +1 upgrade level across specialized Archer (Lv.5), Hydra (Lv.5), Mage (Lv.5), Artillery (Lv.5)
    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 10000;

    const plots = getMapDef('highlands').plots;
    const archer = buildTower(state, plots[0].id, 'archer')!;
    upgradeTower(state, archer.id); // Lv.2
    assert.equal(specializeArcherTower(state, archer.id, 'multishot'), true); // Lv.3
    assert.equal(upgradeTower(state, archer.id), true); // Lv.4
    const aLv4 = getTowerStats(archer);
    assert.ok(getNextTowerStats(archer), 'Lv.4 specialized Archer should expose Lv.5 next stats');
    assert.equal(upgradeTower(state, archer.id), true, 'Lv.4 specialized Archer should upgrade to Lv.5');
    assert.equal(archer.level, 5);
    const aLv5 = getTowerStats(archer);
    assert.ok((getUpgradeCost(archer) ?? 0) > aLv5.cost * 1.5, 'Lv.5 Archer should expose expensive Lv.6+ Overcharge upgrade');
    assert.ok(aLv5.damage > aLv4.damage, 'Archer Lv.5 should increase damage');
    assert.ok(aLv5.fireRate > aLv4.fireRate, 'Archer Lv.5 should increase attack speed');
    assert.ok((aLv5.critChance ?? 0) > (aLv4.critChance ?? 0), 'Archer Lv.5 should increase critical rate');
    assert.equal(aLv5.knockbackCooldown, 5.0);
    assert.equal(aLv5.knockbackMaxTargets, 6);

    const hydra = buildTower(state, plots[1].id, 'hydra')!;
    upgradeTower(state, hydra.id); // Lv.2
    assert.equal(specializeHydraTower(state, hydra.id, 'tri_hydra'), true); // Lv.3
    assert.equal(upgradeTower(state, hydra.id), true); // Lv.4
    const hLv4 = getTowerStats(hydra);
    assert.equal(upgradeTower(state, hydra.id), true, 'Lv.4 specialized Hydra should upgrade to Lv.5');
    assert.equal(hydra.level, 5);
    const hLv5 = getTowerStats(hydra);
    assert.ok((getUpgradeCost(hydra) ?? 0) > hLv5.cost * 1.5, 'Lv.5 Hydra should expose expensive Lv.6+ Overcharge upgrade');
    assert.ok(hLv5.damage > hLv4.damage && hLv5.fireRate > hLv4.fireRate && (hLv5.critChance ?? 0) > (hLv4.critChance ?? 0));

    // 3. Verify Archer Lv.5 Knockback Windblast: standardized 5s cooldown, pushes up to 6 enemies back along the lane!
    const lane = getMapLanes('highlands')[0];
    const near = closestPointOnPath(lane, plots[0].x, plots[0].y);
    const orcs = Array.from({ length: 7 }, (_, i) => {
      const o = spawnEnemy(state, 'orc');
      o.pathDistance = Math.max(160, near.distance) + i * 10;
      o.x = near.x + (i - 3) * 10;
      o.y = near.y;
      return o;
    });
    const beforeDists = orcs.map((o) => o.pathDistance);

    archer.cooldown = 5; // prevent normal arrows interfering
    archer.secondaryCooldown = 0; // trigger Knockback Windblast immediately
    archer.ultimateCooldown = 99;
    hydra.headCooldowns = [99, 99, 99];
    hydra.secondaryCooldown = 99;
    hydra.ultimateCooldown = 99;
    drainEvents(state);
    stepSimulation(state, 0.02);

    const events = drainEvents(state);
    const wb = events.find((ev) => ev.type === 'archer_windblast');
    assert.ok(wb && wb.type === 'archer_windblast', 'Archer Lv.5 should emit archer_windblast event');
    assert.equal(wb.pushedTargets.length, 6, 'Windblast at Lv.5 should push at most 6 enemies');
    assert.ok(Math.abs(archer.secondaryCooldown - 5.0) < 0.05, `Windblast cooldown should reset to 5s, got ${archer.secondaryCooldown}`);

    // The 6 furthest-along enemies should have been pushed back significantly along the spline!
    const pushedCount = orcs.filter((o, idx) => o.pathDistance < beforeDists[idx] - 75).length;
    assert.equal(pushedCount, 6, 'Exactly 6 enemies should be knocked back along their lane');
  } finally {
    setSimulationRng(() => Math.random());
  }
});


test('Standardized Lv.1-5 towers have secondary skills (7s->6s->5s CD; Artillery 5s Catapult), Archer & Artillery outrange Mage/Hydra/Ice, and all maps have >=15 plots', () => {
  setSimulationRng(() => 0.5);
  try {
    // 1. Expanded build plots across all 7 maps with clean inter-plot spacing
    for (const mapId of MAP_ORDER) {
      const def = getMapDef(mapId);
      assert.ok(def.plots.length >= 15, `Expected >= 15 build plots on ${mapId}, got ${def.plots.length}`);
      for (let i = 0; i < def.plots.length; i++) {
        for (let j = i + 1; j < def.plots.length; j++) {
          const d = Math.hypot(def.plots[i].x - def.plots[j].x, def.plots[i].y - def.plots[j].y);
          assert.ok(d >= 64, `Plots ${def.plots[i].id} and ${def.plots[j].id} on ${mapId} are too close (${Math.round(d)}px)`);
        }
      }
    }

    // 2. Strict range hierarchy: Archer & Artillery > Mage, Fire, Ice at every tier (Lv.1-5)!
    for (let lv = 0; lv < 2; lv++) {
      const archerR = TOWER_DEFS.archer.levels[lv].range;
      const artR = TOWER_DEFS.artillery.levels[lv].range;
      const mageR = TOWER_DEFS.mage.levels[lv].range;
      const hydraR = TOWER_DEFS.hydra.levels[lv].range;
      const iceR = TOWER_DEFS.ice.levels[lv].range;
      assert.ok(archerR > mageR && archerR > hydraR && archerR > iceR, `Lv.${lv + 1} Archer must outrange Mage/Fire/Ice`);
      assert.ok(artR > mageR && artR > hydraR && artR > iceR, `Lv.${lv + 1} Artillery must outrange Mage/Fire/Ice`);
      assert.ok((TOWER_DEFS.artillery.levels[lv].secondaryRange ?? 0) > archerR, `Lv.${lv + 1} Artillery Catapult must outrange Archer`);
    }
    const aLv4R = ARTILLERY_SPECIALIZATIONS.tank_cannon.lv4Stats.range;
    assert.ok(aLv4R > TOWER_DEFS.mage.levels[3].range + 100, 'Lv.4 Artillery should far outrange Lv.4 Mage');
    assert.ok(aLv4R > TOWER_DEFS.ice.levels[3].range + 100, 'Lv.4 Artillery should far outrange Lv.4 Ice');

    // 3. Rebalanced Mage audit: Lv.4 Archer Rapid single-target DPS strictly exceeds Lv.4 Mage single-target DPS!
    const mageLv4 = TOWER_DEFS.mage.levels[3];
    const mageStDps = mageLv4.damage * mageLv4.fireRate;
    const state = createGameState('highlands', 'normal');
    state.hero.alive = false;
    state.hero.respawnTimer = 999;
    state.gold = 20000;
    const plots = getMapDef('highlands').plots;
    const lane = getMapLanes('highlands')[0];

    // Build all 6 tower types & verify Lv.1 (7s; Art 5s) -> Lv.2 (6s; Art 4.5s) -> Lv.3-4 (5s; Art 4.5s) secondary skills!
    const archer = buildTower(state, plots[0].id, 'archer')!;
    assert.equal(getTowerStats(archer).spellCooldown, 7.0);
    upgradeTower(state, archer.id);
    assert.equal(getTowerStats(archer).spellCooldown, 6.0);
    assert.equal(specializeArcherTower(state, archer.id, 'rapid'), true);
    assert.equal(getTowerStats(archer).spellCooldown, 5.0);
    assert.equal(upgradeTower(state, archer.id), true);
    const archerLv4 = getTowerStats(archer);
    assert.ok(
      archerLv4.damage * archerLv4.fireRate > mageStDps,
      'Lv.4 Rapid Crossbow single-target DPS should outpace Lv.4 Mage primary DPS on unarmored targets',
    );
    assert.ok(archerLv4.range > mageLv4.range + 100, 'Lv.4 Archer must vastly outrange Lv.4 Mage');

    const mage = buildTower(state, plots[1].id, 'mage')!;
    assert.equal(getTowerStats(mage).spellCooldown, 7.0);
    upgradeTower(state, mage.id);
    assert.equal(getTowerStats(mage).spellCooldown, 6.0);
    upgradeTower(state, mage.id);
    assert.equal(getTowerStats(mage).spellCooldown, 5.0);
    upgradeTower(state, mage.id);

    const art = buildTower(state, plots[2].id, 'artillery')!;
    assert.equal(getTowerStats(art).spellCooldown, 5.0, 'Artillery Lv.1 Long-Range Catapult must have 5s cooldown');
    upgradeTower(state, art.id);
    assert.equal(specializeArtilleryTower(state, art.id, 'tank_cannon'), true);
    upgradeTower(state, art.id);

    const hydra = buildTower(state, plots[3].id, 'hydra')!;
    assert.equal(getTowerStats(hydra).spellCooldown, 7.0);
    upgradeTower(state, hydra.id);
    assert.equal(getTowerStats(hydra).spellCooldown, 6.0);
    assert.equal(specializeHydraTower(state, hydra.id, 'fireblast'), true);
    assert.equal(getTowerStats(hydra).spellCooldown, 5.0);
    upgradeTower(state, hydra.id);

    const ice = buildTower(state, plots[4].id, 'ice')!;
    upgradeTower(state, ice.id);
    upgradeTower(state, ice.id);
    upgradeTower(state, ice.id);

    const barracks = buildTower(state, plots[5].id, 'barracks')!;
    assert.equal(getTowerStats(barracks).spellCooldown, 7.0);
    upgradeTower(state, barracks.id);
    assert.equal(getTowerStats(barracks).spellCooldown, 6.0);
    upgradeTower(state, barracks.id);
    assert.equal(getTowerStats(barracks).spellCooldown, 5.0);
    upgradeTower(state, barracks.id);

    // Place a sturdy target near each tower and fire all 6 standardized Secondary Skills!
    for (const t of [archer, mage, art, hydra, ice, barracks]) {
      const near = closestPointOnPath(lane, t.x, t.y);
      const troll = spawnEnemy(state, 'troll');
      troll.pathDistance = Math.max(150, near.distance);
      troll.x = t.type === 'barracks' ? (t.rallyX ?? near.x) : near.x;
      troll.y = t.type === 'barracks' ? (t.rallyY ?? near.y) : near.y;
      t.cooldown = t.type === 'ice' ? 0 : 99;
      t.secondaryCooldown = 0;
    }

    drainEvents(state);
    stepSimulation(state, 0.02);
    const events = drainEvents(state);

    assert.ok(events.some((e) => e.type === 'archer_windblast'), 'Lv.4 Archer must cast Windblast');
    assert.ok(events.some((e) => e.type === 'frost_nova'), 'Lv.4 Ice must cast Frost Nova');
    assert.ok(events.some((e) => e.type === 'mage_thunder_spear'), 'Lv.4 Mage must cast Thunder Spear');
    assert.ok(state.projectiles.some((p) => p.kind === 'shell' && p.variant === 'catapult'), 'Lv.4 Artillery must fire Long-Range Catapult');
    assert.ok(events.some((e) => e.type === 'hydra_inferno_nova'), 'Lv.4 Fire must cast Flame Burst');
    assert.ok(events.some((e) => e.type === 'barracks_warhorn'), 'Lv.4 Barracks must cast Warhorn Rally');

    // Verify Barracks Warhorn Rally applied the fury buff to its squad
    const buffedSoldiers = state.soldiers.filter((s) => s.towerId === barracks.id && (s.buffTimer ?? 0) > 3);
    assert.equal(buffedSoldiers.length, 8, 'Lv.4 Barracks Warhorn Rally must buff all 8 Paladins');
  } finally {
    setSimulationRng(() => Math.random());
  }
});


test('Hero tuning (scaling crit, Radiant Cleave heal), 3-Hero Roster (Gerald/Lyra/Aldric), and Post-Battle Damage Breakdown tracking', () => {
  setSimulationRng(() => 0.5);
  try {
    // 1. Sir Gerald Hero Tuning: progressive crit scaling + Radiant Cleave self-heal
    const sGerald = createGameState('highlands', 'normal', 'gerald');
    const lv1Crit = sGerald.hero.critChance;
    awardHeroXp(sGerald, 4000);
    assert.ok(sGerald.hero.level >= 4, `Expected Sir Gerald >= Lv.4, got ${sGerald.hero.level}`);
    assert.ok(sGerald.hero.critChance > lv1Crit + 0.08, 'Hero critChance must scale up with levels');
    assert.ok(sGerald.hero.maxHp >= 70000, 'Tuned Sir Gerald Lv.4+ HP should be >= 70,000');

    const lane = getMapLanes('highlands')[0];
    const pt = lane.waypoints[25];
    const near = closestPointOnPath(lane, pt.x, pt.y);
    sGerald.hero.x = pt.x;
    sGerald.hero.y = pt.y;
    sGerald.hero.rallyX = pt.x;
    sGerald.hero.rallyY = pt.y;
    sGerald.hero.hp = Math.round(sGerald.hero.maxHp * 0.5);
    sGerald.hero.cleaveCooldown = 0;

    const orc = spawnEnemy(sGerald, 'orc');
    orc.pathDistance = near.distance;
    orc.x = pt.x + 12;
    orc.y = pt.y;

    const hpBeforeCleave = sGerald.hero.hp;
    stepSimulation(sGerald, 0.04);
    assert.ok(sGerald.hero.hp > hpBeforeCleave + 5000, 'Radiant Cleave must heal Sir Gerald for 15% max HP on hit');
    assert.ok(sGerald.damageStats.hero > 0, 'Hero damage must be recorded in damageStats.hero');

    // 2. Lyra (Sylvan Ranger): ranged longbow, Rain of Arrows, Twin Bow & weapon validation
    const sLyra = createGameState('highlands', 'normal', 'lyra');
    assert.equal(sLyra.hero.heroId, 'lyra');
    assert.ok(sLyra.hero.attackRange >= 280, 'Lyra must have long sniper range');
    sLyra.hero.level = 3;
    assert.equal(chooseHeroWeapon(sLyra, 'greatsword'), false, 'Lyra cannot equip Sir Gerald weapons');
    assert.equal(chooseHeroWeapon(sLyra, 'twin_bow'), true, 'Lyra should equip Twin Longbow at Lv.3');

    sLyra.hero.x = pt.x;
    sLyra.hero.y = pt.y;
    sLyra.hero.rallyX = pt.x;
    sLyra.hero.rallyY = pt.y;
    sLyra.hero.cleaveCooldown = 0;
    sLyra.hero.attackCooldown = 0;
    for (let i = 0; i < 2; i++) {
      const f = spawnEnemy(sLyra, 'dragon');
      f.pathDistance = near.distance + i * 24;
      f.x = pt.x + 140 + i * 16;
      f.y = pt.y;
    }
    drainEvents(sLyra);
    stepSimulation(sLyra, 0.04);
    const lyraEvents = drainEvents(sLyra);
    assert.ok(lyraEvents.some((e) => e.type === 'hero_arrow_rain'), 'Lyra should cast Rain of Arrows');
    sLyra.hero.attackCooldown = 0;
    sLyra.hero.cleaveCooldown = 99;
    stepSimulation(sLyra, 0.04);
    assert.equal(
      sLyra.projectiles.filter((p) => p.kind === 'arrow' && p.source === 'hero').length,
      2,
      'Twin Longbow Lyra must fire 2 simultaneous arrows',
    );

    // 3. Kage (Ninja): 2x Warrior speed & attack rate, Dual Katana 6-hit Savage Blow + 6s Explosion, Claw Knives->Blue Stars + 6s Spear, Lv6-10 Shadow Partner!
    assert.equal(HERO_ROSTER.ninja.moveSpeed, HERO_ROSTER.gerald.moveSpeed * 2, 'Ninja must move 2x faster than Warrior');
    assert.equal(HERO_ROSTER.ninja.attackRate, HERO_ROSTER.gerald.attackRate * 2, 'Ninja must attack 2x faster than Warrior');
    assert.equal(getShadowPartnerMult(5), 0);
    assert.equal(getShadowPartnerMult(6), 0.6);
    assert.equal(getShadowPartnerMult(7), 0.65);
    assert.equal(getShadowPartnerMult(8), 0.7);
    assert.equal(getShadowPartnerMult(9), 0.8);
    assert.equal(getShadowPartnerMult(10), 0.9);

    // 3a. Ninja Dual Katana: 6-hit consecutive Savage Blow + 6s Shadow Explosion AOE
    const sKatana = createGameState('highlands', 'normal', 'ninja');
    sKatana.hero.level = 3;
    assert.equal(chooseHeroWeapon(sKatana, 'dual_katana'), true);
    sKatana.hero.x = pt.x;
    sKatana.hero.y = pt.y;
    sKatana.hero.rallyX = pt.x;
    sKatana.hero.rallyY = pt.y;
    sKatana.hero.cleaveCooldown = 99;
    sKatana.hero.attackCooldown = 0;

    const kTroll = spawnEnemy(sKatana, 'troll');
    kTroll.pathDistance = near.distance;
    kTroll.x = pt.x + 14;
    kTroll.y = pt.y;
    drainEvents(sKatana);
    const katEvs = [];
    for (let i = 0; i < 12; i++) {
      stepSimulation(sKatana, 0.04);
      katEvs.push(...drainEvents(sKatana));
    }
    assert.equal(katEvs.filter((e) => e.type === 'hero_savage_slash').length, 6, 'Dual Katana Savage Blow must hit 6 consecutive times');
    const savageDmgEvs = katEvs.filter((e) => e.type === 'damage_dealt' && e.enemyId === kTroll.id);
    assert.ok(savageDmgEvs.length >= 6, 'Damage events must include enemyId for per-target 8-layer MapleStory damage stacking');

    sKatana.hero.cleaveCooldown = 0;
    drainEvents(sKatana);
    stepSimulation(sKatana, 0.04);
    assert.ok(drainEvents(sKatana).some((e) => e.type === 'hero_ninja_explosion'), 'Dual Katana 6s skill must trigger AOE Explosion');

    // 3b. Ninja Claw: Throwing Knives at Lv.3 -> Blue Throwing Stars + Shadow Partner at Lv.6, plus 6s Giant Piercing Spear!
    const sClaw = createGameState('highlands', 'normal', 'ninja');
    sClaw.hero.level = 3;
    assert.equal(chooseHeroWeapon(sClaw, 'claw'), true);
    sClaw.hero.x = pt.x;
    sClaw.hero.y = pt.y;
    sClaw.hero.rallyX = pt.x;
    sClaw.hero.rallyY = pt.y;
    sClaw.hero.cleaveCooldown = 99;
    sClaw.hero.attackCooldown = 0;

    const knight = spawnEnemy(sClaw, 'knight');
    knight.pathDistance = near.distance;
    knight.x = pt.x + 120;
    knight.y = pt.y;
    stepSimulation(sClaw, 0.04);
    assert.equal(sClaw.projectiles.some((p) => p.kind === 'shuriken' && p.variant === 'knife'), true, 'Lv.3 Claw should throw Throwing Knives');

    // Upgrade to Lv.6 -> Blue Throwing Stars + Shadow Partner star + 6s Piercing Spear!
    sClaw.projectiles = [];
    sClaw.hero.level = 6;
    sClaw.hero.attackCooldown = 0;
    stepSimulation(sClaw, 0.04);
    assert.equal(sClaw.projectiles.some((p) => p.kind === 'shuriken' && p.variant === 'blue_star'), true, 'Lv.6 Claw should upgrade to Blue Throwing Stars');
    assert.equal(sClaw.projectiles.some((p) => p.kind === 'shuriken' && p.variant === 'shadow_star'), true, 'Lv.6 Shadow Partner should throw shadow star alongside Ninja');

    sClaw.hero.cleaveCooldown = 0;
    drainEvents(sClaw);
    stepSimulation(sClaw, 0.04);
    const spearEvs = drainEvents(sClaw).filter((e) => e.type === 'hero_ninja_spear');
    assert.equal(spearEvs.length, 2, 'Lv.6 Claw 6s Spear should fire main spear + Shadow Partner spear');

    // 3c. Fire Resist + Bone Juggernaut Split-on-Death + Endless Rampage Mode after Wave 10
    const fireVsDrake = computeDamageAfterArmor(1000, 'fire', ENEMY_DEFS.cinderdrake.armor, 0, ENEMY_DEFS.cinderdrake.fireResist);
    assert.equal(fireVsDrake.resisted, true, 'Cinder Drake should resist Fire damage');
    assert.ok(fireVsDrake.damage < 400, 'Cinder Drake 65% Fire Resist should heavily mitigate fire damage');

    const sRamp = createGameState('highlands', 'normal', 'ninja');
    sRamp.currentWave = 10;
    sRamp.status = 'victory';
    assert.equal(enterRampageMode(sRamp), true, 'Should enter Rampage Mode after Wave 10');
    assert.equal(sRamp.rampageMode, true);
    for (let i = 0; i < 60; i++) stepSimulation(sRamp, 0.05);
    assert.ok(sRamp.enemies.length >= 2, 'Rampage Mode should continuously spawn mixed monsters');
    // 3e. Tower role identity check (Mage & Rapid Archer = high 1v1, Artillery/Fireblast = AoE, Ice = lower raw DPS + strong CC)
    const rapidLv5 = ARCHER_SPECIALIZATIONS.rapid.lv5Stats;
    const mageLv5 = TOWER_DEFS.mage.levels[4];
    const artTankLv5 = ARTILLERY_SPECIALIZATIONS.tank_cannon.lv5Stats;
    const iceLv5 = TOWER_DEFS.ice.levels[4];
    const mage1v1 = mageLv5.damage * mageLv5.fireRate;
    const art1v1 = artTankLv5.damage * artTankLv5.fireRate;
    const ice1v1 = (iceLv5.icicleDamage ?? 0) * (iceLv5.icicleFireRate ?? 0) + iceLv5.damage * iceLv5.fireRate;
    assert.ok(rapidLv5.damage * rapidLv5.fireRate > mage1v1, 'Rapid Crossbow Lv.5 1v1 DPS must excel');
    assert.ok(art1v1 * 4 > mage1v1 * 2.0, 'Artillery Tank Cannon Lv.5 4-mob AoE DPS must outclass Mage primary DPS');
    assert.ok(ice1v1 < mage1v1 * 0.55, 'Ice Lv.5 raw DPS should stay modest while compensating with stronger Freeze/Slow CC');
    assert.ok((iceLv5.freezeDuration ?? 0) >= 2.0 && (iceLv5.slowFactor ?? 0) >= 0.7, 'Ice Lv.5 should deliver strong freeze & slow CC');
    assert.equal(GAME_VERSION, '3.2.0');

    // 3f. Artillery Catapult & Lv.3-5 Cannons have the longest range; Tank Cannon Lv.4 bounces 3x + stuns + burns; Machine Cannon fires 3-shot rotary!
    for (let lv = 0; lv < 2; lv++) {
      assert.ok(
        (TOWER_DEFS.artillery.levels[lv].secondaryRange ?? 0) > TOWER_DEFS.archer.levels[lv].range,
        `Artillery Lv.${lv + 1} Catapult must outrange Archer Lv.${lv + 1}`,
      );
    }
    assert.ok(
      ARTILLERY_SPECIALIZATIONS.tank_cannon.lv4Stats.range > ARCHER_SPECIALIZATIONS.rapid.lv4Stats.range &&
        ARTILLERY_SPECIALIZATIONS.machine_cannon.lv4Stats.range > ARCHER_SPECIALIZATIONS.multishot.lv4Stats.range,
      'Artillery Lv.4 must strictly outrange all Lv.4 Archer branches',
    );
    assert.ok(
      ARTILLERY_SPECIALIZATIONS.tank_cannon.lv5Stats.range > ARCHER_SPECIALIZATIONS.rapid.lv5Stats.range &&
        ARTILLERY_SPECIALIZATIONS.machine_cannon.lv5Stats.range > ARCHER_SPECIALIZATIONS.multishot.lv5Stats.range,
      'Artillery Lv.5 must strictly outrange all Lv.5 Archer branches',
    );

    const sArt = createGameState('highlands', 'normal', 'gerald');
    sArt.hero.alive = false;
    sArt.hero.respawnTimer = 999;
    sArt.gold = 5000;
    const artPlots = getMapDef('highlands').plots;
    const artMachine = buildTower(sArt, artPlots[0].id, 'artillery')!;
    assert.equal(upgradeTower(sArt, artMachine.id), true);
    assert.equal(specializeArtilleryTower(sArt, artMachine.id, 'machine_cannon'), true);
    assert.equal(upgradeTower(sArt, artMachine.id), true); // Lv.4 Machine Cannon -> 3-shot rotary!

    const artTank = buildTower(sArt, artPlots[1].id, 'artillery')!;
    assert.equal(upgradeTower(sArt, artTank.id), true);
    assert.equal(specializeArtilleryTower(sArt, artTank.id, 'tank_cannon'), true);
    assert.equal(upgradeTower(sArt, artTank.id), true); // Lv.4 Heavy Siege Tank -> 3 road bounces + burn + stun!
    assert.equal(getTowerStats(artTank).bounceCount, 3, 'Lv.4 Tank Cannon must jump +2 more bounces (3 total)');

    const artLane = getMapLanes('highlands')[0];
    const artNear = closestPointOnPath(artLane, artPlots[0].x, artPlots[0].y);
    const leadTroll = spawnEnemy(sArt, 'troll');
    const leadPt = samplePath(artLane, artNear.distance + 80);
    leadTroll.pathDistance = artNear.distance + 80;
    leadTroll.x = leadPt.x;
    leadTroll.y = leadPt.y;
    const trailTroll = spawnEnemy(sArt, 'troll');
    const trailPt = samplePath(artLane, artNear.distance + 6);
    trailTroll.pathDistance = artNear.distance + 6;
    trailTroll.x = trailPt.x;
    trailTroll.y = trailPt.y;

    artMachine.cooldown = 0;
    artMachine.secondaryCooldown = 99;
    artTank.cooldown = 0;
    artTank.secondaryCooldown = 99;
    drainEvents(sArt);
    stepSimulation(sArt, 0.02);
    assert.equal(artMachine.burstRemaining, 2, 'Machine Cannon should queue 2 follow-up shots for a 3-shot rotary salvo');

    // Advance so Machine Cannon finishes 3-shot burst AND Tank Cannon impacts + bounces 3x along road + stuns + burns!
    let explosions = 0;
    let sawStun = false;
    for (let i = 0; i < 55; i++) {
      stepSimulation(sArt, 0.04);
      const evs = drainEvents(sArt);
      explosions += evs.filter((e) => e.type === 'explosion').length;
      if (leadTroll.stunTimer > 0 || trailTroll.stunTimer > 0) sawStun = true;
    }
    assert.equal(artMachine.burstRemaining, 0, 'All 3 Machine Cannon shells should have fired');
    assert.ok(explosions >= 7, `Expected >= 7 explosions from 3 Machine rounds + 1 Tank shell + 3 bounces (got ${explosions})`);
    assert.equal(sawStun, true, 'Tank Cannon bouncing shells must stun enemies along the road');
    assert.ok(trailTroll.hp < trailTroll.maxHp, 'Trailing enemy behind primary target should be hit by bouncing AoE shells');
    assert.ok(leadTroll.burnTimer > 0 || trailTroll.burnTimer > 0, 'Tank Cannon shells must inflict burn damage');

    // 3d. Elemental visual state timers (burnTimer, shockTimer) & ice-shatter thaw/kill events
    const sFx = createGameState('highlands', 'normal', 'gerald');
    sFx.hero.alive = false;
    sFx.hero.respawnTimer = 999;
    sFx.gold = 2000;
    const fxPlots = getMapDef('highlands').plots;
    const fxLane = getMapLanes('highlands')[0];
    const fxNear = closestPointOnPath(fxLane, fxPlots[0].x, fxPlots[0].y);

    // Fire sets burnTimer
    const hydraFx = buildTower(sFx, fxPlots[0].id, 'hydra')!;
    const burnMob = spawnEnemy(sFx, 'troll');
    burnMob.pathDistance = fxNear.distance;
    burnMob.x = fxNear.x;
    burnMob.y = fxNear.y;
    hydraFx.cooldown = 0;
    for (let i = 0; i < 15; i++) stepSimulation(sFx, 0.05);
    assert.ok(burnMob.burnTimer > 0, 'Hydra fire damage must set enemy burnTimer for burning VFX');

    // Mage lightning sets shockTimer
    const mageFx = buildTower(sFx, fxPlots[1].id, 'mage')!;
    const fxNear1 = closestPointOnPath(fxLane, fxPlots[1].x, fxPlots[1].y);
    const shockMob = spawnEnemy(sFx, 'troll');
    shockMob.pathDistance = fxNear1.distance;
    shockMob.x = fxNear1.x;
    shockMob.y = fxNear1.y;
    mageFx.cooldown = 0;
    stepSimulation(sFx, 0.05);
    assert.ok(shockMob.shockTimer > 0, 'Mage lightning damage must set enemy shockTimer for electric crackle VFX');

    // Frozen enemy thawing emits enemy_thawed (shattered: false); dying while frozen emits enemy_thawed (shattered: true)
    const thawMob = spawnEnemy(sFx, 'orc');
    thawMob.freezeTimer = 0.04;
    drainEvents(sFx);
    stepSimulation(sFx, 0.05);
    assert.ok(
      drainEvents(sFx).some((e) => e.type === 'enemy_thawed' && !e.shattered),
      'Thawing enemy must emit enemy_thawed (shattered: false)',
    );

    const shatterMob = spawnEnemy(sFx, 'goblin');
    shatterMob.freezeTimer = 1.5;
    shatterMob.hp = 10;
    shatterMob.pathDistance = fxNear1.distance + 50;
    shatterMob.x = fxNear1.x;
    shatterMob.y = fxNear1.y;
    mageFx.cooldown = 0;
    drainEvents(sFx);
    stepSimulation(sFx, 0.05);
    assert.ok(
      drainEvents(sFx).some((e) => e.type === 'enemy_thawed' && e.shattered),
      'Killing a frozen enemy must emit enemy_thawed (shattered: true) for ice-shatter debris',
    );

    // 4. Post-Battle Damage Breakdown tracks distinct tower & spell categories accurately
    const sTrack = createGameState('highlands', 'normal', 'gerald');
    sTrack.hero.alive = false;
    sTrack.hero.respawnTimer = 999;
    sTrack.gold = 2000;
    const plots = getMapDef('highlands').plots;
    const mage = buildTower(sTrack, plots[0].id, 'mage')!;
    const near0 = closestPointOnPath(lane, plots[0].x, plots[0].y);
    const troll = spawnEnemy(sTrack, 'troll');
    troll.pathDistance = near0.distance;
    troll.x = near0.x;
    troll.y = near0.y;
    mage.cooldown = 0;
    stepSimulation(sTrack, 0.05);
    assert.ok(sTrack.damageStats.mage > 0, 'Mage damage must accrue to damageStats.mage');
    assert.equal(sTrack.damageStats.archer, 0, 'Unbuilt Archer should have 0 damage recorded');

    assert.equal(castMeteorStrike(sTrack, troll.x, troll.y), true);
    for (let i = 0; i < 15; i++) {
      stepSimulation(sTrack, 0.05);
    }
    assert.ok(sTrack.damageStats.spells > 0, 'Meteor damage must accrue to damageStats.spells');
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('Random battlefield lootboxes grant gold, attack speed, or damage buffs and drop faster when struggling', () => {
  setSimulationRng(() => 0.5);
  try {
    const state = createGameState('sunken_dunes', 'normal', 'gerald');
    state.currentWave = 4;

    // 1. Calm player (full lives, hero alive, no threats) -> base interval (~42s)
    const calmStruggle = computePlayerStruggleScore(state);
    const calmInterval = getLootboxSpawnInterval(state);
    assert.equal(calmStruggle, 0, 'Full-health calm state should have 0 struggle score');
    assert.ok(calmInterval >= 40, `Expected calm lootbox interval >= 40s, got ${calmInterval}`);

    // 2. Struggling player (low lives + recent leak + hero dead + enemy near castle) -> up to 3x faster drop rate!
    state.lives = 5;
    state.lastLeakTime = state.elapsedTime;
    state.hero.alive = false;
    const lane0 = getMapLanes('sunken_dunes')[0];
    const dangerMob = spawnEnemy(state, 'orc', 0);
    dangerMob.pathDistance = lane0.totalLength * 0.85;
    const highStruggle = computePlayerStruggleScore(state);
    const fastInterval = getLootboxSpawnInterval(state);
    assert.ok(highStruggle >= 0.85, `Expected high struggle score >= 0.85, got ${highStruggle}`);
    assert.ok(fastInterval <= 18, `Expected struggling drop interval <= 18s, got ${fastInterval}`);
    assert.ok(fastInterval < calmInterval * 0.45, 'Struggling players must receive lootboxes more than 2x faster');

    // 3. Spawning lootboxes places them cleanly inside world bounds without overlapping plots
    const goldBox = spawnRandomLootbox(state, 'gold')!;
    assert.ok(goldBox, 'Should spawn a gold lootbox');
    const plots = getMapDef('sunken_dunes').plots;
    for (const p of plots) {
      assert.ok(Math.hypot(goldBox.x - p.x, goldBox.y - p.y) >= 40, 'Lootbox should avoid overlapping build plots');
    }

    // 4. Clicking/collecting gold lootbox grants bonus gold and emits lootbox_opened
    const goldBefore = state.gold;
    drainEvents(state);
    const goldRes = collectLootboxAt(state, goldBox.x + 8, goldBox.y - 6, 40);
    assert.ok(goldRes && goldRes.reward === 'gold' && (goldRes.goldAmount ?? 0) >= 60);
    assert.equal(state.gold, goldBefore + (goldRes!.goldAmount ?? 0));
    assert.ok(drainEvents(state).some((e) => e.type === 'lootbox_opened' && e.reward === 'gold'));

    // 5. Attack speed & damage lootboxes activate timed buffs that accelerate cooldowns & amplify damage
    const spdBox = spawnRandomLootbox(state, 'attack_speed')!;
    const dmgBox = spawnRandomLootbox(state, 'damage')!;
    assert.ok(collectLootbox(state, spdBox.id)?.reward === 'attack_speed');
    assert.ok(collectLootbox(state, dmgBox.id)?.reward === 'damage');
    assert.ok(getLootboxAttackSpeedMult(state) >= 1.19, 'Attack speed lootbox must boost attack speed by +20%');
    assert.ok(getLootboxDamageMult(state) >= 1.21, 'Damage lootbox must boost damage by +22%');

    // Verify actual damage boost applies inside simulation (isolate dummy target)
    state.enemies.length = 0;
    const plot = plots[0];
    const mage = buildTower(state, plot.id, 'mage')!;
    const near = closestPointOnPath(lane0, plot.x, plot.y);
    const dummy = spawnEnemy(state, 'troll', 0);
    dummy.pathDistance = near.distance;
    dummy.x = near.x;
    dummy.y = near.y;
    const baseDmg = getTowerStats(mage).damage;
    const hpBefore = dummy.hp;
    mage.cooldown = 0;
    stepSimulation(state, 0.02);
    const dealt = hpBefore - dummy.hp;
    assert.ok(dealt > baseDmg * 1.12, `Expected lootbox-boosted Mage hit > ${Math.round(baseDmg * 1.12)}, got ${dealt}`);

    // 6. Verify unclicked lootboxes expire cleanly after TTL
    const expBox = spawnRandomLootbox(state, 'gold')!;
    expBox.age = expBox.ttl - 0.02;
    stepSimulation(state, 0.05);
    assert.equal(state.lootboxes.some((b) => b.id === expBox.id), false, 'Expired lootbox should despawn');
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('v3.0.0: Shinobi Lv.5+ Map-Wide Shadow Tempo Aura boosts Crit & Attack Speed for ALL towers including Mages, Fire burns 3s->5s, and all 6 Lv.5 10s Ultimates fire', () => {
  setSimulationRng(() => 0.5);
  try {
    // 1. Shinobi rename & Lv.5+ Map-Wide Shadow Tempo Aura (applies to Mages too!)
    assert.equal(HERO_ROSTER.ninja.name, 'Shinobi');
    assert.equal(getShinobiCritBonus(4), 0);
    assert.ok(getShinobiCritBonus(5) > 0 && getShinobiCritBonus(10) > getShinobiCritBonus(5));
    assert.equal(getShinobiSpeedBonus(4), 0);
    assert.ok(getShinobiSpeedBonus(5) > 0 && getShinobiSpeedBonus(10) > getShinobiSpeedBonus(5));

    const sAura = createGameState('highlands', 'normal', 'ninja');
    assert.equal(sAura.hero.name, 'Shinobi');
    sAura.gold = 20000;
    const plots = getMapDef('highlands').plots;
    const lane = getMapLanes('highlands')[0];

    const mage = buildTower(sAura, plots[0].id, 'mage')!;
    const archer = buildTower(sAura, plots[1].id, 'archer')!;
    assert.equal(isTowerEmpoweredByShinobi(sAura, mage.type), false, 'Shinobi below Lv.5 must not empower towers yet');

    // Level Shinobi to Lv.7 -> auto-casts Shadow Tempo Aura boosting ALL towers including Mages!
    awardHeroXp(sAura, 12000);
    assert.ok(sAura.hero.level >= 7);
    sAura.hero.shadowAuraCooldown = 0;
    drainEvents(sAura);
    stepSimulation(sAura, 0.04);

    assert.ok(
      drainEvents(sAura).some((e) => e.type === 'hero_shinobi_aura'),
      'Shinobi Lv.5+ must emit hero_shinobi_aura when casting Shadow Tempo',
    );
    assert.equal(isTowerEmpoweredByShinobi(sAura, mage.type), true, 'Shinobi Shadow Tempo Aura MUST apply to Mage Towers');
    assert.equal(isTowerEmpoweredByShinobi(sAura, archer.type), true, 'Shinobi Shadow Tempo Aura must apply to Archer Towers');
    assert.ok(getShinobiAuraSpeedMult(sAura) > 1.1, 'Shadow Tempo Aura must increase attack speed');
    assert.ok(getShinobiAuraCritBonus(sAura) > 0.05, 'Shadow Tempo Aura must increase crit rate');

    // Verify Mage attack cooldown actually ticks down faster when empowered by Shinobi!
    mage.cooldown = 1.0;
    mage.secondaryCooldown = 99;
    for (let i = 0; i < 10; i++) stepSimulation(sAura, 0.05);
    assert.ok(
      mage.cooldown < 0.44,
      `Shinobi Aura must speed up Mage cooldown decay (expected < 0.44s left after 0.5s, got ${mage.cooldown.toFixed(2)}s)`,
    );

    // 2. All 6 Lv.5 Ultimates (10s CD): Mage Lightning Storm (3s), Ice Avalanche (1s freeze), Archer Rain of Arrows,
    //    Fire Inferno (map-wide circle + 20 3-chaining firebolts with 5s burn), Artillery Carpet Bombardment, Barracks Royal Charge!
    const sUlt = createGameState('highlands', 'normal', 'gerald');
    sUlt.hero.alive = false;
    sUlt.hero.respawnTimer = 999;
    sUlt.gold = 40000;

    const uMage = buildTower(sUlt, plots[0].id, 'mage')!;
    for (let i = 0; i < 4; i++) assert.equal(upgradeTower(sUlt, uMage.id), true);

    const uIce = buildTower(sUlt, plots[1].id, 'ice')!;
    for (let i = 0; i < 4; i++) assert.equal(upgradeTower(sUlt, uIce.id), true);

    const uArcher = buildTower(sUlt, plots[2].id, 'archer')!;
    assert.equal(upgradeTower(sUlt, uArcher.id), true);
    assert.equal(specializeArcherTower(sUlt, uArcher.id, 'multishot'), true);
    assert.equal(upgradeTower(sUlt, uArcher.id), true);
    assert.equal(upgradeTower(sUlt, uArcher.id), true);

    const uFire = buildTower(sUlt, plots[3].id, 'hydra')!;
    assert.equal(upgradeTower(sUlt, uFire.id), true);
    assert.equal(specializeHydraTower(sUlt, uFire.id, 'fireblast'), true);
    assert.equal(upgradeTower(sUlt, uFire.id), true);
    assert.equal(upgradeTower(sUlt, uFire.id), true);

    const uArt = buildTower(sUlt, plots[4].id, 'artillery')!;
    assert.equal(upgradeTower(sUlt, uArt.id), true);
    assert.equal(specializeArtilleryTower(sUlt, uArt.id, 'tank_cannon'), true);
    assert.equal(upgradeTower(sUlt, uArt.id), true);
    assert.equal(upgradeTower(sUlt, uArt.id), true);

    const uBar = buildTower(sUlt, plots[5].id, 'barracks')!;
    for (let i = 0; i < 4; i++) assert.equal(upgradeTower(sUlt, uBar.id), true);

    const allLv5 = [uMage, uIce, uArcher, uFire, uArt, uBar];
    for (const t of allLv5) {
      assert.equal(t.level, 5, `${t.type} must reach standardized Lv.5`);
      assert.equal(getTowerStats(t).ultimateCooldown, 10.0, `${t.type} Lv.5 Ultimate must have 10s cooldown`);
      // Spawn cluster of tough trolls near each tower
      const near = closestPointOnPath(lane, t.x, t.y);
      for (let k = 0; k < 3; k++) {
        const mob = spawnEnemy(sUlt, 'troll');
        mob.hp = 500000;
        mob.maxHp = 500000;
        mob.pathDistance = Math.max(120, near.distance) + k * 22;
        mob.x = (t.type === 'barracks' ? (t.rallyX ?? near.x) : near.x) + k * 14;
        mob.y = t.type === 'barracks' ? (t.rallyY ?? near.y) : near.y;
      }
      t.cooldown = 99;
      t.secondaryCooldown = 99;
      t.ultimateCooldown = 0;
    }

    drainEvents(sUlt);
    stepSimulation(sUlt, 0.04);
    const castEvs = drainEvents(sUlt);

    assert.ok(castEvs.some((e) => e.type === 'ult_mage_storm'), 'Lv.5 Mage must cast Lightning Storm');
    assert.ok(sUlt.stormZones.length >= 1 && sUlt.stormZones[0].remaining > 2.5, 'Lightning Storm must persist for 3 seconds');
    assert.ok(castEvs.some((e) => e.type === 'ult_ice_avalanche'), 'Lv.5 Ice must cast Avalanche');
    assert.ok(sUlt.avalanches.length >= 1, 'Avalanche must spawn a rolling giant snowball');
    assert.ok(castEvs.some((e) => e.type === 'ult_archer_rain'), 'Lv.5 Archer must cast Rain of Arrows');
    assert.ok(castEvs.some((e) => e.type === 'ult_fire_inferno'), 'Lv.5 Fire must cast Inferno');
    assert.equal(
      sUlt.projectiles.filter((p) => p.variant === 'inferno_bolt').length,
      20,
      'Fire Inferno must unleash exactly 20 chaining firebolts',
    );
    assert.ok(castEvs.some((e) => e.type === 'ult_artillery_bombardment'), 'Lv.5 Artillery must cast Carpet Bombardment');
    assert.ok(castEvs.some((e) => e.type === 'ult_barracks_charge'), 'Lv.5 Barracks must cast Royal Charge');

    // Step 1.2s forward -> verify Lightning Storm continuously strikes, Avalanche freezes for 1s, and Inferno firebolts chain & apply 5s burn!
    let stormBolts = 0;
    let sawAvalancheFreeze = false;
    for (let i = 0; i < 30; i++) {
      stepSimulation(sUlt, 0.04);
      const evs = drainEvents(sUlt);
      stormBolts += evs.filter((e) => e.type === 'ult_mage_storm_bolt').length;
      if (sUlt.enemies.some((e) => e.freezeTimer >= 0.85)) sawAvalancheFreeze = true;
    }
    assert.ok(stormBolts >= 3, `Mage 3s Lightning Storm must continuously fire storm bolts (got ${stormBolts})`);
    assert.equal(sawAvalancheFreeze, true, 'Ice Avalanche snowball must freeze struck enemies for 1s');
    assert.ok(
      sUlt.enemies.some((e) => e.burnTimer >= 3.5 && e.burnDps > 0),
      'Fire Inferno 20 chaining firebolts must inflict 5s burn damage over time',
    );
    assert.equal(HYDRA_SPECIALIZATIONS.fireblast.lv5Stats.burnDuration, 5.0);
  } finally {
    setSimulationRng(() => Math.random());
  }
});

test('v3.1.0: Endless Lv.6+ Overcharge tower upgrades scale gold steeply & boost damage, late-game/Rampage HP scales steeply, and damage_dealt tags hero vs tower source', () => {
  const state = createGameState('highlands', 'normal', 'ninja');
  state.gold = 100000;
  const plots = getMapDef('highlands').plots;
  const lane = getMapLanes('highlands')[0];

  // 1. Upgrade a Mage tower past Lv.5 -> Lv.6 -> Lv.7 -> Lv.8 and verify steep gold + strong damage scaling
  const mage = buildTower(state, plots[0].id, 'mage')!;
  for (let i = 0; i < 4; i++) assert.equal(upgradeTower(state, mage.id), true);
  assert.equal(mage.level, 5);
  const lv5Stats = getTowerStats(mage);
  const lv6Cost = getUpgradeCost(mage);
  assert.ok(lv6Cost !== null && lv6Cost > lv5Stats.cost * 1.5, `Lv.6 Overcharge cost (${lv6Cost}) must be much higher than Lv.5 (${lv5Stats.cost})`);

  assert.equal(upgradeTower(state, mage.id), true);
  assert.equal(mage.level, 6);
  const lv6Stats = getTowerStats(mage);
  assert.ok(lv6Stats.damage > lv5Stats.damage * 1.35, 'Lv.6 Overcharge must significantly increase tower damage');
  assert.ok((lv6Stats.ultimateDamage ?? 0) > (lv5Stats.ultimateDamage ?? 0) * 1.35, 'Lv.6 Overcharge must scale ultimate damage');

  const lv7Cost = getUpgradeCost(mage);
  assert.ok(lv7Cost !== null && lv7Cost > lv6Cost * 1.4, 'Lv.7 cost must escalate steeply above Lv.6');
  assert.equal(upgradeTower(state, mage.id), true);
  assert.equal(upgradeTower(state, mage.id), true);
  assert.equal(mage.level, 8);
  const lv8Stats = getTowerStats(mage);
  assert.ok(lv8Stats.damage > lv5Stats.damage * 2.4, 'Lv.8 Overcharge must deliver huge late-game damage');
  assert.ok(getUpgradeCost(mage) !== null, 'Towers must remain endlessly upgradable past Lv.8');

  // Also check Barracks Lv.6 Overcharge powers up all 10 soldiers cleanly!
  const bar = buildTower(state, plots[1].id, 'barracks')!;
  for (let i = 0; i < 4; i++) assert.equal(upgradeTower(state, bar.id), true);
  const barLv5 = getTowerStats(bar);
  assert.equal(upgradeTower(state, bar.id), true);
  assert.equal(bar.level, 6);
  const barLv6 = getTowerStats(bar);
  assert.ok((barLv6.soldierDamage ?? 0) > (barLv5.soldierDamage ?? 0) * 1.35);
  assert.ok((barLv6.soldierHp ?? 0) > (barLv5.soldierHp ?? 0) * 1.25);

  // 2. Late-game Waves 8-10 and Rampage Mode mob HP & bounties scale steeply!
  assert.equal(getWaveHpMultiplier(8), 3.165);
  assert.equal(getWaveHpMultiplier(9), 6.4);
  assert.ok(getWaveHpMultiplier(10) >= 8.0, `Wave 10 HP mult (${getWaveHpMultiplier(10)}) must be >= 8.0x`);
  assert.ok(getWaveHpMultiplier(13) > getWaveHpMultiplier(10) * 2.5, 'Rampage HP must scale steeply past Wave 10');
  state.currentWave = 10;
  const w10Boss = spawnEnemy(state, 'dragon');
  state.currentWave = 5;
  const w5Boss = spawnEnemy(state, 'dragon');
  assert.ok(w10Boss.maxHp > w5Boss.maxHp * 1.35, 'Wave 10 campaign bosses must have boosted late-game HP');
  assert.ok(w10Boss.bounty > w5Boss.bounty * 1.5, 'Wave 10 enemies must grant higher late-game gold bounties');

  // 3. damage_dealt events tag `source` so Hero hits stack up to 8 layers while tower hits cap at 3 layers
  const near = closestPointOnPath(lane, mage.x, mage.y);
  const target = spawnEnemy(state, 'troll');
  target.hp = 900000;
  target.maxHp = 900000;
  target.pathDistance = near.distance;
  target.x = near.x;
  target.y = near.y;
  state.hero.x = near.x + 12;
  state.hero.y = near.y;
  state.hero.rallyX = near.x + 12;
  state.hero.rallyY = near.y;
  state.hero.attackCooldown = 0;
  mage.cooldown = 0;
  drainEvents(state);
  stepSimulation(state, 0.05);
  const dmgEvents = drainEvents(state).filter((e) => e.type === 'damage_dealt');
  assert.ok(dmgEvents.some((e) => e.source === 'hero'), 'Hero attacks must emit damage_dealt with source="hero"');
  assert.ok(dmgEvents.some((e) => e.source === 'mage'), 'Tower attacks must emit damage_dealt with tower source');
});

test('v3.2: weakest & last targeting modes, 3x sub-stepped speed, and Elemental Tower Combos (Shatter, Thermal Shock, Superconduct)', () => {
  // 1. Weakest & Last targeting modes
  const state = createGameState('highlands', 'normal');
  state.hero.alive = false;
  state.hero.respawnTimer = 999;

  const frontHigh = spawnEnemy(state, 'knight');
  frontHigh.x = 520;
  frontHigh.y = 300;
  frontHigh.pathDistance = 600;

  const midLow = spawnEnemy(state, 'goblin');
  midLow.x = 510;
  midLow.y = 300;
  midLow.hp = 120;
  midLow.pathDistance = 300;

  const rearMid = spawnEnemy(state, 'orc');
  rearMid.x = 500;
  rearMid.y = 300;
  rearMid.pathDistance = 80;

  assert.equal(selectTowerTarget([frontHigh, midLow, rearMid], 510, 300, 200, 'weakest', true)?.id, midLow.id);
  assert.equal(selectTowerTarget([frontHigh, midLow, rearMid], 510, 300, 200, 'last', true)?.id, rearMid.id);

  // 2. 3x speed advances simulation cleanly with sub-stepping
  const speedState = createGameState('highlands', 'normal');
  speedState.hero.alive = false;
  speedState.hero.respawnTimer = 999;
  speedState.speedMultiplier = 3;
  const runner = spawnEnemy(speedState, 'goblin');
  stepSimulation(speedState, 0.05); // 0.15s total simulated across sub-steps
  assert.ok(runner.pathDistance > ENEMY_DEFS.goblin.speed * 0.14, '3x speed should advance ~3x distance per frame');

  // 3. Elemental Combos: Shatter (physical on frozen), Thermal Shock (fire on slowed -> armor shred), Superconduct (mage on slowed -> arc)
  const comboState = createGameState('highlands', 'normal');
  comboState.hero.alive = false;
  comboState.hero.respawnTimer = 999;
  comboState.gold = 5000;
  const plot = getMapDef('highlands').plots[0];

  // Shatter test: Archer hits a frozen Troll
  const archer = buildTower(comboState, plot.id, 'archer')!;
  const frozenTroll = spawnEnemy(comboState, 'troll');
  frozenTroll.x = archer.x + 40;
  frozenTroll.y = archer.y;
  frozenTroll.freezeTimer = 2.0;
  setSimulationRng(() => 0.5);
  for (let i = 0; i < 35; i++) stepSimulation(comboState, 1 / 30);
  const shatterEvents = drainEvents(comboState).filter((ev) => ev.type === 'elemental_combo' && ev.combo === 'shatter');
  assert.ok(shatterEvents.length >= 1, 'Physical hit on frozen enemy should trigger SHATTER combo');

  // Thermal Shock test: Fire hits a chilled Knight and shreds armor
  const thermalState = createGameState('highlands', 'normal');
  thermalState.hero.alive = false;
  thermalState.hero.respawnTimer = 999;
  thermalState.gold = 5000;
  const hydra = buildTower(thermalState, plot.id, 'hydra')!;
  const chilledKnight = spawnEnemy(thermalState, 'knight');
  chilledKnight.x = hydra.x + 45;
  chilledKnight.y = hydra.y;
  chilledKnight.slowTimer = 3.0;
  chilledKnight.slowFactor = 0.4;
  for (let i = 0; i < 45; i++) stepSimulation(thermalState, 1 / 30);
  const thermalEvents = drainEvents(thermalState).filter(
    (ev) => ev.type === 'elemental_combo' && ev.combo === 'thermal_shock',
  );
  assert.ok(thermalEvents.length >= 1, 'Fire hit on chilled enemy should trigger THERMAL SHOCK combo');
  assert.ok((chilledKnight.armorShredTimer ?? 0) > 0, 'Thermal Shock should apply temporary armor shred');

  // Superconduct test: Mage hits chilled Troll near another enemy -> bonus conductive arc
  const superState = createGameState('highlands', 'normal');
  superState.hero.alive = false;
  superState.hero.respawnTimer = 999;
  superState.gold = 5000;
  const mage = buildTower(superState, plot.id, 'mage')!;
  const lane = getMapLanes('highlands')[0];
  const near = closestPointOnPath(lane, mage.x, mage.y);
  const chilledA = spawnEnemy(superState, 'troll');
  chilledA.pathDistance = near.distance + 12;
  const ptA = samplePath(lane, chilledA.pathDistance);
  chilledA.x = ptA.x;
  chilledA.y = ptA.y;
  chilledA.slowTimer = 3.0;
  chilledA.slowFactor = 0.4;
  const nearbyB = spawnEnemy(superState, 'orc');
  nearbyB.pathDistance = Math.max(0, near.distance - 24);
  const ptB = samplePath(lane, nearbyB.pathDistance);
  nearbyB.x = ptB.x;
  nearbyB.y = ptB.y;
  const bStartHp = nearbyB.hp;
  for (let i = 0; i < 10; i++) stepSimulation(superState, 1 / 30);
  const superEvents = drainEvents(superState).filter(
    (ev) => ev.type === 'elemental_combo' && ev.combo === 'superconduct',
  );
  assert.ok(superEvents.length >= 1, 'Mage lightning on chilled enemy should trigger SUPERCONDUCT combo');
  assert.ok(nearbyB.hp < bStartHp, 'Superconduct arc should damage nearby enemy');
  setSimulationRng(() => Math.random());
});

test('Artillery guns aim & launch from barrel tip; Ninja throwing stars, Lyra bow & Gerald sword emit attack animations', () => {
  // 1. Artillery cannon aims & launches shells from the exact rotated barrel tip
  const artState = createGameState('highlands', 'normal', 'gerald');
  artState.hero.alive = false;
  artState.hero.respawnTimer = 999;
  artState.gold = 5000;
  const plot = getMapDef('highlands').plots[2];
  const art = buildTower(artState, plot.id, 'artillery')!;
  upgradeTower(artState, art.id); // Lv.2 Siege Cannon
  const lane = getMapLanes('highlands')[0];
  const near = closestPointOnPath(lane, art.x, art.y);
  const troll = spawnEnemy(artState, 'troll');
  troll.pathDistance = near.distance;
  const pt = samplePath(lane, troll.pathDistance);
  troll.x = pt.x;
  troll.y = pt.y;
  art.cooldown = 0;
  art.secondaryCooldown = 99;
  stepSimulation(artState, 0.05);
  assert.ok(artState.projectiles.length >= 1, 'Artillery Lv.2 should fire a shell');
  const shell = artState.projectiles[0];
  const metrics = getArtilleryTurretMetrics(art.level, art.specialization);
  const expectedTipX = art.x + Math.cos(art.aimAngle) * metrics.barrelLength;
  const expectedTipY = art.y + metrics.pivotOffsetY + Math.sin(art.aimAngle) * metrics.barrelLength;
  assert.ok(Math.hypot(shell.fromX - expectedTipX, shell.fromY - expectedTipY) < 1.5, 'Shell should launch from rotated barrel tip');

  // 2. Ninja Claw Throwing Stars alternate spinDir & curveOffset, set throw attack state & emit impact FX
  const ninjaState = createGameState('highlands', 'normal', 'ninja');
  awardHeroXp(ninjaState, 2000); // Level up to >= 3
  chooseHeroWeapon(ninjaState, 'claw');
  ninjaState.hero.cleaveCooldown = 99;
  const target = spawnEnemy(ninjaState, 'troll');
  target.pathDistance = 120;
  const tPt = samplePath(lane, target.pathDistance);
  target.x = tPt.x;
  target.y = tPt.y;
  ninjaState.hero.x = target.x - 110;
  ninjaState.hero.y = target.y + 10;
  ninjaState.hero.rallyX = ninjaState.hero.x;
  ninjaState.hero.rallyY = ninjaState.hero.y;

  const spinDirs: number[] = [];
  const curves: number[] = [];
  let sawAttackFx = false;
  let sawImpactFx = false;
  for (let tick = 0; tick < 30; tick++) {
    stepSimulation(ninjaState, 1 / 30);
    for (const p of ninjaState.projectiles) {
      if (p.kind === 'shuriken' && p.elapsed <= 0.04 && p.spinDir && p.curveOffset) {
        spinDirs.push(p.spinDir);
        curves.push(p.curveOffset);
      }
    }
    for (const ev of drainEvents(ninjaState)) {
      if (ev.type === 'hero_attack_fx' && ev.heroId === 'ninja' && ev.kind === 'throw') sawAttackFx = true;
      if (ev.type === 'shuriken_impact') sawImpactFx = true;
    }
  }
  assert.equal(ninjaState.hero.attackKind, 'throw');
  assert.ok(ninjaState.hero.attackSwingCount >= 2, 'Ninja Claw should throw multiple rapid stars');
  assert.ok(sawAttackFx, 'Ninja throwing star should emit hero_attack_fx');
  assert.ok(sawImpactFx, 'Ninja throwing star hit should emit shuriken_impact');
  assert.ok(spinDirs.includes(1) && spinDirs.includes(-1), 'Consecutive ninja stars should alternate spin direction');
  assert.ok(curves.some((c) => c > 0) && curves.some((c) => c < 0), 'Consecutive ninja stars should alternate curved whip arc');

  // 3. Lyra bow attack sets bow kind & emits bow FX
  const lyraState = createGameState('highlands', 'normal', 'lyra');
  lyraState.hero.cleaveCooldown = 99;
  const orc = spawnEnemy(lyraState, 'orc');
  orc.x = lyraState.hero.x + 120;
  orc.y = lyraState.hero.y;
  stepSimulation(lyraState, 0.05);
  assert.equal(lyraState.hero.attackKind, 'bow');
  assert.ok(drainEvents(lyraState).some((ev) => ev.type === 'hero_attack_fx' && ev.heroId === 'lyra' && ev.kind === 'bow'));
});
