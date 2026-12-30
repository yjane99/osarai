import type { Note } from '../types'
import { hasFurigana, onlyFurigana, toOsaraiFurigana, withoutFurigana } from './furigana'
import { otherMeanings } from './meanings'
import { toRomaji } from './search'

// Reads word lists: CSV files, and Anki's "Notes in Plain Text". Nothing here saves anything.

export type WordField = 'expression' | 'reading' | 'meaning' | 'example' | 'exampleEn'
export type Word = Pick<Note, WordField | 'exampleFurigana' | 'tags'>
/** Which column holds each part of a word. -1 means the file doesn't have it. */
export type WordColumns = Record<WordField, number>

export interface WordTable {
  rows: string[][]
  /** The columns worth offering, with the first value of each as a hint. */
  choices: Array<{ column: number; name: string; sample: string }>
  tagsColumn: number
  /** The deck's name in Anki, when the file says. */
  deckName: string
  /** Columns that repeat another one with furigana added: { 食べる column: 食[た]べる column }. */
  furigana: Record<number, number>
  /** A first guess, for the user to check. */
  guess: WordColumns
}

const MAX_BYTES = 5 * 1024 * 1024
const MAX_WORDS = 5000

const JAPANESE = /[ぁ-ゖァ-ヺ々〆㐀-䶿一-鿿]/
const KANJI = /[々〆㐀-䶿一-鿿]/
const KANA_ONLY = /^[ぁ-ゖァ-ヺー・、\s~〜～/()（）－-]+$/
// The replacement mark browsers use for unreadable bytes, and characters no real word contains.
// oxlint-disable-next-line no-control-regex
const BROKEN = /[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/

export const hasJapanese = (text: string) => JAPANESE.test(text)
export const isBroken = (text: string) => BROKEN.test(text)

/** Checks that a file really is a word list, then reads it. Throws an error the user can read. */
export async function readWordFile(file: File): Promise<WordTable> {
  const name = file.name.toLowerCase()
  const start = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  // Anki decks and Excel files are both zips, whatever their name says.
  const isZip = start[0] === 0x50 && start[1] === 0x4b
  if (/\.(apkg|colpkg)$/.test(name) || (isZip && await listsAnkiCollection(file))) {
    throw new Error('This is an Anki deck, which Osarai can’t open. In Anki, export the deck as Notes in Plain Text (.txt), then add that file here.')
  }
  if (/\.(xlsx?|numbers|ods)$/.test(name)) throw new Error('This is a spreadsheet. Save it as a CSV (UTF-8) file first, then add that file here.')
  if (isZip) throw new Error('This isn’t a word list. Osarai can read CSV files and Anki’s Notes in Plain Text.')
  const opening = await file.slice(0, 200).text()
  if (name.endsWith('.json') || opening.trimStart().startsWith('{')) {
    throw new Error(opening.includes('"exportedAt"')
      ? 'This is an Osarai backup, not a word list. To restore it, go to Settings.'
      : 'This isn’t a word list. Osarai can read CSV files and Anki’s Notes in Plain Text.')
  }
  if (file.size > MAX_BYTES) throw new Error('This file is too big. Word lists can be up to 5 MB.')
  return parseWordTable(decode(await file.arrayBuffer()))
}

/** A zip names its files at the end, so there is no need to read the whole deck. */
async function listsAnkiCollection(file: File): Promise<boolean> {
  const ends = await Promise.all([file.slice(0, 1024).text(), file.slice(-65536).text()])
  return ends.some((part) => part.includes('collection.anki'))
}

function decode(bytes: ArrayBuffer): string {
  const [first, second] = new Uint8Array(bytes.slice(0, 2))
  // Excel's "Unicode Text" is UTF-16. Everything else should be UTF-8.
  const encoding = first === 0xff && second === 0xfe ? 'utf-16le' : first === 0xfe && second === 0xff ? 'utf-16be' : 'utf-8'
  try {
    const text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
    if (!text.includes('\0')) return text
  } catch {
    // Falls through to the same message.
  }
  throw new Error('Osarai can’t read this file. If it’s a word list, save it as a CSV (UTF-8) file and try again.')
}

const SEPARATORS: Record<string, string> = { comma: ',', semicolon: ';', tab: '\t', space: ' ', pipe: '|', colon: ':' }

export function parseWordTable(text: string): WordTable {
  const { headers, body } = takeAnkiHeaders(text)
  const wanted = headers.get('separator')
  const separator = wanted ? SEPARATORS[wanted.trim().toLowerCase()] ?? wanted : guessSeparator(body)
  const hasHtml = headers.get('html') !== 'false' && /<\/?[a-z][^>]*>|&[a-z#0-9]+;/i.test(body)

  let rows = splitRows(body, separator).filter((row) => row.some((cell) => cell.trim()))
  let names = headers.get('columns')?.split(separator).map((name) => name.trim())
  if (!names && rows[0] && looksLikeHeader(rows[0])) {
    names = rows[0].map((name) => name.trim())
    rows = rows.slice(1)
  }
  if (rows.length > MAX_WORDS) {
    throw new Error(`This file has ${rows.length.toLocaleString()} rows. Osarai can add up to ${MAX_WORDS.toLocaleString()} at a time, so split it into smaller files.`)
  }
  rows = rows.map((row) => row.map((cell) => cleanCell(cell, hasHtml)))

  const width = rows.reduce((most, row) => Math.max(most, row.length), 0)
  const numbered = (key: string) => Number(headers.get(key) ?? 0) - 1
  const tagsColumn = headers.has('tags column') ? numbered('tags column') : names?.findIndex((name) => /^tags?$/i.test(name)) ?? -1
  const hidden = new Set([tagsColumn, numbered('deck column'), numbered('notetype column'), numbered('guid column')])
  const choices = Array.from({ length: width }, (_, column) => ({
    column,
    name: names?.[column] ?? '',
    sample: rows.find((row) => row[column])?.[column] ?? '',
  })).filter((choice) => choice.sample && !hidden.has(choice.column))

  if (choices.length < 2) throw new Error('No words found. The file needs at least a Japanese word and its meaning, in separate columns.')
  const furigana = findFurigana(rows, choices)
  const deckName = sharedDeckName(rows.map((row) => row[numbered('deck column')] ?? ''))
  return { rows, choices, tagsColumn, deckName, furigana, guess: guessColumns(rows, choices, furigana) }
}

/** Anki writes a deck inside another as "Japanese::Verbs". Gives the name of the smallest deck that holds every word. */
function sharedDeckName(names: string[]): string {
  const paths = [...new Set(names.filter(Boolean))].map((name) => name.split('::'))
  const shared = paths[0]?.filter((_, i) => paths.every((path) => path.slice(0, i + 1).join('::') === paths[0].slice(0, i + 1).join('::'))) ?? []
  return shared.at(-1) ?? ''
}

/** Every row is checked by itself, because decks have gaps and mistakes. What doesn't fit its field is left empty. */
export function toWords(table: WordTable, columns: WordColumns): Word[] {
  return table.rows
    .map((row) => {
      const at = (column: number) => row[column] ?? ''
      const marked = (column: number) => at(table.furigana[column] ?? -1)
      const word = at(columns.expression)
      const [, bare, inBrackets] = withoutFurigana(word).match(KANA_AFTER_WORD) ?? []
      const example = [at(columns.example), marked(columns.example)].find(hasJapanese) ?? ''
      const sentence = oneLine(withoutFurigana(example))
      // Furigana for a different sentence would be wrong, so then the sentence goes without.
      const sentenceFurigana = [example, marked(columns.example)].find((text) => hasFurigana(text) && sameText(withoutFurigana(text), sentence)) ?? ''
      return {
        expression: oneLine(bare ?? withoutFurigana(word)),
        reading: readingIn(at(columns.reading)) || readingIn(marked(columns.expression)) || readingIn(word) || readingIn(inBrackets ?? ''),
        // Quizzes accept any one of the meanings between semicolons.
        meaning: at(columns.meaning).split(/\s*[|\n]\s*/).filter(Boolean).join('; '),
        example: sentence,
        exampleFurigana: toOsaraiFurigana(oneLine(sentenceFurigana)),
        exampleEn: sentence ? oneLine(at(columns.exampleEn)) : '',
        // Osarai separates tags with |, Anki with spaces.
        tags: at(table.tagsColumn).split(/[|\s]+/).filter(Boolean),
      }
    })
    .filter((word) => word.expression && word.meaning && !isBroken(word.expression + word.reading + word.meaning + word.example + word.exampleEn))
}

// A word with its reading after it: 食べる（たべる）
const KANA_AFTER_WORD = /^(.*[々〆㐀-䶿一-鿿].*?)\s*[(（]([ぁ-ヺー・、]+)[)）]$/

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()
const sameText = (a: string, b: string) => a.normalize('NFKC').replace(/\s/g, '') === b.normalize('NFKC').replace(/\s/g, '')

/** The readings in a cell, with ・ between them. Empty when it holds something else. */
function readingIn(cell: string): string {
  const readings = onlyFurigana(cell)
    .split(/[、,，/／;；・|\n]/)
    // Some decks add the pitch accent after the reading: はし [1]
    .map((part) => part.replace(/\[[^\]]*\]|[\d①-⑳]+\s*$/g, '').trim())
    .filter((part) => KANA_ONLY.test(part) && hasJapanese(part))
  return [...new Set(readings)].join('・')
}

/** Anki starts its text files with lines like "#separator:tab". Other lines starting with # there are comments. */
function takeAnkiHeaders(text: string): { headers: Map<string, string>; body: string } {
  const headers = new Map<string, string>()
  let body = text
  while (body.startsWith('#')) {
    const stop = body.search(/[\r\n]/)
    const line = stop < 0 ? body : body.slice(0, stop)
    const [, key, value] = line.match(/^#([a-z ]+):(.+)$/i) ?? []
    if (key) headers.set(key.toLowerCase(), value)
    body = stop < 0 ? '' : body.slice(stop).replace(/^\r?\n|^\r/, '')
  }
  return { headers, body }
}

/** The one that splits the first rows most evenly. */
function guessSeparator(text: string): string {
  const sample = text.slice(0, 20_000)
  let best = { separator: ',', even: 0, width: 0 }
  for (const separator of ['\t', ',', ';']) {
    const rows = splitRows(sample, separator).slice(0, 30)
    const width = rows[0].length
    const even = width > 1 ? rows.filter((row) => row.length === width).length : 0
    if (even > best.even || (even === best.even && width > best.width)) best = { separator, even, width }
  }
  return best.separator
}

/** Reads the whole text at once, because a quoted field can contain line breaks. */
function splitRows(text: string, separator: string, useQuotes = true): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let current = ''
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        current += '"'
        i += 1
      } else if (char === '"') {
        quoted = false
      } else {
        current += char
      }
    } else if (useQuotes && char === '"' && current === '') {
      quoted = true
    } else if (char === separator) {
      row.push(current)
      current = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1
      rows.push([...row, current])
      row = []
      current = ''
    } else {
      current += char
    }
  }
  // A quote that never closes is just a character. Otherwise it would swallow the rest of the file.
  if (quoted) return splitRows(text, separator, false)
  rows.push([...row, current])
  return rows
}

