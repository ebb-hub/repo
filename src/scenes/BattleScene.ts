import Phaser from 'phaser';
import { ABILITIES } from '../data/abilities';
import { ITEMS, RARITY_COLOR } from '../data/items';
import { MAPS, MAP_COLS, MAP_ROWS } from '../data/maps';
import type { BattleResult, Mission } from '../game/campaign';
import { buildTemplate, type Soldier } from '../game/soldier';
import { takeEnemyTurn } from '../game/ai';
import { Battle } from '../game/battle';
import { key, samePos } from '../game/grid';
import type { AbilityId, BattleEvent, HitChance, Pos, Unit } from '../game/types';
import { Hud } from '../ui/hud';
import { LOW_H, TH, TW, WALL_H, depthOf, diamond, isoLayout, toScreen, toTile, type IsoLayout } from '../ui/iso';
import { COLORS, FONTS, hex } from '../ui/theme';

interface Token {
  root: Phaser.GameObjects.Container;
  bar: Phaser.GameObjects.Graphics;
  tag: Phaser.GameObjects.Text;
  hp: number;
  shield: number;
}

type Pt = { x: number; y: number };
const V = (pts: Pt[]) => pts as Phaser.Math.Vector2[];
const FIGURE_H = 44;

export interface BattleData {
  mission: Mission;
  soldiers: Soldier[];
  onEnd(result: BattleResult): void;
}

/** Shades a colour toward black (f < 1) or white (f > 1). */
function shade(c: number, f: number): number {
  const ch = (s: number) => {
    const v = (c >> s) & 0xff;
    return Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1))));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

const EDGES: [Pos, number, number][] = [
  [{ x: 1, y: 0 }, 1, 2],
  [{ x: 0, y: 1 }, 2, 3],
  [{ x: -1, y: 0 }, 3, 0],
  [{ x: 0, y: -1 }, 0, 1],
];

export class BattleScene extends Phaser.Scene {
  readonly layout: IsoLayout;
  private battle!: Battle;
  private hud: Hud;
  private floorG!: Phaser.GameObjects.Graphics;
  private fogG!: Phaser.GameObjects.Graphics;
  private overlayG!: Phaser.GameObjects.Graphics;
  private selectG!: Phaser.GameObjects.Graphics;
  private props = new Map<string, Phaser.GameObjects.Graphics>();
  private targetLabels: Phaser.GameObjects.Text[] = [];
  private tokens = new Map<string, Token>();
  private selected: Unit | null = null;
  private mode: AbilityId | null = null;
  private preview: { target: Unit; hc: HitChance; ability: AbilityId } | null = null;
  private hover: Pos | null = null;
  private vision = new Set<string>();
  private busy = true;
  private danger: string | null = null;
  private cfg!: BattleData;
  private panKeys?: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() {
    super('battle');
    this.layout = isoLayout(MAP_COLS, MAP_ROWS);
    this.hud = new Hud({
      onAbility: (id) => this.chooseAbility(id),
      onEndTurn: () => void this.endPlayerTurn(),
      onSelect: (id) => this.select(this.battle.unit(id) ?? null),
      onStart: () => this.beginPlay(),
    });
  }

  private at(p: Pos): Pt {
    return toScreen(this.layout, p);
  }

  init(data: BattleData): void {
    this.cfg = data;
  }

