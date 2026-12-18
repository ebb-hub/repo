import { describe, expect, it } from 'vitest';
import {
  GUN,
  rechargeChambers,
  resolveShot,
  DEFLECT_WINDOW, ENEMIES, HERO_LIGHT, HERO_HEAVY, PERFECT_DODGE_WINDOW, STANCES, WAVES, comboRank, crossCombo, isPerfectParry, parryPosture, postureRegen, rallyGain, resolveDefence, stanced,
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
});

describe('parrying and stances', () => {
  const [anvil, mirror, tempest] = STANCES;
  it('gives Mirror the widest parry window', () => {
    const late = { ...idle, sinceGuardPress: 0.25, guarding: true };
    expect(resolveDefence(late, false, mirror)).toBe('deflect');
    expect(resolveDefence(late, false, anvil)).toBe('block');
    expect(resolveDefence(late, false, tempest)).toBe('block');
  });
  it('lets only a perfect parry in Mirror turn a perilous attack', () => {
    expect(resolveDefence({ ...idle, sinceGuardPress: 0.05, guarding: true }, true, mirror)).toBe('deflect');
    expect(resolveDefence({ ...idle, sinceGuardPress: 0.2, guarding: true }, true, mirror)).toBe('guardbreak');
    expect(resolveDefence({ ...idle, sinceGuardPress: 0.05, guarding: true }, true, anvil)).toBe('guardbreak');
  });
  it('knows a perfect parry', () => {
    expect(isPerfectParry(0.05, mirror)).toBe(true);
    expect(isPerfectParry(0.1, anvil)).toBe(false);
  });
  it('makes each parry in a chain hit posture harder, up to a cap', () => {
    const one = parryPosture(10, 1, false, mirror);
    const three = parryPosture(10, 3, false, mirror);
    expect(three).toBeGreaterThan(one);
    expect(parryPosture(10, 20, false, mirror)).toBeCloseTo(parryPosture(10, 5, false, mirror));
    expect(parryPosture(10, 1, true, mirror)).toBeGreaterThan(one);
  });
  it('shapes the light string by stance', () => {
    const a = HERO_LIGHT[0];
    expect(stanced(a, anvil).posture).toBeGreaterThan(a.posture);
    expect(stanced(a, tempest).windup).toBeLessThan(a.windup);
    expect(stanced(a, tempest).arc).toBeGreaterThan(a.arc);
    expect(stanced(a, mirror)).toEqual(a);
    expect(stanced(HERO_HEAVY, anvil)).toBe(HERO_HEAVY);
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

describe('quickdraw', () => {
  const idle = { windingUp: false, perilous: false, boss: false };
  it('a plain shot does base damage', () => {
    const r = resolveShot(idle, false, false);
    expect(r.kind).toBe('plain');
    expect(r.damage).toBe(GUN.damage);
    expect(r.interrupts).toBe(false);
  });
  it('a shot into a perilous windup is a snap shot that interrupts', () => {
    const r = resolveShot({ windingUp: true, perilous: true, boss: false }, false, false);
    expect(r.kind).toBe('snap');
    expect(r.interrupts).toBe(true);
    expect(r.posture).toBeGreaterThan(40);
    const boss = resolveShot({ windingUp: true, perilous: true, boss: true }, false, false);
    expect(boss.posture).toBeLessThan(r.posture);
  });
  it('a normal windup is not interrupted but takes more posture', () => {
    const r = resolveShot({ windingUp: true, perilous: false, boss: false }, false, false);
    expect(r.interrupts).toBe(false);
    expect(r.posture).toBeGreaterThan(GUN.posture);
  });
  it('dead calm shots hit harder and fanned shots softer', () => {
    expect(resolveShot(idle, true, false).kind).toBe('deadcalm');
    expect(resolveShot(idle, true, false).damage).toBeGreaterThan(GUN.damage * 2);
    expect(resolveShot(idle, false, true).damage).toBeLessThan(GUN.damage);
  });
  it('chambers recharge one at a time and stop at six', () => {
    expect(rechargeChambers(2, 0, GUN.recharge * 0.5)).toEqual({ chambers: 2, timer: GUN.recharge * 0.5 });
    expect(rechargeChambers(2, GUN.recharge * 0.5, GUN.recharge).chambers).toBe(3);
    expect(rechargeChambers(5, 0, 100)).toEqual({ chambers: 6, timer: 0 });
  });
});
