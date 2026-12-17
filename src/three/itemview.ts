import * as THREE from 'three';
import type { ItemDef } from '../data/items';
import { buildTemplate, newSoldier } from '../game/soldier';
import { lookFor, makeFigure, propsForWeapon, type Figure } from './assets';
import { buildProp, type PropId } from './gear';

/**
 * A small turntable for looking at an item before buying it: weapons and shields on their own,
 * armour worn by a stand-in soldier. Drag to turn it; it spins slowly on its own otherwise.
 */
export class ItemView {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  private pivot = new THREE.Group();
  private figure: Figure | null = null;
  private clock = new THREE.Clock();
  private raf = 0;
  yaw = 0.6;
  private drag: number | null = null;
  idleSpin = true;

  constructor(private host: HTMLElement, item: ItemDef) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xfff2d8, 0x2a2238, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(2, 3, 2.5);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xd4af37, 1.6);
    rim.position.set(-2.5, 1.2, -2);
    this.scene.add(rim);
    this.scene.add(this.pivot);
    // A brass display plinth under the item.
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.7, 0.06, 40),
      new THREE.MeshStandardMaterial({ color: 0x2a2218, metalness: 0.6, roughness: 0.5 }),
    );
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.012, 6, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.3 }));
    ring.position.y = 0.03;
    const base = new THREE.Group();
    base.add(plinth, ring);

    const obj = this.build(item);
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    obj.position.sub(center);
    this.pivot.add(obj);
    const r = Math.max(size.x, size.y, size.z) / 2;
    base.position.y = -size.y / 2 - 0.05;
    base.scale.setScalar(Math.max(0.35, r * 0.75));
    this.scene.add(base);
    // Fit the item to the frame: far enough that its longest side fills about 85% of the view.
    const dist = (r / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) * 1.15 + r * 0.3;
    this.camera.position.set(0, r * 0.25, dist);
    this.camera.lookAt(0, -r * 0.05, 0);

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      this.drag = e.clientX;
      this.idleSpin = false;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (this.drag === null) return;
      this.yaw += (e.clientX - this.drag) * 0.012;
      this.drag = e.clientX;
    });
    el.addEventListener('pointerup', () => (this.drag = null));
    this.resize();
    this.loop();
    if (import.meta.env.DEV) (window as unknown as { __itemView: ItemView }).__itemView = this;
  }

  private build(item: ItemDef): THREE.Object3D {
    if (item.slot === 'armor') {
      const s = newSoldier('preview', 'Preview', item.category === 'light' ? 'rogue' : 'fighter');
      const t = { ...buildTemplate(s), armorCategory: item.category, shield: false, weapon: 'Unarmed' };
      const look = lookFor({ template: t, name: 'preview' });
      if (look) {
        const fig = makeFigure(look);
        fig.play(fig.idle, { loop: true });
        this.figure = fig;
        return fig.root;
      }
    }
    let id: PropId | null = null;
    if (item.slot === 'shield') id = /tower|wall|heavy/i.test(item.name) ? 'Rectangle_Shield' : /spike/i.test(item.name) ? 'Spike_Shield' : 'Round_Shield';
    else if (item.slot === 'weapon') id = propsForWeapon(item.name, [])[0] ?? null;
    else if (/potion|elixir|oil|draught/i.test(item.name)) id = 'Mug';
    else if (/scroll|tome|book/i.test(item.name)) id = 'Spellbook';
    else if (/bomb|grenade|flask|stone/i.test(item.name)) id = 'Throwable';
    else if (/wand|rod/i.test(item.name)) id = '1H_Wand';
    const g = new THREE.Group();
    if (!id) {
      // No model: a glowing dragonshard stands in.
      const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.25).scale(0.6, 1.3, 0.6), new THREE.MeshStandardMaterial({ color: 0x7fe0cf, emissive: 0x2a8a7a, metalness: 0.3, roughness: 0.2 }));
      g.add(shard);
      return g;
    }
    const prop = buildProp(id);
    // Blades lie along +X: stand them upright, point up. Guns lie along +Y already.
    // Bows bend toward the string: turn that bend into the picture so the curve shows.
    if (/bow$/.test(id)) prop.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.62, 'ZYX');
    else if (item.slot === 'weapon' && !/Crossbow|Pistol|Rifle/.test(id)) prop.rotation.z = Math.PI / 2 - 0.62;
    // Guns lean the same way, muzzle up.
    else if (item.slot === 'weapon') prop.rotation.set(-0.45, 0, -0.62);
    if (item.slot === 'shield') prop.rotation.x = -Math.PI / 2;
    g.add(prop);
    return g;
  }

  private resize(): void {
    const w = this.host.clientWidth || 360;
    const h = this.host.clientHeight || 300;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    if (this.idleSpin) this.yaw += dt * 0.5;
    this.pivot.rotation.y = this.yaw;
    this.figure?.mixer.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
    // Free the WebGL context now: browsers cap how many a page may hold.
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
