import { isValidAchievementId, type CoopAchievementId } from './achievements';
import {
  DEFAULT_COOP_LEADERBOARD_DATA,
  loadCoopLeaderboardFromLocalStorage,
  sanitizeCoopLeaderboardData,
  saveCoopLeaderboardToLocalStorage,
} from './coopLeaderboard';
import {
  DEFAULT_UNLOCKED_PORTRAITS,
  DEFAULT_UNLOCKED_THEMES,
  FACE_PORTRAITS,
  JELLY_THEMES,
  isValidPortraitId,
  isValidThemeId,
  meetsRequirement,
  type FacePortraitId,
  type JellyThemeId,
} from './customization';
import type { LeaderboardEntry, SaveData } from './types';
import { ensureWellFormedUtf16, isSaveWithinSizeLimit, ytPlayables } from './ytPlayables';

const STORAGE_KEY = 'dual_prism_slime_save_v1';
const ACHIEVEMENTS_LS_KEY = 'dual_prism_slime_coop_achievements_v1';

export const DEFAULT_SAVE: SaveData = {
  schemaVersion: 5,
  bestScore: 0,
  bestDistance: 0,
  maxLevel: 1,
  totalCrystals: 0,
  leaderboard: [],
  coopLeaderboard: structuredClone(DEFAULT_COOP_LEADERBOARD_DATA),
  muted: false,
  selectedPortrait: 'prism_pop',
  selectedPortraitB: 'cheeky_wink',
  selectedThemeA: 'candy_pink',
  selectedThemeB: 'electric_cyan',
  unlockedPortraits: [...DEFAULT_UNLOCKED_PORTRAITS],
  unlockedThemes: [...DEFAULT_UNLOCKED_THEMES],
  unlockedAchievements: [],
};

const memFallback = new Map<string, unknown>();

export function evaluateUnlocks(save: SaveData): string[] {
  const newlyUnlocked: string[] = [];
  const stats = {
    maxLevel: save.maxLevel,
    totalCrystals: save.totalCrystals,
    bestDistance: save.bestDistance,
  };

  for (const p of FACE_PORTRAITS) {
    if (!save.unlockedPortraits.includes(p.id) && meetsRequirement(p.requirement, stats)) {
      save.unlockedPortraits.push(p.id);
      if (p.requirement.type !== 'default') {
        newlyUnlocked.push(`FACE: ${p.name}`);
      }
    }
  }

  for (const t of JELLY_THEMES) {
    if (!save.unlockedThemes.includes(t.id) && meetsRequirement(t.requirement, stats)) {
      save.unlockedThemes.push(t.id);
      if (t.requirement.type !== 'default') {
        newlyUnlocked.push(`THEME: ${t.name}`);
      }
    }
  }

  return newlyUnlocked;
}

function sanitizeSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE);
  }
  const r = raw as Partial<SaveData>;
  const bestDistance =
    typeof r.bestDistance === 'number' && Number.isFinite(r.bestDistance) && r.bestDistance >= 0
      ? Math.floor(r.bestDistance)
      : 0;
  const bestScoreRaw =
    typeof r.bestScore === 'number' && Number.isFinite(r.bestScore) && r.bestScore >= 0
      ? Math.floor(r.bestScore)
      : bestDistance;
  const maxLevel =
    typeof r.maxLevel === 'number' && Number.isFinite(r.maxLevel) && r.maxLevel >= 1
      ? Math.floor(r.maxLevel)
      : 1;
  const totalCrystals =
    typeof r.totalCrystals === 'number' && Number.isFinite(r.totalCrystals) && r.totalCrystals >= 0
      ? Math.floor(r.totalCrystals)
      : 0;

  const leaderboard: LeaderboardEntry[] = Array.isArray(r.leaderboard)
    ? (r.leaderboard as unknown[])
        .filter(
          (e): e is Partial<LeaderboardEntry> =>
            !!e &&
            typeof e === 'object' &&
            typeof (e as Partial<LeaderboardEntry>).distance === 'number' &&
            Number.isFinite((e as Partial<LeaderboardEntry>).distance) &&
            ((e as Partial<LeaderboardEntry>).distance as number) >= 0
        )
        .map((e) => {
          const dist = Math.floor(e.distance ?? 0);
          const sc =
            typeof e.score === 'number' && Number.isFinite(e.score) && e.score >= 0
              ? Math.floor(e.score)
              : dist;
          const lvl =
            typeof e.level === 'number' && Number.isFinite(e.level) && e.level >= 1
              ? Math.floor(e.level)
              : 1;
          return {
            score: sc,
            distance: dist,
            level: lvl,
            date: typeof e.date === 'number' && Number.isFinite(e.date) ? e.date : Date.now(),
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
    : [];

  const unlockedPortraitsSet = new Set<FacePortraitId>(DEFAULT_UNLOCKED_PORTRAITS);
  if (Array.isArray(r.unlockedPortraits)) {
    for (const id of r.unlockedPortraits) {
      if (isValidPortraitId(id)) unlockedPortraitsSet.add(id);
    }
  }

  const unlockedThemesSet = new Set<JellyThemeId>(DEFAULT_UNLOCKED_THEMES);
  if (Array.isArray(r.unlockedThemes)) {
    for (const id of r.unlockedThemes) {
      if (isValidThemeId(id)) unlockedThemesSet.add(id);
    }
  }

  const unlockedAchievementsSet = new Set<CoopAchievementId>();
  if (Array.isArray(r.unlockedAchievements)) {
    for (const id of r.unlockedAchievements) {
      if (isValidAchievementId(id)) unlockedAchievementsSet.add(id);
    }
  }
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      const lsRaw = window.localStorage.getItem(ACHIEVEMENTS_LS_KEY);
      if (lsRaw) {
        const parsed = JSON.parse(lsRaw);
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (isValidAchievementId(id)) unlockedAchievementsSet.add(id);
          }
        }
      }
    } catch {
      // Ignore localStorage access errors in restricted iframes
    }
  }

  const lsCoopLb = loadCoopLeaderboardFromLocalStorage();
  const rawCoopLb = sanitizeCoopLeaderboardData(r.coopLeaderboard);
  const mergedCoopEntriesMap = new Map(rawCoopLb.entries.map((e) => [e.id, e]));
  if (lsCoopLb) {
    for (const e of lsCoopLb.entries) {
      const existing = mergedCoopEntriesMap.get(e.id);
      if (!existing || e.score >= existing.score) {
        mergedCoopEntriesMap.set(e.id, e);
      }
    }
  }
  const coopLeaderboard = sanitizeCoopLeaderboardData({
    teamName: r.coopLeaderboard?.teamName ?? lsCoopLb?.teamName ?? rawCoopLb.teamName,
    entries: Array.from(mergedCoopEntriesMap.values()),
  });

  const save: SaveData = {
    schemaVersion: 5,
    bestScore: Math.max(bestScoreRaw, leaderboard[0]?.score ?? 0),
    bestDistance: Math.max(bestDistance, ...leaderboard.map((e) => e.distance), 0),
    maxLevel: Math.max(maxLevel, ...leaderboard.map((e) => e.level), 1),
    totalCrystals,
    leaderboard,
    coopLeaderboard,
    muted: Boolean(r.muted),
    selectedPortrait: isValidPortraitId(r.selectedPortrait) ? r.selectedPortrait : 'prism_pop',
    selectedPortraitB: isValidPortraitId(r.selectedPortraitB) ? r.selectedPortraitB : 'cheeky_wink',
    selectedThemeA: isValidThemeId(r.selectedThemeA) ? r.selectedThemeA : 'candy_pink',
    selectedThemeB: isValidThemeId(r.selectedThemeB) ? r.selectedThemeB : 'electric_cyan',
    unlockedPortraits: Array.from(unlockedPortraitsSet),
    unlockedThemes: Array.from(unlockedThemesSet),
    unlockedAchievements: Array.from(unlockedAchievementsSet),
  };

  // Ensure any items earned by lifetime stats are unlocked
  evaluateUnlocks(save);

  // Guard selected items so they are always unlocked
  if (!save.unlockedPortraits.includes(save.selectedPortrait)) {
    save.selectedPortrait = 'prism_pop';
  }
  if (!save.unlockedPortraits.includes(save.selectedPortraitB)) {
    save.selectedPortraitB = 'cheeky_wink';
  }
  if (!save.unlockedThemes.includes(save.selectedThemeA)) {
    save.selectedThemeA = 'candy_pink';
  }
  if (!save.unlockedThemes.includes(save.selectedThemeB)) {
    save.selectedThemeB = 'electric_cyan';
  }

  return save;
}

let latestSaveSnapshot: SaveData | null = null;
let pendingSavePromise: Promise<void> | null = null;
let hasLoadedSave = false;
let inFlightLoad: Promise<SaveData> | null = null;
let lastSavedCloudJson: string | null = null;

