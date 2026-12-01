// Emberfall Hollow — the heads-up display.
//
// Wood-and-parchment panels in the same palette as the world: health
// and hunger bars with little drawn icons, a sun/moon dial for the
// day, an eight-slot hotbar, a minimap that shows the pack closing in,
// red edge arrows for wolves still off-screen, and the crafting panel
// where gathered things become survival. Title, pause, and game-over
// screens live here too.

import { VIEW_W, VIEW_H } from './rendering.js';
import { WORLD_W, WORLD_H, TERRAIN } from './world-generation.js';
import { RECIPES, costText, craftBlocker } from './crafting.js';
import { phaseLabel } from './weather-and-clock.js';

const PANEL = 'rgba(38,30,20,0.82)';
const PANEL_EDGE = '#8a6a42';
const PARCHMENT = '#f3e5c3';
const MUTED = '#c9b184';

const HOTBAR_ITEMS = [
  { id: 'wood', label: 'Wood' },
  { id: 'stone', label: 'Stone' },
  { id: 'fiber', label: 'Fiber' },
  { id: 'berries', label: 'Berries' },
  { id: 'meat', label: 'Meat' },
  { id: 'jam', label: 'Jam' },
  { id: 'roast', label: 'Roast' },
  { id: 'bandage', label: 'Bandage' },
];

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHeart(ctx, x, y, s) {
  ctx.fillStyle = '#e05252';
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.1, y + s * 0.1, x - s * 0.55, y - s * 0.8, x, y - s * 0.25);
  ctx.bezierCurveTo(x + s * 0.55, y - s * 0.8, x + s * 1.1, y + s * 0.1, x, y + s * 0.9);
  ctx.fill();
}

