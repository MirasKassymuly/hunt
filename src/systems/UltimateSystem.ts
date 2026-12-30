import Phaser from 'phaser';
import { soundFX } from '../assets/SoundFX';
import type { Player } from '../entities/Player';
import type { EnemyPool } from './EnemyPool';
import type { MinionSystem } from './MinionSystem';
import type { PooledProjectile, ProjectilePool } from './ProjectilePool';
import type { WeaponFxCallbacks, WeaponSystem } from './WeaponSystem';

export interface UltimateHudSnapshot {
  name: string;
  cooldownRatio: number; // 1 = ready
  cooldownLeftSec: number;
  isActive: boolean;
}

/**
 * Class Active Ultimate system (triggered by [E] or Right-Click).
 * Supports: Mage (Arcane Nova), Knight (Blade Whirlwind),
 * Ranger (Fan Barrage), Vampire (Blood Swarm),
 * Necromancer (Call of the Legion), Alchemist (Plague Flask Barrage).
 */
export class UltimateSystem {
  private readonly scene: Phaser.Scene;
  private cooldownRemainingMs = 0;
  private lastCooldownDurationMs = 9500;

  // Sustained ultimate state (Knight Whirlwind / Vampire Blood Swarm)
  private activeTimerMs = 0;
  private tickTimerMs = 0;
  private spinAngle = 0;
  private vortexGfx: Phaser.GameObjects.Graphics;
  private batSprites: Phaser.GameObjects.Image[] = [];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.vortexGfx = scene.add.graphics().setDepth(13);

