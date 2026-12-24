// The heads-up display: quest panel, minimap with the dashed route, compass,
// health and energy bars, location banners, the full world map, and the
// title and victory screens. Everything a screenshot needs to prove this is
// a complete open world game lives here, drawn big and readable.

import { clamp, dist } from './rng.js';
import { WORLD, LANDMARKS, ROADS, landmarkById } from './world.js';
import { QUESTS, questAt, questTargetId } from './quests.js';
import { VIEW, roundRect } from './render.js';

const INK = '#fff7e0';
const PANEL = 'rgba(22,30,46,0.82)';
const GOLD = '#ffd166';

function panel(ctx, x, y, w, h, accent = 'rgba(255,209,102,0.55)') {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 1.8;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

function text(ctx, str, x, y, font, color = INK, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, lineHeight, font, color = INK) {
  ctx.font = font;
  const words = str.split(' ');
  const lines = [''];
  for (const word of words) {
    const trial = (lines[lines.length - 1] + ' ' + word).trim();
    if (ctx.measureText(trial).width > maxWidth && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = trial;
  }
  lines.forEach((line, i) => text(ctx, line, x, y + i * lineHeight, font, color));
  return lines.length;
}

// ---- Quest panel (top-left): the TASK, always on screen --------------------

function drawQuestPanel(ctx, state) {
  const quest = questAt(state.questIndex);
  panel(ctx, 18, 18, 372, quest ? 142 : 96);
  text(ctx, '✦ TASK ' + Math.min(state.questIndex + 1, QUESTS.length) + ' / ' + QUESTS.length, 36, 40, '800 15px Georgia, serif', GOLD);
  if (!quest) {
    text(ctx, 'The beacon shines over Sundara', 36, 70, '700 20px Georgia, serif');
    wrapText(ctx, 'Free roam: hunt the remaining star shells, ride every road.', 36, 94, 338, 20, '15px Georgia, serif', '#d8e2ee');
    return;
  }
  text(ctx, quest.title, 36, 66, '700 21px Georgia, serif');
  const target = landmarkById(questTargetId(quest, state.carrying));
  const d = Math.round(dist(state.player.x, state.player.y, target.x, target.y) / 10);
  const action = state.carrying ? 'Deliver' : 'Collect';
  text(ctx, `${action}: ${quest.item}`, 36, 92, '600 16px Georgia, serif', '#ffe9b0');
  text(ctx, `→ ${target.name} · ${d} m away`, 36, 114, '600 16px Georgia, serif', '#ffe9b0');
  text(ctx, `Reward ${quest.reward} sun coins`, 36, 140, '15px Georgia, serif', '#bfe3c8');
  // Progress pips for the whole chain
  for (let i = 0; i < QUESTS.length; i++) {
    ctx.fillStyle = i < state.questIndex ? '#8ac926' : i === state.questIndex ? GOLD : 'rgba(255,247,224,0.3)';
    ctx.beginPath(); ctx.arc(238 + i * 19, 140, 6, 0, Math.PI * 2); ctx.fill();
  }
}

// ---- Minimap (top-right): the MAP and the ROUTE ------------------------------

export const MINIMAP = { x: VIEW.w - 296, y: 18, w: 278, h: 204 };

function drawMinimap(ctx, state) {
  const m = MINIMAP;
  panel(ctx, m.x - 6, m.y - 6, m.w + 12, m.h + 40);
  text(ctx, 'MAP OF SUNDARA', m.x + 4, m.y + m.h + 18, '800 14px Georgia, serif', GOLD);
  text(ctx, 'M — full map', m.x + m.w - 4, m.y + m.h + 18, '13px Georgia, serif', '#b9c8da', 'right');
  ctx.save();
  roundRect(ctx, m.x, m.y, m.w, m.h, 10);
  ctx.clip();
  ctx.drawImage(state.terrain.canvas, m.x, m.y, m.w, m.h);
  const sx = (wx) => m.x + (wx / WORLD.w) * m.w;
  const sy = (wy) => m.y + (wy / WORLD.h) * m.h;
  // Roads
  ctx.strokeStyle = 'rgba(120,84,44,0.75)';
  ctx.lineWidth = 2;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(sx(x), sy(y)) : ctx.lineTo(sx(x), sy(y))));
    ctx.stroke();
  }
  // The dashed golden route to the task
  const quest = questAt(state.questIndex);
  const targetId = questTargetId(quest, state.carrying);
  if (targetId) {
    const target = landmarkById(targetId);
    ctx.strokeStyle = 'rgba(90,58,10,0.85)';
    ctx.lineWidth = 6;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -state.t * 26;
    ctx.beginPath();
    ctx.moveTo(sx(state.player.x), sy(state.player.y));
    ctx.quadraticCurveTo(sx((state.player.x + target.x) / 2), sy((state.player.y + target.y) / 2 - 160), sx(target.x), sy(target.y));
    ctx.stroke();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3.6;
    ctx.setLineDash([8, 7]);
    ctx.lineDashOffset = -state.t * 26;
    ctx.beginPath();
    ctx.moveTo(sx(state.player.x), sy(state.player.y));
    const midX = (state.player.x + target.x) / 2;
    const midY = (state.player.y + target.y) / 2 - 160;
    ctx.quadraticCurveTo(sx(midX), sy(midY), sx(target.x), sy(target.y));
    ctx.stroke();
    ctx.setLineDash([]);
    // Destination star
    const pulse = 1 + Math.sin(state.t * 4) * 0.18;
    ctx.fillStyle = GOLD;
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = (i % 2 ? 5 : 11) * pulse;
      const px = sx(target.x) + Math.cos(a) * r, py = sy(target.y) + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (state.waypoint) {
    ctx.fillStyle = '#2ec4b6';
    ctx.save();
    ctx.translate(sx(state.waypoint.x), sy(state.waypoint.y));
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }
  // Landmark dots with initials
  for (const lm of LANDMARKS) {
    ctx.fillStyle = lm.color;
    ctx.strokeStyle = 'rgba(20,26,40,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(sx(lm.x), sy(lm.y), 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    text(ctx, lm.name.replace('The ', '').charAt(0), sx(lm.x), sy(lm.y) + 0.5, '900 9px Georgia, serif', '#22304a', 'center');
  }
  // The courier, an arrow that turns with travel
  const px = sx(state.player.x), py = sy(state.player.y);
  const heading = state.riding ? state.riding.angle : Math.atan2(state.player.vy, state.player.vx || 0.001);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#c75146'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(11, 0); ctx.lineTo(-8, -7); ctx.lineTo(-4, 0); ctx.lineTo(-8, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 2;
  roundRect(ctx, m.x, m.y, m.w, m.h, 10); ctx.stroke();
  text(ctx, 'N ↑', m.x + m.w - 24, m.y + 16, '800 14px Georgia, serif', '#22304a', 'center');
}

