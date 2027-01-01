import Phaser from 'phaser';
import type { Player } from '../entities/Player';
import type { EnemyPool, PooledEnemy } from './EnemyPool';
import type { DungeonTrapKind, DungeonTrapPlacement } from './DungeonGenerator';
import { soundFX } from '../assets/SoundFX';

export interface TrapCallbacks {
  onHitPlayer: (
    damage: number,
    fromX: number,
    fromY: number,
    slowFactor?: number,
    slowMs?: number
  ) => void;
  onHitEnemy: (
    enemy: PooledEnemy,
    damage: number,
    fromX: number,
    fromY: number,
    knockback: number,
    applyVuln?: boolean
  ) => void;
}

type TrapPhase = 'idle' | 'telegraph' | 'active' | 'cooldown';

interface TrapInstance {
  x: number;
  y: number;
  kind: DungeonTrapKind;
  phase: TrapPhase;
  timerMs: number;
  tickTimerMs: number;
  triggeredBurst: boolean;
  idleElapsedMs: number;
}

const CULL_PAD = 180;

// Spike grate timings & radii
const SPIKE_HALF = 28;
const SPIKE_TRIGGER_R = 34;
const SPIKE_PLAYER_HIT_R = 32;
const SPIKE_ENEMY_HIT_R = 34;
const SPIKE_AUTO_IDLE_MS = 4500;
const SPIKE_TELEGRAPH_MS = 550;
const SPIKE_ACTIVE_MS = 650;
const SPIKE_COOLDOWN_MS = 2100;

// Flame vent timings & radii
const FLAME_HALF = 26;
const FLAME_PLAYER_HIT_R = 34;
const FLAME_ENEMY_HIT_R = 36;
const FLAME_IDLE_MS = 2600;
const FLAME_TELEGRAPH_MS = 750;
const FLAME_ACTIVE_MS = 1600;
const FLAME_TICK_MS = 320;

// Curse rune timings & radii
const CURSE_RADIUS = 44;
const CURSE_TRIGGER_R = 42;
const CURSE_TELEGRAPH_MS = 600;
const CURSE_ACTIVE_MS = 2000;
const CURSE_TICK_MS = 400;
const CURSE_COOLDOWN_MS = 3400;

export class DungeonTrapSystem {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly instances: TrapInstance[] = [];
  private readonly hitScratch: PooledEnemy[] = [];
  private animTimeMs = 0;

  constructor(scene: Phaser.Scene, traps: DungeonTrapPlacement[]) {
    this.gfx = scene.add.graphics().setDepth(3);

    for (let i = 0; i < traps.length; i++) {
      const t = traps[i];
      const offset = Math.max(0, t.phaseOffsetMs);
      let initialTimer = 0;
      let initialIdle = 0;

      if (t.kind === 'flame_vent') {
        initialTimer = Math.max(250, FLAME_IDLE_MS - (offset % FLAME_IDLE_MS));
      } else if (t.kind === 'spike_grate') {
        initialIdle = offset % SPIKE_AUTO_IDLE_MS;
      }

      this.instances.push({
        x: t.x,
        y: t.y,
        kind: t.kind,
        phase: 'idle',
        timerMs: initialTimer,
        tickTimerMs: 0,
        triggeredBurst: false,
        idleElapsedMs: initialIdle,
      });
    }
  }

  public update(
    deltaMs: number,
    player: Player,
    enemyPool: EnemyPool,
    camView: Phaser.Geom.Rectangle,
    elapsedSec: number,
    difficultyDmgMult: number,
    callbacks: TrapCallbacks
  ): void {
    this.animTimeMs += deltaMs;
    this.gfx.clear();

    const minX = camView.left - CULL_PAD;
    const maxX = camView.right + CULL_PAD;
    const minY = camView.top - CULL_PAD;
    const maxY = camView.bottom + CULL_PAD;

    const px = player.sprite.x;
    const py = player.sprite.y;
    const playerAlive = !player.isDead;
    const activeEnemies = enemyPool.getActiveEnemies();
    const elapsedMin = elapsedSec / 60;

    for (let i = 0; i < this.instances.length; i++) {
      const trap = this.instances[i];
      const inView =
        trap.x >= minX && trap.x <= maxX && trap.y >= minY && trap.y <= maxY;

      if (!inView) {
        // Light timer decay off-screen so traps never freeze mid-phase
        if (trap.phase !== 'idle') {
          trap.timerMs -= deltaMs;
          if (trap.timerMs <= 0) {
            trap.phase = 'idle';
            trap.timerMs = trap.kind === 'flame_vent' ? FLAME_IDLE_MS : 0;
            trap.triggeredBurst = false;
            trap.tickTimerMs = 0;
            trap.idleElapsedMs = 0;
          }
        }
        continue;
      }

      if (trap.kind === 'spike_grate') {
        this.updateSpikeGrate(
          trap,
          deltaMs,
          player,
          px,
          py,
          playerAlive,
          activeEnemies,
          elapsedMin,
          difficultyDmgMult,
          callbacks
        );
        this.drawSpikeGrate(trap);
      } else if (trap.kind === 'flame_vent') {
        this.updateFlameVent(
          trap,
          deltaMs,
          player,
          px,
          py,
          playerAlive,
          activeEnemies,
          elapsedMin,
          difficultyDmgMult,
          callbacks
        );
        this.drawFlameVent(trap);
      } else {
        this.updateCurseRune(
          trap,
          deltaMs,
          player,
          px,
          py,
          playerAlive,
          activeEnemies,
          elapsedMin,
          callbacks
        );
        this.drawCurseRune(trap);
      }
    }
  }

