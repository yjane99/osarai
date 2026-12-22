import { useEffect, useState, type FormEvent } from 'react'
import { addToList, createList, listChoices } from '../lib/lists'
import type { StudyList } from '../types'

export function AddToList({ noteIds, onDone }: { noteIds: string[]; onDone: (listName: string) => void }) {
  const [lists, setLists] = useState<StudyList[]>([])
  const [name, setName] = useState('')

  useEffect(() => { void listChoices().then(setLists) }, [])

  async function add(list: StudyList) {
    await addToList(list, noteIds)
    onDone(list.name)
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault()
    const clean = name.trim()
    if (!clean) return
    // Typing the name of an existing list adds to it rather than making a twin.
    const existing = lists.find((list) => list.name.toLowerCase() === clean.toLowerCase())
    if (existing) return add(existing)
    await createList(clean, noteIds)
    onDone(clean)
  }

  return (
    <div className="card stack enter">
      <h3>Add to list</h3>
      <div className="row">
        {lists.map((list) => (
          <button className="chip" key={list.id} onClick={() => void add(list)}>{list.name}</button>
        ))}
      </div>
      <form className="inline-form" onSubmit={(event) => void onCreate(event)}>
        <input className="field" aria-label="New list name" placeholder="New list name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn primary" disabled={!name.trim()}>Create</button>
      </form>
    </div>
  )
}
