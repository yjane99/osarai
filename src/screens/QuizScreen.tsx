import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { ScreenHeader } from '../components/ScreenHeader'
import { answerFor, promptFor } from '../lib/cards'
import { db } from '../lib/db'
import { startSession } from '../lib/session'
import { answerMs, formatTime, isRight, quizHistory, type QuizRecord } from '../lib/stats'
import type { CardRecord, Note, ReviewLogRecord } from '../types'

interface QuizData {
  quiz: QuizRecord | undefined
  rows: Array<{ log: ReviewLogRecord; card?: CardRecord; note?: Note }>
}

/** One past quiz, question by question. */
export function QuizScreen() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<QuizData | null>(null)
  const [onlyMissed, setOnlyMissed] = useState(false)

  useEffect(() => {
    void (async () => {
      const quiz = quizHistory(await db.reviewLogs.toArray()).find((item) => item.id === id)
      const answers = quiz?.answers ?? []
      const cards = await db.cards.bulkGet(answers.map((log) => log.cardId))
      const notes = await db.notes.bulkGet(answers.map((log) => log.noteId))
      setData({ quiz, rows: answers.map((log, index) => ({ log, card: cards[index], note: notes[index] })) })
    })()
  }, [id])

  if (!data) return <main className="screen"><ScreenHeader title="Quiz" fallback="/stats?tab=quizzes" /></main>

  const { quiz, rows } = data
  if (!quiz) {
    return (
      <main className="screen stack">
        <ScreenHeader title="Quiz" fallback="/stats?tab=quizzes" />
        <p className="muted">This quiz is no longer here.</p>
      </main>
    )
  }

  const wrong = quiz.answers.length - quiz.right
  // Deleted and paused cards cannot be practised.
  const missed = rows.filter((row) => !isRight(row.log) && row.card && row.note && !row.card.suspended)
  const shown = onlyMissed ? rows.filter((row) => !isRight(row.log)) : rows

  async function practise() {
    await startSession(missed.map((row) => row.log.cardId), 'practice', 'Missed items', 'tap')
    navigate('/review')
  }

  return (
    <main className="screen stack">
      <ScreenHeader title={`Quiz #${quiz.number}`} fallback="/stats?tab=quizzes" />
      <div className="card score-hero">
        <Ring right={quiz.right} total={quiz.answers.length} size={104} />
        <dl>
          <div><dt>Correct</dt><dd>{quiz.right}</dd></div>
          <div><dt>Wrong</dt><dd>{wrong}</dd></div>
          <div><dt>Time</dt><dd>{formatTime(quiz.ms)}</dd></div>
        </dl>
      </div>
      <p className="muted quiz-when">
        {quiz.title} · {new Date(quiz.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, {new Date(quiz.startedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
      </p>
      {missed.length > 0 ? <button className="btn accent" onClick={() => void practise()}>Practise missed · {missed.length}</button> : null}
      <div className="card">
        <div className="questions-head">
          <h2>Questions</h2>
          {wrong > 0 ? <button className={`chip ${onlyMissed ? 'primary' : ''}`} aria-pressed={onlyMissed} onClick={() => setOnlyMissed(!onlyMissed)}>Only missed</button> : null}
        </div>
        {shown.map(({ log, card, note }) => (
          <div className="answer-row" key={log.id}>
            <span className="jp">
              {card && note ? <>{promptFor(note, card.cardType)} <span className="muted">→</span> {answerFor(note, card.cardType)}</> : 'Deleted item'}
            </span>
            <small className="muted">{(answerMs(log) / 1000).toFixed(1)}s</small>
            <span className={`mark-badge ${isRight(log) ? 'good' : 'low'}`} role="img" aria-label={isRight(log) ? 'Correct' : 'Wrong'}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={isRight(log) ? 'm6.500 12.500 3.500 3.500 7.500-8' : 'm8 8 8 8M16 8l-8 8'} /></svg>
            </span>
          </div>
        ))}
      </div>
    </main>
  )
}
