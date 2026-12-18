import * as THREE from 'three';
import type { Actor } from '../game/actor';
import type { Foe } from '../game/foe';
import type { Game, Stats } from '../game/game';
import { lessonText, type Tutorial } from '../game/tutorial';
import { buildName } from '../game/classes';
import { STANCES, TAKEDOWN_COMBO, comboRank } from '../game/rules';
import { key, lookName, moveName } from './prompts';

type PopKind = 'good' | 'bad' | 'peril' | 'combo' | 'big' | 'ally' | 'info';

interface Marker {
  el: HTMLElement;
  posture: HTMLElement;
  hp: HTMLElement;
  icon: HTMLElement;
  status: HTMLElement;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

/** The Art Deco HUD: health and focus, posture, the squad, combo, boss bar, markers over foes, and screens. */
export class Hud {
  readonly root = h('div', 'hud');
  private hpFill: HTMLElement;
  private hpRally: HTMLElement;
  private hpText: HTMLElement;
  private focusFill: HTMLElement;
  private chamberPips: HTMLElement[] = [];
  private gunKey!: HTMLElement;
  private gunGlyphs = '';
  private focusMarks: HTMLElement;
  private postureWrap: HTMLElement;
  private postureFill: HTMLElement;
  private stanceEls: HTMLElement[] = [];
  private stanceKey: HTMLElement;
  private buildEl: HTMLElement;
  private takedownEl = h('div', 'takedown hidden');
  private squad: HTMLElement;
  private comboEl: HTMLElement;
  private comboNum: HTMLElement;
  private comboRank: HTMLElement;
  private boss: HTMLElement;
  private bossFill: HTMLElement;
  private bossPosture: HTMLElement;
  private pops = h('div', 'pops');
  private bannerEl = h('div', 'banner');
  private prompt = h('div', 'prompt');
  private vignette = h('div', 'vignette');
  private focusOverlay = h('div', 'focus-overlay');
  private cutLine = h('div', 'cut-line');
  private markers = new Map<Foe, Marker>();
  private markerLayer = h('div', 'markers');
  private hint = h('div', 'hint');
  private lessonEl = h('div', 'lesson hidden');
  private tut: Tutorial | null = null;
  private v = new THREE.Vector3();
  private lastDevice = '';
  private game: Game | null = null;

  constructor(parent: HTMLElement) {
    parent.appendChild(this.root);
    this.root.append(this.vignette, this.focusOverlay, this.markerLayer, this.pops, this.bannerEl, this.prompt, this.hint, this.lessonEl);
    this.focusOverlay.append(h('div', 'letterbox top'), h('div', 'letterbox bottom'), this.cutLine, h('div', 'focus-title', 'BLADE FOCUS'));

    const hero = h('div', 'hero-panel');
    hero.innerHTML = `
      <div class="hero-name"><span class="diamond"></span>THE RONIN OF SHARN <span class="build"></span></div>
      <div class="bar hp"><div class="rally"></div><div class="fill"></div><span class="txt"></span></div>
      <div class="bar focus"><div class="fill"></div><div class="marks"></div></div>
      <div class="chambers">${'<i></i>'.repeat(6)}<span class="gun-key"></span></div>
      <div class="stances">${STANCES.map((st) => `<span class="st" style="--c:#${st.color.toString(16).padStart(6, '0')}">${st.name}</span>`).join('')}<span class="stance-key"></span></div>`;
    this.root.appendChild(hero);
    this.hpFill = hero.querySelector('.hp .fill')!;
    this.hpRally = hero.querySelector('.hp .rally')!;
    this.hpText = hero.querySelector('.hp .txt')!;
    this.focusFill = hero.querySelector('.focus .fill')!;
    this.chamberPips = [...hero.querySelectorAll<HTMLElement>('.chambers i')];
    this.gunKey = hero.querySelector('.gun-key')!;
    this.focusMarks = hero.querySelector('.focus .marks')!;
    this.stanceEls = [...hero.querySelectorAll<HTMLElement>('.stances .st')];
    this.stanceKey = hero.querySelector('.stance-key')!;
    this.buildEl = hero.querySelector('.build')!;

    this.postureWrap = h('div', 'posture');
    this.postureFill = h('div', 'fill');
    this.postureWrap.append(this.postureFill, h('div', 'gem'));
    this.root.appendChild(this.postureWrap);

    this.squad = h('div', 'squad');
    this.root.appendChild(this.squad);

    this.comboEl = h('div', 'combo hidden');
    this.comboNum = h('div', 'num');
    this.comboRank = h('div', 'rank');
    this.comboEl.append(this.comboNum, h('div', 'hits', 'HITS'), this.comboRank, this.takedownEl);
    this.root.appendChild(this.comboEl);

    this.boss = h('div', 'boss hidden');
    this.boss.innerHTML = '<div class="boss-name"></div><div class="bar"><div class="fill"></div></div><div class="boss-posture"><div class="fill"></div></div>';
    this.bossFill = this.boss.querySelector('.bar .fill')!;
    this.bossPosture = this.boss.querySelector('.boss-posture .fill')!;
    this.root.appendChild(this.boss);
  }

