import { useMemo, useState } from 'react'
import { Link, useLoaderData, useLocation, useNavigate, useRevalidator } from 'react-router-dom'
import { AddToList } from '../components/AddToList'
import { PageTitle } from '../components/PageTitle'
import { ShowMore } from '../components/ShowMore'
import { HIRAGANA_ROWS, katakanaOf } from '../lib/kana'
import type { libraryLoader, LoaderData } from '../lib/loaders'
import { cardsForNotes } from '../lib/queue'
import { matchesQuery } from '../lib/search'
import { startSession } from '../lib/session'
import type { Note } from '../types'

type Tab = 'hiragana' | 'katakana' | 'kanji' | 'vocab'
const TABS: Tab[] = ['hiragana', 'katakana', 'kanji', 'vocab']

function isInTab(note: Note, tab: Tab): boolean {
  if (tab === 'kanji') return note.kind === 'kanji'
  if (tab === 'vocab') return note.kind === 'vocab' || note.kind === 'custom'
  return note.kind === 'kana' && note.script === tab
}

interface View {
  tab: Tab
  level: string | null
  query: string
  /** How many words are drawn. Thousands at once would freeze a phone. */
  shown: number
}

const PAGE = 100

// Kept while the app is open. Each visit has its own entry, so Back finds the page as you left it,
// and a new visit starts on the last tab with the filters cleared.
const views = new Map<string, View>()
let lastTab: Tab = 'hiragana'

export function LibraryScreen() {
  const { key, state } = useLocation()
  return <Library key={key} visit={key} startSelecting={Boolean((state as { select?: boolean } | null)?.select)} />
}

function Library({ visit, startSelecting }: { visit: string; startSelecting: boolean }) {
  const { notes, settings, lists, mastery } = useLoaderData() as LoaderData<typeof libraryLoader>
  const navigate = useNavigate()
  const { revalidate } = useRevalidator()
  const [view, setView] = useState<View>(() => views.get(visit) ?? { tab: lastTab, level: null, query: '', shown: PAGE })
  const [selecting, setSelecting] = useState(startSelecting)
  const [listing, setListing] = useState(false)
  const [listedIn, setListedIn] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const { tab, level, query, shown } = view

  function change(patch: Partial<View>) {
    // A new tab, level or search starts from the top again.
    const next = { ...view, shown: PAGE, ...patch }
    setView(next)
    views.set(visit, next)
    lastTab = next.tab
  }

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
        <PageTitle name="Library" />
        <button className="btn" onClick={() => { setSelecting((value) => !value); setSelected([]); setListing(false); setListedIn('') }}>
          {selecting ? 'Done' : 'Select'}
        </button>
      </div>

      <div className="row">
        {TABS.map((item) => (
          <button key={item} className={`chip ${tab === item ? 'primary' : ''}`} aria-pressed={tab === item} onClick={() => change({ tab: item, level: null })}>
            {item}
          </button>
        ))}
      </div>

      {levels.length > 1 ? (
        <div className="row" role="group" aria-label="JLPT level">
          {[null, ...levels].map((item) => (
            <button key={item ?? 'all'} className={`chip ${level === item ? 'primary' : ''}`} aria-pressed={level === item} onClick={() => change({ level: item })}>
              {item === null ? 'All levels' : item || 'No level'}
            </button>
          ))}
        </div>
      ) : null}

      <input className="search" placeholder="Search kanji, romaji or English" autoCapitalize="none" autoCorrect="off" value={query} onChange={(event) => change({ query: event.target.value })} />

      {elsewhere.length > 0 ? (
        <div className="row">
          <span className="muted">Also in</span>
          {elsewhere.map((item) => (
            <button key={item.tab} className="chip" onClick={() => change({ tab: item.tab, level: null })}>{item.tab} · {item.count}</button>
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
        <AddToList lists={lists} noteIds={selected} onDone={(name) => { setListedIn(name); setListing(false); void revalidate() }} />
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
          showRomaji={settings.showRomaji}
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
          {visible.slice(0, shown).map((note) => (
            <div className="note-row" key={note.id}>
              {selecting ? (
                <button className="btn ghost" onClick={() => toggle(note.id)}>{selected.includes(note.id) ? 'Selected' : 'Select'}</button>
              ) : null}
              <Link to={`/entry/${note.id}`} style={{ flex: 1, textDecoration: 'none' }}>
                <div className="jp" lang="ja" style={{ fontSize: '1.3rem' }}>{note.expression}</div>
                <div className="muted" lang={settings.showFurigana ? 'ja' : undefined}>{settings.showFurigana ? note.reading : note.meaning}</div>
              </Link>
            </div>
          ))}
          {visible.length > shown ? <ShowMore left={visible.length - shown} onClick={() => change({ shown: shown + PAGE })} /> : null}
          {tab === 'vocab' && visible.length === 0 ? <p className="muted">Add the N5 words in Settings, or your own in My notes.</p> : null}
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
