// Plain-language descriptions of everything in the game, written from the live numbers so they never go stale
import { type CardDef, type Config, type PassiveDef, pushDistance, type SpellDef, type SpellEffect, type TraitDef, castTime, windupTime, type WizardName } from './config'
import { ARENA } from './engine'

export interface Fact { label: string; value: string; /** What the number means in play */ hint?: string }
export interface Description { icon: string; title: string; cost?: number; summary: string; facts: Fact[] }

const secs = (n: number) => `${+n.toFixed(1)}s`
const plain = (n: number) => String(+n.toFixed(1))

export function briefTrait(a: TraitDef): string {
  switch (a.effect) {
    case 'spikes': return `Deals ${plain(a.dmg)} damage back to any creature that hurts it.`
    case 'feast': return `Heals ${plain(a.heal)} health when it kills.`
    case 'pack': return `Deals +${plain(a.each)} damage for each other one out, up to +${plain(a.top)}.`
    case 'loot': return `Earns ${plain(a.mana)} mana when it hurts the enemy wizard.`
    case 'forage': return `Digs up 1 mana every ${secs(a.every)} it stays alive.`
    case 'fatten': return `Gains 1 health and ${plain(a.dmg)} damage every ${secs(a.every)}, up to ${a.times} times.`
    case 'shell': return `Grows back 1 lost armor every ${secs(a.every)}.`
    case 'butt': return `Throws what it hits ${plain(a.push)} times as far.`
  }
}

export function describeCard(c: Config, card: CardDef): Description {
  const every = c.attackGap / card.speed, heavy = card.size >= c.heavy
  const traits = [
    card.trait ? `${card.trait.icon} ${card.trait.name}: ${briefTrait(card.trait)}` : '',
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
      { label: 'Wind-up', value: secs(windupTime(c, card.size)), hint: 'The window to step away or Shield' },
      { label: 'Walking speed', value: plain(card.walk) },
      { label: 'Throws enemies', value: plain(Math.max(0, pushDistance(c, card.size)) * (card.trait?.effect === 'butt' ? card.trait.push : 1)), hint: `The arena is ${ARENA.w} wide` },
      { label: 'Time to summon', value: secs(castTime(c, card.cost)) },
    ],
  }
}

/** What sort of spell it is, for a label and a colour */
export type SpellKind = 'boost' | 'hex' | 'mana' | 'trick'
const KIND: Record<SpellEffect, SpellKind> = {
  tough: 'boost', fast: 'boost', frenzy: 'boost', armor: 'boost', grow: 'boost', slow: 'hex', fear: 'hex', whirl: 'hex', quake: 'hex',
  meteor: 'trick', boulder: 'trick', decoy: 'trick', bounty: 'mana', steal: 'mana',
}
export const spellKind = (s: SpellDef) => KIND[s.effect]
export const KIND_NAME: Record<SpellKind, string> = { boost: 'Boost', hex: 'Curse', mana: 'Mana', trick: 'Attack' }

const times = (n: number) => (n === 2 ? 'twice' : `${plain(n)} times`)
const part = (n: number) => (n === 2 ? 'half' : `${Math.round(100 / n)}%`)
const FINDS = { fossil: 'fossils', school: 'shards', crop: 'ripe crops', ore: 'rock' }

/** A few words for the button */
export function briefSpell(s: SpellDef): string {
  switch (s.effect) {
    case 'tough': { const p = part(s.cut); return `${p[0].toUpperCase()}${p.slice(1)} damage taken` }
    case 'fast': return `${plain(s.boost)}× walking speed`
    case 'frenzy': return `${plain(s.boost)}× attack speed`
    case 'armor': return `+${plain(s.plates)} armor`
    case 'grow': return 'Biggest gets bigger'
    case 'slow': return `Enemies walk at ${part(s.drag)} speed`
    case 'fear': return 'Enemies run home'
    case 'whirl': return 'Drags enemies back'
    case 'quake': return 'Stuns, breaks armor'
    case 'meteor': return `${plain(s.dmg)} damage to an area`
    case 'boulder': return `Rolls for ${plain(s.dmg)} damage`
    case 'bounty': return `${plain(s.mana)} mana to collect`
    case 'steal': return `Steal ${plain(s.mana)} mana`
    case 'decoy': return 'Enemies attack it'
  }
}

