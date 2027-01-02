// Named versions of the numbers: saved on this device, copied as text, or carried in a link.
// Only differences from the defaults are kept, and nothing loaded is trusted: unknown names are dropped, values are kept in range
import { create } from 'zustand'
import { type Changes, changesIn, setValue, tunable, withChanges } from '../sim/tunables'
import { type Config, DEFAULT_CONFIG } from '../sim/config'
import { session } from './session'
import { useGame } from './store'

export interface Preset { name: string; changes: Changes }
/** Something loaded from outside, and how many entries in it made no sense */
export interface Loaded extends Preset { skipped: number }

/** Not balance suggestions. Each pushes one thing far enough to feel it in a single match */
export const EXTREMES: (Preset & { about: string })[] = [
  { name: 'Double speed fights', about: 'Creatures attack and wind up twice as fast', changes: { attackGap: 6, 'windup.base': 0.1, 'windup.perSize': 0.003 } },
  { name: 'Mana flood', about: 'A free mana every 2 seconds, and 10 to start', changes: { trickle: 2, 'startMana.you': 10, 'startMana.foe': 10 } },
  { name: 'Glass wizards', about: 'Wizards have 4 health, so the first big hit matters', changes: { wizardHp: 4 } },
]

const SAVED = 'wizard-duel:presets', LAST = 'wizard-duel:last-numbers'
const MAX_PRESETS = 100, MAX_TEXT = 50_000

// ---- Checking what comes in ----
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
// Control and text-direction characters could make a shared name misleading
const cleanName = (v: unknown) => (typeof v === 'string' ? v.replace(/[\p{C}]/gu, '').trim().slice(0, 40) : '')

export function cleanChanges(raw: unknown): { changes: Changes; skipped: number } {
  let config = DEFAULT_CONFIG, skipped = 0
  for (const [path, v] of isObject(raw) ? Object.entries(raw) : [])
    if (tunable(path) && typeof v === 'number' && Number.isFinite(v)) config = setValue(config, path, v)
    else skipped++
  return { changes: changesIn(config), skipped }
}

const parseJson = (text: string): unknown => { try { return JSON.parse(text) } catch { return null } }

// ---- Text and links ----
export const toJson = ({ name, changes }: Preset) => JSON.stringify({ wizardDuel: 1, name, changes }, null, 2)

/** Readable on purpose, such as #tune=Mana+flood&trickle=2 */
export const toHash = ({ name, changes }: Preset) => '#' + new URLSearchParams([['tune', name], ...Object.entries(changes).map(([k, v]) => [k, String(v)])])
export const toLink = (p: Preset) => location.origin + location.pathname + toHash(p)

export function fromHash(hash: string): Loaded | null {
  const params = new URLSearchParams(hash.slice(0, MAX_TEXT).replace(/^#/, '')), name = params.get('tune')
  if (name === null) return null // someone else's hash, such as a sign-in coming back
  params.delete('tune')
  const numbers = Object.fromEntries([...params].map(([k, v]) => [k, v.trim() ? Number(v) : NaN]))
  return { name: cleanName(name), ...cleanChanges(numbers) }
}

/** Takes either copied text or a share link */
export function fromText(text: string): Loaded | null {
  const at = text.indexOf('#tune=')
  if (at >= 0) return fromHash(text.slice(at).trim().split(/\s/)[0])
  const raw = text.length > MAX_TEXT ? null : parseJson(text)
  return isObject(raw) && isObject(raw.changes) ? { name: cleanName(raw.name), ...cleanChanges(raw.changes) } : null
}

export function cleanPresets(raw: unknown): Preset[] {
  const seen = new Map<string, Preset>()
  for (const p of Array.isArray(raw) ? raw.slice(0, MAX_PRESETS) : []) {
    const name = isObject(p) ? cleanName(p.name) : ''
    if (name) seen.set(name, { name, changes: cleanChanges((p as Record<string, unknown>).changes).changes })
  }
  return [...seen.values()]
}

// ---- Storage. Private windows can refuse it, in which case nothing outlives the tab ----
const read = (key: string) => { try { return parseJson(localStorage.getItem(key) ?? 'null') } catch { return null } }
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); return true } catch { return false } }

/** Shown to whoever opens a share link, so they know the game isn't the normal one */
export interface Notice { name: string; count: number; skipped: number }
/** What a load or reset replaced. Only good while `after` is still the config in use */
export interface Undo { before: Changes; after: Config }

export const usePresets = create<{ saved: Preset[]; notice: Notice | null; undo: Undo | null }>(() => ({ saved: [], notice: null, undo: null }))

/** What's saved right now, which another tab may have added to */
const current = () => cleanPresets(read(SAVED) ?? usePresets.getState().saved)
const setSaved = (saved: Preset[]) => { usePresets.setState({ saved }); return write(SAVED, saved) }

function put(rawName: string, changes: Changes) {
  const name = cleanName(rawName), others = current().filter((p) => p.name !== name)
  if (!name || others.length >= MAX_PRESETS) return false
  return setSaved([...others, { name, changes }])
}

export const presets = {
  /** Swaps in a whole set of numbers, {} being the normal game. What was there can be brought back with undo */
  apply(changes: Changes) {
    const before = changesIn(useGame.getState().config), after = withChanges(changes)
    session.setConfig(after)
    usePresets.setState({ undo: JSON.stringify(before) === JSON.stringify(changesIn(after)) ? null : { before, after } })
  },
  undo() { const { undo } = usePresets.getState(); if (undo) presets.apply(undo.before) },
  /** Saves the numbers in use now, replacing any preset of the same name. False if it couldn't be kept */
  save(rawName: string) {
    return put(rawName, changesIn(useGame.getState().config))
  },
  remove(name: string) { setSaved(current().filter((p) => p.name !== name)) },
  dismiss() { usePresets.setState({ notice: null }) },
}

function openLink() {
  const shared = fromHash(location.hash)
  if (!shared) return false
  const { name, changes, skipped } = shared
  // Numbers somebody was working on shouldn't vanish because a friend sent a link
  const mine = changesIn(useGame.getState().config), same = (c: Changes) => JSON.stringify(c) === JSON.stringify(mine)
  if (Object.keys(mine).length && !same(changes) && !current().some((p) => same(p.changes))) put(`Mine before ${name || 'a shared link'}`, mine)
  session.pause() // so the message is seen if a match is running
  presets.apply(changes)
  usePresets.setState({ notice: { name, skipped, count: Object.keys(changes).length } })
  // The numbers are remembered from here on, so a reload shouldn't bring the link's back over later changes
  history.replaceState(history.state, '', location.pathname + location.search)
  return true
}

let ready = false
/** Call once at startup: brings back the numbers from last time, then applies a share link if this is one */
export function initPresets() {
  if (ready) return
  ready = true
  usePresets.setState({ saved: cleanPresets(read(SAVED)) })
  session.setConfig(withChanges(cleanChanges(read(LAST)).changes)) // the menu says so when these aren't the normal ones
  useGame.subscribe((s, old) => { if (s.config !== old.config) write(LAST, changesIn(s.config)) })
  openLink()
  addEventListener('hashchange', openLink)
  addEventListener('storage', (e) => { if (e.key === SAVED) usePresets.setState({ saved: cleanPresets(read(SAVED)) }) })
}
