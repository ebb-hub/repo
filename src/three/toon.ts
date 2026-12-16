import * as THREE from 'three';
import { gfx } from './quality';

/**
 * Light cel shading.
 *
 * 1. Direct light on every standard material is pulled toward three flat bands (shadow, mid, lit),
 *    blended with the smooth falloff so metal and lacquer still read as metal and lacquer.
 * 2. Characters (and a few hero props) get a thin ink outline: an inverted hull pushed out
 *    a fixed number of pixels in screen space, so it stays crisp at every zoom.
 *
 * Importing this module installs the banding, so it must load before the first material compiles.
 */

/** How far toward flat bands the lighting goes: 0 is fully smooth, 1 is hard cel. */
const TOON_AMOUNT = 0.6;

const BANDED = /* glsl */ `
	float toonNL = smoothstep( 0.0, 0.05, dotNL ) * 0.45 + smoothstep( 0.32, 0.38, dotNL ) * 0.35 + smoothstep( 0.72, 0.78, dotNL ) * 0.2;
	vec3 irradiance = mix( dotNL, toonNL, ${TOON_AMOUNT.toFixed(2)} ) * directLight.color;`;

function patch(chunk: 'lights_physical_pars_fragment' | 'lights_lambert_pars_fragment'): void {
  const src = THREE.ShaderChunk[chunk];
  const from = '\tvec3 irradiance = dotNL * directLight.color;';
  if (src.includes('toonNL') || !src.includes(from)) return;
  // Only the first occurrence is the direct-light function; clearcoat uses its own variable.
  (THREE.ShaderChunk as Record<string, string>)[chunk] = src.replace(from, BANDED);
}

patch('lights_physical_pars_fragment');
patch('lights_lambert_pars_fragment');

// ------------------------------------------------------------ outlines

const INK = 0x120a14;
/** Outline width in clip space, a little over one pixel at 1080p. */
const WIDTH = 0.0032;

let outlineMat: THREE.MeshBasicMaterial | null = null;

function material(): THREE.MeshBasicMaterial {
  if (outlineMat) return outlineMat;
  const m = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `#include <project_vertex>
      #if defined( USE_SKINNING ) || defined( USE_ENVMAP )
        vec3 inkN = objectNormal;
      #else
        vec3 inkN = normal;
      #endif
      vec4 inkClip = projectionMatrix * vec4( normalize( normalMatrix * inkN ), 0.0 );
      vec2 inkDir = inkClip.xy;
      float inkLen = length( inkDir );
      if ( inkLen > 1e-5 ) gl_Position.xy += ( inkDir / inkLen ) * ${WIDTH.toFixed(4)} * gl_Position.w;`,
    );
  };
  outlineMat = m;
  return m;
}

/** Adds an ink outline twin for each mesh under root. Returns the outline meshes so callers can hide them. */
export function addOutlines(root: THREE.Object3D): THREE.Mesh[] {
  if (gfx().level === 'low') return [];
  const out: THREE.Mesh[] = [];
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !mesh.userData.isOutline && mesh.geometry.getAttribute('normal')) meshes.push(mesh);
  });
  for (const mesh of meshes) {
    let ink: THREE.Mesh;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) {
      const sk = mesh as THREE.SkinnedMesh;
      const twin = new THREE.SkinnedMesh(sk.geometry, material());
      twin.bind(sk.skeleton, sk.bindMatrix);
      twin.bindMode = sk.bindMode;
      ink = twin;
    } else {
      ink = new THREE.Mesh(mesh.geometry, material());
    }
    ink.userData.isOutline = true;
    ink.frustumCulled = mesh.frustumCulled;
    ink.castShadow = false;
    ink.receiveShadow = false;
    ink.position.copy(mesh.position);
    ink.quaternion.copy(mesh.quaternion);
    ink.scale.copy(mesh.scale);
    mesh.parent?.add(ink);
    out.push(ink);
  }
  return out;
}
