import { type CSSProperties, useEffect, useRef, useSyncExternalStore } from 'react'
import { tally, type Tally, useRecords } from '../data/records'
import { toggleFullscreen } from '../game/input'
import { session } from '../game/session'
import { useGame } from '../game/store'
import { type CardDef, DEFAULT_CONFIG, isDefault, type WizardDef, type WizardName, WIZARDS } from '../sim/config'
import './menu/menu.css'

const record = ({ wins, losses }: Tally) => `${wins} ${wins === 1 ? 'win' : 'wins'}, ${losses} ${losses === 1 ? 'loss' : 'losses'}`

export function Menu() {
  const config = useGame((s) => s.config), picks = useRef<(HTMLButtonElement | null)[]>([])
  useMenuKeys(picks)
  return (
    <main className="m-menu">
      <header className="m-head">
        <h1>Wizard Duel</h1>
        <p>Pick your wizard. The other one is your rival.</p>
      </header>
      <TunedNotice />
      <div className="m-picks">
        {WIZARDS.map((name, i) => <Pick key={name} name={name} def={config.wizards[name]} index={i} refTo={(el) => { picks.current[i] = el }} />)}
      </div>
      <MenuBar />
    </main>
  )
}

/** 1 and 2 start a match, arrows move between the wizards */
function useMenuKeys(picks: { current: (HTMLButtonElement | null)[] }) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const { panel, devOpen } = useGame.getState()
      if (panel || devOpen || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const start = ['Digit1', 'Digit2'].indexOf(e.code), side = ['ArrowLeft', 'ArrowRight'].indexOf(e.code)
      if (side >= 0) picks.current[side]?.focus()
      if (start < 0) return
      e.stopPropagation() // or the match it starts would take the same press as a summon
      session.start(WIZARDS[start])
    }
    addEventListener('keydown', down, true)
    return () => removeEventListener('keydown', down, true)
  }, [picks])
}

interface PickProps { name: WizardName; def: WizardDef; index: number; refTo: (el: HTMLButtonElement | null) => void }

function Pick({ name, def, index, refTo }: PickProps) {
  const { gather, spell, cards } = def, matches = useRecords((s) => s.matches), played = tally(matches, name)
  return (
    <button
      ref={refTo} className={`m-pick m-${gather.style}`} style={{ '--accent': spell.col } as CSSProperties}
      aria-label={`Play ${name}`} aria-describedby={`m-about-${name}`} onClick={() => session.start(name)}
    >
      <span className="m-hero" aria-hidden>{def.icon}</span>
      <span className="m-about" id={`m-about-${name}`}>
        <span className="m-title">
          <span className="m-name">{name}</span>
          {played.wins + played.losses > 0 && <span className="m-played num">{record(played)}</span>}
        </span>
        <span className="m-lineup">{cards.map((c) => <Creature key={c.name} card={c} />)}</span>
        <span className="m-ways">
          <span><i className="m-gem" aria-hidden />{gather.hint}</span>
          <span><i aria-hidden>{spell.icon}</i>{spell.name}: {spell.effect === 'fast' ? 'creatures walk twice as fast' : 'creatures take half damage'}</span>
        </span>
      </span>
      <span className="m-play" aria-hidden>Play<span className="m-play-who">&nbsp;{name}</span><kbd>{index + 1}</kbd></span>
    </button>
  )
}

/** Drawn to scale with the others, as on the field */
const Creature = ({ card }: { card: CardDef }) => (
  <span className="m-creature">
    <span className="m-disc" style={{ '--size': card.size } as CSSProperties} aria-hidden>{card.icon}</span>
    <span>{card.name}</span>
  </span>
)

function TunedNotice() {
  const config = useGame((s) => s.config), cheats = useGame((s) => s.cheats), speed = useGame((s) => s.speed)
  const changed = [
    !isDefault(config) && 'changed numbers',
    Object.values(cheats).some(Boolean) && 'cheats on',
    speed !== 1 && `${speed}× speed`,
  ].filter(Boolean)
  if (!changed.length) return null
  const reset = () => { session.setConfig(DEFAULT_CONFIG); session.clearCheats(); session.setSpeed(1) }
  return (
    <div className="m-tuned" role="status">
      <span>Dev mode: {changed.join(', ')}. Matches won’t count towards your record.</span>
      <button onClick={reset}>Back to normal</button>
    </div>
  )
}

function MenuBar() {
  const { online, account, matches } = useRecords(), total = tally(matches)
  return (
    <nav className="m-bar" aria-label="Menu">
      <button className="m-account" onClick={() => session.openPanel('account')}>
        <b>{account?.name ?? (online ? 'Sign in' : 'Your record')}</b>
        <span className="num">{total.wins + total.losses ? record(total) : 'No matches yet'}</span>
      </button>
      <button className="quiet" onClick={() => session.openPanel('history')}>Match history</button>
      <button className="quiet" onClick={() => session.openPanel('codex')}>Guide</button>
      <FullscreenButton />
      <button className="m-dev" onClick={() => useGame.setState({ devOpen: true })}>Dev mode<kbd>`</kbd></button>
    </nav>
  )
}

const onFullscreen = (f: () => void) => {
  document.addEventListener('fullscreenchange', f)
  return () => document.removeEventListener('fullscreenchange', f)
}

function FullscreenButton() {
  const full = useSyncExternalStore(onFullscreen, () => !!document.fullscreenElement)
  if (!document.fullscreenEnabled) return null
  return <button className="quiet m-desktop" onClick={toggleFullscreen}>{full ? 'Leave full screen' : 'Full screen'}<kbd>F</kbd></button>
}
