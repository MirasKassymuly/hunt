import Phaser from 'phaser';
import { soundFX } from '../assets/SoundFX';
import type { Player } from '../entities/Player';
import type { EnemyPool, PooledEnemy } from './EnemyPool';
import type { WeaponFxCallbacks } from './WeaponSystem';

export type HazardFaction = 'player' | 'enemy';

export interface HazardZone {
  active: boolean;
  faction: HazardFaction;
  x: number;
  y: number;
  radius: number;
  lifeMs: number;
  maxLifeMs: number;
  tickDamage: number;
  vulnMult: number;
  slowFactor: number;
  phase: number;
}

const PLAYER_ZONE_START = 0;
const PLAYER_ZONE_COUNT = 22; // indices 0..21
const ENEMY_ZONE_START = 22;
const ENEMY_ZONE_COUNT = 12; // indices 22..33
const TOTAL_ZONE_COUNT = PLAYER_ZONE_COUNT + ENEMY_ZONE_COUNT; // 34

const ACID_TICK_INTERVAL_MS = 340;
const ENEMY_SULFUR_TICK_INTERVAL_MS = 450;

/**
 * Zero-GC Object Pool of ground hazard zones (34 slots total):
 * - 0..21: Plague Alchemist toxic acid pools (faction: 'player', toxic green)
 * - 22..33: Enemy sulfur pools, e.g. Bloat Toad (faction: 'enemy', sulfur amber)
 * Batch-renders all puddles on a single Graphics object for 60 FPS performance.
 */
export class HazardZoneSystem {
  private readonly scene: Phaser.Scene;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly zones: HazardZone[] = [];
  private readonly enemyIterScratch: PooledEnemy[] = [];
  private readonly enemyZoneEnd: number;
  private elapsedSec = 0;
  private tickAccumMs = 0;
  private enemyTickAccumMs = 0;

