import type { HeroClassId } from './Classes';

export type ClassUpgradeId =
  | 'cls_mage_resonance'
  | 'cls_mage_nova'
  | 'cls_mage_multicast'
  | 'cls_knight_cleave'
  | 'cls_knight_thorns'
  | 'cls_knight_whirlwind';

export interface ClassUpgradeDefinition {
  id: ClassUpgradeId;
  classId: HeroClassId;
  name: string;
  iconKey: string;
  accentColor: number;
  maxLevel: number;
  getDescription: (nextLevel: number) => string;
}

export const CLASS_UPGRADE_IDS: ClassUpgradeId[] = [
  'cls_mage_resonance',
  'cls_mage_nova',
  'cls_mage_multicast',
  'cls_knight_cleave',
  'cls_knight_thorns',
  'cls_knight_whirlwind',
];

export const CLASS_UPGRADES: Record<ClassUpgradeId, ClassUpgradeDefinition> = {
  cls_mage_resonance: {
    id: 'cls_mage_resonance',
    classId: 'mage',
    name: 'Перегрузка арканы',
    iconKey: 'icon_arcane_bolt',
    accentColor: 0x7cf0ff,
    maxLevel: 3,
    getDescription: () => 'Тайный резонанс: +35% урона и +24px к радиусу мини-волны',
  },
  cls_mage_nova: {
    id: 'cls_mage_nova',
    classId: 'mage',
    name: 'Ярость Новы',
    iconKey: 'icon_chain_lightning',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Аркановая Нова»: -18% откат и +35% к урону взрыва',
  },
  cls_mage_multicast: {
    id: 'cls_mage_multicast',
    classId: 'mage',
    name: 'Двойное эхо',
    iconKey: 'icon_haste',
    accentColor: 0xb185ff,
    maxLevel: 3,
    getDescription: () => '+18% шанс мгновенно выпустить дополнительный залп стрел',
  },

  cls_knight_cleave: {
    id: 'cls_knight_cleave',
    classId: 'knight',
    name: 'Закалённый двуручник',
    iconKey: 'icon_orbital_blades',
    accentColor: 0xff5c7a,
    maxLevel: 3,
    getDescription: () => 'Дуга меча: +25% к урону и +16px к дальности разрубания',
  },
  cls_knight_thorns: {
    id: 'cls_knight_thorns',
    classId: 'knight',
    name: 'Кровавые шипы',
    iconKey: 'icon_vitality',
    accentColor: 0xe63946,
    maxLevel: 3,
    getDescription: () => 'Проклятая броня: +8% защиты и +50% урона ответных шипов',
  },
  cls_knight_whirlwind: {
    id: 'cls_knight_whirlwind',
    classId: 'knight',
    name: 'Стальной ураган',
    iconKey: 'icon_quick_dash',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Вихрь клинков»: -18% откат и +0.35с длительности',
  },
};

export function getClassUpgradeIdsFor(classId: HeroClassId): ClassUpgradeId[] {
  return CLASS_UPGRADE_IDS.filter((id) => CLASS_UPGRADES[id].classId === classId);
}
