import type { ArmorCategory, WeaponProf } from './items';

/** D&D character rules: ability scores, proficiencies, skills, expertise, and feats. */

export type Ability = 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha';
export const ABILITY_LIST: Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABILITY_NAME: Record<Ability, string> = {
  str: 'Strength',
  dex: 'Dexterity',
  con: 'Constitution',
  int: 'Intelligence',
  wis: 'Wisdom',
  cha: 'Charisma',
};
export type Scores = Record<Ability, number>;

export const mod = (score: number): number => Math.floor((score - 10) / 2);
export const fmtMod = (m: number): string => (m >= 0 ? `+${m}` : `${m}`);
/** Proficiency bonus by total level, as in D&D. */
export const profBonus = (level: number): number => 2 + Math.floor((Math.max(1, level) - 1) / 4);
export const MAX_SCORE = 20;

export type Skill =
  | 'Acrobatics' | 'Animal Handling' | 'Arcana' | 'Athletics' | 'Deception' | 'History' | 'Insight' | 'Intimidation'
  | 'Investigation' | 'Medicine' | 'Nature' | 'Perception' | 'Performance' | 'Persuasion' | 'Religion'
  | 'Sleight of Hand' | 'Stealth' | 'Survival';

export const SKILL_ABILITY: Record<Skill, Ability> = {
  Acrobatics: 'dex', 'Animal Handling': 'wis', Arcana: 'int', Athletics: 'str', Deception: 'cha', History: 'int',
  Insight: 'wis', Intimidation: 'cha', Investigation: 'int', Medicine: 'wis', Nature: 'int', Perception: 'wis',
  Performance: 'cha', Persuasion: 'cha', Religion: 'int', 'Sleight of Hand': 'dex', Stealth: 'dex', Survival: 'wis',
};

/** What a skill does on the battlefield, when it does anything. */
export const SKILL_EFFECT: Partial<Record<Skill, string>> = {
  Perception: '+5 ft sight (expertise: +10 ft)',
  Acrobatics: '+3 defense (expertise: +6)',
  Stealth: 'Reaction shots against you take -5 aim (expertise: -10)',
  Athletics: 'Melee attacks +3 aim (expertise: +6)',
};

export interface ClassRules {
  /** Score order for the standard array, best first. */
  priority: Ability[];
  armor: ArmorCategory[];
  shields: boolean;
  weapons: WeaponProf[];
  /** Specific weapons outside the class's groups (D&D lists like "hand crossbows, rapiers"). */
  extraWeapons?: string[];
  /** Proficiencies gained when multiclassing into this class. */
  multi: { armor: ArmorCategory[]; weapons: WeaponProf[]; extraWeapons?: string[]; skills: number };
  skills: Skill[];
  /** Expertise as [skill, class level it arrives at]. */
  expertise?: [Skill, number][];
  spell?: Ability;
  /** Starting weapons in each slot. */
  kit: { ranged: string | null; melee: string | null; shield?: string };
  /** Class levels that grant an Ability Score Improvement or a feat. */
  asi: number[];
}

/** Baldur's Gate 3 grants a feat or ability score improvement at 4, 8, and 12. */
const ASI = [4, 8, 12];

