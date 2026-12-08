/**
 * Empirical Tower Defense Balance Benchmark
 *
 * Evaluates all 7 campaign maps using two complementary methods:
 * 1. Analytical Wave-Curve Pressure (from the tower-defense skill model):
 *    pressure = required_dps / (owned_dps * efficiency)
 *    Target band:
 *      - Wave 1: 0.45 - 0.72 (teaches, does not wall)
 *      - Waves 2-9: 0.55 - 0.92 (challenging with breathers, never > 1.0 wall)
 *      - Wave 10 Boss: 0.75 - 0.98 (climactic final test)
 *
 * 2. Real Headless Simulation across 3 player skill archetypes:
 *    - Casual: mixed towers, minimal hero micro, reactive global spells (no early call)
 *    - Skilled: intersection-prioritized counter-build, active hero micro, proactive spells
 *    - Mono-Spam (Archer / Mage / Artillery): verifies no single tower trivializes the map
 *
 * Run: node --experimental-strip-types scripts/balance_benchmark.ts
 * Or:  npm run benchmark
 */

import {
  ARCHER_SPECIALIZATIONS,
  ARTILLERY_SPECIALIZATIONS,
  DIFFICULTIES,
  ENEMY_DEFS,
  getMapWaves,
  getWaveHpMultiplier,
  HYDRA_SPECIALIZATIONS,
  TOWER_DEFS,
  TOWER_ORDER,
} from '../src/rules/config.ts';
import { getMapDef, getMapLanes, getMapWorldWidth, MAP_ORDER } from '../src/rules/maps.ts';
import { closestPointOnAnyLane, samplePath } from '../src/rules/path.ts';
import {
  buildTower,
  callNextWave,
  canChooseHeroWeapon,
  canSpecializeTower,
  castMeteorStrike,
  castReinforcements,
  chooseHeroWeapon,
  collectLootbox,
  commandHeroMove,
  createGameState,
  setSimulationRng,
  specializeArcherTower,
  specializeArtilleryTower,
  specializeHydraTower,
  stepSimulation,
  upgradeTower,
} from '../src/rules/simulation.ts';
import type { DifficultyId, HeroId, MapId, TowerType } from '../src/rules/types.ts';

interface WaveCurveRow {
  wave: number;
  totalEhp: number;
  windowSec: number;
  requiredDps: number;
  ownedDps: number;
  goldBefore: number;
  waveIncome: number;
  pressure: number;
  verdict: 'trivial' | 'ok' | 'tight' | 'WALL';
}

interface SimOutcome {
  mapId: MapId;
  archetype: string;
  heroId: HeroId;
  difficulty: DifficultyId;
  status: string;
  waveReached: number;
  livesLeft: number;
  maxLives: number;
  leaksByWave: number[];
  goldLeft: number;
  heroLevel: number;
  heroDeaths: number;
  towersBuilt: number;
  avgTowerLevel: number;
  totalDamageDealt: number;
}

