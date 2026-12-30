export type EnemyId =
  | 'slime'
  | 'rabbit'
  | 'llama'
  | 'bloat_toad'
  | 'crypt_golem'
  | 'veil_wraith'
  | 'cult_goat'
  | 'skeleton_hand'
  | 'bell_warden'
  | 'crimson_stag';

export type EnemyBehavior =
  | 'melee'
  | 'rusher'
  | 'ranged'
  | 'bomber'
  | 'shield_tank'
  | 'phase_flanker'
  | 'buffer_summoner'
  | 'boss_hand'
  | 'boss_bell'
  | 'boss_stag';

export interface EnemyDefinition {
  id: EnemyId;
  name: string;
  behavior: EnemyBehavior;
  isBoss: boolean;
  isElite?: boolean;
  textureBase: string;
  animKey: string;
  shadowTexture:
    | 'shadow_small'
    | 'shadow_medium'
    | 'shadow_large'
    | 'shadow_wraith'
    | 'shadow_boss'
    | 'shadow_boss_xl';
  shadowOffsetY: number;
  hitboxRadius: number;
  hitboxOffsetX: number;
  hitboxOffsetY: number;
  maxHp: number;
  speed: number;
  contactDamage: number;
  knockbackResist: number; // 0 = full knockback, 1 = immune
  xpValue: number;
  goldChance: number;
  goldValue: number;
  unlockTimeSec: number;
  spawnWeight: number;
  maxConcurrent?: number;
  // Ranged / special enemy config
  preferredRange?: number;
  attackCooldownMs?: number;
  projectileSpeed?: number;
  projectileDamage?: number;
  // Boss config
  phaseThresholds?: number[];
  bossColor?: number;
}

/**
 * Extensible enemy registry.
 * Adding new mobs or bosses in future updates only requires adding
 * a sprite in PixelSprites.ts and an entry here.
 */
