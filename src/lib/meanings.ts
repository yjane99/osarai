import type { Note } from '../types'

// Splits at ; or , but not inside brackets, so "to increase (price, quality)" stays whole.
const SEMICOLONS = /;(?![^(]*\))/
const SEMICOLONS_AND_COMMAS = /[;,](?![^(]*\))/

const split = (meaning: string, at: RegExp) => meaning.split(at).map((part) => part.trim()).filter(Boolean)
const plain = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(a|an|the) /, '')

/** What other decks say this word means, leaving out anything its own meaning already says. */
export function otherMeanings(note: Note): string[] {
  const known = new Set<string>()
  const learn = (meaning: string) => {
    for (const part of [...split(meaning, SEMICOLONS), ...split(meaning, SEMICOLONS_AND_COMMAS)]) known.add(plain(part))
  }
  learn(note.meaning)
  const others: string[] = []
  for (const { meaning } of note.also ?? []) {
    for (const sense of split(meaning, SEMICOLONS)) {
      if (known.has(plain(sense)) || split(sense, SEMICOLONS_AND_COMMAS).every((part) => known.has(plain(part)))) continue
      others.push(sense)
      learn(sense)
    }
  }
  return others
}

/** Remembers what another deck says this word means. Returns true when that adds something new to the card. */
export function addMeaning(note: Note, deckId: string, meaning: string): boolean {
  if ([note, ...(note.also ?? [])].some((item) => item.deckId === deckId && item.meaning === meaning)) return false
  const before = otherMeanings(note).length
  note.also = [...(note.also ?? []), { deckId, meaning }]
  return otherMeanings(note).length > before
}
