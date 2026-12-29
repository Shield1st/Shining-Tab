# 设计细节：Shining Tab v0.3 重构

> 配合 `PRD.md`、`ACCEPTANCE.md`。里程碑：**M1** 壁纸 + 可读性 + 设置分栏（纵向切片）；**M2** 网格 + 时钟/天气/搜索；**M3** 打磨与 QA。
> 标杆：Infinity New Tab、Bonjourr、Momentum、iOS 主屏、Apple 天气。

---

## 1. 交互流程

### 1.1 打开新标签页（M1 主流程）
1. 首帧：从 `localStorage['shining_wallpaper_hint']` 同步读出 `{avgColor, tone, isDark}`，`<body>` 背景先填主色、文字主题先就位（无闪白）。
2. 引擎 `resolveOnLoad()`：判定是否到了更换时间（§5.2）→ 到了且有可用图就切到下一张，否则保持当前。
3. 读当前图 Blob → `URL.createObjectURL` → `img.decode()` 完成后 300ms 淡入。
4. 写回 hint；页面空闲后（`requestIdleCallback`，超时 2000ms）调用 `refill()` 为当前来源补足预取队列。
5. 没有任何可用图（首次安装且离线）：显示当前来源对应的回退纯色「晨雾」，右下角提示 `壁纸下载中…`；下载完成后自动淡入第一张。

### 1.2 手动切换
- 「下一张」：前进栈非空 → 前进；否则从队列 / 缓存取下一张；都没有 → 现下载 1 张（按钮转圈），失败 toast `下一张壁纸获取失败：<原因>`，壁纸不变。
- 「上一张」：后退栈为空时按钮禁用。
- 「不喜欢」：拉黑当前图（删除图片文件，保留 id 防止再次下载）→ 自动执行「下一张」。
- 「收藏」：切换收藏；收藏的图永不被清理。

### 1.3 切换来源 / 主题关键词（设置内）
- 点新来源 → 立即尝试从该来源取一张显示（已缓存则 ≤300ms 切换；未缓存显示 `正在下载第一张…`，旧壁纸保持到新图就绪）。失败：来源仍切换成功，壁纸保持旧图，设置内显示错误行，并 toast `新壁纸下载失败：<原因>，已保留当前壁纸`（用户主动操作要有反馈；**后台**预取失败仍不弹窗）。
- 「本地图片」来源但图库为空：来源可选，壁纸保持旧图，设置区显示上传区。
- 「我的收藏」为空：同上，显示空状态文案。

---

## 2. 操作方式
| 操作 | 入口 | 依据 |
|---|---|---|
| 上一张 / 下一张 / 收藏 / 更多 | 右下角壁纸控件；桌面空白处右键菜单「上一张壁纸」「下一张壁纸」「收藏壁纸」 | Infinity/Bonjourr 右下角控件 + 原有右键习惯 |
| 打开设置 | 右上角齿轮；右键菜单「设置」 | 原有 |
| 聚焦搜索 | `/` 键（焦点不在输入框时） | GitHub/YouTube 惯例（M2） |
| 设置抽屉关闭 | 右上 ×、点遮罩、`Esc` | 通用抽屉惯例 |

---

## 3. 界面与文案

### 3.1 右下角壁纸控件（M1）
> ⚠️ 已被 §13 取代（统一后的控件、菜单、设置结构以 §13 为准）。
| 区域 | 元素 | 文案 | 状态 |
|---|---|---|---|
| 信息 | 标题 · 版权/作者，单行截断，最大宽 420px；有 `pageUrl` 时可点击（新标签打开） | Bing：`title`（悬停 `copyright`）；Wallhaven：`Wallhaven · <分辨率>`；本地：`本地图片`；纯色：不显示控件 | — |
| 按钮 | ‹ ›  ♡  ⋯（图标 16px，点击区 32px） | title：`上一张` `下一张` `收藏` / `取消收藏` `更多` | ‹ 无后退时禁用；› 下载中显示旋转 |
| 更多菜单 | 下载原图、不喜欢这张、壁纸设置… | 原文同左 | — |
- 容器：圆角胶囊，`bg-black/25 backdrop-blur-md`，白字；空闲不透明度 0.6，悬停 1，过渡 200ms。位置 right 16px / bottom 16px。编辑模式下隐藏。

### 3.2 设置抽屉（M1 起分栏）
> ⚠️ 壁纸分栏结构已被 §13.4 取代；其余分栏仍以本节为准。
- 宽 440px，右侧滑出；顶部标题 `设置` + ×；下方分栏：`壁纸` `外观` `搜索` `数据`（M2 增加 `组件`）。默认打开 `壁纸`；记住上次分栏（localStorage，非持久设置）。
- **壁纸**分栏（自上而下）：
  1. 当前壁纸卡：缩略图（16:9，宽 100%）+ 标题 + 来源/作者 + 按钮行 `收藏` `下一张` `下载原图`。纯色来源时只显示色块。
  2. `来源`：5 格选择（图标+文字）：`Bing 每日` `精选 4K` `我的收藏` `本地图片` `纯色渐变`。
  3. 按来源显示：
     - 精选 4K：`主题` 胶囊：`风景` `自然` `城市` `星空` `极简` `摄影` `自定义`；选「自定义」显示输入框，占位 `英文关键词，如 mountain lake`，回车或失焦生效。说明文字：`图源 Wallhaven，仅 4K 及以上、安全内容`。
     - Bing 每日：说明 `每天更新的 Bing 高清图（3840×2160），可回看最近约 15 天`。
     - 我的收藏：缩略图网格（3 列）；空状态 `还没有收藏。看到喜欢的壁纸，点右下角 ♡ 收藏`。
     - 本地图片：缩略图网格（3 列）+ 首格「＋ 添加图片」（多选，支持拖入）；每张悬停显示删除 ×；空状态 `添加几张你喜欢的图片，将按更换频率轮换`。
     - 纯色渐变：色块网格（4 列，12 款，见 §6.2）+ 末格 `自定义` 取色器。
  4. `更换频率`（纯色来源时隐藏）：下拉：`每次打开新标签页` `每次启动浏览器` `每小时` `每天` `不自动更换`。
  5. `显示效果`：`遮罩暗度` 滑块 0–60%（步长 5），`模糊` 滑块 0–20px（步长 1）。
  6. `缓存`：`已缓存 N 张，共 X MB` + 按钮 `清理缓存`（确认：`将删除已下载的壁纸（收藏和本地图片保留），确定吗？`）。错误行（红字）：`上次更新失败：<原因>（<相对时间>）` + `重试`。
- **外观**分栏：`文字颜色`：`自动` `浅色` `深色` `胶囊底`（说明：`自动：根据壁纸亮度选择`）；`显示快捷方式名称` 开关；`图标大小` `小` `中` `大`（M2 生效，M1 先保存设置）。
- **搜索**分栏：原有通用设置（链接打开方式、默认搜索引擎、自定义 URL）；M2 增加 `搜索联想` 开关。2026-11-18 走查：`链接打开方式` 改为分段控件（新标签页/当前页），`默认搜索引擎` 改为胶囊组（5 项），选「自定义」时下方出现 `自定义搜索 URL` 块；不再用原生下拉和卡片容器（§7.0）。
- **数据**分栏：现有备份导入导出区（文案不变）。

---

## 4. 规则与参数
| 参数 | 值 | 单位 | 依据 |
|---|---|---|---|
| 每来源预取队列目标 | 3 | 张 | 覆盖"每个新标签页"连续打开的大多数情况 |
| 已下载图保留上限（非收藏、非本地、非当前、非队列） | 30 | 张 | 4K 约 2–8MB/张；另外最近后退/前进各 5 张也受保护（供「最近显示」找回），因此最多约 40 张 |
| 拉黑 id 保留上限 | 500 | 个 | 防止重复下载 |
| 后退栈上限 | 30 | 个 | — |
| 单张下载超时 | 60 | 秒 | 4K 大图 |
| 单张最小/最大体积 | 50KB / 12MB | — | 过滤错误页 / 超大 8K 图 |
| 失败退避 | min(2^(n-1), 60) | 分钟 | n=连续失败次数；手动操作不受退避限制 |
| 后台预取闹钟 | 每 180 分钟 + 浏览器启动时 | — | `chrome.alarms` |
| 每小时 / 每天判定 | 距上次更换 ≥3600s / 本地日期不同 | — | — |
| 淡入时长 | 300 | ms | — |
| 自动文字主题阈值 | effectiveLuma > 0.58 → 深色文字 | 0–1 | §7.2 |
| Bing 列表 | `https://cn.bing.com/HPImageArchive.aspx?format=js&idx=0&n=8&mkt=zh-CN` 和 `idx=7&n=8` | — | 合计约 15 天 |
| Bing 原图 | `https://cn.bing.com${urlbase}_UHD.jpg` | — | 实测 3840×2160 |
| Wallhaven 搜索 | `https://wallhaven.cc/api/v1/search?q=<q>&categories=100&purity=100&atleast=3840x2160&ratios=16x9&sorting=toplist&topRange=<1w|1M|1y>&page=<游标>` | — | 无 key，SFW；排行范围与游标见 §12.1 |
| Wallhaven 主题 → q | 风景 landscape、自然 nature、城市 city、星空 space、极简 minimalism、摄影 photography、自定义=输入 | — | — |
| Wallhaven 翻页 | ~~随机翻页~~ → 已改为游标依次翻页 + 候选缓存（§12.1） | — | — |

