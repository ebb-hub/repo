import type { Battle } from './battle';
import { dist, samePos } from './grid';
import { ABILITIES } from '../data/abilities';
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
  const support = supportAction(b, u);
  if (support.length && (u.dead || u.ap < 1)) return support;
  const weakest = (list: Unit[]) => list.sort((a, c) => a.hp + a.shield - (c.hp + c.shield))[0];
  const targets = b.abilityTargets(u, 'strike') as Unit[];
  if (targets.length) return [...support, ...b.useAbility(u, 'strike', weakest(targets))];
  // Close to melee range with one action, then strike with the other.
  if (u.ap >= 2) {
    const reachable = b
      .living('player')
      .map((p) => ({ p, at: b.approachFor(u, p, b.mobility(u)) }))
      .filter((x): x is { p: Unit; at: Pos } => !!x.at);
    if (reachable.length) {
      const pick = reachable.sort((a, c) => a.p.hp + a.p.shield - (c.p.hp + c.p.shield))[0];
      const events = [...support, ...b.move(u, pick.at)];
      if (!u.dead && !b.outcome && !b.cannotUse(u, 'strike') && b.inReach(u, pick.p)) events.push(...b.useAbility(u, 'strike', pick.p));
      return events;
    }
  }
  return [...support, ...advance(b, u)];
}

/** Uses at most one special ability (heals, wards, curses, blasts, summons) if it is worth it. */
function supportAction(b: Battle, u: Unit): BattleEvent[] {
  const near = nearestPlayer(b, u.pos);
  if (!near) return [];
  for (const id of u.template.abilities) {
    if (['shoot', 'strike', 'overwatch', 'hunker'].includes(id) || b.cannotUse(u, id)) continue;
    const def = ABILITIES[id];
    const kinds = def.effects.map((e) => e.kind);
    const targets = b.abilityTargets(u, id);
    if (kinds.includes('summon') && dist(near.pos, u.pos) <= 12) return b.useAbility(u, id);
    if (def.target === 'ally' && kinds.includes('heal')) {
      const hurt = (targets as Unit[]).filter((t) => t.hp <= t.maxHp * 0.6).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp)[0];
      if (hurt) return b.useAbility(u, id, hurt);
    }
    if (def.target === 'ally' && kinds.includes('shield')) {
      const exposed = (targets as Unit[]).filter((t) => t.shield === 0 && b.living('player').some((p) => b.canSee(p, t.pos)));
      if (exposed.length) return b.useAbility(u, id, exposed[0]);
    }
    if (def.target === 'enemy' && !def.effects.some((e) => e.kind === 'attack')) {
      const best = (targets as Unit[]).sort((a, c) => c.hp - a.hp)[0];
      if (best) return b.useAbility(u, id, best);
    }
    if (def.target === 'tile') {
      let bestTile: Pos | null = null;
      let bestCount = 1;
      for (const p of targets as Pos[]) {
        let count = 0;
        for (const unit of b.living()) {
          if (Math.max(Math.abs(unit.pos.x - p.x), Math.abs(unit.pos.y - p.y)) > 1) continue;
          count += unit.team === 'player' ? 1 : -1;
        }
        if (count > bestCount) {
          bestCount = count;
          bestTile = p;
        }
      }
      if (bestTile) return b.useAbility(u, id, bestTile);
    }
  }
  return [];
}

function rangedTurn(b: Battle, u: Unit): BattleEvent[] {
  const events: BattleEvent[] = [...supportAction(b, u)];
  if (u.dead || b.outcome || u.ap < 1) return events;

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
  if (u.dead || !u.alerted || b.outcome || u.ap < 1 || u.template.mobility === 0 && !u.template.abilities.includes('shoot')) return [];
  return b.isMelee(u) ? meleeTurn(b, u) : rangedTurn(b, u);
}
