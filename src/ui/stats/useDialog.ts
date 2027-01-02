import { type KeyboardEvent, useEffect, useRef } from 'react'

/** Keeps Tab inside a dialog, and hands focus back to whatever opened it. Put `data-autofocus` on what should start focused */
export function useDialog(open = true) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    if (opener?.matches('.d-panel input')) return // someone is typing in dev mode: don't pull them away
    const first = ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current
    first?.focus({ preventScroll: true })
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }) }
  }, [open])
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !ref.current) return
    const all = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, [tabindex="0"]')]
    const first = all[0], last = all.at(-1), at = document.activeElement
    if (e.shiftKey ? at === first || at === ref.current : at === last) {
      e.preventDefault()
      ;(e.shiftKey ? last : first)?.focus()
    }
  }
  return { ref, onKeyDown, tabIndex: -1, role: 'dialog', 'aria-modal': true } as const
}
