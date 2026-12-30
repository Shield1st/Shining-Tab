// Offline E2E: Opt-in clock greeting, nickname, deterministic offline quote, Zen hover-reveal cycle/copy, custom motto, reload & backup persistence.
const LAYOUT_KEY = 'shining-layout-storage';

export default async function clockGreetingQuote(t) {
  await t.clearAll();
  await t.seedStorage({
    [LAYOUT_KEY]: JSON.stringify({
      state: {
        pages: [
          [
            { i: 'clock-min', x: 0, y: 0, w: 2, h: 2, type: 'clock', pinned: true, data: { variant: 'default' } },
            { i: 'clock', x: 2, y: 0, w: 4, h: 2, type: 'clock', pinned: true, data: { variant: 'wide' } },
            { i: 'search', x: 7, y: 0, w: 8, h: 1, type: 'search', pinned: true, data: { variant: 'default' } },
          ],
        ],
        currentPage: 0,
        isZenMode: false,
        wallpaper: {
          source: 'color',
          colorId: 'midnight',
          rotation: 'manual',
          paused: true,
          dim: 15,
          blur: 0,
        },
        appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
        widgets: {
          clock: { hour24: true, showSeconds: false, showLunar: true },
          weather: { locationMode: 'city', city: null },
          search: { suggest: true },
        },
      },
      version: 5,
    }),
  });

  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 800 });

  // Default state: greeting and quote are off on MinimalClock and WideClock
  await t.page.getByTestId('clock-minimal').waitFor({ state: 'visible' });
  await t.page.getByTestId('clock-wide').waitFor({ state: 'visible' });
  t.assert((await t.page.getByTestId('clock-minimal-greeting').count()) === 0, '默认状态不应显示极简时钟问候');
  t.assert((await t.page.getByTestId('clock-minimal-quote').count()) === 0, '默认状态不应显示极简时钟每日一言');
  t.assert((await t.page.getByTestId('clock-wide-greeting').count()) === 0, '默认状态不应显示大字横幅问候');
  t.assert((await t.page.getByTestId('clock-wide-quote').count()) === 0, '默认状态不应显示大字横幅每日一言');

  // Open Settings -> 组件 -> 时钟 and verify upfront scope hints before toggling switches
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('settings-panel-widgets').waitFor({ state: 'visible' });

  const greetingSwitch = t.page.getByTestId('clock-show-greeting-switch');
  const quoteSwitch = t.page.getByTestId('clock-show-quote-switch');
  t.assert(!(await greetingSwitch.isChecked()), '显示时段问候默认应关闭');
  t.assert(!(await quoteSwitch.isChecked()), '显示每日一言默认应关闭');
  const greetingScopeHint =
    (await t.page.getByTestId('clock-show-greeting-block').locator('[data-settings-hint]').textContent()) ?? '';
  const quoteScopeHint =
    (await t.page.getByTestId('clock-show-quote-block').locator('[data-settings-hint]').textContent()) ?? '';
  t.assert(
    greetingScopeHint.includes('极简、大字横幅与纯净壁纸'),
    `问候开关开启前应显示适用范围说明，实测: ${greetingScopeHint}`,
  );
  t.assert(
    quoteScopeHint.includes('极简、大字横幅与纯净壁纸'),
    `每日一言开关开启前应显示适用范围说明，实测: ${quoteScopeHint}`,
  );

  await greetingSwitch.click();
  const nameInput = t.page.getByTestId('clock-greeting-name-input');
  await nameInput.waitFor({ state: 'visible' });
  await nameInput.fill('林深');

  await quoteSwitch.click();
  const mottoInput = t.page.getByTestId('clock-custom-motto-input');
  await mottoInput.waitFor({ state: 'visible' });
  await t.shot('01-settings-clock-greeting-quote');

  // Close drawer and verify MinimalClock and WideClock show greeting and offline quote
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  const minGreeting = t.page.getByTestId('clock-minimal-greeting');
  const minQuote = t.page.getByTestId('clock-minimal-quote');
  const wideGreeting = t.page.getByTestId('clock-wide-greeting');
  const wideQuote = t.page.getByTestId('clock-wide-quote');
  await minGreeting.waitFor({ state: 'visible' });
  await minQuote.waitFor({ state: 'visible' });
  await wideGreeting.waitFor({ state: 'visible' });
  await wideQuote.waitFor({ state: 'visible' });
  const wideGreetingText = (await wideGreeting.textContent())?.trim() ?? '';
  const initialDailyQuote = (await wideQuote.textContent())?.trim() ?? '';
  t.assert(
    /^(凌晨好|早上好|上午好|中午好|下午好|晚上好)，林深$/.test(wideGreetingText),
    `大字横幅应显示带称呼的时段问候，实测: ${wideGreetingText}`,
  );
  t.assert(initialDailyQuote.length > 0, '大字横幅应显示离线每日一言');
  t.assert(
    (await minGreeting.textContent())?.trim() === wideGreetingText,
    '极简时钟应与大字横幅显示一致的时段问候',
  );
  t.assert(
    (await minQuote.textContent())?.trim() === initialDailyQuote,
    '极简时钟应与大字横幅显示一致的离线每日一言',
  );
  t.assert(
    Boolean((await minQuote.getAttribute('title'))?.includes(initialDailyQuote)),
    '极简时钟每日一言应提供原生 title 完整提示',
  );
  await t.shot('02-wide-clock-greeting-quote');

  // Enter Zen mode and verify greeting + quote + hover-reveal cycle & copy buttons
  await t.page.getByTestId('zen-mode-trigger').click();
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'visible' });

  const zenGreeting = t.page.getByTestId('zen-hero-greeting');
  const zenQuote = t.page.getByTestId('zen-hero-quote');
  const zenQuoteTextEl = t.page.getByTestId('zen-hero-quote-text');
  await zenGreeting.waitFor({ state: 'visible' });
  await zenQuote.waitFor({ state: 'visible' });
  t.assert((await zenGreeting.textContent())?.trim() === wideGreetingText, '专注模式问候应与大字横幅一致');
  const firstZenQuoteText = (await zenQuoteTextEl.textContent())?.trim() ?? '';
  t.assert(firstZenQuoteText.includes(initialDailyQuote), `专注模式应显示当日离线一言，实测: ${firstZenQuoteText}`);

  // Hover quote to reveal 换一句 and 复制 buttons
  await zenQuote.hover();
  const nextBtn = t.page.getByTestId('zen-quote-next');
  const copyBtn = t.page.getByTestId('zen-quote-copy');
  await nextBtn.waitFor({ state: 'visible' });
  await copyBtn.waitFor({ state: 'visible' });
  await t.shot('03-zen-mode-greeting-quote-hover');

  // Click 换一句 to cycle quote offline
  await nextBtn.click();
  const cycledZenQuoteText = (await zenQuoteTextEl.textContent())?.trim() ?? '';
  t.assert(
    cycledZenQuoteText !== firstZenQuoteText && cycledZenQuoteText.length > 0,
    `点击换一句后应切换一言，前: ${firstZenQuoteText}，后: ${cycledZenQuoteText}`,
  );

  // Click 复制 and verify confirmation toast
  await copyBtn.click();
  await t.page.getByText('已复制一言').waitFor({ state: 'visible', timeout: 5_000 });

  // Exit Zen mode, set custom motto, verify override in WideClock and ZenHeroClock, then reload for persistence
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });

  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('clock-custom-motto-input').fill('静水流深，步履不停');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  t.assert(
    (await t.page.getByTestId('clock-wide-quote').textContent())?.trim() === '静水流深，步履不停',
    '大字横幅应显示自定义座右铭',
  );

  // Reload to verify persistence of greeting, nickname, and custom motto
  await t.reload();
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await t.page.getByTestId('clock-wide-greeting').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('clock-wide-greeting').textContent())?.trim() === wideGreetingText,
    '重载后时段问候与称呼应持久保留',
  );
  t.assert(
    (await t.page.getByTestId('clock-wide-quote').textContent())?.trim() === '静水流深，步履不停',
    '重载后自定义座右铭应持久保留',
  );

  // Enter Zen mode with custom motto: 换一句 is hidden, 复制 works with toast
  await t.page.getByTestId('zen-mode-trigger').click();
  await t.page.getByTestId('zen-hero-quote-text').waitFor({ state: 'visible' });
  t.assert(
    (await t.page.getByTestId('zen-hero-quote-text').textContent())?.trim() === '静水流深，步履不停',
    '专注模式应显示自定义座右铭',
  );
  t.assert((await t.page.getByTestId('zen-quote-next').count()) === 0, '自定义座右铭生效时不应显示换一句按钮');
  await t.page.getByTestId('zen-hero-quote').hover();
  await t.page.getByTestId('zen-quote-copy').click();
  await t.page.getByText('已复制座右铭').waitFor({ state: 'visible', timeout: 5_000 });

  // Clear custom motto and verify daily quote restores immediately
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('zen-hero-clock').waitFor({ state: 'hidden' });
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('clock-custom-motto-input').fill('');
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });
  t.assert(
    (await t.page.getByTestId('clock-wide-quote').textContent())?.trim() === initialDailyQuote,
    '清空自定义座右铭后应立即恢复当日离线一言',
  );
  t.assert(
    (await t.page.getByTestId('clock-minimal-quote').textContent())?.trim() === initialDailyQuote,
    '清空自定义座右铭后极简时钟也应立即恢复当日离线一言',
  );

  // Stress-test MinimalClock in 12h mode with seconds, lunar, greeting, quote, and mono bold across viewports
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.locator('#clock-hour24').click();
  await t.page.locator('#clock-show-seconds').click();
  await t.page.getByTestId('clock-font-style-mono').click();
  await t.page.getByTestId('clock-font-weight-bold').click();
  await t.page.keyboard.press('Escape');
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'hidden' });

  for (const viewport of [
    { width: 1024, height: 700 },
    { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await t.page.setViewportSize(viewport);
    await t.page.waitForTimeout(200);
    const bounds = await t.page.getByTestId('clock-minimal').evaluate((root) => {
      const rootRect = root.getBoundingClientRect();
      const children = [...root.children].map((child) => {
        const r = child.getBoundingClientRect();
        return {
          text: (child.textContent ?? '').trim().slice(0, 20),
          overflowX: r.left < rootRect.left - 1 || r.right > rootRect.right + 1,
          overflowY: r.top < rootRect.top - 1 || r.bottom > rootRect.bottom + 1,
        };
      });
      return {
        scrollWidth: root.scrollWidth,
        clientWidth: root.clientWidth,
        scrollHeight: root.scrollHeight,
        clientHeight: root.clientHeight,
        children,
      };
    });
    t.assert(
      bounds.scrollWidth <= bounds.clientWidth + 1 && bounds.scrollHeight <= bounds.clientHeight + 1,
      `MinimalClock 在 ${viewport.width}x${viewport.height} 不应出现溢出，实测: ${JSON.stringify(bounds)}`,
    );
    t.assert(
      bounds.children.every((child) => !child.overflowX && !child.overflowY),
      `MinimalClock 子元素在 ${viewport.width}x${viewport.height} 超出容器边界: ${JSON.stringify(bounds.children)}`,
    );
    if (viewport.width === 1024) {
      await t.shot('04-minimal-clock-dense-1024x700');
    }
  }

  t.assert(t.pageErrors.length === 0, `页面报错: ${t.pageErrors.map(String).join('; ')}`);
}
