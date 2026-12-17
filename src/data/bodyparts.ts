import type { BodyPart, StatusId } from '../game/types';

/**
 * Aimed shots: pick where a ranged attack lands. Each part trades accuracy for an effect,
 * and once a part has taken enough damage it is crippled for the rest of the fight.
 */
export interface PartDef {
  name: string;
  /** Aim change for shots at this part. */
  aim: number;
  /** Crit chance change. */
  crit: number;
  /** Share of the target's max HP the part can take before it is crippled. */
  share: number;
  /** Status applied (for the rest of the battle) when the part is crippled. */
  cripple: StatusId | null;
  /** What crippling it does, for the aiming panel. */
  effect: string;
}

export const PARTS: Record<BodyPart, PartDef> = {
  torso: { name: 'Torso', aim: 0, crit: 0, share: 1, cripple: null, effect: 'The biggest target. No penalty.' },
  head: { name: 'Head', aim: -20, crit: 25, share: 0.3, cripple: 'concussed', effect: '+25% crit. Crippled: Concussed (−20 aim, −10 defense).' },
  arms: { name: 'Weapon arm', aim: -10, crit: 0, share: 0.35, cripple: 'disarmed', effect: 'Crippled: Disarmed (−25 aim, −2 damage).' },
  legs: { name: 'Legs', aim: -10, crit: 0, share: 0.35, cripple: 'hobbled', effect: 'Crippled: Hobbled (half movement, −10 defense).' },
};

export const PART_ORDER: BodyPart[] = ['head', 'torso', 'arms', 'legs'];
