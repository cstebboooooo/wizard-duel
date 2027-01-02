import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import { clamp } from '../../sim/engine'
import type { Sample } from '../../sim/types'
import { clock, plain, ticks } from './format'

interface Props {
  title: string
  samples: Sample[]
  value: 'hp' | 'dealt'
  /** Index of the sample being read, shared between charts so their crosshairs move together */
  at: number | null
  onAt: (at: number | null) => void
}

const H = 170, TOP = 8, LEFT = 30, RIGHT = 44, BOTTOM = 22
const SIDES = [{ key: 'foe', label: 'Rival' }, { key: 'you', label: 'You' }] as const

export function TimeChart({ title, samples, value, at, onAt }: Props) {
  const box = useRef<HTMLDivElement>(null), [w, setW] = useState(400)
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)))
    watch.observe(box.current!)
    return () => watch.disconnect()
  }, [])

  const last = samples.length - 1, end = Math.max(samples[last].t, 0.1)
  const top = Math.max(1, ...samples.flatMap((s) => [s.you[value], s.foe[value]]))
  const ys = ticks(top, 4, [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500]), yMax = Math.max(top, ys.at(-1)!)
  const xs = ticks(end, 5, [1, 2, 5, 10, 15, 30, 60, 120, 300, 600])
  const x = (t: number) => LEFT + (t / end) * (w - LEFT - RIGHT)
  const y = (v: number) => TOP + (1 - v / yMax) * (H - TOP - BOTTOM)
  // Steps, since health goes in jumps: a slope would show damage that hadn't happened yet
  const path = (side: 'you' | 'foe') => samples.map((s, i) => (i ? `H${x(s.t)}V${y(s[side][value])}` : `M${x(s.t)} ${y(s[side][value])}`)).join('')

  const shown = samples[at ?? last]
  // End labels sit on their lines unless that would overlap them
  const ends = { you: y(samples[last].you[value]), foe: y(samples[last].foe[value]) }, apart = Math.abs(ends.you - ends.foe)
  if (apart < 15) {
    const upper = ends.you <= ends.foe ? 'you' : 'foe', lower = upper === 'you' ? 'foe' : 'you'
    ends[lower] = Math.min(H - BOTTOM, Math.max(ends[lower], TOP + 15))
    ends[upper] = ends[lower] - 15
  }

  const point = (e: PointerEvent) => {
    const left = box.current!.getBoundingClientRect().left, t = ((e.clientX - left - LEFT) / (w - LEFT - RIGHT)) * end
    let best = 0
    samples.forEach((s, i) => { if (Math.abs(s.t - t) < Math.abs(samples[best].t - t)) best = i })
    onAt(best)
  }
  const key = (e: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -10, PageUp: 10, Home: -Infinity, End: Infinity }[e.key]
    if (by === undefined) return
    e.preventDefault()
    onAt(clamp((at ?? last) + by, 0, last))
  }
  const read = `${clock(shown.t)}: you ${plain(shown.you[value])}, rival ${plain(shown.foe[value])}`

  return (
    <figure className="s-chart">
      <figcaption>
        <h4>{title}</h4>
        <span className="s-read num">
          <span className="s-key s-you">You <b>{plain(shown.you[value])}</b></span>
          <span className="s-key s-foe">Rival <b>{plain(shown.foe[value])}</b></span>
          <span className="muted">{at === null ? 'at the end' : `at ${clock(shown.t)}`}</span>
        </span>
      </figcaption>
      <div
        ref={box} className="s-plot" tabIndex={0} role="slider" aria-label={`${title} over the match`} aria-valuemin={0} aria-valuemax={last} aria-valuenow={at ?? last} aria-valuetext={read}
        onPointerMove={point} onPointerDown={point} onPointerLeave={() => onAt(null)} onKeyDown={key} onBlur={() => onAt(null)}
      >
        <svg width={w} height={H} aria-hidden>
          {ys.map((v) => (
            <g key={v}>
              <line className="s-grid" x1={LEFT} x2={w - RIGHT} y1={y(v)} y2={y(v)} />
              <text x={LEFT - 7} y={y(v) + 4} textAnchor="end">{plain(v)}</text>
            </g>
          ))}
          {xs.map((t) => <text key={t} x={x(t)} y={H - 4} textAnchor="middle">{clock(t)}</text>)}
          {at !== null && <line className="s-cross" x1={x(shown.t)} x2={x(shown.t)} y1={TOP} y2={H - BOTTOM} />}
          {SIDES.map(({ key, label }) => (
            <g key={key} className={`s-${key}`}>
              <path d={path(key)} />
              <circle cx={x(shown.t)} cy={y(shown[key][value])} r={4.5} />
              <text className="s-end" x={w - RIGHT + 9} y={ends[key] + 4}>{label}</text>
            </g>
          ))}
        </svg>
      </div>
    </figure>
  )
}
