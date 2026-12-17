import { describe, expect, it } from 'vitest';
import { CAST, ENDINGS, SCENES, type Choice, type Scene, type StoryNode } from '../src/data/story';
import { ITEMS } from '../src/data/items';
import { applyResult, newCampaign, type Campaign } from '../src/game/campaign';
import { applyEffects, finishScene, pendingScene, story, test, visibleLines } from '../src/game/story';

/** Plays a scene picking choices by index (or the first available), returning the last node. */
function play(c: Campaign, scene: Scene, picks: number[] = []): string {
  let id: string | undefined = scene.start;
  let last = id;
  let p = 0;
  while (id) {
    const node: StoryNode = scene.nodes[id];
    expect(node, `${scene.id}: missing node ${id}`).toBeTruthy();
    last = id;
    applyEffects(c, node.effects);
    visibleLines(c, node.lines);
    if (node.choices) {
      const open = node.choices.filter((ch) => test(c, ch.if));
      expect(open.length, `${scene.id}/${id}: no choice available`).toBeGreaterThan(0);
      const ch: Choice = open[Math.min(picks[p++] ?? 0, open.length - 1)];
      applyEffects(c, ch.effects);
      id = ch.next;
    } else if (node.route) id = node.route.find((r) => test(c, r.if))!.next;
    else id = node.next;
  }
  finishScene(c, scene, last);
  return last;
}

function win(c: Campaign, n: number): void {
  for (let i = 0; i < n; i++) {
    const m = c.missions.find((x) => !x.story)!;
    applyResult(c, { victory: true, mission: m, squad: [], loot: [] });
  }
}

/** Runs the whole story with the given picks per scene; returns the ending reached. */
function runStory(picks: Record<string, number[]>): string {
  const c = newCampaign();
  const order = ['prologue', 'ch1_ledger', 'op1_foundry', 'op1_debrief', 'ch2_inquisitor', 'op2_cathedral', 'op2_debrief', 'ch3_whispers', 'op3_vault', 'op3_debrief', 'op4_necropolis', 'op4_debrief', 'ch4_eve'];
  for (const id of order) {
    for (let guard = 0; !pendingScene(c); guard++) {
      // Story operations are gates: win them when they are on the board, otherwise fly a regular mission.
      const op = c.missions.find((m) => m.story);
      if (op) applyResult(c, { victory: true, mission: op, squad: [], loot: [] });
      else win(c, 1);
      expect(guard).toBeLessThan(40);
    }
    const scene = pendingScene(c)!;
    expect(scene.id).toBe(id);
    play(c, scene, picks[id]);
  }
  const op = c.missions.find((m) => m.story === 'ninth_gate');
  expect(op).toBeTruthy();
  applyResult(c, { victory: true, mission: op!, squad: [], loot: [] });
  const finale = pendingScene(c)!;
  expect(finale.id).toBe('finale');
  const last = play(c, finale);
  return finale.endings![last];
}

describe('story', () => {
  it('every node reference, speaker, and reward exists', () => {
    for (const scene of SCENES) {
      for (const [id, node] of Object.entries(scene.nodes)) {
        for (const next of [node.next, ...(node.choices ?? []).map((c) => c.next), ...(node.route ?? []).map((r) => r.next)])
          if (next) expect(scene.nodes[next], `${scene.id}/${id} -> ${next}`).toBeTruthy();
        for (const l of node.lines) if (l.who) expect(CAST[l.who], l.who).toBeTruthy();
        for (const s of node.stage ?? []) expect(CAST[s], s).toBeTruthy();
        for (const e of [...(node.effects ?? []), ...(node.choices ?? []).flatMap((c) => c.effects ?? [])])
          if ('item' in e) expect(ITEMS[e.item], e.item).toBeTruthy();
      }
      for (const e of Object.values(scene.endings ?? {})) expect(ENDINGS[e]).toBeTruthy();
    }
  });

  it('plays the prologue first, even on an old save', () => {
    const c = newCampaign();
    c.missionsFlown = 3;
    delete c.story;
    expect(pendingScene(c)?.id).toBe('prologue');
  });

  it('keeps the story operation on the board until it is won', () => {
    const c = newCampaign();
    story(c).flags.dummy = 1;
    const eve = SCENES.find((s) => s.id === 'ch4_eve')!;
    finishScene(c, eve, 'end');
    expect(c.missions.filter((m) => m.story).length).toBe(1);
    win(c, 2);
    expect(c.missions.filter((m) => m.story).length).toBe(1);
  });

  it('reaches every ending', () => {
    const seen = new Set<string>();
    // prologue, ch1 (0 deal, 1 refuse, 2 double-cross), ch2 (0 protect, 1 surrender, 2 bargain),
    // ch3 (0 smash, 1 keep, 2 flame), ch4 (0 seal, 1 collapse, 2 claim)
    seen.add(runStory({ prologue: [0], ch1_ledger: [1], ch2_inquisitor: [0], ch3_whispers: [0], ch4_eve: [0] }));
    seen.add(runStory({ prologue: [1], ch1_ledger: [0], ch2_inquisitor: [0], ch3_whispers: [0], ch4_eve: [0] }));
    seen.add(runStory({ prologue: [0], ch1_ledger: [1], ch2_inquisitor: [1], ch3_whispers: [2], ch4_eve: [0] }));
    seen.add(runStory({ prologue: [0], ch1_ledger: [1], ch2_inquisitor: [0], ch3_whispers: [0], ch4_eve: [1] }));
    seen.add(runStory({ prologue: [2], ch1_ledger: [2], ch2_inquisitor: [0], ch3_whispers: [1], ch4_eve: [2] }));
    seen.add(runStory({ prologue: [1], ch1_ledger: [2], ch2_inquisitor: [2], ch3_whispers: [0], ch4_eve: [0] }));
    seen.add(runStory({ prologue: [1], ch1_ledger: [2], ch2_inquisitor: [0], ch3_whispers: [1], ch4_eve: [0] }));
    expect([...seen].sort()).toEqual(Object.keys(ENDINGS).sort());
  });
});
