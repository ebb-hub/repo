import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Weapons and armour pieces, modelled in code at real-world scale (metres).
 *
 * Hand props are built along +X with the grip centred on the origin, which is how the
 * character rig's hand bones hold things: +X runs out of the thumb side of the fist.
 * Armour pieces are rigid shells that ride a single bone (head, chest, forearm).
 */

export const PROPS = [
  '1H_Sword', '2H_Sword', '1H_Sword_Offhand', 'Rapier', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', 'Rectangle_Shield',
  '1H_Axe', '2H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mace', 'Warhammer', 'Glaive', 'Mug',
  'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', 'Knife', 'Knife_Offhand', '1H_Crossbow', '1H_Crossbow_Offhand', '2H_Crossbow', 'Pistol', 'Pistol_Offhand', 'Rifle', 'Longbow', 'Throwable',
  'Katana', 'Wakizashi', 'Shortbow', 'Javelin',
] as const;
export type PropId = (typeof PROPS)[number];

export type GearId =
  | 'helm' | 'cuirass' | 'warforged' | 'mask' | 'circlet' | 'mantle' | 'horns'
  // Class signatures, so every class reads at a glance.
  | 'wizard_hat' | 'wide_hat' | 'cowboy_hat' | 'tricorn' | 'kasa' | 'antlers' | 'goggles' | 'fur'
  | 'halo' | 'plume' | 'quiver' | 'bandana' | 'orbs' | 'pact_eye';

/** Hats sit over the hair: only short styles show under them, and hoods come off. */
export const HATS = new Set<GearId>(['wizard_hat', 'wide_hat', 'cowboy_hat', 'tricorn', 'kasa']);

// ------------------------------------------------------------ materials

const cache = new Map<string, THREE.Material>();
function mat(key: string, make: () => THREE.Material): THREE.Material {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = make()));
  return m;
}
const steel = () => mat('steel', () => new THREE.MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.95, roughness: 0.28 }));
const darkSteel = () => mat('darkSteel', () => new THREE.MeshStandardMaterial({ color: 0x4a4e56, metalness: 0.9, roughness: 0.4 }));
const brass = () => mat('brass', () => new THREE.MeshStandardMaterial({ color: 0xc8963e, metalness: 0.95, roughness: 0.3 }));
const leather = () => mat('leather', () => new THREE.MeshStandardMaterial({ color: 0x3c2416, roughness: 0.8 }));
const wood = () => mat('wood', () => new THREE.MeshStandardMaterial({ color: 0x5b3a22, roughness: 0.7 }));
const darkWood = () => mat('darkWood', () => new THREE.MeshStandardMaterial({ color: 0x2e1d12, roughness: 0.6 }));
const parchment = () => mat('parchment', () => new THREE.MeshStandardMaterial({ color: 0xe6d6b0, roughness: 0.9 }));
const string = () => mat('string', () => new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.9 }));
const cloth = (color: number) => mat(`cloth${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
/** Dragonshard: the glowing crystal that powers Khorvaire's magewright trade. */
const shard = (color = 0x6fd8ff) => mat(`shard${color}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: 0.2 }));

// ------------------------------------------------------------ shape helpers

type Part = [THREE.BufferGeometry, THREE.Material];

function box(w: number, h: number, d: number, x = 0, y = 0, z = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rz) g.rotateZ(rz);
  return g.translate(x, y, z);
}
/** A cylinder lying along X. */
function rod(r: number, len: number, x = 0, seg = 10, r2 = r): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(r2, r, len, seg).rotateZ(-Math.PI / 2).translate(x, 0, 0);
}
/** A flat blade along +X from x0 to x1 that tapers to a point. */
function blade(x0: number, x1: number, width: number, thick: number, tip = 0.12): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const w = width / 2;
  s.moveTo(x0, -w);
  s.lineTo(x1 - tip, -w);
  s.lineTo(x1, 0);
  s.lineTo(x1 - tip, w);
  s.lineTo(x0, w);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.45, bevelSize: Math.min(w * 0.35, 0.008), bevelSegments: 1 });
  return g.translate(0, 0, -thick / 2);
}
function grip(len: number, pommel = true): Part[] {
  const parts: Part[] = [[rod(0.016, len, 0), leather()]];
  if (pommel) parts.push([new THREE.OctahedronGeometry(0.028).scale(1, 1, 0.7).translate(-len / 2 - 0.02, 0, 0), brass()]);
  return parts;
}
/** An Art Deco stepped cross-guard. */
function guard(x: number, span: number): Part[] {
  return [
    [box(0.03, span, 0.045, x), brass()],
    [box(0.02, span * 0.6, 0.06, x + 0.022), brass()],
  ];
}

function build(parts: Part[]): THREE.Group {
  // One mesh per material keeps a prop to a couple of draw calls.
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const [g, m] of parts) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    if (!byMat.has(m)) byMat.set(m, []);
    byMat.get(m)!.push(geo);
  }
  const group = new THREE.Group();
  for (const [m, geos] of byMat) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), m);
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// ------------------------------------------------------------ props

function sword(len: number, width: number): Part[] {
  return [...grip(len > 0.9 ? 0.24 : 0.11), ...guard(len > 0.9 ? 0.13 : 0.065, len > 0.9 ? 0.26 : 0.18), [blade(len > 0.9 ? 0.15 : 0.085, len, width, 0.01, width * 1.6), steel()],
    // A fuller groove reads as a dark line down the blade.
    [box(len * 0.55, width * 0.18, 0.022, len * 0.45), darkSteel()]];
}

