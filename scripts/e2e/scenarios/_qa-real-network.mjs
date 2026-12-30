// QA 真实网络：Bing（cn.bing.com）、Open-Meteo 天气与城市搜索、Wallhaven 最小验证。绝不请求 Unsplash。
const LAYOUT_KEY = 'shining-layout-storage';

const info = (page) => page.getByTestId('wallpaper-info').innerText().catch(() => null);
const imageSize = (page) =>
  page.evaluate(() => {
    const img = document.querySelector('[data-testid="wallpaper-image"] img, img[data-testid="wallpaper-image"], [data-testid="wallpaper-image"]');
    if (!img) return null;
    if (img.tagName === 'IMG') return { kind: 'img', natural: [img.naturalWidth, img.naturalHeight], src: img.currentSrc?.slice(0, 80) };
    const style = getComputedStyle(img).backgroundImage;
    return { kind: 'div', backgroundImage: style?.slice(0, 120) };
  });

const statusText = async (t) => {
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  const status = await t.page.getByTestId('source-status').innerText().catch(() => null);
  const stats = await t.page.getByTestId('cache-stats').innerText().catch(() => null);
  return { status, stats };
};

export default async function qaRealNetwork(t) {
  await t.page.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: (_ok, fail) => setTimeout(() => fail?.({ code: 1, message: 'denied' }), 10),
          watchPosition: () => 0,
          clearWatch: () => {},
        },
      });
    } catch {
      /* ignore */
    }
  });

  await t.clearAll();
  await t.reload();
  await t.page.getByTestId('wallpaper-controls').waitFor({ state: 'visible' });

  // Bing 首图（真实网络）
  let bingLoaded = false;
  try {
    await t.page.waitForFunction(
      () => document.querySelector('[data-testid="wallpaper-info"]')?.textContent?.includes('· Bing'),
      undefined,
      { timeout: 90_000 },
    );
    bingLoaded = true;
  } catch {
    /* fallthrough */
  }
  const bingInfo = await info(t.page);
  const bingSize = await imageSize(t.page);
  t.log('BING REAL', JSON.stringify({ bingLoaded, bingInfo, bingSize, pageErrors: t.pageErrors.map((e) => e.message) }));
  await t.shot('A0-bing-real');
  const bingStatus = await statusText(t);
  t.log('BING STATUS', JSON.stringify(bingStatus));
  await t.shot('A1-bing-status');
  await t.page.keyboard.press('Escape');

  // 下一张：应能取到最近几天可用的 4K 图
  let nextLoaded = false;
  const before = bingInfo;
  await t.page.getByTitle('下一张').click();
  try {
    await t.page.waitForFunction(
      (previous) => {
        const text = document.querySelector('[data-testid="wallpaper-info"]')?.textContent ?? '';
        return text.includes('· Bing') && text !== previous;
      },
      before,
      { timeout: 90_000 },
    );
    nextLoaded = true;
  } catch {
    /* fallthrough */
  }
  t.log('BING NEXT REAL', JSON.stringify({ nextLoaded, info: await info(t.page), size: await imageSize(t.page), toast: await t.page.getByTestId('toaster').innerText().catch(() => null) }));
  await t.shot('A2-bing-next');

  // 天气：城市搜索 + 真实 Open-Meteo
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-widgets').click();
  await t.page.getByTestId('weather-city-input').fill('杭州');
  let geocodeOk = false;
  try {
    await t.page.getByTestId('weather-city-result-0').waitFor({ state: 'visible', timeout: 20_000 });
    geocodeOk = true;
    await t.page.getByTestId('weather-city-result-0').click();
  } catch {
    /* fallthrough */
  }
  await t.page.keyboard.press('Escape');
  let weatherOk = false;
  try {
    await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 30_000 });
    weatherOk = true;
  } catch {
    /* fallthrough */
  }
  t.log('WEATHER REAL', JSON.stringify({ geocodeOk, weatherOk, text: await t.page.getByTestId('weather-current').innerText().catch(() => null) }));
  await t.shot('A3-weather-real');

  // Wallhaven 真实请求
  await t.page.locator('[data-testid="settings-trigger"]').click();
  await t.page.getByTestId('settings-drawer').waitFor({ state: 'visible' });
  await t.page.getByTestId('settings-tab-wallpaper').click();
  await t.page.getByTestId('wallpaper-source-wallhaven').click();
  let wallhavenOk = false;
  try {
    await t.page.waitForFunction(
      () => document.querySelector('[data-testid="wallpaper-info"]')?.textContent?.includes('Wallhaven'),
      undefined,
      { timeout: 90_000 },
    );
    wallhavenOk = true;
  } catch {
    /* fallthrough */
  }
  const whStatus = await t.page.getByTestId('source-status').innerText().catch(() => null);
  t.log('WALLHAVEN REAL', JSON.stringify({ wallhavenOk, info: await info(t.page), status: whStatus, size: await imageSize(t.page) }));
  await t.shot('A4-wallhaven-real');

  t.log(`pageErrors=${t.pageErrors.length} consoleErrors=${t.consoleErrors.length}`);
  for (const error of t.pageErrors) t.log('pageError:', error.message);
}
