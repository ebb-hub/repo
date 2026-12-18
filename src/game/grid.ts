import type { Pos, TileType } from './types';

export const key = (p: Pos): string => `${p.x},${p.y}`;
export const dist = (a: Pos, b: Pos): number => Math.hypot(a.x - b.x, a.y - b.y);
export const chebyshev = (a: Pos, b: Pos): number => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const samePos = (a: Pos, b: Pos): boolean => a.x === b.x && a.y === b.y;

export const CARDINALS: Pos[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export const EIGHT_DIRS: Pos[] = [
  ...CARDINALS,
  { x: 1, y: 1 },
  { x: 1, y: -1 },
  { x: -1, y: 1 },
  { x: -1, y: -1 },
];

export class Grid {
  readonly width: number;
  readonly height: number;
  private tiles: TileType[][];

  constructor(tiles: TileType[][]) {
    this.tiles = tiles;
    this.height = tiles.length;
    this.width = tiles[0]?.length ?? 0;
  }

  inBounds(p: Pos): boolean {
    return p.x >= 0 && p.y >= 0 && p.x < this.width && p.y < this.height;
  }

  tile(p: Pos): TileType {
    return this.inBounds(p) ? this.tiles[p.y][p.x] : 'wall';
  }

  setTile(p: Pos, t: TileType): void {
    if (this.inBounds(p)) this.tiles[p.y][p.x] = t;
  }

  isWalkable(p: Pos): boolean {
    return this.tile(p) === 'floor';
  }

  blocksSight(p: Pos): boolean {
    return this.tile(p) === 'wall';
  }

  /** 0 = none, 1 = half, 2 = full */
  coverValue(p: Pos): 0 | 1 | 2 {
    const t = this.tile(p);
    if (t === 'wall') return 2;
    if (t === 'low') return 1;
    return 0;
  }

  /** Straight line of sight between tile centres. Only walls block it. */
  lineOfSight(a: Pos, b: Pos): boolean {
    // Walls are treated as slightly smaller than a full tile so lines can graze their corners.
    const half = 0.4;
    const steps = Math.max(1, Math.ceil(dist(a, b) * 8));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      const p = { x: Math.round(px), y: Math.round(py) };
      if (samePos(p, a) || samePos(p, b)) continue;
      if (this.blocksSight(p) && Math.abs(px - p.x) < half && Math.abs(py - p.y) < half) return false;
    }
    return true;
  }

  /** Line of sight allowing the viewer to lean out one tile, the way soldiers peek around corners. */
  canSee(from: Pos, to: Pos, sight: number): boolean {
    if (dist(from, to) > sight) return false;
    if (this.lineOfSight(from, to)) return true;
    for (const d of CARDINALS) {
      const n = { x: from.x + d.x, y: from.y + d.y };
      if (this.isWalkable(n) && this.lineOfSight(n, to)) return true;
    }
    return false;
  }

  /** Best cover the target tile gets against an attacker standing at `from`. */
  coverAgainst(target: Pos, from: Pos): 0 | 1 | 2 {
    const vx = from.x - target.x;
    const vy = from.y - target.y;
    const len = Math.hypot(vx, vy);
    if (len === 0) return 0;
    let best: 0 | 1 | 2 = 0;
    for (const d of CARDINALS) {
      const facing = (d.x * vx + d.y * vy) / len;
      if (facing <= 0.35) continue;
      const c = this.coverValue({ x: target.x + d.x, y: target.y + d.y });
      if (c > best) best = c;
    }
    return best;
  }

  /** Highest cover on any side of a tile, used for UI shields. */
  coverSides(p: Pos): { dir: Pos; value: 0 | 1 | 2 }[] {
    return CARDINALS.map((d) => ({ dir: d, value: this.coverValue({ x: p.x + d.x, y: p.y + d.y }) })).filter(
      (s) => s.value > 0,
    );
  }
}
