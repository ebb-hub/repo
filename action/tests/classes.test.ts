import { describe, expect, it } from 'vitest';
import { CLASSES, CLASS_ORDER, buildMods, buildName } from '../src/game/classes';

describe('classes', () => {
  it('has all twelve Player\u2019s Handbook classes plus the artificer', () => {
    expect(CLASS_ORDER).toHaveLength(13);
    expect(new Set(CLASS_ORDER).size).toBe(13);
    for (const id of CLASS_ORDER) expect(CLASSES[id].id).toBe(id);
  });
  it('gives every class a power, a trait and a squad mate', () => {
    for (const id of CLASS_ORDER) {
      const c = CLASSES[id];
      expect(c.power.cost).toBeGreaterThan(0);
      expect(Object.keys(c.trait.mods).length).toBeGreaterThan(0);
      expect(c.ally.ability.cooldown).toBeGreaterThan(0);
      expect(c.ally.name.length).toBeGreaterThan(0);
    }
  });
  it('adds the main class and the dip together', () => {
    const m = buildMods({ main: 'barbarian', dip: 'fighter' });
    expect(m.hp).toBe(25);
    expect(m.damage).toBeCloseTo(1.15);
    expect(buildMods({ main: 'fighter', dip: 'fighter' }).damage).toBeCloseTo(1.15 * 1.15);
    expect(buildMods({ main: 'monk', dip: null }).dodge).toBeCloseTo(1.3);
    expect(buildMods({ main: 'monk', dip: null }).damage).toBe(1);
  });
  it('names a build', () => {
    expect(buildName({ main: 'paladin', dip: null })).toBe('Paladin');
    expect(buildName({ main: 'paladin', dip: 'warlock' })).toBe('Paladin / Warlock');
  });
});
