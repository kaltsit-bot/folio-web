import { getBook, updateBook } from '../stores/bookshelf-store.js'
import { getAnnotations, loadAnnotations, addAnnotation, removeAnnotation, updateAnnotation } from '../stores/annotation-store.js'
import { navigate } from '../router.js'
import { toast } from '../app.js'

let _currentTool = null
let _currentView = null
let _currentBookId = null
let _container = null

export async function renderReader(bookId) {
  const book = await getBook(bookId)
  if (!book) { navigate('bookshelf'); return }

  _currentBookId = bookId
  _currentTool = null

  await loadAnnotations(bookId)

  _container = document.createElement('div')
  _container.className = 'reader-view'
  _container.innerHTML = `
    <div class="reader-toolbar">
      <button class="btn btn-secondary" id="btn-back">← 返回</button>
      <div class="book-info">
        <span class="title">${escapeHtml(book.title)}</span>
        <span class="author">${escapeHtml(book.author || '')}</span>
      </div>
      <div class="tools">
        <button id="tool-highlight" title="高亮" class="tool-btn">🖍️</button>
        <button id="tool-underline" title="下划线" class="tool-btn">_</button>
        <button id="tool-note" title="笔记" class="tool-btn">📝</button>
        <span class="tool-divider"></span>
        <button id="tool-search" title="搜索" class="tool-btn">🔍</button>
        <button id="tool-toc" title="目录" class="tool-btn">📑</button>
        <button id="tool-sidebar-toggle" title="侧边栏" class="tool-btn">☰</button>
      </div>
    </div>
    <div class="reader-container">
      <div class="reader-frame" id="reader-frame"></div>
      <div class="reader-sidebar" id="reader-sidebar">
        <div class="sidebar-tabs">
          <button data-tab="annotations" class="active">标注</button>
          <button data-tab="toc">目录</button>
          <button data-tab="search">搜索</button>
        </div>
        <div class="sidebar-content" id="sidebar-content">
          <p class="sidebar-hint">打开图书后显示内容</p>
        </div>
      </div>
    </div>
    <div class="reader-footer">
      <span id="page-info">-- / --</span>
      <input type="range" id="progress-slider" min="0" max="100" value="0" />
      <span id="progress-pct">0%</span>
    </div>
  `

  setupToolbar(_container, bookId)
  loadBookIntoFrame(book, _container, bookId)
  renderSidebar('annotations', bookId, _container)

  return container
}
function setupToolbar(container, bookId) {
  container.querySelector('#btn-back').onclick = () => { navigate('bookshelf'); return }

  // Tool mode buttons
  container.querySelectorAll('.tool-btn[id^="tool-"]').forEach(btn => {
    btn.onclick = () => {
      const tool = btn.id.replace('tool-', '')
      if (tool === 'search') { openSearch(container, bookId); return }
      if (tool === 'toc') { 
        container.querySelector('[data-tab="toc"]')?.click()
        return 
      }
      if (tool === 'sidebar-toggle') {
        container.querySelector('#reader-sidebar').classList.toggle('collapsed')
        container.querySelector('#reader-frame').classList.toggle('full')
        return
      }
      // Toggle annotation tool
      if (_currentTool === tool) {
        _currentTool = null
        container.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'))
        toast('标注工具已关闭')
      } else {
        _currentTool = tool
        container.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'))
        btn.classList.add('active')
        const labels = { highlight: '高亮模式', underline: '下划线模式', note: '笔记模式' }
        toast(labels[tool] || tool)
      }
    }
  })

  // Sidebar tabs
  container.querySelectorAll('[data-tab]').forEach(btn => {
    btn.onclick = () => {
      container.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      renderSidebar(btn.dataset.tab, bookId, container)
    }
  })
}

