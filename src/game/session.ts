// Owns the running match and the clock that drives it. The UI calls these; nothing else should step a match.
import { useSyncExternalStore } from 'react'
import { type Config, isDefault, type SpellDef, surpriseFor, type WizardName } from '../sim/config'
import { blast, canShield, clamp, createMatch, itemOf, order, pointless, step, whack } from '../sim/engine'
import { type Cheats, type Match, NO_CHEATS, type Order } from '../sim/types'
import { held } from './input'
import { type Button, type MatchResult, type Panel, useGame } from './store'

let match: Match | null = null
/** What has made this match unofficial so far, besides numbers that are still changed. Once in, it stays */
const tweaks = new Set<string>()
let official = true
/** Settings changed since the last audit */
let stale = true
/** The numbers as of the last audit, to notice them changing mid-match */
let played = ''
const frameListeners = new Set<() => void>()
const endListeners = new Set<(r: MatchResult) => void>()
const get = useGame.getState, set = useGame.setState

const CHEATS: Record<keyof Cheats, string> = { infiniteMana: 'Infinite mana', noCooldowns: 'No cooldowns', invincible: 'You were invincible', idleFoe: 'Idle rival' }
/** Notes down anything that isn't normal play. Runs when the match moves on, so a setting tried and undone while paused doesn't count */
function audit() {
  const { config, cheats, speed } = get(), now = JSON.stringify(config)
  if (played && now !== played) tweaks.add('Numbers changed mid-match')
  played = now
  stale = false
  if (speed !== 1) tweaks.add(`Game speed ${speed}×`)
  for (const k of Object.keys(CHEATS) as (keyof Cheats)[]) if (cheats[k]) tweaks.add(CHEATS[k])
  if (tweaks.size || !isDefault(config)) official = false
}
function edited(how: string) { tweaks.add(how); official = false }
const playing = () => (match && get().phase === 'playing' ? match : null)
const emit = () => frameListeners.forEach((f) => f())

