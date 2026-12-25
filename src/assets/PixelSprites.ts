import Phaser from 'phaser';
import { PALETTE } from '../config/Palette';

type PaletteMap = Record<string, string>;

function drawPixelGrid(
  scene: Phaser.Scene,
  key: string,
  grid: string[],
  palette: PaletteMap,
  pixelSize = 2
): void {
  if (scene.textures.exists(key)) return;
  const rows = grid.length;
  const cols = grid[0].length;
  const canvasTex = scene.textures.createCanvas(key, cols * pixelSize, rows * pixelSize);
  if (!canvasTex) return;
  const ctx = canvasTex.getContext();
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < rows; y++) {
    const row = grid[y];
    for (let x = 0; x < cols; x++) {
      const color = palette[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * pixelSize, y * pixelSize, pixelSize, pixelSize);
    }
  }
  canvasTex.refresh();
}

function createEllipseTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  color: string
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) return;
  const ctx = tex.getContext();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(width / 2, height / 2, width / 2 - 1, height / 2 - 1, 0, 0, Math.PI * 2);
  ctx.fill();
  tex.refresh();
}

export function generateAllTextures(scene: Phaser.Scene): void {
  // Contact shadows
  createEllipseTexture(scene, 'shadow_small', 24, 10, 'rgba(6, 4, 12, 0.52)');
  createEllipseTexture(scene, 'shadow_large', 46, 16, 'rgba(6, 4, 12, 0.58)');
  createEllipseTexture(scene, 'shadow_boss', 64, 22, 'rgba(18, 4, 24, 0.68)');

  generateHeroAndEnvironment(scene);
  generateStage2EnemiesAndLoot(scene);
  generateStage3SpellsAndIcons(scene);
}

