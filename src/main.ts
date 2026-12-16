import '@fontsource/limelight';
import '@fontsource/poiret-one';
import '@fontsource/josefin-sans/400.css';
import '@fontsource/josefin-sans/600.css';
import '@fontsource/josefin-sans/700.css';
import './ui/style.css';
import Phaser from 'phaser';
import { SKYBRIDGE } from './data/maps';
import { BattleScene } from './scenes/BattleScene';
import { isoLayout } from './ui/iso';
import { COLORS } from './ui/theme';

const LAYOUT = isoLayout(SKYBRIDGE.layout[0].length, SKYBRIDGE.layout.length);

async function boot(): Promise<void> {
  // Phaser draws text onto the canvas, so the fonts must be ready first.
  await Promise.all(
    ['20px "Limelight"', '20px "Poiret One"', '14px "Josefin Sans"', 'bold 14px "Josefin Sans"'].map((f) => document.fonts.load(f)),
  );
  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: LAYOUT.width,
    height: LAYOUT.height,
    backgroundColor: COLORS.night,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    disableContextMenu: true,
    scene: [BattleScene],
  });
}

void boot();
