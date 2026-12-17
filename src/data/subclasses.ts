import type { PassiveFlag, Stats } from '../game/types';

/**
 * Every published subclass beyond the original two per class, written compactly.
 * Each path has five features, at class levels 3, 5, 7, 8, and 11.
 *
 * A feature is [name, effect]. An effect is either '@ability' (grants that ability) or a list of
 * stat bumps and flags: aim10 crit5 dmg1 hp3 def10 mob1 sight2 ward3 and !flag.
 */
export interface SubclassSpec {
  cls: string;
  id: string;
  name: string;
  blurb: string;
  title: string;
  domain: string;
  adj: string;
  features: [string, string][];
}

export const FEATURE_TIERS = [3, 5, 7, 8, 11];

const S = (cls: string, id: string, name: string, blurb: string, title: string, domain: string, adj: string, features: [string, string][]): SubclassSpec => ({
  cls, id, name, blurb, title, domain, adj, features,
});

export const MORE_SUBCLASSES: SubclassSpec[] = [
  // ---------------------------------------------------------------- Artificer
  S('artificer', 'alchemist', 'Alchemist', 'Elixirs, acids, and restorative draughts.', 'Alchemist', 'Elixirs', 'Alchemical', [
    ['Experimental Elixir', '@healing_word'], ['Alchemical Savant', 'dmg1'], ['Restorative Reagents', '!healer hp2'], ['Chemical Mastery', '@fireball'], ['Greater Elixirs', 'hp3 !regeneration']]),
  S('artificer', 'armorer', 'Armorer', 'Wears a suit of arcane plate built by hand.', 'Armorer', 'Plate', 'Armored', [
    ['Arcane Armor', 'def10 hp2'], ['Guardian Model', '!unstoppable'], ['Armor Modifications', 'def5 aim5'], ['Infiltrator Model', 'mob2 !evasive'], ['Perfected Armor', 'dmg1 def10']]),

  // ---------------------------------------------------------------- Barbarian
  S('barbarian', 'ancestral', 'Path of the Ancestral Guardian', 'Spirits of fallen ancestors fight at their side.', 'Ancestral Guardian', 'the Ancestors', 'Ancestral', [
    ['Ancestral Protectors', 'def10'], ['Spirit Shield', 'ward3'], ['Consult the Spirits', 'sight3 aim5'], ['Vengeful Ancestors', '!lifesteal'], ['Ancestral Fury', 'dmg1 hp3']]),
  S('barbarian', 'stormherald', 'Path of the Storm Herald', 'An aura of desert heat, sea spray, or tundra cold.', 'Storm Herald', 'Storms', 'Thundering', [
    ['Storm Aura', '@call_lightning'], ['Storm Soul', 'hp3 def5'], ['Shielding Storm', 'def10'], ['Raging Storm', 'dmg1'], ['Eye of the Storm', 'crit10 aim5']]),
  S('barbarian', 'zealot', 'Path of the Zealot', 'A god’s fury given muscle and steel.', 'Zealot', 'Zeal', 'Zealous', [
    ['Divine Fury', 'dmg1'], ['Warrior of the Gods', 'hp3'], ['Fanatical Focus', '!unstoppable'], ['Zealous Presence', '@bless'], ['Rage Beyond Death', 'hp4 !regeneration']]),
  S('barbarian', 'beast', 'Path of the Beast', 'Claws, fangs, and a tail when the rage takes them.', 'Beast', 'Claws', 'Feral', [
    ['Form of the Beast', 'dmg1 !lifesteal'], ['Bestial Soul', 'mob2'], ['Infectious Fury', 'aim10'], ['Predator’s Leap', 'mob1 crit10'], ['Call the Hunt', 'dmg1 aim5']]),
  S('barbarian', 'wildsoul', 'Path of Wild Magic', 'Rage that spills over into raw magic.', 'Wild Soul', 'Wild Surges', 'Surging', [
    ['Magic Awareness', 'sight3'], ['Wild Surge', '@wild_surge'], ['Bolstering Magic', 'aim10'], ['Unstable Backlash', 'def10'], ['Controlled Surge', 'dmg1 crit10']]),
  S('barbarian', 'giant', 'Path of the Giant', 'Rage that swells them to the size of an ogre.', 'Giantkin', 'Giants', 'Towering', [
    ['Giant’s Havoc', 'hp3 dmg1'], ['Elemental Cleaver', 'crit10'], ['Mighty Impel', '@trip_attack'], ['Giant Stature', 'hp4'], ['Demiurgic Colossus', 'dmg1 def10']]),

  // ---------------------------------------------------------------- Bard
  S('bard', 'glamour', 'College of Glamour', 'Taught by the fey to dazzle and command.', 'Glamourist', 'Glamour', 'Enthralling', [
    ['Mantle of Inspiration', 'def10'], ['Enthralling Performance', '@countercharm'], ['Mantle of Majesty', 'aim10'], ['Beguiling Presence', '!evasive'], ['Unbreakable Majesty', 'def15']]),
  S('bard', 'swords', 'College of Swords', 'Blade-jugglers and duelling entertainers.', 'Blade Dancer', 'Blades', 'Flourishing', [
    ['Blade Flourish', 'dmg1'], ['Extra Attack', '!quick_draw'], ['Defensive Flourish', 'def10'], ['Mobile Flourish', 'mob2'], ['Master’s Flourish', 'crit15']]),
  S('bard', 'whispers', 'College of Whispers', 'Spies who sell secrets and steal faces.', 'Whisperer', 'Whispers', 'Whispering', [
    ['Psychic Blades', 'dmg1 !sneak_attack'], ['Words of Terror', '@mind_shatter'], ['Mantle of Whispers', '!evasive'], ['Shadow Lore', 'aim10'], ['Silent Knife', 'crit15']]),
  S('bard', 'creation', 'College of Creation', 'Sings the Song of Creation that made the world.', 'Songweaver', 'Creation', 'Wrought', [
    ['Mote of Potential', 'aim5 def5'], ['Performance of Creation', 'ward3'], ['Animating Performance', '@steel_defender'], ['Creative Crescendo', 'hp3'], ['Grand Creation', 'ward4 def5']]),
  S('bard', 'eloquence', 'College of Eloquence', 'Orators whose words cut like knives.', 'Orator', 'Eloquence', 'Silver-Tongued', [
    ['Silver Tongue', 'aim10'], ['Unsettling Words', '@cutting_words'], ['Unfailing Inspiration', 'crit10'], ['Universal Speech', 'sight2 def5'], ['Infectious Inspiration', '@mass_healing']]),
  S('bard', 'spirits', 'College of Spirits', 'Storytellers who channel the tales of the dead.', 'Spirit Caller', 'Tales', 'Haunted', [
    ['Guiding Whispers', 'sight3'], ['Spiritual Focus', 'dmg1'], ['Tales from Beyond', '@healing_word'], ['Spirit Session', 'aim10'], ['Mystical Connection', 'crit10 def5']]),

  // ---------------------------------------------------------------- Cleric
  S('cleric', 'knowledge', 'Knowledge Domain', 'Priests of the Library and of Aureon.', 'Sage', 'Knowledge', 'Learned', [
    ['Blessings of Knowledge', 'aim10'], ['Read Thoughts', 'sight3'], ['Potent Spellcasting', 'dmg1'], ['Visions of the Past', '!evasive'], ['Knowing Mind', 'crit10 aim5']]),
  S('cleric', 'light', 'Light Domain', 'The Silver Flame’s burning radiance.', 'Lightbringer', 'Radiance', 'Radiant', [
    ['Warding Flare', 'def10'], ['Radiance of the Dawn', '@scorching_ray'], ['Improved Flare', 'def5 ward2'], ['Potent Spellcasting', 'dmg1'], ['Corona of Light', '@fireball']]),
  S('cleric', 'nature', 'Nature Domain', 'Speaks for the Sovereign Arawai.', 'Hierophant', 'the Green', 'Verdant', [
    ['Acolyte of Nature', '@entangle'], ['Dampen Elements', 'hp3'], ['Divine Strike', 'dmg1'], ['Thorn Ward', 'def10'], ['Master of Nature', '@call_lightning']]),
  S('cleric', 'tempest', 'Tempest Domain', 'Thunder and wave in the name of Kol Korran.', 'Stormcaller', 'Thunder', 'Tempestuous', [
    ['Wrath of the Storm', '@lightning_bolt'], ['Destructive Wrath', 'dmg1'], ['Thunderbolt Strike', 'crit10'], ['Divine Strike', 'dmg1'], ['Stormborn', 'mob2 def5']]),
  S('cleric', 'trickery', 'Trickery Domain', 'Servants of the Traveler, the shapeshifting god.', 'Trickster', 'Tricks', 'Beguiling', [
    ['Blessing of the Trickster', 'def10'], ['Invoke Duplicity', '!evasive'], ['Cloak of Shadows', 'mob2'], ['Divine Strike', 'dmg1 !sneak_attack'], ['Improved Duplicity', 'crit10 aim5']]),
  S('cleric', 'death', 'Death Domain', 'Priests of the Keeper and the Blood of Vol.', 'Deathpriest', 'Death', 'Deathly', [
    ['Reaper', 'dmg1'], ['Touch of Death', '!lifesteal'], ['Inescapable Destruction', 'crit10'], ['Divine Strike', 'dmg1'], ['Improved Reaper', '@mind_shatter']]),
  S('cleric', 'arcana', 'Arcana Domain', 'Wizards’ priests of Aureon’s mysteries.', 'Arcanist', 'Arcana', 'Arcane', [
    ['Arcane Initiate', '@magic_missile'], ['Spell Breaker', '@counterspell'], ['Potent Spellcasting', 'dmg1'], ['Arcane Abjuration', 'ward3'], ['Arcane Mastery', '@fireball']]),
  S('cleric', 'forge', 'Forge Domain', 'Smith-priests of Onatar.', 'Forgepriest', 'the Anvil', 'Forge-Blessed', [
    ['Blessing of the Forge', 'dmg1'], ['Soul of the Forge', 'def10'], ['Divine Strike', 'dmg1'], ['Forged in Fire', 'hp3'], ['Saint of Forge and Fire', 'def10 !unstoppable']]),
  S('cleric', 'grave', 'Grave Domain', 'Keepers of the line between life and death.', 'Gravewarden', 'the Grave', 'Grave', [
    ['Circle of Mortality', '!healer'], ['Path to the Grave', '@vow_of_enmity'], ['Sentinel at Death’s Door', 'def10'], ['Potent Spellcasting', 'dmg1'], ['Keeper of Souls', 'hp3 !lifesteal']]),
  S('cleric', 'order', 'Order Domain', 'Law given voice by Aureon and Dol Arrah.', 'Magistrate', 'Order', 'Lawful', [
    ['Voice of Authority', 'aim10'], ['Order’s Demand', '@stunning_strike'], ['Embodiment of the Law', 'def5 aim5'], ['Divine Strike', 'dmg1'], ['Order’s Wrath', 'crit15']]),
  S('cleric', 'peace', 'Peace Domain', 'Binds allies together with emboldening bonds.', 'Peacekeeper', 'Peace', 'Peaceful', [
    ['Emboldening Bond', 'aim5 def5'], ['Balm of Peace', '@mass_healing'], ['Protective Bond', 'def10'], ['Potent Spellcasting', 'dmg1'], ['Expansive Bond', '!healer hp3']]),
  S('cleric', 'twilight', 'Twilight Domain', 'Guardians against the terrors of the night.', 'Twilight Warden', 'Twilight', 'Dusk-Touched', [
    ['Eyes of Night', 'sight3'], ['Twilight Sanctuary', 'ward3'], ['Steps of Night', 'mob2'], ['Divine Strike', 'dmg1'], ['Twilight Shroud', 'def15']]),

  // ---------------------------------------------------------------- Druid
  S('druid', 'dreams', 'Circle of Dreams', 'Druids touched by the fey courts of Thelanis.', 'Dreamwalker', 'Dreams', 'Dreaming', [
    ['Balm of the Summer Court', '@healing_word'], ['Hearth of Moonlight', 'def10'], ['Hidden Paths', '@misty_step'], ['Walker in Dreams', 'mob2'], ['Summer Court’s Grace', '!healer !regeneration']]),
  S('druid', 'shepherd', 'Circle of the Shepherd', 'Calls spirits of beasts to guard the flock.', 'Shepherd', 'Beasts', 'Spirit-Led', [
    ['Spirit Totem', '@wolf_totem'], ['Mighty Summoner', 'hp3'], ['Guardian Spirit', '!regeneration'], ['Bear Spirit', 'def10'], ['Faithful Summons', 'hp3 def5']]),
  S('druid', 'spores', 'Circle of Spores', 'Rot and renewal, and the fungus of Khyber.', 'Sporecaller', 'Rot', 'Fungal', [
    ['Halo of Spores', 'dmg1'], ['Symbiotic Entity', 'hp4'], ['Fungal Infestation', '!lifesteal'], ['Spreading Spores', 'crit10'], ['Fungal Body', '!unstoppable def5']]),
  S('druid', 'stars', 'Circle of Stars', 'Star-charts and constellations as weapons.', 'Starseer', 'the Stars', 'Starlit', [
    ['Starry Form: Archer', 'aim10'], ['Cosmic Omen', 'crit10'], ['Starry Form: Chalice', '!healer'], ['Twinkling Constellations', 'mob2'], ['Full of Stars', 'def15']]),
  S('druid', 'wildfire', 'Circle of Wildfire', 'Burns the old so the new can grow.', 'Wildfire', 'Wildfire', 'Blazing', [
    ['Summon Wildfire Spirit', '@scorching_ray'], ['Enhanced Bond', 'dmg1'], ['Cauterizing Flames', '!healer'], ['Flame Seed', '@fireball'], ['Blazing Revival', 'hp3 !regeneration']]),

  // ---------------------------------------------------------------- Fighter
  S('fighter', 'eldritchknight', 'Eldritch Knight', 'Steel and spellcraft, Aundairian style.', 'Spellblade', 'Spellblades', 'Eldritch', [
    ['Weapon Bond', 'aim5 dmg1'], ['War Magic', '@shield_spell'], ['Eldritch Strike', 'crit10'], ['Arcane Charge', '@misty_step'], ['Improved War Magic', 'dmg1 aim5']]),
  S('fighter', 'arcanearcher', 'Arcane Archer', 'Elven archery woven with magic.', 'Arcane Archer', 'Arrows', 'Fletched', [
    ['Arcane Shot', 'dmg1'], ['Magic Arrow', 'aim10'], ['Curving Shot', '!steady_aim'], ['Ever-Ready Shot', 'crit10'], ['Seeking Arrow', '!sharpshooter']]),
  S('fighter', 'cavalier', 'Cavalier', 'Mounted knights of the Five Nations.', 'Cavalier', 'the Charge', 'Gallant', [
    ['Unwavering Mark', '@vow_of_enmity'], ['Warding Maneuver', 'def10'], ['Hold the Line', '!sentinel'], ['Ferocious Charger', 'mob2 dmg1'], ['Vigilant Defender', 'def10 hp3']]),
  S('fighter', 'samurai', 'Samurai', 'Unbreakable fighting spirit.', 'Samurai', 'Resolve', 'Resolute', [
    ['Fighting Spirit', 'aim10 ward2'], ['Elegant Courtier', 'def5'], ['Tireless Spirit', 'hp3'], ['Rapid Strike', 'crit10'], ['Strength Before Death', 'hp4 !unstoppable']]),
  S('fighter', 'purpledragon', 'Banneret', 'Battlefield leaders who rally their squad.', 'Banneret', 'Banners', 'Rallying', [
    ['Rallying Cry', '@bless'], ['Royal Envoy', 'aim5 def5'], ['Inspiring Surge', 'aim10'], ['Bulwark', 'def10'], ['Commander’s Presence', '@mass_healing']]),
  S('fighter', 'echoknight', 'Echo Knight', 'Fights beside an echo of their own possible self.', 'Echo Knight', 'Echoes', 'Echoing', [
    ['Manifest Echo', '@misty_step'], ['Unleash Incarnation', 'dmg1'], ['Echo Avatar', 'sight3'], ['Shadow Martyr', 'def10'], ['Reclaim Potential', 'ward4']]),
  S('fighter', 'psiwarrior', 'Psi Warrior', 'Kalashtar-trained warriors of the mind.', 'Psi Warrior', 'the Mind', 'Psionic', [
    ['Psionic Strike', 'dmg1'], ['Protective Field', 'ward3'], ['Telekinetic Adept', '@trip_attack'], ['Guarded Mind', '!unstoppable'], ['Telekinetic Master', 'aim10 crit10']]),
  S('fighter', 'runeknight', 'Rune Knight', 'Giant runes carved into arms and armour.', 'Rune Knight', 'Runes', 'Runic', [
    ['Giant’s Might', 'hp3 dmg1'], ['Rune Carver', 'def10'], ['Runic Shield', '!evasive'], ['Great Stature', 'hp3'], ['Master of Runes', 'dmg1 crit10']]),
  // Homebrew by Matthew Mercer (Critical Role), the same designer as the Blood Hunter.
  S('fighter', 'gunslinger', 'Gunslinger', 'Drifters and duellists with Cannith firearms and nerves of steel.', 'Gunslinger', 'the Six-Gun', 'Quick-Draw', [
    ['Violent Shot', '@violent_shot'], ['Quickdraw', '!steady_aim aim5'], ['Disarming Shot', '@disarming_shot'], ['Lightning Reload', 'crit10'], ['Bad News', '@bad_news']]),

  // ---------------------------------------------------------------- Monk
  S('monk', 'fourelements', 'Way of the Four Elements', 'Bends flame, wind, stone, and water.', 'Elementalist', 'the Elements', 'Elemental', [
    ['Fangs of the Fire Snake', 'dmg1'], ['Water Whip', '@thorn_whip'], ['Ride the Wind', 'mob2'], ['Fist of Four Thunders', '@lightning_bolt'], ['Flames of the Phoenix', '@fireball']]),
  S('monk', 'longdeath', 'Way of the Long Death', 'Studies death to master it.', 'Deathless', 'the Long Death', 'Deathless', [
    ['Touch of Death', '!lifesteal'], ['Hour of Reaping', '@intimidating_presence'], ['Mastery of Death', 'hp3 !regeneration'], ['Deathly Calm', 'def10'], ['Touch of the Long Death', 'dmg1 crit10']]),
  S('monk', 'sunsoul', 'Way of the Sun Soul', 'Channels their soul into bolts of light.', 'Sun Soul', 'the Sun', 'Sunlit', [
    ['Radiant Sun Bolt', 'aim10'], ['Searing Arc Strike', '@scorching_ray'], ['Sun Shield', 'def10'], ['Searing Sunburst', '@fireball'], ['Sun’s Fury', 'dmg1 crit10']]),
  S('monk', 'drunken', 'Way of the Drunken Master', 'Stumbles, sways, and never quite gets hit.', 'Drunken Master', 'the Tavern', 'Tipsy', [
    ['Drunken Technique', 'mob1 !evasive'], ['Tipsy Sway', 'def10'], ['Drunkard’s Luck', 'crit10'], ['Leap to Your Feet', 'mob1'], ['Intoxicated Frenzy', 'dmg1 aim5']]),
  S('monk', 'kensei', 'Way of the Kensei', 'Weapons as an extension of the body.', 'Kensei', 'the Blade', 'Honed', [
    ['Path of the Kensei', 'aim10'], ['Agile Parry', 'def10'], ['Kensei’s Shot', 'dmg1'], ['Sharpen the Blade', 'crit10'], ['Unerring Accuracy', 'aim10 !steady_aim']]),
  S('monk', 'mercy', 'Way of Mercy', 'Plague doctors who heal and harm with a touch.', 'Mercy', 'Mercy', 'Merciful', [
    ['Hand of Healing', '@healing_word'], ['Hand of Harm', 'dmg1'], ['Physician’s Touch', '!healer'], ['Flurry of Healing', 'hp3'], ['Hand of Ultimate Mercy', '@mass_healing']]),
  S('monk', 'astralself', 'Way of the Astral Self', 'Summons the shape of their true self.', 'Astral Self', 'the Astral', 'Astral', [
    ['Arms of the Astral Self', 'dmg1'], ['Visage of the Astral Self', 'sight3'], ['Deflect Energy', 'def10'], ['Body of the Astral Self', 'ward3'], ['Awakened Astral Self', 'aim10 crit10']]),
  S('monk', 'ascendantdragon', 'Way of the Ascendant Dragon', 'Emulates the dragons of Argonnessen.', 'Dragon Disciple', 'Wyrms', 'Wyrm-Touched', [
    ['Draconic Strike', 'dmg1'], ['Breath of the Dragon', '@scorching_ray'], ['Wings Unfurled', 'mob2'], ['Aspect of the Wyrm', 'def10'], ['Ascendant Aspect', '@fireball']]),

  // ---------------------------------------------------------------- Paladin
  S('paladin', 'ancients', 'Oath of the Ancients', 'Guardians of the light and life of the world.', 'Green Knight', 'the Ancients', 'Evergreen', [
    ['Nature’s Wrath', '@entangle'], ['Aura of Warding', 'def10'], ['Turn the Faithless', 'aim5'], ['Undying Sentinel', 'hp3 !regeneration'], ['Elder Champion', 'dmg1 def10']]),
  S('paladin', 'oathbreaker', 'Oathbreaker', 'Fallen knights who serve darker powers.', 'Oathbreaker', 'Broken Oaths', 'Forsworn', [
    ['Control Undead', '@raise_dead'], ['Dreadful Aspect', '@intimidating_presence'], ['Aura of Hate', 'dmg1'], ['Supernatural Resistance', 'hp3'], ['Dread Lord', '!lifesteal crit10']]),
  S('paladin', 'crown', 'Oath of the Crown', 'Sworn to law, nation, and throne.', 'Crown Knight', 'the Crown', 'Loyal', [
    ['Champion Challenge', '@intimidating_presence'], ['Divine Allegiance', 'def10'], ['Turn the Tide', '@mass_healing'], ['Unyielding Spirit', '!unstoppable'], ['Exalted Champion', 'def10 hp3']]),
  S('paladin', 'conquest', 'Oath of Conquest', 'Rule by fear and iron.', 'Conqueror', 'Conquest', 'Conquering', [
    ['Conquering Presence', '@intimidating_presence'], ['Guided Strike', '@guided_strike'], ['Aura of Conquest', 'dmg1'], ['Scornful Rebuke', 'def10'], ['Invincible Conqueror', 'crit15 dmg1']]),
  S('paladin', 'redemption', 'Oath of Redemption', 'Peace first; the sword only as a last resort.', 'Redeemer', 'Redemption', 'Redeeming', [
    ['Emissary of Peace', 'def10'], ['Rebuke the Violent', 'dmg1'], ['Aura of the Guardian', '!healer'], ['Protective Spirit', '!regeneration'], ['Emissary of Redemption', 'def15']]),
  S('paladin', 'glory', 'Oath of Glory', 'Heroes who seek legend through deeds.', 'Glory Knight', 'Glory', 'Glorious', [
    ['Peerless Athlete', 'mob2'], ['Inspiring Smite', 'ward3'], ['Aura of Alacrity', 'mob1 aim5'], ['Glorious Defense', 'def10'], ['Living Legend', 'crit15 aim5']]),
  S('paladin', 'watchers', 'Oath of the Watchers', 'Sentinels against threats from beyond the world.', 'Watcher', 'the Watch', 'Vigilant', [
    ['Watcher’s Will', '!unstoppable'], ['Abjure the Extraplanar', '@counterspell'], ['Aura of the Sentinel', 'sight3 aim5'], ['Vigilant Rebuke', 'def10'], ['Mortal Bulwark', 'dmg1 crit10']]),

  // ---------------------------------------------------------------- Ranger
  S('ranger', 'beastmaster', 'Beast Master', 'Fights beside a loyal animal companion.', 'Beastmaster', 'the Pack', 'Packbound', [
    ['Primal Companion', '@wolf_totem'], ['Exceptional Training', 'aim5 def5'], ['Bestial Fury', 'dmg1'], ['Share Spells', 'hp3'], ['Pack Leader', 'crit10 aim5']]),
  S('ranger', 'horizonwalker', 'Horizon Walker', 'Guards the borders between the planes.', 'Planeswalker', 'Horizons', 'Far-Walking', [
    ['Planar Warrior', 'dmg1'], ['Ethereal Step', '@misty_step'], ['Detect Portal', 'sight3'], ['Distant Strike', 'mob2'], ['Spectral Defense', 'def15']]),
  S('ranger', 'monsterslayer', 'Monster Slayer', 'Hunts the horrors under Sharn.', 'Monster Slayer', 'Monsters', 'Slaying', [
    ['Slayer’s Prey', '@vow_of_enmity'], ['Hunter’s Sense', 'sight3'], ['Supernatural Defense', 'def10'], ['Magic-User’s Nemesis', '@counterspell'], ['Slayer’s Counter', 'dmg1 crit10']]),
  S('ranger', 'feywanderer', 'Fey Wanderer', 'Carries a touch of the Feywild about them.', 'Fey Wanderer', 'the Fey', 'Fey-Touched', [
    ['Dreadful Strikes', 'dmg1'], ['Otherworldly Glamour', 'aim5 def5'], ['Beguiling Twist', '!evasive'], ['Fey Reinforcements', '@misty_step'], ['Misty Wanderer', 'mob2 def5']]),
  S('ranger', 'swarmkeeper', 'Swarmkeeper', 'Bonded to a swarm of nature spirits.', 'Swarmkeeper', 'Swarms', 'Swarming', [
    ['Gathered Swarm', 'dmg1'], ['Writhing Tide', 'mob2'], ['Mighty Swarm', 'def10'], ['Swarming Dispersal', '!evasive'], ['Living Swarm', 'aim10 crit5']]),
  S('ranger', 'drakewarden', 'Drakewarden', 'Raised a drake from the egg.', 'Drakewarden', 'Drakes', 'Drake-Bonded', [
    ['Drake Companion', 'dmg1'], ['Bond of Fang and Scale', 'def10'], ['Drake’s Breath', '@scorching_ray'], ['Drake Rider', 'mob2'], ['Perfected Bond', 'crit10 hp3']]),

  // ---------------------------------------------------------------- Rogue
  S('rogue', 'arcanetrickster', 'Arcane Trickster', 'Burglars with a spellbook.', 'Arcane Trickster', 'Illusions', 'Bewitching', [
    ['Mage Hand Legerdemain', '@magic_missile'], ['Magical Ambush', 'aim10'], ['Versatile Trickster', 'crit10'], ['Arcane Escape', '@misty_step'], ['Spell Thief', '@counterspell']]),
  S('rogue', 'inquisitive', 'Inquisitive', 'Sharn’s famous private investigators.', 'Inquisitive', 'Clues', 'Keen-Eyed', [
    ['Ear for Deceit', 'sight3'], ['Insightful Fighting', 'aim10'], ['Eye for Detail', 'sight2 def5'], ['Steady Eye', '!steady_aim'], ['Eye for Weakness', 'dmg1 crit10']]),
  S('rogue', 'mastermind', 'Mastermind', 'Plans within plans, and spies everywhere.', 'Mastermind', 'Schemes', 'Scheming', [
    ['Master of Tactics', '@bless'], ['Insightful Manipulator', 'aim5 def5'], ['Misdirection', '!evasive'], ['Soul of Deceit', 'def10'], ['Master Plan', 'crit10 aim5']]),
  S('rogue', 'scout', 'Scout', 'Skirmishers who are never where you aim.', 'Scout', 'the Road', 'Skirmishing', [
    ['Skirmisher', 'mob2'], ['Survivalist', 'sight3'], ['Superior Mobility', 'mob1 def5'], ['Ambush Master', 'aim10'], ['Sudden Strike', '!quick_draw']]),
  S('rogue', 'swashbuckler', 'Swashbuckler', 'Panache, rapier, and a grin.', 'Swashbuckler', 'Panache', 'Dashing', [
    ['Fancy Footwork', 'mob1 !evasive'], ['Rakish Audacity', 'aim10'], ['Panache', 'def10'], ['Elegant Maneuver', 'crit10'], ['Master Duelist', 'dmg1 aim5']]),
  S('rogue', 'phantom', 'Phantom', 'Walks with the ghosts of those they killed.', 'Phantom', 'Ghosts', 'Spectral', [
    ['Wails from the Grave', 'dmg1'], ['Tokens of the Departed', 'hp3'], ['Ghost Walk', 'def10 mob1'], ['Ghostly Step', '@shadow_step'], ['Death’s Friend', '!lifesteal crit10']]),
  S('rogue', 'soulknife', 'Soulknife', 'Psychic blades conjured from nothing.', 'Soulknife', 'Psychic Blades', 'Psychic', [
    ['Psychic Blades', 'aim10'], ['Psi-Bolstered Knack', 'sight2'], ['Soul Blades', 'crit10'], ['Psychic Veil', '!evasive'], ['Rend Mind', '@mind_shatter']]),

  // ---------------------------------------------------------------- Sorcerer
  S('sorcerer', 'divinesoul', 'Divine Soul', 'Power from a god’s blessing in the blood.', 'Divine Soul', 'Grace', 'Blessed', [
    ['Divine Magic', '@cure_wounds'], ['Favored by the Gods', 'def10'], ['Empowered Healing', '!healer'], ['Otherworldly Wings', 'mob2'], ['Unearthly Recovery', 'hp4 !regeneration']]),
  S('sorcerer', 'shadowmagic', 'Shadow Magic', 'Born of the Shadowfell’s chill.', 'Shadowborn', 'Shade', 'Shadowborn', [
    ['Eyes of the Dark', 'sight3'], ['Strength of the Grave', 'hp3 !regeneration'], ['Hound of Ill Omen', 'crit10'], ['Shadow Walk', '@shadow_step'], ['Umbral Form', 'def15']]),
  S('sorcerer', 'storm', 'Storm Sorcery', 'Lightning in the veins, the sea in the soul.', 'Tempest', 'Lightning', 'Stormborn', [
    ['Tempestuous Magic', 'mob2'], ['Heart of the Storm', '@lightning_bolt'], ['Storm Guide', 'sight2 def5'], ['Storm’s Fury', 'dmg1'], ['Wind Soul', 'mob2 crit10']]),
  S('sorcerer', 'aberrant', 'Aberrant Mind', 'Touched by the Dreaming Dark or the Far Realm.', 'Mindbender', 'Madness', 'Aberrant', [
    ['Telepathic Speech', 'aim10'], ['Psionic Sorcery', '@mind_shatter'], ['Psychic Defenses', '!unstoppable'], ['Revelation in Flesh', 'mob2'], ['Warping Implosion', 'dmg1 crit10']]),
  S('sorcerer', 'clockwork', 'Clockwork Soul', 'Order itself, ticking in the heart.', 'Clockwork Soul', 'Gears', 'Clockwork', [
    ['Restore Balance', 'def10'], ['Bastion of Law', 'ward4'], ['Trance of Order', 'aim10'], ['Clockwork Cavalcade', '@mass_healing'], ['Perfect Mechanism', 'def10 crit5']]),
  S('sorcerer', 'lunar', 'Lunar Sorcery', 'Waxes and wanes with the twelve moons of Eberron.', 'Moonsinger', 'the Twelve Moons', 'Moonborn', [
    ['Lunar Embodiment', 'aim5 def5'], ['Moon Fire', '@scorching_ray'], ['Lunar Boons', 'crit10'], ['Waxing and Waning', 'ward3'], ['Lunar Phenomenon', 'dmg1 def10']]),

  // ---------------------------------------------------------------- Warlock
  S('warlock', 'archfey', 'The Archfey', 'A pact with a lord or lady of Thelanis.', 'Feybound', 'the Archfey', 'Fey-Pacted', [
    ['Fey Presence', '@intimidating_presence'], ['Misty Escape', '@misty_step'], ['Beguiling Defenses', '!unstoppable'], ['Fey Glamour', 'def10'], ['Dark Delirium', 'crit15']]),
  S('warlock', 'celestial', 'The Celestial', 'A pact with a being of light from Irian.', 'Lightbound', 'Celestial Light', 'Celestial', [
    ['Healing Light', '@healing_word'], ['Radiant Soul', 'dmg1'], ['Celestial Resilience', 'ward3'], ['Searing Vengeance', 'hp3 !regeneration'], ['Divine Fire', '@fireball']]),
  S('warlock', 'hexblade', 'The Hexblade', 'A pact with a sentient weapon from the Shadowfell.', 'Hexblade', 'the Hexblade', 'Hexed', [
    ['Hex Warrior', 'aim10'], ['Hexblade’s Curse', 'crit10'], ['Accursed Specter', '@raise_dead'], ['Armor of Hexes', 'def10'], ['Master of Hexes', 'dmg1 !lifesteal']]),
  S('warlock', 'fathomless', 'The Fathomless', 'A pact with something vast beneath the sea.', 'Deepbound', 'the Deep', 'Drowned', [
    ['Tentacle of the Deeps', '@thorn_whip'], ['Oceanic Soul', 'hp3'], ['Guardian Coil', 'def10'], ['Grasping Tentacles', '@entangle'], ['Fathomless Plunge', '@misty_step']]),
  S('warlock', 'genie', 'The Genie', 'A pact with a noble genie of the elemental planes.', 'Geniebound', 'Wishes', 'Wish-Bound', [
    ['Genie’s Wrath', 'dmg1'], ['Elemental Gift', 'mob2'], ['Sanctuary Vessel', 'ward3'], ['Elemental Fury', '@elemental_fury'], ['Limited Wish', 'crit10 aim10']]),
  S('warlock', 'undead', 'The Undead', 'A pact with a lich or a deathless sage.', 'Lichbound', 'the Grave', 'Deathless', [
    ['Form of Dread', '@intimidating_presence'], ['Grave Touched', 'dmg1'], ['Necrotic Husk', 'hp3 !unstoppable'], ['Spirit Projection', '!lifesteal'], ['Undying Form', 'def10 !regeneration']]),
  S('warlock', 'undying', 'The Undying', 'Bound to the Undying Court of Aerenal.', 'Courtbound', 'the Undying Court', 'Undying', [
    ['Among the Dead', 'def10'], ['Defy Death', 'hp3'], ['Undying Nature', '!regeneration'], ['Life Drain', '!lifesteal'], ['Indestructible Life', 'hp4 def5']]),

  // ---------------------------------------------------------------- Wizard
  S('wizard', 'conjuration', 'School of Conjuration', 'Calls things, and people, from elsewhere.', 'Conjurer', 'Summons', 'Summoning', [
    ['Minor Conjuration', 'ward2 aim5'], ['Benign Transposition', '@misty_step'], ['Focused Conjuration', '!unstoppable'], ['Durable Summons', '@steel_defender'], ['Conjured Storm', '@lightning_bolt']]),
  S('wizard', 'enchantment', 'School of Enchantment', 'Minds bend at a word.', 'Enchanter', 'Charms', 'Charming', [
    ['Hypnotic Gaze', '@stunning_strike'], ['Instinctive Charm', '!evasive'], ['Split Enchantment', 'aim10'], ['Alter Memories', 'def10'], ['Mass Suggestion', '@mind_shatter']]),
  S('wizard', 'evocation', 'School of Evocation', 'Fire and lightning on command.', 'Evoker', 'Fire', 'Fiery', [
    ['Sculpt Spells', 'aim10'], ['Potent Cantrip', 'dmg1'], ['Empowered Evocation', 'dmg1'], ['Scorching Ray', '@scorching_ray'], ['Overchannel', 'crit15 dmg1']]),
  S('wizard', 'illusion', 'School of Illusion', 'Nothing is quite where it appears.', 'Illusionist', 'Illusions', 'Illusory', [
    ['Improved Minor Illusion', 'def10'], ['Malleable Illusions', '!evasive'], ['Illusory Self', 'def10'], ['Phantasmal Killer', '@mind_shatter'], ['Illusory Reality', 'crit10 aim10']]),
  S('wizard', 'necromancy', 'School of Necromancy', 'Mastery over life, death, and unlife.', 'Necromancer', 'Bones', 'Necrotic', [
    ['Grim Harvest', '!lifesteal'], ['Undead Thralls', '@raise_dead'], ['Inured to Undeath', 'hp3'], ['Vampiric Touch', 'dmg1'], ['Command Undead', '@mind_shatter']]),
  S('wizard', 'transmutation', 'School of Transmutation', 'Changes matter, flesh, and stone.', 'Transmuter', 'Change', 'Transmuted', [
    ['Minor Alchemy', 'hp3'], ['Transmuter’s Stone', 'def5 mob1'], ['Shapechanger', '@wild_shape'], ['Alchemical Fire', '@scorching_ray'], ['Master Transmuter', 'hp3 !regeneration']]),
  S('wizard', 'bladesinging', 'Bladesinging', 'The elven dance of blade and spell.', 'Bladesinger', 'the Bladesong', 'Bladesung', [
    ['Bladesong', 'def10 mob1'], ['Extra Attack', '!quick_draw'], ['Training in War and Song', 'aim10'], ['Song of Defense', 'ward3'], ['Song of Victory', 'dmg1 crit10']]),
  S('wizard', 'warmagic', 'School of War Magic', 'Battle magic drilled in the Last War.', 'War Mage', 'War', 'Battle-Hardened', [
    ['Arcane Deflection', 'def10'], ['Tactical Wit', 'aim10'], ['Power Surge', 'dmg1'], ['Durable Magic', 'def5 ward2'], ['Deflecting Shroud', 'crit10 def5']]),
  S('wizard', 'chronurgy', 'Chronurgy Magic', 'Manipulates the flow of time itself.', 'Chronomancer', 'Time', 'Timeless', [
    ['Chronal Shift', '!evasive'], ['Temporal Awareness', 'mob2'], ['Momentary Stasis', '@stunning_strike'], ['Arcane Abeyance', 'ward3'], ['Convergent Future', 'crit15 aim5']]),
  S('wizard', 'graviturgy', 'Graviturgy Magic', 'Bends gravity to crush or lift.', 'Graviturge', 'Gravity', 'Gravitic', [
    ['Adjust Density', 'def10'], ['Gravity Well', '@trip_attack'], ['Violent Attraction', 'dmg1'], ['Crushing Pull', 'aim10'], ['Event Horizon', 'crit10 def5']]),
  S('wizard', 'scribes', 'Order of Scribes', 'Their spellbook is alive and opinionated.', 'Scribe', 'Ink', 'Inked', [
    ['Wizardly Quill', 'aim5 sight2'], ['Awakened Spellbook', 'dmg1'], ['Manifest Mind', 'sight3'], ['Master Scrivener', '@counterspell'], ['One with the Word', 'ward4 crit5']]),

  // ---------------------------------------------------------------- Blood Hunter
  S('bloodhunter', 'lycan', 'Order of the Lycan', 'Bears a cursed bloodline, held in check.', 'Lycan', 'the Moon’s Curse', 'Moon-Cursed', [
    ['Hybrid Transformation', 'dmg1 hp2'], ['Stalker’s Prowess', 'mob2'], ['Advanced Transformation', '!regeneration'], ['Iron Volition', '!unstoppable'], ['Brand of the Voracious', 'crit10 !lifesteal']]),
  S('bloodhunter', 'profanesoul', 'Order of the Profane Soul', 'Pacts with dark patrons, turned on the dark.', 'Profane Soul', 'the Profane', 'Profane', [
    ['Otherworldly Patron', '@hex'], ['Mystic Frenzy', 'dmg1'], ['Revealed Arcana', '@counterspell'], ['Unsealed Arcana', 'aim10'], ['Brand of the Sapping Scar', 'crit10 !lifesteal']]),
];

