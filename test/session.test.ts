import { beforeEach, expect, test, vi } from 'vitest'
import { DEFAULT_CONFIG } from '../src/sim/config'
import { setValue } from '../src/sim/tunables'

let tick: (t: number) => void, now = 0
async function load() {
  vi.resetModules()
  vi.stubGlobal('document', { hidden: false, addEventListener() {} })
  vi.stubGlobal('requestAnimationFrame', (f: typeof tick) => { tick = f })
  const { session, startLoop } = await import('../src/game/session'), { useGame } = await import('../src/game/store')
  startLoop()
  const frames = (n: number) => { for (let i = 0; i < n; i++) tick((now += 16)) }
  const win = () => { session.match!.foe.hp = 0; frames(2); return useGame.getState().lastResult! }
  session.start('Shark')
  frames(5)
  return { session, useGame, frames, win }
}
beforeEach(() => { vi.unstubAllGlobals() })

test('a normal match counts, and is reported once', async () => {
  const { session, win, frames } = await load(), heard: string[] = []
  session.onEnd((r) => heard.push(r.id))
  const r = win()
  frames(20)
  expect(r).toMatchObject({ official: true, outcome: 'win', config: null, tweaks: [] })
  expect(heard).toEqual([r.id])
})

test('a match ends without crypto.randomUUID, as on plain http', async () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  const real = globalThis.crypto
  const { win } = await load()
  vi.stubGlobal('crypto', real)
  expect(win().id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})

test('retyping a number, or trying a setting while paused and undoing it, still counts', async () => {
  const { session, frames, win } = await load()
  session.setConfig(setValue(DEFAULT_CONFIG, 'trickle', DEFAULT_CONFIG.trickle))
  frames(3)
  session.pause()
  session.setSpeed(2); session.setCheats({ invincible: true }); frames(3); session.setSpeed(1); session.clearCheats()
  session.resume()
  frames(3)
  expect(win()).toMatchObject({ official: true, tweaks: [] })
})

test('anything actually played with is remembered, even once it is back to normal', async () => {
  const { session, frames, win } = await load()
  session.setSpeed(2); frames(2); session.setSpeed(1)
  session.setCheats({ infiniteMana: true }); frames(2); session.clearCheats()
  session.setConfig(setValue(DEFAULT_CONFIG, 'trickle', 3)); frames(2); session.setConfig(DEFAULT_CONFIG)
  frames(2)
  const r = win()
  expect(r).toMatchObject({ official: false, config: null })
  expect(r.tweaks.sort()).toEqual(['Game speed 2×', 'Infinite mana', 'Numbers changed mid-match'])
  session.restart(); frames(2)
  expect(win().official).toBe(true)
})

test('you can pick your rival, or be surprised by someone else', async () => {
  const { session, useGame } = await load()
  expect(session.match!.foe.kind).not.toBe('Shark')
  useGame.setState({ rivalPick: 'Farmer' })
  session.start('Boulder Boy')
  expect([session.match!.you.kind, session.match!.foe.kind]).toEqual(['Boulder Boy', 'Farmer'])
  session.switchSides()
  session.restart()
  expect([session.match!.you.kind, session.match!.foe.kind]).toEqual(['Farmer', 'Boulder Boy'])
})

test('a press the game cannot act on says why', async () => {
  const { session, useGame } = await load(), m = session.match!, said = () => m.fx.losses.filter((l) => l.no).map((l) => l.text)
  session.shield()
  expect(useGame.getState().pressed).toEqual({ what: 'shield', ok: true })
  m.you.mana = 0
  session.shield(); session.shield()
  expect(useGame.getState().pressed).toEqual({ what: 'shield', ok: false })
  expect(said()).toEqual(['No mana to Shield'])
  m.you.mana = 5
  session.order('s0') // High Tide, with no creature to speed up
  expect(useGame.getState().pressed).toEqual({ what: 's0', ok: false })
  expect(said()).toEqual(['Needs a creature out'])
})

test('a shield is up only while its button is held, and says when the mana runs out', async () => {
  const { session, frames } = await load(), { buttons } = await import('../src/game/input'), m = session.match!
  m.foe.auto = false
  m.you.mana = 1
  buttons.shield = true; frames(3)
  expect(m.you.shield).toBeGreaterThan(0)
  buttons.shield = false; frames(1)
  expect(m.you.shield).toBe(0)
  buttons.shield = true; frames(75)
  expect(m.you.shield).toBe(0)
  expect(m.fx.losses.filter((l) => l.no).map((l) => l.text)).toEqual(['Out of mana'])
})

test('a lined-up spell with nothing left to work on is dropped, and says so', async () => {
  const { session, frames } = await load(), m = session.match!
  m.foe.auto = false
  m.you.mana = 0
  session.order('s0')
  expect(m.you.queue).toEqual(['s0'])
  m.you.mana = 5; frames(1)
  expect(m.you.queue).toEqual([])
  expect(m.you.mana).toBeGreaterThanOrEqual(5)
  expect(m.fx.losses.filter((l) => l.no).map((l) => l.text)).toEqual(['Needs a creature out'])
})
