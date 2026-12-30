import { otherMeanings } from '../lib/meanings'
import type { Note } from '../types'

/** The meanings other decks give this word, under its own. */
export function AlsoMeans({ note }: { note: Note }) {
  const others = otherMeanings(note)
  return others.length > 0 ? <p className="muted also-means">Also: {others.join('; ')}</p> : null
}