const FLAG_TEXT: Record<string, string> = {
  sneak_attack: '+3 damage against flanked targets',
  quick_draw: 'your first attack each turn does not end your turn',
  regeneration: 'regenerate 1 HP each turn',
  executioner: '+15 aim against wounded targets',
  lifesteal: 'heal 1 HP on every hit',
  steady_aim: '+10 aim when attacking before using any action',
  evasive: 'reaction shots against you take -20 aim',
  unstoppable: 'immune to Bound and Stunned',
  cover_master: '+10 defense next to cover',
  relentless: 'once per turn, a kill refunds one action',
  healer: 'heals and wards are 2 points stronger',
  sentinel: 'reaction shots at full aim',
  sharpshooter: 'no penalty for long-range shots',
};

const STAT_KEYS: Record<string, [keyof Stats, (n: number) => string]> = {
  aim: ['aim', (n) => `+${n} aim`],
  crit: ['crit', (n) => `+${n}% crit`],
  dmg: ['damage', (n) => `+${n} damage`],
  hp: ['hp', (n) => `+${n} HP`],
  def: ['defense', (n) => `+${n} defense`],
  mob: ['mobility', (n) => `+${n * 5} ft movement`],
  sight: ['sight', (n) => `+${n * 5} ft sight`],
  ward: ['shieldStart', (n) => `start every battle with a ${n}-point ward`],
};

