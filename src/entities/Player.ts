import Phaser from 'phaser';
import {
  HERO_CLASSES,
  getHeroStyle,
  type HeroClassDefinition,
  type HeroClassId,
  type WeaponStyleDefinition,
} from '../config/Classes';
import type { ClassMasteryBonuses, ComputedMetaBonuses } from '../state/MetaProgression';
import { touchInput } from '../state/TouchInput';
import { soundFX } from '../assets/SoundFX';
import type { BossHudInfo } from '../systems/EnemyPool';
import type { ShrineHudInfo } from '../systems/HealingShrineSystem';
import type { UltimateHudSnapshot } from '../systems/UltimateSystem';
import type { ActiveSpellHudItem } from '../systems/WeaponSystem';

export type AimMode = 'manual' | 'auto';

export interface ClassStatusHudBadge {
  text: string;
  color: string;
  borderColor: number;
}

export interface PlayerHudSnapshot {
  heroName: string;
  styleName: string;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  kills: number;
  gold: number;
  elapsedSec: number;
  aimMode: AimMode;
  dashCooldownRatio: number;
  isDashing: boolean;
  muted: boolean;
  paused: boolean;
  boss: BossHudInfo | null;
  spells: ActiveSpellHudItem[];
  ultimate: UltimateHudSnapshot;
  classStatus: ClassStatusHudBadge | null;
  flaskCharges: number;
  maxFlaskCharges: number;
  flaskKillProgress: number;
  flaskKillsPerCharge: number;
  shrine: ShrineHudInfo | null;
  difficultyLabel: string;
  difficultyColor: string;
  playerX: number;
  playerY: number;
}

export class Player {
  public readonly sprite: Phaser.Physics.Arcade.Sprite;
  public readonly heroClass: HeroClassDefinition;
  public readonly weaponStyle: WeaponStyleDefinition;
  public readonly masteryBonuses: ClassMasteryBonuses;
  public aimMode: AimMode = 'manual';

  // Meta + Mastery + Style baseline stats
  public readonly baseMoveSpeed: number;
  public readonly baseDashCooldownMs: number;
  public readonly baseMagnetRadius: number;
  public readonly baseCritChance: number;
  public readonly baseDamage: number;
  public readonly baseCooldownMult: number;
  public readonly baseDamageReduction: number;
  public readonly goldMultiplier: number;
  public readonly baseHpRegenPerSec: number;

  // Live combat & progression stats
  public maxHp: number;
  public hp: number;
  public hpRegenPerSec: number;
  public healingReceivedMult = 1;
  public readonly maxFlaskCharges = 2;
  public flaskCharges = 1;
  public flaskKillProgress = 0;
  public readonly flaskKillsPerCharge = 75;
  public damageMultiplier = 1;
  public cooldownMultiplier: number;
  public moveSpeed: number;
  public speedBuffMult = 1;
  public frenzySpeedMult = 1;
  public frenzyAttackSpeedMult = 1;
  public ultInvulnerable = false;
  public ultBlocksPrimary = false;
  public ultBonusDr = 0;
  public postDashDamageBonus = 0;
  public postDashDamageBuffMs = 0;
  public vampireInertiaMissingRatio = 0;
  public hazardSlowMs = 0;
  public hazardSlowFactor = 1;
  public boneRelicBuffMs = 0;
  public hasBellRelic = false;
  public hasStagRelic = false;
  public dashCooldownMs: number;
  public critChance: number;
  public critMultiplier = 1.75;
  public magnetRadius: number;
  public damageReduction: number;

  public level = 1;
  public xp = 0;
  public xpToNext = 18;
  public gold = 0;
  public kills = 0;
  public primaryShotCount = 0;

  private readonly scene: Phaser.Scene;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly afterimagePool: Phaser.GameObjects.Image[] = [];
  private afterimageCursor = 0;

