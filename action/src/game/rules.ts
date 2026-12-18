/**
 * Pure combat rules: windows, posture, rally, combo ranks and the attack tables.
 * Nothing here touches Three.js, so the numbers can be unit tested and tuned in one place.
 */

/** Seconds before a hit lands in which pressing guard counts as a perfect deflect. */
export const DEFLECT_WINDOW = 0.2;
/** Seconds after a dodge starts in which an attack that would have landed counts as a perfect dodge. */
export const PERFECT_DODGE_WINDOW = 0.22;
/** Dodge invulnerability, from the start of the dodge. */
export const DODGE_IFRAMES: [number, number] = [0.0, 0.32];
/** Seconds of rally: lost health that can be won back by striking. */
export const RALLY_TIME = 3.2;
/** Share of damage dealt that comes back as health while rally lasts. */
export const RALLY_RATE = 0.6;
/** Seconds without a hit before the combo counter drops. */
export const COMBO_TIMEOUT = 3;
/** Seconds between revolver shots while fanning the hammer. */
const GUN_FAN_GAP = 0.11;

export type Defence = 'deflect' | 'block' | 'guardbreak' | 'dodged' | 'perfect-dodge' | 'hit';

export interface DefenceState {
  /** Seconds since guard was pressed (Infinity if never). */
  sinceGuardPress: number;
  guarding: boolean;
  /** Seconds since the current dodge started, or null when not dodging. */
  dodgeAge: number | null;
  /** True while the defender's own posture is broken. */
  staggered: boolean;
}

/**
 * How an incoming attack resolves against the hero. Perilous attacks ignore guard and deflect:
 * they must be dodged. A deflect needs the guard pressed just before impact, so holding guard
 * forever only blocks, and blocking fills the hero's own posture.
 */
/** The parry timing a stance gives; without one, the plain deflect window. */
export type ParryTiming = Pick<Stance, 'parryWindow' | 'perfectWindow' | 'parryPeril'>;
const PLAIN: ParryTiming = { parryWindow: DEFLECT_WINDOW, perfectWindow: 0.08, parryPeril: false };

export function resolveDefence(s: DefenceState, perilous: boolean, stance: ParryTiming = PLAIN): Defence {
  if (s.dodgeAge !== null && s.dodgeAge >= DODGE_IFRAMES[0] && s.dodgeAge <= DODGE_IFRAMES[1]) {
    return s.dodgeAge <= PERFECT_DODGE_WINDOW ? 'perfect-dodge' : 'dodged';
  }
  if (s.staggered) return 'hit';
  // Mirror stance can turn even a perilous blow, but only with a perfect parry.
  if (perilous && stance.parryPeril && s.sinceGuardPress <= stance.perfectWindow) return 'deflect';
  if (perilous) return s.guarding ? 'guardbreak' : 'hit';
  if (s.sinceGuardPress <= stance.parryWindow) return 'deflect';
  if (s.guarding) return 'block';
  return 'hit';
}

/** Posture recovers faster at high health, as a wounded fighter struggles to steady themselves. */
export function postureRegen(hpFrac: number, max: number, guarding: boolean): number {
  const base = max * 0.12 * (0.35 + 0.65 * hpFrac);
  return guarding ? base * 1.6 : base;
}

/** Health won back by a hit during rally, capped by what is still recoverable. */
export function rallyGain(damageDealt: number, rallyPool: number): number {
  return Math.min(rallyPool, damageDealt * RALLY_RATE);
}

export interface Rank {
  name: string;
  level: number;
}

/** Combo ranks, in the slang of Sharn's jazz clubs. */
export const RANKS: [number, string][] = [
  [5, 'Snappy'],
  [10, 'Swell'],
  [18, 'Ritzy'],
  [28, "The Bee's Knees"],
  [40, "The Cat's Pajamas"],
];

export function comboRank(count: number): Rank | null {
  let out: Rank | null = null;
  RANKS.forEach(([n, name], level) => {
    if (count >= n) out = { name, level };
  });
  return out;
}

// ------------------------------------------------------------ parrying

/** Seconds after a parry in which the next one adds to the parry chain. */
export const PARRY_CHAIN_TIME = 2.5;

/** A parry timed this close to the blow is perfect: the Ronin cuts back on his own. */
export function isPerfectParry(sinceGuardPress: number, stance: Stance): boolean {
  return sinceGuardPress <= stance.perfectWindow;
}

