import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { NoteForm } from '../components/NoteForm'
import { ScreenHeader } from '../components/ScreenHeader'
import { db } from '../lib/db'
import { matchesQuery } from '../lib/search'
import { createNote, EMPTY_DRAFT, type NoteDraft } from '../lib/notes'
import type { Note } from '../types'

export function NotesScreen() {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [query, setQuery] = useState('')
  const [added, setAdded] = useState(0)

  useEffect(() => {
    void db.notes.where('deckId').equals('deck_custom').toArray().then(setNotes)
  }, [added])

  async function add(draft: NoteDraft) {
    await createNote(draft)
    setAdded((count) => count + 1)
  }

  const visible = (notes ?? []).filter((note) => matchesQuery(note, query))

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
        {notes && visible.length === 0 ? <p className="muted">{query.trim() ? 'No matches.' : 'No notes yet.'}</p> : null}
      </div>
    </main>
  )
}
