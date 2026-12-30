// Offline E2E: Compact viewport overlay geometry/containment (1024x768 & 1280x720),
// light (mist) vs. dark (midnight) wallpaper polarity, and computed theme tokens on
// FocusGlanceBar, CommandPalette, and DataTab.
const LAYOUT_KEY = 'shining-layout-storage';

const LONG_DAILY_FOCUS =
  '完成本季度所有桌面组件响应式边界检查与主题令牌迁移验收并确保在紧凑屏幕下干净截断不遮挡工具栏';

const SAMPLE_BOOKMARKS_HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
  <DT><H3>研发工具</H3>
  <DL><p>
    <DT><A HREF="https://developer.mozilla.org/">MDN Web Docs</A>
    <DT><A HREF="https://vite.dev/">Vite</A>
  </DL><p>
</DL><p>`;

function buildState(colorId) {
  const shortcuts = Array.from({ length: 12 }, (_, idx) => ({
    i: `sc-item-${idx + 1}`,
    x: 2 + (idx % 12),
    y: 2 + Math.floor(idx / 12),
    w: 1,
    h: 1,
    type: 'shortcut',
    data: {
      title: `常用站点 ${idx + 1}`,
      url: `https://example${idx + 1}.com`,
      iconMode: 'letter',
    },
  }));

  return {
    pages: [
      [
        { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
        { i: 'search', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
        { i: 'weather', x: 12, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
        ...shortcuts,
      ],
      [
        {
          i: 'folder-tools',
          x: 2,
          y: 2,
          w: 1,
          h: 1,
          type: 'folder',
          data: {
            title: '工作区',
            items: [
              { id: 'sc-linear', title: 'Linear', url: 'https://linear.app', iconMode: 'letter' },
              { id: 'sc-figma', title: 'Figma', url: 'https://figma.com', iconMode: 'letter' },
            ],
          },
        },
      ],
    ],
    currentPage: 0,
    isZenMode: false,
    general: {
      searchEngine: 'google',
      customSearchTemplate: 'https://www.google.com/search?q=%s',
      customSearchEngines: [],
      openInNewTab: true,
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
      colorId,
      customColor: '',
      dim: 15,
      blur: 0,
    },
    appearance: {
      labelStyle: 'auto',
      showLabels: true,
      iconSize: 'md',
    },
    widgets: {
      clock: { hour24: true, showSeconds: true, showLunar: true },
      weather: { locationMode: 'city', city: null },
      search: { suggest: false },
      pomodoro: { focusMinutes: 25, breakMinutes: 5, calmMode: false },
      showFocusGlance: true,
    },
    productivity: {
      dailyFocus: LONG_DAILY_FOCUS,
      dailyFocusCompleted: false,
      todos: [
        { id: 'todo-1', text: '检查紧凑视口边界', completed: false, createdAt: 1 },
        { id: 'todo-2', text: '核对主题色计算样式', completed: false, createdAt: 2 },
      ],
      pomodoro: {
        phase: 'focus',
        status: 'paused',
        remainingMs: 18 * 60_000,
        endsAt: null,
        completedSessions: 1,
      },
    },
  };
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function assertInsideViewport(t, box, viewport, label) {
  t.assert(box !== null, `${label} 应渲染有效 boundingBox`);
  t.assert(
    box.x >= -1 &&
      box.y >= -1 &&
      box.x + box.width <= viewport.width + 1 &&
      box.y + box.height <= viewport.height + 1,
    `${label} 超出视口 ${viewport.width}x${viewport.height}: ${JSON.stringify(box)}`,
  );
}

async function assertCompactViewportGeometry(t, viewport, tag) {
  await t.page.setViewportSize(viewport);
  await t.page.waitForTimeout(250);

  const focusBar = t.page.getByTestId('focus-glance-bar');
  const pomodoroPill = t.page.getByTestId('pomodoro-toolbar-pill');
  const zenBtn = t.page.getByTestId('zen-mode-trigger');
  const prodBtn = t.page.getByTestId('productivity-trigger');
  const editBtn = t.page.locator('button[title="编辑布局"]');
  const settingsBtn = t.page.locator('[data-testid="settings-trigger"]');

  await focusBar.waitFor({ state: 'visible' });
  await pomodoroPill.waitFor({ state: 'visible' });

  const focusBox = await focusBar.boundingBox();
  const pillBox = await pomodoroPill.boundingBox();
  const toolbarBoxes = {
    zen: await zenBtn.boundingBox(),
    productivity: await prodBtn.boundingBox(),
    edit: await editBtn.boundingBox(),
    settings: await settingsBtn.boundingBox(),
  };

  assertInsideViewport(t, focusBox, viewport, `[${tag}] FocusGlanceBar`);
  assertInsideViewport(t, pillBox, viewport, `[${tag}] pomodoro-toolbar-pill`);
  for (const [name, box] of Object.entries(toolbarBoxes)) {
    assertInsideViewport(t, box, viewport, `[${tag}] toolbar.${name}`);
    t.assert(
      !boxesOverlap(focusBox, box),
      `[${tag}] FocusGlanceBar 与 toolbar.${name} 重叠: ${JSON.stringify({ focusBox, box })}`,
    );
    t.assert(
      !boxesOverlap(pillBox, box),
      `[${tag}] pomodoro-toolbar-pill 与 toolbar.${name} 重叠: ${JSON.stringify({ pillBox, box })}`,
    );
  }

  t.assert(
    !boxesOverlap(focusBox, pillBox),
    `[${tag}] FocusGlanceBar 与 pomodoro-toolbar-pill 重叠: ${JSON.stringify({ focusBox, pillBox })}`,
  );

  // Verify long daily focus text truncates cleanly inside FocusGlanceBar
  const focusTruncation = await t.page.getByTestId('focus-glance-text').evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  t.assert(
    focusTruncation.scrollWidth > focusTruncation.clientWidth,
    `[${tag}] 长专注文本应触发截断: ${JSON.stringify(focusTruncation)}`,
  );

  // Verify header overlays clear the top of the workspace grid items
  const gridTop = await t.page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('[data-testid="workspace-grid-layer"] .react-grid-item'));
    if (items.length === 0) return null;
    return Math.min(...items.map((el) => el.getBoundingClientRect().top));
  });
  t.assert(gridTop !== null, `[${tag}] 网格应包含可见项`);
  t.assert(
    focusBox.y + focusBox.height <= gridTop + 1,
    `[${tag}] FocusGlanceBar (${focusBox.y + focusBox.height}) 不应遮挡网格顶部 (${gridTop})`,
  );
  t.assert(
    pillBox.y + pillBox.height <= gridTop + 1,
    `[${tag}] pomodoro-toolbar-pill (${pillBox.y + pillBox.height}) 不应遮挡网格顶部 (${gridTop})`,
  );

  // CommandPalette containment & scrollability
  await t.page.keyboard.press('Control+k');
  const palette = t.page.getByTestId('command-palette');
  const paletteList = t.page.getByTestId('command-palette-list');
  await palette.waitFor({ state: 'visible' });

  const paletteBox = await palette.boundingBox();
  const listBox = await paletteList.boundingBox();
  assertInsideViewport(t, paletteBox, viewport, `[${tag}] CommandPalette`);
  t.assert(
    listBox !== null && listBox.y + listBox.height <= paletteBox.y + paletteBox.height + 1,
    `[${tag}] CommandPalette 列表不应溢出面板边界`,
  );
  const listScroll = await paletteList.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
  }));
  t.assert(
    listScroll.scrollHeight > listScroll.clientHeight,
    `[${tag}] CommandPalette 结果较多时应可滚动: ${JSON.stringify(listScroll)}`,
  );
  if (viewport.width === 1024) {
    await t.shot(`${tag}-command-palette-1024x768`);
  }
  await t.page.keyboard.press('Escape');
  await palette.waitFor({ state: 'hidden' });

  // ZenHeroClock containment & centering
  await zenBtn.click();
  const heroClock = t.page.getByTestId('zen-hero-clock');
  await heroClock.waitFor({ state: 'visible' });
  await t.page.waitForTimeout(300);

  const heroBox = await heroClock.boundingBox();
  assertInsideViewport(t, heroBox, viewport, `[${tag}] ZenHeroClock`);
  const centerX = heroBox.x + heroBox.width / 2;
  const centerY = heroBox.y + heroBox.height / 2;
  t.assert(
    Math.abs(centerX - viewport.width / 2) <= 24 && Math.abs(centerY - viewport.height / 2) <= 24,
    `[${tag}] ZenHeroClock 应居中显示: center=(${centerX.toFixed(1)}, ${centerY.toFixed(1)}), viewport=${viewport.width}x${viewport.height}`,
  );
  if (viewport.width === 1024) {
    await t.shot(`${tag}-zen-clock-1024x768`);
  }
  await t.page.keyboard.press('Escape');
  await heroClock.waitFor({ state: 'hidden' });
}

