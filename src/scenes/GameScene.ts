import Phaser from 'phaser';
import { PALETTE } from '../config/Palette';
import { DIFFICULTY_CONFIGS, type DifficultyConfig } from '../config/Difficulty';
import { ENEMY_REGISTRY, type EnemyId } from '../config/Enemies';
import { UPGRADE_REGISTRY, type UpgradeId } from '../config/Upgrades';
import { metaProgression } from '../state/MetaProgression';
import { touchInput } from '../state/TouchInput';
import { soundFX } from '../assets/SoundFX';
import { Player, type ClassStatusHudBadge } from '../entities/Player';
import { BossHazardSystem } from '../systems/BossHazardSystem';
import { CameraJuice } from '../systems/CameraJuice';
import { DamageNumbers } from '../systems/DamageNumbers';
import {
  generateDungeon,
  renderDungeonWalls,
  type DungeonMap,
} from '../systems/DungeonGenerator';
import { DungeonTrapSystem } from '../systems/DungeonTrapSystem';
import { EnemyPool, type PooledEnemy } from '../systems/EnemyPool';
import { HazardZoneSystem } from '../systems/HazardZoneSystem';
import { HealingShrineSystem } from '../systems/HealingShrineSystem';
import { MinionSystem } from '../systems/MinionSystem';
import { PickupSystem } from '../systems/PickupSystem';
import { ProjectilePool, type PooledProjectile } from '../systems/ProjectilePool';
import { UltimateSystem } from '../systems/UltimateSystem';
import { WaveDirector } from '../systems/WaveDirector';
import { WeaponSystem } from '../systems/WeaponSystem';
import {
  HUD_BANNER_EVENT,
  HUD_BOSS_BANNER_EVENT,
  HUD_MINIMAP_INIT_EVENT,
  HUD_RETURN_MENU_EVENT,
  HUD_TOGGLE_MUTE_EVENT,
  HUD_UPDATE_EVENT,
} from './HudScene';
import type { LevelUpSceneData } from './LevelUpScene';
import type { RunSummaryData } from './GameOverScene';

const ARENA_MARGIN = 32;
const BOLT_LIFETIME_MS = 1050;
const AUTO_AIM_RANGE = 520;
const MAX_ACTIVE_ENEMIES = 150;

export class GameScene extends Phaser.Scene {
  private difficulty!: DifficultyConfig;
  private dungeon!: DungeonMap;
  private player!: Player;
  private walls!: Phaser.Physics.Arcade.StaticGroup;
  private wallGfx!: Phaser.GameObjects.Graphics;
  private pillars!: Phaser.Physics.Arcade.StaticGroup;
  private boltPool!: ProjectilePool;
  private enemySpitPool!: ProjectilePool;
  private bossProjPool!: ProjectilePool;
  private enemyPool!: EnemyPool;
  private pickupSystem!: PickupSystem;
  private damageNumbers!: DamageNumbers;
  private waveDirector!: WaveDirector;
  private weaponSystem!: WeaponSystem;
  private ultimateSystem!: UltimateSystem;
  private minionSystem!: MinionSystem;
  private hazardZones!: HazardZoneSystem;
  private bossHazards!: BossHazardSystem;
  private dungeonTraps!: DungeonTrapSystem;
  private healingShrines!: HealingShrineSystem;
  private readonly pillarPositions: Array<{ x: number; y: number }> = [];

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
  private readonly pendingLevelUpQueue: Array<{
    headerOverride?: string;
    subtitleOverride?: string;
    bonusLevelsOnPick?: number;
  }> = [];
  private gameEnded = false;
  private bossKills = 0;
  private vampireCritCounter = 0;
  private killStreak = 0;
  private killStreakResetMs = 0;
  private hitstopIcdMs = 0;
  private hitstopPausedPhysics = false;
  private rangerDashIcdMs = 0;
  private bonusBoltCdMs = 0;
  private bellRelicTimerMs = 0;
  private readonly barrageHitStamp = new WeakMap<PooledEnemy, number>();

  constructor() {
    super({ key: 'GameScene' });
  }

