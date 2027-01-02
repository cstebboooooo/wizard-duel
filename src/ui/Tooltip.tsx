import { type FocusEvent, type PointerEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useGame } from '../game/store'
import { clamp } from '../sim/engine'
import type { Description } from '../sim/describe'
import './game/tooltip.css'

export interface Box { left: number; top: number; right: number; bottom: number }
export type TipSide = 'top' | 'bottom' | 'left' | 'right'

const FLIP: Record<TipSide, TipSide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }
const EDGE = 8

/** A floating box beside `anchor`, kept on screen, and between the left and right of `within` if it fits. It never catches the pointer */
export function Bubble({ anchor, within, side = 'top', space = 8, id, children }: { anchor: Box; within?: Box; side?: TipSide; space?: number; id?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // Runs on every render, because live content changes size
  useLayoutEffect(() => {
    const el = ref.current!, w = el.offsetWidth, h = el.offsetHeight
    const room = { top: anchor.top - h, bottom: innerHeight - anchor.bottom - h, left: anchor.left - w, right: innerWidth - anchor.right - w }
    const need = space + EDGE, s = room[side] >= need || room[FLIP[side]] < room[side] ? side : FLIP[side]
    const upright = s === 'top' || s === 'bottom'
    const x = upright ? (anchor.left + anchor.right - w) / 2 : s === 'left' ? anchor.left - w - space : anchor.right + space
    const y = upright ? (s === 'top' ? anchor.top - h - space : anchor.bottom + space) : (anchor.top + anchor.bottom - h) / 2
    const L = (within?.left ?? 0) + EDGE, R = (within?.right ?? innerWidth) - w - EDGE
    const left = clamp(L <= R ? clamp(x, L, R) : x, EDGE, Math.max(EDGE, innerWidth - w - EDGE))
    el.style.transform = `translate(${Math.round(left)}px, ${Math.round(clamp(y, EDGE, Math.max(EDGE, innerHeight - h - EDGE)))}px)`
  })
  return createPortal(<div ref={ref} id={id} role="tooltip" className="g-bubble">{children}</div>, document.body)
}

/**
 * Shows `content` beside its one child element on mouse hover and keyboard focus. Touch never opens it, and nothing does with tooltips off.
 * An ancestor with data-tips-within keeps it from spilling over its sides */
export function Tip({ content, side, children }: { content: ReactNode; side?: TipSide; children: ReactNode }) {
  const [over, setAnchor] = useState<{ at: Box; within?: Box } | null>(null), anchor = useGame((s) => s.tips) ? over : null
  const host = useRef<HTMLSpanElement>(null), timer = useRef(0), id = useId()
  const show = () => { const el = host.current?.firstElementChild; if (el) setAnchor({ at: el.getBoundingClientRect(), within: el.closest('[data-tips-within]')?.getBoundingClientRect() }) }
  const hide = () => { clearTimeout(timer.current); setAnchor(null) }
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => {
    const el = host.current?.firstElementChild
    if (!anchor || !el) return
    el.setAttribute('aria-describedby', id)
    return () => el.removeAttribute('aria-describedby')
  }, [anchor, id])
  return (
    <span
      ref={host} className="g-tip-host"
      onPointerEnter={(e: PointerEvent) => { if (e.pointerType === 'mouse') timer.current = window.setTimeout(show, 150) }}
      onPointerLeave={hide} onPointerDown={hide}
      onFocus={(e: FocusEvent) => { if (e.target.matches(':focus-visible')) show() }} onBlur={hide}
    >
      {children}
      {anchor && <Bubble anchor={anchor.at} within={anchor.within} side={side} id={id}>{content}</Bubble>}
    </span>
  )
}

/** Renders anything from sim/describe.ts. `compact` leaves out the hints, for tooltips */
export function DescriptionView({ description: d, compact }: { description: Description; compact?: boolean }) {
  return (
    <div className={compact ? 'g-desc compact' : 'g-desc'}>
      <div className="g-desc-head">
        <span className="g-desc-icon" aria-hidden>{d.icon}</span>
        <strong>{d.title}</strong>
        {d.cost !== undefined && <span className="g-cost num" aria-label={`${d.cost} mana`}>{d.cost}</span>}
      </div>
      <p>{d.summary}</p>
      <dl>
        {d.facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}{!compact && f.hint && <small>{f.hint}</small>}</dt>
            <dd className="num">{f.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
