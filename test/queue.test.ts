import { expect, test } from 'vitest'
import { DEFAULT_CONFIG } from '../src/sim/config'
import { createMatch, order, QUEUE, step } from '../src/sim/engine'
import { mulberry32 } from '../src/sim/rng'
import { NO_CHEATS } from '../src/sim/types'

const play = (mana: number) => {
  const m = createMatch(DEFAULT_CONFIG, 'Shark', { rival: 'Dinosaur', rng: mulberry32(1), cheats: { ...NO_CHEATS, idleFoe: true } })
  m.you.mana = mana
  m.you.shardIn = m.foe.shardIn = 1e9
  return { m, run: (s: number) => { for (let i = 0; i < s * 60; i++) step(m, 1 / 60) }, mine: () => m.units.filter((u) => u.side === 1).map((u) => u.name) }
}

test('things lined up are cast in order, the same one more than once', () => {
  const { m, run, mine } = play(10)
  for (const what of [0, 2, 0]) expect(order(m, m.you, what)).toBe('')
  expect(m.you.casting?.what).toBe(0)
  expect(m.you.queue).toEqual([2, 0])
  expect(m.you.mana).toBe(9) // only what has started is paid for
  run(5)
  expect(mine()).toEqual(['Fish', 'Octopus', 'Fish'])
  expect(m.you.queue).toEqual([])
})

test('the first in line waits for its mana, and nothing jumps ahead of it', () => {
  const { m, run, mine } = play(1)
  order(m, m.you, 2); order(m, m.you, 0)
  expect(m.you.casting).toBeNull()
  expect(m.you.queue).toEqual([2, 0])
  run(3)
  expect(mine()).toEqual([])
  m.you.mana = 3
  run(4)
  expect(mine()).toEqual(['Octopus', 'Fish'])
})

test('the line has a limit, and refuses what could never be cast', () => {
  const { m } = play(0)
  for (let i = 0; i < QUEUE; i++) expect(order(m, m.you, 0)).toBe('')
  expect(order(m, m.you, 0)).toBe('The line is full')
  expect(m.you.queue).toHaveLength(QUEUE)
  m.you.queue = []
  order(m, m.you, 's0')
  expect(order(m, m.you, 's0')).toBe('Already lined up')
  m.cfg = { ...m.cfg, manaCap: 5 }
  expect(order(m, m.you, 3)).toBe('Costs more than you can hold')
})
