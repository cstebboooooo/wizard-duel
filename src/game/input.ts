// Keyboard and joystick. WASD or arrows walk, 1-4 summon, 5-8 cast spells, hold Q to shield, C whack (or hold it), E shockwave, R flips the casting menu,
// X unqueues the last thing in line, P / Space / Escape pause, ` opens dev mode, F full screen, T tooltips
import { type Held, type Point, spellOrder } from '../sim/types'
import { session } from './session'
import { toggleTips, useGame } from './store'

const keys = new Set<string>()
/** The on-screen joystick writes its direction here, each axis -1 to 1 */
export const stick: Point = { x: 0, y: 0 }

const on = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0)
/** On-screen buttons being held down */
export const buttons = { shield: false, whack: false }
export const held = (): Held => ({
  x: stick.x + on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'),
  y: stick.y + on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp'),
  shield: buttons.shield || !!on('KeyQ'),
  whack: buttons.whack || !!on('KeyC'),
})

/** Leaving full screen through our own button or F, rather than the browser's Escape */
let leaving = false
export function toggleFullscreen() {
  if (document.fullscreenElement) { leaving = true; void document.exitFullscreen() }
  else void document.documentElement.requestFullscreen?.().catch(() => {})
}

const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input, textarea, select, [contenteditable]')

const PRESS: Record<string, () => void> = {
  Digit1: () => session.order(0), Digit2: () => session.order(1), Digit3: () => session.order(2), Digit4: () => session.order(3),
  Digit5: () => session.order(spellOrder(0)), Digit6: () => session.order(spellOrder(1)), Digit7: () => session.order(spellOrder(2)), Digit8: () => session.order(spellOrder(3)),
  KeyQ: () => session.shield(), KeyC: () => session.whack(), KeyE: () => session.blast(), KeyR: () => useGame.setState((s) => ({ menu: s.menu === 'spells' ? 'creatures' : 'spells' })),
  KeyX: () => session.takeBack(), KeyP: () => session.togglePause(), Space: () => session.togglePause(), KeyF: toggleFullscreen, KeyT: toggleTips,
  Escape: () => (useGame.getState().panel ? session.closePanel() : session.togglePause()),
  Backquote: () => useGame.setState((s) => ({ devOpen: !s.devOpen })),
}

/** Keys that still work with a panel open */
const THROUGH_PANELS = new Set(['Escape', 'Backquote', 'KeyF'])

export function listen() {
  const down = (e: KeyboardEvent) => {
    if (e.key === 'Meta') keys.clear() // macOS never reports keys released while Cmd is held
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return
    const { phase, panel } = useGame.getState()
    if (panel && !THROUGH_PANELS.has(e.code)) return // the rest belongs to the dialog: scrolling, buttons
    // Holding Space pauses once. Its repeats would otherwise press the pause menu's Resume
    if (e.code === 'Space' && e.repeat && (phase === 'playing' || phase === 'paused')) return e.preventDefault()
    // Space on a focused button should press that button, as usual
    if (e.code === 'Space' && e.target instanceof HTMLElement && e.target.closest('button, a') && phase !== 'playing') return
    keys.add(e.code)
    if (phase === 'playing' && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault()
    if (!e.repeat) PRESS[e.code]?.()
  }
  const up = (e: KeyboardEvent) => { e.key === 'Meta' ? keys.clear() : keys.delete(e.code) }
  const clear = () => { keys.clear(); buttons.shield = buttons.whack = false }
  // In full screen the browser keeps Escape for itself, so leaving that way is the only sign it was pressed
  const screen = () => { if (!document.fullscreenElement && !leaving) session.pause(); leaving = false }
  document.addEventListener('fullscreenchange', screen)
  addEventListener('keydown', down)
  addEventListener('keyup', up)
  addEventListener('blur', clear)
  return () => { document.removeEventListener('fullscreenchange', screen); removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear) }
}