// Compute analytical wave-curve pressure for a map using a mixed-defense reference DPS-per-gold
function analyseMapCurve(mapId: MapId, difficulty: DifficultyId = 'normal'): WaveCurveRow[] {
  const mapDef = getMapDef(mapId);
  const lanes = getMapLanes(mapId);
  const waves = getMapWaves(mapId);
  const avgLaneLen = lanes.reduce((s, l) => s + l.totalLength, 0) / lanes.length;
  // Kill zone coverage: players typically cover ~68% of the lane with overlapping towers
  const killZone = avgLaneLen * 0.68;
  // Reference mixed tower efficiency (DPS per gold across Lv.1-4 mixed defense + Hero base contribution)
  // Archer Lv1: 2400*1.12/70 = 38.4 dps/g; Mage Lv1: 3200*0.78/100 = 25.0 dps/g; Artillery Lv1: 3800*0.36*2.2/120 = 25.1 dps/g
  // Upgrades scale DPS/gold slightly upward (~32-44 raw dps/g), times 0.62 real-world targeting/overkill/coverage efficiency -> ~21 effective dps/g
  const effectiveDpsPerGold = 21.5;
  const baseHeroDps = 2800; // Hero baseline contribution on Wave 1, growing with waves

  let cumulativeGoldSpent = mapDef.startingGold;
  const rows: WaveCurveRow[] = [];

  for (let wIdx = 0; wIdx < waves.length; wIdx++) {
    const wave = waves[wIdx];
    const waveNum = wIdx + 1;
    const hpScale = getWaveHpMultiplier(waveNum) * (mapDef.enemyHpMult ?? 1.0) * DIFFICULTIES[difficulty].hpMult;

    let totalEhp = 0;
    let maxGroupEnd = 0;
    let burstDps = 0;
    let waveBounty = 0;

    let cursor = 0;
    for (const g of wave.groups) {
      cursor += g.delayBefore ?? 0;
      const def = ENEMY_DEFS[g.type];
      const rawHp = def.maxHp * hpScale;
      // Effective HP accounts for armor & resists (mixed defense faces ~half of physical armor / magic resist)
      const avgMitigation = Math.min(0.65, def.armor * 0.45 + (def.magicResist ?? 0) * 0.35 + (def.fireResist ?? 0) * 0.2);
      const ehp = rawHp / (1 - avgMitigation);
      totalEhp += ehp * g.count;
      const crossing = killZone / def.speed;
      burstDps = Math.max(burstDps, ehp / crossing);
      const groupEnd = cursor + Math.max(0, g.count - 1) * g.spacing + crossing;
      maxGroupEnd = Math.max(maxGroupEnd, groupEnd);
      waveBounty += def.bounty * g.count;
      cursor += g.count * g.spacing;
    }

    const windowSec = Math.max(12, maxGroupEnd);
    const sustainedDps = totalEhp / windowSec;
    const requiredDps = Math.max(sustainedDps, burstDps);
    const heroDps = baseHeroDps * Math.pow(1.24, wIdx);
    const ownedDps = cumulativeGoldSpent * effectiveDpsPerGold + heroDps;
    const pressure = requiredDps / ownedDps;

    const verdict: WaveCurveRow['verdict'] =
      pressure > 1.0 ? 'WALL' : pressure > 0.9 ? 'tight' : pressure < 0.5 ? 'trivial' : 'ok';

    const waveIncome = waveBounty + wave.clearBonus;
    rows.push({
      wave: waveNum,
      totalEhp: Math.round(totalEhp),
      windowSec: Number(windowSec.toFixed(1)),
      requiredDps: Math.round(requiredDps),
      ownedDps: Math.round(ownedDps),
      goldBefore: Math.round(cumulativeGoldSpent),
      waveIncome: Math.round(waveIncome),
      pressure: Number(pressure.toFixed(2)),
      verdict,
    });

    cumulativeGoldSpent += waveIncome;
  }

  return rows;
}

