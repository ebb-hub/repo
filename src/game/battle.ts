import { ABILITIES } from '../data/abilities';
import { scaleEnemy, ENEMIES, SUMMONS } from '../data/enemies';
import type { MapDef } from '../data/maps';
import { STATUSES } from '../data/statuses';
import { PARTS } from '../data/bodyparts';
import { MAT, MONSTER_PARTS } from '../data/materials';
import { armorClass, toHitBonus } from './d20';
import { UNDEAD_DEFENSE, damageTypeOf } from '../data/damage';
import { CARDINALS, EIGHT_DIRS, Grid, chebyshev, dist, key, samePos } from './grid';
import type {
  AbilityDef,
  AbilityId,
  BattleEvent,
  BodyPart,
  Effect,
  HitChance,
  D20Roll,
  DamageType,
  PassiveFlag,
  Pos,
  StatusId,
  Team,
  TileType,
  Unit,
  UnitTemplate,
} from './types';

export interface SquadMember {
  template: UnitTemplate;
  name: string;
  soldierId?: string;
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

export interface Zone {
  id: number;
  name: string;
  tiles: Pos[];
  team: Team;
  dtype: DamageType;
  damage: [number, number];
  status?: [StatusId, number];
  turns: number;
}

/** Elemental types Chaos Bolt and other wild magic pick from. */
const WILD_TYPES: DamageType[] = ['fire', 'cold', 'lightning', 'thunder', 'acid', 'poison', 'psychic', 'force'];

interface AttackOpts {
  /** Chain spells: the unit the arc jumps from. */
  arcFrom?: string;
  reaction?: boolean;
  melee?: boolean;
  aim?: number;
  damage?: number;
  crit?: number;
  autoHit?: boolean;
  status?: [StatusId, number];
  dtype?: DamageType;
  from?: Pos;
  /** Aimed shot: the body part targeted (ranged attacks only). */
  part?: BodyPart;
}

/** Enemy groups used when a map is loaded without a mission (tests, quick play). */
export const DEFAULT_PODS = [
  ['claw_trooper', 'claw_necromancer', 'claw_trooper'],
  ['claw_knight', 'skeleton', 'claw_necromancer', 'skeleton'],
];

export function parseMap(def: MapDef): { grid: Grid; playerSpawns: Pos[]; podSpawns: Pos[][] } {
  const playerSpawns: Pos[] = [];
  const podSpawns: Pos[][] = [[], [], []];
  const tiles: TileType[][] = def.layout.map((row, y) =>
    [...row].map((ch, x): TileType => {
      if (ch === '#') return 'wall';
      if (ch === 'h') return 'low';
      if (ch === 'v') return 'void';
      if (ch === 'P') playerSpawns.push({ x, y });
      if (ch >= '1' && ch <= '3') podSpawns[Number(ch) - 1].push({ x, y });
      return 'floor';
    }),
  );
  return { grid: new Grid(tiles), playerSpawns, podSpawns };
}

const ATTACKS = (def: AbilityDef) => def.effects.filter((e): e is Extract<Effect, { kind: 'attack' }> => e.kind === 'attack');

export class Battle {
  grid: Grid;
  units: Unit[] = [];
  turn = 1;
  phase: Team = 'player';
  outcome: Outcome = null;
  /** Items dropped by fallen enemies, collected on victory. */
  loot: string[] = [];
  private rng: () => number;
  private nextId = 1;

  /** Enemy level (1-12): every enemy, summons included, is scaled to it. */
  threat: number;
  /** Uses left of each party item ability, shared by the whole squad this mission. */
  partyCharges: Record<string, number> = {};
  /** Lingering spell zones (Spike Growth, Moonbeam...): they hurt the other side at the start of its turn. */
  zones: Zone[] = [];
  /** Tiles raised by spells, and how they should look. */
  conjured = new Map<string, 'force' | 'thorns' | 'stone'>();
  private nextZone = 1;

  constructor(map: MapDef, squad: SquadMember[], rng: () => number = Math.random, pods: string[][] = DEFAULT_PODS, threat = 1) {
    this.rng = rng;
    this.threat = threat;
    const parsed = parseMap(map);
    this.grid = parsed.grid;
    // Older hand-made maps have five spawn points; a sixth soldier lands on the nearest free floor.
    while (parsed.playerSpawns.length < squad.length) {
      const taken = (p: Pos) => parsed.playerSpawns.some((q) => q.x === p.x && q.y === p.y) || parsed.podSpawns.some((pod) => pod.some((q) => q.x === p.x && q.y === p.y));
      const from = parsed.playerSpawns[0] ?? { x: 1, y: 1 };
      let best: Pos | null = null;
      for (let y = 0; y < this.grid.height; y++)
        for (let x = 0; x < this.grid.width; x++) {
          const p = { x, y };
          if (this.grid.tile(p) !== 'floor' || taken(p)) continue;
          if (!best || Math.abs(x - from.x) + Math.abs(y - from.y) < Math.abs(best.x - from.x) + Math.abs(best.y - from.y)) best = p;
        }
      if (!best) break;
      parsed.playerSpawns.push(best);
    }
    squad.forEach((m, i) => {
      const pos = parsed.playerSpawns[i];
      if (!pos) return;
      const u = this.spawn(m.template, pos, 'player', 0, m.name);
      u.soldierId = m.soldierId;
    });
    pods.forEach((types, podIndex) => {
      const spots = parsed.podSpawns[podIndex] ?? [];
      types.forEach((type, i) => {
        const t = ENEMIES[type];
        const at = t && spots[i] ? this.fitNear(t, spots[i]) : null;
        if (t && at) this.spawn(t, at, 'enemy', podIndex + 1);
      });
    });
    this.startPhase('player');
  }

  // ---------------------------------------------------------------- units