    // Pre-allocate 6 mini bats for Vampire Blood Swarm
    for (let i = 0; i < 6; i++) {
      const bat = scene.add
        .image(0, 0, 'bat_swarm_mini')
        .setDepth(14)
        .setVisible(false);
      this.batSprites.push(bat);
    }
  }

  public resetCooldown(): void {
    this.cooldownRemainingMs = 0;
  }

  public reduceCooldown(ms: number): void {
    if (this.activeTimerMs <= 0 && this.cooldownRemainingMs > 0) {
      this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - ms);
    }
  }

  public getHudSnapshot(player: Player): UltimateHudSnapshot {
    const ratio =
      this.cooldownRemainingMs <= 0
        ? 1
        : 1 - this.cooldownRemainingMs / Math.max(1, this.lastCooldownDurationMs);
    return {
      name: player.heroClass.ultimateName,
      cooldownRatio: Phaser.Math.Clamp(ratio, 0, 1),
      cooldownLeftSec: Math.ceil(this.cooldownRemainingMs / 1000),
      isActive: this.activeTimerMs > 0,
    };
  }

  public tryActivate(
    player: Player,
    aimAngle: number,
    weaponSystem: WeaponSystem,
    enemyPool: EnemyPool,
    minionSystem: MinionSystem,
    fx: WeaponFxCallbacks
  ): boolean {
    if (this.cooldownRemainingMs > 0 || this.activeTimerMs > 0) return false;

    const classId = player.heroClass.id;
    const baseCd = player.heroClass.ultimateCooldownMs;
    const masteryMult = player.masteryBonuses.ultimateCooldownMult;

    if (classId === 'mage') {
      const novaLvl = weaponSystem.getClassUpgradeLevel('cls_mage_nova');
      const cd = Math.max(
        3600,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.85, novaLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.castArcaneNova(player, novaLvl, enemyPool, fx);
      return true;
    }

    if (classId === 'knight') {
      const whirlLvl = weaponSystem.getClassUpgradeLevel('cls_knight_whirlwind');
      const cd = Math.max(
        4200,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.88, whirlLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.activeTimerMs = 1500 + whirlLvl * 250;
      this.tickTimerMs = 0;
      player.speedBuffMult = 1.25;
      player.ultBlocksPrimary = true;
      player.ultBonusDr = 0.2;
      soundFX.play('whirlwind', { volume: 1.15 });
      fx.onCameraTrauma(0.22);
      return true;
    }

    if (classId === 'ranger') {
      const barrageLvl = weaponSystem.getClassUpgradeLevel('cls_ranger_barrage');
      const cd = Math.max(
        3400,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.86, barrageLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.castRangerBarrage(player, aimAngle, barrageLvl, weaponSystem, fx);
      return true;
    }

    if (classId === 'vampire') {
      const swarmLvl = weaponSystem.getClassUpgradeLevel('cls_vampire_swarm');
      const cd = Math.max(
        5200,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.82, swarmLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.activeTimerMs = 1600 + swarmLvl * 250;
      this.tickTimerMs = 0;
      player.ultInvulnerable = true;
      player.ultBlocksPrimary = true;
      player.speedBuffMult = 1.35;
      player.sprite.setAlpha(0.32);
      soundFX.play('swarm', { volume: 1.15 });
      fx.onCameraTrauma(0.24);
      fx.onExplosionSparks(player.sprite.x, player.sprite.y, 0xe63946, 18);
      return true;
    }

    if (classId === 'necromancer') {
      const legLvl = weaponSystem.getClassUpgradeLevel('cls_necro_legion');
      const cd = Math.max(
        3500,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.82, legLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.castNecroLegion(player, legLvl, weaponSystem, enemyPool, minionSystem, fx);
      return true;
    }

    if (classId === 'alchemist') {
      const barLvl = weaponSystem.getClassUpgradeLevel('cls_alch_barrage');
      const cd = Math.max(
        3500,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.82, barLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.castAlchemistBarrage(player, aimAngle, barLvl, weaponSystem, fx);
      return true;
    }

    return false;
  }

  public update(
    delta: number,
    player: Player,
    weaponSystem: WeaponSystem,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks,
    enemySpitPool?: ProjectilePool
  ): void {
    // Cooldown only ticks down AFTER sustained ultimates finish
    if (this.activeTimerMs > 0) {
      this.activeTimerMs = Math.max(0, this.activeTimerMs - delta);
      if (player.heroClass.id === 'knight') {
        this.updateKnightWhirlwind(delta, player, weaponSystem, enemyPool, fx, enemySpitPool);
      } else if (player.heroClass.id === 'vampire') {
        this.updateVampireSwarm(delta, player, weaponSystem, enemyPool, fx);
      }

      if (this.activeTimerMs === 0) {
        player.speedBuffMult = 1;
        player.ultInvulnerable = false;
        player.ultBlocksPrimary = false;
        player.ultBonusDr = 0;
        if (!player.isDead) {
          player.sprite.setAlpha(1);
        }
        this.vortexGfx.clear();
        for (const bat of this.batSprites) {
          bat.setVisible(false);
        }
      }
    } else if (this.cooldownRemainingMs > 0) {
      this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - delta);
    }
  }

  public destroy(): void {
    if (this.vortexGfx.scene) {
      this.vortexGfx.destroy();
    }
    for (const bat of this.batSprites) {
      if (bat.scene) bat.destroy();
    }
    this.batSprites.length = 0;
  }

  private castArcaneNova(
    player: Player,
    novaLvl: number,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const radius = 180 + novaLvl * 16;
    const dmg = Math.round(
      player.baseDamage * 4.2 * (1 + novaLvl * 0.25) * player.damageMultiplier
    );

    // Prime the Mage's next primary shot to immediately trigger Arcane Resonance
    const cadence = player.masteryBonuses.passiveUpgraded ? 4 : 5;
    player.primaryShotCount = cadence - 1;

    soundFX.play('nova');
    fx.onCameraTrauma(0.55);
    fx.onExplosionSparks(px, py, 0x7cf0ff, 26);

    const outer = this.scene.add
      .circle(px, py, radius, 0x6ce8ff, 0.24)
      .setStrokeStyle(5, 0xffffff, 0.95)
      .setScale(0.12)
      .setDepth(14);

    const inner = this.scene.add
      .circle(px, py, radius * 0.72, 0x9d4edd, 0.28)
      .setStrokeStyle(3, 0xffe066, 0.9)
      .setScale(0.1)
      .setDepth(15);

    this.scene.tweens.add({
      targets: outer,
      scale: 1,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        if (outer.scene) outer.destroy();
      },
    });
    this.scene.tweens.add({
      targets: inner,
      scale: 1.05,
      alpha: 0,
      duration: 270,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (inner.scene) inner.destroy();
      },
    });

    const targets = enemyPool.getEnemiesInRadius(px, py, radius).slice();
    for (const enemy of targets) {
      if (!enemy.active) continue;
      const angle = Math.atan2(enemy.y - py, enemy.x - px);
      fx.onExplosionSparks(enemy.x, enemy.y, 0x7cf0ff, 6);
      fx.onDamageEnemy(enemy, dmg, angle, 370, true, false, false);
    }
  }

  private castRangerBarrage(
    player: Player,
    aimAngle: number,
    barrageLvl: number,
    weaponSystem: WeaponSystem,
    fx: WeaponFxCallbacks
  ): void {
    const count = 9 + barrageLvl * 2;
    const spreadRad = Phaser.Math.DegToRad(74) / Math.max(1, count - 1);

    soundFX.play('bow', { pitchSemitones: 4, volume: 1.25 });
    soundFX.play('bow', { pitchSemitones: -2, volume: 0.9 });
    fx.onCameraTrauma(0.3);
    fx.onExplosionSparks(player.sprite.x, player.sprite.y, 0x6bf28f, 14);

    weaponSystem.fireRangerArrows(
      player.sprite.x,
      player.sprite.y,
      aimAngle,
      player,
      count,
      spreadRad,
      true
    );
  }

  private castNecroLegion(
    player: Player,
    legLvl: number,
    weaponSystem: WeaponSystem,
    enemyPool: EnemyPool,
    minionSystem: MinionSystem,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const maxCap = weaponSystem.getNecroMaxMinions(player);

    // Soft threshold: detonate skeletons when near/at cap and raise 2 fresh replacements
    if (minionSystem.activeCount >= Math.max(4, maxCap - 1)) {
      minionSystem.detonateAll(player, enemyPool, fx, 1 + legLvl * 0.3);
      for (let i = 0; i < 2; i++) {
        const a = i * Math.PI + Math.random() * 0.6;
        minionSystem.spawnMinion(px + Math.cos(a) * 44, py + Math.sin(a) * 44, maxCap, 22000, false);
      }
      return;
    }

    // Otherwise summon 3 fresh skeletons in a circle around the Necromancer
    soundFX.play('summon', { volume: 1.15 });
    fx.onCameraTrauma(0.2);
    fx.onExplosionSparks(px, py, 0xc77dff, 16);

    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + Math.random() * 0.35;
      const sx = px + Math.cos(a) * 48;
      const sy = py + Math.sin(a) * 48;
      minionSystem.spawnMinion(sx, sy, maxCap, 24000, true);
    }
  }

  private castAlchemistBarrage(
    player: Player,
    aimAngle: number,
    barLvl: number,
    weaponSystem: WeaponSystem,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const count = 5 + barLvl;

    soundFX.play('flask', { pitchSemitones: 3, volume: 1.1 });
    fx.onCameraTrauma(0.26);
    fx.onExplosionSparks(px, py, 0xa2ff54, 16);

    // Split flasks into a forward cluster (155px) + close defensive ring (85px) to avoid a dead donut
    const innerCount = Math.max(2, Math.floor(count * 0.4));
    const outerCount = count - innerCount;

    const outerSpreadTotal = Phaser.Math.DegToRad(90);
    for (let i = 0; i < outerCount; i++) {
      const frac = outerCount === 1 ? 0 : i / (outerCount - 1) - 0.5;
      const a = aimAngle + frac * outerSpreadTotal;
      weaponSystem.throwAcidFlask(px, py, a, player, 155, 380);
    }

    for (let i = 0; i < innerCount; i++) {
      const a = aimAngle + (i * Math.PI * 2) / innerCount;
      weaponSystem.throwAcidFlask(px, py, a, player, 85, 320);
    }
  }

  private updateKnightWhirlwind(
    delta: number,
    player: Player,
    weaponSystem: WeaponSystem,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks,
    enemySpitPool?: ProjectilePool
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const whirlLvl = weaponSystem.getClassUpgradeLevel('cls_knight_whirlwind');
    const radius = 108 + whirlLvl * 14;

    this.spinAngle += (delta / 1000) * 16;
    this.vortexGfx.clear();
    this.vortexGfx.setPosition(px, py);

    for (let i = 0; i < 2; i++) {
      const a = this.spinAngle + i * Math.PI;
      this.vortexGfx.lineStyle(10, 0xff4d6d, 0.42);
      this.vortexGfx.beginPath();
      this.vortexGfx.arc(0, 0, radius - 12, a, a + 1.8, false);
      this.vortexGfx.strokePath();

      this.vortexGfx.lineStyle(4, 0xf2f6ff, 0.92);
      this.vortexGfx.beginPath();
      this.vortexGfx.arc(0, 0, radius - 4, a, a + 1.6, false);
      this.vortexGfx.strokePath();
    }

    // Slice enemy projectiles entering the whirlwind
    if (enemySpitPool) {
      const deflectRadiusSq = (radius + 14) * (radius + 14);
      const spits = enemySpitPool.group.getChildren() as PooledProjectile[];
      let slicedAny = false;
      for (let i = spits.length - 1; i >= 0; i--) {
        const spit = spits[i];
        if (!spit.active) continue;
        const dx = spit.x - px;
        const dy = spit.y - py;
        if (dx * dx + dy * dy <= deflectRadiusSq) {
          const sx = spit.x;
          const sy = spit.y;
          enemySpitPool.release(spit);
          fx.onExplosionSparks(sx, sy, 0xf2f6ff, 5);
          slicedAny = true;
        }
      }
      if (slicedAny) {
        soundFX.play('blade', { pitchSemitones: Phaser.Math.Between(3, 6), volume: 0.7 });
      }
    }

    this.tickTimerMs -= delta;
    if (this.tickTimerMs <= 0) {
      this.tickTimerMs = 155;
      soundFX.play('whirlwind', { pitchSemitones: Phaser.Math.Between(-2, 3), volume: 0.7 });
      const tickDmg = Math.round(player.baseDamage * 1.25 * player.damageMultiplier);
      const targets = enemyPool.getEnemiesInRadius(px, py, radius + 12).slice();
      for (const enemy of targets) {
        if (!enemy.active) continue;
        const angle = Math.atan2(enemy.y - py, enemy.x - px);
        fx.onExplosionSparks(enemy.x, enemy.y, 0xff5c7a, 4);
        fx.onDamageEnemy(enemy, tickDmg, angle, 210, true);
      }
    }
  }

  private updateVampireSwarm(
    delta: number,
    player: Player,
    weaponSystem: WeaponSystem,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const drainRadius = 118;

    this.spinAngle += (delta / 1000) * 11;
    player.sprite.setAlpha(0.32);

    // Orbit 6 crimson mini-bats around the Vampire
    for (let i = 0; i < this.batSprites.length; i++) {
      const bat = this.batSprites[i];
      const a = this.spinAngle + (i * Math.PI * 2) / this.batSprites.length;
      const r = 34 + Math.sin(this.spinAngle * 2 + i) * 12;
      bat.setVisible(true);
      bat.setPosition(px + Math.cos(a) * r, py + Math.sin(a) * r);
      bat.setFlipX(Math.sin(a) > 0);
    }

    this.vortexGfx.clear();
    this.vortexGfx.setPosition(px, py);
    this.vortexGfx.lineStyle(2, 0xe63946, 0.55);
    this.vortexGfx.strokeCircle(0, 0, drainRadius);

    this.tickTimerMs -= delta;
    if (this.tickTimerMs <= 0) {
      this.tickTimerMs = 185;
      const tickDmg = Math.round(player.baseDamage * 0.85 * player.damageMultiplier);
      const targets = enemyPool.getEnemiesInRadius(px, py, drainRadius).slice();

      if (targets.length > 0) {
        const fangsLvl = weaponSystem.getClassUpgradeLevel('cls_vampire_fangs');
        const healAmt = 2 + Math.floor(fangsLvl * 0.7);
        const healed = player.heal(healAmt);
        if (healed > 0) {
          fx.onPlayerHeal?.(healed);
        }

        for (const enemy of targets) {
          if (!enemy.active) continue;
          const angle = Math.atan2(enemy.y - py, enemy.x - px);
          fx.onExplosionSparks(enemy.x, enemy.y, 0xe63946, 4);
          fx.onDamageEnemy(enemy, tickDmg, angle, 90, false, false, false);
        }
      }
    }
  }
}
