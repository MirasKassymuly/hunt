import Phaser from 'phaser';
import { soundFX } from '../assets/SoundFX';
import type { Player } from '../entities/Player';
import type { EnemyPool } from './EnemyPool';
import type { WeaponFxCallbacks, WeaponSystem } from './WeaponSystem';

export interface UltimateHudSnapshot {
  name: string;
  cooldownRatio: number; // 1 = ready
  cooldownLeftSec: number;
  isActive: boolean;
}

/**
 * Class Active Ultimate system (triggered by [E] or Right-Click).
 * Step 1 implements Mage (Arcane Nova) and Knight (Blade Whirlwind).
 * Steps 2-3 will plug in Ranger, Vampire, Necromancer, and Alchemist ultimates here.
 */
export class UltimateSystem {
  private readonly scene: Phaser.Scene;
  private cooldownRemainingMs = 0;
  private lastCooldownDurationMs = 9500;

  // Sustained ultimate state (e.g. Knight Whirlwind)
  private activeTimerMs = 0;
  private tickTimerMs = 0;
  private spinAngle = 0;
  private vortexGfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.vortexGfx = scene.add.graphics().setDepth(13);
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
    weaponSystem: WeaponSystem,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): boolean {
    if (this.cooldownRemainingMs > 0 || this.activeTimerMs > 0) return false;

    const classId = player.heroClass.id;
    const baseCd = player.heroClass.ultimateCooldownMs;
    const masteryMult = player.masteryBonuses.ultimateCooldownMult;

    if (classId === 'mage') {
      const novaLvl = weaponSystem.getClassUpgradeLevel('cls_mage_nova');
      const cd = Math.max(
        2800,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.82, novaLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.castArcaneNova(player, novaLvl, enemyPool, fx);
      return true;
    }

    if (classId === 'knight') {
      const whirlLvl = weaponSystem.getClassUpgradeLevel('cls_knight_whirlwind');
      const cd = Math.max(
        3200,
        Math.round(baseCd * player.cooldownMultiplier * masteryMult * Math.pow(0.82, whirlLvl))
      );
      this.lastCooldownDurationMs = cd;
      this.cooldownRemainingMs = cd;
      this.activeTimerMs = 1500 + whirlLvl * 350;
      this.tickTimerMs = 0;
      player.speedBuffMult = 1.25;
      soundFX.play('whirlwind', { volume: 1.15 });
      fx.onCameraTrauma(0.22);
      return true;
    }

    return false;
  }

  public update(
    delta: number,
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    if (this.cooldownRemainingMs > 0) {
      this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - delta);
    }

    if (this.activeTimerMs > 0) {
      this.activeTimerMs = Math.max(0, this.activeTimerMs - delta);
      if (player.heroClass.id === 'knight') {
        this.updateKnightWhirlwind(delta, player, enemyPool, fx);
      }

      if (this.activeTimerMs === 0) {
        player.speedBuffMult = 1;
        this.vortexGfx.clear();
      }
    }
  }

  public destroy(): void {
    if (this.vortexGfx.scene) {
      this.vortexGfx.destroy();
    }
  }

  private castArcaneNova(
    player: Player,
    novaLvl: number,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const radius = 180 + novaLvl * 22;
    const dmg = Math.round(
      player.baseDamage * 4.2 * (1 + novaLvl * 0.35) * player.damageMultiplier
    );

    soundFX.play('nova');
    fx.onCameraTrauma(0.55);
    fx.onExplosionSparks(px, py, 0x7cf0ff, 26);

    // Double expanding arcane nova wave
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
      onComplete: () => outer.destroy(),
    });
    this.scene.tweens.add({
      targets: inner,
      scale: 1.05,
      alpha: 0,
      duration: 270,
      ease: 'Quad.easeOut',
      onComplete: () => inner.destroy(),
    });

    const targets = enemyPool.getEnemiesInRadius(px, py, radius);
    for (const enemy of targets) {
      const angle = Math.atan2(enemy.y - py, enemy.x - px);
      fx.onExplosionSparks(enemy.x, enemy.y, 0x7cf0ff, 6);
      fx.onDamageEnemy(enemy, dmg, angle, 370, true);
    }
  }

  private updateKnightWhirlwind(
    delta: number,
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): void {
    const px = player.sprite.x;
    const py = player.sprite.y;
    const radius = 102;

    this.spinAngle += (delta / 1000) * 16;
    this.vortexGfx.clear();
    this.vortexGfx.setPosition(px, py);

    // Dual sweeping crimson-silver storm arcs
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

    this.tickTimerMs -= delta;
    if (this.tickTimerMs <= 0) {
      this.tickTimerMs = 155;
      soundFX.play('whirlwind', { pitchSemitones: Phaser.Math.Between(-2, 3), volume: 0.7 });
      const tickDmg = Math.round(player.baseDamage * 1.15 * player.damageMultiplier);
      const targets = enemyPool.getEnemiesInRadius(px, py, radius + 12);
      for (const enemy of targets) {
        const angle = Math.atan2(enemy.y - py, enemy.x - px);
        fx.onExplosionSparks(enemy.x, enemy.y, 0xff5c7a, 4);
        fx.onDamageEnemy(enemy, tickDmg, angle, 210, true);
      }
    }
  }
}
