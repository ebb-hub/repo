import * as THREE from 'three';
import { gfx } from './quality';
import { blockCentre } from './streets';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Procedural Art Deco kit: materials, canvas textures, towers, a skyline, lamps, and an airship.
 * The palette leans on undersea teal and brass (BioShock) and warm noir amber (Grim Fandango).
 */
export const PALETTE = {
  night: 0x070b16,
  deep: 0x0a1a24,
  teal: 0x2bb3a3,
  tealDeep: 0x0f3a40,
  brass: 0xb8892f,
  gold: 0xd4af37,
  amber: 0xffb45a,
  cream: 0xf2e6c9,
  stone: 0x1c2436,
  stoneLight: 0x2a344c,
  crimson: 0xd0463b,
  neonPink: 0xff5d8f,
};

let envTex: THREE.Texture | null = null;
/** A soft studio reflection map so brass actually reads as metal. */
export function environment(renderer: THREE.WebGLRenderer): THREE.Texture {
  if (envTex) return envTex;
  const pmrem = new THREE.PMREMGenerator(renderer);
  envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return envTex;
}

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

const css = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

export function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// ------------------------------------------------------------ textures

const cache = new Map<string, THREE.Texture>();
export function cached(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}

/** Terrazzo floor tile with a brass inlay border and a quarter sunburst in one corner. */
export function floorTexture(alt: boolean): THREE.Texture {
  return cached(`floor${alt}`, () =>
    canvasTexture(256, 256, (g) => {
      g.fillStyle = alt ? '#13232c' : '#172b33';
      g.fillRect(0, 0, 256, 256);
      const r = rng(alt ? 11 : 23);
      for (let i = 0; i < 900; i++) {
        g.fillStyle = css([0x2c4a52, 0x0c1a20, 0x3a5a5e, 0x5a4a2a][Math.floor(r() * 4)], 0.6);
        g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 3);
      }
      g.strokeStyle = css(PALETTE.gold, 0.55);
      g.lineWidth = 4;
      g.strokeRect(4, 4, 248, 248);
      g.lineWidth = 1.5;
      g.strokeStyle = css(PALETTE.gold, 0.35);
      g.strokeRect(14, 14, 228, 228);
      if (alt) {
        g.strokeStyle = css(PALETTE.gold, 0.3);
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * (Math.PI / 2);
          g.beginPath();
          g.moveTo(14, 14);
          g.lineTo(14 + Math.cos(a) * 70, 14 + Math.sin(a) * 70);
          g.stroke();
        }
        g.beginPath();
        g.arc(14, 14, 70, 0, Math.PI / 2);
        g.stroke();
      }
    }),
  );
}

/** A tower face: dark stone with fluted columns and lit windows. Returns colour and glow maps. */
export function facadeTextures(seed: number): { map: THREE.Texture; glow: THREE.Texture } {
  const r1 = rng(seed);
  const lit: [number, number, number][] = [];
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 6; x++) {
      const v = r1();
      if (v > 0.55) lit.push([x, y, v > 0.92 ? PALETTE.teal : PALETTE.amber]);
    }
  const draw = (glow: boolean) => (g: CanvasRenderingContext2D) => {
    g.fillStyle = glow ? '#000' : '#1a2234';
    g.fillRect(0, 0, 128, 256);
    if (!glow) {
      for (let x = 0; x < 128; x += 21) {
        g.fillStyle = '#232d44';
        g.fillRect(x + 2, 0, 3, 256);
      }
    }
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 6; x++) {
        const l = lit.find((p) => p[0] === x && p[1] === y);
        g.fillStyle = l ? css(l[2], glow ? 1 : 0.9) : glow ? '#000' : '#0b1020';
        g.fillRect(6 + x * 21, 6 + y * 16, 12, 9);
      }
  };
  return {
    map: cached(`facade${seed}`, () => canvasTexture(128, 256, draw(false))),
    glow: cached(`facadeGlow${seed}`, () => canvasTexture(128, 256, draw(true))),
  };
}

/** Relief panel for battlefield pillars: chevrons and a sunburst over a vertical flute. */
export function panelTexture(): THREE.Texture {
  return cached('panel', () =>
    canvasTexture(128, 256, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#2a3550');
      grad.addColorStop(1, '#151c2c');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 256);
      g.strokeStyle = css(PALETTE.gold, 0.7);
      g.lineWidth = 3;
      g.strokeRect(6, 6, 116, 244);
      g.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(16, 40 + i * 12);
        g.lineTo(64, 20 + i * 12);
        g.lineTo(112, 40 + i * 12);
        g.stroke();
      }
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI + (i / 10) * Math.PI;
        g.beginPath();
        g.moveTo(64, 236);
        g.lineTo(64 + Math.cos(a) * 46, 236 + Math.sin(a) * 46);
        g.stroke();
      }
      g.fillStyle = css(PALETTE.gold, 0.18);
      for (let x = 24; x < 110; x += 16) g.fillRect(x, 96, 4, 110);
    }),
  );
}

