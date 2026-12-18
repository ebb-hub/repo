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
import { CLASSES, CLASS_ORDER, DEFAULT_BUILD, buildName, type Build, type ClassId } from './game/classes';
import { loadSave, writeSave } from './game/save';
import { WAVES } from './game/rules';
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
  const save = loadSave();
  menu.open(
    {
      title: 'Blades of Sharn',
      sub: 'The Emerald Claw has come for the Cogsworth Terrace',
      items: [
        { label: 'New Game', hint: 'Choose your class and your squad', action: () => classScreen({ ...DEFAULT_BUILD }) },
        {
          label: 'Load',
          hint: save ? `${buildName(save.build)} · ${WAVES[Math.min(save.wave, WAVES.length - 1)].title}` : 'No saved game yet',
          action: () => (save ? howToPlay('campaign', save.build, save.wave, () => mainMenu(1)) : undefined),
        },
        { label: 'Training Yard', hint: 'Learn to fight, one move at a time', action: () => howToPlay('tutorial', DEFAULT_BUILD, 0, () => mainMenu(2)) },
        { label: 'Controls', action: () => menu.open(controlsScreen(() => mainMenu(3))) },
        { label: 'Settings', action: () => menu.open(settingsScreen(() => mainMenu(4))) },
        { label: 'Exit', action: exitGame },
      ],
    },
    focus,
  );
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** New game: your class, a multiclass dip, and a class for each of the two squad mates. */
function classScreen(b: Build, focus = 0): void {
  const options = CLASS_ORDER.map((id) => ({ value: id, label: CLASSES[id].name }));
  const card = (id: ClassId, role: string, body: string) =>
    `<div class="ccard" style="--c:${hex(CLASSES[id].color)}"><div class="crole">${role}</div><div class="cname">${CLASSES[id].name}</div>${body}</div>`;
  menu.open(
    {
      title: 'New Game',
      sub: 'Your Ronin keeps his katana and revolver. A class adds a power and a trait; a dip adds a second trait.',
      wide: true,
      body: () => {
        const m = CLASSES[b.main];
        const you = card(
          b.main,
          'Your class',
          `<p class="cblurb">${m.blurb}</p><p><b>${m.power.name}</b> (${m.power.cost} Focus) · ${m.power.text}</p><p><b>${m.trait.name}</b> · ${m.trait.text}</p>` +
            (b.dip ? `<p class="cdip"><b>Dip: ${CLASSES[b.dip].trait.name}</b> (${CLASSES[b.dip].name}) · ${CLASSES[b.dip].trait.text}</p>` : '<p class="cdip">No multiclass dip.</p>'),
        );
        const mates = b.allies
          .map((id, i) => {
            const a = CLASSES[id].ally;
            return card(id, `Squad ${i === 0 ? '← left' : '→ right'}`, `<p class="cblurb">${a.name} · ${a.title}</p><p><b>${a.ability.name}</b> · ${a.ability.text}</p>`);
          })
          .join('');
        return `<div class="cgrid">${you}${mates}</div>`;
      },
      items: [
        { kind: 'choice', label: 'Your class', options, get: () => b.main, set: (v) => {
          b.main = v as ClassId;
          if (b.dip === b.main) b.dip = null;
        } },
        {
          kind: 'choice',
          label: 'Multiclass dip',
          options: [{ value: 'none', label: 'None' }, ...options],
          get: () => b.dip ?? 'none',
          set: (v) => (b.dip = v === 'none' || v === b.main ? null : (v as ClassId)),
        },
        { kind: 'choice', label: 'Squad mate (d-pad ←)', options, get: () => b.allies[0], set: (v) => (b.allies[0] = v as ClassId) },
        { kind: 'choice', label: 'Squad mate (d-pad →)', options, get: () => b.allies[1], set: (v) => (b.allies[1] = v as ClassId) },
        { label: 'Begin', hint: 'To the Cogsworth Terrace', action: () => howToPlay('campaign', b, 0, () => classScreen(b, 4)) },
        { label: 'Back', action: () => mainMenu(0) },
      ],
      onBack: () => mainMenu(0),
    },
    focus,
  );
}

