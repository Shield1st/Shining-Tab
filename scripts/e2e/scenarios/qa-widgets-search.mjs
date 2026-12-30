// QA 主流程 2：组件设置、搜索、编辑模式、布局与持久化。
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');
const LAYOUT_KEY = 'shining-layout-storage';

const HANGZHOU = { name: '杭州', latitude: 30.29365, longitude: 120.16142, admin: '浙江省', country: '中国' };

const makeState = (overrides = {}) => ({
  pages: [
    [
      { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 2, y: 0, w: 6, h: 1, type: 'search', pinned: true },
      { i: 'weather', x: 8, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
      { i: 'sc-1', x: 0, y: 3, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'GitHub', url: 'https://github.com' } },
      { i: 'sc-2', x: 1, y: 3, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'Bilibili', url: 'https://bilibili.com' } },
    ],
    [],
  ],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'color', rotation: 'manual', bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'mist', customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
  ...overrides,
});

const readStored = (t) => t.evalExt(async (key) => JSON.parse((await chrome.storage.local.get(key))[key]).state, LAYOUT_KEY);

const openSettings = async (t, tab = 'widgets') => {
  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId(`settings-tab-${tab}`).click();
};

const closeSettings = async (t) => {
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
};

const clearToasts = async (t) => {
  for (let i = 0; i < 30 && (await t.page.getByTestId('toaster').count()); i += 1) await t.page.waitForTimeout(100);
};

// Lunar date such as 十月初十 / 腊月廿一; not tied to the day the test runs.
const LUNAR_RE = /[正一二三四五六七八九十冬腊]+月(初|十|廿|二十|三十)/;

