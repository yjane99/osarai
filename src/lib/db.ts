import Dexie, { type Table } from 'dexie'
import type {
  CardRecord,
  Deck,
  Note,
  ReviewLogRecord,
  SessionState,
  Settings,
  StudyList,
  UndoState,
} from '../types'

export class OsaraiDB extends Dexie {
  decks!: Table<Deck, string>
  notes!: Table<Note, string>
  cards!: Table<CardRecord, string>
  reviewLogs!: Table<ReviewLogRecord, string>
  lists!: Table<StudyList, string>
  settings!: Table<Settings, string>
  session!: Table<SessionState, string>
  undo!: Table<UndoState, string>

  constructor() {
    super('fukushuu')
    this.version(1).stores({
      decks: 'id, kind',
      notes: 'id, deckId, kind, expression, jlpt',
      cards: 'id, noteId, deckId, cardType, due, state, suspended, leech',
      reviewLogs: 'id, cardId, noteId, deckId, reviewedAt',
      lists: 'id, name',
      settings: 'id',
      session: 'id',
      undo: 'id',
    })
  }
}

export const db = new OsaraiDB()

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  showRomaji: false,
  showFurigana: false,
  desiredRetention: 0.9,
  newPerDay: 10,
  newFrom: ['kana'],
  burySiblings: true,
  leechThreshold: 8,
  heavyDueThreshold: 40,
  quizMode: 'flip',
  haptics: true,
}

export async function getSettings(): Promise<Settings> {
  const current = await db.settings.get('app')
  // Settings saved by an older version may lack newer fields.
  if (current) return { ...DEFAULT_SETTINGS, ...current }
  await db.settings.put(DEFAULT_SETTINGS)
  return DEFAULT_SETTINGS
}

/** Pass a function when the change depends on the current settings. Read and save happen as one step, so quick taps never undo each other. */
export async function saveSettings(change: Partial<Settings> | ((current: Settings) => Partial<Settings>)): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const current = await getSettings()
    const next = { ...current, ...(typeof change === 'function' ? change(current) : change), id: 'app' as const }
    await db.settings.put(next)
    return next
  })
}
