import * as THREE from 'three';
import { makeHolds, type HoldCustom } from './holds';
import { addOutlines } from './toon';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { Unit } from '../game/types';

import { CLASSES } from '../data/classes';
import { HATS, buildBadge, buildGear, buildProp, propMount, PROPS, type GearId, type PropId } from './gear';
import { RACES } from '../data/races';

export type { PropId } from './gear';

/**
 * Character models by Quaternius (CC0): Universal Base Characters for heads, Modular Character
 * Outfits (Fantasy) for bodies, and the Universal Animation Library 1 and 2 for motion.
 * Each body file carries both outfits, every hairstyle, and a head, all on one skeleton;
 * a figure shows only the pieces its look asks for. Weapons and armour are modelled in gear.ts.
 */
const FILES = ['hero_m', 'hero_f', 'anims_ual1', 'anims_ual2'] as const;
export type Sex = 'm' | 'f';

interface Loaded {
  scene: THREE.Group;
  height: number;
}

const bodies = new Map<Sex, Loaded>();
const clips = new Map<string, THREE.AnimationClip>();
let loading: Promise<void> | null = null;

/** Older clip names the rest of the game asks for, mapped onto the library's clips. */
const CLIP_ALIAS: Record<string, string> = {
  '1H_Ranged_Shoot': 'Ranged_Shoot',
  '2H_Ranged_Shoot': 'Ranged_Shoot',
};

/** Loads every model once. Safe to call repeatedly. */
export function loadAssets(onProgress?: (done: number, total: number) => void): Promise<void> {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  loading = Promise.all(
    FILES.map(async (id) => {
      // Models ship as base64 GLB inside JSON so any static host (and the hosted play link) serves them.
      const res = await fetch(`./models/${id}.json`);
      if (!res.ok) throw new Error(`Could not load model ${id}`);
      const { glb } = (await res.json()) as { glb: string };
      const bytes = Uint8Array.from(atob(glb), (ch) => ch.charCodeAt(0));
      const gltf: GLTF = await loader.parseAsync(bytes.buffer, './models/');
      register(id, gltf);
      onProgress?.(++done, FILES.length);
    }),
  ).then(() => undefined);
  return loading;
}

function register(id: (typeof FILES)[number], gltf: GLTF): void {
  for (const clip of gltf.animations) if (!clips.has(clip.name)) clips.set(clip.name, clip);
  if (!id.startsWith('hero_')) return;
  const scene = gltf.scene;
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = false;
      // Bones can swing meshes outside their rest bounds; skip culling so limbs never pop.
      mesh.frustumCulled = false;
    }
  });
  bodies.set(id === 'hero_m' ? 'm' : 'f', { scene, height: id === 'hero_m' ? 1.86 : 1.8 });
}

export const TILE_HEIGHT = 1.0;
/** Share of a figure's own albedo it emits, so dark cloth still reads at night. */
const SELF_LIGHT = 0.28;
/** Real-world metres to scene units for loose props. */
const PROP_SCALE = TILE_HEIGHT / 1.8;

/** A loose copy of a prop (sword, shield, crossbow) for dressing a scene. */
export function makeProp(id: PropId): THREE.Object3D | null {
  if (!(PROPS as readonly string[]).includes(id)) return null;
  const m = buildProp(id);
  m.scale.setScalar(PROP_SCALE);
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
  /** Set false to let clips drive the arms freely (a weapon sheathed, say). Defaults to true. */
  holding?: boolean;
}

export type Outfit = 'ranger' | 'peasant';
/** Optional pieces of the ranger outfit. */
export type Piece = 'hood' | 'pauldron' | 'bracers' | 'belts';

