import { expect, test } from 'vitest'
import { cleanChanges, cleanPresets, EXTREMES, fromHash, fromText, toHash, toJson } from '../src/game/presets'
import { type Config, DEFAULT_CONFIG, isDefault } from '../src/sim/config'
import { changesIn, fit, getValue, setValue, TUNABLES, warnings, withChanges } from '../src/sim/tunables'

/** Every number in the config, as a tunable path */
const leaves = (o: any, path = ''): string[] =>
  typeof o === 'number' ? [path.slice(1)]
    : typeof o !== 'object' ? []
      : Object.entries(o).flatMap(([k, v]) => leaves(v, `${path}.${Array.isArray(o) ? (v as any).name : k}`))

const changes = { trickle: 2.5, 'cast.perMana': 0.3, 'wizards.Shark.cards.Pirate Ship.dmg': 9.5, 'wizards.Dinosaur.cards.T-Rex.hp': 30, 'wizards.Dinosaur.gather.top': 5, 'wizards.Boulder Boy.spells.Big Boulder.dmg': 6, 'wizards.Farmer.passive.every': 3 }

test('every number in the config can be tuned, and its default is reachable', () => {
  expect(TUNABLES.map((t) => t.path).sort()).toEqual(leaves(DEFAULT_CONFIG).sort())
  for (const t of TUNABLES) {
    expect(fit(t, t.default), t.path).toBe(t.default)
    expect(fit(t, t.min), t.path).toBe(t.min)
    expect(t.hint, t.path).toBeTruthy()
  }
})

test('setting a number leaves the old config alone, and putting it back is the default again', () => {
  const path = 'wizards.Shark.cards.Fish.dmg', next = setValue(DEFAULT_CONFIG, path, 4)
  expect(getValue(next, path)).toBe(4)
  expect(getValue(DEFAULT_CONFIG, path)).toBe(1)
  expect(next.wizards.Dinosaur).toBe(DEFAULT_CONFIG.wizards.Dinosaur)
  expect(isDefault(setValue(next, path, 1))).toBe(true)
  expect(setValue(DEFAULT_CONFIG, path, NaN)).toBe(DEFAULT_CONFIG)
  expect(setValue(DEFAULT_CONFIG, 'nope', 1)).toBe(DEFAULT_CONFIG)
})

test('links and copied text bring back exactly the same numbers', () => {
  const preset = { name: 'Big & bad #1 ½', changes }
  const config: Config = withChanges(changes)
  expect(changesIn(config)).toEqual(changes)
  for (const back of [fromHash(toHash(preset)), fromText(toJson(preset)), fromText('try this: https://example.com/' + toHash(preset) + ' ok?')])
    expect(back).toEqual({ ...preset, skipped: 0 })
  expect(withChanges(fromHash(toHash(preset))!.changes)).toEqual(config)
  expect(fromHash(toHash({ name: '', changes: {} }))).toEqual({ name: '', changes: {}, skipped: 0 })
})

test('junk is dropped and numbers are kept in range', () => {
  const junk = JSON.parse('{"__proto__":{"x":1},"constructor":5,"wizards":1,"wizards.Shark.icon":3,"toString":1,"manaCap":"9","reach":null,"trickle":0,"wizardHp":1e9,"wizards.Shark.gather.swim":-5}')
  expect(cleanChanges(junk)).toEqual({ changes: { trickle: 0.5, wizardHp: 100, 'wizards.Shark.gather.swim': 10 }, skipped: 7 })
  expect(({} as any).x).toBeUndefined()
  expect(fromHash('#tune=x&trickle=NaN&manaCap=Infinity&reach=&sight=abc&attackGap=-4')).toEqual({ name: 'x', changes: { attackGap: 1 }, skipped: 4 })
  for (const bad of ['', '#access_token=abc&trickle=1']) expect(fromHash(bad)).toBeNull()
  for (const bad of ['', 'hello', '[]', 'null', '{}', '{"changes":[1]}', '{"changes":']) expect(fromText(bad)).toBeNull()
  expect(cleanPresets([null, 3, { name: 7 }, { name: '  ' }, { name: ' a\u202e\n ', changes: 'x' }, { name: 'b', changes: { trickle: 3, z: 1 } }]))
    .toEqual([{ name: 'a', changes: {} }, { name: 'b', changes: { trickle: 3 } }])
  expect(cleanPresets('x')).toEqual([])
})

test('built-in extremes only use real, in-range numbers', () => {
  for (const e of EXTREMES) expect(cleanChanges(e.changes)).toEqual({ changes: e.changes, skipped: 0 })
})

test('warns about things nobody can ever afford', () => {
  expect(warnings(DEFAULT_CONFIG)).toEqual([])
  expect(warnings(withChanges({ manaCap: 6 }))).toHaveLength(3)
})