/** A gently curved, single-edged blade with a round guard and a long wrapped grip. */
function curvedSword(len: number, gripLen: number, width: number): Part[] {
  const x0 = 0.03;
  const sag = len * 0.06;
  const curve = (x: number) => sag * ((x - x0) / (len - x0)) ** 2;
  const s = new THREE.Shape();
  const w = width / 2;
  const n = 12;
  // Back of the blade, then the edge back toward the guard; the tip is clipped at an angle.
  s.moveTo(x0, w);
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((len - 0.08 - x0) * i) / n;
    s.lineTo(x, curve(x) + w);
  }
  s.quadraticCurveTo(len - 0.02, curve(len) + w * 0.4, len, curve(len) - w * 0.2);
  s.lineTo(len - 0.07, curve(len - 0.07) - w);
  for (let i = n; i >= 0; i--) {
    const x = x0 + ((len - 0.07 - x0) * i) / n;
    s.lineTo(x, curve(x) - w);
  }
  s.closePath();
  const thick = 0.009;
  const edge = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: Math.min(w * 0.3, 0.006), bevelSegments: 1 }).translate(0, 0, -thick / 2);
  const parts: Part[] = [
    [edge, steel()],
    // A round brass guard and a collar.
    [new THREE.CylinderGeometry(width * 1.45, width * 1.45, 0.012, 20).rotateZ(Math.PI / 2).translate(0.006, 0, 0), brass()],
    [box(0.03, width * 1.05, 0.024, 0.026), brass()],
    // The wrapped grip: dark cord over a pale core, diamonds of the core showing through.
    [rod(0.017, gripLen, -gripLen / 2), leather()],
    [new THREE.CylinderGeometry(0.019, 0.019, 0.012, 8).rotateZ(Math.PI / 2).translate(-gripLen - 0.006, 0, 0), brass()],
  ];
  for (let i = 0; i < Math.round(gripLen / 0.035); i++) {
    parts.push([new THREE.OctahedronGeometry(0.011).scale(0.9, 1, 1.7).translate(-0.02 - i * 0.035, 0, 0), darkSteel()]);
  }
  return parts;
}

function axe(len: number, big: boolean): Part[] {
  const s = new THREE.Shape();
  const h = big ? 0.2 : 0.13;
  s.moveTo(0, -0.02);
  s.quadraticCurveTo(-h * 0.5, -h * 0.2, -h * 0.6, -h * 0.9);
  s.lineTo(h * 0.55, -h * 0.9);
  s.quadraticCurveTo(h * 0.35, -h * 0.2, 0.05, -0.02);
  s.lineTo(0.05, 0.02);
  s.lineTo(0, 0.02);
  const head = new THREE.ExtrudeGeometry(s, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
  head.translate(0, 0, -0.007).rotateZ(Math.PI / 2).translate(len - 0.05, 0, 0);
  const parts: Part[] = [[rod(0.017, len, len / 2 - 0.12), wood()], [head, steel()], [box(0.06, 0.05, 0.045, len - 0.06), darkSteel()]];
  if (big) {
    const back = head.clone().rotateX(Math.PI);
    parts.push([back, steel()]);
  }
  return parts;
}

function shield(kind: 'round' | 'badge' | 'kite' | 'spike' | 'barbarian'): Part[] {
  // Shields face out of the back of the hand, so the face points along the rig's local -Z/+Z (fixed in placement).
  let face: THREE.BufferGeometry;
  if (kind === 'round' || kind === 'barbarian' || kind === 'spike') face = new THREE.CylinderGeometry(0.3, 0.3, 0.03, 28);
  else {
    const s = new THREE.Shape();
    if (kind === 'kite') {
      s.moveTo(-0.24, 0.32); s.lineTo(0.24, 0.32); s.lineTo(0.24, -0.05); s.quadraticCurveTo(0.2, -0.3, 0, -0.42); s.quadraticCurveTo(-0.2, -0.3, -0.24, -0.05);
    } else {
      // Badge: an Art Deco stepped heater.
      s.moveTo(-0.26, 0.3); s.lineTo(-0.16, 0.36); s.lineTo(0.16, 0.36); s.lineTo(0.26, 0.3); s.lineTo(0.26, -0.02); s.lineTo(0, -0.38); s.lineTo(-0.26, -0.02);
    }
    s.closePath();
    face = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 1 }).rotateX(-Math.PI / 2).translate(0, -0.015, 0);
  }
  const parts: Part[] = [[face, kind === 'barbarian' ? wood() : kind === 'badge' ? darkSteel() : steel()]];
  parts.push([new THREE.TorusGeometry(kind === 'round' || kind === 'barbarian' || kind === 'spike' ? 0.29 : 0.0001, 0.018, 6, 28).rotateX(Math.PI / 2).translate(0, 0.012, 0), brass()]);
  parts.push([new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.012, 0), brass()]);
  if (kind === 'spike') parts.push([new THREE.ConeGeometry(0.035, 0.12, 8).translate(0, 0.1, 0), steel()]);
  if (kind === 'badge') {
    // A sunburst inlay.
    for (let i = 0; i < 7; i++) parts.push([box(0.018, 0.005, 0.22).rotateY(((i - 3) * Math.PI) / 10).translate(0, 0.022, -0.05), brass()]);
  }
  return parts;
}

