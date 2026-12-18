import * as THREE from 'three';
import type { CoverProp, ThemeDef } from '../data/themes';
import { PALETTE, box, brass, cached, canvasTexture, darkBrass, floorTexture, glowMat, mat, pillar, planter, rng, stoneLight, velvet } from './deco';

/**
 * Battlefield dressing per location theme: floor textures, wall blocks, half-cover props, and rain.
 * Everything is built from boxes, cylinders and canvas textures, so no outside assets are needed.
 */

const std = (key: string, color: number, roughness = 0.8, metalness = 0.1, extra: THREE.MeshStandardMaterialParameters = {}) =>
  mat(key, () => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }));

const wood = () => std('t-wood', 0x6a4226, 0.75);
const darkWood = () => std('t-darkwood', 0x3a2416, 0.7);
const iron = () => std('t-iron', 0x2c3036, 0.55, 0.7);
const copper = () => std('t-copper', 0xb0663a, 0.4, 0.85);
const cream = () => std('t-cream', 0xd8ccb0, 0.9);
const marble = () => std('t-marble', 0xe6e0d4, 0.35, 0.05);
const glass = () => mat('t-glass', () => new THREE.MeshStandardMaterial({ color: 0x9ad0e8, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.45 }));
const canvasCloth = (c: number) => std(`t-cloth${c}`, c, 0.95);

/** Add a mesh at a position and return the mesh (Group.add returns the group). */
function put<T extends THREE.Object3D>(g: THREE.Group, o: T, x: number, y: number, z: number): T {
  o.position.set(x, y, z);
  o.castShadow = true;
  g.add(o);
  return o;
}

