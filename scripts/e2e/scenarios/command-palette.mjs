export default async function commandPalette(t) {
  await t.reload();
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });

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
  await t.page.waitForSelector('[data-testid="settings-trigger"]', { state: 'visible' });
  await t.page.waitForTimeout(300);

  // Open via top-right toolbar Command Palette trigger and verify Simplified Chinese placeholder
  const toolbarTrigger = t.page.getByTestId('command-palette-trigger');
  await toolbarTrigger.waitFor({ state: 'visible' });
  const triggerTitle = await toolbarTrigger.getAttribute('title');
  t.assert(
    triggerTitle === '命令面板 (⌘K)' || triggerTitle === '命令面板 (Ctrl+K)',
    `预期工具栏按钮提示包含快捷键，实际: ${triggerTitle}`,
  );
  await toolbarTrigger.click();
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  const placeholder = await t.page.getByTestId('command-palette-input').getAttribute('placeholder');
  t.assert(
    placeholder === '搜索快捷方式、命令，或输入 待办 / 专注 / 便签 / 算式…',
    `预期中文占位提示，实际: ${placeholder}`,
  );
  // Empty launch history should not show 最近常用 section
  t.assert(
    (await t.page.getByTestId('command-palette').getByText('最近常用').count()) === 0,
    '无启动历史时不应显示「最近常用」分组',
  );
  await t.shot('palette-open-toolbar');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  // Stub window.open so offline launch & batch-open tests can verify opened URLs without external navigation
  await t.page.evaluate(() => {
    window.__e2eOpened = [];
    window.open = (url, target) => {
      window.__e2eOpened.push({ url: String(url), target: String(target ?? '') });
      return null;
    };
  });

  // Open via Ctrl+K
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.shot('palette-open');

  // Filter cross-page nested folder shortcut and launch it in new tab to record frecency
  await t.page.getByTestId('command-palette-input').fill('mdn');
  const mdnItem = t.page.getByTestId('palette-item-folder-shortcut:folder-dev:sc-mdn');
  await mdnItem.waitFor({ state: 'visible' });
  const mdnText = await mdnItem.textContent();
  t.assert(mdnText?.includes('第 2 页 · 常用工具'), `预期显示跨页与文件夹标签，实际: ${mdnText}`);
  await t.shot('palette-filtered');
  await t.page.keyboard.press('Control+Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  const openedAfterMdn = await t.page.evaluate(() => window.__e2eOpened);
  t.assert(
    openedAfterMdn.some(
      (entry) => entry.url.replace(/\/$/, '') === 'https://developer.mozilla.org' && entry.target === '_blank',
    ),
    `预期 Ctrl+Enter 在新标签页打开 MDN，实际: ${JSON.stringify(openedAfterMdn)}`,
  );

  // Reopen with empty query: 最近常用 should now promote MDN 文档 to the top
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('palette-item-folder-shortcut:folder-dev:sc-mdn').waitFor({ state: 'visible' });
  const firstOptionTestId = await t.page
    .getByTestId('command-palette')
    .locator('[role="option"]')
    .first()
    .getAttribute('data-testid');
  t.assert(
    firstOptionTestId === 'palette-item-folder-shortcut:folder-dev:sc-mdn',
    `预期最近启动的 MDN 文档置顶于「最近常用」，实际首项: ${firstOptionTestId}`,
  );
  const paletteTextWithRecent = await t.page.getByTestId('command-palette').textContent();
  t.assert(paletteTextWithRecent?.includes('最近常用'), '启动快捷方式后空查询应显示「最近常用」分组');
  t.assert(
    paletteTextWithRecent?.includes('新标签页 / 全部打开'),
    '命令面板底部快捷键提示应包含「新标签页 / 全部打开」',
  );
  await t.shot('palette-recent');

  // Folder batch open via Ctrl+Enter on folder result
  await t.page.evaluate(() => {
    window.__e2eOpened = [];
  });
  await t.page.getByTestId('command-palette-input').fill('常用工具');
  const folderItem = t.page.getByTestId('palette-item-folder:folder-dev');
  await folderItem.waitFor({ state: 'visible' });
  await folderItem.hover();
  await t.page.keyboard.press('Control+Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  const openedFolderLinks = await t.page.evaluate(() => window.__e2eOpened);
  t.assert(
    openedFolderLinks.length === 2 &&
      openedFolderLinks.some((entry) => entry.url.replace(/\/$/, '') === 'https://developer.mozilla.org') &&
      openedFolderLinks.some((entry) => entry.url.replace(/\/$/, '') === 'https://vite.dev'),
    `预期 Ctrl+Enter 批量打开文件夹全部链接，实际: ${JSON.stringify(openedFolderLinks)}`,
  );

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

  // Quick-capture todo via Chinese prefix
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('待办 买牛奶');
  const todoCapture = t.page.getByTestId('palette-item-quick-capture:todo');
  await todoCapture.waitFor({ state: 'visible' });
  await t.shot('palette-quick-capture');
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.getByTestId('toaster').waitFor({ state: 'visible' });
  const todoToast = await t.page.getByTestId('toaster').textContent();
  t.assert(todoToast?.includes('已添加待办：买牛奶'), `预期显示待办添加提示，实际: ${todoToast}`);

  // Quick-capture daily focus via English prefix
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('focus 完成评审');
  await t.page.getByTestId('palette-item-quick-capture:focus').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  const focusToast = await t.page.getByTestId('toaster').textContent();
  t.assert(focusToast?.includes('已更新今日专注：完成评审'), `预期显示专注更新提示，实际: ${focusToast}`);

  // Quick-capture note via Chinese prefix and verify persistence in Notes tab
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('便签 下午三点同步设计稿');
  await t.page.getByTestId('palette-item-quick-capture:note').waitFor({ state: 'visible' });
  await t.shot('palette-quick-note');
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="toaster"]');
    return el?.textContent?.includes('已追加到便签');
  });
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('打开随手便签');
  await t.page.getByTestId('palette-item-command:open-productivity-notes').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-panel-notes').waitFor({ state: 'visible' });
  const notesValue = await t.page.getByTestId('productivity-panel-notes').locator('textarea').inputValue();
  t.assert(notesValue.includes('下午三点同步设计稿'), `预期便签面板包含已追加内容，实际: ${notesValue}`);
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });

  // Inline math evaluation & copy toast
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('= 128 * 24');
  const calcItem = t.page.getByTestId('palette-item-calculator');
  await calcItem.waitFor({ state: 'visible' });
  const calcText = await calcItem.textContent();
  t.assert(calcText?.includes('3072'), `预期显示计算结果 3072，实际: ${calcText}`);
  await t.shot('palette-math');
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="toaster"]');
    return el?.textContent?.includes('已复制计算结果：3072');
  });

  // Invalid/plain-number math falls back safely without calculator entry
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('2026');
  t.assert((await t.page.getByTestId('palette-item-calculator').count()) === 0, '纯数字不应触发计算器');
  await t.page.getByTestId('command-palette-input').fill('1/0');
  t.assert((await t.page.getByTestId('palette-item-calculator').count()) === 0, '除以零不应触发计算器');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  // Productivity command: open Todo tab and verify quick-captured items persisted
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('打开待办');
  await t.page.getByTestId('palette-item-command:open-productivity-todo').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('productivity-panel-todo').waitFor({ state: 'visible' });
  const drawerText = await t.page.getByTestId('productivity-panel-todo').textContent();
  t.assert(drawerText?.includes('买牛奶'), `预期效率面板显示已添加待办，实际: ${drawerText}`);
  const focusValue = await t.page.getByTestId('daily-focus-input').inputValue();
  t.assert(focusValue === '完成评审', `预期今日专注为「完成评审」，实际: ${focusValue}`);
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('productivity-drawer').waitFor({ state: 'hidden' });

  // Pomodoro start/pause toggle from command palette
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('番茄');
  await t.page.getByTestId('palette-item-command:pomodoro-toggle').waitFor({ state: 'visible' });
  await t.shot('palette-pomodoro');
  await t.page.getByTestId('palette-item-command:pomodoro-toggle').click();
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('暂停番茄');
  const pauseCmd = t.page.getByTestId('palette-item-command:pomodoro-toggle');
  await pauseCmd.waitFor({ state: 'visible' });
  const pauseText = await pauseCmd.textContent();
  t.assert(pauseText?.includes('暂停番茄钟'), `预期番茄钟运行后显示暂停命令，实际: ${pauseText}`);
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  // Dynamic page switch command (switch to page 2)
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette-input').fill('切换到第 2 页');
  await t.page.getByTestId('palette-item-command:switch-page:1').waitFor({ state: 'visible' });
  await t.page.keyboard.press('Enter');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });
  // Folder '常用工具' lives on page 2 and should now be visible on the grid.
  await t.page.getByText('常用工具').waitFor({ state: 'visible' });

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
