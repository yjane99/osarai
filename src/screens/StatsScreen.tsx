import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MasteryChart } from '../components/MasteryChart'
import { Ring } from '../components/Ring'
import { answerFor, promptFor } from '../lib/cards'
import { db } from '../lib/db'
import { forecast } from '../lib/queue'
import { startSession } from '../lib/session'
import {
  daysAgo, formatTime, heatmap, masteryCounts, masteryHistory, percent, quizHistory, scoreGroups, scoreTone, studyStreak, trickyCards,
  type QuizRecord, type Score,
} from '../lib/stats'
import type { CardRecord, Note, ReviewLogRecord } from '../types'

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'tricky', label: 'Tricky' },
  { id: 'quizzes', label: 'Quizzes' },
] as const

const PERIODS = [
  { days: null, label: 'All time' },
  { days: 30, label: 'Last 30 days' },
  { days: 7, label: 'Last 7 days' },
] as const

const MASTERY = [
  { key: 'mastered', label: 'Mastered' },
  { key: 'good', label: 'Good' },
  { key: 'confirm', label: 'Getting there' },
  { key: 'weak', label: 'Needs work' },
] as const

const TRICKY_LIMIT = 20

interface StatsData {
  logs: ReviewLogRecord[]
  cards: CardRecord[]
  notes: Map<string, Note>
  upcoming: Array<{ day: string; count: number }>
}

async function loadStats(): Promise<StatsData> {
  const [logs, cards, notes, upcoming] = await Promise.all([db.reviewLogs.toArray(), db.cards.toArray(), db.notes.toArray(), forecast(7)])
  return { logs, cards, notes: new Map(notes.map((note) => [note.id, note])), upcoming }
}

