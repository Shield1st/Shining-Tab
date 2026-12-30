// 离线 E2E：全局 `/` 快捷键守卫、搜索栏键盘/IME 组合输入、长按进入编辑模式与组件拖拽/固定/删除。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LAYOUT_KEY = 'shining-layout-storage';
const FIXTURES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const SUGGEST_FIXTURE = path.join(FIXTURES_DIR, 'suggest-baidu.json');

const makeState = (pages, currentPage = 0) => ({
  pages,
  currentPage,
  general: {
    searchEngine: 'baidu',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'color',
    rotation: 'manual',
    paused: false,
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

async function readStoredState(page) {
  return page.evaluate(async (key) => {
    const result = await chrome.storage.local.get(key);
    const raw = result[key];
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  }, LAYOUT_KEY);
}

async function waitForStoredState(page, predicate, timeout = 8_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const parsed = await readStoredState(page);
    if (parsed?.state && predicate(parsed.state)) return parsed;
    await page.waitForTimeout(80);
  }
  const last = await readStoredState(page);
  throw new Error(`等待持久化状态超时，最后读取: ${JSON.stringify(last?.state?.pages?.length ?? null)}`);
}

export default async function keyboardAndEditMode(t) {
  await t.page.setViewportSize({ width: 1280, height: 800 });

  await t.ctx.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });

  await t.route('**/suggestion.baidu.com/su*', () => ({
    path: SUGGEST_FIXTURE,
    contentType: 'application/json',
  }));
  await t.route('**/suggestqueries.google.com/complete/search*', () => ({
    path: SUGGEST_FIXTURE,
    contentType: 'application/json',
  }));

  const page0 = [
    { i: 'clock-pin', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
    { i: 'search-main', x: 4, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
    { i: 'clock-drag', x: 2, y: 2, w: 2, h: 2, type: 'clock', pinned: false, data: { variant: 'default' } },
    { i: 'clock-delete', x: 8, y: 2, w: 2, h: 2, type: 'clock', pinned: false, data: { variant: 'default' } },
  ];
  const page1 = [
    {
      i: 'sc-p2',
      x: 1,
      y: 2,
      w: 1,
      h: 1,
      type: 'shortcut',
      data: { title: 'Page2Marker', url: 'https://page2.test', iconMode: 'letter' },
    },
  ];

  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({ state: makeState([page0, page1], 0), version: 5 }),
  });
  await t.reload();
  await t.page.locator('[data-search-input]').waitFor({ state: 'visible' });

  const searchInput = t.page.locator('[data-search-input]');

  // =========================================================================
  // 1. Global `/` focus shortcut & guards (normal mode, inside input, edit mode)
  // =========================================================================
  await t.page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await t.page.keyboard.press('/');
  const focusedInNormal = await t.page.evaluate(() => ({
    isSearch: document.activeElement?.hasAttribute('data-search-input') ?? false,
    value: document.activeElement instanceof HTMLInputElement ? document.activeElement.value : null,
  }));
  t.assert(focusedInNormal.isSearch, '正常模式下按 / 应聚焦搜索框');
  t.assert(focusedInNormal.value === '', `按 / 聚焦时不应把 / 写入搜索框，实际: ${focusedInNormal.value}`);

  // Inside another INPUT (AddShortcutModal URL input): pressing `/` must NOT steal focus
  await t.page.mouse.click(640, 600, { button: 'right' });
  const ctxMenu = t.page.getByTestId('context-menu');
  await ctxMenu.waitFor({ state: 'visible' });
  await ctxMenu.getByRole('menuitem', { name: '添加网页快捷方式' }).click();
  const dialog = t.page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible' });
  const urlInput = dialog.locator('input[type="text"]').first();
  await urlInput.focus();
  await t.page.keyboard.type('foo/bar');
  const insideInputState = await t.page.evaluate(() => ({
    isSearch: document.activeElement?.hasAttribute('data-search-input') ?? false,
    activeValue: document.activeElement instanceof HTMLInputElement ? document.activeElement.value : null,
  }));
  t.assert(!insideInputState.isSearch, '在弹窗输入框内按 / 不应把焦点抢到搜索框');
  t.assert(insideInputState.activeValue === 'foo/bar', `输入框应保留输入的 /，实际: ${insideInputState.activeValue}`);
  await dialog.locator('button').first().click();
  await dialog.waitFor({ state: 'hidden' });

  // In edit mode: pressing `/` must NOT focus search input
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });
  await t.page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await t.page.keyboard.press('/');
  const focusedInEdit = await t.page.evaluate(
    () => document.activeElement?.hasAttribute('data-search-input') ?? false,
  );
  t.assert(!focusedInEdit, '编辑模式下按 / 不应聚焦搜索框');
  await t.page.locator('button[title="Done"]').click();
  await t.page.locator('button[title="Edit Layout"]').waitFor({ state: 'visible' });

  // =========================================================================
  // 2. SearchWidget: ArrowUp wrap, Escape closing EngineMenu, IME isComposing
  // =========================================================================
  await searchInput.click();
  await searchInput.fill('re');
  const suggestionsBox = t.page.getByTestId('search-suggestions');
  await suggestionsBox.waitFor({ state: 'visible' });

  // ArrowUp from -1 wraps to the last suggestion ('reflex')
  await searchInput.press('ArrowUp');
  const options = suggestionsBox.locator('[role="option"]');
  const optionCount = await options.count();
  t.assert(optionCount === 8, `预期 8 条搜索建议，实际 ${optionCount}`);
  t.assert(
    (await options.nth(optionCount - 1).getAttribute('aria-selected')) === 'true',
    'ArrowUp 应回绕选中最后一条联想建议',
  );
  t.assert((await searchInput.inputValue()) === 'reflex', `ArrowUp 后输入框应为 reflex，实际 ${await searchInput.inputValue()}`);
  await t.shot('01-search-arrowup-wrap');

  // Escape closes EngineMenu without clearing the query
  await t.page.getByTestId('search-engine-button').click();
  const engineMenu = t.page.getByTestId('search-engine-menu');
  await engineMenu.waitFor({ state: 'visible' });
  await t.page.keyboard.press('Escape');
  await engineMenu.waitFor({ state: 'hidden' });
  t.assert(
    (await searchInput.inputValue()) === 'reflex',
    `Escape 关闭 EngineMenu 不应清空查询，实际: ${await searchInput.inputValue()}`,
  );

  // Clicking search input while EngineMenu is open closes EngineMenu immediately without clearing query
  await t.page.getByTestId('search-engine-button').click();
  await engineMenu.waitFor({ state: 'visible' });
  await searchInput.click();
  await engineMenu.waitFor({ state: 'hidden' });
  t.assert(
    (await searchInput.inputValue()) === 'reflex',
    `点击搜索框关闭 EngineMenu 不应清空查询，实际: ${await searchInput.inputValue()}`,
  );

  // IME isComposing: Enter must NOT submit while composing
  const openedBeforeIme = await t.page.evaluate(() => (window.__openedUrls ?? []).length);
  await searchInput.evaluate((input) => {
    const composingEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(composingEnter, 'isComposing', { value: true });
    input.dispatchEvent(composingEnter);

    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: 'reflex' }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await t.page.waitForTimeout(100);
  const openedDuringIme = await t.page.evaluate(() => (window.__openedUrls ?? []).length);
  t.assert(
    openedDuringIme === openedBeforeIme,
    `IME 组合输入期间按 Enter 不应触发搜索，实际打开次数 ${openedBeforeIme} -> ${openedDuringIme}`,
  );

  // After compositionend, Enter submits normally
  await searchInput.evaluate((input) => {
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'reflex' }));
  });
  await searchInput.press('Enter');
  const openedAfterIme = await t.page.evaluate(() => window.__openedUrls ?? []);
  t.assert(
    openedAfterIme.length === openedBeforeIme + 1 && openedAfterIme.at(-1) === 'https://www.baidu.com/s?wd=reflex',
    `结束组合输入后按 Enter 应正常搜索，实际: ${JSON.stringify(openedAfterIme)}`,
  );

  // =========================================================================
  // 3. WidgetContainer: short press vs 800ms long-press to enter edit mode
  // =========================================================================
  const dragWidget = t.page.locator('[data-widget-id="clock-drag"]');
  await dragWidget.waitFor({ state: 'visible' });
  const dragBoxInitial = await dragWidget.boundingBox();
  t.assert(dragBoxInitial !== null, 'clock-drag 应可见');

  // Short press (200ms) does NOT enter edit mode
  await t.page.mouse.move(dragBoxInitial.x + dragBoxInitial.width / 2, dragBoxInitial.y + dragBoxInitial.height / 2);
  await t.page.mouse.down();
  await t.page.waitForTimeout(200);
  await t.page.mouse.up();
  await t.page.waitForTimeout(100);
  t.assert((await t.page.locator('button[title="Done"]').count()) === 0, '短按组件不应进入编辑模式');

  // Long press (900ms > 800ms) enters edit mode
  await t.page.mouse.down();
  await t.page.waitForTimeout(900);
  await t.page.mouse.up();
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });
  await t.shot('02-long-press-edit-mode');

  // =========================================================================
  // 4. Edit mode: drag-reposition persists in chrome.storage.local
  // =========================================================================
  const startX = dragBoxInitial.x + dragBoxInitial.width / 2;
  const startY = dragBoxInitial.y + dragBoxInitial.height / 2;
  // Drag ~3 grid cells to the right and ~1 cell down
  await t.page.mouse.move(startX, startY);
  await t.page.mouse.down();
  await t.page.mouse.move(startX + 240, startY + 90, { steps: 15 });
  await t.page.mouse.up();

  const storedAfterDrag = await waitForStoredState(t.page, (state) => {
    const item = state.pages[0].find((entry) => entry.i === 'clock-drag');
    return Boolean(item) && (item.x !== 2 || item.y !== 2);
  });
  const movedClock = storedAfterDrag.state.pages[0].find((entry) => entry.i === 'clock-drag');
  t.assert(
    Boolean(movedClock) && (movedClock.x !== 2 || movedClock.y !== 2),
    `拖拽后坐标应更新并持久化，实际: ${JSON.stringify(movedClock)}`,
  );

  // Reload to verify persisted grid coordinates survive reload
  await t.reload();
  const persistedAfterReload = await waitForStoredState(t.page, (state) => {
    const item = state.pages[0].find((entry) => entry.i === 'clock-drag');
    return item?.x === movedClock.x && item?.y === movedClock.y;
  });
  t.assert(Boolean(persistedAfterReload), '刷新后拖拽的新坐标应保持不变');

  // =========================================================================
  // 5. Edit mode: pin / unpin toggles cross-page visibility, delete removes widget
  // =========================================================================
  const pageIndicator = t.page.locator('.fixed.bottom-8');
  const pageDots = pageIndicator.locator('[data-workspace-tab]');

  // Verify clock-pin is initially visible on page 2 (index 1) because pinned=true
  await pageDots.nth(1).click();
  await pageIndicator.getByText('2 / 2').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="clock-pin"]').waitFor({ state: 'visible' });

  // Return to page 1, enter edit mode, unpin clock-pin
  await pageDots.nth(0).click();
  await pageIndicator.getByText('1 / 2').waitFor({ state: 'visible' });
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.locator('button[title="Done"]').waitFor({ state: 'visible' });

  const clockPin = t.page.locator('[data-widget-id="clock-pin"]');
  await clockPin.locator('button[title="取消固定"]').click();
  await clockPin.locator('button[title="固定到所有页面"]').waitFor({ state: 'visible' });
  await waitForStoredState(t.page, (state) => {
    const item = state.pages[0].find((entry) => entry.i === 'clock-pin');
    return item?.pinned === false;
  });

  // Switch to page 2 -> clock-pin should NO LONGER be visible
  await pageDots.nth(1).click();
  await pageIndicator.getByText('2 / 2').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.locator('[data-widget-id="clock-pin"]').count()) === 0,
    '取消固定后 clock-pin 不应再出现在第 2 页',
  );

  // Switch back to page 1 -> re-pin clock-pin -> visible on page 2 again
  await pageDots.nth(0).click();
  await pageIndicator.getByText('1 / 2').waitFor({ state: 'visible' });
  await clockPin.locator('button[title="固定到所有页面"]').click();
  await clockPin.locator('button[title="取消固定"]').waitFor({ state: 'visible' });
  await waitForStoredState(t.page, (state) => {
    const item = state.pages[0].find((entry) => entry.i === 'clock-pin');
    return item?.pinned === true;
  });

  await pageDots.nth(1).click();
  await pageIndicator.getByText('2 / 2').waitFor({ state: 'visible' });
  await t.page.locator('[data-widget-id="clock-pin"]').waitFor({ state: 'visible' });

  // Return to page 1 and delete clock-delete via its edit-mode delete button
  await pageDots.nth(0).click();
  await pageIndicator.getByText('1 / 2').waitFor({ state: 'visible' });
  const clockDelete = t.page.locator('[data-widget-id="clock-delete"]');
  await clockDelete.waitFor({ state: 'visible' });
  await clockDelete.locator('button.bg-red-500').click();
  await clockDelete.waitFor({ state: 'hidden' });
  await waitForStoredState(t.page, (state) => !state.pages[0].some((entry) => entry.i === 'clock-delete'));
  await t.shot('03-edit-mode-after-delete');

  t.assert(t.pageErrors.length === 0, `页面出现 pageerror: ${t.pageErrors[0]}`);
}
