import type { PassiveFlag, StatusId } from '../game/types';

export type Rarity = 'common' | 'rare' | 'epic';

/** D&D weapon groups. Spell foci are used by any spellcaster; firearms by artificers. */
export type WeaponProf = 'simple' | 'martial' | 'focus' | 'firearm';
/** Which ability score drives the weapon: finesse weapons use the better of STR and DEX. */
export type WeaponStat = 'str' | 'dex' | 'finesse' | 'spell';
export type ArmorCategory = 'none' | 'light' | 'medium' | 'heavy';

export interface WeaponDef {
  id: string;
  slot: 'weapon';
  name: string;
  rarity: Rarity;
  value: number;
  melee: boolean;
  damage: [number, number];
  range: number;
  crit: number;
  aim: number;
  onHit?: [StatusId, number];
  flag?: PassiveFlag;
  description: string;
  prof: WeaponProf;
  stat: WeaponStat;
  crossbow?: boolean;
  /** D&D weapon properties that drive loadout trade-offs. */
  weight?: 'light' | 'heavy';
  polearm?: boolean;
  /** D&D reach: melee attacks out to 10 ft (2 tiles). */
  reach?: boolean;
  /** Needs both hands: can't be carried with a shield. */
  twoHanded?: boolean;
}

export interface ShieldDef {
  id: string;
  slot: 'shield';
  name: string;
  rarity: Rarity;
  value: number;
  defense: number;
  /** A ward that starts every battle on the bearer. */
  ward?: number;
  mobility?: number;
  description: string;
}

export interface ArmorDef {
  id: string;
  slot: 'armor';
  name: string;
  rarity: Rarity;
  value: number;
  hp: number;
  defense: number;
  mobility: number;
  aim?: number;
  flag?: PassiveFlag;
  description: string;
  category: ArmorCategory;
}

/** Who can use a consumable or magic item. */
export type ItemUsers = 'anyone' | 'arcane' | 'divine' | 'caster' | 'martial';

/**
 * Consumables and charged magic items. They live in the party stash for good; each copy gives
 * its uses again at the start of every mission, shared by the whole squad.
 */
export interface ConsumableDef {
  id: string;
  slot: 'consumable';
  name: string;
  rarity: Rarity;
  value: number;
  /** Uses per mission for each copy owned. */
  uses: number;
  /** The battle ability it grants. */
  ability: string;
  users: ItemUsers;
  /** Magic items are charged wands, staves and amulets; the rest are potions, bombs and scrolls. Both restock every mission. */
  magic?: boolean;
  description: string;
}

export type ItemDef = WeaponDef | ArmorDef | ShieldDef | ConsumableDef;

export const USERS_LABEL: Record<ItemUsers, string> = {
  anyone: 'Anyone',
  arcane: 'Arcane casters (Artificer, Bard, Sorcerer, Warlock, Wizard)',
  divine: 'Divine casters (Cleric, Druid, Paladin, Ranger)',
  caster: 'Any spellcaster',
  martial: 'Martial classes (Barbarian, Fighter, Monk, Paladin, Ranger, Rogue)',
};

export const USER_CLASSES: Record<Exclude<ItemUsers, 'anyone'>, string[]> = {
  arcane: ['artificer', 'bard', 'sorcerer', 'warlock', 'wizard'],
  divine: ['cleric', 'druid', 'paladin', 'ranger'],
  caster: ['artificer', 'bard', 'sorcerer', 'warlock', 'wizard', 'cleric', 'druid', 'paladin', 'ranger'],
  martial: ['barbarian', 'fighter', 'monk', 'paladin', 'ranger', 'rogue'],
};

const c = (id: string, name: string, rarity: Rarity, value: number, uses: number, ability: string, users: ItemUsers, description: string, magic = false): ConsumableDef => ({
  id, slot: 'consumable', name, rarity, value, uses, ability, users, magic, description,
});

