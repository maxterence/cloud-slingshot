import { SKINS } from './constants';
import type { SkinId } from './types';

const STORAGE_KEY = 'cloud_slingshot_progress_v1';

export interface SavedProgress {
  bestScore: number;
  bestCloud: number;
  totalStars: number;
  activeSkin: SkinId;
  muted: boolean;
}

const DEFAULT_PROGRESS: SavedProgress = {
  bestScore: 0,
  bestCloud: 0,
  totalStars: 0,
  activeSkin: 'cat',
  muted: false,
};

function getDefaultStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function getUnlockedSkins(totalStars: number): SkinId[] {
  const safeStars = Math.max(0, Math.floor(totalStars));
  return SKINS.filter((s) => safeStars >= s.requiredStars).map((s) => s.id);
}

export function loadProgress(storage?: Storage): SavedProgress {
  const target = storage ?? getDefaultStorage();
  if (!target) return { ...DEFAULT_PROGRESS };
  try {
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const totalStars =
      typeof parsed.totalStars === 'number' && Number.isFinite(parsed.totalStars)
        ? Math.max(0, Math.floor(parsed.totalStars))
        : 0;
    const unlocked = getUnlockedSkins(totalStars);
    const activeSkin: SkinId =
      parsed.activeSkin && unlocked.includes(parsed.activeSkin)
        ? parsed.activeSkin
        : 'cat';

    return {
      bestScore:
        typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
          ? Math.max(0, Math.floor(parsed.bestScore))
          : 0,
      bestCloud:
        typeof parsed.bestCloud === 'number' && Number.isFinite(parsed.bestCloud)
          ? Math.max(0, Math.floor(parsed.bestCloud))
          : 0,
      totalStars,
      activeSkin,
      muted: Boolean(parsed.muted),
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveProgress(
  progress: SavedProgress,
  storage?: Storage,
): void {
  const target = storage ?? getDefaultStorage();
  if (!target) return;
  try {
    target.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or SecurityError in private mode
  }
}
