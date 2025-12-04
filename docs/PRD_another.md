# **产品需求文档：NexusTab (Edge Browser Extension)**

| 文档属性 | 详细信息 |
| :---- | :---- |
| **项目名称** | NexusTab (Edge 新标签页扩展) |
| **版本号** | v1.0.0 (MVP Phase) |
| **状态** | 待评审 |
| **最后更新** | 2025-05-20 |
| **目标平台** | Microsoft Edge (主要), Google Chrome (次要) |
| **技术栈** | React 18, TypeScript, Vite, Tailwind CSS, Zustand |

## ---

**1\. 产品概述 (Product Overview)**

### **1.1 背景与痛点**

当前 Edge 浏览器的新标签页 (NTP) 充斥着 MSN 资讯流和广告，干扰用户注意力。竞品如 iTab 功能虽强但过于臃肿，Infinity UI 风格陈旧。用户需要一个**启动速度极快 (\<200ms)**、**视觉风格现代化 (Bento/Glass)** 且**高度隐私安全**的浏览器仪表盘。

### **1.2 产品定位**

**NexusTab** 是一个“数字禅宗”工作台。它不仅仅是书签管理器，更是用户的**个人生产力操作系统 (OS)**。

* **核心差异化**：  
  1. **Gemini Native**：底层集成 Gemini Nano (若可用) 或 API，实现智能摘要和意图预测。  
  2. **Edge Sidebar 联动**：不仅接管新标签页，还提供配套的侧边栏扩展，实现“用完即走，随处可及”。  
  3. **极致性能**：零外部追踪器，本地优先架构。

## ---

**2\. 用户角色与故事 (User Personas & Stories)**

### **2.1 角色 A：极客开发者 (The Developer)**

* **场景**：每天打开数百个 GitHub 仓库和文档页，需要快速切换。  
* **User Story 1**：作为开发者，我希望通过键盘快捷键 (Cmd+K / Ctrl+K) 呼出命令面板，直接搜索我的书签和历史记录，而无需离开键盘。  
* **User Story 2**：我希望我的配置（布局、JSON设置）可以同步到 Gist 或 GitHub，以便在家里和公司的电脑上保持一致。

### **2.2 角色 B：视觉设计师 (The Visual Designer)**

* **场景**：对像素级细节敏感，厌恶丑陋的 UI。  
* **User Story 3**：我希望能够自定义每个组件的圆角半径、模糊度 (Blur) 和透明度 (Opacity)，以匹配我当前的桌面壁纸风格。  
* **User Story 4**：我希望背景能够播放高质量的 4K 视频（如雨天窗景），营造专注氛围。

### **2.3 角色 C：效率办公者 (The Productive Worker)**

* **场景**：使用 Edge 进行文档处理和会议。  
* **User Story 5**：作为办公者，我希望在侧边栏有一个“暂存区” (Shelf)，可以把不同标签页里的文字和图片拖进去暂存，稍后统一处理。

## ---

**3\. 功能需求详述 (Functional Requirements)**

### **3.1 核心模块：Bento Grid 布局引擎 (FE-CORE-01)**

采用 CSS Grid 实现的可拖拽、可缩放网格系统。

* **FR-01.1 网格定义**：  
  * 页面被划分为 **8x4** (大屏) 或 **4x8** (竖屏) 的基础网格。  
  * 每个组件 (Widget) 必须占据整数倍的网格单位 (1x1, 2x1, 2x2, 4x2)。  
* **FR-01.2 拖拽交互**：  
  * **长按**任意组件进入“编辑模式” (抖动效果，参考 iOS)。  
  * 拖拽时，其他组件应具有**物理挤压效果** (Fluid Reordering)，自动流转到下一个空位，禁止重叠。  
* **FR-01.3 响应式逻辑**：  
  * 当浏览器窗口宽度 \< 768px 时，自动切换为单列瀑布流布局。

