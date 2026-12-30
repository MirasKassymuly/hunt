import Phaser from 'phaser';
import {
  PALETTE,
  drawOrnamentalRule,
  drawReliquaryFrame,
} from '../config/Palette';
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
 * pick 1 of 3 ornate dark-gothic Tarot / Relic cards via mouse click or hotkeys [1], [2], [3].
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

    // Deep cathedral obsidian backdrop + vignette
    this.add.rectangle(480, 270, 960, 540, 0x05030a, 0.82).setDepth(0);
    this.add.image(480, 270, 'vignette').setDepth(1).setAlpha(0.75);

    const headerGfx = this.add.graphics().setDepth(2);

    const bonusLevels = Math.floor(this.dataPayload.bonusLevelsOnPick ?? 1);
    const hasBonusLevels = bonusLevels > 1;
    const headerText = this.dataPayload.headerOverride ?? `УРОВЕНЬ ${this.dataPayload.level}!`;
    const subtitleText =
      this.dataPayload.subtitleOverride ??
      'ВЫБЕРИ ОДНУ РЕЛИКВИЮ (КЛИК ИЛИ КЛАВИШИ 1 / 2 / 3)';

    const headerY = hasBonusLevels ? 54 : 68;
    const subtitleY = hasBonusLevels ? 124 : 112;
    const cardY = hasBonusLevels ? 306 : 294;

    // Header in antique gold with gothic crimson glow
    this.add
      .text(480, headerY, headerText, {
        fontFamily: 'monospace',
        fontSize: '30px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 6,
        shadow: {
          offsetX: 0,
          offsetY: 2,
          color: '#6e1628',
          blur: 8,
          fill: true,
        },
      })
      .setOrigin(0.5)
      .setDepth(3);

    if (hasBonusLevels) {
      const levelsWord = bonusLevels >= 2 && bonusLevels <= 4 ? 'УРОВНЯ' : 'УРОВНЕЙ';
      const badgeLabel = `+${bonusLevels} ${levelsWord} ЗА ВЫБОР!`;
      const badgeContainer = this.add.container(480, 92).setDepth(4);
      const pill = this.add
        .rectangle(0, 0, 268, 24, PALETTE.uiCrimsonDark, 0.96)
        .setStrokeStyle(2, PALETTE.uiGoldBright, 0.96);
      const pillText = this.add
        .text(0, 0, badgeLabel, {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: PALETTE.uiGoldHex,
          stroke: '#090610',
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
    } else {
      drawOrnamentalRule(headerGfx, 480, 94, 210, PALETTE.uiGoldBrass, 0.82);
    }

    this.add
      .text(480, subtitleY, subtitleText, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: PALETTE.uiParchmentMutedHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(3);

    const cardWidth = 248;
    const cardHeight = 296;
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
    const container = this.add.container(x, y + 18).setAlpha(0).setDepth(5);

    const borderColor = choice.def.accentColor;
    const bg = this.add
      .rectangle(0, 0, w, h, PALETTE.uiPanelBg, 0.97)
      .setStrokeStyle(2, borderColor, 0.92)
      .setInteractive({ useHandCursor: true });

    // Ornate Tarot / Relic card brass filigree (single static Graphics per card)
    const cardGfx = this.add.graphics();
    drawReliquaryFrame(cardGfx, 0, 0, w, h, {
      cornerSize: 13,
      brassColor: PALETTE.uiGoldBrass,
      accentColor: PALETTE.uiGoldBright,
      innerRule: true,
    });
    // Subtle ornamental divider between title & description
    drawOrnamentalRule(cardGfx, 0, 30, w / 2 - 26, PALETTE.uiGoldDark, 0.78);

    const bonus = Math.max(1, this.dataPayload.bonusLevelsOnPick ?? 1);
    const targetLevel = Math.min(choice.def.maxLevel, choice.currentLevel + bonus);

    // Top ribbon badge (NEW SPELL / SPELL LVL / CLASS EXCLUSIVE / PASSIVE)
    let badgeText = '';
    let badgeColor: string = PALETTE.uiParchmentHex;
    if (choice.def.kind === 'fallback') {
      badgeText = 'БОНУС';
      badgeColor = PALETTE.uiGoldHex;
    } else if (choice.def.kind === 'class') {
      badgeText = `★ КЛАССОВАЯ  УР.${choice.currentLevel} → ${targetLevel}`;
      badgeColor = PALETTE.uiGoldHex;
    } else if (choice.def.kind === 'spell') {
      badgeText = choice.isNew
        ? 'НОВОЕ ЗАКЛИНАНИЕ'
        : `ЗАКЛИНАНИЕ  УР.${choice.currentLevel} → ${targetLevel}`;
      badgeColor = choice.isNew ? PALETTE.uiGoldHex : PALETTE.uiCyanHex;
    } else {
      badgeText = `ПАССИВКА  УР.${choice.currentLevel} → ${targetLevel}`;
      badgeColor = PALETTE.uiEmeraldHex;
    }

    const badgeBg = this.add
      .rectangle(0, -h / 2 + 24, w - 26, 22, PALETTE.uiPanelCard, 1)
      .setStrokeStyle(1, PALETTE.uiGoldDark, 0.85);

    const badge = this.add
      .text(0, -h / 2 + 24, badgeText, {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: badgeColor,
      })
      .setOrigin(0.5);

    // Reliquary Icon Crest Medallion
    const iconBox = this.add
      .rectangle(0, -58, 72, 72, PALETTE.uiObsidianDeep, 1)
      .setStrokeStyle(2, borderColor, 0.85);
    drawReliquaryFrame(cardGfx, 0, -58, 72, 72, {
      cornerSize: 6,
      brassColor: PALETTE.uiGoldMid,
      accentColor: PALETTE.uiGoldBright,
      innerRule: false,
    });
    const iconGlow = this.add.circle(0, -58, 26, borderColor, 0.16);
    const icon = this.add.image(0, -58, choice.def.iconKey).setScale(1.38);

    // Card Title in warm parchment-ivory
    const name = this.add
      .text(0, 6, choice.def.name, {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 3,
        align: 'center',
        wordWrap: { width: w - 28 },
      })
      .setOrigin(0.5);

    // Description
    const desc = this.add
      .text(0, 72, choice.def.getDescription(targetLevel), {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: PALETTE.uiParchmentMutedHex,
        align: 'center',
        lineSpacing: 4,
        wordWrap: { width: w - 34 },
      })
      .setOrigin(0.5);

    // Footer hotkey plaque
    const keyBg = this.add
      .rectangle(0, h / 2 - 22, w - 44, 22, PALETTE.uiPanelCard, 0.95)
      .setStrokeStyle(1, PALETTE.uiGoldDark, 0.78);

    const keyHint = this.add
      .text(0, h / 2 - 22, `[ ${index + 1} ]  ВЫБРАТЬ`, {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldMutedHex,
      })
      .setOrigin(0.5);

    container.add([
      bg,
      badgeBg,
      iconBox,
      cardGfx,
      badge,
      iconGlow,
      icon,
      name,
      desc,
      keyBg,
      keyHint,
    ]);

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
      bg.setFillStyle(PALETTE.uiPanelHover, 1);
      bg.setStrokeStyle(3, PALETTE.uiGoldBright, 1);
      keyBg.setFillStyle(PALETTE.uiCrimsonDark, 1).setStrokeStyle(1, PALETTE.uiGoldBright, 1);
      keyHint.setColor(PALETTE.uiGoldHex);
      iconGlow.setAlpha(0.32);
      this.tweens.add({
        targets: container,
        scale: 1.04,
        duration: 90,
        ease: 'Quad.easeOut',
      });
    });

    bg.on('pointerout', () => {
      bg.setFillStyle(PALETTE.uiPanelBg, 0.97);
      bg.setStrokeStyle(2, borderColor, 0.92);
      keyBg.setFillStyle(PALETTE.uiPanelCard, 0.95).setStrokeStyle(1, PALETTE.uiGoldDark, 0.78);
      keyHint.setColor(PALETTE.uiGoldMutedHex);
      iconGlow.setAlpha(0.16);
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
