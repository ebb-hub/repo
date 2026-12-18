import { CLASSES, type Build, type ClassId } from './classes';

/**
 * One save slot in the browser's storage (the desktop app keeps its own). A save holds the build and
 * the wave to resume from; fights always resume from the top of a wave.
 */
export interface Save {
  build: Build;
  /** Wave index to start from, 0 for the first. */
  wave: number;
  savedAt: number;
}

const KEY = 'blades-of-sharn-save';

const isClass = (v: unknown): v is ClassId => typeof v === 'string' && v in CLASSES;

export function loadSave(): Save | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Save>;
    const b = s.build;
    if (!b || !isClass(b.main) || (b.dip !== null && !isClass(b.dip)) || !Array.isArray(b.allies) || !b.allies.every(isClass)) return null;
    return { build: { main: b.main, dip: b.dip, allies: [b.allies[0], b.allies[1]] }, wave: Math.max(0, Number(s.wave) || 0), savedAt: Number(s.savedAt) || 0 };
  } catch {
    return null;
  }
}

export function writeSave(build: Build, wave: number): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ build, wave, savedAt: Date.now() } satisfies Save));
    return true;
  } catch {
    return false;
  }
}