/** Turns a compact effect into stats, a flag, an ability, and a sentence. */
export function parseEffect(effect: string): { stats: Partial<Stats>; flag?: PassiveFlag; ability?: string; text: string } {
  if (effect.startsWith('@')) return { stats: {}, ability: effect.slice(1), text: '' };
  const stats: Partial<Stats> = {};
  const parts: string[] = [];
  let flag: PassiveFlag | undefined;
  for (const tok of effect.split(/\s+/).filter(Boolean)) {
    if (tok.startsWith('!')) {
      // A feature carries at most one flag; a second becomes extra stats instead.
      const f = tok.slice(1) as PassiveFlag;
      if (!flag) {
        flag = f;
        parts.push(FLAG_TEXT[f] ?? f);
      } else {
        stats.hp = (stats.hp ?? 0) + 2;
        parts.push('+2 HP');
      }
      continue;
    }
    const m = /^([a-z]+)(\d+)$/.exec(tok);
    if (!m || !STAT_KEYS[m[1]]) throw new Error(`Bad effect token ${tok}`);
    const [key, say] = STAT_KEYS[m[1]];
    stats[key] = (stats[key] ?? 0) + Number(m[2]);
    parts.push(say(Number(m[2])));
  }
  const text = parts.join(', ');
  return { stats, flag, text: text.charAt(0).toUpperCase() + text.slice(1) + '.' };
}