### **3.2 组件库 (Widget Library) (FE-WIDGET-0X)**

#### **FE-WIDGET-01: 智能搜索栏 (The Commander)**

* **外观**：悬浮于页面中上部的玻璃胶囊。  
* **功能**：  
  * **多引擎切换**：点击左侧图标或按 Tab 切换 Google/Bing/Perplexity。  
  * **AI 直达**：输入以 /ai 开头的内容，直接调用 Gemini API 在当前页弹窗回答，无需跳转。  
  * **输入联想**：调用 Bing Suggest API 显示补全建议。  
* **验收标准**：输入文字到显示建议的延迟 \< 100ms。

#### **FE-WIDGET-02: 快捷方式 (Speed Dial)**

* **外观**：1x1 或 2x1 图标块。  
* **逻辑**：  
  * **自动抓取**：输入 URL，后端 (Service Worker) 抓取 favicon、og:image 和 theme-color。  
  * **分组**：支持将多个图标拖入一个文件夹（参考 iOS 文件夹逻辑）。

#### **FE-WIDGET-03: 沉浸式天气 (Immersive Weather)**

* **外观**：2x2 或 4x2 组件。  
* **数据源**：OpenMeteo (免费) 或 AccuWeather。  
* **交互**：点击组件翻转卡片，背面显示未来 7 天预报和空气质量。

#### **FE-WIDGET-04: 待办事项与便签 (Productivity)**

* **外观**：2x4 列表组件。  
* **功能**：  
  * 支持 Markdown 语法。  
  * **数据同步**：数据默认存 chrome.storage.local，Pro 用户可开启 OneDrive 同步。

### **3.3 个性化系统 (FE-STYLE-01)**

* **FR-03.1 壁纸引擎**：  
  * 支持 Unsplash API 关键词订阅（如 "Cyberpunk", "Minimalist"）。  
  * 支持上传本地视频 (.webm) 作为动态壁纸。  
* **FR-03.2 主题编辑器**：  
  * 提供全局滑块控制：--glass-opacity (0-100%), \--glass-blur (0-50px), \--border-radius (0-30px)。

## ---

**4\. UI/UX 设计规范 (Design Specifications)**

### **4.1 视觉风格指南**

