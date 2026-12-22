import { useState, type FormEvent } from 'react'
import type { NoteDraft } from '../lib/notes'

const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1']

export function NoteForm({
  initial,
  submitLabel,
  onSave,
  onCancel,
}: {
  initial: NoteDraft
  submitLabel: string
  onSave: (draft: NoteDraft) => Promise<void>
  onCancel?: () => void
}) {
  const [draft, setDraft] = useState<NoteDraft>(initial)

  function set(patch: Partial<NoteDraft>) {
    setDraft((current) => ({ ...current, ...patch }))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const clean: NoteDraft = {
      expression: draft.expression.trim(),
      reading: draft.reading.trim(),
      meaning: draft.meaning.trim(),
      example: draft.example.trim(),
      jlpt: draft.jlpt,
    }
    if (!clean.expression || !clean.meaning) return
    await onSave(clean)
  }

  return (
    <form className="card stack" onSubmit={(event) => void onSubmit(event)}>
      <input className="field" lang="ja" aria-label="Expression" placeholder="Expression 食べる" value={draft.expression} onChange={(e) => set({ expression: e.target.value })} required />
      <input className="field" lang="ja" aria-label="Reading" placeholder="Reading たべる" value={draft.reading} onChange={(e) => set({ reading: e.target.value })} />
      <input className="field" aria-label="Meaning" placeholder="Meaning" value={draft.meaning} onChange={(e) => set({ meaning: e.target.value })} required />
      <input className="field" lang="ja" aria-label="Example sentence" placeholder="Example sentence" value={draft.example} onChange={(e) => set({ example: e.target.value })} />
      <select className="field" aria-label="JLPT level" value={draft.jlpt} onChange={(e) => set({ jlpt: e.target.value })}>
        <option value="">No JLPT level</option>
        {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
      </select>
      <button className="btn primary" type="submit">{submitLabel}</button>
      {onCancel ? <button className="btn ghost" type="button" onClick={onCancel}>Cancel</button> : null}
    </form>
  )
}
