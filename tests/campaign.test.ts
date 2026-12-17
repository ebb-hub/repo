import { describe, expect, it } from 'vitest';
import { CLASS_LIST } from '../src/data/classes';
import { ABILITIES } from '../src/data/abilities';
import { ITEMS } from '../src/data/items';
import { BACKGROUNDS, FEAT } from '../src/data/dnd';
import { ENEMIES } from '../src/data/enemies';
import { applyResult, buy, equip, materialsOf, newCampaign, researchStatus, RESEARCH, startResearch } from '../src/game/campaign';
import { applyLevelUp, availableFeats, availableTalents, featsOf, loadoutPerks, buildTemplate, canUse, computeStats, grantsAsi, levelableClasses, needsSubclass, newSoldier, normalizeSoldier, pendingLevelUps, proficiencies, totalLevel, type Soldier } from '../src/game/soldier';

describe('class data', () => {
  it('has 13 classes, each with every published path (5 features each) on top of 4 core talents', () => {
    expect(CLASS_LIST).toHaveLength(13);
    for (const c of CLASS_LIST) {
      expect(c.subclasses.length).toBeGreaterThanOrEqual(4);
      expect(c.talents.filter((t) => t.subclass)).toHaveLength(5 * c.subclasses.length);
      expect(c.talents.filter((t) => !t.subclass).length).toBeGreaterThanOrEqual(4);
      expect(new Set(c.talents.map((t) => t.id)).size, `${c.id} talent ids are unique`).toBe(c.talents.length);
      expect(new Set(c.subclasses.map((x) => x.id)).size).toBe(c.subclasses.length);
      expect(Math.max(...c.talents.map((t) => t.tier))).toBe(11);
      expect(ITEMS[c.weapon]).toBeDefined();
      expect(ITEMS[c.armor]).toBeDefined();
      for (const a of c.starters) expect(ABILITIES[a], `${c.id} starter ${a}`).toBeDefined();
      for (const t of c.talents) if (t.ability) expect(ABILITIES[t.ability], t.id).toBeDefined();
    }
  });

  it('every enemy ability and loot item exists', () => {
    for (const e of Object.values(ENEMIES)) {
      for (const a of e.abilities) expect(ABILITIES[a], `${e.id} ${a}`).toBeDefined();
      for (const [i] of e.loot ?? []) expect(ITEMS[i], `${e.id} ${i}`).toBeDefined();
    }
  });
});

