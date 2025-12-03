# 开发路线图 (Roadmap)

## Phase 1: 项目初始化与基础架构
- [x] 初始化 Vite + React + TS 项目。
- [x] 配置 Tailwind CSS 和 PostCSS。
- [x] 配置 Manifest V3 (`manifest.json`)，确保能作为 New Tab 加载。
- [x] 设置 ESLint, Prettier 规范。
- [x] 构建基本的 Hello World 页面并成功在 Edge 中加载调试。

## Phase 2: 核心布局与基础 UI
- [x] 集成 `react-grid-layout`。
- [x] 实现 Grid 布局系统，支持组件拖拽、缩放（自由摆放，无自动压实）。
- [x] 实现数据持久化层 (StorageService, 基于 chrome.storage.local)。
- [x] 开发“编辑模式”开关 (支持长按组件进入)。
- [x] 基础组件：
    - [x] 搜索栏组件 (支持多引擎切换)。
    - [x] 网页快捷方式 (Speed Dial, 支持自动抓取标题)。
    - [x] 组件最小尺寸限制。

## Phase 3: 组件库丰富与个性化 (进行中)
- [x] 壁纸系统：
    - [x] 预设渐变壁纸切换。
    - [x] 背景遮罩/模糊设置。
- [x] 功能组件开发：
    - [x] 数字时钟 (精确到秒，UI优化)。
    - [x] 天气组件 (Open-Meteo API，支持自动/手动定位，UI优化)。
- [x] 设置面板 UI 开发。
- [x] 全局中文本地化。
- [x] UI/UX 视觉重构 (玻璃拟态、主题自适应)。

## Phase 4: 高级功能与交互增强
- [x] 全局右键菜单 (添加组件、设置、组件快捷操作)。
- [x] 组件上下文菜单 (针对快捷方式的打开、编辑、删除)。
- [x] 链接打开行为配置 (新标签页/当前页)。
- [ ] 数据导入/导出 (JSON)。
- [ ] 文件夹功能 (图标归组)。
- [x] 动画效果优化 (Framer Motion)。
- [ ] WebDAV 同步 (Beta)。
- [ ] 生产环境打包构建与体积优化。

## Phase 5: 发布与维护
- [ ] 编写用户使用手册。
- [ ] 自动化测试 (Unit Test)。
- [ ] Edge Add-ons Store / Chrome Web Store 发布准备。
