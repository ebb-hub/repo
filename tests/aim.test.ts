import { describe, expect, it } from 'vitest';
import { Battle } from '../src/game/battle';
import { MAPS } from '../src/data/maps';
import { buildTemplate, newSoldier } from '../src/game/soldier';

function setup() {
  const s = newSoldier('a1', 'Shot', 'fighter', 'sage');
  const b = new Battle(MAPS.skybridge, [{ template: buildTemplate(s), name: 'Shot', soldierId: 'a1' }], () => 0.99, [['claw_knight']]);
  const me = b.living('player')[0];
  const foe = b.living('enemy')[0];
  foe.pos = { x: me.pos.x + 3, y: me.pos.y };
  foe.alerted = true;
  return { b, me, foe };
}

describe('aimed shots', () => {
  it('costs aim to hit the head and adds crit', () => {
    const { b, me, foe } = setup();
    const torso = b.hitChance(me, foe, { part: 'torso' });
    const head = b.hitChance(me, foe, { part: 'head' });
    expect(head.chance).toBeLessThan(torso.chance);
    expect(head.d20.bonus).toBe(torso.d20.bonus - 4);
    expect(head.d20.critOn).toBeLessThanOrEqual(torso.d20.critOn);
  });

  it('cripples a part once it takes enough damage', () => {
    const { b, me, foe } = setup();
    foe.maxHp = foe.hp = 40;
    for (let i = 0; i < 12 && !b.partCrippled(foe, 'legs'); i++) {
      me.ap = 2;
      b.useAbility(me, 'shoot', foe, 'legs');
    }
    expect(b.partCrippled(foe, 'legs')).toBe(true);
    expect(foe.statuses.some((s) => s.id === 'hobbled')).toBe(true);
  });
});
