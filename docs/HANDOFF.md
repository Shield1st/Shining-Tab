# HANDOFF：v0.3 重构（壁纸 / 可读性 / 组件 / 网格）

> 权威文档：`docs/redesign/PRD.md`、`DESIGN.md`、`ACCEPTANCE.md`；开发命令与坑：`docs/DEV.md`。
> 下次会话：用户会开新会话做新任务；先读本文件和 DESIGN 相关章节。

## 当前状态（2026-11-17）
| 里程碑 | 内容 | 状态 |
|---|---|---|
| M1 | 壁纸引擎 + 来源 + 轮换 + 预取、文字主题/标签可读性、设置分栏、备份 v2 | ✅ Claude 验收（单测 56、E2E 7 场景、真实网络 Bing UHD / Wallhaven 4K 实测） |
| M2 | 网格几何 + placement 接入（T2a）；时钟/天气/搜索重做（T2b） | ✅ Claude 验收 |
| M2.5 | Unsplash + 挑图规则 + 固定/最近显示 + 统一壁纸体验（DESIGN §11–§13） | ✅ Claude 验收（单测 95、E2E 10 场景） |
| M3 | 打磨、QA、交叉审查、用户试用 | ✅ 审查 16 条 + QA 11 条已分诊修复（B1–B17）；单测 110、E2E 37 全绿（Claude 重跑）；待用户试用 |

## v0.3.1（2026-11-17 用户反馈）
- 16 列网格 + 图标大小只缩放图标（gridMetrics/placement，Claude）；迁移 v5 右移 2 列；搜索宽度短/中/长 + 搜索按钮；天气去自动定位、简约样式默认（Claude 设计实现）；时钟去问候语。单测 113、E2E 38 全绿（Claude 重跑）。
- 天气接口需代理规则：`api.open-meteo.com`、`geocoding-api.open-meteo.com`（见 docs/DEV.md 外部域名表）。

## v0.3.2（2026-11-18）
- 设置抽屉统一版式：公共组件 `src/components/settings/ui/*`（SettingsSection/Row/Block、轨道式 SegmentedControl、ChipGroup、StatusRow），规范 DESIGN §7.0，`settings-spacing` E2E 逐项测量（浅/深主题）。
- 天气：删除"卡片"样式（只剩简约）；数据"先旧后新"缓存（`weather_cache:*` 于 chrome.storage.local，页面与后台共用）、60 分钟刷新、后台 alarm + onStartup 预取、12 秒超时、无缓存时明确状态（获取中/失败+原因+重试/未设置城市）、跨天标签 昨天/今天/周X、>6 小时显示 `· N小时前`（不做悬停时间）。DESIGN §10.4.1。
- 版本号 0.3.1（manifest/package）；单测 119、E2E 40 场景全绿（Claude 2026-11-18 重跑）。
- 天气请求超时 12 秒 → 60 秒（用户慢网络约 30 秒才返回；用户测试确认没问题，2026-11-18）。
- 天气旧数据不更新修复（2026-11-17，Claude 实现，omp 写测试 R1–R8 + E2E push/alarm/clock）：失败退避重试 15s/30s/1/2/5/15 分钟（同日按用户反馈由 2/5/10/15 分钟缩短）、online/可见时立即重试、storage.onChanged 推送、60 秒走字、onStartup 补建 alarm。待用户实测。
- 视觉走查（2026-11-18，Claude 亲自改）：设置抽屉滚动条不再贴内容（滚动区延伸到抽屉右缘 + `scrollbar-gutter: stable`，右边距恒 24px、内容距滚动条 16px，settings-spacing 加断言）；搜索框引擎按钮悬停改为内缩胶囊；搜索分栏改分段控件 + 胶囊组；纯色渐变缩略图名称标签加深；数据分栏说明去掉多余空格；编辑模式快捷方式 📌/✕ 分到左右上角；页码栏禁用的 −/+ 在深色下可见。单测 133、E2E settings-spacing/settings/widgets/smoke/grid/v031/wallpaper-ux/qa-search-custom/qa-widgets-search 通过（qa-widgets-search 农历断言改为不依赖日期）。
- 边距溢出修复（2026-11-18，Claude）：滚动区改为横跨整个抽屉（`-mx-6 pl-6 pr-4`），裁切边在抽屉边缘；缩略图/色块描边与选中框改为内描边（`thumbFrameClass`），去掉选中放大；settings-spacing 新增"所有元素不越过 24px 边距"检查（已验证能抓到旧问题）。单测 133、E2E 14 个相关场景通过。

