import { MAPS, MAP_COLS, MAP_ROWS, type MapDef } from '../data/maps';
import { THEMES, type ThemeId } from '../data/themes';

/**
 * Procedural battlefields. A generated map id looks like `gen:<theme>:<seed>`, so a mission
 * only stores a short string and the same layout comes back after a reload.
 */

export function genMapId(theme: ThemeId, seed: number): string {
  return `gen:${theme}:${seed >>> 0}`;
}

const cache = new Map<string, MapDef>();

/** Every map lookup goes through here: handmade maps by name, generated maps by id. */
export function getMap(id: string): MapDef {
  if (MAPS[id]) return MAPS[id];
  const hit = cache.get(id);
  if (hit) return hit;
  const m = /^gen:(\w+):(\d+)$/.exec(id);
  const theme = m && (m[1] as ThemeId) in THEMES ? (m[1] as ThemeId) : null;
  const map = theme ? generateMap(theme, Number(m![2])) : MAPS.skybridge;
  cache.set(id, map);
  return map;
}

export function isValidMapId(id: string): boolean {
  if (MAPS[id]) return true;
  const m = /^gen:(\w+):(\d+)$/.exec(id);
  return !!m && m[1] in THEMES;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type G = string[][];
const W = MAP_COLS;
const H = MAP_ROWS;

function blank(): G {
  return Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => (x === 0 || y === 0 || x === W - 1 || y === H - 1 ? '#' : '.')),
  );
}

const inner = (x: number, y: number) => x > 0 && y > 0 && x < W - 1 && y < H - 1;

function rect(g: G, x0: number, y0: number, w: number, h: number, ch: string): void {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (inner(x, y)) g[y][x] = ch;
}