function serializeSaveForCloud(save: SaveData): string {
  const clean = sanitizeSave(save);
  let json = ensureWellFormedUtf16(JSON.stringify(clean));
  if (!isSaveWithinSizeLimit(json)) {
    const trimmed: SaveData = {
      ...clean,
      coopLeaderboard: {
        ...clean.coopLeaderboard,
        entries: clean.coopLeaderboard.entries.slice(0, 10),
      },
      leaderboard: clean.leaderboard.slice(0, 5),
    };
    json = ensureWellFormedUtf16(JSON.stringify(trimmed));
  }
  return json;
}

export async function loadSave(): Promise<SaveData> {
  if (inFlightLoad) return inFlightLoad;
  inFlightLoad = (async (): Promise<SaveData> => {
    try {
      if (ytPlayables.isInPlayablesEnv()) {
        try {
          const raw = await ytPlayables.loadData(2500);
          if (raw) {
            const loaded = sanitizeSave(JSON.parse(raw));
            latestSaveSnapshot = loaded;
            lastSavedCloudJson = serializeSaveForCloud(loaded);
            return loaded;
          }
        } catch {
          ytPlayables.logWarning();
        }
        const fallback = sanitizeSave(structuredClone(DEFAULT_SAVE));
        latestSaveSnapshot = fallback;
        return fallback;
      }

      const pf = window.pillowfort?.storage;
      if (pf) {
        try {
          const data = await Promise.race([
            pf.get<unknown>(STORAGE_KEY, null),
            new Promise<null>((resolve) => setTimeout(() => resolve(null), 600)),
          ]);
          if (data) {
            const loaded = sanitizeSave(data);
            latestSaveSnapshot = loaded;
            return loaded;
          }
        } catch {
          // Fall through to localStorage / defaults
        }
      }

      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const loaded = sanitizeSave(JSON.parse(raw));
          latestSaveSnapshot = loaded;
          return loaded;
        }
      } catch {
        if (memFallback.has(STORAGE_KEY)) {
          const loaded = sanitizeSave(memFallback.get(STORAGE_KEY));
          latestSaveSnapshot = loaded;
          return loaded;
        }
      }
      const fallback = sanitizeSave(structuredClone(DEFAULT_SAVE));
      latestSaveSnapshot = fallback;
      return fallback;
    } finally {
      hasLoadedSave = true;
      inFlightLoad = null;
    }
  })();
  return inFlightLoad;
}

export async function persistSave(save: SaveData): Promise<void> {
  if (ytPlayables.isInPlayablesEnv() && !hasLoadedSave) {
    if (inFlightLoad) {
      await inFlightLoad;
    } else {
      return;
    }
  }

  const clean = sanitizeSave(save);
  latestSaveSnapshot = clean;
  memFallback.set(STORAGE_KEY, clean);

  if (ytPlayables.isInPlayablesEnv()) {
    const json = serializeSaveForCloud(clean);
    if (json === lastSavedCloudJson) {
      return;
    }
    const task = ytPlayables.saveData(json).then((ok) => {
      if (ok) {
        lastSavedCloudJson = json;
      }
    });
    pendingSavePromise = task;
    await task;
    return;
  }

  saveCoopLeaderboardToLocalStorage(clean.coopLeaderboard);

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    window.localStorage.setItem(ACHIEVEMENTS_LS_KEY, JSON.stringify(clean.unlockedAchievements));
  } catch {
    // Sandboxed iframe fallback handled by pillowfort.storage / memFallback
  }

  const pf = window.pillowfort?.storage;
  if (pf) {
    try {
      const task = pf.set(STORAGE_KEY, clean);
      pendingSavePromise = task;
      await task;
    } catch {
      // Ignore storage quota / iframe transient errors
    }
  }
}

export async function flushSave(save?: SaveData): Promise<void> {
  const target = save ?? latestSaveSnapshot;
  if (target) {
    await persistSave(target);
  }
  if (pendingSavePromise) {
    try {
      await pendingSavePromise;
    } catch {
      // Best-effort flush before pause eviction
    }
  }
}

export function registerAutoSave(getSave: () => SaveData): () => void {
  if (ytPlayables.isInPlayablesEnv()) {
    const timer = window.setInterval(() => {
      void persistSave(getSave());
    }, 15000);
    return () => window.clearInterval(timer);
  }
  const pf = window.pillowfort?.storage;
  if (pf?.onAutoSave) {
    return pf.onAutoSave(() => ({ [STORAGE_KEY]: sanitizeSave(getSave()) }), {
      intervalMs: 12000,
    });
  }
  return () => {};
}
