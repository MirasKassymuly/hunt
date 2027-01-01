import Phaser from 'phaser';
import { PALETTE } from '../config/Palette';

export const DUNGEON_TILE_SIZE = 64;
export const DUNGEON_GRID_SIZE = 69; // 69 * 64 = 4416px

export type DungeonTrapKind = 'spike_grate' | 'flame_vent' | 'curse_rune';

export interface DungeonRoom {
  id: number;
  tx: number;
  ty: number;
  tw: number;
  th: number;
  cx: number;
  cy: number;
  isStart: boolean;
}

export interface DungeonRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DungeonTrapPlacement {
  x: number;
  y: number;
  kind: DungeonTrapKind;
  phaseOffsetMs: number;
}

export interface DungeonMap {
  seed: number;
  tileSize: number;
  gridWidth: number;
  gridHeight: number;
  worldWidth: number;
  worldHeight: number;
  tiles: Uint8Array; // 0 = solid wall/void, 1 = walkable floor
  rooms: DungeonRoom[];
  spawnX: number;
  spawnY: number;
  wallColliders: DungeonRect[];
  pillars: Array<{ x: number; y: number }>;
  traps: DungeonTrapPlacement[];
  isWalkableWorld(x: number, y: number, margin?: number): boolean;
  findNearestWalkable(x: number, y: number): { x: number; y: number };
  pickWalkableOffscreenPoint(camView: Phaser.Geom.Rectangle, pad: number): { x: number; y: number };
}

const OUTER_WALL_MARGIN = 2;
const CORRIDOR_WIDTH = 4;
const MAX_PILLARS = 28;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffleInPlace<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function mergeMaskToRects(
  mask: Uint8Array,
  gridWidth: number,
  gridHeight: number,
  tileSize: number
): DungeonRect[] {
  const visited = new Uint8Array(gridWidth * gridHeight);
  const rects: DungeonRect[] = [];

  for (let ty = 0; ty < gridHeight; ty++) {
    const rowOff = ty * gridWidth;
    for (let tx = 0; tx < gridWidth; tx++) {
      const idx = rowOff + tx;
      if (mask[idx] === 0 || visited[idx] === 1) continue;

      let w = 1;
      while (tx + w < gridWidth && mask[rowOff + tx + w] === 1 && visited[rowOff + tx + w] === 0) {
        w++;
      }

      let h = 1;
      let canExpand = true;
      while (ty + h < gridHeight && canExpand) {
        const nextRow = (ty + h) * gridWidth;
        for (let dx = 0; dx < w; dx++) {
          const nIdx = nextRow + tx + dx;
          if (mask[nIdx] === 0 || visited[nIdx] === 1) {
            canExpand = false;
            break;
          }
        }
        if (canExpand) h++;
      }

      for (let dy = 0; dy < h; dy++) {
        const markRow = (ty + dy) * gridWidth;
        for (let dx = 0; dx < w; dx++) {
          visited[markRow + tx + dx] = 1;
        }
      }

      rects.push({
        x: tx * tileSize,
        y: ty * tileSize,
        width: w * tileSize,
        height: h * tileSize,
      });
    }
  }

  return rects;
}

function hasWalkableNeighbor3x3(
  tiles: Uint8Array,
  gridWidth: number,
  gridHeight: number,
  tx: number,
  ty: number
): boolean {
  const minY = Math.max(0, ty - 1);
  const maxY = Math.min(gridHeight - 1, ty + 1);
  const minX = Math.max(0, tx - 1);
  const maxX = Math.min(gridWidth - 1, tx + 1);

  for (let ny = minY; ny <= maxY; ny++) {
    const row = ny * gridWidth;
    for (let nx = minX; nx <= maxX; nx++) {
      if (nx === tx && ny === ty) continue;
      if (tiles[row + nx] === 1) return true;
    }
  }
  return false;
}