  // ------------------------------------------------------------ events

  popup(text: string, kind: PopKind, at?: Actor): void {
    const e = h('div', `pop ${kind}`, text);
    if (at && this.game) {
      const p = this.project(at.chest().setY(at.pos.y + 1.25 * at.height));
      if (p) {
        e.style.left = `${p.x}px`;
        e.style.top = `${p.y}px`;
        e.classList.add('anchored');
      }
    }
    this.pops.appendChild(e);
    setTimeout(() => e.remove(), kind === 'big' ? 1500 : 1100);
  }

  flash(kind: 'deflect' | 'hurt'): void {
    this.vignette.className = 'vignette';
    void this.vignette.offsetWidth;
    this.vignette.className = `vignette ${kind}`;
  }

  banner(title: string, sub: string): void {
    this.bannerEl.innerHTML = `<div class="rule"></div><div class="title">${title}</div><div class="sub">${sub}</div><div class="rule"></div>`;
    this.bannerEl.className = 'banner';
    void this.bannerEl.offsetWidth;
    this.bannerEl.className = 'banner show';
  }

  /** The squad or the hero's class changed: redraw the cards on the next frame. */
  squadChanged(): void {
    this.lastDevice = '';
  }

  bossBar(f: Foe | null): void {
    this.boss.classList.toggle('hidden', !f);
    if (f) (this.boss.querySelector('.boss-name') as HTMLElement).textContent = f.def.name;
  }

  setFocusMode(on: boolean): void {
    this.focusOverlay.classList.toggle('on', on);
    this.game?.canvas.classList.toggle('focus', on);
  }

  cut(angle: number): void {
    const e = h('div', 'cut-flash');
    e.style.transform = `translate(-50%,-50%) rotate(${angle}rad)`;
    this.focusOverlay.appendChild(e);
    setTimeout(() => e.remove(), 300);
  }

  /** Shows the current tutorial lesson card, or hides it. */
  lesson(t: Tutorial | null): void {
    this.tut = t;
    this.lastDevice = '';
    this.lessonEl.classList.toggle('hidden', !t?.lesson);
    if (t?.lesson) {
      this.lessonEl.classList.remove('passed');
      void this.lessonEl.offsetWidth;
      this.lessonEl.classList.add('enter');
    }
  }

  lessonPassed(): void {
    this.lessonEl.classList.add('passed');
  }

  private drawLesson(g: Game): void {
    const t = this.tut;
    const l = t?.lesson;
    if (!t || !l) return;
    const gl = g.input.glyphs;
    const sprint = gl === 'kbm' ? '<span class="btn kbm">Shift</span>' : '<span class="btn pad-shoulder">L3</span>';
    const ticks = Array.from({ length: t.total }, (_, i) => `<span class="tick ${i < t.index ? 'done' : i === t.index ? 'now' : ''}"></span>`).join('');
    this.lessonEl.innerHTML = `<div class="lnum">Lesson ${t.index + 1} of ${t.total}</div>
      <div class="ltitle">${l.title}</div>
      <div class="ltext">${lessonText(l.text, (a) => key(a, gl), moveName(gl), lookName(gl), sprint)}</div>
      <div class="lfoot"><span class="ticks">${ticks}</span><span class="lskip">${key('skip', gl)} skip</span></div>`;
  }

  // ------------------------------------------------------------ per frame

  private project(p: THREE.Vector3): { x: number; y: number } | null {
    const cam = this.game!.cam.cam;
    this.v.copy(p).project(cam);
    if (this.v.z > 1) return null;
    return { x: (this.v.x * 0.5 + 0.5) * innerWidth, y: (-this.v.y * 0.5 + 0.5) * innerHeight };
  }