export const CLASS_RULES: Record<string, ClassRules> = {
  barbarian: {
    priority: ['str', 'con', 'dex', 'wis', 'cha', 'int'],
    armor: ['light', 'medium'], shields: true, weapons: ['simple', 'martial'],
    multi: { armor: [], weapons: ['simple', 'martial'], skills: 0 },
    skills: ['Athletics', 'Intimidation'],
    kit: { ranged: 'javelins', melee: 'greataxe' }, asi: ASI,
  },
  bard: {
    priority: ['cha', 'dex', 'con', 'wis', 'int', 'str'],
    armor: ['light'], shields: false, weapons: ['simple'], extraWeapons: ['hand_crossbow', 'longsword', 'rapier', 'shortsword', 'aurum_rapier'],
    multi: { armor: ['light'], weapons: [], skills: 1 },
    skills: ['Performance', 'Persuasion', 'Deception'], expertise: [['Persuasion', 3], ['Performance', 3]],
    spell: 'cha', kit: { ranged: 'hand_crossbow', melee: 'rapier' }, asi: ASI,
  },
  cleric: {
    priority: ['wis', 'con', 'str', 'dex', 'cha', 'int'],
    armor: ['light', 'medium'], shields: true, weapons: ['simple'],
    multi: { armor: ['light', 'medium'], weapons: [], skills: 0 },
    skills: ['Religion', 'Insight'],
    spell: 'wis', kit: { ranged: 'sacred_flame', melee: 'mace', shield: 'shield' }, asi: ASI,
  },
  druid: {
    priority: ['wis', 'con', 'dex', 'int', 'cha', 'str'],
    armor: ['light', 'medium'], shields: true, weapons: ['simple'],
    multi: { armor: ['light', 'medium'], weapons: [], skills: 0 },
    skills: ['Nature', 'Survival'],
    spell: 'wis', kit: { ranged: 'produce_flame', melee: 'quarterstaff' }, asi: ASI,
  },
  fighter: {
    priority: ['dex', 'str', 'con', 'wis', 'int', 'cha'],
    armor: ['light', 'medium', 'heavy'], shields: true, weapons: ['simple', 'martial'],
    multi: { armor: ['light', 'medium'], weapons: ['simple', 'martial'], skills: 0 },
    skills: ['Athletics', 'Perception'],
    kit: { ranged: 'repeating_crossbow', melee: 'longsword' }, asi: [4, 6, 8, 12],
  },
  monk: {
    priority: ['dex', 'wis', 'con', 'str', 'int', 'cha'],
    armor: [], shields: false, weapons: ['simple'], extraWeapons: ['shortsword'],
    multi: { armor: [], weapons: ['simple'], extraWeapons: ['shortsword'], skills: 0 },
    skills: ['Acrobatics', 'Insight'],
    kit: { ranged: 'javelins', melee: 'unarmed' }, asi: ASI,
  },
  paladin: {
    priority: ['str', 'cha', 'con', 'wis', 'dex', 'int'],
    armor: ['light', 'medium', 'heavy'], shields: true, weapons: ['simple', 'martial'],
    multi: { armor: ['light', 'medium'], weapons: ['simple', 'martial'], skills: 0 },
    skills: ['Athletics', 'Religion'],
    spell: 'cha', kit: { ranged: 'javelins', melee: 'longsword', shield: 'shield' }, asi: ASI,
  },
  ranger: {
    priority: ['dex', 'wis', 'con', 'str', 'int', 'cha'],
    armor: ['light', 'medium'], shields: true, weapons: ['simple', 'martial'],
    multi: { armor: ['light', 'medium'], weapons: ['simple', 'martial'], skills: 1 },
    skills: ['Perception', 'Stealth', 'Survival'],
    spell: 'wis', kit: { ranged: 'longbow', melee: 'shortsword' }, asi: ASI,
  },
  rogue: {
    priority: ['dex', 'con', 'wis', 'int', 'cha', 'str'],
    armor: ['light'], shields: false, weapons: ['simple'], extraWeapons: ['hand_crossbow', 'longsword', 'rapier', 'shortsword', 'aurum_rapier'],
    multi: { armor: ['light'], weapons: [], skills: 1 },
    skills: ['Stealth', 'Acrobatics', 'Perception', 'Sleight of Hand'], expertise: [['Stealth', 1], ['Perception', 1], ['Acrobatics', 6]],
    kit: { ranged: 'hand_crossbow', melee: 'shortsword' }, asi: [4, 8, 10, 12],
  },
  sorcerer: {
    priority: ['cha', 'con', 'dex', 'wis', 'int', 'str'],
    armor: [], shields: false, weapons: [], extraWeapons: ['dagger', 'quarterstaff', 'khyber_dagger'],
    multi: { armor: [], weapons: [], skills: 0 },
    skills: ['Arcana', 'Intimidation'],
    spell: 'cha', kit: { ranged: 'fire_bolt', melee: 'dagger' }, asi: ASI,
  },
  warlock: {
    priority: ['cha', 'con', 'dex', 'wis', 'int', 'str'],
    armor: ['light'], shields: false, weapons: ['simple'],
    multi: { armor: ['light'], weapons: ['simple'], skills: 0 },
    skills: ['Arcana', 'Deception'],
    spell: 'cha', kit: { ranged: 'eldritch_blast', melee: 'dagger' }, asi: ASI,
  },
  wizard: {
    priority: ['int', 'con', 'dex', 'wis', 'cha', 'str'],
    armor: [], shields: false, weapons: [], extraWeapons: ['dagger', 'quarterstaff', 'khyber_dagger'],
    multi: { armor: [], weapons: [], skills: 0 },
    skills: ['Arcana', 'History'],
    spell: 'int', kit: { ranged: 'fire_bolt', melee: 'quarterstaff' }, asi: ASI,
  },
  artificer: {
    priority: ['int', 'con', 'dex', 'wis', 'str', 'cha'],
    armor: ['light', 'medium'], shields: true, weapons: ['simple', 'firearm'],
    multi: { armor: ['light', 'medium'], weapons: ['firearm'], skills: 0 },
    skills: ['Arcana', 'Investigation'],
    spell: 'int', kit: { ranged: 'thunder_cannon', melee: 'mace' }, asi: ASI,
  },
  bloodhunter: {
    priority: ['dex', 'con', 'wis', 'int', 'str', 'cha'],
    armor: ['light', 'medium'], shields: true, weapons: ['simple', 'martial'],
    multi: { armor: ['light'], weapons: ['simple', 'martial'], skills: 0 },
    skills: ['Survival', 'Athletics'],
    spell: 'int', kit: { ranged: 'shortbow', melee: 'hunters_blade' }, asi: ASI,
  },
};