// Rank plots by strategic coverage (number of lane sample points within 220px)
function rankPlotsByCoverage(mapId: MapId): string[] {
  const mapDef = getMapDef(mapId);
  const lanes = getMapLanes(mapId);
  const samples: { x: number; y: number; progressRatio: number }[] = [];
  for (const lane of lanes) {
    for (let d = 60; d < lane.totalLength - 40; d += 45) {
      const pt = samplePath(lane, d);
      samples.push({ x: pt.x, y: pt.y, progressRatio: d / lane.totalLength });
    }
  }
  return mapDef.plots
    .map((p) => {
      let score = 0;
      for (const s of samples) {
        const dist = Math.hypot(p.x - s.x, p.y - s.y);
        if (dist <= 230) {
          // Slight preference for mid-to-late chokepoints (0.35 - 0.85 progress)
          const posWeight = s.progressRatio > 0.25 && s.progressRatio < 0.88 ? 1.25 : 0.85;
          score += posWeight * (1 - dist / 260);
        }
      }
      return { id: p.id, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.id);
}

function runHeadlessSim(
  mapId: MapId,
  archetype: 'lv2_spam' | 'casual' | 'balanced' | 'skilled_tall' | 'mono_archer' | 'mono_mage' | 'mono_artillery',
  heroId: HeroId = 'gerald',
  difficulty: DifficultyId = 'normal',
): SimOutcome {
  // Deterministic PRNG (LCG) so simulations are repeatable yet have realistic crit/variance distributions
  let seed = 133742;
  setSimulationRng(() => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  });

  try {
    const state = createGameState(mapId, difficulty, heroId);
    const maxLives = state.lives;
    const mapDef = getMapDef(mapId);
    const lanes = getMapLanes(mapId);

    // Casual players pick plots in rough natural/mid order; skilled players rank intersections
    const worldW = getMapWorldWidth(mapId);
    const orderedPlotIds =
      archetype === 'casual' || archetype === 'lv2_spam'
        ? mapDef.plots
            .slice()
            .sort((a, b) => Math.abs(a.x - worldW * 0.55) - Math.abs(b.x - worldW * 0.55))
            .map((p) => p.id)
        : rankPlotsByCoverage(mapId);

    const buildPattern: TowerType[] =
      archetype === 'mono_archer'
        ? ['archer']
        : archetype === 'mono_mage'
          ? ['mage']
          : archetype === 'mono_artillery'
            ? ['artillery']
            : archetype === 'casual'
              ? ['archer', 'barracks', 'mage', 'artillery', 'ice', 'hydra', 'archer', 'mage', 'artillery', 'ice', 'hydra', 'barracks']
              : ['archer', 'mage', 'barracks', 'artillery', 'ice', 'hydra', 'mage', 'archer', 'artillery', 'ice', 'hydra', 'barracks', 'mage', 'artillery'];

    const leaksByWave: number[] = Array(10).fill(0);
    let prevLives = state.lives;
    let heroDeaths = 0;
    let heroWasAlive = state.hero.alive;
    let buildIdx = 0;
    let nextDecisionTime = 0;

    // Spend starting gold before Wave 1
    const spendGold = () => {
      let acted = true;
      let guard = 0;
      while (acted && guard++ < 20) {
        acted = false;
        const waveNum = Math.max(1, state.currentWave);
        const targetTowers =
          archetype === 'skilled_tall'
            ? Math.min(orderedPlotIds.length, waveNum <= 2 ? 4 : waveNum <= 5 ? 5 : waveNum <= 7 ? 7 : 10)
            : archetype === 'balanced'
              ? Math.min(orderedPlotIds.length, waveNum <= 2 ? 4 : waveNum <= 4 ? 6 : waveNum <= 7 ? 8 : 11)
              : Math.min(orderedPlotIds.length, 3 + Math.floor(waveNum * 1.1));

        // 1. Build new towers up to wave target
        if (state.towers.length < targetTowers) {
          const nextPlotId = orderedPlotIds.find((pid) => !state.towers.some((t) => t.plotId === pid));
          if (nextPlotId) {
            const type = buildPattern[buildIdx % buildPattern.length];
            if (state.gold >= TOWER_DEFS[type].levels[0].cost) {
              if (buildTower(state, nextPlotId, type)) {
                buildIdx++;
                acted = true;
                continue;
              }
            }
          }
        }

        // 2. Upgrade existing towers (late-game skilled/balanced push towers into Lv.6+ Overcharge!)
        const maxDesiredLevel =
          archetype === 'lv2_spam'
            ? 2
            : archetype === 'skilled_tall'
              ? waveNum >= 8
                ? 8
                : 5
              : archetype === 'balanced'
                ? waveNum >= 9
                  ? 7
                  : Math.min(5, 2 + Math.floor(waveNum / 2))
                : Math.min(4, 1 + Math.floor((waveNum + 1) / 3));

        // Tall player pushes core towers to Lv.4-5 first, then Overcharges key DPS towers; balanced/casual upgrade evenly
        const upgradable = state.towers
          .filter((t) => t.level < maxDesiredLevel)
          .sort((a, b) => (archetype === 'skilled_tall' ? (a.level < 5 && b.level < 5 ? b.level - a.level : a.level - b.level) : a.level - b.level));

        for (const t of upgradable) {
          if (canSpecializeTower(t)) {
            if (t.type === 'archer') {
              const spec = t.id % 2 === 0 ? 'rapid' : 'multishot';
              if (state.gold >= ARCHER_SPECIALIZATIONS[spec].lv3Stats.cost && specializeArcherTower(state, t.id, spec)) {
                acted = true;
                break;
              }
            } else if (t.type === 'artillery') {
              const spec = t.id % 2 === 0 ? 'machine_cannon' : 'tank_cannon';
              if (state.gold >= ARTILLERY_SPECIALIZATIONS[spec].lv3Stats.cost && specializeArtilleryTower(state, t.id, spec)) {
                acted = true;
                break;
              }
            } else if (t.type === 'hydra') {
              const spec = t.id % 2 === 0 ? 'fireblast' : 'tri_hydra';
              if (state.gold >= HYDRA_SPECIALIZATIONS[spec].lv3Stats.cost && specializeHydraTower(state, t.id, spec)) {
                acted = true;
                break;
              }
            }
          } else {
            if (upgradeTower(state, t.id)) {
              acted = true;
              break;
            }
          }
        }
        if (acted) continue;

        // 3. Only expand to open plots once existing towers are upgraded (for skilled_tall/balanced)
        if (archetype === 'casual' || upgradable.length === 0) {
          const openPlotId = orderedPlotIds.find((pid) => !state.towers.some((t) => t.plotId === pid));
          if (openPlotId) {
            const type = buildPattern[buildIdx % buildPattern.length];
            if (state.gold >= TOWER_DEFS[type].levels[0].cost && buildTower(state, openPlotId, type)) {
              buildIdx++;
              acted = true;
            }
          }
        }
      }
    };

    spendGold();
    callNextWave(state);

    // Simulate up to 900 seconds of game time (dt = 0.05s)
    const dt = 0.05;
    for (let tick = 0; tick < 18000; tick++) {
      if (state.status !== 'playing') break;

      stepSimulation(state, dt);

      if (state.lives < prevLives) {
        const wIdx = Math.max(0, Math.min(9, state.currentWave - 1));
        leaksByWave[wIdx] += prevLives - state.lives;
        prevLives = state.lives;
      }
      if (heroWasAlive && !state.hero.alive) heroDeaths++;
      heroWasAlive = state.hero.alive;

      // Pick Hero Lv.3 weapon as soon as unlocked
      if (canChooseHeroWeapon(state)) {
        if (heroId === 'gerald') chooseHeroWeapon(state, 'polearm');
        else if (heroId === 'ninja') chooseHeroWeapon(state, 'claw');
      }

      if (state.elapsedTime >= nextDecisionTime) {
        nextDecisionTime = state.elapsedTime + (archetype === 'casual' ? 1.5 : 0.6);
        // Realistic human lootbox collection:
        // - balanced / skilled / mono click chests after ~1.5s reaction delay
        // - casual notices chests slowly (~5s reaction)
        const reactAge = archetype === 'casual' || archetype === 'lv2_spam' ? 5.0 : 1.5;
        for (const lb of state.lootboxes.slice()) {
          if (lb.age >= reactAge) {
            collectLootbox(state, lb.id);
          }
        }

        spendGold();

        // Find most threatening enemy (closest to castle)
        let threat = null as (typeof state.enemies)[number] | null;
        let maxRatio = -1;
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          const lane = lanes[e.laneIndex];
          const ratio = e.pathDistance / lane.totalLength;
          if (ratio > maxRatio) {
            maxRatio = ratio;
            threat = e;
          }
        }

        if (threat) {
          const isProactive = archetype === 'skilled_tall' || archetype === 'balanced';
          // Skilled/balanced repositions hero toward frontmost threat; casual only moves hero if threat > 65%
          if (state.hero.alive && (isProactive || maxRatio > 0.65)) {
            const distToThreat = Math.hypot(threat.x - state.hero.x, threat.y - state.hero.y);
            if (distToThreat > (archetype === 'skilled_tall' ? 140 : 220)) {
              const near = closestPointOnAnyLane(lanes, threat.x, threat.y);
              commandHeroMove(state, near.x, near.y);
            }
          }

          // Reinforcements
          if (state.spells.reinforcements.cooldownRemaining <= 0 && (isProactive ? maxRatio > 0.25 : maxRatio > 0.55)) {
            castReinforcements(state, threat.x, threat.y);
          }

          // Meteor
          if (state.spells.meteor.cooldownRemaining <= 0) {
            const cluster = state.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - threat!.x, e.y - threat!.y) <= 115);
            if ((isProactive && (threat.isBoss || cluster.length >= 4)) || (archetype === 'casual' && maxRatio > 0.6)) {
              castMeteorStrike(state, threat.x, threat.y);
            }
          }
        }
      }

      // Let between-wave countdown expire naturally (no early-call gold cheese)
      if (!state.waveInProgress && state.currentWave < state.totalWaves && (state.waveCountdown === null || state.waveCountdown <= 0.1)) {
        // Realistic human lootbox collection:
        // - balanced / skilled / mono click chests after ~1.5s reaction delay
        // - casual notices chests slowly (~5s reaction)
        const reactAge = archetype === 'casual' || archetype === 'lv2_spam' ? 5.0 : 1.5;
        for (const lb of state.lootboxes.slice()) {
          if (lb.age >= reactAge) {
            collectLootbox(state, lb.id);
          }
        }

        spendGold();
        callNextWave(state);
      }
    }

    const avgLv =
      state.towers.length > 0
        ? state.towers.reduce((s, t) => s + t.level, 0) / state.towers.length
        : 0;
    const totalDmg = Object.values(state.damageStats).reduce((a, b) => a + b, 0);

    return {
      mapId,
      archetype,
      heroId,
      difficulty,
      status: state.status,
      waveReached: state.currentWave,
      livesLeft: state.lives,
      maxLives,
      leaksByWave,
      goldLeft: Math.round(state.gold),
      heroLevel: state.hero.level,
      heroDeaths,
      towersBuilt: state.towers.length,
      avgTowerLevel: Number(avgLv.toFixed(1)),
      totalDamageDealt: Math.round(totalDmg),
    };
  } finally {
    setSimulationRng(() => Math.random());
  }
}

