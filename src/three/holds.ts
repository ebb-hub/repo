import * as THREE from 'three';
import type { PropId } from './gear';

/**
 * How characters hold their weapons.
 *
 * The animation library has one idle for everyone, so on its own every weapon dangles from a
 * relaxed hand. A hold places the weapon in body space instead (a sword on the shoulder, a staff
 * planted upright, a rifle at the low ready), reaches the arm to it with two-bone IK, and puts the
 * second hand on two-handed weapons. During attacks the clip drives the arms and the weapon keeps
 * the grip it had, so swings and shots still read; ranged weapons switch to an aiming pose.
 */

/** A vector in body space: [right, up, forward], in metres for a human-sized figure. */
type V = [number, number, number];

interface Pose {
  /** Where the grip sits, relative to the upper chest. */
  at: V;
  /** Which way the prop points, and which way its secondary axis faces. */
  dir: V;
  up: V;
}

interface Hold {
  hand: 'r' | 'l';
  /** The prop's own pointing axis and secondary axis, in its local frame. */
  axis: V;
  side: V;
  idle: Pose;
  /** Used while a ranged shot plays. */
  aim?: Pose;
  /** Where the other hand goes, in the prop's local frame (two-handed weapons). */
  off?: V;
  /** Rides the forearm (a shield): only its facing is set, the arm is posed by `CARRY`. */
  strapped?: boolean;
}

const X: V = [1, 0, 0];
const Y: V = [0, 1, 0];
const Z: V = [0, 0, 1];

// Blades and hafts point along +X; their flat (or the axe head) faces +Y.
const blade = (idle: Pose, off?: V): Omit<Hold, 'hand'> => ({ axis: X, side: Y, idle, off });
// Guns and crossbows point along +Y with their top toward +Z.
const gun = (idle: Pose, aim: Pose, off?: V): Omit<Hold, 'hand'> => ({ axis: Y, side: Z, idle, aim, off });

const SHOULDER: Pose = { at: [0.19, 0.03, 0.1], dir: [-0.22, 0.42, -1], up: [0, 1, 0.3] };
const LOW_READY: Pose = { at: [0.24, -0.36, 0.16], dir: [0.12, 0.3, 1], up: [0, 1, 0] };

const HOLDS: Partial<Record<PropId, Omit<Hold, 'hand'>>> = {
  '1H_Sword': blade(SHOULDER),
  '1H_Axe': blade({ ...SHOULDER, up: [0, 1, 0] }),
  Mace: blade(SHOULDER),
  Rapier: blade(LOW_READY),
  Knife: blade(LOW_READY),
  Wakizashi: blade(LOW_READY),
  // A katana is held in both hands, blade raised before the body.
  Katana: blade({ at: [0.05, -0.28, 0.3], dir: [-0.2, 1, 0.25], up: [1, 0, 0] }, [-0.1, 0, 0]),
  // A greatsword stands before the body in both hands, blade up.
  '2H_Sword': blade({ at: [0.03, -0.3, 0.3], dir: [-0.18, 1, 0.1], up: [1, 0, 0] }, [-0.11, 0, 0]),
  '2H_Axe': { ...blade({ at: [0.17, 0.0, 0.14], dir: [-0.3, 0.5, -1], up: [0, 1, 0] }), off: undefined },
  Warhammer: blade({ at: [0.17, 0.0, 0.14], dir: [-0.3, 0.5, -1], up: [0, 1, 0] }),
  // Spears and staves stand upright at the side, butt toward the ground.
  Glaive: blade({ at: [0.3, -0.2, 0.16], dir: [0, 1, 0.07], up: [0, 0, 1] }),
  // A javelin rides upright at the side like a short spear until it is thrown.
  Javelin: blade({ at: [0.3, -0.2, 0.16], dir: [0, 1, 0.07], up: [0, 0, 1] }),
  '2H_Staff': blade({ at: [0.3, -0.16, 0.16], dir: [0.02, 1, 0.06], up: [0, 0, 1] }),
  '1H_Wand': blade({ at: [0.22, -0.3, 0.3], dir: [0.05, -0.3, 1], up: [0, 1, 0] }),
  // Long guns: carried across the body at the low ready, shouldered to shoot.
  Rifle: gun({ at: [0.16, -0.24, 0.2], dir: [-0.45, -0.2, 1], up: [-0.2, 1, 0] }, { at: [0.12, 0.1, 0.26], dir: [0, 0, 1], up: [0, 1, 0] }, [0, 0.36, 0.03]),
  '2H_Crossbow': gun({ at: [0.16, -0.24, 0.22], dir: [-0.45, -0.15, 1], up: [-0.2, 1, 0] }, { at: [0.12, 0.06, 0.3], dir: [0, 0, 1], up: [0, 1, 0] }, [0, 0.3, 0.02]),
  // Sidearms: muzzle down and forward, raised to shoot.
  Pistol: gun({ at: [0.22, -0.3, 0.28], dir: [0, -0.5, 1], up: [0, 1, 0] }, { at: [0.2, 0.08, 0.52], dir: [0, 0, 1], up: [0, 1, 0] }),
  '1H_Crossbow': gun({ at: [0.22, -0.3, 0.28], dir: [0, -0.45, 1], up: [0, 1, 0] }, { at: [0.2, 0.08, 0.5], dir: [0, 0, 1], up: [0, 1, 0] }),
};

