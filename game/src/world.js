// The game's rules and state, with no drawing and no browser in it: two fighters on one
// screen, health, moves with ranges, blocking, rounds and a winner. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react (sounds, announcements)
// without the world knowing about screens or sound. Nothing here allocates after createWorld
// returns, apart from the small fixed spark pool.
import { ARENA_MAX_X, ARENA_MIN_X, BLOCK_CHIP, FIELD, FIGHTER, FIGHTERS, KICK, PUNCH, ROUND_TIME, ROUNDS_TO_WIN, STEP } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND = 8;
export const EVENT_BELL = 16;
export const EVENT_JUMP = 32;

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_ROUND_END = 'roundEnd';
export const PHASE_MATCH_END = 'matchEnd';

const SPARK_POOL = 48;

function makeFighter(index) {
  return {
    index,
    x: FIGHTERS[index].homeX,
    y: FIELD.groundY,
    vx: 0,
    vy: 0,
    facing: index === 0 ? 1 : -1,
    hp: FIGHTER.maxHealth,
    state: 'idle',
    stateT: 0,
    attack: null, // { kind, move, t, hasHit }
    blocking: false,
    hitT: 0,
    wins: 0,
    ko: false,
    walkCycle: Math.random() * 6,
  };
}

export function createWorld(random) {
  const fighters = [makeFighter(0), makeFighter(1)];
  const sparks = [];
  for (let i = 0; i < SPARK_POOL; i += 1) {
    sparks.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 3, color: '#fff' });
  }
  const state = {
    fighters,
    sparks,
    round: 1,
    phase: PHASE_INTRO,
    phaseT: 0,
    timer: ROUND_TIME,
    winner: -1,
    matchWinner: -1,
    shake: 0,
    elapsed: 0,
  };

  function resetPositions() {
    for (let i = 0; i < 2; i += 1) {
      const f = fighters[i];
      f.x = FIGHTERS[i].homeX;
      f.y = FIELD.groundY;
      f.vx = 0;
      f.vy = 0;
      f.facing = i === 0 ? 1 : -1;
      f.hp = FIGHTER.maxHealth;
      f.state = 'idle';
      f.stateT = 0;
      f.attack = null;
      f.blocking = false;
      f.hitT = 0;
      f.ko = false;
    }
    for (const s of sparks) s.active = false;
    state.shake = 0;
  }

  function reset() {
    for (const f of fighters) f.wins = 0;
    state.round = 1;
    state.phase = PHASE_INTRO;
    state.phaseT = 0;
    state.timer = ROUND_TIME;
    state.winner = -1;
    state.matchWinner = -1;
    state.elapsed = 0;
    resetPositions();
  }

  function freeSpark() {
    for (let i = 0; i < sparks.length; i += 1) if (!sparks[i].active) return sparks[i];
    return sparks[0];
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const s = freeSpark();
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v - 60;
      s.max = 0.25 + random() * 0.25;
      s.life = s.max;
      s.size = 2 + random() * 4;
      s.color = color;
    }
  }

  function startAttack(f, kind) {
    const move = kind === 'punch' ? PUNCH : KICK;
    f.attack = { kind, move, t: 0, hasHit: false };
    f.state = kind;
    f.stateT = 0;
    f.vx = 0;
  }

  function applyHit(attacker, defender, move) {
    // Attack box: in front of the attacker, at torso height.
    const reach = move.range;
    const front = attacker.x + attacker.facing * (FIGHTER.width / 2);
    const ax0 = attacker.facing > 0 ? front : front - reach;
    const ax1 = attacker.facing > 0 ? front + reach : front;
    const dx0 = defender.x - FIGHTER.width / 2;
    const dx1 = defender.x + FIGHTER.width / 2;
    const vertical = Math.abs(attacker.y - defender.y) < 150;
    if (!vertical || ax1 < dx0 || ax0 > dx1) return 0;
    const blocked = defender.blocking && defender.state !== 'hit' && defender.state !== 'ko'
      && Math.sign(defender.x - attacker.x) === defender.facing;
    const hx = (Math.max(ax0, dx0) + Math.min(ax1, dx1)) / 2;
    const hy = defender.y - 95;
    if (blocked) {
      defender.hp = Math.max(0, defender.hp - BLOCK_CHIP);
      defender.vx = attacker.facing * 90;
      burst(hx, hy, '#9fd8ff', 6, 220);
      return EVENT_BLOCK;
    }
    defender.hp = Math.max(0, defender.hp - move.damage);
    defender.state = 'hit';
    defender.stateT = 0;
    defender.hitT = move.hitstun;
    defender.attack = null;
    defender.vx = attacker.facing * move.knockback;
    burst(hx, hy, move === KICK ? '#ffd23f' : '#ff6b35', move === KICK ? 14 : 9, 420);
    state.shake = Math.max(state.shake, move === KICK ? 10 : 6);
    if (defender.hp <= 0) {
      defender.ko = true;
      defender.state = 'ko';
      burst(defender.x, defender.y - 80, '#ffffff', 22, 520);
      state.shake = 14;
      return EVENT_HIT | EVENT_KO;
    }
    return EVENT_HIT;
  }

  function stepFighter(f, foe, input, dt) {
    if (f.ko) return 0;
    let events = 0;
    f.stateT += dt;
    if (f.hitT > 0) {
      f.hitT -= dt;
      if (f.hitT <= 0 && f.state === 'hit') { f.state = 'idle'; f.stateT = 0; }
    }
    const busy = f.state === 'punch' || f.state === 'kick' || f.state === 'hit';
    // Attack timing.
    if (f.attack) {
      const a = f.attack;
      a.t += dt;
      const total = a.move.startup + a.move.active + a.move.recover;
      if (!a.hasHit && a.t >= a.move.startup && a.t < a.move.startup + a.move.active) {
        const hit = applyHit(f, foe, a.move);
        if (hit) { a.hasHit = true; events |= hit; }
      }
      if (a.t >= total) { f.attack = null; if (f.state === 'punch' || f.state === 'kick') { f.state = 'idle'; f.stateT = 0; } }
    }
    // Movement and new actions (only when free).
    if (!busy) {
      const dir = input.move;
      f.blocking = !!input.block && f.y >= FIELD.groundY;
      if (dir !== 0 && !f.blocking) {
        f.x += dir * FIGHTER.speed * dt;
        f.state = 'walk';
        f.walkCycle += dt * 10;
      } else if (f.state === 'walk') { f.state = 'idle'; f.stateT = 0; }
      if (input.jump && f.y >= FIELD.groundY) {
        f.vy = FIGHTER.jumpVelocity;
        f.state = 'jump';
        f.stateT = 0;
        events |= EVENT_JUMP;
      }
      if (input.punch) startAttack(f, 'punch');
      else if (input.kick) startAttack(f, 'kick');
    } else {
      f.blocking = false;
    }
    // Gravity and floor.
    if (f.y < FIELD.groundY || f.vy < 0) {
      f.vy += FIGHTER.gravity * dt;
      f.y += f.vy * dt;
      if (f.y >= FIELD.groundY) {
        f.y = FIELD.groundY;
        f.vy = 0;
        if (f.state === 'jump') { f.state = 'idle'; f.stateT = 0; }
      }
    }
    // Knockback drift.
    if (f.vx !== 0) {
      f.x += f.vx * dt;
      f.vx *= Math.max(0, 1 - dt * 6);
      if (Math.abs(f.vx) < 12) f.vx = 0;
    }
    // Arena bounds and body separation.
    f.x = Math.min(ARENA_MAX_X, Math.max(ARENA_MIN_X, f.x));
    const gap = f.x - foe.x;
    if (Math.abs(gap) < FIGHTER.width * 0.8 && Math.abs(f.y - foe.y) < 140) {
      const push = (FIGHTER.width * 0.8 - Math.abs(gap)) / 2;
      const dir = gap >= 0 ? 1 : -1;
      f.x += dir * push;
      foe.x -= dir * push;
      f.x = Math.min(ARENA_MAX_X, Math.max(ARENA_MIN_X, f.x));
      foe.x = Math.min(ARENA_MAX_X, Math.max(ARENA_MIN_X, foe.x));
    }
    // Face the foe.
    if (!f.ko) f.facing = foe.x >= f.x ? 1 : -1;
    return events;
  }

  function endRound(winner) {
    state.winner = winner;
    state.phase = PHASE_ROUND_END;
    state.phaseT = 0;
    if (winner >= 0) fighters[winner].wins += 1;
    return EVENT_ROUND;
  }

  /**
   * One fixed step. `p1` and `p2` are { move, block, jump, punch, kick } with the
   * one-shot presses true only on the step they were pressed.
   */
  function step(dt, p1, p2) {
    let events = 0;
    state.elapsed += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
    for (let i = 0; i < sparks.length; i += 1) {
      const s = sparks[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 900 * dt;
    }

    if (state.phase === PHASE_INTRO) {
      state.phaseT += dt;
      // Idle sway behind the banner.
      for (const f of fighters) f.walkCycle += dt * 2;
      if (state.phaseT >= 1.6) {
        state.phase = PHASE_FIGHT;
        state.phaseT = 0;
        events |= EVENT_BELL;
      }
      return events;
    }
    if (state.phase === PHASE_ROUND_END) {
      state.phaseT += dt;
      // The loser stays down; the winner idles.
      if (state.phaseT >= 2.4) {
        if (fighters[0].wins >= ROUNDS_TO_WIN || fighters[1].wins >= ROUNDS_TO_WIN) {
          state.matchWinner = fighters[0].wins >= ROUNDS_TO_WIN ? 0 : 1;
          state.phase = PHASE_MATCH_END;
          state.phaseT = 0;
        } else {
          state.round += 1;
          state.timer = ROUND_TIME;
          state.winner = -1;
          state.phase = PHASE_INTRO;
          state.phaseT = 0;
          resetPositions();
          events |= EVENT_BELL;
        }
      }
      return events;
    }
    if (state.phase === PHASE_MATCH_END) {
      state.phaseT += dt;
      return events;
    }

    // PHASE_FIGHT
    state.timer -= dt;
    events |= stepFighter(fighters[0], fighters[1], p1, dt);
    events |= stepFighter(fighters[1], fighters[0], p2, dt);
    if (fighters[0].ko || fighters[1].ko) {
      const winner = fighters[0].ko ? 1 : 0;
      return events | endRound(winner);
    }
    if (state.timer <= 0) {
      state.timer = 0;
      const winner = fighters[0].hp === fighters[1].hp ? -1
        : fighters[0].hp > fighters[1].hp ? 0 : 1;
      return events | endRound(winner);
    }
    return events;
  }

  reset();
  return { state, reset, step, rng: random };
}
