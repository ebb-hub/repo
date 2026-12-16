import type { UnitTemplate } from '../game/types';

type E = Omit<UnitTemplate, 'team' | 'sight' | 'blurb'> & { sight?: number; blurb?: string };

const e = (t: E): UnitTemplate => ({ team: 'enemy', sight: 9, blurb: '', ...t });

export type Faction = 'claw' | 'dragonbelow' | 'pureflame' | 'aurum';

export const FACTIONS: Record<Faction, { name: string; color: string; blurb: string }> = {
  claw: { name: 'Emerald Claw', color: '#3ee08f', blurb: 'Fanatics of Vol, the Lich Queen, bringing Karrnathi necromancy into Sharn.' },
  dragonbelow: { name: 'Cults of the Dragon Below', color: '#c77dff', blurb: 'Madmen who worship the daelkyr and the things that sleep in Khyber.' },
  pureflame: { name: 'The Pure Flame', color: '#ffb347', blurb: 'Silver Flame zealots who would burn Sharn clean of anything “unnatural”.' },
  aurum: { name: 'The Aurum', color: '#ffd166', blurb: 'A cabal of the wealthy and powerful buying their way to control of Khorvaire.' },
};

export const ENEMIES: Record<string, UnitTemplate> = {
  // ---- Emerald Claw
  claw_trooper: e({
    id: 'claw_trooper', className: 'Claw Trooper', glyph: 'T', color: 0x1f6b45, figure: 'cloak',
    hp: 6, aim: 62, mobility: 6, defense: 0, damage: [2, 4], range: 8, crit: 5,
    weapon: 'Heavy Crossbow', abilities: ['shoot', 'overwatch'],
    loot: [['claw_crossbow', 12], ['claw_cloak', 8], ['heavy_crossbow', 10]],
  }),
  claw_necromancer: e({
    id: 'claw_necromancer', className: 'Claw Necromancer', glyph: 'N', color: 0x145a3a, figure: 'cloak',
    hp: 6, aim: 60, mobility: 5, defense: 5, damage: [2, 4], range: 8, crit: 5,
    weapon: 'Necrotic Bolt', abilities: ['shoot', 'raise_dead'],
    loot: [['dragonshard_wand', 6], ['robes', 15], ['claw_cloak', 10]],
  }),
  claw_knight: e({
    id: 'claw_knight', className: 'Karrnathi Undead Knight', glyph: 'K', color: 0x2a3a34, figure: 'brute', undead: true,
    hp: 10, aim: 68, mobility: 5, defense: 10, damage: [3, 5], range: 1.5, crit: 10,
    weapon: 'Karrnathi Glaive', abilities: ['strike'],
    loot: [['karrnathi_glaive', 20], ['karrnathi_plate', 14]],
  }),
  skeleton: e({
    id: 'skeleton', className: 'Skeleton', glyph: 'S', color: 0x6d6655, figure: 'skeleton', undead: true,
    hp: 4, aim: 70, mobility: 6, defense: 0, damage: [2, 3], range: 1.5, crit: 5,
    weapon: 'Rusted Blade', abilities: ['strike'],
  }),

  // ---- Cults of the Dragon Below
  cultist: e({
    id: 'cultist', className: 'Khyber Cultist', glyph: 'C', color: 0x5b2a6e, figure: 'cloak',
    hp: 5, aim: 60, mobility: 6, defense: 0, damage: [2, 4], range: 7, crit: 10,
    weapon: 'Hooked Crossbow', abilities: ['shoot', 'overwatch'],
    loot: [['hand_crossbow', 12], ['leather', 12], ['khyber_dagger', 4]],
  }),
  cult_priest: e({
    id: 'cult_priest', className: 'Voice of the Deep', glyph: 'V', color: 0x7a2a8e, figure: 'cloak',
    hp: 6, aim: 60, mobility: 5, defense: 5, damage: [2, 3], range: 8, crit: 5,
    weapon: 'Whispering Staff', abilities: ['shoot', 'dark_mending', 'mind_lash'],
    loot: [['chitin_armor', 7], ['robes', 15]],
  }),
  dolgrim: e({
    id: 'dolgrim', className: 'Dolgrim', glyph: 'G', color: 0x6b4a3a, figure: 'brute',
    hp: 9, aim: 66, mobility: 6, defense: 5, damage: [3, 5], range: 1.5, crit: 10,
    weapon: 'Four Arms', abilities: ['strike'],
    loot: [['daelkyr_bonebow', 6], ['hide', 15]],
  }),
  dolgaunt: e({
    id: 'dolgaunt', className: 'Dolgaunt', glyph: 'Q', color: 0x4a5a6e, figure: 'brute',
    hp: 7, aim: 72, mobility: 8, defense: 10, damage: [2, 4], range: 1.5, crit: 10, onHit: ['bound', 1],
    weapon: 'Whipping Tentacles', abilities: ['strike'],
    loot: [['chitin_armor', 8], ['khyber_dagger', 8]],
  }),

  // ---- The Pure Flame
  pf_zealot: e({
    id: 'pf_zealot', className: 'Pure Flame Zealot', glyph: 'Z', color: 0x9a6a2a, figure: 'zealot',
    hp: 8, aim: 64, mobility: 6, defense: 10, damage: [3, 5], range: 1.5, crit: 10, onHit: ['burning', 1],
    weapon: 'Flame Lance', abilities: ['strike'],
    loot: [['flame_lance', 14], ['chain', 15], ['flamewarded_mail', 5]],
  }),
  pf_archer: e({
    id: 'pf_archer', className: 'Templar Archer', glyph: 'A', color: 0xb08a4a, figure: 'zealot',
    hp: 6, aim: 66, mobility: 6, defense: 5, damage: [3, 4], range: 10, crit: 10,
    weapon: 'Templar Longbow', abilities: ['shoot', 'overwatch'],
    loot: [['pf_longbow', 14], ['longbow', 12]],
  }),
  pf_inquisitor: e({
    id: 'pf_inquisitor', className: 'Inquisitor', glyph: 'I', color: 0xd0b06a, figure: 'zealot',
    hp: 8, aim: 64, mobility: 5, defense: 10, damage: [2, 4], range: 8, crit: 5,
    weapon: 'Silver Flame', abilities: ['shoot', 'purifying_flame'],
    loot: [['flamewarded_mail', 10], ['sacred_flame', 10]],
  }),

  // ---- The Aurum
  aurum_guard: e({
    id: 'aurum_guard', className: 'Aurum Retainer', glyph: 'R', color: 0x8a7a3a, figure: 'noble',
    hp: 7, aim: 64, mobility: 6, defense: 15, damage: [3, 4], range: 8, crit: 5,
    weapon: 'Cannith Arbalest', abilities: ['shoot', 'overwatch'],
    loot: [['cannith_crossbow', 14], ['warded_coat', 8]],
  }),
  aurum_duelist: e({
    id: 'aurum_duelist', className: 'Aurum Duelist', glyph: 'D', color: 0xb89a3a, figure: 'noble',
    hp: 7, aim: 74, mobility: 7, defense: 15, damage: [3, 5], range: 1.5, crit: 30,
    weapon: 'Gilded Rapier', abilities: ['strike'],
    loot: [['aurum_rapier', 16], ['aurum_silks', 10]],
  }),
  aurum_mage: e({
    id: 'aurum_mage', className: 'Concordian Mage', glyph: 'M', color: 0xd4af37, figure: 'noble',
    hp: 6, aim: 64, mobility: 5, defense: 5, damage: [2, 4], range: 9, crit: 10,
    weapon: 'Gilded Wand', abilities: ['shoot', 'aurum_ward'],
    loot: [['dragonshard_wand', 10], ['aurum_silks', 10]],
  }),
};

