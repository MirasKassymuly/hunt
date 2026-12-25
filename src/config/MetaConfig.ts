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
