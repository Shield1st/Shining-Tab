# 验收用例：Shining Tab v0.3

> 测试名必须包含用例 ID。单元测试用 vitest + fake-indexeddb（引擎通过 `createWallpaperEngine` 注入假依赖）；E2E 用验收工具（Playwright 加载 `dist`）。
> 「U」=单元/集成测试，「E」=E2E 截图/断言，「H」=用户试用。

## M1：壁纸、可读性、设置

| ID | 场景 | 前置 | 操作 | 期望结果 | 优先级 | 类型 |
|---|---|---|---|---|---|---|
| W-01 | 首次加载 | 空库，provider 返回 3 个候选 | resolveOnLoad → refill | refill 后队列 3 个 id；`next()` 返回其中第一个，meta 含 avgColor/lumaCenter | P0 | U |
| W-02 | 每个新标签页 | 库中同来源 ≥2 张，rotation=tab | 连续 resolveOnLoad 2 次 | 两次 currentId 不同 | P0 | U |
| W-03 | 每次启动浏览器 | rotation=session | resolveOnLoad(isNewSession=false) ×2，再 (true) | 前两次 currentId 不变；第三次改变 | P0 | U |
| W-04 | 每天 | rotation=daily，lastRotatedAt=昨天 23:59 | now=今天 00:01 resolveOnLoad；再次调用 | 第一次改变，第二次不变 | P0 | U |
| W-05 | 每小时 | rotation=hourly | lastRotatedAt=now−3599s / now−3600s | 前者不变 / 后者改变 | P1 | U |
| W-06 | 不自动 | rotation=manual，有当前图 | resolveOnLoad | 不变；无当前图时会选一张 | P0 | U |
| W-07 | 离线 | provider 抛错，库中有 1 张当前图 | refill | 返回失败；failures[key].count=1，message 非空；currentId 不变；再次 refill（非 manual）在退避期内返回 `backoff` | P0 | U |
| W-08 | 并发预取 | lock 已被占用 | refill | 返回 `busy`，provider 未被调用 | P0 | U |
| W-09 | 上一张/下一张 | 已显示 A→B→C | previous, previous, next | 依次 B、A、B；previous 在栈空时返回 null | P0 | U |
| W-10 | 收藏 | 当前 A | setFavorite(A,true)；来源 favorites；clearCache | A 仍在库；favorites 来源只轮换收藏 | P0 | U |
| W-11 | 不喜欢 | 当前 A，队列有 B | ban(A) → next | 当前 B；A 的 blob 被删；provider 再次返回 A 时不会下载 A | P0 | U |
| W-12 | GC | 35 张非收藏已显示图 | refill 结束 | 剩余非收藏、非当前、非队列图 ≤30；收藏、本地、当前、队列中的图都在 | P0 | U |
| W-13 | Bing 排序 | 队列 [20261110]，新候选 20261116 | refill | 队列首为 `bing:20261116` | P1 | U |
| W-14 | Bing provider | mock fetch 返回样例 JSON | listCandidates | downloadUrl 以 `_UHD.jpg` 结尾，请求带 `mkt=zh-CN`，publishedAt=startdate，顺序新→旧 | P0 | U |
| W-15 | Wallhaven provider | mock 返回含 file_size=13MB 的条目 | listCandidates | 该条被过滤；URL 含 `atleast=3840x2160`、`purity=100`、`categories=100` | P0 | U |
| W-16 | 本地图片 | 空库 | addLocalImages([a,b])；来源 local；next ×2 | 两张都显示过；remove(当前) 后自动切到另一张 | P0 | U |
| W-17 | 来源切换 | 来源 bing 已缓存；wallhaven 无缓存 | showFromSource(wallhaven) | 先现下载 1 张并显示；provider 失败时返回 null 且 currentId 仍为 bing 图 | P0 | U |
| W-18 | 迁移 v3→v4 | v3 状态：mode=unsplash / preset gradient-purple / local / bing | migrate | 分别得到 wallhaven+landscape / color+极光 / local / bing；无 bingCache 等字段；无重叠的 pages 值不变；有重叠/越界/缺尺寸的项被修复（见 G-06）；widgets 填默认值 | P0 | U |
| W-19 | 旧本地壁纸迁移 | 旧 IDB keyval-store 有 local-wallpaper | 页面加载 | 本地图库有 1 张且为当前图；旧键已删除 | P0 | E |
| W-20 | 持久化体积 | 显示过 Bing 图后 | 读 chrome.storage.local 的 `shining-layout-storage` | 长度 < 64KB，不含 `data:image` | P0 | E |
| W-21 | 会话判定 | 两个标签同时首次加载（模拟） | 并发调用 isNewBrowserSession ×2 | 恰好一个返回 true | P0 | U |
| W-22 | 备份 v2 | 本地图 2 张、收藏 1 张 | 导出 → 清空 → 导入 | 本地图 2 张恢复（字节一致）；收藏元数据恢复且 favorite=true；v1 备份导入后本地图库有 1 张 | P0 | U/E |
| L-01 | 自动文字主题 | lumaCenter=0.8, dim=0 / 0.2, dim=0 / 0.8, dim=40 | resolveTone | dark / light / light（0.48） | P0 | U |
| L-02 | 手动文字主题 | labelStyle=light，亮图 | resolveTone | light；pill 模式标签有胶囊底 | P0 | U/E |
| L-03 | 可读性截图 | 纯白图、纯黑图、雪景亮图 | 渲染快捷方式网格 | 截图中标签文字可辨（人工核对）；DOM 上标签 color 分别为 #18181b/#ffffff/#18181b | P0 | E |
| S-01 | 设置分栏 | — | 打开设置 | 分栏 `壁纸 外观 搜索 数据`；默认壁纸 | P1 | E |
| S-02 | 遮罩/模糊 | — | 拖动滑块到 40% / 10px | 遮罩层 opacity 0.4；图片层 blur(10px)；刷新后保持 | P1 | E |
| S-03 | 清理缓存 | 有下载图 + 收藏 | 清理缓存 → 确认 | 统计张数减少；收藏、本地仍在 | P1 | E |

