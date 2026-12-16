import { ABILITIES } from '../data/abilities';
import { MISSION_ONE, SETTING } from '../data/setting';
import type { Battle } from '../game/battle';
import type { AbilityId, HitChance, Unit } from '../game/types';
import { hex } from './theme';

export const ABILITY_ICONS: Record<AbilityId, string> = {
  shoot: '➶',
  strike: '⚔',
  overwatch: '◉',
  hunker: '⛉',
  action_surge: '⚡',
  second_wind: '✚',
  fireball: '☀',
  misty_step: '❖',
  arcane_infusion: '⬢',
  healing_salve: '⚗',
  crimson_rite: '♦',
  blood_curse: '⛓',
  raise_dead: '☠',
};

export interface HudCallbacks {
  onAbility(id: AbilityId): void;
  onEndTurn(): void;
  onSelect(unitId: string): void;
  onStart(): void;
  onRestart(): void;
}

export interface HudState {
  battle: Battle;
  selected: Unit | null;
  mode: AbilityId | null;
  preview: { target: Unit; hc: HitChance; ability: AbilityId } | null;
  busy: boolean;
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
    $('mission').textContent = MISSION_ONE.codename;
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
    const squad = s.battle.units.filter((u) => u.team === 'player');
    const el = $('roster');
    el.innerHTML = `<h2>${escapeHtml(SETTING.playerOrg)}</h2>`;
    for (const u of squad) {
      const card = document.createElement('div');
      card.className = `soldier${u === s.selected ? ' selected' : ''}${u.dead ? ' dead' : ''}`;
      const ap = u.dead ? '' : `<span class="ap">${[0, 1].map((i) => `<i class="${i < u.ap ? 'on' : ''}"></i>`).join('')}</span>`;
      const tags = [
        ...u.statuses.map((st) => st.id),
        ...(u.overwatch ? ['overwatch'] : []),
      ];
      card.innerHTML = `
        <div class="glyph" style="background:${hex(u.template.color)}">${u.template.glyph}</div>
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
      <div class="stats">HP ${u.hp}/${u.maxHp}${u.shield ? ` +${u.shield} ward` : ''} · Aim ${t.aim} · Move ${s.battle.mobility(u)} · Def ${s.battle.defense(u)}</div>`;
  }

  private renderActions(s: HudState): void {
    const el = $('actions');
    el.innerHTML = '';
    const u = s.selected;
    if (!u || u.dead) return;
    u.template.abilities.forEach((id, i) => {
      const def = ABILITIES[id];
      const reason = s.busy ? 'Wait' : s.battle.cannotUse(u, id);
      const btn = document.createElement('button');
      btn.className = `ability${s.mode === id ? ' active' : ''}`;
      btn.disabled = !!reason;
      btn.title = `${def.name}: ${def.description}${reason ? `\n(${reason})` : ''}`;
      const badge =
        def.charges !== undefined ? `<span class="badge">×${u.charges[id] ?? 0}</span>` : (u.cooldowns[id] ?? 0) > 0 ? `<span class="badge">${u.cooldowns[id]}</span>` : '';
      btn.innerHTML = `<kbd>${i + 1}</kbd>${badge}<span class="icon">${ABILITY_ICONS[id]}</span><span>${def.name}</span>`;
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
    if (s.mode) {
      const def = ABILITIES[s.mode];
      el.innerHTML = `<h3>${def.name}</h3><div>${def.description}</div><div>Choose a target, or press Esc to cancel.</div>`;
      return;
    }
    if (s.battle.phase === 'enemy') {
      el.innerHTML = '<h3>Enemy activity</h3><div>The Emerald Claw is moving…</div>';
      return;
    }
    el.innerHTML = `<h3>Orders</h3><div>Click a lit tile to move: <span style="color:var(--teal)">teal</span> costs one action, <span style="color:#e8a33d">amber</span> is a dash that uses both. Click an enemy to attack. <b>Tab</b> cycles soldiers. Scroll to zoom; <b>WASD</b> or right-drag to pan.</div>`;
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

  showBriefing(): void {
    this.overlay(
      `<div class="eyebrow">${escapeHtml(SETTING.city)} · ${escapeHtml(MISSION_ONE.location)}</div>
       <h1>${escapeHtml(MISSION_ONE.codename)}</h1>
       <div class="rule"></div>
       ${MISSION_ONE.briefing.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
       <button class="deco-btn" data-act="start">Deploy</button>
       <div class="hint">Cover matters: half cover is −20 to hit, full cover −40. Flanked targets take +40% crit chance.</div>`,
      () => this.cb.onStart(),
    );
  }

  showOutcome(victory: boolean): void {
    this.overlay(
      `<div class="eyebrow">${escapeHtml(MISSION_ONE.codename)}</div>
       <h1>${victory ? 'Victory' : 'Defeat'}</h1>
       <div class="rule"></div>
       <p>${escapeHtml(victory ? MISSION_ONE.victory : MISSION_ONE.defeat)}</p>
       <button class="deco-btn" data-act="start">Play Again</button>`,
      () => this.cb.onRestart(),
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
