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

  claw_ghoul: e({
    id: 'claw_ghoul', className: 'Karrnathi Ghoul', glyph: 'g', color: 0x4a5a44, figure: 'skeleton', undead: true,
    hp: 5, aim: 68, mobility: 7, defense: 5, damage: [2, 3], range: 1.5, crit: 5, onHit: ['bound', 1],
    weapon: 'Paralysing Claws', abilities: ['strike'],
    blurb: 'Starved war-dead from the Last War. Their claws numb the flesh.',
  }),
  claw_deadeye: e({
    id: 'claw_deadeye', className: 'Claw Deadeye', glyph: 'E', color: 0x1f5a3a, figure: 'cloak', flags: ['sharpshooter'],
    hp: 6, aim: 72, mobility: 5, defense: 5, damage: [3, 5], range: 12, crit: 15, sight: 11,
    weapon: 'Karrnathi Long Rifle', abilities: ['shoot', 'overwatch'],
    loot: [['long_rifle', 8], ['claw_cloak', 10]],
    blurb: 'A marksman who picks off officers from rooftops and bell towers.',
  }),
  claw_vampire: e({
    id: 'claw_vampire', className: 'Vampire Spawn', glyph: 'V', color: 0x5a1a2a, figure: 'noble', undead: true, flags: ['lifesteal', 'regeneration'],
    hp: 10, aim: 72, mobility: 7, defense: 10, damage: [3, 5], range: 1.5, crit: 15,
    weapon: 'Claws and Fangs', abilities: ['strike'],
    loot: [['aurum_silks', 8], ['dagger', 10]],
    blurb: 'A blood-drinker in Vol’s service. It heals with every bite and knits its wounds each turn.',
  }),
  claw_bone_knight: e({
    id: 'claw_bone_knight', className: 'Bone Knight', glyph: 'B', color: 0xd8d0b8, figure: 'brute', flags: ['unstoppable'],
    hp: 18, aim: 72, mobility: 5, defense: 20, damage: [4, 6], range: 1.5, crit: 10,
    weapon: 'Bone Greatsword', abilities: ['strike', 'raise_dead'],
    loot: [['karrnathi_plate', 30], ['karrnathi_glaive', 25]],
    blurb: 'A champion of the Emerald Claw sheathed in the bones of the dead. Commands the skeletons it raises.',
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

  cult_thrall: e({
    id: 'cult_thrall', className: 'Mind-Seeded Thrall', glyph: 't', color: 0x5a4a6e, figure: 'cloak',
    hp: 5, aim: 62, mobility: 6, defense: 0, damage: [2, 3], range: 1.5, crit: 5, onHit: ['frightened', 1],
    weapon: 'Rusted Hook', abilities: ['strike'],
    blurb: 'A Sharn labourer with a mind seed behind the eyes. Its screaming unnerves anyone it touches.',
  }),
  symbiont_warrior: e({
    id: 'symbiont_warrior', className: 'Symbiont Warrior', glyph: 'W', color: 0x6a3a5e, figure: 'cloak', flags: ['regeneration'],
    hp: 8, aim: 64, mobility: 6, defense: 10, damage: [2, 4], range: 7, crit: 10, onHit: ['poisoned', 2],
    weapon: 'Spine Launcher', abilities: ['shoot', 'overwatch'],
    loot: [['chitin_armor', 12], ['daelkyr_bonebow', 8]],
    blurb: 'Wears living Daelkyr symbionts: armour that heals and a gun that grows its own poisoned spines.',
  }),
  gibbering_mouther: e({
    id: 'gibbering_mouther', className: 'Gibbering Mouther', glyph: 'O', color: 0x8a5a6a, figure: 'brute',
    hp: 14, aim: 66, mobility: 3, defense: 0, damage: [3, 5], range: 1.5, crit: 5, onHit: ['bound', 1],
    weapon: 'Many Mouths', abilities: ['strike', 'mind_lash'],
    blurb: 'A heap of eyes and mouths that never stops babbling. Slow, but hard to kill and maddening to hear.',
  }),
  daelkyr_halfblood: e({
    id: 'daelkyr_halfblood', className: 'Daelkyr Half-Blood', glyph: 'H', color: 0x9a3ac8, figure: 'cloak', flags: ['regeneration', 'unstoppable'],
    hp: 16, aim: 70, mobility: 6, defense: 15, damage: [3, 5], range: 8, crit: 10, onHit: ['frightened', 1],
    weapon: 'Psychic Scourge', abilities: ['shoot', 'mind_lash', 'dark_mending'],
    loot: [['chitin_armor', 30], ['khyber_dagger', 25]],
    blurb: 'Born of a daelkyr’s touch. It mends its followers and breaks minds from across the room.',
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

  pf_acolyte: e({
    id: 'pf_acolyte', className: 'Flame Acolyte', glyph: 'a', color: 0xc8a86a, figure: 'zealot',
    hp: 5, aim: 60, mobility: 6, defense: 5, damage: [2, 3], range: 7, crit: 5,
    weapon: 'Sacred Flame', abilities: ['shoot', 'mending_flame'],
    loot: [['sacred_flame', 6], ['robes', 15]],
    blurb: 'A young believer who heals the faithful in the thick of the fighting.',
  }),
  pf_crusader: e({
    id: 'pf_crusader', className: 'Silver Crusader', glyph: 'X', color: 0xe8e2d4, figure: 'zealot', flags: ['cover_master'], shieldStart: 3,
    hp: 12, aim: 66, mobility: 5, defense: 20, damage: [3, 5], range: 1.5, crit: 5,
    weapon: 'Mace and Tower Shield', abilities: ['strike'],
    loot: [['tower_shield', 14], ['plate', 8], ['mace', 15]],
    blurb: 'A shield-bearing knight of the Flame. Starts warded and is hard to hit behind cover.',
  }),
  pf_exorcist: e({
    id: 'pf_exorcist', className: 'Exorcist', glyph: 'X', color: 0xd8c07a, figure: 'zealot',
    hp: 7, aim: 68, mobility: 6, defense: 5, damage: [3, 4], range: 9, crit: 10,
    weapon: 'Blessed Crossbow', abilities: ['shoot', 'holy_brand', 'overwatch'],
    loot: [['heavy_crossbow', 12], ['flamewarded_mail', 6]],
    blurb: 'A hunter of the “unnatural” who brands a target so the whole squad can find it.',
  }),
  pf_avenger: e({
    id: 'pf_avenger', className: 'Flame Avenger', glyph: 'F', color: 0xffd27a, figure: 'zealot', flags: ['unstoppable'], shieldStart: 4,
    hp: 18, aim: 72, mobility: 6, defense: 20, damage: [4, 6], range: 1.5, crit: 10, onHit: ['burning', 2],
    weapon: 'Burning Greatsword', abilities: ['strike', 'purifying_flame'],
    loot: [['flame_lance', 30], ['flamewarded_mail', 30]],
    blurb: 'A champion touched by the Silver Flame itself. Its blade sets everything it strikes on fire.',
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
  aurum_thug: e({
    id: 'aurum_thug', className: 'Hired Blade', glyph: 'h', color: 0x5a4a32, figure: 'noble',
    hp: 6, aim: 62, mobility: 6, defense: 5, damage: [2, 4], range: 1.5, crit: 10,
    weapon: 'Cudgel', abilities: ['strike'],
    loot: [['shortsword', 12], ['leather', 12]],
    blurb: 'Muscle from the Lower Wards, paid in Aurum gold and asked no questions.',
  }),
  aurum_assassin: e({
    id: 'aurum_assassin', className: 'Shadow Cabinet Assassin', glyph: 'S', color: 0x2a2420, figure: 'noble', flags: ['evasive', 'sneak_attack'], reactionDefense: 15,
    hp: 7, aim: 70, mobility: 7, defense: 15, damage: [2, 4], range: 7, crit: 35, onHit: ['poisoned', 2],
    weapon: 'Poisoned Hand Crossbow', abilities: ['shoot'],
    loot: [['hand_crossbow', 15], ['aurum_silks', 12]],
    blurb: 'A knife in the dark for the Aurum’s inner circle. Slippery, poisonous, and deadly from the flank.',
  }),
  aurum_bodyguard: e({
    id: 'aurum_bodyguard', className: 'Warforged Bodyguard', glyph: 'G', color: 0x8a7a5a, figure: 'brute', flags: ['unstoppable', 'sentinel'],
    hp: 14, aim: 66, mobility: 5, defense: 20, damage: [3, 5], range: 1.5, crit: 5,
    weapon: 'Slam Fists', abilities: ['strike', 'hunker'],
    loot: [['plate', 10], ['warhammer', 12]],
    blurb: 'A veteran of the Last War, now leased to the rich. Never stunned, never bound.',
  }),
  aurum_archmage: e({
    id: 'aurum_archmage', className: 'Concordian Archmage', glyph: 'M', color: 0xffe08a, figure: 'noble',
    hp: 14, aim: 70, mobility: 5, defense: 15, damage: [3, 5], range: 9, crit: 10, shieldStart: 4,
    weapon: 'Staff of Gilded Fire', abilities: ['shoot', 'golden_storm', 'aurum_ward'],
    loot: [['dragonshard_wand', 30], ['aurum_silks', 30]],
    blurb: 'An inner-circle wizard of the Aurum. Rains molten gold on the squad and wards its allies.',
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

/**
 * Each faction's forces by tier: rank and file, elites, and one champion that leads the
 * toughest pod later in the campaign.
 */
// ---- Large monsters: each fills a 2x2 square, ignores cover, and is easier to hit.
const LARGE: Record<string, UnitTemplate> = {
  bone_colossus: e({
    id: 'bone_colossus', className: 'Bone Colossus', glyph: 'Ω', color: 0xcfc6a8, figure: 'skeleton', undead: true, size: 2, flags: ['unstoppable'],
    hp: 22, aim: 64, mobility: 4, defense: 0, damage: [5, 8], range: 1.5, crit: 10, reach: 2,
    weapon: 'Ossuary Maul', abilities: ['strike'], dtype: 'bludgeoning',
    resist: ['necrotic', 'piercing'], vulnerable: ['radiant', 'bludgeoning'], immune: ['poison'],
    blurb: 'A war-engine of a hundred Karrnathi dead, lashed together with necromantic sinew.',
  }),
  chuul: e({
    id: 'chuul', className: 'Chuul', glyph: 'Ж', color: 0x4a6a5a, figure: 'construct', size: 2,
    hp: 20, aim: 66, mobility: 5, defense: 15, damage: [4, 7], range: 1.5, crit: 10, onHit: ['bound', 1],
    weapon: 'Crushing Pincers', abilities: ['strike'], dtype: 'bludgeoning',
    resist: ['slashing', 'piercing'], vulnerable: ['lightning'], immune: ['poison'], immuneStatus: ['bound'],
    blurb: 'A shelled hunter bred by the daelkyr in Khyber. Its pincers pin prey; its tentacles numb it.',
  }),
  fire_elemental: e({
    id: 'fire_elemental', className: 'Bound Fire Elemental', glyph: 'Ψ', color: 0xff7a2a, figure: 'construct', size: 2, flags: ['evasive'],
    hp: 18, aim: 68, mobility: 7, defense: 5, damage: [4, 6], range: 1.5, crit: 10, onHit: ['burning', 2],
    weapon: 'Searing Touch', abilities: ['strike'], dtype: 'fire',
    resist: ['slashing', 'piercing', 'bludgeoning'], vulnerable: ['cold'], immune: ['fire', 'poison'], immuneStatus: ['burning', 'bound'],
    blurb: 'An elemental torn from a Cannith forge-binding and set loose by the Pure Flame to “purify”.',
  }),
  warforged_titan: e({
    id: 'warforged_titan', className: 'Warforged Titan', glyph: 'Ш', color: 0x8a6a3a, figure: 'brute', size: 2, flags: ['unstoppable', 'sentinel'], shieldStart: 4,
    hp: 26, aim: 62, mobility: 4, defense: 10, damage: [5, 9], range: 1.5, crit: 10, reach: 2,
    weapon: 'Siege Hammer', abilities: ['strike'], dtype: 'bludgeoning',
    resist: ['piercing', 'fire'], vulnerable: ['lightning', 'thunder'], immune: ['poison', 'psychic'], immuneStatus: ['stunned'],
    blurb: 'A Last War siege construct the Aurum bought at auction. It walks through walls of men.',
  }),
};
Object.assign(ENEMIES, LARGE);

/** Strengths, weaknesses and traits, XCOM-style, shown when an enemy is first revealed. */
const DEFENSES: Record<string, Partial<UnitTemplate>> = {
  claw_trooper: { traits: [{ name: 'Disciplined', text: 'Sets up overwatch whenever it can’t shoot.' }] },
  claw_necromancer: { resist: ['necrotic'], traits: [{ name: 'Raise Dead', text: 'Calls up skeletons each few turns. Kill it first.' }] },
  claw_knight: { traits: [{ name: 'Undead Legionnaire', text: 'Feels no pain: shrugs off necrotic, fears radiant light.' }] },
  skeleton: { vulnerable: ['radiant', 'bludgeoning'], resist: ['piercing'], immune: ['poison'], traits: [{ name: 'Brittle Bones', text: 'Maces and hammers shatter it. Arrows rattle through.' }] },
  claw_ghoul: { traits: [{ name: 'Paralysing Claws', text: 'Its hits leave you Bound.' }] },
  claw_deadeye: { traits: [{ name: 'Sharpshooter', text: 'No penalty at long range.' }] },
  claw_vampire: { resist: ['necrotic', 'slashing'], vulnerable: ['radiant', 'fire'], immune: ['poison'], traits: [{ name: 'Blood Drinker', text: 'Heals with every bite and every turn. Burn it or blind it with radiance.' }] },
  claw_bone_knight: { resist: ['necrotic', 'piercing'], vulnerable: ['radiant'], traits: [{ name: 'Champion', text: 'Never stunned or bound. Raises the dead around it.' }] },
  cultist: { traits: [{ name: 'Fanatic', text: 'Fights to the last.' }] },
  cult_priest: { resist: ['psychic'], traits: [{ name: 'Dark Mending', text: 'Heals its allies. A priority target.' }] },
  dolgrim: { resist: ['psychic'], traits: [{ name: 'Four Arms', text: 'A twisted goblin with two mouths and four arms.' }] },
  dolgaunt: { resist: ['psychic'], vulnerable: ['radiant'], traits: [{ name: 'Tentacle Whips', text: 'Lashes out fast. Sunlight and radiance burn it.' }] },
  cult_thrall: { immune: ['psychic'], traits: [{ name: 'Mind-Seeded', text: 'Its mind is gone: psychic attacks find nothing to grip.' }] },
  symbiont_warrior: { resist: ['acid'], vulnerable: ['fire'], traits: [{ name: 'Living Armour', text: 'Symbionts knit its wounds each turn. Fire cooks them.' }] },
  gibbering_mouther: { resist: ['psychic', 'bludgeoning'], vulnerable: ['fire'], traits: [{ name: 'Gibbering', text: 'Its babble lashes the mind. Soft flesh burns well.' }] },
  daelkyr_halfblood: { resist: ['psychic', 'necrotic'], vulnerable: ['radiant'], immuneStatus: ['bound'], traits: [{ name: 'Champion', text: 'Mends followers, breaks minds, and can’t be held.' }] },
  pf_zealot: { resist: ['fire'], traits: [{ name: 'Burning Faith', text: 'Its lance sets you alight. Flames don’t trouble it.' }] },
  pf_archer: { traits: [{ name: 'Templar', text: 'Disciplined archer: holds overwatch.' }] },
  pf_inquisitor: { resist: ['fire', 'radiant'], traits: [{ name: 'Purifier', text: 'Calls down purifying fire on clustered soldiers. Spread out.' }] },
  pf_acolyte: { resist: ['radiant'], traits: [{ name: 'Mending Flame', text: 'Heals the faithful. A priority target.' }] },
  pf_crusader: { resist: ['radiant', 'slashing'], vulnerable: ['necrotic'], traits: [{ name: 'Tower Shield', text: 'Starts warded and gets more from cover. Flank it.' }] },
  pf_exorcist: { resist: ['radiant'], traits: [{ name: 'Holy Brand', text: 'Marks a soldier so every zealot can find them.' }] },
  pf_avenger: { resist: ['fire', 'radiant'], vulnerable: ['necrotic', 'cold'], traits: [{ name: 'Champion', text: 'Touched by the Silver Flame: warded, unstoppable, and burning.' }] },
  aurum_guard: { traits: [{ name: 'Retainer', text: 'Well paid and well armed. Holds overwatch.' }] },
  aurum_duelist: { traits: [{ name: 'Duellist', text: 'A fencer who strikes fast up close.' }] },
  aurum_mage: { resist: ['force'], traits: [{ name: 'Aurum Ward', text: 'Wards its allies. Silence it first.' }] },
  aurum_thug: { traits: [{ name: 'Hired Muscle', text: 'Cheap and plentiful.' }] },
  aurum_assassin: { resist: ['poison'], traits: [{ name: 'Shadow Cabinet', text: 'Evasive, stealthy and deadly from the flank.' }] },
  aurum_bodyguard: { resist: ['piercing'], vulnerable: ['lightning'], immune: ['poison'], immuneStatus: ['stunned', 'bound'], traits: [{ name: 'Warforged', text: 'A living construct: never poisoned, stunned or bound. Lightning fouls its joints.' }] },
  aurum_archmage: { resist: ['fire', 'force'], vulnerable: ['psychic'], traits: [{ name: 'Champion', text: 'Rains molten gold and wards the cabal. Its mind is its weak point.' }] },
  bone_colossus: { traits: [{ name: 'Large', text: 'Fills a 10-ft square, ignores cover, and reaches 10 ft. Easier to hit.' }, { name: 'Shatterable', text: 'Bludgeoning and radiant damage break it apart.' }] },
  chuul: { traits: [{ name: 'Large', text: 'Fills a 10-ft square and ignores cover. Easier to hit.' }, { name: 'Pincer Grip', text: 'Its hits leave you Bound. Blades skitter off its shell; lightning cooks it.' }] },
  fire_elemental: { traits: [{ name: 'Large', text: 'Fills a 10-ft square and ignores cover.' }, { name: 'Living Flame', text: 'Sets you burning. Immune to fire, weapons barely bite; cold puts it out.' }] },
  warforged_titan: { traits: [{ name: 'Large', text: 'Fills a 10-ft square, ignores cover, and reaches 10 ft.' }, { name: 'Siege Construct', text: 'Warded, never stunned, mind-proof. Lightning and thunder shake it apart.' }] },
};
for (const [id, d] of Object.entries(DEFENSES)) if (ENEMIES[id]) Object.assign(ENEMIES[id], d);

export const ROSTER: Record<Faction, { rank: string[]; elite: string[]; champion: string[]; large: string[] }> = {
  claw: { rank: ['claw_trooper', 'claw_ghoul', 'claw_trooper'], elite: ['claw_necromancer', 'claw_knight', 'claw_deadeye', 'claw_vampire'], champion: ['claw_bone_knight'], large: ['bone_colossus'] },
  dragonbelow: { rank: ['cultist', 'cult_thrall', 'dolgrim'], elite: ['cult_priest', 'dolgaunt', 'symbiont_warrior', 'gibbering_mouther'], champion: ['daelkyr_halfblood'], large: ['chuul'] },
  pureflame: { rank: ['pf_zealot', 'pf_archer', 'pf_acolyte'], elite: ['pf_inquisitor', 'pf_crusader', 'pf_exorcist'], champion: ['pf_avenger'], large: ['fire_elemental'] },
  aurum: { rank: ['aurum_guard', 'aurum_thug', 'aurum_guard'], elite: ['aurum_duelist', 'aurum_mage', 'aurum_assassin', 'aurum_bodyguard'], champion: ['aurum_archmage'], large: ['warforged_titan'] },
};

export const MAX_DIFFICULTY = 6;

/**
 * Enemy groups by faction and difficulty (1-6). Each entry is one pod.
 * Higher difficulty means more pods, bigger pods, more elites, and a champion from 4 up.
 */
export function factionPods(f: Faction, difficulty: number, rng: () => number = Math.random): string[][] {
  const d = Math.max(1, Math.min(MAX_DIFFICULTY, difficulty));
  const r = ROSTER[f];
  const pick = (xs: string[]) => xs[Math.floor(rng() * xs.length)];
  const podCount = d >= 3 ? 3 : 2;
  const size = Math.min(5, 2 + Math.floor(d / 2));
  const eliteChance = Math.min(0.6, 0.05 + d * 0.1);
  const pods: string[][] = [];
  for (let p = 0; p < podCount; p++) {
    const pod: string[] = [];
    // The last pod is led by the champion on hard missions.
    if (d >= 4 && p === podCount - 1) pod.push(pick(r.champion));
    // Every pod after the first gets at least one elite once the campaign warms up.
    if (d >= 2 && p > 0 && pod.length < size) pod.push(pick(r.elite));
    // From the mid campaign a Large monster can lead the second pod.
    if (d >= 3 && p === 1 && rng() < 0.5) pod.splice(0, 1, pick(r.large));
    while (pod.length < size) pod.push(rng() < eliteChance ? pick(r.elite) : pick(r.rank));
    pods.push(pod);
  }
  return pods;
}

/**
 * Enemies grow with the campaign: each threat level above 1 adds health, accuracy, damage,
 * defence and crit, so a level-12 squad still meets a fair fight.
 */
export function scaleEnemy(t: UnitTemplate, threat: number): UnitTemplate {
  const l = Math.max(1, Math.min(12, Math.round(threat))) - 1;
  if (l === 0) return t;
  const bump = Math.floor(l / 2);
  return {
    ...t,
    hp: Math.round(t.hp * (1 + l * 0.28)),
    aim: t.aim + Math.round(l * 1.5),
    defense: t.defense + Math.floor(l / 3) * 2,
    damage: [t.damage[0] + bump, t.damage[1] + bump],
    crit: t.crit + l,
    shieldStart: t.shieldStart ? t.shieldStart + bump : t.shieldStart,
  };
}
