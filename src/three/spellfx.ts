import * as THREE from 'three';
import type { DamageType } from '../data/damage';
import type { Pos } from '../game/types';

/**
 * Per-element spell effects, so a Fire Bolt, a Sacred Flame and an Eldritch Blast never look alike:
 * lightning forks, radiance falls from above, psychic attacks ripple around the head, thunder rings
 * across the ground, cold shatters into shards, force splits into darts.
 */

export const DTYPE_COLOR: Record<DamageType, number> = {
  slashing: 0xffd27a, piercing: 0xffd27a, bludgeoning: 0xffd27a,
  fire: 0xff7a2a, cold: 0x8fdcff, lightning: 0xc8e0ff, thunder: 0x9fb4ff, acid: 0x9be23c, poison: 0x7fd04a,
  necrotic: 0x58e08a, radiant: 0xffe28a, force: 0xb48cff, psychic: 0xff6bd6,
};

/** Spell damage types get their own look; weapons keep the plain tracer. */
export const MAGICAL = new Set<DamageType>(['fire', 'cold', 'lightning', 'thunder', 'acid', 'poison', 'necrotic', 'radiant', 'force', 'psychic']);

type Tween = (ms: number, fn: (t: number) => void, ease?: (t: number) => number) => Promise<void>;
type Light = (color: number, distance: number) => THREE.PointLight;

