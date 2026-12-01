// Emberfall Hollow — crafting, building, and cooking.
//
// The loop the whole game turns on: what you gather by day becomes what
// keeps you alive by night. Wood and stone become an axe, a campfire and
// fences; the fire turns berries and hare meat into real meals; fiber
// becomes bandages and a torch. Every recipe spends one resource to save
// another — time, health, or hunger.

import { TILE, buildAt, nodeAt, terrainAt, TERRAIN } from './world-generation.js';

export const RECIPES = [
  {
    id: 'axe', name: 'Stone Axe', kind: 'tool',
    cost: { wood: 2, stone: 2 },
    blurb: 'Fells pines and cracks rock twice as fast.',
  },
  {
    id: 'campfire', name: 'Campfire', kind: 'place',
    cost: { wood: 5, stone: 3 },
    blurb: 'Firelight holds duskfangs back. Cook here.',
  },
  {
    id: 'fence', name: 'Fence', kind: 'place',
    cost: { wood: 2 },
    blurb: 'Wolves must chew through or go around.',
  },
  {
    id: 'torch', name: 'Torch', kind: 'tool',
    cost: { wood: 1, fiber: 1 },
    blurb: 'Carried light. Duskfangs keep their distance. Toggle: T.',
  },
  {
    id: 'jam', name: 'Berry Jam', kind: 'cook',
    cost: { berries: 3 },
    blurb: 'Cooked at a campfire. Restores much hunger and some health.',
  },
  {
    id: 'roast', name: 'Roast Meat', kind: 'cook',
    cost: { meat: 1 },
    blurb: 'Hare meat roasted at a campfire. The hollow\u2019s best meal.',
  },
  {
    id: 'bandage', name: 'Fiber Bandage', kind: 'carry',
    cost: { fiber: 2 },
    blurb: 'Press B to wrap wounds: +26 health.',
  },
];

export function recipeById(id) {
  for (const r of RECIPES) if (r.id === id) return r;
  return null;
}

export function canAfford(inventory, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) {
    if ((inventory[item] || 0) < n) return false;
  }
  return true;
}

function payCost(inventory, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) {
    inventory[item] -= n;
  }
}

/** Is the player close enough to a campfire to cook? */
export function nearCampfire(world, player, rangePx) {
  const range = rangePx || 96;
  for (const b of world.builds) {
    if (b.kind !== 'campfire') continue;
    const bx = b.tx * TILE + TILE / 2;
    const by = b.ty * TILE + TILE / 2;
    if (Math.hypot(player.x - bx, player.y - by) <= range) return true;
  }
  return false;
}

/** Why a recipe cannot be crafted right now, or null when it can. */
export function craftBlocker(world, player, recipe) {
  const inv = player.inventory;
  if (recipe.id === 'axe' && inv.axe) return 'Already made';
  if (recipe.id === 'torch' && inv.torch) return 'Already made';
  if (recipe.kind === 'cook' && !nearCampfire(world, player)) return 'Needs a campfire';
  if (!canAfford(inv, recipe)) return 'Missing materials';
  return null;
}

/**
 * Craft a non-placement recipe (tool, cooked food, bandage). Placement
 * recipes return { placement: recipe } so main can enter build mode;
 * their cost is paid when the build lands.
 */
export function craftRecipe(world, player, recipe) {
  const blocker = craftBlocker(world, player, recipe);
  if (blocker) return { ok: false, reason: blocker };
  if (recipe.kind === 'place') return { ok: true, placement: recipe };
  payCost(player.inventory, recipe);
  const inv = player.inventory;
  if (recipe.id === 'axe') inv.axe = true;
  else if (recipe.id === 'torch') { inv.torch = true; inv.torchLit = true; }
  else if (recipe.id === 'jam') inv.jam++;
  else if (recipe.id === 'roast') inv.roast++;
  else if (recipe.id === 'bandage') inv.bandage++;
  return { ok: true, made: recipe.name };
}

/** Can a build stand on this tile? Land, empty, and not underfoot. */
export function placementValid(world, player, tx, ty) {
  if (terrainAt(world, tx, ty) === TERRAIN.WATER) return false;
  if (nodeAt(world, tx, ty)) return false;
  if (buildAt(world, tx, ty)) return false;
  const ptx = Math.floor(player.x / TILE);
  const pty = Math.floor(player.y / TILE);
  if (tx === ptx && ty === pty) return false;
  return true;
}

/** Land a placement recipe on a tile, paying its cost. */
export function placeBuild(world, player, recipe, tx, ty) {
  if (!placementValid(world, player, tx, ty)) return { ok: false, reason: 'Blocked tile' };
  if (!canAfford(player.inventory, recipe)) return { ok: false, reason: 'Missing materials' };
  payCost(player.inventory, recipe);
  const build = {
    kind: recipe.id,
    tx, ty,
    hp: recipe.id === 'fence' ? 6 : 999,
    bornTick: 0,
  };
  world.builds.push(build);
  return { ok: true, build };
}

/** What a harvested node yields, by kind (axe doubles wood and stone). */
export function harvestYield(kind, hasAxe) {
  if (kind === 'pine') return hasAxe ? { wood: 4 } : { wood: 2 };
  if (kind === 'rock') return hasAxe ? { stone: 4 } : { stone: 2 };
  if (kind === 'bush') return { berries: 2 };
  return { fiber: 1 };
}

/** Cost line for the craft panel, e.g. "5 wood · 3 stone". */
export function costText(recipe) {
  return Object.entries(recipe.cost).map(([item, n]) => n + ' ' + item).join(' · ');
}
