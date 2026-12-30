export function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID()}`
}

/** Ids that sort in this order, and after any made earlier. New words are learned in the order of their ids. */
export function idsInOrder(prefix: string, count: number): string[] {
  const time = Date.now().toString(36).padStart(9, '0')
  return Array.from({ length: count }, (_, index) => `${prefix}_${time}_${String(index).padStart(5, '0')}`)
}

export function startOfDay(date = new Date()): Date {
  const next = new Date(date)
  next.setHours(0, 0, 0, 0)
  return next
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function isoDay(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
