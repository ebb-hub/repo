import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { CLASSES } from '../data/classes';
import type { Campaign } from '../game/campaign';
import { buildTemplate, newSoldier, type Soldier } from '../game/soldier';
import type { UnitTemplate } from '../game/types';
import { lookFor, makeFigure, makeProp, type Figure, type PropId } from './assets';
import { PALETTE, airship, box, brass, clouds, darkBrass, facadeTextures, floorTexture, glowMat, lamp, leaf, panel, searchlight, sky, skyline, stone, stoneLight, tower, velvet } from './deco';
import type { StageView } from './stage';

export type RoomId = 'war' | 'barracks' | 'armory' | 'research' | 'recruits';

interface RoomDef {
  id: RoomId;
  name: string;
  x: number;
  y: number;
  w: number;
  wall: number;
  light: number;
}

const H = 2.5;
const D = 3.6;
const SLAB = 0.3;
const LEVEL = H + SLAB;

/** The Ninth Spire in cross-section: rooms stacked like a dollhouse, open toward the camera. */
const ROOMS: RoomDef[] = [
  { id: 'war', name: 'War Room', x: 0, y: LEVEL * 2, w: 12, wall: 0x1d3a44, light: 0x7fe3d4 },
  { id: 'research', name: 'Workshop', x: -3, y: LEVEL, w: 6, wall: 0x2a2440, light: 0xb08cff },
  { id: 'armory', name: 'Armory', x: 3, y: LEVEL, w: 6, wall: 0x3a2a1c, light: 0xffb45a },
  { id: 'barracks', name: 'Barracks', x: -3, y: 0, w: 6, wall: 0x22304a, light: 0xffc890 },
  { id: 'recruits', name: 'Recruits', x: 3, y: 0, w: 6, wall: 0x3a1a24, light: 0xff7a8a },
];

