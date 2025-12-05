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

- **🖼️ 强大的壁纸系统**
  - **Bing 每日一图**：自动更新，支持回看历史壁纸。
  - **Unsplash 精选**：内置高质量摄影壁纸。
  - **本地上传**：支持上传本地图片作为壁纸（存储于本地 IndexedDB）。
  - **预设主题**：内置多款精心调制的渐变风格。

- **🛠 实用组件 (Widgets)**
  - **时钟**: 
    - **极简数字**: 现代大字设计。
    - **机械表盘**: 精致的纯悬浮模拟时钟。
    - **流光数字**: 带有渐变呼吸效果的宽屏数字时钟。
  - **天气**: 接入 Open-Meteo，支持横幅、默认、详细预报三种视图，精准预报。
  - **搜索**: 聚合 Google, Bing, Baidu, DuckDuckGo，支持快速切换。
  - **快捷方式**: 智能获取网站图标（Favicon）和标题，支持 Base64 缓存。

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

## 🗺 路线图 (Roadmap)

- [x] 基础网格布局与拖拽
- [x] **多页支持 (Multi-page)**
- [x] **组件固定 (Pinning)**
- [x] **本地壁纸上传 (IndexedDB)**
- [x] 天气组件 (Open-Meteo)
- [x] 快捷方式智能获取图标
- [x] **多样式组件 (机械表盘/流光时钟/天气横幅)**
- [ ] **v1.1**: 数据导出与导入 (JSON)
- [ ] **v1.2**: WebDAV 数据同步
- [ ] **v2.0**: 组件商店与更多实用组件 (Todo, Calendar)

## 📄 许可证 (License)

本项目基于 [MIT License](LICENSE) 开源。
