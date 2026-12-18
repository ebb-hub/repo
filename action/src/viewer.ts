import * as THREE from 'three';
import { loadAssets, makeFigure } from '../../src/three/assets';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { makeRenderer } from '../../src/three/deco';
import { RONIN_LOOK } from './game/looks';
import { dressRonin, holsterGun } from './game/outfit';

/**
 * A turntable for the hero model: a plain studio backdrop, three lights, and the figure in its
 * combat idle. Drag to turn, scroll to zoom, number keys change the pose. Test hooks on window
 * let a headless browser step the clock and frame shots.
 */

const canvas = document.getElementById('view') as HTMLCanvasElement;
const renderer = makeRenderer(canvas);
renderer.toneMappingExposure = 1.1;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x5e5e60);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.5;
const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);

scene.add(new THREE.HemisphereLight(0xfff2e0, 0x3a3430, 1.6));
const key = new THREE.DirectionalLight(0xfff0dc, 3.2);
key.position.set(2, 3, 2.5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.left = key.shadow.camera.bottom = -1.5;
key.shadow.camera.right = key.shadow.camera.top = 1.5;
scene.add(key);
const rim = new THREE.DirectionalLight(0xffc89a, 2.2);
rim.position.set(-2, 2, -2.5);
scene.add(rim);
const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3e3e40, roughness: 0.95 }));
floor.receiveShadow = true;
scene.add(floor);

const POSES = ['Idle_Combat', 'Idle', 'Walking_A', 'Running_A', '2H_Melee_Attack_Slice', 'Dodge_Backward'];

let yaw = 0.5;
let pitch = 0.08;
let dist = 2.5;
let target = new THREE.Vector3(0, 0.52, 0);

function frame(): void {
  const w = canvas.clientWidth || innerWidth;
  const h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(target);
}

async function main(): Promise<void> {
  await loadAssets();
  const fig = makeFigure(RONIN_LOOK);
  const outfit = dressRonin(fig);
  scene.add(fig.root);
  let pose = 0;
  void fig.play(POSES[pose], { loop: true, fade: 0 });

  const step = (dt: number) => {
    fig.mixer.update(dt);
    outfit.update(dt);
    holsterGun(outfit);
  };
  let manual = false;
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!manual) {
      step(dt);
      frame();
      renderer.render(scene, camera);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => (drag = { x: e.clientX, y: e.clientY }));
  addEventListener('pointerup', () => (drag = null));
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    yaw -= (e.clientX - drag.x) * 0.01;
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag.y) * 0.005, -0.4, 1.2);
    drag = { x: e.clientX, y: e.clientY };
  });
  canvas.addEventListener('wheel', (e) => (dist = THREE.MathUtils.clamp(dist * (1 + e.deltaY * 0.001), 0.6, 6)));
  addEventListener('keydown', (e) => {
    const n = Number(e.key) - 1;
    if (n >= 0 && n < POSES.length) {
      pose = n;
      void fig.play(POSES[pose], { loop: true, fade: 0.15 });
    }
  });

  Object.assign(window, {
    viewer: {
      fig,
      camera,
      shot(o: { yaw: number; pitch?: number; dist?: number; y?: number; pose?: string; t?: number; move?: number; gun?: boolean; sheathed?: boolean; free?: boolean; at?: [number, number, number] }) {
        outfit.setSheathed(!!o.sheathed);
        // `free` drops the holds so the clip's own hands show, for checking grips.
        if (o.free) fig.holding = false;
        manual = true;
        fig.body.visible = floor.visible = !o.gun;
        yaw = o.yaw;
        pitch = o.pitch ?? 0.08;
        dist = o.dist ?? 2.5;
        target = o.at ? new THREE.Vector3(...o.at) : new THREE.Vector3(0, o.y ?? 0.52, 0);
        void fig.play(o.pose ?? 'Idle_Combat', { loop: true, fade: 0 });
        fig.root.position.set(0, 0, 0);
        // Step the clock; `move` slides the figure forward so the coat flares as it would in play.
        const n = Math.round((o.t ?? 1) * 60);
        for (let i = 0; i < n; i++) {
          if (o.move) fig.root.position.z += (o.move / 60);
          step(1 / 60);
        }
        if (o.move) fig.root.position.set(0, 0, 0);
        if (o.gun) {
          // A product shot: the revolver alone, life-size at the frame's centre.
          outfit.gun.position.set(-0.07, (o.y ?? 0.5) + 0.01, 0);
          outfit.gun.rotation.set(0, Math.PI / 2, 0);
        }
        frame();
        renderer.render(scene, camera);
      },
    },
  });
}

void main();