/** Firearms ride the hand like crossbows: barrels run along +Y. A pepperbox has a cluster of barrels. */
function firearm(rifle: boolean): Part[] {
  const L = rifle ? 0.7 : 0.26;
  const parts: Part[] = [
    [box(0.035, 0.13, 0.04, 0, -0.03, -0.02).rotateX(0.35), rifle ? darkWood() : wood()],
    [box(0.04, 0.09, 0.05, 0, 0.04, 0.02), darkSteel()],
    [new THREE.TorusGeometry(0.02, 0.005, 4, 10).rotateY(Math.PI / 2).translate(0, 0.0, 0.0), brass()],
  ];
  if (rifle) {
    parts.push([box(0.04, L * 0.55, 0.045, 0, 0.18, 0.0), darkWood()], [box(0.05, 0.2, 0.06, 0, -0.14, -0.04).rotateX(0.2), darkWood()]);
    parts.push([new THREE.CylinderGeometry(0.014, 0.016, L, 10).translate(0, L / 2 + 0.03, 0.04), steel()]);
    parts.push([new THREE.CylinderGeometry(0.022, 0.022, 0.12, 10).translate(0, 0.12, 0.08), brass()]);
  } else {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      parts.push([new THREE.CylinderGeometry(0.009, 0.009, L, 6).translate(Math.cos(a) * 0.016, L / 2 + 0.06, 0.04 + Math.sin(a) * 0.016), steel()]);
    }
    parts.push([new THREE.CylinderGeometry(0.03, 0.03, 0.05, 12).translate(0, 0.09, 0.04), brass()]);
  }
  return parts;
}

function crossbow(big: boolean): Part[] {
  // Crossbows sit in a pistol grip: the stock runs along the fingers (+Y), its top toward +Z.
  const L = big ? 0.62 : 0.4;
  const top = 0.045;
  const prodY = L - (big ? 0.1 : 0.07);
  const span = big ? 0.3 : 0.2;
  const nutY = big ? 0.2 : 0.12;
  const pt = (x: number, y: number) => new THREE.Vector3(x, y, top + 0.004);
  const parts: Part[] = [
    // Stock, with a groove of darker steel along its top where the bolt rides.
    [box(0.046, L + 0.08, 0.05, 0, L / 2 - 0.08, 0.02), darkWood()],
    [box(0.012, L - nutY, 0.006, 0, (L + nutY) / 2, top + 0.0), darkSteel()],
    // Pistol grip and trigger.
    [box(0.04, 0.12, 0.045, 0, -0.03, -0.035).rotateX(0.5), darkWood()],
    [box(0.008, 0.05, 0.03, 0, 0.03, -0.03).rotateX(-0.3).translate(0, 0, -0.005), brass()],
    // The nut that holds the drawn string.
    [box(0.03, 0.03, 0.03, 0, nutY, top + 0.01), brass()],
    // Bow arms: a steel prod swept back toward the shooter at the tips.
    [new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(pt(-span, prodY - (big ? 0.09 : 0.06)), pt(0, prodY + 0.03), pt(span, prodY - (big ? 0.09 : 0.06))), 16, big ? 0.014 : 0.011, 6), steel()],
    [box(0.05, 0.03, 0.04, 0, prodY, top - 0.004), brass()],
  ];
  // The string runs from each arm tip back to the nut: drawn and ready.
  for (const sx of [-1, 1]) {
    const tip = pt(sx * span, prodY - (big ? 0.09 : 0.06));
    const nut = pt(0, nutY);
    const len = tip.distanceTo(nut);
    const g = new THREE.CylinderGeometry(0.0028, 0.0028, len, 4);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(nut).normalize()));
    g.translate((tip.x + nut.x) / 2, (tip.y + nut.y) / 2, (tip.z + nut.z) / 2 + 0.006);
    parts.push([g, string()]);
    parts.push([new THREE.SphereGeometry(0.012, 6, 4).translate(tip.x, tip.y, tip.z), brass()]);
  }
  // The bolt, seated in the groove from the nut past the prod, with a steel head and fletching.
  const boltLen = L - nutY + 0.06;
  const zb = top + 0.012;
  parts.push([new THREE.CylinderGeometry(0.006, 0.006, boltLen, 6).translate(0, nutY + boltLen / 2, zb), wood()]);
  parts.push([new THREE.ConeGeometry(0.013, 0.05, 4).translate(0, nutY + boltLen + 0.022, zb), steel()]);
  for (const r of [0, Math.PI / 2]) parts.push([box(0.022, 0.05, 0.002).rotateY(r).translate(0, nutY + 0.04, zb), cloth(0xb03030)]);
  if (big) {
    // A foot stirrup at the front for cocking it, like a heavy arbalest.
    parts.push([new THREE.TorusGeometry(0.05, 0.007, 5, 14, Math.PI).rotateZ(Math.PI).translate(0, L + 0.0, 0.0).rotateX(0).translate(0, 0.02, 0.02), darkSteel()]);
    // A shoulder butt.
    parts.push([box(0.05, 0.14, 0.07, 0, -0.16, 0.0).rotateX(0.15), darkWood()]);
  }
  return parts;
}

/** A plain longbow: tall, a single gentle curve of dark yew. */
function longbow(): Part[] {
  // Held upright: the bow stave runs along the fist (X), the string sits toward the archer.
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.85, 0, 0.12), new THREE.Vector3(0, 0, -0.16), new THREE.Vector3(0.85, 0, 0.12));
  return [
    [new THREE.TubeGeometry(curve, 24, 0.018, 6), mat('yew', () => new THREE.MeshStandardMaterial({ color: 0x7a4a26, roughness: 0.6 }))],
    [rod(0.022, 0.14, 0), leather()],
    [new THREE.SphereGeometry(0.014, 6, 4).translate(0.85, 0, 0.12), brass()],
    [new THREE.SphereGeometry(0.014, 6, 4).translate(-0.85, 0, 0.12), brass()],
    [new THREE.CylinderGeometry(0.003, 0.003, 1.7, 4).rotateZ(Math.PI / 2).translate(0, 0, 0.12), string()],
  ];
}

