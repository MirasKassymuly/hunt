import Phaser from 'phaser';
import type { PlayerHudSnapshot } from '../entities/Player';
import { userSettings } from '../state/Settings';
import { soundFX } from '../assets/SoundFX';

export const HUD_UPDATE_EVENT = 'hud:update';
export const HUD_TOGGLE_MUTE_EVENT = 'hud:toggle-mute';
export const HUD_BANNER_EVENT = 'hud:banner';
export const HUD_RETURN_MENU_EVENT = 'hud:return-menu';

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

  private bossContainer!: Phaser.GameObjects.Container;
  private bossNameText!: Phaser.GameObjects.Text;
  private bossHpFill!: Phaser.GameObjects.Rectangle;
  private bossOffscreenMarker!: Phaser.GameObjects.Container;
  private lowHpBorder!: Phaser.GameObjects.Rectangle;

  private bannerText!: Phaser.GameObjects.Text;
  private pauseOverlay!: Phaser.GameObjects.Container;
  private shakeToggleText!: Phaser.GameObjects.Text;
  private dmgNumToggleText!: Phaser.GameObjects.Text;
  private musicToggleText!: Phaser.GameObjects.Text;
  private spellSlots: Array<{
    bg: Phaser.GameObjects.Rectangle;
    icon: Phaser.GameObjects.Image;
    lvlText: Phaser.GameObjects.Text;
  }> = [];

  private gameScene!: Phaser.Scene;
  private readonly onHudUpdateBound = (snap: PlayerHudSnapshot) => this.applySnapshot(snap);
  private readonly onBannerBound = (msg: string, color?: string) => this.showBanner(msg, color);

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
    const markerBg = this.add
      .circle(0, 0, 14, 0x240b18, 0.92)
      .setStrokeStyle(2, 0xff3355, 1);
    const markerArrow = this.add.triangle(4, 0, -6, -6, -6, 6, 7, 0, 0xff5c7a);
    this.bossOffscreenMarker.add([markerBg, markerArrow]);

    // Full-width XP bar at top edge
    this.add.rectangle(480, 6, 960, 12, 0x100c1a, 0.92).setDepth(15);
    this.xpBarFill = this.add
      .rectangle(0, 6, 960, 8, 0x4cc9f0)
      .setOrigin(0, 0.5)
      .setScale(0, 1)
      .setDepth(16);

    const padX = 18;
    const topY = 22;

    // Top-left combat status panel
    this.add
      .rectangle(padX + 118, topY + 66, 240, 134, 0x0b0912, 0.74)
      .setStrokeStyle(1, 0x3b3154, 0.9)
      .setDepth(10);

    this.levelText = this.add
      .text(padX + 8, topY + 5, 'HUNT  •  LVL 1', {
        fontFamily: 'monospace',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#f0e6ff',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setDepth(11);

    // HP Bar
    this.add
      .rectangle(padX + 118, topY + 34, 218, 14, 0x241019)
      .setStrokeStyle(1, 0x6b2838)
      .setDepth(11);

    this.hpBarFill = this.add
      .rectangle(padX + 10, topY + 34, 216, 12, 0xe63946)
      .setOrigin(0, 0.5)
      .setDepth(12);

    this.hpText = this.add
      .text(padX + 118, topY + 34, '100 / 100', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#08060d',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(13);

    // Aim mode indicator
    this.aimModeText = this.add
      .text(padX + 8, topY + 50, 'ПРИЦЕЛ [Q/TAB]: РУЧНОЙ', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#7cf0ff',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setDepth(11);

    // Dash cooldown bar
    this.dashLabel = this.add
      .text(padX + 8, topY + 67, 'РЫВОК [SPACE]', {
        fontFamily: 'monospace',
        fontSize: '10px',
        color: '#d4c9eb',
        stroke: '#08060d',
        strokeThickness: 2,
      })
      .setDepth(11);

    this.add
      .rectangle(padX + 118, topY + 86, 218, 8, 0x181326)
      .setStrokeStyle(1, 0x524470)
      .setDepth(11);

    this.dashBarFill = this.add
      .rectangle(padX + 10, topY + 86, 216, 6, 0x6ce8ff)
      .setOrigin(0, 0.5)
      .setDepth(12);

    // Ultimate cooldown bar ([E / ПКМ])
    this.ultLabel = this.add
      .text(padX + 8, topY + 98, 'УЛЬТА [E/ПКМ]: ГОТОВО', {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#ffe066',
        stroke: '#08060d',
        strokeThickness: 2,
      })
      .setDepth(11);

    this.add
      .rectangle(padX + 118, topY + 118, 218, 9, 0x1b1226)
      .setStrokeStyle(1, 0x6e4d94)
      .setDepth(11);

    this.ultBarFill = this.add
      .rectangle(padX + 10, topY + 118, 216, 7, 0xffd166)
      .setOrigin(0, 0.5)
      .setDepth(12);

    // Active Spells hotbar below top-left panel (up to 5 spells)
    this.spellSlots = [];
    for (let i = 0; i < 5; i++) {
      const sx = padX + 20 + i * 44;
      const sy = topY + 156;
      const bg = this.add
        .rectangle(sx, sy, 38, 38, 0x0b0912, 0.76)
        .setStrokeStyle(1, 0x4b3f6b, 0.9)
        .setDepth(10)
        .setVisible(false);
      const icon = this.add.image(sx, sy - 2, 'icon_arcane_bolt').setScale(0.72).setDepth(11).setVisible(false);
      const lvlText = this.add
        .text(sx + 16, sy + 15, '1', {
          fontFamily: 'monospace',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffe066',
          stroke: '#08060d',
          strokeThickness: 2,
        })
        .setOrigin(1, 1)
        .setDepth(12)
        .setVisible(false);
      this.spellSlots.push({ bg, icon, lvlText });
    }

    // Unified live Class Passive status badge (shown for all 6 classes)
    this.classBadgeBg = this.add
      .rectangle(padX + 110, topY + 194, 218, 22, 0x130e21, 0.86)
      .setStrokeStyle(1, 0x6ce8ff, 0.9)
      .setDepth(10)
      .setVisible(false);
    this.classBadgeText = this.add
      .text(padX + 110, topY + 194, '', {
        fontFamily: 'monospace',
        fontSize: '10px',
        fontStyle: 'bold',
        color: '#f0e6ff',
      })
      .setOrigin(0.5)
      .setDepth(11)
      .setVisible(false);

    // Top-center survival timer
    this.add
      .rectangle(480, topY + 18, 108, 30, 0x0b0912, 0.74)
      .setStrokeStyle(1, 0x3b3154, 0.9)
      .setDepth(10);

    this.timerText = this.add
      .text(480, topY + 18, '00:00', {
        fontFamily: 'monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f5ecff',
        stroke: '#08060d',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(11);

    // Boss HP Bar (hidden until an elite boss spawns)
    this.bossContainer = this.add.container(480, topY + 56).setDepth(14).setVisible(false);
    const bossBg = this.add
      .rectangle(0, 0, 320, 30, 0x12081a, 0.85)
      .setStrokeStyle(1, 0x9c27b0, 0.95);
    this.bossNameText = this.add
      .text(0, -8, 'ОГРОМНАЯ РУКА СКЕЛЕТА', {
        fontFamily: 'monospace',
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#f7d6ff',
        stroke: '#08060d',
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    const bossBarBg = this.add.rectangle(0, 7, 296, 8, 0x26101c).setStrokeStyle(1, 0x732033);
    this.bossHpFill = this.add
      .rectangle(-147, 7, 294, 6, 0xff3355)
      .setOrigin(0, 0.5);
    this.bossContainer.add([bossBg, this.bossNameText, bossBarBg, this.bossHpFill]);

    // Top-right stats & audio button
    this.add
      .rectangle(960 - padX - 88, topY + 34, 176, 68, 0x0b0912, 0.74)
      .setStrokeStyle(1, 0x3b3154, 0.9)
      .setDepth(10);

    this.killsText = this.add
      .text(960 - padX - 166, topY + 8, 'УБИЙСТВА: 0', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#f0e6ff',
        stroke: '#08060d',
        strokeThickness: 2,
      })
      .setDepth(11);

    this.goldText = this.add
      .text(960 - padX - 166, topY + 26, 'ЗОЛОТО:   0', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#ffd166',
        stroke: '#08060d',
        strokeThickness: 2,
      })
      .setDepth(11);

    const muteBtn = this.add
      .rectangle(960 - padX - 88, topY + 54, 160, 20, 0x1a1529, 0.9)
      .setStrokeStyle(1, 0x4b3f6b)
      .setDepth(11)
      .setInteractive({ useHandCursor: true });

    this.muteText = this.add
      .text(960 - padX - 88, topY + 54, '[M] ЗВУК: ВКЛ', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#d4c9eb',
      })
      .setOrigin(0.5)
      .setDepth(12);

    muteBtn.on('pointerdown', () => {
      this.gameScene.events.emit(HUD_TOGGLE_MUTE_EVENT);
    });

    // Event banner (Boss spawn / Level up)
    this.bannerText = this.add
      .text(480, 142, '', {
        fontFamily: 'monospace',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffe066',
        stroke: '#08060d',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(25)
      .setAlpha(0);

    // Pause overlay with live settings toggles
    this.pauseOverlay = this.add.container(480, 270).setDepth(30).setVisible(false);
    const pauseDim = this.add.rectangle(0, 0, 960, 540, 0x05030a, 0.72);
    const pauseCard = this.add
      .rectangle(0, 0, 340, 286, 0x130e1f, 0.96)
      .setStrokeStyle(2, 0x4b3f6b);
    const pauseTitle = this.add
      .text(0, -108, 'ПАУЗА', {
        fontFamily: 'monospace',
        fontSize: '28px',
        fontStyle: 'bold',
        color: '#f5ecff',
        stroke: '#08060d',
        strokeThickness: 5,
      })
      .setOrigin(0.5);
    const pauseHint = this.add
      .text(0, -76, 'Нажми ESC или P, чтобы продолжить', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#a99cc4',
      })
      .setOrigin(0.5);

    const makeToggleRow = (
      y: number,
      onClick: () => void
    ): [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Text] => {
      const btn = this.add
        .rectangle(0, y, 276, 30, 0x1d162e)
        .setStrokeStyle(1, 0x4b3f6b)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(0, y, '', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#e5dcfa',
        })
        .setOrigin(0.5);
      btn.on('pointerdown', () => {
        onClick();
        soundFX.play('toggle');
        this.refreshSettingLabels();
      });
      return [btn, label];
    };

    const [shakeBtn, shakeLbl] = makeToggleRow(-34, () => userSettings.toggleScreenShake());
    const [dmgBtn, dmgLbl] = makeToggleRow(4, () => userSettings.toggleDamageNumbers());
    const [musicBtn, musicLbl] = makeToggleRow(42, () => userSettings.toggleAmbientMusic());
    this.shakeToggleText = shakeLbl;
    this.dmgNumToggleText = dmgLbl;
    this.musicToggleText = musicLbl;
    this.refreshSettingLabels();

    const menuBtn = this.add
      .rectangle(0, 98, 276, 36, 0x2c2045)
      .setStrokeStyle(1, 0xffd166)
      .setInteractive({ useHandCursor: true });
    const menuBtnText = this.add
      .text(0, 98, 'ЗАВЕРШИТЬ ЗАБЕГ (С ДОБЫЧЕЙ)', {
        fontFamily: 'monospace',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#ffe066',
      })
      .setOrigin(0.5);
    menuBtn.on('pointerover', () => {
      menuBtn.setFillStyle(0x412f66);
      menuBtnText.setColor('#ffffff');
    });
    menuBtn.on('pointerout', () => {
      menuBtn.setFillStyle(0x2c2045);
      menuBtnText.setColor('#ffe066');
    });
    menuBtn.on('pointerdown', () => {
      soundFX.play('cardPick');
      this.gameScene.events.emit(HUD_RETURN_MENU_EVENT);
    });
    this.pauseOverlay.add([
      pauseDim,
      pauseCard,
      pauseTitle,
      pauseHint,
      shakeBtn,
      shakeLbl,
      dmgBtn,
      dmgLbl,
      musicBtn,
      musicLbl,
      menuBtn,
      menuBtnText,
    ]);

    // Bottom control hints
    this.add
      .rectangle(480, 522, 760, 22, 0x0b0912, 0.66)
      .setStrokeStyle(1, 0x2e2642, 0.8)
      .setDepth(10);

    this.add
      .text(
        480,
        522,
        'WASD: бег | ЛКМ: атака | E/ПКМ: УЛЬТА | Q/Tab: авто-прицел | Space: рывок | Esc: пауза | M: звук',
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#ada0c7',
        }
      )
      .setOrigin(0.5)
      .setDepth(11);

    this.gameScene = this.scene.get('GameScene');
    this.gameScene.events.on(HUD_UPDATE_EVENT, this.onHudUpdateBound);
    this.gameScene.events.on(HUD_BANNER_EVENT, this.onBannerBound);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.gameScene.events.off(HUD_UPDATE_EVENT, this.onHudUpdateBound);
      this.gameScene.events.off(HUD_BANNER_EVENT, this.onBannerBound);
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
    this.hpBarFill.setFillStyle(hpRatio <= 0.3 ? 0xff2a3c : 0xe63946);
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
    this.aimModeText.setColor(snap.aimMode === 'manual' ? '#7cf0ff' : '#ffd166');

    this.dashBarFill.setScale(snap.dashCooldownRatio, 1);
    this.dashBarFill.setFillStyle(snap.dashCooldownRatio >= 1 ? 0x6ce8ff : 0x5c5175);
    this.dashLabel.setColor(snap.dashCooldownRatio >= 1 ? '#f0e6ff' : '#85789e');

    // Ultimate bar
    const ult = snap.ultimate;
    this.ultBarFill.setScale(ult.isActive ? 1 : ult.cooldownRatio, 1);
    if (ult.isActive) {
      this.ultBarFill.setFillStyle(0xff5c7a);
      this.ultLabel.setText(`[E/ПКМ] ${ult.name.toUpperCase()}: АКТИВНО!`).setColor('#ff8fa3');
    } else if (ult.cooldownRatio >= 1) {
      this.ultBarFill.setFillStyle(0xffd166);
      this.ultLabel.setText(`[E/ПКМ] ${ult.name.toUpperCase()}: ГОТОВО`).setColor('#ffe066');
    } else {
      this.ultBarFill.setFillStyle(0x6e4d94);
      this.ultLabel
        .setText(`[E/ПКМ] ${ult.name.toUpperCase()} (${ult.cooldownLeftSec}с)`)
        .setColor('#a99cc4');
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
    this.muteText.setColor(snap.muted ? '#85789e' : '#d4c9eb');

    // Boss HP Bar & off-screen directional pointer
    if (snap.boss) {
      this.bossContainer.setVisible(true);
      this.bossNameText.setText(`${snap.boss.name.toUpperCase()}  (${snap.boss.hp}/${snap.boss.maxHp})`);
      const bossRatio = Phaser.Math.Clamp(snap.boss.hp / Math.max(1, snap.boss.maxHp), 0, 1);
      this.bossHpFill.setScale(bossRatio, 1);

      if (!snap.boss.onScreen) {
        const a = snap.boss.angleFromPlayer;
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
      this.bossOffscreenMarker.setVisible(false);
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

    // Pause dim
    this.pauseOverlay.setVisible(snap.paused);
  }
}
