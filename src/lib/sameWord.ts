import type { Note } from '../types'

type WordLike = Pick<Note, 'expression' | 'reading' | 'meaning'>

const HIRAGANA_ONLY = /^[ぁ-ゖー~]+$/
const KANA_ONLY = /^[ぁ-ゖァ-ヺー~]+$/
const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'be', 'for', 'in', 'is', 'of', 'on', 'or', 'something', 'the', 'to', 'with'])

/** Files write ～ in several ways, and letters in full or half width. */
const clean = (text: string) => text.normalize('NFKC').replace(/〜/g, '~').replace(/\s/g, '')
const toHiragana = (text: string) => text.replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))

function readingsOf(word: WordLike): string[] {
  const reading = clean(word.reading) || (KANA_ONLY.test(clean(word.expression)) ? clean(word.expression) : '')
  return toHiragana(reading).split('・').filter(Boolean)
}

const sensesOf = (meaning: string) => meaning.toLowerCase().replace(/\([^)]*\)/g, '').split(/[;,|]/).map((sense) => sense.trim()).filter(Boolean)
const wordsOf = (meaning: string) => (meaning.toLowerCase().match(/[\p{L}\d']+/gu) ?? []).filter((word) => !SMALL_WORDS.has(word))
const overlap = (a: string[], b: string[]) => a.some((item) => b.includes(item))

/** The same word, even when two sources describe it differently. Expects the spelling to match already. */
function isSameWord(a: WordLike, b: WordLike): boolean {
  const [readingsA, readingsB] = [readingsOf(a), readingsOf(b)]
  if (readingsA.length > 0 && readingsB.length > 0 && !overlap(readingsA, readingsB)) return false
  // はし is both "bridge" and "chopsticks". Without kanji, only the meaning can tell them apart.
  if (!HIRAGANA_ONLY.test(clean(a.expression))) return true
  return overlap(sensesOf(a.meaning), sensesOf(b.meaning)) || overlap(wordsOf(a.meaning), wordsOf(b.meaning))
}

/** Looks words up among these notes. Kana and single kanji are studied on their own, so they never count. */
export function wordFinder(notes: Note[]): (word: WordLike) => Note | undefined {
  const bySpelling = new Map<string, Note[]>()
  for (const note of notes) {
    if (note.kind !== 'vocab' && note.kind !== 'custom') continue
    const key = clean(note.expression)
    bySpelling.set(key, [...(bySpelling.get(key) ?? []), note])
  }
  return (word) => {
    const found = bySpelling.get(clean(word.expression)) ?? []
    return found.find((note) => note.reading === word.reading && note.meaning === word.meaning) ?? found.find((note) => isSameWord(note, word))
  }
}
