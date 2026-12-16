import { ABILITIES } from '../data/abilities';
import { CLASSES, VETERAN_TALENTS, type ClassDef, type Talent } from '../data/classes';
import { ENEMIES, FACTIONS } from '../data/enemies';
import { ITEMS, RARITY_COLOR, describeItem, type ItemDef } from '../data/items';
import { MAPS } from '../data/maps';
import {
  RECRUIT_COST,
  RESEARCH,
  availableResearch,
  buy,
  equip,
  recruit,
  saveCampaign,
  sell,
  shopItems,
  squadSize,
  startResearch,
  unequip,
  type Campaign,
  type Mission,
} from '../game/campaign';
import {
  MAX_CLASSES,
  MAX_LEVEL,
  applyLevelUp,
  availableTalents,
  classSummary,
  computeStats,
  levelableClasses,
  needsSubclass,
  pendingLevelUps,
  primaryClass,
  totalLevel,
  xpToNext,
  type Soldier,
} from '../game/soldier';
import type { PassiveFlag } from '../game/types';
import { hex } from './theme';
import { gfx, setGfxLevel, type GpuInfo } from '../three/quality';

export type Room = 'war' | 'barracks' | 'armory' | 'research' | 'recruits';

export interface BaseCallbacks {
  onLaunch(mission: Mission, soldiers: Soldier[]): void;
  onNewCampaign(): void;
  /** The 3D tower frames this room (or the whole tower when null). */
  onView?(room: Room | null, panelOpen: boolean): void;
  /** The roster changed (hires, renames), so the tower's figures should be rebuilt. */
  onChange?(): void;
  /** Counts to show on room labels in the tower. */
  onBadges?(badges: Partial<Record<Room, number>>): void;
  /** The graphics card the game is drawing with, for the graphics menu. */
  gpu?: GpuInfo;
}

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const FLAG_TEXT: Record<PassiveFlag, string> = {
  sneak_attack: 'Sneak Attack: +3 damage against flanked targets.',
  quick_draw: 'Extra Attack: the first attack each turn does not end the turn.',
  regeneration: 'Regeneration: heal 1 HP at the start of each turn.',
  executioner: 'Executioner: +15 aim against wounded targets.',
  lifesteal: 'Lifesteal: heal 1 HP on every hit.',
  steady_aim: 'Steady Aim: +10 aim when attacking before any other action.',
  evasive: 'Evasive: reaction shots take -20 aim against you.',
  unstoppable: 'Unstoppable: immune to Bound and Stunned.',
  cover_master: 'Cover Master: +10 defense while next to cover.',
  relentless: 'Relentless: once per turn, a kill refunds an action.',
  healer: 'Healer: heals and wards are 2 points stronger.',
};

interface LevelUpState {
  soldierId: string;
  classId: string | null;
  subclass: string | null;
}

export class BaseView {
  private root: HTMLElement;
  private c: Campaign;
  private cb: BaseCallbacks;
  private room: Room = 'war';
  private panelOpen = false;
  private selectedSoldier: string | null = null;
  private selectedMission: string | null = null;
  private squad = new Set<string>();
  private levelUp: LevelUpState | null = null;
  private slotPicker: 'weapon' | 'armor' | null = null;
  private modal: string | null = null;
  private flash = '';

