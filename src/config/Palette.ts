/**
 * Unified Dark Fantasy palette (inspired by Lospec Obsidian / SLSO8).
 * Rule: muted, low-saturation dark environment so player, projectiles,
 * loot, and enemies pop with unmistakable visual hierarchy.
 */
export const PALETTE = {
  // Environment (muted dark slate & indigo)
  bgHex: '#0b0912',
  bgNum: 0x0b0912,
  floorBase: '#15121f',
  floorStoneA: '#1b1727',
  floorStoneB: '#181423',
  floorStoneC: '#1d192b',
  floorHighlight: '#252036',
  floorShadow: '#0f0c17',
  floorMoss: '#1e2c26',
  wallBorder: 0x3b3154,

  // Pillars & architecture
  pillarDark: '#1c1828',
  pillarMid: '#2a243b',
  pillarLight: '#3d3554',
  pillarCap: '#4c4369',
  pillarCapTop: '#615685',
  pillarRune: '#4a6a8a',

  // Warm torchlight
  torchWood: '#5c3c24',
  torchWoodDark: '#382214',
  torchMetal: '#757085',
  flameRed: '#d94526',
  flameOrange: '#ff8c2b',
  flameYellow: '#ffe570',

  // Hero & arcane magic (vivid cyan + gold trim)
  mageHoodDark: '#231738',
  mageHoodMid: '#432a6e',
  mageHoodLight: '#67449e',
  mageFace: '#0e0a17',
  mageEye: '#72f3ff',
  mageRobeDark: '#291b45',
  mageRobeMid: '#3c2763',
  mageGold: '#e5b24c',
  mageStaff: '#6e4a2e',
  mageBoot: '#171124',

  arcaneOuter: '#2b5cff',
  arcaneMid: '#389eff',
  arcaneCore: '#7cf0ff',
  arcaneHot: '#e3fcff',
  arcaneNum: 0x6ce8ff,

  // Future combat accents (Stage 2+)
  dangerCrimson: 0xe63946,
  slimeLime: 0x65d654,
  xpCyan: 0x4cc9f0,
  goldCoin: 0xffd166,

  // Enemy color grammar & threat telegraphs
  enemyOutline: '#120b18',
  threatRuby: 0xff2950,
  threatAmber: 0xff9500,
  threatSulfur: 0xfff056,
  threatMagenta: 0xff2ea6,
  threatBronze: 0xff6a00,
} as const;
