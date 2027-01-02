// Every number in Config as data, so dev mode can show it, search it, limit it and share it.
// Creatures and spells are addressed by name (wizards.Shark.cards.Fish.dmg), so saved versions survive the cards being reordered
import { type CardDef, type Config, DEFAULT_CONFIG, type GatherDef, type PassiveRule, type SpellRule, type TraitRule, WIZARDS, type WizardName } from './config'

interface Spec {
  label: string
  /** What the number means in play */
  hint: string
  unit?: string
  min: number
  max: number
  /** min is always a whole number of steps, so a slider can land on every value */
  step: number
  /** Read only when a match is set up */
  nextMatch?: boolean
}
export interface Tunable extends Spec { path: string; group: string; /** Creature or spell it belongs to */ of?: string; default: number }
/** Path to value, holding only what differs from the defaults */
export type Changes = Record<string, number>

const t = (label: string, hint: string, unit: string, min: number, max: number, step: number): Spec => ({ label, hint, unit, min, max, step })

export const GROUPS = ['Wizards', 'Mana', 'Shield', 'Whack', 'Enemy ground', 'Shockwave', 'Casting', 'Fights', 'Computer player'] as const

// Lower limits keep the rules working: a wind-up of 0 would never land, a shard that swims at 0 would never leave
const GLOBALS: Record<(typeof GROUPS)[number], Record<string, Spec>> = {
  Wizards: {
    wizardHp: { ...t('Wizard health', 'How much damage a wizard can take', 'health', 1, 100, 1), nextMatch: true },
    'walk.you': t('Your walking speed', 'The arena is 360 wide', 'per second', 20, 400, 1),
    'walk.foe': t("Rival's walking speed", 'How fast the computer wizard moves', 'per second', 20, 400, 1),
    pickup: t('Pick-up distance', 'How close a wizard must be to take a shard', 'distance', 10, 150, 1),
  },
  Mana: {
    trickle: t('Free mana every', 'Lower is faster. Both wizards get this', 'seconds', 0.5, 60, 0.5),
    manaCap: t('Most mana you can hold', 'Anything that costs more than this can never be cast', 'mana', 1, 30, 1),
    'startMana.you': { ...t('Your starting mana', 'What you open the match with', 'mana', 0, 30, 1), nextMatch: true },
    'startMana.foe': { ...t("Rival's starting mana", 'What the computer opens the match with', 'mana', 0, 30, 1), nextMatch: true },
  },
  Shield: {
    'shield.drain': t('Shield costs', 'Mana spent for every second it is held', 'mana per second', 0, 10, 0.25),
    'shield.start': t('Mana needed to raise it', 'Once up, it holds until the mana runs out', 'mana', 0, 5, 0.25),
  },
  Whack: {
    'whack.dmg': t('Whack damage', 'To one creature, or the rival wizard', 'health', 0, 20, 0.5),
    'whack.reach': t('Whack reach', 'Gap between the wizard and what it hits', 'distance', 5, 200, 5),
    'whack.every': t('Time between whacks', 'Holding the button swings this often', 'seconds', 0.2, 5, 0.1),
  },
  'Enemy ground': {
    'raid.dmg': t('Damage on enemy ground', "Each time the timer comes round while a wizard is on the other's half", 'health', 0, 10, 0.5),
    'raid.every': t('Hurts every', 'Time on enemy ground between each loss of health', 'seconds', 0.25, 10, 0.25),
  },
  Shockwave: {
    'blast.dmg': t('Shockwave damage', 'To every enemy creature in range', 'health', 0, 20, 0.5),
    'blast.radius': t('Shockwave radius', 'How far from the wizard it reaches', 'distance', 20, 300, 5),
    'blast.cooldown': t('Shockwave cooldown', 'Time before it can be used again', 'seconds', 2, 60, 0.5),
    'blast.windup': t('Shockwave charge', 'Delay between pressing the button and the blast', 'seconds', 0.1, 2, 0.1),
    'blast.push': t('Shockwave throw', 'How far it throws whatever survives', 'distance', 0, 500, 10),
  },
  Casting: {
    'cast.perMana': t('Casting time per mana', "A creature or spell that costs 3 takes three times this. The wizard can't move or Shield meanwhile", 'seconds', 0.05, 2, 0.05),
  },
  Fights: {
    attackGap: t('Time between attacks', "Divided by each creature's attack speed. Raise it to slow every fight down", 'seconds', 1, 40, 0.5),
    sight: t('Creature sight', 'How close an enemy creature must be to draw one away from the wizard', 'distance', 0, 500, 5),
    reach: t('Strike reach', 'A target that gets further away than this has dodged the blow', 'distance', 0, 100, 1),
    'windup.base': t('Base wind-up', 'How long any creature rears back before its blow lands. Your window to dodge', 'seconds', 0.05, 2, 0.05),
    'windup.perSize': t('Extra wind-up by size', 'Seconds added per point of size, so big creatures are easier to dodge', 'seconds', 0, 0.1, 0.001),
    'push.base': t('Base throw', 'How far a small creature throws what it hits', 'distance', 0, 300, 5),
    'push.perSize': t('Extra throw by size', 'Distance added per point of size above 13', 'distance', 0, 40, 1),
    'hitstop.light': t('Pause on a light hit', 'The whole fight holds still this long', 'seconds', 0, 0.5, 0.01),
    'hitstop.heavy': t('Pause on a heavy hit', 'The whole fight holds still this long', 'seconds', 0, 0.5, 0.01),
    heavy: t('Counts as heavy from', 'Creatures this size or bigger look and land like a threat', 'size', 8, 60, 1),
  },
  'Computer player': {
    aiThink: t('Time between decisions', 'Lower makes the computer react faster', 'seconds', 0.05, 5, 0.05),
    aiSpells: t('Love of spells', 'How often it picks a useful spell over a creature. 0 is never, 1 is always', '', 0, 1, 0.05),
  },
}

