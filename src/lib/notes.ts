import type { CardType, Deck, Note } from '../types'
import { makeCardsForNote } from './cards'
import { db } from './db'
import { idsInOrder, uid } from './ids'
import { addMeaning } from './meanings'
import { wordFinder } from './sameWord'
import { addN5Words, n5Imported } from './seed'
import { hasJapanese, isBroken, type Word } from './wordFile'

/** The deck for words you add yourself. Every other custom deck came from a file. */
export const OWN_DECK_ID = 'deck_custom'

export type NoteDraft = Pick<Note, 'expression' | 'reading' | 'meaning' | 'example' | 'jlpt'>

export const EMPTY_DRAFT: NoteDraft = { expression: '', reading: '', meaning: '', example: '', jlpt: '' }

export async function createNote(draft: NoteDraft): Promise<Note> {
  return saveNote({
    id: uid('note'),
    deckId: OWN_DECK_ID,
    kind: 'custom',
    romaji: '',
    exampleFurigana: '',
    exampleEn: '',
    tags: ['custom'],
    source: 'user',
    ...draft,
  })
}

/** Saves a note and matches its cards to it. Cards that still apply keep their schedule. */
export async function saveNote(note: Note): Promise<Note> {
  await db.transaction('rw', db.decks, db.notes, db.cards, async () => {
    const deck = await db.decks.get(note.deckId)
    if (!deck) throw new Error(`Missing deck ${note.deckId}`)
    const wanted = makeCardsForNote(note, deck)
    const wantedIds = new Set(wanted.map((card) => card.id))
    const existingIds = await db.cards.where('noteId').equals(note.id).primaryKeys()
    await db.notes.put(note)
    await db.cards.bulkPut(wanted.filter((card) => !existingIds.includes(card.id)))
    await db.cards.bulkDelete(existingIds.filter((id) => !wantedIds.has(id)))
  })
  return note
}

/** Removes a note, its cards and its list entries. Review logs stay, so streaks and totals do not change. */
export async function deleteNote(id: string): Promise<void> {
  await db.transaction('rw', db.notes, db.cards, db.lists, db.undo, async () => {
    await db.notes.delete(id)
    await db.cards.where('noteId').equals(id).delete()
    await db.lists.toCollection().modify((list) => {
      list.noteIds = list.noteIds.filter((noteId) => noteId !== id)
    })
    const undo = await db.undo.get('last')
    if (undo?.card.noteId === id) await db.undo.delete('last')
  })
}

/**
 * Adds words from a file to the deck with this name, all or none. Makes the deck if it is new.
 * A word you already have stays where it is, and gets the meanings and details it was missing.
 */
export async function addWords(words: Word[], deckName: string): Promise<{ deck: Deck | null; added: number; explained: number; completed: number }> {
  const keyOf = (word: Pick<Note, 'expression' | 'reading' | 'meaning'>) => JSON.stringify([word.expression, word.reading, word.meaning])
  return db.transaction('rw', db.decks, db.notes, db.cards, async () => {
    const own = await db.decks.get(OWN_DECK_ID)
    if (!own) throw new Error(`Missing deck ${OWN_DECK_ID}`)
    const name = deckName.trim() || own.name
    const existing = (await db.decks.where('kind').equals('custom').toArray()).find((item) => item.name.toLowerCase() === name.toLowerCase())
    const deck: Deck = existing ?? { ...own, id: idsInOrder('deck', 1)[0], name, paused: false }
    const ids = idsInOrder('note', words.length)
    const findOld = wordFinder(await db.notes.toArray())
    // Within one file only exact repeats are dropped, because a deck can list two meanings of a word on purpose.
    const fromFile = new Map<string, Note>()
    const added: Note[] = []
    const known = new Set<Note>()
    const explained = new Set<Note>()
    const completed = new Set<Note>()
    for (const word of words) {
      const key = keyOf(word)
      const old = fromFile.get(key) ?? findOld(word)
      if (!old) {
        const note: Note = { ...word, id: ids[added.length], deckId: deck.id, kind: 'custom', romaji: '', source: 'file', jlpt: '' }
        fromFile.set(key, note)
        added.push(note)
      } else if (!fromFile.has(key)) {
        known.add(old)
        if (addMeaning(old, deck.id, word.meaning)) explained.add(old)
        if (old.kind === 'custom' && fillGaps(old, word)) completed.add(old)
      }
    }
    // A file with nothing new shouldn't leave an empty deck behind. One with new meanings needs its deck, so they can be deleted again.
    const keepDeck = Boolean(existing) || added.length > 0 || explained.size > 0
    if (!existing && keepDeck) await db.decks.add(deck)
    await db.notes.bulkPut([...added, ...(keepDeck ? known : completed)])
    await db.cards.bulkPut(added.flatMap((note) => makeCardsForNote(note, deck)))
    return { deck: keepDeck ? deck : null, added: added.length, explained: explained.size, completed: completed.size }
  })
}

