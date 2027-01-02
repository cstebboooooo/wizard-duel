import { useEffect, useRef, useSyncExternalStore } from 'react'
import { tally, type Tally, useRecords } from '../data/records'
import { toggleFullscreen } from '../game/input'
import { session } from '../game/session'
import { useGame } from '../game/store'
import { DEFAULT_CONFIG, isDefault, type WizardDef, type WizardName, WIZARDS } from '../sim/config'
import { briefPassive } from '../sim/describe'
import './menu/menu.css'

const record = ({ wins, losses }: Tally) => `${wins} ${wins === 1 ? 'win' : 'wins'}, ${losses} ${losses === 1 ? 'loss' : 'losses'}`

export function Menu() {
  const config = useGame((s) => s.config), picks = useRef<(HTMLButtonElement | null)[]>([])
  useMenuKeys(picks)
  return (
    <main className="m-menu">
      <header className="m-head">
        <h1>Wizard Duel</h1>
        <Rival />
      </header>
      <TunedNotice />
      <p className="m-ask">Pick your wizard to start</p>
      <div className="m-picks">
        {WIZARDS.map((name, i) => <Pick key={name} name={name} def={config.wizards[name]} index={i} refTo={(el) => { picks.current[i] = el }} />)}
      </div>
      <MenuBar />
    </main>
  )
}

/** Who to fight. A surprise unless you choose */
function Rival() {
  const { wizards } = useGame((s) => s.config), pick = useGame((s) => s.rivalPick)
  return (
    <div className="m-rival">
      <span>Against <b>{pick ?? 'a surprise'}</b></span>
      <div role="group" aria-label="Choose your rival">
        {[null, ...WIZARDS].map((w) => (
          <button key={w ?? ''} aria-pressed={w === pick} aria-label={w ?? 'Surprise me'} title={w ?? 'Surprise me'} onClick={() => useGame.setState({ rivalPick: w })}>{w ? wizards[w].icon : '🎲'}</button>
        ))}
      </div>
    </div>
  )
}

/** The number keys start a match, arrows move between the wizards */
function useMenuKeys(picks: { current: (HTMLButtonElement | null)[] }) {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const { panel, devOpen } = useGame.getState()
      if (panel || devOpen || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      const start = WIZARDS.findIndex((_, i) => e.code === `Digit${i + 1}`), way = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0
      if (way) {
        const at = picks.current.indexOf(document.activeElement as HTMLButtonElement)
        picks.current[at < 0 ? (way > 0 ? 0 : WIZARDS.length - 1) : (at + way + WIZARDS.length) % WIZARDS.length]?.focus()
      }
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
  const { style, gather, passive, spells, cards } = def, matches = useRecords((s) => s.matches), played = tally(matches, name)
  return (
    <button
      ref={refTo} className={`m-pick m-${gather.style}`}
      aria-label={`Play ${name}`} aria-describedby={`m-about-${name}`} onClick={() => session.start(name)}
    >
      <span className="m-hero" aria-hidden>{def.icon}</span>
      <span className="m-title">
        <span className="m-name">{name}</span>
        <span className="m-style">{style}</span>
        {played.wins + played.losses > 0 && <span className="m-played num">{record(played)}</span>}
      </span>
      <span className="m-about" id={`m-about-${name}`}>
        <span className="m-row" role="img" aria-label={`Creatures: ${cards.map((c) => c.name).join(', ')}`}>{cards.map((c) => <i key={c.name} title={c.name}>{c.icon}</i>)}</span>
        <span className="m-row m-spells" role="img" aria-label={`Spells: ${spells.map((s) => s.name).join(', ')}`}>{spells.map((s) => <i key={s.name} title={s.name}>{s.icon}</i>)}</span>
        <span className="m-line">{gather.hint}</span>
        <span className="m-line m-passive"><b>{passive.icon} {passive.name}</b>{briefPassive(passive)}</span>
      </span>
      <span className="m-play" aria-hidden>Play<kbd>{index + 1}</kbd></span>
    </button>
  )
}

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
  const { account, matches } = useRecords(), total = tally(matches)
  return (
    <nav className="m-bar" aria-label="Menu">
      <button className="m-account" onClick={() => session.openPanel('account')}>
        <b>{account?.name ?? 'Sign in'}</b>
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