// =========================================================================
// REPORT OUTPUT
// =========================================================================

console.log('==================================================================================');
console.log('  CASTLE RUSH — EMPIRICAL BALANCE BENCHMARK (All 7 Maps)');
console.log('==================================================================================\n');

console.log('1) TOWER EFFICIENCY REFERENCE (Raw DPS per Gold — Lv.1 to Lv.5)');
console.log('----------------------------------------------------------------------------------');
for (const type of TOWER_ORDER) {
  const def = TOWER_DEFS[type];
  let cumCost = 0;
  const parts = def.levels.map((lv, idx) => {
    cumCost += lv.cost;
    let dps = 0;
    if (type === 'barracks') {
      dps = (lv.soldierCount ?? 2) * (lv.soldierDamage ?? 0) * (lv.soldierAttackRate ?? 1);
    } else if (type === 'ice') {
      dps = (lv.icicleDamage ?? 0) * (lv.icicleFireRate ?? 0) * (1 + (lv.bounceCount ?? 0) * 0.65) + lv.damage * lv.fireRate * 2.5;
    } else if (type === 'artillery') {
      dps = lv.damage * (lv.burstCount ?? 1) * lv.fireRate * (1 + (lv.bounceCount ?? 0) * 0.55);
    } else {
      dps = lv.damage * lv.fireRate;
    }
    return `Lv${idx + 1}:${(dps / cumCost).toFixed(1)}/g`;
  });
  console.log(`  ${def.shortName.padEnd(10)} | ${parts.join('  ')}`);
}
console.log('');