const additive = (color: number, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

export class SpellFx {
  constructor(
    private scene: THREE.Scene,
    private tween: Tween,
    private light: Light,
    private bolt: (from: THREE.Vector3, to: THREE.Vector3, color: number, big: boolean) => Promise<void>,
    private burst: (p: Pos, color: number, size: number, y?: number) => void,
    private shake: (n: number) => void,
  ) {}

  /** A ranged spell from `from` to `to`. */
  async cast(dtype: DamageType, from: THREE.Vector3, to: THREE.Vector3): Promise<void> {
    const color = DTYPE_COLOR[dtype];
    switch (dtype) {
      case 'lightning':
        return this.fork(from, to, color);
      case 'radiant':
        return this.pillar(to, color, 0.28);
      case 'psychic':
        return this.ripples(to, color);
      case 'force':
        await Promise.all([0, 1, 2].map((i) => new Promise<void>((r) => setTimeout(() => void this.bolt(from, to.clone().add(new THREE.Vector3((i - 1) * 0.15, (i % 2) * 0.12, 0)), color, false).then(r), i * 90))));
        return;
      case 'thunder':
        await this.bolt(from, to, color, true);
        this.ring({ x: to.x, y: to.z }, color, 1.6);
        this.shake(0.25);
        return;
      case 'cold':
        await this.bolt(from, to, color, true);
        this.shards(to, color);
        return;
      case 'necrotic':
        return this.wisp(from, to, color);
      default:
        return this.bolt(from, to, color, true);
    }
  }

  /** A melee spell (smites, Vampiric Touch): the strike flares in the element's colour. */
  flare(dtype: DamageType, at: THREE.Vector3): void {
    const color = DTYPE_COLOR[dtype];
    if (dtype === 'radiant') void this.pillar(at, color, 0.35);
    else if (dtype === 'thunder') this.ring({ x: at.x, y: at.z }, color, 1.8);
    else if (dtype === 'cold') this.shards(at, color);
    else if (dtype === 'psychic') void this.ripples(at, color);
    this.burst({ x: at.x, y: at.z }, color, 0.6, at.y);
  }

  /** An area spell landing on the ground. */
  async blast(dtype: DamageType, c: Pos, radius: number): Promise<void> {
    const color = DTYPE_COLOR[dtype];
    const size = radius + 0.5;
    if (dtype === 'thunder' || dtype === 'force') {
      this.ring(c, color, size * 2.2);
      this.ring(c, 0xffffff, size * 1.4);
      this.shake(0.35);
      await new Promise((r) => setTimeout(r, 380));
    } else if (dtype === 'radiant') {
      await this.pillar(new THREE.Vector3(c.x, 0.5, c.y), color, 0.5 * size + 0.2);
      this.ring(c, color, size * 2);
    } else if (dtype === 'lightning') {
      const strikes = [0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.random();
        const p = new THREE.Vector3(c.x + Math.cos(a) * radius * 0.7, 0.05, c.y + Math.sin(a) * radius * 0.7);
        return new Promise<void>((r) => setTimeout(() => void this.fork(p.clone().setY(7), p, color).then(r), i * 70));
      });
      this.ring(c, color, size * 2);
      await Promise.all(strikes);
    } else if (dtype === 'psychic') {
      await this.ripples(new THREE.Vector3(c.x, 0.4, c.y), color, size);
    } else if (dtype === 'cold') {
      this.ring(c, color, size * 2);
      for (let i = 0; i < 4; i++) this.shards(new THREE.Vector3(c.x + (Math.random() - 0.5) * radius * 2, 0.3, c.y + (Math.random() - 0.5) * radius * 2), color);
      await new Promise((r) => setTimeout(r, 400));
    } else {
      return this.explode(c, color, dtype === 'fire');
    }
  }

  /** Jagged forks of lightning that flicker three times. */
  private async fork(from: THREE.Vector3, to: THREE.Vector3, color: number): Promise<void> {
    const mat = additive(color);
    const core = additive(0xffffff);
    const light = this.light(color, 7);
    const g = new THREE.Group();
    this.scene.add(g);
    const build = () => {
      for (const c of [...g.children]) {
        g.remove(c);
        (c as THREE.Mesh).geometry.dispose();
      }
      const pts: THREE.Vector3[] = [from.clone()];
      const n = Math.max(4, Math.round(from.distanceTo(to) * 1.6));
      for (let i = 1; i < n; i++) {
        const p = from.clone().lerp(to, i / n);
        p.add(new THREE.Vector3((Math.random() - 0.5) * 0.45, (Math.random() - 0.5) * 0.45, (Math.random() - 0.5) * 0.45));
        pts.push(p);
      }
      pts.push(to.clone());
      const path = new THREE.CurvePath<THREE.Vector3>();
      for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 2, 0.045, 5, false), mat));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(path, pts.length * 2, 0.016, 4, false), core));
    };
    light.position.copy(to);
    for (let k = 0; k < 3; k++) {
      build();
      light.intensity = 14;
      await new Promise((r) => setTimeout(r, 70));
    }
    await this.tween(140, (t) => {
      mat.opacity = 1 - t;
      core.opacity = 1 - t;
      light.intensity = 14 * (1 - t);
    });
    for (const c of g.children) (c as THREE.Mesh).geometry.dispose();
    this.scene.remove(g);
    this.burst({ x: to.x, y: to.z }, color, 0.5, to.y);
  }

  /** A column of light falling from the sky. */
  private async pillar(at: THREE.Vector3, color: number, r: number): Promise<void> {
    const h = 9;
    const geo = new THREE.CylinderGeometry(r, r * 1.2, h, 20, 1, true);
    geo.translate(0, h / 2, 0);
    const outer = new THREE.Mesh(geo, additive(color, 0.85));
    const inner = new THREE.Mesh(geo, additive(0xffffff, 0.9));
    inner.scale.set(0.35, 1, 0.35);
    const g = new THREE.Group();
    g.add(outer, inner);
    g.position.set(at.x, 0, at.z);
    this.scene.add(g);
    const light = this.light(color, 8);
    light.position.set(at.x, 1.2, at.z);
    await this.tween(520, (t) => {
      const w = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
      g.scale.set(Math.max(0.01, w), 1, Math.max(0.01, w));
      g.position.y = (1 - Math.min(1, t * 5)) * 3;
      light.intensity = 22 * w;
    });
    this.scene.remove(g);
    geo.dispose();
    this.burst({ x: at.x, y: at.z }, color, 0.7, 0.4);
  }

  /** Concentric rings rippling out around the target's head. */
  private async ripples(at: THREE.Vector3, color: number, size = 1): Promise<void> {
    const light = this.light(color, 5);
    light.position.copy(at);
    const rings = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 32), additive(color));
      m.position.set(at.x, at.y + 0.25, at.z);
      m.rotation.x = Math.PI / 2;
      this.scene.add(m);
      return m;
    });
    await this.tween(650, (t) => {
      rings.forEach((m, i) => {
        const k = Math.max(0, Math.min(1, t * 1.6 - i * 0.3));
        m.scale.setScalar((0.4 + k * 2.2) * size);
        m.rotation.y = t * 3 + i;
        (m.material as THREE.MeshBasicMaterial).opacity = k > 0 ? 1 - k : 0;
      });
      light.intensity = 8 * (1 - t);
    });
    for (const m of rings) {
      this.scene.remove(m);
      m.geometry.dispose();
    }
  }

  /** A shock ring racing across the ground. */
  private ring(c: Pos, color: number, size: number): void {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), additive(color));
    m.rotation.x = -Math.PI / 2;
    m.position.set(c.x, 0.06, c.y);
    this.scene.add(m);
    void this.tween(450, (t) => {
      m.scale.setScalar(0.2 + t * size);
      (m.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }).then(() => {
      this.scene.remove(m);
      m.geometry.dispose();
    });
  }

  /** Ice shards bursting out of the impact. */
  private shards(at: THREE.Vector3, color: number): void {
    const geo = new THREE.ConeGeometry(0.05, 0.32, 4);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, transparent: true, roughness: 0.2, metalness: 0.1 });
    const bits = Array.from({ length: 9 }, () => {
      const m = new THREE.Mesh(geo, mat);
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5).normalize();
      m.position.copy(at);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      m.userData.dir = dir;
      this.scene.add(m);
      return m;
    });
    void this.tween(500, (t) => {
      for (const m of bits) {
        m.position.copy(at).addScaledVector(m.userData.dir as THREE.Vector3, t * 0.7);
        m.position.y -= t * t * 0.4;
      }
      mat.opacity = 1 - t * t;
    }).then(() => {
      for (const m of bits) this.scene.remove(m);
      geo.dispose();
      mat.dispose();
    });
  }

  /** A wavering green-black wisp that weaves toward the target. */
  private async wisp(from: THREE.Vector3, to: THREE.Vector3, color: number): Promise<void> {
    const heads = [0, 1, 2].map((i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.07 - i * 0.015, 8, 6), additive(i ? 0x1a2a20 : color, i ? 0.7 : 1));
      this.scene.add(m);
      return m;
    });
    const light = this.light(color, 4);
    const side = new THREE.Vector3().subVectors(to, from).cross(new THREE.Vector3(0, 1, 0)).normalize();
    const ms = Math.max(260, from.distanceTo(to) * 60);
    await this.tween(ms, (t) => {
      heads.forEach((m, i) => {
        const k = Math.max(0, t - i * 0.05);
        m.position.copy(from).lerp(to, k).addScaledVector(side, Math.sin(k * Math.PI * 4 + i) * 0.22 * (1 - k));
        m.position.y += Math.sin(k * Math.PI) * 0.4;
      });
      light.position.copy(heads[0].position);
      light.intensity = 5;
    });
    light.intensity = 0;
    for (const m of heads) {
      this.scene.remove(m);
      m.geometry.dispose();
    }
    this.burst({ x: to.x, y: to.z }, color, 0.55, to.y);
  }

  private async explode(c: Pos, color: number, fire: boolean): Promise<void> {
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), additive(fire ? 0xfff0c0 : 0xffffff));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), additive(color, 0.7));
    const g = new THREE.Group();
    g.position.set(c.x, 0.4, c.y);
    g.add(core, shell);
    this.scene.add(g);
    this.ring(c, color, 2.2);
    const light = this.light(color, 10);
    light.position.set(c.x, 1, c.y);
    this.shake(0.4);
    await this.tween(520, (t) => {
      core.scale.setScalar(0.2 + t * 0.9);
      shell.scale.setScalar(0.3 + t * 1.6);
      (core.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      (shell.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
      light.intensity = 40 * (1 - t);
    });
    this.scene.remove(g);
  }
}

