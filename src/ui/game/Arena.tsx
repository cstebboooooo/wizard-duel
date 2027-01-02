import { useEffect, useRef, useState } from 'react'
import { session, useMatch } from '../../game/session'
import { useGame } from '../../game/store'
import { draw, type Thing } from '../../render/draw'
import { Juice } from '../../render/juice'
import { ARENA, num } from '../../sim/engine'
import { Bubble } from '../Tooltip'
import { inspect, type Info, pick } from './inspect'

interface Hover { thing: Thing; x: number; y: number }

/** A pointer left lying on the field during play doesn't open tooltips over the fight */
const IDLE = 1500

/** The play field. `numbers` draws health and mana on it, for when no panel shows them */
export function Arena({ numbers }: { numbers: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), [hover, setHover] = useState<Hover | null>(null)

  useEffect(() => {
    const canvas = ref.current!, x = canvas.getContext('2d')!
    let box = canvas.getBoundingClientRect(), pointer: { x: number; y: number; t: number } | null = null, thing: Thing | null = null
    const juice = new Juice()
    let time = 0, last = performance.now()
    const measure = () => { box = canvas.getBoundingClientRect() }

    const frame = () => {
      const m = session.match, { phase, showHitboxes, tips } = useGame.getState(), now = performance.now(), passed = phase === 'paused' ? 0 : now - last
      time += passed // idle animation holds still while paused
      last = now
      if (!m || !box.width) return
      const w = Math.round(box.width * Math.min(3, devicePixelRatio)), h = Math.round(w * (ARENA.h / ARENA.w))
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
      let found = tips && pointer && phase !== 'over' ? pick(m, { x: (pointer.x - box.left) * (ARENA.w / box.width), y: (pointer.y - box.top) * (ARENA.h / box.height) }, time) : null
      if (pointer && found !== thing && phase === 'playing' && now - pointer.t > IDLE) found = null
      if (found !== thing) { thing = found; setHover(thing && pointer && { thing, x: pointer.x, y: pointer.y }) }
      juice.update(m, Math.min(0.05, passed / 1000))
      draw(x, m, { scale: w / ARENA.w, time, hitboxes: showHitboxes, numbers, hover: thing, juice })
    }

    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      pointer = { x: e.clientX, y: e.clientY, t: performance.now() }
      if (thing) setHover({ thing, x: pointer.x, y: pointer.y })
    }
    const leave = () => { pointer = null }
    const seen = new ResizeObserver(measure)
    seen.observe(canvas)
    addEventListener('resize', measure)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerleave', leave)
    const stop = session.onFrame(frame)
    frame()
    return () => {
      stop(); seen.disconnect(); removeEventListener('resize', measure)
      canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerleave', leave)
    }
  }, [numbers])

  return (
    <div className="g-arena">
      <canvas ref={ref} width={ARENA.w} height={ARENA.h} role="img" aria-label="The play field" />
      {hover && <Inspector {...hover} />}
    </div>
  )
}

function Inspector({ thing, x, y }: Hover) {
  const live = useMatch((m) => JSON.stringify(inspect(m, thing)), '')
  if (!live) return null
  const i: Info = JSON.parse(live)
  return (
    <Bubble anchor={{ left: x, right: x, top: y, bottom: y }} side="right" space={20}>
      <div className={i.side === 1 ? 'g-info you' : 'g-info foe'}>
        <div className="g-desc-head"><span className="g-desc-icon" aria-hidden>{i.icon}</span><strong>{i.title}</strong><span className="g-whose">{i.side === 1 ? 'Yours' : 'Rival'}</span></div>
        {i.health && (
          <div className="g-info-hp">
            <span className="g-meter"><i style={{ width: `${(i.health.hp / i.health.max) * 100}%` }} /></span>
            <b className="num">{num(+i.health.hp.toFixed(1))} / {num(i.health.max)}</b>
          </div>
        )}
        <p>{i.now}</p>
        {i.effects.map((e) => <p key={e} className="g-effect">{e}</p>)}
        <dl>{i.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="num">{v}</dd></div>)}</dl>
      </div>
    </Bubble>
  )
}
