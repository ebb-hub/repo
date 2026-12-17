import type { Faction } from './enemies';

/**
 * Research materials: salvage the cell brings home from operations. Each faction leaves its own,
 * and the great monsters drop rare parts. The Workshop spends them on advanced projects.
 */
export interface MaterialDef {
  name: string;
  icon: string;
  description: string;
}

export const MATERIALS: Record<string, MaterialDef> = {
  karrnathi_steel: { name: 'Karrnathi Steel', icon: '⛓', description: 'Black war-steel stripped from Emerald Claw gear.' },
  khyber_chitin: { name: 'Khyber Chitin', icon: '⬣', description: 'Living shell grown by the daelkyr’s servants. It twitches.' },
  silver_reliquary: { name: 'Silver Reliquary', icon: '✠', description: 'Consecrated silver taken from Pure Flame shrines.' },
  gilded_filigree: { name: 'Gilded Filigree', icon: '⚜', description: 'Aurum gold-work, each piece inscribed with a secret.' },
  siberys_shard: { name: 'Siberys Shard', icon: '✧', description: 'A golden dragonshard. Rare, and worth a fortune to an artificer.' },
  chuul_carapace: { name: 'Chuul Carapace', icon: '⛨', description: 'A plate from a chuul’s shell, hard as plate armour.' },
  elemental_core: { name: 'Bound Elemental Core', icon: '🜂', description: 'The still-burning heart of a fire elemental.' },
  colossus_marrow: { name: 'Colossus Marrow', icon: '☠', description: 'Necromantic marrow from a bone colossus.' },
  titan_core: { name: 'Titan Core', icon: '⚙', description: 'The power core of a warforged titan.' },
};

/** What each faction leaves behind after a won operation. */
export const FACTION_MATERIAL: Record<Faction, string> = {
  claw: 'karrnathi_steel',
  dragonbelow: 'khyber_chitin',
  pureflame: 'silver_reliquary',
  aurum: 'gilded_filigree',
};

/** Rare parts carved from the great monsters, keyed by enemy template. */
export const MONSTER_PARTS: Record<string, string> = {
  chuul: 'chuul_carapace',
  fire_elemental: 'elemental_core',
  bone_colossus: 'colossus_marrow',
  warforged_titan: 'titan_core',
};

/** Loot entries for materials are written 'mat:<id>' so they never mix with stash items. */
export const MAT = 'mat:';
