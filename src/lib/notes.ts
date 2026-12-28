import type { CardType, Note } from '../types'
import { makeCardsForNote } from './cards'
import { db } from './db'
import { uid } from './ids'
import { hasJapanese, isBroken, type Word } from './wordFile'

export type NoteDraft = Pick<Note, 'expression' | 'reading' | 'meaning' | 'example' | 'jlpt'>

export const EMPTY_DRAFT: NoteDraft = { expression: '', reading: '', meaning: '', example: '', jlpt: '' }

export async function createNote(draft: NoteDraft): Promise<Note> {
  return saveNote({
    id: uid('note'),
    deckId: 'deck_custom',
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

/** Adds words from a file, all or none. Skips the ones already here. */
export async function addWords(words: Word[]): Promise<{ added: number; skipped: number }> {
  const keyOf = (word: Pick<Note, 'expression' | 'reading' | 'meaning'>) => JSON.stringify([word.expression, word.reading, word.meaning])
  return db.transaction('rw', db.decks, db.notes, db.cards, async () => {
    const deck = await db.decks.get('deck_custom')
    if (!deck) throw new Error('Missing deck deck_custom')
    const seen = new Set((await db.notes.toArray()).map(keyOf))
    const notes: Note[] = []
    for (const word of words) {
      const key = keyOf(word)
      if (seen.has(key)) continue
      seen.add(key)
      notes.push({ ...word, id: uid('note'), deckId: deck.id, kind: 'custom', romaji: '', exampleFurigana: '', exampleEn: '', source: 'file', jlpt: '' })
    }
    await db.notes.bulkPut(notes)
    await db.cards.bulkPut(notes.flatMap((note) => makeCardsForNote(note, deck)))
    return { added: notes.length, skipped: words.length - notes.length }
  })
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
