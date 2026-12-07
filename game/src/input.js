// Dawn Strikers — keyboard and mouse, turned into one input object per
// frame. Edges (pass, shoot, switch, pause) fire once per press; the
// world consumes them in step().

export function createInput(canvas, toWorld) {
  const keys = new Set();
  const input = {
    dx: 0,
    dy: 0,
    sprint: false,
    action: false, // Space: pass with the ball, tackle lunge without it
    shoot: false, // X key, or a mouse click (aimed at the click point)
    shootX: undefined,
    shootY: undefined,
    switch: false, // Q: cycle the player you drive
    pause: false, // Esc / P
    restart: false, // R
    mute: false, // M
    confirm: false, // Enter / click: start from the title screen
  };

  function recompute() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    const mag = Math.hypot(x, y);
    input.dx = mag > 0 ? x / mag : 0;
    input.dy = mag > 0 ? y / mag : 0;
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  function onKeyDown(event) {
    if (event.repeat) return;
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      event.preventDefault();
    }
    keys.add(code);
    recompute();
    if (code === 'Space') input.action = true;
    if (code === 'KeyX') input.shoot = true;
    if (code === 'KeyQ') input.switch = true;
    if (code === 'Escape' || code === 'KeyP') input.pause = true;
    if (code === 'KeyR') input.restart = true;
    if (code === 'KeyM') input.mute = true;
    if (code === 'Enter') input.confirm = true;
  }

  function onKeyUp(event) {
    keys.delete(event.code);
    recompute();
  }

  function onMouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    const worldPoint = toWorld ? toWorld(px, py) : { x: px, y: py };
    input.shoot = true;
    input.shootX = worldPoint.x;
    input.shootY = worldPoint.y;
    input.confirm = true;
  }

  function onBlur() {
    keys.clear();
    recompute();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouseDown);

  // The world eats each edge once per frame; call this after every step.
  input.consumeEdges = function consumeEdges() {
    input.action = false;
    input.shoot = false;
    input.shootX = undefined;
    input.shootY = undefined;
    input.switch = false;
    input.pause = false;
    input.restart = false;
    input.mute = false;
    input.confirm = false;
  };

  return input;
}