/** Player-controlled summons. */
export const SUMMONS: Record<string, UnitTemplate> = {
  eldritch_cannon: {
    id: 'eldritch_cannon', className: 'Eldritch Cannon', team: 'player', glyph: '⛭', color: 0x2a8c82, figure: 'construct',
    hp: 6, aim: 70, mobility: 0, defense: 10, sight: 9, damage: [2, 4], range: 8, crit: 5,
    weapon: 'Force Ballista', abilities: ['shoot', 'overwatch'], blurb: 'A magical turret.',
  },
  steel_defender: {
    id: 'steel_defender', className: 'Steel Defender', team: 'player', glyph: '⛨', color: 0x6d7a8a, figure: 'construct',
    hp: 8, aim: 70, mobility: 6, defense: 15, sight: 9, damage: [2, 4], range: 1.5, crit: 5,
    weapon: 'Force-Empowered Rend', abilities: ['strike', 'hunker'], blurb: 'A loyal construct companion.',
  },
};

/** Enemy groups by faction and difficulty (1-5). Each entry is one pod. */
export function factionPods(f: Faction, difficulty: number): string[][] {
  const d = Math.max(1, Math.min(5, difficulty));
  const pick = <T,>(xs: T[]) => xs.slice(0, Math.min(xs.length, 2 + Math.floor(d / 2)));
  switch (f) {
    case 'claw':
      return [
        pick(['claw_trooper', 'claw_necromancer', 'claw_trooper', 'claw_knight']),
        pick(['claw_knight', 'claw_trooper', 'skeleton', 'claw_necromancer']),
        ...(d >= 3 ? [pick(['claw_trooper', 'claw_knight', 'claw_trooper'])] : []),
      ];
    case 'dragonbelow':
      return [
        pick(['cultist', 'cult_priest', 'cultist', 'dolgrim']),
        pick(['dolgrim', 'cultist', 'dolgaunt', 'cultist']),
        ...(d >= 3 ? [pick(['dolgaunt', 'cult_priest', 'dolgrim'])] : []),
      ];
    case 'pureflame':
      return [
        pick(['pf_archer', 'pf_zealot', 'pf_inquisitor', 'pf_archer']),
        pick(['pf_zealot', 'pf_archer', 'pf_zealot', 'pf_inquisitor']),
        ...(d >= 3 ? [pick(['pf_inquisitor', 'pf_zealot', 'pf_archer'])] : []),
      ];
    case 'aurum':
      return [
        pick(['aurum_guard', 'aurum_mage', 'aurum_duelist', 'aurum_guard']),
        pick(['aurum_duelist', 'aurum_guard', 'aurum_guard', 'aurum_mage']),
        ...(d >= 3 ? [pick(['aurum_duelist', 'aurum_mage', 'aurum_guard'])] : []),
      ];
  }
}