/**
 * Posture a parry does to the attacker. Each parry in an unbroken chain hits harder, up to
 * double, so a fighter who keeps turning blows aside breaks a guard fast.
 */
export function parryPosture(attackPosture: number, chain: number, perfect: boolean, stance: Stance): number {
  const base = attackPosture * 1.1 + 8;
  const chainMul = 1 + 0.25 * Math.min(Math.max(chain - 1, 0), 4);
  return base * chainMul * stance.parryPosture * (perfect ? 1.25 : 1);
}

// ------------------------------------------------------------ stances

export type StanceId = 'anvil' | 'mirror' | 'tempest';

/**
 * Three ways to hold the blade, swapped at will. Each changes the sword and the revolver:
 * Anvil hits hard and breaks guards, Mirror lives on parries, Tempest sweeps crowds.
 */
export interface Stance {
  id: StanceId;
  name: string;
  /** One line for the HUD and the tutorial. */
  blurb: string;
  color: number;
  /** Multipliers on the light string. */
  light: { speed: number; damage: number; posture: number; arc: number; range: number };
  /** Seconds of holding for a full heavy charge. */
  charge: number;
  /** Multiplier on the posture the hero's own blocks cost him. */
  blockCost: number;
  parryWindow: number;
  perfectWindow: number;
  parryPosture: number;
  /** A perfect parry turns perilous attacks too. */
  parryPeril: boolean;
  /** How far a swing glides to reach the next foe. */
  glide: number;
  gun: { damage: number; posture: number; fanGap: number; ricochet: boolean };
}

export const STANCES: Stance[] = [
  {
    id: 'anvil',
    name: 'Anvil',
    blurb: 'Slow, crushing cuts and fast heavy charges. The revolver fires slugs that rock posture.',
    color: 0xffa040,
    light: { speed: 0.85, damage: 1.3, posture: 1.6, arc: 1, range: 1 },
    charge: 0.42,
    blockCost: 0.5,
    parryWindow: 0.16,
    perfectWindow: 0.07,
    parryPosture: 1.2,
    parryPeril: false,
    glide: 6,
    gun: { damage: 1.6, posture: 2.2, fanGap: 0.22, ricochet: false },
  },
  {
    id: 'mirror',
    name: 'Mirror',
    blurb: 'A wide parry window, and a perfect parry turns even red attacks and cuts back on its own.',
    color: 0x5ff0dc,
    light: { speed: 1, damage: 1, posture: 1, arc: 1, range: 1 },
    charge: 0.7,
    blockCost: 1,
    parryWindow: 0.28,
    perfectWindow: 0.12,
    parryPosture: 1.3,
    parryPeril: true,
    glide: 6,
    gun: { damage: 1, posture: 1, fanGap: GUN_FAN_GAP, ricochet: false },
  },
  {
    id: 'tempest',
    name: 'Tempest',
    blurb: 'Quick, wide sweeps that glide across the field. Fanned shots ricochet to a second foe.',
    color: 0xb48cff,
    light: { speed: 1.25, damage: 0.85, posture: 0.8, arc: 1.6, range: 1.25 },
    charge: 0.7,
    blockCost: 1.2,
    parryWindow: 0.18,
    perfectWindow: 0.07,
    parryPosture: 1,
    parryPeril: false,
    glide: 10,
    gun: { damage: 0.8, posture: 0.8, fanGap: 0.07, ricochet: true },
  },
];

/** An attack as the given stance throws it. */
export function stanced(a: AttackDef, s: Stance): AttackDef {
  const l = s.light;
  if (a.heavy && a.id === 'heavy') return a;
  return {
    ...a,
    speed: a.speed * l.speed,
    windup: a.windup / l.speed,
    active: a.active / l.speed,
    recover: a.recover / l.speed,
    damage: a.damage * l.damage,
    posture: a.posture * l.posture,
    arc: Math.min(Math.PI, a.arc * l.arc),
    range: a.range * l.range,
  };
}

// ------------------------------------------------------------ freeflow

/** Combo hits that charge one Takedown. */
export const TAKEDOWN_COMBO = 8;

/** Cross-class combos: a primed status on a target turns the next hero strike into something bigger. */
export type Combo = 'shatter' | 'crush' | null;
export function crossCombo(target: { brittle: number; staggered: number }, heavy: boolean): Combo {
  if (target.brittle > 0) return 'shatter';
  if (target.staggered > 0 && heavy) return 'crush';
  return null;
}

