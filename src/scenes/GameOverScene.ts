import Phaser from 'phaser';
import {
  CLASS_MASTERY_MAX_LEVEL,
  HERO_CLASSES,
  type HeroClassId,
} from '../config/Classes';
import { DIFFICULTY_CONFIGS } from '../config/Difficulty';
import {
  PALETTE,
  drawOrnamentalRule,
  drawReliquaryFrame,
} from '../config/Palette';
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

    // Subtle crypt stone backdrop + obsidian veil + vignette
    this.add.tileSprite(0, 0, 960, 540, 'crypt_floor').setOrigin(0, 0).setDepth(0);
    this.add.rectangle(480, 270, 960, 540, PALETTE.uiObsidianDeep, 0.82).setDepth(1);
    this.add.image(480, 270, 'vignette').setDepth(2);

    // Main Chronicle / Reliquary Ledger Plaque
    const ledgerW = 612;
    const ledgerH = 478;
    this.add
      .rectangle(480, 270, ledgerW, ledgerH, PALETTE.uiPanelBg, 0.96)
      .setStrokeStyle(2, extracted ? PALETTE.uiGoldBrass : PALETTE.uiCrimson, 1)
      .setDepth(3);

    const ledgerGfx = this.add.graphics().setDepth(5);
    drawReliquaryFrame(ledgerGfx, 480, 270, ledgerW, ledgerH, {
      cornerSize: 15,
      brassColor: extracted ? PALETTE.uiGoldBright : PALETTE.uiGoldBrass,
      accentColor: PALETTE.uiGoldBright,
      innerRule: true,
    });

    const diff = DIFFICULTY_CONFIGS[metaProgression.save.selectedDifficulty];

    this.add
      .text(480, 56, extracted ? 'ХРОНИКА ЗАБЕГА' : 'ВЫ ПАЛИ В СКЛЕПЕ', {
        fontFamily: 'monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: extracted ? PALETTE.uiGoldHex : PALETTE.uiCrimsonHex,
        stroke: '#090610',
        strokeThickness: 5,
        shadow: {
          offsetX: 0,
          offsetY: 2,
          color: extracted ? '#523c14' : '#5e0f1e',
          blur: 8,
          fill: true,
        },
      })
      .setOrigin(0.5)
      .setDepth(6);

    this.add
      .text(480, 81, `СЛОЖНОСТЬ: ${diff.shortLabel} (${diff.rewardTag})`, {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: diff.colorHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(6);

    if (this.reward.isNewBestTime && this.summary.elapsedSec >= 5) {
      this.add
        .text(480, 97, '★ НОВЫЙ РЕКОРД ВЫЖИВАНИЯ! ★', {
          fontFamily: 'monospace',
          fontSize: '11px',
          fontStyle: 'bold',
          color: PALETTE.uiGoldHex,
        })
        .setOrigin(0.5)
        .setDepth(5);
    } else {
      drawOrnamentalRule(ledgerGfx, 480, 97, 220, PALETTE.uiGoldBrass, 0.78);
    }

    const totalSec = Math.floor(this.summary.elapsedSec);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    const heroDef = HERO_CLASSES[this.summary.classId];

    // Run summary ledger section with hero portrait
    this.add
      .rectangle(480, 146, 548, 76, PALETTE.uiPanelCard, 0.94)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(4);

    this.add
      .rectangle(244, 146, 54, 58, PALETTE.uiObsidianDeep, 0.96)
      .setStrokeStyle(1, heroDef.accentColor, 0.85)
      .setDepth(5);
    this.add.circle(244, 146, 20, heroDef.accentColor, 0.16).setDepth(5);
    this.add.image(244, 146, heroDef.idleTexture).setScale(1.08).setDepth(6);

    this.add
      .text(
        282,
        122,
        `Класс:  ${heroDef.name}\nВремя:  ${mins}:${secs}`,
        {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: PALETTE.uiParchmentHex,
          lineSpacing: 8,
        }
      )
      .setDepth(5);

    this.add
      .text(
        506,
        122,
        `Убийства: ${this.summary.kills} (Боссы: ${this.summary.bossKills})\nУровень забега: ${this.summary.level}`,
        {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: PALETTE.uiParchmentHex,
          lineSpacing: 8,
        }
      )
      .setDepth(5);

    // Rewards ledger section (Gold + Hunter Meta-XP + Class Mastery XP)
    this.add
      .rectangle(480, 290, 548, 192, PALETTE.uiPanelCard, 0.95)
      .setStrokeStyle(1, PALETTE.uiGoldMid)
      .setDepth(4);
    drawReliquaryFrame(ledgerGfx, 480, 290, 548, 192, {
      cornerSize: 8,
      innerRule: false,
      brassColor: PALETTE.uiGoldMid,
    });

    this.add
      .text(480, 210, 'ДОБЫЧА И ПРОГРЕСС', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
      })
      .setOrigin(0.5)
      .setDepth(5);

    this.add
      .text(
        228,
        226,
        `Золото: +${this.reward.totalGoldEarned}g  (собрано ${this.reward.goldCollected} + награда ${this.reward.goldBonus})   |   Казна: ${metaProgression.save.gold}g`,
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: PALETTE.uiGoldHex,
        }
      )
      .setDepth(5);

    // 1. Account Hunter Meta-XP bar
    const metaLvlUp = this.reward.newMetaLevel > this.reward.prevMetaLevel;
    this.add
      .text(
        228,
        252,
        metaLvlUp
          ? `Охотник: +${this.reward.metaXpEarned} XP  (УР. ${this.reward.prevMetaLevel} → ${this.reward.newMetaLevel}!)`
          : `Охотник: +${this.reward.metaXpEarned} XP  (УР. ${this.reward.newMetaLevel})`,
        {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: metaLvlUp ? 'bold' : 'normal',
          color: metaLvlUp ? PALETTE.uiCyanHex : PALETTE.uiParchmentHex,
        }
      )
      .setDepth(5);

    const barW = 504;
    this.add
      .rectangle(480, 276, barW, 11, PALETTE.uiTrough)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(5);
    const metaFill = this.add
      .rectangle(480 - barW / 2 + 1, 276, barW - 2, 9, PALETTE.xpCyan)
      .setOrigin(0, 0.5)
      .setScale(0, 1)
      .setDepth(6);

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
      .text(732, 253, `${this.reward.newMetaXp}/${this.reward.newMetaXpRequired} XP`, {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: PALETTE.uiParchmentMutedHex,
      })
      .setOrigin(1, 0)
      .setDepth(5);

    // 2. Class Mastery XP bar
    const clsLvlUp = this.reward.newClassLevel > this.reward.prevClassLevel;
    const isMasterMax = this.reward.newClassLevel >= CLASS_MASTERY_MAX_LEVEL;
    const clsText = isMasterMax
      ? `Мастерство (${heroDef.name}): МАКС (УР. ${CLASS_MASTERY_MAX_LEVEL})`
      : clsLvlUp
        ? `Мастерство (${heroDef.name}): +${this.reward.classXpEarned} XP  (УР. ${this.reward.prevClassLevel} → ${this.reward.newClassLevel}!)`
        : `Мастерство (${heroDef.name}): +${this.reward.classXpEarned} XP  (УР. ${this.reward.newClassLevel})`;

    this.add
      .text(228, 300, clsText, {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: clsLvlUp ? 'bold' : 'normal',
        color: clsLvlUp ? PALETTE.uiEmeraldHex : PALETTE.uiGoldMutedHex,
      })
      .setDepth(5);

    this.add
      .rectangle(480, 324, barW, 11, PALETTE.uiTrough)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(5);
    const clsFill = this.add
      .rectangle(480 - barW / 2 + 1, 324, barW - 2, 9, heroDef.accentColor)
      .setOrigin(0, 0.5)
      .setScale(0, 1)
      .setDepth(6);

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
        .text(732, 301, `${this.reward.newClassXp}/${this.reward.newClassXpRequired} XP`, {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: PALETTE.uiParchmentMutedHex,
        })
        .setOrigin(1, 0)
        .setDepth(5);
    }

    // Unlock callout banners
    if (this.reward.unlockedMessages.length > 0) {
      soundFX.play('levelup');
      this.add
        .text(480, 360, this.reward.unlockedMessages.slice(0, 2).join('\n'), {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: PALETTE.uiEmeraldHex,
          align: 'center',
          stroke: '#090610',
          strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(5);
    }

    drawOrnamentalRule(ledgerGfx, 480, 412, 236, PALETTE.uiGoldDark, 0.72);

    // Stylized Gothic CTA Buttons
    const retryBtn = this.add
      .rectangle(356, 456, 224, 42, PALETTE.uiCrimsonDark)
      .setStrokeStyle(2, PALETTE.uiGoldBright)
      .setDepth(5)
      .setInteractive({ useHandCursor: true });

    const retryLabel = this.add
      .text(356, 456, 'НОВЫЙ ЗАБЕГ [ENTER]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(6);

    const menuBtn = this.add
      .rectangle(604, 456, 224, 42, PALETTE.uiPanelCard)
      .setStrokeStyle(2, PALETTE.uiGoldBrass)
      .setDepth(5)
      .setInteractive({ useHandCursor: true });

    const menuLabel = this.add
      .text(604, 456, 'ХАБ И ГЕРОИ [ESC]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(6);

    retryBtn.on('pointerover', () => {
      retryBtn.setFillStyle(PALETTE.uiCrimsonHover);
      retryLabel.setColor(PALETTE.uiGoldHex);
    });
    retryBtn.on('pointerout', () => {
      retryBtn.setFillStyle(PALETTE.uiCrimsonDark);
      retryLabel.setColor(PALETTE.uiParchmentHex);
    });

    menuBtn.on('pointerover', () => {
      menuBtn.setFillStyle(PALETTE.uiPanelHover);
      menuLabel.setColor(PALETTE.uiParchmentHex);
    });
    menuBtn.on('pointerout', () => {
      menuBtn.setFillStyle(PALETTE.uiPanelCard);
      menuLabel.setColor(PALETTE.uiGoldHex);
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
