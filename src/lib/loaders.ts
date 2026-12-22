import type { LoaderFunctionArgs } from 'react-router-dom'
import type { NewSource, Note } from '../types'
import { db, getSettings } from './db'
import { listChoices } from './lists'
import { buildSmartQuiz, forecast, queueCounts, SOURCE_DECKS } from './queue'
import { n5Imported } from './seed'
import { choiceOptions, currentCard, getSession, sessionSummary } from './session'
import { masteryByNote, quizHistory } from './stats'

// The router runs these before showing a page, so screens never render without their data.

export type LoaderData<T extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<T>>

export async function homeLoader() {
  const settings = await getSettings()
  const [counts, quiz, week, session, noteCounts] = await Promise.all([
    queueCounts(settings),
    buildSmartQuiz(settings),
    forecast(7),
    getSession(),
    Promise.all((Object.keys(SOURCE_DECKS) as NewSource[]).map(async (source) => ({
      source,
      count: await db.notes.where('deckId').anyOf(SOURCE_DECKS[source]).count(),
    }))),
  ])
  return {
    due: counts.due,
    fresh: counts.newAvailable,
    smartCount: quiz.length,
    week,
    resume: session && session.index < session.cardIds.length ? session : null,
    newFrom: settings.newFrom,
    available: noteCounts.filter((item) => item.count > 0).map((item) => item.source),
  }
}

export async function libraryLoader() {
  const [notes, logs, settings, lists] = await Promise.all([db.notes.toArray(), db.reviewLogs.toArray(), getSettings(), listChoices()])
  return { notes, settings, lists, mastery: masteryByNote(logs) }
}

export async function entryLoader({ params }: LoaderFunctionArgs) {
  const id = params.id ?? ''
  const [note, logs, settings, lists] = await Promise.all([
    db.notes.get(id), db.reviewLogs.where('noteId').equals(id).toArray(), getSettings(), listChoices(),
  ])
  return { note, logs, settings, lists }
}

export async function reviewLoader() {
  const [session, settings] = await Promise.all([getSession(), getSettings()])
  const current = session ? await currentCard(session) : null
  if (!session || !current) return { session, summary: session ? await sessionSummary(session) : null, question: null, settings }

  const { card, note, index } = current
  // Own notes borrow choices from the N5 words.
  const decks = card.deckId === 'deck_custom' ? [card.deckId, 'deck_vocab'] : [card.deckId]
  const pool = await db.notes.where('deckId').anyOf(decks).toArray()
  const question = { card, note, index, total: session.cardIds.length, options: choiceOptions(note, card.cardType, pool) }
  return { session, summary: null, question, settings }
}

export type ReviewQuestion = NonNullable<LoaderData<typeof reviewLoader>['question']>

export async function notesLoader() {
  return { notes: await db.notes.where('deckId').equals('deck_custom').toArray() }
}

export async function listsLoader() {
  const [lists, notes] = await Promise.all([db.lists.toArray(), db.notes.toArray()])
  return { lists, notes: Object.fromEntries(notes.map((note) => [note.id, note])) as Record<string, Note> }
}

export async function statsLoader() {
  const [logs, cards, notes, upcoming] = await Promise.all([db.reviewLogs.toArray(), db.cards.toArray(), db.notes.toArray(), forecast(7)])
  return { logs, cards, notes: new Map(notes.map((note) => [note.id, note])), upcoming }
}

export async function quizLoader({ params }: LoaderFunctionArgs) {
  const quiz = quizHistory(await db.reviewLogs.toArray()).find((item) => item.id === params.id)
  const answers = quiz?.answers ?? []
  const [cards, notes] = await Promise.all([
    db.cards.bulkGet(answers.map((log) => log.cardId)),
    db.notes.bulkGet(answers.map((log) => log.noteId)),
  ])
  return { quiz, rows: answers.map((log, index) => ({ log, card: cards[index], note: notes[index] })) }
}

export async function settingsLoader() {
  const [settings, hasN5] = await Promise.all([getSettings(), n5Imported()])
  return { settings, hasN5 }
}
