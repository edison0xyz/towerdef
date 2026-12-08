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
 * 2. Real headless simulations across fixed seeds, three mixed-defense profiles,
 *    and late-game checks for mono-tower and low-level spam.
 *
 * Run: node --experimental-strip-types scripts/balance_benchmark.ts
 * Or:  npm run benchmark
 */

import { pathToFileURL } from 'node:url';
import {
  ARCHER_SPECIALIZATIONS,
  ARTILLERY_SPECIALIZATIONS,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  ENEMY_DEFS,
  getCampaignEnemyDifficulty,
  getCampaignEnemyHpMultiplier,
  getMapWaves,
  HERO_ORDER,
  HERO_ROSTER,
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
  drainEvents,
  setSimulationRng,
  specializeArcherTower,
  specializeArtilleryTower,
  specializeHydraTower,
  stepSimulation,
  upgradeTower,
} from '../src/rules/simulation.ts';
import type { DamageSourceKey, DifficultyId, GameStatus, HeroId, MapId, TowerSpecialization, TowerType } from '../src/rules/types.ts';

const MIXED_PROFILES = ['casual', 'balanced', 'skilled_tall'] as const;
const MONO_PROFILES = ['mono_archer', 'mono_mage', 'mono_artillery'] as const;
const SEEDS = [133742, 740521, 930167, 243823, 612713, 829631, 391217, 518093, 102871, 674119];

type Archetype = (typeof MIXED_PROFILES)[number] | (typeof MONO_PROFILES)[number] | 'lv2_spam';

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
  status: GameStatus;
  waveReached: number;
  livesLeft: number;
  maxLives: number;
  leaksByWave: number[];
  damageStats: Record<DamageSourceKey, number>;
  towerUsage: Record<TowerType, number>;
  specializationUsage: Partial<Record<TowerSpecialization, number>>;
}

