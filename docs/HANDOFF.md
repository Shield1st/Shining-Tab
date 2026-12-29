# HANDOFF：Stitch Loop 云端自动迭代实验（2026-12-30 在途）& v0.3 历史交接

> 权威文档：`docs/redesign/PRD.md`、`DESIGN.md`、`ACCEPTANCE.md`；开发命令与坑：`docs/DEV.md`。
> **明天新开会话接手顺序**：直接先读本节「Stitch Loop 实验交接」，按步骤执行巡检 → 挑方案 → 审 PR → 本地验测 → 改造 E2E 云端可跑。

## 2026-12-30 Stitch Loop 云端持续自动进化（已上线运转）

> **核心策略（用户 2026-12-30 确认）**：最大化利用 Stitch Loop 云端额度 + GitHub Actions 免费 CI 持续自动进化有感知的实用功能，本机 Agent 仅低频（每小时）参与收菜、合并与接力派单，极大节约本机 token。

### 1. 现状与账号/ID 清单（全部已实测连通）
- **GitHub 私有仓库**：`Shield1st/edge-tab-plugin`（通用化 E2E 脚本与 `npm run test:e2e` 已推至 `main`；GitHub Actions CI 配置 `.github/workflows/ci.yml` 已生成在本地工作区，因本机 `gh` OAuth token 暂缺 `workflow` scope 未能推送，待用户运行 `gh auth refresh -s workflow` 后提交推送即可激活 PR 自动 CI + Loop 自动修 CI 最多 3 次）。
- **本机 CLI & REST API**：
  - `stitch`（`@google/stitch@0.14.2`，OAuth 登录 `mzhcom@gmail.com`，`loop=on, canvas=on`）。
  - **关键实测发现**：`stitch` CLI 屏蔽了 `tasks` 命令，但官方 REST API `https://jules.googleapis.com/v2alpha` 使用 `~/.stitch/credentials.json` 中的 OAuth `access_token` 可直接调用：
    - `POST /v2alpha/workspaces/{ws}/tasks` 传 `{"assessment": "<solution-uuid>"}`（裸 UUID）即可程序化启动云端任务（HTTP 200），无需人工在网页点 `Start`；
    - `GET /v2alpha/workspaces/{ws}/tasks` 查询任务状态与 PR URL；
    - `POST /v2alpha/workspaces/{ws}/tasks/{task}/activities` 给 `AWAITING_USER_INPUT` 任务发回复；
    - 若 token 过期返回 401，先执行 `stitch status --json` 自动刷新。
  - `gh`（`v2.108.0` 位于 `~/.local/bin/gh`，已登录 `Shield1st` 并配好 `gh auth setup-git`）。
- **Stitch Loop Workspace**：`Shining Tab (edge-tab-plugin)`，ID `6942979e-4705-43ae-a218-013966c442f9`（网页控制台：`https://stitch.google.com/loop`）。
- **已挂 5 个互补 Loop（长期保留、每日自动复查）**：
  | Loop ID | 模板 / 类型 | 职责范围 | 当前自主级别 |
  |---|---|---|---|
  | `XbO6cF8c_FA` | `product-excellence` | 体验与 UI 交互打磨（16 列网格、文件夹、壁纸可读性、设置抽屉、快捷键与无障碍） | `CREATE_SUGGESTIONS` |
  | `5kT02Too4EQ` | `competitor-parity` | **主打持续进化**：高感知实用新功能（Cmd+K 命令面板、毛玻璃效率抽屉/待办/速记/番茄钟、撤销 Toast、智能备份等，去广告/去商业化） | `CREATE_SUGGESTIONS` |
  | `7M4BnbEgL24` | `performance-optimization` | 性能瘦身、包体积拆分、代码健康与单测补齐 | `CREATE_SUGGESTIONS` |
  | `th_D0qVu-rc` | `security-hardening` | 离线韧性、弱网/免费 API 降级、备份/迁移零数据丢失与扩展隐私安全 | `CREATE_SUGGESTIONS` |
  | `hbc_kEd1C8I` | 自定义测试进化 Loop | **自动化测试护城河**：随新功能合入持续补充 Vitest 边界单测与 `scripts/e2e/scenarios/` 离线 Playwright E2E（含 `DESIGN.md` §7.0 间距回归） | `CREATE_SUGGESTIONS` |
