import { useState } from 'react'
import { useGame } from '../../game/store'
import { WIZARDS, type WizardName } from '../../sim/config'
import { type CreatureTotals, type Tally, winRate } from '../../sim/simulate'
import { cancelCheck, type Run, runCheck, useBalance } from './balanceRun'

const SIZES = [50, 200, 1000]
const pct = (n: number) => Math.round(n * 100) + '%'
const length = (t: Tally) => { const s = Math.round(t.seconds / t.matches); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

export function Balance() {
  const { running, progress, run, failed } = useBalance(), [matches, setMatches] = useState(200)
  return (
    <>
      <p className="d-note">
        Simple computer players fight each other with your numbers, every wizard against every other. This shows which wizard <b>they</b> win with. It can't tell you whether the game is fun, or fair between people.
      </p>
      <div className="d-line">
        <div className="d-segments" role="group" aria-label="How many matches">
          {SIZES.map((n) => <button key={n} aria-pressed={n === matches} disabled={running} onClick={() => setMatches(n)}>{n}</button>)}
        </div>
        {running ? <button className="quiet" onClick={cancelCheck}>Cancel</button> : <button onClick={() => void runCheck(matches)}>Run matches</button>}
      </div>
      {running && <div className="d-progress"><progress value={progress} aria-label="Balance check" /><span className="num">{pct(progress)}</span></div>}
      {failed && <p className="d-warning" role="alert">The check stopped working. Try running it again.</p>}
      {run && <Results run={run} />}
    </>
  )
}

function verdict({ current, matches }: Run) {
  const ahead = WIZARDS.find((w) => (winRate(current, w)?.low ?? 0) > 0.5)
  return ahead ? `${ahead} is ahead with these numbers` : `No clear favourite after ${matches} matches`
}

const Rate = ({ tally, wizard }: { tally: Tally; wizard: WizardName }) => {
  const r = winRate(tally, wizard)
  return r ? <><b>{(r.rate * 100).toFixed(1)}%</b><small>{pct(r.low)} to {pct(r.high)}</small></> : <>–</>
}

function Results({ run }: { run: Run }) {
  const config = useGame((s) => s.config), { current, normal } = run, columns = normal ? [current, normal] : [current]
  return (
    <div className="d-results">
      <h4>{verdict(run)}</h4>
      {config !== run.config && <p className="d-warning">The numbers have changed since this ran.</p>}
      <table className="d-table num">
        <thead><tr><th>{run.matches} matches</th><th scope="col">{normal ? 'These numbers' : 'Normal numbers'}</th>{normal && <th scope="col">Normal numbers</th>}</tr></thead>
        <tbody>
          {WIZARDS.map((w) => <tr key={w}><th scope="row">{w} wins</th>{columns.map((t, i) => <td key={i}><Rate tally={t} wizard={w} /></td>)}</tr>)}
          <tr><th scope="row">Draws</th>{columns.map((t, i) => <td key={i}>{t.draws}</td>)}</tr>
          <tr><th scope="row">Average length</th>{columns.map((t, i) => <td key={i}>{length(t)}</td>)}</tr>
        </tbody>
      </table>
      <p className="d-note">The true win rate is probably in the range shown (95% sure). More matches narrow it. Draws are left out of it, and are matches still going after 15 minutes or too crowded to finish.</p>
      <table className="d-table num">
        <thead><tr><th>Wins against</th>{WIZARDS.map((w) => <th key={w} scope="col" title={w}><span aria-hidden>{config.wizards[w].icon}</span>{w}</th>)}</tr></thead>
        <tbody>
          {WIZARDS.map((a) => (
            <tr key={a}><th scope="row">{a}</th>{WIZARDS.map((b) => { const n = current.beat[a][b] + current.beat[b][a]; return <td key={b}>{n ? pct(current.beat[a][b] / n) : '–'}</td> })}</tr>
          ))}
        </tbody>
      </table>
      {WIZARDS.map((w) => <Creatures key={w} wizard={w} run={run} />)}
      <p className="d-note">Per match that wizard is in, {normal && 'with the normal numbers underneath. '}Damage per mana counts health taken from wizards and creatures. Both sides start with your starting mana and walk at the rival's speed.</p>
    </div>
  )
}

function Creatures({ wizard, run: { current, normal } }: { wizard: WizardName; run: Run }) {
  const icons = useGame((s) => s.config).wizards[wizard].cards
  const measures: [string, (c: CreatureTotals, t: Tally) => string][] = [
    ['Summoned', (c, t) => ((c.summoned * 2) / t.matches).toFixed(1)],
    ['Damage per mana', (c) => (c.mana ? (c.damage / c.mana).toFixed(1) : '–')],
    ['Kills', (c, t) => ((c.kills * 2) / t.matches).toFixed(1)],
  ]
  return (
    <table className="d-table num">
      <thead><tr><th>{wizard}</th>{measures.map(([label]) => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>
        {icons.map(({ name, icon }) => (
          <tr key={name}>
            <th scope="row">{icon} {name}</th>
            {measures.map(([label, of]) => <td key={label}>{of(current.creatures[wizard][name], current)}{normal && <small>{of(normal.creatures[wizard][name], normal)}</small>}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
