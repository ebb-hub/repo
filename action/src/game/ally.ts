import * as THREE from 'three';
import { Actor } from './actor';
import { sfx } from './audio';
import type { Foe } from './foe';
import type { Game } from './game';
import { CLASSES, type AllyPower, type ClassId } from './classes';

export interface AllyInfo {
  name: string;
  role: string;
  ability: string;
  blurb: string;
  cooldown: number;
  power: AllyPower;
}

type AllyState = 'move' | 'attack' | 'ability' | 'leap' | 'down' | 'rise' | 'scripted';

/**
 * A squad member of any class. Each fights on their own (at range or up close, by class) and has
 * one ability the player calls on. Many prime targets for the hero's cross-class combos
 * (Brittle, Staggered, Marked); the rest heal or ward the hero.
 */
export class Ally extends Actor {
  readonly info: AllyInfo;
  state: AllyState = 'move';
  stateT = 0;
  cd = 0;
  private swingCd = 1.5;
  downed = false;
  private focusFoe: Foe | null = null;
  private leapFrom = new THREE.Vector3();
  private leapTo = new THREE.Vector3();
  private fired = false;
  private orbit = Math.random() * Math.PI * 2;

  /** Fights at range (bolts) rather than up close (swings). */
  readonly ranged: boolean;

  constructor(
    private game: Game,
    readonly kind: ClassId,
  ) {
    const c = CLASSES[kind].ally;
    super(c.look, 'hero', (c.look.scale ?? 1) > 1.1 ? 0.42 : 0.32, c.hp, 100);
    this.ranged = c.ranged;
    this.info = { name: c.name, role: c.title, ability: c.ability.name, blurb: c.ability.text, cooldown: c.ability.cooldown, power: c.ability.id };
  }

  get alive(): boolean {
    return !this.dead;
  }

  setState(s: AllyState): void {
    this.state = s;
    this.stateT = 0;
  }

  /** Back on their feet at full health, for a retried wave. */
  revive(at: THREE.Vector3): void {
    this.downed = false;
    this.hp = this.maxHp;
    this.attack = null;
    this.pos.copy(at);
    this.vel.set(0, 0, 0);
    this.yaw = Math.PI;
    this.play('Idle', { loop: true, fade: 0.1 });
    this.setState('move');
  }

  /** Squad members don't die: they go down, then get back up. */
  hurt(n: number): void {
    if (this.downed) return;
    this.hp -= n;
    this.flash(0xff4040);
    if (this.hp <= 0) {
      this.hp = 0;
      this.downed = true;
      this.attack = null;
      this.play('Death_A', { fade: 0.05 });
      this.setState('down');
      this.game.hud.popup(`${this.info.name} is down`, 'info');
    }
  }

  /** The target the squad should focus: the hero's lock, the hero's last victim, or the nearest foe. */
  private choose(): Foe | null {
    const g = this.game;
    const h = g.hero;
    if (h.lock?.alive) return h.lock;
    let best: Foe | null = null;
    let d = Infinity;
    for (const f of g.foes) {
      if (!f.alive || f.state === 'spawn') continue;
      // Bulwark protects: favour foes fighting the hero.
      const k = this.distTo(f) + (!this.ranged && f.target === h ? -2 : 0);
      if (k < d) {
        d = k;
        best = f;
      }
    }
    return best;
  }

  /** Player command: use the ability on the hero's target. Returns false if it can't fire. */
  command(): boolean {
    if (this.downed || this.cd > 0 || this.state === 'scripted' || this.state === 'leap') return false;
    const target = this.choose();
    if (!target) return false;
    this.focusFoe = target;
    this.cd = this.info.cooldown;
    if (this.info.power !== 'quake') {
      this.yaw = this.yawTo(target);
      this.play('Spellcast_Shoot', { speed: 0.9, fade: 0.05 });
      this.fired = false;
      this.setState('ability');
      sfx.spell(this.info.power === 'frost' ? 'blue' : 'green');
    } else {
      this.leapFrom.copy(this.pos);
      const dir = new THREE.Vector3(this.pos.x - target.pos.x, 0, this.pos.z - target.pos.z).normalize();
      this.leapTo.copy(target.pos).addScaledVector(dir, target.radius + 0.6);
      this.yaw = this.yawTo(target);
      this.play('2H_Melee_Attack_Slice', { speed: 0.9, fade: 0.05 });
      this.setState('leap');
    }
    this.game.hud.popup(this.info.ability, 'ally');
    return true;
  }