---

## 5. 状态与边界情况

### 5.1 引擎状态（IndexedDB `shining-wallpaper` / store `state` / key `engine`）
```
EngineState {
  currentId: string | null
  back: string[]            // 后退栈，新→旧
  forward: string[]         // 前进栈，新→旧；任何"非前进"的切换都会清空
  queues: Record<sourceKey, string[]>   // 预取未看过的图
  lastRotatedAt: number     // 上次切换（自动或手动）时间戳 ms
  failures: Record<sourceKey, { count, lastAt, message }>
}
sourceKey = 'bing' | 'wallhaven:<q>' | 'local' | 'favorites'
```

### 5.2 是否到更换时间 `isRotationDue`
| 模式 | 判定（以页面加载时刻为准） |
|---|---|
| 无当前图 | 总是 |
| `tab` 每次打开新标签页 | 总是 |
| `session` 每次启动浏览器 | 本次浏览器会话第一次加载页面（`chrome.storage.session` 无标记；检查与写标记在 Web Lock `shining-session` 内完成，多个恢复标签只算一次） |
| `hourly` | `now - lastRotatedAt >= 3600000` |
| `daily` | 本地日期(now) ≠ 本地日期(lastRotatedAt) |
| `manual` | 从不 |

### 5.3 选下一张 `pickNext(sourceKey)`
1. 队列中第一个仍存在、未拉黑、有图片、≠当前 的 id（取出即出队）。
2. 否则：该 sourceKey 下已缓存的图中，`lastShownAt` 最早的（从未显示视为 0），≠当前，未拉黑；并列随机。
3. 否则返回 null（保持当前）。
- `favorites` 的池子 = 所有收藏且有图片；`local` = 所有本地图片。两者没有队列，只走第 2 步。
- Bing 队列按 `publishedAt` 新→旧有序插入（新的一天的图会排到最前）。

### 5.4 预取 `refill(sourceKey)`
- 只对 `bing`、`wallhaven:*` 生效；`favorites` 来源时额外补下载"有元数据缺图片"的收藏（备份恢复后）。
- 在 Web Lock `shining-wallpaper-refill`（`ifAvailable`）内运行；拿不到锁直接返回 `busy`（别的标签或后台正在下）。
- 处于退避期且非手动 → 返回 `backoff`。
- 候选 = provider 列表 − 已知 id（含拉黑）；逐个下载直到队列达到 3；每张：下载 → 校验（`image/*`，50KB–12MB）→ 分析（§7.2）→ 同一事务写 meta + blob + thumb + 入队。
- 全部候选失败或列表请求失败 → `failures[sourceKey].count++`，记录 message；任一成功 → 清零。
- 结束后 GC（§4）。

### 5.5 边界情况
| 情况 | 期望 |
|---|---|
| 离线 / 接口失败 | 保持当前图；设置显示错误行；不弹窗（手动"下一张"除外） |
| 两个标签同时预取 | 只有一个在下载（锁）；另一个返回 `busy` |
| 浏览器启动时恢复 5 个标签，模式 session | 只更换一次 |
| 当前图被删除（清理缓存、删除本地图） | 自动切到 pickNext；没有则显示回退纯色 |
| 来源切换时下载中 | 下载完成后只有"仍是当前来源"才显示；否则只入队 |
| 拉黑当前图且没有下一张 | 回退纯色 + toast `没有更多壁纸了，正在下载…`，并触发 refill |
| 收藏的图 | 永不 GC；取消收藏后按普通图参与 GC |
| 前进/后退指向已被删除的 id | 读取时过滤掉，继续取下一个 |
| 备份恢复 | 本地图片完整恢复；收藏只恢复元数据，图片在下次 refill 时重新下载 |
| 旧数据 v3 | 见 §8.4 迁移 |

---

### 5.6 补充决定（T1b 预审答复）
| 情况 | 决定 |
|---|---|
| 删除当前图后引擎返回了不属于当前来源池的图（fallbackAny） | 页面不显示它，回退晨雾；启动/切换来源时"保持旧图"不受影响 |
| 拉黑当前图后无下一张 | 远程来源：toast `没有更多壁纸了，正在下载…` 并 refill；本地：`本地图库已空`；收藏：`还没有收藏的壁纸` |
| 首次离线、无当前图 | 首次 showFromSource 返回 null 且该来源尚无失败记录 → 保持 loading（控件显示 `壁纸下载中…`），等空闲 refill 结果；refill 失败后进入 error |
| 无当前图回退晨雾时的文字主题 | 按晨雾预设 tone（深色字），与纯色来源同规则 |
| 「我的收藏」来源的标题 | 按图片自身 origin 的规则（§3.1）；设置卡来源行写 `我的收藏` |
| `showLabels=false` | 只隐藏壁纸上的标签（网格快捷方式/文件夹名）；面板内名称照常显示 |
| 纯色来源时设置卡 | 隐藏按钮行与来源/作者行；`显示效果` 滑块保留（切回图片后生效） |
| 缓存行/错误行格式 | `X` 保留 1 位小数（`12.3 MB`）；相对时间 `刚刚` / `N 分钟前` / `N 小时前` / `N 天前` |

## 6. 内容设计

### 6.1 Wallhaven 主题
见 §4 映射表。自定义关键词去掉首尾空格，空串视为 `风景`。

### 6.2 纯色渐变 12 款（Claude 提供实现于 `src/wallpaper/colorPresets.ts`，omp 不改配色）
浅色 6：晨雾、奶油、薄荷、杏桃、薰衣草、云灰；深色 6：午夜、极光、石墨、深海、暮色、曜黑。每款含 `css`（background 值）、`tone`、`avgColor`。自定义纯色：任意 hex，tone 按亮度自动。

---

## 7. 视觉风格与素材

### 7.0 设置抽屉间距规范（2026-11-17 用户指出新增设置项间距不一致后补充；所有分栏、所有新设置项必须遵守）
| 元素 | 规则 |
|---|---|
| 分栏内容区 | 左右内边距 24px；节与节之间 24px。滚动区延伸到抽屉右缘，滚动条固定占右缘 8px 槽（`scrollbar-gutter: stable`），内容距滚动条 16px，有无滚动条时右边距都是 24px（2026-11-18 用户指出滚动条贴内容） |
| 节标题 | 13px、半粗、`text-zinc-500`；标题到本节第一个控件 12px |
| 设置行 | 「标签（左，14px）+ 控件（右）」一行，最小高 36px，垂直居中；行与行之间 12px |
| 纵向块（标签在上、控件在下，如城市搜索、分段控件占满宽） | 标签到控件 8px；块与下一行 12px |
| 说明文字 | 12px `text-zinc-500`，紧跟其所属控件下方 6px；不单独占一行间距 |
| 分段控件（2–4 个互斥选项，以及抽屉顶部分栏标签） | **轨道式**：外层轨道高 32px（分栏标签 36px）、圆角 10px、内边距 3px，底色 浅 `#f4f4f5` / 深 `rgba(255,255,255,.06)`；分段 flex-1、圆角 7px、字号 13px（分栏标签 14px）；未选中字色 浅 zinc-500 / 深 zinc-400，悬停 zinc-800 / zinc-200；**选中**：底 浅 白色 / 深 zinc-700，阴影 `0 1px 2px rgba(0,0,0,.08)`，字色 浅 zinc-900 / 深 白色；过渡 150ms。**不用强调色填充**（强调色只用于开关、滑块、来源卡、胶囊选中，统一 indigo-500） |
| 胶囊组（> 4 个选项、可换行，如地区、话题、主题） | 高 32px、圆角 10px、左右内边距 12px、间距 8px、字号 13px；未选中底 浅 白色+1px zinc-200 边 / 深 `rgba(255,255,255,.06)`；选中：强调色 indigo-500 底、白字 |
| 状态行（如"上次更新失败…"+"重试"） | 同一行、`items-center` 垂直居中；文字 12px；按钮高 24px、圆角 8px、左右 8px，位于行尾 |
| 卡片式容器（如当前壁纸卡、状态框） | 与上下元素间距同"设置行"12px，不得贴边 |
| 缩略图 / 色块（当前壁纸、最近显示、收藏、本地、纯色渐变） | 描边与选中框一律画在元素内部（`thumbFrameClass()`：`::after` 内描边，选中 2px indigo-500）；不得用外描边或放大（scale）表示选中/悬停，悬停只调亮度。任何元素（含外描边、缩放）都不得越过左右 24px 内容边距（2026-11-18 用户指出当前壁纸预览和选中色块左边框溢出被裁掉） |
- **验收要求**：新增或改动任何设置项时，必须对该分栏截图并量取与相邻元素的间距，和本表一致才算完成。`settings-spacing` E2E 另外逐个检查分栏内所有可见元素（含外描边、缩放）不越过左右 24px 边距。

