/**
 * Setting-specific names live in src/data/ so the game can be re-skinned into an
 * original setting before any public release (Eberron belongs to Wizards of the Coast,
 * the Blood Hunter class to Critical Role).
 */
export const SETTING = {
  gameTitle: 'Sharn Tactics',
  city: 'Sharn',
  district: 'Upper Dura',
  playerOrg: 'The Ninth Spire Cell',
  factions: {
    emeraldClaw: 'Emerald Claw',
    dragonBelow: 'Cults of the Dragon Below',
    pureFlame: 'Church of the Silver Flame (Pure Flame)',
    aurum: 'The Aurum',
  },
};

export const MISSION_ONE = {
  codename: 'Operation Emerald Dusk',
  location: 'The Kavarrah Skybridge, Upper Dura',
  briefing: [
    'Word from our contacts in the Watch: Emerald Claw agents have seized the Kavarrah Skybridge and are moving crates of salvaged Karrnathi war-relics toward a waiting airship.',
    'Their necromancers are already at work. Break both squads before the relics leave Sharn.',
  ],
  victory: 'The skybridge is ours. Among the crates you find a sealed letter stamped with a golden sigil, the mark of the Aurum. Someone in high society is paying for this.',
  defeat: 'The airship slips into the mists of Sharn with its grim cargo. The Claw grows bolder.',
};
