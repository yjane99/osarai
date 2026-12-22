import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  State,
  type Card,
  type Grade,
} from 'ts-fsrs'
import type { CardRecord, StoredFsrs } from '../types'

export { Rating, State }
export type { Grade }

export function makeScheduler(desiredRetention: number) {
  return fsrs(
    generatorParameters({
      request_retention: desiredRetention,
      enable_fuzz: true,
      enable_short_term: true,
    }),
  )
}

export function emptyFsrs(now = new Date()): StoredFsrs {
  return serializeFsrs(createEmptyCard(now))
}

export function serializeFsrs(card: Card): StoredFsrs {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : undefined,
  }
}

export function hydrateFsrs(stored: StoredFsrs): Card {
  return {
    due: new Date(stored.due),
    stability: stored.stability,
    difficulty: stored.difficulty,
    elapsed_days: stored.elapsed_days,
    scheduled_days: stored.scheduled_days,
    learning_steps: stored.learning_steps,
    reps: stored.reps,
    lapses: stored.lapses,
    state: stored.state as Card['state'],
    last_review: stored.last_review ? new Date(stored.last_review) : undefined,
  }
}

export function applyGrade(card: CardRecord, rating: Grade, desiredRetention: number, now = new Date()) {
  const scheduler = makeScheduler(desiredRetention)
  const result = scheduler.next(hydrateFsrs(card), now, rating)
  return {
    next: {
      ...card,
      ...serializeFsrs(result.card),
    },
    log: result.log,
  }
}

export function previewIntervals(card: CardRecord, desiredRetention: number, now = new Date()) {
  const scheduler = makeScheduler(desiredRetention)
  const preview = scheduler.repeat(hydrateFsrs(card), now)
  return {
    again: preview[Rating.Again].card.due,
    hard: preview[Rating.Hard].card.due,
    good: preview[Rating.Good].card.due,
    easy: preview[Rating.Easy].card.due,
  }
}

export function retrievability(card: CardRecord, desiredRetention: number, now = new Date()) {
  if (card.state === State.New) return 0
  return makeScheduler(desiredRetention).get_retrievability(hydrateFsrs(card), now, false)
}

export function formatInterval(due: Date, now = new Date()): string {
  const ms = due.getTime() - now.getTime()
  const minutes = Math.round(ms / 60000)
  if (minutes < 60) return `${Math.max(1, minutes)}m`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days}d`
  const months = Math.round(days / 30)
  if (months < 12) return `${months}mo`
  return `${Math.round(months / 12)}y`
}
