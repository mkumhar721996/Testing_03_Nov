import type { KeyboardEvent } from 'react'

export const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), [href]'

/** Modal keyboard handling: Escape closes, Tab/Shift+Tab wrap within `container`. */
export function handleDialogKeys(e: KeyboardEvent, container: HTMLElement | null, onClose: () => void) {
  if (e.key === 'Escape') {
    onClose()
    return
  }
  if (e.key !== 'Tab') return
  const items = Array.from(container?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
  if (!items.length) return
  const first = items[0]
  const last = items[items.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}
