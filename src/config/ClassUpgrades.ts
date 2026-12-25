import type { HeroClassId } from './Classes';

export type ClassUpgradeId =
  | 'cls_mage_resonance'
  | 'cls_mage_nova'
  | 'cls_mage_multicast'
  | 'cls_knight_cleave'
  | 'cls_knight_thorns'
  | 'cls_knight_whirlwind'
  | 'cls_ranger_pierce'
  | 'cls_ranger_barrage'
  | 'cls_ranger_frenzy'
  | 'cls_vampire_fangs'
  | 'cls_vampire_fury'
  | 'cls_vampire_swarm'
  | 'cls_necro_horde'
  | 'cls_necro_power'
  | 'cls_necro_legion'
  | 'cls_alch_acid'
  | 'cls_alch_duration'
  | 'cls_alch_barrage';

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
  'cls_ranger_pierce',
  'cls_ranger_barrage',
  'cls_ranger_frenzy',
  'cls_vampire_fangs',
  'cls_vampire_fury',
  'cls_vampire_swarm',
  'cls_necro_horde',
  'cls_necro_power',
  'cls_necro_legion',
  'cls_alch_acid',
  'cls_alch_duration',
  'cls_alch_barrage',
];

export const CLASS_UPGRADES: Record<ClassUpgradeId, ClassUpgradeDefinition> = {
  cls_mage_resonance: {
    id: 'cls_mage_resonance',
    classId: 'mage',
    name: 'Перегрузка арканы',
    iconKey: 'icon_arcane_bolt',
    accentColor: 0x7cf0ff,
    maxLevel: 3,
    getDescription: () => 'Тайный резонанс: +25% урона и +16px к радиусу мини-волны',
  },
  cls_mage_nova: {
    id: 'cls_mage_nova',
    classId: 'mage',
    name: 'Ярость Новы',
    iconKey: 'icon_chain_lightning',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Аркановая Нова»: -15% откат, +25% урона и +16px к радиусу Новы',
  },
  cls_mage_multicast: {
    id: 'cls_mage_multicast',
    classId: 'mage',
    name: 'Двойное эхо',
    iconKey: 'icon_haste',
    accentColor: 0xb185ff,
    maxLevel: 3,
    getDescription: () => '+14% шанс мгновенно выпустить дополнительный залп стрел',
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
    getDescription: () => 'Проклятая броня: +8% защиты, +50% урона и +16px к радиусу ответных шипов',
  },
  cls_knight_whirlwind: {
    id: 'cls_knight_whirlwind',
    classId: 'knight',
    name: 'Стальной ураган',
    iconKey: 'icon_quick_dash',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Вихрь клинков»: -12% откат, +0.25с длительности и +14px радиуса Вихря',
  },

  // Ranger exclusives
  cls_ranger_pierce: {
    id: 'cls_ranger_pierce',
    classId: 'ranger',
    name: 'Бронебойные стрелы',
    iconKey: 'icon_crit_eye',
    accentColor: 0x6bf28f,
    maxLevel: 3,
    getDescription: () => 'Стрелы: +1 пробитие насквозь и +20% к урону выстрелов',
  },
  cls_ranger_barrage: {
    id: 'cls_ranger_barrage',
    classId: 'ranger',
    name: 'Ливень стрел',
    iconKey: 'icon_swiftness',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Веерный залп»: -14% откат и +2 стрелы в веере',
  },
  cls_ranger_frenzy: {
    id: 'cls_ranger_frenzy',
    classId: 'ranger',
    name: 'Звериная хватка',
    iconKey: 'icon_haste',
    accentColor: 0xa6ff96,
    maxLevel: 3,
    getDescription: () => 'Инстинкт хищника: +6% скорости атаки и +4% бега за каждый стак критов',
  },

  // Vampire exclusives
  cls_vampire_fangs: {
    id: 'cls_vampire_fangs',
    classId: 'vampire',
    name: 'Алый голод',
    iconKey: 'icon_vitality',
    accentColor: 0xe63946,
    maxLevel: 3,
    getDescription: () => '+1 HP к вампиризму, +18% к урону и шире размах когтей',
  },
  cls_vampire_fury: {
    id: 'cls_vampire_fury',
    classId: 'vampire',
    name: 'Кровавое безумие',
    iconKey: 'icon_might',
    accentColor: 0xff4d6d,
    maxLevel: 3,
    getDescription: () => 'Жажда крови: +20% к максимальному бонусу урона на низком HP',
  },
  cls_vampire_swarm: {
    id: 'cls_vampire_swarm',
    classId: 'vampire',
    name: 'Повелитель ночи',
    iconKey: 'icon_quick_dash',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Кровавый рой»: -18% откат и +0.25с длительности роя',
  },

  // Necromancer exclusives
  cls_necro_horde: {
    id: 'cls_necro_horde',
    classId: 'necromancer',
    name: 'Владыка праха',
    iconKey: 'icon_orbital_blades',
    accentColor: 0xc77dff,
    maxLevel: 3,
    getDescription: () => '+2 к лимиту скелетов-миньонов и +8% к шансу Жатвы душ',
  },
  cls_necro_power: {
    id: 'cls_necro_power',
    classId: 'necromancer',
    name: 'Костяная ярость',
    iconKey: 'icon_might',
    accentColor: 0xdf73ff,
    maxLevel: 3,
    getDescription: () => '+22% к урону скелетов-миньонов и костяных зарядов',
  },
  cls_necro_legion: {
    id: 'cls_necro_legion',
    classId: 'necromancer',
    name: 'Ритуал гибели',
    iconKey: 'icon_fireball',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Зов легиона»: -18% откат и +30% урона взрыва костей',
  },

  // Alchemist exclusives
  cls_alch_acid: {
    id: 'cls_alch_acid',
    classId: 'alchemist',
    name: 'Едкая формула',
    iconKey: 'icon_frost_ring',
    accentColor: 0xa2ff54,
    maxLevel: 3,
    getDescription: () => 'Кислотные лужи: +20% к урону и +10px к радиусу разлива луж',
  },
  cls_alch_duration: {
    id: 'cls_alch_duration',
    classId: 'alchemist',
    name: 'Вязкий яд',
    iconKey: 'icon_magnet',
    accentColor: 0x6bf28f,
    maxLevel: 3,
    getDescription: () => '+0.8с к времени жизни луж и +6% уязвимости врагов в кислоте',
  },
  cls_alch_barrage: {
    id: 'cls_alch_barrage',
    classId: 'alchemist',
    name: 'Чумной шторм',
    iconKey: 'icon_fireball',
    accentColor: 0xffd166,
    maxLevel: 3,
    getDescription: () => 'Ульта «Залп чумных колб»: -18% откат и +1 дополнительная колба',
  },
};

export function getClassUpgradeIdsFor(classId: HeroClassId): ClassUpgradeId[] {
  return CLASS_UPGRADE_IDS.filter((id) => CLASS_UPGRADES[id].classId === classId);
}
