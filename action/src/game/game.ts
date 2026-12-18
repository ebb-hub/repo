import * as THREE from 'three';
import { makeRenderer } from '../../../src/three/deco';
import { Post } from '../../../src/three/post';
import { Ally } from './ally';
import { buildArena, ARENA_RADIUS, type Arena } from './arena';
import type { Actor } from './actor';
import { sfx } from './audio';
import { ShoulderCam } from './camera';
import { Foe } from './foe';
import { Fx } from './fx';
import { Hero } from './hero';
import { Input } from './input';
import { ICHOR } from './looks';
import { DEFAULT_BUILD, type AllyPower, type Build } from './classes';
import {
  COMBO_TIMEOUT, GUN, PARRY_CHAIN_TIME, TAKEDOWN_COMBO, WAVES, comboRank, crossCombo, isPerfectParry, parryPosture, rallyGain, resolveDefence, resolveShot, type AttackDef, type Stance,
} from './rules';
import type { Hud } from '../ui/hud';
import { settings } from './settings';
import { Tutorial, type Counter } from './tutorial';

interface Projectile {
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  team: 'hero' | 'foe';
  kind: 'necrotic' | 'bolt' | 'frost';
  damage: number;
  posture: number;
  life: number;
  owner: Actor;
  target: Actor | null;
}

interface Sequence {
  t: number;
  dur: number;
  step: (t: number, dt: number) => void;
  end: () => void;
}

export interface Stats {
  time: number;
  maxCombo: number;
  deflects: number;
  executions: number;
  severs: number;
  combos: number;
}

/**
 * Runs the fight: the hero, the squad and the enemies, hit resolution, time effects
 * (hit-stop, slow motion), Blade Focus, executions, tag-team takedowns and the waves.
 */
