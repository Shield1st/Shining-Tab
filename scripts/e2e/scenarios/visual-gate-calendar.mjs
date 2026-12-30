// 离线视觉完整性门禁 6：紧凑 4×2 日历单元格在 1280×800 与 1440×900 视口及浅色/深色模式下均不得出现内部文本截断，且深色模式文字对比度清晰可读。
import {
  assertComputedSurfaceToken,
  assertNoTextTruncation,
  waitForVisualSettle,
} from '../helpers/visualAssertions.mjs';

const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (colorId) => ({
  pages: [
    [
      { i: 'clock', x: 2, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
      { i: 'calendar-4x2', x: 5, y: 0, w: 4, h: 2, type: 'calendar', pinned: false, data: { variant: 'month' } },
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
    dim: 15,
    blur: 0,
  },
  appearance: {
    labelStyle: 'auto',
    showLabels: true,
    iconSize: 'md',
    themePreset: 'aurora',
    glassBlur: 24,
    widgetRadius: 'pill',
    accentColor: 'indigo',
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: false },
    calendar: { showLunar: true, showHolidays: true, weekStartsOn: 'monday' },
  },
});

export default async function visualGateCalendar(t) {
  // Unload the default-state initial page (which defaults to Bing wallpaper) before monitoring requests.
  await t.clearAll();

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  const viewports = [
    { width: 1280, height: 800, name: '1280x800' },
    { width: 1440, height: 900, name: '1440x900' },
  ];

  const modes = [
    { scheme: 'light', colorId: 'mist', label: '浅色模式', expectDark: false },
    { scheme: 'dark', colorId: 'midnight', label: '深色模式', expectDark: true },
  ];

  for (const mode of modes) {
    await t.page.emulateMedia({ colorScheme: mode.scheme });
    await t.clearAll();
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({ state: makeState(mode.colorId), version: 5 }),
    });
    await t.reload();

    for (const vp of viewports) {
      await t.page.setViewportSize({ width: vp.width, height: vp.height });
      const calendarMonth = t.page.getByTestId('calendar-month');
      await calendarMonth.waitFor({ state: 'visible' });
      await waitForVisualSettle(t.page, 250);
      await t.shot(`calendar-4x2-${mode.scheme}-${vp.name}`);

      // 1. Verify container glass surface matches active theme tokens
      const calendarCard = t.page.locator('[data-widget-id="calendar-4x2"] > div').first();
      await assertComputedSurfaceToken(
        t.page,
        calendarCard,
        {
          matchesRootToken: {
            backgroundColor: '--glass-bg',
            backdropBlur: '--glass-blur',
            borderRadius: '--widget-radius',
          },
        },
        { label: `${mode.label}/${vp.name} - 4×2 日历玻璃容器` },
      );

      // 2. Verify dark-mode / light-mode legibility on title & weekday header
      const legibility = await calendarMonth.evaluate((el) => {
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const toLuma = (cssColor) => {
          if (!ctx || !cssColor) return null;
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = cssColor;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        };
        const titleEl = el.querySelector('[data-testid="calendar-month-title"]');
        const titleColor = titleEl ? getComputedStyle(titleEl).color : '';
        return {
          hasDarkClass: document.documentElement.classList.contains('dark'),
          titleColor,
          titleLuma: toLuma(titleColor),
        };
      });

      t.assert(
        legibility.hasDarkClass === mode.expectDark,
        `${mode.label}/${vp.name} - html.dark 状态异常：期望 ${mode.expectDark}，实际 ${legibility.hasDarkClass}`,
      );
      if (mode.expectDark) {
        t.assert(
          legibility.titleLuma !== null && legibility.titleLuma >= 0.7,
          `${mode.label}/${vp.name} - 深色模式下日历标题文字亮度不足（期望 >= 0.7，实际 ${legibility.titleLuma?.toFixed(2)}，color=${legibility.titleColor}）`,
        );
      } else {
        t.assert(
          legibility.titleLuma !== null && legibility.titleLuma <= 0.3,
          `${mode.label}/${vp.name} - 浅色模式下日历标题文字对比度异常（期望 <= 0.3，实际 ${legibility.titleLuma?.toFixed(2)}，color=${legibility.titleColor}）`,
        );
      }

      // 3. Verify zero horizontal truncation inside 4×2 calendar day cells (day numbers, lunar labels, holiday badges)
      await assertNoTextTruncation(t.page, t.page.getByTestId('calendar-days-grid'), '[data-calendar-date] span', {
        label: `${mode.label}/${vp.name} - 4×2 日历单元格`,
        tolerance: 1,
        minMatches: 28,
      });
    }
  }

  t.assert(externalRequests.length === 0, `日历门禁应 100% 离线运行，但检测到外部请求：${externalRequests.join(', ')}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误：${t.pageErrors.map(String).join('; ')}`);
}
