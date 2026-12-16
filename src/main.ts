import '@fontsource/limelight';
import '@fontsource/poiret-one';
import '@fontsource/josefin-sans/400.css';
import '@fontsource/josefin-sans/600.css';
import '@fontsource/josefin-sans/700.css';
import './ui/style.css';
import './ui/base.css';
import Phaser from 'phaser';
import { MAP_COLS, MAP_ROWS } from './data/maps';
import { applyResult, loadCampaign, newCampaign, saveCampaign, type Campaign, type Mission } from './game/campaign';
import type { Soldier } from './game/soldier';
import { BattleScene, type BattleData } from './scenes/BattleScene';
import { BaseView } from './ui/base';
import { isoLayout } from './ui/iso';
import { COLORS } from './ui/theme';
import { playTransit } from './ui/transit';

const LAYOUT = isoLayout(MAP_COLS, MAP_ROWS);
const shell = document.getElementById('shell')!;
const baseRoot = document.getElementById('base')!;
const transitRoot = document.getElementById('transit')!;

let campaign: Campaign;
let game: Phaser.Game | null = null;
let base: BaseView;

function showBattle(data: BattleData): void {
  baseRoot.style.display = 'none';
  shell.style.display = '';
  if (!game) {
    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      width: LAYOUT.width,
      height: LAYOUT.height,
      backgroundColor: COLORS.night,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      disableContextMenu: true,
    });
    game.scene.add('battle', BattleScene, true, data);
    // Lets the browser test script reach the running battle; stripped from production builds.
    if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
  } else {
    game.scene.start('battle', data);
  }
  // The canvas was measured while the battle screen was hidden; measure again once it is laid out.
  const g = game;
  requestAnimationFrame(() => g.scale.refresh());
  setTimeout(() => g.scale.refresh(), 250);
}

async function launch(mission: Mission, soldiers: Soldier[]): Promise<void> {
  base.hide();
  await playTransit(transitRoot, mission, soldiers);
  showBattle({
    mission,
    // Fresh copies so the battle can't change campaign data until the result is applied.
    soldiers: soldiers.map((s) => JSON.parse(JSON.stringify(s)) as Soldier),
    onEnd: (result) => {
      const notes = applyResult(campaign, result);
      saveCampaign(campaign);
      shell.style.display = 'none';
      game?.scene.stop('battle');
      base.show(notes);
    },
  });
}

async function boot(): Promise<void> {
  // Phaser draws text onto the canvas, so the fonts must be ready first.
  await Promise.all(
    ['20px "Limelight"', '20px "Poiret One"', '14px "Josefin Sans"', 'bold 14px "Josefin Sans"'].map((f) => document.fonts.load(f)),
  );
  const saved = loadCampaign();
  campaign = saved ?? newCampaign();
  saveCampaign(campaign);
  shell.style.display = 'none';
  base = new BaseView(baseRoot, campaign, {
    onLaunch: (m, s) => void launch(m, s),
    onNewCampaign: () => {
      campaign = newCampaign();
      saveCampaign(campaign);
      base.setCampaign(campaign);
      base.show(undefined, true);
    },
  });
  base.show(undefined, !saved);
}

void boot();
