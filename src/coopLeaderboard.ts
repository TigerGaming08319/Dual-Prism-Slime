import { isValidAchievementId, type CoopAchievementId } from './achievements';
import { COOP_STAGES, type CoopStageId } from './coopStages';
import { ytPlayables } from './ytPlayables';

export type CoopLeaderboardTab = 'all' | CoopStageId;

export interface CoopLeaderboardEntry {
  id: string;
  stageId: CoopStageId;
  teamName: string;
  distance: number;
  score: number;
  level: number;
  bossClearTimeSec: number | null;
  bossesDefeated: number;
  badges: CoopAchievementId[];
  isPlayer: boolean;
  date: number;
}

export interface CoopLeaderboardData {
  teamName: string;
  entries: CoopLeaderboardEntry[];
}

export interface RecordCoopRunInput {
  runId: string;
  stageId: CoopStageId;
  distance: number;
  score: number;
  level: number;
  bossClearTimeSec: number | null;
  bossesDefeated: number;
  badges: CoopAchievementId[];
}

export interface RecordCoopRunResult {
  entry: CoopLeaderboardEntry;
  stageRank: number;
  allRank: number;
  isNewStageRecord: boolean;
  isNewPersonalBest: boolean;
}

const COOP_LB_LS_KEY = 'dual_prism_slime_coop_leaderboard_v1';
export const DEFAULT_TEAM_NAME = 'PRISM DUO';
const VALID_STAGE_IDS = new Set<string>(COOP_STAGES.map((s) => s.id));
const MAX_PLAYER_ENTRIES_PER_STAGE = 8;