/** Potions, bombs, scrolls and charged wands. */
export const CONSUMABLES: ConsumableDef[] = [
  c('healing_draught', 'Jorasco Healing Draught', 'common', 25, 2, 'use_healing_draught', 'anyone', 'A House Jorasco potion. Bonus action: drink to heal 6 HP.'),
  c('alchemist_fire', 'Alchemist’s Fire', 'common', 30, 2, 'use_alchemist_fire', 'anyone', 'A flask of sticky fire: 2-4 damage and Burning in a 5-ft splash.'),
  c('thunderstone', 'Cannith Thunderstone', 'common', 35, 1, 'use_thunderstone', 'anyone', 'A thrown charge that bursts in a 15-ft square: 1-3 damage and Stunned.'),
  c('smoke_pellet', 'Smoke Pellet', 'common', 20, 2, 'use_smoke', 'anyone', 'Choking smoke: you and allies within 10 ft get +25 defense until your next turn.'),
  c('potion_speed', 'Potion of Speed', 'rare', 80, 1, 'use_speed', 'anyone', 'Free: gain one extra action this turn.'),
  c('oil_sharpness', 'Oil of Sharpness', 'rare', 60, 1, 'use_oil', 'martial', 'Bonus action: coat your weapons for +2 damage for 3 turns.'),
  c('scroll_fireball', 'Scroll of Fireball', 'rare', 90, 1, 'use_scroll_fireball', 'arcane', 'Read aloud: a 20-ft fireball for 4-7 damage and Burning.'),
  c('scroll_mass_heal', 'Scroll of Mass Healing', 'rare', 90, 1, 'use_scroll_heal', 'divine', 'Read aloud: you and every ally within 15 ft heal 5 HP.'),
  c('wand_missiles', 'Wand of Magic Missiles', 'rare', 140, 3, 'use_wand_missiles', 'arcane', 'Charged wand: darts of force that never miss, +1 damage. Recharges between missions.', true),
  c('wand_web', 'Wand of Web', 'rare', 140, 2, 'use_wand_web', 'arcane', 'Charged wand: sticky webs Bind an enemy for 2 turns. Recharges between missions.', true),
  c('staff_healing', 'Staff of Healing', 'epic', 220, 3, 'use_staff_heal', 'divine', 'Charged staff: heal an ally within 35 ft for 8 HP. Recharges between missions.', true),
  c('dragonshard_amulet', 'Dragonshard Amulet', 'epic', 200, 2, 'use_shard_ward', 'caster', 'An Eberron shard that wards an ally for 6 points. Recharges between missions.', true),
  c('horn_valhalla', 'Horn of the Last War', 'epic', 240, 1, 'use_horn', 'martial', 'Sound it: you and allies within 15 ft are Blessed for 2 turns. Recharges between missions.', true),
];

// Categories follow D&D: [proficiency group, ability score]. Filled in from WEAPON_TAGS below.
const w = (id: string, name: string, rarity: Rarity, value: number, melee: boolean, damage: [number, number], range: number, crit: number, aim: number, description: string, extra: Partial<WeaponDef> = {}): WeaponDef => ({
  id, slot: 'weapon', name, rarity, value, melee, damage, range: melee ? 1.5 : range, crit, aim, description, prof: 'simple', stat: melee ? 'str' : 'dex', ...extra,
});
const s = (id: string, name: string, rarity: Rarity, value: number, defense: number, description: string, extra: Partial<ShieldDef> = {}): ShieldDef => ({
  id, slot: 'shield', name, rarity, value, defense, description, ...extra,
});
const a = (id: string, name: string, rarity: Rarity, value: number, hp: number, defense: number, mobility: number, description: string, extra: Partial<ArmorDef> = {}): ArmorDef => ({
  id, slot: 'armor', name, rarity, value, hp, defense, mobility, description, category: 'light', ...extra,
});

