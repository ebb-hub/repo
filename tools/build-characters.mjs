// Builds the game's characters from Quaternius CC0 packs:
// Modular Character Outfits (Fantasy), Universal Base Characters (heads), hairstyles, and the Universal Animation Library 1 and 2.
//
// Usage: node tools/build-characters.mjs <out-dir> [m] [f] [a]
// Needs @gltf-transform/core, /extensions, /functions, meshoptimizer, and sharp, and the packs unpacked at the paths below
// (edit O, B, H and the two animation paths to match). Then wrap each .glb as JSON for public/models:
//   node -e "const f=require('fs');f.writeFileSync('public/models/hero_m.json',JSON.stringify({format:'glb-base64',glb:f.readFileSync('out/hero_m.glb').toString('base64')}))"
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, mergeDocuments, compactPrimitive, meshopt, textureCompress, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'fs';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const OUT = process.argv[2];
const O = '/tmp/assets/m2m/CC0-packs/Quaternius/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits/';
const B = '/tmp/assets/ubc2/models/entities/player/Universal Base Characters[Standard]/Base Characters/Godot - UE/';
const H = '/tmp/assets/ubc2/models/entities/player/Universal Base Characters[Standard]/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)/';

/** Moves every skinned mesh of `src` (already merged into doc) onto `skin`, remapping joint indices by bone name. */
function rebind(doc, srcScene, skin, targetParent) {
  const idx = new Map(skin.listJoints().map((j, i) => [j.getName(), i]));
  const done = new Set();
  const meshNodes = [];
  srcScene.traverse((n) => { if (n.getMesh()) meshNodes.push(n); });
  for (const n of meshNodes) {
    const srcSkin = n.getSkin();
    const names = srcSkin.listJoints().map((j) => j.getName());
    for (const prim of n.getMesh().listPrimitives()) {
      const J = prim.getAttribute('JOINTS_0');
      if (done.has(J)) continue;
      done.add(J);
      const el = [];
      for (let i = 0; i < J.getCount(); i++) {
        J.getElement(i, el);
        J.setElement(i, el.map((k) => { const t = idx.get(names[k]); if (t === undefined) throw new Error('missing joint ' + names[k]); return t; }));
      }
    }
    n.setSkin(skin);
    n.setMatrix([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    n.getParentNode()?.removeChild(n);
    srcScene.removeChild(n);
    targetParent.addChild(n);
  }
  // Drop the source skeleton and scene.
  srcScene.traverse((n) => { if (!n.getMesh()) n.dispose(); });
  srcScene.dispose();
}

/** Keeps only triangles weighted to the head and neck: turns a full base body into a head. */
function keepHead(doc, prim, skin) {
  const names = skin.listJoints().map((j) => j.getName());
  const J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0');
  const headness = new Float32Array(J.getCount());
  const j = [], w = [];
  for (let i = 0; i < J.getCount(); i++) {
    J.getElement(i, j); W.getElement(i, w);
    let s = 0;
    for (let k = 0; k < 4; k++) if (/^(Head|neck_01)$/.test(names[j[k]])) s += w[k];
    headness[i] = s;
  }
  const ind = prim.getIndices().getArray();
  const keep = [];
  for (let t = 0; t < ind.length; t += 3) {
    if (headness[ind[t]] > 0.35 && headness[ind[t + 1]] > 0.35 && headness[ind[t + 2]] > 0.35) keep.push(ind[t], ind[t + 1], ind[t + 2]);
  }
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(doc.getRoot().listBuffers()[0]));
  compactPrimitive(prim);
}

async function build(sex) {
  const M = sex === 'm' ? 'Male' : 'Female';
  const doc = await io.read(O + `${M}_Peasant.gltf`);
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  const skin = root.listSkins()[0];
  // The mesh nodes' common parent (the armature) receives every merged mesh.
  let parent = null;
  scene.traverse((n) => { if (n.getMesh() && !parent) parent = n.getParentNode() ?? null; });
  if (!parent) throw new Error('no armature parent');
  const add = async (path, edit) => {
    const src = await io.read(path);
    const before = new Set(root.listScenes());
    mergeDocuments(doc, src);
    const newScene = root.listScenes().find((s) => !before.has(s));
    if (edit) edit(newScene);
    rebind(doc, newScene, skin, parent);
  };
  await add(O + `${M}_Ranger.gltf`);
  await add(B + `Superhero_${M}_FullBody.gltf`, (s) => {
    s.traverse((n) => {
      const mesh = n.getMesh();
      if (!mesh) return;
      const mat = mesh.listPrimitives()[0].getMaterial()?.getName() ?? '';
      if (/Superhero/.test(mat)) { mesh.setName('Head'); n.setName('Head_Skin'); for (const p of mesh.listPrimitives()) keepHead(doc, p, n.getSkin()); }
      else if (/Eyes/.test(mat)) { mesh.setName('Eyes'); n.setName('Eyes'); }
      else { mesh.setName('Eyebrows'); n.setName('Eyebrows'); }
    });
  });
  const hairs = sex === 'm' ? ['Hair_Beard', 'Hair_Buzzed', 'Hair_SimpleParted', 'Hair_Long'] : ['Hair_Long', 'Hair_Buns', 'Hair_BuzzedFemale', 'Hair_SimpleParted'];
  for (const h of hairs) {
    const src = await io.read(H + h + '.gltf');
    // Hair is built for one body; shift it onto this body's head if the two heads differ.
    const headOf = (d) => d.getRoot().listNodes().find((n) => n.getName() === 'Head').getWorldTranslation();
    const target = headOf(doc), from = headOf(src);
    const dy = target[1] - from[1], dz = target[2] - from[2];
    for (const n of src.getRoot().listNodes()) if (n.getMesh()) {
      n.setName(h); n.getMesh().setName(h);
      if (Math.abs(dy) + Math.abs(dz) > 1e-3) for (const p of n.getMesh().listPrimitives()) {
        const P = p.getAttribute('POSITION'); const v = [];
        for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); v[1] += dy; v[2] += dz; P.setElement(i, v); }
      }
    }
    const before = new Set(root.listScenes());
    mergeDocuments(doc, src);
    rebind(doc, root.listScenes().find((s) => !before.has(s)), skin, parent);
  }
  // Name every node after its mesh so the game can toggle outfit pieces.
  for (const n of root.listNodes()) if (n.getMesh()) n.setName(n.getMesh().getName());
  // Merge the per-file buffers into one.
  const [buf, ...rest] = root.listBuffers();
  for (const a of root.listAccessors()) a.setBuffer(buf);
  for (const b of rest) b.dispose();
  await doc.transform(prune(), dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: [1024, 1024], pattern: /^(?!.*Superhero).*/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, resize: [2048, 2048], pattern: /Superhero.*(Dark|BaseColor)/ }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [1024, 1024], pattern: /Superhero.*(Normal|Roughness)/ }),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${OUT}/hero_${sex}.glb`, doc);
  console.log('hero', sex, (fs.statSync(`${OUT}/hero_${sex}.glb`).size / 1024).toFixed(0) + ' KB', root.listMeshes().map((m) => m.getName()).join(','));
}

const CLIPS = {
  ual1: { Idle_Loop: 'Idle', Sword_Idle: 'Idle_Combat', Idle_Talking_Loop: 'Idle_Talk', Death01: 'Death_A', Hit_Chest: 'Hit_A', Jog_Fwd_Loop: 'Running_A', Walk_Loop: 'Walking_A',
    Interact: 'Interact', Fixing_Kneeling: 'Use_Item', Sitting_Idle_Loop: 'Sit_Chair_Idle', Spell_Simple_Enter: 'Spellcast_Raise', Spell_Simple_Shoot: 'Spellcast_Shoot',
    Pistol_Shoot: 'Ranged_Shoot', Pistol_Idle_Loop: 'Idle_Pistol', Sword_Attack: '2H_Melee_Attack_Slice', Punch_Cross: 'Unarmed_Melee_Attack_Punch_A', Crouch_Idle_Loop: 'Crouch', Dance_Loop: 'Dance', Spell_Simple_Idle_Loop: 'Spellcast_Idle' },
  ual2: { Sword_Regular_A: '1H_Melee_Attack_Chop', Sword_Regular_B: '1H_Melee_Attack_Stab', Sword_Block: 'Dodge_Backward', LayToIdle: 'Spawn_Ground', Yes: 'Cheer', Idle_FoldArms_Loop: 'Idle_FoldArms',
    OverhandThrow: 'Throw', Idle_Shield_Loop: 'Idle_Shield', Zombie_Idle_Loop: 'Zombie_Idle', Zombie_Scratch: 'Zombie_Attack', Zombie_Walk_Fwd_Loop: 'Zombie_Walk', Consume: 'Drink', Hit_Knockback: 'Hit_Knockback' },
};
async function anims(key, path) {
  const doc = await io.read(path);
  const root = doc.getRoot();
  const map = CLIPS[key];
  for (const a of root.listAnimations()) {
    const to = map[a.getName()];
    if (!to) { for (const s of a.listSamplers()) s.dispose(); for (const c of a.listChannels()) c.dispose(); a.dispose(); continue; }
    a.setName(to);
    // Rotations only (plus the pelvis), so clips fit bodies whose bones differ in length.
    for (const c of a.listChannels()) {
      const keep = c.getTargetPath() === 'rotation' || (c.getTargetPath() === 'translation' && c.getTargetNode()?.getName() === 'pelvis');
      if (!keep) { c.getSampler()?.dispose(); c.dispose(); }
    }
  }
  for (const n of root.listNodes()) if (n.getMesh()) { n.getMesh().dispose(); n.setSkin(null); }
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMaterials()) m.dispose();
  for (const t of root.listTextures()) t.dispose();
  await doc.transform(resample(), prune({ keepLeaves: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${OUT}/anims_${key}.glb`, doc);
  console.log(key, (fs.statSync(`${OUT}/anims_${key}.glb`).size / 1024).toFixed(0) + ' KB', root.listAnimations().map((a) => a.getName()).join(','));
}
const what = process.argv.slice(3);
if (!what.length || what.includes('m')) await build('m');
if (!what.length || what.includes('f')) await build('f');
if (!what.length || what.includes('a')) { await anims('ual1', '/tmp/assets/ual1/assets/quaternius_universal_animation_library/UAL1_Standard.glb'); await anims('ual2', '/tmp/assets/ual2/assets/animations/UAL2_Standard.glb'); }
