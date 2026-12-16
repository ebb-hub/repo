import { ABILITIES } from '../data/abilities';
import { ENEMIES, ENEMY_LETTERS } from '../data/enemies';
import type { MapDef } from '../data/maps';
import { CARDINALS, EIGHT_DIRS, Grid, chebyshev, dist, key, samePos } from './grid';
import type { AbilityId, BattleEvent, HitChance, Pos, Team, TileType, Unit, UnitTemplate } from './types';

export interface SquadMember {
  template: UnitTemplate;
  name: string;
}

export interface PathNode {
  pos: Pos;
  cost: number;
  prev: string | null;
}

export interface MoveOption {
  pos: Pos;
  cost: number;
  ap: 1 | 2;
}

export type Outcome = 'victory' | 'defeat' | null;

export function parseMap(def: MapDef): {
  grid: Grid;
  playerSpawns: Pos[];
  enemySpawns: { pos: Pos; type: string; pod: number }[];
} {
  const playerSpawns: Pos[] = [];
  const enemySpawns: { pos: Pos; type: string; pod: number }[] = [];
  const tiles: TileType[][] = def.layout.map((row, y) =>
    [...row].map((ch, x): TileType => {
      if (ch === '#') return 'wall';
      if (ch === 'h') return 'low';
      if (ch === 'v') return 'void';
      if (ch === 'P') playerSpawns.push({ x, y });
      const lower = ch.toLowerCase();
      if (ENEMY_LETTERS[lower]) {
        enemySpawns.push({ pos: { x, y }, type: ENEMY_LETTERS[lower], pod: ch === lower ? 1 : 2 });
      }
      return 'floor';
    }),
  );
  return { grid: new Grid(tiles), playerSpawns, enemySpawns };
}

export class Battle {
  grid: Grid;
  units: Unit[] = [];
  turn = 1;
  phase: Team = 'player';
  outcome: Outcome = null;
  private rng: () => number;
  private nextId = 1;

  constructor(map: MapDef, squad: SquadMember[], rng: () => number = Math.random) {
    this.rng = rng;
    const parsed = parseMap(map);
    this.grid = parsed.grid;
    squad.forEach((m, i) => {
      const pos = parsed.playerSpawns[i];
      if (pos) this.spawn(m.template, pos, 'player', 0, m.name);
    });
    for (const e of parsed.enemySpawns) this.spawn(ENEMIES[e.type], e.pos, 'enemy', e.pod);
    this.startPhase('player');
  }

  // ---------------------------------------------------------------- units

  spawn(template: UnitTemplate, pos: Pos, team: Team, pod: number, name?: string): Unit {
    const charges: Unit['charges'] = {};
    for (const a of template.abilities) {
      const c = ABILITIES[a].charges;
      if (c !== undefined) charges[a] = c;
    }
    const unit: Unit = {
      id: `u${this.nextId++}`,
      name: name ?? template.className,
      template,
      team,
      pos: { ...pos },
      hp: template.hp,
      maxHp: template.hp,
      shield: 0,
      ap: 0,
      overwatch: false,
      cooldowns: {},
      charges,
      statuses: [],
      pod,
      alerted: team === 'player',
      dead: false,
    };
    this.units.push(unit);
    return unit;
  }

  unit(id: string): Unit | undefined {
    return this.units.find((u) => u.id === id);
  }

  living(team?: Team): Unit[] {
    return this.units.filter((u) => !u.dead && (!team || u.team === team));
  }

  unitAt(p: Pos): Unit | undefined {
    return this.units.find((u) => !u.dead && samePos(u.pos, p));
  }

  isFree(p: Pos): boolean {
    return this.grid.isWalkable(p) && !this.unitAt(p);
  }

  hasStatus(u: Unit, id: Unit['statuses'][number]['id']): boolean {
    return u.statuses.some((s) => s.id === id);
  }

  mobility(u: Unit): number {
    return this.hasStatus(u, 'bound') ? Math.ceil(u.template.mobility / 2) : u.template.mobility;
  }

  defense(u: Unit): number {
    return u.template.defense + (this.hasStatus(u, 'hunkered') ? 30 : 0);
  }