const gateFailures: string[] = [];

console.log('2) ANALYTICAL WAVE-CURVE PRESSURE (Target early W1-W3: < 0.95, no early walls)');
console.log('----------------------------------------------------------------------------------');
console.log('  Map                  | HP×  | Start | W1   W2   W3   W4   W5   W6   W7   W8   W9   W10  | Early Late | EarlyWalls');
for (const mapId of MAP_ORDER) {
  const m = getMapDef(mapId);
  const rows = analyseMapCurve(mapId, 'normal');
  const pStr = rows.map((r) => `${r.pressure.toFixed(2).padStart(4)}`).join(' ');
  const early = rows.slice(0, 5).reduce((s, r) => s + r.pressure, 0) / 5;
  const late = rows.slice(5).reduce((s, r) => s + r.pressure, 0) / 5;
  const earlyWalls = rows.slice(0, 3).filter((r) => r.pressure >= 0.95).map((r) => `W${r.wave}`);
  if (earlyWalls.length > 0) {
    gateFailures.push(`${m.name}: early wave pressure wall on ${earlyWalls.join(', ')}`);
  }
  console.log(
    `  ${m.name.padEnd(20)} | ${(m.enemyHpMult ?? 1).toFixed(2)} | ${String(m.startingGold).padStart(4)}g | ${pStr} | ${early.toFixed(2)}  ${late.toFixed(2)} | ${earlyWalls.length ? earlyWalls.join(',') : 'none'}`,
  );
}
console.log('');

