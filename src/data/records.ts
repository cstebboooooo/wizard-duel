// Match history, win/loss record and sign-in. Everything works signed out (saved on this device).
// Without a backend, signing in means a profile on this device (profiles.ts) and nothing is ever uploaded.
// Matches are always saved here first and uploaded afterwards, so a bad connection never loses one.
import { create } from 'zustand'
import type { WizardName } from '../sim/config'
import { type MatchResult, useGame } from '../game/store'
import { session } from '../game/session'
import { configured, connect, dropSession, googleEnabled, hasSession, type Remote, RemoteError, returned } from './remote'
import { profiles } from './profiles'
import { type Entry, hasStats, NOTE_MAX, prefs, shelf, toMatch } from './shelf'

export { hasStats, NOTE_MAX } from './shelf'
export const NAME_MAX = 24

export interface Account { id: string; name: string; email: string | null }
export interface Tally { wins: number; losses: number }

interface RecordsState {
  /** False when no backend is configured: accounts are profiles on this device and nothing leaves it */
  online: boolean
  account: Account | null
  /** Newest first, official and unofficial alike. Old ones keep only their result: check hasStats() before showing more */
  matches: MatchResult[]
  status: 'idle' | 'loading' | 'error'
  error: string | null
  /** Matches and ratings not uploaded yet */
  waiting: number
  /** Matches played signed out on this device that the player hasn't yet said are theirs or not */
  found: number
  /** False when the browser refuses to save, so matches will be gone after a reload */
  saved: boolean
  google: boolean
}

export const useRecords = create<RecordsState>(() => ({
  online: configured, account: null, matches: [], status: 'idle', error: null, waiting: 0, found: 0, saved: true, google: googleEnabled,
}))
const get = useRecords.getState, set = useRecords.setState

/** Counts official matches only */
export function tally(matches: MatchResult[], hero?: WizardName): Tally {
  const counted = matches.filter((m) => m.official && (!hero || m.hero === hero)), wins = counted.filter((m) => m.outcome === 'win').length
  return { wins, losses: counted.length - wins }
}

// ---- What is saved on this device ----
/** When each account last said the signed-out matches here aren't theirs */
const LEFT = 'left'
const isFound = (e: Entry, account: string) => !e.owner && e.match.playedAt > (prefs.get<Record<string, string>>(LEFT)?.[account] ?? '')

function show() {
  const owner = get().account?.id ?? null, all = shelf.read(), mine = all.filter((e) => e.owner === owner)
  set({
    matches: mine.map((e) => e.match), waiting: mine.filter((e) => e.pending).length,
    found: owner ? all.filter((e) => isFound(e, owner)).length : 0, saved: shelf.saved,
  })
}
function change(edit: (entries: Entry[]) => Entry[]) { shelf.change(edit); show() }

/** Someone's match, marked for uploading if there's anywhere to upload it */
const owned = (owner: string | null, match: MatchResult): Entry => (owner && configured ? { owner, pending: 'match', match } : { owner, match })

function add(result: MatchResult) {
  const match = toMatch(result), owner = get().account?.id ?? null
  if (!match) return
  change((all) => (all.some((e) => e.match.id === match.id) ? all : [owned(owner, match), ...all]))
  void sync()
}

// ---- Signing in ----
function setAccount(account: Account | null) {
  prefs.set('account', account)
  set({ account })
  show()
}

/** This page was opened by a sign-in link, and we haven't heard yet whether it worked */
let arriving = false
let remote: Promise<Remote> | null = null, client: Remote | null = null
const open = () => (remote ??= connect((person) => {
  if (person === 'unreachable') {
    if (get().account) void sync()
    else set({ status: 'error', error: 'Can’t reach the server.' })
  } else if (!person) {
    clearTimeout(timer)
    setAccount(null)
    set(arriving ? { status: 'error', error: 'Sign-in didn’t work. Try again.' } : { status: 'idle', error: null })
    arriving = false
  } else {
    arriving = false
    if (get().account?.id !== person.id) { setAccount(person); pulled = null }
    // Supabase warns against calling it from inside this callback
    setTimeout(sync)
  }
}).then((r) => (client = r), (e) => { remote = null; throw e }))

// ---- Keeping the account up to date ----
const RETRY = { first: 5_000, most: 300_000 }, BATCH = 25
let busy = false, again = false, pulled: string | null = null, wait = RETRY.first
let timer: ReturnType<typeof setTimeout> | undefined

function message(e: unknown) {
  if (e instanceof RemoteError) return e.message
  console.error(e)
  return 'Can’t reach the server.'
}

async function sync() {
  const owner = get().account?.id
  if (!owner || !configured) return
  if (busy) { again = true; return }
  if (pulled === owner && !get().waiting) return set({ status: 'idle', error: null })
  busy = true
  clearTimeout(timer)
  const report = (s: Partial<RecordsState>) => { if (get().account?.id === owner) set(s) }
  report({ status: 'loading', error: null })
  try {
    const r = await open()
    const refused = await push(r, owner)
    if (pulled !== owner) await pull(r, owner)
    wait = RETRY.first
    report(refused ? { status: 'error', error: 'Some matches couldn’t be added to your account: ' + refused.message } : { status: 'idle' })
  } catch (e) {
    report({ status: 'error', error: message(e) })
    timer = setTimeout(sync, wait)
    wait = Math.min(wait * 2, RETRY.most)
  } finally {
    busy = false
    if (again) { again = false; void sync() }
  }
}

const pendingOf = (owner: string, kind: Entry['pending']) => shelf.read().filter((e) => e.owner === owner && e.pending === kind).map((e) => e.match)

