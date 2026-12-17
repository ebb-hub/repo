import type { Faction } from './enemies';

/** Where in Sharn a battle takes place. Each theme changes the layout, materials, props, light and weather. */
export type ThemeId =
  | 'skybridge' | 'rooftop' | 'street' | 'docks' | 'sewer' | 'apartment' | 'coffeehouse' | 'factory' | 'temple' | 'bank' | 'rail';

export interface ThemeDef {
  id: ThemeId;
  /** Open to the sky (skyline, searchlights) or a lit interior. */
  outdoor: boolean;
  rain: boolean;
  /** Floor: two alternating colours and a pattern. */
  floor: { a: string; b: string; line: string; pattern: 'deco' | 'wood' | 'cobble' | 'grate' | 'stone' | 'marble' | 'tar' };
  /** What full-cover blocks look like. */
  wall: 'pillar' | 'brick' | 'plaster' | 'machine' | 'stone' | 'chimney' | 'marble' | 'crate_stack' | 'cabin';
  /** Half cover, picked per tile. */
  cover: CoverProp[];
  /** How 'v' tiles read: a drop to the street, sewer water, or a pit. */
  gap: 'drop' | 'water' | 'pit';
  /** Lamp colour, lamp strength, and the key light's colour. */
  light: { lamp: number; strength: number; key: number; keyStrength: number; ambient: number };
  names: string[];
  locations: string[];
}

export type CoverProp =
  | 'planter' | 'crate' | 'barrel' | 'sofa' | 'table' | 'counter' | 'bookcase' | 'pew' | 'machine' | 'pipe' | 'vent' | 'tank'
  | 'carriage' | 'cart' | 'stall' | 'bench' | 'desk' | 'statue' | 'coffee_bar' | 'skylight' | 'luggage';

