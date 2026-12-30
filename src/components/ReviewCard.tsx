import { useRef, useState } from 'react'
import { answerFor, isAnswerCorrect, promptLabel } from '../lib/cards'
import type { ReviewQuestion } from '../lib/loaders'
import { formatInterval, previewIntervals, Rating, type Grade } from '../lib/srs'
import { useKeydown } from '../lib/useKeydown'
import type { Settings } from '../types'
import { AlsoMeans } from './AlsoMeans'
import { FuriganaExample, JapaneseText } from './JapaneseText'

/** One card you rate yourself. Give it a new `key` for each question, so it always starts fresh. */
export function ReviewCard({
  question,
  title,
  settings,
  onGrade,
  onUndo,
}: {
  question: ReviewQuestion
  title: string
  settings: Settings
  onGrade: (rating: Grade, elapsedMs: number) => Promise<void>
  onUndo: () => Promise<void>
}) {
  const { card, note, options, index, total } = question
  const [startedAt] = useState(() => Date.now())
  const [revealed, setRevealed] = useState(false)
  const [animate, setAnimate] = useState(false)
  const [typed, setTyped] = useState('')
  const [feedback, setFeedback] = useState('')
  const busy = useRef(false)

  const answer = answerFor(note, card.cardType)
  const answerLang = card.cardType === 'recognition' ? undefined : 'ja'
  const hideReading = card.cardType === 'reading'
  const preview = previewIntervals(card, settings.desiredRetention)

  // Taps get a short entrance. Keyboard reveals are instant, because fast reviewers repeat them constantly.
  function reveal(byTap: boolean) {
    setAnimate(byTap)
    setRevealed(true)
  }

  function check(correct: boolean, byTap: boolean) {
    setFeedback(correct ? 'Correct' : `Answer: ${answer}`)
    reveal(byTap)
  }

  async function grade(rating: Grade) {
    if (!revealed || busy.current) return
    // Stays busy once saved: the next card replaces this one, so a fast second key press cannot grade it twice.
    busy.current = true
    try {
      await onGrade(rating, Date.now() - startedAt)
    } catch (error) {
      busy.current = false
      throw error
    }
  }

  useKeydown((event) => {
    if (!revealed) {
      // Only flip mode reveals by key; focused buttons, links and inputs keep their own keys.
      if (settings.quizMode !== 'flip') return
      if (event.target instanceof Element && event.target.closest('a, button, input')) return
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        reveal(false)
      }
      return
    }
    if (event.key === '1') void grade(Rating.Again)
    if (event.key === '2') void grade(Rating.Hard)
    if (event.key === '3') void grade(Rating.Good)
    if (event.key === '4') void grade(Rating.Easy)
  })

  return (
    <main className="screen stack">
      <div className="topbar">
        <div>
          <div className="muted">{title}</div>
          <strong>{index + 1} / {total}</strong>
        </div>
        <button className="btn ghost" onClick={() => void onUndo()}>Undo</button>
      </div>

      <div className="card review-stage">
        <div className="muted" style={{ textAlign: 'center' }}>{promptLabel(note, card.cardType)}</div>
        {card.cardType === 'production' ? (
          <div className="hero-char">{note.meaning}</div>
        ) : (
          <JapaneseText note={note} settings={settings} hideReading={hideReading} hideRomaji={hideReading || note.kind === 'kana'} large />
        )}

        {settings.quizMode === 'choice' && !revealed ? (
          <div className="stack">
            {options.map((option) => (
              <button key={option} className="btn" lang={answerLang} onClick={(event) => check(option === answer, event.detail > 0)}>
                {option}
              </button>
            ))}
          </div>
        ) : null}

        {settings.quizMode === 'type' && !revealed ? (
          <form className="stack" onSubmit={(event) => { event.preventDefault(); check(isAnswerCorrect(note, card.cardType, typed), false) }}>
            <input autoFocus autoCapitalize="none" autoComplete="off" autoCorrect="off" className="field" value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Type the answer" />
            <button className="btn primary">Submit</button>
          </form>
        ) : null}

        {settings.quizMode === 'flip' && !revealed ? (
          <button className="btn primary" onClick={(event) => reveal(event.detail > 0)}>Reveal</button>
        ) : null}

        {revealed ? (
          <div className={animate ? 'stack enter' : 'stack'}>
            {feedback ? <p lang={answerLang} style={{ textAlign: 'center' }}>{feedback}</p> : null}
            <JapaneseText note={note} settings={{ ...settings, showFurigana: true }} />
            {note.kind === 'kanji' ? <p className="jp" lang="ja" style={{ textAlign: 'center' }}>{answerFor(note, 'reading')}</p> : null}
            <p style={{ textAlign: 'center' }}>{note.meaning}</p>
            <AlsoMeans note={note} />
            {note.example ? <FuriganaExample text={settings.showFurigana ? note.exampleFurigana : ''} fallback={note.example} /> : null}
            {note.exampleEn ? <p className="muted" style={{ textAlign: 'center' }}>{note.exampleEn}</p> : null}
          </div>
        ) : null}
      </div>

      {revealed ? (
        <div className={animate ? 'grades enter' : 'grades'}>
          <button className="grade again" onClick={() => void grade(Rating.Again)}>Again<br /><small>{formatInterval(preview.again)}</small></button>
          <button className="grade hard" onClick={() => void grade(Rating.Hard)}>Hard<br /><small>{formatInterval(preview.hard)}</small></button>
          <button className="grade good" onClick={() => void grade(Rating.Good)}>Good<br /><small>{formatInterval(preview.good)}</small></button>
          <button className="grade easy" onClick={() => void grade(Rating.Easy)}>Easy<br /><small>{formatInterval(preview.easy)}</small></button>
        </div>
      ) : (
        <p className="muted">{settings.quizMode === 'flip' ? 'Space reveals. ' : ''}Keys 1–4 grade after the answer is shown.</p>
      )}
    </main>
  )
}