## M2：网格与组件

| ID | 场景 | 前置 | 操作 | 期望结果 | 优先级 | 类型 |
|---|---|---|---|---|---|---|
| G-01 | 网格指标 | — | computeGridMetrics(2560,1440,'md') / (1280,720,'md') / (2560,1440,'lg') | S=84,gap=24,width=1272 / S=min(84, floor((1280−96−264)/12)=76, floor((720−168−168)/8)=48)=48 / S=96,gap=28 | P0 | U |
| G-02 | 切样式原位 | 时钟 (0,0) 2×2，右侧 (2,0) 空 | 切 wide 4×2 | 时钟 x=0,y=0,w=4,h=2 | P0 | U |
| G-03 | 切样式需挪位 | 时钟 (0,0) 2×2，(2,0) 有快捷方式 | 切 wide | 时钟移到最近空位，无重叠 | P0 | U |
| G-04 | 切样式放不下 | 页满 | 切 wide | 布局不变，toast `当前页空间不足，无法切换为该样式` | P0 | U |
| G-05 | 固定跨页冲突 | 第 2 页 (0,0) 有项，第 1 页 (0,0) 项固定 | 固定 | 固定项移到对两页都空的位置；所有页无重叠 | P0 | U |
| G-06 | 加载修复 | 持久化数据有两项重叠、一项 x+w>12、一项缺 w/h | 迁移 | 无重叠、全部在 12 列内、缺尺寸按类型补齐 | P0 | U |
| G-07 | 不变量 | 随机 200 步操作序列（新增、切样式、固定/取消、删除、换页；固定随机种子） | 每步后检查 | 每页可见布局无重叠且在网格内 | P0 | U |
| G-08 | 2560×1440 截图 | 默认布局 + 8 个快捷方式 + 表盘时钟 + 预报天气 | 截图 | 时钟为正圆、未被遮挡；网格居中 | P0 | E |
| C-01 | 农历 | 2026-11-16 | 格式化 | `十月初八`（以 Intl 输出为准，断言不含年份、含"月"） | P1 | U |
| C-02 | 12 小时制 | 15:05 | 极简样式 | 显示 `3:05` 和 `下午` | P1 | U |
| C-04 | 三种样式不溢出 | S=48 与 S=96 | 渲染 | 时钟内容的 scrollWidth/Height ≤ 容器尺寸 | P0 | E |
| WE-01 | 天气码映射 | 0, 3, 61, 75, 95 | 映射 | 晴/阴/小雨/大雪/雷阵雨 + 对应背景组 | P1 | U |
| WE-02 | 天气缓存 | 缓存 10 分钟前 | 加载 | 不请求网络；40 分钟前 → 请求 | P1 | U |
| WE-03 | 无位置 | 定位被拒 | 渲染 | 显示 `设置城市` 按钮 | P1 | E |
| WE-04 | 城市搜索 | route 地理编码 fixture | 搜索"杭州"选第一项 | widgets.weather.city.name='杭州'，locationMode='city' | P1 | E |
| SE-01 | 框内切引擎 | 引擎 google | 点引擎按钮 → 选 百度 | general.searchEngine='baidu'；输入 `abc` 回车打开 `https://www.baidu.com/s?wd=abc` | P0 | E |
| SE-02 | 网址直达 | — | 输入 `github.com` 回车 / `hello world` 回车 | 打开 `https://github.com` / 搜索 | P0 | U |
| SE-03 | 联想键盘 | route 百度联想 fixture | 输入 `re`，↓↓，Enter | 搜索第 2 条联想词 | P1 | E |
| SE-04 | 联想竞态 | 第一次请求慢、第二次快 | 连续输入 | 只显示第二次结果 | P1 | U |
| SE-05 | `/` 聚焦 | 焦点在 body | 按 `/` | 搜索框获得焦点，输入框内无 `/` | P1 | E |

