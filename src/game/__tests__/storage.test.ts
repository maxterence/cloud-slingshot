import { describe, expect, it } from 'vitest';
import {
  getUnlockedSkins,
  loadProgress,
  saveProgress,
} from '../storage';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => {
      map.delete(k);
    },
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function throwingStorage(): Storage {
  const fail = () => {
    const err = new Error('blocked');
    err.name = 'SecurityError';
    throw err;
  };
  return {
    length: 0,
    clear: fail,
    getItem: fail,
    key: fail,
    removeItem: fail,
    setItem: fail,
  };
}

describe('cloud slingshot storage', () => {
  it('computes cumulative skin unlock milestones without spending stars', () => {
    expect(getUnlockedSkins(0)).toEqual(['cat']);
    expect(getUnlockedSkins(7)).toEqual(['cat']);
    expect(getUnlockedSkins(8)).toEqual(['cat', 'bunny']);
    expect(getUnlockedSkins(20)).toEqual(['cat', 'bunny', 'capybara']);
    expect(getUnlockedSkins(35)).toEqual(['cat', 'bunny', 'capybara', 'shiba']);
  });

  it('round-trips progress safely and falls back when storage throws', () => {
    const mem = memoryStorage();
    saveProgress(
      {
        bestScore: 420,
        bestCloud: 12,
        totalStars: 15,
        activeSkin: 'bunny',
        muted: true,
      },
      mem,
    );
    expect(loadProgress(mem)).toEqual({
      bestScore: 420,
      bestCloud: 12,
      totalStars: 15,
      activeSkin: 'bunny',
      muted: true,
    });

    const broken = throwingStorage();
    expect(() => loadProgress(broken)).not.toThrow();
    expect(loadProgress(broken)).toEqual({
      bestScore: 0,
      bestCloud: 0,
      totalStars: 0,
      activeSkin: 'cat',
      muted: false,
    });
    expect(() =>
      saveProgress(
        {
          bestScore: 99,
          bestCloud: 4,
          totalStars: 3,
          activeSkin: 'cat',
          muted: false,
        },
        broken,
      ),
    ).not.toThrow();
  });
});
