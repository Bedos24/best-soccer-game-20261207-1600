// Dawn Strikers — the match itself. Pure simulation: no DOM, no canvas,
// no sound in here, so Node can import it and prove the match is winnable.
//
// A world is 5-a-side street football on a boarded pitch: the ball stays
// in play off the boards, a goal is a ball crossing the goal line inside
// the mouth and under the bar, and the clock runs 90 match-minutes in 90
// real seconds. You (Ember Foxes, orange, attacking right) drive one
// player; the rest of both teams, including both goalkeepers, are AI.

import {
  AI_PASS_SECONDS,
  BALL_FRICTION,
  BALL_GRAVITY_Z,
  BALL_R,
  BALL_WALL_KEEP,
  CROSSBAR_Z,
  CROWD_COUNT,
  DIVE_SPEED,
  DRIBBLE_GAP,
  EVENT_FULLTIME,
  EVENT_GOAL_AWAY,
  EVENT_GOAL_HOME,
  EVENT_KICKOFF,
  EVENT_PASS,
  EVENT_SAVE,
  EVENT_SHOT,
  EVENT_TACKLE,
  EVENT_WHISTLE,
  FORMATION,
  GOAL_BANNER_SECONDS,
  GK_SPEED,
  KICKOFF_FREEZE_SECONDS,
  MATCH_SECONDS,
  PASS_SPEED,
  PITCH,
  PLAYER_R,
  SHOOT_RANGE,
  SHOT_LIFT,
  SHOT_SPEED,
  SPRINT_SPEED,
  STAMINA_DRAIN,
  STAMINA_REGEN,
  STEAL_HOLD_SECONDS,
  STEP,
  TACKLE_COOLDOWN,
  TACKLE_LUNGE,
  TEAMS,
  TRAP_SPEED,
  WALK_SPEED,
  HOME_NAMES,
  AWAY_NAMES,
} from './config.js';
import { angleTo, clamp, dist, mulberry32, normalizeAngle, range } from './random.js';

const HOME = 'home';
const AWAY = 'away';

function goalLineX(team) {
  // The goal a team defends: home defends the left line, away the right.
  return team === HOME ? PITCH.x : PITCH.x + PITCH.w;
}

function attackGoalX(team) {
  return team === HOME ? PITCH.x + PITCH.w : PITCH.x;
}

function mouthTop() {
  return PITCH.y + PITCH.h / 2 - 90;
}

function mouthBottom() {
  return PITCH.y + PITCH.h / 2 + 90;
}

function makePlayer(team, idx, seed) {
  const teamDef = TEAMS[team];
  const names = team === HOME ? HOME_NAMES : AWAY_NAMES;
  return {
    team,
    idx,
    role: FORMATION[idx].role,
    name: names[idx],
    kit: teamDef.kit,
    kitDark: teamDef.kitDark,
    trim: teamDef.trim,
    skin: teamDef.skin[(idx + seed) % teamDef.skin.length],
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    face: team === HOME ? 0 : Math.PI,
    stamina: 100,
    tackleCd: 0,
    stealHold: 0,
    lunge: 0,
    gkHold: 0, // how long this keeper has held the ball (it plays it out)
    avoidSide: 1,
    passTimer: 2,
    dive: 0,
  };
}

function placeFormation(world, kickoffTeam) {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  for (const player of world.players) {
    const f = FORMATION[player.idx];
    let fx = f.x;
    let fy = f.y;
    if (player.team === AWAY) fx = 1 - fx;
    // Kickoff shape: the kicking team's forward stands on the centre spot.
    if (player.team === kickoffTeam && player.role === 'FW') {
      player.x = cx - (player.team === HOME ? 26 : -26);
      player.y = cy;
    } else {
      player.x = PITCH.x + fx * PITCH.w;
      player.y = PITCH.y + fy * PITCH.h;
    }
    player.vx = 0;
    player.vy = 0;
    player.face = player.team === HOME ? 0 : Math.PI;
    player.stamina = 100;
    player.tackleCd = 0;
    player.stealHold = 0;
    player.lunge = 0;
    player.gkHold = 0;
    player.dive = 0;
    player.passTimer = 2; // fresh timer, or a reused world leaks the old one
  }
  // The centre-circle rule: the team not kicking off waits outside the
  // circle, so the kickoff taker gets a touch before the press arrives.
  // (Without it the nearest midfielder starts 29px away and steals the
  // kickoff before the taker can move.)
  for (const player of world.players) {
    if (player.team === kickoffTeam) continue;
    const d = dist(player.x, player.y, cx, cy);
    if (d < 130 && d > 0.01) {
      player.x = cx + ((player.x - cx) / d) * 130;
      player.y = cy + ((player.y - cy) / d) * 130;
    }
  }
}

