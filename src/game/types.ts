export type SkinId = 'cat' | 'bunny' | 'capybara' | 'shiba';

export interface SkinDef {
  id: SkinId;
  name: string;
  requiredStars: number;
  baseColor: string;
  accentColor: string;
  cheekColor: string;
}

export type GamePhase =
  | 'aiming'
  | 'flying'
  | 'sliding'
  | 'gliding'
  | 'respawning'
  | 'gameover';

export type CloudKind = 'normal' | 'drifting' | 'ice';

export interface Vec2 {
  x: number;
  y: number;
}

export interface CloudIsland {
  id: number;
  index: number;
  x: number;
  y: number;
  restY: number;
  halfWidth: number;
  kind: CloudKind;
  driftAmp: number;
  driftPeriodSec: number;
  driftPhase: number;
  settlingToRest: boolean;
  settleTimerSec: number;
  settleStartY: number;
  bounceY: number;
  bounceVy: number;
}

export interface MushroomBumper {
  id: number;
  x: number;
  y: number;
  radius: number;
  cooldownSec: number;
  wobbleSec: number;
}

export interface FloatingStar {
  x: number;
  y: number;
  radius: number;
  collected: boolean;
  committed: boolean;
  phase: number;
}

export interface ProjectileState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface TrailPoint {
  x: number;
  y: number;
  lifeSec: number;
  maxLifeSec: number;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  lifeSec: number;
  maxLifeSec: number;
  rotation: number;
  vRot: number;
  kind: 'circle' | 'star' | 'heart' | 'puff';
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  lifeSec: number;
  maxLifeSec: number;
  scale: number;
}

export interface StageConfig {
  currentCloud: CloudIsland;
  targetCloud: CloudIsland;
  windAccel: number;
  mushroom: MushroomBumper | null;
  star: FloatingStar | null;
}

export type HeroMood = 'idle' | 'charging' | 'flying' | 'happy' | 'falling';

export interface HeroRenderState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  squashX: number;
  squashY: number;
  angle: number;
  mood: HeroMood;
  isBlinking: boolean;
  skin: SkinId;
  anchorBottom: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  cloudCount: number;
  score: number;
  bestScore: number;
  bestCloud: number;
  isNewBest: boolean;
  hearts: number;
  maxHearts: number;
  perfectStreak: number;
  runStars: number;
  totalStars: number;
  activeSkin: SkinId;
  unlockedSkins: SkinId[];
  windAccel: number;
  hasLaunchedOnce: boolean;
}

export type SoundEvent =
  | 'stretch'
  | 'launch'
  | 'mushroom'
  | 'star'
  | 'land'
  | 'perfect'
  | 'heart'
  | 'fall'
  | 'gameover'
  | 'unlock';
