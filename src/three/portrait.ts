import * as THREE from 'three';
import type { Mood } from '../data/story';
import { makeFigure, type Look } from './assets';

/**
 * Character portraits for story scenes, rendered from the same 3D figures the game uses.
 * One small offscreen renderer draws each (character, mood) once and caches the image.
 */

const W = 360;
const H = 480;
const POSE: Record<Mood, { clip: string; t: number }> = {
  neutral: { clip: 'Idle', t: 0.6 },
  happy: { clip: 'Cheer', t: 0.55 },
  angry: { clip: 'Idle_Combat', t: 0.4 },
};

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
const cache = new Map<string, string>();

function setup(): void {
  if (renderer) return;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xbfd0ff, 0x302030, 1.4));
  const key = new THREE.DirectionalLight(0xffe2b8, 2.6);
  key.position.set(1.2, 2, 2.4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x5fd8c8, 1.8);
  rim.position.set(-2, 1.4, -1.6);
  scene.add(rim);
  camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 20);
  // Framed from the knees up: the chibi heads carry most of the expression.
  camera.position.set(0.12, 0.62, 3.0);
  camera.lookAt(0, 0.5, 0);
}

/** Returns a PNG data URL of the character in the given mood, cached after the first call. */
export function portrait(id: string, look: Look, mood: Mood = 'neutral'): string {
  const k = `${id}:${mood}`;
  const hit = cache.get(k);
  if (hit) return hit;
  setup();
  const fig = makeFigure(look);
  const pose = POSE[mood];
  void fig.play(pose.clip, { loop: true, fade: 0 });
  fig.mixer.update(pose.t);
  fig.root.rotation.y = -0.25;
  scene!.add(fig.root);
  renderer!.render(scene!, camera!);
  const url = renderer!.domElement.toDataURL('image/png');
  scene!.remove(fig.root);
  fig.mixer.stopAllAction();
  cache.set(k, url);
  return url;
}
