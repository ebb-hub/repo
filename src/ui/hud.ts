import { ABILITIES } from '../data/abilities';
import { FACTIONS } from '../data/enemies';
import { ITEMS, RARITY_COLOR } from '../data/items';
import { getMap } from '../game/mapgen';
import { SETTING } from '../data/setting';
import type { Mission } from '../game/campaign';
import type { Battle } from '../game/battle';
import { STATUSES } from '../data/statuses';
import { DAMAGE_ICON, DAMAGE_LABEL, type DamageType } from '../data/damage';
import { armorClass, d20Text, fmtBonus, toHitBonus } from '../game/d20';
import type { AbilityId, D20Roll, HitChance, Unit } from '../game/types';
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
  return d20Text(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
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
      <div class="uc-stats"><span>Hit <b>${fmtBonus(toHitBonus(t.aim))}</b></span><span>AC <b>${armorClass(b.defense(u))}</b></span><span>Move <b>${b.mobility(u) * 5} ft</b></span><span>Reach <b>${b.reach(u) * 5} ft</b></span></div>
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
      const d = hc.d20;
      const sign = (v: number) => (v >= 0 ? `+${v}` : `${v}`);
      const row = ([label, v]: [string, number]) => `<span class="${v < 0 ? 'neg' : 'pos'}">${escapeHtml(label)} ${sign(v)}</span>`;
      const need = Math.max(2, Math.min(20, d.ac - d.bonus));
      const adv = d.adv > 0 ? '<span class="pos">Advantage</span>' : d.adv < 0 ? `<span class="neg">Disadvantage: ${escapeHtml(d.advWhy.join(', '))}</span>` : '';
      const confirm = ABILITIES[ability].effects.some((e) => e.kind === 'attack' && !e.melee) ? 'click again to aim at a body part' : 'click again to confirm';
      if (d.auto) {
        return show(`<div class="chance">100%</div><h3>${ABILITIES[ability].name} → ${escapeHtml(target.name)}</h3>
          <div>Never misses · Target HP ${target.hp}${target.shield ? `+${target.shield}` : ''} · ${confirm}</div>`);
      }
      return show(`<div class="chance">${hc.chance}%</div>
        <h3>${ABILITIES[ability].name} → ${escapeHtml(target.name)}</h3>
        <div class="d20-line"><b class="d20-chip">d20 ${sign(d.bonus)}</b> vs <b class="ac-chip">AC ${d.ac}</b> <span class="need">needs ${need}+ on the die</span> ${adv}</div>
        <div class="breakdown"><em>Attack</em>${d.bonusParts.map(row).join('')}</div>
        <div class="breakdown"><em>AC</em>${d.acParts.map(([k, v], i) => (i === 0 ? `<span>${escapeHtml(k)} ${v}</span>` : row([k, v]))).join('')}</div>
        ${typeLine(s, target, ability)}
        <div>Crit on ${d.critOn === 20 ? 'a natural 20' : `${d.critOn}-20`}${hc.flanked ? ' · <span class="pos">Flanked!</span>' : ''} · Target HP ${target.hp}${target.shield ? `+${target.shield}` : ''} · ${confirm}</div>`);
    }
    if (this.hover) {
      const def = ABILITIES[this.hover.id];
      const cost = def.bonus ? '▲ Bonus action' : def.apCost === 0 ? 'Free' : def.endsTurn ? 'Ends turn' : `${def.apCost} action`;
      const dt = def.effects.map((e) => (e.kind === 'attack' || e.kind === 'blast' ? e.dtype : undefined)).find(Boolean);
      const chaos = def.effects.some((e) => e.kind === 'attack' && e.randomType);
      const dtLine = chaos ? '<div class="dt-line">✺ Random element</div>' : dt && dt !== 'piercing' ? `<div class="dt-line">${DAMAGE_ICON[dt]} ${DAMAGE_LABEL[dt]}</div>` : '';
      return show(`<h3>${def.name} <small>${cost}</small></h3><div>${def.description}</div>${dtLine}${this.hover.reason && this.hover.reason !== 'Wait' ? `<div class="neg">${escapeHtml(this.hover.reason)}</div>` : ''}`);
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
       <div class="hint">Half cover is +2 AC, full cover +5 AC. Flanked targets crit more often, and some enemies are weak to certain damage types. Fallen enemies may drop gear.</div>`,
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

const D20_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <polygon points="50,3 91,26 91,74 50,97 9,74 9,26" fill="#1a1d2e" stroke="#d4af37" stroke-width="3"/>
  <polygon points="50,22 77,68 23,68" fill="none" stroke="#8f7630" stroke-width="2"/>
  <path d="M50 3 L50 22 M91 26 L77 68 M9 26 L23 68 M50 97 L23 68 M50 97 L77 68 M91 74 L77 68 M9 74 L23 68 M9 26 L50 22 M91 26 L50 22" stroke="#8f7630" stroke-width="1.5" fill="none"/>
</svg>`;

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Throws the d20 on screen: the die tumbles, lands on the natural roll, and the sum against the
 * target's AC shows whether it hit. With advantage or disadvantage both dice land and the one
 * that doesn't count fades.
 */
export async function showD20(roll: D20Roll, o: { who: string; enemy: boolean; hit: boolean; crit: boolean; fast?: boolean }): Promise<void> {
  if (roll.auto) return;
  let el = document.getElementById('dice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'dice';
    document.body.appendChild(el);
  }
  const quick = o.enemy || o.fast;
  const keep = roll.adv > 0 ? roll.dice.indexOf(Math.max(...roll.dice)) : roll.adv < 0 ? roll.dice.indexOf(Math.min(...roll.dice)) : 0;
  el.className = o.enemy ? 'enemy' : '';
  el.innerHTML = `<div class="dice-who">${escapeHtml(o.who)}${roll.adv > 0 ? ' · advantage' : roll.adv < 0 ? ' · disadvantage' : ''}</div>
    <div class="dice-row">${roll.dice.map(() => `<div class="die spin">${D20_SVG}<b>?</b></div>`).join('')}</div>
    <div class="dice-sum">&nbsp;</div>`;
  void el.offsetWidth;
  el.classList.add('show');
  const dice = [...el.querySelectorAll<HTMLElement>('.die')];
  const spinMs = quick ? 320 : 620;
  const t0 = performance.now();
  while (performance.now() - t0 < spinMs) {
    for (const d of dice) d.querySelector('b')!.textContent = String(1 + Math.floor(Math.random() * 20));
    await wait(55);
  }
  dice.forEach((d, i) => {
    const n = roll.dice[i];
    d.classList.remove('spin');
    d.classList.add('land');
    if (n === 20) d.classList.add('nat20');
    if (n === 1) d.classList.add('nat1');
    if (i !== keep) d.classList.add('drop');
    d.querySelector('b')!.textContent = String(n);
  });
  const total = roll.natural + roll.bonus;
  const verdict = o.crit ? '<span class="crit">CRITICAL</span>' : o.hit ? '<span class="hit">HIT</span>' : '<span class="miss">MISS</span>';
  const why = roll.natural === 20 ? 'Natural 20' : roll.natural === 1 ? 'Natural 1' : `${roll.natural} ${roll.bonus >= 0 ? '+' : '−'} ${Math.abs(roll.bonus)} = ${total}`;
  el.querySelector('.dice-sum')!.innerHTML = `${why} <small>vs AC ${roll.ac}</small> · ${verdict}`;
  await wait(quick ? 520 : 900);
  el.classList.remove('show');
  await wait(120);
}

/** "Fire damage: it is weak to this" under the shot preview, when the target's defences matter. */
function typeLine(s: HudState, target: Unit, ability: AbilityId): string {
  const u = s.selected;
  if (!u) return '';
  const atk = ABILITIES[ability].effects.find((e) => e.kind === 'attack') as { dtype?: DamageType; melee?: boolean } | undefined;
  if (!atk) return '';
  const dt = atk.dtype ?? s.battle.damageType(u, atk.melee);
  const d = s.battle.defenses(target);
  const verdict = d.immune.includes(dt) ? '<span class="neg">immune: no damage</span>' : d.resist.includes(dt) ? '<span class="neg">resisted: half damage</span>' : d.vulnerable.includes(dt) ? '<span class="pos">weak to it: double damage</span>' : '';
  return `<div>${DAMAGE_ICON[dt]} ${DAMAGE_LABEL[dt]} damage${verdict ? ` · ${verdict}` : ''}</div>`;
}
