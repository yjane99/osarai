import type { Note, Settings } from '../types'

export function JapaneseText({
  note,
  settings,
  hideReading = false,
  hideRomaji = false,
  large = false,
}: {
  note: Note
  settings: Settings
  hideReading?: boolean
  hideRomaji?: boolean
  large?: boolean
}) {
  const showFurigana = settings.showFurigana && !hideReading && note.kind !== 'kanji' && note.reading && note.reading !== note.expression
  return (
    <div lang="ja" className={large ? 'hero-char' : 'jp'} style={large ? undefined : { fontSize: '1.4rem' }}>
      {showFurigana ? (
        <ruby>
          {note.expression}
          <rt>{note.reading}</rt>
        </ruby>
      ) : (
        note.expression
      )}
      {settings.showRomaji && !hideRomaji && note.romaji ? <div className="muted" style={{ fontSize: '0.9rem' }}>{note.romaji}</div> : null}
    </div>
  )
}

export function FuriganaExample({ text, fallback }: { text: string; fallback: string }) {
  if (!text) return fallback ? <p className="jp" lang="ja">{fallback}</p> : null
  const parts = text.split(/(\{[^}]+\})/g).filter(Boolean)
  return (
    <p className="jp" lang="ja">
      {parts.map((part, index) => {
        const match = part.match(/^\{(.+)\|(.+)\}$/)
        if (!match) return <span key={index}>{part}</span>
        return (
          <ruby key={index}>
            {match[1]}
            <rt>{match[2]}</rt>
          </ruby>
        )
      })}
    </p>
  )
}
