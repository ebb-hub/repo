import type { Look } from '../three/assets';
import type { Faction } from './enemies';

/**
 * The story campaign, "The Ninth Gate": visual-novel scenes that play between missions.
 * Choices set flags and affinities; the flags pick the final operation's enemy and one of six endings.
 */

export type Mood = 'neutral' | 'happy' | 'angry';

export interface CastMember {
  name: string;
  title: string;
  color: string;
  look: Look;
}

export const CAST: Record<string, CastMember> = {
  irrin: {
    name: 'Irrin Daskell',
    title: 'Your handler · formerly of the King’s Citadel',
    color: '#6fb7ff',
    look: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], props: ['1H_Sword'], cape: 0x26386e, leather: 0x2a1c14, seed: 'irrin', hair: 'Hair_SimpleParted', hairColor: 0x3a2a1e },
  },
  brass: {
    name: 'Brass',
    title: 'Warforged quartermaster',
    color: '#d4af37',
    look: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['warforged', 'cuirass', 'mantle'], noHead: true, metal: true, plate: 0xb08440, props: ['Mug'], cape: 0x8a6a3a, leather: 0x6a4a22, glow: 0x5fd8c8, sex: 'm', scale: 1.08 },
  },
  tamsin: {
    name: 'Tamsin Vey',
    title: 'Changeling informant',
    color: '#c9c3ff',
    look: { outfit: 'peasant', props: ['Knife', 'Knife_Offhand'], cape: 0x5d5a8a, leather: 0x2a2436, sex: 'f', hair: 'Hair_Long', hairColor: 0xe8e8f0, skin: 0xe4e4f0 },
  },
  thrane: {
    name: 'Vasker Thrane',
    title: 'Concordian of the Aurum',
    color: '#ffd166',
    look: { outfit: 'peasant', gear: ['circlet'], glow: 0xffd166, props: ['1H_Wand'], cape: 0x2a2418, leather: 0x1a1612, sex: 'm', hair: 'Hair_Beard', hairColor: 0x9a9a9a, skin: 0xf2d8c4 },
  },
  hale: {
    name: 'Inquisitor Aldren Hale',
    title: 'The Pure Flame',
    color: '#ffb347',
    look: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], gear: ['cuirass', 'mantle'], plate: 0xe8e2d4, props: ['2H_Sword'], cape: 0xf2ede0, leather: 0x8a5a2a, sex: 'm', hair: 'Hair_Buzzed', hairColor: 0x6e4a2a, skin: 0xe0b898 },
  },
  morra: {
    name: 'Captain Morra Vell',
    title: 'Emerald Claw',
    color: '#3ee08f',
    look: { outfit: 'ranger', pieces: ['pauldron', 'bracers', 'belts'], props: ['2H_Crossbow'], cape: 0x1f6b45, leather: 0x1a1a1a, sex: 'f', hair: 'Hair_Buns', hairColor: 0x1a1414, skin: 0xc08a66 },
  },
  voice: {
    name: 'The Hollow Voice',
    title: 'Cults of the Dragon Below',
    color: '#c77dff',
    look: { outfit: 'ranger', pieces: ['hood', 'belts'], gear: ['mask'], plate: 0x2a2030, props: ['2H_Staff'], cape: 0x5e1a7a, leather: 0x1a1220, glow: 0xc56bff, skin: 0xb8a8c8 },
  },
};

/** A condition on story state. All given parts must hold. */
export interface Cond {
  flag?: string;
  /** Flag value must equal this (missing flags count as 0). */
  is?: number;
  /** Flag value must be at least this. */
  atLeast?: number;
  not?: Cond;
  any?: Cond[];
  affinity?: { who: string; atLeast: number };
}

export type Effect =
  | { flag: string; set: number }
  | { flag: string; add: number }
  | { affinity: string; add: number }
  | { crowns: number }
  | { item: string }
  | { log: string };

export interface Line {
  who?: string;
  mood?: Mood;
  text: string;
  if?: Cond;
}

export interface Choice {
  text: string;
  /** Small note under the choice: what it costs or gives. */
  hint?: string;
  if?: Cond;
  effects?: Effect[];
  next: string;
}

export interface StoryNode {
  lines: Line[];
  /** Who stands on stage (left to right). Defaults to the previous node's cast. */
  stage?: string[];
  choices?: Choice[];
  next?: string;
  effects?: Effect[];
  /** For the ending scene: picks the first node whose condition holds. */
  route?: { if?: Cond; next: string }[];
}

/**
 * When a scene plays. `won` scenes can also wait for a story operation (`after`), which makes
 * that operation a gate: the story does not move on until it is won.
 */
export type Trigger = { kind: 'new' } | { kind: 'won'; atLeast: number; after?: string } | { kind: 'mission'; tag: string };

export interface Scene {
  id: string;
  chapter: string;
  title: string;
  backdrop: 'spire' | 'cogs' | 'gala' | 'chapel' | 'abyss' | 'dawn';
  trigger: Trigger;
  start: string;
  nodes: Record<string, StoryNode>;
  /** Puts a story operation on the War Room board after the scene. */
  unlocks?: StoryMissionDef;
  /** Set on ending scenes: the id of the ending each final node reaches. */
  endings?: Record<string, string>;
}

