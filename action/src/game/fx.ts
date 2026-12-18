import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Actor } from './actor';

/**
 * Visual punch: sparks, ember bursts, shockwave rings, blade trails, dodge afterimages,
 * and cutting a body in two along a plane (for executions and Blade Focus severs).
 */

const MAX_SPARKS = 1400;

interface Ring {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  size: number;
}

interface Ghost {
  obj: THREE.Object3D;
  mat: THREE.MeshBasicMaterial;
  life: number;
  max: number;
}

interface Half {
  obj: THREE.Object3D;
  plane: THREE.Plane;
  local: THREE.Plane;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
  mats: THREE.Material[];
}

interface Streak {
  mesh: THREE.Mesh;
  life: number;
  max: number;
}

export class Trail {
  private pts: { tip: THREE.Vector3; base: THREE.Vector3; age: number }[] = [];
  readonly mesh: THREE.Mesh;
  private geo = new THREE.BufferGeometry();
  private pos: Float32Array;
  private alpha: Float32Array;
  private static N = 14;
  active = false;

  constructor(color: number) {
    const n = Trail.N;
    this.pos = new Float32Array(n * 2 * 3);
    this.alpha = new Float32Array(n * 2);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    const idx: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 color; varying float vA; void main(){ gl_FragColor = vec4(color * (1.0 + vA * 2.0), vA * 0.85); }',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
  }

  setColor(c: number): void {
    ((this.mesh.material as THREE.ShaderMaterial).uniforms.color.value as THREE.Color).set(c);
  }

  update(dt: number, blade: { tip: THREE.Vector3; base: THREE.Vector3 } | null): void {
    for (const p of this.pts) p.age += dt;
    if (this.active && blade) this.pts.unshift({ tip: blade.tip, base: blade.base, age: 0 });
    while (this.pts.length > Trail.N || (this.pts.length && this.pts[this.pts.length - 1].age > 0.14)) this.pts.pop();
    const n = Trail.N;
    for (let i = 0; i < n; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)];
      if (!p) {
        this.alpha[i * 2] = this.alpha[i * 2 + 1] = 0;
        continue;
      }
      p.tip.toArray(this.pos, i * 6);
      p.base.toArray(this.pos, i * 6 + 3);
      const a = i < this.pts.length ? Math.max(0, 1 - p.age / 0.1) * (1 - i / n) : 0;
      this.alpha[i * 2] = a;
      this.alpha[i * 2 + 1] = a * 0.15;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
    this.mesh.visible = this.pts.length > 1;
  }
}

export class Fx {
  private sparkGeo = new THREE.BufferGeometry();
  private sp = new Float32Array(MAX_SPARKS * 3);
  private sc = new Float32Array(MAX_SPARKS * 3);
  private sv = new Float32Array(MAX_SPARKS * 3);
  private sl = new Float32Array(MAX_SPARKS);
  private sg = new Float32Array(MAX_SPARKS);
  private next = 0;
  private rings: Ring[] = [];
  private ghosts: Ghost[] = [];
  private halves: Half[] = [];
  private streaks: Streak[] = [];
  private ringGeo = new THREE.RingGeometry(0.85, 1, 48);

  constructor(private scene: THREE.Scene) {
    this.sparkGeo.setAttribute('position', new THREE.BufferAttribute(this.sp, 3));
    this.sparkGeo.setAttribute('color', new THREE.BufferAttribute(this.sc, 3));
    const pts = new THREE.Points(
      this.sparkGeo,
      new THREE.PointsMaterial({ size: 0.05, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: dot() }),
    );
    pts.frustumCulled = false;
    scene.add(pts);
    for (let i = 0; i < MAX_SPARKS; i++) this.sp[i * 3 + 1] = -999;
  }

  /** A burst of sparks. `spread` 1 is a full sphere; lower values fan out along `dir`. */
  sparks(at: THREE.Vector3, color: number, count: number, speed: number, opts: { dir?: THREE.Vector3; spread?: number; gravity?: number; life?: number } = {}): void {
    const c = new THREE.Color(color);
    const spread = opts.spread ?? 1;
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX_SPARKS;
      const v = new THREE.Vector3(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
      if (opts.dir) v.multiplyScalar(spread).add(opts.dir).normalize();
      v.multiplyScalar(speed * (0.35 + Math.random() * 0.9));
      at.toArray(this.sp, i * 3);
      v.toArray(this.sv, i * 3);
      const b = 0.7 + Math.random() * 0.6;
      this.sc[i * 3] = c.r * b;
      this.sc[i * 3 + 1] = c.g * b;
      this.sc[i * 3 + 2] = c.b * b;
      this.sl[i] = (opts.life ?? 0.45) * (0.5 + Math.random());
      this.sg[i] = opts.gravity ?? 6;
    }
  }

