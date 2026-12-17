/** D&D damage types. Weapons and spells deal one; monsters resist, shrug off, or fear some. */
export type DamageType =
  | 'slashing' | 'piercing' | 'bludgeoning'
  | 'fire' | 'cold' | 'lightning' | 'thunder' | 'acid' | 'poison' | 'necrotic' | 'radiant' | 'force' | 'psychic';

export const DAMAGE_LABEL: Record<DamageType, string> = {
  slashing: 'Slashing', piercing: 'Piercing', bludgeoning: 'Bludgeoning', fire: 'Fire', cold: 'Cold', lightning: 'Lightning',
  thunder: 'Thunder', acid: 'Acid', poison: 'Poison', necrotic: 'Necrotic', radiant: 'Radiant', force: 'Force', psychic: 'Psychic',
};

export const DAMAGE_ICON: Record<DamageType, string> = {
  slashing: '⚔', piercing: '➶', bludgeoning: '⚒', fire: '🜂', cold: '❄', lightning: 'ϟ', thunder: '◎', acid: '☣', poison: '☠', necrotic: '☾', radiant: '☀', force: '✦', psychic: '◉',
};

/** Reads a damage type off a weapon's id or name, for anything not tagged by hand. */
export function damageTypeOf(name: string): DamageType {
  const w = name.toLowerCase();
  if (/sacred|holy|radiant|silver flame|smite|sun/.test(w)) return 'radiant';
  if (/fire|flame|burn|ember|scorch|inferno/.test(w)) return 'fire';
  if (/frost|ice|cold|chill/.test(w)) return 'cold';
  if (/lightning|shock|storm|spark/.test(w)) return 'lightning';
  if (/thunder|pepperbox|cannon|rifle|pistol|musket|gun/.test(w)) return 'piercing';
  if (/necrotic|grave|death|drain|wither|vampir/.test(w)) return 'necrotic';
  if (/eldritch|force|missile|shard|wand|arcane/.test(w)) return 'force';
  if (/acid|ooze|bile|spit/.test(w)) return 'acid';
  if (/poison|venom|toxin/.test(w)) return 'poison';
  if (/psychic|mind|whisper|madness|gibber/.test(w)) return 'psychic';
  if (/bow|crossbow|arbalest|javelin|dagger|knife|rapier|spear|pike|glaive|halberd|lance|bolt|fang|bite|sting|tentacle|claw/.test(w)) return 'piercing';
  if (/mace|hammer|maul|club|staff|fist|unarmed|ki|slam|stone|boulder|morningstar/.test(w)) return 'bludgeoning';
  return 'slashing';
}

/** Undead and constructs share D&D's usual defences unless a monster says otherwise. */
export const UNDEAD_DEFENSE = { resist: ['necrotic'] as DamageType[], immune: ['poison'] as DamageType[], vulnerable: ['radiant'] as DamageType[] };