// Compute analytical wave-curve pressure for a map using a mixed-defense reference DPS-per-gold
function analyseMapCurve(mapId: MapId, difficulty: DifficultyId = 'normal'): WaveCurveRow[] {
  const mapDef = getMapDef(mapId);
  const lanes = getMapLanes(mapId);
  const waves = getMapWaves(mapId);
  const enemyDifficulty = getCampaignEnemyDifficulty(mapId, difficulty);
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

    let totalEhp = 0;
    let maxGroupEnd = 0;
    let burstDps = 0;
    let waveBounty = 0;

    let cursor = 0;
    for (const g of wave.groups) {
      cursor += g.delayBefore ?? 0;
      const base = ENEMY_DEFS[g.type];
      const def = { ...base, ...enemyDifficulty.enemyOverrides?.[g.type] };
      const finale = def.isBoss && waveNum === waves.length;
      const protection = finale ? enemyDifficulty.finaleBossProtection ?? 0 : 0;
      const rawHp = def.maxHp * mapDef.enemyHpMult * getCampaignEnemyHpMultiplier(mapId, difficulty, waveNum, Boolean(def.isBoss));
      // Effective HP accounts for armor & resists (mixed defense faces ~half of physical armor / magic resist)
      const baseMitigation = def.armor * 0.45 + (def.magicResist ?? 0) * 0.35 + (def.fireResist ?? 0) * 0.2;
      const avgMitigation = Math.min(0.65, baseMitigation + (1 - baseMitigation) * protection);
      const ehp = rawHp / (1 - avgMitigation);
      totalEhp += ehp * g.count;
      const finaleSpeed = finale ? enemyDifficulty.finaleBossSpeedMult ?? 1 : 1;
      const crossing = killZone / (def.speed * enemyDifficulty.speedMult * finaleSpeed);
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
function rankPlotsByCoverage(mapId: MapId, random: () => number): string[] {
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
      return { id: p.id, score: score * (0.92 + random() * 0.16) };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.id);
}

function makeRandom(seed: number): () => number {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function runHeadlessSim(
  mapId: MapId,
  archetype: Archetype,
  heroId: HeroId,
  difficulty: DifficultyId,
  seed: number,
): SimOutcome {
  const random = makeRandom(seed ^ 0x9e3779b9);
  setSimulationRng(makeRandom(seed));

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
            .map((p) => ({ id: p.id, score: Math.abs(p.x - worldW * 0.55) + random() * 40 }))
            .sort((a, b) => a.score - b.score)
            .map((p) => p.id)
        : rankPlotsByCoverage(mapId, random);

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
      // Pick Hero Lv.3 weapon as soon as unlocked
      if (canChooseHeroWeapon(state.hero)) {
        chooseHeroWeapon(state, HERO_ROSTER[heroId].weaponOptions[seed % 2]);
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

      drainEvents(state);
    }

    const towerUsage = Object.fromEntries(TOWER_ORDER.map((type) => [type, 0])) as Record<TowerType, number>;
    const specializationUsage: SimOutcome['specializationUsage'] = {};
    for (const tower of state.towers) {
      towerUsage[tower.type]++;
      if (tower.specialization) {
        specializationUsage[tower.specialization] = (specializationUsage[tower.specialization] ?? 0) + 1;
      }
    }

    return {
      status: state.status,
      waveReached: state.currentWave,
      livesLeft: state.lives,
      maxLives,
      leaksByWave,
      damageStats: state.damageStats,
      towerUsage,
      specializationUsage,
    };
  } finally {
    setSimulationRng(() => Math.random());
  }
}

// =========================================================================
// REPORT OUTPUT
// =========================================================================

function main(): void {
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

  interface ScenarioSummary {
    wins: number;
    clean: number;
    leaky: number;
    earlyCliffs: number;
  }

  const selectedMap = process.env.BENCH_MAP;
  const selectedDifficulty = process.env.BENCH_DIFFICULTY;
  const seedCount = Number(process.env.BENCH_SEEDS ?? 5);
  const matrixOnly = process.env.BENCH_MATRIX_ONLY === '1';
  const mapIds = MAP_ORDER.filter((id) => !selectedMap || id === selectedMap);
  const difficulties = DIFFICULTY_ORDER.filter((id) => !selectedDifficulty || id === selectedDifficulty);
  if (mapIds.length === 0 || difficulties.length === 0 || !Number.isInteger(seedCount) || seedCount < 1 || seedCount > SEEDS.length) {
    throw new Error('Invalid BENCH_MAP, BENCH_DIFFICULTY, or BENCH_SEEDS (expected 1–10)');
  }
  const seeds = SEEDS.slice(0, seedCount);
  const fullRun = mapIds.length === MAP_ORDER.length && difficulties.length === DIFFICULTY_ORDER.length && !matrixOnly && seedCount >= 5;
  const gateFailures: string[] = [];
  const mixedOutcomes: SimOutcome[] = [];

  function printScenario(mapId: MapId, difficulty: DifficultyId, profile: Archetype, hero: HeroId, mixed = false): ScenarioSummary {
    const scenarioSeeds = mapId === 'sunken_dunes' && profile === 'mono_archer' && fullRun ? SEEDS : seeds;
    const outcomes = scenarioSeeds.map((seed) => runHeadlessSim(mapId, profile, hero, difficulty, seed));
    const scenarioCount = outcomes.length;
    if (mixed) mixedOutcomes.push(...outcomes);
    const wins = outcomes.filter((outcome) => outcome.status === 'victory').length;
    const clean = outcomes.filter((outcome) => outcome.status === 'victory' && outcome.livesLeft === outcome.maxLives).length;
    const leaky = outcomes.filter((outcome) => outcome.livesLeft < outcome.maxLives).length;
    const earlyCliffs = outcomes.filter((outcome) =>
      outcome.leaksByWave.slice(0, 3).reduce((sum, lives) => sum + lives, 0) >= outcome.maxLives / 2,
    ).length;
    const timedOut = outcomes.filter((outcome) => outcome.status === 'playing').length;
    const meanLives = outcomes.reduce((sum, outcome) => sum + outcome.livesLeft, 0) / scenarioCount;
    const meanReached = outcomes.reduce((sum, outcome) => sum + outcome.waveReached, 0) / scenarioCount;
    const leaks = Array.from({ length: 10 }, (_, index) => outcomes.reduce((sum, outcome) => sum + outcome.leaksByWave[index], 0));
    console.log([
      mapId, difficulty, profile, hero, `${wins}/${scenarioCount}`, `${clean}/${scenarioCount}`, timedOut,
      `${meanLives.toFixed(1)}/${DIFFICULTIES[difficulty].lives}`, meanReached.toFixed(1),
      leaks.map((sum, index) => sum ? `W${index + 1}:${sum}` : '').filter(Boolean).join(' ') || '—',
    ].join(' | '));
    return { wins, clean, leaky, earlyCliffs };
  }

  console.log('2) STANDARD WAVE-CURVE PRESSURE (heuristic, W1–W3 target <0.95)');
  for (const mapId of mapIds) {
    const rows = analyseMapCurve(mapId);
    const earlyWalls = rows.slice(0, 3).filter((row) => row.pressure >= 0.95);
    console.log(`${mapId} | ${rows.map((row) => row.pressure.toFixed(2)).join(' ')}`);
    if (earlyWalls.length) console.log(`  Model flags ${earlyWalls.map((row) => `W${row.wave}`).join(', ')}; see actual simulation below.`);
  }

  console.log(`\n3) CAMPAIGN SIMULATION (seeds: ${seeds.join(', ')})`);
  console.log('Map | Difficulty | Profile | Hero | Wins | Flawless | Timed out | Mean lives | Mean wave | Total lives lost by wave');
  let standardCasualMaps = 0;
  let standardCasualWins = 0;
  let standardCasualLeakyRuns = 0;
  let standardMixedLeakyWins = 0;
  let intermediateBalancedMaps = 0;
  let intermediateCasualLosses = 0;
  let hellBalancedWins = 0;
  for (const mapId of mapIds) {
    for (const difficulty of difficulties) {
      for (const profile of MIXED_PROFILES) {
        const result = printScenario(mapId, difficulty, profile, 'gerald', true);
        const label = `${mapId}/${difficulty}/${profile}`;
        if (difficulty === 'normal') {
          if (profile === 'casual') {
            if (result.wins > seedCount / 2) standardCasualMaps++;
            standardCasualWins += result.wins;
            standardCasualLeakyRuns += result.leaky;
          } else {
            standardMixedLeakyWins += result.wins - result.clean;
            if (result.wins < seedCount * 0.8) gateFailures.push(`${label}: expected at least 80% wins`);
          }
          if (result.earlyCliffs) gateFailures.push(`${label}: lost at least half of starting lives in W1–W3`);
        } else if (difficulty === 'veteran') {
          if (profile === 'casual') intermediateCasualLosses += seedCount - result.wins;
          if (profile === 'balanced') {
            if (result.wins > seedCount / 2) intermediateBalancedMaps++;
            if (!result.wins) gateFailures.push(`${label}: no mixed-build victories`);
          }
          if (profile !== 'casual' && result.earlyCliffs > seedCount * 0.2) gateFailures.push(`${label}: too many early losses of at least half of starting lives`);
          if (profile === 'skilled_tall' && result.wins !== seedCount) gateFailures.push(`${label}: expected every seed to win`);
        } else {
          if (profile === 'balanced') hellBalancedWins += result.wins;
          if (profile === 'skilled_tall' && (result.wins < seedCount * 0.2 || result.wins > seedCount * 0.8)) {
            gateFailures.push(`${label}: expected 20–80% wins (target 30–60%)`);
          }
        }
      }
    }
  }
  if (standardCasualMaps <= MAP_ORDER.length / 2) gateFailures.push('Standard casual: expected a majority of seeds to win on most maps');
  if (standardCasualWins < seedCount * MAP_ORDER.length * 0.7) gateFailures.push('Standard casual: expected at least 70% wins');
  if (standardCasualLeakyRuns < seedCount * MAP_ORDER.length * 0.2) gateFailures.push('Standard casual: expected leaks in at least 20% of runs');
  if (standardMixedLeakyWins < MAP_ORDER.length / 2) gateFailures.push('Standard mixed: too few victories with leaks');
  if (intermediateBalancedMaps <= MAP_ORDER.length / 2) gateFailures.push('Intermediate balanced: expected a majority of seeds to win on most maps');
  if (intermediateCasualLosses < seedCount * MAP_ORDER.length * 0.35) gateFailures.push('Intermediate casual: expected at least 35% losses');
  if (hellBalancedWins > seedCount * MAP_ORDER.length * 0.25) gateFailures.push('Hell balanced: expected at most 25% wins');

  if (!matrixOnly && difficulties.includes('normal')) {
    console.log('\n4) CHEESE AND HERO CHECKS');
    for (const mapId of mapIds) {
      if (getMapDef(mapId).stageNumber >= 5) {
        const result = printScenario(mapId, 'normal', 'lv2_spam', 'gerald');
        if (result.wins) gateFailures.push(`${mapId}: level 1–2 spam won on Standard`);
      }
      if (getMapDef(mapId).stageNumber >= 6) {
        for (const profile of MONO_PROFILES) {
          const result = printScenario(mapId, 'normal', profile, 'gerald');
          if (result.wins) gateFailures.push(`${mapId}/${profile}: mono-tower spam won on Standard`);
        }
        for (const hero of HERO_ORDER.filter((id) => id !== 'gerald')) {
          const result = printScenario(mapId, 'normal', 'skilled_tall', hero);
          if (result.wins < seedCount * 0.8) gateFailures.push(`${mapId}/${hero}: expected at least 80% wins on Standard`);
        }
      }
    }
  }

  console.log('\n5) MIXED-PROFILE TOWER USAGE AND DAMAGE');
  const totalDamage = mixedOutcomes.reduce((sum, outcome) => sum + Object.values(outcome.damageStats).reduce((a, b) => a + b, 0), 0);
  for (const type of [...TOWER_ORDER, 'hero', 'spells'] as const) {
    const built = type === 'hero' || type === 'spells' ? '—' : mixedOutcomes.reduce((sum, outcome) => sum + outcome.towerUsage[type], 0);
    const damage = mixedOutcomes.reduce((sum, outcome) => sum + outcome.damageStats[type], 0);
    console.log(`${type} | built: ${built} | damage: ${(100 * damage / Math.max(totalDamage, 1)).toFixed(1)}%`);
  }
  const specializations = [...Object.keys(ARCHER_SPECIALIZATIONS), ...Object.keys(ARTILLERY_SPECIALIZATIONS), ...Object.keys(HYDRA_SPECIALIZATIONS)] as TowerSpecialization[];
  for (const spec of specializations) {
    const count = mixedOutcomes.reduce((sum, outcome) => sum + (outcome.specializationUsage[spec] ?? 0), 0);
    console.log(`${spec} | built: ${count}`);
  }

  console.log('\n6) EMPIRICAL BENCHMARK GATE');
  if (!fullRun) {
    console.log('  SKIP: gate requires the full matrix and at least five seeds.');
  } else if (gateFailures.length === 0) {
    console.log('  PASS: All campaign balance checks passed.');
  } else {
    for (const failure of gateFailures) console.log(`  FAIL: ${failure}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
