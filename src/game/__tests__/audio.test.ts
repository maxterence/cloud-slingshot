import { afterEach, describe, expect, it, vi } from 'vitest';
import { SlingshotAudio } from '../audio';

class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

function stubAudio() {
  const stats = { created: 0, resumed: 0, osc: 0 };
  class FakeAudioContext {
    state: AudioContextState = 'suspended';
    currentTime = 0;
    destination = {};
    constructor() {
      stats.created += 1;
    }
    resume() {
      stats.resumed += 1;
      this.state = 'running';
      return Promise.resolve();
    }
    createOscillator() {
      stats.osc += 1;
      return {
        type: 'sine',
        frequency: new FakeParam(),
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    }
    createGain() {
      return { gain: new FakeParam(), connect: vi.fn() };
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext);
  return stats;
}

describe('SlingshotAudio', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('unlocks once, plays when unmuted, and suppresses when muted', () => {
    const stats = stubAudio();
    const audio = new SlingshotAudio(false);
    audio.unlock();
    audio.unlock();
    expect(stats.created).toBe(1);
    expect(stats.resumed).toBe(1);

    audio.play('perfect', { streak: 2 });
    expect(stats.osc).toBeGreaterThan(0);

    const before = stats.osc;
    audio.setMuted(true);
    audio.play('launch');
    expect(stats.osc).toBe(before);
  });

  it('no-ops cleanly when AudioContext is missing', () => {
    vi.stubGlobal('AudioContext', undefined);
    const audio = new SlingshotAudio(false);
    expect(() => audio.unlock()).not.toThrow();
    expect(() => audio.play('star')).not.toThrow();
  });
});