function generateHeroAndEnvironment(scene: Phaser.Scene): void {
  const magePalette: PaletteMap = {
    h: PALETTE.mageHoodDark,
    H: PALETTE.mageHoodMid,
    l: PALETTE.mageHoodLight,
    f: PALETTE.mageFace,
    e: PALETTE.mageEye,
    r: PALETTE.mageRobeDark,
    R: PALETTE.mageRobeMid,
    g: PALETTE.mageGold,
    s: PALETTE.mageStaff,
    c: PALETTE.arcaneCore,
    w: PALETTE.arcaneHot,
    b: PALETTE.mageBoot,
  };

  const mageFrame0 = [
    '......hhhh......',
    '....hhHHHHhh....',
    '...hHHllllHHh...',
    '...hHffffffHh...',
    '...hHfeffefHh...',
    '....hffffffh.cw.',
    '....hRggggRhcwc.',
    '...hRRggggRRhsh.',
    '..hRRRrrrrRRhsh.',
    '..hRRrrrrrrRhsh.',
    '..hRrRRRRRRrhsh.',
    '...hRRRRRRRh.sh.',
    '...hrrRRRRrh.sh.',
    '....hbb..bbh.sh.',
    '....hbb..bbh....',
    '................',
  ];

  const mageFrame1 = [
    '................',
    '......hhhh......',
    '....hhHHHHhh....',
    '...hHHllllHHh...',
    '...hHffffffHh...',
    '...hHfeffefHh...',
    '....hffffffh.cw.',
    '....hRggggRhcwc.',
    '...hRRggggRRhsh.',
    '..hRRRrrrrRRhsh.',
    '..hRRrrrrrrRhsh.',
    '..hRrRRRRRRrhsh.',
    '...hRRRRRRRh.sh.',
    '...hbb....bbhsh.',
    '....hb....bh....',
    '................',
  ];

  drawPixelGrid(scene, 'mage_0', mageFrame0, magePalette, 2);
  drawPixelGrid(scene, 'mage_1', mageFrame1, magePalette, 2);

  // Dark Knight hero class (16x16 -> 32x32)
  const knightPalette: PaletteMap = {
    o: '#120f1a', // dark outline
    a: '#4b5066', // dark steel armor
    l: '#7c84a3', // steel highlight
    s: '#cfd6eb', // bright blade silver
    w: '#ffffff', // blade glint
    r: '#c92a3e', // crimson plume & cape
    R: '#ff4d6d', // glowing crimson visor
    g: '#d9a441', // gold trim
    b: '#231f2e', // boots
  };

  const knightFrame0 = [
    '.....rrr........',
    '....rrRrr.......',
    '....oaaao....sw.',
    '...oaallao..sws.',
    '...oaRRaao..sso.',
    '...oaaaaao.sso..',
    '..rraaggaaoso...',
    '.rrraallaaogo...',
    '.rroaallaaogo...',
    '.rroaaggaao.....',
    '..roaaaaao......',
    '...oaalao.......',
    '...oabbao.......',
    '...obb.bbo......',
    '...obb.bbo......',
    '................',
  ];

  const knightFrame1 = [
    '................',
    '.....rrr........',
    '....rrRrr.......',
    '....oaaao....sw.',
    '...oaallao..sws.',
    '...oaRRaao..sso.',
    '...oaaaaao.sso..',
    '..rraaggaaoso...',
    '.rrraallaaogo...',
    '.rroaallaaogo...',
    '.rroaaggaao.....',
    '..roaaaaao......',
    '...oaalao.......',
    '..obb...bbo.....',
    '...ob...bo......',
    '................',
  ];

  drawPixelGrid(scene, 'knight_0', knightFrame0, knightPalette, 2);
  drawPixelGrid(scene, 'knight_1', knightFrame1, knightPalette, 2);

  // Ranger (Следопыт) hero class (16x16 -> 32x32)
  const rangerPalette: PaletteMap = {
    o: '#111a14', // dark outline
    h: '#1f4d2e', // forest hood dark
    H: '#2f7a44', // forest hood/cloak
    l: '#52b865', // cloak highlight
    f: '#101412', // shadowed face
    e: '#94ff82', // sharp hunter eyes
    c: '#5c3c24', // leather armor
    g: '#e5b24c', // gold buckle
    w: '#8a5a36', // bow wood
    s: '#a6ff96', // glowing arrow tip
    b: '#2b1e16', // boots
  };

  const rangerFrame0 = [
    '.....hhhhh......',
    '....hHHHHHh.....',
    '...hHHlllHHh..w.',
    '...hHfffffHh.ws.',
    '...hHfeffeHh.w..',
    '....hfffffh..w..',
    '...hHccgccHh.ws.',
    '..hHHccgccHHhw..',
    '..hHHcccccHHhw..',
    '..hHhcccccHh.w..',
    '...hHhhhhhH.....',
    '...hHbbbbbH.....',
    '....hbb.bbh.....',
    '....hbb.bbh.....',
    '....hoo.ooh.....',
    '................',
  ];

  const rangerFrame1 = [
    '................',
    '.....hhhhh......',
    '....hHHHHHh.....',
    '...hHHlllHHh..w.',
    '...hHfffffHh.ws.',
    '...hHfeffeHh.w..',
    '....hfffffh..w..',
    '...hHccgccHh.ws.',
    '..hHHccgccHHhw..',
    '..hHHcccccHHhw..',
    '..hHhcccccHh.w..',
    '...hHhhhhhH.....',
    '...hbb...bbh....',
    '...hbb...bbh....',
    '....ho...oh.....',
    '................',
  ];

  drawPixelGrid(scene, 'ranger_0', rangerFrame0, rangerPalette, 2);
  drawPixelGrid(scene, 'ranger_1', rangerFrame1, rangerPalette, 2);

  // Ranger piercing arrow (14x6 -> 28x12)
  drawPixelGrid(
    scene,
    'ranger_arrow',
    [
      '.gg........s..',
      '..gg......sss.',
      'gwwwwwwwwwwssw',
      'gwwwwwwwwwwssw',
      '..gg......sss.',
      '.gg........s..',
    ],
    {
      g: '#52b865',
      w: '#d9c2a3',
      s: '#a6ff96',
    },
    2
  );

  // Vampire (Вампир) hero class (16x16 -> 32x32)
  const vampirePalette: PaletteMap = {
    o: '#140912', // outline
    k: '#1f1526', // black hair & tunic
    p: '#d8cfe0', // pale skin
    e: '#ff2442', // crimson eyes
    w: '#ffffff', // fangs / shirt
    c: '#7a1224', // dark crimson cloak
    r: '#c91e3a', // bright red collar/trim
    g: '#ffd166', // gold brooch
    b: '#1a111f', // boots
  };

  const vampireFrame0 = [
    '....okkkko......',
    '...okkkkkko.....',
    '..rokppppkor....',
    '..rokpeepkor....',
    '..rrokppkorr....',
    '..rrropporrr....',
    '..ccrkwwkrcc....',
    '.cccrkggkrccc...',
    '.ccckkkkkkccc...',
    '.ccckrkkkrccc...',
    '..cckkkkkkcc....',
    '...ckkkkkkc.....',
    '...okboobko.....',
    '...obboobbo.....',
    '...ooo..ooo.....',
    '................',
  ];

  const vampireFrame1 = [
    '................',
    '....okkkko......',
    '...okkkkkko.....',
    '..rokppppkor....',
    '..rokpeepkor....',
    '..rrokppkorr....',
    '..rrropporrr....',
    '..ccrkwwkrcc....',
    '.cccrkggkrccc...',
    '.ccckkkkkkccc...',
    '.ccckrkkkrccc...',
    '..cckkkkkkcc....',
    '..okbo..obko....',
    '..obbo..obbo....',
    '...oo....oo.....',
    '................',
  ];

  drawPixelGrid(scene, 'vampire_0', vampireFrame0, vampirePalette, 2);
  drawPixelGrid(scene, 'vampire_1', vampireFrame1, vampirePalette, 2);

  // Vampire scarlet throwing dagger (12x6 -> 24x12)
  drawPixelGrid(
    scene,
    'blood_dagger',
    [
      '...g........',
      '..ggssrr....',
      'ooggssssrrrr',
      'ooggssssrrww',
      '..ggssrr....',
      '...g........',
    ],
    {
      o: '#1f0c14',
      g: '#ffd166',
      s: '#d8dce8',
      r: '#ff2a4b',
      w: '#ffffff',
    },
    2
  );

  // Mini bat for Vampire Blood Swarm ultimate (10x6 -> 20x12)
  drawPixelGrid(
    scene,
    'bat_swarm_mini',
    [
      'o........o',
      'oo..oo..oo',
      'oooorroooo',
      '.ooorrooo.',
      '..oo..oo..',
      '..........',
    ],
    {
      o: '#2b0914',
      r: '#ff2a4b',
    },
    2
  );

  // Necromancer (Некромант) hero class (16x16 -> 32x32)
  const necroPalette: PaletteMap = {
    o: '#120a1c', // dark outline
    h: '#25143b', // dark hood
    H: '#44226b', // purple cloak
    l: '#7b3eb8', // cloak highlight
    b: '#e8e0cf', // skull mask bone
    e: '#df73ff', // glowing necrotic eyes
    g: '#c77dff', // staff crystal
    s: '#a69986', // bone staff
    d: '#191024', // dark robes
  };

  const necroFrame0 = [
    '.....hhhhh......',
    '....hHHHHHh.....',
    '...hHHlllHHh.gg.',
    '...hHbbbbbHhgeeg',
    '...hHbebebHh.gg.',
    '....hbbbbbhh.ss.',
    '...hHHdddHHh.ss.',
    '..hHHHdddHHhhss.',
    '..hHHdHHHdHh.ss.',
    '..hHHdHHHdHh.ss.',
    '...hHHdddHHh.ss.',
    '...hHdddddHh.ss.',
    '....hdd.ddh..ss.',
    '....hdd.ddh.....',
    '....hoo.ooh.....',
    '................',
  ];

  const necroFrame1 = [
    '................',
    '.....hhhhh......',
    '....hHHHHHh..gg.',
    '...hHHlllHHhgeeg',
    '...hHbbbbbHh.gg.',
    '...hHbebebHh.ss.',
    '....hbbbbbhh.ss.',
    '...hHHdddHHhhss.',
    '..hHHHdddHHh.ss.',
    '..hHHdHHHdHh.ss.',
    '..hHHdHHHdHh.ss.',
    '...hHHdddHHh.ss.',
    '...hdd...ddh.ss.',
    '....hd...dh.....',
    '....ho...oh.....',
    '................',
  ];

  drawPixelGrid(scene, 'necromancer_0', necroFrame0, necroPalette, 2);
  drawPixelGrid(scene, 'necromancer_1', necroFrame1, necroPalette, 2);

  // Friendly Skeleton Minion (14x16 -> 28x32)
  const skelPalette: PaletteMap = {
    o: '#160d24',
    b: '#e8e0cf',
    s: '#a69986',
    e: '#c77dff', // purple friendly glow eyes
    w: '#7cf0ff', // runic blade glow
    g: '#9d4edd', // necrotic trim
  };

  drawPixelGrid(
    scene,
    'skeleton_minion_0',
    [
      '....ooooo.....',
      '...obbbbbo....',
      '...obeoebo..w.',
      '...obbbbbo.ww.',
      '....ossso..wo.',
      '...ogbbbgo.go.',
      '..obobbbobgo..',
      '..oboobobo....',
      '...ooobooo....',
      '....obgbo.....',
      '....ob.bo.....',
      '....ob.bo.....',
      '....os.so.....',
      '....oo.oo.....',
      '..............',
      '..............',
    ],
    skelPalette,
    2
  );

  drawPixelGrid(
    scene,
    'skeleton_minion_1',
    [
      '..............',
      '....ooooo.....',
      '...obbbbbo..w.',
      '...obeoebo.ww.',
      '...obbbbbo.wo.',
      '....ossso..go.',
      '...ogbbbgo.go.',
      '..obobbbobo...',
      '..oboobobo....',
      '...ooobooo....',
      '...obg.gbo....',
      '...ob...bo....',
      '...os...so....',
      '...oo...oo....',
      '..............',
      '..............',
    ],
    skelPalette,
    2
  );

  // Necromancer bone bolt projectile (12x8 -> 24x16)
  drawPixelGrid(
    scene,
    'bone_bolt',
    [
      '..pp....bb..',
      '.pbbpp.bbbb.',
      'ppbbbbbbwwbb',
      'ppbbbbbbwwbb',
      '.pbbpp.bbbb.',
      '..pp....bb..',
      '............',
      '............',
    ],
    {
      p: '#9d4edd',
      b: '#e8e0cf',
      w: '#ffffff',
    },
    2
  );

  // Plague Alchemist (Чумной алхимик) hero class (16x16 -> 32x32)
  const alchPalette: PaletteMap = {
    o: '#0f1712', // outline
    h: '#1f2924', // dark wide hat & coat
    H: '#2f4238', // coat mid
    l: '#476656', // coat highlight
    m: '#d4cab8', // plague beak mask
    e: '#a2ff54', // glowing acid goggles
    g: '#52cc33', // acid potion green
    w: '#e8ffd9', // glass glint
    c: '#6b4c35', // leather belt & pouches
    b: '#181f1b', // boots
  };

  const alchFrame0 = [
    '.....hhhhh......',
    '..hhhhhhhhhhh...',
    '...hHHlllHHh....',
    '...hHmeemmHh....',
    '....hmmmmmmh....',
    '....hHHmmHHh.w..',
    '...hHHccccHHwgw.',
    '..hHHHccccHHggg.',
    '..hHHlHHHHlHggg.',
    '..hHHlHHHHlH.g..',
    '...hHHccccHHh...',
    '...hHHHHHHHHh...',
    '....hbb..bbh....',
    '....hbb..bbh....',
    '....hoo..ooh....',
    '................',
  ];

  const alchFrame1 = [
    '................',
    '.....hhhhh......',
    '..hhhhhhhhhhh...',
    '...hHHlllHHh....',
    '...hHmeemmHh....',
    '....hmmmmmmh.w..',
    '....hHHmmHHhwgw.',
    '...hHHccccHHggg.',
    '..hHHHccccHHggg.',
    '..hHHlHHHHlH.g..',
    '..hHHlHHHHlH....',
    '...hHHccccHHh...',
    '...hbb....bbh...',
    '...hbb....bbh...',
    '....ho....oh....',
    '................',
  ];

  drawPixelGrid(scene, 'alchemist_0', alchFrame0, alchPalette, 2);
  drawPixelGrid(scene, 'alchemist_1', alchFrame1, alchPalette, 2);

  // Acid flask projectile (10x12 -> 20x24)
  drawPixelGrid(
    scene,
    'acid_flask',
    [
      '...oooo...',
      '...ocwo...',
      '....oo....',
      '...owwo...',
      '..owggwo..',
      '.owggggwo.',
      '.ogllgggo.',
      '.oggggggo.',
      '.oggggggo.',
      '..oggggo..',
      '...oooo...',
      '..........',
    ],
    {
      o: '#152914',
      c: '#8a5a36',
      w: '#e8ffd9',
      g: '#52cc33',
      l: '#a2ff54',
    },
    2
  );

  // Arcane bolt projectile (10x10 -> 20x20)
  drawPixelGrid(
    scene,
    'arcane_bolt',
    [
      '....aa....',
      '..aabbaa..',
      '.abccccba.',
      '.bcddddcb.',
      'acddwwddca',
      'acddwwddca',
      '.bcddddcb.',
      '.abccccba.',
      '..aabbaa..',
      '....aa....',
    ],
    {
      a: PALETTE.arcaneOuter,
      b: PALETTE.arcaneMid,
      c: PALETTE.arcaneCore,
      d: PALETTE.arcaneHot,
      w: '#ffffff',
    },
    2
  );

  // 128x128 seamless crypt flagstone floor
  if (!scene.textures.exists('crypt_floor')) {
    const tex = scene.textures.createCanvas('crypt_floor', 128, 128);
    if (tex) {
      const ctx = tex.getContext();
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = PALETTE.floorBase;
      ctx.fillRect(0, 0, 128, 128);

      const stoneShades = [
        PALETTE.floorStoneA,
        PALETTE.floorStoneB,
        PALETTE.floorStoneC,
        PALETTE.floorStoneB,
      ];

      for (let gy = 0; gy < 4; gy++) {
        for (let gx = 0; gx < 4; gx++) {
          const sx = gx * 32 + 1;
          const sy = gy * 32 + 1;
          const shade = stoneShades[(gx * 3 + gy * 5) % stoneShades.length];

          ctx.fillStyle = shade;
          ctx.fillRect(sx, sy, 30, 30);

          ctx.fillStyle = PALETTE.floorHighlight;
          ctx.fillRect(sx, sy, 30, 2);
          ctx.fillRect(sx, sy, 2, 30);

          ctx.fillStyle = PALETTE.floorShadow;
          ctx.fillRect(sx, sy + 28, 30, 2);
          ctx.fillRect(sx + 28, sy, 2, 30);
        }
      }

      ctx.fillStyle = PALETTE.floorShadow;
      ctx.fillRect(10, 12, 8, 2);
      ctx.fillRect(16, 14, 2, 6);
      ctx.fillRect(76, 44, 10, 2);
      ctx.fillRect(82, 46, 2, 8);
      ctx.fillRect(42, 104, 8, 2);
      ctx.fillRect(106, 80, 6, 2);
      ctx.fillRect(110, 82, 2, 6);

      ctx.fillStyle = PALETTE.floorMoss;
      ctx.fillRect(2, 30, 6, 2);
      ctx.fillRect(34, 2, 4, 2);
      ctx.fillRect(96, 62, 6, 2);
      ctx.fillRect(64, 96, 4, 4);

      tex.refresh();
    }
  }

  // Stone pillar (48x64)
  if (!scene.textures.exists('crypt_pillar')) {
    const tex = scene.textures.createCanvas('crypt_pillar', 48, 64);
    if (tex) {
      const ctx = tex.getContext();
      ctx.imageSmoothingEnabled = false;

      ctx.fillStyle = PALETTE.pillarMid;
      ctx.fillRect(8, 12, 32, 46);
      ctx.fillStyle = PALETTE.pillarLight;
      ctx.fillRect(10, 14, 8, 42);
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(32, 14, 6, 42);

      ctx.fillStyle = PALETTE.pillarCap;
      ctx.fillRect(4, 4, 40, 12);
      ctx.fillStyle = PALETTE.pillarCapTop;
      ctx.fillRect(6, 6, 36, 4);
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(4, 14, 40, 2);

      ctx.fillStyle = PALETTE.pillarLight;
      ctx.fillRect(4, 50, 40, 8);
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(4, 56, 40, 2);

      ctx.fillStyle = PALETTE.pillarRune;
      ctx.fillRect(22, 24, 4, 12);
      ctx.fillRect(18, 28, 12, 4);

      tex.refresh();
    }
  }

  const torchPalette: PaletteMap = {
    w: PALETTE.torchWood,
    d: PALETTE.torchWoodDark,
    m: PALETTE.torchMetal,
    r: PALETTE.flameRed,
    o: PALETTE.flameOrange,
    y: PALETTE.flameYellow,
  };

  drawPixelGrid(
    scene,
    'torch_0',
    [
      '....yy....',
      '...yoyy...',
      '...roor...',
      '..rroorr..',
      '...roor...',
      '...mmmm...',
      '....ww....',
      '....wd....',
      '....wd....',
      '....wd....',
      '....dd....',
      '..........',
    ],
    torchPalette,
    2
  );

  drawPixelGrid(
    scene,
    'torch_1',
    [
      '...yy.....',
      '...yoy....',
      '..rroor...',
      '...roorr..',
      '...roor...',
      '...mmmm...',
      '....ww....',
      '....wd....',
      '....wd....',
      '....wd....',
      '....dd....',
      '..........',
    ],
    torchPalette,
    2
  );

  if (!scene.textures.exists('torch_glow')) {
    const tex = scene.textures.createCanvas('torch_glow', 176, 176);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(88, 88, 8, 88, 88, 88);
      grad.addColorStop(0, 'rgba(255, 165, 65, 0.34)');
      grad.addColorStop(0.5, 'rgba(255, 102, 32, 0.12)');
      grad.addColorStop(1, 'rgba(255, 80, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 176, 176);
      tex.refresh();
    }
  }

  if (!scene.textures.exists('vignette')) {
    const tex = scene.textures.createCanvas('vignette', 960, 540);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(480, 270, 190, 480, 270, 560);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(0.7, 'rgba(7, 5, 14, 0.24)');
      grad.addColorStop(1, 'rgba(5, 3, 10, 0.62)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 960, 540);
      tex.refresh();
    }
  }

  if (!scene.textures.exists('pixel_dot')) {
    const tex = scene.textures.createCanvas('pixel_dot', 4, 4);
    if (tex) {
      const ctx = tex.getContext();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 4, 4);
      tex.refresh();
    }
  }

  drawPixelGrid(
    scene,
    'crosshair',
    [
      '.....c.....',
      '.....c.....',
      '..cc...cc..',
      '..c.....c..',
      '...........',
      'cc...w...cc',
      '...........',
      '..c.....c..',
      '..cc...cc..',
      '.....c.....',
      '.....c.....',
    ],
    {
      c: PALETTE.arcaneCore,
      w: '#ffffff',
    },
    2
  );
}

