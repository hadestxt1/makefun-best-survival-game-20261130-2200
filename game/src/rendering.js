// Emberfall Hollow — drawing the hollow.
//
// Flat-shaded canvas art in a dusk-meadow palette: layered pines, stone
// outcrops, berry thickets, a hooded wanderer with an orange scarf, and
// duskfangs whose ember eyes burn through the night overlay. Firelight
// is punched out of the darkness, rain streaks past, and every hit and
// pickup throws off particles so cause and effect read at a glance.

import { TILE, WORLD_W, WORLD_H, TERRAIN, terrainAt } from './world-generation.js';
import { hash01 } from './seeded-random.js';
import { campfireLightRadius, TORCH_LIGHT_RADIUS } from './creatures.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

const GRASS_SHADES = ['#5c8a49', '#649050'];
const MEADOW_SHADES = ['#7cab57', '#82b05c'];
const SAND_SHADES = ['#d8bf88', '#dfc48e'];

// ---------- particles & floating text ----------

export function makeParticles() {
  return [];
}

export function spawnParticles(particles, x, y, kind, count, rng) {
  for (let i = 0; i < count; i++) {
    const angle = rng.range(0, Math.PI * 2);
    const speed = rng.range(0.4, 2.2);
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.6,
      life: 0,
      maxLife: rng.int(18, 42),
      kind,
      size: rng.range(2, 4.5),
    });
  }
}

export function stepParticles(particles) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life++;
    p.x += p.vx;
    p.y += p.vy;
    if (p.kind === 'rain') {
      p.vy += 0.35;
    } else if (p.kind === 'smoke') {
      p.vy -= 0.02;
      p.size += 0.06;
    } else if (p.kind === 'ember') {
      p.vy -= 0.03;
    } else {
      p.vy += 0.12;
    }
    if (p.life >= p.maxLife) particles.splice(i, 1);
  }
}

export function makeFloaters() {
  return [];
}

export function addFloater(floaters, x, y, text, color) {
  floaters.push({ x, y, text, color: color || '#ffffff', life: 0, maxLife: 66 });
}

export function stepFloaters(floaters) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.life++;
    f.y -= 0.55;
    if (f.life >= f.maxLife) floaters.splice(i, 1);
  }
}

// ---------- camera ----------

export function cameraFor(player, shakeX, shakeY) {
  const maxX = Math.max(0, WORLD_W * TILE - VIEW_W);
  const maxY = Math.max(0, WORLD_H * TILE - VIEW_H);
  return {
    x: Math.max(0, Math.min(maxX, player.x - VIEW_W / 2 + (shakeX || 0))),
    y: Math.max(0, Math.min(maxY, player.y - VIEW_H / 2 + (shakeY || 0))),
  };
}

// ---------- the world ----------

