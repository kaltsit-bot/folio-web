// WebDAV client service
import { getSetting, setSetting } from './db.js'

const SETTING_URL = 'webdav_url'
const SETTING_USER = 'webdav_user'
const SETTING_PASS = 'webdav_pass'

export async function getWebDAVConfig() {
  const url = await getSetting(SETTING_URL)
  const username = await getSetting(SETTING_USER)
  const password = await getSetting(SETTING_PASS)
  if (!url) return null
  return { url, username, password }
}

export async function saveWebDAVConfig(config) {
  await setSetting(SETTING_URL, config.url)
  await setSetting(SETTING_USER, config.username)
  await setSetting(SETTING_PASS, config.password)
}

// Basic auth header
function authHeader(username, password) {
  return 'Basic ' + btoa(`${username}:${password}`)
}

async function request(config, path, options = {}) {
  const url = config.url.replace(/\/+$/, '') + '/' + path.replace(/^\//, '')
  const headers = {
    Authorization: authHeader(config.username, config.password),
    ...options.headers,
  }
  const res = await fetch(url, { ...options, headers })
  if (!res.ok && res.status !== 404) {
    throw new Error(`WebDAV error: ${res.status} ${res.statusText}`)
  }
  return res
}

export async function testConnection(config) {
  try {
    const res = await request(config, '', { method: 'PROPFIND' })
    return res.ok
  } catch (e) {
    return false
  }
}

export async function listFiles(config, path = '') {
  const res = await request(config, path, { method: 'PROPFIND' })
  if (!res.ok) return []
  const text = await res.text()
  const parser = new DOMParser()
  const xml = parser.parseFromString(text, 'application/xml')
  const responses = xml.querySelectorAll('d\\:response, response')
  const files = []
  for (const resp of responses) {
    const href = resp.querySelector('d\\:href, href')?.textContent || ''
    const isDir = resp.querySelector('d\\:collection, collection')
    if (href === path || href === path + '/') continue
    files.push({
      path: href,
      name: decodeURIComponent(href.split('/').filter(Boolean).pop() || ''),
      isDirectory: !!isDir,
    })
  }
  return files
}

export async function uploadFile(config, localFile, remotePath) {
  const res = await request(config, remotePath, {
    method: 'PUT',
    body: localFile,
    headers: { 'Content-Type': 'application/octet-stream' },
  })
  return res.ok
}

export async function downloadFile(config, remotePath) {
  const res = await request(config, remotePath)
  if (!res.ok) return null
  return await res.blob()
}

export async function deleteFile(config, remotePath) {
  const res = await request(config, remotePath, { method: 'DELETE' })
  return res.ok
}

export async function createDirectory(config, path) {
  const res = await request(config, path, { method: 'MKCOL' })
  return res.ok || res.status === 405 // 405 = already exists
}

export async function syncBookFromWebDAV(config, remotePath) {
  const blob = await downloadFile(config, remotePath)
  if (!blob) return null
  const name = remotePath.split('/').filter(Boolean).pop() || 'unknown'
  const file = new File([blob], name)
  return file
}

export async function syncAnnotations(config, bookId, annotations) {
  const path = `annotations/${bookId}.json`
  const blob = new Blob([JSON.stringify(annotations, null, 2)], { type: 'application/json' })
  return uploadFile(config, blob, path)
}

export async function fetchRemoteAnnotations(config, bookId) {
  const path = `annotations/${bookId}.json`
  const res = await request(config, path)
  if (!res.ok) return null
  return await res.json()
}
