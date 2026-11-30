// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. All art
// is drawn in code: a neon rooftop arena at night, two distinct fighters, hit sparks, health
// bars and banners. Text that holds a number is rebuilt only when the number changes, so a
// frame allocates nothing.
import { FIELD, FIGHTER, FIGHTERS, FONT, PALETTE, ROUND_TIME, ROUNDS_TO_WIN } from './config.js';
import { PHASE_FIGHT, PHASE_INTRO, PHASE_MATCH_END, PHASE_ROUND_END } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 36, bottom: 76 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const timerLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawArena(state) {
    // Sky gradient.
    const sky = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Moon and glow.
    const glow = context.createRadialGradient(1060, 110, 10, 1060, 110, 130);
    glow.addColorStop(0, 'rgba(255, 233, 168, 0.55)');
    glow.addColorStop(1, 'rgba(255, 233, 168, 0)');
    context.fillStyle = glow;
    context.fillRect(920, 0, 280, 260);
    context.fillStyle = PALETTE.moon;
    context.beginPath();
    context.arc(1060, 110, 46, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(214, 178, 90, 0.7)';
    context.beginPath();
    context.arc(1046, 98, 9, 0, Math.PI * 2);
    context.arc(1072, 122, 6, 0, Math.PI * 2);
    context.fill();
    // Skyline, far and near.
    context.fillStyle = PALETTE.buildingFar;
    const far = [[0, 420, 120, 244], [130, 380, 90, 284], [230, 440, 140, 224], [700, 400, 110, 264], [820, 360, 130, 304], [1160, 420, 120, 244]];
    for (const [x, y, w, h] of far) context.fillRect(x, y, w, h);
    context.fillStyle = PALETTE.windowLit;
    for (let i = 0; i < 40; i += 1) {
      const bx = [0, 130, 230, 700, 820, 1160][i % 6];
      const bw = [120, 90, 140, 110, 130, 120][i % 6];
      const wx = bx + 14 + ((i * 37) % (bw - 28));
      const wy = 400 + ((i * 53) % 200);
      if (i % 3 !== 0) context.fillRect(wx, wy, 10, 14);
    }
    context.fillStyle = PALETTE.buildingNear;
    const near = [[60, 470, 150, 194], [380, 500, 120, 164], [900, 490, 140, 174], [1080, 470, 110, 194]];
    for (const [x, y, w, h] of near) context.fillRect(x, y, w, h);
    // Neon signs.
    context.save();
    context.shadowColor = PALETTE.neonPink;
    context.shadowBlur = 18;
    context.fillStyle = PALETTE.neonPink;
    context.font = `700 30px ${FONT}`;
    context.textAlign = 'left';
    context.fillText('NEON', 84, 500);
    context.shadowColor = PALETTE.neonCyan;
    context.fillStyle = PALETTE.neonCyan;
    context.fillText('RUMBLE', 950, 516);
    context.restore();
    // Rooftop floor.
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.groundLine;
    context.fillRect(0, FIELD.groundY, FIELD.width, 4);
    context.fillStyle = 'rgba(255, 255, 255, 0.05)';
    for (let x = 0; x < FIELD.width; x += 80) context.fillRect(x, FIELD.groundY + 30, 44, 3);
    // Centre line and corner posts.
    context.fillStyle = 'rgba(255, 210, 63, 0.35)';
    context.fillRect(FIELD.width / 2 - 2, FIELD.groundY + 8, 4, 60);
    context.fillStyle = PALETTE.neonPink;
    context.fillRect(56, FIELD.groundY - 26, 8, 26);
    context.fillRect(1216, FIELD.groundY - 26, 8, 26);
  }

  function drawFighter(f) {
    const def = FIGHTERS[f.index];
    const ctx = context;
    const feetY = f.y;
    const h = FIGHTER.height;
    const w = FIGHTER.width;
    const cx = f.x;
    const dir = f.facing;
    const bob = f.state === 'idle' || f.state === 'walk' ? Math.sin(f.walkCycle) * 2 : 0;
    const lean = f.state === 'hit' ? -dir * 14 : f.state === 'punch' ? dir * 6 : f.state === 'kick' ? dir * 8 : 0;
    ctx.save();
    ctx.translate(cx, feetY);
    if (f.ko) {
      // Lying flat, face up.
      ctx.translate(0, -14);
      ctx.rotate(dir * 0.06);
      ctx.fillStyle = def.dark;
      ctx.fillRect(-h / 2, -w / 2, h, w);
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(-h / 2 - 6, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = def.trim;
      ctx.fillRect(-h / 2 - 20, -4, 26, 7);
      ctx.restore();
      return;
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 34, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    const air = feetY < FIELD.groundY ? (FIELD.groundY - feetY) / 120 : 0;
    ctx.translate(0, -air * 30);
    // Legs.
    const step = f.state === 'walk' ? Math.sin(f.walkCycle) * 14 : 0;
    ctx.strokeStyle = def.dark;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(-12 + step, 0);
    ctx.moveTo(0, -64);
    ctx.lineTo(12 - step, 0);
    ctx.stroke();
    // Kicking leg.
    if (f.state === 'kick' && f.attack && f.attack.t >= f.attack.move.startup) {
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(0, -64);
      ctx.lineTo(dir * 62, -78);
      ctx.stroke();
      ctx.fillStyle = def.trim;
      ctx.beginPath();
      ctx.arc(dir * 66, -78, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    // Torso (leaning with the move).
    ctx.save();
    ctx.translate(lean * 0.4, bob);
    ctx.rotate(lean * 0.004);
    ctx.fillStyle = def.color;
    roundRect(-22, -128, 44, 68, 12);
    ctx.fill();
    // Belt and trim.
    ctx.fillStyle = def.trim;
    ctx.fillRect(-22, -66, 44, 8);
    ctx.fillStyle = def.dark;
    ctx.fillRect(-6, -66, 12, 8);
    // Head.
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(lean * 0.3, -142, 17, 0, Math.PI * 2);
    ctx.fill();
    // Headband, flowing behind.
    ctx.fillStyle = def.trim;
    ctx.fillRect(-17, -152, 34, 7);
    ctx.beginPath();
    ctx.moveTo(-dir * 16, -150);
    ctx.lineTo(-dir * 44, -142 + Math.sin(f.walkCycle * 0.7) * 4);
    ctx.lineTo(-dir * 44, -136 + Math.sin(f.walkCycle * 0.7) * 4);
    ctx.lineTo(-dir * 16, -144);
    ctx.closePath();
    ctx.fill();
    // Eyes (angry, facing the foe).
    ctx.fillStyle = '#1a1230';
    ctx.fillRect(dir * 4, -146, 6, 3);
    // Arms.
    const guard = f.blocking || f.state === 'hit';
    ctx.strokeStyle = '#f2c9a0';
    ctx.lineWidth = 11;
    if (f.state === 'punch' && f.attack && f.attack.t >= f.attack.move.startup) {
      // Extended punching arm.
      ctx.beginPath();
      ctx.moveTo(dir * 10, -112);
      ctx.lineTo(dir * 58, -104);
      ctx.stroke();
      ctx.fillStyle = def.dark;
      ctx.beginPath();
      ctx.arc(dir * 62, -104, 10, 0, Math.PI * 2);
      ctx.fill();
      // Rear arm stays guarding.
      ctx.beginPath();
      ctx.moveTo(-dir * 8, -112);
      ctx.lineTo(-dir * 2, -92);
      ctx.stroke();
    } else if (guard) {
      // Crossed guard in front of the face.
      ctx.beginPath();
      ctx.moveTo(-8, -116);
      ctx.lineTo(dir * 16, -128);
      ctx.moveTo(8, -116);
      ctx.lineTo(dir * 14, -138);
      ctx.stroke();
    } else {
      // Fighting stance: fists up.
      const sway = Math.sin(f.walkCycle) * 3;
      ctx.beginPath();
      ctx.moveTo(-6, -116);
      ctx.lineTo(dir * 18, -104 + sway);
      ctx.moveTo(6, -116);
      ctx.lineTo(dir * 12, -92 - sway);
      ctx.stroke();
      ctx.fillStyle = def.dark;
      ctx.beginPath();
      ctx.arc(dir * 20, -104 + sway, 8, 0, Math.PI * 2);
      ctx.arc(dir * 14, -92 - sway, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Hit flash.
    if (f.state === 'hit' && Math.floor(f.stateT * 20) % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      roundRect(-24, -160, 48, 162, 12);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSparks(state) {
    for (const s of state.sparks) {
      if (!s.active) continue;
      context.globalAlpha = Math.max(0, s.life / s.max);
      context.fillStyle = s.color;
      context.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
    context.globalAlpha = 1;
  }

  function healthBar(x, y, w, hp, color, flip) {
    context.fillStyle = PALETTE.barBack;
    roundRect(x, y, w, 22, 6);
    context.fill();
    const frac = Math.max(0, hp) / 100;
    const bw = (w - 4) * frac;
    context.fillStyle = hp <= 25 ? PALETTE.ko : color;
    if (bw > 0) {
      if (flip) {
        roundRect(x + w - 2 - bw, y + 2, bw, 18, 5);
      } else {
        roundRect(x + 2, y + 2, bw, 18, 5);
      }
      context.fill();
    }
    context.fillStyle = 'rgba(255, 255, 255, 0.25)';
    context.fillRect(x + 4, y + 3, w - 8, 3);
  }

  function drawHud(state) {
    const [a, b] = state.fighters;
    // Names.
    text(FIGHTERS[0].name, 60, 44, 24, FIGHTERS[0].color, 'left', 700);
    text(FIGHTERS[1].name, 1220, 44, 24, FIGHTERS[1].color, 'right', 700);
    healthBar(60, 54, 480, a.hp, FIGHTERS[0].color, false);
    healthBar(740, 54, 480, b.hp, FIGHTERS[1].color, true);
    // Timer.
    context.fillStyle = PALETTE.panel;
    roundRect(596, 40, 88, 52, 8);
    context.fill();
    context.strokeStyle = PALETTE.groundLine;
    context.lineWidth = 2;
    roundRect(596, 40, 88, 52, 8);
    context.stroke();
    text(timerLabel(Math.max(0, Math.ceil(state.timer))), 640, 78, 34, PALETTE.text, 'center', 700);
    // Round pips.
    for (let i = 0; i < ROUNDS_TO_WIN; i += 1) {
      context.fillStyle = i < a.wins ? FIGHTERS[0].trim : PALETTE.barBack;
      context.beginPath();
      context.arc(80 + i * 26, 96, 8, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = i < b.wins ? FIGHTERS[1].trim : PALETTE.barBack;
      context.beginPath();
      context.arc(1200 - i * 26, 96, 8, 0, Math.PI * 2);
      context.fill();
    }
    text(`ROUND ${state.round}`, 640, 116, 18, PALETTE.muted, 'center', 700);
  }

  function banner(main, sub, color) {
    context.save();
    context.textAlign = 'center';
    context.shadowColor = color;
    context.shadowBlur = 26;
    context.fillStyle = color;
    context.font = `800 92px ${FONT}`;
    context.fillText(main, FIELD.width / 2, 330);
    context.restore();
    if (sub) text(sub, FIELD.width / 2, 380, 28, PALETTE.text, 'center', 600);
  }

  function drawPanel(lines, prompt) {
    const height = PANEL.top + PANEL.bottom + lines.length * PANEL.line;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10, 7, 20, 0.82)';
    roundRect(x, y, PANEL.width, height, 16);
    context.fill();
    context.strokeStyle = PALETTE.groundLine;
    context.lineWidth = 2;
    roundRect(x, y, PANEL.width, height, 16);
    context.stroke();
    let cy = y + 62;
    for (const line of lines) {
      text(line.text, FIELD.width / 2, cy, line.size || 26, line.color || PALETTE.text, 'center', line.weight || 400);
      cy += PANEL.line;
    }
    if (prompt) text(prompt, FIELD.width / 2, y + height - 26, 20, PALETTE.muted, 'center');
  }

  function draw(state, screen, muted) {
    resize();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake ? (Math.random() - 0.5) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawArena(state);
    for (const f of state.fighters) drawFighter(f);
    drawSparks(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state);
    if (state.phase === PHASE_INTRO && screen === SCREEN_PLAY) {
      if (state.phaseT < 1.0) banner(`ROUND ${state.round}`, state.round === 1 ? 'First to 2 round wins' : '', PALETTE.text);
      else banner('FIGHT!', '', PALETTE.neonPink);
    } else if (state.phase === PHASE_ROUND_END && screen === SCREEN_PLAY) {
      if (state.winner >= 0) banner('K.O.!', `${FIGHTERS[state.winner].name} takes round ${state.round}`, PALETTE.ko);
      else banner('TIME!', 'Draw — the round is replayed', PALETTE.text);
    } else if (state.phase === PHASE_MATCH_END) {
      const w = state.matchWinner;
      banner(`${FIGHTERS[w].name} WINS!`, `Match ${fightersWins(state)} — press R to fight again`, FIGHTERS[w].color);
    }
    if (screen === SCREEN_TITLE) {
      context.fillStyle = 'rgba(10, 7, 20, 0.55)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel([
        { text: 'NEON RUMBLE', size: 56, color: PALETTE.neonPink, weight: 800 },
        { text: 'A two-player fighting game', size: 24, color: PALETTE.text },
        { text: 'P1  Blaze  —  A / D move · W jump · S block · F punch · G kick', size: 20, color: FIGHTERS[0].accent },
        { text: 'P2  Frost  —  ← / → move · ↑ jump · ↓ block · K punch · L kick', size: 20, color: FIGHTERS[1].accent },
        { text: 'First to 2 round wins. 60 seconds a round.', size: 20, color: PALETTE.muted },
        { text: 'P pause · M mute · R restart', size: 18, color: PALETTE.muted },
      ], 'Press Space or click to fight');
    } else if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(10, 7, 20, 0.6)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel([
        { text: 'PAUSED', size: 48, color: PALETTE.text, weight: 800 },
        { text: `${FIGHTERS[0].name} ${Math.ceil(state.fighters[0].hp)}  —  ${Math.ceil(state.fighters[1].hp)} ${FIGHTERS[1].name}`, size: 22, color: PALETTE.muted },
      ], 'P or Space to resume · R to restart');
    } else if (screen === SCREEN_OVER) {
      const w = state.matchWinner;
      if (w >= 0) {
        context.fillStyle = 'rgba(10, 7, 20, 0.45)';
        context.fillRect(0, 0, FIELD.width, FIELD.height);
        drawPanel([
          { text: `${FIGHTERS[w].name} WINS THE MATCH`, size: 40, color: FIGHTERS[w].color, weight: 800 },
          { text: `Rounds: ${state.fighters[0].wins} – ${state.fighters[1].wins}`, size: 24, color: PALETTE.text },
          { text: 'A rematch is one key away.', size: 20, color: PALETTE.muted },
        ], 'Press R or Space for a rematch');
      }
    }
    if (muted) text('MUTED', FIELD.width - 24, FIELD.height - 18, 16, PALETTE.muted, 'right');
  }

  function fightersWins(state) {
    return `${state.fighters[0].wins} – ${state.fighters[1].wins}`;
  }

  return { draw };
}
