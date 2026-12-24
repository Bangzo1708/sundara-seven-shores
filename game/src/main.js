// Sundara — Courier of the Seven Shores. The glue: game state, keyboard and
// mouse input, the update loop (walking, riding, swimming, quests, weather,
// the turning day), saving, and the deterministic screenshot poses.

import { clamp, dist, lerp } from './rng.js';
import {
  WORLD, LANDMARKS, landmarkById, buildTerrainCanvas, generateProps,
  biomeAt, isWaterAt, roadDistance, regionNameAt,
} from './world.js';
import { makePlayer, makeCarts, makeNpcs, makeSprites, makeShells, updateNpcs, updateSprites } from './entities.js';
import { QUESTS, QUEST_LINES, questAt, questTargetId } from './quests.js';
import { drawScene, VIEW } from './render.js';
import { drawHud, drawMapOverlay, drawTitle, drawWin, MINIMAP } from './hud.js';
import { Sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sfx = new Sfx();
const SAVE_KEY = 'sundara-save-v1';

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const state = {
  mode: 'title', // title | play | win
  t: 0,
  dayT: 0.34, // fraction of the day; 0.5 is noon
  nightFactor: 0,
  sunsetFactor: 0,
  weather: 'clear',
  weatherTimer: 70,
  terrain: buildTerrainCanvas(),
  props: [],
  colliders: [],
  player: makePlayer(),
  carts: makeCarts(),
  npcs: makeNpcs(),
  sprites: makeSprites(),
  shells: makeShells(),
  riding: null,
  camera: { x: 240, y: 2590 },
  questIndex: 0,
  carrying: false,
  coins: 24,
  shellsFound: 0,
  health: 5,
  stamina: 100,
  energy: 100,
  elapsed: 0,
  waypoint: null,
  prompt: null,
  toast: null,
  banner: null,
  region: '',
  particles: [],
  mapOpen: false,
  hasSave: false,
  shot: SHOT,
  compassHeading: 0,
};
const generated = generateProps();
state.props = generated.props;
state.colliders = generated.colliders;

const keys = new Set();
let interactQueued = false;

function toast(text, seconds = 3.6) {
  state.toast = { text, until: state.t + seconds };
  if (statusEl) statusEl.textContent = text;
}

function banner(text) {
  state.banner = { text, until: state.t + 3.2 };
}

function burst(x, y, color, count = 16, speed = 130, r = 4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 46,
      life: 0.7 + Math.random() * 0.5, maxLife: 1.1, color, r: r * (0.6 + Math.random() * 0.8),
      alpha: 0.9, gravity: 210,
    });
  }
}

function saveGame() {
  if (SHOT) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      questIndex: state.questIndex, carrying: state.carrying, coins: state.coins,
      shellsFound: state.shellsFound,
      takenShells: state.shells.map((s, i) => (s.taken ? i : -1)).filter((i) => i >= 0),
      x: state.player.x, y: state.player.y, elapsed: state.elapsed,
    }));
  } catch { /* private mode: play on without saving */ }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    state.questIndex = clamp(data.questIndex | 0, 0, QUESTS.length);
    state.carrying = !!data.carrying;
    state.coins = data.coins | 0;
    state.shellsFound = data.shellsFound | 0;
    (data.takenShells || []).forEach((i) => { if (state.shells[i]) state.shells[i].taken = true; });
    if (Number.isFinite(data.x)) { state.player.x = data.x; state.player.y = data.y; }
    state.elapsed = data.elapsed || 0;
    return state.questIndex > 0 || state.carrying || state.shellsFound > 0;
  } catch { return false; }
}

