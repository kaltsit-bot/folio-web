import { getBooks, loadBooks, addBook, removeBook, updateBook } from '../stores/bookshelf-store.js'
import { navigate } from '../router.js'
import { showDialog, toast } from '../app.js'

export async function renderHome() {
  const container = document.createElement('div')
  container.className = 'home-view'

  await loadBooks()
  render(container)
  return () => {} // cleanup
}

function render(container) {
  const books = getBooks()

  container.innerHTML = `
    <div class="bookshelf-header">
      <h1>我的书架</h1>
      <div class="bookshelf-actions">
        <button class="btn btn-primary" id="btn-add-book">📂 添加图书</button>
        <input type="file" id="file-input" class="file-input-hidden" accept=".epub,.mobi,.azw3,.fb2,.cbz,.pdf" multiple />
      </div>
    </div>
    <div id="book-grid-container"></div>
  `

  const gridContainer = container.querySelector('#book-grid-container')

  if (books.length === 0) {
    gridContainer.innerHTML = `
      <div class="empty-state">
        <div class="icon">📚</div>
        <h2>书架为空</h2>
        <p>点击"添加图书"按钮导入你的电子书</p>
      </div>
    `
  } else {
    gridContainer.innerHTML = '<div class="book-grid" id="book-grid"></div>'
    const grid = gridContainer.querySelector('#book-grid')
    for (const book of books) {
      grid.appendChild(createBookCard(book))
    }
  }

  // File input handler
  const fileInput = container.querySelector('#file-input')
  const addBtn = container.querySelector('#btn-add-book')
  addBtn.onclick = () => fileInput.click()
  fileInput.onchange = async () => {
    for (const file of fileInput.files) {
      await addBook(file)
    }
    fileInput.value = ''
    render(container) // re-render
    toast(`已添加 ${fileInput.files.length} 本书`)
  }
}

function createBookCard(book) {
  const card = document.createElement('div')
  card.className = 'book-card'
  card.onclick = () => navigate(`reader/${book.id}`)

  const progressPercent = book.progress?.percentage || 0
  const coverHtml = book.cover
    ? `<img src="${book.cover}" alt="${book.title}" />`
    : '📖'

  card.innerHTML = `
    <div class="cover">${coverHtml}</div>
    <div class="info">
      <div class="title" title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</div>
      <div class="author">${escapeHtml(book.author || '未知作者')}</div>
      ${progressPercent > 0 ? `
        <div class="progress-bar">
          <div class="fill" style="width:${progressPercent}%"></div>
        </div>
      ` : ''}
    </div>
  `

  // Right-click context menu for delete
  card.oncontextmenu = (e) => {
    e.preventDefault()
    showDialog({
      title: '删除图书',
      content: `<p>确定要从书架中移除《${escapeHtml(book.title)}》吗？</p>
                <p style="color:var(--text-muted);font-size:12px;margin-top:8px">标注数据也会被删除</p>`,
      confirmText: '删除',
      onConfirm: async () => {
        await removeBook(book.id)
        render(container) // need parent ref... let's handle differently
        toast('已删除')
      }
    })
  }

  return card
}

function escapeHtml(str) {
  if (!str) return ''
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}

// We need to keep a reference to re-render
let container
const origRender = render
render = function(ctx) {
  container = ctx
  origRender(ctx)
}