export function generateDungeon(seed?: number): DungeonMap {
  const finalSeed =
    seed !== undefined
      ? seed >>> 0
      : (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  const rng = mulberry32(finalSeed);

  const tileSize = DUNGEON_TILE_SIZE;
  const gridWidth = DUNGEON_GRID_SIZE;
  const gridHeight = DUNGEON_GRID_SIZE;
  const worldWidth = gridWidth * tileSize;
  const worldHeight = gridHeight * tileSize;

  const tiles = new Uint8Array(gridWidth * gridHeight);
  const roomMask = new Uint8Array(gridWidth * gridHeight);
  const rooms: DungeonRoom[] = [];

  const carveRect = (tx: number, ty: number, tw: number, th: number, markRoom: boolean): void => {
    const x0 = Math.max(OUTER_WALL_MARGIN, tx);
    const y0 = Math.max(OUTER_WALL_MARGIN, ty);
    const x1 = Math.min(gridWidth - OUTER_WALL_MARGIN - 1, tx + tw - 1);
    const y1 = Math.min(gridHeight - OUTER_WALL_MARGIN - 1, ty + th - 1);

    for (let y = y0; y <= y1; y++) {
      const row = y * gridWidth;
      for (let x = x0; x <= x1; x++) {
        tiles[row + x] = 1;
        if (markRoom) {
          roomMask[row + x] = 1;
        }
      }
    }
  };

  // Room 0: Start Hall centered in the catacomb
  const startRoom: DungeonRoom = {
    id: 0,
    tx: 28,
    ty: 29,
    tw: 13,
    th: 11,
    cx: (28 + 13 * 0.5) * tileSize,
    cy: (29 + 11 * 0.5) * tileSize,
    isStart: true,
  };
  rooms.push(startRoom);
  carveRect(startRoom.tx, startRoom.ty, startRoom.tw, startRoom.th, true);

  // Additional 14–18 rooms with at least 3-tile wall gap between rooms
  const targetExtraRooms = randInt(rng, 14, 18);
  const minTile = 3;
  const maxTileExclusive = 66; // [3..65]
  const roomGap = 3;

  for (let attempt = 0; attempt < 180 && rooms.length < 1 + targetExtraRooms; attempt++) {
    const tw = randInt(rng, 7, 13);
    const th = randInt(rng, 7, 11);
    const tx = randInt(rng, minTile, maxTileExclusive - tw);
    const ty = randInt(rng, minTile, maxTileExclusive - th);

    let overlaps = false;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (
        tx < r.tx + r.tw + roomGap &&
        tx + tw + roomGap > r.tx &&
        ty < r.ty + r.th + roomGap &&
        ty + th + roomGap > r.ty
      ) {
        overlaps = true;
        break;
      }
    }

    if (overlaps) continue;

    const room: DungeonRoom = {
      id: rooms.length,
      tx,
      ty,
      tw,
      th,
      cx: (tx + tw * 0.5) * tileSize,
      cy: (ty + th * 0.5) * tileSize,
      isStart: false,
    };
    rooms.push(room);
    carveRect(room.tx, room.ty, room.tw, room.th, true);
  }

  // Wide 4-tile L-shaped corridors
  const carveHorizontalSpan = (xA: number, xB: number, centerY: number): void => {
    const minX = Math.min(xA, xB);
    const maxX = Math.max(xA, xB);
    const startY = centerY - Math.floor(CORRIDOR_WIDTH / 2);
    carveRect(minX, startY, maxX - minX + 1, CORRIDOR_WIDTH, false);
  };

  const carveVerticalSpan = (yA: number, yB: number, centerX: number): void => {
    const minY = Math.min(yA, yB);
    const maxY = Math.max(yA, yB);
    const startX = centerX - Math.floor(CORRIDOR_WIDTH / 2);
    carveRect(startX, minY, CORRIDOR_WIDTH, maxY - minY + 1, false);
  };

  const carveCorridorBetween = (a: DungeonRoom, b: DungeonRoom): void => {
    const ax = Math.floor(a.tx + a.tw * 0.5);
    const ay = Math.floor(a.ty + a.th * 0.5);
    const bx = Math.floor(b.tx + b.tw * 0.5);
    const by = Math.floor(b.ty + b.th * 0.5);
    const half = Math.floor(CORRIDOR_WIDTH / 2);

    if (rng() < 0.5) {
      carveHorizontalSpan(ax, bx, ay);
      carveVerticalSpan(ay, by, bx);
      carveRect(bx - half, ay - half, CORRIDOR_WIDTH, CORRIDOR_WIDTH, false);
    } else {
      carveVerticalSpan(ay, by, ax);
      carveHorizontalSpan(ax, bx, by);
      carveRect(ax - half, by - half, CORRIDOR_WIDTH, CORRIDOR_WIDTH, false);
    }
  };

  // Prim's MST to guarantee full connectivity across all rooms
  const connectedIds: number[] = [0];
  const unconnectedIds: number[] = [];
  for (let i = 1; i < rooms.length; i++) {
    unconnectedIds.push(i);
  }
  const edgeKeys = new Set<string>();
  const makeEdgeKey = (a: number, b: number): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

  while (unconnectedIds.length > 0) {
    let bestConnected = connectedIds[0];
    let bestUnconnectedIdx = 0;
    let bestDistSq = Number.POSITIVE_INFINITY;

    for (let ci = 0; ci < connectedIds.length; ci++) {
      const ra = rooms[connectedIds[ci]];
      for (let ui = 0; ui < unconnectedIds.length; ui++) {
        const rb = rooms[unconnectedIds[ui]];
        const dx = ra.cx - rb.cx;
        const dy = ra.cy - rb.cy;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestConnected = ra.id;
          bestUnconnectedIdx = ui;
        }
      }
    }

    const nextId = unconnectedIds[bestUnconnectedIdx];
    unconnectedIds.splice(bestUnconnectedIdx, 1);
    connectedIds.push(nextId);

    carveCorridorBetween(rooms[bestConnected], rooms[nextId]);
    edgeKeys.add(makeEdgeKey(bestConnected, nextId));
  }

  // Add ~35% extra loop corridors between nearby room pairs (< 26 tiles apart)
  const maxLoopDistSq = (26 * tileSize) * (26 * tileSize);
  for (let i = 0; i < rooms.length; i++) {
    const ra = rooms[i];
    for (let j = i + 1; j < rooms.length; j++) {
      const key = makeEdgeKey(ra.id, rooms[j].id);
      if (edgeKeys.has(key)) continue;
      const rb = rooms[j];
      const dx = ra.cx - rb.cx;
      const dy = ra.cy - rb.cy;
      if (dx * dx + dy * dy < maxLoopDistSq && rng() < 0.35) {
        carveCorridorBetween(ra, rb);
        edgeKeys.add(key);
      }
    }
  }

  // Merged border wall colliders
  const borderWallMask = new Uint8Array(gridWidth * gridHeight);
  for (let ty = 0; ty < gridHeight; ty++) {
    const row = ty * gridWidth;
    for (let tx = 0; tx < gridWidth; tx++) {
      if (tiles[row + tx] === 0 && hasWalkableNeighbor3x3(tiles, gridWidth, gridHeight, tx, ty)) {
        borderWallMask[row + tx] = 1;
      }
    }
  }
  const wallColliders = mergeMaskToRects(borderWallMask, gridWidth, gridHeight, tileSize);

  // Pillars & torches (symmetric, never blocking corridor openings, capped at MAX_PILLARS)
  const pillars: Array<{ x: number; y: number }> = [];

  const isPillarClearOfDoorways = (room: DungeonRoom, px: number, py: number): boolean => {
    const ptx = Math.floor(px / tileSize);
    const pty = Math.floor(py / tileSize);
    // Ensure 3x3 around pillar is walkable floor
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = ptx + dx;
        const ny = pty + dy;
        if (nx < 0 || ny < 0 || nx >= gridWidth || ny >= gridHeight) return false;
        if (tiles[ny * gridWidth + nx] !== 1) return false;
      }
    }

    // Check adjacent perimeter walls so we don't obstruct a corridor mouth
    const topWallY = room.ty - 1;
    const botWallY = room.ty + room.th;
    const leftWallX = room.tx - 1;
    const rightWallX = room.tx + room.tw;

    if (pty - room.ty <= 3 && topWallY >= 0) {
      for (let x = ptx - 1; x <= ptx + 1; x++) {
        if (x >= 0 && x < gridWidth && tiles[topWallY * gridWidth + x] === 1) return false;
      }
    }
    if (room.ty + room.th - 1 - pty <= 3 && botWallY < gridHeight) {
      for (let x = ptx - 1; x <= ptx + 1; x++) {
        if (x >= 0 && x < gridWidth && tiles[botWallY * gridWidth + x] === 1) return false;
      }
    }
    if (ptx - room.tx <= 3 && leftWallX >= 0) {
      for (let y = pty - 1; y <= pty + 1; y++) {
        if (y >= 0 && y < gridHeight && tiles[y * gridWidth + leftWallX] === 1) return false;
      }
    }
    if (room.tx + room.tw - 1 - ptx <= 3 && rightWallX < gridWidth) {
      for (let y = pty - 1; y <= pty + 1; y++) {
        if (y >= 0 && y < gridHeight && tiles[y * gridWidth + rightWallX] === 1) return false;
      }
    }

    return true;
  };

  // Start Hall: 4 symmetric corner pillars inset 3 tiles from edges
  {
    const lx = (startRoom.tx + 3) * tileSize;
    const rx = (startRoom.tx + startRoom.tw - 3) * tileSize;
    const ty = (startRoom.ty + 3) * tileSize;
    const by = (startRoom.ty + startRoom.th - 3) * tileSize;
    pillars.push({ x: lx, y: ty }, { x: rx, y: ty }, { x: lx, y: by }, { x: rx, y: by });
  }

  // Other large rooms (tw >= 9 && th >= 9): 2 or 4 symmetric pillars inset 3 tiles
  const minCenterDistSq = 160 * 160;
  for (let i = 1; i < rooms.length && pillars.length < MAX_PILLARS; i++) {
    const r = rooms[i];
    if (r.tw < 9 || r.th < 9) continue;

    const lx = (r.tx + 3) * tileSize;
    const rx = (r.tx + r.tw - 3) * tileSize;
    const ty = (r.ty + 3) * tileSize;
    const by = (r.ty + r.th - 3) * tileSize;

    const candidates: Array<{ x: number; y: number }> =
      r.tw >= 11 && r.th >= 10 && rng() < 0.65
        ? [
            { x: lx, y: ty },
            { x: rx, y: ty },
            { x: lx, y: by },
            { x: rx, y: by },
          ]
        : rng() < 0.5
          ? [
              { x: lx, y: ty },
              { x: rx, y: by },
            ]
          : [
              { x: rx, y: ty },
              { x: lx, y: by },
            ];

    let allValid = true;
    for (let c = 0; c < candidates.length; c++) {
      const pt = candidates[c];
      const dx = pt.x - r.cx;
      const dy = pt.y - r.cy;
      if (dx * dx + dy * dy < minCenterDistSq || !isPillarClearOfDoorways(r, pt.x, pt.y)) {
        allValid = false;
        break;
      }
    }

    if (allValid && pillars.length + candidates.length <= MAX_PILLARS) {
      for (let c = 0; c < candidates.length; c++) {
        pillars.push(candidates[c]);
      }
    }
  }

  // Tactical trap placements (24–32 traps) in corridors & hall doorways/flanks
  const spawnX = startRoom.cx;
  const spawnY = startRoom.cy;
  const spawnSafeSq = 300 * 300;
  const pillarSafeSq = 90 * 90;
  const trapSpacingSq = 180 * 180;

  const primaryTrapCandidates: Array<{ x: number; y: number }> = [];
  const flankTrapCandidates: Array<{ x: number; y: number }> = [];

  for (let ty = OUTER_WALL_MARGIN; ty < gridHeight - OUTER_WALL_MARGIN; ty++) {
    const row = ty * gridWidth;
    for (let tx = OUTER_WALL_MARGIN; tx < gridWidth - OUTER_WALL_MARGIN; tx++) {
      const idx = row + tx;
      if (tiles[idx] !== 1) continue;

      const wx = (tx + 0.5) * tileSize;
      const wy = (ty + 0.5) * tileSize;

      const sdx = wx - spawnX;
      const sdy = wy - spawnY;
      if (sdx * sdx + sdy * sdy < spawnSafeSq) continue;

      let nearPillar = false;
      for (let p = 0; p < pillars.length; p++) {
        const pdx = wx - pillars[p].x;
        const pdy = wy - pillars[p].y;
        if (pdx * pdx + pdy * pdy < pillarSafeSq) {
          nearPillar = true;
          break;
        }
      }
      if (nearPillar) continue;

      // Check if corridor tile (outside all room interiors)
      if (roomMask[idx] === 0) {
        primaryTrapCandidates.push({ x: wx, y: wy });
        continue;
      }

      // Check if hall doorway (inside a room directly adjacent to a corridor tile)
      const adjCorridor =
        (tiles[row + tx - 1] === 1 && roomMask[row + tx - 1] === 0) ||
        (tiles[row + tx + 1] === 1 && roomMask[row + tx + 1] === 0) ||
        (tiles[(ty - 1) * gridWidth + tx] === 1 && roomMask[(ty - 1) * gridWidth + tx] === 0) ||
        (tiles[(ty + 1) * gridWidth + tx] === 1 && roomMask[(ty + 1) * gridWidth + tx] === 0);

      if (adjCorridor) {
        primaryTrapCandidates.push({ x: wx, y: wy });
        continue;
      }

      // Hall flank (inside a room, 1 tile away from a wall)
      const adjWall =
        tiles[row + tx - 1] === 0 ||
        tiles[row + tx + 1] === 0 ||
        tiles[(ty - 1) * gridWidth + tx] === 0 ||
        tiles[(ty + 1) * gridWidth + tx] === 0;
      if (!adjWall) {
        const twoFromWall =
          (tx >= 2 && tiles[row + tx - 2] === 0) ||
          (tx + 2 < gridWidth && tiles[row + tx + 2] === 0) ||
          (ty >= 2 && tiles[(ty - 2) * gridWidth + tx] === 0) ||
          (ty + 2 < gridHeight && tiles[(ty + 2) * gridWidth + tx] === 0);
        if (twoFromWall) {
          flankTrapCandidates.push({ x: wx, y: wy });
        }
      }
    }
  }

  shuffleInPlace(primaryTrapCandidates, rng);
  shuffleInPlace(flankTrapCandidates, rng);

  const targetTraps = randInt(rng, 24, 32);
  const traps: DungeonTrapPlacement[] = [];

  const tryPlaceFromList = (list: Array<{ x: number; y: number }>): void => {
    for (let i = 0; i < list.length && traps.length < targetTraps; i++) {
      const c = list[i];
      let tooClose = false;
      for (let t = 0; t < traps.length; t++) {
        const dx = c.x - traps[t].x;
        const dy = c.y - traps[t].y;
        if (dx * dx + dy * dy < trapSpacingSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const roll = rng();
      const kind: DungeonTrapKind =
        roll < 0.45 ? 'spike_grate' : roll < 0.8 ? 'flame_vent' : 'curse_rune';

      traps.push({
        x: c.x,
        y: c.y,
        kind,
        phaseOffsetMs: Math.floor(rng() * 3600),
      });
    }
  };

  tryPlaceFromList(primaryTrapCandidates);
  tryPlaceFromList(flankTrapCandidates);

  // Zero-GC scratch point returned by walkability queries
  const scratchPoint = { x: spawnX, y: spawnY };

  const isTileWalkable = (tx: number, ty: number): boolean => {
    if (tx < 0 || ty < 0 || tx >= gridWidth || ty >= gridHeight) return false;
    return tiles[ty * gridWidth + tx] === 1;
  };

  const isWalkableWorld = (x: number, y: number, margin = 16): boolean => {
    const left = Math.floor((x - margin) / tileSize);
    const right = Math.floor((x + margin) / tileSize);
    const top = Math.floor((y - margin) / tileSize);
    const bottom = Math.floor((y + margin) / tileSize);
    return (
      isTileWalkable(left, top) &&
      isTileWalkable(right, top) &&
      isTileWalkable(left, bottom) &&
      isTileWalkable(right, bottom)
    );
  };

  const findNearestWalkable = (x: number, y: number): { x: number; y: number } => {
    if (isWalkableWorld(x, y, 16)) {
      scratchPoint.x = x;
      scratchPoint.y = y;
      return scratchPoint;
    }

    const baseTx = Math.floor(x / tileSize);
    const baseTy = Math.floor(y / tileSize);

    for (let r = 1; r <= 12; r++) {
      let found = false;
      let bestX = spawnX;
      let bestY = spawnY;
      let bestDistSq = Number.POSITIVE_INFINITY;

      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const tx = baseTx + dx;
          const ty = baseTy + dy;
          if (!isTileWalkable(tx, ty)) continue;

          const wx = (tx + 0.5) * tileSize;
          const wy = (ty + 0.5) * tileSize;
          const ddx = wx - x;
          const ddy = wy - y;
          const dSq = ddx * ddx + ddy * ddy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestX = wx;
            bestY = wy;
            found = true;
          }
        }
      }

      if (found) {
        scratchPoint.x = bestX;
        scratchPoint.y = bestY;
        return scratchPoint;
      }
    }

    scratchPoint.x = spawnX;
    scratchPoint.y = spawnY;
    return scratchPoint;
  };

  const pickWalkableOffscreenPoint = (
    camView: Phaser.Geom.Rectangle,
    pad: number
  ): { x: number; y: number } => {
    for (let i = 0; i < 20; i++) {
      const p = (i & 1) === 0 ? pad : pad + 64;
      const edge = Math.floor(Math.random() * 4);
      let sx = 0;
      let sy = 0;
      if (edge === 0) {
        sx = camView.left - p + Math.random() * (camView.width + p * 2);
        sy = camView.top - p;
      } else if (edge === 1) {
        sx = camView.left - p + Math.random() * (camView.width + p * 2);
        sy = camView.bottom + p;
      } else if (edge === 2) {
        sx = camView.left - p;
        sy = camView.top - p + Math.random() * (camView.height + p * 2);
      } else {
        sx = camView.right + p;
        sy = camView.top - p + Math.random() * (camView.height + p * 2);
      }

      if (isWalkableWorld(sx, sy, 22)) {
        scratchPoint.x = sx;
        scratchPoint.y = sy;
        return scratchPoint;
      }
    }

    const cx = camView.centerX;
    const cy = camView.centerY;
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 340 + Math.random() * 180;
      const sx = cx + Math.cos(angle) * dist;
      const sy = cy + Math.sin(angle) * dist;
      if (isWalkableWorld(sx, sy, 22)) {
        scratchPoint.x = sx;
        scratchPoint.y = sy;
        return scratchPoint;
      }
    }

    return findNearestWalkable(cx, cy);
  };

  return {
    seed: finalSeed,
    tileSize,
    gridWidth,
    gridHeight,
    worldWidth,
    worldHeight,
    tiles,
    rooms,
    spawnX,
    spawnY,
    wallColliders,
    pillars,
    traps,
    isWalkableWorld,
    findNearestWalkable,
    pickWalkableOffscreenPoint,
  };
}

