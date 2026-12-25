import Phaser from 'phaser';
import type { EnemyPool } from './EnemyPool';
import type { WeaponFxCallbacks } from './WeaponSystem';

interface AcidZone {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  lifeMs: number;
  maxLifeMs: number;
  tickTimerMs: number;
  tickDamage: number;
  vulnMult: number;
  slowFactor: number;
  phase: number;
}

/**
 * Zero-GC Object Pool of toxic acid puddles for the Plague Alchemist.
 * Batch-renders all puddles on a single Graphics object for 60 FPS performance.
 */
export class HazardZoneSystem {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly zones: AcidZone[] = [];
  private elapsedSec = 0;

  constructor(scene: Phaser.Scene, maxZones = 20) {
    this.gfx = scene.add.graphics().setDepth(3);
    for (let i = 0; i < maxZones; i++) {
      this.zones.push({
        active: false,
        x: 0,
        y: 0,
        radius: 56,
        lifeMs: 0,
        maxLifeMs: 4200,
        tickTimerMs: 0,
        tickDamage: 6,
        vulnMult: 1.25,
        slowFactor: 0.75,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public get activeCount(): number {
    let count = 0;
    for (let i = 0; i < this.zones.length; i++) {
      if (this.zones[i].active) count++;
    }
    return count;
  }

  public spawnAcidPool(
    x: number,
    y: number,
    radius: number,
    durationMs: number,
    tickDamage: number,
    vulnMult: number
  ): void {
    // Reuse an inactive slot, or recycle the oldest puddle
    let slot = this.zones.find((z) => !z.active);
    if (!slot) {
      slot = this.zones.reduce((oldest, cur) => (cur.lifeMs < oldest.lifeMs ? cur : oldest));
    }

    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.lifeMs = durationMs;
    slot.maxLifeMs = durationMs;
    slot.tickTimerMs = 80; // Trigger first tick promptly so puddle feels responsive
    slot.tickDamage = tickDamage;
    slot.vulnMult = vulnMult;
    slot.slowFactor = 0.74;
    slot.phase = Math.random() * Math.PI * 2;
  }

  public update(delta: number, enemyPool: EnemyPool, fx: WeaponFxCallbacks): void {
    this.elapsedSec += delta / 1000;
    this.gfx.clear();

    for (const z of this.zones) {
      if (!z.active) continue;
      z.lifeMs -= delta;
      if (z.lifeMs <= 0) {
        z.active = false;
        continue;
      }

      // Draw pulsing toxic puddle
      const fadeRatio = z.lifeMs < 700 ? z.lifeMs / 700 : 1;
      const pulse = 1 + Math.sin(this.elapsedSec * 5 + z.phase) * 0.04;
      const r = z.radius * pulse;

      this.gfx.fillStyle(0x2f8f24, 0.24 * fadeRatio);
      this.gfx.fillCircle(z.x, z.y, r);
      this.gfx.fillStyle(0x69e041, 0.18 * fadeRatio);
      this.gfx.fillCircle(z.x, z.y, r * 0.72);
      this.gfx.lineStyle(2, 0xa2ff54, 0.55 * fadeRatio);
      this.gfx.strokeCircle(z.x, z.y, r);

      // Animated acid bubbles
      const bAngle = this.elapsedSec * 2.2 + z.phase;
      const bx = z.x + Math.cos(bAngle) * (r * 0.42);
      const by = z.y + Math.sin(bAngle * 1.3) * (r * 0.36);
      this.gfx.fillStyle(0xd9ff9e, 0.55 * fadeRatio);
      this.gfx.fillCircle(bx, by, 3);

      // Periodic acid tick & vulnerability debuff
      z.tickTimerMs -= delta;
      if (z.tickTimerMs <= 0) {
        z.tickTimerMs = 340;
        const victims = enemyPool.getEnemiesInRadius(z.x, z.y, z.radius + 10);
        for (const enemy of victims) {
          enemyPool.applyAcid(enemy, z.vulnMult, z.slowFactor, 720);
          fx.onDamageEnemy(enemy, z.tickDamage, 0, 0, false);
        }
      }
    }
  }

  public destroy(): void {
    if (this.gfx.scene) {
      this.gfx.destroy();
    }
    for (const z of this.zones) {
      z.active = false;
    }
  }
}