export default async function qaWidgetsSearch(t) {
  let weatherFail = false;

  await t.page.addInitScript(() => {
    window.__openedUrls = [];
    window.open = (url) => {
      window.__openedUrls.push(String(url));
      return null;
    };
  });

  await t.route('**/v1/forecast*', () => {
    if (weatherFail) return { status: 500, body: 'oops' };
    return { path: path.join(FIXTURES, 'weather-sunny.json'), contentType: 'application/json' };
  });
  await t.route('**/geocoding-api.open-meteo.com/v1/search*', () => ({
    path: path.join(FIXTURES, 'geocode-hangzhou.json'),
    contentType: 'application/json',
  }));
  await t.route('**/suggestion.baidu.com/su*', () => ({
    path: path.join(FIXTURES, 'suggest-baidu.json'),
    contentType: 'application/json',
  }));

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: makeState(), version: 5 }) });
  await t.reload();
  await t.page.waitForSelector('.layout');
  await t.page.waitForTimeout(600);

  // ---------- 时钟设置 ----------
  const clockText = () => t.page.getByTestId('clock-minimal').innerText();
  const initialClock = await clockText();
  t.log('CLOCK INITIAL', JSON.stringify(initialClock));
  t.assert(/^\d{2}:\d{2}/.test(initialClock), `24h 极简时钟应以 HH:mm 开头，实际 ${initialClock}`);
  t.assert(initialClock.includes('月') && initialClock.includes('周'), `应显示日期，实际 ${initialClock}`);
  t.assert(LUNAR_RE.test(initialClock), `应显示农历日期，实际 ${initialClock}`);

  await openSettings(t, 'widgets');
  const panel = t.page.getByTestId('settings-panel-widgets');
  await panel.getByText('显示秒', { exact: true }).click();
  await panel.getByText('24 小时制', { exact: true }).click();
  await panel.getByText('显示农历', { exact: true }).click();
  await t.page.waitForTimeout(400);
  let clock = await clockText();
  t.log('CLOCK 12H SECONDS', JSON.stringify(clock));
  t.assert(/上午|下午/.test(clock), `12 小时制应显示上午/下午，实际 ${clock}`);
  t.assert(!LUNAR_RE.test(clock), `关闭农历后不应显示农历，实际 ${clock}`);
  const clockState = (await readStored(t)).widgets.clock;
  t.assert(clockState.showSeconds === true && clockState.hour24 === false && clockState.showLunar === false, `时钟设置未保存: ${JSON.stringify(clockState)}`);
  t.log('CLOCK SETTINGS', JSON.stringify(clockState));
  await t.shot('20-clock-12h');

  await panel.getByText('显示秒', { exact: true }).click();
  await panel.getByText('24 小时制', { exact: true }).click();
  await panel.getByText('显示农历', { exact: true }).click();
  await t.page.waitForTimeout(300);

  // ---------- 天气：定位失败 → 设置城市 ----------
  await closeSettings(t);
  await t.page.getByTestId('weather-unlocated').waitFor({ state: 'visible', timeout: 15_000 });
  t.assert((await t.page.getByRole('button', { name: '设置城市' }).count()) === 1, '定位失败应显示设置城市按钮');
  await t.shot('21-weather-unlocated');

  await t.page.getByRole('button', { name: '设置城市' }).click();
  await t.page.getByTestId('settings-panel-widgets').waitFor({ state: 'visible' });
  await t.page.getByTestId('weather-city-input').fill('杭州');
  await t.page.getByTestId('weather-city-result-0').waitFor({ state: 'visible', timeout: 10_000 });
  await t.page.getByTestId('weather-city-result-0').click();
  await closeSettings(t);
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 20_000 });
  await t.page.waitForFunction(() => document.body.innerText.includes('杭州'), undefined, { timeout: 20_000 });
  t.log('WEATHER TEXT', JSON.stringify(await t.page.getByTestId('weather-current').innerText()));
  const storedWeather = (await readStored(t)).widgets.weather;
  t.assert(storedWeather.locationMode === 'city' && storedWeather.city?.name === '杭州', `城市未保存: ${JSON.stringify(storedWeather)}`);
  await t.shot('22-weather-hangzhou');

  // 天气接口失败 → 重试
  weatherFail = true;
  await t.page.evaluate(async () => {
    const prefixes = ['weather_cache:', 'shining_weather_v2', 'shining_weather'];
    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all).filter((key) => prefixes.some((prefix) => key.startsWith(prefix)));
    if (keys.length > 0) await chrome.storage.local.remove(keys);
    for (const key of Object.keys(localStorage)) {
      if (prefixes.some((prefix) => key.startsWith(prefix))) localStorage.removeItem(key);
    }
  });
  await t.reload();
  await t.page.getByText('天气获取失败', { exact: true }).waitFor({ timeout: 20_000 });
  t.assert((await t.page.getByRole('button', { name: '重试' }).count()) === 1, '天气失败时应显示重试按钮');
  await t.shot('23-weather-failed');
  weatherFail = false;
  await t.page.getByRole('button', { name: '重试' }).click();
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 20_000 });
  await t.page.getByText('天气获取失败', { exact: true }).waitFor({ state: 'detached', timeout: 20_000 });
  await t.shot('24-weather-retry-ok');

  // ---------- 搜索 ----------
  const input = t.page.locator('[data-search-input]');
  await t.page.getByTestId('search-engine-button').click();
  const engineMenu = t.page.getByTestId('search-engine-menu');
  await engineMenu.waitFor({ state: 'visible' });
  const engineText = await engineMenu.innerText();
  t.log('ENGINE MENU', JSON.stringify(engineText));
  for (const name of ['Google', 'Bing', 'Baidu', 'DuckDuckGo', '管理引擎']) {
    t.assert(engineText.includes(name), `引擎菜单缺少 ${name}`);
  }
  await t.page.getByTestId('search-engine-option-baidu').click();
  t.assert((await readStored(t)).general.searchEngine === 'baidu', '框内切换引擎未持久化');
  t.assert(await input.evaluate((el) => el === document.activeElement), '选择引擎后应聚焦输入框');

  await input.fill('hello world');
  await input.press('Enter');
  let opened = await t.page.evaluate(() => window.__openedUrls);
  t.assert(opened.at(-1) === 'https://www.baidu.com/s?wd=hello%20world' || opened.at(-1) === 'https://www.baidu.com/s?wd=hello+world', `搜索打开地址异常: ${opened.at(-1)}`);

  await input.fill('github.com');
  await input.press('Enter');
  opened = await t.page.evaluate(() => window.__openedUrls);
  t.assert(opened.at(-1) === 'https://github.com', `网址直达异常: ${opened.at(-1)}`);
  t.log('OPENED URLS', JSON.stringify(opened));

  // 联想
  await input.fill('re');
  await t.page.getByTestId('search-suggestions').waitFor({ state: 'visible', timeout: 10_000 });
  const suggestions = await t.page.getByTestId('search-suggestions').innerText();
  t.log('SUGGESTIONS', JSON.stringify(suggestions));
  const suggestionStyles = await t.page.getByTestId('search-suggestions').evaluate((root) => {
    const items = [...root.querySelectorAll('button, [role="option"], li')];
    const first = items[0];
    return {
      count: items.length,
      color: first ? getComputedStyle(first).color : null,
      fontSize: first ? getComputedStyle(first).fontSize : null,
      bg: first ? getComputedStyle(first).backgroundColor : null,
      html: root.innerHTML.slice(0, 500),
    };
  });
  t.log('SUGGESTION STYLES', JSON.stringify(suggestionStyles));
  await t.shot('25a-suggestions-open');
  await input.press('ArrowDown');
  await input.press('ArrowDown');
  await input.press('Enter');
  opened = await t.page.evaluate(() => window.__openedUrls);
  t.log('SUGGEST OPENED', opened.at(-1));
  t.assert(/https:\/\/www\.baidu\.com\/s\?wd=/.test(opened.at(-1) ?? ''), `联想搜索地址异常: ${opened.at(-1)}`);
  await t.shot('25-search-suggestions');

  // Esc 关闭联想并恢复原输入
  await input.fill('re');
  await t.page.getByTestId('search-suggestions').waitFor({ state: 'visible', timeout: 10_000 });
  await input.press('ArrowDown');
  const valueAfterArrow = await input.inputValue();
  await input.press('Escape');
  await t.page.waitForTimeout(300);
  const suggestionCount = await t.page.getByTestId('search-suggestions').count();
  const suggestionVisible = suggestionCount ? await t.page.getByTestId('search-suggestions').first().isVisible() : false;
  const valueAfterEsc = await input.inputValue();
  t.log('AFTER ESC', JSON.stringify({ valueAfterArrow, suggestionCount, suggestionVisible, valueAfterEsc }));
  await t.shot('25b-after-esc');
  t.assert(valueAfterArrow !== 're', `方向键应把选中项写入输入框，实际 ${valueAfterArrow}`);
  t.assert(!suggestionVisible, 'Esc 后联想下拉应关闭（DESIGN §10.5.1）');
  t.assert(valueAfterEsc === 're', `Esc 后应恢复用户输入 re，实际 ${valueAfterEsc}`);

  // / 聚焦
  await t.page.mouse.click(100, 100);
  const valueBeforeSlash = await input.inputValue();
  await t.page.keyboard.press('/');
  const valueAfterSlash = await input.inputValue();
  t.log('SLASH FOCUS', JSON.stringify({ focused: await input.evaluate((el) => el === document.activeElement), valueBeforeSlash, valueAfterSlash }));
  t.assert(await input.evaluate((el) => el === document.activeElement), '/ 未聚焦搜索框');
  t.assert(!valueAfterSlash.includes('/'), `/ 不应写入输入框，实际 ${valueAfterSlash}`);
  await t.shot('26-search-focus');

  // ---------- 外观：showLabels / 图标大小 / 文字颜色 ----------
  await openSettings(t, 'appearance');
  const appPanel = t.page.getByTestId('settings-panel-appearance');
  await appPanel.getByText('显示快捷方式名称', { exact: true }).click();
  await closeSettings(t);
  await t.page.waitForTimeout(300);
  t.assert((await t.page.locator('.shining-label').count()) === 0, '关闭显示名称后网格不应有标签');
  await t.shot('27-labels-hidden');
  await openSettings(t, 'appearance');
  await appPanel.getByText('显示快捷方式名称', { exact: true }).click();
  await appPanel.getByRole('button', { name: '大', exact: true }).click();
  await t.page.waitForTimeout(400);
  t.assert((await readStored(t)).appearance.iconSize === 'lg', '图标大小未持久化');
  const layoutWidth = await t.page.locator('.layout').evaluate((el) => el.getBoundingClientRect().width);
  t.log('LAYOUT WIDTH LG', layoutWidth);
  t.assert(Math.abs(layoutWidth - 2448) <= 1, `大图标 2560 宽下网格应为 2448（图标大小不改网格），实际 ${layoutWidth}`);
  await closeSettings(t);
  await t.shot('28-icon-large');

  // ---------- 编辑模式 ----------
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.waitForTimeout(300);
  // 添加快捷方式
  await t.page.mouse.click(200, 600, { button: 'right' });
  await t.page.getByTestId('context-menu').getByText('添加网页快捷方式', { exact: true }).click();
  const dialog = t.page.getByRole('dialog');
  const dialogInputs = dialog.locator('input[type="text"]');
  await dialogInputs.nth(0).fill('example.com');
  await dialogInputs.nth(1).fill('Example');
  await dialog.getByText('确认添加', { exact: true }).click();
  await t.page.waitForTimeout(600);
  t.assert((await t.page.locator('[data-widget-type="shortcut"]').count()) === 3, '添加快捷方式后应有 3 个');
  const afterAdd = await readStored(t);
  t.log('AFTER ADD PAGES', JSON.stringify(afterAdd.pages.map((page) => page.length)));
  await t.shot('29-edit-add-shortcut');

  // 拖拽成文件夹
  const sc1 = t.page.locator('[data-widget-id="sc-1"]');
  const sc2 = t.page.locator('[data-widget-id="sc-2"]');
  const a = await sc1.boundingBox();
  const b = await sc2.boundingBox();
  await t.page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await t.page.mouse.down();
  await t.page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2, { steps: 4 });
  await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await t.page.mouse.up();
  await t.page.waitForTimeout(700);
  t.assert((await t.page.locator('[data-widget-type="folder"]').count()) === 1, '拖拽重叠应创建文件夹');
  const afterFolder = await readStored(t);
  const folderItem = afterFolder.pages[0].find((item) => item.type === 'folder');
  t.log('FOLDER', JSON.stringify(folderItem));
  t.assert(folderItem?.data?.items?.length === 2, `文件夹应包含两项: ${JSON.stringify(folderItem?.data)}`);
  await t.shot('30-edit-folder');

  // 固定跨页：page2 (0,0) 放一项，page1 的 (0,0) 项固定
  const crossState = makeState();
  crossState.pages = [
    [
      { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: false, data: { variant: 'default' } },
      { i: 'sc-a', x: 4, y: 2, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'A', url: 'https://a.com' } },
    ],
    [
      { i: 'sc-b', x: 0, y: 0, w: 1, h: 1, type: 'shortcut', pinned: false, data: { title: 'B', url: 'https://b.com' } },
    ],
  ];
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: crossState, version: 5 }) });
  await t.reload();
  await t.page.waitForSelector('.layout');
  await t.page.locator('button[title="Edit Layout"]').click();
  await t.page.waitForTimeout(300);
  const clockWidget = t.page.locator('[data-widget-id="clock"]');
  await clockWidget.locator('button[title="固定到所有页面"]').click();
  await t.page.waitForTimeout(500);
  const pinnedState = await readStored(t);
  const pinnedClock = pinnedState.pages[0].find((item) => item.i === 'clock');
  const page2Item = pinnedState.pages[1].find((item) => item.i === 'sc-b');
  t.log('PINNED ACROSS PAGES', JSON.stringify({ pinnedClock, page2Item }));
  t.assert(pinnedClock.pinned === true, '固定后 pinned 应为 true');
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  t.assert(!overlaps(pinnedClock, page2Item), `固定项不应与其它页占用同位: ${JSON.stringify({ pinnedClock, page2Item })}`);
  await t.shot('31-pinned-across-pages');
  await t.page.locator('button[title="Done"]').click();

  // ---------- 刷新持久化 ----------
  await openSettings(t, 'search');
  await t.page.getByTestId('search-engine-chip-bing').click();
  await t.page.waitForTimeout(200);
  t.log('ENGINE AFTER SETTINGS CLICK', JSON.stringify((await readStored(t)).general));
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  const beforeReload = await readStored(t);
  await t.reload();
  await t.page.waitForSelector('.layout');
  const afterReload = await readStored(t);
  t.log('PERSIST BEFORE/AFTER', JSON.stringify({
    before: { engine: beforeReload.general.searchEngine, iconSize: beforeReload.appearance.iconSize, pages: beforeReload.pages.length },
    after: { engine: afterReload.general.searchEngine, iconSize: afterReload.appearance.iconSize, pages: afterReload.pages.length },
  }));
  t.assert(afterReload.general.searchEngine === 'bing', '刷新后搜索引擎未保持');
  t.assert(afterReload.appearance.iconSize === beforeReload.appearance.iconSize, '刷新后图标大小未保持');
  t.assert(JSON.stringify(afterReload.pages) === JSON.stringify(beforeReload.pages), '刷新后布局不应变化');
  await t.shot('32-after-reload');

  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
  for (const error of t.consoleErrors.slice(0, 10)) t.log('consoleError:', error);
}
