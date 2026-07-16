import { getAll, get, put, del, getByIndex } from '../services/db.js'

let currentBooks = []
let listeners = []

function notify() {
  for (const fn of listeners) fn(currentBooks)
}

export function subscribe(fn) {
  listeners.push(fn)
  return () => { listeners = listeners.filter(l => l !== fn) }
}

export async function loadBooks() {
  currentBooks = await getAll('books')
  currentBooks.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
  notify()
  return currentBooks
}

export function getBooks() {
  return currentBooks
}

export async function addBook(file) {
  const coverBlob = null // We'll generate cover from foliate-js later
  const book = {
    id: crypto.randomUUID(),
    title: file.name.replace(/\.[^.]+$/, ''),
    author: '',
    cover: null,
    format: file.name.split('.').pop().toLowerCase(),
    fileName: file.name,
    file: file,
    source: 'local',
    sourcePath: '',
    addedAt: Date.now(),
    lastReadAt: null,
    progress: null,
  }
  await put('books', book)
  currentBooks.unshift(book)
  notify()
  return book
}

export async function removeBook(id) {
  await del('books', id)
  currentBooks = currentBooks.filter(b => b.id !== id)
  notify()
}

export async function updateBook(id, updates) {
  const book = await get('books', id)
  if (!book) return null
  Object.assign(book, updates)
  await put('books', book)
  const idx = currentBooks.findIndex(b => b.id === id)
  if (idx >= 0) currentBooks[idx] = book
  notify()
  return book
}

export async function getBook(id) {
  return get('books', id)
}

// Bookshelf collections
export async function getBookshelves() {
  return getAll('bookshelves')
}

export async function createBookshelf(name, description = '') {
  const shelf = {
    id: crypto.randomUUID(),
    name,
    description,
    bookIds: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
  await put('bookshelves', shelf)
  return shelf
}

export async function updateBookshelf(id, updates) {
  const shelf = await get('bookshelves', id)
  if (!shelf) return null
  Object.assign(shelf, updates, { updatedAt: Date.now() })
  await put('bookshelves', shelf)
  return shelf
}

export async function deleteBookshelf(id) {
  await del('bookshelves', id)
}