  canSee(viewer: Unit, p: Pos, from: Pos = viewer.pos): boolean {
    return this.grid.canSee(from, p, viewer.template.sight);
  }

  /** Every tile at least one living squad member can see. */
  playerVision(): Set<string> {
    const seen = new Set<string>();
    const squad = this.living('player');
    for (let y = 0; y < this.grid.height; y++) {
      for (let x = 0; x < this.grid.width; x++) {
        const p = { x, y };
        if (squad.some((u) => this.canSee(u, p))) seen.add(key(p));
      }
    }
    return seen;
  }

  // ---------------------------------------------------------------- movement

  /** Dijkstra over 8 directions. Diagonals may not cut corners. Units block movement. */
  paths(u: Unit, maxCost: number): Map<string, PathNode> {
    const nodes = new Map<string, PathNode>();
    nodes.set(key(u.pos), { pos: u.pos, cost: 0, prev: null });
    const open: PathNode[] = [nodes.get(key(u.pos))!];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost);
      const cur = open.shift()!;
      for (const d of EIGHT_DIRS) {
        const next = { x: cur.pos.x + d.x, y: cur.pos.y + d.y };
        if (!this.isFree(next)) continue;
        const diagonal = d.x !== 0 && d.y !== 0;
        if (diagonal) {
          if (!this.grid.isWalkable({ x: cur.pos.x + d.x, y: cur.pos.y })) continue;
          if (!this.grid.isWalkable({ x: cur.pos.x, y: cur.pos.y + d.y })) continue;
        }
        const cost = cur.cost + (diagonal ? 1.5 : 1);
        if (cost > maxCost) continue;
        const k = key(next);
        const existing = nodes.get(k);
        if (existing && existing.cost <= cost) continue;
        const node = { pos: next, cost, prev: key(cur.pos) };
        nodes.set(k, node);
        open.push(node);
      }
    }
    return nodes;
  }

  moveOptions(u: Unit): Map<string, MoveOption> {
    const result = new Map<string, MoveOption>();
    if (u.ap < 1) return result;
    const mob = this.mobility(u);
    const nodes = this.paths(u, u.ap >= 2 ? mob * 2 : mob);
    for (const [k, n] of nodes) {
      if (n.cost === 0) continue;
      result.set(k, { pos: n.pos, cost: n.cost, ap: n.cost <= mob ? 1 : 2 });
    }
    return result;
  }

  pathTo(u: Unit, dest: Pos, maxCost = 999): Pos[] | null {
    const nodes = this.paths(u, maxCost);
    let node = nodes.get(key(dest));
    if (!node) return null;
    const path: Pos[] = [];
    while (node) {
      path.unshift(node.pos);
      node = node.prev ? nodes.get(node.prev) : undefined;
    }
    return path;
  }

  move(u: Unit, dest: Pos, opts: { free?: boolean; reactions?: boolean; maxCost?: number } = {}): BattleEvent[] {
    const events: BattleEvent[] = [];
    let apCost = 0;
    let maxCost = opts.maxCost ?? 999;
    if (!opts.free) {
      const opt = this.moveOptions(u).get(key(dest));
      if (!opt) return events;
      apCost = opt.ap;
      maxCost = opt.ap * this.mobility(u);
    }
    const path = this.pathTo(u, dest, maxCost);
    if (!path || path.length < 2) return events;
    u.ap = Math.max(0, u.ap - apCost);
    if (apCost === 2) u.ap = 0;

    let segment: Pos[] = [path[0]];
    const flush = () => {
      if (segment.length > 1) events.push({ type: 'move', unit: u.id, path: segment });
      segment = [u.pos];
    };
    for (let i = 1; i < path.length; i++) {
      u.pos = { ...path[i] };
      segment.push(u.pos);
      if (opts.reactions === false) continue;
      for (const w of this.living(u.team === 'player' ? 'enemy' : 'player')) {
        if (!w.overwatch || !w.alerted || u.dead) continue;
        if (!this.canSee(w, u.pos)) continue;
        flush();
        w.overwatch = false;
        events.push({ type: 'log', text: `${w.name} reacts on overwatch!` });
        events.push(...this.resolveAttack(w, u, { reaction: true }));
      }
      if (u.dead || this.outcome) break;
    }
    flush();
    if (u.team === 'player' && !u.dead) events.push(...this.checkAlerts());
    return events;
  }

  // ---------------------------------------------------------------- combat

  isMelee(u: Unit): boolean {
    return u.template.abilities.includes('strike');
  }

  hitChance(att: Unit, tgt: Unit, opts: { reaction?: boolean; melee?: boolean; from?: Pos } = {}): HitChance {
    const from = opts.from ?? att.pos;
    const breakdown: [string, number][] = [['Aim', att.template.aim]];
    let chance = att.template.aim;
    let cover: 0 | 1 | 2 = 0;
    if (this.hasStatus(att, 'bound')) {
      breakdown.push(['Bound', -20]);
      chance -= 20;
    }
    if (opts.melee) {
      breakdown.push(['Melee', 15]);
      chance += 15;
    } else {
      cover = this.grid.coverAgainst(tgt.pos, from);
      if (cover === 2) breakdown.push(['Full cover', -40]);
      if (cover === 1) breakdown.push(['Half cover', -20]);
      chance -= cover === 2 ? 40 : cover === 1 ? 20 : 0;
      const d = dist(from, tgt.pos);
      if (d <= 2) {
        breakdown.push(['Close range', 10]);
        chance += 10;
      } else if (d > att.template.range) {
        const pen = Math.ceil(d - att.template.range) * 8;
        breakdown.push(['Long range', -pen]);
        chance -= pen;
      }
    }
    const def = this.defense(tgt);
    if (def) {
      breakdown.push(['Defense', -def]);
      chance -= def;
    }
    if (opts.reaction) {
      const before = chance;
      chance = Math.floor(chance * 0.7);
      breakdown.push(['Reaction shot', chance - before]);
    }
    chance = Math.max(1, Math.min(100, chance));
    const flanked = !opts.melee && cover === 0;
    let crit = opts.reaction ? 0 : att.template.crit + (flanked ? 40 : 0);
    crit = Math.max(0, Math.min(100, crit));
    return { chance, crit, cover, flanked, breakdown };
  }

  rollDamage(att: Unit): number {
    const [lo, hi] = att.template.damage;
    const base = lo + Math.floor(this.rng() * (hi - lo + 1));
    return base + (this.hasStatus(att, 'rite') ? 2 : 0);
  }

  private applyDamage(tgt: Unit, amount: number): { hpAfter: number; shieldAfter: number } {
    const absorbed = Math.min(tgt.shield, amount);
    tgt.shield -= absorbed;
    tgt.hp = Math.max(0, tgt.hp - (amount - absorbed));
    return { hpAfter: tgt.hp, shieldAfter: tgt.shield };
  }

  private afterDamage(tgt: Unit): BattleEvent[] {
    const events: BattleEvent[] = [];
    if (tgt.hp <= 0 && !tgt.dead) {
      tgt.dead = true;
      tgt.overwatch = false;
      events.push({ type: 'death', unit: tgt.id });
      events.push({ type: 'log', text: `${tgt.name} is down.` });
      this.checkOutcome();
    }
    if (tgt.team === 'enemy' && !tgt.alerted) events.push(...this.alertPod(tgt.pod));
    return events;
  }

  resolveAttack(att: Unit, tgt: Unit, opts: { reaction?: boolean; melee?: boolean } = {}): BattleEvent[] {
    const hc = this.hitChance(att, tgt, opts);
    const hit = this.rng() * 100 < hc.chance;
    const crit = hit && this.rng() * 100 < hc.crit;
    let damage = 0;
    let after = { hpAfter: tgt.hp, shieldAfter: tgt.shield };
    if (hit) {
      damage = this.rollDamage(att) + (crit ? 2 : 0);
      after = this.applyDamage(tgt, damage);
    }
    const events: BattleEvent[] = [
      {
        type: 'attack',
        attacker: att.id,
        target: tgt.id,
        hit,
        crit,
        damage,
        chance: hc.chance,
        reaction: !!opts.reaction,
        melee: !!opts.melee,
        ...after,
      },
      {
        type: 'log',
        text: hit
          ? `${att.name} ${crit ? 'CRITS' : 'hits'} ${tgt.name} for ${damage} (${hc.chance}%).`
          : `${att.name} misses ${tgt.name} (${hc.chance}%).`,
      },
    ];
    events.push(...this.afterDamage(tgt));
    return events;
  }

  /** Where a melee unit would step to reach the target this turn, or null. */
  strikePlan(u: Unit, tgt: Unit): Pos | null {
    if (chebyshev(u.pos, tgt.pos) === 1) return u.pos;
    if (u.ap < 1) return null;
    const nodes = this.paths(u, this.mobility(u));
    let best: PathNode | null = null;
    for (const n of nodes.values()) {
      if (chebyshev(n.pos, tgt.pos) !== 1) continue;
      if (!best || n.cost < best.cost) best = n;
    }
    return best ? best.pos : null;
  }

  // ---------------------------------------------------------------- alerts

  alertPod(pod: number): BattleEvent[] {
    const members = this.living('enemy').filter((e) => e.pod === pod && !e.alerted);
    if (!members.length) return [];
    for (const m of members) m.alerted = true;
    const events: BattleEvent[] = [{ type: 'alert', pod }, { type: 'log', text: 'Enemy squad spotted! They scramble for cover.' }];
    for (const m of members) {
      const dest = this.bestCoverTile(m, this.mobility(m));
      if (dest && !samePos(dest, m.pos)) events.push(...this.move(m, dest, { free: true, reactions: false, maxCost: this.mobility(m) }));
    }
    return events;
  }

  checkAlerts(): BattleEvent[] {
    const events: BattleEvent[] = [];
    const squad = this.living('player');
    for (const e of this.living('enemy')) {
      if (e.alerted) continue;
      if (squad.some((p) => this.canSee(e, p.pos) || this.canSee(p, e.pos))) events.push(...this.alertPod(e.pod));
    }
    return events;
  }

  /** Scores a tile for an enemy: good cover against the squad, not flanked, keeps a sensible distance. */
  scoreTile(u: Unit, p: Pos): number {
    const squad = this.living('player');
    if (!squad.length) return 0;
    let score = 0;
    let seenBy = 0;
    let worstCover = 2;
    for (const s of squad) {
      if (!this.grid.canSee(s.pos, p, s.template.sight)) continue;
      seenBy++;
      worstCover = Math.min(worstCover, this.grid.coverAgainst(p, s.pos));
    }
    if (seenBy === 0) score += 10;
    else score += worstCover === 0 ? -40 : worstCover === 1 ? 15 : 30;
    const nearest = Math.min(...squad.map((s) => dist(s.pos, p)));
    if (this.isMelee(u)) score -= nearest * 3;
    else score -= Math.abs(nearest - 6) * 2;
    return score;
  }

  bestCoverTile(u: Unit, maxCost: number): Pos | null {
    const nodes = this.paths(u, maxCost);
    let best: Pos | null = null;
    let bestScore = -Infinity;
    for (const n of nodes.values()) {
      const s = this.scoreTile(u, n.pos) - n.cost * 0.5;
      if (s > bestScore) {
        bestScore = s;
        best = n.pos;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- abilities

  abilityTargets(u: Unit, id: AbilityId): (Unit | Pos)[] {
    const def = ABILITIES[id];
    const foes = this.living(u.team === 'player' ? 'enemy' : 'player');
    const friends = this.living(u.team);
    switch (id) {
      case 'shoot':
        return foes.filter((f) => this.canSee(u, f.pos));
      case 'strike':
        return foes.filter((f) => this.strikePlan(u, f) !== null);
      case 'blood_curse':
        return foes.filter((f) => dist(u.pos, f.pos) <= (def.range ?? 9) && this.canSee(u, f.pos));
      case 'arcane_infusion':
        return friends.filter((f) => dist(u.pos, f.pos) <= (def.range ?? 6) && this.canSee(u, f.pos));
      case 'healing_salve':
        return friends.filter((f) => dist(u.pos, f.pos) <= (def.range ?? 1.5) && f.hp < f.maxHp);
      case 'fireball':
      case 'misty_step': {
        const out: Pos[] = [];
        const range = def.range ?? 5;
        for (let y = 0; y < this.grid.height; y++) {
          for (let x = 0; x < this.grid.width; x++) {
            const p = { x, y };
            if (dist(u.pos, p) > range || samePos(p, u.pos)) continue;
            if (id === 'misty_step' && !this.isFree(p)) continue;
            if (id === 'fireball' && this.grid.tile(p) === 'wall') continue;
            if (this.canSee(u, p)) out.push(p);
          }
        }
        return out;
      }
      case 'raise_dead':
        return EIGHT_DIRS.map((d) => ({ x: u.pos.x + d.x, y: u.pos.y + d.y })).filter((p) => this.isFree(p));
      default:
        return [];
    }
  }

  /** Returns a reason the ability can't be used, or null if it can. */
  cannotUse(u: Unit, id: AbilityId): string | null {
    const def = ABILITIES[id];
    if (u.dead) return 'Down';
    if (this.outcome) return 'Battle over';
    if (this.phase !== u.team) return 'Not your turn';
    if (!u.template.abilities.includes(id)) return 'Unknown ability';
    if (u.ap < def.apCost || (def.apCost === 0 && id !== 'action_surge' && u.ap < 1)) return 'No actions left';
    const cd = u.cooldowns[id] ?? 0;
    if (cd > 0) return `Ready in ${cd} turn${cd > 1 ? 's' : ''}`;
    if (def.charges !== undefined && (u.charges[id] ?? 0) <= 0) return 'No uses left';
    if (id === 'second_wind' && u.hp >= u.maxHp) return 'Already at full health';
    if (id === 'overwatch' && u.overwatch) return 'Already on overwatch';
    if (def.target !== 'none' || id === 'raise_dead') {
      if (!this.abilityTargets(u, id).length) return 'No valid targets';
    }
    return null;
  }

  useAbility(u: Unit, id: AbilityId, target?: Unit | Pos): BattleEvent[] {
    if (this.cannotUse(u, id)) return [];
    const def = ABILITIES[id];
    const events: BattleEvent[] = [];
    const tUnit = target && 'id' in target ? target : undefined;
    const tPos = target ? ('id' in target ? target.pos : target) : undefined;

    if (def.target !== 'none') {
      const valid = this.abilityTargets(u, id).some((t) =>
        'id' in t ? t.id === tUnit?.id : tPos !== undefined && samePos(t, tPos),
      );
      if (!valid) return [];
    }

    u.ap -= def.apCost;
    if (def.cooldown) u.cooldowns[id] = def.cooldown;
    if (def.charges !== undefined) u.charges[id] = (u.charges[id] ?? 1) - 1;

    switch (id) {
      case 'shoot':
        events.push(...this.resolveAttack(u, tUnit!));
        break;
      case 'strike': {
        const dest = this.strikePlan(u, tUnit!);
        if (dest && !samePos(dest, u.pos)) events.push(...this.move(u, dest, { free: true, maxCost: this.mobility(u) }));
        if (!u.dead && !tUnit!.dead) events.push(...this.resolveAttack(u, tUnit!, { melee: true }));
        break;
      }
      case 'overwatch':
        u.overwatch = true;
        events.push({ type: 'status', unit: u.id, text: 'Overwatch' });
        break;
      case 'hunker':
        u.statuses.push({ id: 'hunkered', turns: 1 });
        events.push({ type: 'status', unit: u.id, text: 'Hunkered' });
        break;
      case 'action_surge':
        u.ap += 1;
        events.push({ type: 'status', unit: u.id, text: 'Action Surge!' });
        break;
      case 'second_wind':
        events.push(this.heal(u, 4));
        break;
      case 'healing_salve':
        events.push(this.heal(tUnit!, 5));
        break;
      case 'arcane_infusion':
        tUnit!.shield = Math.min(6, tUnit!.shield + 4);
        events.push({ type: 'shield', unit: tUnit!.id, amount: 4, shieldAfter: tUnit!.shield });
        break;
      case 'crimson_rite':
        u.hp = Math.max(1, u.hp - 1);
        u.statuses = u.statuses.filter((s) => s.id !== 'rite');
        u.statuses.push({ id: 'rite', turns: 3 });
        events.push({ type: 'damage', unit: u.id, damage: 1, hpAfter: u.hp, shieldAfter: u.shield });
        events.push({ type: 'status', unit: u.id, text: 'Crimson Rite' });
        break;
      case 'blood_curse':
        tUnit!.statuses = tUnit!.statuses.filter((s) => s.id !== 'bound');
        tUnit!.statuses.push({ id: 'bound', turns: 2 });
        events.push({ type: 'status', unit: tUnit!.id, text: 'Bound' });
        events.push({ type: 'log', text: `${u.name} binds ${tUnit!.name} with a blood curse.` });
        if (tUnit!.team === 'enemy' && !tUnit!.alerted) events.push(...this.alertPod(tUnit!.pod));
        break;
      case 'fireball':
        events.push(...this.fireball(u, tPos!));
        break;
      case 'misty_step':
        u.pos = { ...tPos! };
        events.push({ type: 'teleport', unit: u.id, to: u.pos });
        if (u.team === 'player') events.push(...this.checkAlerts());
        break;
      case 'raise_dead': {
        const spot = this.abilityTargets(u, 'raise_dead')[0] as Pos;
        const sk = this.spawn(ENEMIES.skeleton, spot, u.team, u.pod);
        sk.alerted = true;
        events.push({ type: 'spawn', unit: sk.id }, { type: 'log', text: `${u.name} raises a skeleton!` });
        break;
      }
    }
    if (def.endsTurn) u.ap = 0;
    return events;
  }

  private heal(u: Unit, amount: number): BattleEvent {
    const before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + amount);
    return { type: 'heal', unit: u.id, amount: u.hp - before, hpAfter: u.hp };
  }

  private fireball(caster: Unit, center: Pos): BattleEvent[] {
    const events: BattleEvent[] = [{ type: 'aoe', center, radius: 1 }];
    const hurt: Unit[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const p = { x: center.x + dx, y: center.y + dy };
        if (this.grid.tile(p) === 'low') {
          this.grid.setTile(p, 'floor');
          events.push({ type: 'tile', pos: p, tile: 'floor' });
        }
        const victim = this.unitAt(p);
        if (victim) hurt.push(victim);
      }
    }
    events.push({ type: 'log', text: `${caster.name} hurls a Fireball!` });
    for (const v of hurt) {
      const dmg = 3 + Math.floor(this.rng() * 3);
      const after = this.applyDamage(v, dmg);
      events.push({ type: 'damage', unit: v.id, damage: dmg, ...after });
      events.push({ type: 'log', text: `${v.name} takes ${dmg} fire damage.` });
      events.push(...this.afterDamage(v));
    }
    return events;
  }

  // ---------------------------------------------------------------- turns

  startPhase(team: Team): void {
    this.phase = team;
    for (const u of this.living(team)) {
      u.ap = 2;
      u.overwatch = false;
      u.statuses = u.statuses.filter((s) => s.id !== 'hunkered');
      for (const k of Object.keys(u.cooldowns) as AbilityId[]) {
        u.cooldowns[k] = Math.max(0, (u.cooldowns[k] ?? 0) - 1);
      }
    }
  }

  /** Ends the current side's turn and starts the other side's. */
  endPhase(): void {
    for (const u of this.living(this.phase)) {
      u.statuses = u.statuses
        .map((s) => (s.id === 'hunkered' ? s : { ...s, turns: s.turns - 1 }))
        .filter((s) => s.turns > 0);
    }
    const next: Team = this.phase === 'player' ? 'enemy' : 'player';
    if (next === 'player') this.turn++;
    this.startPhase(next);
  }

  checkOutcome(): void {
    if (this.outcome) return;
    if (!this.living('enemy').length) this.outcome = 'victory';
    else if (!this.living('player').length) this.outcome = 'defeat';
  }

  neighbors(p: Pos): Pos[] {
    return CARDINALS.map((d) => ({ x: p.x + d.x, y: p.y + d.y }));
  }
}
