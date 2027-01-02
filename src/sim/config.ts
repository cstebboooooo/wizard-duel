// Every number that shapes the game lives here. To rebalance, edit this file; to experiment first, use dev mode (` key).

export type WizardName = 'Dinosaur' | 'Shark'
export type SpellEffect = 'fast' | 'tough'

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
}

export interface SpellDef {
  name: string
  icon: string
  cost: number
  cooldown: number
  /** 'fast' doubles walking speed, 'tough' halves damage taken, for every creature its wizard has out when cast */
  effect: SpellEffect
  time: number
  col: string
}

/** Each side gathers its own way, but should earn about the same */
export type GatherDef =
  /** Shards lie still and grow +1 mana every `grow` seconds up to `top`, unless an enemy creature tramples them */
  | { style: 'fossil'; every: number; max: number; grow: number; top: number; hint: string }
  /** Shards swim across in groups of `size`, worth 1 mana each, and are gone if missed */
  | { style: 'school'; every: number; size: number; swim: number; hint: string }

export interface WizardDef {
  icon: string
  gather: GatherDef
  spell: SpellDef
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
  /** Free, and instant so it can answer a wind-up */
  shield: { time: number; cooldown: number }
  /** Free shockwave that hurts nearby enemy creatures */
  blast: { radius: number; dmg: number; cooldown: number; windup: number; push: number }
  /** Seconds to cast. A wizard casts one thing at a time but can keep walking */
  cast: { summon: number; perMana: number; spell: number }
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
  wizards: Record<WizardName, WizardDef>
}

const card = (
  name: string, icon: string, speed: number, dmg: number, hp: number, cost: number, walk: number, size: number, armor = 0, arms = 1,
): CardDef => ({ name, icon, speed, dmg, hp, cost, walk, size, armor, arms })

export const DEFAULT_CONFIG: Config = {
  trickle: 18,
  pickup: 28,
  manaCap: 10,
  wizardHp: 15,
  startMana: { you: 3, foe: 2 },
  walk: { you: 135, foe: 84 },
  shield: { time: 3, cooldown: 16 },
  blast: { radius: 75, dmg: 1, cooldown: 24, windup: 0.6, push: 400 },
  cast: { summon: 0.9, perMana: 0.3, spell: 1.6 },
  reach: 25,
  attackGap: 12,
  sight: 110,
  windup: { base: 0.4, perSize: 0.028 },
  push: { base: 20, perSize: 13 },
  hitstop: { light: 0.07, heavy: 0.18 },
  heavy: 26,
  aiThink: 0.7,
  // Small creatures are quick and cheap but only nudge what they hit. Big ones are slow and throw it a long way
  wizards: {
    Dinosaur: {
      icon: '🦕',
      gather: { style: 'fossil', every: 9, max: 3, grow: 7, top: 3, hint: 'Let fossils grow, then grab them' },
      spell: { name: 'Stone Hide', icon: '🪨', cost: 3, cooldown: 20, effect: 'tough', time: 10, col: '#ffc94d' },
      cards: [
        //   name            icon  speed dmg  hp cost walk size armor arms
        card('Stegosaurus', '🦎', 4, 0.5, 4, 1, 34, 14),
        card('Ankylosaurus', '🐊', 2.5, 3, 8, 3, 24, 21, 1),
        card('Mammoth', '🦣', 2.5, 2, 12, 3, 21, 25),
        card('T-Rex', '🦖', 2, 6, 12, 6, 17, 31, 1),
      ],
    },
    Shark: {
      icon: '🦈',
      gather: { style: 'school', every: 21, size: 4, swim: 60, hint: 'Chase the shard schools' },
      spell: { name: 'High Tide', icon: '🌊', cost: 3, cooldown: 20, effect: 'fast', time: 10, col: '#4dffe1' },
      cards: [
        //   name           icon  speed dmg hp cost walk size armor arms
        card('Fish', '🐟', 7, 1, 4, 1, 38, 13),
        card('Crab', '🦀', 5, 1, 2, 2, 28, 16, 2),
        card('Octopus', '🐙', 7, 1, 10, 2, 24, 21, 0, 3),
        card('Pirate Ship', '⛵', 3, 6, 13, 7, 16, 32, 1),
      ],
    },
  },
}

export const WIZARDS = Object.keys(DEFAULT_CONFIG.wizards) as WizardName[]
export const rivalOf = (w: WizardName): WizardName => WIZARDS.find((n) => n !== w)!

export const windupTime = (c: Config, size: number) => c.windup.base + size * c.windup.perSize
export const pushDistance = (c: Config, size: number) => c.push.base + (size - 13) * c.push.perSize
export const summonTime = (c: Config, cost: number) => c.cast.summon + c.cast.perMana * cost
export const isDefault = (c: Config) => JSON.stringify(c) === JSON.stringify(DEFAULT_CONFIG)
