// Simple SPA router
const routes = new Map()
let currentCleanup = null

export function route(path, handler) {
  routes.set(path, handler)
}

export function navigate(path, state = {}) {
  history.pushState(state, '', '#' + path)
  handleRoute()
}

export function handleRoute() {
  const hash = location.hash.slice(1) || 'bookshelf'
  if (currentCleanup && typeof currentCleanup === 'function') {
    currentCleanup()
    currentCleanup = null
  }
  for (const [pattern, handler] of routes) {
    const match = matchRoute(pattern, hash)
    if (match) {
      const result = handler(match.params)
      if (result && typeof result.then === 'function') {
        result.then(cleanup => { currentCleanup = cleanup })
      } else if (typeof result === 'function') {
        currentCleanup = result
      }
      return
    }
  }
}

function matchRoute(pattern, hash) {
  const patternParts = pattern.split('/')
  const hashParts = hash.split('/')
  if (patternParts.length !== hashParts.length) return null
  const params = {}
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i].startsWith(':')) {
      params[patternParts[i].slice(1)] = decodeURIComponent(hashParts[i])
    } else if (patternParts[i] !== hashParts[i]) {
      return null
    }
  }
  return { params }
}

window.addEventListener('popstate', handleRoute)
