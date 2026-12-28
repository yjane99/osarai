import { useMemo, useState } from 'react'
import { addWords } from '../lib/notes'
import { hasJapanese, readWordFile, toWords, type WordColumns, type WordField, type WordTable } from '../lib/wordFile'

const FIELDS: Array<{ id: WordField; label: string; optional?: boolean }> = [
  { id: 'expression', label: 'Word' },
  { id: 'reading', label: 'Reading', optional: true },
  { id: 'meaning', label: 'Meaning' },
  { id: 'example', label: 'Example', optional: true },
  { id: 'exampleEn', label: 'Example in English', optional: true },
]
const PREVIEW = 5

const countWords = (count: number) => `${count.toLocaleString()} ${count === 1 ? 'word' : 'words'}`
const shorten = (text: string) => (text.length > 24 ? `${text.slice(0, 24)}…` : text)

/** Adds words from a CSV or Anki text file. Nothing is saved until the preview is confirmed. */
export function WordImport({ onAdded }: { onAdded: () => Promise<void> }) {
  const [file, setFile] = useState<{ name: string; table: WordTable } | null>(null)
  const [message, setMessage] = useState('')

  async function choose(chosen: File) {
    setFile(null)
    setMessage('')
    try {
      setFile({ name: chosen.name, table: await readWordFile(chosen) })
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Osarai can’t read this file. Nothing was added.')
    }
  }

  function finish(text: string) {
    setFile(null)
    setMessage(text)
  }

  return (
    <div className="card stack">
      <h2>Add words from a file</h2>
      <p className="muted">Adds to your words. Never changes your progress.</p>
      {file ? (
        <Preview
          name={file.name}
          table={file.table}
          onCancel={() => finish('')}
          onDone={async (text) => {
            finish(text)
            await onAdded()
          }}
        />
      ) : (
        <label className="file-picker">
          <input
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain,text/tab-separated-values"
            onChange={(event) => {
              const chosen = event.target.files?.[0]
              // Cleared so choosing the same file again still works.
              event.target.value = ''
              if (chosen) void choose(chosen)
            }}
          />
          <span className="btn">Choose a file</span>
          <small className="muted">A CSV, or Notes in Plain Text from Anki. You’ll see the words before they’re added.</small>
        </label>
      )}
      {message ? <div className="banner enter" role="status">{message}</div> : null}
    </div>
  )
}

function Preview({ name, table, onCancel, onDone }: {
  name: string
  table: WordTable
  onCancel: () => void
  onDone: (message: string) => Promise<void>
}) {
  const [columns, setColumns] = useState<WordColumns>(table.guess)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const words = useMemo(() => toWords(table, columns), [table, columns])
  const count = (field: WordField) => words.filter((word) => word[field]).length.toLocaleString()
  const used = Object.values(columns).flatMap((column) => [column, table.furigana[column]])
  const unused = table.choices.filter((choice) => !used.includes(choice.column))
  const incomplete = table.rows.length - words.length
  const oddWords = words.length > 0 && words.filter((word) => hasJapanese(word.expression)).length < words.length / 2

  async function add() {
    setSaving(true)
    setError('')
    try {
      const { added, completed, skipped } = await addWords(words)
      await onDone([
        `Added ${countWords(added)}.`,
        completed ? `Filled in missing details for ${completed.toLocaleString()} you already have.` : '',
        skipped ? `Skipped ${skipped.toLocaleString()} you already have.` : '',
      ].filter(Boolean).join(' '))
    } catch {
      setSaving(false)
      setError('The words couldn’t be saved, so none were added. Please try again.')
    }
  }

  return (
    <div className="stack enter">
      <strong className="file-name">{name}</strong>
      <div className="column-picks">
        {FIELDS.map(({ id, label, optional }) => (
          <label key={id}>
            <small className="muted">{label}</small>
            <select className="field" value={columns[id]} onChange={(event) => setColumns({ ...columns, [id]: Number(event.target.value) })}>
              {optional || columns[id] < 0 ? <option value={-1}>{optional ? 'None' : 'Choose a column'}</option> : null}
              {table.choices.map((choice) => (
                <option key={choice.column} value={choice.column}>{shorten(choice.name ? `${choice.name}: ${choice.sample}` : choice.sample)}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {words.length > 0 ? (
        <div>
          {words.slice(0, PREVIEW).map((word, index) => (
            <div className="note-row" key={index}>
              <span className="jp" lang="ja">{word.expression}{word.reading && word.reading !== word.expression ? <small className="muted"> {word.reading}</small> : null}</span>
              <span className="muted">{word.meaning}</span>
            </div>
          ))}
        </div>
      ) : <p className="muted">Choose which column has the word and which has its meaning.</p>}
      {words.length > 0 ? (
        <small className="muted">
          Readings: {count('reading')} · Examples: {count('example')} · In English: {count('exampleEn')}
          {unused.length > 0 ? <><br />Not used: {unused.map((choice) => shorten(choice.name || choice.sample)).join(' · ')}</> : null}
        </small>
      ) : null}
      {oddWords ? <div className="banner">Most of these words aren’t Japanese. Check the Word column.</div> : null}
      {words.length > 0 && incomplete > 0 ? <small className="muted">{incomplete.toLocaleString()} {incomplete === 1 ? 'row has' : 'rows have'} no word or meaning and will be left out.</small> : null}
      <button className="btn primary" disabled={saving || words.length === 0} onClick={() => void add()}>{saving ? 'Adding…' : `Add ${countWords(words.length)}`}</button>
      <button className="btn ghost" disabled={saving} onClick={onCancel}>Cancel</button>
      {error ? <div className="banner" role="status">{error}</div> : null}
    </div>
  )
}
