import { describe, expect, it } from 'vitest';
import { CLASSES, STARTING_SQUAD } from '../src/data/classes';
import { SKYBRIDGE, type MapDef } from '../src/data/maps';
import { takeEnemyTurn } from '../src/game/ai';
import { Battle } from '../src/game/battle';
import { Grid } from '../src/game/grid';

const squad = STARTING_SQUAD.map((m) => ({ template: CLASSES[m.classId], name: m.name }));
const seeded = (seed = 1) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

describe('grid', () => {
  const g = new Grid([
    ['floor', 'floor', 'floor', 'floor', 'floor'],
    ['floor', 'wall', 'floor', 'low', 'floor'],
    ['floor', 'floor', 'floor', 'floor', 'floor'],
  ]);

  it('walls block line of sight, low cover does not', () => {
    expect(g.lineOfSight({ x: 0, y: 1 }, { x: 2, y: 1 })).toBe(false);
    expect(g.lineOfSight({ x: 2, y: 1 }, { x: 4, y: 1 })).toBe(true);
  });

  it('cover only counts when it faces the attacker', () => {
    expect(g.coverAgainst({ x: 2, y: 1 }, { x: 4, y: 1 })).toBe(1);
    expect(g.coverAgainst({ x: 2, y: 1 }, { x: 0, y: 1 })).toBe(2);
    expect(g.coverAgainst({ x: 2, y: 1 }, { x: 2, y: 2 })).toBe(0);
  });

  it('soldiers can lean around a corner to see', () => {
    expect(g.lineOfSight({ x: 0, y: 1 }, { x: 4, y: 0 })).toBe(false);
    expect(g.canSee({ x: 0, y: 1 }, { x: 4, y: 0 }, 9)).toBe(true);
  });
});

describe('battle', () => {
  const duel: MapDef = {
    name: 'duel',
    layout: ['##########', '#P.....h.#', '#.......t#', '##########'],
  };

  it('spawns the squad and both enemy pods on the skybridge', () => {
    const b = new Battle(SKYBRIDGE, squad);
    expect(b.living('player')).toHaveLength(4);
    expect(b.living('enemy')).toHaveLength(7);
    expect(new Set(b.living('enemy').map((e) => e.pod))).toEqual(new Set([1, 2]));
  });

  it('moving costs 1 action within mobility, 2 for a dash', () => {
    const b = new Battle(duel, [squad[0]]);
    const u = b.living('player')[0];
    const opts = b.moveOptions(u);
    expect(opts.get('4,1')?.ap).toBe(1);
    const far = [...opts.values()].find((o) => o.ap === 2);
    expect(far).toBeDefined();
  });

  it('half cover and defense lower the hit chance', () => {
    const b = new Battle(duel, [squad[0]]);
    const [fighter] = b.living('player');
    const [trooper] = b.living('enemy');
    trooper.pos = { x: 8, y: 1 };
    const hc = b.hitChance(fighter, trooper);
    expect(hc.cover).toBe(1);
    expect(hc.chance).toBeLessThan(fighter.template.aim);
    expect(hc.flanked).toBe(false);
  });

  it('overwatch fires at a unit moving into view', () => {
    const b = new Battle(duel, [squad[0]], () => 0);
    const [fighter] = b.living('player');
    const [trooper] = b.living('enemy');
    trooper.alerted = true;
    b.useAbility(fighter, 'overwatch');
    b.endPhase();
    const events = b.move(trooper, { x: 6, y: 2 });
    expect(events.some((e) => e.type === 'attack' && e.reaction)).toBe(true);
    expect(fighter.overwatch).toBe(false);
  });

  it('shooting ends the turn but Action Surge grants another action', () => {
    const b = new Battle(duel, [squad[0]], () => 0);
    const [fighter] = b.living('player');
    const [trooper] = b.living('enemy');
    b.useAbility(fighter, 'shoot', trooper);
    expect(fighter.ap).toBe(0);
    expect(b.cannotUse(fighter, 'action_surge')).toBeNull();
    b.useAbility(fighter, 'action_surge');
    expect(fighter.ap).toBe(1);
  });

  it('fireball destroys low cover and hurts everyone in the blast', () => {
    const b = new Battle(duel, [squad[1]], () => 0.5);
    const [wizard] = b.living('player');
    const [trooper] = b.living('enemy');
    wizard.pos = { x: 3, y: 2 };
    b.useAbility(wizard, 'fireball', { x: 7, y: 1 });
    expect(b.grid.tile({ x: 7, y: 1 })).toBe('floor');
    expect(trooper.hp).toBeLessThan(trooper.maxHp);
  });

  it('a full battle with the enemy AI runs to an end without errors', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = new Battle(SKYBRIDGE, squad, seeded(seed));
      for (const e of b.living('enemy')) e.alerted = true;
      for (let turn = 0; turn < 40 && !b.outcome; turn++) {
        // Squad: shoot or strike anything possible, otherwise advance toward an enemy.
        for (const u of b.living('player')) {
          const attack = u.template.abilities.includes('strike') ? 'strike' : 'shoot';
          const targets = b.abilityTargets(u, attack);
          if (targets.length && !b.cannotUse(u, attack)) b.useAbility(u, attack, targets[0]);
          else {
            const opts = [...b.moveOptions(u).values()].filter((o) => o.ap === 1);
            if (opts.length) b.move(u, opts[Math.floor(opts.length / 2)].pos);
          }
        }
        b.endPhase();
        for (const e of [...b.living('enemy')]) takeEnemyTurn(b, e);
        b.endPhase();
        for (const u of b.units) if (!u.dead) expect(b.grid.isWalkable(u.pos)).toBe(true);
      }
    }
  });
});
