/**
 * Unified Dark Fantasy palette — «Obsidian Reliquary / Candlelit Gothic».
 * Rule: muted, low-saturation dark environment so player, projectiles,
 * loot, and enemies pop with unmistakable visual hierarchy.
 */
export const PALETTE = {
  // Environment (muted obsidian-slate & weathered cathedral stone)
  bgHex: '#0a0810',
  bgNum: 0x0a0810,
  floorBase: '#120f1a',
  floorStoneA: '#181422',
  floorStoneB: '#15111e',
  floorStoneC: '#1b1626',
  floorHighlight: '#241e33',
  floorShadow: '#0d0a14',
  floorMoss: '#1b2923',
  floorInlay: '#2b2218',
  floorInlayBright: '#473723',
  wallBorder: 0x3a2f4d,
  wallBorderBrass: 0x8f6f36,

  // Pillars & architecture
  pillarDark: '#171322',
  pillarMid: '#262036',
  pillarLight: '#38304d',
  pillarCap: '#463d5e',
  pillarCapTop: '#5b5078',
  pillarRune: '#4a6a8a',
  pillarGold: '#9e7b3c',
  pillarGoldBright: '#d4ae60',

  // Warm candlelit torchlight
  torchWood: '#5c3c24',
  torchWoodDark: '#362013',
  torchMetal: '#6e687d',
  flameRed: '#d94526',
  flameOrange: '#ff8c2b',
  flameYellow: '#ffe885',

  // Hero & arcane magic (vivid cyan + antique gold trim)
  mageHoodDark: '#1f1433',
  mageHoodMid: '#3d2566',
  mageHoodLight: '#634099',
  mageFace: '#0d0914',
  mageEye: '#72f3ff',
  mageRobeDark: '#24183d',
  mageRobeMid: '#38245e',
  mageGold: '#e5b24c',
  mageStaff: '#6e4a2e',
  mageBoot: '#171124',

  arcaneOuter: '#2b5cff',
  arcaneMid: '#389eff',
  arcaneCore: '#7cf0ff',
  arcaneHot: '#e3fcff',
  arcaneNum: 0x6ce8ff,

  // Combat accents
  dangerCrimson: 0xc92842,
  slimeLime: 0x65d654,
  xpCyan: 0x6ce8ff,
  goldCoin: 0xe8c26d,

  // Enemy color grammar & threat telegraphs
  enemyOutline: '#120b18',
  threatRuby: 0xff2950,
  threatAmber: 0xff9500,
  threatSulfur: 0xfff056,
  threatMagenta: 0xff2ea6,
  threatBronze: 0xff6a00,

  // Obsidian Reliquary UI Identity
  uiObsidianDeep: 0x0a0810,
  uiPanelBg: 0x0e0a16,
  uiPanelCard: 0x161121,
  uiPanelHover: 0x241c33,
  uiPanelSelected: 0x261a36,
  uiTrough: 0x120d1c,
  uiDivider: 0x4a3b5c,

  uiGoldDark: 0x705324,
  uiGoldMid: 0x8f6f36,
  uiGoldBrass: 0xc99c46,
  uiGoldBright: 0xe8c26d,

  uiCrimson: 0xc92842,
  uiCrimsonDark: 0x3f101e,
  uiCrimsonHover: 0x5c182c,
  uiCrimsonBright: 0xff4d6d,

  uiParchmentHex: '#f3ead8',
  uiParchmentMutedHex: '#c4b8a6',
  uiParchmentDimHex: '#877c72',
  uiGoldHex: '#f0c76e',
  uiGoldMutedHex: '#c9a66b',
  uiCrimsonHex: '#e84860',
  uiEmeraldHex: '#7de89c',
  uiCyanHex: '#7cf0ff',
} as const;

