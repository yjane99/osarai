import { useState } from 'react'
import { useLoaderData, useNavigate, useRevalidator } from 'react-router-dom'
import { AddToList } from '../components/AddToList'
import { AlsoMeans } from '../components/AlsoMeans'
import { FuriganaExample, JapaneseText } from '../components/JapaneseText'
import { NoteForm } from '../components/NoteForm'
import { ScreenHeader } from '../components/ScreenHeader'
import type { entryLoader, LoaderData } from '../lib/loaders'
import { deleteNote, saveNote, type NoteDraft } from '../lib/notes'
import { cardsForNotes } from '../lib/queue'
import { startSession } from '../lib/session'
import { noteAccuracy } from '../lib/stats'
import { useGoBack } from '../lib/useGoBack'
import type { Note } from '../types'

function headerTitle(note: Note): string {
  const kind = { kana: note.script === 'katakana' ? 'Katakana' : 'Hiragana', kanji: 'Kanji', vocab: 'Word', custom: 'My note' }[note.kind]
  return note.jlpt ? `${kind} · ${note.jlpt}` : kind
}

export function EntryScreen() {
  const data = useLoaderData() as LoaderData<typeof entryLoader>
  if (!data.note) {
    return (
      <main className="screen stack">
        <ScreenHeader title="Not found" fallback="/library" />
        <p className="muted">This item is no longer here.</p>
      </main>
    )
  }
  return <Entry key={data.note.id} {...data} note={data.note} />
}

function Entry({ note, logs, settings, lists }: LoaderData<typeof entryLoader> & { note: Note }) {
  const navigate = useNavigate()
  const goBack = useGoBack('/notes')
  const { revalidate } = useRevalidator()
  const [editing, setEditing] = useState(false)
  const [listing, setListing] = useState(false)
  const [listedIn, setListedIn] = useState('')

  const stats = noteAccuracy(logs, note.id)

  async function practice() {
    const cards = await cardsForNotes([note.id])
    await startSession(cards.map((card) => card.id), 'practice', note.expression, 'tap')
    navigate('/review')
  }

  async function saveEdit(draft: NoteDraft) {
    // Furigana and the translation belong to the old sentence.
    const sentence = draft.example === note.example ? {} : { exampleFurigana: '', exampleEn: '' }
    await saveNote({ ...note, ...draft, ...sentence })
    await revalidate()
    setEditing(false)
  }

  async function remove() {
    if (!window.confirm(`Delete "${note.expression}" and its cards? This cannot be undone.`)) return
    await deleteNote(note.id)
    goBack()
  }

  if (editing) {
    return (
      <main className="screen stack">
        <ScreenHeader title="Edit note" fallback="/notes" onBack={() => setEditing(false)} />
        <NoteForm initial={note} submitLabel="Save changes" onSave={saveEdit} onCancel={() => setEditing(false)} />
        <button className="btn danger" onClick={() => void remove()}>Delete note</button>
      </main>
    )
  }

  return (
    <main className="screen stack">
      <ScreenHeader title={headerTitle(note)} fallback="/library" />
      <div className="card stack">
        <JapaneseText note={note} settings={{ ...settings, showFurigana: true }} large />
        <h2 style={{ textAlign: 'center' }}>{note.meaning}</h2>
        <AlsoMeans note={note} />
        {note.pair ? <p className="muted" style={{ textAlign: 'center' }}>Pair: <span lang="ja">{note.pair}</span></p> : null}
      </div>

      {note.kind === 'kanji' ? (
        <div className="card stack">
          <div>On: <span lang="ja">{note.onyomi?.join('、') || '—'}</span></div>
          <div>Kun: <span lang="ja">{note.kunyomi?.join('、') || '—'}</span></div>
          <div className="muted">Strokes {note.strokes ?? '—'} · Grade {note.grade ?? '—'} · Freq {note.freq ?? '—'}</div>
        </div>
      ) : null}

      {note.example ? (
        <div className="card">
          <FuriganaExample text={settings.showFurigana ? note.exampleFurigana : ''} fallback={note.example} />
          <p className="muted">{note.exampleEn}</p>
        </div>
      ) : null}

      <div className="stat-grid">
        <div className="stat"><span className="muted">Reviews</span><strong>{stats.reviews}</strong></div>
        <div className="stat"><span className="muted">Accuracy</span><strong>{Math.round(stats.accuracy * 100)}%</strong></div>
        <div className="stat"><span className="muted">Avg</span><strong>{stats.avgMs ? `${(stats.avgMs / 1000).toFixed(1)}s` : '—'}</strong></div>
      </div>

      <button className="btn primary" onClick={() => void practice()}>Practise this item</button>
      {listing ? (
        <AddToList lists={lists} noteIds={[note.id]} onDone={(name) => { setListedIn(name); setListing(false); void revalidate() }} />
      ) : (
        <button className="btn" onClick={() => setListing(true)}>Add to list</button>
      )}
      {listedIn ? <p className="muted" role="status">Added to {listedIn}.</p> : null}
      {note.kind === 'custom' ? <button className="btn" onClick={() => setEditing(true)}>Edit note</button> : null}
    </main>
  )
}
