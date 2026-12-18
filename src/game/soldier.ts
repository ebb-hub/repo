import { CLASSES, EXTRA_ATTACK_CLASSES, EXTRA_ATTACK_LEVEL, VETERAN_TALENTS, findTalent, type ClassDef, type Talent } from '../data/classes';
import { BACKGROUND, BACKGROUNDS, CLASS_RULES, FEAT, FEATS, MAX_SCORE, SKILL_ABILITY, mod, profBonus, startingScores, type Ability, type FeatDef, type Scores, type Skill } from '../data/dnd';
import { ITEMS, USER_CLASSES, type ItemUsers, type ArmorCategory, type ArmorDef, type ShieldDef, type ItemDef, type WeaponDef, type WeaponProf } from '../data/items';
import { RACES, raceForId } from '../data/races';
import { damageTypeOf } from '../data/damage';
import type { AttackProfile, PassiveFlag, Stats, UnitTemplate } from './types';

export const MAX_LEVEL = 12;
/** Most soldiers can mix two classes. A rare Polymath can take a third. */
export const MAX_CLASSES = 2;
export const POLYMATH_CLASSES = 3;
/** Chance that a new recruit is a Polymath. */
export const POLYMATH_CHANCE = 0.08;
export const maxClasses = (s: Soldier): number => (s.polymath ? POLYMATH_CLASSES : MAX_CLASSES);
/** Total XP needed to reach each level (index = level - 1). */
export const XP_TABLE = [0, 3, 7, 12, 18, 25, 33, 42, 52, 63, 75, 88];

export interface ClassLevel {
  classId: string;
  level: number;
  subclass?: string;
}

export interface Soldier {
  id: string;
  name: string;
  classes: ClassLevel[];
  /** Talent ids in the order they were learned. Veteran talents may repeat. */
  talents: string[];
  xp: number;
  /** Two weapon slots, as in D&D: something to shoot and something to swing. */
  ranged: string | null;
  melee: string | null;
  armor: string | null;
  /** A shield in the off hand. Can't be carried with a two-handed weapon. */
  shield: string | null;
  scores: Scores;
  feats: string[];
  /** A playable race (see data/races). */
  race: string;
  /** A background (see data/dnd): two skills, an origin feat, and +1 to two scores. */
  background: string;
  /** Rare perk: may take a third class. */
  polymath?: boolean;
  /** Old saves: the single weapon slot, moved into ranged or melee on load. */
  weapon?: string | null;
  /** Missions this soldier must sit out while recovering. */
  injured: number;
  kills: number;
  missions: number;
}

export function totalLevel(s: Soldier): number {
  return s.classes.reduce((n, c) => n + c.level, 0);
}

export function primaryClass(s: Soldier): ClassDef {
  return CLASSES[s.classes[0].classId];
}

export function classSummary(s: Soldier): string {
  return s.classes
    .map((c) => {
      const def = CLASSES[c.classId];
      const sub = c.subclass ? def.subclasses.find((x) => x.id === c.subclass)?.name : null;
      return `${def.name} ${c.level}${sub ? ` (${sub})` : ''}`;
    })
    .join(' / ');
}

export function pendingLevelUps(s: Soldier): number {
  const lvl = totalLevel(s);
  let reached = 1;
  for (let i = 0; i < XP_TABLE.length; i++) if (s.xp >= XP_TABLE[i]) reached = i + 1;
  return Math.max(0, Math.min(MAX_LEVEL, reached) - lvl);
}

export function xpToNext(s: Soldier): { have: number; need: number } | null {
  const lvl = totalLevel(s);
  if (lvl >= MAX_LEVEL) return null;
  return { have: s.xp - XP_TABLE[lvl - 1], need: XP_TABLE[lvl] - XP_TABLE[lvl - 1] };
}

