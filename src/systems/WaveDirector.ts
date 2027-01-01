import Phaser from 'phaser';
import { DIFFICULTY_CONFIGS, type DifficultyConfig } from '../config/Difficulty';
import { ENEMY_REGISTRY, REGULAR_ENEMY_IDS, type EnemyId } from '../config/Enemies';
import type { DungeonMap } from './DungeonGenerator';

export const ENABLED_BOSS_IDS: EnemyId[] = ['skeleton_hand', 'bell_warden', 'crimson_stag'];

const INITIAL_BOSS_SCHEDULE_SEC: readonly number[] = [70, 160, 270];

export interface SpawnInstruction {
  id: EnemyId;
  x: number;
  y: number;
  hpMultiplier: number;
  damageMultiplier: number;
}

/**
 * Endless escalating wave director.
 * - Unlocks all 7 regular enemy archetypes over time with dynamic weights & maxConcurrent caps
 * - Triggers memorable one-shot Signature Beats (52s toad surge, 115s golem+llama phalanx)
 * - Triggers periodic Blood Surges («Кровавый прилив») every 45s from 95s (deferred during boss fights)
 * - Cycles enabled bosses (deferred while an active boss is still alive) and eases mob pressure during boss fights
 * - Reuses outBuffer & pre-allocated instruction slots for Zero-GC per-frame updates
 */
export class WaveDirector {
  private elapsedSec = 0;
  private spawnTimerMs = 450;
  private nextBossTimeSec = INITIAL_BOSS_SCHEDULE_SEC[0];
  private bossCountSpawned = 0;
  private openingWaveTriggered = false;
  private beat52Triggered = false;
  private beat115Triggered = false;
  private nextBloodSurgeSec = 95;
  private bloodSurgeJustTriggered = false;
  private wasBossActive = false;

  private readonly worldBounds: Phaser.Geom.Rectangle;
  private readonly difficulty: DifficultyConfig;
  private readonly dungeon?: DungeonMap;
  private readonly bossIntervalSec = 95;

  // Zero-GC reusable buffers
  private readonly outBuffer: SpawnInstruction[] = [];
  private readonly instructionPool: SpawnInstruction[] = [];
  private readonly surgePool: EnemyId[] = [];
  private readonly tempPoint = { x: 0, y: 0 };
  private readonly pendingCounts: Record<EnemyId, number> = {
    slime: 0,
    rabbit: 0,
    llama: 0,
    bloat_toad: 0,
    crypt_golem: 0,
    veil_wraith: 0,
    cult_goat: 0,
    skeleton_hand: 0,
    bell_warden: 0,
    crimson_stag: 0,
  };

  constructor(
    worldBounds: Phaser.Geom.Rectangle,
    difficulty: DifficultyConfig = DIFFICULTY_CONFIGS.hunter,
    dungeon?: DungeonMap
  ) {
    this.worldBounds = worldBounds;
    this.difficulty = difficulty;
    this.dungeon = dungeon;
    for (let i = 0; i < 24; i++) {
      this.instructionPool.push({
        id: 'slime',
        x: 0,
        y: 0,
        hpMultiplier: 1,
        damageMultiplier: 1,
      });
    }
  }

  public get elapsedSeconds(): number {
    return this.elapsedSec;
  }

  public consumeBloodSurgeFlag(): boolean {
    const triggered = this.bloodSurgeJustTriggered;
    this.bloodSurgeJustTriggered = false;
    return triggered;
  }

