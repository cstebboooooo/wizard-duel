// Runs the balance check in the background. Kept outside React so closing the panel doesn't lose a run
import { create } from 'zustand'
import { useGame } from '../../game/store'
import { type Config, DEFAULT_CONFIG, isDefault } from '../../sim/config'
import type { Tally } from '../../sim/simulate'
import type { Job, Report } from '../../sim/simulate.worker'

/** The same dice every time, so results only move when the numbers do */
const SEED = 1

export interface Run { matches: number; config: Config; current: Tally; /** Null when the numbers checked were the defaults */ normal: Tally | null }
interface BalanceState { running: boolean; /** 0 to 1 */ progress: number; run: Run | null; failed: boolean }

export const useBalance = create<BalanceState>(() => ({ running: false, progress: 0, run: null, failed: false }))
const set = useBalance.setState

let workers: Worker[] = []
const stop = () => { workers.forEach((w) => w.terminate()); workers = [] }

export function cancelCheck() { stop(); set({ running: false }) }

/** Plays the numbers in use now, and the defaults beside them if they differ */
export async function runCheck(matches: number) {
  stop()
  const { config } = useGame.getState(), configs = isDefault(config) ? [config] : [config, DEFAULT_CONFIG], done = configs.map(() => 0)
  set({ running: true, progress: 0, failed: false })
  const play = (config: Config, i: number) => new Promise<Tally>((resolve, reject) => {
    const w = new Worker(new URL('../../sim/simulate.worker.ts', import.meta.url), { type: 'module' })
    workers.push(w)
    w.onerror = reject
    w.onmessage = ({ data }: MessageEvent<Report>) => {
      if ('result' in data) return resolve(data.result)
      done[i] = data.done
      set({ progress: done.reduce((a, b) => a + b) / (matches * configs.length) })
    }
    w.postMessage({ config, matches, seed: SEED } satisfies Job)
  })
  try {
    const [current, normal = null] = await Promise.all(configs.map(play))
    set({ run: { matches, config, current, normal }, running: false })
  } catch { set({ running: false, failed: true }) }
  stop()
}