function drawDrumstick(ctx, x, y, s) {
  ctx.fillStyle = '#d98a4b';
  ctx.beginPath();
  ctx.arc(x - s * 0.2, y - s * 0.2, s * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f3e5c3';
  ctx.lineWidth = s * 0.3;
  ctx.beginPath();
  ctx.moveTo(x + s * 0.25, y + s * 0.25);
  ctx.lineTo(x + s * 0.7, y + s * 0.7);
  ctx.stroke();
  ctx.fillStyle = '#f3e5c3';
  ctx.beginPath();
  ctx.arc(x + s * 0.72, y + s * 0.72, s * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

export function drawItemIcon(ctx, id, cx, cy, s) {
  if (id === 'wood') {
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(cx - s * 0.8, cy - s * 0.3, s * 1.6, s * 0.6);
    ctx.fillStyle = '#c9a876';
    ctx.beginPath();
    ctx.ellipse(cx + s * 0.8, cy, s * 0.28, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'stone') {
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.8, cy + s * 0.5);
    ctx.lineTo(cx - s * 0.4, cy - s * 0.4);
    ctx.lineTo(cx + s * 0.3, cy - s * 0.6);
    ctx.lineTo(cx + s * 0.8, cy + s * 0.1);
    ctx.lineTo(cx + s * 0.6, cy + s * 0.5);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'fiber') {
    ctx.strokeStyle = '#b8a95e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = -1; i <= 1; i++) {
      ctx.moveTo(cx + i * s * 0.35, cy + s * 0.6);
      ctx.lineTo(cx + i * s * 0.5, cy - s * 0.5);
    }
    ctx.stroke();
    ctx.fillStyle = '#e6d88a';
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.55, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'berries') {
    ctx.fillStyle = '#d94f5c';
    for (const [ox, oy] of [[-0.35, 0.15], [0.3, 0.3], [0, -0.3], [0.45, -0.15]]) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, s * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#3f7a3c';
    ctx.beginPath();
    ctx.ellipse(cx, cy - s * 0.55, s * 0.4, s * 0.18, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'meat') {
    drawDrumstick(ctx, cx, cy, s * 0.9);
  } else if (id === 'jam') {
    ctx.fillStyle = '#a63d5c';
    ctx.fillRect(cx - s * 0.45, cy - s * 0.35, s * 0.9, s * 0.95);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(cx - s * 0.5, cy - s * 0.6, s, s * 0.28);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(cx - s * 0.3, cy - s * 0.2, s * 0.18, s * 0.6);
  } else if (id === 'roast') {
    ctx.fillStyle = '#b05c2e';
    ctx.beginPath();
    ctx.arc(cx - s * 0.15, cy - s * 0.1, s * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a04c';
    ctx.beginPath();
    ctx.arc(cx - s * 0.3, cy - s * 0.3, s * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f3e5c3';
    ctx.lineWidth = s * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.3, cy + s * 0.3);
    ctx.lineTo(cx + s * 0.7, cy + s * 0.65);
    ctx.stroke();
  } else if (id === 'bandage') {
    ctx.fillStyle = '#efe6d0';
    ctx.fillRect(cx - s * 0.7, cy - s * 0.35, s * 1.4, s * 0.7);
    ctx.fillStyle = '#d94f5c';
    ctx.fillRect(cx - s * 0.12, cy - s * 0.3, s * 0.24, s * 0.6);
    ctx.fillRect(cx - s * 0.3, cy - s * 0.12, s * 0.6, s * 0.24);
  } else if (id === 'axe') {
    ctx.strokeStyle = '#7a5a38';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.5, cy + s * 0.6);
    ctx.lineTo(cx + s * 0.4, cy - s * 0.4);
    ctx.stroke();
    ctx.fillStyle = '#9aa0aa';
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.15, cy - s * 0.65);
    ctx.lineTo(cx + s * 0.75, cy - s * 0.35);
    ctx.lineTo(cx + s * 0.6, cy + s * 0.05);
    ctx.lineTo(cx + s * 0.1, cy - s * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'torch') {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy + s * 0.65);
    ctx.lineTo(cx, cy - s * 0.1);
    ctx.stroke();
    ctx.fillStyle = '#f7a83c';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.3, cy - s * 0.05);
    ctx.quadraticCurveTo(cx, cy - s * 0.85, cx + s * 0.3, cy - s * 0.05);
    ctx.closePath();
    ctx.fill();
  }
}

function bar(ctx, x, y, w, h, frac, fill, label, iconFn) {
  ctx.fillStyle = 'rgba(20,14,8,0.75)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fw > 2) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, fw, h - 4, (h - 4) / 2);
    ctx.fill();
  }
  iconFn(ctx, x + 13, y + h / 2, 7);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText(label, x + w - 8, y + h / 2 + 4);
}

export function drawHud(ctx, view) {
  const { player, clock, world, creatures, camera, craftOpen, placement, toast, tick } = view;

  // health + hunger, top-left
  panel(ctx, 14, 12, 252, 74);
  bar(ctx, 24, 22, 232, 24, player.health / 100, '#d94f4f',
    Math.ceil(player.health) + ' HP', drawHeart);
  bar(ctx, 24, 52, 232, 24, player.hunger / 100, '#e8a04c',
    Math.ceil(player.hunger) + ' Food', drawDrumstick);
  if (player.hunger < 25 && Math.floor(tick / 20) % 2 === 0) {
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb347';
    ctx.fillText('Hungry! Press Q to eat', 24, 100);
  }

  drawDayDial(ctx, clock);
  drawMinimap(ctx, world, player, creatures);
  drawDangerArrows(ctx, creatures, camera);
  drawHotbar(ctx, player);
  drawToolBadges(ctx, player);
  drawCraftToggle(ctx, craftOpen);
  if (craftOpen) drawCraftPanel(ctx, view);
  if (placement) drawPlacementHint(ctx, placement);
  if (toast && tick < toast.until) drawToast(ctx, toast.text);
  drawControlsHint(ctx);
}

