import { beforeEach, expect, test, vi } from 'vitest'
import type { MatchResult } from '../src/game/store'
import type { Person } from '../src/data/remote'
import { DEFAULT_CONFIG } from '../src/sim/config'

const KEY = 'wizard-duel:matches', ana = { id: 'ana', name: 'Ana', email: 'ana@example.com' }, bo = { id: 'bo', name: 'Bo', email: null }

/** Stands in for the browser, kept across page loads */
let disk: Map<string, string>, room: number
/** Stands in for the server */
let rows: Map<string, { owner: string; match: MatchResult }>, network: boolean, refuse: string | null, signedIn: Person | null

const side = (hp: number) => ({ toWizard: hp, toCreatures: 1, hitsShielded: 0, hitsArmored: 0, misses: 0, kills: 0, manaSpent: 3, manaGathered: 0, manaTrickled: 0, shields: 0, blasts: 0, spells: 0, byCard: { Fish: { summoned: 1, lost: 0, kills: 0, toWizard: hp, toCreatures: 1 } } })
const sample = (t: number) => ({ t, you: { hp: 15, dealt: t / 3, mana: 1 }, foe: { hp: 15, dealt: 0, mana: 1 } })
let clock = 0
const play = (over: Partial<MatchResult> = {}): MatchResult => ({
  id: crypto.randomUUID(), playedAt: new Date(Date.UTC(2026, 0, 1) + ++clock * 60_000).toISOString(), hero: 'Shark', rival: 'Dinosaur', outcome: 'win',
  duration: 60, stats: { you: side(15), foe: side(4), timeline: [0, 1, 2].map(sample) }, official: true, config: null, tweaks: [], rating: null, note: '', ...over,
})

/** Opens the game afresh, as a page load would */
async function load({ online = true } = {}) {
  vi.resetModules()
  const ended = new Set<(m: MatchResult) => void>()
  let tell: (p: Person | null) => void = () => {}
  class RemoteError extends Error { constructor(message: string, readonly refused = false) { super(message) } }
  const reach = (owner: string) => {
    if (!network) throw new RemoteError('Can’t reach the server.')
    if (signedIn?.id !== owner) throw new Error(`sent as ${signedIn?.id}, not ${owner}`)
  }
  vi.doMock('../src/game/session', () => ({ session: { onEnd: (f: (m: MatchResult) => void) => ended.add(f), openPanel() {} } }))
  const push = vi.fn(async (owner: string, matches: MatchResult[]) => {
    reach(owner)
    if (matches.some((m) => m.id === refuse)) throw new RemoteError('violates check constraint', true)
    for (const match of matches) rows.set(match.id, { owner, match })
  })
  vi.doMock('../src/data/remote', () => ({
    configured: online, googleEnabled: false, RemoteError, hasSession: () => !!signedIn, dropSession: () => { signedIn = null }, returned: () => ({ signedIn: false, error: null }),
    connect: async (onPerson: typeof tell) => {
      tell = onPerson
      setTimeout(() => tell(signedIn))
      return {
        push, emailLink: async () => {}, google: async () => {}, signOut: async () => { signedIn = null; tell(null) },
        name: async (owner: string) => { reach(owner); return null }, rename: async (owner: string) => reach(owner),
        rate: async (owner: string, m: MatchResult) => { reach(owner); Object.assign(rows.get(m.id)!.match, { rating: m.rating, note: m.note }) },
        pull: async (owner: string) => { reach(owner); return [...rows.values()].filter((r) => r.owner === owner).map((r) => r.match) },
      }
    },
  }))
  const { records, useRecords, tally, hasStats } = await import('../src/data/records')
  records.init()
  await settle()
  return {
    records, tally, hasStats, push, get state() { return useRecords.getState() },
    async end(m: MatchResult) { ended.forEach((f) => f(m)); await settle() },
    async signIn(p: Person) { signedIn = p; await records.signIn('x@example.com'); tell(p); await settle() },
    async signOut() { await records.signOut(); await settle() },
  }
}
const settle = () => vi.advanceTimersByTimeAsync(10)
const ids = (ms: MatchResult[]) => ms.map((m) => m.id)

beforeEach(() => {
  vi.useFakeTimers()
  disk = new Map(); room = Infinity; rows = new Map(); network = true; refuse = null; signedIn = null
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => disk.get(k) ?? null, removeItem: (k: string) => void disk.delete(k),
    setItem: (k: string, v: string) => { if (v.length > room) throw new DOMException('full', 'QuotaExceededError'); disk.set(k, v) },
  })
  vi.stubGlobal('addEventListener', () => {})
})