/** A short recurve: half the height, pale wood, tips that curl forward, brass-capped. */
function shortbow(): Part[] {
  const limb = (sx: number) => new THREE.CubicBezierCurve3(
    new THREE.Vector3(sx * 0.06, 0, -0.03),
    new THREE.Vector3(sx * 0.3, 0, -0.14),
    new THREE.Vector3(sx * 0.48, 0, 0.02),
    new THREE.Vector3(sx * 0.52, 0, -0.06),
  );
  return [
    [new THREE.TubeGeometry(limb(1), 16, 0.014, 6), wood()],
    [new THREE.TubeGeometry(limb(-1), 16, 0.014, 6), wood()],
    [rod(0.022, 0.13, 0), cloth(0x7a2a1a)],
    [new THREE.SphereGeometry(0.012, 6, 4).translate(0.52, 0, -0.06), brass()],
    [new THREE.SphereGeometry(0.012, 6, 4).translate(-0.52, 0, -0.06), brass()],
    [new THREE.CylinderGeometry(0.003, 0.003, 0.94, 4).rotateZ(Math.PI / 2).translate(0, 0, 0.0), string()],
  ];
}

/** A greataxe: long haft, a double crescent head with dark cheeks and bright edges, a spike on top. */
function greataxe(): Part[] {
  const head = 1.12;
  const blade = (sy: number, inset: number) => {
    const s = new THREE.Shape();
    const k = inset;
    const P = (x: number, y: number): [number, number] => [head + (x - head) * k, (0.15 + (y - 0.15) * k) * sy];
    const m = (x: number, y: number) => s.moveTo(...P(x, y));
    const l = (x: number, y: number) => s.lineTo(...P(x, y));
    const q = (cx: number, cy: number, x: number, y: number) => s.quadraticCurveTo(...P(cx, cy), ...P(x, y));
    m(head - 0.06, 0.035);
    l(head + 0.06, 0.035);
    q(head + 0.1, 0.14, head + 0.2, 0.27);
    q(head + 0.02, 0.33, head - 0.2, 0.25);
    q(head - 0.11, 0.14, head - 0.06, 0.035);
    if (sy < 0) {
      // Mirrored shapes wind the other way; flip so faces still point out.
      const pts = s.getPoints(12).reverse();
      return new THREE.Shape(pts);
    }
    return s;
  };
  const ext = (sh: THREE.Shape, depth: number) => new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.006, bevelSegments: 1 }).translate(0, 0, -depth / 2);
  const parts: Part[] = [
    [rod(0.018, 1.36, 0.46), darkWood()],
    // Steel ferrules along the haft and a pommel cap.
    [new THREE.CylinderGeometry(0.024, 0.024, 0.05, 10).rotateZ(Math.PI / 2).translate(-0.2, 0, 0), darkSteel()],
    [new THREE.CylinderGeometry(0.021, 0.021, 0.02, 10).rotateZ(Math.PI / 2).translate(-0.12, 0, 0), darkSteel()],
    [new THREE.CylinderGeometry(0.021, 0.021, 0.02, 10).rotateZ(Math.PI / 2).translate(0.86, 0, 0), darkSteel()],
    // The socket and the spike on top.
    [new THREE.CylinderGeometry(0.03, 0.03, 0.2, 10).rotateZ(Math.PI / 2).translate(head, 0, 0), steel()],
    [new THREE.CylinderGeometry(0.036, 0.036, 0.025, 10).rotateZ(Math.PI / 2).translate(head - 0.1, 0, 0), brass()],
    [new THREE.CylinderGeometry(0.036, 0.036, 0.025, 10).rotateZ(Math.PI / 2).translate(head + 0.1, 0, 0), brass()],
    [new THREE.ConeGeometry(0.026, 0.12, 4).rotateZ(-Math.PI / 2).translate(head + 0.17, 0, 0), steel()],
  ];
  for (const sy of [1, -1]) {
    parts.push([ext(blade(sy, 1), 0.012), steel()]);
    // The dark cheek of the blade, proud of the steel on both faces.
    parts.push([ext(blade(sy, 0.72), 0.022), darkSteel()]);
  }
  return parts;
}

/** A javelin: a slim ash shaft with binding rings and a long leaf-shaped head. */
function javelin(): Part[] {
  return [
    [rod(0.011, 1.12, 0.22, 8), wood()],
    [new THREE.CylinderGeometry(0.015, 0.015, 0.03, 8).rotateZ(Math.PI / 2).translate(-0.12, 0, 0), darkSteel()],
    [new THREE.CylinderGeometry(0.015, 0.015, 0.03, 8).rotateZ(Math.PI / 2).translate(0.2, 0, 0), darkSteel()],
    [new THREE.CylinderGeometry(0.013, 0.01, 0.05, 8).rotateZ(Math.PI / 2).translate(-0.34, 0, 0), darkSteel()],
    [new THREE.CylinderGeometry(0.012, 0.016, 0.06, 8).rotateZ(Math.PI / 2).translate(0.8, 0, 0), steel()],
    [blade(0.82, 1.08, 0.05, 0.008, 0.16), steel()],
    // A raised midrib down the head.
    [box(0.18, 0.008, 0.016, 0.92), darkSteel()],
  ];
}

