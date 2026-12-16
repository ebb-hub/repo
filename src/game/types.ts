export interface Pos {
  x: number;
  y: number;
}

export type Team = 'player' | 'enemy';

/** floor: walkable. wall: full cover, blocks sight and movement. low: half cover, blocks movement only. void: the open drop between towers. */
export type TileType = 'floor' | 'wall' | 'low' | 'void';

export type AbilityId =
  | 'shoot'
  | 'strike'
  | 'overwatch'
  | 'hunker'
  | 'action_surge'
  | 'second_wind'
  | 'fireball'
  | 'misty_step'
  | 'arcane_infusion'
  | 'healing_salve'
  | 'crimson_rite'
  | 'blood_curse'
  | 'raise_dead';

export type StatusId = 'bound' | 'rite' | 'hunkered';

export interface Status {
  id: StatusId;
  turns: number;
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
}

export interface Unit {
  id: string;
  name: string;
  template: UnitTemplate;
  team: Team;
  pos: Pos;
  hp: number;
  maxHp: number;
  shield: number;
  ap: number;
  overwatch: boolean;
  cooldowns: Partial<Record<AbilityId, number>>;
  charges: Partial<Record<AbilityId, number>>;
  statuses: Status[];
  pod: number;
  alerted: boolean;
  dead: boolean;
}

export type AbilityTarget = 'none' | 'enemy' | 'ally' | 'tile';

export interface AbilityDef {
  id: AbilityId;
  name: string;
  description: string;
  apCost: number;
  endsTurn: boolean;
  cooldown: number;
  charges?: number;
  target: AbilityTarget;
  range?: number;
}

export type BattleEvent =
  | { type: 'move'; unit: string; path: Pos[] }
  | { type: 'teleport'; unit: string; to: Pos }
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
      hpAfter: number;
      shieldAfter: number;
    }
  | { type: 'damage'; unit: string; damage: number; hpAfter: number; shieldAfter: number }
  | { type: 'heal'; unit: string; amount: number; hpAfter: number }
  | { type: 'shield'; unit: string; amount: number; shieldAfter: number }
  | { type: 'status'; unit: string; text: string }
  | { type: 'death'; unit: string }
  | { type: 'aoe'; center: Pos; radius: number }
  | { type: 'tile'; pos: Pos; tile: TileType }
  | { type: 'spawn'; unit: string }
  | { type: 'alert'; pod: number }
  | { type: 'log'; text: string };

export interface HitChance {
  chance: number;
  crit: number;
  cover: 0 | 1 | 2;
  flanked: boolean;
  breakdown: [string, number][];
}
