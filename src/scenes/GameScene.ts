import Phaser from 'phaser';
import { PALETTE } from '../config/Palette';
import { UPGRADE_REGISTRY, type UpgradeId } from '../config/Upgrades';
import { metaProgression } from '../state/MetaProgression';
import { soundFX } from '../assets/SoundFX';
import { Player, type ClassStatusHudBadge } from '../entities/Player';
import { CameraJuice } from '../systems/CameraJuice';
import { DamageNumbers } from '../systems/DamageNumbers';
import { EnemyPool, type PooledEnemy } from '../systems/EnemyPool';
import { HazardZoneSystem } from '../systems/HazardZoneSystem';
import { MinionSystem } from '../systems/MinionSystem';
import { PickupSystem } from '../systems/PickupSystem';
import { ProjectilePool, type PooledProjectile } from '../systems/ProjectilePool';
import { UltimateSystem } from '../systems/UltimateSystem';
import { WaveDirector } from '../systems/WaveDirector';
import { WeaponSystem } from '../systems/WeaponSystem';
import {
  HUD_BANNER_EVENT,
  HUD_RETURN_MENU_EVENT,
  HUD_TOGGLE_MUTE_EVENT,
  HUD_UPDATE_EVENT,
} from './HudScene';
import type { LevelUpSceneData } from './LevelUpScene';
import type { RunSummaryData } from './GameOverScene';

const ARENA_WIDTH = 2400;
const ARENA_HEIGHT = 2400;
const ARENA_MARGIN = 32;
const BOLT_LIFETIME_MS = 1050;
const AUTO_AIM_RANGE = 520;
const MAX_ACTIVE_ENEMIES = 120;

export class GameScene extends Phaser.Scene {
  private player!: Player;
  private pillars!: Phaser.Physics.Arcade.StaticGroup;
  private boltPool!: ProjectilePool;
  private enemySpitPool!: ProjectilePool;
  private enemyPool!: EnemyPool;
  private pickupSystem!: PickupSystem;
  private damageNumbers!: DamageNumbers;
  private waveDirector!: WaveDirector;
  private weaponSystem!: WeaponSystem;
  private ultimateSystem!: UltimateSystem;
  private minionSystem!: MinionSystem;
  private hazardZones!: HazardZoneSystem;

  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private dashDustEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private hitBloodEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private cameraJuice!: CameraJuice;
  private crosshair!: Phaser.GameObjects.Image;
  private autoLockRing!: Phaser.GameObjects.Arc;

  private readonly aimTarget = new Phaser.Math.Vector2();
  private lastAimAngle = 0;
  private paused = false;
  private levelingUp = false;
  private pendingLevelUps = 0;
  private gameEnded = false;
  private bossKills = 0;
  private vampireCritCounter = 0;
  private killStreak = 0;
  private killStreakResetMs = 0;

  constructor() {
    super({ key: 'GameScene' });
  }