// Off-hand weapons mirror the main hand.
const mirror = (p: Pose): Pose => ({ at: [-p.at[0], p.at[1], p.at[2]], dir: [-p.dir[0], p.dir[1], p.dir[2]], up: [-p.up[0], p.up[1], p.up[2]] });
const OFFHAND: Partial<Record<PropId, Omit<Hold, 'hand'>>> = {
  '1H_Sword_Offhand': blade(mirror(LOW_READY)),
  '1H_Axe_Offhand': blade(mirror(LOW_READY)),
  Knife_Offhand: blade(mirror(LOW_READY)),
  '1H_Crossbow_Offhand': { ...HOLDS['1H_Crossbow']!, idle: mirror(HOLDS['1H_Crossbow']!.idle), aim: mirror(HOLDS['1H_Crossbow']!.aim!) },
  Pistol_Offhand: { ...HOLDS.Pistol!, idle: mirror(HOLDS.Pistol!.idle), aim: mirror(HOLDS.Pistol!.aim!) },
  // A bow is held in the left hand: lowered and upright at rest, at full draw to shoot.
  Longbow: { axis: X, side: [0, 0, -1], idle: { at: [-0.26, -0.3, 0.2], dir: [0.15, 1, 0.25], up: [0, 0, 1] }, aim: { at: [-0.05, 0.12, 0.58], dir: [0.12, 1, 0], up: [0, 0, 1] } },
};
OFFHAND.Shortbow = OFFHAND.Longbow;

// Shields face out along +Y with their top toward -Z: carried before the body, face forward.
const SHIELD: Omit<Hold, 'hand'> = { axis: Y, side: [0, 0, -1], idle: { at: [0, 0, 0], dir: [-0.25, 0.05, 1], up: [0, 1, 0] }, strapped: true };
for (const id of ['Badge_Shield', 'Round_Shield', 'Spike_Shield', 'Rectangle_Shield', 'Barbarian_Round_Shield'] as const) OFFHAND[id] = SHIELD;

/** Where the free hand goes with a book or a shield, so it sits before the body instead of dangling. */
const CARRY: Partial<Record<PropId, V>> = {
  Spellbook: [-0.2, -0.26, 0.26],
  Spellbook_open: [-0.12, -0.2, 0.32],
  Badge_Shield: [-0.22, -0.22, 0.26],
  Round_Shield: [-0.22, -0.22, 0.26],
  Spike_Shield: [-0.22, -0.22, 0.26],
  Rectangle_Shield: [-0.22, -0.22, 0.26],
  Barbarian_Round_Shield: [-0.22, -0.22, 0.26],
};

/** Clips where the hold takes over the arms. Anything else is an action the clip should drive. */
const REST = /^(Idle|Idle_Pistol|Idle_Combat|Idle_Shield|Walking_A|Running_A|Crouch)$/;
const SHOOT = /^(Ranged_Shoot|1H_Ranged_Shoot|2H_Ranged_Shoot)$/;
const SWING = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2));
/** The left fist's turn from a blade held in it (see the off-hand mount in gear.ts). */
const OFF_FIST = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
/** The draw hand on a bow, near the cheek. */
const DRAW: V = [0.05, 0.14, 0.12];

