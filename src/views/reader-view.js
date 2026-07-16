import { getBook, updateBook } from '../stores/bookshelf-store.js'
import { getAnnotations, loadAnnotations, addAnnotation, removeAnnotation, updateAnnotation } from '../stores/annotation-store.js'
import { navigate } from '../router.js'
import { toast } from '../app.js'

export async function renderReader(bookId) {
  const book = await getBook(bookId)
  if (!book) {
    navigate('bookshelf')
    return
  }

  await loadAnnotations(bookId)

  const container = document.createElement('div')
  container.className = 'reader-view'
  container.innerHTML = `
    <div class="reader-toolbar">
      <button class="btn btn-secondary" id="btn-back">← 返回</button>
      <div class="book-info">
        <span class="title">${escapeHtml(book.title)}</span>
        <span class="author">${escapeHtml(book.author || '')}</span>
      </div>
      <div class="tools">
        <button id="tool-highlight" title="高亮">🖍️ 高亮</button>
        <button id="tool-underline" title="下划线">_ 下划线</button>
        <button id="tool-note" title="笔记">📝 笔记</button>
        <button id="tool-search" title="搜索">🔍 搜索</button>
        <button id="tool-toc" title="目录">📑 目录</button>
      </div>
    </div>
    <div class="reader-container">
      <div class="reader-frame" id="reader-frame"></div>
      <div class="reader-sidebar" id="reader-sidebar">
        <div class="sidebar-tabs">
          <button data-tab="annotations" class="active">标注</button>
          <button data-tab="toc">目录</button>
          <button data-tab="bookmarks">书签</button>
        </div>
        <div class="sidebar-content" id="sidebar-content">
          <p style="color:var(--text-muted);font-size:13px;padding:12px">打开图书后显示标注</p>
        </div>
      </div>
    </div>
    <div class="reader-footer">
      <span id="page-info">-- / --</span>
      <input type="range" id="progress-slider" min="0" max="100" value="0" />
      <span id="progress-pct">0%</span>
    </div>
  `

  // Back button
  container.querySelector('#btn-back').onclick = () => navigate('bookshelf')

  // Sidebar tabs
  container.querySelectorAll('[data-tab]').forEach(btn => {
    btn.onclick = () => {
      container.querySelectorAll('[data-tab]').forEach(b => b.classList.remove('active'))
      btn.classList.add('active')
      renderSidebar(btn.dataset.tab, bookId, container)
    }
  })

  // Load book into reader frame
  const frame = container.querySelector('#reader-frame')
  await loadBookIntoFrame(book, frame, container, bookId)

  // Annotation tools
  setupAnnotationTools(container, bookId)

  // Progress slider
  const slider = container.querySelector('#progress-slider')
  slider.oninput = () => {
    const pct = container.querySelector('#progress-pct')
    pct.textContent = slider.value + '%'
  }

  // Render initial sidebar
  renderSidebar('annotations', bookId, container)

  return () => {
    // Cleanup if needed
  }
}

