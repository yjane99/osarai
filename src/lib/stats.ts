import { Rating } from 'ts-fsrs'
import type { Note, ReviewLogRecord } from '../types'
import { kanaByChar } from './kana'
import { isoDay, startOfDay } from './ids'

export function studyStreak(logs: ReviewLogRecord[], now = new Date()): number {
  const days = new Set(logs.map((log) => isoDay(new Date(log.reviewedAt))))
  let streak = 0
  const cursor = startOfDay(now)
  if (!days.has(isoDay(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (days.has(isoDay(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function heatmap(logs: ReviewLogRecord[], days = 84, now = new Date()): Array<{ day: string; count: number }> {
  const counts = new Map<string, number>()
  for (const log of logs) {
    const day = isoDay(new Date(log.reviewedAt))
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  const result: Array<{ day: string; count: number }> = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = startOfDay(now)
    date.setDate(date.getDate() - i)
    const day = isoDay(date)
    result.push({ day, count: counts.get(day) ?? 0 })
  }
  return result
}

export function noteAccuracy(logs: ReviewLogRecord[], noteId: string) {
  const mine = logs.filter((log) => log.noteId === noteId)
  const correct = mine.filter((log) => log.rating !== Rating.Again).length
  const avgMs = mine.length ? mine.reduce((sum, log) => sum + log.elapsedMs, 0) / mine.length : 0
  return {
    reviews: mine.length,
    correct,
    wrong: mine.length - correct,
    accuracy: mine.length ? correct / mine.length : 0,
    avgMs,
  }
}

export function masteryLevel(accuracy: number, reviews: number): 0 | 1 | 2 | 3 {
  if (reviews === 0) return 0
  if (accuracy < 0.6) return 1
  if (accuracy < 0.85 || reviews < 4) return 2
  return 3
}

/** Mastery for every practised note, in one pass over the logs. Notes without answers are left out. */
export function masteryByNote(logs: ReviewLogRecord[]): Record<string, number> {
  const totals = new Map<string, { reviews: number; correct: number }>()
  for (const log of logs) {
    const entry = totals.get(log.noteId) ?? { reviews: 0, correct: 0 }
    entry.reviews += 1
    if (log.rating !== Rating.Again) entry.correct += 1
    totals.set(log.noteId, entry)
  }
  return Object.fromEntries([...totals].map(([id, { reviews, correct }]) => [id, masteryLevel(correct / reviews, reviews)]))
}

const DAY_MS = 86_400_000
// Leaving a card open should not count as study time.
const MAX_ANSWER_MS = 60_000

export const answerMs = (log: ReviewLogRecord) => Math.min(log.elapsedMs, MAX_ANSWER_MS)
export const isRight = (log: ReviewLogRecord) => log.rating !== Rating.Again
export const byTime = (a: ReviewLogRecord, b: ReviewLogRecord) => a.reviewedAt.localeCompare(b.reviewedAt)

export interface Score {
  label: string
  right: number
  total: number
  ms: number
}

function score(label: string, logs: ReviewLogRecord[]): Score {
  return {
    label,
    right: logs.filter(isRight).length,
    total: logs.length,
    ms: logs.reduce((sum, log) => sum + answerMs(log), 0),
  }
}

export const percent = (right: number, total: number) => (total ? Math.round((right / total) * 100) : 0)

export function scoreTone(value: number): 'good' | 'okay' | 'low' {
  if (value >= 85) return 'good'
  return value >= 65 ? 'okay' : 'low'
}

/** Results split by what was studied, which way it was asked, and kana family. Empty groups are left out. */
export function scoreGroups(logs: ReviewLogRecord[], notes: Map<string, Note>) {
  const pick = (label: string, test: (note: Note, log: ReviewLogRecord) => boolean) =>
    score(label, logs.filter((log) => {
      const note = notes.get(log.noteId)
      return note !== undefined && test(note, log)
    }))
  const type = (log: ReviewLogRecord) => log.cardId.slice(log.cardId.lastIndexOf(':') + 1)
  const isKana = (note: Note) => note.kind === 'kana'
  const family = (note: Note) => (isKana(note) ? kanaByChar(note.expression)?.group : undefined)
  const used = (scores: Score[]) => scores.filter((item) => item.total > 0)
  return {
    all: score('All', logs),
    kinds: used([
      pick('Hiragana', (note) => isKana(note) && note.script === 'hiragana'),
      pick('Katakana', (note) => isKana(note) && note.script === 'katakana'),
      pick('Kanji', (note) => note.kind === 'kanji'),
      pick('Words', (note) => note.kind === 'vocab' || note.kind === 'custom'),
    ]),
    directions: used([
      pick('あ → a', (note, log) => isKana(note) && type(log) === 'recognition'),
      pick('a → あ', (note, log) => isKana(note) && type(log) === 'production'),
      pick('Meaning', (note, log) => !isKana(note) && type(log) === 'recognition'),
      pick('Reading', (note, log) => !isKana(note) && type(log) === 'reading'),
    ]),
    families: used([
      pick('Basic', (note) => family(note) === 'gojuon'),
      pick('Dakuten が', (note) => family(note) === 'dakuten'),
      pick('Handakuten ぱ', (note) => family(note) === 'handakuten'),
      pick('Combined きゃ', (note) => family(note) === 'youon'),
    ]),
  }
}

/** Right answers in a row for each card, ending with its latest answer. */
export function cardStreaks(logs: ReviewLogRecord[]): Map<string, number> {
  const streaks = new Map<string, number>()
  for (const log of [...logs].sort(byTime)) streaks.set(log.cardId, isRight(log) ? (streaks.get(log.cardId) ?? 0) + 1 : 0)
  return streaks
}

export function masteryCounts(logs: ReviewLogRecord[]) {
  const counts = { mastered: 0, good: 0, confirm: 0, weak: 0 }
  for (const streak of cardStreaks(logs).values()) {
    if (streak >= 3) counts.mastered += 1
    else if (streak === 2) counts.good += 1
    else if (streak === 1) counts.confirm += 1
    else counts.weak += 1
  }
  return counts
}

export interface MasteryPoint {
  date: Date
  /** Cards with at least one, two and three right answers in a row. */
  one: number
  two: number
  three: number
}

/** One point per day, starting at zero on the day before the first answer. */
export function masteryHistory(logs: ReviewLogRecord[], days: number | null, now = new Date()): MasteryPoint[] {
  const sorted = [...logs].sort(byTime)
  if (sorted.length === 0) return []
  const streaks = new Map<string, number>()
  const count = { one: 0, two: 0, three: 0 }
  const today = startOfDay(now)
  const cursor = startOfDay(new Date(sorted[0].reviewedAt))
  cursor.setDate(cursor.getDate() - 1)
  const points: MasteryPoint[] = []
  let next = 0
  while (cursor <= today) {
    const end = new Date(cursor)
    end.setDate(end.getDate() + 1)
    while (next < sorted.length && new Date(sorted[next].reviewedAt) < end) {
      const log = sorted[next]
      const before = streaks.get(log.cardId) ?? 0
      const after = isRight(log) ? before + 1 : 0
      streaks.set(log.cardId, after)
      count.one += Number(after >= 1) - Number(before >= 1)
      count.two += Number(after >= 2) - Number(before >= 2)
      count.three += Number(after >= 3) - Number(before >= 3)
      next += 1
    }
    points.push({ date: new Date(cursor), ...count })
    cursor.setDate(cursor.getDate() + 1)
  }
  return days === null ? points : points.slice(-(days + 1))
}

export interface TrickyCard {
  cardId: string
  noteId: string
  wrong: number
  total: number
}

/** Most missed first. A card leaves the list once it is right three times in a row. */
export function trickyCards(logs: ReviewLogRecord[]): TrickyCard[] {
  const streaks = cardStreaks(logs)
  const cards = new Map<string, TrickyCard>()
  for (const log of logs) {
    const card = cards.get(log.cardId) ?? { cardId: log.cardId, noteId: log.noteId, wrong: 0, total: 0 }
    card.total += 1
    if (!isRight(log)) card.wrong += 1
    cards.set(log.cardId, card)
  }
  return [...cards.values()]
    .filter((card) => card.wrong > 0 && (streaks.get(card.cardId) ?? 0) < 3)
    .sort((a, b) => b.wrong - a.wrong || b.wrong / b.total - a.wrong / a.total)
}

export interface QuizRecord {
  id: string
  number: number
  title: string
  startedAt: string
  /** The first answer to each question. Repeats of missed cards are left out, so they do not lift the score. */
  answers: ReviewLogRecord[]
  right: number
  ms: number
}

const OLD_QUIZ_GAP_MS = 15 * 60_000

/** Oldest first. Answers saved before quizzes were recorded are grouped by the pauses between them. */
export function quizHistory(logs: ReviewLogRecord[]): QuizRecord[] {
  const groups = new Map<string, { title: string; logs: ReviewLogRecord[] }>()
  let oldId = ''
  let oldTime = 0
  for (const log of [...logs].sort(byTime)) {
    let id = log.session?.id
    if (!id) {
      const time = Date.parse(log.reviewedAt)
      if (!oldId || time - oldTime > OLD_QUIZ_GAP_MS) oldId = log.reviewedAt
      oldTime = time
      id = oldId
    }
    const group = groups.get(id) ?? { title: log.session?.title ?? 'Earlier answers', logs: [] }
    group.logs.push(log)
    groups.set(id, group)
  }
  return [...groups].map(([id, group], index) => {
    const seen = new Set<string>()
    const answers = group.logs.filter((log) => !seen.has(log.cardId) && seen.add(log.cardId))
    return {
      id,
      number: index + 1,
      title: group.title,
      startedAt: group.logs[0].reviewedAt,
      answers,
      right: answers.filter(isRight).length,
      ms: group.logs.reduce((sum, log) => sum + answerMs(log), 0),
    }
  })
}

export function formatTime(ms: number): string {
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`
}

export function daysAgo(iso: string, now = new Date()): number {
  return Math.round((startOfDay(now).getTime() - startOfDay(new Date(iso)).getTime()) / DAY_MS)
}
