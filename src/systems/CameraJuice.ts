import Phaser from 'phaser';
import { userSettings } from '../state/Settings';

/**
 * Trauma-based Screen Shake + Hitstop controller.
 * - Trauma decays smoothly each frame; shake intensity scales as trauma^2
 * - Hard maximum cap prevents motion sickness when many hits happen at once
 * - Respects userSettings.screenShake toggle
 */
export class CameraJuice {
  private readonly scene: Phaser.Scene;
  private trauma = 0;
  private readonly maxShakePx = 8;
  private readonly traumaDecayPerSec = 2.6;

  private kickX = 0;
  private kickY = 0;
  private hitstopRemainingMs = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
  }

  public addTrauma(amount: number): void {
    if (!userSettings.current.screenShake) return;
    this.trauma = Phaser.Math.Clamp(this.trauma + amount, 0, 1);
  }

  public addDirectionalKick(angle: number, strengthPx: number): void {
    if (!userSettings.current.screenShake) return;
    const capped = Math.min(strengthPx, 5);
    this.kickX = Phaser.Math.Clamp(this.kickX - Math.cos(angle) * capped, -6, 6);
    this.kickY = Phaser.Math.Clamp(this.kickY - Math.sin(angle) * capped, -6, 6);
  }

  public triggerHitstop(durationMs: number): void {
    this.hitstopRemainingMs = Math.max(this.hitstopRemainingMs, Math.min(durationMs, 110));
  }

  public isHitstopped(): boolean {
    return this.hitstopRemainingMs > 0;
  }

  public update(delta: number): void {
    if (this.hitstopRemainingMs > 0) {
      this.hitstopRemainingMs = Math.max(0, this.hitstopRemainingMs - delta);
    }

    if (!userSettings.current.screenShake) {
      this.trauma = 0;
      this.kickX = 0;
      this.kickY = 0;
      this.scene.cameras.main.setFollowOffset(0, 0);
      return;
    }

    const dtSec = delta / 1000;
    this.trauma = Math.max(0, this.trauma - this.traumaDecayPerSec * dtSec);

    const kickDecay = Math.exp(-18 * dtSec);
    this.kickX *= kickDecay;
    this.kickY *= kickDecay;
    if (Math.abs(this.kickX) < 0.05) this.kickX = 0;
    if (Math.abs(this.kickY) < 0.05) this.kickY = 0;

    const shakeMag = this.trauma * this.trauma * this.maxShakePx;
    const offsetX = (Math.random() * 2 - 1) * shakeMag + this.kickX;
    const offsetY = (Math.random() * 2 - 1) * shakeMag + this.kickY;

    this.scene.cameras.main.setFollowOffset(-offsetX, -offsetY);
  }
}