test('records each finished match once and keeps it, newest first', async () => {
  const game = await load({ online: false }), a = play(), b = play({ outcome: 'loss' })
  game.records.init()
  await game.end(a); await game.end(b); await game.end(b)
  expect(game.state).toMatchObject({ online: false, account: null, waiting: 0 })
  expect(ids(game.state.matches)).toEqual([b.id, a.id])
  const later = await load({ online: false })
  expect(ids(later.state.matches)).toEqual([b.id, a.id])
  expect(later.state.matches[1].stats.you).toEqual(a.stats.you)
  await later.records.rate(a.id, 1, 'so close')
  expect((await load()).state.matches[1]).toMatchObject({ rating: 1, note: 'so close' })
})

test('counts official matches only', async () => {
  const { tally } = await load(), all = [play(), play({ outcome: 'loss' }), play({ official: false }), play({ hero: 'Dinosaur', rival: 'Shark' })]
  expect(tally(all)).toEqual({ wins: 2, losses: 1 })
  expect(tally(all, 'Shark')).toEqual({ wins: 1, losses: 1 })
})

test('survives damaged storage and keeps what is still good', async () => {
  for (const junk of ['{not json', 'null', '"x"', '{"a":1}', '[null, 3, {"match": {}}]']) {
    disk.set(KEY, junk)
    expect((await load()).state.matches).toEqual([])
  }
  const good = play(), { trickle: _, ...oldConfig } = DEFAULT_CONFIG
  disk.set(KEY, JSON.stringify([
    { owner: null, match: { ...good, stats: { you: { toWizard: 'lots' }, timeline: [null, 7] }, rating: 9, note: 5, config: oldConfig } },
    { owner: null, match: { ...play(), hero: 'Goose' } }, { owner: null, match: { ...play(), playedAt: 'yesterday' } }, { owner: null, match: good },
  ]))
  const game = await load()
  expect(ids(game.state.matches)).toEqual([good.id])
  expect(game.state.matches[0]).toMatchObject({ rating: null, note: '', config: DEFAULT_CONFIG, stats: { you: { toWizard: 0, byCard: {} }, timeline: [] } })
})

test('drops old detail but never a result', async () => {
  disk.set(KEY, JSON.stringify(Array.from({ length: 400 }, () => ({ owner: null, match: play() }))))
  const game = await load()
  await game.end(play({ outcome: 'loss' }))
  const { matches } = (await load()).state
  expect(game.tally(matches)).toEqual({ wins: 400, losses: 1 })
  expect(matches.filter((m) => m.stats.timeline.length)).toHaveLength(30)
  expect(matches.filter(game.hasStats)).toHaveLength(300)
})

test('full storage costs detail first, and is reported only when nothing fits', async () => {
  const game = await load()
  for (let i = 0; i < 20; i++) await game.end(play())
  room = 9_000
  await game.end(play())
  expect(game.state.saved).toBe(true)
  expect((await load()).state.matches).toHaveLength(21)
  room = 10
  const stuck = await load()
  await stuck.end(play())
  expect(stuck.state.saved).toBe(false)
  expect(stuck.state.matches).toHaveLength(22)
  room = Infinity
  await stuck.end(play())
  expect(stuck.state.saved).toBe(true)
  expect((await load()).state.matches).toHaveLength(23)
})

test('offers signed-out matches once, and adds them without duplicates', async () => {
  const game = await load(), a = play(), b = play()
  await game.end(a); await game.end(b)
  await game.signIn(ana)
  expect(game.state).toMatchObject({ account: ana, found: 2, matches: [] })
  expect(rows.size).toBe(0)
  game.records.takeFound(); game.records.takeFound()
  await settle()
  expect(ids(game.state.matches)).toEqual([b.id, a.id])
  expect(game.state).toMatchObject({ found: 0, waiting: 0, status: 'idle' })
  const again = await load()
  expect(ids(again.state.matches)).toEqual([b.id, a.id])
  expect([...rows.values()].map((r) => r.owner)).toEqual(['ana', 'ana'])
  await again.signOut()
  expect(again.state.matches).toEqual([])
})