export interface StoryMissionDef {
  tag: string;
  name: string;
  briefing: string;
  mapId: string;
  difficulty: number;
  reward: number;
  /** Minimum enemy level: the operation tests the squad even if it is under-levelled. */
  threat?: number;
  /** Bonus XP for every soldier who takes part. */
  xp?: number;
  /** The enemy is decided by story flags; the first matching entry wins. */
  faction: { if?: Cond; faction: Faction }[];
}

export const ENDINGS: Record<string, { title: string; blurb: string }> = {
  stands: { title: 'The Spire Stands', blurb: 'The Gate is sealed, the cell is free, and Sharn never learns how close it came.' },
  quiet: { title: 'A Quiet Victory', blurb: 'The Gate is sealed. Not everyone you trusted made it to the end with you.' },
  gilded: { title: 'The Gilded Spire', blurb: 'You won the war beneath the city, and the Aurum owns what you won.' },
  ash: { title: 'Silver Ash', blurb: 'The Pure Flame burned the Cogs clean, and the lower wards burned with them.' },
  fall: { title: 'The Long Fall', blurb: 'You dropped the Cogs on the Gate. It will never open again; neither will half of Lower Dura.' },
  crown: { title: 'Khyber’s Crown', blurb: 'You opened the Gate to wield what lay behind it. Something answered.' },
};

const has = (flag: string, atLeast = 1): Cond => ({ flag, atLeast });

