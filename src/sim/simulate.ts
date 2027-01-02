// Plays the computer against itself to see which wizard the numbers favour. No DOM, so it runs in a worker or a test
import { type Config, DEFAULT_CONFIG, WIZARDS, type WizardName } from './config'
import { createMatch, step } from './engine'
import { mulberry32 } from './rng'

const DT = 1 / 60
/** Seconds before a match is called a draw. Counted in steps, since the match clock stops while a blow holds the fight still */
export const TIME_CAP = 900
/** Creatures that can't kill each other pile up until every step crawls. Past this many it's a draw too */
const CROWD = 250

export interface CreatureTotals { summoned: number; damage: number; mana: number; kills: number }
/** Running totals */
export interface Tally {
  matches: number
  /** Matches with a winner that each wizard was in */
  decided: Record<WizardName, number>
  /** beat[a][b] is how often a beat b */
  beat: Record<WizardName, Record<WizardName, number>>
  wins: Record<WizardName, number>
  draws: number
  seconds: number
  creatures: Record<WizardName, Record<string, CreatureTotals>>
}

/** Every wizard against every other, from both seats */
const PAIRS = WIZARDS.flatMap((a) => WIZARDS.filter((b) => b !== a).map((b) => [a, b] as const))

const perWizard = <T,>(f: (w: WizardName) => T) => Object.fromEntries(WIZARDS.map((w) => [w, f(w)])) as Record<WizardName, T>

export const emptyTally = (): Tally => ({
  matches: 0, draws: 0, seconds: 0, wins: perWizard(() => 0), decided: perWizard(() => 0), beat: perWizard(() => perWizard(() => 0)),
  creatures: perWizard((w) => Object.fromEntries(DEFAULT_CONFIG.wizards[w].cards.map((c) => [c.name, { summoned: 0, damage: 0, mana: 0, kills: 0 }]))),
})

/** Plays match number `index` and adds it to the totals. Every pairing takes its turn, and both start with your starting mana */
export function playInto(tally: Tally, cfg: Config, seed: number, index: number) {
  const even = { ...cfg, startMana: { you: cfg.startMana.you, foe: cfg.startMana.you } }
  const m = createMatch(even, PAIRS[index % PAIRS.length][0], { rival: PAIRS[index % PAIRS.length][1], rng: mulberry32(seed + index * 7919), autoYou: true })
  for (let n = 0; !m.winner && m.units.length < CROWD && n < TIME_CAP / DT; n++) step(m, DT)
  tally.matches++
  tally.seconds += m.clock
  if (m.winner) {
    const won = m[m.winner].kind, lost = m[m.winner === 'you' ? 'foe' : 'you'].kind
    tally.wins[won]++
    tally.beat[won][lost]++
    tally.decided[won]++
    tally.decided[lost]++
  }
  else tally.draws++
  for (const seat of ['you', 'foe'] as const) {
    const { kind } = m[seat]
    for (const c of cfg.wizards[kind].cards) {
      const s = m.stats[seat].byCard[c.name], total = tally.creatures[kind][c.name]
      if (!s) continue
      total.summoned += s.summoned
      total.mana += s.summoned * c.cost
      total.damage += s.toWizard + s.toCreatures
      total.kills += s.kills
    }
  }
}

export function simulate(cfg: Config, matches: number, seed: number, onProgress?: (done: number) => void): Tally {
  const tally = emptyTally()
  for (let i = 0; i < matches; i++) {
    playInto(tally, cfg, seed, i)
    onProgress?.(i + 1)
  }
  return tally
}

/** 95% Wilson interval: the range the true win rate is likely to be in. Draws are left out */
export function winRate(t: Tally, w: WizardName): { rate: number; low: number; high: number } | null {
  const n = t.decided[w], z = 1.96
  if (!n) return null
  const p = t.wins[w] / n, mid = p + (z * z) / (2 * n), half = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n)), all = 1 + (z * z) / n
  return { rate: p, low: Math.max(0, (mid - half) / all), high: Math.min(1, (mid + half) / all) }
}