// ------------------------------------------------------------ materials

const mats = new Map<string, THREE.Material>();
export function mat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = mats.get(key) as T | undefined;
  if (!m) mats.set(key, (m = make()));
  return m;
}

export const brass = () => mat('brass', () => new THREE.MeshStandardMaterial({ color: PALETTE.brass, metalness: 0.95, roughness: 0.32 }));
export const darkBrass = () => mat('darkBrass', () => new THREE.MeshStandardMaterial({ color: 0x6a4e1e, metalness: 0.9, roughness: 0.45 }));
export const stone = () => mat('stone', () => new THREE.MeshStandardMaterial({ color: PALETTE.stone, roughness: 0.85, metalness: 0.1 }));
export const stoneLight = () => mat('stoneLight', () => new THREE.MeshStandardMaterial({ color: PALETTE.stoneLight, roughness: 0.8, metalness: 0.15 }));
export const panel = () => mat('panel', () => new THREE.MeshStandardMaterial({ map: panelTexture(), roughness: 0.7, metalness: 0.25 }));
export const glowMat = (color: number, intensity = 2.2) =>
  mat(`glow${color}${intensity}`, () => new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 1 }));
export const leaf = () => mat('leaf', () => new THREE.MeshStandardMaterial({ color: 0x2f6b4a, roughness: 0.9, flatShading: true }));
export const velvet = (color: number) => mat(`velvet${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));

// ------------------------------------------------------------ builders

const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};
export { box };

/** A battlefield pillar: relief panels, a brass cap, and a stepped crown. Origin at the floor centre. */
export function pillar(h: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.96, h, 0.96, panel()));
  g.add(box(1.0, 0.08, 1.0, brass(), 0, h - 0.02, 0));
  g.add(box(1.0, 0.12, 1.0, darkBrass(), 0, 0, 0));
  if (h > 1) {
    g.add(box(0.62, 0.22, 0.62, stoneLight(), 0, h + 0.06, 0));
    g.add(box(0.66, 0.04, 0.66, brass(), 0, h + 0.28, 0));
    g.add(box(0.3, 0.18, 0.3, stoneLight(), 0, h + 0.32, 0));
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), glowMat(PALETTE.amber, 3));
    orb.position.set(0, h + 0.58, 0);
    g.add(orb);
  }
  // Brass fins down each corner.
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(box(0.05, h - 0.1, 0.05, brass(), x * 0.48, 0.05, z * 0.48));
  return g;
}

/** Low cover: a brass planter with a clipped hedge, or a deco bench. */
export function planter(seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed + 3);
  if (r() > 0.4) {
    g.add(box(0.84, 0.42, 0.84, darkBrass()));
    g.add(box(0.88, 0.05, 0.88, brass(), 0, 0.42, 0));
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + r() * 0.08, 0), leaf());
      b.position.set((r() - 0.5) * 0.4, 0.58 + r() * 0.08, (r() - 0.5) * 0.4);
      b.castShadow = true;
      g.add(b);
    }
  } else {
    g.add(box(0.9, 0.3, 0.6, velvet(0x6a1e2a)));
    g.add(box(0.9, 0.3, 0.14, velvet(0x5a1822), 0, 0.3, -0.23));
    g.add(box(0.94, 0.05, 0.64, brass(), 0, 0.3, 0));
    g.add(box(0.06, 0.55, 0.6, brass(), -0.45, 0, 0));
    g.add(box(0.06, 0.55, 0.6, brass(), 0.45, 0, 0));
    g.rotation.y = Math.floor(r() * 4) * (Math.PI / 2);
  }
  return g;
}

/** A deco street lamp with a glowing globe. Lights are added by the caller to keep the count down. */
export function lamp(h = 1.5): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, h, 8), brass());
  pole.position.y = h / 2;
  pole.castShadow = true;
  g.add(pole);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), glowMat(PALETTE.amber, 3.5));
  globe.position.y = h + 0.08;
  g.add(globe);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.12, 8), brass());
  cap.position.y = h + 0.22;
  g.add(cap);
  return g;
}

/** A brass railing between two points, along the edge of a drop. */
export function railing(a: THREE.Vector3, b: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  const len = a.distanceTo(b);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), brass());
  top.position.copy(mid).setY(0.42);
  top.lookAt(b.x, 0.42, b.z);
  top.rotateX(Math.PI / 2);
  g.add(top);
  for (let i = 0; i <= 2; i++) {
    const p = a.clone().lerp(b, i / 2);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 6), brass());
    post.position.set(p.x, 0.21, p.z);
    g.add(post);
  }
  return g;
}

/** One shared material per facade style. */
export function facadeMaterial(variant: number): THREE.MeshStandardMaterial {
  return mat(`facade${variant}`, () => {
    const { map, glow } = facadeTextures(variant);
    for (const t of [map, glow]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.85 });
  });
}

/**
 * Bakes every static mesh under `root` into one mesh per material, cutting draw calls by
 * an order of magnitude. Meshes marked `userData.keep` (moving parts, click targets) are left alone.
 */
export function freeze(root: THREE.Object3D, castShadow = true): THREE.Object3D {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const victims: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    for (let p: THREE.Object3D | null = mesh; p && p !== root; p = p.parent) if (p.userData.keep) return;
    if (Array.isArray(mesh.material)) return;
    let geo = mesh.geometry.clone();
    if (geo.index) geo = geo.toNonIndexed();
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    if (!geo.getAttribute('uv') || !geo.getAttribute('normal')) return;
    geo.applyMatrix4(inv.clone().multiply(mesh.matrixWorld));
    const list = groups.get(mesh.material) ?? [];
    list.push(geo);
    groups.set(mesh.material, list);
    victims.push(mesh);
  });
  for (const v of victims) v.removeFromParent();
  for (const [material, geos] of groups) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}

/** A distant tower with a stepped crown and a spire. */
export function tower(seed: number, height: number, width: number): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const m = facadeMaterial(1 + Math.floor(r() * 6));
  // Window repeats are baked into the UVs so every tower of a style shares one material (and can be merged).
  const tiled = (w: number, h: number) => {
    const geo = new THREE.BoxGeometry(w, h, w);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const rx = Math.max(1, Math.round(w / 3));
    const ry = Math.max(1, Math.round(h / 9));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rx, uv.getY(i) * ry);
    return geo;
  };
  const body = new THREE.Mesh(tiled(width, height), m);
  body.position.y = height / 2;
  g.add(body);
  let y = height;
  let w = width;
  const steps = 1 + Math.floor(r() * 3);
  for (let i = 0; i < steps; i++) {
    w *= 0.72;
    const h = height * (0.06 + r() * 0.06);
    const s = new THREE.Mesh(tiled(w, h), m);
    s.position.y = y + h / 2;
    g.add(s);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, h * 0.08, w * 1.04), brass());
    trim.position.y = y;
    g.add(trim);
    y += h;
  }
  if (r() > 0.35) {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.3, height * 0.18, 4), brass());
    spire.position.y = y + height * 0.09;
    spire.rotation.y = Math.PI / 4;
    g.add(spire);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.15, w * 0.05), 8, 6), glowMat(r() > 0.5 ? PALETTE.crimson : PALETTE.teal, 4));
    tip.position.y = y + height * 0.18;
    g.add(tip);
  }
  return g;
}

/**
 * A ring of towers around a centre. Every tower stands on the street grid at `ground` (relative
 * to the group), each in its own city block, so the streets below run between them.
 */
export function skyline(center: THREE.Vector3, inner: number, outer: number, count: number, seed = 5, arc: [number, number] = [0, Math.PI * 2], ground = -30): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const used = new Set<string>();
  for (let i = 0; i < count; i++) {
    const a = arc[0] + r() * (arc[1] - arc[0]);
    const d = inner + r() * (outer - inner);
    const lift = r() * 10;
    const h = 18 + r() * 40 + lift;
    const w = 2.5 + r() * 4;
    const [bx, bz] = blockCentre(center.x + Math.cos(a) * d, center.z + Math.sin(a) * d);
    const k = `${bx},${bz}`;
    if (used.has(k)) continue;
    used.add(k);
    const t = tower(seed * 100 + i, h, Math.min(w, 9));
    t.position.set(bx, ground, bz);
    t.rotation.y = Math.floor(r() * 4) * (Math.PI / 2);
    g.add(t);
  }
  freeze(g, false);
  return g;
}

/** Searchlight beams sweeping the clouds, a staple of deco city skylines. */
export function searchlight(color = 0xfff0c0, length = 160): THREE.Mesh {
  // Long enough to leave the top of the screen; the beam fades softly towards its far end.
  const geo = new THREE.ConeGeometry(length * 0.055, length, 20, 1, true);
  geo.translate(0, -length / 2, 0);
  const fade = cached('beamFade', () =>
    canvasTexture(4, 128, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, 'rgb(255,255,255)');
      grad.addColorStop(0.55, 'rgb(150,150,150)');
      grad.addColorStop(1, 'rgb(60,60,60)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 4, 128);
    }),
  );
  const m = new THREE.MeshBasicMaterial({ color, alphaMap: fade, transparent: true, opacity: 0.055, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  return new THREE.Mesh(geo, m);
}

/** An elemental-bound airship: a brass-trimmed hull, a deck cabin, and a ring of fire around it. */
/** Flowing fire for an elemental ring: flame tongues scroll around the hoop and flicker. */
function fireMaterial(core: boolean): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vRim;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vec3 n = normalize(normalMatrix * normal);
        vRim = abs(dot(n, normalize(-mv.xyz)));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying float vRim;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        // u runs around the hoop, v around the tube.
        vec2 p = vec2(vUv.x * 48.0 - time * 3.0, vUv.y * 3.0 + time * 1.7);
        float n = noise(p) * 0.6 + noise(p * 2.3 + 7.0) * 0.4;
        float body = ${core ? 'pow(vRim, 1.5)' : 'pow(vRim, 3.0)'};
        float heat = ${core ? 'clamp(body * (0.6 + n * 0.8), 0.0, 1.0)' : 'clamp(body * (n * 2.2 - 0.55), 0.0, 1.0)'};
        vec3 col = mix(vec3(0.9, 0.12, 0.02), vec3(1.0, 0.55, 0.12), smoothstep(0.2, 0.6, heat));
        col = mix(col, vec3(1.0, 0.95, 0.8), smoothstep(0.7, 1.0, heat));
        gl_FragColor = vec4(col * ${core ? '1.5' : '1.2'}, heat * ${core ? '0.9' : '0.8'});
      }`,
  });
  return m;
}

