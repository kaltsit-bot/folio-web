# 📖 Folio — Web E-book Reader

基于 [Foliate-js](https://github.com/johnfactotum/foliate-js) 构建的网页端电子书阅读器。

## 功能

- **📚 书架管理** — 导入、浏览、管理你的电子书收藏
- **📖 阅读器** — 流畅的 EPUB/MOBI/AZW3/FB2/CBZ/PDF 阅读体验
- **🖍️ 标注系统** — 高亮、下划线、笔记
- **📝 笔记管理** — 为每段文本添加个人笔记
- **☁️ WebDAV 同步** — 跨设备同步图书和标注数据
- **📑 目录导航** — 快速跳转到任意章节
- **🏷️ 导出标注** — 导出标注数据为 JSON

## 快速开始

```bash
# 克隆仓库
git clone https://github.com/kaltsit-bot/folio-web.git
cd folio-web

# 安装依赖
npm install

# 初始化 Foliate-js 子模块
git submodule init
git submodule update --depth 1

# 启动开发服务器
npm run dev
```

## 技术栈

- **Vite** — 构建工具
- **Foliate-js** — 电子书渲染引擎
- **IndexedDB** — 本地数据存储
- **WebDAV** — 云端同步协议

## 项目结构

```
folio-web/
├── index.html              # 入口 HTML
├── vite.config.js          # Vite 配置
├── package.json
├── foliate-js/             # 电子书渲染引擎 (git submodule)
├── src/
│   ├── main.js             # 应用入口
│   ├── app.js              # App Shell / UI 工具
│   ├── router.js           # SPA 路由
│   ├── styles/global.css   # 全局样式
│   ├── services/
│   │   ├── db.js           # IndexedDB 封装
│   │   └── webdav.js       # WebDAV 客户端
│   ├── stores/
│   │   ├── bookshelf-store.js   # 书店数据管理
│   │   ├── annotation-store.js  # 标注数据管理
│   │   └── settings-store.js    # 设置管理
│   └── views/
│       ├── home-view.js     # 书架视图
│       ├── reader-view.js   # 阅读器视图
│       └── settings-view.js # 设置视图
```

## WebDAV 配置

支持任何标准的 WebDAV 服务器：

1. 进入"设置"页面
2. 填写 WebDAV 服务器地址、用户名、密码
3. 点击"测试连接"验证
4. 保存配置后即可同步

## License

MIT
