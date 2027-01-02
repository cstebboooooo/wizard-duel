import type { ButtonHTMLAttributes } from 'react'

/**
 * A button that acts on touch-down, because phones don't send clicks while another finger holds the joystick.
 * The click that follows is ignored; one without a pointer (detail 0) comes from the keyboard or a screen reader.
 * It never takes focus from a pointer, so the keyboard stays with the game
 */
export function Press({ act, ...rest }: { act: () => void } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" {...rest}
      onPointerDown={(e) => { if (e.button === 0) act() }}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => { if (e.detail === 0) act() }}
    />
  )
}