const builders: Record<PropId, () => Part[]> = {
  '1H_Sword': () => sword(0.82, 0.05),
  '1H_Sword_Offhand': () => sword(0.7, 0.045),
  '2H_Sword': () => sword(1.35, 0.065),
  Rapier: () => [...grip(0.11), [new THREE.TorusGeometry(0.06, 0.007, 6, 16, Math.PI).rotateY(Math.PI / 2).translate(0.05, 0, 0), brass()], ...guard(0.06, 0.2), [blade(0.07, 0.95, 0.016, 0.006, 0.05), steel()]],
  Katana: () => curvedSword(0.92, 0.26, 0.036),
  Wakizashi: () => curvedSword(0.58, 0.15, 0.032),
  Knife: () => [...grip(0.09, false), ...guard(0.05, 0.08), [blade(0.06, 0.34, 0.035, 0.008, 0.06), steel()]],
  Knife_Offhand: () => [...grip(0.09, false), ...guard(0.05, 0.08), [blade(0.06, 0.34, 0.035, 0.008, 0.06), steel()]],
  '1H_Axe': () => axe(0.62, false),
  '1H_Axe_Offhand': () => axe(0.55, false),
  '2H_Axe': greataxe,
  Mace: () => [[rod(0.016, 0.55, 0.15), darkWood()], [new THREE.IcosahedronGeometry(0.06, 0).translate(0.45, 0, 0), steel()], [box(0.1, 0.03, 0.14, 0.45), steel()], [box(0.1, 0.14, 0.03, 0.45), steel()]],
  Warhammer: () => [[rod(0.018, 0.85, 0.28), wood()], [box(0.09, 0.22, 0.08, 0.65), steel()], [box(0.05, 0.05, 0.1, 0.65, 0.12), brass()]],
  Glaive: () => [[rod(0.017, 1.6, 0.35), darkWood()], [blade(1.12, 1.6, 0.09, 0.012, 0.18), steel()], [box(0.04, 0.12, 0.05, 1.12), brass()]],
  Mug: () => [[new THREE.CylinderGeometry(0.045, 0.04, 0.12, 12).translate(0.06, 0, 0), wood()], [new THREE.TorusGeometry(0.03, 0.008, 6, 10).translate(0.06, 0, -0.045), brass()]],
  Spellbook: () => [[box(0.2, 0.26, 0.05, 0.08, 0.05, 0), mat('tome', () => new THREE.MeshStandardMaterial({ color: 0x5a1a22, roughness: 0.7 }))], [box(0.19, 0.25, 0.04, 0.086, 0.05, 0), parchment()], [box(0.05, 0.05, 0.055, 0.08, 0.05, 0), brass()]],
  Spellbook_open: () => [[box(0.36, 0.26, 0.012, 0.1, 0.06, 0), mat('tome', () => new THREE.MeshStandardMaterial({ color: 0x5a1a22, roughness: 0.7 }))], [box(0.34, 0.24, 0.02, 0.1, 0.06, 0.012), parchment()], [box(0.05, 0.04, 0.01, 0.1, 0.1, 0.024), shard(0xc56bff)]],
  '1H_Wand': () => [[rod(0.01, 0.34, 0.1, 8, 0.007), darkWood()], [box(0.035, 0.035, 0.035, 0.0), brass()], [new THREE.OctahedronGeometry(0.025).scale(1.6, 1, 1).translate(0.29, 0, 0), shard()]],
  '2H_Staff': () => [[rod(0.019, 1.75, 0.3, 8, 0.015), darkWood()], [new THREE.TorusGeometry(0.06, 0.009, 6, 16).rotateY(Math.PI / 2).translate(1.2, 0, 0), brass()], [new THREE.OctahedronGeometry(0.05).scale(1.6, 1, 1).translate(1.24, 0, 0), shard()]],
  '1H_Crossbow': () => crossbow(false),
  '1H_Crossbow_Offhand': () => crossbow(false),
  '2H_Crossbow': () => crossbow(true),
  Pistol: () => firearm(false),
  Pistol_Offhand: () => firearm(false),
  Rifle: () => firearm(true),
  Longbow: longbow,
  Shortbow: shortbow,
  Javelin: javelin,
  Throwable: () => [[new THREE.SphereGeometry(0.045, 10, 8).translate(0.04, 0, 0), darkSteel()], [box(0.02, 0.02, 0.03, 0.09), brass()]],
  Badge_Shield: () => shield('badge'),
  Round_Shield: () => shield('round'),
  Spike_Shield: () => shield('spike'),
  Rectangle_Shield: () => shield('kite'),
  Barbarian_Round_Shield: () => shield('barbarian'),
};

const protos = new Map<string, THREE.Group>();

/** A shared-geometry copy of a prop, in metres, grip at the origin. */
export function buildProp(id: PropId): THREE.Group {
  let p = protos.get(id);
  if (!p) protos.set(id, (p = build(builders[id]())));
  const g = p.clone();
  g.name = id;
  return g;
}

/** Which bone a prop rides and how it sits there. */
export function propMount(id: PropId): { bone: string; pos: [number, number, number]; rot: [number, number, number] } {
  const off = /Offhand|Shield|Spellbook/.test(id);
  if (/Shield/.test(id)) return { bone: 'lowerarm_l', pos: [0.0, 0.16, -0.08], rot: [Math.PI / 2, 0, 0] };
  if (/(Crossbow|Pistol)_Offhand/.test(id)) return { bone: 'hand_l', pos: [0, 0.05, -0.04], rot: [0, 0, 0] };
  if (/Crossbow|Pistol|Rifle/.test(id)) return { bone: 'hand_r', pos: [0, 0.05, -0.04], rot: [0, 0, 0] };
  if (id === 'Longbow' || id === 'Shortbow') return { bone: 'hand_l', pos: [0, 0.08, 0], rot: [0, Math.PI, 0] };
  if (/Spellbook/.test(id)) return { bone: 'hand_l', pos: [0, 0.1, -0.03], rot: [0, Math.PI, 0] };
  // Staves and polearms stand upright through the fist, like a walking staff, rather than out of the thumb.
  if (id === '2H_Staff' || id === 'Glaive' || id === 'Javelin' || id === '2H_Axe' || id === 'Warhammer' || id === '2H_Sword') return { bone: 'hand_r', pos: [0, 0.085, 0.015], rot: [0, 0, -Math.PI / 2] };
  return off ? { bone: 'hand_l', pos: [0, 0.085, 0.015], rot: [0, Math.PI, 0] } : { bone: 'hand_r', pos: [0, 0.085, 0.015], rot: [0, 0, 0] };
}

