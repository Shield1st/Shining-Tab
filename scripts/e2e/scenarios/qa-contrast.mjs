// QA 探针：简约天气（无卡片背景）在纯色壁纸上的文字色 = 壁纸文字主题 --fg，与时钟一致。
const LAYOUT_KEY = 'shining-layout-storage';

const state = (colorId) => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'weather', x: 14, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } },
    ],
  ],
  currentPage: 0,
  general: {
    searchEngine: 'google',
    customSearchTemplate: 'https://www.google.com/search?q=%s',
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
    dim: 0,
    blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: true },
  },
});

// 纯色预设的基础色（DESIGN §6.2 avgColor，最亮/最暗区域取样）与期望文字色。
const CASES = [
  { id: 'midnight', name: '午夜', tone: 'light', fg: '#ffffff', fgRgb: 'rgb(255, 255, 255)', base: '#131a33' },
  { id: 'mist', name: '晨雾', tone: 'dark', fg: '#18181b', fgRgb: 'rgb(24, 24, 27)', base: '#e9eef4' },
];

const readMetrics = (page) =>
  page.evaluate(() => {
    const root = document.documentElement;
    const card = document.querySelector('[data-testid="weather-unlocated"]');
    const clock = document.querySelector('[data-testid="clock-minimal"]');
    const texts = [...card.querySelectorAll('*')]
      .filter((element) => element.children.length === 0 && element.textContent.trim())
      .map((element) => ({
        text: element.textContent.trim(),
        color: getComputedStyle(element).color,
        fontSize: getComputedStyle(element).fontSize,
      }));
    return {
      tone: root.dataset.tone,
      fg: getComputedStyle(root).getPropertyValue('--fg').trim(),
      cardColor: getComputedStyle(card).color,
      cardBackground: getComputedStyle(card).backgroundImage,
      clockColor: clock ? getComputedStyle(clock).color : null,
      texts,
    };
  });

export default async function qaContrast(t) {
  for (const item of CASES) {
    await t.clearAll();
    await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state: state(item.id), version: 5 }) });
    await t.reload();
    await t.page.getByTestId('weather-unlocated').waitFor({ state: 'visible', timeout: 15_000 });
    await t.page.waitForTimeout(300);

    const metrics = await readMetrics(t.page);
    t.log(`${item.name} WEATHER`, JSON.stringify(metrics, null, 1));
    await t.shot(`weather-contrast-${item.id}`);

    t.assert(metrics.tone === item.tone, `${item.name}：data-tone 应为 ${item.tone}，实际 ${metrics.tone}`);
    t.assert(
      metrics.fg.toLowerCase() === item.fg,
      `${item.name}：--fg 应为 ${item.fg}，实际 ${metrics.fg}`,
    );
    t.assert(
      metrics.clockColor === item.fgRgb,
      `${item.name}：时钟文字色应为 ${item.fgRgb}，实际 ${metrics.clockColor}`,
    );
    t.assert(
      metrics.cardColor === item.fgRgb,
      `${item.name}：天气文字色应为 ${item.fgRgb}（与时钟一致），实际 ${metrics.cardColor}`,
    );
    t.assert(metrics.texts.length >= 2, `${item.name}：天气应有文字（未设置城市 + 设置城市按钮）`);
    for (const entry of metrics.texts) {
      t.assert(
        entry.color === item.fgRgb,
        `${item.name}：「${entry.text}」文字色应为 ${item.fgRgb}，实际 ${entry.color}`,
      );
    }

    // 与预设基础色（avgColor）的对比度：白字在午夜上、深字在晨雾上都应 ≥ 4.5:1。
    const base = {
      r: Number.parseInt(item.base.slice(1, 3), 16),
      g: Number.parseInt(item.base.slice(3, 5), 16),
      b: Number.parseInt(item.base.slice(5, 7), 16),
    };
    const fg = { r: Number(item.fgRgb.match(/\d+/g)[0]), g: Number(item.fgRgb.match(/\d+/g)[1]), b: Number(item.fgRgb.match(/\d+/g)[2]) };
    const luminance = ({ r, g, b }) =>
      [r, g, b]
        .map((value) => {
          const channel = value / 255;
          return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
        })
        .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
    const ratio =
      (Math.max(luminance(fg), luminance(base)) + 0.05) /
      (Math.min(luminance(fg), luminance(base)) + 0.05);
    t.assert(ratio >= 4.5, `${item.name}：文字与纯色底对比度应 ≥ 4.5:1，实际 ${ratio.toFixed(2)}`);
  }
}