/** Glowing ground tiles for a lingering zone, gently pulsing. */
export function zoneMesh(tiles: Pos[], dtype: DamageType, spiky: boolean): THREE.Group {
  const color = spiky ? 0x5f9a2a : DTYPE_COLOR[dtype];
  const g = new THREE.Group();
  const plate = new THREE.PlaneGeometry(0.94, 0.94);
  plate.rotateX(-Math.PI / 2);
  const mat = additive(color, 0.32);
  for (const t of tiles) {
    const m = new THREE.Mesh(plate, mat);
    m.position.set(t.x, 0.04, t.y);
    g.add(m);
  }
  const extras: THREE.Object3D[] = [];
  if (spiky) {
    const thorn = new THREE.ConeGeometry(0.035, 0.28, 4);
    const tm = new THREE.MeshStandardMaterial({ color: 0x4a6a2a, roughness: 0.8 });
    for (const t of tiles) {
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(thorn, tm);
        m.position.set(t.x + (Math.random() - 0.5) * 0.8, 0.12, t.y + (Math.random() - 0.5) * 0.8);
        m.rotation.set((Math.random() - 0.5) * 0.6, 0, (Math.random() - 0.5) * 0.6);
        g.add(m);
      }
    }
  } else if (dtype === 'radiant' && tiles.length === 1) {
    const geo = new THREE.CylinderGeometry(0.42, 0.42, 7, 20, 1, true);
    geo.translate(0, 3.5, 0);
    const beam = new THREE.Mesh(geo, additive(color, 0.28));
    beam.position.set(tiles[0].x, 0, tiles[0].y);
    g.add(beam);
    extras.push(beam);
  }
  g.userData.animate = (now: number) => {
    mat.opacity = 0.24 + Math.sin(now * 3) * 0.1;
    for (const e of extras) e.rotation.y = now;
  };
  return g;
}

/** Conjured walls: a shimmering pane of force, a hedge of thorns, or raw stone. */
export function conjuredWall(look: 'force' | 'thorns' | 'stone', seed: number): THREE.Group {
  const g = new THREE.Group();
  if (look === 'force') {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.9, 0.98), additive(0x8fb8ff, 0.22));
    m.position.y = 0.95;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.8 }));
    edges.position.y = 0.95;
    g.add(m, edges);
  } else if (look === 'thorns') {
    const mat = new THREE.MeshStandardMaterial({ color: 0x3f5a26, roughness: 0.9 });
    const thorn = new THREE.MeshStandardMaterial({ color: 0x8a7a4a, roughness: 0.7 });
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(new THREE.TorusGeometry(0.22 + r() * 0.12, 0.05, 5, 10), mat);
      b.position.set((r() - 0.5) * 0.6, 0.25 + r() * 0.4, (r() - 0.5) * 0.6);
      b.rotation.set(r() * 3, r() * 3, r() * 3);
      g.add(b);
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.18, 4), thorn);
      t.position.copy(b.position).add(new THREE.Vector3(0, 0.2, 0));
      t.rotation.z = r() - 0.5;
      g.add(t);
    }
  } else {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.7, 0.96), new THREE.MeshStandardMaterial({ color: 0x6a6258, roughness: 0.95 }));
    m.position.y = 0.85;
    g.add(m);
  }
  return g;
}
