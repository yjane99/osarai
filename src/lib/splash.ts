const FLIGHT_MS = 2500

/**
 * The launch screen lives in index.html, so it can show before this code loads.
 * It leaves as soon as the app is ready, or once the crow has landed. A tap skips the flight.
 */
export function dismissSplash(): void {
  const splash = document.getElementById('splash')
  if (!splash) return
  const leave = () => {
    splash.classList.add('done')
    window.setTimeout(() => splash.remove(), 250)
  }
  const flight = splash.classList.contains('fly') ? splash.querySelector('.crow')?.getAnimations()[0] : undefined
  const remaining = flight ? Math.max(0, FLIGHT_MS - Number(flight.currentTime ?? 0)) : 0
  window.setTimeout(leave, remaining)
  splash.addEventListener('click', leave, { once: true })
}