/** The left five columns stay clear for the squad and the right six for enemy pods. */
const SAFE_LEFT = 5;
const ri = (r: () => number, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

// ------------------------------------------------------------------ layouts per theme

/** Open platforms over a drop: skybridges, rooftops, airship docks. */
function openAir(g: G, r: () => number, theme: ThemeId): void {
  const holes = theme === 'docks' ? 3 : 2;
  for (let i = 0; i < holes; i++) {
    const w = ri(r, 2, theme === 'docks' ? 3 : 5);
    const h = ri(r, 2, 4);
    rect(g, ri(r, SAFE_LEFT + 1, W - 9 - w), ri(r, 1, H - 1 - h), w, h, 'v');
  }
  if (theme === 'docks') {
    // A pier edge: the bottom rows drop away beside the moored airship.
    for (let x = SAFE_LEFT + 2; x < W - 7; x++) if (r() < 0.85) g[H - 2][x] = 'v';
  }
  const blocks = theme === 'rooftop' ? 5 : 4;
  for (let i = 0; i < blocks; i++) rect(g, ri(r, 3, W - 5), ri(r, 1, H - 3), ri(r, 1, 2), ri(r, 1, 2), '#');
  scatter(g, r, theme === 'rooftop' ? 16 : 13);
}

/** A cobbled street: buildings along the top and bottom, a carriage lane down the middle. */
function street(g: G, r: () => number): void {
  for (let x = 1; x < W - 1; x++) {
    if (r() < 0.75) g[1][x] = '#';
    if (r() < 0.75) g[H - 2][x] = '#';
  }
  // Shopfront alcoves and stoops.
  for (let i = 0; i < 4; i++) {
    const x = ri(r, 3, W - 5);
    rect(g, x, 2, 2, 1, '#');
    rect(g, ri(r, 3, W - 5), H - 3, 2, 1, '#');
  }
  // Stopped carriages and carts: runs of half cover along the lane.
  const lane = ri(r, 6, 9);
  for (let i = 0; i < 4; i++) {
    const x = ri(r, SAFE_LEFT, W - 8);
    const y = lane + (i % 2 ? 2 : -1);
    rect(g, x, y, 2, 1, 'h');
  }
  // A cellar opening or open drain.
  if (r() < 0.6) rect(g, ri(r, 8, 13), ri(r, 4, 10), 2, 1, 'v');
  scatter(g, r, 9);
}

/** Sewer tunnels: a water channel with narrow bridges, brick walls between galleries. */
function sewer(g: G, r: () => number): void {
  const vertical = r() < 0.5;
  if (vertical) {
    const x = ri(r, 9, 12);
    rect(g, x, 1, 2, H - 2, 'v');
    for (const y of [ri(r, 2, 4), ri(r, 7, 8), ri(r, 11, 13)]) rect(g, x, y, 2, 1, '.');
  } else {
    const y = ri(r, 6, 9);
    rect(g, 1, y, W - 2, 2, 'v');
    for (const x of [ri(r, 2, 4), ri(r, 8, 10), ri(r, 14, 16), ri(r, 18, 19)]) rect(g, x, y, 2, 2, '.');
  }
  // Galleries: thick brick partitions with arches.
  for (let i = 0; i < 3; i++) {
    const x = ri(r, SAFE_LEFT + 1, W - 8);
    if (vertical && Math.abs(x - 10) < 3) continue;
    const y0 = r() < 0.5 ? 1 : ri(r, 8, 10);
    const len = ri(r, 4, 6);
    rect(g, x, y0, 1, len, '#');
    g[y0 + ri(r, 1, len - 2)][x] = '.';
  }
  scatter(g, r, 10);
}

/**
 * Interiors: split the floor into rooms with walls and doorways.
 * Apartments get many small rooms, halls (temple, bank, factory) a few big ones.
 */
function interior(g: G, r: () => number, theme: ThemeId): void {
  const vSplits = theme === 'apartment' ? 3 : theme === 'coffeehouse' ? 1 : 2;
  const xs: number[] = [];
  for (let i = 0; i < vSplits; i++) {
    const x = SAFE_LEFT + 1 + Math.round(((i + 1) * (W - SAFE_LEFT - 8)) / (vSplits + 1)) + ri(r, -1, 1);
    xs.push(x);
    rect(g, x, 1, 1, H - 2, '#');
    // Two or three doorways, two tiles wide.
    const doors = theme === 'apartment' ? 2 : 3;
    for (let d = 0; d < doors; d++) {
      const y = 1 + Math.floor(((H - 3) * d) / doors) + ri(r, 1, 3);
      rect(g, x, Math.min(y, H - 3), 1, 2, '.');
    }
  }
  if (theme === 'apartment' || theme === 'bank') {
    // A corridor wall across the middle, with doors.
    const y = ri(r, 6, 9);
    for (let x = SAFE_LEFT + 1; x < W - 1; x++) if (!xs.includes(x)) g[y][x] = '#';
    for (let x = SAFE_LEFT + 2; x < W - 2; x += ri(r, 3, 5)) rect(g, x, y, 2, 1, '.');
  }
  if (theme === 'temple') {
    // Rows of pews in the nave and a pair of columns.
    for (let y = 3; y < H - 3; y += 2) for (let x = 8; x < 14; x++) if (g[y][x] === '.' && x !== 10 && x !== 11) g[y][x] = 'h';
    rect(g, 6, 3, 1, 1, '#');
    rect(g, 6, H - 4, 1, 1, '#');
    rect(g, 15, 3, 1, 1, '#');
    rect(g, 15, H - 4, 1, 1, '#');
  }
  if (theme === 'factory') {
    // A molten trench or pit and big machines.
    rect(g, ri(r, 8, 11), ri(r, 3, 9), ri(r, 2, 3), ri(r, 2, 3), 'v');
    for (let i = 0; i < 3; i++) rect(g, ri(r, 6, W - 8), ri(r, 2, H - 4), 2, 2, '#');
  }
  if (theme === 'coffeehouse') {
    // A long serving counter.
    const y = ri(r, 2, 4);
    rect(g, ri(r, 8, 11), y, 5, 1, 'h');
  }
  scatter(g, r, theme === 'coffeehouse' ? 16 : 11);
}

/**
 * A lightning rail at speed: a seven-wide train of coaches running left to right, with narrow
 * couplings between cars and nothing but the plains rushing past on either side.
 * Coach roofs carry luggage and vents, flatcars carry crates and cargo cabins.
 */
function rail(g: G, r: () => number): void {
  const mid = Math.floor(H / 2);
  const top = mid - 3;
  const bottom = mid + 3;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y][x] = y >= top && y <= bottom && x > 0 && x < W - 1 ? '.' : 'v';
  // Couplings: a gap between cars with a three-wide gangway.
  const cuts = [6 + ri(r, 0, 1), 12 + ri(r, -1, 1), 17 + ri(r, -1, 0)];
  for (const x of cuts) {
    for (let y = top; y <= bottom; y++) g[y][x] = 'v';
    const gy = mid + ri(r, -1, 1);
    for (let y = gy - 1; y <= gy + 1; y++) g[y][x] = '.';
  }
  // Car contents: cabins (full cover) and cargo (half cover), clear of the squad's car.
  const cars: [number, number][] = [];
  let x0 = 1;
  for (const x of [...cuts, W - 1]) {
    cars.push([x0, x - 1]);
    x0 = x + 1;
  }
  cars.forEach(([a, b], i) => {
    if (i === 0) return;
    const flat = r() < 0.5;
    if (flat) {
      // A flatcar: a cargo cabin and loose crates.
      const cx = ri(r, a, Math.max(a, b - 1));
      rect(g, cx, r() < 0.5 ? top : bottom - 1, 2, 2, '#');
    } else {
      // A coach roof: a raised clerestory down the middle with gaps to cross.
      for (let x = a + 1; x <= b - 1; x++) if (r() < 0.55) g[mid][x] = 'h';
    }
  });
  scatter(g, r, 10);
}