/** crypto.randomUUID is missing on plain http, such as a phone on the same wifi as a dev server */
function newId(): string {
  if (crypto.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  return [...b].map((v) => v.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
}

function finish(m: Match) {
  const { config } = get()
  const result: MatchResult = {
    id: newId(), playedAt: new Date().toISOString(), hero: m.you.kind, rival: m.foe.kind,
    outcome: m.winner === 'you' ? 'win' : 'loss', duration: m.clock, stats: m.stats, official,
    config: isDefault(config) ? null : config, tweaks: [...tweaks], rating: null, note: '',
  }
  set({ phase: 'over', lastResult: result })
  endListeners.forEach((f) => f(result))
}

// ---- Answering every press, even when the answer is no ----
function refuse(m: Match, what: Button, why: string) {
  set({ pressed: { what, ok: false } })
  m.fx.losses = m.fx.losses.filter((l) => !l.no) // one at a time, however fast you press
  m.fx.losses.push({ x: clamp(m.you.x, 80, 280), y: m.you.y - 34, t: 1.1, text: why, col: '#ffd454', size: 15, no: true })
}

export const session = {
  get match() { return match },

  /** Faces whoever was picked on the title screen, or a surprise, unless told otherwise */
  start(hero: WizardName, rival: WizardName = get().rivalPick ?? surpriseFor(hero)) {
    const { config, cheats } = get()
    match = createMatch(config, hero, { cheats, rival })
    official = true
    tweaks.clear()
    played = ''
    audit()
    set({ phase: 'playing', panel: null, hero, rival, menu: 'creatures', lastResult: null })
    emit()
  },
  restart() { const { hero, rival } = get(); if (hero && rival) session.start(hero, rival) },
  switchSides() { const { hero, rival } = get(); if (hero && rival) session.start(rival, hero) },
  pause() { if (playing()) set({ phase: 'paused' }) },
  resume() { if (get().phase === 'paused') set({ phase: 'playing', panel: null }) },
  togglePause() { get().phase === 'paused' ? session.resume() : session.pause() },
  quit() { match = null; set({ phase: 'menu', panel: null, lastResult: null }); emit() },
  openPanel(panel: Panel) { session.pause(); set({ panel }) },
  closePanel() { set({ panel: null }) },

  order(what: Order) {
    const m = playing()
    if (!m) return
    const why = order(m, m.you, what)
    why ? refuse(m, what, why) : set({ pressed: { what, ok: true } })
  },
  /** Takes something back out of the line: the one at `i`, or the last */
  takeBack(i = -1) { const m = playing(); if (m) { m.you.queue.splice(i, 1); emit() } },
  /** Only answers the press. The shield itself goes by what is held, every step */
  shield() {
    const m = playing()
    if (!m) return
    const why = m.you.casting ? "Can't Shield while casting" : canShield(m, m.you) ? '' : 'No mana to Shield'
    why ? refuse(m, 'shield', why) : set({ pressed: { what: 'shield', ok: true } })
  },
  /** Swings at once, so a quick tap between two frames still counts. Holding carries on from there */
  whack() { const m = playing(); if (m && whack(m, m.you)) set({ pressed: { what: 'whack', ok: true } }) },
  blast() {
    const m = playing()
    if (m) blast(m, m.you) ? set({ pressed: { what: 'blast', ok: true } }) : refuse(m, 'blast', `Ready in ${Math.ceil(m.you.cd.blast)}s`)
  },

  /** Applies at once, even mid-match. Creatures already out keep their numbers */
  setConfig(config: Config) {
    set({ config })
    stale = true
    if (match) match.cfg = config
    emit()
  },
  setCheats(change: Partial<Cheats>) {
    const cheats = { ...get().cheats, ...change }
    set({ cheats }); if (match) match.cheats = cheats; stale = true
  },
  clearCheats() { session.setCheats(NO_CHEATS) },
  setSpeed(speed: number) { set({ speed }); stale = true },
  /** For dev tools that reach into the match directly, such as spawning a creature */
  tamper(change: (m: Match) => void) { if (match) { edited('Match edited by hand'); change(match); emit() } },
  /** Whether the match being played still counts towards the record */
  get official() { return official },
  /** Moves a paused match on by one frame */
  stepFrame() { if (match && get().phase === 'paused') { edited('Stepped frame by frame'); advance(match, 1 / 60); emit() } },

  onEnd(f: (r: MatchResult) => void) { endListeners.add(f); return () => void endListeners.delete(f) },
  onFrame(f: () => void) { frameListeners.add(f); return () => void frameListeners.delete(f) },
}

function advance(m: Match, dt: number) {
  if (stale && !m.winner) audit()
  const [first] = m.you.queue, { length } = m.you.queue, up = m.you.shield > 0, now = held()
  step(m, dt, now)
  if (up && now.shield && m.you.shield <= 0 && !m.you.casting && !m.winner) refuse(m, 'shield', 'Out of mana')
  // Its turn came, but it was a spell with nothing left to work on
  if (m.you.queue.length < length && !m.you.casting && !m.winner) refuse(m, first, pointless(m, m.you, itemOf(m.cfg, m.you.kind, first) as SpellDef) || 'Nothing to cast it on')
  if (m.winner && get().phase !== 'over') finish(m)
}

/**
 * Reads something off the running match every frame, and re-renders only when it changes.
 * Select a primitive (round it if it moves every frame): useMatch(m => Math.floor(m.you.mana), 0)
 */
export function useMatch<T extends string | number | boolean | null>(select: (m: Match) => T, fallback: T): T {
  return useSyncExternalStore(session.onFrame, () => (match ? select(match) : fallback))
}

let last = 0
function loop(t: number) {
  const real = Math.min(0.05, (t - last) / 1000), { phase, speed } = get()
  last = t
  requestAnimationFrame(loop) // first, so one error in a frame can't stop the game for good
  // Once it's over the match still steps, so the last effects play out
  if (match && (phase === 'playing' || phase === 'over')) {
    const total = real * speed, n = Math.ceil(total / 0.05) || 1
    for (let i = 0; i < n && match; i++) advance(match, total / n)
  }
  emit()
}

let running = false
export function startLoop() {
  if (running) return
  running = true
  requestAnimationFrame(loop)
  document.addEventListener('visibilitychange', () => document.hidden && session.pause())
}
