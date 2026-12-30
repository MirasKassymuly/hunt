import Phaser from 'phaser';
import { soundFX } from '../assets/SoundFX';
import type { Player } from '../entities/Player';
import type { EnemyPool, PooledEnemy } from './EnemyPool';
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
 * Uses lightweight vector AI (no Arcade Physics bodies) so 16+ skeletons
 * run smoothly alongside 100+ enemies at 60 FPS.
 */
export class MinionSystem {
  private readonly scene: Phaser.Scene;
  private readonly pool: PooledMinion[] = [];
  private readonly markedScratch: PooledEnemy[] = [];
  private activeCountCache = 0;

  constructor(scene: Phaser.Scene, poolSize = 18) {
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
   * Deactivates all skeletons BEFORE dealing damage so death-triggered summons
   * never collide with the detonation loop, and applies diminishing returns per target.
   */
  public detonateAll(
    player: Player,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks,
    damageMult = 1
  ): number {
    const positions: Array<{ x: number; y: number }> = [];
    for (const m of this.pool) {
      if (!m.active) continue;
      positions.push({ x: m.sprite.x, y: m.sprite.y });
      this.deactivate(m);
    }

    const blown = positions.length;
    if (blown === 0) return 0;

    const radius = 102;
    const baseDmg = player.baseDamage * 2.6 * damageMult * player.damageMultiplier;
    const hitCounts = new Map<PooledEnemy, number>();

    for (let i = 0; i < blown; i++) {
      const { x: mx, y: my } = positions[i];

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
        onComplete: () => {
          if (ring.scene) ring.destroy();
        },
      });

      fx.onExplosionSparks(mx, my, 0xc77dff, 14);
      const targets = enemyPool.getEnemiesInRadius(mx, my, radius).slice();
      for (const enemy of targets) {
        if (!enemy.active) continue;
        const priorHits = hitCounts.get(enemy) ?? 0;
        hitCounts.set(enemy, priorHits + 1);
        const dmg = Math.max(1, Math.round(baseDmg * Math.pow(0.55, priorHits)));
        const a = Math.atan2(enemy.y - my, enemy.x - mx);
        fx.onDamageEnemy(enemy, dmg, a, 280, true, false, false);
      }
    }

    soundFX.play('corpseBlast');
    fx.onCameraTrauma(Math.min(0.6, 0.25 + blown * 0.06));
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
    const baseSpeed = Math.max(195, Math.round(player.moveSpeed * 0.96));
    const attackDamage = Math.round(
      player.baseDamage * 0.58 * minionDamageMult * player.damageMultiplier
    );
    const attackCdMs = Math.max(300, Math.round(560 * Math.sqrt(player.cooldownMultiplier)));

    // Pre-collect marked enemies within 420px of the Necromancer (zero-GC scratch buffer)
    this.markedScratch.length = 0;
    const activeEnemies = enemyPool.getActiveEnemies();
    const markRangeSq = 420 * 420;
    for (let i = 0; i < activeEnemies.length; i++) {
      const e = activeEnemies[i];
      if (!e.active || e.markedMs <= 0) continue;
      const dx = e.x - px;
      const dy = e.y - py;
      if (dx * dx + dy * dy <= markRangeSq) {
        this.markedScratch.push(e);
      }
    }

    for (const m of this.pool) {
      if (!m.active) continue;
      m.lifeMs -= delta;
      if (m.lifeMs <= 0) {
        this.deactivate(m);
        continue;
      }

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

      // Priority target: marked enemy within 420px of player (+15% sprint speed)
      let target: PooledEnemy | null = null;
      let isChasingMarked = false;
      if (this.markedScratch.length > 0) {
        let bestDistSq = Infinity;
        for (let i = 0; i < this.markedScratch.length; i++) {
          const cand = this.markedScratch[i];
          if (!cand.active) continue;
          const dx = cand.x - m.sprite.x;
          const dy = cand.y - m.sprite.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            target = cand;
          }
        }
        if (target) {
          isChasingMarked = true;
        }
      }

      // Fallback: nearest enemy near minion or player
      if (!target) {
        target =
          enemyPool.findNearestEnemy(m.sprite.x, m.sprite.y, 320) ??
          enemyPool.findNearestEnemy(px, py, 360);
      }

      const speed = isChasingMarked ? baseSpeed * 1.15 : baseSpeed;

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
          m.attackCdMs = attackCdMs;
          const hitAngle = Math.atan2(dy, dx);
          fx.onExplosionSparks(target.x, target.y, 0xc77dff, 4);
          fx.onDamageEnemy(target, attackDamage, hitAngle, 95, false);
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
          const step = Math.min(dist, baseSpeed * 0.9 * dt);
          m.sprite.x += dx * inv * step;
          m.sprite.y += dy * inv * step;
          m.sprite.setFlipX(dx < 0);
        }
      }

      m.shadow.setPosition(m.sprite.x, m.sprite.y + 12);
    }

    this.markedScratch.length = 0;
    let activeCount = 0;
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i].active) activeCount++;
    }
    this.activeCountCache = activeCount;
  }

  public destroy(): void {
    this.markedScratch.length = 0;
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
