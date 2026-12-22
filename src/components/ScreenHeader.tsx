import type { ReactNode } from 'react'
import { useGoBack } from '../lib/useGoBack'

/** Header for inner pages: round back button, centred title, optional action on the right. */
export function ScreenHeader({
  title,
  fallback,
  onBack,
  children,
}: {
  title: string
  /** Where Back goes when this page was opened directly. */
  fallback: string
  /** Replaces going back, for pages with their own inner step. */
  onBack?: () => void
  children?: ReactNode
}) {
  const goBack = useGoBack(fallback)
  return (
    <header className="screen-header">
      <button className="back-button" aria-label="Back" onClick={onBack ?? goBack}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.500 8 12l6.500 6.500" /></svg>
      </button>
      <h1>{title}</h1>
      <div className="screen-header-action">{children}</div>
    </header>
  )
}
