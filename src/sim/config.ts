// Every number that shapes the game lives here. To rebalance, edit this file; to experiment first, use dev mode (` key).

export type WizardName = 'Dinosaur' | 'Shark' | 'Farmer' | 'Boulder Boy'

/** A creature's own small ability */
export type TraitRule =
  /** Hurts whoever hurts it */
  | { effect: 'spikes'; dmg: number }
  /** Heals when it kills */
  | { effect: 'feast'; heal: number }
  /** Hits harder for each other creature of its name on its side */
  | { effect: 'pack'; each: number; top: number }
  /** Earns mana when it hurts the enemy wizard */
  | { effect: 'loot'; mana: number }
  /** Digs up 1 mana now and then */
  | { effect: 'forage'; every: number }
  /** Gains 1 health and some damage now and then */
  | { effect: 'fatten'; every: number; dmg: number; times: number }
  /** Grows back 1 armor at a time, up to what it came with */
  | { effect: 'shell'; every: number }
  /** Throws what it hits this many times further */
  | { effect: 'butt'; push: number }
export type TraitDef = { name: string; icon: string } & TraitRule

export interface CardDef {
  name: string
  icon: string
  /** Attack speed. Seconds between attacks = attackGap / speed */
  speed: number
  dmg: number
  /** 1 health = 1 pip */
  hp: number
  /** Mana */
  cost: number
  /** Walking speed, in arena units per second */
  walk: number
  /** Radius. Also decides wind-up time and how far a blow throws its target */
  size: number
  /** Each point soaks up one whole hit, however hard, and the creature holds its ground instead of being thrown */
  armor: number
  /** Enemies hit per attack */
  arms: number
  trait?: TraitDef
}

/** What each spell does and the numbers it needs. "Yours" and "enemies" mean the creatures out when the cast ends */
export type SpellRule =
  /** Yours take this many times less damage */
  | { effect: 'tough'; time: number; cut: number }
  /** Yours walk this many times faster */
  | { effect: 'fast'; time: number; boost: number }
  /** Yours attack this many times as often */
  | { effect: 'frenzy'; time: number; boost: number }
  /** Yours gain armor for good */
  | { effect: 'armor'; plates: number }
  /** Your toughest creature grows for good */
  | { effect: 'grow'; hp: number; dmg: number; size: number }
  /** Enemies walk this many times slower */
  | { effect: 'slow'; time: number; drag: number }
  /** Enemies run home and can't attack */
  | { effect: 'fear'; time: number }
  /** Enemies are dragged together in their own half and can't move */
  | { effect: 'whirl'; time: number }
  /** Enemies lose all armor and can't move */
  | { effect: 'quake'; time: number }
  /** Lands on the enemy creature nearest your wizard */
  | { effect: 'meteor'; dmg: number; radius: number }
  /** Rolls straight ahead from your wizard over every enemy creature in the way */
  | { effect: 'boulder'; dmg: number; roll: number; size: number; push: number }
  /** Your own kind of mana turns up at once */
  | { effect: 'bounty'; mana: number }
  /** Takes mana from the rival */
  | { effect: 'steal'; mana: number }
  /** Stands in the field and draws enemies away */
  | { effect: 'decoy'; hp: number; lure: number; time: number }
export type SpellEffect = SpellRule['effect']
export type SpellDef = { name: string; icon: string; cost: number; cooldown: number; col: string } & SpellRule

/** Always on, and different for every wizard */
export type PassiveRule =
  /** A creature that survives being hurt hits harder from then on */
  | { effect: 'grudge'; gain: number; top: number }
  /** Extra damage to creatures that are already hurt */
  | { effect: 'blood'; bonus: number }
  /** Creatures get health back */
  | { effect: 'mend'; every: number }
  /** A creature that dies leaves the wizard's smallest one behind, with this much health */
  | { effect: 'crumble'; hp: number }
export type PassiveDef = { name: string; icon: string } & PassiveRule

