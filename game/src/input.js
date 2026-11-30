// Keyboard input for two players on one keyboard. Held keys give a steering direction and
// block; one-shot presses (jump, punch, kick, start, pause, restart, mute) are queued and
// taken once by the loop, so a press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;

const P1 = {
  left: new Set(['KeyA']),
  right: new Set(['KeyD']),
  jump: new Set(['KeyW']),
  block: new Set(['KeyS']),
  punch: new Set(['KeyF']),
  kick: new Set(['KeyG']),
};
const P2 = {
  left: new Set(['ArrowLeft']),
  right: new Set(['ArrowRight']),
  jump: new Set(['ArrowUp']),
  block: new Set(['ArrowDown']),
  punch: new Set(['KeyK']),
  kick: new Set(['KeyL']),
};
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

function emptyPad() {
  return { move: 0, block: false, jump: false, punch: false, kick: false };
}

export function createInput(target) {
  const pads = [ { held: new Set(), pressed: emptyPad() }, { held: new Set(), pressed: emptyPad() } ];
  let actions = 0;

  function padFor(code) {
    if (P1.left.has(code) || P1.right.has(code) || P1.jump.has(code) || P1.block.has(code) || P1.punch.has(code) || P1.kick.has(code)) return 0;
    if (P2.left.has(code) || P2.right.has(code) || P2.jump.has(code) || P2.block.has(code) || P2.punch.has(code) || P2.kick.has(code)) return 1;
    return -1;
  }

  window.addEventListener('keydown', (event) => {
    const code = event.code;
    const padIndex = padFor(code);
    if (padIndex >= 0) {
      const pad = pads[padIndex];
      const keys = padIndex === 0 ? P1 : P2;
      pad.held.add(code);
      if (!event.repeat) {
        if (keys.jump.has(code)) pad.pressed.jump = true;
        else if (keys.punch.has(code)) pad.pressed.punch = true;
        else if (keys.kick.has(code)) pad.pressed.kick = true;
      }
      event.preventDefault();
      return;
    }
    if (CONFIRM.has(code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (RESTART.has(code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (MUTE.has(code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const padIndex = padFor(event.code);
    if (padIndex >= 0) pads[padIndex].held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    pads[0].held.clear();
    pads[1].held.clear();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  function readPad(index) {
    const pad = pads[index];
    const keys = index === 0 ? P1 : P2;
    let move = 0;
    for (const code of pad.held) {
      if (keys.left.has(code)) move -= 1;
      else if (keys.right.has(code)) move += 1;
    }
    let block = false;
    for (const code of pad.held) if (keys.block.has(code)) block = true;
    const out = { move, block, jump: pad.pressed.jump, punch: pad.pressed.punch, kick: pad.pressed.kick };
    pad.pressed = emptyPad();
    return out;
  }

  return {
    /** The two pads' inputs for the next fixed step; one-shot presses are consumed. */
    readPads() {
      return [readPad(0), readPad(1)];
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
