import { describe, expect, it } from 'vitest';
import { MAPS, type MapDef } from '../src/data/maps';
import { takeEnemyTurn } from '../src/game/ai';
import { Battle } from '../src/game/battle';
import { Grid } from '../src/game/grid';
import { applyLevelUp, buildTemplate, newSoldier } from '../src/game/soldier';

const SKYBRIDGE = MAPS.skybridge;
const fighter = newSoldier('s1', 'Anvil', 'fighter');
applyLevelUp(fighter, 'fighter', 'fighter.action_surge');
const wizard = newSoldier('s2', 'Mira', 'wizard');
applyLevelUp(wizard, 'wizard', 'wizard.misty_step');
applyLevelUp(wizard, 'wizard', 'wizard.fireball', 'divination');
const squad = [fighter, wizard, newSoldier('s3', 'Tobin', 'artificer'), newSoldier('s4', 'Ashe', 'ranger')].map((s) => ({
  template: buildTemplate(s),
  name: s.name,
  soldierId: s.id,
}));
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
    id: 'duel',
    name: 'duel',
    location: 'test',
    layout: ['##########', '#P.....h.#', '#.......1#', '##########'],
  };

  it('spawns the squad and both enemy pods on the skybridge', () => {
    const b = new Battle(SKYBRIDGE, squad);
    expect(b.living('player')).toHaveLength(4);
    expect(b.living('enemy')).toHaveLength(7);
    expect(b.living('player')[0].soldierId).toBe('s1');
    expect(new Set(b.living('enemy').map((e) => e.pod))).toEqual(new Set([1, 2]));
  });

  it('moving costs 1 action within mobility, 2 for a dash', () => {
    const b = new Battle(duel, [squad[0]], Math.random, [['claw_trooper']]);
    const u = b.living('player')[0];
    const opts = b.moveOptions(u);
    expect(opts.get('4,1')?.ap).toBe(1);
    const far = [...opts.values()].find((o) => o.ap === 2);
    expect(far).toBeDefined();
  });

  it('half cover and defense lower the hit chance', () => {
    const b = new Battle(duel, [squad[0]], Math.random, [['claw_trooper']]);
    const [fighter] = b.living('player');
    const [trooper] = b.living('enemy');
    trooper.pos = { x: 8, y: 1 };
    const hc = b.hitChance(fighter, trooper);
    expect(hc.cover).toBe(1);
    expect(hc.chance).toBeLessThan(fighter.template.aim);
    expect(hc.flanked).toBe(false);
  });

  it('overwatch fires at a unit moving into view', () => {
    const b = new Battle(duel, [squad[0]], () => 0, [['claw_trooper']]);
    const [fighter] = b.living('player');
    const [trooper] = b.living('enemy');
    trooper.alerted = true;
    b.useAbility(fighter, 'overwatch');
    b.endPhase();
    expect(b.overwatchThreats(trooper, { x: 6, y: 2 })).toContain(fighter);
    const events = b.move(trooper, { x: 6, y: 2 });
    expect(events.some((e) => e.type === 'attack' && e.reaction)).toBe(true);
    expect(fighter.overwatch).toBe(false);
  });

  it('shooting ends the turn but Action Surge grants another action', () => {
    const b = new Battle(duel, [squad[0]], () => 0, [['claw_trooper']]);
    const [fighter] = b.living('player');
    const [trooper] = b.living('enemy');
    trooper.hp = trooper.maxHp = 99;
    b.useAbility(fighter, 'shoot', trooper);
    expect(fighter.ap).toBe(0);
    expect(b.cannotUse(fighter, 'action_surge')).toBeNull();
    b.useAbility(fighter, 'action_surge');
    expect(fighter.ap).toBe(1);
  });

  it('a bonus action works after the turn ends, once per turn', () => {
    const b = new Battle(duel, [squad[0]], () => 0.99, [['claw_trooper']]);
    const [f] = b.living('player');
    const [t] = b.living('enemy');
    t.hp = t.maxHp = 99;
    b.startPhase('player');
    f.hp -= 5;
    b.useAbility(f, 'shoot', t);
    expect(f.ap).toBe(0);
    expect(f.bonus).toBe(1);
    expect(b.cannotUse(f, 'second_wind')).toBeNull();
    b.useAbility(f, 'second_wind');
    expect(f.bonus).toBe(0);
    expect(f.ap).toBe(0);
    expect(b.cannotUse(f, 'offhand')).toBe('Bonus action spent');
    b.endPhase();
    b.startPhase('player');
    expect(f.bonus).toBe(1);
    expect(f.ap).toBe(2);
  });

  it('an off-hand strike only reaches an enemy beside you and keeps both actions', () => {
    const b = new Battle(duel, [squad[0]], () => 0.99, [['claw_trooper']]);
    const [f] = b.living('player');
    const [t] = b.living('enemy');
    t.hp = t.maxHp = 99;
    b.startPhase('player');
    expect(f.template.abilities).toContain('offhand');
    expect(b.cannotUse(f, 'offhand')).toBe('No valid targets');
    f.pos = { x: t.pos.x - 1, y: t.pos.y };
    b.useAbility(f, 'offhand', t);
    expect(t.hp).toBeLessThan(99);
    expect(f.ap).toBe(2);
    expect(f.bonus).toBe(0);
  });

  it('melee only reaches adjacent enemies, and a Bugbear reaches 10 ft', () => {
    const b = new Battle(duel, [squad[0]], () => 0.01, [['claw_trooper']]);
    const [f] = b.living('player');
    const [t] = b.living('enemy');
    b.startPhase('player');
    f.pos = { x: t.pos.x - 3, y: t.pos.y };
    expect(b.abilityTargets(f, 'strike')).toHaveLength(0);
    f.pos = { x: t.pos.x - 2, y: t.pos.y };
    expect(b.abilityTargets(f, 'strike')).toHaveLength(0);
    f.template = { ...f.template, reach: 2 };
    expect(b.abilityTargets(f, 'strike')).toHaveLength(1);
    f.template = { ...f.template, reach: 1 };
    f.pos = { x: t.pos.x - 1, y: t.pos.y };
    expect(b.abilityTargets(f, 'strike')).toHaveLength(1);
    const bug = newSoldier('bb', 'Grisk', 'fighter');
    bug.race = 'bugbear';
    expect(buildTemplate(bug).reach).toBe(2);
  });

  it('fireball destroys low cover and hurts everyone in the blast', () => {
    const b = new Battle(duel, [squad[1]], () => 0.5, [['claw_trooper']]);
    const [wizard] = b.living('player');
    const [trooper] = b.living('enemy');
    wizard.pos = { x: 3, y: 2 };
    b.useAbility(wizard, 'fireball', { x: 7, y: 1 });
    expect(b.grid.tile({ x: 7, y: 1 })).toBe('floor');
    expect(trooper.hp).toBeLessThan(trooper.maxHp);
  });

  it('a full battle with the enemy AI runs to an end without errors', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = new Battle(SKYBRIDGE, squad, seeded(seed), seed % 2 ? undefined : [['cult_priest', 'dolgaunt', 'cultist'], ['pf_inquisitor', 'pf_zealot', 'aurum_mage', 'aurum_duelist']]);
      for (const e of b.living('enemy')) e.alerted = true;
      for (let turn = 0; turn < 40 && !b.outcome; turn++) {
        // Squad: shoot or strike anything possible, otherwise advance toward an enemy.
        for (const u of b.living('player')) {
          const attack = u.template.abilities.includes('shoot') ? 'shoot' : 'strike';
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
        if (b.outcome) break;
        for (const u of b.units) if (!u.dead) expect(b.grid.isWalkable(u.pos)).toBe(true);
      }
    }
  });
});

