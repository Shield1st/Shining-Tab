// E2E：DataTab 浏览器书签 HTML 导入流程（无效文件报错、内联预览与文件夹筛选、保留文件夹/展开模式切换、去重合并、保留现有组件设置壁纸、一键撤销）。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';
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
  await t.page.locator('button[title="Settings"]').click();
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
  await t.page.locator('button[title="Settings"]').click();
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

  // Toggle to flat mode and back to folders mode, and uncheck the third folder ("设计灵感").
  await t.page.getByTestId('bookmarks-mode-flat').click();
  t.assert(
    (await t.page.getByTestId('bookmarks-preview-new').innerText()).trim() === '4',
    '展开为快捷方式模式下新增书签数应仍为 4',
  );
  await t.page.getByTestId('bookmarks-mode-folders').click();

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
  await t.page.waitForSelector('button[title="Settings"]');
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
}