const ENTITIES: Record<string, string> = { nbsp: ' ', lt: '<', gt: '>', amp: '&', quot: '"', apos: '\'' }
/** What spreadsheets leave behind when a formula fails. */
const SHEET_ERROR = /^#(name\?|ref!|n\/a|value!|div\/0!|null!|num!)$/i

/** Plain text. Line breaks stay, because decks use them between meanings. */
function cleanCell(cell: string, html: boolean): string {
  let text = cell
    .replace(/\[sound:[^\]]*\]/g, '')
    // Anki's fill-in-the-blank: {{c1::answer::hint}}
    .replace(/\{\{c\d+::([^{}]*?)(?:::[^{}]*)?\}\}/g, '$1')
  if (html) {
    text = text
      .replace(/<(rp|style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
      .replace(/<ruby\b[^>]*>/gi, ' ')
      .replace(/<rt\b[^>]*>([\s\S]*?)<\/rt>/gi, '[$1]')
      .replace(/<(br|\/div|\/p|\/li)\b[^>]*>/gi, '\n')
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|([a-z]+));/gi, (all, code?: string, hex?: string, name?: string) =>
        code ? String.fromCodePoint(Number(code)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[(name ?? '').toLowerCase()] ?? all)
  }
  text = text.split(/[\r\n]+/).map(oneLine).filter(Boolean).join('\n')
  return SHEET_ERROR.test(text) ? '' : text
}

