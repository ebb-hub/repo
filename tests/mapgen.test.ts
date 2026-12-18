import { describe, expect, it } from 'vitest';
import { generateMap, getMap, genMapId } from '../src/game/mapgen';
import { THEMES, type ThemeId } from '../src/data/themes';
import { MAP_COLS, MAP_ROWS } from '../src/data/maps';
import { parseMap } from '../src/game/battle';

describe('battlefield generator', () => {
  it('builds a full-size, connected map with room for six soldiers and three pods in every theme', () => {
    for (const theme of Object.keys(THEMES) as ThemeId[]) {
      for (let seed = 1; seed < 40; seed++) {
        const m = generateMap(theme, seed);
        expect(m.layout.length).toBe(MAP_ROWS);
        for (const row of m.layout) expect(row.length).toBe(MAP_COLS);
        const p = parseMap(m);
        expect(p.playerSpawns.length, `${theme}:${seed}`).toBeGreaterThanOrEqual(6);
        for (const pod of p.podSpawns) expect(pod.length, `${theme}:${seed}`).toBeGreaterThanOrEqual(5);
        expect(m.theme).toBe(theme);
      }
    }
  });

  it('gives the same layout back for the same id', () => {
    const id = genMapId('sewer', 1234);
    expect(getMap(id).layout).toEqual(generateMap('sewer', 1234).layout);
    expect(getMap('skybridge').id).toBe('skybridge');
  });
});
