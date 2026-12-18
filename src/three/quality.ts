import type * as THREE from 'three';

/** Graphics presets. High is the full look; Low drops bloom, softens shadows, and renders fewer pixels. */
export type GfxLevel = 'high' | 'low';

export interface GfxSettings {
  level: GfxLevel;
  /** Cap on the device pixel ratio (4K and Retina screens render at most this many pixels per CSS pixel). */
  maxPixelRatio: number;
  bloom: boolean;
  shadows: boolean;
  shadowMap: number;
}

const KEY = 'sharn-gfx';

const PRESETS: Record<GfxLevel, Omit<GfxSettings, 'level'>> = {
  high: { maxPixelRatio: 1.5, bloom: true, shadows: true, shadowMap: 2048 },
  low: { maxPixelRatio: 1, bloom: false, shadows: true, shadowMap: 1024 },
};

function storedLevel(): GfxLevel {
  try {
    return localStorage.getItem(KEY) === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

let current: GfxSettings = { level: storedLevel(), ...PRESETS[storedLevel()] };

export function gfx(): GfxSettings {
  return current;
}

/** Saves the level and reloads, since shadows and the render pipeline are set up once per renderer. */
export function setGfxLevel(level: GfxLevel): void {
  try {
    localStorage.setItem(KEY, level);
  } catch {
    /* private mode: the choice lasts for this page only */
  }
  current = { level, ...PRESETS[level] };
  location.reload();
}

export interface GpuInfo {
  name: string;
  /** True when the browser is drawing with the CPU (hardware acceleration off or blocked). */
  software: boolean;
  /** True for a laptop's built-in graphics, when a stronger card may be sitting idle. */
  integrated: boolean;
}

export function gpuInfo(renderer: THREE.WebGLRenderer): GpuInfo {
  const gl = renderer.getContext();
  let name = '';
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
  if (!name) name = String(gl.getParameter(gl.RENDERER) ?? 'Unknown');
  const software = /swiftshader|llvmpipe|softpipe|basic render|software|lavapipe/i.test(name);
  const integrated = !software && /intel|uhd graphics|iris|radeon\(tm\) graphics|vega \d+ graphics/i.test(name) && !/nvidia|geforce|rtx|arc a\d/i.test(name);
  return { name: tidy(name), software, integrated };
}

/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x...) Direct3D11 vs_5_0 ps_5_0, D3D11)" -> "NVIDIA GeForce RTX 3070". */
function tidy(name: string): string {
  const m = /^ANGLE \([^,]+, ([^,(]+)/.exec(name);
  return (m ? m[1] : name).trim();
}