### 7.1 玻璃面板统一参数
| 用途 | 浅色主题 | 深色主题 |
|---|---|---|
| 浮层面板（设置、菜单、弹窗） | `bg-white/85 backdrop-blur-2xl border-white/60` 阴影 `0 24px 64px -16px rgba(0,0,0,.25)` | `bg-zinc-900/80 border-white/10` |
| 组件卡片 | `bg-white/55 backdrop-blur-xl border-white/50` | `bg-black/30 border-white/10` |
- 圆角：面板 20px，组件卡片 24px，按钮 10px，胶囊 999px。强调色 indigo-500。

### 7.2 自适应文字主题
- 分析（下载时一次，存入 meta）：图片缩放到 64×36，计算
  - `avgColor`：全图平均 sRGB → hex；
  - `lumaCenter`：区域 x∈[10%,90%]、y∈[15%,85%] 的平均 `Y = (0.2126R + 0.7152G + 0.0722B)/255`（sRGB 编码值，不线性化）。
  - 缩略图：320×180 WebP（质量 0.8）。
- `effectiveLuma = lumaCenter × (1 − dim/100)`；`autoTone = effectiveLuma > 0.58 ? 'dark' : 'light'`（tone=文字颜色，dark=深色字）。
- 纯色渐变用预设 tone；自定义纯色用 `Y > 0.58`。
- UI 主题（设置面板等是否深色）`isDark = tone === 'light'`（浅色字 ⇔ 暗背景）。
- `<html>` 设置 `data-tone="light|dark"` 和 CSS 变量：

| 变量 | light（浅色字） | dark（深色字） |
|---|---|---|
| `--fg` | `#ffffff` | `#18181b` |
| `--fg-muted` | `rgba(255,255,255,.78)` | `rgba(24,24,27,.7)` |
| `--text-halo` | `0 1px 2px rgba(0,0,0,.55), 0 0 6px rgba(0,0,0,.35), 0 0 14px rgba(0,0,0,.2)` | `0 0 2px rgba(255,255,255,.9), 0 0 8px rgba(255,255,255,.7), 0 0 16px rgba(255,255,255,.4)` |

- 标签样式：`文字颜色=胶囊底` 时标签用 `bg-black/40 backdrop-blur-md`、白字、`px-2 py-0.5 rounded-full`，不用光晕；否则无底色，`color: var(--fg); text-shadow: var(--text-halo)`，12.5px / 500 / 行高 16px，单行截断。
- 手动 `浅色`/`深色` 直接指定 tone（UI 主题随之变化）。
- 壁纸层：图片层 + 模糊（`filter: blur(Npx)`，放大 1.05 防白边）+ 遮罩层 `rgba(0,0,0,dim)`。

---

## 8. 技术架构与接口契约

### 8.1 模块
```
src/wallpaper/
  types.ts          类型（Claude）
  db.ts             IndexedDB 封装（Claude，核心）
  engine.ts         引擎：状态、轮换、队列、历史、预取编排、GC（Claude，核心）
  rotation.ts       isRotationDue / localDateKey（Claude，核心，纯函数）
  colorPresets.ts   12 款配色（Claude）
  providers/bing.ts, providers/wallhaven.ts   （omp，按 §8.3 契约）
  analyze.ts        analyzeImage(blob) → {avgColor, lumaCenter, thumb}（omp，按 §7.2）
  session.ts        isNewBrowserSession()（omp，按 §5.2）
  tone.ts           resolveTone(...)（omp，按 §7.2）
src/hooks/useWallpaper.ts   页面侧：调用引擎、管理 objectURL、hint、refill 时机（omp）
src/components/wallpaper/   WallpaperLayer、WallpaperControls、设置分栏组件（omp）
src/background.ts           alarms + onStartup → refill（omp）
```

### 8.2 引擎对外接口（`src/wallpaper/engine.ts`，见源码 JSDoc 为准）
```ts
createWallpaperEngine(deps: EngineDeps): WallpaperEngine   // deps 可注入 db/providers/analyze/fetchBlob/now/lock，便于测试
wallpaperEngine: WallpaperEngine                            // 默认单例

interface WallpaperEngine {
  resolveOnLoad(cfg: EngineConfig, opts: { isNewSession: boolean }): Promise<Displayed | null>
  next(cfg): Promise<Displayed | null>           // 手动下一张；必要时现下载 1 张；失败抛 WallpaperError
  previous(): Promise<Displayed | null>
  showFromSource(cfg): Promise<Displayed | null> // 切换来源后调用
  show(id): Promise<Displayed | null>            // 从设置网格点选
  getCurrent(): Promise<Displayed | null>
  setFavorite(id, favorite): Promise<WallpaperMeta | null>
  ban(id): Promise<void>                         // 不切换；调用方随后调 next
  addLocalImages(files: Blob[]): Promise<WallpaperMeta[]>
  remove(id, cfg?): Promise<Displayed | null>   // 删除当前图且给了 cfg 时，同事务内切到下一张并返回
  list(filter: { sourceKey?: string; favorite?: boolean }): Promise<WallpaperMeta[]>
  getBlob(id) / getThumb(id): Promise<Blob | null>
  refill(cfg, opts?: { manual?: boolean; target?: number }): Promise<RefillResult>
  clearCache(): Promise<number>                  // 返回删除张数
  stats(): Promise<{ count: number; bytes: number; failures: EngineState['failures'] }>
  exportForBackup(): Promise<WallpaperBackup>; importFromBackup(b: WallpaperBackup): Promise<void>
  migrateLegacyLocalWallpaper(blob: Blob): Promise<WallpaperMeta>
}
EngineConfig = { source: ImageSourceId; rotation: RotationMode; wallhavenQuery: string }
```
- 引擎在每次改变库内容或当前图后，通过 `BroadcastChannel('shining-wallpaper')` 发 `{type:'changed'}`，设置面板据此刷新列表。

### 8.3 Provider 契约（omp 实现）
```ts
interface RemoteCandidate { id: string; source: 'bing' | 'wallhaven'; sourceKey: string; downloadUrl: string;
  title?: string; author?: string; copyright?: string; pageUrl?: string;
  width?: number; height?: number; bytes?: number; publishedAt?: string }
interface WallpaperProvider {
  listCandidates(ctx: { sourceKey: string; query: string; excludeIds: Set<string>; limit: number; signal?: AbortSignal }): Promise<RemoteCandidate[]>
}
```
- Bing：id=`bing:<startdate>`，title=`title`（无则 copyright 逗号前部分），copyright 原文，pageUrl=`copyrightlink`，publishedAt=`startdate`(YYYYMMDD)，宽高 3840×2160，返回新→旧。
- Wallhaven：id=`wh:<id>`，downloadUrl=`path`，pageUrl=`url`，宽高=`dimension_x/y`，bytes=`file_size`；过滤 `file_size > 12MB`；返回顺序 = 排行顺序（§12.1，不打乱）。
- 网络错误抛 `Error(message)`，message 用中文简述（如 `网络不可用`、`Wallhaven 返回 429`）。