// Creatures can't be free: with quick casting they'd pile up by the hundred and the game would crawl
export const CARD_SPECS: Record<Exclude<keyof CardDef, 'name' | 'icon' | 'trait'>, Spec> = {
  cost: t('Cost', 'Mana to summon one', 'mana', 1, 20, 1),
  hp: t('Health', 'Damage it can take', 'health', 1, 40, 1),
  armor: t('Armor', 'Each point blocks one whole hit, however hard', 'hits', 0, 10, 1),
  dmg: t('Damage', 'Health taken by each blow', 'health', 0, 30, 0.5),
  speed: t('Attack speed', 'Higher attacks more often', '', 0.5, 20, 0.5),
  walk: t('Walking speed', 'The arena is 540 long', 'per second', 4, 150, 1),
  size: t('Size', 'Bigger is easier to hit, winds up slower and throws further', 'radius', 8, 48, 1),
  arms: t('Targets per attack', 'How many enemies one blow can hit', 'enemies', 1, 12, 1),
}

type NumbersOf<T> = Exclude<{ [K in keyof T]: T[K] extends number ? K : never }[keyof T], undefined>
const SPELL_SPECS = {
  cost: t('Cost', 'Mana to cast it', 'mana', 0, 20, 1),
  cooldown: t('Cooldown', 'Time before it can be cast again', 'seconds', 0.5, 60, 0.5),
}
const lasts = t('Lasts', 'How long creatures keep the effect', 'seconds', 0.5, 60, 0.5)
const EFFECT_SPECS: { [E in SpellRule['effect']]: Record<NumbersOf<Extract<SpellRule, { effect: E }>>, Spec> } = {
  tough: { time: lasts, cut: t('Damage divided by', '2 means creatures take half', '', 1, 10, 0.5) },
  fast: { time: lasts, boost: t('Walking speed', 'Times faster than normal', 'times', 1, 5, 0.25) },
  frenzy: { time: lasts, boost: t('Attack speed', 'Times more often than normal', 'times', 1, 5, 0.25) },
  armor: { plates: t('Armor given', 'Added to every creature out, for good', 'hits', 1, 10, 1) },
  grow: {
    hp: t('Health gained', 'Added to the toughest creature out, for good', 'health', 0, 30, 1),
    dmg: t('Damage gained', 'Added to every blow it lands', 'health', 0, 10, 0.5),
    size: t('Size gained', 'Bigger throws further but winds up slower', 'radius', 0, 20, 1),
  },
  slow: { time: lasts, drag: t('Speed divided by', '2 means enemies walk half as fast', '', 1, 10, 0.5) },
  fear: { time: lasts },
  whirl: { time: lasts },
  quake: { time: lasts },
  meteor: { dmg: t('Damage', 'To every enemy creature it hits', 'health', 0, 20, 0.5), radius: t('Radius', 'How far around the target it hits', 'distance', 10, 300, 5) },
  boulder: {
    dmg: t('Damage', 'To every enemy creature in its way', 'health', 0, 20, 0.5),
    roll: t('Rolling speed', 'Slower gives enemies time to walk into it', 'per second', 30, 600, 10),
    size: t('Size', 'Wider catches more', 'radius', 10, 80, 1),
    push: t('Throw', 'How far it throws whatever survives', 'distance', 0, 400, 10),
  },
  bounty: { mana: t('Mana', 'How much appears, still to be collected', 'mana', 1, 10, 1) },
  steal: { mana: t('Mana', 'The most it can take', 'mana', 1, 10, 1) },
  decoy: {
    hp: t('Health', 'Damage it can take', 'health', 1, 40, 1),
    lure: t('Seen from', 'How far away it draws enemy creatures', 'distance', 20, 500, 5),
    time: t('Stands for', 'Before it falls over by itself', 'seconds', 1, 60, 1),
  },
}

