import * as THREE from 'three';
import { Actor } from './actor';
import { sfx } from './audio';
import type { Game } from './game';
import { HERO_LOOK } from './looks';
import { HERO_DASH_STRIKE, HERO_HEAVY, HERO_LIGHT, HERO_RIPOSTE, RALLY_TIME, type AttackDef } from './rules';
import type { Foe } from './foe';
import { Trail } from './fx';

export type HeroState = 'free' | 'attack' | 'charge' | 'dodge' | 'hurt' | 'guardbroken' | 'recoil' | 'scripted' | 'down';

const RUN = 3.1;
const SPRINT = 4.8;
const GUARD_WALK = 1.5;
const DODGE_TIME = 0.4;
const DODGE_DIST = 3.0;

/** The player's Inquisitive. Reads input, moves, and runs the attack, guard and dodge states. */
export class Hero extends Actor {
  state: HeroState = 'free';
  stateT = 0;
  combo = 0;
  /** Seconds left in which the next light attack continues the string. */
  comboWindow = 0;
  chargeT = 0;
  private chargeMul = 1;
  dodgeT = 0;
  private dodgeDir = new THREE.Vector3();
  private ghostsLeft = 0;
  /** Seconds left in which a light attack becomes a riposte. */
  riposte = 0;
  guarding = false;
  lock: Foe | null = null;
  /** Health lost recently that can be won back by attacking. */
  rally = 0;
  rallyT = 0;
  focus = 30;
  toll = 0;
  /** Target the current swing homes in on. */
  private homing: Foe | null = null;
  readonly trail = new Trail(0x9ff6ff);
  private moveAmt = 0;

  constructor(private game: Game) {
    super(HERO_LOOK, 'hero', 0.3, 100, 100);
    this.yaw = Math.PI;
  }

  /** Whether a guard press now counts: free, charging, or past the active frames of a swing. */
  get canDeflect(): boolean {
    if (this.state === 'free' || this.state === 'charge') return true;
    return this.state === 'attack' && !!this.attack && this.attackT > this.attack.windup + this.attack.active;
  }

  get dodgeAge(): number | null {
    return this.state === 'dodge' ? this.dodgeT : null;
  }

  get moving(): number {
    return this.moveAmt;
  }

  /** Input direction on the ground, in world space, from WASD or the left stick. */
  private wish(): THREE.Vector3 {
    const m = this.game.input.move();
    const { fwd, right } = this.game.cam.basis();
    return fwd.multiplyScalar(m.y).addScaledVector(right, m.x);
  }

  setState(s: HeroState): void {
    this.state = s;
    this.stateT = 0;
  }

  /** Best enemy to swing at: the lock target, else the closest one roughly where the player is pushing. */
  pickTarget(maxDist = 6): Foe | null {
    if (this.lock?.alive) return this.lock;
    const wish = this.wish();
    const dir = wish.lengthSq() > 0.01 ? wish.normalize() : this.game.cam.basis().fwd;
    let best: Foe | null = null;
    let score = Infinity;
    for (const f of this.game.foes) {
      if (!f.alive || f.state === 'spawn') continue;
      const d = this.distTo(f);
      if (d > maxDist) continue;
      const to = new THREE.Vector3(f.pos.x - this.pos.x, 0, f.pos.z - this.pos.z).normalize();
      const ang = Math.acos(THREE.MathUtils.clamp(to.dot(dir), -1, 1));
      if (ang > 1.4 && d > 1.6) continue;
      const s = d + ang * 2.5;
      if (s < score) {
        score = s;
        best = f;
      }
    }
    return best;
  }

  startAttack(a: AttackDef, mul = 1, keepClip = false): void {
    this.attack = a;
    this.attackT = 0;
    this.chargeMul = mul;
    this.struck.clear();
    this.homing = this.pickTarget(a.id === 'dash' ? 7 : 6);
    if (this.homing) this.yaw = this.yawTo(this.homing);
    if (!keepClip) this.play(a.clip, { speed: a.speed, fade: 0.06 });
    else this.setClipSpeed(a.speed);
    this.setState('attack');
    sfx.whoosh(a.heavy ? 1.6 : 1);
  }

  private startDodge(): void {
    const w = this.wish();
    if (w.lengthSq() < 0.01) w.copy(this.forward()).negate();
    this.dodgeDir.copy(w.normalize());
    this.dodgeT = 0;
    this.ghostsLeft = 3;
    this.attack = null;
    this.trail.active = false;
    const back = this.dodgeDir.dot(this.forward()) < -0.3;
    if (back) this.play('Dodge_Backward', { speed: 2.2, fade: 0.05 });
    else {
      if (!this.lock) this.yaw = Math.atan2(this.dodgeDir.x, this.dodgeDir.z);
      this.play('Running_A', { speed: 2, fade: 0.05, loop: true });
    }
    this.setState('dodge');
    sfx.dodge(false);
  }

