import type { Glyphs } from '../game/input';
import { listPads, padFamily, padsBlocked } from '../game/input';
import { backKey, confirmKey } from './prompts';

/**
 * Menus driven by controller first: the d-pad or left stick moves, A / ✕ selects, B / ○ goes back.
 * Arrow keys, Enter and Esc, and the mouse work too.
 */
export type Item =
  | { kind?: 'button'; label: string; hint?: string; action: () => void }
  | { kind: 'toggle'; label: string; get: () => boolean; set: (v: boolean) => void }
  | { kind: 'slider'; label: string; get: () => number; set: (v: number) => void; min: number; max: number; step: number }
  | { kind: 'choice'; label: string; options: { value: string; label: string }[]; get: () => string; set: (v: string) => void };

export interface Screen {
  title: string;
  sub?: string;
  /** Extra content above the items (a diagram, stats). Recomputed on each change so it can follow a choice. */
  body?: () => string;
  items: Item[];
  onBack?: () => void;
  /** Wide screens hold a diagram. */
  wide?: boolean;
}

export class Menu {
  private el: HTMLElement;
  private screen: Screen | null = null;
  private focus = 0;
  private prev: boolean[] = [];
  private stickT = 0;
  private lastStick = 0;
  /** The device last used in a menu, for button hints. */
  glyphs: Glyphs = 'kbm';

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'screen menu hidden';
    parent.appendChild(this.el);
    addEventListener('keydown', (e) => {
      if (!this.screen) return;
      this.glyphs = 'kbm';
      const k = e.code;
      if (k === 'ArrowUp' || k === 'KeyW') this.move(-1);
      else if (k === 'ArrowDown' || k === 'KeyS') this.move(1);
      else if (k === 'ArrowLeft' || k === 'KeyA') this.adjust(-1);
      else if (k === 'ArrowRight' || k === 'KeyD') this.adjust(1);
      else if (k === 'Enter' || k === 'Space') this.activate();
      else if (k === 'Escape' || k === 'Backspace') this.back();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);
  }

  get isOpen(): boolean {
    return this.screen !== null;
  }

  open(s: Screen, focus = 0): void {
    this.screen = s;
    this.focus = focus;
    this.el.classList.remove('hidden');
    this.render();
    // Ignore buttons already held when the menu opens.
    const p = this.pad();
    this.prev = p ? p.buttons.map((b) => b.pressed) : [];
  }

  close(): void {
    this.screen = null;
    this.el.classList.add('hidden');
  }

  /** Redraws the current screen, e.g. after the device changes. */
  refresh(): void {
    if (this.screen) this.render();
  }

  private pad(): Gamepad | null {
    return listPads()[0] ?? null;
  }

  /** Reads the pad each frame while a menu is open. */
  tick(dt: number): void {
    const p = this.pad();
    if (!p || !this.screen) return;
    const now = p.buttons.map((b) => b.pressed);
    const edge = (i: number) => now[i] && !this.prev[i];
    if (now.some((b, i) => b && !this.prev[i])) {
      const g = padFamily(p.id);
      if (this.glyphs !== g) {
        this.glyphs = g;
        this.render();
      }
    }
    if (edge(12)) this.move(-1);
    if (edge(13)) this.move(1);
    if (edge(14)) this.adjust(-1);
    if (edge(15)) this.adjust(1);
    if (edge(0)) this.activate();
    else if (edge(1) || edge(9)) this.back();
    this.prev = now;
    // Left stick with auto-repeat.
    const y = p.axes[1] ?? 0;
    const x = p.axes[0] ?? 0;
    const dir = Math.abs(y) > 0.6 ? Math.sign(y) * 2 : Math.abs(x) > 0.6 ? Math.sign(x) : 0;
    this.stickT -= dt;
    if (dir !== this.lastStick || (dir !== 0 && this.stickT <= 0)) {
      if (dir === 2 || dir === -2) this.move(dir / 2);
      else if (dir) this.adjust(dir);
      this.stickT = dir === this.lastStick ? 0.16 : 0.4;
      this.lastStick = dir;
    }
  }

  private move(d: number): void {
    const n = this.screen!.items.length;
    if (!n) return;
    this.focus = (this.focus + d + n) % n;
    this.render();
  }

  private adjust(d: number): void {
    const it = this.screen!.items[this.focus];
    if (!it) return;
    if (it.kind === 'slider') it.set(Math.round(Math.min(it.max, Math.max(it.min, it.get() + d * it.step)) * 100) / 100);
    else if (it.kind === 'toggle') it.set(!it.get());
    else if (it.kind === 'choice') {
      const i = it.options.findIndex((o) => o.value === it.get());
      it.set(it.options[(i + d + it.options.length) % it.options.length].value);
    } else return;
    this.render();
  }

  private activate(): void {
    const it = this.screen?.items[this.focus];
    if (!it) return;
    if (!it.kind || it.kind === 'button') it.action();
    else this.adjust(1);
  }

  private back(): void {
    this.screen?.onBack?.();
  }

  private value(it: Item): string {
    if (it.kind === 'toggle') return it.get() ? 'On' : 'Off';
    if (it.kind === 'slider') return `${it.get().toFixed(1)}×`;
    if (it.kind === 'choice') return it.options.find((o) => o.value === it.get())?.label ?? '';
    return '';
  }

  /** Tells the player why a controller might not be showing up. */
  private padNote(): string {
    if (this.pad()) return '';
    if (padsBlocked()) return '<p class="padnote">This window blocks controllers. Use keyboard and mouse here, or play the desktop app.</p>';
    return '<p class="padnote">Using a controller? Click the game once, then press any button on it.</p>';
  }

  private render(): void {
    const s = this.screen!;
    const items = s.items
      .map((it, i) => {
        const val = it.kind && it.kind !== 'button' ? `<span class="val">‹ ${this.value(it)} ›</span>` : '';
        const hint = (!it.kind || it.kind === 'button') && it.hint ? `<span class="ihint">${it.hint}</span>` : '';
        return `<button class="item ${i === this.focus ? 'on' : ''}" data-i="${i}"><span class="ilabel">${it.label}</span>${val}${hint}</button>`;
      })
      .join('');
    const g = this.glyphs;
    const back = s.onBack ? ` · ${backKey(g)} back` : '';
    this.el.innerHTML = `<div class="frame ${s.wide ? 'wide' : ''}">
      <h1>${s.title}</h1>${s.sub ? `<p class="sub">${s.sub}</p>` : ''}
      ${s.body ? `<div class="mbody">${s.body()}</div>` : ''}
      <div class="items">${items}</div>
      <p class="mhint">${confirmKey(g)} select${back}</p>${this.padNote()}</div>`;
    this.el.querySelectorAll<HTMLButtonElement>('.item').forEach((b) => {
      const i = Number(b.dataset.i);
      b.addEventListener('mouseenter', () => {
        if (this.focus !== i) {
          this.focus = i;
          this.el.querySelectorAll('.item').forEach((x, j) => x.classList.toggle('on', j === i));
        }
      });
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.focus = i;
        const it = this.screen!.items[i];
        if (!it.kind || it.kind === 'button') it.action();
        else this.adjust(1);
      });
    });
  }
}
