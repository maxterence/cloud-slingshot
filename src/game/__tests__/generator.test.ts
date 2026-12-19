import { describe, expect, it } from 'vitest';
import { VIEWPORT } from '../constants';
import { generateNextStage, isCloudReachable } from '../generator';
import type { CloudIsland } from '../types';

function makeAnchor(index = 0): CloudIsland {
  return {
    id: 0,
    index,
    x: VIEWPORT.anchorX,
    y: VIEWPORT.anchorY,
    restY: VIEWPORT.anchorY,
    halfWidth: 52,
    kind: 'normal',
    driftAmp: 0,
    driftPeriodSec: 4,
    driftPhase: 0,
    settlingToRest: false,
    settleTimerSec: 0,
    settleStartY: VIEWPORT.anchorY,
    bounceY: 0,
    bounceVy: 0,
  };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('stage generator & reachability guarantee', () => {
  it('generates 200 sequential stages that are 100% on-screen and directly reachable', () => {
    const rng = mulberry32(20261219);
    for (let cloudIndex = 1; cloudIndex <= 60; cloudIndex += 1) {
      for (let trial = 0; trial < 4; trial += 1) {
        const from = makeAnchor(cloudIndex - 1);
        const stage = generateNextStage(cloudIndex, from, rng);
        const dx = stage.targetCloud.x - from.x + VIEWPORT.anchorX;
        const dy = stage.targetCloud.restY - from.restY + VIEWPORT.anchorY;

        expect(dx).toBeGreaterThanOrEqual(VIEWPORT.targetMinScreenX - 1);
        expect(dx).toBeLessThanOrEqual(VIEWPORT.targetMaxScreenX + 1);
        expect(dy).toBeGreaterThanOrEqual(VIEWPORT.targetMinScreenY - 1);
        expect(dy).toBeLessThanOrEqual(VIEWPORT.targetMaxScreenY + 1);

        // Must have a direct, mushroom-free reachable shot
        expect(
          isCloudReachable(from, stage.targetCloud, stage.windAccel),
        ).toBe(true);

        // Verify contraption stacking rules from spec
        if (cloudIndex <= 4) {
          expect(stage.targetCloud.kind).toBe('normal');
          expect(stage.windAccel).toBe(0);
          expect(stage.mushroom).toBeNull();
          expect(stage.star).not.toBeNull();
        } else if (cloudIndex <= 8) {
          expect(stage.targetCloud.kind).toBe('normal');
          expect(stage.windAccel).toBe(0);
        } else if (cloudIndex <= 13) {
          expect(stage.targetCloud.kind).toBe('normal');
          // At most 1 of mushroom or wind
          expect(stage.windAccel !== 0 && stage.mushroom !== null).toBe(false);
        } else {
          // Never both wind AND mushroom together on top of a drifting/ice cloud
          expect(stage.windAccel !== 0 && stage.mushroom !== null).toBe(false);
        }
      }
    }
  });

  it('tapers cloud width cleanly down to a 38px halfWidth floor', () => {
    const rng = mulberry32(42);
    const early = generateNextStage(1, makeAnchor(0), rng);
    const late = generateNextStage(40, makeAnchor(39), rng);
    expect(early.targetCloud.halfWidth).toBeGreaterThanOrEqual(48);
    expect(late.targetCloud.halfWidth).toBeGreaterThanOrEqual(38);
    expect(late.targetCloud.halfWidth).toBeLessThan(early.targetCloud.halfWidth);
  });
});
