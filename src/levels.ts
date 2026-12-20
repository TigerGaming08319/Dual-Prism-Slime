export interface RealmPalette {
  name: string;
  fogHex: number;
  bgHex: number;
  skyTintHex: number;
  rimAHex: number;
  rimBHex: number;
  trackAHex: number;
  trackBHex: number;
}

export interface LevelConfig {
  level: number;
  realmName: string;
  realm: RealmPalette;
  speed: number;
  waveSpacing: number;
  dualGapChance: number;
  stickyChance: number;
  gravityChance: number;
  crystalChance: number;
  crystalBonus: number;
  staggerAmp: number;
  movingBarrierChance: number;
  barrierSpeedScale: number;
}

export interface LevelProgressInfo {
  level: number;
  levelName: string;
  progress: number; // 0..1 within current level
  currentStartDist: number;
  nextStartDist: number;
}

export const TOTAL_DESIGNED_LEVELS = 50;

const REALMS: RealmPalette[] = [
  // Levels 1-5
  {
    name: 'Candy Prism',
    fogHex: 0x211042,
    bgHex: 0x1b0d36,
    skyTintHex: 0x765aa8,
    rimAHex: 0xff4ac8,
    rimBHex: 0x2ce8ff,
    trackAHex: 0x56327a,
    trackBHex: 0x284e7d,
  },
  // Levels 6-10
  {
    name: 'Sugar Surge',
    fogHex: 0x2d103c,
    bgHex: 0x240b30,
    skyTintHex: 0x91579e,
    rimAHex: 0xff5a9c,
    rimBHex: 0x4df5d0,
    trackAHex: 0x672c6c,
    trackBHex: 0x225a6c,
  },
  // Levels 11-15
  {
    name: 'Neon Cascade',
    fogHex: 0x161448,
    bgHex: 0x100e38,
    skyTintHex: 0x5c68b8,
    rimAHex: 0xd94dff,
    rimBHex: 0x20f0ff,
    trackAHex: 0x452d84,
    trackBHex: 0x1f4d88,
  },
  // Levels 16-20
  {
    name: 'Crystal Drift',
    fogHex: 0x102246,
    bgHex: 0x0b1936,
    skyTintHex: 0x4f84b8,
    rimAHex: 0xff62d8,
    rimBHex: 0x46ffea,
    trackAHex: 0x48327e,
    trackBHex: 0x1e5c7a,
  },
  // Levels 21-25
  {
    name: 'Gravity Gorge',
    fogHex: 0x260d4a,
    bgHex: 0x1c0838,
    skyTintHex: 0x824cb8,
    rimAHex: 0xe03dff,
    rimBHex: 0x00f2c8,
    trackAHex: 0x5d2486,
    trackBHex: 0x1a5672,
  },
  // Levels 26-30
  {
    name: 'Sunset Sherbet',
    fogHex: 0x361438,
    bgHex: 0x2a0e2c,
    skyTintHex: 0xb06188,
    rimAHex: 0xff6e62,
    rimBHex: 0x42e8ff,
    trackAHex: 0x742d5a,
    trackBHex: 0x2c4b7d,
  },
  // Levels 31-35
  {
    name: 'Hyper Glass',
    fogHex: 0x0f1d3e,
    bgHex: 0x0a142d,
    skyTintHex: 0x6280be,
    rimAHex: 0xff3ec4,
    rimBHex: 0x70f8ff,
    trackAHex: 0x4c2d7a,
    trackBHex: 0x1b5982,
  },
  // Levels 36-40
  {
    name: 'Solar Jelly',
    fogHex: 0x331630,
    bgHex: 0x270f24,
    skyTintHex: 0xb8707a,
    rimAHex: 0xffb845,
    rimBHex: 0xff46b8,
    trackAHex: 0x723654,
    trackBHex: 0x403376,
  },
  // Levels 41-45
  {
    name: 'Nebula Core',
    fogHex: 0x1d0b3d,
    bgHex: 0x14072b,
    skyTintHex: 0x7a4eb5,
    rimAHex: 0xff36e2,
    rimBHex: 0x36ffb8,
    trackAHex: 0x5a237c,
    trackBHex: 0x1d5866,
  },
  // Levels 46-50
  {
    name: 'Prism Apex',
    fogHex: 0x241046,
    bgHex: 0x180a32,
    skyTintHex: 0x9468cc,
    rimAHex: 0xffe45e,
    rimBHex: 0x3ef0ff,
    trackAHex: 0x662c84,
    trackBHex: 0x22588c,
  },
  // Level 51+ Endless Mastery
  {
    name: 'Infinity Prism',
    fogHex: 0x2a0f4c,
    bgHex: 0x1b0836,
    skyTintHex: 0xa474da,
    rimAHex: 0xff52d9,
    rimBHex: 0x52ffea,
    trackAHex: 0x6c2c8e,
    trackBHex: 0x206090,
  },
];

