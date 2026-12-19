import { PHYSICS, VIEWPORT } from './constants';
import { checkCloudLanding, stepProjectile } from './physics';
import type {
  CloudIsland,
  CloudKind,
  FloatingStar,
  MushroomBumper,
  StageConfig,
} from './types';

export function cloudHalfWidthFor(cloudIndex: number): number {
  const taper = Math.min(1, Math.max(0, (cloudIndex - 1) / 24));
  return Math.round(52 - taper * 14); // 52 -> 38
}

export function isCloudReachable(
  fromCloud: CloudIsland,
  targetCloud: CloudIsland,
  windAccel: number,
): boolean {
  const maxSpeed = PHYSICS.maxPull * PHYSICS.launchScale;
  const startX = fromCloud.x;
  const startY = fromCloud.restY - PHYSICS.heroRadius;
  const targetRest: CloudIsland = { ...targetCloud, y: targetCloud.restY };

  // Test clean direct (mushroom-free) arcs within 35%..85% of max launch energy
  for (let powerFrac = 0.35; powerFrac <= 0.855; powerFrac += 0.05) {
    const speed = maxSpeed * powerFrac;
    for (let deg = 28; deg <= 76; deg += 4) {
      const rad = (deg * Math.PI) / 180;
      let state = {
        x: startX,
        y: startY,
        vx: Math.cos(rad) * speed,
        vy: -Math.sin(rad) * speed,
      };
      let prev = { x: state.x, y: state.y };

      for (let i = 0; i < 240; i += 1) {
        const next = stepProjectile(state, PHYSICS.dtSec, windAccel, null).state;
        // Require landing near the safer inner zone so real players have fair margin
        if (
          checkCloudLanding(
            prev,
            { x: next.x, y: next.y },
            next.vy,
            targetRest,
            targetRest.restY,
            targetRest.restY,
          ) &&
          Math.abs(next.x - targetRest.x) <= targetRest.halfWidth * 0.72
        ) {
          return true;
        }
        if (next.y > Math.max(fromCloud.restY, targetRest.restY) + 120) {
          break;
        }
        prev = { x: next.x, y: next.y };
        state = next;
      }
    }
  }

  return false;
}

export function generateNextStage(
  cloudIndex: number,
  fromCloud: CloudIsland,
  rng: () => number = Math.random,
): StageConfig {
  const halfWidth = cloudHalfWidthFor(cloudIndex);

  let kind: CloudKind = 'normal';
  let windAccel = 0;
  let wantMushroom = false;

  if (cloudIndex >= 5 && cloudIndex <= 8) {
    wantMushroom = rng() < 0.55;
  } else if (cloudIndex >= 9 && cloudIndex <= 13) {
    // At most 1 contraption: Mushroom OR Wind
    const roll = rng();
    if (roll < 0.42) wantMushroom = true;
    else if (roll < 0.85) {
      const dir = rng() < 0.5 ? -1 : 1;
      windAccel = Math.round(dir * (55 + rng() * 85));
    }
  } else if (cloudIndex >= 14) {
    // At most 1 primary cloud modifier (Drifting OR Ice)
    const modRoll = rng();
    if (modRoll < 0.36) kind = 'drifting';
    else if (modRoll < 0.68) kind = 'ice';

    // Plus at most 1 air/helper contraption (Wind OR Mushroom)
    const airRoll = rng();
    if (airRoll < 0.35) {
      const dir = rng() < 0.5 ? -1 : 1;
      windAccel = Math.round(dir * (60 + rng() * 110));
    } else if (airRoll < 0.62) {
      wantMushroom = true;
    }
  }

  const baseDxMin = VIEWPORT.targetMinScreenX - VIEWPORT.anchorX;
  const baseDxMax = VIEWPORT.targetMaxScreenX - VIEWPORT.anchorX;
  const baseDyMin = VIEWPORT.targetMinScreenY - VIEWPORT.anchorY;
  const baseDyMax = VIEWPORT.targetMaxScreenY - VIEWPORT.anchorY;

  let targetCloud: CloudIsland | null = null;
  let chosenWind = windAccel;

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const dx = Math.round(baseDxMin + rng() * (baseDxMax - baseDxMin));
    const dy = Math.round(baseDyMin + rng() * (baseDyMax - baseDyMin));
    const restY = fromCloud.restY + dy;

    const candidate: CloudIsland = {
      id: cloudIndex,
      index: cloudIndex,
      x: fromCloud.x + dx,
      y: restY,
      restY,
      halfWidth,
      kind,
      driftAmp: kind === 'drifting' ? Math.round(20 + rng() * 12) : 0,
      driftPeriodSec: kind === 'drifting' ? 3.4 + rng() * 1.0 : 4,
      driftPhase: rng() * Math.PI * 2,
      settlingToRest: false,
      settleTimerSec: 0,
      settleStartY: restY,
      bounceY: 0,
      bounceVy: 0,
    };

    const testWind = attempt > 12 ? 0 : windAccel;
    if (isCloudReachable(fromCloud, candidate, testWind)) {
      targetCloud = candidate;
      chosenWind = testWind;
      break;
    }
  }

  // Deterministic safe fallback (always directly reachable)
  if (!targetCloud) {
    const restY = fromCloud.restY - 52;
    targetCloud = {
      id: cloudIndex,
      index: cloudIndex,
      x: fromCloud.x + 168,
      y: restY,
      restY,
      halfWidth,
      kind: 'normal',
      driftAmp: 0,
      driftPeriodSec: 4,
      driftPhase: 0,
      settlingToRest: false,
      settleTimerSec: 0,
      settleStartY: restY,
      bounceY: 0,
      bounceVy: 0,
    };
    chosenWind = 0;
  }

  // Optional bouncy mushroom positioned as a playful mid-air boost / recovery puff
  let mushroom: MushroomBumper | null = null;
  if (wantMushroom) {
    const midX = fromCloud.x + (targetCloud.x - fromCloud.x) * (0.44 + rng() * 0.14);
    const midY = Math.max(fromCloud.restY, targetCloud.restY) + 18 + rng() * 18;
    mushroom = {
      id: cloudIndex,
      x: midX,
      y: midY,
      radius: PHYSICS.mushroomRadius,
      cooldownSec: 0,
      wobbleSec: 0,
    };
  }

  // Rewarding floating star along a high graceful arc between the two clouds
  const star: FloatingStar = {
    x: fromCloud.x + (targetCloud.x - fromCloud.x) * (0.42 + rng() * 0.2),
    y: Math.min(fromCloud.restY, targetCloud.restY) - 62 - rng() * 26,
    radius: 13,
    collected: false,
    committed: false,
    phase: rng() * Math.PI * 2,
  };

  return {
    currentCloud: fromCloud,
    targetCloud,
    windAccel: chosenWind,
    mushroom,
    star,
  };
}
