import { ABILITIES } from '../data/abilities';
import { RACES } from '../data/races';
import { CLASSES, EXTRA_ATTACK_CLASSES, EXTRA_ATTACK_LEVEL, VETERAN_TALENTS, type ClassDef, type Talent } from '../data/classes';
import { ENEMIES, FACTIONS, MAX_DIFFICULTY } from '../data/enemies';
import { ARMOR_LABEL, ITEMS, PROF_LABEL, RARITY_COLOR, USERS_LABEL, describeItem, type ArmorCategory, type ItemDef, type Rarity } from '../data/items';

type ArmoryTab = 'all' | 'weapons' | 'armor' | 'consumables' | 'magic';
const ARMORY_TABS: Record<ArmoryTab, { label: string; test: (it: ItemDef) => boolean }> = {
  all: { label: 'All', test: () => true },
  weapons: { label: 'Weapons', test: (it) => it.slot === 'weapon' },
  armor: { label: 'Armour & shields', test: (it) => it.slot === 'armor' || it.slot === 'shield' },
  consumables: { label: 'Consumables', test: (it) => it.slot === 'consumable' && !it.magic },
  magic: { label: 'Magic items', test: (it) => it.slot === 'consumable' && !!it.magic },
};
const RARITY_RANK: Record<Rarity, number> = { common: 0, rare: 1, epic: 2 };
import { getMap } from '../game/mapgen';
import {
  RECRUIT_COST,
  RESEARCH,
  researchStatus,
  materialsOf,
  type ResearchDef,
  buy,
  equip,
  gearSlot,
  handsClash,
  recruit,
  saveCampaign,
  sell,
  shopItems,
  squadSize,
  threatLevel,
  startResearch,
  unequip,
  type Campaign,
  type GearSlot,
  type Mission,
} from '../game/campaign';
import { MATERIALS } from '../data/materials';
import {
  MAX_LEVEL,
  featsOf,
  loadoutPerks,
  maxClasses,
  applyLevelUp,
  comboTitle,
  offeredSubclasses,
  FEAT_LEVELS,
  learnPrestige,
  prestigeEarned,
  prestigeOptions,
  prestigeSpent,
  PRESTIGE_XP,
  XP_TABLE,
  availableTalents,
  availableFeats,
  canUse,
  classSummary,
  grantsAsi,
  computeStats,
  levelableClasses,
  needsSubclass,
  pendingLevelUps,
  primaryClass,
  skillBonus,
  totalLevel,
  xpToNext,
  type Soldier,
} from '../game/soldier';
import type { PassiveFlag } from '../game/types';
import { hex } from './theme';
import { armorClass, d20Text, fmtBonus, toHitBonus } from '../game/d20';
import { gfx, setGfxLevel, type GpuInfo } from '../three/quality';
import { ItemView } from '../three/itemview';
import { ABILITY_LIST, ABILITY_NAME, BACKGROUND, CLASS_RULES, FEAT, SKILL_ABILITY, SKILL_EFFECT, fmtMod, mod } from '../data/dnd';
import type { AttackProfile } from '../game/types';
import { chapterLabel, storyProgress } from '../game/story';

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
  d20Text(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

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
  sentinel: 'Sentinel: reaction shots are taken at full aim.',
  sharpshooter: 'Sharpshooter: no long-range penalty.',
  dual_wielder: 'Dual Wielder: Off-hand Strike hits at full damage.',
  long_limbed: 'Long-Limbed: melee attacks reach 10 ft.',
};

interface LevelUpState {
  soldierId: string;
  classId: string | null;
  subclass: string | null;
  /** The talent highlighted on the promotion board, confirmed with Promote. */
  pick: string | null;
  /** The multiclass list is open. */
  multi?: boolean;
  /** Ability Score Improvement or feat for this level: "asi:str", "asi:str+dex", or "feat:alert". */
  asi?: string | null;
  /** First half of a +1 / +1 choice. */
  half?: string | null;
}

