# 技术架构规范 (Tech Spec)

## 1. 技术栈选择

| 模块 | 技术选型 | 理由 |
| :--- | :--- | :--- |
| **Core** | **React 18 + TypeScript** | 组件化开发最佳实践，强类型保证代码质量。 |
| **Build Tool** | **Vite** | 极速构建，HMR 热更新，对 React 支持极好。 |
| **Manifest** | **Manifest V3** | 符合 Chrome/Edge 最新扩展标准，未来兼容性更有保障。 |
| **Styling** | **Tailwind CSS + PostCSS** | 原子化 CSS，开发效率高，打包体积小，方便实现暗黑模式。 |
| **State Mgmt** | **Zustand (带 persist 中间件)** | 极其轻量 (1kB)，无样板代码，适合管理布局和配置状态。使用自定义 `chrome.storage.local` 持久化适配器，确保数据在扩展环境下的可靠存储。 |
| **Drag & Drop** | **react-grid-layout** | 成熟的网格拖拽库，用于实现仪表盘布局。配置为 `compactType: null` 允许组件自由摆放，不自动吸附。 |
| **Icons** | **Lucide React** | 风格统一、轻量级的 SVG 图标库。 |
| **Date/Time** | **Day.js** | 替代 Moment.js，轻量级处理日期时间，支持本地化。 |
| **Animation** | **Framer Motion** | 声明式动画库，用于实现流畅的组件进入/退出、悬停等高级动效。 |

## 2. 目录结构设计

```text
edge-tab-plugin/
├── public/
│   ├── manifest.json      # 扩展配置文件
│   └── icons/             # 应用图标
├── src/
│   ├── assets/            # 静态资源
│   ├── components/        # 通用 UI 组件 (Button, Modal, ContextMenu, AddShortcutModal, etc.)
│   ├── widgets/           # 功能组件 (WeatherWidget, ClockWidget, SearchWidget, ShortcutWidget等)
│   ├── layout/            # 布局相关 (GridWrapper)
│   ├── store/             # Zustand 状态管理 (layoutStore, 定义LayoutItem, GeneralConfig, WallpaperConfig等)
│   ├── utils/             # 工具函数 (storage, type helpers)
│   ├── types/             # TypeScript 类型定义
│   ├── App.tsx            # 根组件，全局布局及状态管理入口
│   └── main.tsx           # 入口文件
├── docs/                  # 文档
├── package.json
├── tailwind.config.js
├── vite.config.ts
└── tsconfig.json
```

## 3. 关键技术实现方案

### 3.1 数据持久化
- 默认所有用户配置、组件布局、壁纸及通用设置（搜索引擎、链接打开方式）均存储在 `chrome.storage.local` 中。
- `Zustand` 的 `persist` 中间件通过自定义的 `storage.ts` 适配器实现与 `chrome.storage.local` 的无缝集成，同时在非扩展环境下（开发模式）回退到 `localStorage`。
- 对于未来可能涉及的本地大文件（如用户上传壁纸），规划使用 **IndexedDB**（结合 `idb-keyval` 库简化操作）。

### 3.2 组件系统架构与布局
- 每个 Widget 遵循统一的 `LayoutItem` 接口，包含 `i` (ID), `x, y, w, h` (位置尺寸), `minW, minH` (最小尺寸限制) 和 `type` (组件类型)。
- `GridWrapper` 负责根据 `layout` 数据动态渲染组件，并强制应用组件的最小尺寸约束。
- `react-grid-layout` 配置 `compactType: null` 允许用户自由拖拽和放置组件，组件不会自动压实或跳动。
- 新增组件时，系统会智能计算鼠标点击位置附近的第一个可用空位进行放置。

### 3.3 UI/UX 与主题适配
- 整体采用现代化玻璃拟态 (Glassmorphism) 设计风格，注重光影、模糊和层次感。
- 实现了**深色模式/浅色模式的自适应**，通过 `App.tsx` 根据当前壁纸自动切换 `dark` 类名，配合 Tailwind CSS 的 `dark:` 变体实现组件文字、图标、背景色的智能调整，确保在任何背景下都拥有良好的对比度和视觉舒适度。
- 引入 `Framer Motion` 实现平滑的动画效果，如组件的进入/退出、按钮点击反馈等。

### 3.4 交互增强
- **全局右键菜单:** 在页面空白处右键可弹出菜单，提供“添加网页快捷方式”、“添加组件”（子菜单含时钟、搜索栏、天气）、“设置”等选项，且组件可在鼠标点击位置附近生成。
- **组件右键菜单:** 在已添加的网页快捷方式上右键，可选择“打开”、“编辑”、“删除”操作。
- **长按编辑:** 长按任意组件 (800ms) 可快速进入编辑模式。
- **搜索功能:** 搜索栏支持在设置中切换默认搜索引擎 (Google, Bing, Baidu, DuckDuckGo)。
- **链接行为:** 提供设置选项控制链接在新标签页或当前标签页打开。
- **网址标题自动抓取:** 在添加/编辑快捷方式时，自动从 URL 解析并填充标题。

## 3.5 安全策略 (CSP)
Manifest V3 强制执行严格的 CSP。
- 禁止 `eval()`。
- 外部资源加载限制：我们将尽量将资源打包在本地。
- API 请求：天气等 API 请求需在 `manifest.json` 的 `host_permissions` 中声明，或者通过 Background Service Worker 代理请求。

## 3.6 性能优化
- **React.memo:** 避免组件拖拽时整个页面重渲染。
- **Lazy Loading:** 非首屏组件（如侧边栏里的设置页）使用 `React.lazy` 加载。(规划中)
- **Debounce:** 搜索输入、窗口大小改变时防抖处理。(规划中)

## 4. 开发环境配置
- Node.js >= 18
- Package Manager: npm or pnpm
- ESLint + Prettier: 保证代码风格统一。