const SEEDED_RIVAL_ENTRIES: readonly CoopLeaderboardEntry[] = [
  // Stage 1: Neon Prism Factory
  {
    id: 'seed_nf_1',
    stageId: 'neon_factory',
    teamName: 'HYPER JELLY',
    distance: 420,
    score: 6850,
    level: 14,
    bossClearTimeSec: 10.4,
    bossesDefeated: 3,
    badges: ['prism_legends', 'flawless_dodge', 'sync_masters', 'crystal_duo', 'unbreakable_bond'],
    isPlayer: false,
    date: 1734000000000,
  },
  {
    id: 'seed_nf_2',
    stageId: 'neon_factory',
    teamName: 'NEON SQUISH',
    distance: 315,
    score: 4920,
    level: 10,
    bossClearTimeSec: 11.8,
    bossesDefeated: 2,
    badges: ['flawless_dodge', 'sync_masters', 'crystal_duo', 'unbreakable_bond'],
    isPlayer: false,
    date: 1733900000000,
  },
  {
    id: 'seed_nf_3',
    stageId: 'neon_factory',
    teamName: 'LASER TWINS',
    distance: 228,
    score: 3240,
    level: 7,
    bossClearTimeSec: 12.9,
    bossesDefeated: 1,
    badges: ['sync_masters', 'crystal_duo'],
    isPlayer: false,
    date: 1733800000000,
  },
  {
    id: 'seed_nf_4',
    stageId: 'neon_factory',
    teamName: 'PISTON POP',
    distance: 152,
    score: 1950,
    level: 5,
    bossClearTimeSec: 14.2,
    bossesDefeated: 1,
    badges: ['sync_masters'],
    isPlayer: false,
    date: 1733700000000,
  },
  {
    id: 'seed_nf_5',
    stageId: 'neon_factory',
    teamName: 'SUGAR SPARK',
    distance: 86,
    score: 980,
    level: 3,
    bossClearTimeSec: null,
    bossesDefeated: 0,
    badges: [],
    isPlayer: false,
    date: 1733600000000,
  },

  // Stage 2: Gravity Rift Canyon
  {
    id: 'seed_gr_1',
    stageId: 'gravity_rift',
    teamName: 'ORBIT DUO',
    distance: 455,
    score: 7480,
    level: 15,
    bossClearTimeSec: 9.8,
    bossesDefeated: 3,
    badges: ['prism_legends', 'flawless_dodge', 'sync_masters', 'crystal_duo', 'unbreakable_bond'],
    isPlayer: false,
    date: 1734010000000,
  },
  {
    id: 'seed_gr_2',
    stageId: 'gravity_rift',
    teamName: 'WARP JELLY',
    distance: 342,
    score: 5360,
    level: 11,
    bossClearTimeSec: 11.2,
    bossesDefeated: 2,
    badges: ['prism_legends', 'sync_masters', 'crystal_duo', 'unbreakable_bond'],
    isPlayer: false,
    date: 1733910000000,
  },
  {
    id: 'seed_gr_3',
    stageId: 'gravity_rift',
    teamName: 'RIFT RIDERS',
    distance: 256,
    score: 3680,
    level: 8,
    bossClearTimeSec: 12.6,
    bossesDefeated: 1,
    badges: ['flawless_dodge', 'sync_masters'],
    isPlayer: false,
    date: 1733810000000,
  },
  {
    id: 'seed_gr_4',
    stageId: 'gravity_rift',
    teamName: 'COSMIC GOO',
    distance: 174,
    score: 2210,
    level: 6,
    bossClearTimeSec: 13.9,
    bossesDefeated: 1,
    badges: ['sync_masters'],
    isPlayer: false,
    date: 1733710000000,
  },
  {
    id: 'seed_gr_5',
    stageId: 'gravity_rift',
    teamName: 'STAR BLOBS',
    distance: 98,
    score: 1140,
    level: 3,
    bossClearTimeSec: null,
    bossesDefeated: 0,
    badges: [],
    isPlayer: false,
    date: 1733610000000,
  },

  // Stage 3: Shatterglass Citadel
  {
    id: 'seed_sc_1',
    stageId: 'shatterglass_citadel',
    teamName: 'PRISM CROWN',
    distance: 512,
    score: 8620,
    level: 17,
    bossClearTimeSec: 9.2,
    bossesDefeated: 4,
    badges: ['prism_legends', 'flawless_dodge', 'sync_masters', 'crystal_duo', 'unbreakable_bond'],
    isPlayer: false,
    date: 1734020000000,
  },
  {
    id: 'seed_sc_2',
    stageId: 'shatterglass_citadel',
    teamName: 'GLASS NOVA',
    distance: 386,
    score: 6150,
    level: 13,
    bossClearTimeSec: 10.7,
    bossesDefeated: 2,
    badges: ['prism_legends', 'flawless_dodge', 'sync_masters', 'crystal_duo'],
    isPlayer: false,
    date: 1733920000000,
  },
  {
    id: 'seed_sc_3',
    stageId: 'shatterglass_citadel',
    teamName: 'ROTOR DASH',
    distance: 278,
    score: 4120,
    level: 9,
    bossClearTimeSec: 12.1,
    bossesDefeated: 1,
    badges: ['sync_masters', 'crystal_duo'],
    isPlayer: false,
    date: 1733820000000,
  },
  {
    id: 'seed_sc_4',
    stageId: 'shatterglass_citadel',
    teamName: 'MIRROR POP',
    distance: 192,
    score: 2540,
    level: 6,
    bossClearTimeSec: 13.4,
    bossesDefeated: 1,
    badges: ['sync_masters'],
    isPlayer: false,
    date: 1733720000000,
  },
  {
    id: 'seed_sc_5',
    stageId: 'shatterglass_citadel',
    teamName: 'CRYSTAL DUO',
    distance: 112,
    score: 1320,
    level: 4,
    bossClearTimeSec: null,
    bossesDefeated: 0,
    badges: [],
    isPlayer: false,
    date: 1733620000000,
  },
];

export const DEFAULT_COOP_LEADERBOARD_DATA: CoopLeaderboardData = {
  teamName: DEFAULT_TEAM_NAME,
  entries: [],
};

export function sanitizeTeamName(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_TEAM_NAME;
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
  return cleaned.length > 0 ? cleaned : DEFAULT_TEAM_NAME;
}

function isValidStageId(id: unknown): id is CoopStageId {
  return typeof id === 'string' && VALID_STAGE_IDS.has(id);
}