  private readonly keys: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    dash: Phaser.Input.Keyboard.Key;
  };

  private readonly dashSpeed = 570;
  private readonly dashDurationMs = 150;
  private readonly hurtInvulnDurationMs: number;

  private isDashing = false;
  private dashTimerMs = 0;
  private dashCooldownRemainingMs = 0;
  private hurtInvulnMs = 0;
  private hurtKnockVx = 0;
  private hurtKnockVy = 0;

  private dashDir = new Phaser.Math.Vector2(1, 0);
  private lastMoveDir = new Phaser.Math.Vector2(1, 0);
  private fireCooldownRemainingMs = 0;
  private afterimageTimerMs = 0;
  private frenzyStacks = 0;
  private frenzyTimerMs = 0;
  private frenzyBonusPerStack = 0.12;
  private vampireInertiaTimerMs = 0;
  private regenAccum = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    classId: HeroClassId,
    styleId: string,
    metaBonuses: ComputedMetaBonuses,
    masteryBonuses: ClassMasteryBonuses,
    hurtInvulnMs = 420
  ) {
    this.scene = scene;
    this.heroClass = HERO_CLASSES[classId];
    this.weaponStyle = getHeroStyle(classId, styleId);
    this.masteryBonuses = masteryBonuses;
    this.hurtInvulnDurationMs = hurtInvulnMs;
    this.aimMode = touchInput.isTouchDevice ? 'auto' : 'manual';

    const mMult = masteryBonuses.masterStatMult;
    const styleBonuses = this.weaponStyle.bonuses;

    this.maxHp = Math.round(this.heroClass.baseStats.maxHp * mMult) + metaBonuses.bonusHp;
    this.hp = this.maxHp;
    this.baseDamage = Math.round(
      this.heroClass.baseStats.baseDamage *
        mMult *
        metaBonuses.damageMult *
        (styleBonuses?.damageMult ?? 1)
    );
    this.baseMoveSpeed = Math.round(
      this.heroClass.baseStats.moveSpeed * (mMult > 1 ? 1.07 : 1) * metaBonuses.speedMult
    );
    this.baseDashCooldownMs = Math.max(
      520,
      Math.round(this.heroClass.baseStats.dashCooldownMs * metaBonuses.dashCooldownMult)
    );
    this.baseMagnetRadius = Math.round(115 * metaBonuses.magnetMult);
    this.baseCritChance =
      this.heroClass.baseStats.critChance + (styleBonuses?.critChanceBonus ?? 0);
    this.baseCooldownMult = styleBonuses?.cooldownMult ?? 1;
    this.goldMultiplier = metaBonuses.goldMult;
    this.baseHpRegenPerSec = metaBonuses.baseHpRegenPerSec;
    this.hpRegenPerSec = this.baseHpRegenPerSec;

    // Class passive armor (Knight Cursed Armor upgrades at Mastery Lv.3)
    const rawDr = this.heroClass.baseStats.damageReduction ?? 0;
    this.baseDamageReduction =
      classId === 'knight' && masteryBonuses.passiveUpgraded ? rawDr + 0.1 : rawDr;

    this.moveSpeed = this.baseMoveSpeed;
    this.dashCooldownMs = this.baseDashCooldownMs;
    this.magnetRadius = this.baseMagnetRadius;
    this.critChance = this.baseCritChance;
    this.cooldownMultiplier = this.baseCooldownMult;
    this.damageReduction = this.baseDamageReduction;

    this.shadow = scene.add.image(x, y + 19, 'shadow_medium').setDepth(8);

    this.sprite = scene.physics.add.sprite(x, y, this.heroClass.idleTexture);
    this.sprite.setDepth(10);
    this.sprite.setCollideWorldBounds(true);

    const body = this.sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(18, 20);
    body.setOffset(13, 24);

    for (let i = 0; i < 6; i++) {
      const ghost = scene.add
        .image(x, y, this.heroClass.idleTexture)
        .setDepth(9)
        .setTint(this.heroClass.accentColor)
        .setAlpha(0)
        .setVisible(false);
      this.afterimagePool.push(ghost);
    }

    const kb = scene.input.keyboard!;
    this.keys = {
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      dash: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
    };
  }

  public toggleAimMode(): AimMode {
    this.aimMode = this.aimMode === 'manual' ? 'auto' : 'manual';
    soundFX.play('toggle', { pitchSemitones: this.aimMode === 'auto' ? 4 : -2 });
    return this.aimMode;
  }

  public getMoveDirection(): Readonly<{ x: number; y: number }> {
    return this.lastMoveDir;
  }

  public get invulnerable(): boolean {
    return this.isDashing || this.hurtInvulnMs > 0 || this.ultInvulnerable;
  }

  public getFrenzyInfo(): { stacks: number; bonusPct: number } {
    return {
      stacks: this.frenzyStacks,
      bonusPct: Math.round(this.frenzyStacks * this.frenzyBonusPerStack * 100),
    };
  }

  public triggerPredatorFrenzy(bonusPerStack: number, durationMs: number): void {
    this.frenzyBonusPerStack = bonusPerStack;
    this.frenzyStacks = Math.min(3, this.frenzyStacks + 1);
    this.frenzyTimerMs = durationMs;
    const total = this.frenzyStacks * this.frenzyBonusPerStack;
    this.frenzySpeedMult = 1 + Math.min(0.45, total * 0.65);
    this.frenzyAttackSpeedMult = 1 / (1 + total);
  }

  public applyHazardSlow(factor: number, durationMs: number): void {
    const clamped = Phaser.Math.Clamp(factor, 0.1, 1);
    this.hazardSlowFactor =
      this.hazardSlowMs > 0 ? Math.min(this.hazardSlowFactor, clamped) : clamped;
    this.hazardSlowMs = Math.max(this.hazardSlowMs, durationMs);
  }

  public reduceDashCooldown(ms: number): void {
    this.dashCooldownRemainingMs = Math.max(0, this.dashCooldownRemainingMs - ms);
  }

  public getEffectiveDamageReduction(): number {
    return Math.min(
      0.7,
      Math.max(
        0,
        this.damageReduction +
          this.ultBonusDr +
          (this.heroClass.id === 'vampire' && this.hp / Math.max(1, this.maxHp) < 0.45 ? 0.15 : 0)
      )
    );
  }

  public getPostDashDamageMult(): number {
    return this.postDashDamageBuffMs > 0 ? 1 + this.postDashDamageBonus : 1;
  }

  public get isDead(): boolean {
    return this.hp <= 0;
  }

  public heal(amount: number, applyMult = true): number {
    if (amount <= 0 || this.isDead) return 0;
    const effective = Math.round(applyMult ? amount * this.healingReceivedMult : amount);
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + effective);
    return Math.round(this.hp - before);
  }

  public useFlask(): number {
    if (this.isDead || this.flaskCharges <= 0 || Math.ceil(this.hp) >= this.maxHp) return 0;
    this.flaskCharges--;
    const healed = this.heal(Math.max(25, Math.round(this.maxHp * 0.28)), true);
    this.hurtInvulnMs = Math.max(this.hurtInvulnMs, 240);
    soundFX.play('heal', { pitchSemitones: 2, volume: 1.15 });
    return healed;
  }

  public registerFlaskKill(): boolean {
    if (this.flaskCharges >= this.maxFlaskCharges) return false;
    this.flaskKillProgress++;
    if (this.flaskKillProgress >= this.flaskKillsPerCharge) {
      this.flaskKillProgress = 0;
      this.flaskCharges = Math.min(this.maxFlaskCharges, this.flaskCharges + 1);
      return true;
    }
    return false;
  }

  public refillFlaskCharge(): boolean {
    if (this.flaskCharges >= this.maxFlaskCharges) return false;
    this.flaskCharges++;
    this.flaskKillProgress = 0;
    return true;
  }

  public takeDamage(amount: number, fromX: number, fromY: number): number {
    if (this.invulnerable || this.isDead) return 0;

    const mitigated = amount * (1 - this.getEffectiveDamageReduction());
    const dealt = Math.max(1, Math.round(mitigated));
    this.hp = Math.max(0, this.hp - dealt);
    this.hurtInvulnMs = this.hurtInvulnDurationMs;

    if (this.heroClass.id === 'vampire') {
      const missingRatio = 1 - this.hp / Math.max(1, this.maxHp);
      this.vampireInertiaMissingRatio = Math.max(this.vampireInertiaMissingRatio, missingRatio);
      this.vampireInertiaTimerMs = 3000;
    }

    const pushAngle = Math.atan2(this.sprite.y - fromY, this.sprite.x - fromX);
    this.hurtKnockVx = Math.cos(pushAngle) * 240;
    this.hurtKnockVy = Math.sin(pushAngle) * 240;

    this.sprite.setTint(0xff4d6d);
    this.pulseScale(1.24, 0.78, 130);
    soundFX.play(this.hp <= 0 ? 'death' : 'hurt');

    return dealt;
  }

  public addXp(amount: number): number {
    if (amount <= 0) return 0;
    this.xp += amount;
    let levelsGained = 0;

    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      levelsGained++;
      this.xpToNext = Math.round(
        18 + (this.level - 1) * 18 + Math.pow(this.level - 1, 1.48) * 3.2
      );
    }

    if (levelsGained > 0) {
      soundFX.play('levelup');
    }
    return levelsGained;
  }

  public getHudSnapshot(
    elapsedSec: number,
    paused: boolean,
    boss: BossHudInfo | null,
    spells: ActiveSpellHudItem[],
    ultimate: UltimateHudSnapshot,
    classStatus: ClassStatusHudBadge | null = null,
    shrine: ShrineHudInfo | null = null,
    difficultyLabel = 'ОХОТНИК',
    difficultyColor = '#d8ccb8'
  ): PlayerHudSnapshot {
    const ratio =
      this.dashCooldownRemainingMs <= 0
        ? 1
        : 1 - this.dashCooldownRemainingMs / this.dashCooldownMs;
    return {
      heroName: this.heroClass.name,
      styleName: this.weaponStyle.name,
      hp: Math.ceil(this.hp),
      maxHp: this.maxHp,
      level: this.level,
      xp: Math.floor(this.xp),
      xpToNext: this.xpToNext,
      kills: this.kills,
      gold: this.gold,
      elapsedSec,
      aimMode: this.aimMode,
      dashCooldownRatio: Phaser.Math.Clamp(ratio, 0, 1),
      isDashing: this.isDashing,
      muted: soundFX.isMuted,
      paused,
      boss,
      spells,
      ultimate,
      classStatus,
      flaskCharges: this.flaskCharges,
      maxFlaskCharges: this.maxFlaskCharges,
      flaskKillProgress: this.flaskKillProgress,
      flaskKillsPerCharge: this.flaskKillsPerCharge,
      shrine,
      difficultyLabel,
      difficultyColor,
      playerX: this.sprite.x,
      playerY: this.sprite.y,
    };
  }

  public update(
    delta: number,
    aimTarget: Phaser.Math.Vector2,
    fireCooldownMs: number,
    callbacks: {
      onFire: (originX: number, originY: number, angle: number) => void;
      onDashStart?: (x: number, y: number, angle: number) => void;
    }
  ): void {
    const dt = delta / 1000;

    if (this.dashCooldownRemainingMs > 0) {
      this.dashCooldownRemainingMs = Math.max(0, this.dashCooldownRemainingMs - delta);
    }
    if (this.fireCooldownRemainingMs > 0) {
      this.fireCooldownRemainingMs = Math.max(0, this.fireCooldownRemainingMs - delta);
    }
    if (this.frenzyTimerMs > 0) {
      this.frenzyTimerMs = Math.max(0, this.frenzyTimerMs - delta);
      if (this.frenzyTimerMs === 0) {
        this.frenzyStacks = 0;
        this.frenzySpeedMult = 1;
        this.frenzyAttackSpeedMult = 1;
      }
    }
    if (this.postDashDamageBuffMs > 0) {
      this.postDashDamageBuffMs = Math.max(0, this.postDashDamageBuffMs - delta);
    }
    if (this.vampireInertiaTimerMs > 0) {
      this.vampireInertiaTimerMs = Math.max(0, this.vampireInertiaTimerMs - delta);
      if (this.vampireInertiaTimerMs === 0) {
        this.vampireInertiaMissingRatio = 0;
      }
    }
    if (this.hazardSlowMs > 0) {
      this.hazardSlowMs = Math.max(0, this.hazardSlowMs - delta);
      if (this.hazardSlowMs === 0) {
        this.hazardSlowFactor = 1;
      }
    }
    if (this.boneRelicBuffMs > 0) {
      this.boneRelicBuffMs = Math.max(0, this.boneRelicBuffMs - delta);
    }

    if (!this.isDead && this.hpRegenPerSec > 0 && this.hp < this.maxHp) {
      this.regenAccum += this.hpRegenPerSec * dt;
      if (this.regenAccum >= 1) {
        const whole = Math.floor(this.regenAccum);
        this.regenAccum -= whole;
        this.hp = Math.min(this.maxHp, this.hp + whole);
      }
    }

    if (this.hurtInvulnMs > 0) {
      this.hurtInvulnMs = Math.max(0, this.hurtInvulnMs - delta);
      if (!this.isDashing) {
        this.sprite.setAlpha(Math.floor(this.hurtInvulnMs / 70) % 2 === 0 ? 0.55 : 1);
        if (this.hurtInvulnMs === 0) {
          this.sprite.setAlpha(1);
          this.sprite.clearTint();
        } else if (this.hurtInvulnMs < Math.max(0, this.hurtInvulnDurationMs - 140)) {
          this.sprite.clearTint();
        }
      }
    }

    const kbDecay = Math.exp(-12 * dt);
    this.hurtKnockVx *= kbDecay;
    this.hurtKnockVy *= kbDecay;
    if (Math.abs(this.hurtKnockVx) < 4) this.hurtKnockVx = 0;
    if (Math.abs(this.hurtKnockVy) < 4) this.hurtKnockVy = 0;

    const kbX =
      (this.keys.d.isDown || this.keys.right.isDown ? 1 : 0) -
      (this.keys.a.isDown || this.keys.left.isDown ? 1 : 0);
    const kbY =
      (this.keys.s.isDown || this.keys.down.isDown ? 1 : 0) -
      (this.keys.w.isDown || this.keys.up.isDown ? 1 : 0);
    const hasTouchMove =
      Math.abs(touchInput.moveX) > 0.08 || Math.abs(touchInput.moveY) > 0.08;
    const inputX = hasTouchMove ? touchInput.moveX : kbX;
    const inputY = hasTouchMove ? touchInput.moveY : kbY;

    const hasMoveInput = inputX !== 0 || inputY !== 0;
    if (hasMoveInput) {
      this.lastMoveDir.set(inputX, inputY).normalize();
    }

    if (
      (Phaser.Input.Keyboard.JustDown(this.keys.dash) || touchInput.consumeDash()) &&
      !this.isDashing &&
      this.dashCooldownRemainingMs <= 0
    ) {
      const dir = hasMoveInput ? this.lastMoveDir : this.getAimVector(aimTarget);
      this.startDash(dir);
      callbacks.onDashStart?.(this.sprite.x, this.sprite.y, Math.atan2(dir.y, dir.x));
    }

    if (this.isDashing) {
      this.dashTimerMs -= delta;
      this.afterimageTimerMs -= delta;
      if (this.afterimageTimerMs <= 0) {
        this.spawnAfterimage();
        this.afterimageTimerMs = 26;
      }

      this.sprite.setVelocity(
        this.dashDir.x * this.dashSpeed,
        this.dashDir.y * this.dashSpeed
      );

      if (this.dashTimerMs <= 0) {
        this.endDash();
      }
    } else {
      const currentSpeed =
        this.moveSpeed *
        this.speedBuffMult *
        this.frenzySpeedMult *
        (this.hazardSlowMs > 0 ? this.hazardSlowFactor : 1);
      if (hasMoveInput) {
        this.sprite.setVelocity(
          this.lastMoveDir.x * currentSpeed + this.hurtKnockVx,
          this.lastMoveDir.y * currentSpeed + this.hurtKnockVy
        );
        this.sprite.anims.play(this.heroClass.walkAnimKey, true);
      } else {
        this.sprite.setVelocity(this.hurtKnockVx, this.hurtKnockVy);
        this.sprite.anims.stop();
        this.sprite.setTexture(this.heroClass.idleTexture);
      }
    }

    this.shadow.setPosition(this.sprite.x, this.sprite.y + 19);
    this.shadow.setScale(this.isDashing ? 0.8 : 1, this.isDashing ? 0.7 : 1);

    this.sprite.setFlipX(aimTarget.x < this.sprite.x);

    // Primary attack triggers only on Left Mouse Button (not Right-Click Ultimate!) or Auto-Aim
    const pointer = this.scene.input.activePointer;
    const leftHeld = pointer.isDown && pointer.leftButtonDown();
    const wantsToFire = !this.ultBlocksPrimary && (this.aimMode === 'auto' || leftHeld);
    if (wantsToFire && this.fireCooldownRemainingMs <= 0) {
      const angle = Phaser.Math.Angle.Between(
        this.sprite.x,
        this.sprite.y,
        aimTarget.x,
        aimTarget.y
      );
      this.primaryShotCount++;
      callbacks.onFire(this.sprite.x, this.sprite.y, angle);
      this.pulseScale(1.1, 0.92, 75);
      this.fireCooldownRemainingMs = fireCooldownMs;
    }
  }

  public destroy(): void {
    if (this.shadow.scene) this.shadow.destroy();
    for (const ghost of this.afterimagePool) {
      if (ghost.scene) ghost.destroy();
    }
    this.afterimagePool.length = 0;
    if (this.sprite.scene) this.sprite.destroy();
  }

  private getAimVector(aimTarget: Phaser.Math.Vector2): Phaser.Math.Vector2 {
    const v = new Phaser.Math.Vector2(
      aimTarget.x - this.sprite.x,
      aimTarget.y - this.sprite.y
    );
    if (v.lengthSq() < 0.001) {
      return this.lastMoveDir.clone();
    }
    return v.normalize();
  }

  private startDash(dir: Phaser.Math.Vector2): void {
    this.isDashing = true;
    this.dashTimerMs = this.dashDurationMs;
    this.dashCooldownRemainingMs = Math.round(
      this.dashCooldownMs * (this.boneRelicBuffMs > 0 ? 0.75 : 1)
    );
    if (this.postDashDamageBonus > 0) {
      this.postDashDamageBuffMs = 1500;
    }
    this.dashDir.copy(dir).normalize();
    this.afterimageTimerMs = 0;

    soundFX.play('dash');
    this.sprite.setTint(this.heroClass.accentColor);
    this.sprite.setAlpha(0.88);

    const horizontal = Math.abs(this.dashDir.x) >= Math.abs(this.dashDir.y);
    this.sprite.setScale(horizontal ? 1.24 : 0.82, horizontal ? 0.82 : 1.24);
    this.spawnAfterimage();
  }

  private endDash(): void {
    this.isDashing = false;
    this.sprite.setAlpha(1);
    this.sprite.clearTint();
    this.pulseScale(1.16, 0.86, 110);
  }

  private pulseScale(sx: number, sy: number, duration: number): void {
    if (this.isDashing) return;
    this.scene.tweens.killTweensOf(this.sprite);
    this.sprite.setScale(sx, sy);
    this.scene.tweens.add({
      targets: this.sprite,
      scaleX: 1,
      scaleY: 1,
      duration,
      ease: 'Back.easeOut',
    });
  }

  private spawnAfterimage(): void {
    const ghost = this.afterimagePool[this.afterimageCursor];
    this.afterimageCursor = (this.afterimageCursor + 1) % this.afterimagePool.length;

    this.scene.tweens.killTweensOf(ghost);
    ghost.setTexture(this.sprite.texture.key);
    ghost.setPosition(this.sprite.x, this.sprite.y);
    ghost.setFlipX(this.sprite.flipX);
    ghost.setScale(this.sprite.scaleX, this.sprite.scaleY);
    ghost.setAlpha(0.48);
    ghost.setVisible(true);

    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scaleX: 0.88,
      scaleY: 0.88,
      duration: 170,
      onComplete: () => {
        ghost.setVisible(false);
      },
    });
  }
}