  constructor(scene: Phaser.Scene, maxZones = TOTAL_ZONE_COUNT) {
    this.scene = scene;
    this.gfx = scene.add.graphics().setDepth(3);

    const totalSlots = Math.max(TOTAL_ZONE_COUNT, maxZones);
    this.enemyZoneEnd = totalSlots;

    for (let i = 0; i < totalSlots; i++) {
      const isEnemySlot = i >= ENEMY_ZONE_START;
      this.zones.push({
        active: false,
        faction: isEnemySlot ? 'enemy' : 'player',
        x: 0,
        y: 0,
        radius: isEnemySlot ? 60 : 56,
        lifeMs: 0,
        maxLifeMs: isEnemySlot ? 4800 : 4200,
        tickDamage: 6,
        vulnMult: isEnemySlot ? 1 : 1.25,
        slowFactor: isEnemySlot ? 0.75 : 0.74,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  /**
   * Counts only player acid pools (faction === 'player') so the Alchemist HUD badge stays accurate.
   */
  public get activeCount(): number {
    let count = 0;
    const end = PLAYER_ZONE_START + PLAYER_ZONE_COUNT;
    for (let i = PLAYER_ZONE_START; i < end; i++) {
      const z = this.zones[i];
      if (z.active && z.faction === 'player') count++;
    }
    return count;
  }

  public get activeEnemyCount(): number {
    let count = 0;
    for (let i = ENEMY_ZONE_START; i < this.enemyZoneEnd; i++) {
      const z = this.zones[i];
      if (z.active && z.faction === 'enemy') count++;
    }
    return count;
  }

  public spawnAcidPool(
    x: number,
    y: number,
    radius: number,
    durationMs: number,
    tickDamage: number,
    vulnMult: number,
    slowFactor = 0.74
  ): void {
    const hadActive = this.activeCount > 0;
    const slot = this.acquireSlot(PLAYER_ZONE_START, PLAYER_ZONE_START + PLAYER_ZONE_COUNT);

    slot.active = true;
    slot.faction = 'player';
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.lifeMs = durationMs;
    slot.maxLifeMs = durationMs;
    slot.tickDamage = tickDamage;
    slot.vulnMult = vulnMult;
    slot.slowFactor = slowFactor;
    slot.phase = Math.random() * Math.PI * 2;

    // If this is the first active player pool, prime the shared accumulator for responsive first tick
    if (!hadActive) {
      this.tickAccumMs = Math.max(this.tickAccumMs, ACID_TICK_INTERVAL_MS - 80);
    }
  }

  /**
   * Spawns an enemy sulfur hazard pool (e.g. from Bloat Toad detonation).
   * Visually rendered in sulfur-amber (0xd96b14 / 0xff9500 / 0xfff056) to stand out clearly from player acid.
   */
  public spawnEnemySulfurPool(
    x: number,
    y: number,
    radius = 60,
    durationMs = 4800,
    tickDamage = 6
  ): void {
    const hadEnemyActive = this.activeEnemyCount > 0;
    const slot = this.acquireSlot(ENEMY_ZONE_START, this.enemyZoneEnd);

    slot.active = true;
    slot.faction = 'enemy';
    slot.x = x;
    slot.y = y;
    slot.radius = radius;
    slot.lifeMs = durationMs;
    slot.maxLifeMs = durationMs;
    slot.tickDamage = tickDamage;
    slot.vulnMult = 1;
    slot.slowFactor = 0.75;
    slot.phase = Math.random() * Math.PI * 2;

    if (!hadEnemyActive) {
      this.enemyTickAccumMs = Math.max(this.enemyTickAccumMs, ENEMY_SULFUR_TICK_INTERVAL_MS - 100);
    }
  }

  /**
   * Alchemist synergy: ignites any player acid pools overlapping a Fireball blast,
   * dealing bonus combustion AoE damage and consuming 1s of each ignited pool's duration.
   */
  public ignitePoolsAt(
    x: number,
    y: number,
    radius: number,
    bonusDamage: number,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks
  ): boolean {
    let ignitedAny = false;
    const hitSet = new Set<PooledEnemy>();

    const playerEnd = PLAYER_ZONE_START + PLAYER_ZONE_COUNT;
    for (let i = PLAYER_ZONE_START; i < playerEnd; i++) {
      const z = this.zones[i];
      if (!z.active || z.faction !== 'player') continue;

      const dx = z.x - x;
      const dy = z.y - y;
      const reach = z.radius + radius;
      if (dx * dx + dy * dy > reach * reach) continue;

      ignitedAny = true;
      z.lifeMs = Math.max(0, z.lifeMs - 1000);
      if (z.lifeMs <= 0) {
        z.active = false;
      }

      const blastRadius = z.radius + 14;
      const flash = this.scene.add
        .circle(z.x, z.y, blastRadius, 0xff7b29, 0.36)
        .setStrokeStyle(3, 0xffd166, 0.95)
        .setScale(0.25)
        .setDepth(13);

      this.scene.tweens.add({
        targets: flash,
        scale: 1,
        alpha: 0,
        duration: 210,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (flash.scene) flash.destroy();
        },
      });

      fx.onExplosionSparks(z.x, z.y, 0xff922b, 10);

      const victims = enemyPool.getEnemiesInRadius(z.x, z.y, blastRadius);
      for (let j = 0; j < victims.length; j++) {
        hitSet.add(victims[j]);
      }
    }

    if (!ignitedAny) return false;

    soundFX.play('fireball', { pitchSemitones: 4, volume: 0.7 });
    fx.onCameraTrauma(0.18);

    for (const enemy of hitSet) {
      if (!enemy.active) continue;
      const angle = Math.atan2(enemy.y - y, enemy.x - x);
      fx.onDamageEnemy(enemy, bonusDamage, angle, 150, false, false, false);
    }

    return true;
  }

  public update(
    delta: number,
    enemyPool: EnemyPool,
    fx: WeaponFxCallbacks,
    player?: Player,
    onPlayerHazardDamage?: (dmg: number, x: number, y: number) => void
  ): void {
    this.elapsedSec += delta / 1000;
    this.gfx.clear();

    let anyPlayerActive = false;
    let anyEnemyActive = false;

    for (let i = 0; i < this.zones.length; i++) {
      const z = this.zones[i];
      if (!z.active) continue;
      z.lifeMs -= delta;
      if (z.lifeMs <= 0) {
        z.active = false;
        continue;
      }

      const fadeRatio = z.lifeMs < 700 ? z.lifeMs / 700 : 1;

      if (z.faction === 'player') {
        anyPlayerActive = true;

        // Draw pulsing toxic green acid puddle
        const pulse = 1 + Math.sin(this.elapsedSec * 5 + z.phase) * 0.04;
        const r = z.radius * pulse;

        this.gfx.fillStyle(0x2f8f24, 0.24 * fadeRatio);
        this.gfx.fillCircle(z.x, z.y, r);
        this.gfx.fillStyle(0x69e041, 0.18 * fadeRatio);
        this.gfx.fillCircle(z.x, z.y, r * 0.72);
        this.gfx.lineStyle(2, 0xa2ff54, 0.55 * fadeRatio);
        this.gfx.strokeCircle(z.x, z.y, r);

        // Animated acid bubble
        const bAngle = this.elapsedSec * 2.2 + z.phase;
        const bx = z.x + Math.cos(bAngle) * (r * 0.42);
        const by = z.y + Math.sin(bAngle * 1.3) * (r * 0.36);
        this.gfx.fillStyle(0xd9ff9e, 0.55 * fadeRatio);
        this.gfx.fillCircle(bx, by, 3);
      } else {
        anyEnemyActive = true;

        // Draw bubbling sulfur-amber enemy hazard puddle (100% distinct from player acid)
        const pulse = 1 + Math.sin(this.elapsedSec * 6.5 + z.phase) * 0.045;
        const r = z.radius * pulse;

        this.gfx.fillStyle(0xd96b14, 0.28 * fadeRatio);
        this.gfx.fillCircle(z.x, z.y, r);
        this.gfx.fillStyle(0xff9500, 0.22 * fadeRatio);
        this.gfx.fillCircle(z.x, z.y, r * 0.68);
        this.gfx.lineStyle(2, 0xfff056, 0.72 * fadeRatio);
        this.gfx.strokeCircle(z.x, z.y, r);
        this.gfx.lineStyle(1, 0xff9500, 0.42 * fadeRatio);
        this.gfx.strokeCircle(z.x, z.y, r * 0.84);

        // Sizzling sulfur bubbles
        const bAngle1 = this.elapsedSec * 2.8 + z.phase;
        const bx1 = z.x + Math.cos(bAngle1) * (r * 0.44);
        const by1 = z.y + Math.sin(bAngle1 * 1.4) * (r * 0.38);
        this.gfx.fillStyle(0xfff056, 0.7 * fadeRatio);
        this.gfx.fillCircle(bx1, by1, 3.2);

        const bAngle2 = this.elapsedSec * 2.1 + z.phase + 2.4;
        const bx2 = z.x + Math.cos(bAngle2 * 1.2) * (r * 0.28);
        const by2 = z.y + Math.sin(bAngle2) * (r * 0.32);
        this.gfx.fillStyle(0xff9500, 0.6 * fadeRatio);
        this.gfx.fillCircle(bx2, by2, 2.4);
      }
    }

    // Unified global player acid tick every 340ms with diminishing returns per overlapping pool (max x1.70)
    if (!anyPlayerActive) {
      this.tickAccumMs = 0;
    } else {
      this.tickAccumMs += delta;
      if (this.tickAccumMs >= ACID_TICK_INTERVAL_MS) {
        this.tickAccumMs = Math.min(this.tickAccumMs - ACID_TICK_INTERVAL_MS, ACID_TICK_INTERVAL_MS);

        const playerEnd = PLAYER_ZONE_START + PLAYER_ZONE_COUNT;
        const enemies = enemyPool.getActiveEnemies();
        this.enemyIterScratch.length = 0;
        for (let i = 0; i < enemies.length; i++) {
          this.enemyIterScratch.push(enemies[i]);
        }
        for (let i = this.enemyIterScratch.length - 1; i >= 0; i--) {
          const enemy = this.enemyIterScratch[i];
          if (!enemy || !enemy.active) continue;

          let pools = 0;
          let bestDmg = 0;
          let bestVuln = 1;
          let bestSlow = 1;

          for (let j = PLAYER_ZONE_START; j < playerEnd; j++) {
            const z = this.zones[j];
            if (!z.active || z.faction !== 'player') continue;
            const reach = z.radius + 4;
            const dx = enemy.x - z.x;
            const dy = enemy.y - z.y;
            if (dx * dx + dy * dy <= reach * reach) {
              pools++;
              if (z.tickDamage > bestDmg) bestDmg = z.tickDamage;
              if (z.vulnMult > bestVuln) bestVuln = z.vulnMult;
              if (z.slowFactor < bestSlow) bestSlow = z.slowFactor;
            }
          }

          if (pools > 0) {
            const mult = 1 + 0.35 * Math.min(pools - 1, 2);
            const dmg = Math.max(1, Math.round(bestDmg * mult));
            enemyPool.applyAcid(enemy, bestVuln, bestSlow, 720);
            fx.onDamageEnemy(enemy, dmg, 0, 0, false, false, false);
          }
        }
        this.enemyIterScratch.length = 0;
      }
    }

    // Enemy sulfur hazard tick every 450ms against the player
    if (!anyEnemyActive) {
      this.enemyTickAccumMs = 0;
    } else {
      this.enemyTickAccumMs += delta;
      if (this.enemyTickAccumMs >= ENEMY_SULFUR_TICK_INTERVAL_MS) {
        this.enemyTickAccumMs = Math.min(
          this.enemyTickAccumMs - ENEMY_SULFUR_TICK_INTERVAL_MS,
          ENEMY_SULFUR_TICK_INTERVAL_MS
        );

        if (player && !player.isDead) {
          const px = player.sprite.x;
          const py = player.sprite.y;
          let hitZone: HazardZone | null = null;

          for (let j = ENEMY_ZONE_START; j < this.enemyZoneEnd; j++) {
            const z = this.zones[j];
            if (!z.active || z.faction !== 'enemy') continue;
            const dx = px - z.x;
            const dy = py - z.y;
            if (dx * dx + dy * dy <= z.radius * z.radius) {
              if (!hitZone || z.tickDamage > hitZone.tickDamage) {
                hitZone = z;
              }
            }
          }

          if (hitZone) {
            player.applyHazardSlow(0.75, 500);
            onPlayerHazardDamage?.(hitZone.tickDamage, hitZone.x, hitZone.y);
          }
        }
      }
    }
  }

  public destroy(): void {
    this.enemyIterScratch.length = 0;
    if (this.gfx.scene) {
      this.gfx.destroy();
    }
    for (const z of this.zones) {
      z.active = false;
    }
    this.tickAccumMs = 0;
    this.enemyTickAccumMs = 0;
  }

  private acquireSlot(start: number, end: number): HazardZone {
    let oldest = this.zones[start];
    for (let i = start; i < end; i++) {
      const z = this.zones[i];
      if (!z.active) return z;
      if (z.lifeMs < oldest.lifeMs) {
        oldest = z;
      }
    }
    return oldest;
  }
}
