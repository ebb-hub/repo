/** Player settings, kept in this browser between visits. */
export type GlyphPref = 'auto' | 'xbox' | 'ps';

export interface Settings {
  /** Camera speed multiplier. */
  sens: number;
  invertY: boolean;
  rumble: boolean;
  /** Which button pictures to show for a pad; auto reads the pad's name. */
  glyphs: GlyphPref;
}

const KEY = 'blades-of-sharn-settings';
const DEFAULTS: Settings = { sens: 1, invertY: false, rumble: true, glyphs: 'auto' };

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    /* storage can be missing in private windows or embeds */
  }
  return { ...DEFAULTS };
}

export const settings: Settings = load();

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* settings then last for this visit only */
  }
}
