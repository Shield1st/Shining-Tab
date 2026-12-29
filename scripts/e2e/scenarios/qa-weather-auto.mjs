// QA：v0.3.1 已移除自动定位——城市模式不触碰 navigator.geolocation，直接显示保存的城市。
const LAYOUT_KEY = 'shining-layout-storage';

const HANGZHOU = {
  name: '杭州',
  latitude: 30.29365,
  longitude: 120.16142,
  admin: '浙江省',
  country: '中国',
};

const state = {
  pages: [[{ i: 'weather', x: 0, y: 0, w: 2, h: 2, type: 'weather', pinned: true, data: { variant: 'default' } }]],
  currentPage: 0,
  general: { searchEngine: 'google', customSearchTemplate: 'https://www.google.com/search?q=%s', openInNewTab: true },
  wallpaper: {
    source: 'color', rotation: 'manual', bingMarket: 'zh-CN', unsplashKey: '', unsplashTopic: 'wallpapers',
    unsplashCustom: '', unsplashOrder: 'popular', wallhavenTopic: 'landscape', wallhavenCustom: '',
    wallhavenRange: '1M', colorId: 'midnight', customColor: '', dim: 15, blur: 0,
  },
  appearance: { labelStyle: 'auto', showLabels: true, iconSize: 'md' },
  widgets: {
    clock: { hour24: true, showSeconds: false, showLunar: true },
    weather: { locationMode: 'city', city: HANGZHOU },
    search: { suggest: true },
  },
};

export default async function qaWeatherAuto(t) {
  await t.page.addInitScript(() => {
    window.__geolocationCalls = 0;
    try {
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition: (_ok, fail) => {
            window.__geolocationCalls += 1;
            setTimeout(() => fail?.({ code: 1 }), 10);
          },
          watchPosition: () => {
            window.__geolocationCalls += 1;
            return 0;
          },
          clearWatch: () => {},
        },
      });
    } catch {
      /* ignore */
    }
  });
  await t.route('**/v1/forecast*', () => ({
    path: 'scripts/e2e/fixtures/weather-sunny.json',
    contentType: 'application/json',
  }));

  await t.clearAll();
  await t.seedStorage({ [LAYOUT_KEY]: JSON.stringify({ state, version: 5 }) });
  await t.reload();
  await t.page.getByTestId('weather-current').waitFor({ state: 'visible', timeout: 20_000 });
  const text = await t.page.getByTestId('weather-current').innerText();
  t.log('WEATHER CITY TEXT', JSON.stringify(text));
  t.assert(text.includes('杭州'), `城市模式应显示保存的城市名，实际 ${text}`);
  t.assert(text.includes('18°'), `温度异常: ${text}`);
  t.assert((await t.page.getByRole('button', { name: '设置城市' }).count()) === 0, '已设置城市时不应显示设置城市');
  const calls = await t.page.evaluate(() => window.__geolocationCalls);
  t.assert(calls === 0, `v0.3.1 不应调用 geolocation，实际 ${calls} 次`);
  await t.shot('L0-weather-city');
}