  spawn(template: UnitTemplate, pos: Pos, team: Team, pod: number, name?: string): Unit {
    if (team === 'enemy') template = scaleEnemy(template, this.threat);
    const charges: Unit['charges'] = {};
    for (const a of template.abilities) {
      const c = ABILITIES[a]?.charges;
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
      shield: template.shieldStart ?? 0,
      ap: 0,
      bonus: 0,
      actedThisTurn: false,
      quickDrawUsed: false,
      relentlessUsed: false,
      overwatch: false,
      cooldowns: {},
      charges,
      statuses: [],
      pod,
      alerted: team === 'player',
      dead: false,
      kills: 0,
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

  /** Large monsters fill a 2x2 square, anchored at their top-left tile. */
  size(u: Unit | UnitTemplate): number {
    return ('template' in u ? u.template : u).size ?? 1;
  }

  footprint(u: Unit | UnitTemplate, at: Pos = 'pos' in u ? u.pos : { x: 0, y: 0 }): Pos[] {
    const n = this.size(u);
    const out: Pos[] = [];
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) out.push({ x: at.x + dx, y: at.y + dy });
    return out;
  }

  unitAt(p: Pos): Unit | undefined {
    return this.units.find((u) => !u.dead && (samePos(u.pos, p) || (this.size(u) > 1 && p.x >= u.pos.x && p.y >= u.pos.y && p.x < u.pos.x + this.size(u) && p.y < u.pos.y + this.size(u))));
  }

  isFree(p: Pos, ignore?: Unit): boolean {
    if (!this.grid.isWalkable(p)) return false;
    const who = this.unitAt(p);
    return !who || who === ignore;
  }

  /** True when the unit's whole footprint would fit with its anchor at `at`. */
  fits(u: Unit | UnitTemplate, at: Pos): boolean {
    return this.footprint(u, at).every((p) => this.isFree(p, 'pos' in u ? u : undefined));
  }

  /** The nearest anchor to `p` where a unit of this size fits, searching outward a few tiles. */
  fitNear(t: UnitTemplate, p: Pos): Pos | null {
    for (let r = 0; r <= 4; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const q = { x: p.x + dx, y: p.y + dy };
          if (this.fits(t, q)) return q;
        }
    return null;
  }

  /** The tile of a unit's footprint closest to a point. */
  nearestTile(u: Unit, from: Pos): Pos {
    let best = u.pos;
    for (const p of this.footprint(u)) if (chebyshev(p, from) < chebyshev(best, from) || (chebyshev(p, from) === chebyshev(best, from) && dist(p, from) < dist(best, from))) best = p;
    return best;
  }

  /** Seeing any part of a Large monster is enough to target it. */
  canSeeUnit(viewer: Unit, t: Unit, from: Pos = viewer.pos): boolean {
    return this.footprint(t).some((p) => this.canSee(viewer, p, from));
  }

  hasStatus(u: Unit, id: StatusId): boolean {
    return u.statuses.some((s) => s.id === id);
  }

  hasFlag(u: Unit, f: PassiveFlag): boolean {
    return !!u.template.flags?.includes(f);
  }

  private statusSum(u: Unit, field: 'aim' | 'defense' | 'damage' | 'crit' | 'exposed'): number {
    return u.statuses.reduce((n, s) => n + (STATUSES[s.id][field] ?? 0), 0);
  }

  mobility(u: Unit): number {
    let m = u.template.mobility;
    for (const s of u.statuses) m *= STATUSES[s.id].mobility ?? 1;
    return Math.ceil(m);
  }

  inCover(u: Unit): boolean {
    return this.grid.coverSides(u.pos).length > 0;
  }

  defense(u: Unit): number {
    return u.template.defense + this.statusSum(u, 'defense') + (this.hasFlag(u, 'cover_master') && this.inCover(u) ? 10 : 0);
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

  /** Enemies on overwatch that would fire at `u` if it stepped onto `p`. */
  overwatchThreats(u: Unit, p: Pos, onlyVisible?: Set<string>): Unit[] {
    return this.living(u.team === 'player' ? 'enemy' : 'player').filter(
      (w) => w.overwatch && w.alerted && (!onlyVisible || onlyVisible.has(key(w.pos))) && this.canSee(w, p),
    );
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
        if (!this.fits(u, next)) continue;
        const diagonal = d.x !== 0 && d.y !== 0;
        if (diagonal) {
          const side1 = { x: cur.pos.x + d.x, y: cur.pos.y };
          const side2 = { x: cur.pos.x, y: cur.pos.y + d.y };
          if (!this.footprint(u, side1).every((p) => this.grid.isWalkable(p))) continue;
          if (!this.footprint(u, side2).every((p) => this.grid.isWalkable(p))) continue;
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
    const mob = this.mobility(u);
    if (u.ap < 1 || mob <= 0) return result;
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
    if (!opts.free) u.actedThisTurn = true;

    let segment: Pos[] = [path[0]];
    const flush = () => {
      if (segment.length > 1) events.push({ type: 'move', unit: u.id, path: segment });
      segment = [u.pos];
    };
    for (let i = 1; i < path.length; i++) {
      u.pos = { ...path[i] };
      segment.push(u.pos);
      if (opts.reactions === false) continue;
      for (const w of this.overwatchThreats(u, u.pos)) {
        if (u.dead) break;
        flush();
        w.overwatch = false;
        events.push({ type: 'log', text: `${w.name} reacts on overwatch!` });
        events.push(...this.resolveAttack(w, u, { reaction: true, melee: this.isMelee(w) && chebyshev(w.pos, u.pos) === 1 }));
      }
      if (u.dead || this.outcome) break;
    }
    flush();
    if (u.team === 'player' && !u.dead) events.push(...this.checkAlerts());
    return events;
  }

  // ---------------------------------------------------------------- combat

  isMelee(u: Unit): boolean {
    return u.template.abilities.includes('strike') && !u.template.abilities.includes('shoot');
  }

  /** The weapon numbers for an attack: the melee weapon for melee attacks when the unit carries both. */
  profile(att: Unit, melee?: boolean): { aim: number; damage: [number, number]; crit: number; range: number; onHit?: [StatusId, number] } {
    return melee && att.template.melee ? att.template.melee : att.template;
  }

  /**
   * The odds of an attack, as a d20 roll: d20 + attack bonus against the target's armour class.
   * Aim and defense are kept in 5% steps, so every 5 points is one point on the die. Cover adds
   * to AC as in D&D (+2 half, +5 full), long range and reaction shots roll with disadvantage,
   * a natural 20 always hits and crits, and a natural 1 always misses.
   */
  hitChance(att: Unit, tgt: Unit, opts: AttackOpts = {}): HitChance {
    const from = opts.from ?? att.pos;
    const w = this.profile(att, opts.melee);
    const d = (pct: number) => Math.round(pct / 5);
    const toHit = (w as { toHit?: [string, number][] }).toHit ?? null;
    const bonusParts: [string, number][] = toHit ? toHit.map(([k, v]) => [k, v] as [string, number]) : [['Attack bonus', toHitBonus(w.aim)]];
    const acParts: [string, number][] = [['Base', 10]];
    const advWhy: string[] = [];
    let adv = 0;
    const plus = (label: string, pct: number) => {
      const v = d(pct);
      if (v) bonusParts.push([label, v]);
    };
    const armour = (label: string, v: number) => {
      if (v) acParts.push([label, v]);
    };
    const aimAt = this.nearestTile(tgt, from);
    // Large monsters are too big to hide behind anything.
    let cover: 0 | 1 | 2 = this.size(tgt) > 1 ? 0 : this.grid.coverAgainst(tgt.pos, from);
    plus('Ability', opts.aim ?? 0);
    const part = !opts.melee && opts.part && opts.part !== 'torso' ? PARTS[opts.part] : null;
    if (part) plus(`${part.name} shot`, part.aim);
    plus('Status', this.statusSum(att, 'aim'));
    if (!opts.reaction && this.hasFlag(att, 'steady_aim') && !att.actedThisTurn) plus('Steady aim', 10);
    if (this.hasFlag(att, 'executioner') && tgt.hp <= tgt.maxHp / 2) plus('Wounded target', 15);
    armour('Exposed', -d(this.statusSum(tgt, 'exposed')));
    if (opts.melee) {
      plus('Melee', 15);
      cover = 0;
    } else {
      if (cover === 2) armour('Full cover', 5);
      if (cover === 1) armour('Half cover', 2);
      const dd = dist(from, aimAt);
      if (this.size(tgt) > 1) plus('Large target', 10);
      if (dd <= 2) plus('Close range', 10);
      else if (dd > w.range && !this.hasFlag(att, 'sharpshooter')) {
        adv -= 1;
        advWhy.push('Long range');
      }
    }
    armour('Defense', armorClass(this.defense(tgt)) - 10);
    if (opts.reaction) {
      if (this.hasFlag(tgt, 'evasive')) armour('Evasive', 4);
      armour('Stealth', d(tgt.template.reactionDefense ?? 0));
      if (!this.hasFlag(att, 'sentinel')) {
        adv -= 1;
        advWhy.push('Reaction shot');
      }
    }
    const bonus = bonusParts.reduce((n, [, v]) => n + v, 0);
    const ac = Math.max(1, acParts.reduce((n, [, v]) => n + v, 0));
    const a = Math.max(-1, Math.min(1, adv)) as -1 | 0 | 1;
    const flanked = !opts.melee && cover === 0 && this.size(tgt) === 1;
    const critPct = w.crit + (flanked ? 40 : 0) + (opts.crit ?? 0) + this.statusSum(att, 'crit') + (part?.crit ?? 0);
    // Every 10% of crit widens the crit range by one, down to 15.
    const critOn = Math.max(15, Math.min(20, 20 - Math.round(Math.max(0, critPct) / 10)));
    const auto = !!opts.autoHit;
    const need = Math.max(2, Math.min(20, ac - bonus));
    const p1 = (21 - need) / 20;
    const p = auto ? 1 : a > 0 ? 1 - (1 - p1) ** 2 : a < 0 ? p1 * p1 : p1;
    const c1 = (21 - Math.max(critOn, need)) / 20;
    const pc = a > 0 ? 1 - (1 - c1) ** 2 : a < 0 ? c1 * c1 : c1;
    const chance = Math.round(p * 100);
    const crit = Math.round((auto ? (21 - critOn) / 20 : p ? pc / p : 0) * 100);
    // The flat list the HUD has always shown, in d20 terms.
    const breakdown: [string, number][] = [['d20 +', bonus], ...bonusParts.map(([k, v]) => [k, v] as [string, number]), ...acParts.slice(1).map(([k, v]) => [`${k} (AC)`, -v] as [string, number])];
    if (auto) breakdown.push(['Never misses', 0]);
    return { chance, crit, cover, flanked, breakdown, d20: { bonus, ac, adv: a, critOn, auto, bonusParts, acParts, advWhy } };
  }

  /** Throws the d20 (two with advantage or disadvantage). */
  rollD20(check: HitChance['d20']): D20Roll {
    const die = () => 1 + Math.floor(this.rng() * 20);
    const dice = check.adv ? [die(), die()] : [die()];
    const natural = check.adv > 0 ? Math.max(...dice) : check.adv < 0 ? Math.min(...dice) : dice[0];
    return { dice, natural, bonus: check.bonus, ac: check.ac, adv: check.adv, auto: check.auto };
  }

  /** The damage type of a unit's weapon: tagged on the profile, or read off the weapon's name. */
  damageType(att: Unit, melee = false): DamageType {
    const w = this.profile(att, melee) as { dtype?: DamageType; name?: string };
    return w.dtype ?? damageTypeOf(melee && att.template.melee ? att.template.melee.name : att.template.weapon);
  }

  /** A target's resistances, immunities and vulnerabilities (undead get D&D's usual ones). */
  defenses(t: Unit): { resist: DamageType[]; vulnerable: DamageType[]; immune: DamageType[] } {
    const tt = t.template;
    const base = tt.undead ? UNDEAD_DEFENSE : { resist: [], vulnerable: [], immune: [] };
    return {
      resist: tt.resist ?? base.resist,
      vulnerable: tt.vulnerable ?? base.vulnerable,
      immune: tt.immune ?? base.immune,
    };
  }

  /** Halved when resisted, doubled when vulnerable, nothing when immune. */
  typedDamage(t: Unit, amount: number, dtype: DamageType): { damage: number; note?: 'vulnerable' | 'resisted' | 'immune' } {
    const d = this.defenses(t);
    if (d.immune.includes(dtype)) return { damage: 0, note: 'immune' };
    if (d.resist.includes(dtype)) return { damage: Math.max(1, Math.floor(amount / 2)), note: 'resisted' };
    if (d.vulnerable.includes(dtype)) return { damage: amount * 2, note: 'vulnerable' };
    return { damage: amount };
  }

  rollDamage(att: Unit, bonus = 0, melee = false): number {
    const [lo, hi] = this.profile(att, melee).damage;
    const base = lo + Math.floor(this.rng() * (hi - lo + 1));
    return Math.max(1, base + bonus + this.statusSum(att, 'damage'));
  }

  private applyDamage(tgt: Unit, amount: number): { hpAfter: number; shieldAfter: number } {
    const absorbed = Math.min(tgt.shield, amount);
    tgt.shield -= absorbed;
    tgt.hp = Math.max(0, tgt.hp - (amount - absorbed));
    if (amount > 0) tgt.statuses = tgt.statuses.filter((s) => !STATUSES[s.id].breakOnDamage);
    return { hpAfter: tgt.hp, shieldAfter: tgt.shield };
  }

  applyStatus(u: Unit, id: StatusId, turns: number): BattleEvent[] {
    if (u.dead) return [];
    if (u.template.immuneStatus?.includes(id) || ((id === 'bound' || id === 'stunned') && this.hasFlag(u, 'unstoppable'))) {
      return [{ type: 'status', unit: u.id, text: 'Resisted' }];
    }
    u.statuses = u.statuses.filter((s) => s.id !== id);
    u.statuses.push({ id, turns });
    return [{ type: 'status', unit: u.id, text: STATUSES[id].name }];
  }

  private afterDamage(tgt: Unit, killer?: Unit): BattleEvent[] {
    const events: BattleEvent[] = [];
    if (tgt.hp <= 0 && !tgt.dead) {
      tgt.dead = true;
      tgt.overwatch = false;
      events.push({ type: 'death', unit: tgt.id });
      events.push({ type: 'log', text: `${tgt.name} is down.` });
      if (killer && killer.team !== tgt.team) {
        killer.kills++;
        if (this.hasFlag(killer, 'relentless') && !killer.relentlessUsed && this.phase === killer.team) {
          killer.relentlessUsed = true;
          killer.ap += 1;
          events.push({ type: 'status', unit: killer.id, text: '+1 action' });
        }
      }
      if (tgt.team === 'enemy') {
        // Great monsters always yield a rare part for the Workshop.
        const part = MONSTER_PARTS[tgt.template.id];
        if (part && !tgt.summoned) {
          this.loot.push(MAT + part);
          events.push({ type: 'loot', unit: tgt.id, item: MAT + part });
        }
        for (const [item, chance] of tgt.template.loot ?? []) {
          if (this.rng() * 100 < chance) {
            this.loot.push(item);
            events.push({ type: 'loot', unit: tgt.id, item });
            break;
          }
        }
      }
      this.checkOutcome();
    }
    if (tgt.team === 'enemy' && !tgt.alerted) events.push(...this.alertPod(tgt.pod));
    return events;
  }

  resolveAttack(att: Unit, tgt: Unit, opts: AttackOpts = {}): BattleEvent[] {
    const hc = this.hitChance(att, tgt, opts);
    const roll = this.rollD20(hc.d20);
    const hit = roll.auto || roll.natural === 20 || (roll.natural !== 1 && roll.natural + roll.bonus >= roll.ac);
    const crit = hit && roll.natural >= hc.d20.critOn;
    const dtype = opts.dtype ?? this.damageType(att, opts.melee);
    let note: 'vulnerable' | 'resisted' | 'immune' | undefined;
    let damage = 0;
    let after = { hpAfter: tgt.hp, shieldAfter: tgt.shield };
    const extra: BattleEvent[] = [];
    if (hit) {
      const sneak = this.hasFlag(att, 'sneak_attack') && (hc.flanked || (opts.melee && this.grid.coverAgainst(tgt.pos, att.pos) === 0)) ? 3 : 0;
      damage = this.rollDamage(att, (opts.damage ?? 0) + sneak, opts.melee) + (crit ? 2 : 0);
      const typed = this.typedDamage(tgt, damage, dtype);
      damage = typed.damage;
      note = typed.note;
      after = this.applyDamage(tgt, damage);
      if (this.hasFlag(att, 'lifesteal') && att.hp < att.maxHp) {
        att.hp += 1;
        extra.push({ type: 'heal', unit: att.id, amount: 1, hpAfter: att.hp });
      }
      if (tgt.hp > 0 && opts.part && !opts.melee) extra.push(...this.hitPart(tgt, opts.part, damage));
      const thorns = opts.melee ? tgt.statuses.reduce((n, s) => n + (STATUSES[s.id].retaliate ?? 0), 0) : 0;
      if (thorns > 0 && !att.dead) {
        const t = this.typedDamage(att, thorns, 'cold');
        const a2 = this.applyDamage(att, t.damage);
        extra.push({ type: 'damage', unit: att.id, damage: t.damage, note: t.note, ...a2 }, { type: 'log', text: `${att.name} is bitten by frost for ${t.damage}.` });
        extra.push(...this.afterDamage(att, tgt));
      }
      if (tgt.hp > 0) {
        const onHit = this.profile(att, opts.melee).onHit;
        if (onHit) extra.push(...this.applyStatus(tgt, ...onHit));
        if (opts.status) extra.push(...this.applyStatus(tgt, ...opts.status));
      }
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
        roll,
        dtype,
        from: opts.arcFrom,
        note,
        ...after,
      },
      {
        type: 'log',
        text: `${att.name} ${roll.auto ? 'never misses' : `rolls ${roll.natural}${roll.bonus >= 0 ? '+' : ''}${roll.bonus} vs AC ${roll.ac}`}: ${
          hit ? `${crit ? 'CRITS' : 'hits'} ${tgt.name} for ${damage} ${dtype}${note ? ` (${note})` : ''}.` : `misses ${tgt.name}.`
        }`,
      },
      ...extra,
    ];
    events.push(...this.afterDamage(tgt, att));
    return events;
  }

  /** How much damage a body part takes before it is crippled. */
  partLimit(u: Unit, part: BodyPart): number {
    return Math.max(2, Math.ceil(u.maxHp * PARTS[part].share));
  }

  /** True once a part has been crippled. */
  partCrippled(u: Unit, part: BodyPart): boolean {
    return part !== 'torso' && (u.parts?.[part] ?? 0) >= this.partLimit(u, part);
  }

  /** Records aimed damage on a part and cripples it when it passes its limit. */
  private hitPart(u: Unit, part: BodyPart, damage: number): BattleEvent[] {
    const def = PARTS[part];
    if (!def.cripple || this.partCrippled(u, part)) return [];
    u.parts ??= {};
    u.parts[part] = (u.parts[part] ?? 0) + damage;
    if (!this.partCrippled(u, part)) return [];
    return [...this.applyStatus(u, def.cripple, 99), { type: 'log', text: `${u.name}’s ${def.name.toLowerCase()} is crippled!` }];
  }

  /** Melee reach in tiles (1 tile = 5 ft): 5 ft, or 10 ft with a reach weapon or long limbs. */
  reach(u: Unit): number {
    return u.template.reach ?? 1;
  }

  /** True when the target stands within melee reach of a unit at `from`. */
  inReach(u: Unit, tgt: Unit, from: Pos = u.pos): boolean {
    // Measured between the closest tiles of the two footprints, so Large monsters reach and are reached.
    let d = Infinity;
    let a = from;
    let b = tgt.pos;
    for (const p of this.footprint(u, from))
      for (const q of this.footprint(tgt)) {
        const c = chebyshev(p, q);
        if (c < d) {
          d = c;
          a = p;
          b = q;
        }
      }
    if (d < 1 || d > this.reach(u)) return false;
    return d === 1 || this.grid.lineOfSight(a, b);
  }

  /** Melee needs the target within reach: you must close the distance with a move first. */
  strikePlan(u: Unit, tgt: Unit): Pos | null {
    return this.inReach(u, tgt) ? u.pos : null;
  }

  /** The closest tile this turn from which the target would be within reach, or null. */
  approachFor(u: Unit, tgt: Unit, maxCost: number): Pos | null {
    let best: PathNode | null = null;
    for (const n of this.paths(u, maxCost).values()) {
      if (this.unitAt(n.pos) && !samePos(n.pos, u.pos)) continue;
      if (!this.inReach(u, tgt, n.pos)) continue;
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
    if (!def) return [];
    const foes = this.living(u.team === 'player' ? 'enemy' : 'player');
    const friends = this.living(u.team);
    const attacks = ATTACKS(def);
    switch (def.target) {
      case 'enemy': {
        if (attacks.some((a) => a.adjacent)) return foes.filter((f) => this.inReach(u, f));
        if (attacks.some((a) => a.melee)) return foes.filter((f) => this.strikePlan(u, f) !== null);
        if (attacks.length) return foes.filter((f) => this.canSeeUnit(u, f));
        return foes.filter((f) => dist(u.pos, this.nearestTile(f, u.pos)) <= (def.range ?? 9) && this.canSeeUnit(u, f));
      }
      case 'ally': {
        const healOnly = def.effects.every((e) => e.kind === 'heal');
        const apGift = def.effects.some((e) => e.kind === 'gain_ap');
        return friends.filter(
          (f) =>
            dist(u.pos, f.pos) <= (def.range ?? 6) &&
            (dist(u.pos, f.pos) <= 1.5 || this.canSee(u, f.pos)) &&
            (!healOnly || f.hp < f.maxHp) &&
            (!apGift || (f !== u && !f.summoned)),
        );
      }
      case 'tile': {
        const out: Pos[] = [];
        const range = def.range ?? 5;
        const teleport = def.effects.some((e) => e.kind === 'teleport');
        for (let y = 0; y < this.grid.height; y++) {
          for (let x = 0; x < this.grid.width; x++) {
            const p = { x, y };
            if (dist(u.pos, p) > range || samePos(p, u.pos)) continue;
            if (teleport ? !this.isFree(p) : this.grid.tile(p) === 'wall') continue;
            if (this.canSee(u, p)) out.push(p);
          }
        }
        return out;
      }
      default:
        if (def.effects.some((e) => e.kind === 'summon')) {
          return EIGHT_DIRS.map((d) => ({ x: u.pos.x + d.x, y: u.pos.y + d.y })).filter((p) => this.isFree(p));
        }
        return [];
    }
  }

  /** Returns a reason the ability can't be used, or null if it can. */
  cannotUse(u: Unit, id: AbilityId): string | null {
    const def = ABILITIES[id];
    if (!def) return 'Unknown ability';
    if (u.dead) return 'Down';
    if (this.outcome) return 'Battle over';
    if (this.phase !== u.team) return 'Not your turn';
    if (!u.template.abilities.includes(id)) return 'Unknown ability';
    if (def.bonus) {
      if (u.bonus < 1) return 'Bonus action spent';
    } else if (!def.freeWhenSpent && u.ap < Math.max(1, def.apCost)) return 'No actions left';
    const cd = u.cooldowns[id] ?? 0;
    if (cd > 0) return `Ready in ${cd} turn${cd > 1 ? 's' : ''}`;
    if (def.charges !== undefined && (u.charges[id] ?? 0) <= 0) return 'No uses left';
    if (def.party && (this.partyCharges[id] ?? 0) <= 0) return 'No uses left';
    if (def.target === 'none' && def.effects.every((e) => e.kind === 'heal') && u.hp >= u.maxHp) return 'Already at full health';
    if (def.effects.some((e) => e.kind === 'overwatch') && u.overwatch) return 'Already on overwatch';
    if (def.target !== 'none' || def.effects.some((e) => e.kind === 'summon')) {
      if (!this.abilityTargets(u, id).length) return 'No valid targets';
    }
    return null;
  }

  /** Abilities that cost nothing and can still be used after a unit has spent its actions. */
  hasFreeActionLeft(u: Unit): boolean {
    return u.template.abilities.some((id) => ABILITIES[id]?.freeWhenSpent && !this.cannotUse(u, id));
  }

  /** True while the unit still has a bonus action it could use right now. */
  hasBonusLeft(u: Unit): boolean {
    return u.bonus > 0 && u.template.abilities.some((id) => ABILITIES[id]?.bonus && !this.cannotUse(u, id));
  }

  useAbility(u: Unit, id: AbilityId, target?: Unit | Pos, part?: BodyPart): BattleEvent[] {
    if (this.cannotUse(u, id)) return [];
    const def = ABILITIES[id];
    const tUnit = target && 'id' in target ? target : undefined;
    const tPos = target ? ('id' in target ? target.pos : target) : undefined;

    if (def.target !== 'none') {
      const valid = this.abilityTargets(u, id).some((t) =>
        'id' in t ? t.id === tUnit?.id : tPos !== undefined && samePos(t, tPos),
      );
      if (!valid) return [];
    }

    const events: BattleEvent[] = [];
    const apBefore = u.ap;
    if (def.bonus) u.bonus = Math.max(0, u.bonus - 1);
    else u.ap = Math.max(0, u.ap - def.apCost);
    if (def.cooldown) u.cooldowns[id] = def.cooldown;
    if (def.charges !== undefined) u.charges[id] = (u.charges[id] ?? 1) - 1;
    if (def.party) this.partyCharges[id] = Math.max(0, (this.partyCharges[id] ?? 1) - 1);
    const isAttack = ATTACKS(def).length > 0;
    if (def.apCost > 0 || isAttack) u.actedThisTurn = true;
    const heal = (n: number) => n + (this.hasFlag(u, 'healer') ? 2 : 0);
    const self = tUnit ?? u;

    for (const e of def.effects) {
      if (u.dead || this.outcome) break;
      switch (e.kind) {
        case 'attack': {
          if (!tUnit || tUnit.dead) break;
          if (e.melee) {
            const dest = this.strikePlan(u, tUnit);
            if (dest && !samePos(dest, u.pos)) events.push(...this.move(u, dest, { free: true, maxCost: this.mobility(u) }));
            if (u.dead || tUnit.dead) break;
          }
          const dmg = (e.damage ?? 0) < 0 && id === 'offhand' && this.hasFlag(u, 'dual_wielder') ? 0 : e.damage;
          const dtype = e.randomType ? WILD_TYPES[Math.floor(this.rng() * WILD_TYPES.length)] : e.dtype;
          const opts: AttackOpts = { melee: e.melee, aim: e.aim, damage: dmg, crit: e.crit, autoHit: e.autoHit, status: e.status, dtype, part: e.melee ? undefined : part };
          const first = this.resolveAttack(u, tUnit, opts);
          events.push(...first);
          const hit = first.find((ev): ev is Extract<BattleEvent, { type: 'attack' }> => ev.type === 'attack');
          if (!hit?.hit) break;
          if (e.drain && hit.damage > 0 && !u.dead && u.hp < u.maxHp) events.push(this.heal(u, hit.damage));
          if (e.push && !tUnit.dead) events.push(...this.push(tUnit, u.pos, e.push, u));
          if (e.chain) {
            const struck = new Set([tUnit.id]);
            let from = tUnit;
            for (let i = 0; i < e.chain; i++) {
              const next = this.living(tUnit.team)
                .filter((f) => !struck.has(f.id) && dist(f.pos, from.pos) <= 3.5)
                .sort((a, b) => dist(a.pos, from.pos) - dist(b.pos, from.pos))[0];
              if (!next) break;
              struck.add(next.id);
              events.push(...this.resolveAttack(u, next, { ...opts, part: undefined, damage: (dmg ?? 0) - 1, arcFrom: from.id }));
              from = next;
            }
          }
          break;
        }
        case 'blast':
          events.push(...this.blast(u, tPos ?? u.pos, e, def));
          break;
        case 'heal':
          events.push(this.heal(self, heal(e.amount)));
          break;
        case 'squad_heal':
          for (const f of this.living(u.team).filter((f) => dist(f.pos, u.pos) <= e.radius && f.hp < f.maxHp)) events.push(this.heal(f, heal(e.amount)));
          break;
        case 'shield': {
          const amount = heal(e.amount);
          self.shield = Math.min(10, self.shield + amount);
          events.push({ type: 'shield', unit: self.id, amount, shieldAfter: self.shield });
          break;
        }
        case 'status': {
          const who = e.self ? u : self;
          events.push(...this.applyStatus(who, e.status, e.turns));
          if (who.team !== u.team) {
            events.push({ type: 'log', text: `${u.name} uses ${def.name} on ${who.name}.` });
            if (!who.alerted) events.push(...this.alertPod(who.pod));
          }
          break;
        }
        case 'squad_status':
          for (const f of this.living(u.team).filter((f) => dist(f.pos, u.pos) <= e.radius)) events.push(...this.applyStatus(f, e.status, e.turns));
          events.push({ type: 'log', text: `${u.name} uses ${def.name}.` });
          break;
        case 'self_damage':
          u.hp = Math.max(1, u.hp - e.amount);
          events.push({ type: 'damage', unit: u.id, damage: e.amount, hpAfter: u.hp, shieldAfter: u.shield });
          break;
        case 'wall':
          if (tPos) events.push(...this.raiseWall(u, tPos, e, def.name));
          break;
        case 'teleport':
          if (!tPos) break;
          u.pos = { ...tPos };
          events.push({ type: 'teleport', unit: u.id, to: u.pos });
          if (u.team === 'player') events.push(...this.checkAlerts());
          break;
        case 'gain_ap':
          self.ap += e.amount;
          events.push({ type: 'status', unit: self.id, text: `+${e.amount} action` });
          break;
        case 'overwatch':
          u.overwatch = true;
          events.push({ type: 'status', unit: u.id, text: 'Overwatch' });
          break;
        case 'summon': {
          const spot = this.abilityTargets(u, id)[0] as Pos | undefined;
          const tmpl = SUMMONS[e.template] ?? ENEMIES[e.template];
          if (!spot || !tmpl) break;
          const s = this.spawn({ ...tmpl, team: u.team }, spot, u.team, u.pod);
          s.alerted = true;
          s.summoned = true;
          events.push({ type: 'spawn', unit: s.id }, { type: 'log', text: `${u.name} uses ${def.name}!` });
          break;
        }
      }
    }

    if (def.endsTurn && !def.bonus) {
      const quick = isAttack && this.hasFlag(u, 'quick_draw') && !u.quickDrawUsed && apBefore >= 2;
      if (quick) u.quickDrawUsed = true;
      else u.ap = 0;
    }
    return events;
  }

  private heal(u: Unit, amount: number): BattleEvent {
    const before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + amount);
    return { type: 'heal', unit: u.id, amount: u.hp - before, hpAfter: u.hp };
  }

  private blast(caster: Unit, center: Pos, e: Extract<Effect, { kind: 'blast' }>, def: AbilityDef): BattleEvent[] {
    const dtype = e.dtype ?? 'fire';
    const events: BattleEvent[] = [{ type: 'aoe', center, radius: e.radius, dtype, self: samePos(center, caster.pos) ? caster.id : undefined }];
    const hurt: Unit[] = [];
    const area: Pos[] = [];
    for (let dy = -e.radius; dy <= e.radius; dy++) {
      for (let dx = -e.radius; dx <= e.radius; dx++) {
        const p = { x: center.x + dx, y: center.y + dy };
        if (this.grid.inBounds(p) && this.grid.tile(p) !== 'wall' && this.grid.tile(p) !== 'void') area.push(p);
        if (e.destroysCover && this.grid.tile(p) === 'low') {
          this.grid.setTile(p, 'floor');
          events.push({ type: 'tile', pos: p, tile: 'floor' });
        }
        const victim = this.unitAt(p);
        if (victim && !hurt.includes(victim) && (e.friendlyFire || victim.team !== caster.team)) hurt.push(victim);
      }
    }
    events.push({ type: 'log', text: `${caster.name} uses ${def.name}!` });
    for (const v of hurt) {
      const [lo, hi] = e.damage;
      if (hi > 0) {
        const typed = this.typedDamage(v, lo + Math.floor(this.rng() * (hi - lo + 1)), dtype);
        const after = this.applyDamage(v, typed.damage);
        events.push({ type: 'damage', unit: v.id, damage: typed.damage, note: typed.note, ...after });
      }
      if (e.status && v.hp > 0) events.push(...this.applyStatus(v, ...e.status));
      events.push(...this.afterDamage(v, caster));
      if (e.push && !v.dead && v !== caster) events.push(...this.push(v, samePos(v.pos, center) ? caster.pos : center, e.push, caster));
    }
    if (hurt.some((v) => v.team !== caster.team && !v.alerted)) {
      for (const pod of new Set(hurt.filter((v) => v.team !== caster.team && !v.alerted).map((v) => v.pod))) events.push(...this.alertPod(pod));
    }
    if (e.zone && area.length) {
      const z: Zone = { id: this.nextZone++, name: def.name, tiles: area, team: caster.team, dtype, damage: e.zone.damage, status: e.zone.status, turns: e.zone.turns };
      this.zones.push(z);
      events.push({ type: 'zone', id: z.id, tiles: z.tiles, dtype, name: z.name });
    }
    return events;
  }

  /** Shoves a unit up to n tiles straight away from a point. Hitting something solid costs 1 HP. Large monsters don't budge. */
  private push(u: Unit, from: Pos, n: number, by: Unit): BattleEvent[] {
    if (this.size(u) > 1) return [{ type: 'status', unit: u.id, text: 'Too big to move' }];
    const d = { x: Math.sign(u.pos.x - from.x), y: Math.sign(u.pos.y - from.y) };
    if (!d.x && !d.y) return [];
    let to = u.pos;
    let slam = false;
    for (let i = 0; i < n; i++) {
      const p = { x: to.x + d.x, y: to.y + d.y };
      if (!this.grid.inBounds(p) || this.grid.tile(p) !== 'floor' || !this.isFree(p, u)) {
        slam = true;
        break;
      }
      to = p;
    }
    const events: BattleEvent[] = [];
    if (!samePos(to, u.pos)) {
      u.pos = { ...to };
      events.push({ type: 'push', unit: u.id, to: u.pos, slam });
    }
    if (slam) {
      const after = this.applyDamage(u, 1);
      events.push({ type: 'damage', unit: u.id, damage: 1, ...after }, { type: 'log', text: `${u.name} slams into cover.` });
      events.push(...this.afterDamage(u, by));
    }
    return events;
  }

  /** A short wall at right angles to the caster's line, centred on the target tile. */
  private raiseWall(u: Unit, at: Pos, e: Extract<Effect, { kind: 'wall' }>, name: string): BattleEvent[] {
    const dx = at.x - u.pos.x;
    const dy = at.y - u.pos.y;
    const across = Math.abs(dx) >= Math.abs(dy) ? { x: 0, y: 1 } : { x: 1, y: 0 };
    const half = Math.floor(e.length / 2);
    const events: BattleEvent[] = [];
    for (let i = -half; i <= e.length - 1 - half; i++) {
      const p = { x: at.x + across.x * i, y: at.y + across.y * i };
      if (!this.grid.inBounds(p) || this.grid.tile(p) !== 'floor' || this.unitAt(p)) continue;
      this.grid.setTile(p, e.tile);
      this.conjured.set(key(p), e.look);
      events.push({ type: 'tile', pos: p, tile: e.tile });
    }
    events.push({ type: 'log', text: `${u.name} casts ${name}.` });
    return events;
  }

  // ---------------------------------------------------------------- turns

  /** Starts a side's turn: refresh actions, apply burning and regeneration, clear one-turn stances. */
  startPhase(team: Team): BattleEvent[] {
    this.phase = team;
    const events: BattleEvent[] = [];
    for (const u of this.living(team)) {
      u.ap = 2;
      u.bonus = 1;
      u.overwatch = false;
      u.actedThisTurn = false;
      u.quickDrawUsed = false;
      u.relentlessUsed = false;
      u.statuses = u.statuses.filter((s) => !STATUSES[s.id].untilNextTurn);
      for (const k of Object.keys(u.cooldowns)) u.cooldowns[k] = Math.max(0, (u.cooldowns[k] ?? 0) - 1);
      for (const s of u.statuses) {
        const def = STATUSES[s.id];
        if (def.apLoss) {
          u.ap = Math.max(0, u.ap - def.apLoss);
          events.push({ type: 'status', unit: u.id, text: def.name });
        }
        if (def.apGain) u.ap += def.apGain;
        if (def.dot && u.hp > 0) {
          const after = this.applyDamage(u, def.dot);
          events.push({ type: 'damage', unit: u.id, damage: def.dot, ...after });
          events.push({ type: 'log', text: `${u.name} suffers ${def.dot} from ${def.name.toLowerCase()}.` });
          events.push(...this.afterDamage(u));
        }
      }
      if (!u.dead && this.hasFlag(u, 'regeneration') && u.hp < u.maxHp) events.push(this.heal(u, 1));
    }
    events.push(...this.tickZones(team));
    return events;
  }

  /** Zones hurt the side that starts its turn in them; a caster's zones fade at the start of the caster's turn. */
  private tickZones(team: Team): BattleEvent[] {
    const events: BattleEvent[] = [];
    for (const z of this.zones) {
      if (z.team === team) continue;
      for (const u of this.living(team)) {
        if (!z.tiles.some((t) => this.footprint(u).some((f) => samePos(f, t)))) continue;
        const [lo, hi] = z.damage;
        if (hi > 0) {
          const typed = this.typedDamage(u, lo + Math.floor(this.rng() * (hi - lo + 1)), z.dtype);
          const after = this.applyDamage(u, typed.damage);
          events.push({ type: 'damage', unit: u.id, damage: typed.damage, note: typed.note, ...after });
          events.push({ type: 'log', text: `${u.name} takes ${typed.damage} ${z.dtype} from ${z.name}.` });
        }
        if (z.status && u.hp > 0) events.push(...this.applyStatus(u, ...z.status));
        events.push(...this.afterDamage(u));
      }
    }
    for (const z of this.zones) if (z.team === team) z.turns--;
    for (const z of this.zones.filter((z) => z.turns <= 0)) events.push({ type: 'zone_end', id: z.id });
    this.zones = this.zones.filter((z) => z.turns > 0);
    return events;
  }

  /** Ends the current side's turn, starts the other side's, and returns what happened at the changeover. */
  endPhase(): BattleEvent[] {
    for (const u of this.living(this.phase)) {
      u.statuses = u.statuses
        .map((s) => (STATUSES[s.id].untilNextTurn ? s : { ...s, turns: s.turns - 1 }))
        .filter((s) => s.turns > 0);
    }
    const next: Team = this.phase === 'player' ? 'enemy' : 'player';
    if (next === 'player') this.turn++;
    return this.startPhase(next);
  }

  checkOutcome(): void {
    if (this.outcome) return;
    if (!this.living('enemy').length) this.outcome = 'victory';
    else if (!this.living('player').filter((u) => !u.summoned).length) this.outcome = 'defeat';
  }

  neighbors(p: Pos): Pos[] {
    return CARDINALS.map((d) => ({ x: p.x + d.x, y: p.y + d.y }));
  }
}