/** Never replaces what is there, and only adds a translation or furigana to the sentence it belongs to. */
function fillGaps(note: Note, word: Word): boolean {
  const before = JSON.stringify(note)
  note.example ||= word.example
  if (note.example === word.example) {
    note.exampleFurigana ||= word.exampleFurigana
    note.exampleEn ||= word.exampleEn
  }
  if (note.tags.length === 0) note.tags = word.tags
  return JSON.stringify(note) !== before
}

/**
 * Older versions read any file as a word list, so an Anki deck became thousands of nonsense words (source "csv").
 * Finds those. Some of the nonsense is plain letters, so once there is damage, words from a file with no Japanese count too.
 */
export function findDamagedWords(notes: Note[]): Note[] {
  const fromFile = notes.filter((note) => note.source === 'csv')
  const broken = new Set(fromFile.filter((note) => isBroken([note.expression, note.reading, note.meaning, note.example, ...note.tags].join(' '))))
  if (broken.size === 0) return []
  return fromFile.filter((note) => broken.has(note) || !hasJapanese(note.expression + note.reading))
}

const CARD_TYPES: CardType[] = ['recognition', 'reading', 'production']

/** Like deleteNote, for thousands at once. */
export async function deleteNotes(ids: string[]): Promise<void> {
  const gone = new Set(ids)
  await db.transaction('rw', db.notes, db.cards, db.lists, db.undo, async () => {
    await db.notes.bulkDelete(ids)
    await db.cards.bulkDelete(ids.flatMap((id) => CARD_TYPES.map((type) => `${id}:${type}`)))
    await db.lists.toCollection().modify((list) => {
      list.noteIds = list.noteIds.filter((id) => !gone.has(id))
    })
    const undo = await db.undo.get('last')
    if (undo && gone.has(undo.card.noteId)) await db.undo.delete('last')
  })
}

export async function updateDeck(id: string, change: Pick<Partial<Deck>, 'name' | 'paused'>): Promise<void> {
  await db.decks.update(id, change)
}

/** Removes a deck from a file, with its words and the meanings it gave to others. Review logs stay, so streaks and totals do not change. */
export async function deleteDeck(id: string): Promise<void> {
  if (id === OWN_DECK_ID) return
  await db.transaction('rw', db.decks, db.notes, db.cards, db.lists, db.undo, async () => {
    await deleteNotes(await db.notes.where('deckId').equals(id).primaryKeys())
    const explained = await db.notes.filter((note) => Boolean(note.also?.some((item) => item.deckId === id))).toArray()
    await db.notes.bulkPut(explained.map((note) => ({ ...note, also: note.also?.filter((item) => item.deckId !== id) })))
    await db.decks.delete(id)
  })
  // Built-in words that were left out because this deck had them.
  if (await n5Imported()) await addN5Words().catch(() => undefined)
}
