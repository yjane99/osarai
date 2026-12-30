import type { Deck, N5Kanji, N5Vocab, Note } from '../types'
import { makeCardsForNote } from './cards'
import { db, getSettings } from './db'
import { KANA } from './kana'
import { addMeaning } from './meanings'
import { wordFinder } from './sameWord'

const KANA_DECK: Deck = {
  id: 'deck_kana',
  name: 'Kana',
  kind: 'kana',
  newPerDay: 10,
  enableRecognition: true,
  enableReading: false,
  enableProduction: true,
  desiredRetention: 0.9,
}

const KANJI_DECK: Deck = {
  id: 'deck_kanji',
  name: 'Kanji',
  kind: 'kanji',
  newPerDay: 8,
  enableRecognition: true,
  enableReading: true,
  enableProduction: false,
  desiredRetention: 0.9,
}

const VOCAB_DECK: Deck = {
  id: 'deck_vocab',
  name: 'Vocabulary',
  kind: 'vocab',
  newPerDay: 10,
  enableRecognition: true,
  enableReading: true,
  enableProduction: false,
  desiredRetention: 0.9,
}

const CUSTOM_DECK: Deck = {
  id: 'deck_custom',
  name: 'My notes',
  kind: 'custom',
  newPerDay: 10,
  enableRecognition: true,
  enableReading: true,
  enableProduction: false,
  desiredRetention: 0.9,
}

function kanaNotes(): Note[] {
  return KANA.map((item) => ({
    id: `kana_${item.script}_${item.kana}`,
    deckId: KANA_DECK.id,
    kind: 'kana',
    expression: item.kana,
    reading: item.kana,
    romaji: item.romaji,
    meaning: item.romaji,
    example: '',
    exampleFurigana: '',
    exampleEn: '',
    tags: [item.script, item.group],
    source: 'Osarai kana table',
    jlpt: '',
    script: item.script,
    pair: item.pair,
  }))
}

export async function ensureBaseData(): Promise<void> {
  await getSettings()
  const kanaCount = await db.decks.get(KANA_DECK.id)
  if (!kanaCount) {
    const notes = kanaNotes()
    await db.transaction('rw', db.decks, db.notes, db.cards, async () => {
      await db.decks.bulkPut([KANA_DECK, KANJI_DECK, VOCAB_DECK, CUSTOM_DECK])
      await db.notes.bulkPut(notes)
      await db.cards.bulkPut(notes.flatMap((note) => makeCardsForNote(note, KANA_DECK)))
    })
  } else {
    const custom = await db.decks.get(CUSTOM_DECK.id)
    if (!custom) await db.decks.put(CUSTOM_DECK)
  }
}

/** Adds the N5 kanji and words that aren't there yet. A word already in your own notes and decks only gets the N5 meaning. */
export async function addN5Words(): Promise<{ kanji: number; vocab: number; skipped: number }> {
  await ensureBaseData()

  // Kept out of the main file, because most visits never need it. It is still saved for offline use.
  const [{ default: n5Kanji }, { default: n5Vocab }] = await Promise.all([
    import('../data/n5-kanji.json'),
    import('../data/n5-vocab.json'),
  ])

  const kanjiNotes: Note[] = (n5Kanji as N5Kanji[]).map((item) => ({
    id: `kanji_${item.character}`,
    deckId: KANJI_DECK.id,
    kind: 'kanji',
    expression: item.character,
    reading: [...item.kunyomi, ...item.onyomi].join('・'),
    romaji: '',
    meaning: item.meanings.join('; '),
    example: '',
    exampleFurigana: '',
    exampleEn: '',
    tags: ['n5', 'kanji'],
    source: 'OpenJLPT / KANJIDIC2 / Waller',
    jlpt: item.level,
    onyomi: item.onyomi,
    kunyomi: item.kunyomi,
    strokes: item.strokes,
    grade: item.grade,
    freq: item.freq ?? undefined,
  }))

  const vocabNotes: Note[] = (n5Vocab as N5Vocab[]).map((item) => ({
    id: `vocab_${item.id}`,
    deckId: VOCAB_DECK.id,
    kind: 'vocab',
    expression: item.word,
    reading: item.reading,
    romaji: item.romaji,
    meaning: item.meanings.join('; '),
    example: item.example,
    exampleFurigana: item.exampleFurigana,
    exampleEn: item.exampleEn,
    tags: ['n5', 'vocab'],
    source: 'OpenJLPT / JMdict / Tatoeba / Waller',
    jlpt: item.level,
  }))

  return db.transaction('rw', db.notes, db.cards, async () => {
    const existing = new Set(await db.notes.where('deckId').anyOf(KANJI_DECK.id, VOCAB_DECK.id).primaryKeys())
    const findOwn = wordFinder(await db.notes.where('kind').equals('custom').toArray())
    const kanji = kanjiNotes.filter((note) => !existing.has(note.id))
    const missing = vocabNotes.filter((note) => !existing.has(note.id))
    const vocab: Note[] = []
    const known = new Set<Note>()
    for (const note of missing) {
      const own = findOwn(note)
      if (own) {
        addMeaning(own, VOCAB_DECK.id, note.meaning)
        known.add(own)
      } else {
        vocab.push(note)
      }
    }
    await db.notes.bulkPut([...kanji, ...vocab, ...known])
    await db.cards.bulkPut([
      ...kanji.flatMap((note) => makeCardsForNote(note, KANJI_DECK)),
      ...vocab.flatMap((note) => makeCardsForNote(note, VOCAB_DECK)),
    ])
    return { kanji: kanji.length, vocab: vocab.length, skipped: missing.length - vocab.length }
  })
}

export async function n5Imported(): Promise<boolean> {
  // The kanji are always added, even when you already have every word.
  const count = await db.notes.where('deckId').equals(KANJI_DECK.id).count()
  return count > 0
}