/** Each side gathers its own way, but should earn about the same */
export type GatherDef =
  /** Shards lie still and grow +1 mana every `grow` seconds up to `top`, unless an enemy creature tramples them */
  | { style: 'fossil'; every: number; max: number; grow: number; top: number; hint: string }
  /** Shards swim across in groups of `size`, worth 1 mana each, and are gone if missed */
  | { style: 'school'; every: number; size: number; swim: number; hint: string }
  /** Rows of `size` crops, worth 1 mana each once ripe, that wilt if left for `keep` seconds more */
  | { style: 'crop'; every: number; size: number; ripe: number; keep: number; hint: string }
  /** Rocks holding `size` mana. Standing at one chips off 1 mana every `dig` seconds */
  | { style: 'ore'; every: number; max: number; size: number; dig: number; hint: string }

export interface WizardDef {
  icon: string
  /** How it likes to win, in a few words. Creatures, spells and passive should lean this way */
  style: string
  gather: GatherDef
  passive: PassiveDef
  spells: SpellDef[]
  cards: CardDef[]
}

export interface Config {
  /** Seconds per free mana */
  trickle: number
  /** How close a wizard must be to pick a shard up */
  pickup: number
  manaCap: number
  wizardHp: number
  startMana: { you: number; foe: number }
  /** Wizard walking speed */
  walk: { you: number; foe: number }
  /** Instant, and stays up for as long as it's held. Costs `drain` mana per second, and needs `start` mana to go up */
  shield: { drain: number; start: number }
  /** A free knock on the nearest enemy creature or wizard within `reach`. Never throws what it hits. `every` is the time between swings */
  whack: { dmg: number; reach: number; every: number }
  /** What a wizard loses for every `every` seconds spent on the rival's half. Shield doesn't stop it */
  raid: { dmg: number; every: number }
  /** Free shockwave that hurts nearby enemy creatures */
  blast: { radius: number; dmg: number; cooldown: number; windup: number; push: number }
  /** Seconds to cast a creature or spell, per mana it costs. A wizard can't walk or Shield until it's done */
  cast: { perMana: number }
  /** Gap a swing can still cross when it lands. Anyone further away by then has dodged it */
  reach: number
  /** Seconds between attacks = this / attack speed. Raise it to slow all fights down */
  attackGap: number
  /** How close an enemy creature must be to draw a creature away from the wizard */
  sight: number
  /** Seconds a creature rears back before its blow lands = base + size * perSize */
  windup: { base: number; perSize: number }
  /** How far a blow throws its target = base + (attacker size - 13) * perSize */
  push: { base: number; perSize: number }
  /** Seconds the fight holds still when a blow lands */
  hitstop: { light: number; heavy: number }
  /** Creatures this size or bigger look and land like a threat */
  heavy: number
  /** Seconds between the computer wizard's decisions */
  aiThink: number
  /** How often the computer goes for a spell when it has a good one, 0 to 1 */
  aiSpells: number
  wizards: Record<WizardName, WizardDef>
}

const card = (
  name: string, icon: string, speed: number, dmg: number, hp: number, cost: number, walk: number, size: number, armor = 0, arms = 1, trait?: TraitDef,
): CardDef => ({ name, icon, speed, dmg, hp, cost, walk, size, armor, arms, ...(trait && { trait }) })

