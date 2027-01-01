import Phaser from 'phaser';
import {
  PALETTE,
  drawOrnamentalRule,
  drawReliquaryFrame,
} from '../config/Palette';
import type { PlayerHudSnapshot } from '../entities/Player';
import type { BossHudInfo } from '../systems/EnemyPool';
import type { ShrineHudInfo } from '../systems/HealingShrineSystem';
import { userSettings } from '../state/Settings';
import { soundFX } from '../assets/SoundFX';
import { touchInput } from '../state/TouchInput';

export const HUD_UPDATE_EVENT = 'hud:update';
export const HUD_TOGGLE_MUTE_EVENT = 'hud:toggle-mute';
export const HUD_BANNER_EVENT = 'hud:banner';
export const HUD_BOSS_BANNER_EVENT = 'hud:boss-banner';
export const HUD_RETURN_MENU_EVENT = 'hud:return-menu';
export const HUD_MINIMAP_INIT_EVENT = 'hud:minimap-init';

export interface MinimapInitPayload {
  worldWidth: number;
  worldHeight: number;
  tileSize: number;
  gridWidth: number;
  gridHeight: number;
  tiles: Uint8Array;
}

type ExtendedBossHudInfo = BossHudInfo & {
  x?: number;
  y?: number;
  phase?: number;
  maxPhases?: number;
  phaseThresholds?: number[];
  isRecovering?: boolean;
  bossColor?: number;
  warningLabel?: string;
};

type ExtendedShrineHudInfo = ShrineHudInfo & {
  x?: number;
  y?: number;
};

/**
 * Dedicated unzoomed combat HUD overlay scene (native 960x540 resolution).
 */
export class HudScene extends Phaser.Scene {
  private xpBarFill!: Phaser.GameObjects.Rectangle;
  private levelText!: Phaser.GameObjects.Text;

  private hpBarFill!: Phaser.GameObjects.Rectangle;
  private hpText!: Phaser.GameObjects.Text;
  private aimModeText!: Phaser.GameObjects.Text;
  private dashBarFill!: Phaser.GameObjects.Rectangle;
  private dashLabel!: Phaser.GameObjects.Text;
  private ultBarFill!: Phaser.GameObjects.Rectangle;
  private ultLabel!: Phaser.GameObjects.Text;
  private classBadgeBg!: Phaser.GameObjects.Rectangle;
  private classBadgeText!: Phaser.GameObjects.Text;

  private timerText!: Phaser.GameObjects.Text;
  private killsText!: Phaser.GameObjects.Text;
  private goldText!: Phaser.GameObjects.Text;
  private muteText!: Phaser.GameObjects.Text;
  private flaskText!: Phaser.GameObjects.Text;
  private flaskBarFill!: Phaser.GameObjects.Rectangle;
  private difficultyText!: Phaser.GameObjects.Text;

  private bossContainer!: Phaser.GameObjects.Container;
  private bossBg!: Phaser.GameObjects.Rectangle;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossHpGhostFill!: Phaser.GameObjects.Rectangle;
  private bossHpFill!: Phaser.GameObjects.Rectangle;
  private bossPhaseTicks: Phaser.GameObjects.Rectangle[] = [];
  private bossWarningBadge!: Phaser.GameObjects.Container;
  private bossWarningBg!: Phaser.GameObjects.Rectangle;
  private bossWarningText!: Phaser.GameObjects.Text;
  private bossOffscreenMarker!: Phaser.GameObjects.Container;
  private bossMarkerBg!: Phaser.GameObjects.Arc;
  private bossMarkerArrow!: Phaser.GameObjects.Triangle;
  private shrineOffscreenMarker!: Phaser.GameObjects.Container;
  private lowHpBorder!: Phaser.GameObjects.Rectangle;

  private bannerText!: Phaser.GameObjects.Text;
  private bossBannerText!: Phaser.GameObjects.Text;
  private bossTargetRatio = 1;
  private bossGhostRatio = 1;
  private bossBarActive = false;
  private bossLastName = '';
  private bossLastWarning = '';
  private bossIsRecovering = false;
  private pauseOverlay!: Phaser.GameObjects.Container;
  private shakeToggleText!: Phaser.GameObjects.Text;
  private dmgNumToggleText!: Phaser.GameObjects.Text;
  private musicToggleText!: Phaser.GameObjects.Text;
  private controlsStripContainer!: Phaser.GameObjects.Container;
  private touchContainer!: Phaser.GameObjects.Container;
  private joyOuter!: Phaser.GameObjects.Arc;
  private joyKnob!: Phaser.GameObjects.Arc;
  private touchUltCircle!: Phaser.GameObjects.Arc;
  private touchUltText!: Phaser.GameObjects.Text;
  private touchDashCircle!: Phaser.GameObjects.Arc;
  private touchDashText!: Phaser.GameObjects.Text;
  private touchFlaskCircle!: Phaser.GameObjects.Arc;
  private touchFlaskText!: Phaser.GameObjects.Text;
  private joystickPointerId: number | null = null;
  private joyOriginX = 114;
  private joyOriginY = 430;
  private isPaused = false;
  private minimapContainer!: Phaser.GameObjects.Container;
  private minimapStaticGfx!: Phaser.GameObjects.Graphics;
  private minimapDynamicGfx!: Phaser.GameObjects.Graphics;
  private minimapWorldWidth = 0;
  private minimapWorldHeight = 0;
  private minimapReady = false;
  private spellSlots: Array<{
    bg: Phaser.GameObjects.Rectangle;
    icon: Phaser.GameObjects.Image;
    lvlText: Phaser.GameObjects.Text;
  }> = [];

  private gameScene!: Phaser.Scene;
  private readonly onHudUpdateBound = (snap: PlayerHudSnapshot) => this.applySnapshot(snap);
  private readonly onBannerBound = (msg: string, color?: string) => this.showBanner(msg, color);
  private readonly onBossBannerBound = (msg: string, color?: string) =>
    this.showBossBanner(msg, color);
  private readonly onMinimapInitBound = (payload: MinimapInitPayload) =>
    this.initMinimap(payload);
  private readonly onPointerDownBound = (pointer: Phaser.Input.Pointer) =>
    this.handleJoystickDown(pointer);
  private readonly onPointerMoveBound = (pointer: Phaser.Input.Pointer) =>
    this.handleJoystickMove(pointer);
  private readonly onPointerUpBound = (pointer: Phaser.Input.Pointer) =>
    this.handleJoystickUp(pointer);
  private readonly onGameOutBound = () => this.resetJoystick(false);

  constructor() {
    super({ key: 'HudScene' });
  }