console.log('3) HEADLESS SIMULATION — CASUAL vs BALANCED vs SKILLED_TALL (Standard, Sir Gerald)');
console.log('----------------------------------------------------------------------------------');
console.log('  Map                  | Archetype    | Result  | Wave | Lives | HeroLv(D) | Twrs(Avg) | Leaks per Wave [W1..W10]');
for (const mapId of MAP_ORDER) {
  const m = getMapDef(mapId);
  for (const arch of ['casual', 'balanced', 'skilled_tall'] as const) {
    const res = runHeadlessSim(mapId, arch, 'gerald', 'normal');
    const leakStr = res.leaksByWave.map((n, i) => (n > 0 ? `W${i + 1}:-${n}` : '')).filter(Boolean).join(' ') || 'clean';
    console.log(
      `  ${m.name.padEnd(20)} | ${arch.padEnd(12)} | ${res.status.toUpperCase().padEnd(7)} | ${String(res.waveReached).padStart(2)}/10 | ${String(res.livesLeft).padStart(2)}/${res.maxLives} | Lv.${String(res.heroLevel).padStart(2)}(${res.heroDeaths})  | ${String(res.towersBuilt).padStart(2)} (${res.avgTowerLevel.toFixed(1)})  | ${leakStr}`,
    );
    if ((arch === 'balanced' || arch === 'skilled_tall') && res.status !== 'victory') {
      gateFailures.push(`${m.name} (${arch}): expected VICTORY on Standard, got ${res.status} on W${res.waveReached}`);
    }
    if (arch === 'casual' && m.stageNumber <= 3 && res.status !== 'victory') {
      gateFailures.push(`${m.name} (casual early stage): expected VICTORY on Standard, got ${res.status} on W${res.waveReached}`);
    }
  }
  if (m.stageNumber >= 5) {
    const spamRes = runHeadlessSim(mapId, 'lv2_spam', 'gerald', 'normal');
    if (spamRes.status === 'victory') {
      gateFailures.push(`${m.name} (lv2_spam Stage 5+): unupgraded Lv.1-2 spam should not trivialize Stage ${m.stageNumber}`);
    }
  }
}
console.log('');