function resetGame() {
  state.questIndex = 0;
  state.carrying = false;
  state.coins = 24;
  state.shellsFound = 0;
  state.health = 5;
  state.stamina = 100;
  state.energy = 100;
  state.elapsed = 0;
  state.riding = null;
  state.waypoint = null;
  state.player = makePlayer();
  state.carts = makeCarts();
  state.shells = makeShells();
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

// ---- Input -------------------------------------------------------------------

addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  sfx.ensure();
  if (e.repeat) return;
  keys.add(key);
  if (key === 'enter' && state.mode === 'title') startPlay();
  else if (key === 'enter' && state.mode === 'win') { state.mode = 'play'; }
  else if (key === 'r' && state.mode === 'win') { resetGame(); state.mode = 'play'; banner('Port Lumen'); }
  else if (key === 'm' && state.mode === 'play') { state.mapOpen = !state.mapOpen; sfx.click(); }
  else if (key === 'escape') state.mapOpen = false;
  else if (key === 'n') { sfx.muted = !sfx.muted; toast(sfx.muted ? 'Sound off' : 'Sound on', 1.6); }
  else if (key === 'e') interactQueued = true;
  else if (key === ' ' && state.mode === 'play' && !state.riding && state.player.hop === 0) {
    state.player.hopV = 300;
    sfx.tone(520, 0.12, 'sine', 0.07, 760);
  }
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointerdown', (e) => {
  sfx.ensure();
  if (state.mode === 'title') { startPlay(); return; }
  if (state.mode !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const sx = ((e.clientX - rect.left) / rect.width) * VIEW.w;
  const sy = ((e.clientY - rect.top) / rect.height) * VIEW.h;
  if (e.button === 2) { state.waypoint = null; return; }
  // Clicking the minimap drops a waypoint anywhere on the continent.
  if (sx >= MINIMAP.x && sx <= MINIMAP.x + MINIMAP.w && sy >= MINIMAP.y && sy <= MINIMAP.y + MINIMAP.h) {
    state.waypoint = {
      x: ((sx - MINIMAP.x) / MINIMAP.w) * WORLD.w,
      y: ((sy - MINIMAP.y) / MINIMAP.h) * WORLD.h,
    };
  } else if (!state.mapOpen) {
    state.waypoint = { x: state.camera.x + sx, y: state.camera.y + sy };
  }
  sfx.click();
  toast('Waypoint set — follow the teal diamond', 2.2);
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function startPlay() {
  state.mode = 'play';
  sfx.ensure();
  sfx.questDone();
  const quest = questAt(state.questIndex);
  banner(regionNameAt(state.player.x, state.player.y));
  if (quest) toast(state.carrying ? `Deliver the ${quest.item}` : `Task: ${quest.title}`, 4.2);
}

// ---- Interaction: parcels, carts, townsfolk ---------------------------------

function nearestInteractable() {
  const p = state.player;
  const quest = questAt(state.questIndex);
  if (state.riding) return { kind: 'dismount', label: 'E — step down from the wind-cart' };
  if (quest) {
    const target = landmarkById(questTargetId(quest, state.carrying));
    if (dist(p.x, p.y, target.x, target.y) < 130) {
      return state.carrying
        ? { kind: 'deliver', label: `E — deliver the ${quest.item}` }
        : { kind: 'collect', label: `E — collect the ${quest.item}` };
    }
  }
  for (const cart of state.carts) {
    if (dist(p.x, p.y, cart.x, cart.y) < 96) return { kind: 'ride', cart, label: 'E — ride the wind-cart' };
  }
  for (const npc of state.npcs) {
    if (dist(p.x, p.y, npc.x, npc.y) < 86) return { kind: 'talk', npc, label: `E — talk to ${npc.name}` };
  }
  return null;
}

function doInteract(action) {
  const quest = questAt(state.questIndex);
  if (action.kind === 'collect' && quest) {
    state.carrying = true;
    const giver = landmarkById(quest.from);
    burst(giver.x, giver.y - 60, '#ffd166', 22, 150, 4.5);
    toast(`Collected: ${quest.item}. ${QUEST_LINES[quest.id][0]}`, 5);
    sfx.pickup();
    saveGame();
  } else if (action.kind === 'deliver' && quest) {
    state.carrying = false;
    state.questIndex += 1;
    state.coins += quest.reward;
    state.health = 5;
    state.energy = 100;
    const receiver = landmarkById(quest.to);
    burst(receiver.x, receiver.y - 70, '#ffd166', 34, 200, 5);
    burst(receiver.x, receiver.y - 70, '#8ac926', 20, 160, 4);
    toast(`Delivered! +${quest.reward} sun coins. ${QUEST_LINES[quest.id][1]}`, 5.5);
    sfx.questDone();
    sfx.coin();
    if (state.questIndex >= QUESTS.length) {
      state.mode = 'win';
      sfx.fanfare();
      for (let i = 0; i < 5; i++) {
        burst(state.player.x + (i - 2) * 130, state.player.y - 190 - (i % 2) * 70,
          ['#ffd166', '#ef476f', '#2ec4b6', '#8ac926', '#ff8fab'][i], 30, 190, 5);
      }
    }
    saveGame();
  } else if (action.kind === 'ride') {
    state.riding = action.cart;
    state.player.x = action.cart.x;
    state.player.y = action.cart.y;
    toast('Aboard the wind-cart! W/S drive, A/D steer, E to step down.', 3.4);
    sfx.cartBell();
  } else if (action.kind === 'dismount') {
    const cart = state.riding;
    state.riding = null;
    cart.speed = 0;
    state.player.x = cart.x + Math.cos(cart.angle + Math.PI / 2) * 58;
    state.player.y = cart.y + Math.sin(cart.angle + Math.PI / 2) * 58;
    sfx.click();
  } else if (action.kind === 'talk') {
    action.npc.bubbleUntil = state.t + 4.6;
    action.npc.wait = 4.6;
    action.npc.facing = state.player.x >= action.npc.x ? 1 : -1;
    sfx.tone(740, 0.1, 'sine', 0.06, 920);
  }
}

// ---- Movement and world simulation -------------------------------------------

function collide(x, y, radius) {
  // Push a circle out of every solid prop it overlaps; cheap because only
  // nearby colliders matter and the list is a few hundred entries.
  let px = x, py = y;
  for (const c of state.colliders) {
    const dx = px - c.x, dy = py - c.y;
    const d2 = dx * dx + dy * dy;
    const min = radius + c.r;
    if (d2 > min * min || d2 === 0) continue;
    const d = Math.sqrt(d2);
    px = c.x + (dx / d) * min;
    py = c.y + (dy / d) * min;
  }
  return [clamp(px, 40, WORLD.w - 40), clamp(py, 40, WORLD.h - 40)];
}

function updatePlayer(dt) {
  const p = state.player;
  const left = keys.has('a') || keys.has('arrowleft');
  const right = keys.has('d') || keys.has('arrowright');
  const up = keys.has('w') || keys.has('arrowup');
  const down = keys.has('s') || keys.has('arrowdown');

  if (state.riding) {
    const cart = state.riding;
    const throttle = (up ? 1 : 0) - (down ? 0.55 : 0);
    const steer = (right ? 1 : 0) - (left ? 1 : 0);
    const biome = biomeAt(cart.x, cart.y);
    const inWater = biome === 'ocean' || biome === 'river';
    const topSpeed = inWater ? 120 : roadDistance(cart.x, cart.y) < 46 ? 560 : 400;
    const energyFactor = state.energy > 1 ? 1 : 0.35;
    cart.speed += throttle * 340 * energyFactor * dt;
    cart.speed -= cart.speed * (throttle === 0 ? 0.9 : 0.35) * dt;
    cart.speed = clamp(cart.speed, -170, topSpeed * energyFactor);
    cart.angle += steer * 1.9 * dt * clamp(Math.abs(cart.speed) / 220, 0, 1) * (cart.speed < 0 ? -1 : 1);
    cart.x += Math.cos(cart.angle) * cart.speed * dt;
    cart.y += Math.sin(cart.angle) * cart.speed * dt;
    [cart.x, cart.y] = collide(cart.x, cart.y, 30);
    cart.wheel += (cart.speed * dt) / 17;
    p.x = cart.x; p.y = cart.y;
    p.vx = Math.cos(cart.angle) * cart.speed;
    p.vy = Math.sin(cart.angle) * cart.speed;
    p.facing = Math.cos(cart.angle) >= 0 ? 1 : -1;
    p.moving = Math.abs(cart.speed) > 24;
    p.swimming = inWater;
    if (Math.abs(cart.speed) > 60) {
      state.energy = clamp(state.energy - dt * 1.15, 0, 100);
      if (Math.random() < dt * 22) {
        state.particles.push({
          x: cart.x - Math.cos(cart.angle) * 44 + (Math.random() - 0.5) * 30,
          y: cart.y - Math.sin(cart.angle) * 44 + 14,
          vx: -p.vx * 0.12, vy: -18 - Math.random() * 22,
          life: 0.8, maxLife: 0.8, color: inWater ? '#cfeef8' : '#e4cf9e',
          r: 5 + Math.random() * 6, alpha: 0.55, grow: true,
        });
      }
    }
    state.stamina = clamp(state.stamina + dt * 9, 0, 100);
    return;
  }

  let mx = (right ? 1 : 0) - (left ? 1 : 0);
  let my = (down ? 1 : 0) - (up ? 1 : 0);
  const len = Math.hypot(mx, my) || 1;
  mx /= len; my /= len;
  const biome = biomeAt(p.x, p.y);
  p.swimming = biome === 'ocean' || biome === 'river';
  const sprinting = (keys.has('shift')) && state.stamina > 1 && !p.swimming;
  let speed = p.swimming ? 118 : sprinting ? 352 : 232;
  if (biome === 'snow' || biome === 'desert') speed *= 0.88;
  if (roadDistance(p.x, p.y) < 44) speed *= 1.12;
  p.vx = mx * speed * (mx || my ? 1 : 0);
  p.vy = my * speed * (mx || my ? 1 : 0);
  p.moving = !!(mx || my);
  if (mx) p.facing = mx > 0 ? 1 : -1;
  if (p.moving) {
    p.walkPhase += dt * (sprinting ? 13 : 9.5);
    if (sprinting) state.stamina = clamp(state.stamina - dt * 17, 0, 100);
    if (p.swimming && Math.random() < dt * 9) {
      state.particles.push({
        x: p.x + (Math.random() - 0.5) * 34, y: p.y + 2,
        vx: 0, vy: -26, life: 0.55, maxLife: 0.55, color: '#dff4fc', r: 4, alpha: 0.8,
      });
    }
  }
  if (!sprinting) state.stamina = clamp(state.stamina + dt * 13, 0, 100);
  const nx = p.x + p.vx * dt;
  const ny = p.y + p.vy * dt;
  [p.x, p.y] = p.swimming ? [clamp(nx, 40, WORLD.w - 40), clamp(ny, 40, WORLD.h - 40)] : collide(nx, ny, 17);

  // Hop physics
  if (p.hopV !== 0 || p.hop > 0) {
    p.hop += p.hopV * dt;
    p.hopV -= 980 * dt;
    if (p.hop <= 0) { p.hop = 0; p.hopV = 0; }
  }
}

function updateWorld(dt) {
  const p = state.player;
  p.invuln = Math.max(0, p.invuln - dt);
  updateNpcs(state.npcs, dt, state.t);
  updateSprites(state.sprites, p, dt, state.t, (sprite) => {
    if (state.riding) { sprite.stun = 2.4; burst(sprite.x, sprite.y - 16, '#cfe8b8', 14, 150, 4); return; }
    p.invuln = 1.6;
    sprite.stun = 2.4;
    const lost = Math.min(state.coins, 6);
    state.coins -= lost;
    state.health -= 1;
    burst(p.x, p.y - 40, '#ef476f', 18, 170, 4.5);
    sfx.hurt();
    if (state.health <= 0) {
      const quest = questAt(state.questIndex);
      const home = landmarkById(quest ? questTargetId(quest, state.carrying) : 'port');
      p.x = home.x; p.y = home.y + 90;
      state.health = 5;
      toast('The thorn sprites got the better of you. You wake at ' + home.name + '.', 4.5);
    } else {
      toast(`A thorn sprite shook ${lost} coins loose!`, 2.8);
    }
    saveGame();
  });

  // Star shells
  for (const shell of state.shells) {
    if (shell.taken) continue;
    if (dist(p.x, p.y, shell.x, shell.y) < (state.riding ? 58 : 42)) {
      shell.taken = true;
      state.shellsFound += 1;
      state.coins += 5;
      burst(shell.x, shell.y - 18, '#ffd166', 20, 150, 4.5);
      toast(`Star shell found! ${state.shellsFound} of 40 · +5 sun coins`, 3);
      sfx.shell();
      saveGame();
    }
  }

  // Landmark services: rest restores health and cart energy
  for (const lm of LANDMARKS) {
    if (dist(p.x, p.y, lm.x, lm.y) < 300) {
      state.energy = clamp(state.energy + dt * 7, 0, 100);
      if (state.health < 5 && Math.random() < dt * 0.25) state.health += 1;
    }
  }

  // Region banner
  const region = regionNameAt(p.x, p.y);
  if (region !== state.region) {
    if (state.region && state.mode === 'play') banner(region);
    state.region = region;
  }

  // Chimney and forge smoke, drifting with the wind
  if (Math.random() < dt * 7) {
    const sources = state.props.filter((pr) => pr.type === 'forge' || pr.type === 'house');
    const src = sources[(Math.random() * sources.length) | 0];
    if (src && dist(src.x, src.y, p.x, p.y) < 900) {
      state.particles.push({
        x: src.x + (src.type === 'forge' ? 65 : 30), y: src.y - (src.type === 'forge' ? 222 : 108),
        vx: 16 + Math.random() * 12, vy: -34 - Math.random() * 18,
        life: 2.6, maxLife: 2.6, color: '#cfd6dd', r: 7 + Math.random() * 7, alpha: 0.4, grow: true,
      });
    }
  }

  // Particles
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += (pt.vx || 0) * dt;
    pt.y += (pt.vy || 0) * dt;
    if (pt.gravity) pt.vy += pt.gravity * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);

  // The turning day and passing weather
  state.dayT = (state.dayT + dt / 300) % 1;
  const sun = Math.sin((state.dayT - 0.25) * Math.PI * 2); // -1 midnight, 1 noon
  state.nightFactor = clamp(-sun * 1.6 + 0.12, 0, 1);
  state.sunsetFactor = clamp(1 - Math.abs(sun) * 2.6, 0, 1) * (state.dayT > 0.5 ? 1 : 0.55);
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    state.weatherTimer = 65 + Math.random() * 70;
    state.weather = Math.random() < 0.3 ? 'rain' : 'clear';
    if (state.weather === 'rain') toast('Rain rolls in over Sundara…', 2.6);
  }
  sfx.ambient(dt, 1 - state.nightFactor);
}

