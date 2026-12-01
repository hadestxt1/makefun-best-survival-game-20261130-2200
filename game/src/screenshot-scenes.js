// Emberfall Hollow — staged screenshot scenes.
//
// With ?shot=<scene> in the URL, this autopilot plays the real game
// forward from a fresh seeded world: it walks, chops, crafts, builds,
// cooks, and stands its ground by the fire, using exactly the action
// functions a human's clicks call. Each scene ends on a condition of
// genuine play (a wolf inside the firelight, a floater still rising),
// so every screenshot is a reproducible frame of the game's own rules:
//
//   cover     dusk camp: fire lit, fences up, a duskfang at the light
//   gather    daytime work: pines falling, berries and fiber in hand
//   night     deep night: torch lit, pack circling, crafting open
//   rainfall  a rainy day at camp: a hare hunted, meat roasted, eaten

import { TILE, WORLD_W, WORLD_H, TERRAIN, NODE_KINDS, terrainAt, nodeAt } from './world-generation.js';
import { placementValid } from './crafting.js';

/** Tiles reachable on foot from spawn (breadth-first over open ground). */
function reachableTiles(world) {
  const seen = new Set();
  const queue = [[world.spawn.x, world.spawn.y]];
  seen.add(world.spawn.x + ',' + world.spawn.y);
  while (queue.length > 0) {
    const [x, y] = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= WORLD_W || ny >= WORLD_H) continue;
      const k = nx + ',' + ny;
      if (seen.has(k)) continue;
      if (terrainAt(world, nx, ny) === TERRAIN.WATER) continue;
      const node = nodeAt(world, nx, ny);
      if (node && node.hp > 0 && NODE_KINDS[node.kind].solid) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

function nodeReachable(seen, node) {
  if (seen.has(node.tx + ',' + node.ty)) return true;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (seen.has((node.tx + dx) + ',' + (node.ty + dy))) return true;
  }
  return false;
}

