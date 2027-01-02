// What the panel remembers while it is closed
import { create } from 'zustand'

interface DevState {
  /** Sections folded open */
  open: Record<string, boolean>
  search: string
  onlyChanged: boolean
  /** Path of the creature number whose slider is showing, per wizard */
  picked: Record<string, string>
  /** On phones, folded down to its title so the match can be played */
  folded: boolean
}

export const useDev = create<DevState>(() => ({
  open: { 'Quick toggles': true }, search: '', onlyChanged: false, picked: {}, folded: false,
}))