// ---- Camera, frame loop, screenshot poses ------------------------------------

function updateCamera(dt) {
  const p = state.player;
  const lookX = clamp(p.vx * 0.32, -150, 150);
  const lookY = clamp(p.vy * 0.3, -110, 110);
  const targetX = clamp(p.x + lookX - VIEW.w / 2, 0, WORLD.w - VIEW.w);
  const targetY = clamp(p.y + lookY - VIEW.h / 2, 0, WORLD.h - VIEW.h);
  const ease = state.shot ? 1 : 1 - Math.exp(-dt * 4.2);
  state.camera.x = lerp(state.camera.x, targetX, ease);
  state.camera.y = lerp(state.camera.y, targetY, ease);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - (frame.last || now)) / 1000, 0, 0.05);
  frame.last = now;
  if (!state.shot) state.t += dt;
  else state.t += dt; // poses keep their gentle animation; layout is fixed

  if (state.mode === 'play' && !state.mapOpen && !state.shot) {
    state.elapsed += dt;
    updatePlayer(dt);
    updateWorld(dt);
    const action = nearestInteractable();
    state.prompt = action ? action.label : null;
    if (interactQueued && action) doInteract(action);
  } else if ((state.mode === 'title' || state.mode === 'win') && !state.shot) {
    updateNpcs(state.npcs, dt, state.t);
    for (const pt of state.particles) {
      pt.life -= dt;
      pt.x += (pt.vx || 0) * dt;
      pt.y += (pt.vy || 0) * dt;
      if (pt.gravity) pt.vy += pt.gravity * dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
  }
  interactQueued = false;
  updateCamera(dt);

  drawScene(ctx, state);
  if ((state.mode === 'play' || state.mode === 'win') && !state.mapOpen) drawHud(ctx, state);
  if (state.mapOpen && state.mode === 'play') drawMapOverlay(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'win') drawWin(ctx, state);
  if (state.shot) window.__shotReady = true;
}