const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 14): THREE.Mesh => {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
  mesh.position.set(x, y + h / 2, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

// ------------------------------------------------------------------ textures

function hex(s: string): number {
  return parseInt(s.slice(1), 16);
}
function shade(c: string, f: number): string {
  const n = hex(c);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

/** A floor tile texture for a theme; `alt` picks the second colour of the checker. */
export function themeFloorTexture(t: ThemeDef, alt: boolean): THREE.Texture {
  const f = t.floor;
  if (f.pattern === 'deco') return floorTexture(alt);
  return cached(`floor-${t.id}-${alt}`, () =>
    canvasTexture(256, 256, (g) => {
      const base = alt ? f.b : f.a;
      const r = rng(alt ? 41 : 97);
      g.fillStyle = base;
      g.fillRect(0, 0, 256, 256);
      const speckle = (n: number, lo: number, hi: number, size = 3) => {
        for (let i = 0; i < n; i++) {
          g.fillStyle = shade(base, lo + r() * (hi - lo));
          g.fillRect(r() * 256, r() * 256, 1 + r() * size, 1 + r() * size);
        }
      };
      switch (f.pattern) {
        case 'wood':
          for (let y = 0; y < 256; y += 32) {
            g.fillStyle = shade(base, 0.85 + r() * 0.3);
            g.fillRect(0, y, 256, 31);
            for (let i = 0; i < 40; i++) {
              g.strokeStyle = shade(base, 0.7 + r() * 0.2);
              g.beginPath();
              const yy = y + r() * 30;
              g.moveTo(0, yy);
              g.bezierCurveTo(80, yy + r() * 4 - 2, 170, yy + r() * 4 - 2, 256, yy);
              g.stroke();
            }
            g.fillStyle = f.line;
            g.fillRect(0, y + 30, 256, 2);
            const j = (y / 32) % 2 ? 96 : 200;
            g.fillRect(j, y, 2, 31);
          }
          break;
        case 'cobble':
          speckle(300, 0.7, 1.1);
          for (let y = 0; y < 256; y += 42)
            for (let x = (y / 42) % 2 ? -21 : 0; x < 256; x += 42) {
              g.fillStyle = shade(base, 0.8 + r() * 0.35);
              g.beginPath();
              g.ellipse(x + 21, y + 21, 18 + r() * 2, 17 + r() * 2, r(), 0, Math.PI * 2);
              g.fill();
              g.strokeStyle = f.line;
              g.lineWidth = 3;
              g.stroke();
              g.fillStyle = 'rgba(255,255,255,0.08)';
              g.beginPath();
              g.ellipse(x + 16, y + 15, 7, 4, 0, 0, Math.PI * 2);
              g.fill();
            }
          break;
        case 'grate':
          speckle(500, 0.6, 1.2, 2);
          g.strokeStyle = shade(base, 0.55);
          g.lineWidth = 6;
          for (let i = 16; i < 256; i += 32) {
            g.beginPath();
            g.moveTo(i, 0);
            g.lineTo(i, 256);
            g.stroke();
          }
          g.strokeStyle = f.line;
          g.lineWidth = 5;
          g.strokeRect(3, 3, 250, 250);
          if (alt) {
            g.fillStyle = 'rgba(200,150,60,0.35)';
            for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 4, 0, 14, 10);
          }
          break;
        case 'stone':
          speckle(900, 0.6, 1.2);
          g.strokeStyle = f.line;
          g.lineWidth = 5;
          g.strokeRect(0, 0, 256, 128);
          g.strokeRect(alt ? 64 : 128, 128, 256, 128);
          g.strokeRect(alt ? -192 : -128, 128, 256, 128);
          g.fillStyle = 'rgba(70,110,60,0.35)';
          for (let i = 0; i < 14; i++) {
            g.beginPath();
            g.arc(r() * 256, r() * 256, 4 + r() * 14, 0, Math.PI * 2);
            g.fill();
          }
          break;
        case 'marble':
          for (let i = 0; i < 14; i++) {
            g.strokeStyle = alt ? 'rgba(255,255,255,0.12)' : 'rgba(80,70,60,0.18)';
            g.lineWidth = 1 + r() * 2;
            g.beginPath();
            let x = r() * 256;
            let y = 0;
            g.moveTo(x, y);
            while (y < 256) {
              x += r() * 30 - 15;
              y += 10 + r() * 20;
              g.lineTo(x, y);
            }
            g.stroke();
          }
          g.strokeStyle = f.line;
          g.lineWidth = 3;
          g.strokeRect(2, 2, 252, 252);
          break;
        case 'tar':
          speckle(1400, 0.55, 1.35, 2);
          g.fillStyle = f.line;
          g.fillRect(0, 124, 256, 8);
          g.fillRect(124, 0, 8, 124);
          g.fillStyle = 'rgba(150,180,220,0.10)';
          for (let i = 0; i < 6; i++) {
            g.beginPath();
            g.ellipse(r() * 256, r() * 256, 20 + r() * 30, 8 + r() * 10, r() * 3, 0, Math.PI * 2);
            g.fill();
          }
          break;
      }
    }),
  );
}

function brickTexture(key: string, mortar: string, bricks: string[]): THREE.Texture {
  return cached(key, () =>
    canvasTexture(128, 128, (g) => {
      const r = rng(key.length * 13);
      g.fillStyle = mortar;
      g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 16)
        for (let x = (y / 16) % 2 ? -16 : 0; x < 128; x += 32) {
          g.fillStyle = bricks[Math.floor(r() * bricks.length)];
          g.fillRect(x + 1, y + 1, 30, 14);
        }
    }),
  );
}
const brick = () => mat('t-brick', () => new THREE.MeshStandardMaterial({ map: brickTexture('brick', '#2a201a', ['#6a2e22', '#7a3a2a', '#5a2a20', '#844030']), roughness: 0.9 }));
const sewerStone = () => mat('t-sewer', () => new THREE.MeshStandardMaterial({ map: brickTexture('sewerstone', '#1c221c', ['#3a443a', '#465046', '#323a32', '#3e4a3a']), roughness: 0.95 }));

// ------------------------------------------------------------------ walls

/** A full-cover block for the theme. Origin at the floor centre. */
export function themeWall(t: ThemeDef, h: number, seed: number): THREE.Group {
  const r = rng(seed + 7);
  const g = new THREE.Group();
  switch (t.wall) {
    case 'pillar':
      return pillar(h);
    case 'brick':
      g.add(box(0.98, h, 0.98, brick()));
      g.add(box(1.02, 0.1, 1.02, stoneLight(), 0, h - 0.04, 0));
      if (h > 1 && r() > 0.5) g.add(box(0.5, 0.35, 0.06, glowMat(PALETTE.amber, 1.6), 0, h * 0.55, 0.5));
      return g;
    case 'plaster':
      g.add(box(0.98, h, 0.98, cream()));
      g.add(box(1.0, Math.min(0.5, h * 0.4), 1.0, darkWood()));
      g.add(box(1.02, 0.06, 1.02, brass(), 0, Math.min(0.5, h * 0.4), 0));
      g.add(box(1.02, 0.08, 1.02, darkWood(), 0, h - 0.06, 0));
      return g;
    case 'machine': {
      g.add(box(0.96, h, 0.96, iron()));
      g.add(box(1.0, 0.1, 1.0, darkBrass(), 0, h - 0.06, 0));
      if (h > 1) {
        g.add(box(0.36, 0.26, 0.04, glowMat(0xff7a2a, 3), 0, h * 0.35, 0.49));
        g.add(cyl(0.07, 0.07, h * 0.9, copper(), 0.38, 0, 0.38, 8));
        g.add(cyl(0.12, 0.12, 0.5, iron(), -0.2, h, -0.2, 10));
      }
      return g;
    }
    case 'stone':
      g.add(box(0.98, h, 0.98, sewerStone()));
      g.add(box(1.02, 0.12, 1.02, std('t-moss', 0x2f4a2a, 1), 0, 0, 0));
      return g;
    case 'chimney': {
      const w = h > 1 ? 0.7 : 0.98;
      g.add(box(w, h, w, brick()));
      g.add(box(w + 0.08, 0.1, w + 0.08, stoneLight(), 0, h - 0.04, 0));
      if (h > 1) {
        for (const dx of [-0.16, 0.16]) g.add(cyl(0.09, 0.11, 0.3, std('t-pot', 0x8a4a2a, 0.8), dx, h + 0.06, 0, 8));
      }
      return g;
    }
    case 'marble':
      if (h > 1) {
        g.add(box(0.9, 0.18, 0.9, marble()));
        g.add(cyl(0.3, 0.34, h - 0.3, marble(), 0, 0.18, 0, 16));
        g.add(box(0.8, 0.14, 0.8, marble(), 0, h - 0.14, 0));
        g.add(cyl(0.32, 0.32, 0.05, brass(), 0, h * 0.5, 0, 16));
      } else {
        g.add(box(0.98, h, 0.98, marble()));
        g.add(box(1.0, 0.05, 1.0, brass(), 0, h - 0.03, 0));
      }
      return g;
    case 'cabin': {
      // A lacquered cargo cabin with brass bands and a lit porthole.
      g.add(box(0.96, h, 0.96, std('t-lacquer', 0x4a1a1a, 0.45, 0.2)));
      g.add(box(1.0, 0.08, 1.0, brass(), 0, h - 0.05, 0));
      g.add(box(1.0, 0.06, 1.0, brass(), 0, 0.12, 0));
      if (h > 1) g.add(box(0.3, 0.3, 0.03, glowMat(0x9ad8ff, 2), 0, h * 0.6, 0.49));
      return g;
    }
    case 'crate_stack': {
      let y = 0;
      while (y < h - 0.1) {
        const s = Math.min(h - y, 0.55 + r() * 0.15);
        const c = box(0.9 - y * 0.1, s, 0.9 - y * 0.1, wood(), 0, y, 0);
        c.rotation.y = (r() - 0.5) * 0.3;
        g.add(c);
        y += s;
      }
      return g;
    }
  }
}

// ------------------------------------------------------------------ cover

function horse(): THREE.Group {
  const g = new THREE.Group();
  const coat = std('t-horse', 0x4a3020, 0.8);
  g.add(box(0.5, 0.18, 0.16, coat, 0, 0.26, 0));
  for (const [x, z] of [[-0.2, -0.05], [-0.2, 0.05], [0.2, -0.05], [0.2, 0.05]]) g.add(box(0.05, 0.27, 0.05, coat, x, 0, z));
  const neck = box(0.1, 0.24, 0.1, coat, 0.26, 0.34, 0);
  neck.rotation.z = -0.5;
  g.add(neck);
  g.add(box(0.18, 0.08, 0.08, coat, 0.36, 0.52, 0));
  return g;
}

function wheel(x: number, z: number, rad = 0.17): THREE.Mesh {
  const w = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.025, 6, 16), darkBrass());
  w.position.set(x, rad, z);
  w.castShadow = true;
  return w;
}