export const THEMES: Record<ThemeId, ThemeDef> = {
  skybridge: {
    id: 'skybridge', outdoor: true, rain: false, floor: { a: '#1b2a3a', b: '#22344a', line: '#d4af37', pattern: 'deco' }, wall: 'pillar', cover: ['planter', 'bench', 'statue'], gap: 'drop',
    light: { lamp: 0xffb066, strength: 9, key: 0xffc48a, keyStrength: 2.6, ambient: 0.9 },
    names: ['Kavarrah Skybridge', 'Ivory Span', 'Bridge of Seven Lanterns'], locations: ['Upper Dura', 'Middle Menthis', 'Upper Tavick’s Landing'],
  },
  rooftop: {
    id: 'rooftop', outdoor: true, rain: true, floor: { a: '#2a2a30', b: '#2f2f36', line: '#4a4a55', pattern: 'tar' }, wall: 'chimney', cover: ['vent', 'tank', 'skylight', 'crate', 'pipe'], gap: 'drop',
    light: { lamp: 0x9ad0ff, strength: 3.5, key: 0x9ab0d8, keyStrength: 1.6, ambient: 0.75 },
    names: ['Rain-Slick Rooftops', 'Gargoyle Row Roofs', 'The Leaky Eaves'], locations: ['Middle Northedge', 'Lower Menthis', 'Middle Dura'],
  },
  street: {
    id: 'street', outdoor: true, rain: true, floor: { a: '#3a3530', b: '#423c35', line: '#2a2622', pattern: 'cobble' }, wall: 'brick', cover: ['carriage', 'cart', 'stall', 'barrel', 'crate', 'bench'], gap: 'pit',
    light: { lamp: 0xffb066, strength: 10, key: 0xa8b8e0, keyStrength: 1.4, ambient: 0.8 },
    names: ['Cobbled Street', 'Market Lane', 'Carriage Row'], locations: ['Lower Dura', 'Precarious, Lower Dura', 'Callestan, Lower Tavick’s Landing'],
  },
  docks: {
    id: 'docks', outdoor: true, rain: true, floor: { a: '#4a3a28', b: '#544230', line: '#2e2418', pattern: 'wood' }, wall: 'crate_stack', cover: ['crate', 'barrel', 'cart', 'tank'], gap: 'drop',
    light: { lamp: 0xffc070, strength: 10, key: 0x9ab0d8, keyStrength: 1.8, ambient: 0.8 },
    names: ['Lyrandar Airship Dock', 'Mooring Tower Seven', 'Cargo Gantry'], locations: ['Central Plateau', 'Upper Dura', 'Middle Tavick’s Landing'],
  },
  sewer: {
    id: 'sewer', outdoor: false, rain: false, floor: { a: '#4a524a', b: '#525a50', line: '#262c26', pattern: 'stone' }, wall: 'stone', cover: ['pipe', 'barrel', 'crate'], gap: 'water',
    light: { lamp: 0xa8ffd0, strength: 5, key: 0xa8c0b0, keyStrength: 1.5, ambient: 1.0 },
    names: ['Cogs Overflow Tunnels', 'The Undersump', 'Old Dhakaani Culverts'], locations: ['Beneath Lower Dura', 'The Depths', 'Below the Cogs'],
  },
  apartment: {
    id: 'apartment', outdoor: false, rain: false, floor: { a: '#5a3a24', b: '#623f28', line: '#3a2414', pattern: 'wood' }, wall: 'plaster', cover: ['sofa', 'table', 'bookcase', 'desk'], gap: 'pit',
    light: { lamp: 0xffb066, strength: 8, key: 0xffd0a0, keyStrength: 1.2, ambient: 0.7 },
    names: ['Tenement Flats', 'Boarding House', 'Penthouse Suite'], locations: ['Middle Callestan', 'Lower Northedge', 'Upper Menthis'],
  },
  coffeehouse: {
    id: 'coffeehouse', outdoor: false, rain: false, floor: { a: '#d8cfc0', b: '#2a2420', line: '#8a6a3a', pattern: 'marble' }, wall: 'plaster', cover: ['table', 'coffee_bar', 'sofa', 'counter'], gap: 'pit',
    light: { lamp: 0xffc890, strength: 4.5, key: 0xffe0b0, keyStrength: 1.3, ambient: 0.8 },
    names: ['The Kettle & Cog', 'Café Morgrave', 'The Brass Cup'], locations: ['Middle Dura', 'Upper Menthis', 'Morgrave University District'],
  },
  factory: {
    id: 'factory', outdoor: false, rain: false, floor: { a: '#3a3e42', b: '#42464a', line: '#22262a', pattern: 'grate' }, wall: 'machine', cover: ['crate', 'machine', 'pipe', 'barrel'], gap: 'pit',
    light: { lamp: 0xff8a3a, strength: 9, key: 0xffb07a, keyStrength: 1.8, ambient: 0.9 },
    names: ['Cannith Forgeworks', 'The Cogs Foundry', 'Elemental Boiler Hall'], locations: ['The Cogs', 'Cannith South, Lower Dura', 'Ashblack, the Cogs'],
  },
  temple: {
    id: 'temple', outdoor: false, rain: false, floor: { a: '#cfc8b8', b: '#bab2a0', line: '#c8963e', pattern: 'marble' }, wall: 'marble', cover: ['pew', 'statue', 'planter'], gap: 'pit',
    light: { lamp: 0xfff0c0, strength: 4.5, key: 0xfff0d0, keyStrength: 1.8, ambient: 0.9 },
    names: ['Chapel of the Silver Flame', 'Shrine of Tira', 'Cathedral Nave'], locations: ['Upper Central', 'Middle Menthis', 'Upper Dura'],
  },
  bank: {
    id: 'bank', outdoor: false, rain: false, floor: { a: '#1a1a1a', b: '#e8e0c8', line: '#d4af37', pattern: 'marble' }, wall: 'marble', cover: ['desk', 'counter', 'statue', 'planter'], gap: 'pit',
    light: { lamp: 0xffe0a0, strength: 5, key: 0xffe8c0, keyStrength: 1.6, ambient: 0.85 },
    names: ['Kundarak Vault Hall', 'Aurum Salon', 'Gilded Exchange'], locations: ['Upper Central', 'Platinum Heights', 'Upper Menthis'],
  },
  // On the roofs and flatcars of a lightning rail at full speed, the plains racing by below.
  rail: {
    id: 'rail', outdoor: true, rain: false, floor: { a: '#5a3424', b: '#62392a', line: '#2a1810', pattern: 'wood' }, wall: 'cabin', cover: ['luggage', 'crate', 'barrel', 'vent'], gap: 'drop',
    light: { lamp: 0x9ad8ff, strength: 7, key: 0xb8c8f0, keyStrength: 2.0, ambient: 0.85 },
    names: ['Orien Lightning Rail', 'The Thronehold Express', 'Freight Coaches of House Orien'], locations: ['The Sharn–Wroat line', 'Over the Brey Valley', 'Crossing the Talenta Plains'],
  },
};

/** Where each faction tends to be found. */
export const FACTION_THEMES: Record<Faction, ThemeId[]> = {
  claw: ['rooftop', 'sewer', 'apartment', 'skybridge', 'docks', 'factory', 'rail'],
  dragonbelow: ['sewer', 'factory', 'street', 'apartment', 'rooftop', 'rail'],
  pureflame: ['temple', 'street', 'coffeehouse', 'rooftop', 'skybridge', 'rail'],
  aurum: ['bank', 'coffeehouse', 'docks', 'apartment', 'skybridge', 'rail'],
};
