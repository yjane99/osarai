import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { answerFor } from '../lib/cards'
import { canSpeakJapanese, speakJapanese } from '../lib/speech'
import type { CardRecord, Note, Settings } from '../types'
import { JapaneseText } from './JapaneseText'

const NEXT_DELAY_MS = 550

/** One question, one tap. Right answers move on by themselves; misses wait so the answer can sink in. */
export function TapQuiz({
  note,
  card,
  options,
  settings,
  index,
  total,
  onAnswer,
  onNext,
}: {
  note: Note
  card: CardRecord
  options: string[]
  settings: Settings
  index: number
  total: number
  /** Saves the result. */
  onAnswer: (correct: boolean) => Promise<void>
  onNext: () => Promise<void>
}) {
  // undefined: not answered yet. null: "I don't know".
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [voice, setVoice] = useState(canSpeakJapanese)
  const saving = useRef<Promise<void> | null>(null)
  const timer = useRef(0)

  const answer = answerFor(note, card.cardType)
  const answered = picked !== undefined
  const correct = picked === answer
  const recall = card.cardType === 'production'
  const tileLang = card.cardType === 'recognition' ? undefined : 'ja'

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Some browsers load their voices a moment after the page opens.
  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const update = () => setVoice(canSpeakJapanese())
    window.speechSynthesis.addEventListener?.('voiceschanged', update)
    // The event can fire before we listen, or never, so look again too.
    const checks = [100, 1000].map((delay) => window.setTimeout(update, delay))
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', update)
      checks.forEach((check) => window.clearTimeout(check))
    }
  }, [])

  function pick(option: string | null) {
    if (saving.current) return
    setPicked(option)
    saving.current = onAnswer(option === answer)
    if (option === answer) timer.current = window.setTimeout(() => void next(), NEXT_DELAY_MS)
  }

  async function next() {
    await saving.current
    await onNext()
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const option = options[Number(event.key) - 1]
      if (option) pick(option)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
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
        <p className="muted">{question(note, card.cardType)}</p>
      </div>

      <div className="tap-status" aria-live="polite">
        {!answered ? <button className="btn tap-unsure" onClick={() => pick(null)}>I don’t know</button> : null}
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
          <button key={option} className={`tap-tile ${tileSize(option)} ${tileState(option)}`} lang={tileLang} disabled={answered} onClick={() => pick(option)}>
            <span>{option}</span>
          </button>
        ))}
      </div>
    </main>
  )
}

function question(note: Note, cardType: CardRecord['cardType']): string {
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