/**
 * A lightning-galleon style airship: a long lacquered hull with gold scrollwork, a raised stern castle,
 * and a vertical ring of elemental fire held around the midship by four curved brass arms.
 * The bow points along +x.
 */
export function airship(): { group: THREE.Group; ring: THREE.Object3D; deckY: number; nest: THREE.Vector3 } {
  const g = new THREE.Group();
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x8e2a1c, roughness: 0.45, metalness: 0.15, side: THREE.DoubleSide });
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.8 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x4a2e1c, roughness: 0.85 });

  // Hull: a lathe along x, fuller at the stern and drawn to a point at the bow.
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const r = Math.pow(Math.sin(Math.PI * (0.18 + 0.82 * t)), 0.6) * (1 - t * 0.25) * 0.95 + 0.03;
    pts.push(new THREE.Vector2(r, t * 7.6 - 3.8));
  }
  // Lower half only (the deck closes the top); turning it on z lays the lathe's axis along x.
  const hullGeo = new THREE.LatheGeometry(pts, 24, 0, Math.PI);
  const hull = new THREE.Mesh(hullGeo, lacquer);
  hull.rotation.z = -Math.PI / 2;
  hull.scale.set(1.45, 1, 0.92);
  hull.position.y = 0.3;
  hull.castShadow = true;
  g.add(hull);
  // Close the blunt stern.
  const r0 = pts[0].x;
  const transom = new THREE.Mesh(new THREE.CircleGeometry(r0, 16, Math.PI, Math.PI), lacquer);
  transom.rotation.y = Math.PI / 2;
  transom.scale.set(0.92, 1.45, 1);
  transom.position.set(-3.8, 0.3, 0);
  g.add(transom);
  // The hull's half-width at a given x, from the lathe profile (the deck, rails and arms all follow it).
  const halfW = (x: number): number => {
    const t = THREE.MathUtils.clamp((x + 3.8) / 7.6, 0, 1);
    const f = t * 16;
    const i = Math.min(15, Math.floor(f));
    return THREE.MathUtils.lerp(pts[i].x, pts[i + 1].x, f - i) * 0.92;
  };
  const hullDepth = (x: number): number => (halfW(x) / 0.92) * 1.45;
  const DECK = 0.36;
  // Gold wale stripes that follow the hull's curve.
  for (const [dy, inset] of [[-0.12, 1.0], [-0.42, 0.93]] as const) {
    for (const side of [-1, 1]) {
      const line: THREE.Vector3[] = [];
      for (let x = -3.75; x <= 3.4; x += 0.25) line.push(new THREE.Vector3(x, 0.3 + dy * Math.min(1, halfW(x) / 0.7), side * (halfW(x) * inset + 0.012)));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 40, 0.025, 5), brass()));
    }
  }
  // Keel: a thin fin that runs along the hull's underside instead of hanging below it.
  const keelShape = new THREE.Shape();
  const keelXs: number[] = [];
  for (let x = -3.6; x <= 2.6; x += 0.2) keelXs.push(x);
  keelShape.moveTo(keelXs[0], 0.3 - hullDepth(keelXs[0]) + 0.1);
  for (const x of keelXs) keelShape.lineTo(x, 0.3 - hullDepth(x) - 0.12 * Math.min(1, (2.6 - x) / 1.2));
  for (const x of [...keelXs].reverse()) keelShape.lineTo(x, 0.3 - hullDepth(x) + 0.1);
  const keel = new THREE.Mesh(new THREE.ExtrudeGeometry(keelShape, { depth: 0.07, bevelEnabled: false }), darkWood);
  keel.position.z = -0.035;
  g.add(keel);
  // Deck: shaped to the hull, so it tapers to the bow instead of being a plank.
  const deckShape = new THREE.Shape();
  const deckXs: number[] = [];
  for (let x = -3.8; x <= 3.65; x += 0.15) deckXs.push(x);
  deckShape.moveTo(deckXs[0], -halfW(deckXs[0]));
  for (const x of deckXs) deckShape.lineTo(x, -halfW(x));
  for (const x of [...deckXs].reverse()) deckShape.lineTo(x, halfW(x));
  const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.08, bevelEnabled: false });
  deckGeo.rotateX(Math.PI / 2);
  const deck = new THREE.Mesh(deckGeo, wood);
  deck.position.y = DECK;
  deck.receiveShadow = true;
  g.add(deck);
  // Rails that follow the deck edge to the bow.
  for (const side of [-1, 1]) {
    const top: THREE.Vector3[] = [];
    for (let x = -2.2; x <= 3.3; x += 0.25) top.push(new THREE.Vector3(x, DECK + 0.32, side * (halfW(x) - 0.05)));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), 40, 0.028, 6), brass()));
    for (let x = -2.2; x <= 3.3; x += 0.45) g.add(box(0.03, 0.32, 0.03, brass(), x, DECK, side * (halfW(x) - 0.05)));
  }
  // Bowsprit, ending in a brass finial.
  const sprit = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 2.0, 8), brass());
  // Starts at the very tip of the bow and points out and up.
  sprit.rotation.z = -(Math.PI / 2 - 0.35);
  sprit.position.set(3.6 + 0.94, 0.3 + 0.34, 0);
  g.add(sprit);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), brass());
  finial.position.set(5.48, 0.98, 0);
  g.add(finial);
  // Stern castle: a house that follows the hull's rounded stern, a domed cabin, and a crow's nest on the mast.
  const houseShape = (inset: number): THREE.Shape => {
    const sh = new THREE.Shape();
    const xs: number[] = [];
    for (let x = -3.8; x <= -2.2001; x += 0.1) xs.push(x);
    sh.moveTo(xs[0], -(halfW(xs[0]) - inset));
    for (const x of xs) sh.lineTo(x, -(halfW(x) - inset));
    for (const x of [...xs].reverse()) sh.lineTo(x, halfW(x) - inset);
    return sh;
  };
  const houseGeo = (inset: number, h: number) => {
    const geo = new THREE.ExtrudeGeometry(houseShape(inset), { depth: h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  const house = new THREE.Mesh(houseGeo(0.03, 0.5), lacquer);
  house.position.y = DECK;
  house.castShadow = true;
  g.add(house);
  const trim = new THREE.Mesh(houseGeo(-0.04, 0.06), brass());
  trim.position.y = DECK + 0.5;
  g.add(trim);
  const domeR = Math.min(0.58, halfW(-3.0) - 0.08);
  const cabin = new THREE.Mesh(new THREE.CylinderGeometry(domeR, domeR, 1.2, 20, 1, false, 0, Math.PI), lacquer);
  cabin.rotation.set(0, 0, Math.PI / 2);
  cabin.rotation.order = 'ZYX';
  cabin.position.set(-3.0, DECK + 0.56, 0);
  g.add(cabin);
  // Windows sit on the curved wall.
  for (let i = 0; i < 3; i++) {
    const x = -3.4 + i * 0.4;
    for (const side of [-1, 1]) {
      const w = box(0.2, 0.22, 0.02, glowMat(PALETTE.amber, 2.5), x, DECK + 0.14, side * (halfW(x) - 0.02));
      w.rotation.y = side * Math.atan2(halfW(x + 0.05) - halfW(x - 0.05), 0.1);
      g.add(w);
    }
  }
  // Mast rising through the dome, with a crow's nest a ranged soldier can stand in.
  const MX = -3.25;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 3.1, 8), darkWood);
  mast.position.set(MX, DECK + 0.56 + 1.55, 0);
  g.add(mast);
  // The nest sits right on the crown of the domed roof.
  const NEST = DECK + 0.56 + domeR + 0.04;
  const nestFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.08, 16), wood);
  nestFloor.position.set(MX, NEST, 0);
  g.add(nestFloor);
  const nestWall = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.42, 0.34, 18, 1, true), lacquer);
  nestWall.position.set(MX, NEST + 0.2, 0);
  g.add(nestWall);
  const nestRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.03, 6, 24), brass());
  nestRim.rotation.x = Math.PI / 2;
  nestRim.position.set(MX, NEST + 0.37, 0);
  g.add(nestRim);
  // A brass collar where the nest meets the roof.
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.08, 16), brass());
  collar.position.set(MX, NEST - 0.07, 0);
  g.add(collar);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 10), brass());
  cap.position.set(MX, DECK + 3.75, 0);
  g.add(cap);
  // A pennant that ripples in the wind (kept out of freeze() so it can move).
  const flagGeo = new THREE.PlaneGeometry(0.8, 0.28, 16, 3);
  const flagBase = Float32Array.from(flagGeo.attributes.position.array as Float32Array);
  const flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({ color: 0x3fa7b0, side: THREE.DoubleSide, emissive: 0x0a2a2a, roughness: 0.8 }));
  flag.position.set(MX + 0.4, DECK + 3.45, 0);
  flag.userData.keep = true;
  flag.frustumCulled = false;
  flag.onBeforeRender = () => {
    const t = performance.now() / 1000;
    const pos = flagGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = flagBase[i * 3] + 0.4; // 0 at the mast, 0.8 at the tip
      const k = x / 0.8;
      pos.setZ(i, Math.sin(x * 9 - t * 7) * 0.07 * k + Math.sin(x * 4 - t * 3) * 0.04 * k);
      pos.setY(i, flagBase[i * 3 + 1] - k * k * 0.04 + Math.sin(x * 6 - t * 5) * 0.015 * k);
    }
    pos.needsUpdate = true;
    flagGeo.computeVertexNormals();
  };
  g.add(flag);
  // Forward cabin, sitting on the deck.
  // Sized to fit between the rails where the bow narrows.
  const fwdW = 2 * (halfW(2.2) - 0.2);
  g.add(box(1.0, 0.5, fwdW, lacquer, 1.6, DECK, 0));
  g.add(box(1.08, 0.05, fwdW + 0.08, brass(), 1.6, DECK + 0.5, 0));
  for (const side of [-1, 1]) g.add(box(0.6, 0.18, 0.02, glowMat(PALETTE.amber, 2.2), 1.6, DECK + 0.2, side * (fwdW / 2 + 0.01)));
  // Rudder hung on the transom.
  const rudderShape = new THREE.Shape();
  rudderShape.moveTo(0, 0);
  rudderShape.lineTo(-0.32, -0.1);
  rudderShape.lineTo(-0.36, -0.6);
  rudderShape.lineTo(0, -0.72);
  const rudder = new THREE.Mesh(new THREE.ExtrudeGeometry(rudderShape, { depth: 0.06, bevelEnabled: false }), darkWood);
  rudder.position.set(-3.78, 0.0, -0.03);
  g.add(rudder);
  // The elemental ring: vertical, wrapped around the midship, held by four arms that end in claws.
  const RX = -0.6;
  const R = 2.15;
  const CY = 0.15;
  const arms = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const dir = new THREE.Vector3(0, Math.sin(a), Math.cos(a));
    // Upper arms rise from the deck edge, lower arms from the hull's flank; both are bolted to a brass plate.
    const ax = RX + 0.55;
    const upper = dir.y > 0;
    const from = new THREE.Vector3(ax, upper ? DECK + 0.05 : 0.3 - hullDepth(ax) * 0.45, Math.sign(dir.z) * (upper ? halfW(ax) - 0.02 : halfW(ax) * 0.9));
    const to = new THREE.Vector3(RX, CY + dir.y * (R - 0.12), dir.z * (R - 0.12));
    const mid = new THREE.Vector3(RX + 0.55, CY + dir.y * 1.45, dir.z * 1.45);
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.07, 8), brass());
    arm.castShadow = true;
    arms.add(arm);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), darkBrass());
    plate.position.copy(from);
    plate.lookAt(new THREE.Vector3(ax, upper ? DECK + 1 : CY, upper ? from.z : 0));
    plate.rotateX(Math.PI / 2);
    arms.add(plate);
    const claw = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12, Math.PI * 1.3), brass());
    claw.position.copy(to);
    claw.lookAt(new THREE.Vector3(RX, CY, 0));
    arms.add(claw);
  }
  g.add(arms);
  const ring = new THREE.Group();
  ring.position.set(RX, CY, 0);
  ring.rotation.y = Math.PI / 2; // torus lies in the y/z plane: a hoop the ship flies through
  const core = new THREE.Mesh(new THREE.TorusGeometry(R, 0.09, 10, 96), fireMaterial(true));
  const flames = new THREE.Mesh(new THREE.TorusGeometry(R, 0.34, 12, 128), fireMaterial(false));
  const mats = [core.material, flames.material] as THREE.ShaderMaterial[];
  core.onBeforeRender = () => {
    const t = performance.now() / 1000;
    for (const m of mats) m.uniforms.time.value = t;
  };
  ring.add(core, flames);
  g.add(ring);
  return { group: g, ring, deckY: DECK, nest: new THREE.Vector3(MX, NEST + 0.04, 0) };
}