### 8.4 持久化设置（zustand `shining-layout-storage`，version 4）
```
wallpaper: { source: 'bing'|'wallhaven'|'favorites'|'local'|'color',
             rotation: RotationMode, wallhavenTopic: TopicId, wallhavenCustom: string,
             colorId: string, customColor: string, dim: number, blur: number }
appearance: { labelStyle: 'auto'|'light'|'dark'|'pill', showLabels: boolean, iconSize: 'sm'|'md'|'lg' }
widgets: { clock: { hour24, showSeconds, showLunar }, weather: { locationMode: 'auto'|'city', city: {name, latitude, longitude, admin?, country?} | null }, search: { suggest } }
```
- 迁移同时规范化布局：缺失的 w/h 按类型补默认尺寸（`DEFAULT_ITEM_SIZES`），再 `repairPages`（越界左移、重叠移到最近空位；固定组件优先保位）。
- 删除 `bingCache`、`unsplashCache`、`unsplashHistory`、旧 `wallpaper.mode/presetId/bingIndex/unsplashId/localTimestamp`。
- 迁移 v3→v4：`mode` bing→bing；unsplash→wallhaven+landscape；local→local；preset→color（mesh-light→晨雾、mesh-dark→午夜、gradient-blue→深海、gradient-purple→极光、solid-gray→云灰）。默认 rotation=session、dim=15（color 来源 dim 不生效）、blur=0、labelStyle=auto、showLabels=true、iconSize=md。
- 旧 IDB `keyval-store/local-wallpaper` 的 Blob：首次加载时由页面调用 `migrateLegacyLocalWallpaper` 导入本地图库（导入成功后删除旧键）；若迁移后来源是 local，则设为当前图。
- 新用户默认：source=bing。

### 8.5 备份 v2（`src/utils/backup.ts`）
- `formatVersion: 2`；新增 `wallpaperLibrary: { local: [{meta, dataUrl}], favorites: [meta] }`。v1 文件的 `localWallpaper` 导入为一张本地图片。
- 导入 = **覆盖**：先删除现有本地图片、取消现有收藏、重置当前图/历史/队列（已下载的远程缓存不是用户数据，保留），再写入备份内容（`importFromBackup(lib, {replace:true})`，核心实现）。

### 8.6 测试
- vitest + fake-indexeddb；引擎测试通过 `createWallpaperEngine` 注入假 provider/fetch/analyze/now/lock。

---

## 9. 核心模块清单
| 模块 | 为什么算核心 | 对外接口 |
|---|---|---|
| `src/wallpaper/engine.ts`、`db.ts`、`rotation.ts`、`types.ts` | 出错 → 壁纸丢失/卡死/重复下载耗尽磁盘；并发与持久化路径多，测试难穷尽 | §8.2 |
| `src/layout/placement.ts`（M2） | 出错 → 组件重叠、布局损坏；组合情况多 | M2 补充 |
| 持久化 `migrate` v4（`layoutStore.ts` 的 migrate 函数） | 出错 → 用户数据丢失 | §8.4 |

---

## 10. M2 设计（网格与组件）

### 10.1 网格几何
> **v0.3.1 修订（2026-11-17，用户反馈：图标大小三档几乎无差别、左右空位不能放组件）**：
> - 网格改为 **16 列 × 8 行**，单元正方形，尽量铺满视口：`S = clamp(floor(min((vw−96)/(16+15×0.26), (vh−168)/(8+7×0.26))), 44, 160)`，`gap = clamp(round(0.26S), 12, 40)`，宽 `16S+15gap` 居中，`top = max(88, round((vh−高)×0.4))`。实现：`src/layout/gridMetrics.ts`（Claude）。
> - **图标大小只缩放快捷方式图标**（不再改单元格）：小/中/大 = 单元的 50% / 62% / 74%；标签字号 12 / 12.5 / 13.5px（`labelPx`）。
> - 迁移 v5：旧布局整体右移 2 列以保持居中；新用户默认页按 16 列重排（时钟 (2,0)、搜索 (5,0) 8×1、天气 (14,0)）。
> - 下方原 12 列描述作废。
- 固定 12 列 × 最多 8 行，单元为正方形。用 react-grid-layout 的非响应式 `GridLayout`（不再用 Responsive/WidthProvider 断点）。
- 档位（`appearance.iconSize`）：小 S₀=72/gap 20、中 84/24、大 96/28。
- `S = max(48, min(S₀, floor((vw − 96 − 11·gap)/12), floor((vh − 168 − 7·gap)/8)))`；vw/vh 为 `window.innerWidth/innerHeight`，窗口 resize 时重算（rAF 节流）。
- 网格宽 `W = 12S + 11gap`，水平居中；RGL：`width=W, cols=12, rowHeight=S, margin=[gap,gap], containerPadding=[0,0], maxRows=8, compactType=null, preventCollision=true`。
- 垂直位置：网格顶部 `top = max(88, round((vh − (8S + 7gap)) × 0.4))` px。
- 指标集中在 `src/layout/gridMetrics.ts`（`computeGridMetrics(vw, vh, iconSize) → {S, gap, width, height, top}` 纯函数 + `useGridMetrics()` hook）；`utils/gridPosition.ts` 改为使用同一指标（不再自带 RESPONSIVE_GRID_COLUMNS）。
- 快捷方式：图标边长 `round(0.64·S)`，圆角 `0.24·图标边长`；标签距图标 6px；标签最大宽 `S + gap`。

### 10.2 放置规则（核心模块 `src/layout/placement.ts`，已实现）
| 操作 | 规则 | 失败时 |
|---|---|---|
| 切换组件样式（尺寸变化） | `resizeItem`：原位（越界则左/上移）→ 最近空位 | 不改变，toast `当前页空间不足，无法切换为该样式` |
| 新增组件/快捷方式 | `placeNewItem`：有期望位置用最近空位，否则阅读顺序第一个空位 | toast `当前页已满，请新建页面` |
| 从文件夹拖出 | `placeNewItem(desired=落点)` | 保持在文件夹内，toast `这里放不下` |
| 固定/取消固定 | `togglePinned`（固定后须对所有页面无冲突） | toast `其它页面在此位置有内容，无法固定` |
| 拖拽 | RGL `preventCollision`（不变） | — |
- store 中旧的 `findFirstAvailablePosition`/`resolveAvailablePosition`/`collides` 全部改为调用 placement.ts。
- 不变量（测试覆盖）：任何 store 动作之后，每一页可见布局两两不重叠且都在 12 列内。

### 10.3 时钟（样式 id 不变：default 极简 2×2、analog 表盘 2×2、wide 大字横幅 4×2）
- 三种样式都**无卡片背景**（WidgetContainer 对 clock 透明），文字 `color: var(--fg); text-shadow: var(--text-halo)`；字体 `font-variant-numeric: tabular-nums`。尺寸用容器查询单位（`container-type: size`，字号以 `cqw`/`cqh` 表达），保证在任意 S 下不溢出。
- 极简（2×2）：第 1 行时间 `HH:mm`（字重 200–300，字号 `min(34cqw, 40cqh)`，秒开启时右侧小号 `ss` 字号 0.3 倍）；第 2 行 `11月16日 周一`（`--fg-muted`，`9cqw`）；第 3 行农历 `十月廿六`（`showLunar`，同字号）。整体垂直居中。
- 表盘（2×2）：直径 = `min(宽, 高) − 8px` 的圆；表面 `rgba(255,255,255,.14)`+`backdrop-blur(16px)`+`1px` 内描边 `rgba(255,255,255,.35)`（tone=dark 时表面 `rgba(255,255,255,.55)`）；60 个分钟刻点（细）+ 12 个小时刻度（3/6/9/12 更长更粗）；时针长 0.5R、宽 3.5% 直径，分针 0.72R、宽 2.5%，圆头，颜色 `var(--fg)`；秒针 0.8R、宽 1%，`#f97316`，带 0.18R 尾巴；中心圆点。每秒更新，`transition: transform .3s cubic-bezier(.4,2.08,.55,.44)`（59→0 时禁用过渡避免倒转）。表盘内下方 `周一 16`（字号 7% 直径）。`showSeconds=false` 时也显示秒针（表盘惯例）。
- 大字横幅（4×2）：左 60% 时间（字号 `min(28cqw, 70cqh)`），右 40% 三行：`11月16日`、`星期一`、农历（`showLunar`）。~~底部问候语~~（2026-11-17 用户要求删除：突兀）。
- 12 小时制：`h:mm` + 小号 `上午/下午`。
- 农历：`new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' }).format(date)`，去掉年份前缀；不支持时隐藏。

