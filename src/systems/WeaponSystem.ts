import Phaser from 'phaser';
import type { HeroClassId } from '../config/Classes';
import { CLASS_UPGRADE_IDS, type ClassUpgradeId } from '../config/ClassUpgrades';
import {
  PASSIVE_IDS,
  SPELL_IDS,
  UPGRADE_REGISTRY,
  rollUpgradeChoices,
  type PassiveId,
  type SpellId,
  type UpgradeChoice,
  type UpgradeId,
} from '../config/Upgrades';
import { soundFX } from '../assets/SoundFX';
import type { Player } from '../entities/Player';
import type { EnemyPool, PooledEnemy } from './EnemyPool';
import type { HazardZoneSystem } from './HazardZoneSystem';
import { ProjectilePool, type PooledProjectile } from './ProjectilePool';

export interface ActiveSpellHudItem {
  id: SpellId;
  iconKey: string;
  level: number;
}

export interface ArcaneBoltProfile {
  count: number;
  spreadRad: number;
  pierce: number;
  damage: number;
  cooldownMs: number;
  speed: number;
}

export type SpellDamageHandler = (
  enemy: PooledEnemy,
  baseDamage: number,
  hitAngle: number,
  knockback: number,
  allowCrit?: boolean,
  forceCrit?: boolean,
  isDirectional?: boolean
) => void;

export interface WeaponFxCallbacks {
  onDamageEnemy: SpellDamageHandler;
  onCameraTrauma: (amount: number) => void;
  onExplosionSparks: (x: number, y: number, color: number, count: number) => void;
  onPlayerHeal?: (healedAmount: number) => void;
}

/**
 * Manages active spells, in-run passives, exclusive class upgrades,
 * class weapon styles, and class passive procs.
 */
export class WeaponSystem {
  public readonly fireballPool: ProjectilePool;
  public readonly arrowPool: ProjectilePool;
  public readonly daggerPool: ProjectilePool;
  public readonly bonePool: ProjectilePool;
  public readonly flaskPool: ProjectilePool;
  public readonly spellLevels: Record<SpellId, number>;
  public readonly passiveLevels: Record<PassiveId, number>;
  public readonly classUpgradeLevels: Partial<Record<ClassUpgradeId, number>> = {};

  private readonly scene: Phaser.Scene;
  private readonly heroClassId: HeroClassId;
  private readonly bladeSprites: Phaser.GameObjects.Image[] = [];
  private readonly bladeHitCooldowns = new WeakMap<PooledEnemy, number>();
  private readonly enemyIterScratch: PooledEnemy[] = [];
  private readonly lightningGfx: Phaser.GameObjects.Graphics;

  private orbitAngle = 0;
  private elapsedMs = 0;
  private fireballCooldownMs = 1200;
  private lightningCooldownMs = 1500;
  private frostCooldownMs = 2000;
  private lightningFadeMs = 0;
  private cachedBaseDamage = 15;
  private cachedDamageMult = 1;

  constructor(
    scene: Phaser.Scene,
    worldBounds: Phaser.Geom.Rectangle,
    heroClassId: HeroClassId,
    startingSpell: SpellId = 'arcane_bolt'
  ) {
    this.scene = scene;
    this.heroClassId = heroClassId;
    this.fireballPool = new ProjectilePool(scene, 'fireball', 40, worldBounds);
    this.arrowPool = new ProjectilePool(scene, 'ranger_arrow', 110, worldBounds);
    this.daggerPool = new ProjectilePool(scene, 'blood_dagger', 90, worldBounds);
    this.bonePool = new ProjectilePool(scene, 'bone_bolt', 90, worldBounds);
    this.flaskPool = new ProjectilePool(scene, 'acid_flask', 70, worldBounds);
    this.lightningGfx = scene.add.graphics().setDepth(16);

    this.spellLevels = {
      arcane_bolt: 0,
      fireball: 0,
      orbital_blades: 0,
      chain_lightning: 0,
      frost_ring: 0,
    };
    this.spellLevels[startingSpell] = 1;

    this.passiveLevels = {
      might: 0,
      haste: 0,
      swiftness: 0,
      vitality: 0,
      regeneration: 0,
      crit_eye: 0,
      magnet: 0,
      quick_dash: 0,
    };

    for (let i = 0; i < 6; i++) {
      const blade = scene.add
        .image(0, 0, 'orbital_blade')
        .setDepth(11)
        .setVisible(false);
      this.bladeSprites.push(blade);
    }
  }

  public getClassUpgradeLevel(id: ClassUpgradeId): number {
    return this.classUpgradeLevels[id] ?? 0;
  }

  public rollChoices(count = 3): UpgradeChoice[] {
    return rollUpgradeChoices(
      this.heroClassId,
      this.spellLevels,
      this.passiveLevels,
      this.classUpgradeLevels,
      count
    );
  }

