// Dawn Strikers — the shell: canvas, game loop, screens, and the bridge
// between the player's input, the world and the renderer. ?shot=<name>
// stages a screenshot scene instead of starting the loop, so the shots
// are renders of the real rules, frozen at a chosen moment.

import { STEP, VIEW_H, VIEW_W } from './config.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL_AWAY,
  EVENT_GOAL_HOME,
  EVENT_KICKOFF,
  EVENT_PASS,
  EVENT_SAVE,
  EVENT_SHOT,
  EVENT_TACKLE,
  EVENT_WHISTLE,
} from './config.js';
import { createWorld, resetWorld, step } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = createAudio();

const world = createWorld(20261207);
let screen = 'title'; // title | play | pause | over
let view = { screen, banner: null };

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
}

function toWorld(px, py) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const ox = (rect.width - VIEW_W * scale) / 2;
  const oy = (rect.height - VIEW_H * scale) / 2;
  return { x: (px - ox) / scale, y: (py - oy) / scale };
}

const input = createInput(canvas, toWorld);

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function handleEvents(events) {
  if (events & EVENT_SHOT) audio.kick();
  if (events & EVENT_PASS) audio.pass();
  if (events & EVENT_TACKLE) audio.tackle();
  if (events & EVENT_SAVE) audio.save();
  if (events & EVENT_GOAL_HOME) {
    audio.goal();
    announce(`Goal! Ember Foxes score. ${world.score.home} ${world.score.away} Tide Herons.`);
  }
  if (events & EVENT_GOAL_AWAY) {
    audio.goal();
    announce(`Goal for Tide Herons. ${world.score.home} ${world.score.away}.`);
  }
  if (events & EVENT_WHISTLE) audio.whistle(events & EVENT_FULLTIME);
  if (events & EVENT_FULLTIME) {
    screen = 'over';
    announce(`Full time. Ember Foxes ${world.score.home}, Tide Herons ${world.score.away}.`);
  }
  if (events & EVENT_KICKOFF) audio.whistle(false);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000 || 0.016);
  frame.last = now;

  if (input.mute) audio.toggleMute();
  if (input.restart && (screen === 'over' || screen === 'pause')) {
    resetWorld(world, (Math.random() * 1e9) | 0);
    screen = 'play';
    announce('New match. Ember Foxes kick off.');
  }
  if (input.pause && screen === 'play') screen = 'pause';
  else if (input.pause && screen === 'pause') screen = 'play';
  if (input.confirm && screen === 'title') {
    audio.unlock();
    audio.click();
    screen = 'play';
    announce('Kick off. Ember Foxes against Tide Herons.');
    // The click that started the match must not also shoot the ball:
    // its edges were spent on starting.
    input.shoot = false;
    input.action = false;
  }

  if (screen === 'play') {
    const events = step(world, dt, input);
    handleEvents(events);
  }
  input.consumeEdges();

  view.screen = screen;
  view.banner = world.state === 'goal' ? 'goal'
    : world.state === 'kickoff' && screen === 'play' ? 'kickoff' : null;
  render(ctx, canvas.width, canvas.height, world, view);
}

function startShotMode(name) {
  const staged = stageShot(name, world);
  screen = staged.screen;
  view = { screen: staged.screen, banner: staged.banner };
  render(ctx, canvas.width, canvas.height, world, view);
  window.__shotReady = true;
}

window.addEventListener('resize', resize);
resize();

// The probe and the playtest drive the game through this handle.
window.__dawn = { world, input, get screen() { return screen; }, reset(seed) { resetWorld(world, seed); screen = 'play'; } };

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  startShotMode(shot);
} else {
  requestAnimationFrame(frame);
}
