import type { Look } from '../../../src/three/assets';
import type { EnemyKind } from './rules';

/**
 * The Ronin of Sharn: samurai, gunhand and inquisitive in one. The body is a plain ranger in a
 * dark brown duster colour; the hat, face guard, collar, duster tails, shoulder bands and revolver
 * are built in `outfit.ts`. He holds the katana in both hands.
 */
export const RONIN_LOOK: Look = {
  outfit: 'ranger',
  pieces: ['bracers'],
  props: ['Katana'],
  cape: 0x5a321c,
  leather: 0x4a2a18,
  sex: 'm',
  hair: 'Hair_Buzzed',
  hairColor: 0x1a1210,
  skin: 0xc89a74,
  seed: 'ronin',
  idle: 'Idle_Combat',
  // High guard, from Ralph's reference: hilt up beside the right side of the head, right hand at
  // the guard and left hand at the pommel, the blade level and pointing forward past the face.
  holds: { Katana: { idle: { at: [0.3, 0.21, 0.36], dir: [0.5, -0.04, 1], up: [0, 1, 0] }, off: [-0.17, 0, 0], wrap: true, poles: [[0.8, 0.4, -0.1], [-0.1, -0.8, 0.6]] } },
};

/** The Inquisitive: a long dark coat, a brimmed hat against the rain, and a curved blade. */
export const HERO_LOOK: Look = {
  outfit: 'ranger',
  pieces: ['pauldron', 'bracers', 'belts'],
  gear: ['wide_hat'],
  props: ['Katana'],
  cape: 0x1c3a46,
  leather: 0x2a1a12,
  sex: 'f',
  hair: 'Hair_BuzzedFemale',
  hairColor: 0x1a1414,
  skin: 0xe0b898,
  seed: 'inquisitive',
  idle: 'Idle_Combat',
};

/** Ves d'Cannith, artificer: goggles, a repeating crossbow, and House Cannith's orange. */
export const VES_LOOK: Look = {
  outfit: 'ranger',
  pieces: ['bracers', 'belts'],
  gear: ['goggles'],
  props: ['2H_Crossbow'],
  cape: 0x8a4a1a,
  leather: 0x5a3a1e,
  sex: 'f',
  hair: 'Hair_Buns',
  hairColor: 0xa8743c,
  skin: 0xf2d8c4,
  seed: 'ves',
  idle: 'Idle_Pistol',
};

/** Bulwark, a warforged juggernaut in brass-banded plating, with a warhammer. */
export const BULWARK_LOOK: Look = {
  outfit: 'ranger',
  pieces: ['pauldron', 'bracers', 'belts'],
  gear: ['warforged', 'cuirass', 'mantle'],
  noHead: true,
  metal: true,
  plate: 0x8a6a3a,
  leather: 0x6a4a2a,
  glow: 0x5ff0dc,
  props: ['Warhammer'],
  cape: 0x2a3a3a,
  scale: 1.22,
  sex: 'm',
  seed: 'bulwark',
  idle: 'Idle_Combat',
};

const CORPSE = 0x9aa494;

export const FOE_LOOKS: Record<EnemyKind, Look> = {
  construct: {
    outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['warforged', 'cuirass'], noHead: true, metal: true, plate: 0xc9a227,
    leather: 0x6a4a2a, glow: 0x5ff0dc, props: ['1H_Sword'], cape: 0x2a4a5a, sex: 'm', seed: 'construct', idle: 'Idle_Combat',
  },
  legionnaire: {
    outfit: 'ranger', pieces: ['hood', 'pauldron', 'bracers', 'belts'], gear: ['mask'], plate: 0x3a4440, glow: 0x3ee08f,
    props: ['1H_Sword'], cape: 0x1f6b45, leather: 0x1a1a1a, idle: 'Idle_Combat',
  },
  revenant: {
    outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'cuirass'], plate: 0x30363a, props: ['2H_Axe'],
    cape: 0x1f4a35, leather: 0x141414, skin: CORPSE, glow: 0x9aff6a, scale: 1.1, sex: 'm', idle: 'Zombie_Idle', tint: 0xa0b098, tintAmount: 0.3,
  },
  arcanist: {
    outfit: 'peasant', gear: ['circlet'], glow: 0x3ee08f, props: ['2H_Staff'], cape: 0x174a32, leather: 0x141414, skin: 0xd8dcd0, idle: 'Spellcast_Idle',
  },
  boneknight: {
    outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'cuirass', 'mantle', 'horns'], plate: 0xd8d0b8, props: ['2H_Sword'],
    cape: 0x1f6b45, leather: 0x141414, skin: CORPSE, glow: 0x3ee08f, scale: 1.38, sex: 'm', idle: 'Idle_Combat',
  },
};

/** Ichor colour by kind: living blood reads crimson, the Claw's dead bleed grave-green. */
export const ICHOR: Record<EnemyKind, number> = {
  construct: 0x5ff0dc,
  legionnaire: 0xd0463b,
  arcanist: 0xd0463b,
  revenant: 0x6aff8a,
  boneknight: 0x6aff8a,
};
