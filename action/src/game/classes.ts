import type { Look } from '../../../src/three/assets';

/**
 * Classes: the twelve from the Player's Handbook plus Eberron's artificer.
 *
 * The Ronin always fights with his katana and revolver. His **main class** adds a class power
 * (d-pad up) and a trait; a **multiclass dip** adds a second class's trait on top, so builds mix.
 * Each squad mate is also given a class when a new game starts, which sets who they are, what they
 * carry, how they fight, and the ability the player calls on with the d-pad.
 */
export type ClassId =
  | 'artificer' | 'barbarian' | 'bard' | 'cleric' | 'druid' | 'fighter' | 'monk'
  | 'paladin' | 'ranger' | 'rogue' | 'sorcerer' | 'warlock' | 'wizard';

/** What a hero's class power does when used. */
export type HeroPower =
  | 'infuse' // reload every chamber; the next shots make foes Brittle
  | 'rage' // hit harder, take less, for a while
  | 'words' // stagger and shake every foe nearby
  | 'heal' // heal and win back rally
  | 'snare' // root and stagger foes round the hero
  | 'surge' // move and strike faster for a while
  | 'patience' // every parry is perfect for a while
  | 'smite' // the next heavy hit burns for triple and heals
  | 'mark' // the target takes more from everything
  | 'sneak' // the next hits are critical
  | 'chaos' // two frost bolts that turn foes Brittle
  | 'blast' // three force bolts that hammer posture
  | 'slow'; // time slows for everyone but the squad

/** What a squad mate's ability does. */
export type AllyPower = 'frost' | 'quake' | 'snare' | 'heal' | 'mark' | 'blast' | 'ward';

/** Numbers a class trait changes. Missing means unchanged (1 for multipliers, 0 for additions). */
export interface Mods {
  /** Extra maximum health. */
  hp?: number;
  /** Multipliers. */
  damage?: number;
  shotDamage?: number;
  recharge?: number;
  rally?: number;
  dodge?: number;
  blockCost?: number;
  focusGain?: number;
  focusCost?: number;
  /** Additions. */
  comboTime?: number;
  regen?: number;
  killHeal?: number;
  perfectDodge?: number;
  riposte?: number;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  /** One line on how the class plays, for the picker. */
  blurb: string;
  color: number;
  power: { id: HeroPower; name: string; text: string; cost: number };
  trait: { name: string; text: string; mods: Mods };
  ally: {
    name: string;
    title: string;
    look: Look;
    ranged: boolean;
    hp: number;
    ability: { id: AllyPower; name: string; text: string; cooldown: number };
  };
}

const C = (d: ClassDef) => d;