describe('soldier progression', () => {
  it('levels to 12 and no further, across up to 3 classes', () => {
    const s = newSoldier('a', 'A', 'rogue');
    s.xp = 999;
    expect(pendingLevelUps(s)).toBe(11);
    const plan = ['rogue', 'rogue', 'wizard', 'rogue', 'wizard', 'wizard', 'cleric', 'rogue', 'rogue', 'rogue', 'rogue'];
    for (const cls of plan) {
      const entry = s.classes.find((c) => c.classId === cls);
      const after = (entry?.level ?? 0) + 1;
      const sub = needsSubclass(s, cls) ? (cls === 'rogue' ? 'assassin' : cls === 'wizard' ? 'divination' : 'life') : entry?.subclass;
      const talents = availableTalents(s, cls, after, sub);
      applyLevelUp(s, cls, talents[0].id, sub);
    }
    expect(totalLevel(s)).toBe(12);
    expect(pendingLevelUps(s)).toBe(0);
    expect(s.classes.map((c) => c.classId)).toEqual(['rogue', 'wizard', 'cleric']);
    expect(levelableClasses(s)).toEqual(['rogue', 'wizard', 'cleric']);
    const t = buildTemplate(s);
    expect(t.abilities).toContain('magic_missile');
    expect(t.abilities).toContain('cure_wounds');
    expect(t.abilities).toContain('assassinate');
    expect(t.flags).toContain('sneak_attack');
  });

  it('gives martial classes Extra Attack at class level 5, as in BG3', () => {
    const f = newSoldier('f', 'F', 'fighter');
    expect(computeStats(f).flags).not.toContain('quick_draw');
    f.classes[0].level = 5;
    expect(computeStats(f).flags).toContain('quick_draw');
    const w = newSoldier('w', 'W', 'wizard');
    w.classes[0].level = 5;
    expect(computeStats(w).flags).not.toContain('quick_draw');
  });

  it('gear changes the soldier’s stats', () => {
    const s = newSoldier('a', 'A', 'fighter', 'sage');
    const before = computeStats(s);
    s.armor = 'karrnathi_plate';
    s.ranged = 'cannith_crossbow';
    const after = computeStats(s);
    expect(after.defense).toBeGreaterThan(before.defense);
    // Cannith Arbalest 4-6, plus half the fighter's DEX modifier (+3 -> +1), plus 1 for a heavy weapon.
    expect(after.ranged!.damage).toEqual([6, 8]);
  });

  it('has D&D ability scores, proficiencies, and two weapon slots', () => {
    const f = newSoldier('f', 'F', 'fighter', 'sage');
    expect(f.scores.dex).toBe(17);
    const st = computeStats(f);
    expect(st.ranged?.weapon?.id).toBe('repeating_crossbow');
    expect(st.melee?.weapon?.id).toBe('longsword');
    expect(st.abilities).toEqual(expect.arrayContaining(['shoot', 'strike', 'overwatch']));
    const w = newSoldier('w', 'W', 'wizard');
    const p = proficiencies(w);
    expect(p.armor.has('heavy')).toBe(false);
    expect(canUse(w, ITEMS.plate, p)).toBe(false);
    expect(canUse(w, ITEMS.dagger, p)).toBe(true);
    expect(canUse(w, ITEMS.longsword, p)).toBe(false);
    // Not proficient: worse aim.
    w.melee = 'longsword';
    expect(computeStats(w).melee!.proficient).toBe(false);
    const r = newSoldier('r', 'R', 'rogue');
    expect(proficiencies(r).skills.get('Stealth')).toBe('expert');
  });

  it('grants an ASI or feat at class levels 4 and 8 (and 6 for fighters)', () => {
    const f = newSoldier('f', 'F', 'fighter', 'sage');
    f.classes[0].level = 3;
    expect(grantsAsi(f, 'fighter')).toBe(true);
    applyLevelUp(f, 'fighter', null, 'champion', 'asi:str+con');
    expect(f.scores.str).toBe(16);
    expect(f.scores.con).toBe(14);
    expect(grantsAsi(f, 'fighter')).toBe(false);
    f.classes[0].level = 5;
    expect(grantsAsi(f, 'fighter')).toBe(true);
    applyLevelUp(f, 'fighter', null, undefined, 'feat:tough');
    expect(f.feats).toContain('tough');
    const w = newSoldier('w', 'W', 'wizard');
    w.classes[0].level = 5;
    expect(grantsAsi(w, 'wizard')).toBe(false);
  });

  it('upgrades old saves to two weapon slots', () => {
    const old = { ...newSoldier('o', 'O', 'barbarian'), weapon: 'karrnathi_glaive' } as Soldier;
    delete (old as Partial<Soldier>).ranged;
    delete (old as Partial<Soldier>).melee;
    delete (old as Partial<Soldier>).scores;
    normalizeSoldier(old);
    expect(old.melee).toBe('karrnathi_glaive');
    expect(old.ranged).toBe('javelins');
    expect(old.scores.str).toBe(17);
  });
});