  public update(
    delta: number,
    camView: Phaser.Geom.Rectangle,
    activeEnemyCount: number,
    maxActiveEnemies: number,
    hasActiveBoss = false,
    getCountById?: (id: EnemyId) => number
  ): SpawnInstruction[] {
    const dtSec = delta / 1000;
    this.elapsedSec += dtSec;
    this.spawnTimerMs -= delta;

    this.outBuffer.length = 0;
    this.resetPendingCounts();

    if (this.wasBossActive && !hasActiveBoss) {
      this.nextBossTimeSec = Math.max(this.nextBossTimeSec, this.elapsedSec + 35);
    }
    let bossActiveNow = hasActiveBoss;

    const elapsedMin = this.elapsedSec / 60;
    const hpMultiplier =
      (1 + elapsedMin * 0.55 + Math.pow(elapsedMin, 1.52) * 0.14) * this.difficulty.enemyHpMult;
    const damageMultiplier =
      (1 + elapsedMin * 0.24 + Math.pow(elapsedMin, 1.3) * 0.05) * this.difficulty.enemyDmgMult;

    // Opening ring at 0.15s so the arena is immediately alive
    if (!this.openingWaveTriggered && this.elapsedSec >= 0.15) {
      this.openingWaveTriggered = true;
      for (let i = 0; i < 5; i++) {
        if (activeEnemyCount + this.outBuffer.length >= maxActiveEnemies) break;
        const pos = this.pickOffscreenPoint(camView, 44);
        this.pushInstruction('slime', pos.x, pos.y, hpMultiplier, damageMultiplier);
      }
    }

    // Boss schedule check: deferred while an existing boss is alive
    // First 3 bosses: 70s (skeleton_hand), 160s (bell_warden), 270s (crimson_stag)
    // Endless loop every 95s thereafter with HP (1 + loopIdx * 0.85) & damage (1 + loopIdx * 0.16) scaling
    if (!bossActiveNow && this.elapsedSec >= this.nextBossTimeSec && ENABLED_BOSS_IDS.length > 0) {
      const bossIdx = this.bossCountSpawned;
      const bossId = ENABLED_BOSS_IDS[bossIdx % ENABLED_BOSS_IDS.length];
      const loopIdx = Math.floor(bossIdx / ENABLED_BOSS_IDS.length);
      this.bossCountSpawned++;

      if (this.bossCountSpawned < INITIAL_BOSS_SCHEDULE_SEC.length) {
        this.nextBossTimeSec = INITIAL_BOSS_SCHEDULE_SEC[this.bossCountSpawned];
      } else {
        this.nextBossTimeSec = this.elapsedSec + this.bossIntervalSec;
      }

      const pos = this.pickOffscreenPoint(camView, 90);
      this.pushInstruction(
        bossId,
        pos.x,
        pos.y,
        (1 + loopIdx * 0.85) * this.difficulty.enemyHpMult,
        (1 + loopIdx * 0.16) * this.difficulty.enemyDmgMult
      );
      bossActiveNow = true;
    }

    // Signature Beat #1 (52s): Bloat Toad unlock surge (4x bloat_toad)
    if (!this.beat52Triggered && this.elapsedSec >= 52) {
      this.beat52Triggered = true;
      for (let i = 0; i < 4; i++) {
        if (activeEnemyCount + this.outBuffer.length >= maxActiveEnemies) break;
        const pos = this.pickOffscreenPoint(camView, 72);
        this.pushInstruction('bloat_toad', pos.x, pos.y, hpMultiplier, damageMultiplier);
      }
    }

    // Signature Beat #2 (115s): Phalanx formation (2x crypt_golem + 3x llama)
    if (!this.beat115Triggered && this.elapsedSec >= 115) {
      this.beat115Triggered = true;
      const anchor = this.pickOffscreenPoint(camView, 76);
      const anchorX = anchor.x;
      const anchorY = anchor.y;
      const minX = this.worldBounds.x + 40;
      const maxX = this.worldBounds.right - 40;
      const minY = this.worldBounds.y + 40;
      const maxY = this.worldBounds.bottom - 40;

      for (let i = 0; i < 2; i++) {
        if (activeEnemyCount + this.outBuffer.length >= maxActiveEnemies) break;
        const rawGx = Phaser.Math.Clamp(anchorX + (i === 0 ? -36 : 36), minX, maxX);
        const rawGy = Phaser.Math.Clamp(anchorY + Phaser.Math.FloatBetween(-18, 18), minY, maxY);
        const pt = this.dungeon ? this.dungeon.findNearestWalkable(rawGx, rawGy) : null;
        this.pushInstruction(
          'crypt_golem',
          pt ? pt.x : rawGx,
          pt ? pt.y : rawGy,
          hpMultiplier,
          damageMultiplier
        );
      }
      for (let i = 0; i < 3; i++) {
        if (activeEnemyCount + this.outBuffer.length >= maxActiveEnemies) break;
        const rawLx = Phaser.Math.Clamp(anchorX + (i - 1) * 44, minX, maxX);
        const rawLy = Phaser.Math.Clamp(anchorY + Phaser.Math.FloatBetween(-48, 48), minY, maxY);
        const pt = this.dungeon ? this.dungeon.findNearestWalkable(rawLx, rawLy) : null;
        this.pushInstruction(
          'llama',
          pt ? pt.x : rawLx,
          pt ? pt.y : rawLy,
          hpMultiplier,
          damageMultiplier
        );
      }
    }

    // Blood Surge («Кровавый прилив») every 45s starting at 95s (deferred 12s if a boss is active)
    if (this.elapsedSec >= this.nextBloodSurgeSec) {
      if (bossActiveNow) {
        this.nextBloodSurgeSec = this.elapsedSec + 12;
      } else {
        this.nextBloodSurgeSec = this.elapsedSec + 45;
        this.bloodSurgeJustTriggered = true;

        this.surgePool.length = 0;
        if (this.isEligibleRegular('rabbit', getCountById)) this.surgePool.push('rabbit');
        if (this.isEligibleRegular('bloat_toad', getCountById)) this.surgePool.push('bloat_toad');
        if (this.isEligibleRegular('veil_wraith', getCountById)) this.surgePool.push('veil_wraith');
        if (this.surgePool.length === 0) this.surgePool.push('rabbit');

        for (let i = 0; i < 7; i++) {
          if (activeEnemyCount + this.outBuffer.length >= maxActiveEnemies) break;
          const candidate = this.surgePool[i % this.surgePool.length];
          const mobId: EnemyId = this.isEligibleRegular(candidate, getCountById)
            ? candidate
            : 'rabbit';
          const pos = this.pickEdgePoint(camView, i % 4, 40);
          this.pushInstruction(mobId, pos.x, pos.y, hpMultiplier, damageMultiplier);
        }
      }
    }

    const remainingCapacity = maxActiveEnemies - (activeEnemyCount + this.outBuffer.length);
    if (this.spawnTimerMs <= 0 && remainingCapacity > 0) {
      // Smooth hyperbolic cadence scaled by difficulty spawnRateMult (floor 340ms); eased by x1.28 during boss fights
      const baseIntervalMs = Math.max(
        340,
        Math.round(920 / (1 + elapsedMin * 0.19) / this.difficulty.spawnRateMult)
      );
      this.spawnTimerMs = bossActiveNow ? Math.round(baseIntervalMs * 1.28) : baseIntervalMs;

      // Pack size grows smoothly: 2..3 early -> up to 9 late (capped at 4 during boss fights)
      const basePack = 2 + Math.floor(elapsedMin * 0.68);
      const maxPackCap = bossActiveNow ? 4 : 9;
      const packSize = Math.min(
        maxPackCap,
        Phaser.Math.Between(basePack, basePack + 1),
        remainingCapacity
      );

      for (let i = 0; i < packSize; i++) {
        const enemyId = this.pickWeightedEnemy(getCountById);
        const pos = this.pickOffscreenPoint(camView, 44);
        this.pushInstruction(enemyId, pos.x, pos.y, hpMultiplier, damageMultiplier);
      }
    }

    this.wasBossActive = bossActiveNow;
    return this.outBuffer;
  }

