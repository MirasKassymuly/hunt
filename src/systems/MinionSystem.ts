import Phaser from 'phaser';
import { soundFX } from '../assets/SoundFX';
import type { Player } from '../entities/Player';
import type { EnemyPool } from './EnemyPool';
import type { WeaponFxCallbacks } from './WeaponSystem';

interface PooledMinion {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image;
  active: boolean;
  lifeMs: number;
  maxLifeMs: number;
  attackCdMs: number;
  orbitAngle: number;
}

/**
 * Zero-GC Object Pool of friendly Skeleton Minions for the Necromancer.
 * Uses lightweight vector AI (no Arcade Physics bodies) so 12+ skeletons
 * run smoothly alongside 100+ enemies at 60 FPS.
 */
export class MinionSystem {
  private readonly scene: Phaser.Scene;
  private readonly pool: PooledMinion[] = [];
  private activeCountCache = 0;

  constructor(scene: Phaser.Scene, poolSize = 16) {
    this.scene = scene;
    for (let i = 0; i < poolSize; i++) {
      const shadow = scene.add.image(0, 0, 'shadow_small').setDepth(4).setVisible(false);
      const sprite = scene.add
        .sprite(0, 0, 'skeleton_minion_0')
        .setDepth(9)
        .setVisible(false);

      this.pool.push({
        sprite,
        shadow,
        active: false,
        lifeMs: 0,
        maxLifeMs: 22000,
        attackCdMs: 0,
        orbitAngle: (i * Math.PI * 2) / poolSize,
      });
    }
  }

  public get activeCount(): number {
    return this.activeCountCache;
  }

  public spawnMinion(
    x: number,
    y: number,
    maxCap: number,
    lifeMs = 22000,
    replaceOldestIfFull = false
  ): boolean {
    let slot: PooledMinion | undefined;

    if (this.activeCountCache < maxCap) {
      slot = this.pool.find((m) => !m.active);
    } else if (replaceOldestIfFull) {
      // Recycle the oldest active minion with lowest remaining life
      let oldest: PooledMinion | undefined;
      for (const m of this.pool) {
        if (!m.active) continue;
        if (!oldest || m.lifeMs < oldest.lifeMs) {
          oldest = m;
        }
      }
      slot = oldest;
    }

    if (!slot) return false;

    const wasActive = slot.active;
    slot.active = true;
    slot.lifeMs = lifeMs;
    slot.maxLifeMs = lifeMs;
    slot.attackCdMs = 180;

    slot.sprite
      .setPosition(x, y)
      .setAlpha(1)
      .setScale(0.35)
      .setVisible(true);
    slot.sprite.play('skeleton_minion_walk', true);
    slot.shadow.setPosition(x, y + 12).setVisible(true);

    this.scene.tweens.killTweensOf(slot.sprite);
    this.scene.tweens.add({
      targets: slot.sprite,
      scale: 1,
      duration: 180,
      ease: 'Back.easeOut',
    });

    if (!wasActive) {
      this.activeCountCache++;
    }
    return true;
  }

  /**
   * Detonates all active skeletons in purple necrotic AoE rings!
   * Returns how many skeletons were detonated.
   */
  public detonateAll(
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks,
    damageMult = 1
  ): number {
    let blown = 0;
    const radius = 102;
    const dmg = Math.round(
      player.baseDamage * 3.4 * damageMult * player.damageMultiplier
    );

    for (const m of this.pool) {
      if (!m.active) continue;
      const mx = m.sprite.x;
      const my = m.sprite.y;
      blown++;

      const ring = this.scene.add
        .circle(mx, my, radius, 0x9d4edd, 0.3)
        .setStrokeStyle(3, 0xdf73ff, 0.95)
        .setScale(0.18)
        .setDepth(14);

      this.scene.tweens.add({
        targets: ring,
        scale: 1,
        alpha: 0,
        duration: 260,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy(),
      });

      fx.onExplosionSparks(mx, my, 0xc77dff, 14);
      const targets = enemyPool.getEnemiesInRadius(mx, my, radius);
      for (const enemy of targets) {
        const a = Math.atan2(enemy.y - my, enemy.x - mx);
        fx.onDamageEnemy(enemy, dmg, a, 280, true);
      }

      this.deactivate(m);
    }

    if (blown > 0) {
      soundFX.play('corpseBlast');
      fx.onCameraTrauma(Math.min(0.6, 0.25 + blown * 0.06));
    }
    return blown;
  }

