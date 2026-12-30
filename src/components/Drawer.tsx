import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react'

/** Pixels per millisecond. A quick flick closes the drawer, however short it is. */
const FLICK = 0.4

/**
 * A sheet that slides up from the bottom and can be dragged away. Show it by rendering it.
 * Choosing any button inside closes it.
 * The browser's own dialog takes care of focus, Escape and Android's back button.
 */
export function Drawer({ title, onClosed, children }: {
  title: string
  onClosed: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const drag = useRef<{ from: number; at: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const closing = useRef(false)
  // A long list scrolls under your finger, so then only the top of the drawer can be dragged.
  const [scrolls, setScrolls] = useState(false)

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal()
    if (list.current) setScrolls(list.current.scrollHeight > list.current.clientHeight)
  }, [])

  function moveTo(transform: string, shade: string, follow = false) {
    const sheet = dialog.current
    if (!sheet) return
    sheet.style.transition = follow ? 'none' : ''
    sheet.style.transform = transform
    sheet.style.setProperty('--shade', shade)
  }

  async function close() {
    const sheet = dialog.current
    if (!sheet || closing.current) return
    closing.current = true
    moveTo('translateY(100%)', '0')
    await Promise.allSettled(sheet.getAnimations().map((animation) => animation.finished))
    sheet.close()
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    dragged.current = false
    if (closing.current || !event.isPrimary || event.button !== 0) return
    if (scrolls && list.current?.contains(event.target as Node)) return
    drag.current = { from: event.clientY, at: event.timeStamp, y: 0, moved: false }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || !dialog.current) return
    current.y = event.clientY - current.from
    if (!current.moved) {
      if (Math.abs(current.y) < 6) return
      current.moved = true
      dragged.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    // Pulling up gives a little, then resists.
    const y = current.y > 0 ? current.y : -2 * Math.sqrt(-current.y)
    moveTo(`translateY(${y}px)`, String(1 - Math.max(0, y) / dialog.current.offsetHeight), true)
  }

  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    drag.current = null
    if (!current?.moved || !dialog.current) return
    const flicked = current.y / (event.timeStamp - current.at) > FLICK
    const far = current.y > dialog.current.offsetHeight / 4
    if (event.type === 'pointerup' && (flicked || far)) void close()
    else moveTo('', '1')
  }

  function onClickCapture(event: MouseEvent) {
    // Letting go after a drag isn't a tap on whatever is under your finger.
    if (dragged.current) event.stopPropagation()
    dragged.current = false
  }

  return (
    <dialog
      ref={dialog}
      className="drawer"
      aria-label={title}
      onClick={(event) => { if (event.target === event.currentTarget) void close() }}
      onCancel={(event) => { event.preventDefault(); void close() }}
      onClose={onClosed}
    >
      <div
        className="drawer-sheet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onClickCapture={onClickCapture}
      >
        <div className="drawer-handle" aria-hidden="true" />
        <h2>{title}</h2>
        <div className={`drawer-list ${scrolls ? 'scrolls' : ''}`} ref={list} onClick={(event) => { if ((event.target as Element).closest('button')) void close() }}>
          {children}
        </div>
      </div>
    </dialog>
  )
}
