import Phaser from 'phaser';
import { ABILITIES } from '../data/abilities';
import { CLASSES, STARTING_SQUAD } from '../data/classes';
import { SKYBRIDGE } from '../data/maps';
import { takeEnemyTurn } from '../game/ai';
import { Battle } from '../game/battle';
import { key, samePos } from '../game/grid';
import type { AbilityId, BattleEvent, HitChance, Pos, Unit } from '../game/types';
import { Hud } from '../ui/hud';
import { COLORS, FONTS, TILE, hex } from '../ui/theme';

interface Token {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  bar: Phaser.GameObjects.Graphics;
  tag: Phaser.GameObjects.Text;
  hp: number;
  shield: number;
}

const center = (p: Pos) => ({ x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2 });

function polygon(sides: number, r: number, rotation = 0): Phaser.Math.Vector2[] {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    pts.push(new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  return pts;
}

export class BattleScene extends Phaser.Scene {
  private battle!: Battle;
  private hud: Hud;
  private tilesG!: Phaser.GameObjects.Graphics;
  private fogG!: Phaser.GameObjects.Graphics;
  private overlayG!: Phaser.GameObjects.Graphics;
  private selectG!: Phaser.GameObjects.Graphics;
  private targetLabels: Phaser.GameObjects.Text[] = [];
  private tokens = new Map<string, Token>();
  private selected: Unit | null = null;
  private mode: AbilityId | null = null;
  private preview: { target: Unit; hc: HitChance; ability: AbilityId } | null = null;
  private hover: Pos | null = null;
  private vision = new Set<string>();
  private busy = true;

  constructor() {
    super('battle');
    this.hud = new Hud({
      onAbility: (id) => this.chooseAbility(id),
      onEndTurn: () => void this.endPlayerTurn(),
      onSelect: (id) => this.select(this.battle.unit(id) ?? null),
      onStart: () => this.beginPlay(),
      onRestart: () => this.scene.restart(),
    });
  }

  create(): void {
    const squad = STARTING_SQUAD.map((m) => ({ template: CLASSES[m.classId], name: m.name }));
    this.battle = new Battle(SKYBRIDGE, squad);
    this.tokens.clear();
    this.targetLabels = [];
    this.selected = null;
    this.mode = null;
    this.preview = null;
    this.busy = true;

    this.tilesG = this.add.graphics();
    this.overlayG = this.add.graphics();
    this.selectG = this.add.graphics();
    this.fogG = this.add.graphics().setDepth(5);
    this.drawTiles();
    for (const u of this.battle.units) this.makeToken(u);

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onHover(p));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onClick(p));
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.onKey(e));
    this.time.addEvent({ delay: 50, loop: true, callback: () => this.drawSelection() });

    document.getElementById('log')!.innerHTML = '';
    this.refresh();
    this.hud.showBriefing();
  }

  private beginPlay(): void {
    this.busy = false;
    this.hud.log('Turn 1', 'turn');
    this.hud.banner('Your Turn');
    this.select(this.battle.living('player')[0] ?? null);
  }

  // ------------------------------------------------------------ drawing

  private drawTiles(): void {
    const g = this.tilesG;
    const grid = this.battle.grid;
    g.clear();
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const t = grid.tile({ x, y });
        const px = x * TILE;
        const py = y * TILE;
        if (t === 'void') {
          g.fillStyle(COLORS.void, 1).fillRect(px, py, TILE, TILE);
          g.lineStyle(1, COLORS.mist, 0.07);
          for (let i = 0; i < 3; i++) {
            const ly = py + 10 + i * 14 + ((x * 7 + y * 3) % 6);
            g.lineBetween(px + 4 + ((x + i) % 3) * 4, ly, px + TILE - 6, ly);
          }
          // Brass railing along the edge of the drop.
          g.lineStyle(2, COLORS.gold, 0.55);
          if (grid.tile({ x, y: y - 1 }) === 'floor') g.lineBetween(px, py + 1, px + TILE, py + 1);
          if (grid.tile({ x, y: y + 1 }) === 'floor') g.lineBetween(px, py + TILE - 1, px + TILE, py + TILE - 1);
          if (grid.tile({ x: x - 1, y }) === 'floor') g.lineBetween(px + 1, py, px + 1, py + TILE);
          if (grid.tile({ x: x + 1, y }) === 'floor') g.lineBetween(px + TILE - 1, py, px + TILE - 1, py + TILE);
          continue;
        }
        const alt = (x + y) % 2 === 0;
        g.fillStyle(alt ? COLORS.floorAlt : COLORS.floor, 1).fillRect(px, py, TILE, TILE);
        g.lineStyle(1, COLORS.gold, 0.07).strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
        if (alt && t === 'floor') {
          g.fillStyle(COLORS.gold, 0.06);
          g.fillTriangle(px + TILE / 2, py + 14, px + TILE - 14, py + TILE / 2, px + TILE / 2, py + TILE - 14);
          g.fillTriangle(px + TILE / 2, py + 14, px + 14, py + TILE / 2, px + TILE / 2, py + TILE - 14);
        }
        if (t === 'wall') {
          // A stepped ziggurat tower top, seen from above.
          g.fillStyle(COLORS.wall, 1).fillRect(px, py, TILE, TILE);
          g.fillStyle(COLORS.wallMid, 1).fillRect(px + 5, py + 5, TILE - 10, TILE - 10);
          g.fillStyle(COLORS.wallTop, 1).fillRect(px + 11, py + 11, TILE - 22, TILE - 22);
          g.lineStyle(1, COLORS.gold, 0.45).strokeRect(px + 5.5, py + 5.5, TILE - 11, TILE - 11);
          g.lineStyle(1, COLORS.gold, 0.3).strokeRect(px + 11.5, py + 11.5, TILE - 23, TILE - 23);
          g.lineStyle(1, COLORS.gold, 0.2);
          for (let i = 1; i < 4; i++) g.lineBetween(px + 11 + i * 6.5, py + 12, px + 11 + i * 6.5, py + TILE - 12);
        }
        if (t === 'low') {
          // A planter with a sunburst fan.
          const cx = px + TILE / 2;
          const by = py + TILE - 10;
          g.fillStyle(COLORS.brass, 1).fillRect(px + 7, py + 12, TILE - 14, TILE - 20);
          g.lineStyle(1, COLORS.gold, 0.9).strokeRect(px + 7.5, py + 12.5, TILE - 15, TILE - 21);
          g.lineStyle(1, COLORS.gold, 0.75);
          for (let i = 0; i <= 6; i++) {
            const a = Math.PI + (i / 6) * Math.PI;
            g.lineBetween(cx, by, cx + Math.cos(a) * 16, by + Math.sin(a) * 16);
          }
          g.fillStyle(COLORS.gold, 1).fillCircle(cx, by, 3);
        }
      }
    }
  }

  private drawFog(): void {
    const g = this.fogG;
    g.clear();
    const grid = this.battle.grid;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        if (!this.vision.has(key({ x, y }))) g.fillStyle(0x02040a, 0.55).fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
  }

  private makeToken(u: Unit): Token {
    const { x, y } = center(u.pos);
    const body = this.add.graphics();
    const r = 17;
    if (u.team === 'player') {
      body.fillStyle(0x000000, 0.35).fillPoints(polygon(8, r + 3, Math.PI / 8).map((p) => p.add({ x: 2, y: 3 } as Phaser.Math.Vector2)), true);
      body.fillStyle(u.template.color, 1).fillPoints(polygon(8, r, Math.PI / 8), true);
      body.lineStyle(2, COLORS.gold, 1).strokePoints(polygon(8, r, Math.PI / 8), true);
      body.lineStyle(1, COLORS.cream, 0.45).strokePoints(polygon(8, r - 5, Math.PI / 8), true);
    } else {
      const rim = u.template.id === 'skeleton' ? COLORS.bone : COLORS.emerald;
      body.fillStyle(0x000000, 0.35).fillPoints(polygon(4, r + 4).map((p) => p.add({ x: 2, y: 3 } as Phaser.Math.Vector2)), true);
      body.fillStyle(u.template.color, 1).fillPoints(polygon(4, r + 2), true);
      body.lineStyle(2, rim, 1).strokePoints(polygon(4, r + 2), true);
      body.lineStyle(1, rim, 0.4).strokePoints(polygon(4, r - 4), true);
    }
    const glyph = this.add
      .text(0, 1, u.template.glyph, { fontFamily: FONTS.display, fontSize: '18px', color: hex(COLORS.cream) })
      .setOrigin(0.5);
    const bar = this.add.graphics();
    const tag = this.add
      .text(0, 20, '', { fontFamily: FONTS.body, fontSize: '10px', color: hex(COLORS.gold), fontStyle: 'bold' })
      .setOrigin(0.5, 0);
    const root = this.add.container(x, y, [body, glyph, bar, tag]).setDepth(10);
    const token: Token = { root, body, bar, tag, hp: u.hp, shield: u.shield };
    this.tokens.set(u.id, token);
    this.drawBar(u, token);
    return token;
  }

  private drawBar(u: Unit, t: Token): void {
    const g = t.bar;
    g.clear();
    const total = u.maxHp + t.shield;
    const w = Math.min(4, 40 / total);
    const startX = -(total * (w + 1)) / 2;
    const fill = u.team === 'player' ? COLORS.gold : COLORS.emerald;
    for (let i = 0; i < total; i++) {
      const color = i < u.maxHp ? (i < t.hp ? fill : 0x333333) : COLORS.ward;
      g.fillStyle(color, 1).fillRect(startX + i * (w + 1), -27, w, 4);
    }
    const tags: string[] = [];
    if (u.overwatch) tags.push('◉ WATCH');
    if (u.statuses.some((s) => s.id === 'hunkered')) tags.push('⛉');
    if (u.statuses.some((s) => s.id === 'bound')) tags.push('⛓ BOUND');
    if (u.statuses.some((s) => s.id === 'rite')) tags.push('♦ RITE');
    t.tag.setText(tags.join(' '));
  }

  private drawSelection(): void {
    const g = this.selectG;
    g.clear();
    const u = this.selected;
    if (!u || u.dead || this.busy) return;
    const tok = this.tokens.get(u.id);
    if (!tok) return;
    const { x, y } = tok.root;
    const spin = this.time.now / 3000;
    g.lineStyle(1.5, COLORS.gold, 0.8);
    for (let i = 0; i < 16; i++) {
      const a = spin + (i / 16) * Math.PI * 2;
      g.lineBetween(x + Math.cos(a) * 23, y + Math.sin(a) * 23, x + Math.cos(a) * (i % 2 ? 27 : 31), y + Math.sin(a) * (i % 2 ? 27 : 31));
    }
  }

  /** Move range, path preview, cover shields, and target markers. */
  private drawOverlay(): void {
    const g = this.overlayG;
    g.clear();
    for (const l of this.targetLabels) l.destroy();
    this.targetLabels = [];
    const u = this.selected;
    if (!u || u.dead || this.busy || this.battle.phase !== 'player') return;

    if (!this.mode) {
      const opts = this.battle.moveOptions(u);
      for (const o of opts.values()) {
        const color = o.ap === 1 ? COLORS.move : COLORS.dash;
        g.fillStyle(color, 0.13).fillRect(o.pos.x * TILE + 2, o.pos.y * TILE + 2, TILE - 4, TILE - 4);
      }
      // Outline the edge of each range band.
      for (const o of opts.values()) {
        const color = o.ap === 1 ? COLORS.move : COLORS.dash;
        g.lineStyle(2, color, 0.75);
        for (const d of [
          { x: 0, y: -1 },
          { x: 0, y: 1 },
          { x: -1, y: 0 },
          { x: 1, y: 0 },
        ]) {
          const n = opts.get(key({ x: o.pos.x + d.x, y: o.pos.y + d.y }));
          const isSelf = samePos({ x: o.pos.x + d.x, y: o.pos.y + d.y }, u.pos);
          if ((n && n.ap <= o.ap) || (isSelf && o.ap === 1)) continue;
          const px = o.pos.x * TILE;
          const py = o.pos.y * TILE;
          if (d.y === -1) g.lineBetween(px, py + 1, px + TILE, py + 1);
          if (d.y === 1) g.lineBetween(px, py + TILE - 1, px + TILE, py + TILE - 1);
          if (d.x === -1) g.lineBetween(px + 1, py, px + 1, py + TILE);
          if (d.x === 1) g.lineBetween(px + TILE - 1, py, px + TILE - 1, py + TILE);
        }
      }
      const h = this.hover;
      const dest = h ? opts.get(key(h)) : undefined;
      if (h && dest) {
        const path = this.battle.pathTo(u, h, dest.ap * this.battle.mobility(u));
        if (path) {
          const color = dest.ap === 1 ? COLORS.move : COLORS.dash;
          g.lineStyle(3, color, 0.9);
          for (let i = 1; i < path.length; i++) {
            const a = center(path[i - 1]);
            const b = center(path[i]);
            g.lineBetween(a.x, a.y, b.x, b.y);
          }
          const end = center(h);
          g.fillStyle(color, 1).fillPoints(polygon(4, 6).map((p) => p.add(end as Phaser.Math.Vector2)), true);
        }
        this.drawCoverShields(g, h);
      } else {
        this.drawCoverShields(g, u.pos);
      }
      // Mark enemies the primary attack can hit.
      const primary = u.template.abilities.includes('strike') ? 'strike' : 'shoot';
      if (!this.battle.cannotUse(u, primary)) {
        for (const t of this.battle.abilityTargets(u, primary) as Unit[]) this.drawTargetMarker(g, u, t, primary, false);
      }
      return;
    }

    const def = ABILITIES[this.mode];
    const targets = this.battle.abilityTargets(u, this.mode);
    if (def.target === 'tile') {
      for (const p of targets as Pos[]) {
        g.fillStyle(this.mode === 'fireball' ? COLORS.crimson : COLORS.ward, 0.12).fillRect(p.x * TILE + 3, p.y * TILE + 3, TILE - 6, TILE - 6);
      }
      if (this.hover && (targets as Pos[]).some((p) => samePos(p, this.hover!))) {
        const h = this.hover;
        if (this.mode === 'fireball') {
          g.lineStyle(2, COLORS.crimson, 1).strokeRect((h.x - 1) * TILE + 2, (h.y - 1) * TILE + 2, TILE * 3 - 4, TILE * 3 - 4);
          g.fillStyle(COLORS.crimson, 0.25).fillRect((h.x - 1) * TILE + 2, (h.y - 1) * TILE + 2, TILE * 3 - 4, TILE * 3 - 4);
        } else {
          g.lineStyle(2, COLORS.ward, 1).strokeRect(h.x * TILE + 2, h.y * TILE + 2, TILE - 4, TILE - 4);
        }
      }
    } else if (def.target === 'enemy') {
      for (const t of targets as Unit[]) this.drawTargetMarker(g, u, t, this.mode, true);
    } else if (def.target === 'ally') {
      for (const t of targets as Unit[]) {
        const c = center(t.pos);
        g.lineStyle(2, COLORS.heal, 0.9).strokeCircle(c.x, c.y, 24);
      }
    }
  }

  private drawTargetMarker(g: Phaser.GameObjects.Graphics, u: Unit, t: Unit, ability: AbilityId, emphasise: boolean): void {
    const c = center(t.pos);
    const melee = ability === 'strike';
    const hc = ability === 'blood_curse' ? null : this.battle.hitChance(u, t, { melee });
    const isPreview = this.preview?.target === t;
    g.lineStyle(isPreview ? 3 : 2, COLORS.crimson, emphasise || isPreview ? 1 : 0.6);
    const r = 25;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      g.lineBetween(c.x + sx * r, c.y + sy * r, c.x + sx * (r - 8), c.y + sy * r);
      g.lineBetween(c.x + sx * r, c.y + sy * r, c.x + sx * r, c.y + sy * (r - 8));
    }
    if (hc) {
      const label = this.add
        .text(c.x, c.y - 38, `${hc.chance}%`, {
          fontFamily: FONTS.display,
          fontSize: '15px',
          color: hex(COLORS.cream),
          backgroundColor: '#0b1020',
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(15);
      this.targetLabels.push(label);
    }
  }

  private drawCoverShields(g: Phaser.GameObjects.Graphics, p: Pos): void {
    const c = center(p);
    for (const side of this.battle.grid.coverSides(p)) {
      const sx = c.x + side.dir.x * (TILE / 2 - 7);
      const sy = c.y + side.dir.y * (TILE / 2 - 7);
      const shield = [
        new Phaser.Math.Vector2(sx - 6, sy - 7),
        new Phaser.Math.Vector2(sx + 6, sy - 7),
        new Phaser.Math.Vector2(sx + 6, sy + 1),
        new Phaser.Math.Vector2(sx, sy + 7),
        new Phaser.Math.Vector2(sx - 6, sy + 1),
      ];
      if (side.value === 2) g.fillStyle(COLORS.ward, 1).fillPoints(shield, true);
      else g.fillStyle(COLORS.night, 0.9).fillPoints(shield, true);
      g.lineStyle(1.5, COLORS.ward, 1).strokePoints(shield, true);
    }
  }

  private refresh(): void {
    this.vision = this.battle.playerVision();
    this.drawFog();
    for (const u of this.battle.units) {
      const t = this.tokens.get(u.id);
      if (!t) continue;
      if (u.dead) {
        t.root.setVisible(false);
        continue;
      }
      const c = center(u.pos);
      t.root.setPosition(c.x, c.y);
      t.hp = u.hp;
      t.shield = u.shield;
      t.root.setVisible(u.team === 'player' || this.vision.has(key(u.pos)));
      this.drawBar(u, t);
    }
    this.drawOverlay();
    this.hud.render({ battle: this.battle, selected: this.selected, mode: this.mode, preview: this.preview, busy: this.busy });
  }

  // ------------------------------------------------------------ input

  private tileAt(p: Phaser.Input.Pointer): Pos | null {
    const pos = { x: Math.floor(p.worldX / TILE), y: Math.floor(p.worldY / TILE) };
    return this.battle.grid.inBounds(pos) ? pos : null;
  }

  private onHover(p: Phaser.Input.Pointer): void {
    const t = this.tileAt(p);
    if (t && this.hover && samePos(t, this.hover)) return;
    this.hover = t;
    if (!this.busy) this.drawOverlay();
  }

  private onClick(p: Phaser.Input.Pointer): void {
    if (this.busy || this.battle.phase !== 'player' || this.battle.outcome) return;
    const tile = this.tileAt(p);
    if (!tile) return;
    if (p.rightButtonDown()) return this.cancel();
    const u = this.selected;
    const clicked = this.battle.unitAt(tile);
    const visibleEnemy = clicked && clicked.team === 'enemy' && this.vision.has(key(clicked.pos)) ? clicked : null;

    if (clicked && clicked.team === 'player' && (!this.mode || ABILITIES[this.mode].target !== 'ally')) {
      this.select(clicked);
      return;
    }
    if (!u) return;

    if (this.mode) {
      const def = ABILITIES[this.mode];
      if (def.target === 'enemy' && visibleEnemy) {
        const valid = (this.battle.abilityTargets(u, this.mode) as Unit[]).includes(visibleEnemy);
        if (!valid) return;
        if (this.preview?.target === visibleEnemy) return void this.act(this.mode, visibleEnemy);
        this.setPreview(this.mode, visibleEnemy);
        return;
      }
      if (def.target === 'ally' && clicked && clicked.team === 'player') {
        if ((this.battle.abilityTargets(u, this.mode) as Unit[]).includes(clicked)) void this.act(this.mode, clicked);
        return;
      }
      if (def.target === 'tile') {
        if ((this.battle.abilityTargets(u, this.mode) as Pos[]).some((t) => samePos(t, tile))) void this.act(this.mode, tile);
        return;
      }
      return;
    }

    if (visibleEnemy) {
      const primary = u.template.abilities.includes('strike') ? 'strike' : 'shoot';
      if (!this.battle.cannotUse(u, primary) && (this.battle.abilityTargets(u, primary) as Unit[]).includes(visibleEnemy)) {
        this.mode = primary;
        this.setPreview(primary, visibleEnemy);
      }
      return;
    }
    if (this.battle.moveOptions(u).has(key(tile))) void this.doMove(u, tile);
  }

  private onKey(e: KeyboardEvent): void {
    if (document.getElementById('overlay')!.classList.contains('show')) return;
    if (e.key === 'Escape') return this.cancel();
    if (e.key === 'Enter') return void this.endPlayerTurn();
    if (e.key === 'Tab') {
      e.preventDefault();
      return this.cycle();
    }
    const n = Number(e.key);
    if (n >= 1 && n <= 9 && this.selected) {
      const id = this.selected.template.abilities[n - 1];
      if (id) this.chooseAbility(id);
    }
  }

  private cancel(): void {
    this.mode = null;
    this.preview = null;
    this.refresh();
  }

  private cycle(): void {
    const squad = this.battle.living('player');
    const ready = squad.filter((u) => u.ap > 0);
    const list = ready.length ? ready : squad;
    if (!list.length) return;
    const i = this.selected ? list.indexOf(this.selected) : -1;
    this.select(list[(i + 1) % list.length]);
  }

  private select(u: Unit | null): void {
    if (this.busy || (u && (u.dead || u.team !== 'player'))) return;
    this.selected = u;
    this.mode = null;
    this.preview = null;
    this.refresh();
  }

  private chooseAbility(id: AbilityId): void {
    const u = this.selected;
    if (!u || this.busy || this.battle.cannotUse(u, id)) return;
    const def = ABILITIES[id];
    if (def.target === 'none') return void this.act(id);
    if (this.mode === id) return this.cancel();
    this.mode = id;
    this.preview = null;
    const targets = this.battle.abilityTargets(u, id);
    if (def.target === 'enemy' && targets.length) this.setPreview(id, targets[0] as Unit);
    else this.refresh();
  }

  private setPreview(ability: AbilityId, target: Unit): void {
    const u = this.selected!;
    const hc =
      ability === 'blood_curse'
        ? { chance: 100, crit: 0, cover: 0 as const, flanked: false, breakdown: [['Curse always lands', 100]] as [string, number][] }
        : this.battle.hitChance(u, target, { melee: ability === 'strike' });
    this.preview = { target, hc, ability };
    this.refresh();
  }

  // ------------------------------------------------------------ actions

  private async doMove(u: Unit, dest: Pos): Promise<void> {
    await this.run(this.battle.move(u, dest));
  }

  private async act(id: AbilityId, target?: Unit | Pos): Promise<void> {
    const u = this.selected;
    if (!u) return;
    this.mode = null;
    this.preview = null;
    await this.run(this.battle.useAbility(u, id, target));
  }

  /** Plays out a player action, then hands over to the enemy if the squad is spent. */
  private async run(events: BattleEvent[]): Promise<void> {
    this.busy = true;
    this.refresh();
    await this.play(events);
    this.busy = false;
    if (this.battle.outcome) return this.finish();
    if (this.selected?.dead) this.selected = null;
    if (!this.selected || this.selected.ap === 0) {
      const next = this.battle.living('player').find((s) => s.ap > 0);
      if (next) this.selected = next;
    }
    this.refresh();
    if (this.battle.living('player').every((s) => s.ap === 0)) {
      await this.delay(400);
      await this.endPlayerTurn();
    }
  }

  private async endPlayerTurn(): Promise<void> {
    if (this.busy || this.battle.phase !== 'player' || this.battle.outcome) return;
    this.busy = true;
    this.mode = null;
    this.preview = null;
    this.battle.endPhase();
    this.refresh();
    this.hud.banner('Emerald Claw Activity', true);
    await this.delay(900);
    for (const e of [...this.battle.living('enemy')]) {
      if (this.battle.outcome) break;
      const events = takeEnemyTurn(this.battle, e);
      if (!events.length) continue;
      await this.play(events);
      this.refresh();
      await this.delay(200);
    }
    if (this.battle.outcome) return this.finish();
    this.battle.endPhase();
    this.busy = false;
    this.hud.log(`Turn ${this.battle.turn}`, 'turn');
    this.hud.banner('Your Turn');
    this.select(this.battle.living('player')[0] ?? null);
  }

  private finish(): void {
    this.busy = true;
    this.refresh();
    this.time.delayedCall(700, () => this.hud.showOutcome(this.battle.outcome === 'victory'));
  }

  // ------------------------------------------------------------ animation

  private delay(ms: number): Promise<void> {
    return new Promise((r) => this.time.delayedCall(ms, r));
  }

  private tween(cfg: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((r) => this.tweens.add({ ...cfg, onComplete: () => r() }));
  }

  private shown(u: Unit, p: Pos): boolean {
    return u.team === 'player' || this.vision.has(key(p));
  }

  private float(p: Pos, text: string, color: number, big = false): void {
    const c = center(p);
    const t = this.add
      .text(c.x, c.y - 20, text, { fontFamily: FONTS.display, fontSize: big ? '24px' : '17px', color: hex(color), stroke: '#05070d', strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(30);
    this.tweens.add({ targets: t, y: c.y - 58, alpha: 0, duration: 1300, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  private async play(events: BattleEvent[]): Promise<void> {
    for (const ev of events) {
      const unit = 'unit' in ev ? this.battle.unit(ev.unit) : undefined;
      const tok = unit ? this.tokens.get(unit.id) : undefined;
      switch (ev.type) {
        case 'move': {
          if (!unit || !tok) break;
          const visible = ev.path.some((p) => this.shown(unit, p));
          tok.root.setVisible(visible);
          if (!visible) {
            const end = center(ev.path[ev.path.length - 1]);
            tok.root.setPosition(end.x, end.y);
            break;
          }
          for (const p of ev.path.slice(1)) {
            const c = center(p);
            tok.root.setVisible(this.shown(unit, p));
            await this.tween({ targets: tok.root, x: c.x, y: c.y, duration: 90 });
          }
          break;
        }
        case 'teleport': {
          if (!tok) break;
          await this.tween({ targets: tok.root, alpha: 0, scale: 0.4, duration: 180 });
          const c = center(ev.to);
          tok.root.setPosition(c.x, c.y);
          await this.tween({ targets: tok.root, alpha: 1, scale: 1, duration: 180 });
          this.vision = this.battle.playerVision();
          this.drawFog();
          break;
        }
        case 'attack':
          await this.animateAttack(ev);
          break;
        case 'damage':
          if (!unit || !tok) break;
          tok.hp = ev.hpAfter;
          tok.shield = ev.shieldAfter;
          this.drawBar(unit, tok);
          this.float(unit.pos, `-${ev.damage}`, COLORS.crimson);
          this.cameras.main.shake(120, 0.003);
          await this.delay(200);
          break;
        case 'heal':
          if (!unit || !tok) break;
          tok.hp = ev.hpAfter;
          this.drawBar(unit, tok);
          this.float(unit.pos, `+${ev.amount}`, COLORS.heal);
          await this.delay(450);
          break;
        case 'shield':
          if (!unit || !tok) break;
          tok.shield = ev.shieldAfter;
          this.drawBar(unit, tok);
          this.float(unit.pos, `+${ev.amount} ward`, COLORS.ward);
          await this.delay(450);
          break;
        case 'status':
          if (!unit || !tok) break;
          this.drawBar(unit, tok);
          if (this.shown(unit, unit.pos)) {
            this.float(unit.pos, ev.text, COLORS.gold);
            await this.delay(400);
          }
          break;
        case 'death':
          if (!tok) break;
          await this.tween({ targets: tok.root, alpha: 0, scale: 1.5, duration: 400 });
          tok.root.setVisible(false);
          break;
        case 'aoe': {
          const c = center(ev.center);
          const fx = this.add.graphics().setDepth(25);
          const state = { r: 4 };
          await this.tween({
            targets: state,
            r: TILE * 1.7,
            duration: 380,
            onUpdate: () => {
              fx.clear();
              fx.fillStyle(0xff8a3d, 0.45).fillCircle(c.x, c.y, state.r);
              fx.lineStyle(3, COLORS.gold, 0.9).strokeCircle(c.x, c.y, state.r);
              for (let i = 0; i < 12; i++) {
                const a = (i / 12) * Math.PI * 2;
                fx.lineBetween(c.x, c.y, c.x + Math.cos(a) * state.r, c.y + Math.sin(a) * state.r);
              }
            },
          });
          this.cameras.main.shake(220, 0.008);
          await this.tween({ targets: fx, alpha: 0, duration: 250 });
          fx.destroy();
          break;
        }
        case 'tile':
          this.drawTiles();
          break;
        case 'spawn': {
          if (!unit) break;
          const t = this.makeToken(unit);
          t.root.setAlpha(0).setVisible(this.shown(unit, unit.pos));
          await this.tween({ targets: t.root, alpha: 1, duration: 400 });
          break;
        }
        case 'alert':
          this.hud.banner('Contact!', true);
          this.vision = this.battle.playerVision();
          this.drawFog();
          await this.delay(600);
          break;
        case 'log':
          this.hud.log(ev.text);
          break;
      }
    }
  }

  private async animateAttack(ev: Extract<BattleEvent, { type: 'attack' }>): Promise<void> {
    const att = this.battle.unit(ev.attacker);
    const tgt = this.battle.unit(ev.target);
    if (!att || !tgt) return;
    const at = this.tokens.get(att.id)!;
    const tt = this.tokens.get(tgt.id)!;
    tt.root.setVisible(true);
    at.root.setVisible(true);
    const a = { x: at.root.x, y: at.root.y };
    const b = { x: tt.root.x, y: tt.root.y };
    if (ev.melee) {
      await this.tween({ targets: at.root, x: a.x + (b.x - a.x) * 0.45, y: a.y + (b.y - a.y) * 0.45, duration: 110, yoyo: true });
    } else {
      const color = att.team === 'player' ? (att.template.id === 'wizard' ? 0xff8a3d : COLORS.gold) : COLORS.emerald;
      const miss = ev.hit ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 40, y: (Math.random() - 0.5) * 40 };
      const bolt = this.add.graphics().setDepth(25);
      const s = { t: 0 };
      await this.tween({
        targets: s,
        t: 1,
        duration: 220,
        onUpdate: () => {
          bolt.clear();
          const hx = a.x + (b.x + miss.x - a.x) * s.t;
          const hy = a.y + (b.y + miss.y - a.y) * s.t;
          const tx = a.x + (b.x + miss.x - a.x) * Math.max(0, s.t - 0.25);
          const ty = a.y + (b.y + miss.y - a.y) * Math.max(0, s.t - 0.25);
          bolt.lineStyle(3, color, 1).lineBetween(tx, ty, hx, hy);
          bolt.fillStyle(COLORS.cream, 1).fillCircle(hx, hy, 2.5);
        },
      });
      bolt.destroy();
    }
    tt.hp = ev.hpAfter;
    tt.shield = ev.shieldAfter;
    this.drawBar(tgt, tt);
    if (ev.hit) {
      this.float(tgt.pos, ev.crit ? `CRIT -${ev.damage}` : `-${ev.damage}`, ev.crit ? COLORS.gold : COLORS.crimson, ev.crit);
      this.cameras.main.shake(140, ev.crit ? 0.006 : 0.003);
    } else {
      this.float(tgt.pos, 'MISS', COLORS.cream);
    }
    await this.delay(350);
  }
}