export interface Look {
  outfit: Outfit;
  /** Ranger pieces to wear (the peasant outfit has none). Defaults to bracers and belts. */
  pieces?: Piece[];
  /** Rigid armour: helmets, breastplates, masks. */
  gear?: GearId[];
  props: PropId[];
  /** Main cloth colour: replaces the outfit's green (ranger) or undyed linen (peasant). */
  cape?: number;
  /** Leather colour. */
  leather?: number;
  /** Gentle tint across the whole figure. */
  tint?: number;
  tintAmount?: number;
  /** Plate colour for armour pieces. */
  plate?: number;
  scale?: number;
  /** Eye glow (undead, aberrations, warforged). */
  glow?: number;
  sex?: Sex;
  /** A hairstyle mesh name, or 'none'. Picked from the seed when left out. */
  hair?: string;
  hairColor?: number;
  /** Skin colour multiplier. */
  skin?: number;
  /** Hides the head for helmets that replace it (warforged). */
  noHead?: boolean;
  /** Makes cloth and leather read as metal (warforged plating). */
  metal?: boolean;
  /** Stable appearance for a soldier: sex, hair, and skin come from this. */
  seed?: string;
  /** Clip to idle in, instead of the default. */
  idle?: string;
  /** Subclass marker: index of the soldier's subclass within their class (see buildBadge). */
  badge?: number;
  /** A figure's own resting pose for a prop, or grip for the second hand (body space; see holds.ts). */
  holds?: Partial<Record<PropId, HoldCustom>>;
}

const HAIR: Record<Sex, string[]> = { m: ['Hair_Beard', 'Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Long'], f: ['Hair_Long', 'Hair_Buns', 'Hair_BuzzedFemale', 'Hair_SimpleParted'] };
const HAIR_COLORS = [0x2a1b12, 0x4a2e1a, 0x6e4a2a, 0x1a1414, 0xa8743c, 0xc9b28a, 0x8a3a1e, 0x9a9a9a];
/** Styles short enough to sit under a hood. */
const SHORT_HAIR = new Set(['Hair_Beard', 'Hair_Buzzed', 'Hair_BuzzedFemale']);
const SKIN_TONES = [0xffffff, 0xf2d8c4, 0xe0b898, 0xc08a66, 0x9a6648, 0x6e4632];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Fills in sex, hair, and skin from the seed for anything the look leaves open. */
function resolve(look: Look): Required<Pick<Look, 'sex' | 'hair' | 'hairColor' | 'skin'>> {
  const h = hash(look.seed ?? `${look.outfit}${look.cape ?? 0}${look.props.join()}`);
  const sex: Sex = look.sex ?? (h & 1 ? 'f' : 'm');
  return {
    sex,
    hair: look.hair ?? HAIR[sex][(h >>> 3) % HAIR[sex].length],
    hairColor: look.hairColor ?? HAIR_COLORS[(h >>> 7) % HAIR_COLORS.length],
    skin: look.skin ?? SKIN_TONES[(h >>> 11) % SKIN_TONES.length],
  };
}

/**
 * Recolours an outfit texture in the shader: the ranger's green (or the peasant's undyed linen)
 * becomes the look's cloth colour, brown leather takes the leather colour, and shading is kept.
 */
