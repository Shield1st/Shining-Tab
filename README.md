# Shining Tab

<div align="center">

**一款现代、隐私优先、高性能的新标签页扩展**

[特性](#-特性) • [技术栈](#-技术栈) • [安装指南](#-安装指南) • [开发](#-本地开发) • [Roadmap](#-路线图)

</div>

---

## 📖 简介 (Introduction)

**Shining Tab** 是一款基于 React 和 Modern Web 技术构建的浏览器新标签页（New Tab）扩展。

与市面上其他同类产品相比，Shining Tab 坚持 **"零数据回传"** 的隐私原则。所有数据完全存储在本地（LocalStorage / IndexedDB），不追踪用户行为，不上传用户配置。它提供了极致的性能体验、高度自由的网格布局系统以及现代化的玻璃拟态（Glassmorphism）UI 设计。

## ✨ 特性 (Features)

- **🎨 现代化 UI 设计**
  - 采用玻璃拟态 (Glassmorphism) 视觉风格。
  - **智能主题系统**：根据壁纸亮度自动适配文字颜色（深/浅色模式）。
  - **多页支持**：支持多达 5 个屏幕页面，告别拥挤的桌面。

- **🧩 自由布局系统 (Grid Layout)**
  - 基于网格的拖拽布局，所见即所得。
  - **组件固定 (Pinning)**：将时钟或搜索栏固定在所有页面显示。
  - 拒绝自动压缩，组件位置精确保存。

- **🖼️ 壁纸系统（v0.3 重构）**
  - **来源**：Bing 每日（3840×2160 UHD，可选地区）、Unsplash（官方话题/关键词，热门或最新；需在设置中填写自己的 Access Key）、精选 4K（Wallhaven 排行：本周/本月/今年）、我的收藏、本地图片（多张）、12 款纯色渐变。
  - **秒开**：图片提前下载到本地 IndexedDB，每个来源预备 3 张；打开新标签页先显示主色再淡入，不等网络。
  - **更换频率**：每个新标签页 / 每次启动浏览器 / 每小时 / 每天 / 不自动。
  - **留住喜欢的**：🔒 固定这张、♡ 收藏（永久保存）、最近显示 20 张可找回、下载原图、不喜欢不再出现。
  - **可读性**：按壁纸亮度自动切换深浅文字与光晕，也可手动选择或使用胶囊底；遮罩暗度与模糊可调。

- **🧱 网格**：12 列正方形单元、居中，图标大小三档；切换组件样式或固定时自动找空位，放不下会提示，永不重叠。

- **🛠 实用组件 (Widgets)**
  - **时钟**：极简 / 表盘 / 大字横幅三种样式，无卡片悬浮在壁纸上；24/12 小时制、秒、农历（传统写法）、问候语。
  - **天气**：Open-Meteo，按天气与昼夜变化的渐变卡片（可选简约文字样式），紧凑 / 标准 / 5 天预报三视图；手动搜索城市。
  - **搜索**：框内直接切换 Google / Bing / 百度 / DuckDuckGo / 自定义，搜索联想（键盘可选），输入网址直达，`/` 聚焦。
  - 编辑模式下组件右上角 `外观` 按钮（或右键「更改外观」）切换样式。
  - **快捷方式**: 智能获取网站图标（Favicon）和标题，支持 Base64 缓存。

- **💾 数据备份与恢复**
  - 设置 → 数据：一键导出快捷方式、文件夹、页面布局、全部设置（含 Unsplash Key）、本地图片与收藏为 JSON 文件。
  - 移动扩展目录、重装扩展或换电脑后，用「导入备份」覆盖恢复（已下载的在线壁纸不导出，会自动重新下载；收藏的在线壁纸恢复后重新下载）。

- **🔒 隐私至上**
  - **零数据收集**: 不上传任何用户数据。
  - **权限克制**: 仅申请必要的网络权限，绝不读取历史记录。

## 🛠 技术栈 (Tech Stack)

- **Core**: [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/)
- **Build**: [Vite](https://vitejs.dev/)
- **Styling**: [Tailwind CSS 4](https://tailwindcss.com/)
- **State Management**: [Zustand](https://github.com/pmndrs/zustand)
- **Layout**: [React Grid Layout](https://github.com/react-grid-layout/react-grid-layout)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Date Handling**: [Day.js](https://day.js.org/)
- **Storage**: [idb-keyval](https://github.com/jakearchibald/idb-keyval) (IndexedDB wrapper)

## 🚀 安装指南 (Installation)

### 开发环境运行

1.  **克隆仓库**
    ```bash
    git clone https://github.com/yourusername/shining-tab.git
    cd shining-tab
    ```

2.  **安装依赖**
    ```bash
    npm install
    # 或者
    yarn install
    ```

3.  **启动开发服务器**
    ```bash
    npm run dev
    ```
    此时可以在浏览器访问 `http://localhost:5173` 进行预览。

### 构建与加载 (Chrome/Edge)

1.  **构建项目**
    ```bash
    npm run build
    ```
    构建完成后，会在根目录下生成 `dist` 文件夹。

2.  **加载扩展**
    - 打开 Chrome/Edge 浏览器，进入扩展程序管理页面 (`chrome://extensions` 或 `edge://extensions`)。
    - 开启右上角的 **"开发者模式"**。
    - 点击 **"加载已解压的扩展程序"**。
    - 选择项目目录下的 `dist` 文件夹。

> ⚠️ 已解压扩展的 ID 由所在路径决定，移动 `dist` 文件夹后需要重新加载，旧扩展的数据不会带过去。移动前请先在「设置 → 数据备份」导出备份，新路径加载后再导入。

## 🗺 路线图 (Roadmap)

- [x] 基础网格布局与拖拽
- [x] **多页支持 (Multi-page)**
- [x] **组件固定 (Pinning)**
- [x] **本地壁纸上传 (IndexedDB)**
- [x] 天气组件 (Open-Meteo)
- [x] 快捷方式智能获取图标
- [x] **多样式组件 (机械表盘/流光时钟/天气横幅)**
- [x] **数据导出与导入 (JSON，v2 含本地图片与收藏)**
- [x] **v0.3**：壁纸系统重构、Unsplash、可读性、网格与时钟/天气/搜索重做（文档见 `docs/redesign/`）
- [ ] **v1.2**: WebDAV 数据同步
- [ ] **v2.0**: 组件商店与更多实用组件 (Todo, Calendar)

## 📄 许可证 (License)

本项目基于 [MIT License](LICENSE) 开源。
