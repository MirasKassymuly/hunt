import Phaser from 'phaser';
import {
  CLASS_MASTERY_MAX_LEVEL,
  HERO_CLASSES,
  HERO_CLASS_IDS,
  getClassMasteryXpRequired,
  getHeroStyle,
  type HeroClassId,
} from '../config/Classes';
import {
  DIFFICULTY_CONFIGS,
  DIFFICULTY_IDS,
  type DifficultyId,
} from '../config/Difficulty';
import {
  META_UPGRADES,
  META_UPGRADE_IDS,
  type MetaUpgradeId,
} from '../config/MetaConfig';
import {
  PALETTE,
  drawOrnamentalRule,
  drawReliquaryFrame,
} from '../config/Palette';
import { metaProgression } from '../state/MetaProgression';
import { soundFX } from '../assets/SoundFX';

type HubTab = 'heroes' | 'altar';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = String(Math.floor(s / 60)).padStart(2, '0');
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

/**
 * Class System 2.0 Hub:
 * - Tab 1 [ГЕРОИ]: 6-class roster grid + inspector (Mastery Lv.1-5, Passive, Ultimate, 2 Weapon Styles, Unlock/Buy)
 * - Tab 2 [АЛТАРЬ]: 8 permanent gold upgrades
 */
export class MenuScene extends Phaser.Scene {
  private activeTab: HubTab = 'heroes';
  private focusedClassId: HeroClassId = 'mage';

  private goldText!: Phaser.GameObjects.Text;
  private metaLvlText!: Phaser.GameObjects.Text;
  private metaXpText!: Phaser.GameObjects.Text;
  private metaXpFill!: Phaser.GameObjects.Rectangle;
  private muteText!: Phaser.GameObjects.Text;

  private heroesTabBtn!: Phaser.GameObjects.Rectangle;
  private heroesTabLbl!: Phaser.GameObjects.Text;
  private altarTabBtn!: Phaser.GameObjects.Rectangle;
  private altarTabLbl!: Phaser.GameObjects.Text;

  private heroesContainer!: Phaser.GameObjects.Container;
  private altarContainer!: Phaser.GameObjects.Container;
  private resetConfirm = false;

  // Heroes tab dynamic refs
  private rosterTiles = new Map<
    HeroClassId,
    {
      bg: Phaser.GameObjects.Rectangle;
      badge: Phaser.GameObjects.Text;
      masteryLbl: Phaser.GameObjects.Text;
    }
  >();

  private inspPreviewFrame!: Phaser.GameObjects.Rectangle;
  private inspAuraGlow!: Phaser.GameObjects.Arc;
  private inspPreview!: Phaser.GameObjects.Sprite;
  private inspName!: Phaser.GameObjects.Text;
  private inspRole!: Phaser.GameObjects.Text;
  private startBtnLabel!: Phaser.GameObjects.Text;
  private inspMasteryLbl!: Phaser.GameObjects.Text;
  private inspMasteryFill!: Phaser.GameObjects.Rectangle;
  private inspPerks!: Phaser.GameObjects.Text;
  private inspPassive!: Phaser.GameObjects.Text;
  private inspUltimate!: Phaser.GameObjects.Text;
  private inspStats!: Phaser.GameObjects.Text;
  private styleButtons: Array<{
    bg: Phaser.GameObjects.Rectangle;
    title: Phaser.GameObjects.Text;
    desc: Phaser.GameObjects.Text;
    state: Phaser.GameObjects.Text;
  }> = [];
  private inspActionBtn!: Phaser.GameObjects.Rectangle;
  private inspActionText!: Phaser.GameObjects.Text;

  // Altar tab dynamic refs
  private upgradeRows = new Map<
    MetaUpgradeId,
    {
      pips: Phaser.GameObjects.Rectangle[];
      btnBg: Phaser.GameObjects.Rectangle;
      btnText: Phaser.GameObjects.Text;
    }
  >();

  // Footer difficulty selector refs
  private difficultyButtons = new Map<
    DifficultyId,
    {
      bg: Phaser.GameObjects.Rectangle;
      label: Phaser.GameObjects.Text;
    }
  >();

  constructor() {
    super({ key: 'MenuScene' });
  }