describe('abilities and statuses', () => {
  const duel: MapDef = { id: 'duel', name: 'duel', location: 'test', layout: ['##########', '#P.....h.#', '#.......1#', '##########'] };

  it('Action Surge is still usable after the attack that ended the turn', () => {
    // A natural 1: the shot misses, so the battle goes on.
    const b = new Battle(duel, [squad[0]], () => 0.01, [['claw_trooper']]);
    const [f] = b.living('player');
    const [t] = b.living('enemy');
    b.useAbility(f, 'shoot', t);
    expect(f.ap).toBe(0);
    expect(b.hasFreeActionLeft(f)).toBe(true);
    b.useAbility(f, 'action_surge');
    expect(f.ap).toBe(1);
    expect(b.hasFreeActionLeft(f)).toBe(false);
  });

  it('burning deals damage at the start of the victim’s turn', () => {
    const b = new Battle(duel, [squad[0]], () => 0, [['claw_trooper']]);
    const [t] = b.living('enemy');
    b.applyStatus(t, 'burning', 2);
    const events = b.endPhase();
    expect(events.some((e) => e.type === 'damage' && e.unit === t.id)).toBe(true);
    expect(t.hp).toBe(t.maxHp - 2);
  });

  it('unstoppable soldiers shrug off Bound', () => {
    const s = newSoldier('x', 'X', 'fighter');
    for (const t of ['fighter.action_surge', 'fighter.improved_critical', 'fighter.extra_attack', 'veteran.toughness', 'fighter.indomitable']) {
      applyLevelUp(s, 'fighter', t, 'champion');
    }
    const b = new Battle(duel, [{ template: buildTemplate(s), name: 'X' }], () => 0, [['claw_trooper']]);
    const [u] = b.living('player');
    b.applyStatus(u, 'bound', 2);
    expect(b.hasStatus(u, 'bound')).toBe(false);
  });

  it('enemies drop loot into the mission haul', () => {
    // A natural 20 to hit, then the lowest rolls for damage and loot.
    const queue: number[] = [];
    const b = new Battle(duel, [squad[0]], () => queue.shift() ?? 0, [['claw_trooper']]);
    const [f] = b.living('player');
    const [t] = b.living('enemy');
    t.hp = 1;
    queue.push(0.99, 0.99);
    b.useAbility(f, 'shoot', t);
    expect(t.dead).toBe(true);
    expect(b.loot.length).toBe(1);
    expect(f.kills).toBe(1);
  });
});

