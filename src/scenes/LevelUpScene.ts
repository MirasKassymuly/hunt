import Phaser from 'phaser';
import type { UpgradeChoice, UpgradeId } from '../config/Upgrades';
import { soundFX } from '../assets/SoundFX';

export interface LevelUpSceneData {
  level: number;
  choices: UpgradeChoice[];
  onPick: (upgradeId: UpgradeId) => void;
  headerOverride?: string;
  subtitleOverride?: string;
  bonusLevelsOnPick?: number;
}

/**
 * Pause overlay displayed when player levels up (or claims a Boss Relic):
 * pick 1 of 3 upgrade cards via mouse click or hotkeys [1], [2], [3].
 */
export class LevelUpScene extends Phaser.Scene {
  private dataPayload!: LevelUpSceneData;
  private canSelect = false;
  private picked = false;

  constructor() {
    super({ key: 'LevelUpScene' });
  }

  public init(data: LevelUpSceneData): void {
    this.dataPayload = data;
    this.canSelect = false;
    this.picked = false;
  }

  public create(): void {
    this.input.setDefaultCursor('default');

    // Dim backdrop
    this.add.rectangle(480, 270, 960, 540, 0x05030b, 0.78).setDepth(0);

    const bonusLevels = Math.floor(this.dataPayload.bonusLevelsOnPick ?? 1);
    const hasBonusLevels = bonusLevels > 1;
    const headerText = this.dataPayload.headerOverride ?? `УРОВЕНЬ ${this.dataPayload.level}!`;
    const subtitleText =
      this.dataPayload.subtitleOverride ??
      'ВЫБЕРИ ОДНО УЛУЧШЕНИЕ (КЛИК ИЛИ КЛАВИШИ 1 / 2 / 3)';

    const headerY = hasBonusLevels ? 58 : 74;
    const subtitleY = hasBonusLevels ? 124 : 108;
    const cardY = hasBonusLevels ? 304 : 292;

    // Header
    this.add
      .text(480, headerY, headerText, {
        fontFamily: 'monospace',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#ffe066',
        stroke: '#08060d',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    if (hasBonusLevels) {
      const levelsWord = bonusLevels >= 2 && bonusLevels <= 4 ? 'УРОВНЯ' : 'УРОВНЕЙ';
      const badgeLabel = `+${bonusLevels} ${levelsWord} ЗА ВЫБОР!`;
      const badgeContainer = this.add.container(480, 94);
      const pill = this.add
        .rectangle(0, 0, 260, 24, 0x3b1224, 0.96)
        .setStrokeStyle(2, 0xffb703, 0.95);
      const pillText = this.add
        .text(0, 0, badgeLabel, {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffe066',
          stroke: '#08060d',
          strokeThickness: 3,
        })
        .setOrigin(0.5);
      badgeContainer.add([pill, pillText]);

      this.tweens.add({
        targets: badgeContainer,
        scale: 1.05,
        duration: 520,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    this.add
      .text(480, subtitleY, subtitleText, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#c9bddb',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    const cardWidth = 248;
    const cardHeight = 290;
    const gap = 26;
    const totalW = cardWidth * 3 + gap * 2;
    const startX = 480 - totalW / 2 + cardWidth / 2;

    this.dataPayload.choices.forEach((choice, idx) => {
      const cx = startX + idx * (cardWidth + gap);
      this.createUpgradeCard(cx, cardY, cardWidth, cardHeight, choice, idx);
    });

    // Small 220ms input guard so frantic clicking/dashing on level-up doesn't misclick a card
    this.time.delayedCall(220, () => {
      this.canSelect = true;
    });

    this.input.keyboard?.on('keydown-ONE', () => this.selectIndex(0));
    this.input.keyboard?.on('keydown-TWO', () => this.selectIndex(1));
    this.input.keyboard?.on('keydown-THREE', () => this.selectIndex(2));
  }

  private createUpgradeCard(
    x: number,
    y: number,
    w: number,
    h: number,
    choice: UpgradeChoice,
    index: number
  ): void {
    const container = this.add.container(x, y + 18).setAlpha(0);

    const borderColor = choice.def.accentColor;
    const bg = this.add
      .rectangle(0, 0, w, h, 0x141021, 0.96)
      .setStrokeStyle(2, borderColor, 0.9)
      .setInteractive({ useHandCursor: true });

    // Top badge (NEW SPELL / SPELL LVL / CLASS EXCLUSIVE / PASSIVE)
    let badgeText = '';
    let badgeColor = '#d4c9eb';
    if (choice.def.kind === 'fallback') {
      badgeText = 'БОНУС';
      badgeColor = '#ffd166';
    } else if (choice.def.kind === 'class') {
      badgeText = `★ КЛАССОВАЯ  УР.${choice.currentLevel} → ${choice.nextLevel}`;
      badgeColor = '#ffe066';
    } else if (choice.def.kind === 'spell') {
      badgeText = choice.isNew
        ? 'НОВОЕ ЗАКЛИНАНИЕ'
        : `ЗАКЛИНАНИЕ  УР.${choice.currentLevel} → ${choice.nextLevel}`;
      badgeColor = choice.isNew ? '#ffe066' : '#7cf0ff';
    } else {
      badgeText = `ПАССИВКА  УР.${choice.currentLevel} → ${choice.nextLevel}`;
      badgeColor = '#b2f2bb';
    }

    const badgeBg = this.add
      .rectangle(0, -h / 2 + 22, w - 24, 22, 0x201933, 1)
      .setStrokeStyle(1, borderColor, 0.45);

    const badge = this.add
      .text(0, -h / 2 + 22, badgeText, {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: badgeColor,
      })
      .setOrigin(0.5);

    // Icon frame
    const iconBox = this.add
      .rectangle(0, -54, 66, 66, 0x0d0a17, 1)
      .setStrokeStyle(2, borderColor, 0.65);

    const icon = this.add.image(0, -54, choice.def.iconKey).setScale(1.35);

    // Name
    const name = this.add
      .text(0, 6, choice.def.name, {
        fontFamily: 'monospace',
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#08060d',
        strokeThickness: 3,
        align: 'center',
        wordWrap: { width: w - 28 },
      })
      .setOrigin(0.5);

    // Description
    const desc = this.add
      .text(0, 62, choice.def.getDescription(choice.nextLevel), {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#d4c9eb',
        align: 'center',
        lineSpacing: 4,
        wordWrap: { width: w - 32 },
      })
      .setOrigin(0.5);

    // Hotkey footer hint
    const keyHint = this.add
      .text(0, h / 2 - 20, `[ ${index + 1} ]  ВЫБРАТЬ`, {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#9e92b5',
      })
      .setOrigin(0.5);

    container.add([bg, badgeBg, badge, iconBox, icon, name, desc, keyHint]);

    // Staggered entrance animation
    this.tweens.add({
      targets: container,
      y,
      alpha: 1,
      delay: index * 65,
      duration: 180,
      ease: 'Back.easeOut',
    });

    bg.on('pointerover', () => {
      bg.setFillStyle(0x221b38, 1);
      bg.setStrokeStyle(3, 0xffffff, 1);
      keyHint.setColor('#ffe066');
      this.tweens.add({
        targets: container,
        scale: 1.04,
        duration: 90,
        ease: 'Quad.easeOut',
      });
    });

    bg.on('pointerout', () => {
      bg.setFillStyle(0x141021, 0.96);
      bg.setStrokeStyle(2, borderColor, 0.9);
      keyHint.setColor('#9e92b5');
      this.tweens.add({
        targets: container,
        scale: 1,
        duration: 90,
        ease: 'Quad.easeOut',
      });
    });

    bg.on('pointerdown', () => this.selectIndex(index));
  }

  private selectIndex(index: number): void {
    if (!this.canSelect || this.picked) return;
    const choice = this.dataPayload.choices[index];
    if (!choice) return;

    this.picked = true;
    soundFX.play('cardPick');

    const cb = this.dataPayload.onPick;
    this.scene.stop('LevelUpScene');
    cb(choice.def.id);
  }
}
