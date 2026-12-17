import { ITEMS } from '../data/items';
import { isValidMapId } from './mapgen';
import { CAST, ENDINGS, SCENES, type Cond, type Effect, type Line, type Scene, type StoryMissionDef } from '../data/story';
import { factionPods } from '../data/enemies';
import { threatLevel, type Campaign, type Mission } from './campaign';

export interface StoryState {
  seen: string[];
  flags: Record<string, number>;
  affinity: Record<string, number>;
  /** Endings reached, in order. The campaign carries on after one. */
  endings: string[];
  /** Story operations finished, by tag, whose scene hasn't played yet. */
  completed: string[];
}

export function story(c: Campaign): StoryState {
  c.story ??= { seen: [], flags: {}, affinity: {}, endings: [], completed: [] };
  c.story.completed ??= [];
  c.story.endings ??= [];
  return c.story;
}

export function test(c: Campaign, cond: Cond | undefined): boolean {
  if (!cond) return true;
  const s = story(c);
  if (cond.flag !== undefined) {
    const v = s.flags[cond.flag] ?? 0;
    if (cond.is !== undefined && v !== cond.is) return false;
    if (cond.atLeast !== undefined && v < cond.atLeast) return false;
  }
  if (cond.affinity && (s.affinity[cond.affinity.who] ?? 0) < cond.affinity.atLeast) return false;
  if (cond.not && test(c, cond.not)) return false;
  if (cond.any && !cond.any.some((x) => test(c, x))) return false;
  return true;
}

/** The next scene that should play, if any. Scenes play in story order, one per visit to the base. */
export function pendingScene(c: Campaign): Scene | null {
  const s = story(c);
  for (const scene of SCENES) {
    if (s.seen.includes(scene.id)) continue;
    const t = scene.trigger;
    // The prologue also opens the story for saves made before the story existed.
    if (t.kind === 'new') return scene;
    if (t.kind === 'won') return c.missionsWon >= t.atLeast ? scene : null;
    if (t.kind === 'mission') return s.completed.includes(t.tag) ? scene : null;
  }
  return null;
}

/** Applies effects and returns short notes for the player ("+200 crowns"). */
export function applyEffects(c: Campaign, effects: Effect[] | undefined): string[] {
  const s = story(c);
  const notes: string[] = [];
  for (const e of effects ?? []) {
    if ('set' in e) s.flags[e.flag] = e.set;
    else if ('flag' in e) s.flags[e.flag] = (s.flags[e.flag] ?? 0) + e.add;
    else if ('affinity' in e) {
      s.affinity[e.affinity] = (s.affinity[e.affinity] ?? 0) + e.add;
      const who = CAST[e.affinity]?.name.split(' ')[0] ?? e.affinity;
      notes.push(e.add > 0 ? `${who} will remember that.` : `${who} disapproves.`);
    } else if ('crowns' in e) {
      c.crowns += e.crowns;
      notes.push(`${e.crowns > 0 ? '+' : ''}${e.crowns} crowns`);
    } else if ('item' in e) {
      c.inventory.push(e.item);
      notes.push(`Received ${ITEMS[e.item]?.name ?? e.item}`);
    } else if ('log' in e) c.log.unshift(e.log);
  }
  return notes;
}

export function visibleLines(c: Campaign, lines: Line[]): Line[] {
  return lines.filter((l) => test(c, l.if));
}

/** Marks a scene done: records an ending, and puts any story operation it unlocks on the board. */
export function finishScene(c: Campaign, scene: Scene, lastNode: string): void {
  const s = story(c);
  if (!s.seen.includes(scene.id)) s.seen.push(scene.id);
  c.log.unshift(`${scene.chapter}: ${scene.title}.`);
  const ending = scene.endings?.[lastNode];
  if (ending) {
    s.endings.push(ending);
    c.log.unshift(`Ending reached: ${ENDINGS[ending].title}.`);
  }
  if (scene.unlocks) addStoryMission(c, scene.unlocks);
}

export function addStoryMission(c: Campaign, def: StoryMissionDef): void {
  if (c.missions.some((m) => m.story === def.tag)) return;
  const faction = def.faction.find((f) => test(c, f.if))!.faction;
  const mission: Mission = {
    id: `m${c.nextId++}`,
    name: def.name,
    faction,
    mapId: isValidMapId(def.mapId) ? def.mapId : 'skybridge',
    difficulty: def.difficulty,
    reward: def.reward,
    briefing: def.briefing,
    pods: [...factionPods(faction, def.difficulty), ...factionPods(faction, def.difficulty).slice(0, 1)],
    story: def.tag,
    threat: threatLevel(c),
  };
  c.missions.unshift(mission);
}

/** Chapter shown in the base header. */
export function chapterLabel(c: Campaign): string {
  const s = story(c);
  const last = [...SCENES].reverse().find((x) => s.seen.includes(x.id));
  return last ? `${last.chapter}: ${last.title}` : 'Prologue';
}
