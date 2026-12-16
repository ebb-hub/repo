import * as THREE from 'three';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { environment, makeRenderer } from './deco';
import { Post } from './post';

export interface StageView {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  update(dt: number, now: number): void;
}

/**
 * The full-window 3D backdrop shared by the tower base and the airship flight.
 * The battle has its own renderer because it lives under a different HUD.
 */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  readonly labels: CSS2DRenderer;
  private post: Post | null = null;
  private view: StageView | null = null;
  private clock = new THREE.Clock();
  private raf = 0;

  constructor(readonly root: HTMLElement) {
    this.renderer = makeRenderer();
    this.renderer.domElement.className = 'stage';
    root.appendChild(this.renderer.domElement);
    this.labels = new CSS2DRenderer();
    this.labels.domElement.className = 'labels';
    root.appendChild(this.labels.domElement);
    window.addEventListener('resize', () => this.resize());
  }

  get envMap(): THREE.Texture {
    return environment(this.renderer);
  }

  show(view: StageView): void {
    this.view = view;
    this.labels.domElement.innerHTML = '';
    view.scene.environment = this.envMap;
    view.scene.environmentIntensity = 0.3;
    if (!this.post) this.post = new Post(this.renderer, view.scene, view.camera, 0.4);
    else this.post.setScene(view.scene, view.camera);
    this.root.style.display = '';
    this.resize();
    cancelAnimationFrame(this.raf);
    this.clock.getDelta();
    this.loop();
  }

  hide(): void {
    cancelAnimationFrame(this.raf);
    this.view = null;
    this.root.style.display = 'none';
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this.view) {
      this.view.camera.aspect = w / h;
      this.view.camera.updateProjectionMatrix();
    }
    this.post?.setSize(w, h);
    this.labels.setSize(w, h);
  }

  private loop = (): void => {
    const v = this.view;
    if (!v) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    v.update(dt, performance.now() / 1000);
    this.post!.render();
    this.labels.render(v.scene, v.camera);
  };
}
