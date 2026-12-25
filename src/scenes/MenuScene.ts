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
  META_UPGRADES,
  META_UPGRADE_IDS,
  type MetaUpgradeId,
} from '../config/MetaConfig';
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
 * - Tab 2 [АЛТАРЬ]: 7 permanent gold upgrades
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
    this.styleButtons = [];

    // Crypt tiled background + vignette
    this.add.tileSprite(0, 0, 960, 540, 'crypt_floor').setOrigin(0, 0).setDepth(0);
    this.add.rectangle(480, 270, 960, 540, 0x090710, 0.58).setDepth(1);
    this.add.image(480, 270, 'vignette').setDepth(2);

    for (const tx of [100, 860]) {
      const glow = this.add
        .image(tx, 46, 'torch_glow')
        .setDepth(2)
        .setBlendMode(Phaser.BlendModes.ADD);
      const torch = this.add.sprite(tx, 42, 'torch_0').setDepth(4).setScale(1.1);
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
    this.buildTabBar();
    this.buildHeroesTab();
    this.buildAltarTab();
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
    this.add
      .text(480, 26, 'H U N T', {
        fontFamily: 'monospace',
        fontSize: '30px',
        fontStyle: 'bold',
        color: '#f5ecff',
        stroke: '#08060d',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.add
      .rectangle(480, 68, 908, 38, 0x110d1c, 0.9)
      .setStrokeStyle(1, 0x3f3459)
      .setDepth(9);

    this.metaLvlText = this.add
      .text(40, 58, 'ОХОТНИК УР. 1', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#7cf0ff',
      })
      .setDepth(10);

    this.add.rectangle(136, 77, 190, 7, 0x1c162b).setStrokeStyle(1, 0x4c3f6e).setDepth(10);
    this.metaXpFill = this.add
      .rectangle(42, 77, 188, 5, 0x9d4edd)
      .setOrigin(0, 0.5)
      .setDepth(11);

    this.metaXpText = this.add
      .text(238, 72, '0 / 75 XP', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#bfb3d9',
      })
      .setDepth(10);

    const stats = metaProgression.save.stats;
    this.add
      .text(
        486,
        68,
        `РЕКОРД: ${formatTime(stats.bestTimeSec)}  |  УБИЙСТВ: ${stats.totalKills}  |  БОССОВ: ${stats.bossKills}`,
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#b6a8d4',
        }
      )
      .setOrigin(0.5)
      .setDepth(10);

    this.goldText = this.add
      .text(804, 68, 'ЗОЛОТО: 0', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffd166',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setOrigin(1, 0.5)
      .setDepth(10);

    const muteBtn = this.add
      .rectangle(872, 68, 102, 24, 0x1a1429, 0.95)
      .setStrokeStyle(1, 0x4c3f6e)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.muteText = this.add
      .text(872, 68, '[M] ЗВУК: ВКЛ', {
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

  private buildTabBar(): void {
    this.heroesTabBtn = this.add
      .rectangle(365, 106, 210, 28, 0x2b1f47)
      .setStrokeStyle(1, 0x7cf0ff)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.heroesTabLbl = this.add
      .text(365, 106, 'ГЕРОИ И КЛАССЫ (6)', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setDepth(11);

    this.altarTabBtn = this.add
      .rectangle(595, 106, 210, 28, 0x161124)
      .setStrokeStyle(1, 0x3f3459)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.altarTabLbl = this.add
      .text(595, 106, 'АЛТАРЬ УЛУЧШЕНИЙ', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#a99cc4',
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

    // Left panel: 2x3 Class Roster Grid
    const leftBg = this.add
      .rectangle(206, 294, 360, 332, 0x110d1c, 0.88)
      .setStrokeStyle(1, 0x3f3459);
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
        .rectangle(tx, ty, tileW, tileH, 0x191329, 0.94)
        .setStrokeStyle(1, 0x453963)
        .setInteractive({ useHandCursor: true });

      const iconSpr = this.add
        .sprite(tx - 50, ty - 6, def.idleTexture)
        .setScale(1.25)
        .setTint(def.implemented ? 0xffffff : 0x504666);

      const nameTxt = this.add.text(tx - 24, ty - 34, def.name, {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: def.implemented ? '#f2ebff' : '#85789e',
        wordWrap: { width: 100 },
      });

      const masteryLbl = this.add.text(tx - 24, ty + 4, 'Маст. Ур.1', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#a7e8ff',
      });

      const badge = this.add
        .text(tx, ty + 34, '', {
          fontFamily: 'monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffe066',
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

      this.heroesContainer.add([bg, iconSpr, nameTxt, masteryLbl, badge]);
      this.rosterTiles.set(id, { bg, badge, masteryLbl });
    });

    // Right panel: Hero Inspector (Mastery + Passive + Ultimate + 2 Styles + Action)
    const rightX = 668;
    const rightBg = this.add
      .rectangle(rightX, 294, 532, 332, 0x110d1c, 0.88)
      .setStrokeStyle(1, 0x3f3459);
    this.heroesContainer.add(rightBg);

    this.inspPreviewFrame = this.add
      .rectangle(454, 178, 66, 66, 0x0d0a17)
      .setStrokeStyle(2, 0x6ce8ff);
    this.inspPreview = this.add.sprite(454, 178, 'mage_0').setScale(1.75);

    this.inspName = this.add.text(498, 144, '', {
      fontFamily: 'monospace',
      fontSize: '17px',
      fontStyle: 'bold',
      color: '#ffffff',
    });

    this.inspRole = this.add.text(498, 165, '', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#a99cc4',
    });

    this.inspMasteryLbl = this.add.text(498, 184, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#7cf0ff',
    });

    const mBarBg = this.add.rectangle(664, 204, 332, 7, 0x1c162b).setStrokeStyle(1, 0x4c3f6e);
    this.inspMasteryFill = this.add
      .rectangle(499, 204, 330, 5, 0x6ce8ff)
      .setOrigin(0, 0.5);

    this.inspPerks = this.add.text(
      420,
      216,
      'Ур.2: 2-й стиль | Ур.3: Пассивка+ | Ур.4: -15% Ульта | Ур.5: +15% Статы',
      {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: '#8f82ab',
      }
    );

    this.inspPassive = this.add.text(420, 234, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#d4c9eb',
      wordWrap: { width: 494 },
    });

    this.inspUltimate = this.add.text(420, 268, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#ffe066',
      wordWrap: { width: 494 },
    });

    this.inspStats = this.add.text(420, 302, '', {
      fontFamily: 'monospace',
      fontSize: '10px',
      color: '#a7e8ff',
    });

    const stylesHeader = this.add.text(420, 322, 'СТИЛЬ СТАРТОВОГО ОРУЖИЯ:', {
      fontFamily: 'monospace',
      fontSize: '10px',
      fontStyle: 'bold',
      color: '#c9bddb',
    });

    this.heroesContainer.add([
      this.inspPreviewFrame,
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
        .rectangle(sx, sy, 240, 74, 0x191329, 0.96)
        .setStrokeStyle(1, 0x453963)
        .setInteractive({ useHandCursor: true });

      const title = this.add.text(sx - 110, sy - 30, '', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
      });

      const desc = this.add.text(sx - 110, sy - 14, '', {
        fontFamily: 'monospace',
        fontSize: '9px',
        color: '#bfb3d9',
        wordWrap: { width: 220 },
      });

      const state = this.add
        .text(sx + 110, sy + 24, '', {
          fontFamily: 'monospace',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#6bf28f',
        })
        .setOrigin(1, 0.5);

      bg.on('pointerdown', () => {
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
      .rectangle(668, 434, 240, 32, 0x2c2045)
      .setStrokeStyle(1, 0xffd166)
      .setInteractive({ useHandCursor: true });

    this.inspActionText = this.add
      .text(668, 434, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe066',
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

    this.heroesContainer.add([this.inspActionBtn, this.inspActionText]);
  }

  private buildAltarTab(): void {
    this.altarContainer = this.add.container(0, 0).setDepth(10).setVisible(false);

    const panelBg = this.add
      .rectangle(480, 294, 720, 332, 0x110d1c, 0.88)
      .setStrokeStyle(1, 0x3f3459);
    this.altarContainer.add(panelBg);

    META_UPGRADE_IDS.forEach((id, idx) => {
      const def = META_UPGRADES[id];
      const ry = 158 + idx * 44;

      const rowBg = this.add
        .rectangle(480, ry, 686, 38, 0x181226, 0.94)
        .setStrokeStyle(1, 0x2f2647);

      const icon = this.add.image(162, ry, def.iconKey).setScale(0.72);

      const name = this.add.text(192, ry - 12, def.name, {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f2ebff',
      });

      const desc = this.add.text(192, ry + 3, def.description, {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#a99cc4',
      });

      const pips: Phaser.GameObjects.Rectangle[] = [];
      for (let p = 0; p < def.maxRank; p++) {
        const pip = this.add
          .rectangle(578 + p * 18, ry, 12, 12, 0x2a223d)
          .setStrokeStyle(1, 0x5c4d80);
        pips.push(pip);
      }

      const btnBg = this.add
        .rectangle(748, ry, 118, 28, 0x2c2242)
        .setStrokeStyle(1, 0x62508a)
        .setInteractive({ useHandCursor: true });

      const btnText = this.add
        .text(748, ry, '', {
          fontFamily: 'monospace',
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#ffd166',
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

      this.altarContainer.add([rowBg, icon, name, desc, ...pips, btnBg, btnText]);
      this.upgradeRows.set(id, { pips, btnBg, btnText });
    });
  }

  private buildFooter(): void {
    const startBtn = this.add
      .rectangle(480, 498, 420, 44, 0x3b2463)
      .setStrokeStyle(2, 0x7cf0ff)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    this.startBtnLabel = this.add
      .text(480, 498, 'ВОЙТИ В СКЛЕП  [ENTER]', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(11);

    startBtn.on('pointerover', () => {
      startBtn.setFillStyle(0x52348a);
      this.startBtnLabel.setColor('#7cf0ff');
    });
    startBtn.on('pointerout', () => {
      startBtn.setFillStyle(0x3b2463);
      this.startBtnLabel.setColor('#ffffff');
    });
    startBtn.on('pointerdown', () => this.startRun());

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

    // Tab visibility & styles
    const isHeroes = this.activeTab === 'heroes';
    this.heroesContainer.setVisible(isHeroes);
    this.altarContainer.setVisible(!isHeroes);

    this.heroesTabBtn
      .setFillStyle(isHeroes ? 0x2f214f : 0x161124)
      .setStrokeStyle(1, isHeroes ? 0x7cf0ff : 0x3f3459);
    this.heroesTabLbl.setColor(isHeroes ? '#ffffff' : '#a99cc4');

    this.altarTabBtn
      .setFillStyle(!isHeroes ? 0x2f214f : 0x161124)
      .setStrokeStyle(1, !isHeroes ? 0xffd166 : 0x3f3459);
    this.altarTabLbl.setColor(!isHeroes ? '#ffe066' : '#a99cc4');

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
      tile.masteryLbl.setColor(def.implemented ? '#a7e8ff' : '#6b5e85');

      if (!def.implemented) {
        tile.bg.setFillStyle(focused ? 0x1f1930 : 0x120e1c, 0.8);
        tile.bg.setStrokeStyle(focused ? 2 : 1, focused ? 0x7a6c99 : 0x2d2540);
        tile.badge.setText('СКОРО').setColor('#85789e');
      } else if (selected) {
        tile.bg.setFillStyle(0x281e42, 0.98);
        tile.bg.setStrokeStyle(2, def.accentColor);
        tile.badge.setText('✓ В БОЮ').setColor('#6bf28f');
      } else if (unlocked) {
        tile.bg.setFillStyle(focused ? 0x251c3b : 0x191329, 0.94);
        tile.bg.setStrokeStyle(focused ? 2 : 1, focused ? 0xffffff : 0x524470);
        tile.badge.setText('ОТКРЫТ').setColor('#7cf0ff');
      } else {
        const cost = metaProgression.getClassGoldCost(id);
        tile.bg.setFillStyle(focused ? 0x241a36 : 0x141021, 0.9);
        tile.bg.setStrokeStyle(focused ? 2 : 1, focused ? 0xffd166 : 0x3b3154);
        tile.badge.setText(cost ? `ЗАКРЫТ (${cost}g)` : 'ЗАКРЫТ').setColor('#ff5c7a');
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
        ui.bg.setFillStyle(0x130f1e, 0.7).setStrokeStyle(1, 0x2e2542);
        ui.state.setText('СКОРО').setColor('#75688f');
      } else if (!unlockedStyle) {
        ui.bg.setFillStyle(0x151021, 0.85).setStrokeStyle(1, 0x3b3154);
        ui.state.setText(`НУЖНО МАСТ. УР.${style.unlockMasteryLevel}`).setColor('#ff5c7a');
      } else if (isChosen) {
        ui.bg.setFillStyle(0x271e40, 1).setStrokeStyle(2, fDef.accentColor);
        ui.state.setText('✓ АКТИВЕН').setColor('#6bf28f');
      } else {
        ui.bg.setFillStyle(0x191329, 0.94).setStrokeStyle(1, 0x524470);
        ui.state.setText('ВЫБРАТЬ').setColor('#ffd166');
      }
    });

    // Inspector Action button
    if (!fDef.implemented) {
      this.inspActionBtn.setFillStyle(0x191426).setStrokeStyle(1, 0x3f3459);
      this.inspActionText.setText('ДОСТУПЕН В СЛЕДУЮЩЕМ ШАГЕ').setColor('#85789e');
    } else if (fSelected) {
      this.inspActionBtn.setFillStyle(0x1f3326).setStrokeStyle(1, 0x6bf28f);
      this.inspActionText.setText('✓ ВЫБРАН ДЛЯ ЗАБЕГА').setColor('#6bf28f');
    } else if (fUnlocked) {
      this.inspActionBtn.setFillStyle(0x3a255e).setStrokeStyle(2, 0x7cf0ff);
      this.inspActionText.setText('ВЫБРАТЬ КЛАСС').setColor('#ffffff');
    } else {
      const cost = metaProgression.getClassGoldCost(this.focusedClassId);
      const canBuy = cost !== null && save.gold >= cost;
      this.inspActionBtn
        .setFillStyle(canBuy ? 0x3d2b5e : 0x1a1526)
        .setStrokeStyle(1, canBuy ? 0xffd166 : 0x4b3f6b);
      this.inspActionText
        .setText(cost !== null ? `КУПИТЬ КЛАСС ЗА ${cost}g` : fDef.unlockRule.label)
        .setColor(canBuy ? '#ffe066' : '#85789e');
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
