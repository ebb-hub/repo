import * as THREE from 'three';

/**
 * Over-the-shoulder camera. Free look orbits the hero with the mouse or right stick; lock-on swings
 * behind the hero to keep the target framed. Pulls in when a pillar blocks the view, shakes on
 * impact (trauma model: shake grows with the square of trauma), and can be handed a cinematic shot.
 */
export class ShoulderCam {
  readonly cam: THREE.PerspectiveCamera;
  yaw = Math.PI;
  pitch = 0.26;
  private pivot = new THREE.Vector3();
  private trauma = 0;
  private t = 0;
  private dist = 2.9;
  private fov = 62;
  shoulder = 0.42;
  /** Extra zoom for Blade Focus or executions (0 = normal, 1 = tight). */
  tight = 0;
  private tightNow = 0;
  fovKick = 0;
  /** A scripted shot: the camera eases to `pos` looking at `look` while it lasts. */
  cinematic: { pos: THREE.Vector3; look: THREE.Vector3; t: number } | null = null;
  private cineBlend = 0;
  private ray = new THREE.Raycaster();
  colliders: THREE.Object3D[] = [];

  constructor(aspect: number) {
    this.cam = new THREE.PerspectiveCamera(62, aspect, 0.05, 900);
  }

  /** Jumps straight to the cinematic shot with no blend (menus). */
  cut(): void {
    this.cineBlend = 1;
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy, -0.55, 0.95);
  }

  /** Camera-relative ground vectors for movement input. */
  basis(): { fwd: THREE.Vector3; right: THREE.Vector3 } {
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    return { fwd, right };
  }

  update(dt: number, hero: THREE.Vector3, target: THREE.Vector3 | null, moving: number): void {
    this.t += dt;
    // Lock-on: aim the camera along hero -> target, and tilt down a little to frame both.
    if (target) {
      const want = Math.atan2(target.x - hero.x, target.z - hero.z);
      let d = want - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * 7);
      const far = Math.hypot(target.x - hero.x, target.z - hero.z);
      const wantPitch = THREE.MathUtils.clamp(0.32 - far * 0.02 + (target.y - hero.y) * -0.1, 0.08, 0.45);
      this.pitch += (wantPitch - this.pitch) * Math.min(1, dt * 3);
    }
    this.pivot.lerp(new THREE.Vector3(hero.x, hero.y + 0.95, hero.z), 1 - Math.exp(-dt * 14));
    this.tightNow += (this.tight - this.tightNow) * Math.min(1, dt * 6);
    const dist = THREE.MathUtils.lerp(2.9, 1.5, this.tightNow);
    const shoulder = THREE.MathUtils.lerp(this.shoulder, 0.5, this.tightNow);
    const cp = Math.cos(this.pitch);
    const back = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const origin = this.pivot.clone().addScaledVector(right, shoulder);
    // Pull in front of anything between the hero and the camera.
    let d = dist;
    if (this.colliders.length) {
      this.ray.set(origin, back);
      this.ray.far = dist + 0.2;
      const hit = this.ray.intersectObjects(this.colliders, true)[0];
      if (hit) d = Math.max(0.4, hit.distance - 0.2);
    }
    this.dist += (d - this.dist) * Math.min(1, dt * (d < this.dist ? 25 : 4));
    const pos = origin.clone().addScaledVector(back, this.dist);
    pos.y = Math.max(0.15, pos.y);
    const lookAt = origin.clone().addScaledVector(back, -4);

    // Blend toward a cinematic shot when one is running.
    if (this.cinematic) {
      this.cinematic.t -= dt;
      if (this.cinematic.t <= 0) this.cinematic = null;
    }
    this.cineBlend += ((this.cinematic ? 1 : 0) - this.cineBlend) * Math.min(1, dt * (this.cinematic ? 9 : 4));
    if (this.cinematic) {
      this.lastCine.pos.copy(this.cinematic.pos);
      this.lastCine.look.copy(this.cinematic.look);
    }
    if (this.cineBlend > 0.001) {
      pos.lerp(this.lastCine.pos, this.cineBlend);
      lookAt.lerp(this.lastCine.look, this.cineBlend);
    }
    this.cam.position.copy(pos);
    this.cam.lookAt(lookAt);

    // Shake: smooth noise, scaled by trauma squared.
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const s = this.trauma * this.trauma;
    if (s > 0) {
      const n = (f: number, o: number) => Math.sin(this.t * f + o) * 0.6 + Math.sin(this.t * f * 2.3 + o * 1.7) * 0.4;
      this.cam.rotateZ(n(37, 1) * s * 0.05);
      this.cam.rotateX(n(41, 4) * s * 0.035);
      this.cam.rotateY(n(43, 9) * s * 0.035);
    }
    const fov = 62 + moving * 6 - this.tightNow * 12 + this.fovKick;
    this.fov += (fov - this.fov) * Math.min(1, dt * 5);
    this.fovKick *= Math.exp(-dt * 8);
    if (Math.abs(this.cam.fov - this.fov) > 0.01) {
      this.cam.fov = this.fov;
      this.cam.updateProjectionMatrix();
    }
  }

  private lastCine = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
}
