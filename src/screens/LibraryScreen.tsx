import { useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { AddToList } from '../components/AddToList'
import { db, getSettings } from '../lib/db'
import { HIRAGANA_ROWS, katakanaOf } from '../lib/kana'
import { cardsForNotes } from '../lib/queue'
import { matchesQuery } from '../lib/search'
import { startSession } from '../lib/session'
import { masteryLevel, noteAccuracy } from '../lib/stats'
import type { Note, Settings } from '../types'

type Tab = 'hiragana' | 'katakana' | 'kanji' | 'vocab'
const TABS: Tab[] = ['hiragana', 'katakana', 'kanji', 'vocab']

function isInTab(note: Note, tab: Tab): boolean {
  if (tab === 'kanji') return note.kind === 'kanji'
  if (tab === 'vocab') return note.kind === 'vocab' || note.kind === 'custom'
  return note.kind === 'kana' && note.script === tab
}

// Kept while the app is open, so Back returns to the same tab, filter and scroll position.
const lastView = { tab: 'hiragana' as Tab, level: null as string | null, query: '', scrollY: 0 }

export function LibraryScreen() {
  const navigate = useNavigate()
  const startSelecting = Boolean((useLocation().state as { select?: boolean } | null)?.select)
  const isBack = useNavigationType() === 'POP'
  const [restored] = useState(() => (isBack ? { ...lastView } : { ...lastView, level: null, query: '', scrollY: 0 }))
  const [tab, setTab] = useState<Tab>(restored.tab)
  const [notes, setNotes] = useState<Note[]>([])
  const [settings, setSettings] = useState<Settings | null>(null)
  const [query, setQuery] = useState(restored.query)
  const [selecting, setSelecting] = useState(startSelecting)
  const [level, setLevel] = useState<string | null>(restored.level)
  const [listing, setListing] = useState(false)
  const [listedIn, setListedIn] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [mastery, setMastery] = useState<Record<string, number>>({})

  useEffect(() => {
    void (async () => {
      setNotes(await db.notes.toArray())
      setSettings(await getSettings())
      const logs = await db.reviewLogs.toArray()
      const next: Record<string, number> = {}
      for (const note of await db.notes.toArray()) {
        const stats = noteAccuracy(logs, note.id)
        next[note.id] = masteryLevel(stats.accuracy, stats.reviews)
      }
      setMastery(next)
    })()
  }, [])

  useEffect(() => {
    Object.assign(lastView, { tab, level, query })
  }, [tab, level, query])

  useLayoutEffect(() => () => { lastView.scrollY = window.scrollY }, [])

  useLayoutEffect(() => {
    if (notes.length > 0 && restored.scrollY > 0) window.scrollTo(0, restored.scrollY)
  }, [notes, restored])

  const inTab = useMemo(() => notes.filter((note) => isInTab(note, tab)), [notes, tab])

  // Easiest level first, notes without a level last.
  const levels = useMemo(
    () => [...new Set(inTab.map((note) => note.jlpt))].sort((a, b) => b.localeCompare(a)),
    [inTab],
  )

  const visible = useMemo(
    () => inTab.filter((note) => (level === null || note.jlpt === level) && matchesQuery(note, query)),
    [inTab, level, query],
  )

  const searching = query.trim() !== ''
  const elsewhere = useMemo(() => {
    if (!searching) return []
    const matches = notes.filter((note) => matchesQuery(note, query))
    return TABS
      .filter((item) => item !== tab)
      .map((item) => ({ tab: item, count: matches.filter((note) => isInTab(note, item)).length }))
      .filter((item) => item.count > 0)
  }, [notes, query, searching, tab])

  function toggle(id: string) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  async function practiceSelected() {
    const cards = await cardsForNotes(selected)
    await startSession(cards.map((card) => card.id), 'practice', 'Library practice', 'tap')
    navigate('/review')
  }

  return (
    <main className="screen stack">
      <div className="topbar">
        <h1>Library</h1>
        <button className="btn" onClick={() => { setSelecting((value) => !value); setSelected([]); setListing(false); setListedIn('') }}>
          {selecting ? 'Done' : 'Select'}
        </button>
      </div>

      <div className="row">
        {TABS.map((item) => (
          <button key={item} className={`chip ${tab === item ? 'primary' : ''}`} aria-pressed={tab === item} onClick={() => { setTab(item); setLevel(null) }}>
            {item}
          </button>
        ))}
      </div>

      {levels.length > 1 ? (
        <div className="row" role="group" aria-label="JLPT level">
          {[null, ...levels].map((item) => (
            <button key={item ?? 'all'} className={`chip ${level === item ? 'primary' : ''}`} aria-pressed={level === item} onClick={() => setLevel(item)}>
              {item === null ? 'All levels' : item || 'No level'}
            </button>
          ))}
        </div>
      ) : null}

      <input className="search" placeholder="Search kanji, romaji or English" autoCapitalize="none" autoCorrect="off" value={query} onChange={(event) => setQuery(event.target.value)} />

      {elsewhere.length > 0 ? (
        <div className="row">
          <span className="muted">Also in</span>
          {elsewhere.map((item) => (
            <button key={item.tab} className="chip" onClick={() => { setTab(item.tab); setLevel(null) }}>{item.tab} · {item.count}</button>
          ))}
        </div>
      ) : null}

      {selecting ? (
        <div className="row">
          <button className="btn" onClick={() => setSelected((current) => [...new Set([...current, ...visible.map((note) => note.id)])])}>Select all</button>
          <button className="btn ghost" onClick={() => setSelected([])}>Clear</button>
          <button className="btn accent" disabled={selected.length === 0} onClick={() => void practiceSelected()}>
            Practise {selected.length}
          </button>
          <button className="btn" disabled={selected.length === 0} onClick={() => { setListing((value) => !value); setListedIn('') }}>Add to list</button>
        </div>
      ) : (
        <p className="muted">Tap Select, choose a small set, then practise only those items.</p>
      )}

      {selecting && listing && selected.length > 0 ? (
        <AddToList noteIds={selected} onDone={(name) => { setListedIn(name); setListing(false) }} />
      ) : null}
      {listedIn ? <p className="muted" role="status">Added to {listedIn}.</p> : null}

      {searching && visible.length === 0 ? (
        <p className="muted">No matches in {tab}.</p>
      ) : (tab === 'hiragana' || tab === 'katakana') && !searching ? (
        <KanaTable
          script={tab}
          notes={notes}
          selecting={selecting}
          selected={selected}
          mastery={mastery}
          showRomaji={Boolean(settings?.showRomaji)}
          onToggle={toggle}
        />
      ) : tab === 'kanji' ? (
        <div className="kanji-grid">
          {visible.map((note) => (
            <Glyph
              key={note.id}
              note={note}
              selecting={selecting}
              selected={selected.includes(note.id)}
              mastery={mastery[note.id] ?? 0}
              sub={shortMeaning(note.meaning)}
              onToggle={toggle}
            />
          ))}
        </div>
      ) : (
        <div className="card">
          {visible.map((note) => (
            <div className="note-row" key={note.id}>
              {selecting ? (
                <button className="btn ghost" onClick={() => toggle(note.id)}>{selected.includes(note.id) ? 'Selected' : 'Select'}</button>
              ) : null}
              <Link to={`/entry/${note.id}`} style={{ flex: 1, textDecoration: 'none' }}>
                <div className="jp" lang="ja" style={{ fontSize: '1.3rem' }}>{note.expression}</div>
                <div className="muted" lang={settings?.showFurigana ? 'ja' : undefined}>{settings?.showFurigana ? note.reading : note.meaning}</div>
              </Link>
            </div>
          ))}
          {tab === 'vocab' && visible.length === 0 ? <p className="muted">Import N5 vocabulary from Settings, or add your own notes.</p> : null}
        </div>
      )}
    </main>
  )
}

function KanaTable({
  script,
  notes,
  selecting,
  selected,
  mastery,
  showRomaji,
  onToggle,
}: {
  script: 'hiragana' | 'katakana'
  notes: Note[]
  selecting: boolean
  selected: string[]
  mastery: Record<string, number>
  showRomaji: boolean
  onToggle: (id: string) => void
}) {
  const byChar = new Map(notes.filter((note) => note.script === script).map((note) => [note.expression, note]))
  return (
    <div className="stack">
      {HIRAGANA_ROWS.map((row, rowIndex) => (
        <div className="kana-grid" key={rowIndex}>
          {row.map((hira, index) => {
            if (!hira) return <div className="glyph empty" key={`${rowIndex}-${index}`} />
            const char = script === 'hiragana' ? hira : katakanaOf(hira)
            const note = byChar.get(char)
            if (!note) return <div className="glyph empty" key={char} />
            return (
              <Glyph
                key={note.id}
                note={note}
                selecting={selecting}
                selected={selected.includes(note.id)}
                mastery={mastery[note.id] ?? 0}
                sub={showRomaji ? note.romaji : ''}
                onToggle={onToggle}
              />
            )
          })}
        </div>
      ))}
      {(['dakuten', 'handakuten', 'youon'] as const).map((group) => {
        const groupNotes = notes.filter((note) => note.script === script && note.tags.includes(group))
        if (groupNotes.length === 0) return null
        return (
          <div className="stack" key={group}>
            <h3 style={{ textTransform: 'capitalize' }}>{group}</h3>
            <div className="kana-grid">
              {groupNotes.map((note) => (
                <Glyph
                  key={note.id}
                  note={note}
                  selecting={selecting}
                  selected={selected.includes(note.id)}
                  mastery={mastery[note.id] ?? 0}
                  sub={showRomaji ? note.romaji : ''}
                  onToggle={onToggle}
                />
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function shortMeaning(meaning: string): string {
  return (meaning.split(/[;,(]/)[0] ?? meaning).trim()
}

function Glyph({
  note,
  selecting,
  selected,
  mastery,
  sub,
  onToggle,
}: {
  note: Note
  selecting: boolean
  selected: boolean
  mastery: number
  sub: string
  onToggle: (id: string) => void
}) {
  const className = `glyph m${mastery} ${selected ? 'selected' : ''}`
  if (selecting) {
    return (
      <button className={className} onClick={() => onToggle(note.id)}>
        <span className="char" lang="ja">{note.expression}</span>
        <span className="sub">{sub}</span>
      </button>
    )
  }
  return (
    <Link className={className} to={`/entry/${note.id}`}>
      <span className="char" lang="ja">{note.expression}</span>
      <span className="sub">{sub}</span>
    </Link>
  )
}