describe('campaign', () => {
  it('starts with six soldiers, three missions, and crowns', () => {
    const c = newCampaign();
    expect(c.soldiers).toHaveLength(6);
    expect(c.missions).toHaveLength(3);
    expect(c.crowns).toBeGreaterThan(0);
  });

  it('a victory pays out, grants XP, collects loot, and wounds the downed', () => {
    const c = newCampaign();
    const m = c.missions[0];
    const [a, b] = c.soldiers;
    startResearch(c, 'cannith_forgecraft');
    const notes = applyResult(c, { victory: true, mission: m, loot: ['claw_cloak'], squad: [{ soldierId: a.id, kills: 2, downed: false }, { soldierId: b.id, kills: 0, downed: true }] });
    expect(c.missionsWon).toBe(1);
    expect(a.xp).toBe(6);
    expect(b.injured).toBe(2);
    expect(c.inventory).toContain('claw_cloak');
    expect(notes[0]).toMatch(/Victory/);
    // Projects take more than one mission now.
    expect(c.research.done).not.toContain('cannith_forgecraft');
    applyResult(c, { victory: true, mission: c.missions[0], loot: [], squad: [{ soldierId: a.id, kills: 0, downed: false }] });
    expect(c.research.done).toContain('cannith_forgecraft');
  });

  it('research needs earlier projects, victories, and salvage, and either/or choices close a branch', () => {
    const c = newCampaign();
    c.crowns = 5000;
    const rs = (id: string) => researchStatus(c, RESEARCH.find((r) => r.id === id)!);
    expect(rs('cannith_forgecraft').state).toBe('open');
    expect(rs('karrnathi_salvage').state).toBe('locked');
    expect(startResearch(c, 'karrnathi_salvage')).toBe('Requirements not met');
    c.research.done.push('cannith_forgecraft', 'warded_cloth');
    c.missionsWon = 4;
    expect(rs('karrnathi_salvage').state).toBe('locked');
    materialsOf(c).karrnathi_steel = 3;
    expect(rs('karrnathi_salvage').state).toBe('open');
    expect(startResearch(c, 'karrnathi_salvage')).toBeNull();
    expect(materialsOf(c).karrnathi_steel).toBe(0);
    // Taking the salvage path shuts out the Silver Flame's consecration.
    expect(rs('silver_consecration').state).toBe('closed');
    // Story-gated projects stay locked until the choice is made.
    expect(RESEARCH.filter((r) => r.requiresFlag).every((r) => rs(r.id).state === 'locked')).toBe(true);
  });

  it('victories award salvage from the faction fought', () => {
    const c = newCampaign();
    const m = c.missions[0];
    applyResult(c, { victory: true, mission: m, loot: ['mat:khyber_chitin'], squad: [{ soldierId: c.soldiers[0].id, kills: 1, downed: false }] });
    const mats = materialsOf(c);
    expect(mats.khyber_chitin ?? 0).toBeGreaterThanOrEqual(1);
    expect(Object.values(mats).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(2);
    expect(c.inventory.some((id) => id.startsWith('mat:'))).toBe(false);
  });

  it('buys and equips gear, returning the old piece to the stores', () => {
    const c = newCampaign();
    c.crowns = 500;
    expect(buy(c, 'chain')).toBeNull();
    const s = c.soldiers[1];
    const old = s.armor;
    equip(c, s.id, c.inventory.indexOf('chain'));
    expect(s.armor).toBe('chain');
    expect(c.inventory).toContain(old);
  });
});

describe('races', () => {
  it('gives every soldier a race, including old saves, and applies its traits', async () => {
    const { RACES } = await import('../src/data/races');
    const s = newSoldier('x1', 'X', 'fighter');
    expect(RACES[s.race]).toBeDefined();
    const old = { ...s } as Partial<typeof s>;
    delete old.race;
    expect(RACES[computeStats(old as typeof s) && (old as typeof s).race]).toBeDefined();
    const base = { ...s, race: 'human' };
    const forged = { ...s, race: 'warforged' };
    expect(computeStats(forged).defense).toBe(computeStats(base).defense + 10);
    expect(computeStats(forged).flags).toContain('unstoppable');
    expect(buildTemplate(forged).race).toBe('warforged');
  });
});

describe('hybrid progression', () => {
  it('guarantees feats at character levels 4, 8, and 12 across multiclassing', async () => {
    const { grantsAsi } = await import('../src/game/soldier');
    const s = newSoldier('h', 'H', 'wizard');
    s.classes = [{ classId: 'wizard', level: 2, subclass: undefined }, { classId: 'artificer', level: 1 }];
    // Next level is character level 4 whichever class takes it.
    expect(grantsAsi(s, 'wizard')).toBe(true);
    expect(grantsAsi(s, 'artificer')).toBe(true);
    s.classes = [{ classId: 'wizard', level: 3 }, { classId: 'artificer', level: 1 }];
    expect(grantsAsi(s, 'wizard')).toBe(false);
  });

  it('names locked-in path combos, like the Oracle of Ordnance', async () => {
    const { comboTitle } = await import('../src/game/soldier');
    const s = newSoldier('o', 'O', 'wizard');
    s.classes = [{ classId: 'wizard', level: 5, subclass: 'divination' }, { classId: 'artificer', level: 3, subclass: 'artillerist' }];
    expect(comboTitle(s)).toBe('Oracle of Ordnance');
    s.classes.push({ classId: 'paladin', level: 3, subclass: 'vengeance' });
    expect(comboTitle(s)).toBe('Vengeful Oracle of Ordnance');
  });

  it('grants prestige at level 12 for talents from locked-out paths', async () => {
    const { prestigeEarned, prestigeOptions, learnPrestige, prestigeSpent, XP_TABLE } = await import('../src/game/soldier');
    const s = newSoldier('p', 'P', 'fighter');
    s.classes = [{ classId: 'fighter', level: 11, subclass: 'champion' }];
    expect(prestigeEarned(s)).toBe(0);
    s.classes[0].level = 12;
    s.xp = XP_TABLE[11] + 10;
    expect(prestigeEarned(s)).toBe(2);
    const opts = prestigeOptions(s);
    const { offeredSubclasses } = await import('../src/game/soldier');
    const others = offeredSubclasses(s, 'fighter').filter((x) => x !== 'champion');
    expect(others).toHaveLength(1);
    expect(opts.every((t) => others.includes(t.subclass!))).toBe(true);
    expect(opts).toHaveLength(5);
    expect(learnPrestige(s, opts[0].id)).toBeNull();
    expect(learnPrestige(s, opts[1].id)).toBeNull();
    expect(learnPrestige(s, opts[2].id)).toBe('No prestige points');
    expect(prestigeSpent(s)).toBe(2);
  });
});

describe('path offers', () => {
  it('offers two stable paths per class and always keeps the chosen one', async () => {
    const { offeredSubclasses } = await import('../src/game/soldier');
    const { CLASSES } = await import('../src/data/classes');
    const s = newSoldier('z9', 'Z', 'wizard');
    const a = offeredSubclasses(s, 'wizard');
    expect(a).toHaveLength(2);
    expect(offeredSubclasses(s, 'wizard')).toEqual(a);
    const other = CLASSES.wizard.subclasses.map((x) => x.id).find((id) => !a.includes(id))!;
    s.classes[0].subclass = other;
    expect(offeredSubclasses(s, 'wizard')).toContain(other);
    const total = Object.values(CLASSES).reduce((n, c) => n + c.subclasses.length, 0);
    expect(total).toBeGreaterThanOrEqual(115);
  });
});

describe('backgrounds, feats, loadouts, and the class cap', () => {
  it('a background grants two skills, an origin feat, and +1 to two scores', () => {
    const plain = newSoldier('b', 'B', 'fighter', 'sage');
    const s = newSoldier('b', 'B', 'fighter', 'soldier');
    expect(s.scores.str).toBe(plain.scores.str + 1);
    expect(s.scores.con).toBe(plain.scores.con + 1);
    expect(featsOf(s)).toContain('savage_attacker');
    expect(s.feats).not.toContain('savage_attacker');
    expect(proficiencies(s).skills.has('Intimidation')).toBe(true);
    expect(availableFeats(s).some((f) => f.id === 'savage_attacker')).toBe(false);
  });

  it('has every BG3 feat and 16 backgrounds', () => {
    for (const id of ['actor', 'charger', 'defensive_duelist', 'dual_wielder', 'dungeon_delver', 'durable', 'elemental_adept', 'mage_slayer', 'martial_adept', 'medium_armor_master', 'performer', 'polearm_master', 'ritual_caster', 'shield_master', 'skilled', 'spell_sniper', 'tavern_brawler']) {
      expect(FEAT[id], id).toBeTruthy();
    }
    expect(BACKGROUNDS).toHaveLength(16);
    for (const b of BACKGROUNDS) expect(FEAT[b.feat]?.origin, b.id).toBe(true);
  });

  it('travelling light is faster, and two heavy weapons are slower but hit harder', () => {
    const s = newSoldier('l', 'L', 'fighter', 'sage');
    const base = computeStats(s);
    s.ranged = null;
    expect(computeStats(s).mobility).toBe(base.mobility + 1);
    s.ranged = 'heavy_crossbow';
    s.melee = 'greataxe';
    const heavy = computeStats(s);
    expect(heavy.mobility).toBe(base.mobility - 1);
    expect(heavy.ranged!.crit).toBeGreaterThan(base.ranged!.crit);
    expect(loadoutPerks(s).map((p) => p.name)).toEqual(['Heavy Hitter', 'Siege Kit']);
  });

  it('caps multiclassing at two classes unless the soldier is a Polymath', () => {
    const s = newSoldier('m', 'M', 'wizard', 'sage');
    s.classes.push({ classId: 'fighter', level: 1 });
    expect(levelableClasses(s).sort()).toEqual(['fighter', 'wizard']);
    s.polymath = true;
    expect(levelableClasses(s).length).toBeGreaterThan(2);
    const old = newSoldier('o', 'O', 'wizard', 'sage');
    old.classes.push({ classId: 'fighter', level: 1 }, { classId: 'rogue', level: 1 });
    normalizeSoldier(old);
    expect(old.polymath).toBe(true);
  });
});

describe('removed classes', () => {
  it('retrains old Blood Hunters as Rangers and clears the Gunslinger path', async () => {
    const { CLASSES } = await import('../src/data/classes');
    const { normalizeSoldier } = await import('../src/game/soldier');
    expect(CLASSES.bloodhunter).toBeUndefined();
    expect(CLASSES.fighter.subclasses.some((x) => x.id === 'gunslinger')).toBe(false);
    const bh = newSoldier('b', 'B', 'ranger', 'sage');
    bh.classes = [{ classId: 'bloodhunter', level: 4, subclass: 'ghostslayer' }, { classId: 'ranger', level: 1 }];
    bh.talents.push('bloodhunter.blood_curse');
    normalizeSoldier(bh);
    expect(bh.classes).toEqual([{ classId: 'ranger', level: 5, subclass: undefined }]);
    expect(bh.talents.some((t) => t.startsWith('bloodhunter'))).toBe(false);
    const gs = newSoldier('g', 'G', 'fighter', 'sage');
    gs.classes[0] = { classId: 'fighter', level: 3, subclass: 'gunslinger' };
    normalizeSoldier(gs);
    expect(gs.classes[0].subclass).toBeUndefined();
    // Fighters still handle Cannith firearms.
    expect(proficiencies(gs).weapons.has('firearm')).toBe(true);
    expect(canUse(gs, ITEMS.pepperbox)).toBe(true);
  });
});

describe('shields', () => {
  it('add defense and block two-handed weapons', async () => {
    const { handsClash } = await import('../src/game/campaign');
    const p = newSoldier('p', 'P', 'paladin', 'sage');
    expect(p.shield).toBe('shield');
    const withShield = computeStats(p).defense;
    p.shield = null;
    expect(computeStats(p).defense).toBe(withShield - 10);
    p.shield = 'shield';
    expect(handsClash(p, ITEMS.greataxe)).toMatch(/both hands/);
    expect(handsClash(p, ITEMS.longsword)).toBeNull();
    const f = newSoldier('f', 'F', 'fighter', 'sage');
    expect(handsClash(f, ITEMS.shield)).toMatch(/both hands/); // repeating crossbow
    f.ranged = 'hand_crossbow';
    expect(handsClash(f, ITEMS.shield)).toBeNull();
  });
});

describe('enemy forces', () => {
  it('builds pods from the faction roster, with elites and a champion as difficulty rises', async () => {
    const { ROSTER, ENEMIES, factionPods } = await import('../src/data/enemies');
    let seed = 1;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const f of Object.keys(ROSTER) as (keyof typeof ROSTER)[]) {
      const all = [...ROSTER[f].rank, ...ROSTER[f].elite, ...ROSTER[f].champion, ...ROSTER[f].large];
      for (const id of all) expect(ENEMIES[id], id).toBeTruthy();
      const easy = factionPods(f, 1, r);
      expect(easy.length).toBe(2);
      expect(easy.flat().some((id) => ROSTER[f].champion.includes(id))).toBe(false);
      const hard = factionPods(f, 6, r);
      expect(hard.length).toBe(3);
      for (const pod of hard) expect(pod.length).toBe(5);
      expect(hard[2]).toContain(ROSTER[f].champion[0]);
      for (const id of hard.flat()) expect(all).toContain(id);
    }
  });

  it('scales enemies with the threat level', async () => {
    const { ENEMIES, scaleEnemy } = await import('../src/data/enemies');
    const t = ENEMIES.claw_trooper;
    expect(scaleEnemy(t, 1)).toBe(t);
    const big = scaleEnemy(t, 12);
    expect(big.hp).toBeGreaterThan(t.hp * 3);
    expect(big.damage[0]).toBe(t.damage[0] + 5);
    expect(big.aim).toBeGreaterThan(t.aim);
  });
});

