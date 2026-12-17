import { BACKGROUNDS } from '../data/dnd';
import { RACE_LIST } from '../data/races';
import { CLASS_LIST } from '../data/classes';
import { FACTIONS, MAX_DIFFICULTY, factionPods, type Faction } from '../data/enemies';
import { story, type StoryState } from './story';
import { ITEMS, weaponSlot, type ItemDef } from '../data/items';
import { FACTION_THEMES } from '../data/themes';
import { genMapId, isValidMapId } from './mapgen';
import { POLYMATH_CHANCE, newSoldier, normalizeSoldier, totalLevel, type Soldier } from './soldier';

export interface Mission {
  id: string;
  name: string;
  faction: Faction;
  mapId: string;
  difficulty: number;
  reward: number;
  briefing: string;
  pods: string[][];
  /** Enemy level (1-12), matched to the squad's strength when the mission is posted. */
  threat?: number;
  /** Set on story operations: the tag the story waits for. Story operations stay on the board until won. */
  story?: string;
  /** Extra XP for each soldier on a won story operation. */
  bonusXp?: number;
}

export interface ResearchDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  /** Missions it takes to finish. */
  duration: number;
  unlocks?: string[];
  requires?: string;
  /** A story flag that must be set first (story operations open these up). */
  requiresFlag?: string;
}

export interface Campaign {
  version: 1;
  crowns: number;
  missionsWon: number;
  missionsFlown: number;
  soldiers: Soldier[];
  inventory: string[];
  /** Enemy types already met: the first sighting of a new one gets a slow-motion reveal. */
  seenEnemies?: string[];
  research: { done: string[]; active: { id: string; progress: number } | null };
  missions: Mission[];
  recruits: { name: string; classId: string; race?: string; background?: string; polymath?: boolean }[];
  log: string[];
  nextId: number;
  /** Visual-novel progress. Missing in saves from before the story existed. */
  story?: StoryState;
}

export interface BattleResult {
  victory: boolean;
  mission: Mission;
  /** Per soldier: kills this battle and whether they were downed. */
  squad: { soldierId: string; kills: number; downed: boolean }[];
  loot: string[];
}

export const SQUAD_SIZE = 4;
export const RECRUIT_COST = 60;
const SAVE_KEY = 'sharn-tactics-campaign-v1';

/** Gear for sale in the quartermaster from the start. Research adds more. */
export const BASE_SHOP = ['shield', 'pepperbox', 'repeating_crossbow', 'heavy_crossbow', 'hand_crossbow', 'longbow', 'shortbow', 'javelins', 'dagger', 'quarterstaff', 'mace', 'shortsword', 'rapier', 'longsword', 'warhammer', 'greataxe', 'leather', 'hide', 'chain', 'plate', 'padded_coat', 'robes', 'healing_draught', 'alchemist_fire', 'thunderstone', 'smoke_pellet'];

export const RESEARCH: ResearchDef[] = [
  { id: 'cannith_forgecraft', name: 'Cannith Forgecraft', description: 'Contacts in Cannith South sell us plate armour, precision arbalests, and long rifles.', cost: 80, duration: 1, unlocks: ['plate', 'cannith_crossbow', 'long_rifle', 'tower_shield'] },
  { id: 'warded_cloth', name: 'Warded Cloth', description: 'Abjuration-lined coats for the whole squad.', cost: 100, duration: 2, unlocks: ['warded_coat', 'warded_shield', 'scroll_fireball', 'oil_sharpness'] },
  { id: 'karrnathi_salvage', name: 'Karrnathi Salvage', description: 'Reverse-engineer the Emerald Claw’s war gear.', cost: 120, duration: 2, unlocks: ['karrnathi_glaive', 'karrnathi_plate', 'horn_valhalla'], requires: 'cannith_forgecraft' },
  { id: 'dragonshard_focus', name: 'Dragonshard Focusing', description: 'Set Siberys shards into wands, staves and amulets.', cost: 160, duration: 3, unlocks: ['dragonshard_wand', 'wand_missiles', 'wand_web', 'staff_healing', 'dragonshard_amulet'], requires: 'warded_cloth' },
  { id: 'field_medicine', name: 'Jorasco Field Medicine', description: 'House Jorasco healers patch up our wounded faster. Injuries last one mission less, and the shop stocks Potions of Speed and Scrolls of Mass Healing.', cost: 90, duration: 1, unlocks: ['potion_speed', 'scroll_mass_heal'] },
  { id: 'tharashk_contacts', name: 'Tharashk Contacts', description: 'Bounty brokers pay us more. Mission rewards +25%.', cost: 110, duration: 2 },
  { id: 'airship_berth', name: 'Lyrandar Airship Berth', description: 'A bigger airship lets us field a fifth soldier. Offered after Operation Cathedral Fire.', cost: 200, duration: 2, requiresFlag: 'berth_offer' },
  { id: 'galleon_berth', name: 'Lyrandar War Galleon', description: 'A war galleon with room for a sixth soldier. Offered after Operation Drowned Necropolis.', cost: 350, duration: 3, requires: 'airship_berth', requiresFlag: 'galleon_offer' },
];