export interface AttackDef {
  id: string;
  clip: string;
  /** Clip playback rate. */
  speed: number;
  /** Seconds from start to the first frame that can hit. */
  windup: number;
  /** Seconds the hit check stays open. */
  active: number;
  /** Seconds after the active window before the next action. */
  recover: number;
  damage: number;
  posture: number;
  range: number;
  /** Half-angle of the hit cone, radians. */
  arc: number;
  /** Distance travelled forward through windup and active. */
  lunge: number;
  knockback?: number;
  perilous?: boolean;
  /** Can't be interrupted by hits. */
  hyper?: boolean;
  /** Spins the body one full turn through the active window and hits all round. */
  spin?: boolean;
  heavy?: boolean;
  /** Ranged: fires a projectile at the end of the windup instead of a melee check. */
  projectile?: 'necrotic' | 'bolt' | 'frost';
}

const A = (d: AttackDef) => d;

/** The hero's light string: four strikes, the last a spinning cut. */
export const HERO_LIGHT: AttackDef[] = [
  A({ id: 'l1', clip: '1H_Melee_Attack_Chop', speed: 1.15, windup: 0.14, active: 0.1, recover: 0.26, damage: 9, posture: 9, range: 1.25, arc: 1.1, lunge: 0.35 }),
  A({ id: 'l2', clip: '1H_Melee_Attack_Stab', speed: 1.15, windup: 0.17, active: 0.1, recover: 0.28, damage: 10, posture: 10, range: 1.35, arc: 0.8, lunge: 0.45 }),
  A({ id: 'l3', clip: '2H_Melee_Attack_Slice', speed: 2.0, windup: 0.3, active: 0.12, recover: 0.3, damage: 13, posture: 13, range: 1.35, arc: 1.3, lunge: 0.4 }),
  A({ id: 'l4', clip: '2H_Melee_Attack_Slice', speed: 1.7, windup: 0.32, active: 0.26, recover: 0.45, damage: 18, posture: 18, range: 1.5, arc: Math.PI, lunge: 0.3, spin: true, knockback: 2.2, heavy: true }),
];
export const HERO_HEAVY = A({ id: 'heavy', clip: '2H_Melee_Attack_Slice', speed: 1.5, windup: 0.18, active: 0.14, recover: 0.42, damage: 22, posture: 30, range: 1.5, arc: 1.2, lunge: 0.6, knockback: 2.8, heavy: true });
export const HERO_RIPOSTE = A({ id: 'riposte', clip: '1H_Melee_Attack_Stab', speed: 1.4, windup: 0.12, active: 0.1, recover: 0.25, damage: 14, posture: 30, range: 1.5, arc: 1.0, lunge: 0.8 });
/** The draw cut: the blade leaves the scabbard already cutting. Fast, wide, and hard on posture. */
export const HERO_IAI = A({ id: 'iai', clip: '2H_Melee_Attack_Slice', speed: 2.2, windup: 0.11, active: 0.12, recover: 0.3, damage: 15, posture: 18, range: 1.6, arc: 1.6, lunge: 0.9 });
export const HERO_DASH_STRIKE = A({ id: 'dash', clip: '1H_Melee_Attack_Chop', speed: 1.3, windup: 0.1, active: 0.12, recover: 0.3, damage: 11, posture: 12, range: 1.4, arc: 1.2, lunge: 1.2 });

export type EnemyKind = 'legionnaire' | 'revenant' | 'arcanist' | 'boneknight' | 'construct';

export interface EnemyDef {
  name: string;
  hp: number;
  posture: number;
  speed: number;
  radius: number;
  /** Chance to guard a hero strike while not staggered. */
  guard: number;
  /** Attack strings: each is a list of attacks thrown back to back. */
  strings: AttackDef[][];
  /** Preferred fighting distance. */
  reach: number;
  ranged?: boolean;
  boss?: boolean;
}

