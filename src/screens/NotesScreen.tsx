import { useMemo, useState } from 'react'
import { Link, useLoaderData, useRevalidator } from 'react-router-dom'
import { DamagedWords } from '../components/DamagedWords'
import { DeckPicker } from '../components/DeckPicker'
import { NoteForm } from '../components/NoteForm'
import { ScreenHeader } from '../components/ScreenHeader'
import { ShowMore } from '../components/ShowMore'
import { WordImport } from '../components/WordImport'
import { downloadFile } from '../lib/backup'
import type { LoaderData, notesLoader } from '../lib/loaders'
import { createNote, EMPTY_DRAFT, findDamagedWords, type NoteDraft } from '../lib/notes'
import { matchesQuery } from '../lib/search'
import { wordsToCsv } from '../lib/wordFile'

const PAGE = 100

export function NotesScreen() {
  const { notes, decks, wordsOff } = useLoaderData() as LoaderData<typeof notesLoader>
  const { revalidate } = useRevalidator()
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [added, setAdded] = useState(0)
  const [deckId, setDeckId] = useState<string | null>(null)

  async function add(draft: NoteDraft) {
    await createNote(draft)
    setAdded((count) => count + 1)
    await revalidate()
  }

  const damaged = useMemo(() => findDamagedWords(notes), [notes])
  const healthy = useMemo(() => {
    const skip = new Set(damaged)
    return notes.filter((note) => !skip.has(note))
  }, [notes, damaged])
  const counts = useMemo(() => {
    const result: Record<string, number> = {}
    for (const note of healthy) result[note.deckId] = (result[note.deckId] ?? 0) + 1
    return result
  }, [healthy])
  const chosen = decks.find((deck) => deck.id === deckId)
  const inDeck = chosen ? healthy.filter((note) => note.deckId === chosen.id) : healthy
  const visible = inDeck.filter((note) => matchesQuery(note, query))

  function choose(id: string | null) {
    setDeckId(id)
    setShown(PAGE)
  }

  return (
    <main className="screen stack">
      <ScreenHeader title="My notes" fallback="/" />
      {damaged.length > 0 ? <DamagedWords notes={damaged} onRemoved={revalidate} /> : null}
      <NoteForm key={added} initial={EMPTY_DRAFT} submitLabel="Add note" onSave={add} />
      <WordImport onAdded={async (deck) => { await revalidate(); if (deck) choose(deck.id) }} />
      {decks.length > 1 ? <DeckPicker decks={decks} counts={counts} chosen={chosen} wordsOff={wordsOff} onChoose={choose} onChanged={revalidate} /> : null}
      <input className="search" placeholder="Search notes" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE) }} />
      <div className="card">
        {visible.slice(0, shown).map((note) => (
          <Link className="note-row" to={`/entry/${note.id}`} key={note.id}>
            <span className="jp" lang="ja">{note.expression}</span>
            <span className="muted">{note.meaning}</span>
          </Link>
        ))}
        {visible.length > shown ? <ShowMore left={visible.length - shown} onClick={() => setShown(shown + PAGE)} /> : null}
        {visible.length === 0 ? <p className="muted">{query.trim() ? 'No matches.' : 'No notes yet.'}</p> : null}
      </div>
      {inDeck.length > 0 ? (
        <>
          <button className="btn" onClick={() => downloadFile('osarai-words.csv', wordsToCsv(inDeck), 'text/csv')}>{chosen ? 'Export this deck' : 'Export my words'}</button>
          <small className="muted">A CSV for a spreadsheet or another app. To keep your progress, save a backup in Settings.</small>
        </>
      ) : null}
    </main>
  )
}
