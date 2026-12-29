# brainstorm: newtab 插件体验优化与功能补强

## Goal

为 Shining Tab 梳理下一阶段最值得投入的体验优化与新增功能，先明确产品方向，再收敛成一个短期 MVP 主题，避免功能发散。

## What I already know

* 当前产品已经有：多页网格布局、固定组件、壁纸系统、搜索、天气、快捷方式、文件夹、右键菜单、设置面板。
* 当前技术栈是 React 19 + TypeScript + Zustand + react-grid-layout；数据以本地存储为主，符合“隐私优先”。
* README / docs 里已明确的待办方向有：JSON 导入导出、WebDAV 同步、更多组件（Todo / Calendar / 番茄钟）。
* 从源码看，当前体验偏“美观桌面 + 轻组件”，还不是“重型效率仪表盘”。
* 从竞品研究看，成熟新标签页常见的下一步主要集中在两类：
  - 数据安全感：导入 / 导出 / 同步 / 从浏览器导入
  - 轻量效率：Todo / Note / Focus / Pomodoro

## Assumptions (temporary)

* 这次先做方向收敛，不直接进入实现。
* 优先考虑“和现有产品气质一致”的增强，而不是完全改产品定位。
* 首个 MVP 最好只围绕一个主题展开，而不是同时推进同步、组件扩展、重做交互三条线。

## Open Questions

* 下一阶段主方向优先定为哪一类：轻量主页强化、效率仪表盘强化，还是导航/收藏管理强化？

## Requirements (evolving)

* 输出一个清晰的下一阶段主方向。
* 主方向下要给出适合当前项目的具体功能包，而不是泛泛列想法。
* 需要区分短期 MVP 与暂不纳入的项目。
* 结论应尽量结合当前代码状态、已有 roadmap 与竞品常见做法。

## Acceptance Criteria (evolving)

* [ ] 明确一个推荐主方向。
* [ ] 该方向下列出一组彼此配套的功能点。
* [ ] 明确哪些内容进 MVP，哪些先不做。
* [ ] 用户确认方向后，可以直接进入实现规划。

## Definition of Done (team quality bar)

* Tests added/updated (unit/integration where appropriate)
* Lint / typecheck / CI green
* Docs/notes updated if behavior changes
* Rollout/rollback considered if risky

## Out of Scope (explicit)

* 本轮不直接实现功能。
* 本轮不同时展开多个大主题的详细技术设计。
* 暂不讨论发布、商业化、账号体系。

## Research References

* [`research/newtab-competitors.md`](research/newtab-competitors.md) — 竞品普遍把“数据可迁移”和“轻量效率组件”当作下一阶段重点。

## Technical Notes

* 关键文件：`src/App.tsx`、`src/store/layoutStore.ts`、`src/components/SettingsPanel.tsx`、`src/components/ContextMenu.tsx`、`src/layout/GridWrapper.tsx`、`src/components/AddShortcutModal.tsx`。
* 现有产品已经具备“漂亮、可摆放、可个性化”的基础，缺的是“迁移成本更低”和“打开新标签页后多做一步什么”。
* 现有 roadmap 已经包含导入导出、同步、更多组件；本次 brainstorm 更适合先判断先后顺序，而不是重新发明大方向。