export interface Arm {
  upper: THREE.Object3D;
  lower: THREE.Object3D;
  hand: THREE.Object3D;
  side: 1 | -1;
}

const v = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const tq = new THREE.Quaternion();
const tq2 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const m2 = new THREE.Matrix4();

function basis(axis: V, side: V, out: THREE.Matrix4): THREE.Matrix4 {
  const a = new THREE.Vector3(...axis).normalize();
  const s = new THREE.Vector3(...side);
  s.addScaledVector(a, -s.dot(a)).normalize();
  const c = new THREE.Vector3().crossVectors(a, s);
  return out.makeBasis(a, s, c);
}

/** Rotates a bone in world space by q, with weight w. */
/** Turns a bone toward world orientation q, with weight w. */
function setWorld(bone: THREE.Object3D, q: THREE.Quaternion, w: number): void {
  if (w <= 0) return;
  bone.getWorldQuaternion(tq);
  tq.slerp(q, w);
  bone.parent!.getWorldQuaternion(tq2);
  bone.quaternion.copy(tq2.invert().multiply(tq));
  bone.updateWorldMatrix(false, true);
}

function rotateWorld(bone: THREE.Object3D, q: THREE.Quaternion, w: number): void {
  if (w <= 0) return;
  const parent = bone.parent!;
  parent.getWorldQuaternion(tq2);
  bone.getWorldQuaternion(tq);
  const target = q.clone().multiply(tq);
  tq.slerp(target, w);
  bone.quaternion.copy(tq2.invert().multiply(tq));
  bone.updateWorldMatrix(false, true);
}

/** Two-bone IK: swings the upper arm and forearm so the wrist reaches `target`, elbow toward `pole`. */
export function reach(arm: Arm, target: THREE.Vector3, pole: THREE.Vector3, w: number): void {
  const S = arm.upper.getWorldPosition(new THREE.Vector3());
  const E = arm.lower.getWorldPosition(new THREE.Vector3());
  const W = arm.hand.getWorldPosition(new THREE.Vector3());
  const a = S.distanceTo(E);
  const b = E.distanceTo(W);
  const toT = v.subVectors(target, S);
  const d = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-4, a + b - 1e-4);
  const dir = toT.normalize();
  const x = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  const p = v2.subVectors(pole, S);
  p.addScaledVector(dir, -p.dot(dir));
  if (p.lengthSq() < 1e-8) p.subVectors(E, S).addScaledVector(dir, -v3.subVectors(E, S).dot(dir));
  p.normalize();
  const elbow = S.clone().addScaledVector(dir, x).addScaledVector(p, h);
  rotateWorld(arm.upper, tq.setFromUnitVectors(E.clone().sub(S).normalize(), elbow.clone().sub(S).normalize()).clone(), w);
  const E2 = arm.lower.getWorldPosition(new THREE.Vector3());
  const W2 = arm.hand.getWorldPosition(new THREE.Vector3());
  rotateWorld(arm.lower, tq.setFromUnitVectors(W2.sub(E2).normalize(), target.clone().sub(E2).normalize()).clone(), w);
}

/** A figure's own take on a hold (see `Look.holds`). */
export interface HoldCustom {
  idle?: { at: V; dir: V; up: V };
  off?: V;
  /**
   * Turns the hands to the grip instead of turning the weapon in the hand, so the handle lies
   * across the palm in a closed fist (both fists, on a two-handed weapon).
   */
  wrap?: boolean;
  /** Which way each elbow points at rest, in body space: the main hand's, then the other's. */
  poles?: [V, V];
}

export interface Holds {
  /** Call after every mixer update. `clip` is the clip playing now. */
  apply(clip: string, dt: number): void;
}

