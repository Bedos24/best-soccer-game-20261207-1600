// Dawn Strikers — everything you see, drawn from the world state onto
// one canvas. No images, no fonts to fetch: pitch stripes, lines, nets,
// kits and the crowd are all code. The scene is laid out in a fixed
// 1280x800 logical space and scaled to the window.

import { PITCH, TEAMS, VIEW_H, VIEW_W } from './config.js';
import { clamp } from './random.js';

const HUD_H = 54;
const GK_KIT = { home: '#fde047', away: '#f0abfc' };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fit(ctx, canvasW, canvasH) {
  const scale = Math.min(canvasW / VIEW_W, canvasH / VIEW_H);
  const ox = (canvasW - VIEW_W * scale) / 2;
  const oy = (canvasH - VIEW_H * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
}

function drawStands(ctx, world) {
  ctx.fillStyle = '#17251c';
  ctx.fillRect(0, HUD_H, VIEW_W, VIEW_H - HUD_H);
  // Ad boards hug the pitch on all four sides.
  const boards = [
    { x: PITCH.x - 8, y: PITCH.y - 26, w: PITCH.w + 16, h: 18, text: 'DAWN STRIKERS · FIVE-A-SIDE', color: '#f97316' },
    { x: PITCH.x - 8, y: PITCH.y + PITCH.h + 8, w: PITCH.w + 16, h: 18, text: 'EMBER FOXES  ·  TIDE HERONS  ·  MAKE.FUN', color: '#0d9488' },
  ];
  for (const b of boards) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = b.color;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2 + 0.5);
  }
  // The crowd: one dot per spectator, bouncing harder after a goal.
  for (const fan of world.crowd) {
    const bounce = world.excitement > 0.03
      ? Math.abs(Math.sin(world.time * 7 + fan.phase)) * (2 + world.excitement * 9)
      : Math.abs(Math.sin(world.time * 1.5 + fan.phase)) * 0.8;
    ctx.fillStyle = fan.color;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(fan.x, fan.y - bounce, 3, 3);
  }
  ctx.globalAlpha = 1;
}

function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  const cx = x + w / 2;
  const cy = y + h / 2;
  // Mowing stripes.
  const stripes = 11;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#35a457' : '#2f9a4e';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  // Halfway line, centre circle and spot.
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(cx, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();
  // Boxes, six-yard boxes and penalty spots at both ends.
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? x : x + w;
    const bx = dir === 1 ? x : x + w - 132;
    const sx = dir === 1 ? x : x + w - 56;
    ctx.strokeRect(bx, cy - 152, 132, 304);
    ctx.strokeRect(sx, cy - 88, 56, 176);
    ctx.beginPath();
    ctx.arc(gx + dir * 96, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs.
    const cornerY = dir === 1 ? y : y;
    ctx.beginPath();
    ctx.arc(x, cornerY, 14, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y + h, 14, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w, y, 14, Math.PI / 2, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + w, y + h, 14, Math.PI, Math.PI * 1.5);
    ctx.stroke();
  }
  // Goals: posts and nets sticking out past each line.
  for (const dir of [1, -1]) {
    const gx = dir === 1 ? x : x + w;
    const nx = dir === 1 ? gx - 30 : gx;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(nx, gx), cy - 75, 30, 150);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(Math.min(nx, gx) + i * 6, cy - 75);
      ctx.lineTo(Math.min(nx, gx) + i * 6, cy + 75);
      ctx.stroke();
    }
    for (let i = 0; i <= 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(Math.min(nx, gx), cy - 75 + i * 30);
      ctx.lineTo(Math.min(nx, gx) + 30, cy - 75 + i * 30);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx, cy - 75, 5, 0, Math.PI * 2);
    ctx.arc(gx, cy + 75, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  const lift = b.z * 0.45;
  const scale = 1 + b.z / 380;
  // Shadow stays on the grass; the ball rises above it.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 5, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 7 * scale;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, b.y - lift, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.arc(b.x, b.y - lift, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + world.time * 0.4;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * r * 0.68, b.y - lift + Math.sin(a) * r * 0.68, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, world, player, isActive) {
  const { x, y } = player;
  const kit = player.role === 'GK' ? GK_KIT[player.team] : player.kit;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Active-player ring, pulsing, with a stamina arc riding on it.
  if (isActive) {
    const pulse = 19 + Math.sin(world.time * 5) * 1.6;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = player.stamina > 30 ? '#4ade80' : '#f87171';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, pulse + 5, -Math.PI / 2, -Math.PI / 2 + (player.stamina / 100) * Math.PI * 2);
    ctx.stroke();
  }
  // Body: kit shirt, head in front of the direction of travel.
  ctx.fillStyle = kit;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = player.kitDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = player.trim;
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.skin;
  ctx.beginPath();
  ctx.arc(x + Math.cos(player.face) * 5, y + Math.sin(player.face) * 5, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Diving keeper stretches sideways.
  if (player.role === 'GK' && player.dive > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(player.face) * 18, y + Math.sin(player.face) * 18);
    ctx.stroke();
  }
}

