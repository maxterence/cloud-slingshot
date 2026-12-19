import { describe, expect, it } from 'vitest';
import { PHYSICS } from '../constants';
import {
  checkCloudLanding,
  clampPullVector,
  computePreviewDots,
  stepProjectile,
} from '../physics';
import type { CloudIsland, MushroomBumper } from '../types';

function makeCloud(overrides: Partial<CloudIsland> = {}): CloudIsland {
  return {
    id: 1,
    index: 1,
    x: 260,
    y: 380,
    restY: 380,
    halfWidth: 48,
    kind: 'normal',
    driftAmp: 0,
    driftPeriodSec: 4,
    driftPhase: 0,
    settlingToRest: false,
    settleTimerSec: 0,
    settleStartY: 380,
    bounceY: 0,
    bounceVy: 0,
    ...overrides,
  };
}

describe('slingshot physics', () => {
  it('clamps pull vector to maxPull and enforces 16px cancel deadzone', () => {
    const cancelled = clampPullVector(8, 10);
    expect(cancelled.canLaunch).toBe(false);
    expect(cancelled.dist).toBeCloseTo(Math.hypot(8, 10), 4);

    const maxed = clampPullVector(300, 400);
    expect(maxed.canLaunch).toBe(true);
    expect(maxed.dist).toBeCloseTo(PHYSICS.maxPull, 4);
    expect(Math.hypot(maxed.x, maxed.y)).toBeCloseTo(PHYSICS.maxPull, 4);
  });

  it('produces preview dots matching live stepProjectile exactly (with wind)', () => {
    const start = { x: 88, y: 412 };
    const launch = { x: 260, y: -480 };
    const wind = -120;

    const dots = computePreviewDots(start, launch, wind, null);
    expect(dots).toHaveLength(PHYSICS.previewDotCount);

    // Manually step live projectile for exact duration of the last dot
    let state = { x: start.x, y: start.y, vx: launch.x, vy: launch.y };
    const totalSteps = Math.round(PHYSICS.previewDurationSec / PHYSICS.dtSec);
    for (let i = 0; i < totalSteps; i += 1) {
      state = stepProjectile(state, PHYSICS.dtSec, wind, null).state;
    }

    const lastDot = dots[dots.length - 1];
    expect(lastDot.x).toBeCloseTo(state.x, 3);
    expect(lastDot.y).toBeCloseTo(state.y, 3);
  });

  it('matches live stepProjectile exactly across a mushroom bounce', () => {
    const start = { x: 100, y: 300 };
    const launch = { x: 200, y: 0 };
    const mushroom: MushroomBumper = {
      id: 1,
      x: 130,
      y: 330,
      radius: 22,
      cooldownSec: 0,
      wobbleSec: 0,
    };

    const withBounce = computePreviewDots(start, launch, 0, mushroom);
    const noBounce = computePreviewDots(start, launch, 0, null);
    expect(withBounce[withBounce.length - 1].y).toBeLessThan(
      noBounce[noBounce.length - 1].y - 30,
    );

    // Verify exact parity with live stepping
    const liveMushroom: MushroomBumper = { ...mushroom, cooldownSec: 0 };
    let state = { x: start.x, y: start.y, vx: launch.x, vy: launch.y };
    const totalSteps = Math.round(PHYSICS.previewDurationSec / PHYSICS.dtSec);
    for (let i = 0; i < totalSteps; i += 1) {
      if (liveMushroom.cooldownSec > 0) {
        liveMushroom.cooldownSec = Math.max(0, liveMushroom.cooldownSec - PHYSICS.dtSec);
      }
      const res = stepProjectile(state, PHYSICS.dtSec, 0, liveMushroom);
      state = res.state;
      if (res.bouncedMushroom) {
        liveMushroom.cooldownSec = PHYSICS.mushroomCooldownSec;
      }
    }
    expect(withBounce[withBounce.length - 1].x).toBeCloseTo(state.x, 3);
    expect(withBounce[withBounce.length - 1].y).toBeCloseTo(state.y, 3);
  });

  it('detects swept top-surface landing including moving cloud surface and coyote lip', () => {
    const cloud = makeCloud({ x: 250, y: 400, halfWidth: 44 });
    // Center crossing downward
    expect(
      checkCloudLanding({ x: 250, y: 378 }, { x: 250, y: 388 }, 200, cloud, 400, 400),
    ).toBe(true);
    // Moving upward from below must NOT land
    expect(
      checkCloudLanding({ x: 250, y: 392 }, { x: 250, y: 378 }, -200, cloud, 400, 400),
    ).toBe(false);
    // Just within +6px coyote lip on right edge
    expect(
      checkCloudLanding({ x: 298, y: 378 }, { x: 298, y: 388 }, 150, cloud, 400, 400),
    ).toBe(true);
    // Way past edge misses
    expect(
      checkCloudLanding({ x: 310, y: 378 }, { x: 310, y: 388 }, 150, cloud, 400, 400),
    ).toBe(false);
  });
});
