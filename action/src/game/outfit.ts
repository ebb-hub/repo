import * as THREE from 'three';
import type { Figure } from '../../../src/three/assets';
import { buildProp } from '../../../src/three/gear';
import { addOutlines } from '../../../src/three/toon';

/**
 * The Ronin of Sharn's outfit, modelled in code on top of the shared animated body.
 *
 * Part samurai, part frontier gunhand, part inquisitive: a wide flat-brimmed hat with an ember
 * band, a buckled leather face guard under a tall collar, a double-breasted duster whose long
 * tails are lined in ember orange, banded brass on the shoulders, and a magewright revolver
 * holstered on the left hip, its cylinder set with dragonshard chips.
 *
 * Everything is built in metres around the body's rest pose, measured from the body's own
 * vertices so the pieces sit on the surface, then handed to the bones that carry them. The duster
 * tails are the exception: they are bent every frame, following the thighs and flaring behind
 * the hero as he runs and dodges.
 */

const BROWN = 0x553019;
const BROWN_DARK = 0x3a2216;
const EMBER = 0xd8541e;
const FELT = 0x4a2e1a;

const mats: Record<string, THREE.MeshStandardMaterial> = {
  duster: new THREE.MeshStandardMaterial({ color: BROWN, roughness: 0.9, side: THREE.FrontSide }),
  lining: new THREE.MeshStandardMaterial({ color: EMBER, roughness: 0.75, side: THREE.BackSide }),
  leather: new THREE.MeshStandardMaterial({ color: BROWN_DARK, roughness: 0.7 }),
  felt: new THREE.MeshStandardMaterial({ color: FELT, roughness: 0.92 }),
  ember: new THREE.MeshStandardMaterial({ color: EMBER, roughness: 0.6 }),
  brass: new THREE.MeshStandardMaterial({ color: 0xc8963e, metalness: 0.95, roughness: 0.3 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.95, roughness: 0.28 }),
  gunmetal: new THREE.MeshStandardMaterial({ color: 0x3a3e46, metalness: 0.9, roughness: 0.35 }),
  grip: new THREE.MeshStandardMaterial({ color: 0x5a2a16, roughness: 0.55 }),
  shard: new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a1e, emissiveIntensity: 2.4, roughness: 0.2 }),
};

export interface Outfit {
  /** Bends the duster tails. Call after the figure's mixer has posed the bones. */
  update(dt: number): void;
  /** The revolver, a child of the figure's root. Placed each frame by `placeGun`. */
  gun: THREE.Object3D;
  /** Where the revolver rests in its holster, riding the pelvis. */
  holster: THREE.Object3D;
  /** Every material the outfit added, for hit flashes. */
  materials: THREE.MeshStandardMaterial[];
  /** Sword in the scabbard (true) or in both hands (false). */
  sheathed: boolean;
  setSheathed(on: boolean): void;
  /** The mouth of the scabbard, in world space, where the blade leaves it. */
  scabbardMouth(out?: THREE.Vector3): THREE.Vector3;
}

// ------------------------------------------------------------ geometry helpers