* **设计语言**：Glassmorphism (玻璃拟态) \+ Apple Bento。  
* **色彩系统**：  
  * **Primary**: Edge Blue (\#0078D7) \- 用于激活状态和按钮。  
  * **Surface**: rgba(255, 255, 255, 0.1) \- 默认卡片背景。  
  * **Stroke**: rgba(255, 255, 255, 0.2) \- 1px 边框，模拟玻璃边缘反光。  
* **字体**：Inter (英文字体), PingFang SC (中文字体), JetBrains Mono (代码片段)。

### **4.2 关键交互动画**

1. **启动动画**：  
   * 壁纸先加载 (Fade In 300ms)。  
   * Search Bar 随后浮现 (Slide Up \+ Fade In, delay 100ms)。  
   * Grid Items 依次错峰浮现 (Stagger Animation, 50ms interval)。  
2. **鼠标悬停**：  
   * 组件上浮 (translateY(-5px))，阴影加深 (box-shadow: 0 10px 20px rgba(0,0,0,0.2))。  
   * 光泽扫光效果 (Shimmer effect) 掠过卡片表面。

## ---

**5\. 技术架构与数据流 (Technical Architecture)**

### **5.1 目录结构 (React \+ Vite)**

/src  
  /background      \# Service Worker (API请求, 定时任务)  
  /components      \# React 组件 (Widget, Settings)  
    /widgets       \# 具体小组件实现  
    /ui            \# 通用 UI 库 (Button, Slider, Modal)  
  /hooks           \# 自定义 Hooks (useWeather, useGemini)  
  /store           \# Zustand 状态管理 (useGridStore)  
  /newtab          \# 新标签页入口  
  /sidepanel       \# 侧边栏入口 (复用组件)  
  /lib             \# 工具函数 (API clients)

### **5.2 数据存储方案**

鉴于 chrome.storage.sync 只有 100KB 限制，采取混合存储策略：

* **配置数据 (Layout, Settings)**: 压缩 JSON 后存入 chrome.storage.sync (跨设备同步)。  
* **用户内容 (Notes, Icons)**: 存入 chrome.storage.local (单设备，容量大)。  
* **图片/壁纸**: 使用 IndexedDB 存储 Blob 数据，避免占用 storage 配额。

### **5.3 Gemini AI 集成逻辑**

* **模式 A (Serverless)**: 通过 Netlify Functions / Cloudflare Workers 转发请求到 Gemini API（隐藏 API Key）。  
* **模式 B (BYOK)**: 允许用户在设置页填入自己的 Gemini API Key，直接前端调用。  
* **Prompt 策略**:  
  * 预设 System Prompt: "You are a concise productivity assistant living in a browser new tab. Answer in less than 50 words."

## ---

**6\. 实施路线图 (Implementation Roadmap)**

### **Phase 1: MVP (周 1-3)**

* **目标**：完成核心框架，发布可用版本。  
* **交付物**：  
  * 基础 Bento Grid 拖拽功能。  
  * Bing 每日壁纸自动更新。  
  * 搜索栏 \+ 8 个预设图标。  
  * 设置页（基础背景切换）。

### **Phase 2: Widget 生态 (周 4-6)**

* **目标**：丰富功能，对标 iTab。  
* **交付物**：  
  * 天气组件 (API 集成)。  
  * 待办事项组件 (IndexedDB 持久化)。  
  * 日历组件。  
  * **侧边栏 (Sidepanel) 支持**。

### **Phase 3: AI & Monetization (周 7-9)**

* **目标**：引入差异化功能与付费点。  
* **交付物**：  
  * Gemini 聊天组件。  
  * Pro 版支付流程 (Stripe/LemonSqueezy 集成)。  
  * 动态视频壁纸支持。

## ---

**7\. 验收标准与测试 (QA & Acceptance Criteria)**

| ID | 测试场景 | 预期结果 |
| :---- | :---- | :---- |
| **QA-01** | 冷启动性能 | 在低端设备 (i5, 8GB) 上，从点击 New Tab 到搜索栏可输入的时间 \< 300ms。 |
| **QA-02** | 离线可用性 | 断网状态下，图标、壁纸（缓存）、笔记功能完全正常，仅天气显示“离线”。 |
| **QA-03** | Edge 策略合规 | 插件不应尝试修改地址栏的默认搜索引擎（防止被强制禁用）。搜索必须在页内 Input 完成。 |
| **QA-04** | 隐私泄漏测试 | 使用 Fiddler 抓包，除天气和壁纸 API 外，不得有任何不明数据上传至第三方服务器。 |
| **QA-05** | 布局自适应 | 调整浏览器窗口大小时，Grid 布局应平滑过渡，无组件重叠或溢出屏幕。 |

## ---

**8\. 附录：Gemini 开发指令集 (Prompts for Development)**

为了加速开发，请使用以下 Prompt 指导 AI 编写代码：

* **生成 Grid 组件**: "Create a React component using react-grid-layout and tailwind-css that supports a 12-column responsive grid. Each item should have a glassmorphism effect with backdrop-filter. Handle drag-and-drop events to update the Zustand store."  
* **生成天气 API Hook**: "Write a custom React hook useWeather that fetches data from OpenMeteo API. It should handle geolocation permission, cache data in localStorage for 1 hour to avoid rate limiting, and return typesafe weather data."  
* **Manifest V3 配置**: "Generate a manifest.json for an Edge Extension that declares newtab, sidePanel, and storage permissions. Ensure the Content Security Policy (CSP) allows fetching images from Unsplash and Bing."