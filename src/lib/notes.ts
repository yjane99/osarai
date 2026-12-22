import type { Note } from '../types'
import { makeCardsForNote } from './cards'
import { db } from './db'
import { uid } from './ids'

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
