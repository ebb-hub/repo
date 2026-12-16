import type { Battle } from './battle';
import { dist, samePos } from './grid';
import type { BattleEvent, Pos, Unit } from './types';

/** Expected value of shooting a target, favouring likely kills. */
function shotValue(b: Battle, u: Unit, t: Unit, from?: Pos): number {
  const hc = b.hitChance(u, t, { from });
  const [lo, hi] = u.template.damage;
  const avg = (lo + hi) / 2;
  const killBonus = t.hp + t.shield <= avg ? 25 : 0;
  return hc.chance + killBonus + (hc.flanked ? 10 : 0);
}

function bestTarget(b: Battle, u: Unit, from: Pos = u.pos): { target: Unit; chance: number; value: number } | null {
  let best: { target: Unit; chance: number; value: number } | null = null;
  for (const t of b.living('player')) {
    if (!b.canSee(u, t.pos, from)) continue;
    const chance = b.hitChance(u, t, { from }).chance;
    const value = shotValue(b, u, t, from);
    if (!best || value > best.value) best = { target: t, chance, value };
  }
  return best;
}

function nearestPlayer(b: Battle, p: Pos): Unit | null {
  let best: Unit | null = null;
  for (const t of b.living('player')) if (!best || dist(t.pos, p) < dist(best.pos, p)) best = t;
  return best;
}

/** Dash toward the nearest squad member, preferring tiles with cover. */
function advance(b: Battle, u: Unit): BattleEvent[] {
  const target = nearestPlayer(b, u.pos);
  if (!target) return [];
  let best: Pos | null = null;
  let bestScore = -Infinity;
  for (const opt of b.moveOptions(u).values()) {
    const s = -dist(opt.pos, target.pos) * 4 + b.scoreTile(u, opt.pos) * 0.3;
    if (s > bestScore) {
      bestScore = s;
      best = opt.pos;
    }
  }
  return best ? b.move(u, best) : [];
}

function meleeTurn(b: Battle, u: Unit): BattleEvent[] {
  const targets = b.abilityTargets(u, 'strike') as Unit[];
  if (targets.length) {
    targets.sort((a, c) => a.hp + a.shield - (c.hp + c.shield));
    return b.useAbility(u, 'strike', targets[0]);
  }
  return advance(b, u);
}

function rangedTurn(b: Battle, u: Unit): BattleEvent[] {
  const events: BattleEvent[] = [];

  if (u.template.abilities.includes('raise_dead') && !b.cannotUse(u, 'raise_dead')) {
    const near = nearestPlayer(b, u.pos);
    if (near && dist(near.pos, u.pos) <= 12) events.push(...b.useAbility(u, 'raise_dead'));
  }

  const here = bestTarget(b, u);
  const safeHere = b.scoreTile(u, u.pos) >= 15;
  if (u.ap >= 2 && here && safeHere && here.chance >= 45) {
    return [...events, ...b.useAbility(u, 'shoot', here.target)];
  }

  if (u.ap >= 1) {
    // Pick the best tile within one action of movement (or stay put).
    let bestPos: Pos = u.pos;
    let bestScore = b.scoreTile(u, u.pos) + (here ? here.value * 0.4 : -20);
    const options = [...b.moveOptions(u).values()].filter((o) => o.ap === 1 || u.ap === 1);
    for (const o of options) {
      const shot = bestTarget(b, u, o.pos);
      const s = b.scoreTile(u, o.pos) + (shot ? shot.value * 0.4 : -20) - o.cost * 0.5;
      if (s > bestScore) {
        bestScore = s;
        bestPos = o.pos;
      }
    }
    const anyShot = options.some((o) => bestTarget(b, u, o.pos)) || here;
    if (!anyShot && u.ap >= 2) return [...events, ...advance(b, u)];
    if (!samePos(bestPos, u.pos)) events.push(...b.move(u, bestPos));
  }

  if (u.dead || b.outcome || u.ap < 1) return events;
  const shot = bestTarget(b, u);
  if (shot && shot.chance >= 30 && !b.cannotUse(u, 'shoot')) events.push(...b.useAbility(u, 'shoot', shot.target));
  else if (!b.cannotUse(u, 'overwatch')) events.push(...b.useAbility(u, 'overwatch'));
  else if (shot && !b.cannotUse(u, 'shoot')) events.push(...b.useAbility(u, 'shoot', shot.target));
  return events;
}

/** Plays one enemy unit's whole turn and returns what happened. */
export function takeEnemyTurn(b: Battle, u: Unit): BattleEvent[] {
  if (u.dead || !u.alerted || b.outcome || u.ap < 1) return [];
  return b.isMelee(u) ? meleeTurn(b, u) : rangedTurn(b, u);
}
