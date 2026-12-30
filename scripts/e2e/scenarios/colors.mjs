import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PRESET_IDS = [
  'mist', 'cream', 'mint', 'peach', 'lavender', 'cloud',
  'midnight', 'aurora', 'graphite', 'ocean', 'dusk', 'obsidian',
];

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
    source: 'color',
    rotation: 'manual',
    wallhavenTopic: 'landscape',
    wallhavenCustom: '',
    colorId: 'mist',
    customColor: '',
    dim: 0,
    blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
};

export default async function colors(t) {
  await t.clearAll();
  await t.seedStorage({ 'shining-layout-storage': JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 720 });

  for (const id of PRESET_IDS) {
    await t.page.locator('[data-testid="settings-trigger"]').click();
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
    await t.page.getByTestId('settings-tab-wallpaper').click();
    await t.page.getByTestId(`color-${id}`).click();
    await t.page.waitForTimeout(120);
    await t.page.keyboard.press('Escape');
    await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
    await t.page.getByTestId('wallpaper-color').waitFor({ state: 'visible' });
    await t.shot(`colors-${id}`);
  }

  const montage = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../montage.mjs');
  execFileSync(process.execPath, [montage, t.outDir, '--cols', '4', '--out', 'colors-montage.png'], {
    stdio: 'inherit',
  });
  t.log('12 color screenshots + colors-montage.png');
}