describe('campaign length and squad size', () => {
  it('grows the squad to five and then six through story-gated research', async () => {
    const { newCampaign, squadSize, availableResearch } = await import('../src/game/campaign');
    const { story } = await import('../src/game/story');
    const c = newCampaign();
    expect(squadSize(c)).toBe(4);
    expect(availableResearch(c).some((r) => r.id === 'airship_berth')).toBe(false);
    story(c).flags.berth_offer = 1;
    expect(availableResearch(c).some((r) => r.id === 'airship_berth')).toBe(true);
    c.research.done.push('airship_berth');
    expect(squadSize(c)).toBe(5);
    expect(availableResearch(c).some((r) => r.id === 'galleon_berth')).toBe(false);
    story(c).flags.galleon_offer = 1;
    c.research.done.push('galleon_berth');
    expect(squadSize(c)).toBe(6);
  });

  it('leaves enough XP on the table for six soldiers to reach level 12 before the finale', async () => {
    const { SCENES } = await import('../src/data/story');
    const { XP_TABLE } = await import('../src/game/soldier');
    const eve = SCENES.find((s) => s.id === 'ch4_eve')!;
    const wins = eve.trigger.kind === 'won' ? eve.trigger.atLeast : 0;
    // Squad of 4 for roughly the first 11 wins, 5 until about 22, then 6; about 4.5 XP per soldier per win.
    const seats = Math.min(wins, 11) * 4 + Math.max(0, Math.min(wins, 22) - 11) * 5 + Math.max(0, wins - 22) * 6;
    expect(seats * 4.5).toBeGreaterThanOrEqual(6 * XP_TABLE[11]);
  });
});