describe('party items', () => {
  it('shares uses across the squad and runs out', () => {
    const team = squad.slice(0, 2).map((m) => ({ ...m, template: { ...m.template, abilities: [...m.template.abilities, 'use_smoke'] } }));
    const b = new Battle(SKYBRIDGE, team, seeded(3));
    b.partyCharges = { use_smoke: 1 };
    const [a, c] = b.living('player');
    expect(b.cannotUse(a, 'use_smoke')).toBeNull();
    expect(b.useAbility(a, 'use_smoke').length).toBeGreaterThan(0);
    expect(b.partyCharges.use_smoke).toBe(0);
    expect(b.cannotUse(c, 'use_smoke')).toBe('No uses left');
  });
});

describe('d20 attacks', () => {
  const duel: MapDef = { id: 'duel', name: 'duel', location: 'test', layout: ['##########', '#P....1..#', '#........#', '##########'] };

  it('turns aim and defense into d20 + bonus against AC, and a natural 20 always hits', () => {
    const queue: number[] = [];
    const b = new Battle(duel, [squad[0]], () => queue.shift() ?? 0.5, [['claw_trooper']]);
    const [f] = b.living('player');
    const [t] = b.living('enemy');
    t.hp = t.maxHp = 99;
    const hc = b.hitChance(f, t);
    const need = Math.max(2, Math.min(20, hc.d20.ac - hc.d20.bonus));
    if (hc.d20.adv === 0) expect(hc.chance).toBe((21 - need) * 5);
    expect(hc.d20.bonusParts.some(([k]) => /modifier/.test(k))).toBe(true);
    expect(hc.d20.acParts[0]).toEqual(['Base', 10]);
    // A natural 1 misses, a natural 20 hits, whatever the numbers.
    const dice = hc.d20.adv ? 2 : 1;
    queue.push(...Array(dice).fill(0));
    let ev = b.resolveAttack(f, t).find((e) => e.type === 'attack')!;
    expect(ev.type === 'attack' && !ev.hit && ev.roll!.natural === 1).toBe(true);
    queue.length = 0;
    queue.push(...Array(dice).fill(0.99));
    ev = b.resolveAttack(f, t).find((e) => e.type === 'attack')!;
    expect(ev.type === 'attack' && ev.hit && ev.crit && ev.roll!.natural === 20).toBe(true);
  });

  it('gives reaction shots disadvantage', () => {
    const b = new Battle(duel, [squad[0]], () => 0.5, [['claw_trooper']]);
    const [f] = b.living('player');
    const [t] = b.living('enemy');
    const hc = b.hitChance(f, t, { reaction: true });
    expect(hc.d20.adv).toBe(-1);
    expect(hc.d20.advWhy).toContain('Reaction shot');
  });
});

