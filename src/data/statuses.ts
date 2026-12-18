import type { StatusId } from '../game/types';

export interface StatusDef {
  name: string;
  good: boolean;
  aim?: number;
  defense?: number;
  damage?: number;
  crit?: number;
  /** Multiplies movement range. */
  mobility?: number;
  /** Damage taken at the start of each of the unit's turns. */
  dot?: number;
  /** Actions lost at the start of the unit's turn. */
  apLoss?: number;
  /** Bonus to anyone attacking this unit. */
  exposed?: number;
  /** Removed at the start of the unit's own next turn instead of counting down. */
  untilNextTurn?: boolean;
  /** Extra actions at the start of the unit's turn. */
  apGain?: number;
  /** Ends as soon as the unit takes damage. */
  breakOnDamage?: boolean;
  /** Melee attackers that hit this unit take this much cold damage. */
  retaliate?: number;
}

export const STATUSES: Record<StatusId, StatusDef> = {
  bound: { name: 'Bound', good: false, aim: -20, mobility: 0.5 },
  hunkered: { name: 'Hunkered', good: true, defense: 30, untilNextTurn: true },
  dodging: { name: 'Dodging', good: true, defense: 25, untilNextTurn: true },
  burning: { name: 'Burning', good: false, dot: 2 },
  stunned: { name: 'Stunned', good: false, apLoss: 1 },
  blessed: { name: 'Blessed', good: true, aim: 10, defense: 10 },
  marked: { name: 'Marked', good: false, exposed: 20 },
  raging: { name: 'Raging', good: true, damage: 2, defense: 15 },
  inspired: { name: 'Inspired', good: true, aim: 15, crit: 10 },
  frightened: { name: 'Frightened', good: false, aim: -20 },
  poisoned: { name: 'Poisoned', good: false, dot: 1, aim: -10 },
  concussed: { name: 'Concussed', good: false, aim: -20, defense: -10 },
  disarmed: { name: 'Disarmed', good: false, aim: -25, damage: -2 },
  sharpened: { name: 'Sharpened', good: true, damage: 2 },
  hobbled: { name: 'Hobbled', good: false, mobility: 0.5, defense: -10 },
  chilled: { name: 'Chilled', good: false, mobility: 0.5, defense: -5 },
  outlined: { name: 'Outlined', good: false, exposed: 15, defense: -5 },
  held: { name: 'Held', good: false, apLoss: 2, exposed: 20 },
  charmed: { name: 'Charmed', good: false, apLoss: 2, breakOnDamage: true },
  hasted: { name: 'Hasted', good: true, apGain: 1, defense: 10, mobility: 1.5 },
  sanctuary: { name: 'Sanctuary', good: true, defense: 40, untilNextTurn: true },
  agathys: { name: 'Armor of Agathys', good: true, retaliate: 3 },
};
