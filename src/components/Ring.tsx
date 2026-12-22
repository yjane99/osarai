import { percent, scoreTone } from '../lib/stats'

/** A score as a circle that fills up. */
export function Ring({ right, total, size = 56 }: { right: number; total: number; size?: number }) {
  const value = percent(right, total)
  return (
    <span className={`ring ${scoreTone(value)}`} style={{ width: size, height: size, fontSize: size * 0.25 }}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="17" />
        {value > 0 ? <circle className="ring-fill" cx="20" cy="20" r="17" pathLength="100" strokeDasharray={`${value} 100`} /> : null}
      </svg>
      <strong>{value}%</strong>
    </span>
  )
}
