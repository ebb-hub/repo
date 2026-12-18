import type { Glyphs } from '../game/input';

/**
 * A drawn controller with every button labelled, in Xbox or PlayStation layout.
 * Xbox puts the left stick above the d-pad; PlayStation puts the d-pad above both sticks.
 */
interface Callout {
  /** Where the line starts, on the pad. */
  at: [number, number];
  side: 'l' | 'r';
  y: number;
  button: string;
  cls: string;
  text: string;
}

export function controllerDiagram(kind: 'xbox' | 'ps'): string {
  const ps = kind === 'ps';
  const lStick: [number, number] = ps ? [395, 308] : [325, 232];
  const dpad: [number, number] = ps ? [325, 232] : [392, 306];
  const rStick: [number, number] = [508, 306];
  const face: [number, number] = [578, 232];
  const f = 27;
  const top: [number, number] = [face[0], face[1] - f];
  const left: [number, number] = [face[0] - f, face[1]];
  const right: [number, number] = [face[0] + f, face[1]];
  const bottom: [number, number] = [face[0], face[1] + f];
  const n = ps
    ? { lt: 'L2', lb: 'L1', rt: 'R2', rb: 'R1', top: '△', left: '□', right: '○', bottom: '✕', view: 'SHARE', menu: 'OPTIONS', ls: 'L3', rs: 'R3' }
    : { lt: 'LT', lb: 'LB', rt: 'RT', rb: 'RB', top: 'Y', left: 'X', right: 'B', bottom: 'A', view: 'VIEW', menu: 'MENU', ls: 'L3', rs: 'R3' };
  const fc = ps ? { top: 'ps-t', left: 'ps-s', right: 'ps-o', bottom: 'ps-x' } : { top: 'pad-y', left: 'pad-x', right: 'pad-b', bottom: 'pad-a' };
  const callouts: Callout[] = [
    { at: [330, 118], side: 'l', y: 70, button: n.lt, cls: 'sh', text: `Blade Focus (hold): +${n.rb} cut, +${n.rt} shoot` },
    { at: [322, 152], side: 'l', y: 128, button: n.lb, cls: 'sh', text: 'Guard · tap as the glint flashes to parry' },
    { at: lStick, side: 'l', y: ps ? 330 : 222, button: `Left stick`, cls: 'st', text: `Move · click ${n.ls} to sprint` },
    { at: dpad, side: 'l', y: ps ? 222 : 330, button: 'D-pad', cls: 'st', text: '← Ves · → Bulwark' },
    { at: [418, 214], side: 'l', y: 410, button: n.view, cls: 'sm', text: 'Skip a lesson' },
    { at: [570, 118], side: 'r', y: 70, button: n.rt, cls: 'sh', text: 'Heavy (hold) · Takedown at 8 hits' },
    { at: [578, 152], side: 'r', y: 128, button: n.rb, cls: 'sh', text: 'Strike' },
    { at: top, side: 'r', y: 180, button: n.top, cls: fc.top, text: 'Next stance: Anvil, Mirror, Tempest' },
    { at: right, side: 'r', y: 222, button: n.right, cls: fc.right, text: 'Tag Team takedown' },
    { at: left, side: 'r', y: 264, button: n.left, cls: fc.left, text: 'Quickdraw · hold to fan' },
    { at: bottom, side: 'r', y: 306, button: n.bottom, cls: fc.bottom, text: 'Dodge · confirm' },
    { at: rStick, side: 'r', y: 352, button: 'Right stick', cls: 'st', text: `Camera · click ${n.rs} to lock on` },
    { at: [482, 214], side: 'r', y: 410, button: n.menu, cls: 'sm', text: 'Pause' },
  ];
  const lines = callouts
    .map((c) => {
      const x = c.side === 'l' ? 236 : 664;
      const elbow = c.side === 'l' ? 262 : 638;
      return `<polyline points="${c.at[0]},${c.at[1]} ${elbow},${c.y} ${x},${c.y}" class="lead"/><circle cx="${c.at[0]}" cy="${c.at[1]}" r="3" class="dot"/>`;
    })
    .join('');
  const labels = callouts
    .map((c) => {
      const anchor = c.side === 'l' ? 'end' : 'start';
      const x = c.side === 'l' ? 228 : 672;
      return `<text x="${x}" y="${c.y - 3}" text-anchor="${anchor}" class="lbtn ${c.cls}">${c.button}</text><text x="${x}" y="${c.y + 15}" text-anchor="${anchor}" class="ltxt">${c.text}</text>`;
    })
    .join('');
  const btn = (p: [number, number], label: string, cls: string) => `<circle cx="${p[0]}" cy="${p[1]}" r="12" class="fb ${cls}"/><text x="${p[0]}" y="${p[1] + 5}" text-anchor="middle" class="fbt">${label}</text>`;
  const stick = (p: [number, number]) => `<circle cx="${p[0]}" cy="${p[1]}" r="27" class="well"/><circle cx="${p[0]}" cy="${p[1]}" r="18" class="cap"/>`;
  const d = dpad;
  const cross = `<path class="cap" d="M${d[0] - 7},${d[1] - 24}h14v17h17v14h-17v17h-14v-17h-17v-14h17z"/>`;
  return `<svg class="pad-diagram" viewBox="0 0 900 450" role="img" aria-label="${ps ? 'PlayStation' : 'Xbox'} controller layout">
    <rect x="300" y="106" width="64" height="26" rx="10" class="trig"/><rect x="536" y="106" width="64" height="26" rx="10" class="trig"/>
    <rect x="288" y="142" width="92" height="18" rx="9" class="bump"/><rect x="520" y="142" width="92" height="18" rx="9" class="bump"/>
    <path class="body" d="M300,156 Q450,132 600,156 Q682,168 705,262 Q732,378 684,406 Q642,428 608,378 L566,322 Q450,302 334,322 L292,378 Q258,428 216,406 Q168,378 195,262 Q218,168 300,156 Z"/>
    <path class="trim" d="M330,176 Q450,158 570,176"/>
    ${stick(lStick)}${stick(rStick)}${cross}
    ${btn(top, n.top, fc.top)}${btn(left, n.left, fc.left)}${btn(right, n.right, fc.right)}${btn(bottom, n.bottom, fc.bottom)}
    <rect x="406" y="206" width="24" height="16" rx="8" class="cap"/><rect x="470" y="206" width="24" height="16" rx="8" class="cap"/>
    <circle cx="450" cy="190" r="13" class="logo"/>
    ${lines}${labels}
  </svg>`;
}

