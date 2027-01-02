// One check per spell, passive and way of gathering mana
import { expect, test } from 'vitest'
import { castTime, DEFAULT_CONFIG, type SpellEffect, WIZARDS, type WizardName } from '../src/sim/config'
import { blast, cast, createMatch, order, pointless, spawn, step, whack } from '../src/sim/engine'
import { mulberry32 } from '../src/sim/rng'
import { type Held, type Match, NO_CHEATS, spellIndex, spellOrder, type Unit } from '../src/sim/types'

const IDLE = { ...NO_CHEATS, idleFoe: true }
function duel(hero: WizardName, rival: WizardName = 'Shark') {
  const m = createMatch(DEFAULT_CONFIG, hero, { rival, rng: mulberry32(3), cheats: IDLE })
  m.you.shardIn = m.foe.shardIn = 1e9
  m.you.mana = 10
  return m
}
const run = (m: Match, seconds: number, move?: Held) => { for (let t = 0; t < seconds; t += 1 / 60) step(m, 1 / 60, move) }
/** Casts whichever spell has this effect and waits for it to go off */
function use(m: Match, effect: SpellEffect) {
  const i = DEFAULT_CONFIG.wizards[m.you.kind].spells.findIndex((s) => s.effect === effect)
  const ok = cast(m, m.you, i)
  run(m, castTime(DEFAULT_CONFIG, DEFAULT_CONFIG.wizards[m.you.kind].spells[i].cost) + 0.05)
  return ok
}
const mine = (m: Match, i = 2, at = { x: 180, y: 380 }) => spawn(m, 1, m.you.kind, i, at)
const theirs = (m: Match, i = 0, at = { x: 60, y: 150 }) => spawn(m, -1, m.foe.kind, i, at)

test('every wizard has four creatures, four spells and a passive nobody else has', () => {
  const all = WIZARDS.map((w) => DEFAULT_CONFIG.wizards[w])
  expect(all.every((d) => d.cards.length === 4 && d.spells.length === 4)).toBe(true)
  expect(new Set(all.map((d) => d.passive.effect)).size).toBe(4)
  expect(new Set(all.map((d) => d.gather.style)).size).toBe(4)
  const names = all.flatMap((d) => [...d.cards, ...d.spells, d.passive].map((x) => x.name))
  expect(new Set(names).size).toBe(names.length)
})

test('boosts change your creatures, and only yours', () => {
  for (const [w, e] of [['Dinosaur', 'tough'], ['Shark', 'fast'], ['Shark', 'frenzy']] as const) {
    const m = duel(w, 'Farmer'), a = mine(m), b = theirs(m)
    expect(use(m, e)).toBe(true)
    expect(a.spells[e]?.left).toBeGreaterThan(5)
    expect(b.spells).toEqual({})
    run(m, 0.1)
    a.spells[e]!.left = 0.01
    run(m, 0.1)
    expect(a.spells[e]).toBeUndefined()
  }
  const hats = duel('Boulder Boy'), ram = mine(hats)
  use(hats, 'armor')
  expect([ram.armor, ram.plates]).toEqual([1, 1])
  const grow = duel('Farmer'), chicken = mine(grow, 0), bull = mine(grow, 2, { x: 90, y: 400 })
  use(grow, 'grow')
  expect([bull.max, bull.dmg, chicken.max]).toEqual([14, 3.5, 4])
})

test('curses change enemy creatures', () => {
  const roar = duel('Dinosaur'), a = theirs(roar)
  use(roar, 'fear')
  const from = a.y
  run(roar, 1)
  expect(a.y).toBeLessThan(from) // away from you, towards its own end
  const mud = duel('Farmer'), b = theirs(mud)
  use(mud, 'slow')
  const y = b.y
  run(mud, 1)
  expect(Math.hypot(b.y - y)).toBeLessThan(DEFAULT_CONFIG.wizards.Shark.cards[0].walk * 0.6)
  const quake = duel('Boulder Boy'), crab = theirs(quake, 1)
  use(quake, 'quake')
  const at = { x: crab.x, y: crab.y }
  run(quake, 1)
  expect({ armor: crab.armor, x: crab.x, y: crab.y }).toEqual({ armor: 0, ...at })
  const whirl = duel('Shark', 'Farmer'), pair = [theirs(whirl, 1, { x: 40, y: 330 }), theirs(whirl, 1, { x: 320, y: 240 })]
  use(whirl, 'whirl')
  run(whirl, 1.5)
  expect(pair.every((u) => Math.abs(u.x - 180) < 20 && u.y < 200)).toBe(true)
})

