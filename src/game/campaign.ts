import { BACKGROUNDS } from '../data/dnd';
import { RACE_LIST } from '../data/races';
import { CLASS_LIST } from '../data/classes';
import { FACTIONS, MAX_DIFFICULTY, factionPods, type Faction } from '../data/enemies';
import { story, type StoryState } from './story';
import { ITEMS, weaponSlot, type ItemDef } from '../data/items';
import { FACTION_MATERIAL, MAT, MATERIALS } from '../data/materials';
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
  /** Projects that must be finished first. */
  requires?: string[];
  /** Story flags that must all be set (choices made in story operations). */
  requiresFlag?: string[];
  /** Victories the cell needs before the project is offered: keeps the Workshop in step with the war. */
  wins?: number;
  /** Salvage spent when the project is funded (see src/data/materials.ts). */
  materials?: Record<string, number>;
  /** Either/or: funding this project closes these off for the rest of the campaign, and the other way round. */
  excludes?: string[];
  /** Tier, for laying out the tree. */
  tier: 1 | 2 | 3 | 4;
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
  /** Salvage from operations, spent in the Workshop. Missing in old saves. */
  materials?: Record<string, number>;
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
export const BASE_SHOP = ['shield', 'pepperbox', 'repeating_crossbow', 'heavy_crossbow', 'hand_crossbow', 'longbow', 'shortbow', 'javelins', 'dagger', 'quarterstaff', 'mace', 'shortsword', 'rapier', 'wakizashi', 'longsword', 'warhammer', 'greataxe', 'leather', 'hide', 'chain', 'padded_coat', 'robes', 'healing_draught', 'alchemist_fire', 'smoke_pellet'];

/**
 * The Workshop tree. Projects need earlier projects, a number of victories, story choices and
 * salvage from operations; some are either/or, and story choices open different branches.
 */
