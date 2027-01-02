import { session, useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import type { WizardName } from '../../sim/config'
import { costOf, itemOf, QUEUE } from '../../sim/engine'
import type { Order } from '../../sim/types'
import { classes, fill, type Who } from './Cards'
import { Press } from './Press'

/** What a wizard is doing right now */
export function Casting({ who, kind }: { who: Who; kind: WizardName }) {
  const config = useGame((s) => s.config), what = useMatch((m) => m[who].casting?.what ?? null, null)
  const k = useMatch((m) => { const c = m[who].casting; return c ? Math.round((c.t / c.time) * 60) / 60 : -1 }, -1)
  const short = useMatch((m) => { const [first] = m[who].queue; return first === undefined ? 0 : Math.max(1, Math.ceil(costOf(m, m[who], first) - m[who].mana)) }, 0)
  const item = what === null ? null : itemOf(config, kind, what)
  return (
    <div className={classes('g-casting', !!item && 'busy')}>
      {item && <span className="g-fill" style={fill(k)} />}
      <span>{item ? `${item.icon} ${item.name}` : short ? `Waiting for ${short} mana` : who === 'you' ? 'Ready to cast' : 'Not casting'}</span>
    </div>
  )
}

/** Your cast in progress, then everything waiting its turn. Tap one to unqueue it */
export function Line({ kind }: { kind: WizardName }) {
  const config = useGame((s) => s.config), queue: Order[] = JSON.parse(useMatch((m) => JSON.stringify(m.you.queue), '[]'))
  // How close the first in line is to being affordable. Full while something else is still being cast
  const saved = useMatch((m) => { const [first] = m.you.queue; return first === undefined ? 0 : Math.min(1, Math.round((m.you.mana / (costOf(m, m.you, first) || 1)) * 30) / 30) }, 0)
  return (
    <div className="g-line">
      <Casting who="you" kind={kind} />
      <div className="g-slots" role="group" aria-label="Lined up">
        {Array.from({ length: QUEUE }, (_, i) => {
          if (i >= queue.length) return <span key={i} className="g-slot" />
          const item = itemOf(config, kind, queue[i])
          return (
            <Press key={i} act={() => session.takeBack(i)} className={classes('g-slot full', i === 0 && 'first')} aria-label={`Unqueue ${item.name}, number ${i + 1} in line`} title={`Unqueue ${item.name}`}>
              {i === 0 && <span className="g-fill" style={fill(saved)} />}{item.icon}<i className="g-x" aria-hidden>✕</i>
            </Press>
          )
        })}
      </div>
    </div>
  )
}
