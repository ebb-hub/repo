import type { PassiveFlag, Stats } from '../game/types';
import { ABILITIES } from './abilities';

export interface Passive {
  stats?: Partial<Stats>;
  flag?: PassiveFlag;
}

export interface Talent {
  id: string;
  name: string;
  description: string;
  /** Class level needed to pick it. */
  tier: number;
  /** Set for subclass talents. */
  subclass?: string;
  ability?: string;
  passive?: Passive;
}

export interface SubclassDef {
  id: string;
  name: string;
  blurb: string;
}

export interface ClassDef {
  id: string;
  name: string;
  glyph: string;
  color: number;
  blurb: string;
  hpPerLevel: number;
  base: { hp: number; aim: number; defense: number; mobility: number };
  weapon: string;
  armor: string;
  /** Abilities gained on taking the first level in this class. */
  starters: string[];
  starterFlags?: PassiveFlag[];
  subclasses: [SubclassDef, SubclassDef];
  talents: Talent[];
}

/** Talent that grants an ability. */
const ta = (cls: string, tier: number, ability: string, subclass?: string): Talent => ({
  id: `${cls}.${ability}`,
  name: ABILITIES[ability].name,
  description: ABILITIES[ability].description,
  tier,
  subclass,
  ability,
});

/** Talent that grants a passive bonus. */
const tp = (cls: string, tier: number, id: string, name: string, description: string, passive: Passive, subclass?: string): Talent => ({
  id: `${cls}.${id}`,
  name,
  description,
  tier,
  subclass,
  passive,
});

const sc = (id: string, name: string, blurb: string): SubclassDef => ({ id, name, blurb });

