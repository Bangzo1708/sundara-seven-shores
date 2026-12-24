// The continent of Sundara: one open world of seven shores. This module owns
// the geography — coastline, biomes, the river, the roads, the named landmarks
// — and paints the terrain once into an offscreen canvas that the game and the
// map both draw from, so the map always matches the world under your feet.

import { fbm, valueNoise, clamp, lerp, smoothstep, mixColor, mulberry32, dist } from './rng.js';

export const WORLD = { w: 5200, h: 3800 };

// The seven named landmarks. Every quest runs between two of these, and the
// roads below stitch them into one crossable continent.
export const LANDMARKS = [
  { id: 'port',     name: 'Port Lumen',          x: 860,  y: 2950, kind: 'port',       color: '#ffd166', roof: '#c75146' },
  { id: 'bramble',  name: 'Bramblewood',         x: 1020, y: 1720, kind: 'village',    color: '#8ac926', roof: '#5a7d2a' },
  { id: 'sunspire', name: 'Sunspire Observatory', x: 2520, y: 1880, kind: 'observatory', color: '#f4a261', roof: '#7f5539' },
  { id: 'oasis',    name: 'Oasis of Qamar',      x: 4020, y: 2320, kind: 'oasis',      color: '#2ec4b6', roof: '#e0a458' },
  { id: 'frost',    name: 'Frosthaven',          x: 2320, y: 640,  kind: 'snowtown',   color: '#a8dadc', roof: '#457b9d' },
  { id: 'ember',    name: 'Emberfall Forge',     x: 4420, y: 820,  kind: 'forge',      color: '#ef476f', roof: '#3d405b' },
  { id: 'coral',    name: 'Coral Market',        x: 4080, y: 3120, kind: 'market',     color: '#ff8fab', roof: '#9d4edd' },
];
export const landmarkById = (id) => LANDMARKS.find((l) => l.id === id);

// Roads as polylines between landmarks. The golden route, the lamps, the
// signposts and the dirt colour in the terrain all follow these same lines.
export const ROADS = [
  [[860, 2950], [900, 2520], [940, 2140], [1020, 1720]],                       // Port -> Bramblewood
  [[1020, 1720], [1500, 1780], [2000, 1840], [2520, 1880]],                   // Bramblewood -> Sunspire
  [[860, 2950], [1420, 2820], [1980, 2520], [2520, 1880]],                    // Port -> Sunspire
  [[2520, 1880], [3010, 2040], [3520, 2180], [4020, 2320]],                   // Sunspire -> Oasis (river bridge)
  [[4020, 2320], [4120, 2720], [4080, 3120]],                                 // Oasis -> Coral Market
  [[2520, 1880], [2440, 1320], [2320, 640]],                                  // Sunspire -> Frosthaven
  [[2320, 640], [3060, 560], [3760, 660], [4420, 820]],                       // Frosthaven -> Emberfall
  [[4420, 820], [4360, 1560], [4020, 2320]],                                  // Emberfall -> Oasis
  [[4080, 3120], [3560, 3240], [3060, 3180], [2380, 3260], [1560, 3160], [860, 2950]], // Coral -> Port (south bridge)
];

// The River Vess, falling from the northern snows to the southern sea.
export const RIVER = [[2960, 240], [2820, 760], [2960, 1300], [3060, 1800], [3010, 2040], [2920, 2560], [3060, 3180], [3180, 3780]];
export const BRIDGES = [
  { x: 3010, y: 2040, angle: 0.28 },
  { x: 3060, y: 3180, angle: -0.06 },
];
export const VOLCANO = { x: 4560, y: 640 };

const SEGMENTS = [];
for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) SEGMENTS.push([road[i], road[i + 1]]);
const RIVER_SEGMENTS = [];
for (let i = 0; i < RIVER.length - 1; i++) RIVER_SEGMENTS.push([RIVER[i], RIVER[i + 1]]);

export function distToSegment(px, py, a, b) {
  const vx = b[0] - a[0], vy = b[1] - a[1];
  const len2 = vx * vx + vy * vy || 1;
  const t = clamp(((px - a[0]) * vx + (py - a[1]) * vy) / len2, 0, 1);
  return Math.hypot(px - (a[0] + vx * t), py - (a[1] + vy * t));
}

