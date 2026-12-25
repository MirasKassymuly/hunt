import Phaser from 'phaser';
import { ENEMY_REGISTRY, type EnemyDefinition, type EnemyId } from '../config/Enemies';
import { soundFX } from '../assets/SoundFX';

export interface BossHudInfo {
  name: string;
  hp: number;
  maxHp: number;
  onScreen: boolean;
  angleFromPlayer: number;
}

export interface PooledEnemy extends Phaser.Physics.Arcade.Sprite {
  enemyId: EnemyId;
  def: EnemyDefinition;
  hp: number;
  maxHp: number;
  contactDamage: number;
  knockVx: number;
  knockVy: number;
  flashMs: number;
  slowMs: number;
  slowFactor: number;
  acidMs: number;
  acidVulnMult: number;
  aiTickOffset: number;
  actionTimerMs: number;
  // Special behavior states
  behaviorPhase: 'chase' | 'windup' | 'lunge';
  phaseTimerMs: number;
  targetX: number;
  targetY: number;
  shadow: Phaser.GameObjects.Image;
  telegraphCircle?: Phaser.GameObjects.Arc;
}

export interface EnemyUpdateCallbacks {
  onEnemyShoot: (x: number, y: number, angle: number, speed: number, damage: number) => void;
  onBossSlam: (x: number, y: number, radius: number, damage: number) => void;
}

/**
 * Zero-GC Object Pool for enemies with distinct AI behaviors:
 * - Slime: steady melee shambler
 * - Bloodthirsty Rabbit: fast hunter with periodic speed lunges
 * - Spitting Llama: kiting ranged mob that telegraphs and fires toxic spit
 * - Giant Skeleton Hand: elite boss with crimson-telegraphed slam-lunge
 */
export class EnemyPool {
  public readonly group: Phaser.Physics.Arcade.Group;
  private readonly scene: Phaser.Scene;
  private readonly hpBarsGfx: Phaser.GameObjects.Graphics;
  private readonly inactive: PooledEnemy[] = [];
  private readonly active: PooledEnemy[] = [];
  private frameCounter = 0;

  constructor(scene: Phaser.Scene, poolSize = 160) {
    this.scene = scene;
    this.group = scene.physics.add.group({ runChildUpdate: false });
    this.hpBarsGfx = scene.add.graphics().setDepth(17);

    for (let i = 0; i < poolSize; i++) {
      const shadow = scene.add.image(0, 0, 'shadow_small').setDepth(4).setVisible(false);
      const sprite = scene.physics.add.sprite(0, 0, 'slime_0') as PooledEnemy;
      sprite.shadow = shadow;
      sprite.enemyId = 'slime';
      sprite.def = ENEMY_REGISTRY.slime;
      sprite.aiTickOffset = i % 4;
      this.group.add(sprite);
      this.deactivate(sprite);
      this.inactive.push(sprite);
    }
  }

  public get activeCount(): number {
    return this.active.length;
  }

  public spawn(
    id: EnemyId,
    x: number,
    y: number,
    hpMultiplier = 1,
    damageMultiplier = 1
  ): PooledEnemy | null {
    const enemy = this.inactive.pop();
    if (!enemy) return null;

    const def = ENEMY_REGISTRY[id];
    enemy.enemyId = id;
    enemy.def = def;
    enemy.maxHp = Math.round(def.maxHp * hpMultiplier);
    enemy.hp = enemy.maxHp;
    enemy.contactDamage = Math.round(def.contactDamage * damageMultiplier);
    enemy.knockVx = 0;
    enemy.knockVy = 0;
    enemy.flashMs = 0;
    enemy.slowMs = 0;
    enemy.slowFactor = 1;
    enemy.acidMs = 0;
    enemy.acidVulnMult = 1;
    enemy.behaviorPhase = 'chase';
    enemy.phaseTimerMs = 0;
    enemy.actionTimerMs = def.attackCooldownMs
      ? Phaser.Math.Between(Math.floor(def.attackCooldownMs * 0.45), def.attackCooldownMs)
      : 1400;

    enemy.setTexture(def.textureBase);
    enemy.setPosition(x, y);
    enemy.setScale(1, 1);
    enemy.setAlpha(1);
    enemy.clearTint();
    enemy.setDepth(def.isBoss ? 12 : 8);
    enemy.setActive(true).setVisible(true);
    enemy.play(def.animKey, true);

    enemy.shadow.setTexture(def.shadowTexture);
    enemy.shadow.setPosition(x, y + def.shadowOffsetY);
    enemy.shadow.setVisible(true);

    const body = enemy.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
    body.setCollideWorldBounds(true);
    body.setCircle(def.hitboxRadius, def.hitboxOffsetX, def.hitboxOffsetY);

    if (def.isBoss) {
      soundFX.play('boss');
    }

    this.active.push(enemy);
    return enemy;
  }

