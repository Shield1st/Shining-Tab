// 离线 E2E 自检：验证 scripts/e2e/helpers/visualAssertions.mjs 的 4 个核心断言在正常元素上通过、在异常条件下抛出清晰中文诊断。
import {
  assertComputedSurfaceToken,
  assertElementClickableTopmost,
  assertNoBoundingBoxOverlap,
  assertNoTextTruncation,
  waitForVisualSettle,
} from '../helpers/visualAssertions.mjs';

const LAYOUT_KEY = 'shining-layout-storage';

const makeState = (colorId, appearance = {}) => ({
  pages: [
    [
      { i: 'calendar-smoke', x: 2, y: 0, w: 2, h: 2, type: 'calendar', pinned: false, data: { variant: 'compact' } },
      { i: 'search', x: 5, y: 0, w: 6, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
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
    themePreset: 'jade',
    glassBlur: 28,
    widgetRadius: 'rounded',
    accentColor: 'emerald',
    ...appearance,
  },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: null },
    search: { suggest: false },
  },
});

async function expectChineseRejection(fn, expectedSubstring, label) {
  let caught = null;
  try {
    await fn();
  } catch (error) {
    caught = error;
  }
  if (!caught) {
    throw new Error(`自检失败（${label}）：期望断言抛出异常，但实际未抛出`);
  }
  const msg = caught instanceof Error ? caught.message : String(caught);
  if (!msg.includes(expectedSubstring)) {
    throw new Error(`自检失败（${label}）：错误信息应包含「${expectedSubstring}」，实际：${msg}`);
  }
}

