import type { SpellId } from './Upgrades';

export type HeroClassId =
  | 'mage'
  | 'knight'
  | 'ranger'
  | 'necromancer'
  | 'vampire'
  | 'alchemist';

export type PrimaryAttackKind =
  | 'arcane_bolt'
  | 'sword_slash'
  | 'arrow_shot'
  | 'bone_bolt'
  | 'blood_claws'
  | 'blood_daggers'
  | 'acid_flask';

export type UnlockRule =
  | { type: 'free'; label: string }
  | { type: 'gold'; goldCost: number; label: string }
  | { type: 'level_or_gold'; metaLevel: number; goldCost: number; label: string }
  | { type: 'boss_or_gold'; bossKills: number; goldCost: number; label: string }
  | { type: 'kills_or_gold'; totalKills: number; goldCost: number; label: string };

export interface WeaponStyleDefinition {
  id: string;
  name: string;
  description: string;
  startingSpell: SpellId;
  primaryAttack: PrimaryAttackKind;
  unlockMasteryLevel: number; // 1 = starter, 2 = unlocked at Mastery Lv.2
  bonuses?: {
    cooldownMult?: number;
    damageMult?: number;
    critChanceBonus?: number;
    frostSlash?: boolean;
    extraMinions?: number;
  };
}

export interface HeroClassDefinition {
  id: HeroClassId;
  implemented: boolean;
  name: string;
  roleTitle: string;
  description: string;
  idleTexture: string;
  walkAnimKey: string;
  accentColor: number;
  unlockRule: UnlockRule;
  passiveName: string;
  passiveDesc: string;
  passiveUpgradedDesc: string;
  ultimateName: string;
  ultimateDesc: string;
  ultimateCooldownMs: number;
  styles: [WeaponStyleDefinition, WeaponStyleDefinition];
  baseStats: {
    maxHp: number;
    moveSpeed: number;
    baseDamage: number;
    critChance: number;
    dashCooldownMs: number;
    damageReduction?: number; // 0..0.75
  };
}

export const HERO_CLASS_IDS: HeroClassId[] = [
  'mage',
  'knight',
  'ranger',
  'necromancer',
  'vampire',
  'alchemist',
];

export const CLASS_MASTERY_MAX_LEVEL = 5;

export function getClassMasteryXpRequired(level: number): number {
  const table = [60, 120, 210, 340, 500];
  return table[Math.max(0, Math.min(table.length - 1, level - 1))];
}

