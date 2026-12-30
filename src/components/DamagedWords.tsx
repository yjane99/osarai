import { useState } from 'react'
import { deleteNotes } from '../lib/notes'
import type { Note } from '../types'

const SHOWN = 50

/** Offers to clear out the nonsense that older versions made from files they couldn't read. */
export function DamagedWords({ notes, onRemoved }: { notes: Note[]; onRemoved: () => Promise<void> }) {
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')
  const count = `${notes.length.toLocaleString()} damaged ${notes.length === 1 ? 'word' : 'words'}`

  async function remove() {
    if (!window.confirm(`Remove ${count}?\n\nYour other words and your progress stay. This cannot be undone.`)) return
    setRemoving(true)
    setError('')
    try {
      await deleteNotes(notes.map((note) => note.id))
      await onRemoved()
    } catch {
      setError('They couldn’t be removed. Nothing was changed.')
      setRemoving(false)
    }
  }

  return (
    <div className="card stack">
      <h2>{count}</h2>
      <p className="muted">These came from a file Osarai couldn’t read, such as an Anki deck. Removing them keeps your other words and your progress.</p>
      <details>
        <summary>See {notes.length > SHOWN ? `the first ${SHOWN}` : 'them'}</summary>
        <div className="damaged-list">
          {notes.slice(0, SHOWN).map((note) => <div key={note.id}>{note.expression.slice(0, 40)} · {note.meaning.slice(0, 40)}</div>)}
        </div>
      </details>
      <button className="btn danger" disabled={removing} onClick={() => void remove()}>{removing ? 'Removing…' : 'Remove them'}</button>
      {error ? <div className="banner" role="status">{error}</div> : null}
    </div>
  )
}
