import type { SkinDef } from './types';

export const VIEWPORT = {
  width: 360,
  height: 600,
  anchorX: 88,
  anchorY: 430,
  targetMinScreenX: 215,
  targetMaxScreenX: 305,
  targetMinScreenY: 225,
  targetMaxScreenY: 445,
  fallMarginBelow: 60,
} as const;

export const PHYSICS = {
  dtSec: 1 / 120,
  maxFrameDtSec: 0.05,
  gravity: 920,
  maxPull: 115,
  cancelPull: 16,
  launchScale: 6.2,
  heroRadius: 18,
  nestHalfWidth: 16,
  cloudEdgeLip: 6,
  iceImpactDamp: 0.38,
  iceDecel: 320,
  iceStopSpeed: 8,
  mushroomMinBounceVy: 390,
  mushroomBounceRestitution: 0.88,
  mushroomVxDamp: 0.85,
  mushroomCooldownSec: 0.22,
  mushroomWobbleSec: 0.32,
  mushroomRadius: 19,
  previewDurationSec: 0.42,
  previewDotCount: 9,
  maxWindAccel: 170,
  cameraGlideSec: 0.48,
  driftSettleSec: 0.25,
  respawnDelaySec: 0.45,
} as const;

export const SCORING = {
  maxHearts: 3,
  normalLandScore: 10,
  perfectBaseScore: 25,
  perfectMaxMultiplier: 4,
  starBonusScore: 15,
  perfectsPerHeart: 3,
} as const;

export const SKINS: readonly SkinDef[] = [
  {
    id: 'cat',
    name: '小橘猫',
    requiredStars: 0,
    baseColor: '#FFB570',
    accentColor: '#E07F3E',
    cheekColor: '#FF9EB0',
  },
  {
    id: 'bunny',
    name: '小白兔',
    requiredStars: 8,
    baseColor: '#FFFDF7',
    accentColor: '#FFCBD4',
    cheekColor: '#FFB3C1',
  },
  {
    id: 'capybara',
    name: '卡皮巴拉',
    requiredStars: 20,
    baseColor: '#B98B68',
    accentColor: '#FF9429',
    cheekColor: '#E69B92',
  },
  {
    id: 'shiba',
    name: '小柴犬',
    requiredStars: 35,
    baseColor: '#E8A86B',
    accentColor: '#FFF4E2',
    cheekColor: '#FFA6AD',
  },
] as const;

export interface SkyPhase {
  name: string;
  top: string;
  bottom: string;
  inkColor: string;
  isStarry: boolean;
}

export const SKY_PHASES: readonly SkyPhase[] = [
  {
    name: 'morning',
    top: '#C7F0EA',
    bottom: '#FFF8EE',
    inkColor: '#4E605C',
    isStarry: false,
  },
  {
    name: 'afternoon',
    top: '#FFD4CE',
    bottom: '#FFF2E6',
    inkColor: '#6D4B43',
    isStarry: false,
  },
  {
    name: 'sunset',
    top: '#FFB385',
    bottom: '#FFE8B6',
    inkColor: '#6B4330',
    isStarry: false,
  },
  {
    name: 'starlight',
    top: '#7D79BA',
    bottom: '#E6C6E8',
    inkColor: '#493B6B',
    isStarry: true,
  },
] as const;

export const CLOUDS_PER_SKY_PHASE = 6;