  public create(): void {
    this.input.setDefaultCursor('default');
    this.resetConfirm = false;
    this.activeTab = 'heroes';
    this.focusedClassId = metaProgression.save.selectedClass;
    this.rosterTiles.clear();
    this.upgradeRows.clear();
    this.difficultyButtons.clear();
    this.styleButtons = [];

    // Crypt tiled background + candlelit vignette
    this.add.tileSprite(0, 0, 960, 540, 'crypt_floor').setOrigin(0, 0).setDepth(0);
    this.add.rectangle(480, 270, 960, 540, PALETTE.uiObsidianDeep, 0.56).setDepth(1);
    this.add.image(480, 270, 'vignette').setDepth(2);

    for (const tx of [92, 868]) {
      const glow = this.add
        .image(tx, 38, 'torch_glow')
        .setDepth(2)
        .setBlendMode(Phaser.BlendModes.ADD);
      const torch = this.add.sprite(tx, 34, 'torch_0').setDepth(4).setScale(1.1);
      torch.play('torch_burn');
      this.tweens.add({
        targets: glow,
        alpha: { from: 0.68, to: 1 },
        scale: { from: 0.92, to: 1.08 },
        duration: 420,
        yoyo: true,
        repeat: -1,
      });
    }

    const staticOrnaments = this.add.graphics().setDepth(12);
    this.buildHeader(staticOrnaments);
    this.buildTabBar();
    this.buildHeroesTab();
    this.buildAltarTab();
    this.buildFooter(staticOrnaments);

    this.refreshUI();

    this.input.keyboard?.on('keydown-M', () => {
      soundFX.toggleMute();
      this.refreshUI();
    });
    this.input.keyboard?.on('keydown-ENTER', () => this.startRun());
    this.input.keyboard?.on('keydown-SPACE', () => this.startRun());
  }

  private buildHeader(ornaments: Phaser.GameObjects.Graphics): void {
    this.add
      .text(480, 19, 'H U N T', {
        fontFamily: 'monospace',
        fontSize: '28px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 6,
        shadow: {
          offsetX: 0,
          offsetY: 2,
          color: '#8f2238',
          blur: 8,
          fill: true,
        },
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.add
      .text(480, 41, 'ХРОНИКИ ПРОКЛЯТОГО СКЛЕПА', {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldMutedHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(10);

    // Subtle gothic brass wings flanking the subtitle
    ornaments.lineStyle(1, PALETTE.uiGoldBrass, 0.65);
    ornaments.lineBetween(214, 41, 366, 41);
    ornaments.lineBetween(594, 41, 746, 41);
    ornaments.fillStyle(PALETTE.uiGoldBright, 0.85);
    ornaments.fillRect(370, 39, 4, 4);
    ornaments.fillRect(586, 39, 4, 4);

    // Account Status Plaque (Obsidian Reliquary)
    this.add
      .rectangle(480, 71, 908, 36, PALETTE.uiPanelBg, 0.92)
      .setStrokeStyle(1, PALETTE.uiGoldMid)
      .setDepth(9);
    drawReliquaryFrame(ornaments, 480, 71, 908, 36, {
      cornerSize: 8,
      innerRule: false,
    });

    this.metaLvlText = this.add
      .text(40, 61, 'ОХОТНИК УР. 1', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
      })
      .setDepth(10);

    this.add
      .rectangle(136, 80, 190, 7, PALETTE.uiTrough)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(10);
    this.metaXpFill = this.add
      .rectangle(42, 80, 188, 5, PALETTE.xpCyan)
      .setOrigin(0, 0.5)
      .setDepth(11);

    this.metaXpText = this.add
      .text(238, 75, '0 / 75 XP', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: PALETTE.uiParchmentMutedHex,
      })
      .setDepth(10);

    const stats = metaProgression.save.stats;
    this.add
      .text(
        486,
        71,
        `РЕКОРД: ${formatTime(stats.bestTimeSec)}  •  УБИЙСТВ: ${stats.totalKills}  •  БОССОВ: ${stats.bossKills}`,
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: PALETTE.uiParchmentMutedHex,
        }
      )
      .setOrigin(0.5)
      .setDepth(10);

    this.goldText = this.add
      .text(804, 71, 'ЗОЛОТО: 0', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setOrigin(1, 0.5)
      .setDepth(10);

    const muteBtn = this.add
      .rectangle(872, 71, 102, 24, PALETTE.uiPanelCard, 0.96)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.muteText = this.add
      .text(872, 71, '[M] ЗВУК: ВКЛ', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: PALETTE.uiParchmentHex,
      })
      .setOrigin(0.5)
      .setDepth(11);

    muteBtn.on('pointerdown', () => {
      soundFX.toggleMute();
      this.refreshUI();
    });
  }

  private buildTabBar(): void {
    this.heroesTabBtn = this.add
      .rectangle(365, 107, 214, 26, PALETTE.uiPanelSelected)
      .setStrokeStyle(1, PALETTE.uiGoldBright)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.heroesTabLbl = this.add
      .text(365, 107, 'ГЕРОИ И КЛАССЫ (6)', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
      })
      .setOrigin(0.5)
      .setDepth(11);

    this.altarTabBtn = this.add
      .rectangle(595, 107, 214, 26, PALETTE.uiPanelBg)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.altarTabLbl = this.add
      .text(595, 107, 'АЛТАРЬ УЛУЧШЕНИЙ', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentMutedHex,
      })
      .setOrigin(0.5)
      .setDepth(11);