  /** A flat ring that races outward along the ground (or faces the camera when `up` is given). */
  ring(at: THREE.Vector3, color: number, size: number, life = 0.35, up?: THREE.Vector3): void {
    const mesh = new THREE.Mesh(
      this.ringGeo,
      new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    mesh.position.copy(at);
    if (up) mesh.lookAt(at.clone().add(up));
    else mesh.rotation.x = -Math.PI / 2;
    this.scene.add(mesh);
    this.rings.push({ mesh, life, max: life, size });
  }

  /** A bright straight cut through the air, for Blade Focus slashes. */
  streak(center: THREE.Vector3, dir: THREE.Vector3, normal: THREE.Vector3, color: number, length = 2.4): void {
    const geo = new THREE.PlaneGeometry(length, 0.05);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    mesh.position.copy(center);
    const x = dir.clone().normalize();
    const z = normal.clone().normalize();
    const y = z.clone().cross(x).normalize();
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    this.scene.add(mesh);
    this.streaks.push({ mesh, life: 0.4, max: 0.4 });
  }

  /** A translucent copy of a figure frozen in its current pose, left behind by a dodge. */
  afterimage(a: Actor, color: number): void {
    const obj = cloneSkinned(a.root);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false });
    const drop: THREE.Object3D[] = [];
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (m.userData.isOutline) drop.push(m);
      else {
        m.material = mat;
        m.castShadow = false;
      }
    });
    for (const d of drop) d.removeFromParent();
    this.scene.add(obj);
    this.ghosts.push({ obj, mat, life: 0.32, max: 0.32 });
  }

  /**
   * Cuts an actor in two along a world plane. The figure is copied twice, frozen in pose, each copy
   * clipped to one side; the cut faces glow, and the halves fall apart. The original is hidden.
   */
  sever(a: Actor, plane: THREE.Plane, glow: number, push: THREE.Vector3): void {
    a.root.updateMatrixWorld(true);
    for (const side of [1, -1]) {
      const obj = cloneSkinned(a.root);
      const mats: THREE.Material[] = [];
      const drop: THREE.Object3D[] = [];
      const world = side === 1 ? plane.clone() : plane.clone().negate();
      const clipPlane = world.clone();
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        if (m.userData.isOutline) return void drop.push(m);
        const src = m.material as THREE.MeshStandardMaterial;
        const mat = src.clone();
        const prev = src.onBeforeCompile;
        const key = src.customProgramCacheKey?.() ?? '';
        const glowCol = new THREE.Color(glow);
        mat.onBeforeCompile = (shader, r) => {
          prev.call(src, shader, r);
          shader.uniforms.uCutGlow = { value: glowCol };
          shader.fragmentShader = shader.fragmentShader
            .replace('void main() {', 'uniform vec3 uCutGlow;\nvoid main() {')
            .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (!gl_FrontFacing) gl_FragColor = vec4(uCutGlow * 2.5, 1.0);');
        };
        mat.customProgramCacheKey = () => `${key}-cut`;
        mat.side = THREE.DoubleSide;
        mat.clippingPlanes = [clipPlane];
        mat.clipShadows = true;
        m.material = mat;
        mats.push(mat);
      });
      for (const d of drop) d.removeFromParent();
      this.scene.add(obj);
      obj.updateMatrixWorld(true);
      const local = world.clone().applyMatrix4(obj.matrixWorld.clone().invert());
      const vel = plane.normal.clone().multiplyScalar(side * 1.2).add(push).setY(side === 1 ? 1.6 : 0.4);
      const spin = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(side === 1 ? 5 : 1.5);
      this.halves.push({ obj, plane: clipPlane, local, vel, spin, life: 2.6, mats });
    }
    a.root.visible = false;
    a.gone = true;
    const c = a.chest();
    this.sparks(c, glow, 90, 4.5, { gravity: 3, life: 0.9 });
    this.ring(c, glow, 0.9, 0.3, plane.normal);
  }

  update(dt: number): void {
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (this.sl[i] <= 0) continue;
      this.sl[i] -= dt;
      const k = i * 3;
      if (this.sl[i] <= 0) {
        this.sp[k + 1] = -999;
        continue;
      }
      this.sv[k + 1] -= this.sg[i] * dt;
      this.sv[k] *= 1 - 2.5 * dt;
      this.sv[k + 2] *= 1 - 2.5 * dt;
      this.sp[k] += this.sv[k] * dt;
      this.sp[k + 1] += this.sv[k + 1] * dt;
      this.sp[k + 2] += this.sv[k + 2] * dt;
      if (this.sp[k + 1] < 0.01) {
        this.sp[k + 1] = 0.01;
        this.sv[k + 1] *= -0.35;
      }
    }
    this.sparkGeo.attributes.position.needsUpdate = true;
    this.sparkGeo.attributes.color.needsUpdate = true;

    this.rings = this.rings.filter((r) => {
      r.life -= dt;
      const t = 1 - r.life / r.max;
      r.mesh.scale.setScalar(0.1 + r.size * (1 - (1 - t) ** 3));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - t);
      if (r.life > 0) return true;
      this.scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
      return false;
    });
    this.streaks = this.streaks.filter((s) => {
      s.life -= dt;
      const t = s.life / s.max;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = t;
      s.mesh.scale.y = 1 + (1 - t) * 0.8;
      if (s.life > 0) return true;
      this.scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      return false;
    });
    this.ghosts = this.ghosts.filter((g) => {
      g.life -= dt;
      g.mat.opacity = 0.4 * Math.max(0, g.life / g.max);
      if (g.life > 0) return true;
      this.scene.remove(g.obj);
      g.mat.dispose();
      return false;
    });
    this.halves = this.halves.filter((h) => {
      h.life -= dt;
      h.vel.y -= 9 * dt;
      h.obj.position.addScaledVector(h.vel, dt);
      if (h.obj.position.y < 0) {
        h.obj.position.y = 0;
        h.vel.multiplyScalar(0.5);
        h.vel.y = Math.abs(h.vel.y) * 0.2;
        h.spin.multiplyScalar(0.6);
      }
      h.obj.rotation.x += h.spin.x * dt;
      h.obj.rotation.z += h.spin.z * dt;
      h.obj.updateMatrixWorld(true);
      h.plane.copy(h.local).applyMatrix4(h.obj.matrixWorld);
      if (h.life < 0.8) h.obj.position.y -= dt * 0.5;
      if (h.life > 0) return true;
      this.scene.remove(h.obj);
      for (const m of h.mats) m.dispose();
      return false;
    });
  }
}

let dotTex: THREE.Texture | null = null;
function dot(): THREE.Texture {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  dotTex = new THREE.CanvasTexture(c);
  return dotTex;
}
