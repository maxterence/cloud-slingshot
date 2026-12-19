import { describe, expect, it } from 'vitest';
import { PHYSICS, SCORING } from '../constants';
import { CloudSlingshotEngine } from '../engine';
import type { SoundEvent } from '../types';

function advance(engine: CloudSlingshotEngine, totalSec: number): void {
  let remainingMs = totalSec * 1000;
  while (remainingMs > 0) {
    const dt = Math.min(20, remainingMs);
    engine.step(dt);
    remainingMs -= dt;
  }
}

function solvePullFor(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  flightSec = 0.85,
): { dx: number; dy: number } {
  // Neglecting wind: x(t) = x0 + vx*t, y(t) = y0 + vy*t + 0.5*g*t^2
  const vx = (toX - fromX) / flightSec;
  const vy = (toY - fromY - 0.5 * PHYSICS.gravity * flightSec * flightSec) / flightSec;
  return {
    dx: -vx / PHYSICS.launchScale,
    dy: -vy / PHYSICS.launchScale,
  };
}

describe('CloudSlingshotEngine', () => {
  it('cancels launches shorter than 16px without losing a heart', () => {
    const engine = new CloudSlingshotEngine({ rng: () => 0.2 });
    engine.beginAim(100, 300);
    engine.updateAim(105, 308);
    expect(engine.releaseAim()).toBe(false);
    expect(engine.getHudSnapshot().phase).toBe('aiming');
    expect(engine.getHudSnapshot().hearts).toBe(3);
  });

  it('commits Perfect landing score, advances cloud, and restores heart on 3rd Perfect', () => {
    const events: SoundEvent[] = [];
    const engine = new CloudSlingshotEngine({
      rng: () => 0.15,
      onEvent: (e) => events.push(e),
    });

    // Drop once off the side to go down to 2 hearts
    engine.beginAim(200, 300);
    engine.updateAim(310, 260); // fires backward-left off screen
    expect(engine.releaseAim()).toBe(true);
    advance(engine, 2.2);
    expect(engine.getHudSnapshot().hearts).toBe(2);
    expect(engine.getHudSnapshot().phase).toBe('aiming');

    // Chain 3 exact center Perfect landings
    for (let i = 0; i < 3; i += 1) {
      const stage = engine.getStage();
      const hero = engine.getHero();
      const pull = solvePullFor(
        hero.x,
        hero.y,
        stage.targetCloud.x,
        stage.targetCloud.restY - PHYSICS.heroRadius,
        0.92,
      );
      engine.beginAim(200, 300);
      engine.updateAim(200 + pull.dx, 300 + pull.dy);
      expect(engine.releaseAim()).toBe(true);
      advance(engine, 1.5);
    }

    const hud = engine.getHudSnapshot();
    expect(hud.cloudCount).toBe(3);
    expect(hud.hearts).toBe(3); // Restored +1 heart!
    expect(events).toContain('perfect');
    expect(events).toContain('heart');
    expect(hud.score).toBeGreaterThanOrEqual(
      SCORING.perfectBaseScore * (1 + 2 + 3),
    );
  });

  it('reverts a mid-flight collected star when falling off (anti-farming)', () => {
    const engine = new CloudSlingshotEngine({ rng: () => 0.15 });
    const star = engine.getStage().star!;
    expect(star).not.toBeNull();

    // Place star right on a guaranteed overshoot arc so hero grabs it mid-flight then falls off right
    const hero = engine.getHero();
    star.x = hero.x + 85;
    star.y = hero.y - 45;
    engine.beginAim(200, 300);
    engine.updateAim(200 - 105, 300 + 60); // strong launch right through star, overshooting target
    expect(engine.releaseAim()).toBe(true);

    // Mid-flight after grabbing star, it is marked collected (pending)
    advance(engine, 0.25);
    expect(star.collected).toBe(true);

    // Wait through overshoot fall + respawn
    advance(engine, 2.6);
    const hud = engine.getHudSnapshot();
    expect(hud.hearts).toBe(2);
    expect(hud.runStars).toBe(0);
    expect(hud.totalStars).toBe(0);
    expect(hud.score).toBe(0);
    expect(engine.getStage().star!.collected).toBe(false);
  });

  it('resets harmlessly to aiming and clears perfectStreak when landing back on current cloud', () => {
    const engine = new CloudSlingshotEngine({ rng: () => 0.15 });
    // First score 1 Perfect to build streak
    const stage = engine.getStage();
    const hero = engine.getHero();
    const pull = solvePullFor(
      hero.x,
      hero.y,
      stage.targetCloud.x,
      stage.targetCloud.restY - PHYSICS.heroRadius,
      0.72,
    );
    engine.beginAim(200, 300);
    engine.updateAim(200 + pull.dx, 300 + pull.dy);
    engine.releaseAim();
    advance(engine, 1.5);
    expect(engine.getHudSnapshot().perfectStreak).toBe(1);

    // Straight gentle vertical hop lands back on current cloud
    engine.beginAim(200, 300);
    engine.updateAim(200, 355);
    expect(engine.releaseAim()).toBe(true);
    advance(engine, 1.5);

    const hud = engine.getHudSnapshot();
    expect(hud.phase).toBe('aiming');
    expect(hud.hearts).toBe(3);
    expect(hud.perfectStreak).toBe(0);
  });

  it('commits ice cloud scoring only on full stop and falls when sliding off', () => {
    const engine = new CloudSlingshotEngine({ rng: () => 0.15 });
    // Place an ice target cloud directly for deterministic sliding test
    const stage = engine.getStage();
    stage.targetCloud.kind = 'ice';
    stage.targetCloud.halfWidth = 42;
    stage.windAccel = 0;

    // Fast flat shot lands near right edge and slides right off
    const hero = engine.getHero();
    const pull = solvePullFor(
      hero.x,
      hero.y,
      stage.targetCloud.x + 28,
      stage.targetCloud.restY - PHYSICS.heroRadius,
      0.32,
    );
    engine.beginAim(200, 300);
    engine.updateAim(200 + pull.dx, 300 + pull.dy);
    expect(engine.releaseAim()).toBe(true);

    advance(engine, 2.2);
    expect(engine.getHudSnapshot().hearts).toBe(2);
    expect(engine.getHudSnapshot().cloudCount).toBe(0);
  });

  it('catches short gentle horizontal pulls on currentCloud and re-centers heroX', () => {
    const engine = new CloudSlingshotEngine({ rng: () => 0.15 });
    const startX = engine.getHero().x;
    engine.beginAim(200, 300);
    engine.updateAim(176, 306); // pull = (+24, -6), gentle low horizontal hop
    expect(engine.releaseAim()).toBe(true);
    advance(engine, 1.0);

    const hud = engine.getHudSnapshot();
    expect(hud.phase).toBe('aiming');
    expect(hud.hearts).toBe(3);
    expect(engine.getHero().x).toBeCloseTo(startX, 3);
  });

  it('commits a collected star only upon landing on the target cloud', () => {
    const engine = new CloudSlingshotEngine({ rng: () => 0.15 });
    const stage = engine.getStage();
    const hero = engine.getHero();
    const star = stage.star!;

    // Place star right at target center so hero definitely grabs it AND lands Perfect
    star.x = stage.targetCloud.x;
    star.y = stage.targetCloud.restY - PHYSICS.heroRadius - 20;

    const pull = solvePullFor(
      hero.x,
      hero.y,
      stage.targetCloud.x,
      stage.targetCloud.restY - PHYSICS.heroRadius,
      0.92,
    );
    engine.beginAim(200, 300);
    engine.updateAim(200 + pull.dx, 300 + pull.dy);
    engine.releaseAim();
    advance(engine, 1.6);

    const hud = engine.getHudSnapshot();
    expect(hud.cloudCount).toBe(1);
    expect(hud.runStars).toBe(1);
    expect(hud.totalStars).toBe(1);
    expect(hud.score).toBe(SCORING.perfectBaseScore + SCORING.starBonusScore);
  });

  it('triggers gameover after losing all 3 hearts and protects locked skins', () => {
    const engine = new CloudSlingshotEngine({ rng: () => 0.15 });
    expect(engine.selectSkin('bunny')).toBe(false);
    expect(engine.getHudSnapshot().activeSkin).toBe('cat');

    for (let i = 0; i < 3; i += 1) {
      engine.beginAim(200, 300);
      engine.updateAim(310, 260);
      engine.releaseAim();
      advance(engine, 2.2);
    }
    expect(engine.getHudSnapshot().phase).toBe('gameover');
    expect(engine.getHudSnapshot().hearts).toBe(0);
  });
});
