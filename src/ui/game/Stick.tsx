import { type PointerEvent, useEffect, useRef } from 'react'
import { stick } from '../../game/input'
import { useGame } from '../../game/store'

/** The on-screen joystick. Always full speed, so a small push is enough */
export function Stick() {
  const knob = useRef<HTMLDivElement>(null), held = useRef<{ id: number; x: number; y: number } | null>(null)
  const playing = useGame((s) => s.phase === 'playing')
  const set = (a: number, b: number) => {
    stick.x = a; stick.y = b
    if (knob.current) knob.current.style.transform = `translate(${a * 26}px, ${b * 26}px)`
  }
  const release = () => { held.current = null; set(0, 0) }
  useEffect(() => release, [playing])

  const move = (e: PointerEvent) => {
    const o = held.current
    if (e.pointerId !== o?.id) return
    const a = e.clientX - o.x, b = e.clientY - o.y, l = Math.hypot(a, b)
    if (l < 5) return set(0, 0)
    set(a / l, b / l)
    if (l > 24) { o.x = e.clientX - (a / l) * 24; o.y = e.clientY - (b / l) * 24 } // the centre follows the thumb, so turning back is instant
  }
  const end = (e: PointerEvent) => { if (e.pointerId === held.current?.id) release() }
  return (
    <div
      className="g-stick" role="img" aria-label="Joystick"
      onPointerDown={(e) => {
        if (held.current || !playing) return
        const r = e.currentTarget.getBoundingClientRect()
        held.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 }
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    >
      <div ref={knob} />
    </div>
  )
}