export function drawWorld(ctx, view) {
  const { world, player, creatures, clock, tick, camera, particles, floaters, placement } = view;
  ctx.save();
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));

  drawTerrain(ctx, world, camera, tick);
  drawSortedActors(ctx, view);
  if (placement) drawPlacementGhost(ctx, world, player, placement, view.mouseWorld);
  drawParticles(ctx, particles);

  ctx.restore();

  drawLighting(ctx, view);
  drawFloaters(ctx, floaters, camera);
  if (player.hurtFlash > 0) {
    ctx.fillStyle = 'rgba(200,40,30,' + (player.hurtFlash / 40) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawTerrain(ctx, world, camera, tick) {
  const startTx = Math.max(0, Math.floor(camera.x / TILE));
  const startTy = Math.max(0, Math.floor(camera.y / TILE));
  const endTx = Math.min(WORLD_W - 1, Math.ceil((camera.x + VIEW_W) / TILE));
  const endTy = Math.min(WORLD_H - 1, Math.ceil((camera.y + VIEW_H) / TILE));
  for (let ty = startTy; ty <= endTy; ty++) {
    for (let tx = startTx; tx <= endTx; tx++) {
      const t = terrainAt(world, tx, ty);
      const px = tx * TILE;
      const py = ty * TILE;
      const shade = Math.floor(hash01(world.seed * 23 + 8, tx, ty) * 2);
      if (t === TERRAIN.WATER) {
        ctx.fillStyle = '#38689c';
        ctx.fillRect(px, py, TILE, TILE);
        const shimmer = Math.sin(tick * 0.05 + tx * 1.7 + ty * 2.3) > 0.55;
        if (shimmer) {
          ctx.fillStyle = 'rgba(180,220,255,0.35)';
          ctx.fillRect(px + 6, py + 10, 12, 3);
          ctx.fillRect(px + 16, py + 21, 9, 3);
        }
      } else if (t === TERRAIN.SAND) {
        ctx.fillStyle = SAND_SHADES[shade];
        ctx.fillRect(px, py, TILE, TILE);
      } else if (t === TERRAIN.MEADOW) {
        ctx.fillStyle = MEADOW_SHADES[shade];
        ctx.fillRect(px, py, TILE, TILE);
        const flower = hash01(world.seed * 29 + 9, tx, ty);
        if (flower > 0.88) {
          ctx.fillStyle = flower > 0.9 ? '#f2d06b' : '#e88bb0';
          ctx.beginPath();
          ctx.arc(px + 8 + flower * 14, py + 9 + shade * 4, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = GRASS_SHADES[shade];
        ctx.fillRect(px, py, TILE, TILE);
        if (hash01(world.seed * 31 + 10, tx, ty) > 0.82) {
          ctx.strokeStyle = 'rgba(40,80,35,0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(px + 10, py + 24);
          ctx.lineTo(px + 8, py + 15);
          ctx.moveTo(px + 16, py + 25);
          ctx.lineTo(px + 17, py + 14);
          ctx.stroke();
        }
      }
    }
  }
}

function drawSortedActors(ctx, view) {
  const { world, player, creatures, tick, camera } = view;
  const drawables = [];
  const startTx = Math.max(0, Math.floor(camera.x / TILE) - 1);
  const startTy = Math.max(0, Math.floor(camera.y / TILE) - 1);
  const endTx = Math.min(WORLD_W - 1, Math.ceil((camera.x + VIEW_W) / TILE) + 1);
  const endTy = Math.min(WORLD_H - 1, Math.ceil((camera.y + VIEW_H) / TILE) + 1);

  for (let ty = startTy; ty <= endTy; ty++) {
    for (let tx = startTx; tx <= endTx; tx++) {
      const node = world.nodes.get(tx + ',' + ty);
      if (node) drawables.push({ y: ty * TILE + TILE, draw: () => drawNode(ctx, node, tick) });
    }
  }
  for (const b of world.builds) {
    drawables.push({ y: b.ty * TILE + TILE, draw: () => drawBuild(ctx, b, tick) });
  }
  for (const c of creatures) {
    if (c.hp > 0) drawables.push({ y: c.y + 8, draw: () => drawCreature(ctx, c, tick) });
  }
  drawables.push({ y: player.y + 10, draw: () => drawPlayer(ctx, player, tick) });

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
}

function drawNode(ctx, node, tick) {
  const cx = node.tx * TILE + TILE / 2 + (node.shake > 0 ? (node.shake % 2 === 0 ? 2 : -2) : 0);
  const baseY = node.ty * TILE + TILE - 3;
  if (node.kind === 'pine') {
    if (node.hp <= 0) {
      ctx.fillStyle = '#7a5a38';
      ctx.fillRect(cx - 6, baseY - 8, 12, 8);
      ctx.fillStyle = '#a8845c';
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 8, 6, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const sway = Math.sin(tick * 0.02 + node.tx * 1.3) * 1.2;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY, 15, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(cx - 3, baseY - 16, 6, 16);
    const layers = [
      { w: 34, y: baseY - 18, c: '#2f5d33' },
      { w: 27, y: baseY - 32, c: '#3a7040' },
      { w: 19, y: baseY - 45, c: '#47824a' },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.c;
      ctx.beginPath();
      ctx.moveTo(cx - layer.w / 2 + sway, layer.y);
      ctx.lineTo(cx + layer.w / 2 + sway, layer.y);
      ctx.lineTo(cx + sway, layer.y - 16);
      ctx.closePath();
      ctx.fill();
    }
  } else if (node.kind === 'rock') {
    if (node.hp <= 0) {
      ctx.fillStyle = '#8b8f96';
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 3, 10, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY, 14, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7d828c';
    ctx.beginPath();
    ctx.moveTo(cx - 13, baseY);
    ctx.lineTo(cx - 8, baseY - 13);
    ctx.lineTo(cx + 2, baseY - 18);
    ctx.lineTo(cx + 12, baseY - 9);
    ctx.lineTo(cx + 13, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath();
    ctx.moveTo(cx - 8, baseY - 13);
    ctx.lineTo(cx + 2, baseY - 18);
    ctx.lineTo(cx + 6, baseY - 8);
    ctx.lineTo(cx - 3, baseY - 6);
    ctx.closePath();
    ctx.fill();
  } else if (node.kind === 'bush') {
    ctx.fillStyle = '#3f7a3c';
    ctx.beginPath();
    ctx.arc(cx - 7, baseY - 7, 8, 0, Math.PI * 2);
    ctx.arc(cx + 7, baseY - 7, 8, 0, Math.PI * 2);
    ctx.arc(cx, baseY - 12, 9, 0, Math.PI * 2);
    ctx.fill();
    if (node.hp > 0) {
      ctx.fillStyle = '#d94f5c';
      const berries = [[-8, -9], [3, -15], [9, -6], [-2, -5], [6, -11]];
      for (const [ox, oy] of berries) {
        ctx.beginPath();
        ctx.arc(cx + ox, baseY + oy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // fiber tuft: pale seed heads on thin stalks
    ctx.strokeStyle = '#b8a95e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = -2; i <= 2; i++) {
      ctx.moveTo(cx + i * 3, baseY);
      ctx.quadraticCurveTo(cx + i * 4, baseY - 8, cx + i * 5, baseY - 13 - Math.abs(i));
    }
    ctx.stroke();
    ctx.fillStyle = '#e6d88a';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(cx + i * 5, baseY - 13 - Math.abs(i), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBuild(ctx, build, tick) {
  const cx = build.tx * TILE + TILE / 2;
  const baseY = build.ty * TILE + TILE - 3;
  if (build.kind === 'campfire') {
    ctx.fillStyle = '#6e7278';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * 12, baseY - 4 + Math.sin(a) * 4, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5d4028';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 9, baseY - 3);
    ctx.lineTo(cx + 8, baseY - 8);
    ctx.moveTo(cx + 9, baseY - 3);
    ctx.lineTo(cx - 8, baseY - 8);
    ctx.stroke();
    const flicker = Math.sin(tick * 0.55 + build.tx * 2.1) * 2 + Math.sin(tick * 1.3) * 1.2;
    const flameH = 20 + flicker;
    ctx.fillStyle = '#e8762b';
    ctx.beginPath();
    ctx.moveTo(cx - 8, baseY - 5);
    ctx.quadraticCurveTo(cx - 3, baseY - flameH * 0.6, cx, baseY - flameH);
    ctx.quadraticCurveTo(cx + 4, baseY - flameH * 0.6, cx + 8, baseY - 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f7c948';
    ctx.beginPath();
    ctx.moveTo(cx - 4.5, baseY - 5);
    ctx.quadraticCurveTo(cx - 1.5, baseY - flameH * 0.45, cx, baseY - flameH * 0.68);
    ctx.quadraticCurveTo(cx + 2, baseY - flameH * 0.45, cx + 4.5, baseY - 5);
    ctx.closePath();
    ctx.fill();
  } else if (build.kind === 'fence') {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(cx - 15, baseY - 2, 30, 4);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(cx - 14, baseY - 22, 5, 22);
    ctx.fillRect(cx + 9, baseY - 22, 5, 22);
    ctx.fillRect(cx - 2.5, baseY - 24, 5, 24);
    ctx.fillStyle = '#a07c4e';
    ctx.fillRect(cx - 15, baseY - 19, 30, 4.5);
    ctx.fillRect(cx - 15, baseY - 9, 30, 4.5);
    if (build.hp <= 3) {
      ctx.strokeStyle = '#4a3820';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 10, baseY - 20);
      ctx.lineTo(cx - 4, baseY - 8);
      ctx.moveTo(cx + 6, baseY - 18);
      ctx.lineTo(cx + 11, baseY - 7);
      ctx.stroke();
    }
  }
}

function drawCreature(ctx, c, tick) {
  if (c.kind === 'hare') drawHare(ctx, c, tick);
  else drawWolf(ctx, c, tick);
}

function drawHare(ctx, hare, tick) {
  const hop = Math.abs(Math.sin(hare.hopPhase)) * 3;
  const y = hare.y - hop;
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(hare.x, hare.y + 6, 10, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  const flash = hare.hurtFlash > 0;
  ctx.fillStyle = flash ? '#ffffff' : '#c9a876';
  ctx.beginPath();
  ctx.ellipse(hare.x, y, 10, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const hx = hare.x + Math.cos(hare.heading) * 8;
  const hy = y + Math.sin(hare.heading) * 4 - 3;
  ctx.beginPath();
  ctx.arc(hx, hy, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = flash ? '#ffffff' : '#b89468';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(hx - 2, hy - 4);
  ctx.lineTo(hx - 4, hy - 13);
  ctx.moveTo(hx + 2, hy - 4);
  ctx.lineTo(hx + 3, hy - 13);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(hare.x - Math.cos(hare.heading) * 10, y - 2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.arc(hx + 2, hy - 1, 1.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawWolf(ctx, wolf, tick) {
  const flash = wolf.hurtFlash > 0;
  const body = flash ? '#e8ecf4' : '#2e3242';
  const dark = flash ? '#c9d2e4' : '#222633';
  const run = Math.sin(tick * 0.5 + wolf.x * 0.05) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(wolf.x, wolf.y + 8, 16, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.rotate(wolf.heading);
  // legs
  ctx.fillStyle = dark;
  ctx.fillRect(-11, 3 + run * 0.4, 4, 7);
  ctx.fillRect(6, 3 - run * 0.4, 4, 7);
  ctx.fillRect(-11, -9 - run * 0.4, 4, 7);
  ctx.fillRect(6, -9 + run * 0.4, 4, 7);
  // tail
  ctx.strokeStyle = body;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(-21, -3, -23, 2);
  ctx.stroke();
  // body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.ellipse(15, 0, 8, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(19, -3.5);
  ctx.lineTo(27, 0);
  ctx.lineTo(19, 3.5);
  ctx.closePath();
  ctx.fill();
  // ears
  ctx.beginPath();
  ctx.moveTo(10, -5);
  ctx.lineTo(12, -11);
  ctx.lineTo(15, -5);
  ctx.closePath();
  ctx.fill();
  // ember eye (the glint is redrawn after the darkness overlay)
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(17, -2.4, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, player, tick) {
  const bob = player.moving ? Math.abs(Math.sin(player.walkPhase)) * 2.2 : Math.sin(tick * 0.06) * 0.7;
  const y = player.y - bob;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 10, 11, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  const flash = player.hurtFlash > 0;
  // cloak
  ctx.fillStyle = flash ? '#ffffff' : '#2e7d74';
  ctx.beginPath();
  ctx.moveTo(player.x - 9, y + 10);
  ctx.quadraticCurveTo(player.x - 10, y - 6, player.x, y - 9);
  ctx.quadraticCurveTo(player.x + 10, y - 6, player.x + 9, y + 10);
  ctx.closePath();
  ctx.fill();
  // hood + face
  ctx.fillStyle = flash ? '#ffffff' : '#256a62';
  ctx.beginPath();
  ctx.arc(player.x, y - 10, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath();
  ctx.arc(player.x, y - 9, 4.6, 0, Math.PI * 2);
  ctx.fill();
  // orange scarf
  ctx.fillStyle = '#e8873a';
  ctx.fillRect(player.x - 6, y - 5, 12, 3.4);
  const scarfWave = Math.sin(tick * 0.18) * 1.6;
  ctx.beginPath();
  ctx.moveTo(player.x - 5, y - 3);
  ctx.quadraticCurveTo(player.x - 11, y + 2 + scarfWave, player.x - 9, y + 7 + scarfWave);
  ctx.lineTo(player.x - 4, y + 4);
  ctx.closePath();
  ctx.fill();

  // tool arm + swing arc
  const fx = Math.cos(player.facing);
  const fy = Math.sin(player.facing);
  const handX = player.x + fx * 11;
  const handY = y + fy * 8;
  if (player.swingLeft > 0) {
    const progress = 1 - player.swingLeft / 14;
    const arcAngle = player.facing - 0.9 + progress * 1.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, y, 30, arcAngle - 0.5, arcAngle + 0.5);
    ctx.stroke();
    const toolX = player.x + Math.cos(arcAngle) * 26;
    const toolY = y + Math.sin(arcAngle) * 26;
    drawTool(ctx, player, handX, handY, toolX, toolY);
  } else {
    drawTool(ctx, player, handX, handY, handX + fx * 9, handY + fy * 9);
  }

  // lit torch in the other hand
  if (player.inventory.torch && player.inventory.torchLit) {
    const tx = player.x - fx * 10;
    const ty = y - fy * 6 - 4;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(tx, ty + 8);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    const flick = Math.sin(tick * 0.7) * 1.4;
    ctx.fillStyle = '#f7a83c';
    ctx.beginPath();
    ctx.moveTo(tx - 3.4, ty);
    ctx.quadraticCurveTo(tx, ty - 11 - flick, tx + 3.4, ty);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(tx, ty - 3.4, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTool(ctx, player, handX, handY, tipX, tipY) {
  ctx.strokeStyle = '#7a5a38';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();
  if (player.inventory.axe) {
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath();
    ctx.moveTo(tipX - 3, tipY - 5);
    ctx.lineTo(tipX + 6, tipY - 2);
    ctx.lineTo(tipX + 5, tipY + 4);
    ctx.lineTo(tipX - 3, tipY + 3);
    ctx.closePath();
    ctx.fill();
  }
}

function drawPlacementGhost(ctx, world, player, placement, mouseWorld) {
  if (!mouseWorld) return;
  const tx = Math.floor(mouseWorld.x / TILE);
  const ty = Math.floor(mouseWorld.y / TILE);
  const ok = placement.validAt(tx, ty);
  ctx.fillStyle = ok ? 'rgba(120,255,150,0.3)' : 'rgba(255,90,80,0.3)';
  ctx.fillRect(tx * TILE, ty * TILE, TILE, TILE);
  ctx.strokeStyle = ok ? '#7dff9a' : '#ff6b5e';
  ctx.lineWidth = 2;
  ctx.strokeRect(tx * TILE + 1, ty * TILE + 1, TILE - 2, TILE - 2);
  ctx.save();
  ctx.globalAlpha = 0.65;
  drawBuild(ctx, { kind: placement.recipe.id, tx, ty, hp: 6 }, 0);
  ctx.restore();
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const fade = 1 - p.life / p.maxLife;
    if (p.kind === 'leaf') ctx.fillStyle = 'rgba(90,160,80,' + fade + ')';
    else if (p.kind === 'stone') ctx.fillStyle = 'rgba(160,165,175,' + fade + ')';
    else if (p.kind === 'berry') ctx.fillStyle = 'rgba(217,79,92,' + fade + ')';
    else if (p.kind === 'ember') ctx.fillStyle = 'rgba(247,168,60,' + fade + ')';
    else if (p.kind === 'smoke') ctx.fillStyle = 'rgba(120,120,130,' + fade * 0.35 + ')';
    else if (p.kind === 'spark') ctx.fillStyle = 'rgba(255,240,170,' + fade + ')';
    else if (p.kind === 'rain') {
      ctx.strokeStyle = 'rgba(170,200,240,' + fade * 0.8 + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 3, p.y + 11);
      ctx.stroke();
      continue;
    } else ctx.fillStyle = 'rgba(255,255,255,' + fade + ')';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- light, night, weather ----------

let shadeCanvas = null;

function drawLighting(ctx, view) {
  const { world, player, creatures, clock, camera, tick } = view;
  const light = clock.light;

  // Dawn and dusk wash the hollow in amber before the dark takes it.
  if (clock.phase === 'dawn' || clock.phase === 'dusk') {
    ctx.fillStyle = 'rgba(255,150,80,0.10)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (clock.raining) {
    ctx.fillStyle = 'rgba(70,90,120,0.14)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  if (light > 0.92) return;

  if (!shadeCanvas) {
    shadeCanvas = document.createElement('canvas');
    shadeCanvas.width = VIEW_W;
    shadeCanvas.height = VIEW_H;
  }
  const sctx = shadeCanvas.getContext('2d');
  sctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const alpha = (1 - light) * 0.84;
  sctx.fillStyle = 'rgba(8,12,34,' + alpha + ')';
  sctx.fillRect(0, 0, VIEW_W, VIEW_H);

  sctx.globalCompositeOperation = 'destination-out';
  // Banded light: concentric rings of rising strength instead of a
  // smooth gradient — a storybook look that also keeps the night
  // readable at a glance.
  const punch = (wx, wy, radius, strength) => {
    const sx = wx - camera.x;
    const sy = wy - camera.y;
    if (sx < -radius || sy < -radius || sx > VIEW_W + radius || sy > VIEW_H + radius) return;
    const bands = [
      [1.0, 0.16], [0.82, 0.2], [0.64, 0.26], [0.47, 0.34], [0.31, 0.46],
    ];
    for (const [scale, alpha] of bands) {
      sctx.fillStyle = 'rgba(0,0,0,' + alpha * strength + ')';
      sctx.beginPath();
      sctx.arc(sx, sy, radius * scale, 0, Math.PI * 2);
      sctx.fill();
    }
  };

  const fireR = campfireLightRadius(clock.raining);
  for (const b of world.builds) {
    if (b.kind !== 'campfire') continue;
    const flick = Math.sin(tick * 0.4 + b.tx * 3.3) * 5;
    punch(b.tx * TILE + TILE / 2, b.ty * TILE + TILE / 2, fireR * 1.25 + flick, 0.95);
  }
  punch(player.x, player.y, 64, 0.55);
  if (player.inventory.torch && player.inventory.torchLit) {
    punch(player.x, player.y, TORCH_LIGHT_RADIUS * 1.3, 0.9);
  }
  sctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(shadeCanvas, 0, 0);

  // Warm glow pools on the ground around each fire, in the same
  // banded style as the light they cast.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of world.builds) {
    if (b.kind !== 'campfire') continue;
    const sx = b.tx * TILE + TILE / 2 - camera.x;
    const sy = b.ty * TILE + TILE / 2 - camera.y;
    for (const [scale, alpha] of [[1.0, 0.05], [0.66, 0.07], [0.36, 0.1]]) {
      ctx.fillStyle = 'rgba(255,150,60,' + alpha + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, fireR * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Duskfang eyes burn through the dark — the warning you see first.
  if (clock.isNight || clock.phase === 'dusk') {
    for (const c of creatures) {
      if (c.kind !== 'wolf' || c.hp <= 0) continue;
      const sx = c.x - camera.x + Math.cos(c.heading) * 17;
      const sy = c.y - camera.y + Math.sin(c.heading) * 17 - 2;
      if (sx < 0 || sy < 0 || sx > VIEW_W || sy > VIEW_H) continue;
      ctx.fillStyle = 'rgba(255,179,71,0.9)';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,150,50,0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawFloaters(ctx, floaters, camera) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const f of floaters) {
    const fade = 1 - f.life / f.maxLife;
    const sx = f.x - camera.x;
    const sy = f.y - camera.y;
    ctx.fillStyle = 'rgba(20,16,8,' + fade * 0.65 + ')';
    ctx.fillText(f.text, sx + 1.5, sy + 1.5);
    ctx.globalAlpha = fade;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, sx, sy);
    ctx.globalAlpha = 1;
  }
}
