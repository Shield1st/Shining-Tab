# 开发指南

## 环境

- Node.js 22.22+（或 24.15+ / 26+，vitest 5 与 jsdom 31 的 engines）
- Chrome / Edge（手动加载扩展）
- Playwright 浏览器已缓存在 `~/.cache/ms-playwright/`，**不要运行 `playwright install`**

## 常用命令

```bash
npm install          # 安装依赖
npm run dev          # Vite 开发服务器
npm run build        # tsc -b && vite build，产物在 dist/
npm run typecheck    # 只做类型检查
npm run lint         # ESLint
npm test             # vitest run（单测）
npm run test:watch   # vitest watch
```

## 扩展加载

1. `npm run build`
2. 打开 `chrome://extensions`，开启「开发者模式」
3. 「加载已解压的扩展程序」选择 `dist/`
4. 修改源码后重新构建，在扩展页点刷新

E2E 使用 Playwright 以 headless + 临时 profile 加载同一个 `dist/`，不需要手动装扩展。

## 单元测试

- 配置文件 `vitest.config.ts`，默认环境 `node`
- `src/**/*.dom.test.ts(x)` 跑在 `jsdom`，其余跑在 `node`
- `setupFiles` 已预置 `fake-indexeddb/auto`
- 涉及组件交互时使用 `@testing-library/react`

## E2E

```bash
node scripts/e2e/run.mjs smoke
node scripts/e2e/run.mjs all
node scripts/e2e/run.mjs wallpaper-bing --out .e2e-out/bing
node scripts/e2e/run.mjs wallpaper-ux
node scripts/e2e/run.mjs backup-roundtrip --out .e2e-out/backup --viewport 2560x1440 --dpr 1
node scripts/e2e/run.mjs widgets
node scripts/e2e/run.mjs weather-cache
node scripts/e2e/run.mjs v031
node scripts/e2e/montage.mjs .e2e-out/wallpaper-ux --cols 3 --out wallpaper-ux-montage.png
node scripts/e2e/montage.mjs .e2e-out/widgets --cols 3 --out widgets-montage.png
node scripts/e2e/montage.mjs .e2e-out/colors --cols 4 --out colors-montage.png
node scripts/e2e/fixtures/generate.mjs
```

- 默认断网：只放行 `chrome-extension://`、`data:`、`blob:`；`--network` 放行全部
- 产物默认在 `.e2e-out/<scenario>/`，已加入 `.gitignore`
- 单个场景 `--out` 直接作为产物目录；`all --out` 会再按场景名分子目录
- 浏览器自动取 `~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome` 中版本号最大者
- 可用 `E2E_CHROMIUM` 指定浏览器、`E2E_PLAYWRIGHT_MODULE` 指定 Playwright 模块
- 场景失败退出码非 0；`all` 会跑完再汇总

### 场景 API

场景文件：`scripts/e2e/scenarios/<name>.mjs`，`export default async function (t) {}`。

| API | 说明 |
| --- | --- |
| `t.page` | 初始扩展页 |
| `t.ctx` | Playwright BrowserContext |
| `t.openTab()` | 新开一个扩展页并等应用就绪 |
| `t.reload()` | 刷新当前页并等应用就绪 |
| `t.shot(name)` | 截图到产物目录，返回路径 |
| `t.evalExt(fn, arg)` | 在扩展页执行函数（可用 `chrome.*`） |
| `t.seedStorage(obj)` | 写 `chrome.storage.local` |
| `t.clearAll()` | 清 storage + 清空所有 IndexedDB object store（不删除库，避免运行时连接阻塞） |
| `t.seedIdbBlob(db, store, key, pathOrBuffer, type)` | 写 IndexedDB Blob |
| `t.route(pattern, handler)` | fixture 路由；handler 返回文件路径或 fulfill 参数 |
| `t.log(...)` | 带场景名前缀输出 |
| `t.assert(cond, msg)` | 断言失败即场景失败 |

路由示例：

```js
await t.route('https://example.com/wallpaper.jpg', () => ({
  path: 'scripts/e2e/fixtures/white.jpg',
  contentType: 'image/jpeg',
}));
```

## 已知坑