### 10.4 天气（v0.3.1 修订）
> - **样式**：只有**简约**一种（无背景，文字/图标用壁纸文字主题 `--fg`/`--fg-muted`/`--text-halo`，与时钟一致；仅太阳图标保留 `#FFC93C`）。渐变卡片样式与其设置项已按用户要求删除（2026-11-17：卡片难看）；下文 §10.4-旧 中的卡片背景/渐变表作废。
> - **去掉自动定位**（浏览器定位依赖境外服务，在用户网络下总失败）：只支持手动搜索城市；未设置城市时显示 `设置城市`；manifest 去掉 `geolocation` 权限。
> - 视图布局（Claude 2026-11-17 重新设计）：紧凑=居中单组（图标·温度·分隔线·两行字）；标准=居中单列（城市 / 图标+温度 / 天气 / 最高最低）；预报=左 36% 居中当前（含 `体感 · 湿度 · 风力 N 级`）| 分隔线 | 右侧 5 天。

### 10.4.1 天气数据与状态（v0.3.2，2026-11-17 用户反馈：接口时快时慢、重启浏览器后整块空白）
实测 Open-Meteo forecast 接口间歇性 30s 无响应（同一请求其它时候 0.8s），因此按"接口随时可能很慢"设计：

| 规则 | 值 |
|---|---|
| 缓存位置 | `chrome.storage.local['weather_cache:<lat.toFixed(2)>,<lon.toFixed(2)>']`（页面与后台共用；开发环境回退 localStorage）；首次加载迁移旧 `shining_weather_v2:*` 后删除旧键 |
| 显示策略（先旧后新） | 有缓存就**立即显示缓存**（不论多旧），绝不因为缓存过期而显示空白或骨架 |
| 后台刷新 | 页面加载时缓存距今 ≥ 60 分钟 → 后台请求；成功后无闪烁地替换数据；失败则保留缓存、不提示，按下方"刷新失败后重试"自动重试。60 分钟依据：Open-Meteo `current` 为 15 分钟间隔（实测 `interval: 900`），但其底层模型按小时到数小时更新，更频繁的请求多为同一预报的时间插值，不值得为此多次访问一个间歇性很慢的接口 |
| 后台预取 | service worker：`chrome.alarms` 'weather-refresh' 每 60 分钟 + `runtime.onStartup` 时，为已设置的城市拉取并写缓存（与页面同一份缓存）；同一时刻只允许一个请求在途（Web Lock `shining-weather`） |
| 请求超时 | 60 秒（AbortController）；超时文案 `网络超时`。2026-11-18 用户反馈：慢网络下约 30 秒才返回，原 12 秒导致手动重试也几乎总是超时 |
| 预报日期（跨天） | 不丢弃旧日期；每行标签按**当前本地日期**相对计算：等于今天→`今天`，等于昨天→`昨天`，其它→`周X`。例：缓存是昨天的数据、新数据未到时显示 `昨天、今天、周X、周X、周X`；新数据到达后自然变为 `今天、周X…`。当前温度块照常显示缓存值并带旧数据提示 |
| 旧数据提示 | 缓存距今 > 6 小时：城市名后加弱化小字 ` · <N>小时前`（> 48 小时显示 ` · <N>天前`）。不提供悬停显示更新时间（用户 2026-11-17 不需要） |
| 已打开页面的更新（2026-11-17 用户反馈：次日启动后一直显示 `11小时前`，开着一小时、切换直连/VPN 都不变） | ① 页面监听 `chrome.storage.onChanged`（area `local`，自己城市的缓存键；开发环境监听 `storage` 事件）：收到 `fetchedAt` 比当前更新的快照 → 无闪烁替换，不发请求。② 页面每 60 秒走一次时钟：重算 `N小时前` 与 `今天/昨天/周X`；页面可见、缓存已过期（≥ 60 分钟）、没有请求在途、且到了下次重试时间 → 后台刷新 |
| 刷新失败后重试 | 有缓存或无缓存都适用。连续失败后的等待：15 秒 → 30 秒 → 1 → 2 → 5 → 15 分钟（之后每 15 分钟），成功后清零（2026-11-17 用户反馈原 2/5/10/15 分钟恢复太慢；一次请求仅几 KB，频繁重试无成本）。不提供手动刷新入口（用户明确不需要）。`online` 事件、页面从隐藏变为可见时立即重试（但距上次发起请求不足 60 秒则跳过）。有缓存时失败仍不提示；无缓存时保持失败状态，自动重试期间不切回"获取中"，成功后直接显示数据；`重试` 按钮行为不变 |
| 后台定时器 | service worker 在 `onInstalled` 与 `onStartup` 都确保 `weather-refresh`（60 分钟）和 `wallpaper-refill` 存在（`chrome.alarms.get` 不存在才创建），因为浏览器重启可能清掉 alarm |

**无缓存时的状态（简约样式，全部居中，字色 `--fg`/`--fg-muted`，与时钟同一套光晕）：**
| 状态 | 内容 |
|---|---|
| 未设置城市 | 第一行 `未设置城市`（8.5cqw/500）；下方按钮 `设置城市`（打开设置 → 组件） |
| 获取中 | 第一行城市名（8cqw/500，muted）；第二行：16px 旋转指示（`Loader2`，1s 一圈）+ `正在获取天气…`（6.4cqw，muted）。**不再使用空白骨架** |
| 失败（超时或网络错误，且无缓存） | 第一行 `天气获取失败`（8.5cqw/500）；第二行原因 `网络超时` / `网络不可用` / `服务返回 <code>`（6.4cqw，muted）；按钮 `重试`（点后回到"获取中"） |
- 按钮样式沿用现有 `--wx-button` 底色胶囊；三种状态在 2×1 / 2×2 / 4×2 三种尺寸下都垂直水平居中，按 cqh/cqw 缩放不溢出。

### 10.4-旧 天气（variant：banner 2×1、default 2×2、forecast 4×2；旧 forecast 3×2 迁移为 4×2 走 resizeItem）
- 数据：Open-Meteo forecast `current=temperature_2m,weather_code,is_day,apparent_temperature` + `daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=6&timezone=auto`；缓存 30 分钟（localStorage `shining_weather_v2`，按坐标 key）；页面可见时到期刷新。
- 位置：`widgets.weather.locationMode='auto'` → `navigator.geolocation`（manifest 加 `geolocation` 权限，免弹窗）；城市名用 Open-Meteo 反查不可用，故自动定位时城市名显示 `当前位置`。`city` → 用保存的城市。设置 → 组件 → 天气：`位置` 单选 `自动定位`/`指定城市` + 城市搜索框（地理编码 `https://geocoding-api.open-meteo.com/v1/search?name=<q>&count=8&language=zh`，结果列表显示 `名称 · 省/州 · 国家`）。
- 卡片背景（白字）按天气码 + `is_day`（M3 QA 后加深浅色端以保证白字对比度）：晴/少云(0,1) 昼 `#2F6FC4→#4F8FDB` 夜 `#0B1A3A→#22365F`；多云/阴(2,3) 昼 `#5D6B80→#7A889C` 夜 `#2B3240→#454E5E`；雾(45,48) `#6B7580→#89929B`；毛毛雨/雨/阵雨(51–67,80–82) `#4B5B6E→#62738A`；雪(71–77,85,86) `#5F7894→#7F96B0`；雷(95–99) `#2E2A44→#4A4466`。所有卡片文字加 `text-shadow: 0 1px 2px rgba(0,0,0,.25)`；`设置城市`/`重试` 按钮底色 `rgba(0,0,0,.22)`、白字、hover `rgba(0,0,0,.32)`。`linear-gradient(160deg, A, B)`，圆角 24px，阴影 `0 12px 32px -12px rgba(0,0,0,.35)`。
- 天气码 → 中文：0 晴、1 大部晴朗、2 多云、3 阴、45/48 雾、51/53/55 毛毛雨、56/57 冻毛毛雨、61 小雨、63 中雨、65 大雨、66/67 冻雨、71 小雪、73 中雪、75 大雪、77 雪粒、80/81/82 阵雨、85/86 阵雪、95 雷阵雨、96/99 雷阵雨伴冰雹。图标用 lucide（Sun/Moon/CloudSun/CloudMoon/Cloud/CloudFog/CloudDrizzle/CloudRain/CloudSnow/CloudLightning），太阳图标 `#FFD54A`。
- 2×2：左上 城市名 + `Navigation` 小图标（自动定位时）；中部 大温度 `18°`（字号 `30cqw`，字重 300）；右上 天气图标（`18cqw`）；底部 `多云` + `最高 22° 最低 12°`。
- 2×1：左图标、中温度、右两行（天气文字 / 城市）。
- 4×2：左 40% 同 2×2 当前信息；右 60% 列出 5 天（今天起）：`今天/周二…`、图标、`12°`、温度条（全部 5 天最低~最高为全幅，当日区间着色 `#7dd3fc→#fde047`）、`20°`。
- 状态：加载中骨架（同尺寸半透明块）；未授权定位或失败：卡片（晴昼渐变）居中 `MapPin` + `设置城市` 按钮（打开设置 → 组件）；接口失败：`天气获取失败` + `重试`。