describe('party stash', () => {
  it('sells starter consumables, keeps them in the stash and never equips them', () => {
    const c = newCampaign();
    c.crowns = 500;
    expect(buy(c, 'healing_draught')).toBeNull();
    expect(buy(c, 'healing_draught')).toBeNull();
    expect(c.inventory.filter((x) => x === 'healing_draught')).toHaveLength(2);
    expect(equip(c, c.soldiers[0].id, c.inventory.indexOf('healing_draught'))).toMatch(/stash/);
    expect(buy(c, 'wand_missiles')).toBe('Not for sale');
  });

  it('pools uses per copy and limits who can use each item', async () => {
    const { partyKit, CONSUMABLES } = await import('../src/data/items');
    const kit = partyKit(['healing_draught', 'healing_draught', 'wand_web', 'longsword']);
    expect(kit.items.map((i) => i.id)).toEqual(['healing_draught', 'wand_web']);
    expect(kit.charges).toEqual({ use_healing_draught: 4, use_wand_web: 2 });
    for (const it of CONSUMABLES) expect(ABILITIES[it.ability]?.party, it.id).toBe(true);
    const wiz = newSoldier('w', 'W', 'wizard');
    const fig = newSoldier('f', 'F', 'fighter');
    expect(canUse(wiz, ITEMS.wand_web)).toBe(true);
    expect(canUse(fig, ITEMS.wand_web)).toBe(false);
    expect(canUse(fig, ITEMS.oil_sharpness)).toBe(true);
    expect(canUse(fig, ITEMS.healing_draught)).toBe(true);
  });
});