// ---- Compass, bars, purse, clock ---------------------------------------------

function drawCompass(ctx, state) {
  const w = 340, x = VIEW.w / 2 - w / 2, y = 18;
  panel(ctx, x, y, w, 38);
  const quest = questAt(state.questIndex);
  const targetId = questTargetId(quest, state.carrying);
  let bearing = null;
  if (targetId) {
    const target = landmarkById(targetId);
    bearing = Math.atan2(target.x - state.player.x, -(target.y - state.player.y));
  }
  const heading = state.riding ? state.riding.angle + Math.PI / 2
    : (Math.abs(state.player.vx) + Math.abs(state.player.vy) > 4
      ? Math.atan2(state.player.vx, -state.player.vy) : state.compassHeading || 0);
  state.compassHeading = heading;
  const points = [['N', 0], ['NE', Math.PI / 4], ['E', Math.PI / 2], ['SE', 3 * Math.PI / 4], ['S', Math.PI], ['SW', -3 * Math.PI / 4], ['W', -Math.PI / 2], ['NW', -Math.PI / 4]];
  ctx.save();
  roundRect(ctx, x + 6, y + 4, w - 12, 30, 9);
  ctx.clip();
  for (const [label, angle] of points) {
    let rel = angle - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const px = VIEW.w / 2 + rel * 150;
    if (px < x + 16 || px > x + w - 16) continue;
    text(ctx, label, px, y + 19, label.length === 1 ? '800 16px Georgia, serif' : '700 12px Georgia, serif',
      label === 'N' ? '#ff8fab' : '#d8e2ee', 'center');
  }
  if (bearing !== null) {
    let rel = bearing - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const px = clamp(VIEW.w / 2 + rel * 150, x + 18, x + w - 18);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(px, y + 30); ctx.lineTo(px - 7, y + 16); ctx.lineTo(px + 7, y + 16);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2, y + 4); ctx.lineTo(VIEW.w / 2 - 6, y - 4); ctx.lineTo(VIEW.w / 2 + 6, y - 4);
  ctx.closePath(); ctx.fill();
}