/** The desktop app closes its window; a browser tab can only be closed by the player. */
function exitGame(): void {
  const tauri = (window as unknown as { __TAURI__?: { window?: { getCurrentWindow?: () => { close: () => Promise<void> } } } }).__TAURI__;
  const win = tauri?.window?.getCurrentWindow?.();
  if (win) {
    void win.close();
    return;
  }
  window.close();
  menu.open({ title: 'Farewell', sub: 'Close this tab whenever you like. Sharn will wait.', items: [{ label: 'Back to the menu', action: () => mainMenu(5) }], onBack: () => mainMenu(5) });
}

/** The controller diagram, shown before every fight so nobody starts blind. */
function howToPlay(mode: Mode, build: Build, wave: number, back: () => void): void {
  menu.open(controlsScreen(back, { label: mode === 'tutorial' ? 'Start training' : wave > 0 ? 'Resume the fight' : 'Start the fight', action: () => begin(mode, build, wave) }));
}

let current: { build: Build; wave: number } = { build: DEFAULT_BUILD, wave: 0 };

function begin(mode: Mode, build: Build = DEFAULT_BUILD, wave = 0): void {
  if (!game) return;
  sfx.init();
  menu.close();
  current = { build: { ...build, allies: [...build.allies] }, wave };
  game.start(mode, current.build, wave);
  if (currentGlyphs() === 'kbm') game.input.requestLock();
}

function restart(mode: Mode | null, wave = 0): void {
  try {
    if (mode) sessionStorage.setItem(AUTOSTART, JSON.stringify({ mode, build: current.build, wave }));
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
        ...(g.mode === 'campaign'
          ? [
              {
                label: 'Save game',
                hint: 'Resumes from the start of this wave',
                action: () => {
                  const ok = writeSave(current.build, Math.max(0, g.wave));
                  g.hud.popup(ok ? 'GAME SAVED' : 'Could not save here', ok ? 'good' : 'info');
                  resume();
                },
              },
            ]
          : []),
        { label: g.mode === 'campaign' ? 'Restart the wave' : 'Restart', action: () => restart(g.mode, Math.max(0, g.wave)) },
        { label: 'Leave the fight', hint: 'Back to the main menu', action: () => restart(null) },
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
    result === 'won' ? 'Varrus is cut down and the Claw driven from the terrace' : result === 'lost' ? 'The Claw holds the terrace' : 'Ves and Bulwark are ready when you are';
  menu.open({
    title,
    sub,
    body: result === 'trained' ? undefined : () => statsTable(g.stats),
    items:
      result === 'trained'
        ? [
            { label: 'Start a new game', action: () => restart(null) },
            { label: 'Train again', action: () => restart('tutorial') },
            { label: 'Main menu', action: () => restart(null) },
          ]
        : [
            { label: 'Fight again', action: () => restart('campaign', 0) },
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
  // Every new wave is a checkpoint.
  game.onWave = (w) => {
    if (game!.mode === 'campaign') {
      current.wave = w;
      writeSave(current.build, w);
    }
  };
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
  let resume: { mode?: Mode; build?: Build; wave?: number } | null = null;
  try {
    resume = auto ? JSON.parse(auto) : null;
  } catch {
    resume = null;
  }
  if (resume?.mode === 'campaign' || resume?.mode === 'tutorial') begin(resume.mode, resume.build ?? DEFAULT_BUILD, resume.wave ?? 0);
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
(window as unknown as { begin: (m: Mode, b?: Build, w?: number) => void }).begin = begin;

boot().catch((err) => {
  loadingEl.textContent = `Could not start: ${err instanceof Error ? err.message : String(err)}`;
  console.error(err);
});
