import type { Act, Device } from '../game/input';

/** Button names for each action, on keyboard and mouse or an Xbox pad. */
const KBM: Record<Act, string> = {
  light: 'LMB',
  heavy: 'F',
  guard: 'RMB',
  dodge: 'Space',
  lock: 'Q',
  focus: 'V',
  ally1: '1',
  ally2: '2',
  tag: 'E',
  pause: 'Esc',
};

const PAD: Record<Act, string> = {
  light: 'RB',
  heavy: 'RT',
  guard: 'LB',
  dodge: 'A',
  lock: 'R3',
  focus: 'LT',
  ally1: 'X',
  ally2: 'Y',
  tag: 'B',
  pause: '☰',
};

/** Face buttons take the Xbox colours so they read at a glance. */
const FACE: Record<string, string> = { A: 'pad-a', B: 'pad-b', X: 'pad-x', Y: 'pad-y' };

export function key(a: Act, device: Device): string {
  const label = device === 'pad' ? PAD[a] : KBM[a];
  const cls = device === 'pad' ? FACE[label] ?? 'pad-shoulder' : 'kbm';
  return `<span class="btn ${cls}">${label}</span>`;
}
