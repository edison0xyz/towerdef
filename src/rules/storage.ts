import type { DamageBubbleMode, DifficultyId, HeroId, MapId, MapRecord, PersistedProgress } from './types.ts';

const STORAGE_KEY = 'castle_rush_td_progress_v1';

const ALL_MAP_IDS: MapId[] = [
  'highlands',
  'frostpeak',
  'caldera',
  'shadowmire',
  'citadel',
  'sunken_dunes',
  'stormspire',
];
const ALL_HERO_IDS: HeroId[] = ['gerald', 'lyra', 'ninja'];

function emptyMapRecords(): Record<MapId, MapRecord> {
  return {
    highlands: { bestScore: 0, bestWave: 0, bestStars: 0, bestRampageSeconds: 0, bestRampageKills: 0 },
    frostpeak: { bestScore: 0, bestWave: 0, bestStars: 0, bestRampageSeconds: 0, bestRampageKills: 0 },
    caldera: { bestScore: 0, bestWave: 0, bestStars: 0, bestRampageSeconds: 0, bestRampageKills: 0 },
    shadowmire: { bestScore: 0, bestWave: 0, bestStars: 0, bestRampageSeconds: 0, bestRampageKills: 0 },
    citadel: { bestScore: 0, bestWave: 0, bestStars: 0, bestRampageSeconds: 0, bestRampageKills: 0 },
    sunken_dunes: { bestScore: 0, bestWave: 0, bestStars: 0, bestRampageSeconds: 0, bestRampageKills: 0 },
    stormspire: { bestScore: 0, bestWave: 0, bestStars: 0, bestRampageSeconds: 0, bestRampageKills: 0 },
  };
}

const DEFAULT_PROGRESS: PersistedProgress = {
  bestScore: 0,
  bestWave: 0,
  bestStars: 0,
  victories: 0,
  muted: false,
  damageBubbleMode: 'graphical',
  lastMapId: 'highlands',
  lastDifficulty: 'normal',
  lastHeroId: 'gerald',
  mapRecords: emptyMapRecords(),
};

export function loadProgress(): PersistedProgress {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PROGRESS, mapRecords: emptyMapRecords() };
    }
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('bastion_rush_td_progress_v2') ||
      window.localStorage.getItem('bastion_rush_td_progress_v1');
    if (!raw) return { ...DEFAULT_PROGRESS, mapRecords: emptyMapRecords() };
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    const records = emptyMapRecords();
    if (parsed.mapRecords) {
      for (const id of ALL_MAP_IDS) {
        const rec = parsed.mapRecords[id];
        if (rec) {
          records[id] = {
            bestScore: typeof rec.bestScore === 'number' ? rec.bestScore : 0,
            bestWave: typeof rec.bestWave === 'number' ? rec.bestWave : 0,
            bestStars: typeof rec.bestStars === 'number' ? rec.bestStars : 0,
            bestRampageSeconds: typeof rec.bestRampageSeconds === 'number' ? rec.bestRampageSeconds : 0,
            bestRampageKills: typeof rec.bestRampageKills === 'number' ? rec.bestRampageKills : 0,
          };
        }
      }
    } else if (typeof parsed.bestScore === 'number' && parsed.bestScore > 0) {
      records.highlands = {
        bestScore: parsed.bestScore,
        bestWave: parsed.bestWave ?? 0,
        bestStars: parsed.bestStars ?? 0,
      };
    }

    const lastMapId: MapId = ALL_MAP_IDS.includes(parsed.lastMapId as MapId)
      ? (parsed.lastMapId as MapId)
      : 'highlands';
    const lastDifficulty: DifficultyId =
      parsed.lastDifficulty === 'veteran' || parsed.lastDifficulty === 'heroic' ? parsed.lastDifficulty : 'normal';
    const lastHeroId: HeroId = ALL_HERO_IDS.includes(parsed.lastHeroId as HeroId)
      ? (parsed.lastHeroId as HeroId)
      : (parsed.lastHeroId as string) === 'aldric'
        ? 'ninja'
        : 'gerald';

    const damageBubbleMode: DamageBubbleMode =
      parsed.damageBubbleMode === 'minimal' || parsed.damageBubbleMode === 'disable'
        ? parsed.damageBubbleMode
        : 'graphical';

    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' && Number.isFinite(parsed.bestWave) ? parsed.bestWave : 0,
      bestStars: typeof parsed.bestStars === 'number' && Number.isFinite(parsed.bestStars) ? parsed.bestStars : 0,
      victories: typeof parsed.victories === 'number' && Number.isFinite(parsed.victories) ? parsed.victories : 0,
      muted: Boolean(parsed.muted),
      damageBubbleMode,
      lastMapId,
      lastDifficulty,
      lastHeroId,
      mapRecords: records,
    };
  } catch {
    return { ...DEFAULT_PROGRESS, mapRecords: emptyMapRecords() };
  }
}

export function saveProgress(next: PersistedProgress): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore private-mode / quota failures
  }
}

export function saveSelection(mapId: MapId, difficulty: DifficultyId, heroId?: HeroId): void {
  const current = loadProgress();
  saveProgress({
    ...current,
    lastMapId: mapId,
    lastDifficulty: difficulty,
    lastHeroId: heroId ?? current.lastHeroId,
  });
}

export function saveDamageBubbleMode(mode: DamageBubbleMode): void {
  const current = loadProgress();
  saveProgress({
    ...current,
    damageBubbleMode: mode,
  });
}

export function recordRunResult(
  score: number,
  waveReached: number,
  stars: number,
  won: boolean,
  mapId: MapId = 'highlands',
  rampageSeconds = 0,
  rampageKills = 0,
): { progress: PersistedProgress; isNewBestScore: boolean; isNewBestWave: boolean } {
  const current = loadProgress();
  const prevMap = current.mapRecords[mapId];
  const isNewBestScore = score > prevMap.bestScore;
  const isNewBestWave = waveReached > prevMap.bestWave;

  const updatedMap: MapRecord = {
    bestScore: Math.max(prevMap.bestScore, score),
    bestWave: Math.max(prevMap.bestWave, waveReached),
    bestStars: Math.max(prevMap.bestStars, stars),
    bestRampageSeconds: Math.max(prevMap.bestRampageSeconds ?? 0, Math.floor(rampageSeconds)),
    bestRampageKills: Math.max(prevMap.bestRampageKills ?? 0, rampageKills),
  };

  const updated: PersistedProgress = {
    ...current,
    bestScore: Math.max(current.bestScore, score),
    bestWave: Math.max(current.bestWave, waveReached),
    bestStars: Math.max(current.bestStars, stars),
    victories: current.victories + (won ? 1 : 0),
    mapRecords: {
      ...current.mapRecords,
      [mapId]: updatedMap,
    },
  };
  saveProgress(updated);
  return { progress: updated, isNewBestScore, isNewBestWave };
}
