import * as THREE from 'three';
import { addOutlines } from './toon';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Unit } from '../game/types';

/**
 * Character models: KayKit Adventurers and Skeletons by Kay Lousberg (CC0).
 * Every model shares one rig, so animation clips from the Knight file drive all of them.
 */
export type ModelId = 'Knight' | 'Barbarian' | 'Mage' | 'Rogue' | 'Rogue_Hooded' | 'Skeleton_Minion' | 'Skeleton_Mage' | 'Skeleton_Rogue' | 'Skeleton_Warrior';
const MODEL_IDS: ModelId[] = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'Skeleton_Minion', 'Skeleton_Mage', 'Skeleton_Rogue', 'Skeleton_Warrior'];

/** Props that sit on a hand, head, or chest bone. Collected from every model so any figure can carry any of them. */
const PROPS = [
  '1H_Sword', '2H_Sword', '1H_Sword_Offhand', 'Badge_Shield', 'Round_Shield', 'Spike_Shield', 'Rectangle_Shield',
  '1H_Axe', '2H_Axe', '1H_Axe_Offhand', 'Barbarian_Round_Shield', 'Mug',
  'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff',
  'Knife', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Throwable',
] as const;
export type PropId = (typeof PROPS)[number];
/** Every bundled prop is hidden unless a figure asks for it; hats, helmets, and capes stay. */
const PROP_SET = new Set<string>(PROPS);

interface Loaded {
  scene: THREE.Group;
  height: number;
}

const models = new Map<ModelId, Loaded>();
const props = new Map<string, { mesh: THREE.Object3D; bone: string }>();
const clips = new Map<string, THREE.AnimationClip>();
let loading: Promise<void> | null = null;

/** Loads every model once. Safe to call repeatedly. */
export function loadAssets(onProgress?: (done: number, total: number) => void): Promise<void> {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  loading = Promise.all(
    MODEL_IDS.map(async (id) => {
      // Models ship as base64 GLB inside JSON so any static host (and the hosted play link) serves them.
      const res = await fetch(`./models/${id}.json`);
      if (!res.ok) throw new Error(`Could not load model ${id}`);
      const { glb } = (await res.json()) as { glb: string };
      const bytes = Uint8Array.from(atob(glb), (ch) => ch.charCodeAt(0));
      const gltf: GLTF = await loader.parseAsync(bytes.buffer, './models/');
      register(id, gltf);
      onProgress?.(++done, MODEL_IDS.length);
    }),
  ).then(() => undefined);
  return loading;
}

function register(id: ModelId, gltf: GLTF): void {
  const scene = gltf.scene;
  for (const clip of gltf.animations) if (!clips.has(clip.name)) clips.set(clip.name, clip);
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      // Bones can swing meshes outside their rest bounds; skip culling so limbs never pop.
      mesh.frustumCulled = false;
    }
    if (PROP_SET.has(o.name) && !props.has(o.name) && o.parent) props.set(o.name, { mesh: o, bone: o.parent.name });
  });
  const box = new THREE.Box3().setFromObject(scene);
  models.set(id, { scene, height: box.max.y - box.min.y });
}

export const TILE_HEIGHT = 0.92;

/** A loose copy of a prop (sword, shield, crossbow) for dressing a scene. */
export function makeProp(id: PropId): THREE.Object3D | null {
  const def = props.get(id);
  if (!def) return null;
  const m = def.mesh.clone();
  m.position.set(0, 0, 0);
  m.rotation.set(0, 0, 0);
  m.scale.setScalar(TILE_HEIGHT / (models.get('Knight')?.height ?? 1));
  return m;
}

export interface Figure {
  root: THREE.Group;
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  /** Plays a clip. Loops return immediately; one-shots resolve when done (or after `cutAt` of the clip). */
  play(name: string, opts?: { loop?: boolean; fade?: number; hold?: boolean; speed?: number; cutAt?: number }): Promise<void>;
  setOpacity(a: number): void;
  idle: string;
}

export interface Look {
  model: ModelId;
  props: PropId[];
  /** Strong colour for capes and cloaks. */
  cape?: number;
  /** Gentle tint across the whole figure. */
  tint?: number;
  tintAmount?: number;
  /** Hide hats or helmets for a cleaner silhouette. */
  hide?: string[];
  scale?: number;
  glow?: number;
}

