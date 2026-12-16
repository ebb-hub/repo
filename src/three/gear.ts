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
  'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', 'Knife', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Longbow', 'Throwable',
] as const;
export type PropId = (typeof PROPS)[number];

export type GearId = 'helm' | 'cuirass' | 'warforged' | 'mask' | 'circlet' | 'mantle' | 'horns';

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

function crossbow(big: boolean): Part[] {
  // Crossbows sit in a pistol grip: the stock runs along the fingers (+Y) rather than out of the thumb.
  const L = big ? 0.62 : 0.4;
  const parts: Part[] = [
    [box(0.045, L, 0.05, 0, L / 2 - 0.08, 0.02), darkWood()],
    [box(0.04, 0.12, 0.04, 0, -0.02, -0.03).rotateX(0.5), darkWood()],
    [box(big ? 0.62 : 0.42, 0.03, 0.025, 0, L - 0.12, 0.03), steel()],
    [box(0.012, big ? 0.6 : 0.4, 0.006, 0, L - 0.16, 0.06).rotateZ(Math.PI / 2).translate(0, 0, 0), string()],
    [box(0.025, 0.05, 0.03, 0, L - 0.06, 0.06), brass()],
  ];
  // Arms bend back a little at the tips.
  const tip = big ? 0.31 : 0.21;
  parts.push([box(0.06, 0.025, 0.025, tip, L - 0.15, 0.03, 0.4), steel()], [box(0.06, 0.025, 0.025, -tip, L - 0.15, 0.03, -0.4), steel()]);
  return parts;
}

function longbow(): Part[] {
  // Held upright: the bow stave runs along the fist (X), the string sits toward the archer.
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.75, 0, 0.12), new THREE.Vector3(0, 0, -0.16), new THREE.Vector3(0.75, 0, 0.12));
  return [
    [new THREE.TubeGeometry(curve, 20, 0.016, 6), darkWood()],
    [rod(0.022, 0.14, 0), leather()],
    [new THREE.CylinderGeometry(0.003, 0.003, 1.5, 4).rotateZ(Math.PI / 2).translate(0, 0, 0.12), string()],
  ];
}

const builders: Record<PropId, () => Part[]> = {
  '1H_Sword': () => sword(0.82, 0.05),
  '1H_Sword_Offhand': () => sword(0.7, 0.045),
  '2H_Sword': () => sword(1.35, 0.065),
  Rapier: () => [...grip(0.11), [new THREE.TorusGeometry(0.06, 0.007, 6, 16, Math.PI).rotateY(Math.PI / 2).translate(0.05, 0, 0), brass()], ...guard(0.06, 0.2), [blade(0.07, 0.95, 0.016, 0.006, 0.05), steel()]],
  Knife: () => [...grip(0.09, false), ...guard(0.05, 0.08), [blade(0.06, 0.34, 0.035, 0.008, 0.06), steel()]],
  Knife_Offhand: () => [...grip(0.09, false), ...guard(0.05, 0.08), [blade(0.06, 0.34, 0.035, 0.008, 0.06), steel()]],
  '1H_Axe': () => axe(0.62, false),
  '1H_Axe_Offhand': () => axe(0.55, false),
  '2H_Axe': () => axe(1.1, true),
  Mace: () => [[rod(0.016, 0.55, 0.15), darkWood()], [new THREE.IcosahedronGeometry(0.06, 0).translate(0.45, 0, 0), steel()], [box(0.1, 0.03, 0.14, 0.45), steel()], [box(0.1, 0.14, 0.03, 0.45), steel()]],
  Warhammer: () => [[rod(0.018, 0.85, 0.28), wood()], [box(0.09, 0.22, 0.08, 0.65), steel()], [box(0.05, 0.05, 0.1, 0.65, 0.12), brass()]],
  Glaive: () => [[rod(0.017, 1.6, 0.35), darkWood()], [blade(1.12, 1.6, 0.09, 0.012, 0.18), steel()], [box(0.04, 0.12, 0.05, 1.12), brass()]],
  Mug: () => [[new THREE.CylinderGeometry(0.045, 0.04, 0.12, 12).translate(0.06, 0, 0), wood()], [new THREE.TorusGeometry(0.03, 0.008, 6, 10).translate(0.06, 0, -0.045), brass()]],
  Spellbook: () => [[box(0.2, 0.26, 0.05, 0.08, 0.05, 0), mat('tome', () => new THREE.MeshStandardMaterial({ color: 0x5a1a22, roughness: 0.7 }))], [box(0.19, 0.25, 0.04, 0.086, 0.05, 0), parchment()], [box(0.05, 0.05, 0.055, 0.08, 0.05, 0), brass()]],
  Spellbook_open: () => [[box(0.36, 0.26, 0.012, 0.1, 0.06, 0), mat('tome', () => new THREE.MeshStandardMaterial({ color: 0x5a1a22, roughness: 0.7 }))], [box(0.34, 0.24, 0.02, 0.1, 0.06, 0.012), parchment()], [box(0.05, 0.04, 0.01, 0.1, 0.1, 0.024), shard(0xc56bff)]],
  '1H_Wand': () => [[rod(0.01, 0.34, 0.1, 8, 0.007), darkWood()], [box(0.035, 0.035, 0.035, 0.0), brass()], [new THREE.OctahedronGeometry(0.025).scale(1.6, 1, 1).translate(0.29, 0, 0), shard()]],
  '2H_Staff': () => [[rod(0.019, 1.75, 0.3, 8, 0.015), darkWood()], [new THREE.TorusGeometry(0.06, 0.009, 6, 16).rotateY(Math.PI / 2).translate(1.2, 0, 0), brass()], [new THREE.OctahedronGeometry(0.05).scale(1.6, 1, 1).translate(1.24, 0, 0), shard()]],
  '1H_Crossbow': () => crossbow(false),
  '2H_Crossbow': () => crossbow(true),
  Longbow: longbow,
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
  if (/Crossbow/.test(id)) return { bone: 'hand_r', pos: [0, 0.05, -0.04], rot: [0, 0, 0] };
  if (id === 'Longbow') return { bone: 'hand_l', pos: [0, 0.08, 0], rot: [0, Math.PI, 0] };
  if (/Spellbook/.test(id)) return { bone: 'hand_l', pos: [0, 0.1, -0.03], rot: [0, Math.PI, 0] };
  // Staves and polearms stand upright through the fist, like a walking staff, rather than out of the thumb.
  if (id === '2H_Staff' || id === 'Glaive' || id === '2H_Axe' || id === 'Warhammer' || id === '2H_Sword') return { bone: 'hand_r', pos: [0, 0.085, 0.015], rot: [0, 0, -Math.PI / 2] };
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
