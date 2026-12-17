export interface Pos {
  x: number;
  y: number;
}

export type Team = 'player' | 'enemy';

/** floor: walkable. wall: full cover, blocks sight and movement. low: half cover, blocks movement only. void: the open drop between towers. */
export type TileType = 'floor' | 'wall' | 'low' | 'void';

export type AbilityId = string;

import type { DamageType } from '../data/damage';
export type { DamageType };

export type StatusId =
  | 'bound'
  | 'hunkered'
  | 'dodging'
  | 'burning'
  | 'stunned'
  | 'blessed'
  | 'marked'
  | 'raging'
  | 'inspired'
  | 'frightened'
  | 'poisoned'
  | 'concussed'
  | 'disarmed'
  | 'hobbled'
  | 'sharpened'
  | 'chilled'
  | 'outlined'
  | 'held'
  | 'charmed'
  | 'hasted'
  | 'sanctuary'
  | 'agathys';

/** Where an aimed shot lands. */
export type BodyPart = 'torso' | 'head' | 'arms' | 'legs';

export interface Status {
  id: StatusId;
  turns: number;
}

/** Special rules a soldier can pick up from talents, starting class features, or gear. */
export type PassiveFlag =
  | 'sneak_attack' // +3 damage against flanked targets
  | 'quick_draw' // the first attack of a turn doesn't end the turn
  | 'regeneration' // heal 1 HP at the start of each turn
  | 'executioner' // +15 aim against targets at half HP or less
  | 'lifesteal' // heal 1 HP on every hit
  | 'steady_aim' // +10 aim when attacking before using any action
  | 'evasive' // reaction shots against this unit take -20 aim
  | 'unstoppable' // immune to bound and stunned
  | 'cover_master' // +10 defense while next to any cover
  | 'relentless' // once per turn, a kill refunds one action
  | 'healer' // heals and wards are 2 points stronger
  | 'sentinel' // reaction shots at full aim
  | 'sharpshooter' // no long-range penalty
  | 'dual_wielder' // Off-hand Strike at full damage
  | 'long_limbed'; // melee reach of 10 ft

export interface Stats {
  hp: number;
  aim: number;
  defense: number;
  mobility: number;
  crit: number;
  damage: number;
  sight: number;
  shieldStart: number;
}

/** One weapon's numbers after ability scores, proficiency, feats, and talents. */
export interface AttackProfile {
  weapon?: import('../data/items').WeaponDef;
  name: string;
  aim: number;
  damage: [number, number];
  crit: number;
  range: number;
  onHit?: [StatusId, number];
  proficient?: boolean;
  dtype?: DamageType;
  /** Where the d20 attack bonus comes from: ability modifier, proficiency, the rest. */
  toHit?: [string, number][];
}

export interface UnitTemplate {
  id: string;
  className: string;
  team: Team;
  glyph: string;
  color: number;
  hp: number;
  aim: number;
  mobility: number;
  defense: number;
  sight: number;
  damage: [number, number];
  range: number;
  crit: number;
  weapon: string;
  abilities: AbilityId[];
  blurb: string;
  flags?: PassiveFlag[];
  shieldStart?: number;
  /** A second weapon used for melee attacks, when the primary weapon is ranged. */
  melee?: AttackProfile;
  /** Where the d20 attack bonus of the main weapon comes from. */
  toHit?: [string, number][];
  /** Aim penalty for reaction shots against this unit (Stealth). */
  reactionDefense?: number;
  /** Status applied by every hit with the primary weapon. */
  onHit?: [StatusId, number];
  /** For enemies: items they can drop, with a percent chance each. */
  loot?: [string, number][];
  /** How figures are drawn on the battlefield. */
  figure?: 'soldier' | 'cloak' | 'skeleton' | 'brute' | 'construct' | 'zealot' | 'noble';
  undead?: boolean;
  /** Footprint in tiles: 2 means a Large monster filling a 2x2 square. */
  size?: 1 | 2;
  /** The main weapon's damage type (read off the weapon name when missing). */
  dtype?: DamageType;
  resist?: DamageType[];
  vulnerable?: DamageType[];
  immune?: DamageType[];
  /** Conditions that never take hold. */
  immuneStatus?: StatusId[];
  /** XCOM-style notes shown when the enemy is first revealed and in its info panel. */
  traits?: { name: string; text: string }[];
  /** Soldiers: worn armour weight, so figures show it. */
  armorCategory?: 'none' | 'light' | 'medium' | 'heavy';
  /** Soldiers: a stable key for appearance (face, hair, skin). */
  seed?: string;
  /** Soldiers: race id, which changes the figure too. */
  race?: string;
  /** Soldiers: carries a shield (shown on the figure). */
  shield?: boolean;
  /** Melee reach in tiles (default 1 = 5 ft; 2 = 10 ft for reach weapons and Bugbears). */
  reach?: number;
  /** Soldiers: the primary class's subclass id, shown on the figure. */
  subclass?: string;
}

export interface Unit {
  id: string;
  name: string;
  template: UnitTemplate;
  team: Team;
  pos: Pos;
  /** Damage taken per body part from aimed shots; a part past its limit is crippled. */
  parts?: Partial<Record<BodyPart, number>>;
  hp: number;
  maxHp: number;
  shield: number;
  ap: number;
  /** Bonus actions left this turn (BG3-style: one per turn, separate from the two actions). */
  bonus: number;
  /** AP at the start of this turn, for steady aim and quick draw. */
  actedThisTurn: boolean;
  quickDrawUsed: boolean;
  relentlessUsed: boolean;
  overwatch: boolean;
  cooldowns: Partial<Record<AbilityId, number>>;
  charges: Partial<Record<AbilityId, number>>;
  statuses: Status[];
  pod: number;
  alerted: boolean;
  dead: boolean;
  kills: number;
  /** Links a squad member back to the campaign soldier. */
  soldierId?: string;
  summoned?: boolean;
}