export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cam: ShoulderCam;
  readonly input: Input;
  readonly fx: Fx;
  readonly hero: Hero;
  readonly allies: Ally[] = [];
  foes: Foe[] = [];
  private arena: Arena;
  private post: Post;
  private projectiles: Projectile[] = [];
  private tokens = new Set<Foe>();
  private seq: Sequence | null = null;
  private fill = new THREE.PointLight(0xffe2c4, 2.2, 7, 1.4);

  /** Real seconds of freeze-frame left. */
  private hitstop = 0;
  /** Real seconds of slow motion left, and how slow. */
  private slowT = 0;
  private slowScale = 1;
  /** Blade Focus: time nearly stops and each click is a cut. */
  focusMode = false;
  private focusT = 0;
  focusTarget: Foe | null = null;
  cutAngle = 0;

  comboCount = 0;
  private comboT = 0;
  /** Parries in a row, each within a few seconds of the last. */
  parryChain = 0;
  private parryChainT = 0;
  private lastRank = -1;
  wave = -1;
  private waveDelay = 0;
  private spawnQueue: { kind: Foe['kind']; t: number }[] = [];
  state: 'menu' | 'play' | 'won' | 'lost' = 'menu';
  mode: 'campaign' | 'tutorial' = 'campaign';
  tutorial: Tutorial | null = null;
  /** Running totals of notable moves, which the tutorial watches. */
  readonly events: Record<Counter, number> = { deflect: 0, dodgePeril: 0, shatter: 0, crush: 0, execute: 0, focusSever: 0, tag: 0, heavyFull: 0, chain4: 0, hits: 0, shots: 0, snap: 0, fan: 0, iai: 0, perfect: 0, counter: 0, chain3: 0, takedown: 0, stance: 0, power: 0 };
  onPause: (paused: boolean) => void = () => undefined;
  onEnd: (result: 'won' | 'lost' | 'trained') => void = () => undefined;
  /** A new campaign wave begins: a checkpoint to save. */
  onWave: (wave: number) => void = () => undefined;
  private menuT = 0;
  readonly stats: Stats = { time: 0, maxCombo: 0, deflects: 0, executions: 0, severs: 0, combos: 0 };
  boss: Foe | null = null;
  paused = false;

  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly hud: Hud,
  ) {
    this.renderer = makeRenderer(canvas);
    this.renderer.localClippingEnabled = true;
    this.cam = new ShoulderCam(innerWidth / innerHeight);
    this.input = new Input(canvas);
    this.arena = buildArena(this.scene);
    this.cam.colliders = this.arena.blockers;
    this.fx = new Fx(this.scene);
    // A soft warm fill that rides with the camera, so fighters read against the night.
    this.fill.position.set(0, 0, 0);
    this.scene.add(this.fill);
    this.post = new Post(this.renderer, this.scene, this.cam.cam, 0.35);
    this.renderer.toneMappingExposure = 1.05;
    this.hero = new Hero(this);
    this.hero.pos.set(0, 0, 6);
    this.scene.add(this.hero.root, this.hero.trail.mesh);
    this.setSquad(DEFAULT_BUILD);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  resize(): void {
    const w = innerWidth;
    const h = innerHeight;
    this.cam.cam.aspect = w / h;
    this.cam.cam.updateProjectionMatrix();
    this.post.setSize(w, h);
  }

  /** The hero's class and the squad's classes. Squad mates are rebuilt to match. */
  setSquad(b: Build): void {
    this.hero.setBuild(b);
    for (const a of this.allies) this.scene.remove(a.root);
    this.allies.length = 0;
    b.allies.forEach((k, i) => {
      const a = new Ally(this, k);
      a.pos.set(i === 0 ? -1.5 : 1.5, 0, 7.5);
      a.yaw = Math.PI;
      this.allies.push(a);
      this.scene.add(a.root);
    });
    this.hud.squadChanged();
  }

  /** Starts a fight. `wave` resumes a saved campaign from the start of that wave. */
  start(mode: 'campaign' | 'tutorial', build: Build = DEFAULT_BUILD, wave = 0): void {
    this.setSquad(mode === 'tutorial' ? DEFAULT_BUILD : build);
    this.wave = wave - 1;
    this.mode = mode;
    this.state = 'play';
    this.waveDelay = 1.2;
    this.cam.cinematic = null;
    this.cam.yaw = this.hero.yaw;
    this.input.flush();
    if (mode === 'tutorial') {
      this.tutorial = new Tutorial(this);
      this.hud.banner('Training Yard', 'House Cannith sparring constructs');
      this.tutorial.start();
    }
  }

  lessonPassed(): void {
    sfx.combo(3);
    this.hud.lessonPassed();
    this.hud.popup('LESSON COMPLETE', 'good');
  }

  tutorialDone(): void {
    sfx.bell(false);
    this.hud.lesson(null);
    this.state = 'won';
    setTimeout(() => this.onEnd('trained'), 1200);
  }

  // ------------------------------------------------------------ tokens

  /** Lets at most two melee foes (and one caster) swing at a time; a boss always may. */
  grantToken(f: Foe): boolean {
    if (this.tokens.has(f) || f.def.boss) return true;
    let melee = 0;
    let ranged = 0;
    for (const t of this.tokens) (t.def.ranged ? ranged++ : melee++);
    if (f.target !== this.hero) return true;
    if (f.def.ranged ? ranged >= 1 : melee >= 2) return false;
    this.tokens.add(f);
    return true;
  }

  releaseToken(f: Foe): void {
    this.tokens.delete(f);
  }

  forceToken(f: Foe): void {
    this.tokens.add(f);
  }

  // ------------------------------------------------------------ time

  freeze(sec: number): void {
    this.hitstop = Math.max(this.hitstop, sec);
  }

  slow(sec: number, scale: number): void {
    this.slowT = Math.max(this.slowT, sec);
    this.slowScale = scale;
  }

  // ------------------------------------------------------------ hits

  /** Checks a hero swing's arc against every foe; each is struck at most once per swing. */
  heroSwing(h: Hero, a: AttackDef, mul: number): void {
    for (const f of this.foes) {
      if (!f.alive || h.struck.has(f) || f.state === 'spawn') continue;
      const d = h.distTo(f);
      if (d > a.range + f.radius + 0.1) continue;
      if (!a.spin && h.angleTo(f) > a.arc) continue;
      h.struck.add(f);
      this.strikeFoe(f, a, mul);
    }
  }

  private strikeFoe(f: Foe, a: AttackDef, mul: number): void {
    const h = this.hero;
    const contact = f.chest().lerp(h.chest(), 0.35);
    const away = new THREE.Vector3(f.pos.x - h.pos.x, 0, f.pos.z - h.pos.z).normalize();
    const camDir = this.cam.cam.position.clone().sub(contact);

    // The foe guards: sparks, a clang, and the hero is knocked back. Heavy strikes break guard.
    if (f.wantsGuard(!!a.heavy)) {
      if (a.heavy && mul > 1.4) {
        this.events.heavyFull++;
        f.posture += a.posture * mul * 1.2;
        this.fx.sparks(contact, 0xffd27a, 50, 5, { gravity: 4 });
        sfx.clang(false);
        sfx.hit(true);
        this.hud.popup('GUARD BREAK', 'good', f);
        this.freeze(0.1);
        this.cam.shake(0.4);
        this.input.rumble(0.8, 0.5, 160);
        if (f.posture >= f.postureMax) this.breakFoe(f);
        else f.flinch(away.clone().multiplyScalar(3));
        return;
      }
      f.guard();
      f.posture += a.posture * 0.45;
      f.postureHold = 1;
      this.fx.sparks(contact, 0xffe0a0, 26, 4, { gravity: 5 });
      this.fx.ring(contact, 0xffe0a0, 0.5, 0.18, camDir);
      sfx.block();
      this.freeze(0.05);
      this.cam.shake(0.15);
      this.input.rumble(0.3, 0.4, 80);
      h.flinch('recoil', away.clone().multiplyScalar(-2.5));
      if (f.posture >= f.postureMax) this.breakFoe(f);
      return;
    }

    const combo = crossCombo(f, !!a.heavy);
    this.events.hits++;
    if (a.id === 'l4') this.events.chain4++;
    if (a.id === 'iai') this.events.iai++;
    if (a.id === 'heavy' && mul > 1.4) this.events.heavyFull++;
    if (combo) this.events[combo]++;
    let dmg = a.damage * mul * h.mods.damage * this.markMul(f);
    if (h.rageT > 0) dmg *= 1.4;
    if (a.id === 'riposte') dmg *= 1 + h.mods.riposte;
    if (h.sneak > 0) {
      h.sneak--;
      dmg *= 2;
      this.hud.popup('CRITICAL', 'good', f);
    }
    if (h.smite && a.heavy) {
      h.smite = false;
      dmg *= 3;
      h.hp = Math.min(h.maxHp, h.hp + 15);
      this.fx.ring(contact, 0xfff0c0, 2.2, 0.4, camDir);
      this.fx.sparks(contact, 0xfff0c0, 80, 5, { gravity: -2, life: 0.8 });
      this.hud.popup('DIVINE SMITE', 'big');
    }
    let posture = a.posture * mul;
    if (f.staggered > 0) posture *= 1.5;
    if (combo === 'shatter') {
      dmg *= 3;
      posture *= 1.5;
      f.brittle = 0;
      sfx.shatter();
      this.fx.sparks(contact, 0x9fe8ff, 120, 6, { gravity: 6, life: 0.8 });
      this.fx.ring(contact, 0x9fe8ff, 2, 0.35, camDir);
      this.hud.popup('SHATTER', 'combo', f);
      this.stats.combos++;
      this.addFocus(12);
    } else if (combo === 'crush') {
      dmg *= 1.5;
      posture *= 2.5;
      f.staggered = 0;
      sfx.crush();
      this.fx.ring(f.pos.clone().setY(0.05), 0xffb45a, 3, 0.4);
      this.hud.popup('CRUSH', 'combo', f);
      this.stats.combos++;
      this.addFocus(12);
    }
    if (f.def.boss) posture *= 0.8;
    f.hp -= dmg;
    f.posture += posture;
    f.postureHold = 1.6;
    // Rally: striking back wins back health lost a moment ago.
    if (h.rallyT > 0 && h.rally > 0) {
      const g = rallyGain(dmg * h.mods.rally, h.rally);
      h.hp = Math.min(h.maxHp, h.hp + g);
      h.rally -= g;
    }
    this.addFocus(a.heavy ? 6 : 3.5);
    this.bumpCombo();

    const heavy = !!a.heavy || combo !== null;
    this.fx.sparks(contact, ICHOR[f.kind], heavy ? 45 : 24, heavy ? 5 : 3.5, { dir: away.clone().setY(0.4), spread: 0.8, gravity: 9 });
    this.fx.sparks(contact, 0xfff0d0, 10, 4, { gravity: 2, life: 0.2 });
    f.flash(0xffffff, 0.08);
    sfx.hit(heavy);
    this.freeze(heavy ? 0.1 : 0.055);
    this.cam.shake(heavy ? 0.38 : 0.2);
    this.cam.fovKick = heavy ? -3 : -1.2;
    this.input.rumble(heavy ? 0.7 : 0.35, heavy ? 0.5 : 0.25, heavy ? 140 : 70);

    if (f.hp <= 0) {
      this.killFoe(f, away);
      return;
    }
    if (f.posture >= f.postureMax) {
      this.breakFoe(f);
      return;
    }
    f.flinch(away.clone().multiplyScalar(a.knockback ?? 1));
  }

  private breakFoe(f: Foe): void {
    f.breakPosture();
    sfx.clang(true);
    this.fx.ring(f.chest(), 0xd4af37, 1.6, 0.4, this.cam.cam.position.clone().sub(f.chest()));
    this.fx.sparks(f.chest(), 0xd4af37, 60, 5, { gravity: 3 });
    this.hud.popup('BROKEN', 'good', f);
    this.freeze(0.12);
    this.cam.shake(0.3);
    this.input.rumble(0.6, 0.8, 180);
  }

  private killFoe(f: Foe, away: THREE.Vector3): void {
    this.onKill();
    f.die();
    f.vel.copy(away).multiplyScalar(2.5);
    this.slow(0.35, 0.35);
    this.cam.shake(0.3);
    if (f === this.boss) this.onBossDown();
  }

  /** Checks a foe swing against its target (and the hero, if they stand in the way). */
  foeSwing(f: Foe, a: AttackDef): void {
    const targets: Actor[] = [this.hero, ...this.allies.filter((x) => !x.downed)];
    for (const t of targets) {
      if (f.struck.has(t) || !t.alive) continue;
      if (t === this.hero && this.hero.state === 'down') continue;
      const d = f.distTo(t);
      if (d > a.range + t.radius + 0.05) continue;
      if (!a.spin && f.angleTo(t) > a.arc) continue;
      f.struck.add(t);
      if (t === this.hero) this.strikeHero(f, a.damage, a.posture, !!a.perilous, a.knockback ?? 1.4);
      else (t as Ally).hurt(a.damage * 0.8);
    }
  }

  /** Resolves a strike on the hero: deflect, block, dodge, or take it. */
  private strikeHero(src: Actor, damage: number, posture: number, perilous: boolean, knock: number, projectile?: Projectile): void {
    const h = this.hero;
    if (h.state === 'scripted' || h.state === 'down' || this.focusMode) return;
    const stance = h.stance;
    const since = h.canDeflect ? this.input.since('guard') : Infinity;
    const res = resolveDefence(
      {
        sinceGuardPress: since,
        guarding: h.guarding,
        dodgeAge: h.dodgeAge,
        staggered: h.state === 'guardbroken',
      },
      perilous,
      stance,
    );
    const contact = h.chest().lerp(src.chest(), 0.4);
    const push = new THREE.Vector3(h.pos.x - src.pos.x, 0, h.pos.z - src.pos.z).normalize();
    const camDir = this.cam.cam.position.clone().sub(contact);
    switch (res) {
      case 'perfect-dodge':
        if (perilous) this.events.dodgePeril++;
        h.onPerfectDodge();
        this.slow(0.9, 0.25);
        this.addFocus(10);
        this.hud.popup('PERFECT DODGE', 'good');
        this.fx.ring(h.chest(), 0x5ff0dc, 1.6, 0.4, camDir);
        return;
      case 'dodged':
        if (perilous) this.events.dodgePeril++;
        return;
      case 'deflect': {
        this.stats.deflects++;
        this.events.deflect++;
        const perfect = isPerfectParry(since, stance) || perilous || h.patienceT > 0;
        this.parryChain = this.parryChainT > 0 ? this.parryChain + 1 : 1;
        this.parryChainT = PARRY_CHAIN_TIME;
        if (this.parryChain === 3) this.events.chain3++;
        if (perfect) this.events.perfect++;
        h.posture += posture * (perfect ? 0 : 0.15);
        h.postureHold = 0.4;
        h.riposte = 0.8;
        h.reloadOne();
        this.fx.sparks(contact, 0xffe8a0, 70, 6.5, { gravity: 6 });
        this.fx.sparks(contact, 0xffffff, 20, 3, { gravity: 0, life: 0.15 });
        this.fx.ring(contact, 0xffe0a0, 1.1, 0.25, camDir);
        sfx.clang(true);
        this.freeze(0.11);
        this.cam.shake(0.25);
        this.input.rumble(0.4, 1, 120);
        this.hud.flash('deflect');
        this.addFocus(perfect ? 12 : 8);
        this.bumpCombo();
        if (perfect) {
          this.hud.popup(perilous ? 'MIRRORED' : 'PERFECT PARRY', 'good');
          this.fx.ring(contact, stance.color, 1.8, 0.3, camDir);
          this.slow(0.3, 0.4);
        } else if (this.parryChain >= 2) this.hud.popup(`PARRY ×${this.parryChain}`, 'good');
        h.play('Idle_Shield', { fade: 0.02 });
        if (projectile) {
          // Send the bolt back to whoever threw it.
          projectile.team = 'hero';
          projectile.target = projectile.owner;
          projectile.damage *= 2;
          projectile.posture = 45;
          projectile.vel.copy(projectile.owner.chest().sub(projectile.mesh.position).normalize().multiplyScalar(16));
          projectile.life = 2;
          this.hud.popup('RETURNED', 'good');
          return;
        }
        if (src instanceof Foe) {
          src.posture += parryPosture(posture || 20, this.parryChain, perfect, stance);
          src.postureHold = 1.5;
          if (perilous) src.interrupt(push.clone().multiplyScalar(-1.5));
          if (src.posture >= src.postureMax) this.breakFoe(src);
          // A perfect parry cuts straight back, Arkham-quick.
          else if (perfect) h.queueCounter(src);
        }
        return;
      }
      case 'block':
        this.parryChain = 0;
        h.posture += posture * stance.blockCost * h.mods.blockCost;
        h.postureHold = 1;
        this.fx.sparks(contact, 0xffc070, 22, 3.5, { gravity: 6 });
        sfx.block();
        this.freeze(0.04);
        this.cam.shake(0.15);
        this.input.rumble(0.3, 0.3, 80);
        h.vel.copy(push).multiplyScalar(1.6);
        if (h.posture >= h.postureMax) {
          h.posture = 0;
          h.flinch('guardbroken', push.multiplyScalar(2.5));
          this.hud.popup('GUARD BROKEN', 'bad');
          sfx.clang(false);
        }
        if (projectile) projectile.life = 0;
        return;
      case 'guardbreak':
      case 'hit': {
        this.parryChain = 0;
        if (h.ward > 0) {
          h.ward--;
          this.fx.ring(contact, 0xfff0c0, 1.4, 0.3, camDir);
          this.fx.sparks(contact, 0xfff0c0, 40, 4, { gravity: 2 });
          sfx.block();
          this.hud.popup(h.ward > 0 ? 'WARDED' : 'WARD BROKEN', 'ally');
          if (projectile) projectile.life = 0;
          return;
        }
        h.takeDamage(damage * (h.rageT > 0 ? 0.5 : 1));
        h.posture += posture * 0.5;
        this.fx.sparks(contact, 0xd0463b, 30, 4, { dir: push.clone().setY(0.3), spread: 0.8, gravity: 9 });
        sfx.hurt();
        this.freeze(0.08);
        this.cam.shake(0.45);
        this.input.rumble(1, 0.6, 220);
        this.hud.flash('hurt');
        h.flash(0xff3030, 0.1);
        this.breakCombo();
        if (projectile) projectile.life = 0;
        if (h.hp <= 0) this.heroDown();
        else h.flinch(res === 'guardbreak' ? 'guardbroken' : 'hurt', push.multiplyScalar(knock * 2));
        return;
      }
    }
  }

  fireProjectile(f: Foe, a: AttackDef): void {
    const t = f.target;
    const from = f.chest().add(f.forward().multiplyScalar(0.4));
    const to = t.chest();
    const vel = to.sub(from).normalize().multiplyScalar(9);
    this.spawnProjectile(from, vel, 'foe', a.projectile ?? 'necrotic', a.damage, a.posture, f, t);
    sfx.spell('green');
  }

  fireBolt(owner: Actor, t: Foe, kind: 'bolt' | 'frost'): void {
    const from = owner.chest().add(owner.forward().multiplyScalar(0.4));
    const vel = t.chest().sub(from).normalize().multiplyScalar(kind === 'bolt' ? 22 : 12);
    this.spawnProjectile(from, vel, 'hero', kind, kind === 'bolt' ? 5 : 6, kind === 'bolt' ? 4 : 12, owner, t);
  }

  private spawnProjectile(at: THREE.Vector3, vel: THREE.Vector3, team: 'hero' | 'foe', kind: Projectile['kind'], damage: number, posture: number, owner: Actor, target: Actor | null): void {
    const color = kind === 'necrotic' ? 0x3ee08f : kind === 'frost' ? 0x9fe8ff : 0xffd27a;
    const g = new THREE.Group();
    const core = new THREE.Mesh(
      kind === 'bolt' ? new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5).rotateX(Math.PI / 2) : new THREE.SphereGeometry(kind === 'frost' ? 0.13 : 0.11, 12, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5) }),
    );
    g.add(core);
    const light = new THREE.PointLight(color, 3, 3);
    if (kind !== 'bolt') g.add(light);
    g.position.copy(at);
    g.lookAt(at.clone().add(vel));
    this.scene.add(g);
    this.projectiles.push({ mesh: g, vel, team, kind, damage, posture, life: 2.5, owner, target });
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      p.life -= dt;
      // Grave-bolts curve gently toward their mark.
      if (p.kind === 'necrotic' && p.team === 'foe' && p.target && p.life > 1.9) {
        const want = p.target.chest().sub(p.mesh.position).normalize().multiplyScalar(p.vel.length());
        p.vel.lerp(want, Math.min(1, dt * 2.5));
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      if (Math.random() < 0.7) this.fx.sparks(p.mesh.position, p.kind === 'necrotic' ? 0x3ee08f : p.kind === 'frost' ? 0x9fe8ff : 0xffd27a, 1, 0.3, { gravity: 0, life: 0.25 });
      const pos = p.mesh.position;
      if (p.team === 'foe') {
        const victims: Actor[] = [this.hero, ...this.allies.filter((a) => !a.downed)];
        for (const v of victims) {
          if (v.chest().distanceTo(pos) < v.radius + 0.25) {
            if (v === this.hero) this.strikeHero(p.owner, p.damage, p.posture, false, 0.8, p);
            else {
              (v as Ally).hurt(p.damage);
              p.life = 0;
            }
            if (p.team === 'foe') p.life = 0;
            this.fx.sparks(pos, 0x3ee08f, 20, 3);
            break;
          }
        }
      } else {
        for (const f of this.foes) {
          if (!f.alive || f.state === 'spawn') continue;
          if (f.chest().distanceTo(pos) < f.radius + 0.3) {
            p.life = 0;
            if (p.kind === 'frost') {
              f.brittle = 6;
              f.posture += p.posture;
              f.flash(0x9fe8ff, 0.2);
              this.fx.sparks(pos, 0x9fe8ff, 60, 4, { gravity: 4 });
              this.fx.ring(pos, 0x9fe8ff, 1.2, 0.3, this.cam.cam.position.clone().sub(pos));
              this.hud.popup('BRITTLE', 'ally', f);
              sfx.shatter();
            } else {
              f.hp -= p.damage;
              f.posture += p.posture;
              f.postureHold = 1;
              f.flash(0xffffff, 0.05);
              this.fx.sparks(pos, p.owner instanceof Foe ? 0x3ee08f : 0xffd27a, 16, 3);
              if (p.owner instanceof Foe) {
                sfx.hit(true);
                this.freeze(0.08);
              }
            }
            if (f.hp <= 0) this.killFoe(f, p.vel.clone().setY(0).normalize());
            else if (f.posture >= f.postureMax) this.breakFoe(f);
            else if (p.owner instanceof Foe) f.flinch(p.vel.clone().setY(0).normalize().multiplyScalar(2));
            break;
          }
        }
      }
      if (pos.y < 0 || pos.length() > 60) p.life = 0;
    }
    this.projectiles = this.projectiles.filter((p) => {
      if (p.life > 0) return true;
      this.scene.remove(p.mesh);
      p.mesh.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
      return false;
    });
  }

  // ------------------------------------------------------------ the quickdraw

  /**
   * Who the next revolver shot goes to: a foe winding up a perilous attack first (a Snap Shot is
   * waiting), then the lock target, then whoever is closest in front. Fanned shots walk along the
   * line of foes in front so a fan spreads across a group.
   */
  shotTarget(shotIndex: number): Foe | null {
    const h = this.hero;
    const fwd = h.lock?.alive ? null : this.cam.basis().fwd;
    const cands = this.foes.filter((f) => {
      if (!f.alive || f.state === 'spawn' || h.distTo(f) > GUN.range) return false;
      if (f === h.lock) return true;
      const to = new THREE.Vector3(f.pos.x - h.pos.x, 0, f.pos.z - h.pos.z).normalize();
      const dir = fwd ?? h.forward();
      return to.dot(dir) > Math.cos(1.05) || h.distTo(f) < 2;
    });
    if (!cands.length) return null;
    const peril = cands.find((f) => f.windingUp && f.attack?.perilous);
    if (peril) return peril;
    if (h.lock?.alive && cands.includes(h.lock) && shotIndex === 0) return h.lock;
    cands.sort((a, b) => h.distTo(a) - h.distTo(b));
    return cands[shotIndex % Math.min(3, cands.length)];
  }

  /** One revolver shot from the hero's muzzle: shoots down a grave-bolt in the way, else hits the target. */
  heroShot(h: Hero, target: Foe | null, fanned: boolean): void {
    const from = h.muzzle();
    const deadCalm = this.focusMode || this.slowT > 0 || h.riposte > 0;
    this.events.shots++;
    if (fanned) this.events.fan++;
    sfx.gunshot(deadCalm);
    this.cam.shake(deadCalm ? 0.3 : 0.14);
    this.cam.fovKick = -1;
    this.input.rumble(0.55, 0.25, 70);
    this.freeze(0.02);

    // A bolt flying at the hero is shot out of the air first.
    const bolt = this.projectiles.find((p) => p.team === 'foe' && p.life > 0 && p.mesh.position.distanceTo(h.chest()) < 8 && p.mesh.position.distanceTo(h.chest()) > 0.5);
    let to: THREE.Vector3;
    if (bolt) {
      to = bolt.mesh.position.clone();
      bolt.life = 0;
      this.fx.sparks(to, 0x3ee08f, 40, 4, { gravity: 2 });
      this.fx.sparks(to, 0xffd27a, 16, 3, { gravity: 0, life: 0.2 });
      this.hud.popup('SHOT DOWN', 'good');
      this.addFocus(6);
    } else if (target) {
      to = target.chest();
      const r = resolveShot({ windingUp: target.windingUp, perilous: !!target.attack?.perilous, boss: !!target.def.boss }, deadCalm, fanned);
      const gun = h.stance.gun;
      r.damage *= gun.damage * h.mods.shotDamage * this.markMul(target);
      if (h.infuse > 0) {
        h.infuse--;
        target.brittle = 6;
        this.fx.sparks(to, 0x9fe8ff, 30, 3, { gravity: 3 });
      }
      r.posture *= gun.posture;
      // Tempest: a fanned round skips off its mark into the next foe along.
      if (gun.ricochet && fanned) {
        const next = this.foes.filter((f) => f !== target && f.alive && f.state !== 'spawn' && f.distTo(target) < 5).sort((a, b) => a.distTo(target) - b.distTo(target))[0];
        if (next) {
          const at = target.chest();
          const to2 = next.chest();
          next.hp -= r.damage * 0.6;
          next.posture += r.posture * 0.6;
          next.postureHold = 1;
          next.flash(0xffffff, 0.05);
          this.fx.sparks(to2, ICHOR[next.kind], 12, 3);
          const d2 = to2.clone().sub(at);
          this.fx.streak(at.clone().lerp(to2, 0.5), d2, this.cam.cam.position.clone().sub(at), h.stance.color, d2.length());
          const away2 = new THREE.Vector3(next.pos.x - target.pos.x, 0, next.pos.z - target.pos.z).normalize();
          if (next.hp <= 0) this.killFoe(next, away2);
          else if (next.posture >= next.postureMax) this.breakFoe(next);
        }
      }
      const away = new THREE.Vector3(target.pos.x - h.pos.x, 0, target.pos.z - h.pos.z).normalize();
      const camDir = this.cam.cam.position.clone().sub(to);
      target.hp -= r.damage;
      target.posture += r.posture;
      target.postureHold = 1.2;
      target.flash(0xffffff, 0.06);
      this.fx.sparks(to, ICHOR[target.kind], deadCalm ? 40 : 18, 3.5, { dir: away.clone().setY(0.3), spread: 0.6, gravity: 8 });
      this.bumpCombo();
      this.addFocus(2);
      if (r.interrupts) {
        this.events.snap++;
        this.stats.combos++;
        target.interrupt(away.clone().multiplyScalar(1.5));
        sfx.clang(true);
        this.fx.ring(to, 0xffd27a, 1.4, 0.35, camDir);
        this.fx.ring(to, 0xff3030, 0.8, 0.25, camDir);
        this.hud.popup('SNAP SHOT', 'combo', target);
        this.slow(0.45, 0.3);
        this.addFocus(10);
      } else if (r.kind === 'deadcalm') {
        this.fx.ring(to, 0xffd27a, 0.9, 0.25, camDir);
        this.hud.popup('DEAD CALM', 'good', target);
      }
      if (target.hp <= 0) this.killFoe(target, away);
      else if (target.posture >= target.postureMax) this.breakFoe(target);
      else if (!r.interrupts && !target.def.boss && target.state === 'stalk') target.flinch(away.clone().multiplyScalar(0.6));
    } else {
      to = from.clone().addScaledVector(h.forward(), 12).setY(from.y);
    }
    // Muzzle flash and a tracer to the mark.
    const dir = to.clone().sub(from);
    const len = dir.length();
    this.fx.sparks(from, 0xffe0a0, 12, 2.5, { dir: dir.clone().normalize(), spread: 0.35, gravity: 0, life: 0.1 });
    this.fx.ring(from, 0xffb050, 0.05, 0.06, dir.clone().normalize());
    const mid = from.clone().lerp(to, 0.5);
    this.fx.streak(mid, dir, this.cam.cam.position.clone().sub(mid), deadCalm ? 0xffd27a : 0xffc070, len);
  }

  allyHit(a: Ally, f: Foe, dmg: number, posture: number, stagger: boolean): void {
    f.hp -= dmg * this.markMul(f);
    f.posture += posture;
    f.postureHold = 1;
    if (stagger) f.staggered = 3;
    f.flash(0xffffff, 0.06);
    const at = f.chest();
    this.fx.sparks(at, ICHOR[f.kind], 18, 3.5);
    sfx.hit(!a.ranged);
    const away = new THREE.Vector3(f.pos.x - a.pos.x, 0, f.pos.z - a.pos.z).normalize();
    if (f.hp <= 0) this.killFoe(f, away);
    else if (f.posture >= f.postureMax) this.breakFoe(f);
    else if (!f.def.boss) f.flinch(away.multiplyScalar(1.5));
  }

  /** Bulwark's landing: a ring of force that staggers every foe nearby. */
  quake(a: Ally, at: THREE.Vector3, radius: number): void {
    sfx.slam();
    this.cam.shake(0.6);
    this.input.rumble(1, 0.4, 300);
    this.fx.ring(at.clone().setY(0.05), 0xffb45a, radius * 1.3, 0.5);
    this.fx.ring(at.clone().setY(0.05), 0x5ff0dc, radius, 0.35);
    this.fx.sparks(at.clone().setY(0.1), 0xffb45a, 80, 6, { dir: new THREE.Vector3(0, 1, 0), spread: 2, gravity: 10 });
    for (const f of this.foes) {
      if (!f.alive || f.distTo(at) > radius + f.radius) continue;
      this.allyHit(a, f, 8, 25, true);
      this.hud.popup('STAGGERED', 'ally', f);
    }
  }

  addFocus(n: number): void {
    this.hero.focus = Math.min(100, this.hero.focus + n * this.hero.mods.focusGain);
  }

  /** A marked foe takes half again from everything. */
  markMul(f: Foe): number {
    return f.marked > 0 ? 1.5 : 1;
  }

  /** A squad mate's called ability lands on its target. */
  allyPower(a: Ally, t: Foe, power: AllyPower): void {
    const h = this.hero;
    const at = t.chest();
    const camDir = this.cam.cam.position.clone().sub(at);
    switch (power) {
      case 'frost':
        this.fireBolt(a, t, 'frost');
        break;
      case 'blast': {
        const from = a.chest();
        const d = at.clone().sub(from);
        this.fx.streak(from.clone().lerp(at, 0.5), d, camDir, 0xc56bff, d.length());
        this.fx.ring(at, 0xc56bff, 1.2, 0.3, camDir);
        sfx.shatter();
        this.allyHit(a, t, 10, 35, false);
        if (t.alive && !t.def.boss) t.vel.add(d.setY(0).normalize().multiplyScalar(4));
        break;
      }
      case 'snare':
        this.fx.ring(t.pos.clone().setY(0.05), 0x6ad07a, 3, 0.45);
        this.fx.sparks(t.pos.clone().setY(0.2), 0x6ad07a, 60, 3, { dir: new THREE.Vector3(0, 1, 0), spread: 1.4, gravity: 4 });
        sfx.slam();
        for (const f of this.foes) {
          if (!f.alive || f.distTo(t) > 2.4 + f.radius) continue;
          f.staggered = 3.5;
          f.posture += 15;
          f.vel.set(0, 0, 0);
          this.hud.popup('STAGGERED', 'ally', f);
        }
        break;
      case 'heal':
        this.healHero(30, a);
        break;
      case 'mark':
        t.marked = 10;
        this.fx.ring(at, 0xff3a4a, 1, 0.35, camDir);
        this.hud.popup('MARKED', 'ally', t);
        break;
      case 'ward':
        h.ward = 2;
        this.fx.ring(h.chest(), 0xfff0c0, 1.6, 0.45, this.cam.cam.position.clone().sub(h.chest()));
        this.hud.popup('WARDED', 'ally');
        break;
      case 'quake':
        break;
    }
  }

  /** Health back, and the rally pool returned at once. */
  healHero(n: number, from?: Actor): void {
    const h = this.hero;
    h.hp = Math.min(h.maxHp, h.hp + n + h.rally);
    h.rally = 0;
    this.fx.ring(h.pos.clone().setY(0.05), 0xffe0a0, 2, 0.5);
    this.fx.sparks(h.chest(), 0xffe0a0, 50, 2.5, { gravity: -2, life: 0.9 });
    sfx.bell(false);
    this.hud.popup(from ? `+${n} · ${(from as Ally).info?.name ?? ''}` : `+${n}`, 'ally');
  }

  /**
   * The hero's class power (d-pad up). Costs Focus; each class does something of its own,
   * built from the same pieces the fight already has: statuses, slow time, bolts and buffs.
   */
  heroPower(): void {
    const h = this.hero;
    const p = h.power;
    if (this.seq || this.focusMode || h.state === 'down' || h.state === 'scripted') return;
    if (h.focus < p.cost) {
      this.hud.popup(`Need ${p.cost} Focus for ${p.name}`, 'info');
      return;
    }
    h.focus -= p.cost;
    this.events.power++;
    this.hud.popup(p.name.toUpperCase(), 'big');
    const c = h.chest();
    const camDir = this.cam.cam.position.clone().sub(c);
    this.fx.ring(c, 0xffd27a, 1.6, 0.35, camDir);
    sfx.focusIn();
    const near = (r: number) => this.foes.filter((f) => f.alive && f.state !== 'spawn' && f.distTo(h) < r);
    const front = (n: number) =>
      this.foes
        .filter((f) => f.alive && f.state !== 'spawn' && h.distTo(f) < 14)
        .sort((a, b) => h.distTo(a) + h.angleTo(a) * 3 - (h.distTo(b) + h.angleTo(b) * 3))
        .slice(0, n);
    switch (p.id) {
      case 'infuse':
        h.chambers = GUN.chambers;
        h.infuse = 6;
        break;
      case 'rage':
        h.rageT = 8;
        this.fx.sparks(c, 0xd0463b, 60, 4, { gravity: -1, life: 0.8 });
        break;
      case 'words':
        for (const f of near(8)) {
          f.staggered = 3;
          f.posture += 25;
          if (f.posture >= f.postureMax) this.breakFoe(f);
          this.hud.popup('STAGGERED', 'ally', f);
        }
        break;
      case 'heal':
        this.healHero(35);
        for (const a of this.allies) if (!a.downed) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.4);
        break;
      case 'snare':
        this.fx.ring(h.pos.clone().setY(0.05), 0x6ad07a, 6, 0.5);
        for (const f of near(6)) {
          f.staggered = 4;
          f.vel.set(0, 0, 0);
          f.posture += 15;
          this.hud.popup('ROOTED', 'ally', f);
        }
        break;
      case 'surge':
        h.surgeT = 5;
        break;
      case 'patience':
        h.patienceT = 6;
        break;
      case 'smite':
        h.smite = true;
        break;
      case 'mark': {
        const t = h.lock?.alive ? h.lock : h.pickTarget(12);
        if (t) {
          t.marked = 10;
          this.hud.popup('MARKED', 'ally', t);
        }
        break;
      }
      case 'sneak':
        h.sneak = 3;
        break;
      case 'chaos':
        for (const t of front(2)) this.fireBolt(h, t, 'frost');
        sfx.spell('blue');
        break;
      case 'blast':
        for (const t of front(3)) {
          const at = t.chest();
          const d = at.clone().sub(c);
          this.fx.streak(c.clone().lerp(at, 0.5), d, camDir, 0xb04aff, d.length());
          t.hp -= 8 * this.markMul(t);
          t.posture += 30;
          t.postureHold = 1.2;
          t.flash(0xc56bff, 0.1);
          const away = d.setY(0).normalize();
          if (t.hp <= 0) this.killFoe(t, away);
          else if (t.posture >= t.postureMax) this.breakFoe(t);
          else if (!t.def.boss) t.flinch(away.multiplyScalar(2.5));
        }
        sfx.shatter();
        break;
      case 'slow':
        this.slow(4, 0.3);
        break;
    }
  }

  private bumpCombo(): void {
    this.comboCount++;
    this.comboT = COMBO_TIMEOUT + this.hero.mods.comboTime;
    this.stats.maxCombo = Math.max(this.stats.maxCombo, this.comboCount);
    const r = comboRank(this.comboCount);
    if (r && r.level > this.lastRank) {
      this.lastRank = r.level;
      sfx.combo(r.level);
      this.addFocus(8);
    }
  }

  private breakCombo(): void {
    this.comboCount = 0;
    this.lastRank = -1;
  }

  // ------------------------------------------------------------ set pieces

  private sideShot(a: THREE.Vector3, b: THREE.Vector3, dist: number, height: number, side = 1): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const mid = a.clone().lerp(b, 0.5);
    const dir = b.clone().sub(a).setY(0).normalize();
    const perp = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(side);
    // Stay inside the terrace so the shot is not lost in the void.
    const pos = mid.clone().addScaledVector(perp, dist).setY(height);
    const r = Math.hypot(pos.x, pos.z);
    if (r > ARENA_RADIUS - 0.5) pos.addScaledVector(perp, -2 * dist);
    return { pos, look: mid.setY(0.6) };
  }

  /** A deathblow on a broken foe: a cinematic cut that kills (or badly wounds a boss). */
  execute(f: Foe): void {
    if (this.seq) return;
    const h = this.hero;
    h.setState('scripted');
    f.setState('scripted');
    this.releaseToken(f);
    const dir = new THREE.Vector3(h.pos.x - f.pos.x, 0, h.pos.z - f.pos.z).normalize();
    h.pos.copy(f.pos).addScaledVector(dir, f.radius + h.radius + 0.55);
    h.yaw = h.yawTo(f);
    f.yaw = f.yawTo(h);
    h.play('2H_Melee_Attack_Slice', { speed: 1.25, fade: 0.05 });
    h.trail.setColor(0xffd27a);
    const shot = this.sideShot(h.pos, f.pos, 2.2, 1.0, Math.random() < 0.5 ? 1 : -1);
    this.cam.cinematic = { ...shot, t: 1.0 };
    sfx.focusIn();
    let struck = false;
    this.seq = {
      t: 0,
      dur: 1.0,
      step: (t) => {
        h.trail.active = t > 0.3 && t < 0.6;
        if (t < 0.42) this.slow(0.05, 0.5);
        if (!struck && t >= 0.5) {
          struck = true;
          this.stats.executions++;
          this.events.execute++;
          sfx.execute();
          this.freeze(0.14);
          this.cam.shake(0.7);
          this.input.rumble(1, 1, 300);
          this.addFocus(18);
          h.hp = Math.min(h.maxHp, h.hp + 8);
          if (f.def.boss) {
            f.hp -= f.maxHp * 0.22;
            f.posture = 0;
            this.fx.sparks(f.chest(), ICHOR[f.kind], 120, 6, { gravity: 5 });
            this.hud.popup('DEATHBLOW', 'big');
            if (f.hp <= 0) {
              this.severFoe(f);
              this.onBossDown();
            } else {
              f.play('Hit_Knockback', { fade: 0.03 });
            }
          } else {
            this.severFoe(f);
            this.hud.popup('EXECUTED', 'big');
          }
          this.slow(0.7, 0.3);
        }
      },
      end: () => {
        h.trail.active = false;
        h.trail.setColor(h.stance.color);
        h.setState('free');
        if (f.alive) f.setState('stalk');
      },
    };
  }

  /** Cuts a foe in two along a slanted plane through its chest. */
  /** A warlock's pact feeds on every kill. */
  private onKill(): void {
    const h = this.hero;
    if (h.mods.killHeal > 0 && h.hp > 0) h.hp = Math.min(h.maxHp, h.hp + h.mods.killHeal);
  }

  private severFoe(f: Foe, plane?: THREE.Plane): void {
    if (!f.dead) this.onKill();
    if (!f.dead) {
      f.dead = true;
      f.setState('dead');
    }
    this.releaseToken(f);
    const c = f.chest();
    let p = plane;
    if (!p) {
      const camR = new THREE.Vector3().setFromMatrixColumn(this.cam.cam.matrixWorld, 0);
      const n = camR.multiplyScalar(Math.random() < 0.5 ? 0.6 : -0.6).add(new THREE.Vector3(0, 1, 0)).normalize();
      p = new THREE.Plane().setFromNormalAndCoplanarPoint(n, c);
    }
    const push = new THREE.Vector3(f.pos.x - this.hero.pos.x, 0, f.pos.z - this.hero.pos.z).normalize().multiplyScalar(1.2);
    this.fx.sever(f, p, f.kind === 'construct' ? 0x5ff0dc : ICHOR[f.kind] === 0xd0463b ? 0xff6a3a : 0x6aff8a, push);
    sfx.slice();
    this.stats.severs++;
  }

  /** Arkham-style team-up: a squad mate and the hero hit one foe together. */
  tagTakedown(): void {
    const h = this.hero;
    if (this.seq || h.state !== 'free' || this.focusMode) return;
    if (h.focus < 35) {
      this.hud.popup('Need 35 Focus for a Tag Team', 'info');
      return;
    }
    const f = h.pickTarget(7);
    const ally = this.allies.filter((a) => !a.downed && a.state !== 'leap').sort((a, b) => (f ? a.distTo(f) - b.distTo(f) : 0))[0];
    if (!f || !ally) {
      this.hud.popup(f ? 'No squad mate free for a Tag Team' : 'No foe in reach for a Tag Team', 'info');
      return;
    }
    h.focus -= 35;
    h.setState('scripted');
    f.setState('scripted');
    ally.setState('scripted');
    this.releaseToken(f);
    const dir = new THREE.Vector3(h.pos.x - f.pos.x, 0, h.pos.z - f.pos.z).normalize();
    h.pos.copy(f.pos).addScaledVector(dir, f.radius + h.radius + 0.6);
    this.fx.afterimage(ally, 0xffb45a);
    ally.pos.copy(f.pos).addScaledVector(dir, -(f.radius + ally.radius + 0.6));
    ally.pos.y = 0;
    this.fx.afterimage(ally, 0xffb45a);
    h.yaw = h.yawTo(f);
    ally.yaw = ally.yawTo(f);
    f.yaw = f.yawTo(h);
    h.play('2H_Melee_Attack_Slice', { speed: 1.3, fade: 0.05 });
    ally.play(ally.ranged ? 'Spellcast_Shoot' : '2H_Melee_Attack_Slice', { speed: ally.ranged ? 0.6 : 1.3, fade: 0.05 });
    this.hud.popup(`TAG TEAM · ${ally.info.name.toUpperCase()}`, 'big');
    sfx.focusIn();
    this.cam.cinematic = { ...this.sideShot(h.pos, ally.pos, 3, 1.4), t: 1.1 };
    let struck = false;
    this.seq = {
      t: 0,
      dur: 1.1,
      step: (t) => {
        h.trail.active = t > 0.3 && t < 0.62;
        if (!struck && t >= 0.52) {
          struck = true;
          this.events.tag++;
          sfx.execute();
          if (!ally.ranged) sfx.slam();
          else sfx.shatter();
          this.freeze(0.14);
          this.cam.shake(0.7);
          this.input.rumble(1, 1, 300);
          this.bumpCombo();
          this.bumpCombo();
          if (f.def.boss) {
            f.hp -= f.maxHp * 0.12;
            f.posture += 60;
            this.fx.sparks(f.chest(), ICHOR[f.kind], 100, 6);
            if (f.hp <= 0) {
              this.severFoe(f);
              this.onBossDown();
            } else if (f.posture >= f.postureMax) this.breakFoe(f);
          } else {
            this.stats.executions++;
            this.severFoe(f);
          }
          this.slow(0.6, 0.3);
        }
      },
      end: () => {
        h.trail.active = false;
        h.setState('free');
        ally.setState('move');
        if (f.alive && f.state === 'scripted') f.setState('stalk');
      },
    };
  }

  /** For the tutorial: a full meter, held long enough to read the lesson. */
  primeTakedown(): void {
    this.comboCount = Math.max(this.comboCount, TAKEDOWN_COMBO);
    this.comboT = 30;
  }

  /** The hero has changed stance. */
  onStance(s: Stance): void {
    const h = this.hero;
    this.events.stance++;
    sfx.slice();
    this.fx.ring(h.chest(), s.color, 1.2, 0.25, this.cam.cam.position.clone().sub(h.chest()));
    this.fx.sparks(h.chest(), s.color, 18, 2, { gravity: 0, life: 0.3 });
    this.hud.popup(`${s.name.toUpperCase()} STANCE`, 'info');
  }

  /**
   * A combo Takedown: with the meter full, the heavy glides to a foe and finishes it in one stroke
   * (a boss loses a slice of health and posture instead). Spends the meter's charge.
   */
  takedown(f: Foe): boolean {
    if (this.seq || this.comboCount < TAKEDOWN_COMBO || !f.alive) return false;
    const h = this.hero;
    this.comboCount -= TAKEDOWN_COMBO;
    this.lastRank = comboRank(this.comboCount)?.level ?? -1;
    this.comboT = COMBO_TIMEOUT;
    this.fx.afterimage(h, h.stance.color);
    h.setState('scripted');
    f.setState('scripted');
    this.releaseToken(f);
    const dir = new THREE.Vector3(h.pos.x - f.pos.x, 0, h.pos.z - f.pos.z).normalize();
    h.pos.copy(f.pos).addScaledVector(dir, f.radius + h.radius + 0.5);
    h.yaw = h.yawTo(f);
    f.yaw = f.yawTo(h);
    h.play('2H_Melee_Attack_Slice', { speed: 1.6, fade: 0.04 });
    h.trail.setColor(0xffd27a);
    sfx.focusIn();
    this.hud.popup('TAKEDOWN', 'big');
    let struck = false;
    this.seq = {
      t: 0,
      dur: 0.65,
      step: (t) => {
        h.trail.active = t > 0.18 && t < 0.45;
        if (!struck && t >= 0.34) {
          struck = true;
          this.events.takedown++;
          this.stats.executions++;
          sfx.execute();
          this.freeze(0.12);
          this.cam.shake(0.6);
          this.input.rumble(1, 1, 240);
          this.addFocus(10);
          if (f.def.boss) {
            f.hp -= f.maxHp * 0.08;
            f.posture += 40;
            this.fx.sparks(f.chest(), ICHOR[f.kind], 80, 5);
            if (f.hp <= 0) {
              this.severFoe(f);
              this.onBossDown();
            } else if (f.posture >= f.postureMax) this.breakFoe(f);
          } else this.severFoe(f);
          this.bumpCombo();
          this.slow(0.4, 0.35);
        }
      },
      end: () => {
        h.trail.active = false;
        h.trail.setColor(h.stance.color);
        h.setState('free');
        if (f.alive && f.state === 'scripted') f.setState('stalk');
      },
    };
    return true;
  }

  private enterFocus(): void {
    const h = this.hero;
    if (h.focus < 40) {
      this.hud.popup('Need 40 Focus for Blade Focus', 'info');
      return;
    }
    if (h.state !== 'free' && h.state !== 'attack') return;
    const f = h.pickTarget(5);
    this.focusMode = true;
    this.focusT = 0;
    this.focusShots = 0;
    this.focusTarget = f;
    h.attack = null;
    h.setState('scripted');
    if (f) {
      if (h.distTo(f) > 1.9) {
        this.fx.afterimage(h, 0x5ff0dc);
        const dir = new THREE.Vector3(h.pos.x - f.pos.x, 0, h.pos.z - f.pos.z).normalize();
        h.pos.copy(f.pos).addScaledVector(dir, f.radius + h.radius + 0.9);
      }
      h.yaw = h.yawTo(f);
      this.cam.yaw = h.yaw;
    }
    h.play('Idle_Shield', { fade: 0.1 });
    this.cam.tight = 1;
    sfx.focusIn();
    this.hud.setFocusMode(true);
  }

  private exitFocus(): void {
    this.focusMode = false;
    this.focusTarget = null;
    this.cam.tight = 0;
    this.hero.setState('free');
    this.hero.trail.active = false;
    sfx.focusOut();
    this.hud.setFocusMode(false);
  }

  /** One Blade Focus cut along the current cut angle. */
  private focusCut(): void {
    const h = this.hero;
    h.focus = Math.max(0, h.focus - 7);
    const clips = ['1H_Melee_Attack_Chop', '1H_Melee_Attack_Stab', '2H_Melee_Attack_Slice'];
    h.play(clips[Math.floor(Math.random() * clips.length)], { speed: 2.5, fade: 0.02, from: 0.1 });
    sfx.slice();
    const cam = this.cam.cam;
    const camR = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
    const camU = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const camF = new THREE.Vector3();
    cam.getWorldDirection(camF);
    const lineDir = camR.multiplyScalar(Math.cos(this.cutAngle)).addScaledVector(camU, -Math.sin(this.cutAngle)).normalize();
    const normal = lineDir.clone().cross(camF).normalize();
    const f = this.focusTarget;
    const center = f?.alive ? f.chest() : h.chest().add(h.forward().multiplyScalar(1));
    this.fx.streak(center, lineDir, camF.clone().negate(), 0xbffcff, 3.2);
    this.hud.cut(this.cutAngle);
    if (!f || !f.alive || h.distTo(f) > 3) return;
    const executable = f.state === 'broken' || f.hp <= f.maxHp * 0.3 || f.posture + 30 >= f.postureMax;
    if (executable && !f.def.boss) {
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center);
      this.severFoe(f, plane);
      this.events.focusSever++;
      this.hud.popup('SEVERED', 'big');
      h.hp = Math.min(h.maxHp, h.hp + 25);
      h.rally = 0;
      h.focus = Math.min(100, h.focus + 18);
      this.fx.sparks(center, 0xff3a5a, 40, 2, { gravity: -1, life: 1 });
      this.hud.popup('+25 SIPHON', 'ally');
      this.bumpCombo();
      this.cam.shake(0.3);
      this.input.rumble(0.8, 1, 200);
      // Pick the next victim in reach.
      this.focusTarget = h.pickTarget(4);
      return;
    }
    f.hp -= f.def.boss ? (f.state === 'broken' ? f.maxHp * 0.05 : 5) : 6;
    f.posture += f.def.boss ? 12 : 30;
    f.postureHold = 2;
    f.flash(0xbffcff, 0.1);
    this.fx.sparks(center, ICHOR[f.kind], 30, 3);
    this.bumpCombo();
    this.cam.shake(0.12);
    this.input.rumble(0.3, 0.6, 60);
    if (f.posture >= f.postureMax && f.state !== 'broken') this.breakFoe(f);
    if (f.hp <= 0) {
      this.severFoe(f, new THREE.Plane().setFromNormalAndCoplanarPoint(normal, center));
      if (f === this.boss) this.onBossDown();
    }
  }

  // ------------------------------------------------------------ hero down

  /**
   * The hero falls: the screen dims, and the fight starts over from the top of the wave (or the
   * lesson, in training) with full health. No lives to count; just try it again.
   */
  private heroDown(): void {
    const h = this.hero;
    h.hp = 0;
    h.attack = null;
    h.trail.active = false;
    h.setState('down');
    h.play('Death_A', { fade: 0.05 });
    this.breakCombo();
    this.slow(1.2, 0.3);
    if (this.focusMode) this.exitFocus();
    this.hud.popup('FALLEN', 'big');
    this.seq = {
      t: 0,
      dur: 2.6,
      step: () => undefined,
      end: () => this.retry(),
    };
  }

  /** Back to the start of the current wave, fresh. */
  private retry(): void {
    const h = this.hero;
    h.hp = h.maxHp;
    h.rally = 0;
    h.posture = 0;
    h.rageT = h.surgeT = h.patienceT = 0;
    h.ward = h.sneak = h.infuse = 0;
    h.smite = false;
    h.chambers = GUN.chambers;
    h.pos.set(0, 0, 6);
    h.vel.set(0, 0, 0);
    h.yaw = Math.PI;
    this.cam.yaw = h.yaw;
    h.lock = null;
    h.play('Spawn_Ground', { fade: 0.1 });
    h.setState('free');
    this.parryChain = 0;
    this.projectiles.forEach((p) => (p.life = 0));
    this.allies.forEach((a, i) => a.revive(new THREE.Vector3(i === 0 ? -1.5 : 1.5, 0, 7.5)));
    if (this.mode === 'tutorial') {
      this.hud.banner('Again', 'The constructs reset');
      return;
    }
    for (const f of this.foes) {
      this.scene.remove(f.root);
      this.releaseToken(f);
    }
    this.foes = [];
    this.boss = null;
    this.hud.bossBar(null);
    this.spawnQueue = [];
    this.wave--;
    this.waveDelay = 1.5;
    this.hud.banner('Once More', 'The wave begins again');
  }

  // ------------------------------------------------------------ waves

  private onBossDown(): void {
    this.boss = null;
    this.hud.bossBar(null);
    this.slow(2.5, 0.2);
    sfx.bell(false);
  }

  private nextWave(): void {
    this.wave++;
    if (this.wave >= WAVES.length) {
      this.state = 'won';
      setTimeout(() => this.onEnd('won'), 1500);
      return;
    }
    const w = WAVES[this.wave];
    this.onWave(this.wave);
    this.hud.banner(w.title, w.subtitle);
    sfx.bell(this.wave === WAVES.length - 1);
    this.spawnQueue = w.spawn.map((kind, i) => ({ kind, t: 1.5 + i * 0.9 }));
  }

  /** Puts a foe on the field at a spot, with a flash of grave-fire. */
  spawnAt(kind: Foe['kind'], at: THREE.Vector3): Foe {
    const f = new Foe(this, kind);
    f.pos.set(at.x, 0, at.z);
    const r = Math.hypot(at.x, at.z);
    if (r > ARENA_RADIUS - 1.5) f.pos.multiplyScalar((ARENA_RADIUS - 1.5) / r);
    f.yaw = f.yawTo(this.hero);
    this.scene.add(f.root);
    this.foes.push(f);
    f.spawn();
    this.fx.ring(f.pos.clone().setY(0.05), kind === 'construct' ? 0x5ff0dc : 0x3ee08f, 2.4, 0.6);
    this.fx.sparks(f.chest(), kind === 'construct' ? 0x5ff0dc : 0x3ee08f, 50, 3, { gravity: -2, life: 1 });
    return f;
  }

  private spawn(kind: Foe['kind']): void {
    // Arrive from the far side of the terrace, away from the hero.
    const away = Math.atan2(-this.hero.pos.x, -this.hero.pos.z);
    const a = away + (Math.random() - 0.5) * 2.2;
    const d = kind === 'boneknight' ? 7 : 9 + Math.random() * 2.5;
    const f = this.spawnAt(kind, new THREE.Vector3(Math.sin(a) * d, 0, Math.cos(a) * d));
    if (kind === 'boneknight') {
      this.boss = f;
      this.hud.bossBar(f);
      this.cam.cinematic = { pos: f.pos.clone().add(new THREE.Vector3(0, 1.4, 0)).addScaledVector(f.forward(), 3.2), look: f.chest(), t: 1.6 };
    }
  }

  private updateWaves(dt: number): void {
    if (this.state !== 'play' || this.mode !== 'campaign') return;
    for (const s of this.spawnQueue) s.t -= dt;
    const ready = this.spawnQueue.filter((s) => s.t <= 0);
    this.spawnQueue = this.spawnQueue.filter((s) => s.t > 0);
    for (const s of ready) this.spawn(s.kind);
    // Boss phase two: faster, with reinforcements.
    const b = this.boss;
    if (b && b.phase === 1 && b.hp < b.maxHp * 0.5) {
      b.phase = 2;
      b.haste = 1.2;
      this.hud.popup('VARRUS CALLS THE DEAD', 'peril');
      sfx.bell(true);
      this.spawnQueue.push({ kind: 'legionnaire', t: 0.5 }, { kind: 'revenant', t: 1.2 });
    }
    const left = this.foes.some((f) => f.alive) || this.spawnQueue.length > 0;
    if (!left) {
      this.waveDelay -= dt;
      if (this.waveDelay <= 0) {
        this.waveDelay = 3;
        this.nextWave();
      }
    }
  }

  // ------------------------------------------------------------ frame

  private collide(): void {
    const all: Actor[] = [this.hero, ...this.allies, ...this.foes.filter((f) => !f.gone)];
    for (const a of all) {
      if (a.dead && a !== this.hero) continue;
      for (const c of this.arena.circles) {
        const dx = a.pos.x - c.x;
        const dz = a.pos.z - c.z;
        const d = Math.hypot(dx, dz);
        const min = c.r + a.radius;
        if (d < min && d > 1e-4) {
          a.pos.x = c.x + (dx / d) * min;
          a.pos.z = c.z + (dz / d) * min;
        }
      }
      const r = Math.hypot(a.pos.x, a.pos.z);
      const max = ARENA_RADIUS - a.radius;
      if (r > max) {
        a.pos.x *= max / r;
        a.pos.z *= max / r;
      }
    }
    // Soft push between fighters so nobody stacks.
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        if (a.dead || b.dead) continue;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const min = a.radius + b.radius;
        if (d < min && d > 1e-4) {
          const push = (min - d) / 2;
          a.pos.x -= (dx / d) * push;
          a.pos.z -= (dz / d) * push;
          b.pos.x += (dx / d) * push;
          b.pos.z += (dz / d) * push;
        }
      }
    }
  }

  private pickLock(dir: number): void {
    const h = this.hero;
    const fwd = this.cam.basis().fwd;
    const cands = this.foes.filter((f) => f.alive && f.state !== 'spawn' && h.distTo(f) < 16);
    if (!cands.length) return;
    if (dir === 0) {
      let best: Foe | null = null;
      let s = Infinity;
      for (const f of cands) {
        const to = new THREE.Vector3(f.pos.x - h.pos.x, 0, f.pos.z - h.pos.z);
        const d = to.length();
        const ang = Math.acos(THREE.MathUtils.clamp(to.normalize().dot(fwd), -1, 1));
        const k = ang * 4 + d * 0.3;
        if (k < s) {
          s = k;
          best = f;
        }
      }
      h.lock = best;
      return;
    }
    // Switch: the nearest target in screen terms to the side the player flicked toward.
    const cur = h.lock;
    if (!cur) return;
    const base = h.yawTo(cur);
    let best: Foe | null = null;
    let s = Infinity;
    for (const f of cands) {
      if (f === cur) continue;
      let d = h.yawTo(f) - base;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.sign(-d) !== dir) continue;
      if (Math.abs(d) < s) {
        s = Math.abs(d);
        best = f;
      }
    }
    if (best) h.lock = best;
  }

  private lockSwitchCd = 0;
  private focusShots = 0;

  update(realDt: number, draw = true): void {
    const input = this.input;
    input.now += realDt;
    input.poll(realDt);
    input.frozen = this.state === 'menu';
    if (this.state !== 'menu' && !this.paused && input.take('pause', 0.1)) this.setPaused(true);
    if (this.paused) {
      input.endFrame();
      this.hud.update(this, realDt);
      this.render();
      return;
    }
    this.stats.time += this.state === 'play' ? realDt : 0;

    // Time scales: hit-stop freezes everything; slow motion slows the world; Blade Focus nearly stops it.
    let world = 1;
    let heroScale = 1;
    if (this.slowT > 0) {
      this.slowT -= realDt;
      world = this.slowScale;
      heroScale = this.hero.state === 'scripted' || this.hero.state === 'down' ? this.slowScale : Math.max(this.slowScale, 0.85);
    }
    if (this.hero.surgeT > 0) heroScale *= 1.3;
    if (this.focusMode) {
      world = 0.04;
      heroScale = 0.8;
    }
    if (this.hitstop > 0) {
      this.hitstop -= realDt;
      world = heroScale = 0.02;
    }
    const wdt = realDt * world;
    const hdt = realDt * heroScale;

    // Camera look: mouse and right stick. In Blade Focus the same motion aims the cut instead.
    const sens = 0.0024 * settings.sens;
    const inv = settings.invertY ? -1 : 1;
    if (this.focusMode) {
      const m = input.motion;
      if (Math.hypot(m.x, m.y) > 4) this.cutAngle = Math.atan2(m.y, m.x);
    } else {
      if (this.state !== 'menu') this.cam.look(input.mouseDX * sens + input.lookX * settings.sens, (input.mouseDY * sens + input.lookY * settings.sens) * inv);
    }
    // Lock-on and target switching (flick the mouse or the right stick while locked).
    if (this.state === 'menu') {
      // Attract mode behind the menus: a slow orbit round the terrace.
      this.menuT += realDt;
      const a = this.menuT * 0.06 + 2.4;
      this.cam.cinematic = { pos: new THREE.Vector3(Math.sin(a) * 9, 3.2, Math.cos(a) * 9), look: new THREE.Vector3(0, 1.2, 0), t: 1 };
      this.cam.cut();
      input.flush();
    }
    if (this.tutorial && input.take('skip')) this.tutorial.skip();
    if (this.state !== 'menu' && input.take('lock')) {
      if (this.hero.lock) this.hero.lock = null;
      else this.pickLock(0);
    }
    this.lockSwitchCd -= realDt;
    if (this.hero.lock && this.lockSwitchCd <= 0 && !this.focusMode) {
      const flick = input.mouseDX + input.lookX * 600;
      if (Math.abs(flick) > 45) {
        this.pickLock(Math.sign(flick));
        this.lockSwitchCd = 0.35;
      }
    }

    if (this.tutorial && this.state === 'play') this.tutorial.update(realDt);
    if (this.state === 'play' || this.state === 'won' || this.state === 'lost') {
      // Squad commands and specials.
      if (!this.seq && this.hero.state !== 'down') {
        if (input.take('ally1')) this.allies[0].command() || this.hud.popup(`${this.allies[0].info.ability} not ready`, 'info');
        if (input.take('ally2')) this.allies[1].command() || this.hud.popup(`${this.allies[1].info.ability} not ready`, 'info');
        if (input.take('tag')) this.tagTakedown();
        if (input.take('power')) this.heroPower();
        if (!this.focusMode && input.take('focus')) this.enterFocus();
      }
      if (this.focusMode) {
        this.focusT += realDt;
        this.hero.focus -= realDt * 14 * this.hero.mods.focusCost;
        if (input.take('light', 0.1)) this.focusCut();
        // LT+RT (or R): revolver shots in slow time, at the focus target and then those near it.
        if (input.take('heavy', 0.1) || input.take('shoot', 0.1)) {
          const t = this.focusTarget?.alive && this.focusShots === 0 ? this.focusTarget : this.shotTarget(this.focusShots);
          this.hero.focusShot(t);
          this.focusShots++;
        }
        if (!input.isHeld('focus') || this.hero.focus <= 0 || this.focusT > 4) this.exitFocus();
        else if (this.focusTarget?.alive) this.hero.turnTo(this.hero.yawTo(this.focusTarget), 10, realDt);
      }
    }

    if (this.seq) {
      const s = this.seq;
      s.t += hdt;
      s.step(s.t, hdt);
      if (s.t >= s.dur) {
        this.seq = null;
        s.end();
      }
    }

    this.hero.update(hdt);
    for (const a of this.allies) a.update(wdt);
    for (const f of this.foes) if (!f.gone) f.update(wdt);
    this.foes = this.foes.filter((f) => {
      if (!f.gone) return true;
      this.scene.remove(f.root);
      return false;
    });
    this.updateProjectiles(wdt);
    this.collide();
    this.fx.update(Math.max(wdt, hdt * 0.5));
    this.updateWaves(wdt);

    if (this.parryChainT > 0) this.parryChainT -= wdt;
    if (this.comboCount > 0) {
      this.comboT -= wdt;
      if (this.comboT <= 0) this.breakCombo();
    }

    const lockAt = this.hero.lock?.alive ? this.hero.lock.chest() : this.focusMode && this.focusTarget?.alive ? this.focusTarget.chest() : null;
    this.cam.update(realDt, this.hero.pos, lockAt, this.hero.moving);
    this.arena.update(wdt);
    this.fill.position.copy(this.cam.cam.position).add(new THREE.Vector3(0, 0.8, 0));
    // Fade anyone standing between the camera and the hero, so the squad never blocks the view.
    for (const a of [...this.allies, ...this.foes]) {
      if (a.gone || a.dead) continue;
      const near = a.chest().distanceTo(this.cam.cam.position) < 2.0;
      if (near !== a.faded) {
        a.faded = near;
        a.fig.setOpacity(near ? 0.25 : 1);
      }
    }
    this.hud.update(this, realDt);
    input.endFrame();
    if (draw) this.render();
  }

  setPaused(p: boolean): void {
    if (this.paused === p) return;
    this.paused = p;
    this.onPause(p);
    if (!p) {
      this.input.flush();
      this.input.requestLock();
    } else if (document.pointerLockElement) document.exitPointerLock();
  }

  render(): void {
    this.post.render();
  }
}
