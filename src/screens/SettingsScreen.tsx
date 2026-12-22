import { useState } from 'react'
import { Link, useLoaderData } from 'react-router-dom'
import { PageTitle } from '../components/PageTitle'
import { downloadFile, exportJson, notesToCsv, parseBackup, parseCsv, restoreBackup } from '../lib/backup'
import { makeCardsForNote } from '../lib/cards'
import { db, getSettings, saveSettings } from '../lib/db'
import { isoDay, uid } from '../lib/ids'
import type { LoaderData, settingsLoader } from '../lib/loaders'
import { importN5Pack, n5Imported } from '../lib/seed'
import type { Note, Settings } from '../types'

type Device = 'iphone' | 'android' | 'other'

const DEVICE_NAME = { iphone: 'iPhone', android: 'Android' }

const BACKUP_NOTE: Record<Device, string> = {
  iphone: 'Safari and the Home Screen app keep separate data. Export before installing, then import inside the installed app.',
  android: 'The installed app shares its data with the browser you installed it from. Export now and then, because clearing that browser’s site data clears this too.',
  other: 'Export now and then, because clearing this browser’s site data clears your progress too. You can import the backup on another device.',
}

/** Only used to pick which instructions to show. */
function currentDevice(): Device {
  if (/android/i.test(navigator.userAgent)) return 'android'
  return /iphone|ipod/i.test(navigator.userAgent) ? 'iphone' : 'other'
}

