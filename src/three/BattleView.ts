import * as THREE from 'three';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { ABILITIES } from '../data/abilities';
import { ITEMS, RARITY_COLOR, partyKit } from '../data/items';
import { getMap } from '../game/mapgen';
import { PARTS, PART_ORDER } from '../data/bodyparts';
import { THEMES, type ThemeDef } from '../data/themes';
import { streets } from './streets';
import { coverFor, coverProp, gapMaterial, groundMaterial, interiorShell, rain, themeFloorTexture, themeWall } from './themes3d';
import { takeEnemyTurn } from '../game/ai';
import { Battle } from '../game/battle';
import type { BattleResult, Mission } from '../game/campaign';
import { key, samePos } from '../game/grid';
import { buildTemplate, canUse, type Soldier } from '../game/soldier';
import type { AbilityId, BattleEvent, BodyPart, HitChance, Pos, Unit } from '../game/types';
import { Hud, showD20 } from '../ui/hud';
import { COLORS, hex } from '../ui/theme';
import { attackClip, isCaster, lookFor, makeFigure, type Figure } from './assets';
import { PALETTE, airTraffic, box, brass, clouds, freeze, nightSky, darkBrass, environment, glowMat, makeRenderer, railing, searchlight, skyline, stone } from './deco';
import { Post } from './post';
import { lightningRail } from './rail3d';
import { STATUSES } from '../data/statuses';
import { DAMAGE_ICON, DAMAGE_LABEL, type DamageType } from '../data/damage';
import { armorClass, fmtBonus, toHitBonus } from '../game/d20';
import { gfx } from './quality';
import { MAGICAL, SpellFx, conjuredWall, zoneMesh } from './spellfx';
import { MAT, MATERIALS } from '../data/materials';

export interface BattleData {
  mission: Mission;
  soldiers: Soldier[];
  /** The party stash: consumables and magic items in it are shared by the squad. */
  stash?: string[];
  /** Enemy types the campaign has already met; the first sighting of any other gets a reveal. */
  seen?: string[];
  onSeen?(id: string): void;
  onEnd(result: BattleResult): void;
}

interface Token {
  root: THREE.Group;
  fig: Figure | null;
  label: HTMLDivElement;
  bar: HTMLDivElement;
  tag: HTMLDivElement;
  hit: THREE.Mesh;
  hp: number;
  shield: number;
  dead: boolean;
}