  public create(): void {
    // Atmospheric dark-fantasy vignette
    this.add.image(480, 270, 'vignette').setDepth(0);

    // Pulsing crimson frame when player HP is critically low (<= 30%)
    this.lowHpBorder = this.add
      .rectangle(480, 270, 952, 532, 0xff1e38, 0)
      .setStrokeStyle(8, 0xff1e38, 0.75)
      .setDepth(2)
      .setAlpha(0);

    // Off-screen boss directional marker
    this.bossOffscreenMarker = this.add.container(480, 270).setDepth(20).setVisible(false);
    this.bossMarkerBg = this.add
      .circle(0, 0, 14, 0x240b18, 0.92)
      .setStrokeStyle(2, 0xff3355, 1);
    this.bossMarkerArrow = this.add.triangle(4, 0, -6, -6, -6, 6, 7, 0, 0xff3355);
    this.bossOffscreenMarker.add([this.bossMarkerBg, this.bossMarkerArrow]);

    // Off-screen emerald healing shrine directional pointer
    this.shrineOffscreenMarker = this.add.container(480, 270).setDepth(19).setVisible(false);
    const shrineMarkerBg = this.add
      .circle(0, 0, 13, 0x0c241b, 0.92)
      .setStrokeStyle(2, 0x52e59a, 1);
    const shrineMarkerArrow = this.add.triangle(4, 0, -5, -5, -5, 5, 6, 0, 0x52e59a);
    this.shrineOffscreenMarker.add([shrineMarkerBg, shrineMarkerArrow]);

    // Full-width XP bar at top edge (Obsidian trough + tarnished gold hairline)
    this.add.rectangle(480, 6, 960, 12, PALETTE.uiObsidianDeep, 0.94).setDepth(15);
    this.xpBarFill = this.add
      .rectangle(0, 6, 960, 8, PALETTE.xpCyan)
      .setOrigin(0, 0.5)
      .setScale(0, 1)
      .setDepth(16);

    // Single static Graphics layer for all Obsidian Reliquary HUD brass ornaments (Zero-GC)
    const hudOrnaments = this.add.graphics().setDepth(14);
    hudOrnaments.lineStyle(1, PALETTE.uiGoldDark, 0.85);
    hudOrnaments.lineBetween(0, 12, 960, 12);

    const padX = 18;
    const topY = 22;

    // Top-left combat status panel (Obsidian Reliquary)
    this.add
      .rectangle(padX + 118, topY + 66, 240, 134, PALETTE.uiPanelBg, 0.88)
      .setStrokeStyle(1, PALETTE.uiGoldMid, 0.92)
      .setDepth(10);
    drawReliquaryFrame(hudOrnaments, padX + 118, topY + 66, 240, 134, {
      cornerSize: 9,
      innerRule: false,
    });

    this.levelText = this.add
      .text(padX + 8, topY + 5, 'HUNT  •  LVL 1', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setDepth(11);

    // HP Bar (Velvet blood-crimson with antique brass border)
    this.add
      .rectangle(padX + 118, topY + 34, 218, 14, 0x240c14)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(11);

    this.hpBarFill = this.add
      .rectangle(padX + 10, topY + 34, 216, 12, PALETTE.uiCrimson)
      .setOrigin(0, 0.5)
      .setDepth(12);

    this.hpText = this.add
      .text(padX + 118, topY + 34, '100 / 100', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(13);

    // Aim mode indicator
    this.aimModeText = this.add
      .text(padX + 8, topY + 50, 'ПРИЦЕЛ [Q/TAB]: РУЧНОЙ', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: PALETTE.uiCyanHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setDepth(11);

    // Dash cooldown bar
    this.dashLabel = this.add
      .text(padX + 8, topY + 67, 'РЫВОК [SPACE]', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: PALETTE.uiParchmentMutedHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setDepth(11);

    this.add
      .rectangle(padX + 118, topY + 86, 218, 8, PALETTE.uiTrough)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(11);

    this.dashBarFill = this.add
      .rectangle(padX + 10, topY + 86, 216, 6, PALETTE.xpCyan)
      .setOrigin(0, 0.5)
      .setDepth(12);

    // Ultimate cooldown bar ([E / ПКМ])
    this.ultLabel = this.add
      .text(padX + 8, topY + 98, 'УЛЬТА [E/ПКМ]: ГОТОВО', {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setDepth(11);

    this.add
      .rectangle(padX + 118, topY + 118, 218, 9, PALETTE.uiTrough)
      .setStrokeStyle(1, PALETTE.uiGoldMid)
      .setDepth(11);

    this.ultBarFill = this.add
      .rectangle(padX + 10, topY + 118, 216, 7, PALETTE.uiGoldBright)
      .setOrigin(0, 0.5)
      .setDepth(12);

    // Active Spells hotbar below top-left panel (up to 5 spells)
    this.spellSlots = [];
    for (let i = 0; i < 5; i++) {
      const sx = padX + 20 + i * 44;
      const sy = topY + 156;
      const bg = this.add
        .rectangle(sx, sy, 38, 38, PALETTE.uiPanelBg, 0.9)
        .setStrokeStyle(1, PALETTE.uiGoldMid, 0.92)
        .setDepth(10)
        .setVisible(false);
      const icon = this.add.image(sx, sy - 2, 'icon_arcane_bolt').setScale(0.72).setDepth(11).setVisible(false);
      const lvlText = this.add
        .text(sx + 16, sy + 15, '1', {
          fontFamily: 'monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: PALETTE.uiGoldHex,
          stroke: '#090610',
          strokeThickness: 2,
        })
        .setOrigin(1, 1)
        .setDepth(12)
        .setVisible(false);
      this.spellSlots.push({ bg, icon, lvlText });
    }

    // Unified live Class Passive status badge (shown for all 6 classes)
    this.classBadgeBg = this.add
      .rectangle(padX + 110, topY + 194, 218, 22, PALETTE.uiPanelBg, 0.9)
      .setStrokeStyle(1, PALETTE.uiGoldBrass, 0.92)
      .setDepth(10)
      .setVisible(false);
    this.classBadgeText = this.add
      .text(padX + 110, topY + 194, '', {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);

    // Top-center survival timer plaque (Obsidian Reliquary)
    this.add
      .rectangle(480, topY + 18, 114, 30, PALETTE.uiPanelBg, 0.9)
      .setStrokeStyle(1, PALETTE.uiGoldMid, 0.92)
      .setDepth(10);
    drawReliquaryFrame(hudOrnaments, 480, topY + 18, 114, 30, {
      cornerSize: 6,
      innerRule: false,
    });

    this.timerText = this.add
      .text(480, topY + 18, '00:00', {
        fontFamily: 'monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(11);

    // Boss HUD 2.0 (380x42 bar, ghost damage trail, phase ticks, warning badge)
    this.bossContainer = this.add.container(480, topY + 57).setDepth(14).setVisible(false);
    this.bossBg = this.add
      .rectangle(0, 0, 380, 42, PALETTE.uiPanelBg, 0.92)
      .setStrokeStyle(2, 0x9c27b0, 0.95);
    const bossOrnaments = this.add.graphics();
    drawReliquaryFrame(bossOrnaments, 0, 0, 380, 42, {
      cornerSize: 8,
      innerRule: false,
      brassColor: PALETTE.uiGoldBrass,
    });
    this.bossNameText = this.add
      .text(0, -10, 'ОГРОМНАЯ РУКА СКЕЛЕТА', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    const bossBarBg = this.add
      .rectangle(0, 9, 356, 12, 0x210c16)
      .setStrokeStyle(1, PALETTE.uiGoldDark);
    this.bossHpGhostFill = this.add
      .rectangle(-176, 9, 352, 8, 0xffffff, 0.88)
      .setOrigin(0, 0.5);
    this.bossHpFill = this.add
      .rectangle(-176, 9, 352, 8, 0xff3355)
      .setOrigin(0, 0.5);

    this.bossPhaseTicks = [];
    for (let i = 0; i < 2; i++) {
      const tick = this.add
        .rectangle(0, 9, 2, 12, 0xfff3d6, 0.92)
        .setVisible(false);
      this.bossPhaseTicks.push(tick);
    }

    this.bossWarningBadge = this.add.container(0, 32).setVisible(false);
    this.bossWarningBg = this.add
      .rectangle(0, 0, 190, 18, PALETTE.uiCrimsonDark, 0.96)
      .setStrokeStyle(1.5, PALETTE.uiGoldBright, 0.95);
    this.bossWarningText = this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.bossWarningBadge.add([this.bossWarningBg, this.bossWarningText]);

    this.bossContainer.add([
      this.bossBg,
      bossOrnaments,
      this.bossNameText,
      bossBarBg,
      this.bossHpGhostFill,
      this.bossHpFill,
      ...this.bossPhaseTicks,
      this.bossWarningBadge,
    ]);

    // Top-right stats & audio plaque (Obsidian Reliquary)
    this.add
      .rectangle(960 - padX - 88, topY + 34, 176, 68, PALETTE.uiPanelBg, 0.88)
      .setStrokeStyle(1, PALETTE.uiGoldMid, 0.92)
      .setDepth(10);
    drawReliquaryFrame(hudOrnaments, 960 - padX - 88, topY + 34, 176, 68, {
      cornerSize: 8,
      innerRule: false,
    });

    this.killsText = this.add
      .text(960 - padX - 166, topY + 8, 'УБИЙСТВА: 0', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setDepth(11);

    this.goldText = this.add
      .text(960 - padX - 166, topY + 26, 'ЗОЛОТО:   0', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setDepth(11);

    const muteBtn = this.add
      .rectangle(960 - padX - 88, topY + 54, 160, 20, PALETTE.uiPanelCard, 0.94)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(11)
      .setInteractive({ useHandCursor: true });

    this.muteText = this.add
      .text(960 - padX - 88, topY + 54, '[M] ЗВУК: ВКЛ', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: PALETTE.uiParchmentMutedHex,
      })
      .setOrigin(0.5)
      .setDepth(12);

    muteBtn.on('pointerdown', () => {
      this.gameScene.events.emit(HUD_TOGGLE_MUTE_EVENT);
    });

    // Healing Flask plaque right below top-right Kills/Gold panel (Obsidian Reliquary)
    const flaskX = 960 - padX - 88;
    const flaskY = topY + 86;
    this.add
      .rectangle(flaskX, flaskY, 176, 30, PALETTE.uiPanelBg, 0.88)
      .setStrokeStyle(1, PALETTE.uiGoldMid, 0.92)
      .setDepth(10);
    drawReliquaryFrame(hudOrnaments, flaskX, flaskY, 176, 30, {
      cornerSize: 6,
      innerRule: false,
    });

    this.flaskText = this.add
      .text(960 - padX - 166, flaskY - 11, '[F] ФЛЯГА: 2/2', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#52e59a',
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setDepth(11);

    this.add
      .rectangle(flaskX, flaskY + 8, 156, 4, PALETTE.uiTrough)
      .setStrokeStyle(1, PALETTE.uiGoldDark)
      .setDepth(11);

    this.flaskBarFill = this.add
      .rectangle(flaskX - 77, flaskY + 8, 154, 3, 0x52e59a)
      .setOrigin(0, 0.5)
      .setDepth(12);

    // Compact Difficulty tag cleanly below [F] ФЛЯГА (zero overlap with Boss HUD 2.0)
    this.difficultyText = this.add
      .text(flaskX, topY + 111, 'РЕЖИМ: ОХОТНИК', {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentMutedHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(11);

    // Dramatic boss spawn / phase change banner (separate channel above regular banner)
    this.bossBannerText = this.add
      .text(480, 148, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: PALETTE.uiCrimsonHex,
        stroke: '#090610',
        strokeThickness: 5,
        align: 'center',
        wordWrap: { width: 880, useAdvancedWrap: true },
      })
      .setOrigin(0.5)
      .setDepth(26)
      .setAlpha(0);

    // Event banner (Upgrades / Level up / Relics)
    this.bannerText = this.add
      .text(480, 178, '', {
        fontFamily: 'monospace',
        fontSize: '20px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(25)
      .setAlpha(0);

    // Pause overlay with live settings toggles (Obsidian Reliquary modal)
    this.pauseOverlay = this.add.container(480, 270).setDepth(30).setVisible(false);
    const pauseDim = this.add.rectangle(0, 0, 960, 540, 0x05030a, 0.78).setInteractive();
    const pauseCard = this.add
      .rectangle(0, 0, 352, 342, PALETTE.uiPanelBg, 0.96)
      .setStrokeStyle(2, PALETTE.uiGoldBrass);
    const pauseOrnaments = this.add.graphics();
    drawReliquaryFrame(pauseOrnaments, 0, 0, 352, 342, { cornerSize: 12 });
    drawOrnamentalRule(pauseOrnaments, 0, -90, 128, PALETTE.uiGoldBrass, 0.8);

    const pauseTitle = this.add
      .text(0, -134, 'ПАУЗА', {
        fontFamily: 'monospace',
        fontSize: '28px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    const pauseHint = this.add
      .text(0, -106, 'Нажми ESC или P, чтобы продолжить', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: PALETTE.uiParchmentMutedHex,
      })
      .setOrigin(0.5);

    const makeToggleRow = (
      y: number,
      onClick: () => void
    ): [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Text] => {
      const btn = this.add
        .rectangle(0, y, 280, 30, PALETTE.uiPanelCard)
        .setStrokeStyle(1, PALETTE.uiGoldDark)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(0, y, '', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: PALETTE.uiParchmentHex,
        })
        .setOrigin(0.5);
      btn.on('pointerover', () => {
        btn.setFillStyle(PALETTE.uiPanelHover).setStrokeStyle(1, PALETTE.uiGoldBrass);
      });
      btn.on('pointerout', () => {
        btn.setFillStyle(PALETTE.uiPanelCard).setStrokeStyle(1, PALETTE.uiGoldDark);
      });
      btn.on('pointerdown', () => {
        onClick();
        soundFX.play('toggle');
        this.refreshSettingLabels();
      });
      return [btn, label];
    };

    const [shakeBtn, shakeLbl] = makeToggleRow(-60, () => userSettings.toggleScreenShake());
    const [dmgBtn, dmgLbl] = makeToggleRow(-22, () => userSettings.toggleDamageNumbers());
    const [musicBtn, musicLbl] = makeToggleRow(16, () => userSettings.toggleAmbientMusic());
    this.shakeToggleText = shakeLbl;
    this.dmgNumToggleText = dmgLbl;
    this.musicToggleText = musicLbl;
    this.refreshSettingLabels();

    const resumeBtn = this.add
      .rectangle(0, 66, 280, 36, 0x162b22)
      .setStrokeStyle(1.5, PALETTE.uiGoldBright)
      .setInteractive({ useHandCursor: true });
    const resumeBtnText = this.add
      .text(0, 66, 'ПРОДОЛЖИТЬ', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
      })
      .setOrigin(0.5);
    resumeBtn.on('pointerover', () => {
      resumeBtn.setFillStyle(0x204032);
      resumeBtnText.setColor(PALETTE.uiParchmentHex);
    });
    resumeBtn.on('pointerout', () => {
      resumeBtn.setFillStyle(0x162b22);
      resumeBtnText.setColor(PALETTE.uiGoldHex);
    });
    resumeBtn.on('pointerdown', () => {
      soundFX.play('toggle');
      touchInput.triggerPause();
    });

    const menuBtn = this.add
      .rectangle(0, 114, 280, 36, PALETTE.uiCrimsonDark)
      .setStrokeStyle(1.5, PALETTE.uiGoldBright)
      .setInteractive({ useHandCursor: true });
    const menuBtnText = this.add
      .text(0, 114, 'ЗАВЕРШИТЬ ЗАБЕГ (С ДОБЫЧЕЙ)', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
      })
      .setOrigin(0.5);
    menuBtn.on('pointerover', () => {
      menuBtn.setFillStyle(PALETTE.uiCrimsonHover);
      menuBtnText.setColor(PALETTE.uiParchmentHex);
    });
    menuBtn.on('pointerout', () => {
      menuBtn.setFillStyle(PALETTE.uiCrimsonDark);
      menuBtnText.setColor(PALETTE.uiGoldHex);
    });
    menuBtn.on('pointerdown', () => {
      soundFX.play('cardPick');
      this.gameScene.events.emit(HUD_RETURN_MENU_EVENT);
    });
    this.pauseOverlay.add([
      pauseDim,
      pauseCard,
      pauseOrnaments,
      pauseTitle,
      pauseHint,
      shakeBtn,
      shakeLbl,
      dmgBtn,
      dmgLbl,
      musicBtn,
      musicLbl,
      resumeBtn,
      resumeBtnText,
      menuBtn,
      menuBtnText,
    ]);

    // Bottom control hints strip (Obsidian Reliquary — hidden on touch devices)
    this.controlsStripContainer = this.add
      .container(0, 0)
      .setDepth(10)
      .setVisible(!touchInput.isTouchDevice);
    const controlsBg = this.add
      .rectangle(480, 522, 816, 22, PALETTE.uiPanelBg, 0.82)
      .setStrokeStyle(1, PALETTE.uiGoldDark, 0.78);
    const controlsText = this.add
      .text(
        480,
        522,
        'WASD: бег | ЛКМ: атака | E/ПКМ: УЛЬТА | F: фляга | Q/Tab: прицел | Space: рывок | Esc: пауза | M: звук',
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: PALETTE.uiParchmentMutedHex,
        }
      )
      .setOrigin(0.5);
    this.controlsStripContainer.add([controlsBg, controlsText]);

    // Mobile Touch Controls Overlay (depth 22, shown only on touch devices when unpaused)
    this.touchContainer = this.add
      .container(0, 0)
      .setDepth(22)
      .setVisible(touchInput.isTouchDevice);

    // 1. Floating Multi-Touch Virtual Joystick (Left Thumb)
    this.joyOuter = this.add
      .circle(114, 430, 52, 0x0e0a16, 0.38)
      .setStrokeStyle(2, PALETTE.uiGoldMid, 0.75)
      .setAlpha(0.42);
    this.joyKnob = this.add
      .circle(114, 430, 22, PALETTE.uiGoldBrass, 0.62)
      .setStrokeStyle(2, 0xf3ead8, 0.85)
      .setAlpha(0.42);

    // 2. Right-Thumb Ergonomic Action Buttons (Obsidian Reliquary)
    this.touchUltCircle = this.add
      .circle(858, 432, 40, 0x161022, 0.78)
      .setStrokeStyle(3, PALETTE.uiGoldBright, 0.95)
      .setInteractive(new Phaser.Geom.Circle(40, 40, 40), Phaser.Geom.Circle.Contains);
    this.touchUltText = this.add
      .text(858, 432, 'УЛЬТА', {
        fontFamily: 'monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: PALETTE.uiGoldHex,
        stroke: '#090610',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5);
    this.touchUltCircle.on('pointerdown', () => {
      touchInput.triggerUlt();
      this.touchUltCircle.setScale(0.92);
    });
    this.touchUltCircle.on('pointerup', () => this.touchUltCircle.setScale(1));
    this.touchUltCircle.on('pointerout', () => this.touchUltCircle.setScale(1));

    this.touchDashCircle = this.add
      .circle(762, 462, 32, 0x101824, 0.78)
      .setStrokeStyle(2.5, 0x6ce8ff, 0.95)
      .setInteractive(new Phaser.Geom.Circle(32, 32, 32), Phaser.Geom.Circle.Contains);
    this.touchDashText = this.add
      .text(762, 462, 'РЫВОК', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: PALETTE.uiCyanHex,
        stroke: '#090610',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5);
    this.touchDashCircle.on('pointerdown', () => {
      touchInput.triggerDash();
      this.touchDashCircle.setScale(0.92);
    });
    this.touchDashCircle.on('pointerup', () => this.touchDashCircle.setScale(1));
    this.touchDashCircle.on('pointerout', () => this.touchDashCircle.setScale(1));

    this.touchFlaskCircle = this.add
      .circle(890, 336, 28, 0x0c2018, 0.78)
      .setStrokeStyle(2.5, 0x52e59a, 0.95)
      .setInteractive(new Phaser.Geom.Circle(28, 28, 28), Phaser.Geom.Circle.Contains);
    this.touchFlaskText = this.add
      .text(890, 336, 'ФЛЯГА\n2/2', {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#52e59a',
        stroke: '#090610',
        strokeThickness: 3,
        align: 'center',
      })
      .setOrigin(0.5);
    this.touchFlaskCircle.on('pointerdown', () => {
      touchInput.triggerFlask();
      this.touchFlaskCircle.setScale(0.92);
    });
    this.touchFlaskCircle.on('pointerup', () => this.touchFlaskCircle.setScale(1));
    this.touchFlaskCircle.on('pointerout', () => this.touchFlaskCircle.setScale(1));

    // 3. Top-Center Touch Fullscreen & Pause Buttons flanking timer plaque
    const touchFullscreenBtn = this.add
      .rectangle(404, topY + 18, 32, 30, PALETTE.uiPanelBg, 0.9)
      .setStrokeStyle(1.5, PALETTE.uiGoldBrass, 0.95)
      .setInteractive({ useHandCursor: true });
    const touchFullscreenText = this.add
      .text(404, topY + 18, '⛶', {
        fontFamily: 'monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    touchFullscreenBtn.on('pointerdown', () => {
      try {
        if (this.scale.isFullscreen) {
          this.scale.stopFullscreen();
        } else {
          this.scale.startFullscreen();
        }
      } catch {
        // Ignore on iOS Safari / embedded WebViews that disallow Fullscreen API
      }
    });

    const touchPauseBtn = this.add
      .rectangle(556, topY + 18, 32, 30, PALETTE.uiPanelBg, 0.9)
      .setStrokeStyle(1.5, PALETTE.uiGoldBrass, 0.95)
      .setInteractive({ useHandCursor: true });
    const touchPauseText = this.add
      .text(556, topY + 18, 'II', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: PALETTE.uiParchmentHex,
        stroke: '#090610',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    touchPauseBtn.on('pointerdown', () => {
      touchInput.triggerPause();
    });

    this.touchContainer.add([
      this.joyOuter,
      this.joyKnob,
      this.touchUltCircle,
      this.touchUltText,
      this.touchDashCircle,
      this.touchDashText,
      this.touchFlaskCircle,
      this.touchFlaskText,
      touchFullscreenBtn,
      touchFullscreenText,
      touchPauseBtn,
      touchPauseText,
    ]);

    // Obsidian Reliquary Dungeon Mini-Map (depth 16, hidden until HUD_MINIMAP_INIT_EVENT)
    const minimapY = touchInput.isTouchDevice ? 294 : 456;
    this.minimapContainer = this.add.container(70, minimapY).setDepth(16).setVisible(false);
    const minimapBg = this.add
      .rectangle(0, 0, 104, 104, 0x0a0712, 0.86)
      .setStrokeStyle(1, PALETTE.uiGoldMid, 0.92);
    const minimapFrameGfx = this.add.graphics();
    drawReliquaryFrame(minimapFrameGfx, 0, 0, 104, 104, {
      cornerSize: 7,
      innerRule: false,
    });
    this.minimapStaticGfx = this.add.graphics();
    this.minimapDynamicGfx = this.add.graphics();
    this.minimapContainer.add([
      minimapBg,
      minimapFrameGfx,
      this.minimapStaticGfx,
      this.minimapDynamicGfx,
    ]);
    this.minimapWorldWidth = 0;
    this.minimapWorldHeight = 0;
    this.minimapReady = false;

    this.joystickPointerId = null;
    this.joyOriginX = 114;
    this.joyOriginY = 430;
    this.isPaused = false;

    this.input.on('pointerdown', this.onPointerDownBound);
    this.input.on('pointermove', this.onPointerMoveBound);
    this.input.on('pointerup', this.onPointerUpBound);
    this.input.on('pointerupoutside', this.onPointerUpBound);
    this.input.on('gameout', this.onGameOutBound);

    this.gameScene = this.scene.get('GameScene');
    this.gameScene.events.on(HUD_UPDATE_EVENT, this.onHudUpdateBound);
    this.gameScene.events.on(HUD_BANNER_EVENT, this.onBannerBound);
    this.gameScene.events.on(HUD_BOSS_BANNER_EVENT, this.onBossBannerBound);
    this.gameScene.events.on(HUD_MINIMAP_INIT_EVENT, this.onMinimapInitBound);

    this.bossTargetRatio = 1;
    this.bossGhostRatio = 1;
    this.bossBarActive = false;
    this.bossLastName = '';
    this.bossLastWarning = '';
    this.bossIsRecovering = false;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.gameScene.events.off(HUD_UPDATE_EVENT, this.onHudUpdateBound);
      this.gameScene.events.off(HUD_BANNER_EVENT, this.onBannerBound);
      this.gameScene.events.off(HUD_BOSS_BANNER_EVENT, this.onBossBannerBound);
      this.gameScene.events.off(HUD_MINIMAP_INIT_EVENT, this.onMinimapInitBound);
      this.input.off('pointerdown', this.onPointerDownBound);
      this.input.off('pointermove', this.onPointerMoveBound);
      this.input.off('pointerup', this.onPointerUpBound);
      this.input.off('pointerupoutside', this.onPointerUpBound);
      this.input.off('gameout', this.onGameOutBound);
      if (this.minimapStaticGfx && this.minimapStaticGfx.scene) {
        this.minimapStaticGfx.clear();
      }
      if (this.minimapDynamicGfx && this.minimapDynamicGfx.scene) {
        this.minimapDynamicGfx.clear();
      }
      this.minimapReady = false;
      this.minimapWorldWidth = 0;
      this.minimapWorldHeight = 0;
      this.joystickPointerId = null;
      this.isPaused = false;
      touchInput.resetAll();
      this.bossBarActive = false;
      this.bossIsRecovering = false;
      this.bossLastName = '';
      this.bossLastWarning = '';
    });
  }

  public update(time: number, delta: number): void {
    if (!this.bossBarActive) return;

    if (this.bossGhostRatio > this.bossTargetRatio) {
      const dt = Math.min(0.1, delta / 1000);
      const dropSpeed = Math.max(0.24, (this.bossGhostRatio - this.bossTargetRatio) * 3.4);
      this.bossGhostRatio = Math.max(
        this.bossTargetRatio,
        this.bossGhostRatio - dropSpeed * dt
      );
      this.bossHpGhostFill.setScale(this.bossGhostRatio, 1);
    }

    if (this.bossIsRecovering) {
      const pulse = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(time * 0.016));
      this.bossBg.setStrokeStyle(2.5, 0xffe066, pulse);
    }

    if (this.bossWarningBadge.visible) {
      const warnPulse = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(time * 0.018));
      this.bossWarningBg.setStrokeStyle(1.5, 0xffe066, warnPulse);
    }
  }

  private showBossBanner(message: string, color = '#ff5c7a'): void {
    this.tweens.killTweensOf(this.bossBannerText);
    this.bossBannerText
      .setText(message)
      .setColor(color)
      .setAlpha(1)
      .setScale(0.78);

    this.tweens.add({
      targets: this.bossBannerText,
      scale: 1.04,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: this.bossBannerText,
          scale: 1,
          duration: 120,
          ease: 'Sine.easeOut',
        });
        this.tweens.add({
          targets: this.bossBannerText,
          alpha: 0,
          delay: 2100,
          duration: 550,
        });
      },
    });
  }

  private showBanner(message: string, color = '#ffe066'): void {
    this.tweens.killTweensOf(this.bannerText);
    this.bannerText
      .setText(message)
      .setColor(color)
      .setAlpha(1)
      .setScale(0.85);

    this.tweens.add({
      targets: this.bannerText,
      scale: 1,
      duration: 200,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: this.bannerText,
          alpha: 0,
          delay: 1700,
          duration: 500,
        });
      },
    });
  }

  private refreshSettingLabels(): void {
    const s = userSettings.current;
    this.shakeToggleText.setText(`ТРЯСКА КАМЕРЫ: ${s.screenShake ? 'ВКЛ' : 'ВЫКЛ'}`);
    this.dmgNumToggleText.setText(`ЦИФРЫ УРОНА:   ${s.damageNumbers ? 'ВКЛ' : 'ВЫКЛ'}`);
    this.musicToggleText.setText(`ЭМБИЕНТ СКЛЕПА: ${s.ambientMusic ? 'ВКЛ' : 'ВЫКЛ'}`);
  }

  private applySnapshot(snap: PlayerHudSnapshot): void {
    // XP & level
    const xpRatio = Phaser.Math.Clamp(snap.xp / Math.max(1, snap.xpToNext), 0, 1);
    this.xpBarFill.setScale(xpRatio, 1);
    this.levelText.setText(`${snap.heroName.toUpperCase()}  •  LVL ${snap.level}`);

    // HP & low-HP danger pulse
    const hpRatio = Phaser.Math.Clamp(snap.hp / Math.max(1, snap.maxHp), 0, 1);
    this.hpBarFill.setScale(hpRatio, 1);
    this.hpBarFill.setFillStyle(hpRatio <= 0.3 ? 0xff2a3c : PALETTE.uiCrimson);
    this.hpText.setText(`${snap.hp} / ${snap.maxHp}`);

    if (hpRatio <= 0.3 && snap.hp > 0 && !snap.paused) {
      const pulse = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(this.time.now * 0.009));
      this.lowHpBorder.setAlpha(pulse);
    } else {
      this.lowHpBorder.setAlpha(0);
    }

    // Aim & Dash
    const modeLabel = snap.aimMode === 'manual' ? 'РУЧНОЙ (ЛКМ)' : 'АВТО-ПРИЦЕЛ';
    this.aimModeText.setText(`ПРИЦЕЛ [Q/TAB]: ${modeLabel}`);
    this.aimModeText.setColor(snap.aimMode === 'manual' ? PALETTE.uiCyanHex : PALETTE.uiGoldHex);

    this.dashBarFill.setScale(snap.dashCooldownRatio, 1);
    this.dashBarFill.setFillStyle(snap.dashCooldownRatio >= 1 ? PALETTE.xpCyan : 0x4f4663);
    this.dashLabel.setColor(
      snap.dashCooldownRatio >= 1 ? PALETTE.uiParchmentHex : PALETTE.uiParchmentDimHex
    );

    // Ultimate bar
    const ult = snap.ultimate;
    this.ultBarFill.setScale(ult.isActive ? 1 : ult.cooldownRatio, 1);
    if (ult.isActive) {
      this.ultBarFill.setFillStyle(PALETTE.uiCrimsonBright);
      this.ultLabel.setText(`[E/ПКМ] ${ult.name.toUpperCase()}: АКТИВНО!`).setColor('#ff8fa3');
    } else if (ult.cooldownRatio >= 1) {
      this.ultBarFill.setFillStyle(PALETTE.uiGoldBright);
      this.ultLabel.setText(`[E/ПКМ] ${ult.name.toUpperCase()}: ГОТОВО`).setColor(PALETTE.uiGoldHex);
    } else {
      this.ultBarFill.setFillStyle(PALETTE.uiGoldDark);
      this.ultLabel
        .setText(`[E/ПКМ] ${ult.name.toUpperCase()} (${ult.cooldownLeftSec}с)`)
        .setColor(PALETTE.uiParchmentMutedHex);
    }

    // Timer MM:SS
    const totalSec = Math.floor(snap.elapsedSec);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const secs = String(totalSec % 60).padStart(2, '0');
    this.timerText.setText(`${mins}:${secs}`);

    // Kills & Gold
    this.killsText.setText(`УБИЙСТВА: ${snap.kills}`);
    this.goldText.setText(`ЗОЛОТО:   ${snap.gold}`);

    // Sound
    this.muteText.setText(snap.muted ? '[M] ЗВУК: ВЫКЛ' : '[M] ЗВУК: ВКЛ');
    this.muteText.setColor(snap.muted ? PALETTE.uiParchmentDimHex : PALETTE.uiParchmentMutedHex);

    // Healing Flask widget
    this.flaskText
      .setText(`[F] ФЛЯГА: ${snap.flaskCharges}/${snap.maxFlaskCharges}`)
      .setColor(snap.flaskCharges > 0 ? '#52e59a' : '#8a7d9e');
    if (snap.flaskCharges >= snap.maxFlaskCharges) {
      this.flaskBarFill.setScale(1, 1).setFillStyle(0x9ef58e);
    } else {
      const flaskRatio = Phaser.Math.Clamp(
        snap.flaskKillProgress / Math.max(1, snap.flaskKillsPerCharge),
        0,
        1
      );
      this.flaskBarFill.setScale(flaskRatio, 1).setFillStyle(0x52e59a);
    }

    // Difficulty mode tag
    this.difficultyText
      .setText(`РЕЖИМ: ${snap.difficultyLabel}`)
      .setColor(snap.difficultyColor);

    // Off-screen emerald Healing Shrine pointer
    if (snap.shrine && !snap.shrine.onScreen) {
      const a = snap.shrine.angleFromPlayer;
      const rx = 430;
      const ry = 225;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      const scale = Math.min(
        Math.abs(cos) > 0.001 ? rx / Math.abs(cos) : 9999,
        Math.abs(sin) > 0.001 ? ry / Math.abs(sin) : 9999
      );
      this.shrineOffscreenMarker
        .setVisible(true)
        .setPosition(480 + cos * scale, 270 + sin * scale)
        .setRotation(a);
    } else {
      this.shrineOffscreenMarker.setVisible(false);
    }

    // Boss HUD 2.0 & off-screen directional pointer
    if (snap.boss) {
      const boss: ExtendedBossHudInfo = snap.boss;
      const bossColor = boss.bossColor ?? 0x9c27b0;
      const markerColor = boss.bossColor ?? 0xff3355;
      const fillColor = boss.bossColor ?? 0xff3355;
      const bossRatio = Phaser.Math.Clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);

      this.bossContainer.setVisible(true);

      if (!this.bossBarActive || this.bossLastName !== boss.name) {
        this.bossBarActive = true;
        this.bossLastName = boss.name;
        this.bossGhostRatio = bossRatio;
        this.bossHpGhostFill.setScale(bossRatio, 1);
      } else if (bossRatio > this.bossGhostRatio) {
        this.bossGhostRatio = bossRatio;
        this.bossHpGhostFill.setScale(bossRatio, 1);
      }
      this.bossTargetRatio = bossRatio;

      const phaseTag = boss.phase !== undefined ? ` [Ф${boss.phase}]` : '';
      const isRecovering = boss.isRecovering === true;
      this.bossIsRecovering = isRecovering;

      if (isRecovering) {
        const pulse = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(this.time.now * 0.016));
        this.bossBg.setStrokeStyle(2.5, 0xffe066, pulse);
        this.bossNameText
          .setText(`${boss.name.toUpperCase()}${phaseTag}  (${boss.hp}/${boss.maxHp})  УЯЗВИМ!`)
          .setColor('#ffe066');
      } else {
        this.bossBg.setStrokeStyle(2, bossColor, 0.95);
        this.bossNameText
          .setText(`${boss.name.toUpperCase()}${phaseTag}  (${boss.hp}/${boss.maxHp})`)
          .setColor('#f7d6ff');
      }

      this.bossHpFill.setFillStyle(fillColor, 1).setScale(bossRatio, 1);

      // Pre-allocated vertical phase threshold ticks
      const thresholds = boss.phaseThresholds;
      for (let i = 0; i < this.bossPhaseTicks.length; i++) {
        const tick = this.bossPhaseTicks[i];
        const t = thresholds && i < thresholds.length ? thresholds[i] : undefined;
        if (t !== undefined && t > 0 && t < 1) {
          tick
            .setPosition(-176 + Math.round(352 * t), 9)
            .setAlpha(bossRatio > t ? 0.92 : 0.35)
            .setVisible(true);
        } else {
          tick.setVisible(false);
        }
      }

      // Boss telegraph warning badge directly below HP bar
      const rawWarning = boss.warningLabel?.trim() ?? '';
      if (rawWarning.length > 0) {
        this.bossWarningBadge.setVisible(true);
        if (rawWarning !== this.bossLastWarning) {
          this.bossLastWarning = rawWarning;
          const displayLabel = rawWarning.startsWith('▲') ? rawWarning : `▲ ${rawWarning}`;
          this.bossWarningText.setText(displayLabel);
          const badgeWidth = Math.max(152, Math.ceil(this.bossWarningText.width) + 24);
          this.bossWarningBg.setSize(badgeWidth, 18);
        }
      } else {
        this.bossWarningBadge.setVisible(false);
        this.bossLastWarning = '';
      }

      // Off-screen boss pointer tinted to boss color
      this.bossMarkerBg.setStrokeStyle(2, markerColor, 1);
      this.bossMarkerArrow.setFillStyle(markerColor, 1);

      if (!boss.onScreen) {
        const a = boss.angleFromPlayer;
        const rx = 430;
        const ry = 225;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const scale = Math.min(
          Math.abs(cos) > 0.001 ? rx / Math.abs(cos) : 9999,
          Math.abs(sin) > 0.001 ? ry / Math.abs(sin) : 9999
        );
        this.bossOffscreenMarker
          .setVisible(true)
          .setPosition(480 + cos * scale, 270 + sin * scale)
          .setRotation(a);
      } else {
        this.bossOffscreenMarker.setVisible(false);
      }
    } else {
      this.bossContainer.setVisible(false);
      this.bossWarningBadge.setVisible(false);
      this.bossOffscreenMarker.setVisible(false);
      this.bossBarActive = false;
      this.bossIsRecovering = false;
      this.bossLastName = '';
      this.bossLastWarning = '';
    }

    // Active spells bar
    for (let i = 0; i < this.spellSlots.length; i++) {
      const slot = this.spellSlots[i];
      const item = snap.spells[i];
      if (item) {
        slot.bg.setVisible(true);
        slot.icon.setTexture(item.iconKey).setVisible(true);
        slot.lvlText.setText(`${item.level}`).setVisible(true);
      } else {
        slot.bg.setVisible(false);
        slot.icon.setVisible(false);
        slot.lvlText.setVisible(false);
      }
    }

    // Unified Class Passive status badge
    if (snap.classStatus) {
      this.classBadgeBg
        .setVisible(true)
        .setStrokeStyle(1, snap.classStatus.borderColor, 0.92);
      this.classBadgeText
        .setText(snap.classStatus.text)
        .setColor(snap.classStatus.color)
        .setVisible(true);
    } else {
      this.classBadgeBg.setVisible(false);
      this.classBadgeText.setVisible(false);
    }

    // Live Mini-Map dots (Zero-GC update)
    this.updateMinimapDots(snap);

    // Pause dim & Touch Controls visibility/state
    this.isPaused = snap.paused;
    this.pauseOverlay.setVisible(snap.paused);
    this.controlsStripContainer.setVisible(!touchInput.isTouchDevice);

    const showTouch = touchInput.isTouchDevice && !snap.paused;
    if (!showTouch && this.joystickPointerId !== null) {
      this.resetJoystick(false);
    }
    this.touchContainer.setVisible(showTouch);

    if (showTouch) {
      // ULT button state
      if (ult.isActive) {
        this.touchUltCircle.setStrokeStyle(3, 0xff5c7a, 1).setAlpha(1);
        this.touchUltText.setText('АКТ!').setColor('#ff8fa3');
      } else if (ult.cooldownRatio >= 1) {
        this.touchUltCircle.setStrokeStyle(3, PALETTE.uiGoldBright, 0.95).setAlpha(1);
        this.touchUltText.setText('УЛЬТА').setColor(PALETTE.uiGoldHex);
      } else {
        this.touchUltCircle.setStrokeStyle(3, 0x6e4d94, 0.85).setAlpha(0.78);
        this.touchUltText.setText(`${ult.cooldownLeftSec}с`).setColor(PALETTE.uiParchmentMutedHex);
      }

      // DASH button state
      if (snap.dashCooldownRatio >= 1) {
        this.touchDashCircle.setStrokeStyle(2.5, 0x6ce8ff, 0.95).setAlpha(1);
        this.touchDashText.setColor(PALETTE.uiCyanHex);
      } else {
        this.touchDashCircle.setStrokeStyle(2.5, 0x524470, 0.82).setAlpha(0.72);
        this.touchDashText.setColor(PALETTE.uiParchmentDimHex);
      }

      // FLASK button state
      this.touchFlaskText.setText(`ФЛЯГА\n${snap.flaskCharges}/${snap.maxFlaskCharges}`);
      if (snap.flaskCharges > 0) {
        this.touchFlaskCircle.setStrokeStyle(2.5, 0x52e59a, 0.95).setAlpha(1);
        this.touchFlaskText.setColor('#52e59a');
      } else {
        this.touchFlaskCircle.setStrokeStyle(2.5, 0x4a3b5c, 0.8).setAlpha(0.68);
        this.touchFlaskText.setColor('#8a7d9e');
      }
    }
  }

  private initMinimap(payload: MinimapInitPayload): void {
    if (
      !this.minimapContainer ||
      !this.minimapContainer.scene ||
      !this.minimapStaticGfx ||
      !this.minimapStaticGfx.scene
    ) {
      return;
    }

    const { worldWidth, worldHeight, gridWidth, gridHeight, tiles } = payload;
    if (worldWidth <= 0 || worldHeight <= 0 || gridWidth <= 0 || gridHeight <= 0) {
      return;
    }

    this.minimapWorldWidth = worldWidth;
    this.minimapWorldHeight = worldHeight;
    this.minimapReady = true;

    const mapY = touchInput.isTouchDevice ? 294 : 456;
    this.minimapContainer.setPosition(70, mapY).setVisible(true);

    const innerSize = 96;
    const half = innerSize * 0.5;
    const cellW = innerSize / gridWidth;
    const cellH = innerSize / gridHeight;
    const drawW = Math.max(1, cellW + 0.35);
    const drawH = Math.max(1, cellH + 0.35);

    const g = this.minimapStaticGfx;
    g.clear();

    // Inner obsidian backdrop
    g.fillStyle(0x110c1c, 0.72);
    g.fillRect(-half, -half, innerSize, innerSize);

    // Draw walkable floor tiles once: muted stone-violet edges + brighter room centers
    for (let gy = 0; gy < gridHeight; gy++) {
      const rowOffset = gy * gridWidth;
      for (let gx = 0; gx < gridWidth; gx++) {
        if (tiles[rowOffset + gx] === 0) continue;

        const isInterior =
          gx > 0 &&
          gx < gridWidth - 1 &&
          gy > 0 &&
          gy < gridHeight - 1 &&
          tiles[rowOffset + gx - 1] > 0 &&
          tiles[rowOffset + gx + 1] > 0 &&
          tiles[rowOffset - gridWidth + gx] > 0 &&
          tiles[rowOffset + gridWidth + gx] > 0;

        g.fillStyle(isInterior ? 0x45385e : 0x362c4a, isInterior ? 0.95 : 0.9);
        g.fillRect(-half + gx * cellW, -half + gy * cellH, drawW, drawH);
      }
    }

    // Subtle inner antique hairline
    g.lineStyle(1, PALETTE.uiGoldDark, 0.48);
    g.strokeRect(-half, -half, innerSize, innerSize);

    if (this.minimapDynamicGfx && this.minimapDynamicGfx.scene) {
      this.minimapDynamicGfx.clear();
    }
  }

  private updateMinimapDots(snap: PlayerHudSnapshot): void {
    if (
      !this.minimapReady ||
      this.minimapWorldWidth <= 0 ||
      this.minimapWorldHeight <= 0 ||
      !this.minimapContainer ||
      !this.minimapContainer.scene ||
      !this.minimapDynamicGfx ||
      !this.minimapDynamicGfx.scene
    ) {
      return;
    }

    this.minimapContainer.setPosition(70, touchInput.isTouchDevice ? 294 : 456);

    const g = this.minimapDynamicGfx;
    g.clear();

    const invW = 96 / this.minimapWorldWidth;
    const invH = 96 / this.minimapWorldHeight;
    const now = this.time.now;

    // Active Healing Shrine: pulsing emerald dot (r = 3.2, 0x52e59a)
    const shrine: ExtendedShrineHudInfo | null = snap.shrine;
    if (shrine && typeof shrine.x === 'number' && typeof shrine.y === 'number') {
      const sx = Phaser.Math.Clamp(shrine.x * invW - 48, -45, 45);
      const sy = Phaser.Math.Clamp(shrine.y * invH - 48, -45, 45);
      const shrinePulse = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(now * 0.008));
      g.fillStyle(0x52e59a, 0.28 * shrinePulse);
      g.fillCircle(sx, sy, 5.2);
      g.fillStyle(0x52e59a, shrinePulse);
      g.fillCircle(sx, sy, 3.2);
    }

    // Active Boss: pulsing crimson/boss-colored dot (r = 4, 1px #ffe066 ring)
    const boss: ExtendedBossHudInfo | null = snap.boss;
    if (boss && typeof boss.x === 'number' && typeof boss.y === 'number') {
      const bx = Phaser.Math.Clamp(boss.x * invW - 48, -44, 44);
      const by = Phaser.Math.Clamp(boss.y * invH - 48, -44, 44);
      const bossColor = boss.bossColor ?? 0xff2950;
      const bossPulse = 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(now * 0.011));
      g.fillStyle(bossColor, bossPulse);
      g.fillCircle(bx, by, 4);
      g.lineStyle(1, 0xffe066, bossPulse);
      g.strokeCircle(bx, by, 4.5);
    }