const NAMES = [
  'Dara Venn', 'Corrin Dask', 'Halden Rook', 'Sable', 'Brother Ammon', 'Kess Morrow', 'Vix', 'Ilsa d’Velaren', 'Torvak', 'Wren Calloway',
  'Jessa Thorne', 'Orrin Vale', 'Mavik', 'Lys Arden', 'Grell', 'Tamsin Rowe', 'Brakk', 'Nim', 'Esk', 'Odessa Lark', 'Pell Haskin', 'Rhea Quill',
];

const MISSION_NAMES: Record<Faction, string[]> = {
  claw: ['Emerald Dusk', 'Bone Ledger', 'The Lich’s Tithe', 'Black Banners', 'Grave Freight'],
  dragonbelow: ['Whispers Below', 'The Hungering Dark', 'Khyber’s Call', 'Eyes in the Deep', 'Spawn of the Deep'],
  pureflame: ['Silver Pyre', 'Cleansing Fire', 'Ashes of Mercy', 'Zealot’s Vigil', 'Burning Creed'],
  aurum: ['Gilded Cage', 'Golden Concord', 'The Masked Gala', 'Shareholder’s Due', 'Ledger of Gold'],
};

const BRIEFINGS: Record<Faction, string[]> = {
  claw: [
    'Emerald Claw agents are moving salvaged Karrnathi war-relics toward a waiting airship.',
    'A Claw necromancer is raising the dead of an old battlefield shrine. Stop the ritual.',
  ],
  dragonbelow: [
    'A cult has crawled up from Khyber into the Cogs, and workers are going missing.',
    'Daelkyr-touched aberrations guard a cult shrine. Burn it out before something wakes.',
  ],
  pureflame: [
    'Pure Flame zealots plan to “purify” a shifter neighbourhood tonight. Get there first.',
    'An inquisitor has seized a changeling family. Free them before the fire is lit.',
  ],
  aurum: [
    'An Aurum gala is cover for a weapons deal. Crash the party.',
    'An Aurum broker is buying votes on the Sharn Council. Seize the ledgers.',
  ],
};

let rng = Math.random;
export function setRandom(r: () => number): void {
  rng = r;
}
const pick = <T,>(xs: T[]): T => xs[Math.floor(rng() * xs.length)];

export function newCampaign(): Campaign {
  const c: Campaign = {
    version: 1,
    crowns: 150,
    missionsWon: 0,
    missionsFlown: 0,
    soldiers: [],
    inventory: [],
    research: { done: [], active: null },
    missions: [],
    recruits: [],
    log: ['The Ninth Spire cell is open for business.'],
    nextId: 1,
  };
  const start: [string, string][] = [
    ['Anvil', 'fighter'],
    ['Mira Lune', 'wizard'],
    ['Tobin Kesh', 'artificer'],
    ['Ashe Varro', 'ranger'],
    ['Brother Halden', 'cleric'],
    ['Sable', 'rogue'],
  ];
  for (const [name, cls] of start) c.soldiers.push(newSoldier(`s${c.nextId++}`, name, cls));
  refreshMissions(c);
  refreshRecruits(c);
  return c;
}

export function squadSize(c: Campaign): number {
  if (c.research.done.includes('galleon_berth')) return 6;
  return c.research.done.includes('airship_berth') ? 5 : SQUAD_SIZE;
}

export function difficulty(c: Campaign): number {
  return Math.min(MAX_DIFFICULTY, 1 + Math.floor(c.missionsWon / 5));
}

/** Enemy level: the average level of your best soldiers, so foes keep pace as the squad grows. */
export function threatLevel(c: Campaign): number {
  const levels = c.soldiers.map(totalLevel).sort((a, b) => b - a).slice(0, squadSize(c));
  if (!levels.length) return 1;
  return Math.max(1, Math.min(12, Math.round(levels.reduce((a, b) => a + b, 0) / levels.length)));
}

