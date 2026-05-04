# brainstorm: 网站图标文件夹与搜索增强

## Goal

为新标签页的快捷网站区增加更接近 iOS / Edge 的组织与检索能力：支持把多个网站快捷方式收纳进文件夹，改善裂图 favicon 的显示体验，并允许用户配置自定义搜索引擎模板。

## What I already know

* 当前快捷方式是 `shortcut` 组件，数据主要存于 `src/store/layoutStore.ts` 的 `pages` 中。
* 当前拖拽能力由 `react-grid-layout` 提供，编辑态下允许拖动网格项，但还没有“拖到另一个快捷方式上生成文件夹”的逻辑。
* 当前快捷方式图标优先级是 `base64Icon > iconUrl > Google favicon 服务 > 站点 /favicon.ico > 首字母`，但现在只靠 `onError` 判定失败，无法识别“成功加载但视觉上已损坏/裂开”的图片。
* 添加/编辑快捷方式弹窗已支持保存 `base64Icon`，但还没有手动上传图标、手动切回首字母、图标模式切换等能力。
* 当前搜索引擎配置只支持 `google / bing / baidu / duckduckgo` 四个固定值，设置入口在 `src/components/SettingsPanel.tsx`，搜索执行逻辑在 `src/widgets/SearchWidget.tsx`。
* 扩展已有 `http/https` host 权限，可请求站点 favicon 与第三方图标服务。

## Assumptions (temporary)

* 文件夹先只面向“网站快捷方式”，不包含天气、时钟、搜索等其他组件。
* 文件夹在 MVP 中按 1x1 网格项设计，点击后在当前页打开内容面板。
* 裂图 favicon 的 MVP 先以“自动兜回首字母/文字图标”为主，不优先做手动上传入口，除非用户明确希望把图标个性化编辑纳入同一版。
* 自定义搜索引擎采用 URL 模板形式，用户输入包含 `%s` 占位符的地址，搜索时用编码后的关键词替换 `%s`。
* 自定义搜索引擎首版只支持单个“自定义”模板，和现有预设引擎并列，由用户选择为默认引擎。

## Open Questions


## Requirements (evolving)

* 编辑态下，快捷方式拖到另一个快捷方式上时可创建文件夹。
* 文件夹保持 1x1 网格项，点击后在当前页打开内容面板展示内部网站。
* 文件夹首版支持重命名：创建时自动命名，用户可在文件夹面板中修改名称。
* 文件夹需要定义清晰的创建、打开、拖入、拖出、删除/自动解散规则。
* favicon 失败或异常时不能继续展示明显损坏的裂图，应回退到可接受的替代显示。
* 设置面板需要允许用户配置自定义搜索引擎。
* 保留现有预设引擎，并新增单个“自定义”引擎配置入口。
* 搜索框提交时要兼容预设搜索引擎与自定义模板。

## Acceptance Criteria (evolving)

* [ ] 两个快捷方式在编辑态拖拽重叠后可合并成文件夹。
* [ ] 点击文件夹后可在当前页打开内容面板查看并打开内部网站。
* [ ] 文件夹创建后会自动命名，且用户可在文件夹面板中修改名称。
* [ ] 文件夹中拖出图标后，若只剩 1 个网站，文件夹自动解散并还原为单个快捷方式。
* [ ] 异常 favicon 不会长期显示为裂图，界面会回退到正常替代图标。
* [ ] 用户可配置并使用自定义搜索引擎模板完成搜索。
* [ ] 预设引擎与单个自定义引擎可在设置中切换为默认。

## Definition of Done (team quality bar)

* Tests added/updated (unit/integration where appropriate)
* Lint / typecheck / CI green
* Docs/notes updated if behavior changes
* Rollout/rollback considered if risky

## Out of Scope (explicit)

* 跨设备同步、云端备份。
* 文件夹内支持非快捷方式组件。
* 搜索引擎账号同步、自动抓取站点搜索建议。

## Decision (ADR-lite)

**Context**: 文件夹需要在信息密度、实现复杂度、与当前 1x1 快捷方式网格之间取得平衡。
**Decision**: MVP 采用 1x1 文件夹卡片，点击后在当前页打开内容面板。
**Consequences**: 保持现有网格结构不变，交互接近 iOS 目录；后续仍可扩展为大弹层或独立页面。

## Technical Notes

* 文件夹命名决策：首版支持重命名，创建时先自动命名，避免用户首次合并时被打断，同时保留后续整理能力。

* 搜索引擎决策：首版不做类似 Edge 的完整引擎管理，只做“预设 + 单个自定义模板”，优先覆盖核心需求并控制设置面板复杂度。

* 关键文件：`src/store/layoutStore.ts`、`src/layout/GridWrapper.tsx`、`src/widgets/ShortcutWidget.tsx`、`src/components/AddShortcutModal.tsx`、`src/components/SettingsPanel.tsx`、`src/widgets/SearchWidget.tsx`。
* 当前右键菜单已支持编辑快捷方式，可作为文件夹操作和图标模式设置的后续入口。
* 当前 `GeneralConfig.searchEngine` 是联合类型，若支持自定义模板，状态模型与设置 UI 都需要调整。
