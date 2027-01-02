// Matches kept in this browser. One list holds everyone's, each marked with whose it is, so moving matches
// into an account is a single write and two people on one computer never see each other's.
import { DEFAULT_CONFIG, WIZARDS, type Config } from '../sim/config'
import type { MatchStats, Sample, SideStats } from '../sim/types'
import type { MatchResult } from '../game/store'

export interface Entry {
  /** Account id, or null for matches played signed out */
  owner: string | null
  /** Not in the account yet: the whole match, or just its rating and note */
  pending?: 'match' | 'rating'
  match: MatchResult
}

const KEY = 'wizard-duel:matches'
export const NOTE_MAX = 500
/** Timelines are bulky, so only each person's newest matches keep theirs. Older ones lose the rest of their stats too, but always keep the result */
export const KEEP = { timeline: 30, stats: 300 }
const MAX_SAMPLES = 900

// ---- Reading what might be damaged ----
type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : 0)
const obj = (v: unknown): Json => (isObject(v) ? v : {})

const SIDE: Record<Exclude<keyof SideStats, 'byCard'>, 0> = {
  toWizard: 0, toCreatures: 0, hitsShielded: 0, hitsArmored: 0, misses: 0, kills: 0,
  manaSpent: 0, manaGathered: 0, manaTrickled: 0, shields: 0, blasts: 0, spells: 0,
}
const CARD = { summoned: 0, lost: 0, kills: 0, toWizard: 0, toCreatures: 0 }
/** Every number named in `shape`, 0 where missing */
const numbers = <T extends object>(shape: T, v: unknown) => Object.fromEntries(Object.keys(shape).map((k) => [k, num(obj(v)[k])])) as { [K in keyof T]: number }
const side = (v: unknown): SideStats => ({
  ...numbers(SIDE, v), byCard: Object.fromEntries(Object.entries(obj(obj(v).byCard)).map(([name, c]) => [name, numbers(CARD, c)])),
})

function timeline(v: unknown): Sample[] {
  const all = Array.isArray(v) ? v.filter(isObject) : [], at = { hp: 0, dealt: 0, mana: 0 }
  const every = Math.ceil(all.length / MAX_SAMPLES) || 1
  return all.filter((_, i) => i % every === 0 || i === all.length - 1).map((s) => ({ t: num(s.t), you: numbers(at, s.you), foe: numbers(at, s.foe) }))
}
const stats = (v: unknown): MatchStats => ({ you: side(obj(v).you), foe: side(obj(v).foe), timeline: timeline(obj(v).timeline) })

/** `v` with anything missing or of the wrong type taken from `shape`, so a config saved before a new setting existed still works */
function fill(shape: unknown, v: unknown): unknown {
  if (Array.isArray(shape)) return Array.isArray(v) && v.length ? v.map((x, i) => fill(shape[i] ?? shape[0], x)) : shape
  if (isObject(shape)) return isObject(v) ? { ...v, ...Object.fromEntries(Object.keys(shape).map((k) => [k, fill(shape[k], v[k])])) } : shape
  return typeof v === typeof shape ? v : shape
}

/** A safe match out of anything, or null when it can't be one. Also rounds and thins it for saving */
export function toMatch(v: unknown): MatchResult | null {
  if (!isObject(v)) return null
  const { id, playedAt, hero, rival, outcome, official, rating, note } = v, when = new Date(playedAt as string)
  if (typeof id !== 'string' || !id || typeof playedAt !== 'string' || isNaN(+when)) return null
  if (!WIZARDS.includes(hero as never) || !WIZARDS.includes(rival as never) || (outcome !== 'win' && outcome !== 'loss')) return null
  return {
    id, playedAt: when.toISOString(), hero: hero as MatchResult['hero'], rival: rival as MatchResult['rival'], outcome,
    duration: Math.max(0, num(v.duration)), stats: stats(v.stats), official: official === true,
    config: isObject(v.config) ? (fill(DEFAULT_CONFIG, v.config) as Config) : null,
    tweaks: Array.isArray(v.tweaks) ? v.tweaks.filter((t) => typeof t === 'string').slice(0, 20).map((t) => t.slice(0, 60)) : [],
    rating: rating === 1 || rating === -1 ? rating : null, note: typeof note === 'string' ? note.slice(0, NOTE_MAX) : '',
  }
}