export function makeMission(c: Campaign, faction: Faction): Mission {
  const d = Math.min(MAX_DIFFICULTY, difficulty(c) + (rng() < 0.3 ? 1 : 0));
  const mapId = genMapId(pick(FACTION_THEMES[faction]), Math.floor(rng() * 1e6));
  const bonus = c.research.done.includes('tharashk_contacts') ? 1.25 : 1;
  return {
    id: `m${c.nextId++}`,
    name: `Operation ${pick(MISSION_NAMES[faction])}`,
    faction,
    mapId,
    difficulty: d,
    reward: Math.round((50 + d * 25) * bonus),
    briefing: pick(BRIEFINGS[faction]),
    pods: factionPods(faction, d, rng),
    threat: threatLevel(c),
  };
}

export function refreshMissions(c: Campaign): void {
  const factions = Object.keys(FACTIONS) as Faction[];
  const chosen = factions.sort(() => rng() - 0.5).slice(0, 3);
  const kept = (c.missions ?? []).filter((m) => m.story);
  c.missions = [...kept, ...chosen.map((f) => makeMission(c, f))];
}

export function refreshRecruits(c: Campaign): void {
  const used = new Set(c.soldiers.map((s) => s.name));
  const names = NAMES.filter((n) => !used.has(n)).sort(() => rng() - 0.5);
  c.recruits = names.slice(0, 3).map((name) => ({
    name,
    classId: pick(CLASS_LIST).id,
    race: pick(RACE_LIST).id,
    background: pick(BACKGROUNDS).id,
    polymath: rng() < POLYMATH_CHANCE || undefined,
  }));
}

export function recruit(c: Campaign, index: number): string | null {
  const r = c.recruits[index];
  if (!r) return 'No such recruit';
  if (c.crowns < RECRUIT_COST) return 'Not enough crowns';
  c.crowns -= RECRUIT_COST;
  const s = newSoldier(`s${c.nextId++}`, r.name, r.classId, r.background);
  if (r.race) s.race = r.race;
  if (r.polymath) s.polymath = true;
  c.soldiers.push(s);
  c.recruits.splice(index, 1);
  c.log.unshift(`${r.name} joins the cell.`);
  return null;
}

export function shopItems(c: Campaign): string[] {
  const unlocked = RESEARCH.filter((r) => c.research.done.includes(r.id)).flatMap((r) => r.unlocks ?? []);
  return [...BASE_SHOP, ...unlocked];
}

export function buy(c: Campaign, itemId: string): string | null {
  const item = ITEMS[itemId];
  if (!item || !shopItems(c).includes(itemId)) return 'Not for sale';
  if (c.crowns < item.value) return 'Not enough crowns';
  c.crowns -= item.value;
  c.inventory.push(itemId);
  return null;
}

export function sell(c: Campaign, index: number): void {
  const id = c.inventory[index];
  if (!id) return;
  c.inventory.splice(index, 1);
  c.crowns += Math.floor((ITEMS[id]?.value ?? 0) / 2);
}

/** Swaps an item from the stores onto a soldier, returning the old one to the stores. */
export function equip(c: Campaign, soldierId: string, index: number): string | null {
  const s = c.soldiers.find((x) => x.id === soldierId);
  const id = c.inventory[index];
  const item = id ? ITEMS[id] : undefined;
  if (!s || !item) return 'Nothing to equip';
  if (item.slot === 'consumable') return 'Kept in the party stash: the whole squad shares it';
  const clash = handsClash(s, item);
  if (clash) return clash;
  c.inventory.splice(index, 1);
  const slot = gearSlot(item) as GearSlot;
  const old = s[slot];
  if (old && old !== 'unarmed') c.inventory.push(old);
  s[slot] = id;
  return null;
}

/** A shield needs a free hand: it can't be carried with a two-handed weapon, and vice versa. */
export function handsClash(s: Soldier, item: ItemDef): string | null {
  if (item.slot === 'shield') {
    const big = [s.ranged, s.melee].map((w) => (w ? ITEMS[w] : undefined)).find((w) => w?.slot === 'weapon' && w.twoHanded);
    return big ? `${big.name} needs both hands. Remove it before taking a shield.` : null;
  }
  if (item.slot === 'weapon' && item.twoHanded && s.shield) {
    // Swapping out the same slot's weapon doesn't help: the shield is the problem.
    return `${item.name} needs both hands. Remove the shield first.`;
  }
  return null;
}