/** Pairs each column with the one that repeats it with furigana, if there is one. */
function findFurigana(rows: string[][], choices: WordTable['choices']): Record<number, number> {
  const sample = rows.slice(0, 200)
  const isMarked = ({ column }: { column: number }) => {
    const cells = sample.map((row) => row[column] ?? '').filter(Boolean)
    return cells.filter(hasFurigana).length > cells.length * 0.2
  }
  const marked = choices.filter(isMarked)
  const pairs: Record<number, number> = {}
  for (const { column } of choices.filter((choice) => !marked.includes(choice))) {
    const twin = marked.find((other) => {
      const both = sample.filter((row) => row[column] && row[other.column])
      return both.filter((row) => sameText(withoutFurigana(row[other.column]), row[column])).length > both.length * 0.6
    })
    if (twin) pairs[column] = twin.column
  }
  return pairs
}

const NAMES: Record<WordField, RegExp> = {
  expression: /^(expression|word|vocab|vocabulary|vocabulary-kanji|kanji|japanese|term|front|単語|言葉)$/i,
  reading: /^(reading|kana|hiragana|furigana|vocabulary-kana|読み|よみ|かな)$/i,
  meaning: /^(meaning|meanings|english|definition|translation|vocabulary-english|back|意味)$/i,
  example: /^(example|sentence|example sentence|expression sentence|例文)$/i,
  exampleEn: /^(sentence_english|(example |expression )?(sentence|example)[ -](english|meaning|translation))$/i,
}
const FIELDS = Object.keys(NAMES) as WordField[]