  public create(): void {
    this.paused = false;
    this.levelingUp = false;
    this.pendingLevelUps = 0;
    this.gameEnded = false;
    this.bossKills = 0;
    this.vampireCritCounter = 0;
    this.killStreak = 0;
    this.killStreakResetMs = 0;
    this.physics.world.resume();
    this.anims.resumeAll();
    this.input.mouse?.disableContextMenu();

    const worldBounds = new Phaser.Geom.Rectangle(
      ARENA_MARGIN,
      ARENA_MARGIN,
      ARENA_WIDTH - ARENA_MARGIN * 2,
      ARENA_HEIGHT - ARENA_MARGIN * 2
    );
    this.physics.world.setBounds(
      worldBounds.x,
      worldBounds.y,
      worldBounds.width,
      worldBounds.height
    );

    // Seamless dark crypt floor
    this.add
      .tileSprite(0, 0, ARENA_WIDTH, ARENA_HEIGHT, 'crypt_floor')
      .setOrigin(0, 0)
      .setDepth(0);

    // Arena outer border
    const border = this.add.graphics().setDepth(2);
    border.lineStyle(6, PALETTE.wallBorder, 1);
    border.strokeRect(worldBounds.x, worldBounds.y, worldBounds.width, worldBounds.height);

    // Pillars & flickering torches
    this.pillars = this.physics.add.staticGroup();
    this.buildArenaLayout();

    // Entities & zero-GC systems (selected class + weapon style + meta + class mastery)
    const selectedClass = metaProgression.save.selectedClass;
    const selectedStyleId = metaProgression.getSelectedStyleId(selectedClass);
    const metaBonuses = metaProgression.getComputedBonuses();
    const masteryBonuses = metaProgression.getClassMasteryBonuses(selectedClass);

    this.player = new Player(
      this,
      ARENA_WIDTH / 2,
      ARENA_HEIGHT / 2,
      selectedClass,
      selectedStyleId,
      metaBonuses,
      masteryBonuses
    );
    this.boltPool = new ProjectilePool(this, 'arcane_bolt', 160, worldBounds);
    this.enemySpitPool = new ProjectilePool(this, 'llama_spit', 80, worldBounds);
    this.enemyPool = new EnemyPool(this, 160);
    this.pickupSystem = new PickupSystem(this, 260);
    this.damageNumbers = new DamageNumbers(this, 64);
    this.waveDirector = new WaveDirector(worldBounds);
    this.weaponSystem = new WeaponSystem(
      this,
      worldBounds,
      selectedClass,
      this.player.weaponStyle.startingSpell
    );
    this.ultimateSystem = new UltimateSystem(this);
    this.minionSystem = new MinionSystem(this, 16);
    this.hazardZones = new HazardZoneSystem(this, 20);

    // Necromancer enters the crypt with 1 loyal skeleton bodyguard right away
    if (selectedClass === 'necromancer') {
      this.minionSystem.spawnMinion(
        ARENA_WIDTH / 2 + 44,
        ARENA_HEIGHT / 2,
        this.weaponSystem.getNecroMaxMinions(this.player),
        24000,
        false
      );
    }

    // Zero-GC particle emitters
    this.sparkEmitter = this.add
      .particles(0, 0, 'pixel_dot', {
        speed: { min: 45, max: 145 },
        scale: { start: 1.1, end: 0 },
        alpha: { start: 1, end: 0 },
        lifespan: { min: 120, max: 230 },
        tint: [0x6ce8ff, 0xe3fcff, 0xffffff],
        emitting: false,
      })
      .setDepth(14);

    this.dashDustEmitter = this.add
      .particles(0, 0, 'pixel_dot', {
        speed: { min: 25, max: 85 },
        scale: { start: 1.2, end: 0 },
        alpha: { start: 0.75, end: 0 },
        lifespan: { min: 160, max: 260 },
        tint: [0x7cf0ff, 0x9b8ec4],
        emitting: false,
      })
      .setDepth(9);

    this.hitBloodEmitter = this.add
      .particles(0, 0, 'pixel_dot', {
        speed: { min: 40, max: 150 },
        scale: { start: 1.3, end: 0 },
        alpha: { start: 1, end: 0 },
        lifespan: { min: 160, max: 300 },
        emitting: false,
      })
      .setDepth(15);

    // Subtle rising warm crypt embers
    this.add
      .particles(0, 0, 'pixel_dot', {
        x: { min: ARENA_MARGIN, max: ARENA_WIDTH - ARENA_MARGIN },
        y: { min: ARENA_MARGIN, max: ARENA_HEIGHT - ARENA_MARGIN },
        speedY: { min: -22, max: -8 },
        speedX: { min: -6, max: 6 },
        scale: { start: 0.75, end: 0 },
        alpha: { start: 0.45, end: 0 },
        lifespan: { min: 2200, max: 4000 },
        frequency: 140,
        quantity: 1,
        tint: [0xff9e44, 0xffd166, 0x9b8ec4],
      })
      .setDepth(4);

    soundFX.startAmbient();

    // Collisions & Overlaps
    this.physics.add.collider(this.player.sprite, this.pillars);
    this.physics.add.collider(this.enemyPool.group, this.pillars);

    this.physics.add.overlap(this.boltPool.group, this.pillars, (projObj) => {
      const bolt = projObj as PooledProjectile;
      if (!bolt.active) return;
      this.onBoltImpact(bolt.x, bolt.y);
      this.boltPool.release(bolt);
    });

    this.physics.add.overlap(this.weaponSystem.fireballPool.group, this.pillars, (projObj) => {
      const fb = projObj as PooledProjectile;
      if (!fb.active) return;
      this.weaponSystem.explodeFireball(fb, this.enemyPool, this.getWeaponFxCallbacks());
    });

    this.physics.add.overlap(this.weaponSystem.arrowPool.group, this.pillars, (projObj) => {
      const arrow = projObj as PooledProjectile;
      if (!arrow.active) return;
      this.hitBloodEmitter.setParticleTint(0xa6ff96);
      this.hitBloodEmitter.explode(5, arrow.x, arrow.y);
      this.weaponSystem.arrowPool.release(arrow);
    });

    this.physics.add.overlap(this.weaponSystem.daggerPool.group, this.pillars, (projObj) => {
      const dagger = projObj as PooledProjectile;
      if (!dagger.active) return;
      this.hitBloodEmitter.setParticleTint(0xff2a4b);
      this.hitBloodEmitter.explode(5, dagger.x, dagger.y);
      this.weaponSystem.daggerPool.release(dagger);
    });

    this.physics.add.overlap(this.weaponSystem.bonePool.group, this.pillars, (projObj) => {
      const bone = projObj as PooledProjectile;
      if (!bone.active) return;
      this.hitBloodEmitter.setParticleTint(0xc77dff);
      this.hitBloodEmitter.explode(5, bone.x, bone.y);
      this.weaponSystem.bonePool.release(bone);
    });

    this.physics.add.overlap(this.weaponSystem.flaskPool.group, this.pillars, (projObj) => {
      const flask = projObj as PooledProjectile;
      if (!flask.active) return;
      const fx = flask.x;
      const fy = flask.y;
      const dmg = flask.damage;
      this.weaponSystem.flaskPool.release(flask);
      this.weaponSystem.shatterAcidFlaskAt(
        fx,
        fy,
        dmg,
        this.hazardZones,
        this.player,
        this.enemyPool,
        this.getWeaponFxCallbacks()
      );
    });

    this.physics.add.overlap(this.enemySpitPool.group, this.pillars, (projObj) => {
      const spit = projObj as PooledProjectile;
      if (!spit.active) return;
      this.spawnSpitSplash(spit.x, spit.y);
      this.enemySpitPool.release(spit);
    });

    this.physics.add.overlap(this.boltPool.group, this.enemyPool.group, (projObj, enemyObj) => {
      const bolt = projObj as PooledProjectile;
      const enemy = enemyObj as PooledEnemy;
      if (!bolt.active || !enemy.active) return;
      if (bolt.hitTargets.has(enemy)) return;
      bolt.hitTargets.add(enemy);
      this.handleBoltHitEnemy(bolt, enemy);
    });

    this.physics.add.overlap(
      this.weaponSystem.fireballPool.group,
      this.enemyPool.group,
      (projObj, enemyObj) => {
        const fb = projObj as PooledProjectile;
        const enemy = enemyObj as PooledEnemy;
        if (!fb.active || !enemy.active) return;
        this.weaponSystem.explodeFireball(fb, this.enemyPool, this.getWeaponFxCallbacks());
      }
    );

    // Ranger arrows vs enemies
    this.physics.add.overlap(
      this.weaponSystem.arrowPool.group,
      this.enemyPool.group,
      (projObj, enemyObj) => {
        const arrow = projObj as PooledProjectile;
        const enemy = enemyObj as PooledEnemy;
        if (!arrow.active || !enemy.active) return;
        if (arrow.hitTargets.has(enemy)) return;
        arrow.hitTargets.add(enemy);
        this.hitBloodEmitter.setParticleTint(0xa6ff96);
        this.hitBloodEmitter.explode(5, arrow.x, arrow.y);
        this.applyCombatDamage(enemy, arrow.damage, arrow.rotation, 145, true, arrow.isEmpowered);
        if (arrow.pierceLeft > 0) {
          arrow.pierceLeft--;
        } else {
          this.weaponSystem.arrowPool.release(arrow);
        }
      }
    );

    // Vampire daggers vs enemies
    this.physics.add.overlap(
      this.weaponSystem.daggerPool.group,
      this.enemyPool.group,
      (projObj, enemyObj) => {
        const dagger = projObj as PooledProjectile;
        const enemy = enemyObj as PooledEnemy;
        if (!dagger.active || !enemy.active) return;
        if (dagger.hitTargets.has(enemy)) return;
        dagger.hitTargets.add(enemy);
        this.hitBloodEmitter.setParticleTint(0xe63946);
        this.hitBloodEmitter.explode(5, dagger.x, dagger.y);
        this.applyCombatDamage(enemy, dagger.damage, dagger.rotation, 120, true, false);
        if (dagger.pierceLeft > 0) {
          dagger.pierceLeft--;
        } else {
          this.weaponSystem.daggerPool.release(dagger);
        }
      }
    );

    // Necromancer bone bolts vs enemies
    this.physics.add.overlap(
      this.weaponSystem.bonePool.group,
      this.enemyPool.group,
      (projObj, enemyObj) => {
        const bone = projObj as PooledProjectile;
        const enemy = enemyObj as PooledEnemy;
        if (!bone.active || !enemy.active) return;
        if (bone.hitTargets.has(enemy)) return;
        bone.hitTargets.add(enemy);
        this.hitBloodEmitter.setParticleTint(0xc77dff);
        this.hitBloodEmitter.explode(6, bone.x, bone.y);
        this.applyCombatDamage(enemy, bone.damage, bone.rotation, 165, true, false);
        if (bone.pierceLeft > 0) {
          bone.pierceLeft--;
        } else {
          this.weaponSystem.bonePool.release(bone);
        }
      }
    );

    // Alchemist acid flasks vs enemies (shatter into toxic pool!)
    this.physics.add.overlap(
      this.weaponSystem.flaskPool.group,
      this.enemyPool.group,
      (projObj, enemyObj) => {
        const flask = projObj as PooledProjectile;
        const enemy = enemyObj as PooledEnemy;
        if (!flask.active || !enemy.active) return;
        const fx = flask.x;
        const fy = flask.y;
        const dmg = flask.damage;
        this.weaponSystem.flaskPool.release(flask);
        this.weaponSystem.shatterAcidFlaskAt(
          fx,
          fy,
          dmg,
          this.hazardZones,
          this.player,
          this.enemyPool,
          this.getWeaponFxCallbacks()
        );
      }
    );

    this.physics.add.overlap(this.player.sprite, this.enemyPool.group, (_pObj, enemyObj) => {
      const enemy = enemyObj as PooledEnemy;
      if (!enemy.active) return;
      this.damagePlayer(enemy.contactDamage, enemy.x, enemy.y);
    });

    this.physics.add.overlap(this.player.sprite, this.enemySpitPool.group, (_pObj, projObj) => {
      const spit = projObj as PooledProjectile;
      if (!spit.active) return;
      this.spawnSpitSplash(spit.x, spit.y);
      this.damagePlayer(spit.damage, spit.x, spit.y);
      this.enemySpitPool.release(spit);
    });

    // Camera follow & trauma shake
    this.cameras.main.setBounds(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
    this.cameras.main.startFollow(this.player.sprite, true, 0.14, 0.14);
    this.cameras.main.setZoom(1.25);
    this.cameraJuice = new CameraJuice(this);

    // Pixel crosshair & auto-aim lock ring
    this.input.setDefaultCursor('none');
    this.crosshair = this.add.image(0, 0, 'crosshair').setDepth(100);
    this.autoLockRing = this.add
      .circle(0, 0, 18, 0xffd166, 0)
      .setStrokeStyle(2, 0xffd166, 0.8)
      .setDepth(13)
      .setVisible(false);

    // Hotkeys
    this.input.keyboard?.on('keydown-Q', () => {
      if (!this.isSimulationFrozen()) this.player.toggleAimMode();
    });
    this.input.keyboard?.on('keydown-TAB', (event: KeyboardEvent) => {
      event.preventDefault();
      if (!this.isSimulationFrozen()) this.player.toggleAimMode();
    });
    this.input.keyboard?.on('keydown-E', () => this.tryActivateUltimate());
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.rightButtonDown()) {
        this.tryActivateUltimate();
      }
    });
    this.input.keyboard?.on('keydown-M', () => soundFX.toggleMute());
    this.input.keyboard?.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard?.on('keydown-P', () => this.togglePause());

    const onToggleMute = () => soundFX.toggleMute();
    const onReturnMenu = () => {
      if (this.gameEnded) return;
      this.gameEnded = true;
      this.paused = false;
      soundFX.stopAmbient();
      this.anims.resumeAll();
      if (this.scene.isActive('LevelUpScene')) {
        this.scene.stop('LevelUpScene');
      }
      const summary: RunSummaryData = {
        classId: this.player.heroClass.id,
        elapsedSec: this.waveDirector.elapsedSeconds,
        kills: this.player.kills,
        bossKills: this.bossKills,
        level: this.player.level,
        gold: this.player.gold,
        extracted: true,
      };
      this.scene.stop('HudScene');
      this.scene.start('GameOverScene', summary);
    };
    this.events.on(HUD_TOGGLE_MUTE_EVENT, onToggleMute);
    this.events.on(HUD_RETURN_MENU_EVENT, onReturnMenu);

    if (!this.scene.isActive('HudScene')) {
      this.scene.launch('HudScene');
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      soundFX.stopAmbient();
      this.events.off(HUD_TOGGLE_MUTE_EVENT, onToggleMute);
      this.events.off(HUD_RETURN_MENU_EVENT, onReturnMenu);
      this.boltPool.destroy();
      this.enemySpitPool.destroy();
      this.enemyPool.destroy();
      this.pickupSystem.destroy();
      this.damageNumbers.destroy();
      this.weaponSystem.destroy();
      this.ultimateSystem.destroy();
      this.minionSystem.destroy();
      this.hazardZones.destroy();
      this.player.destroy();
    });
  }

  public update(_time: number, delta: number): void {
    if (this.isSimulationFrozen()) {
      this.pushHudSnapshot();
      return;
    }

    const clampedDelta = Math.min(delta, 50);

    this.cameraJuice.update(clampedDelta);
    if (this.cameraJuice.isHitstopped()) {
      return;
    }

    if (this.killStreakResetMs > 0) {
      this.killStreakResetMs = Math.max(0, this.killStreakResetMs - clampedDelta);
      if (this.killStreakResetMs === 0) {
        this.killStreak = 0;
      }
    }

    // Aim target
    const pointer = this.input.activePointer;
    const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.crosshair.setPosition(worldPoint.x, worldPoint.y);

    if (this.player.aimMode === 'auto') {
      const nearest = this.enemyPool.findNearestEnemy(
        this.player.sprite.x,
        this.player.sprite.y,
        AUTO_AIM_RANGE
      );
      if (nearest) {
        this.aimTarget.set(nearest.x, nearest.y);
        this.autoLockRing.setPosition(nearest.x, nearest.y).setVisible(true);
        this.autoLockRing.setRadius(nearest.def.isBoss ? 34 : 18);
      } else {
        this.aimTarget.set(worldPoint.x, worldPoint.y);
        this.autoLockRing.setVisible(false);
      }
      this.crosshair.setAlpha(0.32);
    } else {
      this.aimTarget.set(worldPoint.x, worldPoint.y);
      this.autoLockRing.setVisible(false);
      this.crosshair.setAlpha(0.95);
    }

    const primaryCooldownMs = this.weaponSystem.getPrimaryCooldownMs(this.player);
    const aimAngle = Phaser.Math.Angle.Between(
      this.player.sprite.x,
      this.player.sprite.y,
      this.aimTarget.x,
      this.aimTarget.y
    );
    this.lastAimAngle = aimAngle;

    // Player movement & primary attack
    this.player.update(clampedDelta, this.aimTarget, primaryCooldownMs, {
      onFire: (x, y, angle) => {
        this.handlePrimaryAttack(x, y, angle);
        this.cameraJuice.addDirectionalKick(angle, 1.5);
      },
      onDashStart: (x, y, angle) => {
        this.dashDustEmitter.explode(9, x, y + 10);
        this.cameraJuice.addTrauma(0.2);
        this.cameraJuice.addDirectionalKick(angle + Math.PI, 2.2);
      },
    });

    // Autonomous spells, Active Ultimate, Minions & Acid Zones
    const fx = this.getWeaponFxCallbacks();
    this.weaponSystem.update(
      clampedDelta,
      this.player,
      aimAngle,
      this.enemyPool,
      this.hazardZones,
      fx
    );
    this.ultimateSystem.update(clampedDelta, this.player, this.weaponSystem, this.enemyPool, fx);
    this.minionSystem.update(
      clampedDelta,
      this.player,
      this.enemyPool,
      fx,
      this.weaponSystem.getNecroMinionDamageMult()
    );
    this.hazardZones.update(clampedDelta, this.enemyPool, fx);

    // Endless Wave Director
    const spawns = this.waveDirector.update(
      clampedDelta,
      this.cameras.main.worldView,
      this.enemyPool.activeCount,
      MAX_ACTIVE_ENEMIES
    );
    for (const s of spawns) {
      const spawned = this.enemyPool.spawn(s.id, s.x, s.y, s.hpMultiplier, s.damageMultiplier);
      if (spawned && spawned.def.isBoss) {
        this.cameraJuice.addTrauma(0.55);
        this.events.emit(
          HUD_BANNER_EVENT,
          `${spawned.def.name.toUpperCase()} ПРОБУДИЛАСЬ!`,
          '#ff5c8a'
        );
      }
    }

    // Enemies
    this.enemyPool.update(clampedDelta, this.player.sprite.x, this.player.sprite.y, {
      onEnemyShoot: (x, y, angle, speed, damage) => {
        this.enemySpitPool.spawn(x, y, angle, speed, 2100, damage, 0);
      },
      onBossSlam: (x, y, radius, damage) => {
        this.cameraJuice.addTrauma(0.55);
        this.spawnBossSlamRing(x, y, radius);
        const dist = Phaser.Math.Distance.Between(
          x,
          y,
          this.player.sprite.x,
          this.player.sprite.y
        );
        if (dist <= radius + 12) {
          this.damagePlayer(damage, x, y);
        }
      },
    });

    // Projectiles
    this.boltPool.update(clampedDelta, (x, y) => this.onBoltImpact(x, y));
    this.enemySpitPool.update(clampedDelta, (x, y) => this.spawnSpitSplash(x, y));

    // Pickups
    const collected = this.pickupSystem.update(
      clampedDelta,
      this.player.sprite.x,
      this.player.sprite.y,
      this.player.magnetRadius
    );
    if (collected.goldGained > 0) {
      const gained = Math.max(1, Math.round(collected.goldGained * this.player.goldMultiplier));
      this.player.gold += gained;
      this.damageNumbers.spawn(
        this.player.sprite.x,
        this.player.sprite.y - 16,
        `+${gained}g`,
        'gold'
      );
    }
    if (collected.xpGained > 0) {
      const levels = this.player.addXp(collected.xpGained);
      if (levels > 0) {
        this.sparkEmitter.explode(16, this.player.sprite.x, this.player.sprite.y);
        this.pendingLevelUps += levels;
        this.openNextLevelUpOverlay();
      }
    }

    this.damageNumbers.update(clampedDelta);
    this.pushHudSnapshot();
  }

  private tryActivateUltimate(): void {
    if (this.isSimulationFrozen()) return;
    this.ultimateSystem.tryActivate(
      this.player,
      this.lastAimAngle,
      this.weaponSystem,
      this.enemyPool,
      this.minionSystem,
      this.getWeaponFxCallbacks()
    );
  }

  private handlePrimaryAttack(x: number, y: number, angle: number): void {
    const atk = this.player.weaponStyle.primaryAttack;

    if (atk === 'sword_slash') {
      this.weaponSystem.performSwordSlash(
        this.player,
        angle,
        this.enemyPool,
        this.getWeaponFxCallbacks()
      );
      if (this.weaponSystem.spellLevels.arcane_bolt > 0) {
        this.fireArcaneBoltFan(x, y, angle, false);
      }
      return;
    }

    if (atk === 'arrow_shot') {
      soundFX.play('bow', { pitchSemitones: Phaser.Math.Between(-2, 2) });
      this.weaponSystem.fireRangerArrows(x, y, angle, this.player, 1, 0.1, false);
      if (this.weaponSystem.spellLevels.arcane_bolt > 0) {
        this.fireArcaneBoltFan(x, y, angle, false);
      }
      return;
    }

    if (atk === 'blood_claws') {
      this.weaponSystem.performBloodClaws(
        this.player,
        angle,
        this.enemyPool,
        this.getWeaponFxCallbacks()
      );
      if (this.weaponSystem.spellLevels.arcane_bolt > 0) {
        this.fireArcaneBoltFan(x, y, angle, false);
      }
      return;
    }

    if (atk === 'blood_daggers') {
      this.weaponSystem.fireBloodDaggers(x, y, angle, this.player);
      if (this.weaponSystem.spellLevels.arcane_bolt > 0) {
        this.fireArcaneBoltFan(x, y, angle, false);
      }
      return;
    }

    if (atk === 'bone_bolt') {
      this.weaponSystem.fireBoneBolt(x, y, angle, this.player);
      if (this.weaponSystem.spellLevels.arcane_bolt > 0) {
        this.fireArcaneBoltFan(x, y, angle, false);
      }
      return;
    }

    if (atk === 'acid_flask') {
      soundFX.play('flaskThrow', { pitchSemitones: Phaser.Math.Between(-2, 2), volume: 0.9 });
      this.weaponSystem.throwAcidFlask(x, y, angle, this.player);
      if (this.weaponSystem.spellLevels.arcane_bolt > 0) {
        this.fireArcaneBoltFan(x, y, angle, false);
      }
      return;
    }

    // Mage Arcane Resonance passive: every 5th (or 4th at Mastery Lv.3+) shot is empowered!
    const isMage = this.player.heroClass.id === 'mage';
    const cadence = this.player.masteryBonuses.passiveUpgraded ? 4 : 5;
    const isResonance = isMage && this.player.primaryShotCount % cadence === 0;

    soundFX.play('bolt', { pitchSemitones: isResonance ? 5 : 0 });
    this.fireArcaneBoltFan(x, y, angle, isResonance);

    // Mage exclusive upgrade: Double Echo multicast chance
    if (isMage) {
      const echoLvl = this.weaponSystem.getClassUpgradeLevel('cls_mage_multicast');
      if (echoLvl > 0 && Math.random() < echoLvl * 0.18) {
        this.time.delayedCall(90, () => {
          if (this.isSimulationFrozen() || this.player.isDead) return;
          soundFX.play('bolt', { pitchSemitones: 3, volume: 0.7 });
          this.fireArcaneBoltFan(this.player.sprite.x, this.player.sprite.y, angle, false);
        });
      }
    }
  }

  private isSimulationFrozen(): boolean {
    return this.paused || this.levelingUp || this.gameEnded;
  }

  private togglePause(): void {
    if (this.gameEnded || this.levelingUp) return;
    this.paused = !this.paused;
    if (this.paused) {
      this.physics.world.pause();
      this.anims.pauseAll();
      this.input.setDefaultCursor('default');
    } else {
      this.physics.world.resume();
      this.anims.resumeAll();
      this.input.setDefaultCursor('none');
    }
    this.pushHudSnapshot();
  }

  private openNextLevelUpOverlay(): void {
    if (this.gameEnded || this.pendingLevelUps <= 0 || this.levelingUp) return;

    this.pendingLevelUps--;
    this.levelingUp = true;
    this.physics.world.pause();
    this.anims.pauseAll();
    this.input.setDefaultCursor('default');
    this.pushHudSnapshot();

    const data: LevelUpSceneData = {
      level: this.player.level,
      choices: this.weaponSystem.rollChoices(3),
      onPick: (upgradeId: UpgradeId) => {
        this.weaponSystem.applyUpgrade(upgradeId, this.player);
        const def = UPGRADE_REGISTRY[upgradeId];
        this.events.emit(
          HUD_BANNER_EVENT,
          `${def.name.toUpperCase()}!`,
          def.kind === 'class' ? '#ffe066' : '#7cf0ff'
        );

        this.levelingUp = false;
        if (this.pendingLevelUps > 0) {
          this.openNextLevelUpOverlay();
        } else {
          this.physics.world.resume();
          this.anims.resumeAll();
          this.input.setDefaultCursor('none');
          this.pushHudSnapshot();
        }
      },
    };

    this.scene.launch('LevelUpScene', data);
  }

  private fireArcaneBoltFan(
    x: number,
    y: number,
    angle: number,
    empowered: boolean
  ): void {
    const boltProfile = this.weaponSystem.getArcaneBoltProfile(this.player);
    const dmgMult = empowered ? (this.player.masteryBonuses.passiveUpgraded ? 2.2 : 2.0) : 1;
    const dmg = Math.round(boltProfile.damage * dmgMult);
    const count = boltProfile.count;
    const startOffset = -((count - 1) * boltProfile.spreadRad) / 2;
    for (let i = 0; i < count; i++) {
      const a = angle + startOffset + i * boltProfile.spreadRad;
      this.boltPool.spawn(
        x + Math.cos(a) * 14,
        y + Math.sin(a) * 14,
        a,
        boltProfile.speed,
        BOLT_LIFETIME_MS,
        dmg,
        boltProfile.pierce,
        empowered
      );
    }
  }

  private getWeaponFxCallbacks() {
    return {
      onDamageEnemy: (
        enemy: PooledEnemy,
        baseDamage: number,
        hitAngle: number,
        knockback: number,
        allowCrit = true,
        forceCrit = false
      ) => {
        this.applyCombatDamage(enemy, baseDamage, hitAngle, knockback, allowCrit, forceCrit);
      },
      onCameraTrauma: (amount: number) => this.cameraJuice.addTrauma(amount),
      onExplosionSparks: (x: number, y: number, color: number, count: number) => {
        this.hitBloodEmitter.setParticleTint(color);
        this.hitBloodEmitter.explode(count, x, y);
      },
      onPlayerHeal: (healedAmount: number) => {
        if (healedAmount <= 0) return;
        soundFX.play('heal', { volume: 0.85 });
        this.damageNumbers.spawn(
          this.player.sprite.x,
          this.player.sprite.y - 18,
          `+${healedAmount}`,
          'heal'
        );
      },
    };
  }

  private handleBoltHitEnemy(bolt: PooledProjectile, enemy: PooledEnemy): void {
    const bx = bolt.x;
    const by = bolt.y;
    const wasEmpowered = bolt.isEmpowered;

    this.sparkEmitter.explode(wasEmpowered ? 10 : 6, bx, by);
    this.applyCombatDamage(enemy, bolt.damage, bolt.rotation, wasEmpowered ? 230 : 165, true);

    if (wasEmpowered) {
      bolt.isEmpowered = false; // Trigger resonance wave once per empowered bolt
      this.weaponSystem.triggerMageResonanceBlast(
        bx,
        by,
        this.player,
        this.enemyPool,
        this.getWeaponFxCallbacks()
      );
    }

    if (bolt.pierceLeft > 0) {
      bolt.pierceLeft--;
    } else {
      this.boltPool.release(bolt);
    }
  }

  private applyCombatDamage(
    enemy: PooledEnemy,
    baseDamage: number,
    hitAngle: number,
    knockback: number,
    allowCrit: boolean,
    forceCrit = false
  ): void {
    if (!enemy.active) return;

    const isCrit = forceCrit || (allowCrit && Math.random() < this.player.critChance);
    const vampMult = this.weaponSystem.getVampireLowHpDamageMult(this.player);
    const acidVuln = enemy.acidVulnMult;
    const dmg = Math.max(
      1,
      Math.round(baseDamage * vampMult * acidVuln * (isCrit ? this.player.critMultiplier : 1))
    );

    const ex = enemy.x;
    const ey = enemy.y;
    const def = enemy.def;
    const killed = this.enemyPool.applyDamage(
      enemy,
      dmg,
      hitAngle,
      isCrit ? knockback * 1.35 : knockback
    );

    this.damageNumbers.spawn(ex, ey - 10, isCrit ? `${dmg}!` : `${dmg}`, isCrit ? 'crit' : 'normal');

    if (isCrit) {
      soundFX.play('crit', { pitchSemitones: Phaser.Math.Between(-1, 2) });
      this.cameraJuice.addTrauma(0.18);
      this.cameraJuice.triggerHitstop(28);

      // Ranger passive: Predator Instinct stacks speed & fire rate on every crit
      if (this.player.heroClass.id === 'ranger') {
        const frenzyLvl = this.weaponSystem.getClassUpgradeLevel('cls_ranger_frenzy');
        const upgraded = this.player.masteryBonuses.passiveUpgraded;
        const perStack = (upgraded ? 0.16 : 0.12) + frenzyLvl * 0.08;
        this.player.triggerPredatorFrenzy(perStack, upgraded ? 2600 : 2200);
      }

      // Vampire passive: lifesteal proc on crits
      if (this.player.heroClass.id === 'vampire') {
        this.vampireCritCounter++;
        const critCadence = this.player.masteryBonuses.passiveUpgraded ? 2 : 3;
        if (this.vampireCritCounter % critCadence === 0) {
          this.triggerVampireLifesteal();
        }
      }
    } else {
      soundFX.play('hit', { pitchSemitones: Phaser.Math.Between(-2, 2) });
    }

    if (killed) {
      this.onEnemyKilled(ex, ey, def.id, def.isBoss, def.xpValue, def.goldChance, def.goldValue);
    }
  }

  private triggerVampireLifesteal(): void {
    const fangsLvl = this.weaponSystem.getClassUpgradeLevel('cls_vampire_fangs');
    const healAmt = 3 + fangsLvl * 2;
    const healed = this.player.heal(healAmt);
    if (healed > 0) {
      soundFX.play('heal', { volume: 0.8 });
      this.damageNumbers.spawn(
        this.player.sprite.x,
        this.player.sprite.y - 18,
        `+${healed}`,
        'heal'
      );
    }
  }

  private onEnemyKilled(
    x: number,
    y: number,
    enemyId: string,
    isBoss: boolean,
    xpValue: number,
    goldChance: number,
    goldValue: number
  ): void {
    this.player.kills++;
    this.killStreak = Math.min(12, this.killStreak + 1);
    this.killStreakResetMs = 700;

    // Vampire passive: lifesteal proc on kills
    if (this.player.heroClass.id === 'vampire') {
      const killCadence = this.player.masteryBonuses.passiveUpgraded ? 3 : 4;
      if (this.player.kills % killCadence === 0) {
        this.triggerVampireLifesteal();
      }
    }

    // Necromancer passive: Soul Harvest chance to raise a skeleton minion from slain enemy
    if (this.player.heroClass.id === 'necromancer') {
      const chance = isBoss ? 1 : this.weaponSystem.getNecroSummonChance(this.player);
      if (Math.random() < chance) {
        const raised = this.minionSystem.spawnMinion(
          x,
          y,
          this.weaponSystem.getNecroMaxMinions(this.player),
          22000,
          false
        );
        if (raised) {
          soundFX.play('summon', { pitchSemitones: Phaser.Math.Between(-2, 3), volume: 0.75 });
          this.hitBloodEmitter.setParticleTint(0xc77dff);
          this.hitBloodEmitter.explode(8, x, y);
        }
      }
    }

    soundFX.play('kill', { pitchSemitones: Math.min(8, this.killStreak * 0.65) });
    this.cameraJuice.addTrauma(isBoss ? 0.65 : 0.12);
    if (isBoss) {
      this.bossKills++;
      this.cameraJuice.triggerHitstop(85);
      this.events.emit(HUD_BANNER_EVENT, 'БОСС ПОВЕРЖЕН!', '#ffd166');
    }

    const tintByEnemy: Record<string, number> = {
      slime: 0x65d654,
      rabbit: 0xd92638,
      llama: 0xd9c8b4,
      skeleton_hand: 0xe8e0cf,
    };
    this.hitBloodEmitter.setParticleTint(tintByEnemy[enemyId] ?? 0xffffff);
    this.hitBloodEmitter.explode(isBoss ? 28 : 10, x, y);

    if (isBoss) {
      for (let i = 0; i < 4; i++) {
        this.pickupSystem.spawn(x, y, 'xp_large', Math.round(xpValue / 4));
      }
      for (let i = 0; i < 8; i++) {
        this.pickupSystem.spawn(x, y, 'gold', Math.max(2, Math.round(goldValue / 8)));
      }
    } else {
      this.pickupSystem.spawn(x, y, xpValue >= 14 ? 'xp_large' : 'xp', xpValue);
      if (Math.random() <= goldChance) {
        this.pickupSystem.spawn(x, y, 'gold', goldValue);
      }
    }
  }

  private damagePlayer(amount: number, fromX: number, fromY: number): void {
    if (this.gameEnded) return;
    const dealt = this.player.takeDamage(amount, fromX, fromY);
    if (dealt <= 0) return;

    this.damageNumbers.spawn(
      this.player.sprite.x,
      this.player.sprite.y - 14,
      `-${dealt}`,
      'playerHurt'
    );
    this.cameraJuice.addTrauma(0.45);
    this.cameras.main.flash(110, 160, 20, 35, false);

    // Knight passive: Cursed Armor thorns burst on taking damage
    if (this.player.heroClass.id === 'knight' && !this.player.isDead) {
      this.weaponSystem.triggerKnightThornsBurst(
        this.player,
        this.enemyPool,
        this.getWeaponFxCallbacks()
      );
    }

    if (this.player.isDead) {
      this.triggerGameOver();
    }
  }

  private triggerGameOver(): void {
    this.gameEnded = true;
    soundFX.stopAmbient();
    this.physics.world.pause();
    this.player.sprite.setTint(0xff2a3c);
    this.hitBloodEmitter.setParticleTint(0xff3355);
    this.hitBloodEmitter.explode(22, this.player.sprite.x, this.player.sprite.y);
    this.pushHudSnapshot();

    const summary: RunSummaryData = {
      classId: this.player.heroClass.id,
      elapsedSec: this.waveDirector.elapsedSeconds,
      kills: this.player.kills,
      bossKills: this.bossKills,
      level: this.player.level,
      gold: this.player.gold,
    };

    this.time.delayedCall(650, () => {
      if (this.scene.isActive('LevelUpScene')) {
        this.scene.stop('LevelUpScene');
      }
      this.scene.stop('HudScene');
      this.scene.start('GameOverScene', summary);
    });
  }

  private onBoltImpact(x: number, y: number): void {
    this.sparkEmitter.explode(6, x, y);
    soundFX.play('impact', { volume: 0.75 });
    this.cameraJuice.addTrauma(0.08);
  }

  private spawnSpitSplash(x: number, y: number): void {
    this.hitBloodEmitter.setParticleTint(0x7cf046);
    this.hitBloodEmitter.explode(6, x, y);
  }

  private spawnBossSlamRing(x: number, y: number, radius: number): void {
    const ring = this.add
      .circle(x, y, radius, 0x9c27b0, 0.25)
      .setStrokeStyle(3, 0xff4d6d, 0.95)
      .setScale(0.2)
      .setDepth(13);

    this.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  private buildClassStatusBadge(): ClassStatusHudBadge {
    const id = this.player.heroClass.id;
    switch (id) {
      case 'mage': {
        const cadence = this.player.masteryBonuses.passiveUpgraded ? 4 : 5;
        const charge = this.player.primaryShotCount % cadence;
        const ready = charge === cadence - 1;
        return {
          text: ready ? '★ РЕЗОНАНС: ГОТОВ (x2)!' : `РЕЗОНАНС: ${charge} / ${cadence}`,
          color: ready ? '#ffe066' : '#7cf0ff',
          borderColor: ready ? 0xffd166 : 0x6ce8ff,
        };
      }
      case 'knight': {
        const pct = Math.round(this.player.damageReduction * 100);
        return {
          text: `БРОНЯ: -${pct}% УРОНА  •  ШИПЫ`,
          color: '#ff8fa3',
          borderColor: 0xff5c7a,
        };
      }
      case 'ranger': {
        const f = this.player.getFrenzyInfo();
        return {
          text: f.stacks > 0 ? `ХИЩНИК: x${f.stacks} (+${f.bonusPct}% СКР)` : 'ХИЩНИК: КРИТЫ УСКОРЯЮТ',
          color: f.stacks > 0 ? '#a6ff96' : '#85b88c',
          borderColor: f.stacks > 0 ? 0x6bf28f : 0x3f6e49,
        };
      }
      case 'vampire': {
        const bonusPct = Math.round((this.weaponSystem.getVampireLowHpDamageMult(this.player) - 1) * 100);
        return {
          text: bonusPct > 0 ? `ЖАЖДА КРОВИ: +${bonusPct}% УРОНА` : 'ЖАЖДА КРОВИ: ВАМПИРИЗМ',
          color: bonusPct >= 20 ? '#ff4d6d' : '#f0a6b3',
          borderColor: bonusPct >= 20 ? 0xff2a4b : 0x8a2838,
        };
      }
      case 'necromancer': {
        const cur = this.minionSystem.activeCount;
        const max = this.weaponSystem.getNecroMaxMinions(this.player);
        const full = cur >= max && max > 0;
        return {
          text: full ? `СКЕЛЕТЫ: ${cur}/${max} (ВЗРЫВ НА E!)` : `СКЕЛЕТЫ: ${cur} / ${max}`,
          color: full ? '#ffe066' : '#df73ff',
          borderColor: full ? 0xffd166 : 0xc77dff,
        };
      }
      case 'alchemist': {
        const pools = this.hazardZones.activeCount;
        return {
          text: pools > 0 ? `КИСЛОТНЫЕ ЛУЖИ: ${pools} (АКТИВНЫ)` : 'КИСЛОТА: БРОСАЙ СКЛЯНКИ',
          color: pools > 0 ? '#a2ff54' : '#8fb87a',
          borderColor: pools > 0 ? 0xa2ff54 : 0x456e35,
        };
      }
    }
  }

  private pushHudSnapshot(): void {
    const snap = this.player.getHudSnapshot(
      this.waveDirector.elapsedSeconds,
      this.paused,
      this.enemyPool.getActiveBossInfo(
        this.cameras.main.worldView,
        this.player.sprite.x,
        this.player.sprite.y
      ),
      this.weaponSystem.getHudSpells(),
      this.ultimateSystem.getHudSnapshot(this.player),
      this.buildClassStatusBadge()
    );
    this.events.emit(HUD_UPDATE_EVENT, snap);
  }

  private buildArenaLayout(): void {
    const cx = ARENA_WIDTH / 2;
    const cy = ARENA_HEIGHT / 2;

    const offsets: Array<[number, number]> = [
      [-260, -220],
      [260, -220],
      [-260, 220],
      [260, 220],
      [-620, -480],
      [0, -540],
      [620, -480],
      [-620, 480],
      [0, 540],
      [620, 480],
      [-680, 0],
      [680, 0],
    ];

    for (const [ox, oy] of offsets) {
      const px = cx + ox;
      const py = cy + oy;

      this.add.image(px, py + 26, 'shadow_large').setDepth(4);

      const pillar = this.pillars.create(px, py, 'crypt_pillar') as Phaser.Physics.Arcade.Image;
      pillar.setDepth(6);
      const body = pillar.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(36, 26);
      body.setOffset(6, 30);

      const torch = this.add.sprite(px, py + 4, 'torch_0').setDepth(7);
      torch.play('torch_burn');

      const glow = this.add
        .image(px, py + 6, 'torch_glow')
        .setDepth(3)
        .setBlendMode(Phaser.BlendModes.ADD);

      this.tweens.add({
        targets: glow,
        alpha: { from: 0.72, to: 1 },
        scale: { from: 0.95, to: 1.08 },
        duration: Phaser.Math.Between(320, 540),
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }
}
