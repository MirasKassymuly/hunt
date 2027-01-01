import Phaser from 'phaser';
import type { Player } from '../entities/Player';
import type { DungeonMap } from './DungeonGenerator';

export interface ShrineHudInfo {
  x: number;
  y: number;
  onScreen: boolean;
  angleFromPlayer: number;
  channelRatio: number; // 0..1
}

export interface ShrineCallbacks {
  onShrineSpawn: (x: number, y: number) => void;
  onShrineActivate: (x: number, y: number, healAmount: number, shockwaveRadius: number) => void;
}

const FIRST_SPAWN_DELAY_MS = 48000;
const RESPAWN_COOLDOWN_MS = 68000;
const SHRINE_LIFETIME_MS = 38000;
const SANCTUARY_RADIUS = 58;
const CHANNEL_DURATION_MS = 2200;
const CHANNEL_DECAY_RATE = 0.45;
const SHOCKWAVE_RADIUS = 165;
const WORLD_INSET = 96;
const PILLAR_CLEARANCE = 88;
const SPAWN_MIN_DIST = 260;
const SPAWN_MAX_DIST = 440;
const SPAWN_ATTEMPTS = 16;

/**
 * Manages periodic Obsidian Reliquary healing shrines in the arena.
 * Zero-GC per frame: renders via a single pre-allocated Phaser Graphics object.
 */
export class HealingShrineSystem {
  private readonly worldBounds: Phaser.Geom.Rectangle;
  private readonly pillarPositions: ReadonlyArray<{ x: number; y: number }>;
  private readonly dungeon?: DungeonMap;
  private readonly gfx: Phaser.GameObjects.Graphics;

  private active = false;
  private shrineX = 0;
  private shrineY = 0;
  private spawnCooldownMs = FIRST_SPAWN_DELAY_MS;
  private lifeMs = 0;
  private channelMs = 0;
  private animMs = 0;

  constructor(
    scene: Phaser.Scene,
    worldBounds: Phaser.Geom.Rectangle,
    pillarPositions: ReadonlyArray<{ x: number; y: number }>,
    dungeon?: DungeonMap
  ) {
    this.worldBounds = worldBounds;
    this.pillarPositions = pillarPositions;
    this.dungeon = dungeon;
    this.gfx = scene.add.graphics().setDepth(4);
  }

  public update(delta: number, player: Player, callbacks: ShrineCallbacks): void {
    this.animMs += delta;

    if (!this.active) {
      this.spawnCooldownMs -= delta;
      if (this.spawnCooldownMs <= 0) {
        this.spawnShrine(player.sprite.x, player.sprite.y, callbacks);
      } else {
        return;
      }
    }

    this.lifeMs -= delta;
    if (this.lifeMs <= 0) {
      this.deactivate();
      return;
    }

    const dx = player.sprite.x - this.shrineX;
    const dy = player.sprite.y - this.shrineY;
    const inside = !player.isDead && dx * dx + dy * dy <= SANCTUARY_RADIUS * SANCTUARY_RADIUS;

    if (inside) {
      this.channelMs = Math.min(CHANNEL_DURATION_MS, this.channelMs + delta);
      if (this.channelMs >= CHANNEL_DURATION_MS) {
        const sx = this.shrineX;
        const sy = this.shrineY;
        const healAmount = Math.max(25, Math.round(player.maxHp * 0.28));
        this.deactivate();
        callbacks.onShrineActivate(sx, sy, healAmount, SHOCKWAVE_RADIUS);
        return;
      }
    } else if (this.channelMs > 0) {
      this.channelMs = Math.max(0, this.channelMs - delta * CHANNEL_DECAY_RATE);
    }

    this.drawShrine(inside);
  }

  public getActiveShrineInfo(
    camView: Phaser.Geom.Rectangle,
    playerX: number,
    playerY: number
  ): ShrineHudInfo | null {
    if (!this.active) return null;
    return {
      x: this.shrineX,
      y: this.shrineY,
      onScreen: camView.contains(this.shrineX, this.shrineY),
      angleFromPlayer: Math.atan2(this.shrineY - playerY, this.shrineX - playerX),
      channelRatio: Phaser.Math.Clamp(this.channelMs / CHANNEL_DURATION_MS, 0, 1),
    };
  }

  public destroy(): void {
    if (this.gfx.scene) {
      this.gfx.destroy();
    }
  }

