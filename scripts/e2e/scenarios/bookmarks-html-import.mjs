// E2E：DataTab 浏览器书签 HTML 导入流程（无效文件报错、内联预览与文件夹全选/取消筛选、取消预览、保留文件夹与展开快捷方式模式、去重零新增、保留现有组件设置壁纸、一键撤销）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
const ROLLBACK_SNAPSHOT_KEY = 'shining-backup-rollback-snapshot';
const BOOKMARKS_FIXTURE = path.join(FIXTURES, 'bookmarks-sample.html');
const LOCAL_WALLPAPER_FILE = path.join(FIXTURES, 'test-wallpaper.png');

const makeBaseState = (pages) => ({
  pages,
  currentPage: 0,
  general: {
    searchEngine: 'bing',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: false,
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

const readRollbackSnapshot = (t) =>
  t.evalExt(async (snapshotKey) => {
    if (typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      if (!dbs.some((entry) => entry.name === 'keyval-store')) {
        return null;
      }
    }
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('keyval-store');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!db.objectStoreNames.contains('keyval')) {
      db.close();
      return null;
    }
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('keyval', 'readonly');
      const req = tx.objectStore('keyval').get(snapshotKey);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return value;
  }, ROLLBACK_SNAPSHOT_KEY);

export default async function bookmarksHtmlImport(t) {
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
        data: { title: 'GitHub', url: 'https://GITHUB.com' },
      },
    ],
  ];

  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeBaseState(initialPages), version: 5 }),
  });
  await t.reload();

  // Seed one local wallpaper so we verify bookmark import & rollback preserve local wallpapers.
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('wallpaper-source-local').click();
  await t.page.getByTestId('local-file-input').setInputFiles(LOCAL_WALLPAPER_FILE);
  await t.page.waitForFunction(
    () => document.querySelectorAll('[data-testid="local-tile"]').length === 1,
    undefined,
    { timeout: 30_000 },
  );

  // Switch to Data tab.
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByTestId('data-section-bookmarks').waitFor({ state: 'visible' });

  // 1. Upload invalid HTML -> shows actionable Simplified Chinese error and does not mutate layout.
  await t.page.getByTestId('bookmarks-file-input').setInputFiles({
    name: 'not-bookmarks.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<html><body><a href="https://example.com">Hello</a></body></html>'),
  });
  await t.page.getByTestId('bookmarks-message').waitFor({ state: 'visible' });
  const errorText = await t.page.getByTestId('bookmarks-message').innerText();
  t.assert(
    errorText.includes('未识别到有效书签，请选择浏览器导出的书签 HTML 文件'),
    `无效 HTML 错误提示不符合预期，实际：${errorText}`,
  );
  const stateAfterInvalid = await readStoredState(t);
  t.assert(stateAfterInvalid.pages[0].length === 2, '无效书签 HTML 不应修改布局');

  // 2. Upload valid Netscape bookmarks fixture -> verify preview counts & folder checkboxes.
  await t.page.getByTestId('bookmarks-file-input').setInputFiles(BOOKMARKS_FIXTURE);
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'visible' });

  t.assert(
    (await t.page.getByTestId('bookmarks-preview-selected-folders').innerText()).trim() === '3',
    '预览应默认选中 3 个文件夹',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-new').innerText()).trim() === '4',
    '预览新增书签数应为 4（排除 GitHub 重复与不安全协议）',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-duplicates').innerText()).trim() === '1',
    '预览重复书签数应为 1',
  );
  await t.shot('01-bookmarks-preview-folders');

  // Verify toggle-all deselects all folders (disabling Confirm) and re-selects all folders.
  await t.page.getByTestId('bookmarks-toggle-all').click();
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-selected-folders').innerText()).trim() === '0',
    '取消全选后已选文件夹数应为 0',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-new').innerText()).trim() === '0',
    '取消全选后新增书签数应为 0',
  );
  t.assert(
    await t.page.getByTestId('bookmarks-preview-confirm').isDisabled(),
    '取消全选后确认导入按钮应禁用',
  );

  await t.page.getByTestId('bookmarks-toggle-all').click();
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-selected-folders').innerText()).trim() === '3',
    '再次全选后已选文件夹数应恢复为 3',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-new').innerText()).trim() === '4',
    '再次全选后新增书签数应恢复为 4',
  );
  t.assert(
    !(await t.page.getByTestId('bookmarks-preview-confirm').isDisabled()),
    '再次全选后确认导入按钮应恢复可用',
  );

  // Verify cancel hides preview card without mutating persisted pages or writing a rollback snapshot.
  await t.page.getByTestId('bookmarks-preview-cancel').click();
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'hidden' });
  const stateAfterCancel = await readStoredState(t);
  const cancelIds = stateAfterCancel.pages[0].map((item) => item.i).sort();
  t.assert(
    JSON.stringify(cancelIds) === JSON.stringify(['clock', 'sc-github']),
    `取消书签预览不应修改布局，实际：${JSON.stringify(cancelIds)}`,
  );
  t.assert(
    (await t.page.getByTestId('backup-rollback-button').count()) === 0 &&
      (await readRollbackSnapshot(t)) === null,
    '取消书签预览不应写入回滚快照',
  );

  // Re-upload fixture and uncheck the third folder ("设计灵感") for folder-mode import.
  await t.page.getByTestId('bookmarks-file-input').setInputFiles(BOOKMARKS_FIXTURE);
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'visible' });

  await t.page.getByTestId('bookmarks-folder-checkbox-bm-folder-2').click();
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-selected-folders').innerText()).trim() === '2',
    '取消勾选一个文件夹后已选文件夹数应为 2',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-new').innerText()).trim() === '3',
    '取消勾选“设计灵感”后新增书签数应为 3',
  );

  // 3. Confirm import in folder mode -> merges folders, shows summary, enables rollback.
  await t.page.getByTestId('bookmarks-preview-confirm').click();
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'hidden' });
  await t.page.getByTestId('bookmarks-message').waitFor({ state: 'visible' });

  const successText = await t.page.getByTestId('bookmarks-message').innerText();
  t.assert(
    successText.includes('已导入 2 个文件夹（共 3 个书签）') && successText.includes('跳过 1 个重复'),
    `导入完成提示不符合预期，实际：${successText}`,
  );
  await t.page.getByTestId('backup-rollback-button').waitFor({ state: 'visible' });
  await t.shot('02-bookmarks-imported');

  const afterImportState = await readStoredState(t);
  const folders = afterImportState.pages[0].filter((item) => item.type === 'folder');
  t.assert(folders.length === 2, `导入后应有 2 个文件夹，实际：${folders.length}`);
  const folderTitles = folders.map((item) => item.data?.title).sort();
  t.assert(
    JSON.stringify(folderTitles) === JSON.stringify(['书签栏', '开发文档']),
    `文件夹标题不符合预期，实际：${JSON.stringify(folderTitles)}`,
  );
  t.assert(
    afterImportState.pages[0].some((item) => item.i === 'clock') &&
      afterImportState.pages[0].some((item) => item.i === 'sc-github'),
    '导入后应保留原有组件与快捷方式',
  );
  t.assert(afterImportState.general.searchEngine === 'bing', '导入书签不应修改现有设置');
  t.assert((await countLocalBlobs(t)) === 1, '导入书签应保留现有本地壁纸');

  // 4. Rollback -> cleanly restores pre-import layout, settings, and local wallpaper.
  const rollbackLoad = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-rollback-button').click();
  await rollbackLoad;
  await t.page.waitForSelector('[data-testid="settings-trigger"]');
  await t.page.waitForTimeout(500);

  const afterRollbackState = await readStoredState(t);
  const rolledBackIds = afterRollbackState.pages[0].map((item) => item.i).sort();
  t.assert(
    JSON.stringify(rolledBackIds) === JSON.stringify(['clock', 'sc-github']),
    `撤销后应恢复导入前布局，实际：${JSON.stringify(rolledBackIds)}`,
  );
  t.assert(afterRollbackState.general.searchEngine === 'bing', '撤销后应保留原设置');
  t.assert((await countLocalBlobs(t)) === 1, '撤销后应保留原本地壁纸');

  // Also verify DataTab opens cleanly with rollback row gone.
  await openDataTab(t);
  t.assert(
    (await t.page.getByTestId('backup-rollback-button').count()) === 0,
    '撤销完成后回滚按钮应消失',
  );

  // 5. Confirm flat-mode import -> creates individual shortcut items on page 0 while preserving widgets, settings, and local wallpapers.
  await t.page.getByTestId('bookmarks-file-input').setInputFiles(BOOKMARKS_FIXTURE);
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'visible' });
  await t.page.getByTestId('bookmarks-mode-flat').click();
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-selected-folders').innerText()).trim() === '3',
    '展开模式下已选文件夹数应为 3',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-new').innerText()).trim() === '4',
    '展开模式下新增书签数应为 4',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-duplicates').innerText()).trim() === '1',
    '展开模式下重复书签数应为 1',
  );
  await t.shot('03-bookmarks-preview-flat');

  await t.page.getByTestId('bookmarks-preview-confirm').click();
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'hidden' });
  await t.page.getByTestId('bookmarks-message').waitFor({ state: 'visible' });

  const flatSuccessText = await t.page.getByTestId('bookmarks-message').innerText();
  t.assert(
    flatSuccessText.includes('已导入 4 个快捷方式') && flatSuccessText.includes('跳过 1 个重复'),
    `展开模式导入完成提示不符合预期，实际：${flatSuccessText}`,
  );
  await t.page.getByTestId('backup-rollback-button').waitFor({ state: 'visible' });
  await t.shot('04-bookmarks-flat-imported');

  const afterFlatImportState = await readStoredState(t);
  const flatFolders = afterFlatImportState.pages[0].filter((item) => item.type === 'folder');
  const flatShortcuts = afterFlatImportState.pages[0].filter((item) => item.type === 'shortcut');
  const importedFlatTitles = flatShortcuts
    .filter((item) => item.i !== 'sc-github')
    .map((item) => item.data?.title)
    .sort();
  t.assert(flatFolders.length === 0, `展开模式不应创建文件夹，实际：${flatFolders.length}`);
  t.assert(
    flatShortcuts.length === 5 &&
      JSON.stringify(importedFlatTitles) === JSON.stringify(['Figma', 'MDN Web Docs', 'React', 'Vite']),
    `展开模式应新增 4 个独立快捷方式，实际：${JSON.stringify(importedFlatTitles)}`,
  );
  t.assert(
    afterFlatImportState.pages[0].some((item) => item.i === 'clock') &&
      afterFlatImportState.pages[0].some((item) => item.i === 'sc-github'),
    '展开模式导入后应保留原有组件与快捷方式',
  );
  t.assert(afterFlatImportState.general.searchEngine === 'bing', '展开模式导入不应修改现有设置');
  t.assert((await countLocalBlobs(t)) === 1, '展开模式导入应保留现有本地壁纸');

  // 6. Rollback flat-mode import -> restores pre-import state and clears rollback snapshot.
  const flatRollbackLoad = t.page.waitForEvent('load', { timeout: 30_000 });
  await t.page.getByTestId('backup-rollback-button').click();
  await flatRollbackLoad;
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });

  const afterFlatRollbackState = await readStoredState(t);
  const flatRolledBackIds = afterFlatRollbackState.pages[0].map((item) => item.i).sort();
  t.assert(
    JSON.stringify(flatRolledBackIds) === JSON.stringify(['clock', 'sc-github']),
    `撤销展开模式导入后应恢复原布局，实际：${JSON.stringify(flatRolledBackIds)}`,
  );
  t.assert(afterFlatRollbackState.general.searchEngine === 'bing', '撤销展开模式导入后应保留原设置');
  t.assert((await countLocalBlobs(t)) === 1, '撤销展开模式导入后应保留原本地壁纸');

  await openDataTab(t);
  t.assert(
    (await t.page.getByTestId('backup-rollback-button').count()) === 0 &&
      (await readRollbackSnapshot(t)) === null,
    '撤销展开模式导入后回滚按钮与快照应清空',
  );

  // 7. Confirm flat-mode import again, then re-import the same file -> zero new links, no new rollback snapshot written.
  await t.page.getByTestId('bookmarks-file-input').setInputFiles(BOOKMARKS_FIXTURE);
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'visible' });
  await t.page.getByTestId('bookmarks-mode-flat').click();
  await t.page.getByTestId('bookmarks-preview-confirm').click();
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'hidden' });
  await t.page.getByTestId('backup-rollback-button').waitFor({ state: 'visible' });

  const snapshotBeforeDuplicateReimport = await readRollbackSnapshot(t);
  t.assert(
    snapshotBeforeDuplicateReimport !== null && typeof snapshotBeforeDuplicateReimport.createdAt === 'string',
    '首次确认导入后应写入回滚快照',
  );
  const stateBeforeDuplicateReimport = await readStoredState(t);

  await t.page.getByTestId('bookmarks-file-input').setInputFiles(BOOKMARKS_FIXTURE);
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'visible' });
  await t.page.getByTestId('bookmarks-mode-flat').click();
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-new').innerText()).trim() === '0',
    '重复导入时预览新增书签数应为 0',
  );
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-duplicates').innerText()).trim() === '5',
    '重复导入时预览重复书签数应为 5',
  );

  await t.page.getByTestId('bookmarks-preview-confirm').click();
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'hidden' });
  await t.page.getByTestId('bookmarks-message').waitFor({ state: 'visible' });

  const zeroAddedText = await t.page.getByTestId('bookmarks-message').innerText();
  t.assert(
    zeroAddedText.includes('未新增书签') && zeroAddedText.includes('跳过 5 个重复'),
    `零新增重复导入提示不符合预期，实际：${zeroAddedText}`,
  );

  const snapshotAfterDuplicateReimport = await readRollbackSnapshot(t);
  t.assert(
    snapshotAfterDuplicateReimport?.createdAt === snapshotBeforeDuplicateReimport.createdAt,
    `零新增重复导入不应覆盖或写入新的回滚快照，前：${snapshotBeforeDuplicateReimport.createdAt}，后：${snapshotAfterDuplicateReimport?.createdAt}`,
  );
  const stateAfterDuplicateReimport = await readStoredState(t);
  t.assert(
    stateAfterDuplicateReimport.pages[0].length === stateBeforeDuplicateReimport.pages[0].length,
    '零新增重复导入不应修改页面布局',
  );
  t.assert((await countLocalBlobs(t)) === 1, '零新增重复导入应保留本地壁纸');
  t.assert(t.pageErrors.length === 0, `不应有未捕获页面错误，实际：${t.pageErrors.length}`);
}