export function StatsScreen() {
  const [data, setData] = useState<StatsData | null>(null)
  // Kept in the address, so Back from a quiz returns to the right tab.
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((item) => item.id === params.get('tab'))?.id ?? 'overview'

  useEffect(() => { void loadStats().then(setData) }, [])

  // Misses restart from zero, otherwise the very next one would pause the card again.
  async function resume(card: CardRecord) {
    await db.cards.update(card.id, { suspended: false, leech: false, lapses: 0 })
    setData(await loadStats())
  }

  if (!data) return <main className="screen"><h1>Stats</h1></main>

  return (
    <main className="screen stack">
      <h1>Stats</h1>
      <div className="segmented" role="group" aria-label="Stats sections">
        {TABS.map((item) => (
          <button key={item.id} aria-pressed={tab === item.id} onClick={() => setParams(item.id === 'overview' ? {} : { tab: item.id }, { replace: true })}>
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'overview' ? <Overview data={data} /> : null}
      {tab === 'tricky' ? <Tricky data={data} onResume={resume} /> : null}
      {tab === 'quizzes' ? <Quizzes logs={data.logs} /> : null}
    </main>
  )
}

function Empty({ children }: { children: string }) {
  return (
    <div className="card stack">
      <p className="muted">{children}</p>
      <Link className="btn primary" to="/">Go to Home</Link>
    </div>
  )
}

function Overview({ data }: { data: StatsData }) {
  const { logs, notes, upcoming } = data
  const [days, setDays] = useState<number | null>(null)
  const recent = useMemo(() => (days === null ? logs : logs.filter((log) => daysAgo(log.reviewedAt) < days)), [logs, days])
  const groups = useMemo(() => scoreGroups(recent, notes), [recent, notes])
  const mastery = useMemo(() => masteryCounts(logs), [logs])
  const history = useMemo(() => masteryHistory(logs, days), [logs, days])

  if (logs.length === 0) return <Empty>Your scores will show up here after your first quiz or review.</Empty>

  const { all } = groups
  const heat = heatmap(logs)
  const seen = MASTERY.reduce((sum, { key }) => sum + mastery[key], 0)
  const busiest = Math.max(1, ...upcoming.map((day) => day.count))

  return (
    <>
      <select className="field period" aria-label="Time period" value={days ?? ''} onChange={(event) => setDays(event.target.value ? Number(event.target.value) : null)}>
        {PERIODS.map((item) => <option key={item.label} value={item.days ?? ''}>{item.label}</option>)}
      </select>

      <div className="card score-hero">
        <Ring right={all.right} total={all.total} size={104} />
        <dl>
          <div><dt>Right answers</dt><dd>{all.right} / {all.total}</dd></div>
          <div><dt>Study time</dt><dd>{formatTime(all.ms)}</dd></div>
          <div><dt>Per question</dt><dd>{all.total ? `${(all.ms / all.total / 1000).toFixed(1)}s` : '—'}</dd></div>
          <div><dt>Days in a row</dt><dd>{studyStreak(logs)}</dd></div>
        </dl>
      </div>

      {all.total === 0 ? <p className="muted">No answers in this period.</p> : null}
      {groups.kinds.length > 0 ? (
        <div className="score-cards">
          {groups.kinds.map((item) => (
            <div className="stat score-card" key={item.label}>
              <div>
                <strong>{item.label}</strong>
                <small className="muted">{item.right} / {item.total}<br />{formatTime(item.ms)}</small>
              </div>
              <Ring right={item.right} total={item.total} />
            </div>
          ))}
        </div>
      ) : null}

      <div className="card stack">
        <div>
          <h2>Mastery</h2>
          <p className="muted section-note">How many times in a row you got each one right.</p>
        </div>
        <div className="mastery-bar" aria-hidden="true">
          {MASTERY.map(({ key }) => (mastery[key] ? <i key={key} className={`tone-${key}`} style={{ flexGrow: mastery[key] / seen }} /> : null))}
        </div>
        <div className="mastery-counts">
          {MASTERY.map(({ key, label }) => <div key={key}><strong>{mastery[key]}</strong><small><i className={`tone-${key}`} />{label}</small></div>)}
        </div>
        <MasteryChart points={history} />
      </div>

      <ScoreBars title="By question type" scores={groups.directions} />
      <ScoreBars title="By kana group" scores={groups.families} />

      <div className="card">
        <h2>Study days</h2>
        <p className="muted section-note">Last 12 weeks. Darker means more answers.</p>
        <div className="heat" style={{ marginTop: 12 }}>
          {heat.map((day) => (
            <span key={day.day} className={day.count > 20 ? 'c3' : day.count > 8 ? 'c2' : day.count > 0 ? 'c1' : ''} title={`${day.day}: ${day.count}`} />
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Reviews coming up</h2>
        <div className="bars" style={{ marginTop: 12 }}>
          {upcoming.map((day, index) => (
            <div className="bar" key={day.day}>
              <span>{index === 0 ? 'Today' : new Date(`${day.day}T00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })}</span>
              <i style={{ width: `${(day.count / busiest) * 100}%` }} />
              <span>{day.count}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}

function ScoreBars({ title, scores }: { title: string; scores: Score[] }) {
  if (scores.length === 0) return null
  return (
    <div className="card">
      <h2>{title}</h2>
      <div className="score-bars">
        {scores.map((item) => {
          const value = percent(item.right, item.total)
          return (
            <div key={item.label}>
              <span className="jp">{item.label}</span>
              <small className="muted">{item.right} / {item.total}</small>
              <strong>{value}%</strong>
              <div className="score-track" aria-hidden="true"><i className={scoreTone(value)} style={{ width: `${value}%` }} /></div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Tricky({ data, onResume }: { data: StatsData; onResume: (card: CardRecord) => Promise<void> }) {
  const navigate = useNavigate()
  const cards = new Map(data.cards.map((card) => [card.id, card]))
  const paused = data.cards.filter((card) => card.leech)
  const tricky = trickyCards(data.logs).flatMap((item) => {
    const card = cards.get(item.cardId)
    const note = data.notes.get(item.noteId)
    return card && note && !card.suspended ? [{ ...item, card, note }] : []
  }).slice(0, TRICKY_LIMIT)

  async function practise() {
    await startSession(tricky.map((item) => item.cardId), 'practice', 'Tricky ones', 'tap')
    navigate('/review')
  }

  return (
    <>
      {tricky.length === 0 ? (
        <Empty>Nothing tricky right now. Anything you miss will show up here until you get it right three times in a row.</Empty>
      ) : (
        <>
          <button className="btn accent" onClick={() => void practise()}>Practise these · {tricky.length}</button>
          <div className="card">
            <h2>Missed most</h2>
            <p className="muted section-note">Get one right three times in a row and it leaves this list.</p>
            {tricky.map(({ cardId, card, note, wrong, total }) => (
              <Link className="answer-row" key={cardId} to={`/entry/${note.id}`}>
                <span className="jp">{promptFor(note, card.cardType)} <span className="muted">→</span> {answerFor(note, card.cardType)}</span>
                <small className="muted">missed {wrong} of {total}</small>
              </Link>
            ))}
          </div>
        </>
      )}
      {paused.length > 0 ? (
        <div className="card">
          <h2>Paused cards</h2>
          <p className="muted section-note">You kept forgetting these, so they’re resting. Resume one when you’re ready.</p>
          {paused.map((card) => (
            <div className="answer-row" key={card.id}>
              <span className="jp" lang="ja">{data.notes.get(card.noteId)?.expression ?? '—'}</span>
              <button className="btn" onClick={() => void onResume(card)}>Resume</button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  )
}

function Quizzes({ logs }: { logs: ReviewLogRecord[] }) {
  const quizzes = useMemo(() => quizHistory(logs).reverse(), [logs])
  if (quizzes.length === 0) return <Empty>Every quiz and review you do will be listed here.</Empty>

  const answered = quizzes.reduce((sum, quiz) => sum + quiz.answers.length, 0)
  const time = quizzes.reduce((sum, quiz) => sum + quiz.ms, 0)
  const age = (quiz: QuizRecord) => daysAgo(quiz.startedAt)
  const sections = [
    { title: 'Last 7 days', items: quizzes.filter((quiz) => age(quiz) < 7) },
    { title: 'Last 30 days', items: quizzes.filter((quiz) => age(quiz) >= 7 && age(quiz) < 30) },
    { title: 'Older', items: quizzes.filter((quiz) => age(quiz) >= 30) },
  ].filter((section) => section.items.length > 0)

  return (
    <>
      <div className="stat-grid">
        <div className="stat"><span className="muted">Quizzes</span><strong>{quizzes.length}</strong></div>
        <div className="stat"><span className="muted">Avg. length</span><strong>{Math.round(answered / quizzes.length)}</strong></div>
        <div className="stat"><span className="muted">Avg. time</span><strong>{formatTime(time / quizzes.length)}</strong></div>
      </div>
      {sections.map((section) => (
        <div className="card" key={section.title}>
          <h2>{section.title}</h2>
          {section.items.map((quiz) => {
            const value = percent(quiz.right, quiz.answers.length)
            return (
              <Link className="quiz-row" key={quiz.id} to={`/stats/quiz/${encodeURIComponent(quiz.id)}`}>
                <small className="muted">#{quiz.number}</small>
                <span>
                  {quiz.title}
                  <small className="muted">{whenLabel(quiz.startedAt)} · {quiz.answers.length} {quiz.answers.length === 1 ? 'question' : 'questions'}</small>
                </span>
                <strong className={`score-text ${scoreTone(value)}`}>{value}%</strong>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.500 6 6 6-6 6" /></svg>
              </Link>
            )
          })}
        </div>
      ))}
    </>
  )
}

function whenLabel(iso: string): string {
  const days = daysAgo(iso)
  const time = new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (days === 0) return `Today, ${time}`
  return days === 1 ? `Yesterday, ${time}` : `${days} days ago`
}