  public getHudSpells(): ActiveSpellHudItem[] {
    const list: ActiveSpellHudItem[] = [];
    for (const id of SPELL_IDS) {
      const lvl = this.spellLevels[id];
      if (lvl > 0) {
        list.push({
          id,
          iconKey: UPGRADE_REGISTRY[id].iconKey,
          level: lvl,
        });
      }
    }
    return list;
  }

  public applyUpgrade(id: UpgradeId, player: Player): void {
    if (id === 'fallback_boon') {
      player.heal(40);
      player.gold += 25;
      return;
    }

    if ((SPELL_IDS as string[]).includes(id)) {
      const spellId = id as SpellId;
      const maxLvl = UPGRADE_REGISTRY[spellId].maxLevel;
      this.spellLevels[spellId] = Math.min(maxLvl, this.spellLevels[spellId] + 1);
      if (spellId === 'fireball' && this.spellLevels.fireball === 1) {
        this.fireballCooldownMs = 350;
      } else if (spellId === 'chain_lightning' && this.spellLevels.chain_lightning === 1) {
        this.lightningCooldownMs = 400;
      } else if (spellId === 'frost_ring' && this.spellLevels.frost_ring === 1) {
        this.frostCooldownMs = 350;
      }
      return;
    }

    if ((CLASS_UPGRADE_IDS as string[]).includes(id)) {
      const clsId = id as ClassUpgradeId;
      const maxLvl = UPGRADE_REGISTRY[clsId].maxLevel;
      this.classUpgradeLevels[clsId] = Math.min(maxLvl, (this.classUpgradeLevels[clsId] ?? 0) + 1);
      this.recomputePlayerStats(player, null);
      return;
    }

    if ((PASSIVE_IDS as string[]).includes(id)) {
      const passiveId = id as PassiveId;
      const maxLvl = UPGRADE_REGISTRY[passiveId].maxLevel;
      const prev = this.passiveLevels[passiveId];
      this.passiveLevels[passiveId] = Math.min(maxLvl, prev + 1);
      if (this.passiveLevels[passiveId] === prev) return;
      this.recomputePlayerStats(player, passiveId);
    }
  }

  public getPrimaryCooldownMs(player: Player): number {
    const atk = player.weaponStyle.primaryAttack;
    if (atk === 'sword_slash') {
      return Math.max(150, Math.round(370 * player.cooldownMultiplier));
    }
    if (atk === 'arrow_shot') {
      const rawCd = 255 * player.cooldownMultiplier * player.frenzyAttackSpeedMult;
      return Math.max(85, Math.round(rawCd));
    }
    if (atk === 'blood_claws') {
      return Math.max(120, Math.round(235 * player.cooldownMultiplier));
    }
    if (atk === 'blood_daggers') {
      return Math.max(130, Math.round(270 * player.cooldownMultiplier));
    }
    if (atk === 'bone_bolt') {
      return Math.max(140, Math.round(305 * player.cooldownMultiplier));
    }
    if (atk === 'acid_flask') {
      return Math.max(190, Math.round(430 * player.cooldownMultiplier));
    }
    return this.getArcaneBoltProfile(player).cooldownMs;
  }

  /**
   * Converts Ranger attack-speed overcap (below the 85ms floor) into bonus crit multiplier.
   */
  public getRangerOvercapCritBonus(player: Player): number {
    if (player.weaponStyle.primaryAttack !== 'arrow_shot') return 0;
    const rawCd = 255 * player.cooldownMultiplier * player.frenzyAttackSpeedMult;
    if (rawCd >= 85) return 0;
    return (85 / Math.max(1, rawCd) - 1) * 0.5;
  }

  public getNecroMaxMinions(player: Player): number {
    const base = player.masteryBonuses.passiveUpgraded ? 7 : 5;
    const styleBonus = player.weaponStyle.bonuses?.extraMinions ?? 0;
    const cardBonus = this.getClassUpgradeLevel('cls_necro_horde') * 2;
    return Math.min(16, base + styleBonus + cardBonus);
  }

  public getNecroSummonChance(player: Player): number {
    const base = player.masteryBonuses.passiveUpgraded ? 0.34 : 0.24;
    return Math.min(0.75, base + this.getClassUpgradeLevel('cls_necro_horde') * 0.08);
  }

  public getNecroMinionDamageMult(): number {
    return 1 + this.getClassUpgradeLevel('cls_necro_power') * 0.22;
  }

  public fireBoneBolt(x: number, y: number, angle: number, player: Player): void {
    const powerLvl = this.getClassUpgradeLevel('cls_necro_power');
    const dmg = Math.round(
      player.baseDamage * 1.15 * (1 + powerLvl * 0.22) * player.damageMultiplier
    );
    soundFX.play('bone', { pitchSemitones: Phaser.Math.Between(-2, 2), volume: 0.95 });
    this.bonePool.spawn(
      x + Math.cos(angle) * 14,
      y + Math.sin(angle) * 14,
      angle,
      510,
      960,
      dmg,
      1,
      false
    );
  }

