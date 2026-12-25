import Phaser from 'phaser';
import { userSettings } from '../state/Settings';

interface FloatingNumber {
  text: Phaser.GameObjects.Text;
  active: boolean;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
}

/**
 * Zero-GC pool of floating damage/status numbers.
 */
export class DamageNumbers {
  private readonly pool: FloatingNumber[] = [];

  constructor(scene: Phaser.Scene, poolSize = 48) {
    for (let i = 0; i < poolSize; i++) {
      const text = scene.add
        .text(0, 0, '', {
          fontFamily: 'monospace',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#08060d',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(30)
        .setVisible(false);

      this.pool.push({
        text,
        active: false,
        vx: 0,
        vy: 0,
        lifeMs: 0,
        maxLifeMs: 550,
      });
    }
  }

  public spawn(
    x: number,
    y: number,
    label: string,
    style: 'normal' | 'crit' | 'playerHurt' | 'heal' | 'gold' = 'normal'
  ): void {
    if (!userSettings.current.damageNumbers && style !== 'playerHurt') return;
    const slot = this.pool.find((item) => !item.active);
    if (!slot) return;

    slot.active = true;
    slot.lifeMs = style === 'crit' ? 680 : 520;
    slot.maxLifeMs = slot.lifeMs;
    slot.vx = Phaser.Math.FloatBetween(-26, 26);
    slot.vy = style === 'crit' ? -72 : -52;

    const colorMap: Record<typeof style, string> = {
      normal: '#f4eeff',
      crit: '#ffe066',
      playerHurt: '#ff5268',
      heal: '#6bf28f',
      gold: '#ffd166',
    };

    slot.text
      .setText(label)
      .setPosition(x + Phaser.Math.FloatBetween(-6, 6), y - 8)
      .setColor(colorMap[style])
      .setFontSize(style === 'crit' ? 16 : 13)
      .setScale(style === 'crit' ? 1.25 : 1)
      .setAlpha(1)
      .setVisible(true);
  }

  public update(delta: number): void {
    const dt = delta / 1000;
    for (const slot of this.pool) {
      if (!slot.active) continue;
      slot.lifeMs -= delta;
      if (slot.lifeMs <= 0) {
        slot.active = false;
        slot.text.setVisible(false);
        continue;
      }

      slot.text.x += slot.vx * dt;
      slot.text.y += slot.vy * dt;
      slot.vy += 90 * dt; // subtle gravity arc

      const ratio = slot.lifeMs / slot.maxLifeMs;
      slot.text.setAlpha(ratio < 0.35 ? ratio / 0.35 : 1);
    }
  }

  public destroy(): void {
    for (const slot of this.pool) {
      if (slot.text.scene) slot.text.destroy();
    }
    this.pool.length = 0;
  }
}