## Unsplash

| ID | 场景 | 前置 | 操作 | 期望结果 | 优先级 | 类型 |
|---|---|---|---|---|---|---|
| U-01 | 请求参数 | mock fetch | listCandidates（`topic:wallpapers|popular` / `search:mountain lake`） | 前者请求 `/topics/wallpapers/photos` 且含 `order_by=popular`、`orientation=landscape`、`content_filter=high`、`per_page=30`、`page=1`；后者请求 `/search/photos` 含 `query=mountain%20lake`、`order_by=relevant`；头含 `Client-ID <key>` | P0 | U |
| U-02 | 候选缓存省请求 | 第一次返回 30 条 | 连续 listCandidates(limit=3) ×5 | fetch 只被调用 1 次；5 次返回的 id 互不重复；顺序与接口返回顺序一致（热门在前） | P0 | U |
| U-03 | 自我限流 | 最近 60 分钟已记录 30 次请求 | listCandidates | 不调用 fetch，抛出 `Unsplash 请求接近每小时上限，稍后自动重试` | P0 | U |
| U-04 | 低余量 | 上次响应 X-Ratelimit-Remaining=9 | 10 分钟后 listCandidates | 不调用 fetch | P0 | U |
| U-05 | 无 key | unsplashKey='' | 选 Unsplash 来源 | 显示 key 输入框与 `填写 Access Key 后开始下载`；不发任何请求；壁纸保持 | P0 | U/E |
| U-06 | 401 | mock 401 | refill | failures 记录 `Unsplash Access Key 无效` | P1 | U |
| U-07 | 下载地址与过滤 | mock 含 2000 宽、竖图、正常图各 1 | listCandidates | 只返回正常图；downloadUrl 含 `w=3840&q=85&fm=jpg&fit=max` | P0 | U |
| U-08 | 署名 | 当前为 Unsplash 图 | 看控件 | 显示 `<作者> · Unsplash`；该文字不是链接（无 href、点击不打开新页面） | P1 | E |
| U-09 | 下载原图触发统计 | 当前为 Unsplash 图 | 点下载原图 | 请求一次 download_location（mock） | P2 | E |

## 挑图与保留（F15–F18）

