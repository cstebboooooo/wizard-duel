// Everything worth knowing about one match. Used right after a fight and for any past one
import { useState } from 'react'
import { hasStats } from '../../data/records'
import type { MatchResult } from '../../game/store'
import type { Config, WizardName } from '../../sim/config'
import type { CardStats, SideStats } from '../../sim/types'
import { cardNamed, iconNamed, changes, configOf, plain, totalDamage } from './format'
import './stats.css'
import { TimeChart } from './TimeChart'

type Who = 'you' | 'foe'

/** Damage to the wizard, then to creatures, against a shared scale */
function DamageBar({ who, toWizard, toCreatures, scale }: { who: Who; toWizard: number; toCreatures: number; scale: number }) {
  const part = (n: number, kind: string) => n > 0 && <i className={`s-${kind}`} style={{ width: `${(n / scale) * 100}%` }} />
  return <span className={`s-bar s-${who}`} aria-hidden>{part(toWizard, 'wizard')}{part(toCreatures, 'creatures')}</span>
}

function Headline({ who, stats, icon, name, scale }: { who: Who; stats: SideStats; icon: string; name: string; scale: number }) {
  return (
    <div className={`s-dealt s-${who}`}>
      <div className="s-who">{who === 'you' ? 'You' : 'They'} dealt</div>
      <div className="s-big">{plain(Math.round(totalDamage(stats) * 10) / 10)}</div>
      <div className="s-dealt-bar">
        <span className="muted">{icon} {name}</span>
        <DamageBar who={who} toWizard={stats.toWizard} toCreatures={stats.toCreatures} scale={scale} />
        <span className="s-split num">
          <span className="s-swatch s-wizard"><b>{plain(stats.toWizard)}</b> to {who === 'you' ? 'their wizard' : 'you'}</span>
          <span className="s-swatch s-creatures"><b>{plain(stats.toCreatures)}</b> to {who === 'you' ? 'their' : 'your'} creatures</span>
        </span>
      </div>
    </div>
  )
}

const summoned = (s: SideStats) => Object.values(s.byCard).reduce((n, c) => n + c.summoned, 0)
const ROWS: { label: string; of: (s: SideStats) => number }[] = [
  { label: 'Kills', of: (s) => s.kills },
  { label: 'Creatures summoned', of: summoned },
  { label: 'Mana gathered', of: (s) => Math.round(s.manaGathered * 10) / 10 },
  { label: 'Mana spent', of: (s) => s.manaSpent },
  { label: 'Hits shielded', of: (s) => s.hitsShielded },
  { label: 'Hits soaked by armor', of: (s) => s.hitsArmored },
  { label: 'Missed attacks', of: (s) => s.misses },
  { label: 'Shields', of: (s) => s.shields },
  { label: 'Shockwaves', of: (s) => s.blasts },
  { label: 'Spells', of: (s) => s.spells },
]

function Versus({ you, foe }: { you: SideStats; foe: SideStats }) {
  return (
    <table className="s-versus num">
      <thead><tr><th scope="col">You</th><th scope="col"><span className="s-hidden">Stat</span></th><th scope="col">Rival</th></tr></thead>
      <tbody>
        {ROWS.map(({ label, of }) => {
          const a = of(you), b = of(foe), width = (n: number) => `calc((100% - 3em) * ${n / Math.max(a, b, 1)})`
          return (
            <tr key={label}>
              <td><span className="s-side s-you"><i style={{ width: width(a) }} /><b>{plain(a)}</b></span></td>
              <th scope="row">{label}</th>
              <td><span className="s-side s-foe"><b>{plain(b)}</b><i style={{ width: width(b) }} /></span></td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

const damageOf = (c: CardStats) => c.toWizard + c.toCreatures

function Cards({ who, kind, stats, config, scale }: { who: Who; kind: WizardName; stats: SideStats; config: Config; scale: number }) {
  const cards = Object.entries(stats.byCard).sort(([, a], [, b]) => damageOf(b) - damageOf(a) || b.summoned - a.summoned)
  const unused = config.wizards[kind].cards.filter((c) => !stats.byCard[c.name]?.summoned)
  return (
    <section>
      <h4><span className={`s-key s-${who}`}>{who === 'you' ? 'Yours' : 'Theirs'}</span></h4>
      {cards.length > 0 && (
        <table className="s-cards num">
          <thead>
            <tr><th scope="col">Creature</th><th scope="col">Played</th><th scope="col" className="s-wide">Damage</th><th scope="col">Kills</th><th scope="col">Per mana</th></tr>
          </thead>
          <tbody>
            {cards.map(([name, c]) => {
              const def = cardNamed(config, name), mana = (def?.cost ?? 0) * c.summoned
              return (
                <tr key={name}>
                  <th scope="row">{iconNamed(config, name)} {name}</th>
                  <td>{def ? c.summoned : '–'}</td>
                  <td className="s-wide"><span className="s-amount"><b>{plain(damageOf(c))}</b><DamageBar who={who} {...c} scale={scale} /></span></td>
                  <td>{c.kills}</td>
                  <td>{def ? (mana ? (damageOf(c) / mana).toFixed(1) : '–') : name === 'Shockwave' || name === 'Whack' ? 'free' : '–'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {unused.length > 0 && <p className="muted s-small">Never summoned: {unused.map((c) => `${c.icon} ${c.name}`).join(', ')}</p>}
    </section>
  )
}

function Tuned({ result }: { result: MatchResult }) {
  const changed = [...result.tweaks, ...(result.config ? changes(result.config) : [])]
  return (
    <div className="s-tuned">
      <b>Tuned match.</b> It didn't count towards the record.
      <ul>{changed.map((c) => <li key={c}>{c}</li>)}</ul>
    </div>
  )
}

export function StatsView({ result }: { result: MatchResult }) {
  const [at, setAt] = useState<number | null>(null)
  if (!hasStats(result)) return <p className="muted">Only the result of this one was kept. Detailed stats are saved for your newest matches.</p>
  const { you, foe, timeline } = result.stats, config = configOf(result)
  const scale = Math.max(totalDamage(you), totalDamage(foe), 1)
  const cardScale = Math.max(1, ...[you, foe].flatMap((s) => Object.values(s.byCard).map(damageOf)))
  return (
    <div className="s-stats">
      <section>
        <h3>Damage</h3>
        <div className="s-headline">
          <Headline who="you" stats={you} icon={config.wizards[result.hero].icon} name={result.hero} scale={scale} />
          <Headline who="foe" stats={foe} icon={config.wizards[result.rival].icon} name={result.rival} scale={scale} />
        </div>
      </section>
      {!result.official && <Tuned result={result} />}
      {timeline.length > 1 && (
        <section>
          <h3>How it went</h3>
          <div className="s-pair">
            <TimeChart title="Wizard health" samples={timeline} value="hp" at={at} onAt={setAt} />
            <TimeChart title="Damage dealt" samples={timeline} value="dealt" at={at} onAt={setAt} />
          </div>
        </section>
      )}
      <section>
        <h3>What pulled its weight</h3>
        <div className="s-pair">
          <Cards who="you" kind={result.hero} stats={you} config={config} scale={cardScale} />
          <Cards who="foe" kind={result.rival} stats={foe} config={config} scale={cardScale} />
        </div>
      </section>
      <section>
        <h3>Side by side</h3>
        <Versus you={you} foe={foe} />
      </section>
    </div>
  )
}
