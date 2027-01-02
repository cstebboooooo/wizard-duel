import { create } from 'zustand'
import { prefs } from '../data/shelf'
import { type Config, DEFAULT_CONFIG, type WizardName } from '../sim/config'
import { type Cheats, type MatchStats, NO_CHEATS, type Order } from '../sim/types'

export type Phase = 'menu' | 'playing' | 'paused' | 'over'
/** Full-screen layers that can open over any phase. Opening one during play pauses the match */
export type Panel = 'codex' | 'account' | 'history' | null

export type Button = Order | 'shield' | 'whack' | 'blast'

export interface MatchResult {
  id: string
  /** ISO date */
  playedAt: string
  hero: WizardName
  rival: WizardName
  outcome: 'win' | 'loss'
  /** Seconds */
  duration: number
  stats: MatchStats
  /** Played with the default numbers, no cheats, at normal speed. Only these count towards the win/loss record */
  official: boolean
  /** The numbers it was played with, kept only when they weren't the defaults */
  config: Config | null
  /** Anything else that made it unofficial, in words: cheats, game speed, editing the match by hand */
  tweaks: string[]
  /** Was it fun? Filled in afterwards */
  rating: 1 | -1 | null
  note: string
}

interface GameState {
  phase: Phase
  panel: Panel
  devOpen: boolean
  hero: WizardName | null
  /** Who you're up against in this match */
  rival: WizardName | null
  /** Who you asked to face, or null for a surprise each time */
  rivalPick: WizardName | null
  /** Which half of the casting menu is open */
  menu: 'creatures' | 'spells'
  config: Config
  cheats: Cheats
  /** Game speed, 1 is normal */
  speed: number
  showHitboxes: boolean
  /** Explain whatever the mouse is over. Remembered on this device */
  tips: boolean
  lastResult: MatchResult | null
  /** The last button you used in the match, by click or key, and whether the game could do it */
  pressed: { what: Button; ok: boolean } | null
}

/** App state. Read it anywhere; change phase, config, cheats and speed only through `session` so the running match hears about it */
export const useGame = create<GameState>(() => ({
  phase: 'menu', panel: null, devOpen: false, hero: null, rival: null, rivalPick: null, menu: 'creatures', config: DEFAULT_CONFIG, cheats: NO_CHEATS, speed: 1, showHitboxes: false, tips: prefs.get<boolean>('tips') ?? true, lastResult: null, pressed: null,
}))

export function toggleTips() {
  const tips = !useGame.getState().tips
  useGame.setState({ tips })
  prefs.set('tips', tips)
}
