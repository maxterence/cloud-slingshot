import type { SoundEvent } from './types';

const PERFECT_NOTES_HZ = [523.25, 659.25, 783.99, 1046.5];

export class SlingshotAudio {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  unlock(): void {
    const AudioCtx =
      typeof globalThis !== 'undefined'
        ? (globalThis.AudioContext ??
          (globalThis as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext)
        : undefined;
    if (!AudioCtx) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state !== 'running') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore restricted environments
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  play(event: SoundEvent, detail?: { streak?: number }): void {
    if (this.muted) return;
    if (!this.ctx) this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;

    try {
      switch (event) {
        case 'stretch':
          this.playTone(ctx, 260, 310, 0.045, 0.05, 'triangle');
          break;
        case 'launch':
          this.playTone(ctx, 240, 560, 0.14, 0.13, 'sine');
          break;
        case 'mushroom':
          this.playTone(ctx, 220, 620, 0.18, 0.16, 'sine');
          break;
        case 'star':
          this.playArpeggio(ctx, [880, 1174.66], 0.055, 0.11, 'sine');
          break;
        case 'land':
          this.playTone(ctx, 220, 140, 0.08, 0.09, 'triangle');
          break;
        case 'perfect': {
          const idx = Math.min(
            PERFECT_NOTES_HZ.length - 1,
            Math.max(0, (detail?.streak ?? 1) - 1),
          );
          const root = PERFECT_NOTES_HZ[idx];
          this.playArpeggio(ctx, [root, root * 1.25, root * 1.5], 0.045, 0.12, 'sine');
          break;
        }
        case 'heart':
          this.playArpeggio(ctx, [587.33, 783.99, 1046.5], 0.06, 0.13, 'triangle');
          break;
        case 'unlock':
          this.playArpeggio(ctx, [523.25, 659.25, 783.99, 1046.5, 1318.51], 0.06, 0.13, 'sine');
          break;
        case 'fall':
          this.playTone(ctx, 360, 150, 0.28, 0.1, 'sine');
          break;
        case 'gameover':
          this.playArpeggio(ctx, [440, 392, 329.63], 0.14, 0.11, 'triangle');
          break;
      }
    } catch {
      // Ignore scheduling failures
    }
  }

  private playTone(
    ctx: AudioContext,
    startHz: number,
    endHz: number,
    dur: number,
    vol: number,
    type: OscillatorType,
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + dur);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playArpeggio(
    ctx: AudioContext,
    notes: number[],
    stepSec: number,
    vol: number,
    type: OscillatorType,
  ): void {
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const start = now + i * stepSec;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(vol, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  }
}
