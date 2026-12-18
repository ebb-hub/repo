/**
 * Keyboard, mouse and gamepad (Xbox / XInput pads through the browser's standard mapping,
 * which WebView2 in the Windows build also uses). Presses are buffered for a short window so an attack pressed slightly early
 * still chains, the way action games forgive timing. Mouse look needs pointer lock.
 */
import { settings } from './settings';

export type Act = 'light' | 'heavy' | 'guard' | 'dodge' | 'lock' | 'focus' | 'shoot' | 'stance' | 'power' | 'ally1' | 'ally2' | 'tag' | 'pause' | 'skip';

const KEYS: Record<string, Act> = {
  Space: 'dodge',
  KeyF: 'heavy',
  KeyR: 'shoot',
  KeyC: 'stance',
  KeyG: 'power',
  KeyQ: 'lock',
  KeyV: 'focus',
  Digit1: 'ally1',
  Digit2: 'ally2',
  Digit3: 'tag',
  KeyE: 'tag',
  Escape: 'pause',
  KeyP: 'pause',
  Tab: 'skip',
};

/** Standard-mapping button indices (Xbox layout). */
const PAD: Record<number, Act> = {
  0: 'dodge', // A
  1: 'tag', // B
  2: 'shoot', // X: the quickdraw
  3: 'stance', // Y: next stance
  12: 'power', // D-pad up: class power
  14: 'ally1', // D-pad left: Ves
  15: 'ally2', // D-pad right: Bulwark
  4: 'guard', // LB
  5: 'light', // RB
  6: 'focus', // LT
  7: 'heavy', // RT
  8: 'skip', // View / Share
  9: 'pause', // Menu
  11: 'lock', // R3
};
const DEADZONE = 0.18;
const dz = (v: number) => (Math.abs(v) < DEADZONE ? 0 : (v - Math.sign(v) * DEADZONE) / (1 - DEADZONE));

export type Device = 'kbm' | 'pad';
/** Which button pictures to draw: keyboard and mouse, Xbox, or PlayStation. */
export type Glyphs = 'kbm' | 'xbox' | 'ps';

/**
 * Every connected pad. Never throws: a page embedded without gamepad permission gets an empty list
 * (and `padsBlocked` says so).
 */
export function listPads(): Gamepad[] {
  try {
    return [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected);
  } catch {
    return [];
  }
}

/** True when the page is embedded somewhere that doesn't allow controllers. */
export function padsBlocked(): boolean {
  try {
    const fp = (document as Document & { featurePolicy?: { allowsFeature(f: string): boolean } }).featurePolicy;
    if (fp && !fp.allowsFeature('gamepad')) return true;
    navigator.getGamepads?.();
    return false;
  } catch {
    return true;
  }
}

/** PlayStation pads report Sony's vendor id (054c) or their product name. */
export function padFamily(id: string): 'xbox' | 'ps' {
  return /054c|playstation|dualsense|dualshock|wireless controller|ps[345]/i.test(id) ? 'ps' : 'xbox';
}

export class Input {
  /** Which device was used last, so on-screen prompts show the right buttons. */
  device: Device = 'kbm';
  private padPrev: boolean[] = [];
  private padIndex: number | null = null;
  private padMove = { x: 0, y: 0 };
  private padSprint = false;
  /** Right-stick look in radians this frame, already scaled. */
  lookX = 0;
  lookY = 0;
  /** Set behind menus: the hero ignores movement and held buttons. */
  frozen = false;
  readonly keys = new Set<string>();
  private held = new Set<Act>();
  private presses = new Map<Act, number>();
  mouseDX = 0;
  mouseDY = 0;
  locked = false;
  /** Recent mouse motion, kept for the Blade Focus cut angle. */
  motion = { x: 0, y: 0 };
  now = 0;