export const DEFAULT_CONFIG: Config = {
  trickle: 18,
  pickup: 28,
  manaCap: 10,
  wizardHp: 15,
  startMana: { you: 3, foe: 2 },
  walk: { you: 135, foe: 84 },
  shield: { drain: 1, start: 0.25 },
  whack: { dmg: 1, reach: 30, every: 0.8 },
  raid: { dmg: 0.5, every: 1 },
  blast: { radius: 75, dmg: 1, cooldown: 24, windup: 0.6, push: 400 },
  cast: { perMana: 0.5 },
  reach: 25,
  attackGap: 12,
  sight: 110,
  windup: { base: 0.4, perSize: 0.028 },
  push: { base: 20, perSize: 13 },
  hitstop: { light: 0.07, heavy: 0.18 },
  heavy: 26,
  aiThink: 0.7,
  aiSpells: 0.3,
  // Small creatures are quick and cheap but only nudge what they hit. Big ones are slow and throw it a long way
  wizards: {
    Dinosaur: {
      icon: '🦕',
      style: 'Tough bruisers',
      gather: { style: 'fossil', every: 10.5, max: 3, grow: 7, top: 3, hint: 'Let fossils grow, then grab them' },
      passive: { name: 'Old Grudge', icon: '😤', effect: 'grudge', gain: 0.5, top: 1.5 },
      spells: [
        { name: 'Stone Hide', icon: '🧱', cost: 3, cooldown: 20, col: '#ffc94d', effect: 'tough', time: 10, cut: 2 },
        { name: 'Mighty Roar', icon: '📣', cost: 3, cooldown: 28, col: '#ff9f5a', effect: 'fear', time: 3 },
        { name: 'Meteor', icon: '☄️', cost: 4, cooldown: 24, col: '#ff6b3d', effect: 'meteor', dmg: 4, radius: 60 },
        { name: 'Dig Site', icon: '🦴', cost: 1, cooldown: 40, col: '#e0b48a', effect: 'bounty', mana: 2 },
      ],
      cards: [
        //   name            icon  speed dmg  hp cost walk size armor arms trait
        card('Stegosaurus', '🦎', 4, 0.5, 5, 1, 30, 14, 0, 1, { name: 'Spiky', icon: '🌵', effect: 'spikes', dmg: 0.5 }),
        card('Ankylosaurus', '🐊', 2.5, 3, 10, 3, 24, 21, 1),
        card('Mammoth', '🦣', 2, 2, 16, 3, 18, 26),
        card('T-Rex', '🦖', 2, 6, 15, 6, 17, 31, 1, 1, { name: 'Feast', icon: '🍖', effect: 'feast', heal: 2 }),
      ],
    },
    Shark: {
      icon: '🦈',
      style: 'Fast swarm',
      gather: { style: 'school', every: 20, size: 4, swim: 60, hint: 'Chase the shard schools' },
      passive: { name: 'Blood in the Water', icon: '🩸', effect: 'blood', bonus: 0.5 },
      spells: [
        { name: 'High Tide', icon: '🌊', cost: 3, cooldown: 20, col: '#4dffe1', effect: 'fast', time: 10, boost: 2 },
        { name: 'Frenzy', icon: '🦷', cost: 3, cooldown: 24, col: '#ff5f7a', effect: 'frenzy', time: 12, boost: 2 },
        { name: 'Whirlpool', icon: '🌀', cost: 4, cooldown: 30, col: '#5aa8ff', effect: 'whirl', time: 3.5 },
        { name: 'Plunder', icon: '🏴‍☠️', cost: 1, cooldown: 25, col: '#c9d4ee', effect: 'steal', mana: 2 },
      ],
      cards: [
        //   name           icon  speed dmg hp cost walk size armor arms
        card('Fish', '🐟', 8, 1, 4, 1, 44, 13, 0, 1, { name: 'Pack', icon: '🐠', effect: 'pack', each: 0.5, top: 1 }),
        card('Crab', '🦀', 6, 1, 3, 2, 28, 16, 2),
        card('Octopus', '🐙', 7, 1, 10, 2, 24, 21, 0, 3),
        card('Pirate Ship', '⛵', 3, 6, 13, 7, 19, 32, 1, 1, { name: 'Booty', icon: '🪙', effect: 'loot', mana: 2 }),
      ],
    },
    Farmer: {
      icon: '🧑‍🌾',
      style: 'Slow growers',
      gather: { style: 'crop', every: 16, size: 3, ripe: 3.5, keep: 10, hint: 'Harvest crops once they ripen' },
      passive: { name: 'Home Cooking', icon: '🥧', effect: 'mend', every: 7 },
      spells: [
        { name: 'Growth Spurt', icon: '🥕', cost: 3, cooldown: 20, col: '#ffab5c', effect: 'grow', hp: 4, dmg: 1, size: 4 },
        { name: 'Mud Pit', icon: '🟤', cost: 3, cooldown: 24, col: '#b5793f', effect: 'slow', time: 9, drag: 2 },
        { name: 'Scarecrow', icon: '🎃', cost: 2, cooldown: 25, col: '#ffd454', effect: 'decoy', hp: 6, lure: 170, time: 20 },
        { name: 'Rain Dance', icon: '🌧️', cost: 1, cooldown: 40, col: '#8fd3ff', effect: 'bounty', mana: 3 },
      ],
      cards: [
        //   name       icon  speed dmg hp cost walk size armor arms
        card('Chicken', '🐔', 12, 0.5, 4, 1, 38, 12),
        card('Pig', '🐷', 4, 1, 8, 2, 24, 18, 0, 1, { name: 'Truffles', icon: '🍄', effect: 'forage', every: 35 }),
        card('Bull', '🐂', 4, 2.5, 10, 4, 29, 22, 0, 1, { name: 'Well Fed', icon: '🌾', effect: 'fatten', every: 15, dmg: 0.5, times: 3 }),
        card('Tractor', '🚜', 3, 5, 14, 7, 17, 32, 1),
      ],
    },
    'Boulder Boy': {
      icon: '🗿',
      style: 'Armored wall',
      gather: { style: 'ore', every: 15.5, max: 2, size: 3, dig: 1, hint: 'Stand at a rock to mine it' },
      passive: { name: 'Chip Off the Old Block', icon: '🪨', effect: 'crumble', hp: 2 },
      spells: [
        { name: 'Hard Hats', icon: '⛑️', cost: 3, cooldown: 24, col: '#ffd60a', effect: 'armor', plates: 1 },
        { name: 'Earthquake', icon: '💢', cost: 4, cooldown: 30, col: '#d98b5f', effect: 'quake', time: 2.5 },
        { name: 'Big Boulder', icon: '🎳', cost: 3, cooldown: 18, col: '#c2b8a8', effect: 'boulder', dmg: 3, roll: 150, size: 26, push: 140 },
        { name: 'Mother Lode', icon: '⛏️', cost: 1, cooldown: 40, col: '#7df0c8', effect: 'bounty', mana: 3 },
      ],
      cards: [
        //   name           icon  speed dmg hp cost walk size armor arms
        card('Pebble', '🪨', 4, 1, 3, 1, 25, 14, 1),
        card('Boulderback', '🐢', 3, 1.5, 5, 2, 18, 19, 2, 1, { name: 'Shell', icon: '🐚', effect: 'shell', every: 12 }),
        card('Mountain Ram', '🐏', 3, 2.5, 8, 3, 30, 20, 0, 1, { name: 'Headbutt', icon: '💥', effect: 'butt', push: 2 }),
        card('Volcano', '🌋', 2, 5, 12, 7, 14, 33, 1, 2),
      ],
    },
  },
}

export const WIZARDS = Object.keys(DEFAULT_CONFIG.wizards) as WizardName[]
/** A random opponent, never the same wizard */
export const surpriseFor = (w: WizardName, rng = Math.random): WizardName => { const all = WIZARDS.filter((n) => n !== w); return all[Math.floor(rng() * all.length)] }

export const windupTime = (c: Config, size: number) => c.windup.base + size * c.windup.perSize
export const pushDistance = (c: Config, size: number) => c.push.base + (size - 13) * c.push.perSize
/** Never quite 0, even for something free */
export const castTime = (c: Config, cost: number) => Math.max(0.1, c.cast.perMana * cost)
export const isDefault = (c: Config) => JSON.stringify(c) === JSON.stringify(DEFAULT_CONFIG)
