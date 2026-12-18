import * as THREE from 'three';
import type { Act } from './input';
import type { Foe } from './foe';
import type { Game } from './game';

/**
 * The training yard: one lesson at a time against House Cannith sparring constructs.
 * Each lesson sets the stage, shows what to press, and moves on when the player has done it.
 */
export type Counter = 'deflect' | 'dodgePeril' | 'shatter' | 'crush' | 'execute' | 'focusSever' | 'tag' | 'heavyFull' | 'chain4' | 'hits' | 'shots' | 'snap' | 'fan' | 'iai' | 'perfect' | 'counter' | 'chain3' | 'takedown' | 'stance' | 'power';

interface Lesson {
  title: string;
  /** Text with {act} tokens that become button pictures, and {move} / {look} for the sticks. */
  text: string;
  setup?: (t: Tutorial) => void;
  done: (t: Tutorial) => boolean;
}

const LESSONS: Lesson[] = [
  {
    title: 'Find your feet',
    text: 'Move with {move}. Hold {sprint} to sprint.',
    done: (t) => t.travelled > 6,
  },
  {
    title: 'Eyes up',
    text: 'Look around with {look}.',
    done: (t) => t.turned > 2.2,
  },
  {
    title: 'Mark your target',
    text: 'A sparring construct steps up. Lock on with {lock}. Press it again to let go.',
    setup: (t) => t.spawn(1, 'passive'),
    done: (t) => !!t.game.hero.lock,
  },
  {
    title: 'Draw cut',
    text: 'Your katana rides in its scabbard while you run. Strike with {light} from the sheath for a fast, wide Draw Cut.',
    setup: (t) => {
      t.ensure(1, 'passive');
      t.game.hero.sheatheNow();
    },
    done: (t) => t.since('iai') >= 1,
  },
  {
    title: 'The four-strike string',
    text: 'Press {light} four times in rhythm. The fourth strike spins and hits everything round you.',
    setup: (t) => t.ensure(1, 'passive'),
    done: (t) => t.since('chain4') >= 1,
  },
  {
    title: 'Heavy strike',
    text: 'Hold {heavy} until the blade flashes gold, then let go. A full charge breaks an enemy\'s guard.',
    setup: (t) => t.ensure(1, 'passive'),
    done: (t) => t.since('heavyFull') >= 1,
  },
  {
    title: 'Parry',
    text: 'The construct will swing now. A diamond lights over it as it winds up. Tap {guard} the moment it flashes white. Parry twice.',
    setup: (t) => t.ensure(1, 'normal', true),
    done: (t) => t.since('deflect') >= 2,
  },
  {
    title: 'Perfect parry',
    text: 'Tap {guard} at the very last instant for a Perfect Parry: time slows and the Ronin cuts back on his own. Parries in a row hit the foe\'s posture harder each time.',
    setup: (t) => t.ensure(1, 'normal', true),
    done: (t) => t.since('counter') >= 1,
  },
  {
    title: 'Stances',
    text: 'Press {stance} to change stance. Anvil hits hard and fires slugs. Mirror, where you start, widens the parry. Tempest sweeps wide, glides far and ricochets shots. Cycle through all three.',
    setup: (t) => t.ensure(1, 'passive'),
    done: (t) => t.since('stance') >= 3,
  },
  {
    title: 'Perilous attacks',
    text: 'A red ! means you can\'t block it. Dodge with {dodge} as it swings, and keep moving.',
    setup: (t) => t.ensure(1, 'peril', true),
    done: (t) => t.since('dodgePeril') >= 1,
  },
  {
    title: 'Quickdraw',
    text: 'Tap {shoot} to quickdraw your revolver. Hold it to fan the hammer. Six chambers refill while it is holstered, and every deflect loads one.',
    setup: (t) => t.ensure(1, 'passive'),
    done: (t) => t.since('shots') >= 3,
  },
  {
    title: 'Snap Shot',
    text: 'The other answer to a red !: shoot while the foe winds up. A Snap Shot stops the attack cold and staggers it.',
    setup: (t) => {
      t.ensure(1, 'peril', true);
      t.game.hero.chambers = 6;
    },
    done: (t) => t.since('snap') >= 1,
  },
  {
    title: 'Break and execute',
    text: 'Strikes and deflects fill the gold posture bar over a foe. When it breaks they kneel under a ◆. Press {light} to execute.',
    setup: (t) => t.ensure(1, 'normal', true),
    done: (t) => t.since('execute') >= 1,
  },
  {
    title: 'Squad: Ves',
    text: 'Press {ally1} and Ves freezes your target. It turns Brittle, so your next strike SHATTERS it.',
    setup: (t) => {
      t.ensure(1, 'passive', true);
      t.game.allies[0].cd = 0;
    },
    done: (t) => t.since('shatter') >= 1,
  },
  {
    title: 'Squad: Bulwark',
    text: 'Press {ally2} and Bulwark quakes the ground. Foes Stagger, and a heavy strike ({heavy}) CRUSHES them.',
    setup: (t) => {
      t.ensure(1, 'passive', true);
      t.game.allies[1].cd = 0;
    },
    done: (t) => t.since('crush') >= 1,
  },
  {
    title: 'Blade Focus',
    text: 'Fighting well fills your teal Focus bar. Hold {focus} to slow time, aim the cut with {look}, and press {light} to sever. Press {heavy} while holding it to shoot instead.',
    setup: (t) => {
      t.ensure(1, 'passive', true);
      t.game.hero.focus = 100;
      for (const f of t.foes()) f.hp = Math.min(f.hp, f.maxHp * 0.25);
    },
    done: (t) => t.since('focusSever') >= 1,
  },
  {
    title: 'Tag Team',
    text: 'With 35 Focus, press {tag} near a foe and a squad mate finishes it with you.',
    setup: (t) => {
      t.ensure(1, 'passive', true);
      t.game.hero.focus = 100;
    },
    done: (t) => t.since('tag') >= 1,
  },
  {
    title: 'Takedown',
    text: 'Every 8 hits without being struck charges a Takedown. With the combo counter glowing, press {heavy} and the Ronin glides to a foe and finishes it in one stroke.',
    setup: (t) => {
      t.ensure(2, 'passive', true);
      t.game.primeTakedown();
    },
    done: (t) => t.since('takedown') >= 1,
  },
];