- **必须先 `npm run build`**：E2E 加载 `dist/`，不读源码
- 全局 Playwright 版本期望的浏览器修订号可能与缓存不一致；`executablePath` 直接指定缓存浏览器，启动失败时不要自动安装，报告错误
- 默认断网会让天气、Bing 等请求失败，这是预期行为；需要联网时加 `--network`
- `widgets` / `qa-weather-auto` / `v031` 通过 `t.route` 提供 Open-Meteo forecast、地理编码与百度联想 fixture（`scripts/e2e/fixtures/*.json`）；v0.3.1 起天气只支持手动城市，`qa-weather-auto` 断言页面从不调用 `navigator.geolocation`
- `wallpaper-ux` 场景在页面层 mock Bing / Unsplash / Wallhaven；`api.unsplash.com` 与 `images.unsplash.com` 全部路由到 `fixtures/wallpaper-bing.jpg`，`download_location` 只记录请求次数，不会访问真实接口。精选 4K 的 `3840×2160` 信息断言使用 `fixtures/wallhaven-4k.jpg`（`node scripts/e2e/fixtures/generate.mjs` 生成）
- Playwright 的 `context.route` 不拦截 service worker 发起的请求；后台预取在默认断网的 E2E 里会失败，属预期
- 天气缓存由页面与 service worker 共用：`chrome.storage.local['weather_cache:<lat.toFixed(2)>,<lon.toFixed(2)>']`（开发页回退 localStorage），存整份 `WeatherSnapshot`（含 `fetchedAt`）；旧 `shining_weather_v2:*` 首次读取时迁移并删除。service worker 的 `weather-refresh` alarm（60 分钟）与 `onStartup` 通过同一把 Web Lock `shining-weather` 预取，页面刷新等锁后复用新鲜缓存
- `weather-cache` 场景：先 route 返回 fixture 写缓存，再把 route 改为挂起并刷新（缓存立即可见、7 小时旧数据提示），然后清缓存复现"正在获取天气…"→12 秒后"天气获取失败 / 网络超时"，两种 tone 各截一组
- `clearAll()` 只清空 IndexedDB 的 object store，不调用 `deleteDatabase`：页面里的引擎/`idb-keyval` 连接会阻塞删除，并使后续 `open()` 挂起
- 扩展 ID 从 service worker URL 获取；失败时回退为按路径推导
- 产物目录 `.e2e-out/` 与 Playwright 临时 profile 都不提交
- **`chrome.storage.session` 在 Vite 开发页不可用**：`isNewBrowserSession()` 返回 `false`，`session` 轮换只能在加载 `dist/` 的扩展里验证
- **壁纸备份 v2 不再导出旧 `local-wallpaper` 键**：页面首次加载会把旧键迁入壁纸库并删除旧键；导出只带 `wallpaperLibrary`
- **v1 备份导入**只把旧壁纸迁入新库并删除旧键，不会继续写 `local-wallpaper`
- 引擎的 `next()` / `showFromSource()` 会 fire-and-forget 调 `refill()`；单测不要用真实 `setTimeout` 去等，注入的 provider 让后续调用返回空即可，断言只取 `next()` 已返回的结果
- 壁纸 provider 的游标 / 候选缓存 / 限流账本存在 `chrome.storage.local`：`wp_cursor:<sourceKey>`、`unsplash_candidates:<sourceKey>`、`wallhaven_candidates:<sourceKey>`（共用 `providers/candidateCache.ts`，≤60 条 / 24h）、`unsplash_rate`（`providerState.ts`，节点环境自动退回内存 Map）。provider 单测必须注入 `createMemoryProviderState()` 与 mock `fetch`，任何自动化测试都不得请求 `api.unsplash.com`（DESIGN §11.4）
- `sourceKey` 由 `sourceKeyOf` 统一小写（`bing:en-us`）；只有 Bing 的图片 id 保留地区大小写（`bing:en-US:<startdate>`，zh-CN 仍是 `bing:<startdate>`）
- `tsc -b` 会类型检查 `src/**/*.test.ts`；测试文件也必须保持类型与 lint 干净
- `background.js` 是 module service worker，构建产物用相对路径 `import "./assets/..."` 引共享 chunk；用 `smoke` 场景验证能加载

## 代码约定

- TypeScript 严格模式；不用 `any` 绕过类型
- 函数组件 + hooks；不要在组件里直接改 zustand state
- 持久化设置只在 `useLayoutStore`（`shining-layout-storage`）；壁纸运行时（`useWallpaperRuntime`）与 toast 是非持久 store
- 样式用 Tailwind 4；图标用 `lucide-react`；类名合并用 `clsx`
- 用户可见文案使用中文

## 外部域名（用户使用规则代理，新增外部接口必须列在这里）
| 功能 | 域名 | 国内直连 |
|---|---|---|
| 天气 / 城市搜索 | `api.open-meteo.com`、`geocoding-api.open-meteo.com` | 否，需加代理规则 |
| 精选 4K | `wallhaven.cc`、`w.wallhaven.cc` | 视网络 |
| Unsplash | `api.unsplash.com`、`images.unsplash.com` | 视网络 |
| Bing 壁纸 | `cn.bing.com`（中国区）、`www.bing.com`（其它地区） | 是 |
| 搜索联想 | `suggestion.baidu.com`、`suggestqueries.google.com`、`duckduckgo.com` | 百度是 |
| 图标 | `t2.gstatic.com` | 用户环境可用 |