  public throwAcidFlask(
    x: number,
    y: number,
    angle: number,
    player: Player,
    targetDistPx = 220,
    speed = 400
  ): void {
    const acidLvl = this.getClassUpgradeLevel('cls_alch_acid');
    const splashDmg = Math.round(
      player.baseDamage * 0.95 * (1 + acidLvl * 0.3) * player.damageMultiplier
    );
    const lifeMs = Math.round((Phaser.Math.Clamp(targetDistPx, 75, 340) / speed) * 1000);
    this.flaskPool.spawn(
      x + Math.cos(angle) * 14,
      y + Math.sin(angle) * 14,
      angle,
      speed,
      lifeMs,
      splashDmg,
      0,
      false
    );
  }

  public shatterAcidFlaskAt(
    x: number,
    y: number,
    splashDamage: number,
    hazardZones: HazardZoneSystem,
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const acidLvl = this.getClassUpgradeLevel('cls_alch_acid');
    const durLvl = this.getClassUpgradeLevel('cls_alch_duration');
    const upgraded = player.masteryBonuses.passiveUpgraded;

    const radius = 58 + acidLvl * 10;
    const durationMs = (upgraded ? 4800 : 4000) + durLvl * 800;
    const tickDmg = Math.max(
      2,
      Math.round(player.baseDamage * 0.45 * (1 + acidLvl * 0.2) * player.damageMultiplier)
    );
    const vulnMult = Math.min(1.45, (upgraded ? 1.25 : 1.15) + durLvl * 0.06);
    const slowFactor = player.weaponStyle.bonuses?.acidSlowBonus ? 0.66 : 0.74;

    soundFX.play('flask', { pitchSemitones: Phaser.Math.Between(-2, 3), volume: 0.85 });
    fx.onExplosionSparks(x, y, 0xa2ff54, 10);

    hazardZones.spawnAcidPool(x, y, radius, durationMs, tickDmg, vulnMult, slowFactor);

    // Instant splash hit on enemies near shatter point (damage BEFORE applyAcid to avoid double-buff)
    const splashRadius = Math.round(radius * 0.75);
    const splashTargets = enemyPool.getEnemiesInRadius(x, y, splashRadius).slice();
    for (const enemy of splashTargets) {
      if (!enemy.active) continue;
      const a = Math.atan2(enemy.y - y, enemy.x - x);
      fx.onDamageEnemy(enemy, splashDamage, a, 105, true, false, false);
      if (enemy.active) {
        enemyPool.applyAcid(enemy, vulnMult, slowFactor, 720);
      }
    }
  }

  public getVampireLowHpDamageMult(player: Player): number {
    if (player.heroClass.id !== 'vampire') return 1;
    const missingRatio = Phaser.Math.Clamp(1 - player.hp / Math.max(1, player.maxHp), 0, 1);
    const effectiveMissing =
      player.vampireInertiaMissingRatio > 0
        ? Math.max(missingRatio, player.vampireInertiaMissingRatio)
        : missingRatio;
    const furyLvl = this.getClassUpgradeLevel('cls_vampire_fury');
    const maxBonus = (player.masteryBonuses.passiveUpgraded ? 0.65 : 0.45) + furyLvl * 0.2;
    return 1 + Math.pow(Phaser.Math.Clamp(effectiveMissing, 0, 1), 0.72) * maxBonus;
  }

  public fireRangerArrows(
    x: number,
    y: number,
    angle: number,
    player: Player,
    count = 1,
    spreadRad = 0.11,
    guaranteedCrit = false
  ): void {
    const pierceLvl = this.getClassUpgradeLevel('cls_ranger_pierce');
    const pierce = 1 + pierceLvl + (guaranteedCrit ? 2 : 0);
    const barrageScale = guaranteedCrit ? 0.8 : 1;
    const dmg = Math.round(
      player.baseDamage * (1 + pierceLvl * 0.2) * barrageScale * player.damageMultiplier
    );
    const speed = guaranteedCrit ? 790 : 730;
    const startOffset = -((count - 1) * spreadRad) / 2;

    for (let i = 0; i < count; i++) {
      const a = angle + startOffset + i * spreadRad;
      this.arrowPool.spawn(
        x + Math.cos(a) * 14,
        y + Math.sin(a) * 14,
        a,
        speed,
        900,
        dmg,
        pierce,
        guaranteedCrit
      );
    }
  }