  create(): void {
    const { mission, soldiers } = this.cfg;
    const squad = soldiers.map((s) => ({ template: buildTemplate(s), name: s.name, soldierId: s.id }));
    this.battle = new Battle(MAPS[mission.mapId], squad, Math.random, mission.pods);
    this.danger = null;
    this.hover = null;
    this.tokens.clear();
    this.props.clear();
    this.targetLabels = [];
    this.selected = null;
    this.mode = null;
    this.preview = null;
    this.busy = true;

    this.drawBackdrop();
    this.floorG = this.add.graphics().setDepth(1);
    this.fogG = this.add.graphics().setDepth(2);
    this.overlayG = this.add.graphics().setDepth(3);
    this.selectG = this.add.graphics().setDepth(4);
    this.drawFloor();
    this.drawProps();
    for (const u of this.battle.units) this.makeToken(u);

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onHover(p));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onClick(p));
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => this.onKey(e));
    this.setupCamera();
    this.time.addEvent({ delay: 50, loop: true, callback: () => this.drawSelection() });

    document.getElementById('log')!.innerHTML = '';
    this.refresh();
    this.hud.showBriefing(mission);
  }

  /** RTS-style camera: scroll to zoom toward the cursor, WASD/arrow keys or right-drag to pan. */
  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setZoom(1).setScroll(0, 0);
    cam.setBounds(0, 0, this.layout.width, this.layout.height);
    this.input.on('wheel', (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const before = cam.getWorldPoint(p.x, p.y);
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.88 : 1.14), 1, 2.4));
      cam.preRender();
      const after = cam.getWorldPoint(p.x, p.y);
      cam.scrollX += before.x - after.x;
      cam.scrollY += before.y - after.y;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.rightButtonDown()) return;
      cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
      cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
    });
    this.panKeys = this.input.keyboard?.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT') as Record<string, Phaser.Input.Keyboard.Key>;
  }

  update(_time: number, delta: number): void {
    const k = this.panKeys;
    if (!k) return;
    const cam = this.cameras.main;
    const step = (delta * 0.6) / cam.zoom;
    if (k.W.isDown || k.UP.isDown) cam.scrollY -= step;
    if (k.S.isDown || k.DOWN.isDown) cam.scrollY += step;
    if (k.A.isDown || k.LEFT.isDown) cam.scrollX -= step;
    if (k.D.isDown || k.RIGHT.isDown) cam.scrollX += step;
  }

  private beginPlay(): void {
    this.busy = false;
    this.hud.log('Turn 1', 'turn');
    this.hud.banner('Your Turn');
    this.select(this.battle.living('player')[0] ?? null);
  }

  // ------------------------------------------------------------ drawing

  /** Distant Sharn skyline and a sunburst, drawn once behind the battlefield. */
  private drawBackdrop(): void {
    const g = this.add.graphics().setDepth(0);
    const { width, height } = this.layout;
    const cx = width / 2;
    g.lineStyle(2, COLORS.gold, 0.05);
    for (let i = 0; i < 40; i++) {
      const a = Math.PI + (i / 39) * Math.PI;
      g.lineBetween(cx, height * 0.95, cx + Math.cos(a) * width, height * 0.95 + Math.sin(a) * width);
    }
    let x = 0;
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    while (x < width) {
      const w = 18 + rand() * 40;
      const h = 60 + rand() * 220;
      const top = height - h;
      g.fillStyle(0x0d1428, 1).fillRect(x, top, w, h);
      g.fillRect(x + w * 0.2, top - h * 0.08, w * 0.6, h * 0.08);
      g.fillRect(x + w * 0.4, top - h * 0.16, w * 0.2, h * 0.08);
      g.fillStyle(COLORS.gold, 0.12);
      for (let wy = top + 8; wy < height - 6; wy += 11) if (rand() > 0.6) g.fillRect(x + 4 + rand() * (w - 10), wy, 2, 3);
      x += w + 4 + rand() * 18;
    }
  }

  private drawFloor(): void {
    const g = this.floorG;
    const grid = this.battle.grid;
    g.clear();
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const p = { x, y };
        const t = grid.tile(p);
        const d = diamond(this.layout, p);
        if (t === 'void') {
          g.fillStyle(COLORS.void, 0.85).fillPoints(V(d), true);
          const c = this.at(p);
          const wob = ((x * 5 + y * 3) % 7) - 3;
          g.lineStyle(1, COLORS.mist, 0.08).lineBetween(c.x - 14, c.y + wob, c.x + 10, c.y + wob);
          continue;
        }
        const alt = (x + y) % 2 === 0;
        g.fillStyle(alt ? COLORS.floorAlt : COLORS.floor, 1).fillPoints(V(d), true);
        g.lineStyle(1, COLORS.gold, 0.1).strokePoints(V(d), true);
        if (alt && t === 'floor') g.fillStyle(COLORS.gold, 0.07).fillPoints(V(diamond(this.layout, p, 0.62)), true);
        // A brass railing and a sheer drop along any edge that meets the void.
        for (const [dir, a, b] of EDGES) {
          if (grid.tile({ x: x + dir.x, y: y + dir.y }) !== 'void') continue;
          if (dir.x === 1 || dir.y === 1) {
            g.fillStyle(0x0a0f1e, 1).fillPoints(V([d[a], d[b], { x: d[b].x, y: d[b].y + 26 }, { x: d[a].x, y: d[a].y + 26 }]), true);
          }
          g.lineStyle(2, COLORS.gold, 0.8).lineBetween(d[a].x, d[a].y, d[b].x, d[b].y);
        }
      }
    }
  }

  /** Towers and cover are separate objects so they can be depth-sorted and faded when in the way. */
  private drawProps(): void {
    for (const g of this.props.values()) g.destroy();
    this.props.clear();
    const grid = this.battle.grid;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const p = { x, y };
        const t = grid.tile(p);
        if (t !== 'wall' && t !== 'low') continue;
        const g = this.add.graphics().setDepth(depthOf(p, 1));
        const front = x === grid.width - 1 || y === grid.height - 1;
        const edge = front || x === 0 || y === 0;
        if (t === 'wall') this.drawTower(g, p, front ? 10 : edge ? WALL_H * 0.75 : WALL_H);
        else this.drawPlanter(g, p);
        this.props.set(key(p), g);
      }
    }
  }

  private drawBlock(g: Phaser.GameObjects.Graphics, p: Pos, inset: number, base: number, h: number, colors: [number, number, number]): Pt[][] {
    const b = diamond(this.layout, p, inset, base);
    const t = diamond(this.layout, p, inset, base + h);
    const left = [b[3], b[2], t[2], t[3]];
    const right = [b[2], b[1], t[1], t[2]];
    g.fillStyle(colors[0], 1).fillPoints(V(left), true);
    g.fillStyle(colors[1], 1).fillPoints(V(right), true);
    g.fillStyle(colors[2], 1).fillPoints(V(t), true);
    return [left, right, t];
  }

  /** A stepped Art Deco tower with fluted faces and gold trim. */
  private drawTower(g: Phaser.GameObjects.Graphics, p: Pos, h: number): void {
    const [left, right, top] = this.drawBlock(g, p, 0.04, 0, h, [0x1a2033, 0x262d45, 0x323a58]);
    g.lineStyle(1, COLORS.gold, 0.22);
    for (const face of [left, right]) {
      for (let i = 1; i < 4; i++) {
        const f = i / 4;
        const bx = face[0].x + (face[1].x - face[0].x) * f;
        const by = face[0].y + (face[1].y - face[0].y) * f;
        g.lineBetween(bx, by - 3, bx, by - h + 6);
      }
    }
    g.lineStyle(1.5, COLORS.gold, 0.65).strokePoints(V(top), true);
    if (h >= WALL_H * 0.7) {
      const [, , step] = this.drawBlock(g, p, 0.38, h, 7, [0x1f263c, 0x2c3450, 0x3b4466]);
      g.lineStyle(1, COLORS.gold, 0.8).strokePoints(V(step), true);
      const c = this.at(p);
      g.fillStyle(COLORS.gold, 0.9).fillCircle(c.x, c.y - h - 7, 2);
    }
  }

  /** A brass planter with a sunburst fan on each face. */
  private drawPlanter(g: Phaser.GameObjects.Graphics, p: Pos): void {
    const [left, right, top] = this.drawBlock(g, p, 0.18, 0, LOW_H, [0x5e4b28, 0x7a6338, 0x8f7845]);
    g.lineStyle(1, COLORS.gold, 0.85).strokePoints(V(top), true);
    for (const face of [left, right]) {
      const mx = (face[0].x + face[1].x) / 2;
      const my = (face[0].y + face[1].y) / 2 - 1;
      g.lineStyle(1, COLORS.gold, 0.75);
      for (let i = 0; i <= 4; i++) {
        const a = Math.PI + (i / 4) * Math.PI;
        g.lineBetween(mx, my, mx + Math.cos(a) * 9, my + Math.sin(a) * 8);
      }
    }
    const c = this.at(p);
    g.fillStyle(0x2f6b4a, 1).fillEllipse(c.x, c.y - LOW_H - 3, 22, 9);
    g.fillStyle(0x3e8a5f, 1).fillEllipse(c.x - 3, c.y - LOW_H - 5, 12, 6);
  }

  private drawFog(): void {
    const g = this.fogG;
    g.clear();
    const grid = this.battle.grid;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const p = { x, y };
        if (!this.vision.has(key(p))) g.fillStyle(0x02040a, 0.5).fillPoints(V(diamond(this.layout, p)), true);
      }
    }
  }

  /** Stylised standing figures: squad members in tailored coats, the Claw in hooded emerald cloaks. */
  private makeToken(u: Unit): Token {
    const s = this.at(u.pos);
    const body = this.add.graphics();
    this.drawFigure(body, u);
    const bar = this.add.graphics();
    const tag = this.add
      .text(0, 8, '', { fontFamily: FONTS.body, fontSize: '10px', color: hex(COLORS.gold), fontStyle: 'bold', stroke: '#05070d', strokeThickness: 3 })
      .setOrigin(0.5, 0);
    const root = this.add.container(s.x, s.y, [body, bar, tag]).setDepth(depthOf(u.pos, 2));
    const token: Token = { root, bar, tag, hp: u.hp, shield: u.shield };
    this.tokens.set(u.id, token);
    this.drawBar(u, token);
    return token;
  }

  /** Stylised standing figures, one look per kind of unit. */
  private drawFigure(body: Phaser.GameObjects.Graphics, u: Unit): void {
    const col = u.template.color;
    const kind = u.template.figure ?? (u.team === 'player' ? 'soldier' : 'cloak');
    const rim = u.team === 'player' ? COLORS.gold : kind === 'skeleton' ? COLORS.bone : COLORS.emerald;
    body.fillStyle(0x000000, 0.35).fillEllipse(0, 0, 30, 12);
    body.lineStyle(2, rim, 0.85).strokeEllipse(0, 0, 30, 13);
    const coat = (l: number, r: number, top: number) => {
      body.fillStyle(shade(col, 0.72), 1).fillPoints(V([{ x: -l, y: -2 }, { x: -l + 3, y: top + 2 }, { x: 0, y: top }, { x: 0, y: -2 }]), true);
      body.fillStyle(col, 1).fillPoints(V([{ x: 0, y: -2 }, { x: 0, y: top }, { x: r - 3, y: top + 2 }, { x: r, y: -2 }]), true);
    };
    switch (kind) {
      case 'soldier':
        body.fillStyle(0x161b29, 1).fillRect(-5, -12, 4, 12).fillRect(1, -12, 4, 12);
        body.fillStyle(shade(col, 0.75), 1).fillPoints(V([{ x: -10, y: -10 }, { x: -7, y: -32 }, { x: 0, y: -34 }, { x: 0, y: -10 }]), true);
        body.fillStyle(col, 1).fillPoints(V([{ x: 0, y: -10 }, { x: 0, y: -34 }, { x: 7, y: -32 }, { x: 10, y: -10 }]), true);
        body.lineStyle(1.5, COLORS.gold, 1).lineBetween(-10, -10, 10, -10);
        body.lineStyle(1, COLORS.gold, 0.8).lineBetween(0, -33, 0, -11);
        body.fillStyle(shade(col, 1.2), 1).fillRect(-9, -34, 18, 4);
        body.fillStyle(0xe2c7a3, 1).fillCircle(0, -39, 5);
        body.fillStyle(0x1a1410, 1).fillRect(-5, -45, 10, 3);
        body.lineStyle(1, COLORS.gold, 0.9).strokeCircle(0, -39, 5.5);
        break;
      case 'skeleton':
        body.lineStyle(2.5, COLORS.bone, 1);
        body.lineBetween(-4, 0, -2, -14).lineBetween(4, 0, 2, -14);
        body.lineBetween(0, -14, 0, -32).lineBetween(-8, -28, 8, -28).lineBetween(-8, -28, -10, -16).lineBetween(8, -28, 12, -18);
        body.lineStyle(1.5, COLORS.bone, 0.8);
        for (let i = 0; i < 3; i++) body.lineBetween(-5, -24 + i * 3, 5, -24 + i * 3);
        body.fillStyle(COLORS.bone, 1).fillCircle(0, -37, 5);
        body.fillStyle(0x000000, 1).fillCircle(-2, -37, 1.2).fillCircle(2, -37, 1.2);
        body.lineStyle(2, 0x8a8a8a, 1).lineBetween(12, -18, 18, -30);
        break;
      case 'brute':
        // Hulking: wide shoulders, extra arms for aberrations, a glaive for knights.
        coat(14, 14, -36);
        body.fillStyle(shade(col, 1.3), 1).fillRect(-14, -38, 28, 6);
        body.fillStyle(shade(col, 0.5), 1).fillCircle(0, -42, 6);
        body.fillStyle(rim, 1).fillCircle(-2, -43, 1.2).fillCircle(2, -43, 1.2);
        body.lineStyle(3, shade(col, 0.6), 1).lineBetween(-14, -32, -20, -16).lineBetween(14, -32, 20, -16);
        if (u.template.undead) body.lineStyle(2, 0x777777, 1).lineBetween(20, -2, 22, -52);
        else body.lineStyle(2, shade(col, 0.6), 1).lineBetween(-12, -24, -22, -26).lineBetween(12, -24, 22, -26);
        break;
      case 'construct':
        body.fillStyle(0x3a4250, 1).fillRect(-11, -26, 22, 20);
        body.fillStyle(col, 1).fillRect(-9, -24, 18, 16);
        body.lineStyle(1.5, COLORS.gold, 1).strokeRect(-11, -26, 22, 20);
        body.fillStyle(0x9cf0ff, 1).fillCircle(0, -16, 3);
        if (u.template.mobility === 0) {
          body.lineStyle(4, 0x3a4250, 1).lineBetween(0, -18, 16, -28);
          body.fillStyle(0x3a4250, 1).fillRect(-12, -6, 24, 6);
        } else {
          body.fillStyle(0x3a4250, 1).fillRect(-10, -6, 5, 6).fillRect(5, -6, 5, 6);
          body.fillStyle(0x3a4250, 1).fillRect(-6, -34, 12, 8);
        }
        break;
      case 'zealot':
        coat(10, 10, -34);
        body.fillStyle(0xe8e2d0, 1).fillRect(-4, -32, 8, 28);
        body.fillStyle(0xffb347, 1).fillTriangle(0, -26, -3, -18, 3, -18);
        body.fillStyle(0xb0b0b8, 1).fillCircle(0, -39, 5.5);
        body.fillStyle(0x10141c, 1).fillRect(-4, -40, 8, 2);
        if (u.template.range > 2) body.lineStyle(2, 0x6b4a2a, 1).beginPath().arc(12, -24, 12, -1.2, 1.2).strokePath();
        else body.lineStyle(2.5, 0xc0c0c8, 1).lineBetween(12, -2, 14, -50);
        break;
      case 'noble':
        coat(9, 9, -32);
        body.lineStyle(1.5, 0xffd166, 1).lineBetween(-9, -2, 9, -2).lineBetween(0, -31, 0, -4);
        body.fillStyle(0xe2c7a3, 1).fillCircle(0, -37, 5);
        body.fillStyle(0xd4af37, 1).fillRect(-6, -40, 12, 3);
        body.fillStyle(0xffd166, 1).fillRect(-4, -38, 8, 2);
        body.fillStyle(0x111111, 1).fillRect(-5, -50, 10, 9).fillRect(-7, -42, 14, 2);
        break;
      default: {
        // Hooded cloak.
        body.fillStyle(shade(col, 0.7), 1).fillPoints(V([{ x: -11, y: -2 }, { x: -5, y: -40 }, { x: 0, y: -46 }, { x: 0, y: -2 }]), true);
        body.fillStyle(col, 1).fillPoints(V([{ x: 0, y: -2 }, { x: 0, y: -46 }, { x: 5, y: -40 }, { x: 11, y: -2 }]), true);
        body.fillStyle(0x05080a, 1).fillEllipse(0, -36, 7, 8);
        body.fillStyle(rim, 1).fillCircle(-1.5, -36, 1).fillCircle(1.5, -36, 1);
        body.lineStyle(1.5, rim, 0.9).lineBetween(-11, -2, 11, -2);
        body.fillStyle(rim, 1).fillPoints(V([{ x: 0, y: -26 }, { x: 4, y: -21 }, { x: 0, y: -16 }, { x: -4, y: -21 }]), true);
        if (u.template.abilities.length > 2) {
          body.lineStyle(2, 0x6b5a3a, 1).lineBetween(-14, 2, -14, -46);
          body.fillStyle(shade(rim, 1.4), 0.9).fillCircle(-14, -48, 3.5);
        } else {
          body.lineStyle(3, 0x4a3a28, 1).lineBetween(6, -20, 18, -26);
          body.lineStyle(1.5, 0x9a9a9a, 1).lineBetween(14, -30, 16, -20);
        }
      }
    }
  }

  private drawBar(u: Unit, t: Token): void {
    const g = t.bar;
    g.clear();
    const total = u.maxHp + t.shield;
    const w = Math.min(4, 44 / total);
    const startX = -(total * (w + 1)) / 2;
    const fill = u.team === 'player' ? COLORS.gold : COLORS.emerald;
    g.fillStyle(0x05070d, 0.8).fillRect(startX - 2, -FIGURE_H - 12, total * (w + 1) + 3, 8);
    for (let i = 0; i < total; i++) {
      const color = i < u.maxHp ? (i < t.hp ? fill : 0x333333) : COLORS.ward;
      g.fillStyle(color, 1).fillRect(startX + i * (w + 1), -FIGURE_H - 10, w, 4);
    }
    const tags: string[] = [];
    if (u.overwatch) tags.push('◉ WATCH');
    if (u.statuses.some((s) => s.id === 'hunkered')) tags.push('⛉ HUNKER');
    if (u.statuses.some((s) => s.id === 'bound')) tags.push('⛓ BOUND');
    if (u.statuses.some((s) => s.id === 'rite')) tags.push('♦ RITE');
    t.tag.setText(tags.join(' '));
  }

  private placeToken(t: Token, p: Pos): void {
    const s = this.at(p);
    t.root.setPosition(s.x, s.y).setDepth(depthOf(p, 2));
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
    g.lineStyle(1.5, COLORS.gold, 0.9);
    for (let i = 0; i < 20; i++) {
      const a = spin + (i / 20) * Math.PI * 2;
      const r2 = i % 2 ? 25 : 30;
      g.lineBetween(x + Math.cos(a) * 20, y + Math.sin(a) * 10, x + Math.cos(a) * r2, y + Math.sin(a) * r2 * 0.5);
    }
  }

  /** Fades towers that stand between the camera and a soldier, a visible enemy, or the cursor. */
  private updateCutaways(): void {
    const watch: Pos[] = this.battle
      .living()
      .filter((u) => u.team === 'player' || this.vision.has(key(u.pos)))
      .map((u) => u.pos);
    if (this.hover) watch.push(this.hover);
    for (const [k, g] of this.props) {
      const [wx, wy] = k.split(',').map(Number);
      const hides = watch.some((p) => {
        const ahead = wx + wy - (p.x + p.y);
        return ahead > 0 && ahead <= 3 && Math.abs(wx - wy - (p.x - p.y)) <= 1;
      });
      g.setAlpha(hides ? 0.3 : 1);
    }
  }

  private fillTile(g: Phaser.GameObjects.Graphics, p: Pos, color: number, alpha: number, inset = 0.06): void {
    g.fillStyle(color, alpha).fillPoints(V(diamond(this.layout, p, inset)), true);
  }

  /** Move range, path preview, cover shields, and target markers on the floor. */
  private drawOverlay(): void {
    const g = this.overlayG;
    g.clear();
    for (const l of this.targetLabels) l.destroy();
    this.targetLabels = [];
    this.updateCutaways();
    let dangerText: string | null = null;
    const finish = () => {
      if (dangerText !== this.danger) {
        this.danger = dangerText;
        this.renderHud();
      }
    };
    const u = this.selected;
    if (!u || u.dead || this.busy || this.battle.phase !== 'player') return finish();

    if (!this.mode) {
      const opts = this.battle.moveOptions(u);
      for (const o of opts.values()) this.fillTile(g, o.pos, o.ap === 1 ? COLORS.move : COLORS.dash, 0.16);
      // Tiles watched by a visible enemy on overwatch get a red eye.
      const watched = new Set<string>();
      for (const o of opts.values()) {
        if (!this.battle.overwatchThreats(u, o.pos, this.vision).length) continue;
        watched.add(key(o.pos));
        this.fillTile(g, o.pos, COLORS.crimson, 0.18, 0.1);
        const c = this.at(o.pos);
        g.lineStyle(1.5, COLORS.crimson, 0.9).strokeEllipse(c.x, c.y, 14, 7);
        g.fillStyle(COLORS.crimson, 0.95).fillCircle(c.x, c.y, 2);
      }
      for (const o of opts.values()) {
        const d = diamond(this.layout, o.pos);
        g.lineStyle(2, o.ap === 1 ? COLORS.move : COLORS.dash, 0.85);
        for (const [dir, a, b] of EDGES) {
          const np = { x: o.pos.x + dir.x, y: o.pos.y + dir.y };
          const n = opts.get(key(np));
          if ((n && n.ap <= o.ap) || (samePos(np, u.pos) && o.ap === 1)) continue;
          g.lineBetween(d[a].x, d[a].y, d[b].x, d[b].y);
        }
      }
      const h = this.hover;
      const dest = h ? opts.get(key(h)) : undefined;
      if (h && dest) {
        const path = this.battle.pathTo(u, h, dest.ap * this.battle.mobility(u));
        if (path) {
          const color = dest.ap === 1 ? COLORS.move : COLORS.dash;
          let threatened = false;
          for (let i = 1; i < path.length; i++) {
            const a = this.at(path[i - 1]);
            const b = this.at(path[i]);
            if (watched.has(key(path[i]))) threatened = true;
            g.lineStyle(3, threatened ? COLORS.crimson : color, 0.95);
            g.lineBetween(a.x, a.y, b.x, b.y);
          }
          this.fillTile(g, h, threatened ? COLORS.crimson : color, 0.6, 0.45);
          if (threatened) {
            const names = new Set(path.slice(1).flatMap((p) => this.battle.overwatchThreats(u, p, this.vision).map((w) => w.name)));
            dangerText = [...names].join(' and ');
            const c = this.at(h);
            const label = this.add
              .text(c.x, c.y + 14, '⚠ OVERWATCH', { fontFamily: FONTS.body, fontSize: '12px', fontStyle: 'bold', color: hex(COLORS.cream), backgroundColor: '#7a1d17', padding: { x: 4, y: 2 } })
              .setOrigin(0.5, 0)
              .setDepth(1000);
            this.targetLabels.push(label);
          }
        }
        this.drawCoverShields(g, h);
      } else {
        this.drawCoverShields(g, u.pos);
      }
      const primary = u.template.abilities.includes('strike') ? 'strike' : 'shoot';
      if (!this.battle.cannotUse(u, primary)) {
        for (const t of this.battle.abilityTargets(u, primary) as Unit[]) this.drawTargetMarker(g, u, t, primary, false);
      }
      return finish();
    }

    const def = ABILITIES[this.mode];
    const targets = this.battle.abilityTargets(u, this.mode);
    if (def.target === 'tile') {
      const color = this.mode === 'fireball' ? COLORS.crimson : COLORS.ward;
      for (const p of targets as Pos[]) this.fillTile(g, p, color, 0.14);
      const h = this.hover;
      if (h && (targets as Pos[]).some((p) => samePos(p, h))) {
        if (this.mode === 'fireball') {
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) this.fillTile(g, { x: h.x + dx, y: h.y + dy }, color, 0.45, 0.02);
        } else {
          this.fillTile(g, h, color, 0.6);
        }
      }
    } else if (def.target === 'enemy') {
      for (const t of targets as Unit[]) this.drawTargetMarker(g, u, t, this.mode, true);
    } else if (def.target === 'ally') {
      for (const t of targets as Unit[]) {
        const c = this.at(t.pos);
        g.lineStyle(2, COLORS.heal, 0.9).strokeEllipse(c.x, c.y, 40, 20);
      }
    }
    finish();
  }

  private renderHud(): void {
    this.hud.render({ battle: this.battle, selected: this.selected, mode: this.mode, preview: this.preview, busy: this.busy, danger: this.danger });
  }

  private drawTargetMarker(g: Phaser.GameObjects.Graphics, u: Unit, t: Unit, ability: AbilityId, emphasise: boolean): void {
    const c = this.at(t.pos);
    const hc = ability === 'blood_curse' ? null : this.battle.hitChance(u, t, { melee: ability === 'strike' });
    const isPreview = this.preview?.target === t;
    g.lineStyle(isPreview ? 3 : 2, COLORS.crimson, emphasise || isPreview ? 1 : 0.7);
    g.strokeEllipse(c.x, c.y, 44, 22);
    for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      g.lineBetween(c.x + Math.cos(a) * 18, c.y + Math.sin(a) * 9, c.x + Math.cos(a) * 28, c.y + Math.sin(a) * 14);
    }
    if (hc) {
      const label = this.add
        .text(c.x, c.y - FIGURE_H - 24, `${hc.chance}%`, {
          fontFamily: FONTS.display,
          fontSize: '15px',
          color: hex(isPreview ? COLORS.gold : COLORS.cream),
          backgroundColor: '#0b1020',
          padding: { x: 4, y: 1 },
        })
        .setOrigin(0.5)
        .setDepth(1000);
      this.targetLabels.push(label);
    }
  }

  /** Small shields on the edges of a tile that has cover: filled for full, hollow for half. */
  private drawCoverShields(g: Phaser.GameObjects.Graphics, p: Pos): void {
    const c = this.at(p);
    for (const side of this.battle.grid.coverSides(p)) {
      const sx = c.x + (side.dir.x - side.dir.y) * (TW / 2) * 0.55;
      const sy = c.y + (side.dir.x + side.dir.y) * (TH / 2) * 0.55 - 10;
      const shield = [
        { x: sx - 6, y: sy - 7 },
        { x: sx + 6, y: sy - 7 },
        { x: sx + 6, y: sy + 1 },
        { x: sx, y: sy + 7 },
        { x: sx - 6, y: sy + 1 },
      ];
      if (side.value === 2) g.fillStyle(COLORS.ward, 1).fillPoints(V(shield), true);
      else g.fillStyle(COLORS.night, 0.9).fillPoints(V(shield), true);
      g.lineStyle(1.5, COLORS.ward, 1).strokePoints(V(shield), true);
    }
  }

  private refresh(): void {
    if (this.selected?.dead) this.selected = null;
    this.vision = this.battle.playerVision();
    this.drawFog();
    for (const u of this.battle.units) {
      const t = this.tokens.get(u.id);
      if (!t) continue;
      if (u.dead) {
        t.root.setVisible(false);
        continue;
      }
      this.placeToken(t, u.pos);
      t.hp = u.hp;
      t.shield = u.shield;
      t.root.setVisible(u.team === 'player' || this.vision.has(key(u.pos)));
      this.drawBar(u, t);
    }
    this.drawOverlay();
    this.renderHud();
  }

  // ------------------------------------------------------------ input

  /** Prefer a unit whose figure is under the pointer, so tall figures are easy to click. */
  private tileAt(p: Phaser.Input.Pointer): Pos | null {
    let best: Unit | null = null;
    for (const u of this.battle.living()) {
      if (u.team === 'enemy' && !this.vision.has(key(u.pos))) continue;
      const s = this.at(u.pos);
      if (Math.abs(p.worldX - s.x) > 14 || p.worldY < s.y - FIGURE_H - 4 || p.worldY > s.y + 8) continue;
      if (!best || u.pos.x + u.pos.y > best.pos.x + best.pos.y) best = u;
    }
    if (best) return best.pos;
    const pos = toTile(this.layout, p.worldX, p.worldY);
    return this.battle.grid.inBounds(pos) ? pos : null;
  }

  private onHover(p: Phaser.Input.Pointer): void {
    const t = this.tileAt(p);
    if ((t && this.hover && samePos(t, this.hover)) || (!t && !this.hover)) return;
    this.hover = t;
    if (!this.busy) this.drawOverlay();
  }

  private onClick(p: Phaser.Input.Pointer): void {
    if (this.busy || this.battle.phase !== 'player' || this.battle.outcome) return;
    if (p.rightButtonDown()) return this.cancel();
    const tile = this.tileAt(p);
    if (!tile) return;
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
        if (!(this.battle.abilityTargets(u, this.mode) as Unit[]).includes(visibleEnemy)) return;
        if (this.preview?.target === visibleEnemy) return void this.act(this.mode, visibleEnemy);
        this.setPreview(this.mode, visibleEnemy);
        return;
      }
      if (def.target === 'ally' && clicked && clicked.team === 'player') {
        if ((this.battle.abilityTargets(u, this.mode) as Unit[]).includes(clicked)) void this.act(this.mode, clicked);
        return;
      }
      if (def.target === 'tile' && (this.battle.abilityTargets(u, this.mode) as Pos[]).some((t) => samePos(t, tile))) {
        void this.act(this.mode, tile);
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
    if (this.battle.moveOptions(u).has(key(tile))) void this.run(this.battle.move(u, tile));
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
    if (u && this.cameras.main.zoom > 1.05) {
      const s = this.at(u.pos);
      this.cameras.main.pan(s.x, s.y, 300, 'Sine.easeInOut');
    }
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
    const actor = this.selected;
    await this.play(events);
    this.busy = false;
    if (this.battle.outcome) return this.finish();
    if (this.selected?.dead) this.selected = null;
    // A soldier who just acted but still holds a free action (Action Surge) stays selected and the turn waits.
    if (actor && !actor.dead && actor.ap === 0 && this.battle.hasFreeActionLeft(actor)) {
      this.selected = actor;
      this.refresh();
      return;
    }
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
    const enemyStart = this.battle.endPhase();
    this.refresh();
    this.hud.banner('Enemy Activity', true);
    await this.delay(900);
    await this.play(enemyStart);
    for (const e of [...this.battle.living('enemy')]) {
      if (this.battle.outcome) break;
      const events = takeEnemyTurn(this.battle, e);
      if (!events.length) continue;
      await this.play(events);
      this.refresh();
      await this.delay(200);
    }
    if (this.battle.outcome) return this.finish();
    const playerStart = this.battle.endPhase();
    await this.play(playerStart);
    if (this.battle.outcome) return this.finish();
    this.busy = false;
    this.hud.log(`Turn ${this.battle.turn}`, 'turn');
    this.hud.banner('Your Turn');
    this.select(this.battle.living('player')[0] ?? null);
  }

  private finish(): void {
    this.busy = true;
    this.refresh();
    const victory = this.battle.outcome === 'victory';
    const result: BattleResult = {
      victory,
      mission: this.cfg.mission,
      loot: victory ? [...this.battle.loot] : [],
      squad: this.battle.units
        .filter((u) => u.soldierId)
        .map((u) => ({ soldierId: u.soldierId!, kills: u.kills, downed: u.dead })),
    };
    this.time.delayedCall(700, () => this.hud.showOutcome(victory, this.cfg.mission, result.loot, () => this.cfg.onEnd(result)));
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
    const c = this.at(p);
    const t = this.add
      .text(c.x, c.y - FIGURE_H - 8, text, { fontFamily: FONTS.display, fontSize: big ? '24px' : '17px', color: hex(color), stroke: '#05070d', strokeThickness: 4 })
      .setOrigin(0.5)
      .setDepth(1001);
    this.tweens.add({ targets: t, y: c.y - FIGURE_H - 46, alpha: 0, duration: 1300, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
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
            this.placeToken(tok, ev.path[ev.path.length - 1]);
            break;
          }
          for (let i = 1; i < ev.path.length; i++) {
            const from = ev.path[i - 1];
            const to = ev.path[i];
            const c = this.at(to);
            tok.root.setVisible(this.shown(unit, to));
            // Stay in front of anything in front of either tile while crossing between them.
            tok.root.setDepth(Math.max(depthOf(from, 2), depthOf(to, 2)));
            await this.tween({ targets: tok.root, x: c.x, y: c.y, duration: 110 });
          }
          tok.root.setDepth(depthOf(ev.path[ev.path.length - 1], 2));
          break;
        }
        case 'teleport': {
          if (!tok) break;
          await this.tween({ targets: tok.root, alpha: 0, scaleY: 1.6, scaleX: 0.3, duration: 180 });
          this.placeToken(tok, ev.to);
          await this.tween({ targets: tok.root, alpha: 1, scaleY: 1, scaleX: 1, duration: 180 });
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
          await this.tween({ targets: tok.root, alpha: 0, scaleY: 0.2, duration: 450 });
          tok.root.setVisible(false);
          break;
        case 'aoe': {
          const c = this.at(ev.center);
          const fx = this.add.graphics().setDepth(999);
          const state = { r: 4 };
          await this.tween({
            targets: state,
            r: TW * 1.6,
            duration: 380,
            onUpdate: () => {
              fx.clear();
              fx.fillStyle(0xff8a3d, 0.45).fillEllipse(c.x, c.y, state.r * 2, state.r);
              fx.lineStyle(3, COLORS.gold, 0.9).strokeEllipse(c.x, c.y, state.r * 2, state.r);
              fx.fillStyle(0xffc26b, 0.35).fillEllipse(c.x, c.y - state.r * 0.4, state.r * 0.9, state.r * 1.1);
              fx.lineStyle(1.5, COLORS.gold, 0.7);
              for (let i = 0; i < 12; i++) {
                const a = (i / 12) * Math.PI * 2;
                fx.lineBetween(c.x, c.y, c.x + Math.cos(a) * state.r, c.y + Math.sin(a) * state.r * 0.5);
              }
            },
          });
          this.cameras.main.shake(220, 0.008);
          await this.tween({ targets: fx, alpha: 0, duration: 250 });
          fx.destroy();
          break;
        }
        case 'tile':
          this.drawFloor();
          this.drawProps();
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
        case 'loot': {
          const item = ITEMS[ev.item];
          if (!unit || !item) break;
          const c = this.at(unit.pos);
          const t = this.add
            .text(c.x, c.y - 10, `⚜ ${item.name}`, { fontFamily: FONTS.body, fontSize: '14px', fontStyle: 'bold', color: RARITY_COLOR[item.rarity], stroke: '#05070d', strokeThickness: 4 })
            .setOrigin(0.5)
            .setDepth(1001);
          this.tweens.add({ targets: t, y: c.y - 60, alpha: 0, delay: 900, duration: 1200, onComplete: () => t.destroy() });
          this.hud.log(`${unit.name} dropped ${item.name}.`);
          await this.delay(400);
          break;
        }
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
    const a = { x: at.root.x, y: at.root.y - 26 };
    const b = { x: tt.root.x, y: tt.root.y - 24 };
    if (ev.melee) {
      const ox = at.root.x;
      const oy = at.root.y;
      await this.tween({ targets: at.root, x: ox + (tt.root.x - ox) * 0.45, y: oy + (tt.root.y - oy) * 0.45, duration: 110, yoyo: true });
    } else {
      const color = att.team === 'player' ? (att.template.id === 'wizard' ? 0xff8a3d : COLORS.gold) : COLORS.emerald;
      const miss = ev.hit ? { x: 0, y: 0 } : { x: (Math.random() - 0.5) * 50, y: (Math.random() - 0.5) * 30 };
      const bolt = this.add.graphics().setDepth(999);
      const s = { t: 0 };
      await this.tween({
        targets: s,
        t: 1,
        duration: 240,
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