const LIST: ClassDef[] = [
  {
    id: 'barbarian', name: 'Barbarian', glyph: 'Ba', color: 0x9a5b2b, hpPerLevel: 3,
    base: { hp: 12, aim: 64, defense: 5, mobility: 7 }, weapon: 'greataxe', armor: 'hide',
    blurb: 'A Shifter or Talenta warrior whose fury carries them through anything.',
    starters: ['rage'],
    subclasses: [sc('berserker', 'Path of the Berserker', 'Pure, relentless violence.'), sc('totem', 'Path of the Totem Warrior', 'Draws on the spirits of beasts.')],
    talents: [
      ta('barbarian', 2, 'reckless_attack'),
      tp('barbarian', 4, 'danger_sense', 'Danger Sense', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }),
      tp('barbarian', 6, 'brutal_critical', 'Brutal Critical', '+15% crit chance.', { stats: { crit: 15 } }),
      tp('barbarian', 3, 'frenzy', 'Frenzy', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'berserker'),
      tp('barbarian', 5, 'mindless_rage', 'Mindless Rage', 'Immune to Bound and Stunned.', { flag: 'unstoppable' }, 'berserker'),
      ta('barbarian', 8, 'intimidating_presence', 'berserker'),
      tp('barbarian', 3, 'bear_spirit', 'Bear Spirit', '+3 HP and +10 defense.', { stats: { hp: 3, defense: 10 } }, 'totem'),
      tp('barbarian', 5, 'eagle_aspect', 'Aspect of the Eagle', '+2 movement and +2 sight.', { stats: { mobility: 2, sight: 2 } }, 'totem'),
      ta('barbarian', 8, 'wolf_totem', 'totem'),
    ],
  },
  {
    id: 'bard', name: 'Bard', glyph: 'Bd', color: 0x8a3b7a, hpPerLevel: 2,
    base: { hp: 8, aim: 70, defense: 5, mobility: 6 }, weapon: 'hand_crossbow', armor: 'leather',
    blurb: 'A Phiarlan-trained performer whose words cut as deep as blades.',
    starters: ['bardic_inspiration', 'vicious_mockery'],
    subclasses: [sc('lore', 'College of Lore', 'Secrets, wit, and stolen magic.'), sc('valor', 'College of Valor', 'Skalds who sing in the front line.')],
    talents: [
      ta('bard', 2, 'song_of_rest'),
      tp('bard', 4, 'jack_of_all_trades', 'Jack of All Trades', '+5 aim and +5 defense.', { stats: { aim: 5, defense: 5 } }),
      ta('bard', 6, 'countercharm'),
      ta('bard', 3, 'cutting_words', 'lore'),
      ta('bard', 5, 'fireball', 'lore'),
      tp('bard', 8, 'peerless_skill', 'Peerless Skill', '+10 aim when attacking before using any action, and +10% crit.', { flag: 'steady_aim', stats: { crit: 10 } }, 'lore'),
      tp('bard', 3, 'combat_inspiration', 'Combat Inspiration', '+5 aim and +10 defense.', { stats: { aim: 5, defense: 10 } }, 'valor'),
      tp('bard', 5, 'extra_attack', 'Extra Attack', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }, 'valor'),
      ta('bard', 8, 'battle_magic', 'valor'),
    ],
  },
  {
    id: 'cleric', name: 'Cleric', glyph: 'C', color: 0xb8a14a, hpPerLevel: 2,
    base: { hp: 9, aim: 66, defense: 10, mobility: 6 }, weapon: 'sacred_flame', armor: 'chain',
    blurb: 'A priest of the Sovereign Host or the Silver Flame, healer and holy warrior.',
    starters: ['cure_wounds'],
    subclasses: [sc('life', 'Life Domain', 'Keeps everyone standing.'), sc('war', 'War Domain', 'A temple-trained battle priest.')],
    talents: [
      ta('cleric', 2, 'bless'),
      ta('cleric', 4, 'spirit_guardians'),
      ta('cleric', 6, 'mass_healing'),
      tp('cleric', 3, 'disciple_of_life', 'Disciple of Life', 'Your heals and wards are 2 points stronger.', { flag: 'healer' }, 'life'),
      ta('cleric', 5, 'preserve_life', 'life'),
      tp('cleric', 8, 'supreme_healing', 'Blessed Healer', '+3 HP and regenerate 1 HP each turn.', { flag: 'regeneration', stats: { hp: 3 } }, 'life'),
      tp('cleric', 3, 'war_priest', 'War Priest', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }, 'war'),
      ta('cleric', 5, 'guided_strike', 'war'),
      tp('cleric', 8, 'avatar_of_battle', 'Avatar of Battle', '+15 defense and +3 HP.', { stats: { defense: 15, hp: 3 } }, 'war'),
    ],
  },
  {
    id: 'druid', name: 'Druid', glyph: 'D', color: 0x4a7a3a, hpPerLevel: 2,
    base: { hp: 8, aim: 66, defense: 5, mobility: 6 }, weapon: 'produce_flame', armor: 'hide',
    blurb: 'A Warden of the Wood who commands vine, storm, and beast.',
    starters: ['entangle'],
    subclasses: [sc('land', 'Circle of the Land', 'Calls on the land’s own power.'), sc('moon', 'Circle of the Moon', 'Takes the shape of great beasts.')],
    talents: [
      ta('druid', 2, 'healing_word'),
      ta('druid', 4, 'thorn_whip'),
      tp('druid', 6, 'timeless_body', 'Timeless Body', 'Regenerate 1 HP each turn.', { flag: 'regeneration' }),
      ta('druid', 3, 'call_lightning', 'land'),
      tp('druid', 5, 'lands_stride', 'Land’s Stride', '+1 movement and immune to Bound and Stunned.', { flag: 'unstoppable', stats: { mobility: 1 } }, 'land'),
      tp('druid', 8, 'natures_ward', 'Nature’s Ward', '+15 defense and +2 HP.', { stats: { defense: 15, hp: 2 } }, 'land'),
      ta('druid', 3, 'wild_shape', 'moon'),
      tp('druid', 5, 'primal_strike', 'Primal Strike', '+1 damage and +3 HP.', { stats: { damage: 1, hp: 3 } }, 'moon'),
      ta('druid', 8, 'elemental_fury', 'moon'),
    ],
  },
  {
    id: 'fighter', name: 'Fighter', glyph: 'F', color: 0x8a6d3b, hpPerLevel: 3,
    base: { hp: 11, aim: 70, defense: 10, mobility: 6 }, weapon: 'repeating_crossbow', armor: 'chain',
    blurb: 'A veteran of the Last War. Tough, steady, and able to push past their limits.',
    starters: ['second_wind'],
    subclasses: [sc('champion', 'Champion', 'Raw athletic excellence.'), sc('battlemaster', 'Battle Master', 'A tactician with a manoeuvre for every situation.')],
    talents: [
      ta('fighter', 2, 'action_surge'),
      tp('fighter', 4, 'extra_attack', 'Extra Attack', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }),
      tp('fighter', 6, 'indomitable', 'Indomitable', 'Immune to Bound and Stunned, and +5 defense.', { flag: 'unstoppable', stats: { defense: 5 } }),
      tp('fighter', 3, 'improved_critical', 'Improved Critical', '+15% crit chance.', { stats: { crit: 15 } }, 'champion'),
      tp('fighter', 5, 'remarkable_athlete', 'Remarkable Athlete', '+1 movement and +5 aim.', { stats: { mobility: 1, aim: 5 } }, 'champion'),
      tp('fighter', 8, 'survivor', 'Survivor', 'Regenerate 1 HP each turn.', { flag: 'regeneration' }, 'champion'),
      ta('fighter', 3, 'precision_attack', 'battlemaster'),
      ta('fighter', 5, 'trip_attack', 'battlemaster'),
      ta('fighter', 8, 'commanders_strike', 'battlemaster'),
    ],
  },
  {
    id: 'monk', name: 'Monk', glyph: 'M', color: 0xc07a2a, hpPerLevel: 2,
    base: { hp: 9, aim: 70, defense: 15, mobility: 8 }, weapon: 'unarmed', armor: 'padded_coat',
    blurb: 'A disciple of the Dreaming Dark’s old enemies, fast as thought.',
    starters: ['flurry_of_blows'],
    subclasses: [sc('openhand', 'Way of the Open Hand', 'Masters of the killing blow.'), sc('shadow', 'Way of Shadow', 'Ninja who move between shadows.')],
    talents: [
      ta('monk', 2, 'patient_defense'),
      ta('monk', 4, 'stunning_strike'),
      tp('monk', 6, 'evasion', 'Evasion', 'Reaction shots against you take -20 aim, and +5 defense.', { flag: 'evasive', stats: { defense: 5 } }),
      ta('monk', 3, 'wholeness_of_body', 'openhand'),
      tp('monk', 5, 'tranquility', 'Tranquility', '+10 defense and +2 HP.', { stats: { defense: 10, hp: 2 } }, 'openhand'),
      ta('monk', 8, 'quivering_palm', 'openhand'),
      ta('monk', 3, 'shadow_step', 'shadow'),
      tp('monk', 5, 'cloak_of_shadows', 'Cloak of Shadows', '+3 damage against flanked targets.', { flag: 'sneak_attack' }, 'shadow'),
      tp('monk', 8, 'opportunist', 'Opportunist', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'shadow'),
    ],
  },
  {
    id: 'paladin', name: 'Paladin', glyph: 'Pa', color: 0xd0c49a, hpPerLevel: 3,
    base: { hp: 12, aim: 66, defense: 15, mobility: 6 }, weapon: 'longsword', armor: 'plate',
    blurb: 'A holy knight sworn to an oath, shield of the weak.',
    starters: ['lay_on_hands'],
    subclasses: [sc('devotion', 'Oath of Devotion', 'Honesty, courage, and holy light.'), sc('vengeance', 'Oath of Vengeance', 'Punish the wicked at any cost.')],
    talents: [
      ta('paladin', 2, 'divine_smite'),
      tp('paladin', 4, 'aura_of_protection', 'Aura of Protection', '+10 defense.', { stats: { defense: 10 } }),
      tp('paladin', 6, 'extra_attack', 'Extra Attack', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }),
      ta('paladin', 3, 'sacred_weapon', 'devotion'),
      tp('paladin', 5, 'aura_of_devotion', 'Aura of Devotion', 'Immune to Bound and Stunned.', { flag: 'unstoppable' }, 'devotion'),
      ta('paladin', 8, 'holy_nimbus', 'devotion'),
      ta('paladin', 3, 'vow_of_enmity', 'vengeance'),
      tp('paladin', 5, 'relentless_avenger', 'Relentless Avenger', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'vengeance'),
      tp('paladin', 8, 'avenging_angel', 'Avenging Angel', '+2 movement and +10 aim.', { stats: { mobility: 2, aim: 10 } }, 'vengeance'),
    ],
  },
  {
    id: 'ranger', name: 'Ranger', glyph: 'R', color: 0x3f6b4a, hpPerLevel: 2,
    base: { hp: 10, aim: 74, defense: 10, mobility: 7 }, weapon: 'longbow', armor: 'leather',
    blurb: 'A House Tharashk tracker who never loses a quarry.',
    starters: ['hunters_mark'],
    subclasses: [sc('hunter', 'Hunter', 'Specialist in bringing down big prey.'), sc('gloomstalker', 'Gloom Stalker', 'At home in the dark under Sharn.')],
    talents: [
      tp('ranger', 2, 'steady_aim', 'Steady Aim', '+10 aim when attacking before using any action.', { flag: 'steady_aim' }),
      ta('ranger', 4, 'volley'),
      tp('ranger', 6, 'vanish', 'Vanish', '+10 defense next to cover, and +5 defense.', { flag: 'cover_master', stats: { defense: 5 } }),
      tp('ranger', 3, 'colossus_slayer', 'Colossus Slayer', '+15 aim against wounded targets.', { flag: 'executioner' }, 'hunter'),
      tp('ranger', 5, 'escape_the_horde', 'Escape the Horde', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }, 'hunter'),
      tp('ranger', 8, 'multiattack', 'Multiattack', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }, 'hunter'),
      tp('ranger', 3, 'dread_ambusher', 'Dread Ambusher', '+2 movement and +5 aim.', { stats: { mobility: 2, aim: 5 } }, 'gloomstalker'),
      tp('ranger', 5, 'iron_mind', 'Iron Mind', 'Immune to Bound and Stunned.', { flag: 'unstoppable' }, 'gloomstalker'),
      tp('ranger', 8, 'stalkers_flurry', 'Stalker’s Flurry', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'gloomstalker'),
    ],
  },
  {
    id: 'rogue', name: 'Rogue', glyph: 'Ro', color: 0x4a4a5e, hpPerLevel: 2,
    base: { hp: 9, aim: 72, defense: 15, mobility: 7 }, weapon: 'hand_crossbow', armor: 'leather',
    blurb: 'A Lower Dura cutpurse turned operative. Deadly from the flank.',
    starters: ['cunning_action'],
    starterFlags: ['sneak_attack'],
    subclasses: [sc('thief', 'Thief', 'Fast hands and faster feet.'), sc('assassin', 'Assassin', 'One shot, one kill.')],
    talents: [
      tp('rogue', 2, 'uncanny_dodge', 'Uncanny Dodge', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }),
      tp('rogue', 4, 'evasion', 'Evasion', '+10 defense.', { stats: { defense: 10 } }),
      tp('rogue', 6, 'reliable_talent', 'Reliable Talent', '+10 aim.', { stats: { aim: 10 } }),
      tp('rogue', 3, 'fast_hands', 'Fast Hands', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }, 'thief'),
      ta('rogue', 5, 'healing_salve', 'thief'),
      tp('rogue', 8, 'thiefs_reflexes', 'Thief’s Reflexes', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'thief'),
      ta('rogue', 3, 'assassinate', 'assassin'),
      tp('rogue', 5, 'infiltration', 'Infiltration Expertise', '+2 movement.', { stats: { mobility: 2 } }, 'assassin'),
      tp('rogue', 8, 'death_strike', 'Death Strike', '+20% crit chance and +1 damage.', { stats: { crit: 20, damage: 1 } }, 'assassin'),
    ],
  },
  {
    id: 'sorcerer', name: 'Sorcerer', glyph: 'S', color: 0xa0384a, hpPerLevel: 2,
    base: { hp: 7, aim: 72, defense: 0, mobility: 6 }, weapon: 'fire_bolt', armor: 'robes',
    blurb: 'Magic runs in their blood, whether dragon or chaos.',
    starters: ['chaos_bolt'],
    subclasses: [sc('draconic', 'Draconic Bloodline', 'Descended from the dragons of Argonnessen.'), sc('wild', 'Wild Magic', 'Power that cannot be fully controlled.')],
    talents: [
      ta('sorcerer', 2, 'quickened_spell'),
      ta('sorcerer', 4, 'scorching_ray'),
      tp('sorcerer', 6, 'sorcerous_restoration', 'Sorcerous Restoration', 'Regenerate 1 HP each turn.', { flag: 'regeneration' }),
      tp('sorcerer', 3, 'draconic_resilience', 'Draconic Resilience', '+3 HP and +10 defense.', { stats: { hp: 3, defense: 10 } }, 'draconic'),
      tp('sorcerer', 5, 'elemental_affinity', 'Elemental Affinity', '+1 damage.', { stats: { damage: 1 } }, 'draconic'),
      tp('sorcerer', 8, 'dragon_wings', 'Dragon Wings', '+2 movement and +2 sight.', { stats: { mobility: 2, sight: 2 } }, 'draconic'),
      ta('sorcerer', 3, 'tides_of_chaos', 'wild'),
      tp('sorcerer', 5, 'bend_luck', 'Bend Luck', '+10% crit and +5 aim.', { stats: { crit: 10, aim: 5 } }, 'wild'),
      ta('sorcerer', 8, 'wild_surge', 'wild'),
    ],
  },
  {
    id: 'warlock', name: 'Warlock', glyph: 'Wl', color: 0x5a3a8a, hpPerLevel: 2,
    base: { hp: 8, aim: 70, defense: 5, mobility: 6 }, weapon: 'eldritch_blast', armor: 'leather',
    blurb: 'Bound to a patron from beyond, perhaps a fiend, perhaps something from Xoriat.',
    starters: ['hex'],
    subclasses: [sc('fiend', 'The Fiend', 'A pact with a rakshasa of Khyber.'), sc('greatoldone', 'The Great Old One', 'A patron from the plane of madness.')],
    talents: [
      tp('warlock', 2, 'agonizing_blast', 'Agonizing Blast', '+1 damage.', { stats: { damage: 1 } }),
      ta('warlock', 4, 'misty_step'),
      ta('warlock', 6, 'repelling_blast'),
      tp('warlock', 3, 'dark_ones_blessing', 'Dark One’s Blessing', 'Heal 1 HP on every hit.', { flag: 'lifesteal' }, 'fiend'),
      tp('warlock', 5, 'fiendish_resilience', 'Fiendish Resilience', '+3 HP and +10 defense.', { stats: { hp: 3, defense: 10 } }, 'fiend'),
      ta('warlock', 8, 'hurl_through_hell', 'fiend'),
      tp('warlock', 3, 'awakened_mind', 'Awakened Mind', '+10 aim.', { stats: { aim: 10 } }, 'greatoldone'),
      tp('warlock', 5, 'entropic_ward', 'Entropic Ward', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }, 'greatoldone'),
      ta('warlock', 8, 'mind_shatter', 'greatoldone'),
    ],
  },
  {
    id: 'wizard', name: 'Wizard', glyph: 'W', color: 0x3b5a9a, hpPerLevel: 2,
    base: { hp: 7, aim: 72, defense: 0, mobility: 6 }, weapon: 'fire_bolt', armor: 'robes',
    blurb: 'A Morgrave University arcanist. Fragile, but able to rewrite the battlefield.',
    starters: ['magic_missile'],
    subclasses: [sc('evocation', 'School of Evocation', 'Fire and lightning on command.'), sc('abjuration', 'School of Abjuration', 'Wards and counterspells.')],
    talents: [
      ta('wizard', 2, 'misty_step'),
      ta('wizard', 4, 'shield_spell'),
      tp('wizard', 6, 'spell_mastery', 'Spell Mastery', '+10 aim and +10% crit.', { stats: { aim: 10, crit: 10 } }),
      ta('wizard', 3, 'fireball', 'evocation'),
      tp('wizard', 5, 'empowered_evocation', 'Empowered Evocation', '+1 damage.', { stats: { damage: 1 } }, 'evocation'),
      ta('wizard', 8, 'lightning_bolt', 'evocation'),
      tp('wizard', 3, 'arcane_ward', 'Arcane Ward', 'Start every battle with a 4-point ward.', { stats: { shieldStart: 4 } }, 'abjuration'),
      ta('wizard', 5, 'counterspell', 'abjuration'),
      tp('wizard', 8, 'spell_resistance', 'Spell Resistance', '+15 defense and immune to Bound and Stunned.', { flag: 'unstoppable', stats: { defense: 15 } }, 'abjuration'),
    ],
  },
  {
    id: 'artificer', name: 'Artificer', glyph: 'A', color: 0x2a8c82, hpPerLevel: 2,
    base: { hp: 9, aim: 68, defense: 5, mobility: 6 }, weapon: 'thunder_cannon', armor: 'chain',
    blurb: 'A House Cannith-trained tinkerer who keeps the squad standing.',
    starters: ['healing_salve'],
    subclasses: [sc('artillerist', 'Artillerist', 'Builds magical cannons.'), sc('battlesmith', 'Battle Smith', 'Fights beside a steel defender.')],
    talents: [
      ta('artificer', 2, 'arcane_infusion'),
      tp('artificer', 4, 'flash_of_genius', 'Flash of Genius', '+10 aim.', { stats: { aim: 10 } }),
      tp('artificer', 6, 'soul_of_artifice', 'Soul of Artifice', 'Regenerate 1 HP each turn.', { flag: 'regeneration' }),
      ta('artificer', 3, 'eldritch_cannon', 'artillerist'),
      ta('artificer', 5, 'explosive_cannon', 'artillerist'),
      tp('artificer', 8, 'fortified_position', 'Fortified Position', '+10 defense next to cover, and +10 defense.', { flag: 'cover_master', stats: { defense: 10 } }, 'artillerist'),
      ta('artificer', 3, 'steel_defender', 'battlesmith'),
      tp('artificer', 5, 'extra_attack', 'Extra Attack', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }, 'battlesmith'),
      ta('artificer', 8, 'arcane_jolt', 'battlesmith'),
    ],
  },
  {
    id: 'bloodhunter', name: 'Blood Hunter', glyph: 'BH', color: 0x9a2b2b, hpPerLevel: 3,
    base: { hp: 10, aim: 72, defense: 10, mobility: 7 }, weapon: 'hunters_blade', armor: 'leather',
    blurb: 'Trades their own blood for power to hunt the monsters others fear.',
    starters: ['crimson_rite'],
    subclasses: [sc('ghostslayer', 'Order of the Ghostslayer', 'Hunters of the undead.'), sc('mutant', 'Order of the Mutant', 'Alchemists of their own flesh.')],
    talents: [
      ta('bloodhunter', 2, 'blood_curse'),
      tp('bloodhunter', 4, 'hunters_bane', 'Hunter’s Bane', '+15 aim against wounded targets.', { flag: 'executioner' }),
      ta('bloodhunter', 6, 'brand_of_castigation'),
      tp('bloodhunter', 3, 'rite_of_the_dawn', 'Rite of the Dawn', '+1 damage.', { stats: { damage: 1 } }, 'ghostslayer'),
      ta('bloodhunter', 5, 'misty_step', 'ghostslayer'),
      tp('bloodhunter', 8, 'vengeful_spirit', 'Vengeful Spirit', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'ghostslayer'),
      tp('bloodhunter', 3, 'potency', 'Mutagen: Potency', '+1 damage and +5 aim.', { stats: { damage: 1, aim: 5 } }, 'mutant'),
      tp('bloodhunter', 5, 'celerity', 'Mutagen: Celerity', '+2 movement.', { stats: { mobility: 2 } }, 'mutant'),
      tp('bloodhunter', 8, 'robust_physiology', 'Robust Physiology', '+3 HP and regenerate 1 HP each turn.', { flag: 'regeneration', stats: { hp: 3 } }, 'mutant'),
    ],
  },
];

export const CLASSES: Record<string, ClassDef> = Object.fromEntries(LIST.map((c) => [c.id, c]));
export const CLASS_LIST = LIST;

/** Always-available picks when a soldier has nothing better to learn. They can be taken more than once. */
export const VETERAN_TALENTS: Talent[] = [
  { id: 'veteran.toughness', name: 'Toughness', description: '+2 HP.', tier: 1, passive: { stats: { hp: 2 } } },
  { id: 'veteran.marksman', name: 'Marksman', description: '+4 aim.', tier: 1, passive: { stats: { aim: 4 } } },
  { id: 'veteran.guarded', name: 'Guarded', description: '+5 defense.', tier: 1, passive: { stats: { defense: 5 } } },
];

export function findTalent(id: string): Talent | undefined {
  const base = id.split('#')[0];
  const v = VETERAN_TALENTS.find((t) => t.id === base);
  if (v) return v;
  const cls = CLASSES[base.split('.')[0]];
  return cls?.talents.find((t) => t.id === base);
}
