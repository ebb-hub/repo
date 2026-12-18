import type { AbilityDef, Effect } from '../game/types';

type Opts = Partial<Omit<AbilityDef, 'id' | 'name' | 'description' | 'icon' | 'effects'>>;

function ab(id: string, name: string, icon: string, description: string, effects: Effect[], o: Opts = {}): AbilityDef {
  return {
    id,
    name,
    icon,
    description,
    effects,
    apCost: o.apCost ?? 1,
    endsTurn: o.endsTurn ?? false,
    cooldown: o.cooldown ?? 0,
    charges: o.charges,
    target: o.target ?? 'none',
    range: o.range,
    freeWhenSpent: o.freeWhenSpent,
    bonus: o.bonus,
    party: o.party,
  };
}

const attack = (e: Omit<Extract<Effect, { kind: 'attack' }>, 'kind'> = {}): Effect => ({ kind: 'attack', ...e });
const enemy = (o: Opts = {}): Opts => ({ target: 'enemy', endsTurn: true, ...o });
/** BG3-style bonus action: costs no action, one per turn. */
const BONUS: Opts = { bonus: true, apCost: 0 };

const LIST: AbilityDef[] = [
  // ---- Universal
  ab('shoot', 'Fire', '➶', 'Attack a visible enemy with your weapon. Ends your turn.', [attack()], enemy()),
  ab('strike', 'Strike', '⚔', 'Strike an enemy within reach (5 ft, or 10 ft with a reach weapon or long limbs). Move next to them first. Ignores cover. Ends your turn.', [attack({ melee: true })], enemy()),
  ab('overwatch', 'Overwatch', '◉', 'Fire at the first enemy that moves in sight, at reduced aim. Ends your turn.', [{ kind: 'overwatch' }], { endsTurn: true }),
  ab('offhand', 'Off-hand Strike', '†', 'Bonus action: a quick blow with your melee weapon at an enemy within reach, for 2 less damage.', [attack({ melee: true, adjacent: true, damage: -2 })], { ...BONUS, target: 'enemy' }),
  ab('hunker', 'Hunker Down', '⛉', '+30 defense until your next turn. Ends your turn.', [{ kind: 'status', status: 'hunkered', turns: 1 }], { endsTurn: true }),

  // ---- Fighter
  ab('action_surge', 'Action Surge', '⚡', 'Free: gain one extra action, even after attacking. Once per mission.', [{ kind: 'gain_ap', amount: 1 }], { apCost: 0, charges: 1, freeWhenSpent: true }),
  ab('second_wind', 'Second Wind', '✚', 'Bonus action: recover 4 HP.', [{ kind: 'heal', amount: 4 }], { ...BONUS, cooldown: 4 }),
  ab('precision_attack', 'Precision Attack', '◎', 'A carefully aimed shot: +20 aim.', [attack({ aim: 20 })], enemy({ cooldown: 2 })),
  ab('trip_attack', 'Trip Attack', '⤓', 'Attack that knocks the target down: Stunned for 1 turn.', [attack({ status: ['stunned', 1] })], enemy({ cooldown: 3 })),
  // ---- Gunslinger trick shots
  ab('commanders_strike', "Commander's Strike", '⚑', 'Give an ally one extra action.', [{ kind: 'gain_ap', amount: 1 }], { target: 'ally', range: 7, cooldown: 4 }),

  // ---- Wizard
  ab('magic_missile', 'Magic Missile', '✦', 'Three darts of force that never miss, for 1 less damage.', [attack({ dtype: 'force', autoHit: true, damage: -1 })], enemy({ cooldown: 2 })),
  ab('fireball', 'Fireball', '☀', 'Always hits everything in a 15-ft square for 3-5 damage, allies included, and destroys low cover.', [{ kind: 'blast', dtype: 'fire', damage: [3, 5], radius: 1, destroysCover: true, friendlyFire: true }], { target: 'tile', range: 8, endsTurn: true, cooldown: 4 }),
  ab('lightning_bolt', 'Lightning Bolt', 'ϟ', 'A crackling blast for 4-7 damage in a 15-ft square. Spares allies.', [{ kind: 'blast', dtype: 'lightning', damage: [4, 7], radius: 1 }], { target: 'tile', range: 9, endsTurn: true, cooldown: 4 }),
  ab('misty_step', 'Misty Step', '❖', 'Bonus action: teleport to a visible tile up to 25 ft away without provoking overwatch.', [{ kind: 'teleport' }], { ...BONUS, target: 'tile', range: 5, cooldown: 3 }),
  ab('shield_spell', 'Shield', '⬡', 'Bonus action: a 4-point ward of force.', [{ kind: 'shield', amount: 4 }], { ...BONUS, cooldown: 3 }),
  ab('counterspell', 'Counterspell', '⊘', 'Disrupt an enemy: Stunned for 1 turn.', [{ kind: 'status', status: 'stunned', turns: 1 }], { target: 'enemy', range: 9, cooldown: 3 }),

  // ---- Artificer
  ab('arcane_infusion', 'Arcane Infusion', '⬢', 'Infuse an ally’s armor (or your own) with a 4-point ward.', [{ kind: 'shield', amount: 4 }], { target: 'ally', range: 6, cooldown: 2 }),
  ab('healing_salve', 'Alchemical Salve', '⚗', 'Heal yourself or an adjacent ally for 5 HP.', [{ kind: 'heal', amount: 5 }], { target: 'ally', range: 1.5, charges: 2 }),
  ab('eldritch_cannon', 'Eldritch Cannon', '⛭', 'Build a magical turret beside you that you control. Once per mission.', [{ kind: 'summon', template: 'eldritch_cannon' }], { charges: 1, endsTurn: true }),
  ab('steel_defender', 'Steel Defender', '⛨', 'Activate your loyal construct companion beside you. Once per mission.', [{ kind: 'summon', template: 'steel_defender' }], { charges: 1 }),
  ab('explosive_cannon', 'Explosive Cannon', '✹', 'A thundering blast for 3-5 damage in a 15-ft square that shatters low cover.', [{ kind: 'blast', dtype: 'thunder', damage: [3, 5], radius: 1, destroysCover: true }], { target: 'tile', range: 9, endsTurn: true, cooldown: 4 }),
  ab('arcane_jolt', 'Arcane Jolt', '↯', 'Channel magic through your weapon: +3 damage.', [attack({ dtype: 'force', damage: 3 })], enemy({ cooldown: 2 })),

  ab('brand_of_castigation', 'Brand of Castigation', '♨', 'Brand an enemy: it burns for 2 damage a turn for 3 turns.', [{ kind: 'status', status: 'burning', turns: 3 }], { target: 'enemy', range: 9, cooldown: 3 }),

  // ---- Barbarian
  ab('rage', 'Rage', '✊', 'Bonus action: +2 damage and +15 defense for 3 turns.', [{ kind: 'status', status: 'raging', turns: 3 }], { ...BONUS, cooldown: 4 }),
  ab('reckless_attack', 'Reckless Attack', '⚒', 'Melee attack at +25 aim, but you are Marked until your next turn.', [attack({ melee: true, aim: 25 }), { kind: 'status', status: 'marked', turns: 2, self: true }], enemy({ cooldown: 1 })),
  ab('intimidating_presence', 'Intimidating Presence', '☗', 'Terrify an enemy: -20 aim for 2 turns.', [{ kind: 'status', status: 'frightened', turns: 2 }], { target: 'enemy', range: 6, cooldown: 3 }),
  ab('wolf_totem', 'Spirit of the Wolf', '⚘', 'Rally allies within 20 ft: Inspired for 2 turns.', [{ kind: 'squad_status', status: 'inspired', turns: 2, radius: 4 }], { cooldown: 4 }),

  // ---- Bard
  ab('bardic_inspiration', 'Bardic Inspiration', '♫', 'Inspire an ally: +15 aim and +10 crit for 2 turns.', [{ kind: 'status', status: 'inspired', turns: 2 }], { target: 'ally', range: 8, cooldown: 2 }),
  ab('vicious_mockery', 'Vicious Mockery', '☹', 'A cutting insult that never misses: 1 less damage, and the target is Frightened for 1 turn.', [attack({ dtype: 'psychic', autoHit: true, damage: -1, status: ['frightened', 1] })], enemy({ cooldown: 2 })),
  ab('song_of_rest', 'Song of Rest', '♪', 'Heal an ally for 4 HP.', [{ kind: 'heal', amount: 4 }], { target: 'ally', range: 6, cooldown: 3 }),
  ab('countercharm', 'Countercharm', '❦', 'Bless allies within 20 ft for 2 turns: +10 aim and defense.', [{ kind: 'squad_status', status: 'blessed', turns: 2, radius: 4 }], { cooldown: 5 }),
  ab('cutting_words', 'Cutting Words', '✂', 'Bonus action: expose an enemy: attacks against it gain +20 aim for 2 turns.', [{ kind: 'status', status: 'marked', turns: 2 }], { ...BONUS, target: 'enemy', range: 9, cooldown: 2 }),
  ab('battle_magic', 'Battle Magic', '⚡', 'Free: weave a spell between blows to gain one action. Once per mission.', [{ kind: 'gain_ap', amount: 1 }], { apCost: 0, charges: 1, freeWhenSpent: true }),

  // ---- Cleric
  ab('cure_wounds', 'Cure Wounds', '✚', 'Heal yourself or an adjacent ally for 5 HP.', [{ kind: 'heal', amount: 5 }], { target: 'ally', range: 1.5, charges: 3 }),
  ab('bless', 'Bless', '☩', 'Bless allies within 25 ft for 2 turns: +10 aim and defense.', [{ kind: 'squad_status', status: 'blessed', turns: 2, radius: 5 }], { cooldown: 4 }),
  ab('spirit_guardians', 'Spirit Guardians', '☼', 'Radiant spirits sear every enemy within 5 ft of you for 2-4, and keep circling for 2 turns: enemies who start a turn there take 2-3 more. Spares allies.', [{ kind: 'blast', dtype: 'radiant', damage: [2, 4], radius: 1, zone: { turns: 2, damage: [2, 3] } }], { endsTurn: true, cooldown: 4 }),
  ab('mass_healing', 'Mass Healing Word', '✙', 'Heal every ally within 25 ft for 3 HP.', [{ kind: 'squad_heal', amount: 3, radius: 5 }], { cooldown: 5 }),
  ab('preserve_life', 'Preserve Life', '❤', 'Heal every ally within 20 ft for 5 HP.', [{ kind: 'squad_heal', amount: 5, radius: 4 }], { cooldown: 5 }),
  ab('guided_strike', 'Guided Strike', '➹', 'Your god guides your aim: +30 aim.', [attack({ dtype: 'radiant', aim: 30 })], enemy({ cooldown: 3 })),

  // ---- Druid
  ab('entangle', 'Entangle', '❀', 'Grasping vines Bind every enemy in a 15-ft square for 2 turns.', [{ kind: 'blast', damage: [0, 0], radius: 1, status: ['bound', 2] }], { target: 'tile', range: 8, cooldown: 3 }),
  ab('healing_word', 'Healing Word', '✚', 'Bonus action: heal an ally within 40 ft for 3 HP.', [{ kind: 'heal', amount: 3 }], { ...BONUS, target: 'ally', range: 8, cooldown: 2 }),
  ab('thorn_whip', 'Thorn Whip', '⚚', 'A thorny lash that Binds the target for 1 turn.', [attack({ dtype: 'piercing', status: ['bound', 1] })], enemy({ cooldown: 2 })),
  ab('call_lightning', 'Call Lightning', 'ϟ', 'A storm bolt for 3-6 damage in a 15-ft square. Spares allies.', [{ kind: 'blast', dtype: 'lightning', damage: [3, 6], radius: 1 }], { target: 'tile', range: 9, endsTurn: true, cooldown: 4 }),
  ab('wild_shape', 'Wild Shape: Bear', '♉', 'Become a great bear: 6-point ward and Raging for 3 turns.', [{ kind: 'shield', amount: 6 }, { kind: 'status', status: 'raging', turns: 3 }], { cooldown: 5 }),
  ab('elemental_fury', 'Elemental Fury', '❂', 'Become a storm of fire and wind: 4-6 damage in a 15-ft square. Spares allies.', [{ kind: 'blast', dtype: 'fire', damage: [4, 6], radius: 1, status: ['burning', 1] }], { target: 'tile', range: 6, endsTurn: true, cooldown: 4 }),

  // ---- Monk
  ab('flurry_of_blows', 'Flurry of Blows', '✋', 'A melee strike that does not end your turn.', [attack({ melee: true })], { target: 'enemy', cooldown: 2 }),
  ab('patient_defense', 'Patient Defense', '☯', 'Bonus action: +25 defense until your next turn.', [{ kind: 'status', status: 'dodging', turns: 1 }], { ...BONUS, cooldown: 2 }),
  ab('stunning_strike', 'Stunning Strike', '✴', 'A melee strike that Stuns the target for 1 turn.', [attack({ melee: true, status: ['stunned', 1] })], enemy({ cooldown: 3 })),
  ab('wholeness_of_body', 'Wholeness of Body', '☸', 'Heal yourself for 6 HP. Once per mission.', [{ kind: 'heal', amount: 6 }], { charges: 1 }),
  ab('quivering_palm', 'Quivering Palm', '☠', 'A devastating melee strike: +6 damage. Once per mission.', [attack({ dtype: 'force', melee: true, damage: 6 })], enemy({ charges: 1 })),
  ab('shadow_step', 'Shadow Step', '◐', 'Step through shadows to a visible tile up to 35 ft away.', [{ kind: 'teleport' }], { target: 'tile', range: 7, cooldown: 2 }),

  // ---- Paladin
  ab('lay_on_hands', 'Lay on Hands', '✋', 'Heal yourself or an adjacent ally for 6 HP.', [{ kind: 'heal', amount: 6 }], { target: 'ally', range: 1.5, charges: 2 }),
  ab('divine_smite', 'Divine Smite', '✠', 'A radiant melee strike: +4 damage.', [attack({ dtype: 'radiant', melee: true, damage: 4 })], enemy({ cooldown: 2 })),
  ab('sacred_weapon', 'Sacred Weapon', '✧', 'Bonus action: Blessed for 3 turns.', [{ kind: 'status', status: 'blessed', turns: 3 }], { ...BONUS, cooldown: 4 }),
  ab('holy_nimbus', 'Holy Nimbus', '☀', 'Radiant light sears every enemy within 5 ft of you for 3-5 damage.', [{ kind: 'blast', dtype: 'radiant', damage: [3, 5], radius: 1 }], { cooldown: 4, endsTurn: true }),
  ab('vow_of_enmity', 'Vow of Enmity', '⚔', 'Bonus action: swear vengeance: the target is Marked for 3 turns.', [{ kind: 'status', status: 'marked', turns: 3 }], { ...BONUS, target: 'enemy', range: 9, cooldown: 3 }),

  // ---- Ranger
  ab('hunters_mark', "Hunter's Mark", '⌖', 'Mark your quarry: attacks against it gain +20 aim for 3 turns.', [{ kind: 'status', status: 'marked', turns: 3 }], { target: 'enemy', range: 10, cooldown: 2 }),
  ab('volley', 'Volley', '⇶', 'Rain arrows on a 15-ft square for 2-4 damage. Spares allies.', [{ kind: 'blast', dtype: 'piercing', damage: [2, 4], radius: 1 }], { target: 'tile', range: 10, endsTurn: true, cooldown: 4 }),

  // ---- Rogue
  ab('cunning_action', 'Cunning Action', '↬', 'Bonus action: +25 defense until your next turn.', [{ kind: 'status', status: 'dodging', turns: 1 }], { ...BONUS, cooldown: 3 }),
  ab('assassinate', 'Assassinate', '†', 'A killing shot: +10 aim and +50 crit chance.', [attack({ aim: 10, crit: 50 })], enemy({ cooldown: 3 })),

  // ---- Sorcerer
  ab('chaos_bolt', 'Chaos Bolt', '✺', 'A bolt of wild energy: +2 damage of a random element, and it leaps to a second enemy nearby.', [attack({ damage: 2, randomType: true, chain: 1 })], enemy({ cooldown: 2 })),
  ab('quickened_spell', 'Quickened Spell', '⚡', 'Free: gain one extra action. Once per mission.', [{ kind: 'gain_ap', amount: 1 }], { apCost: 0, charges: 1, freeWhenSpent: true }),
  ab('scorching_ray', 'Scorching Ray', '☄', 'Searing rays: +10 aim, +1 damage, and the target Burns for 2 turns.', [attack({ dtype: 'fire', aim: 10, damage: 1, status: ['burning', 2] })], enemy({ cooldown: 3 })),
  ab('tides_of_chaos', 'Tides of Chaos', '♒', 'Bonus action: Inspired for 2 turns.', [{ kind: 'status', status: 'inspired', turns: 2 }], { ...BONUS, cooldown: 3 }),
  ab('wild_surge', 'Wild Surge', '✷', 'Unstable magic erupts in a 15-ft square for 3-7 damage, allies included.', [{ kind: 'blast', dtype: 'force', damage: [3, 7], radius: 1, friendlyFire: true }], { target: 'tile', range: 8, endsTurn: true, cooldown: 3 }),

  // ---- Warlock
  ab('hex', 'Hex', '⛤', 'Bonus action: curse an enemy. Marked for 3 turns: everyone gains +20 aim against it.', [{ kind: 'status', status: 'marked', turns: 3 }], { ...BONUS, target: 'enemy', range: 9, cooldown: 3 }),
  ab('repelling_blast', 'Repelling Blast', '⇥', 'An eldritch blast that hurls the target 10 ft back. Slamming into cover costs it 1 more HP.', [attack({ dtype: 'force', push: 2 })], enemy({ cooldown: 2 })),
  ab('hurl_through_hell', 'Hurl Through Hell', '♆', 'Send an enemy screaming through the Lower Planes: +5 damage. Once per mission.', [attack({ dtype: 'psychic', autoHit: true, damage: 5 })], enemy({ charges: 1 })),
  ab('mind_shatter', 'Mind Shatter', '✺', 'Psychic horror: Stun an enemy for 2 turns.', [{ kind: 'status', status: 'stunned', turns: 2 }], { target: 'enemy', range: 9, cooldown: 4 }),

  // ---- Spells: each casting class has its own toolkit and damage types (see src/data/damage.ts).
  // Wizard: control the field.
  ab('ray_of_frost', 'Ray of Frost', '❄', 'A frigid beam: cold damage, and the target is Chilled for 2 turns (half movement, -1 AC).', [attack({ dtype: 'cold', status: ['chilled', 2] })], enemy({ cooldown: 1 })),
  ab('thunderwave', 'Thunderwave', '◎', 'A wave of thunder bursts from you: 2-4 thunder damage to every enemy within 5 ft, hurling them 10 ft away.', [{ kind: 'blast', dtype: 'thunder', damage: [2, 4], radius: 1, push: 2 }], { cooldown: 3 }),
  ab('hold_person', 'Hold Person', '⛓', 'Paralyse an enemy: Held for 1 turn. It loses its actions and attacks against it gain +20 aim.', [{ kind: 'status', status: 'held', turns: 1 }], { target: 'enemy', range: 8, cooldown: 4, endsTurn: true }),
  ab('wall_of_force', 'Wall of Force', '▮', 'Raise an invisible, unbreakable 3-tile wall across the target tile. Blocks movement and line of sight for the rest of the mission.', [{ kind: 'wall', length: 3, tile: 'wall', look: 'force' }], { target: 'tile', range: 7, charges: 1 }),
  ab('web', 'Web', '#', 'Sticky webbing fills a 15-ft square: enemies there are Bound, and anyone who starts a turn in it is Bound again. Lasts 3 turns.', [{ kind: 'blast', dtype: 'force', damage: [0, 0], radius: 1, status: ['bound', 2], zone: { turns: 3, damage: [0, 0], status: ['bound', 1] } }], { target: 'tile', range: 8, cooldown: 4 }),
  // Sorcerer: raw, unstable power.
  ab('chain_lightning', 'Chain Lightning', 'ϟ', 'A lightning bolt that arcs to up to 3 more enemies near the first, each for 1 less damage.', [attack({ dtype: 'lightning', aim: 10, damage: 1, chain: 3 })], enemy({ cooldown: 4 })),
  ab('haste', 'Haste', '»', 'Hasten an ally (or yourself) for 2 turns: +1 action each turn, +2 AC, and +50% movement.', [{ kind: 'status', status: 'hasted', turns: 2 }], { target: 'ally', range: 6, cooldown: 5 }),
  ab('dragons_breath', 'Dragon’s Breath', '🜂', 'Exhale dragonfire over a 15-ft square next to you: 3-6 fire damage and Burning. Spares allies.', [{ kind: 'blast', dtype: 'fire', damage: [3, 6], radius: 1, status: ['burning', 1] }], { target: 'tile', range: 3, endsTurn: true, cooldown: 3 }),
  // Warlock: curses, drain and dread.
  ab('vampiric_touch', 'Vampiric Touch', '☾', 'A necrotic grasp that never misses. You heal for all the damage it deals.', [attack({ dtype: 'necrotic', melee: true, autoHit: true, drain: true })], enemy({ cooldown: 3 })),
  ab('armor_of_agathys', 'Armor of Agathys', '❅', 'Bonus action: a 5-point ward of spectral frost. Melee attackers that hit you take 3 cold damage for 3 turns.', [{ kind: 'shield', amount: 5 }, { kind: 'status', status: 'agathys', turns: 3, self: true }], { ...BONUS, cooldown: 5 }),
  ab('hunger_of_hadar', 'Hunger of Hadar', '●', 'Tear open a void in a 15-ft square for 3 turns: 2-3 cold damage and Chilled to enemies inside, and again to any that start a turn there.', [{ kind: 'blast', dtype: 'cold', damage: [2, 3], radius: 1, status: ['chilled', 1], zone: { turns: 3, damage: [2, 3], status: ['chilled', 1] } }], { target: 'tile', range: 8, endsTurn: true, cooldown: 5 }),
  ab('eldritch_spear', 'Eldritch Spear', '➹', 'A long-range eldritch blast: +15 aim and +1 force damage.', [attack({ dtype: 'force', aim: 15, damage: 1 })], enemy({ cooldown: 2 })),
  // Cleric: radiance and protection.
  ab('guiding_bolt', 'Guiding Bolt', '✸', 'A flash of radiant light: +1 damage, and the target glows, Outlined for 2 turns (+15 aim for everyone attacking it).', [attack({ dtype: 'radiant', damage: 1, status: ['outlined', 2] })], enemy({ cooldown: 2 })),
  ab('turn_undead', 'Turn Undead', '☀', 'Present your holy symbol: 2-4 radiant damage to every enemy within 10 ft, and they are Frightened for 2 turns. Undead take double.', [{ kind: 'blast', dtype: 'radiant', damage: [2, 4], radius: 2, status: ['frightened', 2] }], { endsTurn: true, cooldown: 4 }),
  ab('sanctuary', 'Sanctuary', '⛨', 'Bonus action: ward an ally within 30 ft. +8 AC until their next turn.', [{ kind: 'status', status: 'sanctuary', turns: 1 }], { ...BONUS, target: 'ally', range: 6, cooldown: 3 }),
  // Druid: shape the ground itself.
  ab('spike_growth', 'Spike Growth', '⚘', 'The ground in a 15-ft square sprouts thorns for 3 turns: enemies there are Hobbled, and take 1-3 piercing at the start of each turn they stay.', [{ kind: 'blast', dtype: 'piercing', damage: [0, 0], radius: 1, status: ['hobbled', 2], zone: { turns: 3, damage: [1, 3], status: ['hobbled', 1] } }], { target: 'tile', range: 8, cooldown: 4 }),
  ab('moonbeam', 'Moonbeam', '☽', 'A column of silver moonlight on a 5-ft tile for 3 turns: 3-5 radiant now, and again to any enemy that starts a turn in it.', [{ kind: 'blast', dtype: 'radiant', damage: [3, 5], radius: 0, zone: { turns: 3, damage: [3, 5] } }], { target: 'tile', range: 9, endsTurn: true, cooldown: 3 }),
  ab('wall_of_thorns', 'Wall of Thorns', '⸙', 'Raise a 5-tile hedge of thorns across the target tile: new low cover for the rest of the mission.', [{ kind: 'wall', length: 5, tile: 'low', look: 'thorns' }], { target: 'tile', range: 7, cooldown: 5 }),
  ab('stinking_cloud', 'Stinking Cloud', '☁', 'A cloud of poison over a 15-ft square for 2 turns: enemies inside are Poisoned and retch, losing an action at the start of their turn.', [{ kind: 'blast', dtype: 'poison', damage: [1, 2], radius: 1, status: ['poisoned', 2], zone: { turns: 2, damage: [1, 2], status: ['stunned', 1] } }], { target: 'tile', range: 8, endsTurn: true, cooldown: 5 }),
  // Bard: charm, confuse and expose.
  ab('faerie_fire', 'Faerie Fire', '✧', 'Every enemy in a 15-ft square glows violet: Outlined for 3 turns (+15 aim for everyone attacking them).', [{ kind: 'blast', dtype: 'radiant', damage: [0, 0], radius: 1, status: ['outlined', 3] }], { target: 'tile', range: 9, cooldown: 3 }),
  ab('hypnotic_pattern', 'Hypnotic Pattern', '❂', 'A swirl of colour Charms every enemy in a 15-ft square: they lose their next turn, but any damage snaps them out of it.', [{ kind: 'blast', dtype: 'psychic', damage: [0, 0], radius: 1, status: ['charmed', 2] }], { target: 'tile', range: 8, endsTurn: true, cooldown: 5 }),
  ab('dissonant_whispers', 'Dissonant Whispers', '♒', 'A maddening melody that never misses: psychic damage, Frightened for 1 turn, and the target flees 10 ft from you.', [attack({ dtype: 'psychic', autoHit: true, status: ['frightened', 1], push: 2 })], enemy({ cooldown: 3 })),
  ab('phantasmal_killer', 'Phantasmal Killer', '☠', 'The target sees its worst fear: psychic damage that never misses, +2, and Frightened for 2 turns.', [attack({ dtype: 'psychic', autoHit: true, damage: 2, status: ['frightened', 2] })], enemy({ cooldown: 4 })),
  // Half-casters.
  ab('thunderous_smite', 'Thunderous Smite', '⚒', 'A melee strike that rings like a bell: +2 thunder damage, and the target is thrown 10 ft back.', [attack({ dtype: 'thunder', melee: true, damage: 2, push: 2 })], enemy({ cooldown: 3 })),
  ab('searing_smite', 'Searing Smite', '♨', 'A melee strike wreathed in flame: +1 fire damage and Burning for 2 turns.', [attack({ dtype: 'fire', melee: true, damage: 1, status: ['burning', 2] })], enemy({ cooldown: 2 })),
  ab('ensnaring_strike', 'Ensnaring Strike', '⚚', 'An attack that bursts into grasping vines: the target is Bound for 2 turns.', [attack({ status: ['bound', 2] })], enemy({ cooldown: 3 })),
  ab('lightning_arrow', 'Lightning Arrow', '↯', 'Your arrow becomes a bolt of lightning: +2 lightning damage, arcing to one more enemy nearby.', [attack({ dtype: 'lightning', damage: 2, chain: 1 })], enemy({ cooldown: 3 })),
  ab('thunder_grenade', 'Thunder Grenade', '✹', 'Lob an alchemical charge: 2-3 thunder damage in a 15-ft square and everyone hit is knocked 5 ft back. Spares allies.', [{ kind: 'blast', dtype: 'thunder', damage: [2, 3], radius: 1, push: 1 }], { target: 'tile', range: 7, endsTurn: true, cooldown: 3 }),

  // ---- Consumables and charged magic items (uses are shared by the squad; see Battle.partyCharges)
  ab('use_healing_draught', 'Healing Draught', '⚗', 'Bonus action: drink a Jorasco draught and heal 6 HP.', [{ kind: 'heal', amount: 6 }], { ...BONUS, party: true }),
  ab('use_alchemist_fire', 'Alchemist’s Fire', '🜂', 'Throw a flask: 2-4 damage and Burning in a 5-ft splash.', [{ kind: 'blast', dtype: 'fire', damage: [2, 4], radius: 0, status: ['burning', 2] }], { target: 'tile', range: 6, party: true }),
  ab('use_thunderstone', 'Thunderstone', '✹', 'Throw a thunderstone: 1-3 damage and Stunned in a 15-ft square.', [{ kind: 'blast', dtype: 'thunder', damage: [1, 3], radius: 1, status: ['stunned', 1] }], { target: 'tile', range: 6, party: true }),
  ab('use_smoke', 'Smoke Pellet', '☁', 'You and allies within 10 ft: +25 defense until your next turn.', [{ kind: 'squad_status', status: 'dodging', turns: 1, radius: 2 }], { party: true }),
  ab('use_speed', 'Potion of Speed', '⚡', 'Free: gain one extra action this turn.', [{ kind: 'gain_ap', amount: 1 }], { apCost: 0, freeWhenSpent: true, party: true }),
  ab('use_oil', 'Oil of Sharpness', '⚔', 'Bonus action: +2 damage for 3 turns.', [{ kind: 'status', status: 'sharpened', turns: 3, self: true }], { ...BONUS, party: true }),
  ab('use_scroll_fireball', 'Scroll of Fireball', '☄', 'A 20-ft fireball: 4-7 damage and Burning.', [{ kind: 'blast', dtype: 'fire', damage: [4, 7], radius: 2, status: ['burning', 1] }], { target: 'tile', range: 9, endsTurn: true, party: true }),
  ab('use_scroll_heal', 'Scroll of Mass Healing', '✚', 'You and allies within 15 ft heal 5 HP.', [{ kind: 'squad_heal', amount: 5, radius: 3 }], { party: true }),
  ab('use_wand_missiles', 'Wand of Magic Missiles', '➶', 'Force darts that never miss, +1 damage.', [attack({ dtype: 'force', autoHit: true, damage: 1 })], enemy({ party: true })),
  ab('use_wand_web', 'Wand of Web', '#', 'Bind an enemy for 2 turns.', [{ kind: 'status', status: 'bound', turns: 2 }], { target: 'enemy', range: 8, party: true }),
  ab('use_staff_heal', 'Staff of Healing', '✚', 'Heal an ally within 35 ft for 8 HP.', [{ kind: 'heal', amount: 8 }], { target: 'ally', range: 7, party: true }),
  ab('use_shard_ward', 'Dragonshard Ward', '⬡', 'Ward an ally for 6 points.', [{ kind: 'shield', amount: 6 }], { target: 'ally', range: 7, party: true }),
  ab('use_horn', 'Horn of the Last War', '♫', 'You and allies within 15 ft are Blessed for 2 turns.', [{ kind: 'squad_status', status: 'blessed', turns: 2, radius: 3 }], { party: true }),

  // ---- Enemy abilities
  ab('raise_dead', 'Raise Dead', '☠', 'Raise a skeleton beside the caster.', [{ kind: 'summon', template: 'skeleton' }], { cooldown: 3, charges: 2 }),
  ab('dark_mending', 'Dark Mending', '✚', 'Heal an ally for 4 HP.', [{ kind: 'heal', amount: 4 }], { target: 'ally', range: 7, cooldown: 2 }),
  ab('purifying_flame', 'Purifying Flame', '♨', 'Silver fire in a 15-ft square: 2-4 damage and Burning.', [{ kind: 'blast', dtype: 'radiant', damage: [2, 4], radius: 1, status: ['burning', 2] }], { target: 'tile', range: 8, endsTurn: true, cooldown: 3 }),
  ab('aurum_ward', 'Gilded Ward', '⬡', 'Ward an ally for 4 points.', [{ kind: 'shield', amount: 4 }], { target: 'ally', range: 7, cooldown: 2 }),
  ab('mending_flame', 'Mending Flame', '✚', 'Heal an ally for 4 HP.', [{ kind: 'heal', amount: 4 }], { target: 'ally', range: 7, cooldown: 2 }),
  ab('holy_brand', 'Holy Brand', '✠', 'Brand an enemy with silver fire: Marked for 2 turns.', [{ kind: 'status', status: 'marked', turns: 2 }], { target: 'enemy', range: 9, cooldown: 3 }),
  ab('golden_storm', 'Golden Storm', '✦', 'Molten gold rains on a 15-ft square: 3-5 damage and Burning.', [{ kind: 'blast', dtype: 'fire', damage: [3, 5], radius: 1, status: ['burning', 1] }], { target: 'tile', range: 9, endsTurn: true, cooldown: 3 }),
  ab('mind_lash', 'Mind Lash', '✺', 'A psychic scream: the target is Stunned for 1 turn.', [{ kind: 'status', status: 'stunned', turns: 1 }], { target: 'enemy', range: 8, cooldown: 3 }),
];

export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(LIST.map((a) => [a.id, a]));
