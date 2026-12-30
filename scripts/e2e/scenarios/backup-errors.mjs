// E2E：备份导入错误校验、预览取消、同文件重复选择、粘贴配置 JSON 错误与取消流程（完全离线）。
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_KEY = 'shining-layout-storage';

const makeSeedState = () => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      {
        i: 'sc-seeded',
        x: 2,
        y: 2,
        w: 1,
        h: 1,
        type: 'shortcut',
        pinned: false,
        data: { title: 'Seeded', url: 'https://seeded.example' },
      },
    ],
  ],
  currentPage: 0,
  general: {
    searchEngine: 'bing',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: false,
  },
  wallpaper: {
    source: 'color',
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

const makeValidV2Backup = () => ({
  app: 'shining-tab',
  formatVersion: 2,
  exportedAt: '2026-04-01T10:00:00.000Z',
  extensionVersion: '0.3.1',
  layoutStorage: {
    version: 5,
    state: {
      ...makeSeedState(),
      pages: [
        [
          {
            i: 'sc-incoming',
            x: 4,
            y: 2,
            w: 1,
            h: 1,
            type: 'shortcut',
            pinned: false,
            data: { title: 'Incoming', url: 'https://incoming.example' },
          },
        ],
      ],
      general: {
        searchEngine: 'google',
        customSearchTemplate: 'https://www.google.com/search?q=%s',
        openInNewTab: true,
      },
    },
  },
  localWallpaper: null,
  wallpaperLibrary: { local: [], favorites: [] },
});

const makeValidV1Backup = () => ({
  app: 'shining-tab',
  formatVersion: 1,
  exportedAt: '2026-01-02T03:04:05.000Z',
  extensionVersion: '0.2.0',
  layoutStorage: {
    version: 3,
    state: {
      pages: [
        [
          {
            i: 'sc-v1',
            x: 0,
            y: 0,
            w: 1,
            h: 1,
            type: 'shortcut',
            pinned: false,
            data: { title: 'Legacy', url: 'https://legacy.example' },
          },
        ],
      ],
      currentPage: 0,
    },
  },
  localWallpaper: {
    type: 'image/png',
    dataUrl: 'data:image/png;base64,QUJD',
  },
});

const readStoredRaw = (t) =>
  t.evalExt(async (key) => (await chrome.storage.local.get(key))[key] ?? null, LAYOUT_KEY);

const writeFixture = (t, filename, content) => {
  const filePath = path.join(t.outDir, filename);
  const text = typeof content === 'string' ? content : JSON.stringify(content);
  fs.writeFileSync(filePath, text, 'utf8');
  return filePath;
};

export default async function backupErrors(t) {
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeSeedState(), version: 5 }),
  });
  await t.reload();

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByTestId('settings-panel-data').waitFor({ state: 'visible' });
  await t.page.waitForTimeout(300);

  const baselineRaw = await readStoredRaw(t);
  t.assert(typeof baselineRaw === 'string', '种子布局未写入 chrome.storage.local');

  let reloadCount = 0;
  let dialogSeen = false;
  t.page.on('load', () => {
    reloadCount += 1;
  });
  t.page.on('dialog', async (dialog) => {
    dialogSeen = true;
    await dialog.dismiss();
  });
  await t.page.evaluate(() => {
    window.__backupErrorsNoReload = 'intact';
  });

  const fileInput = t.page.locator('input[type=file][accept*="json"]');
  const messageEl = t.page.getByTestId('backup-message');
  const previewCard = t.page.getByTestId('backup-preview-card');
  const importButton = t.page.getByRole('button', { name: '导入备份' });
  const exportButton = t.page.getByRole('button', { name: '导出备份' });

  const assertIntactAndIdle = async (stepLabel) => {
    t.assert(reloadCount === 0, `${stepLabel} 不应触发页面重载，实际 reloadCount=${reloadCount}`);
    const marker = await t.page.evaluate(() => window.__backupErrorsNoReload);
    t.assert(marker === 'intact', `${stepLabel} 后页面上下文被重载`);
    t.assert(!dialogSeen, `${stepLabel} 不应弹出原生 dialog`);
    const currentRaw = await readStoredRaw(t);
    t.assert(currentRaw === baselineRaw, `${stepLabel} 后 shining-layout-storage 被意外修改`);
    t.assert(
      !(await importButton.isDisabled()) && !(await exportButton.isDisabled()),
      `${stepLabel} 后 backupBusy 未重置`,
    );
  };

  // 1. Test all parseBackup rejection paths via file upload.
  const missingLayout = makeValidV2Backup();
  delete missingLayout.layoutStorage;

  const missingPages = makeValidV2Backup();
  delete missingPages.layoutStorage.state.pages;

  const missingLayoutVersion = makeValidV2Backup();
  delete missingLayoutVersion.layoutStorage.version;

  const missingWallpaperLibrary = makeValidV2Backup();
  delete missingWallpaperLibrary.wallpaperLibrary;

  const malformedWallpaperMeta = makeValidV2Backup();
  malformedWallpaperMeta.wallpaperLibrary.favorites = [{ id: 'bad', origin: 'unknown' }];

  const corruptV1DataUrl = makeValidV1Backup();
  corruptV1DataUrl.localWallpaper.dataUrl = 'data:image/png;base64,!!!not-valid-base64!!!';

  const corruptV2DataUrl = makeValidV2Backup();
  corruptV2DataUrl.wallpaperLibrary.local = [
    {
      meta: {
        id: 'local:corrupt',
        origin: 'local',
        sourceKey: 'local',
        addedAt: 1,
        lastShownAt: 0,
        favorite: false,
        banned: false,
        hasBlob: true,
      },
      dataUrl: 'data:image/png;base64,%%%corrupt%%%',
    },
  ];

  const invalidCases = [
    {
      name: 'malformed-json.json',
      content: '{not valid json',
      expectedError: '导入失败：文件不是有效的 JSON',
    },
    {
      name: 'wrong-app.json',
      content: { ...makeValidV2Backup(), app: 'other-extension' },
      expectedError: '导入失败：这不是 Shining Tab 的备份文件',
    },
    {
      name: 'non-integer-version.json',
      content: { ...makeValidV2Backup(), formatVersion: 1.5 },
      expectedError: '导入失败：备份文件格式无效',
    },
    {
      name: 'version-0.json',
      content: { ...makeValidV2Backup(), formatVersion: 0 },
      expectedError: '导入失败：备份文件版本不受支持',
    },
    {
      name: 'version-3.json',
      content: { ...makeValidV2Backup(), formatVersion: 3 },
      expectedError: '导入失败：备份文件版本过新，请先升级扩展',
    },
    {
      name: 'missing-layout-storage.json',
      content: missingLayout,
      expectedError: '导入失败：备份文件缺少布局数据',
    },
    {
      name: 'missing-pages.json',
      content: missingPages,
      expectedError: '导入失败：备份文件中的页面数据无效',
    },
    {
      name: 'missing-layout-version.json',
      content: missingLayoutVersion,
      expectedError: '导入失败：备份文件缺少有效的布局版本',
    },
    {
      name: 'missing-wallpaper-library.json',
      content: missingWallpaperLibrary,
      expectedError: '导入失败：备份文件缺少壁纸数据',
    },
    {
      name: 'malformed-wallpaper-meta.json',
      content: malformedWallpaperMeta,
      expectedError: '导入失败：备份文件中的壁纸元数据无效',
    },
    {
      name: 'corrupt-v1-dataurl.json',
      content: corruptV1DataUrl,
      expectedError: '导入失败：备份文件中的图片数据无效',
    },
    {
      name: 'corrupt-v2-dataurl.json',
      content: corruptV2DataUrl,
      expectedError: '导入失败：备份文件中的图片数据无效',
    },
  ];

  const fixturePaths = {};
  for (const item of invalidCases) {
    const filePath = writeFixture(t, item.name, item.content);
    fixturePaths[item.name] = filePath;

    await fileInput.setInputFiles(filePath);
    await messageEl.waitFor({ state: 'visible' });
    const text = (await messageEl.innerText()).trim();
    t.assert(
      text === item.expectedError,
      `${item.name} 错误提示不匹配\n期望: ${item.expectedError}\n实际: ${text}`,
    );
    t.assert(!(await previewCard.isVisible()), `${item.name} 失败后不应显示导入预览卡片`);
    const inputVal = await fileInput.evaluate((el) => el.value);
    t.assert(inputVal === '', `${item.name} 上传后 file input.value 应已重置为空`);
    await assertIntactAndIdle(item.name);
    t.log(`verified error: ${item.name} -> ${text}`);
  }

  await t.shot('01-import-error-message');

  // 2. Re-selecting the exact same invalid filename after clearing the message must fire onChange again.
  await t.page.getByTestId('backup-paste-json-toggle').click();
  await t.page.getByTestId('backup-paste-card').waitFor({ state: 'visible' });
  t.assert(!(await messageEl.isVisible()), '打开粘贴卡片后应清空旧错误提示');

  await fileInput.setInputFiles(fixturePaths['corrupt-v2-dataurl.json']);
  await messageEl.waitFor({ state: 'visible' });
  const repeatedErrorText = (await messageEl.innerText()).trim();
  t.assert(
    repeatedErrorText === '导入失败：备份文件中的图片数据无效',
    `重复选择同一错误文件未触发 onChange，实际: ${repeatedErrorText}`,
  );
  await t.page.getByTestId('backup-paste-cancel').click();
  await t.page.getByTestId('backup-paste-card').waitFor({ state: 'hidden' });
  await assertIntactAndIdle('re-select same invalid file');

  // 3. Valid backup -> inline preview -> cancel keeps layout intact and skips reload.
  const validPath = writeFixture(t, 'valid-backup.json', makeValidV2Backup());
  await fileInput.setInputFiles(validPath);
  await previewCard.waitFor({ state: 'visible' });
  t.assert(!(await messageEl.isVisible()), '打开有效备份预览时应清空旧错误提示');
  await t.shot('02-preview-before-cancel');

  await t.page.getByTestId('backup-preview-cancel').click();
  await previewCard.waitFor({ state: 'hidden' });
  await assertIntactAndIdle('preview cancel');

  // 4. Re-selecting the exact same valid filename after cancel must reopen preview.
  await fileInput.setInputFiles(validPath);
  await previewCard.waitFor({ state: 'visible' });

  // Also verify overwrite scope guard: unchecking all 3 switches disables Confirm.
  await t.page.getByTestId('restore-scope-layout').click();
  await t.page.getByTestId('restore-scope-settings').click();
  await t.page.getByTestId('restore-scope-wallpapers').click();
  t.assert(
    await t.page.getByTestId('backup-preview-confirm').isDisabled(),
    '覆盖模式取消全部三项范围后确认导入按钮应禁用',
  );
  await t.page.getByTestId('backup-preview-cancel').click();
  await previewCard.waitFor({ state: 'hidden' });
  await assertIntactAndIdle('re-select same valid file and cancel');

  // 5. Paste config JSON error & cancel paths.
  await t.page.getByTestId('backup-paste-json-toggle').click();
  await t.page.getByTestId('backup-paste-card').waitFor({ state: 'visible' });

  await t.page.getByTestId('backup-paste-parse').click();
  await messageEl.waitFor({ state: 'visible' });
  const emptyPasteError = (await messageEl.innerText()).trim();
  t.assert(
    emptyPasteError === '请先粘贴配置文本内容',
    `空内容解析提示错误，实际: ${emptyPasteError}`,
  );

  await t.page.getByTestId('backup-paste-input').fill('{broken json');
  await t.page.getByTestId('backup-paste-parse').click();
  await messageEl.waitFor({ state: 'visible' });
  const badPasteError = (await messageEl.innerText()).trim();
  t.assert(
    badPasteError === '解析失败：文件不是有效的 JSON',
    `非法粘贴 JSON 提示错误，实际: ${badPasteError}`,
  );

  await t.page.getByTestId('backup-paste-cancel').click();
  await t.page.getByTestId('backup-paste-card').waitFor({ state: 'hidden' });
  await assertIntactAndIdle('paste JSON errors and cancel');

  t.assert(t.pageErrors.length === 0, `页面存在未捕获异常: ${t.pageErrors.map((e) => e.message).join('; ')}`);
  t.log('all backup error, cancel, and re-selection paths verified');
}
