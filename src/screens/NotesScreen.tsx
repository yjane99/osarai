import { useState } from 'react'
import { Link, useLoaderData, useRevalidator } from 'react-router-dom'
import { NoteForm } from '../components/NoteForm'
import { ScreenHeader } from '../components/ScreenHeader'
import type { LoaderData, notesLoader } from '../lib/loaders'
import { matchesQuery } from '../lib/search'
import { createNote, EMPTY_DRAFT, type NoteDraft } from '../lib/notes'

export function NotesScreen() {
  const { notes } = useLoaderData() as LoaderData<typeof notesLoader>
  const { revalidate } = useRevalidator()
  const [query, setQuery] = useState('')
  const [added, setAdded] = useState(0)

  async function add(draft: NoteDraft) {
    await createNote(draft)
    setAdded((count) => count + 1)
    await revalidate()
  }

  const visible = notes.filter((note) => matchesQuery(note, query))

  return (
    <main className="screen stack">
      <ScreenHeader title="My notes" fallback="/">
        <Link className="btn" to="/settings">Import</Link>
      </ScreenHeader>
      <NoteForm key={added} initial={EMPTY_DRAFT} submitLabel="Add note" onSave={add} />
      <input className="search" placeholder="Search notes" value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="card">
        {visible.map((note) => (
          <Link className="note-row" to={`/entry/${note.id}`} key={note.id}>
            <span className="jp" lang="ja">{note.expression}</span>
            <span className="muted">{note.meaning}</span>
          </Link>
        ))}
        {visible.length === 0 ? <p className="muted">{query.trim() ? 'No matches.' : 'No notes yet.'}</p> : null}
      </div>
    </main>
  )
}