async function loadBookIntoFrame(book, frame, container, bookId) {
  // Check if foliate-view is registered
  if (!customElements.get('foliate-view')) {
    // Load Foliate-js
    try {
      await import('/foliate-js/view.js')
    } catch (e) {
      frame.innerHTML = `<div class="empty-state">
        <div class="icon">⚠️</div>
        <h2>Foliate-js 未加载</h2>
        <p>请确保 foliate-js 子模块已初始化</p>
        <button class="btn btn-primary" id="btn-retry">重试</button>
      </div>`
      return
    }
  }

  const view = document.createElement('foliate-view')
  view.style.width = '100%'
  view.style.height = '100%'
  frame.innerHTML = ''
  frame.appendChild(view)

  try {
    // Open the book file
    const bookData = await getBook(bookId)
    if (!bookData || !bookData.file) {
      frame.innerHTML = `<div class="empty-state"><div class="icon">❌</div><h2>无法打开图书</h2><p>文件数据丢失</p></div>`
      return
    }
    await view.open(bookData.file)

    // Restore position if exists
    if (bookData.progress?.cfi) {
      try {
        await view.goTo(bookData.progress.cfi)
      } catch (e) {
        // ignore CFI restore errors
      }
    }

    // Get metadata
    let title = bookData.title
    let author = ''
    try {
      if (view.book?.metadata) {
        title = view.book.metadata.title || title
        author = view.book.metadata.creator || view.book.metadata.author || ''
      }
    } catch (e) {}

    // Update title
    const titleEl = container.querySelector('.book-info .title')
    const authorEl = container.querySelector('.book-info .author')
    if (titleEl) titleEl.textContent = title
    if (authorEl) authorEl.textContent = author

    // Save metadata
    await updateBook(bookId, { title, author })

    // Track progress
    setupProgressTracking(view, container, bookId)

    // Reload saved annotations
    await reloadAnnotations(view, container, bookId)

    // Setup annotation event
    setupAnnotationSelection(view, container, bookId)

    // Setup TOC
    setupTOC(view, container)

  } catch (e) {
    console.error('Failed to open book:', e)
    frame.innerHTML = `<div class="empty-state">
      <div class="icon">❌</div>
      <h2>无法打开图书</h2>
      <p>${escapeHtml(e.message)}</p>
    </div>`
  }
}

function setupProgressTracking(view, container, bookId) {
  const slider = container.querySelector('#progress-slider')
  const pctEl = container.querySelector('#progress-pct')
  const infoEl = container.querySelector('#page-info')

  // Debounced save
  let saveTimer
  const saveProgress = async () => {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(async () => {
      try {
        const section = view.renderer?.getContents()?.[0]
        const cfi = section ? view.getCFI?.(section.index) : null
        const pct = view.getProgress?.() ?? 0
        // Try to get TOC label
        let label = ''
        try {
          const progress = view.progress
          if (progress) {
            const tocProgress = progress.getProgress?.(section?.index)
            if (tocProgress) label = tocProgress.label
          }
        } catch (e) {}

        await updateBook(bookId, {
          progress: { cfi, percentage: Math.round(pct * 100), sectionIndex: section?.index, label },
          lastReadAt: Date.now(),
        })
      } catch (e) {}
    }, 1000)
  }

  view.addEventListener('relocate', (e) => {
    const detail = e.detail || {}
    const pct = detail.percent ?? view.getProgress?.() ?? 0
    const displayed = Math.round(pct * 100)
    slider.value = displayed
    pctEl.textContent = displayed + '%'
    infoEl.textContent = `${displayed}%`
    saveProgress()
  })
}

async function reloadAnnotations(view, container, bookId) {
  const annotations = getAnnotations(bookId)
  // Clear existing overlays
  try {
    view.clearSearch?.()
  } catch (e) {}

  for (const ann of annotations) {
    if (ann.type === 'highlight' || ann.type === 'underline') {
      try {
        const color = ann.color || '#ffeb3b'
        const draw = ann.type === 'highlight' ? 'highlight' : 'underline'
        view.addAnnotation({
          value: ann.cfi,
          draw,
          drawOptions: { color },
        })
      } catch (e) {
        // skip invalid annotations
      }
    }
  }
}

