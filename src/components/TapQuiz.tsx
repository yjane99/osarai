import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { answerFor } from '../lib/cards'
import type { ReviewQuestion } from '../lib/loaders'
import { otherMeanings } from '../lib/meanings'
import { speakJapanese, useJapaneseVoice } from '../lib/speech'
import { useKeydown } from '../lib/useKeydown'
import type { CardRecord, Note, Settings } from '../types'
import { AlsoMeans } from './AlsoMeans'
import { JapaneseText } from './JapaneseText'

const NEXT_DELAY_MS = 550
/** Long enough to read the other meanings, for words that have them. */
const READ_DELAY_MS = 1800

const pause = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

/**
 * One question, one tap. Right answers move on by themselves; misses wait so the answer can sink in.
 * Give it a new `key` for each question, so it always starts fresh.
 */
export function TapQuiz({
  question,
  settings,
  onAnswer,
  onNext,
}: {
  question: ReviewQuestion
  settings: Settings
  /** Saves the result. */
  onAnswer: (correct: boolean, elapsedMs: number) => Promise<void>
  onNext: () => Promise<void>
}) {
  const { card, note, options, index, total } = question
  const [startedAt] = useState(() => Date.now())
  // undefined: not answered yet. null: "I don't know".
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const voice = useJapaneseVoice()
  const saving = useRef<Promise<void> | null>(null)

  const answer = answerFor(note, card.cardType)
  const answered = picked !== undefined
  const correct = picked === answer
  const recall = card.cardType === 'production'
  const tileLang = card.cardType === 'recognition' ? undefined : 'ja'

  async function next() {
    await saving.current
    await onNext()
  }

  async function pick(option: string | null) {
    if (saving.current) return
    const right = option === answer
    setPicked(option)
    saving.current = onAnswer(right, Date.now() - startedAt)
    if (!right) return
    // Safe if you leave during the pause: moving on only reads the page's data again.
    await pause(otherMeanings(note).length > 0 ? READ_DELAY_MS : NEXT_DELAY_MS)
    await next()
  }

  useKeydown((event) => {
    const option = options[Number(event.key) - 1]
    if (option) void pick(option)
  })

  function tileState(option: string) {
    if (!answered) return ''
    if (option === answer) return 'right'
    return option === picked ? 'wrong' : 'faded'
  }

  // Before answering, only offer the sound when it does not give the answer away.
  const canListen = voice && note.kind !== 'kanji' && (recall || answered)

  return (
    <main className="screen tap-quiz">
      <header className="tap-top">
        <Link className="back-button" to="/" aria-label="Leave quiz">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17" /></svg>
        </Link>
        <div className="tap-progress">
          <div aria-hidden="true"><i style={{ transform: `scaleX(${(index + (answered ? 1 : 0)) / total})` }} /></div>
          <small className="muted">Question {index + 1} / {total}</small>
        </div>
      </header>

      <div className="tap-prompt">
        {canListen ? (
          <button className="back-button tap-listen" aria-label="Listen" onClick={() => speakJapanese(note.reading || note.expression)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 3.500v-11L8 10zM15.500 9.500a4 4 0 0 1 0 5M18 7a7.500 7.500 0 0 1 0 10" /></svg>
          </button>
        ) : null}
        {recall ? (
          <div className="hero-char">{note.meaning}</div>
        ) : (
          <JapaneseText note={note} settings={settings} hideReading={card.cardType === 'reading'} hideRomaji={card.cardType === 'reading' || note.kind === 'kana'} large />
        )}
        {answered ? <AlsoMeans note={note} /> : null}
        <p className="muted">{questionLabel(note, card.cardType)}</p>
      </div>

      <div className="tap-status" aria-live="polite">
        {!answered ? <button className="btn tap-unsure" onClick={() => void pick(null)}>I don’t know</button> : null}
        {answered && correct ? <strong>Correct</strong> : null}
        {answered && !correct ? (
          <>
            <span className="jp" lang="ja">{explanation(note)}</span>
            <button className="btn primary" autoFocus onClick={() => void next()}>Continue</button>
          </>
        ) : null}
      </div>

      <div className="tap-grid">
        {options.map((option) => (
          <button key={option} className={`tap-tile ${tileSize(option)} ${tileState(option)}`} lang={tileLang} disabled={answered} onClick={() => void pick(option)}>
            <span>{option}</span>
          </button>
        ))}
      </div>
    </main>
  )
}

function questionLabel(note: Note, cardType: CardRecord['cardType']): string {
  if (note.kind === 'kana') return note.script === 'katakana' ? 'Katakana' : 'Hiragana'
  if (cardType === 'reading') return 'How is it read?'
  return cardType === 'production' ? 'Which one is it?' : 'What does it mean?'
}

function explanation(note: Note): string {
  if (note.kind === 'kana') return `${note.expression} = ${note.meaning}`
  const reading = answerFor(note, 'reading')
  return reading && reading !== note.expression ? `${note.expression} · ${reading}` : note.expression
}

function tileSize(option: string): string {
  if (option.length <= 3) return 'big'
  return option.length <= 12 ? 'medium' : 'small'
}