### 10.5 搜索
> **v0.3.1 修订**：
> - **宽度**：外观样式 `短 (6×1)` / `中 (8×1)`（默认）/ `长 (10×1)`，variant id `short`/`default`/`long`，走 changeVariant（空间不足 toast）。编辑模式 `外观` 按钮与右键 `更改外观` 都可用。旧数据按宽度推断 variant（迁移 v5）。
> - **搜索按钮**：输入框右侧常驻一个搜索按钮（圆形，`Search` 图标，title `搜索`），点击等同回车；输入为空时按钮半透明且点击无效果；有内容时高亮（强调色 indigo-500 底、白色图标）。纯鼠标场景：右键粘贴 → 点按钮即可搜索。
- 外观：胶囊，高 `round(0.62·S)`，宽占满组件；面板参数 §7.1 组件卡片（tone=dark 文字时用浅色面板，tone=light 时用 `bg-black/30`）；聚焦时阴影加深 + `ring-2 ring-white/50`。
- 左侧引擎按钮：引擎图标（Google/Bing/百度/DuckDuckGo 用内联 SVG 品牌标；自定义用 `Globe`）+ `ChevronDown`；按钮高度与右侧搜索按钮相同、与搜索框左缘留同样内缩，悬停/下拉打开时显示淡底胶囊（浅 `zinc-900/6%`、深 `white/10%`），不得撑满搜索框高度贴边（2026-11-18 用户指出"凸起"难看）；点击弹出下拉（面板 §7.1 浮层），列出全部引擎，当前项打勾；选择即 `setGeneralConfig({searchEngine})`，下拉关闭并聚焦输入框；自定义未配置有效 URL 时该项显示 `去设置` 并打开设置 → 搜索。
- 输入：占位 `搜索或输入网址`；Enter：若输入是网址（`^https?://`，或匹配 `^[\w-]+(\.[\w-]+)+(:\d+)?(/\S*)?$` 且不含空格）→ 打开该网址（补 `https://`）；否则按引擎搜索。打开方式遵循 `general.openInNewTab`。
- 联想（`widgets.search.suggest`，默认开）：输入防抖 150ms；接口按引擎：google → Google（`suggestqueries.google.com/complete/search?client=firefox&q=`），失败回落百度；bing → 百度；baidu → 百度（`suggestion.baidu.com/su?wd=&action=opensearch&ie=utf-8`）；duckduckgo → `duckduckgo.com/ac/?q=&type=list`；custom → 无。单次超时 1500ms；最多 8 条；只显示最后一次请求的结果。下拉在输入框下方，与输入框同宽；`↑↓` 选择（输入框同步显示选中项）、`Enter` 搜索选中项、`Esc` 关闭、点击外部关闭；高亮匹配前缀。
- `/` 聚焦：焦点不在 input/textarea/contenteditable 时按 `/` 聚焦搜索框（preventDefault）。
- 编辑模式下搜索框不可交互（保持现状）。

### 10.5.1 补充决定（T2b 预审答复）
- 天气组件外壳与时钟/搜索一样透明，视觉由天气卡片自己负责。
- 天气缓存：每坐标一个键 `shining_weather_v2:<lat.toFixed(2)>,<lon.toFixed(2)>`；首次挂载删除旧 `shining_weather`。
- 预报请求 6 天，只显示前 5 天。
- 百度联想实测返回 JSON 数组 `["q",[...]]`（带 `ie=utf-8`），解析容错：JSON 失败再剥 JSONP 壳。
- 时钟：开启秒时大字横幅也显示小号秒；12 小时制 `上午/下午` 在 `h:mm` 之后、秒之前；表盘不显示上午/下午。
- 搜索：联想全部失败时收起下拉；`Esc` 关闭并恢复用户原输入；编辑模式下 `/` 不聚焦。
- 天气失败/未定位卡片用晴昼渐变；接口失败显示 `天气获取失败` + `重试`。
- C-04 的 S=48 前置：1280×720 + 图标大小 `中`。

### 10.6 设置 → 组件分栏
- `时钟`：`24 小时制`、`显示秒`、`显示农历` 开关。
- `天气`：城市搜索（样式设置已删除，仅保留简约样式，见 §10.4 v0.3.1 修订）。
- `搜索`：`搜索联想` 开关（放在 搜索 分栏内，组件分栏不重复）。

---

## 11. Unsplash 来源（2026-11-17 用户提供 Demo Access Key，限 50 次/小时）

### 11.1 产品规则
- 来源列表变为 6 个：`Bing 每日` `Unsplash` `精选 4K` `我的收藏` `本地图片` `纯色渐变`（设置里 3×2 网格）。
- Unsplash 挑图规则见 §12.1（话题 + 热门/最新排序 + 依次翻页），取代随机接口。
- Access Key 由用户在设置 → 壁纸 → Unsplash 下填写（输入框，占位 `粘贴 Unsplash Access Key`，下方说明 `在 unsplash.com/developers 创建应用获得；Demo 应用每小时 50 次请求`）。**不写入源码、文档、测试**；持久化在 `wallpaper.unsplashKey`（随备份导出）。未填写时选择 Unsplash：来源可选，显示输入框和提示 `填写 Access Key 后开始下载`，壁纸保持旧图。Secret Key 不使用。
- 署名：控件信息区显示 `<作者> · Unsplash`（纯文字，**不可点击**）。用户决定（2026-11-17）：当前仅个人演示、使用 Demo 配额、不发布，**暂不做跳转到照片页的链接**；正式发布前再补上带 `utm_source=shining_tab&utm_medium=referral` 的作者/照片页链接（约定，未实现）。用户点「下载原图」时额外请求一次 `links.download_location`（计入限额），自动轮换不触发。pageUrl 仍保存在 meta 中备用。

### 11.2 请求预算（核心约束：一次请求换 30 张候选）
| 规则 | 值 |
|---|---|
| 列表请求 | 见 §12.1（话题：`/topics/<slug>/photos`；关键词：`/search/photos`），每次 `per_page=30`，头 `Authorization: Client-ID <key>`、`Accept-Version: v1` |
| 候选缓存 | 每个查询把未用候选（仅元数据）存 `chrome.storage.local['unsplash_candidates:<query>']`，最多 90 条（淘汰规则见 §12.1）、24 小时过期；有足够未用候选时**不发请求** |
| 自我限流 | 记录最近请求时间戳（同一存储）：最近 60 分钟内已发 ≥ 30 次，或上次响应 `X-Ratelimit-Remaining` < 10 且距该响应不到 60 分钟 → 不发请求，抛 `Unsplash 请求接近每小时上限，稍后自动重试` |
| 下载 | 图片走 `urls.raw + '&w=3840&q=85&fm=jpg&fit=max'`（images.unsplash.com，不计入 API 限额） |
| 401 / 403 | `Unsplash Access Key 无效` / `Unsplash 请求被拒绝（可能已达上限）` |
| 元数据 | id=`us:<id>`，author=`user.name`，title=`alt_description`（首字母大写，无则 `description`，再无则空），pageUrl=`links.html`+utm，宽高=`width/height`，`downloadLocation` 存入 meta（下载原图时用） |
| 尺寸过滤 | 宽 < 3000 或 宽/高 < 1.3 的跳过 |

### 11.3 引擎改动（Claude，核心）
- `ImageSourceId`/`RemoteSourceId` 增加 `unsplash`；`sourceKeyOf` → `unsplash:<query 或 topic:wallpapers>`；`EngineConfig` 增加 `unsplashQuery?: string`、`unsplashKey?: string`；provider 上下文增加 `apiKey?`；meta 增加 `downloadLocation?`。
- 设置迁移：`wallpaper.unsplashTopic`（默认 `featured`）、`unsplashCustom`、`unsplashKey`（默认空串）。v3 `mode=unsplash` 仍迁到精选 4K·风景（迁移时没有 key）。

