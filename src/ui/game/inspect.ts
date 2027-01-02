// What is under the pointer on the play field, and what there is to say about it right now
import { outline, type Thing } from '../../render/draw'
import { canShield, defOf, dist, gap, itemOf, raiding, wizardOf } from '../../sim/engine'
import type { SpellEffect } from '../../sim/config'
import { briefTrait } from '../../sim/describe'
import type { Match, Point, Shard, Side, Spelled, Unit, Wizard } from '../../sim/types'

export interface Info {
  icon: string
  title: string
  side: Side
  /** What it is doing at this moment */
  now: string
  health?: { hp: number; max: number; armor: number }
  facts: [label: string, value: string][]
  effects: string[]
}

const plain = (n: number) => String(+n.toFixed(1))
const secs = (n: number) => `${Math.max(0, n).toFixed(1)}s`

/** Topmost first, in the order draw() stacks things */
export function pick(m: Match, at: Point, time: number): Thing | null {
  const stack: Thing[] = [m.foe, m.you, ...m.units.toReversed().sort((a, b) => a.r - b.r), ...m.shards.toReversed()]
  return stack.find((o) => { const c = outline(o, m.cfg, time); return dist(c, at) <= c.r + 4 }) ?? null
}

export function inspect(m: Match, o: Thing): Info {
  if ('max' in o) return creature(m, o)
  if ('maxHp' in o) return wizard(m, o)
  return { ...shard(m, o), side: o.side, effects: [], facts: [['Worth', `${o.value} mana`]] }
}

function shard(m: Match, o: Shard): Pick<Info, 'icon' | 'title' | 'now'> {
  const g = defOf(m, wizardOf(m, o.side)).gather
  switch (g.style) {
    case 'school': return { icon: '💎', title: 'Mana shard', now: 'Swimming past. Gone for good if missed' }
    case 'ore': return { icon: '⛏️', title: 'Ore rock', now: 'Stand next to it to mine it' }
    case 'crop': return { icon: '🌽', title: 'Crop', now: o.age < g.ripe ? `Ripe in ${secs(g.ripe - o.age)}` : `Ripe. Wilts in ${secs(g.ripe + g.keep - o.age)}` }
    case 'fossil': return { icon: '🦴', title: 'Fossil', now: o.value < g.top ? `Grows to ${o.value + 1} mana in ${secs(g.grow - (o.age % g.grow))}` : 'Fully grown, ready to grab' }
  }
}

const DOES: Partial<Record<SpellEffect, (s: Spelled) => string>> = {
  tough: (s) => `damage taken ÷${plain(s.power)}`, fast: (s) => `walks ${plain(s.power)}× faster`, frenzy: (s) => `attacks ${plain(s.power)}× faster`,
  slow: (s) => `speed ÷${plain(s.power)}`, fear: () => 'running home', whirl: () => 'too dizzy to move', quake: () => 'too shaken to move',
}

function creature(m: Match, u: Unit): Info {
  const t = u.target, enemy = !t ? null : 'max' in t ? `the ${t.name}` : t.side === 1 ? 'you' : `the ${t.kind}`
  return {
    icon: u.icon, title: u.name, side: u.side, health: { hp: u.hp, max: u.max, armor: u.armor },
    now: u.fly ? 'Thrown through the air'
      : u.decoy ? `Drawing enemies for ${secs(u.decoy.left)}`
      : u.leave !== null ? 'Attacked, about to respawn'
      : u.swing > 0 ? `Winding up, strikes in ${secs(u.swing)}`
      : !t || !enemy ? 'Just arrived'
      : gap(u, t) <= 0 ? `Fighting ${enemy}, attacks again in ${secs(u.cd)}`
      : `Walking at ${enemy}`,
    facts: [
      ['Damage', plain(u.dmg) + (u.arms > 1 ? ` to each of ${u.arms}` : '')],
      ['Attacks every', secs(u.wait)],
      ...(u.plates ? [['Armor', `${u.armor} of ${u.plates} left`] as [string, string]] : []),
    ],
    effects: [...(u.trait ? [`${u.trait.icon} ${u.trait.name}: ${briefTrait(u.trait)}`] : []), ...(Object.entries(u.spells) as [SpellEffect, Spelled][]).map(([k, e]) => `${e.icon} ${e.name}: ${DOES[k]?.(e) ?? ''} for ${secs(e.left)}`)],
  }
}

function wizard(m: Match, p: Wizard): Info {
  const d = defOf(m, p), c = p.casting, left = (n: number) => (n > 0 ? `Ready in ${Math.ceil(n)}s` : 'Ready')
  return {
    icon: d.icon, title: p.kind, side: p.side, health: { hp: Math.max(0, p.hp), max: p.maxHp, armor: 0 }, effects: [],
    now: p.blastIn > 0 ? `Charging Shockwave, ${secs(p.blastIn)} left`
      : c ? `Casting ${itemOf(m.cfg, p.kind, c.what).name}, ${secs(c.time - c.t)} left`
      : raiding(p) ? 'On enemy ground, losing health' : 'Not casting',
    facts: [
      ['Mana', String(Math.floor(p.mana))],
      ['Shield', p.shield > 0 ? 'Up' : c ? 'Not while casting' : canShield(m, p) ? 'Ready' : 'Needs mana'],
      ['Shockwave', left(p.cd.blast)],
      ...d.spells.map((s, i): [string, string] => [s.name, left(p.cd.spells[i])]),
    ],
  }
}
