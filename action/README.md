# Blades of Sharn

An over-the-shoulder action game with a squad, set on an Art Deco rooftop in Sharn (Eberron) at golden hour.
It lives beside the tactics game in this repository and borrows its Quaternius CC0 figures, animations,
and Art Deco kit (`../src/three`), so the two share one look.

This is an early playable prototype: a main menu, a 12-lesson Training Yard, and one arena with four waves and a boss.
It is built for a controller first.

## Play it

```bash
npm install          # once, at the repository root
cd action
npm run dev          # open http://localhost:5174
```

It's built for a controller. Xbox (XInput) and PlayStation (DualShock / DualSense) pads both work. Plug one in and press a
button: menus, the controller diagram and every on-screen prompt switch to that pad's buttons (Settings can force Xbox or
PlayStation pictures). Pads rumble on hits and deflects. With keyboard and mouse, click the window to capture the mouse.

The main menu leads to the **Training Yard** (lessons against House Cannith sparring constructs, one move at a time) or
**The Cogsworth Terrace** (the fight). A controller diagram is shown before either starts and is also under Controls.
Settings has camera speed, invert Y, rumble and button pictures, kept between visits.

## Controls

| Action | Xbox | PlayStation | Keyboard and mouse |
| --- | --- | --- | --- |
| Move / sprint | Left stick / click L3 | Left stick / click L3 | WASD / Shift |
| Camera | Right stick | Right stick | Mouse |
| Strike (chains up to 4) | RB | R1 | Left click |
| Heavy (hold to charge) | RT | R2 | F |
| Guard, tap to deflect | LB | L1 | Right click |
| Dodge | A | ✕ | Space |
| Lock on (flick to switch) | R3 | R3 | Q or middle click |
| Ves: Frost Lattice | X | □ | 1 |
| Bulwark: Seismic Hammer | Y | △ | 2 |
| Tag Team takedown | B | ○ | E |
| Blade Focus (hold) | LT | L2 | V |
| Skip a lesson | View | Share | Tab |
| Pause | Menu | Options | Esc |

In menus: d-pad or left stick to move, A / ✕ to select, B / ○ to go back.

## How the combat works

- **Posture.** Every fighter has a posture bar as well as health. Strikes and deflects fill an enemy's posture.
  When it fills they're **broken**: down on one knee with a gold ◆ over them. Strike to **execute** them in a
  cinematic deathblow that cuts them in two (a boss loses a big chunk of health instead).
- **Deflect.** Tap guard just before a blow lands. A glint on the enemy's blade marks the moment. A deflect costs
  you nothing, hurts their posture, and turns your next strike into a **riposte**. Holding guard only blocks,
  which fills *your* posture until your guard breaks.
- **Perilous attacks** flash a red ! and ring a brass chime. You can't block or deflect them, so dodge.
- **Dodge** has invulnerable frames. Dodging at the last moment is a **perfect dodge**: time slows and your
  next strike is a riposte. Strike late in a dodge for a dashing cut.
- **Freeflow.** Strikes home in on the enemy you're pushing toward, closing gaps of several metres,
  so you can flow from foe to foe across a crowd. Enemies take turns: only two swing at you at once.
  They also guard, and a fully charged heavy strike breaks their guard.
- **Rally.** Part of the health you lose stays orange on the bar for a few seconds. Hit back to win it back.
- **Squad combos.** Ves's Frost Lattice makes a target **Brittle**, so your next strike **SHATTERS** it for triple damage.
  Bulwark's Seismic Hammer **Staggers** everyone it lands on, and a heavy strike on a staggered foe **CRUSHES** their posture.
  A **Tag Team** takedown (35 Focus) has you and a squad mate finish a foe together.
- **Focus** fills as you fight well. **Blade Focus** (40 Focus) nearly stops time. Aim the cut line with the mouse or
  right stick and click to cut. A foe that is broken, low, or nearly broken is severed along your line, and you
  siphon health from the shard they carry.
- **The Mourning Toll.** When you fall, a bell tolls and you rise again. Each toll makes you hit harder but lowers
  your maximum health. The fourth time you fall, the run ends.
- **Combo ranks** climb in jazz-club slang: Snappy, Swell, Ritzy, The Bee's Knees, The Cat's Pajamas.

All the tuning numbers (windows, damage, posture, the enemy attack tables, waves) are in
[`src/game/rules.ts`](src/game/rules.ts). They're covered by tests in `tests/`, which run with the root `npm test`.

## Code map

| File | What it does |
| --- | --- |
| `src/game/rules.ts` | Combat rules and tables (pure, unit tested) |
| `src/game/game.ts` | The fight: hit resolution, time effects, executions, Blade Focus, tag team, waves |
| `src/game/hero.ts` | The player character's state machine |
| `src/game/foe.ts` | Enemy AI with attack tokens, guards, telegraphs, posture breaks |
| `src/game/ally.ts` | Squad mates and their abilities |
| `src/game/camera.ts` | Over-the-shoulder camera, lock-on, shake, cinematic shots |
| `src/game/fx.ts` | Sparks, rings, blade trails, afterimages, cutting bodies in two |
| `src/game/audio.ts` | Synthesised sound effects (no audio files) |
| `src/game/input.ts` | Keyboard, mouse and gamepad with input buffering and rumble |
| `src/game/arena.ts` | The Cogsworth Terrace and the city around it |
| `src/game/tutorial.ts` | The Training Yard lessons |
| `src/game/settings.ts` | Player settings saved in the browser |
| `src/ui/menu.ts` | Controller-driven menus |
| `src/ui/diagram.ts` | The drawn Xbox / PlayStation controller diagram |
| `src/ui/` | Art Deco HUD, button prompts |

## Desktop build (Windows .exe)

The **Action game desktop build** workflow in GitHub Actions builds installers for Windows, macOS and Linux.
Run it from the Actions tab, or push a tag such as `action-v0.1.0`. It attaches them to a draft release.
To build locally you need Rust and the [Tauri prerequisites](https://tauri.app/start/prerequisites/), then:

```bash
cd action
npm run tauri build
```
