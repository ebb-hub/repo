import type { PassiveFlag, Stats } from '../game/types';

/**
 * Playable races, in the spirit of Baldur's Gate 3: ability scores come from the class array
 * (BG3 lets you place +2/+1 freely), so a race is a set of traits. The list mixes the
 * common races of Khorvaire with the four born of Eberron itself.
 */
export interface RaceDef {
  id: string;
  name: string;
  /** Where in Khorvaire they come from, in a line. */
  blurb: string;
  traits: { name: string; text: string }[];
  stats?: Partial<Stats>;
  flag?: PassiveFlag;
  /** How their figure differs: height, skin, hair, and extra pieces. */
  look: {
    scale?: number;
    skins?: number[];
    hair?: number[];
    hairStyle?: string;
    horns?: boolean;
    warforged?: boolean;
    circlet?: number;
  };
}

const LIST: RaceDef[] = [
  {
    id: 'human', name: 'Human', blurb: 'The Five Nations, from Breland’s towers to Karrnath’s barracks.',
    traits: [{ name: 'Versatile', text: '+5 aim and +1 HP.' }], stats: { aim: 5, hp: 1 }, look: {},
  },
  {
    id: 'elf', name: 'Elf', blurb: 'Aerenal’s ancestor-cults or the Valenar warbands of the south.',
    traits: [{ name: 'Keen Senses', text: '+10 ft sight.' }, { name: 'Fleet of Foot', text: '+5 ft movement.' }], stats: { sight: 2, mobility: 1 }, look: { scale: 0.98 },
  },
  {
    id: 'half_elf', name: 'Half-Elf', blurb: 'Khoravar of House Lyrandar and House Medani.',
    traits: [{ name: 'Fey Ancestry', text: '+5 defense.' }, { name: 'Keen Senses', text: '+5 ft sight.' }], stats: { defense: 5, sight: 1 }, look: {},
  },
  {
    id: 'dwarf', name: 'Dwarf', blurb: 'Clans of the Mror Holds, bankers to half of Khorvaire.',
    traits: [{ name: 'Dwarven Resilience', text: '+3 HP.' }, { name: 'Stout', text: 'Immune to Bound and Stunned.' }], stats: { hp: 3, mobility: -1 }, flag: 'unstoppable',
    look: { scale: 0.82, hairStyle: 'Hair_Beard' },
  },
  {
    id: 'halfling', name: 'Halfling', blurb: 'Talenta Plains riders and the healers of House Jorasco.',
    traits: [{ name: 'Lucky', text: '+5% crit.' }, { name: 'Naturally Stealthy', text: '+10 defense.' }], stats: { crit: 5, defense: 10, hp: -1 }, look: { scale: 0.7 },
  },
  {
    id: 'gnome', name: 'Gnome', blurb: 'Zilargo’s scholars, spies, and binders of elementals.',
    traits: [{ name: 'Gnome Cunning', text: 'Reaction shots against you take -20 aim.' }], stats: { hp: -1, aim: 3 }, flag: 'evasive', look: { scale: 0.68 },
  },
  {
    id: 'half_orc', name: 'Half-Orc', blurb: 'The Shadow Marches and the Gatekeeper druids.',
    traits: [{ name: 'Savage Attacks', text: '+1 damage.' }, { name: 'Relentless Endurance', text: '+2 HP.' }], stats: { damage: 1, hp: 2 },
    look: { scale: 1.05, skins: [0x8fa07a, 0x7a8a68, 0x9aa88a] },
  },
  {
    id: 'tiefling', name: 'Tiefling', blurb: 'Fiend-touched families of Sharn and the Demon Wastes.',
    traits: [{ name: 'Hellish Resistance', text: '+2 HP.' }, { name: 'Infernal Legacy', text: '+5% crit and +3 aim.' }], stats: { hp: 2, crit: 5, aim: 3 },
    look: { skins: [0xc07a6a, 0xa86a8a, 0xb88070], horns: true },
  },
  {
    id: 'warforged', name: 'Warforged', blurb: 'Built in House Cannith’s creation forges to fight the Last War.',
    traits: [{ name: 'Integrated Protection', text: '+10 defense and +1 HP.' }, { name: 'Constructed Resilience', text: 'Immune to Bound and Stunned.' }],
    stats: { defense: 10, hp: 1, mobility: -1 }, flag: 'unstoppable', look: { warforged: true },
  },
  {
    id: 'changeling', name: 'Changeling', blurb: 'Shapechangers who wear a face for every street in Sharn.',
    traits: [{ name: 'Shapechanger', text: 'Reaction shots against you take -20 aim.' }, { name: 'Changeling Instincts', text: '+5 defense.' }], stats: { defense: 5 }, flag: 'evasive',
    look: { skins: [0xe8e8f2, 0xdcdce8], hair: [0xf0f0f6, 0xd8dce8] },
  },
  {
    id: 'shifter', name: 'Shifter', blurb: 'Lycanthrope-blooded folk of the Eldeen Reaches.',
    traits: [{ name: 'Shifting', text: '+2 HP and +5 ft movement.' }, { name: 'Darkvision', text: '+5 ft sight.' }], stats: { hp: 2, mobility: 1, sight: 1 },
    look: { hairStyle: 'Hair_Long', hair: [0x5a4a3a, 0x7a6a5a, 0x3a3028, 0x9a8a7a] },
  },
  {
    id: 'kalashtar', name: 'Kalashtar', blurb: 'Bound to exiled spirits of Dal Quor, hunted by the Dreaming Dark.',
    traits: [{ name: 'Mind Link', text: '+5 aim and +10 ft sight.' }, { name: 'Severed from Dreams', text: '+5 defense.' }], stats: { aim: 5, sight: 2, defense: 5 },
    look: { circlet: 0x9ab8ff },
  },
  {
    id: 'bugbear', name: 'Bugbear', blurb: 'Goblinoids of Darguun, heirs to the old Dhakaani Empire.',
    traits: [
      { name: 'Long-Limbed', text: 'Melee attacks reach 10 ft (2 tiles) instead of 5 ft.' },
      { name: 'Powerful Build', text: '+2 HP.' },
      { name: 'Surprise Attack', text: '+5% crit.' },
    ],
    stats: { hp: 2, crit: 5 }, flag: 'long_limbed',
    look: { scale: 1.16, skins: [0xb07a46, 0x9a6a3e, 0xc08a52], hair: [0x5a3a22, 0x3a2416, 0x7a5232], hairStyle: 'Hair_Long' },
  },
];

export const RACES: Record<string, RaceDef> = Object.fromEntries(LIST.map((r) => [r.id, r]));
export const RACE_LIST = LIST;

/** A stable race for a soldier id, weighted toward the common folk of Sharn. */
export function raceForId(id: string): string {
  const pool = ['human', 'human', 'human', 'elf', 'half_elf', 'half_elf', 'dwarf', 'halfling', 'gnome', 'half_orc', 'tiefling', 'warforged', 'warforged', 'changeling', 'shifter', 'kalashtar', 'bugbear'];
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return pool[(h >>> 0) % pool.length];
}
