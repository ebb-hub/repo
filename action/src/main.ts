import '@fontsource/limelight';
import '@fontsource/poiret-one';
import '@fontsource/josefin-sans/400.css';
import '@fontsource/josefin-sans/700.css';
import './ui/style.css';
import { loadAssets } from '../../src/three/assets';
import { sfx } from './game/audio';
import { Game } from './game/game';
import { listPads, padFamily, type Glyphs } from './game/input';
import { saveSettings, settings } from './game/settings';
import { diagramFor } from './ui/diagram';
import { Hud, statsTable } from './ui/hud';
import { Menu, type Screen } from './ui/menu';

const canvas = document.getElementById('view') as HTMLCanvasElement;
// The menu listens first, so its keys never reach the game behind it.
const menu = new Menu(document.body);
const hud = new Hud(document.body);

const loading = document.createElement('div');
loading.className = 'screen title-screen';
loading.innerHTML = `<div class="frame"><div class="logo">Blades of Sharn</div>
  <div class="tag">An Eberron action game · Art Deco Sharn</div>
  <div class="loading">Loading figures…</div></div>`;
document.body.appendChild(loading);
const loadingEl = loading.querySelector('.loading') as HTMLElement;

let game: Game | null = null;
type Mode = 'campaign' | 'tutorial';
const AUTOSTART = 'blades-of-sharn-autostart';

// Controllers only reach a focused page: take focus on any click.
addEventListener('pointerdown', () => window.focus());
// Audio unlocks on the first click or key press (browsers don't count controller buttons).
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => sfx.init(), { capture: true });

/** Button pictures for whatever is plugged in: a pad's family (or the player's choice), else keyboard. */
function currentGlyphs(): Glyphs {
  const p = listPads()[0];
  if (p) return settings.glyphs === 'auto' ? padFamily(p.id) : settings.glyphs;
  return 'kbm';
}

// ------------------------------------------------------------ screens

let layout: Glyphs = 'kbm';
function controlsScreen(back: () => void, then?: { label: string; action: () => void }): Screen {
  layout = currentGlyphs();
  return {
    title: then ? 'How to Play' : 'Controls',
    sub: then ? 'Built for a controller · keyboard and mouse work too' : undefined,
    wide: true,
    body: () => diagramFor(layout),
    items: [
      ...(then ? [{ label: then.label, action: then.action }] : []),
      {
        kind: 'choice' as const,
        label: 'Layout',
        options: [
          { value: 'xbox', label: 'Xbox' },
          { value: 'ps', label: 'PlayStation' },
          { value: 'kbm', label: 'Keyboard & mouse' },
        ],
        get: () => layout,
        set: (v: string) => (layout = v as Glyphs),
      },
      { label: 'Back', action: back },
    ],
    onBack: back,
  };
}

function settingsScreen(back: () => void): Screen {
  const done = () => {
    saveSettings();
    back();
  };
  return {
    title: 'Settings',
    items: [
      { kind: 'slider', label: 'Camera speed', min: 0.4, max: 2.5, step: 0.1, get: () => settings.sens, set: (v) => (settings.sens = v) },
      { kind: 'toggle', label: 'Invert camera Y', get: () => settings.invertY, set: (v) => (settings.invertY = v) },
      { kind: 'toggle', label: 'Controller rumble', get: () => settings.rumble, set: (v) => (settings.rumble = v) },
      {
        kind: 'choice',
        label: 'Button pictures',
        options: [
          { value: 'auto', label: 'Match my controller' },
          { value: 'xbox', label: 'Xbox' },
          { value: 'ps', label: 'PlayStation' },
        ],
        get: () => settings.glyphs,
        set: (v) => (settings.glyphs = v as typeof settings.glyphs),
      },
      { label: 'Done', action: done },
    ],
    onBack: done,
  };
}

function mainMenu(focus = 0): void {
  menu.open(
    {
      title: 'Blades of Sharn',
      sub: 'The Emerald Claw has come for the Cogsworth Terrace',
      items: [
        { label: 'Training Yard', hint: 'Learn to fight, one move at a time', action: () => howToPlay('tutorial') },
        { label: 'The Cogsworth Terrace', hint: 'Four waves and a Bone Knight', action: () => howToPlay('campaign') },
        { label: 'Controls', action: () => menu.open(controlsScreen(() => mainMenu(2))) },
        { label: 'Settings', action: () => menu.open(settingsScreen(() => mainMenu(3))) },
      ],
    },
    focus,
  );
}