const LIST: (WeaponDef | ArmorDef | ShieldDef)[] = [
  // ---- Standard weapons
  w('repeating_crossbow', 'Repeating Crossbow', 'common', 30, false, [3, 5], 7, 10, 0, 'Reliable Cannith design used by veterans of the Last War.'),
  w('heavy_crossbow', 'Heavy Crossbow', 'common', 30, false, [3, 5], 9, 5, -5, 'Hits hard at long range but is awkward up close.'),
  w('hand_crossbow', 'Hand Crossbow', 'common', 25, false, [3, 4], 7, 20, 0, 'Light and fast, favoured by rogues and bards.'),
  w('longbow', 'Longbow', 'common', 30, false, [3, 5], 10, 10, 5, 'A Eldeen yew bow with a long reach.'),
  w('thunder_cannon', 'Thunder Cannon', 'common', 35, false, [3, 4], 7, 10, 0, 'An artificer’s hand-built arcane firearm.'),
  w('greataxe', 'Greataxe', 'common', 30, true, [4, 7], 1.5, 15, 0, 'Heavy and brutal.'),
  w('longsword', 'Longsword', 'common', 30, true, [3, 5], 1.5, 10, 5, 'A knight’s blade.'),
  w('unarmed', 'Ki-Focused Strikes', 'common', 0, true, [3, 4], 1.5, 15, 10, 'Fists and feet trained to strike like steel.'),
  w('hunters_blade', 'Hunter’s Blade', 'common', 30, true, [4, 6], 1.5, 20, 0, 'Notched from years of hunting monsters.'),
  w('fire_bolt', 'Fire Bolt Focus', 'common', 30, false, [2, 4], 9, 15, 0, 'A wand attuned to the Fire Bolt cantrip.'),
  w('sacred_flame', 'Holy Symbol', 'common', 30, false, [2, 4], 8, 10, 5, 'Calls down Sacred Flame on the wicked.'),
  w('produce_flame', 'Druidic Focus', 'common', 30, false, [2, 4], 8, 10, 0, 'A living staff that hurls flame.'),
  w('eldritch_blast', 'Pact Rod', 'common', 30, false, [3, 4], 9, 10, 0, 'Channels Eldritch Blast from your patron.'),
  w('dagger', 'Dagger', 'common', 10, true, [2, 4], 1.5, 15, 5, 'Small, quick, and easy to hide.'),
  w('quarterstaff', 'Quarterstaff', 'common', 10, true, [2, 5], 1.5, 5, 0, 'A walking stick that hits back.'),
  w('mace', 'Mace', 'common', 15, true, [3, 5], 1.5, 5, 0, 'A flanged iron head on a stout haft.'),
  w('shortsword', 'Shortsword', 'common', 25, true, [3, 5], 1.5, 15, 5, 'A light blade for close work.'),
  w('rapier', 'Rapier', 'common', 30, true, [3, 5], 1.5, 20, 5, 'A duellist’s thrusting blade.'),
  w('wakizashi', 'Wakizashi', 'common', 30, true, [2, 4], 1.5, 20, 10, 'A short Sarlonan companion blade: quick, light, and good in either hand.'),
  w('katana', 'Katana', 'common', 70, true, [3, 6], 1.5, 20, 5, 'A curved Sarlonan longblade, folded steel with a razor edge. Finesse: strike with Strength or Dexterity.'),
  w('moon_katana', 'Moon-Forged Katana', 'rare', 160, true, [4, 6], 1.5, 25, 10, 'Quenched under all twelve moons by a Riedran exile. Its edge glows faintly in the dark.'),
  w('warhammer', 'Warhammer', 'common', 30, true, [3, 6], 1.5, 10, 0, 'Made for denting plate.'),
  w('javelins', 'Javelins', 'common', 15, false, [3, 5], 5, 10, 0, 'A bundle of throwing spears.'),
  w('pepperbox', 'Cannith Pepperbox', 'common', 30, false, [3, 5], 7, 20, 0, 'Six spinning barrels and a dragonshard igniter. Loud, quick, and a little dangerous.'),
  w('shortbow', 'Shortbow', 'common', 25, false, [2, 4], 8, 10, 5, 'Light enough to shoot on the run.'),

  // ---- Better weapons (research and loot)
  w('cannith_crossbow', 'Cannith Arbalest', 'rare', 90, false, [4, 6], 9, 10, 5, 'Precision-forged in Cannith South’s workshops.'),
  w('karrnathi_glaive', 'Karrnathi Glaive', 'rare', 90, true, [5, 7], 1.5, 15, 0, 'Standard issue for the undead legions of Karrnath.'),
  w('dragonshard_wand', 'Siberys Shard Wand', 'epic', 180, false, [4, 6], 10, 20, 10, 'A wand set with a Siberys dragonshard. Spells strike true.'),
  w('flame_lance', 'Silver Flame Lance', 'rare', 110, true, [4, 6], 1.5, 10, 5, 'Its strikes leave targets burning with silver fire.', { onHit: ['burning', 2] }),
  w('aurum_rapier', 'Gilded Rapier', 'rare', 100, true, [3, 6], 1.5, 30, 10, 'An Aurum duelist’s blade, balanced for the killing thrust.'),
  w('khyber_dagger', 'Khyber-Shard Dagger', 'epic', 160, true, [4, 6], 1.5, 20, 5, 'Drinks the life of those it cuts.', { flag: 'lifesteal' }),
  w('daelkyr_bonebow', 'Daelkyr Bonebow', 'epic', 170, false, [4, 7], 10, 15, 0, 'A living bow grown in Khyber. Its arrows poison.', { onHit: ['poisoned', 2] }),
  w('long_rifle', 'Cannith Long Rifle', 'rare', 100, false, [4, 7], 11, 15, 5, 'A long-barrelled thunder rifle for shots across the Sharn skyline.'),
  w('claw_crossbow', 'Emerald Claw Crossbow', 'rare', 80, false, [3, 6], 8, 10, 5, 'Painted with the green claw of the Order.'),
  w('pf_longbow', 'Templar Longbow', 'rare', 90, false, [4, 6], 10, 10, 5, 'Blessed by the Pure Flame’s zealots.'),

  // ---- Armor
  a('padded_coat', 'Padded Coat', 'common', 15, 0, 5, 0, 'Fashionable and a little protective.'),
  a('leather', 'Leather Armor', 'common', 20, 1, 5, 0, 'Light and quiet.'),
  a('hide', 'Hide Armor', 'common', 20, 2, 5, 0, 'Thick and rough.'),
  a('chain', 'Chain Shirt', 'common', 30, 2, 10, 0, 'Solid protection under a coat.'),
  a('plate', 'Plate Armor', 'common', 60, 4, 15, -1, 'Heavy, loud, and very hard to get through.'),
  a('robes', 'Arcanist’s Robes', 'common', 20, 0, 0, 0, 'Embroidered with focusing sigils.', { aim: 5 }),
  a('warded_coat', 'Warded Greatcoat', 'rare', 100, 3, 15, 0, 'A Sharn-tailored coat lined with abjuration wards.'),
  a('karrnathi_plate', 'Karrnathi Plate', 'rare', 120, 5, 20, -1, 'Black iron plate of the Karrnathi line.'),
  a('claw_cloak', 'Emerald Claw Cloak', 'rare', 80, 1, 10, 1, 'Light, dark, and quick.'),
  a('flamewarded_mail', 'Flamewarded Mail', 'epic', 180, 4, 20, 0, 'Silver-washed mail that turns aside blows.', { flag: 'unstoppable' }),
  a('aurum_silks', 'Aurum Silks', 'rare', 110, 2, 15, 0, 'Concordian evening wear with hidden steel.', { aim: 5 }),
  s('shield', 'Shield', 'common', 15, 10, 'A steel heater shield. Needs a free hand: no two-handed weapons.'),
  s('tower_shield', 'Karrnathi Tower Shield', 'rare', 70, 15, 'A tall black-iron pavise. Heavy: -5 ft movement.', { mobility: -1 }),
  s('warded_shield', 'Warded Buckler', 'rare', 90, 10, 'Abjuration glyphs flare to catch the first blow: starts each battle with a 2-point ward.', { ward: 2 }),
  a('chitin_armor', 'Symbiont Chitin', 'epic', 170, 6, 10, 0, 'A living Daelkyr carapace that knits your wounds.', { flag: 'regeneration' }),
];

