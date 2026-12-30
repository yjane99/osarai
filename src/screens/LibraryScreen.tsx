import { useMemo, useState } from 'react'
import { Link, useLoaderData, useLocation, useNavigate, useRevalidator } from 'react-router-dom'
import { AddToList } from '../components/AddToList'
import { Drawer } from '../components/Drawer'
import { PageTitle } from '../components/PageTitle'
import { ShowMore } from '../components/ShowMore'
import { HIRAGANA_ROWS, katakanaOf } from '../lib/kana'
import type { libraryLoader, LoaderData } from '../lib/loaders'
import { cardsForNotes } from '../lib/queue'
import { matchesQuery } from '../lib/search'
import { startSession } from '../lib/session'
import type { Note } from '../types'

/** One of the built-in tabs, or the id of a deck with your own words. */
type Tab = string
const BUILT_IN: Tab[] = ['hiragana', 'katakana', 'kanji', 'vocab']

function isInTab(note: Note, tab: Tab): boolean {
  if (tab === 'kanji') return note.kind === 'kanji'
  if (tab === 'vocab') return note.kind === 'vocab'
  if (tab === 'hiragana' || tab === 'katakana') return note.kind === 'kana' && note.script === tab
  return note.kind === 'custom' && note.deckId === tab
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

function remember(visit: string, view: View) {
  views.set(visit, view)
  lastTab = view.tab
}

export function LibraryScreen() {
  const { key, state } = useLocation()
  return <Library key={key} visit={key} startSelecting={Boolean((state as { select?: boolean } | null)?.select)} />
}

function Library({ visit, startSelecting }: { visit: string; startSelecting: boolean }) {
  const { notes, settings, lists, decks, mastery } = useLoaderData() as LoaderData<typeof libraryLoader>
  const navigate = useNavigate()
  const { revalidate } = useRevalidator()
  const [view, setView] = useState<View>(() => views.get(visit) ?? { tab: lastTab, level: null, query: '', shown: PAGE })
  const [selecting, setSelecting] = useState(startSelecting)
  const [listing, setListing] = useState(false)
  const [listedIn, setListedIn] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const { level, query, shown } = view

  // Your notes and decks only show up once they have words in them.
  const tabs = useMemo(() => {
    const filled = new Set(notes.filter((note) => note.kind === 'custom').map((note) => note.deckId))
    return [
      ...BUILT_IN.map((id) => ({ id, name: id })),
      ...decks.filter((deck) => filled.has(deck.id)).map(({ id, name }) => ({ id, name })),
    ]
  }, [notes, decks])
  // The deck you were looking at may have been deleted since.
  const current = tabs.find((item) => item.id === view.tab) ?? tabs[0]
  const tab = current.id
  const ownTabs = tabs.slice(BUILT_IN.length)
  const inOwn = !BUILT_IN.includes(tab)
  const [choosing, setChoosing] = useState(false)

  function change(patch: Partial<View>) {
    // A new tab, level or search starts from the top again.
    const next = { ...view, shown: PAGE, ...patch }
    setView(next)
    remember(visit, next)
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
    return tabs
      .filter((item) => item.id !== tab)
      .map((item) => ({ ...item, count: matches.filter((note) => isInTab(note, item.id)).length }))
      .filter((item) => item.count > 0)
  }, [notes, query, searching, tab, tabs])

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

      <div className={`row ${ownTabs.length > 0 ? 'filter-row' : ''}`} role="group" aria-label="Show">
        {BUILT_IN.map((item) => (
          <button key={item} className={`chip ${tab === item ? 'primary' : ''}`} aria-pressed={tab === item} onClick={() => change({ tab: item, level: null })}>
            {item}
          </button>
        ))}
        {ownTabs.length > 0 ? (
          <button className={`chip chip-more ${inOwn ? 'primary' : ''}`} aria-label="Your notes" aria-haspopup="dialog" aria-expanded={choosing} onClick={() => setChoosing(true)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        ) : null}
      </div>

      {choosing ? (
        <Drawer title="Your notes" onClosed={() => setChoosing(false)}>
          {ownTabs.map((item) => (
            <button key={item.id} className="drawer-item" aria-pressed={item.id === tab} onClick={() => change({ tab: item.id, level: null })}>
              <span>{item.name}</span>
              <small className="muted">{notes.filter((note) => isInTab(note, item.id)).length.toLocaleString()}</small>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500" /></svg>
            </button>
          ))}
        </Drawer>
      ) : null}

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
            <button key={item.id} className="chip deck-chip" onClick={() => change({ tab: item.id, level: null })}>{item.name} · {item.count}</button>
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

      {inOwn ? <h2 className="deck-heading">{current.name}</h2> : null}
      {searching && visible.length === 0 ? (
        <p className="muted">No matches in {current.name}.</p>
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
          {visible.slice(0, shown).map((note) => {
            const text = (
              <span className="word-text">
                <span className="jp" lang="ja">{note.expression}</span>
                <span className="muted" lang={settings.showFurigana ? 'ja' : undefined}>{settings.showFurigana ? note.reading : note.meaning}</span>
              </span>
            )
            return selecting ? (
              <button className="note-row word-row" key={note.id} role="checkbox" aria-checked={selected.includes(note.id)} onClick={() => toggle(note.id)}>
                <span className="round-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m6 12.500 4 4 8-8.500" /></svg></span>
                {text}
              </button>
            ) : <Link className="note-row word-row" key={note.id} to={`/entry/${note.id}`}>{text}</Link>
          })}
          {visible.length > shown ? <ShowMore left={visible.length - shown} onClick={() => change({ shown: shown + PAGE })} /> : null}
          {tab === 'vocab' && visible.length === 0 ? <p className="muted">Add the N5 words in Settings. Words you add in My notes get their own filter above.</p> : null}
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
