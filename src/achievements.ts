export type CoopAchievementId =
  | 'flawless_dodge'
  | 'prism_legends'
  | 'sync_masters'
  | 'crystal_duo'
  | 'unbreakable_bond';

export interface CoopAchievementDef {
  id: CoopAchievementId;
  name: string;
  description: string;
  icon: string;
  accentGradient: string;
  borderColor: string;
  glowColor: string;
}

export interface CoopAchievementMetrics {
  isCoop: boolean;
  flawlessBossSurvivals: number;
  totalScore: number;
  teamSuperUsedInCoop: number;
  runCrystals: number;
  bossesSurvivedInRun: number;
}

export const COOP_ACHIEVEMENTS: readonly CoopAchievementDef[] = [
  {
    id: 'flawless_dodge',
    name: 'Flawless Dodge',
    description: 'Survive a Prism Boss chase in 2P Co-op without taking a hit',
    icon: '🛡️',
    accentGradient: 'linear-gradient(135deg, #00e5ff, #00e699)',
    borderColor: '#56fff2',
    glowColor: 'rgba(0, 230, 180, 0.48)',
  },
  {
    id: 'prism_legends',
    name: 'Prism Legends',
    description: 'Reach 5,000+ combined score in 2P Co-op',
    icon: '👑',
    accentGradient: 'linear-gradient(135deg, #ffe45e, #ff9900)',
    borderColor: '#fff08a',
    glowColor: 'rgba(255, 214, 70, 0.52)',
  },
  {
    id: 'sync_masters',
    name: 'Sync Masters',
    description: 'Unleash Team Super Beam Smash in 2P Co-op',
    icon: '⚡',
    accentGradient: 'linear-gradient(135deg, #ff4dc4, #9b4dff, #20e3ff)',
    borderColor: '#ff9bf0',
    glowColor: 'rgba(255, 77, 196, 0.52)',
  },
  {
    id: 'crystal_duo',
    name: 'Crystal Duo',
    description: 'Collect 30+ combined crystals in one 2P Co-op run',
    icon: '💎',
    accentGradient: 'linear-gradient(135deg, #ff6bd6, #ffe45e)',
    borderColor: '#ffb8f0',
    glowColor: 'rgba(255, 118, 218, 0.48)',
  },
  {
    id: 'unbreakable_bond',
    name: 'Unbreakable Bond',
    description: 'Survive 2+ Prism Boss chases in one 2P Co-op run',
    icon: '🔥',
    accentGradient: 'linear-gradient(135deg, #ff6d00, #d500f9)',
    borderColor: '#ff9e64',
    glowColor: 'rgba(255, 109, 0, 0.5)',
  },
];

const VALID_IDS = new Set<string>(COOP_ACHIEVEMENTS.map((a) => a.id));

export function isValidAchievementId(id: unknown): id is CoopAchievementId {
  return typeof id === 'string' && VALID_IDS.has(id);
}

export function getAchievementDef(id: CoopAchievementId): CoopAchievementDef {
  return COOP_ACHIEVEMENTS.find((a) => a.id === id) ?? COOP_ACHIEVEMENTS[0];
}

export function evaluateCoopAchievements(
  alreadyUnlocked: CoopAchievementId[],
  metrics: CoopAchievementMetrics
): CoopAchievementId[] {
  if (!metrics.isCoop) return [];

  const unlockedSet = new Set<CoopAchievementId>(alreadyUnlocked);
  const newlyUnlocked: CoopAchievementId[] = [];

  const tryUnlock = (id: CoopAchievementId, cond: boolean) => {
    if (cond && !unlockedSet.has(id)) {
      unlockedSet.add(id);
      newlyUnlocked.push(id);
    }
  };

  tryUnlock('flawless_dodge', metrics.flawlessBossSurvivals >= 1);
  tryUnlock('prism_legends', metrics.totalScore >= 5000);
  tryUnlock('sync_masters', metrics.teamSuperUsedInCoop >= 1);
  tryUnlock('crystal_duo', metrics.runCrystals >= 30);
  tryUnlock('unbreakable_bond', metrics.bossesSurvivedInRun >= 2);

  return newlyUnlocked;
}
