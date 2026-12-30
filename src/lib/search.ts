import type { Note } from '../types'
import { KANA } from './kana'

const ROMAJI = new Map<string, string>([
  ...KANA.filter((item) => item.script === 'hiragana').map((item) => [item.kana, item.romaji] as const),
  // Combinations that only appear in loanwords.
  ['ふぁ', 'fa'], ['ふぃ', 'fi'], ['ふぇ', 'fe'], ['ふぉ', 'fo'], ['てぃ', 'ti'], ['でぃ', 'di'],
  ['しぇ', 'she'], ['じぇ', 'je'], ['ちぇ', 'che'], ['うぃ', 'wi'], ['うぇ', 'we'], ['うぉ', 'wo'], ['ゔ', 'vu'],
])

/** Kana to romaji. Anything that is not kana is left as it is. */
export function toRomaji(text: string): string {
  const kana = text.replace(/[ァ-ヴ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
  let out = ''
  let double = false
  for (let i = 0; i < kana.length;) {
    const char = kana[i]
    if (char === 'っ') {
      double = true
      i += 1
      continue
    }
    if (char === 'ー') {
      out += /[aiueo]$/.test(out) ? out.slice(-1) : ''
      i += 1
      continue
    }
    const pair = ROMAJI.get(kana.slice(i, i + 2))
    const next = (kana.length > i + 1 ? pair : undefined) ?? ROMAJI.get(char) ?? char
    out += double && /^[a-z]/.test(next) ? next[0] + next : next
    double = false
    i += pair && kana.length > i + 1 ? 2 : 1
  }
  return out
}

/** Makes spellings of long vowels equal, so tokyo, toukyou and tōkyō all match. */
function fold(text: string): string {
  return toRomaji(text.toLowerCase())
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s.'’-]/g, '')
    .replace(/ou|oo/g, 'o')
    .replace(/([aiue])\1/g, '$1')
}

const soundsCache = new WeakMap<Note, string[]>()

function soundsOf(note: Note): string[] {
  let sounds = soundsCache.get(note)
  if (!sounds) {
    sounds = [...note.reading.split('・'), note.romaji, note.reading ? '' : note.expression].filter(Boolean).map(fold)
    soundsCache.set(note, sounds)
  }
  return sounds
}

/** Matches Japanese, meaning, or reading, with the reading typed in kana or romaji. */
export function matchesQuery(note: Note, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  if ([note.expression, note.reading, note.meaning, ...(note.also ?? []).map((item) => item.meaning), note.romaji].join(' ').toLowerCase().includes(q)) return true
  const sound = fold(q)
  return sound !== '' && soundsOf(note).some((value) => value.includes(sound))
}
