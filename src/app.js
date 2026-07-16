import { navigate } from './router.js'

export function renderApp(content) {
  const app = document.getElementById('app')
  app.innerHTML = `
    <div class="app-shell">
      <header class="app-header">
        <div class="logo">📖 Folio</div>
        <nav class="app-nav">
          <button data-nav="bookshelf" class="active">📚 书架</button>
          <button data-nav="annotations-all">🏷️ 标注</button>
          <button data-nav="settings">⚙️ 设置</button>
        </nav>
        <div style="flex:1"></div>
      </header>
      <main class="app-content" id="app-content"></main>
    </div>
  `

  // Navigation
  app.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => {
      app.querySelectorAll('[data-nav]').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      navigate(btn.dataset.nav)
    })
  })

  const contentEl = app.querySelector('#app-content')
  contentEl.innerHTML = ''
  contentEl.appendChild(content)

  return contentEl
}

export function showContent(el) {
  const contentEl = document.getElementById('app-content')
  if (contentEl) {
    contentEl.innerHTML = ''
    contentEl.appendChild(el)
  }
}

export function toast(message, duration = 3000) {
  const el = document.createElement('div')
  el.className = 'toast'
  el.textContent = message
  document.body.appendChild(el)
  setTimeout(() => el.remove(), duration)
}

export function showDialog({ title, content, confirmText = '确定', cancelText = '取消', onConfirm }) {
  const overlay = document.createElement('div')
  overlay.className = 'dialog-overlay'
  overlay.innerHTML = `
    <div class="dialog">
      <h2>${title}</h2>
      <div class="dialog-body">${content}</div>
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