  constructor(private el: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.device = 'kbm';
      this.keys.add(e.code);
      const a = KEYS[e.code];
      if (a) {
        this.press(a);
        if (e.code !== 'Escape') e.preventDefault();
      }
      if (e.code === 'Tab') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      const a = KEYS[e.code];
      if (a) this.release(a);
    });
    el.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      this.device = 'kbm';
      const a: Act | null = e.button === 0 ? 'light' : e.button === 2 ? 'guard' : e.button === 1 ? 'lock' : null;
      if (a) this.press(a);
      e.preventDefault();
    });
    window.addEventListener('mouseup', (e) => {
      const a: Act | null = e.button === 0 ? 'light' : e.button === 2 ? 'guard' : e.button === 1 ? 'lock' : null;
      if (a) this.release(a);
    });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
      this.motion.x = this.motion.x * 0.7 + e.movementX;
      this.motion.y = this.motion.y * 0.7 + e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === el;
      if (!this.locked) this.clearHeld();
    });
    window.addEventListener('blur', () => this.clearHeld());
    window.addEventListener('gamepadconnected', (e) => {
      this.padIndex = (e as GamepadEvent).gamepad.index;
      this.device = 'pad';
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.padIndex = null;
      this.device = 'kbm';
    });
  }

  /** Button pictures for the device in use, honouring the player's choice in Settings. */
  get glyphs(): Glyphs {
    if (this.device === 'kbm') return 'kbm';
    if (settings.glyphs !== 'auto') return settings.glyphs;
    const p = this.pad();
    return p ? padFamily(p.id) : 'xbox';
  }

  /** Drops buffered presses, so a menu button doesn't also swing a sword. */
  flush(): void {
    this.presses.clear();
    const p = this.pad();
    if (p) this.padPrev = p.buttons.map((b) => b.pressed || b.value > 0.45);
  }

  get hasPad(): boolean {
    return this.padIndex !== null;
  }

  private pad(): Gamepad | null {
    const pads = listPads();
    const same = pads.find((p) => p.index === this.padIndex);
    if (same) return same;
    const p = pads[0];
    if (p) this.padIndex = p.index;
    return p ?? null;
  }

  /** Reads the pad once per frame: buttons become presses and releases, sticks become move and look. */
  poll(dt: number): void {
    const p = this.pad();
    this.lookX = this.lookY = 0;
    if (!p) {
      this.padMove.x = this.padMove.y = 0;
      return;
    }
    p.buttons.forEach((b, i) => {
      const down = b.pressed || b.value > 0.45;
      const was = this.padPrev[i] ?? false;
      const a = PAD[i];
      if (down && !was) {
        this.device = 'pad';
        if (a) this.press(a);
        if (i === 10) this.padSprint = !this.padSprint; // L3 toggles sprint
      } else if (!down && was && a) this.release(a);
      this.padPrev[i] = down;
    });
    const mx = dz(p.axes[0] ?? 0);
    const my = dz(p.axes[1] ?? 0);
    this.padMove.x = mx;
    this.padMove.y = -my;
    if (Math.hypot(mx, my) < 0.3) this.padSprint = false;
    const rx = dz(p.axes[2] ?? 0);
    const ry = dz(p.axes[3] ?? 0);
    if (mx || my || rx || ry) this.device = 'pad';
    // Squared response curve: fine aim near the centre, fast turns at the rim.
    const curve = (v: number) => Math.sign(v) * v * v;
    this.lookX = curve(rx) * 3.4 * dt;
    this.lookY = curve(ry) * 2.2 * dt;
    // Blade Focus reads the right stick as the cut angle.
    if (rx || ry) {
      this.motion.x = this.motion.x * 0.6 + rx * 12;
      this.motion.y = this.motion.y * 0.6 + ry * 12;
    }
  }

  /** Rumble on pads that support it. `strong` is the low motor, `weak` the high one. */
  rumble(strong: number, weak: number, ms: number): void {
    if (this.device !== 'pad' || !settings.rumble) return;
    const p = this.pad() as (Gamepad & { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } }) | null;
    p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) })?.catch(() => undefined);
  }

  requestLock(): void {
    try {
      const p = this.el.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => undefined);
    } catch {
      /* headless browsers and some embeds refuse pointer lock; the game still runs */
    }
  }

  private clearHeld(): void {
    this.held.clear();
    this.keys.clear();
  }

  press(a: Act): void {
    this.held.add(a);
    this.presses.set(a, this.now);
  }

  release(a: Act): void {
    this.held.delete(a);
  }

  isHeld(a: Act): boolean {
    return !this.frozen && this.held.has(a);
  }

  /** True once if `a` was pressed within the last `window` seconds; consumes the press. */
  take(a: Act, window = 0.22): boolean {
    const t = this.presses.get(a);
    if (t === undefined || this.now - t > window) return false;
    this.presses.delete(a);
    return true;
  }

  /** Peeks at a buffered press without consuming it. */
  pending(a: Act, window = 0.22): boolean {
    const t = this.presses.get(a);
    return t !== undefined && this.now - t <= window;
  }

  /** Seconds since `a` was last pressed. */
  since(a: Act): number {
    const t = this.presses.get(a);
    return t === undefined ? Infinity : this.now - t;
  }

  /** WASD as a local (x = right, y = forward) vector, length 0..1. */
  move(): { x: number; y: number } {
    if (this.frozen) return { x: 0, y: 0 };
    const k = this.keys;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    if (!x && !y) {
      x = this.padMove.x;
      y = this.padMove.y;
    }
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }

  sprinting(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.padSprint;
  }

  endFrame(): void {
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.motion.x *= 0.85;
    this.motion.y *= 0.85;
  }
}
