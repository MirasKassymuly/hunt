import Phaser from 'phaser';
import { soundFX } from '../assets/SoundFX';

export type PickupKind = 'xp' | 'xp_large' | 'gold';

interface PooledPickup {
  sprite: Phaser.GameObjects.Sprite;
  active: boolean;
  kind: PickupKind;
  value: number;
  vx: number;
  vy: number;
  magnetized: boolean;
  ageMs: number;
  bobPhase: number;
}

export interface PickupCollectResult {
  xpGained: number;
  goldGained: number;
}

/**
 * Lightweight zero-physics Object Pool for XP gems & gold coins.
 * Gems do NOT use Arcade Physics bodies (high performance with 200+ drops);
 * they burst outward on spawn and smoothly accelerate into the player once
 * inside the magnet radius, playing rising pitch-shifted chimes on chains.
 */
export class PickupSystem {
  private readonly pool: PooledPickup[] = [];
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
        vx: 0,
        vy: 0,
        magnetized: false,
        ageMs: 0,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  public spawn(x: number, y: number, kind: PickupKind, value: number): void {
    const item = this.pool.find((p) => !p.active);
    if (!item) return;

    item.active = true;
    item.kind = kind;
    item.value = value;
    item.magnetized = false;
    item.ageMs = 0;

    // Juicy burst outward on drop
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    const burst = Phaser.Math.FloatBetween(55, 125);
    item.vx = Math.cos(angle) * burst;
    item.vy = Math.sin(angle) * burst;

    item.sprite.setPosition(x, y).setVisible(true).setAlpha(1).setScale(1);

    if (kind === 'gold') {
      item.sprite.play('gold_coin_spin', true);
    } else if (kind === 'xp_large') {
      item.sprite.anims.stop();
      item.sprite.setTexture('xp_gem_large');
    } else {
      item.sprite.anims.stop();
      item.sprite.setTexture('xp_gem_small');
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

      if (distSq <= collectSq && item.ageMs > 120) {
        if (item.kind === 'gold') {
          goldGained += item.value;
          soundFX.play('coin', { pitchSemitones: Phaser.Math.Between(-1, 3) });
        } else {
          xpGained += item.value;
          const semitones = Math.min(12, this.xpStreak * 0.9);
          soundFX.play('xp', { pitchSemitones: semitones });
          this.xpStreak = Math.min(14, this.xpStreak + 1);
          this.xpStreakResetMs = 550;
        }

        item.active = false;
        item.sprite.anims.stop();
        item.sprite.setVisible(false);
      }
    }

    return { xpGained, goldGained };
  }

  public destroy(): void {
    for (const item of this.pool) {
      if (item.sprite.scene) item.sprite.destroy();
    }
    this.pool.length = 0;
  }
}
