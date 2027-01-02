import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { hasStats, tally, useRecords } from '../data/records'
import { session } from '../game/session'
import type { MatchResult } from '../game/store'
import { DEFAULT_CONFIG, WIZARDS } from '../sim/config'
import { clock, configOf, plain, totalDamage, when } from './stats/format'
import { Rating } from './stats/Rating'
import { StatsView } from './stats/StatsView'
import './stats/stats.css'
import { useDialog } from './stats/useDialog'

function Fun({ label, matches }: { label: string; matches: MatchResult[] }) {
  const rated = matches.filter((m) => m.rating !== null), up = rated.filter((m) => m.rating === 1).length
  return (
    <div>
      <dt>{label}</dt>
      <dd>{rated.length ? <>{Math.round((up / rated.length) * 100)}% <small>👍 {up} of {rated.length} rated</small></> : <small>None rated yet</small>}</dd>
    </div>
  )
}

function Record({ label, matches, hero }: { label: string; matches: MatchResult[]; hero?: (typeof WIZARDS)[number] }) {
  const { wins, losses } = tally(matches, hero)
  return <div><dt>{label}</dt><dd>{wins}–{losses} <small>won–lost</small></dd></div>
}

function Row({ match: m, onOpen }: { match: MatchResult; onOpen: () => void }) {
  const won = m.outcome === 'win'
  return (
    <li>
      <button className="s-row num" data-match={m.id} onClick={onOpen}>
        <span className="s-row-icon" aria-hidden>{configOf(m).wizards[m.hero].icon}</span>
        <span className="s-row-main">
          <b className={won ? 's-won' : 's-lost'}>{won ? 'Won' : 'Lost'}</b> as {m.hero}{!m.official && <em>Tuned</em>}
          <small>{when(m.playedAt)}, {clock(m.duration)}</small>
        </span>
        <span className="s-row-damage">
          {hasStats(m) && <>
            <small>Damage</small>
            <span className="s-key s-you">You <b>{plain(totalDamage(m.stats.you))}</b></span>
            <span className="s-key s-foe">Rival <b>{plain(totalDamage(m.stats.foe))}</b></span>
          </>}
        </span>
        <span className="s-row-fun" title={m.note || undefined}>
          {m.rating === null ? <span className="muted" aria-label="Not rated">–</span> : m.rating === 1 ? <span role="img" aria-label="Fun">👍</span> : <span role="img" aria-label="Not fun">👎</span>}
        </span>
        {m.note && <q className="s-row-note">{m.note}</q>}
      </button>
    </li>
  )
}

export function History() {
  const { matches, status, error } = useRecords(), [openId, setOpenId] = useState<string | null>(null)
  const dialog = useDialog(), body = useRef<HTMLDivElement>(null), cameFrom = useRef<string | null>(null), listScroll = useRef(0)
  const open = matches.find((m) => m.id === openId)

  const show = (id: string) => { listScroll.current = body.current?.scrollTop ?? 0; cameFrom.current = id; setOpenId(id) }
  useEffect(() => {
    if (!cameFrom.current) return
    // Going in starts at the top; coming back returns to the same row
    if (body.current) body.current.scrollTop = openId ? 0 : listScroll.current
    const next = openId ? '[data-back]' : `[data-match="${cameFrom.current}"]`
    dialog.ref.current?.querySelector<HTMLElement>(next)?.focus({ preventScroll: true })
  }, [openId])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation() // one level at a time: from a match back to the list, then out
      setOpenId(null)
    } else dialog.onKeyDown(e)
  }

  return (
    <div className="layer s-layer">
      <div className="sheet wide s-sheet" {...dialog} onKeyDown={onKeyDown} aria-labelledby="s-title">
        <header className="s-head">
          {open && <button className="quiet" data-back onClick={() => setOpenId(null)}>← All matches</button>}
          <div>
            <h2 id="s-title">{open ? `${open.outcome === 'win' ? 'Won' : 'Lost'} as ${open.hero}` : 'Match history'}</h2>
            {open && <p className="muted num">Against {open.rival}, {clock(open.duration)}, {when(open.playedAt)}</p>}
          </div>
          <button className="quiet s-close" data-autofocus onClick={session.closePanel}>Close</button>
        </header>
        <div className="s-body" ref={body}>
          {open ? <StatsView key={open.id} result={open} /> : (
            <>
              {status === 'error' && <p className="s-tuned" role="alert">{error ?? "Couldn't load your matches."}</p>}
              {matches.length ? (
                <>
                  <dl className="s-totals">
                    <Record label="Overall" matches={matches} />
                    {WIZARDS.map((w) => <Record key={w} label={`${DEFAULT_CONFIG.wizards[w].icon} ${w}`} matches={matches} hero={w} />)}
                    <Fun label="Fun, usual rules" matches={matches.filter((m) => m.official)} />
                    <Fun label="Fun, tuned" matches={matches.filter((m) => !m.official)} />
                  </dl>
                  <ul className="s-list">{matches.map((m) => <Row key={m.id} match={m} onOpen={() => show(m.id)} />)}</ul>
                </>
              ) : (
                <div className="s-empty">
                  <p aria-hidden>{WIZARDS.map((w) => DEFAULT_CONFIG.wizards[w].icon).join(' ')}</p>
                  <h3>{status === 'loading' ? 'Loading your matches…' : 'No matches yet'}</h3>
                  {status !== 'loading' && <p className="muted">Finish a duel and it shows up here, with who won, the damage on both sides and whether it was fun.</p>}
                </div>
              )}
            </>
          )}
        </div>
        {open && <footer className="s-foot"><Rating key={open.id} match={open} /></footer>}
      </div>
    </div>
  )
}