describe('large monsters and damage types', () => {
  const open: MapDef = { id: 'open', name: 'open', location: 'test', layout: ['############', '#P.........#', '#..........#', '#......1...#', '#..........#', '############'] };

  it('fills a 2x2 square, ignores cover and is reached from any side', () => {
    const b = new Battle(open, [squad[0]], () => 0.5, [['bone_colossus']]);
    const [f] = b.living('player');
    const [m] = b.living('enemy');
    expect(b.footprint(m)).toHaveLength(4);
    const corner = { x: m.pos.x + 1, y: m.pos.y + 1 };
    expect(b.unitAt(corner)).toBe(m);
    expect(b.isFree(corner)).toBe(false);
    f.pos = { x: m.pos.x + 2, y: m.pos.y + 1 };
    expect(b.inReach(f, m)).toBe(true);
    expect(b.hitChance(f, m).cover).toBe(0);
  });

  it('halves resisted damage, doubles vulnerable damage, and ignores immune damage', () => {
    const b = new Battle(open, [squad[0]], () => 0.5, [['skeleton']]);
    const [s] = b.living('enemy');
    expect(b.typedDamage(s, 6, 'bludgeoning')).toEqual({ damage: 12, note: 'vulnerable' });
    expect(b.typedDamage(s, 6, 'piercing')).toEqual({ damage: 3, note: 'resisted' });
    expect(b.typedDamage(s, 6, 'poison')).toEqual({ damage: 0, note: 'immune' });
    expect(b.typedDamage(s, 6, 'fire')).toEqual({ damage: 6 });
  });
});

