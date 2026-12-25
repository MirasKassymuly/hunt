import Phaser from 'phaser';

export interface PooledProjectile extends Phaser.Physics.Arcade.Image {
  lifeMs: number;
  damage: number;
  pierceLeft: number;
  hitTargets: Set<object>;
}

/**
 * Zero-GC Object Pool for Arcade Physics projectiles.
 * Disables physics bodies when pooled (`body.enable = false`) to eliminate
 * Arcade Physics broadphase cost on inactive projectiles.
 */
export class ProjectilePool {
  public readonly group: Phaser.Physics.Arcade.Group;
  private readonly inactive: PooledProjectile[] = [];
  private readonly active: PooledProjectile[] = [];
  private readonly worldBounds: Phaser.Geom.Rectangle;

  constructor(
    scene: Phaser.Scene,
    textureKey: string,
    initialSize: number,
    worldBounds: Phaser.Geom.Rectangle
  ) {
    this.worldBounds = worldBounds;
    this.group = scene.physics.add.group({ runChildUpdate: false });

    for (let i = 0; i < initialSize; i++) {
      const proj = scene.physics.add.image(0, 0, textureKey) as PooledProjectile;
      proj.hitTargets = new Set<object>();
      this.group.add(proj);
      this.deactivate(proj);
      this.inactive.push(proj);
    }
  }

  public spawn(
    x: number,
    y: number,
    angle: number,
    speed: number,
    lifeMs: number,
    damage = 10,
    pierce = 0
  ): PooledProjectile | null {
    const proj = this.inactive.pop();
    if (!proj) return null;

    proj.setActive(true).setVisible(true);
    proj.setPosition(x, y);
    proj.setDepth(9);
    proj.setRotation(angle);
    proj.lifeMs = lifeMs;
    proj.damage = damage;
    proj.pierceLeft = pierce;
    proj.hitTargets.clear();

    const body = proj.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
    body.setCircle(6, 4, 4);
    body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);

    this.active.push(proj);
    return proj;
  }

  public release(proj: PooledProjectile): void {
    const idx = this.active.indexOf(proj);
    if (idx !== -1) {
      this.active.splice(idx, 1);
    }
    if (proj.active) {
      this.deactivate(proj);
      this.inactive.push(proj);
    }
  }

  public update(
    delta: number,
    onBoundaryHit?: (x: number, y: number) => void
  ): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const proj = this.active[i];
      if (!proj.active) {
        this.active.splice(i, 1);
        continue;
      }

      proj.lifeMs -= delta;
      const hitWall = !this.worldBounds.contains(proj.x, proj.y);

      if (proj.lifeMs <= 0 || hitWall) {
        if (hitWall && onBoundaryHit) {
          onBoundaryHit(proj.x, proj.y);
        }
        this.active.splice(i, 1);
        this.deactivate(proj);
        this.inactive.push(proj);
      }
    }
  }

  public destroy(): void {
    this.active.length = 0;
    this.inactive.length = 0;
    this.group.clear(true, true);
  }

  private deactivate(proj: PooledProjectile): void {
    proj.setActive(false).setVisible(false);
    proj.lifeMs = 0;
    proj.hitTargets.clear();
    const body = proj.body as Phaser.Physics.Arcade.Body;
    body.stop();
    body.enable = false;
  }
}