test('meteor and boulder hurt what they hit', () => {
  const sky = duel('Dinosaur'), hit = theirs(sky, 2, { x: 180, y: 250 }), safe = theirs(sky, 2, { x: 40, y: 90 })
  use(sky, 'meteor')
  expect([hit.hp, safe.hp]).toEqual([6, 10])
  const roll = duel('Boulder Boy'), lane = theirs(roll, 2, { x: 180, y: 180 }), side = theirs(roll, 2, { x: 40, y: 100 })
  use(roll, 'boulder')
  run(roll, 3)
  expect([lane.hp, side.hp]).toEqual([7, 10])
  expect(roll.stats.you.byCard['Big Boulder'].toCreatures).toBe(3)
  run(roll, 3)
  expect(roll.rollers).toEqual([])
})

test('a scarecrow draws enemies, never moves and falls over in time', () => {
  const m = duel('Farmer')
  use(m, 'decoy')
  const s = m.units[0], fish = theirs(m, 0, { x: 120, y: 190 }), at = { x: s.x, y: s.y }
  run(m, 0.1)
  expect(fish.target).toBe(s)
  run(m, 5)
  expect({ x: s.x, y: s.y }).toEqual(at)
  expect(s.hp).toBeLessThan(s.max)
  m.units = [s]
  run(m, 20)
  expect(m.units).toEqual([])
})

test('mana spells bring your own kind of shards, or take the rival’s mana', () => {
  for (const w of ['Dinosaur', 'Farmer', 'Boulder Boy'] as const) {
    const m = duel(w), s = DEFAULT_CONFIG.wizards[w].spells.find((x) => x.effect === 'bounty')!
    m.you.y = 312
    use(m, 'bounty')
    expect(m.shards.reduce((n, x) => n + x.value, 0) + m.stats.you.manaGathered).toBe(s.effect === 'bounty' && s.mana)
    expect(m.shards.every((x) => x.side === 1)).toBe(true)
  }
  const m = duel('Shark', 'Farmer')
  m.you.mana = 2
  m.foe.mana = 6
  use(m, 'steal')
  expect(Math.floor(m.foe.mana)).toBe(4)
  expect(Math.floor(m.you.mana)).toBe(3)
})

test('a spell with nothing to work on can’t be cast, and is refunded if that happens mid-cast', () => {
  const m = duel('Dinosaur')
  expect(cast(m, m.you, 0)).toBe(false)
  expect(pointless(m, m.you, DEFAULT_CONFIG.wizards.Dinosaur.spells[0])).toBe('Needs a creature out')
  mine(m)
  order(m, m.you, spellOrder(0))
  expect(m.you.mana).toBe(7)
  m.units = []
  run(m, 2)
  expect(m.you.mana).toBeGreaterThanOrEqual(10)
  expect(m.you.cd.spells[0]).toBeLessThanOrEqual(0)
  expect([spellIndex('s2'), spellIndex(2)]).toEqual([2, -1])
})

test('each spell has its own cooldown', () => {
  const m = duel('Shark')
  mine(m)
  use(m, 'fast')
  m.you.mana = 10
  expect(cast(m, m.you, 0)).toBe(false)
  expect(cast(m, m.you, 1)).toBe(true)
})

test('passives', () => {
  const near = (m: Match, a: number, b: number): [Unit, Unit] => [mine(m, a, { x: 180, y: 300 }), theirs(m, b, { x: 180, y: 262 })]
  const d = duel('Dinosaur'), [mammoth] = near(d, 2, 0)
  run(d, 4)
  expect(mammoth.hp).toBeLessThan(mammoth.max)
  expect(mammoth.dmg).toBeGreaterThan(2)
  const f = duel('Farmer'), pig = mine(f, 1)
  pig.hp = 3
  run(f, 7.2)
  expect(pig.hp).toBe(4)
  const b = duel('Boulder Boy'), ram = mine(b, 2)
  ram.hp = 0
  step(b, 1 / 60)
  expect(b.units.map((u) => [u.name, u.hp])).toEqual([['Pebble', 2]])
  b.units[0].hp = 0
  step(b, 1 / 60)
  expect(b.units).toEqual([])
  const s = duel('Shark', 'Farmer'), [, bull] = near(s, 0, 2)
  bull.hp = 9
  run(s, 1.5)
  expect(bull.hp).toBe(7.5) // 1 from the fish, half more because it was hurt
})

