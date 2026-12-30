import { useState } from 'react'
import { Link, useLoaderData } from 'react-router-dom'
import { PageTitle } from '../components/PageTitle'
import { downloadFile, exportJson, readBackup, restoreBackup, type Backup } from '../lib/backup'
import { db, getSettings, saveSettings } from '../lib/db'
import { hasHaptics, setHaptics } from '../lib/haptics'
import { isoDay } from '../lib/ids'
import type { LoaderData, settingsLoader } from '../lib/loaders'
import { importN5Pack, n5Imported } from '../lib/seed'
import type { Settings } from '../types'

type Device = 'iphone' | 'android' | 'other'

const DEVICE_NAME = { iphone: 'iPhone', android: 'Android' }

const BACKUP_NOTE: Record<Device, string> = {
  iphone: 'Safari and the Home Screen app keep separate data. Save a backup before installing, then restore it inside the installed app.',
  android: 'The installed app shares its data with the browser you installed it from. Save a backup now and then, because clearing that browser’s site data clears this too.',
  other: 'Save a backup now and then, because clearing this browser’s site data clears your progress too. You can restore the backup on another device.',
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

  function show(next: Settings) {
    setSettings(next)
    setHaptics(next.haptics)
  }

  async function update(patch: Partial<Settings>) {
    show(await saveSettings(patch))
  }

  async function onAddN5() {
    try {
      const result = await importN5Pack()
      setHasN5(true)
      setN5Message(`Added ${result.kanji} kanji and ${result.vocab} words.`)
    } catch {
      setN5Message('The N5 kanji and words didn’t load. Check your connection, reopen Osarai and try again.')
    }
  }

  async function onSaveBackup() {
    downloadFile(`osarai-backup-${isoDay(new Date())}.json`, await exportJson(), 'application/json')
  }

  async function onRestoreFile(file: File) {
    setMessage('')
    try {
      await restore(await readBackup(file))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The backup wasn’t restored. Nothing was changed.')
    }
  }

  async function restore(backup: Backup) {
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
    show(await getSettings())
    setHasN5(await n5Imported())
    setMessage(`Backup restored: ${backup.notes.length} items and ${backup.reviewLogs.length} reviews.`)
  }

  const device = currentDevice()
  const standalone = window.matchMedia('(display-mode: standalone)').matches

  return (
    <main className="screen stack">
      <PageTitle name="Settings" />

      <div className="card stack">
        <Toggle label="Show romaji" checked={settings.showRomaji} onChange={(checked) => void update({ showRomaji: checked })} />
        <Toggle label="Show furigana" checked={settings.showFurigana} onChange={(checked) => void update({ showFurigana: checked })} />
        {hasHaptics ? <Toggle label="Haptic touch" hint="A light tick when you tap." checked={settings.haptics} onChange={(checked) => void update({ haptics: checked })} /> : null}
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
        <button className="btn accent" onClick={() => void onAddN5()} disabled={hasN5}>
          {hasN5 ? 'N5 kanji and words added' : 'Add N5 kanji and words'}
        </button>
        {n5Message ? <div className="banner enter" role="status">{n5Message}</div> : null}
        <Link className="btn" to="/notes">My notes</Link>
        <Link className="btn" to="/lists">Study lists</Link>
      </div>

      <div className="card stack">
        <h2>Backup</h2>
        <p className="muted">{BACKUP_NOTE[device]}</p>
        <button className="btn" onClick={() => void onSaveBackup()}>Save a backup</button>
        <small className="muted">Everything, including your progress.</small>
        <label className="file-picker">
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0]
              // Cleared so choosing the same file again still works.
              e.target.value = ''
              if (file) void onRestoreFile(file)
            }}
          />
          <span className="btn">Restore a backup</span>
          <small className="muted">Replaces everything on this device. Only for backups saved from Osarai.</small>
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
        <p className="muted">Free, with no ads or accounts. Your progress stays on your device.</p>
        <a className="btn" href="https://github.com/yjane99/osarai" target="_blank" rel="noopener noreferrer">Source code on GitHub</a>
        <Link className="btn" to="/sources">Sources and licenses</Link>
        <small className="muted">© 2026 Yash Jane · Version {__APP_VERSION__}</small>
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