function distToSegments(px, py, segments) {
  let best = Infinity;
  for (const [a, b] of segments) {
    // Cheap bounding-box reject keeps the terrain painter fast.
    if (px < Math.min(a[0], b[0]) - 90 || px > Math.max(a[0], b[0]) + 90 ||
        py < Math.min(a[1], b[1]) - 90 || py > Math.max(a[1], b[1]) + 90) continue;
    const d = distToSegment(px, py, a, b);
    if (d < best) best = d;
  }
  return best;
}
export const roadDistance = (x, y) => distToSegments(x, y, SEGMENTS);
export const riverDistance = (x, y) => distToSegments(x, y, RIVER_SEGMENTS);
export const nearBridge = (x, y) => BRIDGES.some((b) => dist(x, y, b.x, b.y) < 95);

// Elevation: an island ellipse lifted by fractal noise, with a volcano cone,
// the Sunspire hill and the northern snow range folded in. Landmark plazas
// are gently flattened so every town sits on dry, walkable ground.
export function heightAt(x, y) {
  const dx = (x - 2600) / 2480, dy = (y - 1900) / 1780;
  let h = 1.28 - (dx * dx + dy * dy) * 1.06;
  h += (fbm(x * 0.0011 + 7.3, y * 0.0011 + 2.9, 4) - 0.5) * 0.52;
  h += 0.62 * Math.exp(-((x - VOLCANO.x) ** 2 + (y - VOLCANO.y) ** 2) / (2 * 430 * 430));
  h += 0.30 * Math.exp(-((x - 2520) ** 2 + (y - 1880) ** 2) / (2 * 520 * 520));
  h += 0.34 * smoothstep(1050, 380, y) * (0.55 + 0.45 * fbm(x * 0.002, 3.7, 3));
  for (const lm of LANDMARKS) {
    const d = dist(x, y, lm.x, lm.y);
    if (d < 460) {
      const target = lm.id === 'ember' ? 0.86 : 0.52;
      h = lerp(target, h, smoothstep(190, 460, d));
    }
  }
  return h;
}

// Which biome owns a point. Order matters: water first, then the special
// shores (volcano, snow, desert), then forest patches inside the grassland.
export function biomeAt(x, y) {
  const h = heightAt(x, y);
  if (riverDistance(x, y) < 52 && h > 0.16) return nearBridge(x, y) ? 'bridge' : 'river';
  if (h < 0.165) return 'ocean';
  if (h < 0.235) return 'beach';
  const vDist = dist(x, y, VOLCANO.x, VOLCANO.y);
  const basaltEdge = 660 + (fbm(x * 0.0022 + 31, y * 0.0022, 3) - 0.5) * 340;
  if (vDist < 150) return 'lava';
  if (vDist < basaltEdge) return 'basalt';
  const snowLine = 900 + (fbm(x * 0.0016, 11.1, 3) - 0.5) * 560;
  if (y < snowLine) return 'snow';
  const desertLine = 3380 + (fbm(5.2, y * 0.0016, 3) - 0.5) * 520;
  const desertNorth = 1420 + (fbm(x * 0.0018 + 17, 4.4, 3) - 0.5) * 620;
  if (x > desertLine && y > desertNorth) return 'desert';
  const moisture = fbm(x * 0.0013 + 21.4, y * 0.0013 + 9.8, 4);
  if (moisture > 0.565 && x < 3350) return 'forest';
  return 'grass';
}

export const isWaterAt = (x, y) => {
  const b = biomeAt(x, y);
  return b === 'ocean' || b === 'river';
};

// A friendly name for wherever the courier is standing, shown as a banner.
export function regionNameAt(x, y) {
  for (const lm of LANDMARKS) if (dist(x, y, lm.x, lm.y) < 430) return lm.name;
  const b = biomeAt(x, y);
  return {
    ocean: 'The Shimmering Sea', river: 'The River Vess', bridge: 'Vess Bridge',
    beach: 'The Golden Strand', snow: 'The Frostwilds', desert: 'The Dunes of Qamar',
    basalt: 'The Emberfall Slopes', lava: 'The Emberfall Crater',
    forest: 'Bramblewood Forest', grass: 'The Sunmeadows',
  }[b] || 'Sundara';
}