describe('spells', () => {
  const open: MapDef = { id: 'open', name: 'open', location: 'test', layout: ['##############', '#P...........#', '#............#', '#.........111#', '#............#', '##############'] };
  const caster = (cls: string, ...extra: string[]) => {
    const t = buildTemplate(newSoldier('c' + cls, 'Caster', cls));
    t.abilities.push(...extra);
    return { template: t, name: 'Caster', soldierId: 'c' + cls };
  };
  const setup = (cls: string, abilities: string[], enemies: string[], rng: () => number = () => 0.99) => {
    const b = new Battle(open, [caster(cls, ...abilities)], rng, [enemies]);
    const [c] = b.living('player');
    const foes = b.living('enemy');
    c.pos = { x: 2, y: 2 };
    foes.forEach((f, i) => (f.pos = { x: 5 + i, y: 2 }));
    for (const f of foes) f.alerted = true;
    return { b, c, foes };
  };

  it('every casting class starts with at least two spells of its own', () => {
    for (const cls of ['wizard', 'cleric', 'druid', 'warlock', 'bard']) {
      const t = buildTemplate(newSoldier('x', 'X', cls));
      const spells = t.abilities.filter((a) => !['shoot', 'strike', 'overwatch', 'hunker', 'offhand'].includes(a));
      expect(spells.length, cls).toBeGreaterThanOrEqual(2);
    }
  });

  it('Thunderwave hurls nearby enemies away', () => {
    const { b, c, foes } = setup('wizard', ['thunderwave'], ['gibbering_mouther']);
    foes[0].pos = { x: 3, y: 2 };
    const ev = b.useAbility(c, 'thunderwave');
    expect(ev.some((e) => e.type === 'push')).toBe(true);
    expect(foes[0].pos.x).toBe(5);
  });

  it('Chain Lightning arcs between enemies', () => {
    const { b, c } = setup('sorcerer', ['chain_lightning'], ['gibbering_mouther', 'gibbering_mouther', 'gibbering_mouther']);
    const target = b.living('enemy')[0];
    const ev = b.useAbility(c, 'chain_lightning', target);
    const hits = ev.filter((e) => e.type === 'attack');
    expect(hits.length).toBe(3);
    expect(hits.slice(1).every((h) => h.type === 'attack' && h.from)).toBe(true);
  });

  it('Vampiric Touch heals the caster', () => {
    const { b, c, foes } = setup('warlock', ['vampiric_touch'], ['skeleton']);
    foes[0].pos = { x: 3, y: 2 };
    c.hp = 2;
    b.useAbility(c, 'vampiric_touch', foes[0]);
    expect(c.hp).toBeGreaterThan(2);
  });

  it('zones hurt enemies that start their turn inside, then fade', () => {
    const { b, c, foes } = setup('druid', ['moonbeam'], ['skeleton']);
    const hp = foes[0].hp;
    b.useAbility(c, 'moonbeam', foes[0].pos);
    const afterCast = foes[0].hp;
    expect(afterCast).toBeLessThan(hp);
    expect(b.zones).toHaveLength(1);
    b.endPhase();
    expect(foes[0].dead || foes[0].hp < afterCast).toBe(true);
    for (let i = 0; i < 6; i++) b.endPhase();
    expect(b.zones).toHaveLength(0);
  });

  it('Wall of Force raises solid tiles across the line', () => {
    const { b, c } = setup('wizard', ['wall_of_force'], ['skeleton']);
    const ev = b.useAbility(c, 'wall_of_force', { x: 4, y: 2 });
    expect(ev.filter((e) => e.type === 'tile')).toHaveLength(3);
    expect(b.grid.tile({ x: 4, y: 1 })).toBe('wall');
    expect(b.grid.tile({ x: 4, y: 3 })).toBe('wall');
    expect(b.conjured.get('4,2')).toBe('force');
  });

  it('Charmed enemies lose their turn until they are hurt', () => {
    const { b, c, foes } = setup('bard', ['hypnotic_pattern'], ['skeleton']);
    b.useAbility(c, 'hypnotic_pattern', foes[0].pos);
    expect(foes[0].statuses.some((s) => s.id === 'charmed')).toBe(true);
    b.endPhase();
    expect(foes[0].ap).toBe(0);
    b.endPhase();
    b.resolveAttack(c, foes[0], { autoHit: true });
    expect(foes[0].statuses.some((s) => s.id === 'charmed')).toBe(false);
  });

  it('Haste grants an extra action each turn', () => {
    const { b, c } = setup('sorcerer', ['haste'], ['skeleton']);
    b.useAbility(c, 'haste', c);
    b.endPhase();
    b.endPhase();
    expect(c.ap).toBe(3);
  });

  it('large monsters cannot be pushed', () => {
    const { b, c, foes } = setup('warlock', ['repelling_blast'], ['bone_colossus']);
    const before = { ...foes[0].pos };
    b.useAbility(c, 'repelling_blast', foes[0]);
    expect(foes[0].pos).toEqual(before);
  });
});