export function renderDungeonWalls(
  scene: Phaser.Scene,
  dungeon: DungeonMap
): Phaser.GameObjects.Graphics {
  const gfx = scene.add.graphics().setDepth(5);
  const { tiles, gridWidth, gridHeight, tileSize } = dungeon;

  // 1. Fill all solid void/wall regions using greedy merged rectangles
  const voidMask = new Uint8Array(gridWidth * gridHeight);
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] === 0) voidMask[i] = 1;
  }
  const voidRects = mergeMaskToRects(voidMask, gridWidth, gridHeight, tileSize);

  gfx.fillStyle(0x07050c, 1);
  for (let i = 0; i < voidRects.length; i++) {
    const r = voidRects[i];
    gfx.fillRect(r.x, r.y, r.width, r.height);
  }

  // 2. Render Obsidian Reliquary gothic stone wall faces on border walls
  const isFloor = (tx: number, ty: number): boolean => {
    if (tx < 0 || ty < 0 || tx >= gridWidth || ty >= gridHeight) return false;
    return tiles[ty * gridWidth + tx] === 1;
  };

  const bevelTopOffset = Math.round(tileSize * 0.44);
  const bevelHeight = tileSize - bevelTopOffset;
  const halfBrickY = bevelTopOffset + Math.round(bevelHeight * 0.52);

  for (let ty = 0; ty < gridHeight; ty++) {
    const row = ty * gridWidth;
    for (let tx = 0; tx < gridWidth; tx++) {
      if (tiles[row + tx] !== 0) continue;
      if (!hasWalkableNeighbor3x3(tiles, gridWidth, gridHeight, tx, ty)) continue;

      const x = tx * tileSize;
      const y = ty * tileSize;
      const southFloor = isFloor(tx, ty + 1);
      const northFloor = isFloor(tx, ty - 1);
      const westFloor = isFloor(tx - 1, ty);
      const eastFloor = isFloor(tx + 1, ty);

      // Wall top cap
      gfx.fillStyle(0x1b1528, 1);
      gfx.fillRect(x, y, tileSize, tileSize);

      // Subtle recessed stone cap panel
      gfx.fillStyle(0x151022, 0.72);
      gfx.fillRect(x + 4, y + 4, tileSize - 8, southFloor ? bevelTopOffset - 6 : tileSize - 8);

      // South-facing masonry brick bevel when floor is directly below
      if (southFloor) {
        gfx.fillStyle(0x2a213d, 1);
        gfx.fillRect(x, y + bevelTopOffset, tileSize, bevelHeight);

        // Mortar horizontal seams & contact shadow along floor
        gfx.fillStyle(0x0d0914, 0.92);
        gfx.fillRect(x, y + halfBrickY, tileSize, 2);
        gfx.fillRect(x, y + tileSize - 4, tileSize, 4);

        // Staggered vertical brick joints
        const stagger = (tx & 1) === 0 ? 16 : 28;
        const seam2 = stagger === 16 ? 48 : 56;
        const seam3 = stagger === 16 ? 32 : 12;
        gfx.fillRect(x + stagger, y + bevelTopOffset, 2, halfBrickY - bevelTopOffset);
        gfx.fillRect(x + seam2, y + bevelTopOffset, 2, halfBrickY - bevelTopOffset);
        gfx.fillRect(x + seam3, y + halfBrickY, 2, bevelHeight - (halfBrickY - bevelTopOffset) - 4);

        // Tarnished-gold gothic cornice trim along top of south wall face
        gfx.fillStyle(PALETTE.uiGoldDark, 0.75);
        gfx.fillRect(x, y + bevelTopOffset - 2, tileSize, 2);
      }

      // Crisp dark mortar & tarnished-gold edge trim along other floor-facing borders
      if (northFloor) {
        gfx.fillStyle(0x0d0914, 0.9);
        gfx.fillRect(x, y, tileSize, 3);
        gfx.fillStyle(PALETTE.uiGoldDark, 0.55);
        gfx.fillRect(x, y + 3, tileSize, 1);
      }
      if (westFloor) {
        gfx.fillStyle(0x0d0914, 0.88);
        gfx.fillRect(x, y, 3, tileSize);
        gfx.fillStyle(PALETTE.uiGoldDark, 0.5);
        gfx.fillRect(x + 3, y, 1, tileSize);
      }
      if (eastFloor) {
        gfx.fillStyle(0x0d0914, 0.88);
        gfx.fillRect(x + tileSize - 3, y, 3, tileSize);
        gfx.fillStyle(PALETTE.uiGoldDark, 0.5);
        gfx.fillRect(x + tileSize - 4, y, 1, tileSize);
      }
    }
  }

  return gfx;
}
