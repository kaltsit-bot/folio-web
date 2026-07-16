import { getWebDAVConfig, saveWebDAVConfig, testConnection } from '../services/webdav.js'
import { getAllAnnotations } from '../stores/annotation-store.js'
import { toast } from '../app.js'

export async function renderSettings() {
  const container = document.createElement('div')
  container.className = 'settings-view'
  container.innerHTML = `<h1>设置</h1><div id="settings-content"></div>`

  const content = container.querySelector('#settings-content')

  // WebDAV Section
  const config = await getWebDAVConfig()

  content.innerHTML = `
    <div class="settings-section">
      <h2>☁️ WebDAV 同步</h2>
      <p style="color:var(--text-muted);font-size:13px;margin-bottom:16px">
        配置 WebDAV 服务以在多设备间同步图书和标注数据
      </p>
      <div class="form-group">
        <label for="webdav-url">服务器地址</label>
        <input type="url" id="webdav-url" placeholder="https://example.com/dav/" value="${escapeHtml(config?.url || '')}" />
      </div>
      <div class="form-group">
        <label for="webdav-user">用户名</label>
        <input type="text" id="webdav-user" placeholder="username" value="${escapeHtml(config?.username || '')}" />
      </div>
      <div class="form-group">
        <label for="webdav-pass">密码</label>
        <input type="password" id="webdav-pass" placeholder="password" value="${escapeHtml(config?.password || '')}" />
      </div>
      <div style="display:flex;gap:8px;margin-top:12px">
        <button class="btn btn-primary" id="btn-test-webdav">测试连接</button>
        <button class="btn btn-secondary" id="btn-save-webdav">保存设置</button>
      </div>
      <div id="webdav-status" style="margin-top:8px;font-size:13px"></div>
    </div>

    <div class="settings-section">
      <h2>📊 数据管理</h2>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-secondary" id="btn-export-all">导出全部标注</button>
        <button class="btn btn-secondary" id="btn-sync-webdav">同步到 WebDAV</button>
      </div>
      <div style="margin-top:12px;font-size:13px;color:var(--text-muted)">
        <p>数据存储在浏览器的 IndexedDB 中。清除浏览器数据会导致图书和标注丢失。</p>
      </div>
    </div>

    <div class="settings-section">
      <h2>ℹ️ 关于 Folio</h2>
      <p style="font-size:13px;color:var(--text-secondary)">
        版本 0.1.0<br/>
        基于 <a href="https://github.com/johnfactotum/foliate-js" target="_blank">Foliate-js</a> 构建<br/>
        支持 EPUB, MOBI, AZW3, FB2, CBZ, PDF 格式
      </p>
    </div>
  `

  // WebDAV test
  container.querySelector('#btn-test-webdav').onclick = async () => {
    const status = container.querySelector('#webdav-status')
    status.textContent = '⏳ 测试连接中...'
    const cfg = {
      url: container.querySelector('#webdav-url').value,
      username: container.querySelector('#webdav-user').value,
      password: container.querySelector('#webdav-pass').value,
    }
    if (!cfg.url) {
      status.textContent = '⚠️ 请输入服务器地址'
      return
    }
    const ok = await testConnection(cfg)
    status.textContent = ok ? '✅ 连接成功' : '❌ 连接失败，请检查配置'
  }

  // WebDAV save
  container.querySelector('#btn-save-webdav').onclick = async () => {
    const cfg = {
      url: container.querySelector('#webdav-url').value,
      username: container.querySelector('#webdav-user').value,
      password: container.querySelector('#webdav-pass').value,
    }
    await saveWebDAVConfig(cfg)
    toast('WebDAV 配置已保存')
  }

  // Export all annotations
  container.querySelector('#btn-export-all').onclick = async () => {
    const annotations = await getAllAnnotations()
    const json = JSON.stringify(annotations, null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'folio-annotations-export.json'
    a.click()
    URL.revokeObjectURL(url)
    toast(`已导出 ${annotations.length} 条标注`)
  }

  // Sync to WebDAV
  container.querySelector('#btn-sync-webdav').onclick = async () => {
    const config = await getWebDAVConfig()
    if (!config) {
      toast('请先配置 WebDAV 连接')
      return
    }
    const { uploadFile, createDirectory } = await import('../services/webdav.js')
    const annotations = await getAllAnnotations()
    const blob = new Blob([JSON.stringify(annotations, null, 2)], { type: 'application/json' })
    await createDirectory(config, 'annotations')
    const ok = await uploadFile(config, blob, 'annotations/all.json')
    toast(ok ? '✅ 同步成功' : '❌ 同步失败')
  }

  return () => {}
}

function escapeHtml(str) {
  if (!str) return ''
  const div = document.createElement('div')
  div.textContent = str
  return div.innerHTML
}