  update(dt: number): void {
    const g = this.game;
    this.stateT += dt;
    if (this.cd > 0) this.cd -= dt;
    this.swingCd -= dt;
    switch (this.state) {
      case 'move': {
        const t = this.choose();
        this.focusFoe = t;
        const h = g.hero;
        let goal: THREE.Vector3;
        if (!t) {
          // No fight: walk at the hero's flank, a little ahead, clear of the camera behind them.
          const fwd = h.forward();
          const side = new THREE.Vector3(-fwd.z, 0, fwd.x).multiplyScalar(this.game.allies.indexOf(this) === 0 ? 1.5 : -1.5);
          goal = h.pos.clone().add(side).addScaledVector(fwd, 0.4);
        } else if (this.ranged) {
          // Keep range: a spot on a circle round the target, off to the side of the hero's line.
          this.orbit += dt * 0.25;
          const base = Math.atan2(h.pos.x - t.pos.x, h.pos.z - t.pos.z) + 1.1 + Math.sin(this.orbit) * 0.5;
          goal = t.pos.clone().add(new THREE.Vector3(Math.sin(base) * 6, 0, Math.cos(base) * 6));
        } else {
          // Flank the target from the side, so Bulwark never stands between the camera and the hero.
          const line = new THREE.Vector3(t.pos.x - h.pos.x, 0, t.pos.z - h.pos.z).normalize();
          const side = new THREE.Vector3(-line.z, 0, line.x);
          if (side.dot(new THREE.Vector3(this.pos.x - t.pos.x, 0, this.pos.z - t.pos.z)) < 0) side.negate();
          goal = t.pos.clone().addScaledVector(side, t.radius + this.radius + 0.75).addScaledVector(line, 0.3);
        }
        const to = new THREE.Vector3(goal.x - this.pos.x, 0, goal.z - this.pos.z);
        const d = to.length();
        const speed = d > 3 ? 3.6 : 2.2;
        if (d > 0.25) {
          to.normalize();
          this.vel.x = to.x * speed;
          this.vel.z = to.z * speed;
          this.play(d > 3 ? 'Running_A' : 'Walking_A', { loop: true, speed: d > 3 ? 1 : 1.3 });
        } else {
          this.vel.multiplyScalar(0.8);
          this.play(this.fig.idle, { loop: true, fade: 0.2 });
        }
        if (t) this.turnTo(this.yawTo(t), 8, dt);
        else if (d > 0.25) this.turnTo(Math.atan2(to.x, to.z), 8, dt);
        // Attack when lined up.
        if (t && this.swingCd <= 0) {
          if (this.ranged && this.distTo(t) < 10) {
            this.play('Ranged_Shoot', { speed: 0.8, fade: 0.05 });
            this.fired = false;
            this.setState('attack');
            this.swingCd = 1.8 + Math.random() * 0.6;
          } else if (!this.ranged && this.distTo(t) < t.radius + this.radius + 1.1) {
            this.play('2H_Melee_Attack_Slice', { speed: 1.1, fade: 0.06 });
            this.fired = false;
            this.setState('attack');
            this.swingCd = 2.4 + Math.random();
          }
        }
        break;
      }
      case 'attack': {
        this.vel.multiplyScalar(0.8);
        const t = this.focusFoe;
        if (t?.alive) this.turnTo(this.yawTo(t), 10, dt);
        const hitAt = this.ranged ? 0.22 : 0.62;
        if (!this.fired && this.stateT >= hitAt) {
          this.fired = true;
          if (t?.alive) {
            if (this.ranged) {
              g.fireBolt(this, t, 'bolt');
              sfx.bolt();
            } else if (this.distTo(t) < t.radius + this.radius + 1.4) {
              g.allyHit(this, t, 9, 16, false);
            }
          }
        }
        if (this.stateT > (this.ranged ? 0.7 : 1.3)) this.setState('move');
        break;
      }
      case 'ability': {
        this.vel.multiplyScalar(0.8);
        const t = this.focusFoe;
        if (t?.alive) this.turnTo(this.yawTo(t), 10, dt);
        if (!this.fired && this.stateT >= 0.3) {
          this.fired = true;
          if (t?.alive) g.allyPower(this, t, this.info.power);
        }
        if (this.stateT > 0.8) this.setState('move');
        break;
      }
      case 'leap': {
        // A heavy jump in an arc, landing in a quake.
        const T = 0.6;
        const k = Math.min(1, this.stateT / T);
        this.pos.lerpVectors(this.leapFrom, this.leapTo, k);
        this.pos.y = Math.sin(k * Math.PI) * 1.6;
        this.vel.set(0, 0, 0);
        if (k >= 1) {
          this.pos.y = 0;
          g.quake(this, this.pos.clone(), 2.6);
          this.setState('attack');
          this.fired = true;
          this.stateT = 0.7;
        }
        break;
      }
      case 'down':
        this.vel.set(0, 0, 0);
        if (this.stateT > 10) {
          this.downed = false;
          this.hp = this.maxHp * 0.4;
          this.play('Spawn_Ground', { fade: 0.1 });
          this.setState('rise');
          g.hud.popup(`${this.info.name} is back up`, 'info');
        }
        break;
      case 'rise':
        if (this.stateT > 1.3) this.setState('move');
        break;
      case 'scripted':
        this.vel.multiplyScalar(0.8);
        break;
    }
    if (this.state !== 'leap') {
      this.pos.x += this.vel.x * dt;
      this.pos.z += this.vel.z * dt;
    }
    super.update(dt);
  }
}
