export type DifficultyId = 'hunter' | 'veteran' | 'nightmare';

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  shortLabel: string;
  rewardTag: string;
  colorHex: string;
  borderColor: number;
  enemyHpMult: number;
  enemyDmgMult: number;
  enemySpeedMult: number;
  spawnRateMult: number;
  hurtInvulnMs: number;
  rewardMult: number;
}

export const DIFFICULTY_IDS: DifficultyId[] = ['hunter', 'veteran', 'nightmare'];

export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  hunter: {
    id: 'hunter',
    name: 'Охотник',
    shortLabel: 'ОХОТНИК',
    rewardTag: 'СТАНДАРТ',
    colorHex: '#d8ccb8',
    borderColor: 0x8f6f36,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    enemySpeedMult: 1.0,
    spawnRateMult: 1.0,
    hurtInvulnMs: 420,
    rewardMult: 1.0,
  },
  veteran: {
    id: 'veteran',
    name: 'Ветеран',
    shortLabel: 'ВЕТЕРАН',
    rewardTag: '+25% НАГРАД',
    colorHex: '#ffaa44',
    borderColor: 0xff8c2b,
    enemyHpMult: 1.35,
    enemyDmgMult: 1.28,
    enemySpeedMult: 1.12,
    spawnRateMult: 1.18,
    hurtInvulnMs: 360,
    rewardMult: 1.25,
  },
  nightmare: {
    id: 'nightmare',
    name: 'Кошмар',
    shortLabel: 'КОШМАР',
    rewardTag: '+55% НАГРАД',
    colorHex: '#ff4d6d',
    borderColor: 0xe63946,
    enemyHpMult: 1.8,
    enemyDmgMult: 1.6,
    enemySpeedMult: 1.22,
    spawnRateMult: 1.35,
    hurtInvulnMs: 300,
    rewardMult: 1.55,
  },
};