/**
 * Distance required to reach a given 1-indexed level.
 * Level 1 starts at 0m. Level 2 at 35m, Level 3 at 73m, scaling smoothly so
 * players feel brisk level-ups early while Level 50+ is a deep mastery climb.
 */
export function getDistanceForLevel(level: number): number {
  const n = Math.max(1, Math.floor(level)) - 1;
  // Sum_{k=0}^{n-1} (35 + 2.5 * k) = 35n + 1.25 * n * (n - 1)
  return Math.round(35 * n + 1.25 * n * (n - 1));
}

export function getLevelProgress(distance: number): LevelProgressInfo {
  const d = Math.max(0, distance);
  // Solve 1.25*n^2 + 33.75*n <= d for integer n >= 0
  let n = Math.floor((-33.75 + Math.sqrt(33.75 * 33.75 + 5.0 * d)) / 2.5);
  if (n < 0) n = 0;
  while (getDistanceForLevel(n + 2) <= d) n++;
  while (n > 0 && getDistanceForLevel(n + 1) > d) n--;

  const level = n + 1;
  const currentStartDist = getDistanceForLevel(level);
  const nextStartDist = getDistanceForLevel(level + 1);
  const span = Math.max(1, nextStartDist - currentStartDist);
  const progress = Math.max(0, Math.min(1, (d - currentStartDist) / span));
  const realm = getRealmForLevel(level);

  return {
    level,
    levelName: realm.name,
    progress,
    currentStartDist,
    nextStartDist,
  };
}

export function getRealmForLevel(level: number): RealmPalette {
  if (level > TOTAL_DESIGNED_LEVELS) {
    return REALMS[REALMS.length - 1];
  }
  const idx = Math.min(REALMS.length - 2, Math.floor((Math.max(1, level) - 1) / 5));
  return REALMS[idx];
}

export function getLevelConfig(level: number): LevelConfig {
  const lvl = Math.max(1, Math.floor(level));
  // Normalized progress 0..1 across Levels 1..50, with gentle endless growth past 50
  const t50 = Math.min(1, (lvl - 1) / (TOTAL_DESIGNED_LEVELS - 1));
  const extra = Math.max(0, lvl - TOTAL_DESIGNED_LEVELS);
  const realm = getRealmForLevel(lvl);

  const speed = Math.min(44.0, 15.5 + t50 * 21.5 + extra * 0.35);
  const waveSpacing = Math.max(10.4, 18.8 - t50 * 7.6 - Math.min(0.8, extra * 0.06));
  const dualGapChance = Math.min(0.82, 0.16 + t50 * 0.58 + extra * 0.01);
  const stickyChance = lvl < 2 ? 0.12 : Math.min(0.42, 0.16 + t50 * 0.24 + extra * 0.005);
  const gravityChance = lvl < 2 ? 0.2 : Math.min(0.48, 0.22 + t50 * 0.24 + extra * 0.006);
  const crystalChance = Math.min(0.9, 0.68 + t50 * 0.2);
  const crystalBonus = 25 + (lvl - 1) * 5;
  const staggerAmp = lvl < 3 ? 0 : Math.min(3.0, 0.5 + t50 * 2.3 + extra * 0.04);
  const movingBarrierChance =
    lvl < 2 ? 0 : Math.min(0.58, 0.24 + ((lvl - 2) / 48) * 0.34 + extra * 0.005);
  const barrierSpeedScale =
    lvl < 2 ? 0.85 : Math.min(1.85, 0.88 + ((lvl - 2) / 48) * 0.92 + extra * 0.015);

  return {
    level: lvl,
    realmName: realm.name,
    realm,
    speed,
    waveSpacing,
    dualGapChance,
    stickyChance,
    gravityChance,
    crystalChance,
    crystalBonus,
    staggerAmp,
    movingBarrierChance,
    barrierSpeedScale,
  };
}
