import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db, getSettings, saveSettings } from '../lib/db'
import { buildSmartQuiz, buildSrsQueue, forecast, queueCounts, SOURCE_DECKS } from '../lib/queue'
import { getSession, startSession } from '../lib/session'
import type { NewSource, SessionState } from '../types'

const SOURCES: Array<{ id: NewSource; label: string }> = [
  { id: 'kana', label: 'Kana' },
  { id: 'kanji', label: 'Kanji' },
  { id: 'words', label: 'Words' },
]

export function HomeScreen() {
  const navigate = useNavigate()
  const [due, setDue] = useState(0)
  const [fresh, setFresh] = useState(0)
  const [week, setWeek] = useState<Array<{ day: string; count: number }>>([])
  const [resume, setResume] = useState<SessionState | null>(null)
  const [smartCount, setSmartCount] = useState<number | null>(null)
  const [newFrom, setNewFrom] = useState<NewSource[]>([])
  const [available, setAvailable] = useState<NewSource[] | null>(null)

  useEffect(() => {
    void (async () => {
      await refreshCounts()
      setNewFrom((await getSettings()).newFrom)
      setWeek(await forecast(7))
      const session = await getSession()
      setResume(session && session.index < session.cardIds.length ? session : null)
      const found: NewSource[] = []
      for (const { id } of SOURCES) {
        if (await db.notes.where('deckId').anyOf(SOURCE_DECKS[id]).count()) found.push(id)
      }
      setAvailable(found)
    })()
  }, [])

  async function refreshCounts() {
    const settings = await getSettings()
    const counts = await queueCounts(settings)
    setDue(counts.due)
    setFresh(counts.newAvailable)
    setSmartCount((await buildSmartQuiz(settings)).length)
  }

  async function toggleSource(source: NewSource) {
    const next = SOURCES.map((item) => item.id).filter((id) => (id === source) !== newFrom.includes(id))
    setNewFrom(next)
    await saveSettings({ newFrom: next })
    await refreshCounts()
  }

  async function startReview() {
    const settings = await getSettings()
    const queue = await buildSrsQueue(settings)
    await startSession(queue.map((card) => card.id), 'srs', 'Daily review')
    navigate('/review')
  }

  async function startSmartQuiz() {
    const quiz = await buildSmartQuiz(await getSettings())
    await startSession(quiz.map((card) => card.id), 'practice', 'Smart quiz', 'tap')
    navigate('/review')
  }

  return (
    <main className="screen stack">
      <div className="topbar">
        <div>
          <h1>Osarai</h1>
          <p className="muted">Japanese review, stored on this device.</p>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat"><span className="muted">Due</span><strong>{due}</strong></div>
        <div className="stat"><span className="muted">New</span><strong>{fresh}</strong></div>
        <div className="stat"><span className="muted">Week</span><strong>{week.reduce((sum, day) => sum + day.count, 0)}</strong></div>
      </div>

      <div className="card stack">
        <h2>Today</h2>
        <p className="muted">Due reviews come first. New cards stay capped so a heavy day does not explode.</p>
        <div className="row" role="group" aria-label="New cards from">
          <span className="muted">New from</span>
          {SOURCES.map(({ id, label }) => {
            const on = newFrom.includes(id) && Boolean(available?.includes(id))
            return (
              <button key={id} className={`chip ${on ? 'primary' : ''}`} aria-pressed={on} disabled={!available?.includes(id)} onClick={() => void toggleSource(id)}>
                {label}
              </button>
            )
          })}
        </div>
        {available && !available.includes('kanji') ? (
          <p className="muted">Want kanji and words too? <Link to="/settings">Import the N5 pack</Link>.</p>
        ) : null}
        {available && newFrom.length === 0 ? <p className="muted">No new cards, reviews only.</p> : null}
        {resume ? (
          <button className="btn primary" onClick={() => navigate('/review')}>
            Resume {resume.title} · {resume.index + 1} / {resume.cardIds.length}
          </button>
        ) : null}
        <button className={resume ? 'btn' : 'btn primary'} onClick={() => void startReview()} disabled={due + fresh === 0}>
          {resume ? 'Start a new review instead' : 'Start review'}
        </button>
      </div>

      <div className="card stack">
        <h2>Smart quiz</h2>
        <p className="muted">One tap per question. Your weakest items first, plus a few new ones.</p>
        <button className="btn accent" onClick={() => void startSmartQuiz()} disabled={!smartCount}>
          {smartCount === 0 ? 'Nothing to quiz yet' : smartCount === null ? 'Start quiz' : `Start quiz · ${smartCount}`}
        </button>
      </div>

      <div className="card stack">
        <h2>Practise a small set</h2>
        <p className="muted">Open the library, select a few kana, kanji, or words, then practise only those.</p>
        <Link className="btn" to="/library">Open library</Link>
        <div className="action-grid">
          <Link className="btn" to="/notes">My notes</Link>
          <Link className="btn" to="/lists">Lists</Link>
        </div>
      </div>

      <div className="card">
        <h2>Next 7 days</h2>
        <div className="bars" style={{ marginTop: 12 }}>
          {week.map((day) => (
            <div className="bar" key={day.day}>
              <span>{day.day.slice(5)}</span>
              <i style={{ width: `${Math.min(100, day.count * 8)}%` }} />
              <span>{day.count}</span>
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
