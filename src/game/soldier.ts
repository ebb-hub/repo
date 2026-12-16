import { CLASSES, VETERAN_TALENTS, findTalent, type ClassDef, type Talent } from '../data/classes';
import { ITEMS, type ArmorDef, type WeaponDef } from '../data/items';
import type { PassiveFlag, Stats, UnitTemplate } from './types';

export const MAX_LEVEL = 10;
export const MAX_CLASSES = 3;
/** Total XP needed to reach each level (index = level - 1). */
export const XP_TABLE = [0, 3, 7, 12, 18, 25, 33, 42, 52, 63];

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
  weapon: string | null;
  armor: string | null;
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

export function newSoldier(id: string, name: string, classId: string): Soldier {
  const c = CLASSES[classId];
  return { id, name, classes: [{ classId, level: 1 }], talents: [], xp: 0, weapon: c.weapon, armor: c.armor, injured: 0, kills: 0, missions: 0 };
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
  return s.classes.length >= MAX_CLASSES ? have : [...have, ...all.filter((id) => !have.includes(id))];
}

/**
 * Applies one level-up. The caller has already picked the class, the subclass if this level unlocks one,
 * and a talent from availableTalents().
 */
export function applyLevelUp(s: Soldier, classId: string, talentId: string | null, subclass?: string): void {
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
  weapon: WeaponDef;
  armor: ArmorDef | null;
  abilities: string[];
}

/** Everything that makes up a soldier in battle: class bases, levels, talents, and gear. */
export function computeStats(s: Soldier): SoldierStats {
  const primary = primaryClass(s);
  const weapon = (ITEMS[s.weapon ?? ''] as WeaponDef | undefined) ?? (ITEMS[primary.weapon] as WeaponDef);
  const armor = (ITEMS[s.armor ?? ''] as ArmorDef | undefined) ?? null;
  const lvl = totalLevel(s);

  let hp = primary.base.hp;
  for (const c of s.classes) {
    const levels = c.classId === primary.id ? c.level - 1 : c.level;
    hp += CLASSES[c.classId].hpPerLevel * levels;
  }
  const stats: Stats = {
    hp,
    aim: primary.base.aim + (lvl - 1) * 2 + weapon.aim + (armor?.aim ?? 0),
    defense: primary.base.defense + (armor?.defense ?? 0),
    mobility: primary.base.mobility + (armor?.mobility ?? 0),
    crit: weapon.crit,
    damage: 0,
    sight: 9,
    shieldStart: 0,
  };
  stats.hp += armor?.hp ?? 0;

  const flags = new Set<PassiveFlag>();
  if (weapon.flag) flags.add(weapon.flag);
  if (armor?.flag) flags.add(armor.flag);
  const abilities: string[] = [weapon.melee ? 'strike' : 'shoot'];
  if (!weapon.melee) abilities.push('overwatch');
  for (const c of s.classes) {
    const def = CLASSES[c.classId];
    abilities.push(...def.starters);
    for (const f of def.starterFlags ?? []) flags.add(f);
  }
  for (const t of learnedTalents(s)) {
    if (t.ability) abilities.push(t.ability);
    if (t.passive?.flag) flags.add(t.passive.flag);
    for (const [k, v] of Object.entries(t.passive?.stats ?? {})) stats[k as keyof Stats] += v as number;
  }
  abilities.push('hunker');
  return { ...stats, flags: [...flags], weapon, armor, abilities: [...new Set(abilities)] };
}

export function buildTemplate(s: Soldier): UnitTemplate {
  const st = computeStats(s);
  const primary = primaryClass(s);
  const dmg: [number, number] = [st.weapon.damage[0] + st.damage, st.weapon.damage[1] + st.damage];
  return {
    id: primary.id,
    className: classSummary(s),
    team: 'player',
    glyph: primary.glyph,
    color: primary.color,
    figure: 'soldier',
    hp: st.hp,
    aim: st.aim,
    mobility: Math.max(3, st.mobility),
    defense: st.defense,
    sight: st.sight,
    damage: dmg,
    range: st.weapon.range,
    crit: st.crit,
    weapon: st.weapon.name,
    abilities: st.abilities,
    flags: st.flags,
    shieldStart: st.shieldStart,
    onHit: st.weapon.onHit,
    blurb: primary.blurb,
  };
}
