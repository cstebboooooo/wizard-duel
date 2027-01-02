import type { CSSProperties } from 'react'
import { session, useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import type { CardDef, WizardName } from '../../sim/config'
import { describeCard } from '../../sim/describe'
import { num } from '../../sim/engine'
import type { Order } from '../../sim/types'
import { DescriptionView, Tip } from '../Tooltip'
import { Press } from './Press'

export type Who = 'you' | 'foe'

/** How far through casting this it is, 0 to 1, or -1 when it isn't. In steps, so React only draws what shows */
export const useCasting = (who: Who, what: Order) =>
  useMatch((m) => { const c = m[who].casting; return c?.what === what ? Math.round((c.t / c.time) * 40) / 40 : -1 }, -1)
/** Whole mana still missing for something */
export const useShort = (who: Who, cost: number) => useMatch((m) => Math.max(0, Math.ceil(cost - m[who].mana)), 0)
export const fill = (k: number) => ({ '--k': k }) as CSSProperties
export const classes = (...names: (string | false)[]) => names.filter(Boolean).join(' ')

function Face({ card, hotkey, casting }: { card: CardDef; hotkey?: string; casting: number }) {
  const attackGap = useGame((s) => s.config.attackGap)
  return (
    <>
      {casting >= 0 && <span className="g-fill" style={fill(casting)} />}
      <span className="g-card-top">
        <span className="g-card-icon" style={{ fontSize: `${Math.min(28, card.size + 5) / 28}em` }}>{card.icon}</span>
        {hotkey && <kbd>{hotkey}</kbd>}
        <span className="g-cost num">{card.cost}</span>
      </span>
      <span className="g-card-name">{card.name}</span>
      <span className="g-card-stats num">
        <span>❤️{num(card.hp)}</span><span>{card.armor ? `🛡️${card.armor}` : ''}</span>
        <span>⚔️{num(card.dmg)}{card.arms > 1 && `×${card.arms}`}</span><span>⏱️{(attackGap / card.speed).toFixed(1)}</span>
      </span>
    </>
  )
}

function YourCard({ card, index }: { card: CardDef; index: number }) {
  const config = useGame((s) => s.config), casting = useCasting('you', index), short = useShort('you', card.cost)
  const next = useMatch((m) => m.you.next === index, false), busy = useMatch((m) => !!m.you.casting, false)
  const note = casting >= 0 ? 'Being summoned now' : next ? 'Lined up next. Press again to take it back'
    : short ? `Needs ${short} more mana` : busy ? 'Press to line it up after this cast' : 'Press to summon'
  return (
    <Tip content={<><DescriptionView compact description={describeCard(config, card)} /><p className="g-tip-note">{note} <kbd>{index + 1}</kbd></p></>}>
      <Press
        act={() => session.order(index)} aria-label={`${card.name}, ${card.cost} mana. ${note}`}
        className={classes('g-card', card.size >= config.heavy && 'heavy', short > 0 && casting < 0 && 'off', next && 'next', casting >= 0 && 'casting')}
      >
        <Face card={card} hotkey={String(index + 1)} casting={casting} />
      </Press>
    </Tip>
  )
}

function RivalCard({ card, index }: { card: CardDef; index: number }) {
  const config = useGame((s) => s.config), casting = useCasting('foe', index), short = useShort('foe', card.cost)
  return (
    <Tip content={<DescriptionView compact description={describeCard(config, card)} />}>
      <div tabIndex={0} className={classes('g-card rival', card.size >= config.heavy && 'heavy', short > 0 && casting < 0 && 'off', casting >= 0 && 'casting')}>
        <Face card={card} casting={casting} />
      </div>
    </Tip>
  )
}

export function Cards({ who, kind }: { who: Who; kind: WizardName }) {
  const cards = useGame((s) => s.config.wizards[kind].cards), Card = who === 'you' ? YourCard : RivalCard
  return <div className="g-cards">{cards.map((c, i) => <Card key={c.name} card={c} index={i} />)}</div>
}