  public performBloodClaws(
    player: Player,
    aimAngle: number,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const fangsLvl = this.getClassUpgradeLevel('cls_vampire_fangs');
    const radius = 84 + fangsLvl * 10;
    const halfConeRad = Phaser.Math.DegToRad(56);
    const dmg = Math.round(
      player.baseDamage * 1.18 * (1 + fangsLvl * 0.18) * player.damageMultiplier
    );

    soundFX.play('claw', { pitchSemitones: Phaser.Math.Between(-2, 3) });
    fx.onCameraTrauma(0.08);

    // Crisp crimson dual claw X-slash visual
    const gfx = this.scene.add.graphics().setDepth(14);
    const visualScale = radius / 84;
    gfx.setPosition(
      px + Math.cos(aimAngle) * (34 * visualScale),
      py + Math.sin(aimAngle) * (34 * visualScale)
    );
    gfx.setRotation(aimAngle);
    gfx.setScale(visualScale);

    gfx.lineStyle(5, 0xc91e3a, 0.7);
    gfx.lineBetween(-14, -22, 18, 22);
    gfx.lineBetween(-14, 22, 18, -22);

    gfx.lineStyle(2, 0xffccd5, 0.95);
    gfx.lineBetween(-10, -18, 16, 18);
    gfx.lineBetween(-10, 18, 16, -18);

    this.scene.tweens.add({
      targets: gfx,
      alpha: 0,
      scale: visualScale * 1.25,
      duration: 140,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (gfx.scene) gfx.destroy();
      },
    });

