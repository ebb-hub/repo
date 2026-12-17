import type { PassiveFlag, Stats } from '../game/types';
import { ABILITIES } from './abilities';
import { FEATURE_TIERS, MORE_SUBCLASSES, parseEffect } from './subclasses';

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
  /** For combo titles: what a member is called, what they are 'of', and an adjective. */
  title: string;
  domain: string;
  adj: string;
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
  /** Every path for the class. A soldier is offered three of them at class level 3. */
  subclasses: SubclassDef[];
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

const sc = (id: string, name: string, blurb: string, title: string, domain: string, adj: string): SubclassDef => ({ id, name, blurb, title, domain, adj });

const LIST: ClassDef[] = [
  {
    id: 'barbarian', name: 'Barbarian', glyph: 'Ba', color: 0x9a5b2b, hpPerLevel: 3,
    base: { hp: 12, aim: 64, defense: 5, mobility: 7 }, weapon: 'greataxe', armor: 'hide',
    blurb: 'A Shifter or Talenta warrior whose fury carries them through anything.',
    starters: ['rage'],
    subclasses: [sc('berserker', 'Path of the Berserker', 'Pure, relentless violence.', 'Berserker', 'Fury', 'Raging'), sc('totem', 'Path of the Totem Warrior', 'Draws on the spirits of beasts.', 'Totem Warrior', 'the Wild Spirits', 'Totemic')],
    talents: [
      ta('barbarian', 2, 'reckless_attack'),
      tp('barbarian', 4, 'danger_sense', 'Danger Sense', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }),
      tp('barbarian', 6, 'brutal_critical', 'Brutal Critical', '+15% crit chance.', { stats: { crit: 15 } }),
      tp('barbarian', 3, 'frenzy', 'Frenzy', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'berserker'),
      tp('barbarian', 5, 'mindless_rage', 'Mindless Rage', 'Immune to Bound and Stunned.', { flag: 'unstoppable' }, 'berserker'),
      ta('barbarian', 8, 'intimidating_presence', 'berserker'),
      tp('barbarian', 3, 'bear_spirit', 'Bear Spirit', '+3 HP and +10 defense.', { stats: { hp: 3, defense: 10 } }, 'totem'),
      tp('barbarian', 5, 'eagle_aspect', 'Aspect of the Eagle', '+10 ft movement and +10 ft sight.', { stats: { mobility: 2, sight: 2 } }, 'totem'),
      ta('barbarian', 8, 'wolf_totem', 'totem'),
    ],
  },
  {
    id: 'bard', name: 'Bard', glyph: 'Bd', color: 0x8a3b7a, hpPerLevel: 2,
    base: { hp: 8, aim: 70, defense: 5, mobility: 6 }, weapon: 'hand_crossbow', armor: 'leather',
    blurb: 'A Phiarlan-trained performer whose words cut as deep as blades.',
    starters: ['bardic_inspiration', 'vicious_mockery'],
    subclasses: [sc('lore', 'College of Lore', 'Secrets, wit, and stolen magic.', 'Loremaster', 'Secrets', 'Learned'), sc('valor', 'College of Valor', 'Skalds who sing in the front line.', 'Skald', 'Songs', 'Valiant')],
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
    subclasses: [sc('life', 'Life Domain', 'Keeps everyone standing.', 'Lifebinder', 'Mercy', 'Hallowed'), sc('war', 'War Domain', 'A temple-trained battle priest.', 'Warpriest', 'Battle', 'Warsworn')],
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
    subclasses: [sc('land', 'Circle of the Land', 'Calls on the land’s own power.', 'Landwarden', 'Thorns', 'Rooted'), sc('moon', 'Circle of the Moon', 'Takes the shape of great beasts.', 'Moonshifter', 'the Moon', 'Moonlit')],
    talents: [
      ta('druid', 2, 'healing_word'),
      ta('druid', 4, 'thorn_whip'),
      tp('druid', 6, 'timeless_body', 'Timeless Body', 'Regenerate 1 HP each turn.', { flag: 'regeneration' }),
      ta('druid', 3, 'call_lightning', 'land'),
      tp('druid', 5, 'lands_stride', 'Land’s Stride', '+5 ft movement and immune to Bound and Stunned.', { flag: 'unstoppable', stats: { mobility: 1 } }, 'land'),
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
    subclasses: [sc('champion', 'Champion', 'Raw athletic excellence.', 'Champion', 'Steel', 'Peerless'), sc('battlemaster', 'Battle Master', 'A tactician with a manoeuvre for every situation.', 'Warlord', 'Tactics', 'Tactical')],
    talents: [
      ta('fighter', 2, 'action_surge'),
      tp('fighter', 4, 'fighting_style', 'Fighting Style: Archery', '+10 aim.', { stats: { aim: 10 } }),
      tp('fighter', 6, 'indomitable', 'Indomitable', 'Immune to Bound and Stunned, and +5 defense.', { flag: 'unstoppable', stats: { defense: 5 } }),
      tp('fighter', 3, 'improved_critical', 'Improved Critical', '+15% crit chance.', { stats: { crit: 15 } }, 'champion'),
      tp('fighter', 5, 'remarkable_athlete', 'Remarkable Athlete', '+5 ft movement and +5 aim.', { stats: { mobility: 1, aim: 5 } }, 'champion'),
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
    subclasses: [sc('openhand', 'Way of the Open Hand', 'Masters of the killing blow.', 'Open Hand', 'Stillness', 'Serene'), sc('shadow', 'Way of Shadow', 'Ninja who move between shadows.', 'Shadowdancer', 'Shadows', 'Shadowed')],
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
    subclasses: [sc('devotion', 'Oath of Devotion', 'Honesty, courage, and holy light.', 'Templar', 'the Light', 'Devout'), sc('vengeance', 'Oath of Vengeance', 'Punish the wicked at any cost.', 'Avenger', 'Reckoning', 'Vengeful')],
    talents: [
      ta('paladin', 2, 'divine_smite'),
      tp('paladin', 4, 'aura_of_protection', 'Aura of Protection', '+10 defense.', { stats: { defense: 10 } }),
      tp('paladin', 6, 'aura_of_courage', 'Aura of Courage', '+5 defense and +3 HP.', { stats: { defense: 5, hp: 3 } }),
      ta('paladin', 3, 'sacred_weapon', 'devotion'),
      tp('paladin', 5, 'aura_of_devotion', 'Aura of Devotion', 'Immune to Bound and Stunned.', { flag: 'unstoppable' }, 'devotion'),
      ta('paladin', 8, 'holy_nimbus', 'devotion'),
      ta('paladin', 3, 'vow_of_enmity', 'vengeance'),
      tp('paladin', 5, 'relentless_avenger', 'Relentless Avenger', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'vengeance'),
      tp('paladin', 8, 'avenging_angel', 'Avenging Angel', '+10 ft movement and +10 aim.', { stats: { mobility: 2, aim: 10 } }, 'vengeance'),
    ],
  },
  {
    id: 'ranger', name: 'Ranger', glyph: 'R', color: 0x3f6b4a, hpPerLevel: 2,
    base: { hp: 10, aim: 74, defense: 10, mobility: 7 }, weapon: 'longbow', armor: 'leather',
    blurb: 'A House Tharashk tracker who never loses a quarry.',
    starters: ['hunters_mark'],
    subclasses: [sc('hunter', 'Hunter', 'Specialist in bringing down big prey.', 'Hunter', 'the Hunt', 'Relentless'), sc('gloomstalker', 'Gloom Stalker', 'At home in the dark under Sharn.', 'Gloomstalker', 'the Dark', 'Gloomborn')],
    talents: [
      tp('ranger', 2, 'steady_aim', 'Steady Aim', '+10 aim when attacking before using any action.', { flag: 'steady_aim' }),
      ta('ranger', 4, 'volley'),
      tp('ranger', 6, 'vanish', 'Vanish', '+10 defense next to cover, and +5 defense.', { flag: 'cover_master', stats: { defense: 5 } }),
      tp('ranger', 3, 'colossus_slayer', 'Colossus Slayer', '+15 aim against wounded targets.', { flag: 'executioner' }, 'hunter'),
      tp('ranger', 5, 'escape_the_horde', 'Escape the Horde', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }, 'hunter'),
      tp('ranger', 8, 'defensive_tactics', 'Defensive Tactics', '+10 defense and +2 HP.', { stats: { defense: 10, hp: 2 } }, 'hunter'),
      tp('ranger', 3, 'dread_ambusher', 'Dread Ambusher', '+10 ft movement and +5 aim.', { stats: { mobility: 2, aim: 5 } }, 'gloomstalker'),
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
    subclasses: [sc('thief', 'Thief', 'Fast hands and faster feet.', 'Thief', 'Keys', 'Lightfingered'), sc('assassin', 'Assassin', 'One shot, one kill.', 'Assassin', 'Knives', 'Deadly')],
    talents: [
      tp('rogue', 2, 'uncanny_dodge', 'Uncanny Dodge', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }),
      tp('rogue', 4, 'evasion', 'Evasion', '+10 defense.', { stats: { defense: 10 } }),
      tp('rogue', 6, 'reliable_talent', 'Reliable Talent', '+10 aim.', { stats: { aim: 10 } }),
      tp('rogue', 3, 'fast_hands', 'Fast Hands', 'Your first attack each turn does not end your turn.', { flag: 'quick_draw' }, 'thief'),
      ta('rogue', 5, 'healing_salve', 'thief'),
      tp('rogue', 8, 'thiefs_reflexes', 'Thief’s Reflexes', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'thief'),
      ta('rogue', 3, 'assassinate', 'assassin'),
      tp('rogue', 5, 'infiltration', 'Infiltration Expertise', '+10 ft movement.', { stats: { mobility: 2 } }, 'assassin'),
      tp('rogue', 8, 'death_strike', 'Death Strike', '+20% crit chance and +1 damage.', { stats: { crit: 20, damage: 1 } }, 'assassin'),
    ],
  },
  {
    id: 'sorcerer', name: 'Sorcerer', glyph: 'S', color: 0xa0384a, hpPerLevel: 2,
    base: { hp: 7, aim: 72, defense: 0, mobility: 6 }, weapon: 'fire_bolt', armor: 'robes',
    blurb: 'Magic runs in their blood, whether dragon or chaos.',
    starters: ['chaos_bolt'],
    subclasses: [sc('draconic', 'Draconic Bloodline', 'Descended from the dragons of Argonnessen.', 'Dragonblood', 'Dragonfire', 'Draconic'), sc('wild', 'Wild Magic', 'Power that cannot be fully controlled.', 'Chaos Mage', 'Chaos', 'Wild')],
    talents: [
      ta('sorcerer', 2, 'quickened_spell'),
      ta('sorcerer', 4, 'scorching_ray'),
      tp('sorcerer', 6, 'sorcerous_restoration', 'Sorcerous Restoration', 'Regenerate 1 HP each turn.', { flag: 'regeneration' }),
      tp('sorcerer', 3, 'draconic_resilience', 'Draconic Resilience', '+3 HP and +10 defense.', { stats: { hp: 3, defense: 10 } }, 'draconic'),
      tp('sorcerer', 5, 'elemental_affinity', 'Elemental Affinity', '+1 damage.', { stats: { damage: 1 } }, 'draconic'),
      tp('sorcerer', 8, 'dragon_wings', 'Dragon Wings', '+10 ft movement and +10 ft sight.', { stats: { mobility: 2, sight: 2 } }, 'draconic'),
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
    subclasses: [sc('fiend', 'The Fiend', 'A pact with a rakshasa of Khyber.', 'Hellbound', 'Brimstone', 'Infernal'), sc('greatoldone', 'The Great Old One', 'A patron from the plane of madness.', 'Dreamer', 'the Far Realm', 'Eldritch')],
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
    subclasses: [sc('abjuration', 'School of Abjuration', 'Wards and counterspells.', 'Warden', 'Wards', 'Warded'), sc('divination', 'School of Divination', 'Reads the omens and bends fate.', 'Oracle', 'Omens', 'Prophetic')],
    talents: [
      ta('wizard', 2, 'misty_step'),
      ta('wizard', 4, 'shield_spell'),
      ta('wizard', 6, 'fireball'),
      tp('wizard', 3, 'portent', 'Portent', '+10 aim and +5% crit: you saw this shot coming.', { stats: { aim: 10, crit: 5 } }, 'divination'),
      tp('wizard', 5, 'expert_divination', 'Expert Divination', '+1 damage and +10 ft sight.', { stats: { damage: 1, sight: 2 } }, 'divination'),
      ta('wizard', 8, 'lightning_bolt', 'divination'),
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
    subclasses: [sc('artillerist', 'Artillerist', 'Builds magical cannons.', 'Artillerist', 'Ordnance', 'Explosive'), sc('battlesmith', 'Battle Smith', 'Fights beside a steel defender.', 'Battlesmith', 'the Forge', 'Forged')],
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
    subclasses: [sc('ghostslayer', 'Order of the Ghostslayer', 'Hunters of the undead.', 'Ghostslayer', 'the Dawn', 'Dawnsworn'), sc('mutant', 'Order of the Mutant', 'Alchemists of their own flesh.', 'Mutant', 'Mutagens', 'Mutated')],
    talents: [
      ta('bloodhunter', 2, 'blood_curse'),
      tp('bloodhunter', 4, 'hunters_bane', 'Hunter’s Bane', '+15 aim against wounded targets.', { flag: 'executioner' }),
      ta('bloodhunter', 6, 'brand_of_castigation'),
      tp('bloodhunter', 3, 'rite_of_the_dawn', 'Rite of the Dawn', '+1 damage.', { stats: { damage: 1 } }, 'ghostslayer'),
      ta('bloodhunter', 5, 'misty_step', 'ghostslayer'),
      tp('bloodhunter', 8, 'vengeful_spirit', 'Vengeful Spirit', 'Once per turn, a kill refunds one action.', { flag: 'relentless' }, 'ghostslayer'),
      tp('bloodhunter', 3, 'potency', 'Mutagen: Potency', '+1 damage and +5 aim.', { stats: { damage: 1, aim: 5 } }, 'mutant'),
      tp('bloodhunter', 5, 'celerity', 'Mutagen: Celerity', '+10 ft movement.', { stats: { mobility: 2 } }, 'mutant'),
      tp('bloodhunter', 8, 'robust_physiology', 'Robust Physiology', '+3 HP and regenerate 1 HP each turn.', { flag: 'regeneration', stats: { hp: 3 } }, 'mutant'),
    ],
  },
];

/**
 * Levels 7 to 11, after Baldur's Gate 3's run to level 12: a class feature at 10, and a
 * subclass feature at 7 and 11 for each path. Level 12 is a feat level.
 */
const HIGH_LEVEL: Talent[] = [
  tp('barbarian', 10, 'relentless_rage', 'Relentless Rage', '+4 HP and regenerate 1 HP each turn.', { flag: 'regeneration', stats: { hp: 4 } }),
  tp('barbarian', 7, 'feral_instinct', 'Feral Instinct', '+10 ft movement and +5 aim.', { stats: { mobility: 2, aim: 5 } }, 'berserker'),
  tp('barbarian', 11, 'retaliation', 'Retaliation', '+1 damage and +10% crit.', { stats: { damage: 1, crit: 10 } }, 'berserker'),
  tp('barbarian', 7, 'elk_aspect', 'Aspect of the Elk', '+10 ft movement and +5 defense.', { stats: { mobility: 2, defense: 5 } }, 'totem'),
  tp('barbarian', 11, 'tiger_attunement', 'Tiger Attunement', '+1 damage and +10 aim.', { stats: { damage: 1, aim: 10 } }, 'totem'),
  ta('bard', 10, 'mass_healing'),
  ta('bard', 7, 'counterspell', 'lore'),
  tp('bard', 11, 'superior_inspiration', 'Superior Inspiration', '+10 aim and +10 defense.', { stats: { aim: 10, defense: 10 } }, 'lore'),
  tp('bard', 7, 'valiant_defence', 'Valiant Defence', '+10 defense.', { stats: { defense: 10 } }, 'valor'),
  tp('bard', 11, 'battle_hymn', 'Battle Hymn', '+1 damage and +10% crit.', { stats: { damage: 1, crit: 10 } }, 'valor'),
  tp('cleric', 10, 'divine_intervention', 'Divine Intervention', '+5 aim, +5 defense, and heals and wards are 2 points stronger.', { flag: 'healer', stats: { aim: 5, defense: 5 } }),
  tp('cleric', 7, 'radiant_strike', 'Divine Strike: Radiant', '+1 damage.', { stats: { damage: 1 } }, 'life'),
  tp('cleric', 11, 'supreme_healing_ii', 'Supreme Healing', '+4 HP and +10 defense.', { stats: { hp: 4, defense: 10 } }, 'life'),
  tp('cleric', 7, 'divine_strike', 'Divine Strike', '+1 damage.', { stats: { damage: 1 } }, 'war'),
  tp('cleric', 11, 'war_gods_blessing', 'War God’s Blessing', '+10 aim and +10% crit.', { stats: { aim: 10, crit: 10 } }, 'war'),
  tp('druid', 10, 'primal_savagery', 'Primal Savagery', '+1 damage and +5 aim.', { stats: { damage: 1, aim: 5 } }),
  ta('druid', 7, 'lightning_bolt', 'land'),
  tp('druid', 11, 'natures_sanctuary', 'Nature’s Sanctuary', '+10 defense, and +10 more next to cover.', { flag: 'cover_master', stats: { defense: 10 } }, 'land'),
  tp('druid', 7, 'lunar_form', 'Lunar Form', '+3 HP and +5 defense.', { stats: { hp: 3, defense: 5 } }, 'moon'),
  tp('druid', 11, 'myriad_forms', 'Myriad Forms', '+10 ft movement and +1 damage.', { stats: { mobility: 2, damage: 1 } }, 'moon'),
  tp('fighter', 10, 'extra_attack_2', 'Improved Extra Attack', '+1 damage and +10% crit.', { stats: { damage: 1, crit: 10 } }),
  tp('fighter', 7, 'second_style', 'Additional Fighting Style', '+10 defense.', { stats: { defense: 10 } }, 'champion'),
  tp('fighter', 11, 'superior_critical', 'Superior Critical', '+15% crit chance.', { stats: { crit: 15 } }, 'champion'),
  tp('fighter', 7, 'know_your_enemy', 'Know Your Enemy', '+15 aim against wounded targets.', { flag: 'executioner' }, 'battlemaster'),
  tp('fighter', 11, 'improved_superiority', 'Improved Combat Superiority', '+1 damage and +5 aim.', { stats: { damage: 1, aim: 5 } }, 'battlemaster'),
  tp('monk', 10, 'purity_of_body', 'Purity of Body', 'Immune to Bound and Stunned, and +3 HP.', { flag: 'unstoppable', stats: { hp: 3 } }),
  tp('monk', 7, 'manifestation', 'Manifestation of Body', '+1 damage.', { stats: { damage: 1 } }, 'openhand'),
  tp('monk', 11, 'tranquil_strikes', 'Tranquil Strikes', '+10% crit and +5 aim.', { stats: { crit: 10, aim: 5 } }, 'openhand'),
  tp('monk', 7, 'shadow_arts', 'Shadow Arts', '+10 defense next to cover.', { flag: 'cover_master' }, 'shadow'),
  tp('monk', 11, 'shadow_master', 'Shadow Master', '+15 defense and +5 ft movement.', { stats: { defense: 15, mobility: 1 } }, 'shadow'),
  tp('paladin', 10, 'improved_smite', 'Improved Divine Smite', '+1 damage and +5 aim.', { stats: { damage: 1, aim: 5 } }),
  tp('paladin', 7, 'purity_of_spirit', 'Purity of Spirit', 'Reaction shots against you take -20 aim.', { flag: 'evasive' }, 'devotion'),
  tp('paladin', 11, 'radiant_champion', 'Radiant Champion', '+2 HP and regenerate 1 HP each turn.', { flag: 'regeneration', stats: { hp: 2 } }, 'devotion'),
  tp('paladin', 7, 'soul_of_vengeance', 'Soul of Vengeance', '+15 aim against wounded targets.', { flag: 'executioner' }, 'vengeance'),
  tp('paladin', 11, 'avenging_fury', 'Avenging Fury', '+1 damage and +10% crit.', { stats: { damage: 1, crit: 10 } }, 'vengeance'),
  tp('ranger', 10, 'feral_senses', 'Feral Senses', '+15 ft sight and +10 aim.', { stats: { sight: 3, aim: 10 } }),
  tp('ranger', 7, 'giant_killer', 'Giant Killer', '+1 damage.', { stats: { damage: 1 } }, 'hunter'),
  tp('ranger', 11, 'stand_against_the_tide', 'Stand Against the Tide', '+10% crit and +5 aim.', { stats: { crit: 10, aim: 5 } }, 'hunter'),
  tp('ranger', 7, 'umbral_sight', 'Umbral Sight', '+10 ft sight and +10 defense.', { stats: { sight: 2, defense: 10 } }, 'gloomstalker'),
  tp('ranger', 11, 'shadowy_dodge', 'Shadowy Dodge', 'Reaction shots against you take -20 aim, and +5 defense.', { flag: 'evasive', stats: { defense: 5 } }, 'gloomstalker'),
  tp('rogue', 10, 'slippery_mind', 'Slippery Mind', 'Immune to Bound and Stunned, and +5 defense.', { flag: 'unstoppable', stats: { defense: 5 } }),
  tp('rogue', 7, 'second_story_work', 'Second-Story Work', '+5 ft movement and +10 ft sight.', { stats: { mobility: 1, sight: 2 } }, 'thief'),
  tp('rogue', 11, 'thiefs_edge', 'Thief’s Edge', '+10 aim and +1 damage.', { stats: { aim: 10, damage: 1 } }, 'thief'),
  tp('rogue', 7, 'impostor', 'Impostor', '+10 defense.', { stats: { defense: 10 } }, 'assassin'),
  tp('rogue', 11, 'killer_instinct', 'Killer Instinct', '+15 aim against wounded targets, and +10% crit.', { flag: 'executioner', stats: { crit: 10 } }, 'assassin'),
  ta('sorcerer', 10, 'fireball'),
  tp('sorcerer', 7, 'draconic_presence', 'Draconic Presence', '+10 defense.', { stats: { defense: 10 } }, 'draconic'),
  tp('sorcerer', 11, 'dragon_breath', 'Dragon Breath', '+1 damage and +10% crit.', { stats: { damage: 1, crit: 10 } }, 'draconic'),
  tp('sorcerer', 7, 'controlled_chaos', 'Controlled Chaos', '+5 aim and +5 defense.', { stats: { aim: 5, defense: 5 } }, 'wild'),
  tp('sorcerer', 11, 'spell_bombardment', 'Spell Bombardment', '+1 damage and +10% crit.', { stats: { damage: 1, crit: 10 } }, 'wild'),
  tp('warlock', 10, 'eldritch_master', 'Eldritch Master', '+10 aim and +1 damage.', { stats: { aim: 10, damage: 1 } }),
  tp('warlock', 7, 'dark_bargain', 'Dark Bargain', '+10% crit.', { stats: { crit: 10 } }, 'fiend'),
  tp('warlock', 11, 'fiendish_vigour', 'Fiendish Vigour', '+3 HP and regenerate 1 HP each turn.', { flag: 'regeneration', stats: { hp: 3 } }, 'fiend'),
  tp('warlock', 7, 'thought_shield', 'Thought Shield', 'Immune to Bound and Stunned, and +5 defense.', { flag: 'unstoppable', stats: { defense: 5 } }, 'greatoldone'),
  tp('warlock', 11, 'psychic_lash', 'Psychic Lash', '+1 damage and +10 aim.', { stats: { damage: 1, aim: 10 } }, 'greatoldone'),
  tp('wizard', 10, 'signature_spells', 'Signature Spells', 'Start every battle with a 3-point ward, and +5 aim.', { stats: { shieldStart: 3, aim: 5 } }),
  tp('wizard', 7, 'third_eye', 'The Third Eye', '+15 ft sight and reaction shots against you take -20 aim.', { flag: 'evasive', stats: { sight: 3 } }, 'divination'),
  tp('wizard', 11, 'greater_portent', 'Greater Portent', '+15% crit and +1 damage.', { stats: { crit: 15, damage: 1 } }, 'divination'),
  tp('wizard', 7, 'projected_ward', 'Projected Ward', '+10 defense.', { stats: { defense: 10 } }, 'abjuration'),
  tp('wizard', 11, 'improved_abjuration', 'Improved Abjuration', 'A 3-point stronger opening ward, and regenerate 1 HP each turn.', { flag: 'regeneration', stats: { shieldStart: 3 } }, 'abjuration'),
  tp('artificer', 10, 'magic_item_adept', 'Magic Item Adept', '+5 aim, +5 defense, and +5 ft movement.', { stats: { aim: 5, defense: 5, mobility: 1 } }),
  tp('artificer', 7, 'arcane_firearm', 'Arcane Firearm', '+1 damage.', { stats: { damage: 1 } }, 'artillerist'),
  tp('artificer', 11, 'fortified_battery', 'Fortified Battery', '+10% crit and +5 aim.', { stats: { crit: 10, aim: 5 } }, 'artillerist'),
  tp('artificer', 7, 'battle_ready', 'Battle Ready', '+10 aim.', { stats: { aim: 10 } }, 'battlesmith'),
  tp('artificer', 11, 'improved_defender', 'Improved Defender', '+10 defense and +3 HP.', { stats: { defense: 10, hp: 3 } }, 'battlesmith'),
  tp('bloodhunter', 10, 'hardened_soul', 'Hardened Soul', 'Immune to Bound and Stunned, and +3 HP.', { flag: 'unstoppable', stats: { hp: 3 } }),
  tp('bloodhunter', 7, 'ether_step', 'Ether Step', '+10 ft movement.', { stats: { mobility: 2 } }, 'ghostslayer'),
  tp('bloodhunter', 11, 'sanctified_steel', 'Sanctified Steel', '+1 damage and +10% crit.', { stats: { damage: 1, crit: 10 } }, 'ghostslayer'),
  tp('bloodhunter', 7, 'reconstruction', 'Mutagen: Reconstruction', 'Regenerate 1 HP each turn.', { flag: 'regeneration' }, 'mutant'),
  tp('bloodhunter', 11, 'exalted_mutation', 'Exalted Mutation', '+10 aim and +10 defense.', { stats: { aim: 10, defense: 10 } }, 'mutant'),
];
for (const t of HIGH_LEVEL) {
  const cls = LIST.find((c) => t.id.startsWith(`${c.id}.`));
  if (!cls) throw new Error(`No class for talent ${t.id}`);
  cls.talents.push(t);
}

// Every other published path, each with features at 3, 5, 7, 8, and 11.
for (const spec of MORE_SUBCLASSES) {
  const cls = LIST.find((c) => c.id === spec.cls);
  if (!cls) throw new Error(`No class ${spec.cls}`);
  cls.subclasses.push({ id: spec.id, name: spec.name, blurb: spec.blurb, title: spec.title, domain: spec.domain, adj: spec.adj });
  spec.features.forEach(([name, effect], i) => {
    const slug = name.toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
    const e = parseEffect(effect);
    cls.talents.push({
      id: `${cls.id}.${spec.id}.${slug}`,
      name,
      description: e.ability ? (ABILITIES[e.ability]?.description ?? '') : e.text,
      tier: FEATURE_TIERS[i],
      subclass: spec.id,
      ability: e.ability,
      passive: e.ability ? undefined : { stats: e.stats, flag: e.flag },
    });
  });
}

/** Classes that gain Extra Attack at class level 5, as in Baldur's Gate 3. */
export const EXTRA_ATTACK_CLASSES = new Set(['barbarian', 'fighter', 'monk', 'paladin', 'ranger', 'bloodhunter']);
export const EXTRA_ATTACK_LEVEL = 5;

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