  private resetPendingCounts(): void {
    for (const key in this.pendingCounts) {
      this.pendingCounts[key as EnemyId] = 0;
    }
  }

  private pushInstruction(
    id: EnemyId,
    x: number,
    y: number,
    hpMultiplier: number,
    damageMultiplier: number
  ): void {
    const idx = this.outBuffer.length;
    let slot = this.instructionPool[idx];
    if (!slot) {
      slot = { id, x, y, hpMultiplier, damageMultiplier };
      this.instructionPool[idx] = slot;
    } else {
      slot.id = id;
      slot.x = x;
      slot.y = y;
      slot.hpMultiplier = hpMultiplier;
      slot.damageMultiplier = damageMultiplier;
    }
    this.outBuffer.push(slot);
    this.pendingCounts[id]++;
  }

  private isEligibleRegular(id: EnemyId, getCountById?: (id: EnemyId) => number): boolean {
    const def = ENEMY_REGISTRY[id];
    if (this.elapsedSec < def.unlockTimeSec) return false;
    if (def.maxConcurrent !== undefined && getCountById) {
      const current = getCountById(id) + this.pendingCounts[id];
      if (current >= def.maxConcurrent) return false;
    }
    return true;
  }

  private pickWeightedEnemy(getCountById?: (id: EnemyId) => number): EnemyId {
    const elapsedMin = this.elapsedSec / 60;
    let totalWeight = 0;
    let fallbackId: EnemyId = 'slime';
    let foundAny = false;

    for (let i = 0; i < REGULAR_ENEMY_IDS.length; i++) {
      const id = REGULAR_ENEMY_IDS[i];
      if (!this.isEligibleRegular(id, getCountById)) continue;
      if (!foundAny) {
        fallbackId = id;
        foundAny = true;
      }
      totalWeight += this.getDynamicWeight(id, elapsedMin);
    }

    if (!foundAny || totalWeight <= 0) return 'slime';

    let roll = Math.random() * totalWeight;
    for (let i = 0; i < REGULAR_ENEMY_IDS.length; i++) {
      const id = REGULAR_ENEMY_IDS[i];
      if (!this.isEligibleRegular(id, getCountById)) continue;
      roll -= this.getDynamicWeight(id, elapsedMin);
      if (roll <= 0) return id;
    }
    return fallbackId;
  }

