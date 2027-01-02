import { session, useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import type { WizardName } from '../../sim/config'
import { describeBlast, type Description, describeShield, describeSpell } from '../../sim/describe'
import { DescriptionView, Tip } from '../Tooltip'
import { classes, fill, useCasting, useShort, type Who } from './Cards'
import { Press } from './Press'

type Kind = 'shield' | 'blast' | 'spell'
const KEY: Record<Kind, string> = { shield: 'Q', blast: 'E', spell: 'R' }
const ACT: Record<Kind, () => void> = { shield: () => session.shield(), blast: () => session.blast(), spell: () => session.order('spell') }

function Power({ who, what, description: d, cooldown }: { who: Who; what: Kind; description: Description; cooldown: number }) {
  const spell = what === 'spell', mine = who === 'you'
  const left = useMatch((m) => Math.max(0, Math.round(m[who].cd[what] * 10) / 10), 0), casting = useCasting(who, 'spell')
  const short = useShort(who, d.cost ?? 0), next = useMatch((m) => spell && m[who].next === 'spell', false)
  const alone = useMatch((m) => spell && !m.units.some((u) => u.side === m[who].side && u.hp > 0), false)
  // Seconds its effect has left: the shield itself, a charging shockwave, or the longest-lasting spell on a creature
  const active = useMatch((m) => Math.ceil(
    what === 'shield' ? m[who].shield : what === 'blast' ? m[who].blastIn
      : Math.max(0, ...m.units.filter((u) => u.side === m[who].side).map((u) => Math.max(u.fast, u.tough)))), 0)
  const ready = left <= 0, now = spell && casting >= 0
  const note = now ? 'Being cast now' : next ? 'Lined up next. Press again to take it back'
    : !ready ? `Ready in ${Math.ceil(left)}s` : short ? `Needs ${short} more mana` : alone ? 'Needs a creature out' : mine ? 'Ready. Press to use' : 'Ready'
  const className = classes('g-power', !mine && 'rival', (!ready || short > 0 || alone) && !now && 'off', next && 'next', active > 0 && 'on', now && 'casting')
  const face = (
    <>
      {now ? <span className="g-fill" style={fill(casting)} /> : !ready && <span className="g-sweep" style={fill(Math.min(1, left / cooldown))} />}
      <b className="num">{ready ? d.icon : Math.ceil(left)}</b>
      <span className="g-power-name">{d.title}{spell && <span className="g-cost num">{d.cost}</span>}</span>
      {mine && <kbd>{KEY[what]}</kbd>}
    </>
  )
  return (
    <Tip content={<><DescriptionView compact description={d} /><p className="g-tip-note">{note} {mine && <kbd>{KEY[what]}</kbd>}</p></>}>
      {mine ? <Press act={ACT[what]} className={className} aria-label={`${d.title}. ${note}`}>{face}</Press> : <div tabIndex={0} className={className}>{face}</div>}
    </Tip>
  )
}

/** Shield, Shockwave and the wizard's own spell */
export function Powers({ who, kind }: { who: Who; kind: WizardName }) {
  const c = useGame((s) => s.config)
  return (
    <>
      <Power who={who} what="shield" description={describeShield(c)} cooldown={c.shield.cooldown} />
      <Power who={who} what="blast" description={describeBlast(c)} cooldown={c.blast.cooldown} />
      <Power who={who} what="spell" description={describeSpell(c, kind)} cooldown={c.wizards[kind].spell.cooldown} />
    </>
  )
}
