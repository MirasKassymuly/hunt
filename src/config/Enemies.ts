export type EnemyId = 'slime' | 'rabbit' | 'llama' | 'skeleton_hand';

export type EnemyBehavior = 'melee' | 'rusher' | 'ranged' | 'boss_hand';

export interface EnemyDefinition {
  id: EnemyId;
  name: string;
  behavior: EnemyBehavior;
  isBoss: boolean;
  textureBase: string;
  animKey: string;
  shadowTexture: 'shadow_small' | 'shadow_large' | 'shadow_boss';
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
  // Ranged enemy config
  preferredRange?: number;
  attackCooldownMs?: number;
  projectileSpeed?: number;
  projectileDamage?: number;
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
    hitboxRadius: 11,
    hitboxOffsetX: 5,
    hitboxOffsetY: 8,
    maxHp: 22,
    speed: 62,
    contactDamage: 8,
    knockbackResist: 0.1,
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
    maxHp: 28,
    speed: 146,
    contactDamage: 12,
    knockbackResist: 0.15,
    xpValue: 9,
    goldChance: 0.3,
    goldValue: 2,
    unlockTimeSec: 15,
    spawnWeight: 6,
  },

  llama: {
    id: 'llama',
    name: 'Плюющаяся лама',
    behavior: 'ranged',
    isBoss: false,
    textureBase: 'llama_0',
    animKey: 'llama_move',
    shadowTexture: 'shadow_small',
    shadowOffsetY: 17,
    hitboxRadius: 12,
    hitboxOffsetX: 6,
    hitboxOffsetY: 12,
    maxHp: 44,
    speed: 84,
    contactDamage: 10,
    knockbackResist: 0.25,
    xpValue: 14,
    goldChance: 0.4,
    goldValue: 3,
    unlockTimeSec: 38,
    spawnWeight: 4,
    preferredRange: 250,
    attackCooldownMs: 2200,
    projectileSpeed: 245,
    projectileDamage: 11,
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
    maxHp: 460,
    speed: 96,
    contactDamage: 22,
    knockbackResist: 0.88,
    xpValue: 90,
    goldChance: 1,
    goldValue: 25,
    unlockTimeSec: 70,
    spawnWeight: 0, // Spawned explicitly by WaveDirector as an elite boss
    attackCooldownMs: 3600,
  },
};

export const REGULAR_ENEMY_IDS: EnemyId[] = (Object.keys(ENEMY_REGISTRY) as EnemyId[]).filter(
  (id) => !ENEMY_REGISTRY[id].isBoss
);
