# Sharn Tactics

> Looking for the over-the-shoulder action game? It lives in [`action/`](action/README.md).

A turn-based squad tactics game in the spirit of XCOM, set in the Art Deco towers of Sharn (Eberron), fully in 3D with a 2D interface on top.
The look borrows from undersea Art Deco (BioShock) and noir deco (Grim Fandango): brass, teal, amber light, and neon in the dark.
It runs in a web browser and can be packaged as a desktop app for Windows, macOS, and Linux.

## How a campaign works

You start in **the Ninth Spire**, your cell's tower in Sharn, shown as a 3D cutaway with every room open to the camera.
Click a room's label in the tower to open its panel; close the panel (or press Esc) to return to the whole Spire.
The crew fills the rooms: officers round the War Room's holo-table, artificers in the Workshop, hopefuls at the Recruits bar.

- **War Room**: pick one of three missions against the Emerald Claw, the Cults of the Dragon Below, the Pure Flame,
  or the Aurum, choose up to four soldiers, and board the airship.
- **Barracks**: every soldier has a dossier with race, stats, gear, abilities, and a talent tree. Soldiers level up
  to 12, a hybrid of Baldur's Gate 3 and XCOM 2: a feat or ability score improvement is guaranteed at character
  levels 4, 8, and 12 however levels are split between classes (Fighters also at class level 6, Rogues at 10),
  Extra Attack comes at 5 for martial classes, and each level you pick a talent from a promotion board.
  At class level 3 you lock into one of two subclass paths for good. Multiclass into up to three classes; the paths
  you lock in give a combo title (a Divination Wizard who becomes an Artillerist Artificer is an *Oracle of Ordnance*).
  At level 12, prestige points (one on arrival, then one every 10 XP) buy talents from the paths you turned down.
  Veteran training (+HP, +aim, +defense) can be taken at any level.
  Races include humans, elves, dwarves, halflings, gnomes, half-orcs, tieflings, and Eberron's warforged,
  changelings, shifters, and kalashtar; each has its own traits and looks.
- **Armory**: equip weapons and armor recovered from fallen enemies, buy from the quartermaster, or sell spares.
- **Workshop**: fund research that unlocks better gear, faster healing, and a fifth squad slot.
- **Recruits**: hire new soldiers of any of the 14 classes.

Soldiers who are knocked down in battle are wounded and sit out the next missions instead of dying.
The campaign saves itself in the browser.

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
| Camera | Scroll wheel to zoom, **WASD**/arrow keys or right-drag to pan, **Q**/**E** to rotate 90° |
| End turn | **Enter** or the End Turn button |

### Rules in brief

- Each soldier has two actions per turn. Attacking ends the soldier's turn, unless a talent says otherwise.
- Free actions such as Action Surge can still be used after the turn-ending attack.
- Each soldier also gets one **bonus action** per turn (marked ▲), as in Baldur's Gate 3: Off-hand Strike, Healing Word, Cunning Action, Rage, Misty Step and others. It works even after the turn-ending attack.
- **Loadout trade-offs:** an empty weapon slot gives +1 movement, carrying only light weapons gives +5 defense, heavy weapons deal +1 damage, and two heavy weapons give −1 movement but +10% crit.
- Every soldier has a **background** with two skills, an origin feat and +1 to two scores. Soldiers can mix two classes. A rare **Polymath** recruit can take a third.
- Tiles watched by an enemy on overwatch are marked with a red eye, and a path through them is drawn in red.
- Every tile is 5 ft, as in D&D. Melee attacks only reach enemies within 5 ft (adjacent), or 10 ft with a reach weapon (glaive, lance) or as a **Bugbear** (Long-Limbed). Move next to an enemy first, then strike.
- The battle HUD shows a turn-order tracker along the top, a small foldable field log (press **L**), and an icon-only ability bar. Hover an ability to read it.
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
src/game/      Rules: grid, line of sight, cover, combat, turns, enemy AI, soldiers, campaign (no rendering)
src/data/      Classes, enemies, abilities, maps, and all setting names
src/three/     Three.js views: 3D battlefield, the tower base, the airship flight, and the Art Deco kit
src/ui/        HTML/CSS interface (Art Deco styling): battle HUD, tower base, airship loading screen
tests/         Vitest tests for the rules
src-tauri/     Desktop app wrapper
```

`npm test` runs the rules tests. `npm run build` type-checks and builds the web version into `dist/`.

## Art credits

Character models and animations by **Quaternius** (quaternius.com), released under CC0: Universal Base Characters
(heads and hair), Modular Character Outfits – Fantasy (bodies and clothing), and the Universal Animation Library 1 and 2.
`tools/build-characters.mjs` combines them into the files in `public/models/`, where the license is too.
Weapons, armour, and everything else (towers, rooms, airship, props, textures) are modelled in code.

## About the setting

Eberron and its factions belong to Wizards of the Coast, and the Blood Hunter class belongs to Critical Role.
This is a personal fan project. All setting-specific names are kept in `src/data/` so they can be swapped
for an original setting before any public release.

## Roadmap

1. ✅ Foundation and one playable battle
2. ✅ All D&D base classes plus Artificer and Blood Hunter, with talent trees and multiclassing; enemies from the
   Emerald Claw, the Cults of the Dragon Below, the Pure Flame, and the Aurum, with gear drops
3. ✅ The Sharn tower base: missions, roster, research, recruits, gear, injuries, and the airship flight to battle
4. ✅ Move to real 3D: battles, the tower base, and the airship flight
5. ✅ D&D character rules: six ability scores, proficiency bonus, armor and weapon proficiencies, skills and
   expertise, separate melee and ranged weapon slots, and an Ability Score Improvement or feat at class levels 4 and 8
   (also 6 for Fighters, 10 for Rogues). Rules data lives in `src/data/dnd.ts`
6. ✅ Visual-novel story, "The Ninth Gate": a prologue and four chapters that play between missions as you win,
   a final story operation, and six endings decided by your choices (story data in `src/data/story.ts`)

## Aimed shots

Click an enemy to preview a ranged attack, then click it again to aim. The camera moves over the
shooter's shoulder and the target shows four body parts (keys 1–4, Enter to fire, Esc to go back):

| Part | Aim | Effect | Crippled when it takes… | Crippled effect |
| --- | --- | --- | --- | --- |
| Head | −20 | +25% crit | 30% of max HP | Concussed: −20 aim, −10 defense |
| Torso | 0 | none | – | – |
| Weapon arm | −10 | – | 35% of max HP | Disarmed: −25 aim, −2 damage |
| Legs | −10 | – | 35% of max HP | Hobbled: half movement, −10 defense |

## Battlefields, enemies and the campaign

- Missions take place across Sharn: skybridges, rainy rooftops, streets with carriages and elemental carts,
  airship docks, sewers, apartments, coffee houses, factories, temples and banks. Layouts are generated from
  a seed stored in the mission, so a reload gives the same map.
- Each faction has rank-and-file, elite and champion enemies. Enemy level follows the squad's average level.
- Story operations gate the story: Foundry Breach, Cathedral Fire, Gilded Vault and Drowned Necropolis come
  before the finale, which unlocks after 28 victories. Cathedral Fire opens a fifth squad seat and
  Drowned Necropolis a sixth (Workshop research).