export type AbilityTarget = 'none' | 'enemy' | 'ally' | 'tile';

export type Effect =
  | {
      kind: 'attack';
      melee?: boolean;
      /** Melee that can't move first: only enemies already beside you. */
      adjacent?: boolean;
      aim?: number;
      damage?: number;
      crit?: number;
      autoHit?: boolean;
      status?: [StatusId, number];
      /** Overrides the weapon's damage type (a fire spell through any focus). */
      dtype?: DamageType;
      /** Wild magic: a random elemental damage type each cast. */
      randomType?: boolean;
      /** Knocks the target this many tiles away from the attacker. */
      push?: number;
      /** The attacker heals for the damage dealt. */
      drain?: boolean;
      /** After a hit, arcs to this many more enemies near the target. */
      chain?: number;
    }
  | {
      kind: 'blast';
      damage: [number, number];
      radius: number;
      dtype?: DamageType;
      destroysCover?: boolean;
      status?: [StatusId, number];
      friendlyFire?: boolean;
      /** Knocks everyone hit this many tiles away from the centre. */
      push?: number;
      /** Leaves a lingering zone that hurts enemies who start their turn in it. */
      zone?: { turns: number; damage: [number, number]; status?: [StatusId, number] };
    }
  /** Raises a short wall across the target tile, at right angles to the caster. */
  | { kind: 'wall'; length: number; tile: 'wall' | 'low'; look: 'force' | 'thorns' | 'stone' }
  | { kind: 'heal'; amount: number }
  | { kind: 'squad_heal'; amount: number; radius: number }
  | { kind: 'shield'; amount: number }
  | { kind: 'status'; status: StatusId; turns: number; self?: boolean }
  | { kind: 'squad_status'; status: StatusId; turns: number; radius: number }
  | { kind: 'self_damage'; amount: number }
  | { kind: 'teleport' }
  | { kind: 'gain_ap'; amount: number }
  | { kind: 'overwatch' }
  | { kind: 'summon'; template: string };

export interface AbilityDef {
  id: AbilityId;
  /** Granted by a stash item: uses come from the party's shared pool, not the unit. */
  party?: boolean;
  name: string;
  description: string;
  icon: string;
  apCost: number;
  endsTurn: boolean;
  cooldown: number;
  charges?: number;
  target: AbilityTarget;
  range?: number;
  /** Can be used even with no actions left (Action Surge). */
  freeWhenSpent?: boolean;
  /** Uses the turn's bonus action instead of an action. */
  bonus?: boolean;
  effects: Effect[];
}

export type BattleEvent =
  | { type: 'move'; unit: string; path: Pos[] }
  | { type: 'teleport'; unit: string; to: Pos }
  | { type: 'push'; unit: string; to: Pos; slam: boolean }
  | { type: 'zone'; id: number; tiles: Pos[]; dtype: DamageType; name: string }
  | { type: 'zone_end'; id: number }
  | {
      type: 'attack';
      attacker: string;
      target: string;
      hit: boolean;
      crit: boolean;
      damage: number;
      chance: number;
      reaction: boolean;
      melee: boolean;
      roll?: D20Roll;
      dtype?: DamageType;
      /** Chain spells: the unit the arc jumped from, instead of the attacker. */
      from?: string;
      /** 'vulnerable', 'resisted' or 'immune' when the target's defences changed the damage. */
      note?: 'vulnerable' | 'resisted' | 'immune';
      hpAfter: number;
      shieldAfter: number;
    }
  | { type: 'damage'; unit: string; damage: number; hpAfter: number; shieldAfter: number; note?: 'vulnerable' | 'resisted' | 'immune' }
  | { type: 'heal'; unit: string; amount: number; hpAfter: number }
  | { type: 'shield'; unit: string; amount: number; shieldAfter: number }
  | { type: 'status'; unit: string; text: string }
  | { type: 'death'; unit: string }
  | { type: 'aoe'; center: Pos; radius: number; color?: number; dtype?: DamageType; self?: string }
  | { type: 'tile'; pos: Pos; tile: TileType }
  | { type: 'spawn'; unit: string }
  | { type: 'loot'; unit: string; item: string }
  | { type: 'alert'; pod: number }
  | { type: 'log'; text: string };

export interface HitChance {
  chance: number;
  crit: number;
  cover: 0 | 1 | 2;
  flanked: boolean;
  breakdown: [string, number][];
  /** The d20 roll behind the chance: d20 + bonus against the target's armour class. */
  d20: D20Check;
}

export interface D20Check {
  bonus: number;
  ac: number;
  /** +1 advantage (roll two, keep the higher), -1 disadvantage (keep the lower). */
  adv: -1 | 0 | 1;
  /** The lowest natural roll that crits. */
  critOn: number;
  /** Never misses: no roll is made. */
  auto: boolean;
  bonusParts: [string, number][];
  acParts: [string, number][];
  advWhy: string[];
}

/** The dice actually thrown for one attack. */
export interface D20Roll {
  dice: number[];
  natural: number;
  bonus: number;
  ac: number;
  adv: -1 | 0 | 1;
  auto: boolean;
}
