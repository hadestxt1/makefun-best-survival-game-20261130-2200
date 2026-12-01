// Emberfall Hollow — the hollow's creatures.
//
// Moss hares graze by day and are worth hunting: their meat, roasted,
// is the best meal in the hollow. Duskfangs come with the dark — lean
// wolves with ember eyes that circle firelight, test fences, and lunge
// when the wanderer strays from the light. Both are steered by the same
// simple rules the player lives under: water and fences block them.

import { TILE, WORLD_W, WORLD_H, moveCircle, terrainAt, TERRAIN, tileWalkable } from './world-generation.js';

export const WOLF_RADIUS = 12;
export const HARE_RADIUS = 8;

const WOLF_SPEED = 2.35;
const WOLF_LUNGE_SPEED = 5.2;
const HARE_SPEED = 1.5;
const HARE_FLEE_SPEED = 3.4;

/**
 * Breadth-first path over walkable tiles from one tile to another.
 * Duskfangs hunt by this path, replanning as the wanderer moves; a
 * fully fenced camp yields no path, and then the pack falls back to
 * pressing the fence line and chewing through.
 */
export function findPath(world, fromTx, fromTy, toTx, toTy) {
  if (fromTx === toTx && fromTy === toTy) return [];
  const cameFrom = new Map();
  const startKey = fromTx + ',' + fromTy;
  cameFrom.set(startKey, null);
  const queue = [[fromTx, fromTy]];
  let head = 0;
  while (head < queue.length) {
    const [x, y] = queue[head++];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= WORLD_W || ny >= WORLD_H) continue;
      const k = nx + ',' + ny;
      if (cameFrom.has(k)) continue;
      if (!tileWalkable(world, nx, ny) && !(nx === toTx && ny === toTy)) continue;
      cameFrom.set(k, x + ',' + y);
      if (nx === toTx && ny === toTy) {
        const path = [];
        let cur = k;
        while (cur !== null && cur !== startKey) {
          const [px, py] = cur.split(',').map(Number);
          path.push([px, py]);
          cur = cameFrom.get(cur);
        }
        path.reverse();
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** Light radius of a campfire (rain shrinks it) and of a lit torch. */
export function campfireLightRadius(raining) {
  return raining ? 118 : 152;
}
export const TORCH_LIGHT_RADIUS = 86;

export function makeHare(rng, world) {
  const spot = randomLandTile(rng, world, 6);
  return {
    kind: 'hare',
    x: spot.x * TILE + TILE / 2,
    y: spot.y * TILE + TILE / 2,
    hp: 1,
    heading: rng.range(0, Math.PI * 2),
    wanderLeft: rng.int(40, 160),
    hopPhase: rng.range(0, 6),
    hurtFlash: 0,
    dead: false,
  };
}

export function makeWolf(rng, world, player) {
  // Wolves enter from the world's edge, far from the wanderer.
  let spot = { x: 1, y: 1 };
  for (let tries = 0; tries < 40; tries++) {
    const edge = rng.int(0, 3);
    const x = edge === 0 ? 1 : edge === 1 ? WORLD_W - 2 : rng.int(1, WORLD_W - 2);
    const y = edge === 2 ? 1 : edge === 3 ? WORLD_H - 2 : rng.int(1, WORLD_H - 2);
    if (!tileWalkable(world, x, y)) continue;
    const px = x * TILE;
    const py = y * TILE;
    if (Math.hypot(px - player.x, py - player.y) < 420) continue;
    spot = { x, y };
    break;
  }
  return {
    kind: 'wolf',
    x: spot.x * TILE + TILE / 2,
    y: spot.y * TILE + TILE / 2,
    hp: 4,
    heading: 0,
    lungeLeft: 0,
    lungeCooldown: rng.int(30, 90),
    biteCooldown: 0,
    fenceBiteCooldown: 0,
    hurtFlash: 0,
    dead: false,
    fleeing: false,
    stuckTicks: 0,
    detourLeft: 0,
    detourSide: rng.chance(0.5) ? 1 : -1,
    lastX: spot.x * TILE + TILE / 2,
    lastY: spot.y * TILE + TILE / 2,
    path: null,
    pathIndex: 0,
    replanIn: rng.int(0, 40),
  };
}

function randomLandTile(rng, world, margin) {
  for (let tries = 0; tries < 60; tries++) {
    const x = rng.int(margin, WORLD_W - margin - 1);
    const y = rng.int(margin, WORLD_H - margin - 1);
    if (terrainAt(world, x, y) !== TERRAIN.WATER) return { x, y };
  }
  return { x: world.spawn.x, y: world.spawn.y };
}

/** Where the nearest light pushes a wolf away from, or null. */
function lightRepulsion(world, player, clock, wolf) {
  let pushX = 0;
  let pushY = 0;
  let pushed = false;
  const fireR = campfireLightRadius(clock.raining);
  for (const b of world.builds) {
    if (b.kind !== 'campfire') continue;
    const bx = b.tx * TILE + TILE / 2;
    const by = b.ty * TILE + TILE / 2;
    const d = Math.hypot(wolf.x - bx, wolf.y - by);
    if (d < fireR + 26 && d > 0.01) {
      const strength = (fireR + 26 - d) / (fireR + 26);
      pushX += ((wolf.x - bx) / d) * strength * 2.2;
      pushY += ((wolf.y - by) / d) * strength * 2.2;
      pushed = true;
    }
  }
  if (player.inventory.torch && player.inventory.torchLit) {
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (d < TORCH_LIGHT_RADIUS + 18 && d > 0.01) {
      const strength = (TORCH_LIGHT_RADIUS + 18 - d) / (TORCH_LIGHT_RADIUS + 18);
      pushX += ((wolf.x - player.x) / d) * strength * 1.4;
      pushY += ((wolf.y - player.y) / d) * strength * 1.4;
      pushed = true;
    }
  }
  return pushed ? { x: pushX, y: pushY } : null;
}

/**
 * One tick of wolf behaviour. Returns 'bite' when a bite lands on the
 * player this tick, 'fence' when it chews a fence instead, else null.
 */
export function stepWolf(world, wolf, player, clock) {
  if (wolf.hurtFlash > 0) wolf.hurtFlash--;
  if (wolf.biteCooldown > 0) wolf.biteCooldown--;
  if (wolf.fenceBiteCooldown > 0) wolf.fenceBiteCooldown--;
  if (wolf.lungeCooldown > 0) wolf.lungeCooldown--;

  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 0.01;
  wolf.heading = Math.atan2(dy, dx);

  // At dawn the pack breaks and runs for the treeline.
  if (!clock.isNight && clock.phase !== 'dusk') {
    wolf.fleeing = true;
  }
  let vx = (dx / dist);
  let vy = (dy / dist);
  if (wolf.fleeing) {
    vx = -vx;
    vy = -vy;
    moveCircle(world, wolf, vx * WOLF_SPEED * 1.3, vy * WOLF_SPEED * 1.3, WOLF_RADIUS);
    return null;
  }

  // Hunt by path, not by straight line: replanning a tile route to
  // the wanderer every couple of seconds keeps the pack flowing
  // around lakes and pine stands instead of wedging in them.
  if (dist > 70) {
    wolf.replanIn--;
    if (wolf.replanIn <= 0 || !wolf.path) {
      wolf.replanIn = 120;
      wolf.path = findPath(
        world,
        Math.floor(wolf.x / TILE), Math.floor(wolf.y / TILE),
        Math.floor(player.x / TILE), Math.floor(player.y / TILE),
      );
      wolf.pathIndex = 0;
    }
    if (wolf.path && wolf.pathIndex < wolf.path.length) {
      const [wtx, wty] = wolf.path[wolf.pathIndex];
      const wx = wtx * TILE + TILE / 2;
      const wy = wty * TILE + TILE / 2;
      const wd = Math.hypot(wx - wolf.x, wy - wolf.y);
      if (wd < 15) wolf.pathIndex++;
      else {
        vx = (wx - wolf.x) / wd;
        vy = (wy - wolf.y) / wd;
      }
    }
  }

  const rainSlow = clock.raining ? 0.85 : 1;
  const repulsion = lightRepulsion(world, player, clock, wolf);
  if (repulsion) {
    vx += repulsion.x;
    vy += repulsion.y;
    // Circle the light rather than charging it: add a sideways drift.
    vx += -vy * 0.35;
    vy += vx * 0.35;
  }

  // A lunge when close and the way is dark enough.
  if (dist < 120 && dist > 34 && wolf.lungeCooldown <= 0 && !repulsion) {
    wolf.lungeLeft = 12;
    wolf.lungeCooldown = 110;
  }
  let speed = WOLF_SPEED * rainSlow;
  if (wolf.lungeLeft > 0) {
    wolf.lungeLeft--;
    speed = WOLF_LUNGE_SPEED * rainSlow;
  }

  // Wedged against pines or a fence line? Sidestep around the pocket
  // for a while, then hunt on — a straight line alone traps wolves.
  const creep = Math.hypot(wolf.x - wolf.lastX, wolf.y - wolf.lastY);
  if (creep < 0.35) wolf.stuckTicks++;
  else wolf.stuckTicks = 0;
  wolf.lastX = wolf.x;
  wolf.lastY = wolf.y;
  if (wolf.stuckTicks > 16 && wolf.detourLeft <= 0) {
    wolf.detourLeft = 30;
    wolf.detourSide = -wolf.detourSide;
    wolf.stuckTicks = 0;
  }
  if (wolf.detourLeft > 0) {
    wolf.detourLeft--;
    const px = -vy * wolf.detourSide;
    const py = vx * wolf.detourSide;
    vx = px;
    vy = py;
  }

  const len = Math.hypot(vx, vy) || 1;
  const beforeX = wolf.x;
  const beforeY = wolf.y;
  moveCircle(world, wolf, (vx / len) * speed, (vy / len) * speed, WOLF_RADIUS);

  // Blocked by a fence while hungry? Chew through it.
  const moved = Math.hypot(wolf.x - beforeX, wolf.y - beforeY);
  if (moved < speed * 0.3 && dist < 200 && wolf.fenceBiteCooldown <= 0) {
    const aheadTx = Math.floor((wolf.x + (dx / dist) * 22) / TILE);
    const aheadTy = Math.floor((wolf.y + (dy / dist) * 22) / TILE);
    for (const b of world.builds) {
      if (b.kind === 'fence' && b.tx === aheadTx && b.ty === aheadTy) {
        wolf.fenceBiteCooldown = 45;
        return { type: 'fence', build: b };
      }
    }
  }

  if (dist < 30 && wolf.biteCooldown <= 0) {
    wolf.biteCooldown = 55;
    return { type: 'bite' };
  }
  return null;
}

/** One tick of hare behaviour: graze, wander, bolt from the wanderer. */
export function stepHare(world, hare, player, rng) {
  if (hare.hurtFlash > 0) hare.hurtFlash--;
  hare.hopPhase += 0.22;
  const dx = hare.x - player.x;
  const dy = hare.y - player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 92) {
    const len = dist || 1;
    moveCircle(world, hare, (dx / len) * HARE_FLEE_SPEED, (dy / len) * HARE_FLEE_SPEED, HARE_RADIUS);
    hare.heading = Math.atan2(dy, dx);
    return;
  }
  hare.wanderLeft--;
  if (hare.wanderLeft <= 0) {
    hare.heading = rng.range(0, Math.PI * 2);
    hare.wanderLeft = rng.int(50, 190);
  }
  const graze = hare.wanderLeft % 90 < 40 ? 0.25 : 1;
  moveCircle(
    world, hare,
    Math.cos(hare.heading) * HARE_SPEED * graze,
    Math.sin(hare.heading) * HARE_SPEED * graze,
    HARE_RADIUS,
  );
}

/** How many wolves a night sends: two the first night, more after. */
export function wolvesForNight(day) {
  return Math.min(2 + day, 7);
}
