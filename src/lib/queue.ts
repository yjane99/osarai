import { Rating, State } from 'ts-fsrs'
import type { CardRecord, NewSource, ReviewLogRecord, Settings } from '../types'
import { db } from './db'
import { startOfDay } from './ids'
import { KANA } from './kana'
import { masteryLevel } from './stats'

export interface QueueCounts {
  due: number
  newAvailable: number
  learning: number
}

function isDue(card: CardRecord, now: Date): boolean {
  return !card.suspended && new Date(card.due).getTime() <= now.getTime()
}

export async function newCardsIntroducedToday(): Promise<number> {
  const start = startOfDay().toISOString()
  const logs = await db.reviewLogs.where('reviewedAt').aboveOrEqual(start).toArray()
  const firstReviews = new Set<string>()
  for (const log of logs) {
    if (log.prev.state === State.New) firstReviews.add(log.cardId)
  }
  return firstReviews.size
}

export async function buildSrsQueue(settings: Settings, now = new Date()): Promise<CardRecord[]> {
  const cards = await db.cards.toArray()
  const dueLearning = cards
    .filter((card) => isDue(card, now) && (card.state === State.Learning || card.state === State.Relearning))
    .sort((a, b) => a.due.localeCompare(b.due))
  const dueReview = cards
    .filter((card) => isDue(card, now) && card.state === State.Review)
    .sort((a, b) => a.due.localeCompare(b.due))

  const fresh = await pickNewCards(cards, settings, now)
  return burySiblings([...dueLearning, ...dueReview, ...fresh], settings.burySiblings)
}

// Decks added from files come after your own words, oldest first, and before the N5 words.
const DECK_ORDER = ['deck_kana', 'deck_kanji', 'deck_custom', 'file', 'deck_vocab']
const deckRank = (deckId: string) => DECK_ORDER.indexOf(DECK_ORDER.includes(deckId) ? deckId : 'file')
const TYPE_ORDER = { recognition: 0, reading: 1, production: 2 }
// あいうえお order: all of hiragana, then all of katakana.
const KANA_ORDER = new Map(
  (['hiragana', 'katakana'] as const)
    .flatMap((script) => KANA.filter((item) => item.script === script))
    .map((item, index) => [`kana_${item.script}_${item.kana}`, index]),
)

/** Study order for new cards. Within a note, recognition comes before recall. */
export function compareNew(a: CardRecord, b: CardRecord): number {
  return deckRank(a.deckId) - deckRank(b.deckId)
    || a.deckId.localeCompare(b.deckId)
    || (KANA_ORDER.get(a.noteId) ?? 0) - (KANA_ORDER.get(b.noteId) ?? 0)
    || a.noteId.localeCompare(b.noteId)
    || TYPE_ORDER[a.cardType] - TYPE_ORDER[b.cardType]
}

export function sourceOf(deckId: string): NewSource {
  if (deckId === 'deck_kana') return 'kana'
  return deckId === 'deck_kanji' ? 'kanji' : 'words'
}

/** Leaves out new cards from decks that are switched off in My notes. */
async function withoutPausedDecks(cards: CardRecord[]): Promise<CardRecord[]> {
  const paused = new Set(await db.decks.filter((deck) => Boolean(deck.paused)).primaryKeys())
  return paused.size === 0 ? cards : cards.filter((card) => card.state !== State.New || !paused.has(card.deckId))
}

/** Orders new cards within each chosen source, then takes one from each in turn. */
export function mixNewCards(cards: CardRecord[], sources: NewSource[], bury: boolean): CardRecord[] {
  const groups = sources.map((source) => burySiblings(
    cards.filter((card) => sourceOf(card.deckId) === source).sort(compareNew),
    bury,
  ))
  const longest = Math.max(0, ...groups.map((group) => group.length))
  return Array.from({ length: longest }, (_, i) => groups.flatMap((group) => group.slice(i, i + 1))).flat()
}

/** Today's remaining new cards. Buried siblings are dropped before the cap, so they do not use up slots. */
async function pickNewCards(cards: CardRecord[], settings: Settings, now: Date): Promise<CardRecord[]> {
  const due = cards.filter((card) => isDue(card, now) && card.state !== State.New)
  let limit = Math.max(0, settings.newPerDay - await newCardsIntroducedToday())
  if (due.length >= settings.heavyDueThreshold) limit = Math.min(limit, 3)

  const buried = new Set<string>()
  if (settings.burySiblings) {
    const today = await db.reviewLogs.where('reviewedAt').aboveOrEqual(startOfDay(now).toISOString()).toArray()
    for (const item of [...due, ...today]) buried.add(item.noteId)
  }
  const active = await withoutPausedDecks(cards)
  const fresh = active.filter((card) => !card.suspended && card.state === State.New && !buried.has(card.noteId))
  return mixNewCards(fresh, settings.newFrom, settings.burySiblings).slice(0, limit)
}