/** A stable background for soldiers who never picked one (old saves, story characters). */
export function backgroundFor(id: string): string {
  let h = 2166136261;
  for (const ch of `bg:${id}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return BACKGROUNDS[(h >>> 0) % BACKGROUNDS.length].id;
}

function applyBackgroundScores(s: Soldier): void {
  for (const a of BACKGROUND[s.background]?.scores ?? []) s.scores[a] = Math.min(MAX_SCORE, s.scores[a] + 1);
}

export function newSoldier(id: string, name: string, classId: string, background = backgroundFor(id)): Soldier {
  const c = CLASSES[classId];
  const kit = CLASS_RULES[classId].kit;
  const s: Soldier = {
    id, name, classes: [{ classId, level: 1 }], talents: [], xp: 0,
    ranged: kit.ranged, melee: kit.melee, armor: c.armor, shield: kit.shield ?? null,
    scores: startingScores(classId), feats: [], race: raceForId(id), background,
    injured: 0, kills: 0, missions: 0,
  };
  applyBackgroundScores(s);
  return s;
}

/** Every feat a soldier has: the background's origin feat first, then the ones they picked. */
export function featsOf(s: Soldier): string[] {
  const origin = BACKGROUND[s.background]?.feat;
  return origin && !s.feats.includes(origin) ? [origin, ...s.feats] : s.feats;
}

/** Brings a soldier from an older save up to date: ability scores, feats, and two weapon slots. */
export function normalizeSoldier(s: Soldier): Soldier {
  const first = s.classes[0].classId;
  s.scores ??= startingScores(first);
  s.feats ??= [];
  s.race ??= raceForId(s.id);
  s.shield ??= null;
  if (!s.background) {
    s.background = backgroundFor(s.id);
    applyBackgroundScores(s);
  }
  // Saves from before the two-class cap keep their third class.
  if (s.classes.length > MAX_CLASSES) s.polymath = true;
  if (s.ranged === undefined || s.melee === undefined) {
    const kit = CLASS_RULES[first].kit;
    const old = s.weapon ? (ITEMS[s.weapon] as WeaponDef | undefined) : undefined;
    s.ranged = old && !old.melee ? old.id : kit.ranged;
    s.melee = old && old.melee ? old.id : kit.melee;
  }
  delete s.weapon;
  // The School of Evocation became the School of Divination.
  for (const c of s.classes) if (c.subclass === 'evocation') c.subclass = 'divination';
  const renamed: Record<string, string> = {
    'wizard.empowered_evocation': 'wizard.expert_divination',
    'wizard.potent_cantrip': 'wizard.third_eye',
    'wizard.overchannel': 'wizard.greater_portent',
    'wizard.spell_mastery': s.talents.includes('wizard.fireball') ? 'wizard.portent' : 'wizard.fireball',
  };
  s.talents = s.talents.map((t) => renamed[t] ?? t);
  // Blood Hunters retrain as Rangers and Gunslingers pick a new Fighter path; talents that no longer exist are dropped.
  for (const c of s.classes) {
    if (c.classId === 'bloodhunter') {
      c.classId = 'ranger';
      c.subclass = undefined;
    }
    if (c.subclass === 'gunslinger') c.subclass = undefined;
  }
  const merged: typeof s.classes = [];
  for (const c of s.classes) {
    const same = merged.find((d) => d.classId === c.classId);
    if (same) {
      same.level += c.level;
      same.subclass ??= c.subclass;
    } else merged.push(c);
  }
  s.classes = merged;
  s.talents = s.talents.filter((t) => !!findTalent(t));
  return s;
}

// ------------------------------------------------------------ proficiencies

export interface Proficiencies {
  armor: Set<ArmorCategory>;
  shields: boolean;
  weapons: Set<WeaponProf>;
  /** Single weapons outside the groups, by item id. */
  extra: Set<string>;
  skills: Map<Skill, 'prof' | 'expert'>;
  spell: Ability | null;
}

/** D&D proficiencies: everything from the first class, the multiclass set from the others, plus feats. */
export function proficiencies(s: Soldier): Proficiencies {
  const out: Proficiencies = { armor: new Set(['none']), shields: false, weapons: new Set(), extra: new Set(), skills: new Map(), spell: null };
  s.classes.forEach((c, i) => {
    const r = CLASS_RULES[c.classId];
    const src = i === 0 ? { armor: r.armor, weapons: r.weapons, extraWeapons: r.extraWeapons } : r.multi;
    for (const a of src.armor) out.armor.add(a);
    for (const w of src.weapons) out.weapons.add(w);
    for (const w of src.extraWeapons ?? []) out.extra.add(w);
    if (i === 0) out.shields = r.shields;
    const skills = i === 0 ? r.skills : r.skills.filter((k) => !out.skills.has(k)).slice(0, r.multi.skills);
    for (const k of skills) if (!out.skills.has(k)) out.skills.set(k, 'prof');
    for (const [k, at] of r.expertise ?? []) if (c.level >= at && (i === 0 || out.skills.has(k))) out.skills.set(k, 'expert');
    if (r.spell) {
      out.weapons.add('focus');
      if (!out.spell || mod(s.scores[r.spell]) > mod(s.scores[out.spell])) out.spell = r.spell;
    }
  });
  // Gunslingers are trained with firearms whatever their class's list says.
  const feats = featsOf(s);
  const bg = BACKGROUND[s.background];
  for (const k of bg?.skills ?? []) if (!out.skills.has(k)) out.skills.set(k, 'prof');
  if (feats.includes('skilled')) for (const k of ['Perception', 'Acrobatics', 'Athletics'] as Skill[]) if (!out.skills.has(k)) out.skills.set(k, 'prof');
  if (feats.includes('weapon_master')) out.weapons.add('martial');
  if (feats.includes('magic_initiate')) {
    out.weapons.add('focus');
    const best = (['int', 'wis', 'cha'] as Ability[]).sort((a, b) => s.scores[b] - s.scores[a])[0];
    if (!out.spell || s.scores[best] > s.scores[out.spell]) out.spell = best;
  }
  if (feats.includes('lightly_armored')) out.armor.add('light');
  if (feats.includes('moderately_armored')) out.armor.add('medium');
  if (feats.includes('heavily_armored')) out.armor.add('heavy');
  return out;
}

export function canUse(s: Soldier, item: ItemDef, p = proficiencies(s)): boolean {
  if (item.slot === 'armor') return p.armor.has(item.category);
  if (item.slot === 'shield') return p.shields;
  if (item.slot === 'consumable') return item.users === 'anyone' || s.classes.some((c) => USER_CLASSES[item.users as Exclude<ItemUsers, 'anyone'>].includes(c.classId));
  return p.weapons.has(item.prof) || p.extra.has(item.id);
}

export function skillBonus(s: Soldier, skill: Skill, p = proficiencies(s)): number {
  const rank = p.skills.get(skill);
  const pb = profBonus(totalLevel(s));
  return mod(s.scores[SKILL_ABILITY[skill]]) + (rank === 'expert' ? pb * 2 : rank ? pb : 0);
}

// ------------------------------------------------------------ ability score improvements and feats

/** True when the next level in this class grants an Ability Score Improvement or a feat. */
/**
 * Feats are guaranteed at character levels 4, 8, and 12, however the levels are split between classes.
 * Fighters (class level 6) and Rogues (class level 10) earn a bonus one on top.
 */
export const FEAT_LEVELS = [4, 8, 12];
export function grantsAsi(s: Soldier, classId: string): boolean {
  const classAfter = (s.classes.find((c) => c.classId === classId)?.level ?? 0) + 1;
  const totalAfter = totalLevel(s) + 1;
  return FEAT_LEVELS.includes(totalAfter) || (CLASS_RULES[classId].asi.includes(classAfter) && !FEAT_LEVELS.includes(classAfter));
}

// ------------------------------------------------------------ combo titles and prestige

/**
 * A title for a soldier's locked-in paths: one path gives its title ("Oracle"), two give
 * "Oracle of Ordnance", and a third adds its adjective ("Forged Oracle of Ordnance").
 * The path with the most levels leads.
 */
export function comboTitle(s: Soldier): string | null {
  const subs = [...s.classes]
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.subclass)
    .sort((a, b) => b.c.level - a.c.level || a.i - b.i)
    .map(({ c }) => CLASSES[c.classId].subclasses.find((x) => x.id === c.subclass)!)
    .filter(Boolean);
  if (!subs.length) return null;
  const [a, b, c] = subs;
  let t = a.title;
  if (b) t += ` of ${b.domain}`;
  if (c) t = `${c.adj} ${t}`;
  return t;
}

/** XP past level 12 needed for each further prestige point. */
export const PRESTIGE_XP = 10;

/** Prestige points: one on reaching level 12, then one for every PRESTIGE_XP after it. */
export function prestigeEarned(s: Soldier): number {
  if (totalLevel(s) < MAX_LEVEL) return 0;
  return 1 + Math.floor(Math.max(0, s.xp - XP_TABLE[MAX_LEVEL - 1]) / PRESTIGE_XP);
}

/** Talents a soldier holds from paths they did not choose: each cost a prestige point. */
export function prestigeSpent(s: Soldier): number {
  return learnedTalents(s).filter((t) => {
    if (!t.subclass) return false;
    const cls = s.classes.find((c) => t.id.startsWith(`${c.classId}.`));
    return !!cls && cls.subclass !== t.subclass;
  }).length;
}

/** Talents from the offered paths a soldier turned down, up to their level in that class. */
export function prestigeOptions(s: Soldier): Talent[] {
  const taken = new Set(s.talents);
  return s.classes.flatMap((c) => {
    if (!c.subclass) return [];
    const others = new Set(offeredSubclasses(s, c.classId).filter((x) => x !== c.subclass));
    return CLASSES[c.classId].talents.filter((t) => t.subclass && others.has(t.subclass) && t.tier <= c.level && !taken.has(t.id));
  });
}

/** How many paths a soldier is offered when a class reaches level 3. */
export const PATH_CHOICES = 2;

/**
 * The paths offered to this soldier in this class: three drawn from every published path,
 * fixed per soldier so reopening the screen never rerolls. A path already chosen is always among them.
 */
export function offeredSubclasses(s: Pick<Soldier, 'id' | 'classes'>, classId: string): string[] {
  const all = CLASSES[classId].subclasses.map((x) => x.id);
  let h = 2166136261;
  for (const ch of `${s.id}:${classId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rng = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const pool = [...all];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picks = pool.slice(0, PATH_CHOICES);
  const chosen = s.classes.find((c) => c.classId === classId)?.subclass;
  if (chosen && !picks.includes(chosen)) picks[PATH_CHOICES - 1] = chosen;
  return all.filter((id) => picks.includes(id));
}

export function learnPrestige(s: Soldier, talentId: string): string | null {
  if (prestigeEarned(s) - prestigeSpent(s) < 1) return 'No prestige points';
  if (!prestigeOptions(s).some((t) => t.id === talentId)) return 'Not available';
  s.talents.push(talentId);
  return null;
}

export function featAvailable(s: Soldier, f: FeatDef, p = proficiencies(s)): boolean {
  if (featsOf(s).includes(f.id)) return false;
  if (f.requires?.shields && !p.shields) return false;
  if (f.requires?.armor && !p.armor.has(f.requires.armor)) return false;
  if (f.requires?.notArmor && p.armor.has(f.requires.notArmor)) return false;
  return true;
}

export function availableFeats(s: Soldier): FeatDef[] {
  const p = proficiencies(s);
  return FEATS.filter((f) => featAvailable(s, f, p));
}

/** An ASI choice: "asi:str" (+2), "asi:str+dex" (+1 each), or "feat:alert". */
export function applyAsi(s: Soldier, choice: string): void {
  const [kind, what] = choice.split(':');
  if (kind === 'asi') {
    const parts = what.split('+') as Ability[];
    const amount = parts.length === 1 ? 2 : 1;
    for (const a of parts) s.scores[a] = Math.min(MAX_SCORE, s.scores[a] + amount);
  } else if (kind === 'feat') {
    const f = FEAT[what];
    if (!f) return;
    s.feats.push(f.id);
    const bump = f.plusOne?.find((a) => s.scores[a] < MAX_SCORE);
    if (bump) s.scores[bump] += 1;
  }
}

export function learnedTalents(s: Soldier): Talent[] {
  return s.talents.map((id) => findTalent(id)).filter((t): t is Talent => !!t);
}

/** Talents the soldier could learn on a level in the given class (after that level is added). */
export function availableTalents(s: Soldier, classId: string, levelAfter: number, subclass?: string): Talent[] {
  const def = CLASSES[classId];
  const taken = new Set(s.talents);
  const fromClass = def.talents.filter(
    (t) => !taken.has(t.id) && t.tier <= levelAfter && (!t.subclass || t.subclass === subclass),
  );
  return [...fromClass, ...VETERAN_TALENTS];
}

/** Classes this soldier may put their next level into. */
export function levelableClasses(s: Soldier): string[] {
  const have = s.classes.map((c) => c.classId);
  const all = Object.keys(CLASSES);
  return s.classes.length >= maxClasses(s) ? have : [...have, ...all.filter((id) => !have.includes(id))];
}

/**
 * Applies one level-up. The caller has already picked the class, the subclass if this level unlocks one,
 * and a talent from availableTalents().
 */
export function applyLevelUp(s: Soldier, classId: string, talentId: string | null, subclass?: string, asi?: string): void {
  if (asi && grantsAsi(s, classId)) applyAsi(s, asi);
  let entry = s.classes.find((c) => c.classId === classId);
  if (!entry) {
    entry = { classId, level: 0 };
    s.classes.push(entry);
  }
  entry.level++;
  if (subclass && !entry.subclass) entry.subclass = subclass;
  if (talentId) {
    const base = talentId.split('#')[0];
    const repeatable = VETERAN_TALENTS.some((v) => v.id === base);
    s.talents.push(repeatable ? `${base}#${s.talents.length}` : base);
  }
}

export function needsSubclass(s: Soldier, classId: string): boolean {
  const entry = s.classes.find((c) => c.classId === classId);
  const after = (entry?.level ?? 0) + 1;
  return after >= 3 && !entry?.subclass;
}

export interface SoldierStats extends Stats {
  flags: PassiveFlag[];
  /** The weapon shown first: ranged if the soldier carries one, otherwise melee. */
  weapon: WeaponDef;
  ranged: AttackProfile | null;
  melee: AttackProfile | null;
  armor: ArmorDef | null;
  armorProficient: boolean;
  abilities: string[];
  prof: Proficiencies;
  profBonus: number;
  reactionDefense: number;
  toHit?: [string, number][];
}

const has = (s: Soldier, feat: string) => featsOf(s).includes(feat);

export interface LoadoutPerk {
  name: string;
  text: string;
}

/** Trade-offs from what a soldier carries: travel light to move fast, or haul heavy weapons to hit hard. */
export function loadoutPerks(s: Soldier): LoadoutPerk[] {
  const weapons = [s.ranged, s.melee].map((id) => (id ? (ITEMS[id] as WeaponDef | undefined) : undefined)).filter((w): w is WeaponDef => !!w);
  const out: LoadoutPerk[] = [];
  if (weapons.length === 1) out.push({ name: 'Travelling Light', text: 'One weapon slot is empty: +5 ft movement.' });
  if (weapons.length && weapons.every((w) => w.weight === 'light')) out.push({ name: 'Nimble', text: 'Only light weapons: +5 defense.' });
  const heavy = weapons.filter((w) => w.weight === 'heavy').length;
  if (heavy) out.push({ name: 'Heavy Hitter', text: 'Heavy weapons deal +1 damage.' });
  if (heavy === 2) out.push({ name: 'Siege Kit', text: 'Two heavy weapons: -5 ft movement, but +10% crit with both.' });
  return out;
}

/** Everything that makes up a soldier in battle: class bases, ability scores, levels, talents, feats, and gear. */
export function computeStats(s: Soldier): SoldierStats {
  normalizeSoldier(s);
  const primary = primaryClass(s);
  const p = proficiencies(s);
  const armor = (ITEMS[s.armor ?? ''] as ArmorDef | undefined) ?? null;
  const armorProficient = !armor || p.armor.has(armor.category);
  const shield = (ITEMS[s.shield ?? ''] as ShieldDef | undefined) ?? null;
  const shieldProficient = !shield || p.shields;
  const lvl = totalLevel(s);
  const m = (a: Ability) => mod(s.scores[a]);
  const skill = (k: Skill) => (p.skills.get(k) === 'expert' ? 2 : p.skills.has(k) ? 1 : 0);
  const heavy = armor?.category === 'heavy';

  let hp = primary.base.hp;
  for (const c of s.classes) {
    const levels = c.classId === primary.id ? c.level - 1 : c.level;
    hp += CLASSES[c.classId].hpPerLevel * levels;
  }
  hp += m('con') * Math.ceil(lvl / 2) + (armor?.hp ?? 0);
  if (has(s, 'tough')) hp += lvl;
  if (has(s, 'resilient')) hp += 2;
  if (has(s, 'heavy_armor_master') && heavy) hp += 2;
  if (has(s, 'dungeon_delver')) hp += 2;
  if (has(s, 'crafter')) hp += 1;
  const loadout = loadoutPerks(s).map((l) => l.name);
  const meleeWeapon = s.melee ? (ITEMS[s.melee] as WeaponDef | undefined) : undefined;

  // DEX adds to defense in light armor, up to +2 in medium, and not at all in heavy (as in D&D).
  const dexCap = armor?.category === 'heavy' ? 0 : armor?.category === 'medium' ? Math.min(2, m('dex')) : m('dex');
  let defense = primary.base.defense + (armor?.defense ?? 0) + (dexCap - 1) * 3 + skill('Acrobatics') * 3;
  if (has(s, 'alert')) defense += 5;
  if (has(s, 'lucky')) defense += 5;
  if (has(s, 'heavy_armor_master') && heavy) defense += 5;
  if (has(s, 'medium_armor_master') && armor?.category === 'medium') defense += 5;
  if (has(s, 'defensive_duelist') && meleeWeapon?.stat === 'finesse') defense += 10;
  if (has(s, 'dual_wielder')) defense += 5;
  if (has(s, 'shield_master')) defense += 5;
  if (loadout.includes('Nimble')) defense += 5;

  let mobility = primary.base.mobility + (armor?.mobility ?? 0) + (shield?.mobility ?? 0) - (armorProficient ? 0 : 1);
  defense += shield?.defense ?? 0;
  if (has(s, 'mobile')) mobility += 1;
  if (has(s, 'athlete')) mobility += 1;
  if (has(s, 'charger')) mobility += 1;
  if (loadout.includes('Travelling Light')) mobility += 1;
  if (loadout.includes('Siege Kit')) mobility -= 1;
  let sight = 9 + skill('Perception');
  if (has(s, 'alert')) sight += 2;
  if (has(s, 'observant')) sight += 2;
  if (has(s, 'dungeon_delver')) sight += 2;

  let shieldStart = shield?.ward ?? 0;
  if (has(s, 'ritual_caster')) shieldStart += 2;
  if (has(s, 'shield_master')) shieldStart += 2;
  if (has(s, 'crafter')) shieldStart += 1;
  const stats: Stats = { hp, aim: 0, defense, mobility, crit: 0, damage: 0, sight, shieldStart };
  const flags = new Set<PassiveFlag>();
  const abilities: string[] = [];
  for (const c of s.classes) {
    const def = CLASSES[c.classId];
    abilities.push(...def.starters);
    for (const f of def.starterFlags ?? []) flags.add(f);
  }
  const race = RACES[s.race];
  if (race?.flag) flags.add(race.flag);
  for (const [k, v] of Object.entries(race?.stats ?? {})) stats[k as keyof Stats] += v as number;
  for (const t of learnedTalents(s)) {
    if (t.ability) abilities.push(t.ability);
    if (t.passive?.flag) flags.add(t.passive.flag);
    for (const [k, v] of Object.entries(t.passive?.stats ?? {})) stats[k as keyof Stats] += v as number;
  }
  // Extra Attack arrives on its own at level 5 in the martial classes.
  if (s.classes.some((c) => EXTRA_ATTACK_CLASSES.has(c.classId) && c.level >= EXTRA_ATTACK_LEVEL)) flags.add('quick_draw');
  if (has(s, 'mobile')) flags.add('evasive');
  if (has(s, 'war_caster')) flags.add('unstoppable');
  if (has(s, 'skulker')) flags.add('cover_master');
  if (has(s, 'healer')) flags.add('healer');
  if (has(s, 'sentinel')) flags.add('sentinel');
  if (has(s, 'sharpshooter')) flags.add('sharpshooter');
  if (has(s, 'durable')) flags.add('regeneration');
  if (has(s, 'mage_slayer')) flags.add('unstoppable');
  if (has(s, 'dual_wielder') || (has(s, 'polearm_master') && meleeWeapon?.polearm)) flags.add('dual_wielder');
  for (const f of featsOf(s)) if (FEAT[f]?.ability) abilities.push(FEAT[f].ability!);
  if (armor?.flag) flags.add(armor.flag);

  const profile = (id: string | null): AttackProfile | null => {
    const w = id ? (ITEMS[id] as WeaponDef | undefined) : undefined;
    if (!w || w.slot !== 'weapon') return null;
    if (w.flag) flags.add(w.flag);
    const statMod =
      w.stat === 'spell' ? (p.spell ? m(p.spell) : Math.max(m('int'), m('wis'), m('cha')) - 2)
      : w.stat === 'finesse' ? Math.max(m('str'), m('dex'))
      : m(w.stat);
    const proficient = canUse(s, w, p);
    // A d20 attack: ability modifier plus proficiency, then class training, weapon and gear.
    // Aim is kept in 5% steps, one per point on the die: 50 + 5 x (attack bonus).
    const statName: Ability = w.stat === 'spell' ? (p.spell ?? (['int', 'wis', 'cha'] as Ability[]).sort((a, b) => s.scores[b] - s.scores[a])[0]) : w.stat === 'finesse' ? (m('dex') > m('str') ? 'dex' : 'str') : w.stat;
    const pb = proficient ? profBonus(lvl) : 0;
    let aim = 50 + 5 * (statMod + pb) + (primary.base.aim - 70) + w.aim + (armor?.aim ?? 0) + stats.aim;
    if (!armorProficient) aim -= 15;
    if (!shieldProficient) aim -= 15;
    if (has(s, 'lucky')) aim += 5;
    let bonus = (w.prof === 'focus' ? 0 : Math.floor(statMod / 2)) + stats.damage;
    let crit = w.crit + stats.crit + (has(s, 'lucky') ? 5 : 0);
    let range = w.range;
    if (w.melee) {
      aim += skill('Athletics') * 3;
      if (has(s, 'great_weapon_master')) { bonus += 2; aim -= 5; }
      if (has(s, 'savage_attacker')) bonus += 1;
      if (has(s, 'charger')) bonus += 1;
      if (has(s, 'tavern_brawler')) { bonus += 1; aim += 5; }
      if (has(s, 'mage_slayer')) crit += 10;
      if (has(s, 'polearm_master') && w.polearm) bonus += 1;
    } else if (has(s, 'sharpshooter')) bonus += 1;
    if (w.weight === 'heavy') bonus += 1;
    if (loadout.includes('Siege Kit')) crit += 10;
    if (w.prof === 'focus') {
      if (has(s, 'war_caster')) aim += 10;
      if (has(s, 'elemental_adept')) { bonus += 1; crit += 5; }
      if (has(s, 'spell_sniper')) { aim += 10; range += 2; }
    }
    if (w.crossbow && has(s, 'crossbow_expert')) { aim += 10; crit += 10; }
    const total = Math.round((aim - 50) / 5);
    const toHit: [string, number][] = [[`${statName.toUpperCase()} modifier`, statMod]];
    if (pb) toHit.push(['Proficiency', pb]);
    if (total - statMod - pb) toHit.push(['Training & gear', total - statMod - pb]);
    return {
      weapon: w,
      name: w.name,
      aim,
      toHit,
      dtype: damageTypeOf(`${w.id} ${w.name}`),
      damage: [Math.max(1, w.damage[0] + bonus), Math.max(1, w.damage[1] + bonus)],
      crit: Math.max(0, crit),
      range,
      onHit: w.onHit,
      proficient,
    };
  };
  const ranged = profile(s.ranged);
  const melee = profile(s.melee) ?? profile('unarmed');
  // Hotkey order: Fire, Strike, Overwatch, then class abilities.
  abilities.unshift(...(ranged ? ['shoot'] : []), ...(melee ? ['strike'] : []), ...(ranged ? ['overwatch'] : []));
  // Bonus action: anyone carrying a real melee weapon can follow up with an off-hand blow.
  if (profile(s.melee)) abilities.push('offhand');
  abilities.push('hunker');
  const main = ranged ?? melee!;
  return {
    ...stats,
    aim: main.aim,
    toHit: main.toHit,
    crit: main.crit,
    flags: [...flags],
    weapon: main.weapon!,
    ranged,
    melee,
    armor,
    armorProficient,
    abilities: [...new Set(abilities)],
    prof: p,
    profBonus: profBonus(lvl),
    reactionDefense: skill('Stealth') * 5 + (has(s, 'actor') ? 10 : 0),
  };
}

export function buildTemplate(s: Soldier): UnitTemplate {
  const st = computeStats(s);
  const primary = primaryClass(s);
  const main = (st.ranged ?? st.melee)!;
  return {
    id: primary.id,
    className: classSummary(s),
    team: 'player',
    glyph: primary.glyph,
    color: primary.color,
    figure: 'soldier',
    hp: st.hp,
    aim: st.aim,
    toHit: st.toHit,
    mobility: Math.max(3, st.mobility),
    defense: st.defense,
    sight: st.sight,
    damage: main.damage,
    dtype: main.dtype,
    range: main.range,
    crit: main.crit,
    weapon: [st.ranged?.name, st.melee?.name].filter(Boolean).join(' / '),
    melee: st.ranged && st.melee ? st.melee : undefined,
    reactionDefense: st.reactionDefense,
    abilities: st.abilities,
    flags: st.flags,
    shieldStart: st.shieldStart,
    onHit: main.onHit,
    blurb: primary.blurb,
    armorCategory: ((ITEMS[s.armor ?? ''] as ArmorDef | undefined)?.category) ?? 'none',
    seed: s.id,
    race: s.race,
    subclass: s.classes[0].subclass,
    shield: !!s.shield,
    reach: 1 + (st.flags.includes('long_limbed') ? 1 : 0) + (st.melee?.weapon?.reach ? 1 : 0),
  };
}
