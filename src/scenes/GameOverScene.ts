import Phaser from 'phaser';
import {
  CLASS_MASTERY_MAX_LEVEL,
  HERO_CLASSES,
  type HeroClassId,
} from '../config/Classes';
import { metaProgression, type RunRewardReport } from '../state/MetaProgression';
import { soundFX } from '../assets/SoundFX';

export interface RunSummaryData {
  classId: HeroClassId;
  elapsedSec: number;
  kills: number;
  bossKills: number;
  level: number;
  gold: number;
  extracted?: boolean;
}

export class GameOverScene extends Phaser.Scene {
  private summary: RunSummaryData = {
    classId: 'mage',
    elapsedSec: 0,
    kills: 0,
    bossKills: 0,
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
      classId: data.classId,
      elapsedSec: data.elapsedSec,
      kills: data.kills,
      bossKills: data.bossKills,
      level: data.level,
      goldCollected: data.gold,
    });
  }

  public create(): void {
    this.input.setDefaultCursor('default');

    const extracted = Boolean(this.summary.extracted);
    this.add.rectangle(480, 270, 960, 540, 0x07050d, 0.9);
    this.add
      .rectangle(480, 270, 600, 472, 0x120e1c, 0.96)
      .setStrokeStyle(2, extracted ? 0x4cc9f0 : 0x732033, 1);

    this.add
      .text(480, 64, extracted ? 'ЗАБЕГ ЗАВЕРШЁН' : 'ВЫ ПАЛИ В СКЛЕПЕ', {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: extracted ? '#7cf0ff' : '#ff4d6d',
        stroke: '#08060d',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    if (this.reward.isNewBestTime && this.summary.elapsedSec >= 5) {
      this.add
        .text(480, 90, '★ НОВЫЙ РЕКОРД ВЫЖИВАНИЯ! ★', {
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
    const heroDef = HERO_CLASSES[this.summary.classId];

    // Run summary box
    this.add
      .rectangle(480, 146, 536, 74, 0x191329, 0.9)
      .setStrokeStyle(1, 0x3b3154);

    this.add.text(
      232,
      120,
      `Класс:  ${heroDef.name}\nВремя:  ${mins}:${secs}`,
      {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#ede4ff',
        lineSpacing: 8,
      }
    );

    this.add.text(
      496,
      120,
      `Убийства: ${this.summary.kills} (Боссы: ${this.summary.bossKills})\nУровень забега: ${this.summary.level}`,
      {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#ede4ff',
        lineSpacing: 8,
      }
    );

    // Rewards box (Gold + Hunter Meta-XP + Class Mastery XP)
    this.add
      .rectangle(480, 290, 536, 190, 0x191329, 0.95)
      .setStrokeStyle(1, 0x5c4385);

    this.add
      .text(480, 210, 'ДОБЫЧА И ПРОГРЕСС', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    this.add.text(
      232,
      226,
      `Золото: +${this.reward.totalGoldEarned}g  (собрано ${this.reward.goldCollected} + награда ${this.reward.goldBonus})   |   Казна: ${metaProgression.save.gold}g`,
      {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#ffe066',
      }
    );

    // 1. Account Hunter Meta-XP bar
    const metaLvlUp = this.reward.newMetaLevel > this.reward.prevMetaLevel;
    this.add.text(
      232,
      252,
      metaLvlUp
        ? `Охотник: +${this.reward.metaXpEarned} XP  (УР. ${this.reward.prevMetaLevel} → ${this.reward.newMetaLevel}!)`
        : `Охотник: +${this.reward.metaXpEarned} XP  (УР. ${this.reward.newMetaLevel})`,
      {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: metaLvlUp ? 'bold' : 'normal',
        color: metaLvlUp ? '#7cf0ff' : '#d8b4fe',
      }
    );

    const barW = 492;
    this.add.rectangle(480, 276, barW, 11, 0x100c1a).setStrokeStyle(1, 0x524470);
    const metaFill = this.add
      .rectangle(480 - barW / 2 + 1, 276, barW - 2, 9, 0x9d4edd)
      .setOrigin(0, 0.5)
      .setScale(0, 1);

    this.tweens.add({
      targets: metaFill,
      scaleX: Phaser.Math.Clamp(
        this.reward.newMetaXp / Math.max(1, this.reward.newMetaXpRequired),
        0,
        1
      ),
      duration: 600,
      ease: 'Cubic.easeOut',
    });

    this.add
      .text(726, 253, `${this.reward.newMetaXp}/${this.reward.newMetaXpRequired} XP`, {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#a99cc4',
      })
      .setOrigin(1, 0);

    // 2. Class Mastery XP bar
    const clsLvlUp = this.reward.newClassLevel > this.reward.prevClassLevel;
    const isMasterMax = this.reward.newClassLevel >= CLASS_MASTERY_MAX_LEVEL;
    const clsText = isMasterMax
      ? `Мастерство (${heroDef.name}): МАКС (УР. ${CLASS_MASTERY_MAX_LEVEL})`
      : clsLvlUp
        ? `Мастерство (${heroDef.name}): +${this.reward.classXpEarned} XP  (УР. ${this.reward.prevClassLevel} → ${this.reward.newClassLevel}!)`
        : `Мастерство (${heroDef.name}): +${this.reward.classXpEarned} XP  (УР. ${this.reward.newClassLevel})`;

    this.add.text(232, 300, clsText, {
      fontFamily: 'monospace',
      fontSize: '12px',
      fontStyle: clsLvlUp ? 'bold' : 'normal',
      color: clsLvlUp ? '#6bf28f' : '#a7e8ff',
    });

    this.add.rectangle(480, 324, barW, 11, 0x100c1a).setStrokeStyle(1, 0x524470);
    const clsFill = this.add
      .rectangle(480 - barW / 2 + 1, 324, barW - 2, 9, heroDef.accentColor)
      .setOrigin(0, 0.5)
      .setScale(0, 1);

    this.tweens.add({
      targets: clsFill,
      scaleX: isMasterMax
        ? 1
        : Phaser.Math.Clamp(
            this.reward.newClassXp / Math.max(1, this.reward.newClassXpRequired),
            0,
            1
          ),
      delay: 140,
      duration: 600,
      ease: 'Cubic.easeOut',
    });

    if (!isMasterMax) {
      this.add
        .text(726, 301, `${this.reward.newClassXp}/${this.reward.newClassXpRequired} XP`, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#a99cc4',
        })
        .setOrigin(1, 0);
    }

    // Unlock callout banners
    if (this.reward.unlockedMessages.length > 0) {
      soundFX.play('levelup');
      this.add
        .text(480, 360, this.reward.unlockedMessages.slice(0, 2).join('\n'), {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#6bf28f',
          align: 'center',
          stroke: '#08060d',
          strokeThickness: 3,
        })
        .setOrigin(0.5);
    }

    // Buttons
    const retryBtn = this.add
      .rectangle(360, 458, 218, 42, 0x3a255e)
      .setStrokeStyle(2, 0x7cf0ff)
      .setInteractive({ useHandCursor: true });

    const retryLabel = this.add
      .text(360, 458, 'НОВЫЙ ЗАБЕГ [ENTER]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    const menuBtn = this.add
      .rectangle(600, 458, 218, 42, 0x2a1f3d)
      .setStrokeStyle(2, 0xffd166)
      .setInteractive({ useHandCursor: true });

    const menuLabel = this.add
      .text(600, 458, 'ХАБ И ГЕРОИ [ESC]', {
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
      this.scene.start('GameScene');
    };

    const goToMenu = () => {
      soundFX.play('toggle');
      this.scene.start('MenuScene');
    };

    retryBtn.on('pointerdown', restart);
    menuBtn.on('pointerdown', goToMenu);
    this.input.keyboard?.once('keydown-ENTER', restart);
    this.input.keyboard?.once('keydown-ESC', goToMenu);
  }
}