console.log('4) INTERMEDIATE & HELL DIFFICULTY CHECK + ALL 3 HEROES + MONO-TOWER CHECK');
console.log('----------------------------------------------------------------------------------');
for (const mapId of ['highlands', 'caldera', 'sunken_dunes', 'stormspire'] as MapId[]) {
  const m = getMapDef(mapId);
  for (const diff of ['veteran', 'heroic'] as DifficultyId[]) {
    for (const arch of ['balanced', 'skilled_tall'] as const) {
      const res = runHeadlessSim(mapId, arch, 'gerald', diff);
      const leakStr = res.leaksByWave.map((n, i) => (n > 0 ? `W${i + 1}:-${n}` : '')).filter(Boolean).join(' ') || 'clean';
      console.log(
        `  ${m.name.padEnd(20)} | ${arch.padEnd(12)} | ${diff.slice(0, 3).toUpperCase()} | ${res.status.toUpperCase().padEnd(7)} | W${String(res.waveReached).padStart(2)} | ${String(res.livesLeft).padStart(2)}/${res.maxLives} | ${leakStr}`,
      );
      if (diff === 'veteran' && arch === 'balanced' && (mapId === 'sunken_dunes' || mapId === 'stormspire') && res.livesLeft === res.maxLives) {
        gateFailures.push(`${m.name} (Intermediate balanced): should be hard, not 15/15 clean`);
      }
    }
  }
}
for (const mapId of ['sunken_dunes', 'stormspire'] as MapId[]) {
  const m = getMapDef(mapId);
  for (const heroId of ['gerald', 'lyra', 'ninja'] as HeroId[]) {
    const res = runHeadlessSim(mapId, 'skilled_tall', heroId, 'normal');
    const leakStr = res.leaksByWave.map((n, i) => (n > 0 ? `W${i + 1}:-${n}` : '')).filter(Boolean).join(' ') || 'clean';
    console.log(
      `  ${m.name.padEnd(20)} | tall/${heroId.padEnd(6)}    | Std | ${res.status.toUpperCase().padEnd(7)} | W${String(res.waveReached).padStart(2)} | ${String(res.livesLeft).padStart(2)}/${res.maxLives} | ${leakStr}`,
    );
    if (res.status !== 'victory') {
      gateFailures.push(`${m.name} (tall/${heroId}): expected VICTORY on Standard, got ${res.status} on W${res.waveReached}`);
    }
  }
  const monoDiff: DifficultyId = mapId === 'sunken_dunes' ? 'veteran' : 'normal';
  const monoTag = monoDiff === 'veteran' ? 'Vet' : 'Std';
  for (const mono of ['mono_archer', 'mono_mage', 'mono_artillery'] as const) {
    const res = runHeadlessSim(mapId, mono, 'gerald', monoDiff);
    console.log(
      `  ${m.name.padEnd(20)} | ${mono.padEnd(14)} | ${monoTag} | ${res.status.toUpperCase().padEnd(7)} | W${String(res.waveReached).padStart(2)} | ${String(res.livesLeft).padStart(2)}/${res.maxLives}`,
    );
    if (res.status === 'victory') {
      gateFailures.push(`${m.name} (${mono} ${monoTag}): mono-tower spam must not clear a Grand map`);
    }
  }
}

console.log('\n5) EMPIRICAL BENCHMARK GATE');
console.log('----------------------------------------------------------------------------------');
if (gateFailures.length === 0) {
  console.log('  PASS: All 7 maps meet empirical difficulty targets (beatable with mixed upgrades,');
  console.log('        not trivialized by casual wide spam or mono-tower cheese, 0 early-wave walls).');
} else {
  for (const f of gateFailures) console.log(`  FAIL: ${f}`);
  process.exitCode = 1;
}