export function createWorld(seed) {
  const world = {
    seed,
    rng: mulberry32(seed),
    players: [],
    ball: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, carrier: null, lastTouch: HOME, passTarget: null },
    score: { home: 0, away: 0 },
    clock: 0, // match-minutes; one real second per minute
    time: 0, // raw seconds, drives crowd bounce and particles
    state: 'kickoff', // kickoff | play | goal | over
    stateTimer: KICKOFF_FREEZE_SECONDS,
    kickoffTeam: HOME,
    activeIdx: 4, // the home field player you drive (never the GK)
    goalScorer: null,
    goalSide: 0,
    excitement: 0,
    particles: [],
    crowd: [],
    stats: {
      home: { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
      away: { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
    },
  };
  for (let i = 0; i < 5; i += 1) world.players.push(makePlayer(HOME, i, seed));
  for (let i = 0; i < 5; i += 1) world.players.push(makePlayer(AWAY, i, seed + 7));
  // Crowd dots in the stands ring around the pitch.
  const palette = ['#fca5a5', '#fcd34d', '#86efac', '#93c5fd', '#f0abfc', '#fdba74', '#e7e5e4', '#67e8f9'];
  for (let i = 0; i < CROWD_COUNT; i += 1) {
    const side = world.rng();
    let x;
    let y;
    if (side < 0.36) {
      x = range(world.rng, 10, 1270);
      y = range(world.rng, 60, 86);
    } else if (side < 0.72) {
      x = range(world.rng, 10, 1270);
      y = range(world.rng, 722, 790);
    } else if (side < 0.86) {
      x = range(world.rng, 10, 84);
      y = range(world.rng, 96, 706);
    } else {
      x = range(world.rng, 1196, 1270);
      y = range(world.rng, 96, 706);
    }
    world.crowd.push({ x, y, color: palette[Math.floor(world.rng() * palette.length)], phase: world.rng() * Math.PI * 2 });
  }
  resetWorld(world, seed);
  return world;
}

export function resetWorld(world, seed) {
  world.seed = seed;
  world.rng = mulberry32(seed);
  world.score = { home: 0, away: 0 };
  world.clock = 0;
  world.time = 0;
  world.state = 'kickoff';
  world.stateTimer = KICKOFF_FREEZE_SECONDS;
  world.kickoffTeam = HOME;
  world.goalScorer = null;
  world.goalSide = 0;
  world.excitement = 0;
  world.particles = [];
  world.stats = {
    home: { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
    away: { shots: 0, onTarget: 0, passes: 0, completed: 0, tackles: 0, possession: 0 },
  };
  placeFormation(world, HOME);
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  world.ball.x = cx;
  world.ball.y = cy;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.carrier = world.players[4]; // home forward kicks off
  world.ball.lastTouch = HOME;
  world.ball.passTarget = null;
  world.activeIdx = 4;
}

export function activePlayer(world) {
  return world.players[world.activeIdx];
}

function carrierTeam(world) {
  return world.ball.carrier ? world.ball.carrier.team : null;
}

function nearestOpponentToBall(world, team) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team === team) continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function formationTarget(world, player) {
  const f = FORMATION[player.idx];
  const ball = world.ball;
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  let fx = f.x;
  if (player.team === AWAY) fx = 1 - fx;
  // The whole shape leans toward the ball, like a real five-a-side block.
  let tx = PITCH.x + fx * PITCH.w + (ball.x - cx) * 0.28;
  let ty = PITCH.y + f.y * PITCH.h + (ball.y - cy) * 0.3;
  // The most advanced teammate of the team in possession makes a run.
  if (carrierTeam(world) === player.team && player.role !== 'GK') {
    const mates = world.players.filter((q) => q.team === player.team && q.role !== 'GK');
    const furthest = mates.reduce((a, b) => ((player.team === HOME ? b.x > a.x : b.x < a.x) ? b : a));
    if (furthest === player) tx += (player.team === HOME ? 150 : -150);
  }
  return {
    x: clamp(tx, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: clamp(ty, PITCH.y + 20, PITCH.y + PITCH.h - 20),
  };
}

function gkTarget(world, gk) {
  const ball = world.ball;
  const lineX = goalLineX(gk.team);
  const dir = gk.team === HOME ? 1 : -1; // stand just off the line
  const cy = PITCH.y + PITCH.h / 2;
  const wantY = clamp(ball.y * 0.55 + cy * 0.45, mouthTop() + 24, mouthBottom() - 24);
  return { x: lineX + dir * 30, y: wantY };
}

function ballHeadingToGoal(world) {
  // Is the loose ball travelling at the goal this keeper defends, on target?
  const b = world.ball;
  if (b.carrier || Math.hypot(b.vx, b.vy) < 200) return null;
  for (const team of [HOME, AWAY]) {
    const lineX = goalLineX(team);
    const toLine = (lineX - b.x) / (b.vx || 0.0001);
    if (toLine <= 0 || toLine > 1.2) continue;
    // The keeper only reacts once the shot is close: a ball still 200px
    // out is nobody's dive yet, which is what lets a placed shot in.
    if (Math.abs(lineX - b.x) > 200) continue;
    const crossY = b.y + b.vy * toLine;
    if (crossY > mouthTop() && crossY < mouthBottom()) {
      return { team, crossY, time: toLine };
    }
  }
  return null;
}

function doPass(world, passer) {
  const ball = world.ball;
  if (ball.carrier !== passer) return 0;
  const mates = world.players.filter((p) => p.team === passer.team && p !== passer && p.role !== 'GK');
  if (mates.length === 0) return 0;
  // Best receiver: most aligned with where the passer faces, furthest up
  // the pitch, and with the most space around them.
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const ang = angleTo(passer.x, passer.y, m.x, m.y);
    const align = Math.cos(ang - passer.face);
    const forward = passer.team === HOME ? m.x : -m.x;
    let nearestOpp = Infinity;
    for (const o of world.players) {
      if (o.team === passer.team) continue;
      nearestOpp = Math.min(nearestOpp, dist(o.x, o.y, m.x, m.y));
    }
    const score = align * 1.4 + forward / 500 + Math.min(nearestOpp, 200) / 200;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return 0;
  // Lead the receiver: aim where they will be, not where they stand.
  const flight = dist(passer.x, passer.y, best.x, best.y) / PASS_SPEED;
  const tx = best.x + best.vx * flight * 0.7;
  const ty = best.y + best.vy * flight * 0.7;
  const ang = angleTo(ball.x, ball.y, tx, ty);
  ball.vx = Math.cos(ang) * PASS_SPEED;
  ball.vy = Math.sin(ang) * PASS_SPEED;
  ball.vz = 0;
  ball.carrier = null;
  ball.passTarget = best;
  ball.lastTouch = passer.team;
  world.stats[passer.team].passes += 1;
  return EVENT_PASS;
}

function doShoot(world, shooter, aimX, aimY) {
  const ball = world.ball;
  if (ball.carrier !== shooter) return 0;
  const goalX = attackGoalX(shooter.team);
  const tx = aimX !== undefined ? aimX : goalX;
  const ty = aimY !== undefined ? aimY : PITCH.y + PITCH.h / 2;
  const ang = angleTo(ball.x, ball.y, tx, ty);
  ball.vx = Math.cos(ang) * SHOT_SPEED;
  ball.vy = Math.sin(ang) * SHOT_SPEED;
  ball.vz = SHOT_LIFT;
  ball.carrier = null;
  ball.passTarget = null;
  ball.lastTouch = shooter.team;
  const st = world.stats[shooter.team];
  st.shots += 1;
  // On target? Where the shot's line meets the goal line, inside the mouth
  // and under the bar when it gets there.
  const toLine = (goalX - ball.x) / (ball.vx || 0.0001);
  if (toLine > 0) {
    const crossY = ball.y + ball.vy * toLine;
    const crossZ = Math.max(0, SHOT_LIFT * toLine - 0.5 * BALL_GRAVITY_Z * toLine * toLine);
    if (crossY > mouthTop() && crossY < mouthBottom() && crossZ < CROSSBAR_Z) st.onTarget += 1;
  }
  return EVENT_SHOT;
}

function stealBall(world, thief, carrier) {
  const ball = world.ball;
  const ang = angleTo(carrier.x, carrier.y, thief.x, thief.y) + range(world.rng, -0.7, 0.7);
  ball.vx = Math.cos(ang) * 260;
  ball.vy = Math.sin(ang) * 260;
  ball.vz = 0;
  ball.carrier = null;
  ball.passTarget = null;
  ball.lastTouch = thief.team;
  carrier.stealHold = 0;
  world.stats[thief.team].tackles += 1;
  return EVENT_TACKLE;
}

function spawnGoalBurst(world, x, y, color) {
  for (let i = 0; i < 70; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const sp = range(world.rng, 60, 320);
    world.particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 120,
      life: range(world.rng, 0.7, 1.4),
      maxLife: 1.4,
      color: world.rng() < 0.5 ? color : '#ffffff',
      size: range(world.rng, 2, 5),
    });
  }
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.goalScorer = scoringTeam;
  world.goalSide = scoringTeam === HOME ? 1 : -1;
  world.state = 'goal';
  world.stateTimer = GOAL_BANNER_SECONDS;
  world.excitement = 1;
  const gx = scoringTeam === HOME ? PITCH.x + PITCH.w : PITCH.x;
  spawnGoalBurst(world, gx, PITCH.y + PITCH.h / 2, TEAMS[scoringTeam].kit);
  return scoringTeam === HOME ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
}

