import * as THREE from 'three';
import { Actor } from './actor';
import { sfx } from './audio';
import type { Game } from './game';
import { FOE_LOOKS } from './looks';
import { ENEMIES, postureRegen, type AttackDef, type EnemyDef, type EnemyKind } from './rules';

export type FoeState = 'spawn' | 'stalk' | 'attack' | 'hit' | 'guard' | 'broken' | 'dead' | 'scripted';

/**
 * An enemy. Enemies take turns: only a couple may swing at the hero at once (attack tokens),
 * the rest circle at a distance, so a crowd reads like a duel with an audience, not a pile-on.
 */
export class Foe extends Actor {
  readonly def: EnemyDef;
  state: FoeState = 'spawn';
  stateT = 0;
  private cooldown: number;
  private string: AttackDef[] = [];
  private stringIdx = 0;
  private circleDir = Math.random() < 0.5 ? 1 : -1;
  private circleFlip = 2 + Math.random() * 3;
  /** Who this enemy is fighting: the hero or a squad member. */
  target: Actor;
  /** Hits taken in quick succession; makes a guard more likely. */
  private recentHits = 0;
  private recentT = 0;
  /** Set when the windup glint has fired for the current swing. */
  private glinted = false;
  telegraph: 'normal' | 'peril' | null = null;
  brokenMax = 3;
  phase = 1;
  /** Flags the boss's second phase speed-up. */
  haste = 1;
  /** Which attacks this foe may use; the tutorial narrows it to teach one thing at a time. */
  mode: 'any' | 'passive' | 'normal' | 'peril' = 'any';

  constructor(
    private game: Game,
    readonly kind: EnemyKind,
  ) {
    super(FOE_LOOKS[kind], 'foe', ENEMIES[kind].radius, ENEMIES[kind].hp, ENEMIES[kind].posture);
    this.def = ENEMIES[kind];
    this.target = game.hero;
    this.cooldown = 1 + Math.random() * 1.5;
    this.brokenMax = this.def.boss ? 3.6 : 3;
  }

  get attacking(): boolean {
    return this.state === 'attack';
  }

  setState(s: FoeState): void {
    this.state = s;
    this.stateT = 0;
    if (s !== 'attack') this.telegraph = null;
  }

  spawn(): void {
    this.play(this.kind === 'revenant' ? 'Spawn_Ground' : 'Idle_Combat', { fade: 0 });
    this.setState('spawn');
  }