/** A half-cover prop. Origin at the floor centre, under 1 tile. */
export function coverProp(kind: CoverProp, seed: number): THREE.Group {
  const r = rng(seed + 11);
  const g = new THREE.Group();
  switch (kind) {
    case 'planter':
      return planter(seed);
    case 'crate':
      g.add(box(0.7, 0.55, 0.7, wood()));
      g.add(box(0.72, 0.05, 0.72, darkWood(), 0, 0.27, 0));
      if (r() > 0.5) g.add(box(0.42, 0.35, 0.42, wood(), 0.1, 0.55, -0.05));
      break;
    case 'luggage': {
      // Strapped trunks and a hatbox, lashed to the roof rack.
      g.add(box(0.7, 0.36, 0.42, std('t-trunk', [0x5a2a1a, 0x2a3a4a, 0x4a4a2a][Math.floor(r() * 3)], 0.7), 0, 0, -0.08));
      g.add(box(0.72, 0.04, 0.44, brass(), 0, 0.18, -0.08));
      g.add(box(0.46, 0.26, 0.32, std('t-trunk2', 0x6a4a2a, 0.7), 0.08, 0.36, -0.05));
      g.add(cyl(0.13, 0.13, 0.2, std('t-hatbox', 0x8a2a3a, 0.8), -0.2, 0, 0.24, 12));
      break;
    }
    case 'barrel':
      for (const [x, z] of [[-0.18, -0.12], [0.18, 0.1]]) {
        g.add(cyl(0.2, 0.2, 0.6, wood(), x, 0, z));
        g.add(cyl(0.21, 0.21, 0.04, iron(), x, 0.12, z));
        g.add(cyl(0.21, 0.21, 0.04, iron(), x, 0.44, z));
      }
      break;
    case 'sofa': {
      const c = [0x6a1e2a, 0x1e4a5a, 0x4a3a1e][Math.floor(r() * 3)];
      g.add(box(0.9, 0.3, 0.6, velvet(c)));
      g.add(box(0.9, 0.32, 0.16, velvet(c), 0, 0.3, -0.22));
      g.add(box(0.12, 0.42, 0.6, velvet(c), -0.44, 0, 0));
      g.add(box(0.12, 0.42, 0.6, velvet(c), 0.44, 0, 0));
      break;
    }
    case 'table':
      g.add(cyl(0.38, 0.38, 0.05, darkWood(), 0, 0.5, 0, 20));
      g.add(cyl(0.05, 0.1, 0.5, brass()));
      for (const a of [0.6, 2.6, 4.4]) {
        g.add(box(0.2, 0.32, 0.2, velvet(0x5a1a22), Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36));
      }
      if (r() > 0.4) g.add(cyl(0.04, 0.03, 0.08, cream(), 0.08, 0.55, 0.05, 8));
      break;
    case 'counter':
      g.add(box(0.98, 0.62, 0.5, darkWood()));
      g.add(box(1.0, 0.05, 0.56, marble(), 0, 0.62, 0));
      g.add(box(1.0, 0.04, 0.04, brass(), 0, 0.3, 0.26));
      break;
    case 'coffee_bar':
      g.add(box(0.98, 0.62, 0.5, darkWood()));
      g.add(box(1.0, 0.05, 0.56, marble(), 0, 0.62, 0));
      g.add(cyl(0.12, 0.14, 0.36, copper(), -0.2, 0.67, 0, 12));
      put(g, new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), copper()), -0.2, 1.06, 0);
      g.add(cyl(0.04, 0.04, 0.08, glowMat(0xff9a4a, 2), 0.2, 0.67, 0.1, 8));
      break;
    case 'bookcase':
      g.add(box(0.9, 0.7, 0.35, darkWood()));
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 6; j++)
          g.add(box(0.11, 0.24, 0.26, std(`t-book${j % 3}`, [0x6a1e1e, 0x1e3a5a, 0x3a5a2a][j % 3], 0.9), -0.33 + j * 0.13, 0.06 + i * 0.32, 0.06));
      break;
    case 'pew':
      g.add(box(0.98, 0.08, 0.4, darkWood(), 0, 0.34, 0));
      g.add(box(0.98, 0.5, 0.06, darkWood(), 0, 0.34, -0.18));
      g.add(box(0.06, 0.42, 0.4, darkWood(), -0.46, 0, 0));
      g.add(box(0.06, 0.42, 0.4, darkWood(), 0.46, 0, 0));
      break;
    case 'machine':
      g.add(box(0.8, 0.5, 0.6, iron()));
      g.add(cyl(0.16, 0.16, 0.2, copper(), -0.15, 0.5, 0, 12));
      g.add(box(0.2, 0.12, 0.03, glowMat(0x5fd8c8, 2.5), 0.2, 0.25, 0.31));
      g.add(wheel(0.25, 0.32, 0.12));
      break;
    case 'pipe':
      for (const y of [0.18, 0.44]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1, 12), y < 0.3 ? copper() : iron());
        p.rotation.z = Math.PI / 2;
        p.position.set(0, y, 0);
        p.castShadow = true;
        g.add(p);
      }
      g.add(box(0.08, 0.6, 0.3, darkBrass(), -0.35, 0, 0));
      g.add(box(0.08, 0.6, 0.3, darkBrass(), 0.35, 0, 0));
      break;
    case 'vent':
      g.add(box(0.7, 0.45, 0.7, std('t-tin', 0x6a7078, 0.45, 0.7)));
      g.add(cyl(0.22, 0.26, 0.18, std('t-tin', 0x6a7078, 0.45, 0.7), 0, 0.45, 0, 12));
      g.add(cyl(0.3, 0.3, 0.04, iron(), 0, 0.63, 0, 12));
      break;
    case 'tank':
      g.add(cyl(0.38, 0.38, 0.55, wood(), 0, 0.1, 0, 16));
      g.add(cyl(0.4, 0.4, 0.04, iron(), 0, 0.25, 0, 16));
      g.add(cyl(0.4, 0.4, 0.04, iron(), 0, 0.55, 0, 16));
      for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) g.add(box(0.06, 0.12, 0.06, iron(), x, 0, z));
      break;
    case 'skylight':
      g.add(box(0.9, 0.18, 0.9, darkBrass()));
      put(g, new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.38, 4, 1), glass()), 0, 0.37, 0).rotation.y = Math.PI / 4;
      g.add(box(0.5, 0.02, 0.5, glowMat(PALETTE.amber, 1.4), 0, 0.19, 0));
      break;
    case 'carriage': {
      // A hansom cab with its horse, parked across the tile.
      g.add(box(0.48, 0.36, 0.42, std('t-cab', 0x1e1a2a, 0.5, 0.3), -0.18, 0.18, 0));
      g.add(box(0.52, 0.05, 0.46, brass(), -0.18, 0.54, 0));
      g.add(box(0.2, 0.16, 0.02, glowMat(PALETTE.amber, 1.2), -0.18, 0.32, 0.22));
      g.add(wheel(-0.18, 0.24), wheel(-0.18, -0.24));
      g.add(box(0.4, 0.03, 0.03, darkWood(), 0.16, 0.22, 0.12), box(0.4, 0.03, 0.03, darkWood(), 0.16, 0.22, -0.12));
      const h = horse();
      h.position.set(0.2, 0, 0);
      h.scale.setScalar(0.9);
      g.add(h);
      break;
    }
    case 'cart': {
      // An elemental land cart: a bound fire or air spirit circles the axle.
      const hot = r() > 0.5;
      g.add(box(0.8, 0.28, 0.5, std('t-cart', 0x2a3a4a, 0.5, 0.4), 0, 0.2, 0));
      g.add(box(0.3, 0.24, 0.46, glass(), 0.12, 0.48, 0));
      g.add(box(0.84, 0.04, 0.54, brass(), 0, 0.48, 0));
      g.add(wheel(-0.28, 0.26, 0.14), wheel(-0.28, -0.26, 0.14), wheel(0.28, 0.26, 0.14), wheel(0.28, -0.26, 0.14));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 8, 24), glowMat(hot ? 0xff6a1a : 0x8ad8ff, 3.2));
      ring.position.set(-0.36, 0.3, 0);
      ring.rotation.y = Math.PI / 2;
      g.add(ring);
      break;
    }
    case 'stall': {
      const c = [0x8a1e2a, 0x1e5a4a, 0xa0782a][Math.floor(r() * 3)];
      g.add(box(0.86, 0.45, 0.5, wood()));
      for (const x of [-0.4, 0.4]) g.add(box(0.04, 0.95, 0.04, darkWood(), x, 0, -0.22));
      const awn = box(0.98, 0.04, 0.6, canvasCloth(c), 0, 0.95, 0);
      awn.rotation.x = 0.25;
      g.add(awn);
      for (let i = 0; i < 4; i++) put(g, new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), std(`t-fruit${i}`, [0xc83a2a, 0xe0a030, 0x6aa040, 0xc87a2a][i], 0.6)), -0.3 + i * 0.2, 0.5, 0.05);
      break;
    }
    case 'bench':
      g.add(box(0.95, 0.06, 0.34, darkWood(), 0, 0.3, 0));
      g.add(box(0.95, 0.3, 0.05, darkWood(), 0, 0.36, -0.15));
      for (const x of [-0.4, 0.4]) g.add(box(0.06, 0.32, 0.34, iron(), x, 0, 0));
      if (r() > 0.5) {
        g.add(cyl(0.025, 0.03, 1.2, brass(), 0.46, 0, 0.18, 8));
        put(g, new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), glowMat(PALETTE.amber, 3.5)), 0.46, 1.25, 0.18);
      }
      break;
    case 'desk':
      g.add(box(0.95, 0.06, 0.55, darkWood(), 0, 0.56, 0));
      g.add(box(0.3, 0.56, 0.5, darkWood(), -0.3, 0, 0));
      g.add(box(0.3, 0.56, 0.5, darkWood(), 0.3, 0, 0));
      g.add(box(0.96, 0.02, 0.56, std('t-felt', 0x1e4a2a, 0.95), 0, 0.62, 0));
      g.add(cyl(0.02, 0.03, 0.22, brass(), 0.3, 0.64, 0.1, 8));
      put(g, new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.08, 10, 1, true), glowMat(0x3aa060, 1.6)), 0.3, 0.9, 0.1);
      break;
    case 'statue':
      g.add(box(0.6, 0.45, 0.6, marble()));
      g.add(box(0.64, 0.05, 0.64, brass(), 0, 0.45, 0));
      g.add(cyl(0.1, 0.16, 0.5, marble(), 0, 0.5, 0, 10));
      put(g, new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), marble()), 0, 1.08, 0);
      break;
  }
  g.rotation.y = Math.floor(r() * 4) * (Math.PI / 2);
  return g;
}