function kickoff(world, team) {
  world.kickoffTeam = team;
  world.state = 'kickoff';
  world.stateTimer = KICKOFF_FREEZE_SECONDS;
  world.goalScorer = null;
  placeFormation(world, team);
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  const ball = world.ball;
  ball.x = cx;
  ball.y = cy;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.passTarget = null;
  const fw = world.players.find((p) => p.team === team && p.role === 'FW');
  ball.carrier = fw;
  ball.lastTouch = team;
  updateActive(world);
  return EVENT_KICKOFF;
}

function updateActive(world) {
  // You always drive the home player with the ball, or the closest home
  // outfield player to it when defending. The keeper is never yours:
  // when the keeper holds the ball it plays it out itself.
  const carrier = world.ball.carrier;
  if (carrier && carrier.team === HOME && carrier.role !== 'GK') {
    world.activeIdx = world.players.indexOf(carrier);
    return;
  }
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== HOME || p.role === 'GK') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) world.activeIdx = world.players.indexOf(best);
}

function awayBrain(world, player, dt) {
  // Returns {dx, dy, sprint, pass, shoot} for an away outfield player.
  const ball = world.ball;
  const out = { dx: 0, dy: 0, sprint: false, pass: false, shoot: false };
  const goalX = attackGoalX(AWAY);
  const goalY = PITCH.y + PITCH.h / 2;
  if (ball.passTarget === player) {
    // A pass is coming to you: run to meet it, don't wait on your spot.
    const speed = Math.hypot(ball.vx, ball.vy) || 1;
    const t = dist(player.x, player.y, ball.x, ball.y) / (speed + 220);
    const tx = ball.x + ball.vx * t;
    const ty = ball.y + ball.vy * t;
    const ang = angleTo(player.x, player.y, tx, ty);
    out.dx = Math.cos(ang);
    out.dy = Math.sin(ang);
    out.sprint = dist(player.x, player.y, tx, ty) > 120;
    return out;
  }
  if (ball.carrier === player) {
    const dGoal = dist(player.x, player.y, goalX, goalY);
    const angGoal = angleTo(player.x, player.y, goalX, goalY);
    const nearestDef = nearestOpponentToBall(world, AWAY);
    const defD = nearestDef ? dist(nearestDef.x, nearestDef.y, player.x, player.y) : 999;
    if (dGoal < SHOOT_RANGE && Math.abs(normalizeAngle(angGoal - player.face)) < 0.9) {
      if (dGoal < 170 || world.rng() < dt * 1.6) {
        // Pick the far corner from where the home keeper stands.
        const homeGk = world.players.find((p) => p.team === HOME && p.role === 'GK');
        out.shoot = true;
        out.aimX = goalX;
        out.aimY = goalY + (homeGk && homeGk.y < goalY ? 62 : -62);
        return out;
      }
    }
    if (defD < 46) {
      out.pass = true;
      return out;
    }
    player.passTimer -= dt;
    if (player.passTimer <= 0) {
      player.passTimer = AI_PASS_SECONDS + world.rng();
      if (world.rng() < 0.55) { out.pass = true; return out; }
    }
    // Dribble at goal, swerving away from the nearest defender.
    let dir = angGoal;
    if (defD < 80) {
      const away = angleTo(nearestDef.x, nearestDef.y, player.x, player.y);
      dir = normalizeAngle(dir * 0.6 + away * 0.4 + player.avoidSide * 0.5);
    }
    out.dx = Math.cos(dir);
    out.dy = Math.sin(dir);
    out.sprint = defD < 120 && player.stamina > 25;
    return out;
  }
  if (carrierTeam(world) === HOME) {
    // Press: the closest away player hunts the carrier, the next covers.
    const mates = world.players.filter((p) => p.team === AWAY && p.role !== 'GK');
    const sorted = [...mates].sort((a, b) =>
      dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (sorted[0] === player) {
      const lead = 0.12;
      const tx = ball.x + (ball.vx || 0) * lead;
      const ty = ball.y + (ball.vy || 0) * lead;
      const d = dist(player.x, player.y, tx, ty);
      const ang = angleTo(player.x, player.y, tx, ty);
      out.dx = Math.cos(ang);
      out.dy = Math.sin(ang);
      out.sprint = d > 130 && player.stamina > 20;
      // Close enough to reach the carrier: lunge in and poke it loose.
      if (d < 36 && player.tackleCd <= 0) {
        player.lunge = 0.28;
        player.tackleCd = TACKLE_COOLDOWN;
      }
    } else if (sorted[1] === player) {
      const gx = goalLineX(AWAY);
      const tx = ball.x * 0.35 + gx * 0.65;
      const ty = clamp(ball.y, mouthTop() - 60, mouthBottom() + 60);
      const ang = angleTo(player.x, player.y, tx, ty);
      out.dx = Math.cos(ang);
      out.dy = Math.sin(ang);
    } else {
      const t = formationTarget(world, player);
      const ang = angleTo(player.x, player.y, t.x, t.y);
      const d = dist(player.x, player.y, t.x, t.y);
      if (d > 14) { out.dx = Math.cos(ang); out.dy = Math.sin(ang); }
    }
    return out;
  }
  // Loose ball: the closest away player goes and gets it.
  const mates = world.players.filter((p) => p.team === AWAY && p.role !== 'GK');
  const sorted = [...mates].sort((a, b) =>
    dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  if (sorted[0] === player) {
    const ang = angleTo(player.x, player.y, ball.x, ball.y);
    out.dx = Math.cos(ang);
    out.dy = Math.sin(ang);
    out.sprint = dist(player.x, player.y, ball.x, ball.y) > 160 && player.stamina > 20;
  } else {
    const t = formationTarget(world, player);
    const ang = angleTo(player.x, player.y, t.x, t.y);
    const d = dist(player.x, player.y, t.x, t.y);
    if (d > 14) { out.dx = Math.cos(ang); out.dy = Math.sin(ang); }
  }
  return out;
}

function homeSupportBrain(world, player) {
  const out = { dx: 0, dy: 0, sprint: false };
  const ball = world.ball;
  if (ball.passTarget === player) {
    // A pass is coming to you: run to meet it, don't wait on your spot.
    const speed = Math.hypot(ball.vx, ball.vy) || 1;
    const t = dist(player.x, player.y, ball.x, ball.y) / (speed + 220);
    const tx = ball.x + ball.vx * t;
    const ty = ball.y + ball.vy * t;
    const ang = angleTo(player.x, player.y, tx, ty);
    out.dx = Math.cos(ang);
    out.dy = Math.sin(ang);
    out.sprint = dist(player.x, player.y, tx, ty) > 120;
    return out;
  }
  if (ball.carrier === player) return out; // never happens: carrier is active
  if (carrierTeam(world) === AWAY) {
    // Second presser: the closest home AI teammate helps you hunt.
    const mates = world.players.filter((p) => p.team === HOME && p.role !== 'GK' && p !== activePlayer(world));
    const sorted = [...mates].sort((a, b) =>
      dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (sorted[0] === player && dist(player.x, player.y, ball.x, ball.y) < 420) {
      const d = dist(player.x, player.y, ball.x, ball.y);
      const ang = angleTo(player.x, player.y, ball.x, ball.y);
      out.dx = Math.cos(ang);
      out.dy = Math.sin(ang);
      out.sprint = false;
      if (d < 36 && player.tackleCd <= 0) {
        player.lunge = 0.28;
        player.tackleCd = TACKLE_COOLDOWN;
      }
      return out;
    }
  }
  if (!ball.carrier) {
    const mates = world.players.filter((p) => p.team === HOME && p.role !== 'GK');
    const sorted = [...mates].sort((a, b) =>
      dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
    if (sorted[0] === player) {
      const ang = angleTo(player.x, player.y, ball.x, ball.y);
      out.dx = Math.cos(ang);
      out.dy = Math.sin(ang);
      return out;
    }
  }
  const t = formationTarget(world, player);
  const ang = angleTo(player.x, player.y, t.x, t.y);
  const d = dist(player.x, player.y, t.x, t.y);
  if (d > 14) {
    out.dx = Math.cos(ang);
    out.dy = Math.sin(ang);
  }
  return out;
}

function movePlayer(world, player, mv, dt) {
  const mag = Math.hypot(mv.dx, mv.dy);
  let speed = WALK_SPEED;
  if (player.role === 'GK') speed = GK_SPEED;
  if (mv.sprint && player.stamina > 5 && mag > 0.1) {
    speed = SPRINT_SPEED;
    player.stamina = Math.max(0, player.stamina - STAMINA_DRAIN * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + STAMINA_REGEN * dt);
  }
  if (player.lunge > 0) {
    speed += TACKLE_LUNGE;
    player.lunge = Math.max(0, player.lunge - dt);
  }
  if (player.dive > 0) {
    speed = DIVE_SPEED;
    player.dive = Math.max(0, player.dive - dt);
  }
  const nx = mag > 0.01 ? mv.dx / mag : 0;
  const ny = mag > 0.01 ? mv.dy / mag : 0;
  player.vx = nx * speed;
  player.vy = ny * speed;
  player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER_R, PITCH.x + PITCH.w - PLAYER_R);
  player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER_R, PITCH.y + PITCH.h - PLAYER_R);
  if (mag > 0.1) player.face = Math.atan2(ny, nx);
  player.tackleCd = Math.max(0, player.tackleCd - dt);
}

function stepBall(world, dt) {
  const ball = world.ball;
  if (ball.carrier) {
    const c = ball.carrier;
    ball.x = c.x + Math.cos(c.face) * DRIBBLE_GAP;
    ball.y = c.y + Math.sin(c.face) * DRIBBLE_GAP;
    ball.z = 0;
    ball.vx = c.vx;
    ball.vy = c.vy;
    ball.vz = 0;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  ball.vz -= BALL_GRAVITY_Z * dt;
  if (ball.z < 0) { ball.z = 0; ball.vz = 0; }
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  // Boards: the ball bounces everywhere except inside a goal mouth, where
  // a low ball scores and a high one rattles the bar.
  const top = PITCH.y + BALL_R;
  const bottom = PITCH.y + PITCH.h - BALL_R;
  const left = PITCH.x + BALL_R;
  const right = PITCH.x + PITCH.w - BALL_R;
  if (ball.y < top) { ball.y = top; ball.vy = Math.abs(ball.vy) * BALL_WALL_KEEP; }
  if (ball.y > bottom) { ball.y = bottom; ball.vy = -Math.abs(ball.vy) * BALL_WALL_KEEP; }
  if (ball.x < left) {
    if (ball.y > mouthTop() && ball.y < mouthBottom() && ball.z < CROSSBAR_Z) return 'goal-away';
    ball.x = left;
    ball.vx = Math.abs(ball.vx) * BALL_WALL_KEEP;
  }
  if (ball.x > right) {
    if (ball.y > mouthTop() && ball.y < mouthBottom() && ball.z < CROSSBAR_Z) return 'goal-home';
    ball.x = right;
    ball.vx = -Math.abs(ball.vx) * BALL_WALL_KEEP;
  }
  if (Math.hypot(ball.vx, ball.vy) < 4) { ball.vx = 0; ball.vy = 0; }
  return null;
}

function tryTraps(world) {
  const ball = world.ball;
  if (ball.carrier) return 0;
  let events = 0;
  // Nearest player first, so a crowded ball goes to the closest boot.
  const sorted = [...world.players].sort((a, b) =>
    dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  for (const p of sorted) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d > PLAYER_R + BALL_R + 2) continue;
    if (ball.z > 20) continue;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (ball.passTarget === p || speed < TRAP_SPEED) {
      const wasPass = ball.passTarget === p;
      ball.carrier = p;
      ball.passTarget = null;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.lastTouch = p.team;
      if (wasPass) world.stats[p.team].completed += 1;
      return events;
    }
    // A fast ball deflects off the player instead: a block or a save.
    const ang = angleTo(p.x, p.y, ball.x, ball.y);
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const dot = ball.vx * nx + ball.vy * ny;
    if (dot < 0) {
      ball.vx = (ball.vx - 2 * dot * nx) * 0.6;
      ball.vy = (ball.vy - 2 * dot * ny) * 0.6;
      ball.lastTouch = p.team;
      if (p.role === 'GK') {
        p.dive = 0.4;
        events |= EVENT_SAVE;
      }
    }
    return events;
  }
  return events;
}

function trySteals(world, dt) {
  const ball = world.ball;
  if (!ball.carrier) return 0;
  const carrier = ball.carrier;
  let events = 0;
  for (const p of world.players) {
    if (p.team === carrier.team) continue;
    const reach = PLAYER_R + BALL_R + (p.lunge > 0 ? 14 : 4);
    if (dist(p.x, p.y, carrier.x, carrier.y) > reach) {
      if (p === world.players[world.activeIdx]) carrier.stealHold = Math.max(0, carrier.stealHold - dt * 2);
      continue;
    }
    carrier.stealHold += dt * (p.lunge > 0 ? 2.4 : 1);
    if (carrier.stealHold >= STEAL_HOLD_SECONDS) {
      events |= stealBall(world, p, carrier);
      break;
    }
  }
  return events;
}

export function step(world, dt, input) {
  const dtStep = Math.min(dt, STEP * 2);
  world.time += dtStep;
  world.excitement = Math.max(0, world.excitement - 0.22 * dtStep);
  for (const pt of world.particles) {
    pt.x += pt.vx * dtStep;
    pt.y += pt.vy * dtStep;
    pt.vy += 300 * dtStep;
    pt.life -= dtStep;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);

  if (world.state === 'over') return 0;
  if (world.state === 'goal') {
    world.stateTimer -= dtStep;
    if (world.stateTimer <= 0) return kickoff(world, world.goalScorer === HOME ? AWAY : HOME);
    return 0;
  }
  if (world.state === 'kickoff') {
    world.stateTimer -= dtStep;
    if (world.stateTimer <= 0) {
      world.state = 'play';
      return EVENT_WHISTLE;
    }
    return 0;
  }

  // --- play ---
  world.clock += dtStep;
  const carrier = world.ball.carrier;
  if (carrier) world.stats[carrier.team].possession += dtStep;

  let events = 0;
  const active = activePlayer(world);

  // Your input drives the active player; edges are consumed here.
  if (input) {
    if (input.switch) {
      const mates = world.players
        .filter((p) => p.team === HOME && p.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, world.ball.x, world.ball.y) - dist(b.x, b.y, world.ball.x, world.ball.y));
      const cur = mates.indexOf(active);
      const next = mates[(cur + 1) % mates.length];
      world.activeIdx = world.players.indexOf(next);
    }
    if (input.action) {
      if (world.ball.carrier === active) {
        events |= doPass(world, active);
      } else if (active.tackleCd <= 0) {
        active.lunge = 0.28;
        active.tackleCd = TACKLE_COOLDOWN;
        // A lunge straight at the ball, not where you happen to face.
        const ang = angleTo(active.x, active.y, world.ball.x, world.ball.y);
        active.face = ang;
      }
    }
    if (input.shoot && world.ball.carrier === active) {
      events |= doShoot(world, active, input.shootX, input.shootY);
    }
  }

  // Move everyone: you, your AI teammates, the away team, both keepers.
  for (const player of world.players) {
    let mv;
    if (player === active) {
      mv = { dx: input ? input.dx || 0 : 0, dy: input ? input.dy || 0 : 0, sprint: input ? !!input.sprint : false };
    } else if (player.role === 'GK') {
      const incoming = ballHeadingToGoal(world);
      let target = gkTarget(world, player);
      if (incoming && incoming.team === player.team) {
        target = { x: goalLineX(player.team) + (player.team === HOME ? 14 : -14), y: clamp(incoming.crossY, mouthTop() + 10, mouthBottom() - 10) };
        player.dive = Math.max(player.dive, 0.25);
      }
      // A keeper that has held the ball plays it out to a teammate
      // instead of standing on it while the match waits.
      if (world.ball.carrier === player) {
        player.gkHold += dtStep;
        if (player.gkHold > 1.0) {
          events |= doPass(world, player);
          player.gkHold = 0;
        }
      } else {
        player.gkHold = 0;
      }
      const ang = angleTo(player.x, player.y, target.x, target.y);
      const d = dist(player.x, player.y, target.x, target.y);
      mv = { dx: d > 8 ? Math.cos(ang) : 0, dy: d > 8 ? Math.sin(ang) : 0, sprint: false };
    } else if (player.team === AWAY) {
      const brain = awayBrain(world, player, dtStep);
      if (brain.pass) events |= doPass(world, player);
      if (brain.shoot) events |= doShoot(world, player, brain.aimX, brain.aimY);
      mv = brain;
    } else {
      mv = homeSupportBrain(world, player);
    }
    movePlayer(world, player, mv, dtStep);
  }

  const goal = stepBall(world, dtStep);
  if (goal === 'goal-home') return events | onGoal(world, HOME);
  if (goal === 'goal-away') return events | onGoal(world, AWAY);
  events |= tryTraps(world);
  events |= trySteals(world, dtStep);

  // A pass that reaches its man counts as completed on the trap above;
  // a pass nobody traps expires as a receiver once the ball slows.
  if (world.ball.passTarget && Math.hypot(world.ball.vx, world.ball.vy) < 60) {
    world.ball.passTarget = null;
  }

  updateActive(world);

  if (world.clock >= MATCH_SECONDS) {
    world.state = 'over';
    world.stateTimer = 0;
    return events | EVENT_FULLTIME | EVENT_WHISTLE;
  }
  return events;
}

export function matchMinute(world) {
  return Math.min(90, Math.floor(world.clock));
}

export function scoreLine(world) {
  return `${world.score.home} - ${world.score.away}`;
}
