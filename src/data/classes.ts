import type { UnitTemplate } from '../game/types';

export const CLASSES: Record<string, UnitTemplate> = {
  fighter: {
    id: 'fighter', className: 'Fighter', team: 'player', glyph: 'F', color: 0x8a6d3b,
    hp: 11, aim: 70, mobility: 6, defense: 10, sight: 9, damage: [3, 5], range: 7, crit: 10,
    weapon: 'Repeating Crossbow',
    abilities: ['shoot', 'overwatch', 'hunker', 'action_surge', 'second_wind'],
    blurb: 'A veteran of the Last War. Tough, steady, and able to push past their limits once per fight.',
  },
  wizard: {
    id: 'wizard', className: 'Wizard', team: 'player', glyph: 'W', color: 0x3b5a9a,
    hp: 7, aim: 72, mobility: 6, defense: 0, sight: 9, damage: [2, 4], range: 9, crit: 15,
    weapon: 'Fire Bolt',
    abilities: ['shoot', 'overwatch', 'hunker', 'fireball', 'misty_step'],
    blurb: 'A Morgrave University arcanist. Fragile, but a Fireball rewrites the battlefield.',
  },
  artificer: {
    id: 'artificer', className: 'Artificer', team: 'player', glyph: 'A', color: 0x2a8c82,
    hp: 9, aim: 68, mobility: 6, defense: 5, sight: 9, damage: [3, 4], range: 7, crit: 10,
    weapon: 'Thunder Cannon',
    abilities: ['shoot', 'overwatch', 'hunker', 'arcane_infusion', 'healing_salve'],
    blurb: 'A House Cannith-trained tinkerer who keeps the squad standing with wards and salves.',
  },
  bloodhunter: {
    id: 'bloodhunter', className: 'Blood Hunter', team: 'player', glyph: 'B', color: 0x9a2b2b,
    hp: 10, aim: 72, mobility: 7, defense: 10, sight: 9, damage: [4, 6], range: 1.5, crit: 20,
    weapon: 'Hunter’s Blade',
    abilities: ['strike', 'hunker', 'crimson_rite', 'blood_curse'],
    blurb: 'Trades their own blood for power. Closes the distance fast and hits hard.',
  },
};

export const STARTING_SQUAD: { classId: keyof typeof CLASSES; name: string }[] = [
  { classId: 'fighter', name: 'Anvil' },
  { classId: 'wizard', name: 'Mira Lune' },
  { classId: 'artificer', name: 'Tobin Kesh' },
  { classId: 'bloodhunter', name: 'Ashe Varro' },
];