test('keeps matches through a lost connection and uploads them later', async () => {
  signedIn = ana
  const game = await load(), a = play()
  network = false
  await game.end(a)
  expect(game.state).toMatchObject({ status: 'error', waiting: 1 })
  expect(ids(game.state.matches)).toEqual([a.id])
  await game.records.rate(a.id, -1, 'laggy')
  // Still waiting after a reload
  const later = await load()
  expect(later.state).toMatchObject({ account: ana, waiting: 1 })
  await vi.advanceTimersByTimeAsync(20_000)
  network = true
  await vi.advanceTimersByTimeAsync(60_000)
  expect(later.state).toMatchObject({ status: 'idle', waiting: 0 })
  expect(rows.get(a.id)!.match).toMatchObject({ rating: -1, note: 'laggy' })
  const tries = later.push.mock.calls.length
  await vi.advanceTimersByTimeAsync(3_600_000)
  expect(later.push).toHaveBeenCalledTimes(tries)
})

test('one refused match does not hold up the others', async () => {
  const game = await load(), all = Array.from({ length: 30 }, () => play())
  for (const m of all) await game.end(m)
  refuse = all[7].id
  await game.signIn(ana)
  game.records.takeFound()
  await settle()
  expect(rows.size).toBe(29)
  expect(game.state).toMatchObject({ status: 'error', waiting: 1 })
  expect(game.state.matches).toHaveLength(30)
})

test('two people on one device stay apart', async () => {
  const game = await load(), signedOut = play(), anas = play(), stuck = play(), bos = play()
  await game.end(signedOut)
  await game.signIn(ana)
  game.records.leaveFound()
  expect(game.state.found).toBe(0)
  await game.end(anas)
  network = false
  await game.end(stuck)
  await game.signOut()
  expect(ids(game.state.matches)).toEqual([signedOut.id])
  // What ana already uploaded is gone from this computer, what they couldn't upload is not
  expect(disk.get(KEY)).not.toContain(anas.id)
  expect(disk.get(KEY)).toContain(stuck.id)

  network = true
  await game.signIn(bo)
  expect(game.state).toMatchObject({ account: bo, matches: [], waiting: 0, found: 1 })
  await game.end(bos)
  expect(ids(game.state.matches)).toEqual([bos.id])
  expect(rows.has(stuck.id)).toBe(false)
  await game.signOut()

  await game.signIn(ana)
  expect(ids(game.state.matches)).toEqual([stuck.id, anas.id])
  expect(game.state.found).toBe(0)
  expect([...rows.values()].filter((r) => r.owner === 'bo').map((r) => r.match.id)).toEqual([bos.id])
})

const profile = async () => { const g = await load({ online: false }); await g.records.createProfile(' Max ', 'hunter2'); return g }

test('a device profile keeps its matches through signing out, and never uploads', async () => {
  let g = await profile()
  const m = play()
  await g.end(m)
  await g.records.rate(m.id, 1, 'fun')
  expect(g.state).toMatchObject({ account: { name: 'Max' }, waiting: 0, status: 'idle' })
  await g.signOut()
  expect(g.state.account).toBeNull()
  expect(g.state.matches).toEqual([])
  await g.records.openProfile('max', 'hunter2')
  expect(ids(g.state.matches)).toEqual([m.id])
  g = await load({ online: false })
  expect(g.state.account?.name).toBe('Max')
  expect(g.state.matches[0]).toMatchObject({ id: m.id, rating: 1, note: 'fun' })
  expect(g.push).not.toHaveBeenCalled()
})

test('profiles refuse wrong passwords, unknown names and taken names, and never save the password', async () => {
  const g = await profile()
  await g.signOut()
  await expect(g.records.openProfile('Max', 'nope')).rejects.toThrow('Wrong password')
  await expect(g.records.openProfile('Zoe', 'hunter2')).rejects.toThrow('no profile')
  await expect(g.records.createProfile('MAX', 'x')).rejects.toThrow('already used')
  await expect(g.records.createProfile('  ', 'x')).rejects.toThrow('Pick a username')
  expect(g.state.account).toBeNull()
  expect([...disk.values()].join()).not.toContain('hunter2')
  await g.records.createProfile('Zoe', 'hunter2')
  await expect(g.records.rename('max')).rejects.toThrow('already used')
  await g.records.rename('Zoë')
  expect(g.state.account?.name).toBe('Zoë')
})

test('two profiles on one device stay apart, and matches played signed out can be claimed', async () => {
  const g = await load({ online: false }), early = play(), later = play()
  await g.end(early)
  await g.records.createProfile('Max', 'a')
  expect(g.state.found).toBe(1)
  g.records.takeFound()
  expect(g.state).toMatchObject({ found: 0, waiting: 0 })
  await g.end(later)
  await g.signOut()
  await g.records.createProfile('Zoe', 'b')
  expect(g.state).toMatchObject({ matches: [], found: 0 })
  await g.signOut()
  await g.records.openProfile('Max', 'a')
  expect(ids(g.state.matches)).toEqual([later.id, early.id])
})
