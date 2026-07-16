import "./styles/global.css"
import { route, navigate, handleRoute } from './router.js'
import { renderApp, updateNav } from './app.js'
import { renderHome } from './views/home-view.js'
import { renderReader } from './views/reader-view.js'
import { renderSettings } from './views/settings-view.js'

route('bookshelf', async () => {
  const contentEl = await renderHome()
  renderApp(contentEl)
  updateNav('bookshelf')
})

route('annotations-all', async () => {
  const el = document.createElement('div')
  el.innerHTML = `<div class="empty-state"><div class="icon">🏷️</div><h2>全局标注管理</h2><p>功能开发中 — 将支持跨图书检索和浏览全部标注</p></div>`
  renderApp(el)
  updateNav('annotations-all')
})

route('settings', async () => {
  const contentEl = await renderSettings()
  renderApp(contentEl)
  updateNav('settings')
})

route('reader/:id', async (params) => {
  const contentEl = await renderReader(params.id)
  renderApp(contentEl)
  // Reader pages don't need nav highlighting
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.remove('active'))
})

// Initialize
handleRoute()
