import { PHYSICS } from './constants';
import type {
  CloudIsland,
  MushroomBumper,
  ProjectileState,
  Vec2,
} from './types';

export interface ClampedPull {
  x: number;
  y: number;
  dist: number;
  canLaunch: boolean;
}

export function clampPullVector(dx: number, dy: number): ClampedPull {
  const rawDist = Math.hypot(dx, dy);
  if (rawDist < PHYSICS.cancelPull) {
    return { x: dx, y: dy, dist: rawDist, canLaunch: false };
  }
  if (rawDist > PHYSICS.maxPull) {
    const scale = PHYSICS.maxPull / rawDist;
    return {
      x: dx * scale,
      y: dy * scale,
      dist: PHYSICS.maxPull,
      canLaunch: true,
    };
  }
  return { x: dx, y: dy, dist: rawDist, canLaunch: true };
}

export function computeLaunchVelocity(pull: Vec2): Vec2 {
  return {
    x: pull.x * PHYSICS.launchScale,
    y: pull.y * PHYSICS.launchScale,
  };
}

export interface StepProjectileResult {
  state: ProjectileState;
  bouncedMushroom: boolean;
}

export function stepProjectile(
  prev: ProjectileState,
  dtSec: number,
  windAccel: number,
  mushroom: MushroomBumper | null,
): StepProjectileResult {
  let vx = prev.vx + windAccel * dtSec;
  let vy = prev.vy + PHYSICS.gravity * dtSec;
  let x = prev.x + vx * dtSec;
  let y = prev.y + vy * dtSec;
  let bouncedMushroom = false;

  if (mushroom && mushroom.cooldownSec <= 0) {
    const dx = x - mushroom.x;
    const dy = y - mushroom.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PHYSICS.heroRadius + mushroom.radius;
    if (dist < minDist) {
      // Push cleanly outside cap surface so subsequent substeps stay crisp
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : -1;
      x = mushroom.x + nx * (minDist + 1);
      y = mushroom.y + ny * (minDist + 1);

      vy = -Math.max(
        PHYSICS.mushroomMinBounceVy,
        Math.abs(vy) * PHYSICS.mushroomBounceRestitution,
      );
      vx *= PHYSICS.mushroomVxDamp;
      bouncedMushroom = true;
    }
  }

  return {
    state: { x, y, vx, vy },
    bouncedMushroom,
  };
}

export function computePreviewDots(
  startPos: Vec2,
  launchVel: Vec2,
  windAccel: number,
  mushroom: MushroomBumper | null,
): Vec2[] {
  const totalSteps = Math.max(
    PHYSICS.previewDotCount,
    Math.round(PHYSICS.previewDurationSec / PHYSICS.dtSec),
  );
  const simMushroom: MushroomBumper | null = mushroom
    ? { ...mushroom, cooldownSec: 0 }
    : null;

  let state: ProjectileState = {
    x: startPos.x,
    y: startPos.y,
    vx: launchVel.x,
    vy: launchVel.y,
  };

  const dots: Vec2[] = [];
  const stepInterval = totalSteps / PHYSICS.previewDotCount;
  let nextSampleStep = stepInterval;

  for (let i = 1; i <= totalSteps; i += 1) {
    if (simMushroom && simMushroom.cooldownSec > 0) {
      simMushroom.cooldownSec = Math.max(
        0,
        simMushroom.cooldownSec - PHYSICS.dtSec,
      );
    }
    const res = stepProjectile(state, PHYSICS.dtSec, windAccel, simMushroom);
    state = res.state;
    if (res.bouncedMushroom && simMushroom) {
      simMushroom.cooldownSec = PHYSICS.mushroomCooldownSec;
    }
    if (i >= Math.round(nextSampleStep) && dots.length < PHYSICS.previewDotCount) {
      dots.push({ x: state.x, y: state.y });
      nextSampleStep += stepInterval;
    }
  }

  return dots;
}

export function checkCloudLanding(
  prevPos: Vec2,
  nextPos: Vec2,
  vy: number,
  cloud: CloudIsland,
  prevCloudY: number,
  nextCloudY: number,
): boolean {
  if (vy < 0) return false;
  const r = PHYSICS.heroRadius;
  const prevBottom = prevPos.y + r;
  const nextBottom = nextPos.y + r;
  const crossedTop =
    prevBottom <= prevCloudY + 4 && nextBottom >= nextCloudY - 2;
  if (!crossedTop) return false;

  const span = cloud.halfWidth + PHYSICS.cloudEdgeLip;
  return nextPos.x >= cloud.x - span && nextPos.x <= cloud.x + span;
}
