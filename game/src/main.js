// Emberfall Hollow — entry point and game orchestration.
//
// Boots the world, runs the fixed-step simulation (60 ticks a second,
// whatever the display does), routes keyboard and mouse into the same
// action functions the screenshot autopilot uses, and draws each frame.
// States: title, playing, paused, game over. With ?shot=<scene> the
// autopilot from screenshot-scenes.js plays the real game forward and
// the page settles on one reproducible frame for the camera.

import { generateWorld, regrowNodes, TILE } from './world-generation.js';
import { makeRng, seedFromUrl } from './seeded-random.js';
import { clockAt } from './weather-and-clock.js';
import {
  makePlayer, stepPlayerMovement, trySwing, swingDamage,
  eatBestFood, useBandage, hurtPlayer, restByFire,
} from './player.js';
import { makeHare, makeWolf, stepWolf, stepHare, wolvesForNight } from './creatures.js';
import {
  recipeById, craftRecipe, placeBuild, placementValid, harvestYield, nearCampfire,
} from './crafting.js';
import { makeInput, updateAim, consumeInput } from './input.js';
import {
  VIEW_W, VIEW_H, drawWorld, cameraFor,
  makeParticles, spawnParticles, stepParticles,
  makeFloaters, addFloater, stepFloaters,
} from './rendering.js';
import {
  drawHud, drawTitleScreen, drawGameOverScreen, drawPauseScreen,
  craftButtons, craftToggleRect, playButtonRect, restartButtonRect, pointInRect,
} from './hud.js';
import {
  ensureAudio, toggleMute, playChop, playRockHit, playPickup, playCraft,
  playEat, playBite, playWolfDown, playGrowl, playDawnChime, setFireProximity,
} from './audio-synth.js';
import { createShotBot } from './screenshot-scenes.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const seed = seedFromUrl();
const params = new URLSearchParams(window.location.search);
const shotScene = params.get('shot');

const game = {
  seed,
  state: 'title',
  world: null,
  player: null,
  creatures: [],
  rng: null,
  tick: 0,
  clock: null,
  prevPhase: 'dawn',
  particles: makeParticles(),
  floaters: makeFloaters(),
  craftOpen: false,
  placement: null,
  toast: null,
  stats: { harvested: 0, wolvesDown: 0, meals: 0, builds: 0 },
  shake: 0,
  spawnedNightDay: 0,
  hareTimer: 0,
  deathCause: '',
  mouseWorld: { x: 0, y: 0 },
};

function resetGame() {
  game.world = generateWorld(seed);
  game.player = makePlayer(game.world.spawn);
  game.rng = makeRng(seed * 104729 + 7);
  game.creatures = [];
  for (let i = 0; i < 7; i++) game.creatures.push(makeHare(game.rng, game.world));
  game.tick = 0;
  game.clock = clockAt(seed, 0);
  game.prevPhase = 'dawn';
  game.particles = makeParticles();
  game.floaters = makeFloaters();
  game.craftOpen = false;
  game.placement = null;
  game.toast = null;
  game.stats = { harvested: 0, wolvesDown: 0, meals: 0, builds: 0 };
  game.shake = 0;
  game.spawnedNightDay = 0;
  game.deathCause = '';
}