    // Player: crisp cyan-ivory dot (r = 3, 0x7cf0ff, 1px #ffffff core)
    const px = Phaser.Math.Clamp(snap.playerX * invW - 48, -45, 45);
    const py = Phaser.Math.Clamp(snap.playerY * invH - 48, -45, 45);
    g.fillStyle(0x7cf0ff, 1);
    g.fillCircle(px, py, 3);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(px, py, 1.2);
  }

  private handleJoystickDown(pointer: Phaser.Input.Pointer): void {
    if (!touchInput.isTouchDevice || this.isPaused || this.joystickPointerId !== null) return;
    if (pointer.x >= 430 || pointer.y <= 165) return;

    this.joystickPointerId = pointer.id;
    this.joyOriginX = Phaser.Math.Clamp(pointer.x, 76, 360);
    this.joyOriginY = Phaser.Math.Clamp(pointer.y, 220, 476);

    this.tweens.killTweensOf([this.joyOuter, this.joyKnob]);
    this.joyOuter.setPosition(this.joyOriginX, this.joyOriginY).setAlpha(0.9);
    this.joyKnob.setPosition(this.joyOriginX, this.joyOriginY).setAlpha(0.9);
  }

  private handleJoystickMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.joystickPointerId) return;

    const dx = pointer.x - this.joyOriginX;
    const dy = pointer.y - this.joyOriginY;
    const maxR = 46;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const clampedDx = dx * scale;
    const clampedDy = dy * scale;

    this.joyKnob.setPosition(this.joyOriginX + clampedDx, this.joyOriginY + clampedDy);
    touchInput.setMoveVector(clampedDx / maxR, clampedDy / maxR);
  }

  private handleJoystickUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.joystickPointerId) return;
    this.resetJoystick(true);
  }

  private resetJoystick(animate: boolean): void {
    this.joystickPointerId = null;
    this.joyOriginX = 114;
    this.joyOriginY = 430;
    touchInput.resetMove();

    if (!this.joyOuter || !this.joyOuter.scene || !this.joyKnob || !this.joyKnob.scene) return;
    this.tweens.killTweensOf([this.joyOuter, this.joyKnob]);

    if (animate) {
      this.tweens.add({
        targets: [this.joyOuter, this.joyKnob],
        x: 114,
        y: 430,
        alpha: 0.42,
        duration: 120,
        ease: 'Sine.easeOut',
      });
    } else {
      this.joyOuter.setPosition(114, 430).setAlpha(0.42);
      this.joyKnob.setPosition(114, 430).setAlpha(0.42);
    }
  }
}