/** D&D weapon groups and ability scores, by item. */
const WEAPON_TAGS: Record<string, [WeaponProf, WeaponStat, ('crossbow' | undefined)?]> = {
  repeating_crossbow: ['simple', 'dex', 'crossbow'],
  heavy_crossbow: ['martial', 'dex', 'crossbow'],
  hand_crossbow: ['martial', 'dex', 'crossbow'],
  longbow: ['martial', 'dex'],
  thunder_cannon: ['firearm', 'dex'],
  greataxe: ['martial', 'str'],
  longsword: ['martial', 'str'],
  unarmed: ['simple', 'finesse'],
  hunters_blade: ['martial', 'finesse'],
  fire_bolt: ['focus', 'spell'],
  sacred_flame: ['focus', 'spell'],
  produce_flame: ['focus', 'spell'],
  eldritch_blast: ['focus', 'spell'],
  dagger: ['simple', 'finesse'],
  quarterstaff: ['simple', 'str'],
  mace: ['simple', 'str'],
  shortsword: ['martial', 'finesse'],
  rapier: ['martial', 'finesse'],
  wakizashi: ['martial', 'finesse'],
  katana: ['martial', 'finesse'],
  moon_katana: ['martial', 'finesse'],
  warhammer: ['martial', 'str'],
  javelins: ['simple', 'str'],
  shortbow: ['simple', 'dex'],
  cannith_crossbow: ['martial', 'dex', 'crossbow'],
  karrnathi_glaive: ['martial', 'str'],
  dragonshard_wand: ['focus', 'spell'],
  flame_lance: ['martial', 'str'],
  aurum_rapier: ['martial', 'finesse'],
  khyber_dagger: ['simple', 'finesse'],
  daelkyr_bonebow: ['martial', 'dex'],
  claw_crossbow: ['simple', 'dex', 'crossbow'],
  pf_longbow: ['martial', 'dex'],
  pepperbox: ['firearm', 'dex'],
  long_rifle: ['firearm', 'dex'],
};
const ARMOR_TAGS: Record<string, ArmorCategory> = {
  padded_coat: 'light',
  leather: 'light',
  hide: 'medium',
  chain: 'medium',
  plate: 'heavy',
  robes: 'none',
  warded_coat: 'light',
  karrnathi_plate: 'heavy',
  claw_cloak: 'light',
  flamewarded_mail: 'heavy',
  aurum_silks: 'light',
  chitin_armor: 'medium',
};
/** Light weapons make a nimble loadout; heavy ones hit harder but weigh you down. */
const LIGHT = new Set(['wakizashi', 'pepperbox', 'dagger', 'shortsword', 'hand_crossbow', 'khyber_dagger', 'unarmed', 'aurum_rapier', 'rapier', 'shortbow']);
const HEAVY = new Set(['long_rifle', 'greataxe', 'heavy_crossbow', 'karrnathi_glaive', 'cannith_crossbow', 'longbow', 'pf_longbow', 'daelkyr_bonebow', 'flame_lance']);
/** D&D two-handed weapons: bows, heavy crossbows, great weapons, polearms, rifles. */
const TWO_HANDED = new Set(['longbow', 'shortbow', 'pf_longbow', 'daelkyr_bonebow', 'heavy_crossbow', 'cannith_crossbow', 'repeating_crossbow', 'claw_crossbow', 'greataxe', 'karrnathi_glaive', 'flame_lance', 'long_rifle']);
const REACH = new Set(['karrnathi_glaive', 'flame_lance']);
const POLEARM = new Set(['karrnathi_glaive', 'flame_lance', 'quarterstaff']);
for (const i of LIST) {
  if (i.slot === 'weapon') {
    if (LIGHT.has(i.id)) i.weight = 'light';
    if (HEAVY.has(i.id)) i.weight = 'heavy';
    if (POLEARM.has(i.id)) i.polearm = true;
    if (REACH.has(i.id)) i.reach = true;
    if (TWO_HANDED.has(i.id)) i.twoHanded = true;
  }
  if (i.slot === 'weapon' && WEAPON_TAGS[i.id]) {
    const [prof, stat, kind] = WEAPON_TAGS[i.id];
    Object.assign(i, { prof, stat, crossbow: kind === 'crossbow' || undefined });
  }
  if (i.slot === 'armor' && ARMOR_TAGS[i.id]) i.category = ARMOR_TAGS[i.id];
}

