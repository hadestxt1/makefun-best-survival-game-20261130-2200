// Emberfall Hollow — building the tile world.
//
// A seeded island of meadow, pine stands, rock outcrops, berry thickets
// and a lake or two. Everything the wanderer can gather stands on this
// grid; builds (campfires, fences) join it as the game goes on.

import { hash01, makeRng, makeValueNoise } from './seeded-random.js';

export const TILE = 32;
export const WORLD_W = 72;
export const WORLD_H = 54;

export const TERRAIN = { WATER: 0, SAND: 1, GRASS: 2, MEADOW: 3 };

// Gatherable kinds and what a full harvest yields.
export const NODE_KINDS = {
  pine: { hp: 3, solid: true, label: 'Pine' },
  rock: { hp: 3, solid: true, label: 'Rock' },
  bush: { hp: 1, solid: false, label: 'Berry bush' },
  tuft: { hp: 1, solid: false, label: 'Fiber tuft' },
};

function key(x, y) {
  return x + ',' + y;
}

/**
 * Generate the whole world for a seed: terrain grid, gatherable nodes,
 * and a safe spawn clearing near the middle of the land.
 */
export function generateWorld(seed) {
  const rng = makeRng(seed * 7919 + 13);
  const elevation = makeValueNoise(seed * 3 + 1, 9);
  const moisture = makeValueNoise(seed * 5 + 2, 7);
  const forest = makeValueNoise(seed * 7 + 3, 6);
  const rocky = makeValueNoise(seed * 11 + 4, 5);

  const terrain = new Uint8Array(WORLD_W * WORLD_H);
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const edge = Math.min(x, y, WORLD_W - 1 - x, WORLD_H - 1 - y);
      const islandFalloff = Math.min(1, edge / 7);
      const e = elevation(x, y) * 0.75 + islandFalloff * 0.35;
      let t;
      if (e < 0.34) t = TERRAIN.WATER;
      else if (e < 0.4) t = TERRAIN.SAND;
      else if (moisture(x, y) > 0.58) t = TERRAIN.MEADOW;
      else t = TERRAIN.GRASS;
      terrain[y * WORLD_W + x] = t;
    }
  }

  // Spawn: the land tile nearest the centre with open ground around it.
  const spawn = findSpawnTile(terrain);

  const nodes = new Map();
  const addNode = (kind, x, y) => {
    nodes.set(key(x, y), {
      kind, tx: x, ty: y,
      hp: NODE_KINDS[kind].hp,
      shake: 0,
      regrowAt: -1,
      variant: rng.int(0, 3),
    });
  };

  for (let y = 1; y < WORLD_H - 1; y++) {
    for (let x = 1; x < WORLD_W - 1; x++) {
      const t = terrain[y * WORLD_W + x];
      if (t === TERRAIN.WATER) continue;
      const nearSpawn = Math.abs(x - spawn.x) <= 2 && Math.abs(y - spawn.y) <= 2;
      if (nearSpawn) continue;
      const f = forest(x, y);
      const r = rocky(x, y);
      const jitter = hash01(seed * 19 + 6, x, y);
      if (t !== TERRAIN.SAND && f > 0.56 && jitter < 0.34) addNode('pine', x, y);
      else if (r > 0.7 && jitter < 0.34) addNode('rock', x, y);
      else if (t === TERRAIN.MEADOW && jitter < 0.14) addNode('bush', x, y);
      else if (t === TERRAIN.GRASS && jitter > 0.92) addNode('bush', x, y);
      else if (jitter > 0.84 && jitter <= 0.92) addNode('tuft', x, y);
    }
  }

  // Guarantee a starter grove near spawn so the first minutes teach the
  // loop: two pines, a rock, a bush and a tuft within a short walk.
  const grove = [
    ['pine', spawn.x - 4, spawn.y - 3],
    ['pine', spawn.x + 5, spawn.y - 2],
    ['rock', spawn.x + 4, spawn.y + 3],
    ['bush', spawn.x - 3, spawn.y + 4],
    ['tuft', spawn.x + 2, spawn.y - 4],
    ['tuft', spawn.x - 5, spawn.y + 1],
  ];
  for (const [kind, x, y] of grove) {
    if (x < 1 || y < 1 || x >= WORLD_W - 1 || y >= WORLD_H - 1) continue;
    if (terrain[y * WORLD_W + x] === TERRAIN.WATER) terrain[y * WORLD_W + x] = TERRAIN.GRASS;
    nodes.delete(key(x, y));
    addNode(kind, x, y);
  }

  return { seed, terrain, nodes, spawn, builds: [] };
}