/** Standard array with a +2 / +1 boost to the two best scores. */
const ARRAY = [17, 15, 13, 12, 10, 8];
export function startingScores(classId: string): Scores {
  const p = CLASS_RULES[classId]?.priority ?? ABILITY_LIST;
  return Object.fromEntries(p.map((a, i) => [a, ARRAY[i]])) as Scores;
}

// ------------------------------------------------------------ feats

export interface FeatDef {
  id: string;
  name: string;
  description: string;
  /** +1 to one of these scores (the first that isn't already 20). */
  plusOne?: Ability[];
  requires?: { armor?: ArmorCategory; notArmor?: ArmorCategory; shields?: boolean };
  /** An ability the feat adds to the soldier's bar. */
  ability?: string;
  /** Origin feats come from a background at level 1 (they can still be taken later). */
  origin?: boolean;
}

export const FEATS: FeatDef[] = [
  { id: 'alert', name: 'Alert', description: 'Always ready: +10 ft sight and +5 defense.', origin: true },
  { id: 'tough', name: 'Tough', description: '+1 HP for every level you have.', origin: true },
  { id: 'lucky', name: 'Lucky', description: 'Fortune smiles: +5 aim, +5 defense, and +5% crit.', origin: true },
  { id: 'mobile', name: 'Mobile', description: '+5 ft movement, and reaction shots against you take -20 aim.' },
  { id: 'sharpshooter', name: 'Sharpshooter', description: 'Ranged attacks ignore long-range penalties and deal +1 damage.' },
  { id: 'great_weapon_master', name: 'Great Weapon Master', description: 'Melee attacks deal +2 damage at -5 aim.' },
  { id: 'crossbow_expert', name: 'Crossbow Expert', description: 'Crossbows gain +10 aim and +10% crit.' },
  { id: 'sentinel', name: 'Sentinel', description: 'Your reaction shots are taken at full aim.' },
  { id: 'savage_attacker', name: 'Savage Attacker', description: 'Melee attacks deal +1 damage.', origin: true },
  { id: 'war_caster', name: 'War Caster', description: 'Spell attacks gain +10 aim; you shrug off Bound and Stunned.' },
  { id: 'skulker', name: 'Skulker', description: '+10 defense while next to cover.' },
  { id: 'healer', name: 'Healer', description: 'Your heals and wards are 2 points stronger.', origin: true },
  { id: 'resilient', name: 'Resilient', description: '+1 Constitution and +2 HP.', plusOne: ['con'] },
  { id: 'observant', name: 'Observant', description: '+1 Wisdom or Intelligence and +10 ft sight.', plusOne: ['wis', 'int'] },
  { id: 'athlete', name: 'Athlete', description: '+1 Strength or Dexterity and +5 ft movement.', plusOne: ['str', 'dex'] },
  { id: 'magic_initiate', name: 'Magic Initiate', description: 'Proficiency with spellcasting foci; spell attacks use your best mental score.', origin: true },
  { id: 'weapon_master', name: 'Weapon Master', description: '+1 Strength or Dexterity and proficiency with martial weapons.', plusOne: ['str', 'dex'] },
  { id: 'lightly_armored', name: 'Lightly Armored', description: '+1 Strength or Dexterity and proficiency with light armor.', plusOne: ['str', 'dex'], requires: { notArmor: 'light' } },
  { id: 'moderately_armored', name: 'Moderately Armored', description: '+1 Strength or Dexterity and proficiency with medium armor.', plusOne: ['str', 'dex'], requires: { armor: 'light', notArmor: 'medium' } },
  { id: 'heavily_armored', name: 'Heavily Armored', description: '+1 Strength and proficiency with heavy armor.', plusOne: ['str'], requires: { armor: 'medium', notArmor: 'heavy' } },
  { id: 'actor', name: 'Actor', description: '+1 Charisma; a born mimic, so reaction shots against you take -10 aim.', plusOne: ['cha'] },
  { id: 'charger', name: 'Charger', description: '+1 Strength or Dexterity; +5 ft movement and +1 melee damage.', plusOne: ['str', 'dex'] },
  { id: 'defensive_duelist', name: 'Defensive Duelist', description: '+1 Dexterity; +10 defense while your melee weapon is a finesse blade.', plusOne: ['dex'] },
  { id: 'dual_wielder', name: 'Dual Wielder', description: '+1 Strength or Dexterity; your Off-hand Strike hits at full damage and you gain +5 defense.', plusOne: ['str', 'dex'] },
  { id: 'dungeon_delver', name: 'Dungeon Delver', description: 'At home in Khyber’s tunnels: +10 ft sight and +2 HP.' },
  { id: 'durable', name: 'Durable', description: '+1 Constitution; recover 1 HP at the start of each turn.', plusOne: ['con'] },
  { id: 'elemental_adept', name: 'Elemental Adept', description: '+1 to your spellcasting score; spell attacks deal +1 damage and gain +5% crit.', plusOne: ['int', 'wis', 'cha'] },
  { id: 'mage_slayer', name: 'Mage Slayer', description: '+1 Strength or Dexterity; melee attacks gain +10% crit and you shrug off Bound and Stunned.', plusOne: ['str', 'dex'] },
  { id: 'martial_adept', name: 'Martial Adept', description: 'Learn a battle manoeuvre: the Trip Attack ability.', ability: 'trip_attack' },
  { id: 'medium_armor_master', name: 'Medium Armor Master', description: '+1 Strength or Dexterity; +5 defense in medium armor.', plusOne: ['str', 'dex'], requires: { armor: 'medium' } },
  { id: 'performer', name: 'Performer', description: '+1 Charisma; learn Bardic Inspiration.', plusOne: ['cha'], ability: 'bardic_inspiration' },
  { id: 'polearm_master', name: 'Polearm Master', description: '+1 Strength or Dexterity; with a glaive, lance, or quarterstaff, +1 melee damage and your Off-hand Strike hits with the butt at full damage.', plusOne: ['str', 'dex'] },
  { id: 'ritual_caster', name: 'Ritual Caster', description: '+1 to your spellcasting score; start every mission behind a 2-point ward.', plusOne: ['int', 'wis', 'cha'] },
  { id: 'shield_master', name: 'Shield Master', description: '+1 Strength; +5 defense and a 2-point ward at the start of each mission.', plusOne: ['str'], requires: { shields: true } },
  { id: 'skilled', name: 'Skilled', description: 'Proficiency in Perception, Acrobatics, and Athletics (whichever you lack).', origin: true },
  { id: 'spell_sniper', name: 'Spell Sniper', description: '+1 to your spellcasting score; spell attacks gain +2 range and +10 aim.', plusOne: ['int', 'wis', 'cha'] },
  { id: 'tavern_brawler', name: 'Tavern Brawler', description: '+1 Strength or Constitution; melee attacks deal +1 damage and gain +5 aim.', plusOne: ['str', 'con'], origin: true },
  { id: 'crafter', name: 'Crafter', description: 'You keep your kit in perfect order: +1 HP and a 1-point ward at the start of each mission.', origin: true },
  { id: 'musician', name: 'Musician', description: 'A rousing tune before the fight: learn Bardic Inspiration.', ability: 'bardic_inspiration', origin: true },
  { id: 'heavy_armor_master', name: 'Heavy Armor Master', description: '+1 Strength; in heavy armor, +2 HP and +5 defense.', plusOne: ['str'], requires: { armor: 'heavy' } },
];
export const FEAT: Record<string, FeatDef> = Object.fromEntries(FEATS.map((f) => [f.id, f]));

