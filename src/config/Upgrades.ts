import type { HeroClassId } from './Classes';
import {
  CLASS_UPGRADES,
  getClassUpgradeIdsFor,
  type ClassUpgradeId,
} from './ClassUpgrades';

export type SpellId =
  | 'arcane_bolt'
  | 'fireball'
  | 'orbital_blades'
  | 'chain_lightning'
  | 'frost_ring';

export type PassiveId =
  | 'might'
  | 'haste'
  | 'swiftness'
  | 'vitality'
  | 'regeneration'
  | 'crit_eye'
  | 'magnet'
  | 'quick_dash';

export type UpgradeId = SpellId | PassiveId | ClassUpgradeId | 'fallback_boon';

export interface UpgradeDefinition {
  id: UpgradeId;
  kind: 'spell' | 'passive' | 'class' | 'fallback';
  name: string;
  iconKey: string;
  accentColor: number;
  maxLevel: number;
  getDescription: (nextLevel: number) => string;
}

export const SPELL_IDS: SpellId[] = [
  'arcane_bolt',
  'fireball',
  'orbital_blades',
  'chain_lightning',
  'frost_ring',
];

export const PASSIVE_IDS: PassiveId[] = [
  'might',
  'haste',
  'swiftness',
  'vitality',
  'regeneration',
  'crit_eye',
  'magnet',
  'quick_dash',
];

const BASE_UPGRADES: Record<SpellId | PassiveId | 'fallback_boon', UpgradeDefinition> = {
  arcane_bolt: {
    id: 'arcane_bolt',
    kind: 'spell',
    name: 'Магическая стрела',
    iconKey: 'icon_arcane_bolt',
    accentColor: 0x6ce8ff,
    maxLevel: 5,
    getDescription: (lvl) => {
      switch (lvl) {
        case 2:
          return '+25% урона и пробитие насквозь (+1 цель)';
        case 3:
          return 'Залп из 2 стрел веером';
        case 4:
          return '+20% скорострельности и +1 пробитие';
        case 5:
          return 'Залп из 3 стрел + усиленный урон';
        default:
          return 'Стреляет магической стрелой по цели';
      }
    },
  },

  fireball: {
    id: 'fireball',
    kind: 'spell',
    name: 'Огненный шар',
    iconKey: 'icon_fireball',
    accentColor: 0xff7b29,
    maxLevel: 5,
    getDescription: (lvl) => {
      switch (lvl) {
        case 1:
          return 'Авто-запуск огненного шара со взрывом по площади';
        case 2:
          return '+30% урона взрыва и шире радиус поражения';
        case 3:
          return 'Перезарядка короче на 22% и сильнее отбрасывание';
        case 4:
          return '+35% урона и гигантская огненная волна';
        case 5:
          return 'Выпускает 2 огненных шара одновременно';
        default:
          return 'Огненный взрыв по площади';
      }
    },
  },

  orbital_blades: {
    id: 'orbital_blades',
    kind: 'spell',
    name: 'Орбитальные клинки',
    iconKey: 'icon_orbital_blades',
    accentColor: 0xc77dff,
    maxLevel: 5,
    getDescription: (lvl) => {
      switch (lvl) {
        case 1:
          return '2 рунических клинка вращаются вокруг тебя';
        case 2:
          return '+1 клинок (всего 3) и быстрее вращение';
        case 3:
          return '+1 клинок (всего 4) и +25% урона';
        case 4:
          return '+1 клинок (всего 5) и шире орбита';
        case 5:
          return '6 вихревых клинков с высоким уроном';
        default:
          return 'Вращающиеся клинки вокруг игрока';
      }
    },
  },

  chain_lightning: {
    id: 'chain_lightning',
    kind: 'spell',
    name: 'Цепная молния',
    iconKey: 'icon_chain_lightning',
    accentColor: 0xffe066,
    maxLevel: 5,
    getDescription: (lvl) => {
      switch (lvl) {
        case 1:
          return 'Разряд поражает до 3 врагов по цепочке';
        case 2:
          return 'До 4 целей и +25% урона молнии';
        case 3:
          return 'До 5 целей и перезарядка короче на 20%';
        case 4:
          return 'До 7 целей и +30% урона разряда';
        case 5:
          return 'Шторм: до 9 целей с быстрым откатом';
        default:
          return 'Молния, прыгающая между врагами';
      }
    },
  },

  frost_ring: {
    id: 'frost_ring',
    kind: 'spell',
    name: 'Кольцо мороза',
    iconKey: 'icon_frost_ring',
    accentColor: 0x7ae7ff,
    maxLevel: 5,
    getDescription: (lvl) => {
      switch (lvl) {
        case 1:
          return 'Ледяная волна вокруг тебя: урон и замедление 45%';
        case 2:
          return 'Радиус волны больше и +30% урона';
        case 3:
          return 'Замедление дольше (3.2с) и быстрее откат';
        case 4:
          return 'Мощный морозный импульс: +40% урона и радиус';
        case 5:
          return 'Ледяная буря: огромный радиус и замедление 60%';
        default:
          return 'Замораживающая волна вокруг героя';
      }
    },
  },

  might: {
    id: 'might',
    kind: 'passive',
    name: 'Сила магии',
    iconKey: 'icon_might',
    accentColor: 0xff5c7a,
    maxLevel: 5,
    getDescription: () => '+18% к урону всех заклинаний и атак',
  },

  haste: {
    id: 'haste',
    kind: 'passive',
    name: 'Ускорение чар',
    iconKey: 'icon_haste',
    accentColor: 0x72f3ff,
    maxLevel: 5,
    getDescription: () => '-12% к перезарядке всего оружия и заклинаний',
  },

  swiftness: {
    id: 'swiftness',
    kind: 'passive',
    name: 'Сапоги ветра',
    iconKey: 'icon_swiftness',
    accentColor: 0x6bf28f,
    maxLevel: 3,
    getDescription: () => '+14% к скорости передвижения',
  },

  vitality: {
    id: 'vitality',
    kind: 'passive',
    name: 'Живучесть',
    iconKey: 'icon_vitality',
    accentColor: 0xe63946,
    maxLevel: 5,
    getDescription: () => '+25 к макс. HP и мгновенное лечение +35 HP',
  },

  regeneration: {
    id: 'regeneration',
    kind: 'passive',
    name: 'Регенерация',
    iconKey: 'icon_regen',
    accentColor: 0x52e59a,
    maxLevel: 5,
    getDescription: () => '+1.2 HP/с восстановления и +15% ко всему лечению',
  },

  crit_eye: {
    id: 'crit_eye',
    kind: 'passive',
    name: 'Око охотника',
    iconKey: 'icon_crit_eye',
    accentColor: 0xffd166,
    maxLevel: 5,
    getDescription: () => '+8% к шансу крита и +20% к силе крита',
  },

  magnet: {
    id: 'magnet',
    kind: 'passive',
    name: 'Рунический магнит',
    iconKey: 'icon_magnet',
    accentColor: 0x4cc9f0,
    maxLevel: 3,
    getDescription: () => '+55% к радиусу притягивания опыта и золота',
  },

  quick_dash: {
    id: 'quick_dash',
    kind: 'passive',
    name: 'Призрачный шаг',
    iconKey: 'icon_quick_dash',
    accentColor: 0xb185ff,
    maxLevel: 3,
    getDescription: () => '-14% к откату рывка и +12% урона на 1.5с после рывка',
  },

  fallback_boon: {
    id: 'fallback_boon',
    kind: 'fallback',
    name: 'Дар склепа',
    iconKey: 'icon_vitality',
    accentColor: 0xffd166,
    maxLevel: 99,
    getDescription: () => 'Восстанавливает 40 HP и даёт +25 золота',
  },
};