/** Marks matches as uploaded. One rated meanwhile still has its rating to send */
function sent(matches: MatchResult[]) {
  const was = new Map(matches.map((m) => [m.id, m]))
  change((all) => all.map((e) => {
    const m = was.get(e.match.id)
    if (!m) return e
    return m.rating === e.match.rating && m.note === e.match.note ? { owner: e.owner, match: e.match } : { ...e, pending: 'rating' }
  }))
}

/** Returns why some were refused, if any were. Those stay here and the rest still go through */
async function push(r: Remote, owner: string): Promise<RemoteError | null> {
  let refused: RemoteError | null = null
  const send = async (matches: MatchResult[], how: (m: MatchResult[]) => Promise<void>): Promise<void> => {
    try { await how(matches) } catch (e) {
      if (!(e instanceof RemoteError && e.refused)) throw e
      if (matches.length === 1) { refused = e; return }
      const half = matches.length >> 1
      await send(matches.slice(0, half), how)
      return send(matches.slice(half), how)
    }
    sent(matches)
  }
  const fresh = pendingOf(owner, 'match')
  for (let i = 0; i < fresh.length; i += BATCH) await send(fresh.slice(i, i + BATCH), (m) => r.push(owner, m))
  for (const m of pendingOf(owner, 'rating')) await send([m], () => r.rate(owner, m))
  return refused
}

async function pull(r: Remote, owner: string) {
  const name = await r.name(owner), account = get().account
  if (name && account?.id === owner) setAccount({ ...account, name })
  const here = new Map(shelf.read().filter((e) => e.owner === owner).map((e) => [e.match.id, e.match]))
  const theirs = await r.pull(owner, (id, detail) => {
    const m = here.get(id)
    return !!m && (detail === 'stats' ? hasStats(m) : m.stats.timeline.length > 0)
  })
  if (get().account?.id !== owner) return
  change((all) => {
    const local = new Map(all.map((e) => [e.match.id, e]))
    for (const match of theirs) {
      const e = local.get(match.id)
      if (e?.pending) continue
      const richer = e && (e.match.stats.timeline.length > match.stats.timeline.length || !hasStats(match)) ? e.match : match
      local.set(match.id, { owner, match: { ...match, stats: richer.stats, config: richer.config } })
    }
    return [...local.values()]
  })
  pulled = owner
}

let started = false
export const records = {
  /** Call once at startup: loads saved matches, restores sign-in, and records every match that ends */
  init() {
    if (started) return
    started = true
    session.onEnd(add)
    const known = prefs.get<Account>('account')
    const last = configured ? (hasSession() ? known : null) : typeof known?.id === 'string' ? profiles.find(known.id) : null
    if (typeof last?.id === 'string' && typeof last.name === 'string') set({ account: last })
    show()
    addEventListener('storage', (e) => { if (e.key === shelf.KEY) show() })
    if (!configured) return
    addEventListener('online', () => void sync())
    const back = returned()
    if (back.error) set({ status: 'error', error: back.error })
    if (back.error || back.signedIn) session.openPanel('account')
    if (!back.signedIn && !hasSession()) return
    arriving = back.signedIn
    set({ status: 'loading' })
    open().catch((e) => {
      set({ status: 'error', error: message(e) })
      // Signed in, but the library didn't load: sync() keeps trying
      void sync()
    })
  },

  async rate(id: string, rating: MatchResult['rating'], text: string) {
    const said = { rating, note: text.slice(0, NOTE_MAX) }
    change((all) => all.map((e) => (e.match.id !== id ? e : { ...e, ...(e.owner && configured && { pending: e.pending ?? 'rating' }), match: { ...e.match, ...said } })))
    const { lastResult } = useGame.getState()
    if (lastResult?.id === id) useGame.setState({ lastResult: { ...lastResult, ...said } })
    void sync()
  },

  /** Emails a sign-in link. Throws an Error whose message can be shown as is, like the rest of these */
  async signIn(email: string) { await reach((r) => r.emailLink(email.trim())) },
  /** Profiles on this device, for when there's no backend */
  async createProfile(name: string, password: string) { setAccount(await profiles.create(name.slice(0, NAME_MAX), password)) },
  async openProfile(name: string, password: string) { setAccount(await profiles.open(name, password)) },
  async signInWithGoogle() { await reach((r) => r.google()) },
  async signOut() {
    const owner = get().account?.id
    clearTimeout(timer)
    pulled = null
    setAccount(null)
    set({ status: 'idle', error: null })
    // A profile's matches have no other copy, so they stay for next time
    if (!configured) return
    // Leaves nothing of theirs behind for the next person, except what isn't uploaded yet
    change((all) => all.filter((e) => e.owner !== owner || e.pending))
    try { await client?.signOut() } catch { /* offline: signed out here all the same */ }
    dropSession()
  },
  async rename(name: string) {
    const { account } = get(), to = name.trim().slice(0, NAME_MAX)
    if (!account || !to) return
    if (configured) await reach((r) => r.rename(account.id, to))
    else profiles.rename(account.id, to)
    if (get().account?.id === account.id) setAccount({ ...account, name: to })
  },

  /** Moves the matches played signed out on this device into the account */
  takeFound() {
    const owner = get().account?.id
    if (!owner) return
    change((all) => all.map((e) => (isFound(e, owner) ? owned(owner, e.match) : e)))
    void sync()
  },
  /** They're someone else's. Doesn't ask this account about them again */
  leaveFound() {
    const owner = get().account?.id
    if (!owner) return
    prefs.set(LEFT, { ...prefs.get<Record<string, string>>(LEFT), [owner]: new Date().toISOString() })
    show()
  },
  retry() { void sync() },
}

async function reach(ask: (r: Remote) => Promise<void>) {
  try { await ask(await open()) } catch (e) { throw new Error(message(e)) }
}