export const SCENES: Scene[] = [
  // ---------------------------------------------------------------- prologue
  {
    id: 'prologue',
    chapter: 'Prologue',
    title: 'A Room at the Top of the World',
    backdrop: 'spire',
    trigger: { kind: 'new' },
    start: 'a',
    nodes: {
      a: {
        stage: ['irrin', 'brass'],
        lines: [
          { text: 'Sharn, the City of Towers. Rain falls upward past a thousand lit windows, and airships slide between the spires like slow fish.' },
          { text: 'At the top of the Ninth Spire, in a penthouse rented under a dead man’s name, your cell gathers for the first time.' },
          { who: 'irrin', text: 'Welcome to the Ninth Spire. Officially, this room does not exist. Neither do any of you.' },
          { who: 'irrin', text: 'Four powers are moving in this city at once: the Emerald Claw, the Cults of the Dragon Below, the Pure Flame, and the Aurum. The Watch can’t touch them. The Citadel won’t.' },
          { who: 'brass', mood: 'happy', text: 'Which is where we come in. Quartermaster Brass, at your service. I keep the crossbows oiled and the tea terrible.' },
          { who: 'irrin', text: 'Something ties the four together. Khyber dragonshards, crates of them, are moving through the Cogs. Nobody ships that much shard unless they mean to open something.' },
          { who: 'irrin', text: 'Before we start, I need to know who I’m working with. Why are you here?' },
        ],
        choices: [
          { text: 'For the people down in the lower wards. Someone has to be.', hint: 'Irrin approves', effects: [{ flag: 'ideal_people', set: 1 }, { affinity: 'irrin', add: 1 }], next: 'people' },
          { text: 'For the crowns. Deniable work pays well.', hint: '+50 crowns', effects: [{ flag: 'ideal_coin', set: 1 }, { crowns: 50 }], next: 'coin' },
          { text: 'For the truth. I want to know what’s under this city.', hint: 'Brass approves', effects: [{ flag: 'ideal_truth', set: 1 }, { affinity: 'brass', add: 1 }], next: 'truth' },
        ],
      },
      people: {
        lines: [
          { who: 'irrin', mood: 'happy', text: 'Good answer. The wrong people say it too, but at least you said it first.' },
        ],
        next: 'end',
      },
      coin: {
        lines: [
          { who: 'irrin', text: 'Honest, at least. The crown pays on time. Just remember who signs the vouchers.' },
          { who: 'brass', text: 'I’ll put the advance in the strongbox. Try not to spend it on hats.' },
        ],
        next: 'end',
      },
      truth: {
        lines: [
          { who: 'brass', mood: 'happy', text: 'A scholar! Finally. Everyone else just asks where the bunks are.' },
          { who: 'irrin', text: 'Careful. In Sharn, the truth tends to live at the bottom of a very long fall.' },
        ],
        next: 'end',
      },
      end: {
        lines: [
          { who: 'irrin', text: 'Then let’s begin. The War Room has our first leads. Pick one, choose your squad, and get to the airship.' },
        ],
      },
    },
  },

  // ---------------------------------------------------------------- chapter 1
  {
    id: 'ch1_ledger',
    chapter: 'Chapter One',
    title: 'The Ledger',
    backdrop: 'spire',
    trigger: { kind: 'won', atLeast: 1 },
    start: 'a',
    nodes: {
      a: {
        stage: ['tamsin', 'irrin'],
        lines: [
          { text: 'You return to find a stranger sitting in your chair with her boots on your map table. Her face flickers, a man’s, a child’s, then settles: pale, smooth, amused.' },
          { who: 'tamsin', mood: 'happy', text: 'Tamsin Vey. I sell secrets, and you’ve just become interesting enough to buy from.' },
          { who: 'irrin', text: 'A changeling. You came in past Brass?' },
          { who: 'tamsin', text: 'I came in as Brass. Your warforged is very trusting of himself.' },
          { who: 'tamsin', text: 'Here. A shipping ledger from the Cogs. Khyber shards, bought by the Emerald Claw, sold through a front company that belongs to the Aurum.' },
          { who: 'irrin', mood: 'angry', text: 'The Claw and the Aurum doing business. That shouldn’t be possible.' },
        ],
        next: 'b',
      },
      b: {
        stage: ['tamsin', 'thrane'],
        lines: [
          { text: 'The sending stone on the desk hums. A cultured voice fills the room before anyone touches it.' },
          { who: 'thrane', text: 'Vasker Thrane, of the Aurum’s Concord. I believe you have something of mine. A ledger. Terribly dull reading.' },
          { who: 'thrane', mood: 'happy', text: 'Let us be civilised. Two hundred crowns, and you forget my warehouse exists. Your cell gets funding; I get discretion. Everyone rises.' },
          { who: 'tamsin', text: 'He means it. He also means to own you by spring.' },
        ],
        choices: [
          { text: 'Take the money.', hint: '+200 crowns · the Aurum will remember', effects: [{ crowns: 200 }, { flag: 'aurum_deal', set: 1 }, { affinity: 'irrin', add: -1 }], next: 'deal' },
          { text: 'Refuse. The ledger goes to the Citadel.', hint: 'Irrin approves', effects: [{ flag: 'aurum_refused', set: 1 }, { affinity: 'irrin', add: 1 }], next: 'refuse' },
          { text: 'Agree, take the crowns, and rob his warehouse anyway.', hint: '+100 crowns now · Tamsin approves', effects: [{ crowns: 100 }, { flag: 'double_cross', set: 1 }, { affinity: 'tamsin', add: 1 }], next: 'cross' },
        ],
      },
      deal: {
        lines: [
          { who: 'thrane', mood: 'happy', text: 'Splendid. I do so enjoy doing business with professionals.' },
          { who: 'tamsin', text: 'And that’s the sound of a hook going in.' },
          { who: 'irrin', mood: 'angry', text: 'We’ll talk about this later. Privately.' },
        ],
      },
      refuse: {
        lines: [
          { who: 'thrane', text: 'A pity. Principles are so expensive to maintain.' },
          { text: 'The stone goes cold.' },
          { who: 'tamsin', mood: 'happy', text: 'Well. Now he’s scared of you. That’s worth more than two hundred crowns.' },
        ],
      },
      cross: {
        lines: [
          { who: 'thrane', mood: 'happy', text: 'Splendid. Half now, half on delivery of the ledger.' },
          { text: 'That night, a squad slips into the warehouse and leaves with the ledger’s original and three crates of shards for Brass to study.' },
          { who: 'tamsin', mood: 'happy', text: 'Oh, I like you. He’s going to be furious.' },
        ],
      },
    },
  },

  // ---------------------------------------------------------------- chapter 2
  // ---------------------------------------------------------------- operation: the foundry breach
  {
    id: 'op1_foundry',
    chapter: 'Operation',
    title: 'The Foundry Breach',
    backdrop: 'cogs',
    trigger: { kind: 'won', atLeast: 3 },
    start: 'a',
    unlocks: {
      tag: 'foundry_breach',
      name: 'Operation Foundry Breach',
      briefing: 'Cultists have taken a Cannith foundry in the Cogs and are digging straight down. Break the dig site and recover their shard maps.',
      mapId: 'gen:factory:301',
      difficulty: 3,
      threat: 3,
      xp: 3,
      reward: 200,
      faction: [{ faction: 'dragonbelow' }],
    },
    nodes: {
      a: {
        stage: ['irrin', 'brass'],
        lines: [
          { text: 'The War Room board is crowded with small jobs. Irrin sweeps them aside and pins a single smudged schematic in their place.' },
          { who: 'irrin', text: 'Foundry Nine, the Cogs. House Cannith reported it closed for repairs a week ago. Nobody has come out since.' },
          { who: 'brass', text: 'The heat vents are running at full blast with no orders on the books. Someone is melting through rock, not metal.' },
          { who: 'irrin', mood: 'angry', text: 'The Cults are digging toward the shard seam. If they reach it before we know what it is, we lose the whole board.' },
          { who: 'irrin', text: 'This is no smash-and-grab. Their best are down there. Bring a squad that can take a hit and give one back.' },
        ],
      },
    },
  },
  {
    id: 'op1_debrief',
    chapter: 'Operation',
    title: 'Ash and Schematics',
    backdrop: 'spire',
    trigger: { kind: 'mission', tag: 'foundry_breach' },
    start: 'a',
    nodes: {
      a: {
        stage: ['brass', 'irrin'],
        effects: [{ crowns: 100 }, { item: 'long_rifle' }, { log: 'Recovered the cult’s shard maps from Foundry Nine.' }],
        lines: [
          { text: 'The squad comes home smelling of slag. Brass unrolls the cult’s maps across the bench with great care, and greater suspicion.' },
          { who: 'brass', mood: 'happy', text: 'They were mapping resonance, not tunnels. Every shard in Sharn hums toward one place.' },
          { who: 'irrin', text: 'Then that is where this ends. Not yet, though. We need to be stronger before we go anywhere near it.' },
          { who: 'brass', text: 'I also took the foreman’s rifle. He won’t need it, and it’s a very nice rifle.' },
        ],
      },
    },
  },

  {
    id: 'ch2_inquisitor',
    chapter: 'Chapter Two',
    title: 'Abomination',
    backdrop: 'chapel',
    trigger: { kind: 'won', atLeast: 6, after: 'foundry_breach' },
    start: 'a',
    nodes: {
      a: {
        stage: ['hale', 'irrin'],
        lines: [
          { text: 'The lift doors open on six knights in silver and white. The one at the front does not wait to be invited in.' },
          { who: 'hale', text: 'Inquisitor Aldren Hale, of the Pure Flame. You harbour a changeling. A thing without a face, wearing faces it has stolen.' },
          { who: 'hale', mood: 'angry', text: 'The Flame does not ask twice. Surrender Tamsin Vey, and the Pure Flame will consider this cell an ally in the cleansing to come.' },
          { who: 'irrin', text: 'This is a private residence, Inquisitor.' },
          { who: 'hale', text: 'Nothing is private before the Flame.' },
        ],
        next: 'b',
      },
      b: {
        stage: ['hale', 'tamsin'],
        lines: [
          { who: 'tamsin', text: 'If you hand me over, I’ll be ash by morning. I won’t beg. But I would remember who didn’t.', if: { not: { flag: 'aurum_deal', is: 1 } } },
          { who: 'tamsin', text: 'You took Thrane’s money. I suppose taking the Flame’s friendship is just the next step. Go on, then.', if: has('aurum_deal') },
        ],
        choices: [
          { text: 'She’s one of us. Get out of my tower.', hint: 'Tamsin will never forget · the Pure Flame becomes your enemy', effects: [{ flag: 'tamsin_safe', set: 1 }, { flag: 'flame_enemy', set: 1 }, { affinity: 'tamsin', add: 2 }], next: 'protect' },
          { text: 'Hand her over.', hint: 'The Pure Flame becomes your ally · Tamsin is lost', effects: [{ flag: 'tamsin_lost', set: 1 }, { flag: 'flame_ally', set: 1 }, { affinity: 'irrin', add: -1 }, { affinity: 'brass', add: -1 }, { item: 'flame_lance' }], next: 'surrender' },
          { text: 'Offer him the Aurum ledger instead: bigger sinners than her.', hint: 'Keeps Tamsin safe · lose your evidence', if: { not: { flag: 'aurum_deal', is: 1 } }, effects: [{ flag: 'tamsin_safe', set: 1 }, { flag: 'ledger_given', set: 1 }, { affinity: 'tamsin', add: 1 }], next: 'bargain' },
        ],
      },
      protect: {
        lines: [
          { who: 'hale', mood: 'angry', text: 'Then you have chosen the darkness. The Flame will find you there.' },
          { text: 'The knights withdraw. It takes Brass an hour to stop pacing.' },
          { who: 'tamsin', mood: 'happy', text: 'Nobody has ever done that for me. Not with my real face, anyway. Thank you.' },
        ],
      },
      surrender: {
        lines: [
          { text: 'Tamsin doesn’t fight. She only looks at you once, wearing your own face, before the knights take her down in the lift.' },
          { who: 'hale', text: 'The Flame remembers its friends. Take this lance, blessed at the Cathedral of the Silver Flame. Use it well.' },
          { who: 'irrin', mood: 'angry', text: 'We’re done talking for today.' },
        ],
      },
      bargain: {
        lines: [
          { who: 'hale', text: 'The Aurum trading with the Emerald Claw. Necromancers and moneylenders.' },
          { who: 'hale', text: 'Very well. The changeling may keep her stolen faces, for now. The Flame has larger fires to light.' },
          { who: 'tamsin', text: 'You traded our only proof for me. That was stupid. Thank you.' },
        ],
      },
    },
  },

  // ---------------------------------------------------------------- chapter 3
  // ---------------------------------------------------------------- operation: cathedral fire
  {
    id: 'op2_cathedral',
    chapter: 'Operation',
    title: 'Cathedral Fire',
    backdrop: 'chapel',
    trigger: { kind: 'won', atLeast: 9 },
    start: 'a',
    unlocks: {
      tag: 'cathedral_fire',
      name: 'Operation Cathedral Fire',
      briefing: 'The Pure Flame has barred a chapel in Middle Menthis with a shifter congregation inside, and the oil is already poured. Get in and get them out.',
      mapId: 'gen:temple:512',
      difficulty: 4,
      threat: 5,
      xp: 4,
      reward: 300,
      faction: [{ faction: 'pureflame' }],
    },
    nodes: {
      a: {
        stage: ['irrin', 'hale'],
        lines: [
          { text: 'A sending stone on the War Room table cracks with heat. The message is four words long: CHAPEL OF TIRA. BURNING. HELP.' },
          { who: 'irrin', mood: 'angry', text: 'Shifters, mostly families from the lower wards. The Flame is calling it a purification.' },
          { who: 'hale', text: 'The Flame does not burn the innocent. It reveals them. We had an understanding, you and I. Stay out of this.', if: { flag: 'flame_ally', atLeast: 1 } },
          { who: 'hale', mood: 'angry', text: 'You chose the abomination over the Flame. Now watch what the Flame does to those who hide its enemies.', if: { flag: 'flame_enemy', atLeast: 1 } },
          { who: 'irrin', text: 'Their Avenger leads them. A true believer, armoured in faith and steel. Do not let it reach your back line.' },
          { who: 'irrin', text: 'Get through, and the Lyrandar captain who owes me will finally take my calls. A bigger airship means a bigger squad.' },
        ],
      },
    },
  },
  {
    id: 'op2_debrief',
    chapter: 'Operation',
    title: 'Smoke in the Rafters',
    backdrop: 'spire',
    trigger: { kind: 'mission', tag: 'cathedral_fire' },
    start: 'a',
    nodes: {
      a: {
        stage: ['irrin', 'brass'],
        effects: [{ flag: 'berth_offer', set: 1 }, { log: 'House Lyrandar offers a larger airship berth (Workshop).' }],
        lines: [
          { text: 'Thirty-one shifters walk out of the smoke. The chapel’s roof comes down a minute later.' },
          { who: 'irrin', mood: 'happy', text: 'Word travels. Captain Saress d’Lyrandar has a berth for a larger ship, if we can pay for the refit.' },
          { who: 'brass', text: 'A fifth seat on the airship. I have already measured it twice. It is a very nice seat.' },
        ],
      },
    },
  },

  {
    id: 'ch3_whispers',
    chapter: 'Chapter Three',
    title: 'What Sleeps Beneath',
    backdrop: 'abyss',
    trigger: { kind: 'won', atLeast: 12, after: 'cathedral_fire' },
    start: 'a',
    nodes: {
      a: {
        stage: ['brass', 'irrin'],
        lines: [
          { text: 'Brass has spread the captured shards across the workshop bench. They pulse, faintly, in time with nothing.' },
          { who: 'brass', text: 'Every shard we’ve recovered was cut from the same seam, deep under the Cogs. They resonate together. Like a key cut into many pieces.' },
          { who: 'irrin', text: 'A key to what?' },
          { text: 'The largest shard flares violet. Every lamp in the room gutters out at once.' },
        ],
        next: 'b',
      },
      b: {
        stage: ['voice', 'morra'],
        lines: [
          { who: 'voice', text: 'A KEY TO THE NINTH GATE, LITTLE SPIRE. THE SEAL THE DRAGON-KILLERS SET IN THE DAYS BEFORE YOUR KINGS.' },
          { who: 'voice', text: 'THE CLAW WANTS ITS DEAD. THE GOLD WANTS ITS MARKET. THE FLAME WANTS ITS PYRE. AND WE WANT ONLY TO GO HOME.' },
          { who: 'morra', mood: 'angry', text: 'Shut it off! It’s talking through every shard in the city. My people heard it too.' },
          { text: 'Captain Morra Vell of the Emerald Claw stands in your workshop, soaked and furious, hands raised. She came alone.' },
          { who: 'morra', text: 'I came to deal. The cult used us. The Gate doesn’t raise the dead; it eats them. Whatever I am, I don’t want that loose in Sharn.' },
        ],
        next: 'c',
      },
      c: {
        stage: ['morra', 'brass'],
        lines: [
          { who: 'brass', text: 'The big shard is the keystone. Without it, nobody opens anything. With it, someone could, ah, steer what comes through.' },
        ],
        choices: [
          { text: 'Smash the keystone. Nobody opens that Gate.', hint: 'The safe road', effects: [{ flag: 'shard_destroyed', set: 1 }, { affinity: 'irrin', add: 1 }], next: 'smash' },
          { text: 'Keep it. Brass can learn to control it.', hint: 'Power has a price', effects: [{ flag: 'shard_kept', set: 1 }, { affinity: 'brass', add: 1 }, { affinity: 'irrin', add: -1 }], next: 'keep' },
          { text: 'Give it to Inquisitor Hale. Let the Flame purify it.', hint: 'The Pure Flame grows stronger', if: has('flame_ally'), effects: [{ flag: 'shard_to_flame', set: 1 }, { flag: 'flame_ally', add: 1 }], next: 'flame' },
        ],
      },
      smash: {
        lines: [
          { text: 'Brass brings the hammer down. The shard screams, a sound felt in the teeth, and goes dark.' },
          { who: 'voice', text: 'YOU HAVE BROKEN ONE KEY. THE DOOR REMEMBERS MANY HANDS.' },
          { who: 'morra', text: 'It won’t stop them. But it buys you time. I’ll tell you where the cult gathers. Consider it a professional courtesy.' },
        ],
        next: 'end',
      },
      keep: {
        lines: [
          { who: 'brass', mood: 'happy', text: 'Fascinating. Truly. I’ll build a containment frame. Probably.' },
          { who: 'irrin', mood: 'angry', text: 'If I start hearing voices in my sleep, I’m throwing it off the balcony. And you after it.' },
          { who: 'morra', text: 'You’re all mad. I’ll tell you where the cult gathers anyway. Somebody sane should get there first.' },
        ],
        next: 'end',
      },
      flame: {
        lines: [
          { text: 'Hale’s knights carry the keystone away in a lead casket wrapped in silver chain.' },
          { who: 'morra', mood: 'angry', text: 'You gave it to the Flame? They’ll burn half the city to purify the other half.' },
          { who: 'morra', text: 'Fine. I’ll still tell you where the cult gathers. Get there before the Inquisitor does.' },
        ],
        next: 'end',
      },
      end: {
        stage: ['irrin', 'morra'],
        lines: [
          { who: 'irrin', text: 'Everyone is racing for the same hole in the ground. When we’re ready, we go down after them.' },
        ],
      },
    },
  },

  // ---------------------------------------------------------------- chapter 4: the eve
  // ---------------------------------------------------------------- operation: the gilded vault
  {
    id: 'op3_vault',
    chapter: 'Operation',
    title: 'The Gilded Vault',
    backdrop: 'gala',
    trigger: { kind: 'won', atLeast: 15 },
    start: 'a',
    unlocks: {
      tag: 'gilded_vault',
      name: 'Operation Gilded Vault',
      briefing: 'The Aurum is storing shard contracts and blackmail in a private vault under Platinum Heights. Crack it and take the ledgers.',
      mapId: 'gen:bank:733',
      difficulty: 5,
      threat: 7,
      xp: 5,
      reward: 450,
      faction: [{ faction: 'aurum' }],
    },
    nodes: {
      a: {
        stage: ['thrane', 'irrin'],
        lines: [
          { text: 'An invitation arrives on gilt card stock, addressed to nobody in particular, delivered to a room that does not exist.' },
          { who: 'thrane', text: 'You have been expensive to ignore. Come to the Heights and we can discuss terms like civilised people.' },
          { who: 'irrin', text: 'He is baiting us. Fine. While he talks, we break his vault.' },
          { who: 'irrin', text: 'Expect warforged bodyguards and a Concordian archmage. Bring gear that cuts through wards, and someone who can take a fireball.' },
        ],
      },
    },
  },
  {
    id: 'op3_debrief',
    chapter: 'Operation',
    title: 'Paper Crowns',
    backdrop: 'spire',
    trigger: { kind: 'mission', tag: 'gilded_vault' },
    start: 'a',
    nodes: {
      a: {
        stage: ['brass', 'irrin'],
        effects: [{ crowns: 250 }, { item: 'warded_shield' }, { log: 'Seized the Aurum vault ledgers.' }],
        lines: [
          { text: 'The ledgers fill three crates. Half the Sharn Council is in them, and so is a buyer for Khyber shards with a Karrnathi seal.' },
          { who: 'irrin', mood: 'angry', text: 'The Emerald Claw. They have been buying from the Aurum the whole time.' },
          { who: 'brass', mood: 'happy', text: 'Also, the vault had a great deal of money in it. I have liberated some.' },
        ],
      },
    },
  },

  // ---------------------------------------------------------------- operation: the drowned necropolis
  {
    id: 'op4_necropolis',
    chapter: 'Operation',
    title: 'The Drowned Necropolis',
    backdrop: 'abyss',
    trigger: { kind: 'won', atLeast: 20, after: 'gilded_vault' },
    start: 'a',
    unlocks: {
      tag: 'drowned_necropolis',
      name: 'Operation Drowned Necropolis',
      briefing: 'Under Lower Dura, the Emerald Claw has turned a flooded Dhakaani tomb into a barracks for the dead. Their Bone Knight commands it. Break it.',
      mapId: 'gen:sewer:947',
      difficulty: 6,
      threat: 9,
      xp: 5,
      reward: 550,
      faction: [{ faction: 'claw' }],
    },
    nodes: {
      a: {
        stage: ['irrin', 'brass'],
        lines: [
          { text: 'The shard buyer’s address leads below the sewers, to water black as ink and a tomb older than the city.' },
          { who: 'irrin', text: 'The Claw has an army down there. Not soldiers. The dead of the Last War, waiting for orders.' },
          { who: 'brass', text: 'I served beside some of them, once. On the other side. I would like to put them to rest.' },
          { who: 'irrin', text: 'Their commander is a Bone Knight. This is the hardest thing we have tried. If the squad is not ready, wait until it is.' },
        ],
      },
    },
  },
  {
    id: 'op4_debrief',
    chapter: 'Operation',
    title: 'Still Water',
    backdrop: 'spire',
    trigger: { kind: 'mission', tag: 'drowned_necropolis' },
    start: 'a',
    nodes: {
      a: {
        stage: ['irrin', 'brass'],
        effects: [{ flag: 'galleon_offer', set: 1 }, { log: 'House Lyrandar offers a galleon refit for a sixth soldier (Workshop).' }],
        lines: [
          { text: 'The tomb is quiet when the squad leaves it. Brass stays behind a while, alone, and nobody asks why.' },
          { who: 'irrin', text: 'Saress d’Lyrandar called. After this, she will rent us a war galleon. Room for six.' },
          { who: 'brass', mood: 'happy', text: 'A sixth seat. I will measure it three times.' },
          { who: 'irrin', text: 'Every road now leads to the Gate under the Cogs. Train the squad. When we go, we go with everyone.' },
        ],
      },
    },
  },

  {
    id: 'ch4_eve',
    chapter: 'Chapter Four',
    title: 'The Eve of the Gate',
    backdrop: 'cogs',
    trigger: { kind: 'won', atLeast: 28, after: 'drowned_necropolis' },
    start: 'a',
    unlocks: {
      tag: 'ninth_gate',
      name: 'Operation Ninth Gate',
      briefing: 'Below the Cogs, every power in Sharn is converging on a seal older than Galifar. Reach the Gate and end this.',
      mapId: 'cogs',
      difficulty: 6,
      threat: 11,
      xp: 6,
      reward: 600,
      faction: [
        { if: { flag: 'aurum_deal', atLeast: 1, not: { flag: 'double_cross', atLeast: 1 } }, faction: 'aurum' },
        { if: { flag: 'shard_to_flame', atLeast: 1 }, faction: 'pureflame' },
        { if: { flag: 'tamsin_lost', atLeast: 1 }, faction: 'pureflame' },
        { faction: 'dragonbelow' },
      ],
    },
    nodes: {
      a: {
        stage: ['irrin', 'brass'],
        lines: [
          { text: 'Morra’s map was good. Below the Cogs, past the foundries and the forgotten aqueducts, there is a door the size of a cathedral, and it is already half open.' },
          { who: 'irrin', text: 'Scouts report movement at the Gate. Cultists, and they are not alone.' },
          { who: 'irrin', mood: 'angry', text: 'Thrane’s men are down there, guarding the cult’s diggers. Your deal bought them the time to get this far.', if: { flag: 'aurum_deal', atLeast: 1, not: { flag: 'double_cross', atLeast: 1 } } },
          { who: 'irrin', text: 'The Pure Flame is marching down with oil and torches. Hale means to burn the Gate, and everything around it.', if: { any: [has('shard_to_flame'), has('tamsin_lost')] } },
          { who: 'tamsin', mood: 'happy', text: 'I walked the tunnels last night wearing a cultist’s face. I know their patrol routes. You won’t go in blind.', if: has('tamsin_safe') },
          { who: 'brass', text: 'The keystone is humming. It wants to go home. I can feel it in my joints, which is a strange thing for me to say.', if: has('shard_kept') },
          { who: 'irrin', text: 'Before we go: what’s the plan when we reach the Gate?' },
        ],
        choices: [
          { text: 'Seal it. Whatever it takes, the Gate closes for good.', hint: 'The hero’s road', effects: [{ flag: 'plan_seal', set: 1 }], next: 'seal' },
          { text: 'Collapse the Cogs onto it. No Gate, no problem.', hint: 'Certain, and terribly costly', effects: [{ flag: 'plan_collapse', set: 1 }], next: 'collapse' },
          { text: 'Use the keystone. Command what comes through.', hint: 'Only possible because you kept the keystone', if: has('shard_kept'), effects: [{ flag: 'plan_claim', set: 1 }], next: 'claim' },
        ],
      },
      seal: {
        lines: [
          { who: 'irrin', mood: 'happy', text: 'Then we do it the hard way. The right way. I’ll have the airship ready at dawn.' },
        ],
        next: 'end',
      },
      collapse: {
        lines: [
          { who: 'brass', text: 'The foundry levels above the Gate hold up a third of Lower Dura. If we bring them down…' },
          { who: 'irrin', text: 'I know what it means. Sometimes there’s only bad and worse. Load the charges.' },
        ],
        next: 'end',
      },
      claim: {
        lines: [
          { who: 'irrin', mood: 'angry', text: 'You’re talking about becoming the thing we were made to stop.' },
          { who: 'brass', text: 'Or the thing that keeps everyone else from becoming it. I don’t know anymore. The humming is very loud.' },
        ],
        next: 'end',
      },
      end: {
        stage: ['irrin', 'brass'],
        lines: [
          { text: 'Operation Ninth Gate is on the War Room board. Prepare your strongest squad. There will be no second attempt to make it count, but there will be time to get ready.' },
        ],
      },
    },
  },

  // ---------------------------------------------------------------- endings
  {
    id: 'finale',
    chapter: 'Finale',
    title: 'The Ninth Gate',
    backdrop: 'dawn',
    trigger: { kind: 'mission', tag: 'ninth_gate' },
    start: 'a',
    endings: { crown: 'crown', fall: 'fall', gilded: 'gilded', ash: 'ash', stands: 'stands', quiet: 'quiet' },
    nodes: {
      a: {
        stage: ['irrin', 'brass'],
        lines: [{ text: 'The last enemy falls. The great door stands before you, breathing.' }],
        route: [
          { if: has('plan_claim'), next: 'crown' },
          { if: has('plan_collapse'), next: 'fall' },
          { if: { flag: 'aurum_deal', atLeast: 1, not: { flag: 'double_cross', atLeast: 1 } }, next: 'gilded' },
          { if: { any: [has('shard_to_flame'), { flag: 'tamsin_lost', atLeast: 1, not: { flag: 'shard_destroyed', atLeast: 1 } }] }, next: 'ash' },
          { if: { flag: 'tamsin_safe', atLeast: 1, affinity: { who: 'irrin', atLeast: 1 } }, next: 'stands' },
          { next: 'quiet' },
        ],
      },
      crown: {
        stage: ['brass', 'voice'],
        lines: [
          { text: 'Brass sets the keystone into the Gate. The door opens, not onto darkness, but onto a sky full of eyes.' },
          { who: 'voice', mood: 'happy', text: 'WELCOME HOME, LITTLE SPIRE. YOU HAVE BEEN SO GENEROUS WITH YOUR WILL.' },
          { who: 'brass', text: 'It’s listening to us. It’s really listening. We could fix everything. Every ward, every war…' },
          { text: 'The Ninth Spire still stands. Its windows burn violet now, and the people of Sharn have learned not to look up.' },
        ],
      },
      fall: {
        stage: ['irrin', 'brass'],
        lines: [
          { text: 'The charges go off in sequence, a drumroll a mile long. The foundries fold down onto the Gate, and the Cogs go dark forever.' },
          { who: 'irrin', text: 'It’s done. It’s sealed under a million tons of stone and iron.' },
          { who: 'brass', text: 'And under the people who lived above it. I counted, Irrin. I couldn’t stop counting.' },
          { text: 'The Gate will never open again. The cell is never spoken of again, either. Some victories are only kept by forgetting them.' },
        ],
      },
      gilded: {
        stage: ['thrane', 'irrin'],
        lines: [
          { text: 'You seal the Gate. Before the dust settles, a gilded lift descends into the cavern.' },
          { who: 'thrane', mood: 'happy', text: 'Magnificent work. Truly. The Concord is grateful, and the Concord, you’ll find, has already bought the land this hole sits under.' },
          { who: 'thrane', text: 'Your cell will want for nothing. New towers, new airships, new targets. Ours, of course.' },
          { who: 'irrin', mood: 'angry', text: 'We took his money once. Now he owns the debt, and the debt owns us.' },
          { text: 'The Ninth Spire grows richer every year. Its windows are gold now. Nobody remembers what colour they used to be.' },
        ],
      },
      ash: {
        stage: ['hale', 'irrin'],
        lines: [
          { text: 'You seal the Gate. Then the Pure Flame arrives with oil and fire, and Inquisitor Hale does not stop at the Gate.' },
          { who: 'hale', text: 'The rot runs through the whole of the lower wards. Changelings, cultists, the godless poor. The Flame will cleanse it all.' },
          { who: 'irrin', mood: 'angry', text: 'We gave him the matches. Everything after this is on us.' },
          { text: 'The Cogs burn for nine days. When the smoke clears, Sharn is quieter, cleaner, and smaller.', if: has('tamsin_lost') },
          { text: 'Somewhere in the cathedral’s cells, a woman with no face of her own waits for a rescue that never comes.', if: has('tamsin_lost') },
          { text: 'The Cogs burn for nine days. Tamsin finds you afterward and doesn’t say a word. She doesn’t need to.', if: has('tamsin_safe') },
        ],
      },
      stands: {
        stage: ['tamsin', 'irrin'],
        lines: [
          { text: 'Together, the cell drives the last cultist from the seal, and Brass sets the wards the old dragon-slayers left behind.', if: { not: { flag: 'shard_kept', atLeast: 1 } } },
          { text: 'Brass hesitates with the keystone in his hands. Then he crushes it, and sets the wards the old dragon-slayers left behind.', if: has('shard_kept') },
          { text: 'The Gate groans shut. The violet light dies. Somewhere far below, something sighs, and sleeps.' },
          { who: 'tamsin', mood: 'happy', text: 'So. Nobody will ever know we saved the city. That’s the best kind of secret. I should know.' },
          { who: 'irrin', mood: 'happy', text: 'The Citadel will want a report. I think I’ll lose it on the way.' },
          { who: 'brass', mood: 'happy', text: 'I made celebratory tea. It is still terrible. I’m told that is tradition now.' },
          { text: 'At the top of the Ninth Spire, the lights stay on late. Sharn sleeps, and never knows how close it came.' },
        ],
      },
      quiet: {
        stage: ['irrin', 'brass'],
        lines: [
          { text: 'You drive the cult from the seal, and Brass sets the old wards. The Gate groans shut.' },
          { who: 'irrin', text: 'We did it. I don’t feel like celebrating.' },
          { who: 'irrin', text: 'Not everyone we trusted made it this far with us. Maybe that’s what this work costs.', if: has('tamsin_lost') },
          { who: 'brass', text: 'Still. The city stands. We stand. That counts for something.' },
          { text: 'The Ninth Spire keeps its lights on. There will be other threats, and the cell will be ready for them.' },
        ],
      },
    },
  },
];
