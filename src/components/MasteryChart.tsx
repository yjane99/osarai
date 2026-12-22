import { useState, type PointerEvent } from 'react'
import type { MasteryPoint } from '../lib/stats'

const WIDTH = 340
const HEIGHT = 170
const LEFT = 30
const RIGHT = 6
const TOP = 8
const BOTTOM = 20

const SERIES = [
  { key: 'one', label: '1+ in a row' },
  { key: 'two', label: '2+ in a row' },
  { key: 'three', label: '3+ in a row' },
] as const

const shortDate = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

/** A round number at or above the highest point, so the grid lines land on whole cards. */
function niceTop(value: number): number {
  const step = [4, 10, 20, 40, 60, 100, 200, 300, 400, 600, 800, 1000].find((item) => item >= value)
  return step ?? Math.ceil(value / 1000) * 1000
}

export function MasteryChart({ points }: { points: MasteryPoint[] }) {
  const [selected, setSelected] = useState<number | null>(null)
  if (points.length < 2) return null

  const last = points.length - 1
  const shown = selected === null ? last : Math.min(selected, last)
  const top = niceTop(Math.max(...points.map((point) => point.one)))
  const x = (index: number) => LEFT + (index / last) * (WIDTH - LEFT - RIGHT)
  const y = (value: number) => TOP + (1 - value / top) * (HEIGHT - TOP - BOTTOM)

  function follow(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const at = ((event.clientX - box.left) / box.width) * WIDTH
    const index = Math.round(((at - LEFT) / (WIDTH - LEFT - RIGHT)) * last)
    setSelected(Math.max(0, Math.min(last, index)))
  }

  return (
    <div className="mastery-chart">
      <div className="chart-legend">
        <strong>{shown === last ? 'Today' : shortDate(points[shown].date)}</strong>
        {SERIES.map(({ key, label }) => (
          <span key={key}><i className={`tone-${key}`} />{label} <strong>{points[shown][key]}</strong></span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`Cards learned over time. Today: ${points[last].one} right at least once, ${points[last].two} twice in a row, ${points[last].three} three or more times.`}
        onPointerDown={follow}
        onPointerMove={follow}
        onPointerLeave={() => setSelected(null)}
        onPointerCancel={() => setSelected(null)}
      >
        {[0, top / 2, top].map((value) => (
          <g key={value}>
            <line className="chart-grid" x1={LEFT} x2={WIDTH - RIGHT} y1={y(value)} y2={y(value)} />
            <text x={LEFT - 6} y={y(value) + 3} textAnchor="end">{value}</text>
          </g>
        ))}
        {SERIES.map(({ key }) => {
          const line = points.map((point, index) => `${x(index).toFixed(1)} ${y(point[key]).toFixed(1)}`).join('L')
          return (
            <g key={key} className={`tone-${key}`}>
              <path className="chart-area" d={`M${line}L${x(last)} ${y(0)}L${x(0)} ${y(0)}Z`} />
              <path className="chart-line" d={`M${line}`} />
            </g>
          )
        })}
        {selected !== null ? (
          <g>
            <line className="chart-marker" x1={x(shown)} x2={x(shown)} y1={TOP} y2={y(0)} />
            {SERIES.map(({ key }) => <circle key={key} className={`chart-dot tone-${key}`} cx={x(shown)} cy={y(points[shown][key])} r="3.5" />)}
          </g>
        ) : null}
        <text x={LEFT} y={HEIGHT - 5}>{shortDate(points[0].date)}</text>
        <text x={WIDTH - RIGHT} y={HEIGHT - 5} textAnchor="end">Today</text>
      </svg>
    </div>
  )
}
