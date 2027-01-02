// The port has to play exactly like the original single-file game: same inputs and dice in, same match out.
// Once the friends start changing rules on purpose this stops being true. Delete this file and test/legacy then.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { DEFAULT_CONFIG, WIZARDS, type WizardName } from '../src/sim/config'
import { blast, createMatch, order, shield, step } from '../src/sim/engine'
import { mulberry32 } from '../src/sim/rng'

const html = readFileSync(new URL('./legacy/index.html', import.meta.url), 'utf8')
const script = html.match(/<script>([\s\S]*)<\/script>/)![1]

function element(): any {
  const e: any = {
    style: {}, classList: { toggle() {} }, append() {}, getContext: () => ({ scale() {} }),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
  }
  Object.defineProperty(e, 'firstChild', { get: () => (e.child ??= element()) })
  return e
}

function legacy(rng: () => number) {
  const math = Object.create(Math, { random: { value: rng } })
  const names = ['c', 'bar', 'document', 'devicePixelRatio', 'performance', 'requestAnimationFrame', 'Math', 'onkeydown', 'onkeyup', 'onblur']
  const args = [element(), element(), { createElement: element }, 1, { now: () => 0 }, () => {}, math, null, null, null]
  const api = 'return{start,step,order,shield,blast,stick,get s(){return{you,foe,units,shards,over,clock,freeze}}}'
  return new Function(...names, script + '\n' + api)(...args)
}

const wizardView = (p: any) => ({ x: p.x, y: p.y, hp: p.hp, mana: p.mana, shield: p.shield, blastIn: p.blastIn, cd: { ...p.cd }, cast: p.casting?.t ?? null })
const unitView = (u: any) => ({ name: u.name, side: u.side, x: u.x, y: u.y, hp: u.hp, armor: u.armor, cd: u.cd, swing: u.swing, fast: u.fast, tough: u.tough, flying: !!u.fly })
const shardView = (s: any) => ({ x: s.x, y: s.y, value: s.value, side: s.side })
const view = (s: any, over: string) => ({
  over, clock: s.clock, freeze: s.freeze, you: wizardView(s.you), foe: wizardView(s.foe), units: s.units.map(unitView), shards: s.shards.map(shardView),
})
const ENDING = { you: 'You win!', foe: 'You lose' }

function duel(hero: WizardName, seed: number) {
  const old = legacy(mulberry32(seed)), now = createMatch(DEFAULT_CONFIG, hero, { rng: mulberry32(seed) })
  const player = mulberry32(seed + 1000)
  old.start(hero)
  const move = { x: 0, y: 0 }
  let frames = 0
  for (; frames < 60 * 600 && !now.winner; frames++) {
    if (player() < 0.03) {
      const a = player() * 7
      Object.assign(move, player() < 0.2 ? { x: 0, y: 0 } : { x: Math.cos(a), y: Math.sin(a) })
      Object.assign(old.stick, move)
    }
    if (player() < 0.04) {
      const k = Math.floor(player() * 7)
      if (k < 4) { old.order(old.s.you.cards[k]); order(now, now.you, k) }
      if (k === 4) { old.order(old.s.you.spell); order(now, now.you, 'spell') }
      if (k === 5) { old.shield(old.s.you); shield(now, now.you) }
      if (k === 6) { old.blast(old.s.you); blast(now, now.you) }
    }
    const dt = 0.008 + player() * 0.02
    old.step(dt)
    step(now, dt, move)
    const a = view(now, now.winner ? ENDING[now.winner] : ''), b = view(old.s, old.s.over)
    if (JSON.stringify(a) !== JSON.stringify(b)) expect(a, `${hero}, seed ${seed}, frame ${frames}`).toEqual(b)
  }
  return { winner: now.winner, frames, clock: now.clock, stats: now.stats, foeHp: now.foe.hp, youHp: now.you.hp }
}

for (const hero of WIZARDS)
  test(`${hero} duels match the original frame by frame`, () => {
    const results = Array.from({ length: 25 }, (_, seed) => duel(hero, seed))
    expect(results.filter((r) => r.winner).length).toBeGreaterThan(20)
    // and the new stats add up: damage done to a wizard is exactly the health it lost
    for (const r of results) {
      expect(r.stats.you.toWizard).toBeCloseTo(DEFAULT_CONFIG.wizardHp - Math.max(0, r.foeHp))
      expect(r.stats.foe.toWizard).toBeCloseTo(DEFAULT_CONFIG.wizardHp - Math.max(0, r.youHp))
    }
  })
