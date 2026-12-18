# Blades of Sharn

An over-the-shoulder action game with a squad, set on an Art Deco rooftop in Sharn (Eberron) at golden hour.
It lives beside the tactics game in this repository and borrows its Quaternius CC0 figures, animations,
and Art Deco kit (`../src/three`), so the two share one look.

You play the Ronin of Sharn: part samurai, part gunslinger, part inquisitive. He wears a long duster and a wide hat,
carries a katana on his hip and a revolver in a cross-draw holster.

This is an early playable prototype: a main menu, an 18-lesson Training Yard, and one arena with four waves and a boss.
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

The main menu has **New Game**, **Load**, the **Training Yard** (lessons against House Cannith sparring constructs,
one move at a time), Controls, Settings and **Exit**. A controller diagram is shown before every fight.
Settings has camera speed, invert Y, rumble and button pictures, kept between visits.

**New Game** picks your build: a main class, an optional multiclass dip, and a class for each of your two squad
mates. Every new wave is a checkpoint that saves itself, and the pause menu can **save**, restart the wave, or
**leave the fight**. **Load** resumes from the start of the saved wave.

## Classes

The Ronin always fights with his katana and revolver. All twelve Player's Handbook classes and Eberron's artificer
are in (`src/game/classes.ts`). Your **main class** gives a **class power** (d-pad up, G; costs Focus) and a
**trait**; a **multiclass dip** adds a second trait. A squad mate's class sets who they are, how they fight (at range
or up close) and the ability you call with the d-pad.

| Class | Your power | Trait | As a squad mate |
| --- | --- | --- | --- |
| Artificer | Infuse Rounds: reload, next shots freeze | Chambers recharge faster | Ves: Frost Lattice (Brittle) |
| Barbarian | Rage: hit harder, take half | +25 health | Grukk: Earthsplitter (Stagger) |
| Bard | Cutting Words: stagger foes nearby | Combo lasts longer | Lirien: Mocking Verse (Marked) |
| Cleric | Healing Word: heal you and the squad | Rally heals more | Mother Ilsa: Flame of Mercy (heal) |
| Druid | Thorn Snare: root foes nearby | Slow regeneration | Thessa: Grasping Vines (Stagger) |
| Fighter | Action Surge: everything faster | +15% damage | Bulwark: Seismic Hammer (Stagger) |
| Monk | Patient Defence: every parry perfect | Longer dodges, wider perfect dodge | Kaito: Stunning Strike (Stagger) |
| Paladin | Divine Smite: next heavy burns for triple | Cheaper blocks | Sir Aldren: Aura of Warding (ward) |
| Ranger | Hunter's Mark | Stronger shots | Wren: Hunter's Mark (Marked) |
| Rogue | Sneak Attack: next 3 hits critical | Stronger ripostes and counters | Vex: Smoke Bomb (Stagger) |
| Sorcerer | Chaos Bolt: two freezing bolts | Focus fills faster | Kael: Chaos Bolt (posture blast) |
| Warlock | Eldritch Blast: three force bolts | Kills heal | Mordren: Eldritch Blast (posture blast) |
| Wizard | Slow: time crawls for 4 seconds | Blade Focus drains slower | Mira: Cone of Cold (Brittle) |

**Marked** foes take 50% more from everything. The Training Yard always uses Ves and Bulwark.

## Controls

| Action | Xbox | PlayStation | Keyboard and mouse |
| --- | --- | --- | --- |
| Move / sprint | Left stick / click L3 | Left stick / click L3 | WASD / Shift |
| Camera | Right stick | Right stick | Mouse |
| Strike (chains up to 4) | RB | R1 | Left click |
| Heavy (hold to charge) · Takedown | RT | R2 | F |
| Guard, tap to parry | LB | L1 | Right click |
| Next stance | Y | △ | C |
| Dodge | A | ✕ | Space |
| Lock on (flick to switch) | R3 | R3 | Q or middle click |
| Quickdraw (hold to fan) | X | □ | R |
| Class power | D-pad up | D-pad up | G |
| Squad mate abilities | D-pad left / right | D-pad left / right | 1 / 2 |
| Tag Team takedown | B | ○ | E |
| Blade Focus (hold): cut / shoot | LT, then RB / RT | L2, then R1 / R2 | V, then click / F or R |
| Skip a lesson | View | Share | Tab |
| Pause | Menu | Options | Esc |

In menus: d-pad or left stick to move, A / ✕ to select, B / ○ to go back.

## How the combat works

- **Posture.** Every fighter has a posture bar as well as health. Strikes and deflects fill an enemy's posture.
  When it fills they're **broken**: down on one knee with a gold ◆ over them. Strike to **execute** them in a
  cinematic deathblow that cuts them in two (a boss loses a big chunk of health instead).
