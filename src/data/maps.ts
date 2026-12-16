export interface MapDef {
  name: string;
  layout: string[];
}

/**
 * Legend: # building wall (full cover)  h crates/planters (half cover)  v open drop
 * . floor  P squad spawn  t/n/s enemy pod 1  T/N/S enemy pod 2
 */
export const SKYBRIDGE: MapDef = {
  name: 'Kavarrah Skybridge',
  layout: [
    '######################',
    '#P.P..h......##......#',
    '#.P.P.h......##..hh..#',
    '#............##...t..#',
    '#..##...h.........n..#',
    '#..##...h....hh...t..#',
    '#........vvvvvv......#',
    '#..hh....vvvvvv..##..#',
    '#........vvvvvv..##..#',
    '#...h....vvvvvv......#',
    '#...h........h....hh.#',
    '#......##....h.....T.#',
    '#......##.........S..#',
    '#..h.........hh...N..#',
    '#..h.........hh....S.#',
    '######################',
  ],
};