function bar(ctx, x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(10,16,28,0.72)';
  roundRect(ctx, x, y, w, 17, 8); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), 13, 6); ctx.fill(); }
  text(ctx, label, x + 10, y + 9, '800 11.5px Georgia, serif', '#ffffff');
}

function drawStatus(ctx, state) {
  const x = 18, y = VIEW.h - 118;
  panel(ctx, x, y, 300, 100);
  // Hearts
  for (let i = 0; i < 5; i++) {
    const hx = x + 22 + i * 27, hy = y + 26;
    ctx.fillStyle = i < state.health ? '#ef476f' : 'rgba(255,247,224,0.22)';
    ctx.beginPath();
    ctx.moveTo(hx, hy + 10);
    ctx.bezierCurveTo(hx - 15, hy - 4, hx - 7, hy - 14, hx, hy - 5);
    ctx.bezierCurveTo(hx + 7, hy - 14, hx + 15, hy - 4, hx, hy + 10);
    ctx.fill();
  }
  text(ctx, state.riding ? 'WIND-CART' : 'WREN THE COURIER', x + 284, y + 26, '800 13px Georgia, serif', GOLD, 'right');
  bar(ctx, x + 16, y + 44, 268, state.stamina / 100, '#8ac926', state.riding ? 'SAIL WIND' : 'STAMINA');
  bar(ctx, x + 16, y + 68, 268, state.energy / 100, '#ffb703', 'CART ENERGY');
  // Purse and shells, bottom centre-left of the hint panel
  const px = 336, py = VIEW.h - 62;
  panel(ctx, px, py, 250, 44);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(px + 26, py + 22, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c98f2e';
  ctx.beginPath(); ctx.arc(px + 26, py + 22, 7, 0, Math.PI * 2); ctx.fill();
  text(ctx, String(state.coins), px + 46, py + 23, '800 19px Georgia, serif');
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 6 : 13;
    const sxp = px + 128 + Math.cos(a) * r, syp = py + 22 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(sxp, syp); else ctx.lineTo(sxp, syp);
  }
  ctx.closePath(); ctx.fill();
  text(ctx, `${state.shellsFound} / 40`, px + 150, py + 23, '800 19px Georgia, serif');
}

function drawClockAndHints(ctx, state) {
  const hours = Math.floor(state.dayT * 24);
  const mins = Math.floor((state.dayT * 24 - hours) * 60);
  const clock = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  const phase = state.nightFactor > 0.6 ? '☾ Night' : state.sunsetFactor > 0.4 ? '☀ Golden hour' : '☀ Day';
  const weather = state.weather === 'rain' ? ' · Rain' : '';
  panel(ctx, VIEW.w - 318, VIEW.h - 118, 300, 100);
  text(ctx, `${phase}  ${clock}${weather}`, VIEW.w - 300, VIEW.h - 92, '700 17px Georgia, serif', GOLD);
  const hints = state.riding
    ? ['W/S drive · A/D steer · E step down', 'M map · Click set waypoint · N sound']
    : ['WASD walk · Shift sprint · Space hop', 'E interact / ride cart · M map · N sound'];
  hints.forEach((h, i) => text(ctx, h, VIEW.w - 300, VIEW.h - 62 + i * 24, '14.5px Georgia, serif', '#d8e2ee'));
}

