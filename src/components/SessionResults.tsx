import { Link } from 'react-router-dom'
import type { SessionSummary } from '../lib/session'
import { PageTitle } from './PageTitle'

/** The score after the last question, or a pointer to Home when nothing has been answered. */
export function SessionResults({
  title,
  summary,
  onUndo,
  onPractiseMissed,
}: {
  title: string
  summary: SessionSummary | null
  onUndo: () => Promise<void>
  onPractiseMissed: (cardIds: string[]) => Promise<void>
}) {
  if (!summary || summary.total === 0) {
    return (
      <main className="screen stack stagger">
        <PageTitle name="Review" />
        <p className="muted">No review in progress. Start one from Home, or pick items in the Library.</p>
        <Link className="btn primary" to="/">Back home</Link>
      </main>
    )
  }

  const { missed, correct, total, elapsedMs } = summary
  return (
    <main className="screen stack stagger">
      <div className="topbar">
        <div>
          <PageTitle name="Review" />
          <p className="muted">Session complete · {title}</p>
        </div>
        <button className="btn ghost" onClick={() => void onUndo()}>Undo</button>
      </div>
      <div className="stat-grid">
        <div className="stat"><span className="muted">Score</span><strong>{Math.round((correct / total) * 100)}%</strong></div>
        <div className="stat"><span className="muted">First try</span><strong>{correct} / {total}</strong></div>
        <div className="stat"><span className="muted">Time</span><strong>{formatDuration(elapsedMs)}</strong></div>
      </div>
      {missed.length > 0 ? (
        <>
          <div className="card">
            <h2>Missed</h2>
            {missed.map(({ cardId, note }) => (
              <Link className="note-row" key={cardId} to={`/entry/${note.id}`}>
                <span className="jp" lang="ja">{note.expression}</span>
                <span className="muted" style={{ textAlign: 'right' }}>{note.meaning}</span>
              </Link>
            ))}
          </div>
          <button className="btn accent" onClick={() => void onPractiseMissed(missed.map((item) => item.cardId))}>Practise missed · {missed.length}</button>
        </>
      ) : <p className="muted">Nothing missed.</p>}
      <Link className="btn primary" to="/">Back home</Link>
    </main>
  )
}

function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
