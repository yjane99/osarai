import type { StudyList } from '../types'
import { db } from './db'
import { uid } from './ids'

const WEAK_LIST: StudyList = { id: 'list_weak', name: 'Weak items', noteIds: [] }

/** Every saved list, with "Weak items" always offered even before it has been used. */
export async function listChoices(): Promise<StudyList[]> {
  const lists = await db.lists.toArray()
  return lists.some((list) => list.id === WEAK_LIST.id) ? lists : [WEAK_LIST, ...lists]
}

export async function addToList(list: StudyList, noteIds: string[]): Promise<void> {
  await db.transaction('rw', db.lists, async () => {
    const current = (await db.lists.get(list.id)) ?? list
    await db.lists.put({ ...current, noteIds: [...new Set([...current.noteIds, ...noteIds])] })
  })
}

export async function createList(name: string, noteIds: string[]): Promise<StudyList> {
  const list: StudyList = { id: uid('list'), name, noteIds: [...new Set(noteIds)] }
  await db.lists.put(list)
  return list
}
