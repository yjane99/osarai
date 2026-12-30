import type { CardRecord, CardType, Deck, Note } from '../types'
import { KANA, kanaByChar } from './kana'
import { otherMeanings } from './meanings'
import { mainReading } from './readings'
import { emptyFsrs } from './srs'

export function enabledCardTypes(deck: Deck, note: Note): CardType[] {
  const types: CardType[] = []
  if (deck.enableRecognition) types.push('recognition')
  if (deck.enableReading && note.kind !== 'kana' && note.reading) types.push('reading')
  if (deck.enableProduction) types.push('production')
  if (note.kind === 'kana' && types.length === 0) types.push('recognition')
  if (types.length === 0) types.push('recognition')
  return types
}

export function makeCardsForNote(note: Note, deck: Deck, now = new Date()): CardRecord[] {
  return enabledCardTypes(deck, note).map((cardType) => ({
    id: `${note.id}:${cardType}`,
    noteId: note.id,
    deckId: note.deckId,
    cardType,
    suspended: false,
    leech: false,
    ...emptyFsrs(now),
  }))
}

export function promptFor(note: Note, cardType: CardType): string {
  if (cardType === 'production') return note.meaning
  return note.expression
}

export function answerFor(note: Note, cardType: CardType): string {
  if (cardType === 'recognition') return note.meaning
  if (cardType === 'reading') return mainReading(note)
  return note.expression
}

function normalizeAnswer(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[.\-~〜'’!?]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function toHiragana(value: string): string {
  return value.replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
}

/** Typed answers match any one listed meaning or reading, not the whole joined string. */
export function isAnswerCorrect(note: Note, cardType: CardType, given: string): boolean {
  let normalize = normalizeAnswer
  let accepted: string[]
  if (cardType === 'recognition') {
    normalize = (value) => normalizeAnswer(value).replace(/^(to|a|an|the) /, '')
    accepted = [note.meaning, ...otherMeanings(note)].flatMap((meaning) => [meaning, ...meaning.split(/[;,]/)])
  } else if (cardType === 'reading') {
    normalize = (value) => toHiragana(normalizeAnswer(value))
    accepted = [note.reading, ...note.reading.split('・'), note.romaji]
  } else {
    // じ and ぢ are both "ji", so a kana prompt can have more than one right answer.
    const kana = note.kind === 'kana' ? kanaByChar(note.expression) : undefined
    accepted = kana
      ? KANA.filter((item) => item.script === kana.script && item.romaji === kana.romaji).map((item) => item.kana)
      : [note.expression]
  }
  const answer = normalize(given)
  return answer !== '' && accepted.some((value) => normalize(value) === answer)
}

export function promptLabel(note: Note, cardType: CardType): string {
  if (note.kind === 'kana') return cardType === 'production' ? `Recall the ${note.script}` : 'Romaji'
  return cardTypeLabel(cardType)
}

export function cardTypeLabel(cardType: CardType): string {
  if (cardType === 'recognition') return 'Meaning'
  if (cardType === 'reading') return 'Reading'
  return 'Production'
}