### 11.4 测试约束
- 单元测试/E2E 一律 mock Unsplash；**任何自动化测试不得请求真实 api.unsplash.com**。真实接口只由 Claude 手动验证，每轮 ≤ 3 次请求。

---

## 12. 挑图规则与"留住喜欢的壁纸"（F15–F18）

### 12.1 各来源怎么挑图（不再纯随机）
| 来源 | 挑图方式 | 用户可调 |
|---|---|---|
| Bing 每日 | 最近约 15 天，新→旧 | — |
| Unsplash · 话题 | `GET /topics/<slug>/photos?order_by=<popular|latest>&orientation=landscape&content_filter=high&per_page=30&page=<游标>`。**热门** = Unsplash 的人气排序（实测 Wallpapers 话题首页点赞多为数千），从第 1 页起依次往后翻；**最新** = 新上传优先 | 话题、排序 |
| Unsplash · 关键词 | `GET /search/photos?query=<词>&orientation=landscape&content_filter=high&order_by=relevant&per_page=30&page=<游标>`；每页结果按 `likes` 降序，丢弃 `likes < 20` | 关键词 |
| 精选 4K（Wallhaven） | `sorting=toplist&topRange=<1w|1M|1y>`，从第 1 页起依次翻页（不随机、不打乱）；其余参数同 §4 | 主题、排行范围 |
| 我的收藏 / 本地图片 | 按"最久没显示"优先轮换 | — |
- 共同质量过滤：宽 ≥ 3000（Wallhaven 已有 ≥3840）、宽/高 ≥ 1.3、单张 ≤ 12MB。
- **候选缓存**（Unsplash 与 Wallhaven 都适用）：一页取回的合格候选全部存入 `<source>_candidates:<sourceKey>`（≤90 条、24 小时过期；超出时先淘汰已下载/已知的 id，再淘汰最旧的，绝不先淘汰未下载的高排位候选），先用完缓存再翻下一页，保证按排行顺序逐张展示、不跳过同页剩余的图。
- **游标**：每个查询记录"下一页页码 + 总页数"，持久化在 `chrome.storage.local['wp_cursor:<sourceKey>']`（页面与后台共用；不可用时内存兜底）。翻到最后一页后回到第 1 页（已下载过的会被引擎排除，因此不会重复展示）。
- Unsplash 话题列表（slug → 名称）：`wallpapers` 壁纸（默认）、`nature` 自然、`travel` 旅行、`architecture-interior` 建筑、`textures-patterns` 纹理、`film` 胶片、`3d-renders` 3D、`street-photography` 街拍；另有 `自定义关键词`。
- Unsplash 排序：`热门`（默认）/ `最新`。Wallhaven 排行范围：`本周` / `本月`（默认）/ `今年`。
- Unsplash 请求预算沿用 §11.2：一次请求 = 30 张候选，候选缓存 + 自我限流（60 分钟 ≥30 次、或剩余 <10 时暂停）。

### 12.2 留住喜欢的壁纸
| 功能 | 入口 | 行为 | 文案 |
|---|---|---|---|
| **固定这张**（F17） | 右下角控件新增 🔒 按钮（在 ♡ 左侧）；右键菜单 `固定当前壁纸` / `取消固定`；设置 → 壁纸 → 更换频率下方 | 设置 `wallpaper.paused=true`：自动更换暂停（等同"不自动更换"），更换频率选项保留但置灰并显示 `已固定当前壁纸` + `取消固定` 按钮。手动「上一张/下一张」照常可用，固定状态保持（新显示的那张成为被固定的图）。切换来源时自动取消固定 | 固定：toast `已固定这张壁纸，不会自动更换`；取消：`已恢复自动更换`；按钮 title `固定这张壁纸` / `取消固定` |
| **收藏**（已有，补体验） | ♡ | 收藏的图永久保存、离线可用；第一次收藏时 toast `已收藏，可在 设置 → 壁纸 → 我的收藏 中查看或设为来源`，之后只 toast `已收藏` | 取消：`已取消收藏` |
| **最近显示**（F18） | 设置 → 壁纸 → 当前壁纸卡下方 `最近显示`（横向一行缩略图，最多 20 张，新→旧，可横向滚动） | 来自引擎：已显示过（lastShownAt>0）且仍有图片的图，按 lastShownAt 降序；点击 → 立即显示（若已固定则固定跟随）；悬停显示 ♡ 可直接收藏。空状态 `还没有历史记录` | — |
| 下载原图 | ⋯ 菜单 | 保存到磁盘 | — |
| 不喜欢 | ⋯ 菜单 | 拉黑并换下一张（已有） | — |
- GC 保留策略不变（最近显示的 30 张非收藏图会保留），因此"最近显示"里的图在被 GC 前都能找回；被 GC 的图不出现在列表里。

### 12.3 设置结构（壁纸分栏，按此顺序）
> ⚠️ 已被 §13.4 取代。
1. 当前壁纸卡（缩略图 + 标题/作者 + `收藏` `固定` `下一张` `下载原图`）
2. 最近显示（§12.2）
3. 来源（3×2：`Bing 每日` `Unsplash` `精选 4K` `我的收藏` `本地图片` `纯色渐变`）
4. 来源选项：Unsplash = Access Key 输入 + 话题胶囊 + 排序（热门/最新）；精选 4K = 主题胶囊 + 排行范围（本周/本月/今年）；其余同 §3.2
5. 更换频率（固定时置灰 + 提示）
6. 显示效果、缓存

### 12.4 持久化与引擎接口变化（Claude 负责核心部分）
- `WallpaperSettings` 新增：`paused: boolean`（默认 false）、`unsplashKey: string`、`unsplashTopic: string`（默认 `wallpapers`，或 `custom`）、`unsplashCustom: string`、`unsplashOrder: 'popular'|'latest'`（默认 popular）、`wallhavenRange: '1w'|'1M'|'1y'`（默认 1M）。
- `EngineConfig` 改为 `{ source, rotation, query: string, apiKey?: string }`：`query` 是 provider 自解析的查询串——wallhaven：`<关键词>|<range>`；unsplash：`topic:<slug>|<order>` 或 `search:<关键词>`。`sourceKey = <source>:<query>`（bing/local/favorites 不带 query）。
- `engineConfigFrom`：`rotation = paused ? 'manual' : rotation`。
- 引擎 `list` 增加 `{ recent: true, limit }`：返回 lastShownAt>0 且有图的项，按 lastShownAt 降序。
- `ProviderContext` 增加 `apiKey?: string`；provider 的游标/候选缓存/限流状态由 provider 自己持久化（`src/wallpaper/providerState.ts`：chrome.storage.local 读写 + 内存兜底，可注入以便测试）。

---

## 13. 统一壁纸体验（所有来源一致；取代 §3.1、§3.2 壁纸分栏、§12.3）

### 13.1 心智模型
- **来源** = 一个图库（Bing / Unsplash / 精选 4K / 我的收藏 / 本地图片）或一种颜色（纯色渐变）。
- 每个图库来源都有同一组**选项维度**：`内容`（看什么）+ `排序`（先看哪些），不支持的维度显示一行说明文字而不是隐藏（让用户知道"这里没有选项"）。
- 对**任何一张图片壁纸**都能做同一组**操作**：上一张 / 下一张 / 固定 / 收藏 / 下载原图 / 不喜欢；所有来源共享**最近显示**。
- 改**来源**或改**内容/排序**都等于"换一个图库"：立即从新图库取一张显示（已缓存则秒切，否则 `正在下载第一张…`，旧图保留到新图就绪），并自动取消固定。