  private pickString(): AttackDef[] {
    const all = this.def.strings;
    const s = this.mode === 'normal' ? all.filter((x) => !x.some((a) => a.perilous)) : this.mode === 'peril' ? all.filter((x) => x.some((a) => a.perilous)) : all;
    const d = this.distTo(this.target);
    // Perilous attacks are rarer, and favoured when the hero hangs back guarding.
    const weights: number[] = s.map((str) => (str.some((a) => a.perilous) ? (this.game.hero.guarding ? 0.45 : 0.22) : 1));
    if (this.def.boss && d > 2.6) weights[2] = (weights[2] ?? 0) + 1.5;
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < s.length; i++) if ((r -= weights[i]) <= 0) return s[i];
    return s[0];
  }

  private beginSwing(a: AttackDef): void {
    this.attack = a;
    this.attackT = 0;
    this.struck.clear();
    this.glinted = false;
    this.play(a.clip, { speed: a.speed * this.haste, fade: 0.08 });
    this.telegraph = a.perilous ? 'peril' : 'normal';
    if (a.perilous) {
      sfx.peril();
      this.game.hud.popup('PERIL', 'peril', this);
    }
  }

  update(dt: number): void {
    const g = this.game;
    this.stateT += dt;
    this.recentT -= dt;
    if (this.recentT <= 0) this.recentHits = 0;
    if (this.state !== 'dead' && this.state !== 'broken') {
      if (this.postureHold > 0) this.postureHold -= dt;
      else this.posture = Math.max(0, this.posture - postureRegen(this.hp / this.maxHp, this.postureMax, this.state === 'guard') * dt);
    }
    if (!this.target.alive || (this.target !== g.hero && (this.target as { downed?: boolean }).downed)) this.target = g.hero;
    const toT = this.distTo(this.target);
    const reach = this.def.reach + this.target.radius + this.radius;

    switch (this.state) {
      case 'spawn':
        if (this.stateT > (this.kind === 'revenant' ? 1.4 : 0.6)) this.setState('stalk');
        break;
      case 'stalk': {
        this.cooldown -= dt * (this.staggered > 0 ? 0 : 1);
        this.turnTo(this.yawTo(this.target), 6, dt);
        const ready = this.mode !== 'passive' && this.cooldown <= 0 && this.staggered <= 0 && g.grantToken(this);
        let move = new THREE.Vector3();
        const toward = new THREE.Vector3(this.target.pos.x - this.pos.x, 0, this.target.pos.z - this.pos.z).normalize();
        const side = new THREE.Vector3(-toward.z, 0, toward.x).multiplyScalar(this.circleDir);
        let speed = this.def.speed;
        if (this.staggered > 0) {
          move.set(0, 0, 0);
        } else if (ready) {
          if (this.def.ranged || toT <= reach + 0.15) {
            this.string = this.pickString();
            this.stringIdx = 0;
            this.setState('attack');
            this.beginSwing(this.string[0]);
            break;
          }
          move.copy(toward);
          speed *= 1.25;
        } else {
          // Keep a ring of distance, strafing round the target. Archers hold further back.
          const want = this.def.ranged ? 6.5 : this.def.boss ? 2.4 : 3.6;
          this.circleFlip -= dt;
          if (this.circleFlip <= 0) {
            this.circleDir *= -1;
            this.circleFlip = 2 + Math.random() * 3;
          }
          move.copy(side).multiplyScalar(0.6);
          if (toT > want + 0.6) move.addScaledVector(toward, 1);
          else if (toT < want - 0.6) move.addScaledVector(toward, -0.8);
          speed *= 0.45;
        }
        if (move.lengthSq() > 0.001) move.normalize();
        this.vel.x = move.x * speed;
        this.vel.z = move.z * speed;
        const moving = move.lengthSq() > 0.001;
        if (this.staggered > 0) this.play('Hit_Knockback', { loop: true, speed: 0.4 });
        else if (!moving) this.play(this.fig.idle, { loop: true, fade: 0.2 });
        else if (this.kind === 'revenant') this.play('Zombie_Walk', { loop: true, speed: 1.4 });
        else if (speed > this.def.speed) this.play('Running_A', { loop: true });
        else this.play('Walking_A', { loop: true, speed: 1.2 });
        break;
      }
      case 'attack': {
        const a = this.attack!;
        const h = this.haste;
        this.attackT += dt * h;
        const t = this.attackT;
        // Track the target through most of the windup, then commit, so a late dodge works.
        if (t < a.windup - 0.18) this.turnTo(this.yawTo(this.target), a.perilous ? 4 : 7, dt);
        // A glint on the blade marks the moment to deflect.
        if (!this.glinted && t >= a.windup - 0.2 && !a.projectile) {
          this.glinted = true;
          const b = this.blade();
          const at = b?.tip ?? this.chest();
          g.fx.sparks(at, a.perilous ? 0xff3030 : 0xffe0a0, 14, 1.4, { gravity: 0, life: 0.25 });
          g.fx.ring(at, a.perilous ? 0xff3030 : 0xffe0a0, 0.45, 0.2, g.cam.cam.position.clone().sub(at));
        }
        const span = a.windup + a.active;
        if (t < span && a.lunge > 0) {
          const f = this.forward();
          const gap = toT - reach * 0.75;
          const sp = Math.max(0, Math.min(a.lunge, gap + 0.3)) / span;
          this.vel.x = f.x * sp * h;
          this.vel.z = f.z * sp * h;
        } else this.vel.multiplyScalar(Math.max(0, 1 - dt * 10));
        if (a.spin && t > a.windup && t < span) this.yaw += (Math.PI * 2 * dt * h) / a.active;
        if (t >= a.windup && t <= span) {
          if (a.projectile) {
            if (!this.struck.has(this)) {
              this.struck.add(this);
              g.fireProjectile(this, a);
            }
          } else g.foeSwing(this, a);
        }
        if (t >= span) this.telegraph = null;
        if (t >= span + a.recover) {
          this.stringIdx++;
          if (this.stringIdx < this.string.length) this.beginSwing(this.string[this.stringIdx]);
          else {
            this.attack = null;
            this.cooldown = (this.def.boss ? 0.7 : 1.4) + Math.random() * (this.def.boss ? 0.8 : 2.2);
            g.releaseToken(this);
            // Sometimes turn on a squad member instead.
            const allies = g.allies.filter((x) => !x.downed);
            if (!this.def.boss && allies.length && Math.random() < 0.3) this.target = allies[Math.floor(Math.random() * allies.length)];
            else this.target = g.hero;
            this.setState('stalk');
          }
        }
        break;
      }
      case 'hit':
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
        if (this.stateT > 0.38) this.setState('stalk');
        break;
      case 'guard':
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
        this.turnTo(this.yawTo(g.hero), 10, dt);
        if (this.stateT > 0.32) {
          // A guard turns straight into a counter.
          this.cooldown = 0;
          this.target = g.hero;
          g.forceToken(this);
          this.setState('stalk');
        }
        break;
      case 'broken':
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
        if (this.stateT > this.brokenMax) {
          this.posture = this.postureMax * 0.5;
          this.setState('stalk');
          this.play(this.fig.idle, { loop: true });
        }
        break;
      case 'dead':
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 6));
        if (this.stateT > 1.6 && !this.gone) {
          const a = Math.max(0, 1 - (this.stateT - 1.6) / 0.8);
          this.fig.setOpacity(a);
          if (Math.random() < 0.5) g.fx.sparks(this.chest().setY(0.2 + Math.random() * 0.6), 0x3ee08f, 2, 0.6, { gravity: -2, life: 0.8 });
          if (a <= 0) {
            this.gone = true;
            this.root.visible = false;
          }
        }
        break;
      case 'scripted':
        this.vel.multiplyScalar(Math.max(0, 1 - dt * 10));
        break;
    }
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    super.update(dt);
  }

  /** Called by the game when a hero strike lands on this foe and isn't guarded. */
  flinch(push: THREE.Vector3): void {
    this.recentHits++;
    this.recentT = 1.2;
    if (this.state === 'attack' && this.attack?.hyper) return;
    if (this.state === 'broken' || this.state === 'dead' || this.state === 'scripted') return;
    if (this.state === 'attack') this.game.releaseToken(this);
    this.attack = null;
    this.vel.copy(push);
    this.play('Hit_A', { speed: 1.2, fade: 0.03 });
    this.setState('hit');
  }

  /** A Snap Shot: the attack being wound up is stopped cold, even a boss's. */
  interrupt(push: THREE.Vector3): void {
    if (this.state === 'attack') this.game.releaseToken(this);
    this.attack = null;
    this.vel.copy(push);
    this.recentHits++;
    this.recentT = 1.2;
    this.play('Hit_Knockback', { speed: 1.4, fade: 0.03 });
    this.setState('hit');
  }

  /** In the windup of a swing or cast, before it lands. */
  get windingUp(): boolean {
    return this.state === 'attack' && !!this.attack && this.attackT < this.attack.windup;
  }

  /** Should this foe guard the strike coming in? */
  wantsGuard(heavy: boolean): boolean {
    if (this.state !== 'stalk' && this.state !== 'hit' && this.state !== 'guard') return false;
    if (this.staggered > 0 || this.brittle > 0 || this.def.guard <= 0) return false;
    const chance = this.def.guard * (this.recentHits >= 2 ? 1.8 : 0.7) * (heavy ? 0.5 : 1);
    return Math.random() < chance;
  }

  guard(): void {
    this.recentHits = 0;
    this.attack = null;
    this.play('Idle_Shield', { fade: 0.03 });
    this.setState('guard');
  }

  breakPosture(): void {
    if (this.state === 'attack') this.game.releaseToken(this);
    this.attack = null;
    this.posture = this.postureMax;
    // Down on one knee, reeling: open for a deathblow.
    this.play('Crouch', { loop: true, speed: 0.6, fade: 0.12 });
    this.setState('broken');
  }

  die(): void {
    if (this.state === 'attack') this.game.releaseToken(this);
    this.dead = true;
    this.attack = null;
    this.play('Death_A', { speed: 1.1, fade: 0.05 });
    this.setState('dead');
  }
}
