// Drawing the world: terrain slice, bridges, the golden route trail, every
// prop and person sorted by depth, weather, and the light of the hour. The
// style is flat colour with soft shadows — readable at a glance, kind to the
// eye at distance, and honest about the map it matches.

import { clamp, dist, mulberry32 } from './rng.js';
import { WORLD, LANDMARKS, landmarkById } from './world.js';
import { questAt, questTargetId } from './quests.js';

export const VIEW = { w: 1280, h: 720 };

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shadow(ctx, x, y, rx, ry, alpha = 0.22) {
  ctx.fillStyle = `rgba(20,32,24,${alpha})`;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function labelPlate(ctx, x, y, text, accent = '#ffd166') {
  ctx.font = '700 17px Georgia, serif';
  const w = ctx.measureText(text).width + 26;
  ctx.fillStyle = 'rgba(24,30,44,0.78)';
  roundRect(ctx, x - w / 2, y - 15, w, 30, 15);
  ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 1.6;
  roundRect(ctx, x - w / 2, y - 15, w, 30, 15);
  ctx.stroke();
  ctx.fillStyle = '#fff7e0';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
}

// ---- People and the wind-cart ---------------------------------------------

export function drawPerson(ctx, x, y, opts) {
  const { cloak, hat, facing = 1, walkPhase = 0, moving = false, carrying = false, hop = 0, scale = 1 } = opts;
  const bob = moving ? Math.abs(Math.sin(walkPhase)) * 3.2 : Math.sin(walkPhase * 0.4) * 0.8;
  const legSwing = moving ? Math.sin(walkPhase) * 7 : 0;
  shadow(ctx, x, y + 4, 15 * scale, 5.5 * scale, 0.28);
  ctx.save();
  ctx.translate(x, y - hop);
  ctx.scale(facing * scale, scale);
  // Boots
  ctx.fillStyle = '#5b3a29';
  roundRect(ctx, -9 + legSwing * 0.6, -8, 8, 9, 3); ctx.fill();
  roundRect(ctx, 2 - legSwing * 0.6, -8, 8, 9, 3); ctx.fill();
  // Cloak body, wider at the hem
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-13, -2 - bob * 0.3);
  ctx.quadraticCurveTo(-14, -30 - bob, -6, -38 - bob);
  ctx.lineTo(7, -38 - bob);
  ctx.quadraticCurveTo(14, -28 - bob, 13, -2 - bob * 0.3);
  ctx.quadraticCurveTo(0, 3, -13, -2 - bob * 0.3);
  ctx.fill();
  // Belt and satchel strap
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(-11, -20 - bob, 22, 4);
  ctx.strokeStyle = '#7f5539'; ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(-8, -36 - bob); ctx.lineTo(9, -16 - bob); ctx.stroke();
  // Parcel on the back when a delivery is aboard
  if (carrying) {
    ctx.fillStyle = '#c98f4e';
    roundRect(ctx, -19, -44 - bob, 17, 15, 3); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-19, -36.5 - bob); ctx.lineTo(-2, -36.5 - bob);
    ctx.moveTo(-10.5, -44 - bob); ctx.lineTo(-10.5, -29 - bob);
    ctx.stroke();
    ctx.fillStyle = '#ef476f';
    ctx.beginPath(); ctx.arc(-10.5, -36.5 - bob, 3, 0, Math.PI * 2); ctx.fill();
  }
  // Arm swinging with the stride
  ctx.strokeStyle = cloak; ctx.lineWidth = 6.5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, -33 - bob);
  ctx.lineTo(13 + legSwing * 0.5, -19 - bob);
  ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(13 + legSwing * 0.5, -18 - bob, 3.6, 0, Math.PI * 2); ctx.fill();
  // Head, hair, wide-brim courier hat with a feather
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(1, -46 - bob, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a2f22';
  ctx.beginPath(); ctx.arc(-2, -48 - bob, 8.6, Math.PI * 0.55, Math.PI * 1.5); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(5.5, -46 - bob, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.ellipse(0, -53 - bob, 16, 4.6, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-9, -53 - bob);
  ctx.quadraticCurveTo(-8, -66 - bob, 1, -66 - bob);
  ctx.quadraticCurveTo(10, -66 - bob, 10, -53 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c75146';
  ctx.fillRect(-9.5, -56 - bob, 19.5, 3.4);
  ctx.strokeStyle = '#2ec4b6'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(8, -62 - bob); ctx.quadraticCurveTo(16, -72 - bob, 15, -80 - bob); ctx.stroke();
  ctx.restore();
}

export function drawCart(ctx, cart, t, driver = null) {
  const { x, y, angle } = cart;
  shadow(ctx, x, y + 10, 52, 14, 0.3);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Wheels with spokes, turning with the road
  for (const wy of [-30, 30]) {
    ctx.save();
    ctx.translate(-6, wy);
    ctx.fillStyle = '#6b4429';
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a9743f';
    ctx.beginPath(); ctx.arc(0, 0, 12.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b4429'; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = cart.wheel + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * -11, Math.sin(a) * -11);
      ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Wooden bed with plank lines and a cargo crate
  ctx.fillStyle = '#9c6b3f';
  roundRect(ctx, -46, -27, 92, 54, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(70,44,22,0.55)'; ctx.lineWidth = 2;
  for (const px of [-28, -10, 8, 26]) { ctx.beginPath(); ctx.moveTo(px, -25); ctx.lineTo(px, 25); ctx.stroke(); }
  ctx.fillStyle = '#c98f4e';
  roundRect(ctx, -42, -20, 30, 26, 4); ctx.fill();
  ctx.strokeStyle = '#8a5a2b';
  ctx.beginPath(); ctx.moveTo(-42, -7); ctx.lineTo(-12, -7); ctx.stroke();
  ctx.fillStyle = '#7f5539';
  roundRect(ctx, 34, -24, 12, 48, 5); ctx.fill(); // bench back
  // Mast and the great sail that drinks the wind
  const billow = Math.sin(t * 2.2 + cart.id) * 4 + Math.min(10, Math.abs(cart.speed) * 0.02);
  ctx.strokeStyle = '#5b3a29'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(4, -96); ctx.stroke();
  ctx.fillStyle = cart.sail;
  ctx.beginPath();
  ctx.moveTo(6, -94);
  ctx.quadraticCurveTo(44 + billow, -62, 8, -22);
  ctx.quadraticCurveTo(22, -58, 6, -94);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,110,60,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(6, -94); ctx.quadraticCurveTo(44 + billow, -62, 8, -22); ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.arc(20 + billow * 0.5, -58, 7, 0, Math.PI * 2); ctx.fill(); // sun emblem
  // Pennant streaming behind
  ctx.fillStyle = '#ef476f';
  ctx.beginPath();
  ctx.moveTo(4, -96);
  ctx.quadraticCurveTo(-16, -92 + Math.sin(t * 6) * 3, -30, -88 + Math.sin(t * 6 + 1) * 4);
  ctx.quadraticCurveTo(-14, -84, 4, -86);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  if (driver) {
    drawPerson(ctx, x + Math.cos(angle) * 26, y + Math.sin(angle) * 26 - 16, {
      ...driver, scale: 0.92, moving: false, walkPhase: t * 2,
    });
  }
}

// ---- Props -----------------------------------------------------------------

function drawTree(ctx, p, t, palette) {
  const s = p.s;
  shadow(ctx, p.x + 8 * s, p.y + 4, 30 * s, 9 * s, 0.2);
  ctx.fillStyle = '#6b4429';
  ctx.fillRect(p.x - 4 * s, p.y - 26 * s, 8 * s, 28 * s);
  const sway = Math.sin(t * 0.9 + p.seed) * 2;
  const blobs = [[0, -62, 34], [-24, -44, 24], [24, -46, 25], [0, -38, 27]];
  blobs.forEach(([bx, by, r], i) => {
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath(); ctx.arc(p.x + (bx + sway) * s, p.y + by * s, r * s, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = 'rgba(255,255,220,0.16)';
  ctx.beginPath(); ctx.arc(p.x + (-10 + sway) * s, p.y - 70 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
}

function drawPine(ctx, p, snowy) {
  const s = p.s;
  shadow(ctx, p.x + 7 * s, p.y + 4, 24 * s, 8 * s, 0.2);
  ctx.fillStyle = '#5b3a29';
  ctx.fillRect(p.x - 3.5 * s, p.y - 18 * s, 7 * s, 20 * s);
  const greens = snowy ? ['#2f5d50', '#37705f', '#407d68'] : ['#2d6a4f', '#35805e', '#40916c'];
  for (let i = 0; i < 3; i++) {
    const w = (40 - i * 9) * s, baseY = p.y - (16 + i * 24) * s, topY = baseY - 38 * s;
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, baseY); ctx.lineTo(p.x + w / 2, baseY); ctx.lineTo(p.x, topY);
    ctx.closePath(); ctx.fill();
    if (snowy) {
      ctx.fillStyle = 'rgba(244,249,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.22, baseY - 22 * s); ctx.lineTo(p.x + w * 0.22, baseY - 22 * s); ctx.lineTo(p.x, topY);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawHouse(ctx, p, nightFactor) {
  const s = p.s, w = 104 * s, h = 74 * s;
  shadow(ctx, p.x + 10, p.y + 6, w * 0.55, 13, 0.24);
  ctx.fillStyle = p.wall || '#f6ead2';
  roundRect(ctx, p.x - w / 2, p.y - h, w, h, 5); ctx.fill();
  ctx.fillStyle = 'rgba(120,84,50,0.35)';
  ctx.fillRect(p.x - w / 2, p.y - 10 * s, w, 10 * s);
  // Roof: a bold trapezoid with a ridge line and chimney
  ctx.fillStyle = p.roof || '#c75146';
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.62, p.y - h + 6 * s);
  ctx.lineTo(p.x - w * 0.3, p.y - h - 40 * s);
  ctx.lineTo(p.x + w * 0.3, p.y - h - 40 * s);
  ctx.lineTo(p.x + w * 0.62, p.y - h + 6 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(p.x - w * 0.3, p.y - h - 40 * s);
  ctx.lineTo(p.x + w * 0.3, p.y - h - 40 * s);
  ctx.lineTo(p.x + w * 0.42, p.y - h - 22 * s);
  ctx.lineTo(p.x - w * 0.42, p.y - h - 22 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8d6e63';
  ctx.fillRect(p.x + w * 0.22, p.y - h - 52 * s, 13 * s, 24 * s);
  // Door and glowing windows
  ctx.fillStyle = '#6b4429';
  roundRect(ctx, p.x - 11 * s, p.y - 40 * s, 22 * s, 40 * s, 9 * s); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(p.x + 6 * s, p.y - 20 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
  for (const wx of [-w * 0.32, w * 0.32]) {
    ctx.fillStyle = nightFactor > 0.35 ? '#ffca6a' : '#9fc7d8';
    roundRect(ctx, p.x + wx - 10 * s, p.y - h + 22 * s, 20 * s, 20 * s, 3); ctx.fill();
    ctx.strokeStyle = '#6b4429'; ctx.lineWidth = 2.4;
    roundRect(ctx, p.x + wx - 10 * s, p.y - h + 22 * s, 20 * s, 20 * s, 3); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x + wx, p.y - h + 22 * s); ctx.lineTo(p.x + wx, p.y - h + 42 * s);
    ctx.stroke();
  }
}

function drawProp(ctx, p, t, nightFactor) {
  const s = p.s || 1;
  switch (p.type) {
    case 'oak': drawTree(ctx, p, t, ['#3e7d3a', '#4c9440', '#5da84e', '#478a3c']); break;
    case 'pine': drawPine(ctx, p, false); break;
    case 'snowPine': drawPine(ctx, p, true); break;
    case 'palm': {
      shadow(ctx, p.x + 14 * s, p.y + 4, 26 * s, 8 * s, 0.18);
      ctx.strokeStyle = '#8a6239'; ctx.lineWidth = 8 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + 8 * s, p.y - 44 * s, p.x + 22 * s, p.y - 72 * s); ctx.stroke();
      ctx.strokeStyle = '#3f9d4e'; ctx.lineWidth = 6 * s;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + p.seed;
        const sway = Math.sin(t * 1.3 + p.seed + i) * 3;
        ctx.beginPath();
        ctx.moveTo(p.x + 22 * s, p.y - 72 * s);
        ctx.quadraticCurveTo(
          p.x + (22 + Math.cos(a) * 30) * s, p.y + (-72 + Math.sin(a) * 14 - 12) * s,
          p.x + (22 + Math.cos(a) * 48) * s, p.y + (-72 + Math.sin(a) * 26 + 10 + sway) * s);
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4429';
      ctx.beginPath(); ctx.arc(p.x + 18 * s, p.y - 66 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x + 27 * s, p.y - 64 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'cactus': {
      shadow(ctx, p.x + 6 * s, p.y + 3, 18 * s, 6 * s, 0.2);
      ctx.fillStyle = '#2f8f5b';
      roundRect(ctx, p.x - 9 * s, p.y - 62 * s, 18 * s, 64 * s, 9 * s); ctx.fill();
      roundRect(ctx, p.x - 26 * s, p.y - 44 * s, 12 * s, 26 * s, 6 * s); ctx.fill();
      roundRect(ctx, p.x - 26 * s, p.y - 26 * s, 18 * s, 10 * s, 5 * s); ctx.fill();
      roundRect(ctx, p.x + 14 * s, p.y - 52 * s, 12 * s, 30 * s, 6 * s); ctx.fill();
      roundRect(ctx, p.x + 8 * s, p.y - 30 * s, 18 * s, 10 * s, 5 * s); ctx.fill();
      ctx.fillStyle = '#ff8fab';
      ctx.beginPath(); ctx.arc(p.x, p.y - 64 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'house': drawHouse(ctx, p, nightFactor); break;
    case 'tent': {
      shadow(ctx, p.x + 8, p.y + 5, 52 * s, 12, 0.22);
      ctx.fillStyle = p.roof || '#e0a458';
      ctx.beginPath();
      ctx.moveTo(p.x - 54 * s, p.y); ctx.lineTo(p.x, p.y - 78 * s); ctx.lineTo(p.x + 54 * s, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 78 * s); ctx.lineTo(p.x + 54 * s, p.y); ctx.lineTo(p.x + 18 * s, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5b3a29';
      ctx.beginPath();
      ctx.moveTo(p.x - 15 * s, p.y); ctx.lineTo(p.x, p.y - 42 * s); ctx.lineTo(p.x + 15 * s, p.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 78 * s); ctx.lineTo(p.x, p.y - 96 * s); ctx.stroke();
      ctx.fillStyle = '#2ec4b6';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 96 * s); ctx.lineTo(p.x + 22 * s, p.y - 90 * s); ctx.lineTo(p.x, p.y - 84 * s);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'stall': {
      shadow(ctx, p.x + 6, p.y + 5, 44 * s, 10, 0.22);
      ctx.fillStyle = '#8a6239';
      ctx.fillRect(p.x - 38 * s, p.y - 30 * s, 76 * s, 30 * s);
      const goods = ['#ef476f', '#ffd166', '#8ac926', '#ff8fab', '#f4845f'];
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = goods[(i + (p.seed | 0)) % goods.length];
        ctx.beginPath(); ctx.arc(p.x + (-28 + i * 14) * s, p.y - 34 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill();
      }
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#fff7e0' : (p.roof || '#c75146');
        ctx.beginPath();
        ctx.moveTo(p.x + (-46 + i * 15.4) * s, p.y - 52 * s);
        ctx.lineTo(p.x + (-38 + i * 15.4) * s, p.y - 78 * s);
        ctx.lineTo(p.x + (-23 + i * 15.4) * s, p.y - 78 * s);
        ctx.lineTo(p.x + (-30 + i * 15.4) * s, p.y - 52 * s);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'crates': {
      shadow(ctx, p.x + 5, p.y + 4, 34 * s, 9, 0.2);
      const boxes = [[-26, -26, 30], [2, -24, 26], [-12, -52, 26]];
      for (const [bx, by, bs] of boxes) {
        ctx.fillStyle = '#c98f4e';
        roundRect(ctx, p.x + bx * s, p.y + by * s, bs * s, bs * s, 3); ctx.fill();
        ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
        roundRect(ctx, p.x + bx * s, p.y + by * s, bs * s, bs * s, 3); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.x + bx * s, p.y + by * s); ctx.lineTo(p.x + (bx + bs) * s, p.y + (by + bs) * s);
        ctx.stroke();
      }
      ctx.fillStyle = '#a9743f';
      ctx.beginPath(); ctx.ellipse(p.x + 30 * s, p.y - 14 * s, 11 * s, 15 * s, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'rock': case 'basaltRock': {
      const base = p.type === 'basaltRock' ? '#4c4453' : p.sandy ? '#c9a876' : '#8d99ae';
      shadow(ctx, p.x + 6 * s, p.y + 3, 26 * s, 8 * s, 0.2);
      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.moveTo(p.x - 28 * s, p.y);
      ctx.lineTo(p.x - 16 * s, p.y - 30 * s);
      ctx.lineTo(p.x + 6 * s, p.y - 40 * s);
      ctx.lineTo(p.x + 26 * s, p.y - 18 * s);
      ctx.lineTo(p.x + 28 * s, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = p.snowy ? 'rgba(244,249,255,0.95)' : 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(p.x - 16 * s, p.y - 30 * s); ctx.lineTo(p.x + 6 * s, p.y - 40 * s); ctx.lineTo(p.x + 14 * s, p.y - 24 * s); ctx.lineTo(p.x - 6 * s, p.y - 18 * s);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'lamp': {
      ctx.strokeStyle = '#4a3b2c'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 58); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 58); ctx.quadraticCurveTo(p.x + 12, p.y - 64, p.x + 16, p.y - 54); ctx.stroke();
      const glow = 0.35 + nightFactor * 0.65;
      ctx.fillStyle = `rgba(255,196,86,${glow})`;
      roundRect(ctx, p.x + 9, p.y - 54, 14, 18, 4); ctx.fill();
      ctx.strokeStyle = '#4a3b2c'; ctx.lineWidth = 2;
      roundRect(ctx, p.x + 9, p.y - 54, 14, 18, 4); ctx.stroke();
      break;
    }
    case 'signpost': {
      ctx.fillStyle = '#6b4429';
      ctx.fillRect(p.x - 3, p.y - 52, 6, 54);
      ctx.fillStyle = '#a9743f';
      roundRect(ctx, p.x - 6, p.y - 66, 86, 22, 5); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x + 80, p.y - 66); ctx.lineTo(p.x + 94, p.y - 55); ctx.lineTo(p.x + 80, p.y - 44);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.font = '700 12.5px Georgia, serif';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(p.label || '', p.x + 2, p.y - 54);
      break;
    }
    case 'flowers': {
      const rng = mulberry32((p.seed * 997) | 0);
      const cols = ['#ff8fab', '#ffd166', '#c77dff', '#ffffff', '#ef476f'];
      for (let i = 0; i < 9; i++) {
        const fx = p.x + (rng() - 0.5) * 64 * s, fy = p.y + (rng() - 0.5) * 26 * s;
        ctx.strokeStyle = '#3e7d3a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 9 * s); ctx.stroke();
        ctx.fillStyle = cols[(rng() * cols.length) | 0];
        for (let petal = 0; petal < 5; petal++) {
          const a = (petal / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 4 * s, fy - 11 * s + Math.sin(a) * 4 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ffb703';
        ctx.beginPath(); ctx.arc(fx, fy - 11 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'bush': case 'dryBush': {
      const cols = p.type === 'bush' ? ['#478a3c', '#5da84e'] : ['#b08954', '#c9a876'];
      shadow(ctx, p.x + 5 * s, p.y + 3, 24 * s, 7 * s, 0.18);
      for (const [bx, by, r] of [[-14, -12, 15], [12, -14, 16], [0, -24, 17]]) {
        ctx.fillStyle = cols[(bx > 0) ? 1 : 0];
        ctx.beginPath(); ctx.arc(p.x + bx * s, p.y + by * s, r * s, 0, Math.PI * 2); ctx.fill();
      }
      if (p.type === 'bush') {
        ctx.fillStyle = '#ef476f';
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.arc(p.x + Math.sin(p.seed + i * 2.4) * 18 * s, p.y - (14 + (i % 3) * 7) * s, 3 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      break;
    }
    case 'grassTuft': {
      ctx.strokeStyle = '#4c9440'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(p.x + i * 5 * s, p.y);
        ctx.quadraticCurveTo(p.x + i * 7 * s, p.y - 14 * s, p.x + (i * 9 + Math.sin(t * 2 + p.seed + i) * 2) * s, p.y - 22 * s);
        ctx.stroke();
      }
      break;
    }
    case 'mushroom': {
      for (const [mx, ms] of [[-10, 0.8], [8, 1.1], [20, 0.6]]) {
        ctx.fillStyle = '#f6ead2';
        ctx.fillRect(p.x + (mx - 3) * s * ms, p.y - 12 * s * ms, 6 * s * ms, 12 * s * ms);
        ctx.fillStyle = '#c75146';
        ctx.beginPath(); ctx.arc(p.x + mx * s * ms, p.y - 12 * s * ms, 11 * s * ms, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#fff7e0';
        ctx.beginPath(); ctx.arc(p.x + (mx - 4) * s * ms, p.y - 17 * s * ms, 2.2 * s, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(p.x + (mx + 4) * s * ms, p.y - 15 * s * ms, 1.8 * s, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'snowman': {
      shadow(ctx, p.x + 5 * s, p.y + 3, 20 * s, 6 * s, 0.18);
      ctx.fillStyle = '#f4f9ff';
      ctx.beginPath(); ctx.arc(p.x, p.y - 14 * s, 17 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y - 40 * s, 12 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ef6f6c';
      ctx.fillRect(p.x - 12 * s, p.y - 33 * s, 24 * s, 6 * s);
      ctx.fillStyle = '#2b2118';
      ctx.beginPath(); ctx.arc(p.x - 4 * s, p.y - 43 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(p.x + 4 * s, p.y - 43 * s, 1.8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f4845f';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 39 * s); ctx.lineTo(p.x + 14 * s, p.y - 37 * s); ctx.lineTo(p.x, p.y - 35 * s);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'shellDecor': {
      ctx.fillStyle = '#ffd6e0';
      ctx.beginPath(); ctx.arc(p.x, p.y, 8 * s, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = '#e5989b'; ctx.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + i * 4 * s, p.y - 8 * s); ctx.stroke();
      }
      break;
    }
    case 'bones': {
      ctx.strokeStyle = '#efe6d0'; ctx.lineWidth = 5 * s; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(p.x + (i - 1.5) * 16 * s, p.y, 17 * s, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke();
      }
      break;
    }
    case 'emberVent': {
      const pulse = 0.6 + 0.4 * Math.sin(t * 3 + p.seed);
      ctx.fillStyle = '#3d3542';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 24 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,${120 + pulse * 60},40,${0.75 * pulse})`;
      ctx.beginPath(); ctx.ellipse(p.x, p.y - 2, 15 * s, 6 * s, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'deadTree': {
      ctx.strokeStyle = '#4a3b32'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(p.x + 4 * s, p.y - 40 * s, p.x - 2 * s, p.y - 68 * s); ctx.stroke();
      ctx.lineWidth = 4 * s;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 44 * s); ctx.lineTo(p.x - 26 * s, p.y - 66 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 54 * s); ctx.lineTo(p.x + 24 * s, p.y - 78 * s); ctx.stroke();
      break;
    }
    default: break;
  }
}

// ---- Landmark structures ---------------------------------------------------

function drawStructure(ctx, p, t, nightFactor, state) {
  const { x, y } = p;
  switch (p.type) {
    case 'lighthouse': {
      shadow(ctx, x + 16, y + 6, 46, 13, 0.26);
      // Striped tower
      for (let i = 0; i < 5; i++) {
        const wTop = 30 - i * 2.6, wBot = 30 - (i - 1) * 2.6;
        const yBot = y - i * 44, yTop = y - (i + 1) * 44;
        ctx.fillStyle = i % 2 ? '#f6ead2' : '#c75146';
        ctx.beginPath();
        ctx.moveTo(x - wBot, yBot); ctx.lineTo(x + wBot, yBot);
        ctx.lineTo(x + wTop, yTop); ctx.lineTo(x - wTop, yTop);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#3d405b';
      roundRect(ctx, x - 24, y - 238, 48, 20, 5); ctx.fill();
      const lampGlow = 0.4 + nightFactor * 0.6;
      ctx.fillStyle = `rgba(255,214,110,${lampGlow})`;
      roundRect(ctx, x - 15, y - 262, 30, 26, 5); ctx.fill();
      ctx.strokeStyle = '#3d405b'; ctx.lineWidth = 3;
      roundRect(ctx, x - 15, y - 262, 30, 26, 5); ctx.stroke();
      ctx.fillStyle = '#c75146';
      ctx.beginPath();
      ctx.moveTo(x - 22, y - 262); ctx.lineTo(x, y - 292); ctx.lineTo(x + 22, y - 262);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5b3a29';
      roundRect(ctx, x - 10, y - 38, 20, 38, 8); ctx.fill();
      // The rotating beam sweeps the harbour at night
      if (nightFactor > 0.25) {
        const a = t * 0.45;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createLinearGradient(x, y - 249, x + Math.cos(a) * 520, y - 249 + Math.sin(a) * 150);
        grad.addColorStop(0, `rgba(255,224,140,${0.34 * nightFactor})`);
        grad.addColorStop(1, 'rgba(255,224,140,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(x, y - 249);
        ctx.lineTo(x + Math.cos(a - 0.09) * 540, y - 249 + Math.sin(a - 0.09) * 170);
        ctx.lineTo(x + Math.cos(a + 0.09) * 540, y - 249 + Math.sin(a + 0.09) * 170);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      break;
    }
    case 'observatory': {
      shadow(ctx, x + 18, y + 8, 92, 20, 0.26);
      ctx.fillStyle = '#e8e3d5';
      roundRect(ctx, x - 78, y - 96, 156, 96, 8); ctx.fill();
      ctx.fillStyle = '#cbbfa5';
      ctx.fillRect(x - 78, y - 16, 156, 16);
      // Arched windows, warm at night
      for (const wx of [-48, 0, 48]) {
        ctx.fillStyle = nightFactor > 0.3 ? '#ffca6a' : '#9fc7d8';
        roundRect(ctx, x + wx - 11, y - 74, 22, 38, 10); ctx.fill();
        ctx.strokeStyle = '#7f5539'; ctx.lineWidth = 2.6;
        roundRect(ctx, x + wx - 11, y - 74, 22, 38, 10); ctx.stroke();
      }
      ctx.fillStyle = '#6b4429';
      roundRect(ctx, x - 14, y - 46, 28, 46, 12); ctx.fill();
      // The great dome and its telescope
      ctx.fillStyle = '#457b9d';
      ctx.beginPath(); ctx.arc(x, y - 96, 66, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(x - 20, y - 128, 34, Math.PI, Math.PI * 1.7); ctx.fill();
      ctx.strokeStyle = '#2f4858'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y - 96, 66, Math.PI, 0); ctx.stroke();
      ctx.save();
      ctx.translate(x + 26, y - 150);
      ctx.rotate(-0.62);
      ctx.fillStyle = '#c98f4e';
      roundRect(ctx, 0, -11, 96, 22, 9); ctx.fill();
      ctx.fillStyle = '#8a5a2b';
      roundRect(ctx, 78, -14, 20, 28, 6); ctx.fill();
      ctx.fillStyle = '#a8dadc';
      ctx.beginPath(); ctx.ellipse(98, 0, 5, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Beacon crystal: dark until the final quest wakes it
      const lit = state && state.questIndex >= 8;
      const pulse = lit ? 0.75 + 0.25 * Math.sin(t * 3) : 0.25;
      ctx.fillStyle = `rgba(255,${190 + pulse * 40},90,${pulse})`;
      ctx.beginPath();
      ctx.moveTo(x, y - 196); ctx.lineTo(x + 13, y - 172); ctx.lineTo(x, y - 150); ctx.lineTo(x - 13, y - 172);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'forge': {
      shadow(ctx, x + 16, y + 8, 96, 20, 0.3);
      ctx.fillStyle = '#5a4a52';
      roundRect(ctx, x - 86, y - 104, 172, 104, 8); ctx.fill();
      ctx.fillStyle = '#3d3542';
      ctx.beginPath();
      ctx.moveTo(x - 100, y - 96); ctx.lineTo(x - 40, y - 150); ctx.lineTo(x + 40, y - 150); ctx.lineTo(x + 100, y - 96);
      ctx.closePath(); ctx.fill();
      // Chimney with ember smoke handled by particles; here the stack itself
      ctx.fillStyle = '#6d5a63';
      ctx.fillRect(x + 48, y - 208, 34, 76);
      ctx.fillStyle = '#3d3542';
      ctx.fillRect(x + 42, y - 216, 46, 14);
      // Furnace mouth glowing with lava light
      const flicker = 0.8 + 0.2 * Math.sin(t * 7) + 0.08 * Math.sin(t * 13);
      const grad = ctx.createRadialGradient(x - 20, y - 34, 6, x - 20, y - 34, 62);
      grad.addColorStop(0, `rgba(255,220,130,${flicker})`);
      grad.addColorStop(0.55, `rgba(244,120,50,${0.85 * flicker})`);
      grad.addColorStop(1, 'rgba(180,50,30,0.9)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x - 20, y - 34, 40, Math.PI, 0); ctx.lineTo(x + 20, y); ctx.lineTo(x - 60, y); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#2e2833'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(x - 20, y - 34, 42, Math.PI, 0); ctx.stroke();
      // Anvil and water barrel outside
      ctx.fillStyle = '#2f4858';
      ctx.fillRect(x + 52, y - 26, 44, 12);
      ctx.fillRect(x + 66, y - 14, 16, 14);
      ctx.beginPath();
      ctx.moveTo(x + 96, y - 26); ctx.lineTo(x + 116, y - 20); ctx.lineTo(x + 96, y - 14);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a6239';
      ctx.beginPath(); ctx.ellipse(x - 104, y - 16, 16, 20, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#52b6d8';
      ctx.beginPath(); ctx.ellipse(x - 104, y - 34, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'windmill': {
      shadow(ctx, x + 14, y + 6, 52, 13, 0.24);
      ctx.fillStyle = '#f2e3c6';
      ctx.beginPath();
      ctx.moveTo(x - 38, y); ctx.lineTo(x - 24, y - 150); ctx.lineTo(x + 24, y - 150); ctx.lineTo(x + 38, y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5a7d2a';
      ctx.beginPath();
      ctx.moveTo(x - 32, y - 148); ctx.lineTo(x, y - 190); ctx.lineTo(x + 32, y - 148);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4429';
      roundRect(ctx, x - 12, y - 44, 24, 44, 10); ctx.fill();
      ctx.fillStyle = nightFactor > 0.3 ? '#ffca6a' : '#9fc7d8';
      roundRect(ctx, x - 9, y - 112, 18, 24, 8); ctx.fill();
      // Four sails turning in the same wind that drives the carts
      ctx.save();
      ctx.translate(x, y - 158);
      ctx.rotate(t * 0.55);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.strokeStyle = '#7f5539'; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -92); ctx.stroke();
        ctx.fillStyle = '#fff7e0';
        ctx.beginPath();
        ctx.moveTo(3, -88); ctx.lineTo(30, -80); ctx.lineTo(28, -34); ctx.lineTo(3, -40);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(160,120,70,0.5)'; ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = '#c75146';
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'fountain': {
      shadow(ctx, x + 8, y + 8, 62, 16, 0.22);
      ctx.fillStyle = '#b8c4ce';
      ctx.beginPath(); ctx.ellipse(x, y, 64, 24, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#52b6d8';
      ctx.beginPath(); ctx.ellipse(x, y - 4, 54, 18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 3; i++) {
        const rr = ((t * 22 + i * 16) % 48);
        ctx.strokeStyle = `rgba(255,255,255,${0.55 - rr / 100})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, y - 4, rr, rr * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#9fb2bf';
      ctx.fillRect(x - 7, y - 58, 14, 54);
      ctx.beginPath(); ctx.ellipse(x, y - 58, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(190,235,255,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x, y - 66);
        ctx.quadraticCurveTo(x + dir * 30, y - 78, x + dir * 44, y - 14);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(x, y - 72, 7, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'oasisPond': {
      const grad = ctx.createRadialGradient(x, y, 10, x, y, 120);
      grad.addColorStop(0, '#7fe0d4');
      grad.addColorStop(0.7, '#2ec4b6');
      grad.addColorStop(1, 'rgba(46,196,182,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(x, y, 128, 52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 2.4;
      for (let i = 0; i < 3; i++) {
        const rr = 26 + ((t * 16 + i * 30) % 84);
        ctx.globalAlpha = clamp(1 - rr / 120, 0, 0.8);
        ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.4, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Lily pads with lotus blooms
      const rng = mulberry32(31);
      for (let i = 0; i < 7; i++) {
        const lx = x + (rng() - 0.5) * 170, ly = y + (rng() - 0.5) * 56;
        ctx.fillStyle = '#2f9e63';
        ctx.beginPath(); ctx.ellipse(lx, ly, 13, 6, rng(), 0, Math.PI * 2); ctx.fill();
        if (i % 3 === 0) {
          ctx.fillStyle = '#ff8fab';
          ctx.beginPath(); ctx.arc(lx, ly - 5, 5, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case 'iceArch': case 'coralArch': {
      const ice = p.type === 'iceArch';
      shadow(ctx, x + 10, y + 6, 76, 14, 0.2);
      ctx.strokeStyle = ice ? '#bfe6f2' : '#ff9e7d';
      ctx.lineWidth = 26; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y, 72, Math.PI, 0); ctx.stroke();
      ctx.strokeStyle = ice ? '#e6f6fd' : '#ffb59d';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(x, y, 72, Math.PI * 1.08, Math.PI * 1.72); ctx.stroke();
      // Hanging crystals or coral branches
      for (let i = 0; i < 7; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        const cx = x + Math.cos(a) * 72, cy = y + Math.sin(a) * 72;
        ctx.fillStyle = ice ? '#dff4fc' : (i % 2 ? '#ef476f' : '#ffd166');
        ctx.beginPath();
        ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx, cy + (ice ? 24 : 16));
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case 'dock': {
      ctx.fillStyle = '#8a6239';
      for (let i = 0; i < 7; i++) ctx.fillRect(x - 110 + i * 4, y - 26 + i * 8, 150, 7);
      ctx.fillStyle = '#6b4429';
      for (const px of [-96, -30, 36]) { ctx.fillRect(x + px, y - 30, 9, 64); }
      // A little fishing boat bobbing at its mooring
      const bob = Math.sin(t * 1.6) * 3;
      ctx.save();
      ctx.translate(x - 70, y + 62 + bob);
      ctx.rotate(Math.sin(t * 1.6) * 0.04);
      ctx.fillStyle = '#c75146';
      ctx.beginPath();
      ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.lineTo(36, 22); ctx.lineTo(-36, 22);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f6ead2';
      ctx.fillRect(-52, -6, 104, 7);
      ctx.strokeStyle = '#6b4429'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -58); ctx.stroke();
      ctx.fillStyle = '#fff7e0';
      ctx.beginPath();
      ctx.moveTo(3, -56); ctx.lineTo(3, -10); ctx.lineTo(36, -10);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    }
    case 'bridge': {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.angle || 0);
      shadow(ctx, 0, 12, 118, 20, 0.25);
      ctx.fillStyle = '#a9743f';
      roundRect(ctx, -118, -34, 236, 68, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,30,0.6)'; ctx.lineWidth = 3;
      for (let px = -104; px <= 104; px += 26) {
        ctx.beginPath(); ctx.moveTo(px, -32); ctx.lineTo(px, 32); ctx.stroke();
      }
      ctx.fillStyle = '#7f5539';
      ctx.fillRect(-118, -40, 236, 9);
      ctx.fillRect(-118, 31, 236, 9);
      for (let px = -110; px <= 110; px += 36) {
        ctx.fillRect(px, -46, 8, 16);
        ctx.fillRect(px, 30, 8, 16);
      }
      ctx.restore();
      break;
    }
    default: drawProp(ctx, p, t, nightFactor); break;
  }
}

const STRUCTURE_TYPES = new Set(['lighthouse', 'observatory', 'forge', 'windmill', 'fountain', 'oasisPond', 'iceArch', 'coralArch', 'dock', 'bridge']);

// ---- The whole scene ---------------------------------------------------------

function drawRouteTrail(ctx, state, cam) {
  const quest = questAt(state.questIndex);
  const targetId = questTargetId(quest, state.carrying);
  if (!targetId) return;
  const target = landmarkById(targetId);
  const p = state.player;
  const d = dist(p.x, p.y, target.x, target.y);
  // Golden breadcrumbs curve from the courier toward the task, so the route
  // is visible in the world itself as well as dashed across the map.
  // Dots every 54 paces for the first stretch of the journey, so the route
  // always reads in the world even when the destination is a shore away.
  const steps = Math.min(16, Math.max(3, Math.floor(d / 54)));
  const bend = Math.sin(state.t * 0.7) * 20;
  const ux = (target.x - p.x) / (d || 1), uy = (target.y - p.y) / (d || 1);
  const nx = -uy, ny = ux;
  for (let i = 1; i <= steps; i++) {
    const f = i / (steps + 2);
    const along = Math.min(d - 30, i * 54);
    const x = p.x + ux * along + nx * Math.sin(f * Math.PI) * bend;
    const y = p.y + uy * along + ny * Math.sin(f * Math.PI) * bend;
    if (x < cam.x - 40 || x > cam.x + VIEW.w + 40 || y < cam.y - 40 || y > cam.y + VIEW.h + 40) continue;
    const pulse = 0.55 + 0.45 * Math.sin(state.t * 4 - i * 0.7);
    ctx.fillStyle = `rgba(255,209,102,${0.55 * pulse + 0.3})`;
    ctx.beginPath(); ctx.arc(x, y, 7.5 - f * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(255,247,224,${0.9 * pulse})`;
    ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  }
  // Beacon pillar and bouncing marker over the destination itself.
  if (target.x > cam.x - 120 && target.x < cam.x + VIEW.w + 120 &&
      target.y > cam.y - 320 && target.y < cam.y + VIEW.h + 120) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const grad = ctx.createLinearGradient(0, target.y - 300, 0, target.y);
    grad.addColorStop(0, 'rgba(255,209,102,0)');
    grad.addColorStop(1, 'rgba(255,209,102,0.4)');
    ctx.fillStyle = grad;
    ctx.fillRect(target.x - 17, target.y - 300, 34, 300);
    ctx.restore();
    const bounce = Math.abs(Math.sin(state.t * 3.2)) * 14;
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(target.x, target.y - 118 - bounce);
    ctx.lineTo(target.x - 17, target.y - 152 - bounce);
    ctx.lineTo(target.x + 17, target.y - 152 - bounce);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a12';
    ctx.font = '900 21px Georgia, serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', target.x, target.y - 141 - bounce);
    labelPlate(ctx, target.x, target.y - 182 - bounce, target.name, target.color);
  }
  // A diamond for the player's own clicked waypoint.
  if (state.waypoint) {
    const w = state.waypoint;
    const bob = Math.sin(state.t * 3) * 5;
    ctx.fillStyle = '#2ec4b6';
    ctx.strokeStyle = '#0b4f4a'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(w.x, w.y - 44 + bob); ctx.lineTo(w.x + 14, w.y - 24 + bob);
    ctx.lineTo(w.x, w.y - 4 + bob); ctx.lineTo(w.x - 14, w.y - 24 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(46,196,182,0.35)';
    ctx.beginPath(); ctx.ellipse(w.x, w.y, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSprite(ctx, sp, t) {
  const hover = Math.sin(t * 3.4 + sp.phase) * 6;
  shadow(ctx, sp.x, sp.y + 16, 18, 6, 0.24);
  ctx.save();
  ctx.translate(sp.x, sp.y - 14 + hover);
  // Thorny body: a spiked ball with a grumpy face
  ctx.fillStyle = sp.hue;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + t * 0.8 + sp.phase;
    const r = i % 2 ? 15 : 24;
    const px = Math.cos(a) * r, py = Math.sin(a) * r * 0.92;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(-6, -8, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff7e0';
  ctx.beginPath(); ctx.arc(-6, -2, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(7, -2, 4.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(-5, -1, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(8, -1, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2b2118'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-11, -10); ctx.lineTo(-2, -6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12, -10); ctx.lineTo(3, -6); ctx.stroke();
  ctx.beginPath(); ctx.arc(1, 9, 5, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.restore();
}

function drawShell(ctx, shell, t) {
  const bob = Math.sin(t * 2.6 + shell.phase) * 4;
  const glow = 0.5 + 0.5 * Math.sin(t * 3.4 + shell.phase);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createRadialGradient(shell.x, shell.y - 16 + bob, 2, shell.x, shell.y - 16 + bob, 40);
  grad.addColorStop(0, `rgba(255,226,150,${0.55 * glow + 0.2})`);
  grad.addColorStop(1, 'rgba(255,226,150,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(shell.x, shell.y - 16 + bob, 40, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // A five-pointed star shell, slowly turning
  ctx.save();
  ctx.translate(shell.x, shell.y - 16 + bob);
  ctx.rotate(Math.sin(t * 1.8 + shell.phase) * 0.35);
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = '#c98f2e'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 7.5 : 16;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  shadow(ctx, shell.x, shell.y + 4, 13, 4.5, 0.2);
}

export function drawScene(ctx, state) {
  const cam = state.camera;
  const t = state.t;
  const night = state.nightFactor;
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // Terrain slice (the pre-painted continent, stretched soft)
  const terr = state.terrain;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(
    terr.canvas,
    cam.x * terr.scale, cam.y * terr.scale, VIEW.w * terr.scale, VIEW.h * terr.scale,
    cam.x, cam.y, VIEW.w, VIEW.h,
  );

  // Animated sparkle on the water
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  const sparkRng = mulberry32(1234);
  for (let i = 0; i < 90; i++) {
    const wx = sparkRng() * WORLD.w, wy = sparkRng() * WORLD.h;
    if (wx < cam.x || wx > cam.x + VIEW.w || wy < cam.y || wy > cam.y + VIEW.h) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.7);
    ctx.globalAlpha = tw * 0.5;
    ctx.beginPath(); ctx.ellipse(wx, wy, 9, 2.4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (const shell of state.shells) {
    if (shell.taken) continue;
    if (shell.x < cam.x - 60 || shell.x > cam.x + VIEW.w + 60 || shell.y < cam.y - 60 || shell.y > cam.y + VIEW.h + 60) continue;
    drawShell(ctx, shell, t);
  }

  // Depth-sorted drawables: props, people, carts and sprites share one list
  // so the courier walks behind roofs and in front of fences correctly.
  const drawables = [];
  for (const p of state.props) {
    if (p.x < cam.x - 180 || p.x > cam.x + VIEW.w + 180 || p.y < cam.y - 240 || p.y > cam.y + VIEW.h + 140) continue;
    drawables.push({ y: p.y, draw: () => (STRUCTURE_TYPES.has(p.type) ? drawStructure(ctx, p, t, night, state) : drawProp(ctx, p, t, night)) });
  }
  for (const npc of state.npcs) {
    if (npc.x < cam.x - 80 || npc.x > cam.x + VIEW.w + 80 || npc.y < cam.y - 120 || npc.y > cam.y + VIEW.h + 80) continue;
    drawables.push({
      y: npc.y,
      draw: () => {
        drawPerson(ctx, npc.x, npc.y, npc);
        if (dist(npc.x, npc.y, state.player.x, state.player.y) < 330 || state.shot) {
          ctx.font = '700 12.5px Georgia, serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const w = ctx.measureText(npc.name).width + 16;
          ctx.fillStyle = 'rgba(24,30,44,0.62)';
          roundRect(ctx, npc.x - w / 2, npc.y - 102, w, 20, 10); ctx.fill();
          ctx.fillStyle = '#fff7e0';
          ctx.fillText(npc.name, npc.x, npc.y - 91);
        }
        if (t < npc.bubbleUntil) {
          ctx.font = '600 14px Georgia, serif';
          const words = npc.line.split(' ');
          const lines = [''];
          for (const word of words) {
            if ((lines[lines.length - 1] + ' ' + word).length > 30) lines.push(word);
            else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + word).trim();
          }
          const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 24;
          const h = lines.length * 19 + 16;
          ctx.fillStyle = 'rgba(255,250,238,0.96)';
          roundRect(ctx, npc.x - w / 2, npc.y - 118 - h, w, h, 12); ctx.fill();
          ctx.beginPath();
          ctx.moveTo(npc.x - 8, npc.y - 118); ctx.lineTo(npc.x + 8, npc.y - 118); ctx.lineTo(npc.x, npc.y - 104);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#3a2e22';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          lines.forEach((line, i) => ctx.fillText(line, npc.x, npc.y - 118 - h + 18 + i * 19));
        }
      },
    });
  }
  for (const cart of state.carts) {
    if (cart.x < cam.x - 160 || cart.x > cam.x + VIEW.w + 160 || cart.y < cam.y - 200 || cart.y > cam.y + VIEW.h + 120) continue;
    const isRidden = state.riding === cart;
    drawables.push({
      y: cart.y + 6,
      draw: () => drawCart(ctx, cart, t, isRidden ? { ...state.player, carrying: state.carrying } : null),
    });
  }
  for (const sp of state.sprites) {
    if (sp.x < cam.x - 80 || sp.x > cam.x + VIEW.w + 80 || sp.y < cam.y - 100 || sp.y > cam.y + VIEW.h + 80) continue;
    drawables.push({ y: sp.y, draw: () => drawSprite(ctx, sp, t) });
  }
  if (!state.riding) {
    const p = state.player;
    drawables.push({
      y: p.y + 2,
      draw: () => {
        if (p.invuln > 0 && Math.floor(t * 14) % 2 === 0) ctx.globalAlpha = 0.45;
        drawPerson(ctx, p.x, p.y, { ...p, carrying: state.carrying, scale: 1.12 });
        ctx.globalAlpha = 1;
        if (p.swimming) {
          ctx.strokeStyle = 'rgba(220,245,255,0.8)'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.ellipse(p.x, p.y - 6, 26 + Math.sin(t * 5) * 4, 9, 0, 0, Math.PI * 2); ctx.stroke();
        }
      },
    });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // The golden route rides above the scenery so it never hides behind a roof
  drawRouteTrail(ctx, state, cam);

  // Nearby landmark name plates pull the eye forward
  for (const lm of LANDMARKS) {
    const d = dist(lm.x, lm.y, state.player.x, state.player.y);
    if (d < 780 && lm.x > cam.x - 160 && lm.x < cam.x + VIEW.w + 160 && lm.y > cam.y - 160 && lm.y < cam.y + VIEW.h + 160) {
      const quest = questAt(state.questIndex);
      const isTarget = questTargetId(quest, state.carrying) === lm.id;
      const bannerShowsIt = state.banner && state.banner.text === lm.name && state.t < state.banner.until;
      if (!isTarget && !bannerShowsIt) labelPlate(ctx, lm.x, lm.y - 168, lm.name, lm.color);
    }
  }

  // Particles: dust, splashes, sparkles, chimney smoke
  for (const pt of state.particles) {
    const f = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.globalAlpha = f * (pt.alpha ?? 0.8);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (pt.grow ? (1.6 - f) : 1), 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // ---- Screen-space light and weather ----
  if (night > 0.02) {
    ctx.fillStyle = `rgba(16,24,58,${night * 0.52})`;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // Warm pools of lamplight around the courier and nearby lamps
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const px = state.player.x - cam.x, py = state.player.y - cam.y;
    const halo = ctx.createRadialGradient(px, py - 30, 10, px, py - 30, 300);
    halo.addColorStop(0, `rgba(255,196,100,${0.34 * night})`);
    halo.addColorStop(1, 'rgba(255,196,100,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(px - 300, py - 330, 600, 600);
    for (const p of state.props) {
      if (p.type !== 'lamp') continue;
      const lx = p.x - cam.x + 16, ly = p.y - cam.y - 45;
      if (lx < -160 || lx > VIEW.w + 160 || ly < -160 || ly > VIEW.h + 160) continue;
      const g = ctx.createRadialGradient(lx, ly, 4, lx, ly, 130);
      g.addColorStop(0, `rgba(255,196,100,${0.4 * night})`);
      g.addColorStop(1, 'rgba(255,196,100,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lx - 130, ly - 130, 260, 260);
    }
    ctx.restore();
    // Stars and the northern aurora
    const starRng = mulberry32(555);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 130; i++) {
      const sx = starRng() * VIEW.w, sy = starRng() * VIEW.h * 0.62;
      ctx.globalAlpha = night * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i)));
      ctx.beginPath(); ctx.arc(sx, sy, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (state.player.y < 1500) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let band = 0; band < 3; band++) {
        ctx.beginPath();
        for (let x = 0; x <= VIEW.w; x += 32) {
          const y = 60 + band * 44 + Math.sin(x * 0.006 + t * 0.6 + band * 1.7) * 34;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let x = VIEW.w; x >= 0; x -= 32) {
          const y = 150 + band * 44 + Math.sin(x * 0.006 + t * 0.6 + band * 1.7) * 34;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(${80 + band * 40},255,${190 - band * 30},${0.3 * night})`;
        ctx.fill();
      }
      ctx.restore();
    }
  }
  // Sunset warmth on the horizon hours
  if (state.sunsetFactor > 0.02) {
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    grad.addColorStop(0, `rgba(255,140,70,${0.16 * state.sunsetFactor})`);
    grad.addColorStop(1, `rgba(190,70,90,${0.12 * state.sunsetFactor})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  // Drifting cloud shadows
  ctx.fillStyle = 'rgba(30,44,60,0.13)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 1730 + t * 26) % (WORLD.w + 900)) - 450 - cam.x;
    const cy = ((i * 977) % WORLD.h) - cam.y;
    if (cx < -420 || cx > VIEW.w + 420 || cy < -220 || cy > VIEW.h + 220) continue;
    ctx.beginPath(); ctx.ellipse(cx, cy, 300, 96, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 150, cy + 40, 200, 70, 0.2, 0, Math.PI * 2); ctx.fill();
  }
  // Rain
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(190,220,245,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const rainRng = mulberry32(88);
    for (let i = 0; i < 170; i++) {
      const rx = (rainRng() * (VIEW.w + 200) + t * 260) % (VIEW.w + 200) - 100;
      const ry = (rainRng() * VIEW.h + t * 720) % VIEW.h;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 24);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(70,90,120,0.14)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  }
  // Gentle vignette to frame the distance
  const vig = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.52, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.98);
  vig.addColorStop(0, 'rgba(10,16,28,0)');
  vig.addColorStop(1, 'rgba(10,16,28,0.3)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}
