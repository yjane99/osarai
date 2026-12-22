import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { FuriganaExample, JapaneseText } from '../components/JapaneseText'
import { TapQuiz } from '../components/TapQuiz'
import { answerFor, isAnswerCorrect, promptLabel } from '../lib/cards'
import { db, getSettings } from '../lib/db'
import { formatInterval, previewIntervals, Rating, type Grade } from '../lib/srs'
import { choiceOptions, currentCard, getSession, gradeCurrent, sessionSummary, startSession, undoLast, type SessionSummary } from '../lib/session'
import type { CardRecord, Note, SessionState, Settings } from '../types'

export function ReviewScreen() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [card, setCard] = useState<CardRecord | null>(null)
  const [note, setNote] = useState<Note | null>(null)
  const [pool, setPool] = useState<Note[]>([])
  const [revealed, setRevealed] = useState(false)
  const [animate, setAnimate] = useState(false)
  const [typed, setTyped] = useState('')
  const [feedback, setFeedback] = useState('')
  const [progress, setProgress] = useState({ index: 0, total: 0, title: '' })
  const [format, setFormat] = useState<SessionState['format']>()
  const [startedAt, setStartedAt] = useState(() => Date.now())
  const [done, setDone] = useState(false)
  const [summary, setSummary] = useState<SessionSummary | null>(null)
  const busy = useRef(false)

  async function load() {
    const session = await getSession()
    const nextSettings = await getSettings()
    setSettings(nextSettings)
    setFormat(session?.format)
    const current = session ? await currentCard(session) : null
    if (!session || !current) {
      setSummary(session ? await sessionSummary(session) : null)
      setDone(true)
      setCard(null)
      setNote(null)
      setProgress({ index: 0, total: 0, title: session?.title ?? 'Review' })
      return
    }
    // Loaded before anything is shown, so the choices never reshuffle on screen. Own notes borrow choices from the N5 words.
    const { deckId } = current.card
    const nextPool = await db.notes.where('deckId').anyOf(deckId === 'deck_custom' ? [deckId, 'deck_vocab'] : [deckId]).toArray()
    setCard(current.card)
    setNote(current.note)
    setPool(nextPool)
    setProgress({ index: current.index, total: session.cardIds.length, title: session.title })
    setRevealed(false)
    setTyped('')
    setFeedback('')
    setStartedAt(Date.now())
    setDone(false)
  }

  useEffect(() => { void load() }, [])

  const options = useMemo(() => {
    if (!note || !card) return []
    return choiceOptions(note, card.cardType, pool)
  }, [note, card, pool])

  // With nothing to choose between, fall back to the usual review style.
  const tapQuiz = format === 'tap' && options.length > 1

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (tapQuiz || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      if (!revealed) {
        // Only flip mode reveals by key; focused buttons, links and inputs keep their own keys.
        if (settings?.quizMode !== 'flip') return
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
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Taps get a short entrance. Keyboard reveals are instant, because fast reviewers repeat them constantly.
  function reveal(byTap: boolean) {
    setAnimate(byTap)
    setRevealed(true)
  }

  async function grade(rating: Grade) {
    if (!card || !settings || !revealed || busy.current) return
    busy.current = true
    try {
      await gradeCurrent(card, rating, settings, Date.now() - startedAt)
      await load()
    } finally {
      busy.current = false
    }
  }

  async function practiceMissed() {
    if (!summary) return
    await startSession(summary.missed.map((item) => item.cardId), 'practice', 'Missed items', format)
    await load()
  }

  function checkTyped() {
    if (!note || !card) return
    setFeedback(isAnswerCorrect(note, card.cardType, typed) ? 'Correct' : `Answer: ${answerFor(note, card.cardType)}`)
    reveal(false)
  }

  if (!settings) return <main className="screen">Loading…</main>

  if (done) {
    return (
      <main className="screen stack stagger">
        {summary && summary.total > 0 ? (
          <>
            <div className="topbar">
              <div>
                <h1>Session complete</h1>
                <p className="muted">{progress.title}</p>
              </div>
              <button className="btn ghost" onClick={() => void undoLast().then(load)}>Undo</button>
            </div>
            <div className="stat-grid">
              <div className="stat"><span className="muted">Score</span><strong>{Math.round((summary.correct / summary.total) * 100)}%</strong></div>
              <div className="stat"><span className="muted">First try</span><strong>{summary.correct} / {summary.total}</strong></div>
              <div className="stat"><span className="muted">Time</span><strong>{formatDuration(summary.elapsedMs)}</strong></div>
            </div>
            {summary.missed.length > 0 ? (
              <>
                <div className="card">
                  <h2>Missed</h2>
                  {summary.missed.map(({ cardId, note: item }) => (
                    <Link className="note-row" key={cardId} to={`/entry/${item.id}`}>
                      <span className="jp" lang="ja">{item.expression}</span>
                      <span className="muted" style={{ textAlign: 'right' }}>{item.meaning}</span>
                    </Link>
                  ))}
                </div>
                <button className="btn accent" onClick={() => void practiceMissed()}>Practise missed · {summary.missed.length}</button>
              </>
            ) : <p className="muted">Nothing missed.</p>}
          </>
        ) : (
          <>
            <h1>No review in progress</h1>
            <p className="muted">Start one from Home, or pick items in the Library.</p>
          </>
        )}
        <Link className="btn primary" to="/">Back home</Link>
      </main>
    )
  }

  if (!card || !note) return <main className="screen">No card loaded. Start a review from Home or Library.</main>

  if (tapQuiz) {
    return (
      <TapQuiz
        key={progress.index}
        note={note}
        card={card}
        options={options}
        settings={settings}
        index={progress.index}
        total={progress.total}
        onAnswer={(correct) => gradeCurrent(card, correct ? Rating.Good : Rating.Again, settings, Date.now() - startedAt)}
        onNext={load}
      />
    )
  }

  const preview = previewIntervals(card, settings.desiredRetention)
  const hideReading = card.cardType === 'reading'
  const answerLang = card.cardType === 'recognition' ? undefined : 'ja'

  return (
    <main className="screen stack">
      <div className="topbar">
        <div>
          <div className="muted">{progress.title}</div>
          <strong>{progress.index + 1} / {progress.total}</strong>
        </div>
        <button className="btn ghost" onClick={() => void undoLast().then(load)}>Undo</button>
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
              <button key={option} className="btn" lang={answerLang} onClick={(event) => { setFeedback(option === answerFor(note, card.cardType) ? 'Correct' : `Answer: ${answerFor(note, card.cardType)}`); reveal(event.detail > 0) }}>
                {option}
              </button>
            ))}
          </div>
        ) : null}

        {settings.quizMode === 'type' && !revealed ? (
          <form className="stack" onSubmit={(event) => { event.preventDefault(); checkTyped() }}>
            <input key={progress.index} autoFocus autoCapitalize="none" autoComplete="off" autoCorrect="off" className="field" value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Type the answer" />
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

function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}
