import { useEffect, useEffectEvent } from 'react'

/**
 * Keyboard shortcuts for the whole window, whatever has focus.
 * The only effect in the app: a window listener is an outside system, and nothing else in React covers it.
 */
export function useKeydown(onKeydown: (event: KeyboardEvent) => void): void {
  // Always sees the latest state, so the listener is attached once and not on every render.
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
    onKeydown(event)
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handle(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
