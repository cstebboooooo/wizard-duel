import type { Config } from './config'
import { simulate, type Tally } from './simulate'

export interface Job { config: Config; matches: number; seed: number }
export type Report = { done: number } | { result: Tally }

const send = (r: Report) => postMessage(r)

onmessage = ({ data: { config, matches, seed } }: MessageEvent<Job>) => {
  let last = 0
  const result = simulate(config, matches, seed, (done) => {
    if (performance.now() - last < 60) return
    last = performance.now()
    send({ done })
  })
  send({ result })
}
