import type { ReactNode } from 'react'
import { type CardDef, type Config, pushDistance, summonTime, windupTime, WIZARDS } from '../../sim/config'
import { ARENA, QUEUE } from '../../sim/engine'

const short = (n: number) => String(+n.toFixed(1)), secs = (n: number) => `${short(n)}s`

export function Rules({ config: c }: { config: Config }) {
  const all = WIZARDS.flatMap((w) => c.wizards[w].cards)
  const ends = (by: (k: CardDef) => number) => { const s = [...all].sort((a, b) => by(a) - by(b)); return [s[0], s.at(-1)!] }
  const [small, big] = ends((k) => k.size), [cheap, dear] = ends((k) => k.cost)
  const thrown = (k: CardDef) => short(Math.max(0, pushDistance(c, k.size)))
  const rules: [string, ReactNode][] = [
    ['Wind-ups and dodging', <>
      A creature rears back before every blow: {secs(windupTime(c, small.size))} for a {small.name}, {secs(windupTime(c, big.size))} for a {big.name}.
      The blow misses anyone more than {short(c.reach)} away when it lands, so walk off in time and you take nothing.
    </>],
    ['Throws', <>
      A creature that survives a hit is thrown away from its attacker, and bigger attackers throw further:
      {' '}{thrown(small)} for a {small.name}, {thrown(big)} for a {big.name}, in an arena {ARENA.w} wide and {ARENA.h} tall.
      One that is already rearing back lands its own blow first.
    </>],
    ['Armor', <>Each point of armor soaks up one whole hit, however hard, and the creature isn’t thrown by it. Once the armor is gone it takes damage as usual.</>],
    ['Hitting a wizard', <>A creature that hits a wizard is sent back to its own end and has to walk up again, even if Shield blocked the blow.</>],
    ['Sight', <>Creatures head for the enemy wizard. If an enemy creature comes within {short(c.sight)}, they go for the nearest one instead.</>],
    ['Casting', <>
      Mana is paid up front. Summoning takes {secs(summonTime(c, cheap.cost))} for a {cheap.name} and {secs(summonTime(c, dear.cost))} for a {dear.name}.
      You can walk, Shield and Shockwave while you cast, but only cast one thing at a time. Up to {QUEUE} more can wait in line, and each is paid for when its turn comes: if you’re short, it waits for the mana. Tap one in the line to take it back.
    </>],
    ['Spells', <>A spell only touches creatures that are out when its cast ends. If there are none left for it to work on by then, you get the mana back.</>],
    ['Both sides', <>
      Both have {short(c.wizardHp)} health and hold up to {short(c.manaCap)} mana. You start with {short(c.startMana.you)} mana and your rival with {short(c.startMana.foe)}.
      You walk at {short(c.walk.you)}, your rival at {short(c.walk.foe)}.
    </>],
  ]
  return <dl className="m-rules">{rules.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
}
