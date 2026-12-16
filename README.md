# Sharn Tactics

A turn-based squad tactics game in the spirit of XCOM, set in the Art Deco towers of Sharn (Eberron), seen from an angled isometric camera.
It runs in a web browser and can be packaged as a desktop app for Windows, macOS, and Linux.

## Play it

```bash
npm install
npm run dev        # open http://localhost:5173
```

### Controls

| Action | How |
| --- | --- |
| Select a soldier | Click them, click their card, or press **Tab** |
| Move | Click a lit tile. Teal costs one action, amber is a dash that uses both |
| Attack | Click an enemy to preview the hit chance, click again to fire |
| Abilities | Buttons in the bottom bar, or keys **1–9** |
| Cancel | **Esc** or right-click |
| Camera | Scroll wheel to zoom, **WASD**/arrow keys or right-drag to pan |
| End turn | **Enter** or the End Turn button |

### Rules in brief

- Each soldier has two actions per turn. Attacking ends the soldier's turn.
- Half cover is −20 to hit, full cover −40. Cover only counts on the side facing the attacker.
- A target with no cover toward the attacker is **flanked**: +40% crit chance.
- Overwatch fires at the first enemy that moves in sight, at 70% of normal aim.
- Enemy squads stay put until they spot your squad, then scramble for cover.

## Desktop app

The desktop build uses [Tauri](https://tauri.app). To build on your own machine you need Rust and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/) for your OS, then:

```bash
npm run tauri dev      # desktop window with hot reload
npm run tauri build    # installer in src-tauri/target/release/bundle
```

Or run the **Desktop build** workflow from the GitHub Actions tab (or push a tag like `v0.1.0`)
to get Windows, macOS, and Linux installers on a draft GitHub release.

## Project layout

```
src/game/      Rules: grid, line of sight, cover, combat, turns, enemy AI (no rendering)
src/data/      Classes, enemies, abilities, maps, and all setting names
src/scenes/    Phaser scene that draws the battlefield and plays animations
src/ui/        HTML/CSS interface (Art Deco styling) and theme colors
tests/         Vitest tests for the rules
src-tauri/     Desktop app wrapper
```

`npm test` runs the rules tests. `npm run build` type-checks and builds the web version into `dist/`.

## About the setting

Eberron and its factions belong to Wizards of the Coast, and the Blood Hunter class belongs to Critical Role.
This is a personal fan project. All setting-specific names are kept in `src/data/` so they can be swapped
for an original setting before any public release.

## Roadmap

1. ✅ Foundation and one playable battle (this version)
2. All D&D base classes plus Artificer and Blood Hunter, with ability trees; enemies from the Emerald Claw,
   the Cults of the Dragon Below, the Pure Flame, and the Aurum
3. The Sharn tower base: research, roster, promotions, injuries, gear, and a district mission map
4. Visual-novel story layer with branching choices and multiple endings
