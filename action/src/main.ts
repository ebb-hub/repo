import '@fontsource/limelight';
import '@fontsource/poiret-one';
import '@fontsource/josefin-sans/400.css';
import '@fontsource/josefin-sans/700.css';
import './ui/style.css';
import { loadAssets } from '../../src/three/assets';
import { sfx } from './game/audio';
import { Game } from './game/game';
import { Hud, controlsTable } from './ui/hud';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const hud = new Hud(document.body);

const title = document.createElement('div');
title.className = 'screen title-screen';
title.innerHTML = `<div class="frame">
  <div class="logo">Blades of Sharn</div>
  <div class="tag">The Emerald Claw has come for the Cogsworth Terrace. Hold the roof with your squad.</div>
  <div class="squadline">With <b>Ves d'Cannith</b>, artificer, and <b>Bulwark</b>, warforged juggernaut</div>
  <div class="ctl">${controlsTable('kbm')}</div>
  <div class="loading">Loading figures…</div>
</div>`;
document.body.appendChild(title);
const loadingEl = title.querySelector('.loading') as HTMLElement;
const ctlEl = title.querySelector('.ctl') as HTMLElement;

let game: Game | null = null;
let ready = false;
let started = false;

/** Title screen: any key, a click, or a pad button starts; the controls table follows the device. */
function titleLoop(): void {
  if (started) return;
  const pads = navigator.getGamepads?.() ?? [];
  const pad = [...pads].find((p) => p?.connected);
  if (pad && ctlEl.dataset.dev !== 'pad') {
    ctlEl.dataset.dev = 'pad';
    ctlEl.innerHTML = controlsTable('pad');
  }
  if (ready && pad?.buttons.some((b) => b.pressed)) begin();
  requestAnimationFrame(titleLoop);
}
requestAnimationFrame(titleLoop);

function begin(): void {
  if (!ready || started || !game) return;
  started = true;
  sfx.init();
  title.remove();
  game.input.requestLock();
  game.start();
}

addEventListener('keydown', () => begin());
addEventListener('mousedown', () => begin());

// Clicking the view re-captures the mouse; losing it mid-fight (Esc) pauses.
canvas.addEventListener('click', () => {
  if (!game || !started) return;
  if (game.paused) game.setPaused(false);
  else if (!game.input.locked) game.input.requestLock();
});
document.addEventListener('pointerlockchange', () => {
  if (game && started && !document.pointerLockElement && game.state === 'play' && !game.paused && game.input.device === 'kbm') game.setPaused(true);
});

// After a win or a loss, any input restarts.
function restartWatch(): void {
  if (!game || (game.state !== 'won' && game.state !== 'lost')) return;
  location.reload();
}

async function boot(): Promise<void> {
  await loadAssets((done, total) => (loadingEl.textContent = `Loading figures… ${done}/${total}`));
  game = new Game(canvas, hud);
  (window as unknown as { game: Game }).game = game;
  ready = true;
  loadingEl.textContent = 'Press any key, click, or press a button on your controller';
  loadingEl.className = 'go';
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // Tests drive the clock themselves; see window.step below.
    if (!(window as unknown as { manualClock?: boolean }).manualClock) game!.update(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  addEventListener('keydown', (e) => {
    if (game && (game.state === 'won' || game.state === 'lost') && e.code !== 'Escape') setTimeout(restartWatch, 1200);
  });
}

/** Test hook: advance the game by `n` frames of `dt` seconds with the render loop stopped, drawing only the last. */
(window as unknown as { step: (n: number, dt?: number) => void }).step = (n, dt = 1 / 60) => {
  for (let i = 0; i < n; i++) game?.update(dt, i === n - 1);
};

boot().catch((err) => {
  loadingEl.textContent = `Could not start: ${err instanceof Error ? err.message : String(err)}`;
  console.error(err);
});
