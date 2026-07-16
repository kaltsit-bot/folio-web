import { getAll, get, put, del, getByIndex } from '../services/db.js'

let annotationsByBook = new Map()
let listeners = []

function notify() {
  for (const fn of listeners) fn()
}

export function subscribe(fn) {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}

export async function loadAnnotations(bookId) {
  const all = await getByIndex('annotations', 'bookId', bookId)
  all.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
  annotationsByBook.set(bookId, all)
  return all
}

export function getAnnotations(bookId) {
  return annotationsByBook.get(bookId) || []
}

export async function addAnnotation(annotation) {
  const a = {
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...annotation,
  }
  await put('annotations', a)
  const list = annotationsByBook.get(a.bookId)
  if (list) {
    list.push(a)
    notify()
  }
  return a
}

export async function updateAnnotation(id, updates) {
  const a = await get('annotations', id)
  if (!a) return null
  Object.assign(a, updates, { updatedAt: Date.now() })
  await put('annotations', a)
  const list = annotationsByBook.get(a.bookId)
  if (list) {
    const idx = list.findIndex(x => x.id === id)
    if (idx >= 0) list[idx] = a
  }
  notify()
  return a
}

export async function removeAnnotation(id) {
  const a = await get('annotations', id)
  if (!a) return
  await del('annotations', id)
  const list = annotationsByBook.get(a.bookId)
  if (list) {
    const idx = list.findIndex(x => x.id === id)
    if (idx >= 0) list.splice(idx, 1)
  }
  notify()
}

export async function getAllAnnotations() {
  return getAll('annotations')
}
