import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures');

const shortcuts = Array.from({ length: 6 }, (_, index) => ({
  i: `sc-${index + 1}`,
  x: index,
  y: 0,
  w: 1,
  h: 1,
  type: 'shortcut',
  pinned: false,
  data: {
    title: ['GitHub', 'Bilibili', '知乎', 'Gmail', 'Figma', 'YouTube'][index],
    url: ['https://github.com', 'https://bilibili.com', 'https://zhihu.com', 'https://gmail.com', 'https://figma.com', 'https://youtube.com'][index],
  },
}));

const state = {
  pages: [shortcuts],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
    openInNewTab: true,
  },
  wallpaper: {
    source: 'local',
    rotation: 'manual',
    wallhavenTopic: 'landscape',
    wallhavenCustom: '',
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
};

async function labelColor(page) {
  return page.locator('.shining-label').first().evaluate((el) => getComputedStyle(el).color);
}

export default async function labels(t) {
  await t.clearAll();
  await t.seedStorage({
    'shining-layout-storage': JSON.stringify({ state, version: 5 }),
  });
  await t.reload();

  const upload = async (file, count) => {
    await t.page.locator('button[title="Settings"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('local-file-input').setInputFiles(path.join(FIXTURES, file));
    await t.page.waitForFunction(
      (expected) => document.querySelectorAll('[data-testid="local-tile"]').length >= expected,
      count,
      { timeout: 20_000 },
    );
    await t.page.getByTestId('local-tile').first().click();
    await t.page.waitForSelector('[data-testid="wallpaper-image"]', { timeout: 20_000 });
    await t.page.waitForTimeout(500);
    await t.page.keyboard.press('Escape');
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  };

  await upload('white.jpg', 1);
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('.shining-label')).color === 'rgb(24, 24, 27)');
  t.assert((await labelColor(t.page)) === 'rgb(24, 24, 27)', '白图标签应为深色 rgb(24,24,27)');
  await t.shot('labels-white');

  await upload('black.jpg', 2);
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('.shining-label')).color === 'rgb(255, 255, 255)');
  t.assert((await labelColor(t.page)) === 'rgb(255, 255, 255)', '黑图标签应为白色 rgb(255,255,255)');
  await t.shot('labels-black');

  await upload('bright-snow.jpg', 3);
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('.shining-label')).color === 'rgb(24, 24, 27)');
  t.assert((await labelColor(t.page)) === 'rgb(24, 24, 27)', '雪景图标签应为深色 rgb(24,24,27)');
  await t.shot('labels-snow');

  await t.page.locator('button[title="Settings"]').click();
  await t.page.getByTestId('settings-tab-appearance').click();
  await t.page.getByTestId('label-style-pill').click();
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  const pillColor = await t.page.locator('.shining-label').first().evaluate((el) => getComputedStyle(el).color);
  t.assert(pillColor === 'rgb(255, 255, 255)', `胶囊底标签应为白色，实际 ${pillColor}`);
  await t.shot('labels-pill');
  t.log('labels white/black/snow/pill OK');
}