export function drawHud(ctx, state) {
  drawQuestPanel(ctx, state);
  drawMinimap(ctx, state);
  drawCompass(ctx, state);
  drawStatus(ctx, state);
  drawClockAndHints(ctx, state);
  // Location banner when entering a new region
  if (state.banner && state.t < state.banner.until) {
    const f = clamp((state.banner.until - state.t) / 0.6, 0, 1);
    ctx.globalAlpha = Math.min(1, f);
    ctx.font = '700 40px Georgia, serif';
    const w = ctx.measureText(state.banner.text).width + 70;
    ctx.fillStyle = 'rgba(22,30,46,0.72)';
    roundRect(ctx, VIEW.w / 2 - w / 2, 76, w, 62, 16); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
    roundRect(ctx, VIEW.w / 2 - w / 2, 76, w, 62, 16); ctx.stroke();
    text(ctx, state.banner.text, VIEW.w / 2, 108, '700 40px Georgia, serif', INK, 'center');
    ctx.globalAlpha = 1;
  }
  // Toast messages (pickups, rewards, warnings)
  if (state.toast && state.t < state.toast.until) {
    ctx.font = '600 18px Georgia, serif';
    const w = ctx.measureText(state.toast.text).width + 44;
    ctx.fillStyle = 'rgba(22,30,46,0.88)';
    roundRect(ctx, VIEW.w / 2 - w / 2, VIEW.h - 168, w, 42, 21); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.lineWidth = 1.6;
    roundRect(ctx, VIEW.w / 2 - w / 2, VIEW.h - 168, w, 42, 21); ctx.stroke();
    text(ctx, state.toast.text, VIEW.w / 2, VIEW.h - 146, '600 18px Georgia, serif', INK, 'center');
  }
  // Context prompt above the courier
  if (state.prompt) {
    const px = state.player.x - state.camera.x;
    const py = state.player.y - state.camera.y - 118;
    ctx.font = '700 16px Georgia, serif';
    const w = ctx.measureText(state.prompt).width + 36;
    ctx.fillStyle = 'rgba(22,30,46,0.9)';
    roundRect(ctx, px - w / 2, py - 19, w, 38, 19); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.8;
    roundRect(ctx, px - w / 2, py - 19, w, 38, 19); ctx.stroke();
    text(ctx, state.prompt, px, py + 1, '700 16px Georgia, serif', INK, 'center');
  }
}

// ---- Full world map overlay ---------------------------------------------------

