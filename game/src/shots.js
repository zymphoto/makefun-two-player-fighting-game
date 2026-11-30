// The screenshot scenes behind ?shot=start|play|clash|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (walk
// toward the foe, attack when in range, sometimes block), so the frame is what a short real
// game looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { PHASE_FIGHT, PHASE_MATCH_END, PHASE_ROUND_END } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** A pad-shaped input object, as main.js reads it. */
function pad(move, block, jump, punch, kick) {
  return { move, block, jump, punch, kick };
}
const IDLE = () => pad(0, false, false, false, false);

/**
 * A simple fighting autopilot: close the distance, punch in range, kick sometimes, block
 * when the foe is attacking. `seed` varies the aggression so scenes differ.
 */
function autopilot(state, index, random) {
  const me = state.fighters[index];
  const foe = state.fighters[1 - index];
  if (me.ko || state.phase !== PHASE_FIGHT) return IDLE();
  const gap = foe.x - me.x;
  const dist = Math.abs(gap);
  const dir = gap > 0 ? 1 : -1;
  if (foe.attack && dist < 140 && random() < 0.35) return pad(0, true, false, false, false);
  if (dist > 95) return pad(dir, false, random() < 0.01, false, false);
  if (foe.state === 'hit' && dist < 110) return pad(0, false, false, random() < 0.5, random() < 0.3);
  const r = random();
  if (r < 0.22) return pad(0, false, false, true, false);
  if (r < 0.3) return pad(0, false, false, false, true);
  if (r < 0.36) return pad(-dir, false, false, false, false);
  return pad(0, false, false, false, false);
}

function runSteps(world, seconds, pilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const [p1, p2] = pilot(world.state);
    world.step(STEP, p1, p2);
    if (world.state.phase === PHASE_ROUND_END || world.state.phase === PHASE_MATCH_END) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title over two idle fighters. play: mid-fight, both hurt. clash: both attacking at
 * once, sparks flying. end: a knockout with the winner standing.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'clash' && name !== 'end') {
    return { screen: SCREEN_TITLE };
  }
  // Skip the intro banner so the fight is underway.
  world.state.phase = PHASE_FIGHT;
  world.state.phaseT = 0;
  if (name === 'play') {
    runSteps(world, 6, (state) => [
      autopilot(state, 0, world.rng),
      autopilot(state, 1, world.rng),
    ]);
    // Guarantee visible damage for the screenshot.
    world.state.fighters[0].hp = Math.min(world.state.fighters[0].hp, 62);
    world.state.fighters[1].hp = Math.min(world.state.fighters[1].hp, 48);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'clash') {
    runSteps(world, 3, (state) => [
      autopilot(state, 0, world.rng),
      autopilot(state, 1, world.rng),
    ]);
    // Force both into a punch at close range for the clash frame.
    const [a, b] = world.state.fighters;
    a.x = 600;
    b.x = 680;
    a.y = 620;
    b.y = 620;
    a.facing = 1;
    b.facing = -1;
    a.state = 'punch';
    a.stateT = 0;
    a.attack = { kind: 'punch', move: { startup: 0.06, active: 0.08, recover: 0.16, range: 82, damage: 6, knockback: 260, hitstun: 0.28 }, t: 0.07, hasHit: true };
    b.state = 'punch';
    b.stateT = 0;
    b.attack = { kind: 'punch', move: { startup: 0.06, active: 0.08, recover: 0.16, range: 82, damage: 6, knockback: 260, hitstun: 0.28 }, t: 0.07, hasHit: true };
    a.hp = 71;
    b.hp = 58;
    world.state.sparks[0] = { active: true, x: 640, y: 520, vx: 120, vy: -80, life: 0.2, max: 0.4, size: 5, color: '#ffd23f' };
    world.state.sparks[1] = { active: true, x: 630, y: 530, vx: -140, vy: -60, life: 0.25, max: 0.4, size: 4, color: '#ff6b35' };
    world.state.sparks[2] = { active: true, x: 650, y: 515, vx: 60, vy: -150, life: 0.18, max: 0.4, size: 4, color: '#ffffff' };
    return { screen: SCREEN_PLAY };
  }
  // end: run a real fight until someone is knocked out (aggressive pilots), then hold the KO.
  let guard = 0;
  while (world.state.phase !== PHASE_ROUND_END && guard < 3600) {
    const [p1, p2] = [autopilot(world.state, 0, world.rng), autopilot(world.state, 1, world.rng)];
    world.step(STEP, p1, p2);
    guard += 1;
  }
  if (world.state.phase !== PHASE_ROUND_END) {
    // Nobody fell in time: force the finish for the screenshot.
    world.state.fighters[1].hp = 0;
    world.state.fighters[1].ko = true;
    world.state.fighters[1].state = 'ko';
    world.state.phase = PHASE_ROUND_END;
    world.state.phaseT = 0;
    world.state.winner = 0;
    world.state.fighters[0].wins = 1;
  }
  return { screen: SCREEN_PLAY };
}
