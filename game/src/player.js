// Emberfall Hollow — the wanderer: body, hunger, hands.
//
// The player gathers with swings of a tool (bare hands at first, a stone
// axe once crafted), eats to hold hunger back, and trades sprinting for
// hunger. Health only falls when hunger is empty or a duskfang lands a
// bite — and only recovers when fed, or resting by a fire.

import { TILE, moveCircle, nodeAt } from './world-generation.js';

export const PLAYER_RADIUS = 11;
const WALK_SPEED = 2.9; // pixels per tick
const SPRINT_SPEED = 4.4;
const SWING_TICKS = 14;
const SWING_RANGE = 46;

export function makePlayer(spawn) {
  return {
    x: spawn.x * TILE + TILE / 2,
    y: spawn.y * TILE + TILE / 2,
    facing: Math.PI / 2, // radians, toward the mouse
    walkPhase: 0,
    moving: false,
    sprinting: false,
    health: 100,
    hunger: 82,
    swingLeft: 0,
    swingCooldown: 0,
    hurtFlash: 0,
    inventory: {
      wood: 0, stone: 0, fiber: 0,
      berries: 0, meat: 0, jam: 0, roast: 0,
      bandage: 0, axe: false, torch: false, torchLit: false,
    },
  };
}

/** One tick of player movement from a normalised input direction. */
export function stepPlayerMovement(world, player, input, clock) {
  const len = Math.hypot(input.moveX, input.moveY);
  player.moving = len > 0.01;
  player.sprinting = player.moving && input.sprint && player.hunger > 4;
  if (player.moving) {
    const speed = player.sprinting ? SPRINT_SPEED : WALK_SPEED;
    const dx = (input.moveX / len) * speed;
    const dy = (input.moveY / len) * speed;
    moveCircle(world, player, dx, dy, PLAYER_RADIUS);
    player.walkPhase += player.sprinting ? 0.34 : 0.24;
  }
  if (input.aimAngle !== null && input.aimAngle !== undefined) {
    player.facing = input.aimAngle;
  } else if (player.moving) {
    player.facing = Math.atan2(input.moveY, input.moveX);
  }
  if (player.swingLeft > 0) player.swingLeft--;
  if (player.swingCooldown > 0) player.swingCooldown--;
  if (player.hurtFlash > 0) player.hurtFlash--;
  stepHunger(player, clock);
}

/** Hunger drains with time and sprinting; rain chills and costs more. */
function stepHunger(player, clock) {
  let drain = 0.0042;
  if (player.sprinting) drain += 0.006;
  if (clock.raining) drain += 0.0012;
  player.hunger = Math.max(0, player.hunger - drain);
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - 0.03);
  } else if (player.hunger > 55 && player.health < 100) {
    player.health = Math.min(100, player.health + 0.008);
  }
}

/** Resting by a lit campfire mends the wanderer a little faster. */
export function restByFire(player, nearFire) {
  if (nearFire && player.hunger > 35 && player.health < 100) {
    player.health = Math.min(100, player.health + 0.02);
  }
}

/**
 * Start a swing if the tool is ready. Returns what the swing struck:
 * { type: 'node', node } or { type: 'creature', creature } or null.
 * The caller (main) applies yields and damage so feedback lives in one
 * place.
 */
export function trySwing(world, player, creatures) {
  if (player.swingCooldown > 0) return null;
  player.swingCooldown = player.inventory.axe ? 16 : 22;
  player.swingLeft = SWING_TICKS;

  const reachX = player.x + Math.cos(player.facing) * SWING_RANGE * 0.7;
  const reachY = player.y + Math.sin(player.facing) * SWING_RANGE * 0.7;

  // A creature in the arc takes the hit first — defence before dinner.
  let bestCreature = null;
  let bestDist = SWING_RANGE + 14;
  for (const c of creatures) {
    if (c.hp <= 0) continue;
    const d = Math.hypot(c.x - reachX, c.y - reachY);
    if (d < bestDist) {
      bestDist = d;
      bestCreature = c;
    }
  }
  if (bestCreature) return { type: 'creature', creature: bestCreature };

  // Check the tiles the tool passes through: close and full reach, so
  // standing right against a bush still gathers it.
  const seenTiles = new Set();
  for (const reach of [SWING_RANGE * 0.38, SWING_RANGE * 0.7]) {
    const tx = Math.floor((player.x + Math.cos(player.facing) * reach) / TILE);
    const ty = Math.floor((player.y + Math.sin(player.facing) * reach) / TILE);
    const tileKey = tx + ',' + ty;
    if (seenTiles.has(tileKey)) continue;
    seenTiles.add(tileKey);
    const node = nodeAt(world, tx, ty);
    if (node && node.hp > 0) return { type: 'node', node };
  }
  return null;
}

/** Tool damage: bare hands 1, the stone axe 2. */
export function swingDamage(player) {
  return player.inventory.axe ? 2 : 1;
}

/** Eat the best food carried. Returns a label for the floater, or null. */
export function eatBestFood(player) {
  const inv = player.inventory;
  if (inv.roast > 0) {
    inv.roast--;
    player.hunger = Math.min(100, player.hunger + 46);
    player.health = Math.min(100, player.health + 6);
    return 'Roast meat +46';
  }
  if (inv.jam > 0) {
    inv.jam--;
    player.hunger = Math.min(100, player.hunger + 34);
    player.health = Math.min(100, player.health + 10);
    return 'Berry jam +34';
  }
  if (inv.berries > 0) {
    inv.berries--;
    player.hunger = Math.min(100, player.hunger + 12);
    return 'Berries +12';
  }
  if (inv.meat > 0) {
    inv.meat--;
    player.hunger = Math.min(100, player.hunger + 8);
    player.health = Math.max(1, player.health - 4);
    return 'Raw meat +8 (cook it!)';
  }
  return null;
}

/** Wrap a fiber bandage: trades gathered fiber for health. */
export function useBandage(player) {
  if (player.inventory.bandage <= 0 || player.health >= 100) return null;
  player.inventory.bandage--;
  player.health = Math.min(100, player.health + 26);
  return 'Bandage +26 HP';
}

/** A duskfang bite (or a fall of hunger) lands here. */
export function hurtPlayer(player, amount) {
  player.health = Math.max(0, player.health - amount);
  player.hurtFlash = 10;
}