  public applyDamage(
    enemy: PooledEnemy,
    amount: number,
    hitAngle: number,
    knockbackForce = 180
  ): boolean {
    if (!enemy.active) return false;

    enemy.hp -= amount;
    enemy.flashMs = 80;
    enemy.setTintFill(0xffffff);

    // Knockback scaled by enemy resistance
    const kb = knockbackForce * (1 - enemy.def.knockbackResist);
    if (kb > 4) {
      enemy.knockVx = Math.cos(hitAngle) * kb;
      enemy.knockVy = Math.sin(hitAngle) * kb;
    }

    // Impact squash & stretch
    if (!enemy.def.isBoss) {
      enemy.setScale(1.22, 0.8);
    } else {
      enemy.setScale(1.08, 0.93);
    }

    if (enemy.hp <= 0) {
      this.release(enemy);
      return true;
    }
    return false;
  }

  public release(enemy: PooledEnemy): void {
    const idx = this.active.indexOf(enemy);
    if (idx !== -1) {
      this.active.splice(idx, 1);
    }
    if (enemy.active) {
      this.deactivate(enemy);
      this.inactive.push(enemy);
    }
  }

  public applySlow(enemy: PooledEnemy, factor: number, durationMs: number): void {
    if (!enemy.active) return;
    // Bosses resist half of slow strength so they stay threatening
    const effective = enemy.def.isBoss ? 1 - (1 - factor) * 0.5 : factor;
    enemy.slowFactor = Math.min(enemy.slowFactor, effective);
    enemy.slowMs = Math.max(enemy.slowMs, durationMs);
  }

  public applyAcid(
    enemy: PooledEnemy,
    vulnMult: number,
    slowFactor: number,
    durationMs: number
  ): void {
    if (!enemy.active) return;
    enemy.acidVulnMult = Math.max(enemy.acidVulnMult, vulnMult);
    enemy.acidMs = Math.max(enemy.acidMs, durationMs);
    this.applySlow(enemy, slowFactor, durationMs);
  }