export function describeSpell(c: Config, who: WizardName, s: SpellDef): Description {
  const style = c.wizards[who].gather.style
  const [summary, ...facts]: [string, ...Fact[]] = (() => {
    const lasts = 'time' in s ? { label: 'Lasts', value: secs(s.time) } : null
    switch (s.effect) {
      case 'tough': return [`Every friendly creature out takes ${part(s.cut)} damage.`, lasts!]
      case 'fast': return [`Every friendly creature out walks ${times(s.boost)} as fast.`, lasts!]
      case 'frenzy': return [`Every friendly creature out attacks ${times(s.boost)} as often.`, lasts!]
      case 'armor': return [`Every friendly creature out gains ${plain(s.plates)} armor for good.`]
      case 'grow': return ['The toughest friendly creature grows bigger and stronger for good.', { label: 'Health', value: `+${plain(s.hp)}` }, { label: 'Damage', value: `+${plain(s.dmg)}` }]
      case 'slow': return [`Every enemy creature out walks at ${part(s.drag)} speed.`, lasts!]
      case 'fear': return ['Every enemy creature out drops what it was doing and runs home.', lasts!]
      case 'whirl': return ['Drags every enemy creature together in their own half, too dizzy to move or attack.', lasts!]
      case 'quake': return ['Breaks all the armor on enemy creatures and leaves them unable to move or attack.', lasts!]
      case 'meteor': return ['Lands on the nearest enemy creature, hitting everything around it.', { label: 'Damage', value: plain(s.dmg) }, { label: 'Radius', value: plain(s.radius) }]
      case 'boulder': return ['Rolls straight up the field, knocking back every enemy creature in its way. Line it up first.', { label: 'Damage', value: plain(s.dmg) }, { label: 'Rolling speed', value: plain(s.roll) }]
      case 'bounty': return [`${plain(s.mana)} mana worth of ${FINDS[style]} appears right away, ready to collect.`]
      case 'steal': return [`Steals up to ${plain(s.mana)} mana from the rival.`]
      case 'decoy': return ['Goes up in front of the wizard. Enemy creatures that see it attack it instead.', { label: 'Health', value: plain(s.hp) }, { label: 'Seen from', value: plain(s.lure) }, { label: 'Stands for', value: secs(s.time) }]
    }
  })()
  return {
    icon: s.icon, title: s.name, cost: s.cost, summary,
    facts: [...facts, { label: 'Cooldown', value: secs(s.cooldown) }, { label: 'Time to cast', value: secs(castTime(c, s.cost)), hint: 'Only what is out when the cast ends is affected' }],
  }
}

export function briefPassive(p: PassiveDef): string {
  switch (p.effect) {
    case 'grudge': return `Friendly creatures that survive a hit deal +${plain(p.gain)} damage each time, up to +${plain(p.top)}.`
    case 'blood': return `Friendly creatures deal +${plain(p.bonus)} damage to anything already hurt.`
    case 'mend': return `Hurt friendly creatures get 1 health back every ${secs(p.every)}.`
    case 'crumble': return `When a bigger friendly creature dies, a Pebble with ${plain(p.hp)} health crawls out.`
  }
}
export const describePassive = (c: Config, who: WizardName): Description => {
  const p = c.wizards[who].passive
  return { icon: p.icon, title: p.name, summary: briefPassive(p), facts: [{ label: 'Passive', value: 'Always on' }] }
}

export const describeShield = (c: Config): Description => ({
  icon: '🔮', title: 'Shield', summary: 'Hold it to block every attack on the wizard, for as long as the mana lasts. Instant, so raise it when something rears back to strike.',
  facts: [{ label: 'Mana', value: `${+c.shield.drain.toFixed(2)} per second held` }, { label: 'Cooldown', value: 'None' }],
})

export const describeWhack = (c: Config): Description => ({
  icon: '🪄', title: 'Whack', summary: 'Hits the nearest enemy creature or the rival wizard, without pushing them back. Hold it to keep swinging.',
  facts: [
    { label: 'Damage', value: plain(c.whack.dmg) },
    { label: 'Reach', value: plain(c.whack.reach) },
    { label: 'Time between swings', value: secs(c.whack.every) },
    { label: 'Mana', value: 'Free' },
  ],
})

export const describeBlast = (c: Config): Description => ({
  icon: '💥', title: 'Shockwave', summary: 'Hurts nearby enemy creatures and throws the survivors right back.',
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
  switch (g.style) {
    case 'fossil': return {
      icon: '🦴', title: 'Fossils', summary: 'Lie still and grow richer the longer they lie, unless an enemy creature tramples them. Walk over one to take it.',
      facts: [{ label: 'Worth', value: `1 to ${g.top} mana` }, { label: 'Grows every', value: secs(g.grow) }, { label: 'New one every', value: secs(g.every), hint: `Up to ${g.max} at a time` }, trickle],
    }
    case 'school': return {
      icon: '💎', title: 'Shard schools', summary: 'Swim past in a group and are gone if missed. Chase them down.',
      facts: [{ label: 'Worth', value: `1 mana each, ${g.size} per school` }, { label: 'New school every', value: secs(g.every) }, { label: 'Swimming speed', value: plain(g.swim), hint: `Walking speed is ${c.walk.you}` }, trickle],
    }
    case 'crop': return {
      icon: '🌽', title: 'Crops', summary: 'Sprout in rows. Wait for them to ripen, then walk over them before they wilt.',
      facts: [{ label: 'Worth', value: `1 mana each, ${g.size} per row` }, { label: 'New row every', value: secs(g.every) }, { label: 'Ripe after', value: secs(g.ripe) }, { label: 'Wilt after', value: secs(g.keep), hint: 'Once ripe' }, trickle],
    }
    case 'ore': return {
      icon: '⛏️', title: 'Ore rocks', summary: 'Stand at a rock to chip mana off it. They never go away, but mining means staying put.',
      facts: [{ label: 'Worth', value: `${g.size} mana each` }, { label: 'Mining 1 mana', value: secs(g.dig) }, { label: 'New rock every', value: secs(g.every), hint: `Up to ${g.max} at a time` }, trickle],
    }
  }
}