- **Parry.** Tap guard just before a blow lands. A diamond lights over an enemy winding up at you and flashes
  white in the parry window, so you can parry someone behind you too. A parry costs you nothing, hurts their
  posture, and turns your next strike into a **riposte**. Parries in a row build a **parry chain**: each one hits
  their posture harder, up to double. Holding guard only blocks, which fills *your* posture until it breaks.
  - **Perfect parry.** At the last instant: time slows and the Ronin **cuts back on his own**.
- **Stances.** Three ways to hold the blade, changed at any time with Y / △ / C. Each changes the sword and the gun:
  - **Anvil** (orange): slow, crushing cuts, a fast heavy charge, cheaper blocks; the revolver fires slugs that rock posture.
  - **Mirror** (teal, where you start): the widest parry window and stronger parries. A perfect parry even turns a
    perilous attack.
  - **Tempest** (violet): quick, wide sweeps that glide up to ten metres to the next foe; fanned shots ricochet.
- **Perilous attacks** flash a red ! and ring a brass chime. You can't block or parry them (except with a perfect parry in Mirror), so dodge.
- **Dodge** has invulnerable frames. Dodging at the last moment is a **perfect dodge**: time slows and your
  next strike is a riposte. Strike late in a dodge for a dashing cut.
- **Freeflow.** Strikes glide to the enemy you're pushing toward, closing gaps of several metres,
  so you can flow from foe to foe across a crowd. Every 8 hits without being struck charges a **Takedown**:
  the combo counter glows, and the heavy button glides to a foe and finishes it in one stroke. Enemies take turns: only two swing at you at once.
  They also guard, and a fully charged heavy strike breaks their guard.
- **Draw cut.** The katana goes back in its scabbard while you run. Striking from the sheath is a fast, wide
  draw cut. Guarding, charging or executing draws the blade too.
- **Quickdraw.** Tap quickdraw and the Ronin lets go of the hilt with his left hand, draws the revolver, fires
  and holsters it again. Hold the button to fan the hammer across the foes in front of you. Six dragonshard
  chambers recharge while the gun is holstered, and every deflect loads one. A shot can cut short the end of
  a sword swing or a dodge, and a strike can follow a shot straight away.
  - **Snap Shot.** Shoot a foe while it winds up a perilous attack and the attack stops cold, with a big hit
    to its posture. A perilous attack now has two answers: dodge it or shoot it first.
  - **Dead Calm.** Shots fired in the slow time after a perfect dodge or deflect hit much harder.
  - Bolts thrown at you can be shot out of the air.
- **Rally.** Part of the health you lose stays orange on the bar for a few seconds. Hit back to win it back.
- **Squad combos.** Ves's Frost Lattice makes a target **Brittle**, so your next strike **SHATTERS** it for triple damage.
  Bulwark's Seismic Hammer **Staggers** everyone it lands on, and a heavy strike on a staggered foe **CRUSHES** their posture.
  A **Tag Team** takedown (35 Focus) has you and a squad mate finish a foe together.
- **Focus** fills as you fight well. **Blade Focus** (40 Focus) nearly stops time. Aim the cut line with the mouse or
  right stick and click to cut. A foe that is broken, low, or nearly broken is severed along your line, and you
  siphon health from the shard they carry. Pull the heavy trigger instead to fire the revolver: every shot in Blade
  Focus is a Dead Calm shot, and each one goes to the next foe in line.
- **Falling.** If you go down, the wave starts again from the top with everyone at full health.
- **Combo ranks** climb in jazz-club slang: Snappy, Swell, Ritzy, The Bee's Knees, The Cat's Pajamas.

All the tuning numbers (windows, damage, posture, the enemy attack tables, waves) are in
[`src/game/rules.ts`](src/game/rules.ts). They're covered by tests in `tests/`, which run with the root `npm test`.

## Code map

| File | What it does |
| --- | --- |
| `src/game/rules.ts` | Combat rules and tables (pure, unit tested) |
| `src/game/game.ts` | The fight: hit resolution, time effects, executions, Blade Focus, tag team, waves |
| `src/game/hero.ts` | The player character's state machine, draw cut and quickdraw |
| `src/game/classes.ts` | The thirteen classes: powers, traits and squad mates |
| `src/game/save.ts` | The save slot |
| `src/game/outfit.ts` | The Ronin's hat, face guard, duster, scabbard and revolver, built in code; the duster tails bend each frame |
| `viewer.html`, `src/viewer.ts` | A turntable for checking the hero model (`npm run dev`, then open `/viewer.html`) |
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
