import * as THREE from 'three';
import { FACTIONS } from '../data/enemies';
import { getMap } from '../game/mapgen';
import type { Mission } from '../game/campaign';
import { buildTemplate, type Soldier } from '../game/soldier';
import { lookFor, makeFigure, type Figure } from './assets';
import { streets } from './streets';
import { rain } from './themes3d';
import { airTraffic, airship, clouds, freeze, nightSky, searchlight, tower } from './deco';
import type { Stage, StageView } from './stage';

const DURATION = 6000;

/** The loading screen: the squad rides the cell's airship between the towers of Sharn. */
class TransitScene implements StageView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.1, 1200);
  private ship: ReturnType<typeof airship>;
  private figures: Figure[] = [];
  private beams: THREE.Mesh[] = [];
  private t = 0;
  private sun: THREE.DirectionalLight;
  private traffic: { group: THREE.Group; update(dt: number): void };
  private streets: { group: THREE.Group; update(dt: number): void };
  private rainFx: { mesh: THREE.LineSegments; update(time: number): void };

  constructor(squad: Soldier[]) {
    const s = this.scene;
    s.background = new THREE.Color(0x050a1e);
    s.fog = new THREE.Fog(0x0c1634, 40, 220);
    s.add(nightSky());
    this.traffic = airTraffic(new THREE.Vector3(60, 0, 0), 12, 100, 6, 30, 41);
    s.add(this.traffic.group);
    s.add(new THREE.HemisphereLight(0x8a9ac8, 0x3a1a10, 0.55));
    const sun = new THREE.DirectionalLight(0xc8d8ff, 1.5);
    sun.position.set(40, 30, 60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -8;
    sc.right = sc.top = 8;
    s.add(sun, sun.target);
    this.sun = sun;

    // A long avenue of towers on both sides of the flight path.
    let seed = 3;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const avenue = new THREE.Group();
    for (let i = 0; i < 90; i++) {
      const side = i % 2 ? 1 : -1;
      // Towers stand on the streets 60 below the flight path; their tops stay where they were.
      const top = (30 + r() * 80) * 0.2 + r() * 6;
      const h = top + 60;
      const w = 4 + r() * 8;
      const t = tower(i * 13 + 7, h, w);
      t.position.set(-60 + i * 4.5 + r() * 6, -60, side * (22 + r() * 70));
      avenue.add(t);
    }
    // Ninety towers become a few draw calls: one per facade style and trim.
    s.add(freeze(avenue, false));
    this.streets = streets(new THREE.Vector3(140, 0, 0), 640, -60, 120, 9);
    s.add(this.streets.group);
    this.rainFx = rain(new THREE.Vector3(0, -4, 0), 1800, [60, 30, 40]);
    s.add(this.rainFx.mesh);
    const cl = clouds(60, 260, -10, 12);
    cl.position.x = 100;
    s.add(cl);
    const high = clouds(30, 260, 22, 5);
    high.position.x = 100;
    s.add(high);
    for (let i = 0; i < 8; i++) {
      const b = searchlight(i % 2 ? 0xbfe8ff : 0xffe0b0);
      b.position.set(-20 + i * 40, -40, (i % 2 ? 1 : -1) * 40);
      b.rotation.set(Math.PI + 0.1, 0, 0.2);
      s.add(b);
      this.beams.push(b);
    }

    this.ship = airship();
    s.add(this.ship.group);
    // A ranger (or failing that a rogue) keeps watch from the crow's nest.
    const lookout = squad.slice(0, 6).findIndex((sol) => sol.classes[0]?.classId === 'ranger') >= 0
      ? squad.slice(0, 6).findIndex((sol) => sol.classes[0]?.classId === 'ranger')
      : squad.slice(0, 6).findIndex((sol) => sol.classes[0]?.classId === 'rogue');
    squad.slice(0, 6).forEach((sol, i) => {
      const look = lookFor({ template: buildTemplate(sol) });
      if (!look) return;
      const f = makeFigure(look);
      if (i === lookout) f.root.position.copy(this.ship.nest);
      else f.root.position.set(-2.1 + i * 0.62, this.ship.deckY, i % 2 ? 0.35 : -0.25);
      f.root.rotation.y = Math.PI / 2 + (i % 2 ? -0.5 : 0.4);
      f.root.scale.setScalar(0.85);
      this.ship.group.add(f.root);
      this.figures.push(f);
      if (i === 0) {
        f.idle = 'Idle_Combat';
        void f.play('Idle_Combat', { loop: true });
      }
    });
  }

  update(dt: number, now: number): void {
    this.t += dt;
    const x = this.t * 9;
    const g = this.ship.group;
    g.position.set(x, Math.sin(now * 0.9) * 0.3, 0);
    g.rotation.z = Math.sin(now * 0.7) * 0.03;
    g.rotation.x = Math.sin(now * 0.5) * 0.02;
    this.ship.ring.rotation.z += dt * 0.4;
    for (const f of this.figures) f.mixer.update(dt);
    this.traffic.update(dt);
    this.streets.update(dt);
    this.rainFx.update(now);
    this.rainFx.mesh.position.x = x;
    for (const [i, b] of this.beams.entries()) b.rotation.z = Math.sin(now * 0.3 + i) * 0.5;
    const sun = this.sun;
    sun.position.set(x + 40, 30, 60);
    sun.target.position.set(x, 0, 0);
    // A slow crane around the ship: from behind the stern to the bow.
    const k = Math.min(1, this.t / (DURATION / 1000));
    const a = -0.9 + k * 1.5;
    const d = 11 - k * 2.5;
    this.camera.position.set(x + Math.sin(a) * d - 1, 3.2 - k * 1.2, Math.cos(a) * d);
    this.camera.lookAt(x + 1, 0.6, 0);
  }
}

export function playTransit(stage: Stage, root: HTMLElement, mission: Mission, squad: Soldier[]): Promise<void> {
  const map = getMap(mission.mapId);
  const faction = FACTIONS[mission.faction];
  root.innerHTML = `
    <div class="transit-text">
      <div class="eyebrow">En route to ${map.location}</div>
      <h1>${mission.name}</h1>
      <div class="faction" style="color:${faction.color}">${faction.name}</div>
      <div class="transit-bar"><i></i></div>
      <div class="hint">Click to skip</div>
    </div>`;
  root.style.display = 'block';
  const bar = root.querySelector<HTMLElement>('.transit-bar i')!;
  const view = new TransitScene(squad);
  stage.show(view);
  return new Promise((resolve) => {
    const start = performance.now();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearInterval(timer);
      root.style.display = 'none';
      root.innerHTML = '';
      stage.hide();
      view.scene.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      resolve();
    };
    const timer = setInterval(() => {
      const k = (performance.now() - start) / DURATION;
      bar.style.width = `${Math.min(100, k * 100)}%`;
      if (k >= 1) finish();
    }, 50);
    root.addEventListener('click', finish, { once: true });
  });
}