// ---- Terrain painting -----------------------------------------------------
// The continent is painted once at quarter scale into an offscreen canvas.
// The game view stretches the visible slice of it (soft, painterly) and the
// map shrinks the whole thing, so both always agree about the coastline.

const TERRAIN_SCALE = 0.25;
const PALETTE = {
  deepOcean: [16, 74, 120], shallowOcean: [38, 138, 178], foam: [214, 242, 240],
  river: [52, 152, 196], beach: [238, 214, 156], grass: [106, 176, 84],
  meadow: [140, 199, 96], forest: [62, 128, 66], snow: [238, 244, 250],
  desert: [232, 190, 118], dune: [244, 210, 140], basalt: [74, 66, 78],
  lava: [238, 108, 42], road: [196, 162, 110], roadEdge: [158, 126, 82],
  plaza: [214, 190, 148],
};

function terrainColor(x, y) {
  const h = heightAt(x, y);
  const grain = valueNoise(x * 0.02, y * 0.02) * 0.5 + valueNoise(x * 0.004, y * 0.004) * 0.5;
  const shade = 0.9 + grain * 0.2;
  let col;
  const rDist = riverDistance(x, y);
  if (h < 0.165) {
    // Ocean deepens away from the shore; a foam line hugs the beach.
    const t = clamp((0.165 - h) / 0.3, 0, 1);
    col = mixColor(PALETTE.shallowOcean, PALETTE.deepOcean, t);
    if (h > 0.148) col = mixColor(col, PALETTE.foam, smoothstep(0.148, 0.165, h) * 0.75);
    col = mixColor(col, [90, 190, 210], valueNoise(x * 0.006 + 40, y * 0.006) * 0.25);
  } else if (rDist < 52) {
    col = mixColor(PALETTE.river, PALETTE.foam, smoothstep(52, 44, rDist) * 0.35);
    col = mixColor(col, [30, 110, 170], valueNoise(x * 0.01, y * 0.01 + 9) * 0.4);
  } else {
    const biome = biomeAt(x, y);
    if (biome === 'beach') col = mixColor(PALETTE.beach, [250, 232, 180], grain);
    else if (biome === 'snow') col = mixColor(PALETTE.snow, [198, 220, 240], grain * 0.8);
    else if (biome === 'desert') {
      const duneWave = 0.5 + 0.5 * Math.sin((x * 0.7 + y) * 0.011 + fbm(x * 0.002, y * 0.002, 3) * 6);
      col = mixColor(PALETTE.desert, PALETTE.dune, duneWave * 0.75);
    } else if (biome === 'basalt') col = mixColor(PALETTE.basalt, [104, 92, 104], grain);
    else if (biome === 'lava') col = mixColor(PALETTE.lava, [255, 196, 64], valueNoise(x * 0.03, y * 0.03) * 0.8);
    else if (biome === 'forest') col = mixColor(PALETTE.forest, [84, 152, 78], grain);
    else col = mixColor(PALETTE.grass, PALETTE.meadow, grain);
    // Hill shading: higher ground catches more sun.
    const sun = clamp(0.86 + h * 0.22, 0.82, 1.12);
    col = [col[0] * sun, col[1] * sun, col[2] * sun];
    // Town plazas: a worn-earth disc under every landmark.
    for (const lm of LANDMARKS) {
      const d = dist(x, y, lm.x, lm.y);
      if (d < 215) col = mixColor(PALETTE.plaza, col, smoothstep(150, 215, d));
    }
    // Roads last, so the dirt track reads over every biome it crosses.
    const rd = roadDistance(x, y);
    if (rd < 40) {
      const track = mixColor(PALETTE.roadEdge, PALETTE.road, smoothstep(40, 26, rd));
      col = mixColor(track, col, smoothstep(30, 40, rd));
      if (rd < 7) col = mixColor(col, [222, 192, 138], 0.5); // pale centre line of dust
    }
  }
  return [clamp(col[0] * shade, 0, 255), clamp(col[1] * shade, 0, 255), clamp(col[2] * shade, 0, 255)];
}