export const CLASSES: Record<ClassId, ClassDef> = {
  artificer: C({
    id: 'artificer',
    name: 'Artificer',
    blurb: 'Dragonshard tinkerer. Keeps the revolver loaded and the foe frozen.',
    color: 0xffa040,
    power: { id: 'infuse', name: 'Infuse Rounds', text: 'Reloads every chamber. The next six shots turn foes Brittle.', cost: 30 },
    trait: { name: 'Tinkered Cylinder', text: 'Chambers recharge 40% faster.', mods: { recharge: 1.4 } },
    ally: {
      name: "Ves d'Cannith",
      title: 'Artificer',
      ranged: true,
      hp: 110,
      look: { outfit: 'ranger', pieces: ['bracers', 'belts'], gear: ['goggles'], props: ['2H_Crossbow'], cape: 0x8a4a1a, leather: 0x5a3a1e, sex: 'f', hair: 'Hair_Buns', hairColor: 0xa8743c, skin: 0xf2d8c4, seed: 'ves', idle: 'Idle_Pistol' },
      ability: { id: 'frost', name: 'Frost Lattice', text: 'Freezes the target: your next strike SHATTERS for triple damage.', cooldown: 9 },
    },
  }),
  barbarian: C({
    id: 'barbarian',
    name: 'Barbarian',
    blurb: 'Fury and thick skin. Wades in and shrugs off blows.',
    color: 0xd0463b,
    power: { id: 'rage', name: 'Rage', text: 'For 8 seconds: hit 40% harder and take half damage.', cost: 30 },
    trait: { name: 'Thick Hide', text: '+25 maximum health.', mods: { hp: 25 } },
    ally: {
      name: 'Grukk Ironjaw',
      title: 'Barbarian',
      ranged: false,
      hp: 200,
      look: { outfit: 'ranger', pieces: ['bracers', 'belts'], gear: ['fur'], props: ['2H_Axe'], cape: 0x6a2a1a, leather: 0x3a2214, sex: 'm', skin: 0x8a9a6a, seed: 'grukk', scale: 1.12, idle: 'Idle_Combat' },
      ability: { id: 'quake', name: 'Earthsplitter', text: 'Leaps in and splits the ground: foes STAGGER, and heavy strikes CRUSH them.', cooldown: 11 },
    },
  }),
  bard: C({
    id: 'bard',
    name: 'Bard',
    blurb: 'A jazz-club duellist. Keeps the combo alive and the foe off balance.',
    color: 0xc56bff,
    power: { id: 'words', name: 'Cutting Words', text: 'Every foe within 8 m staggers and loses posture.', cost: 30 },
    trait: { name: 'Song of the Club', text: 'The combo meter lasts 3 seconds longer.', mods: { comboTime: 3 } },
    ally: {
      name: 'Lirien Vadalis',
      title: 'Bard',
      ranged: true,
      hp: 110,
      look: { outfit: 'peasant', gear: ['wide_hat'], props: ['1H_Crossbow', 'Knife_Offhand'], cape: 0x6a2a7a, leather: 0x4a2a1a, sex: 'f', seed: 'lirien', idle: 'Idle_Pistol' },
      ability: { id: 'mark', name: 'Mocking Verse', text: 'Marks the target: it takes 50% more from everything for 10 seconds.', cooldown: 10 },
    },
  }),
  cleric: C({
    id: 'cleric',
    name: 'Cleric',
    blurb: 'Faith of the Silver Flame. Heals through the fight.',
    color: 0xffe0a0,
    power: { id: 'heal', name: 'Healing Word', text: 'Heals you 35 and the squad 40%, and wins back your rally.', cost: 30 },
    trait: { name: 'Blessed Recovery', text: 'Rally wins back 50% more health.', mods: { rally: 1.5 } },
    ally: {
      name: 'Mother Ilsa',
      title: 'Cleric of the Silver Flame',
      ranged: true,
      hp: 130,
      look: { outfit: 'ranger', pieces: ['pauldron', 'belts'], gear: ['halo'], props: ['Mace', 'Badge_Shield'], cape: 0xf2ede0, leather: 0x8a5a2a, sex: 'f', seed: 'ilsa', idle: 'Idle_Combat' },
      ability: { id: 'heal', name: 'Flame of Mercy', text: 'Heals you 30 and wins back your rally.', cooldown: 14 },
    },
  }),
  druid: C({
    id: 'druid',
    name: 'Druid',
    blurb: 'Warden of the Eldeen. Roots the field and mends.',
    color: 0x6ad07a,
    power: { id: 'snare', name: 'Thorn Snare', text: 'Roots and staggers every foe within 6 m.', cost: 30 },
    trait: { name: 'Wild Vigour', text: 'Heal 1 health a second.', mods: { regen: 1 } },
    ally: {
      name: 'Thessa Greenhollow',
      title: 'Druid of the Eldeen',
      ranged: true,
      hp: 120,
      look: { outfit: 'ranger', pieces: ['bracers'], gear: ['antlers'], props: ['2H_Staff'], cape: 0x2a5a2a, leather: 0x4a3a22, sex: 'f', seed: 'thessa', idle: 'Idle_Combat' },
      ability: { id: 'snare', name: 'Grasping Vines', text: 'Vines burst under the target: foes nearby STAGGER.', cooldown: 10 },
    },
  }),
  fighter: C({
    id: 'fighter',
    name: 'Fighter',
    blurb: 'A veteran of the Last War. Raw, reliable damage.',
    color: 0xc9a227,
    power: { id: 'surge', name: 'Action Surge', text: 'For 5 seconds you move, strike and shoot 30% faster.', cost: 30 },
    trait: { name: 'Weapon Master', text: '+15% damage with every attack.', mods: { damage: 1.15 } },
    ally: {
      name: 'Bulwark',
      title: 'Warforged Juggernaut',
      ranged: false,
      hp: 220,
      look: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['warforged', 'cuirass', 'mantle'], noHead: true, metal: true, plate: 0x8a6a3a, leather: 0x6a4a2a, glow: 0x5ff0dc, props: ['Warhammer'], cape: 0x2a3a3a, scale: 1.22, sex: 'm', seed: 'bulwark', idle: 'Idle_Combat' },
      ability: { id: 'quake', name: 'Seismic Hammer', text: 'Leaps in and quakes the ground: foes STAGGER, and heavy strikes CRUSH them.', cooldown: 11 },
    },
  }),
  monk: C({
    id: 'monk',
    name: 'Monk',
    blurb: 'Discipline and footwork. Lives on perfect parries and dodges.',
    color: 0x5ff0dc,
    power: { id: 'patience', name: 'Patient Defence', text: 'For 6 seconds every parry is a perfect parry.', cost: 30 },
    trait: { name: 'Unarmoured Movement', text: 'Dodges go 30% further and the perfect dodge window is wider.', mods: { dodge: 1.3, perfectDodge: 0.06 } },
    ally: {
      name: 'Kaito Shan',
      title: 'Monk',
      ranged: false,
      hp: 150,
      look: { outfit: 'peasant', gear: ['kasa'], props: [], cape: 0xc8a050, leather: 0x3a2a1a, sex: 'm', seed: 'kaito', idle: 'Idle_Combat' },
      ability: { id: 'quake', name: 'Stunning Strike', text: 'Dashes in with a palm strike: foes nearby STAGGER.', cooldown: 9 },
    },
  }),
  paladin: C({
    id: 'paladin',
    name: 'Paladin',
    blurb: 'An oath sworn in steel. Holds the line and smites.',
    color: 0xfff0c0,
    power: { id: 'smite', name: 'Divine Smite', text: 'Your next heavy hit burns for triple damage and heals you 15.', cost: 25 },
    trait: { name: 'Shield of Faith', text: 'Blocking costs 40% less posture.', mods: { blockCost: 0.6 } },
    ally: {
      name: 'Sir Aldren',
      title: 'Paladin of Thrane',
      ranged: false,
      hp: 190,
      look: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'plume', 'cuirass'], props: ['1H_Sword', 'Round_Shield'], plate: 0xd8d2c0, cape: 0x2a3a7a, leather: 0x6a4a2a, sex: 'm', seed: 'aldren', idle: 'Idle_Shield' },
      ability: { id: 'ward', name: 'Aura of Warding', text: 'Wards you: the next two blows that land do no damage.', cooldown: 14 },
    },
  }),
  ranger: C({
    id: 'ranger',
    name: 'Ranger',
    blurb: 'A Tharashk tracker. Marks prey and shoots true.',
    color: 0x9ad06a,
    power: { id: 'mark', name: "Hunter's Mark", text: 'Marks your target: it takes 50% more from everything for 10 seconds.', cost: 25 },
    trait: { name: 'Deadeye', text: 'Revolver shots do 40% more damage.', mods: { shotDamage: 1.4 } },
    ally: {
      name: 'Wren Tharashk',
      title: 'Ranger',
      ranged: true,
      hp: 120,
      look: { outfit: 'ranger', pieces: ['hood', 'pauldron', 'bracers', 'belts'], gear: ['quiver'], props: ['Longbow'], cape: 0x3a5a2a, leather: 0x4a3a22, sex: 'm', seed: 'wren', idle: 'Idle_Combat' },
      ability: { id: 'mark', name: "Hunter's Mark", text: 'Marks the target: it takes 50% more from everything for 10 seconds.', cooldown: 10 },
    },
  }),
  rogue: C({
    id: 'rogue',
    name: 'Rogue',
    blurb: 'A Phiarlan shadow. Strikes first and makes it count.',
    color: 0x8a8aa8,
    power: { id: 'sneak', name: 'Sneak Attack', text: 'Your next 3 hits are critical: double damage.', cost: 25 },
    trait: { name: 'Opportunist', text: 'Ripostes and counter-cuts do 50% more damage.', mods: { riposte: 0.5 } },
    ally: {
      name: 'Vex Phiarlan',
      title: 'Rogue',
      ranged: false,
      hp: 120,
      look: { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], gear: ['bandana'], props: ['Knife', 'Knife_Offhand'], cape: 0x1e1a2a, leather: 0x1e1a1a, sex: 'f', seed: 'vex', idle: 'Idle_Combat' },
      ability: { id: 'snare', name: 'Smoke Bomb', text: 'Blinds the foes round the target: they STAGGER.', cooldown: 10 },
    },
  }),
  sorcerer: C({
    id: 'sorcerer',
    name: 'Sorcerer',
    blurb: 'Dragonmarked blood. Raw magic that feeds Focus.',
    color: 0xff8a3a,
    power: { id: 'chaos', name: 'Chaos Bolt', text: 'Two frost bolts leap from your hand: their targets turn Brittle.', cost: 30 },
    trait: { name: 'Font of Magic', text: 'Focus fills 40% faster.', mods: { focusGain: 1.4 } },
    ally: {
      name: "Kael ir'Kesslan",
      title: 'Sorcerer',
      ranged: true,
      hp: 100,
      look: { outfit: 'peasant', gear: ['orbs'], props: ['1H_Wand'], glow: 0xff8a3a, cape: 0x7a2a1a, leather: 0x3a1a12, sex: 'm', seed: 'kael', idle: 'Idle_Pistol' },
      ability: { id: 'blast', name: 'Chaos Bolt', text: 'A crackling bolt that hammers posture and knocks the target back.', cooldown: 8 },
    },
  }),
  warlock: C({
    id: 'warlock',
    name: 'Warlock',
    blurb: 'A pact with something below Khyber. Kills feed you.',
    color: 0xb04aff,
    power: { id: 'blast', name: 'Eldritch Blast', text: 'Three force bolts at the foes in front: heavy posture damage.', cost: 30 },
    trait: { name: 'Dark One\u2019s Blessing', text: 'Every kill heals 6.', mods: { killHeal: 6 } },
    ally: {
      name: 'Mordren Vane',
      title: 'Warlock',
      ranged: true,
      hp: 110,
      look: { outfit: 'ranger', pieces: ['hood', 'belts'], gear: ['pact_eye'], props: ['1H_Wand', 'Spellbook'], cape: 0x2a1a3a, leather: 0x1e1a1a, glow: 0xc56bff, sex: 'm', seed: 'mordren', idle: 'Idle_Pistol' },
      ability: { id: 'blast', name: 'Eldritch Blast', text: 'A force bolt that hammers posture and knocks the target back.', cooldown: 8 },
    },
  }),
  wizard: C({
    id: 'wizard',
    name: 'Wizard',
    blurb: 'Arcane scholar of Arcanix. Bends time itself.',
    color: 0x6fd8ff,
    power: { id: 'slow', name: 'Slow', text: 'For 4 seconds the world slows to a crawl round you.', cost: 35 },
    trait: { name: 'Arcane Study', text: 'Blade Focus drains 30% slower.', mods: { focusCost: 0.7 } },
    ally: {
      name: 'Mira Lune',
      title: 'Wizard',
      ranged: true,
      hp: 100,
      look: { outfit: 'peasant', gear: ['wizard_hat'], props: ['2H_Staff', 'Spellbook_open'], cape: 0x1c3a6a, leather: 0x2a1a12, sex: 'f', seed: 'mira', idle: 'Idle_Combat' },
      ability: { id: 'frost', name: 'Cone of Cold', text: 'Freezes the target: your next strike SHATTERS for triple damage.', cooldown: 9 },
    },
  }),
};