/** Pick a cover prop for a tile; neighbouring cover tiles tend to repeat the same piece. */
export function coverFor(t: ThemeDef, x: number, y: number): CoverProp {
  const n = Math.floor(x / 2) * 7 + y * 13;
  return t.cover[n % t.cover.length];
}

// ------------------------------------------------------------------ gaps and ground

/** What fills a non-walkable gap: murky water, a dark pit, or a glowing forge trench. */
export function gapMaterial(t: ThemeDef): THREE.Material {
  if (t.gap === 'water')
    return mat('t-water', () => new THREE.MeshStandardMaterial({ color: 0x2a5a48, emissive: 0x0a2a1e, emissiveIntensity: 0.5, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.92 }));
  if (t.id === 'factory') return glowMat(0xff5a10, 2.2);
  if (t.id === 'street') return mat('t-drain', () => new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.3, metalness: 0.6 }));
  return mat('t-pit', () => new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 1 }));
}

export function groundMaterial(t: ThemeDef): THREE.Material {
  return std(`t-ground-${t.id}`, t.outdoor ? 0x15161c : hex(t.floor.line) & 0x3f3f3f, 0.9);
}

// ------------------------------------------------------------------ rain

/**
 * Falling rain: short streaks that loop through a box over the battlefield.
 * Positions are animated in the vertex shader, so one uniform update a frame is all it costs.
 */
