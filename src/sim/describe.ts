// Plain-language descriptions of everything in the game, written from the live numbers so they never go stale
import { type CardDef, type Config, pushDistance, summonTime, windupTime, type WizardName } from './config'
import { ARENA } from './engine'

export interface Fact { label: string; value: string; /** What the number means in play */ hint?: string }
export interface Description { icon: string; title: string; cost?: number; summary: string; facts: Fact[] }

const secs = (n: number) => `${+n.toFixed(1)}s`
const plain = (n: number) => String(+n.toFixed(1))

export function describeCard(c: Config, card: CardDef): Description {
  const every = c.attackGap / card.speed, heavy = card.size >= c.heavy
  const traits = [
    heavy ? 'A heavy hitter: slow, but its blows throw survivors far.' : card.cost <= 1 ? 'Cheap and quick.' : '',
    card.arms > 1 ? `Hits up to ${card.arms} enemies at once.` : '',
    card.armor ? `Armor soaks up ${card.armor === 1 ? 'one whole hit' : `${card.armor} whole hits`}, however hard, and it holds its ground.` : '',
  ].filter(Boolean)
  return {
    icon: card.icon, title: card.name, cost: card.cost,
    summary: traits.join(' ') || 'A solid all-round fighter.',
    facts: [
      { label: 'Health', value: plain(card.hp) },
      ...(card.armor ? [{ label: 'Armor', value: plain(card.armor), hint: 'Each point blocks one whole hit' }] : []),
      { label: 'Damage', value: plain(card.dmg) + (card.arms > 1 ? ` × ${card.arms}` : ''), hint: card.arms > 1 ? 'Per enemy hit' : undefined },
      { label: 'Attacks every', value: secs(every) },
      { label: 'Damage per second', value: (card.dmg / every).toFixed(2), hint: 'Against one target' },
      { label: 'Wind-up', value: secs(windupTime(c, card.size)), hint: 'Your window to step away or Shield' },
      { label: 'Walking speed', value: plain(card.walk) },
      { label: 'Throws enemies', value: plain(Math.max(0, pushDistance(c, card.size))), hint: `The arena is ${ARENA.w} wide` },
      { label: 'Time to summon', value: secs(summonTime(c, card.cost)) },
    ],
  }
}

export function describeSpell(c: Config, who: WizardName): Description {
  const s = c.wizards[who].spell
  return {
    icon: s.icon, title: s.name, cost: s.cost,
    summary: s.effect === 'fast' ? 'Doubles the walking speed of every creature you have out right now.' : 'Halves the damage taken by every creature you have out right now.',
    facts: [
      { label: 'Lasts', value: secs(s.time) },
      { label: 'Cooldown', value: secs(s.cooldown) },
      { label: 'Time to cast', value: secs(c.cast.spell), hint: 'Creatures summoned later miss out' },
    ],
  }
}

export const describeShield = (c: Config): Description => ({
  icon: '🔮', title: 'Shield', summary: 'Blocks all damage to you. Instant, so use it when something rears back to strike.',
  facts: [{ label: 'Lasts', value: secs(c.shield.time) }, { label: 'Cooldown', value: secs(c.shield.cooldown) }, { label: 'Mana', value: 'Free' }],
})

export const describeBlast = (c: Config): Description => ({
  icon: '💥', title: 'Shockwave', summary: 'Hurts enemy creatures near you and throws the survivors right back.',
  facts: [
    { label: 'Damage', value: plain(c.blast.dmg) },
    { label: 'Radius', value: plain(c.blast.radius) },
    { label: 'Charges for', value: secs(c.blast.windup) },
    { label: 'Cooldown', value: secs(c.blast.cooldown) },
    { label: 'Mana', value: 'Free' },
  ],
})

export function describeMana(c: Config, who: WizardName): Description {
  const g = c.wizards[who].gather
  const trickle = { label: 'Free trickle', value: `1 per ${secs(c.trickle)}` }
  return g.style === 'fossil'
    ? { icon: '🦴', title: 'Fossils', summary: 'Lie still and grow richer the longer you leave them, unless an enemy creature tramples them. Walk over one to take it.',
        facts: [{ label: 'Worth', value: `1 to ${g.top} mana` }, { label: 'Grows every', value: secs(g.grow) }, { label: 'New one every', value: secs(g.every), hint: `Up to ${g.max} at a time` }, trickle] }
    : { icon: '💎', title: 'Shard schools', summary: 'Swim across your half in a group and are gone if you miss them. Chase them down.',
        facts: [{ label: 'Worth', value: `1 mana each, ${g.size} per school` }, { label: 'New school every', value: secs(g.every) }, { label: 'Swimming speed', value: plain(g.swim), hint: `You walk at ${c.walk.you}` }, trickle] }
}