    const nearby = enemyPool.getEnemiesInRadius(px, py, radius + 16).slice();
    for (const enemy of nearby) {
      if (!enemy.active) continue;
      const toEnemy = Math.atan2(enemy.y - py, enemy.x - px);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(toEnemy - aimAngle));
      if (diff <= halfConeRad + 0.16) {
        fx.onExplosionSparks(enemy.x, enemy.y, 0xe63946, 5);
        fx.onDamageEnemy(enemy, dmg, toEnemy, 185, true);
      }
    }
  }

  public fireBloodDaggers(x: number, y: number, angle: number, player: Player): void {
    const fangsLvl = this.getClassUpgradeLevel('cls_vampire_fangs');
    const count = fangsLvl >= 3 ? 3 : 2;
    const spreadRad = 0.24;
    const dmg = Math.round(
      player.baseDamage * 0.62 * (1 + fangsLvl * 0.18) * player.damageMultiplier
    );
    const startOffset = -((count - 1) * spreadRad) / 2;

    soundFX.play('claw', { pitchSemitones: Phaser.Math.Between(2, 5), volume: 0.85 });

    for (let i = 0; i < count; i++) {
      const a = angle + startOffset + i * spreadRad;
      this.daggerPool.spawn(
        x + Math.cos(a) * 14,
        y + Math.sin(a) * 14,
        a,
        580,
        740,
        dmg,
        1,
        false
      );
    }
  }

  public getArcaneBoltProfile(player: Player): ArcaneBoltProfile {
    const lvl = this.spellLevels.arcane_bolt;
    if (lvl === 0) {
      return {
        count: 1,
        spreadRad: 0.14,
        pierce: 0,
        damage: Math.round(player.baseDamage * 0.85 * player.damageMultiplier),
        cooldownMs: Math.max(95, Math.round(255 * 1.12 * player.cooldownMultiplier)),
        speed: 540,
      };
    }

    const count = lvl >= 5 ? 3 : lvl >= 3 ? 2 : 1;
    const pierce = lvl >= 4 ? 2 : lvl >= 2 ? 1 : 0;
    const dmgScale = lvl >= 5 ? 1.48 : lvl >= 2 ? 1.25 : 1.0;
    const cdScale = lvl >= 4 ? 0.8 : 1.0;
    const speed = lvl >= 5 ? 600 : 540;

    return {
      count,
      spreadRad: count === 2 ? 0.14 : 0.17,
      pierce,
      damage: Math.round(player.baseDamage * dmgScale * player.damageMultiplier),
      cooldownMs: Math.max(95, Math.round(255 * cdScale * player.cooldownMultiplier)),
      speed,
    };
  }

  /**
   * Mage passive: Arcane Resonance mini-blast when an empowered bolt connects.
   */
  public triggerMageResonanceBlast(
    x: number,
    y: number,
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const resLvl = this.getClassUpgradeLevel('cls_mage_resonance');
    const upgraded = player.masteryBonuses.passiveUpgraded;
    const radius = (upgraded ? 70 : 58) + resLvl * 16;
    const dmg = Math.round(
      player.baseDamage * (upgraded ? 1.55 : 1.25) * (1 + resLvl * 0.25) * player.damageMultiplier
    );

    fx.onCameraTrauma(0.16);
    fx.onExplosionSparks(x, y, 0xffe066, 10);

    const ring = this.scene.add
      .circle(x, y, radius, 0x7cf0ff, 0.22)
      .setStrokeStyle(2, 0xffe066, 0.95)
      .setScale(0.2)
      .setDepth(13);

    this.scene.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 210,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });

    const targets = enemyPool.getEnemiesInRadius(x, y, radius).slice();
    for (const enemy of targets) {
      if (!enemy.active) continue;
      const a = Math.atan2(enemy.y - y, enemy.x - x);
      fx.onDamageEnemy(enemy, dmg, a, 160, false, false, false);
    }
  }

  /**
   * Knight passive: Cursed Armor erupts a ring of blood-iron thorns on taking damage.
   * Returns the number of enemies slain by the burst.
   */
  public triggerKnightThornsBurst(
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): number {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const thornsLvl = this.getClassUpgradeLevel('cls_knight_thorns');
    const upgraded = player.masteryBonuses.passiveUpgraded;
    const radius = 112 + thornsLvl * 16;
    const dmg = Math.round(
      player.baseDamage * (upgraded ? 2.4 : 1.8) * (1 + thornsLvl * 0.5) * player.damageMultiplier
    );

    soundFX.play('thorns');
    fx.onCameraTrauma(0.24);
    fx.onExplosionSparks(px, py, 0xff4d6d, 16);

    const ring = this.scene.add
      .circle(px, py, radius, 0xe63946, 0.2)
      .setStrokeStyle(3, 0xff5c7a, 0.95)
      .setScale(0.2)
      .setDepth(13);

    this.scene.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });

    let killed = 0;
    const targets = enemyPool.getEnemiesInRadius(px, py, radius).slice();
    for (const enemy of targets) {
      if (!enemy.active) continue;
      const wasAlive = enemy.active && enemy.behaviorPhase !== 'dying';
      const a = Math.atan2(enemy.y - py, enemy.x - px);
      fx.onDamageEnemy(enemy, dmg, a, 320, true, false, false);
      if (wasAlive && (!enemy.active || enemy.behaviorPhase === 'dying')) {
        killed++;
      }
    }
    return killed;
  }

  public performSwordSlash(
    player: Player,
    aimAngle: number,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const cleaveLvl = this.getClassUpgradeLevel('cls_knight_cleave');
    const isFrostStyle = Boolean(player.weaponStyle.bonuses?.frostSlash);
    const wideSlash = Boolean(player.weaponStyle.bonuses?.wideSlash);
    const radius = 96 + cleaveLvl * 16 + (wideSlash ? 14 : 0);
    const halfConeRad = Phaser.Math.DegToRad(wideSlash ? 76 : 64);
    const dmg = Math.round(
      player.baseDamage *
        1.5 *
        (wideSlash ? 1.12 : 1) *
        (1 + cleaveLvl * 0.25) *
        player.damageMultiplier
    );

    soundFX.play('blade', { pitchSemitones: Phaser.Math.Between(-5, -1), volume: 1.25 });
    fx.onCameraTrauma(0.11);

    const slashGfx = this.scene.add.graphics().setDepth(14);
    slashGfx.setPosition(px, py);
    slashGfx.lineStyle(12, isFrostStyle ? 0x4cc9f0 : 0xff4d6d, 0.45);
    slashGfx.beginPath();
    slashGfx.arc(0, 0, radius - 14, aimAngle - halfConeRad, aimAngle + halfConeRad, false);
    slashGfx.strokePath();

    slashGfx.lineStyle(5, isFrostStyle ? 0xe0fbff : 0xf2f6ff, 0.95);
    slashGfx.beginPath();
    slashGfx.arc(0, 0, radius - 6, aimAngle - halfConeRad, aimAngle + halfConeRad, false);
    slashGfx.strokePath();

    this.scene.tweens.add({
      targets: slashGfx,
      alpha: 0,
      scale: 1.14,
      duration: 165,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (slashGfx.scene) slashGfx.destroy();
      },
    });

    const nearby = enemyPool.getEnemiesInRadius(px, py, radius + 16).slice();
    for (const enemy of nearby) {
      if (!enemy.active) continue;
      const toEnemy = Math.atan2(enemy.y - py, enemy.x - px);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(toEnemy - aimAngle));
      if (diff <= halfConeRad + 0.16) {
        const wasAlreadySlowed = enemy.slowMs > 0;
        if (isFrostStyle) {
          enemyPool.applySlow(enemy, 0.7, 1600);
        }
        const finalDmg = isFrostStyle && wasAlreadySlowed ? Math.round(dmg * 1.15) : dmg;
        fx.onExplosionSparks(enemy.x, enemy.y, isFrostStyle ? 0x7ae7ff : 0xff5c7a, 5);
        fx.onDamageEnemy(enemy, finalDmg, toEnemy, 195, true);
      }
    }
  }

  public explodeFireball(
    fb: PooledProjectile,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks,
    hazardZones?: HazardZoneSystem,
    player?: Player
  ): void {
    const lvl = Math.max(1, this.spellLevels.fireball);
    const radius = 74 + (lvl - 1) * 11;
    const knockback = lvl >= 3 ? 260 : 190;
    const x = fb.x;
    const y = fb.y;

    soundFX.play('fireball', { volume: 0.9 });
    fx.onCameraTrauma(0.28);
    fx.onExplosionSparks(x, y, 0xff7b29, 14);

    const ring = this.scene.add
      .circle(x, y, radius, 0xff6b1a, 0.34)
      .setStrokeStyle(3, 0xffd43b, 0.95)
      .setScale(0.2)
      .setDepth(13);

    this.scene.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });

    const hitList = enemyPool.getEnemiesInRadius(x, y, radius).slice();
    for (const enemy of hitList) {
      if (!enemy.active) continue;
      const angle = Math.atan2(enemy.y - y, enemy.x - x);
      fx.onDamageEnemy(enemy, fb.damage, angle, knockback, true, false, false);
    }

    if (hazardZones) {
      const baseDmg = player ? player.baseDamage : this.cachedBaseDamage;
      const dmgMult = player ? player.damageMultiplier : this.cachedDamageMult;
      const igniteDmg = Math.max(1, Math.round(baseDmg * 1.15 * dmgMult));
      hazardZones.ignitePoolsAt(x, y, radius, igniteDmg, enemyPool, fx);
    }

    this.fireballPool.release(fb);
  }

  public update(
    delta: number,
    player: Player,
    aimAngle: number,
    enemyPool: EnemyPool,
    hazardZones: HazardZoneSystem,
    fx: WeaponFxCallbacks
  ): void {
    this.elapsedMs += delta;
    this.cachedBaseDamage = player.baseDamage;
    this.cachedDamageMult = player.damageMultiplier;
    const px = player.sprite.x;
    const py = player.sprite.y;

    if (this.lightningFadeMs > 0) {
      this.lightningFadeMs = Math.max(0, this.lightningFadeMs - delta);
      this.lightningGfx.setAlpha(this.lightningFadeMs / 170);
      if (this.lightningFadeMs === 0) {
        this.lightningGfx.clear();
      }
    }

    if (this.spellLevels.fireball > 0) {
      this.fireballCooldownMs -= delta;
      if (this.fireballCooldownMs <= 0) {
        this.castFireball(player, aimAngle, enemyPool);
      }
    }
    this.fireballPool.update(delta, (x, y) => {
      fx.onExplosionSparks(x, y, 0xff7b29, 8);
    });
    this.arrowPool.update(delta, (x, y) => {
      fx.onExplosionSparks(x, y, 0xa6ff96, 5);
    });
    this.daggerPool.update(delta, (x, y) => {
      fx.onExplosionSparks(x, y, 0xff2a4b, 5);
    });
    this.bonePool.update(delta, (x, y) => {
      fx.onExplosionSparks(x, y, 0xc77dff, 5);
    });
    // Spin airborne acid flasks for lively throw feel
    const spinStep = (delta / 1000) * 10;
    const flasks = this.flaskPool.group.getChildren() as PooledProjectile[];
    for (let i = 0; i < flasks.length; i++) {
      if (flasks[i].active) {
        flasks[i].rotation += spinStep;
      }
    }

    this.flaskPool.update(
      delta,
      (x, y) => {
        const acidLvl = this.getClassUpgradeLevel('cls_alch_acid');
        const splashDmg = Math.round(
          player.baseDamage * 0.95 * (1 + acidLvl * 0.3) * player.damageMultiplier
        );
        this.shatterAcidFlaskAt(x, y, splashDmg, hazardZones, player, enemyPool, fx);
      },
      (x, y, proj) => {
        this.shatterAcidFlaskAt(x, y, proj.damage || player.baseDamage, hazardZones, player, enemyPool, fx);
      }
    );

    if (this.spellLevels.orbital_blades > 0) {
      this.updateOrbitalBlades(delta, player, enemyPool, fx);
    } else {
      for (const b of this.bladeSprites) {
        if (b.visible) b.setVisible(false);
      }
    }

    if (this.spellLevels.chain_lightning > 0) {
      this.lightningCooldownMs -= delta;
      if (this.lightningCooldownMs <= 0) {
        this.castChainLightning(player, enemyPool, fx);
      }
    }

    if (this.spellLevels.frost_ring > 0) {
      this.frostCooldownMs -= delta;
      if (this.frostCooldownMs <= 0) {
        this.castFrostRing(player, px, py, enemyPool, fx);
      }
    }
  }

  public destroy(): void {
    this.enemyIterScratch.length = 0;
    this.fireballPool.destroy();
    this.arrowPool.destroy();
    this.daggerPool.destroy();
    this.bonePool.destroy();
    this.flaskPool.destroy();
    if (this.lightningGfx.scene) {
      this.lightningGfx.destroy();
    }
    for (const blade of this.bladeSprites) {
      if (blade.scene) blade.destroy();
    }
    this.bladeSprites.length = 0;
  }

  public syncPlayerStats(player: Player): void {
    this.recomputePlayerStats(player, null);
  }

  private recomputePlayerStats(player: Player, justUpgraded: PassiveId | null): void {
    player.damageMultiplier = 1 + this.passiveLevels.might * 0.18;
    player.cooldownMultiplier =
      player.baseCooldownMult / (1 + this.passiveLevels.haste * 0.13);
    const stagSpeedMult = player.hasStagRelic ? 1.1 : 1;
    player.moveSpeed = Math.round(
      player.baseMoveSpeed * (1 + this.passiveLevels.swiftness * 0.14) * stagSpeedMult
    );
    player.critChance =
      player.baseCritChance +
      this.passiveLevels.crit_eye * 0.08 +
      (player.hasStagRelic ? 0.12 : 0);
    player.critMultiplier =
      1.75 + this.passiveLevels.crit_eye * 0.2 + (player.hasStagRelic ? 0.3 : 0);
    player.magnetRadius = Math.round(
      player.baseMagnetRadius * (1 + this.passiveLevels.magnet * 0.55)
    );
    player.dashCooldownMs = Math.max(
      520,
      Math.round(player.baseDashCooldownMs * Math.pow(0.86, this.passiveLevels.quick_dash))
    );
    player.postDashDamageBonus =
      this.passiveLevels.quick_dash > 0 ? 0.12 * this.passiveLevels.quick_dash : 0;

    const thornsLvl = this.getClassUpgradeLevel('cls_knight_thorns');
    player.damageReduction = Math.min(0.55, player.baseDamageReduction + thornsLvl * 0.08);

    const regenLvl = this.passiveLevels.regeneration;
    player.hpRegenPerSec = player.baseHpRegenPerSec + regenLvl * 1.2;
    player.healingReceivedMult = 1 + regenLvl * 0.15;

    if (justUpgraded === 'vitality') {
      player.maxHp += 25;
      player.heal(35);
    }
  }

  private castFireball(player: Player, fallbackAngle: number, enemyPool: EnemyPool): void {
    this.cachedBaseDamage = player.baseDamage;
    this.cachedDamageMult = player.damageMultiplier;

    const lvl = this.spellLevels.fireball;
    const baseCd = lvl >= 3 ? 1950 : 2350;
    this.fireballCooldownMs = Math.max(650, Math.round(baseCd * player.cooldownMultiplier));

    const px = player.sprite.x;
    const py = player.sprite.y;
    const nearest = enemyPool.findNearestEnemy(px, py, 480);
    const angle = nearest ? Math.atan2(nearest.y - py, nearest.x - px) : fallbackAngle;

    const dmgScale = [0, 2.2, 2.6, 2.85, 3.3, 3.0][lvl] ?? 2.2;
    const dmg = Math.round(player.baseDamage * dmgScale * player.damageMultiplier);
    const count = lvl >= 5 ? 2 : 1;

    soundFX.play('bolt', { pitchSemitones: -7, volume: 0.9 });

    for (let i = 0; i < count; i++) {
      const offset = count === 2 ? (i === 0 ? -0.16 : 0.16) : 0;
      const a = angle + offset;
      this.fireballPool.spawn(
        px + Math.cos(a) * 16,
        py + Math.sin(a) * 16,
        a,
        335,
        1350,
        dmg,
        0
      );
    }
  }

  private updateOrbitalBlades(
    delta: number,
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const lvl = this.spellLevels.orbital_blades;
    const bladeCount = Math.min(6, lvl + 1);
    const orbitRadius = lvl >= 4 ? 76 : 62;
    const angularSpeed = (lvl >= 2 ? 3.5 : 2.7) * (1 / Math.max(0.55, player.cooldownMultiplier));
    const dmgScale = lvl >= 5 ? 1.25 : lvl >= 3 ? 1.0 : 0.78;
    const bladeDamage = Math.round(player.baseDamage * dmgScale * player.damageMultiplier);

    this.orbitAngle += angularSpeed * (delta / 1000);
    const px = player.sprite.x;
    const py = player.sprite.y;
    const activeEnemies = enemyPool.getActiveEnemies();
    this.enemyIterScratch.length = 0;
    for (let i = 0; i < activeEnemies.length; i++) {
      this.enemyIterScratch.push(activeEnemies[i]);
    }
    const hitDistSq = 26 * 26;

    for (let i = 0; i < this.bladeSprites.length; i++) {
      const blade = this.bladeSprites[i];
      if (i >= bladeCount) {
        if (blade.visible) blade.setVisible(false);
        continue;
      }

      const angle = this.orbitAngle + (i * Math.PI * 2) / bladeCount;
      const bx = px + Math.cos(angle) * orbitRadius;
      const by = py + Math.sin(angle) * orbitRadius;

      blade.setVisible(true);
      blade.setPosition(bx, by);
      blade.setRotation(angle + Math.PI * 0.75);

      for (let eIdx = this.enemyIterScratch.length - 1; eIdx >= 0; eIdx--) {
        const enemy = this.enemyIterScratch[eIdx];
        if (!enemy || !enemy.active) continue;
        const dx = enemy.x - bx;
        const dy = enemy.y - by;
        const extraR = enemy.def.isBoss ? 18 : 0;
        const thresh = (26 + extraR) * (26 + extraR);
        if (dx * dx + dy * dy <= Math.max(hitDistSq, thresh)) {
          const lastHit = this.bladeHitCooldowns.get(enemy) ?? -9999;
          if (this.elapsedMs - lastHit >= 240) {
            this.bladeHitCooldowns.set(enemy, this.elapsedMs);
            const hitAngle = Math.atan2(enemy.y - py, enemy.x - px);
            soundFX.play('blade', { pitchSemitones: Phaser.Math.Between(-2, 3) });
            fx.onDamageEnemy(enemy, bladeDamage, hitAngle, 125, true);
          }
        }
      }
    }
    this.enemyIterScratch.length = 0;
  }

  private castChainLightning(
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const lvl = this.spellLevels.chain_lightning;
    const px = player.sprite.x;
    const py = player.sprite.y;
    const first = enemyPool.findNearestEnemy(px, py, 370);
    if (!first) {
      this.lightningCooldownMs = 260;
      return;
    }

    const baseCd = lvl >= 5 ? 1650 : lvl >= 3 ? 2050 : 2550;
    this.lightningCooldownMs = Math.max(550, Math.round(baseCd * player.cooldownMultiplier));

    const maxTargets = [0, 3, 4, 5, 7, 9][lvl] ?? 3;
    const dmgScale = [0, 1.35, 1.7, 1.8, 2.35, 2.55][lvl] ?? 1.4;
    const damage = Math.round(player.baseDamage * dmgScale * player.damageMultiplier);

    const chain: PooledEnemy[] = [first];
    const visited = new Set<PooledEnemy>([first]);
    const activeEnemies = enemyPool.getActiveEnemies();

    let current = first;
    while (chain.length < maxTargets) {
      let next: PooledEnemy | null = null;
      let bestDistSq = 195 * 195;

      for (let i = 0; i < activeEnemies.length; i++) {
        const cand = activeEnemies[i];
        if (!cand.active || visited.has(cand)) continue;
        const dx = cand.x - current.x;
        const dy = cand.y - current.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          next = cand;
        }
      }

      if (!next) break;
      visited.add(next);
      chain.push(next);
      current = next;
    }

    this.lightningGfx.clear();
    this.lightningGfx.setAlpha(1);
    this.lightningFadeMs = 170;

    let prevX = px;
    let prevY = py - 4;
    for (const target of chain) {
      this.drawJaggedBolt(prevX, prevY, target.x, target.y);
      prevX = target.x;
      prevY = target.y;
    }

    soundFX.play('lightning');
    fx.onCameraTrauma(0.18);

    for (const target of chain) {
      if (!target.active) continue;
      const angle = Math.atan2(target.y - py, target.x - px);
      fx.onExplosionSparks(target.x, target.y, 0xffe066, 5);
      fx.onDamageEnemy(target, damage, angle, 90, true);
    }
  }

  private drawJaggedBolt(x1: number, y1: number, x2: number, y2: number): void {
    const segments = 4;
    const points: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      points.push({
        x: Phaser.Math.Linear(x1, x2, t) + Phaser.Math.FloatBetween(-10, 10),
        y: Phaser.Math.Linear(y1, y2, t) + Phaser.Math.FloatBetween(-10, 10),
      });
    }
    points.push({ x: x2, y: y2 });

    this.lightningGfx.lineStyle(5, 0xffd43b, 0.55);
    this.lightningGfx.beginPath();
    this.lightningGfx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      this.lightningGfx.lineTo(points[i].x, points[i].y);
    }
    this.lightningGfx.strokePath();

    this.lightningGfx.lineStyle(2, 0xffffff, 1);
    this.lightningGfx.beginPath();
    this.lightningGfx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      this.lightningGfx.lineTo(points[i].x, points[i].y);
    }
    this.lightningGfx.strokePath();
  }

  private castFrostRing(
    player: Player,
    px: number,
    py: number,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const lvl = this.spellLevels.frost_ring;
    const baseCd = lvl >= 3 ? 2900 : 3400;
    this.frostCooldownMs = Math.max(1500, Math.round(baseCd * player.cooldownMultiplier));

    const radius = [0, 118, 138, 148, 174, 200][lvl] ?? 120;
    const dmgScale = [0, 1.45, 1.8, 2.05, 2.45, 2.7][lvl] ?? 1.45;
    const damage = Math.round(player.baseDamage * dmgScale * player.damageMultiplier);
    const slowFactor = lvl >= 5 ? 0.4 : 0.55;
    const slowDurationMs = lvl >= 3 ? 2200 : 1800;

    soundFX.play('frost');
    fx.onCameraTrauma(0.14);

    const ring = this.scene.add
      .circle(px, py, radius, 0x4cc9f0, 0.16)
      .setStrokeStyle(3, 0xa8f4ff, 0.95)
      .setScale(0.15)
      .setDepth(12);

    this.scene.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 320,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });

    const targets = enemyPool.getEnemiesInRadius(px, py, radius).slice();
    for (const enemy of targets) {
      if (!enemy.active) continue;
      enemyPool.applySlow(enemy, slowFactor, slowDurationMs);
      const angle = Math.atan2(enemy.y - py, enemy.x - px);
      fx.onExplosionSparks(enemy.x, enemy.y, 0x7ae7ff, 4);
      fx.onDamageEnemy(enemy, damage, angle, 150, true, false, false);
    }
  }
}