/** The controller diagram, shown before every fight so nobody starts blind. */
function howToPlay(mode: Mode): void {
  menu.open(controlsScreen(() => mainMenu(mode === 'tutorial' ? 0 : 1), { label: mode === 'tutorial' ? 'Start training' : 'Start the fight', action: () => begin(mode) }));
}

function begin(mode: Mode): void {
  if (!game) return;
  sfx.init();
  menu.close();
  game.start(mode);
  if (currentGlyphs() === 'kbm') game.input.requestLock();
}

function restart(mode: Mode | null): void {
  try {
    if (mode) sessionStorage.setItem(AUTOSTART, mode);
  } catch {
    /* without storage, the player lands on the menu instead */
  }
  location.reload();
}

function pauseMenu(focus = 0): void {
  const g = game!;
  const resume = () => g.setPaused(false);
  menu.open(
    {
      title: 'Paused',
      items: [
        { label: 'Resume', action: resume },
        { label: 'Controls', action: () => menu.open(controlsScreen(() => pauseMenu(1))) },
        { label: 'Settings', action: () => menu.open(settingsScreen(() => pauseMenu(2))) },
        ...(g.mode === 'tutorial'
          ? [
              {
                label: 'Skip this lesson',
                action: () => {
                  g.tutorial?.skip();
                  resume();
                },
              },
            ]
          : []),
        { label: 'Restart', action: () => restart(g.mode) },
        { label: 'Quit to main menu', action: () => restart(null) },
      ],
      onBack: resume,
    },
    focus,
  );
}

function endScreen(result: 'won' | 'lost' | 'trained'): void {
  const g = game!;
  if (document.pointerLockElement) document.exitPointerLock();
  const title = result === 'won' ? 'Sharn Endures' : result === 'lost' ? 'The Bell Falls Silent' : 'Training Complete';
  const sub =
    result === 'won' ? 'Varrus is cut down and the Claw driven from the terrace' : result === 'lost' ? 'The Mourning Toll has rung its last' : 'Ves and Bulwark are ready when you are';
  menu.open({
    title,
    sub,
    body: result === 'trained' ? undefined : () => statsTable(g.stats),
    items:
      result === 'trained'
        ? [
            { label: 'Fight on the Terrace', action: () => restart('campaign') },
            { label: 'Train again', action: () => restart('tutorial') },
            { label: 'Main menu', action: () => restart(null) },
          ]
        : [
            { label: 'Fight again', action: () => restart('campaign') },
            { label: 'Main menu', action: () => restart(null) },
          ],
  });
}

// ------------------------------------------------------------ boot

canvas.addEventListener('click', () => {
  if (game && game.state === 'play' && !game.paused && !game.input.locked) game.input.requestLock();
});
document.addEventListener('pointerlockchange', () => {
  if (game && !document.pointerLockElement && game.state === 'play' && !game.paused && game.input.device === 'kbm') game.setPaused(true);
});

async function boot(): Promise<void> {
  await loadAssets((done, total) => (loadingEl.textContent = `Loading figures… ${done}/${total}`));
  game = new Game(canvas, hud);
  game.onPause = (p) => (p ? pauseMenu() : menu.close());
  game.onEnd = endScreen;
  (window as unknown as { game: Game; menu: Menu }).game = game;
  (window as unknown as { menu: Menu }).menu = menu;
  loading.remove();
  let auto: string | null = null;
  try {
    auto = sessionStorage.getItem(AUTOSTART);
    sessionStorage.removeItem(AUTOSTART);
  } catch {
    /* no storage: go to the menu */
  }
  if (auto === 'campaign' || auto === 'tutorial') begin(auto);
  else mainMenu();

  let last = performance.now();
  let lastGlyphs = '';
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (menu.isOpen) menu.tick(dt);
    hud.root.classList.toggle('in-menu', menu.isOpen || game!.state === 'menu');
    // Redraw a menu when a controller is plugged in or out, so its pictures follow.
    const gl = currentGlyphs();
    if (gl !== lastGlyphs) {
      lastGlyphs = gl;
      menu.glyphs = gl;
      menu.refresh();
    }
    // Tests drive the clock themselves; see window.step below.
    if (!(window as unknown as { manualClock?: boolean }).manualClock) game!.update(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Test hook: advance the game by `n` frames of `dt` seconds with the render loop stopped, drawing only the last. */
(window as unknown as { step: (n: number, dt?: number) => void }).step = (n, dt = 1 / 60) => {
  for (let i = 0; i < n; i++) game?.update(dt, i === n - 1);
};
(window as unknown as { begin: (m: Mode) => void }).begin = begin;

boot().catch((err) => {
  loadingEl.textContent = `Could not start: ${err instanceof Error ? err.message : String(err)}`;
  console.error(err);
});
