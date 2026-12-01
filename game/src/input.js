// Emberfall Hollow — keyboard and mouse input.
//
// Movement is WASD or arrows; the mouse aims the wanderer's tool and
// clicks to swing, gather, place builds, and press HUD buttons. Shift
// sprints, Q eats, B bandages, T toggles the torch, C opens crafting,
// Esc pauses or backs out of placement. This module only reports what
// the hands are doing — main.js decides what it means.

export function makeInput(canvas) {
  const keys = new Set();
  const input = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    aimAngle: null,
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    clicked: false, // consumed each tick by main
    rightClicked: false,
    pressed: new Set(), // one-tick key presses, consumed by main
  };

  function refreshMove() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (keys.has('w') || keys.has('arrowup')) y -= 1;
    if (keys.has('s') || keys.has('arrowdown')) y += 1;
    input.moveX = x;
    input.moveY = y;
    input.sprint = keys.has('shift');
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    const k = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
    if (!event.repeat) input.pressed.add(k);
    keys.add(k);
    refreshMove();
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
    refreshMove();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    input.mouseDown = false;
    refreshMove();
  });

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPoint(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = canvasPoint(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
    if (event.button === 2) input.rightClicked = true;
    else {
      input.mouseDown = true;
      input.clicked = true;
    }
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return input;
}

/** Aim from the player (screen centre) toward the mouse, in radians. */
export function updateAim(input, viewW, viewH) {
  const dx = input.mouseX - viewW / 2;
  const dy = input.mouseY - viewH / 2;
  if (Math.hypot(dx, dy) > 6) input.aimAngle = Math.atan2(dy, dx);
}

/** Clear one-tick signals after main has read them. */
export function consumeInput(input) {
  input.clicked = false;
  input.rightClicked = false;
  input.pressed.clear();
}