function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, world) {
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, VIEW_W, HUD_H);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, HUD_H - 4, VIEW_W, 4);
  const progress = clamp(world.clock / 90, 0, 1);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, HUD_H - 4, VIEW_W * progress, 4);

  const home = TEAMS.home;
  const away = TEAMS.away;
  ctx.textBaseline = 'middle';
  // Home block.
  ctx.fillStyle = home.kit;
  roundRect(ctx, 18, 10, 44, 34, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(home.short, 40, 28);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(home.name, 72, 28);
  // Away block.
  ctx.fillStyle = away.kit;
  roundRect(ctx, VIEW_W - 62, 10, 44, 34, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(away.short, VIEW_W - 40, 28);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(away.name, VIEW_W - 72, 28);
  // Score and clock, dead centre.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${world.score.home} – ${world.score.away}`, VIEW_W / 2, 24);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const minute = Math.min(90, Math.floor(world.clock));
  ctx.fillText(world.state === 'over' ? 'FULL TIME' : `${minute}'`, VIEW_W / 2, 44);
}

function drawBottomBar(ctx, world) {
  const active = world.players[world.activeIdx];
  ctx.fillStyle = 'rgba(15,23,42,0.85)';
  roundRect(ctx, 18, VIEW_H - 40, 250, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('SPRINT', 30, VIEW_H - 25);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(84, VIEW_H - 31, 150, 10);
  ctx.fillStyle = active.stamina > 30 ? '#4ade80' : '#f87171';
  ctx.fillRect(84, VIEW_H - 31, 150 * clamp(active.stamina / 100, 0, 1), 10);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('WASD move · SPACE pass / tackle · X or click shoot · SHIFT sprint · Q switch · P pause', VIEW_W - 18, VIEW_H - 25);
}

function drawBanner(ctx, text, sub, color, t) {
  const scale = t < 0.15 ? 0.6 + (t / 0.15) * 0.4 : 1;
  ctx.save();
  ctx.translate(VIEW_W / 2, 330);
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, t * 6);
  ctx.fillStyle = 'rgba(15,23,42,0.82)';
  roundRect(ctx, -260, -64, 520, 128, 16);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, -12);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(sub, 0, 36);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,12,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('FIVE-A-SIDE · 90 MINUTES · ONE WINNER', VIEW_W / 2, 196);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 92px system-ui, sans-serif';
  ctx.fillText('DAWN STRIKERS', VIEW_W / 2, 268);
  ctx.fillStyle = '#fdba74';
  ctx.font = '600 26px system-ui, sans-serif';
  ctx.fillText('Ember Foxes  vs  Tide Herons', VIEW_W / 2, 330);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('You are the Foxes, in orange, attacking right. Pass, sprint, shoot —', VIEW_W / 2, 396);
  ctx.fillText('and bring the 90 minutes home before the whistle.', VIEW_W / 2, 424);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '17px system-ui, sans-serif';
  ctx.fillText('WASD / arrows — move    SPACE — pass / tackle    X or click — shoot', VIEW_W / 2, 480);
  ctx.fillText('SHIFT — sprint (stamina)    Q — switch player    P — pause    M — mute', VIEW_W / 2, 508);
  const pulse = 0.65 + Math.sin(world.time * 3) * 0.35;
  ctx.fillStyle = `rgba(250,204,21,${pulse})`;
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('Click or press Enter to kick off', VIEW_W / 2, 580);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(10,16,12,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', VIEW_W / 2, 380);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Press Esc or P to resume · R to restart the match', VIEW_W / 2, 430);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(10,16,12,0.78)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const h = world.score.home;
  const a = world.score.away;
  const result = h > a ? 'Ember Foxes win it!' : a > h ? 'Tide Herons take it.' : 'Dead level — a draw.';
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText('FULL TIME', VIEW_W / 2, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText(`${h} – ${a}`, VIEW_W / 2, 232);
  ctx.fillStyle = '#fdba74';
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.fillText(result, VIEW_W / 2, 292);
  // Stats table.
  const s = world.stats;
  const rows = [
    ['Shots', s.home.shots, s.away.shots],
    ['On target', s.home.onTarget, s.away.onTarget],
    ['Passes', `${s.home.completed}/${s.home.passes}`, `${s.away.completed}/${s.away.passes}`],
    ['Tackles', s.home.tackles, s.away.tackles],
    ['Possession', `${possessionPct(world, 'home')}%`, `${possessionPct(world, 'away')}%`],
  ];
  const top = 348;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('EMBER FOXES', VIEW_W / 2 - 190, top);
  ctx.fillText('TIDE HERONS', VIEW_W / 2 + 190, top);
  ctx.font = '17px system-ui, sans-serif';
  rows.forEach((row, i) => {
    const y = top + 34 + i * 30;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(String(row[0]), VIEW_W / 2, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText(String(row[1]), VIEW_W / 2 - 190, y);
    ctx.fillText(String(row[2]), VIEW_W / 2 + 190, y);
    ctx.font = '17px system-ui, sans-serif';
  });
  const pulse = 0.65 + Math.sin(world.time * 3) * 0.35;
  ctx.fillStyle = `rgba(250,204,21,${pulse})`;
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText('Press R to play again', VIEW_W / 2, top + 34 + rows.length * 30 + 26);
}

function possessionPct(world, team) {
  const total = world.stats.home.possession + world.stats.away.possession;
  if (total < 1) return 50;
  return Math.round((world.stats[team].possession / total) * 100);
}

export function render(ctx, canvasW, canvasH, world, view) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b120d';
  ctx.fillRect(0, 0, canvasW, canvasH);
  fit(ctx, canvasW, canvasH);
  drawStands(ctx, world);
  drawPitch(ctx);
  for (const player of world.players) {
    drawPlayer(ctx, world, player, view.screen === 'play' && world.players.indexOf(player) === world.activeIdx);
  }
  drawBall(ctx, world);
  drawParticles(ctx, world);
  drawHud(ctx, world);
  if (view.screen === 'play' || view.screen === 'pause') drawBottomBar(ctx, world);
  if (view.banner === 'goal' && world.goalScorer) {
    const team = TEAMS[world.goalScorer];
    const t = 1 - world.stateTimer / 2.4;
    const lead = world.score.home > world.score.away ? 'lead' : world.score.home < world.score.away ? 'trail' : 'level';
    const sub = world.goalScorer === 'home'
      ? `Ember Foxes ${lead === 'lead' ? 'take the lead' : lead === 'level' ? 'level it up' : 'pull one back'} · ${world.score.home}–${world.score.away}`
      : `Tide Herons ${lead === 'lead' ? 'take the lead' : lead === 'level' ? 'level it up' : 'pull one back'} · ${world.score.home}–${world.score.away}`;
    drawBanner(ctx, 'GOAL!', sub, team.kit, clamp(t, 0, 1));
  }
  if (view.banner === 'kickoff') {
    drawBanner(ctx, 'KICK OFF', world.kickoffTeam === 'home' ? 'Ember Foxes to start' : 'Tide Herons to start', '#e2e8f0', 0.9);
  }
  if (view.screen === 'title') drawTitle(ctx, world);
  if (view.screen === 'pause') drawPause(ctx);
  if (view.screen === 'over') drawFullTime(ctx, world);
}