function findSpawnTile(terrain) {
  const cx = Math.floor(WORLD_W / 2);
  const cy = Math.floor(WORLD_H / 2);
  let best = { x: cx, y: cy };
  let bestScore = -1;
  for (let y = 4; y < WORLD_H - 4; y++) {
    for (let x = 4; x < WORLD_W - 4; x++) {
      let land = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (terrain[(y + dy) * WORLD_W + (x + dx)] !== TERRAIN.WATER) land++;
        }
      }
      const dist = Math.abs(x - cx) + Math.abs(y - cy);
      const score = land * 10 - dist;
      if (score > bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  }
  return best;
}

export function terrainAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return TERRAIN.WATER;
  return world.terrain[ty * WORLD_W + tx];
}

export function nodeAt(world, tx, ty) {
  return world.nodes.get(key(tx, ty)) || null;
}

export function buildAt(world, tx, ty) {
  for (const b of world.builds) {
    if (b.tx === tx && b.ty === ty) return b;
  }
  return null;
}

/** Can a creature stand on this tile? Water, trees, rocks, fences: no. */
export function tileWalkable(world, tx, ty) {
  if (terrainAt(world, tx, ty) === TERRAIN.WATER) return false;
  const node = nodeAt(world, tx, ty);
  if (node && node.hp > 0 && NODE_KINDS[node.kind].solid) return false;
  const build = buildAt(world, tx, ty);
  if (build && (build.kind === 'fence' || build.kind === 'campfire')) return false;
  return true;
}

/**
 * How deeply a circle of radius r at (px, py) overlaps unwalkable
 * tiles: 0 when it stands clear, otherwise the deepest overlap. A
 * knockback or a fresh build can leave a body overlapping a tile;
 * measuring depth (instead of a yes/no) lets movement always escape.
 */
export function circleOverlapDepth(world, px, py, r) {
  const minTx = Math.floor((px - r) / TILE);
  const maxTx = Math.floor((px + r) / TILE);
  const minTy = Math.floor((py - r) / TILE);
  const maxTy = Math.floor((py + r) / TILE);
  let depth = 0;
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (!tileWalkable(world, tx, ty)) {
        const nearestX = Math.max(tx * TILE, Math.min(px, tx * TILE + TILE));
        const nearestY = Math.max(ty * TILE, Math.min(py, ty * TILE + TILE));
        const d = Math.hypot(px - nearestX, py - nearestY);
        if (d < r) depth = Math.max(depth, r - d);
      }
    }
  }
  return depth;
}

/** Pixel-space collision for a circle of radius r centred at (px, py). */
export function circleBlocked(world, px, py, r) {
  return circleOverlapDepth(world, px, py, r) > 0;
}

/**
 * Move a circle by (dx, dy), sliding along whatever blocks it. A step
 * is allowed when it lands clear, or when it does not deepen an
 * overlap the body already has — so nothing can wedge forever.
 */
export function moveCircle(world, body, dx, dy, r) {
  const startDepth = circleOverlapDepth(world, body.x, body.y, r);
  if (circleOverlapDepth(world, body.x + dx, body.y, r) <= startDepth) body.x += dx;
  const midDepth = circleOverlapDepth(world, body.x, body.y, r);
  if (circleOverlapDepth(world, body.x, body.y + dy, r) <= midDepth) body.y += dy;
  body.x = Math.max(r, Math.min(WORLD_W * TILE - r, body.x));
  body.y = Math.max(r, Math.min(WORLD_H * TILE - r, body.y));
}

/** Bushes regrow their berries; felled pines and rocks stay felled. */
export function regrowNodes(world, tick) {
  for (const node of world.nodes.values()) {
    if (node.regrowAt >= 0 && tick >= node.regrowAt) {
      node.regrowAt = -1;
      node.hp = NODE_KINDS[node.kind].hp;
    }
    if (node.shake > 0) node.shake--;
  }
}