/** A revolving shape around Y from a profile of [radius, y] points. */
function lathe(profile: [number, number][], seg = 28): THREE.BufferGeometry {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

/** An open band around Y: an elliptical tube wall from y0 to y1, over angles a0..a1 (0 is +Z). */
function band(rx0: number, rz0: number, rx1: number, rz1: number, y0: number, y1: number, a0 = -Math.PI, a1 = Math.PI, segA = 24, segY = 3): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= segY; j++) {
    const t = j / segY;
    const rx = THREE.MathUtils.lerp(rx0, rx1, t);
    const rz = THREE.MathUtils.lerp(rz0, rz1, t);
    const y = THREE.MathUtils.lerp(y0, y1, t);
    for (let i = 0; i <= segA; i++) {
      const a = THREE.MathUtils.lerp(a0, a1, i / segA);
      pos.push(Math.sin(a) * rx, y, Math.cos(a) * rz);
    }
  }
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segA; i++) {
      const a = j * (segA + 1) + i;
      const b = a + segA + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function box(w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material): THREE.Mesh {
  const me = new THREE.Mesh(g, m);
  me.castShadow = true;
  return me;
}

// ------------------------------------------------------------ the revolver

/**
 * A long-barrelled magewright revolver, in metres. The origin is where the palm closes on the
 * grip; the barrel points along +Z and the sights face +Y.
 */
export function buildRevolver(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Revolver';
  // The grip sweeps down and back from the frame, capped in brass.
  const grip = mesh(box(0.03, 0.105, 0.034).rotateX(0.3).translate(0, -0.035, -0.012), mats.grip);
  const cap = mesh(box(0.034, 0.012, 0.04, 0, -0.056, 0).rotateX(0.3).translate(0, -0.035, -0.012), mats.brass);
  // Frame, cylinder, and a long barrel with a rib under it and a brass muzzle ring.
  const frame = mesh(box(0.03, 0.05, 0.09, 0, 0.035, 0.03), mats.gunmetal);
  const cyl = mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 12).rotateX(Math.PI / 2).translate(0, 0.036, 0.035), mats.steel);
  const barrel = mesh(new THREE.CylinderGeometry(0.0105, 0.0115, 0.19, 8).rotateX(Math.PI / 2).translate(0, 0.05, 0.17), mats.steel);
  const rib = mesh(box(0.012, 0.014, 0.16, 0, 0.034, 0.155), mats.gunmetal);
  const muzzle = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.016, 8).rotateX(Math.PI / 2).translate(0, 0.048, 0.262), mats.brass);
  const sight = mesh(box(0.004, 0.014, 0.012, 0, 0.064, 0.255), mats.brass);
  const hammer = mesh(box(0.01, 0.03, 0.016).rotateX(-0.5).translate(0, 0.062, -0.018), mats.gunmetal);
  const guard = mesh(new THREE.TorusGeometry(0.018, 0.0035, 6, 16).rotateY(Math.PI / 2).translate(0, 0.004, 0.028), mats.brass);
  const trigger = mesh(box(0.005, 0.02, 0.006, 0, 0.006, 0.026), mats.brass);
  // Dragonshard chips set into the cylinder flutes: the gun's charge, glowing ember.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const chip = mesh(box(0.006, 0.006, 0.03, Math.cos(a) * 0.024, 0.036 + Math.sin(a) * 0.024, 0.035), mats.shard);
    chip.castShadow = false;
    g.add(chip);
  }
  g.add(grip, cap, frame, cyl, barrel, rib, muzzle, sight, hammer, guard, trigger);
  return g;
}

/** The muzzle of a revolver built by `buildRevolver`, in its local frame. */
export const MUZZLE = new THREE.Vector3(0, 0.05, 0.275);

// ------------------------------------------------------------ measuring the body

interface Sampler {
  /** World-space (metre) vertices of meshes whose names match. */
  points(re: RegExp): THREE.Vector3[];
}

function sampler(body: THREE.Object3D, s: number): Sampler {
  const cache = new Map<string, THREE.Vector3[]>();
  return {
    points(re) {
      const key = re.source;
      if (cache.has(key)) return cache.get(key)!;
      const out: THREE.Vector3[] = [];
      body.traverse((o) => {
        const sk = o as THREE.SkinnedMesh;
        if (!sk.isSkinnedMesh || !re.test(sk.name) || sk.userData.isOutline) return;
        const p = sk.geometry.getAttribute('position');
        const v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i);
          sk.applyBoneTransform(i, v);
          out.push(sk.localToWorld(v.clone()).divideScalar(s));
        }
      });
      cache.set(key, out);
      return out;
    },
  };
}

function extent(pts: THREE.Vector3[], y0: number, y1: number): { minX: number; maxX: number; minZ: number; maxZ: number; cx: number; cz: number } {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    if (p.y < y0 || p.y > y1) continue;
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  return { minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2 };
}

/** The frontmost surface point near (x, y). */
function frontZ(pts: THREE.Vector3[], x: number, y: number, r = 0.025): number {
  let z = -Infinity;
  for (const p of pts) if (Math.abs(p.x - x) < r && Math.abs(p.y - y) < r) z = Math.max(z, p.z);
  return z;
}

/**
 * A shell that hugs the body between two heights: rings of sampled radii, one per angle sector,
 * pushed out by `gap`. Returns the geometry and the rings' heights.
 */