function generateStage2EnemiesAndLoot(scene: Phaser.Scene): void {
  // 1. SLIME (Слизень) — weakest melee enemy (16x16 -> 32x32)
  const slimePalette: PaletteMap = {
    o: '#16301b', // dark outline
    d: '#286631', // dark green shadow
    g: '#4db848', // slime body
    l: '#8bf062', // glossy highlight
    w: '#e8ffd9', // specular shine
    e: '#0d140e', // eyes
  };

  drawPixelGrid(
    scene,
    'slime_0',
    [
      '................',
      '................',
      '................',
      '.....oooooo.....',
      '...oooolllgoo...',
      '..ooolwggggggo..',
      '..oolggggggggo..',
      '.ooggggggggggoo.',
      '.ooggeggggeggdo.',
      '.ooggeggggeggdo.',
      '.oodggggggggddo.',
      '.ooddggggggdddo.',
      '..oodddddddddo..',
      '...oooooooooo...',
      '................',
      '................',
    ],
    slimePalette,
    2
  );

  drawPixelGrid(
    scene,
    'slime_1',
    [
      '................',
      '................',
      '................',
      '................',
      '....oooooooo....',
      '..ooollgggggoo..',
      '.oolwggggggggoo.',
      '.oogggggggggggo.',
      'ooggegggggegggdo',
      'ooggegggggegggdo',
      'oodggggggggggddo',
      '.oodddddddddddo.',
      '..oooooooooooo..',
      '................',
      '................',
      '................',
    ],
    slimePalette,
    2
  );

  // 2. BLOODTHIRSTY RABBIT (Кровожадный кролик) — fast rusher (16x16 -> 32x32)
  const rabbitPalette: PaletteMap = {
    o: '#1c1521', // dark outline
    f: '#d9d2e0', // pale fur
    s: '#a69ab3', // shaded fur
    p: '#8f4759', // inner ear
    r: '#ff2a3c', // glowing crimson eyes
    b: '#b81427', // blood stain on muzzle/paws
    w: '#ffffff', // sharp fangs
  };

  drawPixelGrid(
    scene,
    'rabbit_0',
    [
      '...oo......oo...',
      '..ofpo....opfo..',
      '..ofpo....opfo..',
      '..ofpo....opfo..',
      '...ofooooooofo..',
      '..offfffffffoo..',
      '..ofrffoffrffo..',
      '..offffbbffffo..',
      '..osffbwwbffso..',
      '...ossbbbbssso..',
      '..oofffffffsso..',
      '..offssssfffsso.',
      '..obfo....ofbo..',
      '...oo......oo...',
      '................',
      '................',
    ],
    rabbitPalette,
    2
  );

  drawPixelGrid(
    scene,
    'rabbit_1',
    [
      '................',
      '..oo........oo..',
      '.ofpo......opfo.',
      '..ofpo....opfo..',
      '...ofooooooofo..',
      '..offfffffffoo..',
      '..ofrffoffrffo..',
      '..offffbbffffo..',
      '..osffbwwbffso..',
      '...ossbbbbssso..',
      '.oofffffffffsoo.',
      '.obfss....ssbfo.',
      '..oo........oo..',
      '................',
      '................',
      '................',
    ],
    rabbitPalette,
    2
  );

  // 3. SPITTING LLAMA (Плюющаяся лама) — ranged enemy (18x20 -> 36x40)
  const llamaPalette: PaletteMap = {
    o: '#1d1624', // dark outline
    w: '#d9c8b4', // wool main
    l: '#efe2d1', // wool highlight
    s: '#9e8873', // wool shadow
    f: '#6e5749', // snout/legs
    e: '#ffe45e', // manic yellow eyes
    p: '#7cf046', // toxic drool on mouth
  };

  drawPixelGrid(
    scene,
    'llama_0',
    [
      '....oo....oo......',
      '....owo..owo......',
      '....owooooow......',
      '....owllllwo......',
      '...owwewwewwo.....',
      '...owwffffwwo.....',
      '....oofppfwo......',
      '.....owllwo.......',
      '.....owwwwo.......',
      '.....owwwso.......',
      '....owwwwwwoo.....',
      '...owllwwwwwwo....',
      '..owwwwwwsswwwo...',
      '..owwwwwssswwso...',
      '...ossssssssso....',
      '...ofo....ofo.....',
      '...ofo....ofo.....',
      '...oo......oo.....',
      '..................',
      '..................',
    ],
    llamaPalette,
    2
  );

  drawPixelGrid(
    scene,
    'llama_1',
    [
      '.....oo..oo.......',
      '.....ow..wo.......',
      '....owooooow......',
      '....owllllwo......',
      '...owwewwewwo.....',
      '...owwffffwwo.....',
      '....oofppfwo......',
      '.....owllwo.......',
      '.....owwwwo.......',
      '.....owwwso.......',
      '....owwwwwwoo.....',
      '...owllwwwwwwo....',
      '..owwwwwwsswwwo...',
      '..owwwwwssswwso...',
      '...ossssssssso....',
      '..ofo......ofo....',
      '..ofo......ofo....',
      '..oo........oo....',
      '..................',
      '..................',
    ],
    llamaPalette,
    2
  );

  // Llama toxic spit projectile (10x10 -> 20x20)
  drawPixelGrid(
    scene,
    'llama_spit',
    [
      '....oo....',
      '..ooggoo..',
      '.ogllllgo.',
      '.glwwwwlg.',
      'oglwwwwlgo',
      'oglwwwwlgo',
      '.glwwwwlg.',
      '.ogllllgo.',
      '..ooggoo..',
      '....oo....',
    ],
    {
      o: '#193b14',
      g: '#52cc33',
      l: '#a2ff54',
      w: '#ebffd6',
    },
    2
  );

  // 4. GIANT SKELETON HAND (Огромная рука скелета) — first elite boss (28x28 -> 56x56)
  const handPalette: PaletteMap = {
    o: '#140c1c', // dark necrotic outline
    b: '#e8e0cf', // ivory bone
    l: '#fffaf0', // bright bone ridge
    s: '#a69986', // shaded bone
    d: '#695c54', // deep joint cracks
    a: '#9c27b0', // necrotic purple aura
    r: '#ff3355', // crimson rune eye in palm
  };

  drawPixelGrid(
    scene,
    'skeleton_hand_0',
    [
      '.....oo....oo....oo.........',
      '....olbo..olbo..olbo...oo...',
      '....obbo..obbo..obbo..olbo..',
      '....oddo..oddo..oddo..obbo..',
      '....obbo..obbo..obbo..oddo..',
      '....obbo..obbo..obbo..obbo..',
      '.oo.oddo..oddo..oddo..obbo..',
      'olboobso..obso..obso..oddo..',
      'obbooddoooobooooobooooobso..',
      'oddoobbbbbbbbbbbbbbbbbbbso..',
      '.obsooblllbbbbbbbbbbbllbsso.',
      '.oddobbbbbbddbbbbddbbbbbsso.',
      '..obsbbbbbbdarrradbbbbbssso.',
      '..oobbbbbbbdarrradbbbbbssso.',
      '...oobbbbbbdaaaaadbbbbbssso.',
      '...oobbbbbbdddddddbbbbbssso.',
      '....oobbbbbbbbbbbbbbbbssso..',
      '....ooobbbbbbbddbbbbbbssso..',
      '.....ooobbbbssddsssbbssso...',
      '......ooosssssddssssssso....',
      '.......ooosssssssssssso.....',
      '........ooooddddddoooo......',
      '.........ooobbbbsbooo.......',
      '.........ooobllbsbooo.......',
      '.........ooobbbbsbooo.......',
      '..........ooossssooo........',
      '...........aaaaaaaa.........',
      '............................',
    ],
    handPalette,
    2
  );

  drawPixelGrid(
    scene,
    'skeleton_hand_1',
    [
      '............................',
      '.....oo....oo....oo.........',
      '....olbo..olbo..olbo........',
      '....obbo..obbo..obbo...oo...',
      '....oddo..oddo..oddo..olbo..',
      '....obbo..obbo..obbo..obbo..',
      '....obbo..obbo..obbo..oddo..',
      '.oo.oddo..oddo..oddo..obbo..',
      'olboobso..obso..obso..oddo..',
      'obbooddoooobooooobooooobso..',
      'oddoobbbbbbbbbbbbbbbbbbbso..',
      '.obsooblllbbbbbbbbbbbllbsso.',
      '.oddobbbbbbddbbbbddbbbbbsso.',
      '..obsbbbbbbdaaaaadbbbbbssso.',
      '..oobbbbbbbdarrradbbbbbssso.',
      '...oobbbbbbdaaaaadbbbbbssso.',
      '...oobbbbbbdddddddbbbbbssso.',
      '....oobbbbbbbbbbbbbbbbssso..',
      '....ooobbbbbbbddbbbbbbssso..',
      '.....ooobbbbssddsssbbssso...',
      '......ooosssssddssssssso....',
      '.......ooosssssssssssso.....',
      '........ooooddddddoooo......',
      '.........ooobbbbsbooo.......',
      '.........ooobllbsbooo.......',
      '..........ooossssooo........',
      '..........aaaaaaaaaa........',
      '............................',
    ],
    handPalette,
    2
  );

  // XP gems (small & large)
  drawPixelGrid(
    scene,
    'xp_gem_small',
    [
      '...oo...',
      '..ocwo..',
      '.ocwwco.',
      'occcccdo',
      'occcccdo',
      '.ocdddo.',
      '..oddo..',
      '...oo...',
    ],
    {
      o: '#10223b',
      d: '#247ba0',
      c: '#4cc9f0',
      w: '#dcf8ff',
    },
    2
  );

  drawPixelGrid(
    scene,
    'xp_gem_large',
    [
      '....oo....',
      '...opwo...',
      '..opwwpo..',
      '.opppppdo.',
      'opppwwppdo',
      'opppppppdo',
      '.opppdddo.',
      '..opdddo..',
      '...oddo...',
      '....oo....',
    ],
    {
      o: '#220e38',
      d: '#7b2cbf',
      p: '#c77dff',
      w: '#f7e6ff',
    },
    2
  );

  // Gold coin (2 spinning frames)
  const coinPalette: PaletteMap = {
    o: '#3d2508',
    d: '#b87614',
    g: '#ffd166',
    w: '#fff6c2',
  };

  drawPixelGrid(
    scene,
    'gold_coin_0',
    [
      '..oooo..',
      '.ogwwgo.',
      'ogwggdgo',
      'oggdgdgo',
      'oggdgdgo',
      'ogggddgo',
      '.ogddgo.',
      '..oooo..',
    ],
    coinPalette,
    2
  );

  drawPixelGrid(
    scene,
    'gold_coin_1',
    [
      '...oo...',
      '..owgo..',
      '..ogdo..',
      '..ogdo..',
      '..ogdo..',
      '..ogdo..',
      '..oddo..',
      '...oo...',
    ],
    coinPalette,
    2
  );
}