// Deterministic poses for the entry screenshots: real game states, arranged
// so each frame shows a different shore, hour and system of the game.
function applyShotPose(name) {
  state.mode = 'play';
  state.t = 12.4;
  const p = state.player;
  const cartAt = (id) => state.carts.find((c) => c.home === id);
  if (name === 'cover') {
    // Morning at Port Lumen: courier with parcel beside the wind-cart,
    // lighthouse and harbour behind, route dashed to Bramblewood.
    state.dayT = 0.36;
    state.questIndex = 0;
    state.carrying = true;
    state.coins = 128;
    state.shellsFound = 9;
    state.shells.slice(0, 9).forEach((s) => { s.taken = true; });
    p.x = 936; p.y = 3024; p.facing = 1; p.walkPhase = 2.1;
    const cart = cartAt('port');
    cart.x = 1116; cart.y = 3106; cart.angle = -0.18; cart.speed = 0;
    state.banner = { text: 'Port Lumen', until: state.t + 99 };
    state.toast = { text: 'Deliver the Crate of Lamp Oil to Bramblewood', until: state.t + 99 };
    state.prompt = 'E — ride the wind-cart';
    const ana = state.npcs.find((n) => n.name === 'Sailmaker Ana');
    if (ana) { ana.x = 826; ana.y = 3046; }
    const bram = state.npcs.find((n) => n.name === 'Harbourmaster Bram');
    if (bram) { bram.x = 664; bram.y = 3070; }
    const lio = state.npcs.find((n) => n.name === 'Fisher Lio');
    if (lio) { lio.x = 760; lio.y = 2846; }
  } else if (name === 'map') {
    // The full map from Sunspire, route dashed north to Frosthaven.
    state.dayT = 0.42;
    state.questIndex = 2;
    state.carrying = true;
    state.coins = 286;
    state.shellsFound = 17;
    state.shells.slice(0, 17).forEach((s) => { s.taken = true; });
    p.x = 2520; p.y = 1968; p.facing = 1;
    state.mapOpen = true;
  } else if (name === 'desert') {
    // Golden hour, driving the wind-cart out of the Oasis of Qamar.
    state.dayT = 0.715;
    state.questIndex = 5;
    state.carrying = true;
    state.coins = 402;
    state.shellsFound = 24;
    state.shells.slice(0, 24).forEach((s) => { s.taken = true; });
    const cart = cartAt('oasis');
    cart.x = 4046; cart.y = 2548; cart.angle = 1.12; cart.speed = 430; cart.wheel = 2.2;
    state.riding = cart;
    p.x = cart.x; p.y = cart.y; p.facing = 1;
    state.energy = 72;
    state.banner = { text: 'Oasis of Qamar', until: state.t + 99 };
    state.prompt = 'E — step down from the wind-cart';
    const zaf = state.npcs.find((n) => n.name === 'Spice Trader Zaf');
    if (zaf) { zaf.x = 3936; zaf.y = 2330; }
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        x: cart.x - Math.cos(cart.angle) * (56 + i * 14) + Math.sin(i * 1.3) * 12,
        y: cart.y - Math.sin(cart.angle) * (56 + i * 14) + 14,
        vx: 0, vy: 0, life: 0.9, maxLife: 0.9, color: '#e9d29a',
        r: 6 + i * 0.5, alpha: 0.5 - i * 0.014, grow: true,
      });
    }
  } else if (name === 'night') {
    // Night in Frosthaven under the aurora, lamps lit, next task to the forge.
    state.dayT = 0.97;
    state.questIndex = 3;
    state.carrying = true;
    state.coins = 355;
    state.shellsFound = 21;
    state.shells.slice(0, 21).forEach((s) => { s.taken = true; });
    p.x = 2388; p.y = 700; p.facing = -1; p.walkPhase = 1.2;
    const cart = cartAt('frost');
    cart.x = 2330; cart.y = 924; cart.angle = 0.24; cart.speed = 0;
    state.banner = { text: 'Frosthaven', until: state.t + 99 };
    state.toast = { text: 'Deliver the Sack of Frost Crystals to Emberfall Forge', until: state.t + 99 };
    const sanna = state.npcs.find((n) => n.name === 'Knitter Sanna');
    if (sanna) { sanna.x = 2486; sanna.y = 664; sanna.bubbleUntil = state.t + 99; }
    const nils = state.npcs.find((n) => n.name === 'Ice Fisher Nils');
    if (nils) { nils.x = 2210; nils.y = 640; }
  }
  const sun = Math.sin((state.dayT - 0.25) * Math.PI * 2);
  state.nightFactor = clamp(-sun * 1.6 + 0.12, 0, 1);
  state.sunsetFactor = clamp(1 - Math.abs(sun) * 2.6, 0, 1) * (state.dayT > 0.5 ? 1 : 0.55);
  state.region = regionNameAt(p.x, p.y);
  updateCamera(1);
}

if (SHOT) applyShotPose(SHOT);
else state.hasSave = loadGame();
if (!SHOT && state.mode === 'title') {
  // The title screen floats over Port Lumen at morning, alive with townsfolk.
  state.dayT = 0.36;
  const sun = Math.sin((state.dayT - 0.25) * Math.PI * 2);
  state.nightFactor = clamp(-sun * 1.6 + 0.12, 0, 1);
  state.sunsetFactor = 0;
  state.camera.x = clamp(state.player.x - VIEW.w / 2, 0, WORLD.w - VIEW.w);
  state.camera.y = clamp(state.player.y - VIEW.h / 2, 0, WORLD.h - VIEW.h);
}
requestAnimationFrame(frame);