  private spawnShrine(playerX: number, playerY: number, callbacks: ShrineCallbacks): void {
    const minX = this.worldBounds.x + WORLD_INSET;
    const maxX = Math.max(minX, this.worldBounds.right - WORLD_INSET);
    const minY = this.worldBounds.y + WORLD_INSET;
    const maxY = Math.max(minY, this.worldBounds.bottom - WORLD_INSET);
    const minPillarDistSq = PILLAR_CLEARANCE * PILLAR_CLEARANCE;

    let chosenX = Phaser.Math.Clamp(playerX + 300, minX, maxX);
    let chosenY = Phaser.Math.Clamp(playerY, minY, maxY);
    let bestClearanceSq = -1;

    for (let attempt = 0; attempt < SPAWN_ATTEMPTS; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = SPAWN_MIN_DIST + Math.random() * (SPAWN_MAX_DIST - SPAWN_MIN_DIST);
      const rawX = playerX + Math.cos(angle) * dist;
      const rawY = playerY + Math.sin(angle) * dist;

      const insideBounds = rawX >= minX && rawX <= maxX && rawY >= minY && rawY <= maxY;
      const cx = Phaser.Math.Clamp(rawX, minX, maxX);
      const cy = Phaser.Math.Clamp(rawY, minY, maxY);

      if (this.dungeon && !this.dungeon.isWalkableWorld(cx, cy, 42)) {
        continue;
      }

      let nearestPillarSq = Number.POSITIVE_INFINITY;
      for (let i = 0; i < this.pillarPositions.length; i++) {
        const p = this.pillarPositions[i];
        const pdx = cx - p.x;
        const pdy = cy - p.y;
        const dSq = pdx * pdx + pdy * pdy;
        if (dSq < nearestPillarSq) {
          nearestPillarSq = dSq;
        }
      }

      if (insideBounds && nearestPillarSq >= minPillarDistSq) {
        chosenX = cx;
        chosenY = cy;
        break;
      }

      if (nearestPillarSq > bestClearanceSq) {
        bestClearanceSq = nearestPillarSq;
        chosenX = cx;
        chosenY = cy;
      }
    }

    if (this.dungeon && !this.dungeon.isWalkableWorld(chosenX, chosenY, 42)) {
      const safe = this.dungeon.findNearestWalkable(chosenX, chosenY);
      chosenX = safe.x;
      chosenY = safe.y;
    }

    this.active = true;
    this.shrineX = chosenX;
    this.shrineY = chosenY;
    this.lifeMs = SHRINE_LIFETIME_MS;
    this.channelMs = 0;

    callbacks.onShrineSpawn(this.shrineX, this.shrineY);
  }

  private deactivate(): void {
    this.active = false;
    this.lifeMs = 0;
    this.channelMs = 0;
    this.spawnCooldownMs = RESPAWN_COOLDOWN_MS;
    this.gfx.clear();
  }

  private drawShrine(playerInside: boolean): void {
    const g = this.gfx;
    g.clear();

    const x = this.shrineX;
    const y = this.shrineY;
    const pulse = 0.5 + 0.5 * Math.sin(this.animMs * 0.005);
    const channelRatio = Phaser.Math.Clamp(this.channelMs / CHANNEL_DURATION_MS, 0, 1);

    let fadeAlpha = 1;
    if (this.lifeMs < 5000) {
      fadeAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.animMs * 0.018));
    }

    // Soft emerald sanctuary aura
    const auraAlpha = (playerInside ? 0.2 : 0.1 + pulse * 0.07) * fadeAlpha;
    g.fillStyle(0x52e59a, auraAlpha);
    g.fillCircle(x, y, SANCTUARY_RADIUS);

    // Obsidian Reliquary carved stone outer ring
    g.fillStyle(0x1b1526, 0.88 * fadeAlpha);
    g.fillCircle(x, y, 27);
    g.lineStyle(2.5, 0xd8a84e, 0.9 * fadeAlpha);
    g.strokeCircle(x, y, 27);
    g.lineStyle(1.5, 0xd8a84e, 0.45 * fadeAlpha);
    g.strokeCircle(x, y, 20);

    // Pulsing emerald runic outer circle
    g.lineStyle(2.5, 0x52e59a, (0.55 + pulse * 0.35) * fadeAlpha);
    g.strokeCircle(x, y, SANCTUARY_RADIUS);

    // Subtle rotating cardinal/ordinal rune ticks around the sanctuary ring
    const rot = this.animMs * 0.0007;
    g.lineStyle(1.5, 0x52e59a, (0.45 + pulse * 0.3) * fadeAlpha);
    for (let i = 0; i < 8; i++) {
      const a = rot + (i * Math.PI) / 4;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      g.lineBetween(
        x + cos * (SANCTUARY_RADIUS - 7),
        y + sin * (SANCTUARY_RADIUS - 7),
        x + cos * (SANCTUARY_RADIUS + 3),
        y + sin * (SANCTUARY_RADIUS + 3)
      );
    }

    // Inner diamond glyph + emerald healing cross
    const d = 13 + pulse * 1.5;
    g.lineStyle(2, 0xd8a84e, 0.85 * fadeAlpha);
    g.beginPath();
    g.moveTo(x, y - d);
    g.lineTo(x + d, y);
    g.lineTo(x, y + d);
    g.lineTo(x - d, y);
    g.closePath();
    g.strokePath();

    const crossArm = 7 + pulse * 1.2;
    g.lineStyle(3, 0x52e59a, (0.8 + pulse * 0.2) * fadeAlpha);
    g.lineBetween(x - crossArm, y, x + crossArm, y);
    g.lineBetween(x, y - crossArm, x, y + crossArm);

    // Channeling progress arc (emerald-gold glow around the sanctuary perimeter)
    if (channelRatio > 0) {
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + Math.PI * 2 * channelRatio;

      g.lineStyle(7, 0x52e59a, 0.35 * fadeAlpha);
      g.beginPath();
      g.arc(x, y, SANCTUARY_RADIUS, startAngle, endAngle, false);
      g.strokePath();

      g.lineStyle(3.5, 0xf2d16b, 0.95 * fadeAlpha);
      g.beginPath();
      g.arc(x, y, SANCTUARY_RADIUS, startAngle, endAngle, false);
      g.strokePath();
    }
  }
}