export const HERO_CLASSES: Record<HeroClassId, HeroClassDefinition> = {
  mage: {
    id: 'mage',
    implemented: true,
    name: 'Маг склепа',
    roleTitle: 'Аркана и взрывы',
    description: 'Мастер стихийных чар с мощным резонансом и круговой Новой.',
    idleTexture: 'mage_0',
    walkAnimKey: 'mage_walk',
    accentColor: 0x6ce8ff,
    unlockRule: { type: 'free', label: 'Открыт с начала' },
    passiveName: 'Тайный резонанс',
    passiveDesc: 'Каждый 5-й выстрел наносит x2 урон и бьёт аркановой мини-волной.',
    passiveUpgradedDesc: 'Ур.3: Каждый 4-й выстрел наносит x2.2 урон и бьёт широкой мини-волной.',
    ultimateName: 'Аркановая Нова',
    ultimateDesc: 'Мощный круговой взрыв вокруг героя с огромным уроном и отбрасыванием.',
    ultimateCooldownMs: 9500,
    styles: [
      {
        id: 'mage_staff_bolts',
        name: 'Посох Стрел',
        description: 'Старт: Магическая стрела. Стабильный темп и частый резонанс.',
        startingSpell: 'arcane_bolt',
        primaryAttack: 'arcane_bolt',
        unlockMasteryLevel: 1,
      },
      {
        id: 'mage_staff_storm',
        name: 'Посох Грома',
        description: 'Старт: Цепная молния + -15% к откату всех заклинаний.',
        startingSpell: 'chain_lightning',
        primaryAttack: 'arcane_bolt',
        unlockMasteryLevel: 2,
        bonuses: { cooldownMult: 0.85 },
      },
    ],
    baseStats: {
      maxHp: 100,
      moveSpeed: 202,
      baseDamage: 14,
      critChance: 0.15,
      dashCooldownMs: 1320,
    },
  },

  knight: {
    id: 'knight',
    implemented: true,
    name: 'Тёмный рыцарь',
    roleTitle: 'Ближний бой и броня',
    description: 'Закованный в проклятую сталь воин с широким мечом и Вихрем клинков.',
    idleTexture: 'knight_0',
    walkAnimKey: 'knight_walk',
    accentColor: 0xff5c7a,
    unlockRule: {
      type: 'level_or_gold',
      metaLevel: 2,
      goldCost: 80,
      label: 'Ур. охотника 2 или 80g',
    },
    passiveName: 'Проклятая броня',
    passiveDesc: '-20% входящего урона. При получении удара выпускает кольцо шипов.',
    passiveUpgradedDesc: 'Ур.3: -30% входящего урона и усиленный взрыв шипов.',
    ultimateName: 'Вихрь клинков',
    ultimateDesc: '1.5с круговой стальной бури вокруг героя (+25% скорость бега).',
    ultimateCooldownMs: 10500,
    styles: [
      {
        id: 'knight_greatsword',
        name: 'Двуручный меч',
        description: 'Старт: Орбитальные клинки + широкая рубящая дуга меча.',
        startingSpell: 'orbital_blades',
        primaryAttack: 'sword_slash',
        unlockMasteryLevel: 1,
      },
      {
        id: 'knight_frostblade',
        name: 'Морозный клинок',
        description: 'Старт: Кольцо мороза + удары мечом замедляют врагов на 30%.',
        startingSpell: 'frost_ring',
        primaryAttack: 'sword_slash',
        unlockMasteryLevel: 2,
        bonuses: { frostSlash: true },
      },
    ],
    baseStats: {
      maxHp: 145,
      moveSpeed: 188,
      baseDamage: 20,
      critChance: 0.18,
      dashCooldownMs: 1420,
      damageReduction: 0.2,
    },
  },

  ranger: {
    id: 'ranger',
    implemented: true,
    name: 'Следопыт',
    roleTitle: 'Криты и скорость',
    description: 'Скоростной лучник: криты ускоряют бег и атаку, ульта выпускает веер из 9 стрел.',
    idleTexture: 'ranger_0',
    walkAnimKey: 'ranger_walk',
    accentColor: 0x6bf28f,
    unlockRule: { type: 'gold', goldCost: 60, label: 'Покупка за 60g' },
    passiveName: 'Инстинкт хищника',
    passiveDesc: 'Криты дают +12% скорости бега и атаки на 2.2с (до 3 стаков).',
    passiveUpgradedDesc: 'Ур.3: +16% скорости бега и атаки за стак на 2.6с (до 3 стаков).',
    ultimateName: 'Веерный залп',
    ultimateDesc: 'Выпускает 9 пробивающих стрел веером с гарантированным критом.',
    ultimateCooldownMs: 8500,
    styles: [
      {
        id: 'ranger_bow',
        name: 'Охотничий лук',
        description: 'Старт: Кольцо мороза + быстрые пробивающие стрелы (+8% крита).',
        startingSpell: 'frost_ring',
        primaryAttack: 'arrow_shot',
        unlockMasteryLevel: 1,
        bonuses: { critChanceBonus: 0.08 },
      },
      {
        id: 'ranger_crossbow',
        name: 'Огненный арбалет',
        description: 'Старт: Огненный шар + тяжёлые пробивающие болты (+25% урона).',
        startingSpell: 'fireball',
        primaryAttack: 'arrow_shot',
        unlockMasteryLevel: 2,
        bonuses: { damageMult: 1.25 },
      },
    ],
    baseStats: {
      maxHp: 95,
      moveSpeed: 220,
      baseDamage: 15,
      critChance: 0.26,
      dashCooldownMs: 1150,
    },
  },

  vampire: {
    id: 'vampire',
    implemented: true,
    name: 'Вампир',
    roleTitle: 'Вампиризм и риск',
    description: 'Лечится от крови врагов и наносит тем больше урона, чем ниже HP.',
    idleTexture: 'vampire_0',
    walkAnimKey: 'vampire_walk',
    accentColor: 0xe63946,
    unlockRule: {
      type: 'kills_or_gold',
      totalKills: 150,
      goldCost: 140,
      label: '150 убийств или 140g',
    },
    passiveName: 'Жажда крови',
    passiveDesc: 'Отхил за каждые 4 убийства или 3 крита + до +45% урона при низком HP.',
    passiveUpgradedDesc: 'Ур.3: Отхил чаще (3 убийства / 2 крита) и до +65% урона на низком HP.',
    ultimateName: 'Кровавый рой',
    ultimateDesc: '1.6с неуязвимости в стае летучих мышей + вытягивание HP у врагов вокруг.',
    ultimateCooldownMs: 11000,
    styles: [
      {
        id: 'vampire_claws',
        name: 'Кровавые когти',
        description: 'Старт: Орбитальные клинки + сверхбыстрые разрывающие когти.',
        startingSpell: 'orbital_blades',
        primaryAttack: 'blood_claws',
        unlockMasteryLevel: 1,
      },
      {
        id: 'vampire_daggers',
        name: 'Алые кинжалы',
        description: 'Старт: Цепная молния + веерный бросок кровоточащих кинжалов.',
        startingSpell: 'chain_lightning',
        primaryAttack: 'blood_daggers',
        unlockMasteryLevel: 2,
      },
    ],
    baseStats: {
      maxHp: 92,
      moveSpeed: 214,
      baseDamage: 17,
      critChance: 0.2,
      dashCooldownMs: 1200,
    },
  },

  necromancer: {
    id: 'necromancer',
    implemented: true,
    name: 'Некромант',
    roleTitle: 'Призыв скелетов',
    description: 'Поднимает армию дружественных скелетов-миньонов из павших врагов.',
    idleTexture: 'necromancer_0',
    walkAnimKey: 'necromancer_walk',
    accentColor: 0xc77dff,
    unlockRule: {
      type: 'boss_or_gold',
      bossKills: 1,
      goldCost: 180,
      label: 'Убей босса или 180g',
    },
    passiveName: 'Жатва душ',
    passiveDesc: '24% шанс поднять скелета-миньона из убитого врага (лимит 6).',
    passiveUpgradedDesc: 'Ур.3: 34% шанс призыва и лимит 8 скелетов-миньонов.',
    ultimateName: 'Зов легиона',
    ultimateDesc: 'Призывает 3 скелетов (или взрывает текущих в некро-AoE при лимите).',
    ultimateCooldownMs: 11000,
    styles: [
      {
        id: 'necro_bone',
        name: 'Костяной посох',
        description: 'Старт: Орбитальные клинки + мощные костяные заряды.',
        startingSpell: 'orbital_blades',
        primaryAttack: 'bone_bolt',
        unlockMasteryLevel: 1,
        bonuses: { damageMult: 1.15 },
      },
      {
        id: 'necro_swarm',
        name: 'Жезл Роя',
        description: 'Старт: Кольцо мороза + +2 к максимуму скелетов-миньонов.',
        startingSpell: 'frost_ring',
        primaryAttack: 'bone_bolt',
        unlockMasteryLevel: 2,
        bonuses: { extraMinions: 2 },
      },
    ],
    baseStats: {
      maxHp: 96,
      moveSpeed: 196,
      baseDamage: 14,
      critChance: 0.15,
      dashCooldownMs: 1360,
    },
  },

  alchemist: {
    id: 'alchemist',
    implemented: true,
    name: 'Чумной алхимик',
    roleTitle: 'Кислотные лужи и DoT',
    description: 'Заливает склеп ядовитыми лужами, ослабляя и растворяя толпы врагов.',
    idleTexture: 'alchemist_0',
    walkAnimKey: 'alchemist_walk',
    accentColor: 0xa2ff54,
    unlockRule: {
      type: 'level_or_gold',
      metaLevel: 4,
      goldCost: 150,
      label: 'Ур. охотника 4 или 150g',
    },
    passiveName: 'Токсичная реакция',
    passiveDesc: 'Враги в лужах замедляются и получают +25% урона от всех атак.',
    passiveUpgradedDesc: 'Ур.3: +40% уязвимости в лужах и дольше время действия кислоты.',
    ultimateName: 'Залп чумных колб',
    ultimateDesc: 'Швыряет 5 склянок вокруг себя, создавая море токсичных луж.',
    ultimateCooldownMs: 9500,
    styles: [
      {
        id: 'alch_acid',
        name: 'Кислотные склянки',
        description: 'Старт: Кольцо мороза + метание колб с кислотными лужами.',
        startingSpell: 'frost_ring',
        primaryAttack: 'acid_flask',
        unlockMasteryLevel: 1,
      },
      {
        id: 'alch_pyro',
        name: 'Алхимический огонь',
        description: 'Старт: Огненный шар + кислотные склянки (+15% урона).',
        startingSpell: 'fireball',
        primaryAttack: 'acid_flask',
        unlockMasteryLevel: 2,
        bonuses: { damageMult: 1.15 },
      },
    ],
    baseStats: {
      maxHp: 112,
      moveSpeed: 198,
      baseDamage: 15,
      critChance: 0.14,
      dashCooldownMs: 1340,
    },
  },
};

export function getHeroStyle(
  classId: HeroClassId,
  styleId: string | undefined
): WeaponStyleDefinition {
  const def = HERO_CLASSES[classId];
  return def.styles.find((s) => s.id === styleId) ?? def.styles[0];
}
