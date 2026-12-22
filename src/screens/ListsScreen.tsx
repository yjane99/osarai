import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ScreenHeader } from '../components/ScreenHeader'
import { db } from '../lib/db'
import { cardsForNotes } from '../lib/queue'
import { startSession } from '../lib/session'
import type { Note, StudyList } from '../types'

const PREVIEW = 12

export function ListsScreen() {
  const navigate = useNavigate()
  const [lists, setLists] = useState<StudyList[] | null>(null)
  const [notes, setNotes] = useState<Record<string, Note>>({})
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')

  useEffect(() => {
    void (async () => {
      const all = await db.notes.toArray()
      setNotes(Object.fromEntries(all.map((note) => [note.id, note])))
      setLists(await db.lists.toArray())
    })()
  }, [])

  async function practice(list: StudyList) {
    const cards = await cardsForNotes(list.noteIds)
    await startSession(cards.map((card) => card.id), 'practice', list.name, 'tap')
    navigate('/review')
  }

  async function update(list: StudyList, patch: Partial<StudyList>) {
    await db.lists.update(list.id, patch)
    setLists(await db.lists.toArray())
  }

  async function finishEditing(list: StudyList) {
    const clean = name.trim()
    if (clean && clean !== list.name) await update(list, { name: clean })
    setEditing(null)
  }

  async function remove(list: StudyList) {
    if (!window.confirm(`Delete the list "${list.name}"? The items stay in your library.`)) return
    await db.lists.delete(list.id)
    setLists(await db.lists.toArray())
    setEditing(null)
  }

  return (
    <main className="screen stack">
      <ScreenHeader title="Lists" fallback="/">
        <Link className="btn" to="/library" state={{ select: true }}>New list</Link>
      </ScreenHeader>
      {lists?.length === 0 ? <p className="muted">Select items in the library, then tap Add to list.</p> : null}
      {lists?.map((list) => {
        const items = list.noteIds.filter((id) => notes[id])
        const isEditing = editing === list.id
        return (
          <div className="card stack" key={list.id}>
            {isEditing ? (
              <input className="field" aria-label="List name" value={name} onChange={(e) => setName(e.target.value)} />
            ) : <h2>{list.name}</h2>}
            <p className="muted">{isEditing ? 'Tap an item to remove it.' : `${items.length} ${items.length === 1 ? 'item' : 'items'}`}</p>
            <div className="row">
              {(isEditing ? items : items.slice(0, PREVIEW)).map((id) => isEditing ? (
                <button className="chip jp" lang="ja" key={id} aria-label={`Remove ${notes[id].expression}`} onClick={() => void update(list, { noteIds: list.noteIds.filter((item) => item !== id) })}>
                  {notes[id].expression} ×
                </button>
              ) : (
                <Link className="chip jp" lang="ja" key={id} to={`/entry/${id}`}>{notes[id].expression}</Link>
              ))}
              {!isEditing && items.length > PREVIEW ? <span className="muted">+{items.length - PREVIEW}</span> : null}
            </div>
            {isEditing ? (
              <div className="action-grid">
                <button className="btn primary" onClick={() => void finishEditing(list)}>Done</button>
                <button className="btn danger" onClick={() => void remove(list)}>Delete list</button>
              </div>
            ) : (
              <div className="action-grid">
                <button className="btn primary" disabled={items.length === 0} onClick={() => void practice(list)}>Practise</button>
                <button className="btn" onClick={() => { setEditing(list.id); setName(list.name) }}>Edit</button>
              </div>
            )}
          </div>
        )
      })}
    </main>
  )
}