  public destroy(): void {
    if (this.gfx.scene) {
      this.gfx.destroy();
    }
  }

  private hasEntityInRadius(
    x: number,
    y: number,
    radius: number,
    px: number,
    py: number,
    playerAlive: boolean,
    activeEnemies: readonly PooledEnemy[]
  ): boolean {
    const rSq = radius * radius;
    if (playerAlive) {
      const dx = px - x;
      const dy = py - y;
      if (dx * dx + dy * dy <= rSq) return true;
    }
    for (let i = 0; i < activeEnemies.length; i++) {
      const e = activeEnemies[i];
      if (!e.active || e.isIntangible || e.behaviorPhase === 'dying') continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rSq) return true;
    }
    return false;
  }

  private snapshotEnemiesInRadius(
    x: number,
    y: number,
    radius: number,
    activeEnemies: readonly PooledEnemy[]
  ): void {
    this.hitScratch.length = 0;
    const rSq = radius * radius;
    for (let i = 0; i < activeEnemies.length; i++) {
      const e = activeEnemies[i];
      if (!e.active || e.isIntangible || e.behaviorPhase === 'dying') continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rSq) {
        this.hitScratch.push(e);
      }
    }
  }

  private updateSpikeGrate(
    trap: TrapInstance,
    deltaMs: number,
    player: Player,
    px: number,
    py: number,
    playerAlive: boolean,
    activeEnemies: readonly PooledEnemy[],
    elapsedMin: number,
    difficultyDmgMult: number,
    callbacks: TrapCallbacks
  ): void {
    if (trap.phase === 'idle') {
      trap.idleElapsedMs += deltaMs;
      if (
        trap.idleElapsedMs >= SPIKE_AUTO_IDLE_MS ||
        this.hasEntityInRadius(
          trap.x,
          trap.y,
          SPIKE_TRIGGER_R,
          px,
          py,
          playerAlive,
          activeEnemies
        )
      ) {
        trap.phase = 'telegraph';
        trap.timerMs = SPIKE_TELEGRAPH_MS;
        trap.idleElapsedMs = 0;
        trap.triggeredBurst = false;
        soundFX.play('toggle', { pitchSemitones: -7, volume: 0.3 });
      }
      return;
    }

    if (trap.phase === 'telegraph') {
      trap.timerMs -= deltaMs;
      if (trap.timerMs <= 0) {
        trap.phase = 'active';
        trap.timerMs = SPIKE_ACTIVE_MS;
        trap.triggeredBurst = false;
      }
      return;
    }

    if (trap.phase === 'active') {
      if (!trap.triggeredBurst) {
        trap.triggeredBurst = true;
        soundFX.play('blade', { pitchSemitones: -4, volume: 0.65 });

        if (playerAlive && !player.invulnerable) {
          const dx = px - trap.x;
          const dy = py - trap.y;
          if (dx * dx + dy * dy <= SPIKE_PLAYER_HIT_R * SPIKE_PLAYER_HIT_R) {
            const pDmg = Math.round((20 + elapsedMin * 2.5) * difficultyDmgMult);
            callbacks.onHitPlayer(pDmg, trap.x, trap.y);
          }
        }

        this.snapshotEnemiesInRadius(trap.x, trap.y, SPIKE_ENEMY_HIT_R, activeEnemies);
        if (this.hitScratch.length > 0) {
          const eDmg = Math.round(52 * (1 + elapsedMin * 0.45));
          for (let i = 0; i < this.hitScratch.length; i++) {
            const enemy = this.hitScratch[i];
            if (!enemy.active) continue;
            callbacks.onHitEnemy(enemy, eDmg, trap.x, trap.y, 220, false);
          }
        }
      }

      trap.timerMs -= deltaMs;
      if (trap.timerMs <= 0) {
        trap.phase = 'cooldown';
        trap.timerMs = SPIKE_COOLDOWN_MS;
      }
      return;
    }

    // cooldown
    trap.timerMs -= deltaMs;
    if (trap.timerMs <= 0) {
      trap.phase = 'idle';
      trap.timerMs = 0;
      trap.idleElapsedMs = 0;
    }
  }

  private updateFlameVent(
    trap: TrapInstance,
    deltaMs: number,
    player: Player,
    px: number,
    py: number,
    playerAlive: boolean,
    activeEnemies: readonly PooledEnemy[],
    elapsedMin: number,
    difficultyDmgMult: number,
    callbacks: TrapCallbacks
  ): void {
    trap.timerMs -= deltaMs;

    if (trap.phase === 'idle') {
      if (trap.timerMs <= 0) {
        trap.phase = 'telegraph';
        trap.timerMs = FLAME_TELEGRAPH_MS;
      }
      return;
    }

    if (trap.phase === 'telegraph') {
      if (trap.timerMs <= 0) {
        trap.phase = 'active';
        trap.timerMs = FLAME_ACTIVE_MS;
        trap.tickTimerMs = 0;
        soundFX.play('fireball', { pitchSemitones: -6, volume: 0.28 });
      }
      return;
    }

    if (trap.phase === 'active') {
      trap.tickTimerMs -= deltaMs;
      if (trap.tickTimerMs <= 0) {
        trap.tickTimerMs += FLAME_TICK_MS;

        if (playerAlive && !player.invulnerable) {
          const dx = px - trap.x;
          const dy = py - trap.y;
          if (dx * dx + dy * dy <= FLAME_PLAYER_HIT_R * FLAME_PLAYER_HIT_R) {
            const pDmg = Math.round((11 + elapsedMin * 1.4) * difficultyDmgMult);
            callbacks.onHitPlayer(pDmg, trap.x, trap.y);
          }
        }

        this.snapshotEnemiesInRadius(trap.x, trap.y, FLAME_ENEMY_HIT_R, activeEnemies);
        if (this.hitScratch.length > 0) {
          const eDmg = Math.round(26 * (1 + elapsedMin * 0.42));
          for (let i = 0; i < this.hitScratch.length; i++) {
            const enemy = this.hitScratch[i];
            if (!enemy.active) continue;
            callbacks.onHitEnemy(enemy, eDmg, trap.x, trap.y, 90, false);
          }
        }
      }

      if (trap.timerMs <= 0) {
        trap.phase = 'idle';
        trap.timerMs = FLAME_IDLE_MS;
        trap.tickTimerMs = 0;
      }
    }
  }

  private updateCurseRune(
    trap: TrapInstance,
    deltaMs: number,
    player: Player,
    px: number,
    py: number,
    playerAlive: boolean,
    activeEnemies: readonly PooledEnemy[],
    elapsedMin: number,
    callbacks: TrapCallbacks
  ): void {
    if (trap.phase === 'idle') {
      if (
        this.hasEntityInRadius(
          trap.x,
          trap.y,
          CURSE_TRIGGER_R,
          px,
          py,
          playerAlive,
          activeEnemies
        )
      ) {
        trap.phase = 'telegraph';
        trap.timerMs = CURSE_TELEGRAPH_MS;
      }
      return;
    }

    if (trap.phase === 'telegraph') {
      trap.timerMs -= deltaMs;
      if (trap.timerMs <= 0) {
        trap.phase = 'active';
        trap.timerMs = CURSE_ACTIVE_MS;
        trap.tickTimerMs = 0;
        soundFX.play('cultChant', { pitchSemitones: 2, volume: 0.25 });
      }
      return;
    }

    if (trap.phase === 'active') {
      trap.tickTimerMs -= deltaMs;
      if (trap.tickTimerMs <= 0) {
        trap.tickTimerMs += CURSE_TICK_MS;

        if (playerAlive && !player.invulnerable) {
          const dx = px - trap.x;
          const dy = py - trap.y;
          if (dx * dx + dy * dy <= CURSE_RADIUS * CURSE_RADIUS) {
            callbacks.onHitPlayer(0, trap.x, trap.y, 0.65, 450);
          }
        }

        this.snapshotEnemiesInRadius(trap.x, trap.y, CURSE_RADIUS, activeEnemies);
        if (this.hitScratch.length > 0) {
          const eDmg = Math.round(14 * (1 + elapsedMin * 0.35));
          for (let i = 0; i < this.hitScratch.length; i++) {
            const enemy = this.hitScratch[i];
            if (!enemy.active) continue;
            callbacks.onHitEnemy(enemy, eDmg, trap.x, trap.y, 0, true);
          }
        }
      }

      trap.timerMs -= deltaMs;
      if (trap.timerMs <= 0) {
        trap.phase = 'cooldown';
        trap.timerMs = CURSE_COOLDOWN_MS;
        trap.tickTimerMs = 0;
      }
      return;
    }

    // cooldown
    trap.timerMs -= deltaMs;
    if (trap.timerMs <= 0) {
      trap.phase = 'idle';
      trap.timerMs = 0;
    }
  }

  private drawSpikeGrate(trap: TrapInstance): void {
    const g = this.gfx;
    const x = trap.x;
    const y = trap.y;
    const half = SPIKE_HALF;
    const size = half * 2;
    const left = x - half;
    const top = y - half;

    // Dark recessed iron plate
    g.fillStyle(0x120e1a, 0.92);
    g.fillRect(left, top, size, size);

    // 3x3 spike sockets
    g.fillStyle(0x07050c, 1);
    for (let gy = -1; gy <= 1; gy++) {
      for (let gx = -1; gx <= 1; gx++) {
        g.fillCircle(x + gx * 16, y + gy * 16, 4.5);
      }
    }

    if (trap.phase === 'telegraph') {
      const progress = 1 - Math.max(0, trap.timerMs) / SPIKE_TELEGRAPH_MS;
      const pulse = 0.55 + 0.45 * Math.sin(this.animTimeMs * 0.03);
      g.fillStyle(0xff9500, 0.14 + progress * 0.18);
      g.fillRect(left + 2, top + 2, size - 4, size - 4);
      g.lineStyle(2.5, 0xffb833, 0.55 + pulse * 0.45);
      g.strokeRect(left, top, size, size);
      // Glinting tips beginning to emerge
      g.fillStyle(0xe8c26d, 0.7 + progress * 0.3);
      for (let gy = -1; gy <= 1; gy++) {
        for (let gx = -1; gx <= 1; gx++) {
          g.fillCircle(x + gx * 16, y + gy * 16, 2.2);
        }
      }
    } else if (trap.phase === 'active') {
      const remainRatio = Math.max(0, trap.timerMs) / SPIKE_ACTIVE_MS;
      const spikeH = 12 + remainRatio * 5;
      g.lineStyle(2, 0xc92842, 0.9);
      g.strokeRect(left, top, size, size);

      // Steel-silver & crimson spikes erupting from sockets
      for (let gy = -1; gy <= 1; gy++) {
        for (let gx = -1; gx <= 1; gx++) {
          const sx = x + gx * 16;
          const sy = y + gy * 16;
          g.fillStyle(0xd8e0ec, 0.98);
          g.fillTriangle(sx - 4.5, sy + 2, sx + 4.5, sy + 2, sx, sy - spikeH);
          g.fillStyle(0xc92842, 0.95);
          g.fillTriangle(sx - 2, sy - spikeH * 0.45, sx + 2, sy - spikeH * 0.45, sx, sy - spikeH);
        }
      }
    } else {
      // Idle or cooldown iron frame
      const borderColor = trap.phase === 'cooldown' ? 0x2a2338 : 0x4b3f63;
      g.lineStyle(1.5, borderColor, 0.85);
      g.strokeRect(left, top, size, size);
    }
  }

  private drawFlameVent(trap: TrapInstance): void {
    const g = this.gfx;
    const x = trap.x;
    const y = trap.y;
    const half = FLAME_HALF;
    const size = half * 2;
    const left = x - half;
    const top = y - half;

    // Charred iron grate housing
    g.fillStyle(0x160f16, 0.94);
    g.fillRect(left, top, size, size);

    // Horizontal vent slats
    g.fillStyle(0x09060b, 1);
    for (let s = -16; s <= 16; s += 8) {
      g.fillRect(left + 5, y + s - 2, size - 10, 4);
    }

    if (trap.phase === 'idle') {
      g.lineStyle(1.5, 0x5c3c24, 0.8);
      g.strokeRect(left, top, size, size);
      // Subtle ember glow in core
      g.fillStyle(0x992b11, 0.25 + 0.1 * Math.sin(this.animTimeMs * 0.005 + x));
      g.fillCircle(x, y, 10);
    } else if (trap.phase === 'telegraph') {
      const progress = 1 - Math.max(0, trap.timerMs) / FLAME_TELEGRAPH_MS;
      const pulse = 0.5 + 0.5 * Math.sin(this.animTimeMs * 0.028);
      g.fillStyle(0xff5500, 0.25 + progress * 0.45);
      g.fillRect(left + 3, top + 3, size - 6, size - 6);
      g.lineStyle(2.5, 0xffaa22, 0.65 + pulse * 0.35);
      g.strokeRect(left, top, size, size);
      g.lineStyle(2, 0xff6a00, 0.35 + progress * 0.5);
      g.strokeCircle(x, y, 12 + progress * 22);
    } else {
      // Active roaring flame jet
      const flicker = Math.sin(this.animTimeMs * 0.04 + x * 0.1);
      const flicker2 = Math.cos(this.animTimeMs * 0.055 + y * 0.1);
      g.lineStyle(2, 0xff9500, 0.95);
      g.strokeRect(left, top, size, size);

      // Outer crimson-orange heat aura
      g.fillStyle(0xd94526, 0.42);
      g.fillCircle(x + flicker * 2, y + flicker2 * 2, 34 + flicker * 3);

      // Mid orange flame body
      g.fillStyle(0xff8c2b, 0.72);
      g.fillCircle(x - flicker * 2, y - 2, 24 + flicker2 * 3);

      // Inner golden-yellow core
      g.fillStyle(0xffe885, 0.88);
      g.fillCircle(x + flicker * 1.5, y - 3, 13 + flicker * 2);

      // Flame tongues
      g.fillStyle(0xffaa22, 0.75);
      g.fillTriangle(x - 16, y + 6, x - 4, y + 6, x - 10 + flicker * 3, y - 24);
      g.fillTriangle(x + 4, y + 6, x + 16, y + 6, x + 10 - flicker * 3, y - 22);
      g.fillStyle(0xffe885, 0.85);
      g.fillTriangle(x - 8, y + 4, x + 8, y + 4, x + flicker2 * 3, y - 28);
    }
  }

  private drawCurseRune(trap: TrapInstance): void {
    const g = this.gfx;
    const x = trap.x;
    const y = trap.y;
    const r = CURSE_RADIUS;

    if (trap.phase === 'idle' || trap.phase === 'cooldown') {
      const alpha = trap.phase === 'cooldown' ? 0.25 : 0.55;
      g.lineStyle(1.5, 0x6e358f, alpha);
      g.strokeCircle(x, y, r);
      g.strokeCircle(x, y, r * 0.62);
      // Simple cross-rune carving
      g.lineBetween(x - r * 0.45, y, x + r * 0.45, y);
      g.lineBetween(x, y - r * 0.45, x, y + r * 0.45);
      return;
    }

    if (trap.phase === 'telegraph') {
      const progress = 1 - Math.max(0, trap.timerMs) / CURSE_TELEGRAPH_MS;
      const inwardR = r * (1 - progress * 0.75);

      g.fillStyle(0x7a1c8c, 0.14 + progress * 0.22);
      g.fillCircle(x, y, r);

      g.lineStyle(2, 0xd43dff, 0.65 + progress * 0.35);
      g.strokeCircle(x, y, r);

      // Inward-filling telegraph ring
      g.lineStyle(2.5, 0xff2950, 0.85);
      g.strokeCircle(x, y, inwardR);

      g.lineStyle(1.5, 0xff55b8, 0.6 + progress * 0.35);
      g.lineBetween(x - r * 0.6, y, x + r * 0.6, y);
      g.lineBetween(x, y - r * 0.6, x, y + r * 0.6);
      return;
    }

    // Active curse rune field
    const pulse = 0.5 + 0.5 * Math.sin(this.animTimeMs * 0.018);
    g.fillStyle(0x6b1485, 0.3 + pulse * 0.14);
    g.fillCircle(x, y, r);

    g.fillStyle(0xc92842, 0.16 + pulse * 0.1);
    g.fillCircle(x, y, r * 0.65);

    g.lineStyle(2.5, 0xe04bff, 0.8 + pulse * 0.2);
    g.strokeCircle(x, y, r);

    g.lineStyle(1.5, 0xff2950, 0.75);
    g.strokeCircle(x, y, r * 0.62);

    // Rotating diagonal sigil cross
    const ang = this.animTimeMs * 0.002;
    const cos = Math.cos(ang) * r * 0.7;
    const sin = Math.sin(ang) * r * 0.7;
    g.lineStyle(1.5, 0xf2a6ff, 0.7);
    g.lineBetween(x - cos, y - sin, x + cos, y + sin);
    g.lineBetween(x + sin, y - cos, x - sin, y + cos);
  }
}
