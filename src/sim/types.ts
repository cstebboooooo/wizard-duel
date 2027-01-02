import type { Config, GatherDef, SpellDef, SpellEffect, TraitDef, WizardName } from './config'

/** 1 is you (bottom of the arena, walking up), -1 is the rival */
export type Side = 1 | -1
export interface Point { x: number; y: number }
/** What the player is holding down: a direction, each axis -1 to 1, and buttons */
export interface Held extends Point { shield?: boolean; whack?: boolean }

/** Something a wizard can spend mana on: a creature's index, or 's' and a spell's index */
export type Order = number | `s${number}`
export const spellOrder = (i: number): Order => `s${i}`
/** Which spell an order is, or -1 for a creature */
export const spellIndex = (o: Order) => (typeof o === 'string' ? Number(o.slice(1)) : -1)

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
  /** Seconds the shield has been up, 0 when down */
  shield: number
  casting: Casting | null
  /** Waiting their turn, first in line first. Each is paid for when its turn comes, and waits for the mana if need be */
  queue: Order[]
  /** Seconds until a charging shockwave goes off */
  blastIn: number
  hurtT: number
  /** Seconds spent on the rival's half since it last hurt */
  raidT: number
  cd: { whack: number; blast: number; spells: number[] }
  shardIn: number
  /** Played by the computer */
  auto: boolean
  ai: { think: number; want: Order | null; /** Holding its shield up */ guard: boolean }
}

export interface Flight { x: number; y: number; t: number; far: number; time: number; tx: number; ty: number }

/** A spell still working on a creature */
export interface Spelled { left: number; power: number; name: string; icon: string; col: string }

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
  spells: Partial<Record<SpellEffect, Spelled>>
  /** Seconds until its wizard's passive next heals it */
  mend: number
  /** Extra damage it has picked up from its wizard's passive */
  grudge: number
  trait?: TraitDef
  /** Seconds its ability has been building up, and how often it has paid out */
  traitT: number
  traitN: number
  /** Set only on a decoy, which stands still, never attacks and draws enemies from this far */
  decoy?: { lure: number; left: number }
  fly: Flight | null
  target: Unit | Wizard | null
  /** Where it was cast. It comes back here after every attack */
  home: Point
  /** Seconds until it goes back there, or null when it hasn't just attacked */
  leave: number | null
  // Only for show
  grab: Point[]
  ghost: number
  ghostT: number
  hitT: number
}

/** A boulder on its way across the field */
export interface Roller extends Point { id: number; side: Side; r: number; dmg: number; roll: number; name: string; hit: number[] }

export interface Shard extends Point {
  id: number
  style: GatherDef['style']
  side: Side
  value: number
  age: number
  /** Set only for shards that swim */
  vx?: number
  row?: number
  /** Seconds spent chipping at a rock since the last mana came off */
  dug?: number
}

/** Visual effects. The rules never read these, apart from `freeze` on the match */
export interface Effects {
  puffs: (Point & { t: number; icon?: string; size?: number })[]
  rings: (Point & { t: number; side: Side })[]
  bursts: (Point & { t: number; time: number; r: number; icon?: string; dead?: boolean })[]
  /** Swings of a wizard's staff, and which way */
  swats: { side: Side; a: number; t: number; hit: boolean }[]
  /** Floating text */
  losses: (Point & { t: number; text: string; col?: string; size?: number; /** Says why a press did nothing. Only the latest is kept */ no?: true })[]
  /** Spells that just went off, and the creatures they landed on */
  casts: { side: Side; spell: SpellDef; from: Point; to: Unit[]; t: number }[]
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
  /** Keyed by creature name, plus 'Shockwave', 'Whack', 'Enemy ground' and spells that did damage */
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
  rollers: Roller[]
  winner: 'you' | 'foe' | null
  clock: number
  /** Seconds left of the whole fight holding still after a blow */
  freeze: number
  fx: Effects
  stats: MatchStats
  nextId: number
}