function dye(m: THREE.MeshStandardMaterial, mode: 0 | 1 | -1, cloth: THREE.Color | null, leatherCol: THREE.Color | null): void {
  const uniforms = {
    uCloth: { value: cloth ?? new THREE.Color(1, 1, 1) },
    uClothAmt: { value: cloth ? 1 : 0 },
    uLeather: { value: leatherCol ?? new THREE.Color(1, 1, 1) },
    uLeatherAmt: { value: leatherCol ? 0.85 : 0 },
    uMode: { value: Math.max(0, mode) },
    uDye: { value: mode >= 0 ? 1 : 0 },
    uSelf: { value: SELF_LIGHT },
  };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uCloth; uniform float uClothAmt; uniform vec3 uLeather; uniform float uLeatherAmt; uniform float uMode; uniform float uDye; uniform float uSelf;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
        if (uDye > 0.5) {
          vec3 c = diffuseColor.rgb;
          float hi = max(c.r, max(c.g, c.b));
          float lo = min(c.r, min(c.g, c.b));
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float sat = (hi - lo) / max(hi, 1e-4);
          float green = smoothstep(0.06, 0.22, (c.g - max(c.r, c.b)) / max(c.g, 1e-4));
          float linen = smoothstep(0.18, 0.35, lum) * (1.0 - smoothstep(0.25, 0.5, sat));
          float clothMask = mix(green, linen, uMode);
          float brown = (1.0 - clothMask) * smoothstep(0.01, 0.06, c.r - c.b) * (1.0 - smoothstep(0.5, 0.7, lum));
          float k = sqrt(lum) * 1.25;
          diffuseColor.rgb = mix(c, uCloth * k * k, clothMask * uClothAmt);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLeather * k * k * 1.4, brown * uLeatherAmt);
        }`,
      )
      // Night scenes are dim and these textures are true-to-life dark: a little self-light from the
      // (dyed) albedo keeps every figure readable from the tactical camera.
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uSelf;');
  };
  m.customProgramCacheKey = () => 'figure';
}

/** Builds an animated figure from a look. The asset bundle must already be loaded. */
export function makeFigure(look: Look): Figure {
  const who = resolve(look);
  const src = bodies.get(who.sex);
  if (!src) throw new Error(`Body ${who.sex} not loaded`);
  const body = cloneSkinned(src.scene);
  const scale = (TILE_HEIGHT / src.height) * (look.scale ?? 1);
  body.scale.setScalar(scale);
  const bones = new Map<string, THREE.Object3D>();
  const materials: THREE.MeshStandardMaterial[] = [];
  const pieces = new Set<Piece>(look.pieces ?? ['bracers', 'belts']);
  const wearsHelm = look.gear?.some((g) => g === 'helm' || g === 'warforged') ?? false;
  const hatted = look.gear?.some((g) => HATS.has(g)) ?? false;
  const hooded = (look.outfit === 'ranger' && pieces.has('hood') && !wearsHelm) || hatted;
  const show = (name: string): boolean => {
    if (/^Hair_/.test(name)) return name.startsWith(who.hair) && !look.noHead && !wearsHelm && !(hooded && !SHORT_HAIR.has(who.hair));
    if (/^Eyebrows/.test(name)) return !look.noHead;
    if (/^(Head|Eyes)/.test(name)) return !look.noHead;
    if (/Peasant/.test(name)) return look.outfit === 'peasant';
    if (!/Ranger/.test(name)) return false;
    if (look.outfit !== 'ranger') return false;
    if (/Hood/.test(name)) return pieces.has('hood') && !wearsHelm && !hatted;
    if (/Pauldron/.test(name)) return pieces.has('pauldron');
    if (/Bracer/.test(name)) return pieces.has('bracers');
    if (/Belt/.test(name)) return pieces.has('belts');
    return true;
  };
  const remove: THREE.Object3D[] = [];
  body.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones.set(o.name, o);
    else if ((o as THREE.Mesh).isMesh && !show(o.name)) remove.push(o);
  });
  for (const o of remove) o.removeFromParent();
  const tint = look.tint !== undefined ? new THREE.Color(0xffffff).lerp(new THREE.Color(look.tint), look.tintAmount ?? 0.35) : null;
  const cloth = look.cape !== undefined ? new THREE.Color(look.cape) : null;
  const leatherCol = look.leather !== undefined ? new THREE.Color(look.leather) : null;
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const base = mesh.material as THREE.MeshStandardMaterial;
    const m = base.clone();
    const n = mesh.name;
    dye(m, -1, null, null);
    if (/^Hair_|^Eyebrows/.test(n)) m.color = new THREE.Color(who.hairColor).multiplyScalar(1.6);
    else if (/^Eyes/.test(n)) {
      if (look.glow !== undefined) {
        m.emissive = new THREE.Color(look.glow);
        m.emissiveIntensity = 3;
      }
    } else if (/Regular|Superhero/.test(base.name)) {
      // Skin: the head and the bare parts of each outfit's arms.
      m.color = new THREE.Color(who.skin);
    } else {
      dye(m, look.outfit === 'peasant' ? 1 : 0, cloth, leatherCol);
      if (look.metal) {
        m.metalness = 0.75;
        m.roughness = 0.4;
      }
    }
    if (tint) m.color.multiply(tint);
    mesh.material = m;
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    materials.push(m);
  });
  // Rigid armour and weapons ride bones, at real-world scale under the figure's scale.
  const attach = (bone: string, obj: THREE.Object3D) => bones.get(bone)?.add(obj);
  for (const g of look.gear ?? []) {
    const { bone, mesh } = buildGear(g, look.plate ?? 0xb9bec6, look.glow ?? 0x6fd8ff);
    attach(bone, mesh);
  }
  if (look.badge !== undefined) {
    const { bone, mesh } = buildBadge(look.badge);
    attach(bone, mesh);
  }
  const held: { id: PropId; obj: THREE.Object3D }[] = [];
  for (const p of look.props) {
    const mount = propMount(p);
    const obj = buildProp(p);
    obj.position.set(...mount.pos);
    obj.rotation.set(...mount.rot);
    attach(mount.bone, obj);
    held.push({ id: p, obj });
  }
  body.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || materials.includes(mesh.material as THREE.MeshStandardMaterial)) return;
    // Prop and gear materials are shared; clone so fading one figure leaves the rest alone.
    const m = (mesh.material as THREE.MeshStandardMaterial).clone();
    if (tint) m.color.multiply(tint);
    mesh.material = m;
    mesh.castShadow = true;
    materials.push(m);
  });
  const inks = addOutlines(body);
  const root = new THREE.Group();
  root.add(body);
  const mixer = new THREE.AnimationMixer(body);
  let current: THREE.AnimationAction | null = null;
  // Weapon holds run after the clip has posed the body, on every update, wherever it is called from.
  const holds = makeHolds(body, bones, held, look.holds);
  if (holds) {
    const update = mixer.update.bind(mixer);
    mixer.update = (dt: number) => {
      update(dt);
      if (fig.holding !== false) holds.apply(current?.getClip().name ?? 'Idle', dt);
      return mixer;
    };
  }
  const fig: Figure = {
    root,
    body,
    mixer,
    idle: look.idle ?? 'Idle',
    play(name, opts = {}) {
      const clip = clips.get(CLIP_ALIAS[name] ?? name) ?? clips.get('Idle')!;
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
  fig.play(fig.idle, { loop: true, fade: 0 });
  // Offset each figure's idle so a squad doesn't breathe in unison.
  mixer.update(Math.random() * 2);
  return fig;
}

// ------------------------------------------------------------ looks

/*
 * Looks lean on the setting's art direction: Sharn's inquisitives in long coats and dyed leathers,
 * Karrnath's dead in black plate and green, the Pure Flame in white and gold, the Aurum in gilt
 * over black, and the cults of Khyber in violet hoods. Armour drawn on soldiers follows what they wear.
 */
type ClassLook = Omit<Look, 'cape' | 'seed'>;
const CLASS_LOOKS: Record<string, ClassLook> = {
  barbarian: { outfit: 'ranger', pieces: ['bracers', 'belts'], gear: ['fur'], props: ['2H_Axe'], leather: 0x3a2214 },
  bard: { outfit: 'peasant', gear: ['wide_hat'], props: ['1H_Crossbow', 'Knife_Offhand'], leather: 0x4a2a1a },
  cleric: { outfit: 'ranger', pieces: ['pauldron', 'belts'], gear: ['halo'], props: ['Mace', 'Badge_Shield'] },
  druid: { outfit: 'ranger', pieces: ['bracers'], gear: ['antlers'], props: ['2H_Staff'], leather: 0x4a3a22 },
  fighter: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm'], props: ['2H_Crossbow'] },
  monk: { outfit: 'peasant', gear: ['kasa'], props: [], leather: 0x3a2a1a },
  paladin: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'plume'], props: ['1H_Sword', 'Round_Shield'], plate: 0xd8d2c0 },
  ranger: { outfit: 'ranger', pieces: ['hood', 'pauldron', 'bracers', 'belts'], gear: ['quiver'], props: ['Longbow'] },
  rogue: { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], gear: ['bandana'], props: ['1H_Crossbow', '1H_Crossbow_Offhand'], leather: 0x1e1a1a },
  sorcerer: { outfit: 'peasant', gear: ['orbs'], props: ['1H_Wand'], glow: 0xff8a3a },
  warlock: { outfit: 'ranger', pieces: ['hood', 'belts'], gear: ['pact_eye'], props: ['1H_Wand', 'Spellbook'], leather: 0x1e1a1a },
  wizard: { outfit: 'peasant', gear: ['wizard_hat'], props: ['2H_Staff', 'Spellbook_open'] },
  artificer: { outfit: 'ranger', pieces: ['bracers', 'belts'], gear: ['goggles'], props: ['2H_Crossbow'], leather: 0x5a3a1e },
};

/** Subclasses with a look of their own replace the class's head gear. */
const SUBCLASS_GEAR: Record<string, { drop: GearId[]; add: GearId[] }> = {
};

const CORPSE = 0x9aa494;
const ENEMY_LOOKS: Record<string, Look> = {
  claw_trooper: { outfit: 'ranger', pieces: ['hood', 'pauldron', 'bracers', 'belts'], gear: ['mask'], plate: 0x3a4440, glow: 0x3ee08f, props: ['2H_Crossbow'], cape: 0x1f6b45, leather: 0x1a1a1a },
  claw_necromancer: { outfit: 'peasant', gear: ['circlet'], glow: 0x3ee08f, props: ['2H_Staff'], cape: 0x174a32, leather: 0x141414, skin: 0xd8dcd0 },
  claw_knight: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'cuirass', 'mantle'], plate: 0x30363a, props: ['2H_Sword'], cape: 0x1f6b45, leather: 0x141414, skin: CORPSE, glow: 0x3ee08f, scale: 1.12, sex: 'm' },
  skeleton: { outfit: 'peasant', props: ['1H_Sword'], cape: 0x5a5a4a, leather: 0x2a2620, skin: CORPSE, glow: 0x3ee08f, hair: 'none', idle: 'Zombie_Idle', tint: 0x9aa090, tintAmount: 0.4 },
  cultist: { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], props: ['1H_Crossbow'], cape: 0x4a1a5e, leather: 0x1e1622, tint: 0xd8c8e8, tintAmount: 0.2 },
  cult_priest: { outfit: 'peasant', gear: ['mask'], plate: 0x2a2030, props: ['2H_Staff'], cape: 0x5e1a7a, leather: 0x1a1220, glow: 0xc56bff },
  dolgrim: { outfit: 'ranger', pieces: ['bracers', 'belts'], props: ['1H_Axe', '1H_Axe_Offhand'], cape: 0x4a3226, leather: 0x2a1a12, skin: 0x9a6a5a, glow: 0xff8a3a, hair: 'none', scale: 1.12, sex: 'm' },
  dolgaunt: { outfit: 'peasant', props: ['Knife', 'Knife_Offhand'], cape: 0x2a3446, leather: 0x161a22, skin: 0x7a8aa8, glow: 0x8fd0ff, hair: 'none', scale: 1.1, idle: 'Zombie_Idle' },
  pf_zealot: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['cuirass'], plate: 0xe8e2d4, props: ['2H_Sword'], cape: 0xf2ede0, leather: 0x8a5a2a },
  pf_archer: { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], props: ['Longbow'], cape: 0xeae2cc, leather: 0x8a5a2a },
  pf_inquisitor: { outfit: 'peasant', gear: ['mask'], plate: 0xe0c47a, glow: 0xffb347, props: ['1H_Wand', 'Spellbook'], cape: 0xf2ede0, leather: 0x6a3a1a },
  aurum_guard: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'cuirass'], plate: 0xc9a227, props: ['2H_Crossbow'], cape: 0x1c1a18, leather: 0x1a1612 },
  aurum_duelist: { outfit: 'ranger', pieces: ['belts', 'bracers'], gear: ['mantle'], plate: 0xc9a227, props: ['Rapier'], cape: 0x1c1a18, leather: 0x6a4a1a },
  aurum_mage: { outfit: 'peasant', gear: ['circlet'], glow: 0xffd166, props: ['1H_Wand'], cape: 0x2a2418, leather: 0x1a1612, tint: 0xfff0c8, tintAmount: 0.2 },
  // Emerald Claw
  claw_ghoul: { outfit: 'peasant', props: ['Knife', 'Knife_Offhand'], cape: 0x3a4436, leather: 0x1e221c, skin: 0x8a9a80, glow: 0x9aff6a, hair: 'none', idle: 'Zombie_Idle', tint: 0x9ab08a, tintAmount: 0.35 },
  claw_deadeye: { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], gear: ['goggles'], plate: 0x3a4440, props: ['Rifle'], cape: 0x174a32, leather: 0x161816, idle: 'Idle_Pistol' },
  claw_vampire: { outfit: 'peasant', gear: ['mantle'], plate: 0x3a1a22, props: ['Knife', 'Knife_Offhand'], cape: 0x4a1020, leather: 0x0e0a0c, skin: 0xe8e4ec, glow: 0xff3a4a, sex: 'm' },
  claw_bone_knight: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'cuirass', 'mantle', 'horns'], plate: 0xd8d0b8, props: ['2H_Sword'], cape: 0x1f6b45, leather: 0x141414, skin: CORPSE, glow: 0x3ee08f, scale: 1.25, sex: 'm' },
  // Cults of the Dragon Below
  cult_thrall: { outfit: 'peasant', hair: 'none', props: ['1H_Axe'], cape: 0x3a3046, leather: 0x1a1620, skin: 0xb8a8b0, glow: 0xc56bff, idle: 'Zombie_Idle' },
  symbiont_warrior: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['cuirass'], plate: 0x6a3a5e, props: ['1H_Crossbow'], cape: 0x3a1a3e, leather: 0x4a2a3a, glow: 0xff6ad0, idle: 'Idle_Pistol' },
  gibbering_mouther: { outfit: 'peasant', props: [], cape: 0x8a5a6a, leather: 0x6a3a4a, skin: 0xc88a9a, glow: 0xffe06a, hair: 'none', scale: 1.3, idle: 'Zombie_Idle', tint: 0xd89aaa, tintAmount: 0.5 },
  daelkyr_halfblood: { outfit: 'peasant', gear: ['horns', 'circlet'], plate: 0x4a1a6a, glow: 0xd07aff, props: ['2H_Staff'], cape: 0x5e1a7a, leather: 0x1a1220, skin: 0x9a8ab8, scale: 1.18, hair: 'none' },
  // The Pure Flame
  pf_acolyte: { outfit: 'peasant', gear: ['halo'], glow: 0xffd27a, props: ['1H_Wand'], cape: 0xf2ede0, leather: 0x8a5a2a },
  pf_crusader: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'cuirass', 'plume'], plate: 0xe8e2d4, props: ['Mace', 'Rectangle_Shield'], cape: 0xf2ede0, leather: 0x8a5a2a, scale: 1.08 },
  pf_exorcist: { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], gear: ['wide_hat'], props: ['2H_Crossbow'], cape: 0xd8c8a0, leather: 0x5a3a1a, idle: 'Idle_Pistol' },
  pf_avenger: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['helm', 'cuirass', 'mantle', 'halo'], plate: 0xffe0a0, glow: 0xffb347, props: ['2H_Sword'], cape: 0xfff4e0, leather: 0x8a5a2a, scale: 1.22, sex: 'm' },
  // The Aurum
  aurum_thug: { outfit: 'ranger', pieces: ['bracers', 'belts'], gear: ['bandana'], props: ['Mace'], cape: 0x3a3226, leather: 0x2a2018 },
  aurum_assassin: { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], gear: ['mask'], plate: 0x1a1612, props: ['1H_Crossbow', 'Knife_Offhand'], cape: 0x141210, leather: 0x0e0c0a, idle: 'Idle_Pistol' },
  bone_colossus: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['mask', 'cuirass', 'mantle', 'horns'], plate: 0xd8d0b8, props: ['Warhammer'], cape: 0x2a3a2a, leather: 0x1a1a14, skin: CORPSE, glow: 0x3ee08f, hair: 'none', idle: 'Zombie_Idle', tint: 0xc8c0a0, tintAmount: 0.45, scale: 2.1, sex: 'm' },
  warforged_titan: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['warforged', 'cuirass', 'mantle'], noHead: true, metal: true, plate: 0x8a6a3a, leather: 0x6a4a2a, glow: 0xffb347, props: ['Warhammer'], cape: 0x3a2a14, scale: 2.2, sex: 'm' },
  aurum_bodyguard: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['warforged', 'cuirass'], noHead: true, metal: true, plate: 0xa8783a, leather: 0xa8783a, glow: 0x6fd8ff, props: [], cape: 0x1c1a18, scale: 1.15 },
  aurum_archmage: { outfit: 'peasant', gear: ['circlet', 'mantle'], plate: 0xc9a227, glow: 0xffd166, props: ['2H_Staff'], cape: 0x1c1a18, leather: 0x6a4a1a, scale: 1.15, tint: 0xfff0c8, tintAmount: 0.15 },
};

/** Picks the body, outfit, gear, and colours for a unit. Constructs return null and are built from primitives. */
export function lookFor(u: Pick<Unit, 'template'> & { name?: string; soldierId?: string }): Look | null {
  const t = u.template;
  if (t.figure === 'construct') return null;
  if (t.team === 'player') {
    const base = CLASS_LOOKS[t.id] ?? CLASS_LOOKS.fighter;
    let gear = [...(base.gear ?? [])];
    const sub = t.subclass ? SUBCLASS_GEAR[t.subclass] : undefined;
    if (sub) gear = [...gear.filter((g) => !sub.drop.includes(g)), ...sub.add];
    const badgeIndex = t.subclass ? CLASSES[t.id]?.subclasses.findIndex((x) => x.id === t.subclass) : -1;
    const pieces = [...(base.pieces ?? [])];
    // Worn armour shows: medium adds a breastplate, heavy adds plate shoulders and a helm-free mantle.
    if (t.armorCategory === 'medium' || t.armorCategory === 'heavy') gear.push('cuirass');
    if (t.armorCategory === 'heavy') {
      gear.push('mantle');
      if (!pieces.includes('pauldron')) pieces.push('pauldron');
    }
    const outfit = t.armorCategory === 'medium' || t.armorCategory === 'heavy' ? 'ranger' : base.outfit;
    const seed = t.seed ?? u.soldierId ?? u.name ?? t.id;
    const look: Look = { ...base, outfit, pieces, gear, props: propsForWeapon(t.weapon, base.props, t.shield), cape: t.color, seed };
    if (badgeIndex !== undefined && badgeIndex >= 0) look.badge = badgeIndex;
    // Crossbows are carried at the ready.
    if (look.props.some((p) => /Crossbow|Pistol|Rifle/.test(p))) look.idle = 'Idle_Pistol';
    return withRace(look, t.race, seed);
  }
  const look = ENEMY_LOOKS[t.id] ?? { outfit: 'ranger', pieces: ['hood', 'bracers', 'belts'], props: ['1H_Crossbow'], cape: t.color };
  return { ...look, seed: u.name ?? t.id };
}

/** Applies a race's build, colouring, and extra pieces on top of a class look. */
function withRace(look: Look, raceId: string | undefined, seed: string): Look {
  const r = raceId ? RACES[raceId] : undefined;
  if (!r) return look;
  const h = hash(seed + raceId);
  const pick = <T>(list: T[] | undefined): T | undefined => (list?.length ? list[h % list.length] : undefined);
  const out: Look = { ...look, scale: (look.scale ?? 1) * (r.look.scale ?? 1), gear: [...(look.gear ?? [])] };
  if (r.look.skins) out.skin = pick(r.look.skins);
  if (r.look.hair) out.hairColor = pick(r.look.hair);
  if (r.look.hairStyle) out.hair = r.look.hairStyle;
  if (r.look.hairStyle === 'Hair_Beard') out.sex = 'm';
  if (r.look.horns) out.gear!.push('horns');
  if (r.look.circlet !== undefined && !out.gear!.includes('circlet')) {
    out.gear!.push('circlet');
    out.glow = r.look.circlet;
  }
  if (r.look.warforged) {
    // Warforged are living constructs: plated, with no hair or skin.
    out.noHead = true;
    out.metal = true;
    out.plate = pick([0x8a8478, 0xa8783a, 0x6a6e74, 0x9a6a3a]);
    out.leather = out.plate;
    out.glow ??= 0x6fd8ff;
    out.gear = [...out.gear!.filter((g) => g !== 'circlet' && g !== 'helm'), 'warforged'];
    if (!out.gear.includes('cuirass')) out.gear.push('cuirass');
  }
  return out;
}

/** Soldiers can swap weapons, so the prop in hand follows what they actually carry. */
export function propsForWeapon(weapon: string, fallback: PropId[], shield?: boolean): PropId[] {
  const w = weapon.toLowerCase();
  // Shields show only when the soldier actually carries one.
  const off: PropId[] = [...fallback.filter((p) => /Offhand|Spellbook/.test(p)), ...(shield ? [fallback.find((p) => /Shield/.test(p)) ?? 'Round_Shield'] : [])];
  const main = (): PropId | null => {
    if (/unarmed|fist/.test(w)) return null;
    if (/shortbow/.test(w)) return 'Shortbow';
    if (/longbow|\bbow\b/.test(w)) return 'Longbow';
    if (/pepperbox|pistol|revolver/.test(w)) return 'Pistol';
    if (/rifle|musket|thunder cannon|long gun/.test(w)) return 'Rifle';
    if (/crossbow|arbalest|cannon/.test(w)) return /hand/.test(w) ? '1H_Crossbow' : '2H_Crossbow';
    if (/staff/.test(w)) return '2H_Staff';
    if (/wand|bolt|flame|blast|focus|orb|shard/.test(w)) return '1H_Wand';
    if (/katana/.test(w)) return 'Katana';
    if (/wakizashi/.test(w)) return 'Wakizashi';
    if (/glaive|halberd|pike|spear/.test(w)) return 'Glaive';
    if (/great.?axe/.test(w)) return '2H_Axe';
    if (/great.?sword/.test(w)) return '2H_Sword';
    if (/warhammer|maul|hammer/.test(w)) return 'Warhammer';
    if (/mace|morningstar|club/.test(w)) return 'Mace';
    if (/javelin/.test(w)) return 'Javelin';
    if (/dart|bomb/.test(w)) return 'Throwable';
    if (/axe/.test(w)) return '1H_Axe';
    if (/rapier/.test(w)) return 'Rapier';
    if (/dagger|knife/.test(w)) return 'Knife';
    if (/sword|blade|scimitar/.test(w)) return '1H_Sword';
    return fallback.find((p) => !off.includes(p)) ?? null;
  };
  const m = main();
  const twoHanded = m === '2H_Crossbow' || m === 'Rifle' || m === '2H_Staff' || m === '2H_Sword' || m === '2H_Axe' || m === 'Glaive' || m === 'Longbow' || m === 'Shortbow' || m === 'Warhammer' || m === 'Katana';
  return [...(m ? [m] : []), ...(twoHanded && !shield ? [] : off)];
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
  if (/javelin|dart|bomb/.test(w)) return 'Throw';
  return 'Ranged_Shoot';
}

export function isCaster(u: Pick<Unit, 'template'>): boolean {
  return attackClip(u, false) === 'Spellcast_Shoot';
}
