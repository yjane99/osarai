/**
 * A small tick under your finger.
 *
 * Android vibrates when asked. iPhones don't let web apps do that, but Apple's own switch ticks when a finger
 * flips it. So on iPhone every button gets an invisible label tied to a hidden switch: the tap flips the switch,
 * and is then passed on to the button. It has to be a real tap, because iOS ignores ones made by code.
 */
const TAPPABLE = 'button, summary, .nav a, a:is(.btn, .chip, .back-button, .glyph, .note-row, .answer-row, .quiz-row, .creator)'
const TICK = 'tap-tick'

const isIPhone = /iPhone|iPod/.test(navigator.userAgent)
const canVibrate = /Android/.test(navigator.userAgent) && 'vibrate' in navigator

/** Whether this device can do it at all. */
export const hasHaptics = isIPhone || canVibrate

let on = false

export function setHaptics(wanted: boolean): void {
  if (!hasHaptics || wanted === on) return
  on = wanted
  if (isIPhone) {
    if (on) {
      addTicks()
      observer.observe(document.body, { childList: true, subtree: true })
    } else {
      observer.disconnect()
      removeTicks()
    }
  } else if (on) {
    document.addEventListener('click', vibrateOnTap, true)
  } else {
    document.removeEventListener('click', vibrateOnTap, true)
  }
}

/** Right and wrong feel different on Android. An iPhone only has its one tick, which the tap already gave. */
export function buzzAnswer(right: boolean): void {
  if (on && canVibrate) navigator.vibrate(right ? 18 : [24, 70, 24])
}

function vibrateOnTap(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target.closest(`${TAPPABLE}, .switch-input`) : null
  if (target && !target.matches(':disabled')) navigator.vibrate(12)
}

// Pages come and go, and React clears a button's contents when its text changes, so keep checking.
const observer = new MutationObserver(addTicks)

function addTicks() {
  for (const button of document.querySelectorAll<HTMLElement>(`:is(${TAPPABLE}):not(:has(> .${TICK}))`)) {
    button.dataset.ticks = ''
    button.append(makeTick(button))
  }
  // The switches in Settings only need to be Apple's kind.
  for (const input of document.querySelectorAll('.switch-input:not([switch])')) input.setAttribute('switch', '')
}

function removeTicks() {
  for (const tick of document.querySelectorAll(`.${TICK}`)) tick.remove()
  for (const button of document.querySelectorAll<HTMLElement>('[data-ticks]')) delete button.dataset.ticks
  for (const input of document.querySelectorAll('.switch-input[switch]')) input.removeAttribute('switch')
}

function makeTick(button: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label')
  label.className = TICK
  label.setAttribute('aria-hidden', 'true')
  const input = document.createElement('input')
  input.type = 'checkbox'
  input.setAttribute('switch', '')
  input.tabIndex = -1
  label.append(input)
  label.addEventListener('click', (event) => {
    // Both the tap and the switch's own click stop here, so the button hears exactly one.
    event.stopPropagation()
    if (event.target === input) return
    // Waits until the switch has flipped, because the button may take itself off the page.
    window.setTimeout(() => {
      if (!button.isConnected || button.matches(':disabled')) return
      // detail: 1 marks it as a tap. A plain click() looks like the keyboard.
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, view: window, detail: 1 }))
    })
  })
  return label
}