function setToast(text, ticks) {
  game.toast = { text, until: game.tick + (ticks || 240) };
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

// ---------- actions (shared by mouse, keys, and the autopilot) ----------

function actionCraft(recipeId) {
  const recipe = recipeById(recipeId);
  if (!recipe) return { ok: false };
  const result = craftRecipe(game.world, game.player, recipe);
  if (!result.ok) {
    setToast(result.reason + ' — ' + recipe.name, 150);
    return result;
  }
  if (result.placement) {
    game.placement = {
      recipe,
      validAt: (tx, ty) => placementValid(game.world, game.player, tx, ty),
    };
    setToast('Click a tile to place the ' + recipe.name, 200);
  } else {
    playCraft();
    setToast(recipe.name + ' crafted', 150);
    addFloater(game.floaters, game.player.x, game.player.y - 26, recipe.name + '!', '#a8d88a');
  }
  return result;
}

function actionPlaceAt(tx, ty) {
  if (!game.placement) return { ok: false };
  const recipe = game.placement.recipe;
  const result = placeBuild(game.world, game.player, recipe, tx, ty);
  if (!result.ok) {
    setToast(result.reason, 120);
    return result;
  }
  result.build.bornTick = game.tick;
  game.stats.builds++;
  playCraft();
  spawnParticles(game.particles, tx * TILE + 16, ty * TILE + 16, 'spark', 8, game.rng);
  addFloater(game.floaters, tx * TILE + 16, ty * TILE, recipe.name + ' built', '#f7c948');
  const stillAffordable = Object.entries(recipe.cost)
    .every(([item, n]) => (game.player.inventory[item] || 0) >= n);
  if (recipe.id !== 'fence' || !stillAffordable) game.placement = null;
  return result;
}

function actionEat() {
  const label = eatBestFood(game.player);
  if (label) {
    game.stats.meals++;
    playEat();
    addFloater(game.floaters, game.player.x, game.player.y - 26, label, '#e8a04c');
  } else {
    setToast('No food carried — pick berries or hunt a hare', 180);
  }
  return label;
}

function actionEatSpecific(itemId) {
  const inv = game.player.inventory;
  const p = game.player;
  let label = null;
  if (itemId === 'berries' && inv.berries > 0) { inv.berries--; p.hunger = Math.min(100, p.hunger + 12); label = 'Berries +12'; }
  else if (itemId === 'meat' && inv.meat > 0) { inv.meat--; p.hunger = Math.min(100, p.hunger + 8); p.health = Math.max(1, p.health - 4); label = 'Raw meat +8 (cook it!)'; }
  else if (itemId === 'jam' && inv.jam > 0) { inv.jam--; p.hunger = Math.min(100, p.hunger + 34); p.health = Math.min(100, p.health + 10); label = 'Berry jam +34'; }
  else if (itemId === 'roast' && inv.roast > 0) { inv.roast--; p.hunger = Math.min(100, p.hunger + 46); p.health = Math.min(100, p.health + 6); label = 'Roast meat +46'; }
  else if (itemId === 'bandage') label = useBandage(p);
  if (label) {
    if (itemId !== 'bandage') game.stats.meals++;
    playEat();
    addFloater(game.floaters, p.x, p.y - 26, label, '#e8a04c');
  }
  return label;
}

function actionBandage() {
  const label = useBandage(game.player);
  if (label) {
    playEat();
    addFloater(game.floaters, game.player.x, game.player.y - 26, label, '#a8d88a');
  } else {
    setToast('No bandage ready (craft one from 2 fiber)', 160);
  }
  return label;
}

// ---------- one simulation tick ----------

function stepGame(controls) {
  const { world, player } = game;
  game.tick++;
  game.clock = clockAt(seed, game.tick);
  const clock = game.clock;

  // Nightfall sends the pack; dawn calls it off.
  if (clock.isNight && game.spawnedNightDay !== clock.day) {
    game.spawnedNightDay = clock.day;
    const count = wolvesForNight(clock.day);
    for (let i = 0; i < count; i++) game.creatures.push(makeWolf(game.rng, world, player));
    setToast('Night falls — the duskfangs are hunting. Stay by the fire!', 320);
    announce('Night has fallen. Duskfangs are hunting.');
  }
  if (clock.phase === 'dawn' && game.prevPhase === 'night') {
    playDawnChime();
    setToast('Dawn of day ' + clock.day + ' — you made it through the night', 300);
    announce('Dawn of day ' + clock.day + '.');
  }
  if (clock.phase === 'dusk' && game.prevPhase === 'day') {
    setToast('Dusk — finish building and light the fire', 260);
  }
  game.prevPhase = clock.phase;

  stepPlayerMovement(world, player, controls, clock);

  if (controls.swing) resolveSwing();

  // Creatures.
  for (const c of game.creatures) {
    if (c.hp <= 0) continue;
    if (c.kind === 'wolf') {
      const event = stepWolf(world, c, player, clock);
      if (event && event.type === 'bite') {
        hurtPlayer(player, 8);
        game.shake = 7;
        playBite();
        addFloater(game.floaters, player.x, player.y - 30, '-8 HP', '#ff7a6b');
        spawnParticles(game.particles, player.x, player.y, 'spark', 6, game.rng);
      } else if (event && event.type === 'fence') {
        event.build.hp -= 1;
        spawnParticles(game.particles, event.build.tx * TILE + 16, event.build.ty * TILE + 16, 'leaf', 4, game.rng);
        if (event.build.hp <= 0) {
          world.builds = world.builds.filter((b) => b !== event.build);
          setToast('A fence has been chewed through!', 220);
          addFloater(game.floaters, event.build.tx * TILE + 16, event.build.ty * TILE, 'Fence down!', '#ff7a6b');
        }
      }
    } else {
      stepHare(world, c, player, game.rng);
    }
  }
  game.creatures = game.creatures.filter((c) => {
    if (c.hp <= 0) return false;
    if (c.kind === 'wolf' && c.fleeing && Math.hypot(c.x - player.x, c.y - player.y) > 680) return false;
    return true;
  });

  // Keep the meadow stocked with hares by day.
  game.hareTimer++;
  if (game.hareTimer >= 480) {
    game.hareTimer = 0;
    const hares = game.creatures.filter((c) => c.kind === 'hare').length;
    if (hares < 6 && !clock.isNight) game.creatures.push(makeHare(game.rng, world));
  }

  regrowNodes(world, game.tick);
  restByFire(player, nearCampfire(world, player, 110));

  // Fire embers, smoke, and rain.
  for (const b of world.builds) {
    if (b.kind !== 'campfire') continue;
    if (game.tick % 7 === 0) {
      spawnParticles(game.particles, b.tx * TILE + 16, b.ty * TILE + 10, 'ember', 1, game.rng);
    }
    if (game.tick % 16 === 0) {
      spawnParticles(game.particles, b.tx * TILE + 16, b.ty * TILE + 2, 'smoke', 1, game.rng);
    }
  }
  if (clock.raining) {
    const cam = cameraFor(player, 0, 0);
    for (let i = 0; i < 5; i++) {
      game.particles.push({
        x: cam.x + game.rng.range(-30, VIEW_W + 30),
        y: cam.y - 12,
        vx: -1.6, vy: 7,
        life: 0, maxLife: 46, kind: 'rain', size: 1.6,
      });
    }
  }

  // A nearby duskfang announces itself.
  if (clock.isNight && game.tick % 130 === 0) {
    const nearWolf = game.creatures.some((c) => c.kind === 'wolf' && c.hp > 0
      && Math.hypot(c.x - player.x, c.y - player.y) < 300);
    if (nearWolf) playGrowl();
  }

  // Fire crackle follows distance to the nearest fire.
  let nearestFire = Infinity;
  for (const b of world.builds) {
    if (b.kind !== 'campfire') continue;
    const d = Math.hypot(player.x - (b.tx * TILE + 16), player.y - (b.ty * TILE + 16));
    if (d < nearestFire) nearestFire = d;
  }
  setFireProximity(nearestFire === Infinity ? 0 : 1 - nearestFire / 340);

  stepParticles(game.particles);
  stepFloaters(game.floaters);
  if (game.shake > 0) game.shake--;

  if (player.health <= 0 && game.state === 'playing') {
    game.state = 'gameover';
    game.deathCause = player.hunger <= 0
      ? 'Hunger hollowed you out before the dark could.'
      : 'The duskfangs dragged you into the dark.';
    announce('Game over. ' + game.deathCause);
  }
}

function resolveSwing() {
  const { world, player } = game;
  const hit = trySwing(world, player, game.creatures);
  if (!hit) return;
  const dmg = swingDamage(player);
  if (hit.type === 'creature') {
    const c = hit.creature;
    c.hp -= dmg;
    c.hurtFlash = 8;
    const push = 7;
    c.x += Math.cos(player.facing) * push;
    c.y += Math.sin(player.facing) * push;
    spawnParticles(game.particles, c.x, c.y, 'spark', 5, game.rng);
    if (c.kind === 'wolf') playRockHit(); else playChop();
    if (c.hp <= 0) {
      if (c.kind === 'hare') {
        player.inventory.meat++;
        addFloater(game.floaters, c.x, c.y - 16, '+1 Meat', '#e8a04c');
        spawnParticles(game.particles, c.x, c.y, 'berry', 6, game.rng);
      } else {
        game.stats.wolvesDown++;
        playWolfDown();
        addFloater(game.floaters, c.x, c.y - 18, 'Duskfang felled!', '#f7c948');
        spawnParticles(game.particles, c.x, c.y, 'spark', 12, game.rng);
        if (game.rng.chance(0.5)) {
          player.inventory.meat++;
          addFloater(game.floaters, c.x, c.y - 34, '+1 Meat', '#e8a04c');
        }
      }
      playPickup();
    }
    return;
  }
  const node = hit.node;
  node.hp -= dmg;
  node.shake = 7;
  const nx = node.tx * TILE + 16;
  const ny = node.ty * TILE + 14;
  if (node.kind === 'pine') { playChop(); spawnParticles(game.particles, nx, ny, 'leaf', 5, game.rng); }
  else if (node.kind === 'rock') { playRockHit(); spawnParticles(game.particles, nx, ny, 'stone', 5, game.rng); }
  else if (node.kind === 'bush') { playPickup(); spawnParticles(game.particles, nx, ny, 'berry', 5, game.rng); }
  else { playPickup(); spawnParticles(game.particles, nx, ny, 'leaf', 4, game.rng); }

  if (node.hp <= 0) {
    const gains = harvestYield(node.kind, player.inventory.axe);
    for (const [item, n] of Object.entries(gains)) {
      player.inventory[item] += n;
      const label = item.charAt(0).toUpperCase() + item.slice(1);
      addFloater(game.floaters, nx, ny - 14, '+' + n + ' ' + label, '#ffffff');
    }
    game.stats.harvested++;
    spawnParticles(game.particles, nx, ny, 'spark', 7, game.rng);
    if (node.kind === 'bush') node.regrowAt = game.tick + 3600;
    playPickup();
  }
}

// ---------- rendering ----------

function render() {
  const shakeX = game.shake > 0 ? game.rng.range(-game.shake, game.shake) * 0.5 : 0;
  const shakeY = game.shake > 0 ? game.rng.range(-game.shake, game.shake) * 0.5 : 0;
  let camera;
  if (game.state === 'title') {
    const drift = Math.sin(game.tick * 0.004) * 60;
    camera = cameraFor(game.player, drift, Math.cos(game.tick * 0.003) * 30);
  } else {
    camera = cameraFor(game.player, shakeX, shakeY);
  }
  game.mouseWorld = {
    x: camera.x + input.mouseX,
    y: camera.y + input.mouseY,
  };
  drawWorld(ctx, {
    world: game.world,
    player: game.player,
    creatures: game.creatures,
    clock: game.clock,
    tick: game.tick,
    camera,
    particles: game.particles,
    floaters: game.floaters,
    placement: game.placement,
    mouseWorld: game.mouseWorld,
  });
  const view = {
    player: game.player,
    clock: game.clock,
    world: game.world,
    creatures: game.creatures,
    camera,
    craftOpen: game.craftOpen,
    placement: game.placement,
    toast: game.toast,
    tick: game.tick,
    seed,
    stats: game.stats,
    deathCause: game.deathCause,
  };
  if (game.state === 'title') drawTitleScreen(ctx, view);
  else {
    drawHud(ctx, view);
    if (game.state === 'paused') drawPauseScreen(ctx);
    if (game.state === 'gameover') drawGameOverScreen(ctx, view);
  }
}

// ---------- human input routing ----------

const input = makeInput(canvas);
const SLOT_ITEMS = ['wood', 'stone', 'fiber', 'berries', 'meat', 'jam', 'roast', 'bandage'];

function handleClicks() {
  if (input.rightClicked && game.placement) game.placement = null;
  if (!input.clicked) return;
  ensureAudio();
  const mx = input.mouseX;
  const my = input.mouseY;

  if (game.state === 'title') {
    if (pointInRect(mx, my, playButtonRect())) startPlaying();
    return;
  }
  if (game.state === 'gameover') {
    if (pointInRect(mx, my, restartButtonRect())) restart();
    return;
  }
  if (game.state !== 'playing') return;

  if (pointInRect(mx, my, craftToggleRect())) {
    game.craftOpen = !game.craftOpen;
    return;
  }
  if (game.craftOpen) {
    const view = { world: game.world, player: game.player };
    for (const btn of craftButtons(view)) {
      if (pointInRect(mx, my, btn)) {
        actionCraft(btn.recipe.id);
        return;
      }
    }
  }
  if (game.placement) {
    const tx = Math.floor(game.mouseWorld.x / TILE);
    const ty = Math.floor(game.mouseWorld.y / TILE);
    actionPlaceAt(tx, ty);
  }
}

function handleKeys() {
  if (input.pressed.size === 0) return;
  ensureAudio();
  if (game.state === 'title') {
    if (input.pressed.has('enter') || input.pressed.has(' ')) startPlaying();
    return;
  }
  if (game.state === 'gameover') {
    if (input.pressed.has('r') || input.pressed.has('enter')) restart();
    return;
  }
  if (input.pressed.has('escape')) {
    if (game.placement) game.placement = null;
    else if (game.craftOpen) game.craftOpen = false;
    else game.state = game.state === 'paused' ? 'playing' : 'paused';
    return;
  }
  if (game.state !== 'playing') return;
  if (input.pressed.has('c') || input.pressed.has('tab')) game.craftOpen = !game.craftOpen;
  if (input.pressed.has('q')) actionEat();
  if (input.pressed.has('b')) actionBandage();
  if (input.pressed.has('t') && game.player.inventory.torch) {
    game.player.inventory.torchLit = !game.player.inventory.torchLit;
  }
  if (input.pressed.has('m')) setToast(toggleMute() ? 'Sound off' : 'Sound on', 120);
  for (let i = 0; i < SLOT_ITEMS.length; i++) {
    if (input.pressed.has(String(i + 1))) actionEatSpecific(SLOT_ITEMS[i]);
  }
}

function startPlaying() {
  game.state = 'playing';
  setToast('Gather wood and stone — craft an axe, then a campfire before dusk', 340);
  announce('Day 1. Gather wood and stone, craft an axe and a campfire before dusk.');
}

function restart() {
  resetGame();
  startPlaying();
}

// ---------- main loops ----------

resetGame();

if (shotScene) {
  // Screenshot mode: the autopilot plays the real rules forward from a
  // fresh seeded world, then the page settles on one rendered frame.
  game.state = 'playing';
  const api = {
    craft: actionCraft,
    placeAt: actionPlaceAt,
    eat: actionEat,
    eatItem: actionEatSpecific,
    bandage: actionBandage,
    setCraftOpen: (open) => { game.craftOpen = open; },
    setTorchLit: (lit) => { game.player.inventory.torchLit = lit; },
    cancelPlacement: () => { game.placement = null; },
  };
  const bot = createShotBot(shotScene, game, api);
  let steps = 0;
  const MAX_STEPS = 90000;
  while (!bot.done && steps < MAX_STEPS) {
    const controls = bot.controls();
    stepGame(controls);
    bot.afterStep();
    steps++;
    if (game.state === 'gameover') break;
  }
  render();
  window.__shotReady = true;
  window.__shotState = {
    scene: shotScene,
    steps,
    done: bot.done,
    tick: game.tick,
    day: game.clock.day,
    phase: game.clock.phase,
    raining: game.clock.raining,
    health: Math.round(game.player.health),
    hunger: Math.round(game.player.hunger),
    inventory: { ...game.player.inventory },
    builds: game.world.builds.map((b) => b.kind),
    wolves: game.creatures.filter((c) => c.kind === 'wolf' && c.hp > 0).length,
    hares: game.creatures.filter((c) => c.kind === 'hare' && c.hp > 0).length,
    stats: { ...game.stats },
    state: game.state,
  };
  window.__game = game;
} else {
  const STEP_MS = 1000 / 60;
  let lastTime = null;
  let accumulator = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (lastTime === null) lastTime = now;
    let dt = now - lastTime;
    lastTime = now;
    if (dt > 120) dt = 120;
    accumulator += dt;

    updateAim(input, VIEW_W, VIEW_H);
    handleClicks();
    handleKeys();

    while (accumulator >= STEP_MS) {
      accumulator -= STEP_MS;
      if (game.state === 'playing') {
        const uiBusy = game.placement !== null;
        stepGame({
          moveX: input.moveX,
          moveY: input.moveY,
          sprint: input.sprint,
          aimAngle: input.aimAngle,
          swing: input.mouseDown && !uiBusy,
        });
      } else if (game.state === 'title') {
        game.tick++;
        game.clock = clockAt(seed, game.tick);
        stepParticles(game.particles);
      }
    }
    consumeInput(input);
    render();
  }
  requestAnimationFrame(frame);
}
