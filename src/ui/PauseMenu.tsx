import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { session } from '../game/session'
import { useGame } from '../game/store'
import type { WizardName } from '../sim/config'
import './menu/menu.css'
import { useDialog } from './menu/useDialog'

export function PauseMenu() {
  const [looking, setLooking] = useState(false)
  return looking ? <LookingPill onMenu={() => setLooking(false)} /> : <PauseSheet onLook={() => setLooking(true)} />
}

/** All that's left on screen while looking around, so the field can be hovered */
function LookingPill({ onMenu }: { onMenu: () => void }) {
  const resume = useRef<HTMLButtonElement>(null)
  useEffect(() => resume.current?.focus(), [])
  return (
    <div className="m-pill" role="group" aria-label="Paused">
      <button ref={resume} onClick={session.resume}>Resume</button>
      <button className="quiet" onClick={onMenu}>Menu</button>
    </div>
  )
}

function PauseSheet({ onLook }: { onLook: () => void }) {
  const hero = useGame((s) => s.hero)!, rival = useGame((s) => s.rival)!, { ref, trapTab } = useDialog<HTMLDivElement>()
  const onKeyDown = (e: KeyboardEvent) => {
    trapTab(e)
    const way = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!way) return
    const all = [...ref.current!.querySelectorAll('button')], at = all.indexOf(document.activeElement as HTMLButtonElement)
    all[(at + way + all.length) % all.length].focus()
  }
  return (
    <div className="layer m-pause">
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby="m-paused" tabIndex={-1} onKeyDown={onKeyDown}>
        <h2 id="m-paused">Paused</h2>
        <div className="m-pause-body">
          <div className="m-actions">
            <button data-first onClick={session.resume}>Resume</button>
            <button className="quiet" onClick={onLook}>Look at the field</button>
            <button className="quiet" onClick={() => session.openPanel('codex')}>Guide</button>
            <button className="quiet" onClick={session.restart}>Restart</button>
            <button className="quiet" onClick={session.switchSides}>Switch to {rival}</button>
            <button className="quiet" onClick={session.quit}>Quit to menu</button>
          </div>
          <Controls hero={hero} />
        </div>
      </div>
    </div>
  )
}

function Controls({ hero }: { hero: WizardName }) {
  const { spells, cards } = useGame((s) => s.config).wizards[hero]
  const keys: [string[], string][] = [
    [['W', 'A', 'S', 'D'], 'Walk, or use the arrows'],
    [cards.map((_, i) => String(i + 1)), 'Summon'],
    [['Q'], 'Shield, while held'],
    [['C'], 'Whack'],
    [['E'], 'Shockwave'],
    [spells.map((_, i) => String(i + 5)), 'Cast a spell'],
    [['R'], 'Creatures or spells'],
    [['X'], 'Unqueue the last one'],
    [['P', 'Esc'], 'Pause and resume'],
    [['T'], 'Tooltips on or off'],
    [['F'], 'Full screen'],
    [['`'], 'Dev mode'],
  ]
  return (
    <section className="m-controls" aria-labelledby="m-controls">
      <h3 id="m-controls">Keys</h3>
      <dl>
        {keys.map(([caps, does]) => <div key={does}><dt>{caps.map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{does}</dd></div>)}
      </dl>
    </section>
  )
}
