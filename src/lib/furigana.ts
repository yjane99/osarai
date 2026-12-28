// Reads furigana in the two ways files write it: 食[た]べる (Anki) and {食|た}べる (Osarai).

interface Piece {
  text: string
  reading?: string
}

const MARKED = /\{([^{}|]+)\|([^{}|]+)\}|([^\s[\]{}]+)\[([^[\]]*)\]/g
// ヵ and ヶ are left out: in 一ヶ月 they are read か, so they behave like kanji.
const KANA = /[ぁ-ゔァ-ヴー]/

const toHiragana = (text: string) => text.replace(/[ァ-ヴ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))

export const hasFurigana = (text: string) => split(text).some((piece) => piece.reading)

/** 食[た]べる → 食べる */
export const withoutFurigana = (text: string) => split(text).map((piece) => piece.text).join('')

/** 食[た]べる → たべる */
export const onlyFurigana = (text: string) => split(text).map((piece) => piece.reading ?? piece.text).join('')

/** 食[た]べる → {食|た}べる, the way Osarai keeps example sentences. Empty when there is no furigana. */
export function toOsaraiFurigana(text: string): string {
  const pieces = split(text)
  if (!pieces.some((piece) => piece.reading) || pieces.some((piece) => /[{}|]/.test(piece.text))) return ''
  return pieces.map((piece) => (piece.reading ? `{${piece.text}|${piece.reading}}` : piece.text)).join('')
}

function split(text: string): Piece[] {
  const pieces: Piece[] = []
  let end = 0
  for (const match of text.matchAll(MARKED)) {
    const [all, ownBase, ownReading, base, note] = match
    // Some decks add more after the reading, like 食[た,たべる;h].
    const reading = ownReading ?? note.match(/^[ぁ-ヺー]{1,40}/)?.[0]
    if (!reading) continue
    const before = text.slice(end, match.index)
    if (ownBase) {
      pieces.push({ text: before }, { text: ownBase, reading })
    } else {
      // Anki puts a space before each marked word. It isn't part of the sentence.
      const [outside, inside] = splitBase(base, reading, match.index === 0 || /\s$/.test(before))
      pieces.push({ text: before.replace(/\s$/, '') + outside }, { text: inside, reading })
    }
    end = match.index + all.length
  }
  return [...pieces, { text: text.slice(end) }].filter((piece) => piece.text)
}

/** Finds which part of the text a reading belongs to: all of 一つ[ひとつ], but only the end of これは花[はな]. */
function splitBase(base: string, reading: string, startsWord: boolean): [outside: string, inside: string] {
  for (let i = Math.max(0, base.length - 12); i < base.length; i += 1) {
    if (KANA.test(base[i]) && !(i === 0 && startsWord)) continue
    if (fits(base.slice(i), reading)) return [base.slice(0, i), base.slice(i)]
  }
  const kanjiAtEnd = base.search(/[^ぁ-ゔァ-ヴー]+$/)
  return kanjiAtEnd > 0 ? [base.slice(0, kanjiAtEnd), base.slice(kanjiAtEnd)] : ['', base]
}

/** Kana in the text must also be in the reading, in the same order. */
function fits(base: string, reading: string): boolean {
  const pattern = toHiragana(base).replace(/[^ぁ-ゔー]+/g, '.+')
  return new RegExp(`^${pattern}$`).test(toHiragana(reading))
}