/** Rank titles shown down the side of the promotion board, one per level. */
const RANKS = ['Recruit', 'Agent', 'Operative', 'Specialist', 'Sergeant', 'Lieutenant', 'Captain', 'Major', 'Colonel', 'Commander', 'Paragon', 'Legend'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export class BaseView {
  private root: HTMLElement;
  private c: Campaign;
  private cb: BaseCallbacks;
  private room: Room = 'war';
  private panelOpen = false;
  private selectedSoldier: string | null = null;
  private selectedMission: string | null = null;
  private squad = new Set<string>();
  /** The full-screen squad select is open, and which slot's soldier picker is showing. */
  private squadScreen = false;
  private slotPick: number | null = null;
  private levelUp: LevelUpState | null = null;
  private slotPicker: GearSlot | null = null;
  /** The soldier whose gear is open on the squad screen. */
  private ssGear: string | null = null;
  /** The project picked in the Workshop tree. */
  private rsSelected: string | null = null;
  private armoryTab: ArmoryTab = 'all';
  /** Show only items this soldier can use ('' for everything). */
  private armoryFor = '';
  private armorySort: 'value' | 'rarity' | 'name' = 'value';
  private modal: string | null = null;
  /** The item open in the 3D inspector, and its viewer. */
  private inspect: string | null = null;
  private itemView: ItemView | null = null;
  private flash = '';

  constructor(root: HTMLElement, campaign: Campaign, cb: BaseCallbacks) {
    this.root = root;
    this.c = campaign;
    this.cb = cb;
    root.addEventListener('click', (e) => this.onClick(e));
    root.addEventListener('change', (e) => this.onChange(e));
    // "Who can use" lists show in one tooltip on the page, so a panel's edge never clips them.
    const tip = document.createElement('div');
    tip.className = 'who-tip';
    document.body.appendChild(tip);
    root.addEventListener('mouseover', (e) => {
      const row = (e.target as HTMLElement).closest('.shop-row, .insp-who, .rs-node');
      const pop = row?.querySelector('.who-pop, .rs-pop');
      if (!row || !pop || row.classList.contains('insp-who')) {
        tip.style.display = 'none';
        return;
      }
      const node = row.classList.contains('rs-node');
      const anchor = (node ? row.querySelector('.rs-medal') : row.querySelector('.who-count')) as HTMLElement | null;
      if (!anchor) return;
      tip.className = node ? 'who-tip rs-tip' : 'who-tip';
      tip.innerHTML = pop.innerHTML;
      tip.style.display = 'block';
      const a = anchor.getBoundingClientRect();
      const t = tip.getBoundingClientRect();
      let left: number;
      let top: number;
      if (node) {
        // Beside the node, on whichever side has room.
        left = a.right + 10 + t.width < window.innerWidth - 8 ? a.right + 10 : a.left - t.width - 10;
        top = Math.min(Math.max(8, a.top - 10), window.innerHeight - t.height - 8);
      } else {
        left = Math.min(a.right - t.width, window.innerWidth - t.width - 8);
        const below = a.bottom + 6;
        top = below + t.height > window.innerHeight - 8 ? a.top - t.height - 6 : below;
      }
      tip.style.left = `${Math.max(8, left)}px`;
      tip.style.top = `${Math.max(8, top)}px`;
    });
    root.addEventListener('mouseleave', () => (tip.style.display = 'none'));
    root.addEventListener('click', () => (tip.style.display = 'none'), true);
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || root.style.display === 'none' || this.modal) return;
      if (this.inspect) this.inspect = null;
      else if (this.levelUp) this.levelUp = null;
      else if (this.slotPick !== null) this.slotPick = null;
      else if (this.squadScreen) this.squadScreen = false;
      else if (this.panelOpen) {
        this.panelOpen = false;
        this.slotPicker = null;
      } else return;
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
    this.itemView?.dispose();
    this.itemView = null;
    this.inspect = null;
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
        <div class="chapter-chip" title="Story progress">${esc(chapterLabel(c))}</div>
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
      ${this.squadScreen && this.selectedMission ? this.squadSelectHtml() : ''}
      ${this.levelUp ? this.levelUpHtml() : ''}
      ${this.inspect ? this.inspectHtml(this.inspect) : ''}`;
    this.flash = '';
    this.itemView?.dispose();
    this.itemView = null;
    const stage = this.inspect ? this.root.querySelector<HTMLElement>('.insp-stage') : null;
    if (stage && ITEMS[this.inspect!]) {
      try {
        this.itemView = new ItemView(stage, ITEMS[this.inspect!]);
      } catch {
        stage.innerHTML = '<p class="muted">3D preview unavailable.</p>';
      }
    }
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
        const map = getMap(m.mapId);
        const counts = new Map<string, number>();
        for (const id of m.pods.flat()) counts.set(ENEMIES[id].className, (counts.get(ENEMIES[id].className) ?? 0) + 1);
        return `<button class="mission${m.id === this.selectedMission ? ' selected' : ''}${m.story ? ' story' : ''}" data-act="mission" data-id="${m.id}" style="--fc:${f.color}">
          ${m.story ? '<div class="story-tag">Story operation</div>' : ''}<div class="faction">${esc(f.name)}</div>
          <h3>${esc(m.name)}</h3>
          <div class="where">${esc(map.name)} · ${esc(map.location)}</div>
          <p>${esc(m.briefing)}</p>
          <div class="meta"><span title="Difficulty">${'◆'.repeat(m.difficulty)}${'◇'.repeat(Math.max(0, MAX_DIFFICULTY - m.difficulty))}</span><span title="Enemy level">☠ Lv ${m.threat ?? 1}</span><span>⚜ ${m.reward}</span></div>
          ${m.story ? `<div class="gate-note${(m.threat ?? 1) > threatLevel(c) ? ' warn' : ''}">${(m.threat ?? 1) > threatLevel(c) ? `Your squad averages level ${threatLevel(c)}. This operation is tuned for level ${m.threat}.` : 'Tests your best squad and gear.'}${m.bonusXp ? ` +${m.bonusXp} bonus XP each.` : ''}</div>` : ''}
          <div class="enemies">${[...counts].map(([n, k]) => `${k}× ${esc(n)}`).join(' · ')}</div>
        </button>`;
      })
      .join('');
    const max = squadSize(c);
    const squad = mission
      ? `<section class="panel squad-sum">
          <h2>Squad <small>${this.squad.size}/${max}</small></h2>
          <div class="squad-names">${[...this.squad]
            .map((id) => c.soldiers.find((x) => x.id === id))
            .filter((x): x is Soldier => !!x)
            .map((x) => `<span class="glyph sm" style="background:${hex(primaryClass(x).color)}" title="${esc(x.name)}">${primaryClass(x).glyph}</span>`)
            .join('')}</div>
          <button class="deco-btn launch" data-act="squad-open">Select squad</button>
        </section>`
      : `<section class="panel hint">Pick an operation to plan the strike.</section>`;
    return `<h1 class="room-title">War Room</h1>
      <p class="room-sub">Reports from across Sharn. Choose where the cell strikes next.</p>
      <p class="room-sub story-next">${esc(storyProgress(c))}</p>
      <div class="missions">${cards}</div>${squad}
      <section class="panel log"><h2>Cell log</h2>${c.log.slice(0, 6).map((l) => `<div>${esc(l)}</div>`).join('')}</section>`;
  }

  /** Full-screen squad select: one tall card per slot, with the soldier's kit at a glance. */
  private squadSelectHtml(): string {
    const c = this.c;
    const m = c.missions.find((x) => x.id === this.selectedMission)!;
    const f = FACTIONS[m.faction];
    const map = getMap(m.mapId);
    const max = squadSize(c);
    const order = [...this.squad];
    const slots = Array.from({ length: max }, (_, i) => {
      const s = c.soldiers.find((x) => x.id === order[i]);
      const picking = this.slotPick === i;
      if (!s) {
        return `<button class="ss-card empty${picking ? ' picking' : ''}" data-act="slot-pick" data-id="${i}">
          <span class="ss-plus">+</span><b>Add soldier</b><small>Slot ${i + 1}</small></button>`;
      }
      const st = computeStats(s);
      const cls = primaryClass(s);
      const pend = pendingLevelUps(s);
      const abil = st.abilities
        .map((id) => ABILITIES[id])
        .filter((a) => a)
        .map((a) => `<span class="ss-ab" title="${esc(a.name)}: ${esc(a.description)}"><i>${a.icon}</i>${esc(a.name)}</span>`)
        .join('');
      return `<div class="ss-card${picking ? ' picking' : ''}" style="--cc:${hex(cls.color)}">
        <div class="ss-top">
          <span class="ss-emblem"><span>${cls.glyph}</span></span>
          <span class="ss-lv"><small>Level</small><b>${totalLevel(s)}</b></span>
        </div>
        <h3 class="ss-name">${esc(s.name)}</h3>
        ${comboTitle(s) ? `<div class="combo-title">${esc(comboTitle(s)!)}</div>` : ''}
        <div class="ss-class">${esc(RACES[s.race]?.name ?? '')} ${esc(classSummary(s))}</div>
        ${pend ? `<button class="ss-promote" data-act="ss-promote" data-id="${s.id}">Promotion ready</button>` : ''}
        <div class="ss-hp"><span>HP</span><div class="ss-pips">${'<i></i>'.repeat(Math.min(st.hp, 30))}</div><b>${st.hp}</b></div>
        <div class="ss-stats">
          <div><small>AC</small><b>${armorClass(st.defense)}</b></div>
          <div><small>Move</small><b>${Math.max(3, st.mobility) * 5} ft</b></div>
          <div><small>Sight</small><b>${st.sight * 5} ft</b></div>
        </div>
        <div class="ss-scores">${ABILITY_LIST.map((ab) => `<span title="${ABILITY_NAME[ab]}"><small>${ab.toUpperCase()}</small><b>${s.scores[ab]}</b></span>`).join('')}</div>
        <div class="ss-label">Abilities</div>
        <div class="ss-abs">${abil}</div>
        <div class="ss-label">Loadout</div>
        <div class="ss-gear">
          ${[['Ranged', st.ranged], ['Melee', st.melee]]
            .map(([label, a]) => {
              const at = a as AttackProfile | null;
              if (!at) return '';
              return `<div${at.proficient === false ? ' class="nonprof"' : ''}><small>${label}</small><b style="color:${RARITY_COLOR[at.weapon!.rarity] ?? 'inherit'}">${esc(at.name)}</b><em>${at.damage[0]}-${at.damage[1]} dmg · ${fmtBonus(toHitBonus(at.aim))} to hit${at.weapon!.melee ? '' : ` · range ${at.range * 5} ft`}${at.proficient === false ? ' · not proficient' : ''}</em></div>`;
            })
            .join('')}
          <div${st.armorProficient ? '' : ' class="nonprof"'}><small>Armor</small><b${st.armor ? ` style="color:${RARITY_COLOR[st.armor.rarity] ?? 'inherit'}"` : ''}>${st.armor ? esc(st.armor.name) : 'None'}</b>${st.armor ? `<em>${ARMOR_LABEL[st.armor.category]} · +${st.armor.hp} HP · +${st.armor.defense} def</em>` : ''}</div>
        </div>
        <div class="ss-btns">
          <button class="link-btn" data-act="slot-pick" data-id="${i}">Swap</button>
          <button class="link-btn" data-act="ss-gear" data-id="${s.id}">Gear</button>
          <button class="link-btn" data-act="slot-clear" data-id="${i}">Remove</button>
        </div>
      </div>`;
    }).join('');
    let picker = '';
    if (this.slotPick !== null) {
      const bench = c.soldiers.filter((x) => !this.squad.has(x.id));
      picker = `<aside class="ss-picker">
        <h3>Slot ${this.slotPick + 1}</h3>
        ${bench.length ? '' : '<p class="muted">Everyone fit to fight is already in the squad. Hire more in Recruits.</p>'}
        ${bench
          .map((x) => {
            const hurt = x.injured > 0;
            const cls = primaryClass(x);
            return `<button class="ss-bench${hurt ? ' hurt' : ''}" data-act="slot-set" data-id="${x.id}" ${hurt ? 'disabled' : ''}>
              <span class="glyph sm" style="background:${hex(cls.color)}">${cls.glyph}</span>
              <span><b>${esc(x.name)}</b><small>Level ${totalLevel(x)} · ${esc(classSummary(x))}${hurt ? ` · wounded (${x.injured})` : ''}</small></span></button>`;
          })
          .join('')}
        <button class="link-btn" data-act="slot-cancel">Close</button>
      </aside>`;
    }
    const gearFor = this.ssGear ? c.soldiers.find((x) => x.id === this.ssGear) : undefined;
    if (gearFor) {
      picker = `<aside class="ss-picker ss-gear-drawer">
        <h3>${esc(gearFor.name)}’s gear</h3>
        <p class="muted">Swap weapons, shield and armour from the stores without leaving the briefing.</p>
        ${this.gearEditorHtml(gearFor)}
        <button class="deco-btn" data-act="ss-gear-close">Done</button>
      </aside>`;
    }
    return `<div class="squad-screen" style="--fc:${f.color}">
      <header class="ss-head">
        <div class="ss-op"><small>${esc(f.name)}</small><h1>${esc(m.name)}</h1><span>${esc(map.name)} · ${esc(map.location)}</span></div>
        <div class="ss-meta"><span>${'◆'.repeat(m.difficulty)}${'◇'.repeat(5 - m.difficulty)}</span><span>⚜ ${m.reward}</span><span>${this.squad.size}/${max} soldiers</span></div>
      </header>
      <div class="ss-row" style="--slots:${max}">${slots}</div>
      ${picker}
      <footer class="ss-foot">
        <button class="link-btn" data-act="squad-close">Back to War Room</button>
        <button class="link-btn" data-act="squad-auto">Auto-fill</button>
        <button class="link-btn" data-act="squad-clear">Clear</button>
        <button class="deco-btn launch" data-act="launch" ${this.squad.size ? '' : 'disabled'}>Board the airship</button>
      </footer>
    </div>`;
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

  /** The four gear slots with Change/Remove, and the stores picker. Used in the Barracks and on the squad screen. */
  private gearEditorHtml(s: Soldier): string {
    const p = computeStats(s).prof;
    const SLOT_NAME: Record<GearSlot, string> = { ranged: 'Ranged weapon', melee: 'Melee weapon', armor: 'Armor', shield: 'Shield' };
    const slot = (kind: GearSlot, id: string | null) => {
      const item = id ? ITEMS[id] : null;
      const ok = !item || canUse(s, item, p);
      const removable = item && (kind === 'armor' || kind === 'shield' || (s.ranged && s.melee));
      return `<div class="slot${ok ? '' : ' nonprof'}">
        <div class="slot-kind">${SLOT_NAME[kind]}</div>
        ${item ? `<b style="color:${RARITY_COLOR[item.rarity]}">${esc(item.name)}</b><small>${esc(describeItem(item))}</small>` : '<b>Empty</b>'}
        ${ok ? '' : `<small class="warn">Not proficient: ${item!.slot === 'armor' ? '-15 aim and -5 ft move' : item!.slot === 'shield' ? '-15 aim' : '-20 aim'}</small>`}
        <div class="slot-btns"><button class="link-btn" data-act="pick-slot" data-id="${kind}">Change</button>${
          removable ? `<button class="link-btn" data-act="unequip" data-id="${kind}">Remove</button>` : ''
        }</div>
      </div>`;
    };
    const picker =
      this.slotPicker &&
      `<div class="picker"><h3>Choose a ${SLOT_NAME[this.slotPicker].toLowerCase()} from the stores</h3>${
        this.c.inventory
          .map((id, i) => [ITEMS[id], i] as const)
          .filter(([it]) => it && gearSlot(it) === this.slotPicker)
          .sort(([a], [b]) => Number(canUse(s, b, p)) - Number(canUse(s, a, p)))
          .map(([it, i]) => {
            const clash = handsClash(s, it);
            if (clash) return `<div class="item-row nonprof" title="${esc(clash)}">${itemLine(it)}<span class="prof-no">${esc(clash)}</span></div>`;
            return `<button class="item-row${canUse(s, it, p) ? '' : ' nonprof'}" data-act="equip" data-id="${i}">${itemLine(it)}${
              canUse(s, it, p) ? '<span class="prof-ok">Proficient</span>' : '<span class="prof-no">Not proficient</span>'
            }</button>`;
          })
          .join('') || '<p class="muted">Nothing suitable in the stores. Buy gear in the Armory or take it from the enemy.</p>'
      }<button class="link-btn" data-act="pick-slot" data-id="">Close</button></div>`;
    return `<div class="slots four">${slot('ranged', s.ranged)}${slot('melee', s.melee)}${slot('shield', s.shield)}${slot('armor', s.armor)}</div>${picker || ''}`;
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
    const p = st.prof;
    const attack = (label: string, a: AttackProfile | null) =>
      a
        ? `<div class="atk"><small>${label}</small><b>${esc(a.name)}</b><span>${fmtBonus(toHitBonus(a.aim))} to hit · ${a.damage[0]}-${a.damage[1]} dmg · ${a.crit}% crit${
            a.weapon?.melee ? '' : ` · range ${a.range * 5} ft`
          }</span></div>`
        : '';
    const scores = ABILITY_LIST.map(
      (ab) => `<div class="score" title="${ABILITY_NAME[ab]}"><small>${ab.toUpperCase()}</small><b>${s.scores[ab]}</b><em>${fmtMod(mod(s.scores[ab]))}</em></div>`,
    ).join('');
    const weaponProfs = [...p.weapons].map((w) => PROF_LABEL[w]);
    const extras = [...p.extra].map((id) => ITEMS[id]?.name).filter(Boolean) as string[];
    const armorProfs = ['light', 'medium', 'heavy'].filter((a) => p.armor.has(a as ArmorCategory)).map((a) => ARMOR_LABEL[a as ArmorCategory]);
    const skills = [...p.skills]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([k, rank]) =>
          `<span class="skill${rank === 'expert' ? ' expert' : ''}" title="${esc(`${k} (${ABILITY_NAME[SKILL_ABILITY[k]]})${SKILL_EFFECT[k] ? `: ${SKILL_EFFECT[k]}` : ''}`)}">${
            rank === 'expert' ? '★ ' : ''
          }${esc(k)} <b>${fmtMod(skillBonus(s, k, p))}</b></span>`,
      )
      .join('');
    const originFeat = BACKGROUND[s.background]?.feat;
    const feats = featsOf(s)
      .map((f) => FEAT[f])
      .filter(Boolean)
      .map((f) => `<li><b>${esc(f.name)}${f.id === originFeat && !s.feats.includes(f.id) ? ' <small class="muted">(origin)</small>' : ''}:</b> ${esc(f.description)}</li>`)
      .join('');
    const bg = BACKGROUND[s.background];
    const bgHtml = bg
      ? `<h3>Background: ${esc(bg.name)} <small class="muted">${esc(bg.blurb)}</small></h3>
         <ul class="traits"><li><b>Skills:</b> ${esc(bg.skills.join(', '))}</li><li><b>Origin feat:</b> ${esc(FEAT[bg.feat]?.name ?? bg.feat)}</li><li><b>Scores:</b> +1 ${esc(bg.scores.map((a) => ABILITY_NAME[a]).join(', +1 '))}</li></ul>`
      : '';
    const perks = loadoutPerks(s);
    const loadoutHtml = `<div class="loadout">${
      perks.length
        ? perks.map((l) => `<span class="tag" title="${esc(l.text)}"><b>${esc(l.name)}</b> ${esc(l.text)}</span>`).join('')
        : '<span class="muted">Standard loadout. Leave a weapon slot empty to move faster, carry only light weapons for defense, or haul heavy weapons to hit harder.</span>'
    }</div>`;
    const nextFeat = FEAT_LEVELS.find((l) => l > totalLevel(s));
    const bonus = s.classes
      .map((cl) => {
        const lv = CLASS_RULES[cl.classId].asi.find((l) => l > cl.level && !FEAT_LEVELS.includes(l));
        return lv ? `${CLASSES[cl.classId].name} ${lv}` : null;
      })
      .filter(Boolean);
    const nextAsi = [nextFeat ? `character level ${nextFeat}` : null, ...bonus].filter(Boolean).join(', ');
    const race = RACES[s.race];
    const raceHtml = race
      ? `<h3>Race: ${esc(race.name)} <small class="muted">${esc(race.blurb)}</small></h3>
         <ul class="traits">${race.traits.map((t) => `<li><b>${esc(t.name)}:</b> ${esc(t.text)}</li>`).join('')}</ul>`
      : '';
    return `<section class="dossier">
      <div class="dossier-head">
        <span class="glyph lg" style="background:${hex(primaryClass(s).color)}">${primaryClass(s).glyph}</span>
        <div>
          <input class="name-input" data-act="rename" value="${esc(s.name)}" maxlength="24" aria-label="Soldier name" />
          ${comboTitle(s) ? `<div class="combo-title">${esc(comboTitle(s)!)}</div>` : ''}
          <div class="cls">Level ${totalLevel(s)} · ${esc(RACES[s.race]?.name ?? '')} ${esc(classSummary(s))}</div>
          <div class="muted">${x ? `${x.have}/${x.need} XP to next level` : 'Maximum level'} · ${s.missions} missions · ${s.kills} kills${s.injured ? ` · wounded for ${s.injured} more mission${s.injured > 1 ? 's' : ''}` : ''}</div>
        </div>
        ${pend ? `<button class="deco-btn" data-act="level-up">Level up${pend > 1 ? ` (${pend})` : ''}</button>` : ''}
      </div>
      <div class="scores">${scores}<div class="score pb" title="Proficiency bonus"><small>PROF</small><b>+${st.profBonus}</b><em>bonus</em></div></div>
      <div class="stats">${stat('HP', st.hp)}${stat('Defense', st.defense)}${stat('Move', `${st.mobility * 5} ft`)}${stat('Sight', `${st.sight * 5} ft`)}${st.shieldStart ? stat('Ward', st.shieldStart) : ''}</div>
      <div class="attacks">${attack('Ranged attack', st.ranged)}${attack('Melee attack', st.melee)}</div>
      ${this.gearEditorHtml(s)}
      ${loadoutHtml}
      ${raceHtml}
      ${bgHtml}
      ${s.polymath ? '<h3>Rare perk: Polymath <small class="muted">May study a third class.</small></h3>' : ''}
      <h3>Proficiencies</h3>
      <div class="profs">
        <div><small>Armor</small><span>${armorProfs.length ? armorProfs.join(', ') : 'None'}${p.shields ? ', shields' : ''}</span></div>
        <div><small>Weapons</small><span>${[...weaponProfs, ...extras].join(', ') || 'None'}</span></div>
        <div><small>Spellcasting</small><span>${p.spell ? ABILITY_NAME[p.spell] : 'None'}</span></div>
      </div>
      <h3>Skills <small class="muted">★ expertise (double proficiency)</small></h3><div class="skills">${skills}</div>
      <h3>Feats</h3>${feats ? `<ul class="traits">${feats}</ul>` : '<p class="muted">None yet.</p>'}
      ${nextAsi ? `<p class="muted">Next Ability Score Improvement or feat: ${esc(nextAsi)}.</p>` : ''}
      <h3>Abilities</h3><div class="abilities">${abilities}</div>
      ${flags ? `<h3>Traits</h3><ul class="traits">${flags}</ul>` : ''}
      <h3>Talent tree</h3>
      ${s.classes.map((cl) => this.treeHtml(s, CLASSES[cl.classId], cl.level, cl.subclass)).join('')}
      ${this.veteranHtml(s)}
      ${this.prestigeHtml(s)}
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
        .map((l) => {
          const at = talents.filter((t) => t.tier === l);
          if (at.length < 2) return node(at[0], l);
          // Several spells on offer at one level: show them together; the soldier learns one per level.
          const pick = at.find((t) => taken.has(t.id)) ?? at[0];
          return node({ ...pick, name: at.map((t) => t.name).join(' / '), description: at.map((t) => `${t.name}: ${t.description}`).join('\n') }, l);
        })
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
        .filter((sc) => offeredSubclasses(s, def.id).includes(sc.id))
        .map((sc) => row(sc.name, def.talents.filter((t) => t.subclass === sc.id), subclass && subclass !== sc.id ? 'dim' : subclass === sc.id ? 'chosen' : ''))
        .join('')}
    </div>`;
  }

  /** At level 12, prestige points buy talents from the paths a soldier was locked out of. */
  private prestigeHtml(s: Soldier): string {
    const earned = prestigeEarned(s);
    const spent = prestigeSpent(s);
    if (totalLevel(s) < MAX_LEVEL) {
      return `<div class="prestige locked"><h3>Prestige</h3><p class="muted">At level ${MAX_LEVEL}, ${esc(s.name)} earns prestige points: one on arrival, then one every ${PRESTIGE_XP} XP. Each buys a talent from a path they were locked out of.</p></div>`;
    }
    const left = earned - spent;
    const opts = prestigeOptions(s);
    const list = opts
      .map((t) => {
        const cls = s.classes.find((c) => t.id.startsWith(`${c.classId}.`))!;
        const path = CLASSES[cls.classId].subclasses.find((x) => x.id === t.subclass)!.name;
        const icon = t.ability ? ABILITIES[t.ability]?.icon ?? '◆' : '✧';
        return `<button class="pr-ab ${left > 0 ? 'avail' : 'locked'}" data-act="prestige" data-id="${t.id}" ${left > 0 ? '' : 'disabled'} title="${esc(t.description)}">
          <i>${icon}</i><span>${esc(t.name)}<small>${esc(path)}</small></span></button>`;
      })
      .join('');
    const next = PRESTIGE_XP - (Math.max(0, s.xp - XP_TABLE[MAX_LEVEL - 1]) % PRESTIGE_XP);
    return `<div class="prestige">
      <h3>Prestige <small class="muted">${left} point${left === 1 ? '' : 's'} to spend · next in ${next} XP</small></h3>
      <p class="muted">True mastery: learn from the paths ${esc(s.name)} turned down.</p>
      <div class="prestige-list">${list || '<p class="muted">Every locked talent is learned.</p>'}</div>
    </div>`;
  }

  private veteranHtml(s: Soldier): string {
    const counts = VETERAN_TALENTS.map((v) => [v, s.talents.filter((t) => t.split('#')[0] === v.id).length] as const).filter(([, n]) => n > 0);
    if (!counts.length) return '';
    return `<div class="muted">Veteran training: ${counts.map(([v, n]) => `${esc(v.name)} ×${n}`).join(', ')}</div>`;
  }

  /** A full-screen promotion board: dossier on the left, the class's rank-by-rank tree on the right. */
  private levelUpHtml(): string {
    const lu = this.levelUp!;
    const s = this.c.soldiers.find((x) => x.id === lu.soldierId)!;
    const classId = lu.classId ?? s.classes[0].classId;
    const def = CLASSES[classId];
    const entry = s.classes.find((c) => c.classId === classId);
    const now = entry?.level ?? 0;
    const after = now + 1;
    const lvl = totalLevel(s);
    const chooseSub = needsSubclass(s, classId);
    const sub = entry?.subclass ?? lu.subclass ?? undefined;
    const taken = new Set(s.talents.map((t) => t.split('#')[0]));
    // Talents open this level: with no path chosen yet, both paths' talents are offered (picking one picks its path).
    const open = new Set<string>();
    const offered = offeredSubclasses(s, classId);
    const paths = chooseSub && !sub ? offered : [sub];
    for (const p of paths) for (const t of availableTalents(s, classId, after, p)) open.add(t.id);
    const st = computeStats(s);

    const cell = (t: Talent, closedPath: boolean) => {
      const learned = taken.has(t.id);
      const avail = !learned && !closedPath && open.has(t.id);
      const state = learned ? 'learned' : avail ? 'avail' : t.tier > after ? 'locked' : 'closed';
      const icon = t.ability ? ABILITIES[t.ability]?.icon ?? '◆' : '✧';
      return `<button class="pr-ab ${state}${lu.pick === t.id ? ' picked' : ''}" ${avail ? `data-act="lu-pick" data-id="${t.id}"` : 'disabled'} title="${esc(t.name)}: ${esc(t.description)}">
        <i>${icon}</i><span>${esc(t.name)}</span></button>`;
    };
    // Each path column carries the class's core training alongside the path's own talents.
    // Before a path is chosen both offered paths show; after, only the chosen one does.
    // Any other class the soldier has sits in its own column on the right, for reference.
    type Col = { classId: string; id: string | null; name: string; blurb: string; other?: boolean };
    const shownPaths = sub ? [sub] : offered;
    const cols: Col[] = shownPaths.length
      ? shownPaths.map((id) => {
          const x = def.subclasses.find((y) => y.id === id)!;
          return { classId, id: x.id, name: x.name, blurb: x.blurb };
        })
      : [{ classId, id: null, name: def.name, blurb: 'Core training' }];
    for (const c of s.classes) {
      if (c.classId === classId) continue;
      const d = CLASSES[c.classId];
      const x = c.subclass ? d.subclasses.find((y) => y.id === c.subclass) : undefined;
      cols.push({ classId: c.classId, id: c.subclass ?? null, name: `${d.name} ${c.level}`, blurb: x ? x.name : 'No path yet', other: true });
    }
    const head = cols
      .map((c) => {
        if (c.other) return `<div class="pr-col other" style="--oc:${hex(CLASSES[c.classId].color)}"><b>${esc(c.name)}</b><small>${esc(c.blurb)}</small></div>`;
        if (!c.id) return `<div class="pr-col core"><b>${esc(c.name)}</b><small>${esc(c.blurb)}</small></div>`;
        const chosen = sub === c.id;
        const canPick = chooseSub && !entry?.subclass;
        return `<${canPick ? `button data-act="lu-sub" data-id="${c.id}"` : 'div'} class="pr-col path${chosen ? ' chosen' : ''}${canPick ? ' choose' : ''}">
          <b>${esc(c.name)}</b><small>${canPick && !chosen ? 'Choose this path' : esc(c.blurb)}</small></${canPick ? 'button' : 'div'}>`;
      })
      .join('');
    const otherCell = (t: Talent) => {
      const icon = t.ability ? ABILITIES[t.ability]?.icon ?? '◆' : '✧';
      return `<div class="pr-ab ${taken.has(t.id) ? 'learned' : 'locked'}" title="${esc(t.name)}: ${esc(t.description)}"><i>${icon}</i><span>${esc(t.name)}</span></div>`;
    };
    const rows = Array.from({ length: MAX_LEVEL }, (_, i) => {
      const tier = i + 1;
      const cells = cols
        .map((c) => {
          const cd = CLASSES[c.classId];
          const lv = s.classes.find((x) => x.classId === c.classId)?.level ?? 0;
          const list = cd.talents.filter((t) => t.tier === tier && (!t.subclass || t.subclass === c.id));
          const feature = (name: string, icon: string, title: string, have: boolean) =>
            `<div class="pr-ab ${have ? 'learned' : 'starter'}" title="${esc(title)}"><i>${icon}</i><span>${esc(name)}</span></div>`;
          const starters =
            tier === 1
              ? cd.starters.map((a) => feature(ABILITIES[a].name, ABILITIES[a].icon ?? '◆', ABILITIES[a].name, c.other ? true : now > 0))
              : tier === EXTRA_ATTACK_LEVEL && EXTRA_ATTACK_CLASSES.has(cd.id)
                ? [feature('Extra Attack', '⚔', 'Class feature: your first attack each turn does not end your turn.', lv >= tier)]
                : [];
          const body = c.other ? list.filter((t) => taken.has(t.id) || t.subclass).map(otherCell) : list.map((t) => cell(t, false));
          return `<div class="pr-cell${c.other ? ' other' : ''}">${[...starters, ...body].join('')}</div>`;
        })
        .join('');
      const state = tier <= now ? 'done' : tier === after ? 'current' : 'future';
      return `<div class="pr-row ${state}"><div class="pr-rank"><em>${ROMAN[i]}</em><span>${RANKS[i]}</span></div>${cells}</div>`;
    }).join('');
    const vets = VETERAN_TALENTS.map((t) => {
      const count = s.talents.filter((x) => x.split('#')[0] === t.id).length;
      return `<button class="pr-ab avail vet${lu.pick === t.id ? ' picked' : ''}" data-act="lu-pick" data-id="${t.id}" title="${esc(t.description)}">
        <i>✦</i><span>${esc(t.name)}${count ? ` ×${count}` : ''}</span></button>`;
    }).join('');

    const pick = lu.pick ? (VETERAN_TALENTS.find((t) => t.id === lu.pick) ?? def.talents.find((t) => t.id === lu.pick)) : null;
    const needPath = chooseSub && !sub;
    const asiDue = grantsAsi(s, classId);
    const ready = !!pick && !needPath && (!asiDue || !!lu.asi);
    const pickPath = pick?.subclass ? def.subclasses.find((x) => x.id === pick.subclass)?.name : null;
    const detail = pick
      ? `<div class="pr-pick"><i>${pick.ability ? ABILITIES[pick.ability]?.icon ?? '◆' : pick.id.startsWith('veteran.') ? '✦' : '✧'}</i>
          <div><b>${esc(pick.name)}</b><small>${pick.ability ? 'Ability' : pick.id.startsWith('veteran.') ? 'Veteran training' : 'Passive'}${pickPath ? ` · ${esc(pickPath)}` : ''}</small><p>${esc(pick.description)}</p></div></div>`
      : `<div class="pr-pick empty">${needPath ? `Rank ${ROMAN[after - 1]} opens a path. ${esc(def.name)} has ${def.subclasses.length} paths; ${esc(s.name)} is offered these ${offered.length}. Choose one, then pick a talent. The choice is permanent; only prestige at level ${MAX_LEVEL} reaches the others.` : 'Pick one lit talent from the board.'}</div>`;

    // Preview the combo title the chosen path would give.
    const previewTitle = (() => {
      const pathNow = entry?.subclass ?? lu.subclass ?? (pick?.subclass || undefined);
      const ghost: Soldier = { ...s, classes: s.classes.map((c) => ({ ...c })) };
      const g = ghost.classes.find((c) => c.classId === classId);
      if (g) {
        g.level++;
        g.subclass ??= pathNow;
      } else ghost.classes.push({ classId, level: 1, subclass: pathNow });
      return comboTitle(ghost);
    })();
    const owned = s.classes.map((c) => c.classId);
    const others = levelableClasses(s).filter((id) => !owned.includes(id));
    const tab = (id: string) => {
      const d = CLASSES[id];
      const l = s.classes.find((c) => c.classId === id)?.level ?? 0;
      return `<button class="pr-tab${id === classId ? ' on' : ''}" data-act="lu-class" data-id="${id}" style="--cc:${hex(d.color)}">
        <span class="glyph sm" style="background:${hex(d.color)}">${d.glyph}</span><b>${esc(d.name)}</b><small>${l ? `${l} → ${l + 1}` : 'New class'}</small></button>`;
    };
    const multi = others.length
      ? `<button class="pr-multi${lu.multi ? ' open' : ''}" data-act="lu-multi">${lu.multi ? 'Hide classes' : `Multiclass (${s.classes.length}/${maxClasses(s)})`}</button>
         ${lu.multi ? `<div class="pr-tabs others">${others.map(tab).join('')}</div>` : ''}`
      : '';
    const gainHp = def.hpPerLevel;
    const newClass = now === 0;
    let asiHtml = '';
    if (asiDue) {
      const [kind, what] = (lu.asi ?? ':').split(':');
      const plus = kind === 'asi' ? what.split('+') : [];
      const two = plus.length === 2 ? plus : lu.half ? [lu.half] : [];
      const one = plus.length === 1 ? plus[0] : null;
      const feats = availableFeats(s);
      asiHtml = `<div class="pr-asi">
        <h3>Ability Score Improvement</h3>
        <small class="muted">${FEAT_LEVELS.includes(lvl + 1) ? `Character level ${lvl + 1}` : `${esc(def.name)} ${after}`} grants +2 to one score, +1 to two scores, or a feat.</small>
        <div class="row">${ABILITY_LIST.map((ab) => `<button class="${one === ab ? 'on' : ''}" data-act="lu-asi" data-id="asi:${ab}" ${s.scores[ab] >= 20 ? 'disabled' : ''}>+2 ${ab.toUpperCase()} <small>${s.scores[ab]}</small></button>`).join('')}</div>
        <div class="row">${ABILITY_LIST.map((ab) => `<button class="${two.includes(ab) ? 'on' : ''}" data-act="lu-asi1" data-id="${ab}" ${s.scores[ab] >= 20 ? 'disabled' : ''}>+1 ${ab.toUpperCase()}</button>`).join('')}</div>
        <div class="feats">${feats
          .map((f) => `<button class="${kind === 'feat' && what === f.id ? 'on' : ''}" data-act="lu-asi" data-id="feat:${f.id}"><b>${esc(f.name)}</b><small>${esc(f.description)}</small></button>`)
          .join('')}</div>
      </div>`;
    }

    return `<div class="promo" style="--cc:${hex(def.color)}">
      <div class="promo-slash"></div>
      <aside class="promo-left">
        <div class="pr-eyebrow">Promotion</div>
        <h1 class="pr-name">${esc(s.name)}</h1>
        <div class="pr-level"><span>Level ${lvl}</span><em>▶</em><b>Level ${lvl + 1}</b></div>
        <div class="pr-summary">${esc(classSummary(s))}</div>
        ${previewTitle ? `<div class="combo-title">${esc(previewTitle)}</div>` : ''}
        <div class="pr-emblem"><span>${def.glyph}</span></div>
        <div class="pr-stats">
          <div><small>HP</small><b>${st.hp}</b><em>+${gainHp}</em></div>
          <div><small>To hit</small><b>${fmtBonus(toHitBonus(st.aim))}</b></div>
          <div><small>AC</small><b>${armorClass(st.defense)}</b></div>
          <div><small>Move</small><b>${st.mobility * 5} ft</b></div>
        </div>
        ${asiHtml}
        ${newClass ? `<div class="pr-new">Joining ${esc(def.name)} grants ${def.starters.map((a) => esc(ABILITIES[a].name)).join(', ')}.</div>` : ''}
        <h3>Advance</h3>
        <div class="pr-tabs">${owned.map(tab).join('')}${others.includes(classId) ? tab(classId) : ''}</div>
        ${multi}
      </aside>
      <section class="promo-board" style="--paths:${cols.length}">
        <header class="pr-head"><div class="pr-corner">Rank</div>${head}</header>
        <div class="pr-rows">${rows}</div>
        <div class="pr-vet"><div class="pr-rank"><em>✦</em><span>Veteran</span></div><div class="pr-vets">${vets}</div></div>
      </section>
      <footer class="promo-foot">
        ${detail}
        ${asiDue && !lu.asi ? '<div class="pr-asi-note">Also choose an Ability Score Improvement or a feat on the left.</div>' : ''}
        <div class="pr-actions">
          <button class="link-btn" data-act="lu-cancel">Back</button>
          <button class="deco-btn promote" data-act="lu-confirm" ${ready ? '' : 'disabled'}>Promote</button>
        </div>
      </footer>
    </div>`;
  }

  private armoryHtml(): string {
    const c = this.c;
    const tab = this.armoryTab;
    const who = c.soldiers.find((x) => x.id === this.armoryFor) ?? null;
    const keep = (it: ItemDef) => ARMORY_TABS[tab].test(it) && (!who || canUse(who, it));
    const order = (a: ItemDef, b: ItemDef) =>
      this.armorySort === 'name' ? a.name.localeCompare(b.name)
      : this.armorySort === 'rarity' ? RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity] || b.value - a.value
      : b.value - a.value;

    // The stash groups copies: party items show how many uses they bring to each mission.
    const counts = new Map<string, number>();
    for (const id of c.inventory) if (ITEMS[id]) counts.set(id, (counts.get(id) ?? 0) + 1);
    const owned = [...counts.keys()].map((id) => ITEMS[id]).filter(keep).sort(order);
    const stores = owned.length
      ? owned
          .map((it) => {
            const n = counts.get(it.id)!;
            const qty = n > 1 ? `<span class="qty">×${n}</span>` : '';
            const uses = it.slot === 'consumable' && n > 1 ? `<span class="uses">${n * it.uses} uses / mission</span>` : '';
            return `<div class="item-row shop-row">${itemLine(it)}<span class="meta">${qty}${uses}${this.usersHtml(it)}</span>
              <span class="row-btns"><button class="link-btn" data-act="inspect" data-id="${it.id}">Inspect</button>
              <button class="link-btn" data-act="sell" data-id="${c.inventory.indexOf(it.id)}">Sell ⚜${Math.floor(it.value / 2)}</button></span></div>`;
          })
          .join('')
      : `<p class="muted">${c.inventory.length ? 'Nothing here matches the filter.' : 'The stores are empty. Gear the enemy drops is brought here after a victory.'}</p>`;
    const forSale = shopItems(c).map((id) => ITEMS[id]).filter((it) => it && keep(it)).sort(order);
    const shop = forSale.length
      ? forSale
          .map(
            (it) => `<div class="item-row shop-row">${itemLine(it)}<span class="meta">${this.ownedHtml(it.id)}${this.usersHtml(it)}</span>
              <span class="row-btns"><button class="link-btn" data-act="inspect" data-id="${it.id}">Inspect</button>
              <button class="link-btn" data-act="buy" data-id="${it.id}" ${c.crowns < it.value ? 'disabled' : ''}>Buy ⚜${it.value}</button></span></div>`,
          )
          .join('')
      : '<p class="muted">The quartermaster has nothing like that. The Workshop can open new suppliers.</p>';
    const tabs = (Object.keys(ARMORY_TABS) as ArmoryTab[])
      .map((t) => `<button class="arm-tab${t === tab ? ' on' : ''}" data-act="arm-tab" data-id="${t}">${ARMORY_TABS[t].label}</button>`)
      .join('');
    const opt = (v: string, label: string, cur: string) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
    const forSel = [opt('', 'Anyone', this.armoryFor), ...c.soldiers.map((x) => opt(x.id, x.name, this.armoryFor))].join('');
    const sortSel = [opt('value', 'Price', this.armorySort), opt('rarity', 'Rarity', this.armorySort), opt('name', 'Name', this.armorySort)].join('');
    return `<h1 class="room-title">Armory</h1>
      <p class="room-sub">Equip weapons and armour from a soldier’s dossier in the Barracks. Consumables and magic items stay in the party stash: every copy restocks its uses at the start of each mission, and any soldier who can use one carries it into battle. Hover an item to see who can use it, or inspect it to see it up close.</p>
      <div class="arm-bar"><div class="arm-tabs">${tabs}</div>
        <label class="arm-filter">Usable by <select data-act="arm-for">${forSel}</select></label>
        <label class="arm-filter">Sort <select data-act="arm-sort">${sortSel}</select></label></div>
      <div class="two-col"><section class="panel"><h2>Stores &amp; party stash</h2>${stores}</section>
      <section class="panel"><h2>Quartermaster</h2>${shop}</section></div>`;
  }

  /** Copies of an item in the stores, and copies carried by soldiers. */
  private ownedOf(id: string): { stash: number; equipped: number } {
    const stash = this.c.inventory.filter((x) => x === id).length;
    let equipped = 0;
    for (const s of this.c.soldiers) for (const g of [s.ranged, s.melee, s.armor, s.shield]) if (g === id) equipped++;
    return { stash, equipped };
  }

  private ownedHtml(id: string): string {
    const o = this.ownedOf(id);
    const n = o.stash + o.equipped;
    if (!n) return '<span class="own-badge none">Not owned</span>';
    return `<span class="own-badge">Owned ${n}${o.equipped ? ` <small>(${o.equipped} equipped)</small>` : ''}</span>`;
  }

  private inspectHtml(id: string): string {
    const it = ITEMS[id];
    if (!it) return '';
    const forSale = shopItems(this.c).includes(id);
    const stashAt = this.c.inventory.indexOf(id);
    return `<div class="insp-back" data-act="inspect-close"><div class="insp" data-act="">
      <div class="insp-stage"></div>
      <div class="insp-side">
        <div class="insp-rarity" style="color:${RARITY_COLOR[it.rarity]}">${esc(it.rarity)}</div>
        <h2 style="color:${RARITY_COLOR[it.rarity]}">${esc(it.name)}</h2>
        <p class="insp-stats">${esc(describeItem(it))}</p>
        ${it.description ? `<p class="insp-desc">${esc(it.description)}</p>` : ''}
        ${this.ownedHtml(id)}
        <div class="insp-who">${this.usersHtml(it)}</div>
        <div class="insp-btns">
          ${forSale ? `<button class="deco-btn" data-act="buy" data-id="${id}" ${this.c.crowns < it.value ? 'disabled' : ''}>Buy ⚜${it.value}</button>` : ''}
          ${stashAt >= 0 ? `<button class="link-btn" data-act="sell" data-id="${stashAt}">Sell ⚜${Math.floor(it.value / 2)}</button>` : ''}
          <button class="link-btn" data-act="inspect-close">Close</button>
        </div>
        <p class="muted insp-hint">Drag to turn it.</p>
      </div></div></div>`;
  }

  /** "4 of 6 can use" on the row, with names in a popup on hover. */
  private usersHtml(it: ItemDef): string {
    const all = this.c.soldiers;
    const yes = all.filter((x) => canUse(x, it));
    const rule = it.slot === 'consumable' ? USERS_LABEL[it.users] : it.slot === 'weapon' ? `${PROF_LABEL[it.prof]} weapon proficiency` : it.slot === 'armor' ? `${ARMOR_LABEL[it.category]} armour proficiency` : 'Shield proficiency';
    const names = all
      .map((x) => `<li class="${canUse(x, it) ? 'ok' : 'no'}">${canUse(x, it) ? '✓' : '✗'} ${esc(x.name)} <small>${esc(classSummary(x))}</small></li>`)
      .join('');
    return `<span class="who-count ${yes.length ? '' : 'none'}">${yes.length}/${all.length} can use
      <span class="who-pop"><b>${esc(rule)}</b><ul>${names}</ul></span></span>`;
  }

  private researchHtml(): string {
    const c = this.c;
    const activeDef = c.research.active ? RESEARCH.find((r) => r.id === c.research.active!.id) : null;
    const mats = materialsOf(c);
    const matBar = Object.entries(MATERIALS)
      .map(([id, m]) => `<span class="mat${mats[id] ? '' : ' none'}" title="${esc(m.name)}: ${esc(m.description)}"><i>${m.icon}</i><b>${mats[id] ?? 0}</b><small>${esc(m.name)}</small></span>`)
      .join('');

    // Story-gated projects show as unknown until the story offers them, so the tree doesn't spoil the plot.
    const hidden = (r: ResearchDef) => {
      if (!r.requiresFlag) return false;
      const st = researchStatus(c, r);
      return st.state === 'locked' && !st.needs.some((n) => n.ok && n.text.startsWith('Story'));
    };
    const rivalsOf = (r: ResearchDef) => RESEARCH.filter((x) => r.excludes?.includes(x.id) || x.excludes?.includes(r.id));
    const pos = (id: string) => RS_LAYOUT[id] ?? [0, 0];
    const X = (col: number) => col * RS_PITCH_X + RS_PITCH_X / 2;
    const Y = (row: number) => row * RS_PITCH_Y + 60;
    const R = 24;

    // Prerequisite lines run down from each parent, across, and down into the child.
    const lines: string[] = [];
    for (const r of RESEARCH) {
      const [cx, cy] = pos(r.id);
      for (const pid of r.requires ?? []) {
        const [px, py] = pos(pid);
        const x1 = X(px), y1 = Y(py) + R, x2 = X(cx), y2 = Y(cy) - R;
        const mid = y2 - 16;
        const lit = c.research.done.includes(pid);
        lines.push(`<path class="rs-line${lit ? ' lit' : ''}" d="M${x1} ${y1} V${mid} H${x2} V${y2}"/>`);
      }
    }
    // Either/or links: red for a rival project, gold for a story fork. Drawn between neighbours on the same row.
    const pairs = new Set<string>();
    const fork = (a: string, b: string, kind: 'rival' | 'story') => {
      const key = [a, b].sort().join('|');
      if (pairs.has(key)) return;
      pairs.add(key);
      const [ax, ay] = pos(a), [bx] = pos(b);
      const [l, rr] = ax < bx ? [ax, bx] : [bx, ax];
      const y = Y(ay);
      const x1 = X(l) + R + 4, x2 = X(rr) - R - 4;
      lines.push(`<path class="rs-fork ${kind}" d="M${x1} ${y} H${x2}"/>`);
      const mx = (x1 + x2) / 2;
      lines.push(`<g class="rs-fork-mark ${kind}" transform="translate(${mx} ${y})"><rect x="-7" y="-7" width="14" height="14" transform="rotate(45)"/><text y="4" text-anchor="middle">${kind === 'rival' ? '✕' : '?'}</text></g>`);
    };
    for (const r of RESEARCH) for (const x of rivalsOf(r)) if (pos(x.id)[1] === pos(r.id)[1] && Math.abs(pos(x.id)[0] - pos(r.id)[0]) === 1) fork(r.id, x.id, 'rival');
    for (const [a, b] of RS_STORY_FORKS) fork(a, b, 'story');

    const nodes = RESEARCH.map((r) => {
      const [col, row] = pos(r.id);
      const style = `left:${X(col)}px;top:${Y(row) - R}px`;
      if (hidden(r)) {
        return `<div class="rs-node unknown" style="${style}"><div class="rs-medal">?</div><div class="rs-name">Unknown</div>
          <div class="rs-pop"><b>Unknown project</b><p>This branch opens up through a story choice you haven’t made yet.</p></div></div>`;
      }
      const st = researchStatus(c, r);
      const rivals = rivalsOf(r);
      const pop = `<b>${esc(r.name)}</b>
        <em class="rs-state ${st.state}">${RS_STATE_LABEL[st.state]}${st.state === 'closed' ? `: you chose ${esc(st.closedBy!)}` : ''}</em>
        <p>${esc(r.description)}</p>
        ${st.needs.length ? `<h4>Needs</h4><ul class="rs-needs">${st.needs.map((n) => `<li class="${n.ok ? 'ok' : 'no'}">${n.ok ? '✓' : '✗'} ${esc(n.text)}</li>`).join('')}</ul>` : ''}
        ${r.unlocks?.length ? `<h4>Gives you</h4><div class="rs-unlocks">${r.unlocks.map((u) => `<span>${esc(ITEMS[u]?.name ?? u)}</span>`).join('')}</div>` : ''}
        ${rivals.length && st.state !== 'done' && st.state !== 'closed' ? `<div class="rs-either">Either/or: funding this closes off ${esc(rivals.map((x) => x.name).join(', '))}</div>` : ''}
        <div class="rs-cost">⚜${r.cost} · ${r.duration} mission${r.duration > 1 ? 's' : ''}</div>`;
      const pct = st.state === 'active' ? (c.research.active!.progress / r.duration) * 100 : 0;
      return `<button class="rs-node ${st.state}${this.rsSelected === r.id ? ' sel' : ''}${r.requiresFlag ? ' story' : ''}" style="${style}" data-act="rs-select" data-id="${r.id}">
        <div class="rs-medal"${st.state === 'active' ? ` style="--pct:${pct}%"` : ''}>${RS_ICON[r.id] ?? '◆'}</div>
        <div class="rs-name">${esc(r.name)}</div>
        <div class="rs-pop">${pop}</div></button>`;
    }).join('');

    const cols = Math.max(...Object.values(RS_LAYOUT).map(([x]) => x)) + 1;
    const rows = Math.max(...Object.values(RS_LAYOUT).map(([, y]) => y)) + 1;
    const w = cols * RS_PITCH_X;
    const h = rows * RS_PITCH_Y + 12;
    const bands = RS_BANDS.map(([label, from, to]) => `<div class="rs-band" style="left:${from * RS_PITCH_X + 3}px;width:${(to - from + 1) * RS_PITCH_X - 6}px">${esc(label)}</div>`).join('');

    // The selected project, with its Fund button: tap a node to pick it, which also works on touch screens.
    const sel = RESEARCH.find((r) => r.id === this.rsSelected && !hidden(r));
    let detail = '<p class="muted rs-detail-empty">Hover a project to see what it needs and gives you. Click it to select it.</p>';
    if (sel) {
      const st = researchStatus(c, sel);
      const fund = st.state === 'open'
        ? `<button class="deco-btn" data-act="research" data-id="${sel.id}" ${activeDef || c.crowns < sel.cost ? 'disabled' : ''}>Fund ⚜${sel.cost}</button>${activeDef ? '<small class="muted">Finish the current project first.</small>' : c.crowns < sel.cost ? '<small class="muted">Not enough crowns.</small>' : ''}`
        : '';
      detail = `<div class="rs-detail-medal ${st.state}">${RS_ICON[sel.id] ?? '◆'}</div>
        <div class="rs-detail-body"><b>${esc(sel.name)}</b> <em class="rs-state ${st.state}">${RS_STATE_LABEL[st.state]}${st.state === 'closed' ? `: you chose ${esc(st.closedBy!)}` : ''}</em>
          <p>${esc(sel.description)}</p>
          ${st.needs.length ? `<ul class="rs-needs inline">${st.needs.map((n) => `<li class="${n.ok ? 'ok' : 'no'}">${n.ok ? '✓' : '✗'} ${esc(n.text)}</li>`).join('')}</ul>` : ''}
          ${sel.unlocks?.length ? `<div class="rs-unlocks">${sel.unlocks.map((u) => `<span>${esc(ITEMS[u]?.name ?? u)}</span>`).join('')}</div>` : ''}</div>
        <div class="rs-detail-fund"><span class="muted">⚜${sel.cost} · ${sel.duration} mission${sel.duration > 1 ? 's' : ''}</span>${fund}</div>`;
    }

    return `<h1 class="room-title">Workshop</h1>
      <p class="room-sub">Projects advance one step per mission, one at a time. Lines show what each project builds on. A red ✕ marks rival projects where funding one closes the other, and a gold ? marks a fork your story choices decide.</p>
      ${activeDef ? `<section class="panel"><h2>In progress</h2><div class="project"><div><b>${esc(activeDef.name)}</b><small>${esc(activeDef.description)}</small></div>
        <div class="progress"><i style="width:${(c.research.active!.progress / activeDef.duration) * 100}%"></i></div><small class="muted">${c.research.active!.progress}/${activeDef.duration} missions</small></div></section>` : ''}
      <div class="mat-bar compact" title="Salvage: every won operation brings home the enemy faction’s salvage. Great monsters drop rare parts.">${matBar}</div>
      <div class="rs-scroll"><div class="rs-tree2" style="width:${w}px;height:${h}px">
        ${bands}
        <svg class="rs-lines" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${lines.join('')}</svg>
        ${nodes}
      </div></div>
      <section class="panel rs-detail">${detail}</section>`;
  }

  private recruitsHtml(): string {
    const c = this.c;
    return `<h1 class="room-title">Recruits</h1>
      <p class="room-sub">Hopefuls looking for work. New faces arrive every couple of missions. Hiring costs ⚜${RECRUIT_COST}.</p>
      <div class="class-grid">${c.recruits
        .map((r, i) => {
          const def = CLASSES[r.classId];
          const race = RACES[r.race ?? ''];
          return `<div class="class-card" style="--cc:${hex(def.color)}">
            <span class="glyph" style="background:${hex(def.color)}">${def.glyph}</span>
            <b>${esc(r.name)}</b><small>${race ? `<em>${esc(race.name)}</em> ` : ''}${esc(def.name)}: ${esc(def.blurb)}</small>
            ${race ? `<small class="muted">${esc(race.traits.map((t) => t.name).join(' · '))}</small>` : ''}
            ${r.background && BACKGROUND[r.background] ? `<small>Background: <b>${esc(BACKGROUND[r.background].name)}</b> (${esc(FEAT[BACKGROUND[r.background].feat]?.name ?? '')})</small>` : ''}
            ${r.polymath ? '<small class="rare-perk">★ Rare perk: Polymath, may take a third class</small>' : ''}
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
    if (t.dataset.act === 'arm-for' || t.dataset.act === 'arm-sort') {
      if (t.dataset.act === 'arm-for') this.armoryFor = t.value;
      else this.armorySort = t.value as typeof this.armorySort;
      this.render();
      return;
    }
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
    if (!el || (el as HTMLButtonElement).disabled || !el.dataset.act) return;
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
      case 'squad-open':
        this.squadScreen = true;
        this.slotPick = null;
        break;
      case 'squad-close':
        this.squadScreen = false;
        this.slotPick = null;
        break;
      case 'squad-auto':
        for (const s of c.soldiers) if (this.squad.size < squadSize(c) && !s.injured) this.squad.add(s.id);
        break;
      case 'squad-clear':
        this.squad.clear();
        this.slotPick = null;
        break;
      case 'slot-pick':
        this.slotPick = this.slotPick === Number(id) ? null : Number(id);
        break;
      case 'slot-cancel':
        this.slotPick = null;
        break;
      case 'slot-clear': {
        const order = [...this.squad];
        order.splice(Number(id), 1);
        this.squad = new Set(order);
        this.slotPick = null;
        break;
      }
      case 'slot-set': {
        const order = [...this.squad];
        const i = this.slotPick ?? order.length;
        if (i < order.length) order[i] = id;
        else order.push(id);
        this.squad = new Set(order.slice(0, squadSize(c)));
        this.slotPick = null;
        break;
      }
      case 'ss-promote':
        this.selectedSoldier = id;
        {
          const sol = c.soldiers.find((x) => x.id === id);
          const main = sol ? [...sol.classes].sort((a, b) => b.level - a.level)[0]?.classId ?? null : null;
          this.levelUp = { soldierId: id, classId: main, subclass: null, pick: null };
        }
        break;
      case 'ss-gear':
        // Edit gear right on the squad screen instead of detouring to the Barracks.
        this.ssGear = id;
        this.selectedSoldier = id;
        this.slotPick = null;
        this.slotPicker = null;
        break;
      case 'ss-gear-close':
        this.ssGear = null;
        this.slotPicker = null;
        break;
      case 'toggle-squad':
        if (this.squad.has(id)) this.squad.delete(id);
        else if (this.squad.size < squadSize(c)) this.squad.add(id);
        break;
      case 'launch': {
        const m = c.missions.find((x) => x.id === this.selectedMission);
        const soldiers = [...this.squad].map((sid) => c.soldiers.find((s) => s.id === sid)).filter((s): s is Soldier => !!s && !s.injured);
        if (m && soldiers.length) {
          this.selectedMission = null;
          this.squadScreen = false;
          this.slotPick = null;
          this.cb.onLaunch(m, soldiers);
        }
        return;
      }
      case 'soldier':
        this.selectedSoldier = id;
        this.slotPicker = null;
        break;
      case 'pick-slot':
        this.slotPicker = (id || null) as GearSlot | null;
        break;
      case 'equip':
        if (this.selectedSoldier) {
          const msg = equip(c, this.selectedSoldier, Number(id));
          if (msg) this.flash = msg;
        }
        this.slotPicker = null;
        this.save();
        this.cb.onChange?.();
        break;
      case 'unequip':
        if (this.selectedSoldier) unequip(c, this.selectedSoldier, id as GearSlot);
        this.cb.onChange?.();
        this.save();
        break;
      case 'level-up':
        if (this.selectedSoldier) {
          const sol = c.soldiers.find((x) => x.id === this.selectedSoldier);
          const main = sol ? [...sol.classes].sort((a, b) => b.level - a.level)[0]?.classId ?? null : null;
          this.levelUp = { soldierId: this.selectedSoldier, classId: main, subclass: null, pick: null };
        }
        break;
      case 'lu-cancel':
        this.levelUp = null;
        break;
      case 'lu-class':
        if (this.levelUp) Object.assign(this.levelUp, { classId: id, subclass: null, pick: null });
        break;
      case 'lu-asi1':
        if (this.levelUp) {
          const lu = this.levelUp;
          if (lu.half === id) lu.half = null;
          else if (lu.half) {
            lu.asi = `asi:${lu.half}+${id}`;
            lu.half = null;
          } else {
            lu.half = id;
            if (lu.asi?.includes('+')) lu.asi = null;
          }
        }
        break;
      case 'lu-asi':
        if (this.levelUp) {
          this.levelUp.asi = id;
          this.levelUp.half = null;
        }
        break;
      case 'lu-multi':
        if (this.levelUp) this.levelUp.multi = !this.levelUp.multi;
        break;
      case 'prestige': {
        const sol = c.soldiers.find((x) => x.id === this.selectedSoldier);
        if (sol) {
          err(learnPrestige(sol, id));
          this.save();
        }
        break;
      }
      case 'lu-sub':
        if (this.levelUp) {
          this.levelUp.subclass = id;
          // A talent from the other path no longer fits.
          const t = this.levelUp.classId ? CLASSES[this.levelUp.classId].talents.find((x) => x.id === this.levelUp!.pick) : null;
          if (t?.subclass && t.subclass !== id) this.levelUp.pick = null;
        }
        break;
      case 'lu-pick':
        if (this.levelUp?.classId) {
          this.levelUp.pick = id;
          const t = CLASSES[this.levelUp.classId].talents.find((x) => x.id === id);
          if (t?.subclass) this.levelUp.subclass = t.subclass;
        }
        break;
      case 'lu-confirm': {
        const lu = this.levelUp;
        const s = lu && c.soldiers.find((x) => x.id === lu.soldierId);
        if (lu && s && lu.classId && lu.pick) {
          const entry = s.classes.find((x) => x.classId === lu.classId);
          applyLevelUp(s, lu.classId, lu.pick, entry?.subclass ? undefined : (lu.subclass ?? undefined), lu.asi ?? undefined);
          this.flash = `${s.name} reached level ${totalLevel(s)}.`;
          this.levelUp = null;
          this.save();
        }
        break;
      }
      case 'arm-tab':
        this.armoryTab = id as ArmoryTab;
        break;
      case 'buy':
        err(buy(c, id));
        this.save();
        break;
      case 'sell':
        sell(c, Number(id));
        this.save();
        if (this.inspect && !c.inventory.includes(this.inspect) && !shopItems(c).includes(this.inspect)) this.inspect = null;
        break;
      case 'inspect':
        this.inspect = id;
        break;
      case 'rs-select':
        this.rsSelected = id;
        break;
      case 'inspect-close':
        this.inspect = null;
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

// ------------------------------------------------------------ Workshop tree layout

const RS_PITCH_X = 104;
const RS_PITCH_Y = 112;
/** Where each project sits in the tree: [column, row]. Rows go down as projects build on each other. */
const RS_LAYOUT: Record<string, [number, number]> = {
  cannith_forgecraft: [1, 0], cannith_rifling: [0, 1], karrnathi_salvage: [2, 1],
  aberrant_grafting: [0, 2], elemental_binding: [1, 2], titan_plating: [2, 2],
  warded_cloth: [4, 0], silver_consecration: [3, 1], dragonshard_focus: [4, 1], shard_wardings: [5, 1],
  flame_armoury: [3, 2], pyre_plunder: [4, 2],
  airship_berth: [5, 2], galleon_berth: [5, 3],
  sarlonan_smiths: [6, 0], moon_forging: [6, 1],
  field_medicine: [7, 0], tharashk_contacts: [7, 1],
  aurum_contracts: [6, 2], phiarlan_shadows: [7, 2],
};
/** Pairs the story decides between: only one of each will ever open. */
const RS_STORY_FORKS: [string, string][] = [
  ['flame_armoury', 'pyre_plunder'],
  ['dragonshard_focus', 'shard_wardings'],
  ['aurum_contracts', 'phiarlan_shadows'],
];
/** Faint labels over the tree's branches: [label, first column, last column]. */
const RS_BANDS: [string, number, number][] = [
  ['House Cannith', 0, 2],
  ['Wards & Faith', 3, 5],
  ['Blades', 6, 6],
  ['Contacts', 7, 7],
];
const RS_ICON: Record<string, string> = {
  cannith_forgecraft: '⚒', field_medicine: '✚', sarlonan_smiths: '⚔', warded_cloth: '✦',
  cannith_rifling: '⌖', karrnathi_salvage: '☠', silver_consecration: '✠', tharashk_contacts: '⚖',
  flame_armoury: '☀', pyre_plunder: '♨', aurum_contracts: '♛', phiarlan_shadows: '☾',
  dragonshard_focus: '◆', shard_wardings: '✧', moon_forging: '☽',
  aberrant_grafting: '✺', elemental_binding: '☄', titan_plating: '⛨',
  airship_berth: '⚓', galleon_berth: '⚑',
};
const RS_STATE_LABEL: Record<string, string> = { done: 'Complete', active: 'In progress', open: 'Available', locked: 'Locked', closed: 'Closed' };

function itemLine(it: ItemDef): string {
  return `<span class="item"><b style="color:${RARITY_COLOR[it.rarity]}">${esc(it.name)}</b><small>${esc(describeItem(it))}</small></span>`;
}