function generateStage3SpellsAndIcons(scene: Phaser.Scene): void {
  // Fireball projectile (14x14 -> 28x28)
  drawPixelGrid(
    scene,
    'fireball',
    [
      '.....rr.......',
      '...rroorr.....',
      '..rooyyoor....',
      '.royywwyyor...',
      'rroywwwwyorr..',
      'roywwwwwyyorr.',
      'roywwwwwwyyor.',
      'roywwwwwwyyor.',
      'roywwwwwyyorr.',
      'rroywwwwyorr..',
      '.royywwyyor...',
      '..rooyyoor....',
      '...rroorr.....',
      '.....rr.......',
    ],
    {
      r: '#c92a2a',
      o: '#ff6b1a',
      y: '#ffd43b',
      w: '#fff9db',
    },
    2
  );

  // Orbital runic blade (12x12 -> 24x24)
  drawPixelGrid(
    scene,
    'orbital_blade',
    [
      '........oo..',
      '.......owwo.',
      '......owcwo.',
      '.....owccwo.',
      '....owccpo..',
      '...owccpo...',
      '..ooccpo....',
      '..ogggo.....',
      '.ogddo......',
      'ogdo........',
      '.oo.........',
      '............',
    ],
    {
      o: '#1a0e29',
      p: '#9d4edd',
      c: '#d0a3ff',
      w: '#ffffff',
      g: '#ffd166',
      d: '#7f4f24',
    },
    2
  );

  // Upgrade & HUD icons (12x12 -> 36x36)
  drawPixelGrid(
    scene,
    'icon_arcane_bolt',
    [
      '............',
      '........cc..',
      '.......cwwc.',
      '......cwwwc.',
      '.....bcwwc..',
      '....bcwwc...',
      '...bbcwc....',
      '..abbc......',
      '.aabc.......',
      '.aa.........',
      '............',
      '............',
    ],
    { a: '#2b5cff', b: '#389eff', c: '#7cf0ff', w: '#ffffff' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_fireball',
    [
      '.....r......',
      '....ror.....',
      '...rooyr....',
      '..rooyyor...',
      '.royywwyor..',
      '.roywwwwor..',
      '.roywwwwor..',
      '..royyyyor..',
      '..rrooooor..',
      '...rrrrrr...',
      '............',
      '............',
    ],
    { r: '#d9381e', o: '#ff7b29', y: '#ffd43b', w: '#fffbe6' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_orbital_blades',
    [
      '.........p..',
      '........pwp.',
      '.......pwwp.',
      '......pccp..',
      '.....pccp...',
      '....pccp....',
      '...pccp.....',
      '..gggp......',
      '..gdo.......',
      '.gdo........',
      '............',
      '............',
    ],
    { p: '#9d4edd', c: '#d0a3ff', w: '#ffffff', g: '#ffd166', d: '#7f4f24', o: '#3d2410' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_chain_lightning',
    [
      '......yy....',
      '.....ywy....',
      '....ywwy....',
      '...ywwy.....',
      '..ywwwwyy...',
      '..yyyywwy...',
      '.....ywwy...',
      '....ywwy....',
      '...ywwy.....',
      '..ywy.......',
      '..yy........',
      '............',
    ],
    { y: '#ffd43b', w: '#fffef0' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_frost_ring',
    [
      '.....c......',
      '..c..w..c...',
      '...c.w.c....',
      '....cwc.....',
      '.cwwwbwwwc..',
      '....cwc.....',
      '...c.w.c....',
      '..c..w..c...',
      '.....c......',
      '............',
      '............',
      '............',
    ],
    { c: '#4cc9f0', w: '#e0fbff', b: '#ffffff' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_might',
    [
      '.....rr.....',
      '....rwwr....',
      '...rwwwwr...',
      '..rwwrrwwr..',
      '..rwr..rwr..',
      '...rr..rr...',
      '....rrrr....',
      '...rwwwwr...',
      '..rwwrrwwr..',
      '..rr....rr..',
      '............',
      '............',
    ],
    { r: '#ff4d6d', w: '#ffd6e0' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_haste',
    [
      '............',
      '..cc....cc..',
      '...cc....cc.',
      '....cc....cc',
      '.....cw....c',
      '....cc....cc',
      '...cc....cc.',
      '..cc....cc..',
      '............',
      '............',
      '............',
      '............',
    ],
    { c: '#72f3ff', w: '#ffffff' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_swiftness',
    [
      '............',
      '......gg....',
      '.....gwwg...',
      '.....gwwg...',
      '....gggg....',
      '...gwwwwg...',
      '..gwwwwwwg..',
      '.ggwwwwwwgg.',
      '.gggggggggg.',
      '............',
      '............',
      '............',
    ],
    { g: '#40c057', w: '#b2f2bb' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_vitality',
    [
      '............',
      '..rrr..rrr..',
      '.rwwwrrwwrr.',
      '.rwwwwwwwwr.',
      '.rwwwwwwwwr.',
      '..rwwwwwwr..',
      '...rwwwwr...',
      '....rwwr....',
      '.....rr.....',
      '............',
      '............',
      '............',
    ],
    { r: '#e63946', w: '#ff8fa3' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_crit_eye',
    [
      '............',
      '....yyyy....',
      '..yywwwwyy..',
      '.ywwrrrrwwy.',
      'ywwrrddrrwwy',
      'ywwrrddrrwwy',
      '.ywwrrrrwwy.',
      '..yywwwwyy..',
      '....yyyy....',
      '............',
      '............',
      '............',
    ],
    { y: '#ffd166', w: '#fff3bf', r: '#e63946', d: '#1a0a10' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_magnet',
    [
      '............',
      '..rr....bb..',
      '..rr....bb..',
      '..cc....cc..',
      '..cc....cc..',
      '..cc....cc..',
      '..cc....cc..',
      '...cccccc...',
      '....cccc....',
      '............',
      '............',
      '............',
    ],
    { r: '#ff4d6d', b: '#4cc9f0', c: '#adb5bd' },
    3
  );

  drawPixelGrid(
    scene,
    'icon_quick_dash',
    [
      '............',
      '.......pp...',
      '....ppppwp..',
      '..pppppwwwp.',
      '.....ppwwwp.',
      '...pppppwp..',
      '.......pp...',
      '............',
      '............',
      '............',
      '............',
      '............',
    ],
    { p: '#b185ff', w: '#f3e8ff' },
    3
  );
}
