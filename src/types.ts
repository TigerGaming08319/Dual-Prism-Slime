import type { CoopAchievementId } from './achievements';
import type { CoopLeaderboardData, CoopLeaderboardTab } from './coopLeaderboard';
import type { CoopStageId } from './coopStages';
import type { FacePortraitId, JellyThemeId } from './customization';

export type ScreenState = 'title' | 'playing' | 'gameover';

export type GameMode = 'solo' | 'coop';

export type SlimeExpression = 'happy' | 'hype' | 'dizzy' | 'splat';

export type GravityWellMode = 'pull' | 'push';

export type PrismPowerupKind = 'triplet' | 'invulnerability';

export type BossPhase = 'idle' | 'warning' | 'attack' | 'retreat';

export type BossType = 'none' | 'mechanical' | 'twin_core';

export interface LeaderboardEntry {
  score: number;
  distance: number;
  level: number;
  date: number;
}

export interface SaveData {
  schemaVersion: number;
  bestScore: number;
  bestDistance: number;
  maxLevel: number;
  totalCrystals: number;
  leaderboard: LeaderboardEntry[];
  coopLeaderboard: CoopLeaderboardData;
  muted: boolean;
  selectedPortrait: FacePortraitId;
  selectedPortraitB: FacePortraitId;
  selectedThemeA: JellyThemeId;
  selectedThemeB: JellyThemeId;
  unlockedPortraits: FacePortraitId[];
  unlockedThemes: JellyThemeId[];
  unlockedAchievements: CoopAchievementId[];
}

export type QualityPreset = 'ultra' | 'high';

export interface CoopPlayerStats {
  crystals: number;
  smashes: number;
  dodges: number;
  bossesSurvived: number;
}

export interface CoopRunSummary {
  context: 'boss_victory' | 'run_complete';
  bossSmashed: boolean;
  bossType?: BossType;
  coreBroken?: boolean;
  coopStageId: CoopStageId;
  coopStageName?: string;
  coopBonusAwarded: number;
  combinedDistance: number;
  totalScore: number;
  bestScore: number;
  level: number;
  levelName: string;
  isNewRecord: boolean;
  bossesSurvived: number;
  bossClearTimeSec: number | null;
  stageRank: number;
  allRank: number;
  isNewStageRecord: boolean;
  teamName: string;
  runEntryId: string;
  p1: CoopPlayerStats;
  p2: CoopPlayerStats;
  sharedUnlocks: string[];
  unlockedAchievements: CoopAchievementId[];
  newlyUnlockedAchievements: CoopAchievementId[];
}

export interface GameStateSnapshot {
  screen: ScreenState;
  gameMode: GameMode;
  coopStage: CoopStageId;
  coopStageNumber: number;
  coopStageName: string;
  score: number;
  bonusScore: number;
  crystals: number;
  totalCrystals: number;
  distance: number;
  bestScore: number;
  bestDistance: number;
  level: number;
  levelName: string;
  levelProgress: number; // 0..1
  maxLevel: number;
  lives: number;
  speed: number;
  paused: boolean;
  customizeOpen: boolean;
  coopVictoryOpen: boolean;
  coopLeaderboardOpen: boolean;
  coopTeamName: string;
  merged: boolean;
  mergeTimeLeft: number;
  mergeCooldown: number;
  teamSuperCharge: number; // 0..100
  teamSuperActive: boolean;
  teamSuperTimeLeft: number;
  teamSuperDuration: number;
  teamSuperRange: number;
  teamSuperUsedCount: number;
  flipLane: 'none' | 'A' | 'B' | 'both';
  flipTimeLeft: number;
  flipTimeA: number;
  flipTimeB: number;
  flipDuration: number;
  gravityMode: 'none' | GravityWellMode;
  gravityTimeLeft: number;
  tripletTimeLeft: number;
  tripletDuration: number;
  invulnTimeLeft: number;
  invulnDuration: number;
  bossActive: boolean;
  bossType: BossType;
  bossPhase: BossPhase;
  bossEncounters: number;
  bossSweepActive: boolean;
  bossCoreBreakWindow: boolean;
  coopBossesSurvived: number;
  coopStats: {
    p1: CoopPlayerStats;
    p2: CoopPlayerStats;
    sharedUnlocks: string[];
  };
  unlockedAchievements: CoopAchievementId[];
  newlyUnlockedAchievements: CoopAchievementId[];
  selectedPortrait: FacePortraitId;
  selectedPortraitB: FacePortraitId;
  selectedThemeA: JellyThemeId;
  selectedThemeB: JellyThemeId;
  unlockedPortraits: FacePortraitId[];
  unlockedThemes: JellyThemeId[];
  graphicsQuality?: QualityPreset;
  player: {
    slimeALane: number;
    slimeBLane: number;
    slimeAX: number;
    slimeBX: number;
    merged: boolean;
  };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startRun(): void;
  returnToTitle?(): void;
  continueCoopRun?(): void;
  triggerCoopBossVictory?(smashed?: boolean): void;
  openCoopLeaderboard?(tab?: CoopLeaderboardTab): void;
  closeCoopLeaderboard?(): void;
  setCoopTeamName?(name: string): string;
  moveMirrored(dir: -1 | 1): void;
  moveSlime?(slot: 'A' | 'B', dir: -1 | 1): void;
  setGameMode?(mode: GameMode): void;
  selectCoopStage?(stageId: CoopStageId): void;
  triggerMerge(): void;
  triggerTeamSuper?(): void;
  fillTeamSuper?(): void;
  triggerPowerup?(kind: PrismPowerupKind): void;
  triggerBoss?(kind?: 'mechanical' | 'twin_core'): void;
  triggerCoopBoss?(): void;
  jumpToLevel?(level: number): void;
  openCustomize?(): void;
  closeCustomize?(): void;
  selectPortrait?(id: FacePortraitId, slot?: 'A' | 'B'): boolean;
  selectTheme?(slot: 'A' | 'B', id: JellyThemeId): boolean;
  setQuality?(preset: QualityPreset): void;
  getAudioStats?(): {
    unlocked: boolean;
    muted: boolean;
    lastAnnouncerClip: string | null;
    announcerPlayCount: number;
    crowdCheerCount: number;
  };
}

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T = unknown>(key: string, defaultValue?: T): Promise<T>;
        set(key: string, value: unknown): Promise<void>;
        delete(key: string): Promise<void>;
        onAutoSave?(
          cb: () => Record<string, unknown>,
          opts?: { intervalMs?: number }
        ): () => void;
      };
      gamepad?: {
        setControls?(config: unknown): void;
      };
      multiplayer?: unknown;
    };
  }
}
