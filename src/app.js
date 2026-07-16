import { navigate, handleRoute } from './router.js'

/**
 * Render the app shell and inject content into #app-content.
 */
export function renderApp(contentEl) {
  const app = document.getElementById('app')
  if (!app) return

  app.innerHTML = `
    <div class="app-shell">
      <header class="app-header">
        <div class="app-logo">📖 Folio</div>
        <nav class="app-nav">
          <button data-nav="bookshelf">📚 书架</button>
          <button data-nav="annotations-all">🏷️ 标注</button>
          <button data-nav="settings">⚙️ 设置</button>
        </nav>
        <div style="flex:1"></div>
      </header>
      <main class="main-content" id="app-content"></main>
    </div>
  `

  app.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      app.querySelectorAll('[data-nav]').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      navigate(btn.dataset.nav)
    })
  })

  const target = document.getElementById('app-content')
  target.innerHTML = ''
  target.appendChild(contentEl)
}

export function updateNav(active = 'bookshelf') {
  document.querySelectorAll('[data-nav]').forEach(b => {
    b.classList.toggle('active', b.dataset.nav === active)
  })
}

// Toast container singleton
let __toastContainer = null
function ensureToastContainer() {
  if (!__toastContainer) {
    __toastContainer = document.createElement('div')
    __toastContainer.className = 'toast-container'
    document.body.appendChild(__toastContainer)
  }
  return __toastContainer
}

export function toast(message, duration = 3000) {
  const container = ensureToastContainer()
  const el = document.createElement('div')
  el.className = 'toast'
  el.textContent = message
  container.appendChild(el)
  setTimeout(() => {
    el.style.opacity = '0'
    el.style.transition = 'opacity 0.3s'
    setTimeout(() => el.remove(), 300)
  }, duration)
}

export function showDialog({ title, content, confirmText = '确定', cancelText = '取消', onConfirm }) {
  const overlay = document.createElement('div')
  overlay.className = 'dialog-overlay'
  overlay.innerHTML = `
    <div class="dialog-box">
      <h3>${title}</h3>
      <div>${content}</div>
      <div class="dialog-actions">
        <button class="btn btn-secondary" data-cancel>${cancelText}</button>
        <button class="btn btn-primary" data-confirm>${confirmText}</button>
      </div>
    </div>
  `
  overlay.querySelector('[data-cancel]').onclick = () => overlay.remove()
  overlay.querySelector('[data-confirm]').onclick = () => {
    onConfirm && onConfirm()
    overlay.remove()
  }
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove() }
  document.body.appendChild(overlay)
  return overlay
}