    this.heroesTabBtn.on('pointerdown', () => {
      this.activeTab = 'heroes';
      soundFX.play('toggle', { pitchSemitones: 2 });
      this.refreshUI();
    });

    this.altarTabBtn.on('pointerdown', () => {
      this.activeTab = 'altar';
      soundFX.play('toggle', { pitchSemitones: -1 });
      this.refreshUI();
    });
  }

  private buildHeroesTab(): void {
    this.heroesContainer = this.add.container(0, 0).setDepth(10);
    const heroesGfx = this.add.graphics();

    // Left panel: 2x3 Class Roster Grid (Obsidian Reliquary)
    const leftBg = this.add
      .rectangle(206, 294, 360, 332, PALETTE.uiPanelBg, 0.91)
      .setStrokeStyle(1, PALETTE.uiGoldMid);
    drawReliquaryFrame(heroesGfx, 206, 294, 360, 332, { cornerSize: 11 });
    this.heroesContainer.add(leftBg);

    const tileW = 162;
    const tileH = 96;
    const startX = 118;
    const startY = 186;
    const gapX = 174;
    const gapY = 108;

    HERO_CLASS_IDS.forEach((id, idx) => {
      const def = HERO_CLASSES[id];
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tx = startX + col * gapX;
      const ty = startY + row * gapY;

      const bg = this.add
        .rectangle(tx, ty, tileW, tileH, PALETTE.uiPanelCard, 0.95)
        .setStrokeStyle(1, PALETTE.uiDivider)
        .setInteractive({ useHandCursor: true });

      // Subtle dark portrait alcove + faint class aura behind the 44x48 hero
      const alcove = this.add
        .rectangle(tx - 50, ty - 6, 52, 56, PALETTE.uiObsidianDeep, 0.85)
        .setStrokeStyle(1, PALETTE.uiGoldDark, 0.55);

      const tileAura = this.add.circle(tx - 50, ty - 6, 20, def.accentColor, 0.14);

      const iconSpr = this.add
        .sprite(tx - 50, ty - 6, def.idleTexture)
        .setScale(1.12)
        .setTint(def.implemented ? 0xffffff : 0x504666);

      const nameTxt = this.add.text(tx - 20, ty - 34, def.name, {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: def.implemented ? PALETTE.uiParchmentHex : PALETTE.uiParchmentDimHex,
        wordWrap: { width: 96 },
      });

      const masteryLbl = this.add.text(tx - 20, ty + 4, 'Маст. Ур.1', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: PALETTE.uiGoldMutedHex,
      });

      const badge = this.add
        .text(tx, ty + 35, '', {
          fontFamily: 'monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: PALETTE.uiGoldHex,
        })
        .setOrigin(0.5);

      bg.on('pointerdown', () => {
        this.focusedClassId = id;
        soundFX.play('toggle');
        if (metaProgression.isClassUnlocked(id)) {
          metaProgression.selectClass(id);
        }
        this.refreshUI();
      });

      this.heroesContainer.add([bg, alcove, tileAura, iconSpr, nameTxt, masteryLbl, badge]);
      this.rosterTiles.set(id, { bg, badge, masteryLbl });
    });

    // Right panel: Hero Inspector Pedestal (Mastery + Passive + Ultimate + 2 Styles + Action)
    const rightX = 668;
    const rightBg = this.add
      .rectangle(rightX, 294, 532, 332, PALETTE.uiPanelBg, 0.91)
      .setStrokeStyle(1, PALETTE.uiGoldMid);
    drawReliquaryFrame(heroesGfx, rightX, 294, 532, 332, { cornerSize: 11 });
    this.heroesContainer.add(rightBg);

    // Gothic Hero Pedestal Portrait Frame (sized cleanly for 44x48 sprite @ 1.85x)
    this.inspPreviewFrame = this.add
      .rectangle(458, 186, 92, 96, PALETTE.uiObsidianDeep, 0.98)
      .setStrokeStyle(2, PALETTE.uiGoldBrass);
    drawReliquaryFrame(heroesGfx, 458, 186, 92, 96, {
      cornerSize: 7,
      innerRule: false,
    });
    this.inspAuraGlow = this.add.circle(458, 186, 36, 0x6ce8ff, 0.18);
    const inspShadow = this.add.image(458, 221, 'shadow_medium').setScale(1.35).setAlpha(0.75);
    this.inspPreview = this.add.sprite(458, 185, 'mage_0').setScale(1.85);

    this.inspName = this.add.text(516, 139, '', {
      fontFamily: 'monospace',
      fontSize: '17px',
      fontStyle: 'bold',
      color: PALETTE.uiParchmentHex,
      stroke: '#090610',
      strokeThickness: 3,
    });

    this.inspRole = this.add.text(516, 161, '', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: PALETTE.uiGoldMutedHex,
    });

    this.inspMasteryLbl = this.add.text(516, 180, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: PALETTE.uiCyanHex,
    });

    const mBarBg = this.add
      .rectangle(716, 199, 400, 7, PALETTE.uiTrough)
      .setStrokeStyle(1, PALETTE.uiGoldDark);
    this.inspMasteryFill = this.add
      .rectangle(517, 199, 398, 5, PALETTE.xpCyan)
      .setOrigin(0, 0.5);

    this.inspPerks = this.add.text(
      516,
      209,
      'Ур.2: 2-й стиль • Ур.3: Пассивка+ • Ур.4: -15% Ульта • Ур.5: +15% Статы',
      {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE.uiParchmentDimHex,
        wordWrap: { width: 404 },
      }
    );

    // Ornamental brass divider separating Pedestal Header from Class Kit
    drawOrnamentalRule(heroesGfx, 668, 240, 236, PALETTE.uiGoldMid, 0.72);

    this.inspPassive = this.add.text(418, 247, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: PALETTE.uiParchmentHex,
      wordWrap: { width: 500 },
    });

    this.inspUltimate = this.add.text(418, 277, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: PALETTE.uiGoldHex,
      wordWrap: { width: 500 },
    });

    this.inspStats = this.add.text(418, 307, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: PALETTE.uiCyanHex,
    });

    const stylesHeader = this.add.text(418, 325, 'СТИЛЬ СТАРТОВОГО ОРУЖИЯ:', {
      fontFamily: 'monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: PALETTE.uiGoldMutedHex,
    });

    this.heroesContainer.add([
      this.inspPreviewFrame,
      this.inspAuraGlow,
      inspShadow,
      this.inspPreview,
      this.inspName,
      this.inspRole,
      this.inspMasteryLbl,
      mBarBg,
      this.inspMasteryFill,
      this.inspPerks,
      this.inspPassive,
      this.inspUltimate,
      this.inspStats,
      stylesHeader,
    ]);

    // 2 clickable Weapon Style cards
    for (let i = 0; i < 2; i++) {
      const sx = 542 + i * 252;
      const sy = 374;
      const bg = this.add
        .rectangle(sx, sy, 240, 68, PALETTE.uiPanelCard, 0.96)
        .setStrokeStyle(1, PALETTE.uiDivider)
        .setInteractive({ useHandCursor: true });

      const title = this.add.text(sx - 110, sy - 27, '', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
      });

      const desc = this.add.text(sx - 110, sy - 13, '', {
        fontFamily: 'monospace',
        fontSize: '8.5px',
        color: PALETTE.uiParchmentMutedHex,
        wordWrap: { width: 220 },
      });

      const state = this.add
        .text(sx + 110, sy + 22, '', {
          fontFamily: 'monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: PALETTE.uiEmeraldHex,
        })
        .setOrigin(1, 0.5);

      bg.on('pointerdown', () => {
        if (!metaProgression.isClassUnlocked(this.focusedClassId)) return;
        const def = HERO_CLASSES[this.focusedClassId];
        const style = def.styles[i];
        if (metaProgression.selectStyle(this.focusedClassId, style.id)) {
          soundFX.play('cardPick');
          this.refreshUI();
        } else {
          soundFX.play('impact', { pitchSemitones: -4, volume: 0.7 });
        }
      });

      this.heroesContainer.add([bg, title, desc, state]);
      this.styleButtons.push({ bg, title, desc, state });
    }

    // Inspector Action button (Buy / Select / Selected)
    this.inspActionBtn = this.add
      .rectangle(668, 434, 250, 32, PALETTE.uiPanelSelected)
      .setStrokeStyle(1, PALETTE.uiGoldBrass)
      .setInteractive({ useHandCursor: true });

    this.inspActionText = this.add
      .text(668, 434, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
      })
      .setOrigin(0.5);

    this.inspActionBtn.on('pointerdown', () => {
      const id = this.focusedClassId;
      if (!HERO_CLASSES[id].implemented) return;
      if (metaProgression.isClassUnlocked(id)) {
        metaProgression.selectClass(id);
        soundFX.play('cardPick');
        this.refreshUI();
      } else if (metaProgression.buyClass(id)) {
        soundFX.play('levelup');
        this.refreshUI();
      } else {
        soundFX.play('impact', { pitchSemitones: -5, volume: 0.7 });
      }
    });

    this.heroesContainer.add([this.inspActionBtn, this.inspActionText, heroesGfx]);
  }

  private buildAltarTab(): void {
    this.altarContainer = this.add.container(0, 0).setDepth(10).setVisible(false);
    const altarGfx = this.add.graphics();

    const panelBg = this.add
      .rectangle(480, 294, 720, 332, PALETTE.uiPanelBg, 0.92)
      .setStrokeStyle(1, PALETTE.uiGoldMid);
    drawReliquaryFrame(altarGfx, 480, 294, 720, 332, { cornerSize: 12 });
    this.altarContainer.add(panelBg);

    META_UPGRADE_IDS.forEach((id, idx) => {
      const def = META_UPGRADES[id];
      const ry = 151 + idx * 40;

      const rowBg = this.add
        .rectangle(480, ry, 686, 36, PALETTE.uiPanelCard, 0.95)
        .setStrokeStyle(1, PALETTE.uiGoldDark, 0.72);

      const iconFrame = this.add
        .rectangle(162, ry, 26, 26, PALETTE.uiObsidianDeep, 0.95)
        .setStrokeStyle(1, PALETTE.uiGoldDark);
      const icon = this.add.image(162, ry, def.iconKey).setScale(0.68);

      const name = this.add.text(190, ry - 12, def.name, {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
      });

      const desc = this.add.text(190, ry + 2, def.description, {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: PALETTE.uiParchmentMutedHex,
      });

      const pips: Phaser.GameObjects.Rectangle[] = [];
      for (let p = 0; p < def.maxRank; p++) {
        const pip = this.add
          .rectangle(578 + p * 18, ry, 11, 11, PALETTE.uiTrough)
          .setStrokeStyle(1, PALETTE.uiGoldMid);
        pips.push(pip);
      }

      const btnBg = this.add
        .rectangle(748, ry, 118, 26, PALETTE.uiPanelSelected)
        .setStrokeStyle(1, PALETTE.uiGoldMid)
        .setInteractive({ useHandCursor: true });

      const btnText = this.add
        .text(748, ry, '', {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: PALETTE.uiGoldHex,
        })
        .setOrigin(0.5);

      btnBg.on('pointerdown', () => {
        if (metaProgression.buyUpgrade(id)) {
          soundFX.play('cardPick', { pitchSemitones: 2 });
          this.refreshUI();
        } else {
          soundFX.play('impact', { pitchSemitones: -4, volume: 0.6 });
        }
      });

      this.altarContainer.add([rowBg, iconFrame, icon, name, desc, ...pips, btnBg, btnText]);
      this.upgradeRows.set(id, { pips, btnBg, btnText });
    });

    this.altarContainer.add(altarGfx);
  }

  private buildFooter(ornaments: Phaser.GameObjects.Graphics): void {
    // Left block: 3-tier Obsidian Reliquary Difficulty Selector
    this.add
      .text(32, 478, 'СЛОЖНОСТЬ:', {
        fontFamily: 'monospace',
        fontSize: '9px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldMutedHex,
      })
      .setOrigin(0, 0.5)
      .setDepth(10);

    const diffXs = [84, 194, 304];
    DIFFICULTY_IDS.forEach((id, idx) => {
      const cfg = DIFFICULTY_CONFIGS[id];
      const bx = diffXs[idx];
      const by = 502;
      const bg = this.add
        .rectangle(bx, by, 104, 26, PALETTE.uiPanelBg, 0.9)
        .setStrokeStyle(1, PALETTE.uiDivider)
        .setDepth(10)
        .setInteractive({ useHandCursor: true });

      const bonusPct = Math.round((cfg.rewardMult - 1) * 100);
      const pillText = bonusPct > 0 ? `${cfg.shortLabel} +${bonusPct}%` : cfg.shortLabel;
      const label = this.add
        .text(bx, by, pillText, {
          fontFamily: 'monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: PALETTE.uiParchmentMutedHex,
        })
        .setOrigin(0.5)
        .setDepth(11);

      bg.on('pointerdown', () => {
        metaProgression.selectDifficulty(id);
        const pitch = idx === 0 ? -2 : idx === 1 ? 0 : 3;
        soundFX.play('toggle', { pitchSemitones: pitch });
        this.refreshUI();
      });

      this.difficultyButtons.set(id, { bg, label });
    });

    // Center-right Start CTA
    const startBtn = this.add
      .rectangle(576, 498, 388, 38, PALETTE.uiCrimsonDark)
      .setStrokeStyle(2, PALETTE.uiGoldBright)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    drawReliquaryFrame(ornaments, 576, 498, 388, 38, {
      cornerSize: 9,
      brassColor: PALETTE.uiGoldBright,
      accentColor: PALETTE.uiGoldBright,
      innerRule: false,
    });

    this.startBtnLabel = this.add
      .text(576, 498, 'В БОЙ — НАЧАТЬ ОХОТУ  [ENTER]', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(11);

    startBtn.on('pointerover', () => {
      startBtn.setFillStyle(PALETTE.uiCrimsonHover);
      this.startBtnLabel.setColor(PALETTE.uiGoldHex);
    });
    startBtn.on('pointerout', () => {
      startBtn.setFillStyle(PALETTE.uiCrimsonDark);
      this.startBtnLabel.setColor(PALETTE.uiParchmentHex);
    });
    startBtn.on('pointerdown', () => this.startRun());

    const resetText = this.add
      .text(934, 502, '[Сброс прогресса]', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: PALETTE.uiParchmentDimHex,
      })
      .setOrigin(1, 0.5)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    resetText.on('pointerdown', () => {
      if (!this.resetConfirm) {
        this.resetConfirm = true;
        resetText.setText('[Точно? Клик ещё раз]').setColor('#ff5c7a');
        this.time.delayedCall(3000, () => {
          this.resetConfirm = false;
          if (resetText.active) {
            resetText.setText('[Сброс прогресса]').setColor(PALETTE.uiParchmentDimHex);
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

    // Tab visibility & styles
    const isHeroes = this.activeTab === 'heroes';
    this.heroesContainer.setVisible(isHeroes);
    this.altarContainer.setVisible(!isHeroes);

    this.heroesTabBtn
      .setFillStyle(isHeroes ? PALETTE.uiPanelSelected : PALETTE.uiPanelBg)
      .setStrokeStyle(1, isHeroes ? PALETTE.uiGoldBright : PALETTE.uiGoldDark);
    this.heroesTabLbl.setColor(isHeroes ? PALETTE.uiGoldHex : PALETTE.uiParchmentMutedHex);

    this.altarTabBtn
      .setFillStyle(!isHeroes ? PALETTE.uiPanelSelected : PALETTE.uiPanelBg)
      .setStrokeStyle(1, !isHeroes ? PALETTE.uiGoldBright : PALETTE.uiGoldDark);
    this.altarTabLbl.setColor(!isHeroes ? PALETTE.uiGoldHex : PALETTE.uiParchmentMutedHex);

    // Update Roster Grid
    for (const id of HERO_CLASS_IDS) {
      const tile = this.rosterTiles.get(id);
      if (!tile) continue;
      const def = HERO_CLASSES[id];
      const unlocked = metaProgression.isClassUnlocked(id);
      const selected = save.selectedClass === id;
      const focused = this.focusedClassId === id;
      const mastery = metaProgression.getClassMastery(id);

      tile.masteryLbl.setText(def.implemented ? `Маст. Ур.${mastery.level}` : 'В разработке');
      tile.masteryLbl.setColor(def.implemented ? PALETTE.uiGoldMutedHex : PALETTE.uiParchmentDimHex);

      if (!def.implemented) {
        tile.bg.setFillStyle(focused ? PALETTE.uiPanelHover : PALETTE.uiPanelBg, 0.85);
        tile.bg.setStrokeStyle(focused ? 2 : 1, focused ? PALETTE.uiGoldMid : PALETTE.uiDivider);
        tile.badge.setText('СКОРО').setColor(PALETTE.uiParchmentDimHex);
      } else if (selected) {
        tile.bg.setFillStyle(PALETTE.uiPanelSelected, 0.98);
        tile.bg.setStrokeStyle(2, def.accentColor);
        tile.badge.setText('✓ В БОЮ').setColor(PALETTE.uiEmeraldHex);
      } else if (unlocked) {
        tile.bg.setFillStyle(focused ? PALETTE.uiPanelHover : PALETTE.uiPanelCard, 0.95);
        tile.bg.setStrokeStyle(focused ? 2 : 1, focused ? PALETTE.uiGoldBright : PALETTE.uiGoldDark);
        tile.badge.setText('ОТКРЫТ').setColor(PALETTE.uiCyanHex);
      } else {
        const cost = metaProgression.getClassGoldCost(id);
        tile.bg.setFillStyle(focused ? PALETTE.uiPanelHover : PALETTE.uiPanelBg, 0.92);
        tile.bg.setStrokeStyle(focused ? 2 : 1, focused ? PALETTE.uiGoldBright : PALETTE.uiDivider);
        tile.badge.setText(cost ? `ЗАКРЫТ (${cost}g)` : 'ЗАКРЫТ').setColor(PALETTE.uiCrimsonHex);
      }
    }

    // Update Hero Inspector for focusedClassId
    const fDef = HERO_CLASSES[this.focusedClassId];
    const fMastery = metaProgression.getClassMastery(this.focusedClassId);
    const fMBonuses = metaProgression.getClassMasteryBonuses(this.focusedClassId);
    const fUnlocked = metaProgression.isClassUnlocked(this.focusedClassId);
    const fSelected = save.selectedClass === this.focusedClassId;
    const fActiveStyleId = metaProgression.getSelectedStyleId(this.focusedClassId);

    this.inspPreviewFrame.setStrokeStyle(2, fDef.accentColor);
    this.inspAuraGlow.setFillStyle(fDef.accentColor, fDef.implemented ? 0.2 : 0.06);
    this.inspPreview.setTexture(fDef.idleTexture);
    if (fDef.implemented) {
      this.inspPreview.clearTint();
      this.inspPreview.play(fDef.walkAnimKey, true);
    } else {
      this.inspPreview.anims.stop();
      this.inspPreview.setTint(0x5a4f70);
    }

    // Dynamic unlock progress text
    let unlockStatus = fDef.unlockRule.label;
    if (!fUnlocked) {
      const rule = fDef.unlockRule;
      if (rule.type === 'kills_or_gold') {
        unlockStatus = `Убийств ${save.stats.totalKills}/${rule.totalKills} или ${rule.goldCost}g`;
      } else if (rule.type === 'boss_or_gold') {
        unlockStatus = `Боссов ${save.stats.bossKills}/${rule.bossKills} или ${rule.goldCost}g`;
      } else if (rule.type === 'level_or_gold') {
        unlockStatus = `Ур. ${save.metaLevel}/${rule.metaLevel} или ${rule.goldCost}g`;
      }
    }

    this.inspName.setText(fDef.name.toUpperCase());
    this.inspRole.setText(`${fDef.roleTitle}  •  ${unlockStatus}`);

    // Update footer start button with active hero & style
    const activeHero = HERO_CLASSES[save.selectedClass];
    const activeStyle = getHeroStyle(
      save.selectedClass,
      metaProgression.getSelectedStyleId(save.selectedClass)
    );
    this.startBtnLabel.setText(
      `В БОЙ: ${activeHero.name.toUpperCase()} (${activeStyle.name})  [ENTER]`
    );

    const mReq = getClassMasteryXpRequired(fMastery.level);
    const isMaxMastery = fMastery.level >= CLASS_MASTERY_MAX_LEVEL;
    this.inspMasteryLbl.setText(
      isMaxMastery
        ? `МАСТЕРСТВО КЛАССА: УР. ${fMastery.level} (МАСТЕР ★)`
        : `МАСТЕРСТВО КЛАССА: УР. ${fMastery.level}  (${fMastery.xp}/${mReq} XP)`
    );
    this.inspMasteryFill.setFillStyle(fDef.accentColor);
    this.inspMasteryFill.setScale(
      isMaxMastery ? 1 : Phaser.Math.Clamp(fMastery.xp / Math.max(1, mReq), 0, 1),
      1
    );

    const passiveDesc = fMBonuses.passiveUpgraded ? fDef.passiveUpgradedDesc : fDef.passiveDesc;
    this.inspPassive.setText(`ПАССИВКА [${fDef.passiveName}]: ${passiveDesc}`);
    this.inspUltimate.setText(
      `УЛЬТА [E/ПКМ — ${fDef.ultimateName}]: ${fDef.ultimateDesc}`
    );

    const hp = Math.round(fDef.baseStats.maxHp * fMBonuses.masterStatMult) + bonuses.bonusHp;
    const dmg = Math.round(
      fDef.baseStats.baseDamage * fMBonuses.masterStatMult * bonuses.damageMult
    );
    const spd = Math.round(
      fDef.baseStats.moveSpeed * (fMBonuses.masterStatMult > 1 ? 1.07 : 1) * bonuses.speedMult
    );
    const critPct = Math.round(fDef.baseStats.critChance * 100);
    this.inspStats.setText(`HP: ${hp}   |   УРОН: ${dmg}   |   СКР: ${spd}   |   КРИТ: ${critPct}%`);

    // Weapon style cards
    fDef.styles.forEach((style, i) => {
      const ui = this.styleButtons[i];
      if (!ui) return;
      const unlockedStyle = fMastery.level >= style.unlockMasteryLevel && fDef.implemented;
      const isChosen = fActiveStyleId === style.id && unlockedStyle;

      ui.title.setText(style.name);
      ui.desc.setText(style.description);

      if (!fDef.implemented) {
        ui.bg.setFillStyle(PALETTE.uiPanelBg, 0.75).setStrokeStyle(1, PALETTE.uiDivider);
        ui.state.setText('СКОРО').setColor(PALETTE.uiParchmentDimHex);
      } else if (!unlockedStyle) {
        ui.bg.setFillStyle(PALETTE.uiPanelBg, 0.88).setStrokeStyle(1, PALETTE.uiDivider);
        ui.state.setText(`НУЖНО МАСТ. УР.${style.unlockMasteryLevel}`).setColor(PALETTE.uiCrimsonHex);
      } else if (isChosen) {
        ui.bg.setFillStyle(PALETTE.uiPanelSelected, 1).setStrokeStyle(2, fDef.accentColor);
        ui.state.setText('✓ АКТИВЕН').setColor(PALETTE.uiEmeraldHex);
      } else {
        ui.bg.setFillStyle(PALETTE.uiPanelCard, 0.96).setStrokeStyle(1, PALETTE.uiGoldDark);
        ui.state.setText('ВЫБРАТЬ').setColor(PALETTE.uiGoldHex);
      }
    });

    // Inspector Action button
    if (!fDef.implemented) {
      this.inspActionBtn.setFillStyle(PALETTE.uiPanelBg).setStrokeStyle(1, PALETTE.uiDivider);
      this.inspActionText.setText('ДОСТУПЕН В СЛЕДУЮЩЕМ ШАГЕ').setColor(PALETTE.uiParchmentDimHex);
    } else if (fSelected) {
      this.inspActionBtn.setFillStyle(0x182b20).setStrokeStyle(1, 0x7de89c);
      this.inspActionText.setText('✓ ВЫБРАН ДЛЯ ЗАБЕГА').setColor(PALETTE.uiEmeraldHex);
    } else if (fUnlocked) {
      this.inspActionBtn.setFillStyle(PALETTE.uiPanelSelected).setStrokeStyle(2, PALETTE.uiGoldBright);
      this.inspActionText.setText('ВЫБРАТЬ КЛАСС').setColor(PALETTE.uiParchmentHex);
    } else {
      const cost = metaProgression.getClassGoldCost(this.focusedClassId);
      const canBuy = cost !== null && save.gold >= cost;
      this.inspActionBtn
        .setFillStyle(canBuy ? PALETTE.uiCrimsonDark : PALETTE.uiPanelCard)
        .setStrokeStyle(1, canBuy ? PALETTE.uiGoldBright : PALETTE.uiDivider);
      this.inspActionText
        .setText(cost !== null ? `КУПИТЬ КЛАСС ЗА ${cost}g` : fDef.unlockRule.label)
        .setColor(canBuy ? PALETTE.uiGoldHex : PALETTE.uiParchmentDimHex);
    }

    // Update Altar rows
    for (const id of META_UPGRADE_IDS) {
      const ui = this.upgradeRows.get(id);
      if (!ui) continue;
      const rank = metaProgression.getUpgradeRank(id);
      const nextCost = metaProgression.getNextUpgradeCost(id);
      const canAfford = metaProgression.canAffordUpgrade(id);

      ui.pips.forEach((pip, i) => {
        pip.setFillStyle(i < rank ? PALETTE.uiGoldBright : PALETTE.uiTrough);
      });

      if (nextCost === null) {
        ui.btnBg.setFillStyle(0x182b20).setStrokeStyle(1, 0x40c057);
        ui.btnText.setText('МАКС').setColor(PALETTE.uiEmeraldHex);
      } else if (canAfford) {
        ui.btnBg.setFillStyle(PALETTE.uiCrimsonDark).setStrokeStyle(1, PALETTE.uiGoldBright);
        ui.btnText.setText(`${nextCost} g`).setColor(PALETTE.uiGoldHex);
      } else {
        ui.btnBg.setFillStyle(PALETTE.uiPanelBg).setStrokeStyle(1, PALETTE.uiDivider);
        ui.btnText.setText(`${nextCost} g`).setColor(PALETTE.uiParchmentDimHex);
      }
    }

    // Update Difficulty Selector pills
    for (const id of DIFFICULTY_IDS) {
      const btn = this.difficultyButtons.get(id);
      if (!btn) continue;
      const cfg = DIFFICULTY_CONFIGS[id];
      const isSelected = save.selectedDifficulty === id;
      if (isSelected) {
        btn.bg.setFillStyle(PALETTE.uiPanelSelected, 0.98).setStrokeStyle(2, cfg.borderColor, 1);
        btn.label.setColor(cfg.colorHex).setAlpha(1);
      } else {
        btn.bg.setFillStyle(PALETTE.uiPanelBg, 0.84).setStrokeStyle(1, PALETTE.uiDivider, 0.85);
        btn.label.setColor(PALETTE.uiParchmentDimHex).setAlpha(0.75);
      }
    }
  }

  private startRun(): void {
    soundFX.play('cardPick');
    this.scene.start('GameScene');
  }
}