/** A soft cloud billboard. */
export function cloudTexture(): THREE.Texture {
  return cached('cloud', () =>
    canvasTexture(256, 128, (g) => {
      const r = rng(9);
      for (let i = 0; i < 18; i++) {
        const x = 40 + r() * 176;
        const y = 50 + r() * 40;
        const rad = 20 + r() * 34;
        const grad = g.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, 'rgba(200,190,220,0.35)');
        grad.addColorStop(1, 'rgba(200,190,220,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 128);
      }
    }),
  );
}

export function clouds(count: number, spread: number, y: number, seed = 3): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const m = new THREE.SpriteMaterial({ map: cloudTexture(), color: 0x6a6090, transparent: true, depthWrite: false, opacity: 0.8 });
  for (let i = 0; i < count; i++) {
    const s = new THREE.Sprite(m);
    s.position.set((r() - 0.5) * spread, y + (r() - 0.5) * 6, (r() - 0.5) * spread);
    s.scale.set(14 + r() * 16, 6 + r() * 6, 1);
    g.add(s);
  }
  return g;
}

/** Vertical gradient sky on a big inverted sphere. */
export function sky(top: number, horizon: number, bottom: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(400, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) }, bottom: { value: new THREE.Color(bottom) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader:
      'uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; varying vec3 vP; void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(horizon, top, pow(h, 0.6)) : mix(horizon, bottom, pow(-h, 0.5)); gl_FragColor = vec4(c, 1.0); }',
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = -1;
  return mesh;
}

