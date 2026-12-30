import type { LoaderFunctionArgs } from 'react-router-dom'
import type { Deck, NewSource, Note } from '../types'
import { db, getSettings } from './db'
import { listChoices } from './lists'
import { OWN_DECK_ID } from './notes'
import { buildSmartQuiz, forecast, queueCounts, sourceOf } from './queue'
import { n5Imported } from './seed'
import { choiceOptions, currentCard, getSession, sessionSummary } from './session'
import { masteryByNote, quizHistory } from './stats'

// The router runs these before showing a page, so screens never render without their data.

export type LoaderData<T extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<T>>

export async function homeLoader() {
  const settings = await getSettings()
  const [counts, quiz, week, session, deckIds] = await Promise.all([
    queueCounts(settings),
    buildSmartQuiz(settings),
    forecast(7),
    getSession(),
    db.notes.orderBy('deckId').uniqueKeys(),
  ])
  return {
    due: counts.due,
    fresh: counts.newAvailable,
    smartCount: quiz.length,
    week,
    resume: session && session.index < session.cardIds.length ? session : null,
    newFrom: settings.newFrom,
    available: [...new Set<NewSource>(deckIds.map((id) => sourceOf(String(id))))],
  }
}

export async function libraryLoader() {
  const [notes, logs, settings, lists, decks] = await Promise.all([
    db.notes.toArray(), db.reviewLogs.toArray(), getSettings(), listChoices(), customDecks(),
  ])
  return { notes, settings, lists, decks, mastery: masteryByNote(logs) }
}

/** Your own words first, then decks from files, oldest first. */
async function customDecks(): Promise<Deck[]> {
  const decks = await db.decks.where('kind').equals('custom').toArray()
  return [...decks.filter((deck) => deck.id === OWN_DECK_ID), ...decks.filter((deck) => deck.id !== OWN_DECK_ID)]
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
  // Your own words borrow choices from every other word, because a deck can be tiny.
  const pool = note.kind === 'custom'
    ? await db.notes.where('kind').anyOf('custom', 'vocab').toArray()
    : await db.notes.where('deckId').equals(card.deckId).toArray()
  const question = { card, note, index, total: session.cardIds.length, options: choiceOptions(note, card.cardType, pool) }
  return { session, summary: null, question, settings }
}

export type ReviewQuestion = NonNullable<LoaderData<typeof reviewLoader>['question']>

export async function notesLoader() {
  const [notes, decks, settings] = await Promise.all([
    db.notes.where('kind').equals('custom').toArray(),
    customDecks(),
    getSettings(),
  ])
  return { notes, decks, wordsOff: !settings.newFrom.includes('words') }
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