export default async function visualAssertionsSmoke(t) {
  // Unload the initial default-Bing bootstrap page opened by run.mjs before
  // observing page requests so its idle wallpaper refill cannot leak cn.bing.com
  // requests into this color-wallpaper offline isolation check.
  await t.clearAll();

  const externalRequests = [];
  t.page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('chrome-extension://') && !url.startsWith('data:') && !url.startsWith('blob:')) {
      externalRequests.push(url);
    }
  });

  for (const mode of [
    { scheme: 'light', colorId: 'mist', expectedGlassBg: 'rgba(236, 246, 242, 0.72)' },
    { scheme: 'dark', colorId: 'midnight', expectedGlassBg: 'rgba(9, 20, 18, 0.56)' },
  ]) {
    await t.page.emulateMedia({ colorScheme: mode.scheme });
    await t.page.setViewportSize({ width: 1280, height: 800 });
    await t.clearAll();
    await t.seedStorage({
      [LAYOUT_KEY]: JSON.stringify({ state: makeState(mode.colorId), version: 5 }),
    });
    await t.reload();
    await waitForVisualSettle(t.page, 250);

    // 1. Positive: assertElementClickableTopmost on Settings button & calendar glass card
    const settingsBtn = t.page.getByTestId('settings-trigger');
    const glassCard = t.page.locator('[data-widget-id="calendar-smoke"] > div').first();
    await assertElementClickableTopmost(t.page, settingsBtn, { label: `设置按钮(${mode.scheme})` });
    await assertElementClickableTopmost(t.page, glassCard, { label: `日历玻璃卡片(${mode.scheme})` });

    // 2. Positive: assertNoBoundingBoxOverlap between toolbar Settings button and calendar widget
    await assertNoBoundingBoxOverlap(t.page, settingsBtn, glassCard, {
      labelA: '设置按钮',
      labelB: '日历卡片',
    });

    // 3. Positive: assertComputedSurfaceToken on WidgetContainer (wired to CSS tokens)
    await assertComputedSurfaceToken(
      t.page,
      glassCard,
      {
        backgroundColor: mode.expectedGlassBg,
        backdropBlurPx: 28,
        borderRadius: '24px',
        matchesRootToken: {
          backgroundColor: '--glass-bg',
          backdropBlur: '--glass-blur',
          borderRadius: '--widget-radius',
        },
      },
      { label: `日历玻璃容器(${mode.scheme})` },
    );

    // 4. Positive: assertNoTextTruncation on Settings drawer tab labels
    await settingsBtn.click();
    const drawer = t.page.getByTestId('settings-drawer');
    await drawer.waitFor({ state: 'visible' });
    await waitForVisualSettle(t.page, 250);
    await assertNoTextTruncation(t.page, drawer, '[role="tab"]', {
      label: `设置抽屉标签栏(${mode.scheme})`,
      minMatches: 3,
    });
    await t.page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
  }

  // 5. Negative self-checks: verify each helper reliably throws clear Chinese diagnostics
  const glassCard = t.page.locator('[data-widget-id="calendar-smoke"] > div').first();

  await expectChineseRejection(
    () =>
      assertComputedSurfaceToken(
        t.page,
        glassCard,
        { backgroundColor: '#ff0000', backdropBlurPx: 4 },
        { label: '故意错误令牌检测' },
      ),
    '计算样式令牌断言失败',
    'assertComputedSurfaceToken mismatch',
  );

  await expectChineseRejection(
    () =>
      assertNoBoundingBoxOverlap(t.page, glassCard, glassCard, {
        labelA: '卡片A',
        labelB: '卡片B',
      }),
    '防重叠断言失败',
    'assertNoBoundingBoxOverlap self-overlap',
  );

  // Inject temporary synthetic DOM nodes to verify topmost obstruction and text truncation rejection
  await t.page.evaluate(() => {
    const holder = document.createElement('div');
    holder.id = '__visual-assert-self-test';
    holder.style.position = 'fixed';
    holder.style.top = '10px';
    holder.style.left = '10px';
    holder.style.zIndex = '20000';

    const under = document.createElement('div');
    under.setAttribute('data-testid', '__self-test-under');
    under.style.width = '80px';
    under.style.height = '40px';
    under.style.position = 'absolute';
    under.style.top = '0';
    under.style.left = '0';
    under.style.background = '#111';

    const cover = document.createElement('div');
    cover.setAttribute('data-testid', '__self-test-cover');
    cover.style.width = '80px';
    cover.style.height = '40px';
    cover.style.position = 'absolute';
    cover.style.top = '0';
    cover.style.left = '0';
    cover.style.background = '#222';
    cover.style.zIndex = '10';

    const truncBox = document.createElement('div');
    truncBox.setAttribute('data-testid', '__self-test-trunc-box');
    truncBox.style.position = 'absolute';
    truncBox.style.top = '60px';
    truncBox.style.left = '0';
    truncBox.style.width = '30px';

    const truncLabel = document.createElement('span');
    truncLabel.className = '__self-test-label';
    truncLabel.style.display = 'block';
    truncLabel.style.width = '30px';
    truncLabel.style.overflow = 'hidden';
    truncLabel.style.whiteSpace = 'nowrap';
    truncLabel.style.textOverflow = 'ellipsis';
    truncLabel.textContent = '这是一段必然会触发横向省略截断的长文本';

    truncBox.appendChild(truncLabel);
    holder.appendChild(under);
    holder.appendChild(cover);
    holder.appendChild(truncBox);
    document.body.appendChild(holder);
  });

  try {
    await expectChineseRejection(
      () => assertElementClickableTopmost(t.page, '[data-testid="__self-test-under"]', { label: '被遮挡测试块' }),
      '顶层可点击断言失败',
      'assertElementClickableTopmost obstructed',
    );
    await expectChineseRejection(
      () => assertNoTextTruncation(t.page, '[data-testid="__self-test-trunc-box"]', '.__self-test-label', { label: '截断测试容器' }),
      '文本防截断断言失败',
      'assertNoTextTruncation clipped',
    );
  } finally {
    await t.page.evaluate(() => document.getElementById('__visual-assert-self-test')?.remove());
  }

  t.assert(externalRequests.length === 0, `自检场景不应发出外部网络请求：${externalRequests.join(', ')}`);
  t.assert(t.pageErrors.length === 0, `页面存在未捕获错误：${t.pageErrors.map(String).join('; ')}`);
}