/** False for old matches that only kept their result */
export const hasStats = ({ stats: s }: MatchResult) =>
  s.timeline.length > 0 || [s.you, s.foe].some((p) => p.toWizard > 0 || Object.keys(p.byCard).length > 0)

function toEntry(v: unknown): Entry | null {
  const match = isObject(v) ? toMatch(v.match) : null
  if (!match || !isObject(v)) return null
  const owner = typeof v.owner === 'string' ? v.owner : null
  return owner && (v.pending === 'match' || v.pending === 'rating') ? { owner, pending: v.pending, match } : { owner, match }
}

// ---- Saving, in less and less detail until it fits ----
const LEVELS = [
  { ...KEEP, waiting: 2 }, { timeline: 10, stats: 100, waiting: 2 }, { timeline: 3, stats: 50, waiting: 1 },
  { timeline: 0, stats: 10, waiting: 1 }, { timeline: 0, stats: 0, waiting: 0 },
]
function slim(entries: Entry[], level: (typeof LEVELS)[number]) {
  const seen = new Map<string | null, number>()
  return entries.map((e) => {
    const n = seen.get(e.owner) ?? 0
    seen.set(e.owner, n + 1)
    // Matches still to be uploaded hold on to their detail longest: there is no other copy
    const detail = Math.max(n < level.timeline ? 2 : n < level.stats ? 1 : 0, e.pending === 'match' ? level.waiting : 0)
    if (detail && hasStats(e.match)) return detail === 2 ? e : { ...e, match: { ...e.match, stats: { ...e.match.stats, timeline: [] } } }
    const { stats: _stats, config: _config, ...result } = e.match
    return { ...e, match: result }
  })
}

let cache: { raw: string | null; entries: Entry[] } = { raw: null, entries: [] }
/** The newest state when the browser won't save it */
let unsaved: Entry[] | null = null

function parse(raw: string | null): Entry[] {
  if (!raw) return []
  try {
    const list: unknown = JSON.parse(raw), ids = new Set<string>()
    return (Array.isArray(list) ? list : []).map(toEntry).filter((e): e is Entry => !!e && !ids.has(e.match.id) && !!ids.add(e.match.id))
  } catch { return [] }
}

export const shelf = {
  /** Newest first */
  read(): Entry[] {
    if (unsaved) return unsaved
    try {
      const raw = localStorage.getItem(KEY)
      if (raw !== cache.raw) cache = { raw, entries: parse(raw) }
      return cache.entries
    } catch { return [] }
  },
  /** Starts from what is saved right now, so another open tab's matches aren't overwritten */
  change(edit: (entries: Entry[]) => Entry[]) {
    const entries = edit(shelf.read()).sort((a, b) => b.match.playedAt.localeCompare(a.match.playedAt))
    unsaved = entries
    for (const level of LEVELS) {
      try {
        localStorage.setItem(KEY, JSON.stringify(slim(entries, level)))
        unsaved = null
        return
      } catch { /* full or blocked: try again with less */ }
    }
  },
  /** False when matches are only in memory and will be gone after a reload */
  get saved() { return !unsaved },
  KEY,
}

/** Small values, where losing one doesn't matter */
export const prefs = {
  get<T>(key: string): T | null { try { return JSON.parse(localStorage.getItem('wizard-duel:' + key) ?? 'null') } catch { return null } },
  set(key: string, v: unknown) {
    try { v === null ? localStorage.removeItem('wizard-duel:' + key) : localStorage.setItem('wizard-duel:' + key, JSON.stringify(v)) } catch { /* blocked */ }
  },
}