/** Builds an animated figure from a look. The asset bundle must already be loaded. */
export function makeFigure(look: Look): Figure {
  const src = models.get(look.model);
  if (!src) throw new Error(`Model ${look.model} not loaded`);
  const body = cloneSkinned(src.scene);
  const scale = (TILE_HEIGHT / src.height) * (look.scale ?? 1);
  body.scale.setScalar(scale);
  const bones = new Map<string, THREE.Object3D>();
  const materials: THREE.MeshStandardMaterial[] = [];
  const hidden = new Set(look.hide ?? []);
  const remove: THREE.Object3D[] = [];
  body.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o);
    if (PROP_SET.has(o.name) || hidden.has(o.name)) remove.push(o);
  });
  for (const o of remove) o.removeFromParent();
  for (const p of look.props) {
    const def = props.get(p);
    const bone = def && bones.get(def.bone);
    if (def && bone) bone.add(def.mesh.clone());
  }
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const base = mesh.material as THREE.MeshStandardMaterial;
    const m = base.clone();
    const isCape = /Cape|Cloak|Hood/.test(mesh.name);
    if (isCape && look.cape !== undefined) m.color = new THREE.Color(look.cape).multiplyScalar(1.6);
    else if (look.tint !== undefined) m.color = new THREE.Color(0xffffff).lerp(new THREE.Color(look.tint), look.tintAmount ?? 0.35);
    if (/Eyes/.test(mesh.name) && look.glow !== undefined) {
      m.emissive = new THREE.Color(look.glow);
      m.emissiveIntensity = 3;
    }
    m.roughness = 0.75;
    mesh.material = m;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    materials.push(m);
  });
  const inks = addOutlines(body);
  const root = new THREE.Group();
  root.add(body);
  const mixer = new THREE.AnimationMixer(body);
  let current: THREE.AnimationAction | null = null;
  const fig: Figure = {
    root,
    body,
    mixer,
    idle: 'Idle',
    play(name, opts = {}) {
      const clip = clips.get(name) ?? clips.get('Idle')!;
      const action = mixer.clipAction(clip);
      action.reset();
      action.timeScale = opts.speed ?? 1;
      action.setLoop(opts.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = !opts.loop;
      const fade = opts.fade ?? 0.15;
      if (current && current !== action) action.crossFadeFrom(current, fade, false);
      action.play();
      current = action;
      if (opts.loop) return Promise.resolve();
      const ms = (clip.duration / (opts.speed ?? 1)) * 1000 * (opts.cutAt ?? 1);
      return new Promise((resolve) =>
        setTimeout(() => {
          if (!opts.hold && current === action) fig.play(fig.idle, { loop: true, fade: 0.2 });
          resolve();
        }, ms),
      );
    },
    setOpacity(a) {
      for (const ink of inks) ink.visible = a >= 1;
      for (const m of materials) {
        m.transparent = a < 1;
        m.opacity = a;
        m.depthWrite = a >= 1;
      }
    },
  };
  fig.play('Idle', { loop: true, fade: 0 });
  // Offset each figure's idle so a squad doesn't breathe in unison.
  mixer.update(Math.random() * 2);
  return fig;
}

// ------------------------------------------------------------ looks

const CLASS_LOOKS: Record<string, Omit<Look, 'cape'>> = {
  barbarian: { model: 'Barbarian', props: ['2H_Axe'] },
  bard: { model: 'Rogue', props: ['1H_Crossbow', 'Knife_Offhand'] },
  cleric: { model: 'Knight', props: ['1H_Wand', 'Badge_Shield'], hide: ['Knight_Helmet'] },
  druid: { model: 'Mage', props: ['2H_Staff'], hide: ['Mage_Hat'] },
  fighter: { model: 'Knight', props: ['2H_Crossbow'] },
  monk: { model: 'Rogue_Hooded', props: [] },
  paladin: { model: 'Knight', props: ['1H_Sword', 'Round_Shield'] },
  ranger: { model: 'Rogue_Hooded', props: ['2H_Crossbow'] },
  rogue: { model: 'Rogue_Hooded', props: ['1H_Crossbow', 'Knife_Offhand'] },
  sorcerer: { model: 'Mage', props: ['1H_Wand'] },
  warlock: { model: 'Mage', props: ['1H_Wand', 'Spellbook'], hide: ['Mage_Hat'] },
  wizard: { model: 'Mage', props: ['2H_Staff', 'Spellbook_open'] },
  artificer: { model: 'Rogue', props: ['2H_Crossbow'] },
  bloodhunter: { model: 'Barbarian', props: ['1H_Sword', '1H_Axe_Offhand'], hide: ['Barbarian_Hat'] },
};