export const ITEMS: Record<string, ItemDef> = Object.fromEntries([...LIST, ...CONSUMABLES].map((i) => [i.id, i]));

export const PROF_LABEL: Record<WeaponProf, string> = { simple: 'Simple', martial: 'Martial', focus: 'Spellcasting focus', firearm: 'Firearm' };
export const ARMOR_LABEL: Record<ArmorCategory, string> = { none: 'Clothing', light: 'Light', medium: 'Medium', heavy: 'Heavy' };

/** The slot a weapon goes in: melee or ranged. */
export function weaponSlot(i: WeaponDef): 'melee' | 'ranged' {
  return i.melee ? 'melee' : 'ranged';
}

export const RARITY_COLOR: Record<Rarity, string> = { common: '#c9bfa6', rare: '#6fb7ff', epic: '#d38bff' };

export function describeItem(i: ItemDef): string {
  if (i.slot === 'weapon') {
    const parts = [PROF_LABEL[i.prof] + (i.melee ? ' melee' : ' ranged'), `${i.damage[0]}-${i.damage[1]} dmg`, ...(i.melee ? [] : [`range ${i.range * 5} ft`]), `crit ${i.crit}%`];
    if (i.aim) parts.push(`${i.aim > 0 ? '+' : ''}${i.aim} aim`);
    if (i.weight) parts.push(i.weight === 'heavy' ? 'heavy' : 'light');
    if (i.reach) parts.push('reach 10 ft');
    if (i.twoHanded) parts.push('two-handed');
    if (i.onHit) parts.push(`inflicts ${i.onHit[0]}`);
    if (i.flag) parts.push(i.flag.replace('_', ' '));
    return parts.join(' · ');
  }
  if (i.slot === 'consumable') {
    return [i.magic ? 'Magic item' : 'Consumable', `${i.uses} use${i.uses > 1 ? 's' : ''} per mission`, i.users === 'anyone' ? 'anyone' : `${i.users} only`].join(' · ');
  }
  if (i.slot === 'shield') {
    const parts = [`Shield`, `+${i.defense} def`];
    if (i.ward) parts.push(`${i.ward}-point ward`);
    if (i.mobility) parts.push(`${i.mobility * 5} ft move`);
    parts.push('one hand');
    return parts.join(' · ');
  }
  const parts = [`${ARMOR_LABEL[i.category]} armor`, `+${i.hp} HP`, `+${i.defense} def`];
  if (i.mobility) parts.push(`${i.mobility > 0 ? '+' : ''}${i.mobility} move`);
  if (i.aim) parts.push(`+${i.aim} aim`);
  if (i.flag) parts.push(i.flag.replace('_', ' '));
  return parts.join(' · ');
}

/** The squad's shared kit for one mission: which party items it carries, and the uses each ability has. */
export function partyKit(stash: string[]): { items: ConsumableDef[]; charges: Record<string, number> } {
  const items: ConsumableDef[] = [];
  const charges: Record<string, number> = {};
  for (const id of stash) {
    const it = ITEMS[id];
    if (it?.slot !== 'consumable') continue;
    if (!items.includes(it)) items.push(it);
    charges[it.ability] = (charges[it.ability] ?? 0) + it.uses;
  }
  return { items, charges };
}
