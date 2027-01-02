// What is under the pointer on the play field, and what there is to say about it right now
import { outline, type Thing } from '../../render/draw'
import { defOf, dist, gap, wizardOf } from '../../sim/engine'
import type { Match, Point, Side, Unit, Wizard } from '../../sim/types'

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
  const g = defOf(m, wizardOf(m, o.side)).gather, grows = g.style === 'fossil' && o.value < g.top ? g.grow - (o.age % g.grow) : 0
  return {
    icon: o.vx ? '💎' : '🦴', title: o.vx ? 'Mana shard' : 'Fossil', side: o.side, effects: [],
    now: o.vx ? 'Swimming past. Gone for good if missed' : grows ? `Grows to ${o.value + 1} mana in ${secs(grows)}` : 'Fully grown, ready to grab',
    facts: [['Worth', `${o.value} mana`]],
  }
}

function creature(m: Match, u: Unit): Info {
  const t = u.target, enemy = !t ? null : 'max' in t ? `the ${t.name}` : t.side === 1 ? 'you' : `the ${t.kind}`
  const spell = (effect: 'fast' | 'tough') => Object.values(m.cfg.wizards).find((w) => w.spell.effect === effect)?.spell
  const named = (effect: 'fast' | 'tough', does: string) => { const s = spell(effect); return `${s ? `${s.icon} ${s.name}: ` : ''}${does} for ${secs(u[effect])}` }
  return {
    icon: u.icon, title: u.name, side: u.side, health: { hp: u.hp, max: u.max, armor: u.armor },
    now: u.fly ? 'Thrown through the air'
      : u.swing > 0 ? `Winding up, strikes in ${secs(u.swing)}`
      : !t || !enemy ? 'Just arrived'
      : gap(u, t) <= 0 ? `Fighting ${enemy}, attacks again in ${secs(u.cd)}`
      : `Walking at ${enemy}`,
    facts: [
      ['Damage', plain(u.dmg) + (u.arms > 1 ? ` to each of ${u.arms}` : '')],
      ['Attacks every', secs(u.wait)],
      ...(u.plates ? [['Armor', `${u.armor} of ${u.plates} left`] as [string, string]] : []),
    ],
    effects: [...(u.fast > 0 ? [named('fast', 'double speed')] : []), ...(u.tough > 0 ? [named('tough', 'half damage taken')] : [])],
  }
}

function wizard(m: Match, p: Wizard): Info {
  const d = defOf(m, p), c = p.casting, left = (n: number) => (n > 0 ? `Ready in ${Math.ceil(n)}s` : 'Ready')
  const name = (what: number | 'spell') => (what === 'spell' ? d.spell.name : d.cards[what].name)
  return {
    icon: d.icon, title: p.kind, side: p.side, health: { hp: Math.max(0, p.hp), max: p.maxHp, armor: 0 }, effects: [],
    now: p.blastIn > 0 ? `Charging Shockwave, ${secs(p.blastIn)} left`
      : c ? `Casting ${name(c.what)}, ${secs(c.time - c.t)} left`
      : 'Not casting',
    facts: [
      ['Mana', String(Math.floor(p.mana))],
      ['Shield', p.shield > 0 ? `Up for ${secs(p.shield)}` : left(p.cd.shield)],
      ['Shockwave', left(p.cd.blast)],
      [d.spell.name, left(p.cd.spell)],
    ],
  }
}
