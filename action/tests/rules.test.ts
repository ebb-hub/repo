import { describe, expect, it } from 'vitest';
import {
  DEFLECT_WINDOW, ENEMIES, HERO_LIGHT, MAX_TOLL, PERFECT_DODGE_WINDOW, WAVES, comboRank, crossCombo, postureRegen, rallyGain, resolveDefence, tollModifiers,
} from '../src/game/rules';

const idle = { sinceGuardPress: Infinity, guarding: false, dodgeAge: null, staggered: false };

describe('resolveDefence', () => {
  it('lets an unguarded hit land', () => {
    expect(resolveDefence(idle, false)).toBe('hit');
  });
  it('deflects when guard was pressed just before impact', () => {
    expect(resolveDefence({ ...idle, sinceGuardPress: DEFLECT_WINDOW - 0.01, guarding: true }, false)).toBe('deflect');
  });
  it('only blocks when guard has been held a while', () => {
    expect(resolveDefence({ ...idle, sinceGuardPress: 1, guarding: true }, false)).toBe('block');
  });
  it('cannot block or deflect a perilous attack', () => {
    expect(resolveDefence({ ...idle, sinceGuardPress: 0.05, guarding: true }, true)).toBe('guardbreak');
    expect(resolveDefence(idle, true)).toBe('hit');
  });
  it('dodges anything inside the invulnerable frames, perfectly when early', () => {
    expect(resolveDefence({ ...idle, dodgeAge: 0.05 }, true)).toBe('perfect-dodge');
    expect(resolveDefence({ ...idle, dodgeAge: PERFECT_DODGE_WINDOW + 0.05 }, false)).toBe('dodged');
    expect(resolveDefence({ ...idle, dodgeAge: 0.6 }, false)).toBe('hit');
  });
  it('gives no defence while staggered', () => {
    expect(resolveDefence({ ...idle, sinceGuardPress: 0.05, guarding: true, staggered: true }, false)).toBe('hit');
  });
});

describe('posture, rally and toll', () => {
  it('recovers posture faster at high health and while guarding', () => {
    expect(postureRegen(1, 100, false)).toBeGreaterThan(postureRegen(0.2, 100, false));
    expect(postureRegen(0.5, 100, true)).toBeGreaterThan(postureRegen(0.5, 100, false));
  });
  it('never rallies back more than the pool', () => {
    expect(rallyGain(100, 12)).toBe(12);
    expect(rallyGain(10, 50)).toBeCloseTo(6);
  });
  it('makes each toll hit harder and leave less health', () => {
    const a = tollModifiers(0);
    const b = tollModifiers(MAX_TOLL);
    expect(b.damage).toBeGreaterThan(a.damage);
    expect(b.maxHp).toBeLessThan(a.maxHp);
    expect(b.maxHp).toBeGreaterThan(0.5);
  });
});

describe('combos', () => {
  it('ranks climb with the hit count', () => {
    expect(comboRank(2)).toBeNull();
    expect(comboRank(5)?.name).toBe('Snappy');
    expect(comboRank(100)?.level).toBe(4);
  });
  it('brittle shatters on any strike, stagger crushes only on heavy ones', () => {
    expect(crossCombo({ brittle: 2, staggered: 0 }, false)).toBe('shatter');
    expect(crossCombo({ brittle: 0, staggered: 2 }, false)).toBeNull();
    expect(crossCombo({ brittle: 0, staggered: 2 }, true)).toBe('crush');
  });
});

describe('tables', () => {
  it('ends the light string with the spinning finisher', () => {
    expect(HERO_LIGHT[HERO_LIGHT.length - 1].spin).toBe(true);
  });
  it('gives every perilous attack hyper armour', () => {
    for (const e of Object.values(ENEMIES)) for (const s of e.strings) for (const a of s) if (a.perilous) expect(a.hyper).toBe(true);
  });
  it('ends with the boss wave', () => {
    expect(WAVES[WAVES.length - 1].spawn).toEqual(['boneknight']);
  });
});
