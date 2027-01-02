import { useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import type { WizardName } from '../../sim/config'
import { describeMana } from '../../sim/describe'
import { num } from '../../sim/engine'
import { DescriptionView, Tip } from '../Tooltip'
import { Cards, classes, fill, type Who } from './Cards'

function Health({ who }: { who: Who }) {
  const hp = useMatch((m) => Math.max(0, m[who].hp), 0), max = useMatch((m) => m[who].maxHp, 1)
  const hurt = useMatch((m) => m[who].hurtT > 0, false), shielded = useMatch((m) => m[who].shield > 0, false)
  return (
    <div className={classes('g-gauge health', hurt && 'hurt', shielded && 'shielded')} role="meter" aria-label="Health" aria-valuenow={hp} aria-valuemin={0} aria-valuemax={max}>
      <b className="num">♥ {num(hp)}</b>
      <span className="g-bar" style={{ '--n': max, '--k': Math.min(1, hp / max) } as React.CSSProperties}><i className="ghost" /><i /></span>
    </div>
  )
}

function Mana({ who, kind }: { who: Who; kind: WizardName }) {
  const c = useGame((s) => s.config)
  const mana = useMatch((m) => Math.floor(m[who].mana * 20) / 20, 0), whole = Math.floor(mana), full = whole >= c.manaCap
  return (
    <Tip content={<><DescriptionView compact description={describeMana(c, kind)} /><p className="g-tip-note">Holds up to {c.manaCap} mana</p></>}>
      <div className={classes('g-gauge mana', full && 'full')} role="meter" tabIndex={0} aria-label="Mana" aria-valuenow={whole} aria-valuemin={0} aria-valuemax={c.manaCap}>
        <b className="num">{whole}</b>
        <span className="g-bar" style={{ '--n': c.manaCap, '--k': whole / c.manaCap, '--part': mana / c.manaCap } as React.CSSProperties}><i className="part" /><i /></span>
      </div>
    </Tip>
  )
}

/** What a wizard is doing right now, and what it has lined up */
function Casting({ who, kind }: { who: Who; kind: WizardName }) {
  const def = useGame((s) => s.config.wizards[kind])
  const k = useMatch((m) => { const c = m[who].casting; return c ? Math.round((c.t / c.time) * 60) / 60 : -1 }, -1)
  const what = useMatch((m) => m[who].casting?.what ?? null, null), next = useMatch((m) => m[who].next, null)
  const named = (o: number | 'spell') => { const d = o === 'spell' ? def.spell : def.cards[o]; return `${d.icon} ${d.name}` }
  return (
    <div className={classes('g-casting', what !== null && 'busy')}>
      {what !== null && <span className="g-fill" style={fill(k)} />}
      <span>{what === null ? (who === 'you' ? 'Ready to cast' : 'Not casting') : named(what)}</span>
      {next !== null && <span className="muted">then {named(next)}</span>}
    </div>
  )
}

/** Everything about one wizard, for the space beside the field. `children` sit under the cards */
export function Side({ who, kind, children }: { who: Who; kind: WizardName; children?: React.ReactNode }) {
  const icon = useGame((s) => s.config.wizards[kind].icon)
  return (
    <section className="g-side-body" aria-label={who === 'you' ? 'You' : 'Your rival'}>
      <header className="g-who">
        <span className="g-badge" aria-hidden>{icon}</span>
        <div><h2>{kind}</h2><span>{who === 'you' ? 'You' : 'Your rival'}</span></div>
      </header>
      <Health who={who} />
      <Mana who={who} kind={kind} />
      <Casting who={who} kind={kind} />
      <Cards who={who} kind={kind} />
      {children}
    </section>
  )
}
