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
  createEllipseTexture(scene, 'shadow_wraith', 22, 8, 'rgba(38, 6, 42, 0.42)');
  createEllipseTexture(scene, 'shadow_medium', 34, 12, 'rgba(6, 4, 12, 0.56)');
  createEllipseTexture(scene, 'shadow_large', 46, 16, 'rgba(6, 4, 12, 0.58)');
  createEllipseTexture(scene, 'shadow_boss', 64, 22, 'rgba(18, 4, 24, 0.68)');
  createEllipseTexture(scene, 'shadow_boss_xl', 84, 26, 'rgba(22, 4, 16, 0.74)');

  generateHeroAndEnvironment(scene);
  generateStage2EnemiesAndLoot(scene);
  generateStage3SpellsAndIcons(scene);
}

function generateHeroAndEnvironment(scene: Phaser.Scene): void {
  // 1. CRYPT MAGE (Маг склепа) — 22x24 -> 44x48
  const magePalette: PaletteMap = {
    o: PALETTE.enemyOutline, // crisp dark outline (#120b18)
    d: '#1b1130', // deepest indigo shadow
    h: '#2c1a4d', // dark royal indigo
    H: '#472c7a', // mid royal indigo
    l: '#7552b5', // indigo highlight
    v: '#a07fe3', // violet rim light
    f: '#0a0712', // shadowed cowl face
    e: '#72f3ff', // starlight cyan eyes
    w: '#ecfeff', // pure starlight core / orb spark
    c: '#35b8ff', // arcane cyan mid
    b: '#2268e8', // arcane deep blue
    g: '#c99c46', // antique gold trim
    G: '#f2d079', // bright gold highlight
    s: '#5c3b24', // gnarled wood staff
    S: '#8a5b38', // staff highlight
    k: '#1c1529', // dark boots
  };

  const mageFrame0 = [
    '.......ooo........w...',
    '......oHlo......obco..',
    '.....oHHlvo....obcwco.',
    '....oHHllHGo...ocwwco.',
    '...oHhlHHHGgo..obccbo.',
    '..oHhofffffoGo.oGooGo.',
    '..oHhofefefoGo..oGgGo.',
    '..oHHofffffoGo...oSo..',
    '...oHHgGGgHoo....oso..',
    '..oHHlgGGglHo....oSo..',
    '.oHllHggggHlHo...oso..',
    '.oHlHddGGddHlHo..oSo..',
    'oHldHddHGgHddHloooSo..',
    'oHdHdddHGGHdddHGGSo...',
    '.oHddddHggHddddooso...',
    '.oHdHHHgGGgHHHdHoSo...',
    '.oHdHHHddGGdHHHdoso...',
    'oHdHHHddGGddHHHdHoSo..',
    'oHddHHddGGddHHddHoso..',
    'oHddggggGGggggddHoSo..',
    '.oooodddggdddoooo.so..',
    '...okkko..okkko...oo..',
    '...okGko...okko.......',
    '....ooo.....oo........',
  ];

  const mageFrame1 = [
    '................o.w...',
    '.......ooo.....obcwco.',
    '......oHlo....obcwwco.',
    '.....oHHlvo....obccbo.',
    '....oHHllHGo...oGooGo.',
    '...oHhlHHHGgo...oGgGo.',
    '..oHhofffffoGo.w.oSo..',
    '..oHhofefefoGo...oso..',
    '..oHHofffffoGo...oSo..',
    '...oHHgGGgHoo....oso..',
    '..oHHlgGGglHo....oSo..',
    '.oHllHggggHlHo...oso..',
    '.oHlHddGGddHlHoooSo...',
    'oHldHddHGgHddHloGSo...',
    'oHdHdddHGGHdddHooso...',
    '.oHddddHggHddddHoSo...',
    'oHdHHHgGGgHHHdHdoso...',
    'oHdHHHddGGdHHHdHoSo...',
    'oHddHHddGGddHHddoso...',
    '.oHddggggGGggggdHoSo..',
    '..ooooddggdddoooo.so..',
    '....okko..okkko...oo..',
    '....okko..okGko.......',
    '.....oo....ooo........',
  ];

  drawPixelGrid(scene, 'mage_0', mageFrame0, magePalette, 2);
  drawPixelGrid(scene, 'mage_1', mageFrame1, magePalette, 2);

  // 2. DARK KNIGHT (Тёмный рыцарь) — 22x24 -> 44x48
  const knightPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // crisp dark outline
    d: '#272b3d', // dark steel shadow
    a: '#4a516b', // cold steel mid
    l: '#838eb0', // steel highlight
    s: '#d2dbf2', // gleaming silver blade / specular
    w: '#ffffff', // moonlight blade glint
    c: '#7d1326', // deep crimson shadow
    r: '#c9243f', // crimson plume & tabard
    R: '#ff4d6d', // glowing ruby visor & plume bright
    g: '#b88935', // antique gold trim
    G: '#f2cc74', // bright gold rivets/hilt
    k: '#1a1624', // dark iron greaves
  };

  const knightFrame0 = [
    '....oooo...........oo.',
    '..oorRRroo........oswo',
    '.orRRrrrooo......oswso',
    'orrcoooaalloo...oswso.',
    'orc.oaaallssao.oswso..',
    '.oo.oaodddddaooswso...',
    '....oaoRRoRRoaoaso....',
    '....oaaaooaaaoaso.....',
    '...ooGggGGggGoso......',
    '..oallGggggGllao......',
    '.oallsaoGGaoallao.....',
    '.oalaooGrrGoaoGGo.....',
    'ocrraoarrGrrGGoGGo....',
    'ocrrroarrrraaoGGoo....',
    'occraoarrrraoaaGo.....',
    'occraoaGrrGaodao......',
    '.ocraodarradooo.......',
    '.ocroddarraddo........',
    '.ocooddaGraddo........',
    '..oo.oddrrddo.........',
    '.....okaooako.........',
    '....okla..okla........',
    '....okka...okka.......',
    '.....ooo....ooo.......',
  ];

  const knightFrame1 = [
    '.....oooo..........oo.',
    '...oorRRroo.......oswo',
    '..orRRrrrooo.....oswso',
    '.orrcooaalloo...oswwo.',
    '.orc.oaallssao.oswso..',
    'oo..oaodddddaooswso...',
    '....oaoRRoRRoaoaso....',
    '....oaaaooaaaoaso.....',
    '...ooGggGGggGoso......',
    '..oallGggggGllao......',
    '.oallsaoGGaoallao.....',
    'oalaoooGrrGoaoGGo.....',
    'ocrrroarrGrrGGoGGo....',
    'occrroarrrraaoGGoo....',
    'occraoarrrraoaaGo.....',
    '.ocraoaGrrGaodao......',
    'occroodarradooo.......',
    'occooddarraddo........',
    '.ooo.ddaGraddo........',
    '.....oddrrddo.........',
    '.....okaooako.........',
    '.....okka.okla........',
    '.....okka..okla.......',
    '......ooo...ooo.......',
  ];

  drawPixelGrid(scene, 'knight_0', knightFrame0, knightPalette, 2);
  drawPixelGrid(scene, 'knight_1', knightFrame1, knightPalette, 2);

  // 3. RANGER (Следопыт) — 22x24 -> 44x48
  const rangerPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // crisp dark outline
    d: '#143322', // deep pine shadow
    h: '#1e5434', // dark pine-emerald
    H: '#2f824b', // rich emerald mid
    l: '#57ba6d', // moss highlight
    f: '#0e1410', // shadowed hood face
    e: '#94ff82', // sharp luminous hunter eyes
    u: '#4a2d1b', // dark leather / yew bow shadow
    c: '#784a2d', // warm leather vest & quiver
    C: '#a87046', // leather / bow highlight
    g: '#c99c46', // antique brass clasp/belt
    G: '#f2cc74', // bright brass highlight
    s: '#6ef27e', // emerald spirit arrowhead
    w: '#ebffed', // spirit arrow core / feather tip
    k: '#241914', // hunter boots
  };

  const rangerFrame0 = [
    '......oooo............',
    '..ow.oHHlloo..........',
    '.owloHHlllHHo...oo....',
    '.ocuoHhlHHlHHo.oCCo...',
    '..cuoHhoffffHo..oCuo..',
    '..ocuHhofefeHo...oCo..',
    '...ooHhoffffHo....oCo.',
    '....oHHhllHHHo....oCo.',
    '...oHHlGgglHHo....oCo.',
    '..oHHllGggccHHo..soCo.',
    '.oHHllHccgcccHoooswwo.',
    '.oHlhHcccGcccHHoooswo.',
    'oHlhHddccgccddHuo.oCo.',
    'oHdHdddggGggdddHo.oCo.',
    'oHdHdddccgccdddHo.oCo.',
    '.oHdHHdcccccdHHo.oCuo.',
    '.oHdHHdddddddHo.oCCo..',
    'oHddHddhHHhddo..oo....',
    'oHddhddhHHhddo........',
    '.ooooddhHHhdo.........',
    '.....okko.okko........',
    '....okcko..okko.......',
    '....okkko...okko......',
    '.....ooo.....oo.......',
  ];

  const rangerFrame1 = [
    '......................',
    '..ow..oooo............',
    '.owloHHllloo....oo....',
    '.ocuoHHlllHHo..oCCo...',
    '..cuoHhlHHlHHo..oCuo..',
    '..ocuHhoffffHo...oCo..',
    '...ooHhofefeHo....oCo.',
    '....oHhoffffHo....oCo.',
    '...oHHhllHHHo.....oCo.',
    '..oHHlGgglHHo....soCo.',
    '.oHHllGggccHHoooswwwo.',
    '.oHllHccgcccHHoooswwo.',
    '.oHlhHcccGcccHuo..oCo.',
    'oHlhHddccgccddHo..oCo.',
    'oHdHdddggGggdddHo.oCo.',
    'oHdHdddccgccdddHo.oCuo',
    '.oHdHHdcccccdHHo.oCCo.',
    'oHddHHdddddddHo..oo...',
    'oHddhddhHHhddo........',
    '.ooooddhHHhdo.........',
    '.....okko.okko........',
    '.....okko.okcko.......',
    '.....okko..okkko......',
    '......oo....ooo.......',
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

  // 4. VAMPIRE (Вампир) — 22x24 -> 44x48
  const vampirePalette: PaletteMap = {
    o: PALETTE.enemyOutline, // crisp dark outline
    k: '#1c1326', // midnight velvet dark
    K: '#302242', // midnight velvet mid
    v: '#543f6e', // velvet sheen highlight
    a: '#948ba6', // swept silver hair streak
    p: '#ddd3e6', // pale alabaster skin
    P: '#f7f0ff', // alabaster highlight
    e: '#ff1e42', // piercing ruby eyes
    c: '#6e0f22', // deep scarlet cloak shadow
    r: '#bf1b39', // baroque scarlet velvet
    R: '#f53b5c', // bright scarlet highlight
    w: '#f3ead8', // ivory cravat / silver glint
    s: '#bfc7db', // silver fang-dagger blade
    g: '#c99c46', // antique gold trim
    G: '#f2d079', // golden brooch & hilt
  };

  const vampireFrame0 = [
    '......ooooo...........',
    '..oo.okaaako..oo......',
    '.oRrokaKKKako.oRo.....',
    '.orRokaPPPako.orRo....',
    '.ocrokppPPpko.orco....',
    '.ocrrkpePpeko.rrco....',
    '..ocrkppPPpkorrco.....',
    '..ocrrkpppkrrrco......',
    '..occrKwwwKrcco.......',
    '.occrKKwGwKKrcco..oo..',
    '.occrKvwwwvKrcco.oswo.',
    'occrKKvKggKvKKccoosRso',
    'occrKKvKKKKvKKGGosRso.',
    'occrKKKgKKgKKKGoosoo..',
    'occrKKKKKKKKKKKoo.....',
    '.ocrKKKgKKgKKKro......',
    '.ocrrKKKKKKKKrro......',
    'occrrKKKrrKKKrro......',
    'occrKKKrrrrKKkro......',
    '.oookKKrrrrKKkoo......',
    '....okkko.okkko.......',
    '...okKko...okko.......',
    '...okGko....okko......',
    '....ooo......oo.......',
  ];

  const vampireFrame1 = [
    '......................',
    '......ooooo...........',
    '..oo.okaaako..oo......',
    '.oRrokaKKKako.oRo.....',
    '.orRokaPPPako.orRo....',
    '.ocrokppPPpko.orco....',
    '.ocrrkpePpeko.rrco....',
    '..ocrkppPPpkorrco.....',
    '..ocrrkpppkrrrco......',
    '..occrKwwwKrcco...oo..',
    '.occrKKwGwKKrcco.owso.',
    'occrKKvwwwvKKccoosRwo.',
    'occrKKvKggKvKKGGosRso.',
    'occrKKvKKKKvKKGoosoo..',
    'occrKKKgKKgKKKoo......',
    '.ocrKKKKKKKKKKro......',
    'occrrKKgKKgKKrro......',
    'occrrKKKrrKKKrro......',
    '.ocrKKKrrrrKKkro......',
    '..ookKKrrrrKKkoo......',
    '....okko..okkko.......',
    '....okko..okKko.......',
    '....okko...okGko......',
    '.....oo.....ooo.......',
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

  // 5. NECROMANCER (Некромант) — 22x24 -> 44x48
  const necroPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // crisp dark outline
    d: '#1a0e2b', // obsidian-plum shadow
    h: '#311a52', // dark violet cowl/shroud
    H: '#542c87', // regal violet mid
    l: '#854cc9', // violet highlight
    b: '#ebe2cc', // porcelain skull & ivory bone
    B: '#aba08a', // shaded bone
    e: '#e37aff', // vivid amethyst glow
    p: '#9d38ff', // deep amethyst soul-fire
    w: '#fcebff', // hot soul-fire core
    g: '#c99c46', // antique gold rib trim
    G: '#f0ca72', // bright gold highlight
    s: '#7d715e', // gnarled bone-wood shaft
  };

  const necroFrame0 = [
    '...ob....bo....p.w....',
    '...oBo.ooBo...pewep...',
    '....obHHlbo..obbbppo..',
    '...oHHlllHHo.oBbobpeo.',
    '..oHhlbbbbHho..oBo.p..',
    '..oHhbebebHho..oBo....',
    '..oHHbBbbBHho..oso....',
    '...oHHboboHo...oBo....',
    '..oHHlHddHlHo..oso....',
    '.oHllHdbbdHlHo.oBo....',
    '.oHlHdgGGgdHlHoso.....',
    'oHldHdHbbHdHldoBo.....',
    'oHdHddgGGgddHdBbo.....',
    '.oHdddHbbHdddHoso.....',
    '.oHdHHddddHHdHoBo.....',
    'oHdHHddHHddHHdoso.....',
    'oHddHddHHddHddoBo.....',
    'oHd.HddHHddH.doso.....',
    '.oo.oddHHddo..oBo.....',
    '....oHdo.oHo..oso.....',
    '....oddo.oddo..oo.....',
    '...oddo...oddo........',
    '...oBdo....oddo.......',
    '....oo......oo........',
  ];

  const necroFrame1 = [
    '...............w..p...',
    '...ob....bo...pewep...',
    '...oBo.ooBo..obbbppe..',
    '....obHHlbo..oBbobpo..',
    '...oHHlllHHo..poBo....',
    '..oHhlbbbbHho..oBo....',
    '..oHhbebebHho..oso....',
    '..oHHbBbbBHho..oBo....',
    '...oHHboboHo...oso....',
    '..oHHlHddHlHo..oBo....',
    '.oHllHdbbdHlHo.oso....',
    '.oHlHdgGGgdHlHoBo.....',
    'oHldHdHbbHdHldBbo.....',
    'oHdHddgGGgddHdoso.....',
    '.oHdddHbbHdddHoBo.....',
    'oHdHHddddHHdHdoso.....',
    'oHddHddHHddHddoBo.....',
    '.oH.HddHHddH.doso.....',
    '..o.oddHHddo..oBo.....',
    '....oHo..oHdo.oso.....',
    '....oddo.oddo..oo.....',
    '....oddo..oddo........',
    '....oddo...oBdo.......',
    '.....oo.....oo........',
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

  // 6. PLAGUE ALCHEMIST (Чумной алхимик) — 22x24 -> 44x48
  const alchPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // crisp dark outline
    d: '#17211c', // deep weathered moss-charcoal shadow
    h: '#25362e', // hunter trenchcoat dark
    H: '#385245', // trenchcoat mid
    l: '#537864', // trenchcoat highlight
    u: '#472d1b', // dark brown leather hat & strap
    c: '#754b2d', // warm leather mid
    C: '#a36e46', // leather highlight
    m: '#e3d9c3', // ivory plague beak mask
    M: '#aba088', // beak mask shadow
    g: '#c99c46', // antique brass buckle & goggle rim
    G: '#f2d079', // bright brass / amber vial
    e: '#9eff4d', // luminous emerald goggles & acid
    E: '#3ab82a', // deep emerald flask liquid
    w: '#ecffe0', // glass glint & rising bubble
    k: '#1a1d1b', // sturdy boots
  };

  const alchFrame0 = [
    '......ooooo...........',
    '.....ouCCCuo..........',
    '....ouggGGguo.........',
    '.ooouuuuuuuuuoo.......',
    'oCCCCCCCCCCCCCCo......',
    '.ooohHgmgggmHoo....w..',
    '...oHgegmgegmmo...e.o.',
    '...oHHgmggmmmmo...oco.',
    '...oHHHmMMmmMmo..owwo.',
    '..oHHllHHmmmHlo.oweEwo',
    '.oHHllHccuHllHHoweEeEo',
    '.oHlHHcEcuuHHlHooEEEEo',
    'oHlHHccuGcuHHlHuuoEEo.',
    'oHhHHccuccuHHhHo..oo..',
    '.oHHdggggGgdHHo.......',
    '.oHHddHllHddHHo.......',
    'oHHdddHllHdddHHo......',
    'oHhdddHhhHdddHhHo.....',
    'oHhddhHhhHhddhHho.....',
    '.oooodhhhhddoooo......',
    '....okkko.okkko.......',
    '...okcko...okko.......',
    '...okkko....okko......',
    '....ooo......oo.......',
  ];

  const alchFrame1 = [
    '......................',
    '......ooooo...........',
    '.....ouCCCuo..........',
    '....ouggGGguo.....w...',
    '.ooouuuuuuuuuoo....e..',
    'oCCCCCCCCCCCCCCo..oco.',
    '.ooohHgmgggmHoo..owwo.',
    '...oHgegmgegmmo.oweewo',
    '...oHHgmggmmmmo.oEeEeo',
    '...oHHHmMMmmMmo.oEEEEo',
    '..oHHllHHmmmHloouoEEo.',
    '.oHHllHccuHllHHu..oo..',
    '.oHlHHcEcuuHHlHo......',
    'oHlHHccuGcuHHlHo......',
    'oHhHHccuccuHHhHo......',
    '.oHHdggggGgdHHo.......',
    'oHHdddHllHdddHHo......',
    'oHhdddHhhHdddHhHo.....',
    '.oHddhHhhHhddhHho.....',
    '..ooodhhhhddoooo......',
    '....okko..okkko.......',
    '....okko..okcko.......',
    '....okko...okkko......',
    '.....oo.....ooo.......',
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

  // 128x128 seamless gothic cathedral flagstone floor (muted obsidian-slate + bronze inlays)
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

          // Main carved flagstone slab
          ctx.fillStyle = shade;
          ctx.fillRect(sx, sy, 30, 30);

          // Subtle inner stone variation
          ctx.fillStyle = PALETTE.floorBase;
          ctx.fillRect(sx + 4, sy + 4, 22, 1);
          ctx.fillRect(sx + 4, sy + 25, 22, 1);

          // Bevelled cathedral top/left highlight
          ctx.fillStyle = PALETTE.floorHighlight;
          ctx.fillRect(sx, sy, 30, 2);
          ctx.fillRect(sx, sy, 2, 30);

          // Deep mortar bottom/right shadow
          ctx.fillStyle = PALETTE.floorShadow;
          ctx.fillRect(sx, sy + 28, 30, 2);
          ctx.fillRect(sx + 28, sy, 2, 30);

          // Chamfered stone corner nicks
          ctx.fillStyle = PALETTE.floorBase;
          ctx.fillRect(sx, sy, 1, 1);
          ctx.fillRect(sx + 29, sy, 1, 1);
          ctx.fillRect(sx, sy + 29, 1, 1);
          ctx.fillRect(sx + 29, sy + 29, 1, 1);
        }
      }

      // Subtle weathered hairline cracks across flagstones
      ctx.fillStyle = PALETTE.floorShadow;
      ctx.fillRect(9, 12, 8, 1);
      ctx.fillRect(15, 13, 2, 5);
      ctx.fillRect(16, 18, 4, 1);
      ctx.fillRect(74, 43, 10, 1);
      ctx.fillRect(82, 44, 1, 7);
      ctx.fillRect(83, 50, 4, 1);
      ctx.fillRect(42, 104, 8, 1);
      ctx.fillRect(48, 105, 1, 5);
      ctx.fillRect(105, 78, 6, 1);
      ctx.fillRect(109, 79, 2, 6);

      // Tarnished bronze gothic diamond inlays at select flagstone intersections
      const inlays: Array<[number, number]> = [
        [32, 32],
        [96, 96],
      ];
      for (const [ix, iy] of inlays) {
        ctx.fillStyle = PALETTE.floorInlay;
        ctx.fillRect(ix - 3, iy - 1, 6, 2);
        ctx.fillRect(ix - 1, iy - 3, 2, 6);
        ctx.fillRect(ix - 2, iy - 2, 4, 4);
        ctx.fillStyle = PALETTE.floorInlayBright;
        ctx.fillRect(ix - 1, iy - 1, 2, 2);
      }

      // Delicate dark crypt moss accents in mortar joints
      ctx.fillStyle = PALETTE.floorMoss;
      ctx.fillRect(2, 30, 6, 2);
      ctx.fillRect(4, 32, 3, 1);
      ctx.fillRect(34, 1, 5, 2);
      ctx.fillRect(96, 62, 6, 2);
      ctx.fillRect(63, 96, 4, 3);
      ctx.fillRect(120, 31, 5, 2);

      tex.refresh();
    }
  }

  // Fluted gothic cathedral stone column (48x64) with ornate cornice, antique-gold sigil & iron sconce collar
  if (!scene.textures.exists('crypt_pillar')) {
    const tex = scene.textures.createCanvas('crypt_pillar', 48, 64);
    if (tex) {
      const ctx = tex.getContext();
      ctx.imageSmoothingEnabled = false;

      // Dark outer silhouette shadow
      ctx.fillStyle = PALETTE.floorShadow;
      ctx.fillRect(3, 2, 42, 15);
      ctx.fillRect(7, 15, 34, 37);
      ctx.fillRect(3, 50, 42, 12);

      // Main column shaft
      ctx.fillStyle = PALETTE.pillarMid;
      ctx.fillRect(8, 15, 32, 36);

      // Carved vertical flutes (3 recessed stone ribs)
      ctx.fillStyle = PALETTE.pillarLight;
      ctx.fillRect(10, 16, 4, 34);
      ctx.fillRect(18, 16, 4, 34);
      ctx.fillRect(26, 16, 4, 34);
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(14, 16, 2, 34);
      ctx.fillRect(22, 16, 2, 34);
      ctx.fillRect(30, 16, 2, 34);
      ctx.fillRect(34, 16, 6, 34);

      // Ornate sculpted cornice capital
      ctx.fillStyle = PALETTE.pillarCap;
      ctx.fillRect(4, 3, 40, 12);
      ctx.fillStyle = PALETTE.pillarCapTop;
      ctx.fillRect(6, 4, 36, 4);
      ctx.fillStyle = PALETTE.pillarGold;
      ctx.fillRect(6, 10, 36, 2);
      ctx.fillStyle = PALETTE.pillarGoldBright;
      ctx.fillRect(10, 10, 8, 1);
      ctx.fillRect(22, 10, 4, 1);
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(4, 14, 40, 2);

      // Carved antique-gold gothic reliquary sigil on center shaft
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(18, 22, 12, 18);
      ctx.fillStyle = PALETTE.pillarGold;
      ctx.fillRect(23, 23, 2, 16);
      ctx.fillRect(19, 28, 10, 2);
      ctx.fillRect(21, 26, 6, 6);
      ctx.fillStyle = PALETTE.pillarGoldBright;
      ctx.fillRect(23, 27, 2, 4);

      // Wrought-iron torch sconce collar
      ctx.fillStyle = PALETTE.torchMetal;
      ctx.fillRect(16, 42, 16, 3);
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(16, 45, 16, 2);

      // Stepped stone plinth base
      ctx.fillStyle = PALETTE.pillarLight;
      ctx.fillRect(6, 51, 36, 4);
      ctx.fillStyle = PALETTE.pillarCap;
      ctx.fillRect(4, 54, 40, 6);
      ctx.fillStyle = PALETTE.pillarGold;
      ctx.fillRect(8, 53, 32, 1);
      ctx.fillStyle = PALETTE.pillarDark;
      ctx.fillRect(4, 59, 40, 2);

      tex.refresh();
    }
  }

  const torchPalette: PaletteMap = {
    o: PALETTE.enemyOutline,
    w: PALETTE.torchWood,
    d: PALETTE.torchWoodDark,
    m: '#4a4557',
    M: PALETTE.torchMetal,
    g: PALETTE.pillarGold,
    r: PALETTE.flameRed,
    a: PALETTE.flameOrange,
    y: PALETTE.flameYellow,
    h: '#fff9d6',
  };

  drawPixelGrid(
    scene,
    'torch_0',
    [
      '.....hy...',
      '....hyay..',
      '...yaaay..',
      '..rrahyar.',
      '..rraaarr.',
      '..omMMmmo.',
      '...omggo..',
      '....owdo..',
      '....owdo..',
      '....owdo..',
      '....oddo..',
      '.....oo...',
    ],
    torchPalette,
    2
  );

  drawPixelGrid(
    scene,
    'torch_1',
    [
      '....yh....',
      '...yayh...',
      '..ryaaar..',
      '..rayhar..',
      '..rraaarr.',
      '..omMMmmo.',
      '...omggo..',
      '....owdo..',
      '....owdo..',
      '....owdo..',
      '....oddo..',
      '.....oo...',
    ],
    torchPalette,
    2
  );

  if (!scene.textures.exists('torch_glow')) {
    const tex = scene.textures.createCanvas('torch_glow', 176, 176);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(88, 88, 6, 88, 88, 88);
      grad.addColorStop(0, 'rgba(255, 206, 112, 0.40)');
      grad.addColorStop(0.35, 'rgba(255, 148, 54, 0.22)');
      grad.addColorStop(0.68, 'rgba(224, 92, 34, 0.08)');
      grad.addColorStop(1, 'rgba(200, 68, 20, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 176, 176);
      tex.refresh();
    }
  }

  if (!scene.textures.exists('vignette')) {
    const tex = scene.textures.createCanvas('vignette', 960, 540);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createRadialGradient(480, 270, 175, 480, 270, 560);
      grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(0.62, 'rgba(8, 5, 14, 0.22)');
      grad.addColorStop(0.88, 'rgba(6, 4, 11, 0.52)');
      grad.addColorStop(1, 'rgba(4, 2, 8, 0.72)');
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
  // 1. SLIME (Слизень) — dark swamp-jade melee enemy (16x16 -> 32x32)
  const slimePalette: PaletteMap = {
    o: PALETTE.enemyOutline, // dark outline (#120b18)
    d: '#1c3829', // deep swamp-jade shadow
    g: '#2d593e', // dark swamp-jade body
    l: '#4a8059', // muted jade highlight
    w: '#7da889', // damp sheen (avoids Alchemist neon acid clash)
    e: '#e8f59a', // pale yellow eyes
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
      '.ooggoggggoggdo.',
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
      '.ooggoggggogggo.',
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

  // 2. BLOODTHIRSTY RABBIT (Кровожадный кролик) — fast 3/4 profile rusher (16x16 -> 32x32)
  const rabbitPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // dark outline (#120b18)
    d: '#382f42', // dark ashen fur
    f: '#5c5066', // mid ashen fur
    l: '#877994', // light ashen highlight
    p: '#6e3448', // inner ear
    r: '#ff1f44', // bright scarlet eye
    b: '#a8132d', // blood stain on muzzle/paws
    w: '#ffffff', // sharp white fangs
  };

  drawPixelGrid(
    scene,
    'rabbit_0',
    [
      '..ooo...........',
      '..olpoooo.......',
      '...oflppoo......',
      '....odflffoo....',
      '.....olllllfoo..',
      '....olffffllffo.',
      '...offffforrffo.',
      '..odffffofffbbo.',
      '.oolffdddobwwbo.',
      'ollfffddddobbo..',
      'oooddddfffffo...',
      '..ooddddodffo...',
      '..oddo...obbo...',
      '..ooo.....ooo...',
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
      '.oooo...........',
      '..olppoooo......',
      '...odflfffoo....',
      '.....olllllfoo..',
      '....olffffllffo.',
      '...offffforrffo.',
      '..odffffofffbbo.',
      'oolfffdddobwwbo.',
      'olffffddddobbo..',
      '.oodddddffffboo.',
      '.oddo....ooobbo.',
      'oddo........ooo.',
      'ooo.............',
      '................',
      '................',
    ],
    rabbitPalette,
    2
  );

  // 3. SPITTING LLAMA (Плюющаяся лама) — ranged dark brown-ashen enemy (18x20 -> 36x40)
  const llamaPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // dark outline (#120b18)
    s: '#382c36', // dark brown-ashen wool shadow
    w: '#5c4952', // brown-ashen wool main
    l: '#87727c', // ashen wool highlight
    f: '#261c24', // dark snout & hooves
    e: '#ffe838', // manic sulfur eyes
    p: '#e62e4d', // crimson bile drool
    y: '#ffea47', // sulfur froth glint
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
      '....oofpyfwo......',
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
      '....oofpyfwo......',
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

  // Llama crimson-sulfur spit projectile (10x10 -> 20x20, distinct from Alchemist acid)
  drawPixelGrid(
    scene,
    'llama_spit',
    [
      '....oo....',
      '..oorroo..',
      '.oryyyyro.',
      '.rywwwwyr.',
      'orywwwwyro',
      'orywwwwyro',
      '.rywwwwyr.',
      '.oryyyyro.',
      '..oorroo..',
      '....oo....',
    ],
    {
      o: '#3b0818',
      r: '#e62e4d',
      y: '#ffea47',
      w: '#ffffff',
    },
    2
  );

  // 4. GIANT SKELETON HAND (Огромная рука скелета) — first elite boss (28x28 -> 56x56)
  const handPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // dark outline (#120b18)
    s: '#8c7c6e', // shaded ashen bone
    b: '#c7b9a5', // ashen bone main
    l: '#ede4d5', // bright ashen bone ridge
    d: '#4d413b', // deep joint cracks
    c: '#d9183b', // ruby eye outer ring
    r: '#ff2950', // vivid ruby eye core
    w: '#ffd6e0', // hot ruby pupil glint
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
      '.oddobbbbbbdcccccdbbbbbbsso.',
      '..obsbbbbbdccrrrccdbbbbssso.',
      '..oobbbbbbdccrwrccdbbbbssso.',
      '...oobbbbbdccrrrccdbbbbssso.',
      '...oobbbbbbdcccccdbbbbbssso.',
      '....oobbbbbbbddbbbbbbbssso..',
      '....ooobbbbbbbddbbbbbbssso..',
      '.....ooobbbbssddsssbbssso...',
      '......ooosssssddssssssso....',
      '.......ooosssssssssssso.....',
      '........ooooddddddoooo......',
      '.........ooobbbbsbooo.......',
      '.........ooobllbsbooo.......',
      '.........ooobbbbsbooo.......',
      '..........ooossssooo........',
      '...........oooooooo.........',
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
      '.oddobbbbbbdcccccdbbbbbbsso.',
      '..obsbbbbbdccrrrccdbbbbssso.',
      '..oobbbbbbdcrwwwrcdbbbbssso.',
      '...oobbbbbdccrrrccdbbbbssso.',
      '...oobbbbbbdcccccdbbbbbssso.',
      '....oobbbbbbbddbbbbbbbssso..',
      '....ooobbbbbbbddbbbbbbssso..',
      '.....ooobbbbssddsssbbssso...',
      '......ooosssssddssssssso....',
      '.......ooosssssssssssso.....',
      '........ooooddddddoooo......',
      '.........ooobbbbsbooo.......',
      '.........ooobllbsbooo.......',
      '..........ooossssooo........',
      '...........oooooooo.........',
      '............................',
    ],
    handPalette,
    2
  );

  // 5. BLOAT TOAD (Раздутая жаба) — exploding mud-brown pustule mob (20x18 -> 40x36)
  const toadPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // '#120b18'
    d: '#2b2421', // deep mud shadow
    m: '#473d34', // mud-brown skin
    l: '#6b5c4d', // mud highlight
    r: '#b84c00', // inflamed boil rim
    a: '#ff9500', // glowing amber pustule
    y: '#fff056', // bright sulfur boil core
    e: '#ff2950', // furious ruby eyes
  };

  drawPixelGrid(
    scene,
    'bloat_toad_0',
    [
      '....................',
      '....oooo....oooo....',
      '...omllmo..omllmo...',
      '...omeemoooomeemo...',
      '..oommmmmllmmmmmoo..',
      '.ommmraamllmaarmmmo.',
      '.ommrayammmmayarmmo.',
      'ommmraammmmmmaarmmmo',
      'ommddooooooooooddmmo',
      'ommmmdmmmmmmmmddmmmo',
      'omraammmraammmmaarmo',
      'omryammmryammmmayrmo',
      'odmrammdraamddmarmdo',
      '.odddmmmmmmmmmmdddo.',
      '.odmddooodddooddmdo.',
      'oodddo..oooo..odddoo',
      'ooooo..........ooooo',
      '....................',
    ],
    toadPalette,
    2
  );

  drawPixelGrid(
    scene,
    'bloat_toad_1',
    [
      '....oooo....oooo....',
      '...omllmo..omllmo...',
      '...omeemoooomeemo...',
      '..oommllmmmmllmmoo..',
      '.ommraammllmmaarmmo.',
      'ommrayyammmmayyarmmo',
      'ommraaymmllmyyaarmmo',
      'ommdoooooooooooodmmo',
      'ommddmraayyaarmddmmo',
      'omraamryyyyyyrmaarmo',
      'omryyamraaaarmayyrmo',
      'omraammdrrrrdmmaarmo',
      'oddddmmmmmmmmmmddddo',
      '.odddddmmmmmmdddddo.',
      '.odmddooodddooddmdo.',
      '.ooddo..oooo..oddoo.',
      '..ooo..........ooo..',
      '....................',
    ],
    toadPalette,
    2
  );

  // 6. CRYPT GOLEM (Гранитный голем) — armored gravestone monolith (26x26 -> 52x52)
  const golemPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // '#120b18'
    d: '#2a2c3b', // deep granite shadow
    g: '#484d63', // granite mid
    l: '#767e99', // granite light
    h: '#a5aec7', // granite bevel highlight
    r: '#b84214', // carved amber rune outer
    a: '#ff9e2c', // bright amber rune core
    y: '#ffe299', // hot rune spark
  };

  drawPixelGrid(
    scene,
    'crypt_golem_0',
    [
      '..........................',
      '.......oooooooooooo.......',
      '......ohhhhhhhhhhhho......',
      '.....ohllllllllllllgo.....',
      '.....ohlggggggggggdgo.....',
      '.....ohlggdggggdggdgo.....',
      '..oooooggrrrrrrrrggooooo..',
      '.ohhhhoggrraaaarrggohhhho.',
      '.ohllgoggraayyaarggohllgo.',
      '.ohlggoggrraaaarrggohlggo.',
      '.ohlggoggrrrrrrrrggohlggo.',
      '.ohlggogggdggggdgggohlggo.',
      '.ohdggoggggggggggggohdggo.',
      '.ohdggoggggrrrrggggohdggo.',
      '.odddgoggggraarggggodddgo.',
      '.odddgoogggrrrrgggoodddgo.',
      '.ohllgo.ogggddgggo.ohllgo.',
      '.ohgggo.oggggggggo.ohgggo.',
      '.odddgo.ooddddddgo.odddgo.',
      '..oooo..ooggggggoo..oooo..',
      '........ohggoooggo........',
      '........ohggoooggo........',
      '........oggdooogdo........',
      '.......ohggdoooggdo.......',
      '.......oddddooodddo.......',
      '.......oooooooooooo.......',
    ],
    golemPalette,
    2
  );

  drawPixelGrid(
    scene,
    'crypt_golem_1',
    [
      '..........................',
      '..........................',
      '.......oooooooooooo.......',
      '......ohhhhhhhhhhhho......',
      '.....ohllllllllllllgo.....',
      '.....ohlggggggggggdgo.....',
      '.....ohlggdggggdggdgo.....',
      '..oooooggrrrrrrrrggooooo..',
      '.ohhhhoggrraaaarrggohhhho.',
      '.ohllgoggraayyaarggohllgo.',
      '.ohlggoggrayyyyarggohlggo.',
      '.ohlggoggrrrrrrrrggohlggo.',
      '.ohlggogggdggggdgggohlggo.',
      '.ohdggoggggggggggggohdggo.',
      '.ohdggoggggrrrrggggohdggo.',
      '.odddgoggggaaaaggggodddgo.',
      '.odddgoogggrrrrgggoodddgo.',
      '.ohllgo.ogggddgggo.ohllgo.',
      '.ohgggo.oggggggggo.ohgggo.',
      '.odddgo.ooddddddgo.odddgo.',
      '..oooo..ooggggggoo..oooo..',
      '.......ohgggoooggo........',
      '.......oddddoooggo........',
      '.......ooooooooggdo.......',
      '.............oodddo.......',
      '.............oooooo.......',
    ],
    golemPalette,
    2
  );

  // 7. VEIL WRAITH (Призрак вуали) — sharp inverted-triangle shroud (18x22 -> 36x44)
  const wraithPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // '#120b18'
    d: '#1e1233', // deep shroud shadow
    s: '#372159', // shroud mid
    l: '#5a3885', // shroud highlight
    m: '#ebe1f5', // cracked white porcelain mask
    c: '#8f7fa3', // mask crack
    p: '#ff2ea6', // spectral magenta eyes & edges
    g: '#ff9ee0', // hot spectral edge glint
  };

  drawPixelGrid(
    scene,
    'veil_wraith_0',
    [
      '......oooooo......',
      '....oosllllsoo....',
      '...osllssssllso...',
      '..opssmmmmmmsspo..',
      '.ogpssmmcmcmsspgo.',
      'ogpsssmpcmpmssspgo',
      'opsssdommmmodssspo',
      '.opssddsmmsddsspo.',
      '.opssddddddddsspo.',
      '..opssddlsddsspo..',
      '..opssddlsddsspo..',
      '...opssddddsspo...',
      '...opsddssddspo...',
      '....opsddddspo....',
      '....opssddsspo....',
      '.....opsddspo.....',
      '.....opsddspo.....',
      '......opddpo......',
      '......opsspo......',
      '.......oppo.......',
      '........gp........',
      '........p.........',
    ],
    wraithPalette,
    2
  );

  drawPixelGrid(
    scene,
    'veil_wraith_1',
    [
      '..................',
      '......oooooo......',
      '....oosllllsoo....',
      '...osllssssllso...',
      '..opssmmmmmmsspo..',
      '.ogpssmmcmcmsspgo.',
      'ogpsssmpcmpmssspgo',
      'gopssdommmmodsspog',
      '.opssddsmmsddsspo.',
      '..opssddddddsspo..',
      '..opssddlsddsspo..',
      '...opssdllssspo...',
      '...opsddssddspo...',
      '....opsddddspo....',
      '....opssddsspo....',
      '.....opsddspo.....',
      '......opddpo......',
      '......opsdpo......',
      '.......opgo.......',
      '........pg........',
      '.........p........',
      '..................',
    ],
    wraithPalette,
    2
  );

  // 8. CULT GOAT (Козёл-культист) — cherry robe, asymmetric horns, brass ruby staff (22x24 -> 44x48)
  const cultGoatPalette: PaletteMap = {
    o: PALETTE.enemyOutline, // '#120b18'
    d: '#261421', // dark cherry robe
    r: '#472136', // mid cherry robe
    l: '#6e3550', // cherry robe highlight
    h: '#9e9289', // asymmetric goat horns
    s: '#695f58', // horn shade
    f: '#d9cfc7', // pale goat face
    b: '#c9963b', // brass staff & clasp
    k: '#855d1c', // brass shade
    e: '#ff1f4b', // ruby eye
    w: '#ff99ad', // ruby eye highlight
  };

  drawPixelGrid(
    scene,
    'cult_goat_0',
    [
      '..oo.............ooo..',
      '.ohho...........obbbo.',
      '.ohso....ooo...obewbo.',
      '..ohso..ohsho..obeeko.',
      '...ohsoohffho...obbbo.',
      '....ooofffffo....oko..',
      '....oofefeffo....obo..',
      '.....offffffo....obo..',
      '....oorrffrroo...obo..',
      '...orllrrrrllro..obo..',
      '..orllrrbbbrllro.obo..',
      '..orrrrrddrrrrro.obo..',
      '.orrlrrrddrrrrrobbbo..',
      '.orrlrrrddrrrrrrrbko..',
      '.ordrrrrddrrrrrooobo..',
      '..odrrrrddrrrrro.obo..',
      '..odrrrrddrrrrro.obo..',
      '..odrrrddddrrrro.obo..',
      '.odrllrrddrrllro.obo..',
      '.odrrrrddddrrrro.oko..',
      '.odddddddddddddo.obo..',
      '..oddddo..odddo..oko..',
      '..ooooo....oooo..ooo..',
      '......................',
    ],
    cultGoatPalette,
    2
  );

  drawPixelGrid(
    scene,
    'cult_goat_1',
    [
      '..oo............obwbo.',
      '.ohho..........obewebo',
      '.ohso....ooo...obewbko',
      '..ohso..ohsho...obbbo.',
      '...ohsoohffho....oko..',
      '....ooofffffo....obo..',
      '....oofefeffo....obo..',
      '.....offffffo....obo..',
      '....oorrffrroo...obo..',
      '...orllrrrrllro..obo..',
      '..orllrrbbbrllro.obo..',
      '..orrrrrddrrrrrobbbo..',
      '.orrlrrrddrrrrrrrbko..',
      '.orrlrrrddrrrrrooobo..',
      '.ordrrrrddrrrrro.obo..',
      '..odrrrrddrrrrro.obo..',
      '..odrrrrddrrrrro.obo..',
      '.oodrrrddddrrrro.obo..',
      '.odrllrrddrrllro.oko..',
      '.odrrrrddddrrrro.obo..',
      '.odddddddddddddo.oko..',
      '.oodddo....odddo.ooo..',
      '..oooo......oooo......',
      '......................',
    ],
    cultGoatPalette,
    2
  );

  // 9. BELL WARDEN (Звонарь Склепа) — Boss #2: iron cage executioner + cracked fiery bronze bell (38x40 -> 76x80)
  const bellWardenPalette: PaletteMap = {
    o: '#120b18', // deep outline & helmet cage void
    d: '#24212b', // dark wrought iron armor
    i: '#413d4d', // iron armor mid
    l: '#686478', // iron highlight & chains
    c: '#9691a8', // steel chain glint
    r: '#2b1420', // dark executioner tabard
    b: '#54452b', // tarnished bronze shadow
    B: '#7d6741', // bronze bell mid
    g: '#a68c56', // bronze highlight / rim
    p: '#395e55', // verdigris patina
    e: '#ff6a00', // fiery crack outer & cage embers
    y: '#ffe66d', // blazing fire crack core & eyes
  };

  drawPixelGrid(
    scene,
    'bell_warden_0',
    [
      '..................oo..................',
      '.................olco.................',
      '..............oooolloooo..............',
      '.............ollllllllllo.............',
      '............olidodlidodilo............',
      '............olidoooioooilo............',
      '............olidoeyoeyoilo............',
      '............olidoyeoeyoilo............',
      '............olidoooioooilo............',
      '............olidodlidodilo............',
      '....ooo......oliiiiiiiilo......ooo....',
      '...olllo....ooddddddddddoo....olllo...',
      '..oliiilooooilliiiiiiiilliooooliiilo..',
      '.ollliiillloooiiddddddiiooollliiilllo.',
      '.oliiiiiiilldclddddddddlcdlliiiiiillo.',
      '.odiiiiddillocloodddooolcolliddiiiido.',
      '.odddddddildolcoolloolclodliddddddddo.',
      '..ooodddoicloooollllloooociodddooo....',
      '....ooddoilooogggggggggoooloddoo......',
      '....oliiolcogBppBBBBBBbbgoclilo.......',
      '....oliioooggBppBBBBBeybbooiilo.......',
      '....odddooggBBBppBBBeyebbbooddo.......',
      '.....ooocoggBBBBBBBeyyebbbbooo........',
      '......oicoggBBBBBBeyyebbbbbo..........',
      '......oicoggBBBBBeyyebbbbpbo..........',
      '.......oooggBBBBBBeyyebbppbo..........',
      '........oggBBBBBBBBeyyebbbpbo.........',
      '........oggBBBBBBBeyyebbbbbbo.........',
      '........oggBBpBBBeyyebbbbbbbbo........',
      '.......ogggBppBBeyyebbbbbbbbbo........',
      '.......oggggggBgeyyeggggggggggo.......',
      '......ogggggggggeyyeggggggbbgggo......',
      '......obbbbbbbbbeyyebbbbbbbbbbbo......',
      '.......oooooooooeyyoooooooooooo.......',
      '........orrrddooieyooooddrrro.........',
      '........oroiddlooiyooolddioro.........',
      '........o.oidddlooooolldddioo.........',
      '..........oiilldo....odlliiio.........',
      '.........oodddddo....oddddddoo........',
      '.........oooooooo....oooooooo.........',
    ],
    bellWardenPalette,
    2
  );

  drawPixelGrid(
    scene,
    'bell_warden_1',
    [
      '......................................',
      '..................oo..................',
      '.................olco.................',
      '..............oooolloooo..............',
      '.............ollllllllllo.............',
      '............olidodlidodilo............',
      '............olidoooioooilo............',
      '............olidoyyoeyoilo............',
      '............olidoeyoyyoilo............',
      '............olidoooioooilo............',
      '....ooo.....olidodlidodilo.....ooo....',
      '...olllo.....oliiiiiiiilo.....olllo...',
      '..oliiilooooooddddddddddooooolliiilo..',
      '.ollliiillloilliiiiiiiilloollliiilllo.',
      '.oliiiiiiillooiiddddddiioollliiiiillo.',
      '.odiiiiddilldclddddddddlcolliddiiiido.',
      '.odddddddildocloodddooollodliddddddddo',
      '..ooodddoicloolcoolloolcociodddoooo...',
      '....ooddoilooooolllllloooooloddoo.....',
      '....oliiolc.ogggggggggoo..oclilo......',
      '....oliioo.ogBppBBBBBBbbo..oiilo......',
      '....odddo.oggBppBBBBBeybbo..oddo......',
      '.....oooc.oggBBBppBBeyybbbo..oo.......',
      '......oic.oggBBBBBBeyyybbbbo..........',
      '.......oc.oggBBBBBeyyyebbpbo..........',
      '.......oo.oggBBBBBBeyyyeppbo..........',
      '..........oggBBBBBBBeyyyebbbo.........',
      '..........oggBBBBBBeyyyebbbbbo........',
      '..........oggBBpBBeyyyebbbbbbbo.......',
      '.........ogggBppBeyyyebbbbbbbbbo......',
      '.........oggggggBgyyyeggggggggggo.....',
      '........oggggggggeyyeeggggggbbgggo....',
      '........obbbbbbbbeyyeebbbbbbbbbbbo....',
      '.........ooooooooeyyeoooooooooooo.....',
      '........orrrddooooeiyooooddrrro.......',
      '........oroiddlo..oyyooolddioro.......',
      '........o.oidddlo..oeoolldddioo.......',
      '..........oiilldo....odlliiio.........',
      '.........oodddddo....oddddddoo........',
      '.........oooooooo....oooooooo.........',
    ],
    bellWardenPalette,
    2
  );

  // 10. CRIMSON STAG OF THE ABYSS (Багровый Олень Бездны) — Boss #3: charred stag skull, crown antlers + floating sigil, open ribcage + blazing heart (44x48 -> 88x96)
  const crimsonStagPalette: PaletteMap = {
    o: '#120b18', // abyssal outline & hollow
    k: '#332329', // charred dark bone & hooves
    m: '#5c444c', // charred mid bone & antlers
    s: '#947880', // ashen bone highlight & ribs
    b: '#d4c4c8', // pale bone ridge & skull
    d: '#6e0a20', // deep crimson shadow
    r: '#d9113a', // vivid crimson sigil & heart
    p: '#ff476c', // radiant scarlet glow
    w: '#ffe0e8', // blazing pale-rose core
  };

  drawPixelGrid(
    scene,
    'crimson_stag_0',
    [
      '...oo..................................oo...',
      '..obbo.......oo..............oo.......obbo..',
      '..osmo......obbo............obbo......omso..',
      '...osmo.....osmo.....rr.....omso.....omso...',
      '....osmo.....omo....rppd....omo.....omso....',
      '.oo..osmo...oomo...rpwwpr...omoo...omso..oo.',
      'obbo..osmo..omso..rpwwwwpr..osmo..omso..obbo',
      'osmmo..osmooomso.drpwwwwprd.osmooomso..ommso',
      '.oommo..osmmmsmo..rpwwwwpr..omsmmmso..ommoo.',
      '...ommmo.oommmko...rpwwpr...okmmmoo.ommmo...',
      '....oommo..ommko....rppd....okmmo..ommoo....',
      '......ommo.ommko.....rr.....okmmo.ommo......',
      '.......oommommko.....dd.....okmmommoo.......',
      '.........oommmko............okmmmoo.........',
      '..........oomkkkooooooooooookkkmoo..........',
      '...........ookmbbbbbbbbbbbbbbmkoo...........',
      '...........okmbbssssssssssssbbmko...........',
      '..........okmbssorpwossoowprossmko..........',
      '..........okmbsorwwpoooopwwrosbmko..........',
      '...........okmbsorpoobbbooprosmko...........',
      '............okmbsoobbbbbboosbmko............',
      '.............okmbssobssbossbmko.............',
      '..............okmbbsoooosbbmko..............',
      '........oooo...okmbbobobbbmko...oooo........',
      '......ookmmko...okmmbbbbmmko...okmmkoo......',
      '.....okmmssmkko..ookmmmmkoo..okkmmssmko.....',
      '....okmmbbbbmmkkoooooddoooookkmmbbbbmmko....',
      '...okmbbssssbbmmkooodrrdoookmmbbssssbbmko...',
      '...okmbssmmssbbmkooorppprookmbbssmmssbmko...',
      '...okmbmmkkoobbmkooorpwwprokmbbokkmkmbmko...',
      '....okmko..oobbmkoodrpwwprdombboo..okmko....',
      '....ooko..oobbmmkoodrppwprdommmboo..okoo....',
      '..........okmmbbkooodrppproombbmko..........',
      '..........okmbbmkooooodrrooombbmko..........',
      '...........okmmkooooodddddoookmko...........',
      '............okkko..ookmkmkoo.okko...........',
      '.............ooo..okmmbbmmko..oo............',
      '..................okmssssmko................',
      '.................okmmkoommmko...............',
      '................okmmko..okmmko..............',
      '...............okmmko....okmmko.............',
      '..............okmsko......oksmko............',
      '..............okmko........okmko............',
      '.............okmko..........okmko...........',
      '............okkkko..........okkkko..........',
      '............orkkko..........okkkro..........',
      '............okooko..........okooko..........',
      '............oo..oo..........oo..oo..........',
    ],
    crimsonStagPalette,
    2
  );

  drawPixelGrid(
    scene,
    'crimson_stag_1',
    [
      '............................................',
      '...oo..................................oo...',
      '..obbo.......oo......rr......oo.......obbo..',
      '..osmo......obbo....rppd....obbo......omso..',
      '...osmo.....osmo...rpwwpr...omso.....omso...',
      '....osmo.....omo..rpwwwwpr..omo.....omso....',
      '.oo..osmo...oomo.drpwwwwprd.omoo...omso..oo.',
      'obbo..osmo..omso.rpwwwwwwpr.osmo..omso..obbo',
      'osmmo..osmooomso.drpwwwwprd.osmooomso..ommso',
      '.oommo..osmmmsmo..rpwwwwpr..omsmmmso..ommoo.',
      '...ommmo.oommmko...rpwwpr...okmmmoo.ommmo...',
      '....oommo..ommko....rppd....okmmo..ommoo....',
      '......ommo.ommko.....rr.....okmmo.ommo......',
      '.......oommommko.....dd.....okmmommoo.......',
      '.........oommmko............okmmmoo.........',
      '..........oomkkkooooooooooookkkmoo..........',
      '...........ookmbbbbbbbbbbbbbbmkoo...........',
      '...........okmbbssssssssssssbbmko...........',
      '..........okmbssorpwossoowprossmko..........',
      '..........okmbsorwwwpoopwwwrosbmko..........',
      '...........okmbsorpoobbbooprosmko...........',
      '............okmbsoobbbbbboosbmko............',
      '.............okmbssobssbossbmko.............',
      '..............okmbbsoooosbbmko..............',
      '........oooo...okmbbobobbbmko...oooo........',
      '......ookmmko...okmmbbbbmmko...okmmkoo......',
      '.....okmmssmkko..ookmmmmkoo..okkmmssmko.....',
      '....okmmbbbbmmkkoooodrrdoookkmmbbbbmmkko....',
      '...okmbbssssbbmmkooorppprookmmbbssssbbmko...',
      '...okmbssmmssbbmkooorpwwprokmbbssmmssbmko...',
      '...okmbmmkkoobbmkodrpwwwprdkmbbokkmkmbmko...',
      '....okmko..oobbmkodrpwwwprdombboo..okmko....',
      '....ooko..oobbmmkodrppwpprdommmboo..okoo....',
      '..........okmmbbkoodrpppproombbmko..........',
      '..........okmbbmkooodrrprooombbmko..........',
      '...........okmmkooooodddddoookmko...........',
      '............okkko..ookmkmkoo.okko...........',
      '.............ooo..okmmbbmmko..oo............',
      '..................okmssssmko................',
      '.................okmmkoommmko...............',
      '...............okmmko....okmmko.............',
      '..............okmsko......oksmko............',
      '.............okkkko........okmko............',
      '.............orkkko........okmko............',
      '.............okooko........okmko............',
      '.............oo..oo.......okkkko............',
      '..........................okkkro............',
      '..........................okooko............',
    ],
    crimsonStagPalette,
    2
  );

  // Boss & elite projectiles (Packages 3-4)
  // Bone shard in scarlet rim (12x6 -> 24x12)
  drawPixelGrid(
    scene,
    'boss_bone_shard',
    [
      '...ooorr....',
      '.oorbbbrrr..',
      'orbbbbwwwwr.',
      'orbbbbwwwwr.',
      '.oorbbbrrr..',
      '...ooorr....',
    ],
    {
      o: PALETTE.enemyOutline,
      r: '#d9183b',
      b: '#e8e0cf',
      w: '#ffffff',
    },
    2
  );

  // Bronze-fire bell echo rhombus (10x10 -> 20x20)
  drawPixelGrid(
    scene,
    'bell_echo_orb',
    [
      '....oo....',
      '...obbo...',
      '..obyybo..',
      '.obywwybo.',
      'obywwwwybo',
      'obywwwwybo',
      '.obywwybo.',
      '..obyybo..',
      '...obbo...',
      '....oo....',
    ],
    {
      o: '#2b180a',
      b: '#ff6a00',
      y: '#ffe66d',
      w: '#ffffff',
    },
    2
  );

  // Crimson spear projectile (16x6 -> 32x12)
  drawPixelGrid(
    scene,
    'crimson_spear',
    [
      '.........oooo...',
      '.oo.....odrrwo..',
      'oddddddrrrwwwwwo',
      'oddddddrrrwwwwwo',
      '.oo.....odrrwo..',
      '.........oooo...',
    ],
    {
      o: '#260711',
      d: '#d9113a',
      r: '#ff476c',
      w: '#ffe0e8',
    },
    2
  );

  // Emerald-crimson healing heart/orb (10x10 -> 20x20)
  drawPixelGrid(
    scene,
    'heal_orb',
    [
      '...oooo...',
      '.oogllgoo.',
      '.oglwwlgo.',
      'ogrrllrrgo',
      'ogrrrrrrgo',
      'oglrrrrlgo',
      'ogglrrlggo',
      '.oggggggo.',
      '.ooggggoo.',
      '...oooo...',
    ],
    {
      o: '#122e1c',
      g: '#2ecc71',
      l: '#94ffbe',
      w: '#ffffff',
      r: '#ff3b5c',
    },
    2
  );

  // Golden runic boss reliquary (12x12 -> 24x24)
  drawPixelGrid(
    scene,
    'boss_relic',
    [
      '....oooo....',
      '...ogwwgo...',
      '..oodggdoo..',
      '.oogwwwwgoo.',
      'ogwgdrrdgwgo',
      'ogwdrwwrdwgo',
      'ogwgdrrdgwgo',
      '.oogddddgoo.',
      '..oodggdoo..',
      '...ogwwgo...',
      '..ooddddoo..',
      '..oooooooo..',
    ],
    {
      o: '#2e1d08',
      d: '#c98a1c',
      g: '#ffd166',
      w: '#fff6c2',
      r: '#ff2950',
    },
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

  // Regeneration emerald-gold heart-leaf emblem (16x16 -> 32x32)
  drawPixelGrid(
    scene,
    'icon_regen',
    [
      '................',
      '..oooo....oooo..',
      '.ogGGgo..ogGGgo.',
      'ogGdEGgoogGEdGgo',
      'ogdEEwGggGwEEdgo',
      'ogdEwwwEEwwwEdgo',
      'ogdEwwEwwEwwEdgo',
      'ogGdEEwwwwEEdGgo',
      '.ogdEEEwwEEEdgo.',
      '.ogGdEEEEEEddgo.',
      '..ogGdEEEEddgo..',
      '...ogGdEEddgo...',
      '....ogGddGgo....',
      '.....ogGGgo.....',
      '......oooo......',
      '................',
    ],
    {
      o: '#120b18',
      g: '#d8a84e',
      G: '#f2d079',
      d: '#145c3b',
      E: '#52e59a',
      w: '#b8ffd9',
    },
    2
  );
}
