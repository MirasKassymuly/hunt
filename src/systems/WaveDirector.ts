import Phaser from 'phaser';
import { ENEMY_REGISTRY, REGULAR_ENEMY_IDS, type EnemyId } from '../config/Enemies';

export interface SpawnInstruction {
  id: EnemyId;
  x: number;
  y: number;
  hpMultiplier: number;
  damageMultiplier: number;
}

/**
 * Endless escalating wave director.
 * - Unlocks enemies over time (Slime -> Bloodthirsty Rabbit -> Spitting Llama)
 * - Spawns elite boss (Giant Skeleton Hand) at 1:10 and every 90s thereafter
 * - Continuously scales pack size, spawn cadence, and HP for endless survival
 */
export class WaveDirector {
  private elapsedSec = 0;
  private spawnTimerMs = 600;
  private nextBossTimeSec = ENEMY_REGISTRY.skeleton_hand.unlockTimeSec;
  private bossCountSpawned = 0;

  private readonly worldBounds: Phaser.Geom.Rectangle;
  private readonly bossIntervalSec = 90;

  constructor(worldBounds: Phaser.Geom.Rectangle) {
    this.worldBounds = worldBounds;
  }

  public get elapsedSeconds(): number {
    return this.elapsedSec;
  }

  public update(
    delta: number,
    camView: Phaser.Geom.Rectangle,
    activeEnemyCount: number,
    maxActiveEnemies: number
  ): SpawnInstruction[] {
    const dtSec = delta / 1000;
    this.elapsedSec += dtSec;
    this.spawnTimerMs -= delta;

    const instructions: SpawnInstruction[] = [];
    const elapsedMin = this.elapsedSec / 60;
    const hpMultiplier = 1 + elapsedMin * 0.32 + Math.pow(elapsedMin, 1.45) * 0.08;
    const damageMultiplier = 1 + elapsedMin * 0.14;

    // Boss schedule check (Giant Skeleton Hand first at 1:10, then every 90s)
    if (this.elapsedSec >= this.nextBossTimeSec) {
      this.bossCountSpawned++;
      this.nextBossTimeSec += this.bossIntervalSec;
      const pos = this.pickOffscreenPoint(camView, 90);
      instructions.push({
        id: 'skeleton_hand',
        x: pos.x,
        y: pos.y,
        hpMultiplier: 1 + (this.bossCountSpawned - 1) * 0.65,
        damageMultiplier: 1 + (this.bossCountSpawned - 1) * 0.25,
      });
    }

    if (this.spawnTimerMs <= 0 && activeEnemyCount < maxActiveEnemies) {
      // Cadence gets tighter over time: 1.45s -> 0.42s
      const intervalMs = Math.max(420, 1450 - elapsedMin * 180);
      this.spawnTimerMs = intervalMs;

      // Pack size grows smoothly: 1..2 early -> up to 6 late
      const basePack = 1 + Math.floor(elapsedMin * 0.85);
      const packSize = Math.min(
        6,
        Phaser.Math.Between(basePack, basePack + 1),
        maxActiveEnemies - activeEnemyCount
      );

      for (let i = 0; i < packSize; i++) {
        const enemyId = this.pickWeightedEnemy();
        const pos = this.pickOffscreenPoint(camView, 64);
        instructions.push({
          id: enemyId,
          x: pos.x,
          y: pos.y,
          hpMultiplier,
          damageMultiplier,
        });
      }
    }

    return instructions;
  }

  private pickWeightedEnemy(): EnemyId {
    const unlocked = REGULAR_ENEMY_IDS.filter(
      (id) => this.elapsedSec >= ENEMY_REGISTRY[id].unlockTimeSec
    );
    if (unlocked.length === 0) return 'slime';

    let totalWeight = 0;
    for (const id of unlocked) {
      totalWeight += ENEMY_REGISTRY[id].spawnWeight;
    }

    let roll = Math.random() * totalWeight;
    for (const id of unlocked) {
      roll -= ENEMY_REGISTRY[id].spawnWeight;
      if (roll <= 0) return id;
    }
    return unlocked[0];
  }

  private pickOffscreenPoint(
    camView: Phaser.Geom.Rectangle,
    pad: number
  ): { x: number; y: number } {
    const minX = this.worldBounds.x + 40;
    const maxX = this.worldBounds.right - 40;
    const minY = this.worldBounds.y + 40;
    const maxY = this.worldBounds.bottom - 40;

    // Try spawning just outside one of the 4 camera edges
    for (let attempt = 0; attempt < 6; attempt++) {
      const edge = Phaser.Math.Between(0, 3);
      let x = camView.centerX;
      let y = camView.centerY;

      if (edge === 0) {
        x = Phaser.Math.FloatBetween(camView.left - pad, camView.right + pad);
        y = camView.top - pad;
      } else if (edge === 1) {
        x = Phaser.Math.FloatBetween(camView.left - pad, camView.right + pad);
        y = camView.bottom + pad;
      } else if (edge === 2) {
        x = camView.left - pad;
        y = Phaser.Math.FloatBetween(camView.top - pad, camView.bottom + pad);
      } else {
        x = camView.right + pad;
        y = Phaser.Math.FloatBetween(camView.top - pad, camView.bottom + pad);
      }

      if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
        return { x, y };
      }
    }

    // Fallback when player is hugged against an arena corner
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    return {
      x: Phaser.Math.Clamp(camView.centerX + Math.cos(angle) * 420, minX, maxX),
      y: Phaser.Math.Clamp(camView.centerY + Math.sin(angle) * 320, minY, maxY),
    };
  }
}