  public create(): void {
    this.paused = false;
    this.levelingUp = false;
    this.pendingLevelUpQueue.length = 0;
    this.gameEnded = false;
    this.bossKills = 0;
    this.vampireCritCounter = 0;
    this.killStreak = 0;
    this.killStreakResetMs = 0;
    this.hitstopIcdMs = 0;
    this.hitstopPausedPhysics = false;
    this.rangerDashIcdMs = 0;
    this.bonusBoltCdMs = 0;
    this.bellRelicTimerMs = 0;
    this.physics.world.resume();
    this.anims.resumeAll();
    this.input.mouse?.disableContextMenu();
    touchInput.resetAll();

    // Generate a fresh procedural Gothic Catacomb Dungeon every run
    this.dungeon = generateDungeon();
    const worldW = this.dungeon.worldWidth;
    const worldH = this.dungeon.worldHeight;

    const worldBounds = new Phaser.Geom.Rectangle(
      ARENA_MARGIN,
      ARENA_MARGIN,
      worldW - ARENA_MARGIN * 2,
      worldH - ARENA_MARGIN * 2
    );
    this.physics.world.setBounds(
      worldBounds.x,
      worldBounds.y,
      worldBounds.width,
      worldBounds.height
    );

    // Seamless dark crypt floor
    this.add
      .tileSprite(0, 0, worldW, worldH, 'crypt_floor')
      .setOrigin(0, 0)
      .setDepth(0);

    // Ornate double-line obsidian-and-brass arena perimeter border
    const border = this.add.graphics().setDepth(2);
    border.lineStyle(12, PALETTE.uiObsidianDeep, 0.92);
    border.strokeRect(
      worldBounds.x - 4,
      worldBounds.y - 4,
      worldBounds.width + 8,
      worldBounds.height + 8
    );
    border.lineStyle(6, PALETTE.wallBorder, 1);
    border.strokeRect(worldBounds.x, worldBounds.y, worldBounds.width, worldBounds.height);
    border.lineStyle(2, PALETTE.wallBorderBrass, 0.72);
    border.strokeRect(
      worldBounds.x + 6,
      worldBounds.y + 6,
      worldBounds.width - 12,
      worldBounds.height - 12
    );

    // Subtle gothic corner brackets at the four corners of the arena
    const cornerLen = 36;
    const bx0 = worldBounds.x + 10;
    const by0 = worldBounds.y + 10;
    const bx1 = worldBounds.x + worldBounds.width - 10;
    const by1 = worldBounds.y + worldBounds.height - 10;
    border.lineStyle(3, PALETTE.uiGoldBright, 0.78);
    border.lineBetween(bx0, by0 + cornerLen, bx0, by0);
    border.lineBetween(bx0, by0, bx0 + cornerLen, by0);
    border.lineBetween(bx1 - cornerLen, by0, bx1, by0);
    border.lineBetween(bx1, by0, bx1, by0 + cornerLen);
    border.lineBetween(bx0, by1 - cornerLen, bx0, by1);
    border.lineBetween(bx0, by1, bx0 + cornerLen, by1);
    border.lineBetween(bx1 - cornerLen, by1, bx1, by1);
    border.lineBetween(bx1, by1, bx1, by1 - cornerLen);

    // Procedural dungeon masonry walls & merged static wall colliders
    this.wallGfx = renderDungeonWalls(this, this.dungeon);
    this.walls = this.physics.add.staticGroup();
    for (const rect of this.dungeon.wallColliders) {
      const zone = this.add.zone(
        rect.x + rect.width * 0.5,
        rect.y + rect.height * 0.5,
        rect.width,
        rect.height
      );
      this.physics.add.existing(zone, true);
      this.walls.add(zone);
    }

    // Pillars & flickering torches
    this.pillarPositions.length = 0;
    this.pillars = this.physics.add.staticGroup();
    this.buildArenaLayout();

    // Entities & zero-GC systems (selected class + weapon style + meta + class mastery + difficulty)
    const selectedClass = metaProgression.save.selectedClass;
    const selectedStyleId = metaProgression.getSelectedStyleId(selectedClass);
    const metaBonuses = metaProgression.getComputedBonuses();
    const masteryBonuses = metaProgression.getClassMasteryBonuses(selectedClass);
    this.difficulty = DIFFICULTY_CONFIGS[metaProgression.save.selectedDifficulty];

    this.player = new Player(
      this,
      this.dungeon.spawnX,
      this.dungeon.spawnY,
      selectedClass,
      selectedStyleId,
      metaBonuses,
      masteryBonuses,
      this.difficulty.hurtInvulnMs
    );
    this.boltPool = new ProjectilePool(this, 'arcane_bolt', 160, worldBounds);
    this.enemySpitPool = new ProjectilePool(this, 'llama_spit', 80, worldBounds);
    this.bossProjPool = new ProjectilePool(this, 'boss_bone_shard', 96, worldBounds);
    this.enemyPool = new EnemyPool(this, 180);
    this.enemyPool.setDifficultySpeedMult(this.difficulty.enemySpeedMult);
    this.enemyPool.setDungeon(this.dungeon);
    this.pickupSystem = new PickupSystem(this, 260);
    this.damageNumbers = new DamageNumbers(this, 64);
    this.waveDirector = new WaveDirector(worldBounds, this.difficulty, this.dungeon);
    this.weaponSystem = new WeaponSystem(
      this,
      worldBounds,
      selectedClass,
      this.player.weaponStyle.startingSpell
    );
    this.ultimateSystem = new UltimateSystem(this);
    this.minionSystem = new MinionSystem(this, 18);
    this.hazardZones = new HazardZoneSystem(this, 34);
    this.bossHazards = new BossHazardSystem(this, 28);
    this.dungeonTraps = new DungeonTrapSystem(this, this.dungeon.traps);
    this.healingShrines = new HealingShrineSystem(
      this,
      worldBounds,
      this.pillarPositions,
      this.dungeon
    );

    // Necromancer enters the crypt with 1 loyal skeleton bodyguard right away
    if (selectedClass === 'necromancer') {
      this.minionSystem.spawnMinion(
        this.dungeon.spawnX + 44,
        this.dungeon.spawnY,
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
        x: { min: ARENA_MARGIN, max: worldW - ARENA_MARGIN },
        y: { min: ARENA_MARGIN, max: worldH - ARENA_MARGIN },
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
    this.physics.add.collider(this.player.sprite, this.walls);
    this.physics.add.collider(this.enemyPool.group, this.walls);
    this.physics.add.collider(this.player.sprite, this.pillars);
    this.physics.add.collider(
      this.enemyPool.group,
      this.pillars,
      undefined,
      (enemyObj) => !(enemyObj as PooledEnemy).bossDashThroughPillars
    );

    const onBoltHitObstacle = (projObj: unknown) => {
      const bolt = projObj as PooledProjectile;
      if (!bolt.active) return;
      this.onBoltImpact(bolt.x, bolt.y);
      this.boltPool.release(bolt);
    };
    const onFireballHitObstacle = (projObj: unknown) => {
      const fb = projObj as PooledProjectile;
      if (!fb.active) return;
      this.weaponSystem.explodeFireball(
        fb,
        this.enemyPool,
        this.getWeaponFxCallbacks(),
        this.hazardZones,
        this.player
      );
    };
    const onArrowHitObstacle = (projObj: unknown) => {
      const arrow = projObj as PooledProjectile;
      if (!arrow.active) return;
      this.hitBloodEmitter.setParticleTint(0xa6ff96);
      this.hitBloodEmitter.explode(5, arrow.x, arrow.y);
      this.weaponSystem.arrowPool.release(arrow);
    };
    const onDaggerHitObstacle = (projObj: unknown) => {
      const dagger = projObj as PooledProjectile;
      if (!dagger.active) return;
      this.hitBloodEmitter.setParticleTint(0xff2a4b);
      this.hitBloodEmitter.explode(5, dagger.x, dagger.y);
      this.weaponSystem.daggerPool.release(dagger);
    };
    const onBoneHitObstacle = (projObj: unknown) => {
      const bone = projObj as PooledProjectile;
      if (!bone.active) return;
      this.hitBloodEmitter.setParticleTint(0xc77dff);
      this.hitBloodEmitter.explode(5, bone.x, bone.y);
      this.weaponSystem.bonePool.release(bone);
    };
    const onFlaskHitObstacle = (projObj: unknown) => {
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
    };
    const onSpitHitObstacle = (projObj: unknown) => {
      const spit = projObj as PooledProjectile;
      if (!spit.active) return;
      this.spawnSpitSplash(spit.x, spit.y);
      this.enemySpitPool.release(spit);
    };
    const onBossProjHitObstacle = (projObj: unknown) => {
      const proj = projObj as PooledProjectile;
      if (!proj.active) return;
      this.spawnBossProjSplash(proj.x, proj.y);
      this.bossProjPool.release(proj);
    };

    // Projectiles vs Pillars
    this.physics.add.overlap(this.boltPool.group, this.pillars, onBoltHitObstacle);
    this.physics.add.overlap(this.weaponSystem.fireballPool.group, this.pillars, onFireballHitObstacle);
    this.physics.add.overlap(this.weaponSystem.arrowPool.group, this.pillars, onArrowHitObstacle);
    this.physics.add.overlap(this.weaponSystem.daggerPool.group, this.pillars, onDaggerHitObstacle);
    this.physics.add.overlap(this.weaponSystem.bonePool.group, this.pillars, onBoneHitObstacle);
    this.physics.add.overlap(this.weaponSystem.flaskPool.group, this.pillars, onFlaskHitObstacle);
    this.physics.add.overlap(this.enemySpitPool.group, this.pillars, onSpitHitObstacle);
    this.physics.add.overlap(this.bossProjPool.group, this.pillars, onBossProjHitObstacle);

    // Projectiles vs Dungeon Walls
    this.physics.add.overlap(this.boltPool.group, this.walls, onBoltHitObstacle);
    this.physics.add.overlap(this.weaponSystem.fireballPool.group, this.walls, onFireballHitObstacle);
    this.physics.add.overlap(this.weaponSystem.arrowPool.group, this.walls, onArrowHitObstacle);
    this.physics.add.overlap(this.weaponSystem.daggerPool.group, this.walls, onDaggerHitObstacle);
    this.physics.add.overlap(this.weaponSystem.bonePool.group, this.walls, onBoneHitObstacle);
    this.physics.add.overlap(this.weaponSystem.flaskPool.group, this.walls, onFlaskHitObstacle);
    this.physics.add.overlap(this.enemySpitPool.group, this.walls, onSpitHitObstacle);
    this.physics.add.overlap(this.bossProjPool.group, this.walls, onBossProjHitObstacle);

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
        this.weaponSystem.explodeFireball(
          fb,
          this.enemyPool,
          this.getWeaponFxCallbacks(),
          this.hazardZones,
          this.player
        );
      }
    );

    // Ranger arrows vs enemies (with 0.35x diminishing returns on barrage shotgun hits)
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

        let arrowDmg = arrow.damage;
        if (arrow.isEmpowered) {
          const now = this.time.now;
          const prev = this.barrageHitStamp.get(enemy) ?? -9999;
          if (now - prev < 140) {
            arrowDmg = Math.max(1, Math.round(arrowDmg * 0.35));
          } else {
            this.barrageHitStamp.set(enemy, now);
          }
        }

        this.applyCombatDamage(enemy, arrowDmg, arrow.rotation, 145, true, arrow.isEmpowered);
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
        this.enemyPool.applyMark(enemy, 3000);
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
      if (!enemy.active || enemy.isIntangible || enemy.behaviorPhase === 'dying') return;
      this.damagePlayer(this.enemyPool.getEffectiveContactDamage(enemy), enemy.x, enemy.y);
    });

    this.physics.add.overlap(this.player.sprite, this.enemySpitPool.group, (_pObj, projObj) => {
      const spit = projObj as PooledProjectile;
      if (!spit.active) return;
      this.spawnSpitSplash(spit.x, spit.y);
      this.damagePlayer(spit.damage, spit.x, spit.y);
      this.enemySpitPool.release(spit);
    });

    this.physics.add.overlap(this.player.sprite, this.bossProjPool.group, (_pObj, projObj) => {
      const proj = projObj as PooledProjectile;
      if (!proj.active) return;
      this.spawnBossProjSplash(proj.x, proj.y);
      this.damagePlayer(proj.damage, proj.x, proj.y);
      this.bossProjPool.release(proj);
    });

    // Camera follow & trauma shake
    this.cameras.main.setBounds(0, 0, worldW, worldH);
    this.cameras.main.startFollow(this.player.sprite, true, 0.14, 0.14);
    this.cameras.main.setZoom(1.25);
    this.cameraJuice = new CameraJuice(this);

    // Subtle screen-space candlelit gothic vignette (scale 0.8 matches camera zoom 1.25)
    this.add
      .image(480, 270, 'vignette')
      .setScrollFactor(0)
      .setScale(0.8)
      .setAlpha(0.36)
      .setDepth(18);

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
    this.input.keyboard?.on('keydown-F', () => this.tryUseFlask());
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (!pointer.wasTouch && pointer.rightButtonDown()) {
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

    const emitMinimap = () => {
      if (!this.scene.isActive('GameScene')) return;
      this.events.emit(HUD_MINIMAP_INIT_EVENT, {
        worldWidth: this.dungeon.worldWidth,
        worldHeight: this.dungeon.worldHeight,
        tileSize: this.dungeon.tileSize,
        gridWidth: this.dungeon.gridWidth,
        gridHeight: this.dungeon.gridHeight,
        tiles: this.dungeon.tiles,
      });
    };
    const hudScene = this.scene.get('HudScene');
    if (this.scene.isActive('HudScene')) {
      emitMinimap();
    } else {
      hudScene.events.once(Phaser.Scenes.Events.CREATE, emitMinimap);
      this.scene.launch('HudScene');
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      touchInput.resetAll();
      soundFX.stopAmbient();
      hudScene?.events.off(Phaser.Scenes.Events.CREATE, emitMinimap);
      this.events.off(HUD_TOGGLE_MUTE_EVENT, onToggleMute);
      this.events.off(HUD_RETURN_MENU_EVENT, onReturnMenu);
      this.boltPool.destroy();
      this.enemySpitPool.destroy();
      this.bossProjPool.destroy();
      this.enemyPool.destroy();
      this.pickupSystem.destroy();
      this.damageNumbers.destroy();
      this.weaponSystem.destroy();
      this.ultimateSystem.destroy();
      this.minionSystem.destroy();
      this.hazardZones.destroy();
      this.bossHazards.destroy();
      this.dungeonTraps.destroy();
      this.healingShrines.destroy();
      this.player.destroy();
      if (this.wallGfx && this.wallGfx.scene) {
        this.wallGfx.destroy();
      }
      if (this.walls && this.walls.children) {
        this.walls.clear(true, true);
      }
    });
  }

  public update(_time: number, delta: number): void {
    if (touchInput.consumePause()) {
      this.togglePause();
    }

    if (this.isSimulationFrozen()) {
      this.pushHudSnapshot();
      return;
    }

    if (touchInput.consumeUlt()) {
      this.tryActivateUltimate();
    }
    if (touchInput.consumeFlask()) {
      this.tryUseFlask();
    }

    const clampedDelta = Math.min(delta, 50);

    this.cameraJuice.update(clampedDelta);
    if (this.cameraJuice.isHitstopped()) {
      if (!this.hitstopPausedPhysics) {
        this.physics.world.pause();
        this.hitstopPausedPhysics = true;
      }
      return;
    } else if (this.hitstopPausedPhysics) {
      this.hitstopPausedPhysics = false;
      if (!this.isSimulationFrozen()) {
        this.physics.world.resume();
      }
    }

    if (this.killStreakResetMs > 0) {
      this.killStreakResetMs = Math.max(0, this.killStreakResetMs - clampedDelta);
      if (this.killStreakResetMs === 0) {
        this.killStreak = 0;
      }
    }
    if (this.hitstopIcdMs > 0) {
      this.hitstopIcdMs = Math.max(0, this.hitstopIcdMs - clampedDelta);
    }
    if (this.rangerDashIcdMs > 0) {
      this.rangerDashIcdMs = Math.max(0, this.rangerDashIcdMs - clampedDelta);
    }
    if (this.bonusBoltCdMs > 0) {
      this.bonusBoltCdMs = Math.max(0, this.bonusBoltCdMs - clampedDelta);
    }

    // Aim target
    const pointer = this.input.activePointer;
    const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.crosshair.setPosition(worldPoint.x, worldPoint.y);
    if (touchInput.isTouchDevice) {
      this.crosshair.setVisible(false);
    }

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
      } else if (touchInput.isTouchDevice) {
        const dir = this.player.getMoveDirection();
        this.aimTarget.set(
          this.player.sprite.x + dir.x * 160,
          this.player.sprite.y + dir.y * 160
        );
        this.autoLockRing.setVisible(false);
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

    const rawPrimaryCd = this.weaponSystem.getPrimaryCooldownMs(this.player);
    const primaryCooldownMs =
      this.player.boneRelicBuffMs > 0
        ? Math.max(85, Math.round(rawPrimaryCd * 0.82))
        : rawPrimaryCd;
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
    this.ultimateSystem.update(
      clampedDelta,
      this.player,
      this.weaponSystem,
      this.enemyPool,
      fx,
      this.enemySpitPool
    );

    // Non-Mage classes that picked Arcane Bolt fire it on its own independent cooldown
    if (
      this.player.weaponStyle.primaryAttack !== 'arcane_bolt' &&
      this.weaponSystem.spellLevels.arcane_bolt > 0 &&
      !this.player.ultBlocksPrimary &&
      this.bonusBoltCdMs <= 0
    ) {
      const boltProfile = this.weaponSystem.getArcaneBoltProfile(this.player);
      this.bonusBoltCdMs = boltProfile.cooldownMs;
      this.fireArcaneBoltFan(this.player.sprite.x, this.player.sprite.y, aimAngle, false);
    }
    this.minionSystem.update(
      clampedDelta,
      this.player,
      this.enemyPool,
      fx,
      this.weaponSystem.getNecroMinionDamageMult()
    );
    this.hazardZones.update(
      clampedDelta,
      this.enemyPool,
      fx,
      this.player,
      (dmg, hx, hy) => this.damagePlayer(dmg, hx, hy)
    );
    if (this.gameEnded) return;
    this.bossHazards.update(
      clampedDelta,
      this.player,
      (dmg, hx, hy) => this.damagePlayer(dmg, hx, hy),
      (bx, by, radius, color) => {
        soundFX.play('bellToll', { pitchSemitones: -3, volume: 0.9 });
        this.cameraJuice.addTrauma(0.26);
        this.hitBloodEmitter.setParticleTint(color);
        this.hitBloodEmitter.explode(14, bx, by);
        const burst = this.add
          .circle(bx, by, radius, color, 0.22)
          .setStrokeStyle(3, 0xffe066, 0.9)
          .setScale(0.25)
          .setDepth(13);
        this.tweens.add({
          targets: burst,
          scale: 1,
          alpha: 0,
          duration: 240,
          ease: 'Quad.easeOut',
          onComplete: () => {
            if (burst.scene) burst.destroy();
          },
        });
      }
    );
    if (this.gameEnded) return;

    // Procedural Catacomb Traps (Spike Grates, Flame Vents, Curse Runes)
    this.dungeonTraps.update(
      clampedDelta,
      this.player,
      this.enemyPool,
      this.cameras.main.worldView,
      this.waveDirector.elapsedSeconds,
      this.difficulty.enemyDmgMult,
      {
        onHitPlayer: (dmg, tx, ty, slowFactor, slowMs) => {
          if (slowFactor !== undefined && slowMs !== undefined && !this.player.invulnerable) {
            this.player.applyHazardSlow(slowFactor, slowMs);
          }
          if (dmg > 0) {
            this.damagePlayer(dmg, tx, ty);
          }
        },
        onHitEnemy: (enemy, dmg, tx, ty, kb, applyVuln) => {
          if (!enemy.active) return;
          if (applyVuln) {
            this.enemyPool.applyAcid(enemy, 1.35, 0.45, 2200);
          }
          const hitAngle = Math.atan2(enemy.y - ty, enemy.x - tx);
          this.applyCombatDamage(enemy, dmg, hitAngle, kb, false, false, false);
        },
      }
    );
    if (this.gameEnded) return;

    // Healing Shrines (periodic arena sustain shrines)
    this.healingShrines.update(clampedDelta, this.player, {
      onShrineSpawn: () => {
        this.events.emit(HUD_BANNER_EVENT, 'КУПЕЛЬ ИСЦЕЛЕНИЯ ПОЯВИЛАСЬ!', '#52e59a');
        soundFX.play('heal', { pitchSemitones: -2, volume: 0.7 });
      },
      onShrineActivate: (sx, sy, healAmount, shockwaveRadius) => {
        const healed = this.player.heal(healAmount, true);
        if (healed > 0) {
          this.damageNumbers.spawn(
            this.player.sprite.x,
            this.player.sprite.y - 22,
            `+${healed}`,
            'heal'
          );
        }
        this.hitBloodEmitter.setParticleTint(0x52e59a);
        this.hitBloodEmitter.explode(22, sx, sy);

        const ring = this.add
          .circle(sx, sy, shockwaveRadius, 0x52e59a, 0.16)
          .setStrokeStyle(4, 0xf2d079, 0.92)
          .setScale(0.15)
          .setDepth(13);
        this.tweens.add({
          targets: ring,
          scale: 1,
          alpha: 0,
          duration: 320,
          ease: 'Quad.easeOut',
          onComplete: () => {
            if (ring.scene) ring.destroy();
          },
        });

        soundFX.play('heal', { pitchSemitones: 4, volume: 1.2 });
        soundFX.play('nova', { pitchSemitones: 5, volume: 0.5 });
        this.cameraJuice.addTrauma(0.22);
        this.events.emit(HUD_BANNER_EVENT, 'КУПЕЛЬ ИСЦЕЛЕНИЯ!', '#52e59a');

        const targets = this.enemyPool.getEnemiesInRadius(sx, sy, shockwaveRadius);
        const snapshot = targets.slice();
        const waveDmg = Math.round(this.player.baseDamage * 0.8);
        for (let i = 0; i < snapshot.length; i++) {
          const target = snapshot[i];
          if (!target.active) continue;
          const angle = Math.atan2(target.y - sy, target.x - sx);
          this.applyCombatDamage(target, waveDmg, angle, 340, false, false, false);
        }
      },
    });

    // Boss #2 Relic: Bell Resonance periodic bronze shockwave every 6.5s
    if (this.player.hasBellRelic) {
      this.bellRelicTimerMs -= clampedDelta;
      if (this.bellRelicTimerMs <= 0) {
        this.bellRelicTimerMs = 6500;
        this.triggerBellRelicPulse();
      }
    }

    // Endless Wave Director (scales weights, respects maxConcurrent & active boss)
    const hasBoss =
      this.enemyPool.getActiveBossInfo(
        this.cameras.main.worldView,
        this.player.sprite.x,
        this.player.sprite.y
      ) !== null;
    const spawns = this.waveDirector.update(
      clampedDelta,
      this.cameras.main.worldView,
      this.enemyPool.activeCount,
      MAX_ACTIVE_ENEMIES,
      hasBoss,
      (id) => this.enemyPool.getCountById(id)
    );
    if (this.waveDirector.consumeBloodSurgeFlag()) {
      this.cameraJuice.addTrauma(0.32);
      this.events.emit(HUD_BANNER_EVENT, 'КРОВАВЫЙ ПРИЛИВ!', '#ff4d6d');
    }
    for (const s of spawns) {
      const spawned = this.enemyPool.spawn(s.id, s.x, s.y, s.hpMultiplier, s.damageMultiplier);
      if (spawned && spawned.def.isBoss) {
        this.cameraJuice.addTrauma(0.58);
        const bossHex =
          spawned.def.id === 'bell_warden'
            ? '#ff9f43'
            : spawned.def.id === 'crimson_stag'
              ? '#ff4d6d'
              : '#f5ead6';
        this.events.emit(
          HUD_BOSS_BANNER_EVENT,
          `${spawned.def.name.toUpperCase()} — ПРОБУЖДЕНИЕ!`,
          bossHex
        );
      }
    }

    // Enemies (passing player velocity for Rabbit/Llama/Wraith predictive AI & multi-phase bosses)
    const pBody = this.player.sprite.body as Phaser.Physics.Arcade.Body;
    this.enemyPool.update(
      clampedDelta,
      this.player.sprite.x,
      this.player.sprite.y,
      {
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
        onToadExplode: (x, y, radius, playerDmg, friendlyDmg, isWeak) => {
          this.handleToadExplosion(x, y, radius, playerDmg, friendlyDmg, isWeak);
        },
        onGolemSlam: (x, y, radius, damage) => {
          this.cameraJuice.addTrauma(0.32);
          this.spawnGolemSlamRing(x, y, radius);
          const dist = Phaser.Math.Distance.Between(
            x,
            y,
            this.player.sprite.x,
            this.player.sprite.y
          );
          if (dist <= radius + 10) {
            this.damagePlayer(damage, x, y);
          }
        },
        onCultSummon: (x, y) => {
          if (this.enemyPool.activeCount >= MAX_ACTIVE_ENEMIES) return;
          const elapsedMin = this.waveDirector.elapsedSeconds / 60;
          const hpM = (1 + elapsedMin * 0.36) * 0.6 * this.difficulty.enemyHpMult;
          const dmgM = (1 + elapsedMin * 0.14) * this.difficulty.enemyDmgMult;
          this.enemyPool.spawn('rabbit', x, y, hpM, dmgM, true);
          this.hitBloodEmitter.setParticleTint(0xff2950);
          this.hitBloodEmitter.explode(6, x, y);
        },
        onBossShoot: (x, y, angle, speed, damage, textureKey) => {
          this.bossProjPool.spawn(x, y, angle, speed, 2600, damage, 0, false, textureKey);
        },
        onBossPhaseShift: (bossName, phase, title, color) => {
          this.cameraJuice.addTrauma(0.52);
          this.cameras.main.flash(180, 145, 22, 42, false);
          this.events.emit(
            HUD_BOSS_BANNER_EVENT,
            `${bossName.toUpperCase()} • ФАЗА ${phase}: ${title}`,
            color
          );
        },
        onBossBellRing: (x, y, maxRadius, speed, damage) => {
          this.cameraJuice.addTrauma(0.34);
          this.bossHazards.spawnBellRing(x, y, maxRadius, speed, damage);
        },
        onBossConsecration: (x, y, radius, telegraphMs, damage) => {
          this.bossHazards.spawnConsecration(
            x,
            y,
            radius,
            telegraphMs,
            damage,
            3200,
            Math.round(7 * this.difficulty.enemyDmgMult)
          );
        },
        onBossFirePatch: (x, y) => {
          this.bossHazards.spawnFirePatch(
            x,
            y,
            34,
            4500,
            Math.round(8 * this.difficulty.enemyDmgMult)
          );
        },
        onBossBloodRing: (x, y) => {
          this.cameraJuice.addTrauma(0.45);
          this.bossHazards.spawnBloodRing(
            x,
            y,
            470,
            255,
            8000,
            5000,
            Math.round(9 * this.difficulty.enemyDmgMult)
          );
        },
        onBossSummon: (id, x, y) => {
          if (this.enemyPool.activeCount >= MAX_ACTIVE_ENEMIES) return;
          const elapsedMin = this.waveDirector.elapsedSeconds / 60;
          const hpM = (1 + elapsedMin * 0.36) * 0.65 * this.difficulty.enemyHpMult;
          const dmgM = (1 + elapsedMin * 0.14) * this.difficulty.enemyDmgMult;
          this.enemyPool.spawn(id, x, y, hpM, dmgM, true);
          this.hitBloodEmitter.setParticleTint(0xff8c2b);
          this.hitBloodEmitter.explode(6, x, y);
        },
      },
      pBody.velocity.x,
      pBody.velocity.y
    );
    if (this.gameEnded) return;

    // Projectiles
    this.boltPool.update(clampedDelta, (x, y) => this.onBoltImpact(x, y));
    this.enemySpitPool.update(clampedDelta, (x, y) => this.spawnSpitSplash(x, y));
    this.bossProjPool.update(clampedDelta, (x, y) => this.spawnBossProjSplash(x, y));

    // Pickups
    const collected = this.pickupSystem.update(
      clampedDelta,
      this.player.sprite.x,
      this.player.sprite.y,
      this.player.magnetRadius
    );
    if (collected.healGained > 0) {
      const healed = this.player.heal(collected.healGained);
      if (healed > 0) {
        this.damageNumbers.spawn(
          this.player.sprite.x,
          this.player.sprite.y - 18,
          `+${healed}`,
          'heal'
        );
      }
    }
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
        for (let i = 0; i < levels; i++) {
          this.pendingLevelUpQueue.push({});
        }
        this.openNextLevelUpOverlay();
      }
    }
    if (collected.collectedRelics.length > 0) {
      for (let i = 0; i < collected.collectedRelics.length; i++) {
        this.handleBossRelicCollected(collected.collectedRelics[i]);
      }
    }

    this.damageNumbers.update(clampedDelta);
    this.pushHudSnapshot();
  }

  private tryUseFlask(): void {
    if (this.isSimulationFrozen()) return;
    const healed = this.player.useFlask();
    if (healed <= 0) return;

    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    this.hitBloodEmitter.setParticleTint(0x52e59a);
    this.hitBloodEmitter.explode(16, px, py);
    this.damageNumbers.spawn(px, py - 20, `+${healed}`, 'heal');

    const ring = this.add
      .circle(px, py, 34, 0x52e59a, 0.18)
      .setStrokeStyle(2.5, 0xb8ffd9, 0.9)
      .setScale(0.3)
      .setDepth(13);
    this.tweens.add({
      targets: ring,
      scale: 1.45,
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });
  }

  private tryActivateUltimate(): void {
    if (this.isSimulationFrozen()) return;
    const activated = this.ultimateSystem.tryActivate(
      this.player,
      this.lastAimAngle,
      this.weaponSystem,
      this.enemyPool,
      this.minionSystem,
      this.getWeaponFxCallbacks()
    );
    if (activated && this.player.hasBellRelic) {
      this.triggerBellRelicPulse();
    }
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
      return;
    }

    if (atk === 'arrow_shot') {
      soundFX.play('bow', { pitchSemitones: Phaser.Math.Between(-2, 2) });
      this.weaponSystem.fireRangerArrows(x, y, angle, this.player, 1, 0.1, false);
      return;
    }

    if (atk === 'blood_claws') {
      this.weaponSystem.performBloodClaws(
        this.player,
        angle,
        this.enemyPool,
        this.getWeaponFxCallbacks()
      );
      return;
    }

    if (atk === 'blood_daggers') {
      this.weaponSystem.fireBloodDaggers(x, y, angle, this.player);
      return;
    }

    if (atk === 'bone_bolt') {
      this.weaponSystem.fireBoneBolt(x, y, angle, this.player);
      return;
    }

    if (atk === 'acid_flask') {
      soundFX.play('flaskThrow', { pitchSemitones: Phaser.Math.Between(-2, 2), volume: 0.9 });
      const targetDist = Phaser.Math.Distance.Between(x, y, this.aimTarget.x, this.aimTarget.y);
      this.weaponSystem.throwAcidFlask(x, y, angle, this.player, targetDist);
      return;
    }

    // Mage Arcane Resonance passive: every 5th (or 4th at Mastery Lv.3+) shot is empowered!
    const isMage = this.player.heroClass.id === 'mage';
    const cadence = this.player.masteryBonuses.passiveUpgraded ? 4 : 5;
    const isResonance = isMage && this.player.primaryShotCount % cadence === 0;

    soundFX.play('bolt', { pitchSemitones: isResonance ? 5 : 0 });
    this.fireArcaneBoltFan(x, y, angle, isResonance);

    // Mage exclusive upgrade: Double Echo multicast chance (uses live lastAimAngle!)
    if (isMage) {
      const echoLvl = this.weaponSystem.getClassUpgradeLevel('cls_mage_multicast');
      if (echoLvl > 0 && Math.random() < echoLvl * 0.14) {
        this.time.delayedCall(90, () => {
          if (this.isSimulationFrozen() || this.player.isDead) return;
          soundFX.play('bolt', { pitchSemitones: 3, volume: 0.7 });
          this.fireArcaneBoltFan(
            this.player.sprite.x,
            this.player.sprite.y,
            this.lastAimAngle,
            false
          );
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
    if (this.gameEnded || this.pendingLevelUpQueue.length === 0 || this.levelingUp) return;

    const spec = this.pendingLevelUpQueue.shift()!;
    const bonusLevels = Math.max(1, spec.bonusLevelsOnPick ?? 1);
    this.levelingUp = true;
    this.physics.world.pause();
    this.anims.pauseAll();
    this.input.setDefaultCursor('default');
    this.pushHudSnapshot();

    const data: LevelUpSceneData = {
      level: this.player.level,
      choices: this.weaponSystem.rollChoices(3),
      headerOverride: spec.headerOverride,
      subtitleOverride: spec.subtitleOverride,
      bonusLevelsOnPick: bonusLevels > 1 ? bonusLevels : undefined,
      onPick: (upgradeId: UpgradeId) => {
        if (this.gameEnded) return;
        for (let i = 0; i < bonusLevels; i++) {
          this.weaponSystem.applyUpgrade(upgradeId, this.player);
        }
        const def = UPGRADE_REGISTRY[upgradeId];
        this.events.emit(
          HUD_BANNER_EVENT,
          bonusLevels > 1
            ? `${def.name.toUpperCase()} (+${bonusLevels})!`
            : `${def.name.toUpperCase()}!`,
          def.kind === 'class' ? '#ffe066' : '#7cf0ff'
        );

        this.levelingUp = false;
        if (this.pendingLevelUpQueue.length > 0) {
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
    const count = boltProfile.count;
    const centerIdx = Math.floor(count / 2);
    const startOffset = -((count - 1) * boltProfile.spreadRad) / 2;
    for (let i = 0; i < count; i++) {
      const isCenterEmpowered = empowered && i === centerIdx;
      const dmgMult = isCenterEmpowered
        ? this.player.masteryBonuses.passiveUpgraded
          ? 2.2
          : 2.0
        : 1;
      const dmg = Math.round(boltProfile.damage * dmgMult);
      const a = angle + startOffset + i * boltProfile.spreadRad;
      this.boltPool.spawn(
        x + Math.cos(a) * 14,
        y + Math.sin(a) * 14,
        a,
        boltProfile.speed,
        BOLT_LIFETIME_MS,
        dmg,
        boltProfile.pierce,
        isCenterEmpowered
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
        forceCrit = false,
        isDirectional = true
      ) => {
        this.applyCombatDamage(
          enemy,
          baseDamage,
          hitAngle,
          knockback,
          allowCrit,
          forceCrit,
          isDirectional
        );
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
    forceCrit = false,
    isDirectional = true
  ): void {
    if (
      !enemy.active ||
      enemy.isIntangible ||
      enemy.behaviorPhase === 'dying' ||
      enemy.bossPhaseShiftMs > 0
    ) {
      return;
    }

    // Golem frontal stone shield blocks crits and cuts directional damage to 25% (65% if acid-corroded)
    const shieldMult = this.enemyPool.getShieldDamageMult(enemy, hitAngle, isDirectional);
    const shielded = shieldMult < 1;

    const isCrit = !shielded && (forceCrit || (allowCrit && Math.random() < this.player.critChance));
    const vampMult = this.weaponSystem.getVampireLowHpDamageMult(this.player);
    const dashMult = this.player.getPostDashDamageMult();
    const vuln = this.enemyPool.getEffectiveVulnerability(enemy);
    const extraCritMult =
      this.player.heroClass.id === 'ranger'
        ? this.weaponSystem.getRangerOvercapCritBonus(this.player)
        : 0;
    const effectiveCritMult = this.player.critMultiplier + extraCritMult;
    const dmg = Math.max(
      1,
      Math.round(
        baseDamage *
          shieldMult *
          vampMult *
          dashMult *
          vuln *
          (isCrit ? effectiveCritMult : 1)
      )
    );

    const ex = enemy.x;
    const ey = enemy.y;
    const def = enemy.def;
    const wasWindupToad = def.id === 'bloat_toad' && enemy.behaviorPhase === 'windup';
    const wasSummoned = enemy.isSummoned;
    const killed = this.enemyPool.applyDamage(
      enemy,
      dmg,
      hitAngle,
      shielded ? knockback * 0.25 : isCrit ? knockback * 1.35 : knockback
    );

    this.damageNumbers.spawn(
      ex,
      ey - 10,
      shielded ? `${dmg}` : isCrit ? `${dmg}!` : `${dmg}`,
      isCrit ? 'crit' : 'normal'
    );

    if (shielded) {
      soundFX.play('shieldBlock', { pitchSemitones: Phaser.Math.Between(-2, 2), volume: 0.9 });
      this.hitBloodEmitter.setParticleTint(0xa5aec7);
      this.hitBloodEmitter.explode(4, ex, ey);
    } else if (isCrit) {
      soundFX.play('crit', { pitchSemitones: Phaser.Math.Between(-1, 2) });
      this.cameraJuice.addTrauma(0.16);
      if (this.hitstopIcdMs <= 0 && !forceCrit) {
        this.cameraJuice.triggerHitstop(26);
        this.hitstopIcdMs = 160;
      }

      // Ranger passive: Predator Instinct stacks speed & fire rate + trims dash CD on crits
      if (this.player.heroClass.id === 'ranger') {
        const frenzyLvl = this.weaponSystem.getClassUpgradeLevel('cls_ranger_frenzy');
        const upgraded = this.player.masteryBonuses.passiveUpgraded;
        const perStack = (upgraded ? 0.16 : 0.12) + frenzyLvl * 0.06;
        this.player.triggerPredatorFrenzy(perStack, upgraded ? 2600 : 2200);
        if (this.rangerDashIcdMs <= 0) {
          this.player.reduceDashCooldown(40);
          this.rangerDashIcdMs = 150;
        }
      }

      // Vampire passive: lifesteal proc on crits
      if (this.player.heroClass.id === 'vampire') {
        this.vampireCritCounter++;
        const critCadence = this.player.masteryBonuses.passiveUpgraded ? 3 : 4;
        if (this.vampireCritCounter % critCadence === 0) {
          this.triggerVampireLifesteal();
        }
      }
    } else {
      soundFX.play('hit', { pitchSemitones: Phaser.Math.Between(-2, 2) });
    }

    if (killed) {
      if (wasWindupToad) {
        this.handleToadExplosion(ex, ey, 78, 24, 48, false);
      }
      if (def.id === 'cult_goat') {
        this.enemyPool.triggerDeathPurge(ex, ey, 260);
      }
      this.onEnemyKilled(
        ex,
        ey,
        def.id,
        def.isBoss,
        wasSummoned ? Math.max(2, Math.round(def.xpValue * 0.2)) : def.xpValue,
        wasSummoned ? 0 : def.goldChance,
        wasSummoned ? 0 : def.goldValue
      );
    }
  }

  private triggerVampireLifesteal(): void {
    const fangsLvl = this.weaponSystem.getClassUpgradeLevel('cls_vampire_fangs');
    const healAmt = 3 + fangsLvl;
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

    // Boss #3 Relic (Apex Hunter Mark): -300ms Ultimate CD on every kill
    if (this.player.hasStagRelic) {
      this.ultimateSystem.reduceCooldown(300);
    }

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
          true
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
      this.bossHazards.clearAll();
      this.pickupSystem.magnetizeAll();
      this.cameraJuice.triggerHitstop(85);
      this.events.emit(HUD_BOSS_BANNER_EVENT, 'БОСС ПОВЕРЖЕН! ЗАБЕРИ РЕЛИКВИЮ!', '#ffd166');
    }

    const tintByEnemy: Record<string, number> = {
      slime: 0x4a8059,
      rabbit: 0xd92638,
      llama: 0x87727c,
      bloat_toad: 0xff9500,
      crypt_golem: 0x767e99,
      veil_wraith: 0xff2ea6,
      cult_goat: 0xff1f4b,
      skeleton_hand: 0xe8e0cf,
      bell_warden: 0xff8c2b,
      crimson_stag: 0xff2950,
    };
    this.hitBloodEmitter.setParticleTint(tintByEnemy[enemyId] ?? 0xffffff);
    this.hitBloodEmitter.explode(isBoss ? 28 : 10, x, y);

    // Flask kill refill
    if (isBoss) {
      if (this.player.refillFlaskCharge()) {
        this.events.emit(HUD_BANNER_EVENT, 'ФЛЯГА ВОСПОЛНЕНА! [F]', '#52e59a');
      }
    } else if (this.player.registerFlaskKill()) {
      this.events.emit(HUD_BANNER_EVENT, 'ФЛЯГА ВОСПОЛНЕНА! [F]', '#52e59a');
    }

    if (isBoss) {
      for (let i = 0; i < 4; i++) {
        this.pickupSystem.spawn(x, y, 'xp_large', Math.round(xpValue / 4));
      }
      for (let i = 0; i < 8; i++) {
        this.pickupSystem.spawn(x, y, 'gold', Math.max(2, Math.round(goldValue / 8)));
      }
      this.pickupSystem.spawn(x - 20, y, 'heal_orb', Math.max(25, Math.round(this.player.maxHp * 0.28)));
      this.pickupSystem.spawn(x + 20, y, 'boss_relic', 1, enemyId as EnemyId);
    } else {
      this.pickupSystem.spawn(x, y, xpValue >= 14 ? 'xp_large' : 'xp', xpValue);
      if (Math.random() <= goldChance) {
        this.pickupSystem.spawn(x, y, 'gold', goldValue);
      }
      const def = ENEMY_REGISTRY[enemyId as EnemyId];
      const lowHp = this.player.hp / Math.max(1, this.player.maxHp) < 0.4;
      const elapsedMin = this.waveDirector.elapsedSeconds / 60;
      if (def?.isElite) {
        if (Math.random() < (lowHp ? 0.28 : 0.18)) {
          this.pickupSystem.spawn(x, y, 'heal_orb', Math.round(20 + elapsedMin * 2));
        }
      } else if (goldChance > 0) {
        if (Math.random() < (lowHp ? 0.035 : 0.016)) {
          this.pickupSystem.spawn(x, y, 'heal_orb', Math.round(11 + elapsedMin * 1.5));
        }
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

    // Knight passive: Cursed Armor thorns burst on taking damage (+3 HP per kill, cap +9)
    if (this.player.heroClass.id === 'knight' && !this.player.isDead) {
      const thornsKills = this.weaponSystem.triggerKnightThornsBurst(
        this.player,
        this.enemyPool,
        this.getWeaponFxCallbacks()
      );
      if (thornsKills > 0) {
        const healed = this.player.heal(Math.min(9, thornsKills * 3));
        if (healed > 0) {
          soundFX.play('heal', { volume: 0.75 });
          this.damageNumbers.spawn(
            this.player.sprite.x,
            this.player.sprite.y - 18,
            `+${healed}`,
            'heal'
          );
        }
      }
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
    this.hitBloodEmitter.setParticleTint(0xffea47);
    this.hitBloodEmitter.explode(6, x, y);
  }

  private spawnBossProjSplash(x: number, y: number): void {
    this.hitBloodEmitter.setParticleTint(0xff5c8a);
    this.hitBloodEmitter.explode(7, x, y);
  }

  private handleBossRelicCollected(bossId: EnemyId): void {
    this.cameraJuice.addTrauma(0.32);
    this.sparkEmitter.explode(24, this.player.sprite.x, this.player.sprite.y);

    if (bossId === 'bell_warden') {
      this.player.hasBellRelic = true;
      this.bellRelicTimerMs = 1200;
      this.events.emit(
        HUD_BOSS_BANNER_EVENT,
        'РЕЛИКВИЯ: НАБАТ РЕЗОНАНСА (УДАРНАЯ ВОЛНА КАЖДЫЕ 6.5с + УЛЬТА)',
        '#ff9f43'
      );
      this.pendingLevelUpQueue.push({
        headerOverride: '★ ОСКОЛОК ПОГРЕБАЛЬНОГО НАБАТА ★',
        subtitleOverride: 'РЕЛИКВИЯ ЗВОНАРЯ • ВЫБРАННОЕ УЛУЧШЕНИЕ ПОЛУЧИТ +2 УРОВНЯ!',
        bonusLevelsOnPick: 2,
      });
      this.openNextLevelUpOverlay();
      return;
    }

    if (bossId === 'crimson_stag') {
      this.player.hasStagRelic = true;
      this.weaponSystem.syncPlayerStats(this.player);
      const healed = this.player.heal(this.player.maxHp);
      if (healed > 0) {
        this.damageNumbers.spawn(
          this.player.sprite.x,
          this.player.sprite.y - 20,
          `+${healed}`,
          'heal'
        );
      }
      this.ultimateSystem.resetCooldown();
      this.events.emit(
        HUD_BOSS_BANNER_EVENT,
        'РЕЛИКВИЯ: ВЕНЕЦ ОХОТЫ (+12% КРИТ, +30% КРИТ-УРОН, -0.3с КД УЛЬТЫ ЗА КИЛЛ)',
        '#ff4d6d'
      );
      this.pendingLevelUpQueue.push(
        {
          headerOverride: '★ ВЕНЕЦ БАГРОВОЙ ОХОТЫ (1 / 2) ★',
          subtitleOverride: 'ТРОФЕЙ ОЛЕНЯ БЕЗДНЫ • ВЫБЕРИ ПЕРВОЕ УЛУЧШЕНИЕ',
        },
        {
          headerOverride: '★ ВЕНЕЦ БАГРОВОЙ ОХОТЫ (2 / 2) ★',
          subtitleOverride: 'ТРОФЕЙ ОЛЕНЯ БЕЗДНЫ • ВЫБЕРИ ВТОРОЕ УЛУЧШЕНИЕ',
        }
      );
      this.openNextLevelUpOverlay();
      return;
    }

    // Default / Boss #1: Skeleton Hand -> Bone Reliquary
    this.player.boneRelicBuffMs = 14000;
    this.events.emit(
      HUD_BOSS_BANNER_EVENT,
      'РЕЛИКВИЯ: КОСТЯНОЙ РЕЛИКВАРИЙ (14с: +22% СКР АТАКИ И -25% КД РЫВКА)',
      '#ffe066'
    );
    this.pendingLevelUpQueue.push({
      headerOverride: '★ КОСТЯНОЙ РЕЛИКВАРИЙ ★',
      subtitleOverride: 'ТРОФЕЙ КОСТЯНОЙ РУКИ • ВЫБЕРИ УЛУЧШЕНИЕ',
    });
    this.openNextLevelUpOverlay();
  }

  private triggerBellRelicPulse(): void {
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const radius = 145;
    const dmg = Math.round(this.player.baseDamage * 2.2 * this.player.damageMultiplier);

    soundFX.play('bellToll', { pitchSemitones: 3, volume: 0.78 });
    this.cameraJuice.addTrauma(0.18);
    this.hitBloodEmitter.setParticleTint(0xff9f43);
    this.hitBloodEmitter.explode(14, px, py);

    const ring = this.add
      .circle(px, py, radius, 0xff9f43, 0.14)
      .setStrokeStyle(4, 0xffe066, 0.92)
      .setScale(0.15)
      .setDepth(13);

    this.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 300,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });

    const targets = this.enemyPool.getEnemiesInRadius(px, py, radius);
    const snapshot = targets.slice();
    for (let i = 0; i < snapshot.length; i++) {
      const target = snapshot[i];
      if (!target.active) continue;
      const angle = Math.atan2(target.y - py, target.x - px);
      this.applyCombatDamage(target, dmg, angle, 280, true, false, false);
    }
  }

  private handleToadExplosion(
    x: number,
    y: number,
    radius: number,
    playerDamage: number,
    friendlyDamage: number,
    isWeak: boolean
  ): void {
    soundFX.play('toadBlast', { volume: isWeak ? 0.75 : 1.0 });
    this.cameraJuice.addTrauma(isWeak ? 0.2 : 0.36);
    this.hitBloodEmitter.setParticleTint(0xff9500);
    this.hitBloodEmitter.explode(isWeak ? 12 : 20, x, y);

    const ring = this.add
      .circle(x, y, radius, 0xff9500, 0.28)
      .setStrokeStyle(3, 0xfff056, 0.95)
      .setScale(0.2)
      .setDepth(13);

    this.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });

    // Damage player if caught in blast
    const pDist = Phaser.Math.Distance.Between(x, y, this.player.sprite.x, this.player.sprite.y);
    if (pDist <= radius + 8) {
      this.damagePlayer(playerDamage, x, y);
    }

    // Friendly fire: living powder-keg blasts nearby enemies (ignores Golem frontal shield!)
    const nearby = this.enemyPool.getEnemiesInRadius(x, y, radius + 12);
    const snapshot = nearby.slice();
    for (let i = 0; i < snapshot.length; i++) {
      const target = snapshot[i];
      if (!target.active) continue;
      const a = Math.atan2(target.y - y, target.x - x);
      this.applyCombatDamage(target, friendlyDamage, a, 240, false, false, false);
    }

    // Chain-ignite nearby Bloat Toads and leave a sulfur puddle
    this.enemyPool.igniteNearbyToads(x, y, radius + 24);
    this.hazardZones.spawnEnemySulfurPool(
      x,
      y,
      isWeak ? 48 : 60,
      isWeak ? 3500 : 4800,
      Math.round(6 * this.difficulty.enemyDmgMult)
    );
  }

  private spawnGolemSlamRing(x: number, y: number, radius: number): void {
    soundFX.play('impact', { pitchSemitones: -7, volume: 1.1 });
    this.hitBloodEmitter.setParticleTint(0xa5aec7);
    this.hitBloodEmitter.explode(14, x, y);

    const ring = this.add
      .circle(x, y, radius, 0x767e99, 0.24)
      .setStrokeStyle(3, 0xff9e2c, 0.95)
      .setScale(0.2)
      .setDepth(13);

    this.tweens.add({
      targets: ring,
      scale: 1,
      alpha: 0,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });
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
      onComplete: () => {
        if (ring.scene) ring.destroy();
      },
    });
  }

  private buildClassStatusBadge(): ClassStatusHudBadge {
    const id = this.player.heroClass.id;
    switch (id) {
      case 'mage': {
        const cadence = this.player.masteryBonuses.passiveUpgraded ? 4 : 5;
        const multLabel = this.player.masteryBonuses.passiveUpgraded ? 'x2.2' : 'x2';
        const charge = this.player.primaryShotCount % cadence;
        const ready = charge === cadence - 1;
        return {
          text: ready ? `★ РЕЗОНАНС: ГОТОВ (${multLabel})!` : `РЕЗОНАНС: ${charge} / ${cadence}`,
          color: ready ? '#ffe066' : '#7cf0ff',
          borderColor: ready ? 0xffd166 : 0x6ce8ff,
        };
      }
      case 'knight': {
        const pct = Math.round(this.player.getEffectiveDamageReduction() * 100);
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
        const full = cur >= Math.max(4, max - 1) && max > 0;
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
      this.buildClassStatusBadge(),
      this.healingShrines.getActiveShrineInfo(
        this.cameras.main.worldView,
        this.player.sprite.x,
        this.player.sprite.y
      ),
      this.difficulty.shortLabel,
      this.difficulty.colorHex
    );
    this.events.emit(HUD_UPDATE_EVENT, snap);
  }

  private buildArenaLayout(): void {
    for (const p of this.dungeon.pillars) {
      const px = p.x;
      const py = p.y;
      this.pillarPositions.push({ x: px, y: py });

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
