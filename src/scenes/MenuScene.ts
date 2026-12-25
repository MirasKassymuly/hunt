import Phaser from 'phaser';
import {
  HERO_CLASSES,
  HERO_CLASS_IDS,
  META_UPGRADES,
  META_UPGRADE_IDS,
  type HeroClassId,
  type MetaUpgradeId,
} from '../config/MetaConfig';
import { metaProgression } from '../state/MetaProgression';
import { soundFX } from '../assets/SoundFX';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

/**
 * Main Menu + Hub: Hunter Meta-Level, Class Selection (Mage & Knight),
 * and the Altar of Permanent Gold Upgrades.
 */
export class MenuScene extends Phaser.Scene {
  private goldText!: Phaser.GameObjects.Text;
  private metaLvlText!: Phaser.GameObjects.Text;
  private metaXpText!: Phaser.GameObjects.Text;
  private metaXpFill!: Phaser.GameObjects.Rectangle;
  private muteText!: Phaser.GameObjects.Text;
  private resetConfirm = false;

  private classCards = new Map<
    HeroClassId,
    {
      bg: Phaser.GameObjects.Rectangle;
      statusText: Phaser.GameObjects.Text;
      statsText: Phaser.GameObjects.Text;
    }
  >();

  private upgradeRows = new Map<
    MetaUpgradeId,
    {
      pips: Phaser.GameObjects.Rectangle[];
      btnBg: Phaser.GameObjects.Rectangle;
      btnText: Phaser.GameObjects.Text;
    }
  >();

  constructor() {
    super({ key: 'MenuScene' });
  }

  public create(): void {
    this.input.setDefaultCursor('default');
    this.resetConfirm = false;
    this.classCards.clear();
    this.upgradeRows.clear();

    // Crypt tiled background + atmospheric vignette
    this.add.tileSprite(0, 0, 960, 540, 'crypt_floor').setOrigin(0, 0).setDepth(0);
    this.add.rectangle(480, 270, 960, 540, 0x090710, 0.56).setDepth(1);
    this.add.image(480, 270, 'vignette').setDepth(2);

    // Decorative flickering torches flanking the title
    for (const tx of [120, 840]) {
      const glow = this.add
        .image(tx, 52, 'torch_glow')
        .setDepth(2)
        .setBlendMode(Phaser.BlendModes.ADD);
      const torch = this.add.sprite(tx, 48, 'torch_0').setDepth(4).setScale(1.15);
      torch.play('torch_burn');
      this.tweens.add({
        targets: glow,
        alpha: { from: 0.65, to: 1 },
        scale: { from: 0.92, to: 1.08 },
        duration: 420,
        yoyo: true,
        repeat: -1,
      });
    }

    this.buildHeader();
    this.buildClassPanel();
    this.buildAltarPanel();
    this.buildFooter();

    this.refreshUI();

    this.input.keyboard?.on('keydown-M', () => {
      soundFX.toggleMute();
      this.refreshUI();
    });

    this.input.keyboard?.on('keydown-ENTER', () => this.startRun());
    this.input.keyboard?.on('keydown-SPACE', () => this.startRun());
  }

  private buildHeader(): void {
    // Title
    this.add
      .text(480, 32, 'H U N T', {
        fontFamily: 'monospace',
        fontSize: '34px',
        fontStyle: 'bold',
        color: '#f5ecff',
        stroke: '#08060d',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(10);

    // Meta-level + Gold + Records strip
    this.add
      .rectangle(480, 82, 900, 44, 0x110d1c, 0.88)
      .setStrokeStyle(1, 0x3f3459)
      .setDepth(9);

    this.metaLvlText = this.add
      .text(46, 73, 'ОХОТНИК УР. 1', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#7cf0ff',
      })
      .setDepth(10);

    // Meta XP bar
    this.add
      .rectangle(146, 94, 200, 8, 0x1c162b)
      .setStrokeStyle(1, 0x4c3f6e)
      .setDepth(10);
    this.metaXpFill = this.add
      .rectangle(47, 94, 198, 6, 0x9d4edd)
      .setOrigin(0, 0.5)
      .setDepth(11);

    this.metaXpText = this.add
      .text(254, 88, '0 / 75 XP', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#bfb3d9',
      })
      .setDepth(10);

    // Best records summary
    const stats = metaProgression.save.stats;
    this.add
      .text(
        480,
        82,
        `РЕКОРД: ${formatTime(stats.bestTimeSec)}   |   УБИЙСТВ: ${stats.totalKills}   |   ЗАБЕГОВ: ${stats.totalRuns}`,
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#b6a8d4',
        }
      )
      .setOrigin(0.5)
      .setDepth(10);

    // Gold treasury
    this.goldText = this.add
      .text(792, 82, 'ЗОЛОТО: 0', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setOrigin(1, 0.5)
      .setDepth(10);

    // Sound mute button
    const muteBtn = this.add
      .rectangle(866, 82, 108, 26, 0x1a1429, 0.95)
      .setStrokeStyle(1, 0x4c3f6e)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.muteText = this.add
      .text(866, 82, '[M] ЗВУК: ВКЛ', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#d4c9eb',
      })
      .setOrigin(0.5)
      .setDepth(11);

