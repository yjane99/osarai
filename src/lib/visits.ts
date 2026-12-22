import { inject } from '@vercel/analytics'

/** Leaves out which word, quiz or filter was open. What someone studies is their own business. */
function hideDetails(address: string): string {
  const { origin, pathname } = new URL(address)
  return origin + pathname.replace(/^\/(entry|stats\/quiz)\/.*/, '/$1')
}

/** Counts page visits with Vercel Web Analytics: no cookies, and nothing from the study database. */
export function countVisits(): void {
  // Only in copies built by Vercel, so local runs and other hosts count nothing.
  if (!__ON_VERCEL__) return
  inject({ beforeSend: (event) => ({ ...event, url: hideDetails(event.url) }) })
}
