import type { Act, Glyphs } from '../game/input';

/** Button names for each action on keyboard and mouse, an Xbox pad and a PlayStation pad. */
const NAMES: Record<Glyphs, Record<Act, string>> = {
  kbm: { light: 'LMB', heavy: 'F', guard: 'RMB', dodge: 'Space', lock: 'Q', focus: 'V', shoot: 'R', stance: 'C', power: 'G', ally1: '1', ally2: '2', tag: 'E', pause: 'Esc', skip: 'Tab' },
  xbox: { light: 'RB', heavy: 'RT', guard: 'LB', dodge: 'A', lock: 'R3', focus: 'LT', shoot: 'X', stance: 'Y', power: 'D-pad ↑', ally1: 'D-pad ←', ally2: 'D-pad →', tag: 'B', pause: '☰', skip: '⧉' },
  ps: { light: 'R1', heavy: 'R2', guard: 'L1', dodge: '✕', lock: 'R3', focus: 'L2', shoot: '□', stance: '△', power: 'D-pad ↑', ally1: 'D-pad ←', ally2: 'D-pad →', tag: '○', pause: 'OPT', skip: 'SHR' },
};

/** Face buttons take their pad's colours so they read at a glance. */
const FACE: Record<string, string> = { A: 'pad-a', B: 'pad-b', X: 'pad-x', Y: 'pad-y', '✕': 'ps-x', '○': 'ps-o', '□': 'ps-s', '△': 'ps-t' };

export function label(a: Act, g: Glyphs): string {
  return NAMES[g][a];
}

export function key(a: Act, g: Glyphs): string {
  const name = NAMES[g][a];
  const cls = g === 'kbm' ? 'kbm' : FACE[name] ?? 'pad-shoulder';
  return `<span class="btn ${cls}">${name}</span>`;
}

/** Confirm and back for menus, per device. */
export function confirmKey(g: Glyphs): string {
  return g === 'kbm' ? '<span class="btn kbm">Enter</span>' : g === 'ps' ? '<span class="btn ps-x">✕</span>' : '<span class="btn pad-a">A</span>';
}
export function backKey(g: Glyphs): string {
  return g === 'kbm' ? '<span class="btn kbm">Esc</span>' : g === 'ps' ? '<span class="btn ps-o">○</span>' : '<span class="btn pad-b">B</span>';
}
export function moveName(g: Glyphs): string {
  return g === 'kbm' ? 'WASD' : 'Left stick';
}
export function lookName(g: Glyphs): string {
  return g === 'kbm' ? 'the mouse' : 'the right stick';
}
