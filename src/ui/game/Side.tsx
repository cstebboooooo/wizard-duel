import { useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import type { WizardName } from '../../sim/config'
import { describeMana, describePassive } from '../../sim/describe'
import { num } from '../../sim/engine'
import { DescriptionView, Tip } from '../Tooltip'
import { Cards, classes, type Who } from './Cards'
import { Casting, Line } from './Line'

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

/** Everything about one wizard, for the space beside the field. `children` sit under the cards */
export function Side({ who, kind, children }: { who: Who; kind: WizardName; children?: React.ReactNode }) {
  const config = useGame((s) => s.config), { icon, passive } = config.wizards[kind]
  return (
    <section className="g-side-body" aria-label={who === 'you' ? 'You' : 'Your rival'}>
      <header className="g-who">
        <span className="g-badge" aria-hidden>{icon}</span>
        <div>
          <h2>{kind}</h2><span>{who === 'you' ? 'You' : 'Your rival'}</span>
          <Tip content={<DescriptionView compact description={describePassive(config, kind)} />}><span className="g-passive" tabIndex={0}>{passive.icon} {passive.name}</span></Tip>
        </div>
      </header>
      <Health who={who} />
      <Mana who={who} kind={kind} />
      {who === 'you' ? <Line kind={kind} /> : <Casting who="foe" kind={kind} />}
      <Cards who={who} kind={kind} />
      {children}
    </section>
  )
}
