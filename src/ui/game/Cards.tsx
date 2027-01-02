import { type CSSProperties, useState } from 'react'
import { session, useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import type { CardDef, SpellDef, WizardName } from '../../sim/config'
import { briefSpell, describeCard, describeSpell, KIND_NAME, spellKind } from '../../sim/describe'
import { num, pointless } from '../../sim/engine'
import { type Order, spellOrder } from '../../sim/types'
import { DescriptionView, Tip } from '../Tooltip'
import { Press } from './Press'

export type Who = 'you' | 'foe'

/** How far through casting this it is, 0 to 1, or -1 when it isn't. In steps, so React only draws what shows */
export const useCasting = (who: Who, what: Order) =>
  useMatch((m) => { const c = m[who].casting; return c?.what === what ? Math.round((c.t / c.time) * 40) / 40 : -1 }, -1)
/** How many of something you have waiting in line */
const useQueued = (what: Order) => useMatch((m) => m.you.queue.filter((q) => q === what).length, 0)
/** Whether anything you press now has to wait its turn */
const useBusy = () => useMatch((m) => !!m.you.casting || m.you.queue.length > 0, false)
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
      <span className="g-trait">{card.trait && `${card.trait.icon} ${card.trait.name}`}</span>
      <span className="g-card-stats num">
        <span>❤️{num(card.hp)}</span><span>{card.armor ? `🛡️${card.armor}` : ''}</span>
        <span>⚔️{num(card.dmg)}{card.arms > 1 && `×${card.arms}`}</span><span>⏱️{(attackGap / card.speed).toFixed(1)}</span>
      </span>
    </>
  )
}

function YourCard({ card, index }: { card: CardDef; index: number }) {
  const config = useGame((s) => s.config), casting = useCasting('you', index), short = useShort('you', card.cost)
  const waiting = useQueued(index), busy = useBusy()
  const note = casting >= 0 ? 'Being summoned now. Press to line up another' : waiting ? `${waiting} queued. Press to add another, or ✕ above to unqueue`
    : short ? `Needs ${short} more mana. Press to line it up` : busy ? 'Press to line it up' : 'Press to summon'
  return (
    <Tip content={<><DescriptionView compact description={describeCard(config, card)} /><p className="g-tip-note">{note} <kbd>{index + 1}</kbd></p></>}>
      <Press
        what={index} act={() => session.order(index)} aria-label={`${card.name}, ${card.cost} mana. ${note}`}
        className={classes('g-card', card.size >= config.heavy && 'heavy', short > 0 && casting < 0 && 'off', waiting > 0 && 'next', casting >= 0 && 'casting')}
      >
        <Face card={card} hotkey={String(index + 1)} casting={casting} />
        {waiting > 1 && <i className="g-count num">×{waiting}</i>}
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

/** Seconds until a spell can be cast again, in tenths */
const useWait = (who: Who, index: number) => useMatch((m) => Math.max(0, Math.round((m[who].cd.spells[index] ?? 0) * 10) / 10), 0)

function SpellCard({ who, kind, spell, index }: { who: Who; kind: WizardName; spell: SpellDef; index: number }) {
  const what = spellOrder(index), mine = who === 'you', key = String(index + 5)
  const config = useGame((s) => s.config), casting = useCasting(who, what), short = useShort(who, spell.cost), left = useWait(who, index)
  const queued = useQueued(what), next = mine && queued > 0, busy = useBusy(), why = useMatch((m) => pointless(m, m[who], spell), '')
  const note = casting >= 0 ? 'Being cast now' : next ? 'Queued. Press ✕ above to unqueue'
    : left > 0 ? `Ready in ${Math.ceil(left)}s` : short ? `Needs ${short} more mana${mine ? '. Press to line it up' : ''}` : why || (!mine ? 'Ready' : busy ? 'Press to line it up' : 'Press to cast')
  const className = classes('g-card g-spell', spellKind(spell), !mine && 'rival', (left > 0 || short > 0 || !!why) && casting < 0 && 'off', next && 'next', casting >= 0 && 'casting')
  const face = (
    <>
      {casting >= 0 ? <span className="g-fill" style={fill(casting)} /> : left > 0 && <span className="g-sweep" style={fill(Math.min(1, left / spell.cooldown))} />}
      <span className="g-card-top">
        <span className="g-card-icon">{left > 0 && casting < 0 ? <span className="g-wait num">{Math.ceil(left)}</span> : spell.icon}</span>
        {mine && <kbd>{key}</kbd>}
        <span className="g-cost num">{spell.cost}</span>
      </span>
      <span className="g-card-name">{spell.name}</span>
      <span className="g-spell-does">{briefSpell(spell)}</span>
    </>
  )
  return (
    <Tip content={<><p className="g-tip-kind">{KIND_NAME[spellKind(spell)]}</p><DescriptionView compact description={describeSpell(config, kind, spell)} /><p className="g-tip-note">{note} {mine && <kbd>{key}</kbd>}</p></>}>
      {mine
        ? <Press what={what} act={() => session.order(what)} className={className} aria-label={`${spell.name}, ${spell.cost} mana. ${briefSpell(spell)}. ${note}`}>{face}</Press>
        : <div tabIndex={0} className={className}>{face}</div>}
    </Tip>
  )
}

/** The casting menu: creatures on one side, spells on the other */
export function Cards({ who, kind }: { who: Who; kind: WizardName }) {
  const { cards, spells } = useGame((s) => s.config.wizards[kind]), Card = who === 'you' ? YourCard : RivalCard
  // Yours is shared with the keyboard. The rival's is only for looking
  const mine = useGame((s) => s.menu), [theirs, setTheirs] = useState<typeof mine>('creatures'), open = who === 'you' ? mine : theirs
  const show = (menu: typeof mine) => (who === 'you' ? useGame.setState({ menu }) : setTheirs(menu))
  const ready = useMatch((m) => spells.filter((s, i) => (m[who].cd.spells[i] ?? 0) <= 0 && m[who].mana >= s.cost && !pointless(m, m[who], s)).length, 0)
  return (
    <div className="g-menu">
      <div className="g-tabs" role="group" aria-label="Casting menu">
        <Press act={() => show('creatures')} aria-pressed={open === 'creatures'} className="g-tab">Creatures</Press>
        <Press act={() => show('spells')} aria-pressed={open === 'spells'} className="g-tab spells" aria-label={`Spells, ${ready} ready`}>Spells{ready > 0 && <i className="num">{ready}</i>}</Press>
      </div>
      <div className="g-cards">
        {open === 'creatures' ? cards.map((c, i) => <Card key={c.name} card={c} index={i} />)
          : spells.map((s, i) => <SpellCard key={s.name} who={who} kind={kind} spell={s} index={i} />)}
      </div>
    </div>
  )
}
