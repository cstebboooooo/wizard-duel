import type { Config, WizardName } from './config'

/** 1 is you (bottom of the arena, walking up), -1 is the rival */
export type Side = 1 | -1
export interface Point { x: number; y: number }

/** Something a wizard can spend mana on: a card's index, or its spell */
export type Order = number | 'spell'

export interface Casting {
  what: Order
  /** Where the magic circle is. Left out for a spell, which follows its wizard */
  at?: Point
  r: number
  icon: string
  col: string
  t: number
  time: number
}

export interface Wizard extends Point {
  kind: WizardName
  side: Side
  r: number
  hp: number
  maxHp: number
  mana: number
  /** Seconds of shield left, 0 or less when down */
  shield: number
  casting: Casting | null
  /** Lined up to cast as soon as the current cast ends */
  next: Order | null
  /** Seconds until a charging shockwave goes off */
  blastIn: number
  hurtT: number
  cd: { shield: number; blast: number; spell: number }
  shardIn: number
  /** Played by the computer */
  auto: boolean
  ai: { think: number; want: Order | null }
}

export interface Flight { x: number; y: number; t: number; far: number; time: number; tx: number; ty: number }

export interface Unit extends Point {
  id: number
  name: string
  icon: string
  side: Side
  r: number
  dmg: number
  walk: number
  armor: number
  /** Armor it was summoned with */
  plates: number
  arms: number
  hp: number
  max: number
  /** Seconds between attacks */
  wait: number
  /** Seconds until it can attack again */
  cd: number
  /** Seconds of wind-up left before its blow lands */
  swing: number
  /** Seconds of each spell effect left */
  fast: number
  tough: number
  fly: Flight | null
  target: Unit | Wizard | null
  /** A throw waiting for its own blow to land first */
  reel: { from: Point; far: number } | null
  // Only for show
  grab: Point[]
  ghost: number
  ghostT: number
  hitT: number
}

export interface Shard extends Point {
  id: number
  side: Side
  value: number
  age: number
  /** Set only for shards that swim */
  vx?: number
  row?: number
}

/** Visual effects. The rules never read these, apart from `freeze` on the match */
export interface Effects {
  puffs: (Point & { t: number; icon?: string; size?: number })[]
  rings: (Point & { t: number; side: Side })[]
  bursts: (Point & { t: number; time: number; r: number; icon?: string; dead?: boolean })[]
  /** Floating text */
  losses: (Point & { t: number; text: string; col?: string })[]
  flash: { text: string; col: string; t: number } | null
  shake: number
}

export interface CardStats {
  summoned: number
  /** Creatures of this kind that died */
  lost: number
  kills: number
  toWizard: number
  toCreatures: number
}

export interface SideStats {
  /** Health actually removed, so overkill doesn't count */
  toWizard: number
  toCreatures: number
  /** Hits this side's own wizard blocked with Shield */
  hitsShielded: number
  /** Hits this side's creatures soaked up with armor */
  hitsArmored: number
  /** Attacks by this side that hit nothing */
  misses: number
  kills: number
  manaSpent: number
  /** From shards */
  manaGathered: number
  manaTrickled: number
  shields: number
  blasts: number
  spells: number
  /** Keyed by creature name, plus 'Shockwave' */
  byCard: Record<string, CardStats>
}

/** Taken once a second. `dealt` is total damage so far, to wizard and creatures together */
export interface Sample { t: number; you: { hp: number; dealt: number; mana: number }; foe: { hp: number; dealt: number; mana: number } }

export interface MatchStats { you: SideStats; foe: SideStats; timeline: Sample[] }

/** Dev-mode helpers. Any of them makes a match unofficial */
export interface Cheats { infiniteMana: boolean; noCooldowns: boolean; invincible: boolean; idleFoe: boolean }
export const NO_CHEATS: Cheats = { infiniteMana: false, noCooldowns: false, invincible: false, idleFoe: false }

export interface Match {
  /** Read live, so it can be swapped mid-match. Creatures already out keep the numbers they were summoned with */
  cfg: Config
  cheats: Cheats
  rng: () => number
  you: Wizard
  foe: Wizard
  units: Unit[]
  shards: Shard[]
  winner: 'you' | 'foe' | null
  clock: number
  /** Seconds left of the whole fight holding still after a blow */
  freeze: number
  fx: Effects
  stats: MatchStats
  nextId: number
}
