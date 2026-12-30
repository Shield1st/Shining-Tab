// QA 探索场景 4：组件样式入口探测。
const state = {
  pages: [
    [
      { i: 'clock', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'search', x: 2, y: 0, w: 6, h: 1, type: 'search', pinned: true },
      { i: 'weather', x: 8, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
    ],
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
};

const variantText = (page) =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll('body *')].filter((el) =>
      /极简|表盘|大字|横幅/.test(el.textContent || ''),
    );
    const leaflets = all.filter((el) => el.children.length === 0).map((el) => ({
      tag: el.tagName,
      text: el.textContent.trim().slice(0, 40),
      visible: Boolean(el.offsetParent),
      cls: el.className?.slice?.(0, 60),
    }));
    return { count: all.length, leaflets: leaflets.slice(0, 30) };
  });

const buttons = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')].map((el) => ({
      title: el.getAttribute('title'),
      text: (el.textContent || '').trim().slice(0, 30),
      visible: Boolean(el.offsetParent),
    })),
  );

export default async function qaProbe4(t) {
  await t.clearAll();
  await t.seedStorage({ 'shining-layout-storage': JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.waitForSelector('.layout');
  await t.page.waitForTimeout(800);

  const clock = t.page.locator('[data-widget-id="clock"]');
  const weather = t.page.locator('[data-widget-id="weather"]');

  t.log('NORMAL variant text', JSON.stringify(await variantText(t.page)));

  for (const [name, widget] of [['clock', clock], ['weather', weather]]) {
    const box = await widget.boundingBox();
    await t.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await t.page.waitForTimeout(250);
    t.log(`${name} hover buttons`, JSON.stringify((await buttons(t.page)).filter((b) => b.title || b.text)));
    await widget.click({ position: { x: 10, y: 10 } }).catch(() => {});
    await t.page.waitForTimeout(200);
    t.log(`${name} after click`, JSON.stringify(await variantText(t.page)));
    await t.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    await t.page.waitForTimeout(200);
    t.log(`${name} rightclick menu`, await t.page.evaluate(() => {
      const menu = document.querySelector('[data-testid="context-menu"]');
      return menu ? menu.innerText : null;
    }));
    await t.page.mouse.click(12, 12);
  }

  // edit mode right-click on widget
  await t.page.locator('button[title="编辑布局"]').click();
  await t.page.waitForTimeout(300);
  const box = await clock.boundingBox();
  await t.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await t.page.waitForTimeout(300);
  t.log('edit widget right-click', await t.page.evaluate(() => {
    const menu = document.querySelector('[data-testid="context-menu"]');
    return menu ? menu.innerText : null;
  }));
  await t.page.mouse.click(12, 12);
  t.log('EDIT variant text', JSON.stringify(await variantText(t.page)));
  t.log('EDIT buttons', JSON.stringify(await buttons(t.page)));

  // settings widgets scan
  await t.page.keyboard.press('Escape');
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.waitForTimeout(300);
  const drawerBox = await t.page.getByTestId('settings-drawer').boundingBox();
  const footer = await t.page.getByTestId('settings-drawer').innerText();
  t.assert(/Shining Tab v\d+\.\d+\.\d+/.test(footer) && !footer.includes('v0.2.0'), `设置页脚应显示当前版本号，实际 ${JSON.stringify(footer.slice(-60))}`);
  t.log('settings drawer box', JSON.stringify(drawerBox));
  t.log('settings widgets variant text', JSON.stringify(await variantText(t.page)));
  t.log('settings widgets buttons', JSON.stringify(await buttons(t.page)));

  // clock/weather variant labels present anywhere in DOM?
  t.log('PAGE text has 表盘?', await t.page.evaluate(() => document.body.innerText.includes('表盘')));
  t.log('PAGE text has 大字?', await t.page.evaluate(() => document.body.innerText.includes('大字')));
  t.log('PAGE text has 极简?', await t.page.evaluate(() => document.body.innerText.includes('极简')));
  await t.shot('qa-settings-widgets');
  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
}