export function sanitizeCoopLeaderboardData(raw: unknown): CoopLeaderboardData {
  if (!raw || typeof raw !== 'object') {
    return { teamName: DEFAULT_TEAM_NAME, entries: [] };
  }
  const r = raw as Partial<CoopLeaderboardData>;
  const teamName = sanitizeTeamName(r.teamName);
  const rawEntries = Array.isArray(r.entries) ? r.entries : [];
  const cleanEntries: CoopLeaderboardEntry[] = [];

  for (const item of rawEntries) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<CoopLeaderboardEntry>;
    if (!isValidStageId(e.stageId)) continue;
    const score = typeof e.score === 'number' && Number.isFinite(e.score) && e.score >= 0 ? Math.floor(e.score) : 0;
    const distance =
      typeof e.distance === 'number' && Number.isFinite(e.distance) && e.distance >= 0
        ? Math.floor(e.distance)
        : 0;
    const level = typeof e.level === 'number' && Number.isFinite(e.level) && e.level >= 1 ? Math.floor(e.level) : 1;
    const bossClearTimeSec =
      typeof e.bossClearTimeSec === 'number' && Number.isFinite(e.bossClearTimeSec) && e.bossClearTimeSec > 0
        ? Number(e.bossClearTimeSec.toFixed(1))
        : null;
    const bossesDefeated =
      typeof e.bossesDefeated === 'number' && Number.isFinite(e.bossesDefeated) && e.bossesDefeated >= 0
        ? Math.floor(e.bossesDefeated)
        : bossClearTimeSec !== null
          ? 1
          : 0;
    const badges: CoopAchievementId[] = Array.isArray(e.badges)
      ? Array.from(new Set(e.badges.filter((b): b is CoopAchievementId => isValidAchievementId(b))))
      : [];

    cleanEntries.push({
      id: typeof e.id === 'string' && e.id.length > 0 ? e.id : `p_${e.stageId}_${Date.now()}_${cleanEntries.length}`,
      stageId: e.stageId,
      teamName: sanitizeTeamName(e.teamName ?? teamName),
      distance,
      score,
      level,
      bossClearTimeSec,
      bossesDefeated,
      badges,
      isPlayer: true,
      date: typeof e.date === 'number' && Number.isFinite(e.date) ? e.date : Date.now(),
    });
  }

  return {
    teamName,
    entries: trimEntriesPerStage(cleanEntries),
  };
}

function compareEntries(a: CoopLeaderboardEntry, b: CoopLeaderboardEntry): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.distance !== a.distance) return b.distance - a.distance;
  if (a.bossClearTimeSec !== null && b.bossClearTimeSec !== null) {
    if (a.bossClearTimeSec !== b.bossClearTimeSec) return a.bossClearTimeSec - b.bossClearTimeSec;
  } else if (a.bossClearTimeSec !== null) {
    return -1;
  } else if (b.bossClearTimeSec !== null) {
    return 1;
  }
  return b.date - a.date;
}

function trimEntriesPerStage(entries: CoopLeaderboardEntry[]): CoopLeaderboardEntry[] {
  const byStage = new Map<CoopStageId, CoopLeaderboardEntry[]>();
  for (const s of COOP_STAGES) {
    byStage.set(s.id, []);
  }
  for (const e of entries) {
    byStage.get(e.stageId)?.push(e);
  }
  const result: CoopLeaderboardEntry[] = [];
  for (const [, list] of byStage) {
    list.sort(compareEntries);
    result.push(...list.slice(0, MAX_PLAYER_ENTRIES_PER_STAGE));
  }
  return result;
}