export const UPGRADE_REGISTRY: Record<UpgradeId, UpgradeDefinition> = {
  ...BASE_UPGRADES,
  ...(Object.fromEntries(
    Object.values(CLASS_UPGRADES).map((def) => [
      def.id,
      {
        id: def.id,
        kind: 'class' as const,
        name: def.name,
        iconKey: def.iconKey,
        accentColor: def.accentColor,
        maxLevel: def.maxLevel,
        getDescription: def.getDescription,
      },
    ])
  ) as Record<ClassUpgradeId, UpgradeDefinition>),
};

export interface UpgradeChoice {
  def: UpgradeDefinition;
  currentLevel: number;
  nextLevel: number;
  isNew: boolean;
}

export function rollUpgradeChoices(
  heroClassId: HeroClassId,
  spellLevels: Record<SpellId, number>,
  passiveLevels: Record<PassiveId, number>,
  classUpgradeLevels: Partial<Record<ClassUpgradeId, number>>,
  count = 3
): UpgradeChoice[] {
  const candidates: UpgradeChoice[] = [];

  for (const id of SPELL_IDS) {
    const cur = spellLevels[id] ?? 0;
    const def = UPGRADE_REGISTRY[id];
    if (cur < def.maxLevel) {
      candidates.push({ def, currentLevel: cur, nextLevel: cur + 1, isNew: cur === 0 });
    }
  }

  for (const id of PASSIVE_IDS) {
    const cur = passiveLevels[id] ?? 0;
    const def = UPGRADE_REGISTRY[id];
    if (cur < def.maxLevel) {
      candidates.push({ def, currentLevel: cur, nextLevel: cur + 1, isNew: cur === 0 });
    }
  }

  // Mix in exclusive upgrades for the active hero class
  for (const id of getClassUpgradeIdsFor(heroClassId)) {
    const cur = classUpgradeLevels[id] ?? 0;
    const def = UPGRADE_REGISTRY[id];
    if (cur < def.maxLevel) {
      candidates.push({ def, currentLevel: cur, nextLevel: cur + 1, isNew: cur === 0 });
    }
  }

  // Weighted selection without replacement
  const pool = candidates.map((choice) => {
    const boosted =
      choice.def.kind === 'class' ||
      (choice.def.kind === 'spell' && choice.currentLevel > 0);
    return {
      choice,
      weight: boosted ? 1.6 : 1.0,
    };
  });

  const picked: UpgradeChoice[] = [];
  while (picked.length < count && pool.length > 0) {
    let totalWeight = 0;
    for (const entry of pool) {
      totalWeight += entry.weight;
    }

    let roll = Math.random() * totalWeight;
    let selectedIndex = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= pool[i].weight;
      if (roll <= 0) {
        selectedIndex = i;
        break;
      }
    }

    picked.push(pool[selectedIndex].choice);
    pool.splice(selectedIndex, 1);
  }

  while (picked.length < count) {
    picked.push({
      def: UPGRADE_REGISTRY.fallback_boon,
      currentLevel: 0,
      nextLevel: 1,
      isNew: false,
    });
  }

  return picked;
}
