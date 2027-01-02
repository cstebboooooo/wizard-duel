import { type ButtonHTMLAttributes, useEffect, useRef } from 'react'
import { type Button, useGame } from '../../game/store'

const POP: Keyframe[] = [{ transform: 'scale(.9)', filter: 'brightness(1.9)' }, { transform: 'scale(1.06)', filter: 'brightness(1.3)', offset: 0.4 }, { transform: 'none', filter: 'none' }]
const SHAKE: Keyframe[] = [0, -6, 6, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` }))

/**
 * A button that acts on touch-down, because phones don't send clicks while another finger holds the joystick.
 * The click that follows is ignored; one without a pointer (detail 0) comes from the keyboard or a screen reader.
 * It never takes focus from a pointer, so the keyboard stays with the game.
 * With `what`, it pops when that is used and shakes when it can't be, whether by pointer or by key
 */
export function Press({ act, what, ...rest }: { act: () => void; what?: Button } & ButtonHTMLAttributes<HTMLButtonElement>) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => useGame.subscribe(({ pressed }, old) => {
    if (!pressed || pressed === old.pressed || pressed.what !== what || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    ref.current?.animate(pressed.ok ? POP : SHAKE, { duration: pressed.ok ? 320 : 280, easing: 'ease-out' })
  }), [what])
  return (
    <button
      type="button" ref={ref} {...rest}
      onPointerDown={(e) => { if (e.button === 0) act() }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) act() }}
    />
  )
}