export const CLASS_ORDER: ClassId[] = ['fighter', 'barbarian', 'paladin', 'monk', 'rogue', 'ranger', 'bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard', 'artificer'];

/** The hero's build: a main class and an optional dip into a second. */
export interface Build {
  main: ClassId;
  dip: ClassId | null;
  allies: [ClassId, ClassId];
}

/** The training yard always runs with the default squad its lessons are written for. */
export const DEFAULT_BUILD: Build = { main: 'fighter', dip: null, allies: ['artificer', 'fighter'] };

/** The traits of a build added together: the main class's and the dip's. */
export function buildMods(b: Pick<Build, 'main' | 'dip'>): Required<Mods> {
  const out: Required<Mods> = {
    hp: 0, damage: 1, shotDamage: 1, recharge: 1, rally: 1, dodge: 1, blockCost: 1, focusGain: 1, focusCost: 1,
    comboTime: 0, regen: 0, killHeal: 0, perfectDodge: 0, riposte: 0,
  };
  const add = ['hp', 'comboTime', 'regen', 'killHeal', 'perfectDodge', 'riposte'] as const;
  for (const id of [b.main, b.dip]) {
    if (!id) continue;
    const m = CLASSES[id].trait.mods;
    for (const [k, v] of Object.entries(m) as [keyof Mods, number][]) {
      if ((add as readonly string[]).includes(k)) out[k] += v;
      else out[k] *= v;
    }
  }
  return out;
}

/** "Fighter / Rogue": how a build is named on the HUD and the save. */
export function buildName(b: Pick<Build, 'main' | 'dip'>): string {
  return b.dip ? `${CLASSES[b.main].name} / ${CLASSES[b.dip].name}` : CLASSES[b.main].name;
}