const PASSIVE_SPECS: { [E in PassiveRule['effect']]: Record<NumbersOf<Extract<PassiveRule, { effect: E }>>, Spec> } = {
  grudge: { gain: t('Damage gained', 'Each time a creature survives being hurt', 'health', 0, 5, 0.5), top: t('Most it can gain', 'Per creature', 'health', 0, 20, 0.5) },
  blood: { bonus: t('Extra damage', 'To creatures that are already hurt', 'health', 0, 5, 0.5) },
  mend: { every: t('1 health back every', 'For each hurt creature', 'seconds', 0.5, 60, 0.5) },
  crumble: { hp: t('Health of what crawls out', 'When a creature dies', 'health', 1, 20, 1) },
}

const GATHER_SPECS: { [S in GatherDef['style']]: Record<NumbersOf<Extract<GatherDef, { style: S }>>, Spec> } = {
  fossil: {
    every: t('New fossil every', 'Lower means more mana', 'seconds', 1, 60, 0.5),
    max: t('Most fossils at once', 'No more appear until one is taken or trampled', 'fossils', 1, 12, 1),
    grow: t('Fossil grows every', 'Time to gain 1 more mana', 'seconds', 0.5, 60, 0.5),
    top: t('Fossil is worth up to', 'Fully grown', 'mana', 1, 10, 1),
  },
  school: {
    every: t('New school every', 'Lower means more mana', 'seconds', 2, 60, 0.5),
    size: t('Shards in a school', 'Worth 1 mana each', 'shards', 1, 12, 1),
    swim: t('School swimming speed', 'Faster schools are harder to catch', 'per second', 10, 300, 5),
  },
  crop: {
    every: t('New row every', 'Lower means more mana', 'seconds', 2, 60, 0.5),
    size: t('Crops in a row', 'Worth 1 mana each', 'crops', 1, 12, 1),
    ripe: t('Ripe after', "They can't be picked before", 'seconds', 0, 30, 0.5),
    keep: t('Wilt after', 'How long a ripe crop waits for you', 'seconds', 1, 60, 0.5),
  },
  ore: {
    every: t('New rock every', 'Lower means more mana', 'seconds', 1, 60, 0.5),
    max: t('Most rocks at once', 'No more appear until one is used up', 'rocks', 1, 12, 1),
    size: t('Mana in a rock', 'Chipped off one at a time', 'mana', 1, 12, 1),
    dig: t('Mining 1 mana takes', 'Standing at the rock', 'seconds', 0.1, 10, 0.1),
  },
}