export function burySiblings(cards: CardRecord[], enabled: boolean): CardRecord[] {
  if (!enabled) return cards
  const seen = new Set<string>()
  const kept: CardRecord[] = []
  for (const card of cards) {
    if (seen.has(card.noteId)) continue
    seen.add(card.noteId)
    kept.push(card)
  }
  return kept
}

export async function cardsForNotes(noteIds: string[]): Promise<CardRecord[]> {
  if (noteIds.length === 0) return []
  const cards = await db.cards.where('noteId').anyOf(noteIds).toArray()
  const order = new Map(noteIds.map((id, index) => [id, index]))
  return cards
    .filter((card) => !card.suspended)
    // All recognition first, so one card does not give away the answer to the next.
    .sort((a, b) => TYPE_ORDER[a.cardType] - TYPE_ORDER[b.cardType] || (order.get(a.noteId) ?? 0) - (order.get(b.noteId) ?? 0))
}

export const SMART_QUIZ_SIZE = 30
const SMART_QUIZ_NEW = 5

/**
 * Least mastered first, then least reviewed, then longest unseen, one card per note.
 * A few slots go to never-practised cards, within today's new-card allowance.
 */
export function pickSmartQuiz(
  cards: CardRecord[],
  logs: ReviewLogRecord[],
  newAllowance: number,
  sources: NewSource[],
  size = SMART_QUIZ_SIZE,
): CardRecord[] {
  const history = new Map<string, { reviews: number; correct: number; last: string }>()
  for (const log of logs) {
    const entry = history.get(log.cardId) ?? { reviews: 0, correct: 0, last: '' }
    entry.reviews += 1
    if (log.rating !== Rating.Again) entry.correct += 1
    if (log.reviewedAt > entry.last) entry.last = log.reviewedAt
    history.set(log.cardId, entry)
  }

  const active = cards.filter((card) => !card.suspended)
  const practised = active
    .flatMap((card) => {
      const entry = history.get(card.id)
      if (!entry) return []
      const accuracy = entry.correct / entry.reviews
      return [{ card, ...entry, accuracy, level: masteryLevel(accuracy, entry.reviews) }]
    })
    .sort((a, b) => a.level - b.level || a.reviews - b.reviews || a.accuracy - b.accuracy || a.last.localeCompare(b.last))
    .map((item) => item.card)

  const fresh = active.filter((card) => !history.has(card.id) && card.state === State.New)

  const known = burySiblings(practised, true)
  const knownNotes = new Set(known.map((card) => card.noteId))
  const unseen = mixNewCards(fresh, sources, true)
    .filter((card) => !knownNotes.has(card.noteId))
    .slice(0, newAllowance)

  const newSlots = Math.min(unseen.length, Math.max(SMART_QUIZ_NEW, size - known.length))
  const picked = [...known.slice(0, size - newSlots), ...unseen.slice(0, newSlots)]
  for (let i = picked.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[picked[i], picked[j]] = [picked[j], picked[i]]
  }

  // Kana go both ways in turn: character to sound, then sound to character.
  const byId = new Map(active.map((card) => [card.id, card]))
  return picked.map((card, index) => {
    if (sourceOf(card.deckId) !== 'kana') return card
    return byId.get(`${card.noteId}:${index % 2 === 0 ? 'production' : 'recognition'}`) ?? card
  })
}

export async function buildSmartQuiz(settings: Settings): Promise<CardRecord[]> {
  const allowance = Math.max(0, settings.newPerDay - await newCardsIntroducedToday())
  return pickSmartQuiz(await withoutPausedDecks(await db.cards.toArray()), await db.reviewLogs.toArray(), allowance, settings.newFrom)
}

export async function queueCounts(settings: Settings, now = new Date()): Promise<QueueCounts> {
  const cards = await db.cards.toArray()
  const due = cards.filter((card) => isDue(card, now) && card.state !== State.New).length
  const learning = cards.filter((card) => isDue(card, now) && (card.state === State.Learning || card.state === State.Relearning)).length
  const newAvailable = (await pickNewCards(cards, settings, now)).length
  return { due, newAvailable, learning }
}

export async function forecast(days: number, now = new Date()): Promise<Array<{ day: string; count: number }>> {
  const cards = await db.cards.filter((card) => !card.suspended && card.state !== State.New).toArray()
  const result: Array<{ day: string; count: number }> = []
  for (let i = 0; i < days; i += 1) {
    const start = startOfDay(now)
    start.setDate(start.getDate() + i)
    const end = new Date(start)
    end.setDate(end.getDate() + 1)
    const count = cards.filter((card) => {
      const due = new Date(card.due)
      if (i === 0) return due < end
      return due >= start && due < end
    }).length
    result.push({ day: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`, count })
  }
  return result
}
