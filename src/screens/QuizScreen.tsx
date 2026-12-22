import { useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { ScreenHeader } from '../components/ScreenHeader'
import { answerFor, promptFor } from '../lib/cards'
import type { LoaderData, quizLoader } from '../lib/loaders'
import { startSession } from '../lib/session'
import { answerMs, formatTime, isRight } from '../lib/stats'

/** One past quiz, question by question. */
export function QuizScreen() {
  const { quiz, rows } = useLoaderData() as LoaderData<typeof quizLoader>
  const navigate = useNavigate()
  const [onlyMissed, setOnlyMissed] = useState(false)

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