/** Half cover sprinkled across the field, mostly in the middle. */
function scatter(g: G, r: () => number, n: number): void {
  for (let i = 0; i < n * 3 && n > 0; i++) {
    const x = ri(r, 3, W - 4);
    const y = ri(r, 1, H - 2);
    if (g[y][x] !== '.') continue;
    g[y][x] = 'h';
    n--;
    if (r() < 0.4 && g[y][x + 1] === '.') g[y][x + 1] = 'h';
  }
}

// ------------------------------------------------------------------ spawns and checks

function placeSpawns(g: G, r: () => number, narrow = false): boolean {
  // Squad: six tiles in the left columns.
  const left: [number, number][] = [];
  const mid0 = Math.floor(H / 2);
  for (let x = 1; x <= 3; x++) for (let y = 1; y < H - 1; y++) if (!narrow || Math.abs(y - mid0) <= 3) left.push([x, y]);
  for (const [x, y] of left) if (g[y][x] !== '.') g[y][x] = '.';
  const mid = Math.floor(H / 2);
  const squad = left.sort((a, b) => Math.abs(a[1] - mid) + a[0] - (Math.abs(b[1] - mid) + b[0])).slice(0, 6);
  for (const [x, y] of squad) g[y][x] = 'P';
  // Pods: three clusters of five, on the right side and the far middle.
  const anchors: [number, number][] = narrow
    ? [[W - 3, mid0 - 2], [W - 4, mid0 + 2], [ri(r, 9, 11), mid0]]
    : [
        [W - 4, ri(r, 2, 5)],
        [W - 4, ri(r, 10, 13)],
        [ri(r, 11, 14), ri(r, 6, 9)],
      ];
  for (let p = 0; p < 3; p++) {
    const [ax, ay] = anchors[p];
    const spots: [number, number][] = [];
    for (let rad = 0; rad < 4 && spots.length < 5; rad++)
      for (let dy = -rad; dy <= rad; dy++)
        for (let dx = -rad; dx <= rad; dx++) {
          const x = ax + dx;
          const y = ay + dy;
          if (spots.length >= 5 || Math.max(Math.abs(dx), Math.abs(dy)) !== rad || !inner(x, y)) continue;
          if (g[y][x] === '.') spots.push([x, y]);
        }
    if (spots.length < 5) return false;
    for (const [x, y] of spots) g[y][x] = String(p + 1);
  }
  return true;
}

/** Every walkable tile must be reachable from the squad; stray pockets are filled in. */
function connect(g: G): boolean {
  const walk = (x: number, y: number) => g[y][x] !== '#' && g[y][x] !== 'v';
  let start: [number, number] | null = null;
  for (let y = 0; y < H && !start; y++) for (let x = 0; x < W; x++) if (g[y][x] === 'P') { start = [x, y]; break; }
  if (!start) return false;
  const seen = new Set<number>([start[1] * W + start[0]]);
  const q = [start];
  while (q.length) {
    const [x, y] = q.pop()!;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (!inner(nx, ny) || !walk(nx, ny) || seen.has(ny * W + nx)) continue;
        // No squeezing diagonally between two blockers.
        if (dx && dy && !walk(x + dx, y) && !walk(x, y + dy)) continue;
        seen.add(ny * W + nx);
        q.push([nx, ny]);
      }
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (!walk(x, y) || seen.has(y * W + x)) continue;
      if (/[P123]/.test(g[y][x])) return false;
      g[y][x] = '#';
    }
  return true;
}

export function generateMap(theme: ThemeId, seed: number): MapDef {
  const def = THEMES[theme];
  for (let attempt = 0; attempt < 40; attempt++) {
    const r = mulberry(seed * 7919 + attempt * 104729 + theme.length);
    const g = blank();
    if (theme === 'skybridge' || theme === 'rooftop' || theme === 'docks') openAir(g, r, theme);
    else if (theme === 'street') street(g, r);
    else if (theme === 'sewer') sewer(g, r);
    else if (theme === 'rail') rail(g, r);
    else interior(g, r, theme);
    if (!placeSpawns(g, r, theme === 'rail') || !connect(g)) continue;
    return {
      id: genMapId(theme, seed),
      theme,
      name: def.names[seed % def.names.length],
      location: def.locations[Math.floor(seed / 7) % def.locations.length],
      layout: g.map((row) => row.join('')),
    };
  }
  return { ...MAPS.skybridge, id: genMapId(theme, seed), theme };
}