export function loadCoopLeaderboardFromLocalStorage(): CoopLeaderboardData | null {
  if (ytPlayables.isInPlayablesEnv()) return null;
  try {
    const raw = window.localStorage.getItem(COOP_LB_LS_KEY);
    if (!raw) return null;
    return sanitizeCoopLeaderboardData(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCoopLeaderboardToLocalStorage(data: CoopLeaderboardData): void {
  if (ytPlayables.isInPlayablesEnv()) return;
  try {
    window.localStorage.setItem(COOP_LB_LS_KEY, JSON.stringify(sanitizeCoopLeaderboardData(data)));
  } catch {
    // Ignore localStorage errors in sandboxed iframes (SaveData still persists via cloud/platform storage)
  }
}

export function getLeaderboardForTab(
  playerData: CoopLeaderboardData,
  tab: CoopLeaderboardTab
): CoopLeaderboardEntry[] {
  const combined: CoopLeaderboardEntry[] = [
    ...SEEDED_RIVAL_ENTRIES.filter((e) => tab === 'all' || e.stageId === tab),
    ...playerData.entries.filter((e) => tab === 'all' || e.stageId === tab),
  ];
  combined.sort(compareEntries);
  return tab === 'all' ? combined.slice(0, 15) : combined.slice(0, 10);
}

export function getPlayerBestForStage(
  playerData: CoopLeaderboardData,
  stageId: CoopStageId
): CoopLeaderboardEntry | null {
  const stageEntries = playerData.entries.filter((e) => e.stageId === stageId);
  if (stageEntries.length === 0) return null;
  stageEntries.sort(compareEntries);
  return stageEntries[0];
}

export function recordCoopRun(
  playerData: CoopLeaderboardData,
  input: RecordCoopRunInput
): RecordCoopRunResult {
  const prevBest = getPlayerBestForStage(playerData, input.stageId);
  const prevTopOnStage = getLeaderboardForTab(playerData, input.stageId)[0];

  const existingIdx = playerData.entries.findIndex(
    (e) => e.id === input.runId && e.stageId === input.stageId
  );

  const existing = existingIdx >= 0 ? playerData.entries[existingIdx] : null;
  const mergedBossTime =
    existing && existing.bossClearTimeSec !== null && input.bossClearTimeSec !== null
      ? Math.min(existing.bossClearTimeSec, input.bossClearTimeSec)
      : input.bossClearTimeSec ?? existing?.bossClearTimeSec ?? null;

  const entry: CoopLeaderboardEntry = {
    id: input.runId,
    stageId: input.stageId,
    teamName: sanitizeTeamName(playerData.teamName),
    distance: Math.max(existing?.distance ?? 0, Math.floor(input.distance)),
    score: Math.max(existing?.score ?? 0, Math.floor(input.score)),
    level: Math.max(existing?.level ?? 1, Math.floor(input.level)),
    bossClearTimeSec: mergedBossTime !== null ? Number(mergedBossTime.toFixed(1)) : null,
    bossesDefeated: Math.max(existing?.bossesDefeated ?? 0, Math.floor(input.bossesDefeated)),
    badges: Array.from(new Set([...(existing?.badges ?? []), ...input.badges])),
    isPlayer: true,
    date: Date.now(),
  };

  if (existingIdx >= 0) {
    playerData.entries[existingIdx] = entry;
  } else {
    playerData.entries.push(entry);
  }
  playerData.entries = trimEntriesPerStage(playerData.entries);

  saveCoopLeaderboardToLocalStorage(playerData);

  const stageBoard = getLeaderboardForTab(playerData, input.stageId);
  const allBoard = getLeaderboardForTab(playerData, 'all');
  const stageRankIdx = stageBoard.findIndex((e) => e.id === entry.id);
  const allRankIdx = allBoard.findIndex((e) => e.id === entry.id);

  const stageRank = stageRankIdx >= 0 ? stageRankIdx + 1 : stageBoard.length + 1;
  const allRank = allRankIdx >= 0 ? allRankIdx + 1 : allBoard.length + 1;

  const isNewPersonalBest = !prevBest || entry.score > prevBest.score;
  const isNewStageRecord =
    entry.score > 0 && (!prevTopOnStage || entry.score > prevTopOnStage.score || isNewPersonalBest);

  return {
    entry,
    stageRank,
    allRank,
    isNewStageRecord,
    isNewPersonalBest,
  };
}

export function updateTeamNameInLeaderboard(
  playerData: CoopLeaderboardData,
  newName: string,
  latestRunId?: string | null
): string {
  const clean = sanitizeTeamName(newName);
  playerData.teamName = clean;
  if (latestRunId) {
    for (const entry of playerData.entries) {
      if (entry.id === latestRunId) {
        entry.teamName = clean;
      }
    }
  }
  saveCoopLeaderboardToLocalStorage(playerData);
  return clean;
}

export function formatBossTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec) || sec <= 0) return '—';
  return `${sec.toFixed(1)}s`;
}