/** Renderer with the colour pipeline every view shares. */
export function makeRenderer(canvas?: HTMLCanvasElement): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ antialias: true, canvas, powerPreference: 'high-performance' });
  const q = gfx();
  r.setPixelRatio(Math.min(window.devicePixelRatio, q.maxPixelRatio));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 0.95;
  r.shadowMap.enabled = q.shadows;
  r.shadowMap.type = q.level === 'high' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  return r;
}

// ------------------------------------------------------------ night sky and air traffic

/** Deep blue night: gradient dome and a field of stars. */
export function nightSky(): THREE.Group {
  const g = new THREE.Group();
  g.add(sky(0x03061a, 0x1c3366, 0x070c22));
  const r = rng(77);
  const pts: number[] = [];
  for (let i = 0; i < 900; i++) {
    const a = r() * Math.PI * 2;
    const h = 0.08 + r() * 0.9;
    const rad = 380;
    pts.push(Math.cos(a) * Math.cos(h) * rad, Math.sin(h) * rad, Math.sin(a) * Math.cos(h) * rad);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.4, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
  g.add(stars);
  return g;
}

function adTexture(text: string, color: string): THREE.Texture {
  return cached(`ad${text}`, () =>
    canvasTexture(256, 64, (g) => {
      g.fillStyle = '#0a0d18';
      g.fillRect(0, 0, 256, 64);
      g.strokeStyle = color;
      g.lineWidth = 4;
      g.strokeRect(4, 4, 248, 56);
      g.fillStyle = color;
      g.font = 'bold 30px "Limelight", serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 128, 34);
    }),
  );
}

const ADS: [string, string][] = [
  ['HOUSE CANNITH', '#ffb45a'],
  ['ORIEN POST', '#5ff0dc'],
  ['GOLD DRAGON INN', '#ffd27a'],
  ['SHARN SKYCOACH', '#ff7a9a'],
];

/** A zeppelin (long, with a gondola) or a blimp (short, carrying a glowing advert). */
export function dirigible(seed: number, kind: 'zeppelin' | 'blimp'): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const len = kind === 'zeppelin' ? 9 + r() * 5 : 4.5 + r() * 2;
  const rad = kind === 'zeppelin' ? len * 0.15 : len * 0.24;
  const skin = new THREE.MeshStandardMaterial({ color: kind === 'zeppelin' ? 0x8a8f9e : [0x7a3a3a, 0x3a5a7a, 0x8a7a4a][Math.floor(r() * 3)], roughness: 0.6, metalness: 0.3 });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), skin);
  hull.scale.set(len / 2, rad, rad);
  g.add(hull);
  // Ribs on the zeppelin's frame.
  if (kind === 'zeppelin') {
    for (let i = -3; i <= 3; i++) {
      const x = (i / 4) * (len / 2);
      const k = Math.sqrt(Math.max(0, 1 - (x / (len / 2)) ** 2));
      const rib = new THREE.Mesh(new THREE.TorusGeometry(rad * k * 1.01, 0.03, 4, 24), darkBrass());
      rib.rotation.y = Math.PI / 2;
      rib.position.x = x;
      g.add(rib);
    }
  }
  for (const [ry, rz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(len * 0.16, 0.04, rad * 0.9), skin);
    fin.position.set(-len * 0.42, ry * rad * 0.7, rz * rad * 0.7);
    if (ry) fin.rotation.x = Math.PI / 2;
    g.add(fin);
  }
  const gondola = new THREE.Mesh(new THREE.BoxGeometry(len * 0.22, rad * 0.35, rad * 0.4), darkBrass());
  gondola.position.y = -rad * 1.05;
  g.add(gondola);
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), glowMat(PALETTE.amber, 3));
    w.position.set(-len * 0.08 + i * len * 0.055, -rad * 1.05, rad * 0.21);
    g.add(w);
  }
  if (kind === 'blimp') {
    const [text, color] = ADS[Math.floor(r() * ADS.length)];
    const ad = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.6, len * 0.15), new THREE.MeshBasicMaterial({ map: adTexture(text, color), side: THREE.DoubleSide }));
    ad.position.set(0, 0, rad * 1.02);
    g.add(ad);
  }
  // Running lights: red to port, green to starboard, white at the tail.
  const lights: [number, number, number, number][] = [[0, -rad * 0.2, rad, 0xff3030], [0, -rad * 0.2, -rad, 0x30ff60], [-len / 2, 0, 0, 0xffffff]];
  for (const [x, y, z, c] of lights) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), glowMat(c, 5));
    l.position.set(x, y, z);
    g.add(l);
  }
  return g;
}