test('creature abilities', () => {
  const pair = (hero: WizardName, i: number, rival: WizardName, j: number) => {
    const m = duel(hero, rival)
    return [m, mine(m, i, { x: 180, y: 300 }), theirs(m, j, { x: 180, y: 262 })] as const
  }
  const [a, stego, fish] = pair('Dinosaur', 0, 'Shark', 0)
  stego.cd = 99
  run(a, 1) // the fish bites first and pricks itself
  expect(fish.hp).toBe(3.5)
  const [b, rex, prey] = pair('Dinosaur', 3, 'Shark', 2)
  rex.hp = 5
  prey.hp = 1
  prey.cd = 99
  run(b, 2)
  expect(rex.hp).toBe(7)
  const [c, one, bull] = pair('Shark', 0, 'Farmer', 2)
  mine(c, 0, { x: 30, y: 460 })
  bull.cd = one.cd = 0
  run(c, 1)
  expect(bull.max - bull.hp).toBe(1.5)
  const d = duel('Shark', 'Farmer'), ship = mine(d, 3, { x: 180, y: 160 })
  d.you.mana = 0
  ship.cd = 0
  run(d, 2)
  expect(d.stats.you.toWizard).toBe(6)
  expect(d.stats.you.manaGathered).toBe(2)
  const e = duel('Farmer', 'Shark'), pig = mine(e, 1, { x: 60, y: 460 }), fed = mine(e, 2, { x: 300, y: 460 })
  e.you.mana = 0
  pig.traitT = fed.traitT = 1e9
  step(e, 1 / 60)
  expect([e.stats.you.manaGathered, fed.max, fed.hp, fed.dmg]).toEqual([1, 11, 11, 3])
  const f = duel('Boulder Boy'), turtle = mine(f, 1)
  turtle.armor = 1
  turtle.traitT = 1e9
  step(f, 1 / 60)
  turtle.traitT = 1e9
  step(f, 1 / 60)
  expect(turtle.armor).toBe(2)
})

test('crops can only be picked while ripe, and rocks are mined by standing still', () => {
  const g = DEFAULT_CONFIG.wizards.Farmer.gather
  if (g.style !== 'crop') throw Error()
  const f = duel('Farmer')
  f.you.mana = 0
  f.shards.push({ id: 900, side: 1, style: 'crop', x: f.you.x, y: f.you.y, value: 1, age: 0 }, { id: 901, side: 1, style: 'crop', x: 40, y: 330, value: 1, age: 0 })
  run(f, g.ripe - 0.2)
  expect(f.stats.you.manaGathered).toBe(0)
  run(f, 0.4)
  expect(f.stats.you.manaGathered).toBe(1)
  run(f, g.keep)
  expect(f.shards).toEqual([])
  const o = duel('Boulder Boy')
  o.you.mana = 0
  o.shards.push({ id: 900, side: 1, style: 'ore', x: o.you.x + 10, y: o.you.y, value: 2, age: 0 })
  run(o, 1.8)
  expect([o.stats.you.manaGathered, o.shards[0].value]).toEqual([1, 1])
  run(o, 1.8)
  expect(o.shards).toEqual([])
})

const HOLD: Held = { x: 0, y: 0, shield: true }
/** A rival fish about to land its blow on you */
function bitten() {
  const m = duel('Dinosaur'), fish = theirs(m, 0, { x: m.you.x, y: m.you.y - 35 })
  return { m, fish }
}

test('a shield lasts as long as it is held, costs mana by the second and blocks attacks', () => {
  const { m, fish } = bitten()
  run(m, 1, HOLD)
  expect(m.you.hp).toBe(m.you.maxHp)
  expect(m.stats.you.hitsShielded).toBe(1)
  expect(fish.fly).toBeNull()
  expect(fish.y).toBeLessThan(fish.home.y + 60) // blocked, and back where it was cast
  expect(m.you.mana).toBeCloseTo(9.1, 0)
  run(m, 0.1)
  expect(m.you.shield).toBe(0)
  m.units = []
  m.you.mana = 2
  run(m, 3, HOLD)
  expect(m.you.shield).toBe(0) // ran dry
  expect(m.stats.you.shields).toBe(2)
})

test('after one attack a creature respawns where it was cast, whatever came of it', () => {
  for (const held of [{ x: 0, y: 0 }, HOLD]) { // hurt you, then blocked
    const { m, fish } = bitten()
    fish.home = { x: 70, y: 130 }
    fish.hp = 3
    run(m, 0.8, held)
    expect(m.you.maxHp - m.you.hp).toBe(held === HOLD ? 0 : 1)
    expect([fish.home, fish.hp, fish.fly]).toEqual([{ x: 70, y: 130 }, 3, null])
    expect(Math.hypot(fish.x - 70, fish.y - 130)).toBeLessThan(20)
  }
})