  public getEnemiesInRadius(x: number, y: number, radius: number): PooledEnemy[] {
    const res: PooledEnemy[] = [];
    const rSq = radius * radius;
    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rSq) {
        res.push(e);
      }
    }
    return res;
  }

  public getActiveEnemies(): readonly PooledEnemy[] {
    return this.active;
  }

  public findNearestEnemy(x: number, y: number, maxRange: number): PooledEnemy | null {
    let best: PooledEnemy | null = null;
    let bestDistSq = maxRange * maxRange;

    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  public getActiveBossInfo(
    camView: Phaser.Geom.Rectangle,
    playerX: number,
    playerY: number
  ): BossHudInfo | null {
    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (e.active && e.def.isBoss) {
        return {
          name: e.def.name,
          hp: Math.max(0, Math.ceil(e.hp)),
          maxHp: e.maxHp,
          onScreen: camView.contains(e.x, e.y),
          angleFromPlayer: Math.atan2(e.y - playerY, e.x - playerX),
        };
      }
    }
    return null;
  }

  public update(
    delta: number,
    playerX: number,
    playerY: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    this.frameCounter++;
    const dt = delta / 1000;
    const kbDecay = Math.exp(-10 * dt);

    for (let i = this.active.length - 1; i >= 0; i--) {
      const e = this.active[i];
      if (!e.active) {
        this.active.splice(i, 1);
        continue;
      }

      // White flash, acid corrosion & frost slow tint
      if (e.slowMs > 0) {
        e.slowMs = Math.max(0, e.slowMs - delta);
        if (e.slowMs === 0) {
          e.slowFactor = 1;
        }
      }
      if (e.acidMs > 0) {
        e.acidMs = Math.max(0, e.acidMs - delta);
        if (e.acidMs === 0) {
          e.acidVulnMult = 1;
        }
      }

      if (e.flashMs > 0) {
        e.flashMs -= delta;
        if (e.flashMs <= 0) {
          if (e.acidMs > 0) {
            e.setTint(0xa2ff54);
          } else if (e.slowMs > 0) {
            e.setTint(0x7ae7ff);
          } else {
            e.clearTint();
          }
        }
      } else if (e.acidMs > 0 && e.behaviorPhase === 'chase') {
        e.setTint(0xa2ff54);
      } else if (e.slowMs > 0 && e.behaviorPhase === 'chase') {
        e.setTint(0x7ae7ff);
      } else if (e.slowMs === 0 && e.acidMs === 0 && e.behaviorPhase === 'chase' && e.isTinted) {
        e.clearTint();
      }

      // Spring squash/stretch back to (1, 1)
      if (e.scaleX !== 1 || e.scaleY !== 1) {
        e.setScale(
          Phaser.Math.Linear(e.scaleX, 1, Math.min(1, dt * 14)),
          Phaser.Math.Linear(e.scaleY, 1, Math.min(1, dt * 14))
        );
      }

      // Knockback decay
      e.knockVx *= kbDecay;
      e.knockVy *= kbDecay;
      if (Math.abs(e.knockVx) < 3) e.knockVx = 0;
      if (Math.abs(e.knockVy) < 3) e.knockVy = 0;

      // Update enemy behavior
      switch (e.def.behavior) {
        case 'melee':
          this.updateMelee(e, playerX, playerY);
          break;
        case 'rusher':
          this.updateRusher(e, delta, playerX, playerY);
          break;
        case 'ranged':
          this.updateRanged(e, delta, playerX, playerY, callbacks);
          break;
        case 'boss_hand':
          this.updateBossHand(e, delta, playerX, playerY, callbacks);
          break;
      }

      // Face player & update grounded shadow
      e.setFlipX(playerX < e.x);
      e.shadow.setPosition(e.x, e.y + e.def.shadowOffsetY);
    }

    // Batch-draw crisp mini HP bars above damaged non-boss enemies on one Graphics object
    this.hpBarsGfx.clear();
    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active || e.def.isBoss || e.hp >= e.maxHp) continue;
      const ratio = Phaser.Math.Clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
      const bw = 24;
      const bx = e.x - bw / 2;
      const by = e.y - 20;
      this.hpBarsGfx.fillStyle(0x0c0914, 0.8);
      this.hpBarsGfx.fillRect(bx - 1, by - 1, bw + 2, 5);
      this.hpBarsGfx.fillStyle(ratio <= 0.35 ? 0xff4d6d : 0xe63946, 1);
      this.hpBarsGfx.fillRect(bx, by, Math.max(2, Math.round(bw * ratio)), 3);
    }
  }

  public destroy(): void {
    if (this.hpBarsGfx.scene) {
      this.hpBarsGfx.destroy();
    }
    for (const e of [...this.active, ...this.inactive]) {
      if (e.telegraphCircle?.scene) e.telegraphCircle.destroy();
      if (e.shadow?.scene) e.shadow.destroy();
    }
    this.active.length = 0;
    this.inactive.length = 0;
    if (this.group && this.group.children) {
      this.group.clear(true, true);
    }
  }

  private updateMelee(e: PooledEnemy, px: number, py: number): void {
    // Stagger heavy vector math across 4 frames for swarms
    if (this.frameCounter % 4 === e.aiTickOffset || e.knockVx !== 0 || e.knockVy !== 0) {
      const angle = Math.atan2(py - e.y, px - e.x);
      const spd = e.def.speed * e.slowFactor;
      e.setVelocity(
        Math.cos(angle) * spd + e.knockVx,
        Math.sin(angle) * spd + e.knockVy
      );
    }
  }

  private updateRusher(e: PooledEnemy, delta: number, px: number, py: number): void {
    e.actionTimerMs -= delta;

    if (e.behaviorPhase === 'lunge') {
      e.phaseTimerMs -= delta;
      const angle = Math.atan2(e.targetY - e.y, e.targetX - e.x);
      const lungeSpeed = e.def.speed * 1.65 * e.slowFactor;
      e.setVelocity(
        Math.cos(angle) * lungeSpeed + e.knockVx,
        Math.sin(angle) * lungeSpeed + e.knockVy
      );
      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.actionTimerMs = Phaser.Math.Between(1800, 2600);
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    const dist = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (e.actionTimerMs <= 0 && dist < 280) {
      e.behaviorPhase = 'lunge';
      e.phaseTimerMs = 340;
      e.targetX = px;
      e.targetY = py;
      if (e.flashMs <= 0) e.setTint(0xff6b7a);
      return;
    }

    if (this.frameCounter % 3 === e.aiTickOffset % 3 || e.knockVx !== 0 || e.knockVy !== 0) {
      const angle = Math.atan2(py - e.y, px - e.x);
      const spd = e.def.speed * e.slowFactor;
      e.setVelocity(
        Math.cos(angle) * spd + e.knockVx,
        Math.sin(angle) * spd + e.knockVy
      );
    }
  }

  private updateRanged(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const preferred = e.def.preferredRange ?? 250;

    if (e.behaviorPhase === 'windup') {
      // Brief telegraph puff before spitting
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx, e.knockVy);
      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.actionTimerMs = e.def.attackCooldownMs ?? 2200;
        if (e.flashMs <= 0) e.clearTint();
        e.setScale(1.2, 0.85);
        soundFX.play('spit', { volume: 0.75 });
        callbacks.onEnemyShoot(
          e.x + Math.cos(angle) * 14,
          e.y - 4 + Math.sin(angle) * 10,
          angle,
          e.def.projectileSpeed ?? 245,
          e.def.projectileDamage ?? 11
        );
      }
      return;
    }

    // Kiting movement
    let moveMult = 0;
    if (dist > preferred + 35) {
      moveMult = 1;
    } else if (dist < preferred - 95) {
      moveMult = -0.65;
    }
    const spd = e.def.speed * e.slowFactor;
    e.setVelocity(
      Math.cos(angle) * spd * moveMult + e.knockVx,
      Math.sin(angle) * spd * moveMult + e.knockVy
    );

    e.actionTimerMs -= delta;
    if (e.actionTimerMs <= 0 && dist < 390) {
      e.behaviorPhase = 'windup';
      e.phaseTimerMs = 340;
      if (e.flashMs <= 0) e.setTint(0xa8ff60);
    }
  }

  private updateBossHand(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    const angleToPlayer = Math.atan2(py - e.y, px - e.x);

    if (e.behaviorPhase === 'windup') {
      // Hover & telegraph crimson slam zone
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.4, e.knockVy * 0.4);
      if (e.telegraphCircle) {
        const progress = 1 - Math.max(0, e.phaseTimerMs) / 680;
        e.telegraphCircle.setScale(0.35 + progress * 0.65);
        e.telegraphCircle.setFillStyle(0xe63946, 0.14 + progress * 0.28);
      }

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'lunge';
        e.phaseTimerMs = 360;
        if (e.flashMs <= 0) e.setTint(0xff4d6d);
      }
      return;
    }

    if (e.behaviorPhase === 'lunge') {
      e.phaseTimerMs -= delta;
      const dx = e.targetX - e.x;
      const dy = e.targetY - e.y;
      const dist = Math.hypot(dx, dy);
      const lungeAngle = Math.atan2(dy, dx);
      const slamSpeed = 380 * e.slowFactor;

      if (dist > 18 && e.phaseTimerMs > 0) {
        e.setVelocity(Math.cos(lungeAngle) * slamSpeed, Math.sin(lungeAngle) * slamSpeed);
      } else {
        // Slam impact!
        e.setVelocity(0, 0);
        e.behaviorPhase = 'chase';
        e.actionTimerMs = e.def.attackCooldownMs ?? 3600;
        if (e.flashMs <= 0) e.clearTint();
        e.setScale(1.28, 0.78);
        e.telegraphCircle?.destroy();
        e.telegraphCircle = undefined;
        callbacks.onBossSlam(e.x, e.y, 76, Math.round(e.contactDamage * 1.25));
      }
      return;
    }

    // Relentless chase
    const spd = e.def.speed * e.slowFactor;
    e.setVelocity(
      Math.cos(angleToPlayer) * spd + e.knockVx,
      Math.sin(angleToPlayer) * spd + e.knockVy
    );

    e.actionTimerMs -= delta;
    const distToPlayer = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (e.actionTimerMs <= 0 && distToPlayer < 320) {
      e.behaviorPhase = 'windup';
      e.phaseTimerMs = 680;
      e.targetX = px;
      e.targetY = py;
      if (e.flashMs <= 0) e.setTint(0xd88cff);

      e.telegraphCircle?.destroy();
      e.telegraphCircle = this.scene.add
        .circle(px, py, 74, 0xe63946, 0.16)
        .setStrokeStyle(2, 0xff4d6d, 0.85)
        .setDepth(3);
    }
  }

  private deactivate(enemy: PooledEnemy): void {
    enemy.setActive(false).setVisible(false);
    enemy.anims.stop();
    enemy.shadow.setVisible(false);
    enemy.telegraphCircle?.destroy();
    enemy.telegraphCircle = undefined;
    enemy.knockVx = 0;
    enemy.knockVy = 0;
    enemy.flashMs = 0;
    enemy.slowMs = 0;
    enemy.slowFactor = 1;
    enemy.acidMs = 0;
    enemy.acidVulnMult = 1;
    const body = enemy.body as Phaser.Physics.Arcade.Body;
    body.stop();
    body.enable = false;
  }
}