| ID | 场景 | 前置 | 操作 | 期望结果 | 优先级 | 类型 |
|---|---|---|---|---|---|---|
| K-01 | 游标翻页 | 第 1 页候选已用完 | listCandidates | 请求 `page=2`；游标持久化后新建 provider 实例仍从 page=2 继续 | P0 | U |
| K-02 | 翻到底回第 1 页 | 游标=总页数且已用完 | listCandidates | 请求 `page=1` | P1 | U |
| K-03 | 关键词按点赞 | search 返回 likes [5, 300, 40] | listCandidates | 顺序 300、40；likes=5 被丢弃 | P1 | U |
| K-04 | Wallhaven 排行 | range=1w | listCandidates ×2 | 第 1 次 `sorting=toplist&topRange=1w&page=1`，第 2 次（第 1 页已用完）`page=2`；结果不打乱 | P0 | U |
| K-05 | 固定 | rotation=tab，paused=true | 连续加载 2 次 | currentId 不变 | P0 | U |
| K-06 | 固定后手动切换 | paused=true | next | currentId 改变；paused 仍为 true | P0 | U/E |
| K-07 | 切换来源取消固定 | paused=true | 选另一个来源 | paused=false | P1 | E |
| K-08 | 最近显示 | 依次显示 A、B、C；C 当前 | list({recent:true}) | [C, B, A]（有图的才返回）；E2E：设置中点 A → 当前为 A | P0 | U/E |
| K-09 | 固定按钮 | — | 点 🔒 | toast `已固定这张壁纸，不会自动更换`；按钮变为已固定样式；更换频率下拉置灰并显示 `已固定当前壁纸` | P0 | E |
| K-10 | 首次收藏提示 | 从未收藏过 | 点 ♡ 两次（收藏、取消）再收藏 | 第 1 次 toast 含 `设置 → 壁纸 → 我的收藏`；第 3 次只显示 `已收藏` | P2 | E |

## 统一体验（§13）

| ID | 场景 | 前置 | 操作 | 期望结果 | 优先级 | 类型 |
|---|---|---|---|---|---|---|
| X-01 | 改排序=换图库 | Unsplash 热门，已固定 | 切到 最新 | 立即显示新图库的图（或 `正在下载第一张…`，旧图保留）；paused=false | P0 | E |
| X-02 | ⋯ 菜单措辞 | 分别以 Bing / 我的收藏 / 本地图片 为来源 | 打开 ⋯ | 第三项分别为 `不喜欢这张` / `移出收藏并换一张` / `从本地图库删除` | P0 | E |
| X-03 | 本地删除确认 | 本地来源 2 张 | ⋯ → 从本地图库删除 → 取消；再 → 确认 | 取消时不变；确认后库剩 1 张且已显示另一张，toast `已从本地图库删除` | P1 | E |
| X-04 | Bing 地区 | bingMarket=en-US | listCandidates | 请求 `www.bing.com/HPImageArchive.aspx` 且 `mkt=en-US`；sourceKey=`bing:en-us`（sourceKey 统一小写）；zh-CN 时用 `cn.bing.com` | P0 | U |
| X-05 | 信息格式 | Bing / Unsplash / 精选 4K / 本地 各一张 | 看控件信息 | `标题 · Bing` / `作者 · Unsplash` / `3840×2160 · Wallhaven` / `文件名 · 本地图片`；均无 href | P1 | E |
| X-06 | 纯色右键菜单 | 纯色来源 | 桌面右键 | 只有 `壁纸设置…` 一个壁纸相关项 | P1 | E |
| X-07 | 设置结构 | Bing 来源 / 纯色来源 | 打开壁纸分栏 | 节标题顺序：当前壁纸、最近显示（有历史时）、来源、Bing 每日 选项、更换、显示效果、存储；纯色时无 更换、显示效果 两节 | P1 | E |
| X-08 | 固定常亮 | 已固定 | 鼠标离开控件 3 秒 | 🔒 按钮不透明度 1（其它按钮回到 0.6） | P2 | E |

## 用户试用清单（H）
- 4K 下 Bing / 精选 4K 的清晰度和整体观感。
- 「每次启动浏览器」更换是否符合预期。
- 各种壁纸下快捷方式标签、时钟文字的可读性。
- 纯色渐变 12 款是否好看。

## 用例追溯（omp 在报告中填写，Claude 核对）
| 用例 ID | 测试名 | 结果 |
|---|---|---|
