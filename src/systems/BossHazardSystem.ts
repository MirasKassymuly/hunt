import Phaser from 'phaser';
import type { Player } from '../entities/Player';

export type BossHazardKind = 'bell_ring' | 'consecration' | 'fire_patch' | 'blood_ring';

interface BossHazardSlot {
  active: boolean;
  kind: BossHazardKind;
  x: number;
  y: number;
  radius: number;
  startRadius: number;
  maxRadius: number;
  expandSpeed: number;
  damage: number;
  tickDamage: number;
  telegraphMs: number;
  lingerMs: number;
  shrinkDurationMs: number;
  elapsedMs: number;
  tickTimerMs: number;
  bursted: boolean;
  hitPlayer: boolean;
  phase: number;
}

const DEFAULT_POOL_SIZE = 28;
const BELL_RING_START_RADIUS = 30;
const BELL_RING_RIM_THICKNESS = 22;
const BELL_RING_HIT_HALF_WIDTH = 13;
const CONSECRATION_TICK_MS = 450;
const FIRE_PATCH_TICK_MS = 400;
const BLOOD_RING_TELEGRAPH_MS = 900;
const BLOOD_RING_OUTSIDE_TICK_MS = 420;

/**
 * Zero-GC pooled ground hazard renderer & damage evaluator for Boss encounters
 * (Bell Warden rings/consecrations, Crimson Stag fire trails & shrinking blood ring).
 * Batch-renders all 28 slots onto a single Graphics object at depth = 3.
 */
export class BossHazardSystem {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly slots: BossHazardSlot[] = [];
  private elapsedSec = 0;

  constructor(scene: Phaser.Scene, maxSlots = DEFAULT_POOL_SIZE) {
    this.gfx = scene.add.graphics().setDepth(3);

    const count = Math.max(1, maxSlots);
    for (let i = 0; i < count; i++) {
      this.slots.push({
        active: false,
        kind: 'fire_patch',
        x: 0,
        y: 0,
        radius: 0,
        startRadius: 0,
        maxRadius: 0,
        expandSpeed: 0,
        damage: 0,
        tickDamage: 0,
        telegraphMs: 0,
        lingerMs: 0,
        shrinkDurationMs: 0,
        elapsedMs: 0,
        tickTimerMs: 0,
        bursted: false,
        hitPlayer: false,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public get activeCount(): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].active) count++;
    }
    return count;
  }

  /**
   * Expanding hollow bronze-gold shockwave ring.
   * Radius grows from 30 to maxRadius; rim thickness is 22px.
   * Hits the player at most once when |dist - r| <= 13 (dashable!).
   */
  public spawnBellRing(
    x: number,
    y: number,
    maxRadius: number,
    expandSpeed: number,
    damage: number
  ): void {
    const slot = this.acquireSlot(false);
    slot.active = true;
    slot.kind = 'bell_ring';
    slot.x = x;
    slot.y = y;
    slot.radius = BELL_RING_START_RADIUS;
    slot.startRadius = BELL_RING_START_RADIUS;
    slot.maxRadius = Math.max(BELL_RING_START_RADIUS + 10, maxRadius);
    slot.expandSpeed = Math.max(10, expandSpeed);
    slot.damage = damage;
    slot.tickDamage = 0;
    slot.telegraphMs = 0;
    slot.lingerMs = 0;
    slot.shrinkDurationMs = 0;
    slot.elapsedMs = 0;
    slot.tickTimerMs = 0;
    slot.bursted = false;
    slot.hitPlayer = false;
    slot.phase = Math.random() * Math.PI * 2;
  }

  /**
   * Telegraphed bronze-crimson ground consecration:
   * 1) telegraphMs warning circle
   * 2) burstDamage explosion if player is inside
   * 3) lingerMs cursed ground patch ticking tickDamage + 25% slow every 450ms
   */
  public spawnConsecration(
    x: number,
    y: number,
    radius: number,
    telegraphMs: number,
    burstDamage: number,
    lingerMs = 3200,
    tickDamage = 7
  ): void {
    const slot = this.acquireSlot(false);
    slot.active = true;
    slot.kind = 'consecration';
    slot.x = x;
    slot.y = y;
    slot.radius = Math.max(12, radius);
    slot.startRadius = slot.radius;
    slot.maxRadius = slot.radius;
    slot.expandSpeed = 0;
    slot.damage = burstDamage;
    slot.tickDamage = tickDamage;
    slot.telegraphMs = Math.max(100, telegraphMs);
    slot.lingerMs = Math.max(0, lingerMs);
    slot.shrinkDurationMs = 0;
    slot.elapsedMs = 0;
    slot.tickTimerMs = 0;
    slot.bursted = false;
    slot.hitPlayer = false;
    slot.phase = Math.random() * Math.PI * 2;
  }