export const RESEARCH: ResearchDef[] = [
  // ---- Tier 1: what a new cell can arrange
  { id: 'cannith_forgecraft', tier: 1, name: 'Cannith Forgecraft', description: 'Contacts in Cannith South sell us plate armour, precision arbalests and thunderstones.', cost: 120, duration: 2, unlocks: ['plate', 'cannith_crossbow', 'thunderstone'] },
  { id: 'field_medicine', tier: 1, name: 'Jorasco Field Medicine', description: 'House Jorasco healers patch up our wounded faster. Injuries last one mission less.', cost: 100, duration: 2, unlocks: ['potion_speed'] },
  { id: 'sarlonan_smiths', tier: 1, name: 'Sarlonan Bladesmiths', description: 'Exiled Riedran smiths in Little Sarlona forge katanas to order.', cost: 110, duration: 2, wins: 1, unlocks: ['katana'] },
  { id: 'warded_cloth', tier: 1, name: 'Warded Cloth', description: 'Abjuration-lined coats and bucklers, and oils that keep an edge keen.', cost: 140, duration: 2, wins: 2, unlocks: ['warded_coat', 'warded_shield', 'oil_sharpness'] },

  // ---- Tier 2: needs salvage from the enemy, and the first either/or choice
  { id: 'cannith_rifling', tier: 2, name: 'Cannith Rifling', description: 'Rifled barrels from Cannith’s secret works.', cost: 160, duration: 2, wins: 3, requires: ['cannith_forgecraft'], materials: { karrnathi_steel: 2 }, unlocks: ['long_rifle', 'tower_shield'] },
  { id: 'karrnathi_salvage', tier: 2, name: 'Karrnathi Salvage', description: 'Reverse-engineer the Emerald Claw’s war gear. Using necromancers’ steel will never sit well with the Silver Flame.', cost: 180, duration: 3, wins: 4, requires: ['cannith_forgecraft'], materials: { karrnathi_steel: 3 }, excludes: ['silver_consecration'], unlocks: ['karrnathi_glaive', 'karrnathi_plate', 'claw_crossbow', 'horn_valhalla'] },
  { id: 'silver_consecration', tier: 2, name: 'Silver Consecration', description: 'Templar armourers bless our steel against the dead. They will not work beside Karrnathi salvage.', cost: 180, duration: 3, wins: 4, requires: ['warded_cloth'], materials: { silver_reliquary: 3 }, excludes: ['karrnathi_salvage'], unlocks: ['flame_lance', 'pf_longbow', 'scroll_mass_heal'] },
  { id: 'tharashk_contacts', tier: 2, name: 'Tharashk Contacts', description: 'Bounty brokers pay us more. Mission rewards +25%.', cost: 150, duration: 2, wins: 3, materials: { gilded_filigree: 1 } },

  // ---- Tier 3: story choices open different branches
  { id: 'flame_armoury', tier: 3, name: 'Templar Armoury', description: 'Our alliance with the Silver Flame opens their vaults: flamewarded mail for the squad.', cost: 220, duration: 3, wins: 6, requiresFlag: ['flame_ally'], requires: ['silver_consecration'], unlocks: ['flamewarded_mail'] },
  { id: 'pyre_plunder', tier: 3, name: 'Pyre Plunder', description: 'We crossed the Pure Flame, so we strip their shrines instead: templar bows and flamewarded mail, at a price.', cost: 200, duration: 3, wins: 6, requiresFlag: ['flame_enemy'], materials: { silver_reliquary: 4 }, unlocks: ['flamewarded_mail', 'pf_longbow'] },
  { id: 'aurum_contracts', tier: 3, name: 'Aurum Contracts', description: 'Our deal with the Aurum pays out: their duelling blades and silks, and richer bounties.', cost: 200, duration: 2, wins: 5, requiresFlag: ['aurum_deal'], unlocks: ['aurum_rapier', 'aurum_silks'] },
  { id: 'phiarlan_shadows', tier: 3, name: 'Phiarlan Shadow Network', description: 'We turned the Aurum down, so House Phiarlan’s spies came calling instead: cloaks, smoke and a Khyber-shard blade.', cost: 200, duration: 2, wins: 5, requiresFlag: ['aurum_refused'], materials: { gilded_filigree: 2 }, unlocks: ['claw_cloak', 'khyber_dagger', 'wand_web'] },
  { id: 'dragonshard_focus', tier: 3, name: 'Dragonshard Focusing', description: 'Set Siberys shards into wands, staves and amulets. The shard we kept makes it possible.', cost: 240, duration: 3, wins: 6, requires: ['warded_cloth'], requiresFlag: ['shard_kept'], materials: { siberys_shard: 1 }, unlocks: ['dragonshard_wand', 'wand_missiles', 'staff_healing', 'dragonshard_amulet'] },
  { id: 'shard_wardings', tier: 3, name: 'Shard-Ash Wardings', description: 'The shard was destroyed, but its ash still holds power: wards woven into scrolls and amulets.', cost: 220, duration: 3, wins: 6, requires: ['warded_cloth'], requiresFlag: ['shard_destroyed'], materials: { siberys_shard: 1 }, unlocks: ['dragonshard_amulet', 'scroll_fireball', 'staff_healing'] },
  { id: 'moon_forging', tier: 3, name: 'Moon-Forging', description: 'The Sarlonan smiths fold a Siberys shard into the steel under all twelve moons.', cost: 260, duration: 3, wins: 6, requires: ['sarlonan_smiths'], materials: { siberys_shard: 1, karrnathi_steel: 2 }, unlocks: ['moon_katana'] },

  // ---- Tier 4: monster parts
  { id: 'aberrant_grafting', tier: 4, name: 'Aberrant Grafting', description: 'Grow armour and bows from daelkyr flesh. Grim work, and the Silver Flame would burn us for it.', cost: 280, duration: 3, wins: 8, requires: ['cannith_rifling'], materials: { khyber_chitin: 4, chuul_carapace: 1 }, excludes: ['silver_consecration', 'flame_armoury'], unlocks: ['chitin_armor', 'daelkyr_bonebow'] },
  { id: 'elemental_binding', tier: 4, name: 'Zil Elemental Binding', description: 'Bind a captured fire elemental core into a forge: scrolls of fire and enchanted thunder.', cost: 300, duration: 3, wins: 8, requires: ['cannith_rifling'], materials: { elemental_core: 1, siberys_shard: 1 }, unlocks: ['scroll_fireball', 'wand_missiles'] },
  { id: 'titan_plating', tier: 4, name: 'Titan Plating', description: 'Hammer a titan’s power core and plates into war-armour.', cost: 320, duration: 4, wins: 9, requires: ['karrnathi_salvage'], materials: { titan_core: 1, karrnathi_steel: 3 }, unlocks: ['karrnathi_plate', 'tower_shield'] },

  // ---- The airship: offered by the story
  { id: 'airship_berth', tier: 2, name: 'Lyrandar Airship Berth', description: 'A bigger airship lets us field a fifth soldier. Offered after Operation Cathedral Fire.', cost: 220, duration: 2, requiresFlag: ['berth_offer'] },
  { id: 'galleon_berth', tier: 4, name: 'Lyrandar War Galleon', description: 'A war galleon with room for a sixth soldier. Offered after Operation Drowned Necropolis.', cost: 380, duration: 3, requires: ['airship_berth'], requiresFlag: ['galleon_offer'] },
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

export function materialsOf(c: Campaign): Record<string, number> {
  return (c.materials ??= {});
}

export interface ResearchStatus {
  state: 'done' | 'active' | 'open' | 'locked' | 'closed';
  /** Each requirement and whether it is met, for the tree's checklist. */
  needs: { text: string; ok: boolean }[];
  /** For 'closed': the project whose choice closed this one. */
  closedBy?: string;
}

/** Where a project stands, and what it still needs. */
export function researchStatus(c: Campaign, r: ResearchDef): ResearchStatus {
  const done = c.research.done;
  if (done.includes(r.id)) return { state: 'done', needs: [] };
  if (c.research.active?.id === r.id) return { state: 'active', needs: [] };
  const rival = RESEARCH.find((x) => (r.excludes?.includes(x.id) || x.excludes?.includes(r.id)) && (done.includes(x.id) || c.research.active?.id === x.id));
  if (rival) return { state: 'closed', needs: [], closedBy: rival.name };
  const flags = story(c).flags;
  const mats = materialsOf(c);
  const needs: { text: string; ok: boolean }[] = [];
  for (const id of r.requires ?? []) needs.push({ text: RESEARCH.find((x) => x.id === id)?.name ?? id, ok: done.includes(id) });
  if (r.wins) needs.push({ text: `${r.wins} victories (${Math.min(c.missionsWon, r.wins)}/${r.wins})`, ok: c.missionsWon >= r.wins });
  for (const f of r.requiresFlag ?? []) needs.push({ text: FLAG_TEXT[f] ?? f, ok: (flags[f] ?? 0) > 0 });
  for (const [m, n] of Object.entries(r.materials ?? {})) needs.push({ text: `${n}× ${MATERIALS[m]?.name ?? m} (have ${mats[m] ?? 0})`, ok: (mats[m] ?? 0) >= n });
  return { state: needs.every((n) => n.ok) ? 'open' : 'locked', needs };
}

/** The story choice behind each flag, as the Workshop explains it. */
const FLAG_TEXT: Record<string, string> = {
  flame_ally: 'Story: ally with the Silver Flame',
  flame_enemy: 'Story: defy the Pure Flame',
  aurum_deal: 'Story: take the Aurum’s deal',
  aurum_refused: 'Story: refuse the Aurum',
  shard_kept: 'Story: keep the dragonshard',
  shard_destroyed: 'Story: destroy the dragonshard',
  berth_offer: 'Story: Operation Cathedral Fire',
  galleon_offer: 'Story: Operation Drowned Necropolis',
};

export function availableResearch(c: Campaign): ResearchDef[] {
  return RESEARCH.filter((r) => researchStatus(c, r).state === 'open');
}

export function startResearch(c: Campaign, id: string): string | null {
  const r = RESEARCH.find((x) => x.id === id);
  if (!r) return 'Unknown project';
  if (c.research.active) return 'Already researching';
  const st = researchStatus(c, r);
  if (st.state === 'closed') return `Closed off by ${st.closedBy}`;
  if (st.state !== 'open') return 'Requirements not met';
  if (c.crowns < r.cost) return 'Not enough crowns';
  c.crowns -= r.cost;
  const mats = materialsOf(c);
  for (const [m, n] of Object.entries(r.materials ?? {})) mats[m] = (mats[m] ?? 0) - n;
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
    const mats = materialsOf(c);
    const gain = (m: string, n = 1) => {
      mats[m] = (mats[m] ?? 0) + n;
      notes.push(`Salvaged: ${n > 1 ? `${n}× ` : ''}${MATERIALS[m]?.name ?? m}.`);
    };
    c.inventory.push(...r.loot.filter((id) => !id.startsWith(MAT)));
    notes.unshift(`Victory! +${r.mission.reward} crowns.`);
    for (const id of r.loot) if (id.startsWith(MAT)) gain(id.slice(MAT.length));
    else notes.push(`Recovered: ${ITEMS[id]?.name ?? id}.`);
    // Every won operation brings home the faction's salvage; harder ones bring more, and sometimes a dragonshard.
    gain(FACTION_MATERIAL[r.mission.faction], r.mission.difficulty >= 3 ? 2 : 1);
    if (r.mission.difficulty >= 3 && rng() < 0.2 + 0.1 * r.mission.difficulty) gain('siberys_shard');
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