function textTexture(text: string, color: string, w = 512, h = 128, font = 'Limelight'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.font = `${Math.floor(h * 0.62)}px "${font}", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wallpaper(color: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(212,175,55,0.35)';
  g.lineWidth = 2;
  // Repeating fans: a classic deco wallpaper.
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const cx = col * 128 + (row % 2 ? 64 : 0);
      const cy = row * 96 + 96;
      for (let r = 20; r <= 60; r += 20) {
        g.beginPath();
        g.arc(cx, cy, r, Math.PI, 2 * Math.PI);
        g.stroke();
      }
      for (let i = 0; i <= 6; i++) {
        const a = Math.PI + (i / 6) * Math.PI;
        g.beginPath();
        g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * 60, cy + Math.sin(a) * 60);
        g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class SpireView implements StageView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 900);
  private figures: Figure[] = [];
  private cast = new THREE.Group();
  private hits: THREE.Mesh[] = [];
  private frames = new Map<RoomId, THREE.MeshStandardMaterial>();
  private labels = new Map<RoomId, HTMLDivElement>();
  private spinners: THREE.Object3D[] = [];
  private ship!: { group: THREE.Group; ring: THREE.Mesh };
  private beams: THREE.Mesh[] = [];
  private focus: RoomId | null = 'war';
  private hovered: RoomId | null = null;
  private camPos = new THREE.Vector3(0, 4, 40);
  private camLook = new THREE.Vector3(0, 4, 0);
  private ray = new THREE.Raycaster();
  /** Screen-space x (0..1) where the focused room should sit, leaving room for the side panel. */
  private anchor = 0.3;

  constructor(private canvas: HTMLCanvasElement, private onPick: (room: RoomId) => void) {
    this.build();
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('click', (e) => this.onClick(e));
  }

  /** Frames a room (with the panel open) or the whole tower (room null). */
  setFocus(room: RoomId | null, panelOpen: boolean): void {
    this.focus = room;
    this.anchor = panelOpen ? 0.3 : 0.5;
    for (const [id, el] of this.labels) el.classList.toggle('active', id === room);
  }

  /** Puts the cell's soldiers into the rooms. */
  populate(c: Campaign): void {
    for (const f of this.figures) f.root.removeFromParent();
    this.figures = [];
    this.cast.clear();
    const fit = c.soldiers.filter((s) => !s.injured);
    const hurt = c.soldiers.filter((s) => s.injured);
    const spots: [RoomId, number, number, string, number][] = [
      ['war', -1.4, 0.4, 'Idle', 0.6],
      ['war', 1.5, 0.3, 'Idle', -0.7],
      ['war', 3.6, -0.6, 'Interact', 2.6],
      ['research', -1.6, -0.9, 'Interact', Math.PI],
      ['armory', 1.2, -0.6, 'Use_Item', Math.PI],
      ['barracks', -1.8, 0.4, 'Sit_Chair_Idle', 0.5],
      ['barracks', 0.6, 0.6, 'Sit_Chair_Idle', -0.4],
      ['war', -4, 0, 'Idle', 0.3],
    ];
    const roster = [...fit, ...hurt];
    roster.slice(0, spots.length).forEach((s, i) => {
      const [room, x, z, clip, rot] = spots[i];
      const injured = !!s.injured;
      this.addFigure(buildTemplate(s), injured ? 'barracks' : room, injured ? 2 - i * 0.3 : x, injured ? -0.8 : z, injured ? 'Lie_Idle' : clip, rot);
    });
    c.recruits.slice(0, 3).forEach((r, i) => {
      const s: Soldier = newSoldier(`r${i}`, r.name, r.classId);
      this.addFigure(buildTemplate(s), 'recruits', 0.6 + i * 0.9, 0.5 - i * 0.2, 'Idle', -0.3 - i * 0.2);
    });
    // The quartermaster and the bartender keep the place running.
    this.addFigure({ ...buildTemplate(newSoldier('qm', 'QM', 'artificer')), color: 0x6a5a3a }, 'recruits', -1.9, -1.0, 'Idle', 0.3);
  }

  private addFigure(t: UnitTemplate, room: RoomId, x: number, z: number, clip: string, rot: number): void {
    const look = lookFor({ template: t });
    if (!look) return;
    const r = ROOMS.find((q) => q.id === room)!;
    const f = makeFigure(look);
    f.root.position.set(r.x + x, r.y, z);
    f.root.rotation.y = rot;
    f.root.scale.setScalar(1.25);
    f.idle = clip;
    void f.play(clip, { loop: true, fade: 0 });
    f.mixer.update(Math.random() * 3);
    if (clip === 'Sit_Chair_Idle') {
      const chair = new THREE.Group();
      chair.add(box(0.5, 0.42, 0.5, velvet(0x6a1e2a)));
      chair.add(box(0.5, 0.6, 0.08, velvet(0x5a1822), 0, 0.42, -0.24));
      chair.add(box(0.54, 0.04, 0.54, brass(), 0, 0.42, 0));
      chair.position.set(r.x + x, r.y, z);
      chair.rotation.y = rot;
      chair.translateZ(-0.12);
      this.cast.add(chair);
    }
    if (clip === 'Lie_Idle') {
      const cot = box(0.8, 0.35, 1.9, velvet(0xe6dcc8));
      cot.position.set(r.x + x, r.y, z);
      cot.rotation.y = rot;
      this.cast.add(cot);
      f.root.position.y += 0.35;
    }
    this.cast.add(f.root);
    this.figures.push(f);
  }

  // ------------------------------------------------------------ build

  private build(): void {
    const s = this.scene;
    s.background = new THREE.Color(0x0a0a1a);
    s.fog = new THREE.Fog(0x1a1230, 40, 170);
    s.add(sky(0x0b0d24, 0x8a3a3a, 0x1a0c18));
    s.add(skyline(new THREE.Vector3(0, 0, 0), 30, 140, 90, 13, [Math.PI * 1.05, Math.PI * 1.95]));
    const cl = clouds(30, 200, -18, 8);
    s.add(cl);
    for (let i = 0; i < 6; i++) {
      const b = searchlight(i % 2 ? 0xbfe8ff : 0xffe0b0);
      b.position.set(-60 + i * 24, -30, -30 - (i % 3) * 20);
      b.rotation.set(Math.PI + 0.2, 0, (i - 3) * 0.15);
      s.add(b);
      this.beams.push(b);
    }
    s.add(new THREE.HemisphereLight(0x6a7ab0, 0x2a140c, 0.45));
    const moon = new THREE.DirectionalLight(0xffd0a0, 1.1);
    moon.position.set(-18, 26, 22);
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    const sc = moon.shadow.camera;
    sc.left = sc.bottom = -16;
    sc.right = sc.top = 16;
    sc.far = 90;
    moon.shadow.bias = -0.0006;
    s.add(moon);

    // Tower shell: a tall shaft below, side walls, and a stepped crown above the War Room.
    const { map, glow } = facadeTextures(4);
    const facade = new THREE.MeshStandardMaterial({ map: map.clone(), emissiveMap: glow.clone(), emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.85 });
    for (const t of [facade.map!, facade.emissiveMap!]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 10);
    }
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(13.2, 60, D + 0.8), facade);
    shaft.position.set(0, -30 - 0.01, -0.2);
    s.add(shaft);
    const top = LEVEL * 3;
    for (const x of [-6.3, 6.3]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.6, top, D + 0.8), stoneLight());
      side.position.set(x, top / 2 - SLAB, -0.2);
      side.castShadow = side.receiveShadow = true;
      s.add(side);
      for (let i = 0; i < 3; i++) s.add(box(0.7, 0.12, 0.2, brass(), x, i * LEVEL - 0.1, D / 2 + 0.25));
      s.add(box(0.08, top, 0.08, brass(), x + (x < 0 ? 0.3 : -0.3), -SLAB, D / 2 + 0.22));
    }
    // Crown.
    let w = 13.2;
    let y = top - SLAB;
    for (let i = 0; i < 4; i++) {
      const h = i === 0 ? 0.9 : 0.8 - i * 0.12;
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, h, D + 0.8 - i * 0.5), stoneLight());
      step.position.set(0, y + h / 2, -0.2 - i * 0.25);
      step.castShadow = true;
      s.add(step);
      s.add(box(w + 0.1, 0.08, 0.1, brass(), 0, y + h - 0.04, D / 2 + 0.2 - i * 0.5));
      y += h;
      w *= 0.72;
    }
    const nameplate = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.75), new THREE.MeshBasicMaterial({ map: textTexture('THE NINTH SPIRE', '#f2d27a', 1024, 128), transparent: true }));
    nameplate.position.set(0, top - SLAB + 0.45, D / 2 + 0.22);
    s.add(nameplate);
    // Fins and the spire.
    for (const x of [-1.6, 1.6]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4, 0.9), brass());
      fin.position.set(x, y + 1.6, -1);
      s.add(fin);
    }
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.7, 6, 4), brass());
    spire.position.set(0, y + 3, -1);
    spire.rotation.y = Math.PI / 4;
    s.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), glowMat(PALETTE.crimson, 6));
    beacon.position.set(0, y + 6.1, -1);
    s.add(beacon);
    const beaconLight = new THREE.PointLight(0xff5040, 20, 12, 1.6);
    beaconLight.position.copy(beacon.position);
    s.add(beaconLight);

    for (const r of ROOMS) this.buildRoom(r);
    this.furnish();
    s.add(this.cast);

    // Docking arm and the cell's airship, moored off the Armory.
    const dock = new THREE.Group();
    dock.add(box(6, 0.25, 1.6, darkBrass(), 9.3, LEVEL - 0.25, 0.2));
    for (let i = 0; i < 4; i++) dock.add(box(0.08, 0.7, 0.08, brass(), 6.8 + i * 1.6, LEVEL, 0.95));
    dock.add(box(6, 0.06, 0.06, brass(), 9.3, LEVEL + 0.7, 0.95));
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.5, 8), brass());
    strut.position.set(9, LEVEL - 2.2, 0.2);
    strut.rotation.z = 0.7;
    dock.add(strut);
    const l = lamp(1.4);
    l.position.set(12, LEVEL, 0.9);
    dock.add(l);
    s.add(dock);
    const ship = airship();
    ship.group.scale.setScalar(1.25);
    ship.group.position.set(15.5, LEVEL + 0.8, -1.2);
    s.add(ship.group);
    this.ship = ship;

    // A few neighbouring towers close by for depth.
    for (const [x, z, h, ww] of [[-20, -14, 40, 6], [22, -22, 52, 7], [-34, -30, 60, 9], [34, -8, 30, 5]] as const) {
      const t = tower(Math.abs(x * 7 + z), h, ww);
      t.position.set(x, -h + 14, z);
      s.add(t);
    }
  }

  private buildRoom(r: RoomDef): void {
    const g = new THREE.Group();
    g.position.set(r.x, r.y, 0);
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTexture(r.id === 'war').clone(), roughness: 0.3, metalness: 0.25 });
    floorMat.map!.wrapS = floorMat.map!.wrapT = THREE.RepeatWrapping;
    floorMat.map!.repeat.set(r.w / 1.2, D / 1.2);
    const floor = box(r.w, SLAB, D, floorMat, 0, -SLAB, 0);
    g.add(floor);
    const paper = wallpaper(r.wall);
    paper.repeat.set(r.w / 2.2, H / 2.2);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(r.w, H), new THREE.MeshStandardMaterial({ map: paper, roughness: 0.8 }));
    back.position.set(0, H / 2, -D / 2);
    back.receiveShadow = true;
    g.add(back);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(D, H), new THREE.MeshStandardMaterial({ color: new THREE.Color(r.wall).multiplyScalar(0.8), roughness: 0.8, side: THREE.DoubleSide }));
      wall.rotation.y = (Math.PI / 2) * -side;
      wall.position.set((side * r.w) / 2, H / 2, 0);
      wall.receiveShadow = true;
      g.add(wall);
    }
    // Wainscot and a brass picture rail.
    g.add(box(r.w, 0.7, 0.05, panel(), 0, 0, -D / 2 + 0.03));
    g.add(box(r.w, 0.05, 0.08, brass(), 0, 0.7, -D / 2 + 0.05));
    g.add(box(r.w, 0.05, 0.08, brass(), 0, H - 0.25, -D / 2 + 0.05));
    // Pendant lamps.
    const lamps = Math.max(1, Math.round(r.w / 4));
    for (let i = 0; i < lamps; i++) {
      const x = ((i + 0.5) / lamps - 0.5) * r.w;
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 8, 1, true), brass());
      shade.position.set(x, H - 0.35, 0);
      g.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), glowMat(PALETTE.amber, 4));
      bulb.position.set(x, H - 0.45, 0);
      g.add(bulb);
      g.add(box(0.02, 0.3, 0.02, brass(), x, H - 0.3, 0));
      const light = new THREE.PointLight(r.light, 6, 7, 1.5);
      light.position.set(x, H - 0.6, 0.4);
      if (i === 0) {
        light.castShadow = true;
        light.shadow.mapSize.set(512, 512);
        light.shadow.bias = -0.002;
      }
      g.add(light);
    }
    // Brass frame around the open face; it glows when hovered.
    const frame = new THREE.MeshStandardMaterial({ color: PALETTE.brass, metalness: 0.9, roughness: 0.3, emissive: PALETTE.gold, emissiveIntensity: 0 });
    this.frames.set(r.id, frame);
    g.add(box(r.w, 0.1, 0.12, frame, 0, H - 0.05, D / 2));
    g.add(box(r.w, 0.08, 0.12, frame, 0, -0.04, D / 2));
    // Hit box over the opening.
    const hit = new THREE.Mesh(new THREE.BoxGeometry(r.w, H, D), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(0, H / 2, 0);
    hit.userData.room = r.id;
    g.add(hit);
    this.hits.push(hit);
    const el = document.createElement('div');
    el.className = 'room-tag';
    el.textContent = r.name;
    el.addEventListener('click', () => this.onPick(r.id));
    const tag = new CSS2DObject(el);
    tag.position.set(0, 0.2, D / 2);
    g.add(tag);
    this.labels.set(r.id, el);
    this.scene.add(g);
  }

  /** Room furniture, from primitives and the character packs' props. */
  private furnish(): void {
    const at = (id: RoomId, o: THREE.Object3D, x: number, y: number, z: number, rot = 0) => {
      const r = ROOMS.find((q) => q.id === id)!;
      o.position.set(r.x + x, r.y + y, z);
      o.rotation.y = rot;
      o.traverse((m) => ((m as THREE.Mesh).castShadow = true));
      this.scene.add(o);
      return o;
    };

    // War Room: a holo-table showing a spinning model of the city, and the mission board.
    const table = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.8, 24), darkBrass());
    base.position.y = 0.4;
    table.add(base);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 32), brass());
    top.position.y = 0.84;
    table.add(top);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(1.2, 40), new THREE.MeshBasicMaterial({ color: 0x2bb3a3, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending }));
    glass.rotation.x = -Math.PI / 2;
    glass.position.y = 0.89;
    table.add(glass);
    const holo = new THREE.Group();
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x5ff0dc, wireframe: true, transparent: true, opacity: 0.75 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 * 3.1;
      const rr = 0.2 + (i / 26) * 0.75;
      const h = 0.2 + Math.random() * 0.7;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), holoMat);
      b.position.set(Math.cos(a) * rr, 0.95 + h / 2, Math.sin(a) * rr);
      holo.add(b);
    }
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.2, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x2bb3a3, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false }));
    cone.position.y = 1.5;
    cone.rotation.x = Math.PI;
    table.add(holo, cone);
    this.spinners.push(holo);
    const holoLight = new THREE.PointLight(0x5ff0dc, 6, 5, 1.5);
    holoLight.position.y = 1.4;
    table.add(holoLight);
    at('war', table, 0, 0, 0);
    const board = new THREE.Group();
    board.add(box(3, 1.4, 0.06, darkBrass()));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), new THREE.MeshBasicMaterial({ map: textTexture('OPERATIONS', '#5ff0dc', 512, 96, 'Poiret One'), color: 0xffffff }));
    screen.position.set(0, 0.7, 0.04);
    board.add(screen);
    at('war', board, -3.6, 0.85, -D / 2 + 0.1);
    for (const x of [-5.2, 5.2]) {
      const p = new THREE.Group();
      p.add(box(0.5, 0.5, 0.5, darkBrass()));
      for (let i = 0; i < 3; i++) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), leaf());
        b.position.set((i - 1) * 0.15, 0.7 + i * 0.12, 0);
        p.add(b);
      }
      at('war', p, x, 0, -1.1);
    }
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), new THREE.MeshStandardMaterial({ color: 0x5a1822, roughness: 0.9, side: THREE.DoubleSide }));
    at('war', flag, 3.6, 1.3, -D / 2 + 0.12);
    const crest = new THREE.Mesh(new THREE.CircleGeometry(0.35, 4), glowMat(PALETTE.gold, 1.2));
    at('war', crest, 3.6, 1.45, -D / 2 + 0.14, 0);

    // Workshop: benches, glowing tubes, and a coil arcing away.
    const bench = box(2.2, 0.8, 0.8, darkBrass());
    at('research', bench, -1.4, 0, -1.2);
    for (let i = 0; i < 4; i++) {
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 12), glowMat(i % 2 ? 0x7fffb0 : 0xb08cff, 2.5));
      at('research', tube, -2.2 + i * 0.5, 1.1, -1.25);
    }
    const coil = new THREE.Group();
    coil.add(box(0.6, 0.3, 0.6, darkBrass()));
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 1.4, 12), brass());
    shaft.position.y = 1;
    coil.add(shaft);
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.1, 10, 24), brass());
    torus.rotation.x = Math.PI / 2;
    torus.position.y = 1.75;
    coil.add(torus);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), glowMat(0xb08cff, 6));
    spark.position.y = 1.75;
    coil.add(spark);
    const coilLight = new THREE.PointLight(0xb08cff, 6, 4, 1.5);
    coilLight.position.y = 1.8;
    coil.add(coilLight);
    at('research', coil, 1.8, 0, -0.6);
    this.spinners.push(torus);
    const shelf = box(1.6, 1.8, 0.4, darkBrass());
    at('research', shelf, 1.8, 0, -D / 2 + 0.3);
    for (let i = 0; i < 5; i++) {
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3, 0.26), velvet([0x6a1e2a, 0x1e4a6a, 0x2a5a3a][i % 3]));
      at('research', book, 1.3 + i * 0.2, 1.3, -D / 2 + 0.34);
    }

    // Armory: weapon racks with real props on them.
    const rack = (props: PropId[], x: number) => {
      const g = new THREE.Group();
      g.add(box(1.4, 1.7, 0.12, darkBrass()));
      g.add(box(1.5, 0.06, 0.2, brass(), 0, 1.7, 0));
      props.forEach((p, i) => {
        const m = makeProp(p);
        if (!m) return;
        m.scale.multiplyScalar(1.4);
        m.position.set(-0.45 + i * 0.45, 0.85, 0.12);
        m.rotation.set(0, 0, Math.PI);
        g.add(m);
      });
      at('armory', g, x, 0, -D / 2 + 0.15);
    };
    rack(['2H_Sword', '1H_Sword', '2H_Axe'], -1.8);
    rack(['2H_Crossbow', '1H_Crossbow', '2H_Staff'], 0);
    const shields = new THREE.Group();
    shields.add(box(1.2, 1.4, 0.1, darkBrass()));
    (['Badge_Shield', 'Round_Shield', 'Spike_Shield'] as PropId[]).forEach((p, i) => {
      const m = makeProp(p);
      if (!m) return;
      m.scale.multiplyScalar(1.3);
      m.position.set(-0.35 + i * 0.35, 0.7 + (i % 2) * 0.2, 0.12);
      shields.add(m);
    });
    at('armory', shields, 1.9, 0.1, -D / 2 + 0.15);
    const crate = box(0.8, 0.6, 0.6, new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 }));
    at('armory', crate, 2.2, 0, 0.6, 0.3);
    at('armory', box(0.6, 0.45, 0.5, new THREE.MeshStandardMaterial({ color: 0x4a2e1a, roughness: 0.8 })), 2.0, 0.6, 0.6, -0.2);

    // Barracks: bunks and lockers.
    for (const x of [-2.4, 1.6]) {
      const bunk = new THREE.Group();
      for (const y of [0.3, 1.3]) {
        bunk.add(box(1.9, 0.12, 0.8, darkBrass(), 0, y, 0));
        bunk.add(box(1.8, 0.14, 0.72, velvet(0x2a3a5a), 0, y + 0.12, 0));
      }
      for (const px of [-0.92, 0.92]) for (const pz of [-0.36, 0.36]) bunk.add(box(0.05, 1.6, 0.05, brass(), px, 0, pz));
      at('barracks', bunk, x, 0, -D / 2 + 0.5);
    }
    for (let i = 0; i < 3; i++) at('barracks', box(0.4, 1.6, 0.4, stone()), -0.6 + i * 0.45, 0, -D / 2 + 0.25);

    // Recruits: a noir lounge with a bar and a neon sign.
    const bar = new THREE.Group();
    bar.add(box(3.2, 1, 0.6, velvet(0x3a1018)));
    bar.add(box(3.3, 0.08, 0.7, brass(), 0, 1, 0));
    at('recruits', bar, -1.2, 0, -0.6);
    for (let i = 0; i < 3; i++) {
      const stool = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.7, 8), brass());
      pole.position.y = 0.35;
      stool.add(pole);
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.08, 16), velvet(0x8a1e2a));
      seat.position.y = 0.72;
      stool.add(seat);
      at('recruits', stool, -2.2 + i * 0.9, 0, 0.1);
    }
    for (let i = 0; i < 6; i++) {
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.32, 8), glowMat([0x7fffb0, 0xffb45a, 0xff7a8a][i % 3], 0.8));
      at('recruits', bottle, -2.4 + i * 0.3, 1.3, -D / 2 + 0.2);
    }
    at('recruits', box(2.6, 0.06, 0.3, brass()), -1.6, 1.12, -D / 2 + 0.2);
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: textTexture('Now Hiring', '#ff8aa8', 512, 128, 'Limelight'), transparent: true, color: 0xffffff }));
    at('recruits', neon, 1.4, 1.7, -D / 2 + 0.05);
    const neonLight = new THREE.PointLight(0xff6a8a, 4, 4, 1.5);
    at('recruits', neonLight, 1.4, 1.6, -D / 2 + 0.6);
  }

  // ------------------------------------------------------------ input

  private roomAt(e: PointerEvent | MouseEvent): RoomId | null {
    const rect = this.canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(p, this.camera);
    const hit = this.ray.intersectObjects(this.hits, false)[0];
    return (hit?.object.userData.room as RoomId) ?? null;
  }

  private onMove(e: PointerEvent): void {
    const r = this.roomAt(e);
    if (r === this.hovered) return;
    this.hovered = r;
    this.canvas.style.cursor = r ? 'pointer' : '';
    for (const [id, el] of this.labels) el.classList.toggle('hover', id === r);
  }

  private onClick(e: MouseEvent): void {
    const r = this.roomAt(e);
    if (r) this.onPick(r);
  }

  // ------------------------------------------------------------ frame

  update(dt: number, now: number): void {
    for (const f of this.figures) f.mixer.update(dt);
    for (const s of this.spinners) s.rotation.y += dt * 0.5;
    for (const [i, b] of this.beams.entries()) b.rotation.z = Math.sin(now * 0.2 + i) * 0.4;
    this.ship.group.position.y = LEVEL + 0.8 + Math.sin(now * 0.8) * 0.15;
    this.ship.group.rotation.z = Math.sin(now * 0.6) * 0.02;
    this.ship.ring.rotation.z += dt * 0.8;
    for (const [id, m] of this.frames) {
      const goal = id === this.hovered ? 1.2 : id === this.focus ? 0.5 : 0;
      m.emissiveIntensity += (goal - m.emissiveIntensity) * Math.min(1, dt * 8);
    }

    // Frame the focused room so it sits at `anchor` across the screen, or the whole tower.
    const r = this.focus ? ROOMS.find((q) => q.id === this.focus)! : null;
    const aspect = this.camera.aspect;
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    let look: THREE.Vector3;
    let dist: number;
    if (r) {
      const visibleW = this.anchor < 0.5 ? 0.38 : 0.7;
      dist = Math.max((r.w + 1.2) / (2 * tanH * aspect * visibleW), (H + 1.2) / (2 * tanH * 0.8));
      look = new THREE.Vector3(r.x, r.y + H / 2, 0);
    } else {
      dist = Math.max(30 / (2 * tanH * aspect), 22 / (2 * tanH));
      look = new THREE.Vector3(3, LEVEL * 1.6, 0);
    }
    // Shift the look point sideways so the subject lands at `anchor` on screen.
    const halfW = dist * tanH * aspect;
    const shift = (0.5 - this.anchor) * 2 * halfW;
    const sway = Math.sin(now * 0.15) * 0.4;
    const goalLook = look.clone().add(new THREE.Vector3(shift, 0, 0));
    const goalPos = goalLook.clone().add(new THREE.Vector3(sway, r ? 0.5 + dist * 0.04 : 2 + dist * 0.08, dist));
    const k = 1 - Math.exp(-dt * 2.5);
    this.camPos.lerp(goalPos, k);
    this.camLook.lerp(goalLook, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }
}

export function classColor(id: string): number {
  return CLASSES[id]?.color ?? PALETTE.gold;
}
