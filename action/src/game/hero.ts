import * as THREE from 'three';
import { Actor } from './actor';
import { sfx } from './audio';
import type { Game } from './game';
import { RONIN_LOOK } from './looks';
import { dressRonin, holsterGun, MUZZLE, type Outfit } from './outfit';
import { reach, type Arm } from '../../../src/three/holds';
import { GUN, HERO_DASH_STRIKE, PERFECT_DODGE_WINDOW, HERO_HEAVY, HERO_IAI, HERO_LIGHT, HERO_RIPOSTE, RALLY_TIME, STANCES, TAKEDOWN_COMBO, rechargeChambers, stanced, type AttackDef, type Stance } from './rules';
import type { Foe } from './foe';
import { buildMods, CLASSES, DEFAULT_BUILD, type Build, type Mods } from './classes';
import { Trail } from './fx';

export type HeroState = 'free' | 'attack' | 'charge' | 'dodge' | 'shoot' | 'hurt' | 'guardbroken' | 'recoil' | 'scripted' | 'down';

const RUN = 3.1;
const SPRINT = 4.8;
const GUARD_WALK = 1.5;
const DODGE_TIME = 0.4;
const DODGE_DIST = 3.0;

/**
 * The player's Ronin. Reads input, moves, and runs the attack, guard, dodge and quickdraw states.
 * The katana rides in its scabbard while he runs and comes out in a draw cut; the revolver lives
 * in a cross-draw holster and comes out in the left hand for a quickdraw.
 */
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
  /** Which of the three stances the blade is in (Mirror to start: the parrying stance). */
  stanceIx = 1;
  /** The class build, and the numbers its traits change. */
  build: Build = DEFAULT_BUILD;
  mods: Required<Mods> = buildMods(DEFAULT_BUILD);
  /** Class power effects running now. */
  rageT = 0;
  surgeT = 0;
  patienceT = 0;
  smite = false;
  sneak = 0;
  infuse = 0;
  /** Blows a squad mate's ward will soak. */
  ward = 0;
  /** A perfect parry's counter-cut, waiting for the hero to be free to throw it. */
  private counterOn: Foe | null = null;
  private counterT = 0;
  /** Target the current swing homes in on. */
  private homing: Foe | null = null;
  readonly trail = new Trail(0x9ff6ff);
  private moveAmt = 0;

  readonly outfit: Outfit;
  /** Revolver chambers loaded, and the recharge clock. */
  chambers = GUN.chambers;
  private rechargeT = 0;
  /** The quickdraw in progress. */
  private gunT = 0;
  private shots = 0;
  private nextShot = 0;
  private lastShot = -1;
  private gunAim = new THREE.Vector3(0, 0, 1);
  private gunKick = 0;
  private queued = false;
  /** How far the gun is out of the holster: 0 holstered, 1 in the hand and aimed. */
  private gunOut = 0;
  /** Seconds running with the blade drawn, and seconds since the last fight action. */
  private runT = 0;
  private calmT = 0;
  private armL: Arm | null = null;

  constructor(private game: Game) {
    super(RONIN_LOOK, 'hero', 0.3, 100, 100);
    this.yaw = Math.PI;
    this.outfit = dressRonin(this.fig);
    this.adopt(this.outfit.materials);
    this.outfit.setSheathed(true);
    const b = (n: string) => this.fig.body.getObjectByName(n)!;
    this.armL = { upper: b('upperarm_l'), lower: b('lowerarm_l'), hand: b('hand_l'), side: -1 };
    this.trail.setColor(this.stance.color);
  }

  /** Takes on a class build: its traits change health and the numbers the fight reads. */
  setBuild(b: Build): void {
    this.build = b;
    this.mods = buildMods(b);
    this.maxHp = 100 + this.mods.hp;
    this.hp = this.maxHp;
  }

  get power(): (typeof CLASSES)[keyof typeof CLASSES]['power'] {
    return CLASSES[this.build.main].power;
  }

  get stance(): Stance {
    return STANCES[this.stanceIx];
  }

  /** Steps to the next stance: a flick of the wrist, a new grip and a new trail colour. */
  cycleStance(): void {
    this.stanceIx = (this.stanceIx + 1) % STANCES.length;
    const s = this.stance;
    this.trail.setColor(s.color);
    this.game.onStance(s);
  }

  /** After a perfect parry: cut back at the attacker as soon as the hero can move. */
  queueCounter(f: Foe): void {
    this.counterOn = f;
    this.counterT = 0.05;
  }

  get sheathed(): boolean {
    return this.outfit.sheathed;
  }

  /** Blade out of the scabbard, with a ring of steel. */
  drawBlade(): void {
    if (!this.outfit.sheathed) return;
    this.outfit.setSheathed(false);
    this.calmT = 0;
    sfx.slice();
    this.game.fx.sparks(this.outfit.scabbardMouth(), 0xfff0d0, 10, 2.2, { gravity: 1, life: 0.2 });
  }

  private sheatheBlade(): void {
    if (this.outfit.sheathed) return;
    this.outfit.setSheathed(true);
    sfx.holster();
  }

  /** A perfect deflect loads a chamber straight away. */
  reloadOne(): void {
    if (this.chambers < GUN.chambers) {
      this.chambers++;
      this.game.fx.sparks(this.outfit.gun.getWorldPosition(new THREE.Vector3()), 0xffa040, 8, 1.2, { gravity: 0, life: 0.3 });
    }
  }

  /** Whether a guard press now counts: free, charging, or past the active frames of a swing. */
  get canDeflect(): boolean {
    if (this.state === 'free' || this.state === 'charge') return true;
    return this.state === 'attack' && !!this.attack && this.attackT > this.attack.windup + this.attack.active;
  }

  /** How far into a dodge he is, as the rules read it: a monk's wider perfect window counts as early. */
  get dodgeAge(): number | null {
    if (this.state !== 'dodge') return null;
    const t = this.dodgeT;
    return t <= PERFECT_DODGE_WINDOW + this.mods.perfectDodge ? Math.min(t, PERFECT_DODGE_WINDOW) : t;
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

  startAttack(base: AttackDef, mul = 1, keepClip = false, at: Foe | null = null): void {
    const a = stanced(base, this.stance);
    this.attack = a;
    this.attackT = 0;
    this.chargeMul = mul;
    this.struck.clear();
    // Freeflow: the swing glides to the next foe, further in Tempest.
    this.homing = at ?? this.pickTarget(this.stance.glide + (a.id === 'dash' ? 1 : 0));
    if (this.homing) {
      this.yaw = this.yawTo(this.homing);
      if (this.distTo(this.homing) > 2.6) this.game.fx.afterimage(this, this.stance.color);
    }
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

    if (this.state !== 'shoot') ({ chambers: this.chambers, timer: this.rechargeT } = rechargeChambers(this.chambers, this.rechargeT, dt * this.mods.recharge));
    // Class effects tick down; a druid's vigour knits wounds.
    this.rageT -= dt;
    this.surgeT -= dt;
    this.patienceT -= dt;
    if (this.mods.regen && this.state !== 'down' && this.hp > 0) this.hp = Math.min(this.maxHp, this.hp + this.mods.regen * dt);
    // Anything that needs the blade draws it: swings, charges, executions and set pieces.
    if (this.outfit.sheathed && (this.state === 'attack' || this.state === 'charge' || this.state === 'scripted')) this.drawBlade();

    if (this.counterOn) {
      this.counterT -= dt;
      const ready = this.state === 'free' || this.state === 'charge' || (this.state === 'attack' && this.canDeflect);
      if (!this.counterOn.alive || this.state === 'down' || this.state === 'scripted' || this.state === 'hurt') this.counterOn = null;
      else if (this.counterT <= 0 && ready) {
        const f = this.counterOn;
        this.counterOn = null;
        this.riposte = 0;
        this.combo = 1;
        this.startAttack(HERO_RIPOSTE, 1.4, false, f);
        this.game.events.counter++;
      }
    }

    const wish = this.wish();
    const wishLen = Math.min(1, wish.length());
    this.moveAmt = 0;
    this.guarding = false;

    switch (this.state) {
      case 'free': {
        if (this.tryActions()) break;
        this.guarding = input.isHeld('guard');
        if (this.guarding) this.drawBlade();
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
        // Running puts the blade away; so does a quiet moment with nobody close.
        this.calmT = this.guarding ? 0 : this.calmT + dt;
        this.runT = wishLen > 0.5 && !this.lock && !this.guarding ? this.runT + dt : 0;
        if (!this.outfit.sheathed && (this.runT > 0.4 || (this.calmT > 5 && !g.foes.some((f) => f.alive && this.distTo(f) < 6)))) this.sheatheBlade();
        if (this.guarding) this.play('Idle_Shield', { loop: true, fade: 0.08 });
        else if (wishLen > 0.05) {
          const strafing = this.lock && Math.abs(new THREE.Vector3(wish.x, 0, wish.z).normalize().dot(this.forward())) < 0.6;
          if (strafing || wishLen < 0.5) this.play('Walking_A', { loop: true, speed: 1.6 });
          else this.play('Running_A', { loop: true, speed: sprint ? 1.35 : 1.05 });
        } else this.play(this.outfit.sheathed ? 'Idle' : 'Idle_Combat', { loop: true, fade: 0.2 });
        break;
      }
      case 'shoot': {
        this.updateShot(dt);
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
            need = Math.max(0, Math.min(gap, this.stance.glide));
          }
          const span = a.windup + a.active;
          const sp = Math.min(22, need / Math.max(0.05, span - t) + a.lunge / span);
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
          if (input.take('shoot', 0.3) && this.startShot()) break;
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
        const full = this.stance.charge;
        if (b && Math.random() < 0.6) g.fx.sparks(b.tip, this.chargeT > full ? 0xffd27a : 0x9ff6ff, 1, 0.8, { gravity: -1, life: 0.3 });
        if (this.chargeT > full && this.chargeT - dt <= full) {
          sfx.clang(true);
          g.fx.ring(this.chest(), 0xffd27a, 0.8, 0.25, g.cam.cam.position.clone().sub(this.chest()));
        }
        if (input.take('dodge')) {
          this.startDodge();
          break;
        }
        if (!input.isHeld('heavy') || this.chargeT > full + 0.5) {
          const done = this.chargeT > full;
          this.startAttack(HERO_HEAVY, done ? 1.8 : 1 + (this.chargeT / full) * 0.42, true);
        }
        break;
      }
      case 'dodge': {
        this.dodgeT += dt;
        const k = Math.max(0, 1 - this.dodgeT / DODGE_TIME);
        const sp = ((DODGE_DIST * this.mods.dodge) / DODGE_TIME) * 2 * k;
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
        if (this.dodgeT > 0.12 && input.take('shoot', 0.25) && this.startShot()) break;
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
    this.outfit.update(dt);
    this.poseGun(dt);
  }

  /** Actions available from the free state. Returns true if one started. */
  private tryActions(): boolean {
    const g = this.game;
    const input = g.input;
    if (input.take('dodge')) {
      this.startDodge();
      return true;
    }
    if (input.take('stance')) this.cycleStance();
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
      if (this.outfit.sheathed) {
        // The draw cut: out of the scabbard and through the target in one motion.
        this.combo = 1;
        this.startAttack(HERO_IAI);
        g.fx.ring(this.outfit.scabbardMouth(), 0xfff0d0, 0.6, 0.15, g.cam.cam.position.clone().sub(this.chest()));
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
    if (input.take('shoot')) return this.startShot();
    return false;
  }

  /** For the tutorial: the blade goes straight back in its scabbard. */
  sheatheNow(): void {
    this.outfit.setSheathed(true);
  }

  // ------------------------------------------------------------ the quickdraw

  /** Draws and fires. An empty gun only clicks. */
  private startShot(): boolean {
    if (this.chambers <= 0) {
      sfx.dryFire();
      this.game.hud.popup('Chambers empty', 'info');
      return false;
    }
    this.attack = null;
    this.trail.active = false;
    this.gunT = 0;
    this.shots = 0;
    this.nextShot = GUN.draw * (1 - this.gunOut);
    this.lastShot = -1;
    this.queued = false;
    this.calmT = 0;
    this.play(this.outfit.sheathed ? 'Idle' : 'Idle_Combat', { loop: true, fade: 0.08 });
    this.setState('shoot');
    sfx.whoosh(0.5);
    return true;
  }

  /** Seconds the gun stays up after a shot fired in Blade Focus. */
  private focusGun = 0;

  /** A shot in Blade Focus: the gun comes up in the left hand while the world stands still. */
  focusShot(target: Foe | null): void {
    if (this.chambers <= 0) {
      sfx.dryFire();
      this.game.hud.popup('Chambers empty', 'info');
      return;
    }
    this.chambers--;
    this.rechargeT = 0;
    if (target) {
      this.gunAim.copy(target.chest().sub(this.chest()).normalize());
      this.turnTo(this.yawTo(target), 100, 1);
    } else this.gunAim.copy(this.forward());
    this.gunKick = 1;
    this.focusGun = 0.6;
    // Snap the gun into the hand at once: the shot comes before the draw would finish.
    this.gunOut = 1;
    this.poseGun(0);
    this.game.heroShot(this, target, false);
  }

  /** Where the revolver's muzzle is now, in world space. */
  muzzle(out = new THREE.Vector3()): THREE.Vector3 {
    return this.outfit.gun.localToWorld(out.copy(MUZZLE));
  }

  private updateShot(dt: number): void {
    const g = this.game;
    const input = g.input;
    this.gunT += dt;
    this.vel.multiplyScalar(Math.max(0, 1 - dt * 12));
    const target = g.shotTarget(this.shots);
    if (target) this.turnTo(this.yawTo(target), 24, dt);
    else if (this.lock) this.turnTo(this.yawTo(this.lock), 24, dt);
    // Point the arm at the next target as it draws.
    const aimAt = target ? target.chest() : this.chest().add(this.forward().multiplyScalar(10));
    this.gunAim.lerp(aimAt.sub(this.chest()).normalize(), this.shots === 0 ? 1 : Math.min(1, dt * 30)).normalize();

    if (this.shots > 0 && input.take('shoot')) this.queued = true;
    const fanning = this.shots > 0 && input.isHeld('shoot');
    if (this.gunT >= this.nextShot && this.shots < GUN.chambers && (this.shots === 0 || fanning || this.queued)) {
      this.queued = false;
      if (this.chambers <= 0) {
        sfx.dryFire();
        this.nextShot = Infinity;
      } else {
        this.chambers--;
        this.rechargeT = 0;
        this.shots++;
        this.lastShot = this.gunT;
        this.nextShot = this.gunT + this.stance.gun.fanGap;
        this.gunKick = 1;
        g.heroShot(this, target, this.shots > 1);
      }
    }
    if (this.shots === 0) return;
    // After the last shot: blade or dodge can cut the follow-through short.
    if (this.gunT > this.lastShot + 0.05) {
      if (input.take('dodge')) {
        this.startDodge();
        return;
      }
      if (input.take('light', 0.2)) {
        if (this.comboWindow <= 0 && this.combo >= HERO_LIGHT.length) this.combo = 0;
        if (this.outfit.sheathed) {
          this.combo = 1;
          this.startAttack(HERO_IAI);
        } else this.chainLight();
        return;
      }
      if (input.take('heavy', 0.2)) {
        this.startCharge();
        return;
      }
    }
    if (!fanning && !this.queued && this.gunT >= this.lastShot + GUN.hold + GUN.holster) {
      sfx.holster();
      this.setState('free');
    }
  }

  /** How far out of the holster the gun should be this frame. */
  private gunGoal(): number {
    if (this.focusGun > 0) return 1;
    if (this.state !== 'shoot') return 0;
    if (this.shots === 0) return Math.min(1, this.gunT / GUN.draw + this.gunOut);
    const settle = this.gunT - this.lastShot - GUN.hold;
    if (settle <= 0 || this.game.input.isHeld('shoot')) return 1;
    return Math.max(0, 1 - settle / GUN.holster);
  }

  /** Places the revolver and, when it's out, swings the left arm to aim it. Runs after the clip poses the body. */
  private poseGun(dt: number): void {
    const o = this.outfit;
    holsterGun(o);
    this.focusGun = Math.max(0, this.focusGun - dt);
    const goal = this.gunGoal();
    this.gunOut = goal >= this.gunOut ? goal : Math.max(goal, this.gunOut - dt / GUN.holster);
    this.gunKick = Math.max(0, this.gunKick - dt * 9);
    const k = this.gunOut;
    if (k <= 0.001 || !this.armL) return;
    const ease = k * k * (3 - 2 * k);
    const arm = this.armL;
    const root = this.root;
    root.updateWorldMatrix(true, false);
    const holsterPos = o.gun.getWorldPosition(new THREE.Vector3());
    const holsterQ = o.gun.getWorldQuaternion(new THREE.Quaternion());
    const shoulder = arm.upper.getWorldPosition(new THREE.Vector3());
    const elbow = arm.lower.getWorldPosition(new THREE.Vector3());
    const wrist = arm.hand.getWorldPosition(new THREE.Vector3());
    const len = shoulder.distanceTo(elbow) + elbow.distanceTo(wrist);
    const up = new THREE.Vector3(0, 1, 0);
    const aim = this.gunAim.clone();
    const handAim = shoulder.clone().addScaledVector(aim, len * 0.92).addScaledVector(up, 0.02 * this.gunKick);
    const handAt = holsterPos.clone().lerp(handAim, ease);
    const left = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const pole = shoulder.clone().addScaledVector(left, 0.3).addScaledVector(up, -0.5);
    reach(arm, handAt, pole, Math.min(1, k * 3));
    // The gun rides from the holster to the palm, turning from holster-down to aimed.
    const palm = arm.hand.localToWorld(new THREE.Vector3(0, 0.085, 0.015));
    const pos = holsterPos.lerp(palm, ease);
    const x = new THREE.Vector3().crossVectors(up, aim).normalize();
    const y = new THREE.Vector3().crossVectors(aim, x).normalize();
    const aimQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, aim));
    aimQ.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.55 * this.gunKick));
    const q = holsterQ.slerp(aimQ, ease);
    o.gun.position.copy(root.worldToLocal(pos));
    o.gun.quaternion.copy(root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));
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
    // A full combo meter turns the heavy into a Takedown on whoever is in glide range.
    const far = this.game.comboCount >= TAKEDOWN_COMBO ? this.pickTarget(this.stance.glide + 1) : null;
    if (far && this.game.takedown(far)) return;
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