const WALL_H = 1.7;
const EDGE_H = 0.75;
const UP = new THREE.Vector3(0, 1, 0);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Runs `fn(t)` from 0 to 1 over `ms`, eased. */
function tween(ms: number, fn: (t: number) => void, ease: (t: number) => number = (t) => t): Promise<void> {
  return new Promise((resolve) => {
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / ms);
      fn(ease(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}
const easeInOut = (t: number) => t * t * (3 - 2 * t);
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

/** Instanced flat markers on the floor, rebuilt each time the overlay changes. */
class Pool {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  private c = new THREE.Color();
  constructor(geo: THREE.BufferGeometry, max: number, additive = true, private y = 0.02) {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      opacity: additive ? 1 : 0.6,
      color: additive ? 0xffffff : 0x000000,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }
  clear(): void {
    this.n = 0;
  }
  add(p: { x: number; y: number }, color: number, strength = 1, scale = 1, lift = 0): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.m.compose(new THREE.Vector3(p.x, this.y + lift, p.y), this.q, new THREE.Vector3(scale, scale, scale));
    this.mesh.setMatrixAt(this.n, this.m);
    this.mesh.setColorAt(this.n, this.c.set(color).multiplyScalar(strength));
    this.n++;
  }
  commit(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/**
 * The 3D battlefield: a skybridge high above Sharn, with animated figures, an orbiting
 * RTS camera (rotate in 90° steps), and the 2D HUD laid over it.
 */
export class BattleView {
  private renderer: THREE.WebGLRenderer;
  private labels: CSS2DRenderer;
  private post: Post;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 900);
  private clock = new THREE.Clock();
  private raf = 0;
  private running = false;

  private battle!: Battle;
  private cfg!: BattleData;
  private hud: Hud;
  private tokens = new Map<string, Token>();
  private props = new Map<string, THREE.Group>();
  private propLayer = new THREE.Group();
  private floorLayer = new THREE.Group();
  private fxLabels: CSS2DObject[] = [];
  private fill!: Pool;
  private frames!: Pool;
  private dots!: Pool;
  private rings!: Pool;
  private fog!: Pool;
  private selectRing!: THREE.Group;
  private beams: THREE.Mesh[] = [];
  private traffic: { group: THREE.Group; update(dt: number): void } | null = null;
  private rainFx: { mesh: THREE.LineSegments; update(time: number): void } | null = null;
  private streets: { group: THREE.Group; update(dt: number): void } | null = null;
  /** Aimed-shot mode: over-the-shoulder camera and body-part picks on the target. */
  private aim: { ability: AbilityId; target: Unit; part: BodyPart; panel: HTMLDivElement; marks: CSS2DObject[] } | null = null;
  /** Shooter and target the shoulder camera frames; kept through the shot, then released. */
  private aimCam: { shooter: Unit; target: Unit } | null = null;
  private aimBlend = 0;
  private theme: ThemeDef = THEMES.skybridge;
  private fxLights: THREE.PointLight[] = [];
  private faded = new WeakMap<THREE.Material, THREE.Material>();

  private selected: Unit | null = null;
  private mode: AbilityId | null = null;
  private preview: { target: Unit; hc: HitChance; ability: AbilityId } | null = null;
  private hover: Pos | null = null;
  private vision = new Set<string>();
  /** The enemy whose turn is playing out, for the turn-order tracker. */
  private acting: string | null = null;
  private busy = true;
  private danger: string | null = null;

  // Camera rig.
  private target = new THREE.Vector3();
  private goal = new THREE.Vector3();
  private yaw = Math.PI / 4;
  private yawGoal = Math.PI / 4;
  private dist = 17;
  private distGoal = 17;
  private readonly pitch = 0.92;
  /** Slow motion for reveals: animation runs at this fraction of real time. */
  private timeScale = 1;
  private revealCam: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private revealBlend = 0;
  private lastReveal: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private shake = 0;
  private fx = new SpellFx(
    this.scene,
    tween,
    (c, d) => this.fxLight(c, d),
    (a, b, c, big) => this.bolt(a, b, c, big),
    (p, c, size, y) => this.burst(p, c, size, y),
    (n) => (this.shake = Math.max(this.shake, n)),
  );
  private zoneFx = new Map<number, THREE.Group>();
  private keys = new Set<string>();
  private dragging: { x: number; y: number } | null = null;
  private pointer = new THREE.Vector2();
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(UP, 0);
  private listeners: [EventTarget, string, EventListener][] = [];

  constructor(private container: HTMLElement) {
    this.renderer = makeRenderer();
    this.renderer.domElement.className = 'stage';
    container.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels';
    container.appendChild(this.labels.domElement);
    this.post = new Post(this.renderer, this.scene, this.camera, 0.5);
    this.hud = new Hud({
      onAbility: (id) => this.chooseAbility(id),
      onEndTurn: () => void this.endPlayerTurn(),
      onSelect: (id) => this.select(this.battle.unit(id) ?? null),
      onStart: () => this.beginPlay(),
    });
    new ResizeObserver(() => this.resize()).observe(container);
  }

  // ------------------------------------------------------------ lifecycle

  start(data: BattleData): void {
    this.cfg = data;
    const { mission, soldiers } = data;
    const kit = partyKit(data.stash ?? []);
    const squad = soldiers.map((s) => {
      const template = buildTemplate(s);
      const usable = kit.items.filter((it) => canUse(s, it)).map((it) => it.ability);
      template.abilities = [...template.abilities, ...new Set(usable)];
      return { template, name: s.name, soldierId: s.id };
    });
    const map = getMap(mission.mapId);
    this.theme = THEMES[map.theme ?? 'skybridge'];
    this.battle = new Battle(map, squad, Math.random, mission.pods, mission.threat ?? 1);
    this.battle.partyCharges = kit.charges;
    this.selected = null;
    this.mode = null;
    this.preview = null;
    this.hover = null;
    this.danger = null;
    this.busy = true;
    this.tokens.clear();
    this.props.clear();
    this.buildScene();
    for (const u of this.battle.units) this.makeToken(u);
    const squadUnits = this.battle.living('player');
    const c = squadUnits.reduce((a, u) => a.add(new THREE.Vector3(u.pos.x, 0, u.pos.y)), new THREE.Vector3()).divideScalar(Math.max(1, squadUnits.length));
    this.goal.copy(c);
    this.target.copy(c).add(new THREE.Vector3(4, 0, 4));
    this.yaw = this.yawGoal = Math.PI / 4 + Math.PI;
    this.dist = 26;
    this.distGoal = 18;
    this.bindInput();
    document.getElementById('log')!.innerHTML = '';
    this.resize();
    this.refresh();
    this.hud.showBriefing(mission);
    this.running = true;
    this.clock.getDelta();
    this.loop();
  }

  stop(): void {
    this.endAim();
    this.aimCam = null;
    this.running = false;
    cancelAnimationFrame(this.raf);
    for (const [t, n, f] of this.listeners) t.removeEventListener(n, f);
    this.listeners = [];
    this.disposeScene();
  }

  private on<K extends string>(t: EventTarget, name: K, f: (e: never) => void): void {
    t.addEventListener(name, f as EventListener);
    this.listeners.push([t, name, f as EventListener]);
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.post.setSize(w, h);
    this.labels.setSize(w, h);
  }

  private disposeScene(): void {
    for (const l of this.fxLabels) l.removeFromParent();
    this.fxLabels = [];
    this.scene.traverse((o) => {
      if (o instanceof CSS2DObject) o.element.remove();
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) mesh.geometry?.dispose();
    });
    this.scene.clear();
  }

  // ------------------------------------------------------------ scene

  private buildScene(): void {
    this.disposeScene();
    const s = this.scene;
    s.environment = environment(this.renderer);
    s.environmentIntensity = 0.35;
    s.background = new THREE.Color(PALETTE.night);
    s.fog = new THREE.Fog(0x0c1634, 40, 180);
    const grid = this.battle.grid;
    const centre = new THREE.Vector3(grid.width / 2, 0, grid.height / 2);

    const th = this.theme;
    this.beams = [];
    this.traffic = null;
    this.rainFx = null;
    this.streets = null;
    if (th.id === 'rail') {
      // Out on the plains: open sky, no towers, the train racing through the night.
      s.add(nightSky());
      s.fog = new THREE.Fog(0x0e1830, 40, 150);
      const cl = clouds(20, 160, 6, 4);
      cl.position.add(centre);
      s.add(cl);
      this.streets = lightningRail(grid.width, grid.height, (x, y) => grid.tile({ x, y }) !== 'void');
      s.add(this.streets.group);
    } else if (th.outdoor) {
      s.add(nightSky());
      this.traffic = airTraffic(centre, 10, 90, 10, 32, 23);
      s.add(this.traffic.group);
      // At street level the towers stand on the ground around you; up high they rise from the depths.
      const street = th.id === 'street';
      const city = street ? skyline(centre, 20, 90, 60, 7, [0, Math.PI * 2], -1.1) : skyline(centre, 26, 100, 70, 7);
      s.add(city);
      // The streets at the foot of the towers, with cabs and elemental carts going about their night.
      this.streets = streets(centre, 320, street ? -1.08 : -30, street ? 40 : 70);
      s.add(this.streets.group);
      const cl = clouds(26, 160, th.id === 'street' ? 30 : -14, 4);
      cl.position.add(centre);
      s.add(cl);
      for (let i = 0; i < 5; i++) {
        const b = searchlight(i % 2 ? 0xbfe8ff : 0xffe0b0);
        const a = (i / 5) * Math.PI * 2;
        b.position.set(centre.x + Math.cos(a) * 60, th.id === 'street' ? 0 : -25, centre.z + Math.sin(a) * 60);
        b.rotation.set(Math.PI + 0.3, 0, 0.3);
        s.add(b);
        this.beams.push(b);
      }
      if (th.rain) s.fog = new THREE.Fog(0x141c30, 30, 130);
      this.rainFx = rain(new THREE.Vector3(centre.x, 0, centre.z), th.rain ? gfx().shadowMap > 1024 ? 2600 : 1600 : 500);
      s.add(this.rainFx.mesh);
    } else {
      s.background = new THREE.Color(0x070605);
      s.fog = new THREE.Fog(0x070605, 30, 70);
      s.add(interiorShell(th, grid.width, grid.height));
    }

    s.add(new THREE.HemisphereLight(th.outdoor ? 0x6a8ad0 : th.light.key, 0x1a1420, th.light.ambient));
    const sun = new THREE.DirectionalLight(th.light.key, th.light.keyStrength);
    sun.position.set(centre.x - 14, 22, centre.z + 10);
    sun.target.position.copy(centre);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(gfx().shadowMap);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -17;
    sc.right = sc.top = 17;
    sc.near = 1;
    sc.far = 70;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    s.add(sun, sun.target);
    const rim = new THREE.DirectionalLight(th.id === 'sewer' ? 0x5fd8a0 : 0x4fd0c0, th.outdoor ? 0.7 : 0.4);
    rim.position.set(centre.x + 16, 10, centre.z - 14);
    s.add(rim);

    this.floorLayer = new THREE.Group();
    this.propLayer = new THREE.Group();
    s.add(this.floorLayer, this.propLayer);
    this.buildFloor();
    this.buildProps();
    // A handful of warm lamps over the field.
    const lampSpots = [
      { x: grid.width * 0.25, y: grid.height * 0.3 },
      { x: grid.width * 0.75, y: grid.height * 0.3 },
      { x: grid.width * 0.3, y: grid.height * 0.75 },
      { x: grid.width * 0.72, y: grid.height * 0.72 },
    ];
    for (const [i, p] of lampSpots.entries()) {
      const l = new THREE.PointLight(i === 3 && this.theme.outdoor ? 0x5fd8c8 : this.theme.light.lamp, this.theme.light.strength, 9, 1.4);
      l.position.set(p.x, 2.6, p.y);
      s.add(l);
    }

    const tileGeo = new THREE.PlaneGeometry(0.9, 0.9);
    const max = grid.width * grid.height;
    this.fog = new Pool(new THREE.PlaneGeometry(1, 1), max, false, 0.012);
    this.fill = new Pool(tileGeo, max * 2, true, 0.02);
    this.frames = new Pool(new THREE.RingGeometry(0.4, 0.46, 4, 1, Math.PI / 4), max * 2, true, 0.025);
    this.dots = new Pool(new THREE.CircleGeometry(0.07, 12), 400, true, 0.03);
    this.rings = new Pool(new THREE.RingGeometry(0.36, 0.44, 40), 200, true, 0.035);
    s.add(this.fog.mesh, this.fill.mesh, this.frames.mesh, this.dots.mesh, this.rings.mesh);

    this.selectRing = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: COLORS.gold, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.39, 48), ringMat);
    ring.rotation.x = -Math.PI / 2;
    this.selectRing.add(ring);
    for (let i = 0; i < 16; i++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.03, i % 2 ? 0.12 : 0.2), ringMat);
      const a = (i / 16) * Math.PI * 2;
      ray.rotation.x = -Math.PI / 2;
      ray.rotation.z = a;
      ray.position.set(Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5);
      ray.rotateOnWorldAxis(UP, 0);
      this.selectRing.add(ray);
    }
    this.selectRing.position.y = 0.04;
    s.add(this.selectRing);
    // Effect lights live in the scene from the start (at zero) so firing never recompiles shaders.
    this.fxLights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 6, 1.5);
      s.add(l);
      this.fxLights.push(l);
    }
  }

  /** Borrow an effect light; the oldest one is reused when all are busy. */
  private fxLight(color: number, distance: number): THREE.PointLight {
    const l = this.fxLights.shift()!;
    this.fxLights.push(l);
    l.color.set(color);
    l.distance = distance;
    return l;
  }

  private buildFloor(): void {
    this.floorLayer.clear();
    const grid = this.battle.grid;
    const th = this.theme;
    const tiles: [Pos, boolean][] = [];
    for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) if (grid.tile({ x, y }) !== 'void') tiles.push([{ x, y }, (x + y) % 2 === 0]);
    const wet = th.rain;
    for (const alt of [false, true]) {
      const list = tiles.filter((t) => t[1] === alt);
      const floorMat = new THREE.MeshStandardMaterial({ map: themeFloorTexture(th, alt), roughness: wet ? 0.18 : 0.35, metalness: wet ? 0.35 : 0.2 });
      const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.3, 1), floorMat, list.length);
      const m = new THREE.Matrix4();
      list.forEach(([p], i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, -0.15, p.y)));
      mesh.receiveShadow = true;
      this.floorLayer.add(mesh);
    }
    const m = new THREE.Matrix4();
    const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    if (th.gap === 'drop') {
      // The bridge's underside: girders dropping into the haze. A train's coaches are built separately.
      const under = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 3, 1), stone(), tiles.length);
      tiles.forEach(([p], i) => under.setMatrixAt(i, m.makeTranslation(p.x, -1.8, p.y)));
      if (th.id !== 'rail') this.floorLayer.add(under);
      for (const [p] of tiles) {
        for (const [dx, dy] of dirs) {
          if (grid.tile({ x: p.x + dx, y: p.y + dy }) !== 'void') continue;
          const ex = p.x + dx * 0.47;
          const ey = p.y + dy * 0.47;
          const a = new THREE.Vector3(ex - dy * 0.5, 0, ey - dx * 0.5);
          const b = new THREE.Vector3(ex + dy * 0.5, 0, ey + dx * 0.5);
          this.floorLayer.add(railing(a, b));
          const trim = box(dx ? 0.06 : 1, 0.06, dx ? 1 : 0.06, brass(), p.x + dx * 0.5, -0.03, p.y + dy * 0.5);
          this.floorLayer.add(trim);
        }
      }
    } else {
      // Solid ground: a slab under the field, sunk where water, drains or pits open up.
      const gw = grid.width;
      const gh = grid.height;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(gw + 60, 1, gh + 60), groundMaterial(th));
      slab.position.set((gw - 1) / 2, -1.6, (gh - 1) / 2);
      slab.receiveShadow = true;
      this.floorLayer.add(slab);
      const gaps: Pos[] = [];
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (grid.tile({ x, y }) === 'void') gaps.push({ x, y });
      if (gaps.length) {
        const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), gapMaterial(th), gaps.length);
        gaps.forEach((p, i) => pool.setMatrixAt(i, m.makeTranslation(p.x, th.gap === 'water' ? -0.42 : -0.7, p.y)));
        pool.receiveShadow = true;
        this.floorLayer.add(pool);
      }
      // Tile sides down to the slab so gaps read as sunken channels.
      const sides = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.1, 1), th.gap === 'water' ? stone() : groundMaterial(th), tiles.length);
      tiles.forEach(([p], i) => sides.setMatrixAt(i, m.makeTranslation(p.x, -0.85, p.y)));
      this.floorLayer.add(sides);
      for (const [p] of tiles) {
        for (const [dx, dy] of dirs) {
          if (grid.tile({ x: p.x + dx, y: p.y + dy }) !== 'void') continue;
          this.floorLayer.add(box(dx ? 0.08 : 1, 0.05, dx ? 1 : 0.08, th.gap === 'water' ? stone() : darkBrass(), p.x + dx * 0.48, 0, p.y + dy * 0.48));
        }
      }
    }
    freeze(this.floorLayer);
  }

  private buildProps(): void {
    this.propLayer.clear();
    this.props.clear();
    const grid = this.battle.grid;
    // Low props never block the view, so they are merged into a handful of draw calls.
    // Tall pillars stay separate (each one merged on its own) so they can fade for cutaways.
    const low = new THREE.Group();
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const t = grid.tile({ x, y });
        if (t !== 'wall' && t !== 'low') continue;
        const edge = x === 0 || y === 0 || x === grid.width - 1 || y === grid.height - 1;
        const tall = t === 'wall' && !edge;
        const seed = x * 31 + y * 17;
        const look = this.battle.conjured.get(key({ x, y }));
        if (look) {
          const c = conjuredWall(look, seed + 1);
          c.position.set(x, 0, y);
          this.propLayer.add(c);
          continue;
        }
        const g = t === 'wall' ? themeWall(this.theme, edge ? EDGE_H : WALL_H, seed) : coverProp(coverFor(this.theme, x, y), seed);
        g.position.set(x, 0, y);
        if (tall) {
          this.propLayer.add(g);
          freeze(g);
          this.props.set(key({ x, y }), g);
        } else {
          low.add(g);
        }
      }
    }
    this.propLayer.add(low);
    freeze(low);
  }

  private makeToken(u: Unit): Token {
    const root = new THREE.Group();
    root.position.set(u.pos.x + this.off(u), 0, u.pos.y + this.off(u));
    const look = lookFor(u);
    let fig: Figure | null = null;
    if (look) {
      fig = makeFigure(look);
      root.add(fig.root);
    } else {
      root.add(this.construct(u));
    }
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), new THREE.MeshBasicMaterial({ color: u.team === 'player' ? COLORS.gold : 0xd0463b, transparent: true, opacity: 0.35, depthWrite: false }));
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.015;
    root.add(shadowDisc);
    // Face the other side of the field.
    root.rotation.y = u.team === 'player' ? Math.PI / 4 : (-3 * Math.PI) / 4;
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.1, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.55;
    hit.userData.unit = u.id;
    root.add(hit);

    const label = document.createElement('div');
    label.className = `unit-label ${u.team}`;
    const bar = document.createElement('div');
    bar.className = 'hpbar';
    const tag = document.createElement('div');
    tag.className = 'tags';
    label.append(tag, bar);
    const obj = new CSS2DObject(label);
    obj.position.y = 1.22;
    root.add(obj);

    this.scene.add(root);
    const token: Token = { root, fig, label, bar, tag, hit, hp: u.hp, shield: u.shield, dead: false };
    this.tokens.set(u.id, token);
    this.drawBar(u, token);
    return token;
  }

  /** Artificer constructs, built from brass and glass. */
  private construct(u: Unit): THREE.Group {
    if (u.template.id === 'chuul') return this.chuul(u);
    if (u.template.id === 'fire_elemental') return this.fireElemental();
    const g = new THREE.Group();
    const shell = new THREE.MeshStandardMaterial({ color: u.template.color, metalness: 0.7, roughness: 0.35 });
    if (u.template.mobility === 0) {
      g.add(box(0.6, 0.12, 0.6, darkBrass()));
      for (const a of [0, 2.1, 4.2]) {
        const leg = box(0.06, 0.4, 0.06, brass(), Math.cos(a) * 0.22, 0.05, Math.sin(a) * 0.22);
        g.add(leg);
      }
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), shell);
      body.position.y = 0.5;
      g.add(body);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.6, 10), brass());
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.55, 0.3);
      g.add(barrel);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glowMat(0x9cf0ff, 4));
      core.position.set(0, 0.62, 0.12);
      g.add(core);
    } else {
      const body = box(0.42, 0.3, 0.6, shell, 0, 0.25, 0);
      g.add(body);
      g.add(box(0.3, 0.24, 0.26, shell, 0, 0.45, 0.32));
      for (const [x, z] of [[-0.16, -0.2], [0.16, -0.2], [-0.16, 0.2], [0.16, 0.2]]) g.add(box(0.08, 0.26, 0.08, brass(), x, 0, z));
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glowMat(0x9cf0ff, 4));
      eye.position.set(0, 0.6, 0.46);
      g.add(eye);
    }
    g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    return g;
  }

  /**
   * Contact: the camera swoops in on the pod in slow motion. The first time the campaign meets a
   * kind of enemy, it holds on it with a card of its strengths, weaknesses and traits.
   */
  private async revealPod(pod: number): Promise<void> {
    const members = this.battle.living('enemy').filter((e) => e.pod === pod && this.battle.footprint(e).some((p) => this.vision.has(key(p))));
    if (!members.length) return void (await sleep(600));
    const seen = new Set(this.cfg.seen ?? []);
    const fresh: Unit[] = [];
    for (const m of members) if (!seen.has(m.template.id) && !fresh.some((f) => f.template.id === m.template.id)) fresh.push(m);
    // Biggest and nastiest first.
    fresh.sort((a, b) => (b.template.size ?? 1) - (a.template.size ?? 1) || b.maxHp - a.maxHp);
    const lead = fresh[0] ?? [...members].sort((a, b) => b.maxHp - a.maxHp)[0];
    for (const u of fresh.length ? fresh.slice(0, 2) : [lead]) {
      const isNew = fresh.includes(u);
      this.timeScale = 0.2;
      this.revealCam = this.revealShot(u);
      this.lastReveal = this.revealCam;
      const tok = this.tokens.get(u.id);
      if (tok) tok.root.visible = true;
      if (isNew) {
        this.cfg.seen = [...(this.cfg.seen ?? []), u.template.id];
        this.cfg.onSeen?.(u.template.id);
        await sleep(700);
        await this.revealCard(u);
      } else {
        await sleep(1300);
      }
      this.revealCam = null;
      this.timeScale = 1;
      await sleep(500);
    }
  }

  /** A low, close shot of a unit from the squad's side. */
  private revealShot(u: Unit): { pos: THREE.Vector3; look: THREE.Vector3 } {
    const n = u.template.size ?? 1;
    const at = new THREE.Vector3(u.pos.x + this.off(u), 0, u.pos.y + this.off(u));
    const squad = this.battle.living('player');
    const from = squad.reduce((a, s) => a.add(new THREE.Vector3(s.pos.x, 0, s.pos.y)), new THREE.Vector3()).divideScalar(Math.max(1, squad.length));
    const dir = from.sub(at).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(1, 0, 1);
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const look = at.clone().setY(0.85 * n);
    const pos = at.clone().addScaledVector(dir, 2.0 * n + 0.8).addScaledVector(side, 0.9 * n).setY(0.9 * n + 0.35);
    return { pos, look };
  }

  /** The enemy dossier: name, blurb, strengths and weaknesses. Click or wait to go on. */
  private revealCard(u: Unit): Promise<void> {
    const t = u.template;
    const d = this.battle.defenses(u);
    let el = document.getElementById('reveal');
    if (!el) {
      el = document.createElement('div');
      el.id = 'reveal';
      document.body.appendChild(el);
    }
    const chips = (list: string[], cls: string) => list.map((x) => `<span class="rv-chip ${cls}">${DAMAGE_ICON[x as DamageType] ?? ''} ${DAMAGE_LABEL[x as DamageType] ?? x}</span>`).join('');
    const statuses = (t.immuneStatus ?? []).map((x) => `<span class="rv-chip immune">${STATUSES[x].name}</span>`).join('');
    const esc = (x: string) => x.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
    el.innerHTML = `<div class="rv-bar top"></div><div class="rv-bar bottom"></div>
      <div class="rv-card">
        <div class="rv-eyebrow">New enemy${(t.size ?? 1) > 1 ? ' · Large' : ''}</div>
        <h2>${esc(t.className)}</h2>
        <p>${esc(t.blurb || '')}</p>
        <div class="rv-stats"><span>HP <b>${u.maxHp}</b></span><span>AC <b>${armorClass(this.battle.defense(u))}</b></span><span>Hit <b>${fmtBonus(toHitBonus(t.aim))}</b></span><span>${esc(t.weapon)} <b>${t.damage[0]}-${t.damage[1]}</b></span></div>
        ${d.vulnerable.length ? `<div class="rv-row"><em>Weak to</em>${chips(d.vulnerable, 'weak')}</div>` : ''}
        ${d.resist.length ? `<div class="rv-row"><em>Resists</em>${chips(d.resist, 'resist')}</div>` : ''}
        ${d.immune.length || statuses ? `<div class="rv-row"><em>Immune</em>${chips(d.immune, 'immune')}${statuses}</div>` : ''}
        ${(t.traits ?? []).map((tr) => `<div class="rv-trait"><b>${esc(tr.name)}</b> ${esc(tr.text)}</div>`).join('')}
        <div class="rv-hint">Click to continue</div>
      </div>`;
    void el.offsetWidth;
    el.classList.add('show');
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        el!.removeEventListener('click', done);
        el!.classList.remove('show');
        setTimeout(resolve, 250);
      };
      const timer = setTimeout(done, 6000);
      el!.addEventListener('click', done);
    });
  }

  /** A shelled Khyber hunter: a low carapace on eight legs, two great pincers and a fringe of tentacles. */
  private chuul(u: Unit): THREE.Group {
    const g = new THREE.Group();
    const shell = new THREE.MeshStandardMaterial({ color: u.template.color, metalness: 0.35, roughness: 0.35 });
    const under = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 0.7 });
    const flesh = new THREE.MeshStandardMaterial({ color: 0x9a4a8a, roughness: 0.5, emissive: 0x3a0a30, emissiveIntensity: 0.6 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 14), shell);
    body.scale.set(1, 0.5, 1.25);
    body.position.y = 0.75;
    g.add(body);
    for (let i = 0; i < 4; i++) {
      const plate = new THREE.Mesh(new THREE.SphereGeometry(0.42 - i * 0.07, 14, 10), shell);
      plate.scale.set(1, 0.45, 0.8);
      plate.position.set(0, 0.7 - i * 0.04, -0.75 - i * 0.28);
      g.add(plate);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const leg = box(0.07, 0.85, 0.07, under, side * 0.75, 0, -0.45 + i * 0.3);
        leg.rotation.z = side * 0.55;
        g.add(leg);
      }
      // A pincer: an arm and two curved jaws.
      const arm = box(0.16, 0.16, 0.7, shell, side * 0.45, 0.8, 0.85);
      arm.rotation.y = side * 0.25;
      g.add(arm);
      for (const j of [-1, 1]) {
        const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 8), shell);
        jaw.rotation.set(Math.PI / 2, 0, 0);
        jaw.position.set(side * 0.55 + j * 0.08, 0.85 + j * 0.06, 1.4);
        g.add(jaw);
      }
    }
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.5, 6), flesh);
      t.position.set((i - 2.5) * 0.06, 0.55, 0.9);
      t.rotation.x = 0.4 + (i % 2) * 0.3;
      g.add(t);
    }
    for (const x of [-0.18, 0.18]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glowMat(0xffe06a, 3));
      eye.position.set(x, 0.98, 0.78);
      g.add(eye);
    }
    g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
    g.userData.animate = (t: number) => {
      body.position.y = 0.75 + Math.sin(t * 2) * 0.03;
    };
    return g;
  }

  /** A pillar of living flame that swirls and flickers. */
  private fireElemental(): THREE.Group {
    const g = new THREE.Group();
    const layers: THREE.Mesh[] = [];
    const cols = [0xff3a0a, 0xff7a1a, 0xffb23a, 0xffe08a];
    for (let i = 0; i < 7; i++) {
      const c = cols[Math.min(3, Math.floor(i / 2))];
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.75 - i * 0.07, 0.9, 7, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.position.y = 0.45 + i * 0.32;
      g.add(m);
      layers.push(m);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), glowMat(0xffe08a, 4));
    core.position.y = 1.9;
    g.add(core);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 6), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      arm.position.set(side * 0.65, 1.7, 0.2);
      arm.rotation.z = side * -1.1;
      g.add(arm);
      layers.push(arm);
    }
    const light = new THREE.PointLight(0xff8a3a, 14, 7, 1.6);
    light.position.y = 1.6;
    g.add(light);
    g.userData.animate = (t: number) => {
      layers.forEach((l, i) => {
        l.rotation.y = t * (1.5 + i * 0.4) * (i % 2 ? 1 : -1);
        l.scale.setScalar(1 + Math.sin(t * 6 + i) * 0.06);
      });
      light.intensity = 12 + Math.sin(t * 13) * 3 + Math.random() * 2;
    };
    return g;
  }

  private drawBar(u: Unit, t: Token): void {
    const total = u.maxHp + t.shield;
    const pips: string[] = [];
    for (let i = 0; i < total; i++) pips.push(`<i class="${i < u.maxHp ? (i < t.hp ? 'on' : 'off') : 'ward'}"></i>`);
    t.bar.innerHTML = pips.join('');
    const tags: string[] = [];
    if (u.overwatch) tags.push('◉ WATCH');
    for (const s of u.statuses) {
      if (s.id === 'hunkered') tags.push('⛉ HUNKER');
      if (s.id === 'bound') tags.push('⛓ BOUND');
      if (s.id === 'burning') tags.push('🔥 BURN');
      if (s.id === 'stunned') tags.push('✶ STUN');
    }
    t.tag.textContent = tags.join(' ');
  }

  /** Large monsters stand in the middle of their 2x2 square. */
  private off(u: Unit | undefined): number {
    return u ? ((u.template.size ?? 1) - 1) / 2 : 0;
  }

  private place(t: Token, p: Pos, u?: Unit): void {
    const o = this.off(u);
    t.root.position.set(p.x + o, 0, p.y + o);
  }

  private face(t: Token, p: Pos): void {
    const dx = p.x - t.root.position.x;
    const dz = p.y - t.root.position.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.01) t.root.rotation.y = Math.atan2(dx, dz);
  }

  // ------------------------------------------------------------ frame loop

  private loop = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    const now = performance.now() / 1000;
    for (const t of this.tokens.values()) {
      t.fig?.mixer.update(dt * this.timeScale);
      for (const c of t.root.children) c.userData.animate?.(now);
    }
    for (const z of this.zoneFx.values()) z.userData.animate?.(now);

    // Camera: keyboard pan relative to view, then ease toward the goal.
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const speed = dt * this.dist * 0.9;
    if (this.keys.has('w') || this.keys.has('arrowup')) this.goal.addScaledVector(fwd, speed);
    if (this.keys.has('s') || this.keys.has('arrowdown')) this.goal.addScaledVector(fwd, -speed);
    if (this.keys.has('a') || this.keys.has('arrowleft')) this.goal.addScaledVector(right, -speed);
    if (this.keys.has('d') || this.keys.has('arrowright')) this.goal.addScaledVector(right, speed);
    const g = this.battle.grid;
    this.goal.x = THREE.MathUtils.clamp(this.goal.x, -2, g.width + 1);
    this.goal.z = THREE.MathUtils.clamp(this.goal.z, -2, g.height + 1);
    const k = 1 - Math.exp(-dt * 6);
    this.target.lerp(this.goal, k);
    this.yaw += (this.yawGoal - this.yaw) * k;
    this.dist += (this.distGoal - this.dist) * k;
    const off = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).multiplyScalar(this.dist);
    this.camera.position.copy(this.target).add(off);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const s = this.shake * 0.5;
      this.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
    }
    const look = this.target.clone();
    this.aimBlend += ((this.aimCam ? 1 : 0) - this.aimBlend) * (1 - Math.exp(-dt * 5));
    if (this.aimBlend > 0.002) {
      const shot = this.shoulderShot();
      if (shot) {
        this.camera.position.lerp(shot.pos, this.aimBlend);
        look.lerp(shot.look, this.aimBlend);
      }
    }
    this.revealBlend += ((this.revealCam ? 1 : 0) - this.revealBlend) * (1 - Math.exp(-dt * 3.2));
    if (this.revealBlend > 0.002 && this.revealCam) {
      this.camera.position.lerp(this.revealCam.pos, this.revealBlend);
      look.lerp(this.revealCam.look, this.revealBlend);
    } else if (this.revealBlend > 0.002 && this.lastReveal) {
      this.camera.position.lerp(this.lastReveal.pos, this.revealBlend);
      look.lerp(this.lastReveal.look, this.revealBlend);
    }
    this.camera.lookAt(look);

    // Selection ring.
    const sel = this.selected && !this.busy ? this.tokens.get(this.selected.id) : undefined;
    this.selectRing.visible = !!sel;
    if (sel) {
      this.selectRing.position.set(sel.root.position.x, 0.04, sel.root.position.z);
      this.selectRing.rotation.y = now * 0.6;
      const s = 1 + Math.sin(now * 3) * 0.04;
      this.selectRing.scale.set(s, 1, s);
    }
    for (const [i, b] of this.beams.entries()) b.rotation.z = Math.sin(now * 0.25 + i * 1.7) * 0.45;
    this.rainFx?.update(now);
    this.streets?.update(dt);
    this.traffic?.update(dt);
    this.updateCutaways();

    this.post.render();
    this.labels.render(this.scene, this.camera);
  };

  /** Fades pillars that stand between the camera and a soldier, a visible enemy, or the cursor. */
  private updateCutaways(): void {
    const watch: { x: number; y: number }[] = [];
    for (const u of this.battle.living()) {
      if (u.team === 'player' || this.vision.has(key(u.pos))) {
        const t = this.tokens.get(u.id);
        if (t) watch.push({ x: t.root.position.x, y: t.root.position.z });
      }
    }
    if (this.hover) watch.push(this.hover);
    const cd = new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw));
    const shot = this.aimBlend > 0.3 ? this.shoulderShot() : null;
    for (const [k, g] of this.props) {
      const [wx, wy] = k.split(',').map(Number);
      const onSightLine = (): boolean => {
        if (!shot) return false;
        const ax = shot.pos.x, az = shot.pos.z;
        const bx = shot.look.x - ax, bz = shot.look.z - az;
        const len2 = bx * bx + bz * bz || 1;
        const t = ((wx - ax) * bx + (wy - az) * bz) / len2;
        if (t < 0 || t > 0.92) return false;
        const px = ax + bx * t - wx, pz = az + bz * t - wy;
        return px * px + pz * pz < 0.6;
      };
      const hides = onSightLine() || watch.some((p) => {
        const vx = wx - p.x;
        const vy = wy - p.y;
        const along = vx * cd.x + vy * cd.y;
        const perp = Math.abs(vx * cd.y - vy * cd.x);
        return along > 0.3 && along < 3.4 && perp < 0.95;
      });
      if (g.userData.hidden === hides) continue;
      g.userData.hidden = hides;
      g.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        if (!mesh.userData.solid) mesh.userData.solid = mesh.material;
        mesh.material = hides ? this.fadedOf(mesh.userData.solid as THREE.Material) : (mesh.userData.solid as THREE.Material);
        mesh.castShadow = !hides;
      });
    }
  }

  private fadedOf(m: THREE.Material): THREE.Material {
    let f = this.faded.get(m);
    if (!f) {
      f = m.clone();
      f.transparent = true;
      f.opacity = 0.18;
      f.depthWrite = false;
      this.faded.set(m, f);
    }
    return f;
  }

  // ------------------------------------------------------------ overlay

  private drawOverlay(): void {
    for (const l of this.fxLabels) {
      l.element.remove();
      l.removeFromParent();
    }
    this.fxLabels = [];
    for (const p of [this.fill, this.frames, this.dots, this.rings]) p.clear();
    let dangerText: string | null = null;
    const finish = () => {
      for (const p of [this.fill, this.frames, this.dots, this.rings]) p.commit();
      if (dangerText !== this.danger) {
        this.danger = dangerText;
        this.renderHud();
      }
    };
    const u = this.selected;
    if (!u || u.dead || this.busy || this.battle.phase !== 'player') return finish();

    if (!this.mode) {
      const opts = this.battle.moveOptions(u);
      const watched = new Set<string>();
      for (const o of opts.values()) {
        const color = o.ap === 1 ? COLORS.move : COLORS.dash;
        const threat = this.battle.overwatchThreats(u, o.pos, this.vision).length > 0;
        if (threat) watched.add(key(o.pos));
        this.fill.add(o.pos, threat ? COLORS.crimson : color, threat ? 0.22 : 0.13);
        this.frames.add(o.pos, threat ? COLORS.crimson : color, 0.55);
        if (threat) {
          this.rings.add(o.pos, COLORS.crimson, 0.9, 0.4);
          this.dots.add(o.pos, COLORS.crimson, 1.2, 0.8);
        }
      }
      const h = this.hover;
      const dest = h ? opts.get(key(h)) : undefined;
      if (h && dest) {
        const path = this.battle.pathTo(u, h, dest.ap * this.battle.mobility(u));
        if (path) {
          const color = dest.ap === 1 ? COLORS.move : COLORS.dash;
          let threatened = false;
          for (let i = 1; i < path.length; i++) {
            if (watched.has(key(path[i]))) threatened = true;
            const a = path[i - 1];
            const b = path[i];
            for (let s = 0; s < 4; s++) {
              const f = s / 4;
              this.dots.add({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, threatened ? COLORS.crimson : color, 1.3);
            }
          }
          this.fill.add(h, threatened ? COLORS.crimson : color, 0.55, 0.7);
          if (threatened) {
            const names = new Set(path.slice(1).flatMap((p) => this.battle.overwatchThreats(u, p, this.vision).map((w) => w.name)));
            dangerText = [...names].join(' and ');
            this.label(h, 0.2, '⚠ OVERWATCH', 'fx-warn');
          }
        }
        this.coverShields(h);
      } else {
        this.coverShields(u.pos);
      }
      const marked = new Set<string>();
      for (const id of ['strike', 'shoot'] as const) {
        if (!u.template.abilities.includes(id) || this.battle.cannotUse(u, id)) continue;
        for (const t of this.battle.abilityTargets(u, id) as Unit[]) {
          if (marked.has(t.id)) continue;
          marked.add(t.id);
          this.targetMarker(u, t, id, false);
        }
      }
      return finish();
    }

    const def = ABILITIES[this.mode];
    const targets = this.battle.abilityTargets(u, this.mode);
    if (def.target === 'tile') {
      const color = this.mode === 'fireball' ? COLORS.crimson : COLORS.ward;
      for (const p of targets as Pos[]) this.fill.add(p, color, 0.16);
      const h = this.hover;
      if (h && (targets as Pos[]).some((p) => samePos(p, h))) {
        const aoe = def.effects.find((e) => e.kind === 'blast');
        const r = aoe && 'radius' in aoe ? aoe.radius : 0;
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) this.fill.add({ x: h.x + dx, y: h.y + dy }, color, 0.5, 1);
        if (!r) this.fill.add(h, color, 0.6);
      }
    } else if (def.target === 'enemy') {
      for (const t of targets as Unit[]) this.targetMarker(u, t, this.mode, true);
    } else if (def.target === 'ally') {
      for (const t of targets as Unit[]) this.rings.add(t.pos, COLORS.heal, 1, 1.25);
    }
    finish();
  }

  private label(p: Pos, y: number, text: string, cls: string, color?: string): CSS2DObject {
    const el = document.createElement('div');
    el.className = `fx-label ${cls}`;
    el.textContent = text;
    if (color) el.style.color = color;
    const obj = new CSS2DObject(el);
    obj.position.set(p.x, y, p.y);
    this.scene.add(obj);
    this.fxLabels.push(obj);
    return obj;
  }

  private targetMarker(u: Unit, t: Unit, ability: AbilityId, emphasise: boolean): void {
    const isPreview = this.preview?.target === t;
    this.rings.add(t.pos, COLORS.crimson, emphasise || isPreview ? 1.3 : 0.8, 1.3);
    this.rings.add(t.pos, COLORS.crimson, emphasise || isPreview ? 0.8 : 0.4, 1.6);
    const hc = this.battle.hitChance(u, t, { melee: ability === 'strike' });
    if (hc) this.label(t.pos, 1.55, `${hc.chance}%`, isPreview ? 'fx-chance active' : 'fx-chance');
  }

  private coverShields(p: Pos): void {
    for (const side of this.battle.grid.coverSides(p)) {
      const q = { x: p.x + side.dir.x * 0.42, y: p.y + side.dir.y * 0.42 };
      this.label(q, 0.5, side.value === 2 ? '⛊' : '⛉', side.value === 2 ? 'fx-cover full' : 'fx-cover half');
    }
  }

  private renderHud(): void {
    const seen = this.battle.living('enemy').filter((e) => this.vision.has(key(e.pos)));
    this.hud.render({ battle: this.battle, selected: this.selected, mode: this.mode, preview: this.preview, busy: this.busy, danger: this.danger, acting: this.acting, seen });
  }

  private drawFog(): void {
    this.fog.clear();
    const grid = this.battle.grid;
    for (let y = 0; y < grid.height; y++) for (let x = 0; x < grid.width; x++) if (grid.tile({ x, y }) !== 'void' && !this.vision.has(key({ x, y }))) this.fog.add({ x, y }, 0);
    this.fog.commit();
  }

  private refresh(): void {
    if (this.selected?.dead) this.selected = null;
    this.vision = this.battle.playerVision();
    this.drawFog();
    for (const u of this.battle.units) {
      const t = this.tokens.get(u.id);
      if (!t || t.dead) continue;
      this.place(t, u.pos, u);
      t.hp = u.hp;
      t.shield = u.shield;
      t.root.visible = u.team === 'player' || this.battle.footprint(u).some((p) => this.vision.has(key(p)));
      this.drawBar(u, t);
    }
    this.drawOverlay();
    this.renderHud();
  }

  // ------------------------------------------------------------ input

  private bindInput(): void {
    const el = this.renderer.domElement;
    this.on(el, 'pointermove', (e: PointerEvent) => {
      if (this.dragging) {
        const dx = e.clientX - this.dragging.x;
        const dy = e.clientY - this.dragging.y;
        this.dragging = { x: e.clientX, y: e.clientY };
        const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
        const s = this.dist * 0.0022;
        this.goal.addScaledVector(right, -dx * s).addScaledVector(fwd, dy * s * 1.4);
        return;
      }
      this.onHover(e);
    });
    this.on(el, 'pointerdown', (e: PointerEvent) => {
      if (e.button === 2 || e.button === 1) {
        this.dragging = { x: e.clientX, y: e.clientY };
        this.dragStart = { x: e.clientX, y: e.clientY };
        return;
      }
      if (e.button === 0) this.onClick(e);
    });
    this.on(window, 'pointerup', (e: PointerEvent) => {
      if (this.dragging && this.dragStart && e.button === 2) {
        const moved = Math.abs(e.clientX - this.dragStart.x) + Math.abs(e.clientY - this.dragStart.y);
        if (moved < 6) this.cancel();
      }
      this.dragging = null;
    });
    this.on(el, 'contextmenu', (e: Event) => e.preventDefault());
    this.on(el, 'wheel', (e: WheelEvent) => {
      e.preventDefault();
      this.distGoal = THREE.MathUtils.clamp(this.distGoal * (e.deltaY > 0 ? 1.12 : 0.89), 6.5, 32);
    });
    this.on(window, 'keydown', (e: KeyboardEvent) => this.onKey(e));
    this.on(window, 'keyup', (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase()));
    this.on(window, 'blur', () => this.keys.clear());
  }
  private dragStart: { x: number; y: number } | null = null;

  /** The tile under the pointer, preferring a visible figure's body so tall figures are easy to click. */
  private tileAt(e: PointerEvent): Pos | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = [...this.tokens.values()].filter((t) => t.root.visible && !t.dead).map((t) => t.hit);
    const hit = this.raycaster.intersectObjects(hits, false)[0];
    if (hit) {
      const u = this.battle.unit(hit.object.userData.unit);
      if (u && !u.dead) return u.pos;
    }
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, p)) return null;
    const pos = { x: Math.round(p.x), y: Math.round(p.z) };
    return this.battle.grid.inBounds(pos) ? pos : null;
  }

  private onHover(e: PointerEvent): void {
    const t = this.tileAt(e);
    if ((t && this.hover && samePos(t, this.hover)) || (!t && !this.hover)) return;
    this.hover = t;
    if (!this.busy) this.drawOverlay();
  }

  private onClick(e: PointerEvent): void {
    if (this.aim) return;
    if (this.busy || this.battle.phase !== 'player' || this.battle.outcome) return;
    const tile = this.tileAt(e);
    if (!tile) return;
    const u = this.selected;
    const clicked = this.battle.unitAt(tile);
    const visibleEnemy = clicked && clicked.team === 'enemy' && this.vision.has(key(clicked.pos)) ? clicked : null;

    if (clicked && clicked.team === 'player' && (!this.mode || ABILITIES[this.mode].target !== 'ally')) {
      this.select(clicked);
      return;
    }
    if (!u) return;

    if (this.mode) {
      const def = ABILITIES[this.mode];
      if (def.target === 'enemy' && visibleEnemy) {
        if (!(this.battle.abilityTargets(u, this.mode) as Unit[]).includes(visibleEnemy)) return;
        if (this.preview?.target === visibleEnemy) return this.isAimable(this.mode) ? this.startAim(this.mode, visibleEnemy) : void this.act(this.mode, visibleEnemy);
        this.setPreview(this.mode, visibleEnemy);
        return;
      }
      if (def.target === 'ally' && clicked && clicked.team === 'player') {
        if ((this.battle.abilityTargets(u, this.mode) as Unit[]).includes(clicked)) void this.act(this.mode, clicked);
        return;
      }
      if (def.target === 'tile' && (this.battle.abilityTargets(u, this.mode) as Pos[]).some((t) => samePos(t, tile))) {
        void this.act(this.mode, tile);
      }
      return;
    }

    if (visibleEnemy) {
      // Strike an enemy within reach; otherwise shoot.
      const primary = (['strike', 'shoot'] as const).find(
        (id) => u.template.abilities.includes(id) && !this.battle.cannotUse(u, id) && (this.battle.abilityTargets(u, id) as Unit[]).includes(visibleEnemy),
      );
      if (primary) {
        this.mode = primary;
        this.setPreview(primary, visibleEnemy);
      }
      return;
    }
    if (this.battle.moveOptions(u).has(key(tile))) void this.run(this.battle.move(u, tile));
  }

  private onKey(e: KeyboardEvent): void {
    if (document.getElementById('overlay')!.classList.contains('show')) return;
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (this.aim) {
      e.preventDefault();
      if (e.key === 'Escape') return this.endAim();
      if (e.key === 'Enter' || e.key.toLowerCase() === 'f') return void this.fireAim();
      const n = Number(e.key);
      if (n >= 1 && n <= PART_ORDER.length) this.pickPart(PART_ORDER[n - 1]);
      return;
    }
    const k = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
      this.keys.add(k);
      return;
    }
    if (k === 'q') this.yawGoal += Math.PI / 2;
    if (k === 'e') this.yawGoal -= Math.PI / 2;
    if (e.key === 'Escape') return this.cancel();
    if (e.key === 'Enter') return void this.endPlayerTurn();
    if (e.key === 'Tab') {
      e.preventDefault();
      return this.cycle();
    }
    const n = Number(e.key);
    if (n >= 1 && n <= 9 && this.selected) {
      const id = this.selected.template.abilities[n - 1];
      if (id) this.chooseAbility(id);
    }
  }

  private cancel(): void {
    if (this.aim) return this.endAim();
    this.mode = null;
    this.preview = null;
    this.refresh();
  }

  private cycle(): void {
    const squad = this.battle.living('player');
    const ready = squad.filter((u) => u.ap > 0);
    const list = ready.length ? ready : squad;
    if (!list.length) return;
    const i = this.selected ? list.indexOf(this.selected) : -1;
    this.select(list[(i + 1) % list.length]);
  }

  private select(u: Unit | null): void {
    if (this.busy || (u && (u.dead || u.team !== 'player'))) return;
    this.selected = u;
    this.mode = null;
    this.preview = null;
    if (u) this.focus(u.pos);
    this.refresh();
  }

  private focus(p: Pos): void {
    this.goal.set(p.x, 0, p.y);
  }

  private chooseAbility(id: AbilityId): void {
    const u = this.selected;
    if (!u || this.busy || this.battle.cannotUse(u, id)) return;
    const def = ABILITIES[id];
    if (def.target === 'none') return void this.act(id);
    if (this.mode === id) return this.cancel();
    this.mode = id;
    this.preview = null;
    const targets = this.battle.abilityTargets(u, id);
    if (def.target === 'enemy' && targets.length) this.setPreview(id, targets[0] as Unit);
    else this.refresh();
  }

  private setPreview(ability: AbilityId, target: Unit): void {
    const u = this.selected!;
    const hc = this.battle.hitChance(u, target, { melee: ability === 'strike' });
    this.preview = { target, hc, ability };
    const t = this.tokens.get(u.id);
    if (t) this.face(t, target.pos);
    this.refresh();
  }

  // ------------------------------------------------------------ aimed shots

  /** Ranged attacks on a single enemy can be aimed at a body part. */
  private isAimable(id: AbilityId): boolean {
    const def = ABILITIES[id];
    return def.target === 'enemy' && def.effects.some((e) => e.kind === 'attack' && !e.melee);
  }

  /** World position of a bone on a unit's figure, or a height above its tile. */
  private bonePos(u: Unit, bone: string, fallbackY: number): THREE.Vector3 {
    const t = this.tokens.get(u.id);
    const b = t?.fig?.root.getObjectByName(bone);
    if (b) return b.getWorldPosition(new THREE.Vector3());
    return new THREE.Vector3(t?.root.position.x ?? u.pos.x, fallbackY, t?.root.position.z ?? u.pos.y);
  }

  /** Over the shooter's right shoulder, looking at the target's chest. */
  private shoulderShot(): { pos: THREE.Vector3; look: THREE.Vector3 } | null {
    const a = this.aimCam;
    if (!a) return this.lastShot;
    const st = this.tokens.get(a.shooter.id);
    const tt = this.tokens.get(a.target.id);
    if (!st || !tt) return this.lastShot;
    const s = st.root.position;
    const look = this.bonePos(a.target, 'spine_03', 0.9);
    const dir = new THREE.Vector3(look.x - s.x, 0, look.z - s.z).normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const head = this.bonePos(a.shooter, 'Head', 1.3);
    const pos = new THREE.Vector3(s.x, head.y + 0.22, s.z).addScaledVector(dir, -1.25).addScaledVector(right, 0.55);
    this.lastShot = { pos, look };
    return this.lastShot;
  }
  private lastShot: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;

  private startAim(ability: AbilityId, target: Unit): void {
    const u = this.selected;
    if (!u || this.busy) return;
    this.endAim();
    const panel = document.createElement('div');
    panel.id = 'aimpanel';
    this.labels.domElement.parentElement!.appendChild(panel);
    const marks: CSS2DObject[] = [];
    const bones: Record<BodyPart, [string, number]> = { head: ['Head', 1.1], torso: ['spine_02', 0.95], arms: ['lowerarm_r', 1.0], legs: ['calf_l', 0.35] };
    const tt = this.tokens.get(target.id);
    for (const part of PART_ORDER) {
      const el = document.createElement('button');
      el.className = 'aim-mark';
      el.dataset.part = part;
      el.addEventListener('pointerdown', (ev) => {
        ev.stopPropagation();
        if (this.aim?.part === part) void this.fireAim();
        else this.pickPart(part);
      });
      const obj = new CSS2DObject(el);
      const [boneName, y] = bones[part];
      const bone = tt?.fig?.root.getObjectByName(boneName);
      if (bone) bone.add(obj);
      else {
        obj.position.set(0, y, 0);
        tt?.root.add(obj);
      }
      marks.push(obj);
    }
    this.aim = { ability, target, part: 'torso', panel, marks };
    this.aimCam = { shooter: u, target };
    document.body.classList.add('aiming');
    const t = this.tokens.get(u.id);
    if (t) this.face(t, target.pos);
    this.renderAim();
  }

  private pickPart(part: BodyPart): void {
    if (!this.aim) return;
    this.aim.part = part;
    this.renderAim();
  }

  private renderAim(): void {
    const a = this.aim;
    const u = this.selected;
    if (!a || !u) return;
    const def = ABILITIES[a.ability];
    const rows = PART_ORDER.map((part, i) => {
      const p = PARTS[part];
      const hc = this.battle.hitChance(u, a.target, { part });
      const crippled = this.battle.partCrippled(a.target, part);
      const limit = this.battle.partLimit(a.target, part);
      const dmg = Math.min(limit, a.target.parts?.[part] ?? 0);
      const bar = p.cripple ? `<span class="aim-bar"><i style="width:${(100 * dmg) / limit}%"></i></span>` : '';
      return `<button class="aim-part${part === a.part ? ' on' : ''}${crippled ? ' crippled' : ''}" data-part="${part}">
        <span class="k">${i + 1}</span><b>${p.name}</b><span class="pct">${hc.chance}%</span>
        <small>${crippled ? 'Already crippled' : p.effect}${part !== 'torso' ? ` · crit ${hc.crit}%` : ''}</small>${bar}</button>`;
    }).join('');
    a.panel.innerHTML = `<div class="aim-head"><span>Aimed ${def.name}</span><b>${a.target.name}</b></div>
      <div class="aim-parts">${rows}</div>
      <div class="aim-btns"><button class="deco-btn" data-aim="back">Back <small>Esc</small></button><button class="deco-btn fire" data-aim="fire">Fire <small>Enter</small></button></div>`;
    a.panel.querySelectorAll<HTMLButtonElement>('.aim-part').forEach((b) => b.addEventListener('click', () => this.pickPart(b.dataset.part as BodyPart)));
    a.panel.querySelector('[data-aim="back"]')!.addEventListener('click', () => this.endAim());
    a.panel.querySelector('[data-aim="fire"]')!.addEventListener('click', () => void this.fireAim());
    for (const m of a.marks) {
      const el = m.element as HTMLButtonElement;
      const part = el.dataset.part as BodyPart;
      const hc = this.battle.hitChance(u, a.target, { part });
      el.className = `aim-mark${part === a.part ? ' on' : ''}${this.battle.partCrippled(a.target, part) ? ' crippled' : ''}`;
      el.innerHTML = `<i></i><span>${PARTS[part].name} ${hc.chance}%</span>`;
    }
  }

  /** Leaves aiming; the camera stays on the shoulder only if a shot is in flight. */
  private endAim(keepCamera = false): void {
    if (!this.aim) return;
    this.aim.panel.remove();
    for (const m of this.aim.marks) {
      m.element.remove();
      m.removeFromParent();
    }
    this.aim = null;
    if (!keepCamera) this.aimCam = null;
    document.body.classList.remove('aiming');
  }

  private async fireAim(): Promise<void> {
    const a = this.aim;
    const u = this.selected;
    if (!a || !u || this.busy) return;
    this.endAim(true);
    this.mode = null;
    this.preview = null;
    await this.run(this.battle.useAbility(u, a.ability, a.target, a.part));
    // Hold the shoulder view a beat so the result reads, then pull back.
    await new Promise((r) => setTimeout(r, 350));
    this.aimCam = null;
  }

  // ------------------------------------------------------------ actions

  private async act(id: AbilityId, target?: Unit | Pos): Promise<void> {
    const u = this.selected;
    if (!u) return;
    this.mode = null;
    this.preview = null;
    await this.run(this.battle.useAbility(u, id, target));
  }

  /** Plays out a player action, then hands over to the enemy if the squad is spent. */
  private async run(events: BattleEvent[]): Promise<void> {
    this.busy = true;
    this.refresh();
    const actor = this.selected;
    await this.play(events);
    this.busy = false;
    if (this.battle.outcome) return this.finish();
    if (this.selected?.dead) this.selected = null;
    // A soldier who just acted but still holds a free action (Action Surge) stays selected and the turn waits.
    if (actor && !actor.dead && actor.ap === 0 && this.battle.hasFreeActionLeft(actor)) {
      this.selected = actor;
      this.refresh();
      return;
    }
    // Out of actions but a bonus action is still usable: if nobody else can act, wait for the player.
    if (actor && !actor.dead && actor.ap === 0 && this.battle.hasBonusLeft(actor) && !this.battle.living('player').some((s) => s.ap > 0)) {
      this.selected = actor;
      this.refresh();
      return;
    }
    if (!this.selected || this.selected.ap === 0) {
      const next = this.battle.living('player').find((s) => s.ap > 0);
      if (next) {
        this.selected = next;
        this.focus(next.pos);
      }
    }
    this.refresh();
    if (this.battle.living('player').every((s) => s.ap === 0)) {
      await sleep(400);
      await this.endPlayerTurn();
    }
  }

  private async endPlayerTurn(): Promise<void> {
    if (this.busy || this.battle.phase !== 'player' || this.battle.outcome) return;
    this.busy = true;
    this.mode = null;
    this.preview = null;
    const enemyStart = this.battle.endPhase();
    this.refresh();
    this.hud.banner('Enemy Activity', true);
    await sleep(900);
    await this.play(enemyStart);
    for (const e of [...this.battle.living('enemy')]) {
      if (this.battle.outcome) break;
      const events = takeEnemyTurn(this.battle, e);
      if (!events.length) continue;
      this.acting = e.id;
      this.refresh();
      await this.play(events);
      this.refresh();
      await sleep(200);
    }
    this.acting = null;
    if (this.battle.outcome) return this.finish();
    const playerStart = this.battle.endPhase();
    await this.play(playerStart);
    if (this.battle.outcome) return this.finish();
    this.busy = false;
    this.hud.log(`Turn ${this.battle.turn}`, 'turn');
    this.hud.banner('Your Turn');
    this.select(this.battle.living('player')[0] ?? null);
  }

  private beginPlay(): void {
    this.busy = false;
    this.hud.log('Turn 1', 'turn');
    this.hud.banner('Your Turn');
    this.select(this.battle.living('player')[0] ?? null);
  }

  private finish(): void {
    this.busy = true;
    this.refresh();
    const victory = this.battle.outcome === 'victory';
    const result: BattleResult = {
      victory,
      mission: this.cfg.mission,
      loot: victory ? [...this.battle.loot] : [],
      squad: this.battle.units.filter((u) => u.soldierId).map((u) => ({ soldierId: u.soldierId!, kills: u.kills, downed: u.dead })),
    };
    if (victory) for (const u of this.battle.living('player')) void this.tokens.get(u.id)?.fig?.play('Cheer', { hold: true });
    setTimeout(() => this.hud.showOutcome(victory, this.cfg.mission, result.loot, () => this.cfg.onEnd(result)), 900);
  }

  // ------------------------------------------------------------ animation

  private shown(u: Unit, p: Pos): boolean {
    return u.team === 'player' || this.vision.has(key(p));
  }

  private float(p: Pos, text: string, color: number, big = false): void {
    const obj = this.label(p, 1.4, text, big ? 'fx-float big' : 'fx-float', hex(color));
    this.fxLabels = this.fxLabels.filter((l) => l !== obj);
    const y0 = obj.position.y;
    void tween(1300, (t) => {
      obj.position.y = y0 + t * 0.8;
      obj.element.style.opacity = String(1 - t * t);
    }, easeOut).then(() => {
      obj.element.remove();
      obj.removeFromParent();
    });
  }

  private async play(events: BattleEvent[]): Promise<void> {
    for (const ev of events) {
      const unit = 'unit' in ev ? this.battle.unit(ev.unit) : undefined;
      const tok = unit ? this.tokens.get(unit.id) : undefined;
      switch (ev.type) {
        case 'move': {
          if (!unit || !tok) break;
          const visible = ev.path.some((p) => this.shown(unit, p));
          tok.root.visible = visible;
          if (!visible) {
            this.place(tok, ev.path[ev.path.length - 1], unit);
            break;
          }
          if (unit.team === 'enemy') this.focus(ev.path[ev.path.length - 1]);
          void tok.fig?.play('Running_A', { loop: true, fade: 0.12 });
          for (let i = 1; i < ev.path.length; i++) {
            const from = ev.path[i - 1];
            const to = ev.path[i];
            tok.root.visible = this.shown(unit, to) || this.shown(unit, from);
            this.face(tok, to);
            const o = this.off(unit);
            await tween(170, (t) => tok.root.position.set(from.x + o + (to.x - from.x) * t, 0, from.y + o + (to.y - from.y) * t));
          }
          void tok.fig?.play('Idle', { loop: true, fade: 0.2 });
          if (unit.team === 'player') this.focus(unit.pos);
          break;
        }
        case 'teleport': {
          if (!tok) break;
          const s0 = tok.root.scale.clone();
          await tween(200, (t) => tok.root.scale.set(s0.x * (1 - t * 0.8), s0.y * (1 + t), s0.z * (1 - t * 0.8)));
          this.place(tok, ev.to, unit);
          this.burst(ev.to, 0x9fd8ff, 0.6);
          await tween(200, (t) => tok.root.scale.set(s0.x * (0.2 + t * 0.8), s0.y * (2 - t), s0.z * (0.2 + t * 0.8)));
          tok.root.scale.copy(s0);
          this.vision = this.battle.playerVision();
          this.drawFog();
          break;
        }
        case 'attack':
          await this.animateAttack(ev);
          break;
        case 'damage':
          if (!unit || !tok) break;
          tok.hp = ev.hpAfter;
          tok.shield = ev.shieldAfter;
          this.drawBar(unit, tok);
          this.float(unit.pos, `${ev.note === 'vulnerable' ? 'WEAK! ' : ev.note === 'resisted' ? 'RESIST ' : ev.note === 'immune' ? 'IMMUNE ' : ''}-${ev.damage}`, COLORS.crimson);
          if (!unit.dead) void tok.fig?.play('Hit_A');
          this.shake = 0.15;
          await sleep(250);
          break;
        case 'heal':
          if (!unit || !tok) break;
          tok.hp = ev.hpAfter;
          this.drawBar(unit, tok);
          this.float(unit.pos, `+${ev.amount}`, COLORS.heal);
          this.burst(unit.pos, COLORS.heal, 0.5);
          await sleep(450);
          break;
        case 'shield':
          if (!unit || !tok) break;
          tok.shield = ev.shieldAfter;
          this.drawBar(unit, tok);
          this.float(unit.pos, `+${ev.amount} ward`, COLORS.ward);
          this.burst(unit.pos, COLORS.ward, 0.5);
          await sleep(450);
          break;
        case 'status':
          if (!unit || !tok) break;
          this.drawBar(unit, tok);
          if (this.shown(unit, unit.pos)) {
            this.float(unit.pos, ev.text, COLORS.gold);
            if (unit.team === 'player' && unit === this.selected) void tok.fig?.play('Spellcast_Raise', { speed: 1.4 });
            await sleep(400);
          }
          break;
        case 'death': {
          if (!tok) break;
          tok.dead = true;
          tok.label.style.display = 'none';
          if (tok.fig) {
            await tok.fig.play('Death_A', { hold: true });
            await sleep(500);
            await tween(600, (t) => tok.fig!.setOpacity(1 - t));
          } else {
            await tween(450, (t) => tok.root.scale.setScalar(1 - t * 0.8));
          }
          tok.root.visible = false;
          break;
        }
        case 'aoe':
          if (ev.dtype && MAGICAL.has(ev.dtype) && !ev.color) await this.fx.blast(ev.dtype, ev.center, ev.radius);
          else await this.explosion(ev.center, ev.color ?? 0xff8a3d);
          break;
        case 'push': {
          if (!tok || !unit) break;
          const a = tok.root.position.clone();
          const o = this.off(unit);
          const b = new THREE.Vector3(ev.to.x + o, 0, ev.to.y + o);
          await tween(260, (t) => {
            tok.root.position.copy(a).lerp(b, t);
            tok.root.position.y = Math.sin(t * Math.PI) * 0.25;
          }, easeOut);
          this.place(tok, ev.to, unit);
          if (ev.slam) this.shake = Math.max(this.shake, 0.2);
          tok.root.visible = this.shown(unit, unit.pos);
          break;
        }
        case 'zone': {
          const g = zoneMesh(ev.tiles, ev.dtype, ev.dtype === 'piercing');
          this.scene.add(g);
          this.zoneFx.set(ev.id, g);
          this.hud.log(`${ev.name} lingers.`);
          break;
        }
        case 'zone_end': {
          const g = this.zoneFx.get(ev.id);
          if (g) this.scene.remove(g);
          this.zoneFx.delete(ev.id);
          break;
        }
        case 'tile':
          this.buildProps();
          break;
        case 'spawn': {
          if (!unit) break;
          const t = this.makeToken(unit);
          t.root.visible = this.shown(unit, unit.pos);
          if (t.fig && /skeleton/.test(unit.template.id) && t.root.visible) {
            await t.fig.play('Spawn_Ground');
          } else {
            t.fig?.setOpacity(0);
            await tween(400, (k) => t.fig?.setOpacity(k));
            t.fig?.setOpacity(1);
          }
          break;
        }
        case 'alert':
          this.hud.banner('Contact!', true);
          this.vision = this.battle.playerVision();
          this.drawFog();
          await this.revealPod(ev.pod);
          break;
        case 'loot': {
          if (unit && ev.item.startsWith(MAT)) {
            const m = MATERIALS[ev.item.slice(MAT.length)];
            if (m) {
              this.float(unit.pos, `${m.icon} ${m.name}`, COLORS.gold);
              this.hud.log(`${unit.name} yields ${m.name}.`);
              await sleep(400);
            }
            break;
          }
          const item = ITEMS[ev.item];
          if (!unit || !item) break;
          this.float(unit.pos, `⚜ ${item.name}`, parseInt(RARITY_COLOR[item.rarity].slice(1), 16));
          this.hud.log(`${unit.name} dropped ${item.name}.`);
          await sleep(400);
          break;
        }
        case 'log':
          this.hud.log(ev.text);
          break;
      }
    }
  }

  private async animateAttack(ev: Extract<BattleEvent, { type: 'attack' }>): Promise<void> {
    const att = this.battle.unit(ev.attacker);
    const tgt = this.battle.unit(ev.target);
    if (!att || !tgt) return;
    const at = this.tokens.get(att.id)!;
    const tt = this.tokens.get(tgt.id)!;
    tt.root.visible = true;
    at.root.visible = true;
    this.face(at, tgt.pos);
    if (!tgt.dead) this.face(tt, att.pos);
    if (att.team === 'enemy') this.focus({ x: (att.pos.x + tgt.pos.x) / 2, y: (att.pos.y + tgt.pos.y) / 2 });
    if (ev.roll && !ev.from) await showD20(ev.roll, { who: `${att.name} → ${tgt.name}`, enemy: att.team === 'enemy', hit: ev.hit, crit: ev.crit, fast: ev.reaction });
    const clip = attackClip(att, ev.melee);
    if (ev.melee) {
      const o = at.root.position.clone();
      const toward = new THREE.Vector3(tgt.pos.x, 0, tgt.pos.y).sub(o).multiplyScalar(0.35);
      const swing = at.fig?.play(clip, { speed: 1.3 }) ?? sleep(300);
      await tween(180, (t) => at.root.position.copy(o).addScaledVector(toward, t), easeOut);
      await sleep(160);
      void tween(220, (t) => at.root.position.copy(o).addScaledVector(toward, 1 - t), easeInOut);
      await Promise.race([swing, sleep(250)]);
    } else {
      const arc = ev.from ? this.tokens.get(ev.from) : undefined;
      if (!arc) {
        void at.fig?.play(clip, { speed: 1.2 });
        await sleep(at.fig ? 380 : 120);
      }
      const caster = isCaster(att);
      const color = att.team === 'player' ? (caster ? 0xff8a3d : 0xffd27a) : att.template.id.startsWith('claw') ? 0x3ee08f : att.template.id.startsWith('pf') ? 0xfff0c0 : 0xc56bff;
      const from = arc
        ? arc.root.position.clone().add(new THREE.Vector3(0, 0.6, 0))
        : at.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)).add(new THREE.Vector3(Math.sin(at.root.rotation.y), 0, Math.cos(at.root.rotation.y)).multiplyScalar(0.3));
      const to = tt.root.position.clone().add(new THREE.Vector3(0, 0.55 * (tgt.template.size ?? 1), 0));
      if (!ev.hit) to.add(new THREE.Vector3((Math.random() - 0.5) * 1.4, Math.random() * 0.6, (Math.random() - 0.5) * 1.4));
      if (ev.dtype && MAGICAL.has(ev.dtype) && (caster || att.team === 'enemy' || arc)) await this.fx.cast(ev.dtype, from, to);
      else await this.bolt(from, to, color, caster);
    }
    if (ev.melee && ev.hit && ev.dtype && MAGICAL.has(ev.dtype)) this.fx.flare(ev.dtype, tt.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)));
    tt.hp = ev.hpAfter;
    tt.shield = ev.shieldAfter;
    this.drawBar(tgt, tt);
    if (ev.hit) {
      const tag = ev.note === 'vulnerable' ? 'WEAK! ' : ev.note === 'resisted' ? 'RESIST ' : ev.note === 'immune' ? 'IMMUNE ' : '';
      this.float(tgt.pos, `${tag}${ev.crit ? 'CRIT ' : ''}-${ev.damage}`, ev.note === 'vulnerable' ? COLORS.gold : ev.note === 'immune' ? COLORS.cream : ev.crit ? COLORS.gold : COLORS.crimson, ev.crit || ev.note === 'vulnerable');
      this.shake = ev.crit ? 0.3 : 0.15;
      if (!tgt.dead) void tt.fig?.play('Hit_A');
    } else {
      this.float(tgt.pos, 'MISS', COLORS.cream);
      if (!tgt.dead) void tt.fig?.play('Dodge_Backward', { speed: 1.5 });
    }
    await sleep(380);
  }

  /** A glowing projectile with a short trail and a light that travels with it. */
  private async bolt(from: THREE.Vector3, to: THREE.Vector3, color: number, big: boolean): Promise<void> {
    const head = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.09 : 0.05, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const trailGeo = new THREE.CylinderGeometry(big ? 0.06 : 0.025, 0.005, 1, 8, 1, true);
    trailGeo.translate(0, -0.5, 0);
    trailGeo.rotateX(-Math.PI / 2);
    const trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const light = this.fxLight(color, 4);
    const g = new THREE.Group();
    g.add(head, trail);
    this.scene.add(g);
    const dist = from.distanceTo(to);
    const ms = Math.max(150, dist * 45);
    await tween(ms, (t) => {
      g.position.copy(from).lerp(to, t);
      g.lookAt(to);
      trail.scale.z = Math.min(1.2, dist * t);
      light.position.copy(g.position);
      light.intensity = 6;
    });
    light.intensity = 0;
    this.scene.remove(g);
    head.geometry.dispose();
    trailGeo.dispose();
    this.burst({ x: to.x, y: to.z }, color, big ? 0.5 : 0.25, to.y);
  }

  /** A quick flash of light and an expanding glow. */
  private burst(p: Pos, color: number, size: number, y = 0.5): void {
    const m = new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), m);
    const light = this.fxLight(color, 4);
    s.position.set(p.x, y, p.y);
    light.position.copy(s.position);
    this.scene.add(s);
    void tween(350, (t) => {
      s.scale.setScalar(size * (0.3 + t));
      m.opacity = 1 - t;
      light.intensity = 10 * (1 - t);
    }, easeOut).then(() => {
      this.scene.remove(s);
      s.geometry.dispose();
    });
  }

  private async explosion(c: Pos, color: number): Promise<void> {
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: COLORS.gold, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    const light = this.fxLight(color, 10);
    const g = new THREE.Group();
    g.position.set(c.x, 0.4, c.y);
    ring.position.y = -0.35;
    light.position.set(c.x, 1, c.y);
    g.add(core, shell, ring);
    this.scene.add(g);
    this.shake = 0.4;
    await tween(520, (t) => {
      core.scale.setScalar(0.2 + t * 0.9);
      shell.scale.setScalar(0.3 + t * 1.6);
      ring.scale.setScalar(0.3 + t * 1.8);
      (core.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      (shell.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
      (ring.material as THREE.MeshBasicMaterial).opacity = 1 - t;
      light.intensity = 40 * (1 - t);
    }, easeOut);
    this.scene.remove(g);
  }
}
