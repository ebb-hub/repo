import { CAST, ENDINGS, type Choice, type Line, type Mood, type Scene, type StoryNode } from '../data/story';
import type { Campaign } from '../game/campaign';
import { applyEffects, finishScene, story, test, visibleLines } from '../game/story';
import { portrait } from '../three/portrait';

/**
 * The visual-novel player: a full-screen scene over the dimmed tower, with 3D-rendered portraits,
 * a typewriter text box, branching choices, a backlog, and skip.
 */

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const TYPE_MS = 18;

export function playScene(root: HTMLElement, c: Campaign, scene: Scene): Promise<void> {
  return new Promise((resolve) => {
    root.innerHTML = `
      <div class="vn vn-${scene.backdrop}">
        <div class="vn-backdrop"></div>
        <div class="vn-stage"></div>
        <div class="vn-card"><small>${esc(scene.chapter)}</small><h1>${esc(scene.title)}</h1></div>
        <div class="vn-box" hidden>
          <div class="vn-name"><b></b><small></small></div>
          <p class="vn-text"></p>
          <span class="vn-more">▼</span>
        </div>
        <div class="vn-choices" hidden></div>
        <div class="vn-toast"></div>
        <div class="vn-tools"><button data-vn="log">Log</button><button data-vn="skip">Skip</button></div>
        <div class="vn-log" hidden><div class="vn-log-inner"></div><button data-vn="log-close" class="link-btn">Close</button></div>
      </div>`;
    root.style.display = 'block';
    const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
    const stageEl = $('.vn-stage');
    const box = $('.vn-box');
    const nameEl = $('.vn-name');
    const textEl = $('.vn-text');
    const choicesEl = $('.vn-choices');
    const toast = $('.vn-toast');
    const logEl = $('.vn-log');
    const history: string[] = [];

    let stage: string[] = [];
    let advance: (() => void) | null = null;
    let typing: { finish: () => void } | null = null;
    let skipping = false;

    const showStage = (speaker?: string, mood: Mood = 'neutral') => {
      const ids = [...stage];
      if (speaker && CAST[speaker] && !ids.includes(speaker)) ids.push(speaker);
      const shown = ids.slice(-3);
      // Reuse image elements so portraits don't flicker between lines.
      const existing = new Map([...stageEl.querySelectorAll<HTMLElement>('.vn-actor')].map((el) => [el.dataset.id!, el]));
      for (const [id, el] of existing) if (!shown.includes(id)) el.remove();
      shown.forEach((id, i) => {
        let el = existing.get(id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'vn-actor enter';
          el.dataset.id = id;
          el.innerHTML = `<img alt="${esc(CAST[id].name)}">`;
          stageEl.appendChild(el);
        }
        el.style.setProperty('--slot', String(i - (shown.length - 1) / 2));
        el.style.order = String(i);
        const img = el.querySelector('img')!;
        const m = id === speaker ? mood : 'neutral';
        const src = portrait(id, CAST[id].look, m);
        if (img.src !== src) img.src = src;
        el.classList.toggle('speaking', id === speaker);
        el.classList.toggle('dim', !!speaker && id !== speaker);
        el.classList.toggle('angry', id === speaker && mood === 'angry');
      });
    };

    const say = (line: Line) =>
      new Promise<void>((done) => {
        const who = line.who ? CAST[line.who] : null;
        showStage(line.who, line.mood);
        box.hidden = false;
        box.classList.toggle('narration', !who);
        nameEl.style.setProperty('--nc', who?.color ?? '#d4af37');
        nameEl.querySelector('b')!.textContent = who?.name ?? '';
        nameEl.querySelector('small')!.textContent = who?.title ?? '';
        history.push(who ? `<p><b style="color:${who.color}">${esc(who.name)}</b> ${esc(line.text)}</p>` : `<p><i>${esc(line.text)}</i></p>`);
        textEl.textContent = '';
        box.classList.remove('done');
        let i = 0;
        let timer = 0;
        const finish = () => {
          clearInterval(timer);
          textEl.textContent = line.text;
          box.classList.add('done');
          typing = null;
          advance = () => {
            advance = null;
            done();
          };
          if (skipping) setTimeout(() => advance?.(), 60);
        };
        typing = { finish };
        if (skipping) return finish();
        timer = window.setInterval(() => {
          i += 2;
          textEl.textContent = line.text.slice(0, i);
          if (i >= line.text.length) finish();
        }, TYPE_MS);
      });

    const choose = (node: NonNullable<Scene['nodes'][string]['choices']>) =>
      new Promise<number>((done) => {
        skipping = false;
        const opts = node.map((ch, i) => [ch, i] as const).filter(([ch]) => test(c, ch.if));
        choicesEl.innerHTML = opts
          .map(
            ([ch, i], k) =>
              `<button class="vn-choice" data-pick="${i}" style="--k:${k}"><span>${esc(ch.text)}</span>${ch.hint ? `<small>${esc(ch.hint)}</small>` : ''}</button>`,
          )
          .join('');
        choicesEl.hidden = false;
        choicesEl.onclick = (e) => {
          const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]');
          if (!b) return;
          choicesEl.hidden = true;
          choicesEl.onclick = null;
          history.push(`<p class="pick">▶ ${esc(node[Number(b.dataset.pick)].text)}</p>`);
          done(Number(b.dataset.pick));
        };
      });

    const flash = (notes: string[]) => {
      if (!notes.length) return;
      toast.innerHTML = notes.map((n) => `<span>${esc(n)}</span>`).join('');
      toast.classList.remove('show');
      void toast.offsetWidth;
      toast.classList.add('show');
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        step();
      } else if (e.key === 'Escape' && !logEl.hidden) logEl.hidden = true;
    };
    const step = () => {
      if (!logEl.hidden) return;
      if (typing) typing.finish();
      else advance?.();
    };
    root.onclick = (e) => {
      const t = e.target as HTMLElement;
      const tool = t.closest<HTMLElement>('[data-vn]')?.dataset.vn;
      if (tool === 'log') {
        $('.vn-log-inner').innerHTML = history.join('') || '<p>Nothing yet.</p>';
        logEl.hidden = false;
        return;
      }
      if (tool === 'log-close') {
        logEl.hidden = true;
        return;
      }
      if (tool === 'skip') {
        skipping = true;
        step();
        return;
      }
      if (t.closest('.vn-choices, .vn-log')) return;
      step();
    };
    window.addEventListener('keydown', onKey);

    const run = async () => {
      await new Promise((r) => setTimeout(r, 1900));
      $('.vn-card').classList.add('out');
      let id: string | undefined = scene.start;
      let last = id;
      while (id) {
        const node: StoryNode = scene.nodes[id];
        last = id;
        if (node.stage) stage = node.stage;
        flash(applyEffects(c, node.effects));
        for (const line of visibleLines(c, node.lines)) await say(line);
        if (node.choices) {
          box.hidden = true;
          const pick = await choose(node.choices);
          const ch: Choice = node.choices[pick];
          flash(applyEffects(c, ch.effects));
          id = ch.next;
        } else if (node.route) {
          id = node.route.find((r) => test(c, r.if))!.next;
        } else id = node.next;
      }
      finishScene(c, scene, last);
      const ending = scene.endings?.[last];
      if (ending) await endingCard(ending);
      window.removeEventListener('keydown', onKey);
      root.onclick = null;
      root.style.display = 'none';
      root.innerHTML = '';
      resolve();
    };

    const endingCard = (key: string) =>
      new Promise<void>((done) => {
        const e = ENDINGS[key];
        const count = new Set(story(c).endings).size;
        box.hidden = true;
        const card = document.createElement('div');
        card.className = 'vn-ending';
        card.innerHTML = `<small>Ending</small><h1>${esc(e.title)}</h1><p>${esc(e.blurb)}</p>
          <p class="muted">You have seen ${count} of ${Object.keys(ENDINGS).length} endings. Your cell carries on: keep playing, or start a new campaign to choose differently.</p>
          <button class="deco-btn">Return to the Spire</button>`;
        root.querySelector('.vn')!.appendChild(card);
        advance = null;
        card.querySelector('button')!.addEventListener('click', (ev) => {
          ev.stopPropagation();
          done();
        });
      });

    void run();
  });
}
