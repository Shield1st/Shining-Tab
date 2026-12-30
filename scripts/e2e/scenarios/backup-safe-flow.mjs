// E2E：安全本地备份全流程（备份新鲜度、抽屉内预览、合并快捷方式去重排布、全量/分项覆盖恢复与撤销、配置 JSON 复制粘贴）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const LOCAL_WALLPAPER_FILE = path.join(FIXTURES, 'test-wallpaper.png');

const makeBaseState = (pages, generalOverrides = {}) => ({
  pages,
  currentPage: 0,
  general: {
    searchEngine: 'bing',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: false,
    ...generalOverrides,
  },
  wallpaper: {
    source: 'local',
    rotation: 'manual',
    paused: true,
    bingMarket: 'zh-CN',
    unsplashKey: '',
    unsplashTopic: 'wallpapers',
    unsplashCustom: '',
    unsplashOrder: 'popular',
    wallhavenTopic: 'landscape',
    wallhavenCustom: '',
    wallhavenRange: '1M',
    colorId: 'mist',
    customColor: '',
    dim: 15,
    blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

const openDataTab = async (t) => {
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByTestId('settings-panel-data').waitFor({ state: 'visible' });
};

const readStoredState = (t) =>
  t.evalExt(async (key) => {
    const raw = (await chrome.storage.local.get(key))[key];
    return raw ? JSON.parse(raw).state : null;
  }, LAYOUT_KEY);

const countLocalBlobs = (t) =>
  t.evalExt(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('shining-wallpaper');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!db.objectStoreNames.contains('blobs')) {
      db.close();
      return 0;
    }
    const blobs = await new Promise((resolve, reject) => {
      const tx = db.transaction('blobs', 'readonly');
      const req = tx.objectStore('blobs').getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return blobs.length;
  });

export default async function backupSafeFlow(t) {
  await t.clearAll();

  const initialPages = [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      {
        i: 'sc-github',
        x: 2,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
        data: { title: 'GitHub', url: 'https://github.com/' },
      },
    ],
  ];

  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeBaseState(initialPages), version: 5 }),
  });
  await t.reload();

  // Upload one local wallpaper so we can verify merge/copy/rollback preserve local images.
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.getByTestId('local-file-input').setInputFiles(LOCAL_WALLPAPER_FILE);
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length === 1,
    undefined,
    { timeout: 30_000 },
  );

  // 1. Check initial backup freshness ("尚未备份") and copy config-only JSON.
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByTestId('backup-freshness-row').waitFor({ state: 'visible' });
  const initialFreshness = await t.page.getByTestId('backup-freshness-row').innerText();
  t.assert(initialFreshness.includes('尚未备份'), `初始备份状态应为尚未备份，实际：${initialFreshness}`);

  // Intercept clipboard writeText so we can assert copied payload offline without permissions flakiness.
  await t.page.evaluate(() => {
    window.__copiedJson = '';
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.__copiedJson = text;
        },
      },
      configurable: true,
    });
  });

  await t.page.getByTestId('backup-copy-json').click();
  await t.page.waitForFunction(() => Boolean(window.__copiedJson), undefined, { timeout: 10_000 });
  const copiedText = await t.page.evaluate(() => window.__copiedJson);
  const copiedBackup = JSON.parse(copiedText);
  t.assert(copiedBackup.app === 'shining-tab', '复制的配置 JSON app 字段异常');
  t.assert(
    Array.isArray(copiedBackup.wallpaperLibrary?.local) && copiedBackup.wallpaperLibrary.local.length === 0,
    '复制配置 JSON 不应包含本地图片数据',
  );

  const afterCopyFreshness = await t.page.getByTestId('backup-freshness-row').innerText();
  t.assert(afterCopyFreshness.includes('刚刚'), `复制后备份状态应更新为刚刚，实际：${afterCopyFreshness}`);

  // 2. Paste config JSON with one duplicate shortcut + one new shortcut, preview, and run merge mode.
  const incomingMergeBackup = {
    app: 'shining-tab',
    formatVersion: 2,
    exportedAt: '2026-04-01T10:00:00.000Z',
    extensionVersion: '0.3.1',
    layoutStorage: {
      version: 5,
      state: makeBaseState(
        [
          [
            {
              i: 'sc-gh-dup',
              x: 2,
              y: 2,
              w: 1,
              h: 1,
              type: 'shortcut',
              pinned: false,
              data: { title: 'GitHub Dup', url: 'https://GITHUB.com' },
            },
            {
              i: 'sc-mdn',
              x: 2,
              y: 2,
              w: 1,
              h: 1,
              type: 'shortcut',
              pinned: false,
              data: { title: 'MDN', url: 'https://developer.mozilla.org' },
            },
          ],
        ],
        { searchEngine: 'google', openInNewTab: true },
      ),
    },
    localWallpaper: null,
    wallpaperLibrary: { local: [], favorites: [] },
  };

  await t.page.getByTestId('backup-paste-json-toggle').click();
  await t.page.getByTestId('backup-paste-input').fill(JSON.stringify(incomingMergeBackup));
  await t.page.getByTestId('backup-paste-parse').click();

  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('preview-current-shortcuts').innerText()).trim() === '1',
    '预览卡片当前快捷方式数应为 1',
  );
  t.assert(
    (await t.page.getByTestId('preview-incoming-shortcuts').innerText()).trim() === '2',
    '预览卡片备份快捷方式数应为 2',
  );
  await t.shot('01-preview-overwrite');

  await t.page.getByTestId('restore-mode-merge').click();
  await t.shot('02-preview-merge');

  const mergeLoad = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await mergeLoad;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(500);

  const afterMergeState = await readStoredState(t);
  const mergedIds = afterMergeState.pages[0].map((item) => item.i).sort();
  t.assert(
    JSON.stringify(mergedIds) === JSON.stringify(['clock', 'sc-github', 'sc-mdn']),
    `合并后应保留 clock/sc-github 并新增去重后的 sc-mdn，实际：${JSON.stringify(mergedIds)}`,
  );
  t.assert(afterMergeState.general.searchEngine === 'bing', '合并模式不应覆盖现有搜索设置');
  t.assert((await countLocalBlobs(t)) === 1, '合并模式应保留现有本地壁纸');

  // 3. Overwrite with an older backup file, then verify rollback button restores pre-restore state.
  const overwriteBackup = {
    app: 'shining-tab',
    formatVersion: 2,
    exportedAt: '2026-01-01T00:00:00.000Z',
    extensionVersion: '0.3.1',
    layoutStorage: {
      version: 5,
      state: makeBaseState(
        [
          [
            {
              i: 'sc-old',
              x: 4,
              y: 2,
              w: 1,
              h: 1,
              type: 'shortcut',
              pinned: false,
              data: { title: 'Old', url: 'https://old.example' },
            },
          ],
        ],
        { searchEngine: 'duckduckgo' },
      ),
    },
    localWallpaper: null,
    wallpaperLibrary: { local: [], favorites: [] },
  };
  const overwritePath = path.join(t.outDir, 'overwrite-backup.json');
  fs.writeFileSync(overwritePath, JSON.stringify(overwriteBackup));

  await openDataTab(t);
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(overwritePath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });
  const overwriteLoad = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await overwriteLoad;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(500);

  const afterOverwriteState = await readStoredState(t);
  t.assert(afterOverwriteState.general.searchEngine === 'duckduckgo', '覆盖恢复应更新搜索设置');
  t.assert((await countLocalBlobs(t)) === 0, '覆盖空壁纸库后本地壁纸应为 0');

  await openDataTab(t);
  await t.page.getByTestId('backup-rollback-button').waitFor({ state: 'visible' });
  await t.shot('03-rollback-available');

  const rollbackLoad = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-rollback-button').click();
  await rollbackLoad;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(500);

  const afterRollbackState = await readStoredState(t);
  const rolledBackIds = afterRollbackState.pages[0].map((item) => item.i).sort();
  t.assert(
    JSON.stringify(rolledBackIds) === JSON.stringify(['clock', 'sc-github', 'sc-mdn']),
    `撤销上次导入后应恢复覆盖前布局，实际：${JSON.stringify(rolledBackIds)}`,
  );
  t.assert(afterRollbackState.general.searchEngine === 'bing', '撤销上次导入后应恢复原设置');
  t.assert((await countLocalBlobs(t)) === 1, '撤销上次导入后应恢复原本地壁纸');

  // 4. Partial-scope overwrite (settings only): layout & local wallpapers survive reload, and rollback restores prior settings.
  const selectiveBase = makeBaseState(
    [
      [
        {
          i: 'sc-selective-only',
          x: 4,
          y: 2,
          w: 1,
          h: 1,
          type: 'shortcut',
          pinned: false,
          data: { title: 'Selective Only', url: 'https://selective.example' },
        },
      ],
    ],
    { searchEngine: 'google', openInNewTab: true },
  );
  selectiveBase.wallpaper = {
    ...selectiveBase.wallpaper,
    source: 'color',
    colorId: 'ink',
    dim: 45,
  };
  const selectiveBackup = {
    app: 'shining-tab',
    formatVersion: 2,
    exportedAt: '2026-02-01T00:00:00.000Z',
    extensionVersion: '0.3.1',
    layoutStorage: {
      version: 5,
      state: selectiveBase,
    },
    localWallpaper: null,
    wallpaperLibrary: { local: [], favorites: [] },
  };
  const selectivePath = path.join(t.outDir, 'selective-overwrite-backup.json');
  fs.writeFileSync(selectivePath, JSON.stringify(selectiveBackup));

  await openDataTab(t);
  await t.page.locator('input[type=file][accept*="json"]').setInputFiles(selectivePath);
  await t.page.getByTestId('backup-preview-card').waitFor({ state: 'visible' });

  const layoutScopeSwitch = t.page.getByTestId('restore-scope-layout');
  const settingsScopeSwitch = t.page.getByTestId('restore-scope-settings');
  const wallpapersScopeSwitch = t.page.getByTestId('restore-scope-wallpapers');

  await layoutScopeSwitch.click();
  await wallpapersScopeSwitch.click();

  t.assert(!(await layoutScopeSwitch.isChecked()), '取消勾选后布局与快捷方式范围应为关闭');
  t.assert(await settingsScopeSwitch.isChecked(), '通用与组件设置范围应保持开启');
  t.assert(!(await wallpapersScopeSwitch.isChecked()), '取消勾选后壁纸与收藏范围应为关闭');
  t.assert(
    !(await t.page.getByTestId('backup-preview-confirm').isDisabled()),
    '仅保留设置范围时确认导入按钮应保持可用',
  );
  await t.shot('04-preview-selective-overwrite');

  const selectiveLoad = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-preview-confirm').click();
  await selectiveLoad;
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });

  const afterSelectiveState = await readStoredState(t);
  const selectiveIds = afterSelectiveState.pages[0].map((item) => item.i).sort();
  t.assert(
    afterSelectiveState.general.searchEngine === 'google' &&
      afterSelectiveState.general.openInNewTab === true,
    `仅覆盖设置后应更新通用设置，实际：${JSON.stringify(afterSelectiveState.general)}`,
  );
  t.assert(
    JSON.stringify(selectiveIds) === JSON.stringify(['clock', 'sc-github', 'sc-mdn']),
    `仅覆盖设置后应保留原有布局，实际：${JSON.stringify(selectiveIds)}`,
  );
  t.assert(
    afterSelectiveState.wallpaper.source === 'local' && afterSelectiveState.wallpaper.dim === 15,
    `仅覆盖设置后应保留壁纸配置，实际：${JSON.stringify(afterSelectiveState.wallpaper)}`,
  );
  t.assert((await countLocalBlobs(t)) === 1, '仅覆盖设置后应保留 IndexedDB 本地壁纸');

  await openDataTab(t);
  await t.page.getByTestId('backup-rollback-button').waitFor({ state: 'visible' });

  const selectiveRollbackLoad = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-rollback-button').click();
  await selectiveRollbackLoad;
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });

  const afterSelectiveRollbackState = await readStoredState(t);
  const selectiveRolledBackIds = afterSelectiveRollbackState.pages[0].map((item) => item.i).sort();
  t.assert(
    afterSelectiveRollbackState.general.searchEngine === 'bing' &&
      afterSelectiveRollbackState.general.openInNewTab === false,
    `撤销分项覆盖后应恢复原设置，实际：${JSON.stringify(afterSelectiveRollbackState.general)}`,
  );
  t.assert(
    JSON.stringify(selectiveRolledBackIds) === JSON.stringify(['clock', 'sc-github', 'sc-mdn']),
    `撤销分项覆盖后应保留原布局，实际：${JSON.stringify(selectiveRolledBackIds)}`,
  );
  t.assert(
    afterSelectiveRollbackState.wallpaper.source === 'local' &&
      afterSelectiveRollbackState.wallpaper.dim === 15,
    '撤销分项覆盖后应保留原壁纸配置',
  );
  t.assert((await countLocalBlobs(t)) === 1, '撤销分项覆盖后应保留原本地壁纸');
  t.assert(t.pageErrors.length === 0, `不应有未捕获页面错误，实际：${t.pageErrors.length}`);
}
