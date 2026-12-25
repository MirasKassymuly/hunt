import type { SpellId } from './Upgrades';

export type HeroClassId = 'mage' | 'knight';

export interface HeroClassDefinition {
  id: HeroClassId;
  name: string;
  title: string;
  description: string;
  unlockMetaLevel: number;
  idleTexture: string;
  walkAnimKey: string;
  accentColor: number;
  startingSpell: SpellId;
  primaryAttack: 'arcane_bolt' | 'sword_slash';
  baseStats: {
    maxHp: number;
    moveSpeed: number;
    baseDamage: number;
    critChance: number;
    dashCooldownMs: number;
  };
}

export const HERO_CLASS_IDS: HeroClassId[] = ['mage', 'knight'];

export const HERO_CLASSES: Record<HeroClassId, HeroClassDefinition> = {
  mage: {
    id: 'mage',
    name: 'Маг склепа',
    title: 'Дальний бой',
    description: 'Стреляет магическими стрелами. Быстрый и манёвренный.',
    unlockMetaLevel: 1,
    idleTexture: 'mage_0',
    walkAnimKey: 'mage_walk',
    accentColor: 0x6ce8ff,
    startingSpell: 'arcane_bolt',
    primaryAttack: 'arcane_bolt',
    baseStats: {
      maxHp: 100,
      moveSpeed: 200,
      baseDamage: 14,
      critChance: 0.15,
      dashCooldownMs: 1350,
    },
  },
  knight: {
    id: 'knight',
    name: 'Тёмный рыцарь',
    title: 'Ближний бой',
    description: 'Рубит врагов широкой дугой меча + стартует с Орбитальными клинками.',
    unlockMetaLevel: 3,
    idleTexture: 'knight_0',
    walkAnimKey: 'knight_walk',
    accentColor: 0xff5c7a,
    startingSpell: 'orbital_blades',
    primaryAttack: 'sword_slash',
    baseStats: {
      maxHp: 145,
      moveSpeed: 186,
      baseDamage: 20,
      critChance: 0.18,
      dashCooldownMs: 1450,
    },
  },
};

export type MetaUpgradeId =
  | 'meta_vitality'
  | 'meta_might'
  | 'meta_swiftness'
  | 'meta_greed'
  | 'meta_wisdom'
  | 'meta_magnet'
  | 'meta_dash';

export interface MetaUpgradeDefinition {
  id: MetaUpgradeId;
  name: string;
  description: string;
  iconKey: string;
  maxRank: number;
  costs: number[];
}

export const META_UPGRADE_IDS: MetaUpgradeId[] = [
  'meta_vitality',
  'meta_might',
  'meta_swiftness',
  'meta_greed',
  'meta_wisdom',
  'meta_magnet',
  'meta_dash',
];

export const META_UPGRADES: Record<MetaUpgradeId, MetaUpgradeDefinition> = {
  meta_vitality: {
    id: 'meta_vitality',
    name: 'Кровь титана',
    description: '+15 к макс. HP за ранг',
    iconKey: 'icon_vitality',
    maxRank: 5,
    costs: [20, 45, 80, 130, 200],
  },
  meta_might: {
    id: 'meta_might',
    name: 'Древняя мощь',
    description: '+10% к базовому урону за ранг',
    iconKey: 'icon_might',
    maxRank: 5,
    costs: [25, 55, 95, 150, 230],
  },
  meta_swiftness: {
    id: 'meta_swiftness',
    name: 'Шаг тени',
    description: '+6% к скорости бега за ранг',
    iconKey: 'icon_swiftness',
    maxRank: 5,
    costs: [20, 45, 80, 125, 190],
  },
  meta_greed: {
    id: 'meta_greed',
    name: 'Алчность склепа',
    description: '+20% к добыче золота за ранг',
    iconKey: 'icon_crit_eye',
    maxRank: 5,
    costs: [25, 55, 95, 145, 220],
  },
  meta_wisdom: {
    id: 'meta_wisdom',
    name: 'Знание рун',
    description: '+15% к мета-опыту после смерти',
    iconKey: 'icon_haste',
    maxRank: 5,
    costs: [25, 55, 95, 150, 225],
  },
  meta_magnet: {
    id: 'meta_magnet',
    name: 'Зов артефакта',
    description: '+20% к радиусу магнита за ранг',
    iconKey: 'icon_magnet',
    maxRank: 5,
    costs: [15, 35, 65, 110, 170],
  },
  meta_dash: {
    id: 'meta_dash',
    name: 'Дыхание ветра',
    description: '-8% к откату рывка за ранг',
    iconKey: 'icon_quick_dash',
    maxRank: 5,
    costs: [20, 45, 85, 135, 200],
  },
};

export function getMetaXpRequired(metaLevel: number): number {
  const n = Math.max(1, metaLevel) - 1;
  return Math.round(75 + n * 65 + Math.pow(n, 1.35) * 18);
}
