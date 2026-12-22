import { db } from './db'
import type { CardRecord, Deck, Note, ReviewLogRecord, Settings, StudyList } from '../types'

export async function exportJson(): Promise<string> {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    decks: await db.decks.toArray(),
    notes: await db.notes.toArray(),
    cards: await db.cards.toArray(),
    reviewLogs: await db.reviewLogs.toArray(),
    lists: await db.lists.toArray(),
    settings: await db.settings.toArray(),
  }
  return JSON.stringify(payload, null, 2)
}

export interface Backup {
  exportedAt?: string
  decks: Deck[]
  notes: Note[]
  cards: CardRecord[]
  reviewLogs: ReviewLogRecord[]
  lists: StudyList[]
  settings: Settings[]
}

const isDate = (value: unknown) => typeof value === 'string' && !Number.isNaN(Date.parse(value))
const isText = (value: unknown) => typeof value === 'string' && value !== ''

/** Checks a whole backup before anything is touched. Throws an error the user can read. */
export function parseBackup(text: string): Backup {
  let data: Record<string, unknown>
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file is damaged or incomplete, so it was not restored.')
  }
  if (!data || typeof data !== 'object' || !('version' in data)) throw new Error('This is not an Osarai backup.')
  if (data.version !== 1) throw new Error('This backup is from a different version of Osarai.')

  function rows(key: string, valid: (row: Record<string, unknown>) => boolean) {
    const value = data[key]
    if (!Array.isArray(value) || !value.every((row) => row && typeof row === 'object' && valid(row))) {
      throw new Error(`This backup has missing or damaged data (${key}), so it was not restored.`)
    }
    return value
  }
  const backup: Backup = {
    exportedAt: isDate(data.exportedAt) ? data.exportedAt as string : undefined,
    decks: rows('decks', (row) => isText(row.id)),
    notes: rows('notes', (row) => isText(row.id) && isText(row.deckId) && isText(row.expression) && Array.isArray(row.tags)),
    cards: rows('cards', (row) => isText(row.id) && isText(row.noteId) && isText(row.cardType) && isDate(row.due) && typeof row.state === 'number'),
    reviewLogs: rows('reviewLogs', (row) => isText(row.id) && isText(row.cardId) && isDate(row.reviewedAt) && typeof row.rating === 'number' && Boolean(row.prev)),
    lists: rows('lists', (row) => isText(row.id) && isText(row.name) && Array.isArray(row.noteIds)),
    settings: rows('settings', (row) => isText(row.id)),
  }
  // Without the kana deck, the next launch would seed kana again and reset its progress.
  if (!backup.decks.some((deck) => deck.id === 'deck_kana') || backup.notes.length === 0 || backup.cards.length === 0) {
    throw new Error('This backup is missing its decks or cards, so it was not restored.')
  }
  return backup
}

/** Replaces everything in one transaction: if any part fails, the existing data stays. */
export async function restoreBackup(backup: Backup): Promise<void> {
  const tables = [db.decks, db.notes, db.cards, db.reviewLogs, db.lists, db.settings, db.session, db.undo]
  await db.transaction('rw', tables, async () => {
    await Promise.all(tables.map((table) => table.clear()))
    await db.decks.bulkPut(backup.decks)
    await db.notes.bulkPut(backup.notes)
    await db.cards.bulkPut(backup.cards)
    await db.reviewLogs.bulkPut(backup.reviewLogs)
    await db.lists.bulkPut(backup.lists)
    await db.settings.bulkPut(backup.settings)
  })
}

export function notesToCsv(notes: Note[]): string {
  const header = 'expression,reading,meaning,sentence,tags'
  const rows = notes.map((note) =>
    [note.expression, note.reading, note.meaning, note.example, note.tags.join('|')]
      .map(csvEscape)
      .join(','),
  )
  return [header, ...rows].join('\n')
}

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`
  return value
}

export function parseCsv(text: string): Array<{ expression: string; reading: string; meaning: string; sentence: string; tags: string[] }> {
  const rows = splitCsv(text.replace(/^\uFEFF/, ''))
  const start = rows[0]?.[0]?.trim().toLowerCase() === 'expression' ? 1 : 0
  return rows.slice(start).map((cols) => ({
    expression: (cols[0] ?? '').trim(),
    reading: (cols[1] ?? '').trim(),
    meaning: (cols[2] ?? '').trim(),
    sentence: (cols[3] ?? '').trim(),
    tags: (cols[4] ?? '').split('|').map((tag) => tag.trim()).filter(Boolean),
  })).filter((row) => row.expression && row.meaning)
}

/** Reads the whole text at once, because a quoted field can contain line breaks. */
function splitCsv(text: string): string[][] {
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
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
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
  rows.push([...row, current])
  return rows
}

export function downloadFile(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  // Safari can still be reading the file right after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
