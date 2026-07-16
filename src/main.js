import { route, navigate, handleRoute } from './router.js'
import { renderApp, showContent } from './app.js'
import { renderHome } from './views/home-view.js'
import { renderReader } from './views/reader-view.js'
import { renderSettings } from './views/settings-view.js'

// Register routes
route('bookshelf', async () => {
  const el = document.createElement('div')
  el.appendChild(await renderHome())
  const contentEl = renderApp(el)
  // Update nav active state
  document.querySelector('[data-nav="bookshelf"]')?.classList.add('active')
  document.querySelector('[data-nav="annotations-all"]')?.classList.remove('active')
  document.querySelector('[data-nav="settings"]')?.classList.remove('active')
})

route('annotations-all', async () => {
  const el = document.createElement('div')
  el.innerHTML = `<div class="empty-state"><div class="icon">🏷️</div><h2>全局标注管理</h2><p>功能开发中 — 将支持跨图书检索和浏览全部标注</p></div>`
  renderApp(el)
  document.querySelector('[data-nav="bookshelf"]')?.classList.remove('active')
  document.querySelector('[data-nav="annotations-all"]')?.classList.add('active')
  document.querySelector('[data-nav="settings"]')?.classList.remove('active')
})

route('settings', async () => {
  const el = document.createElement('div')
  el.appendChild(await renderSettings())
  renderApp(el)
  document.querySelector('[data-nav="bookshelf"]')?.classList.remove('active')
  document.querySelector('[data-nav="annotations-all"]')?.classList.remove('active')
  document.querySelector('[data-nav="settings"]')?.classList.add('active')
})

route('reader/:id', async (params) => {
  const el = document.createElement('div')
  el.appendChild(await renderReader(params.id))
  renderApp(el)
  // Hide nav for reader
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.remove('active'))
})

// Initialize
handleRoute()