const TRAIT_SPECS: { [E in TraitRule['effect']]: Record<NumbersOf<Extract<TraitRule, { effect: E }>>, Spec> } = {
  spikes: { dmg: t('Ability: damage back', 'To any creature that hurts it', 'health', 0, 10, 0.5) },
  feast: { heal: t('Ability: healing', 'Each time it kills', 'health', 0, 20, 1) },
  pack: { each: t('Ability: damage per friend', 'For each other one on its side', 'health', 0, 5, 0.5), top: t('Ability: most extra damage', 'However big the pack', 'health', 0, 10, 0.5) },
  loot: { mana: t('Ability: mana earned', 'Each time it hurts the enemy wizard', 'mana', 0, 10, 1) },
  forage: { every: t('Ability: 1 mana every', 'While it stays alive', 'seconds', 2, 120, 1) },
  fatten: {
    every: t('Ability: grows every', 'While it stays alive', 'seconds', 1, 60, 1),
    dmg: t('Ability: damage gained', 'Each time it grows', 'health', 0, 5, 0.5),
    times: t('Ability: times it can grow', 'Also 1 health each time', 'times', 0, 20, 1),
  },
  shell: { every: t('Ability: 1 armor back every', 'Never more than it came with', 'seconds', 1, 60, 1) },
  butt: { push: t('Ability: throw multiplied by', '2 throws twice as far', 'times', 1, 5, 0.25) },
}

// ---- Paths ----
/** A step through a list goes by name, not position */
const childKey = (o: any, k: string): string | number => (Array.isArray(o) ? o.findIndex((c) => c.name === k) : k)

export const getValue = (c: Config, path: string): number => path.split('.').reduce<any>((o, k) => o[childKey(o, k)], c)

function put(o: any, [k, ...rest]: string[], v: number): any {
  const key = childKey(o, k), copy = Array.isArray(o) ? [...o] : { ...o }
  copy[key] = rest.length ? put(o[key], rest, v) : v
  return copy
}

const entries = (specs: Record<string, Spec>, base: string, group: string, of?: string): Tunable[] =>
  Object.entries(specs).map(([k, s]) => ({ ...s, path: base + k, group, of, default: getValue(DEFAULT_CONFIG, base + k) }))

const wizardTunables = (w: WizardName): Tunable[] => {
  const { gather, passive, spells, cards } = DEFAULT_CONFIG.wizards[w], base = `wizards.${w}.`
  return [
    ...entries(GATHER_SPECS[gather.style], base + 'gather.', w),
    ...entries(PASSIVE_SPECS[passive.effect], base + 'passive.', w, passive.name),
    ...spells.flatMap((s) => entries({ ...SPELL_SPECS, ...EFFECT_SPECS[s.effect] }, `${base}spells.${s.name}.`, w, s.name)),
    ...cards.flatMap((c) => [
      ...entries(CARD_SPECS, `${base}cards.${c.name}.`, w, c.name),
      ...(c.trait ? entries(TRAIT_SPECS[c.trait.effect], `${base}cards.${c.name}.trait.`, w, c.name) : []),
    ]),
  ]
}

export const TUNABLES: Tunable[] = [...GROUPS.flatMap((g) => entries(GLOBALS[g], '', g)), ...WIZARDS.flatMap(wizardTunables)]
const BY_PATH = new Map(TUNABLES.map((x) => [x.path, x]))
export const tunable = (path: string) => BY_PATH.get(path)
export const inGroup = (group: string) => TUNABLES.filter((x) => x.group === group)
export const fullLabel = (x: Tunable) => (x.of ? `${x.of}: ${x.label.toLowerCase()}` : x.label)

// ---- Changing numbers ----
/** The nearest allowed value */
export const fit = ({ min, max, step }: Tunable, v: number) => Math.max(min, Math.min(max, +(Math.round(v / step) * step).toFixed(4)))

/** A new config with one number changed. Ignores anything that isn't a number, and keeps the rest in range */
export function setValue(c: Config, path: string, v: number): Config {
  const x = BY_PATH.get(path)
  return x && Number.isFinite(v) ? put(c, path.split('.'), fit(x, v)) : c
}

export const changesIn = (c: Config): Changes =>
  Object.fromEntries(TUNABLES.flatMap((x) => { const v = getValue(c, x.path); return v === x.default ? [] : [[x.path, v]] }))

export const withChanges = (changes: Changes): Config => Object.entries(changes).reduce((c, [path, v]) => setValue(c, path, v), DEFAULT_CONFIG)

/** Settings that are allowed but leave someone stuck */
export function warnings(c: Config): string[] {
  return WIZARDS.flatMap((w) => {
    const { cards, spells } = c.wizards[w]
    return [...cards, ...spells].filter((x) => x.cost > c.manaCap)
      .map((x) => `${x.name} costs ${x.cost} but wizards can only hold ${c.manaCap} mana, so it can never be cast. A computer ${w} that wants one will wait forever.`)
  })
}