test('creatures trade blows before either respawns, and being hurt moves nobody', () => {
  const m = duel('Dinosaur'), mammoth = mine(m, 2, { x: 180, y: 300 }), fish = theirs(m, 0, { x: 180, y: 262 })
  mammoth.home = { x: 300, y: 450 }; fish.home = { x: 60, y: 90 }
  const at = { x: mammoth.x, y: mammoth.y }
  while (mammoth.hp === mammoth.max) step(m, 1 / 60)
  run(m, 0.2)
  expect({ x: mammoth.x, y: mammoth.y }).toEqual(at) // hit, and still standing there
  run(m, 0.9)
  expect(fish.hp).toBe(1.5) // 2, and half more for the grudge
  expect([fish.y < 120, mammoth.y > 430]).toEqual([true, true])
})

test('only Shockwave throws creatures back, breaking off their attack', () => {
  const { m, fish } = bitten()
  run(m, 0.1)
  expect(fish.swing).toBeGreaterThan(0)
  fish.swing = 0.9 // as if it were a slow one
  blast(m, m.you)
  run(m, DEFAULT_CONFIG.blast.windup + 0.05)
  expect(fish.fly).not.toBeNull()
  expect(fish.swing).toBe(0)
  run(m, 1)
  expect(m.you.hp).toBe(m.you.maxHp)
})

test('a whack takes one health and moves nothing', () => {
  const m = duel('Dinosaur'), octopus = theirs(m, 2, { x: m.you.x, y: m.you.y - 60 })
  const at = { x: octopus.x, y: octopus.y }
  expect(whack(m, m.you)).toBe(true)
  expect({ x: octopus.x, y: octopus.y, hp: octopus.hp, fly: octopus.fly }).toEqual({ ...at, hp: 9, fly: null })
  expect(whack(m, m.you)).toBe(false) // still swinging
  octopus.hp = 1
  run(m, 1, { x: 0, y: 0, whack: true })
  expect(m.units).toEqual([])
  expect(m.stats.you.byCard.Whack.kills).toBe(1)
})

test('on enemy ground you can take mana and whack the wizard, but lose health every second, shield or not', () => {
  const m = duel('Dinosaur', 'Dinosaur'), { you, foe } = m
  foe.mana = you.mana = 0
  foe.x = 300
  run(m, 2.5, { x: 0, y: -1 })
  expect(you.y).toBeLessThan(200)
  const lost = you.maxHp - you.hp
  expect(lost).toBe(0.5)
  m.shards.push({ id: 900, side: -1, style: 'fossil', x: you.x, y: you.y, value: 3, age: 20 })
  run(m, 0.1)
  expect(Math.floor(you.mana)).toBe(3)
  expect(m.shards).toEqual([])
  run(m, 2, HOLD)
  expect(you.maxHp - you.hp).toBe(1.5)
  foe.x = 220
  whack(m, you)
  expect(foe.hp).toBe(foe.maxHp - 1)
  you.y = 400
  run(m, 3)
  expect(you.maxHp - you.hp).toBe(1.5)
})

test('casting takes time by cost, and roots the wizard with no shield', () => {
  const m = duel('Dinosaur')
  expect([1, 3, 6].map((c) => castTime(DEFAULT_CONFIG, c))).toEqual([0.5, 1.5, 3])
  order(m, m.you, 2)
  const at = { x: m.you.x, y: m.you.y }
  run(m, 1.4, { x: 1, y: 0, shield: true })
  expect({ x: m.you.x, y: m.you.y, shield: m.you.shield }).toEqual({ ...at, shield: 0 })
  run(m, 0.2, { x: 1, y: 0, shield: true })
  expect(m.units).toHaveLength(1)
  expect(m.you.x).toBeGreaterThan(at.x)
  expect(m.you.shield).toBeGreaterThan(0)
  order(m, m.you, 0) // waits for the shield to come down
  expect([m.you.casting, m.you.queue]).toEqual([null, [0]])
  run(m, 0.1)
  expect(m.you.casting?.what).toBe(0)
})

test('a wizard can’t walk out of an attack that has started', () => {
  for (const i of [0, 3]) {
    const m = duel('Dinosaur'), { you } = m, u = theirs(m, i, { x: you.x, y: 300 })
    while (u.swing <= 0) step(m, 1 / 60)
    run(m, 0.6, { x: 1, y: 0.5 })
    expect(you.hp).toBe(you.maxHp - u.dmg)
    expect(m.stats.foe.misses).toBe(0)
  }
})