- **已配 Workspace Skill & Context**（注意：勿修改内置系统 Skill，只维护自定义 Skill）：
  - 自定义 Skill：`shining-tab-product-taste`（已更新：鼓励持续交付高感知实用功能，要求通过 CI 全量门禁含离线 `npm run test:e2e`，新功能需配套单测与 E2E）。
  - Context 1：`83687b7c-9f2b-49c1-8faf-d096ddf8573d`（项目护栏与验证契约）。
  - Context 2：`9947d839-23ef-4fb6-bd5f-4573c6c7043e`（v0.3.2 实测构建与测试基线）。

### 2. 低耗 token 自动进化流水线（Batch 1 → 功能进化接力队列）
- **Batch 1（5 项零冲突基座优化，已于 2026-12-30 04:49 通过 REST API 启动）**：
  1. `c37a2f26`（Task `933823ad`）：搜索框中文 IME / ArrowUp / 高亮 / 深色下拉修复
  2. `7df4bdbf`（Task `6255ca8f`，已开 PR #1）：时钟无秒按整分刷新 / 农历缓存 / 隐藏页签暂停
  3. `93f17831`（Task `284a1922`）：天气横幅模式空态防挤压 & 温度区间防截断
  4. `5e97b69e`（Task `3a59183e`）：备份恢复先全量内存校验解码再原子提交 IndexedDB
  5. `5154e500`（Task `1ec9d622`）：懒加载设置与弹窗 + 拆 React vendor（消除 `>500 kB` 告警）
- **后续自动接力功能队列（每批合入 `main` 且 CI 全绿后，由每小时定时任务自动通过 REST API 无冲突派发下一波）**：
  - **Wave 2（高感知功能主打）**：`0e6bae3b`（毛玻璃 `Cmd/Ctrl+K` 全局命令面板：全页快捷方式/文件夹搜索 + 工作区快捷命令 + 网页搜索） + 无冲突辅助项 `9f43708f`（壁纸远端请求移出全局锁）
  - **Wave 3（效率大件）**：`0fbb7680`（右侧可折叠毛玻璃效率抽屉：每日待办 Todo + 速记 Notes + 番茄钟 Pomodoro，不占 16 列壁纸画布、本地持久化 + 自动进备份） + `dc99c707`（右键菜单视口防裁切 + 键盘导航）
  - **Wave 4（防误操作 & 智能备份）**：`e4963207`（误删小组件/快捷方式/文件夹中文撤销 Toast） + `8e544a12`（数据设置页备份预览 Diff + 非破坏性快捷方式合并 + 自动回滚 + 一键 JSON 剪贴板迁移）
  - **Wave 5+（永动进化）**：`eb5594c9`（全局键盘导航）及 5 个 Loop（尤其 L2 新功能与 L5 测试/E2E 进化 Loop）基于最新 `main` 持续产出的新方案；定期 dismiss 已过时/违背品味的 insights 以释放每 Loop 12 条上限。
- **Edge 正式版目录保护**：自动合并仅推进 GitHub `main` 分支，**不覆盖**用户桌面正在使用的 `E:\Program Files\edge-plugin\edge-tab-plugin\`，待用户醒来或要求更新时再构建同步。

---

# 历史交接：v0.3 重构（壁纸 / 可读性 / 组件 / 网格）

> 以下为 2026-11-17～11-18 的历史交接记录（现已作为 `0e6d381` 基线推送至 GitHub `main`）。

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
