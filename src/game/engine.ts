import { PHYSICS, SCORING, SKINS, VIEWPORT } from './constants';
import { generateNextStage } from './generator';
import {
  checkCloudLanding,
  clampPullVector,
  computeLaunchVelocity,
  computePreviewDots,
  stepProjectile,
} from './physics';
import { getUnlockedSkins } from './storage';
import type {
  CloudIsland,
  FloatingText,
  GamePhase,
  HeroMood,
  HeroRenderState,
  HudSnapshot,
  Particle,
  SkinId,
  SoundEvent,
  StageConfig,
  TrailPoint,
  Vec2,
} from './types';

export interface EngineOptions {
  initialBestScore?: number;
  initialBestCloud?: number;
  initialTotalStars?: number;
  initialSkin?: SkinId;
  rng?: () => number;
  onEvent?: (event: SoundEvent, detail?: { streak?: number }) => void;
}

const TRAIL_COLORS = ['#FF9EB0', '#FFD480', '#9EE6C8', '#99D6FF', '#D7B2FF'];

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export class CloudSlingshotEngine {
  private readonly rng: () => number;
  private readonly onEvent?: (
    event: SoundEvent,
    detail?: { streak?: number },
  ) => void;

  private phase: GamePhase = 'aiming';
  private cloudCount = 0;
  private score = 0;
  private bestScore = 0;
  private bestCloud = 0;
  private isNewBest = false;
  private hearts: number = SCORING.maxHearts;
  private perfectStreak = 0;
  private runStars = 0;
  private totalStars = 0;
  private activeSkin: SkinId = 'cat';
  private hasLaunchedOnce = false;

  private stage!: StageConfig;
  private retiringCloud: CloudIsland | null = null;

  private cameraX = 0;
  private cameraY = 0;
  private glideStartCamX = 0;
  private glideStartCamY = 0;
  private glideTargetCamX = 0;
  private glideTargetCamY = 0;
  private glideTimerSec = 0;

  private heroX = 0;
  private heroY = 0;
  private heroVx = 0;
  private heroVy = 0;
  private squashX = 1;
  private squashY = 1;
  private squashVx = 0;
  private squashVy = 0;
  private heroAngle = 0;
  private heroMood: HeroMood = 'idle';
  private happyTimerSec = 0;

  private isAiming = false;
  private aimStart: Vec2 = { x: 0, y: 0 };
  private pullVec: Vec2 = { x: 0, y: 0 };
  private canLaunchPull = false;
  private lastTickPullBucket = 0;

  private accumulatorSec = 0;
  private simTimeSec = 0;
  private launchedUpward = false;
  private slidOffTarget = false;
  private respawnTimerSec = 0;
  private nextBlinkSec = 2.0;
  private blinkTimerSec = 0;
  private trailTimerSec = 0;

  private trail: TrailPoint[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

  constructor(options: EngineOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.onEvent = options.onEvent;
    this.bestScore = Math.max(0, Math.floor(options.initialBestScore ?? 0));
    this.bestCloud = Math.max(0, Math.floor(options.initialBestCloud ?? 0));
    this.totalStars = Math.max(0, Math.floor(options.initialTotalStars ?? 0));

    const unlocked = getUnlockedSkins(this.totalStars);
    this.activeSkin =
      options.initialSkin && unlocked.includes(options.initialSkin)
        ? options.initialSkin
        : 'cat';

    this.reset();
  }

  reset(): void {
    const startCloud: CloudIsland = {
      id: 0,
      index: 0,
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

    this.phase = 'aiming';
    this.cloudCount = 0;
    this.score = 0;
    this.isNewBest = false;
    this.hearts = SCORING.maxHearts;
    this.perfectStreak = 0;
    this.runStars = 0;

    this.stage = generateNextStage(1, startCloud, this.rng);
    this.retiringCloud = null;

    this.cameraX = 0;
    this.cameraY = 0;
    this.glideTimerSec = 0;

    this.placeHeroOnCurrentCloud();
    this.isAiming = false;
    this.pullVec = { x: 0, y: 0 };
    this.canLaunchPull = false;
    this.accumulatorSec = 0;
    this.simTimeSec = 0;
    this.respawnTimerSec = 0;
    this.trail = [];
    this.particles = [];
    this.floatingTexts = [];
  }

  selectSkin(skinId: SkinId): boolean {
    const unlocked = getUnlockedSkins(this.totalStars);
    if (!unlocked.includes(skinId)) return false;
    this.activeSkin = skinId;
    return true;
  }

  beginAim(logicalX: number, logicalY: number): void {
    if (this.phase !== 'aiming') return;
    this.isAiming = true;
    this.aimStart = { x: logicalX, y: logicalY };
    this.pullVec = { x: 0, y: 0 };
    this.canLaunchPull = false;
    this.lastTickPullBucket = 0;
  }

  updateAim(logicalX: number, logicalY: number): void {
    if (!this.isAiming || this.phase !== 'aiming') return;
    const clamped = clampPullVector(
      this.aimStart.x - logicalX,
      this.aimStart.y - logicalY,
    );
    this.pullVec = { x: clamped.x, y: clamped.y };
    this.canLaunchPull = clamped.canLaunch;

    if (clamped.canLaunch) {
      this.heroMood = 'charging';
      const power = clamped.dist / PHYSICS.maxPull;
      this.squashX = 1 + power * 0.34;
      this.squashY = 1 - power * 0.3;
      this.squashVx = 0;
      this.squashVy = 0;
      this.heroAngle = Math.atan2(clamped.y, clamped.x) * 0.16;

      const bucket = Math.floor(power * 4);
      if (bucket > this.lastTickPullBucket && bucket <= 3) {
        this.lastTickPullBucket = bucket;
        this.onEvent?.('stretch');
      }
    } else {
      this.heroMood = 'idle';
      this.squashX = 1;
      this.squashY = 1;
      this.squashVx = 0;
      this.squashVy = 0;
      this.heroAngle = 0;
    }
  }

  cancelAim(): void {
    this.isAiming = false;
    this.pullVec = { x: 0, y: 0 };
    this.canLaunchPull = false;
    if (this.phase === 'aiming') {
      this.heroMood = 'idle';
      this.squashVx = 0;
      this.squashVy = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.heroAngle = 0;
    }
  }

  releaseAim(): boolean {
    if (!this.isAiming || this.phase !== 'aiming') {
      this.cancelAim();
      return false;
    }

    const canLaunch = this.canLaunchPull;
    const pull = { ...this.pullVec };
    this.isAiming = false;
    this.pullVec = { x: 0, y: 0 };
    this.canLaunchPull = false;

    if (!canLaunch) {
      this.heroMood = 'idle';
      this.squashVx = 0;
      this.squashVy = 0;
      this.squashX = 1;
      this.squashY = 1;
      this.heroAngle = 0;
      return false;
    }

    const vel = computeLaunchVelocity(pull);
    this.heroVx = vel.x;
    this.heroVy = vel.y;
    this.phase = 'flying';
    this.heroMood = 'flying';
    this.triggerDuang(0.72, 1.34, 2.2, -2.6);
    this.stage.currentCloud.bounceVy = 75;
    this.hasLaunchedOnce = true;
    this.trailTimerSec = 0;
    this.accumulatorSec = 0;
    this.launchedUpward = vel.y < -15;
    this.slidOffTarget = false;

    this.spawnPuff(
      this.stage.currentCloud.x,
      this.stage.currentCloud.y,
      '#FFFFFF',
      6,
    );
    this.onEvent?.('launch');
    return true;
  }

  step(dtMs: number): void {
    const safeDtSec = Math.max(0, Math.min(PHYSICS.maxFrameDtSec, dtMs / 1000));
    if (safeDtSec <= 0) return;

    this.simTimeSec += safeDtSec;
    this.updateBlink(safeDtSec);
    this.updateEffects(safeDtSec);

    if (this.happyTimerSec > 0) {
      this.happyTimerSec = Math.max(0, this.happyTimerSec - safeDtSec);
      if (this.happyTimerSec <= 0 && this.phase === 'aiming' && !this.isAiming) {
        this.heroMood = 'idle';
      }
    }

    // Underdamped jelly spring for hero squash & stretch when not actively charging
    if (!this.isAiming) {
      const stiffness = 280;
      const damping = 10.5;
      const ax = (1 - this.squashX) * stiffness - this.squashVx * damping;
      const ay = (1 - this.squashY) * stiffness - this.squashVy * damping;
      this.squashVx += ax * safeDtSec;
      this.squashVy += ay * safeDtSec;
      this.squashX = Math.max(0.58, Math.min(1.55, this.squashX + this.squashVx * safeDtSec));
      this.squashY = Math.max(0.58, Math.min(1.55, this.squashY + this.squashVy * safeDtSec));
    }

    // Underdamped bouncy spring for cloud cushion dip & rebound
    this.updateCloudSpring(this.stage.currentCloud, safeDtSec);
    this.updateCloudSpring(this.stage.targetCloud, safeDtSec);
    if (this.retiringCloud) {
      this.updateCloudSpring(this.retiringCloud, safeDtSec);
    }

    // Tick mushroom wobble & cooldown
    if (this.stage.mushroom) {
      this.stage.mushroom.cooldownSec = Math.max(
        0,
        this.stage.mushroom.cooldownSec - safeDtSec,
      );
      this.stage.mushroom.wobbleSec = Math.max(
        0,
        this.stage.mushroom.wobbleSec - safeDtSec,
      );
    }

    if (this.phase === 'respawning') {
      this.updateDriftingCloud(this.stage.targetCloud, safeDtSec);
      this.respawnTimerSec -= safeDtSec;
      if (this.respawnTimerSec <= 0) {
        this.placeHeroOnCurrentCloud();
        this.triggerDuang(1.32, 0.72, -2.5, 3.0);
        this.stage.currentCloud.bounceVy = 85;
        this.phase = 'aiming';
        this.slidOffTarget = false;
        this.spawnPuff(this.heroX, this.heroY + 12, '#FFFDF9', 8);
      }
      return;
    }

    if (this.phase === 'gliding') {
      this.updateCameraGlide(safeDtSec);
      this.updateDriftingCloud(this.stage.targetCloud, safeDtSec);
      this.updateSettlingCloud(this.stage.currentCloud, safeDtSec);
      return;
    }

    if (this.phase === 'aiming') {
      this.updateDriftingCloud(this.stage.targetCloud, safeDtSec);
      this.updateSettlingCloud(this.stage.currentCloud, safeDtSec);
      return;
    }

    if (this.phase === 'gameover') {
      return;
    }

    // Fixed 1/120s simulation for flying & sliding
    this.accumulatorSec += safeDtSec;
    while (this.accumulatorSec >= PHYSICS.dtSec) {
      this.accumulatorSec -= PHYSICS.dtSec;
      if (this.phase === 'flying') {
        this.substepFlying();
      } else if (this.phase === 'sliding') {
        this.substepSliding();
      } else {
        break;
      }
    }
  }

  private substepFlying(): void {
    const dt = PHYSICS.dtSec;
    const prevTargetY = this.stage.targetCloud.y;
    this.updateDriftingCloud(this.stage.targetCloud, dt);
    const nextTargetY = this.stage.targetCloud.y;

    const prevPos = { x: this.heroX, y: this.heroY };
    const res = stepProjectile(
      { x: this.heroX, y: this.heroY, vx: this.heroVx, vy: this.heroVy },
      dt,
      this.stage.windAccel,
      this.stage.mushroom,
    );
    this.heroX = res.state.x;
    this.heroY = res.state.y;
    this.heroVx = res.state.vx;
    this.heroVy = res.state.vy;
    this.heroAngle = Math.max(-0.5, Math.min(0.5, this.heroVx * 0.0008));

    if (res.bouncedMushroom && this.stage.mushroom) {
      this.stage.mushroom.cooldownSec = PHYSICS.mushroomCooldownSec;
      this.stage.mushroom.wobbleSec = PHYSICS.mushroomWobbleSec;
      this.triggerDuang(0.68, 1.38, 2.8, -3.2);
      this.spawnPuff(
        this.stage.mushroom.x,
        this.stage.mushroom.y - 10,
        '#FFC1D6',
        8,
      );
      this.onEvent?.('mushroom');
    }

    // Rainbow trail
    this.trailTimerSec += dt;
    if (this.trailTimerSec >= 0.018) {
      this.trailTimerSec = 0;
      const color =
        TRAIL_COLORS[Math.floor(this.simTimeSec * 18) % TRAIL_COLORS.length];
      this.trail.push({
        x: this.heroX,
        y: this.heroY,
        lifeSec: 0,
        maxLifeSec: 0.36,
        color,
      });
    }

    // Pending star collection (committed only upon successful landing!)
    const star = this.stage.star;
    if (star && !star.collected) {
      const dist = Math.hypot(this.heroX - star.x, this.heroY - star.y);
      if (dist <= PHYSICS.heroRadius + star.radius + 4) {
        star.collected = true;
        this.spawnBurst(star.x, star.y, '#FFD766', 10, 'star');
        this.spawnText(star.x, star.y - 12, '★!', '#E0921B', 0.95);
        this.onEvent?.('star');
      }
    }

    // Swept landing on target cloud (skipped if hero already slid off its icy edge)
    if (
      !this.slidOffTarget &&
      checkCloudLanding(
        prevPos,
        { x: this.heroX, y: this.heroY },
        this.heroVy,
        this.stage.targetCloud,
        prevTargetY,
        nextTargetY,
      )
    ) {
      this.heroY = this.stage.targetCloud.y - PHYSICS.heroRadius;
      if (this.stage.targetCloud.kind === 'ice') {
        this.heroVx *= PHYSICS.iceImpactDamp;
        this.heroVy = 0;
        this.phase = 'sliding';
        this.triggerDuang(1.42, 0.64, -3.4, 4.2);
        this.stage.targetCloud.bounceVy = 125;
        this.spawnPuff(this.heroX, this.stage.targetCloud.y, '#DDF4FF', 6);
        this.onEvent?.('land');
      } else {
        this.commitLanding();
      }
      return;
    }

    // Harmless return landing back on current cloud for upward/gentle launches
    if (
      this.launchedUpward &&
      !this.slidOffTarget &&
      this.heroVy > 0 &&
      checkCloudLanding(
        prevPos,
        { x: this.heroX, y: this.heroY },
        this.heroVy,
        this.stage.currentCloud,
        this.stage.currentCloud.y,
        this.stage.currentCloud.y,
      )
    ) {
      // Revert any un-committed star so returning to start cloud never hides it invisibly
      if (this.stage.star && !this.stage.star.committed) {
        this.stage.star.collected = false;
      }
      this.perfectStreak = 0;
      this.heroVx = 0;
      this.heroVy = 0;
      this.heroX = this.stage.currentCloud.x;
      this.heroY = this.stage.currentCloud.y - PHYSICS.heroRadius;
      this.heroAngle = 0;
      this.triggerDuang(1.42, 0.64, -3.4, 4.2);
      this.stage.currentCloud.bounceVy = 125;
      this.accumulatorSec = 0;
      this.phase = 'aiming';
      this.heroMood = 'idle';
      this.onEvent?.('land');
      return;
    }

    // Mood switch when falling below the cloud line
    if (this.heroVy > 220 && this.heroY > this.stage.currentCloud.restY + 25) {
      this.heroMood = 'falling';
    }

    // Out-of-bounds fall
    const fallBottom = this.cameraY + VIEWPORT.height + VIEWPORT.fallMarginBelow;
    if (
      this.heroY > fallBottom ||
      this.heroX < this.cameraX - 110 ||
      this.heroX > this.cameraX + VIEWPORT.width + 110
    ) {
      this.handleFall();
    }
  }

  private substepSliding(): void {
    const dt = PHYSICS.dtSec;
    const target = this.stage.targetCloud;
    this.updateDriftingCloud(target, dt);

    const sign = Math.sign(this.heroVx);
    const nextSpeed = Math.max(0, Math.abs(this.heroVx) - PHYSICS.iceDecel * dt);
    this.heroVx = sign * nextSpeed;
    this.heroX += this.heroVx * dt;
    this.heroY = target.y - PHYSICS.heroRadius;
    this.heroAngle = this.heroVx * 0.0012;

    if (Math.abs(this.heroVx) > 25 && this.rng() < 0.25) {
      this.particles.push({
        x: this.heroX - sign * 8,
        y: target.y - 2,
        vx: -this.heroVx * 0.15 + (this.rng() - 0.5) * 20,
        vy: -15 - this.rng() * 20,
        size: 3.5,
        color: '#E5F7FF',
        lifeSec: 0,
        maxLifeSec: 0.28,
        rotation: 0,
        vRot: 0,
        kind: 'puff',
      });
    }

    // Slid off the icy edge → resume falling and prevent headwind from catching back onto the cloud!
    const span = target.halfWidth + PHYSICS.cloudEdgeLip;
    if (Math.abs(this.heroX - target.x) > span) {
      this.slidOffTarget = true;
      this.phase = 'flying';
      this.heroVy = 15;
      this.heroMood = 'falling';
      return;
    }

    if (Math.abs(this.heroVx) < PHYSICS.iceStopSpeed) {
      this.heroVx = 0;
      this.commitLanding();
    }
  }

  private commitLanding(): void {
    const target = this.stage.targetCloud;
    const prevCloud = this.stage.currentCloud;
    const distFromCenter = Math.abs(this.heroX - target.x);
    const isPerfect = distFromCenter <= PHYSICS.nestHalfWidth;

    this.heroVx = 0;
    this.heroVy = 0;
    this.heroAngle = 0;
    this.heroY = target.y - PHYSICS.heroRadius;
    if (isPerfect) {
      this.triggerDuang(1.48, 0.58, -4.2, 5.2);
      target.bounceVy = 165;
    } else {
      this.triggerDuang(1.42, 0.64, -3.4, 4.2);
      target.bounceVy = 125;
    }
    this.heroMood = 'happy';
    this.happyTimerSec = 0.85;

    // Score & Perfect streak
    if (isPerfect) {
      this.perfectStreak += 1;
      const mult = Math.min(SCORING.perfectMaxMultiplier, this.perfectStreak);
      const pts = SCORING.perfectBaseScore * mult;
      this.score += pts;
      this.spawnBurst(target.x, target.y - 14, '#FFD166', 12, 'star');
      this.spawnText(
        target.x,
        target.y - 46,
        this.perfectStreak >= 2 ? `Perfect! x${mult}` : 'Perfect!',
        '#E68A1E',
        1.15,
      );
      this.onEvent?.('perfect', { streak: this.perfectStreak });

      // Recover +1 heart every 3 consecutive Perfects
      if (
        this.perfectStreak % SCORING.perfectsPerHeart === 0 &&
        this.hearts < SCORING.maxHearts
      ) {
        this.hearts += 1;
        this.spawnBurst(this.heroX, this.heroY - 12, '#FF85A1', 8, 'heart');
        this.spawnText(this.heroX, this.heroY - 72, '+1 ♥', '#E85D7D', 1.05);
        this.onEvent?.('heart');
      }
    } else {
      this.perfectStreak = 0;
      this.score += SCORING.normalLandScore;
      this.spawnPuff(this.heroX, target.y, '#FFFFFF', 7);
      this.spawnText(
        this.heroX,
        target.y - 42,
        `+${SCORING.normalLandScore}`,
        '#6D5240',
        0.95,
      );
      this.onEvent?.('land');
    }

    // Commit pending star now that landing succeeded!
    const star = this.stage.star;
    if (star && star.collected && !star.committed) {
      const prevUnlockedCount = getUnlockedSkins(this.totalStars).length;
      star.committed = true;
      this.runStars += 1;
      this.totalStars += 1;
      this.score += SCORING.starBonusScore;
      this.spawnText(this.heroX, this.heroY - 64, '★ +15', '#E0921B', 0.96);
      const newUnlockedCount = getUnlockedSkins(this.totalStars).length;
      if (newUnlockedCount > prevUnlockedCount) {
        const newest = SKINS[newUnlockedCount - 1];
        this.spawnText(
          this.heroX,
          this.heroY - 92,
          `解锁 ${newest.name}!`,
          '#F0718D',
          1.0,
        );
        this.onEvent?.('unlock');
      }
    }

    this.cloudCount += 1;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.isNewBest = true;
    }
    if (this.cloudCount > this.bestCloud) {
      this.bestCloud = this.cloudCount;
    }

    // If landed on a drifting cloud, gently settle it back to its rest center Y
    if (target.kind === 'drifting') {
      target.settlingToRest = true;
      target.settleTimerSec = 0;
      target.settleStartY = target.y;
    }

    // Transition to next stage and smoothly glide camera to restY anchor
    this.retiringCloud = prevCloud;
    this.stage = generateNextStage(this.cloudCount + 1, target, this.rng);

    this.glideStartCamX = this.cameraX;
    this.glideStartCamY = this.cameraY;
    this.glideTargetCamX = target.x - VIEWPORT.anchorX;
    this.glideTargetCamY = target.restY - VIEWPORT.anchorY;
    this.glideTimerSec = 0;
    this.accumulatorSec = 0;
    this.phase = 'gliding';
  }

  private handleFall(): void {
    // Revert any un-committed star from this failed jump (anti-farming)
    if (this.stage.star && !this.stage.star.committed) {
      this.stage.star.collected = false;
    }
    this.perfectStreak = 0;
    this.hearts = Math.max(0, this.hearts - 1);
    this.trail = [];
    this.accumulatorSec = 0;
    this.slidOffTarget = false;

    if (this.hearts <= 0) {
      this.phase = 'gameover';
      this.onEvent?.('gameover');
    } else {
      this.phase = 'respawning';
      this.respawnTimerSec = PHYSICS.respawnDelaySec;
      this.onEvent?.('fall');
    }
  }

  private triggerDuang(
    sx: number,
    sy: number,
    vx: number,
    vy: number,
  ): void {
    this.squashX = sx;
    this.squashY = sy;
    this.squashVx = vx;
    this.squashVy = vy;
  }

  private updateCloudSpring(cloud: CloudIsland, dtSec: number): void {
    const stiffness = 240;
    const damping = 13;
    const acc = -cloud.bounceY * stiffness - cloud.bounceVy * damping;
    cloud.bounceVy += acc * dtSec;
    cloud.bounceY += cloud.bounceVy * dtSec;
    if (Math.abs(cloud.bounceY) < 0.05 && Math.abs(cloud.bounceVy) < 0.5) {
      cloud.bounceY = 0;
      cloud.bounceVy = 0;
    }
  }

  private placeHeroOnCurrentCloud(): void {
    this.heroX = this.stage.currentCloud.x;
    this.heroY = this.stage.currentCloud.y - PHYSICS.heroRadius;
    this.heroVx = 0;
    this.heroVy = 0;
    this.heroAngle = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.squashVx = 0;
    this.squashVy = 0;
    this.heroMood = 'idle';
  }

  private updateDriftingCloud(cloud: CloudIsland, dtSec: number): void {
    if (cloud.kind !== 'drifting' || cloud.settlingToRest) return;
    const angularFreq = (Math.PI * 2) / cloud.driftPeriodSec;
    cloud.y =
      cloud.restY +
      Math.sin(this.simTimeSec * angularFreq + cloud.driftPhase) * cloud.driftAmp;
    // Unused param guard for clarity
    void dtSec;
  }

  private updateSettlingCloud(cloud: CloudIsland, dtSec: number): void {
    if (!cloud.settlingToRest) return;
    cloud.settleTimerSec += dtSec;
    const t = Math.min(1, cloud.settleTimerSec / PHYSICS.driftSettleSec);
    const prevY = cloud.y;
    cloud.y = cloud.settleStartY + (cloud.restY - cloud.settleStartY) * easeOutCubic(t);
    if (this.phase === 'gliding' || this.phase === 'aiming') {
      this.heroY += cloud.y - prevY;
    }
    if (t >= 1) {
      cloud.settlingToRest = false;
      cloud.y = cloud.restY;
    }
  }

  private updateCameraGlide(dtSec: number): void {
    this.glideTimerSec += dtSec;
    const t = Math.min(1, this.glideTimerSec / PHYSICS.cameraGlideSec);
    const e = easeOutCubic(t);
    this.cameraX = this.glideStartCamX + (this.glideTargetCamX - this.glideStartCamX) * e;
    this.cameraY = this.glideStartCamY + (this.glideTargetCamY - this.glideStartCamY) * e;

    if (t >= 1) {
      this.cameraX = this.glideTargetCamX;
      this.cameraY = this.glideTargetCamY;
      this.retiringCloud = null;
      this.phase = 'aiming';
    }
  }

  private updateBlink(dtSec: number): void {
    if (this.blinkTimerSec > 0) {
      this.blinkTimerSec = Math.max(0, this.blinkTimerSec - dtSec);
      return;
    }
    this.nextBlinkSec -= dtSec;
    if (this.nextBlinkSec <= 0) {
      this.blinkTimerSec = 0.14;
      this.nextBlinkSec = 2.4 + this.rng() * 3.4;
    }
  }

  private updateEffects(dtSec: number): void {
    this.trail = this.trail.filter((p) => {
      p.lifeSec += dtSec;
      return p.lifeSec < p.maxLifeSec;
    });

    this.particles = this.particles.filter((p) => {
      p.lifeSec += dtSec;
      if (p.lifeSec >= p.maxLifeSec) return false;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += (p.kind === 'heart' ? -30 : 120) * dtSec;
      p.rotation += p.vRot * dtSec;
      return true;
    });

    this.floatingTexts = this.floatingTexts.filter((t) => {
      t.lifeSec += dtSec;
      if (t.lifeSec >= t.maxLifeSec) return false;
      t.y += t.vy * dtSec;
      return true;
    });
  }

  private spawnPuff(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.PI + (Math.PI * i) / Math.max(1, count - 1) + (this.rng() - 0.5) * 0.4;
      const spd = 28 + this.rng() * 56;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.6 - 10,
        size: 5 + this.rng() * 4,
        color,
        lifeSec: 0,
        maxLifeSec: 0.38 + this.rng() * 0.2,
        rotation: 0,
        vRot: 0,
        kind: 'puff',
      });
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    kind: 'star' | 'heart' | 'circle',
  ): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + (this.rng() - 0.5) * 0.35;
      const spd = 55 + this.rng() * 85;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - (kind === 'heart' ? 40 : 20),
        size: kind === 'star' ? 6 + this.rng() * 3 : 5 + this.rng() * 3,
        color,
        lifeSec: 0,
        maxLifeSec: 0.52 + this.rng() * 0.28,
        rotation: this.rng() * Math.PI * 2,
        vRot: (this.rng() - 0.5) * 6,
        kind,
      });
    }
  }

  private spawnText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale: number,
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -44,
      text,
      color,
      lifeSec: 0,
      maxLifeSec: 0.9,
      scale,
    });
  }

  // === READ-ONLY VIEW GETTERS ===
  getStage(): StageConfig {
    return this.stage;
  }

  getRetiringCloud(): CloudIsland | null {
    return this.retiringCloud;
  }

  getCamera(): Vec2 {
    return { x: this.cameraX, y: this.cameraY };
  }

  getAimPull(): { isAiming: boolean; pull: Vec2; canLaunch: boolean } {
    return {
      isAiming: this.isAiming,
      pull: this.pullVec,
      canLaunch: this.canLaunchPull,
    };
  }

  getPreviewDots(): Vec2[] {
    if (this.phase !== 'aiming' || !this.isAiming || !this.canLaunchPull) {
      return [];
    }
    return computePreviewDots(
      { x: this.heroX, y: this.heroY },
      computeLaunchVelocity(this.pullVec),
      this.stage.windAccel,
      this.stage.mushroom,
    );
  }

  getHero(): HeroRenderState {
    const idleBreathe =
      this.phase === 'aiming' && !this.isAiming
        ? Math.sin(this.simTimeSec * 3.8) * 0.035
        : 0;
    return {
      x: this.heroX,
      y: this.heroY,
      vx: this.heroVx,
      vy: this.heroVy,
      radius: PHYSICS.heroRadius,
      squashX: this.squashX + idleBreathe,
      squashY: this.squashY - idleBreathe,
      angle: this.heroAngle,
      mood: this.heroMood,
      isBlinking: this.blinkTimerSec > 0,
      skin: this.activeSkin,
      anchorBottom: this.phase !== 'flying',
    };
  }

  getTrail(): TrailPoint[] {
    return this.trail;
  }

  getParticles(): Particle[] {
    return this.particles;
  }

  getFloatingTexts(): FloatingText[] {
    return this.floatingTexts;
  }

  getSimTimeSec(): number {
    return this.simTimeSec;
  }

  getHudSnapshot(): HudSnapshot {
    return {
      phase: this.phase,
      cloudCount: this.cloudCount,
      score: this.score,
      bestScore: this.bestScore,
      bestCloud: this.bestCloud,
      isNewBest: this.isNewBest,
      hearts: this.hearts,
      maxHearts: SCORING.maxHearts,
      perfectStreak: this.perfectStreak,
      runStars: this.runStars,
      totalStars: this.totalStars,
      activeSkin: this.activeSkin,
      unlockedSkins: getUnlockedSkins(this.totalStars),
      windAccel: this.stage.windAccel,
      hasLaunchedOnce: this.hasLaunchedOnce,
    };
  }
}
