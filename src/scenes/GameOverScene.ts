import Phaser from 'phaser';
import { metaProgression, type RunRewardReport } from '../state/MetaProgression';
import { soundFX } from '../assets/SoundFX';

export interface RunSummaryData {
  elapsedSec: number;
  kills: number;
  level: number;
  gold: number;
}

export class GameOverScene extends Phaser.Scene {
  private summary: RunSummaryData = {
    elapsedSec: 0,
    kills: 0,
    level: 1,
    gold: 0,
  };
  private reward!: RunRewardReport;

  constructor() {
    super({ key: 'GameOverScene' });
  }

  public init(data: RunSummaryData): void {
    this.summary = data;
    this.reward = metaProgression.recordRun({
      elapsedSec: data.elapsedSec,
      kills: data.kills,
      level: data.level,
      goldCollected: data.gold,
    });
  }

  public create(): void {
    this.input.setDefaultCursor('default');

    this.add.rectangle(480, 270, 960, 540, 0x07050d, 0.9);
    this.add
      .rectangle(480, 270, 560, 444, 0x120e1c, 0.96)
      .setStrokeStyle(2, 0x732033, 1);

    this.add
      .text(480, 82, 'ВЫ ПАЛИ В СКЛЕПЕ', {
        fontFamily: 'monospace',
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#ff4d6d',
        stroke: '#08060d',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    if (this.reward.isNewBestTime && this.summary.elapsedSec >= 5) {
      this.add
        .text(480, 112, '★ НОВЫЙ РЕКОРД ВЫЖИВАНИЯ! ★', {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffe066',
        })
        .setOrigin(0.5);
    }

    const totalSec = Math.floor(this.summary.elapsedSec);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');

    // Run stats block
    this.add
      .rectangle(480, 174, 496, 86, 0x191329, 0.9)
      .setStrokeStyle(1, 0x3b3154);

    const leftStats = [
      `Время выживания:   ${mins}:${secs}`,
      `Убито врагов:      ${this.summary.kills}`,
      `Уровень забега:    ${this.summary.level}`,
    ];
    this.add
      .text(252, 146, leftStats.join('\n'), {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#ede4ff',
        lineSpacing: 7,
      });

    // Meta rewards block (Gold & Meta-XP)
    this.add
      .rectangle(480, 294, 496, 134, 0x191329, 0.95)
      .setStrokeStyle(1, 0x5c4385);

    this.add
      .text(480, 240, 'ДОБЫЧА И ОПЫТ ОХОТНИКА', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    this.add
      .text(
        252,
        258,
        `Золото:  +${this.reward.totalGoldEarned} g   (собрано ${this.reward.goldCollected} + награда ${this.reward.goldBonus})`,
        {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#ffe066',
        }
      );

    this.add.text(
      252,
      278,
      `Всего в казне:  ${metaProgression.save.gold} g`,
      {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#c9bddb',
      }
    );

    const leveledUp = this.reward.newMetaLevel > this.reward.prevMetaLevel;
    const lvlLine = leveledUp
      ? `Опыт охотника:  +${this.reward.metaXpEarned} XP   (УР. ${this.reward.prevMetaLevel} → ${this.reward.newMetaLevel}!)`
      : `Опыт охотника:  +${this.reward.metaXpEarned} XP   (УР. ${this.reward.newMetaLevel})`;

    this.add.text(252, 302, lvlLine, {
      fontFamily: 'monospace',
      fontSize: '12px',
      fontStyle: leveledUp ? 'bold' : 'normal',
      color: leveledUp ? '#7cf0ff' : '#d8b4fe',
    });

    // Animated Meta-XP bar
    const barW = 452;
    this.add
      .rectangle(480, 330, barW, 12, 0x100c1a)
      .setStrokeStyle(1, 0x524470);

    const targetRatio = Phaser.Math.Clamp(
      this.reward.newMetaXp / Math.max(1, this.reward.newMetaXpRequired),
      0,
      1
    );
    const xpFill = this.add
      .rectangle(480 - barW / 2 + 1, 330, barW - 2, 10, 0x9d4edd)
      .setOrigin(0, 0.5)
      .setScale(0, 1);

    this.tweens.add({
      targets: xpFill,
      scaleX: targetRatio,
      duration: 650,
      ease: 'Cubic.easeOut',
    });

    this.add
      .text(480, 347, `${this.reward.newMetaXp} / ${this.reward.newMetaXpRequired} XP до следующего уровня`, {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#a99cc4',
      })
      .setOrigin(0.5);

    // Unlock callout if any (e.g., Dark Knight unlocked!)
    if (this.reward.unlockedMessages.length > 0) {
      soundFX.play('levelup');
      this.add
        .text(480, 382, this.reward.unlockedMessages.join('  •  '), {
          fontFamily: 'monospace',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#6bf28f',
          stroke: '#08060d',
          strokeThickness: 3,
        })
        .setOrigin(0.5);
    }

    // Buttons: Retry & Hub/Altar
    const retryBtn = this.add
      .rectangle(362, 444, 214, 42, 0x3a255e)
      .setStrokeStyle(2, 0x7cf0ff)
      .setInteractive({ useHandCursor: true });

    const retryLabel = this.add
      .text(362, 444, 'НОВЫЙ ЗАБЕГ [ENTER]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const menuBtn = this.add
      .rectangle(598, 444, 214, 42, 0x2a1f3d)
      .setStrokeStyle(2, 0xffd166)
      .setInteractive({ useHandCursor: true });

    const menuLabel = this.add
      .text(598, 444, 'АЛТАРЬ / МЕНЮ [ESC]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffe066',
      })
      .setOrigin(0.5);

    retryBtn.on('pointerover', () => {
      retryBtn.setFillStyle(0x523585);
      retryLabel.setColor('#7cf0ff');
    });
    retryBtn.on('pointerout', () => {
      retryBtn.setFillStyle(0x3a255e);
      retryLabel.setColor('#ffffff');
    });

    menuBtn.on('pointerover', () => {
      menuBtn.setFillStyle(0x412f61);
      menuLabel.setColor('#ffffff');
    });
    menuBtn.on('pointerout', () => {
      menuBtn.setFillStyle(0x2a1f3d);
      menuLabel.setColor('#ffe066');
    });

    const restart = () => {
      soundFX.play('cardPick');
      this.scene.stop('GameOverScene');
      this.scene.start('GameScene');
    };

    const goToMenu = () => {
      soundFX.play('toggle');
      this.scene.stop('GameOverScene');
      this.scene.start('MenuScene');
    };

    retryBtn.on('pointerdown', restart);
    menuBtn.on('pointerdown', goToMenu);
    this.input.keyboard?.once('keydown-ENTER', restart);
    this.input.keyboard?.once('keydown-ESC', goToMenu);
  }
}
