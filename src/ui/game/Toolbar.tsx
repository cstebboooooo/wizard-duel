import { type ReactNode, useSyncExternalStore } from 'react'
import { toggleFullscreen } from '../../game/input'
import { session, useMatch } from '../../game/session'
import { toggleTips, useGame } from '../../game/store'
import { Tip } from '../Tooltip'

const ICONS = {
  pause: 'M8 5v14M16 5v14',
  play: 'M8 5l11 7-11 7z',
  restart: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5',
  grow: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  shrink: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  tips: 'M4 5h16v11h-9l-4 4v-4H4zM8 9h8M8 12h5',
  noTips: 'M4 5h16v11h-9l-4 4v-4H4zM3 2l18 19',
  book: 'M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14c-3-.5-6 0-8 1.5zM12 6v14',
}

const onFullscreen = (f: () => void) => { document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f) }

function Tool({ icon, label, hotkey, tip, act }: { icon: keyof typeof ICONS; label: string; hotkey?: string; tip: ReactNode; act: () => void }) {
  const tips = useGame((s) => s.tips)
  return (
    <Tip side="bottom" content={<p>{tip} {hotkey && <kbd>{hotkey}</kbd>}</p>}>
      {/* A pointer never leaves focus here, or Space and Enter would press the button again during play */}
      <button type="button" className={`quiet g-tool g-tool-${icon}`} aria-label={label} title={tips ? undefined : label} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { if (e.detail) e.currentTarget.blur(); act() }}>
        <svg viewBox="0 0 24 24" aria-hidden><path d={ICONS[icon]} /></svg><span>{label}</span>
      </button>
    </Tip>
  )
}

export function Toolbar() {
  const phase = useGame((s) => s.phase), paused = phase === 'paused', full = useSyncExternalStore(onFullscreen, () => !!document.fullscreenElement)
  const tips = useGame((s) => s.tips), tuned = useMatch(() => !session.official, false)
  return (
    <nav className="g-tools" aria-label="Match">
      {phase !== 'over' && <Tool icon={paused ? 'play' : 'pause'} label={paused ? 'Resume' : 'Pause'} hotkey="Space" tip={paused ? 'Carry on' : 'Hold the fight still'} act={session.togglePause} />}
      <Tool icon="restart" label="Restart" tip="Start this duel over" act={session.restart} />
      <Tool icon="book" label="Guide" tip="Look up every creature and power. Pauses the match" act={() => session.openPanel('codex')} />
      <Tool icon={tips ? 'tips' : 'noTips'} label={tips ? 'Hide tooltips' : 'Show tooltips'} hotkey="T" tip="Stop these boxes popping up" act={toggleTips} />
      {document.fullscreenEnabled && <Tool icon={full ? 'shrink' : 'grow'} label={full ? 'Exit full screen' : 'Full screen'} hotkey="F" tip={full ? 'Back to a window' : 'Fill the whole screen'} act={toggleFullscreen} />}
      {tuned && (
        <Tip side="bottom" content={<p>Played with changed numbers, cheats or speed, so this match won't count towards your record.</p>}>
          <span className="g-tuned" tabIndex={0}>Tuned</span>
        </Tip>
      )}
    </nav>
  )
}
