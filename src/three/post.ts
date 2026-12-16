import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { gfx } from './quality';

/** Bloom on the lamps, windows, and neon so the night city glows. */
export class Post {
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private pass: RenderPass;
  /** Low graphics skips the composer and draws straight to the screen. */
  private direct = !gfx().bloom;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera, strength = 0.55) {
    this.composer = new EffectComposer(renderer);
    this.pass = new RenderPass(scene, camera);
    this.composer.addPass(this.pass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), strength, 0.4, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  setScene(scene: THREE.Scene, camera: THREE.Camera): void {
    this.pass.scene = this.scene = scene;
    this.pass.camera = this.camera = camera;
  }

  setSize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
  }

  render(): void {
    if (this.direct) this.renderer.render(this.scene, this.camera);
    else this.composer.render();
  }
}
