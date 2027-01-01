import Phaser from 'phaser';
import { ENEMY_REGISTRY, type EnemyDefinition, type EnemyId } from '../config/Enemies';
import { soundFX } from '../assets/SoundFX';
import type { DungeonMap } from './DungeonGenerator';

export type EnemyBehaviorPhase =
  | 'chase'
  | 'windup'
  | 'lunge'
  | 'phase'
  | 'recover'
  | 'channel'
  | 'dying';

export type BossProjectileTexture = 'boss_bone_shard' | 'bell_echo_orb' | 'crimson_spear';

export interface BossHudInfo {
  name: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  onScreen: boolean;
  angleFromPlayer: number;
  phase: number;
  maxPhases: number;
  phaseThresholds: number[];
  isRecovering: boolean;
  bossColor: number;
  warningLabel: string;
}

export interface PooledEnemy extends Phaser.Physics.Arcade.Sprite {
  enemyId: EnemyId;
  def: EnemyDefinition;
  hp: number;
  maxHp: number;
  contactDamage: number;
  projectileDamage: number;
  knockVx: number;
  knockVy: number;
  flashMs: number;
  slowMs: number;
  slowFactor: number;
  acidMs: number;
  acidVulnMult: number;
  markedMs: number;
  aiTickOffset: number;
  actionTimerMs: number;
  // Special behavior states (all primitive, Zero-GC)
  behaviorPhase: EnemyBehaviorPhase;
  phaseTimerMs: number;
  targetX: number;
  targetY: number;
  facingAngle: number;
  phaseOriginX: number;
  phaseOriginY: number;
  auxTimerMs: number;
  cycleCount: number;
  channelDamageTaken: number;
  frenzyMs: number;
  vulnMult: number;
  isIntangible: boolean;
  shieldActive: boolean;
  isSummoned: boolean;
  // Multi-phase boss state (all primitive, Zero-GC)
  bossPhase: number;
  bossAttackId: number;
  bossSubStep: number;
  bossPhaseShiftMs: number;
  bossDashThroughPillars: boolean;
  bossWarningLabel: string;
  bossAnchorX: number;
  bossAnchorY: number;
  bossAimAngle: number;
  shadow: Phaser.GameObjects.Image;
}

export interface EnemyUpdateCallbacks {
  onEnemyShoot: (x: number, y: number, angle: number, speed: number, damage: number) => void;
  onBossSlam: (x: number, y: number, radius: number, damage: number) => void;
  onToadExplode?: (
    x: number,
    y: number,
    radius: number,
    playerDamage: number,
    enemyFriendlyDmg: number,
    isWeakDeathPop: boolean
  ) => void;
  onGolemSlam?: (x: number, y: number, radius: number, damage: number) => void;
  onCultSummon?: (x: number, y: number) => void;
  onBossShoot?: (
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    textureKey: BossProjectileTexture
  ) => void;
  onBossPhaseShift?: (bossName: string, phase: number, title: string, color: string) => void;
  onBossBellRing?: (x: number, y: number, maxRadius: number, speed: number, damage: number) => void;
  onBossConsecration?: (
    x: number,
    y: number,
    radius: number,
    telegraphMs: number,
    damage: number
  ) => void;
  onBossFirePatch?: (x: number, y: number) => void;
  onBossBloodRing?: (x: number, y: number) => void;
  onBossSummon?: (id: EnemyId, x: number, y: number) => void;
}

const SHIELD_HALF_CONE_RAD = Phaser.Math.DegToRad(65);
const GOLEM_TURN_RAD_PER_SEC = 1.35;
const TOAD_FULL_FUSE_MS = 850;
const TOAD_CHAIN_FUSE_MS = 380;
const TOAD_DYING_MS = 240;
const TOAD_EXPLODE_RADIUS = 78;
const TOAD_WEAK_POP_RADIUS = 58;
const CULT_AURA_RADIUS = 210;
const CULT_SUMMON_OFFSET = 56;
const SEPARATION_RADIUS = 22;
const SEPARATION_RADIUS_SQ = SEPARATION_RADIUS * SEPARATION_RADIUS;
const BOSS_PHASE_SHIFT_MS = 650;
const EMPTY_PHASE_THRESHOLDS: number[] = [];

/**
 * Zero-GC Object Pool for enemies with shared Graphics telegraphs/overlays,
 * staggered crowd separation, O(1) per-ID counts, and distinct AI behaviors:
 * - Slime (melee): steady shambler
 * - Bloodthirsty Rabbit (rusher): telegraphed lead lunge
 * - Spitting Llama (ranged): kiting lead shooter
 * - Bloat Toad (bomber): hopping bomber with windup detonation & weak death pop
 * - Crypt Golem (shield_tank): directional stone front shield + telegraphed slam
 * - Veil Wraith (phase_flanker): intangible phase-intercept + ambush lunge + vulnerable recovery
 * - Cult Goat (buffer_summoner): ruby frenzy channel aura + triple minion summon
 * - Bosses (boss_hand / boss_bell / boss_stag): full multi-phase telegraphed boss AIs
 */
export class EnemyPool {
  public readonly group: Phaser.Physics.Arcade.Group;
  private readonly scene: Phaser.Scene;
  private readonly telegraphGfx: Phaser.GameObjects.Graphics;
  private readonly overlayGfx: Phaser.GameObjects.Graphics;
  private readonly hpBarsGfx: Phaser.GameObjects.Graphics;
  private readonly inactive: PooledEnemy[] = [];
  private readonly active: PooledEnemy[] = [];
  private readonly countById = new Map<EnemyId, number>();
  private readonly queryScratch: PooledEnemy[] = [];
  private readonly updateScratch: PooledEnemy[] = [];
  private frameCounter = 0;
  private elapsedMs = 0;
  private lastPlayerX = 0;
  private lastPlayerY = 0;
  private hasPlayerPos = false;
  private difficultySpeedMult = 1;
  private dungeon: DungeonMap | null = null;

  constructor(scene: Phaser.Scene, poolSize = 160) {
    this.scene = scene;
    this.group = scene.physics.add.group({ runChildUpdate: false });
    this.telegraphGfx = scene.add.graphics().setDepth(3);
    this.overlayGfx = scene.add.graphics().setDepth(13);
    this.hpBarsGfx = scene.add.graphics().setDepth(17);

    for (let i = 0; i < poolSize; i++) {
      const shadow = scene.add.image(0, 0, 'shadow_small').setDepth(4).setVisible(false);
      const sprite = scene.physics.add.sprite(0, 0, 'slime_0') as PooledEnemy;
      sprite.shadow = shadow;
      sprite.enemyId = 'slime';
      sprite.def = ENEMY_REGISTRY.slime;
      sprite.hp = 1;
      sprite.maxHp = 1;
      sprite.contactDamage = 0;
      sprite.projectileDamage = 0;
      sprite.knockVx = 0;
      sprite.knockVy = 0;
      sprite.flashMs = 0;
      sprite.slowMs = 0;
      sprite.slowFactor = 1;
      sprite.acidMs = 0;
      sprite.acidVulnMult = 1;
      sprite.markedMs = 0;
      sprite.aiTickOffset = i % 4;
      sprite.actionTimerMs = 0;
      sprite.behaviorPhase = 'chase';
      sprite.phaseTimerMs = 0;
      sprite.targetX = 0;
      sprite.targetY = 0;
      sprite.facingAngle = 0;
      sprite.phaseOriginX = 0;
      sprite.phaseOriginY = 0;
      sprite.auxTimerMs = 0;
      sprite.cycleCount = 0;
      sprite.channelDamageTaken = 0;
      sprite.frenzyMs = 0;
      sprite.vulnMult = 1;
      sprite.isIntangible = false;
      sprite.shieldActive = false;
      sprite.isSummoned = false;
      sprite.bossPhase = 1;
      sprite.bossAttackId = 0;
      sprite.bossSubStep = 0;
      sprite.bossPhaseShiftMs = 0;
      sprite.bossDashThroughPillars = false;
      sprite.bossWarningLabel = '';
      sprite.bossAnchorX = 0;
      sprite.bossAnchorY = 0;
      sprite.bossAimAngle = 0;
      this.group.add(sprite);
      this.deactivate(sprite, false);
      this.inactive.push(sprite);
    }
  }

  public get activeCount(): number {
    return this.active.length;
  }

  public setDifficultySpeedMult(mult: number): void {
    this.difficultySpeedMult = Math.max(0.5, mult);
  }

  public setDungeon(dungeon: DungeonMap | null): void {
    this.dungeon = dungeon;
  }

  public getCountById(id: EnemyId): number {
    return this.countById.get(id) ?? 0;
  }

  public spawn(
    id: EnemyId,
    x: number,
    y: number,
    hpMultiplier = 1,
    damageMultiplier = 1,
    isSummoned = false
  ): PooledEnemy | null {
    const enemy = this.inactive.pop();
    if (!enemy) return null;

    const def = ENEMY_REGISTRY[id];
    enemy.enemyId = id;
    enemy.def = def;
    enemy.maxHp = Math.round(def.maxHp * hpMultiplier);
    enemy.hp = enemy.maxHp;
    enemy.contactDamage = Math.round(def.contactDamage * damageMultiplier);
    enemy.projectileDamage = Math.round((def.projectileDamage ?? 11) * damageMultiplier);
    enemy.knockVx = 0;
    enemy.knockVy = 0;
    enemy.flashMs = 0;
    enemy.slowMs = 0;
    enemy.slowFactor = 1;
    enemy.acidMs = 0;
    enemy.acidVulnMult = 1;
    enemy.markedMs = 0;
    enemy.behaviorPhase = 'chase';
    enemy.phaseTimerMs = 0;
    enemy.targetX = x;
    enemy.targetY = y;
    enemy.phaseOriginX = x;
    enemy.phaseOriginY = y;
    enemy.facingAngle = this.hasPlayerPos
      ? Math.atan2(this.lastPlayerY - y, this.lastPlayerX - x)
      : 0;
    enemy.auxTimerMs = def.behavior === 'bomber' ? Phaser.Math.Between(0, 619) : 0;
    enemy.cycleCount = 0;
    enemy.channelDamageTaken = 0;
    enemy.frenzyMs = 0;
    enemy.vulnMult = 1;
    enemy.isIntangible = false;
    enemy.shieldActive = def.behavior === 'shield_tank';
    enemy.isSummoned = isSummoned;
    enemy.bossPhase = 1;
    enemy.bossAttackId = 0;
    enemy.bossSubStep = 0;
    enemy.bossPhaseShiftMs = 0;
    enemy.bossDashThroughPillars = false;
    enemy.bossWarningLabel = '';
    enemy.bossAnchorX = x;
    enemy.bossAnchorY = y;
    enemy.bossAimAngle = enemy.facingAngle;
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
    body.reset(x, y);
    body.setCollideWorldBounds(true);
    body.setCircle(def.hitboxRadius, def.hitboxOffsetX, def.hitboxOffsetY);

    if (def.isBoss) {
      soundFX.play('boss');
    }

    this.active.push(enemy);
    this.countById.set(id, (this.countById.get(id) ?? 0) + 1);
    return enemy;
  }

  public isBlockedByFrontShield(enemy: PooledEnemy, hitAngle: number): boolean {
    if (!enemy.active || enemy.isIntangible || !enemy.shieldActive) return false;
    if (enemy.def.behavior !== 'shield_tank') return false;
    const incomingFromAngle = hitAngle + Math.PI;
    const diff = Math.abs(Phaser.Math.Angle.Wrap(incomingFromAngle - enemy.facingAngle));
    return diff <= SHIELD_HALF_CONE_RAD;
  }

  public getShieldDamageMult(
    enemy: PooledEnemy,
    hitAngle: number,
    isDirectional: boolean
  ): number {
    if (isDirectional && this.isBlockedByFrontShield(enemy, hitAngle)) {
      return enemy.acidMs > 0 ? 0.65 : 0.25;
    }
    return 1;
  }

  public getEffectiveVulnerability(enemy: PooledEnemy): number {
    return enemy.acidVulnMult * enemy.vulnMult;
  }