export function SettingsScreen() {
  const saved = useLoaderData() as LoaderData<typeof settingsLoader>
  const [settings, setSettings] = useState(saved.settings)
  const [hasN5, setHasN5] = useState(saved.hasN5)
  const [message, setMessage] = useState('')
  const [n5Message, setN5Message] = useState('')
  const [importName, setImportName] = useState('')

  async function update(patch: Partial<Settings>) {
    setSettings(await saveSettings(patch))
  }

  async function onImportN5() {
    try {
      const result = await importN5Pack()
      setHasN5(true)
      setN5Message(`Imported ${result.kanji} kanji and ${result.vocab} vocabulary items.`)
    } catch {
      setN5Message('The N5 pack didn’t load. Check your connection, reopen Osarai and try again.')
    }
  }

  async function onExportJson() {
    downloadFile(`osarai-backup-${isoDay(new Date())}.json`, await exportJson(), 'application/json')
  }

  async function onExportCsv() {
    downloadFile('osarai-notes.csv', notesToCsv(await db.notes.toArray()), 'text/csv')
  }

  async function onImportFile(file: File) {
    setImportName(file.name)
    setMessage('')
    try {
      const text = await file.text()
      if (file.name.toLowerCase().endsWith('.json')) await restoreJson(text)
      else await importCsv(text)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The import failed. Your data was not changed.')
    }
  }

  async function restoreJson(text: string) {
    const backup = parseBackup(text)
    const from = backup.exportedAt ? ` from ${new Date(backup.exportedAt).toLocaleString()}` : ''
    const ok = window.confirm(
      `Restore the backup${from}?\n\nIt has ${backup.notes.length} items and ${backup.reviewLogs.length} reviews. `
      + `It replaces everything here now (${await db.notes.count()} items, ${await db.reviewLogs.count()} reviews). This cannot be undone.`,
    )
    if (!ok) {
      setMessage('Restore cancelled. Nothing changed.')
      return
    }
    await restoreBackup(backup)
    setSettings(await getSettings())
    setHasN5(await n5Imported())
    setMessage(`Backup restored: ${backup.notes.length} items and ${backup.reviewLogs.length} reviews.`)
  }

  async function importCsv(text: string) {
    const rows = parseCsv(text)
    if (rows.length === 0) throw new Error('No notes found. The CSV needs expression, reading and meaning columns.')
    const deck = await db.decks.get('deck_custom')
    if (!deck) return
    const keyOf = (row: Pick<Note, 'expression' | 'reading' | 'meaning'>) => JSON.stringify([row.expression, row.reading, row.meaning])
    const seen = new Set((await db.notes.toArray()).map(keyOf))
    const fresh = rows.filter((row) => {
      const key = keyOf(row)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    const notes: Note[] = fresh.map((row) => ({
      id: uid('note'),
      deckId: deck.id,
      kind: 'custom',
      expression: row.expression,
      reading: row.reading,
      romaji: '',
      meaning: row.meaning,
      example: row.sentence,
      exampleFurigana: '',
      exampleEn: '',
      tags: row.tags,
      source: 'csv',
      jlpt: '',
    }))
    await db.transaction('rw', db.notes, db.cards, async () => {
      await db.notes.bulkPut(notes)
      await db.cards.bulkPut(notes.flatMap((note) => makeCardsForNote(note, deck)))
    })
    const skipped = rows.length - notes.length
    setMessage(`Imported ${notes.length} ${notes.length === 1 ? 'note' : 'notes'} from CSV.${skipped ? ` Skipped ${skipped} you already have.` : ''}`)
  }

  const device = currentDevice()
  const standalone = window.matchMedia('(display-mode: standalone)').matches

  return (
    <main className="screen stack">
      <PageTitle name="Settings" />

      <div className="card stack">
        <Toggle label="Show romaji" checked={settings.showRomaji} onChange={(checked) => void update({ showRomaji: checked })} />
        <Toggle label="Show furigana" checked={settings.showFurigana} onChange={(checked) => void update({ showFurigana: checked })} />
        <Toggle
          label="Space out cards for the same word"
          hint="So one card doesn’t give away the answer to the next."
          checked={settings.burySiblings}
          onChange={(checked) => void update({ burySiblings: checked })}
        />
        <NumberField
          label="How much you want to remember (%)"
          hint="Higher means more reviews. 90 suits most people."
          min={70}
          max={97}
          value={Math.round(settings.desiredRetention * 100)}
          onChange={(value) => void update({ desiredRetention: value / 100 })}
        />
        <NumberField
          label="New cards per day"
          min={0}
          max={50}
          value={settings.newPerDay}
          onChange={(value) => void update({ newPerDay: value })}
        />
        <NumberField
          label="Pause a card after this many misses"
          hint="Stops hard cards taking over. You can resume them in Stats."
          min={3}
          max={20}
          value={settings.leechThreshold}
          onChange={(value) => void update({ leechThreshold: value })}
        />
        <label className="stack setting">
          <span>Review style</span>
          <select className="field" value={settings.quizMode} onChange={(e) => void update({ quizMode: e.target.value as Settings['quizMode'] })}>
            <option value="flip">Flip and grade</option>
            <option value="choice">Multiple choice</option>
            <option value="type">Type the answer</option>
          </select>
          <small className="muted">For the daily review. Quizzes and practice use one-tap questions.</small>
        </label>
      </div>

      <div className="card stack">
        <h2>Content</h2>
        <button className="btn accent" onClick={() => void onImportN5()} disabled={hasN5}>
          {hasN5 ? 'N5 pack imported' : 'Import N5 kanji and vocabulary'}
        </button>
        {n5Message ? <div className="banner enter" role="status">{n5Message}</div> : null}
        <Link className="btn" to="/notes">My notes</Link>
        <Link className="btn" to="/lists">Study lists</Link>
      </div>

      <div className="card stack">
        <h2>Backup</h2>
        <p className="muted">{BACKUP_NOTE[device]}</p>
        <button className="btn" onClick={() => void onExportJson()}>Export JSON backup</button>
        <button className="btn" onClick={() => void onExportCsv()}>Export notes CSV</button>
        <label className="file-picker">
          <input
            type="file"
            accept=".json,.csv,text/csv,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Cleared so choosing the same file again still triggers an import.
              e.target.value = ''
              if (file) void onImportFile(file)
            }}
          />
          <span className="btn">Import backup or CSV</span>
          <span className="muted">{importName || 'JSON or CSV, kept on this device'}</span>
        </label>
        {message ? <div className="banner enter" role="status">{message}</div> : null}
      </div>

      {standalone ? null : (
        <details className="card fold">
          <summary>
            <h2>{device === 'other' ? 'Install on your phone' : `Install on ${DEVICE_NAME[device]}`}</h2>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </summary>
          <div className="stack">
            {device === 'android' ? null : (
              <>
                {device === 'other' ? <h3>iPhone</h3> : null}
                <ol>
                  <li>Open this site in Safari.</li>
                  <li>Tap Share, then Add to Home Screen.</li>
                  <li>Keep Open as Web App on, then tap Add.</li>
                  <li>Study from that icon so progress stays in one place.</li>
                </ol>
              </>
            )}
            {device === 'iphone' ? null : (
              <>
                {device === 'other' ? <h3>Android</h3> : null}
                <ol>
                  <li>Open this site in Chrome.</li>
                  <li>Tap the ⋮ menu, then Add to Home screen or Install app.</li>
                  <li>Tap Install.</li>
                </ol>
              </>
            )}
          </div>
        </details>
      )}

      <div className="card stack about">
        <span className="seal" lang="ja" aria-hidden="true">お</span>
        <h2>Osarai</h2>
        <p className="muted"><span lang="ja">おさらい</span> means going back over what you’ve learned.</p>
        <p>
          Created by{' '}
          <a className="creator" href="https://www.linkedin.com/in/yash-jane" target="_blank" rel="noopener noreferrer" aria-label="Yash Jane on LinkedIn">
            <strong>Yash Jane</strong>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16.500 7.500M9.500 7.500h7v7" /></svg>
          </a><br />
          <span className="jp" lang="ja">ヤシュ・ジャネ</span>
        </p>
        <p className="muted">Free, with no ads or accounts. Your progress stays on your device. Visits are counted anonymously, without cookies.</p>
        <a className="btn" href="https://github.com/yjane99/osarai" target="_blank" rel="noopener noreferrer">Source code on GitHub</a>
        <Link className="btn" to="/sources">Sources and licenses</Link>
        <small className="muted">Version {__APP_VERSION__}</small>
      </div>
    </main>
  )
}

/** Saves only whole numbers in range. Anything else is corrected when you leave the field. */
function NumberField({
  label,
  hint,
  min,
  max,
  value,
  onChange,
}: {
  label: string
  hint?: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)

  function finish() {
    if (draft === null) return
    const typed = draft.trim() === '' ? value : Math.round(Number(draft))
    const next = Number.isFinite(typed) ? Math.min(max, Math.max(min, typed)) : value
    if (next !== value) onChange(next)
    setDraft(null)
  }

  return (
    <label className="stack setting">
      <span>{label}{hint ? <small className="muted">{hint}</small> : null}</span>
      <input
        className="field"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={draft ?? value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }}
      />
    </label>
  )
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="toggle setting">
      <span>{label}{hint ? <small className="muted">{hint}</small> : null}</span>
      <input
        className="switch-input"
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch" aria-hidden="true" />
    </label>
  )
}
