import type { ReactNode } from 'react'
import { type CardDef, type Config, pushDistance, castTime, windupTime, WIZARDS } from '../../sim/config'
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
    ['Hitting a wizard', <>A creature that hurts a wizard respawns at its own end with the health it had left, and has to walk up again. If Shield blocks the blow, it is thrown back instead.</>],
    ['Shield', <>Stays up while you hold it, for {+c.shield.drain.toFixed(2)} mana a second. It blocks every attack, but not the harm from standing on enemy ground. Nothing in line starts casting until you let go.</>],
    ['Whacking', <>A whack does {short(c.whack.dmg)} damage to the nearest enemy creature or wizard within {short(c.whack.reach)}, every {secs(c.whack.every)} at most. It doesn’t push creatures back or stop a blow that is already coming.</>],
    ['Enemy ground', <>You can walk onto your rival’s half, take their mana and whack them, but you lose {short(c.raid.dmg)} health for every {secs(c.raid.every)} you spend there. They can do the same to you.</>],
    ['Sight', <>Creatures head for the enemy wizard. If an enemy creature comes within {short(c.sight)}, they go for the nearest one instead.</>],
    ['Casting', <>
      Mana is paid up front. Creatures and spells take {+c.cast.perMana.toFixed(2)}s to cast for each mana they cost: {secs(castTime(c, cheap.cost))} for a {cheap.name} and {secs(castTime(c, dear.cost))} for a {dear.name}.
      You stand still and can’t Shield until it’s done. Up to {QUEUE} more can wait in line, and each is paid for when its turn comes: if you’re short, it waits for the mana. Press the ✕ on one to unqueue it.
    </>],
    ['Spells', <>A spell only touches creatures that are out when its cast ends. If there are none left for it to work on by then, you get the mana back.</>],
    ['Both sides', <>
      Both have {short(c.wizardHp)} health and hold up to {short(c.manaCap)} mana. You start with {short(c.startMana.you)} mana and your rival with {short(c.startMana.foe)}.
      You walk at {short(c.walk.you)}, your rival at {short(c.walk.foe)}.
    </>],
  ]
  return <dl className="m-rules">{rules.map(([name, text]) => <div key={name}><dt>{name}</dt><dd>{text}</dd></div>)}</dl>
}