export default async function overlayResponsiveAndTheme(t) {
  // 1. Light wallpaper (mist -> data-tone="dark") geometry & polarity checks at 1024x768 and 1280x720
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: buildState('mist'), version: 5 }) });
  await t.reload();

  const mistTone = await t.page.evaluate(() => ({
    tone: document.documentElement.dataset.tone,
    isDark: document.documentElement.classList.contains('dark'),
  }));
  t.assert(mistTone.tone === 'dark' && !mistTone.isDark, `mist 浅色壁纸应为 data-tone="dark" 且非 dark 类: ${JSON.stringify(mistTone)}`);

  await assertCompactViewportGeometry(t, { width: 1024, height: 768 }, 'mist-1024x768');
  await assertCompactViewportGeometry(t, { width: 1280, height: 720 }, 'mist-1280x720');
  await t.shot('01-mist-1280x720-canvas');

  // Verify light wallpaper polarity computed colors on FocusGlanceBar & ZenHeroClock
  const mistOverlayStyles = await t.page.evaluate(() => {
    const toRgba = (color) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a, raw: color };
    };
    const bar = document.querySelector('[data-testid="focus-glance-bar"]');
    const barStyle = bar ? getComputedStyle(bar) : null;
    return {
      barBg: barStyle ? toRgba(barStyle.backgroundColor) : null,
      barColor: barStyle ? toRgba(barStyle.color) : null,
    };
  });
  t.assert(
    mistOverlayStyles.barBg &&
      mistOverlayStyles.barBg.r > 240 &&
      mistOverlayStyles.barBg.g > 240 &&
      mistOverlayStyles.barBg.b > 240 &&
      mistOverlayStyles.barBg.a > 100,
    `mist 浅色壁纸下 FocusGlanceBar 应为浅色玻璃背景，实测 ${JSON.stringify(mistOverlayStyles.barBg)}`,
  );
  t.assert(
    mistOverlayStyles.barColor &&
      mistOverlayStyles.barColor.r < 90 &&
      mistOverlayStyles.barColor.g < 90 &&
      mistOverlayStyles.barColor.b < 90,
    `mist 浅色壁纸下 FocusGlanceBar 文字应为深色，实测 ${JSON.stringify(mistOverlayStyles.barColor)}`,
  );

  await t.page.getByTestId('zen-mode-trigger').click();
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });
  const mistZenColors = await t.page.getByTestId('zen-hero-clock').evaluate((el) => ({
    mainColor: getComputedStyle(el).color,
    dateColor: el.children[1] ? getComputedStyle(el.children[1]).color : '',
  }));
  t.assert(
    mistZenColors.mainColor === 'rgb(24, 24, 27)',
    `mist 浅色壁纸下 ZenHeroClock 主文字应为深色 rgb(24, 24, 27)，实测 ${mistZenColors.mainColor}`,
  );
  t.assert(
    mistZenColors.dateColor === 'rgba(24, 24, 27, 0.7)',
    `mist 浅色壁纸下 ZenHeroClock 日期文字应为 rgba(24, 24, 27, 0.7)，实测 ${mistZenColors.dateColor}`,
  );
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });

  // 2. Dark wallpaper (midnight -> data-tone="light") polarity + custom accent (rose) & glass blur (8px)
  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: buildState('midnight'), version: 5 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 720 });
  await t.page.waitForTimeout(250);

  const midnightTone = await t.page.evaluate(() => ({
    tone: document.documentElement.dataset.tone,
    isDark: document.documentElement.classList.contains('dark'),
  }));
  t.assert(
    midnightTone.tone === 'light' && midnightTone.isDark,
    `midnight 深色壁纸应为 data-tone="light" 且启用 dark 类: ${JSON.stringify(midnightTone)}`,
  );

  // Check ZenHeroClock light text polarity on midnight
  await t.page.getByTestId('zen-mode-trigger').click();
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });
  const midnightZenColors = await t.page.getByTestId('zen-hero-clock').evaluate((el) => ({
    mainColor: getComputedStyle(el).color,
    dateColor: el.children[1] ? getComputedStyle(el.children[1]).color : '',
  }));
  t.assert(
    midnightZenColors.mainColor === 'rgb(255, 255, 255)',
    `midnight 深色壁纸下 ZenHeroClock 主文字应为白色 rgb(255, 255, 255)，实测 ${midnightZenColors.mainColor}`,
  );
  t.assert(
    midnightZenColors.dateColor === 'rgba(255, 255, 255, 0.78)',
    `midnight 深色壁纸下 ZenHeroClock 日期文字应为 rgba(255, 255, 255, 0.78)，实测 ${midnightZenColors.dateColor}`,
  );
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });

  // Select custom rose accent (#f43f5e -> rgb(244, 63, 94)) and 8px glass blur in AppearanceTab
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('settings-panel-appearance').waitFor({ state: 'visible' });
  await t.page.getByTestId('glass-blur-slider').fill('8');
  await t.page.getByTestId('accent-color-rose').click();
  await t.page.waitForFunction(
    () =>
      document.documentElement.style.getPropertyValue('--accent').trim() === '#f43f5e' &&
      document.documentElement.style.getPropertyValue('--glass-blur').trim() === '8px',
  );
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  // 2a. FocusGlanceBar computed styles on midnight + rose + 8px blur
  await t.page.getByTestId('focus-glance-toggle').click();
  t.assert(
    (await t.page.getByTestId('focus-glance-toggle').getAttribute('aria-pressed')) === 'true',
    '点击专注条复选框应进入已完成状态',
  );
  // Wait for 150ms transition-colors on toggle & chip to finish
  await t.page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector('[data-testid="focus-glance-toggle"]')).backgroundColor ===
        'rgb(244, 63, 94)' &&
      getComputedStyle(document.querySelector('[data-testid="focus-glance-todo-chip"]')).color ===
        'rgb(244, 63, 94)',
  );
  const focusComputed = await t.page.evaluate(() => {
    const toRgba = (color) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a, raw: color };
    };
    const bar = getComputedStyle(document.querySelector('[data-testid="focus-glance-bar"]'));
    const toggle = getComputedStyle(document.querySelector('[data-testid="focus-glance-toggle"]'));
    const chip = getComputedStyle(document.querySelector('[data-testid="focus-glance-todo-chip"]'));
    return {
      barBg: toRgba(bar.backgroundColor),
      barColor: toRgba(bar.color),
      barBlur: bar.backdropFilter,
      toggleBg: toggle.backgroundColor,
      toggleBorder: toggle.borderColor,
      chipBg: chip.backgroundColor,
      chipColor: chip.color,
    };
  });
  t.assert(
    focusComputed.barBg.r < 30 &&
      focusComputed.barBg.g < 30 &&
      focusComputed.barBg.b < 30 &&
      focusComputed.barBg.a > 60 &&
      focusComputed.barColor.r > 220 &&
      focusComputed.barColor.g > 220 &&
      focusComputed.barColor.b > 220,
    `midnight 深色壁纸下 FocusGlanceBar 应为深色玻璃与浅色文字，实测 ${JSON.stringify(focusComputed)}`,
  );
  t.assert(
    focusComputed.barBlur.includes('blur(8px)'),
    `FocusGlanceBar backdropFilter 应反映 8px 模糊，实测 ${focusComputed.barBlur}`,
  );
  t.assert(
    focusComputed.toggleBg === 'rgb(244, 63, 94)' && focusComputed.toggleBorder === 'rgb(244, 63, 94)',
    `FocusGlanceBar 勾选框应使用 rose 强调色，实测 ${JSON.stringify(focusComputed)}`,
  );
  t.assert(
    focusComputed.chipBg === 'rgba(244, 63, 94, 0.24)' && focusComputed.chipColor === 'rgb(244, 63, 94)',
    `FocusGlanceBar 待办芯片应使用 rose 强调色令牌，实测 ${JSON.stringify(focusComputed)}`,
  );
  await t.shot('02-midnight-rose-focus-glance');

  // 2b. CommandPalette computed styles on midnight + rose + 8px blur
  await t.page.keyboard.press('Control+k');
  await t.page.getByTestId('command-palette').waitFor({ state: 'visible' });
  await t.page.getByTestId('command-palette-input').fill('!ddg shining');
  await t.page.getByTestId('palette-engine-badge').waitFor({ state: 'visible' });

  const paletteComputed = await t.page.evaluate(() => {
    const toRgba = (color) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a, raw: color };
    };
    const dialog = getComputedStyle(document.querySelector('[data-testid="command-palette"]'));
    const active = getComputedStyle(
      document.querySelector('[data-testid="command-palette"] [role="option"][aria-selected="true"]'),
    );
    const badge = getComputedStyle(document.querySelector('[data-testid="palette-engine-badge"]'));
    return {
      dialogBg: toRgba(dialog.backgroundColor),
      dialogBlur: dialog.backdropFilter,
      activeBg: active.backgroundColor,
      badgeBg: badge.backgroundColor,
      badgeColor: badge.color,
      badgeBorder: toRgba(badge.borderColor),
    };
  });
  t.assert(
    paletteComputed.dialogBg.r < 45 &&
      paletteComputed.dialogBg.g < 45 &&
      paletteComputed.dialogBg.b < 55 &&
      paletteComputed.dialogBg.a > 180,
    `midnight 深色壁纸下 CommandPalette 应为深色玻璃表面，实测 ${JSON.stringify(paletteComputed.dialogBg)}`,
  );
  t.assert(
    paletteComputed.dialogBlur.includes('blur(8px)'),
    `CommandPalette backdropFilter 应反映 8px 模糊，实测 ${paletteComputed.dialogBlur}`,
  );
  t.assert(
    paletteComputed.activeBg === 'rgba(244, 63, 94, 0.24)',
    `CommandPalette 选中项背景应使用 --accent-soft，实测 ${paletteComputed.activeBg}`,
  );
  t.assert(
    paletteComputed.badgeBg === 'rgba(244, 63, 94, 0.24)' &&
      paletteComputed.badgeColor === 'rgb(244, 63, 94)' &&
      paletteComputed.badgeBorder.r > 200 &&
      paletteComputed.badgeBorder.g < 100 &&
      paletteComputed.badgeBorder.a > 40,
    `CommandPalette 引擎徽章应使用 rose 强调色令牌，实测 ${JSON.stringify(paletteComputed)}`,
  );
  await t.shot('03-midnight-rose-command-palette');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('command-palette').waitFor({ state: 'hidden' });

  // 2c. DataTab computed styles on midnight + rose
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-data').click();
  await t.page.getByTestId('bookmarks-import-button').waitFor({ state: 'visible' });

  await t.page.getByTestId('bookmarks-file-input').setInputFiles({
    name: 'bookmarks.html',
    mimeType: 'text/html',
    buffer: Buffer.from(SAMPLE_BOOKMARKS_HTML, 'utf8'),
  });
  await t.page.getByTestId('bookmarks-preview-card').waitFor({ state: 'visible' });

  const dataTabComputed = await t.page.evaluate(() => {
    const exportBtn = Array.from(document.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === '导出备份',
    );
    const importBtn = document.querySelector('[data-testid="bookmarks-import-button"]');
    const toggleAll = document.querySelector('[data-testid="bookmarks-toggle-all"]');
    const checkbox = document.querySelector('[data-testid^="bookmarks-folder-checkbox-"]');
    const confirmBtn = document.querySelector('[data-testid="bookmarks-preview-confirm"]');
    return {
      exportBg: exportBtn ? getComputedStyle(exportBtn).backgroundColor : '',
      importBg: importBtn ? getComputedStyle(importBtn).backgroundColor : '',
      toggleAllColor: toggleAll ? getComputedStyle(toggleAll).color : '',
      checkboxAccent: checkbox ? getComputedStyle(checkbox).accentColor : '',
      confirmBg: confirmBtn ? getComputedStyle(confirmBtn).backgroundColor : '',
    };
  });
  t.assert(
    dataTabComputed.exportBg === 'rgb(244, 63, 94)' &&
      dataTabComputed.importBg === 'rgb(244, 63, 94)' &&
      dataTabComputed.confirmBg === 'rgb(244, 63, 94)',
    `DataTab 主操作按钮应使用 rose 强调色，实测 ${JSON.stringify(dataTabComputed)}`,
  );
  t.assert(
    dataTabComputed.toggleAllColor === 'rgb(244, 63, 94)',
    `DataTab 全选按钮文字应使用 rose 强调色，实测 ${dataTabComputed.toggleAllColor}`,
  );
  t.assert(
    dataTabComputed.checkboxAccent === 'rgb(244, 63, 94)',
    `DataTab 书签文件夹复选框应使用 rose accent-color，实测 ${dataTabComputed.checkboxAccent}`,
  );
  await t.shot('04-midnight-rose-data-tab');

  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误: ${t.pageErrors.map(String).join('; ')}`);
}
