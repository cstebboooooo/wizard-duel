import { type MouseEvent, type ReactNode, useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import { presets, usePresets } from '../../game/presets'
import { session } from '../../game/session'
import { useGame } from '../../game/store'
import { WIZARDS } from '../../sim/config'
import { changesIn, fullLabel, GROUPS, inGroup, type Tunable, TUNABLES, warnings } from '../../sim/tunables'
import { Balance } from './Balance'
import './dev.css'
import { FieldTools, QuickToggles } from './MatchTools'
import { NumberRow } from './NumberRow'
import { Sharing } from './Sharing'
import { useDev } from './state'
import { WizardNumbers } from './WizardNumbers'

// Pressing a button shouldn't take the keyboard away from the match, but should finish whatever was being typed
function keepFocus(e: MouseEvent) {
  if (!(e.target as Element).closest('button')) return
  e.preventDefault()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}

/** Docked beside the match (below it on phones). dev.css shrinks #root to make room, which is why this sits outside it */
export function DevPanel() {
  const config = useGame((s) => s.config), playing = useGame((s) => s.phase !== 'menu'), { search, onlyChanged, folded } = useDev()
  const changed = Object.keys(changesIn(config))
  // The field measures itself when the window changes size
  useEffect(() => { dispatchEvent(new Event('resize')); return () => void requestAnimationFrame(() => dispatchEvent(new Event('resize'))) }, [folded])
  const close = () => useGame.setState({ devOpen: false })
  return createPortal(
    <aside className={'d-panel' + (folded ? ' folded' : '')} aria-label="Dev mode" onMouseDown={keepFocus}>
      <header>
        <div className="d-title">
          <h2>Dev mode</h2>
          {playing && <button className="quiet" onClick={session.restart}>Restart</button>}
          <button className="quiet d-fold" onClick={() => useDev.setState({ folded: !folded })}>{folded ? 'Unfold' : 'Fold'}</button>
          <button className="quiet" aria-label="Close dev mode" onClick={close}>Close</button>
        </div>
        <input type="search" aria-label="Search the numbers" placeholder="Search the numbers" value={search} onChange={(e) => useDev.setState({ search: e.target.value })} />
        <ChangedBar changed={changed.length} />
      </header>
      <div className="d-body">
        {warnings(config).map((w) => <p key={w} className="d-warning" role="status">{w}</p>)}
        {search.trim() || onlyChanged ? <Found search={search} changed={onlyChanged ? changed : null} /> : <Sections />}
      </div>
    </aside>,
    document.body,
  )
}

function ChangedBar({ changed }: { changed: number }) {
  const onlyChanged = useDev((s) => s.onlyChanged), config = useGame((s) => s.config), undo = usePresets((s) => s.undo)
  return (
    <div className="d-changed">
      <button className="d-chip" aria-pressed={onlyChanged} disabled={!changed && !onlyChanged} onClick={() => useDev.setState({ onlyChanged: !onlyChanged })}>{changed} changed</button>
      {undo?.after === config && <button className="d-link" onClick={presets.undo}>Undo</button>}
      <button className="d-link" disabled={!changed} onClick={() => presets.apply({})}>Reset all</button>
    </div>
  )
}

const KEEP = 'Changes apply right away, but creatures already on the field keep their old numbers.'

function Sections() {
  return (
    <>
      <Section title="Quick toggles"><QuickToggles /></Section>
      <Section title="Presets and sharing"><Sharing /></Section>
      <Section title="Spawn and end"><FieldTools /></Section>
      <Section title="Balance check"><Balance /></Section>
      <h3>Numbers</h3>
      <p className="d-note">{KEEP}</p>
      {WIZARDS.map((w) => <Section key={w} title={w} items={inGroup(w)}><WizardNumbers wizard={w} /></Section>)}
      {GROUPS.map((g) => <Section key={g} title={g} items={inGroup(g)}><Rows items={inGroup(g)} /></Section>)}
    </>
  )
}

const Rows = ({ items }: { items: Tunable[] }) => items.map((t) => <NumberRow key={t.path} tunable={t} />)

function Section({ title, items = [], children }: { title: string; items?: Tunable[]; children: ReactNode }) {
  const open = useDev((s) => !!s.open[title]), id = useId(), config = useGame((s) => s.config), all = changesIn(config)
  const changed = items.filter((t) => t.path in all).length
  return (
    <section className="d-section">
      <h3><button aria-expanded={open} aria-controls={id} onClick={() => useDev.setState((s) => ({ open: { ...s.open, [title]: !open } }))}>{title}{changed > 0 && <span className="d-tag">{changed} changed</span>}</button></h3>
      {open && <div id={id} className="d-section-body">{children}</div>}
    </section>
  )
}

function Found({ search, changed }: { search: string; changed: string[] | null }) {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (...text: string[]) => words.every((w) => text.join(' ').toLowerCase().includes(w))
  const byName = (t: Tunable) => matches(t.group, fullLabel(t))
  const found = TUNABLES.filter((t) => (!changed || changed.includes(t.path)) && matches(t.group, fullLabel(t), t.hint)).sort((a, b) => Number(byName(b)) - Number(byName(a)))
  const groups = [...new Set(found.map((t) => t.group))]
  return (
    <>
      {changed && <p className="d-note">Only showing numbers you changed. <button className="d-link" onClick={() => useDev.setState({ onlyChanged: false })}>Show everything</button></p>}
      {found.length > 0 ? <p className="d-note">{KEEP}</p> : <p className="d-note">{changed && !words.length ? 'Nothing is changed.' : 'No number matches that.'}</p>}
      {groups.map((g) => <div key={g}><h4>{g}</h4><Rows items={found.filter((t) => t.group === g)} /></div>)}
    </>
  )
}
