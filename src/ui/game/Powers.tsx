import { buttons } from '../../game/input'
import { session, useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import { describeBlast, type Description, describeShield, describeWhack } from '../../sim/describe'
import { canShield } from '../../sim/engine'
import { DescriptionView, Tip } from '../Tooltip'
import { classes, fill, type Who } from './Cards'
import { Press } from './Press'

type Kind = 'shield' | 'whack' | 'blast'
const KEY: Record<Kind, string> = { shield: 'Q', whack: 'C', blast: 'E' }
const ACT: Record<Kind, () => void> = { shield: () => session.shield(), whack: () => session.whack(), blast: () => session.blast() }

/** These carry on for as long as they're held */
const HOLD: Partial<Record<Kind, (down: boolean) => void>> = { shield: (on) => { buttons.shield = on }, whack: (on) => { buttons.whack = on } }

function Power({ who, what, description: d, cooldown = 1, cost }: { who: Who; what: Kind; description: Description; cooldown?: number; cost?: string }) {
  const mine = who === 'you', left = useMatch((m) => (what === 'blast' ? Math.max(0, Math.round(m[who].cd.blast * 10) / 10) : 0), 0)
  // A shield can't go up without mana, or during a cast
  const stuck = useMatch((m) => (what !== 'shield' ? '' : m[who].casting ? 'Not while casting' : canShield(m, m[who]) || m[who].shield > 0 ? '' : 'Needs mana'), '')
  // Up, or charging
  const active = useMatch((m) => (what === 'shield' ? m[who].shield : what === 'blast' ? m[who].blastIn : m.fx.swats.some((s) => s.side === m[who].side) ? 1 : 0) > 0, false)
  const ready = left <= 0, note = !ready ? `Ready in ${Math.ceil(left)}s` : stuck || (mine ? (HOLD[what] ? 'Ready. Hold to keep going' : 'Ready. Press to use') : 'Ready')
  const className = classes('g-power', !mine && 'rival', (!ready || !!stuck) && 'off', active && 'on')
  const face = (
    <>
      {!ready && <span className="g-sweep" style={fill(Math.min(1, left / cooldown))} />}
      <b className="num">{ready ? d.icon : Math.ceil(left)}</b>
      <span className="g-power-name">{d.title}{cost && <i className="g-cost num">{cost}</i>}</span>
      {mine && <kbd>{KEY[what]}</kbd>}
    </>
  )
  return (
    <Tip content={<><DescriptionView compact description={d} /><p className="g-tip-note">{note} {mine && <kbd>{KEY[what]}</kbd>}</p></>}>
      {mine ? <Press what={what} act={ACT[what]} hold={HOLD[what]} className={className} aria-label={`${d.title}. ${note}`}>{face}</Press> : <div tabIndex={0} className={className}>{face}</div>}
    </Tip>
  )
}

/** Shield, Whack and Shockwave, which every wizard has */
export function Powers({ who }: { who: Who }) {
  const c = useGame((s) => s.config)
  return (
    <>
      <Power who={who} what="shield" description={describeShield(c)} cost={`${+c.shield.drain.toFixed(2)}/s`} />
      <Power who={who} what="whack" description={describeWhack(c)} />
      <Power who={who} what="blast" description={describeBlast(c)} cooldown={c.blast.cooldown} />
    </>
  )
}