export function rain(centre: THREE.Vector3, count: number, size: [number, number, number] = [44, 26, 36]): { mesh: THREE.LineSegments; update(time: number): void } {
  const [w, h, d] = size;
  const pos = new Float32Array(count * 6);
  const seed = new Float32Array(count * 2);
  const r = rng(77);
  for (let i = 0; i < count; i++) {
    const x = (r() - 0.5) * w;
    const z = (r() - 0.5) * d;
    const y = r() * h;
    const len = 0.22 + r() * 0.2;
    pos.set([x, y, z, x + 0.04, y + len, z], i * 6);
    const s = r();
    seed.set([s, s], i * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, height: { value: h } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float height;
      attribute float seed;
      varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * (14.0 + seed * 6.0) + seed * height, height) - 4.0;
        p.x += p.y * 0.04;
        vA = 0.25 + seed * 0.3;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() { gl_FragColor = vec4(0.72, 0.8, 0.95, vA); }`,
  });
  const mesh = new THREE.LineSegments(geo, m);
  mesh.position.copy(centre);
  mesh.frustumCulled = false;
  return { mesh, update: (time) => (m.uniforms.time.value = time) };
}

/** A few ceiling beams and hanging lamps to frame an interior without blocking the camera. */
export function interiorShell(t: ThemeDef, width: number, height: number): THREE.Group {
  const g = new THREE.Group();
  // A dark surround so the room doesn't float.
  const wallMat = t.wall === 'stone' ? std('t-shell-stone', 0x1a201a, 1) : std(`t-shell-${t.id}`, 0x14100c, 1);
  const thick = 4;
  g.add(box(width + thick * 2, 1.4, thick, wallMat, (width - 1) / 2, 0, -0.5 - thick / 2));
  g.add(box(width + thick * 2, 1.4, thick, wallMat, (width - 1) / 2, 0, height - 0.5 + thick / 2));
  g.add(box(thick, 1.4, height, wallMat, -0.5 - thick / 2, 0, (height - 1) / 2));
  g.add(box(thick, 1.4, height, wallMat, width - 0.5 + thick / 2, 0, (height - 1) / 2));
  // Hanging lamps along the far wall.
  for (let i = 1; i < 5; i++) {
    const x = (i * width) / 5;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 12, 1, true), brass());
    shade.position.set(x, 2.9, 0.4);
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glowMat(t.light.lamp, 4));
    bulb.position.set(x, 2.8, 0.4);
    g.add(bulb);
    g.add(cyl(0.01, 0.01, 1.4, iron(), x, 2.98, 0.4, 4));
  }
  if (t.id === 'sewer') {
    for (let i = 0; i < 6; i++) {
      const drip = box(0.02, 3, 0.02, glowMat(0x5fd8a0, 0.6), (i * width) / 6 + 1.5, -3, -0.4);
      g.add(drip);
    }
  }
  return g;
}