export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  /** A House Cannith sparring construct for the tutorial: slow, clear swings that barely hurt. */
  construct: {
    name: 'Sparring Construct',
    hp: 90,
    posture: 50,
    speed: 1.8,
    radius: 0.34,
    guard: 0,
    reach: 1.2,
    strings: [
      [A({ id: 'cs1', clip: '1H_Melee_Attack_Chop', speed: 0.6, windup: 0.6, active: 0.1, recover: 0.6, damage: 4, posture: 12, range: 1.3, arc: 0.9, lunge: 0.3 })],
      [A({ id: 'csP', clip: '2H_Melee_Attack_Slice', speed: 0.75, windup: 1.0, active: 0.14, recover: 0.7, damage: 6, posture: 0, range: 1.5, arc: 1.4, lunge: 0.5, perilous: true, hyper: true })],
    ],
  },
  legionnaire: {
    name: 'Claw Legionnaire',
    hp: 60,
    posture: 55,
    speed: 2.4,
    radius: 0.32,
    guard: 0.3,
    reach: 1.2,
    strings: [
      [A({ id: 'lg1', clip: '1H_Melee_Attack_Chop', speed: 0.75, windup: 0.42, active: 0.1, recover: 0.45, damage: 12, posture: 14, range: 1.3, arc: 0.9, lunge: 0.4 })],
      [
        A({ id: 'lg1', clip: '1H_Melee_Attack_Chop', speed: 0.8, windup: 0.4, active: 0.1, recover: 0.12, damage: 10, posture: 12, range: 1.3, arc: 0.9, lunge: 0.4 }),
        A({ id: 'lg2', clip: '1H_Melee_Attack_Stab', speed: 0.85, windup: 0.3, active: 0.1, recover: 0.55, damage: 12, posture: 14, range: 1.4, arc: 0.7, lunge: 0.5 }),
      ],
      [A({ id: 'lgP', clip: '2H_Melee_Attack_Slice', speed: 0.9, windup: 0.85, active: 0.14, recover: 0.6, damage: 22, posture: 0, range: 1.5, arc: 1.4, lunge: 0.8, perilous: true, hyper: true })],
    ],
  },
  revenant: {
    name: 'Karrnathi Revenant',
    hp: 95,
    posture: 90,
    speed: 1.5,
    radius: 0.38,
    guard: 0.12,
    reach: 1.4,
    strings: [
      [A({ id: 'rv1', clip: 'Zombie_Attack', speed: 1.0, windup: 0.75, active: 0.18, recover: 0.6, damage: 18, posture: 22, range: 1.5, arc: 1.2, lunge: 0.5, hyper: true })],
      [A({ id: 'rvP', clip: '2H_Melee_Attack_Slice', speed: 0.75, windup: 1.0, active: 0.18, recover: 0.8, damage: 30, posture: 0, range: 1.8, arc: Math.PI, lunge: 0.2, perilous: true, hyper: true, spin: true, knockback: 3 })],
    ],
  },
  arcanist: {
    name: 'Claw Arcanist',
    hp: 40,
    posture: 35,
    speed: 2.2,
    radius: 0.3,
    guard: 0,
    reach: 7,
    ranged: true,
    strings: [[A({ id: 'arc1', clip: 'Spellcast_Shoot', speed: 0.7, windup: 0.6, active: 0.05, recover: 0.8, damage: 12, posture: 16, range: 12, arc: 0.4, lunge: 0, projectile: 'necrotic' })]],
  },
  boneknight: {
    name: 'Varrus, Bone Knight of the Claw',
    hp: 520,
    posture: 160,
    speed: 2.6,
    radius: 0.5,
    guard: 0.4,
    reach: 1.7,
    boss: true,
    strings: [
      [
        A({ id: 'bk1', clip: '1H_Melee_Attack_Chop', speed: 0.7, windup: 0.4, active: 0.12, recover: 0.08, damage: 16, posture: 18, range: 1.8, arc: 1.0, lunge: 0.6, hyper: true }),
        A({ id: 'bk2', clip: '1H_Melee_Attack_Stab', speed: 0.8, windup: 0.3, active: 0.12, recover: 0.08, damage: 16, posture: 18, range: 1.9, arc: 0.8, lunge: 0.7, hyper: true }),
        A({ id: 'bk3', clip: '2H_Melee_Attack_Slice', speed: 1.1, windup: 0.55, active: 0.16, recover: 0.75, damage: 24, posture: 26, range: 2.0, arc: 1.3, lunge: 0.7, hyper: true, knockback: 2 }),
      ],
      [A({ id: 'bkP', clip: '2H_Melee_Attack_Slice', speed: 0.7, windup: 1.05, active: 0.2, recover: 0.9, damage: 36, posture: 0, range: 2.4, arc: Math.PI, lunge: 0.3, perilous: true, hyper: true, spin: true, knockback: 3.5 })],
      [
        A({ id: 'bkT', clip: '1H_Melee_Attack_Stab', speed: 0.55, windup: 0.75, active: 0.14, recover: 0.2, damage: 20, posture: 24, range: 3.2, arc: 0.5, lunge: 2.6, hyper: true }),
        A({ id: 'bkP2', clip: '2H_Melee_Attack_Slice', speed: 0.8, windup: 0.8, active: 0.16, recover: 0.9, damage: 32, posture: 0, range: 2.2, arc: 1.4, lunge: 0.9, perilous: true, hyper: true }),
      ],
    ],
  },
};