  public getEffectiveContactDamage(enemy: PooledEnemy): number {
    return enemy.frenzyMs > 0
      ? Math.round(enemy.contactDamage * 1.25)
      : enemy.contactDamage;
  }

  public igniteNearbyToads(x: number, y: number, radius: number): void {
    const rSq = radius * radius;
    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active || e.def.behavior !== 'bomber') continue;
      if (e.behaviorPhase === 'dying') continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy > rSq) continue;

      if (e.behaviorPhase === 'chase') {
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = TOAD_CHAIN_FUSE_MS;
        e.auxTimerMs = TOAD_CHAIN_FUSE_MS;
        e.setVelocity(e.knockVx * 0.3, e.knockVy * 0.3);
        if (e.flashMs <= 0) e.setTint(0xff9f1c);
      } else if (e.behaviorPhase === 'windup' && e.phaseTimerMs > TOAD_CHAIN_FUSE_MS) {
        e.phaseTimerMs = TOAD_CHAIN_FUSE_MS;
      }
    }
  }

  public triggerDeathPurge(x: number, y: number, radius: number): void {
    const rSq = radius * radius;
    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active || e.isIntangible || e.behaviorPhase === 'dying') continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rSq) {
        e.frenzyMs = 0;
        this.applySlow(e, 0.5, 600);
      }
    }
  }

  public applyDamage(
    enemy: PooledEnemy,
    amount: number,
    hitAngle: number,
    knockbackForce = 180
  ): boolean {
    if (
      !enemy.active ||
      enemy.isIntangible ||
      enemy.behaviorPhase === 'dying' ||
      enemy.bossPhaseShiftMs > 0
    ) {
      return false;
    }

    // Interrupt Cult Goat's ruby channel if enough damage is dealt during channel
    if (enemy.def.behavior === 'buffer_summoner' && enemy.behaviorPhase === 'channel') {
      enemy.channelDamageTaken += amount;
      if (enemy.channelDamageTaken >= enemy.maxHp * 0.35) {
        enemy.behaviorPhase = 'chase';
        enemy.phaseTimerMs = 0;
        enemy.channelDamageTaken = 0;
        enemy.actionTimerMs = Math.max(enemy.actionTimerMs, 2600);
        if (enemy.flashMs <= 0) enemy.clearTint();
      }
    }

    let nextHp = enemy.hp - amount;
    if (
      enemy.def.isBoss &&
      enemy.def.phaseThresholds &&
      enemy.bossPhase <= enemy.def.phaseThresholds.length
    ) {
      const thresholdHp = Math.max(
        1,
        Math.floor(enemy.maxHp * enemy.def.phaseThresholds[enemy.bossPhase - 1])
      );
      if (enemy.hp > thresholdHp && nextHp <= thresholdHp) {
        nextHp = thresholdHp;
      }
    }
    enemy.hp = nextHp;
    enemy.flashMs = 80;
    enemy.setTintFill(0xffffff);

    // Knockback scaled by enemy resistance
    const kb = knockbackForce * (1 - enemy.def.knockbackResist);
    if (kb > 4) {
      enemy.knockVx = Math.cos(hitAngle) * kb;
      enemy.knockVy = Math.sin(hitAngle) * kb;
    }

    // Impact squash & stretch (don't fight bomber inflation)
    if (enemy.def.behavior !== 'bomber' || enemy.behaviorPhase === 'chase') {
      if (!enemy.def.isBoss) {
        enemy.setScale(1.22, 0.8);
      } else {
        enemy.setScale(1.08, 0.93);
      }
    }

    if (enemy.hp <= 0) {
      // Bloat Toad killed in chase enters 240ms dying telegraph so melee has a window to back off
      if (enemy.def.behavior === 'bomber' && enemy.behaviorPhase === 'chase') {
        enemy.hp = 1;
        enemy.behaviorPhase = 'dying';
        enemy.phaseTimerMs = TOAD_DYING_MS;
        enemy.auxTimerMs = TOAD_DYING_MS;
        enemy.knockVx = 0;
        enemy.knockVy = 0;
        enemy.setVelocity(0, 0);
        const body = enemy.body as Phaser.Physics.Arcade.Body;
        body.stop();
        body.enable = false;
        return true;
      }

      // Bloat Toad killed in windup (and all other mobs) release immediately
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
      this.deactivate(enemy, true);
      this.inactive.push(enemy);
    }
  }

  public applySlow(enemy: PooledEnemy, factor: number, durationMs: number): void {
    if (!enemy.active || enemy.isIntangible) return;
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
    if (!enemy.active || enemy.isIntangible) return;
    const effectiveVuln = enemy.def.isBoss ? 1 + (vulnMult - 1) * 0.6 : vulnMult;
    enemy.acidVulnMult = Math.max(enemy.acidVulnMult, effectiveVuln);
    enemy.acidMs = Math.max(enemy.acidMs, durationMs);
    this.applySlow(enemy, slowFactor, durationMs);
  }

  public applyMark(enemy: PooledEnemy, durationMs: number): void {
    if (!enemy.active || enemy.isIntangible) return;
    enemy.markedMs = Math.max(enemy.markedMs, durationMs);
  }

  public getEnemiesInRadius(x: number, y: number, radius: number): PooledEnemy[] {
    this.queryScratch.length = 0;
    const rSq = radius * radius;
    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active || e.isIntangible || e.behaviorPhase === 'dying') continue;
      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy <= rSq) {
        this.queryScratch.push(e);
      }
    }
    return this.queryScratch;
  }

  public getActiveEnemies(): readonly PooledEnemy[] {
    return this.active;
  }

  public findNearestEnemy(x: number, y: number, maxRange: number): PooledEnemy | null {
    let best: PooledEnemy | null = null;
    let bestDistSq = maxRange * maxRange;

    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active || e.isIntangible || e.behaviorPhase === 'dying') continue;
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
        const thresholds = e.def.phaseThresholds ?? EMPTY_PHASE_THRESHOLDS;
        return {
          name: e.def.name,
          hp: Math.max(0, Math.ceil(e.hp)),
          maxHp: e.maxHp,
          x: e.x,
          y: e.y,
          onScreen: camView.contains(e.x, e.y),
          angleFromPlayer: Math.atan2(e.y - playerY, e.x - playerX),
          phase: e.bossPhase,
          maxPhases: thresholds.length + 1,
          phaseThresholds: thresholds,
          isRecovering: e.behaviorPhase === 'recover',
          bossColor: e.def.bossColor ?? 0xff2950,
          warningLabel: e.bossWarningLabel,
        };
      }
    }
    return null;
  }

  public update(
    delta: number,
    playerX: number,
    playerY: number,
    callbacks: EnemyUpdateCallbacks,
    playerVx = 0,
    playerVy = 0
  ): void {
    this.frameCounter++;
    this.elapsedMs += delta;
    this.lastPlayerX = playerX;
    this.lastPlayerY = playerY;
    this.hasPlayerPos = true;

    const dt = delta / 1000;
    const kbDecay = Math.exp(-10 * dt);

    // Clear shared Zero-GC graphics layers each frame
    this.telegraphGfx.clear();
    this.overlayGfx.clear();
    this.hpBarsGfx.clear();

    // Staggered soft crowd separation once every 4 frames so mobs don't collapse onto 1 pixel
    if (this.frameCounter % 4 === 0 && this.active.length > 1) {
      this.applyCrowdSeparation();
    }

    // Snapshot active list into Zero-GC scratch so callbacks (explosions/summons) stay re-entrancy safe
    this.updateScratch.length = 0;
    for (let i = 0; i < this.active.length; i++) {
      this.updateScratch.push(this.active[i]);
    }

    for (let i = 0; i < this.updateScratch.length; i++) {
      const e = this.updateScratch[i];
      if (!e.active) continue;

      // Status timers: slow, acid, focus mark, frenzy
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
      if (e.markedMs > 0) {
        e.markedMs = Math.max(0, e.markedMs - delta);
      }
      if (e.frenzyMs > 0) {
        e.frenzyMs = Math.max(0, e.frenzyMs - delta);
      }
      if (e.bossPhaseShiftMs > 0) {
        e.bossPhaseShiftMs = Math.max(0, e.bossPhaseShiftMs - delta);
        if (e.bossPhaseShiftMs === 0 && e.flashMs <= 0) {
          e.clearTint();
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
      } else if (e.bossPhaseShiftMs <= 0) {
        if (e.acidMs > 0 && e.behaviorPhase === 'chase') {
          e.setTint(0xa2ff54);
        } else if (e.slowMs > 0 && e.behaviorPhase === 'chase') {
          e.setTint(0x7ae7ff);
        } else if (e.slowMs === 0 && e.acidMs === 0 && e.behaviorPhase === 'chase' && e.isTinted) {
          e.clearTint();
        }
      }

      // Spring squash/stretch back to (1, 1) (skip during bomber inflation/dying)
      const skipScaleSpring =
        e.def.behavior === 'bomber' &&
        (e.behaviorPhase === 'windup' || e.behaviorPhase === 'dying');
      if (!skipScaleSpring && (e.scaleX !== 1 || e.scaleY !== 1)) {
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

      // Multi-phase boss threshold check BEFORE running boss AI
      if (e.def.isBoss) {
        const thresholds = e.def.phaseThresholds;
        if (thresholds && thresholds.length > 0) {
          const hpRatio = e.hp / Math.max(1, e.maxHp);
          if (e.bossPhase <= thresholds.length && hpRatio <= thresholds[e.bossPhase - 1]) {
            e.bossPhase++;
            this.triggerBossPhaseShift(e, callbacks);
          }
        }
      }

      // Update enemy behavior (pause boss AI during 650ms phase-shift invulnerability beat)
      if (e.def.isBoss && e.bossPhaseShiftMs > 0) {
        this.updateBossPhaseShift(e);
      } else {
        switch (e.def.behavior) {
          case 'melee':
            this.updateMelee(e, playerX, playerY);
            break;
          case 'rusher':
            this.updateRusher(e, delta, playerX, playerY, playerVx, playerVy);
            break;
          case 'ranged':
            this.updateRanged(e, delta, playerX, playerY, playerVx, playerVy, callbacks);
            break;
          case 'bomber':
            this.updateBomber(e, delta, playerX, playerY, callbacks);
            break;
          case 'shield_tank':
            this.updateShieldTank(e, delta, dt, playerX, playerY, callbacks);
            break;
          case 'phase_flanker':
            this.updatePhaseFlanker(e, delta, playerX, playerY, playerVx, playerVy);
            break;
          case 'buffer_summoner':
            this.updateBufferSummoner(e, delta, playerX, playerY, callbacks);
            break;
          case 'boss_hand':
            this.updateBossHand(e, delta, playerX, playerY, callbacks);
            break;
          case 'boss_bell':
            this.updateBossBell(e, delta, playerX, playerY, callbacks);
            break;
          case 'boss_stag':
            this.updateBossStag(e, delta, playerX, playerY, callbacks);
            break;
        }
      }

      if (!e.active) continue;

      // Facing flip & grounded shadow
      if (e.def.behavior === 'shield_tank') {
        e.setFlipX(Math.cos(e.facingAngle) < 0);
      } else if (e.def.behavior === 'boss_stag' && e.behaviorPhase === 'lunge') {
        e.setFlipX(Math.cos(e.bossAimAngle) < 0);
      } else if (e.behaviorPhase !== 'dying') {
        e.setFlipX(playerX < e.x);
      }
      if (!e.isIntangible) {
        e.shadow.setPosition(e.x, e.y + e.def.shadowOffsetY);
      }
    }

    // Batch-draw overlays (depth 13) and mini HP bars (depth 17)
    const markPulse = 0.7 + Math.sin(this.elapsedMs * 0.014) * 0.25;
    const markRadPulse = Math.sin(this.elapsedMs * 0.01) * 1.5;

    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (!e.active || e.isIntangible) continue;

      // 1) Golem directional stone shield arc (130°)
      if (e.def.behavior === 'shield_tank' && e.shieldActive) {
        const shieldR = Math.max(20, e.def.hitboxRadius + 7);
        const startA = e.facingAngle - SHIELD_HALF_CONE_RAD;
        const endA = e.facingAngle + SHIELD_HALF_CONE_RAD;

        this.overlayGfx.lineStyle(5, 0x343a46, 0.92);
        this.overlayGfx.beginPath();
        this.overlayGfx.arc(e.x, e.y, shieldR, startA, endA, false);
        this.overlayGfx.strokePath();

        const rimColor = e.acidMs > 0 ? 0xa2ff54 : 0xd8e2ef;
        this.overlayGfx.lineStyle(2.5, rimColor, 0.96);
        this.overlayGfx.beginPath();
        this.overlayGfx.arc(e.x, e.y, shieldR, startA, endA, false);
        this.overlayGfx.strokePath();
      }

      // 2) Necromancer purple focus mark ring
      if (e.markedMs > 0 && e.behaviorPhase !== 'dying') {
        const ringR = (e.def.isBoss ? 30 : Math.max(15, e.def.hitboxRadius + 5)) + markRadPulse;
        this.overlayGfx.lineStyle(2, 0xc77dff, markPulse);
        this.overlayGfx.strokeCircle(e.x, e.y, ringR);
        // Subtle cardinal reticle ticks
        const tick = 4;
        this.overlayGfx.lineStyle(2, 0x9d4edd, markPulse);
        this.overlayGfx.lineBetween(e.x, e.y - ringR - tick, e.x, e.y - ringR + 1);
        this.overlayGfx.lineBetween(e.x, e.y + ringR - 1, e.x, e.y + ringR + tick);
        this.overlayGfx.lineBetween(e.x - ringR - tick, e.y, e.x - ringR + 1, e.y);
        this.overlayGfx.lineBetween(e.x + ringR - 1, e.y, e.x + ringR + tick, e.y);
      }

      // 3) Crimson frenzy chevron `^` above Cult-buffed mobs
      if (e.frenzyMs > 0 && e.behaviorPhase !== 'dying') {
        const bob = Math.sin(this.elapsedMs * 0.014 + e.aiTickOffset) * 1.4;
        const cx = e.x;
        const cy = e.y - e.height * 0.5 - 12 + bob;
        this.overlayGfx.lineStyle(2.2, 0xff2a55, 0.95);
        this.overlayGfx.lineBetween(cx - 5, cy + 3, cx, cy - 2);
        this.overlayGfx.lineBetween(cx, cy - 2, cx + 5, cy + 3);
        this.overlayGfx.lineStyle(1.4, 0xffb3c1, 0.85);
        this.overlayGfx.lineBetween(cx - 3, cy + 5, cx, cy + 2);
        this.overlayGfx.lineBetween(cx, cy + 2, cx + 3, cy + 5);
      }

      // 4) Boss recover punish-window indicator ring
      if (e.def.isBoss && e.behaviorPhase === 'recover') {
        const recR = e.def.hitboxRadius + 10 + markRadPulse;
        this.overlayGfx.lineStyle(2, 0xffe066, 0.55 + markPulse * 0.3);
        this.overlayGfx.strokeCircle(e.x, e.y, recR);
      }

      // 5) Crisp mini HP bars above damaged non-boss enemies
      if (!e.def.isBoss && e.behaviorPhase !== 'dying' && e.hp < e.maxHp) {
        const ratio = Phaser.Math.Clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
        const bw = 24;
        const bx = e.x - bw / 2;
        const by = e.y - e.height * 0.5 - 6;
        this.hpBarsGfx.fillStyle(0x0c0914, 0.8);
        this.hpBarsGfx.fillRect(bx - 1, by - 1, bw + 2, 5);
        this.hpBarsGfx.fillStyle(ratio <= 0.35 ? 0xff4d6d : 0xe63946, 1);
        this.hpBarsGfx.fillRect(bx, by, Math.max(2, Math.round(bw * ratio)), 3);
      }
    }
  }

  public destroy(): void {
    if (this.telegraphGfx.scene) {
      this.telegraphGfx.destroy();
    }
    if (this.overlayGfx.scene) {
      this.overlayGfx.destroy();
    }
    if (this.hpBarsGfx.scene) {
      this.hpBarsGfx.destroy();
    }
    for (let i = 0; i < this.active.length; i++) {
      const sh = this.active[i].shadow;
      if (sh && sh.scene) sh.destroy();
    }
    for (let i = 0; i < this.inactive.length; i++) {
      const sh = this.inactive[i].shadow;
      if (sh && sh.scene) sh.destroy();
    }
    this.active.length = 0;
    this.inactive.length = 0;
    this.queryScratch.length = 0;
    this.updateScratch.length = 0;
    this.countById.clear();
    if (this.group && this.group.children) {
      this.group.clear(true, true);
    }
  }

  private applyCrowdSeparation(): void {
    const len = this.active.length;
    for (let i = 0; i < len; i++) {
      const a = this.active[i];
      if (!a.active || a.def.isBoss || a.isIntangible || a.behaviorPhase === 'dying') continue;

      for (let j = i + 1; j < len; j++) {
        const b = this.active[j];
        if (!b.active || b.def.isBoss || b.isIntangible || b.behaviorPhase === 'dying') continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dSq = dx * dx + dy * dy;
        if (dSq >= SEPARATION_RADIUS_SQ) continue;

        let nx: number;
        let ny: number;
        let overlap: number;
        if (dSq < 0.01) {
          const fallbackAngle = ((i * 7 + j * 13) % 16) * (Math.PI / 8);
          nx = Math.cos(fallbackAngle);
          ny = Math.sin(fallbackAngle);
          overlap = 1;
        } else {
          const dist = Math.sqrt(dSq);
          nx = dx / dist;
          ny = dy / dist;
          overlap = (SEPARATION_RADIUS - dist) / SEPARATION_RADIUS;
        }

        const push = overlap * 36;
        if (a.knockVx * a.knockVx + a.knockVy * a.knockVy < 8100) {
          const multA = 1 - a.def.knockbackResist * 0.65;
          a.knockVx -= nx * push * multA;
          a.knockVy -= ny * push * multA;
        }
        if (b.knockVx * b.knockVx + b.knockVy * b.knockVy < 8100) {
          const multB = 1 - b.def.knockbackResist * 0.65;
          b.knockVx += nx * push * multB;
          b.knockVy += ny * push * multB;
        }
      }
    }
  }

  private getEffectiveSpeed(e: PooledEnemy, extraMult = 1): number {
    return (
      e.def.speed *
      extraMult *
      e.slowFactor *
      (e.frenzyMs > 0 ? 1.35 : 1) *
      this.difficultySpeedMult
    );
  }

  private updateMelee(e: PooledEnemy, px: number, py: number): void {
    // Stagger heavy vector math across 4 frames for swarms
    if (this.frameCounter % 4 === e.aiTickOffset || e.knockVx !== 0 || e.knockVy !== 0) {
      const angle = Math.atan2(py - e.y, px - e.x);
      const spd = this.getEffectiveSpeed(e);
      e.setVelocity(
        Math.cos(angle) * spd + e.knockVx,
        Math.sin(angle) * spd + e.knockVy
      );
    }
  }

  private updateRusher(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    playerVx: number,
    playerVy: number
  ): void {
    e.actionTimerMs -= delta;

    if (e.behaviorPhase === 'windup') {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.35, e.knockVy * 0.35);
      if (e.flashMs <= 0) e.setTint(0xff8fa3);

      // Draw crimson lead vector line on shared telegraphGfx
      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 260, 0, 1);
      const rawDist = Phaser.Math.Distance.Between(e.x, e.y, e.targetX, e.targetY);
      const lineLen = Phaser.Math.Clamp(rawDist + 36, 110, 240);
      const endX = e.x + Math.cos(e.facingAngle) * lineLen;
      const endY = e.y + Math.sin(e.facingAngle) * lineLen;

      this.telegraphGfx.lineStyle(5, 0xe63946, 0.2 + progress * 0.22);
      this.telegraphGfx.lineBetween(e.x, e.y, endX, endY);
      this.telegraphGfx.lineStyle(2, 0xff4d6d, 0.65 + progress * 0.35);
      this.telegraphGfx.lineBetween(e.x, e.y, endX, endY);
      this.telegraphGfx.fillStyle(0xff4d6d, 0.75 + progress * 0.25);
      this.telegraphGfx.fillCircle(endX, endY, 3.5);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'lunge';
        e.phaseTimerMs = 320;
        e.setScale(1.24, 0.78);
        if (e.flashMs <= 0) e.setTint(0xff4d6d);
      }
      return;
    }

    if (e.behaviorPhase === 'lunge') {
      e.phaseTimerMs -= delta;
      const lungeSpeed = this.getEffectiveSpeed(e, 1.75);
      e.setVelocity(
        Math.cos(e.facingAngle) * lungeSpeed + e.knockVx,
        Math.sin(e.facingAngle) * lungeSpeed + e.knockVy
      );
      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.actionTimerMs = Phaser.Math.Between(1800, 2600);
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    const dist = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (e.actionTimerMs <= 0 && dist < 290) {
      e.behaviorPhase = 'windup';
      e.phaseTimerMs = 260;
      e.targetX = px + playerVx * 0.22;
      e.targetY = py + playerVy * 0.22;
      e.facingAngle = Math.atan2(e.targetY - e.y, e.targetX - e.x);
      e.setScale(0.84, 1.18);
      if (e.flashMs <= 0) e.setTint(0xff8fa3);
      return;
    }

    if (this.frameCounter % 3 === e.aiTickOffset % 3 || e.knockVx !== 0 || e.knockVy !== 0) {
      const angle = Math.atan2(py - e.y, px - e.x);
      const spd = this.getEffectiveSpeed(e);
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
    playerVx: number,
    playerVy: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const preferred = e.def.preferredRange ?? 250;

    if (e.behaviorPhase === 'windup') {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx, e.knockVy);
      if (e.flashMs <= 0) e.setTint(0xffaa44);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.actionTimerMs = e.def.attackCooldownMs ?? 2200;
        if (e.flashMs <= 0) e.clearTint();
        e.setScale(1.2, 0.85);
        soundFX.play('spit', { volume: 0.75 });

        // 35% predictive lead shot using player velocity
        const projSpeed = e.def.projectileSpeed ?? 245;
        const travelSec = Math.min(1.2, dist / Math.max(1, projSpeed));
        const leadX = px + playerVx * travelSec * 0.35;
        const leadY = py + playerVy * travelSec * 0.35;
        const shootAngle = Math.atan2(leadY - e.y, leadX - e.x);

        callbacks.onEnemyShoot(
          e.x + Math.cos(shootAngle) * 14,
          e.y - 4 + Math.sin(shootAngle) * 10,
          shootAngle,
          projSpeed,
          e.projectileDamage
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
    const spd = this.getEffectiveSpeed(e);
    e.setVelocity(
      Math.cos(angle) * spd * moveMult + e.knockVx,
      Math.sin(angle) * spd * moveMult + e.knockVy
    );

    e.actionTimerMs -= delta;
    if (e.actionTimerMs <= 0 && dist < 390) {
      e.behaviorPhase = 'windup';
      e.phaseTimerMs = 340;
      if (e.flashMs <= 0) e.setTint(0xffaa44);
    }
  }

  private updateBomber(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    // 240ms weak death-pop countdown after lethal hit in chase
    if (e.behaviorPhase === 'dying') {
      e.phaseTimerMs -= delta;
      e.setVelocity(0, 0);

      const totalMs = Math.max(1, e.auxTimerMs || TOAD_DYING_MS);
      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / totalMs, 0, 1);
      const blink = Math.floor(Math.max(0, e.phaseTimerMs) / 48) % 2 === 0;
      e.setTint(blink ? 0xffffff : 0xff6b35);

      const sc = 1.04 + progress * 0.22;
      e.setScale(sc, sc);

      this.telegraphGfx.fillStyle(0xff6b35, 0.14 + progress * 0.24);
      this.telegraphGfx.fillCircle(e.x, e.y, TOAD_WEAK_POP_RADIUS * (0.45 + progress * 0.55));
      this.telegraphGfx.lineStyle(2, 0xffaa44, 0.85);
      this.telegraphGfx.strokeCircle(e.x, e.y, TOAD_WEAK_POP_RADIUS);

      if (e.phaseTimerMs <= 0) {
        const ex = e.x;
        const ey = e.y;
        const playerDmg = Math.max(6, Math.round(this.getEffectiveContactDamage(e) * 0.65));
        const friendlyDmg = Math.max(14, Math.round(e.maxHp * 0.5));
        this.release(e);
        callbacks.onToadExplode?.(ex, ey, TOAD_WEAK_POP_RADIUS, playerDmg, friendlyDmg, true);
      }
      return;
    }

    // Swelling fuse windup -> full detonation
    if (e.behaviorPhase === 'windup') {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.35, e.knockVy * 0.35);

      const totalMs = Math.max(1, e.auxTimerMs || TOAD_FULL_FUSE_MS);
      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / totalMs, 0, 1);
      const wobble = progress > 0.55 ? Math.sin(this.elapsedMs * 0.045) * 0.05 : 0;
      const sc = 1.0 + progress * 0.48;
      e.setScale(sc + wobble, sc - wobble);

      if (e.flashMs <= 0) {
        const fastBlink = progress > 0.72 && Math.floor(this.elapsedMs / 55) % 2 === 0;
        e.setTint(fastBlink ? 0xff3b30 : 0xff9f1c);
      }

      // Amber-red filling circle r=78
      this.telegraphGfx.fillStyle(0xff6b35, 0.1 + progress * 0.12);
      this.telegraphGfx.fillCircle(e.x, e.y, TOAD_EXPLODE_RADIUS);
      this.telegraphGfx.fillStyle(0xe63946, 0.2 + progress * 0.3);
      this.telegraphGfx.fillCircle(e.x, e.y, Math.max(4, TOAD_EXPLODE_RADIUS * progress));
      this.telegraphGfx.lineStyle(2, 0xff4d4d, 0.7 + progress * 0.3);
      this.telegraphGfx.strokeCircle(e.x, e.y, TOAD_EXPLODE_RADIUS);

      if (e.phaseTimerMs <= 0) {
        const ex = e.x;
        const ey = e.y;
        const playerDmg = Math.round(this.getEffectiveContactDamage(e) * 1.5);
        const friendlyDmg = Math.max(24, Math.round(e.maxHp * 0.9));
        this.release(e);
        callbacks.onToadExplode?.(ex, ey, TOAD_EXPLODE_RADIUS, playerDmg, friendlyDmg, false);
      }
      return;
    }

    // Chase with hopping cadence
    const dist = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (dist <= 88) {
      e.behaviorPhase = 'windup';
      e.phaseTimerMs = TOAD_FULL_FUSE_MS;
      e.auxTimerMs = TOAD_FULL_FUSE_MS;
      e.setVelocity(e.knockVx * 0.3, e.knockVy * 0.3);
      if (e.flashMs <= 0) e.setTint(0xff9f1c);
      return;
    }

    const prevHop = e.auxTimerMs;
    e.auxTimerMs = (e.auxTimerMs + delta) % 620;
    const isHopping = e.auxTimerMs < 320;
    if (prevHop >= 320 && isHopping && e.flashMs <= 0) {
      e.setScale(0.88, 1.15);
    }

    const hopMult = isHopping ? 1.45 : 0.25;
    const angle = Math.atan2(py - e.y, px - e.x);
    const spd = this.getEffectiveSpeed(e, hopMult);
    e.setVelocity(
      Math.cos(angle) * spd + e.knockVx,
      Math.sin(angle) * spd + e.knockVy
    );
  }

  private updateShieldTank(
    e: PooledEnemy,
    delta: number,
    dt: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    const frenzyMult = e.frenzyMs > 0 ? 1.35 : 1;

    if (e.behaviorPhase === 'windup') {
      // Turn is frozen during windup; amber slam zone r=68 at 32px in front
      e.shieldActive = true;
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.25, e.knockVy * 0.25);
      if (e.flashMs <= 0) e.setTint(0xffc971);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 720, 0, 1);
      this.telegraphGfx.fillStyle(0xf4a261, 0.1 + progress * 0.14);
      this.telegraphGfx.fillCircle(e.targetX, e.targetY, 68);
      this.telegraphGfx.fillStyle(0xff9f1c, 0.16 + progress * 0.26);
      this.telegraphGfx.fillCircle(e.targetX, e.targetY, Math.max(6, 68 * progress));
      this.telegraphGfx.lineStyle(2, 0xffd166, 0.72 + progress * 0.28);
      this.telegraphGfx.strokeCircle(e.targetX, e.targetY, 68);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'lunge';
        e.phaseTimerMs = 140;
        if (e.flashMs <= 0) e.setTint(0xffaa44);
      }
      return;
    }

    if (e.behaviorPhase === 'lunge') {
      e.shieldActive = true;
      e.phaseTimerMs -= delta;
      const lungeSpd = 175 * e.slowFactor * frenzyMult * this.difficultySpeedMult;
      e.setVelocity(
        Math.cos(e.facingAngle) * lungeSpd + e.knockVx * 0.2,
        Math.sin(e.facingAngle) * lungeSpd + e.knockVy * 0.2
      );

      this.telegraphGfx.fillStyle(0xff9f1c, 0.34);
      this.telegraphGfx.fillCircle(e.targetX, e.targetY, 68);
      this.telegraphGfx.lineStyle(2.5, 0xffe066, 0.95);
      this.telegraphGfx.strokeCircle(e.targetX, e.targetY, 68);

      if (e.phaseTimerMs <= 0) {
        e.setVelocity(0, 0);
        e.setScale(1.26, 0.78);
        const slamDmg = Math.round(this.getEffectiveContactDamage(e) * 1.4);
        callbacks.onGolemSlam?.(e.targetX, e.targetY, 68, slamDmg);

        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 800;
        e.shieldActive = false;
        if (e.flashMs <= 0) e.setTint(0x8d99ae);
      }
      return;
    }

    if (e.behaviorPhase === 'recover') {
      e.shieldActive = false;
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.4, e.knockVy * 0.4);
      if (e.flashMs <= 0) e.setTint(0x8d99ae);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.shieldActive = true;
        e.actionTimerMs = e.def.attackCooldownMs ?? 2400;
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    // Chase: smoothly rotate facingAngle toward player at 1.35 rad/s
    e.shieldActive = true;
    const angleToPlayer = Math.atan2(py - e.y, px - e.x);
    const diff = Phaser.Math.Angle.Wrap(angleToPlayer - e.facingAngle);
    const maxTurn = GOLEM_TURN_RAD_PER_SEC * dt * (e.frenzyMs > 0 ? 1.2 : 1) * e.slowFactor;
    if (Math.abs(diff) <= maxTurn) {
      e.facingAngle = angleToPlayer;
    } else {
      e.facingAngle = Phaser.Math.Angle.Wrap(e.facingAngle + Math.sign(diff) * maxTurn);
    }

    const spd = this.getEffectiveSpeed(e);
    e.setVelocity(
      Math.cos(angleToPlayer) * spd + e.knockVx,
      Math.sin(angleToPlayer) * spd + e.knockVy
    );

    e.actionTimerMs = Math.max(0, e.actionTimerMs - delta);
    const dist = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (dist <= 96 && e.actionTimerMs <= 0) {
      e.behaviorPhase = 'windup';
      e.phaseTimerMs = 720;
      e.targetX = e.x + Math.cos(e.facingAngle) * 32;
      e.targetY = e.y + Math.sin(e.facingAngle) * 32;
      if (e.flashMs <= 0) e.setTint(0xffc971);
    }
  }

  private updatePhaseFlanker(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    playerVx: number,
    playerVy: number
  ): void {
    const frenzyMult = e.frenzyMs > 0 ? 1.35 : 1;

    if (e.behaviorPhase === 'windup') {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.3, e.knockVy * 0.3);
      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 260, 0, 1);
      e.setAlpha(1 - progress * 0.55);
      if (e.flashMs <= 0) e.setTint(0xff4da6);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'phase';
        e.phaseTimerMs = 650;
        e.isIntangible = true;
        e.setAlpha(0.15);
        e.shadow.setVisible(false);
        const body = e.body as Phaser.Physics.Arcade.Body;
        body.stop();
        body.enable = false;

        e.phaseOriginX = e.x;
        e.phaseOriginY = e.y;

        // Intercept point along player's velocity vector (0.52s lead), with safe flank offset if stationary
        let tx = px + playerVx * 0.52;
        let ty = py + playerVy * 0.52;
        const offsetFromPlayer = Math.hypot(tx - px, ty - py);
        if (offsetFromPlayer < 76) {
          const flankAngle =
            Math.atan2(py - e.y, px - e.x) + (e.aiTickOffset % 2 === 0 ? 0.85 : -0.85);
          tx = px + Math.cos(flankAngle) * 86;
          ty = py + Math.sin(flankAngle) * 86;
        }
        const emerged = this.snapWalkable(tx, ty);
        e.targetX = emerged.x;
        e.targetY = emerged.y;
      }
      return;
    }

    if (e.behaviorPhase === 'phase') {
      e.phaseTimerMs -= delta;
      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 650, 0, 1);
      e.setPosition(
        Phaser.Math.Linear(e.phaseOriginX, e.targetX, progress),
        Phaser.Math.Linear(e.phaseOriginY, e.targetY, progress)
      );

      // Draw crimson diamond rift telegraph at emerge target
      const tx = e.targetX;
      const ty = e.targetY;
      const rh = 11 + progress * 15;
      const rw = rh * 0.68;

      this.telegraphGfx.fillStyle(0xb5175c, 0.2 + progress * 0.32);
      this.telegraphGfx.beginPath();
      this.telegraphGfx.moveTo(tx, ty - rh);
      this.telegraphGfx.lineTo(tx + rw, ty);
      this.telegraphGfx.lineTo(tx, ty + rh);
      this.telegraphGfx.lineTo(tx - rw, ty);
      this.telegraphGfx.closePath();
      this.telegraphGfx.fillPath();

      this.telegraphGfx.lineStyle(2, 0xff4da6, 0.72 + progress * 0.28);
      this.telegraphGfx.beginPath();
      this.telegraphGfx.moveTo(tx, ty - rh);
      this.telegraphGfx.lineTo(tx + rw, ty);
      this.telegraphGfx.lineTo(tx, ty + rh);
      this.telegraphGfx.lineTo(tx - rw, ty);
      this.telegraphGfx.closePath();
      this.telegraphGfx.strokePath();

      // Bright core slit
      this.telegraphGfx.lineStyle(1.5, 0xffcce6, 0.65 + progress * 0.35);
      this.telegraphGfx.lineBetween(tx, ty - rh * 0.6, tx, ty + rh * 0.6);

      if (e.phaseTimerMs <= 0) {
        e.setPosition(tx, ty);
        e.isIntangible = false;
        e.setAlpha(1);
        e.shadow.setVisible(true);
        const body = e.body as Phaser.Physics.Arcade.Body;
        body.enable = true;
        body.reset(tx, ty);

        e.behaviorPhase = 'lunge';
        e.phaseTimerMs = 220;
        e.facingAngle = Math.atan2(py - ty, px - tx);
        e.setScale(1.26, 0.76);
        if (e.flashMs <= 0) e.setTint(0xff4da6);
      }
      return;
    }

    if (e.behaviorPhase === 'lunge') {
      e.phaseTimerMs -= delta;
      const lungeSpd = 290 * e.slowFactor * frenzyMult * this.difficultySpeedMult;
      e.setVelocity(
        Math.cos(e.facingAngle) * lungeSpd + e.knockVx * 0.4,
        Math.sin(e.facingAngle) * lungeSpd + e.knockVy * 0.4
      );

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 900;
        e.vulnMult = 1.25;
        e.setVelocity(0, 0);
        if (e.flashMs <= 0) e.setTint(0xd8a8ff);
      }
      return;
    }

    if (e.behaviorPhase === 'recover') {
      e.vulnMult = 1.25;
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.5, e.knockVy * 0.5);
      if (e.flashMs <= 0) e.setTint(0xd8a8ff);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.vulnMult = 1;
        e.actionTimerMs = e.def.attackCooldownMs ?? 2900;
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    // Chase
    e.vulnMult = 1;
    e.isIntangible = false;
    const angle = Math.atan2(py - e.y, px - e.x);
    const spd = this.getEffectiveSpeed(e);
    e.setVelocity(
      Math.cos(angle) * spd + e.knockVx,
      Math.sin(angle) * spd + e.knockVy
    );

    e.actionTimerMs -= delta;
    const dist = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (e.actionTimerMs <= 0 && dist < 380 && dist > 64) {
      e.behaviorPhase = 'windup';
      e.phaseTimerMs = 260;
      e.setVelocity(0, 0);
      if (e.flashMs <= 0) e.setTint(0xff4da6);
    }
  }

  private updateBufferSummoner(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    // Even cycle: 2600ms ruby frenzy channel aura
    if (e.behaviorPhase === 'channel') {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.3, e.knockVy * 0.3);
      if (e.flashMs <= 0) e.setTint(0xff3366);

      const pulse = 0.55 + Math.sin(this.elapsedMs * 0.014) * 0.25;
      this.telegraphGfx.fillStyle(0xb5174a, 0.07 + pulse * 0.06);
      this.telegraphGfx.fillCircle(e.x, e.y, CULT_AURA_RADIUS);
      this.telegraphGfx.lineStyle(2, 0xff2a55, 0.65 + pulse * 0.25);
      this.telegraphGfx.strokeCircle(e.x, e.y, CULT_AURA_RADIUS);

      const rSq = CULT_AURA_RADIUS * CULT_AURA_RADIUS;
      let beamsDrawn = 0;
      for (let i = 0; i < this.active.length; i++) {
        const ally = this.active[i];
        if (ally === e || !ally.active || ally.isIntangible || ally.behaviorPhase === 'dying') {
          continue;
        }
        const adx = ally.x - e.x;
        const ady = ally.y - e.y;
        if (adx * adx + ady * ady <= rSq) {
          ally.frenzyMs = Math.max(ally.frenzyMs, 1200);
          if (beamsDrawn < 12) {
            this.telegraphGfx.lineStyle(1.5, 0xff4d6d, 0.45 + pulse * 0.25);
            this.telegraphGfx.lineBetween(e.x, e.y, ally.x, ally.y);
            beamsDrawn++;
          }
        }
      }

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.channelDamageTaken = 0;
        e.cycleCount++;
        e.actionTimerMs = e.def.attackCooldownMs ?? 3200;
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    // Odd cycle: 1100ms triple crimson summon circle windup
    if (e.behaviorPhase === 'windup') {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.35, e.knockVy * 0.35);
      if (e.flashMs <= 0) e.setTint(0xe040fb);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 1100, 0, 1);
      const stepAngle = (Math.PI * 2) / 3;

      for (let k = 0; k < 3; k++) {
        const a = e.facingAngle + k * stepAngle;
        const pt = this.snapWalkable(
          e.phaseOriginX + Math.cos(a) * CULT_SUMMON_OFFSET,
          e.phaseOriginY + Math.sin(a) * CULT_SUMMON_OFFSET
        );
        const sx = pt.x;
        const sy = pt.y;

        this.telegraphGfx.lineStyle(1, 0xff4d6d, 0.3);
        this.telegraphGfx.lineBetween(e.x, e.y, sx, sy);
        this.telegraphGfx.fillStyle(0xd90429, 0.14 + progress * 0.28);
        this.telegraphGfx.fillCircle(sx, sy, 18 * (0.4 + progress * 0.6));
        this.telegraphGfx.lineStyle(2, 0xff4d6d, 0.72 + progress * 0.28);
        this.telegraphGfx.strokeCircle(sx, sy, 18);
      }

      if (e.phaseTimerMs <= 0) {
        for (let k = 0; k < 3; k++) {
          const a = e.facingAngle + k * stepAngle;
          const pt = this.snapWalkable(
            e.phaseOriginX + Math.cos(a) * CULT_SUMMON_OFFSET,
            e.phaseOriginY + Math.sin(a) * CULT_SUMMON_OFFSET
          );
          callbacks.onCultSummon?.(pt.x, pt.y);
        }
        e.behaviorPhase = 'chase';
        e.cycleCount++;
        e.actionTimerMs = e.def.attackCooldownMs ?? 3400;
        e.setScale(1.18, 0.86);
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    // Maintain 260-340px band from player
    const dx = px - e.x;
    const dy = py - e.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const spd = this.getEffectiveSpeed(e);

    let vx = 0;
    let vy = 0;
    if (dist > 340) {
      vx = Math.cos(angle) * spd;
      vy = Math.sin(angle) * spd;
    } else if (dist < 260) {
      vx = -Math.cos(angle) * spd * 0.75;
      vy = -Math.sin(angle) * spd * 0.75;
    } else {
      const strafeDir = e.aiTickOffset % 2 === 0 ? 1 : -1;
      const strafeA = angle + (Math.PI * 0.5) * strafeDir;
      vx = Math.cos(strafeA) * spd * 0.35;
      vy = Math.sin(strafeA) * spd * 0.35;
    }
    e.setVelocity(vx + e.knockVx, vy + e.knockVy);

    e.actionTimerMs -= delta;
    if (e.actionTimerMs <= 0 && dist < 440) {
      if (e.cycleCount % 2 === 0) {
        // Count nearby allies in 210px without allocating
        const rSq = CULT_AURA_RADIUS * CULT_AURA_RADIUS;
        let alliesInRange = 0;
        for (let i = 0; i < this.active.length; i++) {
          const ally = this.active[i];
          if (ally === e || !ally.active || ally.isIntangible || ally.behaviorPhase === 'dying') {
            continue;
          }
          const adx = ally.x - e.x;
          const ady = ally.y - e.y;
          if (adx * adx + ady * ady <= rSq) {
            alliesInRange++;
            if (alliesInRange >= 2) break;
          }
        }

        if (alliesInRange >= 2) {
          e.behaviorPhase = 'channel';
          e.phaseTimerMs = 2600;
          e.channelDamageTaken = 0;
          if (e.flashMs <= 0) e.setTint(0xff3366);
          return;
        }
        // Fewer than 2 allies nearby: summon first, then next cycle (even) will frenzy them
        e.cycleCount = 1;
      }

      e.behaviorPhase = 'windup';
      e.phaseTimerMs = 1100;
      e.phaseOriginX = e.x;
      e.phaseOriginY = e.y;
      e.facingAngle = angle;
      if (e.flashMs <= 0) e.setTint(0xe040fb);
    }
  }

  private scaleBossDamage(e: PooledEnemy, baseDamage: number): number {
    const mult = e.contactDamage / Math.max(1, e.def.contactDamage);
    return Math.max(1, Math.round(baseDamage * mult));
  }

  private triggerBossPhaseShift(e: PooledEnemy, callbacks: EnemyUpdateCallbacks): void {
    e.bossPhaseShiftMs = BOSS_PHASE_SHIFT_MS;
    e.behaviorPhase = 'chase';
    e.phaseTimerMs = 0;
    e.auxTimerMs = 0;
    e.bossSubStep = 0;
    e.bossDashThroughPillars = false;
    e.vulnMult = 1;
    e.bossWarningLabel = '';
    e.actionTimerMs = 650;
    e.setVelocity(0, 0);
    e.setScale(1.26, 0.8);
    soundFX.play('boss');

    let title = 'ЯРОСТЬ БОССА';
    let color = '#ff2950';

    if (e.def.behavior === 'boss_hand') {
      title = 'КОСТЯНАЯ ЯРОСТЬ';
      color = '#ff2950';
    } else if (e.def.behavior === 'boss_bell') {
      title = 'ТРЕСНУВШИЙ КОЛОКОЛ';
      color = '#ff8c2b';
    } else if (e.def.behavior === 'boss_stag') {
      if (e.bossPhase === 2) {
        title = 'КРОВАВАЯ ТРАВЛЯ';
        color = '#ff1f4b';
      } else {
        title = 'КРОВАВЫЙ КРУГ ОХОТЫ';
        color = '#ff1f4b';
        e.bossWarningLabel = '▲ КРОВАВЫЙ КРУГ!';
        callbacks.onBossBloodRing?.(e.x, e.y);
      }
    }

    callbacks.onBossPhaseShift?.(e.def.name, e.bossPhase, title, color);
  }

  private updateBossPhaseShift(e: PooledEnemy): void {
    e.setVelocity(0, 0);
    e.bossDashThroughPillars = false;

    const progress = Phaser.Math.Clamp(
      1 - Math.max(0, e.bossPhaseShiftMs) / BOSS_PHASE_SHIFT_MS,
      0,
      1
    );
    const bossColor = e.def.bossColor ?? 0xff2950;
    const blink = Math.floor(e.bossPhaseShiftMs / 65) % 2 === 0;
    if (e.flashMs <= 0) {
      e.setTint(blink ? 0xffffff : bossColor);
    }

    // Expanding phase-shift shockwave ring on shared telegraphGfx
    const outerR = 32 + progress * 118;
    const innerR = 20 + progress * 74;
    this.telegraphGfx.lineStyle(4, bossColor, (1 - progress) * 0.9);
    this.telegraphGfx.strokeCircle(e.x, e.y, outerR);
    this.telegraphGfx.lineStyle(2, 0xffffff, (1 - progress) * 0.75);
    this.telegraphGfx.strokeCircle(e.x, e.y, innerR);
    this.telegraphGfx.fillStyle(bossColor, (1 - progress) * 0.16);
    this.telegraphGfx.fillCircle(e.x, e.y, innerR);
  }

  /**
   * Boss #1 — «Огромная рука скелета» (2 phases: <50% «КОСТЯНАЯ ЯРОСТЬ»).
   * Cycles:
   *  - Attack 0: Рывок-удар (r=78) / Двойной перенаведённый удар в Ф2 (r=90 + 4 осколка крестом)
   *  - Attack 1: Веер костяных осколков (5 shards; Ф2: 5 + 6 offset double volley)
   *  - Attack 2 (Ф2 only): Щелчок пальцами (призыв 2× rabbit + 1× slime + 6 осколков по кругу)
   */
  private updateBossHand(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    const frenzyMult = e.frenzyMs > 0 ? 1.35 : 1;
    const angleToPlayer = Math.atan2(py - e.y, px - e.x);
    const phase2 = e.bossPhase >= 2;

    if (e.behaviorPhase === 'recover') {
      e.phaseTimerMs -= delta;
      e.bossDashThroughPillars = false;
      e.setVelocity(e.knockVx * 0.35, e.knockVy * 0.35);
      if (e.flashMs <= 0) e.setTint(0xd8a8ff);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.vulnMult = 1;
        e.bossWarningLabel = '';
        e.actionTimerMs = phase2 ? 1950 : (e.def.attackCooldownMs ?? 2900);
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    // Attack 0: Рывок-удар / Двойной удар в Ф2
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 0) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.25, e.knockVy * 0.25);
      if (e.flashMs <= 0) e.setTint(0xd88cff);

      const radius = e.bossSubStep === 0 ? 78 : 90;
      const totalMs = Math.max(1, e.auxTimerMs);
      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / totalMs, 0, 1);

      this.telegraphGfx.lineStyle(2, 0xff4d6d, 0.3 + progress * 0.3);
      this.telegraphGfx.lineBetween(e.x, e.y, e.targetX, e.targetY);
      this.telegraphGfx.fillStyle(0xe63946, 0.1 + progress * 0.12);
      this.telegraphGfx.fillCircle(e.targetX, e.targetY, radius);
      this.telegraphGfx.fillStyle(0xe63946, 0.18 + progress * 0.3);
      this.telegraphGfx.fillCircle(e.targetX, e.targetY, radius * (0.25 + progress * 0.75));
      this.telegraphGfx.lineStyle(2.5, 0xff4d6d, 0.85);
      this.telegraphGfx.strokeCircle(e.targetX, e.targetY, radius);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'lunge';
        e.phaseTimerMs = 540;
        e.bossDashThroughPillars = true;
        if (e.flashMs <= 0) e.setTint(0xff4d6d);
      }
      return;
    }

    if (e.behaviorPhase === 'lunge' && e.bossAttackId === 0) {
      e.phaseTimerMs -= delta;
      e.bossDashThroughPillars = true;
      const dx = e.targetX - e.x;
      const dy = e.targetY - e.y;
      const dist = Math.hypot(dx, dy);
      const lungeAngle = Math.atan2(dy, dx);
      const baseLungeSpeed = Math.max(460, Math.min(680, dist / 0.34));
      const slamSpeed = baseLungeSpeed * e.slowFactor * frenzyMult * this.difficultySpeedMult;
      const radius = e.bossSubStep === 0 ? 78 : 90;

      if (dist > 20 && e.phaseTimerMs > 0) {
        e.setVelocity(Math.cos(lungeAngle) * slamSpeed, Math.sin(lungeAngle) * slamSpeed);
        this.telegraphGfx.fillStyle(0xe63946, 0.34);
        this.telegraphGfx.fillCircle(e.targetX, e.targetY, radius);
        this.telegraphGfx.lineStyle(2.5, 0xff4d6d, 0.95);
        this.telegraphGfx.strokeCircle(e.targetX, e.targetY, radius);
      } else {
        e.setVelocity(0, 0);
        e.bossDashThroughPillars = false;
        e.setScale(1.3, 0.76);

        const slamDmg = Math.round(
          this.getEffectiveContactDamage(e) * (e.bossSubStep === 0 ? 1.25 : 1.35)
        );
        callbacks.onBossSlam(e.x, e.y, radius, slamDmg);

        if (phase2 && e.bossSubStep === 0) {
          // Chain into 2nd retargeted slam (480ms telegraph, r=90)
          e.bossSubStep = 1;
          e.behaviorPhase = 'windup';
          e.phaseTimerMs = 480;
          e.auxTimerMs = 480;
          const retargetAngle = Math.atan2(py - e.y, px - e.x);
          const retargetDist = Math.min(230, Phaser.Math.Distance.Between(e.x, e.y, px, py));
          e.targetX = this.clampWorldX(e.x + Math.cos(retargetAngle) * retargetDist);
          e.targetY = this.clampWorldY(e.y + Math.sin(retargetAngle) * retargetDist);
          e.bossWarningLabel = '▲ ПОВТОРНЫЙ УДАР!';
          if (e.flashMs <= 0) e.setTint(0xd88cff);
        } else {
          if (phase2 && e.bossSubStep === 1) {
            // 4 bone shards in a cross
            const shardDmg = this.scaleBossDamage(e, 14);
            for (let k = 0; k < 4; k++) {
              callbacks.onBossShoot?.(
                e.x,
                e.y,
                k * (Math.PI * 0.5),
                285,
                shardDmg,
                'boss_bone_shard'
              );
            }
            soundFX.play('bone');
          }

          e.behaviorPhase = 'recover';
          e.phaseTimerMs = phase2 ? 950 : 750;
          e.vulnMult = phase2 ? 1.2 : 1.15;
          e.bossWarningLabel = '';
          e.cycleCount++;
        }
      }
      return;
    }

    // Attack 1: Веер костяных осколков
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 1) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.25, e.knockVy * 0.25);
      if (e.flashMs <= 0) e.setTint(0xff99ac);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 580, 0, 1);
      if (progress < 0.55) {
        e.bossAimAngle = angleToPlayer;
      }

      // Draw 5 fan telegraph rays on shared telegraphGfx
      const rayLen = 255;
      for (let k = 0; k < 5; k++) {
        const a = e.bossAimAngle + (k - 2) * 0.24;
        const ex = e.x + Math.cos(a) * rayLen;
        const ey = e.y + Math.sin(a) * rayLen;
        this.telegraphGfx.lineStyle(5, 0xe63946, 0.16 + progress * 0.18);
        this.telegraphGfx.lineBetween(e.x, e.y, ex, ey);
        this.telegraphGfx.lineStyle(2, 0xffe5ec, 0.65 + progress * 0.35);
        this.telegraphGfx.lineBetween(e.x, e.y, ex, ey);
      }

      if (e.phaseTimerMs <= 0) {
        const shardDmg = this.scaleBossDamage(e, 14);
        for (let k = 0; k < 5; k++) {
          const a = e.bossAimAngle + (k - 2) * 0.24;
          callbacks.onBossShoot?.(e.x, e.y, a, 285, shardDmg, 'boss_bone_shard');
        }
        soundFX.play('bone');
        e.setScale(1.18, 0.85);

        if (phase2) {
          e.behaviorPhase = 'channel';
          e.phaseTimerMs = 340;
          e.auxTimerMs = 340;
          e.bossSubStep = 1;
        } else {
          e.behaviorPhase = 'recover';
          e.phaseTimerMs = 600;
          e.vulnMult = 1.1;
          e.bossWarningLabel = '';
          e.cycleCount++;
        }
      }
      return;
    }

    if (e.behaviorPhase === 'channel' && e.bossAttackId === 1) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.25, e.knockVy * 0.25);
      if (e.flashMs <= 0) e.setTint(0xff4d6d);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 340, 0, 1);
      const rayLen = 255;
      for (let k = 0; k < 6; k++) {
        const a = e.bossAimAngle + (k - 2.5) * 0.24;
        const ex = e.x + Math.cos(a) * rayLen;
        const ey = e.y + Math.sin(a) * rayLen;
        this.telegraphGfx.lineStyle(4, 0xe63946, 0.18 + progress * 0.22);
        this.telegraphGfx.lineBetween(e.x, e.y, ex, ey);
        this.telegraphGfx.lineStyle(1.8, 0xffe5ec, 0.7 + progress * 0.3);
        this.telegraphGfx.lineBetween(e.x, e.y, ex, ey);
      }

      if (e.phaseTimerMs <= 0) {
        const shardDmg = this.scaleBossDamage(e, 14);
        for (let k = 0; k < 6; k++) {
          const a = e.bossAimAngle + (k - 2.5) * 0.24;
          callbacks.onBossShoot?.(e.x, e.y, a, 285, shardDmg, 'boss_bone_shard');
        }
        soundFX.play('bone', { pitchSemitones: 2 });
        e.setScale(1.2, 0.84);

        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 600;
        e.vulnMult = 1.1;
        e.bossWarningLabel = '';
        e.cycleCount++;
      }
      return;
    }

    // Attack 2 (Phase 2 only): Щелчок пальцами (призыв 2× rabbit + 1× slime + 6 осколков по кругу)
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 2) {
      e.phaseTimerMs -= delta;
      e.setVelocity(0, 0);
      if (e.flashMs <= 0) e.setTint(0xe040fb);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 720, 0, 1);
      const step = (Math.PI * 2) / 3;
      const ringDist = 72;

      for (let k = 0; k < 3; k++) {
        const a = e.bossAimAngle + k * step;
        const pt = this.snapWalkable(
          e.bossAnchorX + Math.cos(a) * ringDist,
          e.bossAnchorY + Math.sin(a) * ringDist
        );
        const sx = pt.x;
        const sy = pt.y;

        this.telegraphGfx.lineStyle(1.5, 0xff4d6d, 0.35 + progress * 0.3);
        this.telegraphGfx.lineBetween(e.x, e.y, sx, sy);
        this.telegraphGfx.fillStyle(0xd90429, 0.14 + progress * 0.28);
        this.telegraphGfx.fillCircle(sx, sy, 22 * (0.4 + progress * 0.6));
        this.telegraphGfx.lineStyle(2, 0xff4d6d, 0.78 + progress * 0.22);
        this.telegraphGfx.strokeCircle(sx, sy, 22);
      }

      if (e.phaseTimerMs <= 0) {
        for (let k = 0; k < 3; k++) {
          const a = e.bossAimAngle + k * step;
          const pt = this.snapWalkable(
            e.bossAnchorX + Math.cos(a) * ringDist,
            e.bossAnchorY + Math.sin(a) * ringDist
          );
          const summonId: EnemyId = k < 2 ? 'rabbit' : 'slime';
          callbacks.onBossSummon?.(summonId, pt.x, pt.y);
        }

        const shardDmg = this.scaleBossDamage(e, 14);
        const radialStep = (Math.PI * 2) / 6;
        for (let k = 0; k < 6; k++) {
          callbacks.onBossShoot?.(
            e.x,
            e.y,
            e.bossAimAngle + k * radialStep,
            285,
            shardDmg,
            'boss_bone_shard'
          );
        }

        soundFX.play('summon');
        soundFX.play('bone');
        e.setScale(1.25, 0.8);

        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 850;
        e.vulnMult = 1.15;
        e.bossWarningLabel = '';
        e.cycleCount++;
      }
      return;
    }

    // Chase state
    e.bossDashThroughPillars = false;
    e.vulnMult = 1;
    const chaseSpd = this.getEffectiveSpeed(e, phase2 ? 1.14 : 1);
    e.setVelocity(
      Math.cos(angleToPlayer) * chaseSpd + e.knockVx,
      Math.sin(angleToPlayer) * chaseSpd + e.knockVy
    );

    e.actionTimerMs -= delta;
    const distToPlayer = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (e.actionTimerMs <= 0 && distToPlayer < 460) {
      const attackId = phase2 ? e.cycleCount % 3 : e.cycleCount % 2;
      e.bossAttackId = attackId;
      e.bossSubStep = 0;

      if (attackId === 0) {
        const windupMs = phase2 ? 620 : 680;
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = windupMs;
        e.auxTimerMs = windupMs;
        const slamDist = Math.min(230, distToPlayer);
        e.targetX = this.clampWorldX(e.x + Math.cos(angleToPlayer) * slamDist);
        e.targetY = this.clampWorldY(e.y + Math.sin(angleToPlayer) * slamDist);
        e.bossWarningLabel = phase2 ? '▲ ДВОЙНОЙ УДАР!' : '▲ РЫВОК-УДАР!';
      } else if (attackId === 1) {
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = 580;
        e.auxTimerMs = 580;
        e.bossAimAngle = angleToPlayer;
        e.bossWarningLabel = '▲ КОСТЯНОЙ ВЕЕР!';
      } else {
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = 720;
        e.auxTimerMs = 720;
        e.bossAnchorX = e.x;
        e.bossAnchorY = e.y;
        e.bossAimAngle = angleToPlayer;
        e.bossWarningLabel = '▲ ЩЕЛЧОК — ПРИЗЫВ!';
      }
    }
  }

  /**
   * Boss #2 — «Звонарь Склепа» (2 phases: <55% «ТРЕСНУВШИЙ КОЛОКОЛ»).
   * Cycles:
   *  - Attack 0: Погребальный Набат (800ms golden contracting ring -> bell ring; Ф2: 2nd ring after 680ms)
   *  - Attack 1: Проклятые Колокола (3 / Ф2: 5 cross consecration zones r=66)
   *  - Attack 2: Зов Склепа (650ms -> buff allies 420px frenzyMs=3600 + 5/8 bell_echo_orb + Ф2: 2× rabbit)
   */
  private updateBossBell(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    const angleToPlayer = Math.atan2(py - e.y, px - e.x);
    const phase2 = e.bossPhase >= 2;

    if (e.behaviorPhase === 'recover') {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.3, e.knockVy * 0.3);
      if (e.flashMs <= 0) e.setTint(0xd8a8ff);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.vulnMult = 1;
        e.bossWarningLabel = '';
        e.actionTimerMs = phase2 ? 2100 : (e.def.attackCooldownMs ?? 2800);
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    // Attack 0: Погребальный Набат
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 0) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.2, e.knockVy * 0.2);
      if (e.flashMs <= 0) e.setTint(0xffc857);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 800, 0, 1);
      const ringR = 148 - progress * 120;

      // Golden contracting ring on shared telegraphGfx
      this.telegraphGfx.lineStyle(6, 0xff8c2b, 0.22 + progress * 0.25);
      this.telegraphGfx.strokeCircle(e.x, e.y, ringR);
      this.telegraphGfx.lineStyle(2.5, 0xffe066, 0.78 + progress * 0.22);
      this.telegraphGfx.strokeCircle(e.x, e.y, ringR);
      this.telegraphGfx.fillStyle(0xffb703, 0.14 + progress * 0.28);
      this.telegraphGfx.fillCircle(e.x, e.y, 16 + progress * 24);

      if (e.phaseTimerMs <= 0) {
        soundFX.play('bellToll');
        e.setScale(1.28, 0.78);
        callbacks.onBossBellRing?.(
          e.x,
          e.y,
          350,
          phase2 ? 260 : 235,
          this.scaleBossDamage(e, phase2 ? 26 : 24)
        );

        if (phase2 && e.bossSubStep === 0) {
          e.bossSubStep = 1;
          e.behaviorPhase = 'channel';
          e.phaseTimerMs = 680;
          e.auxTimerMs = 680;
        } else {
          e.behaviorPhase = 'recover';
          e.phaseTimerMs = 850;
          e.vulnMult = 1.2;
          e.bossWarningLabel = '';
          e.cycleCount++;
        }
      }
      return;
    }

    if (e.behaviorPhase === 'channel' && e.bossAttackId === 0) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.2, e.knockVy * 0.2);
      if (e.flashMs <= 0) e.setTint(0xffb703);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 680, 0, 1);
      const ringR = 132 - progress * 104;

      this.telegraphGfx.lineStyle(5, 0xff8c2b, 0.26 + progress * 0.28);
      this.telegraphGfx.strokeCircle(e.x, e.y, ringR);
      this.telegraphGfx.lineStyle(2.5, 0xffe066, 0.8 + progress * 0.2);
      this.telegraphGfx.strokeCircle(e.x, e.y, ringR);
      this.telegraphGfx.fillStyle(0xffb703, 0.18 + progress * 0.3);
      this.telegraphGfx.fillCircle(e.x, e.y, 18 + progress * 24);

      if (e.phaseTimerMs <= 0) {
        soundFX.play('bellToll', { pitchSemitones: -2 });
        e.setScale(1.28, 0.78);
        callbacks.onBossBellRing?.(
          e.x,
          e.y,
          350,
          260,
          this.scaleBossDamage(e, 26)
        );

        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 850;
        e.vulnMult = 1.2;
        e.bossWarningLabel = '';
        e.cycleCount++;
      }
      return;
    }

    // Attack 1: Проклятые Колокола (3 zones; Ф2: 5 zones in a cross around player)
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 1) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.2, e.knockVy * 0.2);
      if (e.flashMs <= 0) e.setTint(0xff9f1c);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 420, 0, 1);
      this.telegraphGfx.lineStyle(2.5, 0xff8c2b, 0.6 + progress * 0.4);
      this.telegraphGfx.strokeCircle(e.x, e.y, 34 + progress * 22);
      this.telegraphGfx.fillStyle(0xff8c2b, 0.1 + progress * 0.18);
      this.telegraphGfx.fillCircle(e.x, e.y, 30 + progress * 14);

      if (e.phaseTimerMs <= 0) {
        const telegraphMs = phase2 ? 900 : 1000;
        const zoneDmg = this.scaleBossDamage(e, 26);
        const cx = this.clampWorldX(px, 76);
        const cy = this.clampWorldY(py, 76);

        // Center zone on player
        callbacks.onBossConsecration?.(cx, cy, 66, telegraphMs, zoneDmg);

        if (phase2) {
          // 5 zones in a cross around player
          const crossOffset = 112;
          callbacks.onBossConsecration?.(
            this.clampWorldX(cx + crossOffset, 76),
            cy,
            66,
            telegraphMs,
            zoneDmg
          );
          callbacks.onBossConsecration?.(
            this.clampWorldX(cx - crossOffset, 76),
            cy,
            66,
            telegraphMs,
            zoneDmg
          );
          callbacks.onBossConsecration?.(
            cx,
            this.clampWorldY(cy + crossOffset, 76),
            66,
            telegraphMs,
            zoneDmg
          );
          callbacks.onBossConsecration?.(
            cx,
            this.clampWorldY(cy - crossOffset, 76),
            66,
            telegraphMs,
            zoneDmg
          );
        } else {
          // 3 zones: center + 2 flanking along perpendicular axis
          const perp = angleToPlayer + Math.PI * 0.5;
          const flankDist = 112;
          callbacks.onBossConsecration?.(
            this.clampWorldX(cx + Math.cos(perp) * flankDist, 76),
            this.clampWorldY(cy + Math.sin(perp) * flankDist, 76),
            66,
            telegraphMs,
            zoneDmg
          );
          callbacks.onBossConsecration?.(
            this.clampWorldX(cx - Math.cos(perp) * flankDist, 76),
            this.clampWorldY(cy - Math.sin(perp) * flankDist, 76),
            66,
            telegraphMs,
            zoneDmg
          );
        }

        soundFX.play('cultChant');
        e.setScale(1.2, 0.84);

        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 650;
        e.vulnMult = 1.1;
        e.bossWarningLabel = '';
        e.cycleCount++;
      }
      return;
    }

    // Attack 2: Зов Склепа (650ms telegraph -> buff allies 420px + 5/8 bell_echo_orb + Ф2 2× rabbit)
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 2) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.2, e.knockVy * 0.2);
      if (e.flashMs <= 0) e.setTint(0xff6b35);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 650, 0, 1);
      // Faint 420px buff boundary + rising inner wave
      this.telegraphGfx.lineStyle(1.5, 0xff4d6d, 0.2 + progress * 0.25);
      this.telegraphGfx.strokeCircle(e.x, e.y, 420);
      this.telegraphGfx.lineStyle(3, 0xff8c2b, 0.55 + progress * 0.45);
      this.telegraphGfx.strokeCircle(e.x, e.y, 32 + progress * 140);
      this.telegraphGfx.fillStyle(0xff8c2b, 0.1 + progress * 0.14);
      this.telegraphGfx.fillCircle(e.x, e.y, 32 + progress * 140);

      if (e.phaseTimerMs <= 0) {
        // Buff allied mobs in 420px with frenzyMs = 3600
        const rSq = 420 * 420;
        for (let i = 0; i < this.active.length; i++) {
          const ally = this.active[i];
          if (ally === e || !ally.active || ally.isIntangible || ally.behaviorPhase === 'dying') {
            continue;
          }
          const adx = ally.x - e.x;
          const ady = ally.y - e.y;
          if (adx * adx + ady * ady <= rSq) {
            ally.frenzyMs = Math.max(ally.frenzyMs, 3600);
          }
        }

        // Fire 5 (Ф2: 8) bell_echo_orb in a circle
        const orbCount = phase2 ? 8 : 5;
        const orbDmg = this.scaleBossDamage(e, 16);
        const step = (Math.PI * 2) / orbCount;
        for (let k = 0; k < orbCount; k++) {
          callbacks.onBossShoot?.(
            e.x,
            e.y,
            e.bossAimAngle + k * step,
            220,
            orbDmg,
            'bell_echo_orb'
          );
        }

        // Phase 2: summon 2× rabbit
        if (phase2) {
          const perp = e.bossAimAngle + Math.PI * 0.5;
          const pt1 = this.snapWalkable(
            e.x + Math.cos(perp) * 68,
            e.y + Math.sin(perp) * 68
          );
          const pt2 = this.snapWalkable(
            e.x - Math.cos(perp) * 68,
            e.y - Math.sin(perp) * 68
          );
          callbacks.onBossSummon?.('rabbit', pt1.x, pt1.y);
          callbacks.onBossSummon?.('rabbit', pt2.x, pt2.y);
          soundFX.play('summon');
        }

        soundFX.play('cultChant');
        e.setScale(1.24, 0.8);

        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 900;
        e.vulnMult = 1.15;
        e.bossWarningLabel = '';
        e.cycleCount++;
      }
      return;
    }

    // Chase state
    e.vulnMult = 1;
    const chaseSpd = this.getEffectiveSpeed(e, phase2 ? 1.12 : 1);
    e.setVelocity(
      Math.cos(angleToPlayer) * chaseSpd + e.knockVx,
      Math.sin(angleToPlayer) * chaseSpd + e.knockVy
    );

    e.actionTimerMs -= delta;
    const distToPlayer = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (e.actionTimerMs <= 0 && distToPlayer < 520) {
      const attackId = e.cycleCount % 3;
      e.bossAttackId = attackId;
      e.bossSubStep = 0;

      if (attackId === 0) {
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = 800;
        e.auxTimerMs = 800;
        e.bossWarningLabel = '▲ НАБАТ! ПРЫГАЙ РЫВКОМ';
      } else if (attackId === 1) {
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = 420;
        e.auxTimerMs = 420;
        e.bossWarningLabel = '▲ ПРОКЛЯТЫЕ КОЛОКОЛА!';
      } else {
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = 650;
        e.auxTimerMs = 650;
        e.bossAimAngle = angleToPlayer;
        e.bossWarningLabel = '▲ ЗОВ СКЛЕПА!';
      }
    }
  }

  /**
   * Boss #3 — «Багровый Олень Бездны» (3 phases: <65% «КРОВАВАЯ ТРАВЛЯ», <30% «КРОВАВЫЙ КРУГ ОХОТЫ»).
   * Cycles:
   *  - Attack 0: Рогатый Таран / Двойной X-Таран Ф2 / Тройной Ф3 (420×42px corridor -> 620 px/s dash + 5 fire patches + Ф3 12-spear ring)
   *  - Attack 1: Спираль Багровых Копий (600ms telegraph -> 1900ms slowed channel firing 4 / Ф2+: 6 rotating crimson_spear every 220ms)
   */
  private updateBossStag(
    e: PooledEnemy,
    delta: number,
    px: number,
    py: number,
    callbacks: EnemyUpdateCallbacks
  ): void {
    const frenzyMult = e.frenzyMs > 0 ? 1.35 : 1;
    const angleToPlayer = Math.atan2(py - e.y, px - e.x);
    const phase = e.bossPhase;

    if (e.behaviorPhase === 'recover') {
      e.phaseTimerMs -= delta;
      e.bossDashThroughPillars = false;
      e.setVelocity(e.knockVx * 0.3, e.knockVy * 0.3);
      if (e.flashMs <= 0) e.setTint(0xd8a8ff);

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'chase';
        e.vulnMult = 1;
        e.bossWarningLabel = '';
        e.actionTimerMs = phase >= 3 ? 1650 : phase === 2 ? 2000 : (e.def.attackCooldownMs ?? 2500);
        if (e.flashMs <= 0) e.clearTint();
      }
      return;
    }

    // Attack 0: Рогатый Таран / Двойной X-Таран Ф2 / Тройной Ф3
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 0) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.2, e.knockVy * 0.2);
      if (e.flashMs <= 0) e.setTint(0xff4d6d);

      const totalMs = Math.max(1, e.auxTimerMs);
      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / totalMs, 0, 1);
      if (progress < 0.35) {
        e.bossAimAngle = angleToPlayer;
        e.bossAnchorX = e.x;
        e.bossAnchorY = e.y;
      }

      // Draw crimson 420×42px corridor on shared telegraphGfx
      this.drawBossCorridor(e.x, e.y, e.bossAimAngle, 420, 42, progress);

      if (e.phaseTimerMs <= 0) {
        soundFX.play('stagCharge');
        e.behaviorPhase = 'lunge';
        e.phaseTimerMs = 660;
        e.auxTimerMs = 110; // 5 fire patches spaced across 660ms charge
        e.bossDashThroughPillars = true;
        e.setScale(1.3, 0.76);
        if (e.flashMs <= 0) e.setTint(0xff1f4b);
      }
      return;
    }

    if (e.behaviorPhase === 'lunge' && e.bossAttackId === 0) {
      e.phaseTimerMs -= delta;
      e.auxTimerMs -= delta;
      e.bossDashThroughPillars = true;

      const chargeSpeed = 620 * e.slowFactor * frenzyMult * this.difficultySpeedMult;
      e.setVelocity(
        Math.cos(e.bossAimAngle) * chargeSpeed,
        Math.sin(e.bossAimAngle) * chargeSpeed
      );

      // Subtle active charge lane flash
      const remainLen = Math.max(40, (e.phaseTimerMs / 660) * 420);
      this.drawBossCorridor(e.x, e.y, e.bossAimAngle, remainLen, 42, 1);

      if (e.auxTimerMs <= 0) {
        e.auxTimerMs += 125;
        callbacks.onBossFirePatch?.(e.x, e.y);
      }

      if (e.phaseTimerMs <= 0) {
        e.setVelocity(0, 0);
        e.bossDashThroughPillars = false;
        e.bossSubStep++;

        if (e.bossSubStep < phase) {
          // Chain next dash (F2: 2nd X-charge, F3: 2nd & 3rd charges)
          const nextWindupMs = phase === 2 ? 620 : 520;
          e.behaviorPhase = 'windup';
          e.phaseTimerMs = nextWindupMs;
          e.auxTimerMs = nextWindupMs;
          e.bossAnchorX = e.x;
          e.bossAnchorY = e.y;
          e.bossAimAngle = Math.atan2(py - e.y, px - e.x);
        } else {
          if (phase >= 3) {
            // Ring of 12 crimson spears at end of F3 triple charge
            const spearDmg = this.scaleBossDamage(e, 17);
            const step = (Math.PI * 2) / 12;
            for (let k = 0; k < 12; k++) {
              callbacks.onBossShoot?.(
                e.x,
                e.y,
                e.bossAimAngle + k * step,
                235,
                spearDmg,
                'crimson_spear'
              );
            }
            soundFX.play('nova', { volume: 0.75 });
          }

          e.behaviorPhase = 'recover';
          e.phaseTimerMs = phase === 1 ? 850 : phase === 2 ? 1000 : 1150;
          e.vulnMult = phase === 1 ? 1.15 : phase === 2 ? 1.2 : 1.25;
          e.bossWarningLabel = '';
          e.cycleCount++;
        }
      }
      return;
    }

    // Attack 1: Спираль Багровых Копий
    if (e.behaviorPhase === 'windup' && e.bossAttackId === 1) {
      e.phaseTimerMs -= delta;
      e.setVelocity(e.knockVx * 0.25, e.knockVy * 0.25);
      if (e.flashMs <= 0) e.setTint(0xff4d6d);

      const progress = Phaser.Math.Clamp(1 - Math.max(0, e.phaseTimerMs) / 600, 0, 1);
      const count = phase >= 2 ? 6 : 4;
      const step = (Math.PI * 2) / count;
      const spinPreview = progress * 0.8;

      this.telegraphGfx.lineStyle(2, 0xff1f4b, 0.45 + progress * 0.45);
      this.telegraphGfx.strokeCircle(e.x, e.y, 38 + progress * 24);
      for (let k = 0; k < count; k++) {
        const a = e.bossAimAngle + spinPreview + k * step;
        const ex = e.x + Math.cos(a) * (110 + progress * 90);
        const ey = e.y + Math.sin(a) * (110 + progress * 90);
        this.telegraphGfx.lineStyle(2, 0xff4d6d, 0.55 + progress * 0.45);
        this.telegraphGfx.lineBetween(e.x, e.y, ex, ey);
      }

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'channel';
        e.phaseTimerMs = 1900;
        e.auxTimerMs = 0;
        e.bossSubStep = 0;
      }
      return;
    }

    if (e.behaviorPhase === 'channel' && e.bossAttackId === 1) {
      e.phaseTimerMs -= delta;
      e.auxTimerMs -= delta;
      if (e.flashMs <= 0) e.setTint(0xff1f4b);

      // Slowed movement during 1900ms spiral channel
      const slowSpd = this.getEffectiveSpeed(e, 0.35);
      e.setVelocity(
        Math.cos(angleToPlayer) * slowSpd + e.knockVx * 0.3,
        Math.sin(angleToPlayer) * slowSpd + e.knockVy * 0.3
      );

      const pulse = 0.55 + Math.sin(this.elapsedMs * 0.02) * 0.3;
      this.telegraphGfx.lineStyle(2.5, 0xff1f4b, pulse);
      this.telegraphGfx.strokeCircle(e.x, e.y, 44);

      if (e.auxTimerMs <= 0) {
        e.auxTimerMs += 220;
        const count = phase >= 2 ? 6 : 4;
        const step = (Math.PI * 2) / count;
        const spinOffset = e.bossSubStep * 0.24;
        const spearDmg = this.scaleBossDamage(e, 17);

        for (let k = 0; k < count; k++) {
          callbacks.onBossShoot?.(
            e.x,
            e.y,
            e.bossAimAngle + spinOffset + k * step,
            235,
            spearDmg,
            'crimson_spear'
          );
        }
        e.bossSubStep++;
        soundFX.play('bone', { pitchSemitones: -4, volume: 0.65 });
      }

      if (e.phaseTimerMs <= 0) {
        e.behaviorPhase = 'recover';
        e.phaseTimerMs = 800;
        e.vulnMult = 1.15;
        e.bossWarningLabel = '';
        e.cycleCount++;
      }
      return;
    }

    // Chase state
    e.bossDashThroughPillars = false;
    e.vulnMult = 1;
    const phaseSpdMult = phase >= 3 ? 1.18 : phase === 2 ? 1.09 : 1;
    const chaseSpd = this.getEffectiveSpeed(e, phaseSpdMult);
    e.setVelocity(
      Math.cos(angleToPlayer) * chaseSpd + e.knockVx,
      Math.sin(angleToPlayer) * chaseSpd + e.knockVy
    );

    e.actionTimerMs -= delta;
    const distToPlayer = Phaser.Math.Distance.Between(e.x, e.y, px, py);
    if (e.actionTimerMs <= 0 && distToPlayer < 560) {
      const attackId = e.cycleCount % 2;
      e.bossAttackId = attackId;
      e.bossSubStep = 0;

      if (attackId === 0) {
        const windupMs = phase === 1 ? 720 : phase === 2 ? 620 : 520;
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = windupMs;
        e.auxTimerMs = windupMs;
        e.bossAnchorX = e.x;
        e.bossAnchorY = e.y;
        e.bossAimAngle = angleToPlayer;
        e.bossWarningLabel =
          phase >= 3
            ? '▲ ТРОЙНОЙ ТАРАН!'
            : phase === 2
              ? '▲ ДВОЙНОЙ X-ТАРАН!'
              : '▲ РОГАТЫЙ ТАРАН!';
      } else {
        e.behaviorPhase = 'windup';
        e.phaseTimerMs = 600;
        e.auxTimerMs = 600;
        e.bossAimAngle = angleToPlayer;
        e.bossWarningLabel = '▲ СПИРАЛЬ КОПИЙ!';
      }
    }
  }

  private drawBossCorridor(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    progress: number
  ): void {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const hw = width * 0.5;
    const px = -sin * hw;
    const py = cos * hw;

    const ex = x + cos * length;
    const ey = y + sin * length;

    // Outer corridor footprint
    this.telegraphGfx.fillStyle(0xb5174a, 0.14 + progress * 0.12);
    this.telegraphGfx.beginPath();
    this.telegraphGfx.moveTo(x + px, y + py);
    this.telegraphGfx.lineTo(ex + px, ey + py);
    this.telegraphGfx.lineTo(ex - px, ey - py);
    this.telegraphGfx.lineTo(x - px, y - py);
    this.telegraphGfx.closePath();
    this.telegraphGfx.fillPath();

    // Filling charge meter along corridor
    const fillLen = length * progress;
    const fx = x + cos * fillLen;
    const fy = y + sin * fillLen;
    this.telegraphGfx.fillStyle(0xff1f4b, 0.22 + progress * 0.28);
    this.telegraphGfx.beginPath();
    this.telegraphGfx.moveTo(x + px, y + py);
    this.telegraphGfx.lineTo(fx + px, fy + py);
    this.telegraphGfx.lineTo(fx - px, fy - py);
    this.telegraphGfx.lineTo(x - px, y - py);
    this.telegraphGfx.closePath();
    this.telegraphGfx.fillPath();

    // Crisp corridor borders
    this.telegraphGfx.lineStyle(2, 0xff4d6d, 0.72 + progress * 0.28);
    this.telegraphGfx.beginPath();
    this.telegraphGfx.moveTo(x + px, y + py);
    this.telegraphGfx.lineTo(ex + px, ey + py);
    this.telegraphGfx.lineTo(ex - px, ey - py);
    this.telegraphGfx.lineTo(x - px, y - py);
    this.telegraphGfx.closePath();
    this.telegraphGfx.strokePath();

    // Directional chevrons inside lane
    this.telegraphGfx.lineStyle(2, 0xffccd5, 0.55 + progress * 0.4);
    for (let d = 90; d < length - 30; d += 110) {
      const cx = x + cos * d;
      const cy = y + sin * d;
      const bx = x + cos * (d - 16);
      const by = y + sin * (d - 16);
      this.telegraphGfx.lineBetween(bx + px * 0.55, by + py * 0.55, cx, cy);
      this.telegraphGfx.lineBetween(bx - px * 0.55, by - py * 0.55, cx, cy);
    }
  }

  private clampWorldX(x: number, margin = 48): number {
    const b = this.scene.physics.world.bounds;
    return Phaser.Math.Clamp(x, b.left + margin, b.right - margin);
  }

  private clampWorldY(y: number, margin = 48): number {
    const b = this.scene.physics.world.bounds;
    return Phaser.Math.Clamp(y, b.top + margin, b.bottom - margin);
  }

  private snapWalkable(x: number, y: number, margin = 20): { x: number; y: number } {
    const cx = this.clampWorldX(x);
    const cy = this.clampWorldY(y);
    if (this.dungeon && !this.dungeon.isWalkableWorld(cx, cy, margin)) {
      return this.dungeon.findNearestWalkable(cx, cy);
    }
    return { x: cx, y: cy };
  }

  private deactivate(enemy: PooledEnemy, trackCount = true): void {
    if (trackCount) {
      const cur = this.countById.get(enemy.enemyId) ?? 0;
      if (cur <= 1) {
        this.countById.delete(enemy.enemyId);
      } else {
        this.countById.set(enemy.enemyId, cur - 1);
      }
    }

    enemy.setActive(false).setVisible(false);
    enemy.setAlpha(1);
    enemy.anims.stop();
    enemy.shadow.setVisible(false);
    enemy.projectileDamage = 0;
    enemy.knockVx = 0;
    enemy.knockVy = 0;
    enemy.flashMs = 0;
    enemy.slowMs = 0;
    enemy.slowFactor = 1;
    enemy.acidMs = 0;
    enemy.acidVulnMult = 1;
    enemy.markedMs = 0;
    enemy.phaseTimerMs = 0;
    enemy.targetX = 0;
    enemy.targetY = 0;
    enemy.facingAngle = 0;
    enemy.phaseOriginX = 0;
    enemy.phaseOriginY = 0;
    enemy.auxTimerMs = 0;
    enemy.cycleCount = 0;
    enemy.channelDamageTaken = 0;
    enemy.frenzyMs = 0;
    enemy.vulnMult = 1;
    enemy.isIntangible = false;
    enemy.shieldActive = false;
    enemy.isSummoned = false;
    enemy.bossPhase = 1;
    enemy.bossAttackId = 0;
    enemy.bossSubStep = 0;
    enemy.bossPhaseShiftMs = 0;
    enemy.bossDashThroughPillars = false;
    enemy.bossWarningLabel = '';
    enemy.bossAnchorX = 0;
    enemy.bossAnchorY = 0;
    enemy.bossAimAngle = 0;
    const body = enemy.body as Phaser.Physics.Arcade.Body;
    body.stop();
    body.enable = false;
  }
}
