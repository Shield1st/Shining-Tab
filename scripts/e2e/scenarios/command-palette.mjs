export default async function commandPalette(t) {
  await t.reload();
  await t.page.waitForSelector('button[title="Settings"]', { state: 'visible' });

  // Seed shortcuts across multiple pages and a folder so cross-page search is verified end-to-end.
  await t.page.evaluate(async () => {
    const stored = await chrome.storage.local.get('shining-layout-storage');
    const raw = stored['shining-layout-storage'];
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed?.state) return;

    const page0 = Array.isArray(parsed.state.pages?.[0]) ? parsed.state.pages[0] : [];
    parsed.state.pages = [
      [
        ...page0,
        {
          i: 'sc-github',
          x: 2,
          y: 2,
          w: 1,
          h: 1,
          type: 'shortcut',
          data: {
            title: 'GitHub',
            url: 'https://github.com',
            iconMode: 'letter',
          },
        },
      ],
      [
        {
          i: 'folder-dev',
          x: 2,
          y: 2,
          w: 1,
          h: 1,
          type: 'folder',
          data: {
            title: '常用工具',
            items: [
              {
                id: 'sc-mdn',
                title: 'MDN 文档',
                url: 'https://developer.mozilla.org',
                iconMode: 'letter',
              },
              {
                id: 'sc-vite',
                title: 'Vite',
                url: 'https://vite.dev',
                iconMode: 'letter',
              },
            ],
          },
        },
      ],
    ];
    parsed.state.currentPage = 0;

    await chrome.storage.local.set({
      'shining-layout-storage': typeof raw === 'string' ? JSON.stringify(parsed) : parsed,
    });
  });

  await t.reload();
  await t.page.waitForSelector('button[title="Settings"]', { state: 'visible' });
  await t.page.waitForTimeout(300);

  // Open via Ctrl+K
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.shot('palette-open');

  // Filter cross-page nested folder shortcut
  await t.page.getByTestId('command-palette-input').fill('mdn');
  const mdnItem = t.page.getByTestId('palette-item-folder-shortcut:folder-dev:sc-mdn');
  await mdnItem.waitFor({ state: 'visible' });
  const mdnText = await mdnItem.textContent();
  t.assert(mdnText?.includes('第 2 页 · 常用工具'), `预期显示跨页与文件夹标签，实际: ${mdnText}`);
  await t.shot('palette-filtered');

  // Dismiss via Escape
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  // Open via Ctrl+Space and run workspace command to open Appearance settings
  await t.page.keyboard.press('Control+Space');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('外观');
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-panel-appearance').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
