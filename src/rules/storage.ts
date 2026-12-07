import type { PersistedProgress } from './types.ts';

const STORAGE_KEY = 'bastion_rush_td_progress_v1';

const DEFAULT_PROGRESS: PersistedProgress = {
  bestScore: 0,
  bestWave: 0,
  bestStars: 0,
  victories: 0,
  muted: false,
};

export function loadProgress(): PersistedProgress {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PROGRESS };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    return {
      bestScore: typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore) ? parsed.bestScore : 0,
      bestWave: typeof parsed.bestWave === 'number' && Number.isFinite(parsed.bestWave) ? parsed.bestWave : 0,
      bestStars: typeof parsed.bestStars === 'number' && Number.isFinite(parsed.bestStars) ? parsed.bestStars : 0,
      victories: typeof parsed.victories === 'number' && Number.isFinite(parsed.victories) ? parsed.victories : 0,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(next: PersistedProgress): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota or private-mode failures gracefully
  }
}

export function recordRunResult(
  score: number,
  waveReached: number,
  stars: number,
  won: boolean,
): { progress: PersistedProgress; isNewBestScore: boolean; isNewBestWave: boolean } {
  const current = loadProgress();
  const isNewBestScore = score > current.bestScore;
  const isNewBestWave = waveReached > current.bestWave;
  const updated: PersistedProgress = {
    ...current,
    bestScore: Math.max(current.bestScore, score),
    bestWave: Math.max(current.bestWave, waveReached),
    bestStars: Math.max(current.bestStars, stars),
    victories: current.victories + (won ? 1 : 0),
  };
  saveProgress(updated);
  return { progress: updated, isNewBestScore, isNewBestWave };
}