## 已确认的项目规则
规则正文只放在 `.trellis/spec/`（每次会话都会加载），这里只列出入口：
- 备份与可移植性（不用 manifest `key`）：[state-management.md](../.trellis/spec/frontend/state-management.md) 中的 Backup / restore contract
- 设置抽屉的版式组件，以及"截图量间距"才算完成：[component-guidelines.md](../.trellis/spec/frontend/component-guidelines.md) 中的 Settings drawer spacing
- 外部域名登记（规则代理）、Unsplash 用法、测试命令：[quality-guidelines.md](../.trellis/spec/frontend/quality-guidelines.md)
- 功能层面的决定（如天气只保留简约样式、只手动设置城市）以 [DESIGN.md](redesign/DESIGN.md) 为准

## 核心模块（Claude 维护，omp 不得修改）
- `src/wallpaper/{types,db,engine,rotation,colorPresets}.ts`
- `src/store/migrations.ts`（persist v5 迁移：16 列右移、搜索宽度推断、布局修复；merge 每次加载规范化）
- `src/layout/placement.ts`、`src/layout/gridMetrics.ts`

## omp 任务名对应
| 任务名 | 内容 | 状态 |
|---|---|---|
| t0-infra | vitest + E2E 工具 + DEV.md | done |
| t1a-backend | providers/analyze/session/tone/index/background/备份 v2 + 单测 | done |
| t1b-ui | runtime/壁纸层/控件/设置分栏/标签/E2E | done |
| t2a-grid | 网格几何 + placement 接入 | done（Claude 验收）|
| t2b-widgets | 时钟/天气/搜索 + 组件分栏 | done（Claude 验收；农历改为传统写法由 Claude 修） |
| t3a-providers | Unsplash / Wallhaven 排行游标 / Bing 地区 / 请求预算 | done（Claude 验收；Wallhaven 候选缓存 bug 已修；真实 Unsplash 实测 1 次请求） |
| t3b-wallpaper-ux | 统一壁纸体验（DESIGN §13）：控件、菜单、设置壁纸分栏、固定、最近显示 | done（Claude 验收；卡片来源行由 Claude 修） |
| m3-review | 交叉审查（只读） | done |
| m3-qa | 探索式 QA（只读，结果 docs/qa/2026-11-17.md） | done |
| m3-fix1 | B1–B17 修复批次 | done（Claude 验收；B1 修复前未复现，保护照常落地） |

## Claude 已改的核心接口（M2.5）
- `EngineConfig.query`/`apiKey` 取代 `wallhavenQuery`；`sourceKeyOf` = `<source>:<query>`；新来源 `unsplash`；`list({recent,limit})`；`migrations.ts` 新字段（paused、bingMarket、unsplash*、wallhavenRange）与 `resolveEngineQuery`。

## 验收时 Claude 自己修过的
- `src/store/layoutStore.ts`：persist `merge` 每次加载都跑 `migrateLayoutState` 规范化（部分 v4 状态会导致页面打不开）。
- `src/wallpaper/presentation.ts`：当前壁纸卡来源行按图片自身出处显示，Wallhaven 不重复分辨率。
- `src/widgets/clock/clockText.ts`：农历日改传统写法（初九/廿一/三十）。
- `src/wallpaper/runtime.ts`：旧本地壁纸迁移加 Web Lock + 仅成功才写标记（多标签同时恢复会重复导入）。
- `src/widgets/WeatherWidget.tsx`：临时 eslint-disable（M2 重写时删除）。

## M3 范围说明
- 用户确认（2026-11-17）：网络可直连 Google，现有快捷方式图标清晰，体验无问题 → **不做**图标获取改造/批量刷新图标。

## 约定（未实现）
- Unsplash 作者/照片页跳转链接：插件正式发布前补上（DESIGN §11.1）。当前仅 Demo 配额个人使用。

## 未决 / 待用户
- 主观体验（4K 清晰度、配色、可读性）待用户持续试用反馈。
- 全部改动**未提交 git**（用户未要求）；`dist/` 为最新构建，用户需复制到 Edge 实际加载目录并点「重新加载」。
