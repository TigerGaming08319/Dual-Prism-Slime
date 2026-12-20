import type { RealmPalette } from './levels';

export type CoopStageId = 'neon_factory' | 'gravity_rift' | 'shatterglass_citadel';

export interface CoopStageDef {
  id: CoopStageId;
  stageNumber: 1 | 2 | 3;
  name: string;
  shortName: string;
  subtitle: string;
  hazardTag: string;
  accentHex: string;
  palette: RealmPalette;
  archColorHex: number;
  speedMultiplier: number;
  waveSpacingMultiplier: number;
  laserGateChance: number;
  pistonBarrierChance: number;
  gravityPairChance: number;
  staggerCorridorChance: number;
  mirrorBarrierChance: number;
  fastRotorChance: number;
}

export const COOP_STAGES: CoopStageDef[] = [
  {
    id: 'neon_factory',
    stageNumber: 1,
    name: 'Neon Prism Factory',
    shortName: 'Neon Factory',
    subtitle: 'Sync Laser Gates & Piston Barriers',
    hazardTag: 'LASER GATES · PISTONS',
    accentHex: '#ff429e',
    palette: {
      name: 'Neon Prism Factory',
      fogHex: 0x160c2e,
      bgHex: 0x0e0720,
      skyTintHex: 0x6b4aa8,
      rimAHex: 0xff3b8d,
      rimBHex: 0x00f0ff,
      trackAHex: 0x3b2260,
      trackBHex: 0x1a4268,
    },
    archColorHex: 0xff6b35,
    speedMultiplier: 1.0,
    waveSpacingMultiplier: 1.0,
    laserGateChance: 0.34,
    pistonBarrierChance: 0.30,
    gravityPairChance: 0.08,
    staggerCorridorChance: 0.0,
    mirrorBarrierChance: 0.0,
    fastRotorChance: 0.08,
  },
  {
    id: 'gravity_rift',
    stageNumber: 2,
    name: 'Gravity Rift Canyon',
    shortName: 'Gravity Rift',
    subtitle: 'Paired Gravity Anomalies & Crystal Corridors',
    hazardTag: 'GRAVITY RIFTS · CORRIDORS',
    accentHex: '#c84bff',
    palette: {
      name: 'Gravity Rift Canyon',
      fogHex: 0x220a3d,
      bgHex: 0x150629,
      skyTintHex: 0x7e42b8,
      rimAHex: 0xd938ff,
      rimBHex: 0x00ffbe,
      trackAHex: 0x521d7d,
      trackBHex: 0x125264,
    },
    archColorHex: 0xc84bff,
    speedMultiplier: 1.05,
    waveSpacingMultiplier: 0.96,
    laserGateChance: 0.08,
    pistonBarrierChance: 0.08,
    gravityPairChance: 0.38,
    staggerCorridorChance: 0.34,
    mirrorBarrierChance: 0.0,
    fastRotorChance: 0.08,
  },
  {
    id: 'shatterglass_citadel',
    stageNumber: 3,
    name: 'Shatterglass Citadel',
    shortName: 'Shatterglass',
    subtitle: 'Mirror Barriers & High-Speed Prism Rotors',
    hazardTag: 'MIRROR GLASS · FAST ROTORS',
    accentHex: '#4ef4ff',
    palette: {
      name: 'Shatterglass Citadel',
      fogHex: 0x0d1b3c,
      bgHex: 0x081129,
      skyTintHex: 0x5d88cc,
      rimAHex: 0xff70d4,
      rimBHex: 0x74f6ff,
      trackAHex: 0x3b3878,
      trackBHex: 0x1b5284,
    },
    archColorHex: 0x6ef6ff,
    speedMultiplier: 1.1,
    waveSpacingMultiplier: 0.92,
    laserGateChance: 0.1,
    pistonBarrierChance: 0.06,
    gravityPairChance: 0.08,
    staggerCorridorChance: 0.12,
    mirrorBarrierChance: 0.34,
    fastRotorChance: 0.34,
  },
];

export function getCoopStageDef(id: CoopStageId): CoopStageDef {
  return COOP_STAGES.find((s) => s.id === id) ?? COOP_STAGES[0];
}

export function getNextCoopStageId(id: CoopStageId): CoopStageId {
  const idx = COOP_STAGES.findIndex((s) => s.id === id);
  const nextIdx = (idx + 1) % COOP_STAGES.length;
  return COOP_STAGES[nextIdx].id;
}
