import { ABILITIES } from '../data/abilities';
import { FACTIONS } from '../data/enemies';
import { ITEMS, RARITY_COLOR } from '../data/items';
import { getMap } from '../game/mapgen';
import { SETTING } from '../data/setting';
import type { Mission } from '../game/campaign';
import type { Battle } from '../game/battle';
import { STATUSES } from '../data/statuses';
import type { AbilityId, HitChance, Unit } from '../game/types';
import { hex } from './theme';

export interface HudCallbacks {
  onAbility(id: AbilityId): void;
  onEndTurn(): void;
  onSelect(unitId: string): void;
  onStart(): void;
}

export interface HudState {
  battle: Battle;
  selected: Unit | null;
  mode: AbilityId | null;
  preview: { target: Unit; hc: HitChance; ability: AbilityId } | null;
  busy: boolean;
  /** Set while the cursor is over a move that walks into enemy overwatch. */
  danger: string | null;
  /** The enemy taking its turn right now, for the turn-order tracker. */
  acting?: string | null;
  /** Enemies the squad can currently see. */
  seen?: Unit[];
}

const $ = (id: string) => document.getElementById(id)!;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export class Hud {
  private cb: HudCallbacks;
  private bannerTimer = 0;
  private last: HudState | null = null;
  private hover: { id: AbilityId; reason: string | null } | null = null;

  constructor(cb: HudCallbacks) {
    this.cb = cb;
    $('title').textContent = SETTING.gameTitle;
    $('endturn').addEventListener('click', () => cb.onEndTurn());
    // The field log is small and can be folded away; the choice is remembered.
    const side = $('side');
    side.classList.toggle('closed', localStorage.getItem('sharn-log-closed') === '1');
    const toggle = () => {
      side.classList.toggle('closed');
      localStorage.setItem('sharn-log-closed', side.classList.contains('closed') ? '1' : '0');
    };
    $('logtoggle').addEventListener('click', toggle);
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() !== 'l' || (e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (document.getElementById('shell')?.style.display === 'none') return;
      toggle();
    });
  }

  render(s: HudState): void {
    this.last = s;
    const b = s.battle;
    $('turn').innerHTML = `Turn ${b.turn} · <span class="phase-${b.phase}">${b.phase === 'player' ? 'Your move' : 'Enemy move'}</span>`;
    (document.getElementById('endturn') as HTMLButtonElement).disabled = s.busy || b.phase !== 'player' || !!b.outcome;
    this.renderOrder(s);
    this.renderUnitCard(s);
    this.renderActions(s);
    this.renderInfo(s);
  }

  /** BG3-style turn order: the side that is acting first, one chip per unit, the current one raised. */
  private renderOrder(s: HudState): void {
    const b = s.battle;
    const el = $('turnorder');
    const squad = b.units.filter((u) => u.team === 'player' && !u.dead);
    const seen = (s.seen ?? []).filter((u) => !u.dead);
    const chip = (u: Unit): string => {
      const active = b.phase === u.team;
      const current = (b.phase === 'player' && u === s.selected) || s.acting === u.id;
      const spent = active && u.ap === 0 && !current;
      const hp = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
      const ap = u.team === 'player' && active
        ? `<span class="to-ap">${Array.from({ length: Math.max(2, u.ap) }, (_, i) => `<i class="${i < u.ap ? 'on' : ''}"></i>`).join('')}<b class="${u.bonus > 0 ? 'on' : ''}"></b></span>`
        : '';
      return `<button class="to-chip ${u.team}${current ? ' current' : ''}${spent ? ' spent' : ''}" data-id="${u.id}" title="${escapeHtml(u.name)} · ${escapeHtml(u.template.className)} · ${u.hp}/${u.maxHp} HP">
        <span class="to-face" style="--cc:${hex(u.template.color)}">${u.template.glyph}</span>
        <span class="to-hp"><i style="width:${hp}%"></i></span>${ap}</button>`;
    };
    const groups = b.phase === 'player' ? [squad, seen] : [seen, squad];
    el.innerHTML = groups
      .filter((g) => g.length)
      .map((g) => g.map(chip).join(''))
      .join('<span class="to-sep">◆</span>');
    el.querySelectorAll<HTMLButtonElement>('.to-chip.player').forEach((btn) => btn.addEventListener('click', () => this.cb.onSelect(btn.dataset.id!)));
  }

  private renderUnitCard(s: HudState): void {
    const u = s.selected;
    const el = $('unitcard');
    if (!u || u.dead) {
      el.innerHTML = '';
      el.classList.add('empty');
      return;
    }
    el.classList.remove('empty');
    const t = u.template;
    const b = s.battle;
    const hp = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
    const tags = [...u.statuses.map((st) => STATUSES[st.id].name), ...(u.overwatch ? ['Overwatch'] : [])];
    el.innerHTML = `
      <div class="uc-head">
        <span class="uc-face" style="--cc:${hex(t.color)}">${t.glyph}</span>
        <div><div class="name">${escapeHtml(u.name)}</div><div class="cls">${escapeHtml(t.className)}</div></div>
      </div>
      <div class="uc-hp"><i style="width:${hp}%"></i>${u.shield ? `<em style="width:${Math.min(100, (u.shield / u.maxHp) * 100)}%"></em>` : ''}<span>${u.hp}/${u.maxHp}${u.shield ? ` +${u.shield}` : ''}</span></div>
      <div class="uc-stats"><span>Aim <b>${t.aim}</b></span><span>Def <b>${b.defense(u)}</b></span><span>Move <b>${b.mobility(u) * 5} ft</b></span><span>Reach <b>${b.reach(u) * 5} ft</b></span></div>
      ${tags.length ? `<div class="uc-tags">${tags.map((x) => `<span class="tag">${escapeHtml(x)}</span>`).join('')}</div>` : ''}`;
  }

  private renderActions(s: HudState): void {
    const el = $('actions');
    el.innerHTML = '';
    const u = s.selected;
    if (!u || u.dead) return;
    u.template.abilities.forEach((id, i) => {
      const def = ABILITIES[id];
      if (!def) return;
      const reason = s.busy ? 'Wait' : s.battle.cannotUse(u, id);
      const btn = document.createElement('button');
      btn.className = `ability${def.bonus ? ' bonus' : ''}${def.party ? ' item' : ''}${s.mode === id ? ' active' : ''}`;
      btn.disabled = !!reason;
      btn.setAttribute('aria-label', def.name);
      const badge = def.party
        ? `<span class="badge">×${s.battle.partyCharges[id] ?? 0}</span>`
        : def.charges !== undefined ? `<span class="badge">×${u.charges[id] ?? 0}</span>` : (u.cooldowns[id] ?? 0) > 0 ? `<span class="badge">${u.cooldowns[id]}</span>` : '';
      btn.innerHTML = `<kbd>${i + 1}</kbd>${badge}${def.bonus ? '<span class="bonus-mark">▲</span>' : ''}<span class="icon">${def.icon}</span>`;
      btn.addEventListener('click', () => this.cb.onAbility(id));
      // Hovering names the ability in the panel above the bar; the bar itself stays icon-only.
      btn.addEventListener('mouseenter', () => {
        this.hover = { id, reason };
        if (this.last) this.renderInfo(this.last);
      });
      btn.addEventListener('mouseleave', () => {
        this.hover = null;
        if (this.last) this.renderInfo(this.last);
      });
      el.appendChild(btn);
    });
  }

  private renderInfo(s: HudState): void {
    const el = $('info');
    const show = (html: string) => {
      el.innerHTML = html;
      el.classList.toggle('empty', !html);
    };
    if (s.preview) {
      const { target, hc, ability } = s.preview;
      const parts = hc.breakdown
        .map(([label, v], i) => `<span class="${i === 0 ? '' : v < 0 ? 'neg' : 'pos'}">${label} ${i === 0 ? v : v > 0 ? `+${v}` : v}</span>`)
        .join('');
      return show(`<div class="chance">${hc.chance}%</div>
        <h3>${ABILITIES[ability].name} → ${escapeHtml(target.name)}</h3>
        <div class="breakdown">${parts}</div>
        <div>Crit ${hc.crit}%${hc.flanked ? ' · <span class="pos">Flanked!</span>' : ''} · Target HP ${target.hp}${target.shield ? `+${target.shield}` : ''} · ${ABILITIES[ability].effects.some((e) => e.kind === 'attack' && !e.melee) ? 'click again to aim at a body part' : 'click again to confirm'}</div>`);
    }
    if (this.hover) {
      const def = ABILITIES[this.hover.id];
      const cost = def.bonus ? '▲ Bonus action' : def.apCost === 0 ? 'Free' : def.endsTurn ? 'Ends turn' : `${def.apCost} action`;
      return show(`<h3>${def.name} <small>${cost}</small></h3><div>${def.description}</div>${this.hover.reason && this.hover.reason !== 'Wait' ? `<div class="neg">${escapeHtml(this.hover.reason)}</div>` : ''}`);
    }
    if (s.danger && !s.mode) return show(`<h3 class="danger">⚠ Overwatch</h3><div>${escapeHtml(s.danger)} will fire while you cross the red tiles.</div>`);
    if (s.mode) {
      const def = ABILITIES[s.mode];
      return show(`<h3>${def.name}</h3><div>Choose a target, or press Esc to cancel.</div>`);
    }
    if (s.battle.phase !== 'player') return show('');
    const u = s.selected;
    if (u && !u.dead && u.ap === 0 && s.battle.hasFreeActionLeft(u)) return show(`<h3>Free action ready</h3><div>Use it, pick another soldier, or press <b>Enter</b> to end the turn.</div>`);
    if (u && !u.dead && u.ap === 0 && s.battle.hasBonusLeft(u)) return show(`<h3>▲ Bonus action ready</h3><div>Use it, pick another soldier, or press <b>Enter</b> to end the turn.</div>`);
    show('');
  }

  log(text: string, cls = ''): void {
    const li = document.createElement('li');
    li.textContent = text;
    if (cls) li.className = cls;
    const el = $('log');
    el.prepend(li);
    while (el.children.length > 80) el.lastChild?.remove();
  }

  banner(text: string, enemy = false): void {
    const el = $('banner');
    el.textContent = text;
    el.className = `show${enemy ? ' enemy' : ''}`;
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => (el.className = enemy ? 'enemy' : ''), 1300);
  }

  showBriefing(mission: Mission): void {
    const map = getMap(mission.mapId);
    const f = FACTIONS[mission.faction];
    $('mission').textContent = mission.name;
    this.overlay(
      `<div class="eyebrow">${escapeHtml(SETTING.city)} · ${escapeHtml(map.name)}, ${escapeHtml(map.location)}</div>
       <h1>${escapeHtml(mission.name)}</h1>
       <div class="faction-tag" style="color:${f.color}">${escapeHtml(f.name)}</div>
       <div class="rule"></div>
       <p>${escapeHtml(mission.briefing)}</p>
       <p class="muted">${escapeHtml(f.blurb)}</p>
       <button class="deco-btn" data-act="start">Deploy</button>
       <div class="hint">Half cover is −20 to hit, full cover −40. Flanked targets take +40% crit chance. Fallen enemies may drop gear.</div>`,
      () => this.cb.onStart(),
    );
  }

  showOutcome(victory: boolean, mission: Mission, loot: string[], onReturn: () => void): void {
    const items = loot.map((id) => ITEMS[id]).filter(Boolean);
    this.overlay(
      `<div class="eyebrow">${escapeHtml(mission.name)}</div>
       <h1>${victory ? 'Victory' : 'Defeat'}</h1>
       <div class="rule"></div>
       <p>${victory ? 'The area is secure. Your squad gathers what the enemy left behind.' : 'The squad pulls back to the airship. Whatever the enemy dropped is lost.'}</p>
       ${victory && items.length ? `<p>${items.map((i) => `<b style="color:${RARITY_COLOR[i.rarity]}">${escapeHtml(i.name)}</b>`).join(' · ')}</p>` : ''}
       <button class="deco-btn" data-act="start">Return to the Spire</button>`,
      onReturn,
    );
  }

  private overlay(html: string, onButton: () => void): void {
    const el = $('overlay');
    el.innerHTML = `<div class="card">${html}</div>`;
    el.className = 'show';
    el.querySelector('button')!.addEventListener('click', () => {
      el.className = '';
      onButton();
    });
  }
}
