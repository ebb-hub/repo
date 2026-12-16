import type { UnitTemplate } from '../game/types';

export const ENEMIES: Record<string, UnitTemplate> = {
  claw_trooper: {
    id: 'claw_trooper', className: 'Claw Trooper', team: 'enemy', glyph: 'T', color: 0x1f6b45,
    hp: 6, aim: 62, mobility: 6, defense: 0, sight: 9, damage: [2, 4], range: 8, crit: 5,
    weapon: 'Heavy Crossbow', abilities: ['shoot', 'overwatch'],
    blurb: 'Emerald Claw foot soldier, drilled in Karrnathi tactics.',
  },
  claw_necromancer: {
    id: 'claw_necromancer', className: 'Claw Necromancer', team: 'enemy', glyph: 'N', color: 0x145a3a,
    hp: 6, aim: 60, mobility: 5, defense: 5, sight: 9, damage: [2, 4], range: 8, crit: 5,
    weapon: 'Necrotic Bolt', abilities: ['shoot', 'raise_dead'],
    blurb: 'Raises the fallen to fight for Vol.',
  },
  skeleton: {
    id: 'skeleton', className: 'Skeleton', team: 'enemy', glyph: 'S', color: 0x6d6655,
    hp: 4, aim: 70, mobility: 6, defense: 0, sight: 9, damage: [2, 3], range: 1.5, crit: 5,
    weapon: 'Rusted Blade', abilities: ['strike'],
    blurb: 'Mindless and relentless.',
  },
};

/** Map letters for enemy spawns. Lowercase = pod 1, uppercase = pod 2. */
export const ENEMY_LETTERS: Record<string, string> = {
  t: 'claw_trooper',
  n: 'claw_necromancer',
  s: 'skeleton',
};