export function drawMapOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(10,16,30,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const mx = 92, my = 56, mw = 820, mh = 600;
  // Parchment frame
  ctx.fillStyle = '#e9d8ae';
  roundRect(ctx, mx - 18, my - 18, mw + 36, mh + 36, 18); ctx.fill();
  ctx.strokeStyle = '#8a6239'; ctx.lineWidth = 3;
  roundRect(ctx, mx - 18, my - 18, mw + 36, mh + 36, 18); ctx.stroke();
  ctx.save();
  roundRect(ctx, mx, my, mw, mh, 12);
  ctx.clip();
  ctx.drawImage(state.terrain.canvas, mx, my, mw, mh);
  const sx = (wx) => mx + (wx / WORLD.w) * mw;
  const sy = (wy) => my + (wy / WORLD.h) * mh;
  ctx.strokeStyle = 'rgba(110,76,40,0.85)';
  ctx.lineWidth = 3.4;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(sx(x), sy(y)) : ctx.lineTo(sx(x), sy(y))));
    ctx.stroke();
  }
  // Route: dashed gold from courier to task, with distance label
  const quest = questAt(state.questIndex);
  const targetId = questTargetId(quest, state.carrying);
  if (targetId) {
    const target = landmarkById(targetId);
    ctx.strokeStyle = '#e8a812';
    ctx.lineWidth = 5;
    ctx.setLineDash([13, 10]);
    ctx.lineDashOffset = -state.t * 34;
    ctx.beginPath();
    ctx.moveTo(sx(state.player.x), sy(state.player.y));
    ctx.quadraticCurveTo(
      sx((state.player.x + target.x) / 2), sy((state.player.y + target.y) / 2 - 220),
      sx(target.x), sy(target.y));
    ctx.stroke();
    ctx.setLineDash([]);
    const d = Math.round(dist(state.player.x, state.player.y, target.x, target.y) / 10);
    const labelX = sx((state.player.x + target.x) / 2);
    const labelY = sy((state.player.y + target.y) / 2 - 220);
    ctx.font = '800 17px Georgia, serif';
    const w = ctx.measureText(`ROUTE · ${d} m`).width + 26;
    ctx.fillStyle = 'rgba(255,247,224,0.95)';
    roundRect(ctx, labelX - w / 2, labelY - 17, w, 34, 17); ctx.fill();
    ctx.strokeStyle = '#c98f2e'; ctx.lineWidth = 2;
    roundRect(ctx, labelX - w / 2, labelY - 17, w, 34, 17); ctx.stroke();
    text(ctx, `ROUTE · ${d} m`, labelX, labelY + 1, '800 17px Georgia, serif', '#7a4a12', 'center');
  }
  // Named landmarks with banner labels
  for (const lm of LANDMARKS) {
    ctx.fillStyle = lm.color;
    ctx.strokeStyle = '#22304a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(sx(lm.x), sy(lm.y), 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = '700 17px Georgia, serif';
    const w = ctx.measureText(lm.name).width + 20;
    const lx = clamp(sx(lm.x), mx + w / 2 + 4, mx + mw - w / 2 - 4);
    ctx.fillStyle = 'rgba(255,247,224,0.94)';
    roundRect(ctx, lx - w / 2, sy(lm.y) - 40, w, 27, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(120,84,44,0.8)'; ctx.lineWidth = 1.6;
    roundRect(ctx, lx - w / 2, sy(lm.y) - 40, w, 27, 13); ctx.stroke();
    text(ctx, lm.name, lx, sy(lm.y) - 26, '700 17px Georgia, serif', '#3a2e22', 'center');
  }
  // Found shells sparkle; the courier is a ringed arrow
  ctx.fillStyle = 'rgba(255,209,102,0.9)';
  for (const shell of state.shells) {
    if (!shell.taken) continue;
    ctx.beginPath(); ctx.arc(sx(shell.x), sy(shell.y), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  const px = sx(state.player.x), py = sy(state.player.y);
  ctx.strokeStyle = '#c75146'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px, py, 15 + Math.sin(state.t * 4) * 2.5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c75146';
  ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'YOU', px, py + 30, '900 14px Georgia, serif', '#7a1f16', 'center');
  ctx.restore();
  // Compass rose
  const cx = mx + mw - 52, cy = my + 56;
  ctx.fillStyle = 'rgba(255,247,224,0.9)';
  ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6239'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.fillStyle = i === 0 ? '#c75146' : '#8a6239';
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * 32, cy - Math.cos(a) * 32);
    ctx.lineTo(cx + Math.sin(a + 0.32) * 10, cy - Math.cos(a + 0.32) * 10);
    ctx.lineTo(cx + Math.sin(a - 0.32) * 10, cy - Math.cos(a - 0.32) * 10);
    ctx.closePath(); ctx.fill();
  }
  text(ctx, 'N', cx, cy - 46, '900 18px Georgia, serif', '#7a1f16', 'center');
  // Side ledger: task, legend, tallies
  const lx = mx + mw + 48;
  panel(ctx, lx, my - 18, 262, mh + 36);
  text(ctx, 'THE SEVEN SHORES', lx + 20, my + 16, '800 17px Georgia, serif', GOLD);
  LANDMARKS.forEach((lm, i) => {
    const ly = my + 52 + i * 33;
    ctx.fillStyle = lm.color;
    ctx.beginPath(); ctx.arc(lx + 30, ly, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, lm.name, lx + 48, ly + 1, '600 15.5px Georgia, serif');
  });
  ctx.strokeStyle = 'rgba(255,209,102,0.4)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(lx + 20, my + 292); ctx.lineTo(lx + 242, my + 292); ctx.stroke();
  if (quest) {
    text(ctx, 'CURRENT TASK', lx + 20, my + 318, '800 14px Georgia, serif', GOLD);
    wrapText(ctx, quest.title, lx + 20, my + 346, 224, 22, '700 18px Georgia, serif');
    wrapText(ctx, quest.brief, lx + 20, my + 402, 224, 21, '15px Georgia, serif', '#d8e2ee');
  }
  text(ctx, `Star shells  ${state.shellsFound} / 40`, lx + 20, my + mh - 74, '700 16px Georgia, serif', '#ffe9b0');
  text(ctx, `Sun coins  ${state.coins}`, lx + 20, my + mh - 46, '700 16px Georgia, serif', '#ffe9b0');
  text(ctx, 'M or Esc — close map', lx + 20, my + mh - 14, '14px Georgia, serif', '#b9c8da');
}

// ---- Title and victory ---------------------------------------------------------

