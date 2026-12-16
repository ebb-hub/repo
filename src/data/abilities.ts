import type { AbilityDef, AbilityId } from '../game/types';

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  shoot: { id: 'shoot', name: 'Fire', description: 'Attack a visible enemy with your weapon. Ends your turn.', apCost: 1, endsTurn: true, cooldown: 0, target: 'enemy' },
  strike: { id: 'strike', name: 'Strike', description: 'Dash to an enemy within your move range and strike in melee. Ignores cover. Ends your turn.', apCost: 1, endsTurn: true, cooldown: 0, target: 'enemy' },
  overwatch: { id: 'overwatch', name: 'Overwatch', description: 'Fire at the first enemy that moves in sight (reduced aim). Ends your turn.', apCost: 1, endsTurn: true, cooldown: 0, target: 'none' },
  hunker: { id: 'hunker', name: 'Hunker Down', description: '+30 defense until your next turn. Ends your turn.', apCost: 1, endsTurn: true, cooldown: 0, target: 'none' },
  action_surge: { id: 'action_surge', name: 'Action Surge', description: 'Free action: gain one extra action point, even after attacking. Once per mission.', apCost: 0, endsTurn: false, cooldown: 0, charges: 1, target: 'none' },
  second_wind: { id: 'second_wind', name: 'Second Wind', description: 'Recover 4 HP.', apCost: 1, endsTurn: false, cooldown: 4, target: 'none' },
  fireball: { id: 'fireball', name: 'Fireball', description: 'A burst of flame that always hits everything in a 3x3 area for 3-5 damage, allies included, and destroys low cover.', apCost: 1, endsTurn: true, cooldown: 4, target: 'tile', range: 8 },
  misty_step: { id: 'misty_step', name: 'Misty Step', description: 'Teleport to a visible tile up to 5 tiles away without provoking overwatch.', apCost: 1, endsTurn: false, cooldown: 3, target: 'tile', range: 5 },
  arcane_infusion: { id: 'arcane_infusion', name: 'Arcane Infusion', description: 'Infuse an ally’s armor (or your own) with a 4-point ward.', apCost: 1, endsTurn: false, cooldown: 2, target: 'ally', range: 6 },
  healing_salve: { id: 'healing_salve', name: 'Alchemical Salve', description: 'Heal yourself or an adjacent ally for 5 HP.', apCost: 1, endsTurn: false, cooldown: 0, charges: 2, target: 'ally', range: 1.5 },
  crimson_rite: { id: 'crimson_rite', name: 'Crimson Rite', description: 'Free action: spend 1 HP to empower your blade, +2 damage for 3 turns.', apCost: 0, endsTurn: false, cooldown: 4, target: 'none' },
  blood_curse: { id: 'blood_curse', name: 'Blood Curse of Binding', description: 'Bind a visible enemy for 2 turns: half movement and -20 aim.', apCost: 1, endsTurn: false, cooldown: 3, target: 'enemy', range: 9 },
  raise_dead: { id: 'raise_dead', name: 'Raise Dead', description: 'Raise a skeleton beside the caster.', apCost: 1, endsTurn: false, cooldown: 3, charges: 2, target: 'none' },
};