export const ENEMY_REGISTRY: Record<EnemyId, EnemyDefinition> = {
  slime: {
    id: 'slime',
    name: 'Слизень',
    behavior: 'melee',
    isBoss: false,
    textureBase: 'slime_0',
    animKey: 'slime_move',
    shadowTexture: 'shadow_small',
    shadowOffsetY: 11,
    hitboxRadius: 10,
    hitboxOffsetX: 6,
    hitboxOffsetY: 9,
    maxHp: 30,
    speed: 86,
    contactDamage: 12,
    knockbackResist: 0.22,
    xpValue: 5,
    goldChance: 0.22,
    goldValue: 1,
    unlockTimeSec: 0,
    spawnWeight: 10,
  },

  rabbit: {
    id: 'rabbit',
    name: 'Кровожадный кролик',
    behavior: 'rusher',
    isBoss: false,
    textureBase: 'rabbit_0',
    animKey: 'rabbit_move',
    shadowTexture: 'shadow_small',
    shadowOffsetY: 12,
    hitboxRadius: 10,
    hitboxOffsetX: 6,
    hitboxOffsetY: 8,
    maxHp: 38,
    speed: 176,
    contactDamage: 16,
    knockbackResist: 0.26,
    xpValue: 9,
    goldChance: 0.3,
    goldValue: 2,
    unlockTimeSec: 8,
    spawnWeight: 6,
  },

  llama: {
    id: 'llama',
    name: 'Плюющаяся лама',
    behavior: 'ranged',
    isBoss: false,
    textureBase: 'llama_0',
    animKey: 'llama_move',
    shadowTexture: 'shadow_medium',
    shadowOffsetY: 17,
    hitboxRadius: 12,
    hitboxOffsetX: 6,
    hitboxOffsetY: 12,
    maxHp: 58,
    speed: 98,
    contactDamage: 14,
    knockbackResist: 0.35,
    xpValue: 14,
    goldChance: 0.4,
    goldValue: 3,
    unlockTimeSec: 24,
    spawnWeight: 4,
    preferredRange: 250,
    attackCooldownMs: 1850,
    projectileSpeed: 325,
    projectileDamage: 16,
  },

  bloat_toad: {
    id: 'bloat_toad',
    name: 'Чумная жаба',
    behavior: 'bomber',
    isBoss: false,
    textureBase: 'bloat_toad_0',
    animKey: 'bloat_toad_move',
    shadowTexture: 'shadow_medium',
    shadowOffsetY: 14,
    hitboxRadius: 14,
    hitboxOffsetX: 6,
    hitboxOffsetY: 6,
    maxHp: 74,
    speed: 102,
    contactDamage: 14,
    knockbackResist: 0.44,
    xpValue: 16,
    goldChance: 0.42,
    goldValue: 3,
    unlockTimeSec: 52,
    spawnWeight: 6,
    maxConcurrent: 14,
  },

  crypt_golem: {
    id: 'crypt_golem',
    name: 'Надгробный голем',
    behavior: 'shield_tank',
    isBoss: false,
    isElite: true,
    textureBase: 'crypt_golem_0',
    animKey: 'crypt_golem_move',
    shadowTexture: 'shadow_large',
    shadowOffsetY: 22,
    hitboxRadius: 20,
    hitboxOffsetX: 6,
    hitboxOffsetY: 8,
    maxHp: 240,
    speed: 68,
    contactDamage: 22,
    knockbackResist: 0.95,
    xpValue: 30,
    goldChance: 0.65,
    goldValue: 6,
    unlockTimeSec: 82,
    spawnWeight: 4,
    maxConcurrent: 6,
    attackCooldownMs: 2650,
  },

  veil_wraith: {
    id: 'veil_wraith',
    name: 'Призрак завесы',
    behavior: 'phase_flanker',
    isBoss: false,
    textureBase: 'veil_wraith_0',
    animKey: 'veil_wraith_move',
    shadowTexture: 'shadow_wraith',
    shadowOffsetY: 20,
    hitboxRadius: 11,
    hitboxOffsetX: 7,
    hitboxOffsetY: 8,
    maxHp: 76,
    speed: 132,
    contactDamage: 20,
    knockbackResist: 0.55,
    xpValue: 22,
    goldChance: 0.5,
    goldValue: 4,
    unlockTimeSec: 120,
    spawnWeight: 5,
    maxConcurrent: 8,
    attackCooldownMs: 3400,
  },

  cult_goat: {
    id: 'cult_goat',
    name: 'Козёл-культист',
    behavior: 'buffer_summoner',
    isBoss: false,
    isElite: true,
    textureBase: 'cult_goat_0',
    animKey: 'cult_goat_move',
    shadowTexture: 'shadow_medium',
    shadowOffsetY: 20,
    hitboxRadius: 13,
    hitboxOffsetX: 6,
    hitboxOffsetY: 14,
    maxHp: 185,
    speed: 86,
    contactDamage: 18,
    knockbackResist: 0.62,
    xpValue: 45,
    goldChance: 0.9,
    goldValue: 10,
    unlockTimeSec: 165,
    spawnWeight: 3,
    maxConcurrent: 3,
    preferredRange: 300,
    attackCooldownMs: 4400,
  },

  skeleton_hand: {
    id: 'skeleton_hand',
    name: 'Огромная рука скелета',
    behavior: 'boss_hand',
    isBoss: true,
    textureBase: 'skeleton_hand_0',
    animKey: 'skeleton_hand_move',
    shadowTexture: 'shadow_boss',
    shadowOffsetY: 26,
    hitboxRadius: 23,
    hitboxOffsetX: 5,
    hitboxOffsetY: 6,
    maxHp: 1050,
    speed: 116,
    contactDamage: 26,
    knockbackResist: 0.9,
    xpValue: 140,
    goldChance: 1,
    goldValue: 40,
    unlockTimeSec: 70,
    spawnWeight: 0, // Spawned explicitly by WaveDirector as an elite boss
    attackCooldownMs: 2350,
    phaseThresholds: [0.5],
    bossColor: 0xff2950,
  },

  bell_warden: {
    id: 'bell_warden',
    name: 'Звонарь Склепа',
    behavior: 'boss_bell',
    isBoss: true,
    textureBase: 'bell_warden_0',
    animKey: 'bell_warden_move',
    shadowTexture: 'shadow_boss_xl',
    shadowOffsetY: 36,
    hitboxRadius: 28,
    hitboxOffsetX: 10,
    hitboxOffsetY: 20,
    maxHp: 2600,
    speed: 92,
    contactDamage: 32,
    knockbackResist: 0.96,
    xpValue: 240,
    goldChance: 1,
    goldValue: 75,
    unlockTimeSec: 160,
    spawnWeight: 0,
    attackCooldownMs: 2300,
    phaseThresholds: [0.55],
    bossColor: 0xff8c2b,
  },

  crimson_stag: {
    id: 'crimson_stag',
    name: 'Багровый Олень Бездны',
    behavior: 'boss_stag',
    isBoss: true,
    textureBase: 'crimson_stag_0',
    animKey: 'crimson_stag_move',
    shadowTexture: 'shadow_boss_xl',
    shadowOffsetY: 42,
    hitboxRadius: 27,
    hitboxOffsetX: 17,
    hitboxOffsetY: 36,
    maxHp: 5000,
    speed: 142,
    contactDamage: 36,
    knockbackResist: 0.94,
    xpValue: 400,
    goldChance: 1,
    goldValue: 140,
    unlockTimeSec: 270,
    spawnWeight: 0,
    attackCooldownMs: 2050,
    phaseThresholds: [0.65, 0.3],
    bossColor: 0xff1f4b,
  },
};

export const REGULAR_ENEMY_IDS: EnemyId[] = (Object.keys(ENEMY_REGISTRY) as EnemyId[]).filter(
  (id) => !ENEMY_REGISTRY[id].isBoss
);
