import Phaser from 'phaser';
import { PALETTE } from './config/Palette';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { LevelUpScene } from './scenes/LevelUpScene';
import { GameOverScene } from './scenes/GameOverScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: 960,
  height: 540,
  backgroundColor: PALETTE.bgHex,
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    expandParent: true,
  },
  input: {
    activePointers: 4,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 0 },
      debug: false,
    },
  },
  scene: [BootScene, MenuScene, GameScene, HudScene, LevelUpScene, GameOverScene],
};

const game = new Phaser.Game(config);

const refreshScale = (): void => {
  const container = document.getElementById('game-container');
  if (container && window.visualViewport) {
    container.style.width = `${Math.round(window.visualViewport.width)}px`;
    container.style.height = `${Math.round(window.visualViewport.height)}px`;
  }
  game.scale.refresh();
};

window.addEventListener('resize', refreshScale);
window.addEventListener('orientationchange', () => {
  refreshScale();
  window.setTimeout(refreshScale, 200);
  window.setTimeout(refreshScale, 500);
});
window.visualViewport?.addEventListener('resize', refreshScale);
