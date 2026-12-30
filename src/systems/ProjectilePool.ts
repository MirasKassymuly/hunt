import Phaser from 'phaser';

export interface PooledProjectile extends Phaser.Physics.Arcade.Image {
  lifeMs: number;
  damage: number;
  pierceLeft: number;
  isEmpowered: boolean;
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
  private readonly defaultTextureKey: string;

  constructor(
    scene: Phaser.Scene,
    textureKey: string,
    initialSize: number,
    worldBounds: Phaser.Geom.Rectangle
  ) {
    this.worldBounds = worldBounds;
    this.defaultTextureKey = textureKey;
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
    pierce = 0,
    isEmpowered = false,
    textureKey?: string
  ): PooledProjectile | null {
    const proj = this.inactive.pop();
    if (!proj) return null;

    if (textureKey) {
      proj.setTexture(textureKey);
    }
    proj.setActive(true).setVisible(true);
    proj.setPosition(x, y);
    proj.setDepth(9);
    proj.setRotation(angle);
    proj.setScale(isEmpowered ? 1.45 : 1);
    if (isEmpowered) {
      proj.setTint(0xffe066);
    } else {
      proj.clearTint();
    }
    proj.lifeMs = lifeMs;
    proj.damage = damage;
    proj.pierceLeft = pierce;
    proj.isEmpowered = isEmpowered;
    proj.hitTargets.clear();

    const body = proj.body as Phaser.Physics.Arcade.Body;
    body.enable = true;
    body.reset(x, y);
    const hitR = textureKey ? 7 : 6;
    const offX = Math.max(0, Math.round(proj.width / 2 - hitR));
    const offY = Math.max(0, Math.round(proj.height / 2 - hitR));
    body.setCircle(hitR, offX, offY);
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
    onBoundaryHit?: (x: number, y: number) => void,
    onExpire?: (x: number, y: number, proj: PooledProjectile) => void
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
        const px = proj.x;
        const py = proj.y;
        this.active.splice(i, 1);
        this.deactivate(proj);
        this.inactive.push(proj);
        if (hitWall && onBoundaryHit) {
          onBoundaryHit(px, py);
        } else if (!hitWall && onExpire) {
          onExpire(px, py, proj);
        }
      }
    }
  }

  public destroy(): void {
    this.active.length = 0;
    this.inactive.length = 0;
    if (this.group && this.group.children) {
      this.group.clear(true, true);
    }
  }

  private deactivate(proj: PooledProjectile): void {
    proj.setActive(false).setVisible(false);
    if (proj.texture.key !== this.defaultTextureKey) {
      proj.setTexture(this.defaultTextureKey);
    }
    proj.clearTint();
    proj.setScale(1);
    proj.lifeMs = 0;
    proj.isEmpowered = false;
    proj.hitTargets.clear();
    const body = proj.body as Phaser.Physics.Arcade.Body;
    body.stop();
    body.enable = false;
  }
}