/** Air traffic drifting across the sky. Call `update` every frame. */
export function airTraffic(center: THREE.Vector3, count: number, radius: number, yMin: number, yMax: number, seed = 31): { group: THREE.Group; update(dt: number): void } {
  const group = new THREE.Group();
  const r = rng(seed);
  const ships: { mesh: THREE.Group; speed: number; dir: THREE.Vector3 }[] = [];
  for (let i = 0; i < count; i++) {
    const mesh = freeze(dirigible(seed * 10 + i, r() > 0.45 ? 'zeppelin' : 'blimp'), false) as THREE.Group;
    const a = r() * Math.PI * 2;
    const d = radius * (0.4 + r() * 0.6);
    mesh.position.set(center.x + Math.cos(a) * d, yMin + r() * (yMax - yMin), center.z + Math.sin(a) * d);
    const heading = r() * Math.PI * 2;
    mesh.rotation.y = -heading;
    const s = 1 + r() * 1.5;
    mesh.scale.setScalar(s);
    group.add(mesh);
    ships.push({ mesh, speed: 1.2 + r() * 2.2, dir: new THREE.Vector3(Math.cos(heading), 0, Math.sin(heading)) });
  }
  return {
    group,
    update(dt) {
      for (const s of ships) {
        s.mesh.position.addScaledVector(s.dir, s.speed * dt);
        const dx = s.mesh.position.x - center.x;
        const dz = s.mesh.position.z - center.z;
        if (dx * dx + dz * dz > radius * radius) s.mesh.position.addScaledVector(s.dir, -radius * 1.8);
      }
    },
  };
}
