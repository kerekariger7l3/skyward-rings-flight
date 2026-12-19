// Keyboard + mouse input. Keys are tracked in a set; one-shot actions are
// queued for the main loop. Mouse steering is toggled with the mouse button
// or T: pointer offset from centre commands pitch/roll.
SR.input = (function () {
  const keys = new Set();
  const queue = [];
  let mouseX = 0, mouseY = 0, mouseSteer = false, anyGesture = null;

  function init(onGesture) {
    anyGesture = onGesture;
    window.addEventListener('keydown', e => {
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code))
        e.preventDefault();
      if (!e.repeat) queue.push(e.code);
      keys.add(e.code);
      if (anyGesture) anyGesture();
    });
    window.addEventListener('keyup', e => keys.delete(e.code));
    window.addEventListener('mousemove', e => {
      mouseX = (e.clientX / window.innerWidth) * 2 - 1;
      mouseY = (e.clientY / window.innerHeight) * 2 - 1;
    });
    window.addEventListener('mousedown', () => { if (anyGesture) anyGesture(); });
    window.addEventListener('blur', () => keys.clear());
  }
  const down = (...codes) => codes.some(c => keys.has(c));
  function poll() {
    let pitch = (down('ArrowDown') ? 1 : 0) - (down('ArrowUp') ? 1 : 0); // pull = climb
    let roll = (down('ArrowRight') ? 1 : 0) - (down('ArrowLeft') ? 1 : 0);
    if (mouseSteer) {
      if (Math.abs(mouseX) > 0.06) roll = SR.clamp(mouseX * 1.4, -1, 1);
      if (Math.abs(mouseY) > 0.06) pitch = SR.clamp(mouseY * 1.3, -1, 1);
    }
    return {
      pitch, roll,
      rudder: (down('KeyD', 'KeyE') ? 1 : 0) - (down('KeyA', 'KeyQ') ? 1 : 0),
      throttleDelta: (down('ShiftLeft', 'ShiftRight', 'KeyW') ? 0.55 : 0) -
                     (down('ControlLeft', 'ControlRight', 'KeyS') ? 0.55 : 0),
      brake: down('KeyB', 'Space')
    };
  }
  function takeActions() { const a = queue.slice(); queue.length = 0; return a; }
  return { init, poll, takeActions,
           toggleMouseSteer() { mouseSteer = !mouseSteer; return mouseSteer; },
           get mouseSteer() { return mouseSteer; } };
})();
