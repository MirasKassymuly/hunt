import Phaser from 'phaser';
import { generateAllTextures } from '../assets/PixelSprites';

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  public create(): void {
    generateAllTextures(this);

    const animDefs: Array<{ key: string; frames: string[]; frameRate: number }> = [
      { key: 'mage_walk', frames: ['mage_0', 'mage_1'], frameRate: 7 },
      { key: 'knight_walk', frames: ['knight_0', 'knight_1'], frameRate: 7 },
      { key: 'ranger_walk', frames: ['ranger_0', 'ranger_1'], frameRate: 8 },
      { key: 'vampire_walk', frames: ['vampire_0', 'vampire_1'], frameRate: 8 },
      { key: 'necromancer_walk', frames: ['necromancer_0', 'necromancer_1'], frameRate: 7 },
      { key: 'skeleton_minion_walk', frames: ['skeleton_minion_0', 'skeleton_minion_1'], frameRate: 8 },
      { key: 'alchemist_walk', frames: ['alchemist_0', 'alchemist_1'], frameRate: 7 },
      { key: 'torch_burn', frames: ['torch_0', 'torch_1'], frameRate: 6 },
      { key: 'slime_move', frames: ['slime_0', 'slime_1'], frameRate: 4 },
      { key: 'rabbit_move', frames: ['rabbit_0', 'rabbit_1'], frameRate: 9 },
      { key: 'llama_move', frames: ['llama_0', 'llama_1'], frameRate: 5 },
      { key: 'skeleton_hand_move', frames: ['skeleton_hand_0', 'skeleton_hand_1'], frameRate: 4 },
      { key: 'bell_warden_move', frames: ['bell_warden_0', 'bell_warden_1'], frameRate: 5 },
      { key: 'crimson_stag_move', frames: ['crimson_stag_0', 'crimson_stag_1'], frameRate: 7 },
      { key: 'bloat_toad_move', frames: ['bloat_toad_0', 'bloat_toad_1'], frameRate: 5 },
      { key: 'crypt_golem_move', frames: ['crypt_golem_0', 'crypt_golem_1'], frameRate: 4 },
      { key: 'veil_wraith_move', frames: ['veil_wraith_0', 'veil_wraith_1'], frameRate: 7 },
      { key: 'cult_goat_move', frames: ['cult_goat_0', 'cult_goat_1'], frameRate: 5 },
      { key: 'gold_coin_spin', frames: ['gold_coin_0', 'gold_coin_1'], frameRate: 6 },
    ];

    for (const def of animDefs) {
      if (!this.anims.exists(def.key)) {
        this.anims.create({
          key: def.key,
          frames: def.frames.map((k) => ({ key: k })),
          frameRate: def.frameRate,
          repeat: -1,
        });
      }
    }

    this.scene.start('MenuScene');
  }
}