export interface Wave {
  title: string;
  subtitle: string;
  spawn: EnemyKind[];
}

export const WAVES: Wave[] = [
  { title: 'I · The Claw Descends', subtitle: 'Emerald Claw legionnaires drop onto the terrace', spawn: ['legionnaire', 'legionnaire', 'legionnaire'] },
  { title: 'II · Necromantic Fire', subtitle: 'Arcanists cover the line with grave-bolts', spawn: ['legionnaire', 'legionnaire', 'arcanist', 'legionnaire', 'arcanist'] },
  { title: 'III · The Dead of Karrnath', subtitle: 'Revenants that do not flinch', spawn: ['revenant', 'legionnaire', 'revenant', 'arcanist', 'legionnaire'] },
  { title: 'IV · Varrus', subtitle: 'A Bone Knight of the Emerald Claw', spawn: ['boneknight'] },
];

// ------------------------------------------------------------ the quickdraw


/**
 * The Ronin's revolver. Six dragonshard chambers that recharge on their own while the gun is
 * holstered, and one at once on every perfect deflect, so the sword feeds the gun.
 */
export const GUN = {
  chambers: 6,
  /** Seconds to recharge one chamber while the gun is holstered. */
  recharge: 1.5,
  /** Seconds from the press to the first shot: hand off the hilt, gun out of the holster. */
  draw: 0.09,
  /** Seconds between shots while fanning the hammer (fire held). */
  fanGap: GUN_FAN_GAP,
  /** Seconds the arm stays up after the last shot, then the time to holster. */
  hold: 0.22,
  holster: 0.14,
  range: 16,
  damage: 7,
  posture: 9,
};

export type ShotKind = 'snap' | 'deadcalm' | 'plain';

export interface ShotTarget {
  /** In the windup of an attack (not yet striking). */
  windingUp: boolean;
  perilous: boolean;
  boss: boolean;
}

export interface ShotResult {
  kind: ShotKind;
  damage: number;
  posture: number;
  /** The shot stops the attack being wound up. */
  interrupts: boolean;
}

/**
 * What one revolver shot does. A shot into the windup of a perilous attack is a Snap Shot: it
 * stops the attack cold and staggers the attacker's posture, so a perilous attack has two answers,
 * dodge or draw. Shots fired in the slow time after a perfect dodge or deflect are Dead Calm shots,
 * which hit far harder. Fanned shots after the first do less.
 */
export function resolveShot(t: ShotTarget, deadCalm: boolean, fanned: boolean): ShotResult {
  let damage = GUN.damage * (fanned ? 0.65 : 1);
  let posture = GUN.posture * (fanned ? 0.6 : 1);
  let kind: ShotKind = 'plain';
  let interrupts = false;
  if (t.windingUp && t.perilous) {
    kind = 'snap';
    interrupts = true;
    posture += t.boss ? 30 : 45;
  } else if (t.windingUp) {
    posture *= 1.5;
  }
  if (deadCalm) {
    if (kind === 'plain') kind = 'deadcalm';
    damage *= 2.5;
    posture *= 1.8;
  }
  return { kind, damage, posture, interrupts };
}

/** Chambers after `dt` seconds holstered, with the recharge timer carried over. */
export function rechargeChambers(chambers: number, timer: number, dt: number): { chambers: number; timer: number } {
  if (chambers >= GUN.chambers) return { chambers: GUN.chambers, timer: 0 };
  let t = timer + dt;
  let c = chambers;
  while (t >= GUN.recharge && c < GUN.chambers) {
    t -= GUN.recharge;
    c++;
  }
  return { chambers: c, timer: c >= GUN.chambers ? 0 : t };
}