function drawDayDial(ctx, clock) {
  const cx = VIEW_W / 2;
  const cy = 30;
  panel(ctx, cx - 120, 10, 240, 52);
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy + 16, 26, Math.PI, 0);
  ctx.stroke();
  const angle = Math.PI + clock.frac * Math.PI * 2;
  const isDaySide = clock.frac < 0.62;
  const dotAngle = Math.PI + (isDaySide ? clock.frac / 0.62 : (clock.frac - 0.62) / 0.38) * Math.PI;
  const dx = cx + Math.cos(dotAngle) * 26;
  const dy = cy + 16 + Math.sin(dotAngle) * 26 * (isDaySide ? 1 : -0.55) - (isDaySide ? 0 : 8);
  if (isDaySide) {
    ctx.fillStyle = '#f7c948';
    ctx.beginPath();
    ctx.arc(dx, dy, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#dbe7ff';
    ctx.beginPath();
    ctx.arc(dx, dy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(38,30,20,1)';
    ctx.beginPath();
    ctx.arc(dx + 2.4, dy - 1.4, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText('Day ' + clock.day + ' · ' + phaseLabel(clock.phase) + (clock.raining ? ' · Rain' : ''), cx, 56);
  if (clock.phase === 'dusk') {
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillStyle = '#ffb347';
    ctx.fillText('Night is coming — get to the fire!', cx, 78);
  }
}

function drawMinimap(ctx, world, player, creatures) {
  const w = 152;
  const h = 114;
  const x = VIEW_W - w - 14;
  const y = 12;
  panel(ctx, x - 4, y - 4, w + 8, h + 8);
  const sx = w / WORLD_W;
  const sy = h / WORLD_H;
  // Two-tile blocks: a chunkier map that reads faster at a glance.
  for (let ty = 0; ty < WORLD_H; ty += 2) {
    for (let tx = 0; tx < WORLD_W; tx += 2) {
      const t = world.terrain[ty * WORLD_W + tx];
      ctx.fillStyle = t === TERRAIN.WATER ? '#38689c' : t === TERRAIN.SAND ? '#d8bf88' : t === TERRAIN.MEADOW ? '#7cab57' : '#5c8a49';
      ctx.fillRect(x + tx * sx, y + ty * sy, sx * 2 + 0.6, sy * 2 + 0.6);
    }
  }
  for (const b of world.builds) {
    if (b.kind !== 'campfire') continue;
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.arc(x + (b.tx + 0.5) * sx, y + (b.ty + 0.5) * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const c of creatures) {
    if (c.hp <= 0) continue;
    ctx.fillStyle = c.kind === 'wolf' ? '#ff5040' : '#e8dcc0';
    ctx.beginPath();
    ctx.arc(x + (c.x / 32) * sx, y + (c.y / 32) * sy, c.kind === 'wolf' ? 3 : 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#2e7d74';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x + (player.x / 32) * sx, y + (player.y / 32) * sy, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawDangerArrows(ctx, creatures, camera) {
  for (const c of creatures) {
    if (c.kind !== 'wolf' || c.hp <= 0) continue;
    const sx = c.x - camera.x;
    const sy = c.y - camera.y;
    if (sx >= 0 && sx <= VIEW_W && sy >= 0 && sy <= VIEW_H) continue;
    const ex = Math.max(26, Math.min(VIEW_W - 26, sx));
    const ey = Math.max(96, Math.min(VIEW_H - 26, sy));
    const angle = Math.atan2(sy - ey, sx - ex);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(217,60,50,0.92)';
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-7, -8);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawHotbar(ctx, player) {
  const slot = 54;
  const gap = 6;
  const totalW = HOTBAR_ITEMS.length * slot + (HOTBAR_ITEMS.length - 1) * gap;
  const x0 = VIEW_W / 2 - totalW / 2;
  const y0 = VIEW_H - slot - 14;
  panel(ctx, x0 - 8, y0 - 8, totalW + 16, slot + 16);
  HOTBAR_ITEMS.forEach((item, i) => {
    const x = x0 + i * (slot + gap);
    ctx.fillStyle = 'rgba(243,229,195,0.10)';
    ctx.beginPath();
    ctx.roundRect(x, y0, slot, slot, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(138,106,66,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawItemIcon(ctx, item.id, x + slot / 2, y0 + 21, 13);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = PARCHMENT;
    ctx.fillText(String(player.inventory[item.id] || 0), x + slot - 5, y0 + slot - 6);
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.fillText(String(i + 1), x + 5, y0 + 13);
    ctx.font = '9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.label, x + slot / 2, y0 + slot - 19);
  });
}

function drawToolBadges(ctx, player) {
  const slot = 54;
  const totalW = HOTBAR_ITEMS.length * slot + (HOTBAR_ITEMS.length - 1) * 6;
  const x = VIEW_W / 2 + totalW / 2 + 22;
  const y = VIEW_H - slot - 14;
  const badges = [
    { id: 'axe', owned: player.inventory.axe, label: 'Axe' },
    { id: 'torch', owned: player.inventory.torch, label: player.inventory.torchLit ? 'Lit' : 'Torch' },
  ];
  badges.forEach((badge, i) => {
    const bx = x + i * (slot + 6);
    panel(ctx, bx, y, slot, slot);
    ctx.save();
    if (!badge.owned) ctx.globalAlpha = 0.3;
    drawItemIcon(ctx, badge.id, bx + slot / 2, y + 22, 13);
    ctx.restore();
    ctx.font = '9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#c9b184';
    ctx.fillText(badge.label, bx + slot / 2, y + slot - 8);
  });
}

export function craftToggleRect() {
  return { x: VIEW_W - 156, y: VIEW_H - 68, w: 142, h: 40 };
}

function drawCraftToggle(ctx, craftOpen) {
  const r = craftToggleRect();
  panel(ctx, r.x, r.y, r.w, r.h);
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText(craftOpen ? 'Close craft (C)' : 'Craft (C)', r.x + r.w / 2, r.y + 26);
}

export function craftButtons(view) {
  const buttons = [];
  const panelW = 316;
  const x = VIEW_W - panelW - 14;
  let y = 142;
  for (const recipe of RECIPES) {
    const blocker = craftBlocker(view.world, view.player, recipe);
    buttons.push({
      recipe,
      x: x + panelW - 96,
      y: y + 8,
      w: 84,
      h: 30,
      enabled: !blocker,
      blocker,
    });
    y += 62;
  }
  return buttons;
}

function drawCraftPanel(ctx, view) {
  const panelW = 316;
  const panelH = RECIPES.length * 62 + 52;
  const x = VIEW_W - panelW - 14;
  const y = 118;
  panel(ctx, x, y, panelW, panelH);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText('Crafting', x + 14, y + 26);
  ctx.font = '11px system-ui, sans-serif';
  ctx.fillStyle = '#c9b184';
  ctx.fillText('Gather by day — build before dark.', x + 110, y + 26);

  const buttons = craftButtons(view);
  RECIPES.forEach((recipe, i) => {
    const rowY = 142 + i * 62;
    const btn = buttons[i];
    drawItemIcon(ctx, recipe.id === 'campfire' ? 'torch' : recipe.id, x + 24, rowY + 22, 12);
    if (recipe.id === 'campfire') {
      // a tiny fire, not a torch, for the campfire row
      ctx.fillStyle = '#f7a83c';
      ctx.beginPath();
      ctx.arc(x + 24, rowY + 26, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = PARCHMENT;
    ctx.fillText(recipe.name, x + 46, rowY + 16);
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = '#e8a04c';
    ctx.fillText(costText(recipe), x + 46, rowY + 31);
    ctx.fillStyle = '#c9b184';
    ctx.fillText(recipe.blurb, x + 46, rowY + 45);
    ctx.fillStyle = btn.enabled ? '#3f7a3c' : 'rgba(120,110,95,0.5)';
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 6);
    ctx.fill();
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(recipe.kind === 'place' ? 'Place' : 'Craft', btn.x + btn.w / 2, btn.y + 19);
    if (btn.blocker) {
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillStyle = '#ffb0a0';
      ctx.fillText(btn.blocker, btn.x + btn.w / 2, btn.y + btn.h + 12);
    }
  });
}

function drawPlacementHint(ctx, placement) {
  const text = 'Placing ' + placement.recipe.name + ' — click a tile to build, right-click to stop';
  ctx.font = 'bold 14px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 28;
  panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 118, w, 34);
  ctx.textAlign = 'center';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText(text, VIEW_W / 2, VIEW_H - 96);
}

function drawToast(ctx, text) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 30;
  panel(ctx, VIEW_W / 2 - w / 2, VIEW_H - 160, w, 36);
  ctx.textAlign = 'center';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText(text, VIEW_W / 2, VIEW_H - 137);
}

function drawControlsHint(ctx) {
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(243,229,195,0.75)';
  ctx.fillText('WASD move · Mouse aim · Click swing/gather · Shift sprint', 16, VIEW_H - 44);
  ctx.fillText('Q eat · B bandage · T torch · C craft · M mute · Esc pause', 16, VIEW_H - 26);
}

// ---------- screens ----------

export function playButtonRect() {
  return { x: VIEW_W / 2 - 110, y: 452, w: 220, h: 54 };
}

export function restartButtonRect() {
  return { x: VIEW_W / 2 - 110, y: 440, w: 220, h: 54 };
}

function bigButton(ctx, rect, label) {
  ctx.fillStyle = '#3f7a3c';
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 12);
  ctx.fill();
  ctx.strokeStyle = '#a8d88a';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, rect.x + rect.w / 2, rect.y + 35);
}

export function drawTitleScreen(ctx, view) {
  ctx.fillStyle = 'rgba(16,20,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillStyle = '#f7c948';
  ctx.fillText('EMBERFALL HOLLOW', VIEW_W / 2, 150);
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText('Gather by day. Build before dark. Feed the fire — or feed the duskfangs.', VIEW_W / 2, 188);

  panel(ctx, VIEW_W / 2 - 320, 222, 640, 200);
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillStyle = PARCHMENT;
  const lines = [
    'You are a lone wanderer in a pine hollow that turns hungry at night.',
    'Chop pines, crack rocks, pick berries, hunt moss hares.',
    'Craft a stone axe, raise a campfire, fence your camp, cook real meals.',
    'When the duskfangs come, firelight and fences are your only friends.',
    '',
    'WASD move · Mouse aim · Click swing & gather · Shift sprint',
    'Q eat · B bandage · T torch · C crafting · Esc pause',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, VIEW_W / 2, 256 + i * 24);
  });

  bigButton(ctx, playButtonRect(), 'Begin Day 1');
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#c9b184';
  ctx.fillText('World seed ' + view.seed + ' · An original survival game · Sound on first click (M mutes)', VIEW_W / 2, 545);
}

export function drawGameOverScreen(ctx, view) {
  ctx.fillStyle = 'rgba(24,10,10,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillStyle = '#e05252';
  ctx.fillText('THE HOLLOW KEEPS YOU', VIEW_W / 2, 220);
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillStyle = PARCHMENT;
  const s = view.stats;
  ctx.fillText('You survived ' + view.clock.day + (view.clock.day === 1 ? ' day' : ' days') + ' in Emberfall Hollow.', VIEW_W / 2, 268);
  ctx.fillText('Gathered ' + s.harvested + ' · Duskfangs felled ' + s.wolvesDown + ' · Meals eaten ' + s.meals + ' · Builds raised ' + s.builds, VIEW_W / 2, 300);
  ctx.font = 'italic 15px Georgia, serif';
  ctx.fillStyle = '#c9b184';
  ctx.fillText(view.deathCause || 'The dark was patient.', VIEW_W / 2, 336);
  bigButton(ctx, restartButtonRect(), 'Try Again (R)');
}

export function drawPauseScreen(ctx) {
  ctx.fillStyle = 'rgba(16,20,14,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillStyle = PARCHMENT;
  ctx.fillText('Paused', VIEW_W / 2, VIEW_H / 2 - 10);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('Esc to return to the hollow', VIEW_W / 2, VIEW_H / 2 + 26);
}

export function pointInRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}