export function buildTerrainCanvas() {
  const w = Math.round(WORLD.w * TERRAIN_SCALE);
  const h = Math.round(WORLD.h * TERRAIN_SCALE);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let py = 0; py < h; py++) {
    const wy = (py + 0.5) / TERRAIN_SCALE;
    for (let px = 0; px < w; px++) {
      const wx = (px + 0.5) / TERRAIN_SCALE;
      const [r, g, b] = terrainColor(wx, wy);
      const i = (py * w + px) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, scale: TERRAIN_SCALE };
}

// ---- Props: trees, houses, lamps and landmarks' furniture -----------------
// Everything solid or decorative that stands on the terrain. Generated once
// from a fixed seed; the renderer culls to the camera and sorts by depth.

const ROOFS = ['#c75146', '#e07a5f', '#7f5539', '#457b9d', '#5a7d2a', '#9d4edd', '#e0a458'];
const WALLS = ['#f6ead2', '#f2d8b3', '#e8e3d5', '#f7dcc4', '#dfe8dd'];

function scatterProps(rng, props) {
  for (let attempt = 0; attempt < 5200 && props.length < 2400; attempt++) {
    const x = 120 + rng() * (WORLD.w - 240);
    const y = 120 + rng() * (WORLD.h - 240);
    const biome = biomeAt(x, y);
    if (biome === 'ocean' || biome === 'river' || biome === 'lava') continue;
    if (roadDistance(x, y) < 58) continue;
    if (LANDMARKS.some((lm) => dist(x, y, lm.x, lm.y) < 175)) continue;
    const roll = rng();
    const s = 0.8 + rng() * 0.55;
    const seed = rng() * 1000;
    if (biome === 'forest') {
      if (roll < 0.86) props.push({ type: rng() < 0.4 ? 'pine' : 'oak', x, y, s, seed });
      else if (roll < 0.94) props.push({ type: 'mushroom', x, y, s, seed });
      else props.push({ type: 'rock', x, y, s, seed });
    } else if (biome === 'grass') {
      if (roll < 0.34) props.push({ type: 'oak', x, y, s, seed });
      else if (roll < 0.62) props.push({ type: 'flowers', x, y, s, seed });
      else if (roll < 0.78) props.push({ type: 'bush', x, y, s, seed });
      else if (roll < 0.9) props.push({ type: 'grassTuft', x, y, s, seed });
      else props.push({ type: 'rock', x, y, s, seed });
    } else if (biome === 'snow') {
      if (roll < 0.55) props.push({ type: 'snowPine', x, y, s, seed });
      else if (roll < 0.8) props.push({ type: 'rock', x, y, s, seed, snowy: true });
      else props.push({ type: 'snowman', x, y, s, seed });
    } else if (biome === 'desert') {
      if (roll < 0.34) props.push({ type: 'cactus', x, y, s, seed });
      else if (roll < 0.55) props.push({ type: 'rock', x, y, s, seed, sandy: true });
      else if (roll < 0.68) props.push({ type: 'bones', x, y, s, seed });
      else props.push({ type: 'dryBush', x, y, s, seed });
    } else if (biome === 'beach') {
      if (roll < 0.4) props.push({ type: 'palm', x, y, s, seed });
      else if (roll < 0.7) props.push({ type: 'shellDecor', x, y, s, seed });
      else props.push({ type: 'grassTuft', x, y, s, seed });
    } else if (biome === 'basalt') {
      if (roll < 0.6) props.push({ type: 'basaltRock', x, y, s, seed });
      else if (roll < 0.82) props.push({ type: 'emberVent', x, y, s, seed });
      else props.push({ type: 'deadTree', x, y, s, seed });
    }
  }
}