function setupAnnotationSelection(view, container, bookId) {
  document.addEventListener('mouseup', async () => {
    const selection = window.getSelection()
    if (!selection || selection.isCollapsed) return

    // Check if selection is within the reader frame
    const readerFrame = container.querySelector('#reader-frame')
    if (!readerFrame || !readerFrame.contains(selection.anchorNode)) return

    const text = selection.toString().trim()
    if (!text || text.length < 2) return

    // Get CFI from the view
    let cfi = null
    try {
      if (view.getCFI && view.renderer) {
        const range = selection.getRangeAt(0)
        cfi = view.getCFI?.(view.renderer?.getContents()?.[0]?.index, range)
      }
    } catch (e) {}

    if (!cfi) return

    // Show mini toolbar
    showAnnotationToolbar(container, selection, async (type) => {
      const ann = await addAnnotation({
        bookId,
        type,
        cfi: cfi.toString ? cfi.toString() : cfi,
        text: text.substring(0, 500),
        color: type === 'highlight' ? '#ffeb3b' : '#4a6cf7',
        note: '',
      })

      // Apply to view
      try {
        const draw = type === 'highlight' ? 'highlight' : 'underline'
        view.addAnnotation({
          value: cfi.toString ? cfi.toString() : cfi,
          draw,
          drawOptions: { color: type === 'highlight' ? '#ffeb3b' : '#4a6cf7' },
        })
      } catch (e) {}

      selection.removeAllRanges()
      renderSidebar('annotations', bookId, container)
      toast('已添加' + (type === 'highlight' ? '高亮' : '下划线'))
    })
  })
}

function showAnnotationToolbar(container, selection, callback) {
  // Remove existing toolbar
  const existing = container.querySelector('.annotation-toolbar')
  if (existing) existing.remove()

  const range = selection.getRangeAt(0)
  const rect = range.getBoundingClientRect()
  const frameRect = container.querySelector('#reader-frame').getBoundingClientRect()

  const toolbar = document.createElement('div')
  toolbar.className = 'annotation-toolbar'
  toolbar.style.cssText = `
    position: fixed;
    top: ${rect.top - 44}px;
    left: ${rect.left + rect.width / 2}px;
    transform: translateX(-50%);
    background: var(--text-primary);
    border-radius: 8px;
    padding: 6px;
    display: flex;
    gap: 4px;
    z-index: 200;
    box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  `
  toolbar.innerHTML = `
    <button class="toolbar-btn" data-type="highlight" style="background:#ffeb3b;width:28px;height:28px;border-radius:4px;border:2px solid transparent"></button>
    <button class="toolbar-btn" data-type="underline" style="background:#4a6cf7;width:28px;height:28px;border-radius:4px;border:2px solid transparent"></button>
    <button class="toolbar-btn" data-type="note" style="background:#fff;width:28px;height:28px;border-radius:4px;border:2px solid #ddd;display:flex;align-items:center;justify-content:center;font-size:16px">📝</button>
  `

  toolbar.querySelectorAll('.toolbar-btn').forEach(btn => {
    btn.onmousedown = (e) => {
      e.preventDefault()
      toolbar.remove()
      callback(btn.dataset.type)
    }
  })

  document.body.appendChild(toolbar)

  // Auto-remove on click outside
  setTimeout(() => {
    document.addEventListener('mousedown', () => toolbar.remove(), { once: true })
  }, 100)
}

function setupTOC(view, container) {
  // TOC is rendered when the tab is clicked
  window.__folioView = view
}

function renderSidebar(tab, bookId, container) {
  const content = container.querySelector('#sidebar-content')
  if (!content) return

  if (tab === 'annotations') {
    renderAnnotationsTab(bookId, container, content)
  } else if (tab === 'toc') {
    renderTOCTab(content)
  } else if (tab === 'bookmarks') {
    content.innerHTML = `<p style="color:var(--text-muted);font-size:13px;padding:12px">书签功能开发中</p>`
  }
}

