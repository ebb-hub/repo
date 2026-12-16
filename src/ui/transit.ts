import { FACTIONS } from '../data/enemies';
import { MAPS } from '../data/maps';
import type { Mission } from '../game/campaign';
import { primaryClass, type Soldier } from '../game/soldier';
import { hex } from './theme';

const DURATION = 5200;

interface Tower {
  x: number;
  w: number;
  h: number;
  tiers: number;
  lights: number[];
}

function makeTowers(count: number, minH: number, maxH: number, seed: number): Tower[] {
  let s = seed;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const out: Tower[] = [];
  let x = 0;
  for (let i = 0; i < count; i++) {
    const w = 30 + r() * 70;
    out.push({ x, w, h: minH + r() * (maxH - minH), tiers: 2 + Math.floor(r() * 3), lights: Array.from({ length: 24 }, () => r()) });
    x += w + 10 + r() * 40;
  }
  return out;
}

/**
 * The loading screen: the squad's airship, wrapped in its bound fire elemental ring,
 * flies between the towers of Sharn toward the mission.
 */
export function playTransit(root: HTMLElement, mission: Mission, squad: Soldier[]): Promise<void> {
  const map = MAPS[mission.mapId];
  const faction = FACTIONS[mission.faction];
  root.innerHTML = `<canvas></canvas>
    <div class="transit-text">
      <div class="eyebrow">En route to ${map.location}</div>
      <h1>${mission.name}</h1>
      <div class="faction" style="color:${faction.color}">${faction.name}</div>
      <div class="transit-bar"><i></i></div>
      <div class="hint">Click to skip</div>
    </div>`;
  root.style.display = 'block';
  const canvas = root.querySelector('canvas')!;
  const bar = root.querySelector<HTMLElement>('.transit-bar i')!;
  const ctx = canvas.getContext('2d')!;
  const far = makeTowers(40, 120, 340, 11);
  const mid = makeTowers(30, 200, 520, 29);
  const near = makeTowers(18, 300, 700, 47);
  const colors = squad.map((s) => hex(primaryClass(s).color));
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  return new Promise((resolve) => {
    let start = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      root.style.display = 'none';
      root.innerHTML = '';
      resolve();
    };
    root.addEventListener('click', finish, { once: true });

    const drawLayer = (towers: Tower[], speed: number, t: number, color: string, lightAlpha: number, W: number, H: number) => {
      const span = towers[towers.length - 1].x + 200;
      const offset = (t * speed) % span;
      for (const tw of towers) {
        let x = tw.x - offset;
        if (x + tw.w < 0) x += span;
        if (x > W) continue;
        const base = H;
        let top = base - tw.h;
        ctx.fillStyle = color;
        ctx.fillRect(x, top, tw.w, tw.h);
        // Stepped Art Deco crown.
        let w = tw.w;
        let cx = x;
        for (let i = 0; i < tw.tiers; i++) {
          const nw = w * 0.68;
          cx += (w - nw) / 2;
          w = nw;
          const th = 14 + i * 4;
          top -= th;
          ctx.fillRect(cx, top, w, th);
        }
        ctx.fillRect(cx + w / 2 - 1, top - 26, 2, 26);
        ctx.fillStyle = `rgba(232, 196, 110, ${lightAlpha})`;
        for (let i = 0; i < tw.lights.length; i++) {
          if (tw.lights[i] < 0.55) continue;
          const lx = x + 4 + ((i * 7) % Math.max(8, tw.w - 10));
          const ly = base - tw.h + 10 + Math.floor(i / 3) * 18;
          if (ly < base - 4) ctx.fillRect(lx, ly, 3, 5);
        }
      }
    };

    const frame = (now: number) => {
      if (done) return;
      if (!start) start = now;
      const elapsed = now - start;
      const t = reduced ? 0 : elapsed;
      const W = (canvas.width = window.innerWidth);
      const H = (canvas.height = window.innerHeight);
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#070b1a');
      sky.addColorStop(0.55, '#24183a');
      sky.addColorStop(0.85, '#7a3b2e');
      sky.addColorStop(1, '#d08a3c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      // Sunburst behind everything.
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 2;
      for (let i = 0; i < 36; i++) {
        const a = Math.PI + (i / 35) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(W / 2, H);
        ctx.lineTo(W / 2 + Math.cos(a) * W, H + Math.sin(a) * W);
        ctx.stroke();
      }
      ctx.restore();

      drawLayer(far, 0.02, t, '#151a33', 0.25, W, H);
      // Drifting cloud bands.
      ctx.fillStyle = 'rgba(180, 150, 190, 0.08)';
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 380 - t * 0.05) % (W + 600)) + W + 300;
        ctx.beginPath();
        ctx.ellipse((cx % (W + 600)) - 300, H * 0.35 + i * 40, 260, 22, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      drawLayer(mid, 0.06, t, '#0f1328', 0.35, W, H);

      // The airship.
      const sx = W * 0.42;
      const sy = H * 0.42 + Math.sin(t / 600) * 8;
      const ring = (front: boolean) => {
        ctx.save();
        ctx.lineWidth = 9;
        for (let i = 0; i < 3; i++) {
          ctx.strokeStyle = ['rgba(255,120,40,0.9)', 'rgba(255,190,80,0.7)', 'rgba(255,80,30,0.5)'][i];
          ctx.shadowColor = '#ff7a2a';
          ctx.shadowBlur = 20;
          const wob = Math.sin(t / 90 + i) * 3;
          ctx.beginPath();
          ctx.ellipse(sx, sy - 4, 190 + wob, 46 + wob / 2, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      };
      ring(false);
      // Hull.
      ctx.fillStyle = '#4a2f1c';
      ctx.beginPath();
      ctx.moveTo(sx - 170, sy - 6);
      ctx.quadraticCurveTo(sx - 60, sy + 62, sx + 150, sy + 18);
      ctx.lineTo(sx + 200, sy - 14);
      ctx.lineTo(sx - 170, sy - 6);
      ctx.fill();
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 150, sy + 6);
      ctx.quadraticCurveTo(sx - 60, sy + 44, sx + 140, sy + 10);
      ctx.stroke();
      // Deck rail and cabin.
      ctx.fillStyle = '#2b1c12';
      ctx.fillRect(sx - 160, sy - 12, 350, 8);
      ctx.fillStyle = '#1d2540';
      ctx.fillRect(sx + 40, sy - 46, 90, 36);
      ctx.strokeStyle = '#d4af37';
      ctx.strokeRect(sx + 40, sy - 46, 90, 36);
      ctx.fillStyle = 'rgba(232,196,110,0.8)';
      for (let i = 0; i < 4; i++) ctx.fillRect(sx + 50 + i * 20, sy - 38, 8, 12);
      // Pennant.
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(sx + 84, sy - 92, 2, 46);
      ctx.beginPath();
      ctx.moveTo(sx + 86, sy - 92);
      ctx.lineTo(sx + 112 + Math.sin(t / 150) * 4, sy - 86);
      ctx.lineTo(sx + 86, sy - 80);
      ctx.fill();
      // The squad on deck.
      colors.forEach((c, i) => {
        const px = sx - 120 + i * 34;
        const py = sy - 14 + Math.sin(t / 300 + i) * 1;
        ctx.fillStyle = c;
        ctx.fillRect(px - 5, py - 22, 10, 18);
        ctx.fillStyle = '#e2c7a3';
        ctx.beginPath();
        ctx.arc(px, py - 27, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 1;
        ctx.strokeRect(px - 5, py - 22, 10, 18);
      });
      ring(true);

      drawLayer(near, 0.16, t, '#070912', 0.45, W, H + 120);
      bar.style.width = `${Math.min(100, (elapsed / DURATION) * 100)}%`;
      if (elapsed >= DURATION) finish();
      else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
