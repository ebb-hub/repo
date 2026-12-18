import * as THREE from 'three';
import { makeFigure, type Figure, type Look } from '../../../src/three/assets';
import type { AttackDef } from './rules';

export type Team = 'hero' | 'foe';

/** Shared base for the hero, the squad and every enemy: a figure, health, posture and statuses. */
export class Actor {
  readonly fig: Figure;
  readonly root: THREE.Group;
  /** Every lit material on the figure, for hit flashes. */
  protected mats: THREE.MeshStandardMaterial[] = [];
  private flashT = 0;
  private flashColor = new THREE.Color();
  private action: THREE.AnimationAction | null = null;
  private clipName = '';

  yaw = 0;
  readonly vel = new THREE.Vector3();
  hp: number;
  maxHp: number;
  posture = 0;
  postureMax: number;
  /** Seconds before posture starts to recover. */
  postureHold = 0;
  /** Ice from Ves's lattice: the next strike shatters. */
  brittle = 0;
  /** Bulwark's quake: can't act, takes more posture. */
  staggered = 0;
  /** A hunter's mark or a mocking verse: takes more from everything. */
  marked = 0;
  dead = false;
  /** Set once the body has been cut apart or dissolved and should leave the scene. */
  gone = false;
  /** The attack running now and how long it has run. */
  attack: AttackDef | null = null;
  attackT = 0;
  /** Targets already struck by the current swing. */
  struck = new Set<Actor>();
  height = 1;
  /** Set while see-through because the camera is too close. */
  faded = false;

  constructor(
    look: Look,
    public team: Team,
    public radius: number,
    hp: number,
    posture: number,
  ) {
    this.fig = makeFigure(look);
    this.root = this.fig.root;
    this.hp = this.maxHp = hp;
    this.postureMax = posture;
    this.height = look.scale ?? 1;
    this.fig.body.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && (o as THREE.Mesh).isMesh && !o.userData.isOutline && 'emissive' in m) {
        m.userData.baseEmissive = m.emissive.clone();
        m.userData.baseIntensity = m.emissiveIntensity;
        this.mats.push(m);
      }
    });
  }

  /** Adds materials built after the figure (worn gear) to hit flashes. */
  protected adopt(mats: THREE.MeshStandardMaterial[]): void {
    for (const m of mats) {
      if (this.mats.includes(m) || !('emissive' in m)) continue;
      m.userData.baseEmissive = m.emissive.clone();
      m.userData.baseIntensity = m.emissiveIntensity;
      this.mats.push(m);
    }
  }

  get pos(): THREE.Vector3 {
    return this.root.position;
  }

  get alive(): boolean {
    return !this.dead;
  }

  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  /** Chest height, where sparks fly and markers float. */
  chest(out = new THREE.Vector3()): THREE.Vector3 {
    return out.copy(this.pos).setY(this.pos.y + 0.62 * this.height);
  }

  /** Flat distance and bearing to another actor. */
  distTo(o: Actor | THREE.Vector3): number {
    const p = o instanceof Actor ? o.pos : o;
    return Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
  }

  yawTo(o: Actor | THREE.Vector3): number {
    const p = o instanceof Actor ? o.pos : o;
    return Math.atan2(p.x - this.pos.x, p.z - this.pos.z);
  }

  /** Turns toward a yaw at up to `rate` radians a second. */
  turnTo(target: number, rate: number, dt: number): void {
    let d = target - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    const step = rate * dt;
    this.yaw += Math.abs(d) <= step ? d : Math.sign(d) * step;
  }

  /** Angle between facing and the direction to `o`. */
  angleTo(o: Actor): number {
    let d = this.yawTo(o) - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return Math.abs(d);
  }

  /** Plays a clip. Clips never return to idle by themselves: the state machine decides. */
  play(name: string, opts: { speed?: number; fade?: number; loop?: boolean; from?: number } = {}): void {
    if (opts.loop && this.clipName === name && this.action) {
      this.action.timeScale = opts.speed ?? 1;
      return;
    }
    void this.fig.play(name, { loop: opts.loop, fade: opts.fade ?? 0.1, speed: opts.speed ?? 1, hold: true });
    this.clipName = name;
    // The figure keeps its current action private; find it through the mixer's root clip lookup.
    const mixer = this.fig.mixer as THREE.AnimationMixer & { _actions: THREE.AnimationAction[] };
    this.action = mixer._actions.find((a) => a.isRunning() && a.getClip().name === name) ?? null;
    if (this.action && opts.from) this.action.time = opts.from;
  }

  get clip(): string {
    return this.clipName;
  }

  /** Sets the playback rate of the current clip (0 freezes a pose, as when charging). */
  setClipSpeed(s: number): void {
    if (this.action) this.action.timeScale = s;
  }

  get clipTime(): number {
    return this.action?.time ?? 0;
  }

  flash(color: number, dur = 0.09): void {
    this.flashT = dur;
    this.flashColor.set(color);
  }

  update(dt: number): void {
    this.fig.mixer.update(dt);
    this.root.rotation.y = this.yaw;
    if (this.brittle > 0) this.brittle -= dt;
    if (this.staggered > 0) this.staggered -= dt;
    if (this.marked > 0) this.marked -= dt;
    // Hit flash first; otherwise a cold blue sheen while brittle.
    const flashing = this.flashT > 0;
    if (flashing) this.flashT -= dt;
    for (const m of this.mats) {
      if (flashing) {
        m.emissive.copy(this.flashColor);
        m.emissiveIntensity = 0.9;
      } else if (this.brittle > 0) {
        m.emissive.setRGB(0.25, 0.55, 0.9);
        m.emissiveIntensity = 0.45;
      } else if (this.marked > 0) {
        m.emissive.setRGB(0.9, 0.2, 0.25);
        m.emissiveIntensity = 0.3;
      } else {
        m.emissive.copy(m.userData.baseEmissive as THREE.Color);
        m.emissiveIntensity = m.userData.baseIntensity as number;
      }
    }
  }

  /** Sword tip and hilt in world space, for blade trails. Null when the figure holds no blade. */
  blade(): { tip: THREE.Vector3; base: THREE.Vector3 } | null {
    const hand = this.fig.body.getObjectByName('hand_r');
    const prop = hand?.children.find((c) => c.name && /Sword|Katana|Axe|Warhammer|Mace|Knife|Staff|Rapier/.test(c.name));
    if (!prop) return null;
    const len = /2H|Katana|Warhammer|Staff/.test(prop.name) ? 1.05 : 0.8;
    return { tip: prop.localToWorld(new THREE.Vector3(len, 0, 0)), base: prop.localToWorld(new THREE.Vector3(0.18, 0, 0)) };
  }
}
