import type { Faction } from './enemies';
import type { ThemeId } from './themes';

export interface MapDef {
  id: string;
  name: string;
  /** Where in Sharn this map is set. */
  location: string;
  layout: string[];
  /** Look and weather of the battlefield. */
  theme?: ThemeId;
}

/**
 * Legend: # tower wall (full cover)  h planter/crates (half cover)  v open drop  . floor
 * P squad spawn (5)  1/2/3 enemy pod spawn points
 */
export const MAPS: Record<string, MapDef> = {
  skybridge: {
    id: 'skybridge',
    theme: 'skybridge',
    name: 'Kavarrah Skybridge',
    location: 'Upper Dura',
    layout: [
      '######################',
      '#P.P..h......##......#',
      '#.P.P.h......##..hh1.#',
      '#P...........##...1..#',
      '#..##...h.........1..#',
      '#..##...h....hh...1..#',
      '#........vvvvvv......#',
      '#..hh....vvvvvv..##..#',
      '#........vvvvvv..##..#',
      '#...h....vvvvvv......#',
      '#...h........h....hh.#',
      '#......##..3.h.....2.#',
      '#......##..3......2..#',
      '#..h.......3.hh...2..#',
      '#..h.........hh....2.#',
      '######################',
    ],
  },
  cogs: {
    id: 'cogs',
    theme: 'factory',
    name: 'The Cogs Foundry',
    location: 'The Cogs, beneath Sharn',
    layout: [
      '######################',
      '#P..h.....###.....1..#',
      '#.P.h..........h..1..#',
      '#P.......vv....h.1...#',
      '#.P..##..vv..........#',
      '#P...##..vv...##..1..#',
      '#........vv...##.....#',
      '#..h.....vv..33......#',
      '#..h..........3..vvv.#',
      '#......h...##....vvv.#',
      '#......h...##..h.....#',
      '#..##..........h..2..#',
      '#..##....vvvv....2...#',
      '#........vvvv...h.2..#',
      '#...h...........h..2.#',
      '######################',
    ],
  },
  plaza: {
    id: 'plaza',
    theme: 'temple',
    name: 'Plaza of the Silver Flame',
    location: 'Upper Central',
    layout: [
      '######################',
      '#P.......#....#....1.#',
      '#.P..h...#....#..1...#',
      '#P...h.............1.#',
      '#.P........hh.......1#',
      '#P....#.........#....#',
      '#.....#...vv....#....#',
      '#.........vv.........#',
      '#..hh.....vv.....hh..#',
      '#.........vv.........#',
      '#.....#...vv....#..3.#',
      '#.....#.........#.3..#',
      '#..........hh......3.#',
      '#...h..............2.#',
      '#...h....#....#.2.22.#',
      '######################',
    ],
  },
  terrace: {
    id: 'terrace',
    theme: 'skybridge',
    name: 'Korranberg Tower Terrace',
    location: 'Skyway, high above Upper Central',
    layout: [
      '######################',
      '#vvvvv..............1#',
      '#vvvvv..h..##..h..1..#',
      '#P.......h.##..h...1.#',
      '#.P...............1..#',
      '#P..##....hh....##...#',
      '#.P.##..........##...#',
      '#P........vvvv......3#',
      '#.........vvvv....3..#',
      '#...hh....vvvv...3...#',
      '#.....#..........#...#',
      '#.....#..h....h..#.2.#',
      '#..........##.....2..#',
      '#vvvvv.....##.....2..#',
      '#vvvvv.....h.......2.#',
      '######################',
    ],
  },
};

export const FACTION_MAPS: Record<Faction, string[]> = {
  claw: ['skybridge', 'terrace'],
  dragonbelow: ['cogs', 'skybridge'],
  pureflame: ['plaza', 'terrace'],
  aurum: ['terrace', 'plaza'],
};

/** Every map shares the same size so the camera layout never changes. */
export const MAP_COLS = 22;
export const MAP_ROWS = 16;
