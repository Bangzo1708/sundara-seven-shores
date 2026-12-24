// Living things of Sundara: the courier Wren, the townsfolk who wander their
// plazas, the sail-driven wind-carts parked at every landmark, the thorn
// sprites that haunt the wilds, and the forty star shells hidden for explorers.

import { mulberry32, dist } from './rng.js';
import { LANDMARKS, biomeAt, isWaterAt, roadDistance } from './world.js';

export function makePlayer() {
  return {
    x: 880, y: 2972, vx: 0, vy: 0, facing: 1, walkPhase: 0, moving: false,
    swimming: false, hop: 0, hopV: 0, invuln: 0, cloak: '#e4572e', hat: '#f2c14e',
  };
}

// One wind-cart waits at every landmark, so the world can always be crossed
// by vehicle; leave yours anywhere and another shore still has one ready.
export function makeCarts() {
  return LANDMARKS.map((lm, i) => ({
    id: i, x: lm.x + 118, y: lm.y + 86, angle: -0.4 + i * 0.22,
    speed: 0, wheel: 0, home: lm.id, sail: ['#f6ead2', '#ffd166', '#a8dadc', '#ffb4a2'][i % 4],
  }));
}

const TOWNSFOLK = [
  ['port', 'Harbourmaster Bram', '#457b9d', 'The tide brings news and takes away worries.'],
  ['port', 'Fisher Lio', '#2a9d8f', 'Star shells wash up where the foam glitters.'],
  ['port', 'Sailmaker Ana', '#e07a5f', 'A wind-cart sail, patched with love and tar.'],
  ['bramble', 'Herbalist Moss', '#5a7d2a', 'Moonherbs only open their eyes at midnight.'],
  ['bramble', 'Baker Fern', '#bc6c25', 'Brambleberry pies, still warm from the oven!'],
  ['bramble', 'Woodcutter Bram Jr.', '#606c38', 'The thorn sprites hate lamplight, remember that.'],
  ['sunspire', 'Astronomer Vega', '#7f5539', 'The comet returns this week. The charts must be ready.'],
  ['sunspire', 'Lenskeeper Ivo', '#9d4edd', 'From the dome you can see all seven shores.'],
  ['oasis', 'Wellkeeper Qamar', '#e0a458', 'Sweet water under bitter sand. That is Qamar.'],
  ['oasis', 'Spice Trader Zaf', '#c75146', 'Dune spice on flatbread? A feast for kings.'],
  ['frost', 'Ice Fisher Nils', '#457b9d', 'The aurora sings when the ice is thickest.'],
  ['frost', 'Knitter Sanna', '#e5989b', 'Three scarves for the courier, no charge.'],
  ['ember', 'Smith Halla', '#3d405b', 'Frost crystals make the steel remember winter.'],
  ['ember', 'Miner Tov', '#6d6875', 'The mountain breathes slow. We work slower.'],
  ['coral', 'Pearl Diver Mira', '#ff8fab', 'Every pearl is a small moon the sea let go.'],
  ['coral', 'Market Crier Pip', '#ffb703', 'Coral! Pearls! Songs! Everything half price!'],
];

export function makeNpcs() {
  const rng = mulberry32(777);
  return TOWNSFOLK.map(([home, name, cloak, line], i) => {
    const lm = LANDMARKS.find((l) => l.id === home);
    const angle = rng() * Math.PI * 2;
    const radius = 60 + rng() * 150;
    return {
      name, line, home, cloak, hat: ['#f2c14e', '#e8e3d5', '#c75146', '#457b9d'][i % 4],
      x: lm.x + Math.cos(angle) * radius, y: lm.y + Math.sin(angle) * radius * 0.8,
      tx: 0, ty: 0, wait: rng() * 4, walkPhase: rng() * 6, facing: 1, moving: false,
      bubbleUntil: 0,
    };
  });
}

// Thorn sprites: prickly forest spirits that chase couriers and shake coins
// loose. They keep to the wilds, away from plazas and lamplight.
export function makeSprites() {
  const rng = mulberry32(4242);
  const sprites = [];
  let guard = 0;
  while (sprites.length < 26 && guard++ < 4000) {
    const x = 300 + rng() * 4600, y = 300 + rng() * 3200;
    const biome = biomeAt(x, y);
    if (!['forest', 'desert', 'basalt', 'snow'].includes(biome)) continue;
    if (roadDistance(x, y) < 130) continue;
    if (LANDMARKS.some((lm) => dist(x, y, lm.x, lm.y) < 520)) continue;
    sprites.push({
      x, y, homeX: x, homeY: y, phase: rng() * 6.28, speed: 78 + rng() * 40,
      hue: biome === 'desert' ? '#d9a441' : biome === 'snow' ? '#b8d8e8' : biome === 'basalt' ? '#ef6f6c' : '#5a7d2a',
      stun: 0,
    });
  }
  return sprites;
}

// Forty star shells glinting off the beaten path: the explorer's side-quest.
export function makeShells() {
  const rng = mulberry32(90210);
  const shells = [];
  let guard = 0;
  while (shells.length < 40 && guard++ < 6000) {
    const x = 220 + rng() * 4760, y = 220 + rng() * 3360;
    const biome = biomeAt(x, y);
    if (biome === 'ocean' || biome === 'river' || biome === 'lava') continue;
    if (shells.some((s) => dist(x, y, s.x, s.y) < 260)) continue;
    shells.push({ x, y, taken: false, phase: rng() * 6.28 });
  }
  return shells;
}

// Townsfolk stroll between points around their home plaza, pausing to chat.
export function updateNpcs(npcs, dt, t) {
  for (const npc of npcs) {
    const lm = LANDMARKS.find((l) => l.id === npc.home);
    if (npc.wait > 0) { npc.wait -= dt; npc.moving = false; continue; }
    if (!npc.tx || dist(npc.x, npc.y, npc.tx, npc.ty) < 12) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 40 + Math.random() * 190;
      npc.tx = lm.x + Math.cos(angle) * radius;
      npc.ty = lm.y + Math.sin(angle) * radius * 0.8;
      if (isWaterAt(npc.tx, npc.ty)) { npc.tx = lm.x; npc.ty = lm.y; }
      npc.wait = 1.5 + Math.random() * 3.5;
      continue;
    }
    const d = dist(npc.x, npc.y, npc.tx, npc.ty);
    const sp = 52;
    npc.x += ((npc.tx - npc.x) / d) * sp * dt;
    npc.y += ((npc.ty - npc.y) / d) * sp * dt;
    npc.facing = npc.tx >= npc.x ? 1 : -1;
    npc.moving = true;
    npc.walkPhase += dt * 7;
    void t;
  }
}

// Sprites drift around their haunt, then dart at a courier who strays close.
export function updateSprites(sprites, player, dt, t, onCatch) {
  for (const sp of sprites) {
    if (sp.stun > 0) { sp.stun -= dt; continue; }
    const d = dist(sp.x, sp.y, player.x, player.y);
    if (d < 300 && d > 34) {
      sp.x += ((player.x - sp.x) / d) * sp.speed * dt;
      sp.y += ((player.y - sp.y) / d) * sp.speed * dt;
    } else {
      sp.x = sp.homeX + Math.sin(t * 0.5 + sp.phase) * 70;
      sp.y = sp.homeY + Math.cos(t * 0.37 + sp.phase) * 54;
    }
    if (d <= 40 && player.invuln <= 0) onCatch(sp);
  }
}