const ENEMY_LOOKS: Record<string, Look> = {
  claw_trooper: { model: 'Rogue_Hooded', props: ['2H_Crossbow'], cape: 0x1f8a55, tint: 0x3a5a48, tintAmount: 0.45 },
  claw_necromancer: { model: 'Mage', props: ['2H_Staff'], cape: 0x16704a, tint: 0x2e4a3c, tintAmount: 0.55 },
  claw_knight: { model: 'Skeleton_Warrior', props: ['2H_Sword'], tint: 0x6a8a7a, tintAmount: 0.3, scale: 1.2, glow: 0x3ee08f },
  skeleton: { model: 'Skeleton_Minion', props: ['1H_Sword'], glow: 0x3ee08f },
  cultist: { model: 'Rogue_Hooded', props: ['1H_Crossbow'], cape: 0x6e2a8a, tint: 0x4a2a5e, tintAmount: 0.5 },
  cult_priest: { model: 'Skeleton_Mage', props: ['2H_Staff'], tint: 0x9a6ab8, tintAmount: 0.5, glow: 0xc56bff },
  dolgrim: { model: 'Barbarian', props: ['1H_Axe', '1H_Axe_Offhand'], tint: 0x8a5a4a, tintAmount: 0.6, scale: 1.12, hide: ['Barbarian_Hat'] },
  dolgaunt: { model: 'Skeleton_Rogue', props: ['Knife', 'Knife_Offhand'], tint: 0x5a7a9e, tintAmount: 0.6, scale: 1.1, glow: 0x8fd0ff },
  pf_zealot: { model: 'Knight', props: ['2H_Sword'], cape: 0xf2ede0, tint: 0xfff4d8, tintAmount: 0.3 },
  pf_archer: { model: 'Rogue', props: ['2H_Crossbow'], cape: 0xe8e0c8, tint: 0xfff0d0, tintAmount: 0.3 },
  pf_inquisitor: { model: 'Mage', props: ['1H_Wand', 'Spellbook'], cape: 0xffd9a0, tint: 0xfff4d8, tintAmount: 0.35 },
  aurum_guard: { model: 'Knight', props: ['2H_Crossbow'], cape: 0xc9a227, tint: 0xd9b85a, tintAmount: 0.35 },
  aurum_duelist: { model: 'Rogue', props: ['1H_Sword'], cape: 0xd4af37, tint: 0xd9b85a, tintAmount: 0.3 },
  aurum_mage: { model: 'Mage', props: ['1H_Wand'], cape: 0xe0c050, tint: 0xd9b85a, tintAmount: 0.35 },
};

/** Picks the model, props, and colours for a unit. Constructs return null and are built from primitives. */
export function lookFor(u: Pick<Unit, 'template'>): Look | null {
  const t = u.template;
  if (t.figure === 'construct') return null;
  if (t.team === 'player') {
    const base = CLASS_LOOKS[t.id] ?? CLASS_LOOKS.fighter;
    return { ...base, props: propsForWeapon(t.weapon, base.props), cape: t.color };
  }
  return ENEMY_LOOKS[t.id] ?? { model: 'Rogue_Hooded', props: ['1H_Crossbow'], cape: t.color };
}

/** Soldiers can swap weapons, so the prop in hand follows what they actually carry. */
function propsForWeapon(weapon: string, fallback: PropId[]): PropId[] {
  const w = weapon.toLowerCase();
  const off = fallback.filter((p) => /Shield|Offhand|Spellbook/.test(p));
  const main = (): PropId | null => {
    if (/unarmed|fist/.test(w)) return null;
    if (/crossbow|arbalest|longbow|bow|cannon/.test(w)) return /hand/.test(w) ? '1H_Crossbow' : '2H_Crossbow';
    if (/staff/.test(w)) return '2H_Staff';
    if (/wand|bolt|flame|blast|focus|orb|shard/.test(w)) return '1H_Wand';
    if (/great.?axe|glaive|halberd/.test(w)) return /axe/.test(w) ? '2H_Axe' : '2H_Sword';
    if (/axe/.test(w)) return '1H_Axe';
    if (/great.?sword/.test(w)) return '2H_Sword';
    if (/dagger|knife/.test(w)) return 'Knife';
    if (/sword|blade|rapier|scimitar/.test(w)) return '1H_Sword';
    return fallback.find((p) => !off.includes(p)) ?? null;
  };
  const m = main();
  const twoHanded = m === '2H_Crossbow' || m === '2H_Staff' || m === '2H_Sword' || m === '2H_Axe';
  return [...(m ? [m] : []), ...(twoHanded ? [] : off)];
}

/** The clip that best fits how a unit attacks. */
export function attackClip(u: Pick<Unit, 'template'>, melee: boolean): string {
  const w = u.template.weapon.toLowerCase();
  if (melee) {
    if (/unarmed|fist|tentacle|arms/.test(w)) return 'Unarmed_Melee_Attack_Punch_A';
    if (/great|glaive|2h|halberd/.test(w)) return '2H_Melee_Attack_Slice';
    if (/dagger|knife|rapier/.test(w)) return '1H_Melee_Attack_Stab';
    return '1H_Melee_Attack_Chop';
  }
  if (/staff|wand|bolt|flame|blast|focus|orb|shard|necrotic|silver/.test(w)) return 'Spellcast_Shoot';
  if (/hand/.test(w)) return '1H_Ranged_Shoot';
  return '2H_Ranged_Shoot';
}

export function isCaster(u: Pick<Unit, 'template'>): boolean {
  return attackClip(u, false) === 'Spellcast_Shoot';
}
