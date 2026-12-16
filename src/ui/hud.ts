import { ABILITIES } from '../data/abilities';
import { FACTIONS } from '../data/enemies';
import { ITEMS, RARITY_COLOR } from '../data/items';
import { MAPS } from '../data/maps';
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
}

const $ = (id: string) => document.getElementById(id)!;

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function pips(u: Unit): string {
  let out = '';
  for (let i = 0; i < u.maxHp; i++) out += `<i class="pip${i < u.hp ? '' : ' empty'}"></i>`;
  for (let i = 0; i < u.shield; i++) out += '<i class="pip ward"></i>';
  return out;
}

export class Hud {
  private cb: HudCallbacks;
  private bannerTimer = 0;

  constructor(cb: HudCallbacks) {
    this.cb = cb;
    $('title').textContent = SETTING.gameTitle;
    $('endturn').addEventListener('click', () => cb.onEndTurn());
  }

  render(s: HudState): void {
    const b = s.battle;
    $('turn').innerHTML = `Turn ${b.turn} · <span class="phase-${b.phase}">${b.phase === 'player' ? 'Your move' : 'Emerald Claw'}</span>`;
    (document.getElementById('endturn') as HTMLButtonElement).disabled = s.busy || b.phase !== 'player' || !!b.outcome;
    this.renderRoster(s);
    this.renderUnitCard(s);
    this.renderActions(s);
    this.renderInfo(s);
  }

  private renderRoster(s: HudState): void {
    const squad = s.battle.units.filter((u) => u.team === 'player' && !(u.summoned && u.dead));
    const el = $('roster');
    el.innerHTML = `<h2>${escapeHtml(SETTING.playerOrg)}</h2>`;
    for (const u of squad) {
      const card = document.createElement('div');
      card.className = `soldier${u === s.selected ? ' selected' : ''}${u.dead ? ' dead' : ''}`;
      const dots = Array.from({ length: Math.max(2, u.ap) }, (_, i) => i);
      const ap = u.dead
        ? ''
        : `<span class="ap">${dots.map((i) => `<i class="${i < u.ap ? 'on' : ''}"></i>`).join('')}<b class="bonus${u.bonus > 0 ? ' on' : ''}" title="Bonus action"></b></span>`;
      const tags = [
        ...u.statuses.map((st) => STATUSES[st.id].name),
        ...(u.overwatch ? ['overwatch'] : []),
      ];
      card.innerHTML = `
        <div class="glyph${u.template.glyph.length > 1 ? ' two' : ''}" style="background:${hex(u.template.color)}">${u.template.glyph}</div>
        <div class="name">${escapeHtml(u.name)}${ap}</div>
        <div class="cls">${u.dead ? 'Down' : u.template.className}</div>
        <div class="pips">${pips(u)}</div>
        ${tags.length ? `<div class="tags" style="grid-column:2">${tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>` : ''}`;
      if (!u.dead) card.addEventListener('click', () => this.cb.onSelect(u.id));
      el.appendChild(card);
    }
  }

  private renderUnitCard(s: HudState): void {
    const u = s.selected;
    const el = $('unitcard');
    if (!u) {
      el.innerHTML = '';
      return;
    }
    const t = u.template;
    el.innerHTML = `
      <div class="name">${escapeHtml(u.name)}</div>
      <div class="cls">${t.className} · ${t.weapon}</div>
      <div class="stats">HP ${u.hp}/${u.maxHp}${u.shield ? ` +${u.shield} ward` : ''} · Aim ${t.aim} · Move ${s.battle.mobility(u)} · Def ${s.battle.defense(u)} · Dmg ${t.damage[0]}-${t.damage[1]}</div>`;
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
      btn.className = `ability${def.bonus ? ' bonus' : ''}${s.mode === id ? ' active' : ''}`;
      btn.disabled = !!reason;
      btn.title = `${def.name}${def.bonus ? ' (bonus action)' : ''}: ${def.description}${reason ? `\n(${reason})` : ''}`;
      const badge =
        def.charges !== undefined ? `<span class="badge">×${u.charges[id] ?? 0}</span>` : (u.cooldowns[id] ?? 0) > 0 ? `<span class="badge">${u.cooldowns[id]}</span>` : '';
      btn.innerHTML = `<kbd>${i + 1}</kbd>${badge}${def.bonus ? '<span class="bonus-mark" title="Bonus action">▲</span>' : ''}<span class="icon">${def.icon}</span><span>${def.name}</span>`;
      btn.addEventListener('click', () => this.cb.onAbility(id));
      el.appendChild(btn);
    });
  }

  private renderInfo(s: HudState): void {
    const el = $('info');
    if (s.preview) {
      const { target, hc, ability } = s.preview;
      const parts = hc.breakdown
        .map(([label, v], i) => `<span class="${i === 0 ? '' : v < 0 ? 'neg' : 'pos'}">${label} ${i === 0 ? v : v > 0 ? `+${v}` : v}</span>`)
        .join('');
      el.innerHTML = `<div class="chance">${hc.chance}%</div>
        <h3>${ABILITIES[ability].name} → ${escapeHtml(target.name)}</h3>
        <div class="breakdown">${parts}</div>
        <div>Crit ${hc.crit}%${hc.flanked ? ' · <span class="pos">Flanked!</span>' : ''} · Target HP ${target.hp}${target.shield ? `+${target.shield}` : ''}. Click again to confirm.</div>`;
      return;
    }
    if (s.danger && !s.mode) {
      el.innerHTML = `<h3 class="danger">⚠ Overwatch</h3><div>${escapeHtml(s.danger)} will fire at this soldier while they move along the red part of this path.</div>`;
      return;
    }
    if (s.mode) {
      const def = ABILITIES[s.mode];
      el.innerHTML = `<h3>${def.name}</h3><div>${def.description}</div><div>Choose a target, or press Esc to cancel.</div>`;
      return;
    }
    if (s.battle.phase === 'enemy') {
      el.innerHTML = '<h3>Enemy activity</h3><div>The Emerald Claw is moving…</div>';
      return;
    }
    const u = s.selected;
    if (u && !u.dead && u.ap === 0 && !s.battle.hasFreeActionLeft(u) && s.battle.hasBonusLeft(u)) {
      el.innerHTML = `<h3>Bonus action ready</h3><div>${escapeHtml(u.name)} is out of actions but can still use a bonus action (the buttons marked ▲). Use it, pick another soldier, or press <b>Enter</b> to end the turn.</div>`;
      return;
    }
    if (u && !u.dead && u.ap === 0 && s.battle.hasFreeActionLeft(u)) {
      el.innerHTML = `<h3>Free action ready</h3><div>${escapeHtml(u.name)} can still use a free action such as Action Surge. Use it, pick another soldier, or press <b>Enter</b> to end the turn.</div>`;
      return;
    }
    el.innerHTML = `<h3>Orders</h3><div>Click a lit tile to move: <span style="color:var(--teal)">teal</span> costs one action, <span style="color:#e8a33d">amber</span> is a dash that uses both. Click an enemy to attack. Tiles marked with a red eye are watched by enemy overwatch. Buttons marked ▲ are bonus actions: one per turn, on top of your two actions. <b>Tab</b> cycles soldiers. Scroll to zoom; <b>WASD</b> or right-drag to pan.</div>`;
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
    const map = MAPS[mission.mapId];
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
