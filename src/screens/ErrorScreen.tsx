/** Shown for an unknown address, or if a page could not load. A full reload gives the app a clean start. */
export function ErrorScreen() {
  return (
    <main className="screen stack">
      <h1>This page didn’t open</h1>
      <p className="muted">Go back to Home and try again.</p>
      <a className="btn primary" href="/">Go to Home</a>
    </main>
  )
}