function tileCenter(tx, ty) {
  return { x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 };
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createShotBot(scene, game, api) {
  const bot = {
    scene,
    done: false,
    stage: 'start',
    targetNode: null,
    camp: null,
    stuckTicks: 0,
    lastX: game.player.x,
    lastY: game.player.y,
    detourLeft: 0,
    detourSide: 1,
    felledAt: -1,
    jamCrafted: false,
    dawnMealAt: -1,
    craftOpenedAt: -1,
    blockedNodes: new Set(),
    stocked: false,
    targetHpSeen: -1,
    targetSince: 0,
    targetStart: 0,
    targetBestD: Infinity,
    reachable: reachableTiles(game.world),
  };

  const idle = () => ({
    moveX: 0, moveY: 0, sprint: false,
    aimAngle: game.player.facing, swing: false,
  });

  /** Walk toward a world point; returns controls (arrived flag aside). */
  function moveToward(x, y, sprintFar) {
    const p = game.player;
    const dx = x - p.x;
    const dy = y - p.y;
    const d = Math.hypot(dx, dy);
    const controls = idle();
    controls.aimAngle = Math.atan2(dy, dx);
    if (d < 6) return controls;

    // Stuck against water or a fence? Sidestep for a while, then retry.
    const moved = dist(p.x, p.y, bot.lastX, bot.lastY);
    if (moved < 0.4) bot.stuckTicks++;
    else bot.stuckTicks = 0;
    bot.lastX = p.x;
    bot.lastY = p.y;
    if (bot.stuckTicks > 18 && bot.detourLeft <= 0) {
      bot.detourLeft = 26;
      bot.detourSide = bot.detourSide * -1;
      bot.stuckTicks = 0;
    }
    let mx = dx / d;
    let my = dy / d;
    if (bot.detourLeft > 0) {
      bot.detourLeft--;
      const px = -my * bot.detourSide;
      const py = mx * bot.detourSide;
      mx = px;
      my = py;
    }
    controls.moveX = mx;
    controls.moveY = my;
    controls.sprint = !!sprintFar && d > 200 && p.hunger > 30;
    return controls;
  }

  function nearestNode(kind, maxDistFromSpawn) {
    const p = game.player;
    const spawnC = tileCenter(game.world.spawn.x, game.world.spawn.y);
    let best = null;
    let bestD = Infinity;
    for (const node of game.world.nodes.values()) {
      if (node.kind !== kind || node.hp <= 0) continue;
      if (bot.blockedNodes.has(node.tx + ',' + node.ty)) continue;
      if (!nodeReachable(bot.reachable, node)) continue;
      const c = tileCenter(node.tx, node.ty);
      if (maxDistFromSpawn && dist(c.x, c.y, spawnC.x, spawnC.y) > maxDistFromSpawn) continue;
      const d = dist(c.x, c.y, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best;
  }

  /** Controls that harvest one node kind until `enough` says stop. */
  function gatherControls(kind) {
    if (!bot.targetNode || bot.targetNode.hp <= 0 || bot.targetNode.kind !== kind) {
      bot.targetNode = nearestNode(kind, 720);
      bot.targetSince = game.tick;
      bot.targetStart = game.tick;
      bot.targetBestD = Infinity;
    }
    const node = bot.targetNode;
    if (!node) return idle();
    const c = tileCenter(node.tx, node.ty);
    const p = game.player;
    const d = dist(c.x, c.y, p.x, p.y);
    if (node.hp !== bot.targetHpSeen) {
      bot.targetHpSeen = node.hp;
      bot.targetSince = game.tick;
      bot.targetStart = game.tick;
    }
    if (d < bot.targetBestD - 8) {
      bot.targetBestD = d;
      bot.targetSince = game.tick;
    } else if (game.tick - bot.targetSince > 500 || (game.tick - bot.targetStart > 1600 && d > 46)) {
      // No progress toward this node (water or a thicket in the way):
      // give up on it and take the next nearest instead.
      bot.blockedNodes.add(node.tx + ',' + node.ty);
      bot.targetNode = null;
      return idle();
    }
    if (d > 46) return moveToward(c.x, c.y, true);
    if (d < 20) {
      // Too close: the tool would swing past the node. Step back first.
      const back = idle();
      back.moveX = (p.x - c.x) / (d || 1);
      back.moveY = (p.y - c.y) / (d || 1);
      back.aimAngle = Math.atan2(c.y - p.y, c.x - p.x);
      return back;
    }
    const controls = idle();
    controls.aimAngle = Math.atan2(c.y - p.y, c.x - p.x);
    controls.swing = true;
    if (node.hp <= 1 && p.swingCooldown <= 1) bot.felledAt = game.tick;
    return controls;
  }

  function findCamp() {
    const world = game.world;
    const sx = world.spawn.x;
    const sy = world.spawn.y;
    for (let r = 2; r <= 9; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const cx = sx + dx;
          const cy = sy + dy;
          const ok = placementValid(world, game.player, cx, cy)
            && placementValid(world, game.player, cx - 1, cy - 2)
            && placementValid(world, game.player, cx, cy - 2)
            && placementValid(world, game.player, cx + 1, cy - 2)
            && placementValid(world, game.player, cx, cy + 1);
          if (ok) return { x: cx, y: cy };
        }
      }
    }
    return { x: sx, y: sy };
  }

  function campStandPoint() {
    return tileCenter(bot.camp.x, bot.camp.y + 1);
  }

  function nearestWolf() {
    const p = game.player;
    let best = null;
    let bestD = Infinity;
    for (const c of game.creatures) {
      if (c.kind !== 'wolf' || c.hp <= 0) continue;
      const d = dist(c.x, c.y, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return { wolf: best, d: bestD };
  }

  function wolvesInView() {
    const p = game.player;
    let count = 0;
    for (const c of game.creatures) {
      if (c.kind !== 'wolf' || c.hp <= 0) continue;
      if (Math.abs(c.x - p.x) < 600 && Math.abs(c.y - p.y) < 330) count++;
    }
    return count;
  }

  /** Shared camp routine: axe, stockpile, fire, fences, torch, food. */
  function campControls() {
    const inv = game.player.inventory;
    const p = game.player;

    if (!bot.stocked) {
      if (!inv.axe) {
        if (inv.wood < 2) return gatherControls('pine');
        if (inv.stone < 2) return gatherControls('rock');
        api.craft('axe');
        return idle();
      }
      if (inv.wood < 16) return gatherControls('pine');
      if (inv.stone < 6) return gatherControls('rock');
      if (inv.berries < 6) return gatherControls('bush');
      if (inv.fiber < 4) return gatherControls('tuft');
      bot.stocked = true; // latched: spending wood must not re-open gathering
    }

    if (!bot.camp) bot.camp = findCamp();
    const hasFire = game.world.builds.some((b) => b.kind === 'campfire');
    if (!hasFire) {
      const stand = campStandPoint();
      if (dist(p.x, p.y, stand.x, stand.y) > 14) return moveToward(stand.x, stand.y, true);
      if (!game.placement) api.craft('campfire');
      else api.placeAt(bot.camp.x, bot.camp.y);
      return idle();
    }
    const fenceCount = game.world.builds.filter((b) => b.kind === 'fence').length;
    if (fenceCount < 3) {
      const stand = campStandPoint();
      if (dist(p.x, p.y, stand.x, stand.y) > 14) return moveToward(stand.x, stand.y, false);
      if (!game.placement) api.craft('fence');
      else api.placeAt(bot.camp.x - 1 + fenceCount, bot.camp.y - 2);
      return idle();
    }
    if (game.placement) api.cancelPlacement();
    if (!inv.torch) {
      api.craft('torch');
      return idle();
    }
    if (inv.bandage < 1 && inv.fiber >= 2) {
      api.craft('bandage');
      return idle();
    }
    return null; // camp is ready
  }

  /** Stand by the fire, face the dark, fight what gets close. */
  function guardControls() {
    const p = game.player;
    const stand = campStandPoint();
    const { wolf, d } = nearestWolf();
    if (p.hunger < 36) {
      if (p.inventory.berries > 0) api.eatItem('berries');
      else api.eat();
    }
    if (p.health < 55 && p.inventory.bandage > 0) api.bandage();
    if (wolf && d < 52) {
      const controls = idle();
      controls.aimAngle = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      controls.swing = true;
      return controls;
    }
    if (dist(p.x, p.y, stand.x, stand.y) > 12) return moveToward(stand.x, stand.y, false);
    const controls = idle();
    controls.aimAngle = wolf
      ? Math.atan2(wolf.y - p.y, wolf.x - p.x)
      : -Math.PI / 2;
    return controls;
  }

  // ---------- scene: gather ----------
  function gatherSceneControls() {
    const clock = game.clock;
    if (bot.stage === 'start') {
      bot.stage = 'fell-first';
      bot.targetNode = pickClusterPine();
    }
    if (bot.stage === 'fell-first') {
      const node = bot.targetNode;
      if (!node || node.hp <= 0) {
        bot.stage = 'stock-up';
        return idle();
      }
      return gatherControls('pine');
    }
    if (bot.stage === 'stock-up') {
      const inv = game.player.inventory;
      if (inv.berries < 2) return gatherControls('bush');
      if (inv.fiber < 1) return gatherControls('tuft');
      if (clock.phase !== 'day') {
        // Wait for full daylight beside the cluster, admiring the stump.
        return idle();
      }
      bot.stage = 'fell-second';
      bot.targetNode = nearestNode('pine', 720);
      bot.felledAt = -1;
      return idle();
    }
    // fell-second: the shot lands as the pine comes down.
    return gatherControls('pine');
  }

  function pickClusterPine() {
    const world = game.world;
    const spawnC = tileCenter(world.spawn.x, world.spawn.y);
    let best = null;
    let bestScore = Infinity;
    for (const node of world.nodes.values()) {
      if (node.kind !== 'pine' || node.hp <= 0) continue;
      if (!nodeReachable(bot.reachable, node)) continue;
      const c = tileCenter(node.tx, node.ty);
      let rockD = 400;
      let bushD = 400;
      for (const other of world.nodes.values()) {
        if (other.hp <= 0) continue;
        const oc = tileCenter(other.tx, other.ty);
        const d = dist(c.x, c.y, oc.x, oc.y);
        if (other.kind === 'rock') rockD = Math.min(rockD, d);
        if (other.kind === 'bush') bushD = Math.min(bushD, d);
      }
      const score = rockD + bushD + dist(c.x, c.y, spawnC.x, spawnC.y) * 0.4;
      if (score < bestScore) {
        bestScore = score;
        best = node;
      }
    }
    return best;
  }

  function campComplete() {
    const builds = game.world.builds;
    return builds.some((b) => b.kind === 'campfire')
      && builds.filter((b) => b.kind === 'fence').length >= 3
      && game.player.inventory.torch;
  }

  // ---------- scene endings ----------
  function checkEndings() {
    const clock = game.clock;
    const p = game.player;
    if (scene === 'gather') {
      if (bot.stage === 'fell-second' && bot.felledAt >= 0
        && game.tick - bot.felledAt >= 5 && game.tick - bot.felledAt <= 30
        && clock.phase === 'day') {
        bot.done = true;
      }
      return;
    }
    if (scene === 'cover') {
      const { d } = nearestWolf();
      if (!bot.jamCrafted && clock.isNight && d < 540
        && p.inventory.berries >= 3 && bot.camp) {
        const stand = campStandPoint();
        if (dist(p.x, p.y, stand.x, stand.y) < 60) {
          api.craft('jam');
          bot.jamCrafted = true;
        }
      }
      if (clock.isNight && wolvesInView() >= 1 && d < 360 && bot.jamCrafted && campComplete()) {
        bot.done = true;
      }
      return;
    }
    if (scene === 'night') {
      if (!bot.jamCrafted && clock.isNight && p.inventory.berries >= 3 && bot.camp) {
        const stand = campStandPoint();
        if (dist(p.x, p.y, stand.x, stand.y) < 60) {
          api.craft('jam');
          bot.jamCrafted = true;
        }
      }
      if (clock.isNight && clock.frac > 0.74 && bot.craftOpenedAt < 0 && campComplete()) {
        api.setCraftOpen(true);
        bot.craftOpenedAt = game.tick;
      }
      if (bot.craftOpenedAt >= 0 && game.tick - bot.craftOpenedAt > 20
        && wolvesInView() >= 1) {
        bot.done = true;
      }
      return;
    }
    if (scene === 'rainfall') {
      if (clock.day >= 2 && clock.raining && bot.camp) {
        const stand = campStandPoint();
        const atCamp = dist(p.x, p.y, stand.x, stand.y) < 70;
        if (bot.dawnMealAt < 0 && atCamp
          && (p.inventory.roast > 0 || clock.frac > 0.55)) {
          if (p.inventory.roast > 0) api.eatItem('roast');
          else if (p.inventory.jam > 0) api.eatItem('jam');
          else if (p.inventory.berries > 0) api.eatItem('berries');
          else api.eat();
          bot.dawnMealAt = game.tick;
        } else if (bot.dawnMealAt >= 0 && game.tick - bot.dawnMealAt >= 14) {
          bot.done = true;
        }
      }
    }
  }

  /** Day-two hunting: run a moss hare down and bring meat home. */
  function huntControls() {
    const p = game.player;
    let hare = null;
    let hareD = Infinity;
    for (const c of game.creatures) {
      if (c.kind !== 'hare' || c.hp <= 0) continue;
      const d = dist(c.x, c.y, p.x, p.y);
      if (d < hareD) {
        hareD = d;
        hare = c;
      }
    }
    if (!hare) return guardControls();
    const controls = moveToward(hare.x, hare.y, true);
    controls.sprint = p.hunger > 18;
    controls.aimAngle = Math.atan2(hare.y - p.y, hare.x - p.x);
    if (hareD < 46) controls.swing = true;
    return controls;
  }

  function controls() {
    if (game.tick % 500 === 0) {
      if (!game.__trace) game.__trace = [];
      const p = game.player;
      game.__trace.push({
        tick: game.tick,
        phase: game.clock.phase,
        inv: { ...p.inventory },
        builds: game.world.builds.map((b) => b.kind + '@' + b.tx + ',' + b.ty),
        placement: game.placement ? game.placement.recipe.id : null,
        camp: bot.camp,
        target: bot.targetNode ? bot.targetNode.kind + '@' + bot.targetNode.tx + ',' + bot.targetNode.ty : null,
        pos: [Math.round(p.x), Math.round(p.y)],
        wolves: game.creatures.filter((c) => c.kind === 'wolf').map((c) => [Math.round(c.x), Math.round(c.y), c.hp]),
        hunger: Math.round(p.hunger),
        health: Math.round(p.health),
      });
    }
    // A hungry autopilot is a dead autopilot: eat before anything else.
    const p0 = game.player;
    if (p0.hunger < 30 && p0.inventory.berries > 0) api.eatItem('berries');
    else if (p0.hunger < 20) api.eat();
    if (scene === 'gather') return gatherSceneControls();
    // cover / night / rainfall share the camp routine, then guard duty.
    // Rainfall also cooks its jam on day one, before the long night.
    const camp = campControls();
    if (camp) return camp;
    if (!bot.jamCrafted && game.player.inventory.berries >= 3) {
      const stand = campStandPoint();
      const p = game.player;
      if (dist(p.x, p.y, stand.x, stand.y) > 40) return moveToward(stand.x, stand.y, false);
      api.craft('jam');
      bot.jamCrafted = true;
      return idle();
    }
    if (scene === 'rainfall' && game.clock.day >= 2 && !game.clock.isNight) {
      const inv = game.player.inventory;
      if (inv.roast < 1 && inv.meat < 1) return huntControls();
      if (inv.roast < 1 && inv.meat >= 1) {
        const stand = campStandPoint();
        const p = game.player;
        if (dist(p.x, p.y, stand.x, stand.y) > 40) return moveToward(stand.x, stand.y, true);
        api.craft('roast');
        return idle();
      }
      // Roast ready: wait by the fire for the rain to arrive.
      return guardControls();
    }
    return guardControls();
  }

  function afterStep() {
    checkEndings();
  }

  return { controls, afterStep, get done() { return bot.done; } };
}