  /**
   * Burning crimson-orange fire patch dropped during Crimson Stag charge.
   * Ticks tickDamage every 400ms while player stands inside.
   */
  public spawnFirePatch(
    x: number,
    y: number,
    radius = 34,
    durationMs = 4500,
    tickDamage = 8
  ): void {
    const slot = this.acquireSlot(false);
    slot.active = true;
    slot.kind = 'fire_patch';
    slot.x = x;
    slot.y = y;
    slot.radius = Math.max(10, radius);
    slot.startRadius = slot.radius;
    slot.maxRadius = slot.radius;
    slot.expandSpeed = 0;
    slot.damage = 0;
    slot.tickDamage = tickDamage;
    slot.telegraphMs = 0;
    slot.lingerMs = Math.max(200, durationMs);
    slot.shrinkDurationMs = 0;
    slot.elapsedMs = 0;
    slot.tickTimerMs = 120;
    slot.bursted = false;
    slot.hitPlayer = false;
    slot.phase = Math.random() * Math.PI * 2;
  }

  /**
   * Shrinking crimson arena perimeter for Crimson Stag Phase 3.
   * 900ms warning telegraph -> shrinks from startRadius to endRadius -> holds holdMs.
   * Deals outsideTickDmg every 420ms whenever player is outside dist > currentRadius.
   */
  public spawnBloodRing(
    x: number,
    y: number,
    startRadius = 470,
    endRadius = 255,
    shrinkDurationMs = 8000,
    holdMs = 5000,
    outsideTickDmg = 9
  ): void {
    const slot = this.acquireSlot(true);
    slot.active = true;
    slot.kind = 'blood_ring';
    slot.x = x;
    slot.y = y;
    slot.radius = startRadius;
    slot.startRadius = startRadius;
    slot.maxRadius = Math.min(startRadius, endRadius);
    slot.expandSpeed = 0;
    slot.damage = 0;
    slot.tickDamage = outsideTickDmg;
    slot.telegraphMs = BLOOD_RING_TELEGRAPH_MS;
    slot.shrinkDurationMs = Math.max(500, shrinkDurationMs);
    slot.lingerMs = Math.max(0, holdMs);
    slot.elapsedMs = 0;
    slot.tickTimerMs = 0;
    slot.bursted = false;
    slot.hitPlayer = false;
    slot.phase = Math.random() * Math.PI * 2;
  }