function buildTowns(rng, props) {
  for (const lm of LANDMARKS) {
    const houses = lm.kind === 'port' || lm.kind === 'market' ? 9 : 7;
    for (let i = 0; i < houses; i++) {
      const angle = (i / houses) * Math.PI * 2 + rng() * 0.5;
      const radius = 185 + rng() * 150;
      const x = lm.x + Math.cos(angle) * radius;
      const y = lm.y + Math.sin(angle) * radius * 0.82;
      if (isWaterAt(x, y) || roadDistance(x, y) < 78) continue;
      props.push({
        type: lm.kind === 'oasis' ? 'tent' : 'house', x, y,
        s: 0.9 + rng() * 0.35, seed: rng() * 1000,
        roof: lm.kind === 'oasis' ? ROOFS[(rng() * ROOFS.length) | 0] : (rng() < 0.55 ? lm.roof : ROOFS[(rng() * ROOFS.length) | 0]),
        wall: WALLS[(rng() * WALLS.length) | 0],
      });
    }
    // Market stalls and crates dress the trading towns.
    if (lm.kind === 'market' || lm.kind === 'port' || lm.kind === 'oasis') {
      for (let i = 0; i < 6; i++) {
        const angle = rng() * Math.PI * 2;
        const radius = 95 + rng() * 110;
        const x = lm.x + Math.cos(angle) * radius;
        const y = lm.y + Math.sin(angle) * radius * 0.8;
        if (isWaterAt(x, y) || roadDistance(x, y) < 52) continue;
        props.push({ type: i % 2 ? 'stall' : 'crates', x, y, s: 0.9 + rng() * 0.3, seed: rng() * 1000, roof: ROOFS[(rng() * ROOFS.length) | 0] });
      }
    }
  }
  // The great structures that make each landmark recognisable from afar.
  props.push({ type: 'lighthouse', x: 672, y: 3128, s: 1, seed: 5 });
  props.push({ type: 'observatory', x: 2520, y: 1746, s: 1, seed: 6 });
  props.push({ type: 'forge', x: 4420, y: 700, s: 1, seed: 7 });
  props.push({ type: 'windmill', x: 1148, y: 1568, s: 1, seed: 8 });
  props.push({ type: 'fountain', x: 2520, y: 1932, s: 1, seed: 9 });
  props.push({ type: 'oasisPond', x: 4020, y: 2436, s: 1, seed: 10 });
  props.push({ type: 'iceArch', x: 2320, y: 512, s: 1, seed: 11 });
  props.push({ type: 'coralArch', x: 4080, y: 3004, s: 1, seed: 12 });
  props.push({ type: 'dock', x: 636, y: 2906, s: 1, seed: 13 });
}

function roadFurniture(rng, props) {
  // Lamps and signposts along every road, so night routes stay readable.
  for (const road of ROADS) {
    let travelled = 0;
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const segLen = dist(ax, ay, bx, by);
      for (let d = 240; d < segLen; d += 430) {
        const t = d / segLen;
        const side = ((travelled + d) / 430) % 2 < 1 ? 1 : -1;
        const nx = -(by - ay) / segLen, ny = (bx - ax) / segLen;
        const x = ax + (bx - ax) * t + nx * 52 * side;
        const y = ay + (by - ay) * t + ny * 52 * side;
        if (!isWaterAt(x, y)) props.push({ type: 'lamp', x, y, s: 1, seed: rng() * 100 });
      }
      travelled += segLen;
    }
  }
  for (const lm of LANDMARKS) {
    props.push({ type: 'signpost', x: lm.x + 74, y: lm.y + 58, s: 1, seed: lm.x, label: lm.name });
  }
  for (const b of BRIDGES) props.push({ type: 'bridge', x: b.x, y: b.y, s: 1, seed: 3, angle: b.angle });
}

const SOLID = {
  house: 46, tent: 40, lighthouse: 40, observatory: 62, forge: 58, windmill: 36,
  fountain: 44, iceArch: 30, coralArch: 30, oak: 15, pine: 14, snowPine: 14,
  palm: 13, cactus: 13, rock: 20, basaltRock: 24, stall: 30, crates: 24, lamp: 8,
};

export function generateProps() {
  const rng = mulberry32(20261224);
  const props = [];
  scatterProps(rng, props);
  buildTowns(rng, props);
  roadFurniture(rng, props);
  props.sort((a, b) => a.y - b.y);
  const colliders = props
    .filter((p) => SOLID[p.type])
    .map((p) => ({ x: p.x, y: p.y - 6, r: SOLID[p.type] * (p.s || 1) }));
  return { props, colliders };
}
