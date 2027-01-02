import { session } from '../../game/session'
import { useGame } from '../../game/store'
import { WIZARDS, type WizardName } from '../../sim/config'
import { clamp, spawn } from '../../sim/engine'
import type { Cheats, Match, Side } from '../../sim/types'

const CHEATS: [keyof Cheats, string, string][] = [
  ['infiniteMana', 'Infinite mana', 'Yours is always full'],
  ['noCooldowns', 'No cooldowns', 'Yours are always ready'],
  ['invincible', 'Invincible', 'You take no damage'],
  ['idleFoe', 'Idle rival', 'The computer does nothing'],
]
const SPEEDS = [0.25, 0.5, 1, 1.25, 1.5, 2, 4]

function Toggle({ label, hint, on, flip }: { label: string; hint: string; on: boolean; flip: () => void }) {
  return (
    <button className="d-toggle" role="switch" aria-checked={on} onClick={flip}>
      <i aria-hidden /><span><b>{label}</b><small>{hint}</small></span>
    </button>
  )
}

const useLive = () => useGame((s) => s.phase === 'playing' || s.phase === 'paused')

export function QuickToggles() {
  const cheats = useGame((s) => s.cheats), speed = useGame((s) => s.speed), hitboxes = useGame((s) => s.showHitboxes)
  const paused = useGame((s) => s.phase === 'paused'), live = useLive()
  return (
    <>
      <div className="d-toggles">
        {CHEATS.map(([key, label, hint]) => <Toggle key={key} label={label} hint={hint} on={cheats[key]} flip={() => session.setCheats({ [key]: !cheats[key] })} />)}
        <Toggle label="Show hitboxes" hint="Sizes and ranges" on={hitboxes} flip={() => useGame.setState({ showHitboxes: !hitboxes })} />
      </div>
      {hitboxes && (
        <p className="d-legend">
          <span style={{ color: '#0f0' }}>Body</span><span style={{ color: '#ff0' }}>Strike reach</span><span style={{ color: '#a9b4cf' }}>Sight</span>
          <span style={{ color: '#0ff' }}>Pick-up</span><span style={{ color: '#ffd454' }}>Whack</span><span style={{ color: '#ff5fff' }}>Shockwave</span>
        </p>
      )}
      <div className="d-line">
        <span id="d-speed">Game speed</span>
        <div className="d-segments" role="group" aria-labelledby="d-speed">
          {SPEEDS.map((s) => <button key={s} aria-pressed={s === speed} onClick={() => session.setSpeed(s)}>{s}×</button>)}
        </div>
      </div>
      <div className="d-buttons">
        <button className="quiet" disabled={!live} onClick={session.togglePause}>{paused ? 'Resume' : 'Pause'}</button>
        <button className="quiet" disabled={!paused} onClick={session.stepFrame}>Step one frame</button>
      </div>
    </>
  )
}

/** Somewhere open in that side's half */
const spot = (side: Side, size: number) => ({ x: clamp(60 + Math.random() * 240, size, 360 - size), y: 270 + side * (size + 20) })

function end(change: (m: Match) => void) {
  session.tamper(change)
  session.resume() // the match only notices once it moves
}

export function FieldTools() {
  const live = useLive(), { wizards } = useGame((s) => s.config)
  const add = (side: Side, w: WizardName, i: number) => session.tamper((m) => void spawn(m, side, w, i, spot(side, wizards[w].cards[i].size)))
  return (
    <>
      {!live && <p className="d-note">Start a match to use these.</p>}
      <ul className="d-spawn">
        {WIZARDS.flatMap((w) => wizards[w].cards.map((c, i) => (
          <li key={c.name}>
            <span>{c.icon} {c.name}</span>
            <button className="d-you" disabled={!live} aria-label={`Add a ${c.name} for you`} onClick={() => add(1, w, i)}>Yours</button>
            <button className="d-foe" disabled={!live} aria-label={`Add a ${c.name} for the rival`} onClick={() => add(-1, w, i)}>Rival's</button>
          </li>
        )))}
      </ul>
      <div className="d-buttons">
        <button className="quiet" disabled={!live} onClick={() => session.tamper((m) => { m.units = [] })}>Clear the field</button>
        <button className="quiet" disabled={!live} onClick={() => end((m) => { m.foe.hp = 0 })}>Win now</button>
        <button className="quiet" disabled={!live} onClick={() => end((m) => { m.you.hp = 0 })}>Lose now</button>
      </div>
    </>
  )
}