// ------------------------------------------------------------ armour pieces

/** A rigid armour piece for a bone, at real scale. */
export function buildGear(id: GearId, color = 0xb9bec6, glow = 0x6fd8ff): { bone: string; mesh: THREE.Object3D } {
  const plate = mat(`plate${color}`, () => new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.38 }));
  const trim = brass();
  switch (id) {
    case 'helm': {
      // An open-faced sallet with a stepped Art Deco crest.
      const dome = new THREE.SphereGeometry(0.125, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(1, 1.08, 1.15);
      const brim = new THREE.CylinderGeometry(0.128, 0.138, 0.035, 20, 1, true).translate(0, 0.0, 0);
      const crest = box(0.02, 0.05, 0.24, 0, 0.13, -0.01);
      const crest2 = box(0.014, 0.03, 0.18, 0, 0.165, -0.01);
      const nasal = box(0.02, 0.09, 0.012, 0, -0.03, 0.135);
      const g = build([[dome, plate], [brim, plate], [crest, trim], [crest2, trim], [nasal, plate]]);
      g.position.set(0, 0.105, 0.01);
      return { bone: 'Head', mesh: g };
    }
    case 'horns': {
      // Swept-back tiefling horns.
      const horn = (side: number) => {
        const c = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.05, 0.1, 0.06),
          new THREE.Vector3(side * 0.08, 0.16, 0.02),
          new THREE.Vector3(side * 0.1, 0.18, -0.06),
          new THREE.Vector3(side * 0.1, 0.13, -0.13),
        ]);
        const g = new THREE.TubeGeometry(c, 12, 0.018, 6);
        // Taper toward the tip.
        const pos = g.getAttribute('position');
        const seg = 13;
        for (let i = 0; i < pos.count; i++) {
          const t = Math.floor(i / 7) / (seg - 1);
          const p = c.getPointAt(Math.min(1, t));
          const k = 1 - t * 0.85;
          pos.setXYZ(i, p.x + (pos.getX(i) - p.x) * k, p.y + (pos.getY(i) - p.y) * k, p.z + (pos.getZ(i) - p.z) * k);
        }
        return g;
      };
      const horn2 = mat('horn', () => new THREE.MeshStandardMaterial({ color: 0x2a1e1a, roughness: 0.45, metalness: 0.1 }));
      const g = build([[horn(1), horn2], [horn(-1), horn2]]);
      return { bone: 'Head', mesh: g };
    }
    case 'circlet': {
      const ring = new THREE.TorusGeometry(0.105, 0.008, 6, 24).rotateX(Math.PI / 2).scale(1, 1, 1.12);
      const gem = new THREE.OctahedronGeometry(0.014).translate(0, 0, 0.118);
      const g = build([[ring, trim], [gem, shard(glow)]]);
      g.position.set(0, 0.11, 0.01);
      return { bone: 'Head', mesh: g };
    }
    case 'mask': {
      // A full-face plate mask with glowing eye slits, in the manner of the Claw's death-masks.
      const face = new THREE.SphereGeometry(0.108, 18, 12, Math.PI / 2 - Math.PI * 0.34, Math.PI * 0.68, Math.PI * 0.22, Math.PI * 0.56).scale(1, 1.15, 1.15);
      const ridge = box(0.012, 0.13, 0.012, 0, 0.0, 0.122);
      const g = build([[face, plate], [ridge, trim], [box(0.045, 0.01, 0.01, -0.036, 0.022, 0.118), shard(glow)], [box(0.045, 0.01, 0.01, 0.036, 0.022, 0.118), shard(glow)]]);
      g.position.set(0, 0.085, 0.012);
      return { bone: 'Head', mesh: g };
    }
    case 'warforged': {
      // A warforged head: a plated skull, a jutting brow over a glowing eye slit, and a jaw guard.
      const skull = new THREE.SphereGeometry(0.11, 16, 12).scale(0.95, 1.12, 1.08);
      const face = new THREE.SphereGeometry(0.1, 16, 10, Math.PI / 2 - Math.PI * 0.3, Math.PI * 0.6, Math.PI * 0.42, Math.PI * 0.4).scale(1, 1.15, 1.18).translate(0, -0.005, 0.016);
      const brow = new THREE.CylinderGeometry(0.105, 0.105, 0.03, 16, 1, false, -Math.PI * 0.3, Math.PI * 0.6).scale(1, 1, 1.15).translate(0, 0.045, 0.012);
      const ridge = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6).rotateX(Math.PI / 2).scale(1, 1, 1).translate(0, 0.118, -0.005);
      const eyes = box(0.11, 0.012, 0.01, 0, 0.028, 0.122);
      const g = build([[skull, plate], [face, darkSteel()], [brow, trim], [ridge, trim], [eyes, shard(glow)]]);
      g.position.set(0, 0.085, 0.015);
      return { bone: 'Head', mesh: g };
    }
    case 'wizard_hat': {
      const felt = cloth(0x23285a);
      const brim = new THREE.CylinderGeometry(0.2, 0.2, 0.012, 28);
      const cone = new THREE.ConeGeometry(0.105, 0.34, 20).translate(0, 0.17, 0).rotateX(-0.28).translate(0, 0.0, 0);
      const band = new THREE.CylinderGeometry(0.108, 0.11, 0.03, 20, 1, true).translate(0, 0.02, 0);
      const star = new THREE.OctahedronGeometry(0.022).translate(0, 0.08, 0.1);
      const g = build([[brim, felt], [cone, felt], [band, trim], [star, shard(0xffd166)]]);
      g.position.set(0, 0.15, 0.0);
      return { bone: 'Head', mesh: g };
    }
    case 'wide_hat': {
      const felt = cloth(0x5a1e2e);
      const brim = new THREE.CylinderGeometry(0.2, 0.2, 0.012, 28).rotateX(0.12);
      const crown = new THREE.CylinderGeometry(0.09, 0.105, 0.1, 20).translate(0, 0.05, 0);
      const feather = new THREE.SphereGeometry(0.05, 10, 6).scale(0.35, 2.6, 0.15).rotateZ(-0.6).translate(0.11, 0.13, -0.03);
      const g = build([[brim, felt], [crown, felt], [new THREE.CylinderGeometry(0.106, 0.106, 0.022, 20, 1, true).translate(0, 0.015, 0), trim], [feather, cloth(0xe8d8b0)]]);
      g.position.set(0, 0.15, 0.0);
      return { bone: 'Head', mesh: g };
    }
    case 'cowboy_hat': {
      // A drover's hat: a brim that curls up at the sides and a pinched crown.
      const hide = cloth(0x7a5232);
      const brim = new THREE.CylinderGeometry(0.21, 0.21, 0.012, 32, 1);
      const pos = brim.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setY(i, pos.getY(i) + Math.max(0, Math.abs(x) - 0.1) * 0.55);
      }
      const crown = new THREE.CylinderGeometry(0.085, 0.105, 0.12, 20).scale(1, 1, 1.2).translate(0, 0.06, 0);
      const dent = box(0.012, 0.03, 0.16, 0, 0.12, 0);
      const band = new THREE.CylinderGeometry(0.107, 0.107, 0.025, 20, 1, true).scale(1, 1, 1.2).translate(0, 0.015, 0);
      const g = build([[brim, hide], [crown, hide], [dent, cloth(0x5a3a22)], [band, darkWood()]]);
      g.position.set(0, 0.15, 0.0);
      return { bone: 'Head', mesh: g };
    }
    case 'tricorn': {
      const felt = cloth(0x4a3a40);
      const brim = new THREE.CylinderGeometry(0.21, 0.18, 0.08, 3, 1, true).rotateY(Math.PI / 6).translate(0, 0.035, 0);
      const edge = new THREE.CylinderGeometry(0.215, 0.215, 0.014, 3, 1, true).rotateY(Math.PI / 6).translate(0, 0.075, 0);
      const crown = new THREE.CylinderGeometry(0.1, 0.11, 0.1, 18).translate(0, 0.05, 0);
      const g = build([[brim, felt], [crown, felt], [edge, trim], [new THREE.CylinderGeometry(0.21, 0.18, 0.012, 3).rotateY(Math.PI / 6), felt], [new THREE.OctahedronGeometry(0.028).translate(0, 0.07, 0.17), shard(0xd0303a)]]);
      g.position.set(0, 0.14, 0.0);
      return { bone: 'Head', mesh: g };
    }
    case 'kasa': {
      const straw = cloth(0xc9a86a);
      const cone = new THREE.ConeGeometry(0.25, 0.11, 24).translate(0, 0.055, 0);
      const g = build([[cone, straw], [new THREE.TorusGeometry(0.245, 0.006, 4, 24).rotateX(Math.PI / 2), darkWood()]]);
      g.position.set(0, 0.16, 0.0);
      return { bone: 'Head', mesh: g };
    }
    case 'antlers': {
      const bone = cloth(0xd8ccb0);
      const tine = (pts: number[][], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...(p as [number, number, number])))), 8, r, 5);
      const side = (k: number): Part[] => [
        [tine([[k * 0.05, 0.14, 0], [k * 0.1, 0.22, -0.02], [k * 0.14, 0.32, -0.05], [k * 0.15, 0.4, -0.04]], 0.012), bone],
        [tine([[k * 0.1, 0.22, -0.02], [k * 0.17, 0.26, 0.02], [k * 0.2, 0.3, 0.02]], 0.008), bone],
        [tine([[k * 0.14, 0.32, -0.05], [k * 0.2, 0.36, -0.08]], 0.007), bone],
      ];
      const g = build([...side(1), ...side(-1)]);
      return { bone: 'Head', mesh: g };
    }
    case 'goggles': {
      const lens = (x: number) => new THREE.TorusGeometry(0.03, 0.009, 6, 14).translate(x, 0, 0);
      const glass = (x: number) => new THREE.CircleGeometry(0.028, 14).translate(x, 0, 0.002);
      const strap = new THREE.TorusGeometry(0.112, 0.01, 4, 28).rotateX(Math.PI / 2).scale(1, 1, 1.12).translate(0, 0, -0.12);
      const g = build([[lens(-0.042), trim], [lens(0.042), trim], [glass(-0.042), shard(glow)], [glass(0.042), shard(glow)], [strap, leather()]]);
      g.position.set(0, 0.14, 0.12);
      g.rotation.x = -0.5;
      return { bone: 'Head', mesh: g };
    }
    case 'fur': {
      const pelt = cloth(0x6a4a30);
      const ruff = new THREE.TorusGeometry(0.15, 0.065, 8, 20).rotateX(Math.PI / 2).scale(1.15, 1, 0.9);
      const g = build([[ruff, pelt]]);
      g.position.set(0, 0.24, -0.01);
      return { bone: 'spine_03', mesh: g };
    }
    case 'halo': {
      const ring = new THREE.TorusGeometry(0.17, 0.012, 6, 32);
      const rays = Array.from({ length: 12 }, (_, i) => box(0.008, 0.05, 0.006, 0, 0.2, 0).rotateZ((i / 12) * Math.PI * 2));
      const g = build([[ring, shard(0xffd76a)], ...rays.map((r) => [r, trim] as Part)]);
      g.position.set(0, 0.11, -0.13);
      return { bone: 'Head', mesh: g };
    }
    case 'plume': {
      const g = build([[new THREE.SphereGeometry(0.05, 10, 8).scale(0.4, 1.6, 2.6).translate(0, 0.26, -0.06), cloth(0xb0202a)]]);
      g.position.set(0, 0.0, 0.0);
      return { bone: 'Head', mesh: g };
    }
    case 'quiver': {
      const tube = new THREE.CylinderGeometry(0.045, 0.04, 0.42, 10);
      const fletch = Array.from({ length: 4 }, (_, i) => box(0.012, 0.08, 0.035, (i - 1.5) * 0.018, 0.24, 0));
      const g = build([[tube, leather()], [new THREE.TorusGeometry(0.045, 0.006, 4, 12).rotateX(Math.PI / 2).translate(0, 0.2, 0), trim], ...fletch.map((f) => [f, cloth(0xe8e0d0)] as Part)]);
      g.position.set(0.08, 0.05, -0.15);
      g.rotation.z = -0.45;
      return { bone: 'spine_03', mesh: g };
    }
    case 'bandana': {
      const face = new THREE.SphereGeometry(0.106, 18, 10, Math.PI / 2 - Math.PI * 0.4, Math.PI * 0.8, Math.PI * 0.55, Math.PI * 0.3).scale(1, 1.15, 1.18);
      const g = build([[face, cloth(0x2a2224)]]);
      g.position.set(0, 0.085, 0.012);
      return { bone: 'Head', mesh: g };
    }
    case 'orbs': {
      const g = build([
        [new THREE.SphereGeometry(0.035, 12, 8).translate(0.26, 0.38, 0.02), shard(glow)],
        [new THREE.SphereGeometry(0.028, 12, 8).translate(-0.27, 0.32, 0.05), shard(glow)],
        [new THREE.SphereGeometry(0.022, 12, 8).translate(0.05, 0.52, -0.16), shard(glow)],
      ]);
      return { bone: 'spine_03', mesh: g };
    }
    case 'pact_eye': {
      const g = build([
        [new THREE.TorusGeometry(0.06, 0.008, 6, 20).scale(1, 0.55, 1), trim],
        [new THREE.SphereGeometry(0.022, 10, 8), shard(0xb04cff)],
        [new THREE.TorusGeometry(0.085, 0.005, 4, 24), shard(0x7a2acc)],
      ]);
      g.position.set(0.24, 0.5, -0.08);
      return { bone: 'spine_03', mesh: g };
    }
    case 'cuirass': {
      // A breastplate and backplate pair that rides the upper spine.
      const pts = [new THREE.Vector2(0.15, -0.24), new THREE.Vector2(0.17, -0.12), new THREE.Vector2(0.185, 0.02), new THREE.Vector2(0.175, 0.12), new THREE.Vector2(0.12, 0.2), new THREE.Vector2(0.07, 0.22)];
      const shell = new THREE.LatheGeometry(pts, 20).scale(1, 1, 0.78);
      const gorget = new THREE.CylinderGeometry(0.08, 0.1, 0.05, 16, 1, true).translate(0, 0.22, 0);
      const ridge = box(0.02, 0.36, 0.02, 0, -0.03, 0.142);
      const band = new THREE.TorusGeometry(0.162, 0.01, 6, 24).rotateX(Math.PI / 2).scale(1, 1, 0.8).translate(0, -0.2, 0);
      const g = build([[shell, plate], [gorget, plate], [ridge, trim], [band, trim]]);
      g.position.set(0, 0.06, 0.0);
      return { bone: 'spine_03', mesh: g };
    }
    case 'mantle': {
      // Shoulder plates joined by a collar, for heavy armour.
      const pad = (s: number) => new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.1, 0.6, 1).rotateZ(-s * 0.5).translate(s * 0.19, 0.17, 0);
      const g = build([[pad(1), plate], [pad(-1), plate], [new THREE.TorusGeometry(0.03, 0.008, 6, 10).translate(0.19, 0.2, 0.06), trim]]);
      return { bone: 'spine_03', mesh: g };
    }
  }
}

