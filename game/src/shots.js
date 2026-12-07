// Dawn Strikers — the autopilot that plays the home team, and the staged
// scenes behind ?shot=cover|title|goal|final. The pilot plays by the real
// rules (it only feeds inputs to world.step), so a screenshot that shows
// a goal or a full-time whistle is a moment the real game can reach, and
// the same pilot drives the headless winnability probe.

import {
  EVENT_FULLTIME,
  EVENT_GOAL_AWAY,
  EVENT_GOAL_HOME,
  PITCH,
  SHOOT_RANGE,
  STEP,
} from './config.js';
import { activePlayer, createWorld, resetWorld, step } from './world.js';
import { angleTo, dist, normalizeAngle } from './random.js';

function goalCentre(team) {
  return {
    x: team === 'home' ? PITCH.x + PITCH.w : PITCH.x,
    y: PITCH.y + PITCH.h / 2,
  };
}

export function createAutopilot(world) {
  const brain = { mode: 'attack', target: null };

  function input(state) {
    const ball = state.ball;
    const me = activePlayer(state);
    const goal = goalCentre('home');
    const dGoal = dist(me.x, me.y, goal.x, goal.y);
    const out = { dx: 0, dy: 0, sprint: false, action: false, shoot: false, shootX: undefined, shootY: undefined, switch: false };

    // Nearest opponent to the carrier: the pressure that decides pass/dribble.
    let nearestOpp = null;
    let nearestOppD = Infinity;
    for (const p of state.players) {
      if (p.team === 'home') continue;
      const d = dist(p.x, p.y, me.x, me.y);
      if (d < nearestOppD) { nearestOppD = d; nearestOpp = p; }
    }

    if (ball.carrier === me) {
      brain.mode = 'attack';
      const angGoal = angleTo(me.x, me.y, goal.x, goal.y);
      const facingGoal = Math.abs(normalizeAngle(angGoal - me.face)) < 0.55;
      // Shoot when close and roughly facing the goal; favour the far corner.
      if (dGoal < SHOOT_RANGE && facingGoal) {
        const cornerY = goal.y + (me.y < goal.y ? 62 : -62);
        out.shoot = true;
        out.shootX = goal.x;
        out.shootY = cornerY;
        return out;
      }
      // A defender breathing down your neck: pass to the most open mate.
      if (nearestOppD < 52) {
        out.action = true;
        return out;
      }
      // Otherwise dribble at goal, swerving around the nearest defender.
      let dir = angGoal;
      if (nearestOpp && nearestOppD < 95) {
        const away = angleTo(nearestOpp.x, nearestOpp.y, me.x, me.y);
        dir = normalizeAngle(dir * 0.65 + away * 0.35 + 0.35);
      }
      out.dx = Math.cos(dir);
      out.dy = Math.sin(dir);
      out.sprint = nearestOppD < 130 && me.stamina > 25;
      return out;
    }

    if (ball.carrier && ball.carrier.team === 'away') {
      // Defending: hunt the carrier, lunge when close enough to reach.
      brain.mode = 'defend';
      const carrier = ball.carrier;
      const d = dist(me.x, me.y, carrier.x, carrier.y);
      const ang = angleTo(me.x, me.y, carrier.x, carrier.y);
      out.dx = Math.cos(ang);
      out.dy = Math.sin(ang);
      out.sprint = d > 130 && me.stamina > 20;
      if (d < 34 && me.tackleCd <= 0) out.action = true;
      return out;
    }

    // Loose ball: go and get it.
    brain.mode = 'chase';
    const d = dist(me.x, me.y, ball.x, ball.y);
    const ang = angleTo(me.x, me.y, ball.x, ball.y);
    out.dx = Math.cos(ang);
    out.dy = Math.sin(ang);
    out.sprint = d > 150 && me.stamina > 20;
    return out;
  }

  return { input, brain };
}

/** Run the pilot for `seconds` of match time (or until `stop` says so). */
function runPilot(world, seconds, stop) {
  const pilot = createAutopilot(world);
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = step(world, STEP, pilot.input(world));
    if (stop && stop(events, i)) return events;
    if (events & EVENT_FULLTIME) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene. Returns the view the renderer needs:
 * which screen to draw and which banner, if any. Scenes: title, cover
 * (mid-match action), goal (the moment just after a goal), final (the
 * full-time whistle after a whole match).
 */
export function stageShot(name, world) {
  if (name === 'title') {
    resetWorld(world, 20261207);
    return { screen: 'title', banner: null };
  }
  if (name === 'goal') {
    // Play real matches until the pilot scores, then freeze on the
    // celebration. The goal is a moment the real rules produced, not a
    // staged one: try a few seeds, the pilot finishes in most of them.
    let scored = false;
    for (const seed of [20261207, 11, 222, 3333, 44444]) {
      resetWorld(world, seed);
      runPilot(world, 90, (events) => {
        if (events & EVENT_GOAL_HOME) { scored = true; return true; }
        return false;
      });
      if (scored) break;
    }
    // Let the banner and the confetti read for half a second, then freeze.
    if (scored) {
      const pilot = createAutopilot(world);
      for (let i = 0; i < 30; i += 1) step(world, STEP, pilot.input(world));
    }
    return { screen: 'play', banner: scored ? 'goal' : null };
  }
  if (name === 'final') {
    // A whole match, pilot against the away AI, to the final whistle.
    // 140 seconds of steps: the 90-minute clock plus every goal
    // celebration and kickoff freeze along the way.
    resetWorld(world, 20261207);
    runPilot(world, 140, null);
    return { screen: world.state === 'over' ? 'over' : 'play', banner: null };
  }
  // Default: cover — 26 minutes of open play, frozen mid-attack.
  resetWorld(world, 20261207);
  runPilot(world, 26, null);
  return { screen: 'play', banner: null };
}

export { createWorld };