  constructor(root: HTMLElement, campaign: Campaign, cb: BaseCallbacks) {
    this.root = root;
    this.c = campaign;
    this.cb = cb;
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('change', (e) => this.onChange(e));
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || root.style.display === 'none' || this.modal || this.levelUp || !this.panelOpen) return;
      this.panelOpen = false;
      this.slotPicker = null;
      this.render();
    });
  }

  setCampaign(c: Campaign): void {
    this.c = c;
    this.selectedSoldier = null;
    this.selectedMission = null;
    this.squad.clear();
    this.levelUp = null;
  }

  show(report?: string[], intro = false): void {
    this.root.style.display = '';
    if (report) this.modal = this.reportHtml(report);
    else if (intro) this.modal = this.introHtml();
    this.render();
  }

  /** Opens a room's panel, as when it is clicked in the 3D tower. */
  setRoom(room: Room): void {
    this.room = room;
    this.panelOpen = true;
    this.slotPicker = null;
    this.render();
  }

  hide(): void {
    this.root.style.display = 'none';
  }

  private save(): void {
    saveCampaign(this.c);
  }

  // ------------------------------------------------------------ rendering

  private render(): void {
    const c = this.c;
    const ready = c.soldiers.filter((s) => pendingLevelUps(s) > 0).length;
    this.root.innerHTML = `
      <header class="base-top">
        <div class="brand"><span class="brand-mark">◆</span>The Ninth Spire</div>
        <div class="base-stats">
          <span title="Crowns"><b>⚜ ${c.crowns}</b> crowns</span>
          <span><b>${c.missionsWon}</b> victories</span>
          <span><b>${c.soldiers.length}</b> soldiers</span>
          ${ready ? `<button class="ready-chip" data-act="room" data-id="barracks">${ready} ready to level up</button>` : ''}
        </div>
        <button class="link-btn gfx-btn${this.cb.gpu?.software ? ' warn' : ''}" data-act="graphics" title="Graphics settings">Graphics: ${gfx().level === 'high' ? 'High' : 'Low'}</button>
        <button class="link-btn" data-act="new-campaign">New campaign</button>
      </header>
      ${this.panelOpen ? '' : `<div class="tower-hint">Click a room in the tower</div>`}
      <main class="room room-${this.room}${this.panelOpen ? '' : ' closed'}"><button class="panel-close" data-act="close-panel" aria-label="Close panel">✕</button>${this.flash ? `<div class="flash">${esc(this.flash)}</div>` : ''}${this.roomHtml()}</main>
      ${this.modal ? `<div class="modal-back"><div class="modal">${this.modal}</div></div>` : ''}
      ${this.levelUp ? `<div class="modal-back"><div class="modal wide">${this.levelUpHtml()}</div></div>` : ''}`;
    this.flash = '';
    this.cb.onView?.(this.panelOpen ? this.room : null, this.panelOpen);
    this.cb.onBadges?.({ barracks: ready });
  }

  private graphicsHtml(): string {
    const gpu = this.cb.gpu;
    const level = gfx().level;
    let note = '';
    if (gpu?.software) {
      note = `<p class="gfx-warn">Your browser is drawing with the CPU, not your graphics card. Turn on <b>hardware acceleration</b> in your browser's settings (Chrome and Edge: Settings, System) and restart the browser.</p>`;
    } else if (gpu?.integrated) {
      note = `<p class="gfx-warn">This is your built-in graphics chip. If you have a separate graphics card, open Windows Settings, System, Display, Graphics, pick your browser, and choose <b>High performance</b>.</p>`;
    }
    return `<h2>Graphics</h2>
      <p>Drawing with: <b>${esc(gpu?.name ?? 'Unknown')}</b></p>
      ${note}
      <div class="gfx-opts">
        <button class="deco-btn${level === 'high' ? ' on' : ''}" data-act="gfx-high">High</button>
        <button class="deco-btn${level === 'low' ? ' on' : ''}" data-act="gfx-low">Low</button>
      </div>
      <p class="muted">High: glow, soft shadows, sharper on 4K screens. Low: no glow, lighter shadows, fewer pixels. Changing it reloads the page; your campaign is saved.</p>
      <button class="link-btn" data-act="close-modal">Close</button>`;
  }

  private roomHtml(): string {
    switch (this.room) {
      case 'war':
        return this.warRoomHtml();
      case 'barracks':
        return this.barracksHtml();
      case 'armory':
        return this.armoryHtml();
      case 'research':
        return this.researchHtml();
      case 'recruits':
        return this.recruitsHtml();
    }
  }

  private warRoomHtml(): string {
    const c = this.c;
    const mission = c.missions.find((m) => m.id === this.selectedMission) ?? null;
    const cards = c.missions
      .map((m) => {
        const f = FACTIONS[m.faction];
        const map = MAPS[m.mapId];
        const counts = new Map<string, number>();
        for (const id of m.pods.flat()) counts.set(ENEMIES[id].className, (counts.get(ENEMIES[id].className) ?? 0) + 1);
        return `<button class="mission${m.id === this.selectedMission ? ' selected' : ''}" data-act="mission" data-id="${m.id}" style="--fc:${f.color}">
          <div class="faction">${esc(f.name)}</div>
          <h3>${esc(m.name)}</h3>
          <div class="where">${esc(map.name)} · ${esc(map.location)}</div>
          <p>${esc(m.briefing)}</p>
          <div class="meta"><span>${'◆'.repeat(m.difficulty)}${'◇'.repeat(5 - m.difficulty)}</span><span>⚜ ${m.reward}</span></div>
          <div class="enemies">${[...counts].map(([n, k]) => `${k}× ${esc(n)}`).join(' · ')}</div>
        </button>`;
      })
      .join('');
    const max = squadSize(c);
    const squad = mission
      ? `<section class="panel">
          <h2>Choose your squad <small>${this.squad.size}/${max}</small></h2>
          <div class="chips">
            ${c.soldiers
              .map((s) => {
                const on = this.squad.has(s.id);
                const hurt = s.injured > 0;
                return `<button class="chip${on ? ' on' : ''}${hurt ? ' hurt' : ''}" data-act="toggle-squad" data-id="${s.id}" ${hurt ? 'disabled' : ''}>
                  <span class="glyph sm" style="background:${hex(primaryClass(s).color)}">${primaryClass(s).glyph}</span>
                  <span><b>${esc(s.name)}</b><small>${esc(classSummary(s))}${hurt ? ` · wounded (${s.injured})` : ''}</small></span>
                </button>`;
              })
              .join('')}
          </div>
          <button class="deco-btn launch" data-act="launch" ${this.squad.size ? '' : 'disabled'}>Board the airship</button>
        </section>`
      : `<section class="panel hint">Pick an operation to plan the strike.</section>`;
    return `<h1 class="room-title">War Room</h1>
      <p class="room-sub">Reports from across Sharn. Choose where the cell strikes next.</p>
      <div class="missions">${cards}</div>${squad}
      <section class="panel log"><h2>Cell log</h2>${c.log.slice(0, 6).map((l) => `<div>${esc(l)}</div>`).join('')}</section>`;
  }

  private barracksHtml(): string {
    const c = this.c;
    const list = c.soldiers
      .map((s) => {
        const pend = pendingLevelUps(s);
        const x = xpToNext(s);
        return `<button class="soldier-row${s.id === this.selectedSoldier ? ' selected' : ''}" data-act="soldier" data-id="${s.id}">
          <span class="glyph" style="background:${hex(primaryClass(s).color)}">${primaryClass(s).glyph}</span>
          <span class="who"><b>${esc(s.name)}</b><small>Level ${totalLevel(s)} · ${esc(classSummary(s))}</small>
          <span class="xpbar"><i style="width:${x ? Math.min(100, (x.have / x.need) * 100) : 100}%"></i></span></span>
          ${pend ? `<span class="pill">Level up</span>` : ''}${s.injured ? `<span class="pill hurt">Wounded</span>` : ''}
        </button>`;
      })
      .join('');
    const s = c.soldiers.find((x) => x.id === this.selectedSoldier) ?? c.soldiers[0];
    if (s && !this.selectedSoldier) this.selectedSoldier = s.id;
    return `<h1 class="room-title">Barracks</h1>
      <div class="barracks"><div class="roster-list">${list}</div>${s ? this.soldierHtml(s) : ''}</div>`;
  }

  private soldierHtml(s: Soldier): string {
    const st = computeStats(s);
    const pend = pendingLevelUps(s);
    const x = xpToNext(s);
    const stat = (label: string, v: string | number) => `<div class="stat"><span>${label}</span><b>${v}</b></div>`;
    const abilities = st.abilities
      .map((id) => ABILITIES[id])
      .filter(Boolean)
      .map((a) => `<span class="ab" title="${esc(a.description)}"><i>${a.icon}</i>${esc(a.name)}</span>`)
      .join('');
    const flags = st.flags.map((f) => `<li>${esc(FLAG_TEXT[f])}</li>`).join('');
    const slot = (kind: 'weapon' | 'armor', id: string | null) => {
      const item = id ? ITEMS[id] : null;
      return `<div class="slot">
        <div class="slot-kind">${kind === 'weapon' ? 'Weapon' : 'Armor'}</div>
        ${item ? `<b style="color:${RARITY_COLOR[item.rarity]}">${esc(item.name)}</b><small>${esc(describeItem(item))}</small>` : '<b>None</b>'}
        <div class="slot-btns"><button class="link-btn" data-act="pick-slot" data-id="${kind}">Change</button>${
          kind === 'armor' && item ? `<button class="link-btn" data-act="unequip" data-id="armor">Remove</button>` : ''
        }</div>
      </div>`;
    };
    const picker =
      this.slotPicker &&
      `<div class="picker"><h3>Choose ${this.slotPicker} from the stores</h3>${
        this.c.inventory
          .map((id, i) => [ITEMS[id], i] as const)
          .filter(([it]) => it && it.slot === this.slotPicker)
          .map(([it, i]) => `<button class="item-row" data-act="equip" data-id="${i}">${itemLine(it)}</button>`)
          .join('') || '<p class="muted">Nothing suitable in the stores. Buy gear in the Armory or take it from the enemy.</p>'
      }<button class="link-btn" data-act="pick-slot" data-id="">Close</button></div>`;
    return `<section class="dossier">
      <div class="dossier-head">
        <span class="glyph lg" style="background:${hex(primaryClass(s).color)}">${primaryClass(s).glyph}</span>
        <div>
          <input class="name-input" data-act="rename" value="${esc(s.name)}" maxlength="24" aria-label="Soldier name" />
          <div class="cls">Level ${totalLevel(s)} · ${esc(classSummary(s))}</div>
          <div class="muted">${x ? `${x.have}/${x.need} XP to next level` : 'Maximum level'} · ${s.missions} missions · ${s.kills} kills${s.injured ? ` · wounded for ${s.injured} more mission${s.injured > 1 ? 's' : ''}` : ''}</div>
        </div>
        ${pend ? `<button class="deco-btn" data-act="level-up">Level up${pend > 1 ? ` (${pend})` : ''}</button>` : ''}
      </div>
      <div class="stats">${stat('HP', st.hp)}${stat('Aim', st.aim)}${stat('Defense', st.defense)}${stat('Move', st.mobility)}${stat('Crit', `${st.crit}%`)}${stat(
        'Damage',
        `${st.weapon.damage[0] + st.damage}-${st.weapon.damage[1] + st.damage}`,
      )}${stat('Range', st.weapon.melee ? 'Melee' : st.weapon.range)}${st.shieldStart ? stat('Ward', st.shieldStart) : ''}</div>
      <div class="slots">${slot('weapon', s.weapon)}${slot('armor', s.armor)}</div>
      ${picker || ''}
      <h3>Abilities</h3><div class="abilities">${abilities}</div>
      ${flags ? `<h3>Traits</h3><ul class="traits">${flags}</ul>` : ''}
      <h3>Talent tree</h3>
      ${s.classes.map((cl) => this.treeHtml(s, CLASSES[cl.classId], cl.level, cl.subclass)).join('')}
      ${this.veteranHtml(s)}
    </section>`;
  }

  /** One class's tree: core talents and both subclass branches laid out by level. */
  private treeHtml(s: Soldier, def: ClassDef, level: number, subclass?: string): string {
    const taken = new Set(s.talents);
    const cols = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1);
    const node = (t: Talent | undefined, lvl: number) => {
      if (!t) return `<div class="node empty"></div>`;
      const learned = taken.has(t.id);
      const blocked = !!t.subclass && !!subclass && t.subclass !== subclass;
      const open = !learned && !blocked && lvl <= level + 1 && (!t.subclass || !subclass || t.subclass === subclass);
      const cls = learned ? 'learned' : blocked ? 'blocked' : open ? 'open' : 'locked';
      const icon = t.ability ? ABILITIES[t.ability]?.icon ?? '◆' : '✧';
      return `<div class="node ${cls}" title="${esc(`${t.name} (level ${t.tier}): ${t.description}`)}"><i>${icon}</i><span>${esc(t.name)}</span></div>`;
    };
    const row = (label: string, talents: Talent[], mark?: string) =>
      `<div class="tree-row${mark ? ` ${mark}` : ''}"><div class="tree-label">${esc(label)}</div>${cols
        .map((l) => node(talents.find((t) => t.tier === l), l))
        .join('')}</div>`;
    const starters = def.starters.map((id) => ABILITIES[id]);
    const core = def.talents.filter((t) => !t.subclass);
    return `<div class="tree">
      <div class="tree-head"><b>${esc(def.name)}</b> level ${level}${subclass ? ` · ${esc(def.subclasses.find((x) => x.id === subclass)!.name)}` : ' · subclass at level 3'}</div>
      <div class="tree-row levels"><div class="tree-label"></div>${cols.map((l) => `<div class="lvl${l <= level ? ' reached' : ''}">${l}</div>`).join('')}</div>
      <div class="tree-row"><div class="tree-label">Starting</div><div class="node learned wide" title="${esc(starters.map((a) => `${a.name}: ${a.description}`).join('\n'))}"><i>${starters[0]?.icon ?? '◆'}</i><span>${esc(
        starters.map((a) => a.name).join(', ') || def.name,
      )}${def.starterFlags?.length ? ' + Sneak Attack' : ''}</span></div>${cols
      .slice(1)
      .map(() => '<div class="node empty"></div>')
      .join('')}</div>
      ${row('Core', core)}
      ${def.subclasses
        .map((sc) => row(sc.name, def.talents.filter((t) => t.subclass === sc.id), subclass && subclass !== sc.id ? 'dim' : subclass === sc.id ? 'chosen' : ''))
        .join('')}
    </div>`;
  }

  private veteranHtml(s: Soldier): string {
    const counts = VETERAN_TALENTS.map((v) => [v, s.talents.filter((t) => t.split('#')[0] === v.id).length] as const).filter(([, n]) => n > 0);
    if (!counts.length) return '';
    return `<div class="muted">Veteran training: ${counts.map(([v, n]) => `${esc(v.name)} ×${n}`).join(', ')}</div>`;
  }

  private levelUpHtml(): string {
    const lu = this.levelUp!;
    const s = this.c.soldiers.find((x) => x.id === lu.soldierId)!;
    const cancel = `<button class="link-btn" data-act="lu-cancel">Cancel</button>`;
    if (!lu.classId) {
      const options = levelableClasses(s);
      const current = s.classes.map((c) => c.classId);
      const card = (id: string) => {
        const def = CLASSES[id];
        const lvl = s.classes.find((c) => c.classId === id)?.level ?? 0;
        return `<button class="class-card" data-act="lu-class" data-id="${id}" style="--cc:${hex(def.color)}">
          <span class="glyph" style="background:${hex(def.color)}">${def.glyph}</span>
          <b>${esc(def.name)} ${lvl + 1}</b><small>${esc(def.blurb)}</small>
          ${lvl === 0 ? `<small class="new">New: ${def.starters.map((a) => esc(ABILITIES[a].name)).join(', ')}, +${def.hpPerLevel} HP</small>` : `<small>+${def.hpPerLevel} HP</small>`}
        </button>`;
      };
      return `<h2>Level up ${esc(s.name)} to level ${totalLevel(s) + 1}</h2>
        <p class="muted">Advance a class you already have, or multiclass into a new one (up to ${MAX_CLASSES} classes).</p>
        <div class="class-grid">${current.map(card).join('')}</div>
        ${options.length > current.length ? `<h3>Multiclass</h3><div class="class-grid small">${options.filter((id) => !current.includes(id)).map(card).join('')}</div>` : ''}
        ${cancel}`;
    }
    const def = CLASSES[lu.classId];
    if (needsSubclass(s, lu.classId) && !lu.subclass) {
      return `<h2>Choose a subclass for ${esc(def.name)}</h2>
        <div class="class-grid">${def.subclasses
          .map(
            (sc) => `<button class="class-card" data-act="lu-sub" data-id="${sc.id}" style="--cc:${hex(def.color)}">
              <b>${esc(sc.name)}</b><small>${esc(sc.blurb)}</small>
              <small class="new">${def.talents
                .filter((t) => t.subclass === sc.id)
                .map((t) => `${esc(t.name)} (lv ${t.tier})`)
                .join(' · ')}</small></button>`,
          )
          .join('')}</div>${cancel}`;
    }
    const entry = s.classes.find((c) => c.classId === lu.classId);
    const after = (entry?.level ?? 0) + 1;
    const sub = entry?.subclass ?? lu.subclass ?? undefined;
    const talents = availableTalents(s, lu.classId, after, sub);
    return `<h2>Choose a talent · ${esc(def.name)} ${after}</h2>
      <div class="talent-grid">${talents
        .map((t) => {
          const isVet = t.id.startsWith('veteran.');
          return `<button class="talent${isVet ? ' vet' : ''}" data-act="lu-talent" data-id="${t.id}">
            <i>${t.ability ? ABILITIES[t.ability]?.icon ?? '◆' : '✧'}</i>
            <b>${esc(t.name)}</b>
            <small>${t.ability ? 'Ability' : isVet ? 'Veteran training' : 'Passive'}${t.subclass ? ` · ${esc(def.subclasses.find((x) => x.id === t.subclass)!.name)}` : ''}</small>
            <span>${esc(t.description)}</span></button>`;
        })
        .join('')}</div>${cancel}`;
  }

  private armoryHtml(): string {
    const c = this.c;
    const stores = c.inventory.length
      ? c.inventory
          .map((id, i) => [ITEMS[id], i] as const)
          .filter(([it]) => it)
          .sort(([a], [b]) => a.slot.localeCompare(b.slot) || b.value - a.value)
          .map(([it, i]) => `<div class="item-row">${itemLine(it)}<button class="link-btn" data-act="sell" data-id="${i}">Sell ⚜${Math.floor(it.value / 2)}</button></div>`)
          .join('')
      : '<p class="muted">The stores are empty. Gear the enemy drops is brought here after a victory.</p>';
    const shop = shopItems(c)
      .map((id) => ITEMS[id])
      .map(
        (it) =>
          `<div class="item-row">${itemLine(it)}<button class="link-btn" data-act="buy" data-id="${it.id}" ${c.crowns < it.value ? 'disabled' : ''}>Buy ⚜${it.value}</button></div>`,
      )
      .join('');
    return `<h1 class="room-title">Armory</h1>
      <p class="room-sub">Equip soldiers from their dossier in the Barracks.</p>
      <div class="two-col"><section class="panel"><h2>Stores</h2>${stores}</section>
      <section class="panel"><h2>Quartermaster</h2>${shop}</section></div>`;
  }

  private researchHtml(): string {
    const c = this.c;
    const active = c.research.active ? RESEARCH.find((r) => r.id === c.research.active!.id) : null;
    const list = availableResearch(c)
      .filter((r) => r.id !== active?.id)
      .map(
        (r) => `<div class="project"><div><b>${esc(r.name)}</b><small>${esc(r.description)}${
          r.unlocks ? ` Unlocks: ${r.unlocks.map((u) => esc(ITEMS[u].name)).join(', ')}.` : ''
        }</small><small class="muted">${r.duration} mission${r.duration > 1 ? 's' : ''}</small></div>
        <button class="link-btn" data-act="research" data-id="${r.id}" ${active || c.crowns < r.cost ? 'disabled' : ''}>Fund ⚜${r.cost}</button></div>`,
      )
      .join('');
    const done = RESEARCH.filter((r) => c.research.done.includes(r.id));
    return `<h1 class="room-title">Workshop</h1>
      <p class="room-sub">Our artificers turn crowns and captured secrets into an edge. Projects advance one step per mission.</p>
      ${active ? `<section class="panel"><h2>In progress</h2><div class="project"><div><b>${esc(active.name)}</b><small>${esc(active.description)}</small></div>
        <div class="progress"><i style="width:${(c.research.active!.progress / active.duration) * 100}%"></i></div></div></section>` : ''}
      <section class="panel"><h2>Projects</h2>${list || '<p class="muted">Nothing left to research for now.</p>'}</section>
      ${done.length ? `<section class="panel"><h2>Completed</h2>${done.map((r) => `<div>✓ ${esc(r.name)}</div>`).join('')}</section>` : ''}`;
  }

  private recruitsHtml(): string {
    const c = this.c;
    return `<h1 class="room-title">Recruits</h1>
      <p class="room-sub">Hopefuls looking for work. New faces arrive every couple of missions. Hiring costs ⚜${RECRUIT_COST}.</p>
      <div class="class-grid">${c.recruits
        .map((r, i) => {
          const def = CLASSES[r.classId];
          return `<div class="class-card" style="--cc:${hex(def.color)}">
            <span class="glyph" style="background:${hex(def.color)}">${def.glyph}</span>
            <b>${esc(r.name)}</b><small>${esc(def.name)}: ${esc(def.blurb)}</small>
            <button class="deco-btn" data-act="hire" data-id="${i}" ${c.crowns < RECRUIT_COST ? 'disabled' : ''}>Hire</button>
          </div>`;
        })
        .join('') || '<p class="muted">No one is looking for work right now.</p>'}</div>`;
  }

  private reportHtml(notes: string[]): string {
    return `<div class="eyebrow">After-action report</div><h2>${esc(notes[0] ?? '')}</h2><div class="rule"></div>
      <ul class="report">${notes.slice(1).map((n) => `<li>${esc(n)}</li>`).join('')}</ul>
      <button class="deco-btn" data-act="close-modal">Continue</button>`;
  }

  private introHtml(): string {
    return `<div class="eyebrow">Sharn, City of Towers</div><h2>The Ninth Spire</h2><div class="rule"></div>
      <p>From a rented penthouse at the top of a Middle Menthis tower, your cell fights the threats Sharn’s Watch won’t touch: the Emerald Claw, the Cults of the Dragon Below, the Pure Flame, and the gilded schemers of the Aurum.</p>
      <p>Pick an operation in the <b>War Room</b>, level up and equip your soldiers in the <b>Barracks</b>, spend crowns in the <b>Armory</b> and <b>Workshop</b>, and hire new blood in <b>Recruits</b>.</p>
      <button class="deco-btn" data-act="close-modal">Begin</button>`;
  }

  // ------------------------------------------------------------ input

  private onChange(e: Event): void {
    const t = e.target as HTMLInputElement;
    if (t.dataset.act === 'rename' && this.selectedSoldier) {
      const s = this.c.soldiers.find((x) => x.id === this.selectedSoldier);
      const name = t.value.trim().slice(0, 24);
      if (s && name) {
        s.name = name;
        this.save();
        this.render();
      }
    }
  }

  private onClick(e: Event): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!el || (el as HTMLButtonElement).disabled) return;
    const id = el.dataset.id ?? '';
    const c = this.c;
    const err = (msg: string | null) => {
      if (msg) this.flash = msg;
    };
    switch (el.dataset.act) {
      case 'room':
        this.room = id as Room;
        this.panelOpen = true;
        this.slotPicker = null;
        break;
      case 'close-panel':
        this.panelOpen = false;
        this.slotPicker = null;
        break;
      case 'graphics':
        this.modal = this.graphicsHtml();
        break;
      case 'gfx-high':
      case 'gfx-low':
        setGfxLevel(el.dataset.act === 'gfx-high' ? 'high' : 'low');
        return;
      case 'new-campaign':
        this.modal = `<h2>Start a new campaign?</h2><p>This replaces your current progress.</p>
          <button class="deco-btn" data-act="confirm-new">Start over</button> <button class="link-btn" data-act="close-modal">Keep playing</button>`;
        break;
      case 'confirm-new':
        this.modal = null;
        this.cb.onNewCampaign();
        return;
      case 'close-modal':
        this.modal = null;
        break;
      case 'mission':
        this.selectedMission = id;
        // Start from the last squad's survivors, topped up with whoever is fit.
        for (const sid of [...this.squad]) if (c.soldiers.find((s) => s.id === sid)?.injured) this.squad.delete(sid);
        for (const s of c.soldiers) if (this.squad.size < squadSize(c) && !s.injured) this.squad.add(s.id);
        break;
      case 'toggle-squad':
        if (this.squad.has(id)) this.squad.delete(id);
        else if (this.squad.size < squadSize(c)) this.squad.add(id);
        break;
      case 'launch': {
        const m = c.missions.find((x) => x.id === this.selectedMission);
        const soldiers = c.soldiers.filter((s) => this.squad.has(s.id) && !s.injured);
        if (m && soldiers.length) {
          this.selectedMission = null;
          this.cb.onLaunch(m, soldiers);
        }
        return;
      }
      case 'soldier':
        this.selectedSoldier = id;
        this.slotPicker = null;
        break;
      case 'pick-slot':
        this.slotPicker = (id || null) as 'weapon' | 'armor' | null;
        break;
      case 'equip':
        if (this.selectedSoldier) equip(c, this.selectedSoldier, Number(id));
        this.slotPicker = null;
        this.save();
        this.cb.onChange?.();
        break;
      case 'unequip':
        if (this.selectedSoldier) unequip(c, this.selectedSoldier, 'armor');
        this.save();
        break;
      case 'level-up':
        if (this.selectedSoldier) this.levelUp = { soldierId: this.selectedSoldier, classId: null, subclass: null };
        break;
      case 'lu-cancel':
        this.levelUp = null;
        break;
      case 'lu-class':
        if (this.levelUp) this.levelUp.classId = id;
        break;
      case 'lu-sub':
        if (this.levelUp) this.levelUp.subclass = id;
        break;
      case 'lu-talent': {
        const lu = this.levelUp;
        const s = lu && c.soldiers.find((x) => x.id === lu.soldierId);
        if (lu && s && lu.classId) {
          applyLevelUp(s, lu.classId, id, lu.subclass ?? undefined);
          this.flash = `${s.name} reached level ${totalLevel(s)}.`;
          this.levelUp = null;
          this.save();
        }
        break;
      }
      case 'buy':
        err(buy(c, id));
        this.save();
        break;
      case 'sell':
        sell(c, Number(id));
        this.save();
        break;
      case 'research':
        err(startResearch(c, id));
        this.save();
        break;
      case 'hire':
        err(recruit(c, Number(id)));
        this.save();
        this.cb.onChange?.();
        break;
      default:
        return;
    }
    this.render();
  }
}

function itemLine(it: ItemDef): string {
  return `<span class="item"><b style="color:${RARITY_COLOR[it.rarity]}">${esc(it.name)}</b><small>${esc(describeItem(it))}</small></span>`;
}