  /** Damage taken: health falls but a share stays recoverable as rally for a few seconds. */
  takeDamage(n: number): void {
    this.hp -= n;
    this.rally = Math.min(this.rally + n * 0.75, this.maxHp - Math.max(0, this.hp));
    this.rallyT = RALLY_TIME;
  }

  update(dt: number): void {
    const g = this.game;
    const input = g.input;
    this.stateT += dt;
    this.comboWindow -= dt;
    this.riposte -= dt;
    if (this.rallyT > 0) this.rallyT -= dt;
    else this.rally = Math.max(0, this.rally - dt * 25);
    if (this.lock && !this.lock.alive) this.lock = null;
    if (this.postureHold > 0) this.postureHold -= dt;
    else this.posture = Math.max(0, this.posture - dt * (this.guarding ? 18 : 12) * (0.4 + 0.6 * this.hp / this.maxHp));

    const wish = this.wish();
    const wishLen = Math.min(1, wish.length());
    this.moveAmt = 0;
    this.guarding = false;

    switch (this.state) {
      case 'free': {
        if (this.tryActions()) break;
        this.guarding = input.isHeld('guard');
        const sprint = input.sprinting() && !this.guarding && !this.lock;
        const speed = this.guarding ? GUARD_WALK : sprint ? SPRINT : RUN;
        if (wishLen > 0.05) {
          const dir = wish.clone().normalize();
          this.vel.x = dir.x * speed * wishLen;
          this.vel.z = dir.z * speed * wishLen;
          this.moveAmt = sprint ? 1 : 0.4;
        } else {
          this.vel.x *= Math.max(0, 1 - dt * 14);
          this.vel.z *= Math.max(0, 1 - dt * 14);
        }
        if (this.lock) this.turnTo(this.yawTo(this.lock), 14, dt);
        else if (wishLen > 0.05) this.turnTo(Math.atan2(wish.x, wish.z), 12, dt);
        if (this.guarding) this.play('Idle_Shield', { loop: true, fade: 0.08 });
        else if (wishLen > 0.05) {
          const strafing = this.lock && Math.abs(new THREE.Vector3(wish.x, 0, wish.z).normalize().dot(this.forward())) < 0.6;
          if (strafing || wishLen < 0.5) this.play('Walking_A', { loop: true, speed: 1.6 });
          else this.play('Running_A', { loop: true, speed: sprint ? 1.35 : 1.05 });
        } else this.play('Idle_Combat', { loop: true, fade: 0.2 });
        break;
      }
      case 'attack': {
        const a = this.attack!;
        this.attackT += dt;
        const t = this.attackT;
        // Lunge: close the gap to the target through the windup (freeflow), or step forward if none.
        if (t < a.windup + a.active) {
          let need = a.lunge;
          if (this.homing?.alive) {
            this.turnTo(this.yawTo(this.homing), 20, dt);
            const gap = this.distTo(this.homing) - (this.homing.radius + this.radius + a.range * 0.45);
            need = Math.max(0, Math.min(gap, 6));
          }
          const span = a.windup + a.active;
          const sp = Math.min(16, need / Math.max(0.05, span - t) + a.lunge / span);
          const f = this.forward();
          this.vel.x = f.x * sp;
          this.vel.z = f.z * sp;
        } else {
          this.vel.x *= Math.max(0, 1 - dt * 16);
          this.vel.z *= Math.max(0, 1 - dt * 16);
        }
        this.trail.active = t > a.windup * 0.6 && t < a.windup + a.active + 0.05;
        if (a.spin && t > a.windup && t < a.windup + a.active) this.yaw += (Math.PI * 2 * dt) / a.active;
        if (t >= a.windup && t <= a.windup + a.active) g.heroSwing(this, a, this.chargeMul);
        const end = a.windup + a.active + a.recover;
        const cancel = a.windup + a.active + a.recover * 0.3;
        if (t >= cancel) {
          if (input.pending('guard', 0.1)) {
            this.trail.active = false;
            this.attack = null;
            this.setState('free');
            break;
          }
          if (input.pending('dodge')) {
            input.take('dodge');
            this.startDodge();
            break;
          }
          if (this.combo > 0 && this.combo < HERO_LIGHT.length && input.take('light', 0.4)) {
            this.chainLight();
            break;
          }
          if (input.take('heavy', 0.3)) {
            this.startCharge();
            break;
          }
        }
        if (t >= end) {
          this.trail.active = false;
          this.attack = null;
          this.comboWindow = this.combo >= HERO_LIGHT.length ? 0 : 0.35;
          if (this.combo >= HERO_LIGHT.length) this.combo = 0;
          this.setState('free');
        }
        break;
      }
      case 'charge': {
        // Hold to charge: the pose freezes at the top of the swing while the blade gathers light.
        this.chargeT += dt;
        if (this.clipTime > 0.42) this.setClipSpeed(0);
        const lock = this.lock ?? this.pickTarget();
        if (lock) this.turnTo(this.yawTo(lock), 8, dt);
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 10));
        const b = this.blade();
        if (b && Math.random() < 0.6) g.fx.sparks(b.tip, this.chargeT > 0.7 ? 0xffd27a : 0x9ff6ff, 1, 0.8, { gravity: -1, life: 0.3 });
        if (this.chargeT > 0.7 && this.chargeT - dt <= 0.7) {
          sfx.clang(true);
          g.fx.ring(this.chest(), 0xffd27a, 0.8, 0.25, g.cam.cam.position.clone().sub(this.chest()));
        }
        if (input.take('dodge')) {
          this.startDodge();
          break;
        }
        if (!input.isHeld('heavy') || this.chargeT > 1.2) {
          const full = this.chargeT > 0.7;
          this.startAttack(HERO_HEAVY, full ? 1.8 : 1 + this.chargeT * 0.6, true);
        }
        break;
      }
      case 'dodge': {
        this.dodgeT += dt;
        const k = Math.max(0, 1 - this.dodgeT / DODGE_TIME);
        const sp = (DODGE_DIST / DODGE_TIME) * 2 * k;
        this.vel.x = this.dodgeDir.x * sp;
        this.vel.z = this.dodgeDir.z * sp;
        if (this.ghostsLeft > 0 && this.dodgeT > (3 - this.ghostsLeft) * 0.06) {
          g.fx.afterimage(this, 0x5ff0dc);
          this.ghostsLeft--;
        }
        if (this.lock) this.turnTo(this.yawTo(this.lock), 10, dt);
        // A light attack late in the dodge becomes a dashing cut.
        if (this.dodgeT > 0.2 && input.take('light', 0.25)) {
          this.combo = 1;
          this.startAttack(HERO_DASH_STRIKE);
          break;
        }
        if (this.dodgeT >= DODGE_TIME) {
          if (input.take('dodge', 0.15)) this.startDodge();
          else this.setState('free');
        }
        break;
      }
      case 'hurt':
      case 'recoil':
      case 'guardbroken': {
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 7));
        const len = this.state === 'guardbroken' ? 1.0 : this.state === 'recoil' ? 0.38 : 0.42;
        // A dodge can break out of a light flinch early.
        if (this.state !== 'guardbroken' && this.stateT > 0.22 && input.take('dodge')) {
          this.startDodge();
          break;
        }
        if (this.stateT >= len) this.setState('free');
        break;
      }
      case 'scripted':
      case 'down':
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 10));
        break;
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.trail.update(dt, this.trail.active ? this.blade() : null);
    super.update(dt);
  }

  /** Actions available from the free state. Returns true if one started. */
  private tryActions(): boolean {
    const g = this.game;
    const input = g.input;
    if (input.take('dodge')) {
      this.startDodge();
      return true;
    }
    if (input.take('light')) {
      const t = this.pickTarget(2.6);
      if (t && t.state === 'broken') {
        g.execute(t);
        return true;
      }
      if (this.riposte > 0) {
        this.riposte = 0;
        this.combo = 1;
        this.startAttack(HERO_RIPOSTE);
        return true;
      }
      if (this.comboWindow <= 0) this.combo = 0;
      this.chainLight();
      return true;
    }
    if (input.take('heavy')) {
      this.startCharge();
      return true;
    }
    return false;
  }

  private chainLight(): void {
    const a = HERO_LIGHT[Math.min(this.combo, HERO_LIGHT.length - 1)];
    this.combo++;
    this.startAttack(a);
  }

  private startCharge(): void {
    const t = this.pickTarget(2.6);
    if (t && t.state === 'broken') {
      this.game.execute(t);
      return;
    }
    this.chargeT = 0;
    this.combo = 0;
    this.attack = null;
    this.play(HERO_HEAVY.clip, { speed: 1.1, fade: 0.08 });
    this.setState('charge');
  }

  /** Knocked off balance by a hit. */
  flinch(kind: 'hurt' | 'recoil' | 'guardbroken', push: THREE.Vector3): void {
    this.attack = null;
    this.trail.active = false;
    this.vel.copy(push);
    this.combo = 0;
    this.play(kind === 'guardbroken' ? 'Hit_Knockback' : 'Hit_A', { speed: kind === 'guardbroken' ? 1 : 1.3, fade: 0.04 });
    this.setState(kind);
  }

  /** Perfect dodge: the dodge carries on, and the next strike can be a riposte. */
  onPerfectDodge(): void {
    this.riposte = 0.9;
    sfx.dodge(true);
  }
}