function renderAnnotationsTab(bookId, container, content) {
  const annotations = getAnnotations(bookId)
  const view = window.__folioView

  if (annotations.length === 0) {
    content.innerHTML = `<p style="color:var(--text-muted);font-size:13px;padding:12px">选择文本后添加标注</p>`
    return
  }

  content.innerHTML = `<div style="padding:12px">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
      <span style="font-size:13px;font-weight:600">${annotations.length} 条标注</span>
      <button class="btn btn-secondary" id="export-annotations" style="font-size:12px;padding:4px 8px">导出</button>
    </div>
  </div>`

  const list = document.createElement('div')
  list.style.padding = '0 12px 12px'

  for (const ann of annotations) {
    const item = document.createElement('div')
    item.className = 'annotation-item'
    const typeLabel = { highlight: '高亮', underline: '下划线', note: '笔记' }[ann.type] || ann.type
    const colorStyle = ann.type === 'highlight' ? `background:${ann.color || '#ffeb3b'}33;border-left:3px solid ${ann.color || '#ffeb3b'}` : `border-left:3px solid ${ann.color || '#4a6cf7'}`

    item.style.cssText = colorStyle
    item.innerHTML = `
      <div class="type-badge">${typeLabel}</div>
      <div class="text">${escapeHtml(ann.text?.substring(0, 120))}</div>
      ${ann.note ? `<div class="note">${escapeHtml(ann.note)}</div>` : ''}
      <div class="meta">
        <span>${new Date(ann.createdAt).toLocaleDateString()}</span>
        <div class="actions">
          ${ann.type === 'note' ? '' : `<button data-action="add-note" data-id="${ann.id}" style="font-size:11px;color:var(--accent)">笔记</button>`}
          <button data-action="delete" data-id="${ann.id}" style="font-size:11px;color:var(--danger)">删除</button>
        </div>
      </div>
    `
    list.appendChild(item)
  }
  content.appendChild(list)

  // Action handlers
  content.querySelectorAll('[data-action="delete"]').forEach(btn => {
    btn.onclick = async () => {
      const id = btn.dataset.id
      await removeAnnotation(id)
      // Remove from overlay
      try {
        view?.deleteAnnotation?.({ value: getAnnotations(bookId).find(a => a.id === id)?.cfi })
      } catch (e) {}
      renderSidebar('annotations', bookId, container)
      toast('标注已删除')
    }
  })

  content.querySelectorAll('[data-action="add-note"]').forEach(btn => {
    btn.onclick = async () => {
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

  // Export
  const exportBtn = content.querySelector('#export-annotations')
  if (exportBtn) {
    exportBtn.onclick = () => {
      const json = JSON.stringify(annotations, null, 2)
      const blob = new Blob([json], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `annotations-${bookId}.json`
      a.click()
      URL.revokeObjectURL(url)
      toast('标注已导出')
    }
  }
}

function renderTOCTab(content) {
  const view = window.__folioView
  if (!view || !view.book) {
    content.innerHTML = `<p style="color:var(--text-muted);font-size:13px;padding:12px">暂无目录</p>`
    return
  }

  const toc = view.book.toc || []
  if (toc.length === 0) {
    content.innerHTML = `<p style="color:var(--text-muted);font-size:13px;padding:12px">本书无目录</p>`
    return
  }

  const list = document.createElement('div')
  list.style.padding = '8px 0'

  function renderTOCItems(items, depth = 0) {
    for (const item of items) {
      const el = document.createElement('div')
      el.style.cssText = `
        padding: 8px 12px 8px ${16 + depth * 16}px;
        cursor: pointer;
        font-size: 13px;
        border-radius: 4px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      `
      el.textContent = item.label
      el.onmouseenter = () => el.style.background = 'var(--bg-tertiary)'
      el.onmouseleave = () => el.style.background = ''
      el.onclick = async () => {
        try {
          const sectionIndex = view.book.sections?.findIndex(s => s.id === item.id)
          if (sectionIndex >= 0) {
            await view.goTo(sectionIndex)
          } else if (item.href) {
            const [path, hash] = item.href.split('#')
            const resolved = view.book.resolveHref?.(item.href)
            if (resolved) {
              await view.goTo(resolved.index)
            }
          }
        } catch (e) {
          // ignore
        }
      }
      list.appendChild(el)
      if (item.subitems) renderTOCItems(item.subitems, depth + 1)
    }
  }

  renderTOCItems(toc)
  content.innerHTML = ''
  content.appendChild(list)
}

function escapeHtml(str) {
  if (!str) return ''
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}