function shell(pts: THREE.Vector3[], y0: number, y1: number | ((a: number) => number), rings: number, gap: number, center: { cx: number; cz: number }): THREE.BufferGeometry {
  const segA = 28;
  const pos: number[] = [];
  const idx: number[] = [];
  const top = typeof y1 === 'number' ? () => y1 : y1;
  const slice = ((typeof y1 === 'number' ? y1 : top(0)) - y0) / rings;
  // Radius of the body in one angle sector at one height, then smoothed so the shell reads as cloth.
  const radii = (y: number): number[] => {
    const r = new Array<number>(segA).fill(0);
    for (const p of pts) {
      if (Math.abs(p.y - y) > slice * 1.2 + 0.015) continue;
      const dx = p.x - center.cx, dz = p.z - center.cz;
      const k = ((Math.round((Math.atan2(dx, dz) / (Math.PI * 2)) * segA) % segA) + segA) % segA;
      r[k] = Math.max(r[k], Math.hypot(dx, dz));
    }
    for (let pass = 0; pass < segA; pass++) for (let i = 0; i < segA; i++) if (!r[i]) r[i] = Math.max(r[(i + 1) % segA], r[(i + segA - 1) % segA]);
    return r.map((_, i) => (r[(i + segA - 1) % segA] + 2 * r[i] + r[(i + 1) % segA]) / 4);
  };
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i <= segA; i++) {
      const a = (i / segA) * Math.PI * 2;
      const y = THREE.MathUtils.lerp(y0, top(a), j / rings);
      const rr = radii(y)[i % segA] + gap;
      pos.push(center.cx + Math.sin(a) * rr, y, center.cz + Math.cos(a) * rr);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < segA; i++) {
      const a = j * (segA + 1) + i;
      const b = a + segA + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------ duster tails

interface Tail {
  mesh: THREE.Mesh;
  lining: THREE.Mesh;
  rest: Float32Array;
  /** Per vertex: how far down the tail it sits, 0 at the waist and 1 at the hem. */
  depth: Float32Array;
  side: 'l' | 'r';
  /** How much the tail follows its thigh. */
  follow: number;
  /** How much it flares when the hero moves. */
  flare: number;
  /** Hip joint, in pelvis space. */
  pivot: THREE.Vector3;
  restDir: THREE.Vector3;
}

/**
 * One tail of the duster: a curved panel hanging from the waist over angles a0..a1 (0 is the
 * front, +X the hero's left), widening toward the hem. `point` drops the hem into a tail at the
 * a1 edge, as at the back vent.
 */
function tailGeometry(a0: number, a1: number, top: { rx: number; rz: number; y: number; cx: number; cz: number }, hemY: number, hem: { rx: number; rz: number }, point = 0, a0Top = a0): THREE.BufferGeometry {
  const segA = 6;
  const segY = 10;
  const pos: number[] = [];
  const depth: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= segY; j++) {
    const t = j / segY;
    // Close to the body over the hips, then a straight flare to the hem.
    const k = Math.min(1, t * 1.6) ** 0.7;
    const rx = THREE.MathUtils.lerp(top.rx, hem.rx, k);
    const rz = THREE.MathUtils.lerp(top.rz, hem.rz, k);
    for (let i = 0; i <= segA; i++) {
      const u = i / segA;
      // Front panels meet at the waist and part below it, like a coat buttoned to the belt.
      const a = THREE.MathUtils.lerp(THREE.MathUtils.lerp(a0Top, a0, Math.min(1, t * 1.8)), a1, u);
      const drop = point * u * u * t * t;
      const y = THREE.MathUtils.lerp(top.y, hemY, t) - drop;
      pos.push(top.cx + Math.sin(a) * rx, y, top.cz + Math.cos(a) * rz);
      depth.push(t);
    }
  }
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segA; i++) {
      const a = j * (segA + 1) + i;
      const b = a + segA + 1;
      // Wound so the front face looks outward.
      if (a1 > a0) idx.push(a, b, a + 1, a + 1, b, b + 1);
      else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------ dressing

/** Dresses a figure as the Ronin of Sharn. Call once, right after the figure is made. */
export function dressRonin(fig: Figure): Outfit {
  const body = fig.body;
  const s = body.scale.x;
  const bones = new Map<string, THREE.Bone>();
  let skinned: THREE.SkinnedMesh | null = null;
  body.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o as THREE.Bone);
    if (!skinned && (o as THREE.SkinnedMesh).isSkinnedMesh) skinned = o as THREE.SkinnedMesh;
  });
  const bone = (n: string) => {
    const b = bones.get(n);
    if (!b) throw new Error(`No bone ${n}`);
    return b;
  };

  // Measure in the rest pose, with the figure at the origin.
  const saved = { p: fig.root.position.clone(), q: fig.root.quaternion.clone() };
  fig.root.position.set(0, 0, 0);
  fig.root.quaternion.identity();
  // The rest pose, for measuring. Bones the clips never touch (the root) are put back afterwards.
  const keep = [...bones.values()].map((b) => ({ b, p: b.position.clone(), q: b.quaternion.clone(), s: b.scale.clone() }));
  (skinned as THREE.SkinnedMesh | null)?.skeleton.pose();
  // pose() leaves the top bone in the skin's bind space; its own rest transform is the right one.
  for (const k of keep) {
    if (!(k.b.parent as THREE.Bone | null)?.isBone) {
      k.b.position.copy(k.p);
      k.b.quaternion.copy(k.q);
      k.b.scale.copy(k.s);
    }
  }
  fig.root.updateMatrixWorld(true);
  const S = sampler(body, s);
  const at = (n: string) => bone(n).getWorldPosition(new THREE.Vector3()).divideScalar(s);

  const torso = S.points(/Ranger_Body$/);
  const head = S.points(/^Head/);
  const arms = S.points(/Ranger_Arms$/);
  const legs = S.points(/Ranger_Legs$/);
  const feet = S.points(/Boots/);

  const headTop = head.reduce((m, p) => Math.max(m, p.y), -Infinity);
  const chin = head.reduce((m, p) => Math.min(m, p.y), Infinity);
  const eyeY = (() => {
    const eyes = S.points(/^Eyes/);
    return eyes.length ? eyes.reduce((a, p) => a + p.y, 0) / eyes.length : chin + (headTop - chin) * 0.5;
  })();
  const ankle = feet.length ? feet.reduce((m, p) => Math.max(m, p.y), -Infinity) * 0.55 : 0.12;
  const hipJoint = { l: at('thigh_l'), r: at('thigh_r') };
  const waistY = at('spine_01').y + 0.02;
  const hips = extent([...torso, ...legs], waistY - 0.2, waistY);
  const waist = extent(torso, waistY - 0.03, waistY + 0.03);

  // Design space: metres, feet on the ground, facing +Z, the hero's left toward +X.
  const design = new THREE.Group();
  design.scale.setScalar(s);
  fig.root.add(design);
  const placed: { obj: THREE.Object3D; bone: string; ink: boolean }[] = [];
  const put = (obj: THREE.Object3D, b: string, ink = true) => {
    design.add(obj);
    placed.push({ obj, bone: b, ink });
  };

  // ---- Hat: a flat, wide brim with a slight curl at the sides, a creased crown and an ember band.
  {
    const hx = extent(head, eyeY, headTop);
    const hr = Math.max(hx.maxX - hx.minX, hx.maxZ - hx.minZ) / 2;
    const hat = new THREE.Group();
    const brimR = 0.25;
    const brim = new THREE.RingGeometry(hr * 0.95, brimR, 36, 3).rotateX(-Math.PI / 2);
    const bp = brim.getAttribute('position');
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i), z = bp.getZ(i);
      const r = Math.hypot(x, z);
      const edge = Math.max(0, (r - hr) / (brimR - hr));
      // Sides curl up; the front and back dip a touch.
      bp.setY(i, edge * edge * (0.045 * (x / r) ** 2 - 0.012 * (z / r) ** 2));
    }
    brim.computeVertexNormals();
    const top = new THREE.MeshStandardMaterial({ color: FELT, roughness: 0.92, side: THREE.DoubleSide });
    mats.felt.userData.twin = top;
    hat.add(mesh(brim, top));
    const crownR = hr * 1.02;
    const crown = lathe([[crownR, 0], [crownR * 0.97, 0.075], [crownR * 0.9, 0.13], [crownR * 0.55, 0.145], [0, 0.13]], 24);
    // A centre crease down the crown and pinches at the front.
    const cp = crown.getAttribute('position');
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
      const hgt = y / 0.145;
      cp.setY(i, y - 0.03 * hgt * Math.exp(-((x / (crownR * 0.35)) ** 2)));
      if (z > 0) cp.setX(i, x * (1 - 0.18 * hgt * (z / crownR)));
    }
    crown.computeVertexNormals();
    hat.add(mesh(crown, mats.felt));
    hat.add(mesh(band(crownR * 1.01, crownR * 1.01, crownR * 0.995, crownR * 0.995, 0.004, 0.032), mats.ember));
    hat.position.set(hx.cx, headTop - 0.065, hx.cz - 0.005);
    hat.rotation.x = 0.07;
    put(hat, 'Head');
  }

  // ---- Face guard: buckled leather from the bridge of the nose down over the chin.
  {
    // Measure the lower face only, in front of the ears.
    const all = extent(head, chin, eyeY);
    const face = head.filter((p) => p.y > chin && p.y < eyeY && p.z > all.cz);
    const f = extent(face, chin, eyeY);
    f.cz = all.cz;
    const rx = (f.maxX - f.minX) / 2 + 0.006;
    const rz = f.maxZ - all.cz + 0.008;
    const guard = new THREE.Group();
    guard.add(mesh(band(rx * 0.92, rz * 0.98, rx, rz, chin - 0.02, eyeY - 0.03, -1.9, 1.9, 22, 4), mats.leather));
    // Three straps and buckles across the left cheek.
    for (let i = 0; i < 3; i++) {
      const y = chin - 0.005 + i * ((eyeY - 0.04 - chin) / 2.2);
      const a = 0.55;
      const strap = mesh(band(rx * 1.05, rz * 1.06, rx * 1.05, rz * 1.06, y - 0.006, y + 0.006, -0.2, 1.4, 10, 1), mats.leather);
      const buckle = mesh(box(0.016, 0.016, 0.006), mats.brass);
      buckle.position.set(Math.sin(a) * rx * 1.07, y, Math.cos(a) * rz * 1.07);
      buckle.rotation.y = a;
      guard.add(strap, buckle);
    }
    guard.position.set(f.cx, 0, f.cz);
    put(guard, 'Head');
    // A wrap of the same leather round the back of the neck, from the collar up under the hat.
    const neckY = at('neck_01').y;
    const wrap = shell(head, neckY + 0.03, eyeY - 0.045, 4, 0.007, { cx: all.cx, cz: all.cz });
    put(mesh(wrap, mats.leather), 'Head');
  }

  // ---- Collar: tall and stiff, lined in ember, open at the throat.
  {
    const neckY = at('neck_01').y;
    const n = extent(torso, neckY - 0.06, neckY);
    const neck = extent(head, neckY + 0.02, neckY + 0.06);
    const rx = Math.min((n.maxX - n.minX) / 2, (neck.maxX - neck.minX) / 2 + 0.03);
    const rz = Math.min((n.maxZ - n.minZ) / 2, (neck.maxZ - neck.minZ) / 2 + 0.03);
    const g = band(rx * 1.1, rz * 1.1, rx * 1.18, rz * 1.18, neckY - 0.04, neckY + 0.07, 0.6, Math.PI * 2 - 0.6, 24, 3);
    const collar = new THREE.Group();
    collar.add(mesh(g, mats.duster), mesh(g, mats.lining));
    collar.position.set(n.cx, 0, n.cz);
    put(collar, 'spine_03', false);
  }

  // ---- The duster's body: three hugging shells, one per spine bone, so it bends with the torso.
  {
    const c = extent(torso, waistY, at('spine_03').y);
    const center = { cx: c.cx, cz: c.cz };
    // Over the chest and back the duster runs up to the collar; at the sides it stops under the
    // arms, so the sleeves never pass through it.
    const armpit = Math.min(at('upperarm_l').y, at('upperarm_r').y) - 0.07;
    const collarY = at('neck_01').y - 0.03;
    const cuts = [waistY - 0.04, at('spine_02').y, Math.min(at('spine_03').y, armpit - 0.06)];
    const shoulderLine = (a: number) => collarY - (collarY - armpit) * Math.abs(Math.sin(a)) ** 3;
    const bonesFor = ['spine_01', 'spine_02', 'spine_03'];
    for (let i = 0; i < 3; i++) {
      const g = shell(torso, cuts[i] - (i === 2 ? 0.05 : 0.015), i < 2 ? cuts[i + 1] + 0.015 : shoulderLine, 10, 0.034, center);
      put(mesh(g, mats.duster), bonesFor[i], false);
    }
  }

  // ---- Double-breasted front: two rows of brass buttons and a dark placket edge.
  {
    const y0 = waistY + 0.03;
    const y1 = Math.min(at('upperarm_l').y, at('upperarm_r').y) - 0.09;
    for (let i = 0; i < 4; i++) {
      const y = THREE.MathUtils.lerp(y0, y1, i / 3);
      for (const x of [-0.06, 0.06]) {
        const z = frontZ(torso, x, y, 0.035);
        if (!isFinite(z)) continue;
        const b = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.008, 10).rotateX(Math.PI / 2), mats.brass);
        b.position.set(x, y, z + 0.032);
        put(b, y > at('spine_03').y ? 'spine_03' : y > at('spine_02').y ? 'spine_02' : 'spine_01', false);
      }
    }
    // The placket's edge: a strip of dark leather down the wearer's right of centre.
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const y = THREE.MathUtils.lerp(y0 - 0.03, y1 + 0.02, (i + 0.5) / steps);
      const z = frontZ(torso, -0.095, y, 0.035);
      if (!isFinite(z)) continue;
      const strip = mesh(box(0.012, (y1 - y0 + 0.05) / steps + 0.004, 0.006, -0.095, y, z + 0.03), mats.leather);
      put(strip, y > at('spine_03').y ? 'spine_03' : y > at('spine_02').y ? 'spine_02' : 'spine_01', false);
    }
  }

  // ---- Shoulders: a leather cap and three brass bands down each upper arm.
  for (const side of ['l', 'r'] as const) {
    const sh = at(`upperarm_${side}`);
    const el = at(`lowerarm_${side}`);
    const dir = el.clone().sub(sh).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const near = arms.filter((p) => p.distanceTo(sh) < 0.2);
    let r = 0.05;
    for (const p of near) {
      const along = p.clone().sub(sh).dot(dir);
      if (along > 0.03 && along < 0.12) r = Math.max(r, p.clone().sub(sh).addScaledVector(dir, -along).length());
    }
    const cap = mesh(new THREE.SphereGeometry(r * 1.35, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.leather);
    cap.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate()));
    cap.position.copy(sh).addScaledVector(dir, 0.045);
    put(cap, `upperarm_${side}`);
    for (let i = 0; i < 3; i++) {
      const ring = mesh(new THREE.CylinderGeometry(r * 1.16 - i * 0.004, r * 1.18 - i * 0.004, 0.016, 16, 1, true), mats.brass);
      ring.quaternion.copy(q);
      ring.position.copy(sh).addScaledVector(dir, 0.08 + i * 0.04);
      put(ring, `upperarm_${side}`, false);
    }
    // A brass cuff at the wrist over the bracer.
    const wr = at(`hand_${side}`);
    const wd = wr.clone().sub(el).normalize();
    const cuff = mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.03, 14, 1, true), mats.brass);
    cuff.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wd);
    cuff.position.copy(wr).addScaledVector(wd, -0.06);
    put(cuff, `lowerarm_${side}`, false);
  }

  // ---- Belt, with a cross-draw holster at the front right and the scabbard on the left hip.
  const holster = new THREE.Object3D();
  holster.name = 'holster';
  const sheath = new THREE.Group();
  const sheathedBlade = buildProp('Katana');
  {
    const belt = new THREE.Group();
    // Wide enough to sit over both the jacket and the tops of the tails, hiding the seam.
    const bx = (waist.maxX - waist.minX) / 2 + 0.056;
    const bz = (waist.maxZ - waist.minZ) / 2 + 0.056;
    belt.add(mesh(band(bx, bz, bx, bz, -0.022, 0.022, -Math.PI, Math.PI, 28, 1), mats.leather));
    belt.add(mesh(box(0.05, 0.04, 0.012, 0, 0, bz + 0.004), mats.brass));
    belt.position.set(waist.cx, waistY - 0.005, waist.cz);
    put(belt, 'pelvis');

    // The holster hangs in the duster's front opening, gun butt-first toward the left hand.
    const ha = -0.2;
    const hx = waist.cx + Math.sin(ha) * (bx + 0.025);
    const hz = waist.cz + Math.cos(ha) * (bz + 0.025);
    const hy = waistY - 0.1;
    // Barrel down and a touch outward; the grip tilts forward and toward the left hand.
    const barrel = new THREE.Vector3(-0.25, -1, 0.08).normalize();
    const gripDir = new THREE.Vector3(0.75, 0, 0.65);
    gripDir.addScaledVector(barrel, -gripDir.dot(barrel)).normalize();
    const up = gripDir.clone().negate();
    const side = new THREE.Vector3().crossVectors(up, barrel).normalize();
    const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, barrel));
    const pouch = new THREE.Group();
    pouch.add(mesh(box(0.044, 0.056, 0.27, 0, 0.042, 0.17), mats.leather));
    pouch.add(mesh(box(0.046, 0.054, 0.016, 0, 0.04, 0.05), mats.brass));
    pouch.position.set(hx, hy, hz);
    pouch.quaternion.copy(basis);
    put(pouch, 'thigh_r');
    holster.position.set(hx, hy, hz);
    holster.quaternion.copy(basis);
    put(holster, 'thigh_r', false);

    // The scabbard: black lacquer with brass fittings, thrust through the belt on the left hip,
    // edge up, sloping gently back. It rides above the duster's tails, which never swing high
    // enough to reach it (see the flare cap below).
    const L = 0.94;
    const sag = 0.92 * 0.06;
    const saya = new THREE.BoxGeometry(L, 0.05, 0.034, 24, 1, 1).translate(L / 2 + 0.01, 0, 0);
    const sp = saya.getAttribute('position');
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i);
      const k = Math.max(0, (x - 0.03) / (0.92 - 0.03));
      sp.setY(i, sp.getY(i) + sag * k * k);
      // Taper toward the tip.
      sp.setY(i, sp.getY(i) * 1);
    }
    saya.computeVertexNormals();
    const lacquer = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.35, metalness: 0.2 });
    mats.lacquer = lacquer;
    sheath.add(mesh(saya, lacquer));
    sheath.add(mesh(new THREE.BoxGeometry(0.04, 0.058, 0.04).translate(0.03, 0, 0), mats.brass));
    sheath.add(mesh(new THREE.BoxGeometry(0.05, 0.056, 0.038).translate(L - 0.02, sag * 1.05, 0), mats.brass));
    sheath.add(mesh(new THREE.BoxGeometry(0.03, 0.054, 0.038).translate(0.32, sag * 0.1, 0), mats.ember));
    sheath.add(sheathedBlade);
    const mouth = new THREE.Vector3(hips.maxX + 0.05, waistY + 0.005, hips.cz + 0.12);
    const dir = new THREE.Vector3(0.2, -0.29, -1).normalize();
    const zAxis = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, dir).normalize();
    sheath.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, yAxis, zAxis));
    sheath.position.copy(mouth);
    put(sheath, 'pelvis');
  }

  // ---- Hand everything to its bone, keeping where it sits now.
  design.updateMatrixWorld(true);
  const inkRoots: THREE.Object3D[] = [];
  for (const { obj, bone: b, ink } of placed) {
    bone(b).attach(obj);
    if (ink) inkRoots.push(obj);
  }

  // ---- Duster tails: six panels from the waist to the shin, bent each frame.
  const pelvis = bone('pelvis');
  pelvis.updateWorldMatrix(true, false);
  const pelvisInv = pelvis.matrixWorld.clone().invert();
  const pelvisQ = pelvis.getWorldQuaternion(new THREE.Quaternion());
  const toPelvis = design.matrixWorld.clone().premultiply(pelvisInv);
  // The tails start just outside the jacket, tucked up under the belt, so the two read as one coat.
  const top = {
    rx: (waist.maxX - waist.minX) / 2 + 0.044,
    rz: (waist.maxZ - waist.minZ) / 2 + 0.044,
    y: waistY + 0.01,
    cx: waist.cx,
    cz: waist.cz,
  };
  const hemY = ankle + 0.1;
  const hem = { rx: ((hips.maxX - hips.minX) / 2 + 0.02) * 1.45, rz: ((hips.maxZ - hips.minZ) / 2 + 0.03) * 1.7 };
  const tails: Tail[] = [];
  const spec: { a0: number; a1: number; side: 'l' | 'r'; follow: number; flare: number; point: number; a0Top?: number }[] = [
    { a0: 0.48, a1: 1.1, side: 'l', follow: 0.95, flare: 0.5, point: 0, a0Top: 0.03 },
    { a0: 1.1, a1: 1.9, side: 'l', follow: 0.7, flare: 0.8, point: 0 },
    { a0: 1.9, a1: Math.PI - 0.04, side: 'l', follow: 0.45, flare: 1, point: 0.1 },
    { a0: -0.48, a1: -1.1, side: 'r', follow: 0.95, flare: 0.5, point: 0, a0Top: -0.03 },
    { a0: -1.1, a1: -1.9, side: 'r', follow: 0.7, flare: 0.8, point: 0 },
    { a0: -1.9, a1: -Math.PI + 0.04, side: 'r', follow: 0.45, flare: 1, point: 0.1 },
  ];
  const restDir = (side: 'l' | 'r') =>
    at(`calf_${side}`).sub(at(`thigh_${side}`)).normalize().applyQuaternion(pelvisQ.clone().invert());
  for (const t of spec) {
    const g = tailGeometry(t.a0, t.a1, top, hemY, hem, t.point, t.a0Top);
    g.applyMatrix4(toPelvis);
    g.computeVertexNormals();
    const outer = new THREE.Mesh(g, mats.duster);
    const inner = new THREE.Mesh(g, mats.lining);
    outer.castShadow = true;
    outer.frustumCulled = inner.frustumCulled = false;
    pelvis.add(outer, inner);
    const pivot = hipJoint[t.side].clone().applyMatrix4(design.matrixWorld).applyMatrix4(pelvisInv);
    tails.push({
      mesh: outer,
      lining: inner,
      rest: (g.getAttribute('position').array as Float32Array).slice(),
      depth: g.getAttribute('depth').array as Float32Array,
      side: t.side,
      follow: t.follow,
      flare: t.flare,
      pivot,
      restDir: restDir(t.side),
    });
  }

  for (const r of inkRoots) addOutlines(r);
  design.removeFromParent();
  for (const k of keep) {
    k.b.position.copy(k.p);
    k.b.quaternion.copy(k.q);
    k.b.scale.copy(k.s);
  }
  fig.root.position.copy(saved.p);
  fig.root.quaternion.copy(saved.q);
  fig.mixer.update(0);

  // ---- The revolver lives at the figure's root and is placed every frame.
  const gun = buildRevolver();
  gun.scale.setScalar(s);
  fig.root.add(gun);
  addOutlines(gun);

  const materials = Object.values(mats);
  if (mats.felt.userData.twin) materials.push(mats.felt.userData.twin as THREE.MeshStandardMaterial);

  // ---- Tail motion: follow the thighs, flare against the hip's motion, ease back with a spring.
  const lastHip = new THREE.Vector3();
  let haveLast = false;
  const swing = new THREE.Vector3();
  const swingVel = new THREE.Vector3();
  let time = 0;
  const v = new THREE.Vector3();
  const pq = new THREE.Quaternion();
  const qFollow = { l: new THREE.Quaternion(), r: new THREE.Quaternion() };
  const qi = new THREE.Quaternion();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const up = new THREE.Vector3();
  const axis = new THREE.Vector3();

  const handBlade = bone('hand_r').children.find((c) => c.name === 'Katana') ?? null;
  const outfit: Outfit = {
    gun,
    holster,
    materials,
    sheathed: false,
    setSheathed(on) {
      outfit.sheathed = on;
      sheathedBlade.visible = on;
      if (handBlade) handBlade.visible = !on;
      fig.holding = !on;
    },
    scabbardMouth(out = new THREE.Vector3()) {
      return sheath.localToWorld(out.set(0.02, 0, 0));
    },
    update(dt) {
      time += dt;
      pelvis.updateWorldMatrix(true, false);
      pelvis.getWorldQuaternion(pq);
      const inv = pq.clone().invert();
      for (const side of ['l', 'r'] as const) {
        const th = bone(`thigh_${side}`).getWorldPosition(new THREE.Vector3());
        const ca = bone(`calf_${side}`).getWorldPosition(new THREE.Vector3());
        const dir = ca.sub(th).normalize().applyQuaternion(inv);
        const rest = tails.find((t) => t.side === side)!.restDir;
        qFollow[side].setFromUnitVectors(rest, dir);
      }
      // Hip velocity in pelvis space drives the flare target.
      const hip = pelvis.getWorldPosition(new THREE.Vector3());
      if (haveLast && dt > 0) v.subVectors(hip, lastHip).divideScalar(dt).setY(0);
      else v.set(0, 0, 0);
      lastHip.copy(hip);
      haveLast = true;
      const speed = Math.min(v.length(), 8);
      up.set(0, 1, 0).applyQuaternion(inv);
      const vLocal = v.clone().applyQuaternion(inv);
      // Capped so the tails stay clear of the scabbard, which sits about 75 degrees from vertical.
      const target = speed > 0.05 ? axis.crossVectors(up, vLocal).normalize().multiplyScalar(Math.min(0.72, speed * 0.24)) : axis.set(0, 0, 0);
      // A little flutter while moving.
      const flutter = Math.sin(time * 11) * 0.06 * Math.min(1, speed / 3);
      if (dt > 0) {
        const k = 70, d = 10;
        const h = Math.min(dt, 1 / 30);
        swingVel.addScaledVector(target.clone().sub(swing).multiplyScalar(k).addScaledVector(swingVel, -d), h);
        swing.addScaledVector(swingVel, h);
      }
      for (const t of tails) {
        const pos = t.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const ang = Math.min(0.8, swing.length() * t.flare) + flutter;
        if (swing.lengthSq() > 1e-8) qa.setFromAxisAngle(swing.clone().normalize(), ang);
        else qa.identity();
        for (let i = 0; i < t.depth.length; i++) {
          const w = t.depth[i] ** 1.2;
          qb.copy(qi).slerp(qFollow[t.side], t.follow * Math.min(1, t.depth[i] * 2.2));
          qb.premultiply(qi.clone().slerp(qa, w));
          v.set(t.rest[i * 3] - t.pivot.x, t.rest[i * 3 + 1] - t.pivot.y, t.rest[i * 3 + 2] - t.pivot.z).applyQuaternion(qb).add(t.pivot);
          arr[i * 3] = v.x;
          arr[i * 3 + 1] = v.y;
          arr[i * 3 + 2] = v.z;
        }
        pos.needsUpdate = true;
        t.mesh.geometry.computeVertexNormals();
      }
    },
  };
  return outfit;
}

/** Puts the revolver where it belongs: in its holster, or in a hand bone with a given aim. */
export function holsterGun(outfit: Outfit): void {
  outfit.holster.updateWorldMatrix(true, false);
  const parent = outfit.gun.parent!;
  parent.updateWorldMatrix(true, false);
  const m = outfit.holster.matrixWorld.clone().premultiply(parent.matrixWorld.clone().invert());
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  m.decompose(p, q, sc);
  outfit.gun.position.copy(p);
  outfit.gun.quaternion.copy(q);
}