### 13.2 各来源选项（设置 → 壁纸 → 来源选项）
| 来源 | 内容 | 排序 | 额外 |
|---|---|---|---|
| Bing 每日 | `地区` 胶囊：中国（zh-CN，默认）、美国（en-US）、英国（en-GB）、日本（ja-JP）、德国（de-DE）、法国（fr-FR）、澳大利亚（en-AU）。不同地区每天的图不同，标题为当地语言 | 说明文字 `按日期，最新优先（可回看约 15 天）` | — |
| Unsplash | `话题` 胶囊（§12.1 的 8 个 + `自定义`→关键词输入） | 分段：`热门`（默认）/ `最新`；关键词模式下说明文字 `按相关度与点赞数` | Access Key（未设置：输入框；已设置：`Access Key 已设置 · 修改`） |
| 精选 4K | `主题` 胶囊（§4 的 6 个 + `自定义`） | 分段：`本周热门` / `本月热门`（默认）/ `今年热门` | 说明 `图源 Wallhaven，仅 4K 及以上、安全内容` |
| 我的收藏 | 收藏网格（3 列，新→旧）：点击=显示；悬停 ♡=取消收藏 | 说明 `按最久未显示的顺序轮换` | 空状态 §3.2 原文 |
| 本地图片 | 本地网格（首格 `＋ 添加图片`，支持多选/拖入；悬停 ×=删除，需确认 `从本地图库删除这张图片？`） | 同上说明 | — |
| 纯色渐变 | 色板网格（12 款 + 自定义） | — | 无图片操作 |
- 每个远程来源（Bing/Unsplash/精选 4K）选项块底部有统一**状态行**：`已准备 N 张` / `正在下载…` / 红字 `上次更新失败：<原因>（<相对时间>） · 重试`；Unsplash 未填 key：`填写 Access Key 后开始下载`。

### 13.3 操作在各来源的可用性与措辞（页面控件、右键菜单、设置卡三处完全一致）
| 操作 | 图标 | Bing / Unsplash / 精选 4K | 我的收藏 | 本地图片 | 纯色 |
|---|---|---|---|---|---|
| 上一张 / 下一张 | ‹ › | ✓ | ✓ | ✓ | — |
| 固定这张 / 取消固定 | 🔒（Lock / LockOpen） | ✓ | ✓ | ✓ | — |
| 收藏 / 取消收藏 | ♡ | ✓ | ✓（取消后当前图继续显示到下次更换） | ✓（本地图也可加入收藏） | — |
| 下载原图 | ⋯ 菜单 | ✓（Unsplash 额外上报 download_location） | ✓ | ✓ | — |
| 不喜欢 | ⋯ 菜单 | `不喜欢这张`（拉黑并换下一张） | `移出收藏并换一张`（取消收藏+拉黑） | `从本地图库删除`（确认后删除并换下一张） | — |
| 壁纸设置… | ⋯ 菜单 | ✓ | ✓ | ✓ | 右键菜单里保留 |
- **页面控件**（右下角）：`[信息] ‹ › 🔒 ♡ ⋯`；信息 = `<主信息> · <来源名>`：Bing `标题 · Bing`（悬停显示版权原文）、Unsplash `作者 · Unsplash`（不可点击，§11.1）、精选 4K `分辨率 · Wallhaven`、本地 `文件名 · 本地图片`；收藏来源按图片自身出处显示。已固定时 🔒 为实心并常亮（不随空闲变淡）。
- **右键菜单**（桌面空白处，不放「不喜欢/删除」这类破坏性操作，它们只在 ⋯ 里）：`上一张壁纸` `下一张壁纸` `固定当前壁纸`/`取消固定` `收藏壁纸`/`取消收藏` `下载壁纸原图` ─ `壁纸设置…`（纯色来源只显示 `壁纸设置…`）。
- **toast 文案统一**：固定 `已固定这张壁纸，不会自动更换`；取消固定 `已恢复自动更换`；收藏 `已收藏`（首次附 `，可在 设置 → 壁纸 → 我的收藏 中查看`）；取消收藏 `已取消收藏`；不喜欢 `已隐藏这张壁纸`；本地删除 `已从本地图库删除`；下一张失败 `下一张壁纸获取失败：<原因>`；换图库下载失败 `新壁纸下载失败：<原因>，已保留当前壁纸`。

### 13.4 设置 → 壁纸 分栏（最终结构，自上而下）
1. **当前壁纸**卡：16:9 缩略图；第一行主信息；第二行 `<来源名> · <宽>×<高>` + 徽标 `已收藏` / `已固定`；按钮行（图标+文字，与页面控件同序同义）：`♡ 收藏` `🔒 固定` `› 下一张` `⋯`（下载原图 / 不喜欢…）。纯色来源：色块 + 名称，无按钮。
2. **最近显示**：横向一行缩略图（最多 20，新→旧，可横向滚动；当前那张带描边）；为空时整节隐藏。
3. **来源**：3×2 卡片，每张卡 = 图标 + 名称 + 一行副标题：`Bing 每日`/`每日一图 · 4K`，`Unsplash`/`摄影作品 · 热门`（动态，见 §13.6），`精选 4K`/`排行榜 · 4K+`，`我的收藏`/`N 张`，`本地图片`/`N 张`，`纯色渐变`/`12 款`。当前来源高亮。
4. **<来源名> 选项**：§13.2。
5. **更换**：`更换频率` 下拉；固定时下拉置灰，上方提示条 `已固定当前壁纸` + 按钮 `取消固定`。纯色来源整节隐藏。
6. **显示效果**：遮罩暗度、模糊（纯色来源隐藏）。
7. **存储**：`已缓存 N 张，共 X MB` + `清理缓存`。
- 抽屉宽 440px 不变；各节标题 13px 半粗、灰色、间距 24px；节内控件统一圆角 10px。

### 13.7 补充决定（M3 QA 后）
- 页面控件在**没有当前图**时：加载中显示 `壁纸下载中…`（首次加载与换图库都用这一句）；失败显示 `壁纸获取失败` + 按钮 `重试`（手动 refill + showFromSource）。设置内状态行仍为 `正在下载…` / `上次更新失败：…`。`正在下载第一张…` 不再使用。
- 编辑模式按钮位置：组件的按钮组在右上角外侧；快捷方式/文件夹（1×1）的 📌 在左上角、✕ 在右上角，避免压在图标上（2026-11-18 走查）。
- 编辑模式下，有多种样式的组件（时钟、天气）除 📌 固定、✕ 删除外再显示一个 `外观` 按钮（LayoutTemplate 图标，title `更改外观`），点击弹出与右键菜单相同的样式列表（走 changeVariant）。
- 下载原图文件名：本地图 `<标题>.<扩展名>`（去掉文件系统非法字符，空则 `shining-local`）；其它不变。
- 扩展 CSP `img-src` 增加 `https:`（快捷方式图标回退 `<img>` 不再被拦截；已保存的内联图标不受影响）。
- 版本号统一为 0.3.0（manifest、package.json；设置页脚读 manifest）。
- 备份结构说明：本地图片的收藏状态记录在 `local[].meta.favorite`，`favorites` 只放远程图；v1 的 `localWallpaper` 为对象 `{ type, dataUrl }`（v0.2 导出器格式）。

### 13.6 补充决定（T3b 预审答复）
| 问题 | 决定 |
|---|---|
| 远程来源状态行 `已准备 N 张` | N = 当前 sourceKey 下仍有图片的张数（`engine.list({sourceKey})`）；runtime 正在为该来源 refill / showFromSource 时显示 `正在下载…` |
| Unsplash Key 已设置 | 一行 `Access Key 已设置 · ••••<末4位>` + `修改` 按钮，点击后才出现输入框；key 变化后仅当 `current===null` 或 `status==='error'` 时触发一次 showFromSource |
| 当前壁纸卡第一行 | 主信息不带来源后缀（标题/作者/分辨率/文件名）；第二行 `<来源名> · <宽>×<高>` + 徽标；纯色卡显示预设名，自定义色 `自定义颜色` |
| 右键菜单 | 保留 `添加网页快捷方式`、`添加组件` 等非壁纸项；壁纸块按 §13.3；`壁纸设置…` 取代原来的通用 `设置` |
| 不喜欢/删除后无下一张 | 只显示 §5.6 空池文案，不显示成功 toast；`reportUnsplashDownload` 失败静默 |
| Unsplash 来源卡副标题 | 动态：`摄影作品 · 热门` / `摄影作品 · 最新` / 关键词模式 `摄影作品 · <关键词>` |
| 首次收藏提示 | 任何入口首次收藏都触发 |
| 换图库自动取消固定 | 在 store 的 `setWallpaperSettings` 中，仅当 source / bingMarket / unsplashTopic / unsplashCustom / unsplashOrder / wallhavenTopic / wallhavenCustom / wallhavenRange 变化时 `paused=false` |

### 13.5 持久化补充
- `WallpaperSettings` 增加 `bingMarket: string`（默认 `zh-CN`）。Bing 的 `EngineConfig.query = <market>`，sourceKey `bing:<market>`；`zh-CN` 用 `cn.bing.com`，其它地区用 `www.bing.com`。
- 收藏首次提示是否已出现：localStorage `shining_fav_hint_shown`（非持久设置）。
