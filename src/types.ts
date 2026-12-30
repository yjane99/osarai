export type NoteKind = 'kana' | 'kanji' | 'vocab' | 'custom'
export type CardType = 'recognition' | 'reading' | 'production'
export type ScriptKind = 'hiragana' | 'katakana'

export interface Deck {
  id: string
  name: string
  kind: NoteKind
  newPerDay: number
  enableRecognition: boolean
  enableReading: boolean
  enableProduction: boolean
  desiredRetention: number
  /** No new words from this deck. Started ones are still reviewed. */
  paused?: boolean
}

export interface Note {
  id: string
  deckId: string
  kind: NoteKind
  expression: string
  reading: string
  romaji: string
  meaning: string
  /** What other decks with this word say it means. They share this note, so the word is only learned once. */
  also?: Array<{ deckId: string; meaning: string }>
  example: string
  exampleFurigana: string
  exampleEn: string
  tags: string[]
  source: string
  jlpt: string
  script?: ScriptKind
  onyomi?: string[]
  kunyomi?: string[]
  strokes?: number
  grade?: number
  freq?: number
  pair?: string
}

export interface StoredFsrs {
  due: string
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: number
  last_review?: string
}

export interface CardRecord extends StoredFsrs {
  id: string
  noteId: string
  deckId: string
  cardType: CardType
  suspended: boolean
  leech: boolean
}

export interface ReviewLogRecord {
  id: string
  cardId: string
  noteId: string
  deckId: string
  rating: number
  reviewedAt: string
  elapsedMs: number
  prev: StoredFsrs
  next: StoredFsrs
  /** The quiz or review this answer belongs to. Missing on answers saved before quiz history existed. */
  session?: { id: string; title: string }
}

export interface StudyList {
  id: string
  name: string
  noteIds: string[]
}

export type NewSource = 'kana' | 'kanji' | 'words'

export interface Settings {
  id: 'app'
  showRomaji: boolean
  showFurigana: boolean
  desiredRetention: number
  newPerDay: number
  newFrom: NewSource[]
  burySiblings: boolean
  leechThreshold: number
  heavyDueThreshold: number
  quizMode: 'flip' | 'choice' | 'type'
}

export interface SessionState {
  id: 'current'
  cardIds: string[]
  index: number
  startedAt: string
  mode: 'srs' | 'practice'
  title: string
  /** 'tap' is the one-tap quiz. Otherwise the review style from Settings is used. */
  format?: 'tap'
}

export interface UndoState {
  id: 'last'
  card: CardRecord
  logId: string
  sessionIndex: number
}

export interface N5Vocab {
  id: string
  word: string
  reading: string
  romaji: string
  meanings: string[]
  level: string
  example: string
  exampleFurigana: string
  exampleEn: string
  tatoebaId: number | null
}

export interface N5Kanji {
  character: string
  level: string
  strokes: number
  grade: number
  freq: number | null
  onyomi: string[]
  kunyomi: string[]
  meanings: string[]
}
