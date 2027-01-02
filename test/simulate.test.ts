import { expect, test } from 'vitest'
import { DEFAULT_CONFIG, WIZARDS } from '../src/sim/config'
import { createMatch, step } from '../src/sim/engine'
import { mulberry32 } from '../src/sim/rng'
import { simulate, winRate } from '../src/sim/simulate'
import { setValue, TUNABLES } from '../src/sim/tunables'

test('the same seed plays the same matches', () => {
  const a = simulate(DEFAULT_CONFIG, 6, 42)
  expect(simulate(DEFAULT_CONFIG, 6, 42)).toEqual(a)
  expect(simulate(DEFAULT_CONFIG, 6, 43)).not.toEqual(a)
  expect(WIZARDS.reduce((n, w) => n + a.wins[w], a.draws)).toBe(6)
  expect(a.creatures.Shark.Fish.mana).toBe(a.creatures.Shark.Fish.summoned)
})

test('win rate comes with an honest interval', () => {
  const none = simulate(DEFAULT_CONFIG, 0, 1), t = { ...none, wins: { ...none.wins, Shark: 50 }, decided: { ...none.decided, Shark: 100 } }
  const r = winRate(t, 'Shark')!
  expect(r.rate).toBe(0.5)
  expect(r.low).toBeCloseTo(0.404, 2)
  expect(r.high).toBeCloseTo(0.596, 2)
  expect(winRate(none, 'Shark')).toBeNull()
})

// Anything the sliders allow has to leave the match running with sane positions and health
test('no allowed combination of numbers breaks a match', () => {
  const dice = mulberry32(7)
  const pick: ((t: (typeof TUNABLES)[number]) => number)[] = [
    (t) => t.min, (t) => t.max,
    ...Array.from({ length: 30 }, () => (t: (typeof TUNABLES)[number]) => (dice() < 0.3 ? t.min : dice() < 0.4 ? t.max : t.min + dice() * (t.max - t.min))),
  ]
  pick.forEach((f, i) => {
    const cfg = TUNABLES.reduce((c, t) => setValue(c, t.path, f(t)), DEFAULT_CONFIG)
    const m = createMatch(cfg, WIZARDS[i % 4], { rng: mulberry32(i), rival: WIZARDS[Math.floor(i / 4) % 4], autoYou: true })
    for (let n = 0; n < 60 * 90 && !m.winner; n++) step(m, 1 / 60)
    expect(m.clock, `mix ${i}`).toBeGreaterThan(1)
    const numbers = [m.you, m.foe, ...m.units].flatMap((o) => [o.x, o.y, o.hp]).concat(m.you.mana, m.foe.mana, m.shards.flatMap((s) => [s.x, s.y, s.value]))
    expect(numbers.every(Number.isFinite), `mix ${i}`).toBe(true)
    expect(m.units.length, `mix ${i}`).toBeLessThan(400)
  })
}, 60_000)