export type GearSlot = 'ranged' | 'melee' | 'armor' | 'shield';
export function gearSlot(item: ItemDef): GearSlot | 'consumable' {
  return item.slot === 'armor' ? 'armor' : item.slot === 'shield' ? 'shield' : item.slot === 'consumable' ? 'consumable' : weaponSlot(item);
}

/** Takes an item off and returns it to the stores. Bare fists just vanish. */
export function unequip(c: Campaign, soldierId: string, slot: GearSlot): void {
  const s = c.soldiers.find((x) => x.id === soldierId);
  if (!s || !s[slot]) return;
  if ((slot === 'ranged' || slot === 'melee') && !(s.ranged && s.melee)) return; // keep at least one weapon
  if (s[slot] !== 'unarmed') c.inventory.push(s[slot]!);
  s[slot] = null;
}

export function availableResearch(c: Campaign): ResearchDef[] {
  return RESEARCH.filter(
    (r) => !c.research.done.includes(r.id) && (!r.requires || c.research.done.includes(r.requires)) && (!r.requiresFlag || (story(c).flags[r.requiresFlag] ?? 0) > 0),
  );
}

export function startResearch(c: Campaign, id: string): string | null {
  const r = RESEARCH.find((x) => x.id === id);
  if (!r) return 'Unknown project';
  if (c.research.active) return 'Already researching';
  if (c.crowns < r.cost) return 'Not enough crowns';
  c.crowns -= r.cost;
  c.research.active = { id, progress: 0 };
  return null;
}

/** Applies a finished battle to the campaign: XP, injuries, loot, crowns, research, new missions. */
export function applyResult(c: Campaign, r: BattleResult): string[] {
  const notes: string[] = [];
  c.missionsFlown++;
  const injuryLength = c.research.done.includes('field_medicine') ? 1 : 2;
  for (const s of c.soldiers) if (s.injured > 0 && !r.squad.some((m) => m.soldierId === s.id)) s.injured--;
  for (const m of r.squad) {
    const s = c.soldiers.find((x) => x.id === m.soldierId);
    if (!s) continue;
    s.missions++;
    s.kills += m.kills;
    const xp = m.kills + (r.victory ? 4 + (r.mission.bonusXp ?? 0) : 1);
    s.xp += xp;
    notes.push(`${s.name} earns ${xp} XP.`);
    if (m.downed) {
      s.injured = injuryLength;
      notes.push(`${s.name} was wounded and needs ${injuryLength} mission${injuryLength > 1 ? 's' : ''} to recover.`);
    }
  }
  if (r.victory) {
    c.missionsWon++;
    c.crowns += r.mission.reward;
    if (r.mission.story) {
      const st = story(c);
      if (!st.completed.includes(r.mission.story)) st.completed.push(r.mission.story);
      c.missions = c.missions.filter((m) => m.story !== r.mission.story);
    }
    c.inventory.push(...r.loot);
    notes.unshift(`Victory! +${r.mission.reward} crowns.`);
    for (const id of r.loot) notes.push(`Recovered: ${ITEMS[id]?.name ?? id}.`);
  } else {
    notes.unshift('The mission failed. Any gear the enemy dropped is lost.');
  }
  if (c.research.active) {
    c.research.active.progress++;
    const def = RESEARCH.find((x) => x.id === c.research.active!.id);
    if (def && c.research.active.progress >= def.duration) {
      c.research.done.push(def.id);
      c.research.active = null;
      notes.push(`Research complete: ${def.name}.`);
    }
  }
  c.log.unshift(`${r.mission.name}: ${r.victory ? 'victory' : 'defeat'}.`);
  refreshMissions(c);
  if (c.missionsFlown % 2 === 0) refreshRecruits(c);
  return notes;
}

export function saveCampaign(c: Campaign): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(c));
  } catch {
    // Storage can be unavailable (private mode, sandboxed frames). The game still works for this session.
  }
}

export function loadCampaign(): Campaign | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as Campaign;
    if (c.version !== 1 || !Array.isArray(c.soldiers)) return null;
    for (const s of c.soldiers) normalizeSoldier(s);
    // Missions saved by an older build may name a map that no longer exists.
    if (c.missions.some((m) => !isValidMapId(m.mapId))) refreshMissions(c);
    return c;
  } catch {
    return null;
  }
}

export function clearSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore
  }
}