  update(g: Game, _dt: number): void {
    this.game = g;
    const hero = g.hero;
    const pct = (n: number, d: number) => `${Math.max(0, Math.min(100, (n / d) * 100))}%`;
    this.hpFill.style.width = pct(hero.hp, hero.maxHp);
    this.hpRally.style.width = pct(Math.max(0, hero.hp) + hero.rally, hero.maxHp);
    (this.hpFill.parentElement as HTMLElement).style.width = `${(hero.maxHp / 100) * 340}px`;
    this.hpText.textContent = `${Math.max(0, Math.ceil(hero.hp))}`;
    this.focusFill.style.width = pct(hero.focus, 100);
    this.focusMarks.className = `marks ${hero.focus >= 40 ? 'ready' : ''} ${hero.focus >= 35 ? 'tag' : ''}`;
    // Six dragonshard chambers: lit when loaded.
    this.chamberPips.forEach((p, i) => p.classList.toggle('on', i < hero.chambers));
    const gl = g.input.glyphs;
    if (gl !== this.gunGlyphs) {
      this.gunGlyphs = gl;
      this.gunKey.innerHTML = key('shoot', gl);
      this.stanceKey.innerHTML = key('stance', gl);
    }
    this.stanceEls.forEach((e, i) => e.classList.toggle('on', i === hero.stanceIx));
    // Hero posture: hidden when empty, grows from the centre, flashes when near breaking.
    const hp = hero.posture / hero.postureMax;
    this.postureWrap.style.opacity = hp > 0.02 ? '1' : '0';
    this.postureFill.style.transform = `scaleX(${hp})`;
    this.postureWrap.classList.toggle('danger', hp > 0.75);

    // Squad cards, rebuilt only when the device changes.
    const dev = g.input.glyphs;
    if (dev !== this.lastDevice) {
      this.lastDevice = dev;
      this.drawLesson(g);
      this.buildEl.textContent = `· ${buildName(hero.build).toUpperCase()}`;
      this.squad.innerHTML = g.allies
        .map(
          (a, i) => `<div class="mate ${a.kind}">
            <div class="mate-name">${a.info.name}<span class="role">${a.info.role}</span></div>
            <div class="bar"><div class="fill"></div></div>
            <div class="ability">${key(i === 0 ? 'ally1' : 'ally2', dev)}<span class="ab-name">${a.info.ability}</span><span class="cd"></span></div>
          </div>`,
        )
        .join('') + `<div class="mate power">${key('power', dev)}<span class="ab-name">${hero.power.name}</span><span class="cost">${hero.power.cost}</span></div><div class="mate tag">${key('tag', dev)}<span class="ab-name">Tag Team</span><span class="cost">35</span>  ${key('focus', dev)}<span class="ab-name">Blade Focus</span><span class="cost">40</span></div>`;
      this.hint.innerHTML = `${key('light', dev)} strike · ${key('heavy', dev)} hold for heavy · ${key('guard', dev)} guard, tap as the diamond flashes to parry · ${key('stance', dev)} stance · ${key('dodge', dev)} dodge · ${key('shoot', dev)} quickdraw · ${key('lock', dev)} lock on`;
    }
    g.allies.forEach((a, i) => {
      const card = this.squad.children[i] as HTMLElement | undefined;
      if (!card) return;
      (card.querySelector('.bar .fill') as HTMLElement).style.width = pct(a.hp, a.maxHp);
      const cd = card.querySelector('.cd') as HTMLElement;
      cd.textContent = a.downed ? 'DOWN' : a.cd > 0 ? `${Math.ceil(a.cd)}s` : 'READY';
      card.classList.toggle('ready', !a.downed && a.cd <= 0);
      card.classList.toggle('downed', a.downed);
    });
    (this.squad.children[2] as HTMLElement | undefined)?.classList.toggle('ready', hero.focus >= hero.power.cost);
    const tagCard = this.squad.children[3] as HTMLElement | undefined;
    tagCard?.classList.toggle('ready', hero.focus >= 35);

    // Combo counter, which glows when it holds a Takedown.
    const td = g.comboCount >= TAKEDOWN_COMBO;
    this.comboEl.classList.toggle('ready', td);
    this.takedownEl.classList.toggle('hidden', !td);
    if (td) this.takedownEl.innerHTML = `TAKEDOWN ${key('heavy', dev)}`;
    if (g.comboCount >= 2) {
      this.comboEl.classList.remove('hidden');
      if (this.comboNum.textContent !== String(g.comboCount)) {
        this.comboNum.textContent = String(g.comboCount);
        this.comboNum.classList.remove('bump');
        void this.comboNum.offsetWidth;
        this.comboNum.classList.add('bump');
      }
      const r = comboRank(g.comboCount);
      this.comboRank.textContent = r?.name ?? '';
      this.comboRank.className = `rank r${r?.level ?? -1}`;
    } else this.comboEl.classList.add('hidden');

    // Boss.
    if (g.boss) {
      this.bossFill.style.width = pct(g.boss.hp, g.boss.maxHp);
      this.bossPosture.style.transform = `scaleX(${g.boss.posture / g.boss.postureMax})`;
    }

    // Markers over foes.
    const seen = new Set<Foe>();
    let execPrompt = false;
    for (const f of g.foes) {
      if (f.dead || f.gone) continue;
      seen.add(f);
      let m = this.markers.get(f);
      if (!m) {
        const el = h('div', 'marker');
        el.innerHTML = '<div class="icon"></div><div class="status"></div><div class="mbar posture"><div class="fill"></div></div><div class="mbar mhp"><div class="fill"></div></div>';
        this.markerLayer.appendChild(el);
        m = { el, posture: el.querySelector('.posture .fill')!, hp: el.querySelector('.mhp .fill')!, icon: el.querySelector('.icon')!, status: el.querySelector('.status')! };
        this.markers.set(f, m);
      }
      const p = this.project(f.chest().setY(f.pos.y + 1.15 * f.height));
      if (!p) {
        m.el.style.display = 'none';
        continue;
      }
      m.el.style.display = '';
      m.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
      const locked = hero.lock === f;
      const engaged = locked || f.posture > 0.5 || f.hp < f.maxHp;
      m.el.classList.toggle('locked', locked);
      m.el.classList.toggle('boss', !!f.def.boss);
      m.el.classList.toggle('show-bars', engaged && !f.def.boss);
      m.posture.style.transform = `scaleX(${Math.min(1, f.posture / f.postureMax)})`;
      m.hp.style.width = pct(f.hp, f.maxHp);
      const broken = f.state === 'broken';
      // Counter prompt: the diamond flashes white inside the parry window of a blow aimed at the hero.
      const st = hero.stance;
      const a = f.attack;
      const left = a && f.windingUp ? (a.windup - f.attackT) / (f.haste || 1) : Infinity;
      const atHero = f.target === hero && !a?.projectile;
      const parryable = f.telegraph === 'normal' || (f.telegraph === 'peril' && st.parryPeril);
      const now = atHero && parryable && left <= (f.telegraph === 'peril' ? st.perfectWindow : st.parryWindow) + 0.04;
      const icon = broken ? 'broken' : f.telegraph ? `${f.telegraph}${now ? ' now' : ''}` : '';
      if (m.icon.dataset.k !== icon) {
        m.icon.dataset.k = icon;
        m.icon.className = `icon ${icon}`;
        m.icon.innerHTML = broken ? '◆' : icon.startsWith('peril') ? '!' : '';
      }
      m.status.textContent = `${f.brittle > 0 ? '❄' : ''}${f.staggered > 0 ? '✷' : ''}`;
      if (broken && hero.distTo(f) < 2.8) execPrompt = true;
    }
    for (const [f, m] of this.markers) {
      if (!seen.has(f)) {
        m.el.remove();
        this.markers.delete(f);
      }
    }
    this.prompt.innerHTML = execPrompt ? `<span class="diamond"></span> EXECUTE ${key('light', dev)}` : g.focusMode ? `${key('light', dev)} cut · aim with ${lookName(dev)} · release ${key('focus', dev)} to leave` : '';
    this.prompt.classList.toggle('on', execPrompt || g.focusMode);
    this.cutLine.style.transform = `translate(-50%,-50%) rotate(${g.cutAngle}rad)`;
    this.hint.classList.toggle('hidden', g.stats.time > 40 || g.focusMode || !!this.tut || g.state === 'menu');

  }
}

/** End-of-run numbers, for the results screen. */
export function statsTable(s: Stats): string {
  const t = `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`;
  const rows: [string, string | number][] = [
    ['Time', t],
    ['Best combo', s.maxCombo],
    ['Deflects', s.deflects],
    ['Executions', s.executions],
    ['Severed', s.severs],
    ['Squad combos', s.combos],
  ];
  return `<table class="stats">${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
}