async function loadBookIntoFrame(book, container, bookId) {
  const frame = container.querySelector('#reader-frame')
  const loaderId = 'reader-loader'
  frame.innerHTML = `<div id="${loaderId}" class="reader-loader"><div class="spinner"></div><p>正在加载图书...</p></div>`

  // Check if foliate-view is registered
  if (!customElements.get('foliate-view')) {
    try {
      await import('/foliate-js/view.js')
    } catch (e) {
      frame.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h2>Foliate-js 加载失败</h2><p>${escapeHtml(e.message)}</p></div>`
      return
    }
  }

  const view = document.createElement('foliate-view')
  view.style.width = '100%'
  view.style.height = '100%'
  frame.innerHTML = ''
  frame.appendChild(view)
  _currentView = view

  try {
    const bookData = await getBook(bookId)
    if (!bookData || !bookData.file) {
      frame.innerHTML = `<div class="empty-state"><div class="icon">❌</div><h2>无法打开图书</h2><p>文件数据丢失</p></div>`
      return
    }

    await view.open(bookData.file)

    // Restore position
    if (bookData.progress?.cfi) {
      try { await view.goTo(bookData.progress.cfi) } catch (e) { /* ignore */ }
    }

    // Update progress tracking
    const slider = container.querySelector('#progress-slider')
    const pctEl = container.querySelector('#progress-pct')
    const infoEl = container.querySelector('#page-info')

    let saveTimer
    view.addEventListener('relocate', (e) => {
      const detail = e.detail || {}
      const pct = detail.percent ?? view.getProgress?.() ?? 0
      const displayed = Math.round(pct * 100)
      slider.value = displayed
      pctEl.textContent = displayed + '%'
      infoEl.textContent = displayed + '%'
      clearTimeout(saveTimer)
      saveTimer = setTimeout(async () => {
        try {
          const section = view.renderer?.getContents()?.[0]
          const cfi = section && view.getCFI ? view.getCFI(section.index) : null
          await updateBook(bookId, {
            progress: { cfi: cfi?.toString(), percentage: displayed, sectionIndex: section?.index },
            lastReadAt: Date.now(),
          })
        } catch (e) { /* ignore */ }
      }, 1000)
    })

    slider.oninput = () => { pctEl.textContent = slider.value + '%' }

    // Reload annotations
    reloadAnnotations(view, bookId)

    // Setup text selection handler
    setupSelectionHandler(container, bookId)

    // Update sidebar hint
    container.querySelector('.sidebar-hint')?.remove()

  } catch (e) {
    console.error('Failed to open book:', e)
    frame.innerHTML = `<div class="empty-state"><div class="icon">❌</div><h2>无法打开图书</h2><p>${escapeHtml(e.message)}</p></div>`
  }
}

function reloadAnnotations(view, bookId) {
  const annotations = getAnnotations(bookId)
  for (const ann of annotations) {
    if (ann.type === 'highlight' || ann.type === 'underline') {
      try {
        view.addAnnotation({
          value: ann.cfi,
          draw: ann.type,
          drawOptions: { color: ann.color || (ann.type === 'highlight' ? '#ffeb3b' : '#4a6cf7') },
        })
      } catch (e) { /* skip */ }
    }
  }
}

function setupSelectionHandler(container, bookId) {
  document.addEventListener('mouseup', async (e) => {
    const frame = container.querySelector('#reader-frame')
    if (!frame || !frame.contains(e.target)) return

    const view = _currentView
    if (!view) return

    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) return

    const text = selection.toString().trim()
    if (text.length < 2) return

    // Get CFI from view
    let cfi = null
    try {
      if (view.getCFI && view.renderer) {
        const range = selection.getRangeAt(0)
        cfi = view.getCFI(view.renderer?.getContents()?.[0]?.index, range)
      }
    } catch (e) { /* ignore */ }
    if (!cfi) return

    const cfiStr = cfi.toString ? cfi.toString() : String(cfi)

    // If tool mode is active, create annotation directly
    if (_currentTool === 'highlight' || _currentTool === 'underline') {
      const type = _currentTool
      addAnnotationLocal(type, cfiStr, text, bookId, container)
      selection.removeAllRanges()
      _currentTool = null
      container.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'))
      return
    }

    if (_currentTool === 'note') {
      const note = prompt('添加笔记：', '')
      if (note !== null) {
        addAnnotationLocal('note', cfiStr, text, bookId, container, note)
      }
      selection.removeAllRanges()
      _currentTool = null
      container.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'))
      return
    }

    // No tool mode - show floating toolbar
    showFloatingToolbar(container, selection, cfiStr, text, bookId)
  })
}

function addAnnotationLocal(type, cfi, text, bookId, container, note = '') {
  addAnnotation({
    bookId,
    type,
    cfi,
    text: text.substring(0, 500),
    color: type === 'highlight' ? '#ffeb3b' : type === 'underline' ? '#4a6cf7' : '#666',
    note,
  }).then(ann => {
    const view = _currentView
    if (view && (type === 'highlight' || type === 'underline')) {
      try {
        view.addAnnotation({
          value: cfi,
          draw: type,
          drawOptions: { color: type === 'highlight' ? '#ffeb3b' : '#4a6cf7' },
        })
      } catch (e) { /* ignore */ }
    }
    renderSidebar('annotations', bookId, container)
    toast('已添加' + ({ highlight: '高亮', underline: '下划线', note: '笔记' }[type] || ''))
  })
}

function showFloatingToolbar(container, selection, cfi, text, bookId) {
  const existing = document.querySelector('.folio-float-toolbar')
  if (existing) existing.remove()

  const range = selection.getRangeAt(0)
  const rect = range.getBoundingClientRect()

  const toolbar = document.createElement('div')
  toolbar.className = 'folio-float-toolbar'
  toolbar.style.cssText = `position:fixed;top:${Math.max(8, rect.top - 44)}px;left:${rect.left + rect.width / 2}px;transform:translateX(-50%);background:var(--text-primary);border-radius:8px;padding:5px;display:flex;gap:3px;z-index:200;box-shadow:0 4px 16px rgba(0,0,0,0.25)`

  toolbar.innerHTML = `
    <button data-action="highlight" style="background:#ffeb3b;width:28px;height:28px;border-radius:4px;border:2px solid transparent;cursor:pointer" title="高亮"></button>
    <button data-action="underline" style="background:#4a6cf7;width:28px;height:28px;border-radius:4px;border:2px solid transparent;cursor:pointer" title="下划线"></button>
    <button data-action="note" style="background:#eee;width:28px;height:28px;border-radius:4px;border:2px solid #ddd;cursor:pointer;font-size:16px;display:flex;align-items:center;justify-content:center" title="笔记">📝</button>
  `

  toolbar.querySelectorAll('[data-action]').forEach(btn => {
    btn.onmousedown = (ev) => {
      ev.preventDefault()
      toolbar.remove()
      const action = btn.dataset.action
      if (action === 'note') {
        const note = prompt('添加笔记：', '')
        if (note !== null) addAnnotationLocal(action, cfi, text, bookId, container, note)
      } else {
        addAnnotationLocal(action, cfi, text, bookId, container)
      }
      selection.removeAllRanges()
    }
  })

  document.body.appendChild(toolbar)
  setTimeout(() => document.addEventListener('mousedown', () => toolbar.remove(), { once: true }), 100)
}

function openSearch(container, bookId) {
  const sidebar = container.querySelector('#reader-sidebar')
  sidebar.classList.remove('collapsed')
  container.querySelector('#reader-frame').classList.remove('full')
  // Switch to search tab
  container.querySelector('[data-tab="search"]')?.click()

  // Focus search input after a tick
  setTimeout(() => {
    const input = container.querySelector('#search-input')
    if (input) input.focus()
  }, 100)
}

async function doSearch(container, query) {
  const view = _currentView
  if (!view || !query) return

  const resultsEl = container.querySelector('#search-results')
  resultsEl.innerHTML = '<p style="color:var(--text-muted);font-size:13px;padding:12px">搜索中...</p>'

  try {
    if (typeof view.search === 'function') {
      const results = await view.search(query)
      if (!results || results.length === 0) {
        resultsEl.innerHTML = '<p style="color:var(--text-muted);font-size:13px;padding:12px">未找到匹配结果</p>'
        return
      }

      const list = document.createElement('div')
      list.style.padding = '8px 0'
      for (let i = 0; i < Math.min(results.length, 50); i++) {
        const item = document.createElement('div')
        item.style.cssText = 'padding:8px 12px;cursor:pointer;font-size:13px;border-bottom:1px solid var(--border);border-radius:4px'
        item.innerHTML = results[i].text?.substring(0, 100) || results[i].label || `结果 ${i + 1}`
        item.onmouseenter = () => item.style.background = 'var(--bg-tertiary)'
        item.onmouseleave = () => item.style.background = ''
        item.onclick = async () => {
          try {
            if (results[i].cfi) await view.goTo(results[i].cfi)
            else if (results[i].index >= 0) await view.goTo(results[i].index)
          } catch (e) { /* ignore */ }
        }
        list.appendChild(item)
      }
      resultsEl.innerHTML = ''
      resultsEl.appendChild(list)
    } else {
      // Fallback: use foliate-js searchMatcher
      const { searchMatcher } = await import('/foliate-js/search.js')
      resultsEl.innerHTML = '<p style="color:var(--text-muted);font-size:13px;padding:12px">搜索功能不可用</p>'
    }
  } catch (e) {
    resultsEl.innerHTML = `<p style="color:var(--danger);font-size:13px;padding:12px">搜索出错: ${escapeHtml(e.message)}</p>`
  }
}

function renderSidebar(tab, bookId, container) {
  const content = container.querySelector('#sidebar-content')
  if (!content) return

  if (tab === 'annotations') renderAnnotations(bookId, container, content)
  else if (tab === 'toc') renderTOC(content)
  else if (tab === 'search') renderSearch(container, content)
}

function renderAnnotations(bookId, container, content) {
  const annotations = getAnnotations(bookId)
  const view = _currentView

  if (annotations.length === 0) {
    content.innerHTML = `<div class="sidebar-section"><p class="sidebar-hint">选择文本后添加标注</p></div>`
    return
  }

  content.innerHTML = `<div class="sidebar-section">
    <div class="sidebar-header">
      <span class="sidebar-count">${annotations.length} 条标注</span>
      <button class="btn btn-secondary btn-sm" id="export-ann-btn">导出</button>
    </div>

    <div class="annotation-filters">
      ${['全部', '高亮', '下划线', '笔记'].map(t => 
        `<button class="filter-chip active" data-filter="${t}">${t}</button>`
      ).join('')}
    </div>
  </div>`

  const list = document.createElement('div')
  list.className = 'annotation-list'

  for (const ann of annotations) {
    const item = document.createElement('div')
    item.className = 'annotation-card'
    const typeLabel = { highlight: '高亮', underline: '下划线', note: '笔记' }[ann.type] || ann.type
    const colorKey = ann.type === 'highlight' ? ann.color || '#ffeb3b' : ann.color || '#4a6cf7'

    item.style.cssText = `border-left:3px solid ${colorKey};padding:8px 12px;margin-bottom:6px;background:var(--bg-primary);border-radius:0 6px 6px 0`

    item.innerHTML = `
      <div class="ann-type" style="font-size:11px;color:${colorKey};font-weight:600;margin-bottom:2px">${typeLabel}</div>
      <div class="ann-text" style="font-size:13px;line-height:1.4;margin-bottom:4px">${escapeHtml(ann.text?.substring(0, 150))}</div>
      ${ann.note ? `<div class="ann-note" style="font-size:12px;color:var(--text-muted);background:var(--bg-tertiary);padding:4px 8px;border-radius:4px;margin:4px 0">📝 ${escapeHtml(ann.note)}</div>` : ''}
      <div class="ann-meta" style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--text-muted);margin-top:4px">
        <span>${new Date(ann.createdAt).toLocaleDateString()}</span>
        <div style="display:flex;gap:6px">
          <button data-action="edit-note" data-id="${ann.id}" title="添加笔记" style="background:none;border:none;cursor:pointer;color:var(--accent);padding:2px 4px;font-size:11px">笔记</button>
          <button data-action="go-to" data-id="${ann.id}" title="跳转" style="background:none;border:none;cursor:pointer;color:var(--accent);padding:2px 4px;font-size:11px">跳转</button>
          <button data-action="delete-ann" data-id="${ann.id}" title="删除" style="background:none;border:none;cursor:pointer;color:var(--danger);padding:2px 4px;font-size:11px">删除</button>
        </div>
      </div>
    `
    list.appendChild(item)
  }
  content.appendChild(list)

  // Action handlers
  content.querySelectorAll('[data-action="delete-ann"]').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation()
      const id = btn.dataset.id
      await removeAnnotation(id)
      removeAnnotationOverlay(id)
      renderSidebar('annotations', bookId, container)
      toast('标注已删除')
    }
  })

  content.querySelectorAll('[data-action="edit-note"]').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation()
      const id = btn.dataset.id
      const ann = getAnnotations(bookId).find(a => a.id === id)
      if (!ann) return
      const note = prompt('添加笔记：', ann.note || '')
      if (note !== null) {
        await updateAnnotation(id, { note })
        renderSidebar('annotations', bookId, container)
      }
    }
  })

  content.querySelectorAll('[data-action="go-to"]').forEach(btn => {
    btn.onclick = async (e) => {
      e.stopPropagation()
      const id = btn.dataset.id
      const ann = getAnnotations(bookId).find(a => a.id === id)
      if (ann?.cfi && _currentView) {
        try { await _currentView.goTo(ann.cfi) } catch (e) { /* ignore */ }
      }
    }
  })

  const exportBtn = content.querySelector('#export-ann-btn')
  if (exportBtn) {
    exportBtn.onclick = () => {
      const json = JSON.stringify(annotations, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = `annotations-${bookId}.json`
      a.click(); URL.revokeObjectURL(url)
      toast('标注已导出')
    }
  }
}

function removeAnnotationOverlay(annId) {
  // Find and remove annotation from the view overlay
  // foliate-js handles this when we call deleteAnnotation
  const view = _currentView
  if (!view || typeof view.deleteAnnotation !== 'function') return
  const annotations = getAnnotations(_currentBookId)
  const ann = annotations.find(a => a.id !== annId)
  // Clean approach: reload all annotations
  try { view.clearSearch?.() } catch (e) {}
  reloadAnnotations(view, _currentBookId)
}

function renderTOC(content) {
  const view = _currentView
  if (!view?.book?.toc || view.book.toc.length === 0) {
    content.innerHTML = `<div class="sidebar-section"><p class="sidebar-hint">暂无目录</p></div>`
    return
  }

  const list = document.createElement('div')
  list.className = 'toc-list'

  function renderItems(items, depth = 0) {
    for (const item of items) {
      const el = document.createElement('div')
      el.className = 'toc-item'
      el.style.paddingLeft = `${16 + depth * 16}px`
      el.textContent = item.label
      el.onclick = async () => {
        try {
          if (item.href && view.book.resolveHref) {
            const resolved = view.book.resolveHref(item.href)
            if (resolved) await view.goTo(resolved.index)
          } else if (item.id) {
            const idx = view.book.sections?.findIndex(s => s.id === item.id)
            if (idx >= 0) await view.goTo(idx)
          }
        } catch (e) { /* ignore */ }
      }
      list.appendChild(el)
      if (item.subitems) renderItems(item.subitems, depth + 1)
    }
  }

  renderItems(view.book.toc)
  content.innerHTML = `<div class="sidebar-section"></div>`
  content.querySelector('.sidebar-section').appendChild(list)
}

function renderSearch(container, content) {
  content.innerHTML = `
    <div class="sidebar-section">
      <div style="display:flex;gap:8px;margin-bottom:12px">
        <input type="text" id="search-input" placeholder="搜索图书内容..." style="flex:1;border:1px solid var(--border);border-radius:6px;padding:8px 12px;font-size:13px;outline:none" />
        <button id="search-btn" class="btn btn-primary" style="padding:8px">🔍</button>
      </div>
      <div id="search-results">
        <p class="sidebar-hint">输入关键词搜索</p>
      </div>
    </div>
  `

  container.querySelector('#search-btn').onclick = () => {
    const query = container.querySelector('#search-input').value.trim()
    if (query) doSearch(container, query)
  }

  container.querySelector('#search-input').onkeydown = (e) => {
    if (e.key === 'Enter') {
      const query = e.target.value.trim()
      if (query) doSearch(container, query)
    }
  }
}

function escapeHtml(str) {
  if (!str) return ''
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}
