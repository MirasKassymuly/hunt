export type MetaUpgradeId =
  | 'meta_vitality'
  | 'meta_regen'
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
  'meta_regen',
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
    description: '+12 к макс. HP за ранг',
    iconKey: 'icon_vitality',
    maxRank: 5,
    costs: [45, 100, 180, 290, 440],
  },
  meta_regen: {
    id: 'meta_regen',
    name: 'Дар жизни',
    description: '+0.5 HP/с базовой регенерации в забеге',
    iconKey: 'icon_regen',
    maxRank: 5,
    costs: [50, 110, 195, 310, 460],
  },
  meta_might: {
    id: 'meta_might',
    name: 'Древняя мощь',
    description: '+7% к базовому урону за ранг',
    iconKey: 'icon_might',
    maxRank: 5,
    costs: [55, 120, 210, 330, 500],
  },
  meta_swiftness: {
    id: 'meta_swiftness',
    name: 'Шаг тени',
    description: '+6% к скорости бега за ранг',
    iconKey: 'icon_swiftness',
    maxRank: 5,
    costs: [45, 100, 175, 275, 420],
  },
  meta_greed: {
    id: 'meta_greed',
    name: 'Алчность склепа',
    description: '+12% к добыче золота за ранг',
    iconKey: 'icon_crit_eye',
    maxRank: 5,
    costs: [55, 120, 210, 320, 480],
  },
  meta_wisdom: {
    id: 'meta_wisdom',
    name: 'Знание рун',
    description: '+15% к мета-опыту после смерти',
    iconKey: 'icon_haste',
    maxRank: 5,
    costs: [55, 120, 210, 330, 495],
  },
  meta_magnet: {
    id: 'meta_magnet',
    name: 'Зов артефакта',
    description: '+20% к радиусу магнита за ранг',
    iconKey: 'icon_magnet',
    maxRank: 5,
    costs: [35, 80, 145, 240, 375],
  },
  meta_dash: {
    id: 'meta_dash',
    name: 'Дыхание ветра',
    description: '-7% к откату рывка за ранг',
    iconKey: 'icon_quick_dash',
    maxRank: 5,
    costs: [45, 100, 185, 295, 440],
  },
};

export function getMetaXpRequired(metaLevel: number): number {
  const n = Math.max(1, metaLevel) - 1;
  return Math.round(180 + n * 160 + Math.pow(n, 1.4) * 55);
}