/** The keyboard and mouse layout, as a compact two-column list. */
export function keyboardDiagram(): string {
  const rows: [string, string][] = [
    ['WASD', 'Move'],
    ['Shift', 'Sprint'],
    ['Mouse', 'Camera'],
    ['Left click', 'Strike'],
    ['F (hold)', 'Heavy · Takedown at 8 hits'],
    ['Right click', 'Guard · tap as the glint flashes to parry'],
    ['C', 'Next stance: Anvil, Mirror, Tempest'],
    ['Space', 'Dodge'],
    ['Q / middle click', 'Lock on'],
    ['R (hold to fan)', 'Quickdraw revolver'],
    ['1', 'Ves: Frost Lattice'],
    ['2', 'Bulwark: Seismic Hammer'],
    ['E', 'Tag Team takedown'],
    ['V (hold)', 'Blade Focus: click to cut, F or R to shoot'],
    ['Tab', 'Skip a lesson'],
    ['Esc', 'Pause'],
  ];
  return `<div class="kb-grid">${rows.map(([k, t]) => `<div class="kb-row"><span class="btn kbm">${k}</span><span>${t}</span></div>`).join('')}</div>`;
}

export function diagramFor(g: Glyphs): string {
  return g === 'kbm' ? keyboardDiagram() : controllerDiagram(g);
}
