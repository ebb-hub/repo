import type { Pos } from '../game/types';

/** Width and height of one floor diamond on screen (2:1 isometric). */
export const TW = 64;
export const TH = 32;
export const WALL_H = 46;
export const LOW_H = 14;
const MARGIN = 24;

export interface IsoLayout {
  ox: number;
  oy: number;
  width: number;
  height: number;
}

/** Works out the canvas size and origin for a map of the given size. */
export function isoLayout(cols: number, rows: number): IsoLayout {
  const ox = (rows - 1) * (TW / 2) + TW / 2 + MARGIN;
  const oy = TH / 2 + WALL_H + MARGIN;
  const width = (cols + rows - 1) * (TW / 2) + TW + MARGIN * 2 - TW / 2;
  const height = (cols + rows - 2) * (TH / 2) + TH + WALL_H + MARGIN * 2;
  return { ox, oy, width, height };
}

/** Screen position of a tile's centre. Accepts fractional tiles for tweening. */
export function toScreen(l: IsoLayout, p: Pos): { x: number; y: number } {
  return { x: l.ox + (p.x - p.y) * (TW / 2), y: l.oy + (p.x + p.y) * (TH / 2) };
}

/** Tile under a screen point. */
export function toTile(l: IsoLayout, sx: number, sy: number): Pos {
  const rx = (sx - l.ox) / (TW / 2);
  const ry = (sy - l.oy) / (TH / 2);
  return { x: Math.round((rx + ry) / 2), y: Math.round((ry - rx) / 2) };
}

/** Draw order for something standing on a tile: further back first. */
export const depthOf = (p: Pos, layer: number): number => 10 + (p.x + p.y) * 4 + layer;

/** The four corners of a tile's diamond, inset by a fraction (0 = full tile). */
export function diamond(l: IsoLayout, p: Pos, inset = 0, lift = 0): { x: number; y: number }[] {
  const c = toScreen(l, p);
  const hw = (TW / 2) * (1 - inset);
  const hh = (TH / 2) * (1 - inset);
  return [
    { x: c.x, y: c.y - hh - lift },
    { x: c.x + hw, y: c.y - lift },
    { x: c.x, y: c.y + hh - lift },
    { x: c.x - hw, y: c.y - lift },
  ];
}
