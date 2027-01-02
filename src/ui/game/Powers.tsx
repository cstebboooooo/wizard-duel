import { session, useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import { describeBlast, type Description, describeShield } from '../../sim/describe'
import { DescriptionView, Tip } from '../Tooltip'
import { classes, fill, type Who } from './Cards'
import { Press } from './Press'

type Kind = 'shield' | 'blast'
const KEY: Record<Kind, string> = { shield: 'Q', blast: 'E' }
const ACT: Record<Kind, () => void> = { shield: () => session.shield(), blast: () => session.blast() }

function Power({ who, what, description: d, cooldown }: { who: Who; what: Kind; description: Description; cooldown: number }) {
  const mine = who === 'you', left = useMatch((m) => Math.max(0, Math.round(m[who].cd[what] * 10) / 10), 0)
  // Up, or charging
  const active = useMatch((m) => (what === 'shield' ? m[who].shield : m[who].blastIn) > 0, false)
  const ready = left <= 0, note = !ready ? `Ready in ${Math.ceil(left)}s` : mine ? 'Ready. Press to use' : 'Ready'
  const className = classes('g-power', !mine && 'rival', !ready && 'off', active && 'on')
  const face = (
    <>
      {!ready && <span className="g-sweep" style={fill(Math.min(1, left / cooldown))} />}
      <b className="num">{ready ? d.icon : Math.ceil(left)}</b>
      <span className="g-power-name">{d.title}</span>
      {mine && <kbd>{KEY[what]}</kbd>}
    </>
  )
  return (
    <Tip content={<><DescriptionView compact description={d} /><p className="g-tip-note">{note} {mine && <kbd>{KEY[what]}</kbd>}</p></>}>
      {mine ? <Press what={what} act={ACT[what]} className={className} aria-label={`${d.title}. ${note}`}>{face}</Press> : <div tabIndex={0} className={className}>{face}</div>}
    </Tip>
  )
}

/** Shield and Shockwave, which every wizard has */
export function Powers({ who }: { who: Who }) {
  const c = useGame((s) => s.config)
  return (
    <>
      <Power who={who} what="shield" description={describeShield(c)} cooldown={c.shield.cooldown} />
      <Power who={who} what="blast" description={describeBlast(c)} cooldown={c.blast.cooldown} />
    </>
  )
}