  public update(
    delta: number,
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks,
    minionDamageMult = 1
  ): void {
    const dt = delta / 1000;
    const px = player.sprite.x;
    const py = player.sprite.y;
    const speed = 172;
    const attackDamage = Math.round(
      player.baseDamage * 0.78 * minionDamageMult * player.damageMultiplier
    );

    let count = 0;
    for (const m of this.pool) {
      if (!m.active) continue;
      m.lifeMs -= delta;
      if (m.lifeMs <= 0) {
        this.deactivate(m);
        continue;
      }
      count++;

      if (m.attackCdMs > 0) {
        m.attackCdMs = Math.max(0, m.attackCdMs - delta);
      }

      // Blink softly in final 2 seconds
      if (m.lifeMs < 2000) {
        m.sprite.setAlpha(Math.floor(m.lifeMs / 120) % 2 === 0 ? 0.45 : 0.9);
      } else {
        m.sprite.setAlpha(1);
      }

      // Leash back if stranded far from Necromancer
      const distToPlayer = Phaser.Math.Distance.Between(m.sprite.x, m.sprite.y, px, py);
      if (distToPlayer > 520) {
        m.sprite.setPosition(
          px + Phaser.Math.FloatBetween(-48, 48),
          py + Phaser.Math.FloatBetween(-48, 48)
        );
      }

      // Target nearest enemy near minion or player
      const target =
        enemyPool.findNearestEnemy(m.sprite.x, m.sprite.y, 320) ??
        enemyPool.findNearestEnemy(px, py, 360);

      if (target) {
        const dx = target.x - m.sprite.x;
        const dy = target.y - m.sprite.y;
        const dist = Math.hypot(dx, dy);
        const attackRange = target.def.isBoss ? 48 : 30;

        if (dist > attackRange - 4) {
          const inv = 1 / Math.max(1, dist);
          m.sprite.x += dx * inv * speed * dt;
          m.sprite.y += dy * inv * speed * dt;
        }
        m.sprite.setFlipX(dx < 0);

        if (dist <= attackRange && m.attackCdMs <= 0) {
          m.attackCdMs = 520;
          const hitAngle = Math.atan2(dy, dx);
          fx.onExplosionSparks(target.x, target.y, 0xc77dff, 4);
          fx.onDamageEnemy(target, attackDamage, hitAngle, 95, true);
        }
      } else {
        // Guard formation orbiting the Necromancer
        m.orbitAngle += dt * 1.45;
        const gx = px + Math.cos(m.orbitAngle) * 58;
        const gy = py + Math.sin(m.orbitAngle) * 58;
        const dx = gx - m.sprite.x;
        const dy = gy - m.sprite.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          const inv = 1 / dist;
          const step = Math.min(dist, speed * 0.9 * dt);
          m.sprite.x += dx * inv * step;
          m.sprite.y += dy * inv * step;
          m.sprite.setFlipX(dx < 0);
        }
      }

      m.shadow.setPosition(m.sprite.x, m.sprite.y + 12);
    }

    this.activeCountCache = count;
  }

  public destroy(): void {
    for (const m of this.pool) {
      if (m.sprite.scene) m.sprite.destroy();
      if (m.shadow.scene) m.shadow.destroy();
    }
    this.pool.length = 0;
    this.activeCountCache = 0;
  }

  private deactivate(m: PooledMinion): void {
    if (m.active) {
      m.active = false;
      this.activeCountCache = Math.max(0, this.activeCountCache - 1);
    }
    m.sprite.anims.stop();
    m.sprite.setVisible(false);
    m.shadow.setVisible(false);
  }
}