  private getDynamicWeight(id: EnemyId, elapsedMin: number): number {
    switch (id) {
      case 'slime':
        return Math.max(3, 10 - elapsedMin * 1.15);
      case 'rabbit':
        return Math.min(10, 6 + elapsedMin * 0.45);
      case 'llama':
        return Math.min(7.5, 4 + Math.max(0, elapsedMin - 0.4) * 0.4);
      case 'bloat_toad':
        return Math.min(8.5, 6 + Math.max(0, elapsedMin - 0.87) * 0.45);
      case 'crypt_golem':
        return Math.min(6.5, 4 + Math.max(0, elapsedMin - 1.37) * 0.35);
      case 'veil_wraith':
        return Math.min(8, 5 + Math.max(0, elapsedMin - 2.0) * 0.5);
      case 'cult_goat':
        return Math.min(5, 3 + Math.max(0, elapsedMin - 2.75) * 0.3);
      default:
        return ENEMY_REGISTRY[id].spawnWeight;
    }
  }

  private pickEdgePoint(
    camView: Phaser.Geom.Rectangle,
    edge: number,
    pad: number
  ): { x: number; y: number } {
    const minX = this.worldBounds.x + 40;
    const maxX = this.worldBounds.right - 40;
    const minY = this.worldBounds.y + 40;
    const maxY = this.worldBounds.bottom - 40;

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

    let clampedX = Phaser.Math.Clamp(x, minX, maxX);
    let clampedY = Phaser.Math.Clamp(y, minY, maxY);
    if (this.dungeon && !this.dungeon.isWalkableWorld(clampedX, clampedY, 20)) {
      const safe = this.dungeon.findNearestWalkable(clampedX, clampedY);
      clampedX = safe.x;
      clampedY = safe.y;
    }
    this.tempPoint.x = clampedX;
    this.tempPoint.y = clampedY;
    return this.tempPoint;
  }

  private pickOffscreenPoint(
    camView: Phaser.Geom.Rectangle,
    pad: number
  ): { x: number; y: number } {
    if (this.dungeon) {
      const pt = this.dungeon.pickWalkableOffscreenPoint(camView, pad);
      this.tempPoint.x = pt.x;
      this.tempPoint.y = pt.y;
      return this.tempPoint;
    }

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
        this.tempPoint.x = x;
        this.tempPoint.y = y;
        return this.tempPoint;
      }
    }

    // Fallback when player is hugged against an arena corner
    const angle = Phaser.Math.FloatBetween(0, Math.PI * 2);
    this.tempPoint.x = Phaser.Math.Clamp(camView.centerX + Math.cos(angle) * 420, minX, maxX);
    this.tempPoint.y = Phaser.Math.Clamp(camView.centerY + Math.sin(angle) * 320, minY, maxY);
    return this.tempPoint;
  }
}