// ------------------------------------------------------------ backgrounds

export interface BackgroundDef {
  id: string;
  name: string;
  blurb: string;
  skills: [Skill, Skill];
  /** The origin feat this background grants at level 1. */
  feat: string;
  /** +1 to each of these when the soldier is created. */
  scores: [Ability, Ability];
}

/** D&D 2024-style backgrounds: two skills, an origin feat, and +1 to two scores. */
export const BACKGROUNDS: BackgroundDef[] = [
  { id: 'acolyte', name: 'Acolyte', blurb: 'Raised in a temple of the Sovereign Host or the Silver Flame.', skills: ['Insight', 'Religion'], feat: 'magic_initiate', scores: ['wis', 'cha'] },
  { id: 'artisan', name: 'Artisan', blurb: 'Apprenticed in a dragonmarked house workshop.', skills: ['Investigation', 'Persuasion'], feat: 'crafter', scores: ['int', 'dex'] },
  { id: 'charlatan', name: 'Charlatan', blurb: 'Sold miracle cures and forged papers in the Lower Wards.', skills: ['Deception', 'Sleight of Hand'], feat: 'skilled', scores: ['cha', 'dex'] },
  { id: 'criminal', name: 'Criminal', blurb: 'Ran with the Boromar Clan or the Daask.', skills: ['Sleight of Hand', 'Stealth'], feat: 'alert', scores: ['dex', 'int'] },
  { id: 'entertainer', name: 'Entertainer', blurb: 'Played the clubs and theatres of the Upper Wards.', skills: ['Acrobatics', 'Performance'], feat: 'musician', scores: ['cha', 'dex'] },
  { id: 'farmer', name: 'Farmer', blurb: 'Worked the fields of Aundair before the war came.', skills: ['Animal Handling', 'Nature'], feat: 'tough', scores: ['con', 'str'] },
  { id: 'guard', name: 'Guard', blurb: 'Walked a beat with the Sharn Watch.', skills: ['Athletics', 'Perception'], feat: 'alert', scores: ['str', 'wis'] },
  { id: 'guide', name: 'Guide', blurb: 'Led travellers through the Eldeen Reaches.', skills: ['Stealth', 'Survival'], feat: 'magic_initiate', scores: ['wis', 'dex'] },
  { id: 'hermit', name: 'Hermit', blurb: 'Lived alone in the Mournland’s edge, studying the dead-gray mist.', skills: ['Medicine', 'Religion'], feat: 'healer', scores: ['wis', 'con'] },
  { id: 'merchant', name: 'Merchant', blurb: 'Traded along the lightning rail for House Orien.', skills: ['Animal Handling', 'Persuasion'], feat: 'lucky', scores: ['int', 'cha'] },
  { id: 'noble', name: 'Noble', blurb: 'Born to a minor Brelish house with big debts.', skills: ['History', 'Persuasion'], feat: 'skilled', scores: ['cha', 'int'] },
  { id: 'sage', name: 'Sage', blurb: 'Studied at Morgrave University.', skills: ['Arcana', 'History'], feat: 'magic_initiate', scores: ['int', 'wis'] },
  { id: 'sailor', name: 'Sailor', blurb: 'Crewed an elemental airship out of Lyrandar Tower.', skills: ['Acrobatics', 'Perception'], feat: 'tavern_brawler', scores: ['dex', 'str'] },
  { id: 'scribe', name: 'Scribe', blurb: 'Copied contracts for House Sivis.', skills: ['Investigation', 'Perception'], feat: 'skilled', scores: ['int', 'dex'] },
  { id: 'soldier', name: 'Soldier', blurb: 'Fought in the Last War and came home changed.', skills: ['Athletics', 'Intimidation'], feat: 'savage_attacker', scores: ['str', 'con'] },
  { id: 'wayfarer', name: 'Wayfarer', blurb: 'Grew up on the streets of Fallen and the Cogs.', skills: ['Insight', 'Stealth'], feat: 'lucky', scores: ['dex', 'wis'] },
];
export const BACKGROUND: Record<string, BackgroundDef> = Object.fromEntries(BACKGROUNDS.map((b) => [b.id, b]));