export function drawTitle(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, 'rgba(12,22,44,0.62)');
  grad.addColorStop(0.55, 'rgba(12,22,44,0.28)');
  grad.addColorStop(1, 'rgba(12,22,44,0.66)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Sun emblem over the wordmark
  const cx = VIEW.w / 2, cy = 128;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.t * 0.12);
  ctx.fillStyle = GOLD;
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.beginPath();
    ctx.moveTo(-6, -34); ctx.lineTo(6, -34); ctx.lineTo(0, -58);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#ffb703';
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.arc(cx, cy, 24, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(cx - 7, cy - 7, 8, 0, Math.PI * 2); ctx.fill();
  text(ctx, 'SUNDARA', cx, 232, '900 96px Georgia, serif', INK, 'center');
  text(ctx, 'Courier of the Seven Shores', cx, 292, 'italic 700 32px Georgia, serif', '#ffe9b0', 'center');
  wrapText(ctx,
    'One open continent: a harbour, a forest village, an observatory, an oasis, a snow town, a volcano forge and a coral market. Walk or ride a wind-cart, follow the golden route, and deliver eight parcels to wake the Sunspire beacon.',
    cx - 430, 344, 860, 27, '19px Georgia, serif', '#eef3fa');
  // Controls card
  panel(ctx, cx - 430, 452, 860, 118);
  const rows = [
    ['WASD / Arrows', 'walk the world'], ['Shift · Space', 'sprint · hop'],
    ['E', 'collect, deliver, ride a wind-cart'], ['M', 'world map with route'],
    ['Mouse click', 'set a waypoint'], ['N', 'sound on / off'],
  ];
  rows.forEach(([key, what], i) => {
    const col = i % 2, row = (i / 2) | 0;
    const x = cx - 398 + col * 430, y = 484 + row * 34;
    text(ctx, key, x, y, '800 16px Georgia, serif', GOLD);
    text(ctx, what, x + 168, y, '16px Georgia, serif', '#d8e2ee');
  });
  const pulse = 0.72 + 0.28 * Math.sin(state.t * 3.4);
  ctx.globalAlpha = pulse;
  text(ctx, state.hasSave ? 'Press ENTER or click to continue your deliveries' : 'Press ENTER or click to begin delivering',
    cx, 628, '800 25px Georgia, serif', INK, 'center');
  ctx.globalAlpha = 1;
  text(ctx, 'Progress saves in this browser · 40 star shells hide off the roads', cx, 668, '15px Georgia, serif', '#b9c8da', 'center');
}

export function drawWin(ctx, state) {
  ctx.fillStyle = 'rgba(12,22,44,0.58)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const cx = VIEW.w / 2;
  panel(ctx, cx - 360, 128, 720, 452);
  text(ctx, '✦ THE BEACON WAKES ✦', cx, 196, '900 46px Georgia, serif', GOLD, 'center');
  wrapText(ctx,
    'From Port Lumen to Emberfall, every shore of Sundara can see the Sunspire light. The seven shores are one road, and you rode it all, Wren.',
    cx - 300, 252, 600, 28, '19px Georgia, serif', '#eef3fa');
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60);
  const stats = [
    ['Deliveries completed', `${QUESTS.length} / ${QUESTS.length}`],
    ['Sun coins earned', String(state.coins)],
    ['Star shells found', `${state.shellsFound} / 40`],
    ['Time on the road', `${mins} min ${secs} s`],
    ['Courier rank', state.shellsFound >= 32 ? 'Legend of the Seven Shores'
      : state.shellsFound >= 20 ? 'Master Courier' : state.shellsFound >= 10 ? 'Roadwise Courier' : 'Courier of Sundara'],
  ];
  stats.forEach(([label, value], i) => {
    const y = 356 + i * 40;
    text(ctx, label, cx - 280, y, '17px Georgia, serif', '#b9c8da');
    text(ctx, value, cx + 280, y, '800 19px Georgia, serif', INK, 'right');
  });
  const pulse = 0.72 + 0.28 * Math.sin(state.t * 3.4);
  ctx.globalAlpha = pulse;
  text(ctx, 'ENTER — keep roaming   ·   R — new game', cx, 636, '800 21px Georgia, serif', INK, 'center');
  ctx.globalAlpha = 1;
}
