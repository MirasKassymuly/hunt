import Phaser from 'phaser';
import { soundFX } from '../assets/SoundFX';
import type { EnemyId } from '../config/Enemies';

export type PickupKind = 'xp' | 'xp_large' | 'gold' | 'heal_orb' | 'boss_relic';

interface PooledPickup {
  sprite: Phaser.GameObjects.Sprite;
  active: boolean;
  kind: PickupKind;
  value: number;
  relicBossId?: EnemyId;
  vx: number;
  vy: number;
  magnetized: boolean;
  ageMs: number;
  bobPhase: number;
}

export interface PickupCollectResult {
  xpGained: number;
  goldGained: number;
  healGained: number;
  collectedRelics: EnemyId[];
}

/**
 * Lightweight zero-physics Object Pool for XP gems, gold coins, heal orbs & boss relics.
 * Pickups do NOT use Arcade Physics bodies (high performance with 200+ drops);
 * they burst outward on spawn and smoothly accelerate into the player once
 * inside the magnet radius, playing rising pitch-shifted chimes on chains.
 */
export class PickupSystem {
  private readonly pool: PooledPickup[] = [];
  private readonly collectedRelics: EnemyId[] = [];
  private xpStreak = 0;
  private xpStreakResetMs = 0;

  constructor(scene: Phaser.Scene, maxPickups = 260) {
    for (let i = 0; i < maxPickups; i++) {
      const sprite = scene.add
        .sprite(0, 0, 'xp_gem_small')
        .setDepth(5)
        .setVisible(false);

      this.pool.push({
        sprite,
        active: false,
        kind: 'xp',
        value: 0,
        relicBossId: undefined,
        vx: 0,
        vy: 0,
        magnetized: false,
        ageMs: 0,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawn(
    x: number,
    y: number,
    kind: PickupKind,
    value: number,
    relicBossId?: EnemyId
  ): void {
    let item = this.pool.find((p) => !p.active);
    if (!item) {
      if (kind === 'heal_orb' || kind === 'boss_relic') {
        item = this.evictSlotForPriorityDrop();
        if (!item) return;
      } else {
        this.mergeIntoNearest(x, y, kind, value);
        return;
      }
    }

    item.active = true;
    item.kind = kind;
    item.value = value;
    item.relicBossId = kind === 'boss_relic' ? relicBossId : undefined;
    item.magnetized = false;
    item.ageMs = 0;

    // Juicy burst outward on drop
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const burst = Phaser.Math.FloatBetween(55, 125);
    item.vx = Math.cos(angle) * burst;
    item.vy = Math.sin(angle) * burst;

    item.sprite
      .setPosition(x, y)
      .setDepth(kind === 'boss_relic' ? 6 : 5)
      .setVisible(true)
      .setAlpha(1)
      .setScale(1);

    if (kind === 'gold') {
      item.sprite.play('gold_coin_spin', true);
    } else if (kind === 'xp_large') {
      item.sprite.anims.stop();
      item.sprite.setTexture('xp_gem_large');
    } else if (kind === 'heal_orb') {
      item.sprite.anims.stop();
      item.sprite.setTexture('heal_orb');
      item.sprite.setScale(1.15);
    } else if (kind === 'boss_relic') {
      item.sprite.anims.stop();
      item.sprite.setTexture('boss_relic');
      item.sprite.setScale(1.3);
    } else {
      item.sprite.anims.stop();
      item.sprite.setTexture('xp_gem_small');
    }
  }

  public magnetizeAll(): void {
    for (const item of this.pool) {
      if (item.active) {
        item.magnetized = true;
      }
    }
  }

  private evictSlotForPriorityDrop(): PooledPickup | undefined {
    let oldestXp: PooledPickup | undefined;
    let oldestXpLarge: PooledPickup | undefined;
    let oldestGold: PooledPickup | undefined;

    for (const p of this.pool) {
      if (!p.active) return p;
      if (p.kind === 'xp') {
        if (!oldestXp || p.ageMs > oldestXp.ageMs) oldestXp = p;
      } else if (p.kind === 'xp_large') {
        if (!oldestXpLarge || p.ageMs > oldestXpLarge.ageMs) oldestXpLarge = p;
      } else if (p.kind === 'gold') {
        if (!oldestGold || p.ageMs > oldestGold.ageMs) oldestGold = p;
      }
    }

    const victim = oldestXp ?? oldestXpLarge ?? oldestGold;
    if (victim) {
      victim.sprite.anims.stop();
    }
    return victim;
  }

  private mergeIntoNearest(x: number, y: number, kind: PickupKind, value: number): void {
    const isGold = kind === 'gold';
    let bestUnmagnetized: PooledPickup | null = null;
    let bestUnmagnetizedDistSq = Infinity;
    let bestAny: PooledPickup | null = null;
    let bestAnyDistSq = Infinity;

    for (const p of this.pool) {
      if (!p.active) continue;
      if (p.kind === 'heal_orb' || p.kind === 'boss_relic') continue;
      const pIsGold = p.kind === 'gold';
      if (pIsGold !== isGold) continue;

      const dx = p.sprite.x - x;
      const dy = p.sprite.y - y;
      const distSq = dx * dx + dy * dy;

      if (!p.magnetized && distSq < bestUnmagnetizedDistSq) {
        bestUnmagnetizedDistSq = distSq;
        bestUnmagnetized = p;
      }
      if (distSq < bestAnyDistSq) {
        bestAnyDistSq = distSq;
        bestAny = p;
      }
    }

    const target = bestUnmagnetized ?? bestAny;
    if (!target) return;

    target.value += value;
    if (!isGold && target.value >= 14 && target.kind !== 'xp_large') {
      target.kind = 'xp_large';
      target.sprite.anims.stop();
      target.sprite.setTexture('xp_gem_large');
    }
  }

  public update(
    delta: number,
    playerX: number,
    playerY: number,
    magnetRadius: number
  ): PickupCollectResult {
    const dt = delta / 1000;
    let xpGained = 0;
    let goldGained = 0;
    let healGained = 0;
    this.collectedRelics.length = 0;

    if (this.xpStreakResetMs > 0) {
      this.xpStreakResetMs = Math.max(0, this.xpStreakResetMs - delta);
      if (this.xpStreakResetMs === 0) {
        this.xpStreak = 0;
      }
    }

    const magnetSq = magnetRadius * magnetRadius;
    const collectSq = 20 * 20;

    for (const item of this.pool) {
      if (!item.active) continue;
      item.ageMs += delta;

      const dx = playerX - item.sprite.x;
      const dy = playerY - item.sprite.y;
      const distSq = dx * dx + dy * dy;

      if (!item.magnetized && item.ageMs > 180 && distSq <= magnetSq) {
        item.magnetized = true;
      }

      if (item.magnetized) {
        const dist = Math.max(1, Math.sqrt(distSq));
        const pullSpeed = 420;
        item.vx = Phaser.Math.Linear(item.vx, (dx / dist) * pullSpeed, Math.min(1, dt * 11));
        item.vy = Phaser.Math.Linear(item.vy, (dy / dist) * pullSpeed, Math.min(1, dt * 11));
        item.sprite.x += item.vx * dt;
        item.sprite.y += item.vy * dt;
      } else {
        // Friction decay after drop pop-out
        item.sprite.x += item.vx * dt;
        item.sprite.y += item.vy * dt;
        const drag = Math.exp(-6.5 * dt);
        item.vx *= drag;
        item.vy *= drag;

        // Subtle idle vertical bob
        const bob = Math.sin(item.ageMs * 0.006 + item.bobPhase) * 0.16;
        item.sprite.y += bob;
      }

      if (item.kind === 'boss_relic') {
        item.sprite.setScale(1.3 + Math.sin(item.ageMs * 0.007 + item.bobPhase) * 0.08);
      } else if (item.kind === 'heal_orb') {
        item.sprite.setScale(1.15 + Math.sin(item.ageMs * 0.006 + item.bobPhase) * 0.05);
      }

      if (distSq <= collectSq && item.ageMs > 120) {
        if (item.kind === 'gold') {
          goldGained += item.value;
          soundFX.play('coin', { pitchSemitones: Phaser.Math.Between(-1, 3) });
        } else if (item.kind === 'heal_orb') {
          healGained += item.value;
          soundFX.play('heal');
        } else if (item.kind === 'boss_relic') {
          if (item.relicBossId) {
            this.collectedRelics.push(item.relicBossId);
          }
          soundFX.play('levelup');
        } else {
          xpGained += item.value;
          const semitones = Math.min(12, this.xpStreak * 0.9);
          soundFX.play('xp', { pitchSemitones: semitones });
          this.xpStreak = Math.min(14, this.xpStreak + 1);
          this.xpStreakResetMs = 550;
        }

        item.active = false;
        item.relicBossId = undefined;
        item.sprite.anims.stop();
        item.sprite.setVisible(false);
      }
    }

    return {
      xpGained,
      goldGained,
      healGained,
      collectedRelics: this.collectedRelics,
    };
  }

  public destroy(): void {
    for (const item of this.pool) {
      if (item.sprite.scene) item.sprite.destroy();
    }
    this.pool.length = 0;
    this.collectedRelics.length = 0;
  }
}