export class Tutorial {
  index = -1;
  travelled = 0;
  turned = 0;
  private lastPos = new THREE.Vector3();
  private lastYaw = 0;
  private base: Record<Counter, number> = { deflect: 0, dodgePeril: 0, shatter: 0, crush: 0, execute: 0, focusSever: 0, tag: 0, heavyFull: 0, chain4: 0, hits: 0, shots: 0, snap: 0, fan: 0, iai: 0, perfect: 0, counter: 0, chain3: 0, takedown: 0, stance: 0, power: 0 };
  private doneT = 0;
  finished = false;

  constructor(readonly game: Game) {}

  get lesson(): Lesson | null {
    return LESSONS[this.index] ?? null;
  }

  get total(): number {
    return LESSONS.length;
  }

  /** How many times a counter has gone up since this lesson started. */
  since(c: Counter): number {
    return this.game.events[c] - this.base[c];
  }

  foes(): Foe[] {
    return this.game.foes.filter((f) => f.alive);
  }

  /** Brings in constructs in front of the hero. */
  spawn(n: number, mode: Foe['mode']): void {
    const h = this.game.hero;
    for (let i = 0; i < n; i++) {
      const f = this.game.spawnAt('construct', h.pos.clone().add(h.forward().multiplyScalar(3.2)).add(new THREE.Vector3((i - (n - 1) / 2) * 1.6, 0, 0)));
      f.mode = mode;
    }
  }

  /** Keeps `n` constructs on the field in the given mode, topping up any that were cut down. */
  ensure(n: number, mode: Foe['mode'], fresh = false): void {
    const live = this.foes();
    for (const f of live) {
      f.mode = mode;
      if (fresh) {
        f.hp = f.maxHp;
        f.posture = 0;
      }
    }
    if (live.length < n) this.spawn(n - live.length, mode);
  }

  start(): void {
    this.lastPos.copy(this.game.hero.pos);
    this.lastYaw = this.game.cam.yaw;
    this.next();
  }

  next(): void {
    this.index++;
    this.doneT = 0;
    this.base = { ...this.game.events };
    const l = this.lesson;
    if (!l) {
      this.finished = true;
      this.game.tutorialDone();
      return;
    }
    l.setup?.(this);
    this.game.hud.lesson(this);
  }

  skip(): void {
    if (!this.finished) this.next();
  }

  update(dt: number): void {
    const l = this.lesson;
    if (!l) return;
    const h = this.game.hero;
    this.travelled += Math.hypot(h.pos.x - this.lastPos.x, h.pos.z - this.lastPos.z);
    this.lastPos.copy(h.pos);
    let dy = this.game.cam.yaw - this.lastYaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.turned += Math.abs(dy);
    this.lastYaw = this.game.cam.yaw;
    // Sparring can't kill you: health tops itself up.
    if (h.hp < h.maxHp * 0.35) h.hp = h.maxHp * 0.35;
    // Keep the lesson's foe on the field; a construct cut down early comes back.
    if (this.index >= 2 && this.foes().length === 0 && this.doneT === 0 && !l.done(this)) l.setup?.(this);
    if (this.doneT > 0) {
      this.doneT -= dt;
      if (this.doneT <= 0) this.next();
    } else if (l.done(this)) {
      this.doneT = 1.4;
      this.game.lessonPassed();
    }
  }
}

/** Fills a lesson's {tokens} with button pictures. */
export function lessonText(text: string, key: (a: Act) => string, move: string, look: string, sprint: string): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k === 'move' ? `<b>${move}</b>` : k === 'look' ? `<b>${look}</b>` : k === 'sprint' ? sprint : key(k as Act)));
}