/** Sets up the holds for a figure's props. Returns null when nothing needs holding. */
export function makeHolds(
  body: THREE.Object3D,
  bones: Map<string, THREE.Object3D>,
  props: { id: PropId; obj: THREE.Object3D }[],
  /** Per-figure changes to a weapon's hold: its resting pose, and where the second hand grips it. */
  custom?: Partial<Record<PropId, HoldCustom>>,
): Holds | null {
  const arm = (s: 'r' | 'l'): Arm | null => {
    const upper = bones.get(`upperarm_${s}`), lower = bones.get(`lowerarm_${s}`), hand = bones.get(`hand_${s}`);
    return upper && lower && hand ? { upper, lower, hand, side: s === 'r' ? 1 : -1 } : null;
  };
  const arms = { r: arm('r'), l: arm('l') };
  const chest = bones.get('spine_03');
  if (!arms.r || !arms.l || !chest) return null;

  // Finger bones, main hand to off hand, for closing the second fist on a wrapped grip.
  const fingers: [THREE.Object3D, THREE.Object3D][] = [];
  for (const [name, bone] of bones) {
    const m = /^(index|middle|ring|pinky|thumb)_0[1-3]_r$/.exec(name);
    const twin = m && bones.get(name.replace(/_r$/, '_l'));
    if (m && twin) fingers.push([bone, twin]);
  }
  type Held = { hold: Hold; obj: THREE.Object3D; rel: THREE.Quaternion | null; local: THREE.Matrix4; wrap?: boolean; poles?: [V, V]; mount: THREE.Quaternion };
  const held: Held[] = [];
  let carry: V | null = null;
  for (const { id, obj } of props) {
    const main = HOLDS[id];
    const off = OFFHAND[id];
    const mount = obj.quaternion.clone();
    const c = custom?.[id];
    if (main) held.push({ hold: { ...main, idle: c?.idle ?? main.idle, off: c?.off ?? main.off, hand: 'r' }, obj, rel: null, local: basis(main.axis, main.side, new THREE.Matrix4()), wrap: c?.wrap, poles: c?.poles, mount });
    else if (off) held.push({ hold: { ...off, hand: 'l' }, obj, rel: null, local: basis(off.axis, off.side, new THREE.Matrix4()), mount });
    if (CARRY[id]) carry = CARRY[id]!;
  }
  if (!held.length && !carry) return null;
  // A two-handed weapon takes the free hand; a hand already holding something keeps it.
  const busy = new Set(held.filter((h) => !h.hold.strapped).map((h) => h.hold.hand));

  // Body space follows the figure's facing; sizes follow the arm (about 0.55 m on a human).
  const armLen = (a: Arm) => a.upper.getWorldPosition(v).distanceTo(a.lower.getWorldPosition(v2)) + a.lower.getWorldPosition(v).distanceTo(a.hand.getWorldPosition(v2));
  let unit = 1;
  const facing = new THREE.Quaternion();
  // The rig faces +Z with its right hand toward -X.
  const toWorld = (p: V, out: THREE.Vector3): THREE.Vector3 => out.set(-p[0], p[1], p[2]).multiplyScalar(unit).applyQuaternion(facing);
  const palm = (a: Arm, out: THREE.Vector3): THREE.Vector3 => a.hand.localToWorld(out.set(0, 0.085, 0.015)).sub(a.hand.getWorldPosition(new THREE.Vector3()));

  let weight = 0;
  return {
    apply(clip, dt) {
      body.updateWorldMatrix(true, true);
      body.getWorldQuaternion(facing);
      unit = armLen(arms.r!) / 0.55;
      const rest = REST.test(clip);
      const shoot = SHOOT.test(clip);
      const goal = rest ? 1 : 0;
      weight = dt <= 0 ? goal : weight + (goal - weight) * (1 - Math.exp(-dt * 10));
      const base = chest.getWorldPosition(new THREE.Vector3());
      const k = dt <= 0 ? 1 : 1 - Math.exp(-dt * 14);

      if (carry && !busy.has('l')) {
        const a = arms.l!;
        const pole = a.upper.getWorldPosition(new THREE.Vector3()).add(toWorld([-0.6, -0.6, -0.4], v2));
        reach(a, base.clone().add(toWorld(carry, v)).sub(palm(a, new THREE.Vector3())), pole, weight);
      }
      for (const h of held) {
        const a = arms[h.hold.hand]!;
        const pose = shoot && h.hold.aim ? h.hold.aim : rest ? h.hold.idle : null;
        const w = shoot && h.hold.aim ? 1 : weight;
        if (pose && w > 0.001) {
          const want = basis(pose.dir, pose.up, m1);
          // World orientation = facing * (want * local^-1); relative to the hand = hand^-1 * world.
          const worldQ = new THREE.Quaternion().setFromRotationMatrix(m2.copy(want).multiply(m1.copy(h.local).invert()));
          worldQ.premultiply(facing);
          // Reach the grip to its spot, then aim the prop.
          if (!h.hold.strapped) {
            const target = base.clone().add(toWorld(pose.at, v));
            const poleDir: V = h.poles && pose === h.hold.idle ? h.poles[0] : [0.5 * a.side, -0.7, -0.5];
            const pole = a.upper.getWorldPosition(new THREE.Vector3()).add(toWorld(poleDir, v2));
            // A wrapped grip turns the fist to the weapon first, so the reach lands the handle in the palm.
            const fist = h.wrap ? worldQ.clone().multiply(h.mount.clone().invert()) : null;
            for (let i = 0; i < (fist ? 2 : 1); i++) {
              if (fist) setWorld(a.hand, fist, w);
              const gripOffset = h.obj.getWorldPosition(new THREE.Vector3()).sub(a.hand.getWorldPosition(v2));
              reach(a, target.clone().sub(gripOffset), pole, w);
            }
            if (fist) setWorld(a.hand, fist, w);
          }
          if (h.wrap) worldQ.copy(h.obj.parent!.getWorldQuaternion(new THREE.Quaternion()).multiply(h.mount));
          h.obj.parent!.getWorldQuaternion(tq);
          const rel = tq.invert().multiply(worldQ);
          if (!h.rel) h.rel = rel.clone();
          else h.rel.slerp(rel, shoot || w > 0.98 ? 1 : k * Math.max(w, 0.2));
        }
        else if (h.rel && !h.hold.strapped && h.hold.axis === X && h.hold.hand === 'r' && !shoot) {
          // Swings: the blade runs through the fist, square to the forearm.
          h.rel.slerp(h.wrap ? h.mount : SWING, dt <= 0 ? 1 : 1 - Math.exp(-dt * 18));
        }
        if (h.rel) {
          h.obj.quaternion.copy(h.rel);
          h.obj.updateWorldMatrix(false, true);
        }
        // The second hand stays on a two-handed weapon through every clip.
        if (h.hold.off) {
          const other = arms[h.hold.hand === 'r' ? 'l' : 'r']!;
          if (!busy.has(other.side === 1 ? 'r' : 'l')) {
            const grip = h.obj.localToWorld(new THREE.Vector3(...h.hold.off));
            const poleDir: V = h.poles && rest ? h.poles[1] : [0.6 * other.side, -0.6, -0.4];
            const pole = other.upper.getWorldPosition(new THREE.Vector3()).add(toWorld(poleDir, v2));
            // A wrapped grip closes this fist round the handle too, facing the same way as the first.
            const fist = h.wrap ? h.obj.getWorldQuaternion(new THREE.Quaternion()).multiply(OFF_FIST) : null;
            // Twice: the palm sits off the wrist, and that offset turns as the arm moves.
            for (let i = 0; i < 2; i++) {
              if (fist) {
              setWorld(other.hand, fist, 1);
              // The clip may leave this hand open: curl its fingers like the hand already gripping.
              for (const [from, to] of fingers) to.quaternion.copy(from.quaternion);
              other.hand.updateWorldMatrix(false, true);
            }
              reach(other, grip.clone().sub(palm(other, new THREE.Vector3())), pole, 1);
            }
            if (fist) {
              setWorld(other.hand, fist, 1);
              // The clip may leave this hand open: curl its fingers like the hand already gripping.
              for (const [from, to] of fingers) to.quaternion.copy(from.quaternion);
              other.hand.updateWorldMatrix(false, true);
            }
          }
        }
        // A drawn bow: the free hand pulls the string to the cheek.
        if (shoot && h.hold.aim && h.hold.hand === 'l' && !busy.has('r')) {
          const pole = arms.r!.upper.getWorldPosition(new THREE.Vector3()).add(toWorld([0.6, 0.1, -0.8], v2));
          reach(arms.r!, base.clone().add(toWorld(DRAW, v)).sub(palm(arms.r!, new THREE.Vector3())), pole, 1);
        }
      }
    },
  };
}
