// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and match over.
//
// ?seed=N fixes the staged pattern. ?shot=start|play|clash|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BELL, EVENT_BLOCK, EVENT_HIT, EVENT_JUMP, EVENT_KO, PHASE_MATCH_END } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readMatches() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return { p1: 0, p2: 0 };
    const parsed = JSON.parse(raw);
    return { p1: parsed.p1 || 0, p2: parsed.p2 || 0 };
  } catch {
    return { p1: 0, p2: 0 };
  }
}

function saveMatches(matches) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(matches));
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let matches = readMatches();
  let accumulator = 0;
  let last = performance.now();
  let matchCounted = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    audio.unlock();
    audio.click();
    world.reset();
    accumulator = 0;
    matchCounted = false;
    screen = SCREEN_PLAY;
    announce('Round 1. Blaze versus Frost. First to 2 round wins.');
  }

  function handleEvents(events) {
    if (events & EVENT_HIT) {
      const heavy = world.state.shake >= 10;
      if (heavy) audio.kick();
      else audio.punch();
    }
    if (events & EVENT_BLOCK) audio.block();
    if (events & EVENT_JUMP) audio.jump();
    if (events & EVENT_BELL) audio.bell();
    if (events & EVENT_KO) {
      audio.ko();
      announce('Knockout!');
    }
  }

  function countMatch() {
    if (matchCounted) return;
    matchCounted = true;
    const w = world.state.matchWinner;
    if (w === 0) matches.p1 += 1;
    else if (w === 1) matches.p2 += 1;
    saveMatches(matches);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startMatch();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startMatch();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const [p1, p2] = input.readPads();
    const events = world.step(STEP, p1, p2);
    handleEvents(events);
    if (world.state.phase === PHASE_MATCH_END) {
      countMatch();
      screen = SCREEN_OVER;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // Idle sway behind the title panel; the fight has not started.
      for (const f of world.state.fighters) f.walkCycle += STEP * 2;
      accumulator = 0;
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, audio.isMuted());
  }

  // Leaving the tab pauses a running game rather than letting a round run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Neon Rumble. Two players, one keyboard. Press Space or click to fight.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