function looksLikeHeader(row: string[]): boolean {
  return FIELDS.filter((field) => row.some((cell) => NAMES[field].test(cell.trim()))).length >= 2
}

/** Uses the column names when there are any, then what the columns contain. */
function guessColumns(rows: string[][], choices: WordTable['choices'], furigana: WordTable['furigana']): WordColumns {
  const guess: WordColumns = { expression: -1, reading: -1, meaning: -1, example: -1, exampleEn: -1 }
  const taken = () => Object.values(guess)
  for (const field of FIELDS) guess[field] = choices.find((choice) => NAMES[field].test(choice.name) && !taken().includes(choice.column))?.column ?? -1

  const sample = rows.slice(0, 200)
  const stats = choices.map(({ column }) => {
    const cells = sample.map((row) => row[column] ?? '').filter(Boolean)
    const share = (test: (cell: string) => boolean) => cells.filter(test).length / cells.length
    return {
      column,
      japanese: share(hasJapanese),
      kanji: share((cell) => KANJI.test(cell)),
      kana: share((cell) => KANA_ONLY.test(cell)),
      readable: share((cell) => readingIn(cell) !== ''),
      foreign: share(isForeignText),
      sentences: share((cell) => cell.length > 12 && /[.?!]["'”’)]*$/.test(cell)),
      length: cells.reduce((sum, cell) => sum + withoutFurigana(cell).length, 0) / cells.length,
      // A column like "noun, verb, noun" repeats itself; meanings mostly don't.
      varied: sample.length < 10 || new Set(cells).size / cells.length > 0.3,
    }
  })
  const free = () => stats.filter((item) => !taken().includes(item.column))
  const pick = (field: WordField, ...tests: Array<(item: typeof stats[number]) => boolean>) => {
    for (const test of tests) if (guess[field] < 0) guess[field] = free().find(test)?.column ?? -1
  }

  pick('expression',
    (item) => item.varied && item.kanji > 0.3 && item.length <= 8,
    (item) => item.varied && item.japanese > 0.5 && item.length <= 8,
    (item) => item.japanese > 0.5)
  // When the word is there with and without furigana, the plain one is the word.
  const plain = Object.keys(furigana).map(Number).find((column) => furigana[column] === guess.expression)
  if (plain !== undefined && !taken().includes(plain)) guess.expression = plain
  // A column of plain kana says more than furigana does, such as a second reading.
  pick('reading', (item) => item.kana > 0.8 && item.length <= 12, (item) => item.readable > 0.8 && item.length <= 12)

  const sound = guess.reading >= 0 ? guess.reading : guess.expression
  const isRomaji = (column: number) => {
    const same = sample.filter((row) => row[column] && toRomaji(onlyFurigana(row[sound] ?? '')) === row[column].toLowerCase().replace(/\s/g, ''))
    return same.length > sample.length / 2
  }
  pick('meaning',
    (item) => item.foreign > 0.5 && item.varied && item.sentences < 0.5 && !isRomaji(item.column),
    (item) => item.foreign > 0.5 && item.varied && !isRomaji(item.column),
    (item) => item.foreign > 0.5 && !isRomaji(item.column),
    (item) => item.foreign > 0.5)

  const wordLength = stats.find((item) => item.column === guess.expression)?.length ?? 4
  const isExample = (item: typeof stats[number]) => item.japanese > 0.5 && item.length > wordLength * 2
  pick('example', (item) => isExample(item) && furigana[item.column] !== undefined, isExample)
  if (guess.example >= 0) {
    pick('exampleEn',
      (item) => item.column > guess.example && item.foreign > 0.5 && item.sentences > 0.5,
      (item) => item.foreign > 0.5 && item.sentences > 0.5)
  }
  return guess
}

/** Words in another language, not a file name, link or ID. */
function isForeignText(cell: string): boolean {
  if (hasJapanese(cell) || /^https?:|^\S+\.(mp3|ogg|wav|m4a|jpe?g|png|gif|webp|svg)$/i.test(cell)) return false
  return (cell.match(/[\p{L}\s]/gu)?.length ?? 0) > cell.length * 0.7
}

export function wordsToCsv(notes: Note[]): string {
  const rows = notes.map((note) => [note.expression, note.reading, [note.meaning, ...otherMeanings(note)].join('; '), note.example, note.exampleFurigana, note.exampleEn, note.tags.join('|')].map(csvEscape).join(','))
  // The invisible first character tells Excel that this is UTF-8. Without it, Japanese turns to nonsense there.
  return ['\uFEFFexpression,reading,meaning,sentence,sentence_furigana,sentence_english,tags', ...rows].join('\n')
}

function csvEscape(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}
