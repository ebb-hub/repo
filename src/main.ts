import '@fontsource/limelight';
import '@fontsource/poiret-one';
import '@fontsource/josefin-sans/400.css';
import '@fontsource/josefin-sans/600.css';
import '@fontsource/josefin-sans/700.css';
import './ui/style.css';
import './ui/base.css';
import { applyResult, loadCampaign, newCampaign, saveCampaign, type Campaign, type Mission } from './game/campaign';
import type { Soldier } from './game/soldier';
import { loadAssets } from './three/assets';
import { BattleView } from './three/BattleView';
import { SpireView } from './three/SpireView';
import { Stage } from './three/stage';
import { gpuInfo } from './three/quality';
import { playTransit } from './three/TransitView';
import { BaseView } from './ui/base';

const shell = document.getElementById('shell')!;
const baseRoot = document.getElementById('base')!;
const transitRoot = document.getElementById('transit')!;
const stageRoot = document.getElementById('stage3d')!;
const loader = document.getElementById('loader')!;

let campaign: Campaign;
let base: BaseView;
let stage: Stage;
let spire: SpireView;
let battle: BattleView | null = null;

function showBase(report?: string[], intro = false): void {
  spire.populate(campaign);
  stage.show(spire);
  base.show(report, intro);
}

async function launch(mission: Mission, soldiers: Soldier[]): Promise<void> {
  base.hide();
  stage.hide();
  await playTransit(stage, transitRoot, mission, soldiers);
  shell.style.display = '';
  battle ??= new BattleView(document.getElementById('game')!);
  battle.start({
    mission,
    // Fresh copies so the battle can't change campaign data until the result is applied.
    soldiers: soldiers.map((s) => JSON.parse(JSON.stringify(s)) as Soldier),
    onEnd: (result) => {
      const notes = applyResult(campaign, result);
      saveCampaign(campaign);
      battle?.stop();
      shell.style.display = 'none';
      showBase(notes);
    },
  });
  if (import.meta.env.DEV) (window as unknown as { __battle: BattleView }).__battle = battle;
}

async function boot(): Promise<void> {
  const bar = loader.querySelector<HTMLElement>('.transit-bar i');
  await Promise.all([
    // Canvas text uses these fonts, so they must be ready first.
    ...['20px "Limelight"', '20px "Poiret One"', '14px "Josefin Sans"', 'bold 14px "Josefin Sans"'].map((f) => document.fonts.load(f)),
    loadAssets((done, total) => bar && (bar.style.width = `${(done / total) * 100}%`)),
  ]);
  loader.remove();
  const saved = loadCampaign();
  campaign = saved ?? newCampaign();
  saveCampaign(campaign);
  shell.style.display = 'none';
  stage = new Stage(stageRoot);
  if (import.meta.env.DEV) Object.assign(window, { __stage: stage });
  spire = new SpireView(stage.renderer.domElement, (room) => base.setRoom(room));
  base = new BaseView(baseRoot, campaign, {
    onLaunch: (m, s) => void launch(m, s),
    gpu: gpuInfo(stage.renderer),
    onNewCampaign: () => {
      campaign = newCampaign();
      saveCampaign(campaign);
      base.setCampaign(campaign);
      showBase(undefined, true);
    },
    onView: (room, panelOpen) => spire.setFocus(room, panelOpen),
    onChange: () => spire.populate(campaign),
    onBadges: (b) => spire.setBadges(b),
  });
  showBase(undefined, !saved);
}

void boot();
