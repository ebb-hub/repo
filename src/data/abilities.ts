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
  ab('magic_missile', 'Magic Missile', '✦', 'Three darts of force that never miss, for 1 less damage.', [attack({ autoHit: true, damage: -1 })], enemy({ cooldown: 2 })),
  ab('fireball', 'Fireball', '☀', 'Always hits everything in a 15-ft square for 3-5 damage, allies included, and destroys low cover.', [{ kind: 'blast', damage: [3, 5], radius: 1, destroysCover: true, friendlyFire: true }], { target: 'tile', range: 8, endsTurn: true, cooldown: 4 }),
  ab('lightning_bolt', 'Lightning Bolt', 'ϟ', 'A crackling blast for 4-7 damage in a 15-ft square. Spares allies.', [{ kind: 'blast', damage: [4, 7], radius: 1 }], { target: 'tile', range: 9, endsTurn: true, cooldown: 4 }),
  ab('misty_step', 'Misty Step', '❖', 'Bonus action: teleport to a visible tile up to 25 ft away without provoking overwatch.', [{ kind: 'teleport' }], { ...BONUS, target: 'tile', range: 5, cooldown: 3 }),
  ab('shield_spell', 'Shield', '⬡', 'Bonus action: a 4-point ward of force.', [{ kind: 'shield', amount: 4 }], { ...BONUS, cooldown: 3 }),
  ab('counterspell', 'Counterspell', '⊘', 'Disrupt an enemy: Stunned for 1 turn.', [{ kind: 'status', status: 'stunned', turns: 1 }], { target: 'enemy', range: 9, cooldown: 3 }),

  // ---- Artificer
  ab('arcane_infusion', 'Arcane Infusion', '⬢', 'Infuse an ally’s armor (or your own) with a 4-point ward.', [{ kind: 'shield', amount: 4 }], { target: 'ally', range: 6, cooldown: 2 }),
  ab('healing_salve', 'Alchemical Salve', '⚗', 'Heal yourself or an adjacent ally for 5 HP.', [{ kind: 'heal', amount: 5 }], { target: 'ally', range: 1.5, charges: 2 }),
  ab('eldritch_cannon', 'Eldritch Cannon', '⛭', 'Build a magical turret beside you that you control. Once per mission.', [{ kind: 'summon', template: 'eldritch_cannon' }], { charges: 1, endsTurn: true }),
  ab('steel_defender', 'Steel Defender', '⛨', 'Activate your loyal construct companion beside you. Once per mission.', [{ kind: 'summon', template: 'steel_defender' }], { charges: 1 }),
  ab('explosive_cannon', 'Explosive Cannon', '✹', 'A thundering blast for 3-5 damage in a 15-ft square that shatters low cover.', [{ kind: 'blast', damage: [3, 5], radius: 1, destroysCover: true }], { target: 'tile', range: 9, endsTurn: true, cooldown: 4 }),
  ab('arcane_jolt', 'Arcane Jolt', '↯', 'Channel magic through your weapon: +3 damage.', [attack({ damage: 3 })], enemy({ cooldown: 2 })),

  ab('brand_of_castigation', 'Brand of Castigation', '♨', 'Brand an enemy: it burns for 2 damage a turn for 3 turns.', [{ kind: 'status', status: 'burning', turns: 3 }], { target: 'enemy', range: 9, cooldown: 3 }),

  // ---- Barbarian
  ab('rage', 'Rage', '✊', 'Bonus action: +2 damage and +15 defense for 3 turns.', [{ kind: 'status', status: 'raging', turns: 3 }], { ...BONUS, cooldown: 4 }),
  ab('reckless_attack', 'Reckless Attack', '⚒', 'Melee attack at +25 aim, but you are Marked until your next turn.', [attack({ melee: true, aim: 25 }), { kind: 'status', status: 'marked', turns: 2, self: true }], enemy({ cooldown: 1 })),
  ab('intimidating_presence', 'Intimidating Presence', '☗', 'Terrify an enemy: -20 aim for 2 turns.', [{ kind: 'status', status: 'frightened', turns: 2 }], { target: 'enemy', range: 6, cooldown: 3 }),
  ab('wolf_totem', 'Spirit of the Wolf', '⚘', 'Rally allies within 20 ft: Inspired for 2 turns.', [{ kind: 'squad_status', status: 'inspired', turns: 2, radius: 4 }], { cooldown: 4 }),

  // ---- Bard
  ab('bardic_inspiration', 'Bardic Inspiration', '♫', 'Inspire an ally: +15 aim and +10 crit for 2 turns.', [{ kind: 'status', status: 'inspired', turns: 2 }], { target: 'ally', range: 8, cooldown: 2 }),
  ab('vicious_mockery', 'Vicious Mockery', '☹', 'A cutting insult that never misses: 1 less damage, and the target is Frightened for 1 turn.', [attack({ autoHit: true, damage: -1, status: ['frightened', 1] })], enemy({ cooldown: 2 })),
  ab('song_of_rest', 'Song of Rest', '♪', 'Heal an ally for 4 HP.', [{ kind: 'heal', amount: 4 }], { target: 'ally', range: 6, cooldown: 3 }),
  ab('countercharm', 'Countercharm', '❦', 'Bless allies within 20 ft for 2 turns: +10 aim and defense.', [{ kind: 'squad_status', status: 'blessed', turns: 2, radius: 4 }], { cooldown: 5 }),
  ab('cutting_words', 'Cutting Words', '✂', 'Bonus action: expose an enemy: attacks against it gain +20 aim for 2 turns.', [{ kind: 'status', status: 'marked', turns: 2 }], { ...BONUS, target: 'enemy', range: 9, cooldown: 2 }),
  ab('battle_magic', 'Battle Magic', '⚡', 'Free: weave a spell between blows to gain one action. Once per mission.', [{ kind: 'gain_ap', amount: 1 }], { apCost: 0, charges: 1, freeWhenSpent: true }),

  // ---- Cleric
  ab('cure_wounds', 'Cure Wounds', '✚', 'Heal yourself or an adjacent ally for 5 HP.', [{ kind: 'heal', amount: 5 }], { target: 'ally', range: 1.5, charges: 3 }),
  ab('bless', 'Bless', '☩', 'Bless allies within 25 ft for 2 turns: +10 aim and defense.', [{ kind: 'squad_status', status: 'blessed', turns: 2, radius: 5 }], { cooldown: 4 }),
  ab('spirit_guardians', 'Spirit Guardians', '☼', 'Radiant spirits sear a 15-ft square for 2-4 damage. Spares allies.', [{ kind: 'blast', damage: [2, 4], radius: 1 }], { target: 'tile', range: 7, endsTurn: true, cooldown: 3 }),
  ab('mass_healing', 'Mass Healing Word', '✙', 'Heal every ally within 25 ft for 3 HP.', [{ kind: 'squad_heal', amount: 3, radius: 5 }], { cooldown: 5 }),
  ab('preserve_life', 'Preserve Life', '❤', 'Heal every ally within 20 ft for 5 HP.', [{ kind: 'squad_heal', amount: 5, radius: 4 }], { cooldown: 5 }),
  ab('guided_strike', 'Guided Strike', '➹', 'Your god guides your aim: +30 aim.', [attack({ aim: 30 })], enemy({ cooldown: 3 })),

  // ---- Druid
  ab('entangle', 'Entangle', '❀', 'Grasping vines Bind every enemy in a 15-ft square for 2 turns.', [{ kind: 'blast', damage: [0, 0], radius: 1, status: ['bound', 2] }], { target: 'tile', range: 8, cooldown: 3 }),
  ab('healing_word', 'Healing Word', '✚', 'Bonus action: heal an ally within 40 ft for 3 HP.', [{ kind: 'heal', amount: 3 }], { ...BONUS, target: 'ally', range: 8, cooldown: 2 }),
  ab('thorn_whip', 'Thorn Whip', '⚚', 'A thorny lash that Binds the target for 1 turn.', [attack({ status: ['bound', 1] })], enemy({ cooldown: 2 })),
  ab('call_lightning', 'Call Lightning', 'ϟ', 'A storm bolt for 3-6 damage in a 15-ft square. Spares allies.', [{ kind: 'blast', damage: [3, 6], radius: 1 }], { target: 'tile', range: 9, endsTurn: true, cooldown: 4 }),
  ab('wild_shape', 'Wild Shape: Bear', '♉', 'Become a great bear: 6-point ward and Raging for 3 turns.', [{ kind: 'shield', amount: 6 }, { kind: 'status', status: 'raging', turns: 3 }], { cooldown: 5 }),
  ab('elemental_fury', 'Elemental Fury', '❂', 'Become a storm of fire and wind: 4-6 damage in a 15-ft square. Spares allies.', [{ kind: 'blast', damage: [4, 6], radius: 1, status: ['burning', 1] }], { target: 'tile', range: 6, endsTurn: true, cooldown: 4 }),

  // ---- Monk
  ab('flurry_of_blows', 'Flurry of Blows', '✋', 'A melee strike that does not end your turn.', [attack({ melee: true })], { target: 'enemy', cooldown: 2 }),
  ab('patient_defense', 'Patient Defense', '☯', 'Bonus action: +25 defense until your next turn.', [{ kind: 'status', status: 'dodging', turns: 1 }], { ...BONUS, cooldown: 2 }),
  ab('stunning_strike', 'Stunning Strike', '✴', 'A melee strike that Stuns the target for 1 turn.', [attack({ melee: true, status: ['stunned', 1] })], enemy({ cooldown: 3 })),
  ab('wholeness_of_body', 'Wholeness of Body', '☸', 'Heal yourself for 6 HP. Once per mission.', [{ kind: 'heal', amount: 6 }], { charges: 1 }),
  ab('quivering_palm', 'Quivering Palm', '☠', 'A devastating melee strike: +6 damage. Once per mission.', [attack({ melee: true, damage: 6 })], enemy({ charges: 1 })),
  ab('shadow_step', 'Shadow Step', '◐', 'Step through shadows to a visible tile up to 35 ft away.', [{ kind: 'teleport' }], { target: 'tile', range: 7, cooldown: 2 }),

  // ---- Paladin
  ab('lay_on_hands', 'Lay on Hands', '✋', 'Heal yourself or an adjacent ally for 6 HP.', [{ kind: 'heal', amount: 6 }], { target: 'ally', range: 1.5, charges: 2 }),
  ab('divine_smite', 'Divine Smite', '✠', 'A radiant melee strike: +4 damage.', [attack({ melee: true, damage: 4 })], enemy({ cooldown: 2 })),
  ab('sacred_weapon', 'Sacred Weapon', '✧', 'Bonus action: Blessed for 3 turns.', [{ kind: 'status', status: 'blessed', turns: 3 }], { ...BONUS, cooldown: 4 }),
  ab('holy_nimbus', 'Holy Nimbus', '☀', 'Radiant light sears every enemy within 5 ft of you for 3-5 damage.', [{ kind: 'blast', damage: [3, 5], radius: 1 }], { cooldown: 4, endsTurn: true }),
  ab('vow_of_enmity', 'Vow of Enmity', '⚔', 'Bonus action: swear vengeance: the target is Marked for 3 turns.', [{ kind: 'status', status: 'marked', turns: 3 }], { ...BONUS, target: 'enemy', range: 9, cooldown: 3 }),

  // ---- Ranger
  ab('hunters_mark', "Hunter's Mark", '⌖', 'Mark your quarry: attacks against it gain +20 aim for 3 turns.', [{ kind: 'status', status: 'marked', turns: 3 }], { target: 'enemy', range: 10, cooldown: 2 }),
  ab('volley', 'Volley', '⇶', 'Rain arrows on a 15-ft square for 2-4 damage. Spares allies.', [{ kind: 'blast', damage: [2, 4], radius: 1 }], { target: 'tile', range: 10, endsTurn: true, cooldown: 4 }),

  // ---- Rogue
  ab('cunning_action', 'Cunning Action', '↬', 'Bonus action: +25 defense until your next turn.', [{ kind: 'status', status: 'dodging', turns: 1 }], { ...BONUS, cooldown: 3 }),
  ab('assassinate', 'Assassinate', '†', 'A killing shot: +10 aim and +50 crit chance.', [attack({ aim: 10, crit: 50 })], enemy({ cooldown: 3 })),

  // ---- Sorcerer
  ab('chaos_bolt', 'Chaos Bolt', '✺', 'A bolt of wild energy: +2 damage.', [attack({ damage: 2 })], enemy({ cooldown: 2 })),
  ab('quickened_spell', 'Quickened Spell', '⚡', 'Free: gain one extra action. Once per mission.', [{ kind: 'gain_ap', amount: 1 }], { apCost: 0, charges: 1, freeWhenSpent: true }),
  ab('scorching_ray', 'Scorching Ray', '☄', 'Searing rays: +10 aim, +1 damage, and the target Burns for 2 turns.', [attack({ aim: 10, damage: 1, status: ['burning', 2] })], enemy({ cooldown: 3 })),
  ab('tides_of_chaos', 'Tides of Chaos', '♒', 'Bonus action: Inspired for 2 turns.', [{ kind: 'status', status: 'inspired', turns: 2 }], { ...BONUS, cooldown: 3 }),
  ab('wild_surge', 'Wild Surge', '✷', 'Unstable magic erupts in a 15-ft square for 3-7 damage, allies included.', [{ kind: 'blast', damage: [3, 7], radius: 1, friendlyFire: true }], { target: 'tile', range: 8, endsTurn: true, cooldown: 3 }),

  // ---- Warlock
  ab('hex', 'Hex', '⛤', 'Curse an enemy: Marked for 3 turns.', [{ kind: 'status', status: 'marked', turns: 3 }], { target: 'enemy', range: 9, cooldown: 2 }),
  ab('repelling_blast', 'Repelling Blast', '⇥', 'An eldritch blast that Binds the target for 1 turn.', [attack({ status: ['bound', 1] })], enemy({ cooldown: 2 })),
  ab('hurl_through_hell', 'Hurl Through Hell', '♆', 'Send an enemy screaming through the Lower Planes: +5 damage. Once per mission.', [attack({ autoHit: true, damage: 5 })], enemy({ charges: 1 })),
  ab('mind_shatter', 'Mind Shatter', '✺', 'Stun an enemy for 2 turns.', [{ kind: 'status', status: 'stunned', turns: 2 }], { target: 'enemy', range: 9, cooldown: 4 }),

  // ---- Consumables and charged magic items (uses are shared by the squad; see Battle.partyCharges)
  ab('use_healing_draught', 'Healing Draught', '⚗', 'Bonus action: drink a Jorasco draught and heal 6 HP.', [{ kind: 'heal', amount: 6 }], { ...BONUS, party: true }),
  ab('use_alchemist_fire', 'Alchemist’s Fire', '🜂', 'Throw a flask: 2-4 damage and Burning in a 5-ft splash.', [{ kind: 'blast', damage: [2, 4], radius: 0, status: ['burning', 2] }], { target: 'tile', range: 6, party: true }),
  ab('use_thunderstone', 'Thunderstone', '✹', 'Throw a thunderstone: 1-3 damage and Stunned in a 15-ft square.', [{ kind: 'blast', damage: [1, 3], radius: 1, status: ['stunned', 1] }], { target: 'tile', range: 6, party: true }),
  ab('use_smoke', 'Smoke Pellet', '☁', 'You and allies within 10 ft: +25 defense until your next turn.', [{ kind: 'squad_status', status: 'dodging', turns: 1, radius: 2 }], { party: true }),
  ab('use_speed', 'Potion of Speed', '⚡', 'Free: gain one extra action this turn.', [{ kind: 'gain_ap', amount: 1 }], { apCost: 0, freeWhenSpent: true, party: true }),
  ab('use_oil', 'Oil of Sharpness', '⚔', 'Bonus action: +2 damage for 3 turns.', [{ kind: 'status', status: 'sharpened', turns: 3, self: true }], { ...BONUS, party: true }),
  ab('use_scroll_fireball', 'Scroll of Fireball', '☄', 'A 20-ft fireball: 4-7 damage and Burning.', [{ kind: 'blast', damage: [4, 7], radius: 2, status: ['burning', 1] }], { target: 'tile', range: 9, endsTurn: true, party: true }),
  ab('use_scroll_heal', 'Scroll of Mass Healing', '✚', 'You and allies within 15 ft heal 5 HP.', [{ kind: 'squad_heal', amount: 5, radius: 3 }], { party: true }),
  ab('use_wand_missiles', 'Wand of Magic Missiles', '➶', 'Force darts that never miss, +1 damage.', [attack({ autoHit: true, damage: 1 })], enemy({ party: true })),
  ab('use_wand_web', 'Wand of Web', '#', 'Bind an enemy for 2 turns.', [{ kind: 'status', status: 'bound', turns: 2 }], { target: 'enemy', range: 8, party: true }),
  ab('use_staff_heal', 'Staff of Healing', '✚', 'Heal an ally within 35 ft for 8 HP.', [{ kind: 'heal', amount: 8 }], { target: 'ally', range: 7, party: true }),
  ab('use_shard_ward', 'Dragonshard Ward', '⬡', 'Ward an ally for 6 points.', [{ kind: 'shield', amount: 6 }], { target: 'ally', range: 7, party: true }),
  ab('use_horn', 'Horn of the Last War', '♫', 'You and allies within 15 ft are Blessed for 2 turns.', [{ kind: 'squad_status', status: 'blessed', turns: 2, radius: 3 }], { party: true }),

  // ---- Enemy abilities
  ab('raise_dead', 'Raise Dead', '☠', 'Raise a skeleton beside the caster.', [{ kind: 'summon', template: 'skeleton' }], { cooldown: 3, charges: 2 }),
  ab('dark_mending', 'Dark Mending', '✚', 'Heal an ally for 4 HP.', [{ kind: 'heal', amount: 4 }], { target: 'ally', range: 7, cooldown: 2 }),
  ab('purifying_flame', 'Purifying Flame', '♨', 'Silver fire in a 15-ft square: 2-4 damage and Burning.', [{ kind: 'blast', damage: [2, 4], radius: 1, status: ['burning', 2] }], { target: 'tile', range: 8, endsTurn: true, cooldown: 3 }),
  ab('aurum_ward', 'Gilded Ward', '⬡', 'Ward an ally for 4 points.', [{ kind: 'shield', amount: 4 }], { target: 'ally', range: 7, cooldown: 2 }),
  ab('mending_flame', 'Mending Flame', '✚', 'Heal an ally for 4 HP.', [{ kind: 'heal', amount: 4 }], { target: 'ally', range: 7, cooldown: 2 }),
  ab('holy_brand', 'Holy Brand', '✠', 'Brand an enemy with silver fire: Marked for 2 turns.', [{ kind: 'status', status: 'marked', turns: 2 }], { target: 'enemy', range: 9, cooldown: 3 }),
  ab('golden_storm', 'Golden Storm', '✦', 'Molten gold rains on a 15-ft square: 3-5 damage and Burning.', [{ kind: 'blast', damage: [3, 5], radius: 1, status: ['burning', 1] }], { target: 'tile', range: 9, endsTurn: true, cooldown: 3 }),
  ab('mind_lash', 'Mind Lash', '✺', 'A psychic scream: the target is Stunned for 1 turn.', [{ kind: 'status', status: 'stunned', turns: 1 }], { target: 'enemy', range: 8, cooldown: 3 }),
];

export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(LIST.map((a) => [a.id, a]));