    muteBtn.on('pointerdown', () => {
      soundFX.toggleMute();
      this.refreshUI();
    });
  }

  private buildClassPanel(): void {
    const panelX = 212;
    const panelY = 286;
    const panelW = 364;
    const panelH = 344;

    this.add
      .rectangle(panelX, panelY, panelW, panelH, 0x110d1c, 0.86)
      .setStrokeStyle(1, 0x3f3459)
      .setDepth(8);

    this.add
      .text(panelX, 130, 'ВЫБОР КЛАССА', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f0e6ff',
      })
      .setOrigin(0.5)
      .setDepth(10);

    HERO_CLASS_IDS.forEach((classId, idx) => {
      const def = HERO_CLASSES[classId];
      const cy = 214 + idx * 150;
      const cw = 334;
      const ch = 132;

      const bg = this.add
        .rectangle(panelX, cy, cw, ch, 0x191329, 0.95)
        .setStrokeStyle(2, 0x453963)
        .setDepth(9)
        .setInteractive({ useHandCursor: true });

      // Animated sprite preview
      this.add
        .rectangle(panelX - 118, cy - 4, 62, 62, 0x0e0a17)
        .setStrokeStyle(1, def.accentColor, 0.7)
        .setDepth(10);

      const preview = this.add
        .sprite(panelX - 118, cy - 4, def.idleTexture)
        .setScale(1.65)
        .setDepth(11);
      preview.play(def.walkAnimKey);

      this.add
        .text(panelX - 76, cy - 52, `${def.name.toUpperCase()}`, {
          fontFamily: 'monospace',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#ffffff',
        })
        .setDepth(10);

      this.add
        .text(panelX - 76, cy - 33, def.title, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#9e92b5',
        })
        .setDepth(10);

      this.add
        .text(panelX - 76, cy - 16, def.description, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#d4c9eb',
          wordWrap: { width: 228 },
        })
        .setDepth(10);

      const statsText = this.add
        .text(panelX - 76, cy + 20, '', {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#a7e8ff',
        })
        .setDepth(10);

      const statusText = this.add
        .text(panelX + 154, cy + 46, '', {
          fontFamily: 'monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffe066',
        })
        .setOrigin(1, 0.5)
        .setDepth(10);

      bg.on('pointerdown', () => {
        if (metaProgression.selectClass(classId)) {
          soundFX.play('cardPick');
          this.refreshUI();
        } else {
          soundFX.play('impact', { pitchSemitones: -5 });
        }
      });

      this.classCards.set(classId, { bg, statusText, statsText });
    });
  }

  private buildAltarPanel(): void {
    const panelX = 674;
    const panelY = 286;
    const panelW = 512;
    const panelH = 344;

    this.add
      .rectangle(panelX, panelY, panelW, panelH, 0x110d1c, 0.86)
      .setStrokeStyle(1, 0x3f3459)
      .setDepth(8);

    this.add
      .text(panelX, 130, 'АЛТАРЬ ПОСТОЯННЫХ УЛУЧШЕНИЙ', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5)
      .setDepth(10);

    META_UPGRADE_IDS.forEach((id, idx) => {
      const def = META_UPGRADES[id];
      const ry = 166 + idx * 43;

      this.add
        .rectangle(panelX, ry, 486, 37, 0x181226, 0.92)
        .setStrokeStyle(1, 0x2f2647)
        .setDepth(9);

      this.add.image(panelX - 222, ry, def.iconKey).setScale(0.7).setDepth(10);

      this.add
        .text(panelX - 196, ry - 12, def.name, {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#f2ebff',
        })
        .setDepth(10);

      this.add
        .text(panelX - 196, ry + 3, def.description, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#a99cc4',
        })
        .setDepth(10);

      // 5 rank pips
      const pips: Phaser.GameObjects.Rectangle[] = [];
      for (let p = 0; p < def.maxRank; p++) {
        const pip = this.add
          .rectangle(panelX + 56 + p * 14, ry, 10, 10, 0x2a223d)
          .setStrokeStyle(1, 0x5c4d80)
          .setDepth(10);
        pips.push(pip);
      }

      // Buy button
      const btnBg = this.add
        .rectangle(panelX + 186, ry, 98, 26, 0x2c2242)
        .setStrokeStyle(1, 0x62508a)
        .setDepth(10)
        .setInteractive({ useHandCursor: true });

      const btnText = this.add
        .text(panelX + 186, ry, '', {
          fontFamily: 'monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffd166',
        })
        .setOrigin(0.5)
        .setDepth(11);

      btnBg.on('pointerdown', () => {
        if (metaProgression.buyUpgrade(id)) {
          soundFX.play('cardPick', { pitchSemitones: 2 });
          this.refreshUI();
        } else {
          soundFX.play('impact', { pitchSemitones: -4, volume: 0.6 });
        }
      });

      this.upgradeRows.set(id, { pips, btnBg, btnText });
    });
  }

  private buildFooter(): void {
    const startBtn = this.add
      .rectangle(480, 496, 286, 46, 0x3b2463)
      .setStrokeStyle(2, 0x7cf0ff)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    const startLabel = this.add
      .text(480, 496, 'ВОЙТИ В СКЛЕП  [ENTER]', {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(11);

    startBtn.on('pointerover', () => {
      startBtn.setFillStyle(0x52348a);
      startLabel.setColor('#7cf0ff');
    });
    startBtn.on('pointerout', () => {
      startBtn.setFillStyle(0x3b2463);
      startLabel.setColor('#ffffff');
    });
    startBtn.on('pointerdown', () => this.startRun());

    // Subtle save-reset button with 2-click confirmation
    const resetText = this.add
      .text(926, 514, '[Сброс прогресса]', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#6b5e85',
      })
      .setOrigin(1, 0.5)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    resetText.on('pointerdown', () => {
      if (!this.resetConfirm) {
        this.resetConfirm = true;
        resetText.setText('[Точно сбросить? Клик ещё раз]').setColor('#ff5c7a');
        this.time.delayedCall(3000, () => {
          this.resetConfirm = false;
          if (resetText.active) {
            resetText.setText('[Сброс прогресса]').setColor('#6b5e85');
          }
        });
      } else {
        metaProgression.resetSave();
        soundFX.play('hurt', { volume: 0.7 });
        this.scene.restart();
      }
    });
  }

  private refreshUI(): void {
    const save = metaProgression.save;
    const req = metaProgression.metaXpRequired;
    const bonuses = metaProgression.getComputedBonuses();

    this.metaLvlText.setText(`ОХОТНИК УР. ${save.metaLevel}`);
    this.metaXpText.setText(`${save.metaXp} / ${req} XP`);
    this.metaXpFill.setScale(Phaser.Math.Clamp(save.metaXp / Math.max(1, req), 0, 1), 1);
    this.goldText.setText(`ЗОЛОТО: ${save.gold}`);
    this.muteText.setText(soundFX.isMuted ? '[M] ЗВУК: ВЫКЛ' : '[M] ЗВУК: ВКЛ');

    // Update class cards
    for (const classId of HERO_CLASS_IDS) {
      const def = HERO_CLASSES[classId];
      const ui = this.classCards.get(classId);
      if (!ui) continue;

      const unlocked = metaProgression.isClassUnlocked(classId);
      const selected = save.selectedClass === classId;
      const hp = def.baseStats.maxHp + bonuses.bonusHp;
      const dmg = Math.round(def.baseStats.baseDamage * bonuses.damageMult);
      const spd = Math.round(def.baseStats.moveSpeed * bonuses.speedMult);
      ui.statsText.setText(`HP: ${hp}  |  УРОН: ${dmg}  |  СКР: ${spd}`);

      if (!unlocked) {
        ui.bg.setFillStyle(0x120e1c, 0.72);
        ui.bg.setStrokeStyle(1, 0x3b3154);
        ui.statusText.setText(`ЗАКРЫТ (НУЖЕН УР. ${def.unlockMetaLevel})`).setColor('#ff5c7a');
      } else if (selected) {
        ui.bg.setFillStyle(0x261d3d, 0.98);
        ui.bg.setStrokeStyle(2, def.accentColor, 1);
        ui.statusText.setText('✓ ВЫБРАН').setColor('#6bf28f');
      } else {
        ui.bg.setFillStyle(0x191329, 0.92);
        ui.bg.setStrokeStyle(1, 0x524470);
        ui.statusText.setText('ВЫБРАТЬ').setColor('#ffd166');
      }
    }

    // Update Altar rows
    for (const id of META_UPGRADE_IDS) {
      const ui = this.upgradeRows.get(id);
      if (!ui) continue;
      const rank = metaProgression.getUpgradeRank(id);
      const nextCost = metaProgression.getNextUpgradeCost(id);
      const canAfford = metaProgression.canAffordUpgrade(id);

      ui.pips.forEach((pip, i) => {
        pip.setFillStyle(i < rank ? 0xffd166 : 0x251e36);
      });

      if (nextCost === null) {
        ui.btnBg.setFillStyle(0x1f2e24).setStrokeStyle(1, 0x40c057);
        ui.btnText.setText('МАКС').setColor('#6bf28f');
      } else if (canAfford) {
        ui.btnBg.setFillStyle(0x3a2a5e).setStrokeStyle(1, 0xffd166);
        ui.btnText.setText(`${nextCost} g`).setColor('#ffe066');
      } else {
        ui.btnBg.setFillStyle(0x1a1526).setStrokeStyle(1, 0x382f4f);
        ui.btnText.setText(`${nextCost} g`).setColor('#73678c');
      }
    }
  }

  private startRun(): void {
    soundFX.play('cardPick');
    this.scene.start('GameScene');
  }
}
