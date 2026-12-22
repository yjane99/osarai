import { useLoaderData, useRevalidator } from 'react-router-dom'
import { ReviewCard } from '../components/ReviewCard'
import { SessionResults } from '../components/SessionResults'
import { TapQuiz } from '../components/TapQuiz'
import type { LoaderData, reviewLoader } from '../lib/loaders'
import { gradeCurrent, startSession, undoLast } from '../lib/session'
import { Rating, type Grade } from '../lib/srs'

export function ReviewScreen() {
  const { session, summary, question, settings } = useLoaderData() as LoaderData<typeof reviewLoader>
  // The session lives in the database. After each change, reading it again gives the next question.
  const { revalidate } = useRevalidator()

  async function undo() {
    await undoLast()
    await revalidate()
  }

  async function practiseMissed(cardIds: string[]) {
    await startSession(cardIds, 'practice', 'Missed items', session?.format)
    await revalidate()
  }

  if (!session || !question) {
    return <SessionResults title={session?.title ?? 'Review'} summary={summary} onUndo={undo} onPractiseMissed={practiseMissed} />
  }

  const { card, index } = question
  const key = `${session.startedAt}:${index}`
  const save = (rating: Grade, elapsedMs: number) => gradeCurrent(card, rating, settings, elapsedMs)

  // With nothing to choose between, fall back to the usual review style.
  if (session.format === 'tap' && question.options.length > 1) {
    return (
      <TapQuiz
        key={key}
        question={question}
        settings={settings}
        onAnswer={(correct, elapsedMs) => save(correct ? Rating.Good : Rating.Again, elapsedMs)}
        onNext={revalidate}
      />
    )
  }

  return (
    <ReviewCard
      key={key}
      question={question}
      title={session.title}
      settings={settings}
      onGrade={async (rating, elapsedMs) => { await save(rating, elapsedMs); await revalidate() }}
      onUndo={undo}
    />
  )
}
