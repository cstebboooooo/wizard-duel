import { useEffect, useRef, useState } from 'react'
import { tally, useRecords } from '../data/records'
import { session } from '../game/session'
import { type MatchResult, useGame } from '../game/store'
import { clock, configOf } from './stats/format'
import { Rating } from './stats/Rating'
import { StatsView } from './stats/StatsView'
import './stats/stats.css'
import { useDialog } from './stats/useDialog'

/** Long enough to see the fight end */
const WAIT = 1000
/** Taps meant for the fight land here, so the first ones don't count */
const DEAF = 500

/** The last match whose stats have already come up, so closing a panel over them doesn't make you wait again */
let seen = ''

export function PostGame() {
  const result = useGame((s) => s.lastResult), [ready, setReady] = useState(result?.id === seen)
  useEffect(() => {
    if (ready) return
    const timer = setTimeout(() => setReady(true), WAIT)
    return () => clearTimeout(timer)
  }, [ready])
  return result && ready ? <Summary result={result} /> : null
}

function Summary({ result }: { result: MatchResult }) {
  const dialog = useDialog(), since = useRef(performance.now())
  const matches = useRecords((s) => s.matches), match = matches.find((m) => m.id === result.id) ?? result
  const { wins, losses } = tally(matches, result.hero), { wizards } = configOf(result), won = result.outcome === 'win'
  useEffect(() => {
    if (seen === result.id) since.current = -DEAF
    seen = result.id
  }, [result.id])
  return (
    <div className="layer s-layer" onClickCapture={(e) => { if (performance.now() - since.current < DEAF) { e.preventDefault(); e.stopPropagation() } }}>
      <div className="sheet wide s-sheet" {...dialog} aria-labelledby="s-title">
        <header className="s-head">
          <span className="s-faces" aria-hidden>{wizards[result.hero].icon}<small>vs</small>{wizards[result.rival].icon}</span>
          <div>
            <h2 id="s-title">{won ? 'You won' : 'You lost'}</h2>
            <p className="muted num">
              {result.hero} against {result.rival}, {clock(result.duration)}
              {wins + losses > 0 && <>. <span className="s-nowrap">{result.hero} record: {wins}–{losses}</span></>}
            </p>
          </div>
        </header>
        <div className="s-body"><StatsView result={result} /></div>
        <footer className="s-foot">
          <Rating key={result.id} match={match} />
          <div className="s-actions">
            <button data-autofocus onClick={session.restart}>Play again</button>
            {result.rival !== result.hero && <button className="quiet" onClick={session.switchSides}>Play as {result.rival}</button>}
            <button className="quiet" onClick={session.quit}>Menu</button>
          </div>
        </footer>
      </div>
    </div>
  )
}