/** A small glowing gem over the left shoulder that marks a soldier's subclass by colour and cut. */
export const BADGE_COLORS = [0xff5a5a, 0x5ab0ff, 0x6ae06a, 0xffd23f, 0xc070ff, 0xff9a3c, 0x3fe0d0, 0xff6ad5, 0xf2f2f2, 0x9aa0ff, 0xb8ff5a, 0xff3f8f, 0x50d0ff, 0xffb0a0];
export function buildBadge(index: number): { bone: string; mesh: THREE.Object3D } {
  const color = BADGE_COLORS[index % BADGE_COLORS.length];
  const shapes = [
    () => new THREE.OctahedronGeometry(0.04).scale(1, 1.4, 1),
    () => new THREE.BoxGeometry(0.05, 0.05, 0.05).rotateX(Math.PI / 4).rotateZ(Math.PI / 4),
    () => new THREE.TetrahedronGeometry(0.05),
    () => new THREE.DodecahedronGeometry(0.035),
  ];
  const geo = shapes[index % shapes.length]().scale(1.5, 1.5, 1.5);
  // A softer glow than a dragonshard, so the colour survives tone mapping.
  const gem = mat(`badge${color}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.3 }));
  const g = build([[geo, gem], [new THREE.TorusGeometry(0.07, 0.007, 4, 18).rotateX(Math.PI / 2).translate(0, -0.075, 0), brass()]]);
  g.position.set(-0.34, 0.36, 0.04);
  return { bone: 'spine_03', mesh: g };
}
