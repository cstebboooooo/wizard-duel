import { type KeyboardEvent, useEffect, useRef } from 'react'

const TABBABLE = 'button:not(:disabled):not([tabindex="-1"]), a[href], input, select, textarea, [tabindex="0"]'

/** Focuses the dialog's [data-first] element (or the dialog itself) on open, keeps Tab inside it, and gives focus back on close */
export function useDialog<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const before = document.activeElement, box = ref.current
    const first = box?.querySelector<HTMLElement>('[data-first]') ?? box
    first?.focus({ preventScroll: true })
    return () => { if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true }) }
  }, [])
  const trapTab = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return
    const all = [...ref.current.querySelectorAll<HTMLElement>(TABBABLE)].filter((el) => el.offsetParent)
    const edge = e.shiftKey ? all[0] : all.at(-1), on = document.activeElement
    if (on !== edge && !(e.shiftKey && on === ref.current)) return
    e.preventDefault()
    ;(e.shiftKey ? all.at(-1) : all[0])?.focus()
  }
  return { ref, trapTab }
}
