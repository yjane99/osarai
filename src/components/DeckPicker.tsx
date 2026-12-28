import { useState, type FormEvent } from 'react'
import { deleteDeck, OWN_DECK_ID, updateDeck } from '../lib/notes'
import type { Deck } from '../types'

/** Chooses which deck My notes shows. Only there once a deck has been added from a file. */
export function DeckPicker({ decks, counts, chosen, wordsOff, onChoose, onChanged }: {
  decks: Deck[]
  counts: Record<string, number>
  chosen: Deck | undefined
  /** New words are switched off on Home, for every deck. */
  wordsOff: boolean
  onChoose: (id: string | null) => void
  onChanged: () => Promise<void>
}) {
  return (
    <>
      <div className="row" role="group" aria-label="Deck">
        <button className={`chip ${chosen ? '' : 'primary'}`} aria-pressed={!chosen} onClick={() => onChoose(null)}>All</button>
        {decks.map((deck) => (
          <button key={deck.id} className={`chip deck-chip ${deck === chosen ? 'primary' : ''}`} aria-pressed={deck === chosen} onClick={() => onChoose(deck.id)}>{deck.name}</button>
        ))}
      </div>
      {chosen ? (
        <DeckCard key={chosen.id} deck={chosen} count={counts[chosen.id] ?? 0} wordsOff={wordsOff} onChanged={onChanged} onDeleted={() => onChoose(null)} />
      ) : null}
    </>
  )
}

function DeckCard({ deck, count, wordsOff, onChanged, onDeleted }: {
  deck: Deck
  count: number
  wordsOff: boolean
  onChanged: () => Promise<void>
  onDeleted: () => void
}) {
  const [name, setName] = useState<string | null>(null)
  const words = `${count.toLocaleString()} ${count === 1 ? 'word' : 'words'}`

  async function rename(event: FormEvent) {
    event.preventDefault()
    if (name?.trim()) await updateDeck(deck.id, { name: name.trim() })
    await onChanged()
    setName(null)
  }

  async function remove() {
    if (!window.confirm(`Delete "${deck.name}" and its ${words}? This cannot be undone.`)) return
    await deleteDeck(deck.id)
    onDeleted()
    await onChanged()
  }

  if (name !== null) {
    return (
      <form className="card stack" onSubmit={(event) => void rename(event)}>
        <input className="field" aria-label="Deck name" value={name} onChange={(event) => setName(event.target.value)} />
        <div className="action-grid">
          <button className="btn primary" type="submit">Done</button>
          <button className="btn danger" type="button" onClick={() => void remove()}>Delete deck</button>
        </div>
      </form>
    )
  }

  return (
    <div className="card stack">
      <div className="deck-title">
        <div>
          <h2>{deck.name}</h2>
          <span className="muted">{words}</span>
        </div>
        {deck.id === OWN_DECK_ID ? null : <button className="btn" onClick={() => setName(deck.name)}>Edit</button>}
      </div>
      <label className="toggle">
        <span>Learn new words from this deck</span>
        <input
          className="switch-input"
          type="checkbox"
          role="switch"
          checked={!deck.paused}
          onChange={(event) => void updateDeck(deck.id, { paused: !event.target.checked }).then(onChanged)}
        />
        <span className="switch" aria-hidden="true" />
      </label>
      <small className="muted">
        {deck.paused
          ? 'Words you’ve started still come back for review.'
          : wordsOff ? 'Words are switched off on Home, so no new ones will come up yet.' : 'A few new ones come up each day.'}
      </small>
    </div>
  )
}