  public clearAll(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
    }
    if (this.gfx.scene) {
      this.gfx.clear();
    }
  }

  public update(
    delta: number,
    player: Player,
    onPlayerHit: (dmg: number, fromX: number, fromY: number) => void,
    onBurstFx?: (x: number, y: number, radius: number, color: number) => void
  ): void {
    if (!this.gfx.scene) return;

    const dt = delta / 1000;
    this.elapsedSec += dt;
    this.gfx.clear();

    const px = player.sprite.x;
    const py = player.sprite.y;
    const playerAlive = !player.isDead;

    for (let i = 0; i < this.slots.length; i++) {
      const z = this.slots[i];
      if (!z.active) continue;

      switch (z.kind) {
        case 'bell_ring':
          this.updateBellRing(z, delta, dt, px, py, playerAlive, player, onPlayerHit);
          break;
        case 'consecration':
          this.updateConsecration(z, delta, px, py, playerAlive, player, onPlayerHit, onBurstFx);
          break;
        case 'fire_patch':
          this.updateFirePatch(z, delta, px, py, playerAlive, onPlayerHit);
          break;
        case 'blood_ring':
          this.updateBloodRing(z, delta, px, py, playerAlive, onPlayerHit, onBurstFx);
          break;
      }
    }
  }

  public destroy(): void {
    if (this.gfx.scene) {
      this.gfx.destroy();
    }
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
    }
  }

  private updateBellRing(
    z: BossHazardSlot,
    delta: number,
    dt: number,
    px: number,
    py: number,
    playerAlive: boolean,
    player: Player,
    onPlayerHit: (dmg: number, fromX: number, fromY: number) => void
  ): void {
    z.elapsedMs += delta;
    z.radius += z.expandSpeed * dt;

    if (z.radius >= z.maxRadius) {
      z.active = false;
      return;
    }

    if (!z.hitPlayer && playerAlive && !player.invulnerable) {
      const dx = px - z.x;
      const dy = py - z.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(dist - z.radius) <= BELL_RING_HIT_HALF_WIDTH) {
        z.hitPlayer = true;
        onPlayerHit(z.damage, z.x, z.y);
      }
    }

    const span = Math.max(1, z.maxRadius - z.startRadius);
    const progress = (z.radius - z.startRadius) / span;
    const fade = progress > 0.82 ? Math.max(0, 1 - (progress - 0.82) / 0.18) : 1;
    const halfRim = BELL_RING_RIM_THICKNESS * 0.5;

    // Hollow bronze-gold wave ring (22px rim)
    this.gfx.lineStyle(BELL_RING_RIM_THICKNESS, 0xb86d1f, 0.26 * fade);
    this.gfx.strokeCircle(z.x, z.y, z.radius);

    this.gfx.lineStyle(8, 0xf2a63a, 0.72 * fade);
    this.gfx.strokeCircle(z.x, z.y, z.radius);

    this.gfx.lineStyle(2, 0xffe89e, 0.94 * fade);
    this.gfx.strokeCircle(z.x, z.y, z.radius + halfRim - 2);

    if (z.radius > halfRim + 2) {
      this.gfx.lineStyle(2, 0xffc857, 0.75 * fade);
      this.gfx.strokeCircle(z.x, z.y, z.radius - halfRim + 2);
    }
  }

  private updateConsecration(
    z: BossHazardSlot,
    delta: number,
    px: number,
    py: number,
    playerAlive: boolean,
    player: Player,
    onPlayerHit: (dmg: number, fromX: number, fromY: number) => void,
    onBurstFx?: (x: number, y: number, radius: number, color: number) => void
  ): void {
    z.elapsedMs += delta;

    if (!z.bursted) {
      if (z.elapsedMs >= z.telegraphMs) {
        z.bursted = true;
        z.elapsedMs = 0;
        z.tickTimerMs = CONSECRATION_TICK_MS;

        onBurstFx?.(z.x, z.y, z.radius, 0xff6b2b);

        if (playerAlive) {
          const dx = px - z.x;
          const dy = py - z.y;
          if (dx * dx + dy * dy <= z.radius * z.radius) {
            if (!player.invulnerable) {
              player.applyHazardSlow(0.75, 500);
            }
            onPlayerHit(z.damage, z.x, z.y);
          }
        }

        if (z.lingerMs <= 0) {
          z.active = false;
          return;
        }
      } else {
        // Telegraph bronze-crimson warning circle
        const t = Phaser.Math.Clamp(z.elapsedMs / z.telegraphMs, 0, 1);
        const innerR = z.radius * (0.18 + t * 0.82);
        const pulse = 0.55 + Math.sin(this.elapsedSec * 14 + z.phase) * 0.2;

        this.gfx.fillStyle(0x7a1622, 0.14 + t * 0.18);
        this.gfx.fillCircle(z.x, z.y, z.radius);

        this.gfx.fillStyle(0xd94b26, 0.14 + t * 0.26);
        this.gfx.fillCircle(z.x, z.y, innerR);

        this.gfx.lineStyle(2.5, 0xffa640, 0.72 + t * 0.28);
        this.gfx.strokeCircle(z.x, z.y, z.radius);

        this.gfx.lineStyle(1.5, 0xff3b4e, Math.min(1, pulse + t * 0.25));
        this.gfx.strokeCircle(z.x, z.y, innerR);

        // Sacred sigil cross inside telegraph
        const arm = z.radius * 0.58;
        this.gfx.lineStyle(1.5, 0xffd166, 0.32 + t * 0.45);
        this.gfx.beginPath();
        this.gfx.moveTo(z.x - arm, z.y);
        this.gfx.lineTo(z.x + arm, z.y);
        this.gfx.moveTo(z.x, z.y - arm);
        this.gfx.lineTo(z.x, z.y + arm);
        this.gfx.strokePath();
        return;
      }
    }

    // Lingering cursed consecration patch
    if (z.elapsedMs >= z.lingerMs) {
      z.active = false;
      return;
    }

    if (z.tickTimerMs > 0) {
      z.tickTimerMs = Math.max(0, z.tickTimerMs - delta);
    }

    if (playerAlive && z.tickTimerMs <= 0) {
      const dx = px - z.x;
      const dy = py - z.y;
      if (dx * dx + dy * dy <= z.radius * z.radius) {
        z.tickTimerMs = CONSECRATION_TICK_MS;
        if (!player.invulnerable) {
          player.applyHazardSlow(0.75, 500);
        }
        onPlayerHit(z.tickDamage, z.x, z.y);
      }
    }

    const remainingMs = z.lingerMs - z.elapsedMs;
    const fade = remainingMs < 650 ? remainingMs / 650 : 1;
    const r = z.radius * (1 + Math.sin(this.elapsedSec * 5.5 + z.phase) * 0.03);

    this.gfx.fillStyle(0x6b121c, 0.3 * fade);
    this.gfx.fillCircle(z.x, z.y, r);
    this.gfx.fillStyle(0xc85a1e, 0.2 * fade);
    this.gfx.fillCircle(z.x, z.y, r * 0.72);
    this.gfx.lineStyle(2, 0xff8c3a, 0.7 * fade);
    this.gfx.strokeCircle(z.x, z.y, r);
    this.gfx.lineStyle(1.5, 0xff2e4c, 0.52 * fade);
    this.gfx.strokeCircle(z.x, z.y, r * 0.5);

    // Drifting consecrated embers
    const a1 = this.elapsedSec * 2.4 + z.phase;
    this.gfx.fillStyle(0xffd166, 0.65 * fade);
    this.gfx.fillCircle(z.x + Math.cos(a1) * r * 0.45, z.y + Math.sin(a1 * 1.3) * r * 0.4, 2.6);
    const a2 = this.elapsedSec * 1.9 + z.phase + 2.8;
    this.gfx.fillStyle(0xff4d4d, 0.6 * fade);
    this.gfx.fillCircle(z.x + Math.cos(a2 * 1.2) * r * 0.34, z.y + Math.sin(a2) * r * 0.36, 2.2);
  }

  private updateFirePatch(
    z: BossHazardSlot,
    delta: number,
    px: number,
    py: number,
    playerAlive: boolean,
    onPlayerHit: (dmg: number, fromX: number, fromY: number) => void
  ): void {
    z.elapsedMs += delta;
    if (z.elapsedMs >= z.lingerMs) {
      z.active = false;
      return;
    }

    if (z.tickTimerMs > 0) {
      z.tickTimerMs = Math.max(0, z.tickTimerMs - delta);
    }

    if (playerAlive && z.tickTimerMs <= 0) {
      const dx = px - z.x;
      const dy = py - z.y;
      if (dx * dx + dy * dy <= z.radius * z.radius) {
        z.tickTimerMs = FIRE_PATCH_TICK_MS;
        onPlayerHit(z.tickDamage, z.x, z.y);
      }
    }

    const remainingMs = z.lingerMs - z.elapsedMs;
    const fade = remainingMs < 600 ? remainingMs / 600 : 1;
    const r = z.radius * (1 + Math.sin(this.elapsedSec * 12 + z.phase) * 0.06);

    this.gfx.fillStyle(0x9e1522, 0.34 * fade);
    this.gfx.fillCircle(z.x, z.y, r);
    this.gfx.fillStyle(0xff4d1a, 0.3 * fade);
    this.gfx.fillCircle(z.x, z.y, r * 0.7);
    this.gfx.fillStyle(0xffb703, 0.28 * fade);
    this.gfx.fillCircle(z.x, z.y, r * 0.38);
    this.gfx.lineStyle(2, 0xff6b2b, 0.78 * fade);
    this.gfx.strokeCircle(z.x, z.y, r);

    // Flickering flame tongues
    const f1 = this.elapsedSec * 6.2 + z.phase;
    this.gfx.fillStyle(0xffe066, 0.75 * fade);
    this.gfx.fillCircle(z.x + Math.cos(f1) * r * 0.42, z.y + Math.sin(f1 * 1.4) * r * 0.36, 3);
    const f2 = this.elapsedSec * 5.1 + z.phase + 2.3;
    this.gfx.fillStyle(0xff6b2b, 0.7 * fade);
    this.gfx.fillCircle(z.x + Math.cos(f2 * 1.3) * r * 0.3, z.y + Math.sin(f2) * r * 0.42, 2.4);
  }

  private updateBloodRing(
    z: BossHazardSlot,
    delta: number,
    px: number,
    py: number,
    playerAlive: boolean,
    onPlayerHit: (dmg: number, fromX: number, fromY: number) => void,
    onBurstFx?: (x: number, y: number, radius: number, color: number) => void
  ): void {
    z.elapsedMs += delta;
    const totalDuration = z.telegraphMs + z.shrinkDurationMs + z.lingerMs;
    if (z.elapsedMs >= totalDuration) {
      z.active = false;
      return;
    }

    // Phase 1: 900ms warning telegraph (no damage yet)
    if (z.elapsedMs < z.telegraphMs) {
      z.radius = z.startRadius;
      const t = z.elapsedMs / z.telegraphMs;
      const pulse = 0.32 + Math.sin(this.elapsedSec * 16) * 0.2 + t * 0.35;

      this.gfx.lineStyle(18, 0x8a0a22, 0.18 * pulse);
      this.gfx.strokeCircle(z.x, z.y, z.radius + 9);
      this.gfx.lineStyle(3, 0xff3b5c, Math.min(1, pulse + 0.18));
      this.gfx.strokeCircle(z.x, z.y, z.radius);

      // Subtle preview of final contracted perimeter
      this.gfx.lineStyle(1.5, 0xff1f4b, 0.2 + t * 0.14);
      this.gfx.strokeCircle(z.x, z.y, z.maxRadius);
      return;
    }

    if (!z.bursted) {
      z.bursted = true;
      onBurstFx?.(z.x, z.y, z.startRadius, 0xff1f4b);
    }

    // Phase 2 & 3: smooth shrink -> hold
    const activeMs = z.elapsedMs - z.telegraphMs;
    const shrinkT = Phaser.Math.Clamp(activeMs / z.shrinkDurationMs, 0, 1);
    z.radius = Phaser.Math.Linear(z.startRadius, z.maxRadius, shrinkT);

    if (z.tickTimerMs > 0) {
      z.tickTimerMs = Math.max(0, z.tickTimerMs - delta);
    }

    if (playerAlive && z.tickTimerMs <= 0) {
      const dx = px - z.x;
      const dy = py - z.y;
      if (dx * dx + dy * dy > z.radius * z.radius) {
        z.tickTimerMs = BLOOD_RING_OUTSIDE_TICK_MS;
        // Pass a source point slightly outside the player so knockback nudges them inward toward safety
        const outAngle = Math.atan2(dy, dx);
        onPlayerHit(
          z.tickDamage,
          px + Math.cos(outAngle) * 40,
          py + Math.sin(outAngle) * 40
        );
      }
    }

    const remainingMs = totalDuration - z.elapsedMs;
    const fade = remainingMs < 700 ? remainingMs / 700 : 1;

    // Outer crimson danger band
    this.gfx.lineStyle(28, 0x6e0619, 0.28 * fade);
    this.gfx.strokeCircle(z.x, z.y, z.radius + 14);

    // Blazing crimson perimeter wall
    this.gfx.lineStyle(8, 0xd9163a, 0.72 * fade);
    this.gfx.strokeCircle(z.x, z.y, z.radius + 2);

    // Crisp inner boundary line
    this.gfx.lineStyle(2.5, 0xff5c7c, 0.96 * fade);
    this.gfx.strokeCircle(z.x, z.y, z.radius);

    // Rotating inward crimson barbs so the live perimeter is immediately readable
    const barbCount = 16;
    const rot = this.elapsedSec * 0.45 + z.phase;
    this.gfx.lineStyle(2, 0xff4769, 0.75 * fade);
    this.gfx.beginPath();
    for (let i = 0; i < barbCount; i++) {
      const a = rot + (i * Math.PI * 2) / barbCount;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      this.gfx.moveTo(z.x + cosA * (z.radius + 10), z.y + sinA * (z.radius + 10));
      this.gfx.lineTo(z.x + cosA * (z.radius - 8), z.y + sinA * (z.radius - 8));
    }
    this.gfx.strokePath();

    // Faint inner final-radius guide while still shrinking
    if (shrinkT < 1) {
      this.gfx.lineStyle(1, 0xff3b5c, 0.22 * fade);
      this.gfx.strokeCircle(z.x, z.y, z.maxRadius);
    }
  }

  private acquireSlot(isBloodRing: boolean): BossHazardSlot {
    // Reuse existing blood_ring if one is already active to avoid stacked arena perimeters
    if (isBloodRing) {
      for (let i = 0; i < this.slots.length; i++) {
        const s = this.slots[i];
        if (s.active && s.kind === 'blood_ring') return s;
      }
    }

    // Prefer an inactive slot
    for (let i = 0; i < this.slots.length; i++) {
      if (!this.slots[i].active) return this.slots[i];
    }

    // Pool full: recycle the oldest non-blood_ring slot so an active blood ring is preserved
    let oldest = this.slots[0];
    let bestAge = -1;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!isBloodRing && s.kind === 'blood_ring') continue;
      if (s.elapsedMs > bestAge) {
        bestAge = s.elapsedMs;
        oldest = s;
      }
    }
    return oldest;
  }
}