export interface ReliquaryGraphics {
  lineStyle(lineWidth: number, color: number, alpha?: number): unknown;
  fillStyle(color: number, alpha?: number): unknown;
  strokeRect(x: number, y: number, width: number, height: number): unknown;
  fillRect(x: number, y: number, width: number, height: number): unknown;
  lineBetween(x1: number, y1: number, x2: number, y2: number): unknown;
}

export interface ReliquaryFrameOptions {
  cornerSize?: number;
  brassColor?: number;
  accentColor?: number;
  innerRule?: boolean;
  alpha?: number;
}

/**
 * Draws handcrafted gothic brass L-corner filigree brackets + optional inner hairline
 * onto a single static Phaser Graphics layer (Zero-GC per frame).
 * Coordinates (cx, cy) are the panel center, matching Phaser Rectangle origins (0.5, 0.5).
 */
export function drawReliquaryFrame(
  g: ReliquaryGraphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  opts: ReliquaryFrameOptions = {}
): void {
  const corner = opts.cornerSize ?? 10;
  const brass = opts.brassColor ?? PALETTE.uiGoldBrass;
  const accent = opts.accentColor ?? PALETTE.uiGoldBright;
  const alpha = opts.alpha ?? 0.92;
  const left = Math.round(cx - w / 2);
  const right = Math.round(cx + w / 2);
  const top = Math.round(cy - h / 2);
  const bottom = Math.round(cy + h / 2);

  if (opts.innerRule !== false && w >= 48 && h >= 28) {
    g.lineStyle(1, PALETTE.uiGoldDark, alpha * 0.42);
    g.strokeRect(left + 4, top + 4, w - 8, h - 8);
  }

  // Outer brass L-brackets at all 4 corners
  g.lineStyle(2, brass, alpha);
  // Top-left
  g.lineBetween(left - 1, top + corner, left - 1, top - 1);
  g.lineBetween(left - 1, top - 1, left + corner, top - 1);
  // Top-right
  g.lineBetween(right - corner, top - 1, right + 1, top - 1);
  g.lineBetween(right + 1, top - 1, right + 1, top + corner);
  // Bottom-left
  g.lineBetween(left - 1, bottom - corner, left - 1, bottom + 1);
  g.lineBetween(left - 1, bottom + 1, left + corner, bottom + 1);
  // Bottom-right
  g.lineBetween(right - corner, bottom + 1, right + 1, bottom + 1);
  g.lineBetween(right + 1, bottom + 1, right + 1, bottom - corner);

  // Bright gold corner studs (2x2 rivets)
  g.fillStyle(accent, alpha);
  g.fillRect(left - 2, top - 2, 3, 3);
  g.fillRect(right - 1, top - 2, 3, 3);
  g.fillRect(left - 2, bottom - 1, 3, 3);
  g.fillRect(right - 1, bottom - 1, 3, 3);
}

/**
 * Draws a centered gothic ornamental horizontal rule with a brass center diamond: ──── ❖ ────
 */
export function drawOrnamentalRule(
  g: ReliquaryGraphics,
  cx: number,
  y: number,
  halfWidth: number,
  color: number = PALETTE.uiGoldBrass,
  alpha = 0.8
): void {
  const ry = Math.round(y);
  const gap = 10;
  g.lineStyle(1, color, alpha * 0.65);
  g.lineBetween(cx - halfWidth, ry, cx - gap, ry);
  g.lineBetween(cx + gap, ry, cx + halfWidth, ry);

  // Small end-caps
  g.fillStyle(color, alpha * 0.85);
  g.fillRect(cx - halfWidth - 1, ry - 1, 2, 2);
  g.fillRect(cx + halfWidth - 1, ry - 1, 2, 2);

  // Center filigree diamond
  g.fillStyle(PALETTE.uiGoldBright, alpha);
  g.fillRect(cx - 1, ry - 3, 2, 6);
  g.fillRect(cx - 3, ry - 1, 6, 2);
  g.fillStyle(color, alpha);
  g.fillRect(cx - 2, ry - 2, 4, 4);
}
