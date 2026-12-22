import { Rating, type Grade } from 'ts-fsrs'
import type { CardRecord, Note, SessionState, Settings } from '../types'
import { db } from './db'
import { uid } from './ids'
import { answerFor, isAnswerCorrect, promptFor } from './cards'
import { applyGrade, serializeFsrs } from './srs'
import { answerMs } from './stats'

export async function startSession(cardIds: string[], mode: SessionState['mode'], title: string, format?: SessionState['format']) {
  const session: SessionState = {
    id: 'current',
    cardIds,
    index: 0,
    startedAt: new Date().toISOString(),
    mode,
    title,
    format,
  }
  await db.session.put(session)
  await db.undo.delete('last')
  return session
}

export async function getSession() {
  return db.session.get('current')
}

/** Current card, stepping past any whose note was deleted since the session began. */
export async function currentCard(session: SessionState) {
  for (let index = session.index; index < session.cardIds.length; index += 1) {
    const card = await db.cards.get(session.cardIds[index])
    const note = card ? await db.notes.get(card.noteId) : undefined
    if (card && note) {
      if (index !== session.index) await db.session.put({ ...session, index })
      return { card, note, index }
    }
  }
  if (session.index < session.cardIds.length) await db.session.put({ ...session, index: session.cardIds.length })
  return null
}

export interface SessionSummary {
  total: number
  correct: number
  elapsedMs: number
  missed: Array<{ cardId: string; note: Note }>
}

/** Built from review logs, so an undone grade drops out on its own. Score counts first tries only. */
export async function sessionSummary(session: SessionState): Promise<SessionSummary> {
  const ids = new Set(session.cardIds)
  const logs = (await db.reviewLogs.where('reviewedAt').aboveOrEqual(session.startedAt).sortBy('reviewedAt'))
    .filter((log) => ids.has(log.cardId))
  const firstTry = new Map<string, boolean>()
  const missedCards = new Map<string, string>()
  for (const log of logs) {
    if (!firstTry.has(log.cardId)) firstTry.set(log.cardId, log.rating !== Rating.Again)
    if (log.rating === Rating.Again) missedCards.set(log.cardId, log.noteId)
  }
  const missed: SessionSummary['missed'] = []
  for (const [cardId, noteId] of missedCards) {
    const note = await db.notes.get(noteId)
    if (note) missed.push({ cardId, note })
  }
  return {
    total: firstTry.size,
    correct: [...firstTry.values()].filter(Boolean).length,
    elapsedMs: logs.reduce((sum, log) => sum + answerMs(log), 0),
    missed,
  }
}

export async function clearSession() {
  await db.session.delete('current')
  await db.undo.delete('last')
}

export async function gradeCurrent(
  card: CardRecord,
  rating: Grade,
  settings: Settings,
  elapsedMs: number,
) {
  const session = await getSession()
  if (!session) throw new Error('No active session')
  const prev = serializeFsrs({
    due: new Date(card.due),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as 0 | 1 | 2 | 3,
    last_review: card.last_review ? new Date(card.last_review) : undefined,
  })
  const { next } = applyGrade(card, rating, settings.desiredRetention)
  if (next.lapses >= settings.leechThreshold) {
    next.leech = true
    next.suspended = true
  }
  const logId = uid('log')
  await db.transaction('rw', db.cards, db.reviewLogs, db.session, db.undo, async () => {
    await db.cards.put(next)
    await db.reviewLogs.put({
      id: logId,
      cardId: card.id,
      noteId: card.noteId,
      deckId: card.deckId,
      rating,
      reviewedAt: new Date().toISOString(),
      elapsedMs,
      session: { id: session.startedAt, title: session.title },
      prev,
      next: serializeFsrs({
        due: new Date(next.due),
        stability: next.stability,
        difficulty: next.difficulty,
        elapsed_days: next.elapsed_days,
        scheduled_days: next.scheduled_days,
        learning_steps: next.learning_steps,
        reps: next.reps,
        lapses: next.lapses,
        state: next.state as 0 | 1 | 2 | 3,
        last_review: next.last_review ? new Date(next.last_review) : undefined,
      }),
    })
    await db.undo.put({ id: 'last', card, logId, sessionIndex: session.index })
    const nextIds = [...session.cardIds]
    if (rating === Rating.Again) nextIds.push(card.id)
    await db.session.put({ ...session, cardIds: nextIds, index: session.index + 1 })
  })
}

export async function undoLast() {
  const undo = await db.undo.get('last')
  const session = await getSession()
  if (!undo || !session) return
  await db.transaction('rw', db.cards, db.reviewLogs, db.session, db.undo, async () => {
    await db.cards.put(undo.card)
    await db.reviewLogs.delete(undo.logId)
    const cardIds = [...session.cardIds]
    if (cardIds.length > session.index && cardIds[cardIds.length - 1] === undo.card.id && cardIds.length > undo.sessionIndex + 1) {
      cardIds.pop()
    }
    await db.session.put({ ...session, cardIds, index: undo.sessionIndex })
    await db.undo.delete('last')
  })
}

export function choiceOptions(note: Note, cardType: CardRecord['cardType'], pool: Note[]): string[] {
  const correct = answerFor(note, cardType)
  const prompt = promptFor(note, cardType)
  const values = pool
    // Same script only, and nothing that would also be a right answer to this prompt.
    .filter((item) => item.id !== note.id && item.script === note.script && promptFor(item, cardType) !== prompt)
    // A combined kana like みょ would stand out among single ones.
    .filter((item) => note.kind !== 'kana' || item.expression.length === note.expression.length)
    .map((item) => answerFor(item, cardType))
    .filter((value, index, arr) => value && value !== correct && arr.indexOf(value) === index && !isAnswerCorrect(note, cardType, value))
  const shuffled = values.sort(() => Math.random() - 0.5).slice(0, 3)
  return [...shuffled, correct].sort(() => Math.random() - 0.5)
}
