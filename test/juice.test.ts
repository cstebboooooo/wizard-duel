import { expect, test } from 'vitest'
import { Juice } from '../src/render/juice'
import { DEFAULT_CONFIG, WIZARDS } from '../src/sim/config'
import { createMatch, step } from '../src/sim/engine'
import { mulberry32 } from '../src/sim/rng'

test('the show never touches the match', () => {
  WIZARDS.forEach((hero, i) => {
    const play = (juice?: Juice) => {
      const m = createMatch(DEFAULT_CONFIG, hero, { rival: WIZARDS[(i + 1) % WIZARDS.length], rng: mulberry32(i), autoYou: true })
      for (let n = 0; n < 60 * 90 && !m.winner; n++) { step(m, 1 / 60); juice?.update(m, 1 / 60) }
      return { you: m.you, foe: m.foe, units: m.units.map(({ target: _, ...u }) => u), shards: m.shards, stats: m.stats, winner: m.winner }
    }
    expect(play(new Juice())).toEqual(play())
  })
})
